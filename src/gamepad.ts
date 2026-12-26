export type ControllerBrand = 'xbox' | 'playstation' | 'nintendo';
export type DeviceChoice = 'any' | 'keyboard' | 'gamepad0' | 'gamepad1' | 'gamepad2' | 'gamepad3';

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
  /** menus: yes / back. The bottom and right buttons, except on Nintendo pads where A (right) is yes and B is back */
  confirmPressed: boolean;
  backPressed: boolean;
  anyActive: boolean;
  /** an attack button (X / Square, B / Circle or RB) is being held: Stage 3-1 charge beam */
  fireHeld?: boolean;
}

const prevButtonState: Record<number, boolean[]> = {};
/** pads whose axis 9 has been seen resting at the POV-hat idle value (~1.29): only those read it as a hat. A plain
 * axis (a trigger resting at -1, say) there would otherwise hold a direction forever. */
const hatSeen: Record<number, boolean> = {};
/** radial stick deadzone (a worn stick drifting past a small square deadzone kept walking on its own) */
const STICK_DEAD = 0.42;
/** Per-pad result of the current frame: every caller in the same frame sees the same just-pressed edges
 * (menus + game loop both polling used to steal Start / button presses from each other). */
const frameCache: Record<number, { t: number; ts: number; res: GamepadInput }> = {};

/** USB vendor / product ids from the browser's gamepad id string (Chrome, Edge, Electron, Firefox, Safari). */
function parseVidPid(id: string): { vid: string; pid: string } | null {
  const chrome = /vendor:\s*([0-9a-f]{4}).*product:\s*([0-9a-f]{4})/i.exec(id);
  if (chrome) return { vid: chrome[1].toLowerCase(), pid: chrome[2].toLowerCase() };
  const ff = /^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i.exec(id);
  if (ff) return { vid: ff[1].toLowerCase().padStart(4, '0'), pid: ff[2].toLowerCase().padStart(4, '0') };
  return null;
}

/**
 * Human-readable hardware name for a controller, e.g. "Xbox Series X|S Controller", "PlayStation 5 DualSense",
 * "Nintendo Switch Pro Controller", "Generic Plug & Play Gamepad".
 * Note: on Windows every XInput pad reports itself as an Xbox 360 controller, so those read "Xbox Controller".
 */
