/**
 * Stage 3-2 mid-boss "PIRO ACHAR", the fire-breathing dragon who sleeps on a thundercloud (model and clips: emberDragon3d).
 * The side-scrolling stage owns the jets, bullets and effects and hands this fight a small set of tools (EmberHost).
 *
 * The fight, which between its parts plays all 34 of the model's clips:
 *  - enter: asleep on his cloud -> wakes -> sits -> stands, shakes himself -> takes off
 *  - hover (Fly_Hoover) between attacks, biting out fireballs, flinching when he is hurt
 *  - breath: a stream of fire swept across the sky | claws: slashes thrown one paw after the other
 *  - dive: climbs away over the top, stoops on a marked line across the screen, comes back round far behind
 *  - escort: glides along above the jets, dropping embers
 *  - cloud: lands, idles, swipes, breathes, prowls to the far edge and back, then runs off it at the jets
 *  - half beaten, the first two times: lands on his cloud and naps until he is as good as new (his bar fills up again)
 *  - half beaten, the third time: drops onto his cloud and plays dead... then gets up angrier
 *  - beaten: falls out of the sky, over on his back, into the jungle
 */
import type { SoundEngine } from './audio';
import { emberPortrait, emberClipLength, emberFeetPx, emberPlaneDepth, newEmberMix, renderEmber, type EmberClip, type EmberFrame } from './emberDragon3d';

const TAU = Math.PI * 2;
const R = Math.random;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** bullet colours of the stage's palette */
const FIRE = 5;
const GOLD = 2;

export type EmberCue = 'asleep' | 'wake' | 'perch' | 'nap' | 'napAgain' | 'fakeDead' | 'rage' | 'down';
export interface EmberTarget { x: number; y: number }
export interface EmberHost {
  W(): number;
  H(): number;
  u(): number;
  /** y in the flyable sky from a 0..1 fraction */
  bandY(f: number): number;
  nearest(x: number, y: number): EmberTarget | null;
  /** every jet that is flying and can be hit */
  jets(): EmberTarget[];
  hit(jet: EmberTarget): void;
  /** the jet's outline as circles */
  outline?(jet: EmberTarget): Array<{ x: number; y: number; r: number }>;
  bullet(x: number, y: number, ang: number, spd: number, c: number, r?: number): void;
  fan(x: number, y: number, n: number, spread: number, spd: number, c: number, ang?: number, r?: number): void;
  ring(x: number, y: number, n: number, spd: number, c: number, off?: number, r?: number): void;
  clearBullets(): void;
  boom(x: number, y: number, size: number, kind: 0 | 2 | 3, dur: number): void;
  sparks(x: number, y: number, n: number, col: string, spd?: number): void;
  shake(v: number): void;
  flash(v: number): void;
  fog(): number;
  say(cue: EmberCue): void;
  sound(): SoundEngine;
}

export type EmberMode =
  | 'off' | 'enter' | 'hover' | 'breath' | 'claws' | 'climb' | 'mark' | 'stoop' | 'round' | 'escort' | 'land' | 'perch' | 'charge'
  | 'nap' | 'faint' | 'die';

/** how he makes himself at home on his cloud: another pair every visit */
const IDLES: Array<[EmberClip, EmberClip]> = [['Idle1', 'Idle5'], ['Idle6', 'Idle2'], ['Idle4', 'Idle3']];
const ORDER: EmberMode[] = ['breath', 'claws', 'climb', 'land', 'escort', 'breath', 'climb', 'claws', 'land'];

/** how often he may sleep himself back to full health, and how long it takes him */
export const NAPS = 2;
const NAP_TIME = 5;
/** until he has had his naps and his rage he can not be shot below this: he always gets to his cloud first */
const NAP_FLOOR = 0.2;

interface Over { clip: EmberClip; time: number; rate: number; arms: boolean; from: number; to: number }

export class EmberFight {
  mode: EmberMode = 'off';
  t = 0;
  x = 0;
  y = 0;
  hp = 1;
  max = 1;
  /** 0 = in the jets' plane; more = farther behind it */
  depthK = 0;
  raged = false;
  /** naps taken so far */
  naps = 0;
  /** on his way down to his cloud for a nap */
  private sleepy = false;
  private napHp = 0;
  frame: EmberFrame | null = null;
  readonly mix = newEmberMix('Sleep1');
  /** every clip that has been played so far (tests) */
  readonly played = new Set<EmberClip>(['Sleep1']);
  private over: Over | null = null;
  private step = 0;
  private cycle = 0;
  private visits = 0;
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private hurt = 0;
  private pain = 0;
  private flinch = false;
  private glow = 0;
  private fireT = 0;
  private life = 0;
  private flameLen = 0;
  private flameAng = Math.PI;
  private aim0 = 0;
  private aim1 = 0;
  private from = { x: 0, y: 0 };
  private to = { x: 0, y: 0 };
  private cloud = { x: 0, y: 0, on: false, a: 0, vx: 0 };
  private boomT = 0;
  private puff: HTMLCanvasElement | null = null;
  private cloudPic: HTMLCanvasElement | null = null;

  constructor(private readonly h: EmberHost) {}

  get on(): boolean {
    return this.mode !== 'off';
  }

  /** near enough to be shot */
  get exposed(): boolean {
    if (!this.on || this.depthK > 0.2 || !this.frame) return false;
    return this.mode !== 'die' && this.mode !== 'faint' && !(this.mode === 'enter' && this.step < 3) && this.mode !== 'nap';
  }

  /** fast asleep, his health coming back */
  get healing(): boolean {
    return this.mode === 'nap' && this.hp < this.max;
  }

