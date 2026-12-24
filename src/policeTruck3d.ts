/**
 * Live 3D Nepal Police armoured truck: the ally that joins the first Quesadilla fight on the Final Stage.
 *
 * stage5_police_truck.glb is ONE welded mesh (meshopt + quantised, ~0.6 MB). Its rig is cut out at load time by
 * model-space regions, exactly like the heavy-machinery mini-bosses: four wheels (spin on their axles) and the roof
 * turret (yaws to track Quesadilla). The whole truck also hangs from a "tumble" pivot at half its height, so the
 * engine can launch it, roll it onto its roof and leave the wreck resting upside-down without any extra geometry.
 *
 * One rig, one lazily-created offscreen WebGLRenderer (released after a few idle seconds, rebuilt after a lost
 * context); each frame is drawImage'd into the game canvas at the truck's depth-sort slot.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/stage5_police_truck.glb';
/** lane px -> 3D depth units (same perspective squash as the tank and the heavy machines) */
export const POLICE_DEPTH_K = 2.4;
const ELEV = (15 * Math.PI) / 180;

/** raw model coordinates (Y up, front = +Z) */
const RAW = {
  wheels: [
    // hub centres measured from the round hub-cap pieces; the scan's wheels are not symmetric (front-left sits back)
    { z: 0.347, y: -0.133, side: 1 },
    { z: 0.291, y: -0.133, side: -1 },
    { z: -0.368, y: -0.132, side: 1 },
    { z: -0.36, y: -0.133, side: -1 },
  ],
  /** axle centres least-squares fitted to the tyre treads (spinning about anything else makes them wobble) */
  wheelR: 0.124,
  wheelX: 0.15,
  turretMinY: 0.183,
  turretZ: [-0.13, 0.2] as const,
  turretPivot: [0, 0.02] as const, // x, z
  muzzle: [0, 0.205, 0.2] as const,
  beaconL: [-0.15, 0.19, 0.17] as const,
  beaconR: [0.15, 0.19, 0.17] as const,
};

/** normalised (1 = truck length) heights: overall top, and the roof the wreck rests on once the turret is torn off */
export let POLICE_TOTAL_H = 0.458;
export let POLICE_ROOF_H = 0.395;
/** half width (normalised) */
export let POLICE_HALF_W = 0.268;

interface Rig {
  root: THREE.Group;
  tumble: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Group[];
  turret: THREE.Group;
  markers: Record<'muzzle' | 'beaconL' | 'beaconR', THREE.Object3D>;
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
}

export interface PoliceTruckPose {
  screenX: number;
  groundY: number;
  /** truck length in CSS px */
  lenPx: number;
  /** 0 = facing screen-right, PI = screen-left, +PI/2 = straight at the camera */
  heading: number;
  /** world turret aim (same convention as heading) */
  aimYaw: number;
  wheelSpin: number;
  /** airborne height (px), roll about the long axis and pitch (radians) around the truck's half-height pivot */
  lift?: number;
  roll?: number;
  pitch?: number;
  /** recoil kick 0..1, white flash, burnt-out amount */
  recoil?: number;
  flash?: number;
  char?: number;
  /** the turret has been torn off (wreck) */
  noTurret?: boolean;
  vibY?: number;
  /** skip the contact shadow (portraits) */
  noContact?: boolean;
}

export interface PoliceTruckDraw {
  ok: boolean;
  muzzleX: number;
  muzzleY: number;
  beaconLX: number;
  beaconLY: number;
  beaconRX: number;
  beaconRY: number;
}

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let rig: Rig | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let lastKey = '';
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -6000, 6000);
const tmpV = new THREE.Vector3();
const SUN_DIR = new THREE.Vector3(-0.85, 1.5, -0.55).normalize();
const sun = new THREE.DirectionalLight(0xfff0dc, 0.55);
const shadowGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.5, transparent: true, depthWrite: false })
);
{
  // cold, high-altitude Himalayan light
  scene.add(new THREE.HemisphereLight(0xeef4ff, 0x3a3a44, 1.6));
  sun.castShadow = true;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);
  const key = new THREE.DirectionalLight(0xfff2e0, 2.4);
  key.position.set(-1.2, 2.2, 2.0);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xb8ccff, 1.3);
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

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function policeTruckSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function policeTruckReady(): boolean {
  return loadState === 'ready';
}

