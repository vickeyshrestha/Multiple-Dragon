import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as preload from '../src/texturePreload';
import { CHITWAN_HOUSE_COUNT, CHITWAN_HOUSES_URLS, CHITWAN_HOTEL_URL, chitwanHouseHalfWidth, drawChitwanHotel, drawChitwanHouse, projectChitwan } from '../src/chitwanHouses';
import { CHITWAN_SLOPE_START, CHITWAN_VILLAGE } from '../src/stage4Assets';
import { CHITWAN_HOTEL, CHITWAN_HOUSE_SETS } from '../src/chitwanHousesData';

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
    save: () => stack.push([...m]), restore: () => (m = stack.pop()!), transform: mul, beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), fill: vi.fn(),
    drawImage: (_: unknown, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number) => {
      src.push([sx, sy, sw, sh]);
      for (const [u, v] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) pts.push([m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]);
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, pts, src, depth: () => stack.length };
}
const all = [...CHITWAN_HOUSE_SETS.flat(), CHITWAN_HOTEL];

describe('painted houses of Chitwan', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has eighteen houses and their pictures', () => {
    expect(CHITWAN_HOUSE_SETS.flat()).toHaveLength(CHITWAN_HOUSE_COUNT);
    for (const url of [...CHITWAN_HOUSES_URLS, CHITWAN_HOTEL_URL]) expect(existsSync(`public${url.split('?')[0]}`)).toBe(true);
  });

  it('loads the very pictures it draws, version tag included', () => {
    for (const url of [...CHITWAN_HOUSES_URLS, CHITWAN_HOTEL_URL]) expect(preload.STAGE_TEXTURES[4]).toContain(url);
  });

  it('measures every house in a sensible order', () => {
    for (const h of all) {
      expect(h.side.near).toBeLessThanOrEqual(h.side.wall);
      expect(h.side.wall).toBeLessThan(h.side.far);
      for (const i of [0, 1]) expect(h.plinth[i]).toBeGreaterThanOrEqual(h.wall[i] - 3);
      if (h.kind === 'flat') continue;
      expect(h.ridge).toBeGreaterThan(h.eave!);
      expect(h.eave!).toBeGreaterThan(h.under!);
      const [near, ridge, far] = h.side.rz!.map((p) => p[1]);
      expect(near).toBeLessThan(ridge);
      expect(ridge).toBeLessThan(far);
      // a gable's ridge is as long as its eaves, a hip's is shorter
      for (const i of [0, 1]) h.kind === 'gable' ? expect(h.top![i]).toBe(h.tip![i]) : expect(h.top![i]).toBeLessThan(h.tip![i]);
    }
  });

  it('brings the depth nearer to the middle of the screen, and leaves the front where it is', () => {
    expect(projectChitwan(100, 0, 0, 1, 200, 400, 1280)).toEqual([300, 400]);
    const [x, y] = projectChitwan(100, 0, 1, 1, 200, 400, 1280);
    expect(x).toBeGreaterThan(300);
    expect(y).toBeLessThan(400);
    expect(projectChitwan(-100, 0, 1, 1, 1080, 400, 1280)[0]).toBeLessThan(980);
  });

  it('draws every house whole from every place, inside its picture', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue({ width: 2040, height: 1704 } as HTMLImageElement);
    for (let id = 0; id <= CHITWAN_HOUSE_COUNT; id++) for (const cx of [-150, 100, 420, 640, 860, 1200, 1430]) {
      const r = recorder();
      const lodge = id === CHITWAN_HOUSE_COUNT;
      expect(lodge ? drawChitwanHotel(r.ctx, cx, 425, 1280) : drawChitwanHouse(r.ctx, id, cx, 425, 1280)).toBe(true);
      expect(r.depth()).toBe(0);
      for (const p of r.pts.flat()) expect(Number.isFinite(p)).toBe(true);
      for (const [x, y, w, h] of r.src) {
        expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(0);
        expect(w).toBeGreaterThan(0); expect(h).toBeGreaterThan(0);
        expect(x + w).toBeLessThanOrEqual(2041); expect(y + h).toBeLessThanOrEqual(1704);
      }
      if (lodge) continue;
      // the side shows towards the middle of the screen only
      const reach = Math.max(...r.pts.map((p) => p[0])) - cx, back = cx - Math.min(...r.pts.map((p) => p[0]));
      const half = chitwanHouseHalfWidth(id);
      if (cx < 200) expect(reach).toBeGreaterThan(half);
      if (cx > 1100) expect(back).toBeGreaterThan(half);
      expect(r.src.length).toBeLessThan(260);
    }
  });

  it('puts all eighteen on the flat street, each once and with room between them', () => {
    expect(new Set(CHITWAN_VILLAGE.map((h) => h.id)).size).toBe(CHITWAN_HOUSE_COUNT);
    expect(CHITWAN_VILLAGE).toHaveLength(CHITWAN_HOUSE_COUNT);
    CHITWAN_VILLAGE.forEach((h, i) => {
      expect(h.x - h.half).toBeGreaterThanOrEqual(0);
      expect(h.x + h.half).toBeLessThan(CHITWAN_SLOPE_START - 300);
      if (i) expect(h.x - h.half - (CHITWAN_VILLAGE[i - 1].x + CHITWAN_VILLAGE[i - 1].half)).toBeGreaterThan(130);
    });
  });

  it('waits for the picture', () => {
    vi.spyOn(preload, 'getPreloadedImage').mockReturnValue(null as never);
    expect(drawChitwanHouse(recorder().ctx, 0, 100, 425, 1280)).toBe(false);
  });
});
