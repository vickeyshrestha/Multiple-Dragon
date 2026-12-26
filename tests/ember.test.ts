import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EmberFrame } from '../src/emberDragon3d';
import { EmberFight, type EmberCue, type EmberHost } from '../src/emberFight';

const DT = 1 / 60;

function clipsOf(file: string): string[] {
  const b = readFileSync(file);
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { animations: Array<{ name: string }> };
  return json.animations.map((a) => a.name);
}

function setup() {
  const said: EmberCue[] = [];
  const count = { bullets: 0, hits: 0 };
  const jet = { x: 200, y: 360 };
  const sound = new Proxy({}, { get: () => () => 0 }) as ReturnType<EmberHost['sound']>;
  const fight = new EmberFight({
    W: () => 1280, H: () => 720, u: () => 1, bandY: (f) => 90 + 600 * f, nearest: () => jet, jets: () => [jet],
    hit: () => count.hits++, bullet: () => count.bullets++, fan: () => count.bullets++, ring: () => count.bullets++,
    clearBullets: () => {}, boom: () => {}, sparks: () => {}, shake: () => {}, flash: () => {}, fog: () => 0, say: (c) => said.push(c), sound: () => sound,
  });
  const step = (dmg: number) => {
    fight.update(DT);
    const { x, y } = fight;
    fight.frame = { mouthX: x - 170, mouthY: y - 20, chestX: x - 40, chestY: y, handX: x - 60, handY: y + 30, tailX: x + 200, tailY: y, spanPx: 600 } as EmberFrame;
    if (dmg) fight.damage(dmg);
  };
  return { fight, step, said, count, jet };
}

describe('Piro Achar (Stage 3-2 mid-boss)', () => {
  it('uses every one of the 34 clips in a fight, wins nothing by waiting, and goes down for good', () => {
    const { fight, step, said, count } = setup();
    fight.start(1900);
    let t = 0;
    for (; fight.on && t < 400; t += DT) step((1900 / 100) * DT); // about as fast as a careful player
    expect(fight.on).toBe(false);
    expect(said).toEqual(['asleep', 'wake', 'perch', 'nap', 'napAgain', 'fakeDead', 'rage', 'down']);
    expect(count.bullets).toBeGreaterThan(40);
    const all = clipsOf('public/assets/models/boss_ember.glb').sort();
    expect(all.length).toBe(34);
    expect([...fight.played].sort()).toEqual(all);
    expect(clipsOf('public/assets/models/boss_ember_lite.glb').sort()).toEqual(all);
  });

  it('keeps fighting (never stuck in one move) while nobody shoots', () => {
    const { fight, step } = setup();
    fight.start(1900);
    const modes = new Set<string>();
    let same = 0;
    let last = '';
    for (let i = 0; i < 120 / DT; i++) {
      step(0);
      same = fight.mode === last ? same + DT : 0;
      last = fight.mode;
      modes.add(last);
      expect(same).toBeLessThan(15);
    }
    for (const m of ['hover', 'breath', 'claws', 'climb', 'mark', 'stoop', 'round', 'escort', 'land', 'perch', 'charge']) expect(modes.has(m), m).toBe(true);
  });

  it('naps twice at half health and wakes up with all of it back; the third time he can be beaten', () => {
    const { fight, step } = setup();
    fight.start(1900);
    let full = 0;
    let was = '';
    for (let t = 0; fight.on && t < 400; t += DT) {
      step(40); // far too much firepower: he still gets both naps
      if (fight.mode === 'nap') expect(fight.exposed).toBe(false);
      if (was === 'nap' && fight.mode !== 'nap') {
        full++;
        expect(fight.hp).toBeGreaterThan(fight.max * 0.97);
      }
      was = fight.mode;
    }
    expect(full).toBe(2);
    expect(fight.naps).toBe(2);
    expect(fight.on).toBe(false);
  });

  it('sleeps in peace: no bullets, health only goes up, then the same waking up as at the start', () => {
    const { fight, step, count } = setup();
    fight.start(1900);
    for (let t = 0; fight.mode !== 'nap' && t < 200; t += DT) step(4);
    const [shots, clips] = [count.bullets, new Set<string>()];
    let hp = fight.hp;
    let healing = 0;
    for (; fight.mode === 'nap'; ) {
      step(fight.exposed ? 0 : 50);
      if (fight.mode !== 'nap') break; // awake: he can be hit again
      expect(fight.hp).toBeGreaterThanOrEqual(hp);
      hp = fight.hp;
      if (fight.healing) healing += DT;
      clips.add(fight.mix.layers[fight.mix.layers.length - 1].clip);
    }
    expect(count.bullets).toBe(shots);
    expect(healing).toBeGreaterThan(4);
    expect(healing).toBeLessThan(12);
    for (const c of ['Idle-Sit', 'Sit1', 'Sleep1', 'Sit-Idle', 'Idle4', 'Attack1', 'FlyTakeOff']) expect(clips.has(c), c).toBe(true);
    expect(fight.mode).toBe('hover');
    expect(fight.raged).toBe(false);
  });

  it('naps where he is when he is already on his cloud', () => {
    const { fight, step } = setup();
    fight.start(1900);
    for (let t = 0; fight.mode !== 'perch' && t < 200; t += DT) step(0);
    fight.hp = fight.max * 0.45;
    step(0);
    expect(fight.mode).toBe('nap');
  });

  it('never dies before he has raged, however strong the jets are, and a new fight starts with new naps', () => {
    const { fight, step, said } = setup();
    fight.start(1900);
    for (let t = 0; fight.on && t < 400; t += DT) step(500);
    expect(said.filter((c) => c !== 'perch')).toEqual(['asleep', 'wake', 'nap', 'napAgain', 'fakeDead', 'rage', 'down']);
    fight.start(1900);
    expect([fight.naps, fight.raged, fight.hp]).toEqual([0, false, 1900]);
  });

  it('can not be hurt asleep, playing dead or far behind', () => {
    const { fight, step } = setup();
    fight.start(1000);
    for (let i = 0; i < 60; i++) step(5);
    expect(fight.hp).toBe(1000);
    while (fight.mode !== 'faint') step(2);
    const hp = fight.hp;
    for (let i = 0; i < 60; i++) step(5);
    expect(fight.hp).toBe(hp);
  });

  it('the phone model stays small', () => {
    expect(statSync('public/assets/models/boss_ember_lite.glb').size).toBeLessThan(2.7e6);
  });
});
