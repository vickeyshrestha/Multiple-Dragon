/**
 * The Iron Stalker: Chitwan's mid-boss, a scorpion robot that holds the last stretch of flat street before the slope.
 * Live 3D, and everything it does is one of its own nine clips: it walks and runs on eight legs, turns on the spot,
 * brings its tail down over its head on a marked spot (Attack), rakes with its claw (Slash), charges (Run), staggers
 * when enough has got through its plating (Hit) and goes down for good (Death).
 *
 * Its body is one `Enemy` of the engine (health, name, score); this class moves it, fights with it and draws it.
 * Distances are metres on the ground; the street is seen at a slant (GROUND_TILT), like the river of crocPack.ts.
 */

import { clamp, GROUND_TILT, rnd, wrap } from './crocPack';
import type { Enemy, Player } from './types';
import { clipDuration, drawWild3D, ensureSpecies, wildModelReady, type WildClip } from './wildlife3d';

export interface StalkerHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  /** world x it never goes past (the slope begins there) */
  edge(): number;
  players(): Player[];
  goons(): Enemy[];
  damagePlayer(amount: number, dir: 1 | -1, p: Player): void;
  hurtGoon(en: Enemy, amount: number, dir: 1 | -1): void;
  spark(x: number, y: number, text: string, color: string): void;
  dust(x: number, z: number, n: number): void;
  blast(x: number, y: number, big: boolean): void;
  /** smoke and flames of the wreck */
  smoulder(x: number, z: number, size: number): void;
  shake(n: number): void;
  sound: { step(v: number): void; screech(): void; slash(): void; slam(): void; boom(): void; whirr(): void };
}

export type StalkerClip = 'Idle' | 'Walk' | 'Run' | 'Attack' | 'Slash' | 'Hit' | 'Death' | 'Turn_Left' | 'Turn_Right';
export type StalkerState = 'arrive' | 'taunt' | 'hunt' | 'turn' | 'slash' | 'tail' | 'paw' | 'charge' | 'hit' | 'dead';

interface Layer {
  clip: StalkerClip;
  time: number;
  weight: number;
  rate: number;
}

/** metres / s each gait covers when its clip plays at normal speed (measured on the planted feet) */
const WALK = 1.28;
const RUN = 3.95;
/** where the tail comes down: metres ahead of its middle, seconds into the clip, and how wide it hits */
export const TAIL_REACH = 3.8;
export const TAIL_LANDS = 0.92;
const TAIL_WIDE = 1.05;
const ELEVATION = Math.asin(GROUND_TILT);
/** share of its health that makes it stagger */
const POISE = 0.2;
const CHARGE_SPEED = 6.2;

export class IronStalker {
  private en: Enemy | null = null;
  private wreck: { x: number; z: number } | null = null;
  state: StalkerState = 'arrive';
  yaw = Math.PI;
  private t = 0;
  private layers: Layer[] = [];
  private fade = 0.3;
  private cooldown = 0;
  private chargeCd = 0;
  private speed = 0;
  private turnBy = 0;
  private turnDone = 0;
  private struck = new Set<string>();
  private landed = false;
  private combo = 0;
  private poise = 0;
  private stepT = 0;
  private run = 0;
  private booms = 0;
  private smokeT = 0;

  constructor(private host: StalkerHost) {}

  reset(): void {
    this.en = null;
    this.wreck = null;
  }

  get ready(): boolean {
    return wildModelReady('stalker');
  }

  preload(): void {
    ensureSpecies('stalker');
  }

  /** px per metre at a lane depth: about 290 px from nose to rear legs on a desktop, less on a narrow phone */
  ppm(z: number): number {
    return (Math.min(400, Math.max(200, this.host.viewW() * 0.42)) / 5.7) * Math.sqrt(this.host.depthScale(z));
  }

  /** half the stretch of street its body and legs cover the way it is standing (px) */
  halfX(z: number): number {
    return (1.55 + 0.75 * Math.abs(Math.cos(this.yaw))) * this.ppm(z);
  }

  begin(en: Enemy): void {
    this.en = en;
    this.wreck = null;
    this.yaw = Math.PI;
    this.layers = [{ clip: 'Walk', time: 0, weight: 1, rate: 1 }];
    this.cooldown = 0.6;
    this.chargeCd = 2.5;
    this.speed = this.poise = this.combo = this.stepT = 0;
    this.enter('arrive');
  }

