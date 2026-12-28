/**
 * Narayanhiti Palace, the end of stage 1-1 and the place of its boss fight (public/textures/narayanhiti.webp, cut by
 * scratch/make_palace.mjs from three painted sheets).
 *
 * Its parts stand at different distances and are seen in perspective: what is `z` px behind the front wings is drawn
 * D / (D + z) times as large, around the point in the middle of the screen at the height of the eyes. So the wings, the
 * main wall, the upper floors and the towers slide past each other while the street scrolls, and every part that sticks
 * out shows its side. In the boss fight the camera stands exactly in front of the middle.
 *
 * The building is painted into a layer of its own only when the camera has moved; that layer also hides the news
 * helicopter that crashes behind the palace.
 */
import { onCanvasCacheReset } from './canvasReset';
import { stampAdditiveGlow } from './sprites';
import { getPreloadedImage } from './texturePreload';

export const PALACE_URL = '/textures/narayanhiti.webp';
/** its middle on the street */
export const PALACE_X = 8800;
/** half its width, with the fence */
export const PALACE_HALF = 770;

type Rect = readonly [x: number, y: number, w: number, h: number];
const R = {
  upper: [2, 2, 1406, 214],
  main: [2, 220, 2267, 215],
  wingL: [2, 439, 453, 168],
  wingR: [459, 439, 453, 168],
  stairs: [916, 439, 391, 57],
  tower: [1311, 439, 265, 560],
  towerSide: [1580, 439, 265, 560],
  obelisk: [1849, 439, 186, 533],
  obeliskSide: [2039, 439, 186, 533],
  wingSide: [2, 1003, 293, 192],
  endWall: [299, 1003, 244, 165],
  endRoof: [547, 1003, 196, 41],
  pillar: [747, 1003, 71, 204],
  fence: [822, 1003, 171, 130],
  fountain: [997, 1003, 214, 179],
  urn: [1215, 1003, 81, 140],
  tree: [1300, 1003, 81, 176],
  stand: [1385, 1003, 68, 201],
  ease: [1457, 1003, 70, 201],
  salute: [1531, 1003, 83, 201],
  march: [1618, 1003, 104, 212],
} as const satisfies Record<string, Rect>;

const D = 1150;
const EYES = 70;
/** picture px per game px, for the building */
const PIC = 1.5;
const Z_MAIN = 80;
const Z_UPPER = 128;
const Z_TOWER = 150;
const Z_OBELISK = 300;
/** heights above the street */
const PARAPET = 133;
const TERRACE = 112;
const TOWER_H = 360;
const WING = { in: 166, out: 467 };
const OBELISK_X = 345;

const depth = (z: number) => D / (D + z);

/** Half width of the towers down their pictures: [line, half width], in units of the painted sheet. */
type Profile = ReadonlyArray<readonly [number, number]>;
// prettier-ignore
const TOWER: Profile = [[26, 1], [34, 3], [75, 10], [88, 18], [90, 36], [114, 88], [124, 92], [126, 72], [158, 55], [168, 56], [170, 64], [206, 146], [216, 146], [217, 128], [290, 100], [292, 101], [676, 101], [677, 106], [686, 108]];
// prettier-ignore
const OBELISK: Profile = [[58, 1], [92, 9], [93, 23], [107, 23], [108, 30], [160, 34], [162, 37], [254, 39], [255, 43], [352, 46], [353, 53], [424, 54], [426, 64], [480, 64], [482, 71], [520, 71], [522, 80], [545, 80], [547, 88], [666, 88], [667, 108], [686, 108]];

interface Strip { a: number; b: number; r: number; ra: number; rb: number; gap: number; eave: boolean }
/** Cuts a tower into flat strips, thin where its width changes, and sorts them from the farthest to the nearest. */
export function towerStrips(p: Profile, unit: number): Strip[] {
  const out: Strip[] = [];
  let above = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const [y0, r0] = p[i];
    const [y1, r1] = p[i + 1];
    const n = Math.max(1, Math.ceil(((y1 - y0) * unit) / (Math.abs(r1 - r0) > 4 ? 2.5 : 20)));
    for (let j = 0; j < n; j++) {
      const r = r0 + ((r1 - r0) * (j + 0.5)) / n;
      // where the wall below steps back under this strip, its lower edge has to reach down to it
      if (out.length && above - r > 4) out[out.length - 1].gap = above - r;
      out.push({ a: y0 + ((y1 - y0) * j) / n, b: y0 + ((y1 - y0) * (j + 1)) / n, r, ra: r0 + ((r1 - r0) * j) / n, rb: r0 + ((r1 - r0) * (j + 1)) / n, gap: 0, eave: false });
      above = r;
    }
  }
  // the edge of a roof: the wide lines just above such a step
  for (const e of out.filter((s) => s.gap > 0)) for (const s of out) if (s.a > e.a - 22 && s.a <= e.a && s.r > e.r - 14) s.eave = true;
  return out.sort((s, t) => s.r - t.r);
}
const TOWER_U = TOWER_H / 660;
const OBELISK_U = 0.55;
const TOWER_STRIPS = towerStrips(TOWER, TOWER_U);
const OBELISK_STRIPS = towerStrips(OBELISK, OBELISK_U);

