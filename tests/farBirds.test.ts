import { statSync } from 'node:fs';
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

  it('geese and small birds take turns, always high up in the sky and in flocks', () => {
    const birds = new FarBirds();
    const kinds = new Set<string>();
    for (let i = 0; i < 9000; i++) {
      birds.update(1 / 30, 0.7, 1280, 720, 1, true);
      for (const f of birds.flocks) {
        kinds.add(f.kind);
        expect(f.birds.length).toBeGreaterThanOrEqual(9);
        expect(f.y).toBeGreaterThan(20);
        expect(f.y).toBeLessThan(360);
        expect(f.size).toBeLessThanOrEqual(34); // far away
      }
    }
    expect([...kinds].sort()).toEqual(['geese', 'small']);
  });

  it('stand still in the air while the game is paused (no time passes)', () => {
    const birds = new FarBirds();
    birds.update(0.016, 0, 1280, 720, 1, true);
    const now = () => birds.flocks.map((f) => [f.x, f.y, f.t, f.birds.length]);
    const before = now();
    birds.update(0, 0, 1280, 720, 1, true);
    expect(now()).toEqual(before);
  });

  it('the picture is tiny', () => {
    expect(statSync('public/textures/far_birds.webp').size).toBeLessThan(40_000);
  });
});
