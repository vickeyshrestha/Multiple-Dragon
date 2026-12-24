/**
 * Stage 1-2 mid-boss "CHOVAR KO PUTALI": a live 3D mushroom-fungi dragon.
 * public/assets/models/chovar_ko_putali.glb = mushroom_fungi_dragon.glb (static sculpt, no rig), textures resized to
 * 1024 px (gltf-transform) then gltfpack -cc -si 0.1 (meshopt, ~117k tris, 1.5 MB).
 *
 * The sculpt has no skeleton, so it flies with a vertex-shader rig: both wings beat from the shoulders (a lagging wave
 * runs out to the tips, sweep-back when gliding), the tail whips in an S-curve, the neck bobs against the beat and the
 * hanging legs tuck back. Model space: nose = +Z, wings along X, back = +Y.
 *
 * World/camera space: a real perspective camera at the origin looks down -Z onto the jungle. The jets' flight plane
 * sits at depth planeDepth(); the dragon can dive deep below it (small, hazed by fog, out of the jets' reach) or rise
 * past it toward the lens (huge). Full-viewport transparent renderer composited by the shmup stage.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/chovar_ko_putali.glb';
const FOV = 40;
/** wingspan in world units */
export const CHOVAR_SPAN = 8;
/** the sculpt stands with its body turned ~14 deg off +Z (measured from a top view) */
let BODY_YAW = 0.253;
export function setChovarBodyYaw(v: number): void {
  BODY_YAW = v;
}

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
let portraitUrl: string | null = null;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 200);
const yawG = new THREE.Group(); // heading in the screen plane (0 = nose up the screen)
const pitchG = new THREE.Group(); // + = nose toward the camera (climbing)
const rollG = new THREE.Group(); // + = right wing dips
const base = new THREE.Group(); // model (+Z nose, +Y back) -> world (nose +Y, back toward the lens +Z)
yawG.add(pitchG);
pitchG.add(rollG);
rollG.add(base);
scene.add(yawG);
const headMarker = new THREE.Object3D();
const snoutMarker = new THREE.Object3D();
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();

const uniforms = {
  uPhase: { value: 0 },
  uTime: { value: 0 },
  uFlapAmp: { value: 0.5 },
  uGlide: { value: 0 },
  uHurt: { value: 0 },
};

{
  scene.add(new THREE.HemisphereLight(0xe6f4ff, 0x2a4d2a, 2.1));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
  sun.position.set(-6, 9, 14);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9ae6b4, 1.2);
  rim.position.set(8, -6, 4);
  scene.add(rim);
  scene.fog = new THREE.Fog(0x4f7d5e, 18, 95); // the deeper (nearer the jungle) the hazier
  base.rotation.set(Math.PI / 2, 0, Math.PI, 'ZYX');
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function chovarSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function chovarReady(): boolean {
  return loadState === 'ready';
}

