/**
 * Plays a hero's opening story as a noir graphic novel: still painted panels that appear one after the other on a page,
 * caption boxes read aloud, with a quiet score, weather and a few sound effects underneath.
 *
 * It turns its own pages while the voice reads. Next (tap / Enter / Z / X / A) goes on at once, ◀ goes a page back, Skip (Esc /
 * Start) leaves. The last page waits for a press, which also gives phones the tap they want before the next video may
 * play with sound. Without sound (muted, or a file that will not load) every line stays long enough to be read.
 * Upright screens show one panel at a time with its caption underneath.
 */
import { NOVEL_LAYOUTS, novelImage, novelVoice, type NovelLine, type NovelStory } from './prologueStory';

export interface NovelAudio {
  context(): AudioContext | null;
  isMuted(): boolean;
}

const DIR = '/audio/prologue';
const LEVEL = { voice: 1.15, music: 0.3, bed: 0.3, sfx: 0.6 };

/** seconds a line needs when nobody reads it aloud */
export const readingTime = (text: string): number => Math.max(2.2, 1.1 + text.length * 0.058);

export interface NovelStep {
  page: number;
  panel: number;
  line: NovelLine;
  /** number of the voice file */
  n: number;
}
export function novelSteps(story: NovelStory): NovelStep[] {
  const out: NovelStep[] = [];
  story.pages.forEach((p, page) => p.panels.forEach((q, panel) => q.lines.forEach((line) => out.push({ page, panel, line, n: out.length }))));
  return out;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

function novelHtml(story: NovelStory): string {
  let n = 0;
  const pages = story.pages.map((p, i) => {
    const panels = p.panels.map((q, j) => {
      const [x, y, w, h] = NOVEL_LAYOUTS[p.layout][j];
      const lines = q.lines.map((l) => `<div class="gn-line gn-${l.kind ?? 'think'} gn-${l.at}" data-n="${n++}" style="--lw:${l.w}%">${esc(l.text)}</div>`).join('');
      return `<div class="gn-panel${h > w ? ' gn-high' : ''}" data-p="${i}-${j}" style="--x:${x / 16}%;--y:${y / 9}%;--w:${w / 16}%;--h:${h / 9}%;--a:${w}/${h}"><img src="${novelImage(q)}" alt="" draggable="false" decoding="async">${lines}</div>`;
    });
    return `<div class="gn-page" data-page="${i}">${panels.join('')}</div>`;
  });
  return `<div class="gn-root" id="graphic-novel">
    <div class="gn-book">${pages.join('')}</div>
    <div class="gn-title"><span>${esc(story.part)}</span><b>${esc(story.title)}</b></div>
    <div class="gn-bar">
      <button type="button" id="btn-novel-prev" class="gn-btn" aria-label="Previous page">◀</button>
      <span class="gn-count"></span>
      <button type="button" id="btn-skip-prologue" class="gn-btn">SKIP</button>
      <button type="button" id="btn-novel-next" class="gn-btn gn-next">NEXT ▶</button>
    </div>
  </div>`;
}

/** Calls onDone once, when the story is over or skipped; never if the screen is replaced meanwhile (back to the menu). */
export function showGraphicNovel(host: HTMLElement, story: NovelStory, audio: NovelAudio, onDone: () => void): void {
  host.innerHTML = novelHtml(story);
  const root = host.querySelector('.gn-root') as HTMLElement;
  const steps = novelSteps(story);
  const next = root.querySelector('#btn-novel-next') as HTMLButtonElement;
  const prev = root.querySelector('#btn-novel-prev') as HTMLButtonElement;
  const count = root.querySelector('.gn-count') as HTMLElement;

  // ---- sound
  const ctx = audio.context();
  const master = ctx?.createGain() ?? null;
  if (ctx && master) master.connect(ctx.destination);
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  const load = (url: string): Promise<AudioBuffer | null> => {
    let p = buffers.get(url);
    if (!p) {
      p = ctx ? fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(url)))).then((a) => ctx.decodeAudioData(a)).catch(() => null) : Promise.resolve(null);
      buffers.set(url, p);
    }
    return p;
  };
  const start = (buf: AudioBuffer, gain: number, loop = false, fade = 0): AudioBufferSourceNode | null => {
    if (!ctx || !master) return null;
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = buf;
    s.loop = loop;
    g.gain.setValueAtTime(fade ? 0.0001 : gain, ctx.currentTime);
    if (fade) g.gain.linearRampToValueAtTime(gain, ctx.currentTime + fade);
    s.connect(g);
    g.connect(master);
    s.start();
    return s;
  };
  for (const [name, gain] of [['score', LEVEL.music], [story.bed, LEVEL.bed]] as const) {
    void load(`${DIR}/${name}.m4a`).then((b) => b && !over && start(b, gain, true, 2.5));
  }

  // ---- the story
  let at = -1;
  let over = false;
  let token = 0;
  let voice: AudioBufferSourceNode | null = null;
  const timers = new Set<number>();
  const after = (s: number, f: () => void) => {
    const id = window.setTimeout(() => (timers.delete(id), f()), s * 1000);
    timers.add(id);
  };
  const quiet = () => {
    token++;
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
    if (voice) {
      voice.onended = null;
      try {
        voice.stop();
      } catch {
        /* not started */
      }
      voice = null;
    }
  };

  const show = (i: number) => {
    quiet();
    at = i;
    const mine = token;
    const st = steps[i];
    root.querySelector('.gn-title')?.classList.toggle('gn-gone', i > 0);
    root.querySelectorAll<HTMLElement>('.gn-page').forEach((el, k) => el.classList.toggle('on', k === st.page));
    root.querySelectorAll<HTMLElement>('.gn-panel').forEach((el) => {
      const [pg, pn] = (el.dataset.p as string).split('-').map(Number);
      el.classList.toggle('on', pg < st.page || (pg === st.page && pn <= st.panel));
      el.classList.toggle('now', pg === st.page && pn === st.panel);
    });
    root.querySelectorAll<HTMLElement>('.gn-line').forEach((el) => {
      const k = Number(el.dataset.n);
      el.classList.toggle('on', k <= i);
      el.classList.toggle('now', k === i);
    });
    const last = i === steps.length - 1;
    count.textContent = `${st.page + 1} / ${story.pages.length}`;
    prev.disabled = st.page === 0;
    next.textContent = last ? 'BEGIN ▶' : 'NEXT ▶';
    next.classList.toggle('gn-wait', last);
    if (i + 1 < steps.length) void load(novelVoice(story.hero, i + 1));

    const go = (gap: number) => {
      if (last || mine !== token) return;
      after(gap + (steps[i + 1].page !== st.page ? 0.9 : 0), () => show(i + 1));
    };
    if (!ctx || audio.isMuted()) return go(readingTime(st.line.text));
    const wait = st.line.sfx ? (st.line.wait ?? 0.4) : i === 0 ? 1.6 : 0.15;
    if (st.line.sfx) void load(`${DIR}/${st.line.sfx}.m4a`).then((b) => b && mine === token && start(b, LEVEL.sfx));
    // a voice that takes too long to arrive is replaced by reading time
    const file = Promise.race([load(novelVoice(story.hero, i)), new Promise<null>((r) => window.setTimeout(() => r(null), 5000))]);
    after(wait, () => {
      void file.then((b) => {
        if (mine !== token) return;
        voice = b && start(b, LEVEL.voice);
        // by the clock, not by 'ended': a sound system the phone has put to sleep never ends
        go(b && voice ? b.duration + 0.55 : readingTime(st.line.text));
      });
    });
  };

  const stop = () => {
    if (over) return;
    over = true;
    quiet();
    window.clearInterval(watch);
    window.removeEventListener('keydown', onKey, true);
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      window.setTimeout(() => master.disconnect(), 700);
    }
    buffers.clear();
  };
  const finish = () => {
    if (over) return;
    stop();
    onDone();
  };
  const forward = () => {
    if (over) return;
    if (at >= steps.length - 1) finish();
    else show(at + 1);
  };
  const back = () => {
    const page = steps[at].page;
    if (page > 0) show(steps.findIndex((s) => s.page === page - 1));
  };
  const onKey = (e: KeyboardEvent) => {
    const act = ['Enter', 'Space', 'KeyZ', 'KeyX', 'ArrowRight'].includes(e.code) ? forward : e.code === 'ArrowLeft' ? back : e.code === 'Escape' ? finish : null;
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) act();
  };
  window.addEventListener('keydown', onKey, true);
  root.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest('button')?.id;
    if (id === 'btn-skip-prologue') finish();
    else if (id === 'btn-novel-prev') back();
    else forward();
  });
  const watch = window.setInterval(() => {
    if (!root.isConnected) return stop(); // another screen took over
    if (master) master.gain.value = audio.isMuted() ? 0 : 1;
  }, 200);

  show(0);
}
