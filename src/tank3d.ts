/**
 * Live 3D main battle tank (tank_challenger_optimized.glb) drawn into the 2D canvas.
 *
 * The model is loaded ONCE (GLTFLoader + MeshoptDecoder) and split into chassis / turret / barrel groups by geometry
 * (the source has no part names: the turret is every mesh sitting above the hull deck, the barrel is the long thin
 * turret part reaching past the front of the hull). Each in-game tank gets its own SkeletonUtils clone from a small
 * pool, so the turret can yaw and the barrel can pitch / recoil independently of the chassis.
 *
 * Rendering uses ONE shared offscreen WebGLRenderer: each visible tank is rendered and immediately drawImage'd into the
 * game canvas at its depth-sort slot, so 2D fighters pass cleanly in front of / behind it. Nothing is rendered when no
 * tank is on screen, the WebGL context is created lazily and released after a few idle seconds (phones have a small
 * context budget), and a lost context is simply rebuilt on the next draw.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/tank_challenger_optimized.glb';
/** camera elevation: a touch steeper than the baked sprites so turret traverse reads clearly */
const ELEV = (14 * Math.PI) / 180;
/** canvas framing in hull lengths (barrel tip can swing ~0.95 hull lengths from the turret ring) */
const FRAME_HALF_W = 1.0;
const FRAME_ABOVE = 0.86;
const FRAME_BELOW = 0.34;

export interface TankRig {
  root: THREE.Group;
  turret: THREE.Object3D;
  barrelPivot: THREE.Object3D;
  barrelSlide: THREE.Object3D;
  /** barrel tip in barrelSlide-local coordinates */
  muzzleLocal: THREE.Vector3;
  wreck: boolean;
}

export interface TankDrawOpts {
  /** screen x of the hull centre and screen y of the ground under it */
  screenX: number;
  groundY: number;
  /** hull length in CSS px */
  hullPx: number;
  /** chassis heading: 0 = facing screen-right, PI = screen-left, +PI/2 = straight at the camera */
  heading: number;
  /** world turret aim (same convention as heading) and barrel elevation (radians, + = up) */
  aimYaw: number;
  pitch: number;
  /** 0..1 barrel recoil */
  recoil?: number;
  /** 0..1 white hit flash */
  flash?: number;
  /** extra screen-space vertical offset (engine vibration) */
  vibY?: number;
  /** draw the dark contact oval under the tracks (default true) */
  contactShadow?: boolean;
  /** real-time soft shadow cast by hull / turret / barrel onto the ground + self-shadowing (default true) */
  castShadow?: boolean;
}

export interface TankDrawResult {
  ok: boolean;
  /** muzzle in screen px */
  muzzleX: number;
  muzzleY: number;
}

let template: THREE.Group | null = null;
let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let cloneFn: ((o: THREE.Object3D) => THREE.Object3D) | null = null;
const pool: TankRig[] = [];

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
const tmpV = new THREE.Vector3();

/** shadow-casting sun: high, upper-left and slightly BEHIND the scene, so the cast shadow falls down-right toward the
 *  viewer like the fighters' shadows (the front key light below does the shading) */
const SUN_DIR = new THREE.Vector3(-0.85, 1.5, -0.55).normalize();
const sun = new THREE.DirectionalLight(0xffe6c4, 0.45);
/** invisible ground that only shows the cast shadow (composited with the tank's alpha) */
const shadowGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.5, transparent: true, depthWrite: false })
);
{
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x4a4036, 1.55));
  sun.position.copy(SUN_DIR).multiplyScalar(2000);
  sun.castShadow = true;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);
  const key = new THREE.DirectionalLight(0xffe6c4, 2.2);
  key.position.set(-1.2, 2.2, 2.0);
  scene.add(key);
  shadowGround.rotation.x = -Math.PI / 2;
  shadowGround.position.y = 0.5; // a hair above y=0 so it never z-fights the track bottoms
  shadowGround.receiveShadow = true;
  shadowGround.renderOrder = -1;
  scene.add(shadowGround);
  const rim = new THREE.DirectionalLight(0xc8d8ff, 0.9);
  rim.position.set(1.5, 1.2, -1.5);
  scene.add(rim);
  camera.position.set(0, Math.sin(ELEV) * 2000, Math.cos(ELEV) * 2000);
  camera.lookAt(0, 0, 0);
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function tankModelSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function tankModelReady(): boolean {
  return loadState === 'ready';
}

