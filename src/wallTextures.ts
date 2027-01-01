import { onCanvasCacheReset } from './canvasReset';
import { getGraphicsSettings } from './graphicsSettings';

/**
 * Seamless wall textures for 2D background walls (Stages 1-3 facades / compound walls, Mustang houses).
 * Tiles are pre-baked by scratch/process_walls.py with relief shading from each texture's own grayscale bump
 * (stronger "_max" variant on MAXIMUM).
 *
 * PERFORMANCE: the first version filled every wall every frame with a scaled pattern + paint wash + a
 * `multiply` composite + a fresh gradient. On a GPU canvas, `multiply` has no fixed-function blend, so each
 * fill forced a copy of the pixels under the wall (dst read) and a pipeline flush, ~6-10 times per frame,
 * on a canvas that is also uploaded to WebGL every frame. Images also decoded lazily the moment a wall
 * scrolled on screen (hitch). Now each distinct wall (texture x size x paint x light x tier) is composed ONCE
 * into a small offscreen canvas, promoted to an ImageBitmap (GPU-resident), and drawn per frame with a single
 * plain source-over drawImage, as cheap as a sprite. Textures are fetched and decoded up front.
 */
export type WallTex = 'brick' | 'plaster' | 'stone' | 'stucco';
export type WallLight = 'dusk' | 'day' | 'night';

const FILES: Record<WallTex, string> = {
  brick: 'wall_nepali_brick',
  plaster: 'wall_chuna_plaster',
  stone: 'wall_river_stone',
  stucco: 'wall_aged_stucco',
};
/** On-screen size of one 512px tile (px) so bricks / stones read at a believable scale. */
const TILE_PX: Record<WallTex, number> = { brick: 150, plaster: 230, stone: 175, stucco: 230 };

/** Left-to-right texture order per stage; cycling a 4-entry list never puts the same texture side by side. */
const STAGE_SEQUENCE: Record<number, WallTex[]> = {
  1: ['brick', 'plaster', 'stucco', 'stone'],
  2: ['stone', 'plaster', 'brick', 'stucco'],
  3: ['stucco', 'brick', 'stone', 'plaster'],
};

let currentStage = 1;
/** Engine: which stage's wall sequence the shared renderers should use. */
export function setWallStage(stage: number): void {
  currentStage = stage;
}

/** Texture for the n-th wall (left to right) in the current stage — never equal to wall n-1. */
export function wallTexForIndex(n: number, stage = currentStage): WallTex {
  const seq = STAGE_SEQUENCE[stage] ?? STAGE_SEQUENCE[1];
  return seq[((n % seq.length) + seq.length) % seq.length];
}

// ---------- texture loading (eager + decoded off the frame path) ----------
const imgs = new Map<string, HTMLImageElement>();
const ready = new Set<string>();

function loadTile(key: string): void {
  if (imgs.has(key)) return;
  const img = new Image();
  img.src = `/textures/walls/${key}.jpg`;
  imgs.set(key, img);
  const done = () => ready.add(key);
  if (typeof img.decode === 'function') img.decode().then(done, () => img.complete && img.naturalWidth > 0 && done());
  else img.onload = done;
}

function tileKey(tex: WallTex, max: boolean): string {
  return `${FILES[tex]}${max ? '_max' : ''}`;
}

/** Fetch + decode the tiles for the current tier now, so nothing decodes mid-fight. */
export function preloadWallTextures(): void {
  const max = getGraphicsSettings().preset === 'MAXIMUM';
  for (const t of Object.keys(FILES) as WallTex[]) loadTile(tileKey(t, max));
}
if (typeof window !== 'undefined') preloadWallTextures();

// ---------- baked wall cache ----------
const LIGHT_MULTIPLY: Record<WallLight, string> = {
  dusk: '#c2a9a8', // warm-violet Kathmandu / Pokhara evening
  day: '#ebe7e6', // bright Himalayan daylight
  night: '#8a86a6', // Stage 3 night street
};

type Baked = { src: CanvasImageSource };
const baked = new Map<string, Baked>();
onCanvasCacheReset(() => baked.clear());
const MAX_BAKED = 96;

function bakeWall(img: HTMLImageElement, tex: WallTex, w: number, h: number, light: WallLight, paint?: string): Baked | null {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  const pat = g.createPattern(img, 'repeat');
  if (!pat) return null;
  const s = TILE_PX[tex] / 512;
  pat.setTransform(new DOMMatrix().scaleSelf(s, s)); // pinned to the wall's own top-left, as before
  g.fillStyle = pat;
  g.fillRect(0, 0, w, h);
  // Painted lime plaster / stucco keeps a hint of each building's colour
  if (paint && (tex === 'plaster' || tex === 'stucco')) {
    g.globalAlpha = 0.3;
    g.fillStyle = paint;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
  // Scene light grade (multiply happens once here, never on the live canvas)
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = LIGHT_MULTIPLY[light];
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255, 214, 160, 0.10)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  const entry: Baked = { src: c };
  // Promote to a GPU-resident ImageBitmap so the per-frame blit never re-uploads the canvas
  if (typeof createImageBitmap === 'function') {
    createImageBitmap(c).then((bmp) => {
      entry.src = bmp;
      c.width = c.height = 0; // (the bitmap is the one that is drawn: give the canvas's memory back now)
    }, () => {});
  }
  return entry;
}

/**
 * Draw a textured wall rectangle (one cached blit). `paint` optionally washes plaster/stucco with the
 * building's paint colour. Returns false while the texture is still loading (caller keeps its flat fill).
 */
export function fillTexturedWall(
  ctx: CanvasRenderingContext2D,
  tex: WallTex,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { light?: WallLight; paint?: string } = {}
): boolean {
  const max = getGraphicsSettings().preset === 'MAXIMUM';
  const tk = tileKey(tex, max);
  if (!ready.has(tk)) {
    loadTile(tk); // tier switched: start fetching, keep flat fill meanwhile
    return false;
  }
  const bw = Math.max(1, Math.round(w));
  const bh = Math.max(1, Math.round(h));
  const light = opts.light ?? 'dusk';
  const key = `${tk}|${bw}x${bh}|${light}|${opts.paint ?? ''}`;
  let entry = baked.get(key);
  if (!entry) {
    if (baked.size >= MAX_BAKED) {
      // Viewport resizes can mint new sizes; drop the oldest entries
      const first = baked.keys().next().value;
      if (first !== undefined) {
        const old = baked.get(first)?.src;
        if (old && 'close' in old) (old as ImageBitmap).close();
        baked.delete(first);
      }
    }
    const made = bakeWall(imgs.get(tk)!, tex, bw, bh, light, opts.paint);
    if (!made) return false;
    entry = made;
    baked.set(key, entry);
  }
  ctx.drawImage(entry.src, x, y, w, h);
  return true;
}
