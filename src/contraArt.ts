/**
 * Stage 2-2 art: the four 2x4 run-and-gun hero sheets (<hero>_contra.webp, solid #00FF00 backdrop) chroma-keyed ONCE
 * into cached offscreen frames, plus every creature / boss part pre-rendered into canvases at stage start, so the
 * frame loop only ever blits (zero per-frame getImageData, no per-frame gradients for the crowd).
 */
import type { FighterId } from './types';

// ------------------------------------------------------------------ hero sheets
/** frame order: 0 idle/aim, 1 run A, 2 run B, 3 run-fire, 4 aim up, 5 jump, 6 crouch, 7 hurt */
export interface HeroFrame {
  c: HTMLCanvasElement;
  /** feet anchor in canvas px */
  ax: number;
  ay: number;
  /** barrel tip in canvas px (null = no gun in that pose) */
  mx: number | null;
  my: number | null;
}
export interface HeroSheet {
  frames: HeroFrame[];
  /** canvas px -> world units for a standing hero of HERO_H */
  k: number;
}

const SHEET_SCALE = 0.6; // the shipped webp is the 2720x1530 original at 60%
type Rect = [number, number, number, number];
interface Template { rects: Rect[]; ax: number[]; muzzle: Array<[number, number] | null> }
// measured on the originals (connected-component bounding boxes, torso centre, barrel tip)
const PHOTO: Template = {
  rects: [[157, 73, 575, 736], [756, 77, 1284, 733], [1405, 95, 1889, 734], [2110, 85, 2719, 734], [93, 813, 662, 1502], [833, 805, 1366, 1377], [1483, 1016, 2080, 1502], [2185, 871, 2582, 1503]],
  ax: [329, 981, 1665, 2327, 291, 988, 1666, 2330],
  muzzle: [[575, 357], [1283, 309], null, [2612, 290], [565, 887], [1257, 1030], [1966, 1166], null],
};
const TOON: Template = {
  rects: [[146, 105, 594, 726], [765, 122, 1291, 725], [1442, 109, 1966, 725], [2126, 106, 2688, 725], [86, 812, 646, 1492], [830, 819, 1343, 1383], [1487, 1010, 2035, 1493], [2152, 878, 2609, 1496]],
  ax: [333, 1008, 1680, 2339, 310, 993, 1670, 2344],
  muzzle: [[591, 334], [1288, 407], [1962, 373], [2603, 330], [579, 885], [1264, 1019], [1941, 1181], null],
};
/** the heroes with painted gun sheets (the Original fights bare-fisted: his frames come from his own sprites) */
type GunHero = Exclude<FighterId, 'original'>;
const GUN_HEROES: GunHero[] = ['saroj', 'kiran', 'striker', 'khukuri'];
const TEMPLATE: Record<GunHero, Template> = { saroj: PHOTO, kiran: PHOTO, striker: PHOTO, khukuri: TOON };
export const HERO_SHEET_URL = (f: FighterId) => `/sprites/contra/${f}_contra.webp`;
/** standing hero height in world units */
export const HERO_H = 178;
const OUT_STAND_PX = 300; // cached standing frame height

const sheetImgs = new Map<FighterId, HTMLImageElement>();
const sheets = new Map<FighterId, HeroSheet>();

export function warmHeroSheets(): void {
  GUN_HEROES.forEach((f) => {
    sheetImg(f);
    walkImg(f);
    diagImg(f);
  });
  upImage();
  warmOriginal();
}
function sheetImg(f: GunHero): HTMLImageElement {
  let i = sheetImgs.get(f);
  if (!i) {
    i = new Image();
    i.decoding = 'async';
    i.src = HERO_SHEET_URL(f);
    sheetImgs.set(f, i);
  }
  return i;
}

/** The keyed sheet for a hero (null until its image has loaded; keys it on first call after that). */
export function heroSheet(f: FighterId): HeroSheet | null {
  if (f === 'original') return originalSheets()?.main ?? null;
  const done = sheets.get(f);
  if (done) return done;
  const im = sheetImg(f);
  if (!im.complete || !im.naturalWidth) return null;
  const t = TEMPLATE[f];
  const outK = OUT_STAND_PX / (t.rects[0][3] - t.rects[0][1]);
  const pad = 6;
  const frames: HeroFrame[] = [];
  for (let i = 0; i < 8; i++) {
    const [x0, y0, x1, y1] = t.rects[i];
    const sx = Math.max(0, x0 - pad);
    const sy = Math.max(0, y0 - pad);
    const ex = Math.min(2720, x1 + pad);
    const ey = Math.min(1530, y1 + pad);
    const w = Math.ceil((ex - sx) * outK);
    const h = Math.ceil((ey - sy) * outK);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) continue;
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, sx * SHEET_SCALE, sy * SHEET_SCALE, (ex - sx) * SHEET_SCALE, (ey - sy) * SHEET_SCALE, 0, 0, w, h);
    chromaKey(g, w, h);
    const m = t.muzzle[i];
    frames.push({
      c,
      ax: (t.ax[i] - sx) * outK,
      ay: (y1 - sy) * outK,
      mx: m ? (m[0] - sx) * outK : null,
      my: m ? (m[1] - sy) * outK : null,
    });
  }
  const sh: HeroSheet = { frames, k: HERO_H / OUT_STAND_PX };
  sheets.set(f, sh);
  return sh;
}

// ------------------------------------------------------------------ walk sheets
// <hero>_contra_walk.webp: a 2x4 grid of 8 walk frames (row-major), same 2720x1530 original at 60%, #00FF00 backdrop.
// Measured on the originals: figure bounding box (bottom = lowest foot pixel), head-centre x (a stable horizontal
// anchor through the stride), barrel tip.
interface WalkTemplate { rects: Rect[]; ax: number[]; muzzle: Array<[number, number]> }
const WALK: Record<GunHero, WalkTemplate> = {
  saroj: {
    rects: [[211, 72, 609, 739], [863, 74, 1290, 744], [1494, 74, 1972, 742], [2213, 75, 2646, 734], [156, 834, 612, 1497], [843, 831, 1284, 1503], [1501, 835, 1976, 1503], [2171, 836, 2652, 1501]],
    ax: [334, 1011, 1696, 2372, 331, 1010, 1694, 2372],
    muzzle: [[609, 352], [1290, 353], [1972, 353], [2646, 343], [612, 1111], [1284, 1125], [1976, 1123], [2652, 1130]],
  },
  kiran: {
    rects: [[158, 71, 574, 736], [858, 76, 1284, 737], [1468, 77, 1968, 735], [2152, 84, 2628, 734], [135, 836, 605, 1502], [831, 833, 1281, 1504], [1477, 834, 1974, 1502], [2194, 834, 2648, 1505]],
    ax: [325, 1020, 1706, 2362, 324, 1008, 1694, 2370],
    muzzle: [[574, 356], [1284, 311], [1968, 307], [2628, 297], [605, 1068], [1281, 1085], [1974, 1096], [2648, 1089]],
  },
  striker: {
    rects: [[150, 75, 597, 736], [795, 82, 1280, 731], [1546, 72, 1965, 740], [2164, 82, 2646, 736], [140, 842, 603, 1499], [811, 848, 1287, 1494], [1549, 842, 1971, 1508], [2166, 848, 2645, 1500]],
    ax: [326, 1003, 1686, 2369, 319, 1000, 1681, 2356],
    muzzle: [[597, 348], [1280, 329], [1965, 313], [2646, 315], [603, 1091], [1287, 1080], [1971, 1076], [2645, 1074]],
  },
  khukuri: {
    rects: [[158, 75, 574, 735], [860, 80, 1284, 738], [1466, 84, 1971, 736], [2163, 87, 2628, 736], [141, 841, 608, 1499], [861, 842, 1289, 1505], [1522, 846, 1977, 1506], [2184, 834, 2650, 1506]],
    ax: [323, 1016, 1711, 2361, 324, 1004, 1688, 2354],
    muzzle: [[574, 355], [1284, 316], [1971, 319], [2628, 300], [608, 1070], [1289, 1087], [1977, 1104], [2650, 1088]],
  },
};
export const HERO_WALK_URL = (f: FighterId) => `/sprites/contra/${f}_contra_walk.webp`;
const walkImgs = new Map<FighterId, HTMLImageElement>();
const walks = new Map<FighterId, HeroSheet>();
function walkImg(f: GunHero): HTMLImageElement {
  let i = walkImgs.get(f);
  if (!i) {
    i = new Image();
    i.decoding = 'async';
    i.onload = () => heroWalk(f); // key + slice as soon as it arrives, not on the first walking frame
    i.src = HERO_WALK_URL(f);
    walkImgs.set(f, i);
  }
  return i;
}