/** Paints the building with its middle at cx on the screen. */
function paint(ctx: CanvasRenderingContext2D, img: CanvasImageSource, cx: number, ground: number, vx: number): void {
  const X = (off: number, k: number) => vx + (cx + off - vx) * k;
  const Y = (h: number, k: number) => ground - EYES - (h - EYES) * k;

  const plane = (r: Rect, off: number, bottom: number, z: number) => {
    const k = depth(z);
    const h = r[3] / PIC;
    ctx.drawImage(img, r[0], r[1], r[2], r[3], X(off, k), Y(bottom + h, k), (r[2] / PIC) * k, h * k);
  };
  /** a wall that runs away from us, from height h0 to h1, standing at x0 (and at x1 on its upper edge) */
  const side = (r: Rect, x0: number, x1: number, h0: number, h1: number, zn: number, zf: number) => {
    const n = Math.ceil((h1 - h0) / 14);
    const kn = depth(zn);
    const kf = depth(zf);
    for (let i = 0; i < n; i++) {
      const top = h0 + ((h1 - h0) * (i + 1)) / n;
      const low = h0 + ((h1 - h0) * i) / n;
      const at = x0 + ((x1 - x0) * (i + 0.5)) / n;
      quad(r, r[1] + (r[3] * (n - 1 - i)) / n, r[3] / n, at, top, low, kn, kf);
    }
  };
  const quad = (r: Rect, sy: number, sh: number, at: number, top: number, low: number, kn: number, kf: number) => {
    const a = X(at, kn);
    const b = X(at, kf);
    if (Math.abs(b - a) < 0.3) return;
    ctx.save();
    ctx.transform(b - a, Y(top, kf) - Y(top, kn), 0, Y(low, kn) - Y(top, kn) + 0.8, a, Y(top, kn));
    ctx.drawImage(img, r[0], sy, r[2], sh, 0, 0, 1, 1);
    ctx.restore();
  };
  /** which side of something with its edges at x0 and x1 can be seen: 1 = right, -1 = left */
  const facing = (x0: number, x1: number) => (cx + x1 < vx ? 1 : cx + x0 > vx ? -1 : 0);

  const tower = (front: Rect, flank: Rect, strips: Strip[], first: number, last: number, u: number, off: number, zc: number) => {
    const px = front[3] / (last - first);
    const mid = front[0] + front[2] / 2;
    for (const s of strips) {
      const r = s.r * u;
      const kn = depth(zc - r);
      const top = (last - s.a) * u;
      const low = (last - s.b) * u;
      const y = Y(top, kn);
      const drop = s.gap ? Math.max(0, low - EYES) * (kn - depth(zc - r + s.gap * u)) + 0.5 : 0;
      const sy = front[1] + (s.a - first) * px;
      const sh = (s.b - s.a) * px;
      const dir = r > 5 ? facing(off - r, off + r) : 0;
      if (dir) {
        // the flank between its upper and its lower edge, which leans outwards on a roof
        const edge = (q: number, h: number): [number, number] => [X(off + dir * q * u, depth(zc - q * u)), Y(h, depth(zc - q * u))];
        const [ax, ay] = edge(s.ra, top);
        const [bx, by] = edge(s.rb, low);
        const kf = depth(zc + r);
        ctx.save();
        ctx.transform(X(off + dir * r, kf) - X(off + dir * r, kn), Y(top, kf) - Y(top, kn), bx - ax, by - ay + drop, ax, ay);
        ctx.drawImage(img, flank[0] + flank[2] / 2 - s.r * px, sy, s.r * px * 2, sh, 0, 0, 1, 1 + 0.7 / Math.max(1, by - ay));
        ctx.restore();
      }
      // only the edges of the roofs reach out over the corners
      const half = Math.min(front[2] / 2 / px, s.r + (s.eave ? 12 : 3));
      ctx.drawImage(img, mid - half * px, sy, half * px * 2, sh, X(off - half * u, kn), y, half * u * 2 * kn, Y(low, kn) - y + drop + 0.7);
    }
  };

  ctx.imageSmoothingEnabled = true;
  tower(R.obelisk, R.obeliskSide, OBELISK_STRIPS, 58, 686, OBELISK_U, OBELISK_X, Z_OBELISK);
  plane(R.upper, -468.4, 103, Z_UPPER);
  tower(R.tower, R.towerSide, TOWER_STRIPS, 26, 686, TOWER_U, 0, Z_TOWER);
  // the paved court in front of the main wall
  ctx.fillStyle = '#4a3a3c';
  ctx.fillRect(X(-752, 1), ground - 5, 1504, 5);
  // far ends of the low houses left and right
  const end = facing(-742, 742);
  if (end) {
    side(R.endWall, end * 742, end * 742, 0, 56, Z_MAIN, Z_MAIN + 120);
    side(R.endWall, end * 698, end * 698, 74, 86, Z_MAIN + 15, Z_MAIN + 105);
    side(R.endRoof, end * 755, end * 715, 55, 76, Z_MAIN, Z_MAIN + 120);
    side(R.endRoof, end * 713, end * 662, 85, 113, Z_MAIN + 10, Z_MAIN + 110);
  }
  plane(R.main, -755.2, 0, Z_MAIN);
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -WING.out : WING.in;
    const x1 = s < 0 ? -WING.in : WING.out;
    const dir = facing(x0, x1);
    if (dir) side(R.wingSide, dir > 0 ? x1 : x0, dir > 0 ? x1 : x0, 0, TERRACE, 0, Z_MAIN);
    plane(s < 0 ? R.wingL : R.wingR, s < 0 ? -466.9 : 165.2, 0, 0);
  }
  // the staircase leads from the street up to the door
  const k = depth(Z_MAIN);
  const [sx, sy, sw, sh] = R.stairs;
  const steps = 12;
  for (let i = 0; i < steps; i++) {
    const q0 = 1 + ((k - 1) * (steps - i)) / steps;
    const q1 = 1 + ((k - 1) * (steps - i - 1)) / steps;
    const y0 = Y((sh / PIC) * (1 - i / steps), q0);
    const y1 = Y((sh / PIC) * (1 - (i + 1) / steps), q1);
    ctx.drawImage(img, sx, sy + (sh * i) / steps, sw, sh / steps, X(-130.5, q0), y0, (sw / PIC) * q0, y1 - y0 + 0.7);
  }
}

