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
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/player1_fighter_jet.glb';
const FOV = 30;

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
// a failed (or stalled) download used to stick for the whole browser session (the jet stayed a yellow triangle until
// a restart, mostly on iPhones): retry a few times, and ignore a late answer from an abandoned attempt
let loadGen = 0;
let loadAttempts = 0;
let loadStartedAt = 0;
let loadFailedAt = 0;
const LOAD_STALL_MS = 25000;
const LOAD_RETRY_MS = 2500;
const LOAD_MAX_ATTEMPTS = 6;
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

/**
 * Showcase look (pre-stage jet inspection and boss-intro beats only): a crisp key, a cold rim and a warm under-fill
 * on top of the gameplay rig, glossier / deeper-AO hull shading and a stronger reflection. `applyLook(0)` restores
 * the exact gameplay look, and every gameplay draw applies the current boost (0 unless a cinematic beat is running).
 */
const showLights: Array<{ l: THREE.DirectionalLight; base: number }> = [];
{
  const add = (c: number, i: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(c, 0);
    l.position.set(x, y, z);
    l.visible = false;
    scene.add(l);
    showLights.push({ l, base: i });
  };
  add(0xfff0dc, 1.7, 1.6, 3.2, 2.4); // crisp warm key (the low sun)
  add(0x9ad8ff, 3.2, -2.2, 1.4, -3.0); // cold rim from behind
  add(0xffb27a, 0.9, 0.2, -2.5, 0.8); // warm bounce under the wings
}
const uShow = { value: 0 };
const envMats: Array<{ m: THREE.MeshStandardMaterial; base: number }> = [];
let boost = 0;
let lookNow = -1;
function applyLook(k: number): void {
  if (k === lookNow) return;
  lookNow = k;
  for (const s of showLights) {
    s.l.visible = k > 0.001;
    s.l.intensity = s.base * k;
  }
  uShow.value = k;
  for (const e of envMats) e.m.envMapIntensity = e.base * (1 - 0.3 * k); // the studio env washed the paint pastel against the bright cinematic sky
}
/** cinematic zoom: render the gameplay jets at a higher resolution while the boss-intro camera is zoomed in on them */
let resScale = 1;
export function setJetResolutionScale(k: number): void {
  resScale = Math.round(Math.max(1, Math.min(2.5, k)) * 2) / 2; // 0.5 steps: no renderer resize every frame
}

/** boss-intro beats: 0..1 showcase emphasis on the gameplay jets (always ramp back to 0 when combat starts) */
export function setJetShowcaseBoost(k: number): void {
  boost = Math.max(0, Math.min(1, k));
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
    shader.uniforms.uShow = uShow;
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
uniform float uShow;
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
          // (showcase: deeper panel AO + crevice shading)
          float ao = mix(mix(0.72, 0.5, uShow), 1.0, smoothstep(0.12, 0.6, triLum));
          float cavity = mix(mix(0.62, 0.42, uShow), 1.0, smoothstep(-0.7, 0.35, normalize(vTriNrm).y));
          diffuseColor.rgb *= ao * cavity;
          // cinematic-only detail (showcase / boss-intro beats): engraved panel lines, anti-aliased with fwidth and
          // faded out once they get too fine to resolve, so the hull reads as built-up metal panels, not plastic
          if (uShow > 0.001) {
            vec3 q = vTriPos * vec3(5.0, 5.0, 3.2);
            vec3 fw = max(fwidth(q), vec3(1e-4));
            vec3 gd = 0.5 - abs(fract(q) - 0.5); // distance to the nearest panel seam (cells)
            vec3 ln = (1.0 - smoothstep(vec3(0.006), vec3(0.006) + fw * 1.3, gd)) * (1.0 - smoothstep(vec3(0.06), vec3(0.16), fw));
            float line = max(ln.z, ln.y) * w.x + max(ln.x, ln.z) * w.y + max(ln.x, ln.y) * w.z;
            diffuseColor.rgb *= mix(1.0, 0.5, clamp(line, 0.0, 1.0) * uShow);
          }
        }`
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * mix(1.25, 0.85, triLum) * mix(1.0, 0.62, uShow), 0.05, 1.0);`);
  };
  mat.customProgramCacheKey = () => 'jet-hull-paint';
  mat.needsUpdate = true;
}

