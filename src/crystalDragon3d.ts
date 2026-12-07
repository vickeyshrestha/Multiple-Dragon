/**
 * Live 3D "Crystalwing" kaiju dragon for the second (Two-Headed) Quesadilla fight in the True Final Stage.
 * Model: public/assets/models/crystalwing_dragon.glb (skinned, textures resized to 512 px, gltfpack -cc).
 *
 * The pack has no forward-flight cycle, only hovering clips, so:
 *   - 'fly'  = lv3_lvup (big wing beats, looped)
 *   - 'roar' = lv2_show (rears its head while hovering)
 * The engine moves the whole dragon through a real perspective camera space (camera at the origin looking down -Z,
 * fov 40, units ~ metres), so distance, turns, banking and the final charge into the lens are true 3D.
 *
 * ONE shared offscreen WebGLRenderer (created lazily, released after 4 s idle, rebuilt after a context loss) renders
 * the full viewport at a reduced pixel ratio; the engine composites the canvas into its 2D pass.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { onCanvasCacheReset } from './canvasReset';

const MODEL_URL = '/assets/models/crystalwing_dragon.glb';
const FOV = 40;
/** longest bounding-box side after normalising (wingspan / nose-to-tail), in camera-space metres */
const MODEL_SIZE = 4.6;

export type DragonAnim = 'fly' | 'roar';

export interface DragonPose {
  /** camera space: x right, y up, z toward the viewer (visible depths are negative) */
  x: number;
  y: number;
  z: number;
  /** 0 = facing the camera (+Z); PI/2 = facing screen-right */
  yaw: number;
  /** nose up, radians */
  pitch: number;
  /** bank, radians (positive = right wing down) */
  roll: number;
  anim: DragonAnim;
  animSpeed?: number;
}

export interface DragonFrame {
  canvas: HTMLCanvasElement;
  /** head and body centre in viewport pixels */
  headX: number;
  headY: number;
  bodyX: number;
  bodyY: number;
  /** false when the dragon is behind the camera / fully off screen */
  visible: boolean;
}

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let root: THREE.Object3D | null = null;
let headBone: THREE.Object3D | null = null;
let headFallback = new THREE.Vector3();
let mixer: THREE.AnimationMixer | null = null;
const actions: Partial<Record<DragonAnim, THREE.AnimationAction>> = {};
let currentAnim: DragonAnim | null = null;

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 400);
const pivot = new THREE.Group();
const tmpV = new THREE.Vector3();
{
  scene.add(new THREE.HemisphereLight(0xe0efff, 0x8b8f9c, 1.35));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4); // crisp Himalayan daylight from the upper left
  sun.position.set(-6, 10, 6);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fd6ff, 1.4); // icy back rim so the dark scales read against the sky
  rim.position.set(4, 3, -8);
  scene.add(rim);
  scene.add(pivot);
}

onCanvasCacheReset(() => dropRenderer());

export function dragonModelReady(): boolean {
  return loadState === 'ready';
}

export function ensureDragonModel(): Promise<void> {
  if (loadState !== 'idle') return Promise.resolve();
  loadState = 'loading';
  return load().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[crystalDragon3d] model failed to load', err);
      loadState = 'failed';
    }
  );
}

async function load(): Promise<void> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(MODEL_URL);
  const model = gltf.scene;
  model.traverse((o) => {
    o.frustumCulled = false; // skinned bounds are stale while animating
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        const sm = mat as THREE.MeshStandardMaterial;
        if (sm.isMeshStandardMaterial) {
          sm.roughness = Math.min(sm.roughness, 0.55);
          sm.metalness = Math.max(sm.metalness, 0.15);
          sm.envMapIntensity = 1;
        }
      }
    }
    if (!headBone && (o as THREE.Bone).isBone && /head/i.test(o.name) && !/end|top|nub/i.test(o.name)) headBone = o;
  });

  mixer = new THREE.AnimationMixer(model);
  const fly = gltf.animations.find((c) => c.name === 'lv3_lvup') ?? gltf.animations[0];
  const roar = gltf.animations.find((c) => c.name === 'lv2_show') ?? fly;
  if (fly) actions.fly = mixer.clipAction(fly);
  if (roar) actions.roar = mixer.clipAction(roar);
  actions.fly?.play();
  currentAnim = 'fly';
  mixer.setTime(0.2);
  model.updateMatrixWorld(true);

  // normalise: centre the posed bounds on the pivot and scale the longest side to MODEL_SIZE
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const s = MODEL_SIZE / Math.max(size.x, size.y, size.z, 1e-6);
  const holder = new THREE.Group();
  holder.scale.setScalar(s);
  holder.position.set(-centre.x * s, -centre.y * s, -centre.z * s);
  holder.add(model);
  // fallback head point (model faces +Z): front of the box, upper third
  headFallback = new THREE.Vector3(0, (box.max.y - centre.y) * s * 0.55, (box.max.z - centre.z) * s * 0.85);
  pivot.add(holder);
  root = holder;
}

