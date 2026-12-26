/**
 * Bakes the downloaded dragon ("dragon test.glb", 23 MB, Draco) into Stage 3-2's mid-boss Piro Achar:
 * all 34 clips with short names; still tracks reduced to one key, moving ones thinned; smaller textures; meshopt.
 *   node make_ember_dragon.mjs <dragon.glb> <out.glb> <body texture px> <key tolerance>
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [src, dst, px, tol] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const root = doc.getRoot();
for (const e of root.listExtensionsUsed()) if (e.extensionName === KHRDracoMeshCompression.EXTENSION_NAME) e.dispose();
for (const a of root.listAnimations()) a.setName(a.getName().split('|').pop());
for (const p of root.listMeshes().flatMap((m) => m.listPrimitives())) for (const k of ['TANGENT', 'TEXCOORD_1', 'TEXCOORD_2']) p.setAttribute(k, null);
for (const m of root.listMaterials()) {
  m.setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.62);
  if (m.getName() === 'Body') m.getNormalTexture()?.setName('normal');
  else m.setNormalTexture(null);
  m.getBaseColorTexture()?.setName(m.getName().toLowerCase());
}
const n = Number(px);
/** a bone held still in most clips takes that pose as its rest, and those clips lose the track (three.js fills in the rest) */
function restTracks() {
  const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 2e-3 * Math.max(1, Math.abs(b[i])));
  const clips = root.listAnimations();
  const by = new Map();
  for (const a of clips)
    for (const c of a.listChannels()) {
      const key = c.getTargetPath();
      const m = by.get(c.getTargetNode()) ?? by.set(c.getTargetNode(), {}).get(c.getTargetNode());
      const o = c.getSampler().getOutput();
      const first = o.getElement(0, []);
      let still = true;
      for (let i = 1; i < o.getCount() && still; i++) still = same(o.getElement(i, []), first);
      (m[key] ??= []).push({ a, c, first, still });
    }
  let cut = 0;
  for (const [node, paths] of by)
    for (const [path, list] of Object.entries(paths)) {
      const name = path[0].toUpperCase() + path.slice(1);
      let rest = node[`get${name}`]();
      if (list.length === clips.length) {
        const still = list.filter((q) => q.still);
        const best = still.map((q) => [still.filter((r) => same(r.first, q.first)).length, q.first]).sort((x, y) => y[0] - x[0])[0];
        if (best) node[`set${name}`]((rest = best[1]));
      }
      for (const q of list) if (q.still && same(q.first, rest)) (q.c.dispose(), cut++);
    }
  console.log('still tracks dropped', cut, 'left', clips.reduce((k, a) => k + a.listChannels().length, 0));
}
const tex = (pattern, s, quality) => textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [s, s], quality, pattern });
await doc.transform(
  resample({ tolerance: Number(tol) }),
  restTracks,
  tex(/^body$/, n, 84), tex(/^normal$/, n / 2, 80), tex(/^wings$/, n / 2, 82), tex(/^eyes$/, 128, 85),
  dedup(), prune({ keepAttributes: false }), meshopt({ encoder: MeshoptEncoder, level: 'high' })
);
await io.write(dst, doc);
console.log(root.listAnimations().length, 'clips', root.listTextures().map((t) => `${t.getName()} ${t.getSize()} ${t.getImage().length}`).join(' | '));
