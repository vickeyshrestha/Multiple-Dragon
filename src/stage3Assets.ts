import { drawBatFlock } from './batCave';
import { drawCiyaTower, TOWER_DOOR, TOWER_SCALE, TOWER_SIGN_Y, towerSide } from './ciyaTower';
import { stampAdditiveGlow } from './sprites';
import { fillTexturedWall } from './wallTextures';

/**
 * Stage 3 elevator door + rooftop props, baked offline from 3D models (art/stage3_elev/README.md): a sci-fi door frame
 * with its two leaves cut out (they slide apart behind the frame, through door_mask), an iron fence panel that tiles,
 * a cast-iron lamp post and a seamless flagstone floor tile.
 */
const S3E = '/sprites/stage3_elev/';
const s3Imgs = new Map<string, HTMLImageElement>();
function s3Img(name: string): HTMLImageElement | null {
  let im = s3Imgs.get(name);
  if (!im) {
    im = new Image();
    im.decoding = 'async';
    im.src = S3E + name;
    s3Imgs.set(name, im);
  }
  return im.complete && im.naturalWidth > 0 ? im : null;
}
/** start loading the Stage 3 elevator + rooftop pictures (called when the stage starts) */
export function preloadStage3ElevAssets(): void {
  for (const n of ['door_frame.webp', 'door_leaf_l.webp', 'door_leaf_r.webp', 'door_mask.png', 'roof_fence.webp', 'roof_lamp.webp', 'roof_floor.jpg']) s3Img(n);
}

let doorLeavesCanvas: HTMLCanvasElement | null = null;
let doorLeavesOpen = -1;
/** the two door leaves slid apart by `open` (0..1), trimmed to the opening of the frame */
function doorLeaves(open: number): HTMLCanvasElement | null {
  const l = s3Img('door_leaf_l.webp'), r = s3Img('door_leaf_r.webp'), m = s3Img('door_mask.png');
  if (!l || !r || !m) return null;
  if (!doorLeavesCanvas) {
    doorLeavesCanvas = document.createElement('canvas');
    doorLeavesCanvas.width = m.naturalWidth;
    doorLeavesCanvas.height = m.naturalHeight;
  }
  const k = Math.round(open * 200) / 200;
  if (k === doorLeavesOpen) return doorLeavesCanvas;
  doorLeavesOpen = k;
  const c = doorLeavesCanvas.getContext('2d')!;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, doorLeavesCanvas.width, doorLeavesCanvas.height);
  const slide = 250 * k; // one leaf is ~242 px wide in the baked picture
  c.drawImage(l, -slide, 0);
  c.drawImage(r, slide, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(m, 0, 0);
  c.globalCompositeOperation = 'source-over';
  return doorLeavesCanvas;
}
/** The elevator behind the doorway: lit cabin and the two sliding doors. */
function drawElevator(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, doorOpen: number): void {
  const cab = ctx.createLinearGradient(x, y, x, y + h);
  cab.addColorStop(0, '#fef3c7');
  cab.addColorStop(0.45, '#f59e0b');
  cab.addColorStop(1, '#78350f');
  ctx.fillStyle = cab;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 1);
  // back wall, floor and handrail of the cabin
  ctx.fillStyle = 'rgba(120, 53, 15, 0.35)';
  ctx.fillRect(x + 12, y + 10, w - 24, h - 26);
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const [cx, dx] of [[x, 12], [x + w, -12]]) {
    ctx.moveTo(cx, y);
    ctx.lineTo(cx + dx, y + 10);
    ctx.lineTo(cx + dx, y + h - 16);
    ctx.lineTo(cx, y + h);
  }
  ctx.moveTo(x + 12, y + h - 16);
  ctx.lineTo(x + w - 12, y + h - 16);
  ctx.moveTo(x + 12, y + h * 0.55);
  ctx.lineTo(x + w - 12, y + h * 0.55);
  ctx.stroke();
  const half = (w / 2) * (1 - Math.max(0, Math.min(1, doorOpen)));
  if (half <= 1) return;
  for (const [dx, flip] of [[x, 1], [x + w, -1]]) {
    // each leaf slides into the wall: carved brass panels, framed
    ctx.save();
    ctx.translate(dx, y);
    ctx.scale(flip, 1);
    ctx.beginPath();
    ctx.rect(0, 0, half, h);
    ctx.clip();
    ctx.translate(half - w / 2, 0);
    const g = ctx.createLinearGradient(0, 0, w / 2, h);
    g.addColorStop(0, '#8a6a34');
    g.addColorStop(0.35, '#c99f55');
    g.addColorStop(0.55, '#8d6b36');
    g.addColorStop(1, '#4f3a1e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w / 2, h);
    ctx.strokeStyle = 'rgba(52, 33, 12, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(5, 6, w / 2 - 10, h * 0.42);
    ctx.strokeRect(5, h * 0.42 + 12, w / 2 - 10, h * 0.58 - 18);
    ctx.beginPath();
    for (const cy of [6 + h * 0.21, h * 0.71 + 3]) {
      ctx.moveTo(w / 4, cy - 15);
      ctx.lineTo(w / 2 - 9, cy);
      ctx.lineTo(w / 4, cy + 15);
      ctx.lineTo(9, cy);
      ctx.closePath();
      ctx.moveTo(w / 4 + 5, cy);
      ctx.arc(w / 4, cy, 5, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 236, 180, 0.7)';
    ctx.fillRect(w / 2 - 1.4, 0, 1.4, h);
    ctx.restore();
  }
}

/** The painted tower with its neon name; false while its picture is not there yet. */
function drawTowerFront(ctx: CanvasRenderingContext2D, cx: number, elapsed: number, viewW: number, groundY: number, doorOpen: number): boolean {
  if (!drawCiyaTower(ctx, cx, groundY, viewW, (x, y) => drawElevator(ctx, x, y, TOWER_DOOR.w, TOWER_DOOR.h, doorOpen))) return false;
  // shade where the tower meets the street, and the light of the cabin on it
  const { dir, width } = towerSide(cx, viewW);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, groundY - 1, viewW, 16);
  ctx.clip();
  ctx.translate(cx + (dir * width) / 2, groundY - 1);
  ctx.scale((372 * TOWER_SCALE + width) / 2, 13);
  const shade = ctx.createRadialGradient(0, 0, 0.3, 0, 0, 1);
  shade.addColorStop(0, 'rgba(6, 6, 16, 0.7)');
  shade.addColorStop(1, 'rgba(6, 6, 16, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(-1, 0, 2, 1);
  ctx.restore();
  stampAdditiveGlow(ctx, 'amber', cx, groundY + 4, 78 * TOWER_SCALE, 22, 0.12 + 0.4 * doorOpen);
  stampAdditiveGlow(ctx, 'amber', cx - 111 * TOWER_SCALE, groundY - 48 * TOWER_SCALE, 62 * TOWER_SCALE, 44 * TOWER_SCALE, 0.2);
  stampAdditiveGlow(ctx, 'amber', cx + 111 * TOWER_SCALE, groundY - 48 * TOWER_SCALE, 62 * TOWER_SCALE, 44 * TOWER_SCALE, 0.2);
  // neon name on its board
  const w = 208 * TOWER_SCALE;
  const h = 32 * TOWER_SCALE;
  const y = groundY - TOWER_SIGN_Y;
  const power = 0.86 + 0.14 * Math.sin(elapsed * 4);
  ctx.fillStyle = '#120a1a';
  ctx.fillRect(cx - w / 2, y - h / 2, w, h);
  stampAdditiveGlow(ctx, 'amber', cx, y, w * 0.72, 44 * TOWER_SCALE, 0.42 * power);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - w / 2, y - h / 2, w, h);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - w / 2, y - h / 2, w, h);
  ctx.font = 'bold 25px "Press Start 2P", monospace';
  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.fillText('CIYA CAFE', cx, y + 13, w - 30);
  return true;
}

