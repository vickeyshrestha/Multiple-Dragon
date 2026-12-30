// Pokhara's Bat Cave (Chamero Gufa): a painted limestone cave mouth, its signboard and the fruit bats that live
// there, all cut from one atlas. Drawn behind the lakeside shops, so the rock reads as hillside between them.
import { getPreloadedImage } from './texturePreload';

export const BAT_CAVE_URL = '/textures/bat_cave.webp';

type Rect = readonly [number, number, number, number];
const R = {
  caveA: [0, 0, 1000, 627],
  caveB: [1004, 0, 860, 681],
  sign: [0, 685, 300, 229],
} as const satisfies Record<string, Rect>;
const FLY: readonly Rect[] = [
  [304, 685, 140, 163], [448, 685, 140, 143], [592, 685, 140, 106],
  [736, 685, 140, 129], [880, 685, 140, 146], [1024, 685, 140, 85],
];
/** each flying frame's nose, so the body stays put while the wings beat */
const FLY_NOSE: readonly (readonly [number, number])[] = [[140, 141], [140, 121], [128, 89], [136, 30], [138, 30], [138, 60]];
const HANG: readonly Rect[] = [[1168, 685, 52, 120], [1224, 685, 65, 120], [1293, 685, 76, 120], [1373, 685, 52, 120]];

interface CaveSpec {
  rect: Rect;
  /** drawn width in game px (a hero fits the mouth) */
  w: number;
  /** mouth centre and top, as fractions of the picture */
  mouthX: number;
  mouthTop: number;
  mouthW: number;
  /** signboard centre, relative to the mouth centre */
  signDx: number;
}
const CAVES: readonly CaveSpec[] = [
  { rect: R.caveA, w: 480, mouthX: 0.44, mouthTop: 0.37, mouthW: 0.22, signDx: 104 }, // sides taper into the hillside
  { rect: R.caveB, w: 440, mouthX: 0.49, mouthTop: 0.49, mouthW: 0.24, signDx: 95 },
];

/** how far the painted cave reaches either side of its centre */
export function batCaveHalfWidth(variant: number): number {
  return CAVES[variant % CAVES.length].w / 2;
}

const SIGN_W = 100;
const BAT_W = 34;
const HANG_H = 24;

function blit(ctx: CanvasRenderingContext2D, img: HTMLImageElement, r: Rect, x: number, y: number, w: number, h: number): void {
  ctx.drawImage(img, r[0], r[1], r[2], r[3], x, y, w, h);
}

/** the painted cave centred on `cx`, standing on `base`; false while the atlas is not loaded yet */
export function drawBatCaveArt(ctx: CanvasRenderingContext2D, variant: number, cx: number, base: number, time: number): boolean {
  const img = getPreloadedImage(BAT_CAVE_URL);
  if (!img) return false;
  const c = CAVES[variant % CAVES.length];
  const w = c.w;
  const h = (w * c.rect[3]) / c.rect[2];
  const left = cx - w / 2;
  const top = base + 2 - h;
  blit(ctx, img, c.rect, left, top, w, h);

  const mx = left + w * c.mouthX;
  const mTop = top + h * c.mouthTop;
  const mW = w * c.mouthW;

  // a pair of bats roosting under the lip of the mouth, twitching now and then
  for (let i = 0; i < 2; i++) {
    const f = HANG[Math.floor(time * 0.7 + i * 2.3) % 4 === 0 ? (Math.floor(time * 6) % 3) + 1 : i * 3];
    const hw = (HANG_H * f[2]) / f[3];
    const hx = mx + (i ? 0.32 : -0.3) * mW;
    ctx.save();
    ctx.translate(hx, mTop + 4);
    ctx.rotate(Math.sin(time * 1.3 + i * 2) * 0.06);
    blit(ctx, img, f, -hw / 2, 0, hw, HANG_H);
    ctx.restore();
  }

  // fruit bats circling out of the mouth
  for (let i = 0; i < 4; i++) {
    const p = time * 1.25 + i * 1.7;
    const bx = mx + Math.sin(p) * mW * 1.3;
    const by = mTop - 14 - i * 22 + Math.cos(p * 1.6 + i) * 16;
    const facing = Math.cos(p) >= 0 ? 1 : -1; // the way it is moving
    const k = Math.floor(time * 14 + i * 2) % FLY.length;
    const f = FLY[k];
    const s = BAT_W / f[2];
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(facing * s, s);
    blit(ctx, img, f, 40 - FLY_NOSE[k][0], -FLY_NOSE[k][1], f[2], f[3]); // pivot mid-body
    ctx.restore();
  }

  // the signboard on the path in front
  const sh = (SIGN_W * R.sign[3]) / R.sign[2];
  const sx = mx + c.signDx - SIGN_W / 2;
  const sy = base + 4 - sh;
  blit(ctx, img, R.sign, sx, sy, SIGN_W, sh);
  ctx.save();
  ctx.font = '7px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tx = sx + SIGN_W / 2;
  const ty = sy + sh * 0.36;
  ctx.fillStyle = 'rgba(20, 10, 5, 0.7)';
  ctx.fillText('CHAMERO', tx + 1, ty - 6 + 1);
  ctx.fillText('GUFA', tx + 1, ty + 6 + 1);
  ctx.fillStyle = '#f3e3c3';
  ctx.fillText('CHAMERO', tx, ty - 6);
  ctx.fillText('GUFA', tx, ty + 6);
  ctx.restore();
  return true;
}

