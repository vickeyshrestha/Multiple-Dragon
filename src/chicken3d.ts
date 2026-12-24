/**
 * Live 3D street chickens for Final Stage Chitwan (Stage 4): a rooster and a hen from
 * public/assets/models/chitwan_rooster_hen.glb (handpainted pack, texture resized to 512 px, gltfpack -cc).
 *
 * The pack ships both birds merged into ONE mesh, so on load the triangles are split into connected islands and the
 * islands are clustered by position into two birds; the bigger one is the rooster. Each bird is re-centred (feet on
 * y = 0), turned to face +X (beak = screen-right at yaw 0) and normalised to unit height.
 *
 * Drawing follows the live 3D rhino: ONE shared offscreen WebGLRenderer (fov 38, lazily created, released when idle,
 * rebuilt after a context loss). Each visible bird is posed (yaw / peck pitch / waddle + flutter roll / hop), rendered
 * with specular plumage under a warm Chitwan sun and a real PCF shadow on an invisible ShadowMaterial ground, then
 * composited into the engine's depth-sorted pass at its ground point, so it sorts in front of / behind fighters.
 * Nothing renders when no bird is on screen.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/chitwan_rooster_hen.glb';
const FOV = 38;

export type ChickenKind = 'rooster' | 'hen';

interface BirdTemplate {
  mesh: THREE.Mesh;
  /** length along the beak axis / height (unit-height model) */
  len: number;
}

let templates: Record<ChickenKind, BirdTemplate> | null = null;
let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 40);
const SUN_DIR = new THREE.Vector3(-0.9, 1.6, 0.7).normalize();
const sun = new THREE.DirectionalLight(0xffd59a, 2.6); // warm golden Chitwan sun: key light + shadow caster
const shadowGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.4, transparent: true, depthWrite: false })
);
const pivot = new THREE.Group();
const tmpV = new THREE.Vector3();
{
  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x6b5a3a, 1.25));
  sun.castShadow = true;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun);
  scene.add(sun.target);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 0.7);
  rim.position.set(1.2, 1.0, -1.6);
  scene.add(rim);
  shadowGround.rotation.x = -Math.PI / 2;
  shadowGround.position.y = 0.001;
  shadowGround.receiveShadow = true;
  shadowGround.renderOrder = -1;
  scene.add(shadowGround);
  scene.add(pivot);
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function chickenModelSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function chickenModelReady(): boolean {
  return loadState === 'ready';
}
export function chickenModelFailed(): boolean {
  return loadState === 'failed';
}

export function ensureChickenModel(): Promise<void> {
  if (loadState !== 'idle') return Promise.resolve();
  loadState = 'loading';
  return loadTemplates().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[chicken3d] model load failed', err);
      loadState = 'failed';
    }
  );
}

/** quantized / meshopt attribute -> plain float copy */
function floatAttr(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return out;
}

async function loadTemplates(): Promise<void> {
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
    if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh;
  });
  if (!src) throw new Error('no mesh');
  const mesh = src as THREE.Mesh;
  const srcMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  const map = srcMat.map ?? null;
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  // world-space float positions (pack transforms baked) + uv + normal
  const g = mesh.geometry;
  const posA = g.getAttribute('position');
  const pos = floatAttr(posA);
  const m4 = mesh.matrixWorld;
  for (let i = 0; i < posA.count; i++) {
    tmpV.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(m4);
    pos[i * 3] = tmpV.x;
    pos[i * 3 + 1] = tmpV.y;
    pos[i * 3 + 2] = tmpV.z;
  }
  const uvA = g.getAttribute('uv');
  const uv = uvA ? floatAttr(uvA) : null;
  const n = posA.count;
  const index: ArrayLike<number> = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i);

  // ---- split the merged mesh: connected islands (union-find over triangles + coincident vertices) ----
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let t = 0; t < index.length; t += 3) {
    unite(index[t], index[t + 1]);
    unite(index[t], index[t + 2]);
  }
  const weld = new Map<string, number>(); // UV seams split vertices: weld identical positions
  for (let i = 0; i < n; i++) {
    const key = `${pos[i * 3].toFixed(4)},${pos[i * 3 + 1].toFixed(4)},${pos[i * 3 + 2].toFixed(4)}`;
    const w = weld.get(key);
    if (w === undefined) weld.set(key, i);
    else unite(i, w);
  }
  // island centroids, then the widest gap along the axis the two birds are spread over separates them
  const isl = new Map<number, { sx: number; sz: number; c: number }>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const e = isl.get(r) ?? { sx: 0, sz: 0, c: 0 };
    e.sx += pos[i * 3];
    e.sz += pos[i * 3 + 2];
    e.c++;
    isl.set(r, e);
  }
  const all = new THREE.Box3().setFromArray(pos);
  const spanX = all.max.x - all.min.x;
  const spanZ = all.max.z - all.min.z;
  const axis = spanX >= spanZ ? 0 : 2;
  const cents = [...isl.entries()].map(([r, e]) => ({ r, v: (axis === 0 ? e.sx : e.sz) / e.c, c: e.c })).sort((a, b) => a.v - b.v);
  let cut = cents.length > 1 ? (cents[0].v + cents[cents.length - 1].v) / 2 : 0;
  let best = -1;
  for (let i = 0; i + 1 < cents.length; i++) {
    const gap = cents[i + 1].v - cents[i].v;
    if (gap > best) {
      best = gap;
      cut = (cents[i].v + cents[i + 1].v) / 2;
    }
  }
  const sideOf = new Map<number, 0 | 1>();
  for (const e of cents) sideOf.set(e.r, e.v < cut ? 0 : 1);

  // ---- one geometry per bird ----
  const builds: Array<{ geo: THREE.BufferGeometry; h: number }> = [];
  for (const side of [0, 1] as const) {
    const remap = new Map<number, number>();
    const P: number[] = [];
    const U: number[] = [];
    const I: number[] = [];
    for (let t = 0; t < index.length; t += 3) {
      if (sideOf.get(find(index[t])) !== side) continue;
      for (let k = 0; k < 3; k++) {
        const v = index[t + k];
        let nv = remap.get(v);
        if (nv === undefined) {
          nv = P.length / 3;
          remap.set(v, nv);
          P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          if (uv) U.push(uv[v * 2], uv[v * 2 + 1]);
        }
        I.push(nv);
      }
    }
    if (I.length === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.setIndex(I);
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    builds.push({ geo, h: b.max.y - b.min.y });
  }
  if (builds.length < 2) throw new Error('could not split rooster / hen');
  builds.sort((a, b) => b.h - a.h); // bigger = rooster

  const make = (geo: THREE.BufferGeometry): BirdTemplate => {
    geo.computeBoundingBox();
    let b = geo.boundingBox!;
    const c = b.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -b.min.y, -c.z);
    const h = b.max.y - b.min.y;
    geo.scale(1 / h, 1 / h, 1 / h);
    // beak direction: the head is the highest part and sits forward of the body centre
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    let hx = 0;
    let hz = 0;
    let hc = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0.8) {
        hx += p.getX(i);
        hz += p.getZ(i);
        hc++;
      }
    }
    const ang = hc ? Math.atan2(hz / hc, hx / hc) : 0; // where the head points in the x/z plane
    geo.rotateY(ang); // -> head toward +X
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    b = geo.boundingBox!;
    const c2 = b.getCenter(new THREE.Vector3());
    geo.translate(-c2.x, 0, -c2.z);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0.08 });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = false;
    m.frustumCulled = false;
    return { mesh: m, len: b.max.x - b.min.x };
  };
  templates = { rooster: make(builds[0].geo), hen: make(builds[1].geo) };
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

