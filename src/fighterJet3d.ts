/**
 * Stage 1-2 (aerial shmup): Player 1's live 3D fighter jet.
 * public/assets/models/player1_fighter_jet.glb = spaceship_ss02.glb, textures resized to 512 px (gltf-transform)
 * then gltfpack -cc -si 0.15 (meshopt, ~120k tris, 0.9 MB). Nose = model +Z, wings along X, built-in cyan exhaust.
 *
 * One small offscreen WebGLRenderer renders ONLY a square around the jet (not the whole screen) through a real
 * perspective camera that looks down from just behind the jet, so banking rolls the wings in true 3D; the result is
 * drawImage'd centred on the jet. Image-based specular from a one-time PMREM room environment (no shadow maps).
 */
import * as THREE from 'three';
import type { Silhouette } from './shadowCaster';
import { isTouchDevice } from './graphicsSettings';
import { onCanvasCacheReset } from './canvasReset';

const MODEL_URL = '/assets/models/player1_fighter_jet.glb';
const FOV = 30;

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let envTex: THREE.Texture | null = null;
let lastUse = 0;
let idleTimer: number | null = null;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
const bankGroup = new THREE.Group(); // roll about the nose axis + pitch
const holder = new THREE.Group();
bankGroup.add(holder);
scene.add(bankGroup);
{
  scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x14532d, 1.1));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.4);
  key.position.set(-1.2, 3, 1.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7dd3fc, 1.3);
  rim.position.set(1.5, 1, -2);
  scene.add(rim);
}

onCanvasCacheReset(() => dropRenderer());

/**
 * Purple paint job. The hull material ("steel-01") ships with every UV collapsed to (0,0) (its panel texture showed
 * as one flat dark texel), so the hull is painted a solid purple and the panel texture is re-mapped triplanar in jet
 * space (world -> holder, where the jet is 1 unit long) ONLY as low-contrast shading: panel seams / recesses darken
 * a little (fake ambient occlusion) and break up the gloss, plus a cavity term darkens the underside and tucked-in
 * faces. Reads as painted metal with detail rather than a flat purple block.
 */
