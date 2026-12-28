// Narayanhiti Palace of stage 1-1 (public/textures/narayanhiti.webp, drawn by src/palace.ts).
// node make_palace.mjs <building.jpeg> <towers.jpeg> <forecourt.jpeg> <out.webp>      (run where sharp is installed)
// Sources = three green-screen sheets. Prints where every piece ends up in the picture; those numbers stand in palace.ts.
import sharp from 'sharp';
const [f1, f2, f3, out] = process.argv.slice(2);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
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
  return { d: o, w, h };
}
const [P, T, C] = await Promise.all([cut(f1), cut(f2), cut(f3)]);
/** clears every pixel for which keep(x, y) is false */
const only = (S, keep) => { const d = Buffer.from(S.d); for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) if (!keep(x, y)) d[(y * S.w + x) * 4 + 3] = 0; return { ...S, d }; };
const raw = (S) => sharp(S.d, { raw: { width: S.w, height: S.h, channels: 4 } });
const piece = (S, x0, x1, y0, y1, k) => ((x1 = Math.min(x1, S.w)), (y1 = Math.min(y1, S.h)), raw(S)).extract({ left: Math.round(x0), top: Math.round(y0), width: Math.floor(x1 - x0), height: Math.floor(y1 - y0) }).resize(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k), { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
const shade = (b) => sharp(b).linear([0.66, 0.63, 0.72, 1], [0, 0, 0, 0]).png().toBuffer();

// ---- the building (4992 x 832, its middle at 2496)
const upper = only(P, (x) => x > 985 && x < 4008);
// the golden spires of the porch reach over the edge of the wall, without the wall between them
const gold = (x, y) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const i = ((y + v) * P.w + x + u) * 4; if (P.d[i + 1] - P.d[i + 2] > 48) return true; } return false; };
const isMain = (x, y) => x < 990 || x > 4003 || y > 472 || (x > 1788 && x < 3032 && y > 402) || (x > 2425 && x < 2567 && y > 384 && gold(x, y));
const main = only(P, isMain);
// the staircase is a piece of its own: plain wall goes where it stood, copied from beside the porch
for (let y = 712; y < 832; y++) for (let x = 2068; x < 2924; x++) {
  const s = ((y - 712) % 100) + 486, i = (y * P.w + x) * 4, j = (s * P.w + 2980 + ((x - 2068) % 50)) * 4;
  for (let c = 0; c < 4; c++) main.d[i + c] = P.d[j + c];
}
const inStairs = (x, y) => { const u = Math.abs(x - 2495); return y > 710 && (u < 300 + (y - 710) * 0.55 || (u < 419 && (y > 738 || u > 357))); };
const stairs = only(P, inStairs);

// ---- where things go: [name, source, x0, x1, y0, y1, scale, side]
const B = 0.465, F = 0.3, V = 1.86625, Q = 1.68; // Q: the forecourt sheet was measured at 1600 px width
const v = (a, b, c, d) => [a * V, b * V, c * V, d * V], q = (a, b, c, d) => [a * Q, b * Q, c * Q, d * Q];
const hinge = only(C, (x, y) => !(x > 193 * Q && x < 230 * Q && y > 162 * Q && y < 425 * Q));
const list = [
  ['upper', upper, 985, 4008, 40, 500, B], ['main', main, 60, 4936, 370, 832, B], ['wingL', P, 990, 1964, 470, 832, B], ['wingR', P, 3029, 4003, 470, 832, B],
  ['stairs', stairs, 2075, 2915, 710, 832, B],
  ['tower', T, ...v(18, 331, 26, 686), 0.4545], ['towerSide', T, ...v(352, 664, 26, 686), 0.4545, 1], ['obelisk', T, ...v(690, 909, 58, 686), 0.4545], ['obeliskSide', T, ...v(690, 909, 58, 686), 0.4545, 1],
  ['wingSide', T, ...v(953, 1252, 490, 686), 0.525, 1], ['endWall', T, ...v(1308, 1557, 517, 686), 0.525, 1], ['endRoof', T, ...v(1330, 1530, 470, 512), 0.525, 1],
  ['pillar', hinge, ...q(63, 204, 28, 432), F], ['fence', C, ...q(266, 606, 170, 428), F], ['fountain', C, ...q(665, 1090, 76, 432), F], ['urn', C, ...q(1150, 1310, 155, 432), F], ['tree', C, ...q(1378, 1538, 83, 432), F],
  ['stand', C, ...q(94, 228, 483, 881), F], ['ease', C, ...q(412, 551, 483, 881), F], ['salute', C, ...q(702, 866, 483, 881), F], ['march', C, ...q(1022, 1228, 461, 881), F],
];
const SHEET = 2280, rects = {}, parts = [];
let x = 2, y = 2, row = 0;
for (const [name, S, x0, x1, y0, y1, k, side] of list) {
  let input = await piece(S, x0, x1, y0, y1, k); if (side) input = await shade(input);
  const { width: w, height: h } = await sharp(input).metadata();
  if (x + w + 2 > SHEET) { x = 2; y += row + 4; row = 0; }
  parts.push({ input, left: x, top: y }); rects[name] = [x, y, w, h]; x += w + 4; row = Math.max(row, h);
}
const H = y + row + 2;
const flat = await sharp({ create: { width: SHEET, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).raw().toBuffer();
for (let i = 0; i < flat.length; i += 4) { [84, 34, 62].forEach((c, k) => (flat[i + k] += (c - flat[i + k]) * 0.12)); flat[i + 1] *= 0.95; flat[i + 2] *= 0.93; } // dusk
console.log(JSON.stringify({ SHEET, H, rects }));
const img = sharp(flat, { raw: { width: SHEET, height: H, channels: 4 } });
console.log((await img.webp({ quality: 85, alphaQuality: 90, effort: 6 }).toFile(out)).size);
// half widths of the two towers, for every 8th line
for (const n of ['tower', 'obelisk']) { const [X, Y, w, h] = rects[n], r = []; for (let j = 0; j < h; j += 8) { let a = w, b = 0; for (let i = 0; i < w; i++) if (flat[((Y + j) * SHEET + X + i) * 4 + 3] > 128) { a = Math.min(a, i); b = i; } r.push(((b - a) / 2) | 0); } console.log(n, r.join()); }