/**
 * Afterburner: the model's own exhaust is a few untextured emissive plume cones ("Material.003", with stacked torus rings "Material.004") that alias
 * into noisy cyan pixels at gameplay size. They are hidden and each one is replaced, at the same nozzle and length,
 * by a soft additive plume: a white-hot core cone inside a longer cyan glow cone, faded toward the tip and along the
 * silhouette (so it has no hard edges) and flickering slightly.
 */
const uPlumeTime = { value: 0 };
const plumeVert = `
varying vec2 vUv;
varying float vFacing;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vFacing = abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;
const plumeFrag = `
uniform vec3 uCore;
uniform vec3 uTail;
uniform float uGain;
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;
varying float vFacing;
void main() {
  float a = vUv.y; // 0 at the nozzle, 1 at the tip
  float flick = 0.86 + 0.14 * sin(uTime * 47.0 + uSeed * 6.0 + a * 18.0) * sin(uTime * 23.0 + uSeed);
  float I = pow(1.0 - a, 1.7) * pow(vFacing, 1.6) * uGain * flick;
  // shock diamonds: faint bright bands near the nozzle
  I *= 1.0 + 0.35 * smoothstep(0.55, 1.0, sin(a * 30.0 - uTime * 30.0)) * (1.0 - a);
  vec3 col = mix(uCore, uTail, smoothstep(0.0, 0.75, a));
  gl_FragColor = vec4(col, clamp(I, 0.0, 1.0));
}`;
function plumeMat(core: number, tail: number, gain: number, seed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uCore: { value: new THREE.Color(core) }, uTail: { value: new THREE.Color(tail) }, uGain: { value: gain }, uTime: uPlumeTime, uSeed: { value: seed } },
    vertexShader: plumeVert,
    fragmentShader: plumeFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true, // additive: draw order of the two faces cannot change the result
    fog: false,
    toneMapped: false,
  });
}
/** replace one spiky flame mesh (box in holder space) with the soft plume */
function addPlume(parent: THREE.Object3D, box: THREE.Box3, seed: number): void {
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const len = Math.max(0.02, size.z) * 1.15;
  const r = Math.max(0.006, Math.max(size.x, size.y) * 0.5);
  const make = (rNozzle: number, rTip: number, l: number, mat: THREE.ShaderMaterial) => {
    const g = new THREE.CylinderGeometry(rTip, rNozzle, l, 18, 1, true);
    g.rotateX(-Math.PI / 2); // cylinder +Y (tip) -> -Z, behind the jet
    g.translate(c.x, c.y, box.max.z - l / 2);
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 10;
    parent.add(m);
  };
  make(r * 1.05, r * 0.35, len, plumeMat(0x7ff6ff, 0x1d4ed8, 0.75, seed)); // outer glow
  make(r * 0.62, r * 0.12, len * 0.62, plumeMat(0xffffff, 0x22d3ee, 1.0, seed + 1.7)); // white-hot core
}

/** call right before rendering: jet space follows the banking holder */
function syncHullSpace(): void {
  uPlumeTime.value = (performance.now() / 1000) % 1000;
  scene.updateMatrixWorld(true);
  worldToJet.copy(holder.matrixWorld).invert();
}

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function jetModelSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function jetModelReady(): boolean {
  return loadState === 'ready';
}

export function ensureJetModel(): void {
  if (loadState === 'ready') return;
  const now = performance.now();
  if (loadState === 'loading' && now - loadStartedAt < LOAD_STALL_MS) return;
  if (loadState === 'failed' && now - loadFailedAt < LOAD_RETRY_MS) return;
  if (loadState !== 'idle' && loadAttempts >= LOAD_MAX_ATTEMPTS) {
    loadState = 'failed'; // give up for this session (the 2D fallback keeps the stage playable)
    return;
  }
  if (loadState === 'loading') console.warn('[jet3d] model load stalled: retrying');
  const gen = ++loadGen;
  loadAttempts++;
  loadStartedAt = now;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(MODEL_URL);
    if (gen !== loadGen) return; // an abandoned (stalled) attempt: a newer one owns the model
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const k = 1 / Math.max(1e-6, size.z); // 1 unit = nose-to-tail length
    model.scale.multiplyScalar(k);
    model.position.set(-c.x * k, -c.y * k, -c.z * k);
    const touch = isTouchDevice();
    model.updateMatrixWorld(true);
    const flames: THREE.Mesh[] = [];
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const m0 = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material;
      if (m0?.name === 'Material.003') {
        flames.push(m); // the exhaust plume cones
        return;
      }
      if (m0?.name === 'Material.004') {
        m.visible = false; // the little torus "shock rings" stacked along each plume (they alias into speckle)
        return;
      }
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
        if (cur.isMeshStandardMaterial) envMats.push({ m: cur, base: cur.envMapIntensity });
        if (cur.name === 'steel-01' || (pm.name === 'steel-01')) triplanarHull(cur);
      });
    });
    // spiky flame meshes -> soft additive afterburner plumes (boxes in holder space: the model is not parented yet)
    flames.forEach((f, i) => {
      f.visible = false;
      addPlume(holder, new THREE.Box3().setFromObject(f, true), i * 2.3);
    });
    holder.add(model);
  })().then(
    () => {
      if (gen === loadGen) loadState = 'ready';
    },
    (err) => {
      if (gen !== loadGen) return;
      console.warn('[jet3d] model load failed', err);
      loadState = 'failed';
      loadFailedAt = performance.now();
    }
  );
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !isTouchDevice(), premultipliedAlpha: true, powerPreference: 'high-performance' });
      watchGlCanvas(renderer.domElement);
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
      if (renderer && performance.now() - lastUse > GL_IDLE_MS) dropRenderer();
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
    releaseGlCanvas(renderer.domElement);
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
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75) * resScale;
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
  applyLook(boost);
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
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75) * resScale;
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
  applyLook(boost);
  setPaint(paint);
  syncHullSpace();
  r.render(scene, camera);
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= Math.max(0, alpha);
  ctx.drawImage(r.domElement, 0, 0, pw, ph, x - cssW / 2, y - cssH / 2, cssW, cssH);
  ctx.restore();
  return true;
}

/** one jet of a showcase formation, in jet units (1 = nose-to-tail; nose = +Z, wings = X, up = +Y) */
export interface ShowcaseJet {
  pos: [number, number, number];
  /** roll about the nose (+ = right wing down), pitch (+ = nose up), yaw (+ = nose toward -X) */
  bank: number;
  pitch: number;
  yaw: number;
  paint: number;
}
export interface ShowcaseCam {
  eye: [number, number, number];
  target: [number, number, number];
  up: [number, number, number];
  fov: number;
}

/**
 * Pre-stage / boss-intro showcase: renders the whole formation through a free perspective camera into a (w x h) rect
 * at (x, y), with the showcase lights / shading and dense distance fog in the stage's mood colour. Everything it
 * changes on the shared scene (fog, camera lens, look, position) is put back before it returns, so the very next
 * gameplay draw renders exactly as before.
 */
export function drawJetShowcase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  jets: ShowcaseJet[],
  cam: ShowcaseCam,
  fog: { color: number; near: number; far: number },
  alpha = 1
): boolean {
  ensureJetModel();
  if (loadState !== 'ready' || jets.length === 0 || w < 8 || h < 8) return false;
  const r = getRenderer();
  if (!r) return false;
  lastUse = performance.now();
  // full-screen pass: cap the pixel count so the showcase stays inside the frame budget
  const sc = Math.min(1, 1600 / w, isTouchDevice() ? 0.75 : 1);
  const pw = Math.max(16, Math.round(w * sc));
  const ph = Math.max(16, Math.round(h * sc));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }
  camera.fov = cam.fov;
  camera.aspect = w / h;
  camera.near = 0.02;
  camera.far = 250;
  camera.position.set(...cam.eye);
  camera.up.set(...cam.up).normalize();
  camera.lookAt(...cam.target);
  camera.updateProjectionMatrix();
  const prevFog = scene.fog;
  scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);
  applyLook(1);
  r.autoClear = false;
  r.clear();
  for (const j of jets) {
    bankGroup.position.set(...j.pos);
    bankGroup.rotation.set(-j.pitch, j.yaw, j.bank, 'YXZ');
    setPaint(j.paint);
    syncHullSpace();
    r.render(scene, camera);
  }
  // restore the gameplay rig exactly
  r.autoClear = true;
  bankGroup.position.set(0, 0, 0);
  bankGroup.rotation.set(0, 0, 0);
  scene.fog = prevFog;
  applyLook(boost);
  camera.fov = FOV;
  camera.near = 0.05;
  camera.far = 20;
  camera.updateProjectionMatrix();
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= Math.max(0, alpha);
  ctx.drawImage(r.domElement, 0, 0, pw, ph, x, y, w, h);
  ctx.restore();
  return true;
}
