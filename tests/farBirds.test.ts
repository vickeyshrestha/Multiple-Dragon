import { describe, expect, it } from 'vitest';
import { FarBirds, geesePlaces } from '../src/farBirds';

describe('migrating birds of stage 3-2', () => {
  it('geese keep a V behind their leader without sitting on each other', () => {
    for (let k = 0; k < 40; k++) {
      const p = geesePlaces(15);
      expect(p.slice(1).every((b) => b.back > 0 && b.side !== 0)).toBe(true);
      p.forEach((a, i) => p.slice(i + 1).forEach((b) => expect(Math.hypot(a.back - b.back, a.side - b.side)).toBeGreaterThan(0.5)));
    }
  });
  it('pass slowly to the left, never crowd the sky, and leave when a boss comes', () => {
    const birds = new FarBirds();
    birds.update(0.016, 0, 1280, 720, 1, true);
    const f = birds.flocks[0];
    const x = f.x;
    for (let i = 0; i < 60; i++) birds.update(1 / 60, 0.4, 1280, 720, 1, true);
    expect(x - f.x).toBeGreaterThan(30);
    expect(x - f.x).toBeLessThan(90);
    for (let i = 0; i < 6000; i++) {
      birds.update(1 / 30, 0.7, 1280, 720, 1, true);
      expect(birds.flocks.length).toBeLessThanOrEqual(3);
    }
    for (let i = 0; i < 3000; i++) birds.update(1 / 30, 0.7, 1280, 720, 1, false);
    expect(birds.flocks).toHaveLength(0);
  });
});