  /** plating hurt: enough of it and the robot staggers, whatever it was doing */
  hurt(amount: number): void {
    const en = this.en;
    if (!en || en.hp <= 0 || this.state === 'hit' || this.state === 'arrive') return;
    this.poise += amount;
    if (this.poise < en.maxHp * POISE) return;
    this.poise = 0;
    this.commitTurn();
    this.enter('hit');
    this.play('Hit', 1, 0.08);
    this.host.sound.screech();
    this.host.spark(en.x, en.z - 2.6 * this.ppm(en.z), 'STAGGERED!', '#facc15');
  }

  // ---- clips ----

  private play(clip: StalkerClip, rate = 1, fade = 0.25): void {
    const cur = this.layers[this.layers.length - 1];
    if (cur?.clip === clip) {
      cur.rate = rate;
      return;
    }
    const i = this.layers.findIndex((l) => l.clip === clip);
    const old = i >= 0 ? this.layers.splice(i, 1)[0] : null;
    const loops = clip === 'Idle' || clip === 'Walk' || clip === 'Run';
    this.layers.push({ clip, time: loops && old ? old.time : 0, weight: old?.weight ?? 0, rate });
    this.fade = fade;
  }

  private animate(dt: number): void {
    const cur = this.layers[this.layers.length - 1];
    for (const l of this.layers) l.time += dt * l.rate;
    const w = Math.min(1, cur.weight + dt / Math.max(0.05, this.fade));
    const rest = this.layers.reduce((n, l) => n + (l === cur ? 0 : l.weight), 0);
    for (const l of this.layers) if (l !== cur) l.weight *= rest > 0 ? (1 - w) / rest : 0;
    cur.weight = rest > 0 ? w : 1;
    this.layers = this.layers.filter((l) => l === cur || l.weight > 0.004);
  }

  private get clock(): number {
    return this.layers[this.layers.length - 1].time;
  }

  private len(clip: StalkerClip): number {
    return clipDuration('stalker', clip as WildClip) || 1.5;
  }

  private enter(s: StalkerState): void {
    this.state = s;
    this.t = 0;
    this.landed = false;
    this.struck.clear();
  }

  // ---- geometry ----

  private local(en: Enemy, x: number, z: number): { ahead: number; side: number } {
    const m = this.ppm(en.z);
    const dx = (x - en.x) / m;
    const dz = (z - en.z) / GROUND_TILT / m;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return { ahead: dx * c + dz * s, side: dz * c - dx * s };
  }

  private ahead(en: Enemy, d: number): { x: number; z: number } {
    const m = this.ppm(en.z) * d;
    return { x: en.x + Math.cos(this.yaw) * m, z: en.z + Math.sin(this.yaw) * m * GROUND_TILT };
  }

  private advance(en: Enemy, v: number, dt: number, ease = 6): void {
    this.speed += (v - this.speed) * Math.min(1, dt * ease);
    const p = this.ahead(en, this.speed * dt);
    en.x = p.x;
    en.z = p.z;
  }

  private steer(want: number, dt: number, most: number): void {
    const d = wrap(want - this.yaw);
    this.yaw = wrap(this.yaw + clamp(d * 4, -most, most) * dt);
  }

  private limits(z: number): { lo: number; hi: number } {
    const m = this.ppm(z);
    const cam = this.host.cameraX();
    const lo = cam + 1.5 * m;
    return { lo, hi: Math.max(lo + 1, Math.min(cam + this.host.viewW() - 1.5 * m, this.host.edge() - 2.6 * m)) };
  }

