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
  const bx = 1130 - cameraX;
  if (bx > viewW + 120 || bx + 360 < -120) return;

  const bw = 340;
  const sideW = 46; // 3D side perspective depth
  const groundY = laneTop + 18;
  const topY = 18;
  const bh = groundY - topY;

  ctx.save();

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
  ctx.fillStyle = facadeGrad;
  ctx.fillRect(bx, topY, bw, bh);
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
  const doorW = 116;
  const doorH = 118;
  const doorX = bx + bw / 2 - doorW / 2;
  const doorY = groundY - doorH;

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

  // Upward arrow indicator above elevator
  ctx.fillStyle = doorOpen > 0.5 ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.moveTo(doorX + doorW / 2, doorY - 14);
  ctx.lineTo(doorX + doorW / 2 - 7, doorY - 4);
  ctx.lineTo(doorX + doorW / 2 + 7, doorY - 4);
  ctx.closePath();
  ctx.fill();

  if (showEnterPrompt && Math.floor(elapsed * 3) % 2 === 0) {
    ctx.save();
    ctx.font = 'bold 11px "Press Start 2P", monospace';
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 4;
    ctx.textAlign = 'center';
    const px = doorX + doorW / 2;
    const py = doorY - 30;
    ctx.strokeText('ENTER ELEVATOR ➔', px, py);
    ctx.fillText('ENTER ELEVATOR ➔', px, py);
    ctx.restore();
  }

  // Sidewalk apron to street
  ctx.fillStyle = '#334155';
  ctx.fillRect(bx - sideW, groundY, bw + sideW, Math.max(0, Math.min(14, laneBottom - groundY)));
  ctx.restore();
}

export function renderStage3Elevator(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  laneBottom: number,
  floorNum: number,
  rideDist: number,
  doorOpen: number,
  isAscending: boolean,
  bgNightImg?: HTMLImageElement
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

  // Night sky + Pokhara lights in shaft background
  if (bgNightImg) {
    const parallaxY = (rideDist * 0.12) % 120;
    ctx.globalAlpha = 0.72;
    ctx.drawImage(bgNightImg, winX, winY - 40 + parallaxY * 0.25, winW, winH + 90);
    ctx.globalAlpha = 1;
  } else {
    const sky = ctx.createLinearGradient(0, winY, 0, winY + winH);
    sky.addColorStop(0, '#020617');
    sky.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = sky;
    ctx.fillRect(winX, winY, winW, winH);
  }

  // Passing steel shaft girders & floor lights rushing DOWNWARD as elevator goes UP
  const beamSpacing = 135;
  const offset = rideDist % beamSpacing;
  for (let by = winY - beamSpacing + offset; by < winY + winH + beamSpacing; by += beamSpacing) {
    // 3D steel girder beam
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(winX, by, winW, 18);
    ctx.fillStyle = '#475569';
    ctx.fillRect(winX, by, winW, 4);
    // Warm floor strip lights
    ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
    for (let lx = winX + 35; lx < winX + winW - 35; lx += 95) {
      ctx.fillRect(lx, by + 6, 44, 5);
    }
  }

  // Vertical glass mullions
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.33, winY);
  ctx.lineTo(winX + winW * 0.33, winY + winH);
  ctx.moveTo(winX + winW * 0.67, winY);
  ctx.lineTo(winX + winW * 0.67, winY + winH);
  ctx.stroke();

  // If doors are opening at rooftop, show warm doorway reveal
  if (doorOpen > 0.02) {
    const half = (winW * 0.5) * (1 - doorOpen);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(winX, winY, half, winH);
    ctx.fillRect(winX + winW - half, winY, half, winH);
  }
  ctx.restore();

  // 3D Left & Right Angled Brushed-Steel / Mahogany Cabin Walls
  const leftWallGrad = ctx.createLinearGradient(0, 0, winX, 0);
  leftWallGrad.addColorStop(0, '#1e293b');
  leftWallGrad.addColorStop(0.6, '#334155');
  leftWallGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = leftWallGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(winX, winY);
  ctx.lineTo(winX, laneTop + 10);
  ctx.lineTo(0, laneBottom);
  ctx.closePath();
  ctx.fill();

  const rightWallGrad = ctx.createLinearGradient(winX + winW, 0, viewW, 0);
  rightWallGrad.addColorStop(0, '#0f172a');
  rightWallGrad.addColorStop(0.4, '#334155');
  rightWallGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = rightWallGrad;
  ctx.beginPath();
  ctx.moveTo(viewW, 0);
  ctx.lineTo(winX + winW, winY);
  ctx.lineTo(winX + winW, laneTop + 10);
  ctx.lineTo(viewW, laneBottom);
  ctx.closePath();
  ctx.fill();

  // Brass / Mahogany Wall Panels & Chrome Handrails
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 3;
  ctx.strokeRect(winX, winY, winW, winH);

  // Top Ceiling Header + Digital Floor Indicator
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, viewW, winY);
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

  // 3D Perspective Elevator Floor (polished dark marble + brass trim)
  const floorGrad = ctx.createLinearGradient(0, laneTop, 0, viewH);
  floorGrad.addColorStop(0, '#1e293b');
  floorGrad.addColorStop(0.5, '#334155');
  floorGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, laneTop, viewW, viewH - laneTop);

  // 3D Perspective Floor Grid Lines
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 8; i++) {
    const topX = winX + (winW * i) / 8;
    const botX = (viewW * i) / 8;
    ctx.beginPath();
    ctx.moveTo(topX, laneTop);
    ctx.lineTo(botX, viewH);
    ctx.stroke();
  }
  for (let r = 1; r <= 4; r++) {
    const fy = laneTop + ((viewH - laneTop) * (r * r)) / 16;
    ctx.beginPath();
    ctx.moveTo(0, fy);
    ctx.lineTo(viewW, fy);
    ctx.stroke();
  }

  // Chrome handrails along back & sides
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(18, laneBottom - 44);
  ctx.lineTo(winX + 8, laneTop - 26);
  ctx.lineTo(winX + winW - 8, laneTop - 26);
  ctx.lineTo(viewW - 18, laneBottom - 44);
  ctx.stroke();

  ctx.restore();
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
    const parallaxX = Math.max(0, (cameraX - 3400) * 0.18);
    const drawW = viewW + 180;
    const drawH = laneTop + 95;
    ctx.drawImage(bgNightImg, -parallaxX, 0, drawW, drawH);
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, laneTop);
    sky.addColorStop(0, '#020617');
    sky.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, laneTop);
  }

  // Subtle animated twinkling stars layered gently in upper clear night sky
  for (let i = 0; i < 28; i++) {
    const sx = ((i * 197 + 43) % viewW);
    const sy = ((i * 73 + 17) % Math.max(40, laneTop * 0.42));
    const alpha = 0.25 + 0.65 * Math.abs(Math.sin(elapsed * 1.8 + i * 1.3));
    ctx.fillStyle = `rgba(255, 255, 240, ${alpha.toFixed(2)})`;
    ctx.fillRect(sx, sy, 2, 2);
  }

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
