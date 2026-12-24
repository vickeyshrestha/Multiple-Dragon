/**
 * Live 3D "Nepal News" helicopter (public/assets/models/nepal_news_chopper.glb, gltfpack + meshopt) for the Stage 1
 * boss fight outside Narayanhiti Palace.
 *
 * - true perspective: a fov-38 camera whose view direction is the real line of sight from the screen centre to the
 *   chopper (1:1 with the viewport), so it foreshortens as it banks, dives and weaves in depth
 * - rotors: the main rotor (Propeller_2) and tail rotor (Propeller) are re-pivoted around their own centres and spun
 *   every frame (28 / 36 rad/s); a faint translucent motion disc sits on the main rotor plane
 * - livery: a 512x128 "NEPAL NEWS" CanvasTexture (made once) on decal planes flush with both cabin sides, lit like the
 *   paint so it tilts and catches the specular highlights
 * - materials / light: glossy paint (metalness 0.45 / roughness 0.22), brushed-metal rotors / hub / skids
 *   (0.8 / 0.25), procedural PMREM room environment for reflections, cool moonlight key casting PCF self-shadows
 *   (512 desktop / 256 touch), warm city-glow fill, blinking red / green / white navigation strobes
 * - ground shadow: a second tiny top-down silhouette pass of the SAME posed model (spinning blades included) is
 *   projected onto the street, softened by its low resolution and faded with altitude
 * - budget: ONE shared offscreen WebGLRenderer, created lazily, released after a few idle seconds, rebuilt after a
 *   context loss; nothing renders when the chopper isn't drawn
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/nepal_news_chopper.glb';
const FOV = 38;

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let root: THREE.Group | null = null; // pose group (yaw / pitch / roll), 1 unit = chopper length, nose +X
let mainRotor: THREE.Object3D | null = null;
let tailRotor: THREE.Object3D | null = null;
let rotorDisc: THREE.Mesh | null = null;
let decals: THREE.Mesh[] = [];
const strobes: { mesh: THREE.Mesh; phase: number; period: number }[] = [];
const paintMats: THREE.MeshStandardMaterial[] = [];
/** local (root-space) mount points: chin searchlight gimbal and engine exhaust */
const chinLocal = new THREE.Vector3(0.36, -0.12, 0);
const engineLocal = new THREE.Vector3(-0.05, 0.12, 0);
let mainAngle = 0;
let tailAngle = 0;
let lastSpinT = -1;

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let envTex: THREE.Texture | null = null;
let lastUse = 0;
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
const shadowCam = new THREE.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, 0.1, 20);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
const key = new THREE.DirectionalLight(0xd6e4ff, 2.4);
const fill = new THREE.DirectionalLight(0xffa860, 0.9);
const tmpV = new THREE.Vector3();
let shadowCanvas: HTMLCanvasElement | null = null;
{
  scene.add(new THREE.HemisphereLight(0xbcd2ff, 0x3b2a22, 0.75));
  key.position.set(-1.3, 2.6, 1.7);
  key.castShadow = true;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.012;
  const sc = key.shadow.camera;
  sc.left = -0.85;
  sc.right = 0.85;
  sc.top = 0.85;
  sc.bottom = -0.85;
  sc.near = 0.3;
  sc.far = 8;
  scene.add(key);
  scene.add(key.target);
  fill.position.set(0.6, -1.5, 1.2); // warm palace / city glow from below
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0x93c5fd, 0.8);
  rim.position.set(1.4, 0.8, -1.6);
  scene.add(rim);
  shadowCam.position.set(0, 10, 0);
  shadowCam.up.set(0, 0, -1); // screen-up of the top-down view = away from the viewer
  shadowCam.lookAt(0, 0, 0);
  shadowCam.updateMatrixWorld();
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function heliModelSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function heliModelReady(): boolean {
  return loadState === 'ready';
}
export function heliModelFailed(): boolean {
  return loadState === 'failed';
}

