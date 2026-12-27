import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GamepadInput } from '../src/gamepad';
import { cleanName, NAME_MAX, nextKey, showNameEntry, type NameEntry } from '../src/nameEntry';

describe('signing the run after the ending', () => {
  let host: HTMLElement, entry: NameEntry;
  const onSeal = vi.fn(async (_: string) => 'RANK 3 IN THE HALL OF LEGENDS');
  const done = vi.fn();
  const open = async () => {
    entry = showNameEntry(host, { heroName: 'MANOJ', art: '/x.webp', stats: { score: 12345, koCount: 9, timeSeconds: 125 }, touch: false, blip: vi.fn(), chime: vi.fn(), onSeal }, done);
    await vi.advanceTimersByTimeAsync(800);
  };
  const type = (...ks: string[]) => ks.forEach((key) => window.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, cancelable: true, bubbles: true })));
  const shown = () => [...host.querySelectorAll('.ne-name b:not(.ghost)')].map((b) => b.textContent).join('');
  const pad = (p: Partial<GamepadInput>) => {
    entry.pad(p as GamepadInput, performance.now());
    entry.pad(null, performance.now());
  };
  const on = () => (host.querySelector('.ne-key.on') as HTMLElement).dataset.k;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    host = document.body.appendChild(document.createElement('div'));
  });
  afterEach(() => {
    host.remove();
    type('x'); // (a screen that is gone lets go of the keyboard)
    vi.useRealTimers();
  });

  it('is no web form: nothing to type into', async () => {
    await open();
    expect(host.querySelector('input, form, label, textarea, select')).toBeNull();
    expect(host.textContent).toContain('12,345');
    expect(host.textContent).toContain('2:05');
  });

  it('typing writes, Backspace erases, Enter seals; then the rank, then the credits', async () => {
    await open();
    type('v', 'i', 'c', 'x', 'Backspace', 'k', '!', '<');
    expect(shown()).toBe('VICK');
    type('Enter', 'Enter');
    expect(onSeal).toHaveBeenCalledTimes(1);
    expect(onSeal).toHaveBeenCalledWith('VICK');
    await vi.advanceTimersByTimeAsync(100);
    expect(host.querySelector('.ne-rank')?.textContent).toContain('RANK 3');
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('the pad picks letters, erases, and Start leads to SEAL', async () => {
    await open();
    expect(on()).toBe('A');
    pad({ confirmPressed: true });
    pad({ confirmPressed: true });
    pad({ backPressed: true });
    expect(shown()).toBe('A');
    pad({ startPressed: true });
    expect(on()).toBe('seal');
    pad({ confirmPressed: true });
    expect(onSeal).toHaveBeenCalledWith('A');
  });

  it('a full name jumps to SEAL and takes no more', async () => {
    await open();
    const a = host.querySelector('[data-k="B"]') as HTMLElement;
    for (let i = 0; i < NAME_MAX + 3; i++) a.click();
    expect(shown()).toBe('B'.repeat(NAME_MAX));
    a.click();
    expect(shown()).toHaveLength(NAME_MAX);
  });

  it('without a name the fighter signs; the last name is offered next time', async () => {
    await open();
    pad({ startPressed: true });
    pad({ startPressed: true });
    expect(onSeal).toHaveBeenLastCalledWith('MANOJ');
    await vi.advanceTimersByTimeAsync(7000);
    await open();
    expect(shown()).toBe('');
    type('z', 'e', 'd', 'Enter');
    await vi.advanceTimersByTimeAsync(7000);
    await open();
    expect(shown()).toBe('ZED');
    expect(on()).toBe('seal');
  });

  it('presses left over from the scene before sign nothing; a dead network does not hold the credits', async () => {
    entry = showNameEntry(host, { heroName: 'KIRAN', art: '', stats: { score: 1, koCount: 1, timeSeconds: 1 }, touch: true, blip: vi.fn(), chime: vi.fn(), onSeal: () => new Promise(() => {}) }, done);
    type('Enter');
    pad({ confirmPressed: true });
    expect(shown()).toBe('');
    await vi.advanceTimersByTimeAsync(800);
    type('q', 'Enter');
    await vi.advanceTimersByTimeAsync(6200);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('cleans names', () => {
    expect(cleanName('  a<b>  c ')).toBe('AB C');
    expect(cleanName('abcdefghi jkl')).toBe('ABCDEFGHI');
  });

  it('the board is walked by where the keys are', () => {
    const k = (x: number, y: number, w = 10) => ({ x, y, w, h: 10 });
    const keys = [k(0, 0), k(12, 0), k(24, 0), k(0, 12), k(12, 12, 22), k(0, 24, 34)];
    expect(nextKey(keys, 2, 1, 0)).toBe(0);
    expect(nextKey(keys, 0, -1, 0)).toBe(2);
    expect(nextKey(keys, 2, 0, 1)).toBe(4);
    expect(nextKey(keys, 4, 0, 1)).toBe(5);
    expect(nextKey(keys, 5, 0, 1)).toBe(1);
    expect(nextKey(keys, 5, 1, 0)).toBe(5);
  });
});
