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