/**
 * The 8 keyed walk frames for a hero (null until loaded). Every frame is anchored bottom-centre: ay is the frame's
 * lowest foot pixel (anchorY = 1.0) and ax the head centre, so the cycle never jitters vertically or sideways. The
 * scale matches the hero's idle frame so switching between walk and the other poses keeps the same size.
 */
export function heroWalk(f: FighterId): HeroSheet | null {
  if (f === 'original') return originalSheets()?.walk ?? null;
  const done = walks.get(f);
  if (done) return done;
  const im = walkImg(f);
  if (!im.complete || !im.naturalWidth) return null;
  const t = WALK[f];
  const hs = t.rects.map((r) => r[3] - r[1]).sort((a, b) => a - b);
  const outK = OUT_STAND_PX / ((hs[3] + hs[4]) / 2); // median figure height -> the idle pose's cached height
  const pad = 6;
  const frames: HeroFrame[] = [];
  for (let i = 0; i < 8; i++) {
    const [x0, y0, x1, y1] = t.rects[i];
    const sx = Math.max(0, x0 - pad);
    const sy = Math.max(0, y0 - pad);
    const ex = Math.min(2720, x1 + pad);
    const ey = Math.min(1530, y1 + pad);
    const w = Math.ceil((ex - sx) * outK);
    const h = Math.ceil((ey - sy) * outK);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, sx * SHEET_SCALE, sy * SHEET_SCALE, (ex - sx) * SHEET_SCALE, (ey - sy) * SHEET_SCALE, 0, 0, w, h);
    chromaKey(g, w, h);
    const m = t.muzzle[i];
    frames.push({ c, ax: (t.ax[i] - sx) * outK, ay: (y1 + 1 - sy) * outK, mx: (m[0] - sx) * outK, my: (m[1] - sy) * outK });
  }
  const sh: HeroSheet = { frames, k: HERO_H / OUT_STAND_PX };
  walks.set(f, sh);
  return sh;
}

// ------------------------------------------------------------------ diagonal-up run-and-fire sheets
// <hero>_contra_rundiag.webp: 2x4 grid, 2720x1530 at 60%, #00FF00, baked muzzle flames painted out offline.
// Measured: figure bbox (top = head, bottom = lowest foot, right = barrel tip), head-centre x, barrel tip.
// Abhas' sheet is a mixed pose sheet (stand, 4 run, jump, kneel, hurt): only its run frames 1-4 cycle.
interface DiagTemplate { rects: Rect[]; ax: number[]; muzzle: Array<[number, number]>; cycle: number[] }
const ALL8 = [0, 1, 2, 3, 4, 5, 6, 7];
const DIAG: Record<GunHero, DiagTemplate> = {
  khukuri: {
    rects: [[158, 75, 574, 735], [757, 78, 1261, 732], [1406, 85, 1944, 734], [2111, 86, 2606, 734], [94, 851, 567, 1502], [835, 808, 1238, 1377], [1483, 1020, 1967, 1502], [2186, 874, 2576, 1502]],
    ax: [323, 1018, 1697, 2362, 296, 988, 1661, 2228],
    muzzle: [[571, 123], [1258, 141], [1941, 144], [2603, 156], [564, 879], [1235, 911], [1963, 1168], [2573, 907]],
    cycle: [1, 2, 3, 4],
  },
  striker: {
    rects: [[94, 88, 568, 737], [818, 88, 1256, 734], [1539, 84, 1944, 737], [2111, 87, 2606, 735], [94, 851, 571, 1502], [863, 858, 1253, 1503], [1508, 862, 1929, 1502], [2131, 852, 2608, 1501]],
    ax: [297, 999, 1686, 2345, 297, 980, 1664, 2333],
    muzzle: [[565, 117], [1253, 152], [1941, 141], [2601, 152], [566, 866], [1250, 895], [1926, 895], [2604, 874]],
    cycle: ALL8,
  },
  saroj: {
    rects: [[158, 75, 566, 736], [756, 77, 1249, 733], [1405, 84, 1936, 734], [2111, 86, 2602, 734], [94, 849, 568, 1502], [771, 852, 1248, 1505], [1555, 853, 1932, 1503], [2217, 854, 2572, 1502]],
    ax: [324, 1018, 1691, 2363, 296, 975, 1655, 2309],
    muzzle: [[563, 146], [1246, 157], [1933, 153], [2599, 154], [564, 876], [1245, 884], [1928, 871], [2567, 913]],
    cycle: ALL8,
  },
  kiran: {
    rects: [[158, 71, 559, 735], [756, 76, 1245, 733], [1406, 85, 1927, 734], [2111, 84, 2600, 734], [94, 847, 570, 1502], [783, 852, 1253, 1499], [1487, 855, 1941, 1503], [2182, 853, 2606, 1503]],
    ax: [325, 999, 1688, 2363, 296, 978, 1671, 2335],
    muzzle: [[555, 144], [1242, 156], [1924, 155], [2597, 145], [566, 866], [1250, 892], [1938, 897], [2603, 884]],
    cycle: ALL8,
  },
};
const diagImgs = new Map<FighterId, HTMLImageElement>();
const diags = new Map<FighterId, HeroSheet>();
function diagImg(f: GunHero): HTMLImageElement {
  let i = diagImgs.get(f);
  if (!i) {
    i = new Image();
    i.decoding = 'async';
    i.onload = () => heroRunDiag(f);
    i.src = `/sprites/contra/${f}_contra_rundiag.webp`;
    diagImgs.set(f, i);
  }
  return i;
}
/** The keyed diagonal-up run cycle (bottom-centre anchored, idle-pose scale, facing right); null until loaded. */
export function heroRunDiag(f: FighterId): HeroSheet | null {
  if (f === 'original') return originalSheets()?.diag ?? null;
  const done = diags.get(f);
  if (done) return done;
  const im = diagImg(f);
  if (!im.complete || !im.naturalWidth) return null;
  const t = DIAG[f];
  const hs = t.cycle.map((i) => t.rects[i][3] - t.rects[i][1]).sort((a, b) => a - b);
  const outK = OUT_STAND_PX / hs[Math.floor(hs.length / 2)];
  const pad = 6;
  const frames: HeroFrame[] = [];
  for (const i of t.cycle) {
    const [x0, y0, x1, y1] = t.rects[i];
    const sx = Math.max(0, x0 - pad);
    const sy = Math.max(0, y0 - pad);
    const ex = Math.min(2720, x1 + pad);
    const ey = Math.min(1530, y1 + pad);
    const w = Math.ceil((ex - sx) * outK);
    const h = Math.ceil((ey - sy) * outK);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, sx * SHEET_SCALE, sy * SHEET_SCALE, (ex - sx) * SHEET_SCALE, (ey - sy) * SHEET_SCALE, 0, 0, w, h);
    chromaKey(g, w, h);
    const m = t.muzzle[i];
    frames.push({ c, ax: (t.ax[i] - sx) * outK, ay: (y1 + 1 - sy) * outK, mx: (m[0] - sx) * outK, my: (m[1] - sy) * outK });
  }
  const sh: HeroSheet = { frames, k: HERO_H / OUT_STAND_PX };
  diags.set(f, sh);
  return sh;
}

// ------------------------------------------------------------------ straight-up firing pose
// contra_shootup.webp: one row of 4 heroes (Abhas, Manoj, Saroj, Kiran) firing straight up, same 2720x1530 at 60%.
// Measured: body bounds with the baked muzzle flame cut off (top = barrel tip), head top, belt centre x.
interface UpTemplate { rect: Rect; head: number; ax: number; muzzleX: number }
const UP: Record<GunHero, UpTemplate> = {
  khukuri: { rect: [138, 254, 635, 1482], head: 482, ax: 386, muzzleX: 497 },
  striker: { rect: [798, 261, 1287, 1482], head: 481, ax: 1043, muzzleX: 1154 },
  saroj: { rect: [1458, 255, 1941, 1482], head: 486, ax: 1701, muzzleX: 1814 },
  kiran: { rect: [2104, 261, 2589, 1483], head: 477, ax: 2343, muzzleX: 2465 },
};
const UP_URL = '/sprites/contra/contra_shootup.webp';
let upImg: HTMLImageElement | null = null;
const ups = new Map<FighterId, HeroFrame>();
function upImage(): HTMLImageElement {
  if (!upImg) {
    upImg = new Image();
    upImg.decoding = 'async';
    upImg.onload = () => GUN_HEROES.forEach((f) => heroUp(f));
    upImg.src = UP_URL;
  }
  return upImg;
}

