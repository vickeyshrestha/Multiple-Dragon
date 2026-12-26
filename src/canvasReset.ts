/**
 * GPU-reset recovery for pre-rendered canvas caches.
 *
 * When a phone's GPU process resets (memory pressure, app switching, driver hiccup) every GPU-backed canvas is
 * wiped. The main game canvas is redrawn each frame and recovers, but cached offscreen canvases (tinted sprites,
 * baked backgrounds, silhouettes, ...) silently stay blank and draw nothing until the page reloads. Each module
 * that caches canvases registers a reset here; the engine calls resetCanvasCaches() when it detects a reset, and
 * every cache rebuilds lazily on its next use.
 */
const handlers: Array<() => void> = [];

export function onCanvasCacheReset(fn: () => void): void {
  handlers.push(fn);
}

export function resetCanvasCaches(): void {
  for (const h of handlers) {
    try {
      h();
    } catch (err) {
      console.warn('[canvasReset] cache reset failed', err);
    }
  }
}

export function offCanvasCacheReset(fn: () => void): void {
  const i = handlers.indexOf(fn);
  if (i >= 0) handlers.splice(i, 1);
}

// ------------------------------------------------------------------ GPU reset detection
/** set by any watched WebGL canvas losing / getting back its context (even when both happen between two frames) */
let glResetSeen = false;
/** ?diag=1 overlay counters */
export const gpuStats = { glLost: 0, glRestored: 0, wipes: 0 };
const watchedGl = new WeakSet<HTMLCanvasElement>();
/** canvases whose context the game itself is throwing away (forceContextLoss): their events are not a reset */
const releasedGl = new WeakSet<HTMLCanvasElement>();

/** Call right before a deliberate renderer.forceContextLoss() so it isn't mistaken for a GPU reset. */
export function releaseGlCanvas(c: HTMLCanvasElement): void {
  releasedGl.add(c);
}

/** Call once per renderer canvas: a lost or restored context flags a reset for the engine's next health check.
 *  (A restored context keeps its programs but not its render targets, e.g. the PMREM environment: metal hulls go
 *  black. Only a full rebuild of the renderer brings them back.) */
export function watchGlCanvas(c: HTMLCanvasElement): void {
  if (watchedGl.has(c)) return;
  watchedGl.add(c);
  c.addEventListener('webglcontextlost', () => {
    if (releasedGl.has(c)) return;
    glResetSeen = true;
    gpuStats.glLost++;
  });
  c.addEventListener('webglcontextrestored', () => {
    if (releasedGl.has(c)) return;
    glResetSeen = true;
    gpuStats.glRestored++;
  });
}

/** 2D canvas wipe probe: a fresh GPU-sized canvas is filled, then read back exactly once on the next check (read
 *  once, so the browser never demotes it to a CPU canvas). Transparent on readback = the GPU wiped every canvas. */
let probe: HTMLCanvasElement | null = null;
function probeWiped(): boolean {
  let wiped = false;
  if (probe) {
    try {
      const g = probe.getContext('2d');
      const a = g ? g.getImageData(128, 128, 1, 1).data[3] : 255;
      wiped = a === 0;
    } catch {
      /* unreadable: say nothing */
    }
  }
  try {
    probe = document.createElement('canvas');
    probe.width = probe.height = 256; // big enough to be GPU-backed
    const g = probe.getContext('2d');
    if (g) {
      g.fillStyle = '#ff00ff';
      g.fillRect(0, 0, 256, 256);
    } else probe = null;
  } catch {
    probe = null;
  }
  return wiped;
}

/** Polled ~1x/s by the engine: true once if a GPU reset happened since the last call. */
let probeAt = 0;
/** Chrome / Android report a lost 2D canvas themselves (ctx.isContextLost(), which the engine checks): only browsers
 *  without it (Safari) need the read-back probe, whose GPU stall showed up in every profile of the game loop */
const NEED_WIPE_PROBE = typeof CanvasRenderingContext2D !== 'undefined' && !('isContextLost' in CanvasRenderingContext2D.prototype);
export function consumeGpuReset(): boolean {
  // the wipe probe reads a pixel back from the GPU: every 3 s is plenty, and keeps the stall off most frames
  const now = performance.now();
  let wiped = false;
  if (NEED_WIPE_PROBE && now >= probeAt) {
    probeAt = now + 3000;
    wiped = probeWiped();
  }
  if (wiped) gpuStats.wipes++;
  const hit = glResetSeen || wiped;
  glResetSeen = false;
  return hit;
}

/**
 * How long a 3D module keeps its WebGL renderer (context, compiled shaders, uploaded textures) after its last draw.
 * Rebuilding all of that is what made a 3D animal / vehicle / person "hitch" as it came into view after a short gap,
 * so renderers now live through a stage. Phones and tablets get a shorter life: their browsers allow fewer live
 * WebGL contexts at once (the oldest is lost when there are too many).
 */
const GL_IDLE_MS =
  typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 1 || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches))
    ? 25000
    : 90000;
let glPressure = false;
/** short of memory (memoryGuard.ts): renderers that are off screen go after seconds */
export function setGlPressure(on: boolean): void {
  glPressure = on;
}
export function glIdleMs(): number {
  return glPressure ? 6000 : GL_IDLE_MS;
}
