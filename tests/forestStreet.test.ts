import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FOREST_ZONES, forestStreetTextures, hasForestStreet, ZONE } from '../src/forestRoad3d';
import { WORLD_WIDTH } from '../src/stageRenderer';

describe('street of stages 2-1 and 3-1', () => {
  it('is only used there; stage 1-1 keeps its asphalt', () => {
    expect([1, 2, 3, 4, 5].filter(hasForestStreet)).toEqual([2, 3]);
  });
  it('shows all four grounds, a new one in every zone, up to the end of the stage', () => {
    for (const zones of Object.values(FOREST_ZONES)) {
      expect(zones).toHaveLength(8); // the size of the list in the shader
      expect(new Set(zones).size).toBe(4);
      zones.forEach((z, i) => i && expect(z).not.toBe(zones[i - 1]));
      expect((zones.length - 1) * ZONE).toBeGreaterThanOrEqual(WORLD_WIDTH);
    }
  });
  it('stays a small download in the browser', () => {
    const kb = forestStreetTextures().reduce((n, f) => n + statSync(`public${f}`).size / 1024, 0);
    expect(kb).toBeLessThan(900);
  });
});