export interface ChickenDrawOpts {
  kind: ChickenKind;
  /** screen x / screen y of the ground point under the bird */
  screenX: number;
  groundY: number;
  /** bird height in CSS px */
  heightPx: number;
  /** heading: 0 = beak screen-right, PI = screen-left, +PI/2 = toward the camera */
  yaw: number;
  /** beak down (+) for pecking */
  pitch: number;
  /** side-to-side waddle / wing flutter roll */
  roll: number;
  /** hop height above the ground (CSS px) */
  hopPx: number;
  /** camera parallax: azimuth (rad) and elevation (rad) */
  azimuth: number;
  elevation: number;
}

/** Pose, render and composite one bird. Returns false when 3D is unavailable (bird is simply not drawn). */
export function drawChicken3D(ctx: CanvasRenderingContext2D, o: ChickenDrawOpts): boolean {
  if (loadState !== 'ready' || !templates) return false;
  const r = getRenderer();
  if (!r) return false;
  lastUse = performance.now();
  const t = templates[o.kind];
  const H = o.heightPx;
  const hop = o.hopPx / Math.max(1, H);

  // pose: yaw about the feet, then peck pitch / roll about the body; the hop lifts the bird off its shadow
  pivot.clear();
  pivot.add(t.mesh);
  t.mesh.position.set(0, 0, 0);
  pivot.position.set(0, hop, 0);
  pivot.rotation.set(o.roll, -o.yaw, -o.pitch, 'YXZ');
  pivot.updateMatrixWorld(true);

  // framing (1 unit = bird height): room for the hop above and the shadow around
  const span = Math.max(t.len, 1) * 1.6;
  const cssW = Math.ceil(H * span * 1.5);
  const above = H * (1.5 + hop);
  const cssH = Math.ceil(above + H * 0.7);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1 : 1.35); // ~50 px birds: higher ratios cost fill for no visible gain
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
  const ce = Math.cos(o.elevation);
  const lookY = (above - cssH / 2) / H;
  camera.position.set(Math.sin(o.azimuth) * ce * dist, lookY + Math.sin(o.elevation) * dist, Math.cos(o.azimuth) * ce * dist);
  camera.lookAt(0, lookY, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // real-time shadow: small map, frustum fitted tightly around the bird
  const mapSize = isTouchDevice() ? 256 : 512;
  if (sun.shadow.mapSize.x !== mapSize) {
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const sc = sun.shadow.camera;
  const ext = span * 0.9 + hop;
  sc.left = -ext;
  sc.right = ext;
  sc.top = ext;
  sc.bottom = -ext;
  sc.near = 0.1;
  sc.far = 10;
  sc.updateProjectionMatrix();
  sun.position.copy(SUN_DIR).multiplyScalar(4);
  sun.target.position.set(0, 0, 0);
  sun.target.updateMatrixWorld();
  shadowGround.scale.set(span * 4, span * 4, 1);
  shadowGround.updateMatrixWorld();

  r.render(scene, camera);

  tmpV.set(0, 0, 0).project(camera);
  const gx = ((tmpV.x + 1) / 2) * cssW;
  const gy = ((1 - tmpV.y) / 2) * cssH;
  ctx.drawImage(r.domElement, 0, rendererH - ph, pw, ph, o.screenX - gx, o.groundY - gy, cssW, cssH);
  return true;
}