export function ensurePoliceTruckModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void buildRig().then(
    (r) => {
      rig = r;
      loadState = 'ready';
    },
    (err) => {
      console.warn('[policeTruck3d] model load failed', err);
      loadState = 'failed';
    }
  );
}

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

async function buildRig(): Promise<Rig> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(MODEL_URL);
  gltf.scene.updateMatrixWorld(true);
  let src: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !src) src = m;
  });
  if (!src) throw new Error('no mesh');
  const mesh = src as THREE.Mesh;
  const g0 = mesh.geometry;
  const geo = new THREE.BufferGeometry();
  for (const name of Object.keys(g0.attributes)) geo.setAttribute(name, toFloat(g0.attributes[name]));
  geo.setIndex(g0.index ? Array.from(g0.index.array as ArrayLike<number>) : null);
  geo.applyMatrix4(mesh.matrixWorld);
  g0.dispose();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const len = bb.max.z - bb.min.z;
  const minY = bb.min.y;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cz = (RAW.wheels[0].z + RAW.wheels[2].z) / 2;
  POLICE_TOTAL_H = (bb.max.y - minY) / len;
  POLICE_ROOF_H = (0.18 - minY) / len;
  POLICE_HALF_W = (bb.max.x - bb.min.x) / 2 / len;

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const idx = geo.getIndex()!;
  const triCount = idx.count / 3;
  const lists: number[][] = [[], [], [], [], [], []]; // 0 body, 1..4 wheels, 5 turret
  // The tyres are made of ~140 separate little shells each (tread lugs, sidewalls, rim, bolts). A wheel takes WHOLE
  // connected pieces only, and only pieces lying entirely inside its circle: a radius cut would tear lugs in half
  // (half spinning, half glued to the body). Union-find over shared vertex indices gives the pieces.
  const vCount = pos.count;
  const par = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) par[i] = i;
  const find = (x: number): number => {
    while (par[x] !== x) {
      par[x] = par[par[x]];
      x = par[x];
    }
    return x;
  };
  for (let t = 0; t < triCount; t++) {
    const ra = find(idx.getX(t * 3));
    const rb = find(idx.getX(t * 3 + 1));
    const rc = find(idx.getX(t * 3 + 2));
    par[rb] = ra;
    par[rc] = ra;
  }
  // per piece: which wheel circle contains all of its vertices (-1 = none / mixed)
  const pieceWheel = new Int8Array(vCount).fill(-2); // indexed by root; -2 = unset
  for (let v = 0; v < vCount; v++) {
    const r = find(v);
    if (pieceWheel[r] === -1) continue;
    const x = pos.getX(v) - cx;
    const y = pos.getY(v);
    const z = pos.getZ(v);
    let w = -1;
    if (Math.abs(x) >= RAW.wheelX) {
      for (let i = 0; i < 4; i++) {
        const wd = RAW.wheels[i];
        if (Math.sign(x) === wd.side && Math.hypot(z - wd.z, y - wd.y) <= RAW.wheelR) {
          w = i;
          break;
        }
      }
    }
    if (pieceWheel[r] === -2) pieceWheel[r] = w;
    else if (pieceWheel[r] !== w) pieceWheel[r] = -1;
  }
  for (let t = 0; t < triCount; t++) {
    const a = idx.getX(t * 3);
    const b = idx.getX(t * 3 + 1);
    const c = idx.getX(t * 3 + 2);
    const pw = pieceWheel[find(a)];
    let part = 0;
    if (pw >= 0) {
      part = 1 + pw;
    } else {
      const y = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      if (y > RAW.turretMinY && z > RAW.turretZ[0] && z < RAW.turretZ[1]) part = 5;
    }
    lists[part].push(a, b, c);
  }

  // normalise: 1 unit = truck length, front = +X, wheelbase centre at x/z = 0, tyres on y = 0
  const k = 1 / len;
  geo.translate(-cx, -minY, -cz);
  geo.rotateY(Math.PI / 2); // +Z (front) -> +X
  geo.scale(k, k, k);
  // raw -> normalised point
  const N = (x: number, y: number, z: number) => new THREE.Vector3((z - cz) * k, (y - minY) * k, -(x - cx) * k);

  const srcMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  const material = srcMat.clone();
  material.color.setRGB(1.08, 1.1, 1.16);
  if (material.metalnessMap) {
    material.aoMap = material.metalnessMap;
    material.aoMapIntensity = 1;
  }
  material.metalness = 0.6;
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

  const H = POLICE_TOTAL_H;
  const root = new THREE.Group();
  const tumble = new THREE.Group();
  tumble.position.set(0, H / 2, 0);
  root.add(tumble);
  const body = new THREE.Group();
  body.position.set(0, -H / 2, 0);
  tumble.add(body);
  body.add(partMesh(lists[0]));
  const wheels: THREE.Group[] = [];
  for (let w = 0; w < 4; w++) {
    const c = N(cx, RAW.wheels[w].y, RAW.wheels[w].z);
    const grp = new THREE.Group();
    grp.position.copy(c);
    const m = partMesh(lists[1 + w]);
    m.position.copy(c).multiplyScalar(-1);
    grp.add(m);
    body.add(grp);
    wheels.push(grp);
  }
  const tO = N(cx + RAW.turretPivot[0], RAW.turretMinY, RAW.turretPivot[1]);
  const turret = new THREE.Group();
  turret.position.copy(tO);
  body.add(turret);
  const tm = partMesh(lists[5]);
  tm.position.copy(tO).multiplyScalar(-1);
  turret.add(tm);
  const mk = (p: readonly [number, number, number], parent: THREE.Object3D, origin: THREE.Vector3) => {
    const o = new THREE.Object3D();
    o.position.copy(N(cx + p[0], p[1], p[2])).sub(origin);
    parent.add(o);
    return o;
  };
  const zero = new THREE.Vector3();
  const markers = {
    muzzle: mk(RAW.muzzle, turret, tO),
    beaconL: mk(RAW.beaconL, body, zero),
    beaconR: mk(RAW.beaconR, body, zero),
  };
  return { root, tumble, body, wheels, turret, markers, material, baseColor };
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
  lastKey = '';
}

