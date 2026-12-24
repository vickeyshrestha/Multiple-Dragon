/**
 * The jet stages' golden eagle power-up. Catching the gold "E" capsule calls in a golden eagle as big as a fighter
 * jet: it screams in with a barrel roll, escorts the pilot who caught it, and for 10 seconds hunts the enemy jets:
 * it dives on one, rakes it with its talons until it breaks apart, then shows off (rolls, loops, an Immelmann turn)
 * and picks the next. When its time is up it screeches and climbs away. No timer on screen. It never touches bosses
 * and nothing can hurt it.
 * Works for both views: Stage 1-2 is seen from above (flying up the screen), Stage 3-1 from the side (flying right).
 */

import { drawEagle3D, ensureSpecies, wildModelReady } from './wildlife3d';

export interface EagleTarget {
  on: boolean;
  x: number;
  y: number;
  r: number;
}

export interface EagleHost<T extends EagleTarget> {
  view: 'top' | 'side';
  W(): number;
  H(): number;
  u(): number;
  /** the wingspan on screen (about the size of the pilot's jet) */
  span(): number;
  /** where the pilot who caught it is (null while that jet is down) */
  anchor(): { x: number; y: number } | null;
  /** enemy jets it may hunt (on screen, not bosses) */
  targets(): T[];
  /** one rake of the talons */
  strike(t: T): void;
  screech(): void;
  slash(): void;
  spark(x: number, y: number, n: number, color: string): void;
}

type EState = 'off' | 'enter' | 'escort' | 'hunt' | 'maul' | 'stunt' | 'leave';
type Stunt = 'roll' | 'loop' | 'immelmann' | 'corkscrew';

