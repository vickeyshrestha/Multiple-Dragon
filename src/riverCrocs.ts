/**
 * The wild alligators of Chitwan's river: the same live 3D bodies as Khainee and Surtee, with a life of their own.
 *  - Left alone they are at ease: they swim lazily round their own stretch of water, walk the shallows, lie about
 *    looking round and dozing, catch a fish and swallow it, or roll over for the fun of it.
 *  - They are territorial: any human (hero or goon) who comes near is warned with a roar, then hunted with bites, death
 *    rolls and tail whips, until they are out of its water.
 *  - Heroes can fight back: a few hits flip one belly-up, a special knocks it out; once it is up again it has had enough
 *    and swims off to leave them alone for a while. They never die.
 */

import { clamp, CrocPack, crocBody, GROUND_TILT, HALF, rnd, wrap, type Clip, type CrocBody, type CrocPackHost } from './crocPack';
import type { Enemy } from './types';
import { drawFlock3D, ensureSpecies } from './wildlife3d';

export interface RiverCrocHost extends CrocPackHost {
  /** street goons on their feet or not (no bosses, no vehicles) */
  goons(): Enemy[];
  biteGoon(en: Enemy, dir: 1 | -1): void;
}

type Own = 'cruise' | 'rest' | 'fish' | 'play' | 'backoff';

interface WildCroc extends CrocBody<Own> {
  /** its own stretch of the river */
  minX: number;
  maxX: number;
  /** where it is swimming to, how fast, and for how long at most */
  tx: number;
  tz: number;
  pace: number;
  left: number;
  /** seconds it still leaves everyone alone */
  calm: number;
  run: Clip;
}

/** how near (px on the ground) a human may come: awake, dozing, and how far off it lets them go again */
const NOTICE = 360;
const NOTICE_ASLEEP = 230;
const LET_GO = 640;
const RESTING: Clip[] = ['Idle1', 'Idle2', 'Idle3', 'Idle_Look', 'Idle_LookLeft', 'Idle_LookRight', 'Sleep'];
const HOMES = [
  { minX: 16400, maxX: 17750, size: 0.92 },
  { minX: 18050, maxX: 19600, size: 1 },
  { minX: 20100, maxX: 21400, size: 0.85 },
];
type Human = { x: number; z: number };

export class RiverCrocs extends CrocPack<Own, WildCroc, RiverCrocHost> {
  protected power = 0.85;

  reset(): void {
    this.list = [];
  }

  spawn(): void {
    this.list = HOMES.map((m, i) => {
      const x = (m.minX + m.maxX) / 2 + rnd(-250, 250);
      const b = this.host.bounds(x);
      const c: WildCroc = {
        ...crocBody(`wildcroc_${i}`, m.size),
        state: 'cruise',
        minX: m.minX,
        maxX: m.maxX,
        x,
        z: rnd(b.minY + 60, b.maxY - 50),
        yaw: Math.random() < 0.5 ? 0 : Math.PI,
        tx: x,
        tz: 0,
        pace: 85,
        left: 0,
        calm: 0,
        run: i % 2 ? 'Run2' : 'Run1',
      };
      this.wander(c);
      return c;
    });
  }

  /** the nearest human it can reach; only those in or right beside its own water */
  protected target(c: WildCroc): Human | null {
    let best: Human | null = null;
    let bd = LET_GO;
    const see = (q: { x: number; z: number; state: string }) => {
      if (q.state === 'down' || q.state === 'falling' || q.x < c.minX - 120 || q.x > c.maxX + 120) return;
      const d = Math.hypot(q.x - c.x, (q.z - c.z) / GROUND_TILT);
      if (d < bd) {
        bd = d;
        best = q;
      }
    };
    for (const p of this.host.players()) if (p.lives > 0) see(p);
    for (const e of this.host.goons()) see(e);
    return best;
  }

  protected recovered(c: WildCroc): void {
    this.enter(c, 'backoff');
    c.calm = 11;
  }

  protected untouchable(): boolean {
    return false;
  }

  protected firstBite(): number {
    return 0.5;
  }

  protected strikeOthers(c: WildCroc, hit: (x: number, z: number) => boolean, word: string): boolean {
    for (const en of this.host.goons()) {
      if (en.yOffset < -28 || en.state === 'down' || en.state === 'falling' || !hit(en.x, en.z)) continue;
      this.host.biteGoon(en, en.x >= c.x ? 1 : -1);
      this.host.spark(en.x, en.z - 85, word, '#facc15');
      this.host.splash(en.x, en.z, 8);
      return true;
    }
    return false;
  }

