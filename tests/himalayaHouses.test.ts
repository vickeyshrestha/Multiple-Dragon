import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as preload from '../src/texturePreload';
import { HIMALAYA_ATLASES, HIMALAYA_VILLAGE, HimalayaVillage, VILLAGER_X, VILLAGE_ORDER, YAK_X, houseGeometry } from '../src/himalayaHouses';
import { HIMALAYA_HOUSES } from '../src/himalayaHousesData';
import { STAGE5_WORLD_MAX } from '../src/stage5Assets';

const DIST = 1175, VIEW = 1280, Z = -250;
const project = (p: THREE.Vector3, cx: number) => ({ x: ((p.x - cx) * DIST) / (DIST - p.z) + VIEW / 2, y: 360 - (p.y * DIST) / (DIST - p.z) });
/** the arena of the first Quesadilla fight: camera locked at the wave's lockX */
const miniLock = Number(/lockX: (\d+), count: 1, spawned: false, cleared: false, isBoss: true, bossKind: 'mini'/.exec(readFileSync('src/engine.ts', 'utf8').split('triggerX: 5400,')[1])![1]);

describe('the Himalaya village', () => {
  it('has twelve different houses, each once, and their pictures', () => {
    expect(new Set(VILLAGE_ORDER).size).toBe(12);
    expect([...VILLAGE_ORDER].sort()).toEqual(HIMALAYA_HOUSES.map((h) => h.id).sort());
    for (const url of HIMALAYA_ATLASES) {
      expect(existsSync(`public${url.split('?')[0]}`)).toBe(true);
      expect(preload.STAGE_TEXTURES[5]).toContain(url);
    }
  });

  it('stands close together with equal gaps, inside the stage', () => {
    const gaps = HIMALAYA_VILLAGE.slice(1).map((v, i) => v.left - HIMALAYA_VILLAGE[i].right);
    for (const g of gaps) {
      expect(g).toBeCloseTo(gaps[0], 5);
      expect(g).toBeGreaterThan(15);
      expect(g).toBeLessThan(80);
    }
    expect(HIMALAYA_VILLAGE[HIMALAYA_VILLAGE.length - 1].right).toBeLessThanOrEqual(STAGE5_WORLD_MAX);
  });

  it('shows no part of a house during the first Quesadilla fight', () => {
    expect(miniLock).toBe(5300);
    const village = new HimalayaVillage(-80, Z, 1), cx = miniLock + VIEW / 2, p = new THREE.Vector3();
    village.update(cx, DIST, VIEW);
    for (const m of village.group.children as THREE.Mesh[]) {
      if (!m.visible) continue;
      m.updateMatrixWorld();
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) expect(project(p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld), cx).x).toBeGreaterThan(VIEW);
    }
    village.dispose();
  });

  it('keeps every house level with its place on the street while the camera moves', () => {
    const village = new HimalayaVillage(-80, Z, 1), i = 5, v = HIMALAYA_VILLAGE[i];
    for (const cam of [v.x - 1100, v.x - 640, v.x - 200]) {
      const cx = cam + VIEW / 2;
      village.update(cx, DIST, VIEW);
      const m = village.group.children[i] as THREE.Mesh;
      expect(m.visible).toBe(true);
      expect(project(m.position, cx).x).toBeCloseTo(v.x - cam, 5);
      // and at its size: one sheet px is s screen px at the front
      expect((m.scale.x * DIST) / (DIST - Z)).toBeCloseTo(v.h.s, 6);
    }
    village.update(0, DIST, VIEW);
    expect(village.group.children.some((m) => m.visible)).toBe(false);
    village.dispose();
  });

  it('is made of sound pieces: pictures inside the atlas, the far ends nearer to the middle', () => {
    for (const h of HIMALAYA_HOUSES) {
      for (const [x, y, w, t] of Object.values(h.uv)) {
        expect(x + w).toBeLessThanOrEqual(h.size[0]);
        expect(y + t).toBeLessThanOrEqual(h.size[1]);
      }
      if (h.kind === 'gable') expect(h.h.ridge!).toBeGreaterThan(h.h.roof);
      expect(h.h.roof).toBeGreaterThan(h.h.under);
      for (const i of [0, 1]) expect(h.tip[i]).toBeGreaterThan(h.wall[0][i]);
      const g = houseGeometry(h);
      for (const a of ['position', 'uv', 'color']) for (const n of g.getAttribute(a).array) expect(Number.isFinite(n)).toBe(true);
      g.computeBoundingBox();
      expect(g.boundingBox!.max.z).toBe(0);
      expect(g.boundingBox!.min.z).toBeLessThan(-250);
      // seen from in front, a side wall faces away from the house: its first triangle's normal points outwards
      const pos = g.getAttribute('position'), tri = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(pos, i));
      expect(new THREE.Triangle(tri[0], tri[1], tri[2]).getNormal(new THREE.Vector3()).x).toBeLessThan(-0.9);
    }
  });

  it('hides the dragon behind walls and roofs', () => {
    const village = new HimalayaVillage(-80, Z, 1), v = HIMALAYA_VILLAGE[2];
    const boxes = village.boxes(v.x, DIST, VIEW);
    expect(boxes.length).toBeGreaterThan(2);
    for (const b of boxes) for (const a of ['x', 'y', 'z'] as const) expect(b.max[a]).toBeGreaterThan(b.min[a]);
    expect(village.boxes(1000, DIST, VIEW)).toHaveLength(0);
    village.dispose();
  });

  it('puts villagers and yaks in front of the houses', () => {
    expect(VILLAGER_X).toHaveLength(8);
    expect(YAK_X).toHaveLength(3);
    for (const x of [...VILLAGER_X, ...YAK_X]) expect(HIMALAYA_VILLAGE.some((v) => x > v.left && x < v.right)).toBe(true);
  });
});
