/**
 * Hero / boss photo portraits: always drawn whole ("contain", never cropped), with a South Park-style talking
 * mouth. Each photo has a hand-marked mouth cut line (normalised image coords, measured from the *_speak marks);
 * while talking, everything below that line inside a jaw-shaped region drops down and a dark mouth gap opens.
 */

export interface MouthLine {
  /** left end of the lips cut line (0..1 of image width / height) */
  x0: number;
  y0: number;
  /** right end */
  x1: number;
  y1: number;
}

/** keyed by file name in /portraits */
export const PORTRAIT_MOUTHS: Record<string, MouthLine> = {
  'saroj.jpg': { x0: 0.39, y0: 0.7331, x1: 0.6233, y1: 0.7331 },
  'vickey.jpg': { x0: 0.4248, y0: 0.4858, x1: 0.5757, y1: 0.4858 }, // the HD master close-up (art/vickey_hd)
  'striker.jpg': { x0: 0.4067, y0: 0.6787, x1: 0.5833, y1: 0.6853 },
  'khukuri.jpg': { x0: 0.4118, y0: 0.5886, x1: 0.6511, y1: 0.5676 },
  'kiran.jpg': { x0: 0.3811, y0: 0.7163, x1: 0.6164, y1: 0.7163 },
  'mahanayak.png': { x0: 0.3648, y0: 0.7154, x1: 0.5579, y1: 0.7612 },
};

export function mouthFor(src: string | null | undefined): MouthLine | undefined {
  if (!src) return undefined;
  const name = src.split('?')[0].split('/').pop() ?? '';
  return PORTRAIT_MOUTHS[name];
}

/** 0 / 1 jaw frames, about 7 flaps a second with a little irregularity so it reads as speech */
export function talkOpen(t: number): number {
  const f = Math.floor(t * 13);
  return (f * 7 + (f >> 2)) % 3 === 0 ? 0 : 1;
}

/**
 * Draw `img` fitted whole inside the box (letterboxed on `bg` if given), mouth opened by `open` (0..1).
 * Returns the drawn image rect.
 */
export function drawTalkingPortrait(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  nw: number,
  nh: number,
  x: number,
  y: number,
  w: number,
  h: number,
  mouth: MouthLine | undefined,
  open: number,
  bg?: string
): { dx: number; dy: number; dw: number; dh: number } {
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
  }
  const s = Math.min(w / nw, h / nh);
  const dw = nw * s;
  const dh = nh * s;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
  if (!mouth || open <= 0) return { dx, dy, dw, dh };

  const lx = dx + mouth.x0 * dw;
  const ly = dy + mouth.y0 * dh;
  const rx = dx + mouth.x1 * dw;
  const ry = dy + mouth.y1 * dh;
  const mw = Math.hypot(rx - lx, ry - ly);
  const ang = Math.atan2(ry - ly, rx - lx);
  const cx = (lx + rx) / 2;
  const cy = (ly + ry) / 2;
  const drop = Math.max(2, mw * 0.17) * open;

  ctx.save();
  // dark mouth gap
  ctx.fillStyle = '#2b0d0d';
  ctx.beginPath();
  ctx.ellipse(cx, cy + drop * 0.5, mw * 0.47, drop * 0.5 + 1.5, ang, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(240,240,235,0.85)'; // a hint of upper teeth
  ctx.beginPath();
  ctx.ellipse(cx, cy + 0.5, mw * 0.3, Math.max(0.8, drop * 0.14), ang, 0, Math.PI * 2);
  ctx.fill();

  // jaw: the area below the cut line (shifted down), bounded by a chin-shaped arc
  const ext = mw * 0.45;
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const ax = lx - ux * ext;
  const ay = ly - uy * ext + drop;
  const bx = rx + ux * ext;
  const by = ry + uy * ext + drop;
  const jawR = mw / 2 + ext;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.ellipse(cx, cy + drop, jawR, jawR * 1.25, ang, 0, Math.PI, false);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, dx, dy + drop, dw, dh);
  ctx.restore();
  return { dx, dy, dw, dh };
}