function dropRenderer(): void {
  if (!renderer) return;
  try {
    renderer.dispose();
    renderer.forceContextLoss();
  } catch {
    /* already lost */
  }
  renderer = null;
  rendererW = rendererH = 0;
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    try {
      const canvas = document.createElement('canvas');
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
    } catch {
      renderer = null;
      return null;
    }
  }
  if (idleTimer === null) {
    idleTimer = window.setInterval(() => {
      if (performance.now() - lastUse > 4000) {
        dropRenderer();
        if (idleTimer !== null) window.clearInterval(idleTimer);
        idleTimer = null;
      }
    }, 2000);
  }
  return renderer;
}

function setAnim(anim: DragonAnim): void {
  if (anim === currentAnim) return;
  const next = actions[anim];
  const prev = currentAnim ? actions[currentAnim] : undefined;
  if (!next) return;
  next.reset();
  next.setLoop(anim === 'roar' ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  next.clampWhenFinished = true;
  next.play();
  if (prev) prev.crossFadeTo(next, 0.35, false);
  currentAnim = anim;
}

/** Project a camera-space point to viewport pixels. */
export function projectDragonPoint(x: number, y: number, z: number, viewW: number, viewH: number): { x: number; y: number; behind: boolean } {
  camera.aspect = viewW / viewH;
  camera.updateProjectionMatrix();
  tmpV.set(x, y, z).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * viewW, y: (-tmpV.y * 0.5 + 0.5) * viewH, behind: z > -camera.near };
}

/** Camera-space point on the plane z = depth under a viewport pixel (used to aim the dragon's stare at a fighter). */
export function unprojectDragonPoint(px: number, py: number, depth: number, viewW: number, viewH: number): THREE.Vector3 {
  const halfH = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * -depth;
  const halfW = halfH * (viewW / viewH);
  return new THREE.Vector3(((px / viewW) * 2 - 1) * halfW, (1 - (py / viewH) * 2) * halfH, depth);
}

/** Advance the animation by dt and render the dragon at `pose` into a viewport-sized transparent canvas. */
export function renderDragon(viewW: number, viewH: number, dt: number, pose: DragonPose): DragonFrame | null {
  if (loadState !== 'ready' || !root || !mixer) return null;
  const r = getRenderer();
  if (!r) return null;
  lastUse = performance.now();

  const touch = isTouchDevice();
  // the close-up fills the screen: keep it sharp; far away it is small, so a lower ratio is invisible
  const near = pose.z > -14;
  const ratio = touch ? (near ? 0.7 : 0.55) : near ? 1 : 0.75;
  const pw = Math.max(64, Math.round(viewW * ratio));
  const ph = Math.max(36, Math.round(viewH * ratio));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }

  setAnim(pose.anim);
  mixer.timeScale = pose.animSpeed ?? 1;
  mixer.update(Math.min(0.1, Math.max(0, dt)));

  pivot.position.set(pose.x, pose.y, pose.z);
  pivot.rotation.set(-pose.pitch, pose.yaw, -pose.roll, 'YXZ');
  pivot.updateMatrixWorld(true);

  camera.aspect = viewW / viewH;
  camera.position.set(0, 0, 0);
  camera.lookAt(0, 0, -1);
  camera.updateProjectionMatrix();
  r.render(scene, camera);

  if (headBone) headBone.getWorldPosition(tmpV);
  else tmpV.copy(headFallback).applyMatrix4(pivot.matrixWorld);
  const head = projectDragonPoint(tmpV.x, tmpV.y, tmpV.z, viewW, viewH);
  const body = projectDragonPoint(pose.x, pose.y, pose.z, viewW, viewH);
  const margin = viewW * 0.6;
  const visible = !body.behind && body.x > -margin && body.x < viewW + margin && body.y > -margin && body.y < viewH + margin;
  return { canvas: r.domElement, headX: head.x, headY: head.y, bodyX: body.x, bodyY: body.y, visible };
}