/** Model-space rig (see file header). Positions are deformed in the sculpt's root space via per-mesh matrices. */
function rigMaterial(mat: THREE.MeshStandardMaterial, toRoot: THREE.Matrix4): THREE.MeshStandardMaterial {
  const m = mat.clone();
  const toLocal = toRoot.clone().invert();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uToRoot: { value: toRoot }, uToLocal: { value: toLocal } });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uPhase; uniform float uTime; uniform float uFlapAmp; uniform float uGlide;
        uniform mat4 uToRoot; uniform mat4 uToLocal;
        vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
        void chovarRig(inout vec3 p, inout vec3 n) {
          float ax = abs(p.x);
          float sx = p.x < 0.0 ? -1.0 : 1.0;
          // wings: everything outboard of the shoulders, above the legs
          float wm = smoothstep(0.2, 0.42, ax) * smoothstep(-0.32, -0.08, p.y);
          vec2 piv = vec2(0.21 * sx, 0.12);
          float lagv = (ax - 0.21) * 2.4;
          float ang = (sin(uPhase - lagv) * uFlapAmp * (1.0 - uGlide * 0.75) + 0.12 - uGlide * 0.3) * wm * (0.75 + 0.5 * smoothstep(0.3, 0.9, ax));
          float a = ang * sx;
          p.xy = piv + rot2(p.xy - piv, a);
          n.xy = rot2(n.xy, a);
          p.z -= uGlide * 0.32 * wm * max(0.0, ax - 0.21); // swept back while gliding / diving
          // tail: travelling S-wave
          float tm = smoothstep(-0.12, -0.62, p.z);
          float tw = uTime * 2.6 + p.z * 5.5;
          p.x += sin(tw) * 0.085 * tm * tm;
          p.y += cos(tw * 0.8) * 0.03 * tm;
          // neck / head: bobs against the wing beat, reaching forward
          float hm = smoothstep(0.18, 0.5, p.z) * (1.0 - wm);
          p.y += sin(uPhase + 1.4) * 0.03 * hm;
          // legs: tucked back under the belly in flight
          float lm = smoothstep(-0.16, -0.42, p.y) * (1.0 - wm) * (1.0 - tm);
          float lift = (-0.16 - p.y) * lm;
          p.z -= lift * 0.85;
          p.y += lift * 0.45;
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 rp = (uToRoot * vec4(transformed, 1.0)).xyz;
          vec3 rn = normalize(mat3(uToRoot) * objectNormal);
          chovarRig(rp, rn);
          transformed = (uToLocal * vec4(rp, 1.0)).xyz;
          // the normal chunks ran before begin_vertex: hand the rigged normal straight to the lighting
          #ifndef FLAT_SHADED
            vNormal = normalize(normalMatrix * normalize(mat3(uToLocal) * rn));
          #endif
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uHurt;`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.35, 0.15), uHurt * 0.4);`);
  };
  m.customProgramCacheKey = () => 'chovar-rig';
  return m;
}

export function ensureChovarModel(): void {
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
    // the rig thresholds assume the sculpt's native ~1.9-wide space, centred
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      const toRoot = rootInv.clone().multiply(mesh.matrixWorld);
      // recentre on the body, then undo the sculpt's ~14 deg body twist so the wings lie along X / nose along +Z
      toRoot.premultiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
      toRoot.premultiply(new THREE.Matrix4().makeRotationY(BODY_YAW));
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const rigged = mats.map((mm) => rigMaterial(mm as THREE.MeshStandardMaterial, toRoot));
      mesh.material = Array.isArray(mesh.material) ? rigged : rigged[0];
    });
    const k = CHOVAR_SPAN / Math.max(1e-6, size.x);
    const holder = new THREE.Group(); // scale * body-yaw fix * recentre: the same space the rig works in
    holder.scale.setScalar(k);
    holder.rotation.y = BODY_YAW;
    const inner = new THREE.Group();
    inner.position.set(-c.x, -c.y, -c.z);
    inner.add(root);
    holder.add(inner);
    base.add(holder);
    // head / snout reference points (model space, scaled): mouth ~ front of the mushroom-capped head
    headMarker.position.set(0, 0.2 * k, 0.5 * k);
    snoutMarker.position.set(0, 0.16 * k, 0.75 * k);
    base.add(headMarker);
    base.add(snoutMarker);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[chovar] model load failed', err);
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
    renderer.toneMappingExposure = 1.35;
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

/** World units per screen px at a given depth (distance from the lens). */
function unitsPerPx(depth: number, viewH: number): number {
  return (2 * depth * Math.tan(((FOV / 2) * Math.PI) / 180)) / viewH;
}

/** Depth of the jets' flight plane: the wingspan there is ~42% of the screen's short-ish side. */
export function planeDepth(viewW: number, viewH: number): number {
  const spanPx = 0.42 * Math.min(viewW, viewH * 1.45);
  return CHOVAR_SPAN / (spanPx * unitsPerPx(1, viewH));
}

export function chovarProject(x: number, y: number, depth: number, viewW: number, viewH: number): { sx: number; sy: number; pxPerUnit: number } {
  const u = unitsPerPx(depth, viewH);
  return { sx: viewW / 2 + x / u, sy: viewH / 2 - y / u, pxPerUnit: 1 / u };
}

export function chovarUnproject(sx: number, sy: number, depth: number, viewW: number, viewH: number): { x: number; y: number } {
  const u = unitsPerPx(depth, viewH);
  return { x: (sx - viewW / 2) * u, y: -(sy - viewH / 2) * u };
}

