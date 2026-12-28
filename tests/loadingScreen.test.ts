import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOADING_HEROES, loadingPage, LoadingView, setLoadingHero } from '../src/loadingScreen';
import { ShmupLoader } from '../src/shmupLoader';

const STAGES = ['STAGE 1-1', 'STAGE 1-2', 'STAGE 2-1', 'STAGE 2-2', 'STAGE 3-1', 'STAGE 3-2', 'STAGE 4', 'FINAL STAGE'];
function fakeCtx() {
  const grad = { addColorStop: () => undefined };
  const texts: string[] = [];
  const raw = new Proxy({ measureText: (s: string) => ({ width: s.length * 14 }), fillText: (s: string) => void texts.push(s) } as Record<string, unknown>, {
    get: (t, k: string) => t[k] ?? (k.startsWith('create') ? () => grad : (t[k] = vi.fn())),
    set: (t, k: string, v) => ((t[k] = v), true),
  }) as Record<string, ReturnType<typeof vi.fn>>;
  return { ctx: raw as unknown as CanvasRenderingContext2D, raw, texts };
}
let clock = 1000;
const at = (s: number) => vi.spyOn(performance, 'now').mockReturnValue((clock = s) * 1000);

describe('the loading screen', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has a page of its own, with a picture and tips, for every stage that is loaded', () => {
    const code = ['engine', 'shmupStage', 'sideShmupStage', 'contraStage'].map((f) => readFileSync(`src/${f}.ts`, 'utf8')).join('');
    for (const s of STAGES) {
      expect(code).toContain(`'${s}'`);
      const page = loadingPage(s);
      expect(page.name).not.toBe(s);
      expect(page.tips.length).toBeGreaterThan(1);
      expect(existsSync(`public/select/${page.art}.webp`)).toBe(true);
    }
    expect(new Set(STAGES.map((s) => loadingPage(s).art)).size).toBe(STAGES.length);
    expect(existsSync('public/select/loading_heroes.webp')).toBe(true);
  });
  it('shows the stage, all four fighters and how far it is, on wide and on upright screens', () => {
    for (const f of LOADING_HEROES) for (const [w, h] of [[1280, 720], [720, 1400], [844, 390]]) {
      at(clock + 10);
      setLoadingHero(f.id);
      const { ctx, raw, texts } = fakeCtx();
      const v = new LoadingView('STAGE 2-1');
      at(clock + 3);
      v.draw(ctx, w, h, 0.42, 0.5);
      for (const want of ['STAGE 2-1', 'POKHARA', 'SAROJ', 'KIRAN', 'MANOJ', 'ABHAS', '42%']) expect(texts).toContain(want);
      expect(raw.save.mock.calls.length).toBe(raw.restore.mock.calls.length);
    }
  });
  it('goes on where the screen before it ended, but opens anew for another stage or later on', () => {
    at(clock + 10);
    new LoadingView('STAGE 1-1').draw(fakeCtx().ctx, 1280, 720, 0.55);
    at(clock + 0.5);
    expect(new LoadingView('STAGE 1-1').from).toBe(0.55);
    expect(new LoadingView('STAGE 1-2').from).toBe(0);
    at(clock + 5);
    expect(new LoadingView('STAGE 1-1').from).toBe(0);
  });
  it('lets the bar run full without ever going back', () => {
    const v = vi.spyOn(LoadingView.prototype, 'draw');
    const done = vi.fn();
    let ready = false;
    const l = new ShmupLoader([{ ready: () => true }, { ready: () => ready }], 'STAGE 4', done);
    for (let i = 0; i < 160 && !done.mock.calls.length; i++) {
      if (i === 60) ready = true;
      l.update(1 / 30, 100, 100);
      l.draw(fakeCtx().ctx, 1280, 720);
    }
    expect(done).toHaveBeenCalledTimes(1);
    const bar = v.mock.calls.map((c) => c[3]);
    for (let i = 1; i < bar.length; i++) expect(bar[i]).toBeGreaterThanOrEqual(bar[i - 1]);
    expect(bar[bar.length - 1]).toBe(1);
  });
});
