/**
 * The painted village houses of stage 4 Chitwan: eighteen different Tharu / Terai houses, and the Safari Lodge, each put
 * together from two painted pictures, its front and its right side wall (public/textures/chitwan_houses_1.webp, _2.webp
 * and chitwan_hotel.webp, cut and measured by scratch/make_chitwan_houses.mjs into chitwanHousesData.ts).
 *
 * They are boxes in true perspective: every part has its place in space (how far left / right, how high, how deep) and
 * goes through the same projection, so parts that touch on the house touch on the screen, wherever it stands:
 *  - the front's posts, walls and plinth stand at depth 0, its roof runs back from the eaves to the ridge;
 *  - on the side, porch posts, house wall, plinth and roof edge each lie on a plane of their own;
 *  - a hip roof's side leans in from the eaves' corner to the end of the ridge, a gable's edge stands upright.
 * Depths are shares of the house's depth: 0 = front post, 1 = far end of the side wall.
 */
import { getPreloadedImage } from './texturePreload';
import { CHITWAN_HOTEL, CHITWAN_HOUSE_SETS, HOTEL_STORE, HOUSE_STORE, SIDE_X, type ChitwanHouse, type ChitwanSide } from './chitwanHousesData';

/** (?v= goes up when the pictures are cut anew: browsers keep them for a day, and the measures must fit them) */
export const CHITWAN_HOUSES_URLS = ['/textures/chitwan_houses_1.webp?v=2', '/textures/chitwan_houses_2.webp?v=2'];
export const CHITWAN_HOTEL_URL = '/textures/chitwan_hotel.webp?v=2';
/** screen px per sheet px: a door comes out as tall as the Kathmandu shops' doors (~92 px) */
export const CHITWAN_HOUSE_SCALE = 0.69;
/** the lodge: its door is ~75 px and its thatch fits under the top of the screen (only the pavilion's cap goes past it) */
export const CHITWAN_HOTEL_SCALE = 0.36;
/** the far end of a house is this much nearer to the vanishing point, which lies this high above the ground */
const DEPTH = 0.17;
const EYE = 85;
/** widest piece of a side and tallest piece of a sloping roof, in screen px */
const SLICE = 5;
const TILT_IN = 170;
const SOFFIT = '#46321f';

/** 0..17: set 1 then set 2, in sheet order (left to right, top row first) */
export type ChitwanHouseId = number;
export const CHITWAN_HOUSE_COUNT = 18;

const houseOf = (id: ChitwanHouseId): ChitwanHouse => CHITWAN_HOUSE_SETS[id < 9 ? 0 : 1][id % 9];

/** half the screen width a house takes left and right of its x (for keeping other things clear of it) */
export function chitwanHouseHalfWidth(id: ChitwanHouseId): number {
  const h = houseOf(id);
  return Math.max(...(h.tip ?? h.plinth), ...h.plinth) * CHITWAN_HOUSE_SCALE;
}

/** half the screen width of the lodge's front walls */
export function chitwanHotelHalfWidth(): number {
  return Math.max(...CHITWAN_HOTEL.wall) * CHITWAN_HOTEL_SCALE;
}

/**
 * Draws house `id` with the middle of its front walls at screen x `cx`, its yard's front edge on `ground`.
 * False while the picture is not there yet.
 */
export function drawChitwanHouse(ctx: CanvasRenderingContext2D, id: ChitwanHouseId, cx: number, ground: number, viewW: number): boolean {
  const img = getPreloadedImage(CHITWAN_HOUSES_URLS[id < 9 ? 0 : 1]);
  if (!img) return false;
  drawBox(ctx, img, houseOf(id), HOUSE_STORE, CHITWAN_HOUSE_SCALE, cx, ground, viewW);
  return true;
}

/** the Safari Lodge with the middle of its front walls at screen x `cx`, its forecourt's front edge on `ground` */
export function drawChitwanHotel(ctx: CanvasRenderingContext2D, cx: number, ground: number, viewW: number): boolean {
  const img = getPreloadedImage(CHITWAN_HOTEL_URL);
  if (!img) return false;
  drawBox(ctx, img, CHITWAN_HOTEL, HOTEL_STORE, CHITWAN_HOTEL_SCALE, cx, ground, viewW);
  return true;
}

/** where a point of a house comes out on screen: x = sheet px from the middle of its walls, h = above its ground line */
export function projectChitwan(x: number, h: number, z: number, k: number, cx: number, base: number, viewW: number, tilt = 1): [number, number] {
  const near = 1 - DEPTH * z;
  const eye = base - EYE;
  return [viewW / 2 + (cx + x * k - viewW / 2) * near, eye + (base - h * k - eye) * (1 - DEPTH * z * tilt)];
}

