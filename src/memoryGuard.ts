/// <reference lib="es2021.weakref" />
/**
 * iPhones: Safari never says how much memory is left, and closes or resets the page without warning. So the game
 * - keeps its own count of what it holds on the GPU (3D models, textures, layers) and in shadow pictures,
 * - draws the 3D scenery layers at 100 / 85 / 70 % when that count or the frame rate asks for it,
 * - remembers a crash (the page died in the middle of a run) or a GPU reset and turns the graphics down one step.
 * Every other device only gets the resolution that its frame rate asks for (SpeedGovernor); ?diag=1 shows the count anywhere.
 */
import { gpuStats, setGlPressure } from './canvasReset';
import { getGraphicsSettings, isIPhone, setLayerScale, setRestfulTrees, stepDownGraphics } from './graphicsSettings';
import { silhouetteBytes, trimSilhouettes } from './sprites';

const MB = 1048576;
/** what an iPhone may hold before the game starts letting go: our own count, not Safari's limit, which is unknown
 *  (measured on HIGH: 95 to 150 in every stage) */
export const BUDGET_MB = 220;
export const guardOn = isIPhone();
const DIAG = typeof location !== 'undefined' && /[?&]diag=1/.test(location.search);

// ------------------------------------------------------------------ the count
interface GlCount {
  gl: WeakRef<WebGL2RenderingContext>;
  sizes: WeakMap<object, number>;
  bytes: number;
}
const counts: GlCount[] = [];
const byGl = new WeakMap<object, GlCount>();

function countOf(gl: WebGL2RenderingContext): GlCount {
  let c = byGl.get(gl);
  if (!c) {
    c = { gl: new WeakRef(gl), sizes: new WeakMap(), bytes: 0 };
    byGl.set(gl, c);
    counts.push(c);
    const own = c;
    (gl.canvas as HTMLCanvasElement).addEventListener?.('webglcontextlost', () => {
      own.bytes = 0;
      own.sizes = new WeakMap();
    });
  }
  return c;
}
function put(gl: WebGL2RenderingContext, obj: unknown, bytes: number, add = false): void {
  if (!obj) return;
  const c = countOf(gl);
  const had = c.sizes.get(obj as object) ?? 0;
  const now = add ? had + bytes : bytes;
  c.sizes.set(obj as object, now);
  c.bytes += now - had;
}

/** bytes per pixel of a WebGL internal format */
export function pixelBytes(f: number): number {
  if ((f >= 0x83f0 && f <= 0x83f3) || (f >= 0x8c4c && f <= 0x8c4f) || (f >= 0x9270 && f <= 0x9279) || (f >= 0x93b0 && f <= 0x93dd) || f === 0x8e8c || f === 0x8e8d) return 1;
  switch (f) {
    case 0x8229: // R8
      return 1;
    case 0x822b: // RG8
    case 0x822d: // R16F
    case 0x81a5: // DEPTH16
      return 2;
    case 0x881a: // RGBA16F
      return 8;
    case 0x8814: // RGBA32F
      return 16;
    default:
      return 4;
  }
}