export function controllerDisplayName(id: string): string {
  const vp = parseVidPid(id);
  const lower = id.toLowerCase();
  if (vp) {
    const { vid, pid } = vp;
    if (vid === '054c') {
      if (pid === '0ce6') return 'PlayStation 5 DualSense';
      if (pid === '0df2') return 'PlayStation 5 DualSense Edge';
      if (pid === '05c4' || pid === '09cc' || pid === '0ba0') return 'PlayStation 4 DualShock 4';
      if (pid === '0268') return 'PlayStation 3 DualShock 3';
      return 'PlayStation Controller';
    }
    if (vid === '045e') {
      if (pid === '028e' || pid === '028f' || pid === '0719') return 'Xbox 360 Controller';
      if (pid === '0b12' || pid === '0b13') return 'Xbox Series X|S Controller';
      if (pid === '02e3' || pid === '0b00' || pid === '0b05' || pid === '0b22') return 'Xbox Elite Controller';
      if (['02d1', '02dd', '02ea', '02e0', '02fd', '0b20', '0b21'].includes(pid)) return 'Xbox One Controller';
      return 'Xbox Controller';
    }
    if (vid === '057e') {
      if (pid === '2009') return 'Nintendo Switch Pro Controller';
      if (pid === '2069') return 'Nintendo Switch 2 Pro Controller';
      if (pid === '2006') return 'Nintendo Joy-Con (L)';
      if (pid === '2007') return 'Nintendo Joy-Con (R)';
      if (pid === '200e') return 'Nintendo Joy-Con Pair';
      return 'Nintendo Switch Controller';
    }
    if (vid === '2dc8') return '8BitDo Controller';
    if (vid === '0f0d') return 'HORI Controller';
    if (vid === '0e6f') return 'PDP Controller';
    if (vid === '24c6' || vid === '20d6') return 'PowerA Controller';
    if (vid === '046d') return 'Logitech Gamepad';
    if (vid === '28de') return 'Steam Controller';
    if (vid === '1532') return 'Razer Controller';
    if (vid === '0738') return 'Mad Catz Controller';
    if (vid === '2563' || vid === '0079' || vid === '0810' || vid === '0583' || vid === '11ff' || vid === '081f') {
      return 'Generic Plug & Play Gamepad';
    }
  }
  if (/dualsense/.test(lower)) return 'PlayStation 5 DualSense';
  if (/dualshock|ps4/.test(lower)) return 'PlayStation 4 DualShock 4';
  if (/sony|playstation|wireless controller/.test(lower)) return 'PlayStation Controller';
  if (/pro controller/.test(lower)) return 'Nintendo Switch Pro Controller';
  if (/joy-?con/.test(lower)) return 'Nintendo Joy-Con';
  if (/nintendo|switch/.test(lower)) return 'Nintendo Switch Controller';
  if (/xbox series|xbox wireless/.test(lower)) return 'Xbox Series X|S Controller';
  if (/xbox one/.test(lower)) return 'Xbox One Controller';
  if (/xinput|xbox 360/.test(lower)) return 'Xbox Controller';
  if (/xbox|microsoft/.test(lower)) return 'Xbox Controller';
  if (/8bitdo/.test(lower)) return '8BitDo Controller';
  if (/logitech/.test(lower)) return 'Logitech Gamepad';
  // Fall back to the device's own product name when it has one
  const own = id.replace(/\(.*?\)/g, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').trim();
  if (own && !/^(usb )?(gamepad|joystick|controller|standard gamepad)$/i.test(own) && own.length <= 32) return own;
  return 'Generic Plug & Play Gamepad';
}

/** Compact label for HUD cards (<= ~11 chars). */
export function controllerShortName(id: string): string {
  const n = controllerDisplayName(id);
  if (n.startsWith('PlayStation 5')) return 'DUALSENSE';
  if (n.startsWith('PlayStation 4')) return 'DUALSHOCK 4';
  if (n.startsWith('PlayStation 3')) return 'DUALSHOCK 3';
  if (n.startsWith('PlayStation')) return 'PLAYSTATION';
  if (n.startsWith('Xbox Series')) return 'XBOX SERIES';
  if (n.startsWith('Xbox One')) return 'XBOX ONE';
  if (n.startsWith('Xbox Elite')) return 'XBOX ELITE';
  if (n.startsWith('Xbox 360')) return 'XBOX 360';
  if (n.startsWith('Xbox')) return 'XBOX';
  if (n.includes('Joy-Con')) return 'JOY-CON';
  if (n.startsWith('Nintendo')) return n.includes('Pro') ? 'SWITCH PRO' : 'SWITCH';
  if (n.startsWith('Generic')) return 'GENERIC';
  return n.split(' ')[0].toUpperCase().slice(0, 11);
}

/** Hardware name of whatever is plugged into a pad slot right now (null = nothing connected). */
export function padHardwareName(index: number): string | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  const gp = navigator.getGamepads()[index];
  return gp && gp.connected ? controllerDisplayName(gp.id) : null;
}
export function padShortName(index: number): string | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  const gp = navigator.getGamepads()[index];
  return gp && gp.connected ? controllerShortName(gp.id) : null;
}

export function detectControllerBrand(id: string): ControllerBrand {
  if (/xbox|045e|microsoft|xinput/i.test(id)) {
    return 'xbox';
  }
  if (parseVidPid(id)?.vid === '057e' || /nintendo|joy-?con|switch|pro controller/i.test(id)) {
    return 'nintendo';
  }
  if (/sony|playstation|dualsense|dualshock|ps4|ps5|wireless controller|054c/i.test(id)) {
    return 'playstation';
  }
  return 'xbox';
}

/** HUD label for a pad brand. */
export function brandLabel(brand: ControllerBrand): string {
  return brand === 'playstation' ? 'PS' : brand === 'nintendo' ? 'SWITCH' : 'XBOX';
}

