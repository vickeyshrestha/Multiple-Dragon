/**
 * The size of a 3D module's drawing buffer that several pictures share (animals, pets, vehicles).
 *
 * Every drawImage() from a WebGL canvas copies the whole canvas, not just the picture in its corner, and Safari's
 * graphics process may hold dozens of those copies while it catches up. The buffers only ever grew, so after one large
 * animal every small one cost 5.6 MB a draw: in Chitwan the process went from 170 to 600 MB in seconds, enough for an
 * iPhone to close it. On iPhones the buffer therefore also shrinks, to what was really needed in the last moments.
 */
import { LEAN_PICTURES } from './picturePool';

const WINDOW_MS = 1200;
const STEP = 64;
const up = (n: number): number => Math.ceil(n / STEP) * STEP;

export class BufferFit {
  w = 0;
  h = 0;
  private maxW = 0;
  private maxH = 0;
  private since = 0;

  constructor(
    private shrinks = LEAN_PICTURES,
    private now: () => number = () => performance.now()
  ) {}

  /** A picture of pw x ph comes next: true = the buffer must be set to w x h first. */
  need(pw: number, ph: number): boolean {
    this.maxW = Math.max(this.maxW, pw);
    this.maxH = Math.max(this.maxH, ph);
    if (pw > this.w || ph > this.h) {
      this.w = Math.max(this.w, up(pw));
      this.h = Math.max(this.h, up(ph));
      return true;
    }
    if (!this.shrinks) return false;
    const t = this.now();
    if (!this.since) this.since = t;
    if (t - this.since < WINDOW_MS) return false;
    const w = up(this.maxW);
    const h = up(this.maxH);
    this.since = t;
    this.maxW = pw;
    this.maxH = ph;
    if (w * h > this.w * this.h * 0.7) return false;
    this.w = w;
    this.h = h;
    return true;
  }

  reset(): void {
    this.w = this.h = this.maxW = this.maxH = this.since = 0;
  }
}

/** iPhones: nothing of this picture (canvas units of ctx) would be seen, so it need not be drawn at all */
export function outOfSight(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): boolean {
  if (!LEAN_PICTURES || typeof ctx.getTransform !== 'function') return false;
  const m = ctx.getTransform();
  if (m.b || m.c) return false; // (turned: not worth the sums)
  const x0 = Math.min(x * m.a, (x + w) * m.a) + m.e;
  const x1 = Math.max(x * m.a, (x + w) * m.a) + m.e;
  const y0 = Math.min(y * m.d, (y + h) * m.d) + m.f;
  const y1 = Math.max(y * m.d, (y + h) * m.d) + m.f;
  return x1 < 0 || y1 < 0 || x0 > ctx.canvas.width || y0 > ctx.canvas.height;
}