  start(hp: number): void {
    const W = this.h.W();
    Object.assign(this, { hp, max: hp, x: W * 1.3, y: 0, depthK: 0, raged: false, naps: 0, sleepy: false, step: 0, cycle: 0, visits: 0, yaw: 0, pitch: 0, roll: 0, over: null, glow: 0, life: 0, hurt: 0, pain: 0 });
    this.cloud = { x: W * 1.32, y: this.h.bandY(0.74), on: true, a: 1, vx: 0 };
    this.go('enter');
    this.play('Sleep1', { fade: 0.05 });
    this.place();
  }

  private go(mode: EmberMode): void {
    this.mode = mode;
    this.t = 0;
    this.step = 0;
  }

  /** once, when this mode's clock passes `at` */
  private cue(n: number, at: number): boolean {
    if (this.step !== n || this.t < at) return false;
    this.step++;
    return true;
  }

  private play(clip: EmberClip, o: Parameters<typeof this.mix.play>[1] = {}): void {
    this.played.add(clip);
    this.mix.play(clip, o);
  }

  /** a clip on his head (and arms) over whatever his wings are doing */
  private act(clip: EmberClip, o: { rate?: number; arms?: boolean; from?: number; to?: number } = {}): void {
    this.played.add(clip);
    this.over = { clip, time: o.from ?? 0, rate: o.rate ?? 1, arms: !!o.arms, from: o.from ?? 0, to: o.to ?? emberClipLength(clip) };
  }

  private depth(): number {
    return emberPlaneDepth(this.h.W(), this.h.H()) * (1 + this.depthK * 2.4);
  }

  /** on his cloud: feet on top of it */
  private place(dx = 0): void {
    this.x = this.cloud.x + dx;
    this.y = this.cloud.y - emberFeetPx(this.depth(), this.h.H());
  }

  private mouth(): EmberTarget {
    const f = this.frame;
    return f ? { x: f.mouthX, y: f.mouthY } : { x: this.x - 150 * this.h.u(), y: this.y };
  }

  private ease(cur: number, to: number, k: number, dt: number): number {
    return cur + (to - cur) * Math.min(1, dt * k);
  }

  private roar(v = 9): void {
    const m = this.mouth();
    this.h.sound().playBossRoar();
    this.h.boom(m.x, m.y, 230 * this.h.u(), 2, 0.6);
    this.h.shake(v);
  }

  /** is this point on him? (body ellipse + head) */
  hits(x: number, y: number, pad: number): boolean {
    const f = this.frame;
    if (!f) return false;
    const bx = this.x * 0.5 + f.chestX * 0.5;
    const by = this.y * 0.35 + f.chestY * 0.65;
    if (((x - bx) / (f.spanPx * 0.27 + pad)) ** 2 + ((y - by) / (f.spanPx * 0.13 + pad)) ** 2 < 1) return true;
    const hr = f.spanPx * 0.08 + pad;
    return (x - f.mouthX) ** 2 + (y - f.mouthY) ** 2 < hr * hr;
  }

  /** true when that finished him */
  damage(dmg: number): boolean {
    if (!this.exposed) return false;
    this.hp -= dmg;
    if (!this.raged) this.hp = Math.max(this.hp, this.max * NAP_FLOOR);
    this.hurt = 0.12;
    this.pain += dmg;
    // now and then a volley really stings: he flinches (first one way, then the other)
    if (this.pain > this.max * 0.08 && !this.over && (this.mode === 'hover' || this.mode === 'escort' || this.mode === 'perch')) {
      this.pain = 0;
      this.flinch = !this.flinch;
      this.act(this.flinch ? 'HitReact1' : 'HitReact2', { rate: 1.6 });
    }
    if (this.hp > 0) return false;
    this.hp = 0;
    this.over = null;
    this.flameLen = 0;
    this.go('die');
    this.from = { x: this.x, y: this.y };
    this.play('Fly_FallDeath', { once: true, fade: 0.15 });
    this.h.clearBullets();
    this.h.sound().playBossRoar();
    this.h.sound().playBigExplosion(1);
    this.h.shake(16);
    this.h.flash(0.35);
    this.h.say('down');
    return true;
  }

  private touch(): void {
    for (const p of this.h.jets()) if (this.dots(p).some((d) => this.hits(d.x, d.y, d.r))) this.h.hit(p);
  }

  private dots(p: EmberTarget): Array<{ x: number; y: number; r: number }> {
    return this.h.outline?.(p) ?? [{ x: p.x, y: p.y, r: 4 * this.h.u() }];
  }

  /** the stream of fire from his mouth: `k` 0..1 = how far it reaches */
  private burn(k: number, dt: number): void {
    const W = this.h.W();
    this.flameLen = W * 0.95 * k;
    this.glow = 1;
    const m = this.mouth();
    const cx = Math.cos(this.flameAng);
    const cy = Math.sin(this.flameAng);
    for (const p of this.h.jets()) {
      const burnt = this.dots(p).some((d) => {
        const along = (d.x - m.x) * cx + (d.y - m.y) * cy;
        return along >= 0 && along <= this.flameLen * 0.92 && Math.abs((d.y - m.y) * cx - (d.x - m.x) * cy) < this.flameHalf(along) * 0.72 + d.r;
      });
      if (burnt) this.h.hit(p);
    }
    if (R() < dt * 25) {
      const a = R() * this.flameLen;
      this.h.sparks(m.x + cx * a, m.y + cy * a, 1, '#fdba74', 160);
    }
  }

  private flameHalf(along: number): number {
    return (9 + 40 * Math.min(1, along / (this.h.W() * 0.6))) * this.h.u();
  }

