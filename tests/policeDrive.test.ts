import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POLICE_ARRIVE, POLICE_MIN_LEG, policeGear, policeSpot, policeSteer, type PoliceDrive } from '../src/policeDrive';

/** a repeatable stream of random numbers */
const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

describe("the police truck's driving", () => {
  it('reaches every spot soon, and never goes round and round it', () => {
    const r = rng(77);
    for (let n = 0; n < 1500; n++) {
      const d: PoliceDrive = { heading: r() * Math.PI * 2, speed: r() * 175, gear: 1 };
      let dx = (r() - 0.5) * 1600, dz = (r() - 0.5) * 400, turned = 0, t = 0;
      d.gear = policeGear(d.heading, dx, dz);
      while (Math.hypot(dx, dz) > POLICE_ARRIVE && t < 30) {
        const h = d.heading;
        policeSteer(d, dx, dz, 175, 1 / 60);
        dx -= (Math.cos(d.heading) * d.speed) / 60;
        dz -= (Math.sin(d.heading) * d.speed) / 60;
        turned += d.heading - h;
        t += 1 / 60;
      }
      expect(t, `spot ${n}`).toBeLessThan(14);
      expect(Math.abs(turned), `spot ${n}`).toBeLessThan(Math.PI * 1.3);
    }
  });

  it('backs up to a spot close behind it, and turns round for a far one', () => {
    expect(policeGear(0, -350, 20)).toBe(-1);
    expect(policeGear(0, -700, 20)).toBe(1);
    expect(policeGear(0, 350, 20)).toBe(1);
  });

  it('picks spots worth driving to, inside the arena and clear of the boss', () => {
    const r = rng(5);
    for (let n = 0; n < 300; n++) {
      const x = 200 + r() * 880, s = policeSpot(x, 200, 1080, 640, 190, r);
      expect(s).toBeGreaterThanOrEqual(200);
      expect(s).toBeLessThanOrEqual(1080);
      expect(Math.abs(s - x)).toBeGreaterThan(POLICE_MIN_LEG * 0.6);
    }
  });
});

it("both allies' guns use the recorded cannon", () => {
  expect(existsSync('public/audio/sfx/cannon_fire.m4a')).toBe(true);
  expect(readFileSync('src/engine.ts', 'utf8').match(/playCannonFire\(\)/g)).toHaveLength(2);
});