  /** pick the next spot to swim to, at a new lazy pace: a walk in the shallows, a slow swim or a steady one */
  private wander(c: WildCroc): void {
    this.enter(c, 'cruise');
    const right = c.x < c.minX + 300 || (c.x < c.maxX - 300 && Math.random() < 0.5);
    c.tx = clamp(c.x + (right ? 1 : -1) * rnd(420, 900), c.minX + 120, c.maxX - 120);
    const b = this.host.bounds(c.tx);
    c.tz = rnd(b.minY + 55, b.maxY - 85); // (clear of the near edge, where the picture ends)
    c.pace = [62, 85, 85, 130][Math.floor(Math.random() * 4)];
    c.left = rnd(9, 15);
  }

  /** what to do next when nothing is going on */
  private idleAway(c: WildCroc): void {
    const r = Math.random();
    if (r < 0.45) {
      this.enter(c, 'rest');
      c.left = rnd(6, 13);
      c.idleT = 0;
    } else if (r < 0.68) {
      this.enter(c, 'fish');
      this.play(c, 'Attack1', 1.15, 0.25);
    } else if (r < 0.8) {
      this.enter(c, 'play');
      this.play(c, 'Roll', 0.8, 0.3);
    } else this.wander(c);
  }

  update(dt: number): void {
    const h = this.host;
    const mid = h.cameraX() + h.viewW() / 2;
    for (const c of this.list) {
      if (Math.abs(c.x - mid) > h.viewW() / 2 + 1500) continue; // (nobody anywhere near)
      c.flash = Math.max(0, c.flash - dt);
      c.cooldown = Math.max(0, c.cooldown - dt);
      c.calm = Math.max(0, c.calm - dt);
      c.timer += dt;
      this.step(c, dt);
      this.animate(c, dt);
      // it keeps to its own water
      c.x = clamp(c.x, c.minX, c.maxX);
      const b = h.bounds(c.x);
      c.z = clamp(c.z, b.minY + 30, b.maxY - 18);
      this.wake(c, dt);
    }
  }

  private step(c: WildCroc, dt: number): void {
    const h = this.host;
    const atEase = c.state === 'cruise' || c.state === 'rest' || c.state === 'fish' || c.state === 'play';
    if (atEase && c.calm <= 0) {
      const t = this.target(c);
      const asleep = c.state === 'rest' && c.layers[c.layers.length - 1].clip === 'Sleep';
      if (t && Math.hypot(t.x - c.x, (t.z - c.z) / GROUND_TILT) < (asleep ? NOTICE_ASLEEP : NOTICE)) {
        // in MY water?!
        this.enter(c, 'roar');
        h.spark(c.x, c.z - 95 * h.depthScale(c.z), 'GRRRAA!', '#ef4444');
        return;
      }
    }
    switch (c.state) {
      case 'cruise': {
        const dx = c.tx - c.x;
        const dz = (c.tz - c.z) / GROUND_TILT;
        if (Math.hypot(dx, dz) < 80 || c.timer > c.left) {
          this.idleAway(c);
          return;
        }
        const want = Math.atan2(dz, dx);
        const off = wrap(want - c.yaw);
        if (Math.abs(off) > 1.5 || (c.speed < 25 && Math.abs(off) > 0.7)) {
          this.steer(c, want, dt, 1);
          this.pivot(c, off, dt);
          return;
        }
        this.steer(c, want, dt, 0.8);
        this.advance(c, c.pace * (1 - Math.min(0.6, Math.abs(off) * 0.6)), dt, 1.6);
        if (c.pace < 70) this.play(c, 'Walk', clamp(c.speed / 75, 0.5, 1.2), 0.5);
        else this.gait(c, c.run);
        return;
      }
      case 'rest':
        this.steer(c, c.yaw, dt, 0.5);
        this.lounge(c, dt, RESTING);
        if (c.timer > c.left) this.wander(c);
        return;
      case 'fish': {
        // a snap at a fish, then head back and down it goes
        const cur = c.layers[c.layers.length - 1];
        const t = cur.time;
        this.steer(c, c.yaw, dt, 0.5);
        this.advance(c, cur.clip === 'Attack1' && t > 0.45 && t < 0.95 ? 170 : 0, dt, 7);
        if (cur.clip === 'Attack1') {
          if (!c.struck && t > 0.75) {
            c.struck = true;
            h.splash(c.x + Math.cos(c.yaw) * HALF * c.size, c.z + Math.sin(c.yaw) * HALF * c.size * GROUND_TILT, 9);
          }
          if (t > 1.3) this.play(c, 'Eating', 1.1, 0.35, 1.6);
        } else if (t > 6.4) this.wander(c);
        return;
      }
      case 'play': {
        const t = this.clock(c);
        this.steer(c, c.yaw, dt, 0.5);
        this.advance(c, 35, dt, 3);
        if (!c.struck && t > 0.3) {
          c.struck = true;
          h.splash(c.x, c.z, 8);
        }
        if (t >= this.len('Roll') * 0.96) this.wander(c);
        return;
      }
      case 'chase': {
        const p = this.target(c);
        if (!p) {
          // they are gone: back to its own business
          c.calm = 1.5;
          this.wander(c);
          return;
        }
        this.hunt(c, p, c.cooldown <= 0, dt, c.run);
        return;
      }
      case 'backoff': {
        // had enough: off to the far end of its water
        const t = this.target(c);
        if (c.timer < dt * 1.5) {
          const toRight = t ? t.x < c.x : c.x < (c.minX + c.maxX) / 2;
          const room = toRight ? c.maxX - c.x : c.x - c.minX;
          const go = room > 260 ? toRight : !toRight;
          const b = h.bounds(c.x);
          c.tx = go ? c.maxX - 100 : c.minX + 100;
          c.tz = (t && t.z > (b.minY + b.maxY) / 2 ? b.minY + 60 : b.maxY - 45) + h.bounds(c.tx).minY - b.minY;
        }
        const want = Math.atan2((c.tz - c.z) / GROUND_TILT, c.tx - c.x);
        const off = wrap(want - c.yaw);
        if (Math.abs(off) > 1) {
          this.steer(c, want, dt, 1.9);
          this.pivot(c, off, dt);
          return;
        }
        this.steer(c, want, dt, 1.4);
        this.advance(c, 215, dt);
        this.gait(c, c.run);
        if (c.timer > 5 || Math.hypot(c.tx - c.x, (c.tz - c.z) / GROUND_TILT) < 110) this.wander(c);
        return;
      }
      default:
        this.fight(c, dt);
    }
  }
}

