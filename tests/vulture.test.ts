import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ClipMix, planeDepth, vultureProject, vultureUnproject } from '../src/vulture3d';

const DT = 1 / 60;
const sum = (m: ClipMix) => m.layers.reduce((n, l) => n + l.weight, 0);

/** clip names inside a .glb (its JSON chunk) */
function clipsOf(file: string): Set<string> {
  const b = readFileSync(file);
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { animations: Array<{ name: string }> };
  return new Set(json.animations.map((a) => a.name));
}

describe('Chovar ko Giddha (Stage 1-2 mid-boss)', () => {
  it('mixes its clips so the weights always add up to 1, even when changed mid-fade', () => {
    const m = new ClipMix();
    for (let i = 0; i < 400; i++) {
      if (i % 13 === 0) m.play((['Fly_Up', 'Flying', 'Fly_Diving', 'Fly_TakeOff'] as const)[(i / 13) % 4], { fade: 0.4 });
      m.update(DT);
      expect(sum(m)).toBeCloseTo(1, 5);
    }
  });

  it('drops the old clip once the new one is in', () => {
    const m = new ClipMix();
    m.play('Eating', { fade: 0.2 });
    for (let i = 0; i < 30; i++) m.update(DT);
    expect(m.layers.map((l) => l.clip)).toEqual(['Eating']);
  });

  it('projects and unprojects the same point', () => {
    const d = planeDepth(1280, 720);
    const p = vultureProject(3, -2, d, 1280, 720);
    const w = vultureUnproject(p.sx, p.sy, d, 1280, 720);
    expect(w.x).toBeCloseTo(3);
    expect(w.y).toBeCloseTo(-2);
  });

  it('both model files hold every clip the fight plays', () => {
    const src = readFileSync('src/shmupStage.ts', 'utf8');
    const used = new Set([...src.matchAll(/'((?:BR_|Fly_|Idle|Turn_|Walk)\w+|Flying|Eating|Attack|Sitting|Death|Dead)'/g)].map((q) => q[1]));
    expect(used.size).toBeGreaterThan(20);
    for (const f of ['boss_vulture', 'boss_vulture_lite']) {
      const have = clipsOf(`public/assets/models/${f}.glb`);
      for (const c of used) expect(have.has(c), `${f}: ${c}`).toBe(true);
    }
  });
});
