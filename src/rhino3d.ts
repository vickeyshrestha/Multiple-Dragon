/**
 * Live 3D "depressed" rhino (True Final Stage street bystanders), rendered every frame through a real perspective
 * camera instead of pre-baked side-view frames.
 *
 * - the rigged walk cycle plays per rhino (its own SkeletonUtils clone + AnimationMixer, pelvis root drift cancelled),
 *   with the sad neck / head droop applied on top
 * - 3-axis rotation: yaw follows the rhino's actual walking direction (turns visibly through the camera instead of a
 *   mirror flip, angles into the lane when steering across depth), pitch follows the ground slope + a walk nod, and
 *   the body banks into turns
 * - parallax depth: the camera azimuth follows the rhino's screen x (you see its near flank / rump as it passes the
 *   middle of the screen) and the elevation follows its depth lane (near lane = looking down more steeply)
 * - real soft PCF shadow cast onto an invisible ground plane, composited with the body
 * - budget: ONE shared offscreen WebGLRenderer created lazily, released after a few idle seconds, rebuilt after a
 *   context loss; nothing renders when no rhino is on screen (max 2 alive)
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/depressed_3d_rhino.glb';
const FOV = 26;
const DROOP_WALK = 0.14;
const DROOP_STAND = 0.38;

interface RhinoRig {
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction | null;
  pin: THREE.Object3D | null;
  pinRestX: number;
  pinRestZ: number;
  baseX: number;
  baseZ: number;
  neck: THREE.Object3D | null;
  head: THREE.Object3D | null;
  used: number;
}

let template: THREE.Group | null = null;
let clip: THREE.AnimationClip | null = null;
let cloneFn: ((o: THREE.Object3D) => THREE.Object3D) | null = null;
let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
/** rest-pose length along +X and height (model units) */
let modelLen = 2;
const rigs = new Map<string, RhinoRig>();

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 80);
const SUN_DIR = new THREE.Vector3(-0.85, 1.5, -0.55).normalize();
const sun = new THREE.DirectionalLight(0xfff1dc, 0.5);
const shadowGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.42, transparent: true, depthWrite: false })
);
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const parentQ = new THREE.Quaternion();
const AXIS_Z = new THREE.Vector3(0, 0, 1);
{
  scene.add(new THREE.HemisphereLight(0xf3f6ff, 0x6b6257, 1.6));
  sun.castShadow = true;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.01;
  sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(sun.target);
  const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
  key.position.set(-1.2, 2.2, 2.0);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc8d8ff, 0.9);
  rim.position.set(1.5, 1.2, -1.5);
  scene.add(rim);
  shadowGround.rotation.x = -Math.PI / 2;
  shadowGround.position.y = 0.002;
  shadowGround.receiveShadow = true;
  shadowGround.renderOrder = -1;
  scene.add(shadowGround);
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function rhinoModelSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function rhinoModelReady(): boolean {
  return loadState === 'ready';
}

export function ensureRhinoModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void loadTemplate().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[rhino3d] model load failed', err);
      loadState = 'failed';
    }
  );
}

async function loadTemplate(): Promise<void> {
  const [{ GLTFLoader }, { MeshoptDecoder }, SkeletonUtils] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    import('three/examples/jsm/utils/SkeletonUtils.js'),
  ]);
  cloneFn = (o) => SkeletonUtils.clone(o);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(MODEL_URL);
  clip = gltf.animations[0] ?? null;
  const model = gltf.scene;
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    }
  });
  // normalise: 1 unit = rest-pose height, centred on x/z = 0, standing on y = 0, facing +X (screen-right)
  const holder = new THREE.Group();
  holder.add(model);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder, true);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const k = 1 / Math.max(1e-6, size.y);
  holder.scale.setScalar(k);
  holder.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  modelLen = size.x * k;
  const root = new THREE.Group();
  root.add(holder);
  template = root;
}

function findBone(model: THREE.Object3D, prefix: string): THREE.Object3D | null {
  let hit: THREE.Object3D | null = null;
  model.traverse((o) => {
    if (!hit && o.name.startsWith(prefix)) hit = o;
  });
  return hit;
}

