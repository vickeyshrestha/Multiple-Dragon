import { statSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareTitleFilm, runTitleFilm, TITLE_FILM_URL, type TitleFilm } from '../src/titleFilm';

describe('opening film', () => {
  let screen: HTMLElement, video: HTMLVideoElement, film: TitleFilm, allowSound: boolean;
  let onEnd: ReturnType<typeof vi.fn<() => void>>;
  const state = { t: 0, moving: true };
  const begin = async (muted = false) => {
    video = prepareTitleFilm();
    Object.defineProperty(video, 'currentTime', { get: () => state.t });
    Object.defineProperty(video, 'duration', { get: () => 10 });
    Object.defineProperty(video, 'ended', { get: () => state.t >= 10 });
    film = runTitleFilm(screen, video, { muted, onEnd });
    await vi.advanceTimersByTimeAsync(0);
  };
  const run = async (s: number) => {
    for (let i = 0; i < s * 10; i++) {
      if (state.moving) state.t = Math.min(10, state.t + 0.1);
      await vi.advanceTimersByTimeAsync(100);
    }
  };
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(state, { t: 0, moving: true });
    allowSound = true;
    onEnd = vi.fn<() => void>();
    screen = document.body.appendChild(document.createElement('div'));
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      return allowSound || this.muted ? Promise.resolve() : Promise.reject(new Error('NotAllowedError'));
    });
  });
  afterEach(() => {
    screen.remove();
    vi.advanceTimersByTime(3000);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the logo just before the end, then clears itself away', async () => {
    await begin();
    await run(8);
    expect(screen.classList.contains('filming')).toBe(true);
    await run(1.2);
    expect(screen.classList.contains('filming')).toBe(false);
    expect(onEnd).not.toHaveBeenCalled();
    await run(3);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(screen.querySelector('video')).toBeNull();
    expect(film.press(true)).toBe(false); // the press now starts the game
  });
  it('a press skips it', async () => {
    await begin();
    await run(2);
    expect(film.press(true)).toBe(true);
    expect(screen.classList.contains('filming')).toBe(false);
    expect(film.press(true)).toBe(false);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it('where the browser forbids sound it runs silently; the first press turns the sound on, the second skips', async () => {
    allowSound = false;
    await begin();
    expect(video.muted).toBe(true);
    expect(screen.textContent).toContain('SOUND');
    await run(1);
    allowSound = true;
    expect(film.press(true)).toBe(true);
    expect(video.muted).toBe(false);
    expect(screen.classList.contains('filming')).toBe(true);
    film.press(true);
    expect(screen.classList.contains('filming')).toBe(false);
  });
  it('a controller press skips even a silent film, as it may not turn sound on', async () => {
    allowSound = false;
    await begin();
    film.press(false);
    expect(screen.classList.contains('filming')).toBe(false);
  });
  it('stays silent when the player has muted the game', async () => {
    await begin(true);
    expect(video.muted).toBe(true);
    expect(screen.textContent).toContain('SKIP');
  });
  it.each([['never starts', 0], ['gets stuck', 3]])('a film that %s does not hold up the game', async (_, s) => {
    await begin();
    await run(s);
    state.moving = false;
    await run(3.5);
    expect(screen.classList.contains('filming')).toBe(false);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it('is a reasonable download', () => {
    expect(statSync(`public${TITLE_FILM_URL}`).size).toBeLessThan(4_000_000);
    expect(statSync('public/title-bg.jpg').size).toBeLessThan(400_000);
  });
});
