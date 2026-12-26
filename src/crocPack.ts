/**
 * The alligators of Chitwan's river, live 3D: what Mahanayak's pets (bossCrocs.ts) and the wild ones (riverCrocs.ts)
 * have in common: how the body moves, mixes its 19 clips, fights, gets flipped and is drawn half in the water.
 *
 * The river is seen at a slant: a px of depth on the screen is 1 / GROUND_TILT px on the ground. Headings, speeds and
 * reach are all worked out on the ground, so the bodies lie flat on it whichever way they turn.
 */

import { clipDuration, drawWild3D, ensureSpecies, wildModelReady, wildModelsFailed, type WildClip } from './wildlife3d';
import type { Player } from './types';

export interface CrocPackHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  players(): Player[];
  damagePlayer(amount: number, dir: 1 | -1, p: Player): void;
  spark(x: number, y: number, text: string, color: string): void;
  splash(x: number, z: number, n: number): void;
  sound: { playSlam(): void; hit(): void; growl(): void };
  /** river surface over the submerged body */
  waterCover(sx: number, waterY: number, ds: number, halfW: number, depth: number, moving: boolean): void;
}

/** what every alligator can do in a fight; each kind adds states of its own */
export type FightState = 'roar' | 'chase' | 'bite' | 'gulp' | 'deathroll' | 'whip' | 'hurt' | 'flipped' | 'out' | 'rollback';
export type Clip =
  | 'Attack1' | 'Dead' | 'Death' | 'Eating' | 'Idle1' | 'Idle2' | 'Idle3' | 'Idle_Look' | 'Idle_LookLeft' | 'Idle_LookRight'
  | 'Roll' | 'Run1' | 'Run2' | 'Sleep' | 'Swim1' | 'Swim2' | 'Turn_Left' | 'Turn_Right' | 'Walk';

export interface Layer {
  clip: Clip;
  time: number;
  weight: number;
  rate: number;
}

export interface CrocBody<S extends string = string> {
  id: string;
  x: number;
  z: number;
  /** heading on the ground: 0 = screen-right, PI = screen-left, +PI/2 = toward the viewer */
  yaw: number;
  turn: number;
  speed: number;
  /** 1 = as big as Khainee and Surtee */
  size: number;
  state: S | FightState;
  timer: number;
  /** the clips being mixed, the current one last */
  layers: Layer[];
  fade: number;
  idleT: number;
  hits: number;
  cooldown: number;
  struck: boolean;
  /** which way a tail swing goes round, and how far */
  swing: number;
  flash: number;
  wakeT: number;
}

export function crocBody(id: string, size: number): CrocBody<never> {
  return {
    id, size, x: 0, z: 0, yaw: Math.PI, turn: 0, speed: 0, state: 'chase', timer: 0,
    layers: [{ clip: 'Swim1', time: rnd(0, 1.5), weight: 1, rate: 1 }],
    fade: 0.3, idleT: 0, hits: 0, cooldown: 0, struck: false, swing: 0, flash: 0, wakeT: 0,
  };
}

