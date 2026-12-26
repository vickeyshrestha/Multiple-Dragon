/** Step 2 after make_wind_tree.py: small webp textures, trimmed animation, meshopt.
 *   node make_wind_tree.mjs <raw.glb> <out.glb> <leaf texture px>   (needs @gltf-transform/*, meshoptimizer, sharp) */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
const [src, dst] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const px = Number(process.argv[4] ?? 1024); // leaf texture; the bark gets half
const tex = (alpha) => doc.getRoot().listMaterials().filter((m) => (m.getAlphaMode() === 'OPAQUE') !== alpha).map((m) => m.getBaseColorTexture());
for (const t of tex(true)) t.setName('leaf');
for (const t of tex(false)) t.setName('bark');
await doc.transform(
  resample({ tolerance: 5e-4 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px / 2, px / 2], quality: 82, pattern: /bark/ }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px, px], quality: 82, pattern: /leaf/ }),
  dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' })
);
await io.write(dst, doc);
