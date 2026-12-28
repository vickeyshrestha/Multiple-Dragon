/**
 * Stage 2-2 final boss: the rigged stone golem (crossover from Sudeshans Roar's Swan Lake Citadel).
 * public/assets/models/stage2_2_golem.glb = the original "stone-golem-rigged.glb" (its full 178k-vertex mesh and
 * 2K JPEG textures, meshopt-compressed) plus every clip the Sudeshans Roar copy carries, so he plays all of them:
 *   walk, run (his own), km_warrior_idle_b_inplace, km_idle_relaxed, angry_01, km_battle_cry, km_taunt, km_victory
 * Skinned with a real skeleton (24 bones), driven by an AnimationMixer; the stage sets the clip and its time every
 * frame (cross-fading from the previous clip), so the render is a pure function of the boss state.
 * Rendered by an orthographic camera into a square offscreen canvas the side-scroller blits at the boss position.
 */
import * as THREE from 'three';
import { isTouchDevice, useFullModels } from './graphicsSettings';
import { glIdleMs, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/stage2_2_golem.glb';
/** phones / tablets in a browser: the same model with 1K textures (a quarter of the memory; Safari kills a tab that holds too much) */
const MODEL_URL_LITE = '/assets/models/stage2_2_golem_lite.glb';
export type GolemClip =
  | 'walk'
  | 'run'
  | 'km_warrior_idle_b_inplace'
  | 'km_idle_relaxed'
  | 'angry_01'
  | 'km_battle_cry'
  | 'km_taunt'
  | 'km_victory';
/** clip lengths in seconds (measured from the model) */
export const GOLEM_CLIP_LEN: Record<GolemClip, number> = {
  walk: 1.0,
  run: 0.63,
  km_warrior_idle_b_inplace: 4.97,
  km_idle_relaxed: 3.73,
  angry_01: 3.5,
  km_battle_cry: 2.47,
  km_taunt: 2.97,
  km_victory: 2.97,
};
/** standing height in world units (the heroes are 178) */
export const GOLEM_H = 420;
/** side of the square render box (world units) and the height above his feet at its centre */
export const GOLEM_BOX = 760;
export const GOLEM_CY = 300;

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererPx = 0;
let lastUse = 0;
let idleTimer: number | null = null;
let mixer: THREE.AnimationMixer | null = null;
const actions = new Map<GolemClip, THREE.AnimationAction>();
let hips: THREE.Object3D | null = null;
const hipsRest = new THREE.Vector3();
const mats: THREE.MeshStandardMaterial[] = [];
/** the golem's clips (shared with the Stage 2-2 Krampus, whose rig has the same bones) */
let clips: THREE.AnimationClip[] = [];
/** world units per model unit, and the model's feet line (model units) */
let unitK = 1;

const scene = new THREE.Scene();
const half = GOLEM_BOX / 2;
const camera = new THREE.OrthographicCamera(-half, half, half, -half, 1, 6000);
const leanG = new THREE.Group();
const yawG = new THREE.Group();
const squashG = new THREE.Group();
leanG.add(yawG);
yawG.add(squashG);
scene.add(leanG);
const emberLight = new THREE.PointLight(0xff7a2a, 0, 900, 1.4);
emberLight.position.set(0, 260, 200);
scene.add(emberLight);
{
  scene.add(new THREE.HemisphereLight(0xe6eeff, 0x3b3226, 1.6));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.7);
  key.position.set(-300, 600, 700);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffa860, 1.8); // warm dusk rim like the Pokhara sunset
  rim.position.set(500, 300, -600);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x8fc7ff, 0.8);
  fill.position.set(600, 100, 400);
  scene.add(fill);
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function golemSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

/** the golem's animation clips and his hips' rest height (model units), once loaded (empty before) */
export function golemClips(): { clips: THREE.AnimationClip[]; hipsY: number } {
  return { clips, hipsY: hipsRest.y };
}

export function golemReady(): boolean {
  return loadState === 'ready';
}

