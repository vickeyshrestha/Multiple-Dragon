/**
 * Stage 1 (Kathmandu) leafy billboard trees.
 * public/assets/models/kathmandu_trees.glb = billboard_tree_pack.glb with textures resized to 512 px
 * (gltf-transform resize) and then gltfpack -cc (meshopt). Each tree in the pack is one alpha-textured card
 * (the big tree is three crossed cards). On load every tree node is baked into its own pivot: trunk base at the
 * origin, card turned to face the camera (+Z), height normalised to 1 so the caller scales it to street size.
 * The leafless "DeadTree" card is dropped so the streets only show lush green varieties.
 * Foliage uses alpha-cutout (alphaTest 0.45, no blending): no depth-sorting artefacts, cheap fill-rate on mobile.
 */
import * as THREE from 'three';

const MODEL_URL = '/assets/models/kathmandu_trees.glb';

export interface TreeVariant {
  name: string;
  /** unit-height tree, trunk base at (0,0,0) */
  object: THREE.Object3D;
  /** card width / height */
  aspect: number;
  /** upright copy of the card texture (glTF textures are stored bottom-up), source for the projected ground shadow */
  shadowImg: HTMLCanvasElement | null;
  /** transparent rows under the trunk base, as a fraction of the card height */
  padBottom: number;
  /** the card maps its texture right-to-left (u falls as x rises): the 2D shadow must be mirrored to match */
  mirrored: boolean;
}

/** Card texture flipped upright + its empty bottom margin (for the 2D silhouette shadow). */
function uprightTexture(map: THREE.Texture | null): { img: HTMLCanvasElement | null; pad: number } {
  const src = map?.image as CanvasImageSource & { width: number; height: number } | undefined;
  if (!src || !src.width || typeof document === 'undefined') return { img: null, pad: 0 };
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return { img: null, pad: 0 };
  g.translate(0, c.height);
  g.scale(1, -1);
  g.drawImage(src, 0, 0);
  // one-time scan for the lowest opaque row (trunk base)
  const data = g.getImageData(0, 0, c.width, c.height).data;
  let bottom = c.height - 1;
  scan: for (; bottom > 0; bottom--) {
    for (let x = 0; x < c.width; x += 2) if (data[(bottom * c.width + x) * 4 + 3] > 110) break scan;
  }
  return { img: c, pad: (c.height - 1 - bottom) / c.height };
}

/**
 * Shared wind uniforms for every tree card (set each frame by the foliage engine). The vertex shader bends the
 * canopy about the trunk base (height^2 weight, so the trunk stays planted) and adds a fast per-leaf flutter.
 * strength: ~0.3 sunny breeze .. ~1 rain .. ~1.5 thunder gusts. dir: +1 blows right, -1 left (world space).
 */
export const treeWind = {
  uWindT: { value: 0 },
  uWind: { value: 0.3 },
  uWindDir: { value: 1 },
};

function addWind(mat: THREE.Material): void {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, treeWind);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindT;
        uniform float uWind;
        uniform float uWindDir;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float hgt = clamp(position.y, 0.0, 1.0);
          float bend = hgt * hgt;
          float ph = modelMatrix[3][0] * 0.0137;
          float gust = sin(uWindT * (0.8 + uWind * 1.5) + ph) * 0.62 + sin(uWindT * (2.1 + uWind * 2.2) + ph * 1.9) * 0.38;
          float sway = (gust * (0.010 + uWind * 0.030) + uWindDir * uWind * 0.030) * bend;
          float leafMask = smoothstep(0.3, 0.65, hgt);
          float flutter = sin(uWindT * (5.5 + uWind * 7.0) + position.x * 41.0 + position.y * 27.0) * (0.0025 + uWind * 0.0085) * leafMask;
          float flutter2 = cos(uWindT * (4.3 + uWind * 5.0) + position.x * 29.0 - position.y * 33.0) * (0.002 + uWind * 0.006) * leafMask;
          transformed.x += (sway + flutter) * sign(modelMatrix[0][0]);
          transformed.y += flutter2 - abs(sway) * 0.12 * hgt;
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'kathmandu-tree-wind';
}

let variants: TreeVariant[] | null = null;
let loading: Promise<TreeVariant[] | null> | null = null;
let failed = false;

export function kathmanduTreesReady(): boolean {
  return variants !== null;
}
export function kathmanduTreesFailed(): boolean {
  return failed;
}
export function getKathmanduTreeVariants(): TreeVariant[] | null {
  return variants;
}

/** Per-name weight: the pack's lushest trees appear most often, the root-heavy one occasionally. */
const WEIGHT: Record<string, number> = {
  Tree1Billboard: 3,
  Tree3Billboard: 3,
  Tree4Billboard: 3,
  BigTreeBillboard: 2,
  CrazyRootsBillboard: 1,
};