  private fly(tx: number, ty: number, k: number, dt: number): void {
    const oy = this.y;
    this.x = this.ease(this.x, tx, k, dt);
    this.y = this.ease(this.y, ty, k, dt);
    this.pitch = this.ease(this.pitch, clamp((oy - this.y) / Math.max(dt, 1e-3) * 0.0008, -0.3, 0.3), 3, dt);
  }

  update(dt: number): void {
    if (!this.on) return;
    const { h } = this;
    const W = h.W();
    const H = h.H();
    const u = h.u();
    const rage = this.raged ? 1 : 0;
    this.t += dt;
    this.life += dt;
    this.mix.update(dt);
    this.hurt = Math.max(0, this.hurt - dt);
    this.pain = Math.max(0, this.pain - this.max * 0.003 * dt);
    this.glow = this.ease(this.glow, 0, 4, dt);
    this.flameLen = 0;
    if (this.over) {
      this.over.time += dt * this.over.rate;
      if (this.over.time >= this.over.to) this.over = null;
    }
    const c = this.cloud;
    const onCloud = this.mode === 'enter' || this.mode === 'land' || this.mode === 'perch' || this.mode === 'nap' || this.mode === 'faint';
    if (c.on) {
      // (unattended, it drifts away behind the squadron with the rest of the sky)
      if (!onCloud) c.x -= 170 * u * dt;
      c.a = this.ease(c.a, 1, 2, dt);
      if (c.x < -420 * u) c.on = false;
    }
    const target = h.nearest(this.x, this.y) ?? { x: W * 0.2, y: H * 0.5 };
    const homeX = W * 0.74;
    const len = (n: EmberClip) => emberClipLength(n);

    // half beaten: time for a nap. From the air his cloud comes to fetch him, and he lands on it as always
    const calm = this.mode === 'hover' || this.mode === 'escort' || this.mode === 'perch';
    if (calm && this.naps < NAPS && this.hp < this.max * 0.5) {
      this.naps++;
      this.over = null;
      h.clearBullets();
      if (this.mode === 'perch') this.go('nap');
      else {
        this.sleepy = true;
        Object.assign(c, { on: true, x: Math.max(W * 1.25, W + 330 * u), y: h.bandY(0.8), a: 1 });
        this.go('land');
      }
    }
    // half beaten once more: he drops out of the air and plays dead
    if (!this.raged && this.naps >= NAPS && !this.sleepy && this.hp < this.max * 0.5 && (this.mode === 'hover' || this.mode === 'escort' || this.mode === 'perch')) {
      this.raged = true;
      this.over = null;
      h.clearBullets();
      this.from = { x: this.x, y: this.y };
      c.on = true;
      if (this.mode !== 'perch') Object.assign(c, { x: this.x, y: Math.max(h.bandY(0.78), this.y + 60 * u), a: 0 });
      this.go('faint');
      this.play('Death', { once: true, fade: 0.25, rate: 0.9 });
      h.sound().playBossRoar();
      h.say('fakeDead');
    }

    switch (this.mode) {
      case 'enter': {
        // his cloud drifts in with him fast asleep on it; the jets wake him
        c.x = this.ease(c.x, W * 0.7, 1.5, dt);
        if (this.cue(0, 0.2)) h.say('asleep');
        if (this.cue(1, 1.9)) {
          this.play('Sit1', { fade: 0.7 });
          this.act('Turn_L', { rate: 1.1 });
        }
        if (this.cue(2, 3.1)) {
          this.play('Sit-Idle', { once: true, rate: 1.7, fade: 0.25 });
          h.say('wake');
        }
        if (this.cue(3, 4.1)) this.play('Idle4', { fade: 0.3 });
        if (this.cue(4, 4.6)) {
          this.play('Attack1', { once: true, fade: 0.3 });
          this.glow = 1;
        }
        if (this.cue(5, 5.35)) this.roar(14);
        if (this.cue(6, 6)) {
          this.play('FlyTakeOff', { once: true, rate: 1.5, fade: 0.3 });
          h.sound().playDragonWings(4, 0.4);
        }
        this.place();
        if (this.t > 6 + len('FlyTakeOff') / 1.5 - 0.35) this.go('hover');
        break;
      }
      case 'hover': {
        this.play('Fly_Hoover', { rate: 1 + 0.2 * rage, fade: 0.45 });
        this.depthK = this.ease(this.depthK, 0, 3, dt);
        this.yaw = this.ease(this.yaw, 0, 3, dt);
        this.roll = this.ease(this.roll, 0, 3, dt);
        const ty = clamp(target.y * 0.55 + h.bandY(0.42) * 0.45, h.bandY(0.18), h.bandY(0.72));
        this.fly(homeX + Math.sin(this.life * 0.7) * W * 0.035, ty + Math.sin(this.life * 1.5) * 22 * u, 1.9, dt);
        // he snaps out fireballs, by turns with either bite
        const bite: EmberClip = this.cycle % 2 ? 'Attack2' : 'Attack1';
        if (this.cue(0, 0.7)) this.act(bite, { rate: 1.5 });
        if (this.cue(1, 1.15)) {
          const m = this.mouth();
          this.glow = 0.8;
          h.fan(m.x, m.y, 3 + 2 * rage, 0.45, 215, FIRE, undefined, 9);
          h.sound().playShmupBoom(false);
        }
        if (this.t > 2.3 - 0.5 * rage) {
          const next = ORDER[this.cycle++ % ORDER.length];
          this.over = null;
          this.go(next);
          if (next === 'land') Object.assign(c, { on: true, x: Math.max(W * 1.25, W + 330 * u), y: h.bandY(0.8), a: 1 });
        }
        break;
      }
      case 'breath': {
        // draws breath with his jaws glowing, then sweeps a stream of fire through where the jet is
        this.play('Fly_Hoover', { rate: 1.1, fade: 0.3 });
        this.fly(W * 0.78, this.y, 1.5, dt);
        const d = len('Fire_Breathe');
        const hold = 0.85;
        const dur = 1.9;
        if (this.cue(0, 0)) {
          this.act('Fire_Breathe', { rate: (d * 0.3) / hold });
          h.sound().playBreathSweep(false, 0.7);
        }
        if (this.t < hold) {
          this.glow = this.t / hold;
          const m = this.mouth();
          const a = Math.atan2(target.y - m.y, target.x - m.x);
          const dir = this.cycle % 2 ? 1 : -1;
          this.aim0 = a - dir * 0.42;
          this.aim1 = a + dir * 0.42;
          this.flameAng = this.aim0;
        } else if (this.t < hold + dur) {
          const k = this.t - hold;
          if (this.over) this.over.rate = (d * 0.45) / dur;
          if (this.cue(1, hold)) {
            h.sound().playBreathSweep(false, dur);
            h.shake(8);
          }
          this.flameAng = this.aim0 + (this.aim1 - this.aim0) * smooth(0.25, dur - 0.1, k);
          this.burn(smooth(0, 0.35, k) * (1 - smooth(dur - 0.25, dur, k)), dt);
          if (rage && this.fireT <= 0) {
            this.fireT = 0.5;
            const m = this.mouth();
            h.fan(m.x, m.y, 3, 1.7, 170, GOLD, this.flameAng, 7);
          }
          this.fireT -= dt;
        } else {
          if (this.over) this.over.rate = 1.6;
          if (this.t > hold + dur + 0.4) this.go('hover');
        }
        break;
      }
      case 'claws': {
        // closes in and throws slashes of fire, one paw after the other
        this.play('Fly_Hoover', { rate: 1.3, fade: 0.3 });
        this.fly(W * 0.6, clamp(target.y, h.bandY(0.15), h.bandY(0.75)), 1.8, dt);
        const beat = 0.95 - 0.15 * rage;
        const i = Math.floor(this.step / 2);
        const n = 4;
        if (i >= n) {
          if (this.t > beat * n + 0.5) this.go('hover');
        } else if (this.step % 2 === 0) {
          if (this.cue(this.step, 0.4 + beat * i)) this.act(i % 2 ? 'Attack_R' : 'Attack_L', { arms: true, rate: 1.8 });
        } else if (this.cue(this.step, 0.4 + beat * i + 0.42)) this.slash(i % 2 ? 1 : -1);
        break;
      }
      case 'climb': {
        // beats away over the top of the screen
        this.play('FlyUp', { rate: 1.4, fade: 0.3 });
        if (this.cue(0, 0)) h.sound().playDragonWings(4, 0.3);
        const v = 260 + 900 * Math.min(1, this.t) ** 2;
        this.y -= v * u * dt;
        this.x += 120 * u * dt;
        this.pitch = this.ease(this.pitch, 0.35, 3, dt);
        if (this.y < -300 * u) this.mark(target);
        break;
      }
      case 'mark': {
        // the line he is about to come down is lit up; it follows the jet, then locks
        if (this.t < 0.5) this.aimStoop(target);
        this.x = this.from.x;
        this.y = this.from.y;
        if (this.t > 1) {
          this.go('stoop');
          this.play(this.cycle % 4 === 3 ? 'FlyDown' : 'FlyGlideDown', { fade: 0.1 });
          h.sound().playDragonFlyby();
          h.sound().playBossRoar();
        }
        break;
      }
      case 'stoop': {
        const k = this.t / (0.95 - 0.12 * rage);
        this.x = this.from.x + (this.to.x - this.from.x) * k;
        this.y = this.from.y + (this.to.y - this.from.y) * k;
        this.pitch = this.ease(this.pitch, 0.1, 6, dt);
        this.glow = 0.7;
        this.touch();
        this.fireT -= dt;
        if (this.fireT <= 0 && this.frame && this.x > 0 && this.x < W) {
          this.fireT = 0.1;
          h.bullet(this.frame.tailX, this.frame.tailY, R() * TAU, 60 + R() * 50, FIRE, 7);
          h.sparks(this.frame.chestX, this.frame.chestY, 3, '#fb923c', 180);
        }
        if (k >= 1) {
          this.go('round');
          this.depthK = 1;
          this.x = -W * 0.15;
          this.y = h.bandY(0.3);
          this.pitch = 0.05;
        }
        break;
      }
      case 'round': {
        // back the other way, small and hazy behind everything, then a wide turn in to his place
        const k = this.t / 3;
        if (k < 0.62) {
          this.play('Fly', { rate: 1.2, fade: 0.2 });
          this.yaw = Math.PI - 0.84;
          this.x += W * 0.5 * dt;
          this.y = this.ease(this.y, h.bandY(0.25), 1, dt);
        } else {
          this.play('FlyGlide', { fade: 0.35 });
          this.yaw = this.ease(this.yaw, 0, 2.6, dt);
          this.roll = Math.sin(clamp((k - 0.62) / 0.38, 0, 1) * Math.PI) * 0.5;
          this.x = this.ease(this.x, homeX, 1.6, dt);
          this.depthK = this.ease(this.depthK, 0, 2.2, dt);
        }
        if (k >= 1.15) this.go('hover');
        break;
      }
      case 'escort': {
        // on still wings above the jets, keeping pace with them and shedding embers
        const dur = 4.6;
        const k = this.t;
        const ex = clamp(target.x + W * 0.1, W * 0.28, W * 0.5);
        this.play(k < 0.9 || k > dur - 1 ? 'Fly' : 'FlyGlide', { rate: 1.2, fade: 0.4 });
        this.fly(k > dur - 1 ? homeX : ex + Math.sin(k * 1.6) * W * 0.05, h.bandY(0.06), k > dur - 1 ? 1.8 : 1.5, dt);
        this.roll = this.ease(this.roll, k > 0.9 && k < dur - 1 ? Math.sin(k * 1.7) * 0.22 : 0, 3, dt);
        if (this.cue(0, 0.9)) this.act('Turn_R', { rate: 0.9 }); // looks down at them
        this.fireT -= dt;
        if (this.fireT <= 0 && k > 0.8 && k < dur - 1 && this.frame) {
          this.fireT = 0.2 - 0.05 * rage;
          const f = this.frame;
          const a = R();
          h.bullet(f.mouthX + (f.tailX - f.mouthX) * a, this.y + 30 * u, Math.PI / 2 + (R() - 0.5) * 0.5, 130 + R() * 70, R() < 0.3 ? GOLD : FIRE, 7);
        }
        if (k > dur) this.go('hover');
        break;
      }
      case 'land': {
        // his cloud comes back for him
        c.x = this.ease(c.x, W * 0.72, 1.7, dt);
        const feet = c.y - emberFeetPx(this.depth(), H);
        if (this.t < 1.2) {
          this.play('FlyGlideDown', { fade: 0.5 });
          this.fly(W * 0.8, feet - 190 * u, 1.8, dt);
        } else {
          if (this.cue(0, 1.2)) {
            this.play('FlyLand', { once: true, from: 0.55, rate: 1.5, fade: 0.45 });
            this.from = { x: this.x - c.x, y: this.y - feet };
          }
          const k = smooth(0, 0.8, this.t - 1.2);
          this.x = c.x + this.from.x * (1 - k);
          this.y = feet + this.from.y * (1 - k);
          this.pitch = this.ease(this.pitch, 0, 5, dt);
          if (this.cue(1, 1.95)) {
            h.shake(9);
            h.sound().playSlam();
            h.sparks(c.x, c.y, 16, '#cbd5e1', 260);
          }
          if (this.t > 1.2 + (len('FlyLand') - 0.55) / 1.5 - 0.3) {
            if (this.sleepy) this.go('nap');
            else {
              this.go('perch');
              if (this.visits === 0) h.say('perch');
            }
          }
        }
        break;
      }
      case 'perch':
        this.perch(dt);
        break;
      case 'nap':
        this.nap(dt);
        break;
      case 'charge': {
        // a run-up, off the edge of the cloud and straight at them
        const v = 180 + 620 * Math.min(1, this.t / 0.7);
        this.x -= v * (W / 1280) * dt;
        if (this.t < 0.55) {
          this.play('Run', { rate: 1.3, fade: 0.2 });
          this.y = c.y - emberFeetPx(this.depth(), H);
        } else {
          if (this.cue(0, 0.55)) {
            this.to.y = clamp(target.y, h.bandY(0.1), h.bandY(0.85));
            h.sound().playDragonFlyby();
            this.act('Attack1', { rate: 1 });
          }
          this.play('FlyGlide', { fade: 0.25 });
          this.y = this.ease(this.y, this.to.y, 2, dt);
        }
        this.touch();
        if (this.x < -320 * u) {
          this.go('round');
          this.depthK = 1;
          this.x = -W * 0.15;
        }
        break;
      }
      case 'faint': {
        // flat on his back on the cloud, one eye open
        const k = smooth(0, 0.7, this.t);
        const feet = c.y - emberFeetPx(this.depth(), H);
        c.x = this.ease(c.x, W * 0.7, 1.2, dt);
        this.x = this.from.x + (c.x - this.from.x) * k;
        this.y = this.from.y + (feet - this.from.y) * k;
        this.pitch = this.ease(this.pitch, 0, 6, dt);
        this.roll = this.ease(this.roll, 0, 6, dt);
        this.yaw = this.ease(this.yaw, 0, 6, dt);
        if (this.cue(0, 0.75)) {
          h.shake(8);
          h.sound().playSlam();
        }
        const d = len('Death') / 0.9;
        if (this.cue(1, d - 0.1)) this.play('Dead', { fade: 0.2 });
        if (this.cue(2, d + 1.9)) this.play('Death', { once: true, from: len('Death') * 0.62, rate: -1, fade: 0.25 }); // up again
        if (this.cue(3, d + 2.9)) this.play('Idle3', { fade: 0.3 }); // shakes his head clear
        if (this.cue(4, d + 3.7)) {
          this.play('Attack2', { once: true, fade: 0.35 });
          h.say('rage');
        }
        if (this.cue(5, d + 4.1)) {
          this.glow = 1;
          this.roar(16);
          h.ring(this.mouth().x, this.mouth().y, 20, 150, FIRE, R() * TAU, 8);
        }
        if (this.cue(6, d + 5.1)) {
          this.play('FlyTakeOff', { once: true, rate: 1.7, fade: 0.3 });
          h.sound().playDragonWings(4, 0.35);
        }
        if (this.t > d + 5.1 + len('FlyTakeOff') / 1.7 - 0.35) {
          this.cycle = 0;
          this.go('hover');
        }
        break;
      }
      case 'die':
        this.fall(dt);
        break;
      default:
        break;
    }
  }