/** The keyed straight-up firing frame (feet anchored bottom-centre, same body height as the idle pose); null until loaded. */
export function heroUp(f: FighterId): HeroFrame | null {
  if (f === 'original') return originalSheets()?.up ?? null;
  const done = ups.get(f);
  if (done) return done;
  const im = upImage();
  if (!im.complete || !im.naturalWidth) return null;
  const t = UP[f];
  const [x0, y0, x1, y1] = t.rect;
  const outK = OUT_STAND_PX / (y1 - t.head); // head-to-heel = the cached standing height
  const pad = 6;
  const sx = Math.max(0, x0 - pad);
  const sy = y0 + 2; // start just under the baked flame
  const ex = Math.min(2720, x1 + pad);
  const ey = Math.min(1530, y1 + pad);
  const w = Math.ceil((ex - sx) * outK);
  const h = Math.ceil((ey - sy) * outK);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, sx * SHEET_SCALE, sy * SHEET_SCALE, (ex - sx) * SHEET_SCALE, (ey - sy) * SHEET_SCALE, 0, 0, w, h);
  chromaKey(g, w, h);
  const fr: HeroFrame = { c, ax: (t.ax - sx) * outK, ay: (y1 + 1 - sy) * outK, mx: (t.muzzleX - sx) * outK, my: 0 };
  ups.set(f, fr);
  return fr;
}

// ------------------------------------------------------------------ the Original (Vickey Shrestha)
// No gun: he throws energy blasts from his fists. His frames are his own transparent fight poses
// (/sprites/original/<pose>.webp: bottom-centre anchored on the torso, one pixel scale, facing right), so nothing is
// keyed. Measured per pose: image size, lowest foot pixel row, and the lead glove (where a blast leaves the fist).
interface OriginalPose { w: number; h: number; bottom: number; fist: [number, number] | null }
const ORIGINAL_POSE: Record<string, OriginalPose> = {
  idle: { w: 228, h: 461, bottom: 457, fist: [201, 79] },
  walk: { w: 268, h: 463, bottom: 459, fist: [243, 101] },
  walk_back: { w: 238, h: 462, bottom: 458, fist: [168, 118] },
  punch: { w: 434, h: 465, bottom: 461, fist: [428, 85] },
  low_punch: { w: 406, h: 322, bottom: 318, fist: [401, 101] },
  jump: { w: 224, h: 413, bottom: 409, fist: [219, 81] },
  shoryu2: { w: 270, h: 507, bottom: 504, fist: [212, 4] },
  hit: { w: 318, h: 453, bottom: 449, fist: null },
};
/** idle head-to-heel height in image px: the cached standing height (OUT_STAND_PX), like the painted sheets */
const ORIGINAL_STAND = 458;
interface OriginalSheets { main: HeroSheet; walk: HeroSheet; diag: HeroSheet; up: HeroFrame }
const originalImgs = new Map<string, HTMLImageElement>();
let originalBuilt: OriginalSheets | null = null;
function warmOriginal(): void {
  for (const n of Object.keys(ORIGINAL_POSE)) {
    if (originalImgs.has(n)) continue;
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => originalSheets();
    i.src = `/sprites/original/${n}.webp`;
    originalImgs.set(n, i);
  }
}
function originalFrame(n: string, outK: number): HeroFrame | null {
  const im = originalImgs.get(n);
  const p = ORIGINAL_POSE[n];
  if (!im || !p || !im.complete || !im.naturalWidth) return null;
  const c = document.createElement('canvas');
  c.width = Math.ceil(p.w * outK);
  c.height = Math.ceil((p.bottom + 1) * outK);
  const g = c.getContext('2d');
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, p.w, p.bottom + 1, 0, 0, c.width, c.height);
  return {
    c,
    ax: (p.w / 2) * outK,
    ay: (p.bottom + 1) * outK,
    mx: p.fist ? p.fist[0] * outK : null,
    my: p.fist ? p.fist[1] * outK : null,
  };
}
/**
 * The Original's run & gun frames (null until every pose has loaded). main follows the sheet order (0 stand-fire
 * punch, 1 / 2 stride, 3 run-fire punch, 4 aim up, 5 jump, 6 crouch: low punch, 7 hurt) plus 8: guard (standing,
 * not firing); walk: guard stride cycle; diag / up: the Rising Dragon fist.
 */
function originalSheets(): OriginalSheets | null {
  if (originalBuilt) return originalBuilt;
  warmOriginal();
  const outK = OUT_STAND_PX / ORIGINAL_STAND;
  const fr: Record<string, HeroFrame> = {};
  for (const n of Object.keys(ORIGINAL_POSE)) {
    const f = originalFrame(n, outK);
    if (!f) return null;
    fr[n] = f;
  }
  const k = HERO_H / OUT_STAND_PX;
  originalBuilt = {
    main: { k, frames: [fr.punch, fr.walk, fr.walk_back, fr.punch, fr.shoryu2, fr.jump, fr.low_punch, fr.hit, fr.idle] },
    walk: { k, frames: [fr.walk, fr.walk, fr.idle, fr.idle, fr.walk_back, fr.walk_back, fr.idle, fr.idle] },
    diag: { k, frames: [fr.shoryu2] },
    up: fr.shoryu2,
  };
  return originalBuilt;
}

// ------------------------------------------------------------------ Stage 2-2 biomech alien runner
// enemy_contra_alien_runner.webp: 2x4 grid on #00FF00, 2720x1530 at 60%. Frames face LEFT.
// [0..3] sprint, [4] spit, [5] pounce, [6] death flash, [7] smoke. Rect = [x0,y0,x1,y1,anchorX] in sheet px.
const ALIEN_RECTS: Array<[number, number, number, number, number]> = [
  [52, 176, 675, 661, 287], [732, 202, 1351, 610, 940], [1425, 257, 2017, 672, 1617], [2098, 211, 2688, 655, 2293],
  [79, 947, 639, 1444, 317], [726, 835, 1299, 1401, 982], [1463, 880, 1984, 1449, 1675], [2110, 923, 2626, 1358, 2348],
];
/** sheet px -> world units (sprint frame ~485px tall -> ~150 world) */
const ALIEN_K = 0.31;
let alienImg: HTMLImageElement | null = null;
let alienFrames: Spr[] | null = null;
export function warmAlien(): void {
  if (alienImg) return;
  alienImg = new Image();
  alienImg.decoding = 'async';
  alienImg.onload = () => alienSprites();
  alienImg.src = '/sprites/contra/enemy_contra_alien_runner.webp';
}
/** Keyed alien frames (bottom-centre anchored, facing left; blit with flip to face right); null until loaded. */
export function alienSprites(): Spr[] | null {
  if (alienFrames) return alienFrames;
  const im = alienImg;
  if (!im || !im.complete || !im.naturalWidth) return null;
  // one canvas for the whole sheet keyed once, then each frame copied out
  const out: Spr[] = [];
  ALIEN_RECTS.forEach(([x0, y0, x1, y1, ax], i) => {
    const pad = 4;
    const sx = Math.max(0, x0 - pad);
    const sy = Math.max(0, y0 - pad);
    const ex = Math.min(2720, x1 + pad);
    const ey = Math.min(1530, y1 + pad);
    const wv = (ex - sx) * ALIEN_K;
    const hv = (ey - sy) * ALIEN_K;
    const c = document.createElement('canvas');
    c.width = Math.ceil(wv * ART_RES);
    c.height = Math.ceil(hv * ART_RES);
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, sx * SHEET_SCALE, sy * SHEET_SCALE, (ex - sx) * SHEET_SCALE, (ey - sy) * SHEET_SCALE, 0, 0, c.width, c.height);
    chromaKey(g, c.width, c.height);
    // feet on the rect bottom; the smoke puff (7) sits on its own base a little higher
    const foot = i === 7 ? Math.min(ey, 1440) : y1;
    out.push({ c, ox: (ax - sx) * ALIEN_K, oy: (foot - sy) * ALIEN_K, w: wv, h: hv });
  });
  if (out.length === ALIEN_RECTS.length) alienFrames = out;
  return alienFrames;
}

