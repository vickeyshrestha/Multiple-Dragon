/**
 * Live 3D heavy-machinery mini-bosses (Stage 1-1 wheeled excavator, Stage 2-1 big utility truck).
 *
 * Both models come from one heavy-industrial-machinery scan, split offline into stage1_1_excavator.glb and
 * stage2_1_utility_truck.glb (meshopt + quantised, ~0.7 MB / ~27k triangles each). Each source is ONE welded mesh with
 * no named parts, so the rig is cut out of it at load time by model-space regions: four wheels (spin about their own
 * axle), the excavator's slewing upper body (yaws on the chassis), its boom and its stick + bucket (pitch on their
 * pins). Every part shares the same vertex buffers (only the index list differs), so the split costs no extra GPU
 * memory and there are no seams to stitch.
 *
 * Only one machine of each kind can ever be on screen, so each kind owns a single rig (no clones, nothing to leak on
 * stage restart) and one shared offscreen WebGLRenderer draws whichever is visible; the frame is then drawImage'd
 * into the game canvas at the machine's depth-sort slot, so fighters pass cleanly in front of / behind it. The
 * renderer is created lazily, released after a few idle seconds (phones have a small WebGL context budget) and
 * rebuilt after a lost context. PBR: glTF base colour + ORM (occlusion in R, roughness G, metalness B) + normal map,
 * hemisphere + key + rim light and a real-time sun shadow cast onto an invisible shadow-catcher ground.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { glIdleMs, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

export type MachineKind = 'excavator' | 'truck';

/** lane px -> 3D depth units (same perspective squash as the Stage 4 tank) */
export const MACHINE_DEPTH_K = 2.4;
/** camera elevation (matches the tank so both read the same against the 2D street) */
const ELEV = (15 * Math.PI) / 180;

interface WheelDef {
  x: number;
  y: number;
  side: 1 | -1;
}
interface KindDef {
  url: string;
  wheels: WheelDef[];
  wheelR: number;
  /** wheels are only the triangles at least this far out from the centre line */
  wheelZ: number;
  /** linear multiplier on the baked albedo (the scan is a drab olive; these give it its livery) */
  tint: [number, number, number];
  /** canvas framing in model lengths */
  halfW: number;
  above: number;
  below: number;
  /** markers in raw model coordinates */
  markers: Record<string, [number, number, number]>;
}

const KINDS: Record<MachineKind, KindDef> = {
  excavator: {
    url: '/assets/models/stage1_1_excavator.glb',
    wheels: [
      { x: -0.196, y: 0.069, side: 1 },
      { x: -0.196, y: 0.069, side: -1 },
      { x: 0.036, y: 0.069, side: 1 },
      { x: 0.036, y: 0.069, side: -1 },
    ],
    wheelR: 0.074,
    wheelZ: 0.085,
    tint: [1.12, 1.1, 1.06],
    halfW: 0.98,
    above: 1.12,
    below: 0.5,
    markers: {
      tip: [0.315, 0.245, 0],
      exhaust: [-0.27, 0.31, -0.06],
      beacon: [-0.17, 0.32, 0.0],
      light: [-0.02, 0.27, 0.07],
    },
  },
  truck: {
    url: '/assets/models/stage2_1_utility_truck.glb',
    wheels: [
      { x: -0.158, y: 0.094, side: 1 },
      { x: -0.158, y: 0.094, side: -1 },
      { x: 0.142, y: 0.094, side: 1 },
      { x: 0.142, y: 0.094, side: -1 },
    ],
    wheelR: 0.099,
    wheelZ: 0.055,
    tint: [1.12, 1.1, 1.06],
    halfW: 0.84,
    above: 0.95,
    below: 0.5,
    markers: {
      tip: [0.245, 0.13, 0],
      exhaust: [-0.2, 0.3, 0.06],
      beacon: [0.04, 0.31, 0.0],
      light: [0.24, 0.19, 0.075],
      rear: [-0.25, 0.08, 0],
    },
  },
};

