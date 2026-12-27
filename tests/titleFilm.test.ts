import { readFileSync, statSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareTitleFilm, REVEAL_LEAD, runTitleFilm, TITLE_FILM_URL, type TitleFilm } from '../src/titleFilm';

const FILE = `public${TITLE_FILM_URL.split('?')[0]}`;

describe('opening film', () => {
  let screen: HTMLElement, video: HTMLVideoElement, film: TitleFilm;
  const state = { t: 0, moving: true };
  const begin = async (songWaiting = false) => {
    video = prepareTitleFilm();
    Object.defineProperty(video, 'currentTime', { get: () => state.t });
    Object.defineProperty(video, 'duration', { get: () => 10 });
    Object.defineProperty(video, 'ended', { get: () => state.t >= 10 });
    film = runTitleFilm(screen, video, { songWaiting });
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
    screen = document.body.appendChild(document.createElement('div'));
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  });
  afterEach(() => {
    screen.remove();
    vi.advanceTimersByTime(3000);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the whole 16:9 picture on an upright phone', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const upright = css.slice(css.indexOf('/* upright phone: the whole 16:9 picture'), css.indexOf('.title-film-hint {'));
    expect(upright).toContain('@container (aspect-ratio < 1)');
    expect(upright).toContain('height: 56.25cqw');
    expect(upright).toContain('object-fit: contain');
    expect(upright).toContain(`1.5s ${REVEAL_LEAD}s`);
  });

  it('shows the logo just before the end, then clears itself away', async () => {
    await begin();
    await run(8);
    expect(screen.classList.contains('filming')).toBe(true);
    await run(1.2);
    expect(screen.classList.contains('filming')).toBe(false);
    await run(3);
    expect(screen.querySelector('video')).toBeNull();
    expect(film.press(true)).toBe(false); // the press now starts the game
  });
  it('never shows the still picture before the film', async () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = /\.filming \.brawl-bg,[^}]*\}/.exec(readFileSync('src/style.css', 'utf8'))?.[0] ?? '';
    const still = screen.appendChild(document.createElement('div'));
    still.className = 'brawl-bg';
    await begin();
    expect(getComputedStyle(still).opacity).toBe('0');
    await run(9.5); // hidden behind the film by now, ready for the film to fade out
    expect(getComputedStyle(still).opacity).not.toBe('0');
    style.remove();
  });
  it('cannot be skipped: no press gets through before its end', async () => {
    await begin();
    for (let i = 0; i < 9; i++) {
      await run(1);
      expect(film.press(i % 2 === 0)).toBe(true);
    }
    expect(state.t).toBeLessThan(10);
    expect(screen.classList.contains('film-on')).toBe(true);
    await run(1.5);
    expect(film.press(true)).toBe(false);
  });
  it('is shown through the Trinitron, which goes with the film', async () => {
    await begin();
    expect(video.nextElementSibling?.className).toBe('film-crt');
    await run(13);
    expect(screen.querySelector('.film-crt')).toBeNull();
  });
  it('makes no sound of its own', async () => {
    await begin();
    expect(video.muted).toBe(true);
    expect(readFileSync(FILE).includes('mp4a')).toBe(false); // no sound track in the file either
    await run(1);
    film.press(true);
    expect(video.muted).toBe(true);
  });
  it('asks for a tap only where the browser holds the song back, and that tap does not end the film', async () => {
    await begin();
    expect(screen.textContent).toBe('');
    screen.replaceChildren();
    await begin(true);
    expect(screen.textContent).toContain('SOUND');
    film.press(false); // a controller cannot start the song
    expect(screen.textContent).toContain('SOUND');
    expect(film.press(true)).toBe(true);
    expect(screen.textContent).toBe('');
    expect(screen.classList.contains('filming')).toBe(true);
  });
  it.each([['never starts', 0], ['gets stuck', 3]])('a film that %s does not hold up the game', async (_, s) => {
    await begin();
    await run(s);
    state.moving = false;
    await run(3.5);
    expect(screen.classList.contains('filming')).toBe(false);
  });
  it('is a reasonable download', () => {
    expect(statSync(FILE).size).toBeLessThan(4_000_000);
    expect(statSync('public/title-bg.jpg').size).toBeLessThan(400_000);
  });
});