  private aimStoop(target: EmberTarget): void {
    const W = this.h.W();
    const H = this.h.H();
    // from past the top right corner, through the jet, out past the bottom left
    const s = { x: Math.max(W * 0.8, target.x + W * 0.45), y: -H * 0.42 };
    const dx = target.x - s.x;
    const dy = target.y - s.y;
    const k = (H * 1.45 - s.y) / Math.max(1, dy);
    this.from = s;
    this.to = { x: s.x + dx * k, y: s.y + dy * k };
  }

  private mark(target: EmberTarget): void {
    this.aimStoop(target);
    this.go('mark');
  }

  private slash(side: number): void {
    const f = this.frame;
    const { h } = this;
    const x = f ? f.handX - 20 * h.u() : this.x;
    const y = f ? f.handY : this.y;
    const a = Math.atan2((h.nearest(x, y)?.y ?? y) - y, (h.nearest(x, y)?.x ?? 0) - x);
    // three claws: a curved row of embers with the outside ones trailing
    for (let k = -3; k <= 3; k++) h.bullet(x, y, a + k * 0.085 + side * 0.03, 270 - Math.abs(k) * 14, k % 2 ? GOLD : FIRE, 7);
    h.sparks(x, y, 10, '#fdba74', 260);
    h.sound().playTalonSlash();
  }

