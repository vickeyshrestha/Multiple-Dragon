import { existsSync, readdirSync, statSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { novelSteps, readingTime, showGraphicNovel } from '../src/graphicNovel';
import { NOVEL_BY_FIGHTER, NOVEL_LAYOUTS, NOVELS, novelImage, novelLines, novelVoice, type NovelHero } from '../src/prologueStory';
import { CHARACTER_STORIES } from '../src/characterStories';

const heroes = Object.keys(NOVELS) as NovelHero[];
const silent = { context: () => null, isMuted: () => true };
const key = (code: string, repeat = false) => window.dispatchEvent(new KeyboardEvent('keydown', { code, repeat, cancelable: true }));
const shown = () => document.querySelector('.gn-line.now')?.textContent;
const page = () => (document.querySelector('.gn-page.on') as HTMLElement | null)?.dataset.page;

describe('the stories', () => {
  it('every playable hero has one', () => {
    expect(Object.keys(NOVEL_BY_FIGHTER).sort()).toEqual(Object.keys(CHARACTER_STORIES).sort());
    expect(new Set(Object.values(NOVEL_BY_FIGHTER)).size).toBe(4);
  });
  it.each(heroes)('%s: a picture for every panel and a voice for every line', (h) => {
    const s = NOVELS[h];
    for (const p of s.pages) {
      expect(p.panels).toHaveLength(NOVEL_LAYOUTS[p.layout].length);
      for (const q of p.panels) {
        expect(statSync(`public${novelImage(q)}`).size).toBeGreaterThan(3000);
        expect(q.lines.length).toBeGreaterThan(0);
        // two boxes on one picture must not share a corner
        expect(new Set(q.lines.map((l) => l.at)).size).toBe(q.lines.length);
      }
    }
    novelLines(s).forEach((_, i) => expect(statSync(`public${novelVoice(h, i)}`).size).toBeGreaterThan(3000));
    expect(existsSync(`public${novelVoice(h, novelLines(s).length)}`)).toBe(false); // no left-over voices
  });
  it('has its score, weather and every sound effect', () => {
    for (const h of heroes) for (const n of ['score', NOVELS[h].bed, ...novelLines(NOVELS[h]).flatMap((l) => l.sfx ?? [])]) expect(existsSync(`public/audio/prologue/${n}.m4a`)).toBe(true);
  });
  it('is smaller than the two videos it replaced, which are gone; the other videos stay', () => {
    const size = (d: string) => readdirSync(d).reduce((n, f) => n + statSync(`${d}/${f}`).size, 0);
    expect(size('public/prologue') + size('public/audio/prologue')).toBeLessThan(4_500_000);
    expect(readdirSync('public/video').sort()).toEqual(['land_kathmandu.mp4', 'quesadilla_swim_away.mp4', 'takeoff_lax.mp4', 'takeoff_toronto.mp4', 'vickey_farewell.mp4']);
  });
  it('panels stay on the page and do not cover each other', () => {
    for (const l of Object.values(NOVEL_LAYOUTS)) l.forEach(([x, y, w, h], i) => {
      expect(x + w).toBeLessThanOrEqual(1600);
      expect(y + h).toBeLessThanOrEqual(900);
      l.slice(i + 1).forEach(([X, Y, W, H]) => expect(x + w <= X || X + W <= x || y + h <= Y || Y + H <= y).toBe(true));
    });
  });
});

describe('the player', () => {
  let host: HTMLElement;
  let done: ReturnType<typeof vi.fn<() => void>>;
  const steps = novelSteps(NOVELS.saroj);
  beforeEach(() => {
    vi.useFakeTimers();
    host = document.body.appendChild(document.createElement('div'));
    done = vi.fn<() => void>();
    showGraphicNovel(host, NOVELS.saroj, silent, done);
  });
  afterEach(() => {
    host.remove();
    vi.advanceTimersByTime(500);
    vi.useRealTimers();
  });

  it('starts with the first picture only', () => {
    expect(shown()).toBe(steps[0].line.text);
    expect(document.querySelectorAll('.gn-panel.on')).toHaveLength(1);
  });
  it('without sound every line stays long enough to read, then the story goes on by itself', () => {
    vi.advanceTimersByTime(readingTime(steps[0].line.text) * 1000 - 50);
    expect(shown()).toBe(steps[0].line.text);
    vi.advanceTimersByTime(100);
    expect(shown()).toBe(steps[1].line.text);
  });
  it('waits for a press on the last picture', () => {
    vi.advanceTimersByTime(600_000);
    expect(shown()).toBe(steps[steps.length - 1].line.text);
    expect(done).not.toHaveBeenCalled();
    expect(document.getElementById('btn-novel-next')?.textContent).toContain('BEGIN');
    key('Enter');
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('NEXT, a tap and the keys go one picture on; a held key does not race through', () => {
    document.getElementById('btn-novel-next')?.click();
    (document.querySelector('.gn-panel') as HTMLElement).click();
    key('KeyZ');
    key('KeyZ', true);
    expect(shown()).toBe(steps[3].line.text);
  });
  it('goes a page back', () => {
    for (let i = 0; i < 4; i++) key('Enter');
    expect(page()).toBe('1');
    document.getElementById('btn-novel-prev')?.click();
    expect(page()).toBe('0');
    key('ArrowLeft');
    expect(page()).toBe('0');
  });
  it('SKIP and Esc leave at once, and only once', () => {
    document.getElementById('btn-skip-prologue')?.click();
    key('Escape');
    key('Enter');
    vi.advanceTimersByTime(60_000);
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('stops by itself when another screen takes over (back to the fighters)', () => {
    host.innerHTML = '';
    vi.advanceTimersByTime(300);
    key('Enter');
    vi.advanceTimersByTime(600_000);
    expect(done).not.toHaveBeenCalled();
  });
});
