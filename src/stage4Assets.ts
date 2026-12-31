import { CROWD, drawCrowdPerson } from './spriteCrowd';
import { drawSilhouetteShadow } from './sprites';
import { getPreloadedImage } from './texturePreload';
import { getGraphicsSettings } from './graphicsSettings';
import { getDistantWaterRenderer } from './stageRenderer';
import { chitwanHotelHalfWidth, chitwanHouseHalfWidth, drawChitwanHotel, drawChitwanHouse } from './chitwanHouses';
import { drawKtmCrowd } from './ktmCrowd';

export interface ChitwanRhino {
  id: string;
  x: number;
  z: number;
  facing: 1 | -1;
  state: 'docile' | 'telegraph' | 'charging' | 'strike' | 'cooldown' | 'leave';
  timer: number;
  patrolDir: 1 | -1;
  animTime: number;
  /** seconds on screen (after ANIMAL_ON_SCREEN_MAX it ambles off the left of the screen) */
  shown?: number;
}

export interface ChitwanCroc {
  id: string;
  x: number;
  z: number;
  facing: 1 | -1;
  state: 'swimming' | 'coil' | 'lunging' | 'snapping';
  timer: number;
  cooldown: number;
  patrolDir: 1 | -1;
  minX: number;
  maxX: number;
  didHit?: boolean;
  /** Mahanayak's newlywed pets during the boss fight: 'Khainee' (smitten) and 'Surtee' (sulking) */
  name?: 'Khainee' | 'Surtee';
  moodTimer?: number;
  moodMode?: 'ahead' | 'wait';
  heartAcc?: number;
}

export const CHITWAN_SLOPE_START = 11400;
export const CHITWAN_SLOPE_END = 13200;
export const CHITWAN_WORLD_MAX = 24600;
const CHITWAN_SLOPE_TAN = Math.tan((20 * Math.PI) / 180);
export const CHITWAN_SLOPE_DROP = Math.round((CHITWAN_SLOPE_END - CHITWAN_SLOPE_START) * CHITWAN_SLOPE_TAN);

/** the village: houses only along the flat street, none from the slope down to the river (there is only the lodge) */
const VILLAGE_START = 20;
const VILLAGE_END = 11040;
/** all eighteen houses, each once, in an order that keeps neighbours different in kind */
const HOUSE_ORDER = [0, 14, 1, 13, 4, 10, 2, 15, 5, 9, 3, 11, 6, 16, 7, 12, 8, 17];
/** the free ground between two houses: the same everywhere, so that they just fill the street */
const HOUSE_GAP = (VILLAGE_END - VILLAGE_START - HOUSE_ORDER.reduce((sum, id) => sum + 2 * chitwanHouseHalfWidth(id), 0)) / (HOUSE_ORDER.length - 1);
/** the houses of the street with the world x of their middle */
export const CHITWAN_VILLAGE: ReadonlyArray<{ id: number; x: number; half: number }> = (() => {
  let edge = VILLAGE_START;
  return HOUSE_ORDER.map((id) => {
    const half = chitwanHouseHalfWidth(id);
    const x = edge + half;
    edge = x + half + HOUSE_GAP;
    return { id, x, half };
  });
})();
/** the crowd that has come to watch the boss fight (Mahanayak's arena locks at 22300): full from here, fading in before */
const CROWD_X = 21600;
/** the Safari Lodge stands in front of where the crowd begins, so it never shows how the crowd starts */
const HOTEL_X = CROWD_X - 150;
/** no trees / signs / bathing elephants in front of the lodge (its walls plus a side's worth either way) */
const nearHotel = (wx: number) => Math.abs(wx - HOTEL_X) < chitwanHotelHalfWidth() + 380;

export function getChitwanWalkableBounds(
  x: number,
  laneTop: number,
  laneBottom: number
): { minY: number; maxY: number } {
  if (x <= CHITWAN_SLOPE_START) {
    return { minY: laneTop, maxY: laneBottom };
  }
  if (x >= CHITWAN_SLOPE_END) {
    return { minY: laneTop + CHITWAN_SLOPE_DROP, maxY: laneBottom + CHITWAN_SLOPE_DROP };
  }
  const t = (x - CHITWAN_SLOPE_START) / (CHITWAN_SLOPE_END - CHITWAN_SLOPE_START);
  const drop = t * CHITWAN_SLOPE_DROP;
  return { minY: laneTop + drop, maxY: laneBottom + drop };
}

// ---------------------------------------------------------------------------------------------------------------
// Rice-paddy ground on the approach to and along the downhill slope (replaces the plain green field there).
// The photo is baked ONCE into a world-anchored offscreen strip (mirror-tiled, tinted, edge feathers in its alpha);
// each frame it is drawn in thin rows whose horizontal parallax grows toward the road, so it reads as a receding
// 2.5D ground plane that never slides against the world. Characters / props are drawn later by the engine.
// ---------------------------------------------------------------------------------------------------------------
const PADDY_X0 = CHITWAN_SLOPE_START - 800; // world x where the paddies begin (feathered in)
const PADDY_X1 = CHITWAN_SLOPE_END + 400; // world x where they end (feathered out)
const PADDY_TILE_W = 1150; // world px per photo tile at the near (road-side) depth
const PADDY_Q = 0.75; // baked canvas px per world px
const PADDY_FEATHER = 56; // world px edge blend into the surrounding grass
const PADDY_ROW = 4; // screen px per perspective row
const PADDY_K_FAR = 0.62; // horizontal scale / parallax of the farthest row (horizon side)
const PADDY_K_SPAN = 430; // screen px from the far edge to reach k = 1
interface PaddyBake {
  canvas: HTMLCanvasElement;
  glints: Array<{ bx: number; by: number; seed: number }>;
}
let paddyImg: HTMLImageElement | null = null;
let paddyBake: PaddyBake | null = null;
let paddyFailed = false;

