// The painted Himalaya / Mustang houses of stage 5 (public/textures/himalaya_houses_<n>.webp + src/himalayaHousesData.ts,
// built into the 3D world by src/himalayaHouses.ts).
// Sources = three pairs of 2048 x 2048 green-screen sheets with the same 2 x 2 houses: fronts and right side walls
// (art/himalaya_houses/set<N>_fronts.jpeg, set<N>_sides.jpeg).
//   node make_himalaya_houses.mjs <art/himalaya_houses> <public/textures> <src/himalayaHousesData.ts>   (where sharp is installed)
//
// All numbers below are sheet px, measured by hand. Every house is taken apart into the pieces that lie on planes of
// their own: front, roof slope (gables, straightened so the ridge is as long as the eaves), side wall, roof edge above
// the side wall, plinth or snow drift at its foot. The doors must fit the heroes (149 px at the back of the street) and
// the roofs the screen, so the rows below `split` are stretched and the ones above squeezed a little (low / up).
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
const [art, outDir, tsOut] = process.argv.slice(2);
const STORE = 0.75, SIDE_X = 0.5, PAD = 4, SOFFIT = 0.5;

// rows: top (highest painted), snow (upper edge of the roof slab), slab (its lower edge) or ridge / eave / under for gables;
//       floor + plinth = the step around the foot (drift: heaped snow in front only), base = ground line, bottom = last painted row, ice = end of icicles
// x pairs: tip = roof, ridgeX = its ridge, wall = [left, right] at the roof and at the ground
// side: x of the near (front) and far end of roof, wall and plinth; lower = lower edge of a gable's roof; rows = [side row, front row]
const HOUSES = [
  { id: 'lo_manthang', set: 1, k: 0, kind: 'flat', top: 221, snow: 221, slab: 346, ice: 412, floor: 888, base: 888, bottom: 890, split: 640, s: 0.6, low: 1.27, up: 0.85, tip: [97, 924], wall: [[155, 868], [148, 880]],
    side: { tip: [225, 798], wall: [[281, 743], [271, 755]] } },
  { id: 'striped', set: 1, k: 1, kind: 'flat', top: 215, snow: 215, slab: 342, ice: 342, floor: 818, base: 890, bottom: 890, split: 640, s: 0.6, low: 1.33, up: 0.8, tip: [1128, 1943], wall: [[1179, 1895], [1174, 1897]], plinth: [1131, 1941],
    side: { tip: [1253, 1817], wall: [[1304, 1769], [1300, 1774]], plinth: [1257, 1816] } },
  { id: 'shepherd', set: 1, k: 2, kind: 'flat', top: 1471, snow: 1471, slab: 1553, ice: 1614, floor: 1843, base: 1911, bottom: 1911, split: 1640, s: 0.6, low: 1.14, up: 1, tip: [92, 931], wall: [[156, 869], [153, 872]], plinth: [102, 923],
    side: { tip: [207, 815], wall: [[271, 754], [269, 755]], plinth: [217, 806] } },
  { id: 'merchant', set: 1, k: 3, kind: 'flat', top: 1163, snow: 1246, slab: 1300, ice: 1300, floor: 1844, base: 1911, bottom: 1911, split: 1640, s: 0.6, low: 1.33, up: 0.78, tip: [1128, 1943], wall: [[1174, 1896], [1175, 1899]], plinth: [1131, 1941],
    side: { tip: [1226, 1845], wall: [[1272, 1800], [1273, 1802]], plinth: [1228, 1845] } },
  { id: 'sherpa', set: 2, k: 0, kind: 'gable', top: 199, ridge: 199, eave: 366, under: 374, ice: 442, floor: 856, base: 901, bottom: 902, split: 640, s: 0.6, low: 1.36, up: 0.78, tip: [88, 937], ridgeX: [170, 859], wall: [[151, 874], [151, 874]], plinth: [107, 918],
    side: { tip: [160, 864], wall: [[231, 793], [231, 793]], plinth: [187, 837], apex: 512, lower: [222, 372], rows: [[173, 199], [372, 372], [901, 901]] } },
  { id: 'lodge', set: 2, k: 1, kind: 'gable', top: 199, ridge: 199, eave: 366, under: 376, ice: 442, floor: 857, base: 901, bottom: 902, split: 640, s: 0.6, low: 1.36, up: 0.78, tip: [1116, 1955], ridgeX: [1202, 1874], wall: [[1174, 1897], [1174, 1897]], plinth: [1131, 1941],
    side: { tip: [1190, 1883], wall: [[1255, 1817], [1255, 1817]], plinth: [1211, 1861], apex: 1536, lower: [220, 370], rows: [[173, 199], [370, 370], [901, 901]] } },
  { id: 'manang', set: 2, k: 2, kind: 'flat', top: 1201, snow: 1265, slab: 1339, ice: 1339, floor: 1858, base: 1911, bottom: 1912, split: 1645, s: 0.6, low: 1.36, up: 0.79, tip: [98, 926], wall: [[149, 874], [149, 874]], plinth: [107, 917],
    // (the firewood on the roof stands at the right front corner only: the left view shows the bare far half there)
    side: { tip: [178, 846], wall: [[230, 793], [230, 793]], plinth: [187, 837], bare: [470, 1302, 512] } },
  { id: 'abandoned', set: 2, k: 3, kind: 'gable', top: 1373, ridge: 1373, eave: 1521, under: 1540, ice: 1604, floor: 1858, base: 1911, bottom: 1912, split: 1635, s: 0.6, low: 1.1, up: 1, tip: [1120, 1953], ridgeX: [1190, 1880], wall: [[1174, 1897], [1174, 1897]], plinth: [1131, 1941],
    side: { tip: [1202, 1870], wall: [[1254, 1817], [1254, 1817]], plinth: [1211, 1861], apex: 1536, lower: [1386, 1553], rows: [[1363, 1373], [1541, 1524], [1700, 1700], [1911, 1911]] } },
  { id: 'monastery', set: 3, k: 0, kind: 'flat', top: 74, orn: 231, ornUp: 0.55, snow: 231, slab: 292, ice: 326, floor: 926, base: 928, bottom: 956, split: 700, s: 0.58, low: 1.36, up: 0.74, tip: [93, 931], wall: [[130, 896], [112, 914]], plinth: [56, 972], drift: true,
    side: { tip: [177, 847], wall: [[214, 811], [195, 830]] } },
  { id: 'prayer_wheels', set: 3, k: 1, kind: 'gable', top: 403, ridge: 403, eave: 543, under: 556, ice: 632, floor: 924, base: 925, bottom: 955, split: 620, s: 0.6, low: 1.08, up: 1, tip: [1095, 1977], ridgeX: [1160, 1912], wall: [[1149, 1925], [1147, 1927]], plinth: [1080, 1994], drift: true,
    side: { tip: [1203, 1870], wall: [[1261, 1812], [1258, 1815]], apex: 1536, lower: [428, 582], rows: [[388, 403], [562, 543], [700, 700], [925, 925]] } },
  { id: 'tea_house', set: 3, k: 2, kind: 'flat', top: 1323, snow: 1433, slab: 1507, ice: 1507, floor: 1938, base: 1940, bottom: 1973, split: 1590, s: 0.6, low: 0.88, up: 1, tip: [74, 948], wall: [[126, 899], [121, 905]], plinth: [59, 971], drift: true, smoke: [255, 1130, 520, 1324],
    side: { tip: [138, 884], wall: [[190, 834], [186, 839]] } },
  { id: 'yak_stable', set: 3, k: 3, kind: 'flat', top: 1167, snow: 1253, slab: 1326, ice: 1384, floor: 1938, base: 1940, bottom: 1976, split: 1630, s: 0.58, low: 1.05, up: 0.88, tip: [1095, 1976], wall: [[1150, 1924], [1146, 1928]], plinth: [1076, 1994], drift: true,
    side: { tip: [1161, 1910], wall: [[1216, 1862], [1209, 1865]] } },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** green out: a soft edge by how much green stands out, one px off the edge, then the green cast off what is left */
async function cut(file, smoke) {
  const { data: d, info: { width: w, height: h } } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const a = new Float32Array(w * h), o = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) a[i] = clamp((150 - (d[i * 3 + 1] - Math.max(d[i * 3], d[i * 3 + 2]))) / 90, 0, 1);
  if (smoke) for (let y = smoke[1]; y < smoke[3]; y++) for (let x = smoke[0]; x < smoke[2]; x++) a[y * w + x] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let edge = false, m = a[i];
    for (let v = -4; v <= 4; v += 2) for (let u = -4; u <= 4; u += 2) if (a[clamp(y + v, 0, h - 1) * w + clamp(x + u, 0, w - 1)] < 0.5) edge = true;
    for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) m = Math.min(m, a[clamp(y + v, 0, h - 1) * w + clamp(x + u, 0, w - 1)]);
    const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2], al = edge ? (m + a[i]) / 2 : a[i];
    if (Math.max(r, b) < g * 0.62) edge = true;
    o[i * 4] = r * al; o[i * 4 + 1] = (edge ? Math.min(g, (r + b) / 2) : g) * al; o[i * 4 + 2] = b * al; o[i * 4 + 3] = al;
  }
  return { d: o, w, h };
}
/** piecewise linear, going on with the last slope outside */
function lerp(p, v) {
  let i = 0; while (i < p.length - 2 && v > p[i + 1][0]) i++;
  const [a, b] = [p[i], p[i + 1]];
  return a[1] + ((v - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
}
const flip = (p) => p.map(([a, b]) => [b, a]);
/** a picture w x h whose pixel is the mean of a small patch of the sheet; at(x, y) = [sheet x, sheet y, shade] or null */
function render(S, w, h, at) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const o = Buffer.alloc(w * h * 4), N = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const q = at(x + (i + 0.5) / N, y + (j + 0.5) / N); if (!q) continue;
      const X = q[0] - 0.5, Y = q[1] - 0.5, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, sh = q[2] ?? 1;
      for (const [dx, dy, k] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
        const u = x0 + dx, v = y0 + dy; if (u < 0 || v < 0 || u >= S.w || v >= S.h) continue;
        const n = (v * S.w + u) * 4;
        r += S.d[n] * k * sh; g += S.d[n + 1] * k * sh; b += S.d[n + 2] * k * sh; a += S.d[n + 3] * k;
      }
    }
    const n = (y * w + x) * 4; if (a < 0.02) continue;
    o[n] = clamp(r / a, 0, 255); o[n + 1] = clamp(g / a, 0, 255); o[n + 2] = clamp(b / a, 0, 255); o[n + 3] = clamp(Math.round((255 * a) / (N * N)), 0, 255);
  }
  return { w, h, d: o };
}

