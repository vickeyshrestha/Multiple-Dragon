import { statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FOREST_ZONES, ForestRoad3D, forestStreetTextures, hasForestStreet, ZONE } from '../src/forestRoad3d';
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

  it('the two stages do not look alike: another ground in every zone', () => {
    const same = FOREST_ZONES[2].filter((z, i) => z === FOREST_ZONES[3][i]).length;
    expect(same).toBeLessThanOrEqual(1);
  });
  it('has the pictures of both the browser and the desktop apps', () => {
    for (const f of ['forest_street', 'forest_street_lite', 'forest_street_h']) expect(statSync(`public/textures/${f}.webp`).size).toBeGreaterThan(10_000);
    expect(statSync('public/textures/forest_street.webp').size).toBeLessThan(3_000_000);
  });
  it('without a graphics card it draws nothing and does not fail', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const road = new ForestRoad3D(2);
    road.resize(1280, 720, 430);
    expect(road.render(100)).toBeNull();
    expect(road.isContextLost()).toBe(false);
    road.setLightSource(300, 0xffffff);
    road.applyGraphicsSettings();
    road.dispose();
    expect(road.render(100)).toBeNull();
  });
});
