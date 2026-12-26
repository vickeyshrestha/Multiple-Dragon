import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'nepal_arcade_graphics_v1';
const load = () => import('../src/graphicsSettings'); // settings are read once, at import

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const phone = (ua: string, touch = 5, w = 0, h = 0) => {
  vi.stubGlobal('navigator', { userAgent: ua, maxTouchPoints: touch });
  vi.stubGlobal('screen', { width: w, height: h });
};

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('graphics settings', () => {
  it('first launch is MAXIMUM', async () => {
    expect((await load()).getGraphicsSettings().preset).toBe('MAXIMUM');
  });

  it('keeps a saved LOW choice across launches', async () => {
    (await load()).applyGraphicsPreset('LOW');
    vi.resetModules();
    const s = (await load()).getGraphicsSettings();
    expect(s).toMatchObject({ preset: 'LOW', shadowQuality: 'SIMPLE', resolutionScale: 'PERFORMANCE', bloomAndLighting: false });
  });

  it('keeps a HIGH choice made after MAXIMUM became the default', async () => {
    (await load()).applyGraphicsPreset('HIGH');
    vi.resetModules();
    expect((await load()).getGraphicsSettings().preset).toBe('HIGH');
  });

  it('survives damaged saved settings', async () => {
    localStorage.setItem(KEY, '{oops');
    expect((await load()).getGraphicsSettings().preset).toBe('MAXIMUM');
  });

  it('MAXIMUM-only features switch off with the preset', async () => {
    const g = await load();
    expect(g.isMaxFeatureOn('softShadows')).toBe(true);
    g.setMaxFeature('softShadows', false);
    expect(g.isMaxFeatureOn('softShadows')).toBe(false);
    expect(g.isMaxFeatureOn('cloudShadows')).toBe(true);
    g.applyGraphicsPreset('HIGH');
    expect(g.isMaxFeatureOn('cloudShadows')).toBe(false);
  });

  it('turning everything down by hand reads as LOW', async () => {
    const g = await load();
    g.updateGraphicsSettings({ bloomAndLighting: false, shadowQuality: 'SIMPLE', weatherAndShaders: 'LOW', resolutionScale: 'PERFORMANCE' });
    expect(g.getGraphicsSettings().preset).toBe('LOW');
  });

  it('listeners hear changes until they unsubscribe', async () => {
    const g = await load();
    const cb = vi.fn();
    const off = g.onGraphicsSettingsChange(cb);
    g.applyGraphicsPreset('LOW');
    off();
    g.applyGraphicsPreset('HIGH');
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('iPhones start on LOW, in Safari and in Chrome', async () => {
    for (const ua of [`${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`, `${IPHONE} CriOS/131.0 Mobile/15E148 Safari/604.1`]) {
      localStorage.clear();
      vi.resetModules();
      phone(ua);
      expect((await load()).getGraphicsSettings()).toMatchObject({ preset: 'LOW', resolutionScale: 'PERFORMANCE', shadowQuality: 'SIMPLE' });
    }
  });

  it('an iPhone asking for the desktop site counts too; iPads, Macs and Android keep MAXIMUM', async () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
    const cases: Array<[string, number, number, number, string]> = [
      [mac, 5, 393, 852, 'LOW'],
      [mac, 5, 820, 1180, 'MAXIMUM'],
      [mac, 0, 1512, 982, 'MAXIMUM'],
      ['Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5, 412, 915, 'MAXIMUM'],
    ];
    for (const [ua, touch, w, h, want] of cases) {
      localStorage.clear();
      vi.resetModules();
      phone(ua, touch, w, h);
      expect((await load()).getGraphicsSettings().preset).toBe(want);
    }
  });

  it('moves an iPhone saved on the old MAXIMUM default to LOW once, then keeps what the player picks', async () => {
    (await load()).applyGraphicsPreset('MAXIMUM');
    phone(IPHONE);
    vi.resetModules();
    const g = await load();
    expect(g.getGraphicsSettings().preset).toBe('LOW');
    g.applyGraphicsPreset('MAXIMUM');
    vi.resetModules();
    expect((await load()).getGraphicsSettings().preset).toBe('MAXIMUM');
  });
});
