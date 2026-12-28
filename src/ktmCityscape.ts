/**
 * Stage 1-1: the crowded Kathmandu valley behind the street, as two baked, endlessly repeating strips of houses.
 *
 * - far: tall, hazy rows behind the landmarks (Dharahara, the stupas, Pashupatinath...);
 * - near: lower rooftops packed without gaps IN FRONT of the landmarks' bases, so every temple stands among
 *   houses instead of floating above the street.
 *
 * Every house is different: width, storeys, paint (old brick, cream, the pinks / blues / mint of new Kathmandu,
 * bare concrete), roof (flat with a black water tank or a stair hut, tiled, a small temple top), lit windows,
 * balconies and prayer flags. Each strip is drawn once into a canvas (seeded, so it never changes) and scrolled.
 */
import { onCanvasCacheReset } from './canvasReset';

type Layer = 'far' | 'near';
interface LayerSpec {
  seed: number;
  w: number;
  h: number;
  minH: number;
  maxH: number;
  minW: number;
  maxW: number;
  storey: number;
  /** dusk haze laid over the paint (windows glow through it) */
  haze: string;
  /** a second, taller and darker row behind the first */
  backRow: boolean;
}
const SPEC: Record<Layer, LayerSpec> = {
  // storeys on the same scale as the landmarks (a floor of Ghantaghar is about 30 px): houses of 3-6 floors far
  // away, 2-4 floors on the nearer rooftops
  far: { seed: 7, w: 4096, h: 240, minH: 70, maxH: 136, minW: 54, maxW: 118, storey: 22, haze: 'rgba(74, 44, 86, 0.7)', backRow: true },
  near: { seed: 23, w: 4096, h: 190, minH: 58, maxH: 112, minW: 66, maxW: 140, storey: 26, haze: 'rgba(58, 34, 66, 0.36)', backRow: false },
};
/** parallax: the far rows move with the valley, the near rooftops a little faster than the landmarks (0.36-0.4) */
const RATE: Record<Layer, number> = { far: 0.22, near: 0.47 };

const PAINT = [
  '#8a4a35', '#9c5a3c', '#7a3f2e', // old brick
  '#d8c9a8', '#e6dcc4', '#cbb994', // cream / lime plaster
  '#d99aa5', '#e3b4b9', // pink
  '#8fb2cf', '#a9c6dc', // sky blue
  '#9fcbb0', // mint
  '#d9b45a', '#e0c372', // mustard
  '#9a9a96', '#b3b1aa', '#86837d', // bare / grey concrete
  '#efece4', // white
];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

interface Lights {
  x: number;
  y: number;
  w: number;
  h: number;
  c: string;
}

