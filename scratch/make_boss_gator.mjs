/**
 * Bakes the downloaded alligator (alligator.glb, 4096 px textures, Draco) into the game's Khainee & Surtee model:
 * all 19 clips with short names, resampled; smaller textures; meshopt compression.
 * The Stage 1-2 vulture (boss_vulture 2048 px, _lite 1024 px) is made with it too, from vulture.glb.
 *   node make_boss_gator.mjs <alligator.glb> <out.glb> <texture px>   (needs @gltf-transform/*, draco3dgltf, meshoptimizer, sharp)
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [src, dst, px] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const root = doc.getRoot();
for (const e of root.listExtensionsUsed()) if (e.extensionName === KHRDracoMeshCompression.EXTENSION_NAME) e.dispose();
for (const a of root.listAnimations()) a.setName(a.getName().split('|').pop());
for (const p of root.listMeshes().flatMap((m) => m.listPrimitives())) {
  // (tangents are worked out in the shader; the spare texture coordinates are not used)
  for (const k of ['TANGENT', 'TEXCOORD_1', 'TEXCOORD_2']) if (k === 'TANGENT' || !used(k)) p.setAttribute(k, null);
}
function used(k) {
  const n = Number(k.at(-1));
  return root.listMaterials().some((m) => [m.getBaseColorTextureInfo(), m.getNormalTextureInfo(), m.getMetallicRoughnessTextureInfo()].some((i) => i?.getTexCoord() === n));
}
const size = Number(px);
await doc.transform(
  resample(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 86 }),
  dedup(),
  prune(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' })
);
await io.write(dst, doc);
console.log(root.listAnimations().map((a) => a.getName()).join(' '));
