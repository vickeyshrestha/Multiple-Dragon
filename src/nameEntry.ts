/**
 * After the last ending scene and before the credits: the winner signs their run. No text field: the name is written in
 * gold letters over the hero's closing picture, from a board of letters (d-pad, stick, mouse or finger) or by simply
 * typing. SEAL ends it; without a name the hero's own is used. main.ts feeds the controllers through `pad`.
 */
import type { GamepadInput } from './gamepad';

export const NAME_MAX = 10;
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];
const LAST_NAME_KEY = 'cik_legend_name';

/** upper case, letters / digits / single spaces only, at most NAME_MAX long */
export const cleanName = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9 ]/g, '').replace(/ +/g, ' ').trim().slice(0, NAME_MAX).trim();

export interface KeyBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** the key a push of the d-pad leads to: along the row (round the end), or the nearest one in the next row */
export function nextKey(keys: KeyBox[], from: number, dx: number, dy: number): number {
  const cx = (k: KeyBox) => k.x + k.w / 2;
  const rows: number[][] = [];
  keys
    .map((_, i) => i)
    .sort((a, b) => keys[a].y - keys[b].y || keys[a].x - keys[b].x)
    .forEach((i) => {
      const row = rows[rows.length - 1];
      if (row && Math.abs(keys[row[0]].y - keys[i].y) < keys[i].h / 2) row.push(i);
      else rows.push([i]);
    });
  rows.forEach((r) => r.sort((a, b) => keys[a].x - keys[b].x));
  const r = rows.findIndex((row) => row.includes(from));
  if (r < 0) return 0;
  if (dy) {
    const row = rows[(r + dy + rows.length) % rows.length];
    return row.reduce((best, i) => (Math.abs(cx(keys[i]) - cx(keys[from])) < Math.abs(cx(keys[best]) - cx(keys[from])) - 0.5 ? i : best));
  }
  const row = rows[r];
  return row[(row.indexOf(from) + dx + row.length) % row.length];
}

export interface NameEntryOptions {
  /** used when nothing is entered */
  heroName: string;
  art: string;
  stats: { score: number; koCount: number; timeSeconds: number };
  touch: boolean;
  blip(): void;
  chime(): void;
  /** stores the run; answers with a line about it (its rank), shown under the sealed name */
  onSeal(name: string): Promise<string>;
}
export interface NameEntry {
  /** controllers and the on-screen pad, once per frame */
  pad(g: GamepadInput | null, now: number): void;
  readonly open: boolean;
}

