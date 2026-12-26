import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'nepal_arcade_graphics_v1';
const load = () => import('../src/graphicsSettings'); // settings are read once, at import

beforeEach(() => vi.resetModules());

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
});