const NINTENDO_FLIP_KEY = 'nintendoFlipButtons';
let nintendoFlip: boolean | null = null;
/** Options > Controllers: a Nintendo pad whose A/B and X/Y still come out swapped can be flipped by hand */
export function getNintendoFlip(): boolean {
  if (nintendoFlip === null) {
    try {
      nintendoFlip = localStorage.getItem(NINTENDO_FLIP_KEY) === '1';
    } catch {
      nintendoFlip = false;
    }
  }
  return nintendoFlip;
}
export function setNintendoFlip(on: boolean): void {
  nintendoFlip = on;
  try {
    localStorage.setItem(NINTENDO_FLIP_KEY, on ? '1' : '0');
  } catch {
    // private mode: it lasts until the page closes
  }
}

/**
 * Nintendo pads into the standard places (0 bottom = B, 1 right = A, 2 left = Y, 3 top = X). Chrome, Edge and Electron
 * already do that. Unmapped, the pad's own report has the faces, shoulders, - and + in the right places, but Home and
 * Capture sit where the D-pad belongs (which is a hat axis there). Safari passes on Apple's names, and Apple's
 * "button A" is the one with the A printed on it, i.e. the right-hand one: both pairs come out swapped.
 */
function nintendoButtons(gp: Gamepad, raw: boolean[]): boolean[] {
  const std = raw.slice();
  if (gp.mapping !== 'standard' && raw.length < 17) {
    for (let i = 12; i < 17; i++) std[i] = false;
    std[16] = !!raw[12];
  }
  const safari = /extended gamepad$/i.test(gp.id.trim());
  if (safari !== getNintendoFlip()) {
    [std[0], std[1]] = [std[1], std[0]];
    [std[2], std[3]] = [std[3], std[2]];
  }
  return std;
}

export function getConnectedGamepads(): Array<{ index: number; id: string; brand: ControllerBrand; name: string }> {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
  const pads = navigator.getGamepads();
  const list: Array<{ index: number; id: string; brand: ControllerBrand; name: string }> = [];
  for (let i = 0; i < pads.length; i++) {
    const gp = pads[i];
    if (gp && gp.connected) {
      list.push({ index: i, id: gp.id, brand: detectControllerBrand(gp.id), name: controllerDisplayName(gp.id) });
    }
  }
  return list;
}

/**
 * Re-order the buttons of an Xbox pad the browser did NOT map to the W3C standard layout into standard indices.
 * A Series X|S / One pad over Bluetooth seen as a raw HID device (the Windows exe, some Chromium builds) reports
 * A=0 B=1 X=3 Y=4 LB=6 RB=7 View=10 Menu=11 Guide=12 LS=13 RS=14, D-pad on a hat axis; read as standard, X fired
 * the Y action, Y did nothing and Menu could not pause.
 */
