/**
 * How the 3D enemy aircraft of the jet stages fly: the stages move them as they always did, this gives every one its
 * attitude (banking into turns, rolls, a helicopter tipping forward to go and flaring to stop, a drone's flips), runs
 * its rotors, and lets the ones shot down spin away trailing smoke. Drawing: enemySquad3d.
 */
import { renderSquad, type SquadFrame, type SquadItem, type SquadKind } from './enemySquad3d';
import { onCanvasCacheReset } from './canvasReset';

const TAU = Math.PI * 2;
const R = Math.random;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const turnTo = (a: number, b: number, k: number) => a + (((b - a + Math.PI * 3) % TAU + TAU) % TAU - Math.PI) * k;

/**
 * Variety without more enemies: the original sprite enemies and the 3D aircraft share the same waves, taking turns.
 * null = the sprite.
 */
export class Rota {
  private n = new Map<string, number>();
  next(who: string, looks: ReadonlyArray<SquadKind | null>): SquadKind | null {
    const i = this.n.get(who) ?? 0;
    this.n.set(who, i + 1);
    return looks[i % looks.length];
  }
}

export interface SquadEnemy {
  on: boolean;
  /** null = one of the original sprite enemies */
  kind: SquadKind | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  r: number;
  flash: number;
}

/** nose-to-tail length as a multiple of the hit radius, per view */
const SIZE: Record<'top' | 'side', Record<SquadKind, number>> = {
  top: { drone: 2.3, skyraider: 2.9, mirage: 4, mig: 3.8, apache: 3.9 },
  side: { drone: 2.3, skyraider: 4, mirage: 4.6, mig: 4.4, apache: 4.3 },
};

interface Attitude { t: number; heading: number; bank: number; pitch: number; spin: number; rollAt: number; rollDir: number; seed: number }
interface Wreck extends SquadItem { on: boolean; t: number; vx: number; vy: number; vr: number; vh: number; size0: number; smokeT: number }
interface Puff { on: boolean; x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; hot: boolean }

