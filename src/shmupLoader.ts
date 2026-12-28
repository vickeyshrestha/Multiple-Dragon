import { LoadingView } from './loadingScreen';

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

const PHONE = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

/** a slow link never hangs the stage: after this the stage starts anyway (the modules fall back as before) */
const MAX_WAIT = 20;
/** the page of the comic stays up at least this long, so it can be taken in (shorter if it was up already) */
const MIN_SHOW = 1.8;
const MIN_SHOW_ON = 0.6;
const LEAVE = 0.28;

export class ShmupLoader {
  done = false;
  private t = 0;
  private warmIdx = 0;
  private fadeT = 0;
  private scratch: HTMLCanvasElement | null = null;

  private view: LoadingView;
  private minShow: number;
  /** what the bar shows: runs after the real progress, never jumps */
  private shown = 0;

  constructor(private steps: WarmStep[], title: string, private onDone: () => void) {
    this.view = new LoadingView(title);
    this.minShow = this.view.from > 0 ? MIN_SHOW_ON : MIN_SHOW;
  }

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
    const loaded = this.warmIdx >= this.steps.length ? 1 : this.progress();
    this.shown += (Math.min(loaded, this.t / this.minShow) - this.shown) * Math.min(1, dt * 9);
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
    if (this.t < this.minShow || this.shown < 0.985) return;
    this.fadeT += dt;
    if (this.fadeT >= LEAVE) {
      this.done = true;
      this.scratch = null;
      this.onDone();
    }
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const { from } = this.view;
    const k = this.fadeT > 0 ? 1 : this.shown;
    this.view.draw(ctx, W, H, from + (1 - from) * k, Math.min(1, this.fadeT / LEAVE));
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
