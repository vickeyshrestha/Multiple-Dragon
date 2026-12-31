import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIRE_AT, FIRE_BREATH_TIME, FIRE_END, FIRE_FRAMES, FIRE_H, FIRE_W, fireBreathFrame } from '../src/quesadillaFire';

const dir = 'public/sprites/quesadilla/';
const size = (f: string) => { const b = readFileSync(dir + f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

describe("Quesadilla's fire breath", () => {
  it('has a sheet with every frame, and reaches past the edge of his own picture', () => {
    expect(size('breath_fire.png')).toEqual([FIRE_W * FIRE_FRAMES, FIRE_H]);
    expect(size('breath_body.png')).toEqual([540, 340]);
    expect(size('breath_end.png')).toEqual([540, 340]);
    expect(FIRE_AT[0] + FIRE_W).toBeGreaterThan(540 + 100);
  });

  it('bursts out, burns and breaks away, in that order', () => {
    const seen: number[] = [];
    for (let t = 0; t <= FIRE_BREATH_TIME; t += 1 / 60) seen.push(fireBreathFrame(FIRE_BREATH_TIME - t));
    seen.push(fireBreathFrame(-0.02)); // (the last moment before he goes on)
    expect(seen[0]).toBe(0);
    expect(seen[seen.length - 1]).toBe(FIRE_FRAMES - 1);
    for (const f of seen) { expect(Number.isInteger(f)).toBe(true); expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThan(FIRE_FRAMES); }
    expect(new Set(seen).size).toBe(FIRE_FRAMES);
    expect(seen.findIndex((f) => f >= FIRE_END)).toBeGreaterThan(seen.lastIndexOf(FIRE_END - 1));
  });

  it('loads the new pictures and no longer the one with the chopped flame', () => {
    const list = readFileSync('src/sprites.ts', 'utf8');
    for (const f of ['breath_body.png', 'breath_end.png', 'breath_fire.png']) { expect(existsSync(dir + f)).toBe(true); expect(list).toContain(`'quesadilla/${f}'`); }
    expect(list).not.toContain("'quesadilla/q_03.png'");
  });
});
