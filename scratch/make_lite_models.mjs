/* Lighter copies of the Chitwan animals for the website and for phones: fewer triangles, smaller textures.
   node make_lite_models.mjs <in.glb> <out.glb> <triangles, 0 = keep> <colour px> <other maps px>
   (needs @gltf-transform/core, extensions, functions, meshoptimizer and sharp) */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [, , src, out, tris, colourPx, mapPx] = process.argv;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const root = doc.getRoot();
const count = () => root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0);
const before = count();
if (+tris) {
  await doc.transform(dequantize());
  for (const p of root.listMeshes().flatMap((m) => m.listPrimitives())) {
    // one smooth normal per point: thousands of needless splits would stop the simplifier
    const pos = p.getAttribute('POSITION');
    const nor = p.getAttribute('NORMAL');
    p.setAttribute('TANGENT', null);
    const sum = new Map();
    const v = [];
    const key = (i) => pos.getElement(i, v).map((x) => Math.round(x * 2e4)).join();
    for (let i = 0; i < pos.getCount(); i++) {
      const k = key(i);
      const n = nor.getElement(i, []);
      const s = sum.get(k) ?? [0, 0, 0];
      sum.set(k, s.map((x, c) => x + n[c]));
    }
    for (let i = 0; i < pos.getCount(); i++) {
      const s = sum.get(key(i));
      const l = Math.hypot(...s) || 1;
      nor.setElement(i, s.map((x) => x / l));
    }
  }
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, +tris / before), error: 0.02 }));
}
const colour = new Set(root.listMaterials().map((m) => m.getBaseColorTexture()).filter(Boolean));
for (const t of root.listTextures()) {
  const px = colour.has(t) ? +colourPx : +mapPx;
  const [w, h] = t.getSize();
  if (Math.max(w, h) <= px) continue;
  const img = sharp(t.getImage()).resize({ width: w >= h ? px : undefined, height: h > w ? px : undefined, kernel: 'lanczos3' });
  t.setImage(new Uint8Array(await (t.getMimeType() === 'image/png' ? img.png() : t.getMimeType() === 'image/webp' ? img.webp({ quality: 88 }) : img.jpeg({ quality: 88 })).toBuffer()));
}
// (only new textures: the packed body is left exactly as it is; packing it twice loses its skin)
if (+tris) await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(out, doc);
console.log(out.split('/').pop(), Math.round(before), '->', Math.round(count()), 'triangles');