export function ensureGolemModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(isTouchDevice() && !useFullModels() ? MODEL_URL_LITE : MODEL_URL);
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    // bind-pose bounds: feet on y = 0, centred in x / z, scaled to GOLEM_H
    const box = new THREE.Box3().setFromObject(root, true);
    unitK = GOLEM_H / Math.max(1e-6, box.max.y - box.min.y);
    const c = box.getCenter(new THREE.Vector3());
    root.position.set(-c.x, -box.min.y, -c.z);
    const holder = new THREE.Group();
    holder.scale.setScalar(unitK);
    holder.add(root);
    squashG.add(holder);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false; // the skinned bounds don't follow the animation
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) {
        const sm = m as THREE.MeshStandardMaterial;
        sm.emissive = new THREE.Color(0, 0, 0);
        mats.push(sm);
      }
    });
    hips = root.getObjectByName('Hips') ?? null;
    if (hips) hipsRest.copy(hips.position);
    clips = gltf.animations;
    mixer = new THREE.AnimationMixer(root);
    for (const clip of gltf.animations) {
      const a = mixer.clipAction(clip);
      a.play();
      a.setEffectiveWeight(0);
      actions.set(clip.name as GolemClip, a);
    }
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[golem] model load failed', err);
      loadState = 'failed';
      // a dropped download retries a few seconds later (the next render call restarts the load)
      window.setTimeout(() => {
        if (loadState === 'failed') loadState = 'idle';
      }, 4000);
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
    renderer.toneMappingExposure = 1.25;
    rendererPx = 0;
    idleTimer = window.setInterval(() => {
      if (renderer && performance.now() - lastUse > glIdleMs()) dropRenderer();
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

export interface GolemPose {
  /** rotation about the vertical axis: +PI/2 faces screen-right, -PI/2 screen-left (a little toward the lens) */
  yaw: number;
  clip: GolemClip;
  /** seconds into `clip` (looping clips wrap) */
  t: number;
  /** the clip being faded out, its time, and the fade (0 = all prev, 1 = all clip) */
  prev: GolemClip | null;
  prevT: number;
  blend: number;
  /** vertical squash (crouch before a leap, landing) */
  squash: number;
  /** forward lean in radians (charging) */
  lean: number;
  /** white hurt flash 0..1, molten glow 0..1 (enraged), fade-out 0..1 (death) */
  hurt: number;
  glow: number;
  fade: number;
  time: number;
}

/** Render the golem into a square canvas covering GOLEM_BOX world units centred GOLEM_CY above his feet. */
export function renderGolem(pose: GolemPose, px: number): HTMLCanvasElement | null {
  ensureGolemModel();
  if (loadState !== 'ready' || !mixer) return null;
  const r = getRenderer();
  if (!r) return null;
  lastUse = performance.now();
  const ratio = isTouchDevice() ? 0.55 : 0.75;
  const size = Math.max(128, Math.min(1100, Math.round(px * ratio)));
  if (size !== rendererPx) {
    r.setPixelRatio(1);
    r.setSize(size, size, false);
    rendererPx = size;
  }
  // deterministic mixer state: weights + times from the pose
  for (const [name, a] of actions) {
    const w = name === pose.clip ? pose.blend : name === pose.prev ? 1 - pose.blend : 0;
    a.setEffectiveWeight(w);
    if (w > 0) {
      const len = GOLEM_CLIP_LEN[name];
      const t = name === pose.clip ? pose.t : pose.prevT;
      a.time = ((t % len) + len) % len;
    }
  }
  mixer.update(0);
  // walk / run in place: the boss logic moves him, so the hips keep their rest x / z
  if (hips) {
    hips.position.x = hipsRest.x;
    hips.position.z = hipsRest.z;
  }
  const flash = pose.hurt;
  const g = pose.glow * (0.7 + 0.3 * Math.sin(pose.time * 5));
  for (const m of mats) {
    m.emissive.setRGB(flash * 0.6 + g * 0.55, flash * 0.6 + g * 0.18, flash * 0.6 + g * 0.04);
    m.transparent = pose.fade > 0;
    m.opacity = 1 - pose.fade;
    m.depthWrite = pose.fade <= 0;
  }
  emberLight.intensity = g * 3;
  yawG.rotation.set(0, pose.yaw, 0);
  squashG.scale.set(1 + pose.squash * 0.35, 1 - pose.squash, 1 + pose.squash * 0.35);
  // lean forward along his facing: a tilt about the screen-depth axis, pivoting at the feet
  leanG.rotation.set(0, 0, -pose.lean * Math.sign(Math.sin(pose.yaw)));
  scene.updateMatrixWorld(true);
  // slightly elevated orthographic side view
  camera.position.set(0, GOLEM_CY + 260, 2000);
  camera.lookAt(0, GOLEM_CY, 0);
  camera.updateProjectionMatrix();
  r.render(scene, camera);
  return r.domElement;
}