// ------------------------------------------------------------------ Stage 2-2 photoreal terrain + foliage
// stage2_2_terrain_foliage.webp: 2x4 on #00FF00, 2720x1530 at 60%. Top row: grass/moss cap strip, rock & soil
// fill, left cliff cap, right cliff cap. Bottom row: tall palm, angled palm, fern / broad-leaf bush, reeds & shrubs.
const TERRAIN_RECTS: Rect[] = [
  // (the soil fill is cropped inside its jagged top edge so it tiles fully opaque)
  [51, 149, 627, 417], [736, 195, 1302, 673], [1478, 159, 1988, 678], [2092, 159, 2600, 678],
  [129, 868, 557, 1443], [815, 962, 1247, 1443], [1412, 1156, 1988, 1444], [2092, 1133, 2667, 1444],
];
export interface TerrainArt {
  /** keyed cells (moonlit), canvas px; w / h = canvas size */
  grass: HTMLCanvasElement;
  capL: HTMLCanvasElement;
  capR: HTMLCanvasElement;
  palm: HTMLCanvasElement;
  palm2: HTMLCanvasElement;
  fern: HTMLCanvasElement;
  reeds: HTMLCanvasElement;
  /** the rock & soil fill mirrored 2x2 so it tiles without seams (use as a pattern) */
  soil: HTMLCanvasElement;
}
let terrainImg: HTMLImageElement | null = null;
let terrain: TerrainArt | null = null;
export function warmTerrain(): void {
  if (terrainImg) return;
  terrainImg = new Image();
  terrainImg.decoding = 'async';
  terrainImg.onload = () => terrainArt();
  terrainImg.src = '/sprites/contra/stage2_2_terrain_foliage.webp';
}
/** keyed once into offscreen canvases (tight crop, 1px de-spill, a cool moonlight grade); null until loaded */
export function terrainArt(): TerrainArt | null {
  if (terrain) return terrain;
  const im = terrainImg;
  if (!im || !im.complete || !im.naturalWidth) return null;
  const cells = TERRAIN_RECTS.map(([x0, y0, x1, y1], i) => {
    const w = Math.round((x1 - x0 + 1) * SHEET_SCALE);
    const h = Math.round((y1 - y0 + 1) * SHEET_SCALE);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return c;
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, x0 * SHEET_SCALE, y0 * SHEET_SCALE, w, h, 0, 0, w, h);
    if (i !== 1) chromaKey(g, w, h);
    // moonlit night grade to sit in the Pokhara night: cooler, darker, foliage keeps its sheen
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = i >= 4 ? 'rgba(14,34,64,0.34)' : 'rgba(12,22,46,0.32)';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    return c;
  });
  const src = cells[1];
  const soil = document.createElement('canvas');
  soil.width = src.width * 2;
  soil.height = src.height * 2;
  const sg = soil.getContext('2d');
  if (sg) {
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        sg.save();
        sg.translate(i ? soil.width : 0, j ? soil.height : 0);
        sg.scale(i ? -1 : 1, j ? -1 : 1);
        sg.drawImage(src, 0, 0);
        sg.restore();
      }
    }
  }
  terrain = { grass: cells[0], capL: cells[2], capR: cells[3], palm: cells[4], palm2: cells[5], fern: cells[6], reeds: cells[7], soil };
  return terrain;
}

/** Strip the neon-green backdrop (soft edge) and de-spill the green fringe within a pixel of the cut. One-off. */
function chromaKey(g: CanvasRenderingContext2D, w: number, h: number): void {
  const id = g.getImageData(0, 0, w, h);
  const d = id.data;
  const n = w * h;
  const alpha = new Uint8Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const r = d[i];
    const gg = d[i + 1];
    const b = d[i + 2];
    const mx = r > b ? r : b;
    const gn = gg - mx; // greenness
    let a = 255;
    if (gg > 80 && gn > 22) a = gn >= 70 ? 0 : Math.round(255 * (1 - (gn - 22) / 48));
    alpha[p] = a;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      const a = alpha[p];
      if (a === 0) {
        d[i + 3] = 0;
        continue;
      }
      // fringe = partially keyed, or touching a keyed pixel
      const edge =
        a < 255 ||
        (x > 0 && alpha[p - 1] < 255) || (x < w - 1 && alpha[p + 1] < 255) ||
        (y > 0 && alpha[p - w] < 255) || (y < h - 1 && alpha[p + w] < 255);
      if (edge) {
        const r = d[i];
        const b = d[i + 2];
        const cap = Math.max(r, b) + 6;
        if (d[i + 1] > cap) d[i + 1] = cap;
      }
      d[i + 3] = a;
    }
  }
  g.putImageData(id, 0, 0);
}

// ------------------------------------------------------------------ pre-rendered sprites
export const ART_RES = 1.6;
export interface Spr {
  c: HTMLCanvasElement;
  /** origin (feet / pivot) in world units from the canvas top-left */
  ox: number;
  oy: number;
  w: number;
  h: number;
}
function mk(wv: number, hv: number, ox: number, oy: number, draw: (g: CanvasRenderingContext2D) => void): Spr {
  const c = document.createElement('canvas');
  c.width = Math.ceil(wv * ART_RES);
  c.height = Math.ceil(hv * ART_RES);
  const g = c.getContext('2d');
  if (g) {
    g.scale(ART_RES, ART_RES);
    g.translate(ox, oy);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g);
  }
  return { c, ox, oy, w: wv, h: hv };
}
/** draw a sprite with its origin at (x,y); flip mirrors it (sprites are authored facing right) */
export function blit(ctx: CanvasRenderingContext2D, s: Spr, x: number, y: number, flip = false, scale = 1): void {
  if (flip) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-scale, scale);
    ctx.drawImage(s.c, -s.ox, -s.oy, s.w, s.h);
    ctx.restore();
  } else {
    ctx.drawImage(s.c, x - s.ox * scale, y - s.oy * scale, s.w * scale, s.h * scale);
  }
}
/** draw a part rotated about its pivot */
export function part(ctx: CanvasRenderingContext2D, s: Spr, x: number, y: number, ang: number): void {
  ctx.save();
  ctx.translate(x, y);
  if (ang) ctx.rotate(ang);
  ctx.drawImage(s.c, -s.ox, -s.oy, s.w, s.h);
  ctx.restore();
}

const TAU = Math.PI * 2;
function vgrad(g: CanvasRenderingContext2D, y0: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}
/** two-segment limb; angles measured from straight down, + = forward (+x) */
function limb(g: CanvasRenderingContext2D, x: number, y: number, a1: number, l1: number, a2: number, l2: number, w1: number, w2: number, col: string, dark: string): [number, number] {
  const kx = x + Math.sin(a1) * l1;
  const ky = y + Math.cos(a1) * l1;
  const fx = kx + Math.sin(a2) * l2;
  const fy = ky + Math.cos(a2) * l2;
  g.strokeStyle = dark;
  g.lineWidth = w1 + 2.4;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(kx, ky);
  g.stroke();
  g.lineWidth = w2 + 2.4;
  g.beginPath();
  g.moveTo(kx, ky);
  g.lineTo(fx, fy);
  g.stroke();
  g.strokeStyle = col;
  g.lineWidth = w1;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(kx, ky);
  g.stroke();
  g.lineWidth = w2;
  g.beginPath();
  g.moveTo(kx, ky);
  g.lineTo(fx, fy);
  g.stroke();
  return [fx, fy];
}
function claws(g: CanvasRenderingContext2D, x: number, y: number, dir: number, len: number, col: string): void {
  g.strokeStyle = col;
  g.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + dir * len * 0.7, y - 1 + i * 1.5, x + dir * len, y + 2 + i * 2);
    g.stroke();
  }
}
function eye(g: CanvasRenderingContext2D, x: number, y: number, r: number, iris = '#f59e0b'): void {
  g.fillStyle = '#120a04';
  g.beginPath();
  g.ellipse(x, y, r * 1.25, r, 0, 0, TAU);
  g.fill();
  g.fillStyle = iris;
  g.beginPath();
  g.ellipse(x, y, r * 0.9, r * 0.75, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#000';
  g.fillRect(x - r * 0.15, y - r * 0.7, r * 0.3, r * 1.4);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.3, r * 0.22, 0, TAU);
  g.fill();
}
function teeth(g: CanvasRenderingContext2D, x0: number, x1: number, y: number, n: number, len: number, down = true): void {
  g.fillStyle = '#f5f0dc';
  const step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + step * i;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + step * 0.5, y + (down ? len : -len));
    g.lineTo(x + step, y);
    g.fill();
  }
}
function rivets(g: CanvasRenderingContext2D, pts: Array<[number, number]>, r = 1.6): void {
  for (const [x, y] of pts) {
    g.fillStyle = '#1b1f27';
    g.beginPath();
    g.arc(x, y + 0.5, r, 0, TAU);
    g.fill();
    g.fillStyle = '#c6ccd6';
    g.beginPath();
    g.arc(x - 0.4, y - 0.4, r * 0.55, 0, TAU);
    g.fill();
  }
}

