// The street of stages 2-1 and 3-1: four kinds of ground in one atlas (forest_street.webp, four strips on top of each
// other: 0 pine soil, 1 mossy boulders in leaf litter, 2 broken rock, 3 leafy stone floor) and their heights
// (forest_street_h.webp), which the shader (src/forestRoad3d.ts) uses to let stones stand out of the soil at the seams.
//
// Sources = straight-down photographs (colour + height) of the scans, taken with photograph_ground_scan.py. Every strip
// is first laid out flat (rock clusters pressed into the soil with ragged edges, repeating along x), lit, and then
// projected at the slant the original road is painted in: lying down, the far side shifted to the right; stones cover
// what is behind them.
// node make_forest_street.mjs <dir with soil/P_* pictures> <out dir>
import sharp from 'sharp';
const [dir, out] = process.argv.slice(2);
const Q = Number(process.env.Q || 2); // supersampling
const SW = 2048, SH = 512; // one strip
const W = SW * Q, H = SH * Q;
const FAR = 0.42, NEAR = 0.6; // how much the ground is flattened at the far / near edge of the street
const D = Math.ceil(H / ((FAR + NEAR) / 2)), M = 220 * Q, G = D + M; // its depth, plus what stands in front of the lower edge
const SLANT = 0.57; // px to the right per px up (the cracks of the original road)
const RISE = 0.78;
const N = W * G;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const lat = new Float32Array(65536).map(() => rnd());
/** value noise repeating every `per` cells along x */
function noise(x, y, per) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const at = (a, b) => lat[((((a % per) + per) % per) * 131 + b * 977 + 31) & 65535]; return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v; }
const fbm = (x, y, c) => noise((x / W) * c, (y / W) * c, c) * 0.55 + noise((x / W) * c * 2, (y / W) * c * 2 + 9, c * 2) * 0.3 + noise((x / W) * c * 5, (y / W) * c * 5 + 5, c * 5) * 0.15;
function blur(src, w, h, r, wrap) { let a = Float32Array.from(src), b = new Float32Array(src.length); const n = 2 * r + 1; const ix = wrap ? (i) => ((i % w) + w) % w : (i) => clamp(i, 0, w - 1), iy = (i) => clamp(i, 0, h - 1); for (let p = 0; p < 2; p++) { for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let i = -r; i <= r; i++) s += a[o + ix(i)]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + ix(x + r + 1)] - a[o + ix(x - r)]; } } for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[iy(i) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += b[iy(y + r + 1) * w + x] - b[iy(y - r) * w + x]; } } } return a; }
const raw = async (img, ch) => { const r = await img.raw({ depth: 'float' }).toBuffer({ resolveWithObject: true }); const f = new Float32Array(r.data.buffer, r.data.byteOffset, r.data.byteLength / 4), c = r.info.channels, n = r.info.width * r.info.height, o = new Float32Array(n * ch); for (let i = 0; i < n; i++) for (let k = 0; k < ch; k++) o[i * ch + k] = f[i * c + Math.min(k, c - 1)]; return o; };

