import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AirForceOneFlyby, FLYBY_TIME } from '../src/airForceOne3d';
import { EnemySquad, Rota, type SquadEnemy } from '../src/enemySquad';
import { JetOutro, MOOD_JUNGLE } from '../src/shmupCinematic';
import { roadSurface, roadTextures } from '../src/urbanRoad3d';

const DT = 1 / 60;

describe('the closing cutscene of the jet stages', () => {
  it('stays on while the squadron talks, then flies off, and never hands back to the game', () => {
    for (const talk of [0, 5, 40]) {
      const o = new JetOutro('top', MOOD_JUNGLE);
      o.start();
      let t = 0;
      for (; t < 90 && !o.ended; t += DT) {
        o.update(DT, t < talk);
        expect(o.on).toBe(true);
      }
      expect(o.ended).toBe(true);
      expect(t).toBeGreaterThan(talk);
      expect(t).toBeLessThan(Math.max(2.2, talk) + 3.6);
      for (let i = 0; i < 600; i++) o.update(DT, false); // through the fade
      expect(o.on).toBe(true);
    }
  });
});

it('ends even if the radio never goes quiet', () => {
  const o = new JetOutro('side', MOOD_JUNGLE);
  o.start();
  let t = 0;
  for (; t < 120 && !o.ended; t += DT) o.update(DT, true);
  expect(t).toBeLessThan(65);
});

describe('Air Force One', () => {
  it('takes 40 seconds from the bottom edge to the top edge, always moving up, leaning both ways', () => {
    const f = new AirForceOneFlyby();
    f.start();
    const [W, H] = [1280, 720];
    const L = Math.min(H * 0.86, W * 0.8);
    let last = f.pose(W, H);
    expect(last.y - (L / 2) * last.f).toBeCloseTo(H, 0);
    let lo = 0, hi = 0;
    let t = 0;
    for (; t < FLYBY_TIME - DT; t += DT) {
      f.update(DT);
      const p = f.pose(W, H);
      expect(p.y).toBeLessThan(last.y);
      lo = Math.min(lo, p.bank);
      hi = Math.max(hi, p.bank);
      last = p;
    }
    expect(FLYBY_TIME).toBe(40);
    expect(Math.abs(last.y + (L / 2) * last.f)).toBeLessThan(6);
    expect(lo).toBeLessThan(-0.15);
    expect(hi).toBeGreaterThan(0.15);
    for (let i = 0; i < 60; i++) f.update(DT);
    expect(f.on).toBe(false);
  });
});

describe('the 3D enemy aircraft', () => {
  const enemy = (o: Partial<SquadEnemy>): SquadEnemy => ({ on: true, kind: 'mirage', x: 400, y: 200, vx: 0, vy: 200, t: 0, r: 30, flash: 0, ...o });
  const make = (crash: () => void) => new EnemySquad('top', { u: () => 1, H: () => 720, aim: () => Math.PI / 2, crash });

  it('banks into its turns and starts level when an enemy slot is used again', () => {
    const s = make(() => {});
    const e = enemy({ t: 0 });
    s.attitude(e);
    for (let i = 0; i < 96; i++) { e.t += DT; s.update(DT, [e]); }
    e.vx = -300;
    e.vy = 100;
    for (let i = 0; i < 12; i++) { e.t += DT; s.update(DT, [e]); }
    expect(s.attitude(e).heading).toBeGreaterThan(Math.PI / 2); // turning to the left of the screen
    expect(s.attitude(e).bank).toBeGreaterThan(0.1);
    e.t = 0;
    expect(s.attitude(e).bank).toBe(0);
  });

  it('spins down, crashes once and frees the wreck; the saucers leave none', () => {
    let crashes = 0;
    const s = make(() => crashes++);
    s.down(enemy({ t: 1 }));
    s.down(enemy({ kind: null }));
    expect(s.wrecks.filter((w) => w.on).length).toBe(1);
    for (let i = 0; i < 120; i++) s.update(DT, []);
    expect(crashes).toBe(1);
    expect(s.wrecks.some((w) => w.on)).toBe(false);
  });

  it.each(['top', 'side'] as const)('every kind always has a real attitude, from arrival to exit (%s)', (view) => {
    const s = new EnemySquad(view, { u: () => 1, H: () => 720, aim: () => Math.PI / 2, crash: () => {} });
    for (const kind of ['drone', 'skyraider', 'mirage', 'mig', 'apache'] as const)
      for (let n = 0; n < 6; n++) {
        const e = enemy({ kind });
        for (let i = 0; i < 60 * 12; i++) {
          e.t += DT;
          s.update(DT, [e]);
          for (const [k, v] of Object.entries(s.item(e))) if (typeof v === 'number') expect(Number.isFinite(v), `${kind} ${k} at ${e.t}`).toBe(true);
        }
      }
  });

  it('takes turns with the original sprite enemies, which come first', () => {
    const r = new Rota();
    const v = () => r.next('v', [null, 'skyraider']);
    expect([v(), v(), r.next('gunship', [null, 'apache']), v()]).toEqual([null, 'skyraider', null, null]);
  });

  it('models stay small enough for the browser', () => {
    const size = (f: string) => statSync(`public/assets/models/${f}`).size / 1024;
    expect(size('enemy_squad.glb')).toBeLessThan(1300);
    expect(size('air_force_one_lite.glb')).toBeLessThan(size('air_force_one.glb'));
  });
});

describe('the forest street', () => {
  it('is under stages 2-1 and 3-1 only, and the website gets the light pictures', () => {
    expect([1, 2, 3].map(roadSurface)).toEqual(['asphalt', 'forest', 'forest']);
    for (const f of roadTextures('forest')) expect(f).toMatch(/_lite\.webp$/);
    const kb = roadTextures('forest').reduce((n, f) => n + readFileSync(`public${f}`).length / 1024, 0);
    expect(kb).toBeLessThan(700);
  });
});
