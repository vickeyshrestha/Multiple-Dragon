/**
 * Room between the bullets of one volley in the jet stages. Hits are measured on the whole jet (jetHits.ts), so a volley
 * must leave a gap the whole jet fits through where it reaches the jet, however near or far it was fired from.
 */
import type { View } from './jetHits';

/** px at scale 1 from bullet to bullet. The jet and a bullet need about 92 (wing to wing) / 47 level, 80 climbing (side view) */
export const GAP: Record<View, number> = { top: 134, side: 116 };
/** bullet speed scale of both jet stages, and how much longer the enemies wait between volleys */
export const BULLET_SPEED = 0.76;
export const FIRE_REST = 1.3;
/** most enemy bullets on screen at once */
export const BULLET_CAP = 120;

/** Attackers take turns: a second volley right behind the first would fill its gaps. */
export class VolleyTurns {
  private wait = 0;
  constructor(private readonly pause = 0.8) {}
  tick(dt: number): void {
    this.wait -= dt;
  }
  /** may somebody fire a volley now? (saying yes starts the pause) */
  take(): boolean {
    if (this.wait > 0) return false;
    this.wait = this.pause;
    return true;
  }
}

const NEAR = 240; // closer than this the gaps stop opening up, or a point-blank shot would go off sideways

/** the angle between two bullets that are `GAP` apart after `dist` px (scale 1) */
export function gapAngle(view: View, dist: number): number {
  return GAP[view] / Math.max(NEAR, dist);
}

/** angles of a fan around `aim`: fewer bullets over the same width, and wider only when three do not fit into it */
export function fanAngles(view: View, n: number, spread: number, aim: number, dist: number): number[] {
  if (n <= 1) return [aim];
  const step = gapAngle(view, dist);
  const count = Math.min(n, Math.max(Math.min(n, 3), Math.floor(spread / step + 1e-6) + 1));
  const width = Math.max(spread, (count - 1) * step);
  return Array.from({ length: count }, (_, i) => aim + (i / (count - 1) - 0.5) * width);
}

/** angles of a full ring */
export function ringAngles(view: View, n: number, off: number, dist: number): number[] {
  const count = Math.max(6, Math.min(n, Math.floor((Math.PI * 2) / gapAngle(view, dist))));
  return Array.from({ length: count }, (_, i) => off + (i / count) * Math.PI * 2);
}