/** seconds it fights before it leaves */
export const EAGLE_DURATION = 10;
const TAU = Math.PI * 2;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class EagleAlly<T extends EagleTarget> {
  private state: EState = 'off';
  private x = 0;
  private y = 0;
  private heading = 0;
  private speed = 0;
  private roll = 0;
  private bank = 0;
  private extraRoll = 0;
  private life = 0;
  private t = 0;
  private clip = '06_Fly_Glide';
  private clipT = 0;
  private prevClip = '';
  private prevT = 0;
  private blend = 1;
  private target: T | null = null;
  private tickT = 0;
  private stunt: Stunt = 'roll';
  private stuntDur = 1;
  private stuntH0 = 0;
  private turnRate = 0;
  private escortSide = 1;
  private trail: Array<{ x: number; y: number; a: number }> = [];
  private feathers: Array<{ x: number; y: number; vx: number; vy: number; rot: number; life: number }> = [];
  private warmed = false;

  constructor(private host: EagleHost<T>) {}

  get active(): boolean {
    return this.state !== 'off';
  }

  reset(): void {
    this.state = 'off';
    this.target = null;
    this.trail = [];
    this.feathers = [];
  }

  /** start loading (and compile it once off screen when ready), so the call-in never hitches */
  preload(): void {
    ensureSpecies('eagle');
    if (!this.warmed && wildModelReady('eagle')) {
      this.warmed = true;
      const c = document.createElement('canvas');
      c.width = c.height = 2;
      const cx = c.getContext('2d');
      if (cx) drawEagle3D(cx, { id: 'eagle_warm', x: 0, y: 0, span: 120, heading: 0, roll: 0, clip: '05_Fly_Flap', time: 0 });
    }
  }

  /** the capsule was caught: the eagle swoops in (or, if already out, its time starts again) */
  summon(): void {
    ensureSpecies('eagle');
    const h = this.host;
    if (this.state !== 'off' && this.state !== 'leave') {
      this.life = 0;
      h.screech();
      return;
    }
    const a = h.anchor();
    const W = h.W();
    const H = h.H();
    this.state = 'enter';
    this.t = 0;
    this.life = 0;
    if (h.view === 'top') {
      this.x = (a?.x ?? W / 2) - W * 0.25;
      this.y = H + h.span();
      this.heading = -Math.PI / 2 + 0.35;
    } else {
      this.x = -h.span();
      this.y = (a?.y ?? H / 2) - H * 0.2;
      this.heading = -0.2;
    }
    this.speed = 900 * h.u();
    this.extraRoll = 0;
    this.roll = this.baseRoll();
    this.setClip('05_Fly_Flap');
    this.trail = [];
    h.screech();
  }

  private baseRoll(): number {
    if (this.host.view === 'top') return Math.PI / 2;
    // side view: flying left it rolls over so its back stays up (a natural half roll)
    return Math.cos(this.heading) < 0 ? Math.PI : 0;
  }

  private setClip(c: string): void {
    if (c === this.clip) return;
    this.prevClip = this.clip;
    this.prevT = this.clipT;
    this.blend = 0;
    this.clip = c;
    this.clipT = 0;
  }

  /** fly toward a point with a limited turn rate (radians/s) */
  private steer(tx: number, ty: number, rate: number, dt: number): number {
    const want = Math.atan2(ty - this.y, tx - this.x);
    const d = wrap(want - this.heading);
    const turn = Math.max(-rate * dt, Math.min(rate * dt, d));
    this.heading = wrap(this.heading + turn);
    this.turnRate = dt > 0 ? turn / dt : 0;
    return Math.hypot(tx - this.x, ty - this.y);
  }

  private pickTarget(): T | null {
    const h = this.host;
    const W = h.W();
    const H = h.H();
    let best: T | null = null;
    let bd = Infinity;
    for (const e of h.targets()) {
      if (!e.on || e.x < 0 || e.x > W || e.y < 0 || e.y > H) continue;
      // nearest, a little in favour of the ones up ahead
      const ahead = h.view === 'top' ? e.y < this.y : e.x > this.x;
      const d = Math.hypot(e.x - this.x, e.y - this.y) * (ahead ? 0.8 : 1);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  update(dt: number): void {
    if (this.state === 'off') return;
    const h = this.host;
    const u = h.u();
    const W = h.W();
    const H = h.H();
    this.t += dt;
    this.life += dt;
    this.clipT += dt;
    this.blend = Math.min(1, this.blend + dt * 5);
    if (this.life >= EAGLE_DURATION && this.state !== 'leave' && this.state !== 'maul') {
      this.state = 'leave';
      this.t = 0;
      this.target = null;
      this.setClip('05_Fly_Flap');
      h.screech();
    }
    const anchor = h.anchor() ?? { x: W / 2, y: h.view === 'top' ? H * 0.75 : H / 2 };
    switch (this.state) {
      case 'enter': {
        // swoops in with a barrel roll to its place beside the pilot
        const ex = anchor.x + (h.view === 'top' ? -110 * u : -40 * u);
        const ey = anchor.y + (h.view === 'top' ? -60 * u : -120 * u);
        const d = this.steer(ex, ey, 4, dt);
        this.extraRoll = Math.min(1, this.t / 1.1) * TAU;
        this.speed += (Math.max(260 * u, Math.min(900 * u, d * 2.4)) - this.speed) * Math.min(1, dt * 3);
        if (this.t > 1.1 && d < 90 * u) {
          this.extraRoll = 0;
          this.state = 'escort';
          this.t = 0;
        }
        break;
      }
      case 'escort': {
        // glides beside the pilot, swapping sides now and then; goes hunting as soon as there is prey
        if (this.t > 2.2 && Math.random() < dt * 0.5) this.escortSide = -this.escortSide;
        const ox = h.view === 'top' ? this.escortSide * 120 * u : -30 * u + Math.sin(this.life * 0.9) * 40 * u;
        const oy = h.view === 'top' ? -50 * u + Math.sin(this.life * 1.3) * 18 * u : this.escortSide * 120 * u;
        const ex = anchor.x + ox;
        const ey = anchor.y + oy;
        const d = this.steer(ex, ey, 3.2, dt);
        this.speed += (Math.min(620 * u, d * 3) - this.speed) * Math.min(1, dt * 3);
        this.setClip(d > 120 * u ? '05_Fly_Flap' : '06_Fly_Glide');
        if (d < 40 * u) {
          // settle facing the way the pilot flies
          const face = h.view === 'top' ? -Math.PI / 2 : 0;
          this.heading = wrap(this.heading + wrap(face - this.heading) * Math.min(1, dt * 3));
        }
        if (this.t > 0.5) {
          const tg = this.pickTarget();
          if (tg) {
            this.target = tg;
            this.state = 'hunt';
            this.t = 0;
            this.setClip('05_Fly_Flap');
          }
        }
        break;
      }
      case 'hunt': {
        const tg = this.target;
        if (!tg || !tg.on || tg.x < -40 * u || tg.x > W + 40 * u || tg.y < -40 * u || tg.y > H + 40 * u) {
          this.target = this.pickTarget();
          if (!this.target) {
            this.state = 'escort';
            this.t = 0;
          }
          break;
        }
        const d = this.steer(tg.x, tg.y, 5.5 + this.t * 2, dt);
        const top = 1150 * u;
        this.speed += (Math.min(top, 520 * u + this.t * 900 * u) - this.speed) * Math.min(1, dt * 4);
        // the last stretch: wings folded, talons forward
        this.setClip(d < 280 * u ? '08_Attack_Dive' : '05_Fly_Flap');
        if (d < tg.r + h.span() * 0.28) {
          this.state = 'maul';
          this.t = 0;
          this.tickT = 0;
          this.setClip('09_Attack_Peck');
        }
        break;
      }
      case 'maul': {
        // clings to the jet and rakes it apart
        const tg = this.target;
        this.speed = 0;
        if (tg && tg.on) {
          const back = h.view === 'top' ? { x: 0, y: tg.r * 0.4 } : { x: -tg.r * 0.4, y: -tg.r * 0.3 };
          this.x += (tg.x + back.x - this.x) * Math.min(1, dt * 14);
          this.y += (tg.y + back.y - this.y) * Math.min(1, dt * 14);
          this.tickT -= dt;
          if (this.tickT <= 0) {
            this.tickT = 0.12;
            h.strike(tg);
            h.slash();
            h.spark(tg.x + (Math.random() - 0.5) * tg.r, tg.y + (Math.random() - 0.5) * tg.r, 8, '#fde68a');
            this.shedFeathers(2);
          }
        }
        if (!tg || !tg.on || this.t > 0.9) {
          this.target = null;
          this.beginStunt();
        }
        break;
      }
      case 'stunt': {
        const k = Math.min(1, this.t / this.stuntDur);
        const ease = k * k * (3 - 2 * k);
        this.speed += (700 * u - this.speed) * Math.min(1, dt * 3);
        if (this.stunt === 'roll') {
          this.extraRoll = ease * TAU;
          this.steer(W * 0.5, H * 0.42, 2.6, dt); // rolls back toward the middle of the fight
        } else if (this.stunt === 'loop') {
          this.heading = wrap(this.stuntH0 - ease * TAU * (h.view === 'side' ? 1 : this.escortSide));
          this.speed = 520 * u;
        } else if (this.stunt === 'immelmann') {
          // half loop up and over, then a half roll to fly level the other way
          this.heading = wrap(this.stuntH0 - Math.min(1, ease * 1.6) * Math.PI);
          this.extraRoll = Math.min(1, Math.max(0, ease * 1.6 - 0.6)) * Math.PI;
        } else {
          this.extraRoll = ease * TAU * 2;
          this.steer(W * 0.5, H * 0.42, 2.2, dt);
        }
        this.setClip(this.stunt === 'roll' || this.stunt === 'corkscrew' ? '06_Fly_Glide' : '05_Fly_Flap');
        if (k >= 1) {
          this.extraRoll = 0;
          if (this.t < this.stuntDur + 0.05) h.spark(this.x, this.y, 6, '#fbbf24');
          const tg = this.pickTarget();
          this.target = tg;
          this.state = tg ? 'hunt' : 'escort';
          this.t = 0;
        }
        break;
      }
      case 'leave': {
        // one last scream, then away
        const lx = h.view === 'top' ? this.x + Math.sin(this.t) * 40 * u : W + 400 * u;
        const ly = h.view === 'top' ? -400 * u : this.y - 300 * u;
        this.steer(lx, ly, 2.5, dt);
        this.speed += (1100 * u - this.speed) * Math.min(1, dt * 1.5);
        if (this.t > 0.4) this.setClip('05_Fly_Flap');
        if (this.x < -200 * u || this.x > W + 200 * u || this.y < -200 * u || this.y > H + 260 * u || this.t > 5) {
          this.reset();
          return;
        }
        break;
      }
    }
    if (this.state !== 'maul') {
      this.x += Math.cos(this.heading) * this.speed * dt;
      this.y += Math.sin(this.heading) * this.speed * dt;
    }
    if (this.state === 'escort' || this.state === 'hunt' || this.state === 'stunt') {
      // never wanders off screen in the middle of its 30 seconds
      const m = h.span() * 0.35;
      this.x += (Math.max(m, Math.min(W - m, this.x)) - this.x) * Math.min(1, dt * 6);
      this.y += (Math.max(m, Math.min(H - m, this.y)) - this.y) * Math.min(1, dt * 6);
    }
    // banks into turns; the side view rolls over smoothly when it reverses
    const bankWant = Math.max(-1, Math.min(1, this.turnRate * 0.22));
    this.bank += (bankWant - this.bank) * Math.min(1, dt * 6);
    const br = this.baseRoll();
    this.roll = wrap(this.roll + wrap(br - this.roll) * Math.min(1, dt * 5));
    // golden trail
    this.trail.unshift({ x: this.x, y: this.y, a: 1 });
    if (this.trail.length > 14) this.trail.length = 14;
    for (const p of this.trail) p.a -= dt * 3.2;
    for (let i = this.feathers.length - 1; i >= 0; i--) {
      const f = this.feathers[i];
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 60 * u * dt;
      f.vx *= 1 - Math.min(1, dt * 1.5);
      f.rot += dt * 4;
      if (f.life <= 0) this.feathers.splice(i, 1);
    }
  }

  private beginStunt(): void {
    const list: Stunt[] = this.host.view === 'side' ? ['roll', 'loop', 'immelmann', 'corkscrew'] : ['roll', 'loop', 'corkscrew', 'roll'];
    this.stunt = list[Math.floor(Math.random() * list.length)];
    this.stuntDur = this.stunt === 'loop' ? 1.0 : this.stunt === 'immelmann' ? 1.1 : this.stunt === 'corkscrew' ? 0.9 : 0.6;
    this.stuntH0 = this.heading;
    this.state = 'stunt';
    this.t = 0;
    this.speed = 600 * this.host.u();
    if (Math.random() < 0.35) this.host.screech();
  }

  private shedFeathers(n: number): void {
    const u = this.host.u();
    for (let i = 0; i < n; i++) {
      this.feathers.push({
        x: this.x + (Math.random() - 0.5) * 30 * u,
        y: this.y + (Math.random() - 0.5) * 20 * u,
        vx: (Math.random() - 0.5) * 160 * u,
        vy: -40 * u - Math.random() * 60 * u,
        rot: Math.random() * TAU,
        life: 0.8 + Math.random() * 0.5,
      });
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.state === 'off') return;
    const h = this.host;
    const u = h.u();
    const span = h.span();
    ctx.save();
    // golden streak behind it
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1];
      const b = this.trail[i];
      const al = Math.max(0, b.a) * (1 - i / this.trail.length) * (this.state === 'hunt' || this.state === 'stunt' ? 0.55 : 0.3);
      if (al <= 0.01) continue;
      ctx.strokeStyle = `rgba(253, 211, 77, ${al.toFixed(3)})`;
      ctx.lineWidth = (14 - i * 0.8) * u;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // a faint golden aura (it reads as a power-up, even small)
    const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, span * 0.55);
    g.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
    g.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(this.x - span * 0.55, this.y - span * 0.55, span * 1.1, span * 1.1);
    ctx.restore();
    const ok = drawEagle3D(ctx, {
      id: 'eagle_ally',
      x: this.x,
      y: this.y,
      span,
      heading: this.heading,
      roll: this.roll + this.extraRoll + this.bank * (h.view === 'top' ? 1 : 0.5),
      clip: this.clip,
      time: this.clipT,
      prevClip: this.prevClip,
      prevTime: this.prevT + this.clipT,
      blend: this.blend,
    });
    if (!ok) {
      // (model still loading: a golden glint where it is)
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.8)';
      ctx.beginPath();
      ctx.arc(this.x, this.y, 8 * u, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    // feathers torn loose in the fight
    for (const f of this.feathers) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life * 1.5);
      ctx.translate(f.x, f.y);
      ctx.rotate(Math.sin(f.rot) * 0.8);
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(0, 0, 7 * u, 2.4 * u, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-6 * u, -0.4 * u, 12 * u, 0.8 * u);
      ctx.restore();
    }
  }
}