/** Excavator rig pivots (raw model coordinates). */
const EXC = {
  /** slewing ring: the upper body yaws about this vertical axis */
  ringX: -0.08,
  /** upper body = everything above this height that is not a wheel */
  upperY: 0.16,
  boomPivot: [-0.04, 0.21] as const,
  elbow: [0.095, 0.415] as const,
  /** boom region (centre strip) */
  boomZ: 0.075,
  boomMinX: -0.07,
  boomMinY: 0.19,
  stickMinX: 0.115,
};

export interface MachineRig {
  kind: MachineKind;
  root: THREE.Group;
  /** pitch / roll sway of the sprung body (excavator: chassis + upper; truck: body) */
  body: THREE.Group;
  wheels: THREE.Group[];
  slew: THREE.Group | null;
  boom: THREE.Group | null;
  stick: THREE.Group | null;
  /** marker objects (children of the part they ride on) */
  markers: Record<string, THREE.Object3D>;
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  /** model length in normalised units is 1; frame sizes in model lengths */
  def: KindDef;
}

export interface MachinePose {
  /** screen x of the chassis centre and screen y of the ground under it */
  screenX: number;
  groundY: number;
  /** model length (bumper to bucket / bumper to bumper) in CSS px */
  lenPx: number;
  /** chassis heading: 0 = facing screen-right, PI = screen-left, +PI/2 = straight at the camera */
  heading: number;
  /** accumulated wheel roll (radians) */
  wheelSpin: number;
  /** excavator: upper-body yaw relative to the chassis, boom and stick pitch (radians, + = raise) */
  slew?: number;
  boom?: number;
  stick?: number;
  /** sprung-body pitch (+ = nose up) and roll */
  bodyPitch?: number;
  bodyRoll?: number;
  vibY?: number;
  /** 0..1 white hit flash, 0..1 red telegraph glow, 0..1 burnt-out wreck */
  flash?: number;
  glow?: number;
  char?: number;
  alpha?: number;
}

export interface MachineDrawResult {
  ok: boolean;
  /** screen px of the markers */
  tipX: number;
  tipY: number;
  exhaustX: number;
  exhaustY: number;
  beaconX: number;
  beaconY: number;
  lightX: number;
  lightY: number;
  rearX: number;
  rearY: number;
  /** ground point under the bucket / bumper: world x offset (px) from screenX and lane offset (px) from groundY */
  tipGroundDx: number;
  tipGroundDz: number;
  /** height of the tip above the ground (px) */
  tipH: number;
}

type LoadState = 'idle' | 'loading' | 'ready' | 'failed';
const state: Record<MachineKind, LoadState> = { excavator: 'idle', truck: 'idle' };
const rigs: Partial<Record<MachineKind, MachineRig>> = {};
/** when a failed model load may be retried (a network blip must not leave the boss a box for the whole run) */
const retryAt: Record<MachineKind, number> = { excavator: 0, truck: 0 };
/** WebGL refused a context: don't hammer it every frame */
let rendererRetryAt = 0;
/** last good render per kind, drawn when WebGL is briefly unavailable (context lost / context limit) */
interface MachineSnap { c: HTMLCanvasElement; L: number; above: number; cssW: number; cssH: number; face: number; at: number }
const snaps: Partial<Record<MachineKind, MachineSnap>> = {};

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -6000, 6000);
const tmpV = new THREE.Vector3();

const SUN_DIR = new THREE.Vector3(-0.85, 1.5, -0.55).normalize();
const sun = new THREE.DirectionalLight(0xffe6c4, 0.5);
const shadowGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.52, transparent: true, depthWrite: false })
);
{
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x4a4036, 1.45));
  sun.castShadow = true;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);
  const key = new THREE.DirectionalLight(0xffecd0, 2.3);
  key.position.set(-1.2, 2.2, 2.0);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc8d8ff, 1.0);
  rim.position.set(1.5, 1.2, -1.5);
  scene.add(rim);
  shadowGround.rotation.x = -Math.PI / 2;
  shadowGround.position.y = 0.5;
  shadowGround.receiveShadow = true;
  shadowGround.renderOrder = -1;
  scene.add(shadowGround);
  camera.position.set(0, Math.sin(ELEV) * 3000, Math.cos(ELEV) * 3000);
  camera.lookAt(0, 0, 0);
}