  /** the nearest hero on their feet, a fallen one only if there is no other */
  private target(en: Enemy): Player | null {
    let best: Player | null = null;
    let bd = Infinity;
    for (const p of this.host.players()) {
      if (p.lives <= 0) continue;
      const d = Math.hypot(p.x - en.x, (p.z - en.z) / GROUND_TILT) + (p.state === 'down' ? 600 : 0);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** hit everyone (heroes and goons) `inside`, each once per attack */
  private strike(en: Enemy, inside: (x: number, z: number) => boolean, amount: number, goon: number, word: string): void {
    const h = this.host;
    const dirTo = (x: number): 1 | -1 => (x >= en.x ? 1 : -1);
    for (const p of h.players()) {
      if (p.lives <= 0 || p.invulnTimer > 0 || p.yOffset < -45 || p.state === 'down' || p.state === 'falling') continue;
      if (this.struck.has(p.id) || !inside(p.x, p.z)) continue;
      this.struck.add(p.id);
      h.damagePlayer(amount, dirTo(p.x), p);
      h.spark(p.x, p.z - 120, word, '#ef4444');
      h.sound.slam();
    }
    for (const o of h.goons()) {
      if (o === en || o.hp <= 0 || o.state === 'down' || o.state === 'falling' || o.yOffset < -45) continue;
      if (this.struck.has(o.id) || !inside(o.x, o.z)) continue;
      this.struck.add(o.id);
      h.hurtGoon(o, goon, dirTo(o.x));
    }
  }

  // ---- its fight ----

  update(dt: number): void {
    this.updateWreck(dt);
    const en = this.en;
    if (!en) return;
    en.yOffset = en.vx = en.vy = 0;
    if (en.hp <= 0) return;
    // (the engine's own knock-downs mean nothing to it)
    en.state = 'idle';
    en.stateTimer = 0;
    const h = this.host;
    this.t += dt;
    this.cooldown -= dt;
    this.chargeCd -= dt;
    this.animate(dt);
    const rage = en.hp < en.maxHp * 0.5;
    const p = this.target(en);
    const m = this.ppm(en.z);
    const want = p ? Math.atan2((p.z - en.z) / GROUND_TILT, p.x - en.x) : this.yaw;
    const d = p ? Math.hypot(p.x - en.x, (p.z - en.z) / GROUND_TILT) / m : 0;

    switch (this.state) {
      case 'arrive': {
        this.play('Walk', 1.5);
        this.advance(en, WALK * 1.5, dt);
        const lim = this.limits(en.z);
        const done = Math.min(lim.hi, h.cameraX() + h.viewW() * 0.78);
        if (en.x <= done || this.t > 9) {
          this.enter('taunt');
          this.play('Idle', 1.5, 0.4);
          h.sound.screech();
          h.shake(6);
        }
        break;
      }
      case 'taunt':
        this.advance(en, 0, dt);
        if (this.t > 0.9) this.enter('hunt');
        break;
      case 'hunt':
        this.hunt(en, p, d, want, rage, dt);
        break;
      case 'turn': {
        this.advance(en, 0, dt);
        const clip = this.turnBy > 0 ? 'Turn_Right' : 'Turn_Left';
        const u = clamp(this.clock / this.len(clip), 0, 1);
        // the clip itself goes round a quarter; whatever more (or less) is needed is spread over it
        const extra = (this.turnBy - Math.sign(this.turnBy) * (Math.PI / 2)) * (u * u * (3 - 2 * u));
        this.yaw = wrap(this.yaw + extra - this.turnDone);
        this.turnDone = extra;
        this.step(dt * 1.6);
        if (u >= 0.985) {
          this.commitTurn();
          this.enter('hunt');
        }
        break;
      }
      case 'slash': {
        const c = this.clock;
        if (c < 0.42) this.steer(want, dt, 1.6);
        this.advance(en, c > 0.3 && c < 0.75 ? 1.6 : 0, dt, 9);
        if (!this.landed && c > 0.5) {
          this.landed = true;
          h.sound.slash();
        }
        if (c > 0.58 && c < 0.88) {
          this.strike(en, (x, z) => {
            const l = this.local(en, x, z);
            return l.ahead > 0.3 && l.ahead < 3.35 && Math.abs(l.side) < 1.75;
          }, 18, 40, 'CLAW SLASH!');
        }
        if (c > 1.25 && rage && this.combo > 0) {
          // angry: the tail follows straight after the claw
          this.combo = 0;
          this.tail();
        } else if (c >= this.len('Slash') * 0.94) this.rest(rage);
        break;
      }
      case 'tail': {
        const c = this.clock;
        const cur = this.layers[this.layers.length - 1];
        if (c < 0.5) {
          // lining up: it shuffles until the hero is right where the tail comes down, then the spot is fixed
          this.steer(want, dt, 1.8);
          this.advance(en, clamp((d - TAIL_REACH) * 3, -2.2, 2.4), dt, 9);
        } else this.advance(en, 0, dt, 12);
        if (!this.landed && c >= TAIL_LANDS) {
          this.landed = true;
          const at = this.ahead(en, TAIL_REACH);
          h.dust(at.x, at.z, 14);
          h.shake(11);
          h.sound.boom();
          this.strike(en, (x, z) => Math.hypot(x - at.x, (z - at.z) / GROUND_TILT) < TAIL_WIDE * m, 26, 60, 'TAIL STRIKE!');
        }
        if (this.landed) cur.rate = rage && this.combo > 0 ? 1.6 : 1.05;
        if (c >= this.len('Attack') * 0.98) {
          if (rage && this.combo > 0) {
            // (the clip ends in the stance it began in: straight up for another one)
            this.combo--;
            cur.time = 0;
            cur.rate = 1.1;
            this.enter('tail');
            h.sound.whirr();
          } else this.rest(rage);
        }
        break;
      }
      case 'paw': {
        // stamping on the spot, lining up its charge
        this.advance(en, 0, dt);
        if (this.t < 0.6) this.steer(want, dt, 2.2);
        this.play('Run', 1.1, 0.2);
        this.stepT -= dt;
        if (this.stepT <= 0) {
          this.stepT = 0.16;
          h.dust(en.x - Math.cos(this.yaw) * m * 1.5, en.z + rnd(-20, 20), 2);
          h.sound.step(0.8);
        }
        if (this.t > 0.85) {
          this.enter('charge');
          this.run = clamp(d + 2.5, 5, 13);
          h.sound.screech();
        }
        break;
      }
      case 'charge': {
        this.play('Run', CHARGE_SPEED / RUN, 0.15);
        this.steer(want, dt, p && this.local(en, p.x, p.z).ahead > 0.5 ? 0.45 : 0);
        this.advance(en, CHARGE_SPEED, dt, 7);
        this.run -= this.speed * dt;
        this.step(dt * 2.6);
        this.strike(en, (x, z) => {
          const l = this.local(en, x, z);
          return l.ahead > -0.6 && l.ahead < 2.3 && Math.abs(l.side) < 1.2;
        }, 22, 50, 'TRAMPLED!');
        const lim = this.limits(en.z);
        const wall = Math.cos(this.yaw) > 0 ? en.x >= lim.hi - 2 : en.x <= lim.lo + 2;
        if (this.run <= 0 || wall) {
          this.chargeCd = rage ? 4.5 : 6.5;
          h.dust(en.x + Math.cos(this.yaw) * m * 1.6, en.z, 6);
          // someone still in front of it: the claw comes round
          const l = p ? this.local(en, p.x, p.z) : null;
          if (p && l && p.state !== 'down' && p.state !== 'falling' && l.ahead > 0.3 && l.ahead < 3.4 && Math.abs(l.side) < 1.8) this.slash();
          else this.rest(rage);
        }
        break;
      }
      case 'hit':
        this.advance(en, this.t < 0.3 ? -1.4 : 0, dt, 9);
        if (this.clock >= this.len('Hit') * 0.95) {
          this.enter('hunt');
          this.cooldown = 0.35;
        }
        break;
    }

    this.contain(en, dt);
    en.facing = Math.cos(this.yaw) >= 0 ? 1 : -1;
    this.bodyBlock(en, dt);
  }

  private hunt(en: Enemy, p: Player | null, d: number, want: number, rage: boolean, dt: number): void {
    if (!p) {
      this.advance(en, 0, dt);
      this.play('Idle', 1, 0.4);
      return;
    }
    const off = wrap(want - this.yaw);
    if (Math.abs(off) > 0.95) {
      this.enter('turn');
      this.turnBy = Math.abs(off) > 2.2 ? off / 2 : off;
      this.turnDone = 0;
      this.play(off > 0 ? 'Turn_Right' : 'Turn_Left', rage ? 2.6 : 2.2, 0.15);
      this.host.sound.whirr();
      return;
    }
    const upright = p.state !== 'down' && p.state !== 'falling';
    if (this.cooldown <= 0 && upright && Math.abs(off) < 0.5) {
      if (d < 3.1 && (d < 2.3 || Math.random() < 0.6)) {
        this.combo = rage ? 1 : 0;
        this.slash();
        return;
      }
      if (d >= 2.3 && d < 4.8) {
        this.combo = rage && Math.random() < 0.6 ? 1 : 0;
        this.tail();
        return;
      }
      if (d > 4.8 && this.chargeCd <= 0) {
        this.enter('paw');
        this.stepT = 0;
        return;
      }
    }
    this.steer(want, dt, 1.3);
    // ready: come close enough to strike; not yet: keep a little distance, backing off if need be
    const near = this.cooldown <= 0 ? 2.9 : 3.6;
    const v = !upright && d < 4.5 ? 0 : d > near + 3.4 ? RUN * 0.8 : d > near + 0.3 ? WALK * (rage ? 1.7 : 1.35) : d < 1.9 ? -WALK * 0.8 : 0;
    this.advance(en, v, dt);
    if (Math.abs(this.speed) > WALK * 2) {
      this.play('Run', clamp(this.speed / RUN, 0.6, 1.4), 0.3);
      this.step(dt * 1.6);
    } else if (Math.abs(this.speed) > 0.25 || Math.abs(off) > 0.2) {
      const r = this.speed / WALK;
      this.play('Walk', Math.abs(r) < 0.6 ? (r < 0 ? -0.6 : 0.6) : r, 0.3);
      this.step(dt * 0.9);
    } else this.play('Idle', 1, 0.45);
  }

  private slash(): void {
    this.enter('slash');
    this.play('Slash', 1.1, 0.15);
    this.host.sound.whirr();
  }

  private tail(): void {
    this.enter('tail');
    this.play('Attack', 1, 0.15);
    this.host.sound.whirr();
  }

  /** a breather after an attack: the heroes' turn */
  private rest(rage: boolean): void {
    this.enter('hunt');
    this.cooldown = rage ? rnd(0.5, 0.9) : rnd(0.9, 1.5);
  }

  /** the turn clip has carried the body round: take that over into its heading, in the very same pose */
  private commitTurn(): void {
    if (this.state !== 'turn') return;
    const cur = this.layers[this.layers.length - 1];
    if (!cur.clip.startsWith('Turn')) return;
    const u = clamp(cur.time / this.len(cur.clip), 0, 1);
    this.yaw = wrap(this.yaw + Math.sign(this.turnBy) * (Math.PI / 2) * u);
    this.layers = [{ clip: 'Attack', time: 0, weight: 1, rate: 0 }];
  }

  private step(dt: number): void {
    this.stepT -= dt;
    if (this.stepT > 0) return;
    this.stepT = 0.34;
    this.host.sound.step(0.5);
  }

  /** on the flat street, on the screen */
  private contain(en: Enemy, dt: number): void {
    const b = this.host.bounds(en.x);
    en.z = clamp(en.z, b.minY + 34, Math.max(b.minY + 40, b.maxY - 50));
    const lim = this.limits(en.z);
    if (this.state === 'arrive') return;
    // (eased back in, never snapped, when the camera has moved on)
    const m = this.ppm(en.z) * 3.5 * dt;
    if (en.x > lim.hi) en.x = Math.max(lim.hi, en.x - m - Math.max(0, this.speed * this.ppm(en.z) * dt));
    else if (en.x < lim.lo) en.x = Math.min(lim.lo, en.x + m + Math.max(0, this.speed * this.ppm(en.z) * dt));
  }

  /** nobody stands inside its body (they can walk between its legs) */
  private bodyBlock(en: Enemy, dt: number): void {
    const m = this.ppm(en.z);
    const push = (o: { x: number; z: number; yOffset: number; state: string }) => {
      if (o.yOffset < -60 || o.state === 'down' || o.state === 'falling') return;
      const dx = (o.x - en.x) / m;
      const dz = (o.z - en.z) / GROUND_TILT / m;
      const r = Math.hypot(dx, dz);
      if (r >= 0.85) return;
      const b = this.host.bounds(o.x);
      const s = (Math.min(0.85 - r, dt * 5) * m) / Math.max(0.05, r);
      o.x += (r < 0.05 ? 1 : dx) * s;
      o.z = clamp(o.z + dz * s * GROUND_TILT, b.minY + 12, b.maxY - 10);
    };
    for (const p of this.host.players()) if (p.lives > 0) push(p);
    for (const o of this.host.goons()) if (o !== en) push(o);
  }

  /** its health is gone: the wreck stays on the road (the caller drops the enemy) */
  die(): void {
    const en = this.en;
    if (!en) return;
    this.commitTurn();
    this.enter('dead');
    this.play('Death', 1, 0.12);
    this.wreck = { x: en.x, z: en.z };
    this.en = null;
    this.booms = 0;
    this.smokeT = 1;
    this.host.sound.screech();
  }

  private updateWreck(dt: number): void {
    const w = this.wreck;
    if (!w) return;
    this.t += dt;
    this.animate(dt);
    const h = this.host;
    const m = this.ppm(w.z);
    const at = [0.15, 0.7, 1.15, 1.75, 2.9];
    while (this.booms < at.length && this.t >= at[this.booms]) {
      const last = this.booms === at.length - 1;
      h.blast(w.x + (last ? 0 : rnd(-1.2, 1.2) * m), w.z - rnd(0.8, 1.6) * m, last);
      h.sound.boom();
      h.shake(last ? 14 : 7);
      this.booms++;
    }
    if (w.x < h.cameraX() - 400 || w.x > h.cameraX() + h.viewW() + 400) return;
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.17;
      h.smoulder(w.x, w.z - 1.35 * m, m);
    }
  }

  // ---- picture ----

  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    const o = this.en ?? this.wreck;
    if (!o || !this.ready) return [];
    const out = [{ z: this.en ? o.z : o.z - 0.5, draw: () => this.draw(ctx) }];
    // (under everybody's feet)
    if (this.state === 'tail' || this.state === 'paw') out.push({ z: this.host.bounds(o.x).minY - 40, draw: () => this.drawMark(ctx) });
    return out;
  }