// ---- raptor (facing right, feet at origin, ~ 120 x 96)
function drawRaptor(g: CanvasRenderingContext2D, ph: number, mode: 'run' | 'leap'): void {
  const s = Math.sin(ph * TAU);
  const c = Math.cos(ph * TAU);
  const bob = mode === 'run' ? Math.abs(c) * 3 : 0;
  g.translate(0, -bob);
  const top = '#3d5a2b';
  const belly = '#d6c38e';
  const dark = '#1a2612';
  const legC = '#4a6532';
  // far leg
  const hipX = -4;
  const hipY = -50;
  const la = mode === 'leap' ? -0.9 : -s * 0.85;
  const lb = mode === 'leap' ? 0.7 : s * 0.85;
  g.globalAlpha = 0.85;
  const f1 = limb(g, hipX, hipY, lb, 24, lb - 0.9 + (mode === 'leap' ? 0.4 : Math.max(0, -c) * 0.8), 26, 11, 7, '#334a24', dark);
  claws(g, f1[0], f1[1], 1, 12, '#2a2418');
  g.globalAlpha = 1;
  // tail
  g.fillStyle = vgrad(g, -72, -40, [[0, top], [0.7, '#5b7a3c'], [1, belly]]);
  g.strokeStyle = dark;
  g.lineWidth = 1.6;
  const tw = Math.sin(ph * TAU + 1) * 5;
  g.beginPath();
  g.moveTo(-6, -66);
  g.quadraticCurveTo(-50, -70 + tw * 0.4, -104, -62 + tw);
  g.quadraticCurveTo(-52, -52 + tw * 0.5, -4, -42);
  g.closePath();
  g.fill();
  g.stroke();
  // body
  g.fillStyle = vgrad(g, -78, -38, [[0, top], [0.55, '#55753a'], [0.75, '#b8a873'], [1, belly]]);
  g.beginPath();
  g.ellipse(6, -58, 32, 17, -0.18, 0, TAU);
  g.fill();
  g.stroke();
  // stripes
  g.strokeStyle = 'rgba(26,38,18,0.55)';
  g.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(-30 + i * 12, -72 + i * 1.2);
    g.lineTo(-24 + i * 12, -60 + i * 1.2);
    g.stroke();
  }
  // orange flank stripe
  g.strokeStyle = 'rgba(217,119,43,0.7)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-34, -56);
  g.quadraticCurveTo(0, -50, 30, -60);
  g.stroke();
  // neck + head
  g.fillStyle = vgrad(g, -100, -56, [[0, top], [1, '#6f8a4a']]);
  g.strokeStyle = dark;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(22, -70);
  g.quadraticCurveTo(36, -82, 40, -98);
  g.lineTo(52, -96);
  g.quadraticCurveTo(46, -76, 34, -56);
  g.closePath();
  g.fill();
  g.stroke();
  const jaw = mode === 'leap' ? 0.35 : 0.12 + Math.max(0, s) * 0.08;
  // lower jaw
  g.save();
  g.translate(46, -96);
  g.rotate(jaw);
  g.fillStyle = '#b9a779';
  g.beginPath();
  g.moveTo(0, 2);
  g.lineTo(32, 4);
  g.lineTo(30, 9);
  g.lineTo(2, 10);
  g.closePath();
  g.fill();
  g.stroke();
  teeth(g, 6, 30, 3, 6, -3.5, false);
  g.restore();
  // skull
  g.fillStyle = vgrad(g, -110, -90, [[0, '#2f4720'], [1, '#6c8749']]);
  g.beginPath();
  g.moveTo(38, -100);
  g.quadraticCurveTo(46, -112, 62, -108);
  g.quadraticCurveTo(76, -104, 82, -98);
  g.lineTo(80, -94);
  g.lineTo(48, -92);
  g.closePath();
  g.fill();
  g.stroke();
  teeth(g, 54, 80, -94, 7, 3.5);
  eye(g, 54, -103, 2.6, '#facc15');
  g.fillStyle = '#1a2612';
  g.beginPath();
  g.arc(78, -100, 0.9, 0, TAU);
  g.fill();
  // arm
  g.strokeStyle = '#4a6532';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(28, -58);
  g.lineTo(36 + s * 2, -48);
  g.stroke();
  claws(g, 36 + s * 2, -48, 1, 7, '#2a2418');
  // near leg
  g.fillStyle = vgrad(g, -66, -36, [[0, '#56753a'], [1, '#3a5228']]);
  g.beginPath();
  g.ellipse(hipX + 2, hipY + 4, 13, 16, 0.2 + la * 0.3, 0, TAU);
  g.fill();
  g.stroke();
  const f2 = limb(g, hipX + 4, hipY + 10, la, 22, la - 0.9 + (mode === 'leap' ? 0.5 : Math.max(0, c) * 0.8), 28, 10, 7, legC, dark);
  claws(g, f2[0], f2[1], 1, 13, '#2a2418');
  // sickle claw
  g.strokeStyle = '#ece3c6';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(f2[0] + 2, f2[1] - 3);
  g.quadraticCurveTo(f2[0] + 8, f2[1] - 10, f2[0] + 11, f2[1] - 4);
  g.stroke();
}

// ---- dilophosaur (feet at origin, ~ 110 x 120): frill opens to spit
function drawDilo(g: CanvasRenderingContext2D, ph: number, frill: number): void {
  const s = Math.sin(ph * TAU);
  const top = '#2f4f4a';
  const belly = '#d9cfa4';
  const dark = '#122220';
  const hipY = -54;
  limb(g, -6, hipY, -s * 0.5, 26, -s * 0.5 - 0.5, 28, 11, 7, '#2a4440', dark);
  g.fillStyle = vgrad(g, -74, -40, [[0, top], [1, belly]]);
  g.strokeStyle = dark;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-8, -70);
  g.quadraticCurveTo(-50, -74, -88, -64);
  g.quadraticCurveTo(-48, -52, -6, -46);
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.ellipse(4, -62, 28, 18, -0.4, 0, TAU);
  g.fill();
  g.stroke();
  // spots
  g.fillStyle = 'rgba(234,179,8,0.55)';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(-20 + i * 7, -70 + (i % 2) * 6, 2.2, 0, TAU);
    g.fill();
  }
  // neck
  g.fillStyle = vgrad(g, -112, -60, [[0, top], [1, '#4f7068']]);
  g.beginPath();
  g.moveTo(14, -74);
  g.quadraticCurveTo(22, -96, 24, -110);
  g.lineTo(36, -108);
  g.quadraticCurveTo(34, -86, 26, -60);
  g.closePath();
  g.fill();
  g.stroke();
  // frill (behind the head)
  if (frill > 0.05) {
    const fr = 10 + frill * 20;
    g.fillStyle = 'rgba(220,38,38,0.85)';
    g.strokeStyle = '#4c0519';
    g.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI * 0.9 + (i / 8) * Math.PI * 1.3;
      const r = fr * (i % 2 ? 0.75 : 1);
      g.lineTo(28 + Math.cos(a) * r, -108 + Math.sin(a) * r);
    }
    g.lineTo(28, -108);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(253,224,71,0.8)';
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI * 0.7 + i * 0.45;
      g.beginPath();
      g.arc(28 + Math.cos(a) * fr * 0.55, -108 + Math.sin(a) * fr * 0.55, 2, 0, TAU);
      g.fill();
    }
  }
  // head with twin crest
  g.fillStyle = vgrad(g, -124, -100, [[0, '#24403b'], [1, '#5f8077']]);
  g.strokeStyle = dark;
  g.beginPath();
  g.moveTo(24, -112);
  g.quadraticCurveTo(36, -122, 58, -114);
  g.lineTo(60, -106);
  g.lineTo(34, -102);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#c2410c';
  g.beginPath();
  g.moveTo(30, -116);
  g.quadraticCurveTo(38, -134, 50, -118);
  g.closePath();
  g.fill();
  g.stroke();
  const open = frill * 0.4;
  g.save();
  g.translate(34, -104);
  g.rotate(open);
  g.fillStyle = '#c9bd92';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(24, 0);
  g.lineTo(22, 5);
  g.lineTo(0, 6);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  teeth(g, 40, 58, -106, 5, 3);
  eye(g, 40, -113, 2.3, '#fde047');
  g.strokeStyle = '#2f4f4a';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(18, -62);
  g.lineTo(26, -54);
  g.stroke();
  limb(g, 0, hipY + 4, s * 0.5, 24, s * 0.5 - 0.5, 28, 12, 8, '#3a5b55', dark);
}

