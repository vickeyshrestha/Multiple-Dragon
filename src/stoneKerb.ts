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

/** Returns false while the picture is not there yet (the caller then paints its plain kerb). */
export function drawStoneKerb(ctx: CanvasRenderingContext2D, cameraX: number, viewW: number, laneTop: number, light: keyof typeof LIGHT): boolean {
  const img = getPreloadedImage(STONE_KERB_URL);
  if (!img) return false;
  const y = laneTop - KERB_ABOVE;
  for (const x of kerbCopies(cameraX, viewW)) ctx.drawImage(img, x, y, KERB_LEN + WRAP, KERB_HIGH);
  ctx.fillStyle = LIGHT[light];
  ctx.fillRect(0, y, viewW, KERB_HIGH);
  return true;
}