onCanvasCacheReset(() => {
  dropRenderer();
  delete snaps.excavator;
  delete snaps.truck;
});

/** loaded OR failed for this kind (the stage loader stops waiting) */
export function machineModelSettled(kind: MachineKind): boolean {
  return state[kind] === 'ready' || state[kind] === 'failed';
}

export function machineModelReady(kind: MachineKind): boolean {
  return state[kind] === 'ready';
}

/** Kick off the (single) model load for a kind; safe to call every stage start. */
export function ensureMachineModel(kind: MachineKind): void {
  if (state[kind] === 'failed' && performance.now() >= retryAt[kind]) state[kind] = 'idle';
  if (state[kind] !== 'idle') return;
  state[kind] = 'loading';
  void buildRig(kind).then(
    (rig) => {
      rigs[kind] = rig;
      state[kind] = 'ready';
    },
    (err) => {
      console.warn('[heavyMachine3d] model load failed', kind, err);
      state[kind] = 'failed';
      retryAt[kind] = performance.now() + 4000;
    }
  );
}

/** Float copy of any (quantised / interleaved / normalised) attribute. */
function toFloat(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  const n = attr.count;
  const s = attr.itemSize;
  const out = new Float32Array(n * s);
  for (let i = 0; i < n; i++) {
    out[i * s] = attr.getX(i);
    if (s > 1) out[i * s + 1] = attr.getY(i);
    if (s > 2) out[i * s + 2] = attr.getZ(i);
    if (s > 3) out[i * s + 3] = attr.getW(i);
  }
  return new THREE.BufferAttribute(out, s);
}