/** one house, feet on `ground`; returns the windows to light after the haze */
function house(g: CanvasRenderingContext2D, x: number, ground: number, w: number, h: number, sp: LayerSpec, r: () => number, dark: number, lights: Lights[]): void {
  const paint = PAINT[Math.floor(r() * PAINT.length)];
  const top = ground - h;
  /** roof details grow with the storey height */
  const u = sp.storey / 12;
  g.fillStyle = shade(paint, dark);
  g.fillRect(x, top, w, h);
  // the side wall that catches no sun
  const side = Math.round(w * (0.12 + r() * 0.12));
  g.fillStyle = shade(paint, dark * 0.72);
  g.fillRect(x + w - side, top, side, h);
  // storey bands / slab edges
  const storey = sp.storey * (0.9 + r() * 0.25);
  const floors = Math.max(1, Math.floor((h - 4) / storey));
  g.fillStyle = shade(paint, dark * 0.8);
  for (let f = 1; f < floors; f++) g.fillRect(x, Math.round(ground - f * storey), w - side, 1);
  // windows: a grid per storey, some lit
  const cols = Math.max(1, Math.floor((w - side - 4) / (sp.storey * 0.85)));
  const ww = Math.max(2, Math.round(sp.storey * 0.4));
  const wh = Math.max(3, Math.round(storey * 0.5));
  const gap = (w - side - cols * ww) / (cols + 1);
  for (let f = 0; f < floors; f++) {
    const wy = Math.round(ground - (f + 1) * storey + storey * 0.25);
    if (wy < top + 2) continue;
    const shopFloor = f === 0 && r() < 0.55;
    if (shopFloor) {
      // a shutter / lit shopfront on the ground floor
      const lit = r() < 0.6;
      const sx = x + gap;
      const sw = w - side - gap * 2;
      g.fillStyle = lit ? '#3a2a1c' : shade('#5c6066', dark);
      g.fillRect(sx, wy, sw, Math.round(storey * 0.68));
      if (lit) lights.push({ x: sx + 1, y: wy + 1, w: sw - 2, h: Math.round(storey * 0.68) - 2, c: r() < 0.5 ? 'rgba(255, 196, 92, 0.85)' : 'rgba(255, 232, 170, 0.8)' });
      continue;
    }
    for (let c = 0; c < cols; c++) {
      const wx = Math.round(x + gap + c * (ww + gap));
      g.fillStyle = shade('#2a1d24', 1);
      g.fillRect(wx, wy, ww, wh);
      const v = r();
      if (v < 0.36) lights.push({ x: wx, y: wy, w: ww, h: wh, c: v < 0.05 ? 'rgba(150, 200, 255, 0.85)' : v < 0.2 ? 'rgba(255, 200, 110, 0.9)' : 'rgba(255, 226, 160, 0.75)' });
    }
    // a balcony rail now and then
    if (f > 0 && r() < 0.18) {
      g.fillStyle = shade('#3b2b2b', dark);
      g.fillRect(x - 1, wy + wh + 1, w - side + 2, 2 * u);
    }
  }
  // roof
  const kind = r();
  if (kind < 0.42) {
    // flat roof: parapet, often a black water tank, sometimes rebar left for the next storey
    g.fillStyle = shade(paint, dark * 0.85);
    g.fillRect(x - 1, top - 2 * u, w + 2, 2 * u);
    if (r() < 0.7) {
      const tw = Math.max(5 * u, Math.min(w * 0.22, 12 * u));
      const tx = x + Math.round(r() * (w - tw));
      g.fillStyle = '#16131a';
      g.fillRect(tx, top - tw - 2 * u, tw, tw);
      g.fillRect(tx - u, top - tw - 3 * u, tw + 2 * u, 2 * u);
    }
    if (r() < 0.3) {
      g.fillStyle = shade('#4a4040', dark);
      for (let k = 0; k < 4; k++) g.fillRect(x + 2 + k * Math.max(3, Math.floor(w / 5)), top - 6 * u, Math.max(1, u * 0.6), 4 * u);
    }
  } else if (kind < 0.62) {
    // stair hut on the roof
    const hw = Math.max(8, Math.round(w * 0.35));
    const hx = x + Math.round(r() * (w - hw));
    g.fillStyle = shade(paint, dark * 0.9);
    g.fillRect(hx, top - 9 * u, hw, 9 * u);
    g.fillStyle = shade(paint, dark * 0.7);
    g.fillRect(hx - u, top - 10 * u, hw + 2 * u, 2 * u);
    g.fillStyle = shade(paint, dark * 0.85);
    g.fillRect(x - 1, top - 2 * u, w + 2, 2 * u);
  } else if (kind < 0.9) {
    // tiled roof (old Newari houses)
    const over = 3 * u;
    const rise = Math.round((6 + r() * 6) * u);
    g.fillStyle = shade('#7a3426', dark);
    g.beginPath();
    g.moveTo(x - over, top);
    g.lineTo(x + w * 0.2, top - rise);
    g.lineTo(x + w * 0.8, top - rise);
    g.lineTo(x + w + over, top);
    g.closePath();
    g.fill();
    g.fillStyle = shade('#4c2018', dark);
    g.fillRect(x - over, top, w + over * 2, 2 * u);
  } else {
    // a small temple top above the houses
    const tw = Math.max(12, Math.round(w * 0.7));
    const tx = x + (w - tw) / 2;
    g.fillStyle = shade('#6e2f22', dark);
    for (let tier = 0; tier < 3; tier++) {
      const tws = tw * (1 - tier * 0.28);
      const ty = top - tier * 7 * u;
      g.beginPath();
      g.moveTo(tx + (tw - tws) / 2 - 3 * u, ty);
      g.lineTo(tx + tw / 2, ty - 8 * u);
      g.lineTo(tx + (tw + tws) / 2 + 3 * u, ty);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#c9a035';
    g.fillRect(tx + tw / 2 - u, top - 30 * u, 2 * u, 9 * u);
  }
}

function bake(layer: Layer): HTMLCanvasElement {
  const sp = SPEC[layer];
  const c = document.createElement('canvas');
  c.width = sp.w;
  c.height = sp.h;
  const g = c.getContext('2d');
  if (!g) return c;
  const r = rng(sp.seed);
  const ground = sp.h;
  const lights: Lights[] = [];
  const row = (minH: number, maxH: number, dark: number, startX: number) => {
    let x = startX;
    // houses that run past the right edge are drawn again at the left, so the strip repeats without a seam
    while (x < sp.w) {
      const w = Math.round(sp.minW + r() * (sp.maxW - sp.minW));
      const tall = r();
      const h = Math.round(minH + Math.pow(tall, 1.6) * (maxH - minH));
      const seed = Math.floor(r() * 1e9);
      for (const ox of x + w > sp.w ? [0, -sp.w] : [0]) house(g, x + ox, ground, w, h, sp, rng(seed), dark, lights);
      x += w - Math.floor(r() * 10); // packed close, a little overlapping
    }
  };
  if (sp.backRow) row(sp.minH + 18, sp.maxH + 26, 0.62, -20);
  const backLights = lights.length;
  row(sp.minH, sp.maxH, 1, 0);
  // haze of the evening over the paint; the windows glow through it
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = sp.haze;
  g.fillRect(0, 0, sp.w, sp.h);
  const fade = g.createLinearGradient(0, 0, 0, sp.h);
  fade.addColorStop(0, 'rgba(120, 70, 110, 0.18)');
  fade.addColorStop(1, 'rgba(40, 24, 48, 0.35)');
  g.fillStyle = fade;
  g.fillRect(0, 0, sp.w, sp.h);
  g.globalCompositeOperation = 'source-over';
  lights.forEach((l, i) => {
    g.globalAlpha = i < backLights ? 0.55 : layer === 'far' ? 0.75 : 0.9;
    g.fillStyle = l.c;
    g.fillRect(l.x, l.y, l.w, l.h);
  });
  g.globalAlpha = 1;
  // strings of prayer flags between near rooftops
  if (layer === 'near') {
    const fr = rng(sp.seed + 1);
    const cols = ['#2563eb', '#f8fafc', '#dc2626', '#16a34a', '#facc15'];
    for (let fx = 40; fx < sp.w - 160; fx += 260 + Math.floor(fr() * 220)) {
      const span = 90 + fr() * 70;
      const y0 = ground - 90 - fr() * 20;
      const y1 = ground - 90 - fr() * 20;
      g.strokeStyle = 'rgba(40, 30, 40, 0.6)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(fx, y0);
      g.quadraticCurveTo(fx + span / 2, Math.max(y0, y1) + 12, fx + span, y1);
      g.stroke();
      for (let k = 1; k < 14; k++) {
        const t = k / 14;
        const px = fx + span * t;
        const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (Math.max(y0, y1) + 12) + t * t * y1;
        g.fillStyle = cols[k % cols.length];
        g.globalAlpha = 0.75;
        g.fillRect(px - 1.5, py, 3, 4);
      }
      g.globalAlpha = 1;
    }
  }
  return c;
}

const strips: Partial<Record<Layer, HTMLCanvasElement>> = {};
onCanvasCacheReset(() => {
  delete strips.far;
  delete strips.near;
});

/** Draw one layer with its feet on `ground` (screen y), scrolled for the camera. */
export function drawKtmCity(ctx: CanvasRenderingContext2D, layer: Layer, cameraX: number, viewW: number, ground: number): void {
  let s = strips[layer];
  if (!s) {
    s = bake(layer);
    strips[layer] = s;
  }
  const w = s.width;
  const off = -((((cameraX * RATE[layer]) % w) + w) % w);
  for (let x = off; x < viewW; x += w) ctx.drawImage(s, Math.round(x), Math.round(ground - s.height));
}
