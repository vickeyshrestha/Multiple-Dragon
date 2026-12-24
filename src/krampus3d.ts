/**
 * Stage 2-2 mid-boss: KRAMPUS, the rigged horned winter demon (replaces the crystal storm dragon).
 * public/assets/models/stage2_2_krampus.glb = "krampus-rigged.glb" (300k tris, 2K textures, meshopt-compressed);
 * stage2_2_krampus_lite.glb on phones / tablets (1K textures, 30% of the triangles).
 * His own clips are only 'walk' and 'run'; his skeleton has exactly the bones of the Stage 2-2 stone golem, so the
 * golem's extra clips drive him too (rotations as-is, the hips' height scaled to his shorter legs):
 *   km_battle_cry (roar), km_taunt (beckon), angry_01 (both fists overhead and down: the slam),
 *   km_warrior_idle_b_inplace (fighting stance), km_idle_relaxed, km_victory
 * Skinned mesh + AnimationMixer; the stage sets the clip and its time every frame (with a cross-fade), so the render
 * is a pure function of the boss state. Orthographic side view into a square offscreen canvas, like the golem.
 */
import * as THREE from 'three';
import { isTouchDevice, useFullModels } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';
import { ensureGolemModel, golemClips, golemSettled } from './stoneGolem3d';

const MODEL_URL = '/assets/models/stage2_2_krampus.glb';
const MODEL_URL_LITE = '/assets/models/stage2_2_krampus_lite.glb';

export type KrampusClip = 'walk' | 'run' | 'km_warrior_idle_b_inplace' | 'km_idle_relaxed' | 'angry_01' | 'km_battle_cry' | 'km_taunt' | 'km_victory';
export const KRAMPUS_CLIP_LEN: Record<KrampusClip, number> = {
  walk: 1.0,
  run: 0.62,
  km_warrior_idle_b_inplace: 4.97,
  km_idle_relaxed: 3.73,
  angry_01: 3.5,
  km_battle_cry: 2.47,
  km_taunt: 2.97,
  km_victory: 2.97,
};
/** standing height in world units (the heroes are 178) */
export const KRAMPUS_H = 360;
/** side of the square render box (world units) and the height above his feet at its centre */
export const KRAMPUS_BOX = 700;
export const KRAMPUS_CY = 250;

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererPx = 0;
let lastUse = 0;
let idleTimer: number | null = null;
let mixer: THREE.AnimationMixer | null = null;
const actions = new Map<KrampusClip, THREE.AnimationAction>();
let hips: THREE.Object3D | null = null;
const hipsRest = new THREE.Vector3();
let modelRoot: THREE.Object3D | null = null;
/** the golem's clips are added once they are in (the golem loads with the stage anyway) */
let borrowed = false;
const mats: THREE.MeshStandardMaterial[] = [];

const scene = new THREE.Scene();
const half = KRAMPUS_BOX / 2;
const camera = new THREE.OrthographicCamera(-half, half, half, -half, 1, 6000);
const leanG = new THREE.Group();
const yawG = new THREE.Group();
const squashG = new THREE.Group();
leanG.add(yawG);
yawG.add(squashG);
scene.add(leanG);
/** hellish ember glow when he is enraged */
const emberLight = new THREE.PointLight(0xff3b1a, 0, 900, 1.4);
emberLight.position.set(0, 240, 220);
scene.add(emberLight);
{
  scene.add(new THREE.HemisphereLight(0xe6eeff, 0x2e2620, 1.5));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
  key.position.set(-300, 600, 700);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9a60, 2.0); // warm dusk rim
  rim.position.set(500, 300, -600);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x8fc7ff, 0.8);
  fill.position.set(600, 100, 400);
  scene.add(fill);
}

onCanvasCacheReset(() => dropRenderer());

export function krampusSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function ensureKrampusModel(): void {
  ensureGolemModel();
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(useFullModels() ? MODEL_URL : MODEL_URL_LITE);
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root, true);
    const unitK = KRAMPUS_H / Math.max(1e-6, box.max.y - box.min.y);
    const c = box.getCenter(new THREE.Vector3());
    root.position.set(-c.x, -box.min.y, -c.z);
    const holder = new THREE.Group();
    holder.scale.setScalar(unitK);
    holder.add(root);
    squashG.add(holder);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) {
        const sm = m as THREE.MeshStandardMaterial;
        sm.emissive = new THREE.Color(0, 0, 0);
        mats.push(sm);
      }
    });
    hips = root.getObjectByName('Hips') ?? null;
    if (hips) hipsRest.copy(hips.position);
    modelRoot = root;
    mixer = new THREE.AnimationMixer(root);
    for (const clip of gltf.animations) addClip(clip.name as KrampusClip, clip);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[krampus] model load failed', err);
      loadState = 'failed';
      window.setTimeout(() => {
        if (loadState === 'failed') loadState = 'idle';
      }, 4000);
    }
  );
}