/** Kick off the (single) model load; safe to call every stage start. */
export function ensureTankModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void loadTemplate().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[tank3d] model load failed', err);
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

  // loaded scene (its own node rotations applied): +Y up, +Z forward -> world: +X forward (screen-right)
  const orient = new THREE.Group();
  orient.rotation.y = Math.PI / 2;
  orient.add(gltf.scene);
  const holder = new THREE.Group();
  holder.add(orient);
  holder.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true; // real-time ground shadow + self-shadowing (turret onto deck, barrel onto hull)
      m.receiveShadow = true;
      m.frustumCulled = false;
      meshes.push(m);
    }
  });
  if (meshes.length === 0) throw new Error('no meshes');
  const boxes = new Map<THREE.Mesh, THREE.Box3>();
  const all = new THREE.Box3();
  for (const m of meshes) {
    const b = new THREE.Box3().setFromObject(m, true);
    boxes.set(m, b);
    all.union(b);
  }
  const H = all.max.y - all.min.y;
  // turret = everything sitting on top of the hull deck
  const isTurret = (m: THREE.Mesh) => (boxes.get(m)!.min.y - all.min.y) / H > 0.3;
  const hullBox = new THREE.Box3();
  for (const m of meshes) if (!isTurret(m)) hullBox.union(boxes.get(m)!);
  const hullLen = hullBox.max.x - hullBox.min.x;
  const hullCx = (hullBox.min.x + hullBox.max.x) / 2;
  const hullCz = (hullBox.min.z + hullBox.max.z) / 2;
  const turretMeshes = meshes.filter(isTurret);
  const barrelMeshes = turretMeshes.filter((m) => {
    const b = boxes.get(m)!;
    return (b.min.x - hullCx) / hullLen > 0.12 && (b.max.z - b.min.z) / hullLen < 0.16;
  });

  // turret ring: the near-square, reasonably large turret part (rotation axis of the whole turret)
  let ring: THREE.Box3 | null = null;
  let best = Infinity;
  for (const m of turretMeshes) {
    if (barrelMeshes.includes(m)) continue;
    const b = boxes.get(m)!;
    const sx = b.max.x - b.min.x;
    const sz = b.max.z - b.min.z;
    if (Math.min(sx, sz) < hullLen * 0.2) continue;
    const sq = Math.abs(sx - sz) / Math.max(sx, sz);
    if (sq < best) {
      best = sq;
      ring = b;
    }
  }
  const ringC = ring ? ring.getCenter(new THREE.Vector3()) : new THREE.Vector3(hullCx, hullBox.max.y, hullCz);
  const barrelBox = new THREE.Box3();
  for (const m of barrelMeshes) barrelBox.union(boxes.get(m)!);

  // normalised template: 1 unit = 1 hull length, hull centred on x/z = 0, tracks on y = 0
  // (parts are attached while body is at identity, so body-local == the measured coordinates; normalised after)
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  holder.add(root);
  holder.updateMatrixWorld(true);

  const turret = new THREE.Group();
  turret.name = 'tankTurret';
  turret.position.set(ringC.x, ringC.y, ringC.z);
  body.add(turret);
  const barrelPivot = new THREE.Group();
  barrelPivot.name = 'tankBarrelPivot';
  const haveBarrel = barrelMeshes.length > 0;
  const bc = haveBarrel ? barrelBox.getCenter(new THREE.Vector3()) : ringC.clone();
  barrelPivot.position.set((haveBarrel ? barrelBox.min.x : ringC.x) - ringC.x, bc.y - ringC.y, bc.z - ringC.z);
  turret.add(barrelPivot);
  const barrelSlide = new THREE.Group();
  barrelSlide.name = 'tankBarrelSlide';
  barrelPivot.add(barrelSlide);
  holder.updateMatrixWorld(true);

  for (const m of meshes) {
    if (barrelMeshes.includes(m)) barrelSlide.attach(m);
    else if (isTurret(m)) turret.attach(m);
    else body.attach(m);
  }
  const k = 1 / hullLen;
  body.scale.setScalar(k);
  body.position.set(-hullCx * k, -all.min.y * k, -hullCz * k);
  const tipX = haveBarrel ? barrelBox.max.x - barrelBox.min.x : hullLen * 0.6;
  barrelSlide.userData.muzzle = [tipX, 0, 0];
  barrelSlide.userData.hullLen = hullLen;
  holder.remove(root);
  // no env map in this tiny scene: tame metalness so the camo albedo reads instead of black chrome
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (seen.has(mat)) continue;
      seen.add(mat);
      const s = mat as THREE.MeshStandardMaterial;
      if ('metalness' in s) s.metalness = Math.min(s.metalness, 0.25);
      if ('roughness' in s) s.roughness = Math.max(s.roughness, 0.6);
    }
  });
  template = root;
}

