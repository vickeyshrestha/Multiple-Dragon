// The 90s arcade hype lettering (the final-KO cheer, the stage-start shout): comic Bangers letters that fly in one by
// one on an arc, spinning, overshoot and flash white as they land, over a jagged starburst; a shine sweeps across once
// they are all down, and at the exit they pop upward and fade, one after the other.

import { onCanvasCacheReset } from './canvasReset';
import { LEAN_PICTURES } from './picturePool';

export interface HypeTheme {
  a: string;
  b: string;
  c: string;
  rim: string;
  shadow: string;
  glow?: string;
  shine: boolean;
}

/** gradient top/middle/bottom, rim, hard drop shadow, optional glow: chrome, fire, neon synthwave, bubblegum, gold */
export const HYPE_THEMES: HypeTheme[] = [
  { a: '#e0f2fe', b: '#ffffff', c: '#1e3a8a', rim: '#ec4899', shadow: '#1e1b4b', shine: true }, // chrome
  { a: '#fef08a', b: '#f97316', c: '#b91c1c', rim: '#450a0a', shadow: '#000000', shine: true }, // fire
  { a: '#f0abfc', b: '#e879f9', c: '#22d3ee', rim: '#581c87', shadow: '#0c0a3e', glow: '#f0abfc', shine: false }, // neon synthwave
  { a: '#fbcfe8', b: '#ec4899', c: '#7e22ce', rim: '#fde047', shadow: '#3b0764', shine: true }, // bubblegum
  { a: '#fef9c3', b: '#facc15', c: '#a16207', rim: '#422006', shadow: '#000000', shine: true }, // gold
];

export const HYPE_FONT = '"Bangers", Impact, "Arial Black", sans-serif';

/** sets the font and measures each letter (the word is drawn letter by letter) */
export function measureHype(ctx: CanvasRenderingContext2D, text: string, size: number): { letters: string[]; widths: number[]; total: number } {
  ctx.font = `${size}px ${HYPE_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const letters = [...text];
  const widths = letters.map((ch) => ctx.measureText(ch).width + size * 0.05);
  return { letters, widths, total: widths.reduce((a, b) => a + b, 0) };
}

export interface HypeWord {
  letters: string[];
  widths: number[];
  total: number;
  size: number;
  /** left edge and vertical centre of the word */
  x: number;
  y: number;
  /** seconds since the word started */
  t: number;
  /** when the letters start to pop away */
  exitT: number;
  /** -1: the letters fly in from the left, 1: from the right */
  dir: number;
  th: HypeTheme;
  /** overall opacity (0..1) */
  fade: number;
  /** a free-running clock for the wobble */
  elapsed: number;
  /** screen width (how far the letters fly in from) */
  W: number;
  /** draw the starburst behind the word */
  burst?: boolean;
}

/** one letter in its full dress, centred on 0,0 */
function paintLetter(ctx: CanvasRenderingContext2D, ch: string, size: number, th: HypeTheme): void {
  // hard offset drop shadow, then a thick black outline and the coloured rim
  ctx.fillStyle = th.shadow;
  ctx.strokeStyle = th.shadow;
  ctx.lineWidth = size * 0.16;
  ctx.strokeText(ch, size * 0.09, size * 0.09);
  ctx.fillText(ch, size * 0.09, size * 0.09);
  ctx.lineWidth = size * 0.15;
  ctx.strokeStyle = '#000';
  ctx.strokeText(ch, 0, 0);
  ctx.lineWidth = size * 0.065;
  ctx.strokeStyle = th.rim;
  ctx.strokeText(ch, 0, 0);
  const g = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
  g.addColorStop(0, th.a);
  g.addColorStop(0.5, th.b);
  g.addColorStop(0.52, th.c);
  g.addColorStop(1, th.b);
  if (th.glow) {
    ctx.shadowColor = th.glow;
    ctx.shadowBlur = size * 0.35;
  }
  ctx.fillStyle = g;
  ctx.fillText(ch, 0, 0);
  ctx.shadowBlur = 0;
  if (th.shine) {
    // a thin white shine stripe across the letter
    ctx.save();
    ctx.beginPath();
    ctx.rect(-size, -size * 0.2, size * 2, size * 0.07);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }
}

/**
 * iPhones: a letter that spins and bounces is a new shape in every frame, and WebKit keeps the picture of each one it
 * has drawn: the opening shout alone left some 80 MB behind. There every letter is painted once and that is moved.
 */
const LETTER_RES = 2;
const letterPictures = new Map<string, { c: HTMLCanvasElement; white: HTMLCanvasElement; half: number }>();
onCanvasCacheReset(() => letterPictures.clear());
function letterPicture(ch: string, size: number, th: HypeTheme): { c: HTMLCanvasElement; white: HTMLCanvasElement; half: number } | null {
  const key = `${ch}|${size}|${th.a}${th.c}`;
  const hit = letterPictures.get(key);
  if (hit) return hit;
  const half = Math.ceil(size * (th.glow ? 1.15 : 0.9));
  const make = (paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement | null => {
    const c = document.createElement('canvas');
    c.width = c.height = half * 2 * LETTER_RES;
    const g = c.getContext('2d');
    if (!g) return null;
    g.scale(LETTER_RES, LETTER_RES);
    g.translate(half, half);
    g.font = `${size}px ${HYPE_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    paint(g);
    return c;
  };
  const c = make((g) => paintLetter(g, ch, size, th));
  const white = make((g) => {
    g.fillStyle = '#ffffff';
    g.fillText(ch, 0, 0);
  });
  if (!c || !white) return null;
  if (letterPictures.size >= 40) {
    for (const p of letterPictures.values()) p.c.width = p.white.width = 0;
    letterPictures.clear();
  }
  const made = { c, white, half };
  letterPictures.set(key, made);
  return made;
}

