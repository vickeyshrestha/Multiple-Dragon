/**
 * Stage 1 (Kathmandu) curb flowers from the "collection of colorful flowers" set.
 * Set flowers.fbx -> FBX2glTF -> gltfpack -cc -si 0.3 (meshopt, simplified to ~3.4k triangles per flower; they are
 * ~35 px tall on screen) = public/assets/models/kathmandu_flowers.glb.
 * The set has 5 flowers (magenta, blush pink, teal, red-orange, purple petals; yellow centre; green stem + leaves).
 * Each is baked into plain float geometry per material, stem base at the origin, height normalised to 1, so the
 * foliage layer can draw every flower of one variant with a single InstancedMesh per material.
 */
import * as THREE from 'three';

const MODEL_URL = '/assets/models/kathmandu_flowers.glb';

export interface FlowerVariant {
  /** one entry per material: geometry (unit height, base at origin) + material */
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>;
}

let variants: FlowerVariant[] | null = null;
let loading: Promise<FlowerVariant[] | null> | null = null;

export function getKathmanduFlowerVariants(): FlowerVariant[] | null {
  return variants;
}

function toFloatGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [key, attr] of Object.entries(src.attributes)) {
    if (key !== 'position' && key !== 'normal') continue; // flat-coloured materials: no UVs needed
    const a = attr as THREE.BufferAttribute;
    const arr = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(key, new THREE.BufferAttribute(arr, a.itemSize));
  }
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  return g;
}

export function ensureKathmanduFlowers(): Promise<FlowerVariant[] | null> {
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
      // one flower = one named node directly holding (or wrapping) its mesh primitives
      const flowerRoots: THREE.Object3D[] = [];
      gltf.scene.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        // one flower = everything under one child of the set's RootNode (petals / centre / stem primitives, plus any
        // quantization wrapper nodes gltfpack added)
        let r: THREE.Object3D = o;
        while (r.parent && r.parent !== gltf.scene && r.parent.name !== 'RootNode') r = r.parent;
        if (!flowerRoots.includes(r)) flowerRoots.push(r);
      });
      const out: FlowerVariant[] = [];
      for (const root of flowerRoots) {
        const parts: FlowerVariant['parts'] = [];
        const box = new THREE.Box3();
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const g = toFloatGeometry(m.geometry);
          g.applyMatrix4(m.matrixWorld);
          if (!g.getAttribute('normal')) g.computeVertexNormals();
          g.computeBoundingBox();
          box.union(g.boundingBox!);
          const src = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
          const material = new THREE.MeshStandardMaterial({
            color: src.color?.clone() ?? new THREE.Color(0x22c55e),
            roughness: 0.62,
            metalness: 0,
            side: THREE.DoubleSide,
          });
          parts.push({ geometry: g, material });
        });
        if (parts.length === 0) continue;
        const c = box.getCenter(new THREE.Vector3());
        const s = 1 / Math.max(1e-6, box.max.y - box.min.y);
        for (const p of parts) {
          p.geometry.translate(-c.x, -box.min.y, -c.z);
          p.geometry.scale(s, s, s);
          p.geometry.computeBoundingSphere();
        }
        out.push({ parts });
      }
      if (out.length === 0) throw new Error('no flowers in set');
      variants = out;
      return out;
    })().catch((err) => {
      console.warn('[flowers] kathmandu_flowers.glb failed, keeping procedural flowers', err);
      return null;
    });
  }
  return loading;
}