// ---- the pine soil, flat, repeating along x: 4 x 2 small tiles (twigs and cones must stay small next to the
// fighters), each one turned or mirrored differently and dissolving into its neighbours
const NX = 4, NY = 2, SEAM = 100 * Q, CW = W / NX, CH = Math.ceil(G / NY), PW = CW + SEAM, PH = CH + SEAM;
const FLIP = [[0, 1, 2, 3], [3, 2, 0, 1]];
async function soil(file, ch, n) {
  const c = { left: Math.round(0.216 * n), top: Math.round(0.19 * n), width: Math.round(0.706 * n), height: Math.round(0.655 * n) };
  const a = await raw(sharp(file).removeAlpha().extract(c).resize(PW, PH, { fit: 'fill' }), ch), o = new Float32Array(N * ch);
  const at = (tx, ty, px, py, k) => { const f = FLIP[ty][(tx + NX) % NX]; return a[((f & 2 ? PH - 1 - py : py) * PW + (f & 1 ? PW - 1 - px : px)) * ch + k]; };
  for (let y = 0; y < G; y++) for (let x = 0; x < W; x++) {
    const tx = Math.floor(x / CW), ty = Math.floor(y / CH), px = x - tx * CW, py = y - ty * CH, u = ss(0, SEAM, px), v = ty ? ss(0, SEAM, py) : 1;
    for (let k = 0; k < ch; k++) {
      const line = (row, qy) => (u < 1 ? at(tx, row, px, qy, k) * u + at(tx - 1, row, px + CW, qy, k) * (1 - u) : at(tx, row, px, qy, k));
      o[(y * W + x) * ch + k] = v < 1 ? line(ty, py) * v + line(ty - 1, py + CH) * (1 - v) : line(ty, py);
    }
  }
  return o;
}
const [sc, sh] = await Promise.all([soil(`${dir}/color.png`, 3, 5000), soil(`${dir}/height.png`, 1, 2500)]);
{ // even light, and only the relief of cones and twigs
  const l = new Float32Array(N); for (let i = 0; i < N; i++) l[i] = sc[i * 3] * 0.3 + sc[i * 3 + 1] * 0.59 + sc[i * 3 + 2] * 0.11; const lo = blur(l, W, G, 120 * Q, true); for (let i = 0; i < N; i++) { const g = (84 / Math.max(8, lo[i])) ** 0.9 * (84 / 48) ** 0.1; for (let k = 0; k < 3; k++) sc[i * 3 + k] = 80 + (sc[i * 3 + k] * g - 80) * 0.8; }
  const hl = blur(sh, W, G, 40 * Q, true); let sd = 0; for (let i = 0; i < N; i++) sd += (sh[i] - hl[i]) ** 2 / N; sd = Math.sqrt(sd); for (let i = 0; i < N; i++) sh[i] = clamp((sh[i] - hl[i]) / sd, -2, 4) * 2.2 * Q;
}
// ---- the rock clusters
const PN = 1500;
async function patch(name, gain, flat, tint) {
  const c = await raw(sharp(`${dir}/P_${name}_color.png`).ensureAlpha().resize(PN, PN), 4), hh = await raw(sharp(`${dir}/P_${name}_height.png`).removeAlpha().resize(PN, PN), 1), n = PN * PN;
  let mx = 0; for (const v of hh) mx = Math.max(mx, v); const unit = mx > 256 ? 65535 : 255;
  const a = new Float32Array(n), l = new Float32Array(n), h = new Float32Array(n); let hm = 0, an = 0;
  for (let i = 0; i < n; i++) { a[i] = c[i * 4 + 3] > 250 ? 1 : 0; an += a[i]; if (a[i]) hm += hh[i] / unit; } hm /= an;
  for (let i = 0; i < n; i++) { h[i] = (a[i] ? hh[i] / unit : hm) * 0.4; l[i] = a[i] ? c[i * 4] * 0.3 + c[i * 4 + 1] * 0.59 + c[i * 4 + 2] * 0.11 : 0; }
  const la = blur(l, PN, PN, 130), aa = blur(a, PN, PN, 130), edge = blur(a, PN, PN, 55), dome = blur(h, PN, PN, 170);
  for (let i = 0; i < n; i++) { const g = (gain / Math.max(12, la[i] / Math.max(0.05, aa[i]))) ** 0.75; for (let k = 0; k < 3; k++) c[i * 4 + k] = c[i * 4 + k] * g * tint[k]; h[i] -= dome[i] * flat; }
  return { c, h: blur(h, PN, PN, 2), edge };
}
const [moss, rock, floor] = await Promise.all([patch('mossy', 84, 0.85, [0.88, 1, 1.12]), patch('volc', 88, 0.8, [1.02, 0.98, 1.06]), patch('floor', 90, 0.94, [1.04, 1, 0.98])]);
function stamp(col, hgt, p, cx, cy, size, rot, k, ink = 1) {
  cx *= W; cy *= G; size *= Q; const c = Math.cos(rot), s = Math.sin(rot), R = Math.ceil(size * 0.72);
  for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(G, cy + R); y++) for (let x0 = Math.floor(cx - R); x0 < cx + R; x0++) {
    const dx = (x0 - cx) / size, dy = (y - cy) / size, u = (dx * c + dy * s + 0.5) * PN, v = (-dx * s + dy * c + 0.5) * PN; if (u < 1 || v < 1 || u >= PN - 2 || v >= PN - 2) continue;
    const ui = u | 0, vi = v | 0, fu = u - ui, fv = v - vi, i = vi * PN + ui, w0 = (1 - fu) * (1 - fv), w1 = fu * (1 - fv), w2 = (1 - fu) * fv, w3 = fu * fv, S = (A, st, o) => A[i * st + o] * w0 + A[(i + 1) * st + o] * w1 + A[(i + PN) * st + o] * w2 + A[(i + PN + 1) * st + o] * w3;
    const e = S(p.edge, 1, 0); if (e < 0.5) continue;
    const x = ((x0 % W) + W) % W, j = y * W + x, h = S(p.h, 1, 0) * size * k;
    // ragged edge: noise eats into it, high stones hold out longest
    const m = ss(0.3, 0.75, (e - 0.55) * 1.35 + (fbm(x, y, 18) - 0.5) * 1.0 + (fbm(x, y, 150) - 0.5) * 0.7 + clamp(h / (12 * Q), -0.2, 0.55) + 0.12) * ink; if (m <= 0) continue;
    for (let q = 0; q < 3; q++) col[j * 3 + q] += (S(p.c, 4, q) - col[j * 3 + q]) * m;
    hgt[j] += (h + 3 * Q - hgt[j]) * m;
  }
}
// [scan, x, y, size, turn, height]: sizes are kept small and the stones low, so that people can walk over them
const row = (p, n, y, size, k, off, turn) => Array.from({ length: n }, (_, i) => [p, (i + off + (rnd() - 0.5) * 0.25) / n, y + (rnd() - 0.5) * 0.06, size * (0.92 + rnd() * 0.16), turn + i * 2.4, k]);
const layouts = [
  [],
  [...row(moss, 4, 0.12, 560, 0.3, 0.1, 0.3), ...row(moss, 4, 0.42, 600, 0.3, 0.6, 1.7), ...row(moss, 4, 0.7, 620, 0.3, 0.2, 4), ...row(moss, 4, 0.96, 600, 0.3, 0.7, 5.2)],
  [...row(rock, 5, 0.08, 660, 0.36, 0.1, 0.5), ...row(rock, 5, 0.36, 680, 0.36, 0.6, 2), ...row(rock, 5, 0.64, 700, 0.36, 0.1, 3.7), ...row(rock, 5, 0.93, 680, 0.36, 0.6, 5)],
  [...row(floor, 3, 0.2, 1080, 0.18, 0.2, 2.1), ...row(floor, 3, 0.78, 1100, 0.18, 0.7, 5.2)],
];
const strips = [], tall = [];
for (const [no, lay] of layouts.entries()) {
  const col = Float32Array.from(sc), hgt = Float32Array.from(sh);
  for (const [p, cx, cy, size, rot, k] of lay) stamp(col, hgt, p, cx, cy, size, rot, k);
  // light from the far left, soft shade in the gaps, a short cast shadow to the near right
  const ao1 = blur(hgt, W, G, 7 * Q, true), ao2 = blur(hgt, W, G, 26 * Q, true), lit = new Float32Array(N);
  for (let y = 0; y < G; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, xl = y * W + ((x - 1 + W) % W), xr = y * W + ((x + 1) % W), yu = Math.max(0, y - 1) * W + x, yd = Math.min(G - 1, y + 1) * W + x;
    const nx = (hgt[xl] - hgt[xr]) * 0.5, ny = (hgt[yu] - hgt[yd]) * 0.5, l = Math.hypot(nx, ny, 1), dif = Math.max(0, (-0.5 * nx - 0.42 * ny + 0.76) / l);
    let sh2 = 0; for (let s = 1; s <= 9; s++) { const d = s * 4 * Q, k = Math.max(0, y - Math.round(d * 0.64)) * W + ((x - Math.round(d * 0.77) + W * 2) % W); sh2 = Math.max(sh2, hgt[k] - hgt[i] - d * 0.85); }
    const ao = clamp(1 - (ao1[i] - hgt[i]) / (16 * Q), 0.62, 1.12) * clamp(1 - (ao2[i] - hgt[i]) / (60 * Q), 0.72, 1.08);
    lit[i] = (0.44 + 0.78 * dif * (1 - 0.6 * ss(0, 7 * Q, sh2))) * ao;
  }
  // the slanted view: every column from the near edge to the far one, nearer things cover farther ones
  const pic = new Float32Array(W * H * 3), ph = new Float32Array(W * H);
  for (let sx = 0; sx < W; sx++) {
    let top = H + M, pr = 0, pg = 0, pb = 0;
    for (let g = G - 1; g >= 0; g--) {
      const t = g / D, sy0 = H * ((FAR * t + ((NEAR - FAR) * t * t) / 2) / ((FAR + NEAR) / 2)), X = sx - SLANT * (H - sy0);
      const xf = ((X % W) + W) % W, xi = xf | 0, fx = xf - xi, a = g * W + xi, b = g * W + ((xi + 1) % W);
      const h = hgt[a] * (1 - fx) + hgt[b] * fx, sy = Math.round(sy0 - h * RISE); if (sy >= top) continue;
      const was = [pr, pg, pb], L = lit[a] * (1 - fx) + lit[b] * fx, q = (k) => (col[a * 3 + k] * (1 - fx) + col[b * 3 + k] * fx) * L; pr = q(0); pg = q(1); pb = q(2);
      for (let y = Math.min(top, H) - 1; y >= Math.max(0, sy); y--) { const o = y * W + sx, f = top > H ? 1 : (top - y) / (top - sy); pic[o * 3] = was[0] + (pr - was[0]) * f; pic[o * 3 + 1] = was[1] + (pg - was[1]) * f; pic[o * 3 + 2] = was[2] + (pb - was[2]) * f; ph[o] = h; }
      top = sy; if (top <= 0) break;
    }
    for (let y = Math.min(top, H) - 1; y >= 0; y--) { const o = y * W + sx; pic[o * 3] = pr; pic[o * 3 + 1] = pg; pic[o * 3 + 2] = pb; }
  }
  let mean = 0; for (let i = 0; i < W * H; i++) mean += (pic[i * 3] * 0.3 + pic[i * 3 + 1] * 0.59 + pic[i * 3 + 2] * 0.11) / (W * H);
  const g = 86 / mean, px = Buffer.alloc(W * H * 3), hx = Buffer.alloc(W * H);
  for (let i = 0; i < px.length; i++) { const v = 86 + (pic[i] * g - 86) * 0.9; px[i] = clamp(v < 185 ? v : 185 + (v - 185) * 0.45, 0, 255); }
  for (let i = 0; i < hx.length; i++) hx[i] = clamp(90 + (ph[i] / Q) * 5, 0, 255);
  console.log('strip', no, 'mean', mean.toFixed(1));
  strips.push(await sharp(px, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer());
  tall.push(await sharp(hx, { raw: { width: W, height: H, channels: 1 } }).resize(SW / 2, SH / 2).toColourspace('b-w').png().toBuffer());
}
const atlas = await sharp({ create: { width: W, height: H * 4, channels: 3, background: '#000' } }).composite(strips.map((input, i) => ({ input, left: 0, top: i * H }))).png().toBuffer();
const heights = await sharp({ create: { width: SW / 2, height: SH * 2, channels: 3, background: '#000' } }).composite(tall.map((input, i) => ({ input, left: 0, top: (i * SH) / 2 }))).png().toBuffer();
for (const [f, img, w, q] of [['forest_street', atlas, 3072, 80], ['forest_street_lite', atlas, 1536, 78], ['forest_street_h', heights, 1024, 62]]) { const r = await sharp(img).resize(w).webp({ quality: q, effort: 5 }).toFile(`${out}/${f}.webp`); console.log(f, r.width, r.height, Math.round(r.size / 1024) + ' KB'); }
