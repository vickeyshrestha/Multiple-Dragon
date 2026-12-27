// runs inside the page of paint_prologue.mjs
let R0 = 1; const rnd = () => ((R0 = (R0 * 48271) % 2147483647) / 2147483647), rr = (a, b) => a + rnd() * (b - a);
const cache = {};
const img = (n) => (cache[n] ??= new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('no picture ' + n)); i.src = '/' + n; }));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
const lum = (d, i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
const kit = (c, W, H) => {
  const K = {
    c, W, H, rr,
    fill(s, a = 1, mode = 'source-over') { c.save(); c.globalAlpha = a; c.globalCompositeOperation = mode; c.fillStyle = s; c.fillRect(0, 0, W, H); c.restore(); },
    grad(stops, a = 1, mode = 'source-over', x0 = 0, y0 = 0, x1 = 0, y1 = H) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, s]) => g.addColorStop(p, s)); K.fill(g, a, mode); },
    /** picture (or a cut of it: sx,sy,sw,sh in 0..1) filling the box x,y,w,h */
    async pic(n, { cut = [0, 0, 1, 1], box = [0, 0, W, H], a = 1, mode = 'source-over', filter = 'none', flip = false } = {}) {
      const i = await img(n); let [sx, sy, sw, sh] = [cut[0] * i.width, cut[1] * i.height, cut[2] * i.width, cut[3] * i.height]; const k = Math.max(box[2] / sw, box[3] / sh), nw = box[2] / k, nh = box[3] / k; sx += (sw - nw) / 2; sy += (sh - nh) / 2;
      c.save(); c.globalAlpha = a; c.globalCompositeOperation = mode; c.filter = filter; c.imageSmoothingQuality = 'high'; if (flip) { c.translate(2 * box[0] + box[2], 0); c.scale(-1, 1); } c.drawImage(i, sx, sy, nw, nh, ...box); c.restore();
    },
    /** cut-out figure standing at x (middle), y (feet), h high; sil = flat colour, shade = how dark, rim = edge light */
    async fig(n, x, y, h, { flip = false, sil, shade = 0, tint = '#000', rim, rimw = 6, rimup = 2, rot = 0, a = 1, filter = 'none', shadow = false, cut = [0, 0, 1, 1], key = false } = {}) {
      const i = await img(n), sw = i.width * cut[2], sh = i.height * cut[3], k = h / sh, w = sw * k, o = mk(w, h), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, i.width * cut[0], i.height * cut[1], sw, sh, 0, 0, w, h);
      if (key) { const q = g.getImageData(0, 0, o.width, o.height), d = q.data; for (let j = 0; j < d.length; j += 4) { const e = d[j + 1] - Math.max(d[j], d[j + 2]); if (e > 60) d[j + 3] = 0; else if (e > 0) d[j + 1] -= e; } g.putImageData(q, 0, 0); } // off the green screen
      if (sil || shade) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = sil ? 1 : shade; g.fillStyle = sil || tint; g.fillRect(0, 0, w, h); }
      if (rim) { for (const [col, dir] of [].concat(rim).map((q, j) => (Array.isArray(q) ? q : [q, j ? -1 : 1]))) { const e = mk(w, h), q = e.getContext('2d'); q.drawImage(o, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'destination-out'; q.filter = `blur(${rimw / 3}px)`; q.drawImage(o, -rimw * dir, rimup); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.9; g.drawImage(e, 0, 0); } }
      c.save(); c.translate(x, y); if (shadow) { c.save(); c.globalAlpha = 0.6; c.filter = 'blur(10px)'; c.fillStyle = '#000'; c.beginPath(); c.ellipse(0, 0, w * 0.5, h * 0.035, 0, 0, 7); c.fill(); c.restore(); } c.rotate(rot); if (flip) c.scale(-1, 1); c.globalAlpha = a; c.filter = filter; c.drawImage(o, -w / 2, -h); c.restore();
    },
    light(x, y, r, col, a = 1, mode = 'screen', sq = 1) { c.save(); c.globalAlpha = a; c.globalCompositeOperation = mode; c.translate(x, y); c.scale(1, sq); const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore(); },
    dark(x, y, r, a = 1, sq = 1) { K.light(x, y, r, 'rgba(0,0,0,1)', a, 'source-over', sq); },
    cone(x, y, dx, w0, w1, len, col, a) { c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha = a; c.filter = 'blur(14px)'; const g = c.createLinearGradient(x, y, x + dx, y + len); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x - w0, y); c.lineTo(x + w0, y); c.lineTo(x + dx + w1, y + len); c.lineTo(x + dx - w1, y + len); c.fill(); c.restore(); },
    rain(n, a = 0.35, len = 46, slant = 0.22, col = '#cfe0f2') { c.save(); c.strokeStyle = col; for (let i = 0; i < n; i++) { const l = len * rr(0.4, 1.5), x = rr(-40, W + 40), y = rr(-40, H); c.globalAlpha = a * rr(0.3, 1); c.lineWidth = rr(0.7, 2.1); c.beginPath(); c.moveTo(x, y); c.lineTo(x - l * slant, y + l); c.stroke(); } c.restore(); },
    snow(n, a = 0.9) { c.save(); c.fillStyle = '#eef3fa'; for (let i = 0; i < n; i++) { const r = rr(0.9, 3) * (rnd() < 0.07 ? 3 : 1); c.globalAlpha = a * rr(0.25, 1) * (r > 4 ? 0.45 : 1); c.beginPath(); c.ellipse(rr(0, W), rr(0, H), r, r * rr(0.8, 1.6), 0.4, 0, 7); c.fill(); } c.restore(); },
    smoke(n, y0, y1, col, a, r0 = 60, r1 = 220) { c.save(); c.filter = 'blur(26px)'; c.fillStyle = col; for (let i = 0; i < n; i++) { c.globalAlpha = a * rr(0.2, 1); c.beginPath(); c.ellipse(rr(0, W), rr(y0, y1), rr(r0, r1), rr(r0, r1) * 0.4, rr(-0.5, 0.5), 0, 7); c.fill(); } c.restore(); },
    blinds(a = 0.6, step = 46, rot = -0.22, thick = 0.52) { c.save(); c.globalAlpha = a; c.globalCompositeOperation = 'multiply'; c.filter = 'blur(3px)'; c.fillStyle = '#0b0d14'; c.translate(W / 2, H / 2); c.rotate(rot); for (let y = -W; y < W; y += step) c.fillRect(-W, y, 2 * W, step * thick); c.restore(); },
    splat(n, col, x, y, r) { c.save(); c.fillStyle = col; for (let i = 0; i < n; i++) { const d = r * Math.pow(rnd(), 0.6), t = rr(0, 6.3), s = rr(1, 9) * (1 - d / r) + 1; c.globalAlpha = rr(0.4, 0.95); c.beginPath(); c.ellipse(x + Math.cos(t) * d, y + Math.sin(t) * d, s * rr(1, 2), s, t, 0, 7); c.fill(); } c.restore(); },
    /** what is above line y0 mirrored below it: wet ground */
    wet(y0, a = 0.5, sq = 0.8) { const o = mk(W, H); o.getContext('2d').drawImage(c.canvas, 0, 0); c.save(); c.beginPath(); c.rect(0, y0, W, H - y0); c.clip(); c.globalAlpha = a; for (let y = y0; y < H; y += 3) { const s = y0 - (y - y0) / sq; if (s < 3) break; const w = Math.sin(y * 0.35) * 3 + Math.sin(y * 0.09) * 6; c.drawImage(o, 0, s, W, 3, w, y, W, 4); } c.restore(); },
    /** houses against the sky with lit windows */
    skyline(y, lo, hi, col, win, lit = 0.3, w0 = 34, w1 = 92) { for (let x = -10; x < W; ) { const w = rr(w0, w1), h = rr(lo, hi); c.fillStyle = col; c.fillRect(x, y - h, w + 1, H); if (rnd() < 0.3) c.fillRect(x + w / 2 - 2, y - h - 22, 4, 24); for (let a = x + 6; a < x + w - 7; a += 11) for (let b = y - h + 9; b < y + 60; b += 15) if (rnd() < lit) { c.globalAlpha = rr(0.45, 1); c.fillStyle = win; c.fillRect(a, b, 5.5, 8); c.globalAlpha = 1; } x += w; } },
    /** a heavy bag on its chain; hit = how far it is bent to the right */
    bag(x, y, w, h, hit = 0) { c.save(); c.translate(x, 0); c.strokeStyle = '#8a8f98'; c.lineWidth = 6; c.setLineDash([12, 6]); for (const d of [-w * 0.36, 0, w * 0.36]) { c.beginPath(); c.moveTo(-hit, -10); c.lineTo(d, y + 6); c.stroke(); } c.setLineDash([]); const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, '#2a130b'); g.addColorStop(0.3, '#9a5632'); g.addColorStop(0.55, '#6a3520'); g.addColorStop(1, '#140805'); c.fillStyle = g; c.beginPath(); c.moveTo(-w / 2, y); c.quadraticCurveTo(-w / 2 + hit * 1.6, y + h * 0.42, -w / 2 + hit * 0.5, y + h); c.quadraticCurveTo(hit * 0.5, y + h + 26, w / 2 + hit * 0.5, y + h); c.quadraticCurveTo(w / 2 + hit * 1.2, y + h * 0.42, w / 2, y); c.quadraticCurveTo(0, y - 24, -w / 2, y); c.fill(); c.strokeStyle = '#1a0c07'; c.lineWidth = 7; for (const t of [0.16, 0.82]) { c.beginPath(); c.moveTo(-w / 2 + hit * t, y + h * t); c.quadraticCurveTo(0, y + h * t + 22, w / 2 + hit * t, y + h * t); c.stroke(); } c.restore(); },
    /** hanging cloth with a word on it */
    flag(x, y, w, h, col, word, size) { const o = mk(w, h), g = o.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.globalAlpha = 0.92; g.fillRect(0, h * 0.1, w, h * 0.05); g.fillRect(0, h * 0.85, w, h * 0.05); g.font = `900 ${size}px Impact, Arial Black`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, w / 2, h / 2); g.globalAlpha = 1; for (let i = 0; i < 9; i++) { const X = (i / 9) * w, q = g.createLinearGradient(X, 0, X + w / 9, 0); q.addColorStop(0, 'rgba(0,0,0,.5)'); q.addColorStop(0.45, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = q; g.fillRect(X, 0, w / 9 + 1, h); } for (let X = 0; X < w; X += 2) c.drawImage(o, X, 0, 2, h, x + X, y + Math.sin(X / 34) * 7 + (Math.abs(X / w - 0.5) - 0.5) * -26, 2.6, h); },
    envelope(x, y, w, rot = 0, col = '#c9b48a') { const h = w * 0.62; c.save(); c.translate(x, y); c.rotate(rot); c.shadowColor = '#000'; c.shadowBlur = 18; c.shadowOffsetY = 8; c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h); c.shadowColor = 'transparent'; c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(0, h * 0.12); c.lineTo(w / 2, -h / 2); c.fill(); c.fillStyle = '#8e1f1a'; c.beginPath(); c.arc(0, h * 0.1, w * 0.075, 0, 7); c.fill(); c.restore(); },
    /** a minister's chair seen from the front: x middle, y floor */
    throne(x, y, h, col = '#5a1a14', edge = '#c08a3c') { const w = h * 0.52; c.save(); c.translate(x, y); c.fillStyle = edge; c.beginPath(); c.moveTo(-w / 2 - 8, -h * 0.2); c.lineTo(-w / 2 - 8, -h * 0.86); c.quadraticCurveTo(0, -h * 1.1, w / 2 + 8, -h * 0.86); c.lineTo(w / 2 + 8, -h * 0.2); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(-w / 2 + 6, -h * 0.2); c.lineTo(-w / 2 + 6, -h * 0.83); c.quadraticCurveTo(0, -h * 1.03, w / 2 - 6, -h * 0.83); c.lineTo(w / 2 - 6, -h * 0.2); c.fill(); c.fillStyle = 'rgba(0,0,0,.45)'; for (let i = -1; i < 2; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(i * w * 0.24, -h * (0.42 + j * 0.13), 5, 0, 7); c.fill(); } c.fillStyle = edge; c.fillRect(-w * 0.72, -h * 0.46, w * 0.2, h * 0.07); c.fillRect(w * 0.52, -h * 0.46, w * 0.2, h * 0.07); c.fillRect(-w * 0.68, -h * 0.42, w * 0.1, h * 0.42); c.fillRect(w * 0.58, -h * 0.42, w * 0.1, h * 0.42); c.fillStyle = col; c.fillRect(-w * 0.58, -h * 0.3, w * 1.16, h * 0.12); c.restore(); },
    sign(x, y, w, h, rot, col = '#e8e0cc') { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = '#2a1c12'; c.fillRect(-4, 0, 8, h * 2.6); c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = '#1a1412'; for (let i = 0; i < 2; i++) c.fillRect(-w * 0.38, -h * 0.25 + i * h * 0.3, w * rr(0.5, 0.76), h * 0.13); c.restore(); },
    floods(x, y, s, n = 6) { c.fillStyle = '#0a0a0e'; c.fillRect(x - 5 * s, y, 10 * s, H); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const X = x + (i - (n - 1) / 2) * 24 * s, Y = y + (j - 1) * 22 * s; K.light(X, Y, 60 * s, '#fff6dc', 0.6); c.fillStyle = '#fffdf0'; c.beginPath(); c.arc(X, Y, 8 * s, 0, 7); c.fill(); } K.light(x, y, 420 * s, '#dfe8ff', 0.4); },
    /** heads in the dark: a crowd, row by row */
    crowd(y0, y1, col0, col1, s = 14) { const n = Math.max(2, Math.round((y1 - y0) / (s * 1.3))); for (let j = 0; j < n; j++) { const t = j / (n - 1), z = s * (0.8 + t * 0.7); c.fillStyle = t < 0.5 ? col0 : col1; for (let X = -z + rr(0, z); X < W + z; X += z * 2.1) { const Y = y0 + (y1 - y0) * t + rr(-3, 3); c.beginPath(); c.arc(X, Y, z * 0.62, 0, 7); c.ellipse(X, Y + z * 1.5, z * 1.05, z, 0, 0, 7); c.fill(); } } },
    palm(x, y, h, lean) { c.save(); c.translate(x, y); c.rotate(lean); c.strokeStyle = c.fillStyle = '#0a0405'; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 20); c.quadraticCurveTo(12, -h / 2, 0, -h); c.stroke(); for (let i = 0; i < 13; i++) { const t = -Math.PI * 1.12 + (i / 12) * Math.PI * 1.24, L = rr(70, 105), ex = Math.cos(t) * L, ey = -h + Math.sin(t) * L * 0.6 + 26, mx = ex * 0.6, my = -h + Math.sin(t) * L * 0.75 - 14; for (let j = 0; j <= 16; j++) { const u = j / 16, px = 2 * (1 - u) * u * mx + u * u * ex, py = (1 - u) * (1 - u) * -h + 2 * (1 - u) * u * my + u * u * ey; c.lineWidth = 2.4; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.sign(ex) * 5, py + 22 * (1 - Math.abs(u - 0.45))); c.stroke(); } c.lineWidth = 3; c.beginPath(); c.moveTo(0, -h); c.quadraticCurveTo(mx, my, ex, ey); c.stroke(); } c.restore(); },
    poly(pts, col, a = 1, blur = 0) { c.save(); c.globalAlpha = a; c.fillStyle = col; if (blur) c.filter = `blur(${blur}px)`; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); c.restore(); },
  };
  return K;
};
/** brush strokes: every pixel takes the mean colour of the calmest of four neighbouring squares */
function kuwahara(src, W, H, r) {
  const S = W + 1, T = (r + 1) * (r + 1), I = [0, 1, 2, 3].map(() => new Float64Array(S * (H + 1)));
  for (let y = 0; y < H; y++) { const s = [0, 0, 0, 0]; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, l = lum(src, i); s[0] += src[i]; s[1] += src[i + 1]; s[2] += src[i + 2]; s[3] += l * l; const o = (y + 1) * S + x + 1; for (let k = 0; k < 4; k++) I[k][o] = I[k][o - S] + s[k]; } }
  const out = new Uint8ClampedArray(src.length), sum = (k, x, y, X, Y) => I[k][Y * S + X] - I[k][y * S + X] - I[k][Y * S + x] + I[k][y * S + x];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let R = 0, G = 0, B = 0, wt = 0;
    for (let q = 0; q < 4; q++) { const x0 = Math.max(0, q & 1 ? x : x - r), x1 = Math.min(W, (q & 1 ? x + r : x) + 1), y0 = Math.max(0, q & 2 ? y : y - r), y1 = Math.min(H, (q & 2 ? y + r : y) + 1), n = (x1 - x0) * (y1 - y0) || 1; const a = sum(0, x0, y0, x1, y1) / n, b = sum(1, x0, y0, x1, y1) / n, c = sum(2, x0, y0, x1, y1) / n, l = a * 0.3 + b * 0.59 + c * 0.11, v = Math.max(0, sum(3, x0, y0, x1, y1) / n - l * l), w = 1 / (1 + v * v * 0.002); R += a * w; G += b * w; B += c * w; wt += w; }
    const i = (y * W + x) * 4; out[i] = R / wt; out[i + 1] = G / wt; out[i + 2] = B / wt; out[i + 3] = 255;
  }
  return out;
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
async function paintPanel(W, H, { lo = '#0a1020', hi = '#f0e2c4', sat = 0.55, tone = 0.45, con = 1.25, gain = 1, r = 4, ink = 1 }, draw, seed) {
  R0 = seed; const cv = mk(W, H), c = cv.getContext('2d', { willReadFrequently: true }); await draw(kit(c, W, H));
  const im = c.getImageData(0, 0, W, H); let d = kuwahara(im.data, W, H, r); d = kuwahara(d, W, H, Math.max(2, r - 2));
  const L = new Float32Array(W * H); for (let i = 0; i < L.length; i++) L[i] = lum(d, i * 4);
  const lo3 = hex(lo), hi3 = hex(hi); const lat = new Float32Array(65536).map(() => rnd()); const ns = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, q = (a, b) => lat[((X + a) * 57 + (Y + b) * 1031) & 65535]; return (q(0, 0) * (1 - u) + q(1, 0) * u) * (1 - v) + (q(0, 1) * (1 - u) + q(1, 1) * u) * v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, i = o * 4, X0 = Math.max(0, x - 2), X1 = Math.min(W - 1, x + 2), Y0 = Math.max(0, y - 2) * W, Y1 = Math.min(H - 1, y + 2) * W;
    const e = Math.hypot(L[y * W + X1] - L[y * W + X0], L[Y1 + x] - L[Y0 + x]); // ink where the picture changes
    const stroke = ns((x + y * 0.6) / 26, (y - x * 0.6) / 3.2) - 0.5, grain = ns(x / 1.6, y / 1.6) - 0.5, blot = ns(x / 90, y / 70) - 0.5;
    let l = L[o] / 255; l = Math.pow(Math.max(0, l * gain), 1) ; l = 1 / (1 + Math.exp(-con * 5 * (l - 0.35))); l = (l - 0.07) / 0.88; l += stroke * 0.075 * (0.3 + l) + grain * 0.05 + blot * 0.07 * (0.3 + l);
    l *= 1 - ink * Math.min(0.62, Math.max(0, e - 20) / 130); const vx = (x / W - 0.5) * 2, vy = (y / H - 0.5) * 2; l *= 1 - 0.3 * Math.pow(Math.min(1, (vx * vx + vy * vy) / 2), 1.4); l = Math.max(0, Math.min(1, l));
    const base = Math.max(8, L[o]);
    for (let k = 0; k < 3; k++) { const own = l * 255 * (1 + (d[i + k] / base - 1) * sat), t = lo3[k] + (hi3[k] - lo3[k]) * l; im.data[i + k] = own * (1 - tone) + t * tone; }
  }
  c.putImageData(im, 0, 0); return cv.toDataURL('image/png');
}
