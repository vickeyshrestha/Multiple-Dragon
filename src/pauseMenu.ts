/**
 * The in-game pause menus (pause, options, graphics, "are you sure?") in the comic-brawler look of the main menu:
 * slanted ink-edged bars, halftone dots, burst rays, the fighter in a comic panel with a speech bubble.
 *
 * Only looks and geometry live here; what is selected and what a row does stays in the engine. Everything is laid out
 * on a 1280 x 720 sheet that is scaled to the view, and `rows()` is shared by drawing and by mouse / touch.
 */
import { onCanvasCacheReset } from './canvasReset';

export type PausePage = 'main' | 'options' | 'graphics';
export interface PauseRow {
  id: string;
  label: string;
  /** current value; rows without one are plain buttons */
  value?: string;
  /** which of how many choices the value is (little bars under it) */
  step?: [number, number];
  desc?: string;
  tone?: 'blue' | 'red' | 'pink' | 'green';
  /** an on / off (or strong / light) switch that is off */
  off?: boolean;
}
export interface PauseConfirm {
  title: string;
  lines: string[];
  yes: string;
  no: string;
  sel: 0 | 1;
}
export interface PauseModel {
  page: PausePage;
  rows: PauseRow[];
  sel: number;
  stage: string;
  stats: string;
  hero: { name: string; color: string; portrait: HTMLImageElement | null };
  confirm: PauseConfirm | null;
  touch: boolean;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const W = 1280;
const H = 720;
const INK = '#0a0612';
const YELLOW = '#facc15';
const COMIC = '"Bangers", "Impact", "Arial Black", sans-serif';
const TEXT = '"Rajdhani", system-ui, sans-serif';
const TONES = { blue: '#0369a1', red: '#991b1b', pink: '#9d174d', green: '#15803d' } as const;
const GFX_LEFT = 5; // graphics: the quality rows on the left, the MAXIMUM features on the right

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** quick slide with a little overshoot */
const pop = (v: number): number => {
  const t = clamp01(v) - 1;
  return 1 + 2.4 * t * t * t + 1.4 * t * t;
};

/** Where every row sits on the 1280 x 720 sheet. */
export function pauseRowRects(page: PausePage, n: number): Rect[] {
  if (page === 'main') return Array.from({ length: n }, (_, i) => ({ x: 92 + i * -10, y: 262 + i * 100, w: 470, h: 78 }));
  if (page === 'options') {
    const gap = Math.min(58, 486 / n);
    return Array.from({ length: n }, (_, i) => ({ x: 74, y: 156 + i * gap, w: 690, h: gap - 9 }));
  }
  return Array.from({ length: n }, (_, i) => {
    if (i === n - 1) return { x: 60, y: 584, w: 250, h: 58 };
    const right = i >= GFX_LEFT;
    return { x: right ? 672 : 60, y: 222 + (right ? i - GFX_LEFT : i) * 68, w: right ? 548 : 580, h: 56 };
  });
}
/** The two buttons of the question box: [yes, no]. */
export const pauseConfirmRects = (): Rect[] => [
  { x: 372, y: 434, w: 250, h: 62 },
  { x: 658, y: 434, w: 250, h: 62 },
];

export class PauseMenuView {
  private openedAt = 0;
  private pageAt = 0;
  private selAt = 0;
  private lastPage = '';
  private lastSel = -1;
  private confirmAt = 0;
  private hadConfirm = false;
  private dots: HTMLCanvasElement | null = null;

  constructor() {
    onCanvasCacheReset(() => (this.dots = null));
    void document.fonts?.load(`40px ${COMIC}`).catch(() => undefined); // (a canvas does not fetch a font by itself)
  }

  /** The menu was just opened: play the entrance again. */
  opened(): void {
    this.openedAt = performance.now() / 1000;
    this.lastPage = '';
    this.hadConfirm = false;
  }

  /** Row under a point of the view, and whether it is on the "previous" side of its value. */
  hit(px: number, py: number, w: number, h: number, page: PausePage, n: number): { idx: number; dir: 1 | -1 } | null {
    const p = this.toSheet(px, py, w, h);
    const rects = pauseRowRects(page, n);
    for (let i = 0; i < n; i++) {
      const r = rects[i];
      if (p.x >= r.x - 6 && p.x <= r.x + r.w + 6 && p.y >= r.y - 3 && p.y <= r.y + r.h + 3) return { idx: i, dir: p.x > r.x + r.w * 0.52 && p.x < r.x + r.w * 0.66 ? -1 : 1 };
    }
    return null;
  }

