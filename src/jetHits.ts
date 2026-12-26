/**
 * Hit shapes of the jet stages, measured from the pictures: what you see touching is what hits.
 * Everything is a few capsules (a line with a thickness). Jets: fuselage, wings, tail. Enemies: body and wings, turning
 * with the picture. Bullets: the line they flew this frame, so a fast one cannot jump over a wing between two frames.
 * The shapes sit just inside the outline, so a miss by a hair is still a miss.
 */
import type { SquadKind } from './enemySquad3d';

export type View = 'top' | 'side';
/** x0, y0, x1, y1, radius */
export type Capsule = readonly [number, number, number, number, number];
export interface HitJet { x: number; y: number; vx: number; vy: number; bank?: number }

/** the jet's size on screen (px at scale 1), as the stages draw it */
export const JET_SIZE: Record<View, number> = { top: 104, side: 150 };

// in units of that size; top: nose up, side: nose right
const JET: Record<View, Capsule[]> = {
  top: [
    [0, -0.36, 0, 0.4, 0.07], // nose to tail
    [-0.34, 0.17, 0.34, 0.17, 0.05], // wings
    [0, -0.02, -0.31, 0.13, 0.045], // their swept front edges
    [0, -0.02, 0.31, 0.13, 0.045],
    [-0.19, 0.33, 0.19, 0.33, 0.045], // tailplane
  ],
  side: [
    [-0.31, 0.03, 0.42, 0.07, 0.045],
    [-0.29, -0.06, -0.12, 0.03, 0.04], // fins
    [-0.2, 0.1, 0.08, 0.09, 0.04], // intakes
  ],
};

/** the original enemies, in units of their drawn width (nose down / nose left) */
const SPRITE: Record<string, Capsule[]> = {
  drone: [[0, -0.33, 0, 0.18, 0.14], [-0.41, -0.2, 0.41, -0.2, 0.07], [0, 0.2, 0, 0.46, 0.04]],
  interceptor: [[0, -0.5, 0, 0.3, 0.13], [-0.38, -0.04, 0.38, -0.04, 0.1], [0, 0.3, 0, 0.62, 0.04]],
  gunship: [[-0.22, -0.36, -0.22, 0.36, 0.2], [0.22, -0.36, 0.22, 0.36, 0.2]],
  carrier: [[0, 0, 0, 0, 0.42]],
  scout: [[-0.42, 0, 0.42, 0.03, 0.055], [-0.1, 0, 0.06, 0, 0.18], [-0.22, -0.07, 0.1, 0, 0.1]],
  needle: [[-0.4, 0, 0.42, 0, 0.045], [-0.22, -0.27, -0.22, 0.27, 0.07], [-0.1, 0, -0.04, 0, 0.18]],
  sidegunship: [[-0.3, -0.1, 0.12, 0, 0.17], [-0.1, 0.1, 0.12, 0.05, 0.17], [0.15, 0.05, 0.42, 0.1, 0.08]],
  saucer: [[0, 0, 0, 0, 0.3]],
};
/** the 3D aircraft, in units of their length (nose down / nose left) */
const CRAFT: Record<View, Record<SquadKind, Capsule[]>> = {
  top: {
    drone: [[-0.38, -0.36, 0.38, 0.36, 0.08], [0.38, -0.36, -0.38, 0.36, 0.08], [0, 0, 0, 0, 0.2]],
    mirage: [[0, -0.44, 0, 0.4, 0.045], [-0.24, -0.23, 0.24, -0.23, 0.055], [-0.13, -0.1, 0.13, -0.1, 0.055]],
    mig: [[0, -0.4, 0, 0.35, 0.065], [-0.3, -0.27, 0.3, -0.27, 0.055], [-0.14, -0.1, 0.14, -0.1, 0.06]],
    skyraider: [[0, -0.42, 0, 0.44, 0.045], [-0.58, 0.19, 0.58, 0.19, 0.065], [-0.2, -0.33, 0.2, -0.33, 0.04]],
    apache: [[0, -0.42, 0, 0.42, 0.065], [-0.16, 0.15, 0.16, 0.15, 0.05]],
  },
  side: {
    drone: [[-0.4, -0.32, 0.4, -0.32, 0.08], [0, 0, 0, 0, 0.22]],
    mirage: [[-0.4, 0.1, 0.42, 0.06, 0.045], [0.24, 0, 0.4, -0.1, 0.045]],
    mig: [[-0.36, 0.05, 0.44, 0.03, 0.045], [0.18, -0.04, 0.38, -0.09, 0.04]],
    skyraider: [[-0.43, 0.03, 0.42, 0.02, 0.065], [-0.3, 0.1, 0.05, 0.14, 0.07]],
    apache: [[-0.4, 0, 0.42, 0.02, 0.065], [-0.26, 0.03, 0.08, 0, 0.1]],
  },
};

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** `list` turned by `rot`, sized and moved to its place on screen; `flat` squeezes it sideways (a banked wing) */
function place(list: readonly Capsule[], x: number, y: number, size: number, rot: number, flat = 1): Capsule[] {
  const c = Math.cos(rot) * size;
  const s = Math.sin(rot) * size;
  return list.map(([a, b, d, e, r]) => [x + a * flat * c - b * s, y + a * flat * s + b * c, x + d * flat * c - e * s, y + d * flat * s + e * c, r * size] as const);
}