/** Take a tank from the pool (null until the model is ready). */
export function acquireTankRig(): TankRig | null {
  if (!template || !cloneFn) return null;
  const free = pool.pop();
  if (free) return free;
  const root = cloneFn(template) as THREE.Group;
  const turret = root.getObjectByName('tankTurret')!;
  const barrelPivot = root.getObjectByName('tankBarrelPivot')!;
  const barrelSlide = root.getObjectByName('tankBarrelSlide')!;
  const mz = (template.getObjectByName('tankBarrelSlide')!.userData.muzzle as number[]) ?? [0, 0, 0];
  return { root, turret, barrelPivot, barrelSlide, muzzleLocal: new THREE.Vector3(mz[0], mz[1], mz[2]), wreck: false };
}

export function releaseTankRig(rig: TankRig): void {
  if (rig.wreck) return; // charred materials are per-instance: let them go
  rig.turret.rotation.set(0, 0, 0);
  rig.barrelPivot.rotation.set(0, 0, 0);
  rig.barrelSlide.position.set(0, 0, 0);
  if (pool.length < 3) pool.push(rig);
}

/** Burnt-out hulk: per-instance blackened materials. */
export function charTankRig(rig: TankRig): void {
  if (rig.wreck) return;
  rig.wreck = true;
  const cache = new Map<THREE.Material, THREE.Material>();
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const swap = (mat: THREE.Material) => {
      let c = cache.get(mat);
      if (!c) {
        c = mat.clone();
        const s = c as THREE.MeshStandardMaterial;
        if (s.color) s.color.setRGB(0.2, 0.17, 0.15);
        if ('roughness' in s) s.roughness = 1;
        if ('metalness' in s) s.metalness = 0.15;
        cache.set(mat, c);
      }
      return c;
    };
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
  });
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
      renderer.toneMappingExposure = 1.1;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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

/**
 * Pose, render and composite one tank into `ctx`. Returns ok=false (caller draws a fallback) when the model or WebGL
 * is unavailable.
 */