async function buildRig(kind: MachineKind): Promise<MachineRig> {
  const def = KINDS[kind];
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(def.url);
  gltf.scene.updateMatrixWorld(true);
  let src: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !src) src = m;
  });
  if (!src) throw new Error('no mesh');
  const mesh = src as THREE.Mesh;

  // bake the node transform (de-quantisation) into plain float attributes in raw model space
  const g0 = mesh.geometry;
  const geo = new THREE.BufferGeometry();
  for (const name of Object.keys(g0.attributes)) geo.setAttribute(name, toFloat(g0.attributes[name]));
  geo.setIndex(g0.index ? Array.from(g0.index.array as ArrayLike<number>) : null);
  geo.applyMatrix4(mesh.matrixWorld);
  g0.dispose();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const len = bb.max.x - bb.min.x;
  const chassisX = (def.wheels[0].x + def.wheels[2].x) / 2;
  const minY = bb.min.y;
  const cz = (bb.min.z + bb.max.z) / 2;

  // triangle -> part
  const idx = geo.getIndex()!;
  const triCount = idx.count / 3;
  const partOf = new Uint8Array(triCount); // 0 lower/body, 1..4 wheels, 5 upper, 6 boom, 7 stick
  const wheelBoxes = def.wheels.map(() => new THREE.Box3());
  const isExc = kind === 'excavator';
  for (let t = 0; t < triCount; t++) {
    const a = idx.getX(t * 3);
    const b = idx.getX(t * 3 + 1);
    const c = idx.getX(t * 3 + 2);
    const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const y = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 - cz;
    let part = 0;
    if (Math.abs(z) > def.wheelZ) {
      for (let w = 0; w < def.wheels.length; w++) {
        const wd = def.wheels[w];
        if (Math.sign(z) !== wd.side) continue;
        if (Math.hypot(x - wd.x, y - wd.y) <= def.wheelR && y < wd.y + def.wheelR * 0.8) {
          part = 1 + w;
          break;
        }
      }
    }
    if (part === 0 && isExc) {
      if (Math.abs(z) < EXC.boomZ && y > EXC.boomMinY && x > EXC.boomMinX) part = x > EXC.stickMinX ? 7 : 6;
      else if (y >= EXC.upperY) part = 5;
    }
    partOf[t] = part;
    if (part >= 1 && part <= 4) {
      const box = wheelBoxes[part - 1];
      for (const v of [a, b, c]) box.expandByPoint(tmpV.set(pos.getX(v), pos.getY(v), pos.getZ(v)));
    }
  }
  const lists: number[][] = [[], [], [], [], [], [], [], []];
  for (let t = 0; t < triCount; t++) lists[partOf[t]].push(idx.getX(t * 3), idx.getX(t * 3 + 1), idx.getX(t * 3 + 2));

  // normalise: 1 unit = model length, chassis centre on x/z = 0, wheels on y = 0
  const k = 1 / len;
  geo.translate(-chassisX, -minY, -cz);
  geo.scale(k, k, k);
  const N = (x: number, y: number, z = 0) => new THREE.Vector3((x - chassisX) * k, (y - minY) * k, (z - cz) * k);

  const srcMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  const material = srcMat.clone();
  material.color.setRGB(def.tint[0], def.tint[1], def.tint[2]);
  if (material.metalnessMap) {
    // ORM texture: occlusion lives in its red channel
    material.aoMap = material.metalnessMap;
    material.aoMapIntensity = 1;
  }
  material.metalness = 0.55; // scales the map; no env map here, so keep the albedo readable
  material.roughness = 1;
  material.emissive = new THREE.Color(0, 0, 0);
  const baseColor = material.color.clone();

  const partMesh = (list: number[]) => {
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(geo.attributes)) g.setAttribute(name, geo.attributes[name]);
    g.setIndex(list);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(partMesh(lists[0]));
  const wheels: THREE.Group[] = [];
  for (let w = 0; w < def.wheels.length; w++) {
    const box = wheelBoxes[w];
    const wd = def.wheels[w];
    // axle centre: the wheel's own bounding box (x) and its radius above the ground (y)
    const cx = box.isEmpty() ? wd.x : (box.min.x + box.max.x) / 2;
    const cy = box.isEmpty() ? wd.y : minY + (box.max.x - box.min.x) / 2;
    const c = N(cx, cy);
    const grp = new THREE.Group();
    grp.position.copy(c);
    const m = partMesh(lists[1 + w]);
    m.position.copy(c).multiplyScalar(-1);
    grp.add(m);
    root.add(grp); // wheels stay on the ground while the body sways
    wheels.push(grp);
  }
  const markers: Record<string, THREE.Object3D> = {};
  const addMarker = (name: string, parent: THREE.Object3D, parentOrigin: THREE.Vector3) => {
    const mk = def.markers[name];
    if (!mk) return;
    const o = new THREE.Object3D();
    o.position.copy(N(mk[0], mk[1], mk[2] + cz)).sub(parentOrigin);
    parent.add(o);
    markers[name] = o;
  };
  let slew: THREE.Group | null = null;
  let boom: THREE.Group | null = null;
  let stick: THREE.Group | null = null;
  if (isExc) {
    const ringO = N(EXC.ringX, minY, cz);
    ringO.y = 0;
    slew = new THREE.Group();
    slew.position.copy(ringO);
    body.add(slew);
    const up = partMesh(lists[5]);
    up.position.copy(ringO).multiplyScalar(-1);
    slew.add(up);
    const bO = N(EXC.boomPivot[0], EXC.boomPivot[1], cz);
    boom = new THREE.Group();
    boom.position.copy(bO).sub(ringO);
    slew.add(boom);
    const bm = partMesh(lists[6]);
    bm.position.copy(bO).multiplyScalar(-1);
    boom.add(bm);
    const eO = N(EXC.elbow[0], EXC.elbow[1], cz);
    stick = new THREE.Group();
    stick.position.copy(eO).sub(bO);
    boom.add(stick);
    const sm = partMesh(lists[7]);
    sm.position.copy(eO).multiplyScalar(-1);
    stick.add(sm);
    addMarker('tip', stick, eO);
    addMarker('exhaust', slew, ringO);
    addMarker('beacon', slew, ringO);
    addMarker('light', slew, ringO);
  } else {
    const zero = new THREE.Vector3();
    for (const name of Object.keys(def.markers)) addMarker(name, body, zero);
  }
  return { kind, root, body, wheels, slew, boom, stick, markers, material, baseColor, def };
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

