/** How the Nepal Police truck drives about in the first Quesadilla fight (stage 5): from spot to spot, forwards or, for a
 *  short way back, in reverse. Units: px on the ground, depth already stretched to the same scale as x. */
export interface PoliceDrive {
  heading: number;
  /** px/s along the heading, negative in reverse */
  speed: number;
  gear: 1 | -1;
}
/** rad/s at the wheel */
export const POLICE_TURN = 1.7;
export const POLICE_ARRIVE = 16;
/** the next spot is at least this far off, so it really drives somewhere */
export const POLICE_MIN_LEG = 300;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** the gear for a new spot: something close behind it is reached in reverse, for a far one it turns round */
export function policeGear(heading: number, dx: number, dz: number): 1 | -1 {
  return Math.abs(wrap(Math.atan2(dz, dx) - heading)) > 1.75 && Math.hypot(dx, dz) < 420 ? -1 : 1;
}

/** One step towards a spot dx, dz away. The truck never goes faster than lets it still turn onto the spot: with more speed
 *  its turning circle is too wide and it would drive round and round the spot without ever getting there. */
export function policeSteer(d: PoliceDrive, dx: number, dz: number, top: number, dt: number): void {
  const dist = Math.hypot(dx, dz);
  const dh = wrap(Math.atan2(dz, dx) - d.heading - (d.gear < 0 ? Math.PI : 0));
  d.heading += Math.max(-POLICE_TURN * dt, Math.min(POLICE_TURN * dt, dh));
  const bend = Math.abs(dh) >= Math.PI / 2 ? 1 : Math.abs(Math.sin(dh));
  const canTurn = (POLICE_TURN * dist) / (2 * Math.max(0.05, bend));
  const want = Math.min(d.gear < 0 ? Math.min(top, 125) : top, 60 + dist * 1.4, canTurn * 0.75) * d.gear;
  policeRoll(d, want, dt);
}

/** ease the speed: braking is quicker than getting going */
export function policeRoll(d: PoliceDrive, want: number, dt: number): void {
  d.speed += (want - d.speed) * Math.min(1, dt * (Math.abs(want) < Math.abs(d.speed) || want * d.speed < 0 ? 6 : 2));
}

/** a new x between minX and maxX, at least POLICE_MIN_LEG away where there is room, not on top of the boss */
export function policeSpot(x: number, minX: number, maxX: number, bossX: number | null, bossGap: number, rnd: () => number): number {
  let best = x, bestScore = -Infinity;
  for (let i = 0; i < 12; i++) {
    const c = minX + rnd() * Math.max(10, maxX - minX);
    const score = Math.min(0, Math.abs(c - x) - POLICE_MIN_LEG) + (bossX === null ? 0 : 1.5 * Math.min(0, Math.abs(c - bossX) - bossGap));
    if (score > bestScore) [best, bestScore] = [c, score];
    if (score === 0) break;
  }
  return best;
}
