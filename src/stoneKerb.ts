/**
 * The low stone kerb between the pavement and the street of stages 1-1, 2-1 and 3-1: one seamless strip baked from the
 * stone wall model (scratch/photograph_wall.py, scratch/make_stone_kerb.mjs). It scrolls exactly with the street.
 */
import { getPreloadedImage } from './texturePreload';

export const STONE_KERB_URL = '/textures/stone_kerb.webp';
/** the strip repeats every LEN game px; the picture holds WRAP more, so that no gap shows where two copies meet */
export const KERB_LEN = 960;
const WRAP = 2;
/** from KERB_ABOVE px above the street's upper edge to a few px onto it */
export const KERB_ABOVE = 18;
export const KERB_HIGH = 22;

/** evening light over the stones: warm in Kathmandu, blue at the lake */
const LIGHT = { dusk: 'rgba(74, 34, 40, 0.24)', night: 'rgba(38, 58, 110, 0.28)' };

/** Where the copies of the strip start on screen. */
export function kerbCopies(cameraX: number, viewW: number): number[] {
  const xs: number[] = [];
  for (let x = -(((cameraX % KERB_LEN) + KERB_LEN) % KERB_LEN); x < viewW; x += KERB_LEN) xs.push(x);
  return xs;
}

/** the strip at the size it is shown (twice, for smooth scrolling) with its light on it: the picture itself is four
 *  times as large, too much to shrink again in every frame */
const baked = new Map<string, { from: HTMLImageElement; pic: HTMLCanvasElement }>();
function bake(img: HTMLImageElement, light: keyof typeof LIGHT): HTMLCanvasElement | null {
  const had = baked.get(light);
  if (had?.from === img) return had.pic;
  const pic = document.createElement('canvas');
  pic.width = (KERB_LEN + WRAP) * 2;
  pic.height = KERB_HIGH * 2;
  const g = pic.getContext('2d');
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, pic.width, pic.height);
  g.fillStyle = LIGHT[light];
  g.fillRect(0, 0, pic.width, pic.height);
  baked.set(light, { from: img, pic });
  return pic;
}

/** Returns false while the picture is not there yet (the caller then paints its plain kerb). */
export function drawStoneKerb(ctx: CanvasRenderingContext2D, cameraX: number, viewW: number, laneTop: number, light: keyof typeof LIGHT): boolean {
  const img = getPreloadedImage(STONE_KERB_URL);
  if (!img) return false;
  const y = laneTop - KERB_ABOVE;
  const pic = bake(img, light);
  for (const x of kerbCopies(cameraX, viewW)) ctx.drawImage(pic ?? img, x, y, KERB_LEN + WRAP, KERB_HIGH);
  if (pic) return true;
  ctx.fillStyle = LIGHT[light];
  ctx.fillRect(0, y, viewW, KERB_HIGH);
  return true;
}