export function showNameEntry(host: HTMLElement, o: NameEntryOptions, onDone: () => void): NameEntry {
  const time = `${Math.floor(o.stats.timeSeconds / 60)}:${String(o.stats.timeSeconds % 60).padStart(2, '0')}`;
  const embers = Array.from({ length: 16 }, (_, i) => `<i style="--x:${(i * 61) % 100}%;--d:${-((i * 37) % 90) / 10}s;--t:${7 + ((i * 13) % 6)}s"></i>`).join('');
  host.innerHTML = `
    <div class="ne-root" id="name-entry">
      <div class="ne-art" style="background-image:url('${o.art}')"></div>
      <div class="ne-shade"></div>
      <div class="ne-embers" aria-hidden="true">${embers}</div>
      <div class="ne-main">
        <div class="ne-kicker"><i></i><span>YOUR STORY IS TOLD</span><i></i></div>
        <h1 class="ne-title">SIGN YOUR LEGEND</h1>
        <div class="ne-name" role="status">${'<b></b>'.repeat(NAME_MAX)}</div>
        <div class="ne-rank" role="status"></div>
        <div class="ne-stats"><span>SCORE <b>${o.stats.score.toLocaleString('en-US')}</b></span><span>KNOCKOUTS <b>${o.stats.koCount}</b></span><span>TIME <b>${time}</b></span></div>
        <div class="ne-board">
          ${LETTERS.map((c) => `<button type="button" class="ne-key" data-k="${c}" tabindex="-1">${c}</button>`).join('')}
          <button type="button" class="ne-key ne-space" data-k=" " tabindex="-1">SPACE</button>
          <button type="button" class="ne-key ne-erase" data-k="erase" tabindex="-1">ERASE</button>
          <button type="button" class="ne-key ne-seal" data-k="seal" tabindex="-1">SEAL</button>
        </div>
        <div class="ne-hint">${o.touch ? 'TAP THE LETTERS &nbsp;&middot;&nbsp; OR USE THE PAD' : 'TYPE IT &nbsp;&middot;&nbsp; OR MOVE AND CHOOSE &nbsp;&middot;&nbsp; ENTER / START TO SEAL'}</div>
      </div>
    </div>`;
  const root = host.querySelector('.ne-root') as HTMLElement;
  const slots = Array.from(root.querySelectorAll<HTMLElement>('.ne-name b'));
  const keys = Array.from(root.querySelectorAll<HTMLElement>('.ne-key'));
  const seal = keys.length - 1;
  const opened = performance.now();
  let name = '';
  try {
    name = cleanName(localStorage.getItem(LAST_NAME_KEY) ?? '');
  } catch {
    /* no storage */
  }
  let at = name ? seal : 0;
  let sealed = false;

  const draw = (fresh = -1) => {
    // nothing written yet: the hero's name shows through as a ghost
    const ghost = !name && !sealed ? cleanName(o.heroName) : '';
    slots.forEach((s, i) => {
      s.textContent = (name || ghost)[i] ?? '';
      s.classList.toggle('ghost', !!ghost);
      s.classList.toggle('cur', !sealed && i === Math.min(name.length, NAME_MAX - 1));
      s.classList.toggle('new', i === fresh);
      s.classList.toggle('off', sealed && i >= name.length);
    });
  };
  const focus = (i: number) => {
    at = i;
    keys.forEach((k, n) => k.classList.toggle('on', n === i));
  };
  const write = (c: string): boolean => {
    if (name.length >= NAME_MAX || (c === ' ' && (!name || name.endsWith(' ')))) return false;
    name += c;
    o.blip();
    draw(name.length - 1);
    return true;
  };
  const erase = () => {
    if (!name) return;
    name = name.slice(0, -1);
    o.blip();
    draw();
  };
  const finish = async () => {
    if (sealed) return;
    sealed = true;
    const own = cleanName(name);
    name = own || cleanName(o.heroName);
    try {
      if (own) localStorage.setItem(LAST_NAME_KEY, own);
    } catch {
      /* no storage */
    }
    draw();
    root.classList.add('sealed');
    o.chime();
    const wait = (ms: number) => new Promise<string>((r) => window.setTimeout(() => r(''), ms));
    // the rank comes from the network: shown if it arrives in time, never waited for longer than this
    const line = await Promise.race([o.onSeal(name).catch(() => ''), wait(3500)]);
    (root.querySelector('.ne-rank') as HTMLElement).textContent = line || 'YOUR LEGEND IS WRITTEN';
    root.classList.add('ranked');
    await wait(2600);
    window.removeEventListener('keydown', onKey, true);
    if (root.isConnected) onDone();
  };
  const press = (i: number) => {
    if (sealed) return;
    focus(i);
    const k = keys[i].dataset.k as string;
    if (k === 'seal') void finish();
    else if (k === 'erase') erase();
    else {
      write(k);
      if (name.length >= NAME_MAX) focus(seal);
    }
  };
  const move = (dx: number, dy: number) => {
    if (sealed) return;
    focus(nextKey(keys.map((k) => ({ x: k.offsetLeft, y: k.offsetTop, w: k.offsetWidth, h: k.offsetHeight })), at, dx, dy));
    o.blip();
  };
  /** buttons still being hammered from the scene before must not sign anything */
  const early = () => performance.now() - opened < 700;

  const onKey = (e: KeyboardEvent) => {
    if (!root.isConnected) return window.removeEventListener('keydown', onKey, true);
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (sealed || early()) return;
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.code];
    if (dir) move(...dir);
    else if (e.key === 'Backspace') erase();
    else if (e.key === 'Enter') {
      if (!e.repeat) press(at);
    } else if (e.key.length === 1 && !e.repeat && /[a-z0-9 ]/i.test(e.key)) {
      write(e.key.toUpperCase());
      focus(seal); // typing: Enter then finishes
    }
  };
  window.addEventListener('keydown', onKey, true);
  keys.forEach((k, i) => {
    k.addEventListener('click', () => !early() && press(i));
    k.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && !sealed && focus(i));
  });

  let dir = '';
  let nextAt = 0;
  draw();
  focus(at);
  return {
    get open() {
      return root.isConnected;
    },
    pad(g, now) {
      if (!g || (!g.mx && !g.mz)) dir = '';
      if (!g || sealed || early()) return;
      if (g.mx || g.mz) {
        const d = `${g.mx},${g.mz}`;
        if (d !== dir || now >= nextAt) {
          nextAt = now + (d !== dir ? 300 : 110);
          dir = d;
          if (g.mz) move(0, g.mz);
          else move(g.mx, 0);
        }
      }
      if (g.startPressed) {
        if (at === seal) void finish();
        else focus(seal);
      } else if (g.confirmPressed) press(at);
      else if (g.backPressed) erase();
    },
  };
}