export function renderStage3StreetBuilding(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  elapsed: number,
  viewW: number,
  _viewH: number,
  laneTop: number,
  laneBottom: number,
  doorOpen: number,
  showEnterPrompt: boolean
): void {
  const bx = 680 - cameraX;
  if (bx > viewW + 120 || bx + 360 < -160) return;

  const bw = 340;
  const sideW = 46; // 3D side perspective depth
  const groundY = laneTop + 18;
  const topY = 18;
  const bh = groundY - topY;

  ctx.save();

  const painted = drawTowerFront(ctx, bx + bw / 2, elapsed, viewW, groundY, doorOpen);
  const doorW = painted ? TOWER_DOOR.w : 116;
  const doorH = painted ? TOWER_DOOR.h : 118;
  const doorX = bx + bw / 2 - doorW / 2;
  const doorY = groundY - doorH;
  if (!painted) {
    // 3D left side wall (perspective)
    ctx.fillStyle = '#1e1b2e';
    ctx.beginPath();
    ctx.moveTo(bx - sideW, topY + 18);
    ctx.lineTo(bx, topY);
    ctx.lineTo(bx, groundY);
    ctx.lineTo(bx - sideW, groundY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Main 3D front facade
    const facadeGrad = ctx.createLinearGradient(bx, topY, bx, groundY);
    facadeGrad.addColorStop(0, '#1e293b');
    facadeGrad.addColorStop(0.55, '#2b2440');
    facadeGrad.addColorStop(1, '#181424');
    // River-stone facade: differs from the stucco / brick lakeside shops either side of it in Stage 3
    if (!fillTexturedWall(ctx, 'stone', bx, topY, bw, bh, { light: 'night' })) {
      ctx.fillStyle = facadeGrad;
      ctx.fillRect(bx, topY, bw, bh);
    }
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, topY, bw, bh);

    // Upper illuminated windows (3 floors visible)
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const wx = bx + 26 + col * 76;
        const wy = topY + 22 + row * 68;
        ctx.fillStyle = (row + col) % 2 === 0 ? 'rgba(251, 191, 36, 0.72)' : 'rgba(56, 189, 248, 0.45)';
        ctx.fillRect(wx, wy, 56, 44);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, 56, 44);
        // 3D window sill
        ctx.fillStyle = '#475569';
        ctx.fillRect(wx - 3, wy + 44, 62, 5);
      }
    }

    // Neon "CIYA CAFE" sign
    const signX = bx + 38;
    const signY = groundY - 168;
    const signW = bw - 76;
    const signH = 42;
    ctx.save();
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 14 + Math.sin(elapsed * 4) * 4;
    ctx.fillStyle = '#1c1026';
    ctx.fillRect(signX, signY, signW, signH);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(signX, signY, signW, signH);
    ctx.font = 'bold 17px "Press Start 2P", monospace';
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.fillText('CIYA CAFE', signX + signW / 2, signY + 28);
    ctx.restore();

    // 3D Marble & Brass Elevator Frame
    // 3D Pillar surrounds
    ctx.fillStyle = '#475569';
    ctx.fillRect(doorX - 18, doorY - 14, 18, doorH + 14);
    ctx.fillRect(doorX + doorW, doorY - 14, 18, doorH + 14);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(doorX - 20, doorY - 18, doorW + 40, 18);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(doorX - 20, doorY - 18, doorW + 40, 18);

    // Warm interior elevator cabin glow behind doors
    const cabGrad = ctx.createLinearGradient(doorX, doorY, doorX, groundY);
    cabGrad.addColorStop(0, '#fef3c7');
    cabGrad.addColorStop(0.5, '#f59e0b');
    cabGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = cabGrad;
    ctx.fillRect(doorX, doorY, doorW, doorH);

    // Inner 3D perspective lines inside open elevator
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(doorX, doorY);
    ctx.lineTo(doorX + 18, doorY + 18);
    ctx.lineTo(doorX + doorW - 18, doorY + 18);
    ctx.lineTo(doorX + doorW, doorY);
    ctx.stroke();

    // Sliding double brass/steel doors
    const halfW = (doorW / 2) * (1 - Math.max(0, Math.min(1, doorOpen)));
    if (halfW > 1) {
      const dGradL = ctx.createLinearGradient(doorX, doorY, doorX + halfW, doorY);
      dGradL.addColorStop(0, '#64748b');
      dGradL.addColorStop(0.8, '#94a3b8');
      dGradL.addColorStop(1, '#334155');
      ctx.fillStyle = dGradL;
      ctx.fillRect(doorX, doorY, halfW, doorH);
      ctx.fillRect(doorX + doorW - halfW, doorY, halfW, doorH);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(doorX, doorY, halfW, doorH);
      ctx.strokeRect(doorX + doorW - halfW, doorY, halfW, doorH);
    }

  }

  // Upward arrow indicator above elevator
  ctx.fillStyle = doorOpen > 0.5 ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.moveTo(doorX + doorW / 2, doorY - 14);
  ctx.lineTo(doorX + doorW / 2 - 7, doorY - 4);
  ctx.lineTo(doorX + doorW / 2 + 7, doorY - 4);
  ctx.closePath();
  ctx.fill();

  if (showEnterPrompt) {
    // Glowing threshold pad on street right in front of open elevator door
    const pulse = 0.45 + 0.35 * Math.sin(elapsed * 6);
    ctx.fillStyle = `rgba(34, 197, 94, ${pulse.toFixed(2)})`;
    ctx.fillRect(doorX + 6, groundY - 4, doorW - 12, 16);

    if (Math.floor(elapsed * 3.5) % 2 === 0) {
      ctx.save();
      const px = doorX + doorW / 2;
      const py = doorY - 34 + Math.sin(elapsed * 7) * 4;
      ctx.font = 'bold 11px "Press Start 2P", monospace';
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 4;
      ctx.textAlign = 'center';
      ctx.strokeText('ENTER ELEVATOR ▲', px, py);
      ctx.fillText('ENTER ELEVATOR ▲', px, py);
      // Big downward/into-door arrow
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(px, py + 22);
      ctx.lineTo(px - 12, py + 8);
      ctx.lineTo(px + 12, py + 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Sidewalk apron to street
  ctx.fillStyle = '#334155';
  if (!painted) ctx.fillRect(bx - sideW, groundY, bw + sideW, Math.max(0, Math.min(14, laneBottom - groundY)));
  ctx.restore();
}

export function renderStage3Elevator(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  _laneBottom: number,
  floorNum: number,
  rideDist: number,
  doorOpen: number,
  isAscending: boolean,
  bgNightImg?: HTMLImageElement,
  rooftopReveal = 0,
  showExitPrompt = false,
  bossPortraits?: { mahanayak?: HTMLImageElement; vickey?: HTMLImageElement },
  /** 0 at the bottom of the ride, 1 at the top floor (smoothed): how far up the city view has panned */
  viewAscent = 1,
  /**
   * optional tall city view, 1376 px wide: its top 768 px frame the same sky, mountains and city as bg_pokhara_night.png
   * (without the rooftop deck) and everything below runs down to street level. Without it the night picture itself
   * pans a little instead.
   */
  bgTallImg?: HTMLImageElement
): void {
  ctx.save();
  const humY = isAscending ? Math.sin(elapsed * 28) * 1.1 : 0;
  ctx.translate(0, humY);

  // Outer shaft darkness
  ctx.fillStyle = '#070913';
  ctx.fillRect(0, 0, viewW, viewH);

  // Panoramic Glass Shaft Window in center back (shows elevator ascending past floors & night skyline!)
  const winX = viewW * 0.22;
  const winW = viewW * 0.56;
  const winY = 26;
  const winH = laneTop - winY + 14;

  ctx.save();
  ctx.beginPath();
  ctx.rect(winX, winY, winW, winH);
  ctx.clip();

  // Night sky + Pokhara lights in shaft background (smoothly traverses into full Rooftop view when arriving!)
  // one smooth pan up the city for the whole ride (no looping), ending on exactly the rooftop framing
  const k = Math.max(0, Math.min(1, viewAscent));
  const ease = k * k * (3 - 2 * k);
  if (bgTallImg && bgTallImg.complete && bgTallImg.naturalHeight > 768) {
    const sy = (winH + 90) / 768; // the same vertical stretch the rooftop view always had
    const fullH = bgTallImg.naturalHeight * sy;
    const topY = winY - 40;
    const bottomY = winY + winH - fullH;
    ctx.globalAlpha = 0.72 + Math.max(rooftopReveal, ease) * 0.28;
    ctx.drawImage(bgTallImg, winX, bottomY + (topY - bottomY) * ease, winW, fullH);
    // the tall view has no rooftop deck: the real rooftop picture fades in as the lift arrives
    if (bgNightImg && rooftopReveal > 0) {
      ctx.globalAlpha = rooftopReveal;
      ctx.drawImage(bgNightImg, winX, topY, winW, winH + 90);
    }
    ctx.globalAlpha = 1;
  } else if (bgNightImg) {
    ctx.globalAlpha = 0.72 + rooftopReveal * 0.28;
    const baseY = winY - 90 + 50 * ease;
    ctx.drawImage(bgNightImg, winX, baseY, winW, winH + 90);
    ctx.globalAlpha = 1;
  } else {
    const sky = ctx.createLinearGradient(0, winY, 0, winY + winH);
    sky.addColorStop(0, '#020617');
    sky.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = sky;
    ctx.fillRect(winX, winY, winW, winH);
  }

  // Pokhara's fruit bats out in the night beyond the glass (from the Bat Cave)
  drawBatFlock(ctx, winX, winY, winW, winH, elapsed, rideDist);

  // Passing steel shaft girders & floor lights rushing DOWNWARD as elevator goes UP (fade out as rooftop emerges)
  if (rooftopReveal < 0.98) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - rooftopReveal);
    const beamSpacing = 135;
    const offset = rideDist % beamSpacing;
    for (let by = winY - beamSpacing + offset; by < winY + winH + beamSpacing; by += beamSpacing) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(winX, by, winW, 18);
      ctx.fillStyle = '#475569';
      ctx.fillRect(winX, by, winW, 4);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
      for (let lx = winX + 35; lx < winX + winW - 35; lx += 95) {
        ctx.fillRect(lx, by + 6, 44, 5);
      }
    }
    ctx.restore();
  }

  // Vertical glass mullions (fade away in center doorway as elevator doors slide open)
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - doorOpen);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.33, winY);
  ctx.lineTo(winX + winW * 0.33, winY + winH);
  ctx.moveTo(winX + winW * 0.67, winY);
  ctx.lineTo(winX + winW * 0.67, winY + winH);
  ctx.stroke();
  ctx.restore();

  // The rooftop exit door: slides down into the back window as the lift slows to a stop (it rises past the roof slab),
  // stretched over the whole glass wall; then its two leaves slide apart onto the rooftop view
  if (rooftopReveal > 0.001) {
    const frame = s3Img('door_frame.webp');
    const e = 1 - Math.pow(1 - Math.min(1, rooftopReveal), 3);
    const dy = -(1 - e) * (winH + 30);
    if (frame) {
      const leaves = doorLeaves(doorOpen);
      if (leaves && doorOpen < 0.995) ctx.drawImage(leaves, winX, winY + dy, winW, winH);
      ctx.drawImage(frame, winX, winY + dy, winW, winH);
      // the door's light strip and lamps glow a little
      const glowK = 0.55 + 0.45 * e;
      stampAdditiveGlow(ctx, 'cyan', winX + winW * 0.5, winY + dy + winH * 0.215, winW * 0.32, winH * 0.06, 0.55 * glowK);
    } else {
      // (pictures still loading) plain sliding panels
      const half = winW * 0.5 * (1 - doorOpen);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.fillRect(winX, winY + dy, half, winH);
      ctx.fillRect(winX + winW - half, winY + dy, half, winH);
    }
  }
  ctx.restore();

  // 3D Left & Right Angled Mahogany + Brushed-Steel Cabin Walls (True 1-Point Perspective)
  const drawSideWall = (isLeft: boolean) => {
    const outerX = isLeft ? 0 : viewW;
    const innerX = isLeft ? winX : winX + winW;
    const wallGrad = ctx.createLinearGradient(outerX, 0, innerX, 0);
    wallGrad.addColorStop(0, '#3b2314');
    wallGrad.addColorStop(0.55, '#5c341d');
    wallGrad.addColorStop(1, '#1e1b2e');

    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.moveTo(outerX, 0);
    ctx.lineTo(innerX, winY);
    ctx.lineTo(innerX, laneTop);
    ctx.lineTo(outerX, viewH);
    ctx.closePath();
    ctx.fill();

    // Vertical mahogany wood-grain panels & brushed-steel divider strips receding in perspective
    const panels = 4;
    const perspT = (idx: number) => 1 - Math.pow(1 - idx / panels, 1.35);
    for (let p = 0; p < panels; p++) {
      const t0 = perspT(p);
      const t1 = perspT(p + 1);
      const x0 = outerX + (innerX - outerX) * t0;
      const x1 = outerX + (innerX - outerX) * t1;
      const top0 = winY * t0;
      const top1 = winY * t1;
      const bot0 = viewH + (laneTop - viewH) * t0;
      const bot1 = viewH + (laneTop - viewH) * t1;

      // Recessed wood panel highlight + wood grain streaks
      ctx.fillStyle = p % 2 === 0 ? 'rgba(180, 83, 9, 0.28)' : 'rgba(120, 53, 15, 0.24)';
      ctx.beginPath();
      ctx.moveTo(x0, top0 + 18 * (1 - t0 * 0.4));
      ctx.lineTo(x1, top1 + 18 * (1 - t1 * 0.4));
      ctx.lineTo(x1, bot1 - 16 * (1 - t1 * 0.4));
      ctx.lineTo(x0, bot0 - 16 * (1 - t0 * 0.4));
      ctx.closePath();
      ctx.fill();

      // Subtle vertical wood grain & bevel trim
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.lineWidth = 1;
      for (let g = 1; g <= 3; g++) {
        const gt = t0 + ((t1 - t0) * g) / 4;
        const gx = outerX + (innerX - outerX) * gt;
        ctx.beginPath();
        ctx.moveTo(gx, winY * gt + 22 * (1 - gt * 0.4));
        ctx.lineTo(gx, viewH + (laneTop - viewH) * gt - 18 * (1 - gt * 0.4));
        ctx.stroke();
      }

      // Brushed steel vertical seam strip
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.52)';
      ctx.lineWidth = Math.max(1, 2.5 - t0 * 1.2);
      ctx.beginPath();
      ctx.moveTo(x0, top0);
      ctx.lineTo(x0, bot0);
      ctx.stroke();
    }

    // Wall baseboard kickplate trim flush with angled floor edge
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(outerX, viewH - 18);
    ctx.lineTo(innerX, laneTop - 9);
    ctx.lineTo(innerX, laneTop);
    ctx.lineTo(outerX, viewH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(202, 138, 4, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(outerX, viewH - 18);
    ctx.lineTo(innerX, laneTop - 9);
    ctx.stroke();

    // Framed Boss Portrait mounted flat in perspective on each side wall
    const portraitImg = isLeft ? bossPortraits?.mahanayak : bossPortraits?.vickey;
    const tCenter = 0.46;
    const px = outerX + (innerX - outerX) * tCenter;
    const wallTopAtP = winY * tCenter;
    const wallBotAtP = viewH + (laneTop - viewH) * tCenter;
    const py = wallTopAtP + (wallBotAtP - wallTopAtP) * 0.42;
    const midWallSlope =
      ((winY + laneTop) * 0.5 - (0 + viewH) * 0.5) / (innerX - outerX);
    const frameW = Math.min(72, Math.abs(innerX - outerX) * 0.32);
    const frameH = frameW * 1.28;

    ctx.save();
    ctx.transform(1, midWallSlope, 0, 1, px, py);
    // Drop shadow against angled wall
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(-frameW / 2 + (isLeft ? 5 : -5), -frameH / 2 + 6, frameW, frameH);
    // Dark wood / gold frame
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-frameW / 2, -frameH / 2, frameW, frameH);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-frameW / 2 + 2, -frameH / 2 + 2, frameW - 4, frameH - 4);
    // Inner dark portrait matte
    const pad = 6;
    const innerW = frameW - pad * 2;
    const innerH = frameH - pad * 2;
    ctx.fillStyle = '#1e1b2e';
    ctx.fillRect(-innerW / 2, -innerH / 2, innerW, innerH);
    if (portraitImg && portraitImg.complete && portraitImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-innerW / 2, -innerH / 2, innerW, innerH);
      ctx.clip();
      const cropH = portraitImg.naturalHeight * 0.52;
      const scale = Math.max(innerW / portraitImg.naturalWidth, innerH / cropH);
      const dw = portraitImg.naturalWidth * scale;
      const dh = portraitImg.naturalHeight * scale;
      ctx.drawImage(portraitImg, -dw / 2, -innerH / 2 - dh * 0.04, dw, dh);
      ctx.restore();
    }
    ctx.restore();
  };

  drawSideWall(true);
  drawSideWall(false);

  // 3D Elevator Button Console on Right Wall (skewed flush with angled right wall perspective)
  const tCtrl = 0.72;
  const ctrlX = viewW + (winX + winW - viewW) * tCtrl;
  const ctrlWallBot = viewH + (laneTop - viewH) * tCtrl;
  const ctrlY = ctrlWallBot - 115;
  const rightWallSlope = (laneTop - viewH) / (winX + winW - viewW);
  ctx.save();
  ctx.transform(1, rightWallSlope * 0.55, 0, 1, ctrlX, ctrlY);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-2, 2, 24, 58);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 24, 58);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 0, 24, 58);
  for (let b = 0; b < 6; b++) {
    const bx = 6 + (b % 2) * 10;
    const by = 10 + Math.floor(b / 2) * 14;
    ctx.fillStyle = b === 5 ? '#facc15' : '#cbd5e1';
    ctx.beginPath();
    ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Brass / Mahogany Shaft Frame
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 3;
  ctx.strokeRect(winX, winY, winW, winH);

  // Top Ceiling Header + Recessed LED Lighting Coffers + Digital Floor Indicator
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, viewW, winY);
  ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
  ctx.fillRect(viewW * 0.08, 6, viewW * 0.2, 8);
  ctx.fillRect(viewW * 0.72, 6, viewW * 0.2, 8);
  const indW = 190;
  const indX = viewW / 2 - indW / 2;
  ctx.fillStyle = '#020617';
  ctx.fillRect(indX, 4, indW, 20);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(indX, 4, indW, 20);
  ctx.font = 'bold 10px "Press Start 2P", monospace';
  ctx.fillStyle = floorNum >= 11 ? '#22c55e' : '#facc15';
  ctx.textAlign = 'center';
  const floorLabel = floorNum >= 11 ? 'ROOFTOP ▲' : `▲ FLOOR ${String(floorNum).padStart(2, '0')}F`;
  ctx.fillText(floorLabel, viewW / 2, 18);

  // 3D Perspective Textured Granite & Brass-Inlay Elevator Floor (strictly trapezoidal so side walls remain visible)
  const floorGrad = ctx.createLinearGradient(0, laneTop, 0, viewH);
  floorGrad.addColorStop(0, '#1e293b');
  floorGrad.addColorStop(0.5, '#273549');
  floorGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.moveTo(winX, laneTop);
  ctx.lineTo(winX + winW, laneTop);
  ctx.lineTo(viewW, viewH);
  ctx.lineTo(0, viewH);
  ctx.closePath();
  ctx.fill();

  // Perspective checkered granite tiles (light slate & dark basalt)
  const cols = 10;
  const fRows = 5;
  for (let r = 0; r < fRows; r++) {
    const t0 = (r / fRows) ** 1.28;
    const t1 = ((r + 1) / fRows) ** 1.28;
    const y0 = laneTop + t0 * (viewH - laneTop);
    const y1 = laneTop + t1 * (viewH - laneTop);
    const w0Left = winX * (1 - t0);
    const w0Right = winX + winW + (viewW - (winX + winW)) * t0;
    const w1Left = winX * (1 - t1);
    const w1Right = winX + winW + (viewW - (winX + winW)) * t1;

    for (let c = 0; c < cols; c++) {
      const tx0 = w0Left + ((w0Right - w0Left) * c) / cols;
      const tx1 = w0Left + ((w0Right - w0Left) * (c + 1)) / cols;
      const bx0 = w1Left + ((w1Right - w1Left) * c) / cols;
      const bx1 = w1Left + ((w1Right - w1Left) * (c + 1)) / cols;

      ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(71, 85, 105, 0.78)' : 'rgba(15, 23, 42, 0.84)';
      ctx.beginPath();
      ctx.moveTo(tx0, y0);
      ctx.lineTo(tx1, y0);
      ctx.lineTo(bx1, y1);
      ctx.lineTo(bx0, y1);
      ctx.closePath();
      ctx.fill();

      // Subtle granite speckle & polished sheen inside each tile
      const cxTile = (tx0 + tx1 + bx0 + bx1) * 0.25;
      const cyTile = (y0 + y1) * 0.5;
      ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(226, 232, 240, 0.18)' : 'rgba(148, 163, 184, 0.14)';
      ctx.fillRect(cxTile - 6, cyTile - 2, 4, 2);
      ctx.fillRect(cxTile + 4, cyTile + 1, 3, 2);

      ctx.strokeStyle = 'rgba(234, 179, 8, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // Cool moonlight from the panoramic glass reflecting off the polished granite
  drawElevatorMoonSpecular(ctx, elapsed, viewW, viewH, laneTop, winX, winW);

  // Warm overhead spotlight pool on center floor
  const spotGrad = ctx.createRadialGradient(viewW * 0.5, (laneTop + viewH) * 0.52, 24, viewW * 0.5, (laneTop + viewH) * 0.52, viewW * 0.36);
  spotGrad.addColorStop(0, 'rgba(253, 224, 71, 0.14)');
  spotGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, laneTop, viewW, viewH - laneTop);

  // Brass threshold trim along back glass
  ctx.fillStyle = '#ca8a04';
  ctx.fillRect(winX, laneTop - 2, winW, 4);

  if (showExitPrompt) {
    const exitW = 180;
    const exitX = viewW / 2 - exitW / 2;
    const pulse = 0.4 + 0.35 * Math.sin(elapsed * 6);
    ctx.fillStyle = `rgba(34, 197, 94, ${pulse.toFixed(2)})`;
    ctx.fillRect(exitX, laneTop, exitW, 24);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.strokeRect(exitX, laneTop, exitW, 24);

    if (Math.floor(elapsed * 3.5) % 2 === 0) {
      ctx.save();
      const arrowY = laneTop - 36 + Math.sin(elapsed * 7) * 5;
      ctx.font = 'bold 12px "Press Start 2P", monospace';
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 4;
      ctx.textAlign = 'center';
      ctx.strokeText('EXIT TO ROOFTOP ▲', viewW / 2, arrowY);
      ctx.fillText('EXIT TO ROOFTOP ▲', viewW / 2, arrowY);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(viewW / 2, arrowY - 26);
      ctx.lineTo(viewW / 2 - 14, arrowY - 12);
      ctx.lineTo(viewW / 2 + 14, arrowY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

/** the floor tile at a few sizes (canvas patterns don't mip-map: far rows use the smaller copy, so nothing shimmers) */
let floorLevels: { img: CanvasImageSource; size: number; pattern: CanvasPattern | null }[] | null = null;
function floorPatterns(ctx: CanvasRenderingContext2D): typeof floorLevels {
  if (floorLevels) return floorLevels;
  const src = s3Img('roof_floor.jpg');
  if (!src) return null;
  floorLevels = [512, 256, 128].map((size) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, size, size);
    return { img: c, size, pattern: ctx.createPattern(c, 'repeat') };
  });
  return floorLevels;
}

/** world px one floor tile covers (at the lanes' middle depth) */
const ROOF_TILE_WORLD = 230;

/**
 * Rooftop deck: the flagstone tile mapped onto a ground plane in perspective (one pattern band per 2 screen rows,
 * vanishing point at the screen centre, 1 world px = 1 screen px at the lanes' middle), tinted for the night, warm
 * pools under the lamps, then the iron fence along the far edge and the lamp posts in front of it.
 * Returns false while the pictures are still loading (the old painted deck is drawn instead).
 */
function drawRooftopDeck(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  elapsed: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  laneBottom: number
): boolean {
  const levels = floorPatterns(ctx);
  const fence = s3Img('roof_fence.webp');
  const lamp = s3Img('roof_lamp.webp');
  if (!levels || !fence || !lamp) return false;
  const zRef = (laneTop + laneBottom) / 2;
  const yh = laneTop - (laneBottom - laneTop) * 1.7; // horizon (above the screen top on most layouts)
  const D = zRef - yh;
  const depthAt = (y: number): number => (y - yh) / D; // screen px per world px
  const dist = D / 0.42; // camera distance (sets how flat the tiles look)
  const vpX = viewW / 2;
  const band = 2;
  for (let y = laneTop; y < viewH; y += band) {
    const k0 = depthAt(y), k1 = depthAt(y + band);
    const pxPerTexel = (k0 * ROOF_TILE_WORLD) / levels[0].size;
    const lv = pxPerTexel >= 0.5 ? levels[0] : pxPerTexel >= 0.25 ? levels[1] : levels[2];
    if (!lv.pattern) continue;
    const texScale = lv.size / ROOF_TILE_WORLD; // texels per world px
    const v0 = (texScale * dist) / k0, v1 = (texScale * dist) / k1;
    const a = k0 / texScale;
    const d = band / (v1 - v0);
    lv.pattern.setTransform(new DOMMatrix([a, 0, 0, d, vpX * (1 - k0) - cameraX * k0, y - d * v0]));
    ctx.fillStyle = lv.pattern;
    ctx.fillRect(0, y, viewW, band + 0.5);
  }
  // night: cool tint, darker toward the far edge and the bottom of the screen
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const night = ctx.createLinearGradient(0, laneTop, 0, viewH);
  night.addColorStop(0, '#3b4266');
  night.addColorStop(0.35, '#7a809e');
  night.addColorStop(0.8, '#6b7090');
  night.addColorStop(1, '#3d4160');
  ctx.fillStyle = night;
  ctx.fillRect(0, laneTop, viewW, viewH - laneTop);
  ctx.restore();

  // lamp posts every LAMP_STEP world px along the far edge (none in front of the elevator penthouse)
  const LAMP_STEP = 560;
  const kTop = depthAt(laneTop);
  const toScreen = (wx: number, k: number): number => vpX + (wx - cameraX - vpX) * k;
  const lamps: number[] = [];
  const first = Math.floor((cameraX - 400) / LAMP_STEP) * LAMP_STEP + 180;
  for (let wx = first; wx < cameraX + viewW / kTop + 400; wx += LAMP_STEP) {
    if (wx > 3380 && wx < 3700) continue;
    lamps.push(wx);
  }
  const flick = (wx: number): number => 0.9 + 0.06 * Math.sin(elapsed * 7.3 + wx) + 0.04 * Math.sin(elapsed * 17.1 + wx * 0.3);
  // warm pools of lamplight on the deck
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const wx of lamps) {
    const sx = toScreen(wx, kTop);
    const cy = laneTop + 30;
    const rg = ctx.createRadialGradient(sx, cy, 4, sx, cy, 230 * kTop);
    const a = 0.5 * flick(wx);
    rg.addColorStop(0, `rgba(255, 196, 120, ${a})`);
    rg.addColorStop(0.5, `rgba(255, 170, 90, ${a * 0.4})`);
    rg.addColorStop(1, 'rgba(255, 160, 80, 0)');
    ctx.fillStyle = rg;
    ctx.save();
    ctx.translate(sx, cy);
    ctx.scale(1, 0.38);
    ctx.translate(-sx, -cy);
    ctx.beginPath();
    ctx.arc(sx, cy, 230 * kTop, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // the wrought-iron fence standing on the far edge of the deck
  const fenceH = 116 * kTop;
  const fenceW = (fenceH * fence.naturalWidth) / fence.naturalHeight;
  const fenceBase = laneTop + 3;
  const worldW = fenceW / kTop;
  const f0 = Math.floor((cameraX + vpX - vpX / kTop) / worldW) * worldW;
  // a stone coping under the fence
  ctx.fillStyle = '#2a2a36';
  ctx.fillRect(0, fenceBase - 6, viewW, 9);
  ctx.fillStyle = 'rgba(190, 190, 215, 0.25)';
  ctx.fillRect(0, fenceBase - 6, viewW, 2);
  ctx.save();
  ctx.filter = 'brightness(0.8) saturate(0.85)';
  for (let wx = f0; toScreen(wx, kTop) < viewW; wx += worldW) {
    ctx.drawImage(fence, Math.floor(toScreen(wx, kTop)), fenceBase - 6 - fenceH, Math.ceil(fenceW) + 1, fenceH);
  }
  ctx.restore();

  // lamp posts just in front of the fence, their glass globes glowing
  const lampH = 250 * kTop;
  const lampW = (lampH * lamp.naturalWidth) / lamp.naturalHeight;
  for (const wx of lamps) {
    const sx = toScreen(wx, kTop);
    if (sx < -80 || sx > viewW + 80) continue;
    const base = laneTop + 8;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, base, lampW * 0.9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(lamp, sx - lampW / 2, base - lampH, lampW, lampH);
    const gy = base - lampH * (1 - 0.155);
    const f = flick(wx);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(sx, gy, 2, sx, gy, 70 * kTop);
    halo.addColorStop(0, `rgba(255, 244, 214, ${0.95 * f})`);
    halo.addColorStop(0.18, `rgba(255, 214, 150, ${0.55 * f})`);
    halo.addColorStop(1, 'rgba(255, 180, 100, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, gy, 70 * kTop, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    stampAdditiveGlow(ctx, 'amber', sx, gy, 120 * kTop, 120 * kTop, 0.45 * f);
  }
  return true;
}

export function renderStage3Rooftop(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  elapsed: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  laneBottom: number,
  bgNightImg?: HTMLImageElement
): void {
  ctx.save();

  // 1. Amazing Photorealistic Pokhara Night Backdrop (clear starry sky, moon, Himalayas, Phewa Lake & city lights)
  if (bgNightImg) {
    const parallaxX = Math.max(-60, Math.min(180, (cameraX - 3400) * 0.18));
    const drawW = viewW + 240;
    const drawH = laneTop + 95;
    ctx.drawImage(bgNightImg, -60 - parallaxX, 0, drawW, drawH);
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, laneTop);
    sky.addColorStop(0, '#020617');
    sky.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, laneTop);
  }

  // Subtle animated twinkling stars layered gently in upper clear night sky (world-anchored parallax)
  for (let i = 0; i < 28; i++) {
    const sx = (((i * 197 + 43 - cameraX * 0.08) % viewW) + viewW) % viewW;
    const sy = ((i * 73 + 17) % Math.max(40, laneTop * 0.42));
    const alpha = 0.25 + 0.65 * Math.abs(Math.sin(elapsed * 1.8 + i * 1.3));
    ctx.fillStyle = `rgba(255, 255, 240, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, 2, 2);
  }

  // 2-3. Flagstone roof deck in true perspective, the wrought-iron fence on its far edge, and glowing lamp posts
  if (!drawRooftopDeck(ctx, cameraX, elapsed, viewW, viewH, laneTop, laneBottom)) {
    // 2. 3D Wooden & Wrought-Iron Rooftop Parapet Railing along laneTop
    const railTop = laneTop - 34;
    ctx.fillStyle = '#291a10';
    ctx.fillRect(0, railTop, viewW, 34);
    // Top wooden handrail cap with 3D highlight
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, railTop - 5, viewW, 8);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, railTop - 5, viewW, 3);

    // Railing posts & warm cafe string lights
    const postStep = 140;
    const startPost = Math.floor(cameraX / postStep) * postStep;
    for (let wx = startPost; wx < cameraX + viewW + postStep; wx += postStep) {
      const px = wx - cameraX;
      ctx.fillStyle = '#451a03';
      ctx.fillRect(px - 5, railTop - 18, 10, 52);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(px - 5, railTop - 18, 4, 52);
      // Warm string bulb on post
      const glow = 0.75 + 0.25 * Math.sin(elapsed * 3 + wx * 0.05);
      ctx.fillStyle = `rgba(253, 224, 71, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, railTop - 21, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. 3D Perspective Wooden Plank Rooftop Floor (laneTop .. viewH)
    const deckGrad = ctx.createLinearGradient(0, laneTop, 0, viewH);
    deckGrad.addColorStop(0, '#451a03');
    deckGrad.addColorStop(0.35, '#78350f');
    deckGrad.addColorStop(0.85, '#5c280b');
    deckGrad.addColorStop(1, '#291205');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, laneTop, viewW, viewH - laneTop);

    // Horizontal plank seams (spaced wider toward foreground for 3D perspective)
    const rows = 9;
    for (let r = 1; r <= rows; r++) {
      const t = (r / rows) ** 1.25;
      const py = laneTop + t * (viewH - laneTop);
      ctx.strokeStyle = 'rgba(20, 8, 2, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(viewW, py);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, py + 1.5);
      ctx.lineTo(viewW, py + 1.5);
      ctx.stroke();
    }

    // Staggered vertical plank joints in 3D perspective
    const plankW = 110;
    for (let r = 0; r < rows; r++) {
      const t0 = (r / rows) ** 1.25;
      const t1 = ((r + 1) / rows) ** 1.25;
      const y0 = laneTop + t0 * (viewH - laneTop);
      const y1 = laneTop + t1 * (viewH - laneTop);
      const stagger = (r % 2) * (plankW * 0.5);
      const startX = Math.floor((cameraX - stagger) / plankW) * plankW + stagger;
      for (let wx = startX; wx < cameraX + viewW + plankW; wx += plankW) {
        const px = wx - cameraX;
        ctx.strokeStyle = 'rgba(20, 8, 2, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px, y0);
        ctx.lineTo(px, y1);
        ctx.stroke();
      }
    }
  }

  // 4. 3D Rooftop Elevator Penthouse (where players stepped out onto the rooftop!)
  const phX = 3425 - cameraX;
  if (phX + 190 > -40 && phX < viewW + 40) {
    const phW = 175;
    const phTop = laneTop - 165;
    const phH = 165;
    // 3D side wall
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(phX + phW, phTop);
    ctx.lineTo(phX + phW + 28, phTop + 14);
    ctx.lineTo(phX + phW + 28, laneTop + 8);
    ctx.lineTo(phX + phW, laneTop);
    ctx.closePath();
    ctx.fill();
    // Front penthouse wall
    ctx.fillStyle = '#334155';
    ctx.fillRect(phX, phTop, phW, phH);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(phX, phTop, phW, phH);
    // Neon rooftop sign
    ctx.fillStyle = '#1c1026';
    ctx.fillRect(phX + 14, phTop + 12, phW - 28, 24);
    ctx.strokeStyle = '#facc15';
    ctx.strokeRect(phX + 14, phTop + 12, phW - 28, 24);
    ctx.font = 'bold 8px "Press Start 2P", monospace';
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center';
    ctx.fillText('CIYA ROOFTOP', phX + phW / 2, phTop + 28);
    // Open elevator door
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(phX + 42, laneTop - 108, 90, 108);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 3;
    ctx.strokeRect(phX + 42, laneTop - 108, 90, 108);
  }

  // Subtle floor shadow under railing
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(0, laneTop, viewW, Math.min(10, laneBottom - laneTop));

  ctx.restore();
}

/**
 * Moonlight specular on the polished elevator floor: a cool light spill through the back glass, a stretched
 * reflection of the moon (with ripple breaks in the polish), mirrored window-frame sheen bands and twinkling glints.
 */
function drawElevatorMoonSpecular(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  winX: number,
  winW: number
): void {
  const floorH = viewH - laneTop;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(winX, laneTop);
  ctx.lineTo(winX + winW, laneTop);
  ctx.lineTo(viewW, viewH);
  ctx.lineTo(0, viewH);
  ctx.closePath();
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';

  // 1. Moonlight spill fanning out from the glass toward the viewer
  const spillBottom = laneTop + floorH * 0.9;
  const spill = ctx.createLinearGradient(0, laneTop, 0, spillBottom);
  spill.addColorStop(0, 'rgba(170, 196, 255, 0.30)');
  spill.addColorStop(0.45, 'rgba(120, 150, 232, 0.13)');
  spill.addColorStop(1, 'rgba(90, 110, 200, 0)');
  ctx.fillStyle = spill;
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.03, laneTop);
  ctx.lineTo(winX + winW * 0.97, laneTop);
  ctx.lineTo(winX + winW + viewW * 0.14, spillBottom);
  ctx.lineTo(winX - viewW * 0.14, spillBottom);
  ctx.closePath();
  ctx.fill();

  // 2. Mirrored window-frame sheen bands (perspective lines running toward the viewer)
  for (const f of [0.18, 0.5, 0.82]) {
    const topX = winX + winW * f;
    const botX = viewW * 0.5 + (topX - viewW * 0.5) * 1.9;
    const band = ctx.createLinearGradient(0, laneTop, 0, laneTop + floorH * 0.75);
    band.addColorStop(0, 'rgba(210, 225, 255, 0.10)');
    band.addColorStop(1, 'rgba(210, 225, 255, 0)');
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.moveTo(topX - 5, laneTop);
    ctx.lineTo(topX + 5, laneTop);
    ctx.lineTo(botX + 16, laneTop + floorH * 0.75);
    ctx.lineTo(botX - 16, laneTop + floorH * 0.75);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Stretched reflection of the moon in the polish
  const mx = viewW * 0.5 + Math.sin(elapsed * 0.15) * 8;
  const shimmer = 0.86 + 0.14 * Math.sin(elapsed * 2.3);
  const my = laneTop + floorH * 0.3;
  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(1, 3.2);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 72);
  glow.addColorStop(0, `rgba(236, 243, 255, ${(0.5 * shimmer).toFixed(3)})`);
  glow.addColorStop(0.28, 'rgba(188, 208, 255, 0.24)');
  glow.addColorStop(1, 'rgba(150, 175, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(0, -4, 0, 0, -4, 16);
  core.addColorStop(0, `rgba(255, 255, 255, ${(0.7 * shimmer).toFixed(3)})`);
  core.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, -4, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. Ripple breaks in the reflection (micro-scratches catching the light)
  for (let i = 0; i < 16; i++) {
    const k = i / 16;
    const y = laneTop + 6 + k * k * floorH * 0.82;
    const w = 12 + k * 70;
    const a = 0.3 * (1 - k) * (0.55 + 0.45 * Math.sin(elapsed * 3.1 + i * 1.3));
    ctx.fillStyle = `rgba(225, 236, 255, ${Math.max(0, a).toFixed(3)})`;
    ctx.fillRect(mx - w / 2 + Math.sin(i * 1.7 + elapsed * 0.8) * (3 + k * 6), y, w, 1.5 + k * 1.5);
  }

  // 5. Twinkling specular glints on the tiles
  for (let g = 0; g < 9; g++) {
    const gx = mx + Math.sin(g * 2.39) * (40 + g * 22);
    const gy = laneTop + 14 + ((g * 37) % Math.max(40, floorH * 0.7));
    const tw = Math.pow(Math.max(0, Math.sin(elapsed * 2.1 + g * 2.3)), 8);
    if (tw < 0.05) continue;
    const r = 7 * tw;
    ctx.strokeStyle = `rgba(240, 246, 255, ${(0.85 * tw).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(gx - r, gy);
    ctx.lineTo(gx + r, gy);
    ctx.moveTo(gx, gy - r * 0.7);
    ctx.lineTo(gx, gy + r * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}
