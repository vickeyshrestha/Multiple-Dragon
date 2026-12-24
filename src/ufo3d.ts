/**
 * Live 3D UFO (public/assets/models/ufo_3d.glb: "UFO Doodle" by re1monsen, CC-BY-4.0) drawn into the 2D canvas.
 *
 * Replaces every 2D UFO sprite: boss abductions, the Chitwan epilogue, the cave triple extraction, the true-ending
 * frame, the alien-captain apology cutscene and the story panels. Like the 3D tank, ONE shared offscreen
 * WebGLRenderer renders each visible saucer through a genuine perspective camera (fov 38) and the result is
 * drawImage'd at the caller's slot, so it depth-sorts with the 2D world exactly where the sprite used to be drawn.
 *
 * - true perspective: the camera's view angle follows the saucer's screen height (high in the sky -> you look up at the
 *   emitter ring underneath; low -> you look down onto the dome), so swoops foreshorten for real
 * - motion: the disc spins about its own axis; the flight rig pitches into its velocity, banks into accelerations and
 *   carries a gyroscopic wobble (all derived from each saucer's own on-screen motion, per `key`)
 * - lighting: PBR hull (metalness 0.78 / roughness 0.26 / emissive 1.35) with a procedural PMREM room environment
 *   (generated once, no HDR download), a warm key light casting soft PCF self-shadows across the hull tiers, and a
 *   pulsing cyan light under the saucer; drawUfoGroundShadow() casts its soft shadow onto the ground below
 * - budget: nothing renders unless a UFO is drawn; the context is created lazily, released after a few idle seconds and
 *   rebuilt after a context loss; pixel ratio capped (1.25 touch / 1.75 desktop)
 */
import * as THREE from 'three';
import type { Silhouette } from './shadowCaster';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/ufo_3d.glb';
const FOV = 38;

let template: THREE.Group | null = null;
let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
const pool: THREE.Group[] = [];
const live = new Map<string, { rig: THREE.Group; disc: THREE.Group; used: number }>();
const motion = new Map<string, { x: number; y: number; t: number; vx: number; vy: number; ax: number; ay: number; spin: number }>();

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let envTex: THREE.Texture | null = null;
let lastUse = 0;
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
const key = new THREE.DirectionalLight(0xffd9a0, 2.6);
const under = new THREE.PointLight(0x67e8f9, 3, 2.2, 1.6);
/** Phones: no PMREM reflection environment, no shadow pass, no MSAA, and a less metallic hull lit by the lights
 *  alone. The PMREM build was the heaviest GPU job of Stage 1-2 on iPhones (Safari's GPU process crashed at the
 *  boss), and a metal hull whose environment is lost renders black. This hull never depends on it. */
// The Android APK (Capacitor) keeps the full look: it never showed the crash. Only phone browsers (Vercel) go lite.
const capacitor = (typeof window !== 'undefined' ? (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; platform?: string } }).Capacitor : undefined);
const IN_APK = !!capacitor && (typeof capacitor.isNativePlatform === 'function' ? capacitor.isNativePlatform() : !!capacitor.platform && capacitor.platform !== 'web');
const LITE = isTouchDevice() && !IN_APK;

{
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e1b4b, LITE ? 1.05 : 0.55));
  key.position.set(-1.4, 2.4, 1.6);
  key.castShadow = !LITE;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.01;
  const sc = key.shadow.camera;
  sc.left = -0.8;
  sc.right = 0.8;
  sc.top = 0.8;
  sc.bottom = -0.8;
  sc.near = 0.5;
  sc.far = 6;
  scene.add(key);
  scene.add(key.target);
  const rim = new THREE.DirectionalLight(0x93c5fd, 1.1);
  rim.position.set(1.6, 0.6, -1.4);
  scene.add(rim);
  under.position.set(0, -0.32, 0.12);
  scene.add(under);
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function ufoModelSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function ufoModelReady(): boolean {
  return loadState === 'ready';
}

/** Kick off the (single) model load; safe to call repeatedly. */
export function ensureUfoModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void loadTemplate().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[ufo3d] model load failed', err);
      loadState = 'failed';
    }
  );
}