function bakePaddy(img: HTMLImageElement): PaddyBake | null {
  const tileW = Math.round(PADDY_TILE_W * PADDY_Q);
  const tileH = Math.round((tileW * img.naturalHeight) / img.naturalWidth);
  const w = Math.ceil((PADDY_X1 - PADDY_X0) * PADDY_Q);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = tileH;
  const g = c.getContext('2d');
  if (!g) return null;
  // Mirror-tile so neighbouring copies meet on matching edges (no seams)
  for (let n = 0, x = 0; x < w; n++, x += tileW) {
    g.save();
    if (n % 2 === 1) {
      g.translate(x + tileW, 0);
      g.scale(-1, 1);
      g.drawImage(img, 0, 0, tileW, tileH);
    } else {
      g.drawImage(img, x, 0, tileW, tileH);
    }
    g.restore();
  }
  // Warm-green grade so it sits in the sunny Chitwan palette
  g.fillStyle = 'rgba(35, 65, 25, 0.12)';
  g.fillRect(0, 0, w, tileH);
  // Water-shimmer glint anchors: sample bright, bluish pixels (the flooded channels) before the alpha feathers
  const glints: PaddyBake['glints'] = [];
  try {
    const data = g.getImageData(0, 0, w, tileH).data;
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let tries = 0; tries < 6000 && glints.length < 70; tries++) {
      const bx = Math.floor(rnd() * w);
      const by = Math.floor(rnd() * tileH);
      const i = (by * w + bx) * 4;
      const r = data[i];
      const gg = data[i + 1];
      const b = data[i + 2];
      if (b > 150 && b > gg + 8 && b > r + 30) glints.push({ bx, by, seed: rnd() * 100 });
    }
  } catch {
    // tainted / unavailable pixel read: no glints
  }
  // Feathered edges (alpha): left / right into the grass, top into the far jungle ground
  g.globalCompositeOperation = 'destination-in';
  const f = PADDY_FEATHER * PADDY_Q;
  const hx = g.createLinearGradient(0, 0, w, 0);
  hx.addColorStop(0, 'rgba(0,0,0,0)');
  hx.addColorStop(f / w, 'rgba(0,0,0,1)');
  hx.addColorStop(1 - f / w, 'rgba(0,0,0,1)');
  hx.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hx;
  g.fillRect(0, 0, w, tileH);
  const vy = g.createLinearGradient(0, 0, 0, tileH);
  vy.addColorStop(0, 'rgba(0,0,0,0)');
  vy.addColorStop(Math.min(0.5, 46 / tileH), 'rgba(0,0,0,1)');
  vy.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = vy;
  g.fillRect(0, 0, w, tileH);
  g.globalCompositeOperation = 'source-over';
  return { canvas: c, glints };
}

function getPaddyBake(): PaddyBake | null {
  if (paddyBake || paddyFailed) return paddyBake;
  if (!paddyImg) {
    const pre = getPreloadedImage('/textures/stage4_chitwan_paddy_ground.jpg');
    if (pre) {
      paddyImg = pre;
      try {
        paddyBake = bakePaddy(pre);
      } catch {
        paddyBake = null;
      }
      if (!paddyBake) paddyFailed = true;
      return paddyBake;
    }
    paddyImg = new Image();
    paddyImg.decoding = 'async';
    paddyImg.onload = () => {
      try {
        paddyBake = paddyImg ? bakePaddy(paddyImg) : null;
      } catch {
        paddyBake = null;
      }
      if (!paddyBake) paddyFailed = true;
    };
    paddyImg.onerror = () => {
      paddyFailed = true;
    };
    paddyImg.src = '/textures/stage4_chitwan_paddy_ground.jpg';
  }
  return null;
}

/** Start loading the paddy texture early (e.g. when Stage 4 begins) so it is ready before the slope. */
export function preloadChitwanPaddy(): void {
  getPaddyBake();
}