function installCounter(): void {
  if (typeof WebGL2RenderingContext === 'undefined' || typeof WeakRef === 'undefined') return;
  const P = WebGL2RenderingContext.prototype;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Any = any;
  const wrap = (name: string, after: (gl: WebGL2RenderingContext, a: Any[]) => void) => {
    const orig = (P as Any)[name];
    if (typeof orig !== 'function') return;
    (P as Any)[name] = function (this: WebGL2RenderingContext, ...a: Any[]) {
      const r = orig.apply(this, a);
      try {
        after(this, a);
      } catch {
        /* only a count */
      }
      return r;
    };
  };
  const texture = (gl: WebGL2RenderingContext, target: number) =>
    gl.getParameter(
      target === gl.TEXTURE_2D ? gl.TEXTURE_BINDING_2D : target === gl.TEXTURE_2D_ARRAY ? gl.TEXTURE_BINDING_2D_ARRAY : target === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D : gl.TEXTURE_BINDING_CUBE_MAP
    );
  const mips = (levels: number) => (levels > 1 ? 4 / 3 : 1);
  wrap('texStorage2D', (gl, [t, levels, f, w, h]) => put(gl, texture(gl, t), w * h * pixelBytes(f) * mips(levels) * (t === gl.TEXTURE_CUBE_MAP ? 6 : 1)));
  wrap('texStorage3D', (gl, [t, levels, f, w, h, d]) => put(gl, texture(gl, t), w * h * d * pixelBytes(f) * mips(levels)));
  wrap('texImage2D', (gl, a) => {
    const [t, level, f] = a;
    const w = a.length > 6 ? a[3] : (a[5]?.naturalWidth ?? a[5]?.videoWidth ?? a[5]?.width ?? 0);
    const h = a.length > 6 ? a[4] : (a[5]?.naturalHeight ?? a[5]?.videoHeight ?? a[5]?.height ?? 0);
    const face = t >= 0x8515 && t <= 0x851a; // cube faces and mip levels add up
    put(gl, texture(gl, t), w * h * pixelBytes(f), level > 0 || (face && t > 0x8515));
  });
  wrap('deleteTexture', (gl, [x]) => put(gl, x, 0));
  wrap('renderbufferStorage', (gl, [, f, w, h]) => put(gl, gl.getParameter(gl.RENDERBUFFER_BINDING), w * h * pixelBytes(f)));
  wrap('renderbufferStorageMultisample', (gl, [, n, f, w, h]) => put(gl, gl.getParameter(gl.RENDERBUFFER_BINDING), w * h * pixelBytes(f) * Math.max(1, n)));
  wrap('deleteRenderbuffer', (gl, [x]) => put(gl, x, 0));
  wrap('bufferData', (gl, [t, d]) => {
    const which = t === gl.ELEMENT_ARRAY_BUFFER ? gl.ELEMENT_ARRAY_BUFFER_BINDING : t === gl.ARRAY_BUFFER ? gl.ARRAY_BUFFER_BINDING : 0;
    if (which) put(gl, gl.getParameter(which), typeof d === 'number' ? d : (d?.byteLength ?? 0));
  });
  wrap('deleteBuffer', (gl, [x]) => put(gl, x, 0));
}
if (guardOn || DIAG) installCounter();

export function memoryMB(): { models: number; layers: number; shadows: number; total: number; contexts: number } {
  let models = 0;
  let layers = 0;
  let contexts = 0;
  for (let i = counts.length - 1; i >= 0; i--) {
    const gl = counts[i].gl.deref();
    if (!gl) {
      counts.splice(i, 1);
      continue;
    }
    if (gl.isContextLost()) continue;
    contexts++;
    models += counts[i].bytes;
    layers += gl.drawingBufferWidth * gl.drawingBufferHeight * 12; // shown + drawn colour, depth
  }
  const shadows = silhouetteBytes();
  return { models: models / MB, layers: layers / MB, shadows: shadows / MB, total: (models + layers + shadows) / MB, contexts };
}

// ------------------------------------------------------------------ dynamic resolution
const SCALES = [1, 0.85, 0.7];
const WINDOW_MS = 3000;

/** Picks the scale of the 3D layers from the frame times and the memory count (1 = the whole budget). */
export class ResolutionGovernor {
  private i = 0;
  private sum = 0;
  private n = 0;
  private settle = 1000;
  private slow = 0;
  private goodMs = 0;
  private raised = 0;
  /** mean frame time before a step down made for speed, until it has proved itself */
  private before = 0;
  /** a smaller picture did not help (Low Power Mode caps Safari at 30 fps, or the CPU is the limit) */
  private useless = false;

  public get scale(): number {
    return SCALES[this.i];
  }

  /** a new stage: what helps may be different */
  public reset(): void {
    this.sum = this.n = this.slow = this.goodMs = this.raised = this.before = 0;
    this.settle = 1000;
    this.useless = false;
  }

  private go(i: number): void {
    this.i = Math.max(0, Math.min(SCALES.length - 1, i));
    this.settle = 1000;
    this.slow = this.goodMs = 0;
  }

