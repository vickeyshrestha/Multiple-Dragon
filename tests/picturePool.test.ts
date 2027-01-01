import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { PicturePool, pictureGroup } from '../src/picturePool';
import { BufferFit } from '../src/glBuffer';
import { SECTION_FILES } from '../src/fetchAhead';

const MB = 1048576;
const names = ['saroj_hd/a.png', 'saroj_hd/b.png', 'kiran_hd/a.png', 'bhim/a.png', 'vickey_01.png', 'props/croc.png', 'broken/x.png'];
/** every picture is 512x512 = 1 MB */
function pool(limitMB = 100) {
  let t = 0;
  const closed: string[] = [];
  const made: string[] = [];
  const make = vi.fn((src: string) => {
    if (src.includes('broken')) return Promise.reject(new Error('no'));
    made.push(src);
    return Promise.resolve({ width: 512, height: 512, close: () => closed.push(src) } as unknown as ImageBitmap);
  });
  const p = new PicturePool(() => names, (n) => `/s/${n}`, make, limitMB * MB, () => t);
  return { p, closed, made, make, later: (ms: number) => (t += ms) };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('iPhone sprite pictures', () => {
  it('groups fighters by folder and leaves the mixed folders loose', () => {
    expect(pictureGroup('goons/punk/w1.png')).toBe('goons/punk');
    expect(pictureGroup('vickey_01.png')).toBe('');
    expect(pictureGroup('props/croc.png')).toBe('');
  });

  it('a stage gets its fighters ready and closes those of the stage before', async () => {
    const { p, closed } = pool();
    await p.stage(['saroj_hd', 'bhim']);
    expect(p.megabytes).toBe(3);
    expect(p.get('saroj_hd/a.png')!.naturalWidth).toBe(512);
    expect(p.get('saroj_hd/a.png')!.complete).toBe(true);
    await p.stage(['kiran_hd', 'bhim']);
    expect(closed).toEqual(['/s/saroj_hd/a.png', '/s/saroj_hd/b.png']);
    expect(p.megabytes).toBe(2);
  });

  it('a picture that is not here is fetched with its whole group, while its element is drawn', async () => {
    const { p, made } = pool();
    expect(p.get('kiran_hd/a.png')).toBeUndefined();
    expect(p.get('saroj_hd/a.png')).toBeUndefined();
    await settle();
    expect(made).toContain('/s/saroj_hd/b.png');
    expect(p.get('kiran_hd/a.png')).toBeDefined();
  });

  it('a file that cannot be made is not tried for ever', async () => {
    const { p, make } = pool();
    for (let i = 0; i < 4; i++) {
      expect(p.get('broken/x.png')).toBeUndefined();
      await settle();
    }
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('over the limit only pictures not drawn for a while go', async () => {
    const { p, closed, later } = pool(2);
    await p.stage(['saroj_hd']);
    later(30000);
    p.get('saroj_hd/a.png');
    p.get('vickey_01.png');
    await settle();
    expect(closed).toEqual(['/s/saroj_hd/b.png']);
    p.get('props/croc.png'); // (all others were drawn just now: nobody is closed under the player's eyes)
    await settle();
    expect(closed.length).toBe(1);
  });

  it('after a GPU reset every picture is made again', async () => {
    const { p, make } = pool();
    await p.stage(['saroj_hd']);
    p.renew();
    expect(p.get('saroj_hd/a.png')).toBeUndefined();
    await settle();
    await settle();
    expect(p.get('saroj_hd/a.png')).toBeDefined();
    expect(make).toHaveBeenCalledTimes(4);
  });

  it('a section beginning lets everything go', async () => {
    const { p } = pool();
    await p.stage(['saroj_hd', 'kiran_hd']);
    p.clear();
    expect(p.megabytes).toBe(0);
  });
});

describe('shared 3D drawing buffer', () => {
  it('grows at once, and on iPhones shrinks when the big picture is gone', () => {
    let t = 1;
    const b = new BufferFit(true, () => t);
    expect(b.need(1375, 1000)).toBe(true);
    expect([b.w, b.h]).toEqual([1408, 1024]);
    let changed = 0;
    for (let i = 0; i < 300; i++) {
      t += 16;
      if (b.need(480, 360)) changed++;
      expect(b.w >= 480 && b.h >= 360).toBe(true);
    }
    expect(changed).toBe(1);
    expect([b.w, b.h]).toEqual([512, 384]);
  });

  it('keeps its size while the big picture is still drawn, and always on computers', () => {
    let t = 1;
    const phone = new BufferFit(true, () => t);
    const pc = new BufferFit(false, () => t);
    phone.need(1375, 1000);
    pc.need(1375, 1000);
    for (let i = 0; i < 300; i++) {
      t += 16;
      expect(phone.need(i % 2 ? 480 : 1375, i % 2 ? 360 : 1000)).toBe(false);
      expect(pc.need(480, 360)).toBe(false);
    }
  });
});

it('every file that is downloaded ahead exists', () => {
  for (const f of Object.values(SECTION_FILES).flat()) expect(existsSync(`public${f}`), f).toBe(true);
  expect(readFileSync('src/engine.ts', 'utf8')).toContain("readySection('2-2'");
});