/** the last picture of each small one in the far river: a new one every 1/12 s is plenty at that size */
const farPics = new Map<number, { c: HTMLCanvasElement; t: number }>();
const FAR_SHARP = 1.5;

/** One of the small ones in the far river behind the fence: it swims lazy rounds, half under. False = 3D not available. */
export function drawFarCroc(ctx: CanvasRenderingContext2D, sx: number, sy: number, lengthPx: number, n: number, time: number): boolean {
  ensureSpecies('croc');
  const a = time * 0.22 * (n % 2 ? 1 : -1) + n * 2.1;
  const spin = n % 2 ? 1 : -1;
  const x = sx + Math.cos(a) * 46;
  const y = sy + Math.sin(a) * 3;
  const yaw = Math.atan2(Math.cos(a) * spin, -Math.sin(a) * spin);
  let pic = farPics.get(n);
  if (!pic) {
    if (farPics.size >= 6) farPics.delete(farPics.keys().next().value as number); // (only a few are ever on screen)
    pic = { c: document.createElement('canvas'), t: -1 };
    pic.c.width = lengthPx * 2 * FAR_SHARP;
    pic.c.height = lengthPx * FAR_SHARP; // (nothing shows below the waterline)
    farPics.set(n, pic);
  }
  if (pic.t < 0 || time - pic.t >= 1 / 12 || time < pic.t) {
    const pc = pic.c.getContext('2d');
    if (!pc) return false;
    pc.setTransform(1, 0, 0, 1, 0, 0);
    pc.clearRect(0, 0, pic.c.width, pic.c.height);
    pc.scale(FAR_SHARP, FAR_SHARP);
    if (!drawFlock3D(pc, 'croc', [{ id: `farcroc${n}`, sx: lengthPx, sy: lengthPx, scale: lengthPx / 4.4, time: time + n * 0.7, yaw, pitch: 0, roll: 0, lift: -0.16, clip: n % 3 ? 'Swim2' : 'Swim1' }], { elevation: 0.2 })) return false;
    pic.t = time;
  }
  ctx.drawImage(pic.c, x - lengthPx, y - lengthPx, lengthPx * 2, lengthPx);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(x, y, lengthPx * (0.2 + 0.3 * Math.abs(Math.cos(yaw))) + Math.sin(time * 3 + n) * 3, 3, 0, 0, Math.PI * 2);
  ctx.stroke();
  return true;
}