  /** at home on his cloud: idle, swipe, breathe, prowl, charge */
  private perch(dt: number): void {
    const { h } = this;
    const W = h.W();
    const c = this.cloud;
    const v = this.visits;
    const len = emberClipLength;
    const target = h.nearest(this.x, this.y) ?? { x: W * 0.2, y: c.y };
    let dx = this.x - c.x;
    c.x = this.ease(c.x, W * 0.72, 1.7, dt);
    c.y += Math.sin(this.life * 1.3) * 6 * h.u() * dt;
    const t = this.t;
    // 1. he makes himself comfortable, and sits right down
    const T1 = 2.1;
    if (this.cue(0, 0)) this.play(IDLES[v % IDLES.length][0], { fade: 0.35 });
    if (this.cue(1, 0.75)) this.play(IDLES[v % IDLES.length][1], { fade: 0.35 });
    if (this.cue(2, 1.4)) this.play('Idle-Sit', { once: true, rate: 2.4, fade: 0.2 });
    // 2. a swipe with each paw
    for (let i = 0; i < 2; i++) {
      const at = T1 + 0.3 + i * 1;
      if (this.cue(3 + i * 2, at)) this.play(i ? 'Attack_R' : 'Attack_L', { once: true, rate: 1.7, fade: 0.2 });
      if (this.cue(4 + i * 2, at + 0.45)) this.slash(i ? 1 : -1);
    }
    // 3. the whole dragon behind one long breath, low to high or high to low
    const T3 = T1 + 2.4;
    const d = len('Fire_Breathe');
    if (this.cue(7, T3)) {
      this.play('Fire_Breathe', { once: true, rate: 0.85, fade: 0.25 });
      h.sound().playBreathSweep(false, 0.6);
      const m = this.mouth();
      const a = Math.atan2(target.y - m.y, target.x - m.x);
      this.aim0 = a + (v % 2 ? 0.5 : -0.5);
      this.aim1 = a - (v % 2 ? 0.3 : -0.3);
    }
    if (this.cue(8, T3 + 0.8)) h.sound().playBreathSweep(false, 1.5);
    const b = t - T3 - 0.8;
    if (t > T3 && b < 0) this.glow = 1 + b / 0.8;
    if (b > 0 && b < 1.5) {
      this.flameAng = this.aim0 + (this.aim1 - this.aim0) * smooth(0.2, 1.4, b);
      this.burn(smooth(0, 0.3, b) * (1 - smooth(1.3, 1.5, b)), dt);
    }
    // 4. he turns, prowls to the far edge, turns again...
    const T4 = T3 + d / 0.85 - 0.1;
    const away = W * 0.09;
    if (this.cue(9, T4)) this.play('Turn_L', { fade: 0.25, rate: 1.5 });
    if (t > T4 && t < T4 + 0.9) this.yaw = smooth(0, 0.9, t - T4) * (Math.PI - 0.84);
    if (this.cue(10, T4 + 0.85)) this.play('Walk', { rate: 1.5, fade: 0.25 });
    if (t > T4 + 0.85 && t < T4 + 2) dx = this.ease(dx, away * 1.15, 1.8, dt);
    if (this.cue(11, T4 + 2)) this.play('Turn_R', { fade: 0.25, rate: 1.5 });
    if (t > T4 + 2) this.yaw = (1 - smooth(0, 0.8, t - T4 - 2)) * (Math.PI - 0.84);
    this.place(dx);
    // 5. ...and runs
    if (t > T4 + 2.85) {
      this.yaw = 0;
      this.visits++;
      this.over = null;
      this.glow = 1;
      this.roar(8);
      this.go('charge');
    }
  }

