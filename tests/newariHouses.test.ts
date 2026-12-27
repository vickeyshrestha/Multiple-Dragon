import { existsSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as preload from '../src/texturePreload';
import { drawNewariHouse, HOUSE_H, HOUSE_W, HOUSES, NEWARI_HOUSES_URL, visibleSide, type HouseKind } from '../src/newariHouses';

/** a canvas that keeps the place of every picture corner on screen */
function recorder() {
  let m = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  const mul = (a: number, b: number, c: number, d: number, e: number, f: number) => {
    const [A, B, C, D, E, F] = m;
    m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  };
  const pts: Array<[number, number]> = [];
  const src: number[][] = [];
  const ctx = {
    save: () => stack.push([...m]), restore: () => (m = stack.pop()!), translate: (x: number, y: number) => mul(1, 0, 0, 1, x, y),
    scale: (x: number, y: number) => mul(x, 0, 0, y, 0, 0), transform: mul, beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), fill: vi.fn(),
    drawImage: (_: unknown, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number) => {
      src.push([sx, sy, sw, sh]);
      for (const [u, v] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) pts.push([m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]);
    },
  };
  const box = () => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, box, src, depth: () => stack.length };
}

describe('painted Newari houses of stage 1-1', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the side that faces the middle of the screen', () => {
    expect(visibleSide(150, 1280).dir).toBe(1);
    expect(visibleSide(1130, 1280).dir).toBe(-1);
    expect(visibleSide(640, 1280)).toEqual({ dir: 0, width: 0 });
  });
  it('turns smoothly past the middle, without a jump', () => {
    const at = (cx: number) => { const s = visibleSide(cx, 1280); return s.dir * s.width; };
    for (let cx = -200; cx < 1480; cx += 1) expect(Math.abs(at(cx + 1) - at(cx))).toBeLessThan(0.2);
  });
  it('leaves the old shop in place until the picture is there', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue(null);
    const r = recorder();
    expect(drawNewariHouse(r.ctx, 'tea', 300, 417, 1280)).toBe(false);
    expect(r.src).toHaveLength(0);
  });
  it('is no taller than the old shops, hides little more than their width, and reads only its own cell', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue({} as HTMLImageElement);
    for (const kind of Object.keys(HOUSES) as HouseKind[]) for (const cx of [0, 300, 640, 900, 1280]) {
      const r = recorder(), cell = HOUSES[kind].cell;
      expect(drawNewariHouse(r.ctx, kind, cx, 417, 1280)).toBe(true);
      const b = r.box();
      expect(417 - b.y0).toBeLessThanOrEqual(194); // the old ones: 192
      expect(b.y1 - 417).toBeLessThan(4);
      expect(b.x1 - b.x0).toBeLessThan(HOUSE_W + 66);
      for (const [x, y, w, h] of r.src) {
        expect(x).toBeGreaterThanOrEqual((cell % 3) * 480);
        expect(x + w).toBeLessThanOrEqual((cell % 3) * 480 + 480);
        expect(y).toBeGreaterThanOrEqual(Math.floor(cell / 3) * 392);
        expect(y + h).toBeLessThanOrEqual(Math.floor(cell / 3) * 392 + 392);
      }
      expect(r.depth()).toBe(0);
      expect(r.src.length).toBeLessThan(45);
    }
    expect(HOUSE_H).toBe(194);
  });
  it('paints nothing but the house: no shadow band on the wall beside it', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue({} as HTMLImageElement);
    const r = recorder();
    drawNewariHouse(r.ctx, 'hotel', 150, 417, 1280);
    expect(r.ctx.fill).not.toHaveBeenCalled();
  });
  it('is loaded with the stage and is a small download', () => {
    expect(existsSync(`public${NEWARI_HOUSES_URL}`)).toBe(true);
    expect(statSync(`public${NEWARI_HOUSES_URL}`).size).toBeLessThan(600_000);
  });
});