async function loadTemplate(): Promise<void> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(MODEL_URL);
  const model = gltf.scene;
  const holder = new THREE.Group();
  holder.add(model);
  holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(model, true);
  let size = box.getSize(new THREE.Vector3());
  // the disc's thin axis must be +Y
  if (size.x < size.y && size.x <= size.z) model.rotation.z = Math.PI / 2;
  else if (size.z < size.y && size.z <= size.x) model.rotation.x = Math.PI / 2;
  holder.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(model, true);
  size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const k = 1 / Math.max(size.x, size.z); // 1 unit = saucer diameter
  const disc = new THREE.Group(); // spins about its own axis
  disc.name = 'ufoDisc';
  const body = new THREE.Group();
  body.scale.setScalar(k);
  body.position.set(-c.x * k, -c.y * k, -c.z * k);
  holder.remove(model);
  body.add(model);
  disc.add(body);
  const rig = new THREE.Group(); // pitch / bank / wobble
  rig.add(disc);
  const seen = new Set<THREE.Material>();
  rig.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = !LITE; // self-shadowing across the tiered hull rings
    m.receiveShadow = !LITE;
    m.frustumCulled = false;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (seen.has(mat)) continue;
      seen.add(mat);
      const s = mat as THREE.MeshStandardMaterial;
      if (!s.isMeshStandardMaterial) continue;
      s.metalness = LITE ? 0.3 : 0.78;
      s.roughness = LITE ? 0.42 : 0.26;
      s.emissiveIntensity = 1.35;
      s.envMapIntensity = 1.0;
      s.needsUpdate = true;
    }
  });
  template = rig;
}

function acquire(id: string): { rig: THREE.Group; disc: THREE.Group; used: number } | null {
  const have = live.get(id);
  if (have) return have;
  if (!template) return null;
  const rig = pool.pop() ?? (template.clone(true) as THREE.Group);
  const disc = rig.getObjectByName('ufoDisc') as THREE.Group;
  const entry = { rig, disc, used: performance.now() };
  live.set(id, entry);
  return entry;
}

function dropRenderer(): void {
  if (!renderer) return;
  try {
    envTex?.dispose();
    renderer.dispose();
    releaseGlCanvas(renderer.domElement);
    renderer.forceContextLoss();
  } catch {
    /* already lost */
  }
  envTex = null;
  scene.environment = null;
  renderer = null;
  rendererW = rendererH = 0;
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    try {
      const canvas = document.createElement('canvas');
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !LITE, powerPreference: 'high-performance' });
      watchGlCanvas(renderer.domElement);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.enabled = !LITE;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      const ms = isTouchDevice() ? 256 : 512;
      key.shadow.mapSize.set(ms, ms);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    } catch {
      renderer = null;
      return null;
    }
    // procedural studio environment for the specular hull (generated once per context)
    if (!LITE) void import('three/examples/jsm/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
      if (!renderer || envTex) return;
      const pm = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      envTex = pm.fromScene(room, 0.04).texture;
      scene.environment = envTex;
      pm.dispose();
      room.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
    });
  }
  if (idleTimer === null) {
    idleTimer = window.setInterval(() => {
      const now = performance.now();
      for (const [id, e] of live) {
        if (now - e.used > 3000) {
          live.delete(id);
          motion.delete(id);
          if (pool.length < 4) pool.push(e.rig);
        }
      }
      if (now - lastUse > GL_IDLE_MS) {
        dropRenderer();
        if (idleTimer !== null) window.clearInterval(idleTimer);
        idleTimer = null;
      }
    }, 1500);
  }
  return renderer;
}

export interface UfoDrawOpts {
  /** stable id per saucer (motion-derived banking / spin continuity) */
  key: string;
  /** screen centre and saucer diameter in CSS px */
  x: number;
  y: number;
  width: number;
  /** seconds (any clock that advances) */
  time: number;
  alpha?: number;
  /** view elevation override (deg, + = looking down onto the dome); default follows the screen height */
  elevDeg?: number;
  /** viewport height used for the default view angle (defaults to the canvas CSS height) */
  viewH?: number;
  /** extra glow of the emitter ring (0..1), e.g. while the tractor beam is on */
  beam?: number;
  /** capture this frame's silhouette for a ground shadow */
  shadowOut?: Silhouette;
}

/** Render + composite one saucer. Returns false when the model / WebGL isn't available (caller may skip or fall back). */
/** consecutive renders that came back with a lost context: after a few the GPU is refusing the saucer for now */
let lostRenders = 0;
let brokenUntil = 0;
/** true while the 3D saucer is being refused by the GPU (callers draw a 2D stand-in); retried every few seconds */
export function ufo3dBroken(): boolean {
  return performance.now() < brokenUntil;
}