function drawPaddyGround(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  viewW: number,
  viewH: number,
  yTop: number,
  topAt: (wx: number) => number,
  elapsed: number,
  glints: boolean
): void {
  // Viewport cull (far rows see the widest world span: 1 / K_FAR)
  const cx = viewW * 0.5;
  const reach = (cx + 40) / PADDY_K_FAR;
  if (cameraX + cx + reach < PADDY_X0 || cameraX + cx - reach > PADDY_X1) return;
  const bake = getPaddyBake();
  if (!bake) return;
  const src = bake.canvas;
  let yBot = yTop;
  for (let x = 0; x <= viewW + 48; x += 48) yBot = Math.max(yBot, topAt(cameraX + x) + 8);
  yBot = Math.min(viewH, yBot);
  if (yBot - yTop < 2) return;

  ctx.save();
  // Clip to the jungle-ground band: far edge .. road top edge (the road + its grass verge draw over the seam)
  ctx.beginPath();
  ctx.moveTo(0, yTop);
  ctx.lineTo(viewW + 24, yTop);
  for (let x = viewW + 24; x >= 0; x -= 24) ctx.lineTo(x, topAt(cameraX + x) + 6);
  ctx.closePath();
  ctx.clip();

  const kAt = (y: number) => Math.min(1.12, PADDY_K_FAR + ((1 - PADDY_K_FAR) * (y - yTop)) / PADDY_K_SPAN);
  const maxSy = src.height - 1;
  for (let y = Math.floor(yTop); y < yBot; y += PADDY_ROW) {
    const k = kAt(y + PADDY_ROW * 0.5);
    // world x span visible on this row, clipped to the paddy strip
    const wxL = Math.max(PADDY_X0, cameraX + cx - cx / k);
    const wxR = Math.min(PADDY_X1, cameraX + cx + (viewW - cx) / k);
    if (wxR <= wxL) continue;
    const sy = Math.min(maxSy, (y - yTop) * PADDY_Q);
    const sh = Math.max(1, Math.min(maxSy + 1 - sy, PADDY_ROW * PADDY_Q));
    ctx.drawImage(
      src,
      (wxL - PADDY_X0) * PADDY_Q,
      sy,
      (wxR - wxL) * PADDY_Q,
      sh,
      cx + (wxL - cameraX - cx) * k,
      y,
      (wxR - wxL) * k,
      PADDY_ROW + 0.6 // tiny overlap hides row seams
    );
  }

  // Subtle water-shimmer glints riding on the flooded channels (world-anchored, twinkling)
  if (glints) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ffffff';
    for (const gl of bake.glints) {
      const y = yTop + gl.by / PADDY_Q;
      if (y >= yBot) continue;
      const tw = Math.sin(elapsed * 2.1 + gl.seed);
      if (tw < 0.55) continue;
      const k = kAt(y);
      const wx = PADDY_X0 + gl.bx / PADDY_Q;
      const sx = cx + (wx - cameraX - cx) * k;
      if (sx < -8 || sx > viewW + 8) continue;
      const edge = Math.min(wx - PADDY_X0, PADDY_X1 - wx);
      if (edge < PADDY_FEATHER) continue;
      ctx.globalAlpha = ((tw - 0.55) / 0.45) * 0.42;
      ctx.beginPath();
      ctx.ellipse(sx, y, 3.2 * k, 1.1 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

const CHITWAN_TOURISTS = ['trekker_couple', 'map_backpacker', 'backpacker_woman', 'indian_tourist'];

export function renderChitwanStage(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  elapsed: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  laneBottom: number,
  animals?: {
    tiger?: HTMLImageElement;
    croc?: HTMLImageElement;
    /** the live 3D one in its place (false = not available: draw the picture) */
    croc3d?: (sx: number, sy: number, lengthPx: number, n: number) => boolean;
    elephant?: HTMLImageElement;
    tigerFrames?: HTMLImageElement[];
    elephantFrames?: HTMLImageElement[];
    banyanTree?: HTMLImageElement;
    /** the animated tree in the banyan's place (false = not loaded: draw the picture) */
    windTree?: (x: number, y: number, height: number, n: number) => boolean;
    palmTree?: HTMLImageElement;
    tharuManFrames?: HTMLImageElement[];
    tharuWomanBasketFrames?: HTMLImageElement[];
    tharuElderFrames?: HTMLImageElement[];
    tharuWomanRedFrames?: HTMLImageElement[];
    tharuChildFrames?: HTMLImageElement[];
  },
  cameraY = 0,
  chitwan3dCanvas?: HTMLCanvasElement | null,
  sunOcclusion = 0,
  renderRoad3D?: (() => void) | null,
): void {
  ctx.save();
  const topAt = (wx: number) => getChitwanWalkableBounds(wx, laneTop, laneBottom).minY - cameraY;
  const botAt = (wx: number) => getChitwanWalkableBounds(wx, laneTop, laneBottom).maxY - cameraY;
  const midTop = topAt(cameraX + viewW * 0.5);
  const gfx = getGraphicsSettings();
  const sunVis = Math.max(0.18, 1 - sunOcclusion * 0.82);

  // 1. Sunny Hot Daytime Sky
  const skyEnd = Math.max(laneTop, midTop + 10);
  const sky = ctx.createLinearGradient(0, 0, 0, skyEnd);
  sky.addColorStop(0, '#0284c7');
  sky.addColorStop(0.55, '#38bdf8');
  sky.addColorStop(0.85, '#fde68a');
  sky.addColorStop(1, '#fb923c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);

  // Blazing Sun + Heat Halo (modulated by passing 3D volumetric clouds)
  const sunX = viewW * 0.78 - cameraX * 0.04;
  const sunY = Math.max(46, laneTop * 0.24 - cameraY * 0.08);
  const haloR = (86 + Math.sin(elapsed * 2.5) * 6) * (0.65 + 0.35 * sunVis);
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, haloR);
  sunGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * sunVis).toFixed(2)})`);
  sunGrad.addColorStop(0.28, `rgba(254, 240, 138, ${(0.9 * sunVis).toFixed(2)})`);
  sunGrad.addColorStop(0.6, `rgba(251, 191, 36, ${(0.35 * sunVis).toFixed(2)})`);
  sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle diagonal sunbeams (toggled by bloomAndLighting & weatherAndShaders, dimmed by cloud occlusion)
  if (gfx.bloomAndLighting && gfx.weatherAndShaders === 'HIGH') {
    ctx.fillStyle = `rgba(254, 249, 195, ${(0.08 * sunVis).toFixed(3)})`;
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      ctx.moveTo(sunX - 20 + b * 24, sunY);
      ctx.lineTo(sunX - 260 + b * 140, laneTop);
      ctx.lineTo(sunX - 180 + b * 140, laneTop);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 2. 3D Rolling Siwalik/Churia Hills & Volumetric Clouds (or 2D fallback)
  const hillBase = Math.min(midTop - 32, topAt(cameraX) - 32, topAt(cameraX + viewW) - 32);
  // Down the 20° bend the far hills, river and fields lean gently with the descent (eased in and out, so the
  // horizon tilts a little while walking downhill and is level again on flat ground)
  const camMid = cameraX + viewW * 0.5;
  const ease = (a: number, b: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const tiltK =
    0.05 * ease(CHITWAN_SLOPE_START - 500, CHITWAN_SLOPE_START + 500, camMid) * (1 - ease(CHITWAN_SLOPE_END - 500, CHITWAN_SLOPE_END + 500, camMid));
  const tilt = () => {
    if (tiltK > 0.0005) ctx.transform(1, tiltK, 0, 1, 0, -tiltK * viewW * 0.5);
  };
  /** the far river must stay clear of wildlife where the bend shows it */
  const riverAnimalsOk = (wx: number) => (wx < CHITWAN_SLOPE_START - 1500 || wx > CHITWAN_SLOPE_END + 1500) && wx < HOTEL_X - chitwanHotelHalfWidth() - 450;
  ctx.save();
  tilt();
  if (chitwan3dCanvas && chitwan3dCanvas.width > 0 && chitwan3dCanvas.height > 0) {
    ctx.drawImage(chitwan3dCanvas, 0, 0, viewW, viewH);
  } else {
    ctx.fillStyle = '#365314';
    ctx.beginPath();
    ctx.moveTo(0, hillBase);
    for (let x = 0; x <= viewW + 120; x += 120) {
      const wx = x + cameraX * 0.18;
      const h = 24 + Math.sin(wx * 0.004) * 18 + Math.cos(wx * 0.009) * 10;
      ctx.lineTo(x, hillBase - h);
    }
    ctx.lineTo(viewW, hillBase);
    ctx.closePath();
    ctx.fill();
  }

  // Glistening Rapti River strip: distant animated 3D water with reflections (flat fallback without WebGL)
  if (!getDistantWaterRenderer()?.(ctx, 0, hillBase, viewW, 24, cameraX * 0.3, 'river', elapsed)) {
  const riverGrad = ctx.createLinearGradient(0, hillBase, 0, hillBase + 24);
  riverGrad.addColorStop(0, '#0ea5e9');
  riverGrad.addColorStop(1, '#0284c7');
  ctx.fillStyle = riverGrad;
  ctx.fillRect(0, hillBase, viewW, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  for (let rx = -((cameraX * 0.3) % 90); rx < viewW; rx += 90) {
    const shimmer = 14 + Math.sin(elapsed * 4 + rx * 0.05) * 6;
    ctx.fillRect(rx, hillBase + 8, shimmer, 2);
  }
  }
  // soft banks: the hills' foot fades into the water, the water fades into the grass (no hard bands)
  {
    const top = ctx.createLinearGradient(0, hillBase - 5, 0, hillBase + 7);
    top.addColorStop(0, 'rgba(54, 83, 20, 0.55)');
    top.addColorStop(1, 'rgba(54, 83, 20, 0)');
    ctx.fillStyle = top;
    ctx.fillRect(-40, hillBase - 5, viewW + 80, 12);
    const bot = ctx.createLinearGradient(0, hillBase + 9, 0, hillBase + 19);
    bot.addColorStop(0, 'rgba(20, 83, 45, 0)');
    bot.addColorStop(1, 'rgba(20, 83, 45, 0.9)');
    ctx.fillStyle = bot;
    ctx.fillRect(-40, hillBase + 9, viewW + 80, 10);
  }
  ctx.restore();
  const tiltY = (x: number) => tiltK * (x - viewW * 0.5);

  // Continuous Green Jungle Ground under all trees, huts, tigers, & fence down to the sloped road edge
  ctx.beginPath();
  ctx.moveTo(0, hillBase + 18 + tiltY(0));
  ctx.lineTo(viewW + 24, hillBase + 18 + tiltY(viewW + 24));
  for (let x = viewW + 24; x >= 0; x -= 24) {
    ctx.lineTo(x, topAt(cameraX + x) + 6);
  }
  ctx.closePath();
  const grassGrad = ctx.createLinearGradient(0, hillBase + 18, 0, Math.max(midTop, hillBase + 80));
  grassGrad.addColorStop(0, '#14532d');
  grassGrad.addColorStop(0.5, '#166534');
  grassGrad.addColorStop(1, '#15803d');
  ctx.fillStyle = grassGrad;
  ctx.fill();
  drawPaddyGround(ctx, cameraX, viewW, viewH, hillBase + 18 + Math.max(0, tiltY(viewW)), topAt, elapsed, gfx.weatherAndShaders !== 'LOW');

  // the Kathmandu-style silhouette crowd lining the riverfront where Mahanayak waits (behind the trees and villagers)
  if (CROWD_X - 400 - cameraX < viewW) {
    drawKtmCrowd(ctx, cameraX, viewW, topAt(cameraX + viewW * 0.5), elapsed, { day: true, start: { x: CROWD_X - cameraX } });
  }
  if (Math.abs(HOTEL_X - cameraX - viewW / 2) < viewW / 2 + 1200) drawChitwanHotel(ctx, HOTEL_X - cameraX, topAt(HOTEL_X) - 8, viewW);

  // 3. Chitwan Safari Lodges, Tharu Huts, Jungle Palms, Wildlife & Cheering NPCs
  const segW = 460;
  const startSeg = Math.floor(cameraX / segW) - 1;
  const endSeg = startSeg + Math.ceil(viewW / segW) + 3;

  // a heavy banyan or a tall palm at screen x, with gentle trunk-base wind sway & falling leaves
  const drawTree = (treeX: number, treeTop: number, isBanyan: boolean, s: number) => {
    const treeImg = isBanyan ? animals?.banyanTree : animals?.palmTree;
    if (isBanyan && animals?.windTree?.(treeX, treeTop + 4, 235, Math.abs(s))) {
      // (drawn, falling leaves come from the roadside trees)
    } else if (treeImg) {
      const targetH = isBanyan ? 195 : 210;
      const targetW = (treeImg.width / treeImg.height) * targetH;
      const windSway = Math.sin(elapsed * 1.45 + s * 1.3) * 0.024;
      ctx.save();
      ctx.translate(treeX, treeTop + 2);
      ctx.rotate(windSway);
      ctx.drawImage(treeImg, -targetW / 2, -targetH, targetW, targetH);
      ctx.restore();

      // Lightweight fluttering leaf particles falling from canopies (reduced on LOW weather)
      const leafCount = gfx.weatherAndShaders === 'LOW' ? 1 : 3;
      const canopyY = treeTop - targetH * 0.72;
      for (let lf = 0; lf < leafCount; lf++) {
        const life = (elapsed * 0.32 + Math.abs(s) * 0.37 + lf * 0.34) % 1;
        const lx = treeX + Math.sin(elapsed * 2.1 + lf * 2.2 + s) * (isBanyan ? 36 : 24) + (lf - 1) * 18;
        const ly = canopyY + life * (targetH * 0.72);
        const alpha = Math.sin(life * Math.PI) * 0.85;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(elapsed * 2.8 + lf + s);
        ctx.fillStyle = lf % 2 === 0 ? `rgba(34, 197, 94, ${alpha.toFixed(2)})` : `rgba(132, 204, 22, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(treeX - 7, treeTop - 135, 14, 135);
      const sway = Math.sin(elapsed * 2.2 + s) * 4;
      ctx.fillStyle = '#15803d';
      for (let f = 0; f < 5; f++) {
        const ang = -Math.PI + (f / 4) * Math.PI + sway * 0.01;
        ctx.beginPath();
        ctx.ellipse(treeX + Math.cos(ang) * 28, treeTop - 135 + Math.sin(ang) * 14, 34, 10, ang * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  const drawRhinoSign = (signX: number) => {
    // Yellow Diamond "RHINO CROSSING" Sign + Background Elephant
    ctx.fillStyle = '#475569';
    ctx.fillRect(signX - 3, laneTop - 74, 6, 74);
    ctx.save();
    ctx.translate(signX, laneTop - 82);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -16, 32, 32);
    ctx.restore();
    ctx.font = 'bold 7px "Press Start 2P", monospace';
    ctx.fillStyle = '#09090b';
    ctx.textAlign = 'center';
    ctx.fillText('RHINO', signX, laneTop - 79);
  };

  const drawBather = (bathX: number, eVar: number, s: number) => {
    // Animated River-Bathing Asian Elephants (elephant_shower_sheet.png 1..5 staggered out of phase)
    const eFrames = animals?.elephantFrames;
    if (eFrames && eFrames.length >= 5 && (eVar === 0 || eVar === 1)) {
      const bathY = hillBase + 23;
      const fIdx = Math.floor(elapsed * 3.2 + Math.abs(s) * 1.7) % eFrames.length;
      const elImg = eFrames[fIdx];
      if (elImg) {
        const ew = 104;
        const eh = (elImg.height / elImg.width) * ew;
        ctx.save();
        if (eVar === 1) {
          ctx.translate(bathX, bathY);
          ctx.scale(-1, 1);
          ctx.beginPath();
          ctx.rect(-75, -eh - 18, 150, eh + 4);
          ctx.clip();
          ctx.drawImage(elImg, -ew / 2, -eh + 15, ew, eh);
        } else {
          ctx.beginPath();
          ctx.rect(bathX - 75, bathY - eh - 18, 150, eh + 4);
          ctx.clip();
          ctx.drawImage(elImg, bathX - ew / 2, bathY - eh + 15, ew, eh);
        }
        ctx.restore();
        // Animated whitewater ripples around legs
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.62)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(bathX, bathY - 4, 42 + Math.sin(elapsed * 3.4 + s) * 5, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (animals?.elephant && eVar === 1) {
      const ew = 104;
      const eh = (animals.elephant.height / animals.elephant.width) * ew;
      const bathY = hillBase + 22;
      ctx.drawImage(animals.elephant, bathX - ew / 2, bathY - eh + 14, ew, eh);
    }
  };

  const drawCroc = (crocX: number, s: number) => {
    // Varied Crocodiles in Rapti River (partially submerged vs basking on shore)
    if (animals?.croc) {
      const cVar = Math.abs(s) % 3;
      const live = animals.croc3d?.(crocX, hillBase + (cVar === 1 ? 6 : 16), cVar === 2 ? 94 : 80, s) ?? false;
      if (!live) {
        const cx = crocX + Math.sin(elapsed * 0.6 + s) * 26;
        const cy = hillBase + (cVar === 1 ? 6 : 16);
        const cw = cVar === 2 ? 94 : 78;
        const ch = (animals.croc.height / animals.croc.width) * cw;
        ctx.save();
        ctx.translate(cx, cy);
        if (cVar === 2) ctx.scale(-1, 1);
        if (cVar === 0) {
          // Partially submerged: only armored back, snout & eyes peek above water!
          ctx.beginPath();
          ctx.rect(-cw / 2 - 4, -ch, cw + 8, ch * 0.48);
          ctx.clip();
        }
        ctx.drawImage(animals.croc, -cw / 2, -ch * 0.7, cw, ch);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 2, cw * 0.5 + Math.sin(elapsed * 3 + s) * 4, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  };

  // the village street: in the gaps between the houses by turns a palm, or a RHINO sign with an elephant bathing in the
  // far river behind; palms, elephants and crocodiles are further away than the houses, so they come first
  if (cameraX < VILLAGE_END + 200) {
    for (let g = 0; g < CHITWAN_VILLAGE.length - 1; g++) {
      const h = CHITWAN_VILLAGE[g];
      const wx = h.x + h.half + HOUSE_GAP / 2;
      const x = wx - cameraX;
      if (x < -200 || x > viewW + 200) continue;
      if (riverAnimalsOk(wx)) {
        if (g % 2) drawBather(x + 24, g % 4 === 1 ? 0 : 1, g);
        else drawCroc(x + 10, g);
      }
      if (g % 2 === 0) drawTree(x, topAt(wx), false, g);
    }
    for (const h of CHITWAN_VILLAGE) {
      const x = h.x - cameraX;
      if (x > -h.half - 100 && x < viewW + h.half + 100) drawChitwanHouse(ctx, h.id, x, topAt(h.x) - 8, viewW);
    }
    for (let g = 1; g < CHITWAN_VILLAGE.length - 1; g += 2) {
      const x = CHITWAN_VILLAGE[g].x + CHITWAN_VILLAGE[g].half + HOUSE_GAP / 2 - cameraX;
      if (x > -100 && x < viewW + 100) drawRhinoSign(x - 48);
    }
  }

  for (let s = startSeg; s <= endSeg; s++) {
    const sx = s * segW - cameraX;
    const inVillage = s >= 0 && s * segW < VILLAGE_END;
    const inCrowd = s * segW > CROWD_X - 900;
    const treeTop = topAt(s * segW + 60);
    const tigerTop = topAt(s * segW + 55);
    const npcTop = topAt(s * segW + 380);

    if (!inVillage && !nearHotel(s * segW + 60)) drawTree(sx + 60, treeTop, Math.abs(s) % 2 === 0, s);

    // the odd segments: a yellow RHINO crossing sign, and elephants and crocodiles in the far river
    if (!inVillage && s % 2 !== 0) {
      drawRhinoSign(sx + 170);
      // (no animals in the far river along the bend)
      if (riverAnimalsOk(s * segW + 200)) {
        const eVar = Math.abs(s) % 3;
        drawBather(sx + (eVar === 0 ? 270 : 210), eVar, s);
        drawCroc(sx + 95, s);
      }
    }

    // Animated Royal Bengal Tigers patrolling along the riverbank strip behind the wooden fence (background only)
    const tFrames = animals?.tigerFrames;
    const tigerOk = !inVillage && !inCrowd;
    if (!tigerOk) {
      // (no tiger strolling through the village yards or in front of the crowd)
    } else if (tFrames && tFrames.length >= 6 && Math.abs(s) % 2 === 0) {
      const patrolSpan = 135;
      const rawT = (elapsed * 0.35 + Math.abs(s) * 0.43) % 2;
      const goingRight = rawT < 1;
      const normP = goingRight ? rawT : 2 - rawT;
      const tx = sx + 20 + normP * patrolSpan;
      const ty = tigerTop - 8;
      const fIdx = Math.floor(elapsed * 8 + Math.abs(s)) % tFrames.length;
      const tImg = tFrames[fIdx];
      if (tImg) {
        const tw = 88;
        const th = (tImg.height / tImg.width) * tw;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(tx, ty, 32, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(tx, ty);
        if (!goingRight) ctx.scale(-1, 1);
        ctx.drawImage(tImg, -tw / 2, -th, tw, th);
        ctx.restore();
      }
    } else if (animals?.tiger && Math.abs(s) % 2 === 0) {
      const tw = 84;
      const th = (animals.tiger.height / animals.tiger.width) * tw;
      const tx = sx + 35 + Math.sin(elapsed * 0.9 + s) * 18;
      const ty = tigerTop - 10;
      ctx.drawImage(animals.tiger, tx - tw / 2, ty - th, tw, th);
    }

    // 5 Animated Nepali Tharu Community Villagers strictly behind the wooden fence
    const npcKind = Math.abs(s) % 5;
    let npcX = sx + 380;
    let npcY = npcTop - 14;
    let npcImg: HTMLImageElement | undefined;
    let npcFlip = false;
    // sizes: a hero standing at the back of the street (just in front of this fence) is ~140 px tall, so a grown-up
    // villager is too (the pictures are ~98% figure), the stooped elder and the women a little less, the child ~90
    let npcH = 136;

    if (npcKind === 0 && animals?.tharuManFrames?.length === 4) {
      const f = Math.floor(elapsed * 5.5 + Math.abs(s)) % 4;
      npcImg = animals.tharuManFrames[f];
      npcH = 142;
    } else if (npcKind === 1 && animals?.tharuWomanBasketFrames?.length === 4) {
      const rawT = (elapsed * 0.24 + Math.abs(s) * 0.31) % 2;
      const goingRight = rawT < 1;
      const normP = goingRight ? rawT : 2 - rawT;
      const worldNpcX = s * segW + 335 + normP * 95;
      npcX = worldNpcX - cameraX;
      npcY = topAt(worldNpcX) - 14;
      npcFlip = !goingRight;
      const f = Math.floor(elapsed * 6.5 + Math.abs(s)) % 4;
      npcImg = animals.tharuWomanBasketFrames[f];
      npcH = 134;
    } else if (npcKind === 2 && animals?.tharuElderFrames?.length === 4) {
      // Ping-pong wave 0->1->2->3->2->1 with brief idle pause on frame 0
      const cycle = (elapsed * 5.5 + Math.abs(s) * 1.3) % 10;
      const seq = [0, 0, 0, 0, 1, 2, 3, 2, 1, 0];
      npcImg = animals.tharuElderFrames[seq[Math.floor(cycle)]];
      npcH = 132;
    } else if (npcKind === 3 && animals?.tharuWomanRedFrames?.length === 4) {
      const f = Math.floor(elapsed * 5.0 + Math.abs(s)) % 4;
      npcImg = animals.tharuWomanRedFrames[f];
      npcH = 136;
    } else if (npcKind === 4 && animals?.tharuChildFrames?.length === 4) {
      const cycle = (elapsed * 6.5 + Math.abs(s) * 0.9) % 8;
      const seq = [0, 0, 1, 2, 3, 2, 1, 0];
      npcImg = animals.tharuChildFrames[seq[Math.floor(cycle)]];
      npcH = 90;
    }

    // Now and then a tourist on safari stops by the fence too (not many: it is the Tharu villagers' road)
    if (((s % 6) + 6) % 6 === 3) {
      const who = CHITWAN_TOURISTS[((Math.floor(s / 6) % CHITWAN_TOURISTS.length) + CHITWAN_TOURISTS.length) % CHITWAN_TOURISTS.length];
      const twx = s * segW + 445;
      const tsx = twx - cameraX;
      drawCrowdPerson(ctx, who, tsx, topAt(twx) - 14, (140 * CROWD[who].units) / 66, elapsed, Math.abs(s), tsx < viewW / 2);
    }

    if (npcImg) {
      const npcW = (npcImg.width / npcImg.height) * npcH;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(npcX, npcY, npcW * 0.34, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(npcX, npcY);
      if (npcFlip) ctx.scale(-1, 1);
      ctx.drawImage(npcImg, -npcW / 2, -npcH, npcW, npcH);
      ctx.restore();
    }
  }

  // Wooden Safari Fence following sloped road top edge
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 0; x <= viewW + 24; x += 24) {
    const fy = topAt(cameraX + x) - 14;
    if (x === 0) ctx.moveTo(x, fy);
    else ctx.lineTo(x, fy);
  }
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = 0; x <= viewW + 24; x += 24) {
    const fy = topAt(cameraX + x) - 4;
    if (x === 0) ctx.moveTo(x, fy);
    else ctx.lineTo(x, fy);
  }
  ctx.stroke();
  ctx.fillStyle = '#78350f';
  for (let fx = -((cameraX) % 70); fx < viewW; fx += 70) {
    const postY = topAt(cameraX + fx);
    ctx.fillRect(fx, postY - 22, 6, 22);
  }

  // 4. 3-Zone Walkable Safari Street (3D Rocky, Gravel & Muddy Road + Static Puddle Reflections)
  if (renderRoad3D && chitwan3dCanvas && chitwan3dCanvas.width > 0 && chitwan3dCanvas.height > 0) {
    renderRoad3D();
    ctx.drawImage(chitwan3dCanvas, 0, 0, viewW, viewH);
    // Soft grass verge: one continuous feather along the whole road top edge so the dirt melts into the jungle
    // ground instead of ending on a hard line (continuous = no breaks where the road textures change)
    const VERGE = 34;
    for (let x = 0; x < viewW + 12; x += 12) {
      const ry = topAt(cameraX + x + 6);
      const g = ctx.createLinearGradient(0, ry - 2, 0, ry + VERGE);
      g.addColorStop(0, 'rgba(21, 128, 61, 0.85)');
      g.addColorStop(0.35, 'rgba(54, 83, 20, 0.45)');
      g.addColorStop(0.7, 'rgba(66, 32, 6, 0.16)');
      g.addColorStop(1, 'rgba(66, 32, 6, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, ry - 2, 12.5, VERGE + 2);
    }
  } else {
    ctx.beginPath();
    for (let x = 0; x <= viewW + 24; x += 24) {
      const ry = topAt(cameraX + x);
      if (x === 0) ctx.moveTo(x, ry);
      else ctx.lineTo(x, ry);
    }
    for (let x = viewW + 24; x >= 0; x -= 24) {
      const by = Math.max(viewH, botAt(cameraX + x) + 48);
      ctx.lineTo(x, by);
    }
    ctx.closePath();
    const roadGrad = ctx.createLinearGradient(0, midTop, 0, viewH);
    roadGrad.addColorStop(0, '#d97706');
    roadGrad.addColorStop(0.28, '#92400e');
    roadGrad.addColorStop(0.7, '#78350f');
    roadGrad.addColorStop(1, '#451a03');
    ctx.fillStyle = roadGrad;
    ctx.fill();

    ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
    for (let px = -((cameraX) % 130); px < viewW; px += 130) {
      const wx = cameraX + px;
      ctx.fillRect(px + 20, topAt(wx + 20) + 34, 44, 3);
      ctx.fillRect(px + 75, botAt(wx + 75) - 26, 36, 3);
    }
  }

  // Diagonal "RAPTI RIVER ↘" wooden signpost at slope entrance
  const spX = CHITWAN_SLOPE_START - cameraX;
  if (spX > -120 && spX < viewW + 120) {
    const spY = topAt(CHITWAN_SLOPE_START);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(spX - 4, spY - 68, 8, 68);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(spX - 72, spY - 72, 144, 26);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(spX - 72, spY - 72, 144, 26);
    ctx.font = 'bold 8px "Press Start 2P", monospace';
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.fillText('RAPTI RIVER ↘', spX, spY - 55);
  }

  // Heat-shimmer sun glare overlay
  // Blazing subtropical heat shimmer & passing cloud shadow modulation
  if (sunOcclusion > 0.04) {
    ctx.fillStyle = `rgba(15, 23, 42, ${(sunOcclusion * 0.14).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }
  ctx.fillStyle = `rgba(253, 224, 71, ${((0.04 + Math.sin(elapsed * 5) * 0.02) * sunVis).toFixed(3)})`;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.restore();
}

export function drawChitwanRhino(
  ctx: CanvasRenderingContext2D,
  rhino: ChitwanRhino,
  cameraX: number,
  elapsed: number,
  ds: number,
  rhinoImg?: HTMLImageElement,
  rhinoFrames?: HTMLImageElement[],
  rhinoWalkFrames?: HTMLImageElement[]
): void {
  const rx = rhino.x - cameraX;
  const ry = rhino.z;
  const isCharging = rhino.state === 'charging';
  const isAttackPose = rhino.state === 'telegraph' || rhino.state === 'charging' || rhino.state === 'strike';

  let activeImg = rhinoImg;
  if (isAttackPose && rhinoFrames && rhinoFrames.length >= 6) {
    if (rhino.state === 'telegraph') {
      activeImg = rhinoFrames[3];
    } else if (rhino.state === 'charging') {
      activeImg = rhinoFrames[4];
    } else {
      activeImg = rhinoFrames[5];
    }
  } else if (rhinoWalkFrames && rhinoWalkFrames.length >= 6) {
    activeImg = rhinoWalkFrames[Math.floor(rhino.animTime * 9) % 6];
  } else if (rhinoFrames && rhinoFrames.length >= 6) {
    activeImg = rhinoFrames[Math.floor(rhino.animTime * 6) % 3];
  }

  ctx.save();
  ctx.translate(rx, ry);

  // Real-time projected silhouette shadow (aligned with Zone 2 slope if on slope)
  const slopeRad =
    rhino.x >= CHITWAN_SLOPE_START && rhino.x <= CHITWAN_SLOPE_END
      ? Math.atan(CHITWAN_SLOPE_DROP / (CHITWAN_SLOPE_END - CHITWAN_SLOPE_START))
      : 0;
  if (activeImg) {
    const rw = 322 * ds;
    const rh = 179 * ds;
    drawSilhouetteShadow(ctx, activeImg, 0, 2, rw, rh, {
      facing: rhino.facing,
      slopeRad,
      baseAlpha: 0.42,
      scaleY: -0.28,
      skewX: -0.35,
      footPadPx: 9 * ds,
    });
  }

  ctx.scale(rhino.facing * ds, ds);

  // Dust kick when charging
  if (isCharging) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.5)';
    for (let d = 0; d < 4; d++) {
      ctx.beginPath();
      ctx.arc(-120 - d * 24 - ((elapsed * 110) % 24), -10 - d * 8, 12 + d * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (activeImg) {
    const rw = 322;
    const rh = 179;
    ctx.drawImage(activeImg, -rw / 2, -rh + 8, rw, rh);
  } else {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.ellipse(0, -56, 90, 45, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  if (isAttackPose) {
    ctx.save();
    ctx.font = 'bold 11px "Press Start 2P", monospace';
    ctx.fillStyle = rhino.state === 'telegraph' ? '#facc15' : '#ef4444';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    ctx.textAlign = 'center';
    const label = rhino.state === 'telegraph' ? '! RHINO AIMING !' : '! RHINO CHARGE !';
    ctx.strokeText(label, rx, ry - 182 * ds);
    ctx.fillText(label, rx, ry - 182 * ds);
    ctx.restore();
  }
}

export function drawChitwanCroc(
  ctx: CanvasRenderingContext2D,
  croc: ChitwanCroc,
  cameraX: number,
  elapsed: number,
  ds: number,
  crocImg?: HTMLImageElement,
  crocFrames?: HTMLImageElement[]
): void {
  const cx = croc.x - cameraX;
  const cy = croc.z;
  // 1.5x fixed uniform world bounding box (420 x 116) across all frames & instances
  const cw = 420;
  const ch = 116;

  let activeImg = crocImg;
  if (crocFrames && crocFrames.length >= 8) {
    if (croc.state === 'swimming') {
      const fIdx = Math.floor(elapsed * 5.5 + Math.abs(croc.minX) * 0.01) % 4;
      activeImg = crocFrames[fIdx];
    } else if (croc.state === 'coil') {
      activeImg = crocFrames[4];
    } else if (croc.state === 'lunging') {
      const fIdx = Math.floor(elapsed * 10) % 2 === 0 ? 5 : 6;
      activeImg = crocFrames[fIdx];
    } else {
      activeImg = crocFrames[7];
    }
  }

  const isLunging = croc.state === 'lunging';
  const isAttacking = croc.state !== 'swimming';
  const lungeX = isLunging ? 18 : croc.state === 'snapping' ? 10 : 0;
  const liftY = isLunging ? -14 : croc.state === 'coil' ? -4 : 0;
  const bob = Math.sin(elapsed * 3.6 + croc.x * 0.01) * 2;
  // ~11 deg upward waterline pitch when swimming so eyes/nostrils/upper snout emerge cleanly
  const pitchRad = isLunging ? -0.26 : croc.state === 'coil' ? -0.21 : -0.19;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(croc.facing * ds, ds);

  // Expanding water ripples & V-wake foam around breaking surface
  ctx.strokeStyle = isAttacking ? 'rgba(255, 255, 255, 0.92)' : 'rgba(224, 242, 254, 0.72)';
  ctx.lineWidth = isAttacking ? 3.5 : 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 4, cw * 0.48 + Math.sin(elapsed * 4) * 10, 14, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle V-wake foam behind emerging snout
  ctx.strokeStyle = 'rgba(240, 249, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cw * 0.34, -2);
  ctx.lineTo(-cw * 0.25, -14);
  ctx.moveTo(cw * 0.34, 4);
  ctx.lineTo(-cw * 0.25, 16);
  ctx.stroke();

  const drawCroppedWithTailWave = (alpha: number, clipMode: 'submerged' | 'emerged') => {
    if (!activeImg) return;
    ctx.save();
    ctx.beginPath();
    if (clipMode === 'submerged') {
      ctx.rect(-cw * 0.7, 0, cw * 1.4, ch * 1.2);
    } else {
      ctx.rect(-cw * 0.7, -ch * 1.4, cw * 1.4, ch * 1.4);
    }
    ctx.clip();

    ctx.globalAlpha = alpha;
    ctx.translate(lungeX, liftY + bob);
    ctx.rotate(pitchRad);

    const drawX = -cw / 2;
    const drawY = -ch * 0.52;
    const iw = activeImg.width;
    const ih = activeImg.height;

    if (croc.state === 'swimming') {
      // Rear 45% tail/body in 4 strips with smooth sinusoidal wave; front 55% solid
      const tailFrac = 0.45;
      const strips = 4;
      const stripSrcW = (iw * tailFrac) / strips;
      const stripDstW = (cw * tailFrac) / strips;
      for (let s = 0; s < strips; s++) {
        const waveDy = Math.sin(elapsed * 5.2 - (strips - s) * 0.85 + croc.minX * 0.01) * 3.6;
        ctx.drawImage(
          activeImg,
          s * stripSrcW,
          0,
          stripSrcW + 1,
          ih,
          drawX + s * stripDstW,
          drawY + waveDy,
          stripDstW + 0.8,
          ch
        );
      }
      ctx.drawImage(
        activeImg,
        iw * tailFrac,
        0,
        iw * (1 - tailFrac),
        ih,
        drawX + cw * tailFrac,
        drawY,
        cw * (1 - tailFrac),
        ch
      );
    } else {
      ctx.drawImage(activeImg, drawX, drawY, cw, ch);
    }
    ctx.restore();
  };

  if (activeImg) {
    // 1. Submerged body & tail beneath the waterline (translucent + river-water tint)
    drawCroppedWithTailWave(0.62, 'submerged');
    ctx.save();
    ctx.fillStyle = 'rgba(22, 95, 115, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 14, cw * 0.48, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Emerged upper snout, eyes, nostrils & dorsal ridges cleanly above the waterline
    drawCroppedWithTailWave(1.0, 'emerged');
  }

  // Crisp whitewater foam line where body breaks the river surface
  ctx.fillStyle = 'rgba(240, 249, 255, 0.78)';
  ctx.fillRect(-cw * 0.36, -1, cw * 0.72, 3.5);
  ctx.restore();

  if (isLunging || croc.state === 'snapping') {
    ctx.save();
    ctx.font = 'bold 10px "Press Start 2P", monospace';
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    ctx.textAlign = 'center';
    ctx.strokeText('CHOMP!', cx, cy - 52 * ds);
    ctx.fillText('CHOMP!', cx, cy - 52 * ds);
    ctx.restore();
  }
}

export function renderChitwanEpilogue(
  ctx: CanvasRenderingContext2D,
  t: number,
  viewW: number,
  viewH: number,
  /** live 3D saucer drawer (x, y, width) */
  drawUfo?: (x: number, y: number, w: number) => void,
  mode: 'chitwan' | 'broccoli' = 'chitwan'
): void {
  ctx.save();

  // 15s Epilogue: Sky transitions smoothly from warm Chitwan dusk -> deep starry night
  const nightMix = Math.min(1, t / 5.0);
  const sky = ctx.createLinearGradient(0, 0, 0, viewH);
  sky.addColorStop(0, nightMix > 0.4 ? '#020617' : '#0f172a');
  sky.addColorStop(0.65, nightMix > 0.6 ? '#0f172a' : '#1e1b4b');
  sky.addColorStop(1, nightMix > 0.7 ? '#1e293b' : '#7c2d12');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);

  // Twinkling stars appear as UFO climbs
  for (let i = 0; i < 65; i++) {
    const sx = (i * 173 + 31) % viewW;
    const sy = (i * 97 + 19) % (viewH * 0.72);
    const alpha = Math.min(1, nightMix * 1.2) * (0.3 + 0.7 * Math.abs(Math.sin(t * 2.2 + i)));
    ctx.fillStyle = `rgba(255, 255, 240, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Glowing Moon in upper-right sky
  const moonX = viewW * 0.8;
  const moonY = viewH * 0.2;
  const moonR = Math.min(viewW, viewH) * 0.085;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.6, moonX, moonY, moonR * 2.5);
  moonGlow.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
  moonGlow.addColorStop(0.5, 'rgba(253, 224, 71, 0.25)');
  moonGlow.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  // Moon craters
  ctx.fillStyle = 'rgba(202, 138, 4, 0.25)';
  ctx.beginPath();
  ctx.arc(moonX - moonR * 0.28, moonY - moonR * 0.15, moonR * 0.18, 0, Math.PI * 2);
  ctx.arc(moonX + moonR * 0.25, moonY + moonR * 0.22, moonR * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Distant Himalayas & Chitwan Jungle Horizon
  const horizonY = viewH * 0.78;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(viewW * 0.2, horizonY - 75);
  ctx.lineTo(viewW * 0.45, horizonY - 30);
  ctx.lineTo(viewW * 0.65, horizonY - 95);
  ctx.lineTo(viewW * 0.85, horizonY - 40);
  ctx.lineTo(viewW, horizonY - 65);
  ctx.lineTo(viewW, viewH);
  ctx.lineTo(0, viewH);
  ctx.closePath();
  ctx.fill();

  // Ground
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, horizonY, viewW, viewH - horizonY);

  // Citizens waving goodbye on the ground!
  const citizenCount = Math.max(5, Math.floor(viewW / 140));
  for (let i = 0; i < citizenCount; i++) {
    const cx = viewW * 0.12 + (i / Math.max(1, citizenCount - 1)) * (viewW * 0.76);
    const cy = horizonY + 34 + (i % 2) * 14;
    const wave = Math.sin(t * 8 + i * 1.4) * 9;
    ctx.fillStyle = ['#f59e0b', '#38bdf8', '#ef4444', '#10b981', '#a855f7'][i % 5];
    ctx.fillRect(cx - 8, cy - 30, 16, 20);
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(cx, cy - 38, 7, 0, Math.PI * 2);
    ctx.fill();
    // Waving hand!
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 6, cy - 26);
    ctx.lineTo(cx + 16, cy - 44 + wave);
    ctx.stroke();

    if (t < 10.5 && i % 2 === 0) {
      ctx.font = 'bold 9px "Press Start 2P", monospace';
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'center';
      ctx.fillText(i === 0 ? 'BYE SPACE BROS!' : 'SAFE TRAVELS!', cx, cy - 54);
    }
  }

  // UFO ascending from Earth (0..11.2s) and blinking into the Moon (11.2..13.0s)
  if (t < 11.4) {
    const flyT = Math.min(1, t / 11.2);
    const ease = flyT < 0.5 ? 2 * flyT * flyT : 1 - Math.pow(-2 * flyT + 2, 2) / 2;
    const ux = viewW * 0.25 + (moonX - viewW * 0.25) * ease;
    const uy = horizonY - 80 + (moonY - (horizonY - 80)) * ease;
    const uScale = Math.max(0.06, 1 - ease * 0.92);
    if (drawUfo) {
      drawUfo(ux, uy, 210 * uScale);
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(ux, uy, 60 * uScale, 20 * uScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Blink / Flash into the Moon at 11.2s..12.8s!
  if (t >= 11.0 && t <= 13.0) {
    const bt = (t - 11.0) / 2.0;
    const flash = Math.sin(bt * Math.PI);
    ctx.fillStyle = `rgba(255, 255, 255, ${(flash * 0.95).toFixed(2)})`;
    const r = moonR * (0.4 + flash * 1.4);
    ctx.beginPath();
    ctx.arc(moonX, moonY, r, 0, Math.PI * 2);
    ctx.fill();
    // Twinkle cross on Moon
    ctx.strokeStyle = `rgba(250, 204, 21, ${flash.toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(moonX - r * 1.3, moonY);
    ctx.lineTo(moonX + r * 1.3, moonY);
    ctx.moveTo(moonX, moonY - r * 1.3);
    ctx.lineTo(moonX, moonY + r * 1.3);
    ctx.stroke();
  }

  // Closing Epilogue Captions (word-wrapped so long text never clips off mobile viewports)
  const compact = viewW < 760;
  const drawCenteredLines = (text: string, font: string, color: string, startY: number, lineH: number) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    const maxW = viewW - 36;
    const words = text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const wd of words) {
      const test = cur ? `${cur} ${wd}` : wd;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = wd;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    lines.forEach((ln, idx) => ctx.fillText(ln, viewW / 2, startY + idx * lineH));
  };

  if (t >= 1.0 && t < 11.0) {
    drawCenteredLines(
      mode === 'broccoli'
        ? 'BROCCOLI, WAKANDA & BEAR BAHADUR WERE KIDNAPPED BY THE ALIENS — BOUND FOR THE MOON!'
        : 'THE VISITORS DEPART CHITWAN FOR THE MOON...',
      compact ? 'bold 10px "Press Start 2P", monospace' : 'bold 12px "Press Start 2P", monospace',
      '#e2e8f0',
      46,
      18
    );
  } else if (t >= 11.5) {
    drawCenteredLines(
      mode === 'broccoli'
        ? 'BANISHED TO THE MOON FOR GOOD! NEPAL & THE HIMALAYAS ARE SAFE!'
        : 'VICKEY DAI IS TRAINING TO JOIN THE DRAGONS SOON!',
      compact ? 'bold 11px "Press Start 2P", monospace' : 'bold 15px "Press Start 2P", monospace',
      '#fde047',
      viewH * 0.43,
      20
    );
    drawCenteredLines(
      mode === 'broccoli' ? 'FINAL STAGE COMPLETE — ROLLING CREDITS...' : 'EPILOGUE COMPLETE — ROLLING CREDITS...',
      compact ? 'bold 9px "Press Start 2P", monospace' : 'bold 11px "Press Start 2P", monospace',
      '#38bdf8',
      viewH * 0.54,
      16
    );
  }

  ctx.restore();
}