export function drawTank3D(ctx: CanvasRenderingContext2D, rig: TankRig, o: TankDrawOpts): TankDrawResult {
  const fail = { ok: false, muzzleX: o.screenX, muzzleY: o.groundY - o.hullPx * 0.35 };
  const r = getRenderer();
  if (!r) return fail;
  lastUse = performance.now();
  const L = o.hullPx;
  const cssW = Math.ceil(L * FRAME_HALF_W * 2);
  const above = L * FRAME_ABOVE;
  const cssH = Math.ceil(above + L * FRAME_BELOW);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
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
  let local = o.aimYaw - o.heading;
  local = Math.atan2(Math.sin(local), Math.cos(local));
  rig.turret.rotation.set(0, -local, 0);
  rig.barrelPivot.rotation.set(0, 0, o.pitch);
  // recoil: the barrel slides back ~7% of a hull length (barrelSlide works in source-model units)
  rig.barrelSlide.position.set(-(o.recoil ?? 0) * 0.07 * ((rig.barrelSlide.userData.hullLen as number) || 0), 0, 0);
  if (root.parent !== scene) scene.add(root);
  root.updateMatrixWorld(true);

  // real-time soft shadow: shadow camera fitted around this tank (world units = CSS px)
  const shadows = o.castShadow !== false;
  r.shadowMap.enabled = shadows;
  shadowGround.visible = shadows;
  if (shadows) {
    const mapSize = isTouchDevice() ? 512 : 1024;
    if (sun.shadow.mapSize.x !== mapSize) {
      sun.shadow.mapSize.set(mapSize, mapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    const sc = sun.shadow.camera;
    sc.left = -L * 0.95;
    sc.right = L * 0.95;
    sc.top = L * 0.95;
    sc.bottom = -L * 0.95;
    sc.near = 1;
    sc.far = L * 6;
    sc.updateProjectionMatrix();
    sun.position.copy(SUN_DIR).multiplyScalar(L * 3);
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();
    sun.shadow.normalBias = L * 0.0025;
    shadowGround.scale.set(L * 2.4, L * 2.4, 1);
    shadowGround.updateMatrixWorld();
  }

  // ground point (0,0,0) lands `above` px from the top of the canvas
  camera.left = -cssW / 2;
  camera.right = cssW / 2;
  camera.top = above;
  camera.bottom = -(cssH - above);
  camera.updateProjectionMatrix();
  r.render(scene, camera);

  tmpV.copy(rig.muzzleLocal);
  rig.barrelSlide.localToWorld(tmpV);
  tmpV.project(camera);
  scene.remove(root);
  const left = o.screenX - cssW / 2;
  const top = o.groundY - above + (o.vibY ?? 0);
  const muzzleX = left + ((tmpV.x + 1) / 2) * cssW;
  const muzzleY = top + ((1 - tmpV.y) / 2) * cssH;

  if (o.contactShadow !== false) {
    // dark oval contact shadow under the tracks (projected hull footprint)
    const c = Math.abs(Math.cos(o.heading));
    const s = Math.abs(Math.sin(o.heading));
    const rx = L * (0.5 * c + 0.22 * s) + 8;
    const ry = (L * (0.5 * s + 0.22 * c)) * Math.sin(ELEV) + 6;
    ctx.save();
    const g = ctx.createRadialGradient(o.screenX, o.groundY, 0, o.screenX, o.groundY, 1);
    const k = o.castShadow !== false ? 0.55 : 1; // the cast shadow carries most of the darkening now
    g.addColorStop(0, `rgba(0,0,0,${(0.55 * k).toFixed(2)})`);
    g.addColorStop(0.7, `rgba(0,0,0,${(0.35 * k).toFixed(2)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.translate(o.screenX, o.groundY);
    ctx.scale(rx * 1.08, ry * 1.25);
    ctx.translate(-o.screenX, -o.groundY);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(o.screenX, o.groundY, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  if (o.flash && o.flash > 0) ctx.filter = `brightness(${(1 + o.flash * 0.9).toFixed(2)})`;
  ctx.drawImage(r.domElement, 0, 0, pw, ph, left, top, cssW, cssH);
  ctx.restore();
  return { ok: true, muzzleX, muzzleY };
}
