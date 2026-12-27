// The stone kerb of stages 1-1, 2-1 and 3-1 (public/textures/stone_kerb.webp, drawn by src/stoneKerb.ts).
// Sources = px.png / nx.png, the two long sides of the stone wall model, taken with photograph_wall.py.
// A 20 px high kerb has room for one row of stones, so the wall's top row (mossy) and bottom row (bare) are cut out,
// straightened along their upper outline and laid end to end, some mirrored, with a dark joint between them.
// node make_stone_kerb.mjs <dir with pictures> <out.webp>      (run where sharp is installed)
import sharp from 'sharp';
const [dir, out] = process.argv.slice(2);
const K = 4, LEN = 960, HIGH = 22, WRAP = 2; // px per game px, strip length / height in game px, repeated columns at the end
const W = LEN * K, H = HIGH * K, SEG = W / 8;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const load = async (f) => { const r = await sharp(`${dir}/${f}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: r.data, w: r.info.width, h: r.info.height }; };
const [A, B] = await Promise.all([load('px.png'), load('nx.png')]);
/** the upper outline of the wall, smoothed */
function outline(p) {
  const t = new Float32Array(p.w).fill(-1);
  for (let x = 0; x < p.w; x++) for (let y = 0; y < p.h; y++) if (p.d[(y * p.w + x) * 4 + 3] > 250) { t[x] = y; break; }
  return t.map((v, x) => { let s = 0, n = 0; for (let i = -14; i <= 14; i++) { const q = t[clamp(x + i, 0, p.w - 1)]; if (q >= 0) { s = Math.max(s, q); n++; } } return n ? s : -1; });
}
const top = new Map([[A, outline(A)], [B, outline(B)]]);
const u = A.w / 800; // the pictures were measured at 800 px
const at = (p, x, y, k) => { const x0 = clamp(Math.floor(x), 0, p.w - 2), y0 = clamp(Math.floor(y), 0, p.h - 2), fx = x - x0, fy = y - y0, g = (a, b) => p.d[((y0 + b) * p.w + x0 + a) * 4 + k]; return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy; };
// [picture, row, mirrored]
const PARTS = [[A, 0, 0], [B, 1, 0], [B, 0, 1], [A, 1, 0], [B, 0, 0], [A, 1, 1], [A, 0, 1], [B, 1, 1]];
const px = new Float32Array(W * H * 3);
for (let x = 0; x < W; x++) {
  const s = Math.floor(x / SEG), [p, row, flip] = PARTS[s], f = (x - s * SEG + 0.5) / SEG, sx = (40 + (flip ? 1 - f : f) * 720) * u;
  const joint = Math.min(f, 1 - f) * SEG;
  for (let y = 0; y < H; y++) {
    const wob = Math.sin(y * 0.11 + s * 2) * 1.6, v = y / H;
    const y0 = row ? 268 * u + (p === B ? 0 : 4 * u) : top.get(p)[Math.round(sx)] + 3 * u, sy = y0 + v * (row ? 116 : 122) * u;
    const j = 0.3 + 0.7 * clamp((joint + wob) / 6, 0, 1); // the joint between two pieces
    const lit = (v < 0.14 ? 1.22 - v : 1.04 - v * 0.22) * (v > 0.86 ? 1 - (v - 0.86) * 4 : 1); // lit upper edge, shade where it meets the street
    const c = [0, 1, 2].map((k) => at(p, sx, sy, k)), l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    for (let k = 0; k < 3; k++) px[(y * W + x) * 3 + k] = (l + (c[k] - l) * 0.72) * j * lit * (row ? 0.86 : 0.84);
  }
}
const o = Buffer.alloc((W + WRAP * K) * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W + WRAP * K; x++) for (let k = 0; k < 3; k++) o[(y * (W + WRAP * K) + x) * 3 + k] = clamp(Math.round(px[(y * W + (x % W)) * 3 + k]), 0, 255);
console.log(await sharp(o, { raw: { width: W + WRAP * K, height: H, channels: 3 } }).webp({ quality: 82, effort: 6 }).toFile(out));
