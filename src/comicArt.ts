/** The comic-brawler look shared by the pause menus and the loading screen: slanted ink-edged bars, lettering, halftone. */
import { onCanvasCacheReset } from './canvasReset';

export const INK = '#0a0612';
export const YELLOW = '#facc15';
export const COMIC = '"Bangers", "Impact", "Arial Black", sans-serif';
export const TEXT = '"Rajdhani", system-ui, sans-serif';

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** quick slide with a little overshoot */
export const pop = (v: number): number => {
  const t = clamp01(v) - 1;
  return 1 + 2.4 * t * t * t + 1.4 * t * t;
};

/** Slanted bar: hard shadow, ink edge, fill. */
export function comicBar(ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, fill: string, shadow = 'rgba(0,0,0,0.7)', edge = 5, slant = 0.2): void {
  const d = (r.h * slant) / 2;
  const path = (g: number, ox = 0, oy = 0) => {
    ctx.beginPath();
    ctx.moveTo(r.x + d - g + ox, r.y - g + oy);
    ctx.lineTo(r.x + r.w + d + g + ox, r.y - g + oy);
    ctx.lineTo(r.x + r.w - d + g + ox, r.y + r.h + g + oy);
    ctx.lineTo(r.x - d - g + ox, r.y + r.h + g + oy);
    ctx.closePath();
  };
  ctx.fillStyle = shadow;
  path(edge / 2, 8, 8);
  ctx.fill();
  ctx.fillStyle = INK;
  path(edge / 2);
  ctx.fill();
  ctx.fillStyle = fill;
  path(-edge / 2);
  ctx.fill();
}

/** Comic lettering with an ink outline, shrunk when it would be wider than `max`. Returns its width. */
export function comicLetters(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, fill: string, o: { ink?: number; max?: number; align?: CanvasTextAlign; font?: string } = {}): number {
  const font = o.font ?? COMIC;
  ctx.font = `${px}px ${font}`;
  ctx.textAlign = o.align ?? 'left';
  let width = ctx.measureText(t).width;
  if (o.max && width > o.max) {
    ctx.font = `${(px * o.max) / width}px ${font}`;
    width = o.max;
  }
  if (o.ink) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = o.ink;
    ctx.strokeText(t, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(t, x, y);
  return width;
}

/** The big slanted golden title, slamming in during the first third of a second (k = seconds since it appeared). */
export function comicTitle(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, k: number, max = Infinity): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.045);
  const s = 1 + (1 - pop(k / 0.3)) * 0.9;
  ctx.scale(s, s);
  ctx.globalAlpha = clamp01(k / 0.12);
  ctx.transform(1, 0, -0.14, 1, 0, 0);
  ctx.font = `${px}px ${COMIC}`;
  const w = ctx.measureText(t).width;
  if (w > max) ctx.font = `${(px *= max / w)}px ${COMIC}`;
  ctx.textAlign = 'left';
  ctx.strokeStyle = INK;
  ctx.lineWidth = px * 0.24;
  ctx.strokeText(t, 0, 0);
  ctx.strokeText(t, 5, 9);
  ctx.fillStyle = '#dc2626';
  ctx.fillText(t, 4, 7);
  const g = ctx.createLinearGradient(0, -px * 0.75, 0, 0);
  g.addColorStop(0, '#fff7c2');
  g.addColorStop(0.45, '#fde047');
  g.addColorStop(1, '#f59e0b');
  ctx.fillStyle = g;
  ctx.fillText(t, 0, 0);
  ctx.restore();
}

/** Breaks a text into lines no wider than `max`, in the font that is set. */
export function wrapText(ctx: CanvasRenderingContext2D, t: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of t.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

let dots: HTMLCanvasElement | null = null;
onCanvasCacheReset(() => (dots = null));
/** A tile of purple printing dots. */
export function halftone(): HTMLCanvasElement | null {
  if (dots) return dots;
  const c = document.createElement('canvas');
  c.width = c.height = 14;
  const x = c.getContext('2d');
  if (!x) return null;
  x.fillStyle = '#7c3aed';
  for (const [px, py] of [[3.5, 3.5], [10.5, 10.5]]) {
    x.beginPath();
    x.arc(px, py, 2.4, 0, 7);
    x.fill();
  }
  return (dots = c);
}

/** (a canvas does not fetch a web font by itself) */
export function loadComicFont(): void {
  void document.fonts?.load(`40px ${COMIC}`).catch(() => undefined);
}