function acquire(id: string): RhinoRig | null {
  const have = rigs.get(id);
  if (have) return have;
  if (!template || !cloneFn) return null;
  const root = cloneFn(template) as THREE.Group;
  const holder = root.children[0];
  const model = holder.children[0];
  const mixer = new THREE.AnimationMixer(model);
  const action = clip ? mixer.clipAction(clip) : null;
  action?.play();
  mixer.setTime(0);
  root.updateMatrixWorld(true);
  const pin = findBone(model, 'Bip01_Pelvis');
  const rest = new THREE.Vector3();
  pin?.getWorldPosition(rest);
  const rig: RhinoRig = {
    root,
    model,
    mixer,
    action,
    pin,
    pinRestX: rest.x,
    pinRestZ: rest.z,
    baseX: holder.position.x,
    baseZ: holder.position.z,
    neck: findBone(model, 'Bip01_Neck'),
    head: findBone(model, 'Bip01_Head'),
    used: performance.now(),
  };
  rigs.set(id, rig);
  return rig;
}

/** Forget rhinos that have not been drawn for a while (they walked off / were removed). */
function sweep(now: number): void {
  for (const [id, rig] of rigs) {
    if (now - rig.used > 3000) {
      rig.mixer.stopAllAction();
      rigs.delete(id);
    }
  }
}

function droopBone(bone: THREE.Object3D | null, rad: number): void {
  if (!bone || !bone.parent) return;
  bone.parent.updateMatrixWorld(true);
  bone.parent.getWorldQuaternion(parentQ);
  tmpQ.setFromAxisAngle(AXIS_Z, -rad);
  const local = bone.quaternion.clone();
  bone.quaternion.copy(parentQ.clone().invert().multiply(tmpQ).multiply(parentQ).multiply(local));
}

function dropRenderer(): void {
  if (!renderer) return;
  try {
    renderer.dispose();
    releaseGlCanvas(renderer.domElement);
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
      watchGlCanvas(renderer.domElement);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch {
      renderer = null;
      return null;
    }
  }
  if (idleTimer === null) {
    idleTimer = window.setInterval(() => {
      const now = performance.now();
      sweep(now);
      if (now - lastUse > 4000) {
        dropRenderer();
        if (idleTimer !== null) window.clearInterval(idleTimer);
        idleTimer = null;
      }
    }, 2000);
  }
  return renderer;
}

export interface RhinoDrawOpts {
  id: string;
  /** screen x of the body centre / screen y of the ground under it */
  screenX: number;
  groundY: number;
  /** rhino height in CSS px */
  heightPx: number;
  /** walk-cycle time (animation seconds) */
  phase: number;
  standing: boolean;
  /** heading: 0 = walking screen-right, PI = screen-left, +PI/2 = straight at the camera */
  yaw: number;
  /** nose up (+) / down (-) in radians */
  pitch: number;
  /** bank: + leans toward the camera */
  roll: number;
  /** camera azimuth (parallax, radians: + = camera swung to the rhino's right side) and elevation */
  azimuth: number;
  elevation: number;
  flash?: number;
  tint?: boolean;
}

