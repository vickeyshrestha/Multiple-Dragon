/**
 * Bakes the five downloaded aircraft into one small file for both jet stages (Stage 1-2 and 3-2):
 * public/assets/models/enemy_squad.glb. Per aircraft: cockpit clutter, landing gear and specks removed, spinning parts
 * (rotors, propellers) cut out as meshes of their own, simplified, every texture packed in one atlas (plain materials
 * become swatches along its foot), soft shading baked into the vertices, nose = +Z, up = +Y, body length = 1.
 * Stage 1-2's Air Force One (air_force_one.glb 2048 px, _lite 1024 px) goes through the same mill.
 *   node make_enemy_squad.mjs squad <drone.glb> <mirage.glb> <mig.glb> <skyraider.glb> <apache.glb> <out.glb>
 *   node make_enemy_squad.mjs af1 <airforce.glb> <texture px> <out.glb>
 */
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { convertPrimitiveToTriangles, meshopt, prune, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [job, ...args] = process.argv.slice(2);
const dst = args.at(-1);
const [drone, mirage, mig, skyraider, apache] = args;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder });

/** `main` = materials that keep their texture; `nose` = the axis the file's nose points along; `part` = which piece a
 *  triangle belongs to (null = thrown away), from its three corners and the loose piece it is on */
const SQUAD = [
  {
    name: 'drone', src: drone, px: 512, main: [0, 1], nose: '+z', tris: { body: 1500, prop0: 90, prop1: 90, prop2: 90, prop3: 90 }, small: 0.03,
    part: (v, c, node) => {
      const m = /poly0([2-5])/.exec(node);
      return m ? `prop${m[1] - 2}` : 'body';
    },
  },
  {
    name: 'mirage', src: mirage, px: 1024, main: [5], nose: '-x', tris: { body: 2600 }, small: 0.035,
    swatch: { 12: [46, 66, 84], 27: [46, 66, 84], 25: [46, 66, 84], 10: [120, 122, 128], 35: [52, 50, 50] },
    part: (v, c) => (c.hi[1] < -0.1 && c.lo[1] < -0.2 && c.hi[0] - c.lo[0] < 0.35 && Math.abs(c.lo[2]) < 0.6 ? null : c.hi[0] - c.lo[0] < 0.1 && c.lo[0] < -0.35 && c.hi[0] < -0.3 ? null : 'body'),
  },
  { name: 'mig', src: mig, px: 1024, main: [0], nose: '-z', tris: { body: 2400 }, small: 0.03, swatch: { 2: [70, 74, 66], 1: [40, 40, 44] }, part: () => 'body' },
  {
    name: 'skyraider', src: skyraider, px: 1024, main: [1], nose: '-z', pivot: { prop: [0, 0.375, -0.77] }, tris: { body: 2900, prop: 160 }, small: 0.03, swatch: { 0: [120, 142, 156] },
    part: (v, c) => (v.every((p) => p[2] < -0.735) ? 'prop' : c.hi[1] < 0.125 && c.lo[1] < 0.03 ? null : 'body'),
  },
  {
    name: 'apache', src: apache, px: 1024, main: [0, 1, 2], nose: '+z', tris: { body: 5000, tail: 300 }, small: 0.03, bright: 1.7,
    part: (v) => (v.every((p) => p[2] > -13 && (p[1] > 7.05 || (p[1] > 5.6 && Math.hypot(p[0], p[2] + 0.68) > 5.8))) ? null /* (the thin blades don't survive simplifying: the game builds its own) */ : v.every((p) => p[0] > 0.45 && p[1] > 4.5 && p[2] < -17.5 && Math.hypot(p[1] - 7.2, p[2] + 19.8) < 2.6) ? 'tail' : 'body'),
  },
];
const AF1 = [
  {
    name: 'af1', src: args[0], px: Number(args[1]), main: [0, 1, 10, 11, 20, 22, 15, 13, 18], nose: '+z', tris: { body: 15000 }, small: 0.012,
    cells: { 0: [0, 0, 0.5, 0.5], 1: [0.5, 0, 0.5, 0.5], 10: [0, 0.5, 0.25, 0.46], 11: [0.25, 0.5, 0.25, 0.46], 20: [0.5, 0.5, 0.16, 0.46], 22: [0.66, 0.5, 0.16, 0.46], 15: [0.82, 0.5, 0.18, 0.2], 13: [0.82, 0.7, 0.18, 0.13], 18: [0.82, 0.83, 0.18, 0.13] },
    same: { 16: 15, 17: 15, 14: 13, 19: 18 },
    part: (v, c) => (c.lo[1] < -0.62 && c.hi[1] < -0.25 && c.hi[0] - c.lo[0] < 2.8 && c.hi[2] - c.lo[2] < 1 && Math.abs((c.lo[0] + c.hi[0]) / 2) < 1.5 ? null : 'body'),
  },
];
const PLAN = job === 'af1' ? AF1 : SQUAD;