/** draws one word (the font must already be set: measureHype does it) */
export function drawHypeWord(ctx: CanvasRenderingContext2D, w: HypeWord): void {
  const { letters, widths, total, size, y, t, exitT, dir, th, fade, elapsed, W } = w;
  const wordX0 = w.x;
  let x = w.x;
  if (w.burst === false) {
    drawLetters();
    return;
  }
  const easeBack = (k: number): number => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
  // a jagged 90s starburst punches in behind the word
  {
    const bk = Math.min(1, Math.max(0, (t - 0.02) / 0.22));
    const out = t > exitT ? Math.min(1, (t - exitT) / 0.35) : 0;
    if (bk > 0 && out < 1) {
      const sc = easeBack(bk) * (1 - out);
      const bx = wordX0 + total / 2, by = y;
      const rx = (total / 2 + size * 0.55) * sc, ry = size * 1.0 * sc;
      const spikes = 16;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(-0.05 + Math.sin(elapsed * 1.5) * 0.02);
      for (const [k, fill] of [[1, th.shadow], [0.8, th.c]] as const) {
        ctx.beginPath();
        for (let j = 0; j < spikes * 2; j++) {
          const a = (j / (spikes * 2)) * Math.PI * 2;
          const r = j % 2 === 0 ? 1 : 0.72 + 0.08 * Math.sin(j * 2.3);
          const px = Math.cos(a) * rx * r * k, py = Math.sin(a) * ry * r * k;
          if (j === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.globalAlpha = (k === 1 ? 0.92 : 0.55) * fade;
        ctx.fillStyle = fill;
        ctx.fill();
        if (k === 1) {
          ctx.lineWidth = Math.max(2, size * 0.06);
          ctx.strokeStyle = th.rim;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
  drawLetters();

  function drawLetters(): void {
    const nLetters = letters.length;
    const landedAll = 0.05 + nLetters * 0.05 + 0.2;
    const sweepK = (t - landedAll) / 0.45; // a shine sweeps across once every letter has landed
    letters.forEach((ch, i) => {
      const cw = widths[i];
      x += cw;
      const lt = t - 0.05 - i * 0.05;
      if (lt <= 0 || ch === ' ') return;
      const FLY = 0.2;
      let offX = 0, offY = 0, spin = 0, pop: number;
      if (lt < FLY) {
        const k = lt / FLY;
        const e = 1 - Math.pow(1 - k, 3);
        offX = dir * W * 0.28 * (1 - e);
        offY = -size * 1.6 * (1 - e) - Math.sin(k * Math.PI) * size * 0.6;
        spin = dir * (1 - e) * 2.6;
        pop = 0.45 + 0.85 * e;
      } else {
        const st = lt - FLY;
        pop = 1 + 0.3 * Math.exp(-st * 13) * Math.cos(st * 32);
      }
      let alpha = fade * Math.min(1, lt / 0.06);
      const ex = t > exitT ? Math.min(1, Math.max(0, (t - exitT - i * 0.03) / 0.4)) : 0;
      if (ex > 0) {
        offY -= size * 2.6 * ex * ex;
        spin += dir * -ex * 0.8;
        alpha *= 1 - ex;
      }
      if (alpha <= 0.01) return;
      const tilt = (i % 2 === 0 ? -1 : 1) * 0.08 + Math.sin(elapsed * 6 + i) * 0.025 + spin;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x - cw / 2 + offX, y + offY + Math.sin(elapsed * 7 + i * 1.3) * 2);
      ctx.rotate(tilt);
      ctx.transform(1, 0, -0.18, 1, 0, 0); // the 90s forward slant
      ctx.scale(pop, pop);
      const made = LEAN_PICTURES ? letterPicture(ch, size, th) : null;
      if (made) ctx.drawImage(made.c, -made.half, -made.half, made.half * 2, made.half * 2);
      else paintLetter(ctx, ch, size, th);
      // white flash as the letter slams down, and the shine sweeping across the word
      const flash = lt >= FLY && lt < FLY + 0.12 ? 1 - (lt - FLY) / 0.12 : 0;
      const sweepX = wordX0 - size + (total + size * 2) * sweepK;
      const sweep = sweepK > 0 && sweepK < 1 ? Math.max(0, 1 - Math.abs(x - cw / 2 - sweepX) / (size * 0.7)) : 0;
      const white = Math.max(flash * 0.9, sweep * 0.75);
      if (white > 0.01) {
        ctx.globalAlpha = alpha * white;
        if (made) ctx.drawImage(made.white, -made.half, -made.half, made.half * 2, made.half * 2);
        else {
          ctx.fillStyle = '#ffffff';
          ctx.fillText(ch, 0, 0);
        }
      }
      ctx.restore();
    });
  }
}
