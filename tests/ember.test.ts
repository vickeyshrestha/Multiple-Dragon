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
    for (; fight.on && t < 240; t += DT) step((1900 / 100) * DT); // about as fast as a careful player
    expect(fight.on).toBe(false);
    expect(said).toEqual(['asleep', 'wake', 'perch', 'fakeDead', 'rage', 'down']);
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
