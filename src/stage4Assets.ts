export interface ChitwanRhino {
  id: string;
  x: number;
  z: number;
  facing: 1 | -1;
  state: 'docile' | 'charging' | 'cooldown';
  timer: number;
  patrolDir: 1 | -1;
  animTime: number;
}

export function renderChitwanStage(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  elapsed: number,
  viewW: number,
  viewH: number,
  laneTop: number,
  laneBottom: number
): void {
  ctx.save();

  // 1. Sunny Hot Daytime Sky
  const sky = ctx.createLinearGradient(0, 0, 0, laneTop);
  sky.addColorStop(0, '#0284c7');
  sky.addColorStop(0.55, '#38bdf8');
  sky.addColorStop(0.85, '#fde68a');
  sky.addColorStop(1, '#fb923c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, laneTop);

  // Blazing Sun + Heat Halo
  const sunX = viewW * 0.78 - cameraX * 0.04;
  const sunY = Math.max(46, laneTop * 0.24);
  const haloR = 86 + Math.sin(elapsed * 2.5) * 6;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, haloR);
  sunGrad.addColorStop(0, '#ffffff');
  sunGrad.addColorStop(0.28, '#fef08a');
  sunGrad.addColorStop(0.6, 'rgba(251, 191, 36, 0.35)');
  sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle diagonal sunbeams
  ctx.fillStyle = 'rgba(254, 249, 195, 0.07)';
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    ctx.moveTo(sunX - 20 + b * 24, sunY);
    ctx.lineTo(sunX - 260 + b * 140, laneTop);
    ctx.lineTo(sunX - 180 + b * 140, laneTop);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Distant Churia Hills & Rapti River
  const hillBase = laneTop - 32;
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

  // Glistening Rapti River strip
  const riverGrad = ctx.createLinearGradient(0, hillBase, 0, laneTop - 10);
  riverGrad.addColorStop(0, '#0ea5e9');
  riverGrad.addColorStop(1, '#0284c7');
  ctx.fillStyle = riverGrad;
  ctx.fillRect(0, hillBase, viewW, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  for (let rx = -((cameraX * 0.3) % 90); rx < viewW; rx += 90) {
    const shimmer = 14 + Math.sin(elapsed * 4 + rx * 0.05) * 6;
    ctx.fillRect(rx, hillBase + 8, shimmer, 2);
  }

  // 3. Chitwan Safari Lodges, Tharu Huts, Jungle Palms, Wildlife & Cheering NPCs
  const segW = 460;
  const startSeg = Math.floor(cameraX / segW) - 1;
  const endSeg = startSeg + Math.ceil(viewW / segW) + 3;

  for (let s = startSeg; s <= endSeg; s++) {
    const sx = s * segW - cameraX;

    // Jungle Sal / Palm tree
    const treeX = sx + 60;
    ctx.fillStyle = '#78350f';
    ctx.fillRect(treeX - 7, laneTop - 135, 14, 135);
    const sway = Math.sin(elapsed * 2.2 + s) * 4;
    ctx.fillStyle = '#15803d';
    for (let f = 0; f < 5; f++) {
      const ang = -Math.PI + (f / 4) * Math.PI + sway * 0.01;
      ctx.beginPath();
      ctx.ellipse(treeX + Math.cos(ang) * 28, laneTop - 135 + Math.sin(ang) * 14, 34, 10, ang * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tharu Safari Hut / Chitwan Lodge (alternating)
    if (s % 2 === 0) {
      const hx = sx + 145;
      const hw = 180;
      const hy = laneTop - 92;
      // Mud-plaster wall
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(hx, hy + 28, hw, 64);
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx, hy + 28, hw, 64);
      // Thatched roof
      ctx.fillStyle = '#a16207';
      ctx.beginPath();
      ctx.moveTo(hx - 16, hy + 32);
      ctx.lineTo(hx + hw / 2, hy - 8);
      ctx.lineTo(hx + hw + 16, hy + 32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#713f12';
      ctx.stroke();

      // Chitwan National Park / Sauraha Sign
      ctx.fillStyle = '#14532d';
      ctx.fillRect(hx + 22, hy + 38, hw - 44, 22);
      ctx.strokeStyle = '#facc15';
      ctx.strokeRect(hx + 22, hy + 38, hw - 44, 22);
      ctx.font = 'bold 8px "Press Start 2P", monospace';
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(s === 0 ? 'CHITWAN PARK' : 'SAURAHA SAFARI', hx + hw / 2, hy + 53);
    } else {
      // Yellow Diamond "RHINO CROSSING" Sign + Background Elephant
      const signX = sx + 170;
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

      // Background Elephant silhouette near river
      const ex = sx + 285;
      const ey = laneTop - 36;
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 32, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 26, ey - 8, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(ex - 20, ey + 12, 10, 22);
      ctx.fillRect(ex + 8, ey + 12, 10, 22);
      // Trunk waving
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ex + 36, ey - 6);
      ctx.quadraticCurveTo(ex + 46, ey + 8 + Math.sin(elapsed * 3 + s) * 5, ex + 38, ey + 18);
      ctx.stroke();
    }

    // Spotted Deer / Peacock & Roadside Chitwan NPCs cheering!
    const npcX = sx + 380;
    const npcY = laneTop - 6;
    const waveArm = Math.sin(elapsed * 7 + s) * 6;
    // NPC body
    ctx.fillStyle = s % 2 === 0 ? '#ea580c' : '#0d9488';
    ctx.fillRect(npcX - 8, npcY - 34, 16, 22);
    // NPC legs
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(npcX - 7, npcY - 12, 5, 12);
    ctx.fillRect(npcX + 2, npcY - 12, 5, 12);
    // NPC head
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(npcX, npcY - 42, 7, 0, Math.PI * 2);
    ctx.fill();
    // Waving arm
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(npcX + 7, npcY - 30);
    ctx.lineTo(npcX + 16, npcY - 42 + waveArm);
    ctx.stroke();
  }

  // Wooden Safari Fence along laneTop
  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, laneTop - 16, viewW, 5);
  ctx.fillRect(0, laneTop - 6, viewW, 4);
  for (let fx = -((cameraX) % 70); fx < viewW; fx += 70) {
    ctx.fillRect(fx, laneTop - 22, 6, 22);
  }

  // 4. Sunny Hot Chitwan Safari Road (laneTop .. viewH)
  const roadGrad = ctx.createLinearGradient(0, laneTop, 0, viewH);
  roadGrad.addColorStop(0, '#d97706');
  roadGrad.addColorStop(0.25, '#92400e');
  roadGrad.addColorStop(0.7, '#78350f');
  roadGrad.addColorStop(1, '#451a03');
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, laneTop, viewW, viewH - laneTop);

  // Dusty sunlit pebbles & tire tracks
  ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
  for (let px = -((cameraX) % 130); px < viewW; px += 130) {
    ctx.fillRect(px + 20, laneTop + 34, 44, 3);
    ctx.fillRect(px + 75, laneBottom - 26, 36, 3);
  }

  // Heat-shimmer sun glare overlay
  ctx.fillStyle = `rgba(253, 224, 71, ${(0.04 + Math.sin(elapsed * 5) * 0.02).toFixed(3)})`;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.restore();
}

