import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { TouchPad } from '../src/touchPad';

describe('on-screen pad in the menus', () => {
  let pad: TouchPad;
  beforeEach(() => {
    pad = new TouchPad();
  });

  it('is silent until it is used', () => {
    expect(pad.read()).toBeNull();
  });

  it('PUNCH and JUMP choose, KICK and SPECIAL go back, II is Start: once per press', () => {
    for (const [a, key] of [['atk', 'confirmPressed'], ['jmp', 'confirmPressed'], ['kick', 'backPressed'], ['spc', 'backPressed'], ['start', 'startPressed']] as const) {
      pad.set(a, true);
      const g = pad.read();
      expect([g?.confirmPressed, g?.backPressed, g?.startPressed].filter(Boolean)).toHaveLength(1);
      expect(g?.[key]).toBe(true);
      expect(pad.read()?.[key]).toBe(false); // still held: no second press
      pad.set(a, false);
      expect(pad.read()).toBeNull();
    }
  });

  it('a tap shorter than a frame still counts', () => {
    pad.set('atk', true);
    pad.set('atk', false);
    pad.set('down', true);
    pad.set('down', false);
    expect(pad.read()).toMatchObject({ confirmPressed: true, mz: 1 });
    expect(pad.read()).toBeNull();
  });

  it('a held direction stays, and a slanted push moves only up or down', () => {
    pad.set('right', true);
    expect(pad.read()).toMatchObject({ mx: 1, mz: 0 });
    expect(pad.read()).toMatchObject({ mx: 1, mz: 0 });
    pad.set('up', true);
    expect(pad.read()).toMatchObject({ mx: 0, mz: -1 });
  });

  it('the fighter select asks for no name any more', () => {
    expect(readFileSync('src/main.ts', 'utf8')).not.toContain('player-name');
  });
});