  /** where the blow will fall: the tail's spot, or the lane of the charge */
  private drawMark(ctx: CanvasRenderingContext2D): void {
    const en = this.en;
    if (!en || (this.state === 'tail' && this.landed)) return;
    const m = this.ppm(en.z);
    const cam = this.host.cameraX();
    const u = clamp(this.state === 'tail' ? this.clock / TAIL_LANDS : this.t / 0.85, 0, 1);
    const pulse = 0.6 + 0.4 * Math.sin(this.t * (18 + u * 26));
    ctx.save();
    if (this.state === 'tail') {
      const at = this.ahead(en, TAIL_REACH);
      const r = TAIL_WIDE * m;
      ctx.translate(at.x - cam, at.z);
      ctx.scale(1, GROUND_TILT);
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.14 + 0.2 * u * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(255, 70, 50, ${(0.45 + 0.5 * pulse).toFixed(3)})`;
      ctx.stroke();
      // closing in on the moment it lands
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * (2.1 - 1.1 * u), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.translate(en.x - cam, en.z);
      ctx.scale(1, GROUND_TILT);
      ctx.rotate(this.yaw);
      const L = 9 * m;
      const g = ctx.createLinearGradient(m, 0, L, 0);
      g.addColorStop(0, `rgba(239, 68, 68, ${(0.34 + 0.36 * u * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(m, -1.2 * m, L - m, 2.4 * m);
    }
    ctx.restore();
  }

  private draw(ctx: CanvasRenderingContext2D): void {
    const o = this.en ?? this.wreck;
    if (!o) return;
    const h = this.host;
    const vw = h.viewW();
    const sx = o.x - h.cameraX();
    const m = this.ppm(o.z);
    if (sx < -5.5 * m || sx > vw + 5.5 * m) return;
    const cur = this.layers[this.layers.length - 1];
    drawWild3D(ctx, {
      id: 'iron_stalker',
      species: 'stalker',
      screenX: sx,
      groundY: o.z,
      pxPerM: m,
      clip: cur.clip as WildClip,
      time: cur.time,
      layers: this.layers,
      yaw: this.yaw,
      pitch: 0,
      roll: 0,
      azimuth: -((sx - vw / 2) / vw) * 0.3,
      elevation: ELEVATION,
      flash: this.en ? Math.max(0, this.en.hitFlash) : 0,
    });
  }
}
