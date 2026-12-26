/**
 * Mahanayak's pets Khainee and Surtee as live 3D alligators in his river arena.
 *  - They come in at their master's sides and wait there, looking around and dozing, until his talk with the heroes is
 *    over. Then they rear up, roar and hunt.
 *  - They steer like real ones: always swimming the way they point, turning on the spot with the tail swinging. They
 *    snap from the front, roll at anyone a little further off and swing the tail at anyone behind.
 *  - They cannot be killed: every few hits flips one belly-up, a special knocks it out cold; after a few seconds it is
 *    back with a roar.
 *  - They are only beaten with their master: when Mahanayak falls they stop, stare at the heroes muttering in croc,
 *    and when he leaves they run off after him.
 *  Khainee is smitten (hearts when she is near Surtee); Surtee sulks.
 *
 * The river is seen at a slant: a px of depth on the screen is 1 / GROUND_TILT px on the ground. Headings, speeds and
 * reach are all worked out on the ground, so the bodies lie flat on it whichever way they turn.
 */

import { clipDuration, drawWild3D, ensureSpecies, wildModelReady, wildModelsFailed, type WildClip } from './wildlife3d';
import type { Player } from './types';

export interface CrocHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  players(): Player[];
  damagePlayer(amount: number, dir: 1 | -1, p: Player): void;
  spark(x: number, y: number, text: string, color: string): void;
  splash(x: number, z: number, n: number): void;
  sound: { playSlam(): void; hit(): void; growl(): void };
  /** Mahanayak himself */
  master(): { x: number; z: number; facing: number } | null;
  /** he is still walking in or talking with the heroes: the pets wait beside him */
  talking(): boolean;
  /** Mahanayak is down (the fight is won) */
  bossDown(): boolean;
  /** Mahanayak is running off: the pets follow */
  bossLeaving(): boolean;
  /** river surface over the submerged body */
  waterCover(sx: number, waterY: number, ds: number, halfW: number, depth: number, moving: boolean): void;
}

type CState = 'wait' | 'roar' | 'chase' | 'sulk' | 'bite' | 'gulp' | 'deathroll' | 'whip' | 'hurt' | 'flipped' | 'out' | 'rollback' | 'stare' | 'leave';
type Clip =
  | 'Attack1' | 'Dead' | 'Death' | 'Eating' | 'Idle1' | 'Idle2' | 'Idle3' | 'Idle_Look' | 'Idle_LookLeft' | 'Idle_LookRight'
  | 'Roll' | 'Run1' | 'Run2' | 'Sleep' | 'Swim1' | 'Swim2' | 'Turn_Left' | 'Turn_Right' | 'Walk';

interface Layer {
  clip: Clip;
  time: number;
  weight: number;
  rate: number;
}

interface Croc {
  id: string;
  name: 'Khainee' | 'Surtee';
  x: number;
  z: number;
  /** heading on the ground: 0 = screen-right, PI = screen-left, +PI/2 = toward the viewer */
  yaw: number;
  turn: number;
  speed: number;
  state: CState;
  timer: number;
  /** the clips being mixed, the current one last */
  layers: Layer[];
  fade: number;
  idleT: number;
  hits: number;
  cooldown: number;
  sulkIn: number;
  struck: boolean;
  /** which way a tail swing goes round, and how far */
  swing: number;
  flash: number;
  wakeT: number;
  heartAcc: number;
  say: string;
  sayT: number;
  said: boolean;
}

