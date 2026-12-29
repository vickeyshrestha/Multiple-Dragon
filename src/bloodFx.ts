/**
 * Ground blood: splat decals from the Gilla blood-splatter pack (16 shapes, edges smoothed + a wet rim, baked into
 * one atlas with a diluted "washed" copy). Splats spill out as they land, big death pools keep creeping outwards for
 * a couple of seconds, and in the rain every splat thins, spreads and turns watery pink until it is washed away.
 *
 * Cost: one drawImage per splat (two while it is being washed), a hard cap on live splats, culled off screen; no
 * gradients, filters or per-frame canvases.
 */
const SRC = '/sprites/fx/blood_splats.webp';
const CELL = 192;
const MAX = 64;
/** ground-plane squash: splats lie flat on the road */
const FLAT = 0.42;
/** seconds of rain to wash a splat away */
const WASH_SECONDS = 9;

interface Decal {
  x: number;
  z: number;
  cell: number;
  w: number;
  age: number;
  delay: number;
  grow: number;
  life: number;
  wash: number;
  /** runoff direction while washing (+1 / -1) */
  run: 1 | -1;
}

export class BloodFx {
  private img: HTMLImageElement | null = null;
  private ready = false;
  private decals: Decal[] = [];

  /** starts loading the atlas (cheap to call repeatedly) */
  preload(): void {
    if (this.img || typeof Image === 'undefined') return;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => (this.ready = true);
    img.src = SRC;
    this.img = img;
  }

  clear(): void {
    this.decals.length = 0;
  }

  /**
   * A splat on the road at (x, z), `w` px wide when fully spread.
   * delay: seconds before it appears (blood still in the air); grow: seconds to spill out; life: seconds it stays.
   */
  splat(x: number, z: number, w: number, opts: { delay?: number; grow?: number; life?: number } = {}): void {
    this.preload();
    if (this.decals.length >= MAX) this.decals.shift(); // the oldest goes first
    this.decals.push({
      x,
      z,
      cell: Math.floor(Math.random() * 16),
      w,
      age: 0,
      delay: opts.delay ?? 0,
      grow: opts.grow ?? 0.35,
      life: opts.life ?? 16,
      wash: 0,
      run: Math.random() < 0.5 ? 1 : -1,
    });
  }

  update(dt: number, raining: boolean): void {
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      if (d.delay > 0) {
        d.delay -= dt;
        continue;
      }
      d.age += dt;
      if (raining) d.wash = Math.min(1, d.wash + dt / WASH_SECONDS);
      if (d.age >= d.life || d.wash >= 1) this.decals.splice(i, 1);
    }
  }

  /** draw every visible splat (call in the road layer, under the fighters) */
  draw(ctx: CanvasRenderingContext2D, cameraX: number, viewW: number): void {
    if (!this.ready || !this.img || this.decals.length === 0) return;
    const img = this.img;
    const a0 = ctx.globalAlpha;
    for (const d of this.decals) {
      if (d.delay > 0) continue;
      const px = d.x - cameraX;
      if (px + d.w < -20 || px - d.w > viewW + 20) continue;
      const g = d.grow > 0 ? Math.min(1, d.age / d.grow) : 1;
      const spread = 0.3 + 0.7 * (1 - (1 - g) * (1 - g) * (1 - g)); // spills out fast, then creeps
      const fade = Math.min(1, (d.life - d.age) / 2.5);
      const sx = (d.cell % 4) * CELL;
      const sy = Math.floor(d.cell / 4) * CELL;
      const w = d.w * spread * (1 + 0.25 * d.wash);
      const h = w * FLAT;
      if (d.wash < 1) {
        ctx.globalAlpha = a0 * fade * (1 - d.wash);
        ctx.drawImage(img, sx, sy, CELL, CELL, px - w / 2, d.z - h / 2, w, h);
      }
      if (d.wash > 0) {
        // the diluted copy runs a little along the road and fades out with the rain
        const ww = w * (1 + 0.5 * d.wash);
        const off = d.run * w * 0.18 * d.wash;
        ctx.globalAlpha = a0 * fade * Math.min(1, d.wash * 2) * (1 - d.wash);
        ctx.drawImage(img, sx + CELL * 4, sy, CELL, CELL, px - ww / 2 + off, d.z - h / 2, ww, h * 1.08);
      }
    }
    ctx.globalAlpha = a0;
  }
}
