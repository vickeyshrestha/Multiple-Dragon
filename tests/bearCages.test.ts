import { expect, it, vi } from 'vitest';

vi.mock('../src/wildlife3d', () => ({ drawWild3D: () => true, warmSpecies: () => {}, wildModelReady: () => true, clipDuration: () => 1 }));
import { BearCages } from '../src/bearCages';
import { Wildlife, type WildZone } from '../src/wildlife';

const waves = [320, 1700, 3150, 4600, 6050, 7500, 9000, 10200, 13800].map((t) => ({ triggerX: t, lockX: t - 100, spawned: false, cleared: false }));

/* eslint-disable @typescript-eslint/no-explicit-any */
it('caged bears: broken out by the heroes, then as dangerous as ever, with twice the health', () => {
  const hero: any = { x: 0, z: 0, facing: 1, lives: 3, hp: 100, invulnTimer: 0, yOffset: 0, state: 'idle', attackHitIds: new Set() };
  const base = { cameraX: () => hero.x - 500, viewW: () => 1280, laneTop: () => 435, laneBottom: () => 685, depthScale: () => 1, players: () => [hero], spark: () => {} };
  const damagePlayer = vi.fn();
  const quiet = { growl: () => {}, snarl: () => {}, bark: () => {}, bellow: () => {}, hit: () => {}, bite: () => {} };
  const wild = new Wildlife({ ...base, viewH: () => 720, walkable: () => ({ minY: 435, maxY: 685 }), slope: () => 0, enemies: () => [], isBoss: () => false, damagePlayer, sound: quiet });
  wild.reset(0, 4);
  const cages = new BearCages({ ...base, release: (x, z, yaw, f) => wild.release('bear', x, z, yaw, f), sound: { cage: () => {}, growl: () => {} } });
  cages.reset(1, waves, 11400);
  expect(cages.active).toBe(false); // Chitwan only
  cages.reset(4, waves, 11400);
  const wagons = (cages as any).wagons as any[];
  expect(wagons.length).toBeGreaterThanOrEqual(2);
  for (const w of wagons) expect(w.x).toBeLessThan(9400); // on the flat road, before the robot

  const bears = () => ((wild as any).leopards as any[]).filter((l) => l.sp === 'bear');
  const hit = () => {
    hero.attackHitIds.clear();
    wild.hitByAttack(hero, 60, false);
    cages.hitByAttack(hero, 60, false);
  };
  hero.x = wagons[0].x - 150;
  hero.z = wagons[0].z;
  for (let i = 0; i < 5; i++) hit();
  expect(bears()).toHaveLength(0);
  hit();
  expect(bears()).toHaveLength(1);
  hit();
  expect(bears()[0].hitsTaken).toBe(0); // safe while it jumps out

  const zone: WildZone = { open: false, cutoff: false, minX: 0, maxX: 11100 };
  for (let t = 0; t < 8 && !damagePlayer.mock.calls.length; t += 1 / 60) wild.update(1 / 60, zone);
  expect(damagePlayer).toHaveBeenCalled(); // it goes for its rescuer too

  let hits = 0;
  while (bears()[0]?.state !== 'leave' && hits < 40) {
    hero.x = bears()[0].x - 60;
    hero.z = bears()[0].z;
    hit();
    hits++;
    for (let t = 0; t < 0.3; t += 1 / 60) wild.update(1 / 60, zone);
  }
  expect(hits).toBe(18);
});
