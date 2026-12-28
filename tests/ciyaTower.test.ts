import { readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as preload from '../src/texturePreload';
import { CIYA_TOWER_URL, drawCiyaTower, TOWER_DOOR, towerSide } from '../src/ciyaTower';
import * as houses from '../src/newariHouses';
import { renderKathmanduStage } from '../src/stageRenderer';
import { renderStage3StreetBuilding } from '../src/stage3Assets';

const calls: string[] = [];
function fakeCtx() {
  calls.length = 0;
  const drawImage = vi.fn((..._: unknown[]) => void calls.push('image'));
  const grad = { addColorStop: () => undefined };
  const ctx = new Proxy({ drawImage } as Record<string, unknown>, {
    get: (t, k: string) => t[k] ?? (k.startsWith('create') ? () => grad : (t[k] = vi.fn())),
    set: (t, k: string, v) => ((t[k] = v), true),
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, drawImage, raw: ctx as Record<string, ReturnType<typeof vi.fn>> };
}

describe('the Ciya Cafe tower of stage 3-1', () => {
  afterEach(() => vi.restoreAllMocks());

  it('turns smoothly while the street scrolls', () => {
    const at = (cx: number) => { const s = towerSide(cx, 1280); return s.dir * s.width; };
    expect(towerSide(640, 1280).dir).toBe(0);
    expect(towerSide(100, 1280).dir).toBe(1);
    expect(towerSide(1200, 1280).dir).toBe(-1);
    for (let cx = -400; cx < 1700; cx++) expect(Math.abs(at(cx + 1) - at(cx))).toBeLessThan(0.2);
  });
  it('draws the elevator behind the front, exactly in the doorway, where the heroes walk in', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue({} as HTMLImageElement);
    const { ctx, drawImage } = fakeCtx();
    const cabin = vi.fn(() => void calls.push('cabin'));
    expect(drawCiyaTower(ctx, 850, 453, 1280, cabin)).toBe(true);
    expect(cabin).toHaveBeenCalledWith(850 - TOWER_DOOR.w / 2, 453 - TOWER_DOOR.h);
    expect(calls[calls.length - 1]).toBe('image');
    expect(calls[calls.length - 2]).toBe('cabin');
    const [, , , , , x, y, w, h] = drawImage.mock.calls[drawImage.mock.calls.length - 1] as number[];
    expect(x + w / 2).toBeCloseTo(850, 0);
    expect(y + h).toBeCloseTo(453);
    expect(y).toBeLessThan(-30); // runs off the top of the screen
  });
  it('has a doorway taller than the tallest hero (150 px at the door)', () => {
    expect(TOWER_DOOR.h).toBeGreaterThan(155);
    expect(TOWER_DOOR.w).toBeLessThan(TOWER_DOOR.h);
  });
  it('takes the place of the boat shop in stage 3 only', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue({} as HTMLImageElement);
    const shop = vi.spyOn(houses, 'drawNewariHouse').mockReturnValue(true);
    for (const stage of [2, 3] as const) {
      shop.mockClear();
      renderKathmanduStage(fakeCtx().ctx, 300, 1, 1280, 720, 435, stage);
      const kinds = shop.mock.calls.map((c) => c[1]);
      expect(kinds).toContain('lakeMomo');
      expect(kinds.includes('lakeBoats')).toBe(stage === 2);
    }
  });
  it('keeps the old building until the picture is there, and gives back every saved state', () => {
    for (const img of [null, {} as HTMLImageElement]) for (const cam of [-190, 210, 760]) for (const door of [0, 0.5, 1]) {
      vi.spyOn(preload, 'getPreloadedImage').mockReturnValue(img);
      const { ctx, raw, drawImage } = fakeCtx();
      renderStage3StreetBuilding(ctx, cam, 1, 1280, 720, 435, 685, door, door === 1);
      expect(raw.save.mock.calls.length).toBe(raw.restore.mock.calls.length);
      if (!img) expect(drawImage.mock.calls.some((c) => c.length === 9)).toBe(false);
    }
  });
  it('is loaded with stage 3 and is a small download', () => {
    expect(readFileSync('src/texturePreload.ts', 'utf8')).toMatch(/^ {2}3: .*ciya_tower\.webp/m);
    expect(statSync(`public${CIYA_TOWER_URL}`).size).toBeLessThan(500_000);
  });
});