/** the jet's shape on screen */
export function jetShape(view: View, p: HitJet, u: number): Capsule[] {
  if (view === 'top') return place(JET.top, p.x, p.y, JET_SIZE.top * u, 0, Math.max(0.5, Math.cos(p.bank ?? 0)));
  return place(JET.side, p.x, p.y, JET_SIZE.side * u, clamp(p.vy * 0.0012, -0.35, 0.35)); // nose up when climbing
}

/** an original enemy: `width` = as drawn, `rot` = how it is turned */
export function spriteShape(view: View, type: string, x: number, y: number, width: number, rot: number): Capsule[] {
  return place(SPRITE[view === 'side' && type === 'gunship' ? 'sidegunship' : type], x, y, width, rot);
}

/** a 3D aircraft (its attitude as drawn) */
export function craftShape(view: View, it: { kind: SquadKind; x: number; y: number; size: number; heading: number; bank: number }): Capsule[] {
  const flat = view === 'top' ? Math.max(0.35, Math.abs(Math.cos(it.bank))) : 1;
  return place(CRAFT[view][it.kind], it.x, it.y, it.size, it.heading - (view === 'top' ? Math.PI / 2 : Math.PI), flat);
}

function pointSeg(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = dx * dx + dy * dy;
  const t = l > 0 ? clamp(((px - x0) * dx + (py - y0) * dy) / l, 0, 1) : 0;
  return (px - x0 - dx * t) ** 2 + (py - y0 - dy * t) ** 2;
}

/** do two capsules touch (`pad` = extra room) */
export function touches(a: Capsule, b: Capsule, pad = 0): boolean {
  const r = a[4] + b[4] + pad;
  if (r <= 0) return false;
  // the two lines cross
  const side = (x0: number, y0: number, x1: number, y1: number, x: number, y: number) => (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0);
  if (
    side(a[0], a[1], a[2], a[3], b[0], b[1]) * side(a[0], a[1], a[2], a[3], b[2], b[3]) < 0 &&
    side(b[0], b[1], b[2], b[3], a[0], a[1]) * side(b[0], b[1], b[2], b[3], a[2], a[3]) < 0
  )
    return true;
  return (
    Math.min(
      pointSeg(a[0], a[1], b[0], b[1], b[2], b[3]),
      pointSeg(a[2], a[3], b[0], b[1], b[2], b[3]),
      pointSeg(b[0], b[1], a[0], a[1], a[2], a[3]),
      pointSeg(b[2], b[3], a[0], a[1], a[2], a[3])
    ) <
    r * r
  );
}
export function shapesTouch(a: readonly Capsule[], b: readonly Capsule[], pad = 0): boolean {
  for (const p of a) for (const q of b) if (touches(p, q, pad)) return true;
  return false;
}
/** a round thing (a shot, a missile) against a shape */
export function dotTouches(shape: readonly Capsule[], x: number, y: number, r: number): boolean {
  for (const q of shape) if (pointSeg(x, y, q[0], q[1], q[2], q[3]) < (q[4] + r) ** 2) return true;
  return false;
}

/** the solid part of a glowing bullet, along the way it came this frame */
export function bulletShape(b: { x: number; y: number; vx: number; vy: number; r: number }, dt: number): Capsule {
  return [b.x - b.vx * dt, b.y - b.vy * dt, b.x, b.y, b.r * 0.9];
}
/** a feather of drawn length `len`, pointing along `ang` */
export function featherShape(x: number, y: number, ang: number, len: number): Capsule {
  const c = Math.cos(ang) * len;
  const s = Math.sin(ang) * len;
  return [x - c * 0.38, y - s * 0.38, x + c * 0.36, y + s * 0.36, len * 0.06];
}

/** the same shape as a handful of circles, for things that only know points (the bosses' bodies, beams, fire) */
export function shapeDots(shape: readonly Capsule[]): Array<{ x: number; y: number; r: number }> {
  const out: Array<{ x: number; y: number; r: number }> = [];
  for (const [x0, y0, x1, y1, r] of shape) for (let i = 0; i <= 4; i++) out.push({ x: x0 + ((x1 - x0) * i) / 4, y: y0 + ((y1 - y0) * i) / 4, r });
  return out;
}
