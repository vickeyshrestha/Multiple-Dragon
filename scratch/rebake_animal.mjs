/* An animal whose texture is cut into thousands of scraps cannot be simplified as it is. This gives it a light body with
   one clean colour texture and keeps its skeleton and clips. Two steps, with rebake_animal.py (Blender) in between:
   node rebake_animal.mjs plain <in.glb> <plain.glb>        the bare body, for Blender
   node rebake_animal.mjs merge <in.glb> <low.glb> <out.glb>   the new body on the old skeleton */
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [, , step, src, a, b] = process.argv;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
await doc.transform(dequantize());
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const base = prim.getMaterial().getBaseColorTexture();
if (step === 'plain') {
  const d = new Document();
  const buf = d.createBuffer();
  const copy = (x, type) => d.createAccessor().setType(type).setArray(x.getArray().slice()).setBuffer(buf);
  const uv = copy(prim.getAttribute('TEXCOORD_0'), 'VEC2');
  const tr = prim.getMaterial().getBaseColorTextureInfo().getExtension('KHR_texture_transform');
  if (tr) for (let i = 0; i < uv.getCount(); i++) uv.setElement(i, uv.getElement(i, []).map((x, c) => x * tr.getScale()[c] + tr.getOffset()[c]));
  const m = d.createMaterial('old').setBaseColorTexture(d.createTexture('old').setImage(base.getImage()).setMimeType(base.getMimeType()));
  const p = d.createPrimitive().setMaterial(m).setIndices(copy(prim.getIndices(), 'SCALAR')).setAttribute('POSITION', copy(prim.getAttribute('POSITION'), 'VEC3')).setAttribute('TEXCOORD_0', uv);
  d.createScene().addChild(d.createNode('body').setMesh(d.createMesh('body').addPrimitive(p)));
  await io.write(a, d);
} else {
  const low = (await io.read(a)).getRoot();
  const node = low.listNodes().find((n) => n.getMesh());
  const lp = node.getMesh().listPrimitives()[0];
  const W = node.getWorldMatrix();
  const pos = prim.getAttribute('POSITION');
  const [J, G] = [prim.getAttribute('JOINTS_0'), prim.getAttribute('WEIGHTS_0')];
  const lo = pos.getMin([]);
  const cell = Math.max(...pos.getMax([]).map((v, i) => v - lo[i])) / 60;
  const grid = new Map();
  const at = (v) => v.map((x, i) => Math.floor((x - lo[i]) / cell));
  for (let i = 0; i < pos.getCount(); i++) {
    const k = at(pos.getElement(i, [])).join();
    grid.has(k) ? grid.get(k).push(i) : grid.set(k, [i]);
  }
  const n = lp.getAttribute('POSITION').getCount();
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Jn = new Uint16Array(n * 4), Wt = new Float32Array(n * 4);
  let far = 0;
  for (let i = 0; i < n; i++) {
    const p = lp.getAttribute('POSITION').getElement(i, []);
    const q = lp.getAttribute('NORMAL').getElement(i, []);
    const v = [0, 1, 2].map((r) => W[r] * p[0] + W[4 + r] * p[1] + W[8 + r] * p[2] + W[12 + r]);
    P.set(v, i * 3);
    N.set([0, 1, 2].map((r) => W[r] * q[0] + W[4 + r] * q[1] + W[8 + r] * q[2]), i * 3);
    const c = at(v);
    let best = -1, bd = Infinity;
    for (let r = 1; best < 0 && r < 6; r++)
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++)
        for (const j of grid.get([c[0] + x, c[1] + y, c[2] + z].join()) ?? []) {
          const o = pos.getElement(j, []);
          const d = Math.hypot(o[0] - v[0], o[1] - v[1], o[2] - v[2]);
          if (d < bd) [bd, best] = [d, j];
        }
    far = Math.max(far, bd / cell / 60);
    Jn.set(J.getElement(best, []), i * 4);
    Wt.set(G.getElement(best, []), i * 4);
  }
  const buf = doc.getRoot().listBuffers()[0];
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  for (const s of prim.listSemantics()) prim.setAttribute(s, null);
  prim.setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('JOINTS_0', acc('VEC4', Jn)).setAttribute('WEIGHTS_0', acc('VEC4', Wt));
  prim.setAttribute('TEXCOORD_0', acc('VEC2', lp.getAttribute('TEXCOORD_0').getArray().slice())).setIndices(acc('SCALAR', lp.getIndices().getArray().slice()));
  const t = lp.getMaterial().getBaseColorTexture();
  prim.setMaterial(doc.createMaterial('coat').setMetallicFactor(0).setRoughnessFactor(0.85).setBaseColorTexture(doc.createTexture('basecolor').setImage(t.getImage()).setMimeType(t.getMimeType())));
  await doc.transform(prune(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(b, doc);
  console.log(b.split('/').pop(), lp.getIndices().getCount() / 3, 'triangles, furthest weight', far.toFixed(4));
}
