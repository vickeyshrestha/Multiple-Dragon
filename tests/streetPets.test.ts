import { describe, expect, it, vi } from 'vitest';

const drawn = vi.fn((..._: unknown[]) => true);
vi.mock('../src/wildlife3d', () => ({ drawWild3D: (...a: unknown[]) => drawn(...a), warmSpecies: () => {}, wildModelReady: () => true }));
import { StreetPets, type PetWave } from '../src/streetPets';

function street() {
  const pets = new StreetPets({
    cameraX: () => 0, viewW: () => 9000, laneTop: () => 400, laneBottom: () => 680, depthScale: () => 1, slope: () => 0,
    players: () => [], enemies: () => [], isBoss: () => false, spark: () => {}, sound: { voice: () => {}, cage: () => {}, hit: () => {}, bite: () => {} },
  });
  const waves: PetWave[] = Array.from({ length: 9 }, (_, i) => ({ lockX: i * 900, triggerX: i * 900, cleared: false, spawned: false }));
  pets.reset(1, waves);
  const texts: string[] = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'fillText' ? (t: string) => texts.push(t) : () => {}), set: () => true }) as CanvasRenderingContext2D;
  pets.setContext(ctx);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { pets, list: (pets as any).pets as any[], texts, size: (sp: string) => (pets as any).cageSize({ sp }) as number[] };
}

describe('caged street animals', () => {
  it('each get a cage that fits them', () => {
    const { size } = street();
    const [lab, badger, dachshund] = ['labrador', 'badger', 'dachshund'].map(size);
    expect(lab[1]).toBeGreaterThan(0.717); // taller than the dog in it
    expect(lab[2]).toBeGreaterThan(1.1); // and as long
    expect(badger[1]).toBeLessThan(lab[1]);
    expect(dachshund[0]).toBeLessThan(badger[0]);
  });

  it('stand between the two halves of the cage, under a FREE ME sign that goes away once freed', () => {
    const s = street();
    const draw = () => {
      drawn.mockClear();
      s.texts.length = 0;
      s.pets.drawables().forEach((d) => d.draw());
    };
    draw();
    const first = drawn.mock.calls.slice(0, 3).map((c) => c[1] as { species: string; part?: string });
    expect(first.map((o) => o.part ?? 'animal')).toEqual(['back', 'animal', 'front']);
    expect(s.texts).toEqual(s.list.map(() => 'FREE ME'));
    for (const p of s.list) p.state = 'free';
    draw();
    expect(s.texts).toEqual([]);
  });
});