const F = {}, W = {};
await Promise.all([1, 2, 3].flatMap((n) => [cut(`${art}/set${n}_fronts.jpeg`, HOUSES.find((h) => h.set === n && h.smoke)?.smoke).then((r) => (F[n] = r)), cut(`${art}/set${n}_sides.jpeg`).then((r) => (W[n] = r))]));
const r1 = (v) => Math.round(v * 10) / 10;
const out = [];
for (const H of HOUSES) {
  const S = F[H.set], SS = W[H.set], D = H.side, mid = (H.wall[1][0] + H.wall[1][1]) / 2;
  // height above the ground (= the last painted row), in sheet px of the picture's width
  const up = [[H.split, H.up], ...(H.orn ? [[H.orn, H.ornUp]] : [])];
  const ht = (r) => { let h = 0, at = H.bottom, f = H.low; for (const [q, g] of up) { if (r >= q) break; h += (at - q) * f; at = q; f = g; } return h + (at - r) * f; };
  const rowTable = [H.top - 40, ...(H.orn ? [H.orn] : []), H.split, H.bottom + 40].map((r) => [ht(r), r]).reverse(), row = (h) => lerp(rowTable, h);
  const pics = [], rel = ([a, b]) => [r1(mid - a), r1(b - mid)];
  /** a picture between two heights and two sheet columns */
  const pic = (sheet, x0, x1, hTop, hBot, sx, at) => { const p = render(sheet, (x1 - x0) * STORE * sx, (hTop - hBot) * STORE, (x, y) => at(x0 + x / STORE / sx, row(hTop - y / STORE))); pics.push(p); return p; };
  const e = { id: H.id, s: H.s, kind: H.kind, tip: rel(H.tip), wall: H.wall.map(rel), ...(D.plinth && { plinth: rel(H.plinth) }), depth: r1(D.wall[1][1] - D.wall[1][0]) };
  const X0 = Math.min(H.tip[0], H.plinth?.[0] ?? 9999) - 6, X1 = Math.max(H.tip[1], H.plinth?.[1] ?? 0) + 6, gable = H.kind === 'gable', topF = gable ? H.eave : H.top - 3;
  e.fx = [r1(mid - X0), r1(X1 - mid)];
  e.h = { top: r1(ht(H.top)), roof: r1(ht(gable ? H.eave : H.snow)), under: r1(ht(gable ? H.under : H.slab)), floor: r1(ht(H.floor)), base: r1(ht(H.base)) };
  e.f = [ht(topF), 0]; const P = {};
  P.f = pic(S, X0, X1, ht(topF), 0, 1, (x, r) => [x, r]);
  if (gable) {
    e.h.ridge = r1(ht(H.ridge)); e.r = [ht(H.ridge - 5), ht(H.eave)];
    P.r = pic(S, X0, X1, ht(H.ridge - 5), ht(H.eave), 1, (x, r) => { const t = clamp((r - H.ridge) / (H.eave - H.ridge), 0, 1), l = H.ridgeX[0] + (H.tip[0] - H.ridgeX[0]) * t, q = H.ridgeX[1] + (H.tip[1] - H.ridgeX[1]) * t; return [l + ((x - H.tip[0]) * (q - l)) / (H.tip[1] - H.tip[0]), r]; });
  }
  const back = D.rows ? flip(D.rows) : [[0, 0], [1, 1]], sr = (r) => lerp(back, r);
  const wx = (r, i) => { const t = clamp((r - (gable ? H.eave : H.slab)) / (H.base - (gable ? H.eave : H.slab)), 0, 1); return D.wall[0][i] + (D.wall[1][i] - D.wall[0][i]) * t; };
  const outside = (u, r) => u < wx(r, 0) - 9 || u > wx(r, 1) + 9;
  // lower edge of a gable's roof at sheet x = u (side rows)
  const edge = (u) => { const half = u < D.apex ? D.apex - D.tip[0] : D.tip[1] - D.apex; return D.lower[0] + (Math.abs(u - D.apex) / half) * (D.lower[1] - D.lower[0]); };
  const isRoof = (u, r) => (outside(u, r) ? r < H.ice : gable ? sr(r) < edge(u) : r >= H.snow - 6 && r < H.slab);
  const wall = (bare) => (x, r) => {
    const a = wx(r, 0) + 3, b = wx(r, 1) - 3; let u = a + x * (b - a), v = sr(H.drift && r > H.base - 6 ? 2 * (H.base - 6) - r : r);
    if (H.drift && r > H.base + 6) return null; // (no heaped snow at the side: its stones go down as far as the front's heap)
    // (a gable's wall ends at the underside of its roof)
    if (gable && v < D.lower[0] - 3 + Math.abs(x - 0.5) * 2 * (D.lower[1] - D.lower[0])) return null;
    const shade = isRoof(u, r) && (gable || r > H.snow + 12) ? SOFFIT : 1;
    if (bare && D.bare && u < D.bare[0] && v < D.bare[1]) { u = 2 * D.bare[2] - u; }
    return [u, v, shade];
  };
  const wTop = gable ? H.ridge - 2 : H.top - 3, wW = (D.wall[1][1] - D.wall[1][0]) * STORE * SIDE_X;
  const wallPic = (bare) => { const f = wall(bare), p = render(SS, wW, ht(wTop) * STORE, (x, y) => f(x / wW, row(ht(wTop) - y / STORE))); pics.push(p); return p; };
  e.w = [ht(wTop), 0]; P.w = wallPic(false); if (D.bare) P.wl = wallPic(true);
  // the roof's edge: slab, or the gable's two sloping boards
  const eTop = gable ? H.ridge - 2 : H.snow - 8, eBot = Math.max(H.ice, gable ? H.eave + 20 : H.slab);
  e.e = [ht(eTop), ht(eBot)];
  P.e = pic(SS, D.tip[0], D.tip[1], ht(eTop), ht(eBot), SIDE_X, (x, r) => (isRoof(x, r) ? [D.bare && x < D.bare[0] && r < D.bare[1] ? 2 * D.bare[2] - x : x, sr(r)] : null));
  if (gable) e.lower = [[D.lower[0], D.lower[1]]].map(([a, b]) => [r1(ht(lerp(D.rows, a))), r1(ht(lerp(D.rows, b)))])[0];
  // the step's side starts at its snowy upper edge
  if (D.plinth) {
    e.p = [ht(H.floor - 2), 0];
    P.p = pic(SS, D.plinth[0], D.plinth[1], e.p[0], 0, SIDE_X, (x, r) => [x, sr(r)]);
  }
  for (const k of ['f', 'r', 'w', 'e', 'p']) if (e[k]) e[k] = e[k].map(r1);
  e.uv = {}; out.push({ e, P });
}
const RY = 8; // a white patch in the corner: the plain coloured pieces take their colour from the mesh
for (const n of [0, 1]) {
  const parts = out.slice(n * 6, n * 6 + 6).flatMap(({ e, P }) => Object.entries(P).map(([k, p]) => [p, e, k])).sort((a, b) => b[0].h - a[0].h);
  const AW = 2048; let x = PAD + RY + PAD, y = PAD, sh = 0; const comp = [{ input: Buffer.alloc((RY + PAD) * (RY + PAD) * 4, 255), raw: { width: RY + PAD, height: RY + PAD, channels: 4 }, left: 0, top: 0 }];
  for (const [p, e, k] of parts) {
    if (x + p.w + PAD > AW) { x = PAD; y += sh + PAD; sh = 0; }
    e.uv[k] = [x, y, p.w, p.h]; e.atlas = n; comp.push({ input: p.d, raw: { width: p.w, height: p.h, channels: 4 }, left: x, top: y }); x += p.w + PAD; sh = Math.max(sh, p.h);
  }
  const AH = y + sh + PAD; out.slice(n * 6, n * 6 + 6).forEach(({ e }) => (e.size = [AW, AH]));
  const f = await sharp({ create: { width: AW, height: AH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comp).webp({ quality: 86, effort: 6 }).toFile(`${outDir}/himalaya_houses_${n + 1}.webp`);
  console.log('atlas', n + 1, AW, AH, Math.round(f.size / 1024) + ' KB');
}
writeFileSync(tsOut, `// Generated by scratch/make_himalaya_houses.mjs: do not edit by hand.
type Pair = [number, number];
type Rect = [number, number, number, number];
/** A house in sheet px (x s = game px). x pairs = distance left / right of its middle, heights above the ground.
 *  f / r / w / e / p = upper and lower height of its pictures: front, roof slope, side wall, roof edge above it, foot;
 *  uv = where they are in the atlas (wl = the left side wall, if it differs). wall = at the roof, at the ground. */
export interface HimalayaHouse {
  id: string; s: number; kind: 'flat' | 'gable'; tip: Pair; wall: [Pair, Pair]; plinth?: Pair; depth: number; fx: Pair;
  h: { top: number; roof: number; under: number; floor: number; base: number; ridge?: number };
  f: Pair; r?: Pair; w: Pair; e: Pair; p?: Pair; lower?: Pair; 
  uv: Partial<Record<'f' | 'r' | 'w' | 'wl' | 'e' | 'p', Rect>>; atlas: number; size: Pair;
}
export const HIMALAYA_HOUSES = ${JSON.stringify(out.map((o) => o.e))} as unknown as HimalayaHouse[];
`);