export function ensureHeliModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void loadModel().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[heli3d] model load failed', err);
      loadState = 'failed';
    }
  );
}

/** the livery's canvas texture: a GPU reset wipes its canvas, so it is repainted (see the reset hook) */
let liveryTex: THREE.CanvasTexture | null = null;
onCanvasCacheReset(() => {
  if (!liveryTex) return;
  paintLivery(liveryTex.image as HTMLCanvasElement);
  liveryTex.needsUpdate = true;
});

function makeLiveryTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  paintLivery(c);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  liveryTex = tex;
  return tex;
}

function paintLivery(c: HTMLCanvasElement): void {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 128);
  // crimson / blue press stripe
  g.fillStyle = '#b91c1c';
  g.fillRect(0, 84, 512, 18);
  g.fillStyle = '#1d4ed8';
  g.fillRect(0, 104, 512, 12);
  g.fillStyle = '#facc15';
  g.fillRect(0, 101, 512, 3);
  // bold broadcast lettering: gold outline, white fill
  g.font = '900 66px "Arial Black", "Impact", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  g.lineWidth = 10;
  g.strokeStyle = '#0f172a';
  g.strokeText('NEPAL NEWS', 256, 74);
  g.lineWidth = 5;
  g.strokeStyle = '#facc15';
  g.strokeText('NEPAL NEWS', 256, 74);
  g.fillStyle = '#ffffff';
  g.fillText('NEPAL NEWS', 256, 74);
  // little "LIVE" bug
  g.fillStyle = '#dc2626';
  g.fillRect(8, 8, 70, 26);
  g.fillStyle = '#ffffff';
  g.font = 'bold 20px Arial, sans-serif';
  g.textAlign = 'left';
  g.fillText('LIVE', 18, 29);
}

/** Wrap `node` in a pivot placed at its geometric centre (world-aligned), so it can spin about its own axis. */
function pivotAtCentre(node: THREE.Object3D): THREE.Object3D {
  const parent = node.parent!;
  const box = new THREE.Box3().setFromObject(node, true);
  const c = box.getCenter(new THREE.Vector3());
  const pivot = new THREE.Group();
  pivot.position.copy(c);
  parent.updateMatrixWorld(true);
  // place the pivot in world space with identity world rotation, then hand it to the parent
  const holder = parent;
  holder.attach(pivot);
  pivot.attach(node);
  return pivot;
}