/** Pose, render and composite one rhino. Returns false (caller uses the baked sprite) when 3D is unavailable. */
export function drawRhino3D(ctx: CanvasRenderingContext2D, o: RhinoDrawOpts): boolean {
  ensureRhinoModel();
  if (loadState !== 'ready') return false;
  const rig = acquire(o.id);
  if (!rig) return false;
  const r = getRenderer();
  if (!r) return false;
  const now = performance.now();
  lastUse = now;
  rig.used = now;

  // ---- pose (root drift of the clip cancelled inside the un-rotated root, then the 3-axis rotation) ----
  const dur = clip?.duration ?? 1;
  rig.mixer.setTime(o.standing ? 0 : ((o.phase % dur) + dur) % dur);
  const holder = rig.root.children[0];
  rig.root.rotation.set(0, 0, 0);
  holder.position.x = rig.baseX;
  holder.position.z = rig.baseZ;
  rig.root.updateMatrixWorld(true);
  if (rig.pin) {
    rig.pin.getWorldPosition(tmpV);
    holder.position.x = rig.baseX - (tmpV.x - rig.pinRestX);
    holder.position.z = rig.baseZ - (tmpV.z - rig.pinRestZ);
  }
  rig.root.updateMatrixWorld(true);
  const total = o.standing ? DROOP_STAND : DROOP_WALK;
  // The mixer only rewrites a bone when its sampled value changes, so with a frozen clip time (game paused, rhino
  // standing) the droop would stack every frame and spin the head. Keep the clean pose and put it back after rendering.
  const neckRest = rig.neck ? rig.neck.quaternion.clone() : null;
  const headRest = rig.head ? rig.head.quaternion.clone() : null;
  droopBone(rig.neck, total * 0.55);
  droopBone(rig.head, total * 0.45);
  rig.root.rotation.set(o.roll, -o.yaw, o.pitch, 'YXZ');
  rig.root.updateMatrixWorld(true);

  // ---- framing (1 unit = rhino height) ----
  const H = o.heightPx;
  const span = Math.max(modelLen, 1) * 1.25;
  const cssW = Math.ceil(H * span * 1.15);
  const above = H * 1.45;
  const cssH = Math.ceil(above + H * 0.75);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
  const pw = Math.max(2, Math.round(cssW * pr));
  const ph = Math.max(2, Math.round(cssH * pr));
  // Grow-only drawing buffer: resizing a WebGL canvas reallocates its framebuffer (a GPU stall), and the frame size
  // changes every call (different models, depths, hop heights). Render into the bottom-left viewport instead.
  if (pw > rendererW || ph > rendererH) {
    rendererW = Math.max(rendererW, Math.ceil(pw / 64) * 64);
    rendererH = Math.max(rendererH, Math.ceil(ph / 64) * 64);
    r.setPixelRatio(1);
    r.setSize(rendererW, rendererH, false);
  }
  r.setViewport(0, 0, pw, ph);
  const fovR = (FOV * Math.PI) / 180;
  const dist = cssH / H / (2 * Math.tan(fovR / 2));
  camera.aspect = cssW / cssH;
  camera.fov = FOV;
  const ce = Math.cos(o.elevation);
  // look at a point so ground (0,0,0) sits `above` px from the top (vertical ndc offset solved for the tilt)
  const lookY = (above - cssH / 2) / H;
  camera.position.set(Math.sin(o.azimuth) * ce * dist, lookY + Math.sin(o.elevation) * dist, Math.cos(o.azimuth) * ce * dist);
  camera.lookAt(0, lookY, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // ---- real soft shadow ----
  const mapSize = isTouchDevice() ? 512 : 1024;
  if (sun.shadow.mapSize.x !== mapSize) {
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const sc = sun.shadow.camera;
  const ext = span * 1.1;
  sc.left = -ext;
  sc.right = ext;
  sc.top = ext;
  sc.bottom = -ext;
  sc.near = 0.1;
  sc.far = 12;
  sc.updateProjectionMatrix();
  sun.position.copy(SUN_DIR).multiplyScalar(5);
  sun.target.position.set(0, 0, 0);
  sun.target.updateMatrixWorld();
  shadowGround.scale.set(span * 4, span * 4, 1);
  shadowGround.updateMatrixWorld();

  scene.add(rig.root);
  r.render(scene, camera);
  if (neckRest) rig.neck!.quaternion.copy(neckRest);
  if (headRest) rig.head!.quaternion.copy(headRest);
  scene.remove(rig.root);

  // where did the ground point land? place the frame so it sits exactly on (screenX, groundY)
  tmpV.set(0, 0, 0).project(camera);
  const gx = ((tmpV.x + 1) / 2) * cssW;
  const gy = ((1 - tmpV.y) / 2) * cssH;
  const left = o.screenX - gx;
  const top = o.groundY - gy;
  ctx.save();
  if (o.flash && o.flash > 0) {
    ctx.filter = o.tint ? 'sepia(1) saturate(6) hue-rotate(-50deg) brightness(1.1)' : `brightness(${(1 + o.flash * 5).toFixed(2)})`;
  }
  ctx.drawImage(r.domElement, 0, rendererH - ph, pw, ph, left, top, cssW, cssH);
  ctx.restore();
  return true;
}

/** Ground footprint of the rhino body (world px): half length along its heading and half width across. */
export function rhinoFootprint(heightPx: number): { halfLen: number; halfWid: number } {
  return { halfLen: heightPx * modelLen * 0.46, halfWid: heightPx * 0.24 };
}

export function rhinoModelFailed(): boolean {
  return loadState === 'failed';
}
