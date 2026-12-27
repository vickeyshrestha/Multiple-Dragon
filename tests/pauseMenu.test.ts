import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { SoundEngine } from '../src/audio';
import { BeatEmUpEngine, PLAYER_MAX_HP, type GameCallbacks } from '../src/engine';
import { applyGraphicsPreset, getGraphicsSettings, MAX_FEATURE_LABELS } from '../src/graphicsSettings';
import { pauseConfirmRects, PauseMenuView, pauseRowRects, type PauseModel, type PausePage, type PauseRow, type Rect } from '../src/pauseMenu';
import { SpriteBank } from '../src/sprites';
import { GamePersistence } from '../src/supabaseClient';

interface Internals {
  paused: boolean;
  pauseMenuIdx: number;
  pauseAssignMode: boolean;
  pauseGfxMode: boolean;
  pauseAssignIdx: number;
  pauseConfirm: { title: string; sel: 0 | 1 } | null;
  running: boolean;
  stageLoad: unknown;
  getPauseOptionsRows(): PauseRow[];
  getPauseMainRows(): PauseRow[];
  drawPauseOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, compact: boolean): void;
}

/** answers any property with a do-nothing function (canvas context, sound engine) */
function stub<T>(props: Record<string, unknown> = {}): T {
  return new Proxy(props, {
    get: (t, k) => (k in t ? t[k as string] : k === 'then' ? undefined : () => undefined),
    set: (t, k, v) => ((t[k as string] = v), true),
  }) as T;
}

function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} };
  const pixels = (w = 1, h = 1) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.ceil(w) * Math.ceil(h) * 4) });
  return stub({
    canvas,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({ setTransform: () => {} }),
    measureText: (s: string) => ({ width: s.length * 8 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h),
    createImageData: pixels,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isContextLost: () => false,
  });
}

const SIZES: Array<[PausePage, number]> = [['main', 3], ['options', 9], ['graphics', 11]];
const centre = (r: Rect) => ({ x: r.x + r.w * 0.2, y: r.y + r.h / 2 });
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('pause menu: where things are', () => {
  it('every row is on the screen, big enough for a finger, and none covers another', () => {
    for (const [page, n] of SIZES) {
      const rects = pauseRowRects(page, n);
      expect(rects).toHaveLength(n);
      rects.forEach((r, i) => {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(1280);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.y + r.h).toBeLessThanOrEqual(660); // the key hints are below
        expect(r.h).toBeGreaterThanOrEqual(44);
        rects.slice(i + 1).forEach((q) => expect(overlap(r, q)).toBe(false));
      });
    }
    const [yes, no] = pauseConfirmRects();
    expect(overlap(yes, no)).toBe(false);
  });

  it('a tap finds its row at any screen size, also with bars at the sides', () => {
    const v = new PauseMenuView();
    for (const [w, h] of [[1280, 720], [640, 360], [1600, 720], [540, 960]]) {
      const s = Math.min(w / 1280, h / 720);
      const at = (p: { x: number; y: number }) => [(w - 1280 * s) / 2 + p.x * s, (h - 720 * s) / 2 + p.y * s] as const;
      for (const [page, n] of SIZES) pauseRowRects(page, n).forEach((r, i) => expect(v.hit(...at(centre(r)), w, h, page, n)?.idx).toBe(i));
      pauseConfirmRects().forEach((r, i) => expect(v.hitConfirm(...at(centre(r)), w, h)).toBe(i));
      expect(v.hit(...at({ x: 1270, y: 700 }), w, h, 'main', 3)).toBeNull();
      expect(v.hitConfirm(...at({ x: 640, y: 100 }), w, h)).toBeNull();
    }
  });

  it('the left arrow of a value goes back, the rest of the row goes on', () => {
    const v = new PauseMenuView();
    const r = pauseRowRects('options', 9)[1];
    const y = r.y + r.h / 2;
    expect(v.hit(r.x + r.w * 0.56, y, 1280, 720, 'options', 9)?.dir).toBe(-1);
    expect(v.hit(r.x + r.w * 0.95, y, 1280, 720, 'options', 9)?.dir).toBe(1);
    expect(v.hit(r.x + 30, y, 1280, 720, 'options', 9)?.dir).toBe(1);
  });

  it('draws every page and the question box, with every label, and leaves the canvas as it was', () => {
    let depth = 0;
    const texts = new Set<string>();
    const ctx = fakeContext(document.createElement('canvas'));
    Object.assign(ctx, { save: () => depth++, restore: () => depth--, fillText: (t: string) => texts.add(t) });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeContext(document.createElement('canvas'))) as never);
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const v = new PauseMenuView();
    v.opened();
    for (const [page, n] of SIZES) {
      const rows: PauseRow[] = Array.from({ length: n }, (_, i) => (i === n - 1 ? { id: 'back', label: `${page} back` } : { id: `r${i}`, label: `${page} ${i}`, value: `value ${i}`, step: [0, 2], off: i % 2 === 0, desc: 'A few words about it' }));
      for (const confirm of [null, { title: 'SURE?', lines: ['one', 'two'], yes: 'YES', no: 'NO', sel: 1 as const }]) {
        const m: PauseModel = { page, rows, sel: 1, stage: 'STAGE 2-1', stats: 'SCORE 1', hero: { name: 'KIRAN', color: '#0f0', portrait: null }, confirm, touch: false };
        for (let f = 0; f < 40; f++, now += 33) v.draw(ctx, 1280, 720, m);
      }
      rows.forEach((r) => expect(texts.has(r.label), r.label).toBe(true));
    }
    for (const t of ['PAUSED', 'OPTIONS', 'GRAPHICS', 'MAXIMUM FEATURES', 'SURE?', 'YES', 'NO', 'KIRAN', 'STAGE 2-1']) expect(texts.has(t), t).toBe(true);
    expect(depth).toBe(0);
  });
});

