// Renders the 2.5D Kathmandu & Narayanhiti Palace Stage 1 backdrop with multi-layer parallax & living NPCs
export const WORLD_WIDTH = 6400;

export function renderKathmanduStage(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  time: number,
  viewW = 1280,
  viewH = 720,
  laneTop = 435
): void {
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

  // Moving Clouds, Airplane & Helicopter in sky
  drawSkyTrafficAndClouds(ctx, cameraX, time, viewW, laneTop);
  if (cameraX >= 4550) {
    drawBossNewsHelicopters(ctx, time, viewW, laneTop);
  }

  // 2. Far Parallax: Himalayan Peaks (0.08x)
  drawHimalayas(ctx, cameraX * 0.08, viewW, laneTop);

  // 3. Mid-Far Parallax: Kathmandu Valley Skyline + Swayambhu Stupa (0.22x)
  drawValleySkyline(ctx, cameraX * 0.22, time, viewW, laneTop);

  // 4. Midground: Narayanhiti Palace Wall, Nepali Shops, Temples, Flags & Living NPCs
  drawPalaceDistrict(ctx, cameraX, time, viewW, laneTop);

  // 5. Playable 2.5D Street Plane (Durbar Marg / Narayanhiti Avenue)
  const streetGrad = ctx.createLinearGradient(0, laneTop, 0, viewH);
  streetGrad.addColorStop(0, '#3a3238');
  streetGrad.addColorStop(0.12, '#4a4046');
  streetGrad.addColorStop(0.85, '#2d262b');
  streetGrad.addColorStop(1, '#1d181c');
  ctx.fillStyle = streetGrad;
  ctx.fillRect(0, laneTop, viewW, viewH - laneTop);

  // Sidewalk & Curb
  ctx.fillStyle = '#6c5f63';
  ctx.fillRect(0, laneTop - 16, viewW, 20);
  ctx.fillStyle = '#8b7b7d';
  ctx.fillRect(0, laneTop - 18, viewW, 4);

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
  laneTop: number
): void {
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

  // Distant Commercial Airplane flying left-to-right (Tribhuvan Airport approach)
  const planeSpan = viewW + 360;
  const px = ((time * 48 - cameraX * 0.06) % planeSpan + planeSpan) % planeSpan - 120;
  const py = Math.max(48, laneTop - 320);
  ctx.save();
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.beginPath();
  ctx.ellipse(px, py, 22, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wings & tail
  ctx.beginPath();
  ctx.moveTo(px - 4, py);
  ctx.lineTo(px - 14, py - 11);
  ctx.lineTo(px + 2, py);
  ctx.moveTo(px - 16, py);
  ctx.lineTo(px - 23, py - 8);
  ctx.lineTo(px - 19, py);
  ctx.fill();
  // Blinking nav light
  if (Math.floor(time * 4) % 2 === 0) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(px + 18, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Patrolling Helicopter flying right-to-left with spinning rotor
  const heliSpan = viewW + 420;
  const hx = heliSpan - (((time * 68 + 180) % heliSpan + heliSpan) % heliSpan) - 100;
  const hy = Math.max(85, laneTop - 255 + Math.sin(time * 2.5) * 6);
  ctx.save();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(hx, hy, 18, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail boom & rotor
  ctx.fillRect(hx + 14, hy - 2, 22, 3.5);
  ctx.fillRect(hx + 33, hy - 8, 3, 10);
  // Cockpit glass
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(hx - 8, hy - 1, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Spinning main rotor blur
  const rotorW = 24 + Math.sin(time * 45) * 18;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hx - rotorW, hy - 11);
  ctx.lineTo(hx + rotorW, hy - 11);
  ctx.stroke();
  // Skids
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(hx - 12, hy + 10);
  ctx.lineTo(hx + 12, hy + 10);
  ctx.stroke();
  ctx.restore();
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

function drawValleySkyline(ctx: CanvasRenderingContext2D, scrollX: number, time: number, viewW: number, laneTop: number): void {
  const base = laneTop - 40;
  const span = 1200;
  for (let r = 0; r <= 2; r++) {
    const ox = -(scrollX % span) + r * span;
    if (ox > viewW + 200) continue;
    const sx = ox + 260;
    ctx.fillStyle = '#261830';
    ctx.beginPath();
    ctx.ellipse(sx, base, 140, 62, 0, Math.PI, 0);
    ctx.fill();

    ctx.fillStyle = '#d9cfc7';
    ctx.beginPath();
    ctx.arc(sx, base - 45, 28, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(sx - 9, base - 82, 18, 12);
    ctx.beginPath();
    ctx.moveTo(sx - 10, base - 82);
    ctx.lineTo(sx, base - 108);
    ctx.lineTo(sx + 10, base - 82);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#23162a';
    const bldgs = [40, 95, 160, 440, 520, 610, 720, 810, 910, 1020, 1110];
    bldgs.forEach((bx, idx) => {
      const h = 48 + (idx % 3) * 26;
      ctx.fillRect(ox + bx, base - h, 62, h + 40);
      if (idx % 2 === 0) {
        ctx.beginPath();
        ctx.moveTo(ox + bx - 8, base - h);
        ctx.lineTo(ox + bx + 31, base - h - 18);
        ctx.lineTo(ox + bx + 70, base - h);
        ctx.closePath();
        ctx.fill();
      }
    });

    const flagColors = ['#2f6fed', '#f5f5f5', '#dc2626', '#16a34a', '#facc15'];
    for (let i = 0; i < 10; i++) {
      const fx = sx + 28 + i * 16;
      const fy = base - 95 + i * 3 + Math.sin(time * 4 + i) * 2;
      ctx.fillStyle = flagColors[i % flagColors.length];
      ctx.fillRect(fx, fy, 11, 13);
    }
  }
}

function drawPalaceDistrict(ctx: CanvasRenderingContext2D, cameraX: number, time: number, viewW: number, laneTop: number): void {
  const base = laneTop - 18;
  const wallStart = -cameraX;

  // Perimeter Red-Brick & Cream Palace Compound Wall (extends to -6400 for far-left police scroll)
  for (let wx = -6400; wx < WORLD_WIDTH; wx += 240) {
    const sx = wallStart + wx;
    if (sx + 260 < 0 || sx > viewW) continue;

    ctx.fillStyle = '#b98f7a';
    ctx.fillRect(sx, base - 110, 220, 110);
    ctx.fillStyle = '#7c2d2a';
    ctx.fillRect(sx, base - 116, 220, 12);
    ctx.fillRect(sx, base - 24, 220, 24);

    ctx.fillStyle = '#582022';
    ctx.fillRect(sx + 40, base - 92, 46, 56);
    ctx.fillRect(sx + 134, base - 92, 46, 56);

    ctx.fillStyle = '#d9c7b8';
    ctx.fillRect(sx + 216, base - 134, 28, 134);
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(sx + 212, base - 140, 36, 8);

    if (wx % 480 === 0) {
      drawLantern(ctx, sx + 230, base - 175, time);
    } else {
      drawNepalFlag(ctx, sx + 230, base - 184, time);
    }
  }

  // Nepali Shops along the street (Tea Shop, Momo Kitchen, Pashmina, Souvenir)
  const shops = [
    { x: 420, name: 'CHIYA PASAL', color: '#9a3412', awning: '#f59e0b' },
    { x: 1180, name: 'MOMO HOUSE', color: '#7f1d1d', awning: '#dc2626' },
    { x: 2150, name: 'KATHMANDU ARTS', color: '#1e3a8a', awning: '#eab308' },
    { x: 3050, name: 'THAKALI KITCHEN', color: '#78350f', awning: '#ef4444' },
    { x: 4050, name: 'PASHMINA SHOP', color: '#4c1d95', awning: '#facc15' },
  ];
  for (const sh of shops) {
    const sx = sh.x - cameraX;
    if (sx + 240 < 0 || sx > viewW) continue;
    drawNepaliShop(ctx, sx, base, sh.name, sh.color, sh.awning, time);
  }

  // Newari Pagoda Temples (more temples across the stage!)
  [820, 1620, 2600, 3450, 4550].forEach((pxWorld) => {
    const px = pxWorld - cameraX;
    if (px + 280 < 0 || px - 60 > viewW) return;
    drawPagodaTemple(ctx, px, base, time);
  });

  // Living Background NPCs (sitting outside shops, dancing near temples, panicking/watching)
  const npcs: Array<{ x: number; kind: 'sit' | 'dance' | 'panic' | 'work'; shirt: string }> = [
    { x: 465, kind: 'sit', shirt: '#f59e0b' },
    { x: 520, kind: 'work', shirt: '#38bdf8' },
    { x: 890, kind: 'dance', shirt: '#ec4899' },
    { x: 935, kind: 'dance', shirt: '#facc15' },
    { x: 1240, kind: 'sit', shirt: '#22c55e' },
    { x: 1520, kind: 'panic', shirt: '#ef4444' },
    { x: 2210, kind: 'work', shirt: '#a855f7' },
    { x: 2680, kind: 'dance', shirt: '#f97316' },
    { x: 3120, kind: 'sit', shirt: '#14b8a6' },
    { x: 3530, kind: 'panic', shirt: '#eab308' },
    { x: 4120, kind: 'work', shirt: '#3b82f6' },
    { x: 4620, kind: 'panic', shirt: '#f43f5e' },
  ];
  for (const n of npcs) {
    const nx = n.x - cameraX;
    if (nx < -40 || nx > viewW + 40) continue;
    drawBackgroundNpc(ctx, nx, base + 4, n.kind, n.shirt, time);
  }

  // Grand Narayanhiti Palace Complex & Ceremonial Gates (Boss Arena: x=5050..6350)
  const palaceX = 5150 - cameraX;
  if (palaceX < viewW + 200 && palaceX + 1250 > -200) {
    drawNarayanhitiPalace(ctx, palaceX, base, time, cameraX >= 4550);
  }
}

function drawNepaliShop(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  label: string,
  wallColor: string,
  awningColor: string,
  time: number
): void {
  // Shop building
  ctx.fillStyle = wallColor;
  ctx.fillRect(x, base - 155, 200, 155);
  // Warm interior doorway/counter
  ctx.fillStyle = '#1c1210';
  ctx.fillRect(x + 22, base - 95, 76, 95);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(x + 114, base - 92, 62, 48);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(x + 18, base - 34, 84, 34);

  // Striped Awning
  ctx.fillStyle = awningColor;
  ctx.beginPath();
  ctx.moveTo(x - 10, base - 102);
  ctx.lineTo(x + 10, base - 126);
  ctx.lineTo(x + 190, base - 126);
  ctx.lineTo(x + 210, base - 102);
  ctx.closePath();
  ctx.fill();

  // Shop Signboard
  ctx.fillStyle = '#111827';
  ctx.fillRect(x + 20, base - 150, 160, 22);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 20, base - 150, 160, 22);
  ctx.font = 'bold 11px "Rajdhani", sans-serif';
  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + 100, base - 135);
  ctx.textAlign = 'left';

  // Waving Nepal flag on shop roof
  drawNepalFlag(ctx, x + 178, base - 200, time);
}

function drawBackgroundNpc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'sit' | 'dance' | 'panic' | 'work',
  shirt: string,
  time: number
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
    armAngle = Math.sin(time * 3) * 0.25;
  } else if (kind === 'dance') {
    oy = y - Math.abs(Math.sin(time * 7 + x * 0.1)) * 7;
    armAngle = Math.sin(time * 8 + x * 0.1) * 0.9;
  } else if (kind === 'panic') {
    ox = x + Math.sin(time * 6 + x) * 14;
    oy = y - Math.abs(Math.sin(time * 12)) * 5;
    armAngle = -1.2 + Math.sin(time * 16) * 0.45;
  } else {
    // Daily work: sweeping/lifting rhythm
    armAngle = 0.4 + Math.sin(time * 4.5 + x) * 0.4;
  }

  // Legs
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(ox - 6, oy - 22, 5, 22);
  ctx.fillRect(ox + 1, oy - 22, 5, 22);
  // Torso
  ctx.fillStyle = shirt;
  ctx.fillRect(ox - 8, oy - 42, 16, 22);
  // Arms
  ctx.strokeStyle = shirt;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ox - 8, oy - 38);
  ctx.lineTo(ox - 16, oy - 38 + Math.sin(armAngle) * 14);
  ctx.moveTo(ox + 8, oy - 38);
  ctx.lineTo(ox + 16, oy - 38 - Math.cos(armAngle) * 14);
  ctx.stroke();
  // Head
  ctx.fillStyle = '#d6a374';
  ctx.beginPath();
  ctx.arc(ox, oy - 49, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Nepali Dhaka Topi cap on some NPCs
  if (kind === 'sit' || kind === 'work') {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(ox - 6, oy - 57, 12, 5);
  }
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

function drawPagodaTemple(ctx: CanvasRenderingContext2D, x: number, base: number, time: number): void {
  ctx.fillStyle = '#6f2320';
  ctx.fillRect(x, base - 165, 210, 165);
  const tiers = [
    { y: base - 150, w: 250, h: 28 },
    { y: base - 210, w: 196, h: 26 },
    { y: base - 262, w: 136, h: 24 },
  ];
  tiers.forEach((t, idx) => {
    const cx = x + 105;
    if (idx > 0) {
      ctx.fillStyle = '#5a1b19';
      ctx.fillRect(cx - t.w * 0.34, t.y + t.h - 2, t.w * 0.68, 42);
    }
    ctx.fillStyle = '#9c3428';
    ctx.beginPath();
    ctx.moveTo(cx - t.w / 2, t.y + t.h);
    ctx.lineTo(cx - t.w * 0.3, t.y);
    ctx.lineTo(cx + t.w * 0.3, t.y);
    ctx.lineTo(cx + t.w / 2, t.y + t.h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#eab308';
    ctx.fillRect(cx - t.w * 0.3, t.y - 3, t.w * 0.6, 4);
  });
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(x + 97, base - 262);
  ctx.lineTo(x + 105, base - 294);
  ctx.lineTo(x + 113, base - 262);
  ctx.closePath();
  ctx.fill();

  drawNepalFlag(ctx, x + 18, base - 210, time);
  drawNepalFlag(ctx, x + 190, base - 210, time);
}

function drawNarayanhitiPalace(ctx: CanvasRenderingContext2D, x: number, base: number, time: number, bossActive = false): void {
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

  drawNepalFlag(ctx, gateX + 24, base - 260, time);
  drawNepalFlag(ctx, gateX + 296, base - 260, time);
  drawNepalFlag(ctx, x + 520, base - 470, time);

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

function drawBossNewsHelicopters(
  ctx: CanvasRenderingContext2D,
  time: number,
  viewW: number,
  laneTop: number
): void {
  const choppers = [
    {
      // Chopper 1: patrols left-to-right across the upper sky
      x: ((time * 92 + 120) % (viewW + 320)) - 160,
      y: Math.max(78, laneTop - 275 + Math.sin(time * 2.2) * 10),
      dir: 1,
      bodyColor: '#f8fafc',
      stripeColor: '#dc2626',
      label: 'NEWS 24',
      sweepPhase: 0,
    },
    {
      // Chopper 2: patrols right-to-left lower over the palace
      x: viewW + 160 - ((time * 74 + 260) % (viewW + 320)),
      y: Math.max(115, laneTop - 215 + Math.cos(time * 2.6 + 1.1) * 9),
      dir: -1,
      bodyColor: '#f1f5f9',
      stripeColor: '#2563eb',
      label: 'KTV LIVE',
      sweepPhase: 2.1,
    },
  ];

  for (const c of choppers) {
    ctx.save();

    // Sweeping spotlight cone shining down onto the palace & street arena
    const sweepAngle = Math.sin(time * 1.9 + c.sweepPhase) * 0.36;
    const beamLen = Math.max(260, laneTop - c.y + 180);
    const beamTipX = c.x + Math.sin(sweepAngle) * beamLen;
    const beamTipY = c.y + beamLen;
    const beamGrad = ctx.createLinearGradient(c.x, c.y + 8, beamTipX, beamTipY);
    beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.36)');
    beamGrad.addColorStop(0.55, 'rgba(253, 224, 71, 0.14)');
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(c.x + c.dir * 8, c.y + 10);
    ctx.lineTo(beamTipX - 68, beamTipY);
    ctx.lineTo(beamTipX + 68, beamTipY);
    ctx.closePath();
    ctx.fill();

    // Helicopter body
    ctx.translate(c.x, c.y);
    ctx.scale(c.dir, 1);

    // Tail boom & tail rotor
    ctx.fillStyle = c.bodyColor;
    ctx.fillRect(-44, -3, 28, 5);
    ctx.fillStyle = c.stripeColor;
    ctx.fillRect(-46, -12, 5, 13);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 2;
    const tailR = 8 + Math.sin(time * 55) * 6;
    ctx.beginPath();
    ctx.moveTo(-44, -10 - tailR);
    ctx.lineTo(-44, -10 + tailR);
    ctx.stroke();

    // Main fuselage
    ctx.fillStyle = c.bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // News stripe
    ctx.fillStyle = c.stripeColor;
    ctx.fillRect(-20, 1, 34, 4);

    // Cockpit glass
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(12, -2, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Camera pod & spotlight housing under nose
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(10, 11, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(12, 11, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Skids
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 13);
    ctx.lineTo(18, 13);
    ctx.moveTo(-8, 9);
    ctx.lineTo(-10, 13);
    ctx.moveTo(8, 9);
    ctx.lineTo(10, 13);
    ctx.stroke();

    // Spinning main rotor
    const rotorW = 34 + Math.sin(time * 52 + c.sweepPhase) * 22;
    ctx.fillStyle = '#334155';
    ctx.fillRect(-2, -14, 4, 4);
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-rotorW, -14);
    ctx.lineTo(rotorW, -14);
    ctx.stroke();

    // Blinking red/white strobe
    if (Math.floor(time * 6 + c.sweepPhase) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-43, -13, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // NEWS label (un-flip if dir === -1 so text is readable)
    ctx.save();
    ctx.scale(c.dir, 1);
    ctx.font = 'bold 8px "Rajdhani", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.fillText(c.label, -4 * c.dir, -1);
    ctx.restore();

    ctx.restore();
  }
}

function drawNepalFlag(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(x - 2, y, 4, 46);
  const wave = Math.sin(time * 7 + x * 0.05) * 4.5;

  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(x + 2, y);
  ctx.lineTo(x + 32 + wave, y + 15);
  ctx.lineTo(x + 15, y + 15);
  ctx.lineTo(x + 34 + wave, y + 30);
  ctx.lineTo(x + 2, y + 30);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(x + 4, y + 3);
  ctx.lineTo(x + 27 + wave, y + 14);
  ctx.lineTo(x + 12, y + 14);
  ctx.lineTo(x + 29 + wave, y + 27);
  ctx.lineTo(x + 4, y + 27);
  ctx.closePath();
  ctx.fill();

  // White Crescent Moon (upper triangle) & 12-ray Sun (lower triangle)
  ctx.fillStyle = '#ffffff';
  const moonX = x + 10 + wave * 0.25;
  const moonY = y + 11;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 2.7, 0, Math.PI, false);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(moonX, moonY + 0.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  const sunX = x + 11 + wave * 0.3;
  const sunY = y + 22;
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