// ---- armored triceratops with alien tech plating (feet at origin, ~ 200 x 120)
function drawTrike(g: CanvasRenderingContext2D, ph: number): void {
  const s = Math.sin(ph * TAU);
  const dark = '#1f1a14';
  const skin = '#6b5a42';
  const legs = (near: boolean) => {
    const off = near ? 0 : Math.PI;
    const col = near ? '#5d4d38' : '#4a3d2c';
    for (const [x, o] of [[-50, 0], [40, Math.PI * 0.5]] as Array<[number, number]>) {
      const a = Math.sin(ph * TAU + off + o) * 0.35;
      g.strokeStyle = dark;
      g.lineWidth = 22;
      g.beginPath();
      g.moveTo(x, -50);
      g.lineTo(x + Math.sin(a) * 40, -6);
      g.stroke();
      g.strokeStyle = col;
      g.lineWidth = 19;
      g.stroke();
      g.fillStyle = '#2e261c';
      g.beginPath();
      g.ellipse(x + Math.sin(a) * 40, -4, 13, 5, 0, 0, TAU);
      g.fill();
    }
  };
  legs(false);
  // tail
  g.fillStyle = vgrad(g, -80, -40, [[0, '#4e4231'], [1, '#8b7a5a']]);
  g.strokeStyle = dark;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-70, -78);
  g.quadraticCurveTo(-112, -70 + s * 2, -128, -56);
  g.quadraticCurveTo(-100, -50, -70, -48);
  g.closePath();
  g.fill();
  g.stroke();
  // body
  g.fillStyle = vgrad(g, -112, -36, [[0, '#4a3e2e'], [0.5, skin], [1, '#a8936c']]);
  g.beginPath();
  g.ellipse(-8, -70, 76, 40, 0, 0, TAU);
  g.fill();
  g.stroke();
  // alien armor plates on the back
  for (let i = 0; i < 4; i++) {
    const x = -62 + i * 30;
    g.fillStyle = vgrad(g, -114, -88, [[0, '#9aa3b2'], [0.5, '#4b5563'], [1, '#1f2937']]);
    g.strokeStyle = '#0b0f17';
    g.beginPath();
    g.moveTo(x - 14, -94 - (i === 1 || i === 2 ? 6 : 0));
    g.lineTo(x + 2, -112 + (i === 0 || i === 3 ? 8 : 0));
    g.lineTo(x + 18, -94);
    g.lineTo(x + 14, -84);
    g.lineTo(x - 10, -84);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#22d3ee';
    g.fillRect(x - 2, -94, 8, 2.2);
  }
  rivets(g, [[-70, -88], [-40, -92], [-10, -94], [20, -92], [50, -88]]);
  // head + frill
  g.save();
  g.translate(64, -66);
  g.rotate(Math.sin(ph * TAU) * 0.04);
  g.fillStyle = vgrad(g, -60, 30, [[0, '#8a6f4a'], [0.6, '#b48a52'], [1, '#6b5537']]);
  g.strokeStyle = dark;
  g.beginPath();
  g.moveTo(-14, 16);
  g.quadraticCurveTo(-30, -36, 2, -58);
  g.quadraticCurveTo(26, -40, 22, 0);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#c2410c';
  for (let i = 0; i < 6; i++) {
    const a = -2.4 + i * 0.36;
    g.beginPath();
    g.arc(-2 + Math.cos(a) * 34, -18 + Math.sin(a) * 34, 3.4, 0, TAU);
    g.fill();
  }
  g.fillStyle = vgrad(g, -20, 30, [[0, '#7a6548'], [1, '#a8936c']]);
  g.beginPath();
  g.moveTo(0, -10);
  g.quadraticCurveTo(30, -18, 50, 4);
  g.lineTo(56, 16);
  g.quadraticCurveTo(30, 24, 4, 22);
  g.closePath();
  g.fill();
  g.stroke();
  // horns
  g.fillStyle = '#efe6cf';
  g.strokeStyle = '#4a3f2a';
  g.lineWidth = 1.4;
  for (const [hx, hy, len, ang] of [[14, -12, 46, -0.55], [24, -10, 40, -0.42], [46, 2, 18, -0.9]] as Array<[number, number, number, number]>) {
    g.beginPath();
    g.moveTo(hx - 4, hy);
    g.lineTo(hx + Math.cos(ang) * len, hy + Math.sin(ang) * len);
    g.lineTo(hx + 5, hy + 2);
    g.closePath();
    g.fill();
    g.stroke();
  }
  // cyber eye
  g.fillStyle = '#ef4444';
  g.beginPath();
  g.arc(22, -2, 3.6, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(254,202,202,0.9)';
  g.beginPath();
  g.arc(21, -3, 1.3, 0, TAU);
  g.fill();
  g.restore();
  legs(true);
}

// ---- ankylosaur bruiser (feet at origin, ~ 220 x 90), tail club swing 0..1
function drawAnkylo(g: CanvasRenderingContext2D, ph: number, swing: number): void {
  const dark = '#1c1a12';
  for (const near of [false, true]) {
    for (const [x, o] of [[-46, 0], [42, Math.PI * 0.5]] as Array<[number, number]>) {
      const a = Math.sin(ph * TAU + (near ? 0 : Math.PI) + o) * 0.3;
      g.strokeStyle = dark;
      g.lineWidth = 20;
      g.beginPath();
      g.moveTo(x, -36);
      g.lineTo(x + Math.sin(a) * 30, -5);
      g.stroke();
      g.strokeStyle = near ? '#6b6447' : '#555036';
      g.lineWidth = 17;
      g.stroke();
    }
    if (!near) {
      // tail with club
      g.save();
      g.translate(-80, -48);
      g.rotate(-0.15 - swing * 0.9);
      g.fillStyle = vgrad(g, -14, 12, [[0, '#4f4a32'], [1, '#7c7553']]);
      g.strokeStyle = dark;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -12);
      g.quadraticCurveTo(-40, -8, -74, -2);
      g.lineTo(-74, 6);
      g.quadraticCurveTo(-40, 10, 0, 12);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = vgrad(g, -16, 16, [[0, '#94a3b8'], [1, '#334155']]);
      g.beginPath();
      g.ellipse(-82, 2, 18, 13, 0, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = '#a3e635';
      g.beginPath();
      g.arc(-82, 2, 4, 0, TAU);
      g.fill();
      g.restore();
      // shell
      g.fillStyle = vgrad(g, -96, -30, [[0, '#5b5640'], [0.6, '#7d7656'], [1, '#a59c74']]);
      g.strokeStyle = dark;
      g.beginPath();
      g.moveTo(-90, -36);
      g.quadraticCurveTo(-60, -100, 10, -96);
      g.quadraticCurveTo(80, -92, 92, -40);
      g.quadraticCurveTo(0, -24, -90, -36);
      g.closePath();
      g.fill();
      g.stroke();
      // osteoderm spikes (alien metal-capped)
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        const x = -84 + t * 170;
        const y = -38 - Math.sin(t * Math.PI) * 58;
        g.fillStyle = i % 3 === 1 ? '#94a3b8' : '#d6cfae';
        g.beginPath();
        g.moveTo(x - 7, y + 4);
        g.lineTo(x, y - 12);
        g.lineTo(x + 7, y + 4);
        g.closePath();
        g.fill();
        g.stroke();
      }
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < 6; i++) {
          g.fillStyle = 'rgba(30,28,18,0.35)';
          g.beginPath();
          g.ellipse(-60 + i * 24 + r * 12, -74 + r * 20, 9, 6, 0, 0, TAU);
          g.fill();
        }
      }
      // head
      g.fillStyle = vgrad(g, -60, -20, [[0, '#5b5640'], [1, '#8a8262']]);
      g.beginPath();
      g.moveTo(84, -56);
      g.quadraticCurveTo(112, -62, 120, -40);
      g.lineTo(112, -26);
      g.quadraticCurveTo(96, -24, 84, -32);
      g.closePath();
      g.fill();
      g.stroke();
      eye(g, 104, -46, 2.6, '#a3e635');
    }
  }
}

// ---- pterosaur (centre at origin, wingspan ~170): wing beat 0..1
function drawPtero(g: CanvasRenderingContext2D, beat: number): void {
  const w = Math.sin(beat * TAU); // -1..1
  const dark = '#2a1712';
  const memb = 'rgba(160,82,45,0.92)';
  const wing = (side: number) => {
    const tipY = -w * 46 * side - 4;
    g.fillStyle = side > 0 ? memb : 'rgba(120,60,34,0.92)';
    g.strokeStyle = dark;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-10, -4);
    g.quadraticCurveTo(-30, tipY * 0.6 - 10, -84, tipY);
    g.quadraticCurveTo(-48, tipY * 0.3 + 10, -18, 8);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = 'rgba(42,23,18,0.5)';
    g.beginPath();
    g.moveTo(-14, 0);
    g.lineTo(-60, tipY * 0.75);
    g.stroke();
  };
  g.save();
  g.scale(1, 1);
  wing(-1);
  g.restore();
  // body
  g.fillStyle = vgrad(g, -14, 14, [[0, '#6b3a24'], [1, '#c08457']]);
  g.strokeStyle = dark;
  g.beginPath();
  g.ellipse(0, 0, 26, 9, 0.05, 0, TAU);
  g.fill();
  g.stroke();
  // head, long beak, crest
  g.beginPath();
  g.moveTo(20, -6);
  g.quadraticCurveTo(30, -12, 36, -10);
  g.lineTo(76, -4);
  g.lineTo(36, 0);
  g.closePath();
  g.fillStyle = '#b07040';
  g.fill();
  g.stroke();
  g.fillStyle = '#dc2626';
  g.beginPath();
  g.moveTo(30, -10);
  g.lineTo(6, -30);
  g.lineTo(38, -12);
  g.closePath();
  g.fill();
  g.stroke();
  eye(g, 34, -7, 1.8, '#fbbf24');
  // legs trailing
  g.strokeStyle = dark;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-18, 4);
  g.lineTo(-36, 10);
  g.stroke();
  g.save();
  g.scale(-1, 1);
  g.restore();
  // near wing (mirrored lift)
  g.save();
  g.translate(4, 0);
  const tipY = -w * 52 - 2;
  g.fillStyle = memb;
  g.strokeStyle = dark;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-4, -2);
  g.quadraticCurveTo(-10, tipY * 0.6 - 16, -64, tipY - 8);
  g.quadraticCurveTo(-30, tipY * 0.3 + 6, -6, 9);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