export function releasePoliceTruckRenderer(): void {
  dropRenderer();
  if (idleTimer !== null) window.clearInterval(idleTimer);
  idleTimer = null;
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    try {
      const canvas = document.createElement('canvas');
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isTouchDevice(), powerPreference: 'high-performance', preserveDrawingBuffer: true });
      watchGlCanvas(renderer.domElement);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    } catch {
      renderer = null;
      return null;
    }
  }
  if (idleTimer === null) {
    idleTimer = window.setInterval(() => {
      if (performance.now() - lastUse > GL_IDLE_MS) releasePoliceTruckRenderer();
    }, 2000);
  }
  return renderer;
}

/** Pose, render and composite the truck into `ctx`. ok=false while the model / WebGL is unavailable. */
export function drawPoliceTruck3D(ctx: CanvasRenderingContext2D, o: PoliceTruckPose): PoliceTruckDraw {
  const L = o.lenPx;
  const res: PoliceTruckDraw = {
    ok: false,
    muzzleX: o.screenX + Math.cos(o.aimYaw) * L * 0.3,
    muzzleY: o.groundY - L * 0.42,
    beaconLX: o.screenX,
    beaconLY: o.groundY - L * 0.4,
    beaconRX: o.screenX,
    beaconRY: o.groundY - L * 0.4,
  };
  if (!rig) return res;
  const r = getRenderer();
  if (!r) return res;
  lastUse = performance.now();
  const liftRaw = o.lift ?? 0;
  const lift = Math.max(0, liftRaw);
  const cssW = Math.ceil(L * 1.7);
  const above = L * 0.82 + lift;
  const cssH = Math.ceil(above + L * 0.42);
  const pw = Math.max(2, Math.round(cssW));
  const ph = Math.max(2, Math.round(cssH));
  // a parked truck / settled wreck does not change: reuse the last frame instead of re-rendering it
  const key = [Math.round(L), Math.round(o.heading * 200), Math.round(o.aimYaw * 200), Math.round(o.wheelSpin * 50), Math.round(liftRaw), Math.round((o.roll ?? 0) * 200), Math.round((o.pitch ?? 0) * 200), Math.round((o.recoil ?? 0) * 40), Math.round((o.flash ?? 0) * 40), Math.round((o.char ?? 0) * 40), o.noTurret ? 1 : 0, o.noContact ? 1 : 0].join(',');
  const cached = key === lastKey && pw === rendererW && ph === rendererH;
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }

  const root = rig.root;
  root.scale.setScalar(L);
  root.position.set(0, liftRaw, 0);
  root.rotation.set(0, -o.heading, 0);
  rig.tumble.rotation.set(o.roll ?? 0, 0, o.pitch ?? 0);
  for (const w of rig.wheels) w.rotation.set(0, 0, -o.wheelSpin);
  rig.turret.visible = !o.noTurret;
  rig.turret.rotation.set(0, -(o.aimYaw - o.heading), 0);
  rig.body.position.x = -(o.recoil ?? 0) * 0.012;
  const m = rig.material;
  const ch = Math.max(0, Math.min(1, o.char ?? 0));
  m.color.copy(rig.baseColor).multiplyScalar(1 - ch * 0.84);
  const fl = o.flash ?? 0;
  m.emissive.setRGB(fl * 0.5 + ch * 0.03, fl * 0.5 + ch * 0.008, fl * 0.5);
  if (root.parent !== scene) scene.add(root);
  root.updateMatrixWorld(true);

  const mapSize = 512;
  if (sun.shadow.mapSize.x !== mapSize) {
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const sc = sun.shadow.camera;
  const S = L + lift;
  sc.left = -S;
  sc.right = S;
  sc.top = S;
  sc.bottom = -S;
  sc.near = 1;
  sc.far = S * 6;
  sc.updateProjectionMatrix();
  sun.position.copy(SUN_DIR).multiplyScalar(S * 3);
  sun.target.position.set(0, 0, 0);
  sun.target.updateMatrixWorld();
  sun.shadow.normalBias = L * 0.0025;
  shadowGround.visible = !o.noContact;
  shadowGround.scale.set(L * 2.6, L * 2.6, 1);
  shadowGround.updateMatrixWorld();

  camera.left = -cssW / 2;
  camera.right = cssW / 2;
  camera.top = above;
  camera.bottom = -(cssH - above);
  camera.updateProjectionMatrix();
  if (!cached) r.render(scene, camera);
  lastKey = o.noContact ? '' : key;

  const left = o.screenX - cssW / 2;
  const top = o.groundY - above + (o.vibY ?? 0);
  const proj = (obj: THREE.Object3D): [number, number] => {
    obj.getWorldPosition(tmpV);
    tmpV.project(camera);
    return [left + ((tmpV.x + 1) / 2) * cssW, top + ((1 - tmpV.y) / 2) * cssH];
  };
  [res.muzzleX, res.muzzleY] = proj(rig.markers.muzzle);
  [res.beaconLX, res.beaconLY] = proj(rig.markers.beaconL);
  [res.beaconRX, res.beaconRY] = proj(rig.markers.beaconR);
  scene.remove(root);

  if (!o.noContact) {
    const c = Math.abs(Math.cos(o.heading));
    const s = Math.abs(Math.sin(o.heading));
    const fade = Math.max(0.25, 1 - lift / (L * 0.8));
    const rx = (L * (0.5 * c + 0.27 * s) + 6) * fade;
    const ry = (L * (0.5 * s + 0.27 * c) * Math.sin(ELEV) + 5) * fade;
    ctx.save();
    const g = ctx.createRadialGradient(o.screenX, o.groundY, 0, o.screenX, o.groundY, 1);
    g.addColorStop(0, 'rgba(0,0,0,0.36)');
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
  }
  ctx.drawImage(r.domElement, 0, 0, pw, ph, left, top, cssW, cssH);
  res.ok = true;
  return res;
}

let portrait: HTMLCanvasElement | null = null;

/** A comic-card portrait of the truck (built once, after the model is ready) for the "thank you" dialogue. */
export function getPoliceTruckPortrait(): HTMLCanvasElement | null {
  if (portrait) return portrait;
  if (!rig) return null;
  const W = 320;
  const H = 400;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1e3a8a');
  bg.addColorStop(0.62, '#0f172a');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // red / blue lightbar glow behind the truck
  for (const [x, col] of [
    [W * 0.3, 'rgba(239,68,68,0.55)'],
    [W * 0.7, 'rgba(59,130,246,0.6)'],
  ] as const) {
    const g = ctx.createRadialGradient(x, H * 0.42, 0, x, H * 0.42, W * 0.5);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  const res = drawPoliceTruck3D(ctx, { screenX: W / 2, groundY: H * 0.7, lenPx: W * 0.86, heading: Math.PI * 0.78, aimYaw: Math.PI * 0.9, wheelSpin: 0, noContact: true });
  if (!res.ok) return null;
  portrait = cv;
  return portrait;
}