/** Release the offscreen renderer now (stage exit); the rigs stay cached for the next visit. */
export function releaseMachineRenderer(): void {
  dropRenderer();
  if (idleTimer !== null) window.clearInterval(idleTimer);
  idleTimer = null;
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    if (performance.now() < rendererRetryAt) return null;
    try {
      const canvas = document.createElement('canvas');
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isTouchDevice(), powerPreference: 'high-performance' });
      watchGlCanvas(renderer.domElement);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    } catch {
      renderer = null;
      rendererRetryAt = performance.now() + 1500;
      return null;
    }
  }
  if (idleTimer === null) {
    idleTimer = window.setInterval(() => {
      if (performance.now() - lastUse > glIdleMs()) releaseMachineRenderer();
    }, 2000);
  }
  return renderer;
}

const MARKER_NAMES = ['tip', 'exhaust', 'beacon', 'light', 'rear'] as const;

/** Pose, render and composite one machine into `ctx`. ok=false when the model or WebGL is unavailable. */
export function drawMachine3D(ctx: CanvasRenderingContext2D, kind: MachineKind, o: MachinePose): MachineDrawResult {
  const L = o.lenPx;
  const res: MachineDrawResult = {
    ok: false,
    tipX: o.screenX + Math.cos(o.heading) * L * 0.45,
    tipY: o.groundY - L * 0.2,
    exhaustX: o.screenX,
    exhaustY: o.groundY - L * 0.45,
    beaconX: o.screenX,
    beaconY: o.groundY - L * 0.45,
    lightX: o.screenX,
    lightY: o.groundY - L * 0.3,
    rearX: o.screenX,
    rearY: o.groundY - L * 0.1,
    tipGroundDx: Math.cos(o.heading) * L * 0.45,
    tipGroundDz: 0,
    tipH: L * 0.2,
  };
  const rig = rigs[kind];
  if (!rig) {
    ensureMachineModel(kind);
    return res;
  }
  const r = getRenderer();
  if (!r || r.getContext().isContextLost()) return drawSnap(ctx, kind, o, res);
  lastUse = performance.now();
  const def = rig.def;
  const cssW = Math.ceil(L * def.halfW * 2);
  const above = L * def.above;
  const cssH = Math.ceil(above + L * def.below);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1 : 1.25);
  const pw = Math.max(2, Math.round(cssW * pr));
  const ph = Math.max(2, Math.round(cssH * pr));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }

  // pose (world: 1 unit = 1 CSS px)
  const root = rig.root;
  root.scale.setScalar(L);
  root.rotation.set(0, -o.heading, 0);
  rig.body.rotation.set(o.bodyRoll ?? 0, 0, o.bodyPitch ?? 0);
  for (const w of rig.wheels) w.rotation.set(0, 0, -o.wheelSpin);
  if (rig.slew) rig.slew.rotation.set(0, -(o.slew ?? 0), 0);
  if (rig.boom) rig.boom.rotation.set(0, 0, o.boom ?? 0);
  if (rig.stick) rig.stick.rotation.set(0, 0, o.stick ?? 0);
  const m = rig.material;
  const ch = Math.max(0, Math.min(1, o.char ?? 0));
  m.color.copy(rig.baseColor).multiplyScalar(1 - ch * 0.86);
  const fl = o.flash ?? 0;
  const gl = o.glow ?? 0;
  m.emissive.setRGB(fl * 0.5 + gl * 0.34 + ch * 0.02, fl * 0.5 + gl * 0.02, fl * 0.5);
  if (root.parent !== scene) scene.add(root);
  root.updateMatrixWorld(true);

  const mapSize = isTouchDevice() ? 512 : 1024;
  if (sun.shadow.mapSize.x !== mapSize) {
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const sc = sun.shadow.camera;
  sc.left = -L;
  sc.right = L;
  sc.top = L;
  sc.bottom = -L;
  sc.near = 1;
  sc.far = L * 6;
  sc.updateProjectionMatrix();
  sun.position.copy(SUN_DIR).multiplyScalar(L * 3);
  sun.target.position.set(0, 0, 0);
  sun.target.updateMatrixWorld();
  sun.shadow.normalBias = L * 0.0025;
  shadowGround.scale.set(L * 2.6, L * 2.6, 1);
  shadowGround.updateMatrixWorld();

  camera.left = -cssW / 2;
  camera.right = cssW / 2;
  camera.top = above;
  camera.bottom = -(cssH - above);
  camera.updateProjectionMatrix();
  r.render(scene, camera);

  const left = o.screenX - cssW / 2;
  const top = o.groundY - above + (o.vibY ?? 0);
  for (const name of MARKER_NAMES) {
    const mk = rig.markers[name];
    if (!mk) continue;
    mk.getWorldPosition(tmpV);
    if (name === 'tip') {
      res.tipGroundDx = tmpV.x;
      res.tipGroundDz = tmpV.z / MACHINE_DEPTH_K;
      res.tipH = tmpV.y;
    }
    tmpV.project(camera);
    const sx = left + ((tmpV.x + 1) / 2) * cssW;
    const sy = top + ((1 - tmpV.y) / 2) * cssH;
    if (name === 'tip') {
      res.tipX = sx;
      res.tipY = sy;
    } else if (name === 'exhaust') {
      res.exhaustX = sx;
      res.exhaustY = sy;
    } else if (name === 'beacon') {
      res.beaconX = sx;
      res.beaconY = sy;
    } else if (name === 'light') {
      res.lightX = sx;
      res.lightY = sy;
    } else {
      res.rearX = sx;
      res.rearY = sy;
    }
  }
  scene.remove(root);

  // soft contact oval under the wheels (the cast shadow does the rest)
  const c = Math.abs(Math.cos(o.heading));
  const s = Math.abs(Math.sin(o.heading));
  const rx = L * (0.36 * c + 0.2 * s) + 8;
  const ry = L * (0.36 * s + 0.2 * c) * Math.sin(ELEV) + 6;
  const alpha = o.alpha ?? 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(o.screenX, o.groundY, 0, o.screenX, o.groundY, 1);
  g.addColorStop(0, 'rgba(0,0,0,0.34)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.2)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.translate(o.screenX, o.groundY);
  ctx.scale(rx * 1.1, ry * 1.3);
  ctx.translate(-o.screenX, -o.groundY);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(o.screenX, o.groundY, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(r.domElement, 0, 0, pw, ph, left, top, cssW, cssH);
  ctx.restore();
  res.ok = true;
  const now = performance.now();
  const snap = snaps[kind];
  if (!snap || now - snap.at > 400) {
    const c = snap?.c ?? document.createElement('canvas');
    if (c.width !== pw || c.height !== ph) {
      c.width = pw;
      c.height = ph;
    }
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, pw, ph);
      g.drawImage(r.domElement, 0, 0);
      snaps[kind] = { c, L, above, cssW, cssH, face: Math.cos(o.heading) < 0 ? -1 : 1, at: now };
    }
  }
  return res;
}

/** WebGL is out: show the last good frame (mirrored to the current facing) instead of a placeholder box. */
function drawSnap(ctx: CanvasRenderingContext2D, kind: MachineKind, o: MachinePose, res: MachineDrawResult): MachineDrawResult {
  const sn = snaps[kind];
  if (!sn) return res;
  const k = o.lenPx / sn.L;
  const w = sn.cssW * k;
  const h = sn.cssH * k;
  const top = o.groundY - sn.above * k + (o.vibY ?? 0);
  const face = Math.cos(o.heading) < 0 ? -1 : 1;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.translate(o.screenX, 0);
  if (face !== sn.face) ctx.scale(-1, 1);
  ctx.drawImage(sn.c, -w / 2, top, w, h);
  ctx.restore();
  res.ok = true;
  return res;
}