describe('pause menu: in the game', () => {
let callbacks: { [K in keyof GameCallbacks]-?: Mock<NonNullable<GameCallbacks[K]>> };
let engine: BeatEmUpEngine;
let g: Internals;
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0); // frames are stepped by hand
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  window.innerWidth = 1280;
  window.innerHeight = 720;
  vi.spyOn(console, 'error').mockImplementation(() => {}); // three.js reports the missing GPU
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? fakeContext(this) : null;
  } as never);
  callbacks = {
    onGameOver: vi.fn(), onVictory: vi.fn(), onExitToMenu: vi.fn(), onGraphicsFilterChange: vi.fn(), onDevicesChanged: vi.fn(),
    onToggleFullscreen: vi.fn(), onGraphicsSettingsChanged: vi.fn(), onStageReached: vi.fn(), onStory: vi.fn(),
  };
  engine = new BeatEmUpEngine(document.createElement('canvas'), new SpriteBank(), stub<SoundEngine>({ muted: true }), new GamePersistence(), callbacks);
  g = engine as unknown as Internals;
});
afterEach(() => engine.stop());

  const key = (...codes: string[]) => codes.forEach((code) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
  });
  const play = () => {
    engine.startNewGame(140, PLAYER_MAX_HP, 7, 0, null, 1, 'saroj');
    g.stageLoad = null;
  };
  const row = (id: string) => g.getPauseOptionsRows().findIndex((r) => r.id === id);
  const value = (id: string) => g.getPauseOptionsRows().find((r) => r.id === id)?.value;
  const toRow = (id: string) => {
    while (g.pauseAssignIdx !== row(id)) key('ArrowDown');
  };
  const openGraphics = () => {
    key('Escape', 'ArrowDown', 'Enter');
    toRow('graphics');
    key('Enter');
  };
  const click = (r: Rect, k = 0.2, type = 'pointerdown') => {
    const canvas = (engine as unknown as { canvas: HTMLCanvasElement }).canvas;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 720 }) as DOMRect;
    const e = new MouseEvent(type, { clientX: r.x + r.w * k, clientY: r.y + r.h / 2 });
    Object.defineProperty(e, 'pointerType', { value: 'mouse' });
    canvas.dispatchEvent(e);
  };

  it('Escape or P opens it and resumes; the page knows, so that touch buttons can hide', () => {
    play();
    for (const k of ['Escape', 'KeyP']) {
      key(k);
      expect(g.paused).toBe(true);
      expect(document.body.classList.contains('is-paused')).toBe(true);
      key(k);
      expect(g.paused).toBe(false);
      expect(document.body.classList.contains('is-paused')).toBe(false);
    }
  });

  it('the pause button of phones shows what it will do', () => {
    const btn = document.createElement('button');
    btn.id = 'btn-pause';
    document.body.append(btn);
    play();
    expect(engine.togglePause()).toBe(true);
    expect(btn.textContent).toBe('▶');
    expect(engine.togglePause()).toBe(false);
    expect(btn.textContent).toBe('II');
    btn.remove();
  });

  it('up and down go round, Enter on the first row resumes', () => {
    play();
    key('Escape', 'ArrowUp');
    expect(g.pauseMenuIdx).toBe(2);
    key('ArrowDown');
    expect(g.pauseMenuIdx).toBe(0);
    key('Enter');
    expect(g.paused).toBe(false);
  });

  it('the touch pad moves through it: PUNCH / JUMP choose, KICK / SPECIAL go back', () => {
    play();
    const press = (...acts: Parameters<BeatEmUpEngine['setVirtualInput']>[0][]) => acts.forEach((a) => {
      engine.setVirtualInput(a, true);
      if (['up', 'down', 'left', 'right'].includes(a)) engine.setVirtualInput(a, true); // a finger resting on the pad reports it again and again
      engine.setVirtualInput(a, false);
    });
    engine.togglePause();
    press('down', 'atk');
    expect([g.pauseAssignMode, g.pauseAssignIdx]).toEqual([true, 0]);
    while (g.pauseAssignIdx !== row('graphics')) press('down');
    press('jmp');
    expect(g.pauseGfxMode).toBe(true);
    const was = value('gfx_bloom');
    press('down', 'right');
    expect(value('gfx_bloom')).not.toBe(was);
    press('kick', 'spc');
    expect([g.paused, g.pauseAssignMode]).toEqual([true, false]);
    press('down', 'atk'); // (OPTIONS is still marked)
    expect(g.pauseConfirm).toMatchObject({ sel: 1 });
    press('atk');
    expect(g.pauseConfirm).toBeNull();
    press('kick');
    expect(g.paused).toBe(false);
  });

  it('always opens on its first page again', () => {
    play();
    openGraphics();
    expect([g.pauseAssignMode, g.pauseGfxMode]).toEqual([true, true]);
    engine.togglePause();
    engine.togglePause();
    expect([g.paused, g.pauseAssignMode, g.pauseGfxMode, g.pauseMenuIdx]).toEqual([true, false, false, 0]);
  });

  it('Escape steps back: graphics, options, pause menu, game', () => {
    play();
    openGraphics();
    key('Escape');
    expect([g.pauseAssignMode, g.pauseGfxMode, g.pauseAssignIdx]).toEqual([true, false, row('graphics')]);
    key('Escape');
    expect([g.paused, g.pauseAssignMode]).toEqual([true, false]);
    key('Escape');
    expect(g.paused).toBe(false);
  });

  it('main menu asks first, and NO is preselected', () => {
    play();
    key('Escape', 'ArrowUp', 'Enter');
    expect(g.pauseConfirm).toMatchObject({ title: 'QUIT TO MAIN MENU?', sel: 1 });
    key('Enter');
    expect(g.pauseConfirm).toBeNull();
    expect(callbacks.onExitToMenu).not.toHaveBeenCalled();
    key('Enter', 'ArrowLeft', 'Enter');
    expect(callbacks.onExitToMenu).toHaveBeenCalledTimes(1);
    expect(g.running).toBe(false);
    expect(document.body.classList.contains('is-paused')).toBe(false);
  });

  it('every row explains itself, and its bars fit its value', () => {
    play();
    const check = (rows: PauseRow[]) => rows.forEach((r) => {
      expect(r.desc, r.id).toBeTruthy();
      if (r.step) expect(r.step[0] >= 0 && r.step[0] < r.step[1], r.id).toBe(true);
    });
    check(g.getPauseMainRows());
    key('Escape', 'ArrowDown', 'Enter');
    check(g.getPauseOptionsRows());
    toRow('graphics');
    key('Enter');
    for (const p of ['LOW', 'HIGH', 'MAXIMUM'] as const) {
      applyGraphicsPreset(p);
      check(g.getPauseOptionsRows());
      expect(value('gfx_preset')).toBe(p);
    }
    expect(g.getPauseOptionsRows()).toHaveLength(6 + MAX_FEATURE_LABELS.length); // = the layout of the page
  });

  it('screen filter: right goes through all three and comes back, left undoes it', () => {
    play();
    key('Escape', 'ArrowDown', 'Enter');
    toRow('filter');
    const seen = [0, 1, 2].map(() => {
      const v = value('filter');
      key('ArrowRight');
      return v;
    });
    expect(new Set(seen)).toEqual(new Set(['TRINITRON', 'SCANLINES', 'OFF']));
    expect(value('filter')).toBe(seen[0]);
    key('ArrowRight', 'ArrowLeft');
    expect(value('filter')).toBe(seen[0]);
    expect(callbacks.onGraphicsFilterChange).toHaveBeenCalled();
  });

  it('graphics: every switch changes its setting and is saved', () => {
    play();
    applyGraphicsPreset('HIGH');
    openGraphics();
    for (const [id, read] of [
      ['gfx_bloom', () => getGraphicsSettings().bloomAndLighting],
      ['gfx_shadow', () => getGraphicsSettings().shadowQuality],
      ['gfx_weather', () => getGraphicsSettings().weatherAndShaders],
      ['gfx_res', () => getGraphicsSettings().resolutionScale],
    ] as const) {
      toRow(id);
      const [v, s] = [value(id), read()];
      key('Enter');
      expect(value(id)).not.toBe(v);
      expect(read()).not.toBe(s);
      key('ArrowLeft');
      expect(value(id)).toBe(v);
      expect(read()).toBe(s);
    }
    expect(callbacks.onGraphicsSettingsChanged).toHaveBeenCalledTimes(8);
  });

  it('a MAXIMUM feature turns MAXIMUM on, then switches by itself', () => {
    play();
    applyGraphicsPreset('HIGH');
    openGraphics();
    toRow('gfxmax_tessellation');
    expect(value('gfxmax_tessellation')).toBe('MAX ONLY');
    key('Enter');
    expect(getGraphicsSettings().preset).toBe('MAXIMUM');
    expect(value('gfxmax_tessellation')).toBe('ON');
    key('Enter');
    expect(value('gfxmax_tessellation')).toBe('OFF');
    expect(value('gfxmax_softShadows')).toBe('ON');
  });

  it('works with the mouse: hovering selects, clicking does it, also in the question box', () => {
    play();
    key('Escape');
    click(pauseRowRects('main', 3)[2], 0.2, 'pointermove');
    expect(g.pauseMenuIdx).toBe(2);
    click(pauseRowRects('main', 3)[2]);
    expect(g.pauseConfirm).not.toBeNull();
    click(pauseConfirmRects()[0], 0.5, 'pointermove');
    expect(g.pauseConfirm?.sel).toBe(0);
    click(pauseConfirmRects()[1]);
    expect(g.pauseConfirm).toBeNull();
    click(pauseRowRects('main', 3)[1]);
    expect(g.pauseAssignMode).toBe(true);
    const n = g.getPauseOptionsRows().length;
    const first = value('filter');
    click(pauseRowRects('options', n)[row('filter')], 0.95);
    expect(value('filter')).not.toBe(first);
    click(pauseRowRects('options', n)[row('filter')], 0.56);
    expect(value('filter')).toBe(first);
    click(pauseRowRects('options', n)[row('back')]);
    expect(g.pauseAssignMode).toBe(false);
    click(pauseRowRects('main', 3)[0]);
    expect(g.paused).toBe(false);
  });

  it('draws in the game on every page without an error', () => {
    play();
    const ctx = fakeContext(document.createElement('canvas'));
    key('Escape');
    g.drawPauseOverlay(ctx, 1280, 720, false);
    key('ArrowDown', 'Enter');
    g.drawPauseOverlay(ctx, 1280, 720, false);
    toRow('graphics');
    key('Enter');
    g.drawPauseOverlay(ctx, 1280, 720, false);
  });
});