function addClip(name: KrampusClip, clip: THREE.AnimationClip): void {
  if (!mixer || actions.has(name)) return;
  const a = mixer.clipAction(clip);
  a.play();
  a.setEffectiveWeight(0);
  actions.set(name, a);
}

/** Pull in the golem's extra clips (once both models are in): his hips' height track scaled to Krampus's legs. */
function borrowGolemClips(): void {
  if (borrowed || !mixer || !golemSettled()) return;
  const { clips, hipsY } = golemClips();
  if (!clips.length) return;
  borrowed = true;
  const k = hipsY > 1e-6 ? hipsRest.y / hipsY : 1;
  for (const src of clips) {
    if (src.name === 'walk' || src.name === 'run') continue; // his own
    const tracks = src.tracks.map((t) => {
      if (!t.name.startsWith('Hips.position')) return t.clone();
      const c = t.clone();
      const v = c.values;
      for (let i = 0; i < v.length; i += 3) {
        // keep his own rest x / z, scale the height (crouches, the slam's dip)
        v[i] = hipsRest.x;
        v[i + 1] *= k;
        v[i + 2] = hipsRest.z;
      }
      return c;
    });
    addClip(src.name as KrampusClip, new THREE.AnimationClip(src.name, src.duration, tracks));
  }
  void modelRoot;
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

export interface KrampusPose {
  /** rotation about the vertical axis: +PI/2 faces screen-right, -PI/2 screen-left (a little toward the lens) */
  yaw: number;
  clip: KrampusClip;
  t: number;
  prev: KrampusClip | null;
  prevT: number;
  blend: number;
  squash: number;
  /** forward lean (radians) */
  lean: number;
  hurt: number;
  /** ember glow 0..1 (enraged) */
  glow: number;
  fade: number;
  time: number;
}

/** a clip he can actually play right now (a borrowed clip not in yet falls back to the fighting stance / walk) */
export function krampusHas(clip: KrampusClip): boolean {
  return actions.has(clip);
}

/** Render Krampus into a square canvas covering KRAMPUS_BOX world units centred KRAMPUS_CY above his feet. */
export function renderKrampus(pose: KrampusPose, px: number): HTMLCanvasElement | null {
  ensureKrampusModel();
  if (loadState !== 'ready' || !mixer) return null;
  borrowGolemClips();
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
  const fallback = (c: KrampusClip | null): KrampusClip | null => (c && !actions.has(c) ? 'walk' : c);
  const clip = fallback(pose.clip) as KrampusClip;
  const prev = fallback(pose.prev);
  for (const [name, a] of actions) {
    let w = name === clip ? pose.blend : name === prev ? 1 - pose.blend : 0;
    if (clip === prev && name === clip) w = 1;
    a.setEffectiveWeight(w);
    if (w > 0) {
      const len = KRAMPUS_CLIP_LEN[name];
      const t = name === clip ? (clip === pose.clip ? pose.t : 0) : pose.prevT;
      a.time = ((t % len) + len) % len;
    }
  }
  mixer.update(0);
  // walk / run in place: the boss logic moves him
  if (hips) {
    hips.position.x = hipsRest.x;
    hips.position.z = hipsRest.z;
  }
  const flash = pose.hurt;
  const g = pose.glow * (0.7 + 0.3 * Math.sin(pose.time * 6));
  for (const m of mats) {
    // (his light fur takes emissive far more than the golem's dark stone: keep both subtle)
    m.emissive.setRGB(flash * 0.3 + g * 0.16, flash * 0.3 + g * 0.02, flash * 0.3 + g * 0.01);
    m.transparent = pose.fade > 0;
    m.opacity = 1 - pose.fade;
    m.depthWrite = pose.fade <= 0;
  }
  emberLight.intensity = g * 1.6;
  yawG.rotation.set(0, pose.yaw, 0);
  squashG.scale.set(1 + pose.squash * 0.35, 1 - pose.squash, 1 + pose.squash * 0.35);
  leanG.rotation.set(0, 0, -pose.lean * Math.sign(Math.sin(pose.yaw)));
  scene.updateMatrixWorld(true);
  camera.position.set(0, KRAMPUS_CY + 240, 2000);
  camera.lookAt(0, KRAMPUS_CY, 0);
  camera.updateProjectionMatrix();
  r.render(scene, camera);
  return r.domElement;
}
