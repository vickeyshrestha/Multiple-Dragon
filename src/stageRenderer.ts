// Renders the 2.5D Kathmandu & Narayanhiti Palace Stage 1 backdrop with multi-layer parallax & living NPCs
import { drawStreetMusicians } from './streetMusicians';
import { onCanvasCacheReset } from './canvasReset';
import { drawStoneKerb } from './stoneKerb';
import { beginSkyFrame, drawSkyBalloons, drawSkyPlanes } from './skyTraffic';
import { GlowColorKey, stampAdditiveGlow } from './sprites';
import { getGraphicsSettings } from './graphicsSettings';
import { drawNewariHouse, eavesLine, HOUSES, type HouseKind } from './newariHouses';
import { fillTexturedWall, wallTexForIndex, type WallTex } from './wallTextures';

export const WORLD_WIDTH = 9600;

export function renderKathmanduStage(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW = 1280,
  viewH = 720,
  laneTop = 435,
  stage: 1 | 2 | 3 = 1,
  tankMuzzleFlash = 0,
  tankFacing: 1 | -1 = -1,
  tankSmoke = 0,
  colonelShout = false,
  palaceImg?: HTMLImageElement,
  _dharaharaImg?: HTMLImageElement,
  weatherLevel: 0 | 1 | 2 = 0,
  mountains3dCanvas?: HTMLCanvasElement | null,
  streetRoad3D?: ((ctx: CanvasRenderingContext2D, cameraX: number) => boolean) | null,
  farBackdrop?: (() => void) | null
): void {
  if (stage !== 1) {
    renderPokharaStage(
      ctx,
      cameraX,
      time,
      viewW,
      viewH,
      laneTop,
      tankMuzzleFlash,
      tankFacing,
      tankSmoke,
      colonelShout,
      weatherLevel,
      mountains3dCanvas,
      streetRoad3D,
      stage === 3
    );
    return;
  }
  // 1. Himalayan Dusk Sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, laneTop);
  skyGrad.addColorStop(0, '#120d26');
  skyGrad.addColorStop(0.45, '#4b1f44');
  skyGrad.addColorStop(0.82, '#c85038');
  skyGrad.addColorStop(1, '#f3a154');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, laneTop);

  // Setting Sun glow behind Himalayas
  const sunX = Math.min(viewW - 140, 920) - cameraX * 0.03;
  const sunY = Math.max(150, laneTop - 195);
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 180);
  sunGrad.addColorStop(0, 'rgba(255, 244, 190, 0.95)');
  sunGrad.addColorStop(0.35, 'rgba(255, 165, 80, 0.45)');
  sunGrad.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 40, viewW, laneTop - 40);

  // Moving Clouds & Sky Traffic behind Himalayas
  drawSkyTrafficAndClouds(ctx, cameraX, time, viewW, laneTop, 'back');

  // 2. Far Parallax: 3D Moonlit Himalayan Peaks (or 2D fallback)
  if (mountains3dCanvas && mountains3dCanvas.width > 0 && mountains3dCanvas.height > 0) {
    ctx.drawImage(mountains3dCanvas, 0, 0, viewW, viewH);
  } else {
    drawHimalayas(ctx, cameraX * 0.08, viewW, laneTop);
  }

  // Far mountain-sky creatures (Stage 1: King Pakoda), in front of the peaks and behind the whole city
  farBackdrop?.();

  // Foreground Sky Traffic passing in front of Himalayas
  drawSkyTrafficAndClouds(ctx, cameraX, time, viewW, laneTop, 'front');

  // 3. Mid-Far Parallax: Kathmandu Valley Skyline + Swayambhu Stupa (0.22x)
  drawValleySkyline(ctx, cameraX * 0.22, time, viewW, laneTop);

  // 4. Midground: Narayanhiti Palace Wall, Nepali Shops, Temples, Flags & Living NPCs
  // 3b. HD Kathmandu landmarks (Dharahara, Hanuman Dhoka, Ghantaghar, Boudhanath, Swayambhunath, Pashupatinath)
  drawKathmanduLandmarks(ctx, cameraX, viewW, laneTop);

  drawPalaceDistrict(ctx, cameraX, time, viewW, laneTop, palaceImg, weatherLevel);

  // 5. Playable 2.5D Street Plane (Durbar Marg / Narayanhiti Avenue)
  // Neutral PBR asphalt (Three.js, lit MeshStandardMaterial); falls back to the procedural street without WebGL
  const asphalt1 = !!streetRoad3D?.(ctx, cameraX);
  if (!asphalt1) {
    const streetGrad = ctx.createLinearGradient(0, laneTop, 0, viewH);
    streetGrad.addColorStop(0, '#3a3238');
    streetGrad.addColorStop(0.12, '#4a4046');
    streetGrad.addColorStop(0.85, '#2d262b');
    streetGrad.addColorStop(1, '#1d181c');
    ctx.fillStyle = streetGrad;
    ctx.fillRect(0, laneTop, viewW, viewH - laneTop);
  }

  // Sidewalk & Curb
  if (!drawStoneKerb(ctx, cameraX, viewW, laneTop, 'dusk')) {
    ctx.fillStyle = '#6c5f63';
    ctx.fillRect(0, laneTop - 16, viewW, 20);
    ctx.fillStyle = '#8b7b7d';
    ctx.fillRect(0, laneTop - 18, viewW, 4);
  }

  if (asphalt1) return; // asphalt texture carries its own cracks & lane markings

  // Scrolling Cobblestone / Paving Grid (supports negative cameraX for Police Special far-left pan)
  ctx.strokeStyle = 'rgba(255, 225, 190, 0.07)';
  ctx.lineWidth = 2;
  const tileW = 96;
  const offsetX = -(((cameraX % tileW) + tileW) % tileW);
  for (let x = offsetX; x < viewW + tileW; x += tileW) {
    ctx.beginPath();
    ctx.moveTo(x, laneTop + 6);
    ctx.lineTo(x - 42, viewH);
    ctx.stroke();
  }
  for (let y = laneTop + 52; y < viewH; y += 56) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(viewW, y);
    ctx.stroke();
  }

  // Center avenue dashed markings
  ctx.fillStyle = 'rgba(244, 196, 98, 0.22)';
  const dashStep = 140;
  const dashStart = -(((cameraX % dashStep) + dashStep) % dashStep);
  for (let x = dashStart; x < viewW; x += dashStep) {
    ctx.fillRect(x, laneTop + (viewH - laneTop) * 0.45, 64, 5);
  }
}

function drawSkyTrafficAndClouds(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW: number,
  laneTop: number,
  layer: 'back' | 'front'
): void {
  if (layer === 'back') {
    // Drifting clouds
    const cloudSpan = viewW + 400;
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 290 + time * (12 + (i % 3) * 5) - cameraX * 0.04) % cloudSpan + cloudSpan) % cloudSpan - 180;
      const cy = 62 + (i % 3) * 44;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 220, 195, 0.22)' : 'rgba(235, 175, 165, 0.16)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 56, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 28, cy + 5, 34, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 32, cy + 6, 38, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Airline flybys (Yeti / Buddha Air ATR-72s, Nepal Airlines A350) on the distant sky layer, in front of the
  // peaks and behind the whole city; laid out once per frame with collision avoidance (King Pakoda included)
  const sky = beginSkyFrame('ktm', time, cameraX, viewW, laneTop);
  if (layer === 'front') drawSkyPlanes(ctx, 'ktm', time);

  // Patrolling Private Nepali Helicopters (Simrik Air & Air Dynasty, anchored in wide world sky space)
  const ktmHelis = [
    { speed: 68, offset: 480, yOff: 255, dir: -1 as const, name: 'SIMRIK AIR', c1: '#dc2626', c2: '#1d4ed8' },
    { speed: 54, offset: 2200, yOff: 195, dir: 1 as const, name: 'AIR DYNASTY', c1: '#0f766e', c2: '#facc15' },
  ];
  for (let i = 0; i < ktmHelis.length; i++) {
    const hl = ktmHelis[i];
    const heliSpan = 5600;
    const worldX = (((hl.dir * time * hl.speed + hl.offset) % heliSpan) + heliSpan) % heliSpan;
    const cycle = Math.floor(Math.abs(time * hl.speed) / heliSpan);
    const isFront = ((cycle + i) & 1) === 0;
    const hx = worldX - cameraX * 0.65;
    if (hx < -220 || hx > viewW + 220) continue;
    const hs = isFront ? 0.72 : 0.58;
    const hy0 = Math.max(85, laneTop - hl.yOff + Math.sin(time * 2.5 + i) * 6);
    // never touches a plane or King Pakoda: box ~100x42 * scale centred a little behind the cabin
    const hy = sky.place(`heli${i}`, hx - hl.dir * 10 * hs, hy0 - 4 * hs, 104 * hs, 44 * hs) + 4 * hs;
    if ((layer === 'front') !== isFront) continue;
    const ha = sky.alpha(`heli${i}`);
    if (ha <= 0.02) continue;
    ctx.save();
    ctx.globalAlpha *= ha;
    drawNepaliHelicopter(ctx, hx, hy, hs, hl.dir, hl.name, hl.c1, hl.c2, time);
    ctx.restore();
  }
}