// ---- alien plasma trooper body (no rifle; the rifle aims at runtime), feet at origin, ~120 tall
function drawTrooper(g: CanvasRenderingContext2D, ph: number, walking: boolean): void {
  const s = walking ? Math.sin(ph * TAU) : 0;
  const dark = '#0b0716';
  const armor = '#3b2a5c';
  limb(g, -2, -56, -s * 0.5, 28, -s * 0.5 + Math.max(0, s) * 0.5, 28, 9, 7, '#2a1f40', dark);
  // boots
  limb(g, 2, -56, s * 0.5, 28, s * 0.5 - Math.max(0, -s) * 0.5, 28, 10, 8, armor, dark);
  // torso armor
  g.fillStyle = vgrad(g, -98, -52, [[0, '#5b4690'], [0.5, armor], [1, '#1e1533']]);
  g.strokeStyle = dark;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-14, -96);
  g.lineTo(14, -96);
  g.lineTo(16, -58);
  g.lineTo(-14, -54);
  g.closePath();
  g.fill();
  g.stroke();
  g.strokeStyle = '#4ade80';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-8, -88);
  g.lineTo(0, -80);
  g.lineTo(8, -88);
  g.moveTo(0, -80);
  g.lineTo(0, -64);
  g.stroke();
  g.fillStyle = '#4ade80';
  g.beginPath();
  g.arc(0, -72, 2.6, 0, TAU);
  g.fill();
  // back arm
  g.strokeStyle = '#2a1f40';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(-8, -90);
  g.lineTo(-12 - s * 4, -70);
  g.stroke();
  // big alien head
  g.fillStyle = vgrad(g, -128, -96, [[0, '#a7b8a2'], [1, '#62735d']]);
  g.strokeStyle = '#1d2a1a';
  g.beginPath();
  g.moveTo(0, -97);
  g.bezierCurveTo(-18, -100, -20, -126, -2, -130);
  g.bezierCurveTo(18, -132, 24, -112, 12, -100);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#05060a';
  g.beginPath();
  g.ellipse(9, -113, 6, 3.2, -0.5, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(134,239,172,0.6)';
  g.beginPath();
  g.arc(10, -114, 1.2, 0, TAU);
  g.fill();
}

// ---- bio-alien crawler (feet at origin, ~ 70 x 40)
function drawCrawler(g: CanvasRenderingContext2D, ph: number): void {
  const s = Math.sin(ph * TAU);
  g.strokeStyle = '#2e1065';
  g.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const x = -14 + i * 14;
    const a = (i % 2 ? s : -s) * 6;
    g.beginPath();
    g.moveTo(x, -16);
    g.lineTo(x + a - 8, -24);
    g.lineTo(x + a - 10, 0);
    g.stroke();
    g.beginPath();
    g.moveTo(x + 2, -14);
    g.lineTo(x - a + 10, -22);
    g.lineTo(x - a + 12, 0);
    g.stroke();
  }
  g.fillStyle = vgrad(g, -34, -8, [[0, '#7c3aed'], [0.6, '#5b21b6'], [1, '#c084fc']]);
  g.strokeStyle = '#1e0a3c';
  g.lineWidth = 1.6;
  g.beginPath();
  g.ellipse(-4, -18, 24, 13, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(190,242,100,0.75)';
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(-18 + i * 9, -24, 2, 0, TAU);
    g.fill();
  }
  // head with mandibles
  g.fillStyle = '#4c1d95';
  g.beginPath();
  g.ellipse(22, -16, 11, 9, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.strokeStyle = '#f5d0fe';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(30, -18);
  g.quadraticCurveTo(38, -16 + s * 2, 34, -10);
  g.moveTo(30, -12);
  g.quadraticCurveTo(38, -8 - s * 2, 32, -5);
  g.stroke();
  g.fillStyle = '#bef264';
  g.beginPath();
  g.arc(25, -19, 2.2, 0, TAU);
  g.arc(20, -20, 1.6, 0, TAU);
  g.fill();
}

// ---- organic alien pod (feet at origin, ~ 80 x 96), open 0..1
function drawPod(g: CanvasRenderingContext2D, open: number): void {
  // roots
  g.strokeStyle = '#3b0764';
  g.lineWidth = 5;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(-6 + i * 3, -10);
    g.quadraticCurveTo(-40 + i * 20, -4, -46 + i * 23, 0);
    g.stroke();
  }
  const gap = open * 16;
  for (const side of [-1, 1]) {
    g.fillStyle = vgrad(g, -96, 0, [[0, '#a21caf'], [0.5, '#6b21a8'], [1, '#3b0764']]);
    g.strokeStyle = '#1e0a3c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(side * gap * 0.4, -92 + open * 6);
    g.bezierCurveTo(side * (36 + gap), -84, side * (40 + gap * 0.6), -14, side * 4, -6);
    g.lineTo(side * gap * 0.25, -50);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = 'rgba(232,121,249,0.6)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(side * (gap * 0.4 + 6), -80);
    g.quadraticCurveTo(side * (28 + gap), -50, side * 10, -14);
    g.stroke();
  }
  // inner glow
  const glow = g.createRadialGradient(0, -48, 2, 0, -48, 30);
  glow.addColorStop(0, `rgba(190,242,100,${0.35 + open * 0.6})`);
  glow.addColorStop(1, 'rgba(190,242,100,0)');
  g.fillStyle = glow;
  g.beginPath();
  g.ellipse(0, -48, 14 + gap, 36, 0, 0, TAU);
  g.fill();
}

// ------------------------------------------------------------------ boss parts
function metal(g: CanvasRenderingContext2D, y0: number, y1: number, hue: 'gun' | 'bronze' | 'bone' = 'gun'): CanvasGradient {
  if (hue === 'bronze') return vgrad(g, y0, y1, [[0, '#d8b77a'], [0.25, '#8f6a35'], [0.6, '#5a3f1c'], [1, '#2a1c0b']]);
  if (hue === 'bone') return vgrad(g, y0, y1, [[0, '#d9d2bd'], [0.5, '#8f8775'], [1, '#3a352a']]);
  return vgrad(g, y0, y1, [[0, '#c3cad6'], [0.22, '#6b7686'], [0.6, '#363e4c'], [1, '#141820']]);
}