  /** sits down, curls up, sleeps himself back to full health, and wakes just as he did when the jets first met him */
  private nap(dt: number): void {
    const { h } = this;
    const c = this.cloud;
    const u = h.u();
    const t = this.t;
    const dx = this.ease(this.x - c.x, 0, 2.5, dt);
    c.x = this.ease(c.x, h.W() * 0.7, 1.7, dt);
    c.y += Math.sin(this.life * 1.3) * 6 * u * dt;
    this.yaw = this.ease(this.yaw, 0, 3, dt);
    this.roll = this.ease(this.roll, 0, 5, dt);
    this.pitch = this.ease(this.pitch, 0, 5, dt);
    if (this.cue(0, 0.1)) {
      this.sleepy = false;
      this.play('Idle-Sit', { once: true, rate: 1.7, fade: 0.4 });
    }
    const sit = 0.1 + emberClipLength('Idle-Sit') / 1.7;
    if (this.cue(1, sit - 0.2)) this.play('Sit1', { fade: 0.3 });
    const down = sit + 0.7;
    if (this.cue(2, down)) {
      this.play('Sleep1', { fade: 0.9 });
      h.say(this.naps < NAPS ? 'nap' : 'napAgain');
      this.napHp = this.hp;
    }
    const k = (t - down - 0.6) / NAP_TIME;
    if (this.step >= 3 && k > 0 && this.hp < this.max) {
      this.hp = k >= 1 ? this.max : this.napHp + (this.max - this.napHp) * k;
      if (R() < dt * 9) h.sparks(this.x + (R() - 0.5) * 300 * u, this.y + (R() - 0.3) * 90 * u, 1, '#86efac', 60);
    }
    // up again
    const wake = down + 0.6 + NAP_TIME + 0.3;
    if (this.cue(3, wake)) {
      this.play('Sit1', { fade: 0.7 });
      this.act('Turn_L', { rate: 1.1 });
    }
    if (this.cue(4, wake + 1.2)) this.play('Sit-Idle', { once: true, rate: 1.7, fade: 0.25 });
    if (this.cue(5, wake + 2.2)) this.play('Idle4', { fade: 0.3 });
    if (this.cue(6, wake + 2.7)) {
      this.play('Attack1', { once: true, fade: 0.3 });
      this.glow = 1;
    }
    if (this.cue(7, wake + 3.45)) this.roar(14);
    if (this.cue(8, wake + 4.1)) {
      this.play('FlyTakeOff', { once: true, rate: 1.5, fade: 0.3 });
      h.sound().playDragonWings(4, 0.4);
    }
    this.place(dx);
    if (t > wake + 4.1 + emberClipLength('FlyTakeOff') / 1.5 - 0.35) this.go('hover');
  }

