import { statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as preload from '../src/texturePreload';
import { drawStoneKerb, KERB_ABOVE, KERB_HIGH, KERB_LEN, kerbCopies, STONE_KERB_URL } from '../src/stoneKerb';

const fakeCtx = () => ({ drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '' });
const draw = (c: ReturnType<typeof fakeCtx>, cam: number, light: 'dusk' | 'night' = 'dusk') => drawStoneKerb(c as unknown as CanvasRenderingContext2D, cam, 1280, 435, light);

describe('stone kerb of the street stages', () => {
  afterEach(() => vi.restoreAllMocks());

  it('covers the whole width at every camera position, also left of the start', () => {
    for (const cam of [-1500, -960, -0.5, 0, 0.25, 333.3, 959.9, 960, 9600]) {
      const xs = kerbCopies(cam, 1280);
      expect(xs[0]).toBeLessThanOrEqual(0);
      expect(xs[xs.length - 1] + KERB_LEN).toBeGreaterThanOrEqual(1280);
      xs.forEach((x, i) => i && expect(x - xs[i - 1]).toBeCloseTo(KERB_LEN));
    }
  });
  it('moves exactly with the street', () => {
    expect(kerbCopies(100, 1280)[0] - kerbCopies(107.5, 1280)[0]).toBeCloseTo(7.5);
  });
  it('leaves the plain kerb in place until the picture is loaded', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue(null);
    const c = fakeCtx();
    expect(draw(c, 0)).toBe(false);
    expect(c.drawImage).not.toHaveBeenCalled();
    expect(c.fillRect).not.toHaveBeenCalled();
  });
  it('sits where the plain kerb was, copies overlapping a little, lit differently at dusk and at night', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue({} as HTMLImageElement);
    const a = fakeCtx(), b = fakeCtx();
    expect(draw(a, 50)).toBe(true);
    expect(draw(b, 50, 'night')).toBe(true);
    for (const [, , y, w, h] of a.drawImage.mock.calls) {
      expect(y).toBe(435 - KERB_ABOVE);
      expect(w).toBeGreaterThan(KERB_LEN);
      expect(h).toBe(KERB_HIGH);
    }
    expect(a.fillStyle).not.toBe(b.fillStyle);
  });
  it('is a small download', () => {
    expect(statSync(`public${STONE_KERB_URL}`).size).toBeLessThan(200_000);
  });
});
