/**
 * Stage 3-1 boss "SANCTUM DRAGON": a live 3D cathedral dragon flying in side profile (it faces the jets, screen-left).
 * public/assets/models/sanctum_dragon_boss.glb = cathedral_sanctum_dragon.glb, textures resized, then gltfpack -cc
 * (meshopt, ~1.1 MB). Static sculpt (no skeleton): it flies with a vertex-shader rig - both wings beat from the
 * shoulders with a lagging wave to the tips, the long tail whips in an S-curve, the neck bobs against the beat and the
 * jaw opens for the laser / plasma attacks.
 * Model space (normalised to a 1.9 span, centred): nose = +Z (head at z ~ +0.8), back = +Y, wings along X leaving the
 * body at |x| ~ 0.25 around z ~ 0.4..0.6, tail down to z ~ -0.9.
 *
 * World/camera space: a perspective camera at the origin looks down -Z (a side view of the sky). The jets' flight
 * plane is at depth planeDepth(); the depth-dive attack sends the dragon far behind it (small, hazy, out of reach).
 * Full-viewport transparent renderer composited by the side-scrolling stage.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/sanctum_dragon_boss.glb';
const FOV = 40;
/** wingspan in world units */
export const DRAGON_SPAN = 8;

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
let portraitUrl: string | null = null;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 400);
const posG = new THREE.Group();
const headingG = new THREE.Group(); // turns the nose to screen-left with a 3/4 tilt toward the lens
const pitchG = new THREE.Group(); // + = nose up
const rollG = new THREE.Group(); // bank about the nose axis
posG.add(headingG);
headingG.add(pitchG);
pitchG.add(rollG);
scene.add(posG);
const mouthMarker = new THREE.Object3D();
const chestMarker = new THREE.Object3D();
const tmpV = new THREE.Vector3();

const uniforms = {
  uPhase: { value: 0 },
  uTime: { value: 0 },
  uFlapAmp: { value: 0.45 },
  uGlide: { value: 0 },
  uJaw: { value: 0 },
  uHurt: { value: 0 },
  uGlow: { value: 0 },
};

const fog = new THREE.Fog(0xb9d3e6, 30, 160);
{
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x4a5a3a, 2.0));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.8);
  sun.position.set(-8, 10, 12);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffb27a, 1.4);
  rim.position.set(10, 2, -6);
  scene.add(rim);
  scene.fog = fog;
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function sanctumSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function sanctumReady(): boolean {
  return loadState === 'ready';
}

function rigMaterial(mat: THREE.MeshStandardMaterial, toRoot: THREE.Matrix4): THREE.MeshStandardMaterial {
  const m = mat.clone();
  const toLocal = toRoot.clone().invert();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uToRoot: { value: toRoot }, uToLocal: { value: toLocal } });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uPhase; uniform float uTime; uniform float uFlapAmp; uniform float uGlide; uniform float uJaw;
        uniform mat4 uToRoot; uniform mat4 uToLocal;
        varying float vHead;
        vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
        void sanctumRig(inout vec3 p, inout vec3 n) {
          float ax = abs(p.x);
          float sx = p.x < 0.0 ? -1.0 : 1.0;
          // wings: everything outboard of the shoulders
          float wm = smoothstep(0.21, 0.34, ax);
          vec2 piv = vec2(0.25 * sx, 0.12);
          float lagv = (ax - 0.25) * 2.2;
          float ang = (sin(uPhase - lagv) * uFlapAmp * (1.0 - uGlide * 0.7) + 0.05 - uGlide * 0.25) * wm * (0.8 + 0.45 * smoothstep(0.35, 0.9, ax));
          float a = ang * sx;
          p.xy = piv + rot2(p.xy - piv, a);
          n.xy = rot2(n.xy, a);
          p.z -= uGlide * 0.25 * wm * max(0.0, ax - 0.25); // swept back in the dive
          // tail: travelling S-wave, strongest at the tip
          float tm = smoothstep(-0.05, -0.85, p.z) * (1.0 - wm);
          float tw = uTime * 2.4 + p.z * 5.0;
          p.x += sin(tw) * 0.11 * tm * tm;
          p.y += cos(tw * 0.8) * 0.05 * tm;
          // neck / head: bobs against the beat
          float hm = smoothstep(0.5, 0.72, p.z) * (1.0 - wm);
          p.y += sin(uPhase + 1.5) * 0.025 * hm;
          // jaw: the lower half of the snout swings down about the hinge
          float jm = smoothstep(0.66, 0.74, p.z) * (1.0 - smoothstep(0.2, 0.3, p.y)) * (1.0 - wm);
          vec2 hinge = vec2(0.24, 0.64);
          vec2 yz = vec2(p.y, p.z) - hinge;
          float ja = -uJaw * 0.45 * jm;
          yz = rot2(yz, ja);
          p.y = hinge.x + yz.x;
          p.z = hinge.y + yz.y;
          n.yz = rot2(n.yz, ja);
          vHead = smoothstep(0.64, 0.8, p.z) * smoothstep(0.08, 0.22, p.y) * (1.0 - wm); // head only, not the front claws
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 rp = (uToRoot * vec4(transformed, 1.0)).xyz;
          vec3 rn = normalize(mat3(uToRoot) * objectNormal);
          sanctumRig(rp, rn);
          transformed = (uToLocal * vec4(rp, 1.0)).xyz;
          #ifndef FLAT_SHADED
            vNormal = normalize(normalMatrix * normalize(mat3(uToLocal) * rn));
          #endif
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uHurt; uniform float uGlow; varying float vHead;`)
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.55, 0.45), uHurt * 0.22);
        gl_FragColor.rgb += vec3(1.0, 0.45, 0.85) * uGlow * vHead * 0.9;`
      );
  };
  m.customProgramCacheKey = () => 'sanctum-rig';
  return m;
}