export function drawChitwanRhino(
  ctx: CanvasRenderingContext2D,
  rhino: ChitwanRhino,
  cameraX: number,
  elapsed: number,
  ds: number
): void {
  const rx = rhino.x - cameraX;
  const ry = rhino.z;
  const isCharging = rhino.state === 'charging';
  const step = isCharging ? Math.sin(elapsed * 22) * 8 : Math.sin(elapsed * 5) * 3;

  ctx.save();
  ctx.translate(rx, ry);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 58 * ds, 14 * ds, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(rhino.facing * ds, ds);

  // Dust kick when charging
  if (isCharging) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
    for (let d = 0; d < 3; d++) {
      ctx.beginPath();
      ctx.arc(-52 - d * 16 - ((elapsed * 90) % 18), -6 - d * 5, 8 + d * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Back legs
  ctx.fillStyle = '#334155';
  ctx.fillRect(-34 - step, -24, 14, 24);
  ctx.fillRect(18 + step, -24, 14, 24);

  // Heavy armored rhino torso (One-Horned Chitwan Rhino plates)
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(0, -38, 52, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Armor fold lines
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, -64);
  ctx.quadraticCurveTo(-18, -38, -10, -14);
  ctx.moveTo(20, -62);
  ctx.quadraticCurveTo(16, -38, 22, -16);
  ctx.stroke();

  // Front legs
  ctx.fillStyle = '#475569';
  ctx.fillRect(-26 + step, -22, 14, 22);
  ctx.fillRect(24 - step, -22, 14, 22);

  // Rhino head (lowered when charging!)
  ctx.save();
  ctx.translate(46, isCharging ? -28 : -38);
  ctx.rotate(isCharging ? 0.25 : 0);
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(10, 0, 22, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Iconic Single Horn!
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(20, -6);
  ctx.lineTo(36, -24);
  ctx.lineTo(29, -3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Eye (red when charging!)
  ctx.fillStyle = isCharging ? '#ef4444' : '#0f172a';
  ctx.beginPath();
  ctx.arc(10, -5, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();

  // Warning / Docile indicator
  if (isCharging) {
    ctx.save();
    ctx.font = 'bold 11px "Press Start 2P", monospace';
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    ctx.textAlign = 'center';
    ctx.strokeText('! RHINO CHARGE !', rx, ry - 82 * ds);
    ctx.fillText('! RHINO CHARGE !', rx, ry - 82 * ds);
    ctx.restore();
  }
}

export function renderChitwanEpilogue(
  ctx: CanvasRenderingContext2D,
  t: number,
  viewW: number,
  viewH: number,
  ufoImg?: HTMLImageElement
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
    if (ufoImg) {
      const uw = 210 * uScale;
      const uh = (ufoImg.height / ufoImg.width) * uw;
      ctx.drawImage(ufoImg, ux - uw / 2, uy - uh / 2, uw, uh);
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

  // Closing Epilogue Captions
  ctx.textAlign = 'center';
  if (t >= 1.0 && t < 11.0) {
    ctx.font = 'bold 12px "Press Start 2P", monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('THE VISITORS DEPART CHITWAN FOR THE MOON...', viewW / 2, 46);
  } else if (t >= 11.5) {
    ctx.font = 'bold 15px "Press Start 2P", monospace';
    ctx.fillStyle = '#fde047';
    ctx.fillText('VICKEY DAI IS TRAINING TO JOIN THE DRAGONS SOON!', viewW / 2, viewH * 0.45);
    ctx.font = 'bold 11px "Press Start 2P", monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('EPILOGUE COMPLETE — ROLLING CREDITS...', viewW / 2, viewH * 0.53);
  }

  ctx.restore();
}