  hitConfirm(px: number, py: number, w: number, h: number): 0 | 1 | null {
    const p = this.toSheet(px, py, w, h);
    const i = pauseConfirmRects().findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y - 4 && p.y <= r.y + r.h + 4);
    return i < 0 ? null : (i as 0 | 1);
  }

  private toSheet(px: number, py: number, w: number, h: number): { x: number; y: number } {
    const s = Math.min(w / W, h / H);
    return { x: (px - (w - W * s) / 2) / s, y: (py - (h - H * s) / 2) / s };
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, m: PauseModel): void {
    const now = performance.now() / 1000;
    if (m.page !== this.lastPage) {
      this.lastPage = m.page;
      this.pageAt = now;
      this.lastSel = m.sel;
    }
    if (m.sel !== this.lastSel) {
      this.lastSel = m.sel;
      this.selAt = now;
    }
    if (!!m.confirm !== this.hadConfirm) {
      this.hadConfirm = !!m.confirm;
      this.confirmAt = now;
    }
    const open = clamp01((now - this.openedAt) / 0.28);
    const page = now - this.pageAt;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    this.backdrop(ctx, w, h, open, now, m.hero.color);
    const s = Math.min(w / W, h / H);
    ctx.translate((w - W * s) / 2, (h - H * s) / 2);
    ctx.scale(s, s);
    if (m.page === 'main') this.mainPage(ctx, m, page, now);
    else this.optionPage(ctx, m, page, now);
    this.hints(ctx, m);
    if (m.confirm) this.confirm(ctx, m.confirm, now - this.confirmAt, now);
    ctx.restore();
  }

