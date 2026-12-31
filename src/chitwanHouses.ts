/**
 * The painted village houses of stage 4 Chitwan: eighteen different Tharu / Terai houses, each put together from two
 * painted pictures, its front and its right side wall (public/textures/chitwan_houses_1.webp and _2.webp, cut by
 * scratch/make_chitwan_houses.py; the rectangles and measured wall corners are in chitwanHousesData.ts).
 *
 * Like the Kathmandu shops (newariHouses.ts) they are little boxes seen in perspective: a house left of the middle of
 * the screen shows its right side, one right of it its left side (the right one mirrored), more of it the further out
 * it stands. Unlike the shops no two are the same shape, so every measure comes from that house's own pictures.
 */
import { getPreloadedImage } from './texturePreload';
import { CHITWAN_HOUSE_SETS, type ChitwanHouseRect } from './chitwanHousesData';
import { CHITWAN_HOTEL } from './chitwanHotelData';

export const CHITWAN_HOUSES_URLS = ['/textures/chitwan_houses_1.webp', '/textures/chitwan_houses_2.webp'];
/** the Chitwan Safari Lodge by the river (scratch/make_chitwan_hotel.py); at this scale its door is ~75 px and its
 *  thatch fits under the top of the screen (only the roof-top pavilion's cap goes past it) */
export const CHITWAN_HOTEL_SCALE = 0.72;
export const CHITWAN_HOTEL_URL = '/textures/chitwan_hotel.webp';
/** screen px per atlas px: a door comes out as tall as the Kathmandu shops' doors (~92 px) */
export const CHITWAN_HOUSE_SCALE = 0.92;
/** how much of the side shows: this share of the distance from the middle of the screen, at most this share of the wall */
const DEPTH = 0.24;
const SIDE_MAX = 0.32;
/** towards the far end the eaves come down and the ground comes up a little (seen from a bit above) */
const SLANT_TOP = 0.12;
const SLANT_FOOT = 0.05;
const SLICE = 4;

/** 0..17: set 1 then set 2, in sheet order (left to right, top row first) */
export type ChitwanHouseId = number;
export const CHITWAN_HOUSE_COUNT = 18;

function rectOf(id: ChitwanHouseId): { r: ChitwanHouseRect; url: string } {
  const set = id < 9 ? 0 : 1;
  return { r: CHITWAN_HOUSE_SETS[set][id % 9], url: CHITWAN_HOUSES_URLS[set] };
}

/** half the screen width a house takes left and right of its x (for keeping other things clear of it) */
export function chitwanHouseHalfWidth(id: ChitwanHouseId): number {
  const { r } = rectOf(id);
  return (r.f[2] / 2) * CHITWAN_HOUSE_SCALE;
}

/**
 * Draws house `id` with the middle of its front walls at screen x `cx`, its yard's front edge on `ground`.
 * False while the picture is not there yet.
 */
export function drawChitwanHouse(ctx: CanvasRenderingContext2D, id: ChitwanHouseId, cx: number, ground: number, viewW: number): boolean {
  const { r, url } = rectOf(id);
  const img = getPreloadedImage(url);
  if (!img) return false;
  drawBox(ctx, img, r, CHITWAN_HOUSE_SCALE, cx, ground, viewW);
  return true;
}

/** half the screen width of the lodge's front walls */
export function chitwanHotelHalfWidth(): number {
  return ((CHITWAN_HOTEL.cr - CHITWAN_HOTEL.cl) / 2) * CHITWAN_HOTEL_SCALE;
}

/** the Safari Lodge with the middle of its front walls at screen x `cx`, its forecourt's front edge on `ground` */
export function drawChitwanHotel(ctx: CanvasRenderingContext2D, cx: number, ground: number, viewW: number): boolean {
  const img = getPreloadedImage(CHITWAN_HOTEL_URL);
  if (!img) return false;
  drawBox(ctx, img, CHITWAN_HOTEL, CHITWAN_HOTEL_SCALE, cx, ground, viewW);
  return true;
}