const worldToJet = new THREE.Matrix4();
/** per-player paint: P1 purple, P2 red, P3 navy blue, P4 emerald (the same model, recoloured per draw) */
export const JET_PAINT = [0x7b3fd0, 0xc81e24, 0x1f3f9e, 0x0f9f62] as const;
const hullMats: THREE.MeshStandardMaterial[] = [];
let paintNow = -1;
function setPaint(hex: number): void {
  if (hex === paintNow) return;
  paintNow = hex;
  for (const m of hullMats) m.color.setHex(hex);
}
function triplanarHull(mat: THREE.MeshStandardMaterial): void {
  const tex = mat.map;
  if (!tex) return;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  mat.normalMap = null; // its UVs are collapsed too
  mat.metalness = 0.35;
  mat.roughness = 0.38;
  mat.color.set(JET_PAINT[0]); // purple by default; setPaint() recolours per draw
  hullMats.push(mat);
  paintNow = JET_PAINT[0];
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWorldToJet = { value: worldToJet };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform mat4 uWorldToJet;
varying vec3 vTriPos;
varying vec3 vTriNrm;`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vTriPos = (uWorldToJet * modelMatrix * vec4(transformed, 1.0)).xyz;
        vTriNrm = normalize(mat3(uWorldToJet) * mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vTriPos;
varying vec3 vTriNrm;
float triLum = 0.5;`)
      .replace(
        '#include <map_fragment>',
        `{
          vec3 w = pow(abs(normalize(vTriNrm)), vec3(4.0));
          w /= max(1e-4, w.x + w.y + w.z);
          vec3 p = vTriPos * 7.0; // fine panel scale
          vec4 tx = texture2D(map, p.zy);
          vec4 ty = texture2D(map, p.xz);
          vec4 tz = texture2D(map, p.xy);
          vec4 tc = tx * w.x + ty * w.y + tz * w.z;
          triLum = dot(tc.rgb, vec3(0.333));
          // paint + panel-seam AO (low contrast) + cavity: faces turned down / inward sit in shadow
          float ao = mix(0.72, 1.0, smoothstep(0.12, 0.6, triLum));
          float cavity = mix(0.62, 1.0, smoothstep(-0.7, 0.35, normalize(vTriNrm).y));
          diffuseColor.rgb *= ao * cavity;
        }`
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * mix(1.25, 0.85, triLum), 0.05, 1.0);`);
  };
  mat.customProgramCacheKey = () => 'jet-hull-paint';
  mat.needsUpdate = true;
}

/** call right before rendering: jet space follows the banking holder */
function syncHullSpace(): void {
  scene.updateMatrixWorld(true);
  worldToJet.copy(holder.matrixWorld).invert();
}

export function jetModelReady(): boolean {
  return loadState === 'ready';
}

export function ensureJetModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(MODEL_URL);
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const k = 1 / Math.max(1e-6, size.z); // 1 unit = nose-to-tail length
    model.scale.multiplyScalar(k);
    model.position.set(-c.x * k, -c.y * k, -c.z * k);
    const touch = isTouchDevice();
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat, i) => {
        const pm = mat as THREE.MeshPhysicalMaterial;
        // the hull is near-black: a touch more env reflection reads it as polished metal against the jungle
        if (pm.isMeshStandardMaterial) pm.envMapIntensity = 1.6;
        if (touch && pm.isMeshPhysicalMaterial) {
          // mobile: plain PBR (no clearcoat / specular lobes) keeps the jet inside the 60 FPS budget
          const sm = new THREE.MeshStandardMaterial({
            map: pm.map, normalMap: pm.normalMap, metalnessMap: pm.metalnessMap, roughnessMap: pm.roughnessMap,
            emissiveMap: pm.emissiveMap, emissive: pm.emissive, emissiveIntensity: pm.emissiveIntensity,
            color: pm.color, metalness: pm.metalness, roughness: pm.roughness, transparent: pm.transparent,
            opacity: pm.opacity, side: pm.side, depthWrite: pm.depthWrite, blending: pm.blending, envMapIntensity: 1.6,
          });
          if (Array.isArray(m.material)) m.material[i] = sm;
          else m.material = sm;
        }
        const cur = (Array.isArray(m.material) ? m.material[i] : m.material) as THREE.MeshStandardMaterial;
        if (cur.name === 'steel-01' || (pm.name === 'steel-01')) triplanarHull(cur);
      });
    });
    holder.add(model);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[jet3d] model load failed', err);
      loadState = 'failed';
    }
  );
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !isTouchDevice(), premultipliedAlpha: true, powerPreference: 'high-performance' });
    } catch {
      return null;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    rendererW = 0;
    rendererH = 0;
    void import('three/examples/jsm/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
      if (!renderer || envTex) return;
      const pm = new THREE.PMREMGenerator(renderer);
      envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      pm.dispose();
      scene.environment = envTex;
    });
    idleTimer = window.setInterval(() => {
      if (renderer && performance.now() - lastUse > 4000) dropRenderer();
    }, 1500);
  }
  return renderer;
}

function dropRenderer(): void {
  if (idleTimer !== null) {
    window.clearInterval(idleTimer);
    idleTimer = null;
  }
  if (envTex) {
    envTex.dispose();
    envTex = null;
    scene.environment = null;
  }
  if (renderer) {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer = null;
  }
}

/**
 * Render + composite the jet centred at (x, y), `size` px nose-to-tail.
 * bank: radians, + = right wing dips (strafing right); pitch: radians, + = nose up toward the lens (climbing).
 */
export function drawJet3D(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, bank: number, pitch: number, alpha = 1, paint: number = JET_PAINT[0], shadow?: Silhouette): boolean {
  ensureJetModel();
  if (loadState !== 'ready') return false;
  const r = getRenderer();
  if (!r) return false;
  lastUse = performance.now();
  const css = Math.ceil(size * 1.5);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
  const pw = Math.max(16, Math.round(css * pr));
  if (pw !== rendererW || pw !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, pw, false);
    rendererW = pw;
    rendererH = pw;
  }
  // camera above and a little behind the jet, screen-up = nose (+Z); screen-right = -X, so +bank about +Z dips it
  const dist = 1.5 / (2 * Math.tan(((FOV / 2) * Math.PI) / 180)) * 0.86;
  camera.aspect = 1;
  camera.up.set(0, 0, 1);
  camera.position.set(0, dist * 0.95, -dist * 0.3);
  camera.lookAt(0, 0, 0.04);
  camera.updateProjectionMatrix();
  bankGroup.rotation.set(-pitch, 0, bank, 'ZXY');
  setPaint(paint);
  syncHullSpace();
  r.render(scene, camera);
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= Math.max(0, alpha);
  ctx.drawImage(r.domElement, 0, 0, pw, pw, x - css / 2, y - css / 2, css, css);
  ctx.restore();
  shadow?.capture(r.domElement, 0, 0, pw, pw, css, css); // ground-shadow stencil (drawn next frame, under everything)
  return true;
}

/**
 * Stage 3-1 (side-scroller): the same jet in side profile, nose pointing screen-right (+X). The camera sits off the
 * jet's left flank, a little above, so the top of the fuselage reads; climbing pitches the nose up and rolls the
 * wings slightly into the turn. Renders only a wide rectangle around the jet; `size` = nose-to-tail px.
 */
export function drawJetSide3D(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, pitch: number, roll: number, alpha = 1, paint: number = JET_PAINT[0]): boolean {
  ensureJetModel();
  if (loadState !== 'ready') return false;
  const r = getRenderer();
  if (!r) return false;
  lastUse = performance.now();
  const cssW = Math.ceil(size * 1.3);
  const cssH = Math.ceil(size * 0.8);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
  const pw = Math.max(16, Math.round(cssW * pr));
  const ph = Math.max(16, Math.round(cssH * pr));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }
  const aspect = cssW / cssH;
  // horizontal view span = 1.3 units (1 unit = the jet's length = `size` px)
  const dist = 1.3 / (2 * Math.tan(((FOV / 2) * Math.PI) / 180) * aspect);
  camera.aspect = aspect;
  camera.up.set(0, 1, 0);
  // off the left flank (-X) => screen-right = +Z = the nose; a touch above (the 0.18 rad top-down tilt)
  camera.position.set(-dist * Math.cos(0.18), dist * Math.sin(0.18), 0);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  // pitch about the wing axis (+ = nose up), roll about the nose axis
  bankGroup.rotation.set(-pitch, 0, roll, 'ZXY');
  setPaint(paint);
  syncHullSpace();
  r.render(scene, camera);
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= Math.max(0, alpha);
  ctx.drawImage(r.domElement, 0, 0, pw, ph, x - cssW / 2, y - cssH / 2, cssW, cssH);
  ctx.restore();
  return true;
}
