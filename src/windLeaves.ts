/**
 * Wind-blown 3D leaves (the street wind particles: 95% leaves, 5% the old newspapers).
 *
 * leaf.glb is one mesh holding a set of four real-scale leaves (coral maple, honey oak, butter-yellow beech, small
 * green maple). It is split into its four leaves, and each one is rendered ONCE through a real 3D camera at FRAMES
 * steps of a full tumble (flips face / back / edge-on, lit like the street) into a CPU-side sprite strip. The game
 * then just picks a frame per particle: dozens of fluttering 3D leaves for the cost of a few drawImage calls, and no
 * WebGL context stays open. The strips are re-baked after a GPU reset.
 */
import * as THREE from 'three';
import { onCanvasCacheReset } from './canvasReset';

const URL = '/assets/models/wind_leaves.glb';
export const LEAF_FRAMES = 24;
/** bake size of one frame (px); drawn at ~18-32 px */
const S = 72;

let state: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let leafGeoms: Array<{ geom: THREE.BufferGeometry; mat: THREE.Material }> = [];
/** one strip per leaf: LEAF_FRAMES frames of S x S side by side */
let strips: HTMLCanvasElement[] = [];

export function windLeavesReady(): boolean {
  return state === 'ready' && strips.length > 0;
}
/** still loading: hold off on papers so the first second isn't all newspapers */
export function windLeavesPending(): boolean {
  return state === 'idle' || state === 'loading';
}
export function windLeafKinds(): number {
  return strips.length;
}

export function ensureWindLeaves(): void {
  if (state !== 'idle') return;
  state = 'loading';
  void load().then(
    () => {
      state = 'ready';
    },
    (err) => {
      console.warn('[windLeaves] load failed', err);
      state = 'failed';
    }
  );
}

onCanvasCacheReset(() => {
  if (state === 'ready' && leafGeoms.length) {
    try {
      bake();
    } catch {
      /* the next reset / reload tries again */
    }
  }
});

async function load(): Promise<void> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(URL);
  let mesh: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
  });
  if (!mesh) throw new Error('no leaf mesh');
  const m = mesh as THREE.Mesh;
  m.updateWorldMatrix(true, false);
  const geom = m.geometry.clone();
  geom.applyMatrix4(m.matrixWorld);
  // decode quantized attributes to plain floats so the pieces can be copied out
  for (const name of Object.keys(geom.attributes)) {
    const a = geom.getAttribute(name) as THREE.BufferAttribute;
    if (!(a.array instanceof Float32Array) || a.normalized) {
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
      geom.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
    }
  }
  const mat = Array.isArray(m.material) ? m.material[0] : m.material;
  (mat as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  leafGeoms = splitIntoLeaves(geom).map((g) => ({ geom: g, mat }));
  bake();
}

/** The four leaves are separate islands of triangles: group them (vertices merged by position, so UV seams don't split a leaf). */
function splitIntoLeaves(geom: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const pos = geom.getAttribute('position');
  const index = geom.getIndex();
  const n = pos.count;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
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
  const key = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    const j = key.get(k);
    if (j === undefined) key.set(k, i);
    else unite(i, j);
  }
  const tri = (t: number, c: number) => (index ? index.getX(t * 3 + c) : t * 3 + c);
  const triCount = index ? index.count / 3 : n / 3;
  for (let t = 0; t < triCount; t++) {
    unite(tri(t, 0), tri(t, 1));
    unite(tri(t, 1), tri(t, 2));
  }
  const groups = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const r = find(tri(t, 0));
    let g = groups.get(r);
    if (!g) groups.set(r, (g = []));
    g.push(t);
  }
  // the real leaves (biggest islands); each small island (a leaf stalk) joins the leaf whose centre is nearest
  const all = [...groups.values()].sort((a, b) => b.length - a.length);
  const centre = (tris: number[]) => {
    const c = new THREE.Vector3();
    for (const t of tris) c.add(new THREE.Vector3(pos.getX(tri(t, 0)), pos.getY(tri(t, 0)), pos.getZ(tri(t, 0))));
    return c.multiplyScalar(1 / tris.length);
  };
  const list = all.filter((g) => g.length > 400);
  const centres = list.map(centre);
  for (const g of all) {
    if (g.length > 400 || list.length === 0) continue;
    const c = centre(g);
    let best = 0;
    for (let i = 1; i < centres.length; i++) if (centres[i].distanceTo(c) < centres[best].distanceTo(c)) best = i;
    list[best].push(...g);
  }
  return list.map((tris) => {
    const out = new THREE.BufferGeometry();
    for (const name of Object.keys(geom.attributes)) {
      const a = geom.getAttribute(name) as THREE.BufferAttribute;
      const arr = new Float32Array(tris.length * 3 * a.itemSize);
      let w = 0;
      for (const t of tris) {
        for (let c = 0; c < 3; c++) {
          const v = tri(t, c);
          for (let k = 0; k < a.itemSize; k++) arr[w++] = a.getComponent(v, k);
        }
      }
      out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
    }
    out.computeBoundingBox();
    const c = out.boundingBox!.getCenter(new THREE.Vector3());
    out.translate(-c.x, -c.y, -c.z);
    out.computeBoundingSphere();
    return out;
  });
}

function bake(): void {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(S, S, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x5b4a3a, 1.5));
    const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
    key.position.set(-1, 2, 2.5);
    scene.add(key);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
    cam.position.set(0, 0, 3);
    cam.lookAt(0, 0, 0);
    const axis = new THREE.Vector3(0.45, 0.25, 1).normalize();
    const flip = new THREE.Vector3(1, 0.2, 0).normalize();
    const next: HTMLCanvasElement[] = [];
    for (const { geom, mat } of leafGeoms) {
      const mesh = new THREE.Mesh(geom, mat);
      scene.add(mesh);
      const r = geom.boundingSphere?.radius ?? 0.1;
      cam.left = cam.bottom = -r * 1.05;
      cam.right = cam.top = r * 1.05;
      cam.updateProjectionMatrix();
      const strip = document.createElement('canvas');
      strip.width = S * LEAF_FRAMES;
      strip.height = S;
      const g = strip.getContext('2d', { willReadFrequently: true })!; // CPU-backed: survives GPU resets
      for (let f = 0; f < LEAF_FRAMES; f++) {
        const a = (f / LEAF_FRAMES) * Math.PI * 2;
        // a tumble: spin around a tilted axis while flipping over (face, edge, back, edge)
        mesh.quaternion.setFromAxisAngle(axis, a).multiply(new THREE.Quaternion().setFromAxisAngle(flip, a * 2));
        mesh.updateMatrixWorld(true);
        renderer.render(scene, cam);
        g.drawImage(canvas, f * S, 0);
      }
      scene.remove(mesh);
      next.push(strip);
    }
    strips = next;
  } finally {
    renderer.dispose();
    try {
      renderer.forceContextLoss();
    } catch {
      /* gone */
    }
  }
}

/** Draw one leaf: `kind` 0..3, `phase` = tumble progress (any real number), centred on (x, y), `size` px across. */
export function drawWindLeaf(ctx: CanvasRenderingContext2D, kind: number, phase: number, x: number, y: number, size: number): void {
  const strip = strips[kind % Math.max(1, strips.length)];
  if (!strip) return;
  const f = ((Math.floor(phase * LEAF_FRAMES) % LEAF_FRAMES) + LEAF_FRAMES) % LEAF_FRAMES;
  ctx.drawImage(strip, f * S, 0, S, S, x - size / 2, y - size / 2, size, size);
}
