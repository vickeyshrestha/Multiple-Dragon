import { describe, expect, it, vi } from 'vitest';

const LEN: Record<string, number> = { Attack: 2.21, Death: 3.04, Hit: 1.46, Idle: 20.83, Run: 0.83, Slash: 1.88, Turn_Left: 2.38, Turn_Right: 2.38, Walk: 1.67 };
vi.mock('../src/wildlife3d', () => ({
  clipDuration: (_: string, clip: string) => LEN[clip] ?? 1,
  drawWild3D: () => true,
  ensureSpecies: () => {},
  wildModelReady: () => true,
}));

import { IronStalker, TAIL_LANDS } from '../src/ironStalker';

const DT = 1 / 60;
const EDGE = 11400;

function arena(hp = 480) {
  const damage = vi.fn();
  const hurtGoon = vi.fn();
  const mk = (id: string, x: number, z: number) => ({ id, x, z, lives: 3, hp: 100, invulnTimer: 0, yOffset: 0, state: 'idle', vx: 0, vy: 0, facing: 1, hitFlash: 0 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hero = mk('p1', 10300, 620) as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const goons: any[] = [];
  const s = new IronStalker({
    cameraX: () => 10100, viewW: () => 1280, depthScale: () => 1, bounds: () => ({ minY: 500, maxY: 760 }), edge: () => EDGE,
    players: () => [hero], goons: () => goons, damagePlayer: damage, hurtGoon,
    spark: () => {}, dust: () => {}, blast: () => {}, smoulder: () => {}, shake: () => {},
    sound: { step: () => {}, screech: () => {}, slash: () => {}, slam: () => {}, boom: () => {}, whirr: () => {} },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const en = { ...mk('robot', 11500, 620), type: 'stalker', maxHp: 480, hp } as any;
  s.begin(en);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const peek = s as any;
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) {
      s.update(DT);
      each?.();
    }
  };
  const until = (state: string, seconds = 30) => {
    for (let i = 0; i < seconds * 60 && s.state !== state; i++) s.update(DT);
    expect(s.state).toBe(state);
  };
  return { s, en, hero, goons, damage, hurtGoon, run, until, peek, mk };
}

describe('Iron Stalker', () => {
  it('uses every one of its nine clips in a fight, stays on the flat street and blends cleanly', () => {
    const a = arena();
    const clips = new Set<string>();
    let t = 0;
    const look = () => {
      t += DT;
      const m = a.s.ppm(a.en.z);
      for (const l of a.peek.layers) clips.add(l.clip);
      expect(a.peek.layers.reduce((n: number, l: { weight: number }) => n + l.weight, 0)).toBeCloseTo(1, 3);
      if (a.s.state !== 'arrive' && t > 6) expect(a.en.x).toBeLessThanOrEqual(EDGE - 2.5 * m);
      expect(a.en.z).toBeGreaterThanOrEqual(530);
      expect(a.en.z).toBeLessThanOrEqual(712);
    };
    // the hero runs from one end of the street to the other
    for (let i = 0; i < 16; i++) {
      a.run(5, () => {
        const to = i % 2 ? 11250 : 10200;
        a.hero.x += Math.sign(to - a.hero.x) * Math.min(6, Math.abs(to - a.hero.x));
        look();
      });
      if (i === 6) a.s.hurt(200);
    }
    // ...and then stands right in front of it
    a.run(15, () => {
      a.hero.x = a.en.x + Math.cos(a.s.yaw) * 1.9 * a.s.ppm(a.en.z);
      a.hero.z = a.en.z;
      look();
    });
    expect(a.damage).toHaveBeenCalled();
    a.en.hp = 0;
    a.s.die();
    a.run(4, () => a.peek.layers.forEach((l: { clip: string }) => clips.add(l.clip)));
    expect([...clips].sort()).toEqual(Object.keys(LEN).sort());
  });

  it('brings its tail down only after a clear warning, and a hero who leaves the spot is safe', () => {
    for (const dodge of [false, true]) {
      const a = arena();
      a.until('hunt');
      a.peek.enter('hunt');
      a.hero.x = a.en.x - 3.8 * a.s.ppm(a.en.z);
      a.hero.z = a.en.z;
      a.peek.tail();
      let hitAt = -1;
      let t = 0;
      a.run(1.8, () => {
        t += DT;
        if (dodge && t > 0.55) a.hero.z = 750;
        if (hitAt < 0 && a.damage.mock.calls.length) hitAt = t;
      });
      if (dodge) expect(a.damage).not.toHaveBeenCalled();
      else expect(hitAt).toBeGreaterThan(TAIL_LANDS - 0.05);
    }
  });

  it('jumping over the claw works, and its blows hit goons in the way too', () => {
    const a = arena();
    a.until('hunt');
    const m = a.s.ppm(a.en.z);
    a.hero.x = a.en.x - 2 * m;
    a.hero.z = a.en.z;
    a.hero.yOffset = -80;
    a.goons.push(a.mk('goon', a.en.x - 2.4 * m, a.en.z));
    a.peek.slash();
    a.run(1);
    expect(a.damage).not.toHaveBeenCalled();
    expect(a.hurtGoon).toHaveBeenCalledTimes(1);
  });

  it('staggers after enough damage, not from a single jab', () => {
    const a = arena();
    a.until('hunt');
    a.s.hurt(20);
    expect(a.s.state).not.toBe('hit');
    a.s.hurt(90);
    expect(a.s.state).toBe('hit');
    a.run(2);
    expect(a.s.state).not.toBe('hit');
  });

  it('turns round without a jump in where it is facing', () => {
    const a = arena();
    a.until('hunt');
    a.hero.x = a.en.x + 150;
    a.hero.z = a.en.z;
    a.until('turn', 3);
    // what the viewer sees: its heading plus what the clip has turned so far
    const seen = () => {
      const l = a.peek.layers.find((q: { clip: string }) => q.clip.startsWith('Turn'));
      return a.s.yaw + (l ? Math.sign(a.peek.turnBy) * (Math.PI / 2) * Math.min(1, l.time / 2.38) : 0);
    };
    let last = seen();
    a.run(2.4, () => {
      if (a.s.state !== 'turn' && a.s.state !== 'hunt') return;
      const now = seen();
      expect(Math.abs(Math.atan2(Math.sin(now - last), Math.cos(now - last)))).toBeLessThan(0.12);
      last = now;
    });
    expect(Math.cos(a.s.yaw)).toBeGreaterThan(0.7);
  });
});
