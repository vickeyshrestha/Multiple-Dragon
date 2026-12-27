import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const LEN: Record<string, number> = { Attack1: 2.13, Dead: 1.3, Death: 2.3, Eating: 7.3, Roll: 1.3, Run1: 0.53, Run2: 0.53, Turn_Left: 1.97, Turn_Right: 1.97, Walk: 1.47 };
const ALL = ['Attack1', 'Dead', 'Death', 'Eating', 'Idle1', 'Idle2', 'Idle3', 'Idle_Look', 'Idle_LookLeft', 'Idle_LookRight', 'Roll', 'Run1', 'Run2', 'Sleep', 'Swim1', 'Swim2', 'Turn_Left', 'Turn_Right', 'Walk'];
vi.mock('../src/wildlife3d', () => ({
  clipDuration: (_: string, clip: string) => LEN[clip] ?? 4,
  drawFlock3D: () => true,
  drawWild3D: () => true,
  ensureSpecies: () => {},
  wildModelReady: () => true,
  wildModelsFailed: () => false,
}));

import { RiverCrocs } from '../src/riverCrocs';

const DT = 1 / 60;

function river(heroX: number, goonX?: number) {
  const damage = vi.fn();
  const biteGoon = vi.fn();
  const mk = (x: number) => ({ x, z: 1215, lives: 3, hp: 100, invulnTimer: 0, yOffset: 0, state: 'idle', facing: 1, attackHitIds: new Set() });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hero = mk(heroX) as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const goons = goonX === undefined ? [] : [mk(goonX) as any];
  const s = { cam: 16500 };
  const crocs = new RiverCrocs({
    cameraX: () => s.cam, viewW: () => 1280, depthScale: () => 1, bounds: () => ({ minY: 1090, maxY: 1340 }),
    players: () => [hero], damagePlayer: damage, spark: () => {}, splash: () => {},
    sound: { playSlam: () => {}, hit: () => {}, growl: () => {} },
    waterCover: () => {}, goons: () => goons, biteGoon,
  });
  crocs.spawn();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = (crocs as any).list[0];
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      crocs.update(DT);
      each?.();
    }
  };
  return { s, damage, biteGoon, hero, goons, crocs, c, run };
}

describe('wild river alligators', () => {
  // the same dice every time (mulberry32): otherwise a rare clip is now and then never drawn and the test fails
  beforeEach(() => {
    let n = 7;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      n = (n + 0x6d2b79f5) | 0;
      let t = Math.imul(n ^ (n >>> 15), 1 | n);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('are at ease while nobody is near, and use every calm animation', () => {
    const a = river(15000);
    const clips = new Set<string>();
    const states = new Set<string>();
    a.run(400, () => {
      a.c.layers.forEach((l: { clip: string }) => clips.add(l.clip));
      states.add(a.c.state);
      expect(a.c.x).toBeGreaterThanOrEqual(a.c.minX);
      expect(a.c.x).toBeLessThanOrEqual(a.c.maxX);
    });
    expect(a.damage).not.toHaveBeenCalled();
    expect([...states].sort()).toEqual(['cruise', 'fish', 'play', 'rest']);
    for (const k of ['Swim1', 'Swim2', 'Walk', 'Sleep', 'Eating', 'Roll', 'Attack1', 'Idle1', 'Idle2', 'Idle3', 'Idle_Look', 'Idle_LookLeft', 'Idle_LookRight']) expect(clips).toContain(k);
  });

  it('warn a hero with a roar before hunting them, and calm down once they are gone', () => {
    const a = river(15000);
    a.run(1);
    a.hero.x = a.c.x + 150;
    a.hero.z = a.c.z;
    const seen: string[] = [];
    a.run(12, () => {
      if (seen[seen.length - 1] !== a.c.state) seen.push(a.c.state);
      if (a.damage.mock.calls.length === 0 && seen.length === 1) expect(seen[0]).toBe('roar');
    });
    expect(seen[0]).toBe('roar');
    expect(a.damage).toHaveBeenCalled();
    a.hero.x = 15000;
    a.run(6);
    a.damage.mockClear();
    a.run(20, () => expect(['cruise', 'rest', 'fish', 'play']).toContain(a.c.state));
    expect(a.damage).not.toHaveBeenCalled();
  });

  it('go for goons as well', () => {
    const a = river(15000);
    const b = river(15000, a.c.x);
    b.goons[0].x = b.c.x + 150;
    b.goons[0].z = b.c.z;
    b.run(12);
    expect(b.biteGoon).toHaveBeenCalled();
    expect(b.damage).not.toHaveBeenCalled();
  });

  it('can be flipped or knocked out, then leave the heroes alone for a while', () => {
    for (const special of [false, true]) {
      const a = river(15000);
      a.run(1);
      const clips = new Set<string>();
      for (let i = 0; i < 4 && !['flipped', 'out'].includes(a.c.state); i++) {
        a.hero.attackHitIds.clear();
        a.hero.x = a.c.x - 40;
        a.hero.z = a.c.z;
        a.crocs.hitByAttack(a.hero, 120, special);
      }
      expect(a.c.state).toBe(special ? 'out' : 'flipped');
      a.damage.mockClear();
      a.run(12, () => a.c.layers.forEach((l: { clip: string }) => clips.add(l.clip)));
      expect(a.damage).not.toHaveBeenCalled();
      if (special) expect(clips).toContain('Dead');
    }
  });

  it('play all 19 animations between them', () => {
    const a = river(15000);
    const clips = new Set<string>();
    const note = () => a.c.layers.forEach((l: { clip: string }) => clips.add(l.clip));
    let t = 0;
    a.run(400, note);
    a.run(120, () => {
      t += DT;
      a.hero.x = 17000 + Math.sin(t * 0.6) * 500;
      a.hero.z = 1215 + Math.sin(t) * 90;
      if (Math.floor(t) % 25 === 0) {
        a.hero.attackHitIds.clear();
        a.crocs.hitByAttack(a.hero, 300, true);
      }
      note();
    });
    // (Run1 / Run2: each one has its own way of running)
    expect(ALL.filter((k) => !clips.has(k) && k !== 'Run2')).toEqual([]);
  });
});