let smoke: HTMLCanvasElement[] = [];
onCanvasCacheReset(() => {
  smoke = [];
});
function smokeSprites(): HTMLCanvasElement[] {
  if (smoke.length) return smoke;
  smoke = [['60,58,60', '40,40,44'], ['255,190,90', '230,80,20']].map(([a, b]) => {
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const g = c.getContext('2d');
    if (g) {
      const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, `rgba(${a},0.85)`);
      gr.addColorStop(0.5, `rgba(${b},0.45)`);
      gr.addColorStop(1, `rgba(${b},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, 48, 48);
    }
    return c;
  });
  return smoke;
}

export class EnemySquad {
  private att = new WeakMap<SquadEnemy, Attitude>();
  readonly wrecks: Wreck[] = [];
  private puffs: Puff[] = Array.from({ length: 90 }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 1, r: 8, hot: false }));
  private time = 0;

  constructor(
    private readonly view: 'top' | 'side',
    private readonly h: { u(): number; H(): number; aim(x: number, y: number): number; crash(x: number, y: number, size: number): void }
  ) {
    for (let i = 0; i < 12; i++)
      this.wrecks.push({ on: false, kind: 'drone', x: 0, y: 0, size: 1, size0: 1, heading: 0, bank: 0, pitch: 0, spin: 0, flash: 0, burn: 0, shade: 1, t: 0, vx: 0, vy: 0, vr: 0, vh: 0, smokeT: 0 });
  }

  attitude(e: SquadEnemy): Attitude {
    let a = this.att.get(e);
    if (!a || e.t < a.t) {
      a = { t: 0, heading: this.view === 'top' ? Math.PI / 2 : Math.PI, bank: 0, pitch: 0, spin: R() * 9, rollAt: Infinity, rollDir: R() < 0.5 ? -1 : 1, seed: R() * TAU };
      if (e.kind === 'drone') a.rollAt = R() < 0.4 ? 0.9 + R() * 1.6 : Infinity;
      if (e.kind === 'skyraider') a.rollAt = 1.5 + R() * 0.8;
      if (e.kind === 'mig' && this.view === 'side') a.rollAt = 1.1 + R() * 0.5;
      this.att.set(e, a);
    }
    return a;
  }

  update(dt: number, enemies: readonly SquadEnemy[]): void {
    const u = this.h.u();
    this.time += dt;
    for (const e of enemies) {
      if (!e.on || !e.kind || e.t < 0) continue;
      const a = this.attitude(e);
      const step = Math.max(0, e.t - a.t);
      a.t = e.t;
      a.spin += step;
      if (this.view === 'top') this.flyTop(e, a, step, u);
      else this.flySide(e, a, step, u);
    }
    for (const w of this.wrecks) if (w.on) this.fall(w, dt, u);
    for (const p of this.puffs) {
      if (!p.on) continue;
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t >= p.life) p.on = false;
    }
  }

  private flyTop(e: SquadEnemy, a: Attitude, dt: number, u: number): void {
    const k = (n: number) => Math.min(1, dt * n);
    const wob = Math.sin(e.t * 3.1 + a.seed);
    switch (e.kind) {
      case 'drone':
        // tips the way it is going; now and then one shows off with a flip
        a.heading = turnTo(a.heading, Math.PI / 2 + Math.sin(e.t * 0.9 + a.seed) * 0.5, k(3));
        a.pitch += (clamp(-e.vy / (620 * u), -0.42, 0.2) + wob * 0.05 - a.pitch) * k(5);
        a.bank += (clamp(-e.vx / (420 * u), -0.55, 0.55) + wob * 0.05 - a.bank) * k(6);
        break;
      case 'skyraider':
        // weathered old birds: they rock in the air, and roll right over one after another
        a.heading = turnTo(a.heading, Math.PI / 2 - clamp(e.vx / (900 * u), -0.3, 0.3), k(4));
        a.bank += (wob * 0.2 + clamp(-e.vx / (500 * u), -0.5, 0.5) - a.bank) * k(4);
        a.pitch += (-0.06 - a.pitch) * k(3);
        break;
      case 'apache': {
        // nose down to come in, flares to a stop, then turns to keep its gun on the jets, swaying; nose down to leave
        const hover = e.t > 1.3 && e.t < 9.1;
        const aim = clamp(this.h.aim(e.x, e.y), Math.PI / 2 - 0.65, Math.PI / 2 + 0.65);
        a.heading = turnTo(a.heading, hover ? aim : Math.PI / 2, k(1.6));
        const flare = 0.34 * Math.exp(-(((e.t - 1.45) / 0.45) ** 2));
        a.pitch += ((hover ? Math.sin(e.t * 1.3 + a.seed) * 0.05 : -0.32) + flare - a.pitch) * k(4);
        a.bank += (Math.sin(e.t * 0.8) * -0.26 * (hover ? 1 : 0.2) - a.bank) * k(3);
        break;
      }
      default: {
        // fighters: along their flight, onto the target to fire, then over on a wing and away
        const speed = Math.hypot(e.vx, e.vy);
        const want = e.t > 0.85 && e.t < 1.5 ? this.h.aim(e.x, e.y) : speed > 30 * u ? Math.atan2(e.vy, e.vx) : a.heading;
        const was = a.heading;
        a.heading = turnTo(a.heading, want, k(e.t < 0.1 ? 60 : 6));
        const rate = dt > 0 ? clamp((a.heading - was) / dt, -7, 7) : 0;
        a.bank += (clamp(rate * 0.24, -1.15, 1.15) - a.bank) * k(7);
        a.pitch += (0.08 - a.pitch) * k(3);
        if (e.t > 1.55 && a.rollAt === Infinity) {
          a.rollAt = e.t;
          a.rollDir = Math.sign(e.vx) || 1;
        }
      }
    }
  }

  private flySide(e: SquadEnemy, a: Attitude, dt: number, u: number): void {
    const k = (n: number) => Math.min(1, dt * n);
    const wob = Math.sin(e.t * 2.6 + a.seed);
    if (e.kind === 'apache') {
      const hover = e.t > 1.7 && e.t < 10.4;
      const flare = 0.3 * Math.exp(-(((e.t - 1.85) / 0.5) ** 2));
      const aim = this.h.aim(e.x, e.y);
      const dive = Math.cos(aim) < 0 ? clamp(Math.PI - ((aim % TAU) + TAU) % TAU, -0.22, 0.22) : 0;
      a.heading = turnTo(a.heading, Math.PI - (hover ? dive * 0.7 : 0), k(2));
      a.pitch += ((hover ? wob * 0.05 : -0.2) + flare - a.pitch) * k(4);
      a.bank += (Math.sin(e.t * 0.9) * 0.16 - a.bank) * k(3);
      return;
    }
    const climb = clamp(e.vy / Math.max(140 * u, Math.abs(e.vx)), -0.55, 0.55);
    a.heading = turnTo(a.heading, Math.PI - climb, k(7));
    a.pitch += (0 - a.pitch) * k(4);
    a.bank += (clamp(-e.vy / (420 * u), -0.7, 0.7) + wob * 0.1 - a.bank) * k(5);
    if (e.kind === 'mirage' && e.t > 1.55 && a.rollAt === Infinity) a.rollAt = e.t; // rolls as it lights the burner
  }

  /** the whole turn of a barrel roll, on top of the bank */
  private roll(e: SquadEnemy, a: Attitude): number {
    if (!(e.t > a.rollAt)) return 0; // none planned (rollAt is Infinity then: no sums with it, they give NaN)
    const dur = e.kind === 'skyraider' ? 1.15 : e.kind === 'drone' ? 0.5 : 0.7;
    return a.rollDir * TAU * smooth(a.rollAt, a.rollAt + dur, e.t);
  }

  item(e: SquadEnemy): SquadItem {
    const a = this.attitude(e);
    const kind = e.kind as SquadKind;
    const dash = this.view === 'side' ? clamp(-e.vx / (700 * this.h.u()), 0, 1) : clamp(Math.hypot(e.vx, e.vy) / (520 * this.h.u()), 0, 1);
    return {
      kind, x: e.x, y: e.y, size: e.r * SIZE[this.view][kind], heading: a.heading, bank: a.bank + this.roll(e, a), pitch: a.pitch, spin: a.spin,
      flash: e.flash > 0 ? 1 : 0, burn: 0.35 + 0.65 * dash,
    };
  }

  /** shot down: what is left of it spins away */
  down(e: SquadEnemy): void {
    if (!e.kind || (e.kind === 'drone' && R() < 0.4)) return;
    const w = this.wrecks.find((q) => !q.on);
    if (!w) return;
    const it = this.item(e);
    Object.assign(w, it, {
      on: true, t: 0, flash: 0, burn: 0, shade: 0.55, size0: it.size, vx: clamp(e.vx, -260 * this.h.u(), 260 * this.h.u()) * 0.6, vy: e.vy * (this.view === 'top' ? 0.4 : 0.6),
      vr: (R() < 0.5 ? -1 : 1) * (e.kind === 'apache' ? 1.5 : 5 + R() * 4), vh: (R() < 0.5 ? -1 : 1) * (e.kind === 'apache' || e.kind === 'drone' ? 7 : 1.6), smokeT: 0,
    });
  }

  private fall(w: Wreck, dt: number, u: number): void {
    w.t += dt;
    w.bank += w.vr * dt;
    w.spin += dt * Math.max(0, 1 - w.t) * 0.7;
    w.shade = Math.max(0.22, 0.55 - w.t * 0.5);
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    let gone: boolean;
    if (this.view === 'top') {
      // straight down into the jungle: smaller and smaller, carried back with the ground
      w.heading += w.vh * dt;
      w.vy += (70 * u - w.vy) * Math.min(1, dt * 2);
      w.size = w.size0 * (1 - 0.62 * smooth(0, 1.35, w.t));
      gone = w.t > 1.35;
    } else {
      w.vy += 620 * u * dt;
      if (w.kind === 'apache') w.pitch += Math.sin(w.t * 5) * dt;
      w.heading = turnTo(w.heading, Math.PI - clamp(w.vy / (520 * u), -0.5, 1.2), Math.min(1, dt * 3));
      gone = w.y > this.h.H() + w.size0 || w.t > 3;
    }
    w.smokeT -= dt;
    if (w.smokeT <= 0) {
      w.smokeT = 0.05;
      const p = this.puffs.find((q) => !q.on);
      if (p) Object.assign(p, { on: true, x: w.x + (R() - 0.5) * w.size * 0.2, y: w.y + (R() - 0.5) * w.size * 0.2, vx: this.view === 'top' ? 0 : -60 * u, vy: this.view === 'top' ? 60 * u : -20 * u, t: 0, life: 0.55 + R() * 0.4, r: w.size * (0.16 + R() * 0.1), hot: w.t < 0.5 && R() < 0.5 });
    }
    if (gone) {
      w.on = false;
      if (this.view === 'top') this.h.crash(w.x, w.y, w.size * 1.1);
    }
  }

  /** everything there is to draw this frame; null while the models are loading (or could not be): use the sprites */
  render(W: number, H: number, enemies: readonly SquadEnemy[], shadow?: { dx: number; dy: number; k: number }): SquadFrame | null {
    const items: SquadItem[] = [];
    for (const w of this.wrecks) if (w.on) items.push(w);
    for (const e of enemies) if (e.on && e.kind && e.t >= 0) items.push(this.item(e));
    if (!items.length) return NOTHING;
    return renderSquad(this.view, W, H, items, this.time, shadow);
  }

  drawSmoke(ctx: CanvasRenderingContext2D): void {
    const s = smokeSprites();
    ctx.save();
    for (const p of this.puffs) {
      if (!p.on) continue;
      const k = p.t / p.life;
      const r = p.r * (0.6 + 1.5 * k);
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.drawImage(s[p.hot && k < 0.5 ? 1 : 0], p.x - r, p.y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  /** drawn once off screen while the stage loads (every kind, so nothing is compiled in mid-fight) */
  warm(W: number, H: number): void {
    const kinds: SquadKind[] = ['drone', 'mirage', 'mig', 'skyraider', 'apache'];
    renderSquad(this.view, W, H, kinds.map((kind, i) => ({ kind, x: W * (0.1 + 0.2 * i), y: H / 2, size: 90, heading: Math.PI / 2, bank: 0, pitch: 0, spin: 1, flash: 0, burn: 1 })), 1, { dx: 0, dy: 0, k: 1 });
  }
}
const NOTHING: SquadFrame = { shadows: () => {}, draw: () => {} };
