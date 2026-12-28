/**
 * Stage 3-1 (side shmup) photographic backdrop: 7 sequential aerial pans across the Dhaulagiri / Annapurna range
 * (public/assets/stage3_2_bg/0..6.jpg), built ONCE into a single cached panoramic strip:
 *  - each photo's bottom-right "Google Earth" mark is patched with the mirrored terrain just above it (12 px feather);
 *  - neighbours are placed at their measured mountain-aligned offsets and cross-faded over ~22% of a frame width;
 *  - ping-pong loop: strip 0..6, then the mirrored strip (6..1 reversed), then back to 0, with both turnarounds
 *    cross-faded too. The mirrored stretch starts one blend-width in, so a turnaround dissolves between two different
 *    stretches of the range instead of showing a kaleidoscope reflection axis. The whole loop is baked into one
 *    seamlessly wrapping canvas (<= 4096 px wide).
 * Per frame the draw is one or two source-rect drawImage calls of just the visible slice.
 */

const FRAME_COUNT = 7;
const SRC_W = 1920;
const SRC_H = 1080;
/** measured horizontal pan (source px) from photo i to photo i+1 (skyline profile match; agrees with the summit) */
const SHIFTS = [16, 118, 171, 146, 106, 136];
const BLEND = 0.22;
/** cap per canvas (mobile GPUs) */
const MAX_TEX = 4096;

let strip: HTMLCanvasElement | null = null;
let stripScale = 1;
let building: Promise<void> | null = null;

function mk(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(src));
    im.src = src;
  });
}

/** Clone mirrored terrain from just above the watermark box over it, feathered 12 px on the top / left edges. */
function cleanWatermark(img: HTMLImageElement, s: number): HTMLCanvasElement {
  const w = Math.round(SRC_W * s);
  const h = Math.round(SRC_H * s);
  const c = mk(w, h);
  const g = c.getContext('2d');
  if (!g) return c;
  g.drawImage(img, 0, 0, w, h);
  const fe = Math.max(4, Math.round(12 * s));
  const x0 = Math.floor(w * 0.82) - fe;
  const y0 = Math.floor(h * 0.88) - fe;
  const pw = w - x0;
  const ph = h - y0;
  const patch = mk(pw, ph);
  const pg = patch.getContext('2d');
  if (!pg) return c;
  // source = the band directly above, flipped vertically so its bottom row meets the patch's top row seamlessly
  pg.save();
  pg.translate(0, ph);
  pg.scale(1, -1);
  pg.drawImage(c, x0, y0 - ph, pw, ph, 0, 0, pw, ph);
  pg.restore();
  pg.globalCompositeOperation = 'destination-in';
  const gx = pg.createLinearGradient(0, 0, fe, 0);
  gx.addColorStop(0, 'rgba(0,0,0,0)');
  gx.addColorStop(1, 'rgba(0,0,0,1)');
  pg.fillStyle = gx;
  pg.fillRect(0, 0, pw, ph);
  const gy = pg.createLinearGradient(0, 0, 0, fe);
  gy.addColorStop(0, 'rgba(0,0,0,0)');
  gy.addColorStop(1, 'rgba(0,0,0,1)');
  pg.fillStyle = gy;
  pg.fillRect(0, 0, pw, ph);
  g.drawImage(patch, x0, y0);
  return c;
}

async function build(): Promise<void> {
  const imgs = await Promise.all(Array.from({ length: FRAME_COUNT }, (_, i) => loadImg(`/assets/stage3_2_bg/${i}.jpg`)));
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;
  const total = SHIFTS.reduce((a, b) => a + b, 0) + SRC_W;
  // full res on desktop, 2/3 on phones; never wider than the texture cap
  const s = Math.min(touch ? 2 / 3 : 1, MAX_TEX / total);
  const fw = Math.round(SRC_W * s);
  const fh = Math.round(SRC_H * s);
  const xs: number[] = [0];
  for (const d of SHIFTS) xs.push(xs[xs.length - 1] + d * s);
  const out = mk(Math.round(xs[FRAME_COUNT - 1] + fw), fh);
  const g = out.getContext('2d');
  if (!g) return;
  const band = fw * BLEND;
  for (let i = 0; i < FRAME_COUNT; i++) {
    const f = cleanWatermark(imgs[i], s);
    if (i === 0) {
      g.drawImage(f, 0, 0);
      continue;
    }
    // hand over at the midpoint between the two frames' centres, alpha ramp across the blend band
    const mid = (xs[i - 1] + xs[i]) / 2 + fw / 2 - xs[i]; // frame-local x
    const a = Math.max(0, mid - band / 2);
    const fg = f.getContext('2d');
    if (!fg) continue;
    fg.globalCompositeOperation = 'destination-in';
    const gr = fg.createLinearGradient(a, 0, a + band, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,1)');
    fg.fillStyle = gr;
    fg.fillRect(0, 0, fw, fh);
    g.drawImage(f, Math.round(xs[i]), 0);
  }
  strip = bakeLoop(out, Math.round(band));
  stripScale = s;
}

