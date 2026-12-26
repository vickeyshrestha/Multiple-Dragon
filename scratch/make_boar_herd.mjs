/**
 * Bakes the light wild boar of the Chitwan stampede (15 of them on screen at once) out of wild_boar_lite.glb:
 * run clip only, ~7k triangles, 512 px colour texture.
 * (the single wild boar of Chitwan, wild_boar_lite.glb, is made the same way from the full one's first light version, with
 *  "16000 1024 all" at the end)
 *   node make_boar_herd.mjs <wild_boar_lite.glb> <boar_herd.glb> [triangles] [texture px] [all = every clip]   (needs @gltf-transform/*, meshoptimizer, sharp)
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, dequantize, prune, resample, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [src, dst, budget = 7500, px = 512, clips = 'run'] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
for (const a of doc.getRoot().listAnimations()) {
  if (clips === 'all' || a.getName() === 'run') continue;
  for (const s of a.listSamplers()) s.dispose();
  a.dispose();
}
const tris = () => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
const before = tris();
for (const m of doc.getRoot().listMaterials()) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9);
// (split normals keep the simplifier from joining anything: drop them, simplify across the texture seams, rebuild them)
const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
for (const p of prims) {
  p.setAttribute('NORMAL', null).setAttribute('TANGENT', null);
}
await doc.transform(dequantize(), weld());
for (const p of prims) {
  const pos = new Float32Array(p.getAttribute('POSITION').getArray());
  const uv = new Float32Array(p.getAttribute('TEXCOORD_0').getArray());
  const idx = new Uint32Array(p.getIndices().getArray());
  const [out, err] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, uv, 2, [0.6, 0.6], null, +budget * 3, 0.2, ['Permissive', 'Prune']);
  console.log('simplify error', err);
  p.setIndices(doc.createAccessor().setType('SCALAR').setBuffer(doc.getRoot().listBuffers()[0]).setArray(out));
  // smooth normals, shared by every vertex at the same spot
  const sum = new Map();
  const key = (i) => `${pos[i * 3].toFixed(4)},${pos[i * 3 + 1].toFixed(4)},${pos[i * 3 + 2].toFixed(4)}`;
  for (let t = 0; t < out.length; t += 3) {
    const [a, b, c] = [out[t], out[t + 1], out[t + 2]].map((i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
    const u = b.map((v, k) => v - a[k]);
    const v = c.map((w, k) => w - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (let k = 0; k < 3; k++) {
      const s = sum.get(key(out[t + k])) ?? [0, 0, 0];
      sum.set(key(out[t + k]), s.map((q, j) => q + n[j]));
    }
  }
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length / 3; i++) {
    const s = sum.get(key(i)) ?? [0, 1, 0];
    const l = Math.hypot(...s) || 1;
    nor.set(s.map((q) => q / l), i * 3);
  }
  p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setBuffer(doc.getRoot().listBuffers()[0]).setArray(nor));
}
await doc.transform(
  (d) => d.getRoot().listMeshes().forEach((m) => m.listPrimitives().forEach((p) => compactPrimitive(p))),
  resample(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+px, +px], quality: 82 }),
  dedup(),
  prune()
);
await io.write(dst, doc);
console.log(`${before} -> ${tris()} triangles`);