function drawHimalayas(ctx: CanvasRenderingContext2D, scrollX: number, viewW: number, laneTop: number): void {
  const peaks = [
    { x: 0, w: 320, h: 175 },
    { x: 220, w: 380, h: 225 },
    { x: 510, w: 340, h: 195 },
    { x: 760, w: 420, h: 245 },
    { x: 1080, w: 360, h: 205 },
    { x: 1360, w: 400, h: 230 },
  ];

  const span = 1760;
  const base = laneTop - 95;
  for (let repeat = -1; repeat <= 1; repeat++) {
    for (const p of peaks) {
      const px = ((p.x - (scrollX % span)) + repeat * span);
      if (px + p.w < -50 || px > viewW + 50) continue;

      ctx.fillStyle = '#332445';
      ctx.beginPath();
      ctx.moveTo(px, base);
      ctx.lineTo(px + p.w * 0.48, base - p.h);
      ctx.lineTo(px + p.w, base);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 224, 210, 0.72)';
      ctx.beginPath();
      ctx.moveTo(px + p.w * 0.48, base - p.h);
      ctx.lineTo(px + p.w * 0.34, base - p.h * 0.56);
      ctx.lineTo(px + p.w * 0.46, base - p.h * 0.62);
      ctx.lineTo(px + p.w * 0.54, base - p.h * 0.54);
      ctx.lineTo(px + p.w * 0.63, base - p.h * 0.58);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/**
 * HD Kathmandu landmarks (public/sprites/props/landmarks, cut from kathmandu_landmarks.png by
 * scratch/process_landmarks.py). Far background layer: parallax 0.36-0.4, bases tucked behind the palace wall,
 * no collision. Each sits centred on screen when the camera centre reaches its world X. Pre-tinted once with
 * Kathmandu's dusk light (warm sunset wash + violet base haze) so they sit in the evening scene.
 */
type LandmarkDef = { name: string; x: number; h: number; rate: number; lift: number; edgeFade?: boolean };
type LandmarkTint = 'kathmandu' | 'pokhara';

const KTM_LANDMARKS: LandmarkDef[] = [
  { name: 'dharahara', x: 400, h: 300, rate: 0.4, lift: 0 },
  { name: 'hanuman_dhoka', x: 1400, h: 225, rate: 0.38, lift: 0 },
  { name: 'ghantaghar', x: 2800, h: 245, rate: 0.38, lift: 0 },
  { name: 'boudhanath', x: 4200, h: 215, rate: 0.36, lift: 0 },
  { name: 'swayambhunath', x: 5600, h: 240, rate: 0.36, lift: 26 }, // hilltop: sits a little higher
  { name: 'pashupatinath', x: 7000, h: 235, rate: 0.38, lift: 0 },
];

/** Pokhara far-shore landmarks behind Phewa Lake (Tal Barahi is drawn ON the lake separately). */
const PKR_LANDMARKS: LandmarkDef[] = [
  { name: 'sarangkot', x: 500, h: 170, rate: 0.3, lift: 8, edgeFade: true },
  { name: 'bindhyabasini', x: 1600, h: 150, rate: 0.3, lift: 4 },
  { name: 'shanti_stupa', x: 4000, h: 178, rate: 0.28, lift: 18 }, // high distant ridge
  { name: 'jangchub_choeling', x: 5400, h: 140, rate: 0.3, lift: 0 },
  { name: 'pumdikot_shiva', x: 6800, h: 176, rate: 0.28, lift: 14 }, // hilltop statue
];
const PKR_TAL_BARAHI: LandmarkDef = { name: 'tal_barahi', x: 2800, h: 80, rate: 0.35, lift: 0 };

const landmarkImgs = new Map<string, HTMLImageElement>();
const landmarkTinted = new Map<string, HTMLCanvasElement>();

function getTintedLandmark(name: string, tint: LandmarkTint, edgeFade = false): HTMLCanvasElement | null {
  const key = `${tint}/${name}`;
  const cached = landmarkTinted.get(key);
  if (cached) return cached;
  let img = landmarkImgs.get(key);
  if (!img) {
    img = new Image();
    img.src = `/sprites/props/${tint === 'kathmandu' ? 'landmarks' : 'landmarks_pokhara'}/${name}.png`;
    landmarkImgs.set(key, img);
  }
  if (!img.complete || img.naturalWidth === 0) return null;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const o = c.getContext('2d');
  if (!o) return null;
  o.drawImage(img, 0, 0);
  o.globalCompositeOperation = 'source-atop';
  // Golden-orange sunset light from above
  const warm = o.createLinearGradient(0, 0, 0, c.height);
  warm.addColorStop(0, tint === 'kathmandu' ? 'rgba(255, 170, 90, 0.24)' : 'rgba(255, 196, 110, 0.2)');
  warm.addColorStop(1, 'rgba(255, 120, 70, 0.1)');
  o.fillStyle = warm;
  o.fillRect(0, 0, c.width, c.height);
  // Distance: atmospheric haze thicker toward the base (Kathmandu dusk violet, Pokhara cool lake-air teal-blue)
  const haze = o.createLinearGradient(0, 0, 0, c.height);
  const hz = tint === 'kathmandu' ? '92, 60, 110' : '60, 96, 130';
  haze.addColorStop(0, `rgba(${hz}, ${tint === 'kathmandu' ? 0.12 : 0.18})`);
  haze.addColorStop(1, `rgba(${hz}, ${tint === 'kathmandu' ? 0.34 : 0.4})`);
  o.fillStyle = haze;
  o.fillRect(0, 0, c.width, c.height);
  if (edgeFade) {
    // Feather a rectangular backdrop (e.g. Sarangkot's mountain panel) into the sky
    o.globalCompositeOperation = 'destination-in';
    const fx = o.createLinearGradient(0, 0, c.width, 0);
    fx.addColorStop(0, 'rgba(0, 0, 0, 0)');
    fx.addColorStop(0.22, 'rgba(0, 0, 0, 1)');
    fx.addColorStop(0.78, 'rgba(0, 0, 0, 1)');
    fx.addColorStop(1, 'rgba(0, 0, 0, 0)');
    o.fillStyle = fx;
    o.fillRect(0, 0, c.width, c.height);
  }
  landmarkTinted.set(key, c);
  return c;
}

/** Each landmark sits centred on screen when the camera centre reaches its world X (parallax `rate`). */
function drawLandmarkSet(
  ctx: CanvasRenderingContext2D,
  defs: readonly LandmarkDef[],
  tint: LandmarkTint,
  cameraX: number,
  viewW: number,
  groundY: number
): void {
  const camCentre = cameraX + viewW / 2;
  for (const lm of defs) {
    const tex = getTintedLandmark(lm.name, tint, lm.edgeFade);
    if (!tex) continue;
    const h = Math.min(lm.h, Math.max(50, groundY - lm.lift - 24));
    const w = (tex.width / tex.height) * h;
    const cx = viewW / 2 + (lm.x - camCentre) * lm.rate;
    if (cx + w / 2 < -20 || cx - w / 2 > viewW + 20) continue;
    ctx.drawImage(tex, cx - w / 2, groundY - lm.lift - h, w, h);
  }
}

function drawKathmanduLandmarks(ctx: CanvasRenderingContext2D, cameraX: number, viewW: number, laneTop: number): void {
  drawLandmarkSet(ctx, KTM_LANDMARKS, 'kathmandu', cameraX, viewW, laneTop - 70); // bases hidden behind the palace wall
}

/**
 * Stage 1 Newari bystanders (public/sprites/npcs_ktm, built by scratch/process_npcs.py from the two
 * kathmandu_newari_npcs sheets). Each strip = same-size frames with a locked foot/cut baseline. Full-body photo
 * NPCs stand on the sidewalk; the waist-up illustrated ones stand behind a waist-high stall counter / brick ledge
 * that hides the cut edge. ~15% taller than the classic cartoon bystanders (adults ~67px), kids ~0.65x adults.
 */
type KtmNpcDef = {
  name: string;
  x: number;
  frames: number;
  fw: number;
  /** full standing height on screen (px) */
  fullH: number;
  /** fraction of the full body the art shows (1 = full body; waist-up art < 1) */
  visible: number;
  /** direction the source art faces (1 = right) */
  srcFacing: 1 | -1;
  counter?: 'stall' | 'ledge';
};
const KTM_NPC_FH = 300;
/** Global on-screen size boost for the Stage 1 bystanders (+35%). */
const KTM_NPC_SCALE = 1.35;
const KTM_NPCS: KtmNpcDef[] = [
  { name: 'grandfather', x: 610, frames: 2, fw: 172, fullH: 63, visible: 1, srcFacing: 1 },
  { name: 'chiya_vendor', x: 1060, frames: 2, fw: 313, fullH: 67, visible: 0.58, srcFacing: 1, counter: 'stall' },
  { name: 'schoolgirl', x: 1760, frames: 2, fw: 105, fullH: 44, visible: 1, srcFacing: 1 },
  { name: 'newari_woman', x: 2280, frames: 2, fw: 113, fullH: 67, visible: 1, srcFacing: 1 },
  { name: 'grandmother', x: 3240, frames: 2, fw: 249, fullH: 62, visible: 0.62, srcFacing: 1, counter: 'ledge' },
  { name: 'young_man', x: 3990, frames: 2, fw: 149, fullH: 68, visible: 1, srcFacing: -1 },
  { name: 'young_woman', x: 4870, frames: 3, fw: 247, fullH: 66, visible: 0.6, srcFacing: 1, counter: 'ledge' },
  { name: 'boy', x: 5560, frames: 2, fw: 267, fullH: 45, visible: 0.78, srcFacing: -1, counter: 'ledge' },
];
const ktmNpcImgs = new Map<string, HTMLImageElement>();
let stageFocusX = 0;
let crowdExcite = { x: 0, until: 0 };

/** Engine: world X the bystanders should face (active player). */
export function setStageFocusX(worldX: number): void {
  stageFocusX = worldX;
}
/** Engine: heavy hit / knockdown at worldX -> nearby bystanders animate faster for 1.2s. */
export function pulseStageCrowd(worldX: number, time: number): void {
  crowdExcite = { x: worldX, until: time + 1.2 };
}

function drawKtmNpcs(ctx: CanvasRenderingContext2D, cameraX: number, time: number, viewW: number, groundY: number): void {
  for (let i = 0; i < KTM_NPCS.length; i++) {
    const n = KTM_NPCS[i];
    const sx = n.x - cameraX;
    if (sx < -200 || sx > viewW + 200) continue;
    let img = ktmNpcImgs.get(n.name);
    if (!img) {
      img = new Image();
      img.src = `/sprites/npcs_ktm/${n.name}.png`;
      ktmNpcImgs.set(n.name, img);
    }
    if (!img.complete || img.naturalWidth === 0) continue;
    const excited = time < crowdExcite.until && Math.abs(crowdExcite.x - n.x) < 900;
    const fps = excited ? 5.5 : 3.2 + ((i * 0.37) % 0.8);
    const phase = i * 0.61;
    const frame = Math.floor(time * fps + phase * fps) % n.frames;
    const fullH = n.fullH * KTM_NPC_SCALE;
    const drawH = fullH * n.visible;
    const drawW = (n.fw / KTM_NPC_FH) * drawH;
    const bottom = groundY - fullH * (1 - n.visible); // where the art's cut edge / feet sit
    const faceRight = stageFocusX >= n.x;
    const flip = (faceRight ? 1 : -1) !== n.srcFacing;
    ctx.save();
    ctx.translate(sx, bottom);
    if (flip) ctx.scale(-1, 1);
    if (n.visible >= 1) {
      // soft contact shadow under full-body NPCs
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, drawW * 0.34, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(img, frame * n.fw, 0, n.fw, KTM_NPC_FH, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
    if (n.counter) drawNpcCounter(ctx, sx, groundY, bottom - fullH * 0.08, Math.max(22, drawW * 0.62), n.counter);
  }
}

/** Waist-high prop in front of a waist-up NPC: wooden chiya stall or low Newari brick ledge. */
function drawNpcCounter(ctx: CanvasRenderingContext2D, x: number, groundY: number, topY: number, w: number, kind: 'stall' | 'ledge'): void {
  const h = groundY - topY;
  ctx.save();
  if (kind === 'stall') {
    ctx.fillStyle = '#6b3f1f';
    ctx.fillRect(x - w / 2, topY, w, h);
    ctx.fillStyle = '#4a2a14';
    for (let px = x - w / 2 + 4; px < x + w / 2 - 2; px += 7) ctx.fillRect(px, topY + 4, 1, h - 5);
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(x - w / 2 - 2, topY - 3, w + 4, 4);
    // little steel glasses of chiya on the counter
    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
    for (let k = 0; k < 3; k++) ctx.fillRect(x + w * 0.1 + k * 4, topY - 6, 3, 4);
    ctx.fillStyle = '#c2410c';
    for (let k = 0; k < 3; k++) ctx.fillRect(x + w * 0.1 + k * 4 + 0.5, topY - 4.5, 2, 2);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('चिया', x, topY + h * 0.5);
  } else {
    ctx.fillStyle = '#8f3b2c';
    ctx.fillRect(x - w / 2, topY, w, h);
    ctx.strokeStyle = 'rgba(60, 20, 14, 0.55)';
    ctx.lineWidth = 1;
    for (let y = topY + 4; y < groundY; y += 4) {
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y);
      ctx.lineTo(x + w / 2, y);
      ctx.stroke();
      const off = Math.round((y - topY) / 4) % 2 ? 0 : 4;
      for (let bx = x - w / 2 + off; bx < x + w / 2; bx += 8) {
        ctx.beginPath();
        ctx.moveTo(bx, y - 4);
        ctx.lineTo(bx, y);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#5b3a24'; // carved wooden cap rail
    ctx.fillRect(x - w / 2 - 2, topY - 3, w + 4, 3);
  }
  ctx.restore();
}

function drawValleySkyline(ctx: CanvasRenderingContext2D, scrollX: number, _time: number, viewW: number, laneTop: number): void {
  const base = laneTop - 40;
  const span = 1200;
  for (let r = 0; r <= 2; r++) {
    const ox = -(scrollX % span) + r * span;
    if (ox > viewW + 200) continue;
    const bldgs = [40, 95, 160, 440, 520, 610, 720, 810, 910, 1020, 1110];
    bldgs.forEach((bx, idx) => {
      const h = 54 + (idx % 3) * 28;
      const bw = 60;
      const depth = 12;
      // Front face
      ctx.fillStyle = '#23162a';
      ctx.fillRect(ox + bx, base - h, bw, h + 40);
      // 3D shaded side face
      ctx.fillStyle = '#160d1c';
      ctx.beginPath();
      ctx.moveTo(ox + bx + bw, base - h);
      ctx.lineTo(ox + bx + bw + depth, base - h + 6);
      ctx.lineTo(ox + bx + bw + depth, base + 40);
      ctx.lineTo(ox + bx + bw, base + 40);
      ctx.closePath();
      ctx.fill();

      // Pitched 3D roof on alternating buildings
      if (idx % 2 === 0) {
        ctx.fillStyle = '#2d1c36';
        ctx.beginPath();
        ctx.moveTo(ox + bx - 6, base - h);
        ctx.lineTo(ox + bx + bw / 2, base - h - 18);
        ctx.lineTo(ox + bx + bw + 6, base - h);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#31203b';
        ctx.fillRect(ox + bx - 2, base - h - 4, bw + 4, 4);
      }

      // Glowing dusk windows
      const rows = h > 80 ? 3 : 2;
      for (let wr = 0; wr < rows; wr++) {
        for (let wc = 0; wc < 3; wc++) {
          const lit = (idx + wr + wc) % 3 !== 0;
          ctx.fillStyle = lit ? 'rgba(251, 191, 36, 0.42)' : 'rgba(15, 23, 42, 0.65)';
          ctx.fillRect(ox + bx + 8 + wc * 16, base - h + 10 + wr * 18, 9, 11);
        }
      }
      // Ground-level doorway
      ctx.fillStyle = '#120a17';
      ctx.fillRect(ox + bx + 22, base - 16, 15, 22);
    });

  }
}

/** Newari carved-wood lattice window (46x56 opening + 8px surround), drawn once into a cached canvas. */
let newariWindowCanvas: HTMLCanvasElement | null = null;
function getNewariWindow(): HTMLCanvasElement {
  if (newariWindowCanvas) return newariWindowCanvas;
  const W = 62;
  const H = 74;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const ox = 8;
  const oy = 8;
  const ow = 46;
  const oh = 56;
  // Soft recess shadow on the wall
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(ox - 4, oy - 2, ow + 10, oh + 10);
  // Outer carved frame (dark sal wood)
  g.fillStyle = '#3b2314';
  g.fillRect(ox - 4, oy - 4, ow + 8, oh + 8);
  g.fillStyle = '#5a3620';
  g.fillRect(ox - 2, oy - 2, ow + 4, oh + 4);
  // Dark interior behind the lattice
  g.fillStyle = '#1a0f0a';
  g.fillRect(ox, oy, ow, oh);
  // Diagonal lattice (ankhi jhyal) clipped to the opening
  g.save();
  g.beginPath();
  g.rect(ox + 2, oy + 2, ow - 4, oh - 4);
  g.clip();
  g.strokeStyle = '#7a4a2a';
  g.lineWidth = 2;
  for (let k = -oh; k < ow + oh; k += 7) {
    g.beginPath();
    g.moveTo(ox + k, oy);
    g.lineTo(ox + k + oh, oy + oh);
    g.moveTo(ox + k + oh, oy);
    g.lineTo(ox + k, oy + oh);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255, 200, 140, 0.18)';
  g.lineWidth = 1;
  for (let k = -oh; k < ow + oh; k += 7) {
    g.beginPath();
    g.moveTo(ox + k - 1, oy);
    g.lineTo(ox + k + oh - 1, oy + oh);
    g.stroke();
  }
  g.restore();
  // Centre mullion
  g.fillStyle = '#4a2c18';
  g.fillRect(ox + ow / 2 - 1.5, oy, 3, oh);
  // Lintel with extended "ears" (classic Newari lintel) + sill
  g.fillStyle = '#3b2314';
  g.fillRect(0, oy - 8, W, 6);
  g.fillRect(2, oy + oh + 3, W - 4, 5);
  g.fillStyle = '#6b4226';
  g.fillRect(1, oy - 8, W - 2, 2);
  g.fillRect(3, oy + oh + 3, W - 6, 1.5);
  // Carved tick pattern on the lintel
  g.fillStyle = '#24140b';
  for (let tx = 4; tx < W - 3; tx += 5) g.fillRect(tx, oy - 5, 2, 2);
  newariWindowCanvas = c;
  return c;
}

function drawPalaceDistrict(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW: number,
  laneTop: number,
  palaceImg?: HTMLImageElement,
  weatherLevel: 0 | 1 | 2 = 0
): void {
  const base = laneTop - 18;
  const wallStart = -cameraX;

  // Perimeter Red-Brick & Cream Palace Compound Wall (extends to -6400 for far-left police scroll)
  for (let wx = -6400; wx < WORLD_WIDTH; wx += 240) {
    const sx = wallStart + wx;
    if (sx + 260 < 0 || sx > viewW) continue;

    // Compound wall panel: textured, alternating left-to-right so neighbouring panels never match
    if (!fillTexturedWall(ctx, wallTexForIndex(Math.round((wx + 6400) / 240), 1), sx, base - 110, 220, 110, { paint: '#b98f7a' })) {
      ctx.fillStyle = '#b98f7a';
      ctx.fillRect(sx, base - 110, 220, 110);
    }
    ctx.fillStyle = '#7c2d2a';
    ctx.fillRect(sx, base - 116, 220, 12);
    ctx.fillRect(sx, base - 24, 220, 24);

    // Carved Newari lattice windows (ankhi jhyal), baked once
    const win = getNewariWindow();
    ctx.drawImage(win, sx + 40 - 8, base - 92 - 8);
    ctx.drawImage(win, sx + 134 - 8, base - 92 - 8);

    ctx.fillStyle = '#d9c7b8';
    ctx.fillRect(sx + 216, base - 134, 28, 134);
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(sx + 212, base - 140, 36, 8);

    if (wx % 480 === 0) {
      drawLantern(ctx, sx + 230, base - 175, time);
    } else if (wx % 960 === 240) {
      drawNepalFlag(ctx, sx + 230, base - 184, time, weatherLevel);
    }
  }

  // Ground-mounted Roadside & Courtyard Nepal Flagpoles (anchored flush into pavement with stone base)
  [240, 1420, 2650, 3880, 5120].forEach((fxWorld) => {
    const fx = fxWorld - cameraX;
    if (fx < -60 || fx > viewW + 60) return;
    drawNepalFlag(ctx, fx, base - 166, time, weatherLevel, 166, base + 2);
  });

  // Nepali Shops along the street (with blinking Devanagari & English neon signs)
  const shops: Array<{ x: number; kind: HouseKind; name: string; color: string; awning: string }> = [
    { x: 420, kind: 'tea', name: 'चिया पसल', color: '#9a3412', awning: '#f59e0b' },
    { x: 1180, kind: 'momo', name: 'म:म: हाउस', color: '#7f1d1d', awning: '#dc2626' },
    { x: 2150, kind: 'grocery', name: 'किराना पसल', color: '#1e3a8a', awning: '#eab308' },
    { x: 3050, kind: 'hotel', name: 'होटल नेपाल', color: '#78350f', awning: '#ef4444' },
    { x: 4050, kind: 'sweets', name: 'मिठाई पसल', color: '#4c1d95', awning: '#facc15' },
    { x: 5350, kind: 'books', name: 'THAMEL BOOKS', color: '#0f766e', awning: '#f59e0b' },
    { x: 6450, kind: 'herbs', name: 'HIMALAYAN HERBS', color: '#166534', awning: '#ef4444' },
  ];
  shops.forEach((sh, i) => {
    const sx = sh.x - cameraX;
    if (sx + 280 < 0 || sx - 60 > viewW) return;
    if (drawNewariHouse(ctx, sh.kind, sx + 108, base, viewW)) {
      drawHouseLights(ctx, sh.kind, sx + 108, base, sh.name, time, sh.x);
      return;
    }
    drawNepaliShop(ctx, sx, base, sh.name, sh.color, sh.awning, time, false, wallTexForIndex(i));
  });

  // Living Background NPCs (sitting outside shops, dancing near temples, panicking/watching, traditional Newari men & women)
  const npcs: Array<{ x: number; kind: 'sit' | 'dance' | 'panic' | 'work' | 'newar_man' | 'newar_woman'; shirt: string }> = [
    { x: 465, kind: 'sit', shirt: '#f59e0b' },
    { x: 520, kind: 'newar_woman', shirt: '#dc2626' },
    { x: 760, kind: 'newar_man', shirt: '#f8fafc' },
    { x: 890, kind: 'dance', shirt: '#ec4899' },
    { x: 935, kind: 'newar_woman', shirt: '#b91c1c' },
    { x: 1240, kind: 'sit', shirt: '#22c55e' },
    { x: 1520, kind: 'panic', shirt: '#ef4444' },
    { x: 2080, kind: 'newar_man', shirt: '#f1f5f9' },
    { x: 2210, kind: 'newar_woman', shirt: '#991b1b' },
    { x: 2680, kind: 'dance', shirt: '#f97316' },
    { x: 3120, kind: 'newar_man', shirt: '#e2e8f0' },
    { x: 3360, kind: 'newar_woman', shirt: '#dc2626' },
    { x: 3530, kind: 'panic', shirt: '#eab308' },
    { x: 4120, kind: 'work', shirt: '#3b82f6' },
    { x: 4460, kind: 'newar_man', shirt: '#f8fafc' },
    { x: 4620, kind: 'newar_woman', shirt: '#b91c1c' },
    { x: 5210, kind: 'dance', shirt: '#ec4899' },
    { x: 5980, kind: 'newar_man', shirt: '#f1f5f9' },
    { x: 6320, kind: 'panic', shirt: '#f59e0b' },
    { x: 7020, kind: 'newar_woman', shirt: '#dc2626' },
  ];
  for (const n of npcs) {
    const nx = n.x - cameraX;
    if (nx < -40 || nx > viewW + 40) continue;
    drawBackgroundNpc(ctx, nx, base + 4, n.kind, n.shirt, time, n.x);
  }

  // HD animated Newari bystanders (kept alongside the classic NPCs above)
  drawKtmNpcs(ctx, cameraX, time, viewW, base + 4);

  // Street food vendors cooking momo / chatpate
  [
    { x: 680, label: 'CHATPATE' },
    { x: 2920, label: 'HOT MOMO' },
  ].forEach((v) => {
    const vx = v.x - cameraX;
    if (vx < -140 || vx > viewW + 140) return;
    drawStreetFoodVendor(ctx, vx, base + 4, time, v.label, v.x);
  });

  // Ornate Nepali Background Street Lamps & Sidewalk Props along Kathmandu Avenue (placed clear of shop signs)
  for (let lxWorld = 240; lxWorld <= 7580; lxWorld += 340) {
    if (shops.some((sh) => lxWorld >= sh.x - 24 && lxWorld <= sh.x + 250)) continue;
    const lx = lxWorld - cameraX;
    if (lx < -80 || lx > viewW + 80) continue;
    drawStreetLamp(ctx, lx, base - 2, time, 1, 1);
    if (lxWorld % 680 === 240) {
      drawSidewalkProp(ctx, lx + 52, base + 2, 'bollard');
    } else if (lxWorld % 1020 === 580) {
      drawSidewalkProp(ctx, lx + 56, base + 2, 'gagri');
    }
  }

  // Kids flying Nepali changa kites
  [1410, 3880].forEach((kxWorld) => {
    const kx = kxWorld - cameraX;
    if (kx < -140 || kx > viewW + 140) return;
    drawKidsFlyingKites(ctx, kx, base + 4, time);
  });

  // Street musicians (guitar duo on cajons + saxophone), baked from a 3D scan
  [2420, 4340].forEach((dxWorld) => {
    const dx = dxWorld - cameraX;
    if (dx < -140 || dx > viewW + 140) return;
    if (!drawStreetMusicians(ctx, dx, base + 4, time, 'dusk')) drawLadiesGroupDance(ctx, dx, base + 4, time); // baked 3D street musicians
  });

  // Grand Narayanhiti Palace Complex & Ceremonial Gates (Boss Arena: x=7750..9550)
  const palaceX = 7850 - cameraX;
  if (palaceX < viewW + 200 && palaceX + 1250 > -200) {
    drawNarayanhitiPalace(ctx, palaceX, base, time, cameraX >= 7250, palaceImg);
  }
}

/** The neon name on a painted Newari shop's signboard, and the coloured bulbs under its eaves. */
function drawHouseLights(ctx: CanvasRenderingContext2D, kind: HouseKind, cx: number, base: number, label: string, time: number, seed: number, lakeViewW = 0): void {
  const at = (HOUSES[kind] as { sign?: { x: number; y: number } }).sign;
  if (!at) return;
  const { neonColors, glowKeys, colorIdx, neonCol, glowKey, neonPower } = neonSign(label, time, '#f59e0b', lakeViewW > 0);
  const on = neonPower > 0.3;
  const nepali = /[\u0900-\u097F]/.test(label);
  const w = label.length > 16 ? 152 : 128;
  const h = 20;
  const x = cx + at.x - w / 2;
  const y = base - at.y - h / 2;
  ctx.save();
  ctx.fillStyle = '#090d16';
  ctx.fillRect(x, y, w, h);
  if (on) stampAdditiveGlow(ctx, glowKey, cx + at.x, base - at.y, 84, 24, 0.34 * neonPower);
  ctx.strokeStyle = on ? neonCol : '#334155';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(x, y, w, h);
  ctx.font = nepali ? 'bold 13px "Noto Sans Devanagari", "Mangal", "Rajdhani", sans-serif' : 'bold 12px "Rajdhani", sans-serif';
  ctx.fillStyle = on ? (nepali ? '#ffffff' : '#fef08a') : '#64748b';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx + at.x, base - at.y + 4.5, w - 10);
  if (lakeViewW > 0) {
    // Pokhara's night life: a neon tube along the eaves, and an OPEN sign under the awning
    const tube = (colorIdx + 2) % neonColors.length;
    const line = eavesLine(cx, base, lakeViewW);
    stampAdditiveGlow(ctx, glowKeys[tube], cx, line[1][1], 118, 20, 0.3);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    line.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.strokeStyle = neonColors[tube];
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    stampAdditiveGlow(ctx, 'amber', cx, base - 38, 104, 46, 0.26); // lamp light out of the open shopfront
    const ox = cx + 56;
    const oy = base - 58;
    stampAdditiveGlow(ctx, glowKey, ox, oy, 26, 14, 0.28 * neonPower);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(ox - 17, oy - 7, 34, 14);
    ctx.strokeStyle = neonCol;
    ctx.lineWidth = 2;
    ctx.strokeRect(ox - 17, oy - 7, 34, 14);
    ctx.font = 'bold 8px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('OPEN', ox, oy + 3);
  }
  ctx.restore();
  drawStringLights(ctx, cx - 92, base - 163, 184, time, seed);
}

/** Colour and flicker of a shop's neon sign: slow blinking, or steady with now and then an electrical flicker. */
function neonSign(label: string, time: number, awningColor: string, isPokhara: boolean) {
  const neonColors = ['#ec4899', '#38bdf8', '#22c55e', '#facc15', '#ef4444'];
  const glowKeys: GlowColorKey[] = ['magenta', 'cyan', 'green', 'amber', 'red'];
  const colorIdx = (label.length + (label.charCodeAt(0) || 0)) % neonColors.length;
  const neonCol = isPokhara || /[\u0900-\u097F]/.test(label) ? neonColors[colorIdx] : awningColor;
  const glowKey: GlowColorKey =
    neonCol === '#ec4899'
      ? 'magenta'
      : neonCol === '#38bdf8'
        ? 'cyan'
        : neonCol === '#22c55e'
          ? 'green'
          : neonCol === '#ef4444' || neonCol === '#dc2626'
            ? 'red'
            : 'amber';

  // Independent neon pattern: either slow rhythmic on/off blinking or steady with occasional electrical flicker
  const signSeed = (label.charCodeAt(0) || 1) * 0.73 + (label.length || 3) * 1.9;
  const isRhythmicBlink = (label.length & 1) === 0;
  let neonPower = 1.0;
  if (isRhythmicBlink) {
    const wave = Math.sin(time * 2.4 + signSeed);
    neonPower = wave > -0.25 ? 0.92 + 0.08 * Math.sin(time * 18 + signSeed) : 0.18;
  } else {
    const glitch = Math.sin(time * 23 + signSeed) * Math.sin(time * 7.3 + signSeed);
    neonPower = glitch > 0.86 ? 0.28 : 0.92 + Math.sin(time * 5 + signSeed) * 0.08;
  }
  return { neonColors, glowKeys, colorIdx, neonCol, glowKey, neonPower };
}

function drawNepaliShop(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  label: string,
  wallColor: string,
  awningColor: string,
  time: number,
  isPokhara = false,
  wallTex?: WallTex
): void {
  const w = 200;
  const h = 186;
  const depth = 22;

  // 3D shaded right-side extrusion wall
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(x + w, base - h);
  ctx.lineTo(x + w + depth, base - h + 10);
  ctx.lineTo(x + w + depth, base);
  ctx.lineTo(x + w, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();

  // Main front shop building: seamless wall texture (flat colour + lines until it loads)
  if (!wallTex || !fillTexturedWall(ctx, wallTex, x, base - h, w, h, { paint: wallColor })) {
    ctx.fillStyle = wallColor;
    ctx.fillRect(x, base - h, w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let ly = base - h + 18; ly < base; ly += 18) {
      ctx.beginPath();
      ctx.moveTo(x, ly);
      ctx.lineTo(x + w, ly);
      ctx.stroke();
    }
  }

  // 3D cornice roof ledge & parapet
  ctx.fillStyle = '#334155';
  ctx.fillRect(x - 4, base - h - 6, w + 8, 8);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(x + w + 4, base - h - 6);
  ctx.lineTo(x + w + depth + 2, base - h + 6);
  ctx.lineTo(x + w + depth + 2, base - h + 12);
  ctx.lineTo(x + w + 4, base - h + 2);
  ctx.closePath();
  ctx.fill();

  // Upper-floor carved wooden Newari windows (2nd floor)
  for (const wx of [x + 24, x + 84, x + 144]) {
    ctx.fillStyle = '#451a03';
    ctx.fillRect(wx - 3, base - 172, 38, 34);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(wx + 1, base - 168, 30, 26);
    // Wooden window mullions
    ctx.fillStyle = '#78350f';
    ctx.fillRect(wx + 15, base - 168, 3, 26);
    ctx.fillRect(wx + 1, base - 156, 30, 2.5);
    // 3D sill
    ctx.fillStyle = '#92400e';
    ctx.fillRect(wx - 5, base - 138, 42, 4);
  }

  // Ground-floor double wooden door & framed shop window
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x + 18, base - 98, 80, 98);
  ctx.fillStyle = '#1c1210';
  ctx.fillRect(x + 23, base - 93, 70, 93);
  // Recessed wooden door panels + brass handles
  ctx.fillStyle = '#78350f';
  ctx.fillRect(x + 24, base - 90, 32, 88);
  ctx.fillRect(x + 60, base - 90, 32, 88);
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 28, base - 82, 24, 34);
  ctx.strokeRect(x + 64, base - 82, 24, 34);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(x + 52, base - 46, 2.2, 0, Math.PI * 2);
  ctx.arc(x + 64, base - 46, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Shop display window with warm interior & muntins
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x + 110, base - 96, 70, 56);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(x + 114, base - 92, 62, 48);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(x + 144, base - 92, 3, 48);
  ctx.fillRect(x + 114, base - 68, 62, 3);
  ctx.fillRect(x + 108, base - 40, 74, 5);

  // Awning shadow cast onto wall
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x, base - 102, w, 9);

  // Striped 3D Awning
  ctx.fillStyle = awningColor;
  ctx.beginPath();
  ctx.moveTo(x - 10, base - 102);
  ctx.lineTo(x + 10, base - 126);
  ctx.lineTo(x + 190, base - 126);
  ctx.lineTo(x + 210, base - 102);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let ax = x + 6; ax < x + 190; ax += 28) {
    ctx.fillRect(ax, base - 124, 12, 22);
  }

  const { neonColors, glowKeys, colorIdx, neonCol, glowKey, neonPower } = neonSign(label, time, awningColor, isPokhara);

  ctx.save();
  ctx.fillStyle = '#090d16';
  ctx.fillRect(x + 20, base - 134, 160, 22);

  // Lightweight additive bloom behind neon signboard
  if (neonPower > 0.3) {
    stampAdditiveGlow(ctx, glowKey, x + 100, base - 123, 98, 22, 0.34 * neonPower);
  }

  ctx.strokeStyle = neonPower > 0.3 ? neonCol : '#334155';
  ctx.lineWidth = isPokhara ? 3.2 : 2.5;
  ctx.strokeRect(x + 20, base - 134, 160, 22);
  ctx.font = /[\u0900-\u097F]/.test(label)
    ? 'bold 13px "Noto Sans Devanagari", "Mangal", "Rajdhani", sans-serif'
    : 'bold 11px "Rajdhani", sans-serif';
  ctx.fillStyle = neonPower > 0.3 ? (isPokhara || /[\u0900-\u097F]/.test(label) ? '#ffffff' : '#fef08a') : '#64748b';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + 100, base - 118);
  ctx.textAlign = 'left';

  // Thick 3D Neon Tubing surrounding ALL corners (front face + 3D side extrusion) in Pokhara
  if (isPokhara) {
    const altIdx = (colorIdx + 2) % neonColors.length;
    const altNeon = neonColors[altIdx];
    const altGlowKey = glowKeys[altIdx];
    stampAdditiveGlow(ctx, altGlowKey, x + w * 0.5, base - h + 4, w * 0.62, 18, 0.22);
    stampAdditiveGlow(ctx, altGlowKey, x + w + depth * 0.5, base - h * 0.5, 22, h * 0.58, 0.2);

    ctx.strokeStyle = altNeon;
    ctx.lineWidth = 4.2;

    // Front building perimeter (all 4 corners)
    ctx.strokeRect(x + 2, base - h + 2, w - 4, h - 4);
    // 3D right-side extrusion corners
    ctx.beginPath();
    ctx.moveTo(x + w - 2, base - h + 2);
    ctx.lineTo(x + w + depth - 1, base - h + 11);
    ctx.lineTo(x + w + depth - 1, base - 2);
    ctx.lineTo(x + w - 2, base - 2);
    ctx.stroke();

    // Bright white inner neon core for true glowing 3D tube look
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 2, base - h + 2, w - 4, h - 4);
    ctx.beginPath();
    ctx.moveTo(x + w - 2, base - h + 2);
    ctx.lineTo(x + w + depth - 1, base - h + 11);
    ctx.lineTo(x + w + depth - 1, base - 2);
    ctx.stroke();

    // Glowing neon "OPEN" window sign
    stampAdditiveGlow(ctx, glowKey, x + 150, base - 70, 26, 14, 0.28 * neonPower);
    ctx.strokeStyle = neonCol;
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(x + 132, base - 78, 36, 15);
    ctx.strokeRect(x + 132, base - 78, 36, 15);
    ctx.font = 'bold 8px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText('OPEN', x + 150, base - 68);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Decorative twinkling Christmas / festoon string lights on shop eaves
  if (isPokhara || label.includes('MOMO') || label.includes('THAKALI') || /[\u0900-\u097F]/.test(label)) {
    drawStringLights(ctx, x + 6, base - h + 8, w - 12, time, x);
  }
}

