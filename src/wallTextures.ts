import { getGraphicsSettings } from './graphicsSettings';

/**
 * Seamless wall textures for 2D background walls (Stages 1-3 facades / compound walls, Mustang houses).
 * Tiles are pre-baked by scratch/process_walls.py with relief shading from each texture's own grayscale bump
 * (stronger "_max" variant on MAXIMUM). Walls here are canvas-drawn, so instead of a Three.js material each wall
 * is filled with a world-anchored CanvasPattern at a fixed tile size (never stretched on wide walls) and then
 * lit with the scene's light (dusk / day / night grade + top-light, base occlusion).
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

const imgs = new Map<string, HTMLImageElement>();
const patterns = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern>>();

function getPattern(ctx: CanvasRenderingContext2D, tex: WallTex): CanvasPattern | null {
  const max = getGraphicsSettings().preset === 'MAXIMUM';
  const key = `${FILES[tex]}${max ? '_max' : ''}`;
  let img = imgs.get(key);
  if (!img) {
    img = new Image();
    img.src = `/textures/walls/${key}.jpg`;
    imgs.set(key, img);
  }
  if (!img.complete || img.naturalWidth === 0) return null;
  let perCtx = patterns.get(ctx);
  if (!perCtx) {
    perCtx = new Map();
    patterns.set(ctx, perCtx);
  }
  let pat = perCtx.get(key);
  if (!pat) {
    pat = ctx.createPattern(img, 'repeat') ?? undefined;
    if (!pat) return null;
    perCtx.set(key, pat);
  }
  return pat;
}

const LIGHT_MULTIPLY: Record<WallLight, string> = {
  dusk: '#c2a9a8', // warm-violet Kathmandu / Pokhara evening
  day: '#ebe7e6', // bright Himalayan daylight
  night: '#8a86a6', // Stage 3 night street
};

/**
 * Fill a wall rectangle with a seamless texture. `anchorX/anchorY` = screen position the texture is pinned to
 * (pass the wall's own left/top so it scrolls with the wall). `paint` optionally washes plaster/stucco with the
 * building's paint colour. Returns false while the texture is still loading (caller keeps its flat fill).
 */
export function fillTexturedWall(
  ctx: CanvasRenderingContext2D,
  tex: WallTex,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { anchorX?: number; anchorY?: number; light?: WallLight; paint?: string } = {}
): boolean {
  const pat = getPattern(ctx, tex);
  if (!pat) return false;
  const s = TILE_PX[tex] / 512;
  pat.setTransform(new DOMMatrix().translateSelf(opts.anchorX ?? x, opts.anchorY ?? y).scaleSelf(s, s));
  ctx.save();
  ctx.fillStyle = pat;
  ctx.fillRect(x, y, w, h);
  // Painted lime plaster / stucco keeps a hint of each building's colour
  if (opts.paint && (tex === 'plaster' || tex === 'stucco')) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = opts.paint;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
  }
  // Scene light: colour grade + soft top light and base ambient occlusion
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = LIGHT_MULTIPLY[opts.light ?? 'dusk'];
  ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = 'source-over';
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255, 214, 160, 0.10)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  return true;
}