export function drawUfo3D(ctx: CanvasRenderingContext2D, o: UfoDrawOpts): boolean {
  ensureUfoModel();
  if (loadState !== 'ready') return false;
  const inst = acquire(o.key);
  if (!inst) return false;
  const r = getRenderer();
  if (!r) return false;
  const now = performance.now();
  lastUse = now;
  inst.used = now;

  // ---- motion -> spin / pitch / bank ----
  let m = motion.get(o.key);
  if (!m || Math.abs(o.time - m.t) > 1) {
    m = { x: o.x, y: o.y, t: o.time, vx: 0, vy: 0, ax: 0, ay: 0, spin: Math.random() * 6 };
    motion.set(o.key, m);
  }
  const dt = Math.max(0, Math.min(0.1, o.time - m.t));
  if (dt > 0) {
    const vx = (o.x - m.x) / dt;
    const vy = (o.y - m.y) / dt;
    const k = Math.min(1, dt * 6);
    const nvx = m.vx + (vx - m.vx) * k;
    const nvy = m.vy + (vy - m.vy) * k;
    m.ax += ((nvx - m.vx) / dt - m.ax) * Math.min(1, dt * 4);
    m.ay += ((nvy - m.vy) / dt - m.ay) * Math.min(1, dt * 4);
    m.vx = nvx;
    m.vy = nvy;
    m.spin += dt * 1.8;
  }
  m.x = o.x;
  m.y = o.y;
  m.t = o.time;
  const W = o.width;
  const clampA = (v: number, a: number) => Math.max(-a, Math.min(a, v));
  // leading edge dips into the direction of travel; banks with lateral / vertical acceleration; gyroscopic wobble
  const pitch = clampA(-(m.vx / W) * 0.12 - m.ax / (W * 90), 0.3) + Math.sin(o.time * 2.1) * 0.08;
  const roll = clampA((m.vy / W) * 0.1 + m.ay / (W * 110), 0.26) + Math.cos(o.time * 1.7) * 0.05;
  inst.disc.rotation.y = m.spin;
  inst.rig.rotation.set(roll, 0, pitch, 'XYZ');

  // ---- framing ----
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
  const viewH = o.viewH ?? (ctx.canvas.clientHeight || ctx.canvas.height);
  const elevDeg = o.elevDeg ?? clampA(((o.y - viewH * 0.55) / Math.max(1, viewH)) * 70, 22);
  const elev = (elevDeg * Math.PI) / 180;
  // seen from steeply above (Stage 1-2 shmup) the disc is almost round on screen: give the frame more height so
  // the near rim + wobble never get clipped (the shallow views used everywhere else keep the original 0.95)
  const cssW = Math.ceil(W * 1.3);
  const cssH = Math.ceil(W * (0.95 + 0.42 * Math.max(0, Math.min(1, (Math.abs(elevDeg) - 25) / 37))));
  const pw = Math.max(2, Math.round(cssW * pr));
  const ph = Math.max(2, Math.round(cssH * pr));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }
  // distance so that the frame shows cssH/W units vertically (1 unit = diameter = W px)
  const dist = cssH / W / (2 * Math.tan(((FOV / 2) * Math.PI) / 180));
  camera.aspect = cssW / cssH;
  camera.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  const pulse = 0.75 + 0.25 * Math.sin(o.time * 5.3);
  under.intensity = (2.2 + 2.6 * (o.beam ?? 0)) * pulse;

  if (inst.rig.parent !== scene) scene.add(inst.rig);
  r.render(scene, camera);
  scene.remove(inst.rig);
  if (r.getContext().isContextLost()) {
    // nothing was drawn (a black / empty frame): let the caller fall back, rebuild next time
    lostRenders++;
    if (lostRenders >= 3) brokenUntil = performance.now() + 5000;
    return false;
  }
  lostRenders = 0;

  ctx.save();
  if (o.alpha !== undefined && o.alpha < 1) ctx.globalAlpha *= Math.max(0, o.alpha);
  ctx.drawImage(r.domElement, 0, 0, pw, ph, o.x - cssW / 2, o.y - cssH / 2, cssW, cssH);
  ctx.restore();
  o.shadowOut?.capture(r.domElement, 0, 0, pw, ph, cssW, cssH);
  return true;
}

/** Soft shadow the hovering saucer casts on the ground below: shrinks and fades with altitude. */
export function drawUfoGroundShadow(ctx: CanvasRenderingContext2D, x: number, groundY: number, width: number, altitudePx: number, alpha = 1): void {
  const h = Math.max(0, altitudePx);
  const fade = Math.max(0, 1 - h / 900) * alpha;
  if (fade <= 0.02) return;
  const rx = width * (0.42 + Math.min(0.25, h / 1600));
  const ry = rx * 0.2;
  ctx.save();
  const g = ctx.createRadialGradient(x, groundY, 0, x, groundY, 1);
  g.addColorStop(0, `rgba(0,0,0,${(0.42 * fade).toFixed(3)})`);
  g.addColorStop(0.65, `rgba(0,0,0,${(0.22 * fade).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.translate(x, groundY);
  ctx.scale(rx, ry);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

let portrait: HTMLCanvasElement | null = null;
/** A small canvas with the live saucer (for portrait cards that take an image). */
export function ufoPortraitCanvas(time: number, size = 320): HTMLCanvasElement | null {
  if (!portrait) portrait = document.createElement('canvas');
  if (portrait.width !== size) {
    portrait.width = size;
    portrait.height = Math.round(size * 0.75);
  }
  const pc = portrait.getContext('2d');
  if (!pc) return null;
  pc.clearRect(0, 0, portrait.width, portrait.height);
  const ok = drawUfo3D(pc, { key: 'portrait', x: size / 2, y: portrait.height / 2, width: size * 0.74, time, elevDeg: 14 });
  return ok ? portrait : null;
}