export interface MechaParts { torso: Spr; head: Spr; jaw: Spr; thigh: Spr; shin: Spr; foot: Spr; cannon: Spr; arm: Spr; tail: Spr }
/** Mid-boss: "GARGANTUAN RAPTOR-MECHA" (authored facing right) */
function buildMecha(): MechaParts {
  const torso = mk(260, 150, 130, 80, (g) => {
    g.fillStyle = metal(g, -80, 70);
    g.strokeStyle = '#06080c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-120, -10);
    g.quadraticCurveTo(-90, -70, 0, -72);
    g.quadraticCurveTo(90, -70, 122, -20);
    g.quadraticCurveTo(110, 50, 20, 62);
    g.quadraticCurveTo(-80, 60, -120, -10);
    g.closePath();
    g.fill();
    g.stroke();
    // armor seams + plates
    g.strokeStyle = 'rgba(0,0,0,0.55)';
    g.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(i * 30, -70 + Math.abs(i) * 4);
      g.quadraticCurveTo(i * 30 + 8, -6, i * 26, 58 - Math.abs(i) * 4);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath();
    g.ellipse(-10, -50, 80, 14, 0, 0, TAU);
    g.fill();
    // hazard stripes
    g.save();
    g.beginPath();
    g.rect(-100, 30, 120, 14);
    g.clip();
    for (let x = -110; x < 30; x += 16) {
      g.fillStyle = '#facc15';
      g.beginPath();
      g.moveTo(x, 30);
      g.lineTo(x + 8, 30);
      g.lineTo(x + 22, 44);
      g.lineTo(x + 14, 44);
      g.fill();
    }
    g.restore();
    // vents
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#0b0d12';
      g.fillRect(-84 + i * 16, -30, 10, 30);
      g.fillStyle = 'rgba(251,146,60,0.85)';
      g.fillRect(-82 + i * 16, -24, 6, 20);
    }
    rivets(g, [[-100, -10], [-70, -54], [-30, -64], [10, -66], [50, -60], [90, -40], [100, 10], [60, 46], [0, 54], [-60, 48]], 2.4);
    // chest core housing
    g.fillStyle = '#0b0d12';
    g.beginPath();
    g.arc(70, 4, 26, 0, TAU);
    g.fill();
    g.strokeStyle = '#94a3b8';
    g.lineWidth = 4;
    g.stroke();
  });
  const head = mk(150, 80, 20, 50, (g) => {
    g.fillStyle = metal(g, -50, 24);
    g.strokeStyle = '#06080c';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-16, -30);
    g.quadraticCurveTo(10, -50, 60, -44);
    g.quadraticCurveTo(110, -36, 126, -16);
    g.lineTo(122, 2);
    g.lineTo(-10, 8);
    g.closePath();
    g.fill();
    g.stroke();
    // crest fins
    g.fillStyle = '#b91c1c';
    g.beginPath();
    g.moveTo(-10, -32);
    g.lineTo(-20, -48);
    g.lineTo(30, -44);
    g.closePath();
    g.fill();
    g.stroke();
    teeth(g, 30, 122, 2, 12, 9);
    // visor
    g.fillStyle = '#0b0d12';
    g.beginPath();
    g.moveTo(40, -30);
    g.lineTo(80, -28);
    g.lineTo(76, -18);
    g.lineTo(38, -20);
    g.closePath();
    g.fill();
    rivets(g, [[0, -20], [20, -36], [100, -26], [10, -2]], 2);
  });
  const jaw = mk(130, 40, 10, 10, (g) => {
    g.fillStyle = metal(g, -10, 30);
    g.strokeStyle = '#06080c';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-6, -6);
    g.lineTo(112, -2);
    g.lineTo(104, 10);
    g.quadraticCurveTo(40, 22, -4, 14);
    g.closePath();
    g.fill();
    g.stroke();
    teeth(g, 20, 108, -3, 10, -8, false);
  });
  const thigh = mk(80, 130, 40, 20, (g) => {
    g.fillStyle = metal(g, -20, 110);
    g.strokeStyle = '#06080c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-30, -10);
    g.quadraticCurveTo(0, -24, 32, -8);
    g.lineTo(20, 100);
    g.lineTo(-16, 104);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#0b0d12';
    g.fillRect(-8, 20, 18, 50);
    g.fillStyle = '#fb923c';
    g.fillRect(-4, 26, 10, 38);
    rivets(g, [[-18, 0], [18, 2], [12, 90], [-8, 92]], 2.2);
  });
  const shin = mk(60, 130, 30, 14, (g) => {
    g.fillStyle = metal(g, -14, 110);
    g.strokeStyle = '#06080c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-18, -8);
    g.lineTo(20, -10);
    g.lineTo(14, 108);
    g.lineTo(-12, 108);
    g.closePath();
    g.fill();
    g.stroke();
    // piston
    g.strokeStyle = '#d1d5db';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(16, 4);
    g.lineTo(22, 90);
    g.stroke();
    g.fillStyle = '#facc15';
    g.fillRect(-10, 44, 20, 6);
  });
  const foot = mk(110, 40, 30, 26, (g) => {
    g.fillStyle = metal(g, -26, 12);
    g.strokeStyle = '#06080c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-26, -20);
    g.lineTo(40, -22);
    g.lineTo(70, -6);
    g.lineTo(76, 10);
    g.lineTo(-28, 10);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#e5e7eb';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(54 + i * 8, 2);
      g.lineTo(74 + i * 6, 12);
      g.lineTo(52 + i * 8, 10);
      g.fill();
    }
  });
  const cannon = mk(170, 60, 30, 30, (g) => {
    g.fillStyle = metal(g, -26, 26);
    g.strokeStyle = '#06080c';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(-26, -22, 60, 44, 8);
    g.fill();
    g.stroke();
    g.beginPath();
    g.rect(30, -11, 110, 22);
    g.fill();
    g.stroke();
    g.fillStyle = '#0b0d12';
    g.beginPath();
    g.rect(134, -14, 10, 28);
    g.fill();
    g.fillStyle = '#ef4444';
    g.beginPath();
    g.arc(4, 0, 6, 0, TAU);
    g.fill();
  });
  const arm = mk(60, 60, 10, 10, (g) => {
    g.strokeStyle = '#06080c';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(18, 26);
    g.lineTo(38, 30);
    g.stroke();
    g.strokeStyle = '#6b7686';
    g.lineWidth = 9;
    g.stroke();
    claws(g, 38, 30, 1, 12, '#e5e7eb');
  });
  const tail = mk(220, 70, 200, 30, (g) => {
    g.fillStyle = metal(g, -30, 30);
    g.strokeStyle = '#06080c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(10, -28);
    g.quadraticCurveTo(-90, -24, -196, -2);
    g.lineTo(-196, 4);
    g.quadraticCurveTo(-90, 22, 10, 28);
    g.closePath();
    g.fill();
    g.stroke();
    for (let i = 1; i < 6; i++) {
      g.strokeStyle = 'rgba(0,0,0,0.5)';
      g.beginPath();
      g.moveTo(-i * 32, -24 + i * 3.5);
      g.lineTo(-i * 32, 24 - i * 3.5);
      g.stroke();
      g.fillStyle = '#b91c1c';
      g.beginPath();
      g.moveTo(-i * 32 - 6, -24 + i * 3.5);
      g.lineTo(-i * 32, -38 + i * 4.5);
      g.lineTo(-i * 32 + 6, -24 + i * 3.5);
      g.fill();
    }
  });
  return { torso, head, jaw, thigh, shin, foot, cannon, arm, tail };
}

// ------------------------------------------------------------------ creature bank
export interface CreatureArt {
  raptorRun: Spr[];
  raptorLeap: Spr;
  dilo: Spr[]; // walk0, walk1, spit
  trike: Spr[];
  ankylo: Spr[]; // walk 0..3, swing
  ptero: Spr[];
  trooper: Spr[]; // walk 0..3, stand
  crawler: Spr[];
  pod: Spr[]; // closed, half, open
  mecha: MechaParts;
}
let bank: CreatureArt | null = null;
/** Build every creature / boss sprite once (about 60 small canvases). */
export function creatureArt(): CreatureArt {
  if (bank) return bank;
  const raptorRun: Spr[] = [];
  for (let i = 0; i < 6; i++) raptorRun.push(mk(200, 130, 110, 120, (g) => drawRaptor(g, i / 6, 'run')));
  const raptorLeap = mk(200, 130, 110, 120, (g) => drawRaptor(g, 0.25, 'leap'));
  const dilo = [0, 0.5].map((p) => mk(170, 150, 96, 142, (g) => drawDilo(g, p, 0)));
  dilo.push(mk(170, 150, 96, 142, (g) => drawDilo(g, 0.25, 1)));
  const trike: Spr[] = [];
  for (let i = 0; i < 4; i++) trike.push(mk(270, 140, 140, 132, (g) => drawTrike(g, i / 4)));
  const ankylo: Spr[] = [];
  for (let i = 0; i < 4; i++) ankylo.push(mk(260, 120, 130, 112, (g) => drawAnkylo(g, i / 4, 0)));
  ankylo.push(mk(260, 120, 130, 112, (g) => drawAnkylo(g, 0, 1)));
  const ptero: Spr[] = [];
  for (let i = 0; i < 4; i++) ptero.push(mk(180, 130, 92, 66, (g) => drawPtero(g, i / 4)));
  const trooper: Spr[] = [];
  for (let i = 0; i < 4; i++) trooper.push(mk(70, 140, 30, 136, (g) => drawTrooper(g, i / 4, true)));
  trooper.push(mk(70, 140, 30, 136, (g) => drawTrooper(g, 0, false)));
  const crawler = [0, 0.5].map((p) => mk(90, 50, 40, 46, (g) => drawCrawler(g, p)));
  const pod = [0, 0.5, 1].map((o) => mk(110, 110, 55, 104, (g) => drawPod(g, o)));
  bank = { raptorRun, raptorLeap, dilo, trike, ankylo, ptero, trooper, crawler, pod, mecha: buildMecha() };
  return bank;
}

/** small square portrait of the mid-boss head for the radio (data URL, built once) */
export function bossPortrait(): string {
  const a = creatureArt();
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d');
  if (!g) return '';
  const bg = g.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#1f1305');
  bg.addColorStop(1, '#05060a');
  g.fillStyle = bg;
  g.fillRect(0, 0, 160, 160);
  const sc = 0.95;
  g.save();
  g.translate(14, 96);
  g.scale(sc, sc);
  part(g, a.mecha.jaw, 4, 0, 0.25);
  part(g, a.mecha.head, 0, 0, 0);
  g.restore();
  g.fillStyle = '#f97316';
  g.fillRect(14 + 42 * sc, 96 - 28 * sc, 34, 8);
  return c.toDataURL('image/png');
}