function toStandardButtons(gp: Gamepad, raw: boolean[]): boolean[] {
  if (detectControllerBrand(gp.id) === 'nintendo') return nintendoButtons(gp, raw);
  if (gp.mapping === 'standard' || !/xbox|045e|microsoft/i.test(gp.id) || raw.length < 12) return raw;
  const b = (i: number) => !!raw[i];
  const std: boolean[] = new Array(17).fill(false);
  std[0] = b(0); // A
  std[1] = b(1); // B
  std[2] = b(3); // X
  std[3] = b(4); // Y
  std[4] = b(6); // LB
  std[5] = b(7); // RB
  std[6] = b(8); // LT (when exposed as a button)
  std[7] = b(9); // RT
  std[8] = b(10); // View
  std[9] = b(11); // Menu
  std[10] = b(13); // LS
  std[11] = b(14); // RS
  std[16] = b(12); // Guide
  return std;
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
    confirmPressed: false,
    backPressed: false,
    anyActive: false,
  };
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return empty;
  const gp = navigator.getGamepads()[index];
  if (!gp || !gp.connected) {
    delete prevButtonState[index];
    delete frameCache[index];
    delete hatSeen[index];
    return empty;
  }
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cached = frameCache[index];
  if (cached && nowMs - cached.t < 4) return cached.res; // same frame: identical edges for every caller

  const prev = prevButtonState[index] ?? [];
  const raw = gp.buttons.map((b) => Boolean(b && (b.pressed || b.value > 0.5)));
  const cur = toStandardButtons(gp, raw);
  const justPressed = (btnIdx: number): boolean => Boolean(cur[btnIdx] && !prev[btnIdx]);
  prevButtonState[index] = cur;

  const axX = gp.axes[0] ?? 0;
  const axY = gp.axes[1] ?? 0;
  let mx = 0;
  let mz = 0;
  if (Math.hypot(axX, axY) > STICK_DEAD) {
    // 8-way: a component counts once it carries a fair share of the push (diagonals at ~45 deg read both)
    const ax = Math.abs(axX);
    const ay = Math.abs(axY);
    const m = Math.max(ax, ay);
    if (ax > m * 0.45) mx = axX > 0 ? 1 : -1;
    if (ay > m * 0.45) mz = axY > 0 ? 1 : -1;
  }

  // D-Pad (standard mapping: 12=Up, 13=Down, 14=Left, 15=Right)
  if (cur[14]) mx = -1;
  if (cur[15]) mx = 1;
  if (cur[12]) mz = -1;
  if (cur[13]) mz = 1;

  // Fallback POV hat switch (common on non-standard macOS/USB controllers on axis 9)
  if (gp.mapping !== 'standard' && gp.axes.length > 9 && (gp.axes[9] ?? 0) > 1.1) hatSeen[index] = true;
  if (hatSeen[index] && gp.mapping !== 'standard' && gp.axes.length > 9 && !cur[12] && !cur[13] && !cur[14] && !cur[15]) {
    const hat = gp.axes[9];
    if (hat >= -1.05 && hat <= 1.05) {
      if (hat < -0.75 || hat > 0.75) mz = -1;
      if (hat > -0.75 && hat < -0.1) mx = 1;
      if (hat > -0.25 && hat < 0.4) mz = 1;
      if (hat > 0.3 && hat < 0.9) mx = -1;
    }
  }

  const brand = detectControllerBrand(gp.id);
  const punchPressed = justPressed(2); // Xbox X / PS Square / Switch Y
  const kickPressed = justPressed(3);  // Xbox Y / PS Triangle / Switch X
  const jumpPressed = justPressed(0);  // Xbox A / PS Cross / Switch B
  const specialPressed = justPressed(1) || justPressed(5); // Xbox B / PS Circle / Switch A / RB
  const startPressed = justPressed(9) || justPressed(16); // Menu / Options / + / Guide
  const nintendo = brand === 'nintendo';
  const confirmPressed = nintendo ? justPressed(1) : jumpPressed;
  const backPressed = nintendo ? jumpPressed || justPressed(5) : specialPressed;

  const anyBtn = cur.some(Boolean);
  const anyActive = anyBtn || mx !== 0 || mz !== 0;

  const res: GamepadInput = {
    connected: true,
    brand,
    name: controllerDisplayName(gp.id),
    mx,
    mz,
    punchPressed,
    kickPressed,
    jumpPressed,
    specialPressed,
    startPressed,
    confirmPressed,
    backPressed,
    anyActive,
    fireHeld: Boolean(cur[2] || cur[1] || cur[5]),
  };
  frameCache[index] = { t: nowMs, ts: gp.timestamp, res };
  return res;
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

  // the Pro Controller's four buttons are all black: white letters, by their place on the pad
  const switchMap: Record<typeof action, { bg: string; label: string }> = {
    punch: { bg: '#27272a', label: 'Y' },
    kick: { bg: '#27272a', label: 'X' },
    jump: { bg: '#27272a', label: 'B' },
    special: { bg: '#27272a', label: 'A' },
  };

  const cfg = (brand === 'playstation' ? psMap : brand === 'nintendo' ? switchMap : xboxMap)[action];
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