  /** shot down: blown over backwards, over and over, and gone into the jungle far below */
  private fall(dt: number): void {
    const { h } = this;
    const u = h.u();
    const H = h.H();
    const t = this.t;
    this.hurt = t < 1.2 && Math.floor(t * 14) % 2 === 0 ? 0.12 : 0;
    this.pitch = this.ease(this.pitch, 0, 3, dt);
    this.yaw = this.ease(this.yaw, 0.3, 1, dt);
    const END = 2.9;
    if (t < END && t > emberClipLength('Fly_FallDeath') - 0.1) this.play('Fly_Falling', { rate: 1.2, fade: 0.2 });
    if (t > 1.1 && t < END) {
      const k = (t - 1.1) / (END - 1.1);
      this.depthK = 1.7 * k;
      this.y = this.from.y + (H * 0.88 - this.from.y) * k * k;
      this.x -= 40 * u * dt;
    }
    this.boomT -= dt;
    if (this.boomT <= 0 && t < END) {
      this.boomT = 0.13;
      const f = this.frame;
      const r = (f?.spanPx ?? 300) * 0.25;
      const bx = this.x + (R() - 0.5) * r * 2;
      const by = this.y + (R() - 0.5) * r;
      h.boom(bx, by, (60 + 90 * R()) * u * (1 / (1 + this.depthK)), R() < 0.5 ? 3 : 0, 0.5);
      h.sparks(bx, by, 4, '#fdba74', 220);
      if (R() < 0.5) h.sound().playShmupBoom(true);
    }
    // the last of him: flat on his back in the treetops
    if (this.cue(0, END)) {
      this.play('Fly_FallDead', { fade: 0.08 });
      h.boom(this.x, H * 0.92, 260 * u, 0, 0.8);
      h.boom(this.x, H * 0.92, 420 * u, 2, 0.8);
      h.sparks(this.x, H * 0.92, 24, '#fdba74', 320);
      h.shake(14);
      h.sound().playBigExplosion(0.9);
    }
    if (t > END + 0.35) this.y += 90 * u * dt; // (the trees close over him)
    if (t > END + 1.3) {
      this.go('off');
      this.cloud.on = false;
      this.frame = null;
    }
  }

  // ------------------------------------------------------------ pictures
  /** Renders him for this frame. `behind` = far back, to be drawn before the foreground clouds. */
  render(): boolean {
    if (!this.on) return false;
    const o = this.over;
    this.frame = renderEmber(this.h.W(), this.h.H(), {
      sx: this.x, sy: this.y, depth: this.depth(), yaw: this.yaw, pitch: this.pitch, roll: this.roll, mix: this.mix,
      over: o ? { clip: o.clip, time: o.time, weight: smooth(0, 0.18, o.time - o.from) * (1 - smooth(o.to - 0.25, o.to, o.time)), arms: o.arms } : undefined,
      glow: clamp(this.glow, 0, 1), hurt: this.hurt > 0 && Math.floor(this.life * 16) % 2 === 0 ? 1 : 0, fogColor: this.h.fog(),
    });
    return !!this.frame;
  }

  get behind(): boolean {
    return this.depthK > 0.35;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const f = this.frame;
    const W = this.h.W();
    const H = this.h.H();
    if (this.mode === 'mark') this.drawMark(ctx);
    if (this.cloud.on) this.drawCloud(ctx, 0);
    if (f && this.on) ctx.drawImage(f.canvas, 0, 0, f.srcW, f.srcH, 0, 0, W, H);
    if (this.cloud.on) this.drawCloud(ctx, 1);
    if (f && this.on && this.glow > 0.05 && !this.behind) this.drawFire(ctx, f);
    if (f && this.mode === 'nap' && this.step >= 3 && this.step < 4) this.drawSnore(ctx, f);
  }