/** horizontally mirrored copy of `src` restricted to [x0, x1) of the mirror, with an optional left alpha ramp */
function mirrorSlice(src: HTMLCanvasElement, x0: number, x1: number, ramp: number): HTMLCanvasElement {
  const w = x1 - x0;
  const h = src.height;
  const c = mk(w, h);
  const g = c.getContext('2d');
  if (!g) return c;
  g.save();
  g.translate(w, 0);
  g.scale(-1, 1);
  // mirror-local x in [x0, x1) == source x in (sw - x1, sw - x0]
  g.drawImage(src, src.width - x1, 0, w, h, 0, 0, w, h);
  g.restore();
  if (ramp > 0) {
    g.globalCompositeOperation = 'destination-in';
    const gr = g.createLinearGradient(0, 0, ramp, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }
  return c;
}

/**
 * Loop = S [0, sw) | M' at sw - B (mirror, skipping its first and last B px), cross-faded over B | S again over M'
 * tail, cross-faded over B. Period P = 2 sw - 4 B; wraps seamlessly.
 */
function bakeLoop(S: HTMLCanvasElement, B: number): HTMLCanvasElement {
  const sw = S.width;
  const h = S.height;
  const P = 2 * sw - 4 * B;
  if (P > MAX_TEX || P <= sw) return S;
  const out = mk(P, h);
  const g = out.getContext('2d');
  if (!g) return S;
  const mStart = sw - B; // loop x where M' begins
  const mLen = sw - 2 * B; // M' = mirror [B, sw - B)
  // 1) M' tail that wraps past P lands at [0, B): drawn opaque first, S fades in over it
  const tailFrom = P - mStart; // M'-local x at the wrap
  const tail = mirrorSlice(S, B + tailFrom, B + mLen, 0);
  g.drawImage(tail, 0, 0);
  // 2) S with a left ramp over [0, B)
  const sc = mk(sw, h);
  const sg = sc.getContext('2d');
  if (sg) {
    sg.drawImage(S, 0, 0);
    sg.globalCompositeOperation = 'destination-in';
    const gr = sg.createLinearGradient(0, 0, B, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,1)');
    sg.fillStyle = gr;
    sg.fillRect(0, 0, sw, h);
  }
  g.drawImage(sc, 0, 0);
  // 3) M' fading in over the end of S, clipped at P (its tail is already at the start)
  const head = mirrorSlice(S, B, B + tailFrom, B);
  g.drawImage(head, mStart, 0);
  return out;
}

/** Kick off loading + stitching (idempotent). */
let panoFailed = false;
/** built OR failed (the stage loader stops waiting) */
export function panoramaSettled(): boolean {
  return strip !== null || panoFailed;
}

export function ensurePanorama(): Promise<void> {
  if (!building) {
    panoFailed = false;
    building = build().catch(() => {
      building = null; // allow a retry on the next stage load
      panoFailed = true;
    });
  }
  return building;
}

/** iPhone memory: Stage 3-1 is over, drop the stitched strip (only once it was built; ensurePanorama builds it again). */
export function releasePanorama(): void {
  if (!strip) return;
  strip = null;
  building = null;
  wisps = null;
}

export function panoramaReady(): boolean {
  return strip !== null;
}

/** Draw the looping panorama to fill (0,0,w,h), `scrollPx` screen pixels into the loop; fitted to the height. */
export function drawPanorama(ctx: CanvasRenderingContext2D, scrollPx: number, w: number, h: number): boolean {
  const c = strip;
  if (!c) return false;
  const sw = c.width;
  const sh = c.height;
  const k = h / sh; // screen px per loop px
  let pos = ((scrollPx / k) % sw + sw) % sw; // loop-space left edge of the view
  let left = w / k;
  let dx = 0;
  let guard = 0;
  while (left > 0.5 && guard++ < 6) {
    const span = Math.min(left, sw - pos);
    const dw = span * k;
    ctx.drawImage(c, pos, 0, span, sh, dx, 0, dw + 0.5, h);
    dx += dw;
    left -= span;
    pos = 0;
  }
  return true;
}

/** for diagnostics */
export function panoramaInfo(): { w: number; h: number; scale: number } | null {
  return strip ? { w: strip.width, h: strip.height, scale: stripScale } : null;
}

let wisps: HTMLCanvasElement | null = null;

/** Pre-baked, seamlessly tiling band of thin high-altitude cirrus streaks (white; draw at low alpha). */
export function wispLayer(): HTMLCanvasElement {
  if (wisps) return wisps;
  const tw = 2048;
  const th = 512;
  const c = mk(tw, th);
  const g = c.getContext('2d');
  if (g) {
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 46; i++) {
      const cx = rnd() * tw;
      const cy = th * (0.08 + rnd() * 0.84);
      const len = 220 + rnd() * 520;
      const thick = 6 + rnd() * 18;
      const tilt = (rnd() - 0.5) * 0.12;
      for (const ox of [-tw, 0, tw]) {
        // draw wrapped copies so the tile repeats with no seam
        if (cx + ox + len < 0 || cx + ox - len > tw) continue;
        g.save();
        g.translate(cx + ox, cy);
        g.rotate(tilt);
        g.scale(len / thick, 1);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, thick);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)');
        gr.addColorStop(0.5, 'rgba(255,255,255,0.45)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(-thick, -thick, thick * 2, thick * 2);
        g.restore();
      }
    }
  }
  wisps = c;
  return c;
}
