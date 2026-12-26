import { describe, expect, it, vi } from 'vitest';

const LEN: Record<string, number> = { Attack1: 2.13, Dead: 1.3, Death: 2.3, Eating: 7.3, Roll: 1.3, Run1: 0.53, Run2: 0.53, Turn_Left: 1.97, Turn_Right: 1.97, Walk: 1.47 };
vi.mock('../src/wildlife3d', () => ({
  clipDuration: (_: string, clip: string) => LEN[clip] ?? 4,
  drawWild3D: () => true,
  ensureSpecies: () => {},
  wildModelReady: () => true,
  wildModelsFailed: () => false,
}));

import { BossCrocs, GROUND_TILT } from '../src/bossCrocs';

const DT = 1 / 60;
const CAM = 22300;

function arena(heroes: Array<{ x: number; z: number }>) {
  const s = { talking: true, down: false, leaving: false, master: { x: CAM + 1400, z: 1215, facing: -1 } };
  const damage = vi.fn();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const players = heroes.map((h) => ({ ...h, lives: 3, invulnTimer: 0, yOffset: 0, state: 'idle', facing: 1, attackHitIds: new Set() })) as any[];
  const crocs = new BossCrocs({
    cameraX: () => CAM, viewW: () => 1280, depthScale: () => 1, bounds: () => ({ minY: 1090, maxY: 1340 }),
    players: () => players, damagePlayer: damage, spark: () => {}, splash: () => {},
    sound: { playSlam: () => {}, hit: () => {}, growl: () => {} },
    master: () => s.master, talking: () => s.talking, bossDown: () => s.down, bossLeaving: () => s.leaving, waterCover: () => {},
  });
  crocs.spawn(CAM + 120, CAM + 1160);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list = (): any[] => (crocs as any).list;
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      crocs.update(DT);
      each?.();
    }
  };
  return { s, damage, players, crocs, list, run };
}

describe("Mahanayak's pets", () => {
  it('come in beside him and never attack before the talk is over, even with a hero right there', () => {
    const a = arena([{ x: CAM + 430, z: 1200 }]);
    a.run(7, () => (a.s.master.x = Math.max(CAM + 640, a.s.master.x - 155 * DT)));
    a.run(40);
    expect(a.damage).not.toHaveBeenCalled();
    const [surtee, khainee] = a.list();
    for (const c of [surtee, khainee]) {
      expect(c.state).toBe('wait');
      expect(Math.abs(c.x - a.s.master.x)).toBeLessThan(240);
      expect(Math.cos(c.yaw)).toBeLessThan(-0.9); // looking at the heroes, like him
    }
    expect(khainee.z).toBeLessThan(a.s.master.z);
    expect(surtee.z).toBeGreaterThan(a.s.master.z);
    a.s.talking = false;
    a.run(15);
    expect(a.damage).toHaveBeenCalled();
  });

  it('move and turn smoothly, never sideways, and never through the river banks', () => {
    const a = arena([{ x: CAM + 400, z: 1200 }, { x: CAM + 800, z: 1290 }]);
    a.s.talking = false;
    let t = 0;
    let last = a.list().map((c) => ({ x: c.x, z: c.z, yaw: c.yaw }));
    a.run(2);
    last = a.list().map((c) => ({ x: c.x, z: c.z, yaw: c.yaw }));
    a.run(60, () => {
      t += DT;
      a.players.forEach((p, i) => {
        p.x = CAM + 640 + Math.sin(t * (0.5 + i * 0.2)) * 400;
        p.z = 1215 + Math.sin(t * 0.8 + i) * 90;
      });
      a.list().forEach((c, i) => {
        const q = last[i];
        expect(Math.hypot(c.x - q.x, c.z - q.z)).toBeLessThan(8);
        expect(Math.abs(Math.atan2(Math.sin(c.yaw - q.yaw), Math.cos(c.yaw - q.yaw)))).toBeLessThan(0.13);
        expect(c.z).toBeGreaterThanOrEqual(1120);
        expect(c.z).toBeLessThanOrEqual(1322);
        const sum = c.layers.reduce((n: number, l: { weight: number }) => n + l.weight, 0);
        expect(sum).toBeGreaterThan(0.95);
        expect(sum).toBeLessThan(1.01);
        last[i] = { x: c.x, z: c.z, yaw: c.yaw };
      });
    });
    expect(GROUND_TILT).toBeCloseTo(0.5);
  });

  it('flip after a few hits, are knocked out by a special, and always come back', () => {
    const a = arena([{ x: CAM + 500, z: 1200 }]);
    a.s.talking = false;
    a.run(3);
    const [c] = a.list();
    const hit = (special: boolean) => {
      a.players[0].attackHitIds.clear();
      a.players[0].x = c.x - 40;
      a.players[0].z = c.z;
      a.crocs.hitByAttack(a.players[0], 120, special);
    };
    for (let i = 0; i < 4; i++) hit(false);
    expect(c.state).toBe('flipped');
    a.run(7);
    expect(['flipped', 'rollback', 'out']).not.toContain(c.state);
    hit(true);
    expect(c.state).toBe('out');
    a.run(8);
    expect(['flipped', 'rollback', 'out']).not.toContain(c.state);
  });

  it('stop when he is beaten and follow him out', () => {
    const a = arena([{ x: CAM + 500, z: 1200 }]);
    a.s.talking = false;
    a.run(4);
    a.s.down = true;
    a.run(1);
    a.damage.mockClear();
    a.run(8);
    expect(a.damage).not.toHaveBeenCalled();
    a.s.leaving = true;
    a.run(12);
    expect(a.crocs.active).toBe(false);
  });
});
