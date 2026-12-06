import { onCanvasCacheReset } from './canvasReset';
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

/**
 * Ending Cutscene after defeating Two-Headed Quesadilla:
 * Quesadilla leaps from the Himalayan mountain cliff, dives all the way down into the sea, and never returns to Nepal.
 */
export function renderStage5EndingCutscene(
  ctx: CanvasRenderingContext2D,
  timer: number,
  viewW: number,
  viewH: number,
  kaijuSprite?: HTMLImageElement | null
): void {
  ctx.save();
  // Sky-to-sea panoramic backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, viewH);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.45, '#0284c7');
  sky.addColorStop(0.75, '#0369a1');
  sky.addColorStop(1, '#082f49');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);

  // Distant Himalayan cliff on left
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(0, viewH);
  ctx.lineTo(0, viewH * 0.24);
  ctx.lineTo(viewW * 0.26, viewH * 0.28);
  ctx.lineTo(viewW * 0.36, viewH * 0.72);
  ctx.lineTo(viewW * 0.42, viewH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, viewH * 0.24, viewW * 0.25, 16);

  // Ocean waves at bottom 28%
  const seaY = viewH * 0.72;
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, seaY, viewW, viewH - seaY);
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.lineWidth = 3;
  for (let w = 0; w < 5; w++) {
    const wy = seaY + 14 + w * 26;
    ctx.beginPath();
    for (let x = 0; x <= viewW; x += 40) {
      const y = wy + Math.sin(x * 0.03 + timer * 3 + w) * 4;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Kaiju leap & dive arc (0..5.5s dive -> 5.5..6.8s splash -> 6.8..10s swim away)
  const kaijuImg = kaijuSprite && kaijuSprite.complete && kaijuSprite.naturalWidth > 0 ? kaijuSprite : getQuesadillaCanvas(true, 'idle');
  const impactT = 5.2;
  if (timer < impactT) {
    const p = timer / impactT;
    const kx = viewW * 0.22 + (viewW * 0.58 - viewW * 0.22) * p;
    const ky = viewH * 0.25 - Math.sin(p * Math.PI) * 90 + p * p * (seaY - viewH * 0.25);
    const rot = -0.2 + p * 2.1;
    const sc = 0.52 - p * 0.16;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(rot);
    ctx.drawImage(kaijuImg, (-kaijuImg.width * sc) / 2, (-kaijuImg.height * sc) / 2, kaijuImg.width * sc, kaijuImg.height * sc);
    ctx.restore();
  } else {
    const splashAge = timer - impactT;
    const splashX = viewW * 0.58;
    // Giant sea splash rings & plumes
    if (splashAge < 2.2) {
      const spAlpha = Math.max(0, 1 - splashAge / 2.2);
      ctx.fillStyle = `rgba(224, 242, 254, ${spAlpha.toFixed(2)})`;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(splashX + i * 24 * splashAge, seaY - Math.sin(Math.min(1, splashAge) * Math.PI) * 85 + Math.abs(i) * 14, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Dorsal spines swimming away toward horizon
    const swimX = splashX + splashAge * 48;
    ctx.fillStyle = '#0f766e';
    for (let s = 0; s < 4; s++) {
      ctx.beginPath();
      ctx.moveTo(swimX - s * 18, seaY + 6);
      ctx.lineTo(swimX - s * 18 - 6, seaY - 12);
      ctx.lineTo(swimX - s * 18 + 10, seaY + 6);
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
