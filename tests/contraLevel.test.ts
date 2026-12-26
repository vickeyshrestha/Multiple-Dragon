import { describe, expect, it } from 'vitest';
import { buildLevel, GY, ZONE_NAMES } from '../src/contraLevel';

const level = buildLevel();

describe('Stage 2-2 level layout', () => {
  it('has no hole in the floor from start to end', () => {
    const floors = level.plats.filter((p) => !p.oneWay).sort((a, b) => a.x0 - b.x0);
    let reach = 0;
    for (const p of floors) {
      if (p.x0 > reach) break;
      reach = Math.max(reach, p.x1);
    }
    expect(reach).toBeGreaterThanOrEqual(level.end);
  });

  it('platforms have unique ids and positive width', () => {
    expect(new Set(level.plats.map((p) => p.id)).size).toBe(level.plats.length);
    expect(level.plats.filter((p) => p.x1 <= p.x0)).toEqual([]);
  });

  it('cues are in order and inside the level', () => {
    const xs = level.cues.map((c) => c.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(Math.max(...xs)).toBeLessThan(level.end);
  });

  it('has every zone, one mid boss and one final boss, in that order', () => {
    expect(level.cues.flatMap((c) => (c.k === 'zone' ? [c.zone] : []))).toEqual(ZONE_NAMES.map((_, i) => i));
    expect(level.zoneX).toHaveLength(ZONE_NAMES.length);
    const mid = level.cues.filter((c) => c.k === 'mid');
    const final = level.cues.filter((c) => c.k === 'final');
    expect([mid.length, final.length]).toEqual([1, 1]);
    expect(mid[0].x).toBeLessThan(final[0].x);
  });

  it('no arena is empty (an empty one would lock the screen for nothing)', () => {
    for (const c of level.cues) if (c.k === 'arena') expect(c.waves.every((w) => w.length > 0) && c.waves.length > 0).toBe(true);
  });

  it('ground-level props stand on something', () => {
    const floating = level.obst.filter((o) => o.y === GY && !level.plats.some((p) => p.y === GY && o.x >= p.x0 && o.x <= p.x1));
    expect(floating).toEqual([]);
  });

  it('each run gets a fresh copy', () => {
    level.plats[0].alive = false;
    expect(buildLevel().plats[0].alive).toBe(true);
    level.plats[0].alive = true;
  });
});
