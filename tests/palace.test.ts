import { readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as preload from '../src/texturePreload';
import { drawPalace, getPalaceLayer, PALACE_HALF, PALACE_URL, PALACE_X, towerStrips } from '../src/palace';
import { WORLD_WIDTH } from '../src/stageRenderer';
import { resetCanvasCaches } from '../src/canvasReset';

function fakeCtx() {
  const grad = { addColorStop: () => undefined };
  const raw = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => t[k] ?? (k.startsWith('create') ? () => grad : (t[k] = vi.fn())),
    set: (t, k: string, v) => ((t[k] = v), true),
  }) as Record<string, ReturnType<typeof vi.fn>>;
  return { ctx: raw as unknown as CanvasRenderingContext2D, raw };
}
/** the palace with its picture loaded; returns what is painted into its own layer */
function loaded() {
  resetCanvasCaches();
  vi.spyOn(preload, 'getPreloadedImage').mockReturnValue({} as HTMLImageElement);
  const inner = fakeCtx();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(inner.ctx as never);
  return inner.raw;
}

describe('Narayanhiti Palace of stage 1-1', () => {
  afterEach(() => vi.restoreAllMocks());

  it('cuts its towers into strips without holes, the nearest one last', () => {
    const strips = towerStrips([[0, 2], [40, 50], [41, 30], [100, 30]], 0.5);
    for (let i = 1; i < strips.length; i++) expect(strips[i].r).toBeGreaterThanOrEqual(strips[i - 1].r);
    const down = [...strips].sort((a, b) => a.a - b.a);
    expect(down[0].a).toBe(0);
    expect(down[down.length - 1].b).toBe(100);
    for (let i = 1; i < down.length; i++) expect(down[i].a).toBeCloseTo(down[i - 1].b);
    expect(down.some((s) => s.gap > 0 && s.eave)).toBe(true); // the roof reaches down to the wall under it
  });
  it('stands on the street from end to end', () => {
    expect(PALACE_X + PALACE_HALF).toBeLessThanOrEqual(WORLD_WIDTH);
    expect(PALACE_X + 640).toBeLessThanOrEqual(WORLD_WIDTH); // the arena fits, too
  });
  it('is painted again only when the camera has moved', () => {
    const inner = loaded();
    getPalaceLayer(8160, 417, 1280);
    const once = inner.drawImage.mock.calls.length;
    expect(once).toBeGreaterThan(20);
    getPalaceLayer(8160, 417, 1280);
    expect(inner.drawImage.mock.calls.length).toBe(once);
    getPalaceLayer(8150, 417, 1280);
    expect(inner.drawImage.mock.calls.length).toBeGreaterThan(once);
  });
  it('shows more of its sides from the left and the right than from the middle', () => {
    const inner = loaded();
    const pieces = (cam: number) => { const n = inner.transform?.mock.calls.length ?? 0; getPalaceLayer(cam, 417, 1280); return inner.transform.mock.calls.length - n; };
    inner.transform = vi.fn();
    const middle = pieces(PALACE_X - 640);
    expect(pieces(PALACE_X - 1000)).toBeGreaterThan(middle + 15);
    expect(pieces(PALACE_X - 300)).toBeGreaterThan(middle + 15);
  });
  it('draws with real numbers and gives back every saved state, wherever the camera is', () => {
    const inner = loaded();
    for (let cam = 6600; cam <= 8320; cam += 215) for (const t of [0, 3.3, 11.4, 26.7]) {
      const { ctx, raw } = fakeCtx();
      expect(drawPalace(ctx, cam, 417, 1280, t, () => undefined)).toBe(true);
      for (const c of [raw, inner]) {
        expect(c.save.mock.calls.length).toBe(c.restore.mock.calls.length);
        for (const call of c.drawImage.mock.calls) expect(call.slice(1).every(Number.isFinite)).toBe(true);
      }
    }
  });
  it('leaves the street to the plain palace until its picture is loaded', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue(null);
    expect(drawPalace(fakeCtx().ctx, 8160, 417, 1280, 1, () => undefined)).toBe(false);
    expect(getPalaceLayer(8160, 417, 1280)).toBeNull();
  });
  it('is loaded with stage 1 and is a small download', () => {
    expect(readFileSync('src/texturePreload.ts', 'utf8')).toMatch(/^ {2}1: .*narayanhiti\.webp/m);
    expect(statSync(`public${PALACE_URL}`).size).toBeLessThan(600_000);
  });
});
