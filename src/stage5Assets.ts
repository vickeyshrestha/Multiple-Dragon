import { onCanvasCacheReset } from './canvasReset';
import { getPreloadedImage } from './texturePreload';
import { fillTexturedWall } from './wallTextures';
import { stampAdditiveGlow } from './sprites';

export const STAGE5_WORLD_MAX = 13200;
export const STAGE5_ZONE2_START = 6400;

export function getStage5WalkableBounds(_worldX: number, laneTop: number, laneBottom: number): { minY: number; maxY: number } {
  return { minY: laneTop, maxY: laneBottom };
}

export type QuesadillaPose = 'idle' | 'walkA' | 'walkB' | 'breath' | 'kick' | 'stomp_telegraph' | 'stomp_slam' | 'hurt' | 'down';

const kaijuCache = new Map<string, HTMLCanvasElement>();
onCanvasCacheReset(() => kaijuCache.clear());

/**
 * Pre-rendered 16-bit CPS-1 / Cadillacs & Dinosaurs style Kaiju sprite ("Quesadilla").
 * Drawn onto a cached offscreen canvas so real-time silhouette shadows & 60 FPS rendering work seamlessly.
 */
export function getQuesadillaCanvas(isTwoHeaded: boolean, pose: QuesadillaPose): HTMLCanvasElement {
  const key = `${isTwoHeaded ? '2h' : '1h'}_${pose}`;
  const existing = kaijuCache.get(key);
  if (existing) return existing;

  const w = 320;
  const h = 360;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const cx = 148;
  const groundY = 342;
  const isDown = pose === 'down';
  const isHurt = pose === 'hurt';
  const isBreath = pose === 'breath';
  const isKick = pose === 'kick';
  const isTelegraph = pose === 'stomp_telegraph';
  const isSlam = pose === 'stomp_slam';

  ctx.save();
  if (isDown) {
    ctx.translate(cx, groundY - 40);
    ctx.rotate(-Math.PI * 0.42);
    ctx.translate(-cx, -(groundY - 40));
  } else if (isHurt) {
    ctx.translate(cx, groundY);
    ctx.rotate(-0.1);
    ctx.translate(-cx, -groundY);
  }

  const skinDark = isTwoHeaded ? '#134e4a' : '#14532d';
  const skinMid = isTwoHeaded ? '#0f766e' : '#15803d';
  const skinLight = isTwoHeaded ? '#2dd4bf' : '#4ade80';
  const bellyCol = isTwoHeaded ? '#fde68a' : '#d9f99d';
  const spineCol = isTwoHeaded ? '#ef4444' : '#f59e0b';
  const spineTip = isTwoHeaded ? '#fef08a' : '#fef9c3';

  // 1. Massive sweeping scaly tail
  const tailLift = isKick ? -18 : isSlam ? 10 : 0;
  ctx.fillStyle = skinDark;
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 20, groundY - 125);
  ctx.quadraticCurveTo(cx - 95, groundY - 115 + tailLift, cx - 138, groundY - 68 + tailLift);
  ctx.quadraticCurveTo(cx - 90, groundY - 42 + tailLift, cx - 12, groundY - 62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tail dorsal ridges
  for (let i = 0; i < 4; i++) {
    const sx = cx - 42 - i * 22;
    const sy = groundY - 112 + i * 8 + tailLift * 0.6;
    ctx.fillStyle = spineCol;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy + 6);
    ctx.lineTo(sx - 12, sy - 12);
    ctx.lineTo(sx + 6, sy + 2);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Back leg
  const backLegLift = pose === 'walkA' ? -14 : 0;
  ctx.fillStyle = skinDark;
  ctx.beginPath();
  ctx.roundRect(cx - 38, groundY - 112 + backLegLift, 44, 96, 16);
  ctx.fill();
  ctx.stroke();
  // Claws
  ctx.fillStyle = '#fef3c7';
  for (let cl = 0; cl < 3; cl++) {
    ctx.beginPath();
    ctx.moveTo(cx - 2 + cl * 10, groundY - 16 + backLegLift);
    ctx.lineTo(cx + 10 + cl * 10, groundY - 4 + backLegLift);
    ctx.lineTo(cx - 4 + cl * 10, groundY - 4 + backLegLift);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Muscular Torso & Armored Belly Plates
  ctx.fillStyle = skinMid;
  ctx.beginPath();
  ctx.ellipse(cx + 4, groundY - 154, 62, 82, -0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Segmented belly plates
  ctx.fillStyle = bellyCol;
  for (let p = 0; p < 6; p++) {
    const py = groundY - 208 + p * 22;
    ctx.beginPath();
    ctx.ellipse(cx + 34, py, 26 - p * 1.2, 10, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 83, 45, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Dorsal Spines along back
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 3;
  for (let s = 0; s < 5; s++) {
    const sy = groundY - 228 + s * 28;
    const sx = cx - 44 - s * 4;
    ctx.fillStyle = spineCol;
    ctx.beginPath();
    ctx.moveTo(sx + 10, sy - 6);
    ctx.lineTo(sx - 28 - (s % 2) * 8, sy - 14);
    ctx.lineTo(sx + 4, sy + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = spineTip;
    ctx.beginPath();
    ctx.arc(sx - 18, sy - 10, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Front Leg (Telegraphed 1-second Stomp Raise, Heavy Kick, Walk, or Slam!)
  ctx.save();
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 4;
  if (isKick) {
    ctx.translate(cx + 22, groundY - 92);
    ctx.rotate(-0.42);
    ctx.fillStyle = skinMid;
    ctx.beginPath();
    ctx.roundRect(0, -22, 118, 44, 18);
    ctx.fill();
    ctx.stroke();
    // Big clawed foot at kick tip
    ctx.fillStyle = '#fef3c7';
    for (let cl = 0; cl < 3; cl++) {
      ctx.beginPath();
      ctx.moveTo(110, -14 + cl * 11);
      ctx.lineTo(132, -8 + cl * 11);
      ctx.lineTo(110, -2 + cl * 11);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    const frontLift = isTelegraph ? -64 : pose === 'walkB' ? -14 : isSlam ? 4 : 0;
    ctx.fillStyle = skinMid;
    ctx.beginPath();
    ctx.roundRect(cx + 6, groundY - 114 + frontLift, 48, 98, 18);
    ctx.fill();
    ctx.stroke();
    // Foot & claws
    ctx.fillStyle = skinDark;
    ctx.beginPath();
    ctx.ellipse(cx + 38, groundY - 14 + frontLift, 28, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    for (let cl = 0; cl < 3; cl++) {
      ctx.beginPath();
      ctx.moveTo(cx + 50, groundY - 22 + cl * 7 + frontLift);
      ctx.lineTo(cx + 68, groundY - 14 + cl * 7 + frontLift);
      ctx.lineTo(cx + 50, groundY - 10 + cl * 7 + frontLift);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // 5. Muscular Forearms & Claws
  ctx.fillStyle = skinLight;
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(cx + 28, groundY - 196, 48, 26, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef3c7';
  for (let cl = 0; cl < 3; cl++) {
    ctx.beginPath();
    ctx.moveTo(cx + 74, groundY - 192 + cl * 7);
    ctx.lineTo(cx + 90, groundY - 188 + cl * 7);
    ctx.lineTo(cx + 74, groundY - 184 + cl * 7);
    ctx.closePath();
    ctx.fill();
  }

  // 6. Kaiju Head Helper (1 Head for Quesadilla, 2 Twin Heads for Two-Headed Quesadilla!)
  const drawHead = (hx: number, hy: number, neckDx: number, headScale: number, jawOpen: number) => {
    ctx.save();
    // Muscular neck
    ctx.fillStyle = skinMid;
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 12, groundY - 210);
    ctx.quadraticCurveTo(cx + neckDx * 0.5, hy + 42, hx - 16, hy + 12);
    ctx.lineTo(hx + 24, hy + 26);
    ctx.quadraticCurveTo(cx + 38 + neckDx * 0.4, groundY - 195, cx + 38, groundY - 205);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.translate(hx, hy);
    ctx.scale(headScale, headScale);

    // Upper skull & snout
    ctx.fillStyle = skinMid;
    ctx.beginPath();
    ctx.moveTo(-26, 6);
    ctx.lineTo(-18, -28);
    ctx.lineTo(18, -32);
    ctx.lineTo(58, -14);
    ctx.lineTo(54, 4);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brow ridge & fierce glowing eye
    ctx.fillStyle = skinLight;
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(22, -26);
    ctx.lineTo(16, -12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isTwoHeaded ? '#f43f5e' : '#facc15';
    ctx.beginPath();
    ctx.arc(14, -14, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.fillRect(14, -17, 2.5, 6);

    // Lower jaw (opens wide during Fire Breath / Roar!)
    ctx.save();
    ctx.translate(4, 6);
    ctx.rotate(jawOpen);
    ctx.fillStyle = skinDark;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(48, 4);
    ctx.lineTo(42, 18);
    ctx.lineTo(-14, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Lower teeth
    ctx.fillStyle = '#ffffff';
    for (let t = 0; t < 5; t++) {
      ctx.beginPath();
      ctx.moveTo(8 + t * 8, 2);
      ctx.lineTo(11 + t * 8, -6);
      ctx.lineTo(14 + t * 8, 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Upper teeth
    ctx.fillStyle = '#ffffff';
    for (let t = 0; t < 5; t++) {
      ctx.beginPath();
      ctx.moveTo(10 + t * 8, 4);
      ctx.lineTo(13 + t * 8, 12);
      ctx.lineTo(16 + t * 8, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  const jaw = isBreath ? 0.38 : isHurt ? 0.25 : 0.14;
  if (isTwoHeaded) {
    drawHead(cx + 12, groundY - 304, -16, 0.92, jaw);
    drawHead(cx + 54, groundY - 268, 24, 0.96, jaw);
  } else {
    drawHead(cx + 32, groundY - 278, 8, 1.08, jaw);
  }

  ctx.restore();
  kaijuCache.set(key, c);
  return c;
}

/**
 * Renders the 16-bit CPS-1 Himalayan Mountain Pass (Zone 1: 0..6400) & Mustang Village (Zone 2: 6400..13200).
 */
export function renderStage5HimalayasMustang(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  elapsed: number,
  viewW: number,
  viewH: number,
  laneTop: number
): void {
  const villageMix = Math.max(0, Math.min(1, (cameraX + viewW * 0.5 - STAGE5_ZONE2_START) / 1400));

  // 1. High-Altitude Sky (Stormy Slate-Blue Blizzard -> Crisp Mustang Alpine Sky)
  const sky = ctx.createLinearGradient(0, 0, 0, laneTop);
  sky.addColorStop(0, villageMix > 0.5 ? '#0f172a' : '#1e293b');
  sky.addColorStop(0.55, villageMix > 0.5 ? '#1e3a5f' : '#334155');
  sky.addColorStop(1, villageMix > 0.5 ? '#7dd3fc' : '#94a3b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, laneTop);

  // 2. Far 16-Bit Parallax Towering Himalayan Peaks (0.08x)
  const farScroll = cameraX * 0.08;
  const peakStep = 340;
  const startPeak = Math.floor((farScroll - peakStep) / peakStep) * peakStep;
  for (let px = startPeak; px < farScroll + viewW + peakStep; px += peakStep) {
    const sx = px - farScroll;
    const hPeak = 190 + (Math.abs(Math.sin(px * 0.013)) * 110);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(sx - 60, laneTop);
    ctx.lineTo(sx + 130, laneTop - hPeak);
    ctx.lineTo(sx + 320, laneTop);
    ctx.closePath();
    ctx.fill();

    // Snow-capped peak & shadow facet (CPS-1 style)
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(sx + 130, laneTop - hPeak);
    ctx.lineTo(sx + 68, laneTop - hPeak * 0.54);
    ctx.lineTo(sx + 118, laneTop - hPeak * 0.62);
    ctx.lineTo(sx + 130, laneTop - hPeak * 0.48);
    ctx.lineTo(sx + 188, laneTop - hPeak * 0.56);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Midground Rocky Ridges & Mustang Canyon Cliffs (0.28x)
  const midScroll = cameraX * 0.28;
  const ridgeStep = 280;
  const startRidge = Math.floor((midScroll - ridgeStep) / ridgeStep) * ridgeStep;
  for (let rx = startRidge; rx < midScroll + viewW + ridgeStep; rx += ridgeStep) {
    const sx = rx - midScroll;
    const rh = 95 + Math.abs(Math.cos(rx * 0.017)) * 55;
    ctx.fillStyle = villageMix > 0.5 ? '#57534e' : '#475569';
    ctx.beginPath();
    ctx.moveTo(sx - 40, laneTop);
    ctx.lineTo(sx + 90, laneTop - rh);
    ctx.lineTo(sx + 210, laneTop - rh * 0.78);
    ctx.lineTo(sx + 300, laneTop);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(241, 245, 249, 0.75)';
    ctx.fillRect(sx + 65, laneTop - rh, 55, 8);
  }

  // 4. Zone 1 Prayer Flags & Zone 2 Mustang Village Architecture (1.0x World Space)
  const base = laneTop - 10;

  // Zone 1: Whipping Tibetan / Nepali Prayer Flags across Mountain Pass (x: 150 .. 6300)
  for (let fxWorld = 240; fxWorld < STAGE5_ZONE2_START; fxWorld += 560) {
    const fx = fxWorld - cameraX;
    if (fx + 420 < -40 || fx - 40 > viewW) continue;
    // Two wooden poles
    ctx.fillStyle = '#451a03';
    ctx.fillRect(fx, base - 150, 7, 150);
    ctx.fillRect(fx + 360, base - 142, 7, 142);

    const colors = ['#2563eb', '#f8fafc', '#dc2626', '#16a34a', '#facc15'];
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(fx + 3, base - 144);
    ctx.quadraticCurveTo(fx + 180, base - 110, fx + 363, base - 136);
    ctx.stroke();

    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14;
      const px = fx + 3 + t * 356;
      const py = base - 144 + 4 * t * (1 - t) * 28;
      const whip = Math.sin(elapsed * 14 + i * 0.9 + fxWorld * 0.01) * 7;
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 18, py + 2);
      ctx.lineTo(px + 18 + whip, py + 22);
      ctx.lineTo(px + whip * 0.7, py + 20);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Zone 2: Mustang Village (traditional flat-roofed stone/mud-brick houses, chortens, NPCs & Yaks)
  if (cameraX + viewW > STAGE5_ZONE2_START - 200) {
    const houses = [6600, 7350, 8150, 8950, 9850, 10650, 11450];
    for (const hxW of houses) {
      const hx = hxW - cameraX;
      if (hx + 340 < 0 || hx > viewW) continue;
      const hw = 270;
      const hh = 148;
      // Mustang river-stone house wall (flat fill until the texture loads)
      if (!fillTexturedWall(ctx, 'stone', hx, base - hh, hw, hh, { light: 'day' })) {
        ctx.fillStyle = '#d6d3d1';
        ctx.fillRect(hx, base - hh, hw, hh);
      }
      ctx.fillStyle = '#78350f';
      ctx.fillRect(hx, base - hh - 12, hw, 14);
      // Red ochre monastery stripe & snow patch on flat roof
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(hx, base - hh, hw, 14);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(hx + 8, base - hh - 16, hw * 0.65, 6);

      // Carved wooden Mustang balcony & warm lit windows
      ctx.fillStyle = '#451a03';
      ctx.fillRect(hx + 28, base - 92, hw - 56, 12);
      for (let wx = hx + 36; wx < hx + hw - 50; wx += 68) {
        ctx.fillStyle = '#451a03';
        ctx.fillRect(wx - 4, base - 128, 38, 36);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(wx, base - 124, 30, 28);
        stampAdditiveGlow(ctx, 'amber', wx + 15, base - 110, 32, 28, 0.24);
      }
      // Wooden doorway
      ctx.fillStyle = '#291a10';
      ctx.fillRect(hx + hw / 2 - 22, base - 64, 44, 64);
    }

    // Mustang White Chortens / Stupas
    for (const cxW of [7050, 8600, 10250]) {
      const sx = cxW - cameraX;
      if (sx + 120 < 0 || sx > viewW) continue;
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(sx - 34, base - 38, 68, 38);
      ctx.fillStyle = '#f5f5f4';
      ctx.beginPath();
      ctx.arc(sx, base - 52, 26, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(sx - 7, base - 98, 14, 24);
      ctx.beginPath();
      ctx.moveTo(sx - 10, base - 98);
      ctx.lineTo(sx, base - 118);
      ctx.lineTo(sx + 10, base - 98);
      ctx.closePath();
      ctx.fill();
    }

    // Grazing Himalayan Yaks in Mustang Village background
    for (const yxW of [7750, 9450, 11100]) {
      const yx = yxW - cameraX;
      if (yx + 100 < -40 || yx - 40 > viewW) continue;
      const headDip = Math.sin(elapsed * 1.8 + yxW * 0.01) * 4;
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.ellipse(yx, base - 24, 28, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      // Shaggy skirt & legs
      ctx.fillRect(yx - 22, base - 18, 8, 18);
      ctx.fillRect(yx + 12, base - 18, 8, 18);
      // Head & curved horns
      ctx.beginPath();
      ctx.arc(yx + 28, base - 24 + headDip, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e7e5e4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(yx + 28, base - 32 + headDip);
      ctx.quadraticCurveTo(yx + 36, base - 44 + headDip, yx + 24, base - 44 + headDip);
      ctx.stroke();
    }

    // Animated Mustang Village NPCs
    for (const nxW of [6920, 7640, 8480, 9320, 10180, 10960]) {
      const nx = nxW - cameraX;
      if (nx < -40 || nx > viewW + 40) continue;
      const bob = Math.abs(Math.sin(elapsed * 4 + nxW * 0.02)) * 2.5;
      ctx.fillStyle = '#7f1d1d'; // Traditional Mustang chuba cloak
      ctx.fillRect(nx - 8, base - 38 + bob, 16, 30);
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(nx, base - 44 + bob, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Playable Snowy Mountain Pass / Mustang Path Ground Plane
  const roadGrad = ctx.createLinearGradient(0, laneTop, 0, viewH);
  roadGrad.addColorStop(0, villageMix > 0.5 ? '#cbd5e1' : '#e2e8f0');
  roadGrad.addColorStop(0.35, villageMix > 0.5 ? '#94a3b8' : '#cbd5e1');
  roadGrad.addColorStop(1, villageMix > 0.5 ? '#64748b' : '#94a3b8');
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, laneTop, viewW, viewH - laneTop);

  // Subtle snowy cobblestone / rocky mountain trail texture
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  const step = 120;
  const startG = Math.floor(cameraX / step) * step;
  for (let gx = startG; gx < cameraX + viewW + step; gx += step) {
    const sx = gx - cameraX;
    ctx.beginPath();
    ctx.ellipse(sx + 32, laneTop + 56, 26, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(sx + 84, laneTop + 132, 32, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

let cliffTexImg: HTMLImageElement | null = null;
let cliffBumpImg: HTMLImageElement | null = null;
function cliffTex(): { alb: HTMLImageElement | null; bump: HTMLImageElement | null } {
  if (!cliffTexImg) cliffTexImg = getPreloadedImage('/textures/chitwan_hills_albedo.png');
  if (!cliffBumpImg) cliffBumpImg = getPreloadedImage('/textures/chitwan_hills_bump.png');
  if (!cliffTexImg && typeof Image !== 'undefined') {
    cliffTexImg = new Image();
    cliffTexImg.src = '/textures/chitwan_hills_albedo.png';
    cliffBumpImg = new Image();
    cliffBumpImg.src = '/textures/chitwan_hills_bump.png';
  }
  const ok = (im: HTMLImageElement | null) => (im && im.complete && im.naturalWidth > 0 ? im : null);
  return { alb: ok(cliffTexImg), bump: ok(cliffBumpImg) };
}

/** Deterministic jagged profile helper (no per-frame randomness -> no shimmering rock edges). */
function rockNoise(i: number, seed: number): number {
  const s = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

export interface Stage5EndingScene {
  /** Chitwan 3D hills + volumetric clouds layer (already rendered for this frame) */
  hills3d?: HTMLCanvasElement | null;
  /** vertical offset that lowers the hill layer so its foot sits on the horizon */
  hillsOffsetY?: number;
  /** draws the Chitwan 3D water surface below `seaY`; false when WebGL is unavailable */
  drawWater?: (seaY: number) => boolean;
}

/**
 * Ending Cutscene after defeating the second Quesadilla (the "two-headed" one was only ever wearing a taped-on fake
 * head, so the real single-headed kaiju is the one who jumps): he leaps from a Himalayan cliff, dives all the way down
 * into the sea, and never returns to Nepal. Backdrop = the Chitwan 3D foothills + clouds, the Chitwan 3D water as the
 * ocean, and a cliff built from the same hill textures with ledges, strata, crags, boulders and a snow cap.
 */
export function renderStage5EndingCutscene(
  ctx: CanvasRenderingContext2D,
  timer: number,
  viewW: number,
  viewH: number,
  kaijuSprite?: HTMLImageElement | null,
  scene: Stage5EndingScene = {}
): void {
  ctx.save();
  const seaY = viewH * 0.66;

  // 1. Chitwan daytime sky + sun
  const sky = ctx.createLinearGradient(0, 0, 0, seaY);
  sky.addColorStop(0, '#0284c7');
  sky.addColorStop(0.55, '#38bdf8');
  sky.addColorStop(0.88, '#bae6fd');
  sky.addColorStop(1, '#fde68a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);
  const sunX = viewW * 0.8;
  const sunY = viewH * 0.16;
  const sg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 92);
  sg.addColorStop(0, 'rgba(255,255,255,0.95)');
  sg.addColorStop(0.3, 'rgba(254,240,138,0.85)');
  sg.addColorStop(1, 'rgba(251,146,60,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
  ctx.fill();

  // 2. Same 3D mountains as Chitwan (hills + clouds), lowered onto the sea horizon
  if (scene.hills3d && scene.hills3d.width > 0) {
    ctx.drawImage(scene.hills3d, 0, scene.hillsOffsetY ?? 0, viewW, viewH);
  } else {
    ctx.fillStyle = '#365314';
    ctx.beginPath();
    ctx.moveTo(0, seaY);
    for (let x = 0; x <= viewW + 60; x += 60) ctx.lineTo(x, seaY - 60 - Math.sin(x * 0.006) * 30 - Math.cos(x * 0.013) * 14);
    ctx.lineTo(viewW, seaY);
    ctx.closePath();
    ctx.fill();
  }
  // atmospheric haze where the hills meet the sea
  const haze = ctx.createLinearGradient(0, seaY - 70, 0, seaY);
  haze.addColorStop(0, 'rgba(186,230,253,0)');
  haze.addColorStop(1, 'rgba(186,230,253,0.55)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, seaY - 70, viewW, 70);

  // 3. Ocean = the Chitwan 3D water surface
  const deep = ctx.createLinearGradient(0, seaY, 0, viewH);
  deep.addColorStop(0, '#5fb4dc');
  deep.addColorStop(0.35, '#0e7490');
  deep.addColorStop(1, '#083344');
  ctx.fillStyle = deep;
  ctx.fillRect(0, seaY, viewW, viewH - seaY);
  if (!scene.drawWater?.(seaY)) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 3;
    for (let w = 0; w < 6; w++) {
      const wy = seaY + 14 + w * 26;
      ctx.beginPath();
      for (let x = 0; x <= viewW; x += 40) {
        const y = wy + Math.sin(x * 0.03 + timer * 3 + w) * 4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // 4. Himalayan cliff (left): Chitwan hill texture on a detailed rock body
  drawEndingCliff(ctx, viewW, viewH, seaY, timer);

  // 5. Single-headed Quesadilla: leap & dive arc (0..5.2s) -> splash -> swims away
  const kaijuImg = kaijuSprite && kaijuSprite.complete && kaijuSprite.naturalWidth > 0 ? kaijuSprite : getQuesadillaCanvas(false, 'idle');
  const impactT = 5.2;
  const lipX = viewW * 0.27;
  const lipY = viewH * 0.27;
  const splashX = viewW * 0.6;
  if (timer < impactT) {
    const p = timer / impactT;
    const kx = lipX - 20 + (splashX - lipX + 20) * p;
    const ky = lipY - Math.sin(p * Math.PI) * 90 + p * p * (seaY - lipY);
    const rot = -0.2 + p * 2.1;
    const sc = 0.5 - p * 0.16;
    // his shadow sliding across the water as he falls
    if (p > 0.35) {
      const sa = (p - 0.35) / 0.65;
      ctx.fillStyle = `rgba(2, 20, 30, ${(0.28 * sa).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(kx + 30, seaY + 18, 70 * sc * 2 * sa + 10, 10 * sa + 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(rot);
    ctx.drawImage(kaijuImg, (-kaijuImg.width * sc) / 2, (-kaijuImg.height * sc) / 2, kaijuImg.width * sc, kaijuImg.height * sc);
    ctx.restore();
  } else {
    const age = timer - impactT;
    // expanding foam rings on the water surface (flattened ellipses)
    for (let r = 0; r < 3; r++) {
      const ra = age - r * 0.35;
      if (ra <= 0 || ra > 2.6) continue;
      const rad = 30 + ra * 120;
      ctx.strokeStyle = `rgba(240, 249, 255, ${(0.7 * (1 - ra / 2.6)).toFixed(3)})`;
      ctx.lineWidth = 4 - ra;
      ctx.beginPath();
      ctx.ellipse(splashX, seaY + 30, rad, rad * 0.18, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // splash column + droplets
    if (age < 2.2) {
      const a = Math.max(0, 1 - age / 2.2);
      const colH = Math.sin(Math.min(1, age / 0.9) * Math.PI) * 170;
      const cg = ctx.createLinearGradient(0, seaY + 30 - colH, 0, seaY + 30);
      cg.addColorStop(0, `rgba(255,255,255,${(0.9 * a).toFixed(3)})`);
      cg.addColorStop(1, `rgba(186,230,253,${(0.4 * a).toFixed(3)})`);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(splashX - 46, seaY + 32);
      ctx.quadraticCurveTo(splashX - 22, seaY + 30 - colH * 0.6, splashX - 6, seaY + 30 - colH);
      ctx.quadraticCurveTo(splashX + 22, seaY + 30 - colH * 0.6, splashX + 46, seaY + 32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(224, 242, 254, ${a.toFixed(2)})`;
      for (let i = 0; i < 14; i++) {
        const ang = -Math.PI * (0.1 + 0.8 * rockNoise(i, 3));
        const sp = 140 + rockNoise(i, 7) * 160;
        const dx = Math.cos(ang) * sp * age;
        const dy = Math.sin(ang) * sp * age + 260 * age * age;
        ctx.beginPath();
        ctx.arc(splashX + dx, seaY + 30 + dy, 4 + rockNoise(i, 9) * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // dorsal spines swimming away toward the horizon, with a wake
    const swimX = splashX + age * 52;
    const swimY = seaY + 30 - age * 3.2;
    const sk = Math.max(0.45, 1 - age * 0.09);
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(swimX + 12 * sk, swimY + 6 * sk);
    ctx.lineTo(swimX - 120 * sk, swimY + 2 - 10 * sk);
    ctx.moveTo(swimX + 12 * sk, swimY + 6 * sk);
    ctx.lineTo(swimX - 120 * sk, swimY + 2 + 14 * sk);
    ctx.stroke();
    ctx.fillStyle = '#0f766e';
    for (let s = 0; s < 4; s++) {
      ctx.beginPath();
      ctx.moveTo(swimX - s * 18 * sk, swimY + 6 * sk);
      ctx.lineTo(swimX - s * 18 * sk - 6 * sk, swimY - 12 * sk);
      ctx.lineTo(swimX - s * 18 * sk + 10 * sk, swimY + 6 * sk);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Dramatic arcade caption
  ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  ctx.fillRect(0, viewH - 76, viewW, 76);
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px "Press Start 2P", monospace';
  ctx.fillStyle = '#facc15';
  const msg =
    timer < impactT
      ? 'DEFEATED, QUESADILLA LEAPS FROM THE HIMALAYAS...'
      : 'SPLASHING INTO THE SEA — NEVER TO RETURN TO NEPAL!';
  ctx.fillText(msg, viewW / 2, viewH - 34);
  ctx.restore();
}

/** Cliff body: jagged deterministic silhouette, hill albedo texture, bump-lit relief, strata, crags and a snow cap. */
function drawEndingCliff(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, seaY: number, timer: number): void {
  const lipX = viewW * 0.27;
  const lipY = viewH * 0.27;
  const pts: Array<[number, number]> = [];
  pts.push([-10, viewH + 10]);
  pts.push([-10, lipY - 26]);
  // ragged summit ridge to the jump lip
  const ridgeN = 14;
  for (let i = 0; i <= ridgeN; i++) {
    const t = i / ridgeN;
    const x = t * lipX;
    const y = lipY - 26 + t * 26 - (rockNoise(i, 1) - 0.5) * 14 - Math.sin(t * Math.PI) * 22;
    pts.push([x, y]);
  }
  // overhanging lip, then the stepped face plunging into the sea (ledges + crags)
  pts.push([lipX + 16, lipY + 4]);
  pts.push([lipX + 10, lipY + 20]);
  const faceN = 22;
  for (let i = 1; i <= faceN; i++) {
    const t = i / faceN;
    const baseX = lipX + 4 + t * t * viewW * 0.16;
    const step = i % 4 === 0 ? 9 : 0; // ledges
    const x = baseX + step + (rockNoise(i, 2) - 0.5) * 16;
    const y = lipY + 20 + t * (seaY + 40 - lipY - 20);
    pts.push([x, y]);
  }
  pts.push([lipX + viewW * 0.2, viewH + 10]);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  const { alb, bump } = cliffTex();
  // base: dark Himalayan rock under the texture
  const rockG = ctx.createLinearGradient(0, lipY, lipX + viewW * 0.2, viewH);
  rockG.addColorStop(0, '#57534e');
  rockG.addColorStop(0.6, '#3f3a35');
  rockG.addColorStop(1, '#1c1917');
  ctx.fillStyle = rockG;
  ctx.fillRect(0, 0, viewW, viewH);
  if (alb) {
    const pat = ctx.createPattern(alb, 'repeat');
    if (pat) {
      pat.setTransform(new DOMMatrix().scaleSelf(0.42, 0.42));
      ctx.globalAlpha = 0.85;
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }
  if (bump) {
    const bp = ctx.createPattern(bump, 'repeat');
    if (bp) {
      bp.setTransform(new DOMMatrix().translateSelf(-3, -3).scaleSelf(0.42, 0.42));
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = bp;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // sunlit top-right planes vs shadowed face (sun is upper right)
  const lit = ctx.createLinearGradient(lipX * 0.2, lipY - 30, lipX + viewW * 0.2, seaY);
  lit.addColorStop(0, 'rgba(255, 237, 213, 0.18)');
  lit.addColorStop(0.5, 'rgba(0,0,0,0.05)');
  lit.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = lit;
  ctx.fillRect(0, 0, viewW, viewH);
  // sediment strata bands following the slope
  for (let b = 0; b < 9; b++) {
    const y0 = lipY + 30 + b * ((seaY - lipY) / 8);
    ctx.strokeStyle = b % 2 === 0 ? 'rgba(28, 25, 23, 0.4)' : 'rgba(214, 211, 209, 0.14)';
    ctx.lineWidth = b % 2 === 0 ? 3 : 2;
    ctx.beginPath();
    for (let x = -10; x <= lipX + viewW * 0.2; x += 18) {
      const yy = y0 + x * 0.12 + Math.sin(x * 0.05 + b) * 3;
      if (x === -10) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // vertical cracks / crags with highlight edges
  for (let c = 0; c < 10; c++) {
    const cx = 20 + rockNoise(c, 5) * (lipX + viewW * 0.12);
    const cy = lipY + 10 + rockNoise(c, 6) * (seaY - lipY - 20);
    const len = 30 + rockNoise(c, 8) * 70;
    ctx.strokeStyle = 'rgba(12, 10, 9, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 6, cy + len * 0.4);
    ctx.lineTo(cx - 3, cy + len * 0.7);
    ctx.lineTo(cx + 4, cy + len);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 245, 244, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy);
    ctx.lineTo(cx + 8, cy + len * 0.4);
    ctx.stroke();
  }
  // ledge highlights + shadows under each ledge step
  for (let i = 4; i <= 20; i += 4) {
    const t = i / 22;
    const x = lipX + 4 + t * t * viewW * 0.16;
    const y = lipY + 20 + t * (seaY + 40 - lipY - 20);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 40, y + 2, 58, 6);
    ctx.fillStyle = 'rgba(250, 250, 249, 0.22)';
    ctx.fillRect(x - 40, y - 2, 58, 3);
  }
  ctx.restore();
  // snow cap on the summit with soft blue shading
  ctx.beginPath();
  ctx.moveTo(-10, lipY - 26);
  for (let i = 0; i <= ridgeN; i++) ctx.lineTo(pts[2 + i][0], pts[2 + i][1] - 2);
  ctx.lineTo(lipX + 14, lipY + 6);
  for (let i = ridgeN; i >= 0; i--) {
    const [x, y] = pts[2 + i];
    ctx.lineTo(x, y + 10 + rockNoise(i, 4) * 10);
  }
  ctx.closePath();
  const snow = ctx.createLinearGradient(0, lipY - 40, 0, lipY + 20);
  snow.addColorStop(0, '#ffffff');
  snow.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = snow;
  ctx.fill();
  // boulders at the sea foot, foam lapping the base
  for (let r = 0; r < 6; r++) {
    const bx = lipX + viewW * 0.08 + r * 26 + rockNoise(r, 11) * 14;
    const by = seaY + 26 + rockNoise(r, 12) * 18;
    const br = 9 + rockNoise(r, 13) * 12;
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.ellipse(bx, by, br * 1.3, br, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(214, 211, 209, 0.25)';
    ctx.beginPath();
    ctx.ellipse(bx - br * 0.3, by - br * 0.6, br * 0.5, br * 0.25, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(240, 249, 255, ${(0.5 + 0.3 * Math.sin(timer * 2.4 + r)).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(bx, by + 1, br * 1.5, br * 0.35, 0, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}