  public frame(ms: number, memory: number): number {
    if (this.settle > 0) {
      this.settle -= ms;
      return this.scale;
    }
    this.sum += ms;
    this.n++;
    if (this.sum < WINDOW_MS) return this.scale;
    const mean = this.sum / this.n;
    this.sum = this.n = 0;
    if (this.before && mean > this.before * 0.93) {
      this.useless = true;
      this.before = 0;
      if (memory < 0.8) {
        this.go(this.i - 1);
        return this.scale;
      }
    }
    this.before = 0;
    if (memory > 1) {
      if (this.i < SCALES.length - 1) this.go(this.i + 1);
      return this.scale;
    }
    if (mean > 22) {
      this.goodMs = 0;
      if (++this.slow >= 2 && !this.useless && this.i < SCALES.length - 1) {
        this.go(this.i + 1);
        this.before = mean;
      }
      return this.scale;
    }
    this.slow = 0;
    this.goodMs = mean < 18.5 && memory < 0.8 ? this.goodMs + WINDOW_MS : 0;
    // two tries per stage: going back and forth would show
    if (this.goodMs >= 18000 && this.i > 0 && this.raised < 2) {
      this.raised++;
      this.go(this.i - 1);
    }
    return this.scale;
  }
}

/** computers, Android, iPads: from 1.5 times the game's own size down to about 0.8 times;
 *  at the last step the 3D trees are also drawn in every second frame only */
export const SPEED_SCALES = [1, 0.8, 0.67, 0.55];
const SPEED_WINDOW_MS = 1500;
/** 60 fps is 16.7 ms a frame; a screen that skips one frame in ten is already above this */
const TOO_SLOW_MS = 18.4;

/**
 * Everything but iPhones: holds 60 fps by drawing the 3D layers smaller. A screen shows a late picture only at its next
 * refresh, so one step may change nothing although it helps: it goes on to the smallest size before it judges. If even
 * that is no faster (the processor is the limit, or the browser runs at 30), the sharp picture comes back.
 */
export class SpeedGovernor {
  private i = 0;
  private sum = 0;
  private n = 0;
  private settle = 1500;
  private slow = 0;
  private goodMs = 0;
  private raised = 0;
  private first = 0;
  private useless = false;

  public get scale(): number {
    return SPEED_SCALES[this.i];
  }

  /** a new stage keeps the size found so far */
  public reset(): void {
    this.sum = this.n = this.slow = this.goodMs = this.raised = this.first = 0;
    this.settle = 1500;
    this.useless = false;
  }

  private go(i: number): void {
    this.i = i;
    this.settle = 600;
    this.slow = this.goodMs = 0;
  }

  public frame(ms: number): number {
    if (this.settle > 0) {
      this.settle -= ms;
      return this.scale;
    }
    this.sum += ms;
    this.n++;
    if (this.sum < SPEED_WINDOW_MS) return this.scale;
    const mean = this.sum / this.n;
    this.sum = this.n = 0;
    const last = SPEED_SCALES.length - 1;
    if (mean > TOO_SLOW_MS) {
      this.goodMs = 0;
      if (this.useless) return this.scale;
      if (this.i === last) {
        if (this.first && mean > this.first * 0.93) {
          this.useless = true;
          this.go(0);
        }
        this.first = 0;
      } else if (++this.slow >= 2) {
        if (!this.first) this.first = mean;
        this.go(this.i + 1);
      }
      return this.scale;
    }
    this.slow = this.first = 0;
    this.goodMs += SPEED_WINDOW_MS;
    // one try per stage to be sharper again: going back and forth would show
    if (this.goodMs >= 30000 && this.i > 0 && this.raised < 1) {
      this.raised++;
      this.go(this.i - 1);
    }
    return this.scale;
  }
}

const governor = new ResolutionGovernor();
const speed = new SpeedGovernor();
let checkAt = 0;
let memory = 0;
let shown = 1;

