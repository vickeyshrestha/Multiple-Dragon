/**
 * Cheap "stencil" ground shadows: the caster's real rendered silhouette (alpha only), captured into a small
 * low-res canvas and filled with a deep shadow tint. Drawn back scaled up, the low resolution gives the edge a
 * soft penumbra for free; a second, slightly larger and fainter pass widens it. Two drawImage calls per caster,
 * no ctx.filter (slow / missing on some mobile browsers), no extra 3D renders.
 */
export class Silhouette {
  readonly canvas = document.createElement('canvas');
  private readonly cx = this.canvas.getContext('2d');
  /** CSS size of what was captured (the draw size at scale 1) */
  cssW = 0;
  cssH = 0;
  ready = false;

  constructor(private readonly res = 0.35, private readonly tint = '#03120b') {}

  /** capture a region of `src` that is shown at cssW x cssH CSS px */
  capture(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, cssW: number, cssH: number): void {
    const c = this.cx;
    if (!c || sw <= 0 || sh <= 0) return;
    const w = Math.max(4, Math.round(cssW * this.res));
    const h = Math.max(4, Math.round(cssH * this.res));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    } else c.clearRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    c.imageSmoothingEnabled = true;
    c.drawImage(src, sx, sy, sw, sh, 1, 1, w - 2, h - 2); // 1 px clear border keeps the edge soft when stretched
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = this.tint;
    c.fillRect(0, 0, w, h);
    this.cssW = cssW;
    this.cssH = cssH;
    this.ready = true;
  }

  /** draw centred at (x, y), scaled by k and rotated by rot, with a soft penumbra */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, alpha: number, rot = 0): void {
    if (!this.ready || alpha <= 0.01) return;
    const w = this.cssW * k;
    const h = this.cssH * k;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.globalAlpha = alpha * 0.45;
    ctx.drawImage(this.canvas, -w * 0.54, -h * 0.54, w * 1.08, h * 1.08);
    ctx.globalAlpha = alpha * 0.75;
    ctx.drawImage(this.canvas, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
}
