/**
 * The Newari shops of stage 1-1, put together from two painted pictures each: the front and the side wall
 * (public/textures/newari_houses.webp, cut by scratch/make_newari_houses.mjs).
 *
 * They are little boxes seen in perspective: the front keeps its place on the street, the far end of the house is drawn
 * nearer to the middle of the screen. So a house shows its right side while it is left of the middle, turns past as the
 * street scrolls, and then shows its left side. All of it is plain picture drawing, about 20 small pieces per house.
 */
import { getPreloadedImage } from './texturePreload';

export const NEWARI_HOUSES_URL = '/textures/newari_houses.webp';
/** size on screen: that of the shops they took the place of, so nothing more of the landmarks is hidden */
export const HOUSE_W = 204;
export const HOUSE_H = 194;

/** cell of the picture (two picture px per game px), three houses to a row */
const CELL_W = 480;
const CELL_H = 392;
const SIDE_X = 412;
const SIDE_W = 64;
/** heights and half widths in game px, measured on the pictures, from the ridge down */
const GROUND = 192.6;
const EAVES = 23;
const BEAM = [23.6, 28.8];
const WALL_TOP = 28;
const EAVES_HALF = 100.5;
const WALL_HALF = 87;
const BASE_HALF = 96.5;
/** the roof slopes in from the eaves to the ridge, by this much and by this share of the depth */
const ROOF_IN = 22.6;
const ROOF_BACK = 0.161;
/** the far end of a house is this much nearer to the vanishing point, and at most so many px */
const DEPTH = 0.125;
const SIDE_MAX = 62;
const SLICE = 4;

export interface House {
  cell: number;
  /** upper edge of the stone base */
  base: number;
  /** middle (from the middle of the house) and height of the signboard; none for homes */
  sign?: { x: number; y: number };
}
export const HOUSES = {
  tea: { cell: 0, base: 184.5, sign: { x: 0, y: 96 } },
  momo: { cell: 1, base: 184.5, sign: { x: 0, y: 96 } },
  grocery: { cell: 2, base: 184.5, sign: { x: 0, y: 96 } },
  hotel: { cell: 3, base: 184.5, sign: { x: 0, y: 96 } },
  sweets: { cell: 4, base: 184.5, sign: { x: 0, y: 96 } },
  books: { cell: 5, base: 184.5, sign: { x: 0, y: 95 } },
  herbs: { cell: 6, base: 184.5, sign: { x: 0, y: 103 } },
  home: { cell: 7, base: 168.5 },
  oldHome: { cell: 8, base: 168.5 },
} satisfies Record<string, House>;
export type HouseKind = keyof typeof HOUSES;

/** Which side of a house with its middle at cx is seen (1 = right, -1 = left, 0 = none) and how wide it looks. */
export function visibleSide(cx: number, viewW: number): { dir: -1 | 0 | 1; width: number } {
  const off = viewW / 2 - cx;
  const dist = Math.abs(off) - EAVES_HALF;
  if (dist <= 0) return { dir: 0, width: 0 };
  return { dir: off > 0 ? 1 : -1, width: Math.min(SIDE_MAX, dist * DEPTH) };
}

const LIGHT = { dusk: 'rgba(66, 26, 44, 0.1)', night: 'rgba(22, 34, 84, 0.34)' };
const lit = new Map<string, { from: HTMLImageElement; pic: HTMLCanvasElement }>();
/** the picture in the light of the evening, painted once */
function inLight(img: HTMLImageElement, light: keyof typeof LIGHT): CanvasImageSource {
  const had = lit.get(light);
  if (had?.from === img) return had.pic;
  const pic = document.createElement('canvas');
  pic.width = CELL_W * 3;
  pic.height = CELL_H * 3;
  const g = pic.getContext('2d');
  if (!g) return img;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = LIGHT[light];
  g.fillRect(0, 0, pic.width, pic.height);
  lit.set(light, { from: img, pic });
  return pic;
}

/** Draws a house with the middle of its front at cx, standing on `ground`. False while the picture is not there yet. */
export function drawNewariHouse(ctx: CanvasRenderingContext2D, kind: HouseKind, cx: number, ground: number, viewW: number, light: keyof typeof LIGHT = 'dusk'): boolean {
  const img = getPreloadedImage(NEWARI_HOUSES_URL);
  if (!img) return false;
  const pic = inLight(img, light);
  const h: House = HOUSES[kind];
  const sx = (h.cell % 3) * CELL_W;
  const sy = Math.floor(h.cell / 3) * CELL_H;
  const { dir, width: s } = visibleSide(cx, viewW);
  const flip = dir || 1; // the left side is the right one mirrored

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.translate(cx, ground - GROUND);
  if (s > 0.3) {
    ctx.save();
    ctx.scale(flip, 1);
    // the far end is lower by the same share as it is nearer to the middle, seen from the height of the street
    const drop = DEPTH * (GROUND - EAVES) * Math.min(1, s / 4);
    // shade on the ground and the wall behind
    ctx.fillStyle = 'rgba(8, 4, 12, 0.38)';
    ctx.beginPath();
    ctx.moveTo(WALL_HALF, GROUND);
    ctx.lineTo(WALL_HALF, EAVES + 14);
    ctx.lineTo(EAVES_HALF + s + 5, EAVES + drop + 20);
    ctx.lineTo(BASE_HALF + s + 9, GROUND);
    ctx.fill();
    const n = Math.max(2, Math.ceil(s / SLICE));
    const strip = (x: number, from: number, high: number, top: number, bottom: number, fall: number) => {
      for (let i = 0; i < n; i++) {
        const y = top + (fall * (i + 0.5)) / n;
        ctx.drawImage(pic, sx + SIDE_X + (i * SIDE_W) / n, sy + from, SIDE_W / n, high, x + (i * s) / n - 0.6, y, s / n + 0.8, bottom - y);
      }
    };
    strip(WALL_HALF, 66, 286, WALL_TOP, h.base + 1, drop);
    strip(BASE_HALF, 356, 24, h.base, GROUND, 1);
    // the beam under the eaves and the side of the roof only lean, one piece each
    ctx.save();
    ctx.transform(s, drop, 0, 1, EAVES_HALF - 0.5, 0);
    ctx.drawImage(pic, sx + SIDE_X, sy + 52, SIDE_W, 10, 0, BEAM[0] - 1, 1, BEAM[1] - BEAM[0] + 1);
    ctx.restore();
    // unit square: along the eaves, and from the ridge down to the eaves
    ctx.transform(s, drop, ROOF_IN, EAVES, EAVES_HALF - ROOF_IN - 0.5, 0.5);
    ctx.drawImage(pic, sx + SIDE_X, sy, SIDE_W, 46, 0, 0, 1, 1);
    ctx.restore();
  }
  // the front, and its roof leaning back towards the middle of the screen
  ctx.drawImage(pic, sx, sy + EAVES * 2, HOUSE_W * 2, (HOUSE_H - EAVES) * 2, -HOUSE_W / 2, EAVES, HOUSE_W, HOUSE_H - EAVES);
  const lean = dir * s * ROOF_BACK;
  ctx.transform(1, 0, -lean / EAVES, 1, lean, 0);
  ctx.drawImage(pic, sx, sy, HOUSE_W * 2, EAVES * 2, -HOUSE_W / 2, 0, HOUSE_W, EAVES + 0.4);
  ctx.restore();
  return true;
}