  // ------------------------------------------------------------------ pieces
  private backdrop(ctx: CanvasRenderingContext2D, w: number, h: number, k: number, now: number, color: string): void {
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(14, 6, 34, ${0.66 * k})`;
    ctx.fillRect(0, 0, w, h);
    // burst rays turning slowly behind the fighter
    ctx.save();
    ctx.translate(w * 0.78, h * 0.44);
    ctx.rotate(now * 0.05);
    ctx.globalAlpha = 0.13 * k;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * w, Math.sin(a) * w);
      ctx.lineTo(Math.cos(a + 0.2) * w, Math.sin(a + 0.2) * w);
    }
    ctx.fill();
    ctx.restore();
    // ink slab sliding in from the left with a yellow and a red edge
    const x = -w * 0.7 * (1 - pop(k));
    const edge = (d: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.2, 0);
      ctx.lineTo(x + w * 0.6 + d, 0);
      ctx.lineTo(x + w * 0.44 + d, h);
      ctx.lineTo(x - w * 0.2, h);
      ctx.fill();
    };
    edge(w * 0.02, 'rgba(185, 28, 28, 0.9)');
    edge(w * 0.011, YELLOW);
    edge(0, 'rgba(20, 11, 44, 0.95)');
    // halftone, thicker towards the bottom
    const dots = this.halftone();
    if (dots) {
      const p = ctx.createPattern(dots, 'repeat');
      if (p) {
        ctx.fillStyle = p;
        ctx.globalAlpha = 0.16 * k;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 0.22 * k;
        ctx.fillRect(0, h * 0.72, w, h * 0.28);
      }
    }
    ctx.globalAlpha = 1;
  }

  private halftone(): HTMLCanvasElement | null {
    if (this.dots) return this.dots;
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
    return (this.dots = c);
  }

  /** Slanted bar: hard shadow, ink edge, fill. */
  private bar(ctx: CanvasRenderingContext2D, r: Rect, fill: string, shadow = 'rgba(0,0,0,0.7)', edge = 5, slant = 0.2): void {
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
  private letters(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, fill: string, o: { ink?: number; max?: number; align?: CanvasTextAlign; font?: string } = {}): number {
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

  private title(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, k: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.045);
    const s = 1 + (1 - pop(k / 0.3)) * 0.9;
    ctx.scale(s, s);
    ctx.globalAlpha = clamp01(k / 0.12);
    ctx.transform(1, 0, -0.14, 1, 0, 0);
    ctx.font = `${px}px ${COMIC}`;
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

  private mainPage(ctx: CanvasRenderingContext2D, m: PauseModel, k: number, now: number): void {
    this.title(ctx, 'PAUSED', 74, 158, 128, k);
    ctx.save();
    ctx.translate(-500 * (1 - pop((k - 0.05) / 0.25)), 0);
    ctx.font = `24px ${COMIC}`;
    this.bar(ctx, { x: 84, y: 184, w: ctx.measureText(m.stage).width + 40, h: 34 }, '#b91c1c', 'rgba(0,0,0,0.6)', 4);
    this.letters(ctx, m.stage, 104, 210, 24, '#fff');
    ctx.restore();
    const rects = pauseRowRects('main', m.rows.length);
    m.rows.forEach((row, i) => {
      const r = this.slide(rects[i], i, k, i === m.sel, now);
      const sel = i === m.sel;
      this.bar(ctx, r, sel ? YELLOW : row.tone ? TONES[row.tone] : '#2b1d52', sel ? '#b91c1c' : undefined, 6);
      this.letters(ctx, row.label, r.x + 34, r.y + r.h * 0.7, 46, sel ? INK : '#fff', { ink: sel ? 0 : 7, max: r.w - 60 });
      if (sel) this.arrow(ctx, r, now);
    });
    this.hero(ctx, m, 800, 88, 330, 410, k, now);
    this.bubble(ctx, m.rows[m.sel]?.desc ?? '', 972, 588, 480, k);
    this.letters(ctx, m.stats, 84, 600, 24, '#c4b5fd', { ink: 5, max: 520 });
  }

  private optionPage(ctx: CanvasRenderingContext2D, m: PauseModel, k: number, now: number): void {
    const gfx = m.page === 'graphics';
    this.title(ctx, gfx ? 'GRAPHICS' : 'OPTIONS', 66, gfx ? 126 : 118, gfx ? 96 : 88, k);
    if (gfx) {
      this.tag(ctx, 'QUALITY', 66, 166, '#0284c7', k);
      this.tag(ctx, 'MAXIMUM FEATURES', 678, 166, '#db2777', k);
    } else this.hero(ctx, m, 872, 96, 270, 336, k, now);
    const rects = pauseRowRects(m.page, m.rows.length);
    // the selected row last, on top of its neighbours
    const order = m.rows.map((_, i) => i).filter((i) => i !== m.sel);
    order.push(m.sel);
    for (const i of order) if (m.rows[i]) this.valueRow(ctx, m.rows[i], this.slide(rects[i], gfx ? i % GFX_LEFT : i * 0.6, k, i === m.sel, now, gfx && i >= GFX_LEFT && i < m.rows.length - 1), i === m.sel, now);
    const desc = m.rows[m.sel]?.desc ?? '';
    if (gfx) this.caption(ctx, desc, k);
    else this.bubble(ctx, desc, 1008, 534, 410, k);
  }

  private slide(r: Rect, i: number, k: number, sel: boolean, now: number, fromRight = false): Rect {
    const q = pop((k - 0.04 - i * 0.045) / 0.24);
    const out = sel ? 14 * pop((now - this.selAt) / 0.16) : 0;
    return { ...r, x: r.x + (fromRight ? 700 : -700) * (1 - q) + (fromRight ? -out * 0.6 : out) };
  }

  private arrow(ctx: CanvasRenderingContext2D, r: Rect, now: number): void {
    const x = r.x - 22 + Math.sin(now * 9) * 4;
    const y = r.y + r.h / 2;
    const s = Math.min(20, r.h * 0.34);
    ctx.beginPath();
    ctx.moveTo(x - s, y - s);
    ctx.lineTo(x + s * 0.7, y);
    ctx.lineTo(x - s, y + s);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fill();
  }

  private valueRow(ctx: CanvasRenderingContext2D, row: PauseRow, r: Rect, sel: boolean, now: number): void {
    const back = row.value === undefined;
    this.bar(ctx, r, sel ? YELLOW : row.tone ? TONES[row.tone] : '#2b1d52', sel ? '#b91c1c' : undefined);
    const px = Math.min(32, r.h * 0.62);
    const base = r.y + r.h / 2 + px * 0.36;
    this.letters(ctx, row.label, r.x + 24, base, px, sel ? INK : '#fff', { ink: sel ? 0 : 6, max: back ? r.w - 44 : r.w * 0.5 - 36 });
    if (sel) this.arrow(ctx, r, now);
    if (back) return;
    const v = { x: r.x + r.w * 0.52, y: r.y + 6, w: r.w * 0.48 - 12, h: r.h - 12 };
    const d = v.h * 0.1;
    ctx.fillStyle = sel ? INK : 'rgba(8, 4, 20, 0.72)';
    ctx.beginPath();
    ctx.moveTo(v.x + d, v.y);
    ctx.lineTo(v.x + v.w + d, v.y);
    ctx.lineTo(v.x + v.w - d, v.y + v.h);
    ctx.lineTo(v.x - d, v.y + v.h);
    ctx.fill();
    const cx = v.x + v.w / 2;
    const step = row.step;
    const vp = px * (step ? 0.76 : 0.86);
    const vy = v.y + (v.h - (step ? 9 : 0)) / 2 + vp * 0.37;
    this.letters(ctx, row.value ?? '', cx, vy, vp, row.off ? '#94a3b8' : sel ? '#fde047' : '#86efac', { align: 'center', max: v.w - 84 });
    // ◀ ▶
    for (const s of [-1, 1]) {
      const ax = cx + s * (v.w / 2 - 20 + (sel ? Math.abs(Math.sin(now * 5)) * 3 : 0));
      const ay = v.y + v.h / 2;
      ctx.fillStyle = sel ? '#ef4444' : '#7c6bb0';
      ctx.beginPath();
      ctx.moveTo(ax + s * 9, ay);
      ctx.lineTo(ax - s * 6, ay - 10);
      ctx.lineTo(ax - s * 6, ay + 10);
      ctx.fill();
    }
    if (step) {
      const [at, n] = step;
      const bw = Math.min(30, (v.w - 100) / n - 5);
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i === at ? (row.off ? '#94a3b8' : sel ? '#fde047' : '#4ade80') : 'rgba(255,255,255,0.2)';
        ctx.fillRect(cx - (n * (bw + 5) - 5) / 2 + i * (bw + 5), v.y + v.h - 7, bw, 4);
      }
    }
  }

  private tag(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, col: string, k: number): void {
    ctx.save();
    ctx.globalAlpha = clamp01((k - 0.1) / 0.15);
    ctx.font = `24px ${COMIC}`;
    this.bar(ctx, { x, y, w: ctx.measureText(t).width + 36, h: 32 }, col, 'rgba(0,0,0,0.6)', 4);
    this.letters(ctx, t, x + 18, y + 25, 24, '#fff');
    ctx.restore();
  }

  /** The fighter in a tilted comic panel. */
  private hero(ctx: CanvasRenderingContext2D, m: PauseModel, x: number, y: number, w: number, h: number, k: number, now: number): void {
    const q = pop((k - 0.08) / 0.3);
    ctx.save();
    ctx.translate(x + w / 2 + (1 - q) * 600, y + h / 2 + Math.sin(now * 1.3) * 4);
    ctx.rotate(0.05 + (1 - q) * 0.3);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(-w / 2 + 4, -h / 2 + 8, w + 14, h + 14);
    ctx.fillStyle = m.hero.color;
    ctx.fillRect(-w / 2 - 14, -h / 2 - 14, w + 28, h + 28);
    ctx.fillStyle = INK;
    ctx.fillRect(-w / 2 - 7, -h / 2 - 7, w + 14, h + 14);
    const img = m.hero.portrait;
    if (img?.complete && img.naturalWidth) {
      const f = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const sw = w / f;
      const sh = h / f;
      ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) * 0.2, sw, sh, -w / 2, -h / 2, w, h);
    }
    ctx.rotate(-0.1);
    ctx.font = `38px ${COMIC}`;
    const nw = ctx.measureText(m.hero.name).width + 44;
    this.bar(ctx, { x: -w / 2 - 26, y: h / 2 - 34, w: nw, h: 48 }, m.hero.color, 'rgba(0,0,0,0.7)', 6);
    this.letters(ctx, m.hero.name, -w / 2 - 4, h / 2 + 4, 38, '#fff', { ink: 7 });
    ctx.restore();
  }

  private wrap(ctx: CanvasRenderingContext2D, t: string, max: number): string[] {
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

  private bubble(ctx: CanvasRenderingContext2D, t: string, cx: number, cy: number, max: number, k: number): void {
    if (!t || k < 0.2) return;
    const now = performance.now() / 1000;
    ctx.save();
    ctx.font = `700 25px ${TEXT}`;
    const lines = this.wrap(ctx, t, max - 60);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 56;
    const h = lines.length * 29 + 30;
    ctx.translate(cx, cy);
    ctx.rotate(-0.02);
    const s = 0.85 + 0.15 * pop(Math.min(k - 0.2, now - this.selAt) / 0.18);
    ctx.scale(s, s);
    const shape = () => {
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 20);
      ctx.moveTo(-26, -h / 2 + 3);
      ctx.lineTo(4, -h / 2 - 30);
      ctx.lineTo(18, -h / 2 + 3);
    };
    ctx.translate(8, 9);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    shape();
    ctx.fill();
    ctx.translate(-8, -9);
    shape();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    lines.forEach((l, i) => ctx.fillText(l, 0, -h / 2 + 38 + i * 29));
    ctx.restore();
  }

  /** Narrator's box under the graphics rows. */
  private caption(ctx: CanvasRenderingContext2D, t: string, k: number): void {
    const r = { x: 352, y: 578, w: 868, h: 70 };
    ctx.save();
    ctx.globalAlpha = clamp01((k - 0.15) / 0.15);
    this.bar(ctx, r, '#fef3c7', 'rgba(0,0,0,0.65)', 5, 0.08);
    ctx.font = `700 25px ${TEXT}`;
    const lines = this.wrap(ctx, t, r.w - 60).slice(0, 2);
    ctx.fillStyle = '#1c1033';
    ctx.textAlign = 'left';
    lines.forEach((l, i) => ctx.fillText(l, r.x + 28, r.y + (lines.length > 1 ? 31 : 44) + i * 26));
    ctx.restore();
  }

  private hints(ctx: CanvasRenderingContext2D, m: PauseModel): void {
    const list: [string, string][] = m.touch
      ? [['TAP', m.page === 'main' ? 'CHOOSE' : 'CHANGE']]
      : m.page === 'main'
        ? [['↑ ↓', 'SELECT'], ['ENTER / A', 'OK'], ['ESC / START', 'RESUME']]
        : [['↑ ↓', 'SELECT'], ['← →', 'CHANGE'], ['ESC / B', 'BACK']];
    let x = 66;
    const y = 692;
    for (const [key, label] of list) {
      ctx.font = `700 18px ${TEXT}`;
      const kw = ctx.measureText(key).width + 18;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(x, y - 19, kw, 26, 5);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      ctx.fillText(key, x + 9, y);
      x += kw + 10;
      x += this.letters(ctx, label, x, y + 2, 22, '#fde047', { ink: 5 }) + 28;
    }
  }

  private confirm(ctx: CanvasRenderingContext2D, c: PauseConfirm, k: number, now: number): void {
    ctx.fillStyle = `rgba(6, 2, 16, ${0.72 * clamp01(k / 0.15)})`;
    ctx.fillRect(-W, -H, W * 3, H * 3);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    const s = 0.6 + 0.4 * pop(k / 0.22);
    ctx.scale(s, s);
    // starburst
    ctx.save();
    ctx.rotate(Math.sin(now * 0.8) * 0.03);
    for (const [grow, col] of [[14, INK], [0, '#dc2626']] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const f = i % 2 ? 1 : 1.2 + ((i * 7) % 5) * 0.03;
        ctx.lineTo(Math.cos(a) * (430 * f + grow), Math.sin(a) * (222 * f + grow));
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    this.bar(ctx, { x: -320, y: -160, w: 640, h: 320 }, '#1b1038', 'rgba(0,0,0,0.6)', 8, 0.08);
    this.letters(ctx, c.title, 0, -88, 56, '#fde047', { ink: 12, align: 'center', max: 570 });
    ctx.font = `700 26px ${TEXT}`;
    ctx.fillStyle = '#f1f5f9';
    ctx.textAlign = 'center';
    c.lines.forEach((l, i) => ctx.fillText(l, 0, -42 + i * 31));
    pauseConfirmRects().forEach((r, i) => {
      const sel = c.sel === i;
      const q = { ...r, x: r.x - W / 2, y: r.y - H / 2 };
      this.bar(ctx, q, sel ? YELLOW : '#3b2a6b', sel ? '#b91c1c' : undefined, 6);
      this.letters(ctx, i === 0 ? c.yes : c.no, q.x + q.w / 2, q.y + 43, 34, sel ? INK : '#fff', { ink: sel ? 0 : 6, align: 'center', max: q.w - 40 });
    });
    ctx.restore();
  }
}
