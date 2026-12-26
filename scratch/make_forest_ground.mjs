// The forest-floor street of stages 2-1 and 3-1, from photographs of the ground scan (photograph_ground_scan.py:
// color.png 5000 px, height.png 2500 px, 16 bit). Cuts the clean middle out, evens the light, lays two different
// pieces side by side with soft seams so the strip repeats without a visible edge.
// node make_forest_ground.mjs <color.png> <height.png> <outDir>
import sharp from 'sharp';
const [colorF, heightF, out] = process.argv.slice(2);
const W = 3072, H = 1024, SEAM = 150, PW = W / 2 + SEAM;
const CROP = { left: 0.216, top: 0.19, width: 0.706, height: 0.655 };
const region = (n) => Object.fromEntries(Object.entries(CROP).map(([k, v]) => [k, Math.round(v * n)]));
async function pieces(file, ch, n) {
  const img = sharp(file).removeAlpha();
  const base = await (ch === 1 ? img.toColourspace('b-w') : img).extract(region(n)).resize(PW, H, { fit: 'fill', kernel: 'lanczos3' }).raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
  const f = new Float32Array(base.data.buffer, base.data.byteOffset, base.data.byteLength / 4);
  const c = base.info.channels;
  const a = new Float32Array(PW * H * ch), b = new Float32Array(PW * H * ch);
  for (let i = 0; i < PW * H; i++) for (let k = 0; k < ch; k++) { a[i * ch + k] = f[i * c + k]; b[(PW * H - 1 - i) * ch + k] = f[i * c + k]; }
  return [a, b]; // b: turned half round
}
function strip([a, b], ch) {
  const o = new Float32Array(W * H * ch), half = W / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const second = x >= half, lx = second ? x - half : x;
    // each piece runs SEAM px on under the start of the next one
    let t = lx < SEAM ? lx / SEAM : 1; t = t * t * (3 - 2 * t);
    const cur = second ? b : a, prev = second ? a : b;
    for (let k = 0; k < ch; k++) o[(y * W + x) * ch + k] = cur[(y * PW + lx) * ch + k] * t + (t < 1 ? prev[(y * PW + half + lx) * ch + k] * (1 - t) : 0);
  }
  return o;
}
/** box blur (three passes), wrapping along x */
function blur(src, r) {
  let a = Float32Array.from(src), b = new Float32Array(src.length); const n = 2 * r + 1;
  for (let p = 0; p < 3; p++) {
    for (let y = 0; y < H; y++) { let s = 0; for (let i = -r; i <= r; i++) s += a[y * W + ((i + W) % W)]; for (let x = 0; x < W; x++) { b[y * W + x] = s / n; s += a[y * W + ((x + r + 1) % W)] - a[y * W + ((x - r + W) % W)]; } }
    const cl = (y) => Math.max(0, Math.min(H - 1, y));
    for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[cl(i) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = s / n; s += b[cl(y + r + 1) * W + x] - b[cl(y - r) * W + x]; } }
  }
  return a;
}
const [cp, hp] = await Promise.all([pieces(colorF, 3, 5000), pieces(heightF, 1, 2500)]);
const col = strip(cp, 3), hgt = strip(hp, 1), N = W * H;
const lum = new Float32Array(N); let mean = 0;
for (let i = 0; i < N; i++) { lum[i] = col[i * 3] * 0.3 + col[i * 3 + 1] * 0.59 + col[i * 3 + 2] * 0.11; mean += lum[i] / N; }
const low = blur(lum, 110), TARGET = Number(process.env.TARGET || 84);
const rgb = Buffer.alloc(N * 3);
for (let i = 0; i < N; i++) {
  const g = (TARGET / mean) * Math.pow(mean / Math.max(4, low[i]), 0.8);
  for (let k = 0; k < 3; k++) { const v = TARGET + (col[i * 3 + k] * g - TARGET) * 0.74; rgb[i * 3 + k] = Math.max(0, Math.min(255, v < 190 ? v : 190 + (v - 190) * 0.5)); }
}
// relief: what stands out of the ground (cones, twigs), plus the grain of the needles from the picture
const hl = blur(hgt, 40), ll = blur(lum, 5); let sd = 0;
for (let i = 0; i < N; i++) sd += (hgt[i] - hl[i]) ** 2 / N; sd = Math.sqrt(sd);
const bump = Buffer.alloc(N);
for (let i = 0; i < N; i++) bump[i] = Math.max(0, Math.min(255, 118 + ((hgt[i] - hl[i]) / sd) * 30 + (lum[i] - ll[i]) * 0.7));
const C = () => sharp(rgb, { raw: { width: W, height: H, channels: 3 } }), B = () => sharp(bump, { raw: { width: W, height: H, channels: 1 } });
for (const [f, s, w, q] of [['forest_ground_albedo', C, W, 84], ['forest_ground_albedo_lite', C, 2048, 80], ['forest_ground_bump', B, 2048, 78], ['forest_ground_bump_lite', B, 1024, 74]]) {
  const r = await s().resize(w).webp({ quality: q, effort: 5 }).toFile(`${out}/${f}.webp`);
  console.log(f, r.width, r.height, Math.round(r.size / 1024) + ' KB');
}
console.log('mean was', mean);
