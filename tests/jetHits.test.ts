import { describe, expect, it } from 'vitest';
import { bulletShape, craftShape, featherShape, jetShape, shapesTouch, spriteShape, touches } from '../src/jetHits';

const DT = 1 / 60;
const top = { x: 400, y: 400, vx: 0, vy: 0, bank: 0 };
const side = { x: 400, y: 300, vx: 0, vy: 0 };
const bullet = (x: number, y: number, vx = 0, vy = 0, r = 6) => bulletShape({ x, y, vx, vy, r }, DT);

describe('hit shapes of the jet stages', () => {
  it('a bullet on the nose, a wing or the tail hits; one in the empty corner beside the nose does not', () => {
    const j = jetShape('top', top, 1);
    for (const [x, y] of [[0, -35], [0, 0], [33, 18], [-33, 18], [18, 34], [0, 40]]) expect(shapesTouch([bullet(400 + x, 400 + y)], j), `${x},${y}`).toBe(true);
    for (const [x, y] of [[28, -28], [-28, -28], [0, -60], [52, 18]]) expect(shapesTouch([bullet(400 + x, 400 + y)], j), `${x},${y}`).toBe(false);
  });

  it('the side jet is hit along its whole length, not above or below it', () => {
    const j = jetShape('side', side, 1);
    for (const x of [-45, -20, 0, 30, 62]) expect(shapesTouch([bullet(400 + x, 308)], j), String(x)).toBe(true);
    for (const y of [-34, 42]) expect(shapesTouch([bullet(400, 300 + y)], j), String(y)).toBe(false);
  });

  it("the vulture's feathers cut with their whole length", () => {
    const j = jetShape('top', top, 1);
    // its middle is 22 px in front of the nose, its tip is in the jet
    expect(shapesTouch([featherShape(400, 340, Math.PI / 2, 49)], j)).toBe(true);
    expect(shapesTouch([featherShape(400, 340, 0, 49)], j)).toBe(false); // crosswise it passes in front
  });

  it('a fast bullet cannot jump over a wing between two frames', () => {
    expect(touches(bullet(430, 460, 0, 5400, 5), [380, 417, 430, 417, 5])).toBe(true);
  });

  it('enemies are hit on their wings and turn their shape with them', () => {
    const jet = (x: number, y: number) => jetShape('top', { ...top, x, y }, 1);
    const plane = { kind: 'skyraider' as const, x: 400, y: 400, size: 75, heading: Math.PI / 2, bank: 0 };
    expect(shapesTouch(craftShape('top', plane), jet(474, 400))).toBe(true); // wing to wing
    expect(shapesTouch(craftShape('top', { ...plane, heading: 0 }), jet(474, 400))).toBe(false);
    for (const t of ['drone', 'interceptor', 'gunship', 'carrier']) expect(shapesTouch(spriteShape('top', t, 400, 400, 70, 0), jet(400, 420)), t).toBe(true);
    for (const t of ['scout', 'needle', 'gunship', 'saucer']) expect(shapesTouch(spriteShape('side', t, 400, 300, 80, 0), jetShape('side', side, 1)), t).toBe(true);
  });
});
