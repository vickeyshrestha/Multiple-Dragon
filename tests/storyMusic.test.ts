import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '../src/audio';

const playing = new Set<string>();
const name = (el: HTMLMediaElement) => el.src.split('/').pop()?.split('?')[0] ?? '';

describe('music under the prologue', () => {
  let sound: SoundEngine;
  beforeEach(() => {
    playing.clear();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      if (!this.muted) playing.add(name(this));
      return Promise.resolve();
    });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
      playing.delete(name(this));
    });
    sound = new SoundEngine();
    sound.playIntroMusic();
    sound.unlockAllAudio();
    playing.clear();
  });

  it('stays silent through taps, keys and unmuting', () => {
    sound.beginStory();
    playing.clear();
    sound.unlockAllAudio();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
    window.dispatchEvent(new Event('pointerup'));
    sound.toggleMute();
    sound.toggleMute();
    sound.unlockAllAudio();
    expect([...playing]).toEqual([]);
  });
  it('comes back when the stage begins', () => {
    sound.beginStory();
    playing.clear();
    sound.startMusic(1, true);
    expect(playing.size).toBe(1);
  });
  it('comes back when the player returns to the menu', () => {
    sound.beginStory();
    playing.clear();
    sound.playIntroMusic();
    expect([...playing].join()).toContain('intro');
  });
  it.each([['a jet stage', (s: SoundEngine) => s.playShmupMusic(false)], ['the credits', (s: SoundEngine) => s.playEndingMusic()]])('comes back for %s after a story page', (_, play) => {
    sound.beginStory();
    playing.clear();
    play(sound);
    expect(playing.size).toBe(1);
    sound.toggleMute();
    playing.clear();
    sound.toggleMute();
    expect(playing.size).toBe(1); // unmuting works again too
  });
});
