// The painted houses of stages 1-1 and 2-1 (public/textures/newari_houses.webp and lakeside_houses.webp, drawn by
// src/newariHouses.ts).
// Sources = two green-screen sheets with the same 3 x 3 buildings: the fronts, and their side walls.
// node make_newari_houses.mjs <kathmandu|pokhara> <fronts.jpeg> <walls.jpeg> <out.webp>      (run where sharp is installed)
// Each building gets one 480 x 392 cell, twice its size in the game: the front, and to its right the side in four strips.
import sharp from 'sharp';
const [town, fronts, walls, out] = process.argv.slice(2);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const K = 2048 / 1932; // the places below were measured on a 1932 px wide view of the sheets
/** green out: a soft edge by how much green stands out, then the green cast off what is left. The herbs are far less green. */
async function cut(file) {
  const { data: d, info: { width: w, height: h } } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const a = new Float32Array(w * h), o = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { const e = d[i * 3 + 1] - Math.max(d[i * 3], d[i * 3 + 2]); a[i] = clamp((150 - e) / 90, 0, 1); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let edge = false, m = a[i];
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const q = a[clamp(y + v, 0, h - 1) * w + clamp(x + u, 0, w - 1)]; if (q < 0.5) edge = true; if (Math.abs(u) + Math.abs(v) < 2) m = Math.min(m, q); }
    const [r, g, b] = [d[i * 3], d[i * 3 + 1], d[i * 3 + 2]];
    o[i * 4] = r; o[i * 4 + 1] = edge ? Math.min(g, (r + b) / 2) : g; o[i * 4 + 2] = b; o[i * 4 + 3] = Math.round(255 * (edge ? (m + a[i]) / 2 : a[i]));
  }
  return { d: o, w, h };
}
const [F, W] = await Promise.all([cut(fronts), cut(walls)]);
const COL = [338, 967, 1595], ROW = [72, 703, 1332]; // middle and ridge of the fronts
const LAKE = town === 'pokhara';
// the side walls: middle and half width of roof, eaves beam, wall and stone base
const SIDE = LAKE
  ? { roof: [[312, 957, 1600], 143], beam: [[312, 957, 1600], 134], wall: [[322, 966, 1610], 101], base: [[325, 969, 1612], 100] }
  : { roof: [[328, 966, 1605], 194], beam: [[328, 966, 1605], 190], wall: [[328, 966, 1605], 133], base: [[328, 966, 1605], 183] };
