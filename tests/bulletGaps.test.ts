import { describe, expect, it } from 'vitest';
import { BULLET_SPEED, VolleyTurns, fanAngles, ringAngles } from '../src/bulletGaps';
import { bulletShape, jetShape, shapesTouch, type View } from '../src/jetHits';

const DT = 1 / 60;
const DOWN = Math.PI / 2;

/** a jet waiting `dist` px away, exactly between bullets i and i + 1: does the volley fly past without touching it? */
function flownThrough(view: View, angles: number[], i: number, dist: number, r = 7): boolean {
  const mid = (angles[i] + angles[i + 1]) / 2;
  const jet = jetShape(view, { x: Math.cos(mid) * dist, y: Math.sin(mid) * dist, vx: 0, vy: 0 }, 1);
  const v = 250 * BULLET_SPEED;
  for (let t = DT; t * v < dist + 140; t += DT)
    for (const a of angles) if (shapesTouch([bulletShape({ x: Math.cos(a) * v * t, y: Math.sin(a) * v * t, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r }, DT)], jet)) return false;
  return true;
}

describe('gaps between the bullets in the jet stages', () => {
  // [bullets, width]: the fans the enemies and bosses fire
  const FANS: Array<[number, number]> = [[3, 0.3], [3, 0.35], [3, 0.42], [4, 0.6], [4, 0.9], [5, 1.5], [9, 1.5], [8, 1.1], [5, 0.45]];
  for (const [view, aim] of [['top', DOWN], ['side', Math.PI]] as Array<[View, number]>)
    it(`${view} view: the whole jet fits between any two bullets of a fan, near or far`, () => {
      for (const [n, spread] of FANS)
        for (const dist of [260, 350, 450, 600, 800]) {
          const a = fanAngles(view, n, spread, aim, dist);
          for (let i = 0; i < a.length - 1; i++) expect(flownThrough(view, a, i, dist), `${n} over ${spread} at ${dist}, gap ${i}`).toBe(true);
        }
    });

  it('the old three-way shot could not be flown through (what players noticed)', () => {
    expect(flownThrough('top', [DOWN - 0.21, DOWN, DOWN + 0.21], 0, 350)).toBe(false);
  });

  it('rings leave the same room below the ship', () => {
    for (const n of [6, 10, 14, 19, 40])
      for (const dist of [260, 400, 700]) {
        const a = ringAngles('top', n, 0, dist);
        const i = a.findIndex((x) => x >= DOWN) - 1;
        expect(flownThrough('top', a.map((x) => x + DOWN - (a[i] + a[i + 1]) / 2), i, dist), `${n} at ${dist}`).toBe(true);
      }
  });

  it('attackers take turns, so one volley cannot plug the gaps of another', () => {
    const turns = new VolleyTurns(0.6);
    const fired: number[] = [];
    for (let i = 0; i < 180; i++) {
      turns.tick(DT);
      for (let enemy = 0; enemy < 3; enemy++) if (turns.take()) fired.push(i * DT);
    }
    expect(fired.length).toBeGreaterThanOrEqual(4); // the pause is no ceasefire
    for (let i = 1; i < fired.length; i++) expect(fired[i] - fired[i - 1]).toBeGreaterThan(0.55);
  });

  it('never adds bullets, stays a fan of three, keeps the middle shot on the target and does not fly off sideways', () => {
    for (const [n, spread] of FANS)
      for (const dist of [0, 100, 300, 900]) {
        const a = fanAngles('top', n, spread, 1, dist);
        expect(a.length).toBeLessThanOrEqual(n);
        expect(a.length).toBeGreaterThanOrEqual(3);
        expect((a[0] + a[a.length - 1]) / 2).toBeCloseTo(1);
        expect(a[a.length - 1] - a[0]).toBeLessThan(1.6);
      }
    expect(fanAngles('top', 1, 0.5, 2, 300)).toEqual([2]);
    expect(ringAngles('top', 14, 0.3, 300).length).toBeLessThanOrEqual(14);
  });
});
