// The Ciya Cafe tower of stage 3-1 (public/textures/ciya_tower.webp, drawn by src/ciyaTower.ts).
// Sources = two green-screen pictures of the same tower: the front, and its side wall.
// node make_ciya_tower.mjs <front.jpeg> <side.jpeg> <out.webp>      (run where sharp is installed)
// Only what the street view can show is kept, at twice its size in the game. The painted entrance is far smaller than the
// heroes, so it is enlarged alone: it rises through the tea terrace, and the two shop windows move aside for it.
import sharp from 'sharp';
const [front, side, out] = process.argv.slice(2);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const V = 1449, MID = 724, FLOOR = 2503, TOP = 980; // places were measured on a 1449 px wide view of the pictures
const Z = 2 * (340 / 1058); // the walls are 340 game px wide
const PX = 80 / 159 / (340 / 1058), PY = 108 / 221 / (340 / 1058); // doorway 80 x 108 game px
async function cut(file) {
  const { data: d, info: { width: w, height: h } } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const a = new Float32Array(w * h), o = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) a[i] = clamp((150 - d[i * 3 + 1] + Math.max(d[i * 3], d[i * 3 + 2])) / 90, 0, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let edge = false, m = a[i];
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const q = a[clamp(y + v, 0, h - 1) * w + clamp(x + u, 0, w - 1)]; if (q < 0.5) edge = true; if (Math.abs(u) + Math.abs(v) < 2) m = Math.min(m, q); }
    const [r, g, b] = [d[i * 3], d[i * 3 + 1], d[i * 3 + 2]];
    o[i * 4] = r; o[i * 4 + 1] = edge ? Math.min(g, (r + b) / 2) : g; o[i * 4 + 2] = b; o[i * 4 + 3] = Math.round(255 * (edge ? (m + a[i]) / 2 : a[i]));
  }
  return { d: o, w, h, k: w / V };
}
const [F, W] = await Promise.all([cut(front), cut(side)]);
// ---- light: [x0, x1, y0, y1, strength]
const arch = (y0, y1, ...xs) => xs.map(([a, b, s = 1]) => [a, b, y0, y1, s]);
const GLOW = [
  [F, [...arch(1764, 1830, [296, 344], [484, 532, 0.25], [636, 682], [702, 748], [768, 814], [916, 965], [1105, 1153, 0.3]),
    ...arch(1548, 1622, [313, 376, 0.9], [693, 757], [1079, 1140, 0.2]),
    ...arch(1356, 1416, [315, 368], [378, 430], [439, 490], [959, 1010, 0.35], [1021, 1073, 0.35], [1083, 1135, 0.35]),
    ...arch(1160, 1228, [313, 376, 0.3], [693, 757], [1079, 1140]),
    ...arch(934, 1000, [308, 376], [507, 558, 0.2], [692, 758, 0.2], [890, 941], [1073, 1141]),
    ...arch(1966, 2050, [330, 380, 0.7], [1073, 1135, 0.7])]],
  [W, [...arch(1764, 1830, [596, 645], [805, 853, 0.2]), ...arch(1548, 1622, [800, 860]), ...arch(1358, 1420, [596, 645, 0.3], [803, 855]), ...arch(1160, 1228, [592, 652], [800, 860, 0.2]), ...arch(934, 1000, [590, 650, 0.3], [795, 860]), ...arch(2272, 2372, [690, 760, 0.9])]],
];
const each = (S, [x0, x1, y0, y1], soft, f) => { for (let y = Math.floor(y0 * S.k); y < y1 * S.k; y++) for (let x = Math.floor(x0 * S.k); x < x1 * S.k; x++) { const i = (y * S.w + x) * 4; f(i, clamp(Math.min(x / S.k - x0, x1 - x / S.k, y / S.k - y0, y1 - y / S.k) / soft, 0, 1), (y / S.k - y0) / (y1 - y0)); } };
for (const [S, boxes] of GLOW) for (const b of boxes) each(S, b, 4, (i, s, v) => {
  const l = S.d[i] * 0.3 + S.d[i + 1] * 0.59 + S.d[i + 2] * 0.11, g = s * b[4] * clamp((86 - l) / 40, 0, 1) * (0.74 + 0.26 * v);
  [255, 184, 84].forEach((c, k) => (S.d[i + k] += (c - S.d[i + k]) * g));
});
// the two shop windows and, softer, the tea terrace: lamp light over everything
for (const [b, p] of [[[266, 527, 2290, 2420], 1], [[926, 1192, 2290, 2500], 1], [[196, 1254, 1945, 2130], 0.5]]) each(F, b, 14, (i, s, v) => {
  const g = p * s * (1.15 - v * 0.7);
  [[58, 1.75], [32, 1.42], [8, 1]].forEach(([add, mul], k) => (F.d[i + k] = clamp(F.d[i + k] * (1 + (mul - 1) * g) + add * g, 0, 255)));
});
// ---- pieces
const raw = (S) => sharp(S.d, { raw: { width: S.w, height: S.h, channels: 4 } });
const piece = (S, x0, x1, y0, y1, w, h) => raw(S).extract({ left: Math.round(x0 * S.k), top: Math.round(y0 * S.k), width: Math.round((x1 - x0) * S.k), height: Math.round((y1 - y0) * S.k) }).resize(Math.round(w), Math.round(h), { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
const FX = 80, FW = 1290, fw = Math.round(FW * Z), fh = Math.round((FLOOR - TOP) * Z);
const X = (x) => Math.round((x - FX) * Z), Y = (y) => Math.round((y - TOP) * Z);
const put = async (x0, x1, y0, y1, X0, X1, Y0, Y1, flop) => { let input = await piece(F, x0, x1, y0, y1, X(X1) - X(X0), Y(Y1) - Y(Y0)); if (flop) input = await sharp(input).flop().png().toBuffer(); return { input, left: X(X0), top: Y(Y0) }; };
// the entrance, cut out along its outline (measured at 3x from 440, 2040; left half, mirrored)
const half = [[420, 1392], [420, 1345], [443, 1335], [443, 692], [432, 690], [385, 682], [385, 656], [370, 650], [370, 632], [400, 630], [394, 575], [398, 525], [420, 520], [440, 555], [462, 578], [470, 600]];
for (let a = 176; a >= 98; a -= 6) half.push([855 + 394 * Math.cos((a * Math.PI) / 180), 632 - 311 * Math.sin((a * Math.PI) / 180)]);
half.push([800, 320], [803, 302], [822, 300], [834, 250], [853, 220]);
const poly = [...half, ...half.map(([x, y]) => [1710 - x, y]).reverse()].map(([x, y]) => [(x / 3 + 440 - 555) * 3, (y / 3 + 2040 - 2110) * 3]);
const pw = Math.round(338 * PX * Z), ph = Math.round((FLOOR - 2110) * PY * Z);
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="0 0 ${338 * 3} ${(FLOOR - 2110) * 3}" preserveAspectRatio="none"><polygon points="${poly.map((p) => p.map((v) => v.toFixed(1)).join()).join(' ')}"/></svg>`);
const portal = await sharp(await piece(F, 555, 893, 2110, FLOOR, pw, ph)).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
const px = Math.round((MID + 0.5 - FX) * Z - pw / 2), py = fh - ph;
// behind the enlarged doorway the old wall has to go
const dw = Math.round(159 * PX * Z), dh = Math.round(221 * PY * Z);
const hole = { input: { create: { width: dw, height: dh, channels: 4, background: '#fff' } }, left: Math.round((MID + 0.5 - FX) * Z - dw / 2), top: fh - dh, blend: 'dest-out' };
const base = await sharp(await piece(F, FX, FX + FW, TOP, FLOOR, fw, fh)).composite([
  await put(330, 475, 2060, 2157, 470, 615, 2060, 2157), await put(330, 475, 2060, 2157, 834, 979, 2060, 2157, true), // railing where the signboard hung
  await put(240, 566, 2157, FLOOR, 240, 506, 2157, FLOOR), await put(882, 1210, 2157, FLOOR, 942, 1210, 2157, FLOOR), // shop windows
  await put(196, 300, 2160, 2235, 500, 945, 2160, 2235), // plain stones behind the arch
  hole,
]).png().toBuffer();
const whole = await sharp(base).composite([{ input: portal, left: px, top: py }]).png().toBuffer();
// ---- the side: the wall, then what sticks out of it, each 128 px wide because it is always seen at a slant
const SW = 128, SX = fw + 6, strips = [];
const shade = (b) => sharp(b).linear([0.71, 0.7, 0.77, 1], [0, 0, 0, 0]).png().toBuffer();
const add = async (col, x0, x1, y0, y1, at) => strips.push({ input: await shade(await piece(W, x0, x1, y0, y1, SW, Math.round((y1 - y0) * Z))), left: SX + col * (SW + 6), top: at });
await add(0, 476, 973, TOP, 2157, 0);
await add(0, 434, 1016, 2157, FLOOR, Y(2157));
let at = 0; const bands = [];
for (const [x0, x1, y0, y1] of [[375, 1076, 1077, 1133], [418, 1032, 1133, 1303], [362, 1087, 1875, 1937], [407, 1043, 1937, 2157]]) { await add(1, x0, x1, y0, y1, at); bands.push([at, Math.round((y1 - y0) * Z)]); at += Math.round((y1 - y0) * Z) + 6; }
const w = SX + 2 * SW + 6;
const flat = await sharp({ create: { width: w, height: fh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: whole, left: 0, top: 0 }, ...strips]).raw().toBuffer();
for (let i = 0; i < flat.length; i += 4) [22, 34, 84].forEach((c, k) => (flat[i + k] += (c - flat[i + k]) * 0.18)); // moonlight
console.log(JSON.stringify({ w, fw, fh, SX, bands, dw, dh, ph }), (await sharp(flat, { raw: { width: w, height: fh, channels: 4 } }).webp({ quality: 85, alphaQuality: 90, effort: 6 }).toFile(out)).size);
