/**
 * Stage 3-2: migrating birds far behind the fight. Geese in uneven V lines and, now and then, a loose flock of small
 * red birds, all flying to the left (against the jets), so that they pass slowly and always beak first.
 *
 * public/textures/far_birds.webp (24 KB) = the wing beats of the two 3D models, photographed by
 * scratch/photograph_birds.py and make_far_birds.mjs: row 0 geese, row 1 cardinals (cell 12 = gliding).
 * Plain small pictures on the 2D canvas: no 3D, no extra graphics memory. Scenery only: nothing can hit them.
 */
const BEAT = 12;
const LEVEL = 3; // geese: wings level, the picture they glide with
const CELL = 56; // size of a cell in the tinted copies
const HAZE = 'rgb(176,200,226)';

type Kind = 'geese' | 'small';
interface Bird {
  /** place in the flock, in bird sizes: behind the leader, and to the side (+ = nearer to us, lower on the screen) */
  back: number;
  side: number;
  seed: number;
  beat: number;
  rate: number;
}
interface Flock {
  kind: Kind;
  x: number; // the leader
  y: number;
  t: number;
  size: number; // px of one cell
  speed: number; // px/s through the air
  climb: number;
  birds: Bird[];
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Uneven V: one leg is often longer, gaps vary, sometimes there is only a single slanted line. */
export function geesePlaces(n: number): { back: number; side: number }[] {
  const out = [{ back: 0, side: 0 }];
  const share = Math.random() < 0.25 ? 0.12 : rnd(0.38, 0.62);
  const legs = [{ back: 0, side: 0, dir: 1 }, { back: 0, side: 0, dir: -1 }];
  for (let i = 1; i < n; i++) {
    const near = legs[0].back === 0 ? true : legs[1].back === 0 ? false : Math.random() < share;
    const leg = legs[near ? 0 : 1];
    leg.back += rnd(0.62, 0.86);
    leg.side += leg.dir * rnd(0.42, 0.58);
    out.push({ back: leg.back, side: leg.side });
  }
  return out;
}

export class FarBirds {
  public readonly flocks: Flock[] = [];
  private img: HTMLImageElement | null = null;
  private sheet: HTMLCanvasElement | null = null;
  private next = 0;
  private count = 0;
  private u = 1;

  /** `drift` = px the scenery moved to the left; no new flocks appear while `calm` is false (boss fights). */
  update(dt: number, drift: number, W: number, H: number, u: number, calm: boolean): void {
    if (!this.img) {
      this.img = new Image();
      this.img.src = '/textures/far_birds.webp';
    }
    this.u = u;
    this.next -= dt;
    if (calm && this.next <= 0 && this.flocks.length < 3) {
      const kind: Kind = this.count % 3 === 2 ? 'small' : 'geese';
      this.flocks.push(this.flock(kind, H, this.count === 0 ? W * 0.86 : W + 30 * u));
      this.count++;
      this.next = rnd(9, 17);
    }
    for (let i = this.flocks.length - 1; i >= 0; i--) {
      const f = this.flocks[i];
      f.t += dt;
      f.x -= drift + f.speed * dt;
      f.y += f.climb * dt;
      for (const b of f.birds) this.beat(f, b, dt);
      const last = f.birds.reduce((m, b) => Math.max(m, b.back), 0);
      if (f.x + (last + 3) * f.size < 0) this.flocks.splice(i, 1);
    }
  }

  private flock(kind: Kind, H: number, x: number): Flock {
    const far = Math.random(); // 0 = nearer, 1 = farthest
    const geese = kind === 'geese';
    const size = (geese ? 34 - 13 * far : 19 - 6 * far) * this.u;
    const n = geese ? Math.round(rnd(9, 17)) : Math.round(rnd(14, 24));
    const places = geese
      ? geesePlaces(n)
      : Array.from({ length: n }, () => ({ back: (Math.random() + Math.random()) * 4.5, side: (Math.random() + Math.random() - 1) * 3.4 }));
    return {
      kind, x, size,
      y: H * rnd(0.17, 0.4),
      t: rnd(0, 20),
      speed: size * (geese ? rnd(1.05, 1.25) : rnd(2, 2.4)),
      climb: rnd(-1.2, 0.6) * this.u,
      birds: places.map((p, i) => ({ ...p, seed: rnd(0, 100), beat: i * 1.7 + rnd(0, 2), rate: geese ? rnd(1.75, 2.05) : rnd(4.2, 5) })).sort((a, b) => a.side - b.side),
    };
  }

  /** Small birds beat in bursts and fall a little in between: 0..1 through one such bound. */
  private bound(f: Flock, b: Bird): number {
    return mod(f.t * 0.85 + b.seed, 1);
  }

  private beat(f: Flock, b: Bird, dt: number): void {
    const was = mod(b.beat, BEAT);
    if (f.kind === 'geese') {
      // a short rest on level wings every now and then
      const rest = Math.sin(f.t * 0.45 + b.seed) > 0.9;
      const to = was + b.rate * BEAT * dt;
      b.beat = rest && was <= LEVEL + 0.5 && to >= LEVEL ? LEVEL : to;
    } else if (this.bound(f, b) < 0.62) b.beat = was + b.rate * BEAT * dt;
  }

  /** A copy in the colour of the distance, small enough to stay smooth when it is drawn tiny. */
  private tinted(): HTMLCanvasElement | null {
    if (this.sheet) return this.sheet;
    const img = this.img;
    if (!img?.complete || !img.naturalWidth) return null;
    const c = document.createElement('canvas');
    c.width = CELL * 13;
    c.height = CELL * 2;
    const x = c.getContext('2d');
    if (!x) return null;
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = HAZE;
    x.globalAlpha = 0.2;
    x.fillRect(0, 0, c.width, CELL);
    x.globalAlpha = 0.38;
    x.fillRect(0, CELL, c.width, CELL);
    return (this.sheet = c);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const sheet = this.flocks.length ? this.tinted() : null;
    if (!sheet) return;
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    for (const f of this.flocks) {
      const geese = f.kind === 'geese';
      ctx.globalAlpha = geese ? 0.62 + 0.23 * Math.min(1, (f.size / this.u - 21) / 13) : 0.75;
      for (const b of f.birds) {
        const s = f.size * (1 + b.side * 0.03);
        // everyone follows the leader's gentle rises and falls a moment later, and never holds the place exactly
        const t = f.t - b.back * 0.55;
        let x = f.x + (b.back + b.side * 0.4 + Math.sin(f.t * 0.7 + b.seed) * 0.1) * f.size;
        let y = f.y + (b.side * 0.42 + Math.sin(t * 0.5) * 0.35 + Math.sin(f.t * 1.1 + b.seed * 2) * 0.07) * f.size;
        let cell = Math.floor(mod(b.beat, BEAT));
        if (!geese) {
          const k = this.bound(f, b);
          y += (k < 0.62 ? 0.5 - Math.sin((k / 0.62) * Math.PI - Math.PI / 2) * 0.5 : 0.5 - Math.cos(((k - 0.62) / 0.38) * Math.PI) * 0.5) * f.size * 0.55;
          x += Math.sin(f.t * 0.9 + b.seed * 3) * f.size * 0.35;
          if (k >= 0.62) cell = 12;
        }
        ctx.drawImage(sheet, cell * CELL, geese ? 0 : CELL, CELL, CELL, x - s / 2, y - s / 2, s, s);
      }
    }
    ctx.restore();
  }
}
