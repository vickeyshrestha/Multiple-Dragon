export type ControllerBrand = 'xbox' | 'playstation';
export type DeviceChoice = 'any' | 'keyboard' | 'keyboard2' | 'gamepad0' | 'gamepad1' | 'gamepad2' | 'gamepad3';

export interface GamepadInput {
  connected: boolean;
  brand: ControllerBrand;
  name: string;
  mx: number;
  mz: number;
  punchPressed: boolean;
  kickPressed: boolean;
  jumpPressed: boolean;
  specialPressed: boolean;
  startPressed: boolean;
  anyActive: boolean;
}

const prevButtonState: Record<number, boolean[]> = {};

export function detectControllerBrand(id: string): ControllerBrand {
  if (/xbox|045e|microsoft|xinput/i.test(id)) {
    return 'xbox';
  }
  if (/sony|playstation|dualsense|dualshock|ps4|ps5|wireless controller|054c/i.test(id)) {
    return 'playstation';
  }
  return 'xbox';
}

export function getConnectedGamepads(): Array<{ index: number; id: string; brand: ControllerBrand }> {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
  const pads = navigator.getGamepads();
  const list: Array<{ index: number; id: string; brand: ControllerBrand }> = [];
  for (let i = 0; i < pads.length; i++) {
    const gp = pads[i];
    if (gp && gp.connected) {
      list.push({ index: i, id: gp.id, brand: detectControllerBrand(gp.id) });
    }
  }
  return list;
}

export function pollGamepad(index: number): GamepadInput {
  const empty: GamepadInput = {
    connected: false,
    brand: 'xbox',
    name: '',
    mx: 0,
    mz: 0,
    punchPressed: false,
    kickPressed: false,
    jumpPressed: false,
    specialPressed: false,
    startPressed: false,
    anyActive: false,
  };
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return empty;
  const gp = navigator.getGamepads()[index];
  if (!gp || !gp.connected) {
    delete prevButtonState[index];
    return empty;
  }

  const prev = prevButtonState[index] ?? [];
  const cur = gp.buttons.map((b) => Boolean(b && (b.pressed || b.value > 0.5)));
  const justPressed = (btnIdx: number): boolean => Boolean(cur[btnIdx] && !prev[btnIdx]);
  prevButtonState[index] = cur;

  const axX = gp.axes[0] ?? 0;
  const axY = gp.axes[1] ?? 0;
  let mx = Math.abs(axX) > 0.28 ? (axX > 0 ? 1 : -1) : 0;
  let mz = Math.abs(axY) > 0.28 ? (axY > 0 ? 1 : -1) : 0;

  // D-Pad (standard mapping: 12=Up, 13=Down, 14=Left, 15=Right)
  if (cur[14]) mx = -1;
  if (cur[15]) mx = 1;
  if (cur[12]) mz = -1;
  if (cur[13]) mz = 1;

  // Fallback POV hat switch (common on non-standard macOS/USB controllers on axis 9)
  if (gp.mapping !== 'standard' && gp.axes.length > 9 && !cur[12] && !cur[13] && !cur[14] && !cur[15]) {
    const hat = gp.axes[9];
    if (hat >= -1.05 && hat <= 1.05) {
      if (hat < -0.75 || hat > 0.75) mz = -1;
      if (hat > -0.75 && hat < -0.1) mx = 1;
      if (hat > -0.25 && hat < 0.4) mz = 1;
      if (hat > 0.3 && hat < 0.9) mx = -1;
    }
  }

  const punchPressed = justPressed(2); // Xbox X / PS Square
  const kickPressed = justPressed(3);  // Xbox Y / PS Triangle
  const jumpPressed = justPressed(0);  // Xbox A / PS Cross
  const specialPressed = justPressed(1) || justPressed(5); // Xbox B / PS Circle / RB
  const startPressed = justPressed(9) || justPressed(16); // Menu / Options / Guide

  const anyBtn = cur.some(Boolean);
  const anyActive = anyBtn || mx !== 0 || mz !== 0;

  return {
    connected: true,
    brand: detectControllerBrand(gp.id),
    name: gp.id,
    mx,
    mz,
    punchPressed,
    kickPressed,
    jumpPressed,
    specialPressed,
    startPressed,
    anyActive,
  };
}

export function drawGamepadButtonIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  brand: ControllerBrand,
  action: 'punch' | 'kick' | 'jump' | 'special',
  radius = 8
): void {
  const xboxMap: Record<typeof action, { bg: string; label: string }> = {
    punch: { bg: '#2563eb', label: 'X' },
    kick: { bg: '#eab308', label: 'Y' },
    jump: { bg: '#16a34a', label: 'A' },
    special: { bg: '#dc2626', label: 'B' },
  };
  const psMap: Record<typeof action, { bg: string; label: string }> = {
    punch: { bg: '#ec4899', label: '□' },
    kick: { bg: '#10b981', label: '△' },
    jump: { bg: '#3b82f6', label: '✕' },
    special: { bg: '#ef4444', label: '○' },
  };

  const cfg = brand === 'playstation' ? psMap[action] : xboxMap[action];
  ctx.save();
  ctx.fillStyle = brand === 'playstation' ? '#1e293b' : cfg.bg;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = brand === 'playstation' ? cfg.bg : '#f8fafc';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = brand === 'playstation' ? cfg.bg : '#ffffff';
  ctx.font = `bold ${Math.round(radius * 1.2)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.label, x, y + 0.5);
  ctx.restore();
}

export function vibrateGamepad(index: number, strongMagnitude: number, weakMagnitude: number, durationMs: number): void {
  try {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const gp = navigator.getGamepads()[index];
    const actuator = (
      gp as Gamepad & {
        vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown> };
      }
    )?.vibrationActuator;
    if (actuator && typeof actuator.playEffect === 'function') {
      void actuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: Math.max(20, Math.round(durationMs)),
        weakMagnitude: Math.max(0, Math.min(1, weakMagnitude)),
        strongMagnitude: Math.max(0, Math.min(1, strongMagnitude)),
      });
    }
  } catch {
    // Ignore unsupported haptic actuator errors
  }
}
