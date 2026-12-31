// Quesadilla's fire breath: public/sprites/quesadilla/breath_body.png / breath_end.png (his breath pose without the painted flame, which was
// chopped off at the picture's edge) and breath_fire.png (a complete animated flame in the same pixel size and colours).
//   node make_quesadilla_fire.mjs <public/sprites/quesadilla>   (where sharp is installed; needs the original q_03.png)
import sharp from 'sharp';
const dir = process.argv[2];
// ---- the body: the jet inside the mouth stays, everything of the flame outside goes
{
  const { data: d, info: { width: w, height: h } } = await sharp(`${dir}/q_03.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let y = 0; y < h; y++) for (let x = 418; x < w; x++) if (y >= 87 && y < 182 && (x >= 436 || y < 125) || x >= 440) d.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 4);
  await sharp(d, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 9 }).toFile(`${dir}/breath_body.png`);
  // and with the fire gone from the mouth: an open, dark red throat
  const jet = [[400, 90], [404, 82], [419, 82], [419, 104], [410, 104], [404, 97]];
  const inside = (x, y) => { let c = false; for (let i = 0, j = jet.length - 1; i < jet.length; j = i++) { const [a, b] = [jet[i], jet[j]]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  for (let y = 80; y < 106; y++) for (let x = 398; x < 419; x++) {
    const i = (y * w + x) * 4; if (!inside(x, y) || d[i + 3] < 100 || d[i] < 200 || d[i + 1] < 90) continue;
    const e = x > 414 ? 0.55 : 1; d[i] = 112 * e; d[i + 1] = 18 * e; d[i + 2] = 12 * e;
  }
  await sharp(d, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 9 }).toFile(`${dir}/breath_end.png`);
}
// ---- the flame. Frames: 0-2 bursting out, 3-10 burning (loop), 11-13 breaking away from the mouth
const W = 300, H = 210, N = 14, OX = 10, OY = 40; // the mouth is at (OX, OY) of every frame
const LEN = 262;
/** middle line: the mouth's direction, bending down a little as it slows */
const path = (s) => { const t = s / LEN; return [OX + s * 0.93 - t * t * 10, OY + s * 0.3 + t * t * 40]; };
const PTS = Array.from({ length: LEN + 60 }, (_, s) => path(s));
const COLORS = [[128, 20, 4], [192, 38, 4], [228, 70, 4], [240, 108, 6], [248, 150, 10], [252, 196, 22], [255, 228, 72], [255, 246, 140], [255, 254, 206]];
const hash = (x, y, k) => { let n = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
const sm = (t) => t * t * (3 - 2 * t);
/** smooth noise, periodic along x (so that the burning frames loop) */
function noise(x, y, per, k) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi), m = (v) => ((v % per) + per) % per;
  const a = hash(m(xi), yi, k), b = hash(m(xi + 1), yi, k), c = hash(m(xi), yi + 1, k), d = hash(m(xi + 1), yi + 1, k);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const out = Buffer.alloc(W * N * H * 4);
for (let f = 0; f < N; f++) {
  const phase = (f - 3) / 8; // one period of scrolling in the eight burning frames
  const head = f < 3 ? [90, 165, 225][f] : LEN, tail = f > 10 ? [55, 120, 185][f - 11] : -20; // how far it reaches, where it begins
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // nearest point of the middle line
    let s = 0, best = 1e9;
    for (let i = clamp(Math.round(x - 60), 0, PTS.length - 1); i < Math.min(PTS.length, x + 60); i++) { const q = (PTS[i][0] - x) ** 2 + (PTS[i][1] - y) ** 2; if (q < best) { best = q; s = i; } }
    const [px, py] = PTS[s], d = Math.sqrt(best) * (y < py - (x - px) * 0 ? -1 : 1), t = s / LEN;
    // the noise runs outwards with the fire; coarse tongues and fine flicker
    const n1 = noise(s / 26 - phase * 6, d / 17 + 40, 6 * 4, 1) , n2 = noise(s / 11 - phase * 24, d / 8 + 80, 24 * 4, 2), n = n1 * 0.62 + n2 * 0.38;
    const width = (9 + 40 * sm(clamp((t - 0.12) / 0.62, 0, 1))) * (f < 3 ? 0.8 : 1);
    const rough = clamp((t - 0.08) * 2.6, 0, 1); // smooth jet at the mouth, tongues further out
    let v = 1 - Math.abs(d) / width + (n - 0.5) * 1.5 * rough;
    // it ends in tongues, not at a line
    const over = (s + (n - 0.5) * 95 * rough + Math.abs(d) * 0.55 - (head - 62)) / 62; v -= Math.max(0, over) * 1.35;
    if (f > 10) v -= Math.max(0, (tail + 26 - s + (n - 0.5) * 50) / 26) * 1.2 + 0.12 * (f - 10);
    if (s <= 0 && x < OX) v -= (OX - x) / 9;
    if (v <= 0.03) continue;
    // hottest along the middle and near the mouth
    const heat = clamp(v * 1.12 + 0.12 - t * 0.2, 0, 1), c = COLORS[Math.min(COLORS.length - 1, Math.floor(heat * COLORS.length))];
    const o = (y * W * N + f * W + x) * 4; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
  }
  // sparks flying out of it
  for (let i = 0; i < 26; i++) {
    const life = (hash(i, 7, 3) + (f - 3) / 8 * (1 + (i % 2))) % 1, u = life < 0 ? life + 1 : life, s = Math.floor(60 + hash(i, 1, 4) * 110 + u * 110);
    if (s > head + 20 || s < tail + 20 || s >= PTS.length) continue;
    const side = i % 2 ? 1 : -1, off = side * (22 + hash(i, 2, 5) * 22 + u * 26), x = Math.round(PTS[s][0] + 4), y = Math.round(PTS[s][1] + off - u * 8), r = u < 0.45 ? 2 : 1, c = COLORS[u < 0.3 ? 6 : u < 0.65 ? 4 : 2];
    for (let b = 0; b < r; b++) for (let a = 0; a < r + (i % 3 === 0 ? 1 : 0); a++) { const X = x + a, Y = y + b; if (X < 0 || X >= W || Y < 0 || Y >= H) continue; const o = (Y * W * N + f * W + X) * 4; if (!out[o + 3]) { out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255; } }
  }
}
// nothing may touch the edge of its frame again
for (let f = 0; f < N; f++) { let n = 0; for (let y = 0; y < H; y++) n += out[(y * W * N + f * W + W - 1) * 4 + 3] > 0; for (let x = 0; x < W; x++) n += (out[(f * W + x) * 4 + 3] > 0) + (out[((H - 1) * W * N + f * W + x) * 4 + 3] > 0); if (n) console.log('frame', f, 'touches the edge:', n); }
const r = await sharp(out, { raw: { width: W * N, height: H, channels: 4 } }).png({ palette: true, colours: 16, compressionLevel: 9 }).toFile(`${dir}/breath_fire.png`);
console.log('fire', r.width, r.height, r.size);