let layer: { c: HTMLCanvasElement; g: CanvasRenderingContext2D; key: string } | null = null;
onCanvasCacheReset(() => (layer = null));

export interface PalaceLayer {
  img: CanvasImageSource;
  x: number;
  y: number;
  w: number;
  h: number;
  /** the middle of the palace and of its roofs on the screen */
  cx: number;
  roofY: number;
}

/** The painted building as it looks from here; null while its picture is not there yet, or out of sight. */
export function getPalaceLayer(cameraX: number, ground: number, viewW: number): PalaceLayer | null {
  const img = getPreloadedImage(PALACE_URL);
  const cx = PALACE_X - cameraX;
  if (!img || cx < -PALACE_HALF || cx > viewW + PALACE_HALF) return null;
  const w = Math.ceil(viewW);
  const h = Math.ceil(ground) + 1;
  if (!layer || layer.c.width !== w || layer.c.height !== h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) return null;
    layer = { c, g, key: '' };
  }
  const key = `${Math.round(cx * 4)}|${ground}`;
  if (layer.key !== key) {
    layer.key = key;
    layer.g.clearRect(0, 0, w, h);
    paint(layer.g, img, cx, ground, viewW / 2);
  }
  return { img: layer.c, x: 0, y: 0, w, h, cx, roofY: ground - 190 };
}

type FlagPainter = (x: number, y: number, pole: number) => void;