/** Pokhara's fruit bats crossing the night outside the Stage 3-1 elevator's glass, behind the shaft: smaller and
 * dimmer the further off they are, sliding down past the window while the cabin rises. False until the atlas loads. */
export function drawBatFlock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, time: number, rideDist: number): boolean {
  const img = getPreloadedImage(BAT_CAVE_URL);
  if (!img) return false;
  for (let i = 0; i < 7; i++) {
    const depth = 0.45 + ((i * 37) % 11) / 20; // 0.45 .. 0.95
    const dir = i % 2 ? -1 : 1;
    const speed = 70 + depth * 70;
    const span = w + 120;
    const along = (((time * speed + i * 173) % span) + span) % span;
    const bx = dir > 0 ? x - 60 + along : x + w + 60 - along;
    const rangeY = h + 80;
    const down = (((i * 0.137 * rangeY + rideDist * 0.22 * depth) % rangeY) + rangeY) % rangeY;
    const by = y - 40 + down + Math.sin(time * 2.2 + i * 1.9) * 9;
    const k = Math.floor(time * (11 + depth * 5) + i * 2) % FLY.length;
    const f = FLY[k];
    const s = (BAT_W * depth) / f[2];
    ctx.save();
    ctx.globalAlpha = 0.55 + depth * 0.45;
    ctx.translate(bx, by);
    ctx.scale(dir * s, s);
    blit(ctx, img, f, 40 - FLY_NOSE[k][0], -FLY_NOSE[k][1], f[2], f[3]);
    ctx.restore();
  }
  return true;
}

/** `n` fruit bats looping around a roofline (centre cx, cy; radii rx, ry), each on its own orbit and speed, turned the
 * way it flies: the Bat Cave's colony out hunting over the neighbouring buildings. False until the atlas loads. */
export function drawBatsCircling(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, time: number, n: number, seed: number): boolean {
  const img = getPreloadedImage(BAT_CAVE_URL);
  if (!img) return false;
  for (let i = 0; i < n; i++) {
    const k0 = seed * 7 + i * 13;
    const depth = 0.75 + ((k0 * 37) % 11) / 40; // 0.75 .. 1.0
    const dir = (k0 % 2) * 2 - 1;
    const speed = (0.55 + ((k0 * 17) % 7) * 0.08) * dir;
    const a = time * speed + k0 * 0.9;
    const orx = rx * (0.6 + ((k0 * 5) % 9) / 20);
    const ory = ry * (0.7 + ((k0 * 3) % 7) / 15);
    const bx = cx + Math.cos(a) * orx;
    const by = cy + Math.sin(a) * ory + Math.sin(time * 4.1 + k0) * 5;
    const vx = -Math.sin(a) * speed; // the way it is heading
    const k = Math.floor(time * (13 + depth * 4) + k0) % FLY.length;
    const f = FLY[k];
    const s = (BAT_W * depth) / f[2];
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale((vx >= 0 ? 1 : -1) * s, s);
    blit(ctx, img, f, 40 - FLY_NOSE[k][0], -FLY_NOSE[k][1], f[2], f[3]);
    ctx.restore();
  }
  return true;
}