/** Once per frame of play. True = the layer scale changed: the 3D layers need their new size. */
export function guardFrame(ms: number): boolean {
  if (!guardOn) {
    const k = speed.frame(ms);
    if (k === shown) return false;
    shown = k;
    setLayerScale(k);
    setRestfulTrees(k === SPEED_SCALES[SPEED_SCALES.length - 1]);
    return true;
  }
  markRun();
  const now = performance.now();
  const cap = getGraphicsSettings().maxScale;
  if (now >= checkAt) {
    checkAt = now + 1000;
    // a phone that crashed before gets a smaller budget
    memory = memoryMB().total / (BUDGET_MB * cap);
    setGlPressure(memory > 1);
    if (memory > 1) trimSilhouettes(0);
  }
  const scale = Math.min(cap, governor.frame(ms, memory));
  if (scale === shown) return false;
  shown = scale;
  setLayerScale(scale);
  return true;
}

export function guardStageStart(name = ''): void {
  where = name;
  whereSince = performance.now();
  if (guardOn) governor.reset();
  else speed.reset();
}

export function guardReadout(): string {
  const m = memoryMB();
  return `mem ~${Math.round(m.total)}MB (3D ${Math.round(m.models)}, layers ${Math.round(m.layers)}, shadows ${Math.round(m.shadows)}) gl ${m.contexts} scale ${shown} lost ${gpuStats.glLost}${lastCrash ? ` | last crash: ${lastCrash}` : ''}`;
}

// ------------------------------------------------------------------ learning from crashes
const RUN_KEY = 'nepal_arcade_run_open_v1';
/** what the note of the last crash said: where in the game, for how long, what was held (?diag=1 shows it) */
const CRASH_KEY = 'nepal_arcade_last_crash_v1';
let lastCrash = '';
let where = '';
let whereSince = 0;
let noteAt = 0;
let marked = false;
let away = false;
let visibleSince = 0;
let onLowered: (() => void) | null = null;
let loweredAtBoot = false;

/** a run is on screen: the note is only still there at the next visit if the page died without a goodbye */
function markRun(): void {
  if (away) return;
  const now = performance.now();
  if (marked && now < noteAt) return;
  marked = true;
  noteAt = now + 5000;
  try {
    const m = memoryMB();
    localStorage.setItem(RUN_KEY, `${where || 'play'}, ${Math.round((now - whereSince) / 1000)} s in, ${Math.round(now / 60000)} min open, 3D ${Math.round(m.models)} MB, gl ${m.contexts}, lost ${gpuStats.glLost}`);
  } catch {
    /* private mode */
  }
}

/** the run ended, or the player left the page by themselves */
export function guardRunClosed(): void {
  if (!marked) return;
  marked = false;
  try {
    localStorage.removeItem(RUN_KEY);
  } catch {
    /* private mode */
  }
}

/** `cb` runs whenever the graphics were turned down after a crash (at once if that was the last visit) */
export function onGraphicsLowered(cb: () => void): void {
  onLowered = cb;
  if (loweredAtBoot) {
    loweredAtBoot = false;
    cb();
  }
}

/** The GPU dropped everything while playing. Resets right after coming back to the page are normal on iPhones. */
export function guardGpuReset(): boolean {
  if (!guardOn || away || performance.now() - visibleSince < 6000) return false;
  if (!stepDownGraphics()) return false;
  onLowered?.();
  return true;
}

if (guardOn) {
  try {
    const note = localStorage.getItem(RUN_KEY);
    if (note) {
      localStorage.removeItem(RUN_KEY);
      localStorage.setItem(CRASH_KEY, `${note} (${new Date().toISOString().slice(0, 16)})`);
      loweredAtBoot = stepDownGraphics();
    }
  } catch {
    /* private mode */
  }
  try {
    lastCrash = localStorage.getItem(CRASH_KEY) ?? '';
  } catch {
    /* private mode */
  }
  shown = getGraphicsSettings().maxScale;
  setLayerScale(shown);
  const leave = () => {
    away = true;
    guardRunClosed();
  };
  const back = () => {
    if (!away || document.hidden) return;
    away = false;
    visibleSince = performance.now();
  };
  window.addEventListener('pagehide', leave);
  window.addEventListener('blur', leave); // (the app switcher, from where Safari may be closed for good)
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : back()));
  for (const e of ['pageshow', 'focus', 'pointerdown', 'touchstart']) window.addEventListener(e, back, true);
}