/** The palace with its forecourt. False while the picture is not there yet. */
export function drawPalace(ctx: CanvasRenderingContext2D, cameraX: number, ground: number, viewW: number, time: number, flag: FlagPainter): boolean {
  const img = getPreloadedImage(PALACE_URL);
  const l = getPalaceLayer(cameraX, ground, viewW);
  if (!img) return false;
  if (!l) return true;
  const { cx } = l;
  const vx = viewW / 2;
  const at = (off: number, h: number, z: number): [number, number] => [vx + (cx + off - vx) * depth(z), ground - EYES - (h - EYES) * depth(z)];
  const seen = (x: number, m: number) => x > -m && x < viewW + m;

  const [fx, fy] = at(0, TOWER_H - 6, Z_TOWER);
  flag(fx, fy - 40, 42);
  ctx.drawImage(l.img, 0, 0);

  // ---- light
  const glow = (off: number, h: number, z: number, rx: number, ry: number, a: number) => {
    const [x, y] = at(off, h, z);
    if (seen(x, rx)) stampAdditiveGlow(ctx, 'amber', x, y, rx, ry, a);
  };
  const breathe = 0.5 + 0.5 * Math.sin(time * 1.3);
  glow(0, 170, 90, 26, 66, 0.16 + 0.12 * breathe); // the great window
  glow(0, 70, 80, 70, 46, 0.17 + 0.05 * breathe); // the door
  for (const s of [-1, 1]) {
    const f = 0.42 + 0.1 * Math.sin(time * 9 + s) * Math.sin(time * 5.3 + s * 2);
    glow(s * 62, 81, 78, 20, 22, f); // lanterns of the porch
    glow(s * 200, 14, 0, 46, 88, 0.2); // lamps in the ground light the wings
    glow(s * 316, 14, 0, 62, 96, 0.22);
    glow(s * 432, 14, 0, 46, 88, 0.2);
    glow(s * 40, 262, 90, 34, 26, 0.14); // under the roof of the tower
  }
  // strings of small bulbs along the edges
  ctx.fillStyle = '#ffe9a8';
  const bulbs = (x0: number, x1: number, h: number, z: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(x0 + ((x1 - x0) * i) / n, h, z);
      if (!seen(x, 4)) continue;
      ctx.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(time * 2.4 + i * 1.9 + h));
      ctx.fillRect(x - 1, y - 1, 2.2, 2.2);
    }
  };
  bulbs(-WING.out, -WING.in, TERRACE - 7, 0, 24);
  bulbs(WING.in, WING.out, TERRACE - 7, 0, 24);
  bulbs(-WING.in + 6, WING.in - 6, PARAPET - 7, Z_MAIN, 26);
  bulbs(-740, -474, 56, Z_MAIN, 20);
  bulbs(474, 740, 56, Z_MAIN, 20);
  bulbs(-80, 80, 259, 70, 14);
  ctx.globalAlpha = 1;

  for (const s of [-1, 1]) {
    const [x, y] = at(s * 316, TERRACE, 10);
    if (seen(x, 60)) flag(x, y - 44, 46);
  }
  drawPigeons(ctx, at, time);

  // ---- the forecourt, on the street's edge
  const foot = ground + 3;
  const put = (r: Rect, off: number, scale: number, flip = false) => {
    const x = cx + off;
    const w = (r[2] / 0.504) * scale;
    const h = (r[3] / 0.504) * scale;
    if (!seen(x, w)) return;
    if (flip) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, r[0], r[1], r[2], r[3], -w / 2, foot - h, w, h);
      ctx.restore();
    } else ctx.drawImage(img, r[0], r[1], r[2], r[3], x - w / 2, foot - h, w, h);
  };
  ctx.fillStyle = 'rgba(18, 10, 18, 0.4)';
  for (const s of [-1, 1]) for (const [off, w] of [[148, 30], [181, 24], [216, 36], [316, 108], [386, 24], [426, 36], [484, 40]]) {
    ctx.beginPath();
    ctx.ellipse(cx + s * off, foot, w / 2 + 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of [-1, 1]) {
    drawMarchingGuard(ctx, img, cx, s, foot - 1, time, seen);
    for (let i = 0; i < 3; i++) put(R.fence, s * (542 + i * 81.6), 0.24);
    put(R.pillar, s * 484, 0.27, s < 0);
    put(R.pillar, s * 752, 0.27, s < 0);
    put(R.tree, s * 216, 0.24, s < 0);
    put(R.tree, s * 426, 0.24, s > 0);
    put(R.urn, s * 148, 0.19, s < 0);
    put(R.fountain, s * 316, 0.25);
    if (seen(cx + s * 316, 70)) drawWater(ctx, cx + s * 316, foot, 0.25, time + s);
    // the guards at the stairs salute now and then, one after the other
    const salutes = (time + (s > 0 ? 0.5 : 0)) % 9 < 2.4;
    put(salutes ? R.salute : R.stand, s * 181 - (salutes ? 2.5 : 0), 0.168);
    put(R.ease, s * 386, 0.168);
    const lamp = 0.5 + 0.06 * Math.sin(time * 7 + s);
    for (const off of [484, 752]) stampAdditiveGlow(ctx, 'amber', cx + s * off, foot - 53, 30, 34, lamp);
  }
  return true;
}

