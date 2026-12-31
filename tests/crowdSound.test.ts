import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CROWD_BLEND, crowdRound } from '../src/audio';

describe("the finale crowd's noise", () => {
  it('has its recording', () => expect(existsSync('public/audio/finale_crowd.m4a')).toBe(true));

  it('begins somewhere else every round, stays inside the recording and leaves out its quiet end', () => {
    const offsets = new Set<number>();
    for (const rnd of [0, 0.2, 0.5, 0.77, 0.999]) {
      const r = crowdRound(40.4, rnd);
      offsets.add(r.offset);
      expect(r.offset + r.length).toBeLessThanOrEqual(40.4 - 1.49);
      expect(r.length).toBeGreaterThan(CROWD_BLEND * 2);
    }
    expect(offsets.size).toBe(5);
  });
});