async function loadModel(): Promise<void> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(MODEL_URL);
  const model = gltf.scene;
  const world = new THREE.Group(); // temporary world frame for measuring / pivoting
  world.add(model);
  world.updateMatrixWorld(true);

  const byName = (n: string) => {
    let hit: THREE.Object3D | null = null;
    model.traverse((o) => {
      if (!hit && o.name === n) hit = o;
    });
    return hit as THREE.Object3D | null;
  };
  const mainNode = byName('Propeller_2');
  const tailNode = byName('Propeller');
  const bodyNode = byName('Copter') ?? model;

  // orientation: the long horizontal axis is the fuselage; the tail rotor sits at the tail end
  const all = new THREE.Box3().setFromObject(model, true);
  const size = all.getSize(new THREE.Vector3());
  const lenAxis: 'x' | 'z' = size.x >= size.z ? 'x' : 'z';
  const centre = all.getCenter(new THREE.Vector3());
  const tailC = tailNode ? new THREE.Box3().setFromObject(tailNode, true).getCenter(new THREE.Vector3()) : centre.clone();
  const tailSign = Math.sign(tailC[lenAxis] - centre[lenAxis]) || -1; // which way the tail points
  // rotate so the nose points +X
  const orient = new THREE.Group();
  if (lenAxis === 'x') orient.rotation.y = tailSign > 0 ? Math.PI : 0;
  else orient.rotation.y = tailSign > 0 ? Math.PI / 2 : -Math.PI / 2;
  world.remove(model);
  orient.add(model);
  const norm = new THREE.Group();
  norm.add(orient);
  norm.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(norm, true);
  const s2 = b2.getSize(new THREE.Vector3());
  const k = 1 / Math.max(1e-6, s2.x);
  const c2 = b2.getCenter(new THREE.Vector3());
  norm.scale.setScalar(k);
  norm.position.set(-c2.x * k, -c2.y * k, -c2.z * k);
  const poseRoot = new THREE.Group();
  poseRoot.add(norm);
  poseRoot.updateMatrixWorld(true);

  // rotors spin about their own centres: main about world Y, tail about the lateral (Z) axis
  if (mainNode) mainRotor = pivotAtCentre(mainNode);
  if (tailNode) tailRotor = pivotAtCentre(tailNode);
  poseRoot.updateMatrixWorld(true);

  // materials: glossy paint vs brushed metal (one shared palette texture in the source)
  const metalNames = new Set(['Propeller_Palette_0', 'Propeller_2_Palette_0', 'Legs_Palette_0', 'Cylinder_Palette_0']);
  const isMetal = (m: THREE.Object3D) => {
    let o: THREE.Object3D | null = m;
    while (o) {
      if (metalNames.has(o.name) || o.name === 'Propeller' || o.name === 'Propeller_2' || o.name === 'Legs' || o.name === 'Cylinder') return true;
      o = o.parent;
    }
    return false;
  };
  poseRoot.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    const src = m.material as THREE.MeshStandardMaterial;
    const mat = new THREE.MeshStandardMaterial({ map: src.map ?? null, color: src.color ?? new THREE.Color(1, 1, 1) });
    if (isMetal(m)) {
      mat.metalness = 0.8;
      mat.roughness = 0.25;
    } else {
      mat.metalness = 0.45;
      mat.roughness = 0.22;
      paintMats.push(mat);
    }
    mat.envMapIntensity = 0.9;
    m.material = mat;
  });

  // measurements in pose-root space (1 unit = length)
  const bodyBox = new THREE.Box3().setFromObject(bodyNode, true);
  const bc = bodyBox.getCenter(new THREE.Vector3());
  const bs = bodyBox.getSize(new THREE.Vector3());
  chinLocal.set(bodyBox.max.x - bs.x * 0.12, bodyBox.min.y + bs.y * 0.08, bc.z);
  engineLocal.set(bc.x - bs.x * 0.15, bodyBox.max.y - bs.y * 0.05, bc.z);

  // "NEPAL NEWS" decals flush on both cabin sides
  const tex = makeLiveryTexture();
  const dw = Math.min(0.42, bs.x * 0.62);
  const dh = dw / 4;
  const decalMat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    metalness: 0.45,
    roughness: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    depthWrite: false,
  });
  for (const side of [1, -1]) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), decalMat);
    d.position.set(bc.x - bs.x * 0.05, bc.y - bs.y * 0.08, side > 0 ? bodyBox.max.z + 0.004 : bodyBox.min.z - 0.004);
    d.rotation.y = side > 0 ? 0 : Math.PI;
    d.receiveShadow = true;
    poseRoot.add(d);
    decals.push(d);
  }

  // translucent motion disc on the main rotor plane
  if (mainRotor) {
    const rb = new THREE.Box3().setFromObject(mainRotor, true);
    const rr = Math.max(rb.max.x - rb.min.x, rb.max.z - rb.min.z) / 2;
    const rc = rb.getCenter(new THREE.Vector3());
    rotorDisc = new THREE.Mesh(
      new THREE.CircleGeometry(rr, 40),
      new THREE.MeshBasicMaterial({ color: 0x1f2937, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
    );
    rotorDisc.rotation.x = -Math.PI / 2;
    rotorDisc.position.copy(rc);
    poseRoot.add(rotorDisc);
  }

  // navigation strobes: red port (left = -Z when nose is +X), green starboard, white tail
  const strobe = (color: number, pos: THREE.Vector3, period: number, phase: number) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color }));
    m.position.copy(pos);
    poseRoot.add(m);
    strobes.push({ mesh: m, period, phase });
  };
  strobe(0xff2020, new THREE.Vector3(bc.x, bodyBox.min.y + bs.y * 0.3, bodyBox.min.z - 0.01), 1.1, 0);
  strobe(0x22ff55, new THREE.Vector3(bc.x, bodyBox.min.y + bs.y * 0.3, bodyBox.max.z + 0.01), 1.1, 0);
  strobe(0xffffff, new THREE.Vector3(-0.49, 0.05, 0), 0.9, 0.45);

  root = poseRoot;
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
  envTex?.dispose();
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
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      watchGlCanvas(renderer.domElement);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      const ms = isTouchDevice() ? 256 : 512;
      key.shadow.mapSize.set(ms, ms);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    } catch {
      renderer = null;
      return null;
    }
    void import('three/examples/jsm/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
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
      if (performance.now() - lastUse > GL_IDLE_MS) {
        dropRenderer();
        if (idleTimer !== null) window.clearInterval(idleTimer);
        idleTimer = null;
      }
    }, 2000);
  }
  return renderer;
}