export function ensureKathmanduTrees(): Promise<TreeVariant[] | null> {
  if (variants) return Promise.resolve(variants);
  if (!loading) {
    loading = (async () => {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'),
      ]);
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const gltf = await loader.loadAsync(MODEL_URL);
      gltf.scene.updateMatrixWorld(true);
      const out: TreeVariant[] = [];
      // tree roots = nodes whose name ends in "Billboard" (optionally ".001"), each holding the card mesh(es)
      const roots: THREE.Object3D[] = [];
      gltf.scene.traverse((o) => {
        if (/Billboard(\.\d+)?$/.test(o.name) && !roots.some((r) => r === o.parent)) roots.push(o);
      });
      for (const root of roots) {
        const name = root.name.replace(/\.\d+$/, '');
        if (/dead/i.test(name)) continue; // leafless variant: not on Kathmandu's streets
        const geos: THREE.BufferGeometry[] = [];
        let srcMat: THREE.MeshStandardMaterial | null = null;
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          // meshopt/quantized attributes (normalized int16 etc.) -> plain floats before baking any transform
          const g = new THREE.BufferGeometry();
          for (const [key, attr] of Object.entries(m.geometry.attributes)) {
            const a = attr as THREE.BufferAttribute;
            const arr = new Float32Array(a.count * a.itemSize);
            for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.getComponent(i, k);
            g.setAttribute(key, new THREE.BufferAttribute(arr, a.itemSize));
          }
          if (m.geometry.index) g.setIndex(Array.from(m.geometry.index.array as ArrayLike<number>));
          if (!g.getAttribute('normal')) g.computeVertexNormals();
          g.applyMatrix4(m.matrixWorld); // bake the pack's node transforms (quantization, Z-up fix, 100x scales)
          geos.push(g);
          srcMat ??= (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
        });
        if (geos.length === 0 || !srcMat) continue;
        const group = new THREE.Group();
        const box = new THREE.Box3();
        for (const g of geos) {
          g.computeBoundingBox();
          box.union(g.boundingBox!);
        }
        const size = box.getSize(new THREE.Vector3());
        // face the camera: the card's wide horizontal axis becomes screen X
        const turn = size.z > size.x ? Math.PI / 2 : 0;
        const pivotBox = new THREE.Box3();
        for (const g of geos) {
          if (turn) g.rotateY(turn);
          g.computeBoundingBox();
          pivotBox.union(g.boundingBox!);
        }
        const c = pivotBox.getCenter(new THREE.Vector3());
        const h = pivotBox.max.y - pivotBox.min.y;
        const w = pivotBox.max.x - pivotBox.min.x;
        const s = 1 / Math.max(1e-6, h);
        const map = (srcMat as THREE.MeshStandardMaterial).map;
        if (map) {
          map.colorSpace = THREE.SRGBColorSpace;
          map.anisotropy = 2;
        }
        // lit by the stage's warm ambient + key light, alpha-cutout, both faces, never in the shadow passes
        const mat = new THREE.MeshLambertMaterial({
          map,
          color: new THREE.Color(1.18, 1.16, 1.08), // the baked cards are dark: lift them to match the warm street light
          alphaTest: 0.45,
          transparent: false,
          side: THREE.DoubleSide,
        });
        addWind(mat);
        for (const g of geos) {
          g.translate(-c.x, -pivotBox.min.y, -c.z);
          g.scale(s, s, s);
          // flat cards: smooth constant normal toward the camera so both lights read the canopy evenly
          const n = g.getAttribute('normal');
          if (n) for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.25, 1);
          const mesh = new THREE.Mesh(g, mat);
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          group.add(mesh);
        }
        // which way does the texture run across the (now camera-facing) card?
        let mirrored = false;
        {
          const g0 = geos[0];
          const pos = g0.getAttribute('position');
          const uv = g0.getAttribute('uv');
          if (pos && uv) {
            let iMin = 0;
            let iMax = 0;
            for (let i = 1; i < pos.count; i++) {
              if (pos.getX(i) < pos.getX(iMin)) iMin = i;
              if (pos.getX(i) > pos.getX(iMax)) iMax = i;
            }
            mirrored = uv.getX(iMin) > uv.getX(iMax);
          }
        }
        const up = uprightTexture(map);
        out.push({ name, object: group, aspect: w / Math.max(1e-6, h), shadowImg: up.img, padBottom: up.pad, mirrored });
      }
      if (out.length === 0) throw new Error('no tree variants in pack');
      variants = out;
      return out;
    })().catch((err) => {
      console.warn('[trees] kathmandu_trees.glb failed, keeping procedural trees', err);
      failed = true;
      return null;
    });
  }
  return loading;
}

/** Variant pick for slot i: weighted, deterministic (same street every run), consecutive trees never repeat. */
export function pickTreeVariant(list: TreeVariant[], i: number, prev: TreeVariant | null): TreeVariant {
  const pool: TreeVariant[] = [];
  for (const v of list) for (let k = 0; k < (WEIGHT[v.name] ?? 1); k++) pool.push(v);
  let idx = Math.floor(Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 * pool.length);
  if (pool[idx] === prev) idx = (idx + 1) % pool.length;
  if (pool[idx] === prev) idx = (idx + 2) % pool.length;
  return pool[idx];
}