export function ensureSanctumModel(): void {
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
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const rootInv = root.matrixWorld.clone().invert();
    const box = new THREE.Box3().setFromObject(root, true);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const norm = 1.9 / Math.max(1e-6, size.x); // the rig thresholds assume the 1.9-wide normalised space
    const touch = isTouchDevice();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      const toRoot = rootInv.clone().multiply(mesh.matrixWorld);
      toRoot.premultiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
      toRoot.premultiply(new THREE.Matrix4().makeScale(norm, norm, norm));
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const rigged = mats.map((mm) => {
        let sm = mm as THREE.MeshStandardMaterial;
        const pm = mm as THREE.MeshPhysicalMaterial;
        if (touch && pm.isMeshPhysicalMaterial) {
          sm = new THREE.MeshStandardMaterial({
            map: pm.map, normalMap: pm.normalMap, metalnessMap: pm.metalnessMap, roughnessMap: pm.roughnessMap,
            emissiveMap: pm.emissiveMap, emissive: pm.emissive, emissiveIntensity: pm.emissiveIntensity,
            color: pm.color, metalness: pm.metalness, roughness: pm.roughness, side: pm.side,
          });
        }
        return rigMaterial(sm, toRoot);
      });
      mesh.material = Array.isArray(mesh.material) ? rigged : rigged[0];
    });
    const k = DRAGON_SPAN / 1.9;
    const holder = new THREE.Group(); // scale * normalise * recentre = the space the rig works in
    holder.scale.setScalar(k * norm);
    const inner = new THREE.Group();
    inner.position.set(-c.x, -c.y, -c.z);
    inner.add(root);
    holder.add(inner);
    rollG.add(holder);
    mouthMarker.position.set(0, 0.2 * k, 0.84 * k);
    chestMarker.position.set(0, 0.0, 0.3 * k);
    rollG.add(mouthMarker);
    rollG.add(chestMarker);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[sanctum] model load failed', err);
      loadState = 'failed';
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
    renderer.toneMappingExposure = 1.3;
    rendererW = 0;
    rendererH = 0;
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
  if (renderer) {
    renderer.dispose();
    releaseGlCanvas(renderer.domElement);
    renderer.forceContextLoss();
    renderer = null;
  }
}

function unitsPerPx(depth: number, viewH: number): number {
  return (2 * depth * Math.tan(((FOV / 2) * Math.PI) / 180)) / viewH;
}

/** Depth of the jets' flight plane: the dragon there is ~45% of the screen width (bigger on narrow portrait screens). */
export function sanctumPlaneDepth(viewW: number, viewH: number): number {
  const portrait = viewH > viewW * 1.1;
  const spanPx = portrait ? viewW * 0.78 : 0.46 * Math.min(viewW, viewH * 1.8);
  return DRAGON_SPAN / (spanPx * unitsPerPx(1, viewH));
}

export function sanctumProject(x: number, y: number, depth: number, viewW: number, viewH: number): { sx: number; sy: number; pxPerUnit: number } {
  const u = unitsPerPx(depth, viewH);
  return { sx: viewW / 2 + x / u, sy: viewH / 2 - y / u, pxPerUnit: 1 / u };
}

export function sanctumUnproject(sx: number, sy: number, depth: number, viewW: number, viewH: number): { x: number; y: number } {
  const u = unitsPerPx(depth, viewH);
  return { x: (sx - viewW / 2) * u, y: -(sy - viewH / 2) * u };
}