export interface HeliPose {
  /** heading: 0 = nose screen-right, PI = screen-left, +PI/2 = nose toward the camera */
  yaw: number;
  /** + = nose up */
  pitch: number;
  /** + = right side (starboard) dips toward the camera when flying right */
  roll: number;
  /** seconds (any advancing clock) for rotor spin + strobes */
  time: number;
  /** rotor speed factor (1 = full) */
  rotor?: number;
  /** 0..1 fire damage (paint darkens) */
  burn?: number;
}

function applyPose(o: HeliPose): void {
  if (!root) return;
  const dt = lastSpinT < 0 ? 0 : Math.max(0, Math.min(0.1, o.time - lastSpinT));
  lastSpinT = o.time;
  const rs = o.rotor ?? 1;
  mainAngle += dt * 28 * rs;
  tailAngle += dt * 36 * rs;
  if (mainRotor) mainRotor.rotation.set(0, mainAngle, 0);
  if (tailRotor) tailRotor.rotation.set(0, 0, tailAngle);
  root.rotation.set(o.roll, -o.yaw, o.pitch, 'YXZ');
  root.updateMatrixWorld(true);
  for (const s of strobes) s.mesh.visible = ((o.time + s.phase) % s.period) < 0.12;
  const burn = o.burn ?? 0;
  for (const m of paintMats) m.color.setScalar(1 - burn * 0.7);
}

export interface HeliDrawOpts extends HeliPose {
  /** screen centre of the chopper and its length in CSS px */
  x: number;
  y: number;
  lengthPx: number;
  viewW: number;
  viewH: number;
  flash?: number;
}

export interface HeliDrawResult {
  ok: boolean;
  chinX: number;
  chinY: number;
  engineX: number;
  engineY: number;
}