export interface ChovarPose {
  /** world position: x/y in units, depth = distance below the lens (larger = deeper toward the jungle) */
  x: number;
  y: number;
  depth: number;
  heading: number;
  pitch: number;
  roll: number;
  flapRate: number;
  flapAmp: number;
  glide: number;
  hurt: number;
}

export interface ChovarFrame {
  canvas: HTMLCanvasElement;
  srcW: number;
  srcH: number;
  /** mouth (screen px) and the unit direction the fire leaves in */
  mouthX: number;
  mouthY: number;
  dirX: number;
  dirY: number;
  bodyX: number;
  bodyY: number;
  /** on-screen wingspan */
  spanPx: number;
}

let flapPhase = 0;
let clock = 0;

export function renderChovar(viewW: number, viewH: number, dt: number, pose: ChovarPose): ChovarFrame | null {
  ensureChovarModel();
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
  flapPhase = (flapPhase + step * ((Math.PI * 2) / 0.85) * pose.flapRate) % (Math.PI * 2);
  uniforms.uPhase.value = flapPhase;
  uniforms.uTime.value = clock;
  uniforms.uFlapAmp.value = pose.flapAmp;
  uniforms.uGlide.value = pose.glide;
  uniforms.uHurt.value = pose.hurt;

  const bob = -Math.cos(flapPhase) * 0.12 * (1 - pose.glide);
  yawG.position.set(pose.x, pose.y, -pose.depth + bob);
  yawG.rotation.set(0, 0, pose.heading);
  pitchG.rotation.set(pose.pitch, 0, 0);
  rollG.rotation.set(0, pose.roll, 0);
  yawG.updateMatrixWorld(true);

  camera.aspect = viewW / viewH;
  camera.position.set(0, 0, 0);
  camera.lookAt(0, 0, -1);
  camera.updateProjectionMatrix();
  r.render(scene, camera);

  headMarker.getWorldPosition(tmpV);
  snoutMarker.getWorldPosition(tmpV2);
  const hp = chovarProject(tmpV.x, tmpV.y, -tmpV.z, viewW, viewH);
  const sp = chovarProject(tmpV2.x, tmpV2.y, -tmpV2.z, viewW, viewH);
  let dx = sp.sx - hp.sx;
  let dy = sp.sy - hp.sy;
  const dl = Math.hypot(dx, dy);
  if (dl < 1e-3) {
    dx = -Math.sin(pose.heading);
    dy = -Math.cos(pose.heading);
  } else {
    dx /= dl;
    dy /= dl;
  }
  const bp = chovarProject(pose.x, pose.y, pose.depth, viewW, viewH);
  return { canvas: r.domElement, srcW: pw, srcH: ph, mouthX: sp.sx, mouthY: sp.sy, dirX: dx, dirY: dy, bodyX: bp.sx, bodyY: bp.sy, spanPx: CHOVAR_SPAN * bp.pxPerUnit };
}

/** One-time radio portrait (head-on, wings up) as a data URL; null until the model is ready. */
export function chovarPortrait(): string | null {
  if (portraitUrl) return portraitUrl;
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  const W = 256;
  const H = 256;
  r.setPixelRatio(1);
  r.setSize(W, H, false);
  rendererW = W;
  rendererH = H;
  uniforms.uPhase.value = Math.PI * 0.5;
  uniforms.uFlapAmp.value = 0.5;
  uniforms.uGlide.value = 0;
  uniforms.uHurt.value = 0;
  // head-on: nose toward the lens, slightly from above
  yawG.position.set(0, -0.6, -11);
  yawG.rotation.set(0, 0, 0);
  pitchG.rotation.set(1.2, 0, 0);
  rollG.rotation.set(0, 0, 0);
  yawG.updateMatrixWorld(true);
  camera.aspect = 1;
  camera.position.set(0, 0, 0);
  camera.lookAt(0, 0, -1);
  camera.updateProjectionMatrix();
  const fog = scene.fog;
  scene.fog = null;
  r.render(scene, camera);
  scene.fog = fog;
  try {
    portraitUrl = r.domElement.toDataURL('image/png');
  } catch {
    portraitUrl = null;
  }
  rendererW = 0;
  return portraitUrl;
}