export interface SanctumPose {
  x: number;
  y: number;
  depth: number;
  /** extra yaw on top of facing screen-left (+ = nose swings toward the lens) */
  yaw: number;
  pitch: number;
  roll: number;
  flapRate: number;
  flapAmp: number;
  glide: number;
  jaw: number;
  glow: number;
  hurt: number;
  /** haze colour of the sky behind (deep dives fade into it) */
  fogColor: number;
}

export interface SanctumFrame {
  canvas: HTMLCanvasElement;
  srcW: number;
  srcH: number;
  mouthX: number;
  mouthY: number;
  chestX: number;
  chestY: number;
  /** on-screen wingspan */
  spanPx: number;
}

let flapPhase = 0;
let clock = 0;

export function renderSanctum(viewW: number, viewH: number, dt: number, pose: SanctumPose): SanctumFrame | null {
  ensureSanctumModel();
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  lastUse = performance.now();
  const ratio = isTouchDevice() ? 0.6 : 0.85;
  const pw = Math.max(64, Math.round(viewW * ratio));
  const ph = Math.max(36, Math.round(viewH * ratio));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }
  const step = Math.max(0, Math.min(0.1, dt));
  clock += step;
  flapPhase = (flapPhase + step * ((Math.PI * 2) / 0.95) * pose.flapRate) % (Math.PI * 2);
  uniforms.uPhase.value = flapPhase;
  uniforms.uTime.value = clock;
  uniforms.uFlapAmp.value = pose.flapAmp;
  uniforms.uGlide.value = pose.glide;
  uniforms.uJaw.value = pose.jaw;
  uniforms.uGlow.value = pose.glow;
  uniforms.uHurt.value = pose.hurt;
  fog.color.setHex(pose.fogColor);
  const pd = sanctumPlaneDepth(viewW, viewH);
  fog.near = pd * 0.9;
  fog.far = pd * 5.5;

  const bob = -Math.cos(flapPhase) * 0.18 * (1 - pose.glide);
  posG.position.set(pose.x, pose.y + bob, -pose.depth);
  // nose to screen-left (-X) turned ~25 deg toward the lens so the near wing spreads open
  headingG.rotation.set(0, -Math.PI / 2 + 0.44 + pose.yaw, 0);
  pitchG.rotation.set(-pose.pitch, 0, 0);
  rollG.rotation.set(0, 0, pose.roll);
  posG.updateMatrixWorld(true);

  camera.aspect = viewW / viewH;
  camera.position.set(0, 0, 0);
  camera.lookAt(0, 0, -1);
  camera.updateProjectionMatrix();
  r.render(scene, camera);

  mouthMarker.getWorldPosition(tmpV);
  const mp = sanctumProject(tmpV.x, tmpV.y, -tmpV.z, viewW, viewH);
  chestMarker.getWorldPosition(tmpV);
  const cp = sanctumProject(tmpV.x, tmpV.y, -tmpV.z, viewW, viewH);
  const bp = sanctumProject(pose.x, pose.y, pose.depth, viewW, viewH);
  return { canvas: r.domElement, srcW: pw, srcH: ph, mouthX: mp.sx, mouthY: mp.sy, chestX: cp.sx, chestY: cp.sy, spanPx: DRAGON_SPAN * bp.pxPerUnit };
}

/** One-time radio portrait (head close-up, jaw open) as a data URL; null until the model is ready. */
export function sanctumPortrait(): string | null {
  if (portraitUrl) return portraitUrl;
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  const S = 256;
  r.setPixelRatio(1);
  r.setSize(S, S, false);
  rendererW = S;
  rendererH = S;
  uniforms.uPhase.value = Math.PI * 0.5;
  uniforms.uFlapAmp.value = 0.4;
  uniforms.uGlide.value = 0;
  uniforms.uJaw.value = 0.8;
  uniforms.uGlow.value = 0.25;
  uniforms.uHurt.value = 0;
  const k = DRAGON_SPAN / 1.9;
  // head-on-ish: nose toward the lens, framed on the head
  posG.position.set(0, -0.25 * k, -3.2 * k);
  headingG.rotation.set(0, 0.5, 0);
  pitchG.rotation.set(0.15, 0, 0);
  rollG.rotation.set(0, 0, 0);
  posG.updateMatrixWorld(true);
  mouthMarker.getWorldPosition(tmpV);
  camera.aspect = 1;
  camera.position.set(0, 0, 0);
  camera.lookAt(tmpV.x * 0.8, tmpV.y * 0.8, tmpV.z);
  camera.updateProjectionMatrix();
  const f = scene.fog;
  scene.fog = null;
  r.render(scene, camera);
  scene.fog = f;
  try {
    portraitUrl = r.domElement.toDataURL('image/png');
  } catch {
    portraitUrl = null;
  }
  rendererW = 0;
  return portraitUrl;
}
