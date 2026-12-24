/**
 * Live 3D "Crystalwing" kaiju dragon for the second (Two-Headed) Quesadilla fight in the True Final Stage.
 * Model: public/assets/models/crystalwing_dragon.glb (skinned, textures resized to 512 px, gltfpack -cc).
 *
 * The pack has no forward-flight cycle (lv3_lvup does not loop: its last frame snaps back to the first), so:
 *   - 'fly'  = the seamless lv2_idle hover clip + a procedural wing-beat cycle on the wing bones (root stroke with a
 *              lagging follow-through on the wing fingers) and a body bob synced to the strokes
 *   - 'roar' = lv2_show (rears its head while hovering), wings settle to a slow beat
 * A real-time shadow is cast by the sun onto an invisible ShadowMaterial ground plane under the dragon.
 * The engine moves the whole dragon through a real perspective camera space (camera at the origin looking down -Z,
 * fov 40, units ~ metres), so distance, turns, banking and the final charge into the lens are true 3D.
 *
 * ONE shared offscreen WebGLRenderer (created lazily, released after 4 s idle, rebuilt after a context loss) renders
 * the full viewport at a reduced pixel ratio; the engine composites the canvas into its 2D pass.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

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

interface WingBone {
  bone: THREE.Object3D;
  /** body forward axis (model +Z) in the bone's parent space: the stroke rotates the wing about it */
  axis: THREE.Vector3;
  /** +1 / -1: which side of the body (so both wings rise together) */
  side: number;
  amp: number;
  lag: number;
  base: THREE.Quaternion;
}
const wingBones: WingBone[] = [];
let flapPhase = 0;
let flapWeight = 1;
const flapQ = new THREE.Quaternion();
/** camera-space height of the snowfield the shadow lands on */
const GROUND_Y = -3.2;

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 400);
const pivot = new THREE.Group();
const tmpV = new THREE.Vector3();
const SUN_DIR = new THREE.Vector3(-0.3, 1, 0.35).normalize();
const SUN = new THREE.DirectionalLight(0xfff0d8, 2.4);
const shadowMat = new THREE.ShadowMaterial({ color: 0x0b1a2e, opacity: 0.4, transparent: true, depthWrite: false });
const shadowGround = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), shadowMat);
{
  scene.add(new THREE.HemisphereLight(0xe0efff, 0x8b8f9c, 1.35));
  const sun = SUN; // crisp Himalayan daylight, high and slightly in front: casts the real-time shadow
  sun.position.set(-6, 10, 6);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fd6ff, 1.4); // icy back rim so the dark scales read against the sky
  rim.position.set(4, 3, -8);
  scene.add(rim);
  scene.add(pivot);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  const sc = sun.shadow.camera;
  sc.left = -6;
  sc.right = 6;
  sc.top = 6;
  sc.bottom = -6;
  sc.near = 1;
  sc.far = 60;
  shadowGround.rotation.x = -Math.PI / 2;
  shadowGround.receiveShadow = true;
  shadowGround.renderOrder = -1;
  scene.add(shadowGround);
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function dragonModelSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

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
      m.castShadow = true;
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
  const fly = gltf.animations.find((c) => c.name === 'lv2_idle') ?? gltf.animations[0];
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

  // wing-beat rig: wing roots (Bone014 / its mirror off Spine2), then the wing fingers with a lagging follow-through
  pivot.updateMatrixWorld(true);
  const pivotInv = new THREE.Matrix4().copy(pivot.matrixWorld).invert();
  const parentQ = new THREE.Quaternion();
  const groups: Array<[RegExp, number, number]> = [
    [/^Bone014(\(mirrored\))?_/, 0.62, 0],
    [/^Bone0(15|18|23|28)(\(mirrored\))?_/, 0.24, 0.55],
    [/^Bone0(16|19|24|29)(\(mirrored\))?_/, 0.2, 1.0],
  ];
  model.traverse((o) => {
    if (!(o as THREE.Bone).isBone || !o.parent) return;
    const g = groups.find(([re]) => re.test(o.name));
    if (!g) return;
    o.parent.getWorldQuaternion(parentQ);
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(parentQ.invert()).normalize();
    o.getWorldPosition(tmpV).applyMatrix4(pivotInv);
    wingBones.push({ bone: o, axis, side: 1, amp: g[1], lag: g[2], base: new THREE.Quaternion() });
  });
  // measure which way a positive turn moves each wing's arm (mirrored bones have mirrored frames): flip the sign per
  // wing so a positive flap angle always LIFTS the wing -> both wings beat together (up, up / down, down)
  const probeQ = new THREE.Quaternion();
  const before = new THREE.Vector3();
  const sideFor = new Map<boolean, number>();
  for (const w of wingBones) {
    if (!/^Bone014/.test(w.bone.name) || !w.bone.children[0]) continue;
    const child = w.bone.children[0];
    model.updateMatrixWorld(true);
    child.getWorldPosition(before);
    const saved = w.bone.quaternion.clone();
    w.bone.quaternion.premultiply(probeQ.setFromAxisAngle(w.axis, 0.15));
    model.updateMatrixWorld(true);
    child.getWorldPosition(tmpV);
    w.bone.quaternion.copy(saved);
    sideFor.set(/mirrored/.test(w.bone.name), tmpV.y >= before.y ? 1 : -1);
  }
  model.updateMatrixWorld(true);
  for (const w of wingBones) w.side = sideFor.get(/mirrored/.test(w.bone.name)) ?? 1;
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
      renderer.shadowMap.type = THREE.PCFShadowMap;
    } catch {
      renderer = null;
      return null;
    }
  }
  if (idleTimer === null) {
    idleTimer = window.setInterval(() => {
      if (performance.now() - lastUse > GL_IDLE_MS) {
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
// depth-only stand-ins for the stage's houses: invisible, but the dragon passes behind them
const occluderGeo = new THREE.BoxGeometry(1, 1, 1);
const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false });
const occluders: THREE.Mesh[] = [];
/** Stage boxes are in "34-degree camera space / camDist"; this maps them to the same screen spot at dragon depth. */
const OCC_K = Math.tan((FOV * Math.PI) / 360) / Math.tan((34 * Math.PI) / 360);
/** Dragon units per camDist: houses land ~21-25 m out, behind the fight circuit (27-39 m), ahead of the close-up. */
const OCC_DEPTH = 17.5;

function syncOccluders(boxes: readonly number[] | undefined): void {
  const n = boxes ? Math.floor(boxes.length / 6) : 0;
  while (occluders.length < n) {
    const m = new THREE.Mesh(occluderGeo, occluderMat);
    m.renderOrder = -10;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    scene.add(m);
    occluders.push(m);
  }
  for (let i = 0; i < occluders.length; i++) {
    const m = occluders[i];
    if (i >= n || !boxes) {
      m.visible = false;
      continue;
    }
    const o = i * 6;
    const s = OCC_DEPTH;
    const k = OCC_K * s;
    const x0 = boxes[o] * k, y0 = boxes[o + 1] * k, z0 = boxes[o + 2] * s;
    const x1 = boxes[o + 3] * k, y1 = boxes[o + 4] * k, z1 = boxes[o + 5] * s;
    m.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    m.scale.set(Math.max(1e-3, x1 - x0), Math.max(1e-3, y1 - y0), Math.max(1e-3, z1 - z0));
    m.visible = true;
  }
}

export function renderDragon(viewW: number, viewH: number, dt: number, pose: DragonPose, occluderBoxes?: readonly number[]): DragonFrame | null {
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
  const step = Math.min(0.1, Math.max(0, dt));
  mixer.timeScale = pose.anim === 'fly' ? 1 : pose.animSpeed ?? 1;
  mixer.update(step);

  // procedural wing beat (~1 beat / 0.95 s, faster when it hurries); a slow lazy beat while it roars
  const rate = pose.anim === 'fly' ? pose.animSpeed ?? 1 : 0.45;
  flapWeight += ((pose.anim === 'fly' ? 1 : 0.35) - flapWeight) * Math.min(1, step * 4);
  flapPhase = (flapPhase + step * ((Math.PI * 2) / 0.95) * rate) % (Math.PI * 2);
  for (const w of wingBones) {
    w.base.copy(w.bone.quaternion);
    const a = (Math.sin(flapPhase - w.lag) * w.amp + w.amp * 0.22) * flapWeight * w.side;
    flapQ.setFromAxisAngle(w.axis, a);
    w.bone.quaternion.premultiply(flapQ);
  }
  const bob = -Math.cos(flapPhase) * 0.16 * flapWeight; // body lifts on each downstroke

  pivot.position.set(pose.x, pose.y + bob, pose.z);
  pivot.rotation.set(-pose.pitch, pose.yaw, -pose.roll, 'YXZ');
  pivot.updateMatrixWorld(true);

  camera.aspect = viewW / viewH;
  camera.position.set(0, 0, 0);
  camera.lookAt(0, 0, -1);
  camera.updateProjectionMatrix();
  // real-time shadow: sun follows the dragon; fades out when it is far away / high up / near the lens
  const shadowMap = isTouchDevice() ? 512 : 1024;
  if (SUN.shadow.mapSize.x !== shadowMap) {
    SUN.shadow.mapSize.set(shadowMap, shadowMap);
    SUN.shadow.map?.dispose();
    SUN.shadow.map = null;
  }
  // aim the shadow camera at where the shadow actually lands (body projected along the sun ray onto the ground)
  const lift = Math.max(0, pose.y - GROUND_Y) / SUN_DIR.y;
  SUN.target.position.set(pose.x - SUN_DIR.x * lift * 0.5, GROUND_Y + (pose.y - GROUND_Y) * 0.5, pose.z - SUN_DIR.z * lift * 0.5);
  SUN.position.copy(SUN.target.position).addScaledVector(SUN_DIR, 30);
  SUN.target.updateMatrixWorld();
  shadowGround.position.set(pose.x, GROUND_Y, pose.z);
  const height = pose.y - GROUND_Y;
  // far away in the backdrop (circling the fight ~27-39 m out) it casts no visible shadow; the shadow fades in as
  // it swoops close (from ~22 m, full by ~16 m)
  shadowMat.opacity = 0.62 * Math.max(0, Math.min(1, (pose.z + 22) / 6)) * Math.max(0, Math.min(1, 1.6 - height / 14)) * Math.max(0, Math.min(1, (-pose.z - 3) / 4));
  shadowGround.visible = shadowMat.opacity > 0.01;

  syncOccluders(occluderBoxes);
  r.render(scene, camera);
  for (const w of wingBones) w.bone.quaternion.copy(w.base); // keep the clip pose clean (mixer skips unchanged values)

  if (headBone) headBone.getWorldPosition(tmpV);
  else tmpV.copy(headFallback).applyMatrix4(pivot.matrixWorld);
  const head = projectDragonPoint(tmpV.x, tmpV.y, tmpV.z, viewW, viewH);
  const body = projectDragonPoint(pose.x, pose.y, pose.z, viewW, viewH);
  const margin = viewW * 0.6;
  const visible = !body.behind && body.x > -margin && body.x < viewW + margin && body.y > -margin && body.y < viewH + margin;
  return { canvas: r.domElement, headX: head.x, headY: head.y, bodyX: body.x, bodyY: body.y, visible };
}