  /** Z z z, floating up from his nose */
  private drawSnore(ctx: CanvasRenderingContext2D, f: EmberFrame): void {
    const u = this.h.u();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const k = (this.life * 0.4 + i / 3) % 1;
      ctx.font = `${Math.round((16 + 30 * k) * u)}px "Bangers", "Impact", sans-serif`;
      ctx.globalAlpha = Math.min(1, k * 5) * (1 - smooth(0.65, 1, k));
      const x = f.mouthX - (10 + 50 * k - Math.sin(k * 9) * 12) * u;
      const y = f.mouthY - (24 + 120 * k) * u;
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 6 * u;
      ctx.strokeText('Z', x, y);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText('Z', x, y);
    }
    ctx.restore();
  }

  private sprite(): HTMLCanvasElement {
    if (this.puff) return this.puff;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,244,200,0.95)');
      gr.addColorStop(0.3, 'rgba(255,178,56,0.75)');
      gr.addColorStop(0.65, 'rgba(240,72,16,0.4)');
      gr.addColorStop(1, 'rgba(140,20,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    }
    return (this.puff = c);
  }

  /** the glow in his jaws and, while he breathes, the stream: puffs rushing along it, wider and rougher as they go */
  private drawFire(ctx: CanvasRenderingContext2D, f: EmberFrame): void {
    const s = this.sprite();
    const u = this.h.u();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = (16 + 34 * this.glow) * u * (0.9 + 0.2 * Math.sin(this.life * 40));
    ctx.globalAlpha = Math.min(1, this.glow);
    ctx.drawImage(s, f.mouthX - r, f.mouthY - r, r * 2, r * 2);
    if (this.flameLen > 4) {
      ctx.translate(f.mouthX, f.mouthY);
      ctx.rotate(this.flameAng);
      const N = 30;
      for (let i = 0; i < N; i++) {
        const k = (i / N + this.life * 1.9) % 1;
        const along = k * this.flameLen;
        const half = this.flameHalf(along) * (1 + 0.25 * Math.sin(i * 7.3 + this.life * 21));
        const off = Math.sin(i * 12.9 + this.life * 9) * half * 0.38;
        ctx.globalAlpha = 0.9 * (1 - k * k * 0.75);
        ctx.drawImage(s, along - half * 1.7, off - half, half * 3.4, half * 2);
      }
    }
    ctx.restore();
  }

  /** the line he is about to dive down */
  private drawMark(ctx: CanvasRenderingContext2D): void {
    const u = this.h.u();
    const blink = Math.floor(this.t * 10) % 2 === 0;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = `rgba(239,68,68,${blink ? 0.34 : 0.18})`;
    ctx.lineWidth = 130 * u;
    ctx.beginPath();
    ctx.moveTo(this.from.x, this.from.y);
    ctx.lineTo(this.to.x, this.to.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(254,202,202,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14 * u, 10 * u]);
    ctx.stroke();
    ctx.restore();
  }

  /** his thundercloud, painted once: the back half goes behind him, the front lip over his feet */
  private drawCloud(ctx: CanvasRenderingContext2D, front: 0 | 1): void {
    const pic = this.paintCloud();
    const c = this.cloud;
    const u = this.h.u();
    const w = 620 * u;
    const hh = 200 * u;
    ctx.save();
    ctx.globalAlpha = c.a;
    ctx.drawImage(pic, 0, front * 200, 620, 200, c.x - w / 2, c.y - (front ? 28 : 64) * u, w, hh);
    ctx.restore();
  }

  private paintCloud(): HTMLCanvasElement {
    if (this.cloudPic) return this.cloudPic;
    const cv = document.createElement('canvas');
    cv.width = 620;
    cv.height = 400;
    const g = cv.getContext('2d');
    if (g) {
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      // soft puffs piled up from the shaded underside to the sunlit top (no outlines, so they melt into one another)
      const puffs = (y0: number, n: number, deep: number, lip: number) => {
        for (let i = 0; i < n; i++) {
          const up = i / n; // 0 = underside, 1 = top
          const k = (rnd() * 2 - 1) * (0.78 + 0.22 * up);
          const r = (30 + 34 * rnd()) * (1.05 - 0.55 * k * k);
          const y = y0 + lip + r * 0.8 + (1 - up) * deep * (1 - k * k) + rnd() * 10;
          const l = 118 + 122 * up ** 0.8 + rnd() * 12;
          const x = 310 + k * 262;
          const gr = g.createRadialGradient(x - r * 0.15, y - r * 0.3, 0, x, y, r);
          const col = `${Math.min(255, l)},${Math.min(255, l + 3)},${Math.min(255, l + 14)}`;
          gr.addColorStop(0, `rgba(${col},0.75)`);
          gr.addColorStop(0.55, `rgba(${col},0.42)`);
          gr.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = gr;
          g.fillRect(x - r, Math.max(y0, y - r), r * 2, Math.min(y0 + 200, y + r) - Math.max(y0, y - r));
        }
      };
      puffs(0, 150, 84, 8);
      puffs(200, 90, 58, 10);
    }
    return (this.cloudPic = cv);
  }

  /** a phone wiped every cached canvas: paint them again when next needed */
  resetPictures(): void {
    this.puff = null;
    this.cloudPic = null;
  }

  /** everything drawn once off screen while the stage loads, so nothing stutters later */
  warm(ctx: CanvasRenderingContext2D): void {
    emberPortrait();
    this.x = this.h.W() / 2;
    this.y = this.h.H() / 2;
    const m = newEmberMix('Fly_Hoover');
    renderEmber(this.h.W(), this.h.H(), { sx: this.x, sy: this.y, depth: this.depth(), yaw: 0, pitch: 0, roll: 0, mix: m, glow: 1, hurt: 1, fogColor: this.h.fog() });
    ctx.drawImage(this.sprite(), 0, 0, 8, 8);
    ctx.drawImage(this.paintCloud(), 0, 0, 8, 8);
  }
}
