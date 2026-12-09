/**
 * Jet-stage LOADING phase: holds the stage on a loading screen until every model / image it needs is ready, then
 * renders each 3D module once into a throw-away canvas (one per frame, so the bar keeps moving) so their shaders
 * compile and textures upload BEFORE the showcase starts, instead of hitching the first seconds of the stage.
 */
export interface WarmStep {
  /** true once this asset is downloaded / decoded */
  ready: () => boolean;
  /** draw it once offscreen (compiles its shader programs); optional */
  warm?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  /** a 3D model the stage only needs later (a boss, an enemy vehicle): phones load it but skip the warm draw.
   *  Each warm draw opens a GPU context that closes again seconds into play; on iPhones that burst crashed
   *  Safari's GPU process (music cut out, the Alienship went black) and cut the music at stage start. */
  model?: boolean;
}

/** Phones / tablets play every stage without the LOADING screen (as before it existed): its burst of GPU work
 *  crashed Safari's GPU process on iPhones and cut the music. PC keeps it. */
export const PHONE = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

/** a slow link never hangs the stage: after this the stage starts anyway (the modules fall back as before) */
const MAX_WAIT = 20;
/** keep the screen up at least this long so it reads as a beat, not a flash */
const MIN_SHOW = 0.6;

export class ShmupLoader {
  done = false;
  private t = 0;
  private warmIdx = 0;
  private fadeT = 0;
  private scratch: HTMLCanvasElement | null = null;

  constructor(private steps: WarmStep[], private title: string, private onDone: () => void) {}

  private allReady(): boolean {
    return this.steps.every((s) => s.ready());
  }

  /** Overall 0..1: downloads count for the first 70 %, shader warm-up for the rest. */
  progress(): number {
    const n = this.steps.length || 1;
    const loaded = this.steps.filter((s) => s.ready()).length / n;
    return Math.min(1, loaded * 0.7 + (this.warmIdx / n) * 0.3);
  }

  update(dt: number, w: number, h: number): void {
    if (this.done) return;
    this.t += dt;
    const timedOut = this.t > MAX_WAIT;
    if (this.warmIdx < this.steps.length) {
      if (!this.allReady() && !timedOut) return;
      // one warm draw per frame
      const s = this.steps[this.warmIdx++];
      if (s.warm && s.ready() && !(s.model && PHONE)) {
        try {
          if (!this.scratch) this.scratch = document.createElement('canvas');
          const c = this.scratch;
          if (c.width !== w || c.height !== h) {
            c.width = Math.max(1, w);
            c.height = Math.max(1, h);
          }
          const ctx = c.getContext('2d');
          if (ctx) s.warm(ctx, c.width, c.height);
        } catch {
          /* a failed warm-up only costs the hitch it was meant to remove */
        }
      }
      return;
    }
    if (this.t < MIN_SHOW) return;
    this.fadeT += dt;
    if (this.fadeT >= 0.25) {
      this.done = true;
      this.scratch = null;
      this.onDone();
    }
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    ctx.save();
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, W, H);
    const u = Math.min(W, H) / 400;
    const p = this.progress();
    const a = 1 - Math.min(1, this.fadeT / 0.25);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.font = `${Math.round(13 * u)}px 'Press Start 2P', monospace`;
    ctx.fillText(this.title, W / 2, H / 2 - 34 * u);
    const dots = '.'.repeat(1 + (Math.floor(this.t * 3) % 3));
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `${Math.round(10 * u)}px 'Press Start 2P', monospace`;
    ctx.fillText(`LOADING${dots}`.padEnd(10, ' '), W / 2, H / 2 - 8 * u);
    const bw = Math.min(W * 0.6, 320 * u);
    const bh = Math.max(6, 8 * u);
    const bx = (W - bw) / 2;
    const by = H / 2 + 12 * u;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * p), bh - 4);
    ctx.restore();
  }
}

/** A step that is ready once `p` settles (resolved or rejected). */
export function promiseStep(p: Promise<unknown>, warm?: WarmStep['warm']): WarmStep {
  let settled = false;
  p.then(
    () => (settled = true),
    () => (settled = true)
  );
  return { ready: () => settled, warm };
}