const PPM = 105;
const SCALE = 0.88; // of the 4.4 m model
export const HALF = 190; // px from its middle to the nose
export const GROUND_TILT = 0.5; // sin of the camera's 30 degrees
const ELEVATION = Math.asin(GROUND_TILT);
const HITS_TO_FLIP = 4;
/** px / s each gait covers when its clip plays at normal speed */
const GAIT: Partial<Record<Clip, number>> = { Walk: 75, Swim2: 85, Swim1: 135, Run1: 250, Run2: 250 };
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export abstract class CrocPack<S extends string, C extends CrocBody<S>, H extends CrocPackHost> {
  protected list: C[] = [];

  constructor(protected host: H) {}

  /** whom this one is after */
  protected abstract target(c: C): { x: number; z: number } | null;
  /** back on its feet after being flipped or knocked out */
  protected abstract recovered(c: C): void;
  /** states in which a hero's blows do nothing */
  protected abstract untouchable(c: C): boolean;
  /** someone other than a hero in the way of this blow */
  protected strikeOthers(_c: C, _hit: (x: number, z: number) => boolean, _word: string): boolean {
    return false;
  }
  /** seconds from the roar to the first attack it may make */
  protected firstBite(_c: C): number {
    return 0.8;
  }
  /** how hard they hit (1 = Mahanayak's pets) */
  protected power = 1;

  get active(): boolean {
    return this.list.length > 0;
  }

  /** the 3D model can't show: the caller uses the 2D crocs instead */
  get failed(): boolean {
    return wildModelsFailed('croc');
  }

  preload(): void {
    ensureSpecies('croc');
  }

  /** start a clip (or carry on with it), fading over from whatever is playing */
  protected play(c: C, clip: Clip, rate = 1, fade = 0.3, from = 0): void {
    const cur = c.layers[c.layers.length - 1];
    if (cur.clip === clip) {
      cur.rate = rate;
      return;
    }
    // a clip still fading out is picked up again where it is
    const i = c.layers.findIndex((l) => l.clip === clip);
    const again = i >= 0 ? c.layers.splice(i, 1)[0] : null;
    // (gaits keep their stride: the new one starts at the same point of the step)
    const stride = GAIT[clip] && GAIT[cur.clip] ? ((cur.time / this.len(cur.clip)) % 1) * this.len(clip) : from;
    c.layers.push(again ? { ...again, rate, time: GAIT[clip] ? again.time : from } : { clip, time: stride, weight: 0, rate });
    c.fade = fade;
  }

  protected animate(c: C, dt: number): void {
    const cur = c.layers[c.layers.length - 1];
    for (const l of c.layers) l.time += dt * l.rate;
    // the new clip takes its share from all the others, so the weights always add up to 1
    const w = Math.min(1, cur.weight + dt / Math.max(0.05, c.fade));
    const rest = 1 - cur.weight;
    for (const l of c.layers) if (l !== cur) l.weight *= rest > 0 ? (1 - w) / rest : 0;
    cur.weight = w;
    c.layers = c.layers.filter((l) => l === cur || l.weight > 0.004);
  }

  protected clock(c: C): number {
    return c.layers[c.layers.length - 1].time;
  }

  protected len(clip: Clip): number {
    return clipDuration('croc', clip as WildClip) || 1.5;
  }

  /** a ground point seen from the croc: `ahead` along its body, `side` to its right */
  protected local(c: C, x: number, z: number): { ahead: number; side: number } {
    const dx = x - c.x;
    const dz = (z - c.z) / GROUND_TILT;
    const co = Math.cos(c.yaw);
    const si = Math.sin(c.yaw);
    return { ahead: dx * co + dz * si, side: dz * co - dx * si };
  }

  /** ease the turning speed toward a heading, so it never snaps round; returns how far there is still to turn */
  protected steer(c: C, yaw: number, dt: number, most: number): number {
    const d = wrap(yaw - c.yaw);
    const want = clamp(d * 3.2, -most, most);
    c.turn += (want - c.turn) * Math.min(1, dt * 7);
    c.yaw = wrap(c.yaw + c.turn * dt);
    return d;
  }

  protected advance(c: C, speed: number, dt: number, ease = 3.5): void {
    c.speed += (speed - c.speed) * Math.min(1, dt * ease);
    c.x += Math.cos(c.yaw) * c.speed * dt;
    c.z += Math.sin(c.yaw) * c.speed * GROUND_TILT * dt;
  }

  /** the gait that suits how fast it is really going */
  protected gait(c: C, run: Clip): void {
    const cur = c.layers[c.layers.length - 1].clip;
    const v = Math.abs(c.speed);
    // (a margin either side of each step up, so it doesn't flutter between two gaits)
    const up = cur === run ? 175 : 200;
    const mid = cur === 'Swim1' || cur === run ? 95 : 115;
    const clip: Clip = v > up ? run : v > mid ? 'Swim1' : 'Swim2';
    this.play(c, clip, clamp(v / (GAIT[clip] ?? 100), 0.55, 1.5), 0.4);
  }

  /** turn on the spot */
  protected pivot(c: C, d: number, dt: number): void {
    this.play(c, d > 0 ? 'Turn_Right' : 'Turn_Left', 1.15, 0.3);
    const cur = c.layers[c.layers.length - 1];
    if (cur.time > this.len(cur.clip) * 0.8) cur.time = this.len(cur.clip) * 0.2; // (keeps stepping round)
    this.advance(c, 0, dt, 5);
  }

  /** lying in the shallows: one idle after another */
  protected lounge(c: C, dt: number, set: Clip[]): void {
    this.advance(c, 0, dt, 5);
    c.idleT -= dt;
    const cur = c.layers[c.layers.length - 1].clip;
    if (c.idleT <= 0 || !set.includes(cur)) {
      const next = set.filter((k) => k !== cur);
      const clip = next[Math.floor(Math.random() * next.length)];
      this.play(c, clip, 1, 0.7);
      c.idleT = this.len(clip) * (clip === 'Sleep' ? 2 : 1) - 0.7;
    }
  }

  protected enter(c: C, state: C['state']): void {
    c.state = state;
    c.timer = 0;
    c.struck = false;
  }

  protected busy(c: C): boolean {
    return c.state === 'bite' || c.state === 'deathroll' || c.state === 'whip' || c.state === 'gulp';
  }

  /** hit the first hero inside this stretch of its body */
  protected strike(c: C, from: number, to: number, side: number, amount: number, word: string, away: (p: Player) => 1 | -1): boolean {
    const h = this.host;
    for (const p of h.players()) {
      if (p.lives <= 0 || p.invulnTimer > 0 || p.yOffset < -30 || p.state === 'down' || p.state === 'falling') continue;
      const l = this.local(c, p.x, p.z);
      if (l.ahead < from || l.ahead > to || Math.abs(l.side) > side) continue;
      c.struck = true;
      h.damagePlayer(Math.round(amount * this.power), away(p), p);
      h.spark(p.x, p.z - 120, word, '#ef4444');
      h.splash(p.x, p.z, 10);
      h.sound.playSlam();
      return true;
    }
    const inReach = (x: number, z: number) => {
      const l = this.local(c, x, z);
      return l.ahead >= from && l.ahead <= to && Math.abs(l.side) <= side;
    };
    if (!this.strikeOthers(c, inReach, word)) return false;
    c.struck = true;
    h.sound.playSlam();
    return true;
  }

  /** go after someone: swim up, then snap, roll or swing the tail when it is this one's turn */
  protected hunt(c: C, p: { x: number; z: number }, myTurn: boolean, dt: number, run: Clip): void {
    const h = this.host;
    const half = HALF * c.size;
    const l = this.local(c, p.x, p.z);
    const dist = Math.hypot(l.ahead, l.side);
    const nose = l.ahead - half;
    if (myTurn && Math.abs(l.side) < 70 && l.ahead > 60 && nose < 75) {
      this.enter(c, 'bite');
      this.play(c, 'Attack1', 1.35, 0.15);
      return;
    }
    if (myTurn && Math.abs(l.side) < 80 && nose >= 75 && nose < 190 && Math.random() < dt * 1.6) {
      this.enter(c, 'deathroll');
      this.play(c, 'Roll', 1.1, 0.15);
      h.splash(c.x, c.z, 12);
      return;
    }
    if (myTurn && l.ahead < 20 && dist < 250) {
      this.enter(c, 'whip');
      c.swing = l.side >= 0 ? 1 : -1;
      this.play(c, c.swing > 0 ? 'Turn_Right' : 'Turn_Left', 1.75, 0.15);
      return;
    }
    const want = Math.atan2((p.z - c.z) / GROUND_TILT, p.x - c.x);
    const off = wrap(want - c.yaw);
    if (Math.abs(off) > (c.speed < 30 ? 0.6 : 1.5)) {
      this.steer(c, want, dt, 1.9);
      this.pivot(c, off, dt);
      return;
    }
    this.steer(c, want, dt, 1.5);
    // hang back just out of reach until it may strike
    const room = nose - (myTurn ? 20 : 90);
    const v = room < 0 ? 0 : room > 260 ? 250 : clamp(room * 1.1, 45, 165);
    this.advance(c, v * (1 - Math.min(0.6, Math.abs(off) * 0.5)), dt);
    if (v === 0 && c.speed < 25) this.play(c, 'Idle3', 1, 0.4);
    else this.gait(c, run);
  }

  /** one step of a fight state */
  protected fight(c: C, dt: number): void {
    const h = this.host;
    const half = HALF * c.size;
    switch (c.state) {
      case 'roar': {
        // up on its front legs, jaws to the sky
        this.advance(c, 0, dt, 6);
        if (c.timer < 0) return;
        const p = this.target(c);
        if (p) this.steer(c, Math.atan2((p.z - c.z) / GROUND_TILT, p.x - c.x), dt, 0.8);
        this.play(c, 'Death', 1, 0.2);
        if (!c.struck && c.timer > 0.35) {
          c.struck = true;
          h.sound.growl();
          h.splash(c.x + Math.cos(c.yaw) * 90, c.z, 10);
        }
        if (c.timer > 1.05) {
          this.play(c, 'Idle3', 1, 0.45);
          if (c.timer > 1.35) {
            this.enter(c, 'chase');
            c.cooldown = this.firstBite(c);
          }
        }
        return;
      }
      case 'bite': {
        const t = this.clock(c);
        const p = this.target(c);
        if (p && t < 0.5) this.steer(c, Math.atan2((p.z - c.z) / GROUND_TILT, p.x - c.x), dt, 1.2);
        this.advance(c, t > 0.45 && t < 0.95 ? 230 : 0, dt, 9); // the lunge
        if (!c.struck && t > 0.6 && t < 1.05) this.strike(c, half * 0.55, half + 55, 62, 16, 'CROC BITE!', (q) => (q.x >= c.x ? 1 : -1));
        if (c.struck && t > 1.25) {
          this.enter(c, 'gulp');
          this.play(c, 'Eating', 1.6, 0.3, 2.1);
        } else if (t >= this.len('Attack1') * 0.9) {
          this.enter(c, 'chase');
          c.cooldown = rnd(1.4, 2.4);
        }
        return;
      }
      case 'gulp':
        // head back, swallowing: the heroes' chance to hit it
        this.advance(c, 0, dt, 5);
        if (this.clock(c) > 5.2) {
          this.enter(c, 'chase');
          c.cooldown = rnd(0.8, 1.6);
        }
        return;
      case 'deathroll': {
        const t = this.clock(c);
        this.advance(c, t < 0.95 ? 290 : 40, dt, 8);
        c.wakeT -= dt * 3;
        if (!c.struck && t > 0.15 && t < 1.05) this.strike(c, -40, half + 45, 66, 18, 'DEATH ROLL!', (q) => (q.x >= c.x ? 1 : -1));
        if (t >= this.len('Roll') * 0.96) {
          this.enter(c, 'chase');
          c.cooldown = rnd(1.8, 2.8);
          h.splash(c.x, c.z, 10);
        }
        return;
      }
      case 'whip': {
        // half a turn, the tail coming round after it
        const u = clamp(this.clock(c) / this.len('Turn_Left'), 0, 1);
        this.advance(c, 0, dt, 6);
        c.turn = 0;
        const rate = (this.len('Turn_Left') / 1.75) * 0.8;
        if (u < 0.8) c.yaw = wrap(c.yaw + ((c.swing * Math.PI * 0.95) / rate) * Math.sin((u / 0.8) * Math.PI) * (Math.PI / 2) * dt);
        if (!c.struck && u > 0.22 && u < 0.62) this.strike(c, -half - 45, 30, 120, 12, 'TAIL WHIP!', (q) => (q.x >= c.x ? 1 : -1));
        if (u >= 0.92) {
          this.enter(c, 'chase');
          c.cooldown = rnd(1.4, 2.2);
        }
        return;
      }
      case 'hurt':
        // a toss of the head
        this.advance(c, -40, dt, 8);
        if (c.timer > 0.22) this.play(c, 'Idle3', 1, 0.25);
        if (c.timer > 0.42) this.enter(c, 'chase');
        return;
      case 'flipped': {
        // belly up, legs in the air: helpless for a few seconds
        this.advance(c, 0, dt, 4);
        const cur = c.layers[c.layers.length - 1];
        if (cur.time > 0.72) {
          cur.rate = 0;
          cur.time = 0.79 + Math.sin((c.timer - 0.6) * 5) * 0.06; // (rocking on its back)
        }
        if (c.timer > 3.7) {
          this.enter(c, 'rollback');
          cur.rate = 1.1;
          h.splash(c.x, c.z, 14);
        }
        return;
      }
      case 'out':
        // knocked out cold, tongue hanging out
        this.advance(c, 0, dt, 4);
        if (this.clock(c) > 2.2 && c.layers[c.layers.length - 1].clip === 'Death') this.play(c, 'Dead', 1, 0.3);
        if (c.timer > 5) {
          this.enter(c, 'rollback');
          this.play(c, 'Idle2', 1, 0.6);
        }
        return;
      case 'rollback':
        this.advance(c, 0, dt, 4);
        if (c.timer > 0.6) {
          c.hits = 0;
          this.recovered(c);
        }
        return;
    }
  }

  /** a wake of ripples while it is under way */
  protected wake(c: C, dt: number): void {
    c.wakeT -= dt * Math.min(1.6, Math.abs(c.speed) / 120);
    if (c.wakeT <= 0 && c.x < this.host.cameraX() + this.host.viewW() + 200) {
      c.wakeT = 0.32;
      this.host.splash(c.x + Math.cos(c.yaw) * HALF * 0.75, c.z + Math.sin(c.yaw) * HALF * 0.75 * GROUND_TILT, c.speed > 190 ? 4 : 0);
    }
  }

  /** a hero attack: hits count toward the flip; a helpless croc can't be hurt (they never die) */
  hitByAttack(p: Player, reach: number, isSpecial: boolean): void {
    for (const c of this.list) {
      if (['flipped', 'out', 'rollback'].includes(c.state) || this.untouchable(c)) continue;
      if (p.attackHitIds.has(c.id)) continue;
      const ds = this.host.depthScale(c.z);
      // the stretch of screen and depth its body covers the way it is lying now
      const half = (HALF * c.size * Math.abs(Math.cos(c.yaw)) + 32) * ds;
      const deep = 34 + HALF * c.size * Math.abs(Math.sin(c.yaw)) * GROUND_TILT;
      if (Math.abs(p.z - c.z) > deep + (isSpecial ? 45 : 14)) continue;
      const dx = c.x - p.x;
      const ok = isSpecial ? Math.abs(dx) <= reach + half : dx * p.facing >= -half && dx * p.facing <= reach + half;
      if (!ok) continue;
      p.attackHitIds.add(c.id);
      c.hits += isSpecial ? HITS_TO_FLIP : 1;
      c.flash = 0.2;
      this.host.sound.hit();
      if (c.hits >= HITS_TO_FLIP) {
        this.enter(c, isSpecial ? 'out' : 'flipped');
        if (isSpecial) this.play(c, 'Death', 1.15, 0.12);
        else this.play(c, 'Roll', 1.3, 0.12);
        this.host.spark(c.x, c.z - 90 * ds, isSpecial ? 'KNOCKED OUT!' : 'FLIPPED!', '#facc15');
        this.host.splash(c.x, c.z, 16);
      } else if (!this.busy(c) && c.state !== 'roar') {
        this.enter(c, 'hurt');
        this.play(c, 'Death', 1.4, 0.1);
      }
    }
  }

  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    if (!this.list.length || !wildModelReady('croc')) return [];
    return this.list.map((c) => ({ z: c.z, draw: () => this.draw(ctx, c) }));
  }

  protected draw(ctx: CanvasRenderingContext2D, c: C): void {
    const h = this.host;
    const ds = h.depthScale(c.z);
    const sx = c.x - h.cameraX();
    const vw = h.viewW();
    if (sx < -420 || sx > vw + 420) return;
    const cur = c.layers[c.layers.length - 1];
    // swimming it lies deeper than when it stands on the river bed
    const swim = c.layers.reduce((n, l) => n + (l.clip === 'Swim1' || l.clip === 'Swim2' || l.clip === 'Roll' ? l.weight : 0), 0);
    drawWild3D(ctx, {
      id: c.id,
      species: 'croc',
      screenX: sx,
      groundY: c.z,
      pxPerM: PPM * ds * SCALE * c.size,
      clip: cur.clip as WildClip,
      time: cur.time,
      layers: c.layers,
      yaw: c.yaw,
      pitch: 0,
      roll: 0,
      azimuth: -((sx - vw / 2) / vw) * 0.3,
      elevation: ELEVATION,
      flash: c.flash,
      tint: c.flash > 0.1,
      lift: -0.04 - swim * 0.07 + Math.sin(performance.now() / 700 + c.x * 0.004) * 0.015,
    });
    // half in the river: the surface over its legs and belly, laid along the body the way it lies
    const depth = (18 + swim * 6) * ds;
    const co = Math.cos(c.yaw) * ds;
    const si = Math.sin(c.yaw) * GROUND_TILT * ds;
    const patches = [-120, -45, 30, 105].map((d) => ({ x: sx + co * d, z: c.z + si * d })).sort((a, b) => a.z - b.z);
    for (const q of patches) h.waterCover(q.x, q.z - depth + 5 * ds, ds, 62 * ds, depth, c.speed > 30);
    this.drawTag(ctx, c, sx, ds);
  }

  /** its name, hearts, talk... above it */
  protected drawTag(_ctx: CanvasRenderingContext2D, _c: C, _sx: number, _ds: number): void {}
}