/** Pose, render and composite the chopper. ok=false when the model / WebGL isn't available. */
export function drawHeli3D(ctx: CanvasRenderingContext2D, o: HeliDrawOpts): HeliDrawResult {
  const fail = { ok: false, chinX: o.x, chinY: o.y + o.lengthPx * 0.12, engineX: o.x, engineY: o.y };
  ensureHeliModel();
  if (loadState !== 'ready' || !root) return fail;
  const r = getRenderer();
  if (!r) return fail;
  lastUse = performance.now();
  applyPose(o);

  const L = o.lengthPx;
  const cssW = Math.ceil(L * 1.5);
  const cssH = Math.ceil(L * 1.2);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
  const pw = Math.max(2, Math.round(cssW * pr));
  const ph = Math.max(2, Math.round(cssH * pr));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }
  // line of sight from the screen centre (fov 38, 1:1 with the viewport) -> camera direction around the chopper
  const F = o.viewH / 2 / Math.tan(((FOV / 2) * Math.PI) / 180);
  const az = -Math.atan((o.x - o.viewW / 2) / F);
  const el = Math.atan((o.y - o.viewH / 2) / F) + (6 * Math.PI) / 180;
  const dist = cssH / L / (2 * Math.tan(((FOV / 2) * Math.PI) / 180));
  camera.aspect = cssW / cssH;
  camera.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  scene.overrideMaterial = null;
  if (rotorDisc) rotorDisc.visible = true;
  if (root.parent !== scene) scene.add(root);
  r.shadowMap.enabled = true;
  r.render(scene, camera);

  const left = o.x - cssW / 2;
  const top = o.y - cssH / 2;
  const proj = (v: THREE.Vector3) => {
    tmpV.copy(v);
    root!.localToWorld(tmpV);
    tmpV.project(camera);
    return { x: left + ((tmpV.x + 1) / 2) * cssW, y: top + ((1 - tmpV.y) / 2) * cssH };
  };
  const chin = proj(chinLocal);
  const eng = proj(engineLocal);
  scene.remove(root);

  ctx.save();
  if (o.flash && o.flash > 0) ctx.filter = `brightness(${(1 + o.flash * 2.2).toFixed(2)})`;
  ctx.drawImage(r.domElement, 0, 0, pw, ph, left, top, cssW, cssH);
  ctx.restore();
  return { ok: true, chinX: chin.x, chinY: chin.y, engineX: eng.x, engineY: eng.y };
}

/**
 * Ground shadow: top-down silhouette of the posed chopper (blades included, so the spinning rotor's shadow sweeps on
 * the street), projected onto the ground plane under it. Low-res render = soft penumbra; fades with altitude.
 */
export function drawHeliGroundShadow(
  ctx: CanvasRenderingContext2D,
  o: HeliPose & { x: number; groundY: number; lengthPx: number; altitudePx: number; alpha?: number }
): boolean {
  if (loadState !== 'ready' || !root) return false;
  const r = getRenderer();
  if (!r) return false;
  lastUse = performance.now();
  applyPose(o);
  const h = Math.max(0, o.altitudePx);
  // softer (lower-res) the higher it flies
  const res = Math.round(Math.max(48, Math.min(isTouchDevice() ? 96 : 140, 150 - h * 0.18)));
  if (res !== rendererW || res !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(res, res, false);
    rendererW = rendererH = res;
  }
  scene.overrideMaterial = shadowMat;
  if (rotorDisc) rotorDisc.visible = false;
  for (const d of decals) d.visible = false;
  for (const s of strobes) s.mesh.visible = false;
  scene.add(root);
  r.shadowMap.enabled = false;
  r.render(scene, shadowCam);
  scene.remove(root);
  scene.overrideMaterial = null;
  for (const d of decals) d.visible = true;
  r.shadowMap.enabled = true;

  // copy to a 2D canvas (the next body render reuses the WebGL canvas)
  if (!shadowCanvas) shadowCanvas = document.createElement('canvas');
  if (shadowCanvas.width !== res) {
    shadowCanvas.width = res;
    shadowCanvas.height = res;
  }
  const sg = shadowCanvas.getContext('2d')!;
  sg.clearRect(0, 0, res, res);
  sg.drawImage(r.domElement, 0, 0, res, res);

  const fade = Math.max(0, 1 - h / 1100) * (o.alpha ?? 1);
  if (fade <= 0.02) return true;
  const span = o.lengthPx * 1.6 * (1 + h / 2200); // penumbra spreads with height
  const sx = o.x + h * 0.18; // moonlight from the upper left
  ctx.save();
  ctx.globalAlpha = Math.min(0.5, 0.42 * fade);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(shadowCanvas, sx - span / 2, o.groundY - span * 0.19, span, span * 0.38);
  ctx.restore();
  return true;
}