const out = new Document();
out.createExtension(EXTTextureWebP).setRequired(true);
const buf = out.createBuffer();
const scene = out.createScene();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** new normals after the simplifying: smooth, except across edges sharper than `deg` */
function smooth(prim, deg) {
  const P = prim.getAttribute('POSITION');
  const U = prim.getAttribute('TEXCOORD_0');
  const I = prim.getIndices();
  const limit = Math.cos((deg * Math.PI) / 180);
  const at = new Map();
  const faces = [];
  for (let i = 0; i < I.getCount(); i += 3) {
    const id = [0, 1, 2].map((k) => I.getScalar(i + k));
    const v = id.map((j) => P.getElement(j, []));
    const n = cross(sub(v[1], v[0]), sub(v[2], v[0]));
    const area = Math.hypot(...n);
    if (area < 1e-12) continue;
    const f = { id, v, n, u: n.map((x) => x / area), key: v.map((p) => p.map((x) => x.toFixed(5)).join()) };
    faces.push(f);
    for (const k of f.key) (at.get(k) ?? at.set(k, []).get(k)).push(f);
  }
  const pos = [];
  const nor = [];
  const uv = [];
  for (const f of faces)
    for (let k = 0; k < 3; k++) {
      const s = [0, 0, 0];
      for (const g of at.get(f.key[k])) if (dot(g.u, f.u) > limit) for (let a = 0; a < 3; a++) s[a] += g.n[a];
      const l = Math.hypot(...s) || 1;
      pos.push(...f.v[k]);
      nor.push(...s.map((x) => x / l));
      uv.push(...U.getElement(f.id[k], []));
    }
  const acc = (type, a) => out.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
  prim.setIndices(null).setAttribute('POSITION', acc('VEC3', pos)).setAttribute('NORMAL', acc('VEC3', nor)).setAttribute('TEXCOORD_0', acc('VEC2', uv));
  weldPrimitive(prim);
}

