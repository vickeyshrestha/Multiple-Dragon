// The stage-start shout ("GO FOR IT, MAN!"): the 90s hype lettering flies in across the middle of the screen while the
// announcer says it. It draws on its own see-through canvas laid over the game, so it works the same over the street
// stages and over the jet / run & gun stages (which draw on canvases of their own).
import { HYPE_THEMES, drawHypeWord, measureHype } from './hypeText';

/** how long it stays (seconds): letters in, a hold, then they pop away */
const SHOUT_EXIT = 2.1;
const SHOUT_DUR = SHOUT_EXIT + 0.75;

let active: { canvas: HTMLCanvasElement; raf: number } | null = null;

export function stopStageShout(): void {
  if (!active) return;
  cancelAnimationFrame(active.raf);
  active.canvas.remove();
  active = null;
}

/** one line if it fits big enough, otherwise two lines split near the middle (at a space) */
function splitLines(ctx: CanvasRenderingContext2D, text: string, size: number, room: number): string[] {
  if (measureHype(ctx, text, size).total <= room || !text.includes(' ')) return [text];
  const words = text.split(' ');
  let best: string[] = [text];
  let bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const w = Math.max(measureHype(ctx, a, size).total, measureHype(ctx, b, size).total);
    if (w < bestW) {
      bestW = w;
      best = [a, b];
    }
  }
  return best;
}

export function playStageShout(host: HTMLElement, text: string): void {
  stopStageShout();
  const canvas = document.createElement('canvas');
  canvas.className = 'stage-shout';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }
  const theme = HYPE_THEMES[Math.floor(Math.random() * HYPE_THEMES.length)];
  const start = performance.now();
  const shout = { canvas, raf: 0 };
  active = shout;
  const frame = (): void => {
    if (active !== shout) return;
    const t = (performance.now() - start) / 1000;
    if (t > SHOUT_DUR) {
      stopStageShout();
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, host.clientWidth), H = Math.max(1, host.clientHeight);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // big, but never wider than most of the screen (an upright phone gets two smaller lines)
    const room = W * 0.86;
    let size = Math.round(Math.min(W * 0.085, H * 0.16, 92));
    const lines = splitLines(ctx, text, size, room);
    const widest = Math.max(...lines.map((l) => measureHype(ctx, l, size).total));
    if (widest > room) size = Math.max(16, Math.floor((size * room) / widest));
    const lineGap = size * 1.25;
    const y0 = H * 0.42 - ((lines.length - 1) * lineGap) / 2;
    lines.forEach((line, li) => {
      const m = measureHype(ctx, line, size);
      const lt = t - li * 0.18; // the second line follows a beat later
      if (lt <= 0) return;
      drawHypeWord(ctx, {
        ...m,
        size,
        x: W / 2 - m.total / 2,
        y: y0 + li * lineGap,
        t: lt,
        exitT: SHOUT_EXIT - li * 0.18,
        dir: li % 2 === 0 ? -1 : 1,
        th: theme,
        fade: 1,
        elapsed: t,
        W,
      });
    });
    shout.raf = requestAnimationFrame(frame);
  };
  shout.raf = requestAnimationFrame(frame);
}