const PPM = 105;
const SCALE = 0.88; // of the 4.4 m model
const HALF = 190; // px from its middle to the nose
export const GROUND_TILT = 0.5; // sin of the camera's 30 degrees
const ELEVATION = Math.asin(GROUND_TILT);
const HITS_TO_FLIP = 4;
const MUTTER = ['Grrkh... hssshaa... krrrah!', 'Hrrmm... sss-ka... grrhh?', 'Kkhhh... mmrrah... hss!', 'Shhrrk... grrumm... khaa!'];
/** px / s each gait covers when its clip plays at normal speed */
const GAIT: Partial<Record<Clip, number>> = { Walk: 75, Swim2: 85, Swim1: 135, Run1: 250, Run2: 250 };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class BossCrocs {
  private list: Croc[] = [];
  private minX = 0;
  private maxX = 0;
  private hearts: Array<{ x: number; z: number; vx: number; life: number }> = [];

  constructor(private host: CrocHost) {}

  get active(): boolean {
    return this.list.length > 0;
  }

  /** the 3D pets can't show (model failed): the caller uses its 2D crocs instead */
  get failed(): boolean {
    return wildModelsFailed('croc');
  }

  preload(): void {
    ensureSpecies('croc');
  }

  reset(): void {
    this.list = [];
    this.hearts = [];
  }

  /** they come in with their master, from wherever he is */
  spawn(minX: number, maxX: number): void {
    this.minX = minX;
    this.maxX = maxX;
    this.list = (['Surtee', 'Khainee'] as const).map((name) => ({
      id: `bosscroc_${name}`,
      name,
      x: 0,
      z: 0,
      yaw: Math.PI,
      turn: 0,
      speed: 0,
      state: 'wait',
      timer: 0,
      layers: [{ clip: 'Swim1', time: rnd(0, 1.5), weight: 1, rate: 1 }],
      fade: 0.3,
      idleT: 0,
      hits: 0,
      cooldown: 0,
      sulkIn: rnd(7, 11),
      struck: false,
      swing: 0,
      flash: 0,
      wakeT: 0,
      heartAcc: 0,
      say: '',
      sayT: 0,
      said: false,
    }));
    for (const c of this.list) {
      const s = this.slot(c);
      c.x = s.x;
      c.z = s.z;
      c.yaw = s.yaw;
    }
    ensureSpecies('croc');
  }

  /** their places at Mahanayak's sides, a little behind him: Khainee on the far side, Surtee on the near one */
  private slot(c: Croc): { x: number; z: number; yaw: number } {
    const m = this.host.master() ?? { x: this.maxX, z: NaN, facing: -1 };
    const f = m.facing >= 0 ? 1 : -1;
    const x = m.x - f * 135;
    const b = this.host.bounds(x);
    const mid = Number.isFinite(m.z) ? m.z : (b.minY + b.maxY) / 2;
    const lane = clamp(mid, b.minY + 30 + 62, b.maxY - 20 - 62);
    return { x: x - (c.name === 'Khainee' ? 0 : f * 45), z: lane + (c.name === 'Khainee' ? -62 : 62), yaw: f > 0 ? 0 : Math.PI };
  }

  /** start a clip (or carry on with it), fading over from whatever is playing */
  private play(c: Croc, clip: Clip, rate = 1, fade = 0.3, from = 0): void {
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

  private animate(c: Croc, dt: number): void {
    const cur = c.layers[c.layers.length - 1];
    for (const l of c.layers) l.time += dt * l.rate;
    // the new clip takes its share from all the others, so the weights always add up to 1
    const w = Math.min(1, cur.weight + dt / Math.max(0.05, c.fade));
    const rest = 1 - cur.weight;
    for (const l of c.layers) if (l !== cur) l.weight *= rest > 0 ? (1 - w) / rest : 0;
    cur.weight = w;
    c.layers = c.layers.filter((l) => l === cur || l.weight > 0.004);
  }

  private clock(c: Croc): number {
    return c.layers[c.layers.length - 1].time;
  }

  private len(clip: Clip): number {
    return clipDuration('croc', clip as WildClip) || 1.5;
  }

  private nearest(c: Croc): Player | null {
    let best: Player | null = null;
    let bd = Infinity;
    for (const p of this.host.players()) {
      if (p.lives <= 0) continue;
      const d = Math.hypot(p.x - c.x, (p.z - c.z) / GROUND_TILT);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** a ground point seen from the croc: `ahead` along its body, `side` to its right */
  private local(c: Croc, x: number, z: number): { ahead: number; side: number } {
    const dx = x - c.x;
    const dz = (z - c.z) / GROUND_TILT;
    const co = Math.cos(c.yaw);
    const si = Math.sin(c.yaw);
    return { ahead: dx * co + dz * si, side: dz * co - dx * si };
  }

  /** ease the turning speed toward a heading, so it never snaps round; returns how far there is still to turn */
  private steer(c: Croc, yaw: number, dt: number, most: number): number {
    const d = wrap(yaw - c.yaw);
    const want = clamp(d * 3.2, -most, most);
    c.turn += (want - c.turn) * Math.min(1, dt * 7);
    c.yaw = wrap(c.yaw + c.turn * dt);
    return d;
  }

  private advance(c: Croc, speed: number, dt: number, ease = 3.5): void {
    c.speed += (speed - c.speed) * Math.min(1, dt * ease);
    c.x += Math.cos(c.yaw) * c.speed * dt;
    c.z += Math.sin(c.yaw) * c.speed * GROUND_TILT * dt;
  }

  /** the gait that suits how fast it is really going */
  private gait(c: Croc, run: Clip): void {
    const cur = c.layers[c.layers.length - 1].clip;
    const v = Math.abs(c.speed);
    // (a margin either side of each step up, so it doesn't flutter between two gaits)
    const up = cur === run ? 175 : 200;
    const mid = cur === 'Swim1' || cur === run ? 95 : 115;
    const clip: Clip = v > up ? run : v > mid ? 'Swim1' : 'Swim2';
    this.play(c, clip, clamp(v / (GAIT[clip] ?? 100), 0.55, 1.5), 0.4);
  }

  /** turn on the spot */
  private pivot(c: Croc, d: number, dt: number): void {
    this.play(c, d > 0 ? 'Turn_Right' : 'Turn_Left', 1.15, 0.3);
    const cur = c.layers[c.layers.length - 1];
    if (cur.time > this.len(cur.clip) * 0.8) cur.time = this.len(cur.clip) * 0.2; // (keeps stepping round)
    this.advance(c, 0, dt, 5);
  }

  /** lying in the shallows: one idle after another */
  private lounge(c: Croc, dt: number, set: Clip[]): void {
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

  private enter(c: Croc, state: CState): void {
    c.state = state;
    c.timer = 0;
    c.struck = false;
  }

  update(dt: number): void {
    if (!this.list.length) return;
    const h = this.host;
    const down = h.bossDown();
    const leaving = h.bossLeaving();
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const ht = this.hearts[i];
      ht.life -= dt;
      ht.z -= 26 * dt;
      ht.x += ht.vx * dt;
      if (ht.life <= 0) this.hearts.splice(i, 1);
    }
    for (const c of this.list) {
      c.flash = Math.max(0, c.flash - dt);
      c.cooldown = Math.max(0, c.cooldown - dt);
      c.sayT = Math.max(0, c.sayT - dt);
      c.timer += dt;
      // the fight is over: stop, stare and mutter; then follow the master out
      if (leaving && c.state !== 'leave') this.enter(c, 'leave');
      else if (down && c.state !== 'stare' && c.state !== 'leave') {
        this.enter(c, 'stare');
        c.say = MUTTER[(c.name === 'Khainee' ? 1 : 0) + Math.floor(Math.random() * 2) * 2];
        c.sayT = 0;
        c.said = false;
      }
      this.step(c, dt);
      this.animate(c, dt);
      if (c.state !== 'leave' && c.state !== 'wait') {
        // (drawn back in gently when it waited past the edge of the arena)
        const lo = this.minX;
        const hi = this.maxX;
        if (c.x < lo) c.x = Math.min(lo, c.x + 260 * dt);
        if (c.x > hi) c.x = Math.max(hi, c.x - 260 * dt);
      }
      if (c.state !== 'leave') {
        const b = h.bounds(c.x);
        c.z = clamp(c.z, b.minY + 30, b.maxY - 18);
      }
      // a wake of ripples while it is under way
      c.wakeT -= dt * Math.min(1.6, Math.abs(c.speed) / 120);
      if (c.wakeT <= 0 && c.x < h.cameraX() + h.viewW() + 200) {
        c.wakeT = 0.32;
        h.splash(c.x + Math.cos(c.yaw) * HALF * 0.75, c.z + Math.sin(c.yaw) * HALF * 0.75 * GROUND_TILT, c.speed > 190 ? 4 : 0);
      }
    }
    this.keepApart(dt);
    // hearts: Khainee near Surtee
    const k = this.list.find((c) => c.name === 'Khainee');
    const s = this.list.find((c) => c.name === 'Surtee');
    if (k && s && k.state !== 'flipped' && k.state !== 'out' && Math.hypot(k.x - s.x, k.z - s.z) < 300) {
      k.heartAcc += dt;
      if (k.heartAcc > 0.8) {
        k.heartAcc = 0;
        this.hearts.push({ x: k.x + Math.cos(k.yaw) * 120, z: k.z - 60, vx: (Math.random() - 0.5) * 16, life: 1.3 });
      }
    }
    // everyone gone once they swam off screen
    if (leaving) this.list = this.list.filter((c) => c.x < h.cameraX() + h.viewW() + 400);
  }

  /** the two never swim through each other */
  private keepApart(dt: number): void {
    const [a, b] = this.list;
    if (!a || !b || a.state === 'wait' || a.state === 'leave') return;
    if (Math.abs(a.x - b.x) > HALF * 1.7) return;
    const gap = 74 - Math.abs(a.z - b.z);
    if (gap <= 0) return;
    const push = Math.min(gap, 90 * dt) / 2;
    const dir = a.z >= b.z ? 1 : -1;
    a.z += dir * push;
    b.z -= dir * push;
  }

  private busy(c: Croc): boolean {
    return c.state === 'bite' || c.state === 'deathroll' || c.state === 'whip' || c.state === 'gulp';
  }

  /** hit the first hero inside this stretch of its body */
  private strike(c: Croc, from: number, to: number, side: number, amount: number, word: string, away: (p: Player) => 1 | -1): boolean {
    const h = this.host;
    for (const p of h.players()) {
      if (p.lives <= 0 || p.invulnTimer > 0 || p.yOffset < -30 || p.state === 'down' || p.state === 'falling') continue;
      const l = this.local(c, p.x, p.z);
      if (l.ahead < from || l.ahead > to || Math.abs(l.side) > side) continue;
      c.struck = true;
      h.damagePlayer(amount, away(p), p);
      h.spark(p.x, p.z - 120, word, '#ef4444');
      h.splash(p.x, p.z, 10);
      h.sound.playSlam();
      return true;
    }
    return false;
  }

  private step(c: Croc, dt: number): void {
    const h = this.host;
    const run: Clip = c.name === 'Khainee' ? 'Run2' : 'Run1';
    switch (c.state) {
      case 'wait': {
        if (!h.talking()) {
          this.enter(c, 'roar');
          c.timer = c.name === 'Khainee' ? 0 : -0.45; // (one after the other)
          return;
        }
        const s = this.slot(c);
        const dx = s.x - c.x;
        const dz = (s.z - c.z) / GROUND_TILT;
        const d = Math.hypot(dx, dz);
        const moving = c.speed > 25;
        if (d > (moving ? 14 : 45)) {
          // keep up with him (backing straight up is no problem when he steps back a little)
          const ahead = dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw);
          if (ahead < 0 && d < 120) {
            this.steer(c, s.yaw, dt, 1.2);
            c.x += (dx / d) * Math.min(d, 40 * dt);
            c.z += (dz / d) * Math.min(d, 40 * dt) * GROUND_TILT;
            this.play(c, 'Walk', -0.6, 0.4);
            c.speed = 0;
            return;
          }
          this.steer(c, Math.atan2(dz, dx + Math.cos(s.yaw) * 60), dt, 1.6);
          this.advance(c, Math.min(260, d * 1.6 + 25), dt, 4);
          if (c.speed < 95) this.play(c, 'Walk', clamp(c.speed / 75, 0.5, 1.4), 0.4);
          else this.gait(c, run);
          return;
        }
        const off = this.steer(c, s.yaw, dt, 1.1);
        if (Math.abs(off) > 0.35) this.pivot(c, off, dt);
        else if (c.name === 'Khainee') {
          // can't take her eyes off him (he is on the viewer's side of her)
          this.lounge(c, dt, [Math.cos(s.yaw) < 0 ? 'Idle_LookLeft' : 'Idle_LookRight', 'Idle1', 'Idle3']);
        } else this.lounge(c, dt, ['Sleep', 'Idle_Look', Math.cos(s.yaw) < 0 ? 'Idle_LookLeft' : 'Idle_LookRight', 'Idle2']);
        return;
      }
      case 'roar': {
        // up on its front legs, jaws to the sky
        this.advance(c, 0, dt, 6);
        if (c.timer < 0) return;
        const p = this.nearest(c);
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
            c.cooldown = c.name === 'Khainee' ? 0.4 : 1.2;
          }
        }
        return;
      }
      case 'chase': {
        const p = this.nearest(c);
        if (!p) {
          this.lounge(c, dt, ['Idle_Look', 'Idle1', 'Idle2']);
          return;
        }
        const l = this.local(c, p.x, p.z);
        const dist = Math.hypot(l.ahead, l.side);
        c.sulkIn -= dt;
        if (c.name === 'Surtee' && c.sulkIn <= 0 && dist > 260) {
          this.enter(c, 'sulk');
          c.idleT = 0;
          return;
        }
        const other = this.list.find((o) => o !== c);
        const myTurn = c.cooldown <= 0 && !(other && this.busy(other)); // (one at a time: it stays fair)
        const nose = l.ahead - HALF;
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
        return;
      }
      case 'sulk': {
        // Surtee has had enough: he turns his back for a moment
        const p = this.nearest(c);
        const want = p ? Math.atan2((c.z - p.z) / GROUND_TILT, c.x - p.x) : c.yaw;
        const off = this.steer(c, want, dt, 1.4);
        if (Math.abs(off) > 0.4) this.pivot(c, off, dt);
        else this.lounge(c, dt, ['Sleep', 'Idle_Look']);
        if (c.timer > 4.2) {
          this.enter(c, 'chase');
          c.sulkIn = rnd(10, 16);
        }
        return;
      }
      case 'bite': {
        const t = this.clock(c);
        const p = this.nearest(c);
        if (p && t < 0.5) this.steer(c, Math.atan2((p.z - c.z) / GROUND_TILT, p.x - c.x), dt, 1.2);
        this.advance(c, t > 0.45 && t < 0.95 ? 230 : 0, dt, 9); // the lunge
        if (!c.struck && t > 0.6 && t < 1.05) this.strike(c, HALF * 0.55, HALF + 55, 62, 16, 'CROC BITE!', (q) => (q.x >= c.x ? 1 : -1));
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
        if (!c.struck && t > 0.15 && t < 1.05) this.strike(c, -40, HALF + 45, 66, 18, 'DEATH ROLL!', (q) => (q.x >= c.x ? 1 : -1));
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
        if (!c.struck && u > 0.22 && u < 0.62) this.strike(c, -HALF - 45, 30, 120, 12, 'TAIL WHIP!', (q) => (q.x >= c.x ? 1 : -1));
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
          this.enter(c, 'roar');
        }
        return;
      case 'stare': {
        // face the nearest hero and mutter at them
        const p = this.nearest(c);
        const off = p ? this.steer(c, Math.atan2((p.z - c.z) / GROUND_TILT, p.x - c.x), dt, 1.3) : 0;
        if (Math.abs(off) > 0.4) this.pivot(c, off, dt);
        else this.lounge(c, dt, c.timer < 5 ? ['Idle3', 'Idle1'] : ['Idle_Look', 'Idle1', 'Idle2']);
        if (!c.said && c.timer > 0.6) {
          c.said = true;
          c.sayT = 4.2;
          h.sound.growl();
        }
        return;
      }
      case 'leave': {
        const off = this.steer(c, 0, dt, 2.6);
        if (Math.abs(off) > 1.2) {
          this.pivot(c, off, dt);
          return;
        }
        this.advance(c, 260, dt);
        this.gait(c, run);
        return;
      }
    }
  }

  /** a hero attack: hits count toward the flip; a helpless croc can't be hurt (they never die) */
  hitByAttack(p: Player, reach: number, isSpecial: boolean): void {
    for (const c of this.list) {
      if (['wait', 'flipped', 'out', 'rollback', 'stare', 'leave'].includes(c.state)) continue;
      if (p.attackHitIds.has(c.id)) continue;
      const ds = this.host.depthScale(c.z);
      // the stretch of screen and depth its body covers the way it is lying now
      const half = (HALF * Math.abs(Math.cos(c.yaw)) + 32) * ds;
      const deep = 34 + HALF * Math.abs(Math.sin(c.yaw)) * GROUND_TILT;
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

  private draw(ctx: CanvasRenderingContext2D, c: Croc): void {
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
      pxPerM: PPM * ds * SCALE,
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

  private drawTag(ctx: CanvasRenderingContext2D, c: Croc, sx: number, ds: number): void {
    const camX = this.host.cameraX();
    ctx.save();
    if (c.name === 'Khainee') {
      ctx.font = `${Math.round(18 * ds)}px sans-serif`;
      ctx.textAlign = 'center';
      for (const ht of this.hearts) {
        const a = Math.max(0, Math.min(1, ht.life / 1.3));
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = '#f472b6';
        ctx.fillText('\u2665', ht.x - camX, ht.z - (1 - a) * 10);
      }
      ctx.globalAlpha = 1;
    }
    const ty = c.z - 92 * ds + Math.sin(performance.now() / 450 + c.x * 0.01) * 2;
    ctx.font = `bold ${Math.max(10, Math.round(13 * ds))}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.fillStyle = c.name === 'Khainee' ? 'rgba(251, 207, 232, 0.92)' : 'rgba(186, 230, 253, 0.92)';
    ctx.globalAlpha = 0.85;
    const label = c.state === 'flipped' || c.state === 'out' ? `${c.name.toUpperCase()} ?!` : c.name.toUpperCase();
    ctx.strokeText(label, sx, ty);
    ctx.fillText(label, sx, ty);
    // croc talk while they stare the heroes down
    if (c.sayT > 0) {
      ctx.globalAlpha = Math.min(1, c.sayT * 2);
      ctx.font = `bold ${Math.max(10, Math.round(12 * ds))}px "Rajdhani", sans-serif`;
      const w = ctx.measureText(c.say).width + 22;
      const by = ty - 46 * ds;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - w / 2, by - 26, w, 30, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 8, by + 4);
      ctx.lineTo(sx, by + 16);
      ctx.lineTo(sx + 8, by + 4);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillText(c.say, sx, by - 6);
    }
    ctx.restore();
  }
}