for (const plan of PLAN) {
  const root = (await io.read(plan.src)).getRoot();
  const mats = root.listMaterials();
  // ---- triangles in world space, and which loose piece each is on
  const ids = new Map();
  const par = [];
  const find = (a) => {
    while (par[a] !== a) a = par[a] = par[par[a]];
    return a;
  };
  const tris = [];
  for (const n of root.listNodes()) {
    if (!n.getMesh()) continue;
    const M = n.getWorldMatrix();
    for (const p of n.getMesh().listPrimitives()) {
      if (p.getMode() !== 4) convertPrimitiveToTriangles(p); // (some come as strips)
      const P = p.getAttribute('POSITION');
      const N = p.getAttribute('NORMAL');
      const U = p.getAttribute('TEXCOORD_0');
      const I = p.getIndices();
      const own = mats.indexOf(p.getMaterial());
      const mat = plan.same?.[own] ?? own;
      const cnt = I ? I.getCount() : P.getCount();
      const flip = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]) < 0;
      for (let i = 0; i < cnt; i += 3) {
        const t = { v: [], n: [], uv: [], id: [], mat, node: n.getName() };
        for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
          const j = I ? I.getScalar(i + k) : i + k;
          const q = P.getElement(j, []);
          const w = [0, 1, 2].map((a) => M[a] * q[0] + M[4 + a] * q[1] + M[8 + a] * q[2] + M[12 + a]);
          const m = N ? N.getElement(j, []) : [0, 1, 0];
          const nn = [0, 1, 2].map((a) => M[a] * m[0] + M[4 + a] * m[1] + M[8 + a] * m[2]);
          const l = Math.hypot(...nn) || 1;
          const key = w.map((x) => x.toFixed(5)).join();
          if (!ids.has(key)) {
            ids.set(key, par.length);
            par.push(par.length);
          }
          t.v.push(w);
          t.n.push(nn.map((x) => x / l));
          t.uv.push(U ? U.getElement(j, []) : [0, 0]);
          t.id.push(ids.get(key));
        }
        par[find(t.id[0])] = find(t.id[1]);
        par[find(t.id[1])] = find(t.id[2]);
        t.raw = t.v;
        tris.push(t);
      }
    }
  }
  const comps = new Map();
  for (const t of tris) {
    const g = find(t.id[0]);
    const c = comps.get(g) ?? comps.set(g, { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }).get(g);
    for (const p of t.v) for (let k = 0; k < 3; k++) {
      c.lo[k] = Math.min(c.lo[k], p[k]);
      c.hi[k] = Math.max(c.hi[k], p[k]);
    }
    t.c = c;
  }
  // ---- turn the nose to +Z, measure the body
  const turn = { '+z': (p) => p, '-z': (p) => [-p[0], p[1], -p[2]], '-x': (p) => [p[2], p[1], -p[0]] }[plan.nose];
  const axis = plan.nose[1] === 'x' ? 0 : 2;
  const edge = [...comps.values()].reduce((q, c) => [Math.min(q[0], c.lo[axis]), Math.max(q[1], c.hi[axis])], [1e9, -1e9]);
  const spanOf = edge[1] - edge[0];
  const parts = new Map();
  for (const t of tris) {
    const size = Math.max(...sub(t.c.hi, t.c.lo));
    const name = plan.part(t.v, t.c, t.node);
    if (!name || (name === 'body' && size < plan.small * spanOf)) continue;
    t.v = t.v.map(turn);
    t.n = t.n.map(turn);
    (parts.get(name) ?? parts.set(name, []).get(name)).push(t);
  }
  const bounds = (list) => {
    const lo = [1e9, 1e9, 1e9];
    const hi = [-1e9, -1e9, -1e9];
    for (const t of list) for (const p of t.v) for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], p[k]);
      hi[k] = Math.max(hi[k], p[k]);
    }
    return { lo, hi, c: lo.map((v, k) => (v + hi[k]) / 2) };
  };
  const B = bounds(parts.get('body'));
  const scale = 1 / (B.hi[2] - B.lo[2]);
  // ---- the atlas
  const S = plan.px;
  const foot = 32;
  const cols = plan.main.length > 1 ? 2 : 1;
  const rows = Math.ceil(plan.main.length / cols);
  const cw = S / cols;
  const ch = (S - foot) / rows;
  const cell = (i) => {
    if (plan.cells) return plan.cells[i].map((v) => v * S);
    const k = plan.main.indexOf(i);
    return [(k % cols) * cw, Math.floor(k / cols) * ch, cw, ch];
  };
  const layers = [];
  const colourOf = async (i) => {
    if (plan.swatch?.[i]) return plan.swatch[i];
    const m = mats[i];
    const f = m.getBaseColorFactor();
    const img = m.getBaseColorTexture()?.getImage();
    if (!img) return f.slice(0, 3).map((v) => v * 255);
    const px = await sharp(img).resize(1, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer();
    return [...px];
  };
  for (const i of plan.main) {
    const [x, y, w, h] = cell(i).map(Math.floor);
    let im = sharp(mats[i].getBaseColorTexture().getImage()).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha();
    if (plan.bright) im = im.linear(plan.bright, 6);
    layers.push({ input: await im.sharpen({ sigma: 0.7 }).png().toBuffer(), left: x, top: y });
  }
  const sw = Math.max(16, S / 64);
  for (let i = 0; i < mats.length; i++) {
    const [r, g, b] = (await colourOf(i)).map((v) => Math.min(255, Math.round(v * (plan.bright ?? 1))));
    layers.push({ input: await sharp({ create: { width: sw, height: foot, channels: 3, background: { r, g, b } } }).png().toBuffer(), left: (i * sw) % S, top: S - foot });
  }
  const atlas = await sharp({ create: { width: S, height: S, channels: 3, background: '#555' } }).composite(layers).webp({ quality: 84 }).toBuffer();
  const tex = out.createTexture(plan.name).setImage(atlas).setMimeType('image/webp');
  const mat = out.createMaterial(plan.name).setBaseColorTexture(tex).setMetallicFactor(0).setRoughnessFactor(0.6);
  const place = (t) => {
    if (!plan.main.includes(t.mat)) return t.uv.map(() => [((t.mat * sw) % S) / S + sw / S / 2, 1 - foot / S / 2]);
    const c = [0, 1].map((a) => Math.floor((t.uv[0][a] + t.uv[1][a] + t.uv[2][a]) / 3));
    const e = 1.5 / S;
    const [x, y, w, h] = cell(t.mat).map(Math.floor);
    return t.uv.map((q) => [(x + Math.min(1 - e, Math.max(e, q[0] - c[0])) * w) / S, (y + Math.min(1 - e, Math.max(e, q[1] - c[1])) * h) / S]);
  };
  // ---- meshes
  const done = [];
  for (const [name, list] of parts) {
    const pivot = name === 'body' ? B.c : plan.pivot?.[name] ? turn(plan.pivot[name]) : bounds(list).c;
    const pos = [];
    const uvs = [];
    for (const t of list) {
      const uv = place(t);
      for (let k = 0; k < 3; k++) {
        pos.push(...sub(t.v[k], pivot).map((v) => v * scale));
        uvs.push(...uv[k]);
      }
    }
    const acc = (type, a) => out.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
    const prim = out.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', pos)).setAttribute('TEXCOORD_0', acc('VEC2', uvs));
    weldPrimitive(prim);
    const before = prim.getIndices().getCount() / 3;
    const want = plan.tris[name] ?? 500;
    for (let pass = 0; pass < 7 && prim.getIndices().getCount() / 3 > want * 1.05; pass++)
      simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: (want * 3) / prim.getIndices().getCount(), error: 0.004 * 2.2 ** pass, lockBorder: false });
    smooth(prim, plan.crease ?? 42);
    const offset = sub(pivot, B.c).map((v) => v * scale);
    done.push({ name, prim, offset });
    console.log(plan.name, name, before, '->', prim.getIndices().getCount() / 3, 'pivot', offset.map((v) => v.toFixed(3)).join());
    const node = out.createNode(`${plan.name}|${name}`).setTranslation(offset).setMesh(out.createMesh(name).addPrimitive(prim));
    scene.addChild(node);
  }
  // ---- soft shading: how much sky every corner sees past the aircraft itself
  const body = done.find((d) => d.name === 'body');
  const solid = [];
  {
    const P = body.prim.getAttribute('POSITION');
    const I = body.prim.getIndices();
    for (let i = 0; i < I.getCount(); i += 3) {
      const a = P.getElement(I.getScalar(i), []);
      solid.push(...a, ...sub(P.getElement(I.getScalar(i + 1), []), a), ...sub(P.getElement(I.getScalar(i + 2), []), a));
    }
  }
  const T = new Float64Array(solid);
  const blocked = (ox, oy, oz, x, y, z) => {
    for (let i = 0; i < T.length; i += 9) {
      const hx = y * T[i + 8] - z * T[i + 7];
      const hy = z * T[i + 6] - x * T[i + 8];
      const hz = x * T[i + 7] - y * T[i + 6];
      const det = T[i + 3] * hx + T[i + 4] * hy + T[i + 5] * hz;
      if (det < 1e-10 && det > -1e-10) continue;
      const sx = ox - T[i];
      const sy = oy - T[i + 1];
      const sz = oz - T[i + 2];
      const u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * T[i + 5] - sz * T[i + 4];
      const qy = sz * T[i + 3] - sx * T[i + 5];
      const qz = sx * T[i + 4] - sy * T[i + 3];
      const v = (x * qx + y * qy + z * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const far = (T[i + 6] * qx + T[i + 7] * qy + T[i + 8] * qz) / det;
      if (far > 1e-4 && far < 0.35) return true;
    }
    return false;
  };
  const RAYS = 32;
  const rays = [];
  for (let i = 0; i < RAYS; i++) {
    const y = 1 - (2 * (i + 0.5)) / RAYS;
    const r = Math.sqrt(1 - y * y);
    rays.push([Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r]);
  }
  for (const d of done) {
    const P = d.prim.getAttribute('POSITION');
    const N = d.prim.getAttribute('NORMAL');
    const col = new Uint8Array(P.getCount() * 4).fill(255);
    const seen = new Map();
    for (const i of d === body ? new Set(d.prim.getIndices().getArray()) : []) {
      const n = N.getElement(i, []);
      const p = P.getElement(i, []);
      const key = [...p.map((v) => v.toFixed(3)), ...n.map((v) => v.toFixed(1))].join();
      let l = seen.get(key);
      if (l === undefined) {
        let open = 0;
        let all = 0;
        for (const r of rays) {
          const w = dot(r, n);
          if (w < 0.1) continue;
          all += w;
          if (!blocked(p[0] + n[0] * 0.006, p[1] + n[1] * 0.006, p[2] + n[2] * 0.006, r[0], r[1], r[2])) open += w;
        }
        l = Math.round(255 * (all ? 0.38 + 0.62 * (open / all) : 1));
        seen.set(key, l);
      }
      col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = l;
    }
    d.prim.setAttribute('COLOR_0', out.createAccessor().setType('VEC4').setArray(col).setNormalized(true).setBuffer(buf));
  }
}
await out.transform(prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(dst, out);