function drawBox(ctx: CanvasRenderingContext2D, img: CanvasImageSource, r: ChitwanHouseRect, k: number, cx: number, ground: number, viewW: number): void {
  const [fx, fy, fw, fh] = r.f;
  const [sx, sy, sw, sh] = r.s;
  const mid = (r.cl + r.cr) / 2; // middle of the front walls, from the picture's left edge
  const halfWall = ((r.cr - r.cl) / 2) * k;

  // which side shows and how much of it
  const off = viewW / 2 - cx;
  const dir = off > 0 ? 1 : -1;
  const dist = Math.abs(off) - halfWall;
  const wallW = (r.far - r.near) * 2 * k; // the side wall at full width (stored at half the horizontal resolution)
  const s = dist > 0 ? Math.min(dist * DEPTH, wallW * SIDE_MAX) : 0;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (s > 0.5) {
    ctx.save();
    ctx.translate(cx, ground);
    ctx.scale(dir, 1); // the left side is the right one mirrored
    // the whole side picture squeezed so its near..far edges span the visible width, attached at the wall corner;
    // what sticks out before the near edge (an overhang, a veranda) tucks in behind the front
    const edge = dir > 0 ? (r.cr - mid) * k : (mid - r.cl) * k;
    const per = s / (r.far - r.near); // screen px per stored side px
    const h = fh * k; // drawn as tall as the front (the generator drew some side walls a little taller)
    const farX = edge + s;
    // The side's roof: its peak is where the front's ridge ends, pushed back half way (the front roof leans there
    // too). On a hip roof that end is well inside the wall corner, so the side shows the hip running from it down to
    // the far eave; on a gable roof it is at the corner and the whole gable shows.
    const se = r.se ?? 0;
    const ridgeEnd = dir > 0 ? r.rr : r.rl;
    const split = r.apex !== null && ridgeEnd !== undefined && se > 4;
    const peakU = split ? r.near + (r.apex as number) * (r.far - r.near) : 0;
    const peakX = split ? Math.min((dir > 0 ? (ridgeEnd as number) - mid : mid - (ridgeEnd as number)) * k + s * (r.apex as number), farX - 2) : 0;
    const gable = peakX >= edge;
    const xOf = (u: number, roof: boolean): number => {
      if (!roof || !split) return edge + (u - r.near) * per;
      if (u >= peakU) return peakX + ((u - peakU) * (farX - peakX)) / Math.max(1, r.far - peakU);
      return peakX - (peakU - u) * per;
    };
    const n = Math.max(2, Math.ceil((sw * per) / SLICE));
    for (let i = 0; i < n; i++) {
      const u0 = (i * sw) / n;
      const u1 = ((i + 1) * sw) / n;
      const t = Math.max(0, ((u0 + u1) / 2 - r.near) / (r.far - r.near)); // 0 at the corner, 1 at the far end
      const top = -h + s * SLANT_TOP * t;
      const foot = -s * SLANT_FOOT * t;
      const ry = (foot - top) / sh;
      if (!split) {
        const x0 = xOf(u0, false);
        ctx.drawImage(img, sx + u0, sy, u1 - u0, sh, x0 - 0.4, top, xOf(u1, false) - x0 + 0.8, foot - top);
        continue;
      }
      // the wall below the side's eaves
      const w0 = xOf(u0, false);
      ctx.drawImage(img, sx + u0, sy + se, u1 - u0, sh - se, w0 - 0.4, top + se * ry, xOf(u1, false) - w0 + 0.8, (sh - se) * ry);
      // the roof above them (the near half of a hip is under the front roof: not drawn)
      if (!gable && u1 <= peakU) continue;
      const r0 = xOf(u0, true);
      const r1 = xOf(u1, true);
      if (r1 - r0 > 0.05) ctx.drawImage(img, sx + u0, sy, u1 - u0, se + 1, r0 - 0.4, top, r1 - r0 + 0.8, (se + 1) * ry);
    }
    ctx.restore();
  }
  // the front over it: the walls as they are, and the roof leaning back so its ridge runs to the peak of the side
  // wall's gable (it stands half way back), as the Kathmandu shops' roofs do
  const left = cx - mid * k;
  const topY = ground - fh * k;
  const eH = r.eaves * k;
  if (r.eaves <= 0) {
    ctx.drawImage(img, fx, fy, fw, fh, left, topY, fw * k, fh * k); // (no single roof to lean: the lodge)
    ctx.restore();
    return;
  }
  ctx.drawImage(img, fx, fy + r.eaves, fw, fh - r.eaves, left, topY + eH, fw * k, (fh - r.eaves) * k);
  const lean = s > 0.5 && r.apex !== null ? dir * s * r.apex : 0;
  ctx.translate(left, topY);
  if (lean) ctx.transform(1, 0, -lean / eH, 1, lean, 0);
  ctx.drawImage(img, fx, fy, fw, r.eaves + 1, 0, 0, fw * k, eH + k);
  ctx.restore();
}
