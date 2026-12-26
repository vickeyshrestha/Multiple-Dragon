import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blowTrees, treeWind } from '../src/windTree';

const glb = (name: string) => {
  const b = readFileSync(`public/assets/models/${name}`);
  return { size: b.length, json: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) };
};
const triangles = (j: { meshes: Array<{ primitives: Array<{ indices: number }> }>; accessors: Array<{ count: number }> }) =>
  j.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + j.accessors[p.indices].count / 3, 0);

describe('animated trees', () => {
  it('stay light, keep their wind loop, and Chitwan gets the lighter one', () => {
    const street = glb('wind_tree.glb');
    const chitwan = glb('wind_tree_chitwan.glb');
    for (const t of [street, chitwan]) {
      expect(t.size).toBeLessThan(1_400_000);
      expect(t.json.animations).toHaveLength(1);
      expect(t.json.skins[0].joints.length * 3).toBeLessThanOrEqual(2048); // (the width of its pose texture)
    }
    expect(triangles(street.json)).toBeLessThan(11000);
    expect(triangles(chitwan.json)).toBeLessThan(6000);
  });

  it('swing faster in a storm, and never jump when the weather turns', () => {
    const step = (wind: number) => {
      const a = treeWind.uLoop.value;
      blowTrees(1 / 60, wind, -1);
      return treeWind.uLoop.value - a;
    };
    const breeze = step(0.3);
    const storm = step(1.5);
    expect(storm).toBeGreaterThan(breeze * 1.8);
    expect(storm).toBeLessThan(0.02);
  });
});