// lit windows upstairs [x0, x1, y0, y1], and the lit room behind the counter
const WIN = LAKE ? [
  [[250, 298, 195, 265], [312, 362, 195, 265], [377, 424, 195, 265], [152, 193, 235, 285], [480, 528, 235, 285]],
  [[940, 992, 206, 308]],
  [[1568, 1620, 206, 308], [1693, 1741, 205, 258]],
  [[183, 232, 833, 890], [312, 362, 835, 945], [443, 494, 833, 890]],
  [[940, 992, 835, 940]],
  [[1568, 1620, 835, 940]],
  [[312, 363, 1460, 1565]],
  [[813, 862, 1462, 1520], [940, 992, 1460, 1565], [1063, 1114, 1462, 1520]],
  [[1565, 1620, 1475, 1580]],
] : [
  [[250, 298, 195, 265], [312, 362, 195, 265], [377, 424, 195, 265], [152, 193, 235, 285], [480, 528, 235, 285]],
  [[797, 853, 208, 290], [935, 995, 208, 290], [1077, 1135, 208, 290]],
  [[1450, 1497, 200, 268], [1511, 1560, 200, 268], [1575, 1621, 200, 268], [1637, 1685, 200, 268], [1699, 1745, 200, 268]],
  [[167, 217, 835, 900], [241, 291, 835, 900], [312, 362, 835, 900], [383, 433, 835, 900], [454, 504, 835, 900]],
  [[812, 867, 845, 912], [1063, 1120, 845, 912]],
  [[1495, 1545, 830, 895], [1570, 1620, 830, 895], [1645, 1695, 830, 895]],
  [[152, 203, 1470, 1530], [260, 310, 1470, 1530], [367, 418, 1470, 1530], [475, 527, 1470, 1530]],
  [[858, 907, 1475, 1560], [940, 992, 1475, 1560], [1025, 1075, 1475, 1560], [790, 843, 1710, 1762], [1090, 1140, 1710, 1762]],
  [[1462, 1512, 1490, 1550], [1678, 1728, 1490, 1550]],
];
const ROOM = [[138, 540, 432, 612], [768, 1165, 432, 606], [1396, 1797, 432, 592], [345, 532, 1065, 1165], [768, 1165, 1058, 1238], [1396, 1797, 1060, 1240], [138, 540, 1672, 1852], ...(LAKE ? [[768, 1165, 1675, 1822], [1396, 1797, 1680, 1822]] : [])];
const soft = (x, y, [x0, x1, y0, y1], f) => clamp(Math.min(x - x0, x1 - x, y - y0, y1 - y) / f, 0, 1);
for (let n = 0; n < 9; n++) {
  const boxes = [...WIN[n].map((b) => [b, 0]), ...(ROOM[n] ? [[ROOM[n], 1]] : [])];
  for (const [b, room] of boxes) for (let py = Math.floor(b[2] * K); py < b[3] * K; py++) for (let px = Math.floor(b[0] * K); px < b[1] * K; px++) {
    const i = (py * F.w + px) * 4, s = soft(px / K, py / K, b, room ? 14 : 4), c = [F.d[i], F.d[i + 1], F.d[i + 2]], l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    if (room) { // lamp light from above over everything in the room, strongest on its back wall
      const v = (py / K - b[2]) / (b[3] - b[2]), g = s * (1.15 - v * 0.75);
      const add = [58, 32, 8], mul = [1.75, 1.42, 1.0];
      for (let k = 0; k < 3; k++) F.d[i + k] = clamp(c[k] * (1 + (mul[k] - 1) * g) + add[k] * g, 0, 255);
    } else { // light through the lattice: the dark gaps glow, the wood stays
      const v = (py / K - b[2]) / (b[3] - b[2]), g = s * clamp((66 - l) / 34, 0, 1) * (0.72 + 0.28 * v);
      const lamp = [255, 184, 84];
      for (let k = 0; k < 3; k++) F.d[i + k] = c[k] + (lamp[k] - c[k]) * g;
    }
  }
}
const CW = 480, CH = 392, comp = [];
/** a piece of a sheet (measured places) at w x h, x0 may be right of x1 */
const piece = async (S, x0, x1, y0, y1, w, h, shade = 1) => {
  const p = sharp(S.d, { raw: { width: S.w, height: S.h, channels: 4 } }).extract({ left: Math.round(x0 * K), top: Math.round(y0 * K), width: Math.round((x1 - x0) * K), height: Math.round((y1 - y0) * K) }).resize(w, h, { fit: 'fill', kernel: 'lanczos3' });
  return (shade === 1 ? p : p.linear([shade * 0.96, shade * 0.94, shade * 1.04, 1], [0, 0, 0, 0])).png().toBuffer();
};
for (let n = 0; n < 9; n++) {
  const cx = COL[n % 3], y = ROW[Math.floor(n / 3)], X = (n % 3) * CW, Y = Math.floor(n / 3) * CH, t = y;
  const put = async (x, py, ...a) => comp.push({ input: await piece(...a), left: X + x, top: Y + py });
  await put(0, 0, F, cx - 280, cx + 280, t - 2, t + 566, 408, 388); // the whole front
  // the side, narrow because it is always seen at a slant: roof tiles, eaves beam, wall, stone base
  const side = ([mid, half]) => [mid[n % 3] - half, mid[n % 3] + half];
  await put(412, 0, W, ...side(SIDE.roof), t - 2, t + 68, 64, 48, 0.86);
  await put(412, 52, W, ...side(SIDE.beam), t + 67, t + 82, 64, 10, 0.62);
  await put(412, 66, W, ...side(SIDE.wall), t + 84, t + (LAKE && n === 8 ? 440 : LAKE && n < 7 ? 536 : LAKE ? 490 : 503), 64, 286, 0.74); // without the jars by the last wall
  await put(412, 356, W, ...side(SIDE.base), t + (LAKE && n < 7 ? 543 : 520), t + (LAKE ? (n < 7 ? 561 : 543) : 556), 64, 24, 0.72);
}
console.log(await sharp({ create: { width: CW * 3, height: CH * 3, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comp).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(out));
