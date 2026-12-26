import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/titanoboa3d', () => ({
  GROUND_TILT: 0.5,
  ensureSnake: () => {},
  snakeReady: () => true,
  snakeFailed: () => false,
  releaseSnake3D: () => {},
  drawSnake3D: () => true,
}));

import { FishSchools } from '../src/ambient';
import { ChitwanCreatures } from '../src/chitwanCreatures';
import { TitanoboaCrossing } from '../src/titanoboa';

const DT = 1 / 60;
const VIEW = 1280;
const CAM = 13360;
const bounds = () => ({ minY: 1040, maxY: 1290 });

function crossing(players: Array<{ x: number; z: number }>) {
  const bump = vi.fn();
  const boa = new TitanoboaCrossing({
    cameraX: () => CAM, viewW: () => VIEW, depthScale: () => 1, bounds, players: () => players, ripple: () => {}, hiss: () => {}, bump,
  });
  boa.start();
  boa.update(DT);
  return { boa, bump };
}

describe('Chitwan titanoboa', () => {
  let heroes: Array<{ x: number; z: number }>;
  beforeEach(() => {
    // across the whole depth of the river, so several are right in its way
    heroes = Array.from({ length: 11 }, (_, i) => ({ x: CAM + 80 + i * 110, z: 1040 + i * 25 }));
  });

  it('is longer than the screen, crosses it completely and then ends', () => {
    const { boa } = crossing([]);
    expect(boa.threat!.tailX - boa.threat!.headX).toBeGreaterThan(VIEW);
    let frames = 0;
    while (!boa.done && frames++ < 60 * 60) boa.update(DT);
    expect(boa.done).toBe(true);
    expect(boa.threat).toBeNull();
    expect(boa.active).toBe(false);
  });

  it('shoves heroes out of its way, smoothly and inside the river', () => {
    const { boa, bump } = crossing(heroes);
    const from = heroes.map((h) => h.z);
    let biggestStep = 0;
    while (!boa.done) {
      const before = heroes.map((h) => h.z);
      boa.update(DT);
      heroes.forEach((h, i) => {
        biggestStep = Math.max(biggestStep, Math.abs(h.z - before[i]));
        expect(h.z).toBeGreaterThanOrEqual(1040);
        expect(h.z).toBeLessThanOrEqual(1290);
      });
      heroes.forEach((h) => expect(Math.abs(h.z - boa.centerAt(h.x))).toBeGreaterThanOrEqual(boa.halfWidthAt(h.x) - 0.01));
      // a second pass over the same body must find nobody left inside it
      const settled = heroes.map((h) => h.z);
      boa.update(0);
      heroes.forEach((h, i) => expect(Math.abs(h.z - settled[i])).toBeLessThan(0.01));
    }
    expect(bump).toHaveBeenCalled();
    expect(heroes.some((h, i) => Math.abs(h.z - from[i]) > 20)).toBe(true);
    expect(heroes.some((h, i) => h.z === from[i])).toBe(true); // those standing clear are left alone
    expect(biggestStep).toBeLessThan(6);
  });

  it('sends the fish, turtles, koi and ducks fleeing off the screen before it reaches them', () => {
    const { boa } = crossing([]);
    const common = { cameraX: () => CAM, cameraY: () => 0, viewW: () => VIEW, depthScale: () => 1, bounds, movers: () => [], threat: () => boa.threat };
    const fish = new FishSchools({ ...common, birdsAllowed: () => false, fishSpan: () => ({ minX: 12000, maxX: 21600 }), chirp: () => {} });
    const animals = new ChitwanCreatures({ ...common, river: { x0: 12000, x1: 21600 }, land: { x0: 900, x1: 8000 }, waterCover: () => {} });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const swimmers = (): any[] => (animals as any).swimmers;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const schools = (): any[] => (fish as any).schools;
    animals.reset(4);
    expect(swimmers()).toHaveLength(6);
    swimmers().forEach((s, i) => (s.x = CAM + 100 + i * 180));
    let sawFlee = false;
    while (!boa.done) {
      boa.update(DT);
      fish.update(DT);
      animals.update(DT);
      const t = boa.threat;
      if (!t) break;
      sawFlee ||= swimmers().some((s) => s.flee < 0);
      if (t.headX < CAM + VIEW / 4) {
        const seen = [...swimmers(), ...schools().flatMap((s) => s.fish)].filter((a) => a.x > t.headX && a.x < CAM + VIEW && a.x < t.tailX);
        expect(seen).toHaveLength(0);
      }
    }
    expect(sawFlee).toBe(true);
  });
});