function drawBackgroundNpc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'sit' | 'dance' | 'panic' | 'work' | 'newar_man' | 'newar_woman',
  shirt: string,
  time: number,
  seed = 0
): void {
  ctx.save();
  let ox = x;
  let oy = y;
  let armAngle = 0;

  if (kind === 'sit') {
    // Bench + seated local sipping tea
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - 18, y - 16, 36, 6);
    ctx.fillRect(x - 14, y - 10, 4, 10);
    ctx.fillRect(x + 10, y - 10, 4, 10);
    oy = y - 8;
    armAngle = Math.sin(time * 3 + seed * 0.02) * 0.25;
  } else if (kind === 'dance') {
    oy = y - Math.abs(Math.sin(time * 6 + seed * 0.1)) * 7;
    armAngle = Math.sin(time * 7 + seed * 0.1) * 0.9;
  } else if (kind === 'panic') {
    ox = x + Math.sin(time * 4.5 + seed * 0.07) * 10;
    oy = y - Math.abs(Math.sin(time * 9 + seed * 0.05)) * 4;
    armAngle = -1.2 + Math.sin(time * 12 + seed * 0.03) * 0.45;
  } else if (kind === 'newar_man' || kind === 'newar_woman') {
    oy = y - Math.abs(Math.sin(time * 3.2 + seed * 0.08)) * 1.5;
    armAngle = 0.25 + Math.sin(time * 2.8 + seed * 0.05) * 0.35;
  } else {
    // Daily work: sweeping/lifting rhythm
    armAngle = 0.4 + Math.sin(time * 4.5 + seed * 0.06) * 0.4;
  }

  if (kind === 'newar_woman') {
    // Traditional Haku Patasi (black sari with crimson red border) + red cholo blouse
    ctx.fillStyle = '#09090b';
    ctx.fillRect(ox - 10, oy - 26, 20, 24);
    // Bold crimson red Haku Patasi lower border & vertical pleats
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(ox - 10, oy - 7, 20, 5);
    ctx.fillRect(ox - 1, oy - 25, 3, 22);
    // Red cholo blouse + gold tilhari necklace
    ctx.fillStyle = shirt;
    ctx.fillRect(ox - 9, oy - 43, 18, 18);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(ox, oy - 39, 4.5, 0.2, Math.PI - 0.2);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (kind === 'newar_man') {
    // Traditional Newari Daura-Suruwal / Tapalan + dark waistcoat + red patuka sash
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(ox - 6.5, oy - 22, 5.5, 20);
    ctx.fillRect(ox + 1, oy - 22, 5.5, 20);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(ox - 7.5, oy - 4, 7, 4);
    ctx.fillRect(ox + 0.5, oy - 4, 7, 4);
    // Cream tunic + dark vest
    ctx.fillStyle = shirt;
    ctx.fillRect(ox - 9, oy - 43, 18, 22);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox - 8, oy - 42, 16, 15);
    // Red & gold Patuka waist sash
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(ox - 9, oy - 27, 18, 5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox - 9, oy - 25, 18, 1.5);
  } else {
    // Legs & shoes
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(ox - 6.5, oy - 22, 5.5, 20);
    ctx.fillRect(ox + 1, oy - 22, 5.5, 20);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(ox - 7.5, oy - 4, 7, 4);
    ctx.fillRect(ox + 0.5, oy - 4, 7, 4);

    // Torso + collar
    ctx.fillStyle = shirt;
    ctx.fillRect(ox - 9, oy - 43, 18, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(ox - 4, oy - 43, 8, 4);
  }

  // Arms + hands
  ctx.strokeStyle = kind === 'newar_man' ? '#f8fafc' : shirt;
  ctx.lineWidth = 4.5;
  const lhX = ox - 16;
  const lhY = oy - 38 + Math.sin(armAngle) * 14;
  const rhX = ox + 16;
  const rhY = oy - 38 - Math.cos(armAngle) * 14;
  ctx.beginPath();
  ctx.moveTo(ox - 8, oy - 38);
  ctx.lineTo(lhX, lhY);
  ctx.moveTo(ox + 8, oy - 38);
  ctx.lineTo(rhX, rhY);
  ctx.stroke();
  ctx.fillStyle = '#d6a374';
  ctx.beginPath();
  ctx.arc(lhX, lhY, 2.5, 0, Math.PI * 2);
  ctx.arc(rhX, rhY, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Detailed Head with Hair, Blinking Eyes, Eyebrows & Animated Mouth
  const headY = oy - 52;
  ctx.fillStyle = '#d6a374';
  ctx.beginPath();
  ctx.arc(ox, headY, 8.5, 0, Math.PI * 2);
  ctx.fill();

  // Hair / Dhaka Topi / Traditional Woman's Braided Hair & Bindi
  if (kind === 'sit' || kind === 'work' || kind === 'newar_man') {
    // Patterned Nepali Dhaka Topi
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(ox - 8, headY - 11, 16, 7);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(ox - 8, headY - 8, 16, 2);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(ox - 4, headY - 10, 3, 2);
    ctx.fillRect(ox + 2, headY - 10, 3, 2);
  } else if (kind === 'newar_woman') {
    // Dark hair bun + red flower + tika/bindi
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(ox, headY - 2.5, 8.8, Math.PI, 0, false);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ox + 7, headY - 7, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(ox + 7, headY - 8, 2, 0, Math.PI * 2);
    ctx.arc(ox, headY - 4.8, 1.4, 0, Math.PI * 2); // Red tika
    ctx.fill();
  } else {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(ox, headY - 2, 8.5, Math.PI, 0, false);
    ctx.fill();
  }

  // Eyes (periodic blink + subtle glance using stable world seed)
  const blinkPhase = (time * 0.7 + seed * 0.03) % 3.4;
  const isBlinking = blinkPhase > 3.25;
  const glance = Math.sin(time * 2.1 + seed * 0.05) * 0.9;

  if (isBlinking) {
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ox - 5, headY - 1);
    ctx.lineTo(ox - 1.5, headY - 1);
    ctx.moveTo(ox + 1.5, headY - 1);
    ctx.lineTo(ox + 5, headY - 1);
    ctx.stroke();
  } else {
    // Eye whites
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ox - 3.2, headY - 1.2, 2.2, kind === 'panic' ? 2.4 : 1.7, 0, 0, Math.PI * 2);
    ctx.ellipse(ox + 3.2, headY - 1.2, 2.2, kind === 'panic' ? 2.4 : 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Pupils
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ox - 3.2 + glance, headY - 1.2, 1.1, 0, Math.PI * 2);
    ctx.arc(ox + 3.2 + glance, headY - 1.2, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 1.2;
  const browLift = kind === 'panic' ? -2.2 : kind === 'dance' ? -0.8 : 0;
  ctx.beginPath();
  ctx.moveTo(ox - 5.2, headY - 3.8 + browLift);
  ctx.lineTo(ox - 1.4, headY - 4.2 + browLift);
  ctx.moveTo(ox + 1.4, headY - 4.2 + browLift);
  ctx.lineTo(ox + 5.2, headY - 3.8 + browLift);
  ctx.stroke();

  // Animated Mouth
  ctx.fillStyle = '#7f1d1d';
  if (kind === 'panic') {
    const openR = 1.8 + Math.abs(Math.sin(time * 12)) * 1.1;
    ctx.beginPath();
    ctx.ellipse(ox, headY + 4, 2.2, openR, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'dance' || Math.sin(time * 4 + x) > 0.35) {
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(ox, headY + 2.6, 2.6, 0.15, Math.PI - 0.15);
    ctx.stroke();
  } else {
    ctx.fillRect(ox - 2.2, headY + 3.8, 4.4, 1.4);
  }
  ctx.restore();
}

function drawStreetFoodVendor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  label: string,
  seed = 0
): void {
  ctx.save();

  // Vendor standing behind the cart, stirring/tossing food
  const stir = Math.sin(time * 6.5 + seed * 0.02);
  const vx = x - 10;
  const vy = y - 6;

  // Vendor torso & apron + Dhaka Topi
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(vx - 8, vy - 44, 16, 22);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(vx - 6, vy - 40, 12, 18); // White cooking apron
  ctx.fillStyle = '#d6a374';
  ctx.beginPath();
  ctx.arc(vx, vy - 52, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(vx - 7, vy - 62, 14, 6);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(vx - 7, vy - 59, 14, 1.8);

  // Stirring arm + spatula/ladle
  const handX = vx + 14 + stir * 5;
  const handY = vy - 33 + Math.cos(time * 6.5) * 3;
  ctx.strokeStyle = '#d6a374';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(vx + 6, vy - 38);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(handX + 8, handY + 7);
  ctx.stroke();

  // 3D Wooden Street Food Cart
  // Side bevel (3D depth)
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.moveTo(x + 36, y - 34);
  ctx.lineTo(x + 48, y - 40);
  ctx.lineTo(x + 48, y - 12);
  ctx.lineTo(x + 36, y - 6);
  ctx.closePath();
  ctx.fill();

  // Front cart body
  ctx.fillStyle = '#78350f';
  ctx.fillRect(x - 36, y - 34, 72, 28);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(x - 32, y - 30, 64, 18);

  // Cart banner text
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 18);

  // Canopy poles & striped awning
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(x - 34, y - 78, 3, 44);
  ctx.fillRect(x + 31, y - 78, 3, 44);
  const stripes = 6;
  const sw = 78 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#facc15';
    ctx.fillRect(x - 39 + i * sw, y - 84, sw, 10);
  }

  // Cart wheels
  [-24, 24].forEach((wx) => {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(x + wx, y - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(x + wx, y - 6, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Glowing stove + sizzling tawa & bamboo momo steamer
  ctx.fillStyle = `rgba(249, 115, 22, ${0.45 + Math.sin(time * 10) * 0.15})`;
  ctx.fillRect(x - 6, y - 37, 26, 4);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x - 10, y - 39, 20, 3); // Tawa pan
  ctx.fillStyle = '#d97706';
  ctx.fillRect(x + 14, y - 47, 16, 13); // Bamboo steamer
  ctx.fillStyle = '#92400e';
  ctx.fillRect(x + 13, y - 49, 18, 3);

  // Animated rising cooking steam puffs
  for (let s = 0; s < 4; s++) {
    const phase = (time * 0.9 + s * 0.25) % 1;
    const sx = x + 6 + Math.sin(time * 3 + s * 2) * 6 + s * 3;
    const sy = y - 48 - phase * 26;
    ctx.fillStyle = `rgba(255, 255, 255, ${(1 - phase) * 0.45})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 3 + phase * 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Waiting customer beside the cart
  const cx = x + 52;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(cx - 5, y - 20, 4.5, 18);
  ctx.fillRect(cx + 0.5, y - 20, 4.5, 18);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(cx - 7, y - 39, 14, 20);
  ctx.fillStyle = '#d6a374';
  ctx.beginPath();
  ctx.arc(cx, y - 47, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(cx, y - 49, 7, Math.PI, 0);
  ctx.fill();

  ctx.restore();
}

function drawKidsFlyingKites(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number
): void {
  ctx.save();

  // Kid 1 (holding wooden lattai spool & tugging string)
  const tug = Math.sin(time * 4.5 + x * 0.03);
  const k1x = x - 16;
  const k1y = y - Math.abs(Math.sin(time * 3.5)) * 2;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(k1x - 4.5, k1y - 16, 4, 15);
  ctx.fillRect(k1x + 0.5, k1y - 16, 4, 15);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(k1x - 6, k1y - 31, 12, 16);
  ctx.fillStyle = '#d6a374';
  ctx.beginPath();
  ctx.arc(k1x, k1y - 38, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(k1x, k1y - 40, 6.2, Math.PI, 0);
  ctx.fill();

  const hand1X = k1x + 9;
  const hand1Y = k1y - 34 + tug * 4;
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(k1x + 5, k1y - 28);
  ctx.lineTo(hand1X, hand1Y);
  ctx.stroke();

  // Kid 2 (cheering & holding second kite string)
  const k2x = x + 18;
  const k2y = y - Math.abs(Math.cos(time * 4.2)) * 3;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(k2x - 4.5, k2y - 15, 4, 14);
  ctx.fillRect(k2x + 0.5, k2y - 15, 4, 14);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(k2x - 6, k2y - 29, 12, 15);
  ctx.fillStyle = '#d6a374';
  ctx.beginPath();
  ctx.arc(k2x, k2y - 36, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(k2x, k2y - 38, 6, Math.PI, 0);
  ctx.fill();

  const hand2X = k2x - 8;
  const hand2Y = k2y - 33 - tug * 3;
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(k2x - 5, k2y - 26);
  ctx.lineTo(hand2X, hand2Y);
  ctx.stroke();

  // Two colorful Nepali changa kites high in the sky
  const kites = [
    {
      hx: hand1X,
      hy: hand1Y,
      kx: x + 28 + Math.sin(time * 2.1) * 14,
      ky: y - 165 + Math.cos(time * 2.6) * 10,
      c1: '#ef4444',
      c2: '#facc15',
    },
    {
      hx: hand2X,
      hy: hand2Y,
      kx: x - 32 + Math.cos(time * 1.9) * 12,
      ky: y - 142 + Math.sin(time * 2.4) * 9,
      c1: '#38bdf8',
      c2: '#f97316',
    },
  ];

  kites.forEach((kt, idx) => {
    // Taut kite string
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(kt.hx, kt.hy);
    ctx.quadraticCurveTo((kt.hx + kt.kx) * 0.5 - 8, (kt.hy + kt.ky) * 0.5 + 14, kt.kx, kt.ky);
    ctx.stroke();

    // Diamond Changa Kite
    ctx.save();
    ctx.translate(kt.kx, kt.ky);
    ctx.rotate(Math.sin(time * 2.5 + idx) * 0.22);
    ctx.fillStyle = kt.c1;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = kt.c2;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(11, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    // Fluttering kite tail
    ctx.strokeStyle = kt.c2;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.quadraticCurveTo(Math.sin(time * 8 + idx) * 7, 21, Math.cos(time * 7 + idx) * 6, 30);
    ctx.stroke();
    ctx.restore();
  });

  ctx.restore();
}

function drawLadiesGroupDance(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number
): void {
  ctx.save();

  const dancers = [
    { dx: -30, sari: '#dc2626', border: '#facc15', phase: 0 },
    { dx: 0, sari: '#0d9488', border: '#fde047', phase: 0.45 },
    { dx: 30, sari: '#db2777', border: '#facc15', phase: 0.9 },
  ];

  dancers.forEach((d, idx) => {
    const bounce = Math.abs(Math.sin(time * 4.8 + d.phase)) * 5;
    const sway = Math.sin(time * 2.4 + d.phase) * 3.5;
    const ox = x + d.dx + sway;
    const oy = y - bounce;

    // Swirling Sari skirt + gold hem
    ctx.fillStyle = d.sari;
    ctx.beginPath();
    ctx.moveTo(ox - 8, oy - 26);
    ctx.lineTo(ox + 8, oy - 26);
    ctx.lineTo(ox + 12 + Math.sin(time * 5 + d.phase) * 2, oy - 2);
    ctx.lineTo(ox - 12 + Math.sin(time * 5 + d.phase) * 2, oy - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = d.border;
    ctx.fillRect(ox - 11, oy - 6, 22, 3.5);

    // Cholo blouse
    ctx.fillStyle = d.sari;
    ctx.fillRect(ox - 8, oy - 42, 16, 17);

    // Graceful folk-dance arms
    const armWave = Math.sin(time * 4.8 + d.phase);
    ctx.strokeStyle = '#d6a374';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(ox - 7, oy - 38);
    ctx.lineTo(ox - 15, oy - 44 + armWave * 8);
    ctx.moveTo(ox + 7, oy - 38);
    ctx.lineTo(ox + 15, oy - 44 - armWave * 8);
    ctx.stroke();

    // Head, hair bun, red flower & tika
    const headY = oy - 50;
    ctx.fillStyle = '#d6a374';
    ctx.beginPath();
    ctx.arc(ox, headY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(ox, headY - 2, 7.8, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ox + 6, headY - 6, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(ox + 6, headY - 6.5, 1.7, 0, Math.PI * 2);
    ctx.arc(ox, headY - 4, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Floating music note above center dancer
    if (idx === 1) {
      const noteY = oy - 66 - ((time * 18) % 18);
      ctx.fillStyle = `rgba(250, 204, 21, ${1 - ((time * 18) % 18) / 18})`;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♫', ox + Math.sin(time * 3) * 6, noteY);
    }
  });

  ctx.restore();
}

function drawLantern(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.fillStyle = '#2b2429';
  ctx.fillRect(x - 3, y + 18, 6, 158);
  const pulse = 0.78 + Math.sin(time * 5 + x * 0.01) * 0.15;
  const glow = ctx.createRadialGradient(x, y + 10, 4, x, y + 10, 46);
  glow.addColorStop(0, `rgba(255, 220, 120, ${pulse})`);
  glow.addColorStop(1, 'rgba(255, 160, 50, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 46, y - 36, 92, 92);

  ctx.fillStyle = '#ffe999';
  ctx.fillRect(x - 9, y, 18, 20);
  ctx.fillStyle = '#5c1f1c';
  ctx.fillRect(x - 13, y - 5, 26, 6);
}

function drawNarayanhitiPalace(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  time: number,
  bossActive = false,
  palaceImg?: HTMLImageElement
): void {
  if (palaceImg && palaceImg.complete && palaceImg.naturalWidth > 0) {
    const dw = 780;
    const dh = Math.round((palaceImg.height / palaceImg.width) * dw);
    const px = x + 130;
    const py = base - dh + 4;

    // Subtle ground contact shadow & warm Kathmandu dusk atmospheric blend
    ctx.save();
    ctx.fillStyle = 'rgba(20, 12, 16, 0.35)';
    ctx.fillRect(px - 12, base - 10, dw + 24, 14);
    ctx.drawImage(getPalaceTinted(palaceImg), px, py, dw, dh); // dusk tint baked once (no per-frame ctx.filter)
    ctx.restore();

    // Warm sunset rim glow along palace base to blend with sidewalk
    const blendGrad = ctx.createLinearGradient(0, base - 45, 0, base + 4);
    blendGrad.addColorStop(0, 'rgba(65, 32, 36, 0)');
    blendGrad.addColorStop(1, 'rgba(42, 24, 29, 0.42)');
    ctx.fillStyle = blendGrad;
    ctx.fillRect(px, base - 45, dw, 49);

    // Palace Security Guard NPCs stationed at the wings during boss fight
    if (bossActive) {
      const guards = [
        { gx: x + 175, dir: 1, phase: 0.2 },
        { gx: x + 285, dir: 1, phase: 1.4 },
        { gx: x + 760, dir: -1, phase: 1.9 },
        { gx: x + 870, dir: -1, phase: 3.1 },
      ];
      for (const g of guards) {
        drawPalaceSecurityGuard(ctx, g.gx, base + 2, g.dir, time, g.phase);
      }
    }
    return;
  }

  ctx.fillStyle = '#e7dfd4';
  ctx.fillRect(x + 80, base - 240, 880, 240);

  ctx.fillStyle = '#dfd4c4';
  ctx.fillRect(x + 410, base - 340, 220, 120);
  ctx.fillStyle = '#8b2622';
  ctx.beginPath();
  ctx.moveTo(x + 380, base - 335);
  ctx.lineTo(x + 520, base - 395);
  ctx.lineTo(x + 660, base - 335);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x + 516, base - 425, 8, 32);

  ctx.fillStyle = '#8f2924';
  ctx.fillRect(x + 80, base - 240, 880, 26);
  for (let i = 0; i < 10; i++) {
    const wx = x + 115 + i * 84;
    ctx.fillStyle = '#2d1c24';
    ctx.fillRect(wx, base - 185, 42, 72);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(wx + 4, base - 181, 34, 64);
    ctx.fillStyle = '#472830';
    ctx.fillRect(wx + 6, base - 179, 30, 60);
  }

  const gateX = x + 360;
  ctx.fillStyle = '#d6c8b6';
  ctx.fillRect(gateX, base - 190, 48, 190);
  ctx.fillRect(gateX + 272, base - 190, 48, 190);

  ctx.fillStyle = '#a89a8a';
  ctx.fillRect(gateX + 8, base - 216, 32, 26);
  ctx.fillRect(gateX + 280, base - 216, 32, 26);

  ctx.strokeStyle = '#1f1b20';
  ctx.lineWidth = 4;
  for (let gx = gateX + 56; gx < gateX + 268; gx += 18) {
    ctx.beginPath();
    ctx.moveTo(gx, base - 165);
    ctx.lineTo(gx, base);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 3;
  ctx.strokeRect(gateX + 52, base - 155, 216, 130);

  drawNepalFlag(ctx, gateX + 24, base - 262, time, 0, 48);
  drawNepalFlag(ctx, gateX + 296, base - 262, time, 0, 48);
  drawNepalFlag(ctx, x + 520, base - 468, time, 0, 46);

  // Palace Security Guard NPCs stationed at the palace & gates during boss fight
  if (bossActive) {
    const guards = [
      { gx: x + 195, dir: 1, phase: 0.2 },
      { gx: x + 315, dir: 1, phase: 1.4 },
      { gx: gateX + 24, dir: -1, phase: 2.3 },
      { gx: gateX + 296, dir: 1, phase: 0.8 },
      { gx: x + 785, dir: -1, phase: 1.9 },
      { gx: x + 905, dir: -1, phase: 3.1 },
    ];
    for (const g of guards) {
      drawPalaceSecurityGuard(ctx, g.gx, base + 2, g.dir, time, g.phase);
    }
  }
}

function drawPalaceSecurityGuard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number,
  time: number,
  phase: number
): void {
  const breathe = Math.sin(time * 3.2 + phase) * 1.1;
  const headLook = Math.sin(time * 1.8 + phase) * 1.8;

  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(x, y, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Polished black boots & olive/navy tactical trousers
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 7, y - 5, 6, 5);
  ctx.fillRect(x + 1, y - 5, 6, 5);
  ctx.fillStyle = '#1e3a2f';
  ctx.fillRect(x - 7, y - 28, 6, 23);
  ctx.fillRect(x + 1, y - 28, 6, 23);

  // Uniform tunic (dark olive-green Palace Guard)
  ctx.fillStyle = '#2d4a3e';
  ctx.fillRect(x - 9, y - 53 + breathe * 0.5, 18, 26);
  // Gold ceremonial shoulder tabs & belt
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x - 9, y - 53 + breathe * 0.5, 4, 3);
  ctx.fillRect(x + 5, y - 53 + breathe * 0.5, 4, 3);
  ctx.fillStyle = '#111827';
  ctx.fillRect(x - 9, y - 33 + breathe * 0.5, 18, 4);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x - 2, y - 33 + breathe * 0.5, 4, 4);

  // Radio LED glint on chest
  if (Math.floor(time * 4 + phase) % 2 === 0) {
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x + 4, y - 47 + breathe * 0.5, 2.5, 2.5);
  }

  // Head & peaked guard cap
  ctx.fillStyle = '#d49a73';
  ctx.beginPath();
  ctx.arc(x + headLook * 0.4, y - 61 + breathe * 0.7, 6.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#14261f';
  ctx.fillRect(x - 7 + headLook * 0.4, y - 70 + breathe * 0.7, 14, 6);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(x - 7 + dir * 2 + headLook * 0.4, y - 65 + breathe * 0.7, 13, 2.5);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x - 1 + headLook * 0.4, y - 69 + breathe * 0.7, 2.5, 2.5);

  // Guard rifle / baton held at ready
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + dir * 6, y - 42 + breathe * 0.5);
  ctx.lineTo(x + dir * 10, y - 62 + breathe * 0.5);
  ctx.stroke();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x + dir * 5, y - 34 + breathe * 0.5);
  ctx.lineTo(x + dir * 7, y - 44 + breathe * 0.5);
  ctx.stroke();

  ctx.restore();
}

function drawNepalFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  weatherLevel: 0 | 1 | 2 = 0,
  poleHeight = 48,
  groundBase?: number
): void {
  const staticMode = getGraphicsSettings().weatherAndShaders === 'LOW';
  const actualPoleH = groundBase !== undefined ? Math.max(46, groundBase - y) : poleHeight;

  if (groundBase !== undefined) {
    // Grounded shadow + stone/concrete base block
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x + 2, groundBase + 2, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 8, groundBase - 8, 16, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x - 10, groundBase - 11, 20, 3);
  }

  // Brushed metal/gold flagpole + top finial cap
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(x - 2, y, 4, actualPoleH);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(x + 1, y, 1, actualPoleH);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(x, y - 1, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const speed = weatherLevel === 2 ? 13.0 : weatherLevel === 1 ? 6.8 : 3.2;
  const amp = staticMode ? 0 : weatherLevel === 2 ? 9.0 : weatherLevel === 1 ? 5.5 : 2.8;
  const flutter = staticMode || weatherLevel !== 2 ? 0 : Math.sin(time * 22) * 2.2;
  const w1 = staticMode ? 0 : Math.sin(time * speed) * (amp * 0.65) + flutter * 0.5;
  const w2 = staticMode ? 0 : Math.sin(time * speed - 1.2) * amp + flutter;
  const w3 = staticMode ? 0 : Math.sin(time * speed - 2.3) * (amp * 0.85) - flutter * 0.6;
  const yTip1 = y + 15 + (staticMode ? 0 : Math.cos(time * speed) * (amp * 0.35));
  const yTip2 = y + 30 + (staticMode ? 0 : Math.cos(time * speed - 1.5) * (amp * 0.4));

  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(x + 2, y);
  ctx.quadraticCurveTo(x + 17, y + 7 + w1 * 0.35, x + 32 + w2, yTip1);
  ctx.lineTo(x + 15 + w1 * 0.4, y + 15 + w1 * 0.2);
  ctx.quadraticCurveTo(x + 24, y + 22 + w3 * 0.35, x + 34 + w3, yTip2);
  ctx.lineTo(x + 2, y + 30);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(x + 4, y + 3);
  ctx.quadraticCurveTo(x + 16, y + 8 + w1 * 0.3, x + 27 + w2, yTip1 - 1);
  ctx.lineTo(x + 12 + w1 * 0.35, y + 14 + w1 * 0.2);
  ctx.quadraticCurveTo(x + 21, y + 21 + w3 * 0.3, x + 29 + w3, yTip2 - 3);
  ctx.lineTo(x + 4, y + 27);
  ctx.closePath();
  ctx.fill();

  // White Crescent Moon (upper triangle) & 12-ray Sun (lower triangle)
  ctx.fillStyle = '#ffffff';
  const moonX = x + 10 + w1 * 0.25;
  const moonY = y + 11 + w1 * 0.12;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 2.7, 0, Math.PI, false);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(moonX, moonY + 0.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  const sunX = x + 11 + w2 * 0.28;
  const sunY = y + 22 + w3 * 0.14;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const ang = (Math.PI / 8) * i;
    const r = i % 2 === 0 ? 3.5 : 1.9;
    const sx = sunX + Math.cos(ang) * r;
    const sy = sunY + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Stage 2-1's night Pokhara backdrop without the street: sky, sky traffic (planes, helicopters, hot-air balloons,
 * paragliders), the moonlit 3D Machhapuchhre / Annapurna range, Phewa lake with its landmarks and boats.
 * Stage 2-2 draws this behind its run & gun playfield so both stages share one environment.
 */
export function renderPokharaBackdrop(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  mountains3dCanvas?: HTMLCanvasElement | null
): void {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, laneTop);
  skyGrad.addColorStop(0, '#0c1938');
  skyGrad.addColorStop(0.42, '#1e4068');
  skyGrad.addColorStop(0.76, '#e07a5f');
  skyGrad.addColorStop(1, '#fcd34d');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, laneTop);
  drawPokharaSky(ctx, cameraX, time, viewW, laneTop, 'back');
  if (mountains3dCanvas && mountains3dCanvas.width > 0 && mountains3dCanvas.height > 0) {
    ctx.drawImage(mountains3dCanvas, 0, 0, viewW, viewH);
  } else {
    drawPokharaHimalayas(ctx, cameraX * 0.08, viewW, laneTop);
  }
  drawPokharaSky(ctx, cameraX, time, viewW, laneTop, 'front');
  drawPhewaLakeAndLandmarks(ctx, cameraX, time, viewW, laneTop);
}

function renderPokharaStage(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  tankMuzzleFlash: number,
  tankFacing: 1 | -1,
  tankSmoke: number,
  colonelShout: boolean,
  weatherLevel: 0 | 1 | 2 = 2,
  mountains3dCanvas?: HTMLCanvasElement | null,
  streetRoad3D?: ((ctx: CanvasRenderingContext2D, cameraX: number) => boolean) | null,
  ciyaTower = false
): void {
  // 1. Pokhara Golden-Teal Himalayan Sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, laneTop);
  skyGrad.addColorStop(0, '#0c1938');
  skyGrad.addColorStop(0.42, '#1e4068');
  skyGrad.addColorStop(0.76, '#e07a5f');
  skyGrad.addColorStop(1, '#fcd34d');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, laneTop);

  // Pokhara Sun glow behind Machhapuchhre
  const sunX = Math.min(viewW - 160, 860) - cameraX * 0.025;
  const sunY = Math.max(135, laneTop - 210);
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, 175);
  sunGrad.addColorStop(0, 'rgba(255, 250, 210, 0.96)');
  sunGrad.addColorStop(0.38, 'rgba(253, 186, 116, 0.48)');
  sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 30, viewW, laneTop - 30);

  // Airplanes, Helicopters, Balloons & Paragliders behind mountains
  drawPokharaSky(ctx, cameraX, time, viewW, laneTop, 'back');

  // 2. Far Parallax: 3D Moonlit Machhapuchhre & Annapurna Peaks (or 2D fallback)
  if (mountains3dCanvas && mountains3dCanvas.width > 0 && mountains3dCanvas.height > 0) {
    ctx.drawImage(mountains3dCanvas, 0, 0, viewW, viewH);
  } else {
    drawPokharaHimalayas(ctx, cameraX * 0.08, viewW, laneTop);
  }

  // Foreground Planes, Helicopters, Balloons & Paragliders in front of mountains
  drawPokharaSky(ctx, cameraX, time, viewW, laneTop, 'front');

  // 3. Midground: Phewa Lake, World Peace Pagoda, Tal Barahi Temple & Boats
  drawPhewaLakeAndLandmarks(ctx, cameraX, time, viewW, laneTop);

  // 4. Lakeside Promenade, Pokhara Shops, Daily-Life NPCs & Boss Plaza
  drawPokharaLakeside(ctx, cameraX, time, viewW, laneTop, tankMuzzleFlash, tankFacing, tankSmoke, colonelShout, weatherLevel, ciyaTower);

  // 5. Playable 2.5D Lakeside Street Plane (neutral PBR asphalt; procedural fallback without WebGL)
  const asphalt2 = !!streetRoad3D?.(ctx, cameraX);
  if (!asphalt2) {
    const streetGrad = ctx.createLinearGradient(0, laneTop, 0, viewH);
    streetGrad.addColorStop(0, '#334155');
    streetGrad.addColorStop(0.14, '#3f4858');
    streetGrad.addColorStop(0.85, '#262d38');
    streetGrad.addColorStop(1, '#161b22');
    ctx.fillStyle = streetGrad;
    ctx.fillRect(0, laneTop, viewW, viewH - laneTop);
  }

  // Lakeside stone promenade curb
  if (!drawStoneKerb(ctx, cameraX, viewW, laneTop, 'night')) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, laneTop - 16, viewW, 18);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, laneTop - 18, viewW, 3);
  }

  if (asphalt2) return; // asphalt texture carries its own cracks & lane markings

  // Paving stones & yellow road markings
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.08)';
  ctx.lineWidth = 2;
  const gridOffset = ((cameraX % 120) + 120) % 120;
  for (let gx = -gridOffset; gx < viewW; gx += 120) {
    ctx.beginPath();
    ctx.moveTo(gx, laneTop);
    ctx.lineTo(gx - 70, viewH);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
  const dashOffset = ((cameraX % 150) + 150) % 150;
  const dashY = laneTop + (viewH - laneTop) * 0.48;
  for (let dx = -dashOffset; dx < viewW; dx += 150) {
    ctx.fillRect(dx, dashY, 72, 5);
  }

  // Shore water is rendered by RetroWaterShader (320x180 WebGL) in BeatEmUpEngine
}

function drawPokharaSky(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW: number,
  laneTop: number,
  layer: 'back' | 'front'
): void {
  if (layer === 'back') {
    // Soft drifting clouds
    ctx.fillStyle = 'rgba(255, 244, 224, 0.16)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 330 - cameraX * 0.04 + time * 14) % (viewW + 260) + (viewW + 260)) % (viewW + 260) - 130;
      const cy = 62 + (i % 3) * 34;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34, cy - 6, 44, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hot air balloons (4 designs, burner-driven buoyancy) + airline flybys on the distant sky layer: in front of
  // Machhapuchhre / Annapurna, behind the lakeside. Balloons own their airspace; everything else flies around them.
  const sky = beginSkyFrame('pkr', time, cameraX, viewW, laneTop);
  if (layer === 'front') {
    drawSkyBalloons(ctx, time);
    drawSkyPlanes(ctx, 'pkr', time);
  }

  // Private Nepali Helicopters (Fishtail Air & Altitude Air, anchored in wide world sky space)
  const pokharaHelis = [
    { speed: 60, offset: 480, yOff: 210, dir: -1 as const, name: 'FISHTAIL AIR', c1: '#eab308', c2: '#dc2626' },
    { speed: 48, offset: 2100, yOff: 265, dir: 1 as const, name: 'ALTITUDE AIR', c1: '#0284c7', c2: '#f97316' },
  ];
  for (let i = 0; i < pokharaHelis.length; i++) {
    const hl = pokharaHelis[i];
    const pHeliSpan = 5600;
    const worldX = (((hl.dir * time * hl.speed + hl.offset) % pHeliSpan) + pHeliSpan) % pHeliSpan;
    const cycle = Math.floor(Math.abs(time * hl.speed) / pHeliSpan);
    const isFront = ((cycle + i) & 1) === 0;
    const phx = worldX - cameraX * 0.65;
    if (phx < -220 || phx > viewW + 220) continue;
    const hs = isFront ? 0.72 : 0.56;
    const phy0 = Math.max(95, laneTop - hl.yOff + Math.sin(time * 2.1 + i) * 7);
    const phy = sky.place(`heli${i}`, phx - hl.dir * 10 * hs, phy0 - 4 * hs, 104 * hs, 44 * hs) + 4 * hs;
    if ((layer === 'front') !== isFront) continue;
    const ha = sky.alpha(`heli${i}`);
    if (ha <= 0.02) continue;
    ctx.save();
    ctx.globalAlpha *= ha;
    drawNepaliHelicopter(ctx, phx, phy, hs, hl.dir, hl.name, hl.c1, hl.c2, time);
    ctx.restore();
  }

  // Sarangkot Paragliders soaring across Pokhara sky (anchored in wide world sky space)
  const gliders = [
    { speed: 24, phase: 0.12, yOff: 235, dir: 1 as const, c1: '#ef4444', c2: '#facc15', inFront: true, scale: 1.05 },
    { speed: 19, phase: 0.42, yOff: 270, dir: -1 as const, c1: '#38bdf8', c2: '#f97316', inFront: false, scale: 0.82 },
    { speed: 28, phase: 0.71, yOff: 205, dir: 1 as const, c1: '#22c55e', c2: '#fde047', inFront: true, scale: 1.1 },
    { speed: 21, phase: 0.89, yOff: 255, dir: -1 as const, c1: '#a855f7', c2: '#f43f5e', inFront: false, scale: 0.88 },
  ];
  const gliderSpan = 5600;
  for (let i = 0; i < gliders.length; i++) {
    const gl = gliders[i];
    const worldX = (((gl.dir * time * gl.speed + gl.phase * gliderSpan) % gliderSpan) + gliderSpan) % gliderSpan;
    const gx = worldX - cameraX * 0.45;
    if (gx < -140 || gx > viewW + 140) continue;
    const gy0 = Math.max(76, laneTop - gl.yOff + Math.sin(time * 1.7 + i * 1.9) * 10);
    // canopy + pilot box ~48x34 * scale, centred slightly above the pilot
    const gy = sky.place(`glider${i}`, gx, gy0 - 7 * gl.scale, 50 * gl.scale, 36 * gl.scale) + 7 * gl.scale;
    if ((layer === 'front') !== gl.inFront) continue;
    const ga = sky.alpha(`glider${i}`);
    if (ga <= 0.02) continue;
    ctx.save();
    ctx.globalAlpha *= ga;
    drawPokharaParaglider(ctx, gx, gy, gl.scale, gl.dir, gl.c1, gl.c2, time + i);
    ctx.restore();
  }

}

function drawPokharaHimalayas(ctx: CanvasRenderingContext2D, scrollX: number, viewW: number, laneTop: number): void {
  const peaks = [
    { x: 0, w: 320, h: 185, fishtail: false },
    { x: 260, w: 360, h: 245, fishtail: true }, // Machhapuchhre Fishtail Peak
    { x: 560, w: 360, h: 210, fishtail: false },
    { x: 840, w: 410, h: 235, fishtail: false },
    { x: 1180, w: 340, h: 200, fishtail: false },
  ];
  const base = laneTop - 95;
  const span = 1480;
  for (let rep = -1; rep <= Math.ceil(viewW / span) + 1; rep++) {
    for (const pk of peaks) {
      const px = pk.x + rep * span - (scrollX % span);
      if (px + pk.w < -40 || px > viewW + 40) continue;
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(px, base);
      if (pk.fishtail) {
        ctx.lineTo(px + pk.w * 0.44, base - pk.h);
        ctx.lineTo(px + pk.w * 0.5, base - pk.h + 22);
        ctx.lineTo(px + pk.w * 0.58, base - pk.h + 6);
      } else {
        ctx.lineTo(px + pk.w * 0.5, base - pk.h);
      }
      ctx.lineTo(px + pk.w, base);
      ctx.closePath();
      ctx.fill();

      // Snow cap
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      if (pk.fishtail) {
        ctx.moveTo(px + pk.w * 0.44, base - pk.h);
        ctx.lineTo(px + pk.w * 0.5, base - pk.h + 22);
        ctx.lineTo(px + pk.w * 0.58, base - pk.h + 6);
        ctx.lineTo(px + pk.w * 0.68, base - pk.h * 0.58);
        ctx.lineTo(px + pk.w * 0.5, base - pk.h * 0.65);
        ctx.lineTo(px + pk.w * 0.32, base - pk.h * 0.58);
      } else {
        ctx.moveTo(px + pk.w * 0.5, base - pk.h);
        ctx.lineTo(px + pk.w * 0.66, base - pk.h * 0.58);
        ctx.lineTo(px + pk.w * 0.5, base - pk.h * 0.65);
        ctx.lineTo(px + pk.w * 0.34, base - pk.h * 0.58);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
}

export type DistantWaterRenderer = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  parallaxCamX: number,
  kind: 'lake' | 'river',
  time: number
) => boolean;

let distantWaterRenderer: DistantWaterRenderer | null = null;
/** Engine registers the WebGL distant-water renderer used for background lakes / rivers (Stages 2-4). */
let palaceTinted: { src: string; c: HTMLCanvasElement } | null = null;
onCanvasCacheReset(() => {
  landmarkTinted.clear();
  newariWindowCanvas = null;
  palaceTinted = null;
});
function getPalaceTinted(img: HTMLImageElement): CanvasImageSource {
  if (palaceTinted && palaceTinted.src === img.src) return palaceTinted.c;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d')!;
  g.filter = 'brightness(0.88) sepia(0.14) saturate(0.95)';
  g.drawImage(img, 0, 0);
  palaceTinted = { src: img.src, c };
  return c;
}

export function setDistantWaterRenderer(fn: DistantWaterRenderer | null): void {
  distantWaterRenderer = fn;
}
export function getDistantWaterRenderer(): DistantWaterRenderer | null {
  return distantWaterRenderer;
}

/**
 * Animated Phewa Lake boats from public/sprites/props/pokhara_boats.png (built by scratch/process_boats.py from
 * pokhara_boats_sheet.png: chroma-keyed, 3 rows x 4 frames, one locked crop per row so hulls never jitter).
 */
const BOAT_ROWS = [
  { y: 0, h: 123, waterline: 0.854, len: 1.0 }, // traditional wooden doonga
  { y: 123, h: 133, waterline: 0.895, len: 0.86 }, // red & blue rubber raft
  { y: 256, h: 218, waterline: 0.972, len: 0.72 }, // white swan pedal boat
] as const;
const BOAT_FRAME_W = 300;
let boatSheet: HTMLImageElement | null = null;
const boatScratch = typeof document !== 'undefined' ? document.createElement('canvas') : null;

/** Deterministic lively mix of boats in both directions; depth 0 = far shore, 1 = near promenade. */
const PHEWA_BOATS = [
  { type: 0, depth: 0.15, dir: 1, speed: 9, seed: 0.05 },
  { type: 2, depth: 0.3, dir: -1, speed: 6, seed: 0.33 },
  { type: 1, depth: 0.45, dir: 1, speed: 14, seed: 0.61 },
  { type: 0, depth: 0.62, dir: -1, speed: 11, seed: 0.18 },
  { type: 2, depth: 0.78, dir: 1, speed: 7, seed: 0.84 },
  { type: 1, depth: 0.9, dir: -1, speed: 16, seed: 0.47 },
  { type: 0, depth: 0.38, dir: -1, speed: 8, seed: 0.72 },
].sort((a, b) => a.depth - b.depth);

function drawPhewaBoats(ctx: CanvasRenderingContext2D, cameraX: number, time: number, viewW: number, lakeTop: number, lakeH: number): void {
  if (!boatSheet) {
    boatSheet = new Image();
    boatSheet.src = '/sprites/props/pokhara_boats.png';
  }
  const ready = boatSheet.complete && boatSheet.naturalWidth > 0 && boatScratch;
  const span = viewW + 900;
  // Far boats first so nearer ones overlap them
  for (const bt of PHEWA_BOATS) {
    const row = BOAT_ROWS[bt.type];
    // Perspective: far boats are smaller, sit higher, move slower and parallax less
    const scaleK = 0.55 + bt.depth * 0.45;
    const dw = Math.round(80 * row.len * scaleK);
    const dh = Math.round((dw * row.h) / BOAT_FRAME_W);
    const parallax = 0.26 + bt.depth * 0.14;
    const travel = bt.dir * bt.speed * scaleK * time;
    const bx = ((((bt.seed * span + travel - cameraX * parallax) % span) + span) % span) - 450;
    if (bx < -dw - 20 || bx > viewW + 20) continue;
    const waterY = lakeTop + 14 + bt.depth * (lakeH - 22);
    const phase = bt.seed * 17;
    const bob = Math.sin(time * 2.1 + phase) * 1.5;
    const tilt = Math.sin(time * 1.7 + phase + 0.8) * ((1.5 * Math.PI) / 180);

    if (!ready) {
      ctx.fillStyle = ['#b45309', '#ef4444', '#f8fafc'][bt.type];
      ctx.fillRect(bx, waterY - 6 + bob, dw, 6);
      continue;
    }

    // Compose the boat offscreen: frame, cool dusk tint, then waterline immersion (bottom ~11% of the hull sunk)
    const frame = Math.floor(time * 4.5 + phase) % 4;
    const oc = boatScratch!;
    const pad = 4;
    oc.width = dw + pad * 2;
    oc.height = dh + pad * 2;
    const o = oc.getContext('2d');
    if (!o) continue;
    o.imageSmoothingEnabled = true;
    o.save();
    if (bt.dir < 0) {
      o.translate(oc.width, 0);
      o.scale(-1, 1);
    }
    o.drawImage(boatSheet!, frame * BOAT_FRAME_W, row.y, BOAT_FRAME_W, row.h, pad, pad, dw, dh);
    o.restore();
    o.globalCompositeOperation = 'source-atop';
    o.fillStyle = 'rgba(52, 78, 128, 0.22)'; // atmospheric distance + Phewa dusk cool blue blend
    o.fillRect(0, 0, oc.width, oc.height);
    const hullBottom = pad + dh * row.waterline;
    const sinkY = hullBottom - dh * 0.11;
    o.fillStyle = 'rgba(18, 78, 105, 0.42)';
    o.fillRect(0, sinkY, oc.width, oc.height - sinkY);
    o.globalCompositeOperation = 'destination-out';
    const fade = o.createLinearGradient(0, sinkY, 0, hullBottom + 6);
    fade.addColorStop(0, 'rgba(0, 0, 0, 0.35)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 1)');
    o.fillStyle = fade;
    o.fillRect(0, sinkY, oc.width, oc.height - sinkY);
    o.globalCompositeOperation = 'source-over';

    ctx.save();
    // Pivot at the waterline centre so the pitch tilt rocks the hull on the surface
    const sinkOffset = sinkY - pad; // frame-space y that sits on the water surface
    ctx.translate(bx + dw / 2, waterY + bob);
    ctx.rotate(tilt);

    // Trailing V-wake ripples behind the stern
    const stern = -bt.dir * dw * 0.48;
    ctx.strokeStyle = 'rgba(226, 240, 250, 0.32)';
    ctx.lineWidth = 1;
    for (let w = 0; w < 3; w++) {
      const ph = (time * 0.9 + w / 3 + bt.seed) % 1;
      const back = stern - bt.dir * ph * dw * 0.55;
      const spread = 1.5 + ph * dh * 0.28;
      ctx.globalAlpha = (1 - ph) * 0.85;
      ctx.beginPath();
      ctx.moveTo(stern, 0);
      ctx.lineTo(back, -spread * 0.5);
      ctx.moveTo(stern, 1);
      ctx.lineTo(back, spread);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Soft contact ripple line under the hull
    ctx.fillStyle = 'rgba(226, 240, 250, 0.18)';
    ctx.fillRect(-dw * 0.42, 0.5, dw * 0.84, 1);

    ctx.drawImage(oc, -dw / 2 - pad, -sinkOffset - pad);
    ctx.restore();
  }
}

function drawPhewaLakeAndLandmarks(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW: number,
  laneTop: number
): void {
  const lakeTop = laneTop - 102;
  const lakeH = 86;

  // Green far-shore hills
  ctx.fillStyle = '#1e3a2f';
  ctx.fillRect(0, lakeTop - 22, viewW, 24);
  // HD far-shore landmarks (Sarangkot, Bindhyabasini, Shanti Stupa, Jangchub Choeling, Pumdikot Shiva);
  // bases dip below the waterline so the lake drawn next tucks them onto the far shore
  drawLandmarkSet(ctx, PKR_LANDMARKS, 'pokhara', cameraX, viewW, lakeTop + 6);

  // Phewa Lake water: animated distant 3D water with real scenery reflection (flat fallback without WebGL)
  if (!distantWaterRenderer?.(ctx, 0, lakeTop, viewW, lakeH, cameraX * 0.3, 'lake', time)) {
  const lakeGrad = ctx.createLinearGradient(0, lakeTop, 0, lakeTop + lakeH);
  lakeGrad.addColorStop(0, '#0284c7');
  lakeGrad.addColorStop(0.6, '#0369a1');
  lakeGrad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = lakeGrad;
  ctx.fillRect(0, lakeTop, viewW, lakeH);

  // Shimmering lake ripples
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.32)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    const rx = ((i * 190 - cameraX * 0.3 + time * 16) % (viewW + 120) + (viewW + 120)) % (viewW + 120) - 60;
    const ry = lakeTop + 14 + (i % 4) * 16;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + 36, ry);
    ctx.stroke();
  }
  }

  // Tal Barahi Temple: HD island temple sitting out on Phewa Lake (flat fallback until its sprite loads)
  if (getTintedLandmark(PKR_TAL_BARAHI.name, 'pokhara')) {
    drawLandmarkSet(ctx, [PKR_TAL_BARAHI], 'pokhara', cameraX, viewW, lakeTop + 46);
  }

  // Phewa boats: animated sprite boats (wooden doonga, rubber raft, swan pedal boat), flat fallback until loaded
  drawPhewaBoats(ctx, cameraX, time, viewW, lakeTop, lakeH);
}

function drawPokharaLakeside(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW: number,
  laneTop: number,
  tankMuzzleFlash: number,
  tankFacing: 1 | -1,
  tankSmoke: number,
  colonelShout: boolean,
  weatherLevel: 0 | 1 | 2 = 2,
  ciyaTower = false
): void {
  const base = laneTop - 16;

  // Lakeside railing along the promenade
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, base - 14, viewW, 3);
  const postOff = ((cameraX % 80) + 80) % 80;
  for (let px = -postOff; px < viewW; px += 80) {
    ctx.fillRect(px, base - 16, 4, 16);
  }

  // Pokhara Lakeside Shops & Landmarks (with blinking Devanagari & English neon signs)
  const shops: Array<{ x: number; kind: HouseKind; w: number; h: number; sign: string; wall: string; awning: string }> = [
    { x: 260, kind: 'lakeMomo', w: 230, h: 118, sign: 'म:म: हाउस', wall: '#7c2d12', awning: '#facc15' },
    { x: 980, kind: 'lakeBoats', w: 220, h: 110, sign: 'FEWA BOAT RENTALS', wall: '#075985', awning: '#38bdf8' },
    { x: 1780, kind: 'lakeTea', w: 240, h: 122, sign: 'चिया पसल', wall: '#14532d', awning: '#fb923c' },
    { x: 2640, kind: 'lakeHotel', w: 225, h: 114, sign: 'होटल नेपाल', wall: '#581c87', awning: '#fde047' },
    { x: 3520, kind: 'lakeGrocery', w: 240, h: 120, sign: 'किराना पसल', wall: '#7f1d1d', awning: '#22c55e' },
    { x: 4320, kind: 'lakeCafe', w: 230, h: 116, sign: 'LAKESIDE CAFE & MOMOS', wall: '#1e3a8a', awning: '#facc15' },
    { x: 5300, kind: 'lakeSweets', w: 235, h: 118, sign: 'मिठाई पसल', wall: '#3b0764', awning: '#ec4899' },
    { x: 6350, kind: 'lakeBakery', w: 230, h: 115, sign: 'POKHARA BAKERY', wall: '#14532d', awning: '#fde047' },
    { x: 7150, kind: 'lakeSouvenirs', w: 225, h: 116, sign: 'ANNAPURNA SOUVENIRS', wall: '#7c2d12', awning: '#38bdf8' },
  ];
  shops.forEach((s, i) => {
    if (ciyaTower && s.kind === 'lakeBoats') return; // the tower of stage 3-1 stands there
    const sx = s.x - cameraX;
    if (sx + s.w < -60 || sx > viewW + 60) return;
    if (drawNewariHouse(ctx, s.kind, sx + 108, base, viewW, 'night')) {
      drawHouseLights(ctx, s.kind, sx + 108, base, s.sign, time, s.x, viewW);
      return;
    }
    drawNepaliShop(ctx, sx, base, s.sign, s.wall, s.awning, time, true, wallTexForIndex(i));
  });

  // Ground-mounted Nepal National Flagpoles along Pokhara promenade (anchored with stone base)
  [180, 1280, 2480, 3920, 5120].forEach((fxWorld) => {
    const fx = fxWorld - cameraX;
    if (fx < -60 || fx > viewW + 60) return;
    drawNepalFlag(ctx, fx, base - 160, time, weatherLevel, 160, base + 2);
  });

  // Bat Cave (Chamero Gufa) rocky cliff & fluttering bats in Pokhara!
  [1460, 3160].forEach((cxWorld) => {
    const cx = cxWorld - cameraX;
    if (cx + 160 < 0 || cx - 60 > viewW) return;
    drawBatCave(ctx, cx, base, time);
  });

  // Daily-life NPCs along Pokhara Lakeside (including Dhaka Topi Newari men & traditional women)
  const npcs = [
    { x: 490, kind: 'newar_man' as const, shirt: '#f8fafc' },
    { x: 650, kind: 'newar_woman' as const, shirt: '#dc2626' },
    { x: 1220, kind: 'sit' as const, shirt: '#38bdf8' },
    { x: 2050, kind: 'newar_woman' as const, shirt: '#b91c1c' },
    { x: 2420, kind: 'newar_man' as const, shirt: '#f1f5f9' },
    { x: 2910, kind: 'work' as const, shirt: '#ec4899' },
    { x: 3800, kind: 'newar_woman' as const, shirt: '#991b1b' },
    { x: 4050, kind: 'newar_man' as const, shirt: '#e2e8f0' },
    { x: 4580, kind: 'dance' as const, shirt: '#f59e0b' },
  ];
  for (const n of npcs) {
    const nx = n.x - cameraX;
    if (nx < -60 || nx > viewW + 60) continue;
    drawBackgroundNpc(ctx, nx, base + 4, n.kind, n.shirt, time, n.x);
  }

  // Pokhara Lakeside street food vendors
  [
    { x: 780, label: 'SEKWA' },
    { x: 3360, label: 'CHATPATE' },
  ].forEach((v) => {
    const vx = v.x - cameraX;
    if (vx < -140 || vx > viewW + 140) return;
    drawStreetFoodVendor(ctx, vx, base + 4, time, v.label, v.x);
  });

  // Background Pokhara Party Street Lamps with multi-color god rays (placed clear of shop & cave signs)
  let pLampIdx = 0;
  for (let lxWorld = 220; lxWorld <= 7580; lxWorld += 360) {
    if (shops.some((s) => lxWorld >= s.x - 24 && lxWorld <= s.x + s.w + 24)) continue;
    if ([1460, 3160].some((cx) => lxWorld >= cx - 20 && lxWorld <= cx + 170)) continue;
    const lx = lxWorld - cameraX;
    if (lx < -120 || lx > viewW + 120) continue;
    drawPokharaPartyLamp(ctx, lx, base - 2, time, pLampIdx++, 1, 1);
    if (lxWorld % 720 === 220) {
      drawSidewalkProp(ctx, lx + 48, base + 2, 'bench');
    } else if (lxWorld % 1080 === 580) {
      drawSidewalkProp(ctx, lx + 46, base + 2, 'bollard');
    }
  }

  // Kids flying kites along Pokhara Lakeside
  [1660, 4160].forEach((kxWorld) => {
    const kx = kxWorld - cameraX;
    if (kx < -140 || kx > viewW + 140) return;
    drawKidsFlyingKites(ctx, kx, base + 4, time);
  });

  // Street musicians along Lakeside (guitar duo on cajons + saxophone)
  [2240, 4760].forEach((dxWorld) => {
    const dx = dxWorld - cameraX;
    if (dx < -140 || dx > viewW + 140) return;
    if (!drawStreetMusicians(ctx, dx, base + 4, time, 'night')) drawLadiesGroupDance(ctx, dx, base + 4, time); // baked 3D street musicians
  });

  // Stage 2 Boss Arena: Pokhara Peace Plaza + Background Tank!
  const plazaX = 7850 - cameraX;
  if (plazaX < viewW + 200 && plazaX + 1250 > -200) {
    // Ceremonial Lakeside Peace Gate
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(plazaX + 280, base - 165, 42, 165);
    ctx.fillRect(plazaX + 610, base - 165, 42, 165);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(plazaX + 272, base - 190, 388, 28);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 11px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('POKHARA PEACE PLAZA', plazaX + 466, base - 171);
    ctx.textAlign = 'left';

    drawNepalFlag(ctx, plazaX + 301, base - 236, time, weatherLevel);
    drawNepalFlag(ctx, plazaX + 631, base - 236, time, weatherLevel);

    // Background Military Tank stationed behind the arena! (shifted inward on narrow mobile screens so tank & colonel fit)
    // drawn whenever any part of it (hull + barrel + smoke) is inside the view: rolls in with the scenery, never pops
    const tankOffset = viewW < 760 ? 290 : 465;
    const tankSX = plazaX + tankOffset;
    if (tankSX > -320 && tankSX < viewW + 320) {
      drawPokharaBackgroundTank(ctx, plazaX + tankOffset, base + 4, time, tankMuzzleFlash, tankFacing, tankSmoke, colonelShout);
    }
  }
}

/** Live 3D replacement for the Pokhara background tank (set by the engine); returns null / ok=false to fall back. */
export type PokharaTank3DDrawer = (
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number
) => { ok: boolean; muzzleX: number; muzzleY: number; facing: 1 | -1 } | null;
let pokharaTank3D: PokharaTank3DDrawer | null = null;
export function setPokharaTank3DDrawer(fn: PokharaTank3DDrawer | null): void {
  pokharaTank3D = fn;
}

function drawPokharaBackgroundTank(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  time: number,
  muzzleFlash: number,
  tankFacing: 1 | -1 = -1,
  tankSmoke = 0,
  colonelShout = false
): void {
  const r3 = pokharaTank3D?.(ctx, tx, ty);
  if (r3?.ok) {
    ctx.save();
    // muzzle flash + drifting cannon smoke at the 3D barrel tip
    if (muzzleFlash > 0) {
      const r = 22 + muzzleFlash * 26;
      const grad = ctx.createRadialGradient(r3.muzzleX, r3.muzzleY, 2, r3.muzzleX, r3.muzzleY, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, '#facc15');
      grad.addColorStop(0.8, '#ef4444');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(r3.muzzleX, r3.muzzleY, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    if (tankSmoke > 0) {
      const sp = 1 - Math.min(1, tankSmoke / 1.6);
      for (let s = 0; s < 5; s++) {
        const sx = r3.muzzleX + (sp * (10 + s * 9) + Math.sin(time * 3 + s) * 3) * (s % 2 ? 1 : -1) * 0.6;
        const sy = r3.muzzleY - sp * (20 + s * 12) + Math.sin(time * 5 + s) * 3;
        const sr = (7 + s * 3) * (0.7 + sp * 1.1);
        ctx.fillStyle = `rgba(214, 220, 228, ${((1 - sp) * 0.5).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawNepalFlag(ctx, tx - r3.facing * 40, ty - 128, time);
    drawArmyColonel(ctx, tx - r3.facing * 132, ty + 2, r3.facing, time, colonelShout);
    ctx.restore();
    return;
  }
  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(tx, ty + 3, 98, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw Tank flipped toward tankFacing (enemy/fighting ground)
  ctx.save();
  ctx.translate(tx, ty);
  ctx.scale(tankFacing, 1);

  // 3D rear/top shaded track skirt & armored treads
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.moveTo(-78, -28);
  ctx.lineTo(-68, -36);
  ctx.lineTo(86, -36);
  ctx.lineTo(78, -28);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.fillRect(-78, -28, 156, 28);
  ctx.strokeStyle = '#374151';
  ctx.lineWidth = 2;
  ctx.strokeRect(-78, -28, 156, 28);
  for (let wx = -62; wx <= 62; wx += 25) {
    ctx.fillStyle = '#4b5563';
    ctx.beginPath();
    ctx.arc(wx, -14, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(wx, -14, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3D Tank Hull (shaded top deck + sloped front armor + side bevel)
  ctx.fillStyle = '#172554';
  ctx.beginPath();
  ctx.moveTo(-70, -48);
  ctx.lineTo(-56, -58);
  ctx.lineTo(66, -58);
  ctx.lineTo(76, -48);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath();
  ctx.moveTo(-70, -48);
  ctx.lineTo(70, -48);
  ctx.lineTo(78, -28);
  ctx.lineTo(-70, -28);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#2563eb';
  ctx.fillRect(-58, -54, 114, 7);

  // "NEPAL POLICE" lettering on hull (always readable, un-flipped)
  ctx.save();
  ctx.scale(tankFacing, 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9.5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NEPAL POLICE', 0, -33);
  ctx.restore();

  // 3D Turret + Barrel aimed toward the boss arena
  const recoil = muzzleFlash > 0 ? Math.sin(muzzleFlash * Math.PI * 6) * -8 : 0;
  // Turret top bevel
  ctx.fillStyle = '#1e40af';
  ctx.beginPath();
  ctx.moveTo(-34 + recoil * 0.4, -74);
  ctx.lineTo(-24 + recoil * 0.4, -82);
  ctx.lineTo(30 + recoil * 0.4, -82);
  ctx.lineTo(36 + recoil * 0.4, -74);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#172554';
  ctx.fillRect(-34 + recoil * 0.4, -74, 70, 20);
  // Cannon mantlet + barrel with 3D highlight
  ctx.fillStyle = '#334155';
  ctx.fillRect(32 + recoil, -72, 10, 15);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(40 + recoil, -69, 58, 9);
  ctx.fillStyle = '#475569';
  ctx.fillRect(40 + recoil, -69, 58, 2.5);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(94 + recoil, -71, 10, 13);

  // Flashing red/blue police beacon on turret
  const sirenCol = Math.floor(time * 8) % 2 === 0 ? '#ef4444' : '#38bdf8';
  ctx.fillStyle = sirenCol;
  ctx.beginPath();
  ctx.arc(16 + recoil * 0.4, -85, 5, 0, Math.PI * 2);
  ctx.fill();

  // Muzzle flash when firing every 10s
  if (muzzleFlash > 0) {
    const fx = 108 + recoil;
    const fy = -65;
    const r = 24 + muzzleFlash * 28;
    const grad = ctx.createRadialGradient(fx, fy, 2, fx, fy, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, '#facc15');
    grad.addColorStop(0.8, '#ef4444');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Post-shot cannon smoke effect drifting from barrel tip
  if (tankSmoke > 0) {
    const sp = 1 - Math.min(1, tankSmoke / 1.6);
    for (let s = 0; s < 4; s++) {
      const sx = 104 + sp * (24 + s * 14);
      const sy = -65 - sp * (18 + s * 10) + Math.sin(time * 5 + s) * 4;
      const sr = (7 + s * 3) * (0.7 + sp * 0.9);
      ctx.fillStyle = `rgba(226, 232, 240, ${((1 - sp) * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Commander hatch & Nepal flag on tank
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-14, -86, 22, 5);
  ctx.restore();

  drawNepalFlag(ctx, tx - tankFacing * 28, ty - 124, time);

  // Army Colonel standing next to the tank holding a flag & shouting "FIRE!!!"
  const colX = tx - tankFacing * 108;
  drawArmyColonel(ctx, colX, ty + 2, tankFacing, time, colonelShout);

  ctx.restore();
}

function drawArmyColonel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  facing: 1 | -1,
  time: number,
  shouting: boolean
): void {
  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 14, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Polished boots & army olive trousers
  ctx.fillStyle = '#09090b';
  ctx.fillRect(cx - 7, cy - 6, 6, 6);
  ctx.fillRect(cx + 1, cy - 6, 6, 6);
  ctx.fillStyle = '#365314';
  ctx.fillRect(cx - 7, cy - 30, 6, 24);
  ctx.fillRect(cx + 1, cy - 30, 6, 24);

  // Army Colonel tunic + gold medals & epaulettes
  ctx.fillStyle = '#4d7c0f';
  ctx.fillRect(cx - 10, cy - 58, 20, 28);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(cx - 10, cy - 58, 5, 3.5);
  ctx.fillRect(cx + 5, cy - 58, 5, 3.5);
  ctx.fillRect(cx - 7, cy - 49, 7, 3);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(cx - 10, cy - 35, 20, 4);

  // Arm holding signal flag (raises up high when shouting "FIRE!!!")
  const armRaise = shouting ? -24 : -6 + Math.sin(time * 3) * 2;
  const handX = cx + facing * 14;
  const handY = cy - 44 + armRaise;
  ctx.strokeStyle = '#4d7c0f';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(cx + facing * 8, cy - 52);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  // Flagpole + waving red command flag in hand
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(handX, handY + 4);
  ctx.lineTo(handX + facing * 4, handY - 34);
  ctx.stroke();
  const wave = Math.sin(time * (shouting ? 14 : 6)) * 4;
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(handX + facing * 4, handY - 34);
  ctx.lineTo(handX + facing * 26 + wave, handY - 26);
  ctx.lineTo(handX + facing * 4, handY - 18);
  ctx.closePath();
  ctx.fill();

  // Colonel head, peaked cap, mustache & shouting mouth
  ctx.fillStyle = '#d6a374';
  ctx.beginPath();
  ctx.arc(cx, cy - 66, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#365314';
  ctx.fillRect(cx - 8, cy - 76, 16, 7);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(cx - 2, cy - 75, 4, 3);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(cx - 8 + facing * 2, cy - 70, 14, 2.5);
  // Eyes & mustache
  ctx.fillRect(cx - 3 + facing * 2, cy - 67, 2, 2);
  ctx.fillRect(cx + 2 + facing * 2, cy - 67, 2, 2);
  ctx.fillRect(cx - 3 + facing * 1.5, cy - 63, 6, 2);
  if (shouting) {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.arc(cx + facing * 2, cy - 60, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Comic "FIRE!!!" shout bubble
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx - 42, cy - 114, 84, 28, 7);
    ctx.fill();
    ctx.stroke();
    ctx.font = 'bold 11px "Press Start 2P", monospace';
    ctx.fillStyle = '#dc2626';
    ctx.textAlign = 'center';
    ctx.fillText('FIRE!!!', cx, cy - 95);
    ctx.textAlign = 'left';
  }

  ctx.restore();
}

function drawBatCave(ctx: CanvasRenderingContext2D, x: number, base: number, time: number): void {
  ctx.save();
  // 3D faceted rocky limestone cliff (lit left face + shadowed right face)
  ctx.fillStyle = '#57534e';
  ctx.beginPath();
  ctx.moveTo(x - 10, base);
  ctx.lineTo(x + 14, base - 118);
  ctx.lineTo(x + 74, base - 144);
  ctx.lineTo(x + 75, base);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.moveTo(x + 74, base - 144);
  ctx.lineTo(x + 136, base - 112);
  ctx.lineTo(x + 164, base);
  ctx.lineTo(x + 75, base);
  ctx.closePath();
  ctx.fill();

  // Deep 3D recessed inner cave tunnel (outer arch -> mid shadow -> pitch-black core)
  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.arc(x + 75, base - 12, 46, Math.PI, 0, false);
  ctx.lineTo(x + 121, base);
  ctx.lineTo(x + 29, base);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(x + 75, base - 12, 36, Math.PI, 0, false);
  ctx.lineTo(x + 111, base);
  ctx.lineTo(x + 39, base);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#57534e';
  [x + 54, x + 74, x + 94].forEach((sx, i) => {
    ctx.beginPath();
    ctx.moveTo(sx - 5, base - 46 + i * 3);
    ctx.lineTo(sx, base - 24 + i * 2);
    ctx.lineTo(sx + 5, base - 46 + i * 3);
    ctx.closePath();
    ctx.fill();
  });

  ctx.fillStyle = '#78350f';
  ctx.fillRect(x + 30, base - 98, 90, 18);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 30, base - 98, 90, 18);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 8px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CHAMERO GUFA', x + 75, base - 86);
  ctx.textAlign = 'left';

  for (let i = 0; i < 4; i++) {
    const bx = x + 75 + Math.sin(time * 2.5 + i * 1.7) * 44;
    const by = base - 58 - i * 14 + Math.cos(time * 3.8 + i) * 10;
    const wing = Math.sin(time * 18 + i) * 5;
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - 7, by + wing);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + 7, by + wing);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws an authentic 3D-shaded Nepal Airlines commercial jet with crimson tail,
 * white moon/sun emblem, blue/red cheatlines, turbofan engines, and nav strobes.
 */
export function drawNepalAirlinesPlane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dir: 1 | -1,
  angle: number,
  withGear: boolean,
  time: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);
  ctx.rotate(angle);

  // Far-side wing (darker 3D depth)
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(-4, -4);
  ctx.lineTo(14, -4);
  ctx.lineTo(-10, -22);
  ctx.lineTo(-22, -22);
  ctx.closePath();
  ctx.fill();

  // Tail fin with 3D bevel + Nepal Airlines crimson & white Sun/Moon emblem
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.moveTo(-42, -2);
  ctx.lineTo(-62, -32);
  ctx.lineTo(-46, -32);
  ctx.lineTo(-28, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(-42, -2);
  ctx.lineTo(-58, -32);
  ctx.lineTo(-46, -32);
  ctx.lineTo(-30, -2);
  ctx.closePath();
  ctx.fill();

  // Horizontal rear stabilizer
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(-42, 0);
  ctx.lineTo(-56, 7);
  ctx.lineTo(-44, 7);
  ctx.lineTo(-34, 0);
  ctx.closePath();
  ctx.fill();

  // White Nepal Airlines Sun & Crescent Moon on tail fin
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-45, -18, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(-43.8, -19.2, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-45, -11, 3.4, 0, Math.PI * 2);
  ctx.fill();

  // 3D Cylindrical Fuselage (top specular highlight -> mid white -> underbelly shadow)
  const fuseGrad = ctx.createLinearGradient(0, -13, 0, 13);
  fuseGrad.addColorStop(0, '#ffffff');
  fuseGrad.addColorStop(0.55, '#f1f5f9');
  fuseGrad.addColorStop(0.85, '#cbd5e1');
  fuseGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = fuseGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 58, 12.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Nepal Airlines blue & crimson cheatlines
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(-46, -0.5, 84, 3.2);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-46, 2.7, 78, 1.8);

  // "NEPAL AIRLINES" fuselage lettering
  if (scale >= 0.45) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 5.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEPAL AIRLINES', -4 * dir, -2.5);
    ctx.restore();
  }

  // Cockpit wrap-around windshield with specular highlight
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(43, -3.5, 9.5, 4.8, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(43.5, -4, 7.5, 3.2, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Passenger cabin windows
  ctx.fillStyle = '#1e293b';
  for (let wx = -28; wx <= 28; wx += 6) {
    ctx.fillRect(wx, -5.5, 3.5, 3);
  }

  // Near-side 3D Swept Wing & Turbofan Jet Engine
  const wingGrad = ctx.createLinearGradient(0, 2, 0, 24);
  wingGrad.addColorStop(0, '#f8fafc');
  wingGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-6, 2);
  ctx.lineTo(16, 2);
  ctx.lineTo(-8, 23);
  ctx.lineTo(-24, 23);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Under-wing turbofan engine pod with 3D intake ring
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 8, 13, 7);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(4, 8, 9, 7);
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(13, 11.5, 2.5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Optional Landing Gear
  if (withGear) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, 11);
    ctx.lineTo(-14, 20);
    ctx.moveTo(28, 11);
    ctx.lineTo(28, 20);
    ctx.stroke();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(-14, 21, 3.2, 0, Math.PI * 2);
    ctx.arc(28, 21, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Blinking navigation strobe
  if (Math.floor(time * 4) % 2 === 0) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-50, -31, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(-14, 22, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws a 3D-shaded private Nepali helicopter (Simrik Air, Fishtail Air, Altitude Air, etc.)
 */
export function drawNepaliHelicopter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dir: 1 | -1,
  company: string,
  primaryColor: string,
  accentColor: string,
  time: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);

  // Tail boom with 3D cylindrical shading & vertical tail fin
  const tailGrad = ctx.createLinearGradient(0, -4, 0, 4);
  tailGrad.addColorStop(0, '#ffffff');
  tailGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = tailGrad;
  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.lineTo(-50, -2);
  ctx.lineTo(-50, 3);
  ctx.lineTo(-16, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(-46, -2);
  ctx.lineTo(-55, -15);
  ctx.lineTo(-47, -15);
  ctx.lineTo(-40, -2);
  ctx.closePath();
  ctx.fill();

  // Spinning tail rotor
  const tailR = 8 + Math.sin(time * 58) * 5;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-50, -10 - tailR);
  ctx.lineTo(-50, -10 + tailR);
  ctx.stroke();

  // Top turbine engine cowling & exhaust
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.roundRect(-14, -15, 22, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-17, -13, 5, 4);

  // 3D Fuselage body
  const bodyGrad = ctx.createLinearGradient(0, -11, 0, 12);
  bodyGrad.addColorStop(0, '#ffffff');
  bodyGrad.addColorStop(0.45, primaryColor);
  bodyGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Accent livery stripe
  ctx.fillStyle = accentColor;
  ctx.fillRect(-20, 2, 34, 4);

  // 3D Curved Cockpit Glass + reflection glint
  const glassGrad = ctx.createLinearGradient(6, -8, 22, 6);
  glassGrad.addColorStop(0, '#7dd3fc');
  glassGrad.addColorStop(0.5, '#0284c7');
  glassGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.ellipse(13, -2, 10.5, 7, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(15, -5.5, 4.5, 1.6, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Landing skids with 3D struts
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-16, 14);
  ctx.lineTo(18, 14);
  ctx.moveTo(-9, 10);
  ctx.lineTo(-11, 14);
  ctx.moveTo(8, 10);
  ctx.lineTo(10, 14);
  ctx.stroke();

  // Main rotor mast + spinning 3D rotor disc
  ctx.fillStyle = '#334155';
  ctx.fillRect(-2.5, -19, 5, 5);
  const rotorW = 36 + Math.sin(time * 52) * 22;
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-rotorW, -19);
  ctx.lineTo(rotorW, -19);
  ctx.stroke();

  // Company badge text
  ctx.save();
  ctx.scale(dir, 1);
  ctx.font = 'bold 5.5px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(company, -6 * dir, 0.5);
  ctx.restore();

  ctx.restore();
}

function drawPokharaParaglider(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dir: 1 | -1,
  wingColor: string,
  stripeColor: string,
  time: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);
  ctx.rotate(Math.sin(time * 2.2) * 0.08);

  // Curved paraglider canopy wing
  ctx.fillStyle = wingColor;
  ctx.beginPath();
  ctx.ellipse(0, -14, 22, 8.5, 0, Math.PI, 0, false);
  ctx.quadraticCurveTo(12, -10, 0, -11);
  ctx.quadraticCurveTo(-12, -10, -22, -14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Accent wing stripe
  ctx.fillStyle = stripeColor;
  ctx.beginPath();
  ctx.ellipse(0, -15, 11, 5.5, 0, Math.PI, 0, false);
  ctx.fill();

  // Suspension lines converging to harness
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = 0.8;
  [-18, -8, 0, 8, 18].forEach((lx) => {
    ctx.beginPath();
    ctx.moveTo(lx, -12);
    ctx.lineTo(0, 6);
    ctx.stroke();
  });

  // Pilot in harness
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(0, 9, 4.5, 5.5, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(2.5, 4, 2.6, 0, Math.PI * 2); // Helmet
  ctx.fill();

  ctx.restore();
}

function drawStreetLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  time: number,
  alpha = 1,
  scale = 1
): void {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(scale, scale);
  if (alpha < 1) ctx.globalAlpha = alpha;

  // Cast-iron 3D pedestal base
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-9, -14, 18, 14);
  ctx.fillStyle = '#334155';
  ctx.fillRect(-6, -24, 12, 10);

  // Tapered vertical pole with metallic highlight
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-3.5, -148, 7, 124);
  ctx.fillStyle = '#475569';
  ctx.fillRect(-1.5, -148, 2.2, 124);

  // Curved ornate bracket arm
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, -138);
  ctx.quadraticCurveTo(14, -158, 22, -142);
  ctx.stroke();

  // Warm pulsing lantern halo + ground light pool (lightweight additive glow sprites)
  const pulse = 0.78 + Math.sin(time * 4.2 + x * 0.015) * 0.14;
  stampAdditiveGlow(ctx, 'amber', 22, -130, 50, 50, 0.42 * pulse);
  stampAdditiveGlow(ctx, 'amber', 18, 4, 62, 15, 0.24 * pulse);

  // Pagoda-style lantern housing
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(15, -138, 14, 16);
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.moveTo(11, -138);
  ctx.lineTo(22, -148);
  ctx.lineTo(33, -138);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(16, -122, 12, 3);

  ctx.restore();
}

function drawSidewalkProp(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  kind: 'bench' | 'bollard' | 'gagri'
): void {
  ctx.save();
  if (kind === 'bollard') {
    // Stone/brass Nepali street bollard
    ctx.fillStyle = '#334155';
    ctx.fillRect(x - 6, base - 26, 12, 26);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x - 6, base - 20, 12, 4);
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(x, base - 26, 6, Math.PI, 0);
    ctx.fill();
  } else if (kind === 'gagri') {
    // Brass Nepali water pot (Gagri) on a wooden stand
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - 10, base - 12, 20, 12);
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(x, base - 20, 9, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x - 4, base - 30, 8, 4);
  } else {
    // Lakeside wooden bench
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - 22, base - 24, 44, 6);
    ctx.fillRect(x - 24, base - 14, 48, 5);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 18, base - 24, 4, 24);
    ctx.fillRect(x + 14, base - 24, 4, 24);
  }
  ctx.restore();
}

/**
 * Draws semi-transparent foreground street lamps at 1.14x parallax along the bottom
 * edge so they add 2.5D depth without blocking the street or fighters.
 */
export function renderForegroundStreetLamps(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW: number,
  viewH: number,
  stage: 1 | 2 = 1
): void {
  const step = 480;
  const parallaxX = cameraX * 1.14;
  const startIdx = Math.floor((parallaxX - 120) / step);
  const endIdx = Math.ceil((parallaxX + viewW + 120) / step);
  for (let i = startIdx; i <= endIdx; i++) {
    const sx = i * step - parallaxX;
    if (stage === 2) {
      drawPokharaPartyLamp(ctx, sx, viewH - 18, time, Math.abs(i), 0.52, 1.52);
    } else {
      drawStreetLamp(ctx, sx, viewH - 18, time, 0.52, 1.52);
    }
  }
}

/**
 * Pokhara party-city street lamp with multi-colored volumetric god rays pointing down.
 */
function drawPokharaPartyLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  time: number,
  colorIdx: number,
  alpha = 1,
  scale = 1
): void {
  const palette = [
    [236, 72, 153],  // Hot Pink
    [56, 189, 248],  // Electric Cyan
    [168, 85, 247],  // Neon Violet
    [34, 197, 94],   // Party Lime
    [250, 204, 21],  // Gold
    [249, 115, 22],  // Sunset Orange
  ];
  const pi = Math.floor(colorIdx + Math.floor((Number.isFinite(time) ? time : 0) * 0.25));
  const [r, g, b] = palette[((pi % palette.length) + palette.length) % palette.length];
  const pulse = 0.72 + Math.sin(time * 4.5 + colorIdx * 1.3) * 0.18;

  ctx.save();
  ctx.translate(x, base);
  ctx.scale(scale, scale);
  if (alpha < 1) ctx.globalAlpha = alpha;

  // Volumetric God-Ray light cone pointing down toward the street
  const headX = 24;
  const headY = -142;
  const rayGrad = ctx.createLinearGradient(headX, headY, headX + 8, 8);
  rayGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.52 * pulse})`);
  rayGrad.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, ${0.22 * pulse})`);
  rayGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = rayGrad;
  ctx.beginPath();
  ctx.moveTo(headX - 8, headY + 4);
  ctx.lineTo(headX + 8, headY + 4);
  ctx.lineTo(headX + 54, 10);
  ctx.lineTo(headX - 44, 10);
  ctx.closePath();
  ctx.fill();

  // Lightweight additive bloom around lamp head & stretched ground light pool
  const partyKeys: GlowColorKey[] = ['magenta', 'cyan', 'magenta', 'green', 'amber', 'fire'];
  const pKey = partyKeys[(colorIdx + Math.floor(time * 0.25)) % partyKeys.length];
  stampAdditiveGlow(ctx, pKey, headX, headY + 2, 46, 46, 0.42 * pulse);
  stampAdditiveGlow(ctx, pKey, headX + 5, 4, 58, 15, 0.25 * pulse);

  // Sleek modern lakeside pedestal & curved steel pole
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-7, -16, 14, 16);
  ctx.fillStyle = '#334155';
  ctx.fillRect(-3, -148, 6, 132);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -144);
  ctx.quadraticCurveTo(16, -162, headX, headY);
  ctx.stroke();

  // Spotlight housing & glowing colored lens
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(headX - 10, headY - 6);
  ctx.lineTo(headX + 10, headY - 6);
  ctx.lineTo(headX + 13, headY + 4);
  ctx.lineTo(headX - 13, headY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.beginPath();
  ctx.ellipse(headX, headY + 4, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawStringLights(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  time: number,
  seed: number
): void {
  const bulbs = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#ec4899'];
  const bulbGlows: GlowColorKey[] = ['red', 'amber', 'green', 'cyan', 'magenta'];
  ctx.save();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + width * 0.5, y + 12, x + width, y);
  ctx.stroke();

  const count = Math.max(6, Math.floor(width / 16));
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const bx = x + width * t;
    const by = y + 4 * t * (1 - t) * 12;
    const idx = (i + Math.floor(Math.abs(seed))) % bulbs.length;
    const col = bulbs[idx];
    const on = Math.sin(time * 5 + i * 1.4 + seed) > -0.35;
    if (on) {
      stampAdditiveGlow(ctx, bulbGlows[idx], bx, by + 2.5, 11, 11, 0.36);
      ctx.fillStyle = col;
    } else {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    }
    ctx.beginPath();
    ctx.arc(bx, by + 2.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Screen rect + dusk-tinted image of the Stage 1 Narayanhiti Palace exactly as drawPalaceDistrict() draws it, so
 * effects can be occluded by the palace silhouette (destination-out with the image's alpha).
 */
export function getNarayanhitiPalaceLayer(
  cameraX: number,
  laneTop: number,
  palaceImg?: HTMLImageElement | null
): { img: CanvasImageSource; x: number; y: number; w: number; h: number } | null {
  if (!palaceImg || !palaceImg.complete || palaceImg.naturalWidth === 0) return null;
  const dw = 780;
  const dh = Math.round((palaceImg.height / palaceImg.width) * dw);
  const base = laneTop - 18;
  return { img: getPalaceTinted(palaceImg), x: 7850 - cameraX + 130, y: base - dh + 4, w: dw, h: dh };
}