/** the depth at height `h` between [height, depth] points, from the top down */
function depthAt(h: number, points: Array<[number, number]>): number {
  if (h >= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    if (h >= b[0]) return b[1] + ((a[1] - b[1]) * (h - b[0])) / (a[0] - b[0]);
  }
  return points[points.length - 1][1];
}

function drawBox(ctx: CanvasRenderingContext2D, img: CanvasImageSource, H: ChitwanHouse, store: number, k: number, cx: number, ground: number, viewW: number): void {
  const base = ground + H.fb * k;
  const mid = viewW / 2;
  const at = (x: number, h: number, z: number) => projectChitwan(x, h, z, k, cx, base, viewW, tilt);
  const right = cx < mid;
  const n = right ? 1 : 0; // which of a [left, right] pair is on the visible side
  // Seen almost edge on, the far end of a roof would hang down beside the house like a flap: the lines only start to
  // slant once the house has moved clear of the middle of the screen.
  const clear = Math.abs(mid - cx) - (H.tip ?? H.plinth)[n] * k;
  const tilt = Math.min(1, Math.max(0, clear / TILT_IN));
  const zEave = H.side.rz?.[0][1] ?? 0;
  const zRidge = H.side.rz?.[1][1] ?? 0;
  const zWall = (H.side.wall - H.side.near) / (H.side.far - H.side.near);

  ctx.save();
  ctx.imageSmoothingEnabled = true;

  // ------------------------------------------------------------------------------------------------ the front's parts
  const front = (hi: number, lo: number, z: number, x0 = H.fx, x1 = H.fx + H.f[2] / store) => {
    const a = at(x0, hi, z);
    const b = at(x1, lo, z);
    ctx.drawImage(img, H.f[0] + (x0 - H.fx) * store, H.f[1] + (H.ft - hi) * store, (x1 - x0) * store, (hi - lo) * store, a[0], a[1], b[0] - a[0], b[1] - a[1]);
  };
  /** rows x0..x1 running back into the depth: strips, each as wide as its depth makes it and leaning towards the next */
  const slope = (hi: number, lo: number, depth: (h: number) => number, x0 = H.fx, x1 = H.fx + H.f[2] / store, fixed?: number) => {
    const count = Math.max(1, Math.ceil(((hi - lo) * k) / SLICE));
    const step = (hi - lo) / count;
    const xAt = (x: number, h: number) => at(x, h, x === fixed ? 0 : depth(h));
    for (let i = 0; i < count; i++) {
      const a = hi - i * step;
      const b = a - step;
      const [l0, y0] = xAt(x0, a);
      const [l1, y1] = [xAt(x0, b)[0], at(0, b, depth(b))[1]];
      const [r0, r1] = [xAt(x1, a)[0], xAt(x1, b)[0]];
      const yTop = fixed === undefined ? y0 : at(0, a, depth(a))[1];
      const dy = y1 - yTop;
      if (dy < 0.05) continue;
      // the edge on the visible side is exact, the hidden one is off by a fraction of a px
      const w = (r0 - l0 + r1 - l1) / 2;
      const lean = (right ? r1 - r0 : l1 - l0) / dy;
      const left = right ? r0 - w : l0;
      const over = i + 1 < count ? 0.5 : 0;
      ctx.save();
      ctx.transform(1, 0, lean, 1, left, yTop);
      ctx.drawImage(img, H.f[0] + (x0 - H.fx) * store, H.f[1] + (H.ft - a) * store, (x1 - x0) * store, (step + over / k) * store, 0, 0, w, dy + over);
      ctx.restore();
    }
  };

  // ------------------------------------------------------------------------------------------------- the side's parts
  const S: ChitwanSide = (!right && H.left) || H.side;
  const px = store * SIDE_X;
  const z = (u: number) => (u - S.near) / (S.far - S.near);
  /** a part of the side standing upright `x` sheet px from the middle of the house, in upright strips */
  const wall = (x: number, u0: number, u1: number, hi: number, lo: number, rect = S.b, ru = S.bu, depth = z) => {
    if (right ? cx + x * k >= mid : cx - x * k <= mid) return; // seen edge on or from behind
    const X = right ? x : -x;
    const from = Math.max(u0, ru);
    const to = Math.min(u1, ru + rect[2] / px);
    const span = Math.abs(at(X, 0, depth(to))[0] - at(X, 0, depth(from))[0]);
    if (span < 0.3) return;
    const count = Math.ceil(span / SLICE);
    for (let i = 0; i < count; i++) {
      const a = from + ((to - from) * i) / count;
      const b = from + ((to - from) * (i + 1)) / count;
      const zm = (depth(a) + depth(b)) / 2;
      const m = (hi + lo) / 2;
      const [xa, ya] = at(X, m, depth(a));
      const [xb, yb] = at(X, m, depth(b));
      const tall = at(X, lo, zm)[1] - at(X, hi, zm)[1];
      piece(rect[0] + (a - ru) * px, rect[1] + (S.bt - hi) * store, (b - a) * px, (hi - lo) * store, xa, ya - tall / 2, xb, ya + tall / 2, yb - ya);
    }
  };
  /** one bit of the side picture from screen x xa (its left edge) to xb, mirrored when xb is left of xa, sheared by dy */
  const piece = (sx: number, sy: number, sw: number, sh: number, xa: number, ya: number, xb: number, yb: number, dy: number) => {
    const w = xb - xa;
    const over = i0(w);
    ctx.save();
    ctx.transform(Math.sign(w), 0, 0, 1, xa, ya);
    if (dy) ctx.transform(1, dy / Math.abs(w), 0, 1, 0, 0);
    ctx.drawImage(img, sx, sy, sw, sh, -over, 0, Math.abs(w) + over * 2, yb - ya);
    ctx.restore();
  };

  const W = H.wall[n];
  const under = H.under ?? 0;
  const eave = H.eave ?? 0;
  // the house wall goes on behind the porch: seen between the corner post and the side wall
  if (W < H.post[n] - 2 && !H.wing) {
    const a = at(right ? W - 60 : -W, (H.porch?.under ?? under) + 20, zWall);
    const b = at(right ? W : 60 - W, H.floor, zWall);
    const hi = (H.porch?.under ?? under) - 4;
    if (right ? b[0] < mid : a[0] > mid) {
      const x = right ? W - 24 : -W + 3;
      ctx.drawImage(img, H.f[0] + (x - H.fx) * store, H.f[1] + (H.ft - hi) * store, 21 * store, (hi - H.floor) * store, a[0], a[1], b[0] - a[0], b[1] - a[1]);
    }
  }
  // walls bulge and lean a little: what shows between the two pictures at the corner is wall, not sky
  if (right ? cx + W * k < mid : cx - W * k > mid) {
    const near = Math.max(under + 14, eave + 6);
    const a = at(right ? W - 30 : -W, near, 0);
    const b = at(right ? W : 30 - W, 0, 0);
    ctx.drawImage(img, S.b[0] + (S.wall + 6 - S.bu) * px, S.b[1] + (S.bt - near) * store, 10 * px, near * store, a[0], a[1], b[0] - a[0], b[1] - a[1]);
  }
  const end = S.bu + S.b[2] / px;
  const top = H.kind === 'hip' ? eave + 35 : S.bt;
  if (S.wall > S.near) {
    if (H.kind === 'gable') wall(W, S.bu, S.wall, top, under);
    wall(H.post[n], S.near, S.wall, (H.porch?.under ?? under) + 22, 0);
  }
  // (down to the ground: seen from above, the plinth's upper side shows between wall and edge)
  wall(W, S.wall, end, top, 0);
  const X = (x: number) => (right ? x : -x);
  const fill = (colour: string, points: Array<[number, number]>) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    ctx.fill();
  };
  const facing = (x: number) => (right ? cx + x * k < mid : cx - x * k > mid);
  // the upper side of the plinth between the wall and its edge
  const farEnd = Math.min(1.12, z(end));
  if (S.fc && facing(H.plinth[n])) fill(S.fc, [at(X(W), H.floor, 0), at(X(H.plinth[n]), H.floor, 0), at(X(H.plinth[n]), H.floor, farEnd), at(X(W), H.floor, farEnd)]);
  wall(H.plinth[n], S.near, end, H.floor + 1, Math.max(H.fb, S.bt - S.b[3] / store));
  for (const s of H.slabs ?? []) {
    if (facing(s[2 + n])) fill('#57524a', [at(X(W), s[1], 0), at(X(s[2 + n]), s[1], 0), at(X(s[2 + n]), s[1], farEnd), at(X(W), s[1], farEnd)]);
    wall(s[2 + n], S.near, end, s[0], s[1]);
  }

  if (S.r && S.rz && S.ru !== undefined) {
    // the visible end of the roof; its near tip and its ridge as deep as the front's own
    const [[u0], [u1], [u2, z2]] = S.rz;
    const depth = (u: number) => (u < u1 ? zEave + ((u - u0) * (zRidge - zEave)) / (u1 - u0) : zRidge + ((u - u1) * (z2 - zRidge)) / (u2 - u1));
    const uEnd = S.ru + S.r[2] / px;
    const hEnd = S.bt - S.r[3] / store;
    const T = H.tip![n];
    const seen = facing(W);
    // the underside of the roof where it stands out over the wall
    if (seen && !H.wing && H.kind === 'gable') fill(SOFFIT, [at(X(W), H.ridge - 8, zRidge), at(X(T), H.ridge - 8, zRidge), at(X(T), eave, z2), at(X(W), eave, z2)]);
    else if (seen) fill(SOFFIT, [at(X(W), eave, 0), at(X(T - 16), eave, zEave), at(X(T - 16), S.fe ?? eave, 1), at(X(W), S.fe ?? eave, 1)]);
    if (facing(T) && H.kind === 'hip' && S.rc) fill(S.rc, [at(X(T), eave, zEave), at(X(H.top![n]), H.ridge - 4, zRidge), at(X(T), eave, zRidge)]);
    if (H.kind === 'gable') {
      if (H.porch) wall(H.porch.tip[n], S.ru, S.porchU ?? S.wall, H.porch.top + 14, hEnd, S.r, S.ru);
      wall(H.tip![n], S.ru, uEnd, S.bt, H.porch ? under - 14 : hEnd, S.r, S.ru, depth);
    } else {
      const count = Math.ceil(((S.bt - hEnd) * k) / SLICE);
      const step = (S.bt - hEnd) / count;
      for (let i = 0; i < count; i++) {
        const hi = S.bt - i * step;
        const lo = hi - step - 1;
        const t = Math.min(1, Math.max(0, (hi - step / 2 - eave) / (H.ridge - eave)));
        const x = H.tip![n] + (H.top![n] - H.tip![n]) * t;
        if (right ? cx + x * k >= mid : cx - x * k <= mid) continue;
        for (const [a, b] of [[S.ru, u1], [u1, uEnd]]) {
          const p = at(right ? x : -x, hi, depth(a));
          const q = at(right ? x : -x, hi, depth(b));
          const r = at(0, lo, (depth(a) + depth(b)) / 2)[1] - at(0, hi, (depth(a) + depth(b)) / 2)[1];
          if (Math.abs(q[0] - p[0]) > 0.2) piece(S.r[0] + (a - S.ru) * px, S.r[1] + (S.bt - hi) * store, (b - a) * px, (hi - lo) * store, p[0], p[1], q[0], p[1] + r, q[1] - p[1]);
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------------- the front over it
  if (H.kind === 'flat') front(H.ft, H.fb, 0);
  else if (H.wing) {
    // the lodge: only the roofs of its low wings run back, stretched from where they come out of the taller middle part
    const l = -H.wing[0];
    const roof = (h: number) => depthAt(h, [[H.ridge, zRidge], [eave, zEave], [under, 0]]);
    front(H.ft, H.ridge + 12, 0);
    front(under, H.fb, 0);
    slope(H.ridge + 12, under, roof, H.fx, l, l);
    for (const [hi, lo, r, r2] of H.tin ?? []) {
      const h0 = hi === H.ridge ? hi + 12 : hi;
      slope(h0, lo, roof, r, H.fx + H.f[2] / store, r);
      const count = r === r2 ? 1 : 12;
      for (let i = 0; i < count; i++) front(h0 + ((lo - h0) * i) / count, h0 + ((lo - h0) * (i + 1)) / count - (i + 1 < count ? 1 : 0), 0, l, r + ((r2 - r) * (i + 0.5)) / count);
    }
  } else {
    // from the ridge down to the eaves' tips, and with the fringe / beam below them back to the wall: no step anywhere
    const P = H.porch;
    const zTip = H.side.porchZ ?? 0;
    const points: Array<[number, number]> = P
      ? [[H.ridge, zRidge], [eave, zEave], [under, zWall], [P.top, zWall], [P.eave, zTip], [P.under, 0]]
      : [[H.ridge, zRidge], [eave, zEave], [under, 0]];
    front(H.ft, H.ridge - 1, zRidge);
    for (let i = 1; i < points.length; i++) slope(points[i - 1][0], points[i][0], (h) => depthAt(h, points));
    front(points[points.length - 1][0], H.fb, 0);
  }
  ctx.restore();
}

/** how far neighbouring strips overlap, so no line shows between them */
function i0(w: number): number {
  return Math.min(0.4, Math.abs(w) / 2);
}