/** Up and down behind the fence, shouldering the rifle. */
function drawMarchingGuard(ctx: CanvasRenderingContext2D, img: CanvasImageSource, cx: number, s: number, foot: number, time: number, seen: (x: number, m: number) => boolean): void {
  const span = 190;
  const pace = 26;
  const u = (time * pace + (s > 0 ? 70 : 0)) % (span * 2);
  const x = cx + s * 520 + s * (u < span ? u : span * 2 - u);
  if (!seen(x, 40)) return;
  const dir = (u < span ? 1 : -1) * s;
  const [rx, ry, rw, rh] = R.march;
  const k = 0.168 / 0.504;
  const hip = 0.605;
  const phase = time * 4.4;
  ctx.save();
  ctx.translate(x, foot - Math.abs(Math.sin(phase)) * 1.4);
  ctx.scale(dir * k, k);
  // the legs close and open at every step
  const open = 0.3 + 0.7 * Math.abs(Math.cos(phase));
  ctx.drawImage(img, rx, ry + rh * hip, rw, rh * (1 - hip), -rw * 0.524 * open, -rh * (1 - hip), rw * open, rh * (1 - hip));
  ctx.drawImage(img, rx, ry, rw, rh * hip + 1, -rw * 0.524, -rh, rw, rh * hip + 1);
  ctx.restore();
}

/** Running water of a fountain: the jet on top, and what falls from bowl to bowl. */
function drawWater(ctx: CanvasRenderingContext2D, x: number, foot: number, k: number, time: number): void {
  ctx.save();
  ctx.translate(x, foot);
  ctx.scale(k * 1.0, k);
  ctx.lineCap = 'round';
  // heights above the foot in units of the painted sheet
  const drop = (x0: number, h0: number, x1: number, h1: number, up: number, u: number, width: number) => {
    const p = (v: number): [number, number] => [x0 + (x1 - x0) * v, -(h0 + (h1 - h0) * v * v + up * 4 * v * (1 - v))];
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...p(u));
    ctx.lineTo(...p(Math.min(1, u + 0.13)));
    ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(214, 238, 255, 0.72)';
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    drop(0, 352, Math.cos(a) * 42, 300, 46 + (i % 3) * 10, (time * 0.95 + i / 18) % 1, 5);
  }
  ctx.strokeStyle = 'rgba(200, 228, 250, 0.55)';
  for (let i = 0; i < 14; i++) {
    const e = (i / 13) * 2 - 1;
    drop(e * 48, 302, e * 66, 238, 3, (time * 1.5 + i * 0.37) % 1, 5);
  }
  for (let i = 0; i < 22; i++) {
    const e = (i / 21) * 2 - 1;
    drop(e * 90, 228, e * 118, 92, 6, (time * 1.15 + i * 0.41) % 1, 5);
  }
  ctx.strokeStyle = 'rgba(230, 246, 255, 0.4)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const u = (time * 0.6 + i / 3) % 1;
    ctx.globalAlpha = 1 - u;
    ctx.beginPath();
    ctx.ellipse(0, -92, 92 + u * 66, 11 + u * 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** A flock that sits on one wing, and now and then flies across to the other. */
function drawPigeons(ctx: CanvasRenderingContext2D, at: (off: number, h: number, z: number) => [number, number], time: number): void {
  const cycle = 15;
  const n = Math.floor(time / cycle);
  const t = time % cycle;
  for (let i = 0; i < 9; i++) {
    const u = Math.max(0, Math.min(1, (t - 9.2 - i * 0.13) / 4.6));
    const from = n % 2 ? 1 : -1;
    const seat = (s: number) => s * (205 + i * 27 + (i % 3) * 5);
    const e = u * u * (3 - 2 * u);
    const off = seat(from) + (seat(-from) - seat(from)) * e;
    const [x, y] = at(off, TERRACE + 1 + Math.sin(Math.PI * e) * (105 + (i % 4) * 16), 4);
    ctx.fillStyle = i % 3 ? '#4b5263' : '#c9ccd6';
    const dir = u > 0 && u < 1 ? -from : i % 2 ? 1 : -1;
    const peck = u === 0 && Math.sin(time * 1.7 + i * 2.6) > 0.75 ? 1.6 : 0;
    ctx.beginPath();
    ctx.ellipse(x, y - 2.6, 3.8, 2.1, -0.25 * dir, 0, Math.PI * 2);
    ctx.ellipse(x + dir * 3.4, y - 5 + peck, 1.5, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (u > 0 && u < 1) {
      const flap = Math.sin(time * 26 + i * 1.4) * 7;
      ctx.beginPath();
      ctx.moveTo(x - 2.5, y - 3);
      ctx.lineTo(x - dir * 1.5, y - 3 - flap);
      ctx.lineTo(x + 2.5, y - 3);
      ctx.fill();
    }
  }
}
