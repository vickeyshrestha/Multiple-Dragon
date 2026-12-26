/**
 * Bakes the downloaded anaconda (snake.glb) into public/assets/models/chitwan_snake.glb: the snake laid out straight,
 * without skeleton or clips. The game bends it along its swim path itself (src/titanoboa3d.ts).
 *   x = distance from the nose along the spine, y = up, z = side; the whole snake is 1 unit long.
 * (The source file's mesh is not bound to its skeleton, so its clips never move the body.)
 * Usage: npm i --no-save @gltf-transform/core @gltf-transform/functions, then
 *   node scratch/straighten_snake.mjs <snake.glb> <out.glb>
 */
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';

const doc = await new NodeIO().read(process.argv[2]);
const root = doc.getRoot();
const prim = root.listMeshes()[0].listPrimitives()[0];
const pos = prim.getAttribute('POSITION');
const nor = prim.getAttribute('NORMAL');
const n = pos.getCount();
const P = Array.from({ length: n }, (_, i) => pos.getElement(i, []));

// the source lies along +Y with a gentle sideways bend: its centre line, from the middle of each slice across it
const SL = 60;
const ys = P.map((p) => p[1]);
const y0 = Math.min(...ys);
const y1 = Math.max(...ys);
const slices = Array.from({ length: SL }, () => ({ lx: 1e9, hx: -1e9, lz: 1e9, hz: -1e9 }));
const w = ((y1 - y0) / SL) * 1.2;
for (let k = 0; k < SL; k++) {
  const yc = y0 + ((k + 0.5) / SL) * (y1 - y0);
  const s = slices[k];
  s.y = yc;
  for (const p of P) {
    if (Math.abs(p[1] - yc) > w) continue;
    s.lx = Math.min(s.lx, p[0]);
    s.hx = Math.max(s.hx, p[0]);
    s.lz = Math.min(s.lz, p[2]);
    s.hz = Math.max(s.hz, p[2]);
  }
}
let line = slices.filter((s) => s.hx > -1e8).map((s) => [(s.lx + s.hx) / 2, s.y, (s.lz + s.hz) / 2]);
for (let it = 0; it < 6; it++) line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : p.map((v, a) => (line[i - 1][a] + 2 * v + line[i + 1][a]) / 4)));
// run the ends on past the nose and the tail tip
const ext = (a, b) => a.map((v, i) => v + (v - b[i]) * 4);
line = [ext(line[0], line[1]), ...line, ext(line[line.length - 1], line[line.length - 2])];
const cum = [0];
for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(...line[i].map((v, a) => v - line[i - 1][a])));

const out = new Float32Array(n * 3);
const outN = new Float32Array(n * 3);
for (let i = 0; i < n; i++) {
  const p = P[i];
  let best = null;
  for (let k = 0; k < line.length - 1; k++) {
    const a = line[k];
    const d = line[k + 1].map((v, ax) => v - a[ax]);
    const L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L2));
    const c = a.map((v, ax) => v + d[ax] * u);
    const q = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
    if (!best || q < best.q) best = { q, c, s: cum[k] + Math.sqrt(L2) * u, t: d.map((v) => v / Math.sqrt(L2)) };
  }
  const { c, t } = best;
  const h = Math.hypot(t[0], t[1]);
  const side = [t[1] / h, -t[0] / h, 0];
  const up = [side[1] * t[2] - side[2] * t[1], side[2] * t[0] - side[0] * t[2], side[0] * t[1] - side[1] * t[0]];
  const o = p.map((v, a) => v - c[a]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  out.set([best.s, dot(o, up), dot(o, side)], i * 3);
  const N = nor.getElement(i, []);
  outN.set([dot(N, t), dot(N, up), dot(N, side)], i * 3);
}
let lo = Infinity;
let hi = -Infinity;
for (let i = 0; i < n; i++) (lo = Math.min(lo, out[i * 3])), (hi = Math.max(hi, out[i * 3]));
const len = hi - lo;
for (let i = 0; i < n; i++) {
  out[i * 3] = (out[i * 3] - lo) / len;
  out[i * 3 + 1] /= len;
  out[i * 3 + 2] /= len;
}
const r = Array(10).fill(0);
for (let i = 0; i < n; i++) r[Math.min(9, Math.floor(out[i * 3] * 10))] = Math.max(r[Math.min(9, Math.floor(out[i * 3] * 10))], Math.hypot(out[i * 3 + 1], out[i * 3 + 2]));
console.log('radius along the body (x length):', r.map((v) => v.toFixed(4)).join(' '));

pos.setArray(out);
nor.setArray(outN);
for (const a of ['TANGENT', 'JOINTS_0', 'WEIGHTS_0']) prim.setAttribute(a, null);
for (const a of root.listAnimations()) {
  for (const s of a.listSamplers()) s.dispose();
  a.dispose();
}
root.listSkins().forEach((s) => s.dispose());
const mesh = root.listMeshes()[0];
root.listScenes().forEach((s) => s.dispose());
root.listNodes().forEach((x) => x.dispose());
root.setDefaultScene(doc.createScene('snake').addChild(doc.createNode('snake').setMesh(mesh)));
await doc.transform(prune());
await new NodeIO().write(process.argv[3], doc);
