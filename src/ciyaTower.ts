/**
 * The Ciya Cafe tower of stage 3-1 (public/textures/ciya_tower.webp, cut by scratch/make_ciya_tower.mjs): a painted
 * front with an open doorway, and a side wall that turns into view like those of the shops (see newariHouses.ts).
 * The game's own elevator cabin and doors are drawn first and show through the doorway.
 */
import { getPreloadedImage } from './texturePreload';

export const CIYA_TOWER_URL = '/textures/ciya_tower.webp';
/** The tower is drawn this much larger than it was measured: the heroes are 150 px tall and have to fit through the door. */
export const TOWER_SCALE = 1.5;
/** the doorway in game px, in the middle of the front, standing on the ground */
export const TOWER_DOOR = { w: 80 * TOWER_SCALE, h: 108 * TOWER_SCALE };
/** the middle of the neon name, above the ground */
export const TOWER_SIGN_Y = 214 * TOWER_SCALE;

// Everything below is measured at scale 1, where the picture holds two px per px.
const FRONT = { w: 829, h: 979, mid: 414 };
const SIDE_W = 128;
const WALL_X = 835;
const BAND_X = 969;
const HIGH = FRONT.h / 2;
/** half widths of the front: upper walls, ground floor walls, and all that sticks out */
const WALL_HALF = 169;
const FOOT_HALF = 178;
const FOOT_TOP = 111;
const EDGE = 205;
/** what goes round the corner: place in the picture, height above the ground, half width, and for roofs the slope inwards */
const BANDS = [
  { from: 203, high: 141, top: 182, half: 184.5, slope: 0 }, // tea terrace
  { from: 157, high: 40, top: 202, half: 204, slope: 32 }, // its roof
  { from: 42, high: 109, top: 440, half: 188, slope: 0 }, // gallery
  { from: 0, high: 36, top: 458, half: 201.5, slope: 30 }, // its roof
];
const DEPTH = 0.15;
/** in game px */
const SIDE_MAX = 80;
const SLICE = 5;
/** the side runs down towards the far end above the height of the eyes, and up below it */
const SLANT = 0.0013 * TOWER_SCALE;
const EYES = 60 / TOWER_SCALE;

/** Which side of the tower is seen (1 = right, -1 = left, 0 = none) and how wide it looks, in game px. */
export function towerSide(cx: number, viewW: number): { dir: -1 | 0 | 1; width: number } {
  const off = viewW / 2 - cx;
  const dist = Math.abs(off) - EDGE * TOWER_SCALE;
  if (dist <= 0) return { dir: 0, width: 0 };
  return { dir: off > 0 ? 1 : -1, width: Math.min(SIDE_MAX, dist * DEPTH) };
}

/** Draws the tower with its doorway at cx. False while the picture is not there yet. */
export function drawCiyaTower(ctx: CanvasRenderingContext2D, cx: number, ground: number, viewW: number, cabin: (left: number, top: number) => void): boolean {
  const img = getPreloadedImage(CIYA_TOWER_URL);
  if (!img) return false;
  ctx.save();
  ctx.beginPath(); // the street ends at the top of the screen, also while the camera comes down to it from the roof
  ctx.rect(-400, 0, viewW + 800, ground + 40);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  const { dir, width } = towerSide(cx, viewW);
  const s = width / TOWER_SCALE;
  if (s > 0.2) {
    ctx.save();
    ctx.translate(cx, ground);
    ctx.scale(dir * TOWER_SCALE, TOWER_SCALE);
    const n = Math.max(2, Math.ceil(width / SLICE));
    const wall = (x: number, from: number, to: number) => {
      const fall = (h: number, u: number) => -h + s * u * SLANT * (h - EYES);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const y = fall(to, u);
        ctx.drawImage(img, WALL_X + (i * SIDE_W) / n, (HIGH - to) * 2, SIDE_W / n, (to - from) * 2, x + (i * s) / n - 0.6, y, s / n + 0.9, fall(from, u) - y);
      }
    };
    wall(WALL_HALF, FOOT_TOP, HIGH);
    wall(FOOT_HALF, 0, FOOT_TOP);
    for (const b of BANDS) {
      const h = b.high / 2;
      ctx.save();
      // unit square: along the wall, and from its upper edge down; a roof starts at the front's own hip
      const hip = b.slope ? b.slope + s * 0.141 : 0;
      ctx.transform(s, s * SLANT * (b.top - h / 2 - EYES), hip, h, b.half - hip - 0.5, -b.top);
      ctx.drawImage(img, BAND_X, b.from, SIDE_W, b.high, 0, 0, 1, 1);
      ctx.restore();
    }
    ctx.restore();
  }
  cabin(cx - TOWER_DOOR.w / 2, ground - TOWER_DOOR.h);
  ctx.drawImage(img, 0, 0, FRONT.w, FRONT.h, cx - (FRONT.mid / 2) * TOWER_SCALE, ground - HIGH * TOWER_SCALE, (FRONT.w / 2) * TOWER_SCALE, HIGH * TOWER_SCALE);
  ctx.restore();
  return true;
}
