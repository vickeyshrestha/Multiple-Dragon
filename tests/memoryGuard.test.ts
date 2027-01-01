import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResolutionGovernor, SPEED_SCALES, SpeedGovernor } from '../src/memoryGuard';

const RUN = 'nepal_arcade_run_open_v1';
const load = async () => ({ guard: await import('../src/memoryGuard'), gfx: await import('../src/graphicsSettings') });
/** `seconds` of play at `ms` a frame */
const play = (g: ResolutionGovernor, seconds: number, ms: number, memory = 0.3) => {
  for (let t = 0; t < seconds * 1000; t += ms) g.frame(ms, memory);
  return g.scale;
};

describe('dynamic resolution', () => {
  it('stays sharp at 60 fps', () => expect(play(new ResolutionGovernor(), 60, 16.7)).toBe(1));

  it('goes down while slow, and back up after a good while', () => {
    const g = new ResolutionGovernor();
    expect(play(g, 8, 30)).toBe(0.85);
    expect(play(g, 10, 16.7)).toBe(0.85);
    expect(play(g, 15, 16.7)).toBe(1);
  });

  it('gives the sharpness back when it does not help (Low Power Mode: 30 fps whatever happens)', () => {
    const g = new ResolutionGovernor();
    play(g, 30, 33.3);
    expect(play(g, 60, 33.3)).toBe(1);
  });

  it('goes to the smallest size when memory runs over, whatever the frame rate, and stays there', () => {
    const g = new ResolutionGovernor();
    expect(play(g, 12, 16.7, 1.2)).toBe(0.7);
    expect(play(g, 60, 16.7, 0.9)).toBe(0.7);
  });
});

describe('60 fps on every other device', () => {
  const run = (g: SpeedGovernor, seconds: number, ms: (scale: number) => number) => {
    for (let t = 0; t < seconds * 1000; ) {
      const m = ms(g.scale);
      g.frame(m);
      t += m;
    }
    return g.scale;
  };
  /** what a 60 Hz screen shows of a picture that takes `work` ms */
  const refresh = (work: number) => Math.ceil(work / 16.7) * 16.7;
  const least = SPEED_SCALES[SPEED_SCALES.length - 1];

  it('a fast device keeps the sharp picture', () => {
    expect(run(new SpeedGovernor(), 60, () => 16.7)).toBe(1);
    expect(run(new SpeedGovernor(), 60, () => 8.3)).toBe(1);
  });
  it('finds the largest size that holds 60 fps, within a few seconds', () => {
    expect(run(new SpeedGovernor(), 12, (k) => refresh(4 + 16 * k * k))).toBe(0.8);
  });
  it('one step may change nothing on a 60 Hz screen: it goes on until it does', () => {
    expect(run(new SpeedGovernor(), 15, (k) => refresh(8 + 20 * k * k))).toBeLessThanOrEqual(0.67);
  });
  it('is sharp again when a smaller picture does not help', () => {
    const g = new SpeedGovernor();
    expect(run(g, 12.9, () => 33.4)).toBe(least);
    expect(run(g, 60, () => 33.4)).toBe(1);
  });
  it('does not go up and down all the time', () => {
    const g = new SpeedGovernor(), seen: number[] = [];
    run(g, 300, (k) => (seen.push(k), refresh(4 + 16 * k * k)));
    expect(seen.filter((k, i) => i && k !== seen[i - 1]).length).toBeLessThanOrEqual(3);
  });
});

describe('crash memory (iPhone)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', maxTouchPoints: 5 });
  });
  afterEach(() => {
    // the listeners of this test's module must not see the next one's run as open
    window.dispatchEvent(new Event('pagehide'));
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('a page that died in the middle of a run comes back lighter, once, and says so', async () => {
    (await load()).guard.guardFrame(16);
    expect(localStorage.getItem(RUN)).toMatch(/3D \d+ MB/);
    vi.resetModules();
    const { guard, gfx } = await load();
    const told = vi.fn();
    guard.onGraphicsLowered(told);
    expect(told).toHaveBeenCalledTimes(1);
    expect(gfx.getGraphicsSettings()).toMatchObject({ preset: 'HIGH', maxScale: 0.85 });
    expect(localStorage.getItem(RUN)).toBeNull();
  });

  it('the note says where it happened, for ?diag=1', async () => {
    const a = await load();
    a.guard.guardStageStart('stage 4');
    a.guard.guardFrame(16);
    vi.resetModules();
    const b = await load();
    expect(b.guard.guardReadout()).toMatch(/last crash: stage 4, \d+ s in/);
  });

  it('a phone that old crashes had turned down gets the full look back, once', async () => {
    await load();
    localStorage.removeItem('nepal_arcade_graphics_iphone_forgiven_v1');
    localStorage.setItem('nepal_arcade_graphics_v1', JSON.stringify({ preset: 'LOW', shadowQuality: 'SIMPLE', bloomAndLighting: false, weatherAndShaders: 'LOW', resolutionScale: 'PERFORMANCE', maxScale: 0.7 }));
    localStorage.setItem(RUN, '1');
    vi.resetModules();
    const { gfx } = await load();
    expect(gfx.getGraphicsSettings()).toMatchObject({ preset: 'HIGH', shadowQuality: 'REALISTIC', bloomAndLighting: true, maxScale: 1 });
    gfx.stepDownGraphics();
    vi.resetModules();
    expect((await load()).gfx.getGraphicsSettings().maxScale).toBe(0.85);
  });

  it('leaving the page or ending the run is not a crash', async () => {
    const { guard } = await load();
    guard.guardFrame(16);
    guard.guardRunClosed();
    expect(localStorage.getItem(RUN)).toBeNull();
    guard.guardFrame(16);
    window.dispatchEvent(new Event('pagehide'));
    guard.guardFrame(16);
    expect(localStorage.getItem(RUN)).toBeNull();
    window.dispatchEvent(new Event('pageshow'));
    guard.guardFrame(16);
    expect(localStorage.getItem(RUN)).toMatch(/3D \d+ MB/);
  });
});

it('other devices: no crash notes, and one slow frame changes nothing', async () => {
  vi.resetModules();
  const { guard } = await load();
  expect(guard.guardOn).toBe(false);
  expect(guard.guardFrame(50)).toBe(false);
  expect(localStorage.getItem(RUN)).toBeNull();
});
