/**
 * True Final Stage (Himalayas) wildlife: a territorial snow leopard and shy red deer stags (they replace the old
 * street rhinos). Live 3D through wildlife3d.ts; this file is their behaviour.
 *
 * Snow leopard
 * - owns a circular territory around itself (a ground circle: foreshortened into an ellipse on screen). Any hero OR
 *   enemy that walks into it gets a warning growl, then the leopard charges and pounces (heavy knockdown hit)
 * - between fights it roams its patch with every idle clip: walk, idle, sit, the odd sprint
 * - it never strays far from home (gives up and walks back), heroes can beat it off (enough hits and it bolts)
 * - random hunts: it stalks a nearby deer, breaks into a run and pounces; most deer get away, some don't
 * Red deer stags
 * - graze / amble / look around; anyone (hero, enemy, a hunting leopard) getting close sends them barking off with a
 *   leap and a sprint; a hit does the same
 * Encounters are frequent but never near a boss: the engine says where animals may live (`range`) and when they
 * must clear out (`cutoff`: a boss fight is starting / running), and then every animal leaves and fades away.
 */
import type { Enemy, Player } from './types';
import { clipDuration, drawWild3D, ensureWildModels, wildModelReady, type DeerClip, type LeopardClip, type Species, type WildClip } from './wildlife3d';

/** lane depth px per ground px (the floor is foreshortened): ground distance = hypot(dx, dz / FORE) */
const FORE = 0.42;
/** territory radius (ground px) */
const TERRITORY = 250;
/** px per metre at depth scale 1 (heroes are ~1.75 m) */
const PX_PER_M = 66;
const FADE = 0.22;

interface Anim {
  clip: WildClip;
  t: number;
  prev?: WildClip;
  prevT: number;
  blend: number;
  /** playback rate of the current clip */
  rate: number;
}

interface Body {
  id: string;
  x: number;
  z: number;
  yaw: number;
  roll: number;
  yawRate: number;
  /** wanted heading when standing still (radians) */
  face: number;
  anim: Anim;
  timer: number;
  hitFlash: number;
  alpha: number;
  /** last frame's motion, for steering */
  mx: number;
  mz: number;
}

type LeopardState = 'arrive' | 'roam' | 'idle' | 'sit' | 'alert' | 'charge' | 'pounce' | 'recover' | 'return' | 'stalk' | 'hunt' | 'feed' | 'flinch' | 'leave';
type Target = { kind: 'player'; p: Player } | { kind: 'enemy'; e: Enemy } | { kind: 'deer'; d: Deer };

interface Leopard extends Body {
  state: LeopardState;
  homeX: number;
  homeZ: number;
  goalX: number;
  goalZ: number;
  target: Target | null;
  cooldown: number;
  hitsTaken: number;
  /** pounce: velocity of the lunge (px/s), whether the strike already connected */
  lungeVx: number;
  lungeVz: number;
  struck: boolean;
  /** territory ring visibility 0..1 */
  ring: number;
  growlCd: number;
}

type DeerState = 'graze' | 'walk' | 'look' | 'alarm' | 'jump' | 'flee' | 'leave' | 'down' | 'flinch';
interface Deer extends Body {
  state: DeerState;
  /** flee direction (+1 / -1) and how long to keep running */
  fleeDir: 1 | -1;
  fleeZ: number;
  walkDir: 1 | -1;
  bellowCd: number;
}

export interface WildHost {
  cameraX(): number;
  viewW(): number;
  viewH(): number;
  laneTop(): number;
  laneBottom(): number;
  walkable(x: number): { minY: number; maxY: number };
  depthScale(z: number): number;
  slope(x: number): number;
  players(): Player[];
  enemies(): Enemy[];
  isBoss(e: Enemy): boolean;
  damagePlayer(amount: number, dir: 1 | -1, p: Player): void;
  spark(x: number, y: number, text: string, color: string): void;
  sound: { growl(): void; snarl(): void; bark(): void; bellow(): void; hit(): void };
}

export interface WildZone {
  /** animals may spawn right now */
  open: boolean;
  /** a boss is near / fighting: everything leaves and nothing comes back */
  cutoff: boolean;
  /** world x range animals may roam in */
  minX: number;
  maxX: number;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Wildlife {
  private leopards: Leopard[] = [];
  private deer: Deer[] = [];
  private nextDeerCam = 0;
  private nextLeopardCam = 0;
  private seq = 0;

  constructor(private host: WildHost) {}

  reset(cameraX: number): void {
    this.leopards = [];
    this.deer = [];
    this.nextDeerCam = cameraX + 60;
    this.nextLeopardCam = cameraX + 420;
  }

  get active(): boolean {
    return this.leopards.length > 0 || this.deer.length > 0;
  }

  preload(): void {
    ensureWildModels();
  }

  // ------------------------------------------------------------------ helpers
  private dist(ax: number, az: number, bx: number, bz: number): number {
    return Math.hypot(ax - bx, (az - bz) / FORE);
  }

  private setClip(b: Body, clip: WildClip, rate = 1): void {
    b.anim.rate = rate;
    if (b.anim.clip === clip) return;
    b.anim.prev = b.anim.clip;
    b.anim.prevT = b.anim.t;
    b.anim.clip = clip;
    b.anim.t = 0;
    b.anim.blend = 0;
  }

  private tickAnim(b: Body, dt: number): void {
    b.anim.t += dt * b.anim.rate;
    b.anim.prevT += dt * b.anim.rate;
    b.anim.blend = Math.min(1, b.anim.blend + dt / FADE);
  }

  private clampZ(x: number, z: number): number {
    const w = this.host.walkable(x);
    return Math.max(w.minY + 14, Math.min(w.maxY - 10, z));
  }

  /** Move toward (gx, gz) at `speed` ground px/s; returns the remaining ground distance. */
  private moveToward(b: Body, gx: number, gz: number, speed: number, dt: number): number {
    const dx = gx - b.x;
    const dzg = (gz - b.z) / FORE;
    const d = Math.hypot(dx, dzg);
    if (d < 1e-3) return 0;
    const step = Math.min(d, speed * dt);
    b.x += (dx / d) * step;
    b.z += (dzg / d) * step * FORE;
    return d - step;
  }

  /** Heading follows the real motion (depth counts in ground units); standing still turns toward `face`. */
  private steer(b: Body, dt: number, fast: boolean): void {
    const moving = Math.hypot(b.mx, b.mz / FORE) > 0.25;
    const target = moving ? Math.atan2(b.mz / FORE, b.mx) : b.face;
    let d = wrapAngle(target - b.yaw);
    // reversing: swing round through the camera instead of turning away from it
    if (Math.abs(Math.abs(d) - Math.PI) < 0.2) d = (Math.abs(b.yaw) > Math.PI / 2 ? -1 : 1) * (Math.PI - 0.2);
    const maxTurn = (fast ? 7 : 2.6) * dt;
    const step = Math.max(-maxTurn, Math.min(maxTurn, d * Math.min(1, dt * 8)));
    b.yaw = wrapAngle(b.yaw + step);
    const rate = dt > 0 ? step / dt : 0;
    b.yawRate += (rate - b.yawRate) * Math.min(1, dt * 6);
    b.roll = Math.max(-0.18, Math.min(0.18, b.yawRate * 0.06));
  }

  private onScreen(x: number, margin = 0): boolean {
    const cx = this.host.cameraX();
    return x > cx - margin && x < cx + this.host.viewW() + margin;
  }

  private newBody(prefix: string, x: number, z: number, clip: WildClip, yaw: number): Body {
    return {
      id: `${prefix}_${++this.seq}_${Math.random().toString(36).slice(2, 6)}`,
      x,
      z,
      yaw,
      roll: 0,
      yawRate: 0,
      face: yaw,
      anim: { clip, t: Math.random() * 2, prevT: 0, blend: 1, rate: 1 },
      timer: 0,
      hitFlash: 0,
      alpha: 1,
      mx: 0,
      mz: 0,
    };
  }

  // ------------------------------------------------------------------ spawning
  private spawn(zone: WildZone): void {
    const cx = this.host.cameraX();
    const vw = this.host.viewW();
    if (!zone.open) return;
    // deer: a small herd (1-3) every ~600-1100 px of travel, at most 4 around
    if (wildModelReady('deer') && cx >= this.nextDeerCam && this.deer.filter((d) => d.state !== 'down').length < 3) {
      const n = Math.random() < 0.25 ? 1 : Math.random() < 0.6 ? 2 : 3;
      const fromLeft = Math.random() < 0.2;
      const baseX = fromLeft ? cx - 160 : cx + vw + 140;
      for (let i = 0; i < n; i++) {
        const x = baseX + (fromLeft ? -i : i) * rnd(80, 140);
        if (x < zone.minX || x > zone.maxX) continue;
        const w = this.host.walkable(x);
        const z = rnd(w.minY + 30, w.maxY - 24);
        const dir: 1 | -1 = fromLeft ? 1 : -1;
        const b = this.newBody('deer', x, z, 'walk', dir === 1 ? 0 : Math.PI);
        this.deer.push({ ...b, state: 'walk', timer: rnd(1.5, 4), fleeDir: dir, fleeZ: z, walkDir: dir, bellowCd: rnd(3, 9), alpha: 0 });
      }
      this.nextDeerCam = cx + rnd(600, 1100);
    }
    // leopard: one at a time, every ~1300-2300 px (80% of the time), padding in from the edge to its spot
    if (wildModelReady('leopard') && cx >= this.nextLeopardCam && this.leopards.length === 0) {
      if (Math.random() < 0.8) {
        const homeX = Math.min(zone.maxX - 60, cx + vw * rnd(0.62, 0.85));
        if (homeX > zone.minX + 60 && homeX > cx + vw * 0.4) {
          const w = this.host.walkable(homeX);
          const homeZ = rnd(w.minY + 40, w.maxY - 30);
          const x = cx + vw + 160;
          const b = this.newBody('leopard', x, this.clampZ(x, homeZ), 'walk', Math.PI);
          this.leopards.push({
            ...b,
            state: 'arrive',
            homeX,
            homeZ,
            goalX: homeX,
            goalZ: homeZ,
            target: null,
            cooldown: 0,
            hitsTaken: 0,
            lungeVx: 0,
            lungeVz: 0,
            struck: false,
            ring: 0,
            growlCd: 0,
            alpha: 0,
          });
        }
      }
      this.nextLeopardCam = cx + rnd(1300, 2300);
    }
  }

  // ------------------------------------------------------------------ update
  update(dt: number, zone: WildZone): void {
    if (!zone.cutoff) this.spawn(zone);
    for (const l of this.leopards) this.updateLeopard(l, dt, zone);
    for (const d of this.deer) this.updateDeer(d, dt, zone);
    const cx = this.host.cameraX();
    const vw = this.host.viewW();
    // gone: faded out, left the screen, or far behind / ahead of the camera
    const far = (b: Body) => b.x < cx - 700 || b.x > cx + vw + 900;
    this.leopards = this.leopards.filter((l) => !(far(l) || (l.state === 'leave' && (l.alpha <= 0 || !this.onScreen(l.x, 220)))));
    this.deer = this.deer.filter(
      (d) =>
        !(
          far(d) ||
          ((d.state === 'leave' || d.state === 'down') && d.alpha <= 0) ||
          ((d.state === 'leave' || d.state === 'flee') && !this.onScreen(d.x, 260) && Math.abs(d.x - (cx + vw / 2)) > vw)
        )
    );
  }

  /** nearest hero / enemy inside the leopard's territory (the circle around it) that it may chase (within its leash
   *  of home: otherwise it would growl and give up over and over) */
  private findIntruder(l: Leopard): Target | null {
    let best: Target | null = null;
    let bestD = TERRITORY;
    const leash = TERRITORY * 1.7;
    for (const p of this.host.players()) {
      if (p.lives <= 0 || p.hp <= 0 || p.invulnTimer > 0 || p.yOffset < -160) continue;
      if (this.dist(p.x, p.z, l.homeX, l.homeZ) > leash) continue;
      const d = this.dist(p.x, p.z, l.x, l.z);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'player', p };
      }
    }
    for (const e of this.host.enemies()) {
      if (e.hp <= 0 || e.state === 'down' || e.state === 'falling' || this.host.isBoss(e) || e.yOffset < -160) continue;
      if (this.dist(e.x, e.z, l.homeX, l.homeZ) > leash) continue;
      const d = this.dist(e.x, e.z, l.x, l.z);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'enemy', e };
      }
    }
    return best;
  }

  private targetPos(t: Target): { x: number; z: number; ok: boolean } {
    if (t.kind === 'player') return { x: t.p.x, z: t.p.z, ok: t.p.lives > 0 && t.p.hp > 0 };
    if (t.kind === 'enemy') return { x: t.e.x, z: t.e.z, ok: t.e.hp > 0 && t.e.state !== 'down' };
    return { x: t.d.x, z: t.d.z, ok: t.d.state !== 'down' && this.deer.includes(t.d) };
  }

  private pickRoamGoal(l: Leopard, zone: WildZone): void {
    const a = Math.random() * Math.PI * 2;
    const r = TERRITORY * rnd(0.15, 0.6);
    const x = Math.max(zone.minX + 40, Math.min(zone.maxX - 40, l.homeX + Math.cos(a) * r));
    l.goalX = x;
    l.goalZ = this.clampZ(x, l.homeZ + Math.sin(a) * r * FORE);
  }

  private startAlert(l: Leopard, t: Target, quick = false): void {
    l.state = 'alert';
    l.target = t;
    l.timer = quick ? 0.18 : 0.5;
    this.setClip(l, 'idle', 0.6);
    if (l.growlCd <= 0 && this.onScreen(l.x, 40)) {
      this.host.sound.growl();
      l.growlCd = 3;
    }
  }

  private updateLeopard(l: Leopard, dt: number, zone: WildZone): void {
    const x0 = l.x;
    const z0 = l.z;
    if (l.hitFlash > 0) l.hitFlash -= dt;
    if (l.cooldown > 0) l.cooldown -= dt;
    if (l.growlCd > 0) l.growlCd -= dt;
    if (l.state !== 'leave' || l.timer > 0) l.alpha = Math.min(1, l.alpha + dt * 2.5);

    if (zone.cutoff && l.state !== 'leave') {
      l.state = 'leave';
      l.target = null;
      l.timer = 4;
    }
    const fighting = l.state === 'alert' || l.state === 'charge' || l.state === 'pounce' || l.state === 'recover';
    // territory: anyone walking in (heroes / enemies) gets attacked (not while leaving, eating or already busy)
    if (!fighting && l.state !== 'leave' && l.state !== 'arrive' && l.state !== 'flinch' && l.cooldown <= 0) {
      const t = this.findIntruder(l);
      if (t) this.startAlert(l, t);
    }
    // the territory ring shows while someone is inside it or the leopard is fighting
    const want = (fighting || (l.state !== 'leave' && this.findIntruder(l))) ? 1 : 0;
    l.ring += (want - l.ring) * Math.min(1, dt * 4);

    switch (l.state) {
      case 'arrive': {
        this.setClip(l, 'walk', 1);
        const left = this.moveToward(l, l.homeX, l.homeZ, 80, dt);
        if (left < 6) {
          l.state = 'idle';
          l.timer = rnd(1.5, 3);
        }
        break;
      }
      case 'roam': {
        this.setClip(l, 'walk', 1);
        const left = this.moveToward(l, l.goalX, l.goalZ, 72, dt);
        if (left < 6) {
          const r = Math.random();
          l.state = r < 0.4 ? 'sit' : 'idle';
          l.timer = l.state === 'sit' ? rnd(4, 8) : rnd(1.5, 3.5);
        }
        break;
      }
      case 'idle':
      case 'sit':
        this.setClip(l, l.state === 'sit' ? 'sit' : 'idle', 1);
        l.timer -= dt;
        if (l.timer <= 0) {
          if (this.tryHunt(l)) break;
          if (Math.random() < 0.18) {
            // stretch the legs: a short sprint across the patch
            this.pickRoamGoal(l, zone);
            l.state = 'return';
          } else {
            this.pickRoamGoal(l, zone);
            l.state = 'roam';
          }
        }
        break;
      case 'alert': {
        const tp = l.target ? this.targetPos(l.target) : null;
        if (!tp || !tp.ok) {
          l.state = 'return';
          break;
        }
        l.face = Math.atan2((tp.z - l.z) / FORE, tp.x - l.x);
        this.setClip(l, 'idle', 0.6);
        l.timer -= dt;
        if (l.timer <= 0) {
          l.state = 'charge';
          l.timer = 2.2;
        }
        break;
      }
      case 'charge': {
        const tp = l.target ? this.targetPos(l.target) : null;
        l.timer -= dt;
        // leash: never chases far from home (a hunt can roam wider)
        const leash = l.target?.kind === 'deer' ? TERRITORY * 4 : TERRITORY * 1.9;
        if (!tp || !tp.ok || l.timer <= 0 || this.dist(tp.x, tp.z, l.homeX, l.homeZ) > leash) {
          l.state = 'return';
          l.target = null;
          break;
        }
        this.setClip(l, 'run', 0.9);
        const left = this.moveToward(l, tp.x - Math.sign(tp.x - l.x || 1) * 40, tp.z, l.target?.kind === 'deer' ? 380 : 330, dt);
        if (left < 120) this.startPounce(l, tp.x, tp.z);
        break;
      }
      case 'pounce': {
        this.setClip(l, 'pounce', 1);
        const t = l.anim.t;
        const dur = clipDuration('leopard', 'pounce');
        // the lunge: airborne through the middle of the clip
        if (t > 0.18 && t < 0.72) {
          l.x += l.lungeVx * dt;
          l.z = this.clampZ(l.x, l.z + l.lungeVz * dt);
        }
        if (!l.struck && t > 0.38 && t < 0.85) this.pounceStrike(l);
        if (t >= dur - 0.02) {
          l.state = 'recover';
          l.timer = 0.6;
          l.cooldown = 1.6;
        }
        break;
      }
      case 'recover':
        this.setClip(l, 'idle', 1);
        l.timer -= dt;
        if (l.timer <= 0) {
          const again = this.findIntruder(l);
          if (again && l.target?.kind !== 'deer') this.startAlert(l, again, true);
          else {
            l.state = 'return';
            l.target = null;
          }
        }
        break;
      case 'return': {
        // walk home (or sprint to a roam spot)
        const gx = l.target ? l.homeX : l.goalX;
        const gz = l.target ? l.homeZ : l.goalZ;
        const far = this.dist(l.x, l.z, gx, gz) > TERRITORY * 0.9;
        this.setClip(l, far ? 'run' : 'walk', far ? 0.85 : 1);
        const left = this.moveToward(l, gx, gz, far ? 260 : 80, dt);
        if (left < 6) {
          l.target = null;
          l.state = 'idle';
          l.timer = rnd(1, 2.5);
        }
        break;
      }
      case 'stalk': {
        const tp = l.target ? this.targetPos(l.target) : null;
        if (!tp || !tp.ok) {
          l.state = 'return';
          l.target = null;
          break;
        }
        // slow, low creep toward the deer, then the sprint
        this.setClip(l, 'walk', 0.55);
        this.moveToward(l, tp.x, tp.z, 42, dt);
        l.timer -= dt;
        if (l.timer <= 0 || this.dist(tp.x, tp.z, l.x, l.z) < 240) {
          l.state = 'charge';
          l.timer = 3.2;
          if (l.target?.kind === 'deer') this.alarmDeer(l.target.d, l.x);
        }
        break;
      }
      case 'feed':
        // sits by its catch for a while, then the catch becomes its new home patch
        this.setClip(l, 'sit', 1);
        l.timer -= dt;
        if (l.timer <= 0) {
          l.homeX = l.x;
          l.homeZ = l.z;
          l.state = 'idle';
          l.timer = 2;
        }
        break;
      case 'flinch':
        this.setClip(l, 'idle', 0);
        l.timer -= dt;
        if (l.timer <= 0) {
          if (l.hitsTaken >= 6) {
            l.state = 'leave';
            this.host.sound.snarl();
          } else {
            const t = l.target ?? this.findIntruder(l);
            if (t) this.startAlert(l, t, true);
            else l.state = 'return';
          }
        }
        break;
      case 'leave': {
        // off toward the nearest screen edge, and gone
        const cx = this.host.cameraX();
        const vw = this.host.viewW();
        const dir = l.x < cx + vw / 2 ? -1 : 1;
        this.setClip(l, l.hitsTaken >= 6 ? 'run' : 'walk', 1);
        l.x += dir * (l.hitsTaken >= 6 ? 300 : 110) * dt;
        l.timer -= dt;
        if (l.timer <= 0) l.alpha = Math.max(0, l.alpha - dt * 1.2); // still in view when a boss arrives: fade out
        break;
      }
    }
    // stay inside the stage's animal zone (never wanders into a boss arena)
    if (l.state !== 'leave') l.x = Math.max(zone.minX, Math.min(zone.maxX, l.x));
    l.z = this.clampZ(l.x, l.z);
    l.mx = (l.x - x0) / Math.max(dt, 1e-4);
    l.mz = (l.z - z0) / Math.max(dt, 1e-4);
    if (l.state === 'alert' || l.state === 'idle' || l.state === 'sit' || l.state === 'feed' || l.state === 'flinch' || l.state === 'recover') {
      l.mx = l.mz = 0;
      if (l.state !== 'alert') l.face = l.yaw;
    }
    this.steer(l, dt, l.state === 'charge' || l.state === 'alert' || l.state === 'leave');
    this.tickAnim(l, dt);
  }

  private startPounce(l: Leopard, tx: number, tz: number): void {
    l.state = 'pounce';
    l.struck = false;
    this.setClip(l, 'pounce', 1);
    l.anim.blend = 0.6; // snap into the leap
    const air = 0.54;
    const dx = tx - l.x;
    l.lungeVx = Math.max(-260, Math.min(260, dx / air));
    l.lungeVz = Math.max(-90, Math.min(90, (tz - l.z) / air));
    l.face = Math.atan2((tz - l.z) / FORE, dx);
    if (this.onScreen(l.x, 40)) this.host.sound.snarl();
  }

  /** The pounce lands: everything under the leopard's front paws gets mauled (heroes AND enemies), or a deer is caught. */
  private pounceStrike(l: Leopard): void {
    const dir: 1 | -1 = Math.cos(l.yaw) >= 0 ? 1 : -1;
    const hx = l.x + dir * 55; // front paws
    const reach = 78;
    let hit = false;
    for (const p of this.host.players()) {
      if (p.lives <= 0 || p.hp <= 0 || p.invulnTimer > 0 || p.yOffset < -95) continue;
      if ((p as { state: string }).state === 'down' || (p as { state: string }).state === 'falling') continue;
      if (Math.abs(p.x - hx) <= reach && Math.abs(p.z - l.z) <= 40) {
        this.host.damagePlayer(18, dir, p);
        this.host.spark(p.x, p.z - 120, 'MAULED!', '#ef4444');
        hit = true;
      }
    }
    for (const e of this.host.enemies()) {
      if (e.hp <= 0 || e.state === 'down' || e.state === 'falling' || this.host.isBoss(e)) continue;
      if (Math.abs(e.x - hx) <= reach && Math.abs(e.z - l.z) <= 40) {
        e.hp = Math.max(0, e.hp - 40);
        e.hitFlash = 0.22;
        e.state = 'falling';
        e.stateTimer = 0.42;
        e.vx = dir * 240;
        this.host.spark(e.x, e.z - 115, 'MAULED!', '#facc15');
        this.host.sound.hit();
        hit = true;
      }
    }
    if (l.target?.kind === 'deer') {
      const d = l.target.d;
      // the deer gets away unless the leopard lands right on it (and a little luck)
      if (d.state !== 'down' && Math.abs(d.x - hx) <= reach + 10 && Math.abs(d.z - l.z) <= 44 && Math.random() < 0.55) {
        d.state = 'down';
        d.timer = 0;
        d.roll = 0;
        this.host.sound.bark();
        l.struck = true;
        l.state = 'feed';
        l.timer = rnd(7, 11);
        l.target = null;
        return;
      }
    }
    if (hit) l.struck = true;
  }

  /** Idle leopard spots a deer nearby: start a hunt (stalk, then sprint and pounce). */
  private tryHunt(l: Leopard): boolean {
    if (Math.random() > 0.55) return false;
    let best: Deer | null = null;
    let bestD = 760;
    for (const d of this.deer) {
      if (d.state === 'down' || d.state === 'flee' || d.state === 'leave' || !this.onScreen(d.x, 60)) continue;
      const dd = this.dist(d.x, d.z, l.x, l.z);
      if (dd < bestD) {
        bestD = dd;
        best = d;
      }
    }
    if (!best || !this.onScreen(l.x, 40)) return false;
    l.state = 'stalk';
    l.target = { kind: 'deer', d: best };
    l.timer = rnd(1.2, 2.2);
    return true;
  }

  // ------------------------------------------------------------------ deer
  private alarmDeer(d: Deer, fromX: number): void {
    if (d.state === 'down' || d.state === 'alarm' || d.state === 'jump' || d.state === 'flee') return;
    d.state = 'alarm';
    d.timer = rnd(0.2, 0.4);
    d.fleeDir = d.x >= fromX ? 1 : -1;
    d.face = d.fleeDir === 1 ? 0 : Math.PI;
    if (this.onScreen(d.x, 20)) this.host.sound.bark();
  }

  private updateDeer(d: Deer, dt: number, zone: WildZone): void {
    const x0 = d.x;
    const z0 = d.z;
    if (d.hitFlash > 0) d.hitFlash -= dt;
    if (d.bellowCd > 0) d.bellowCd -= dt;
    const fading = (d.state === 'leave' && d.timer <= 0) || (d.state === 'down' && (d.timer > 14 || zone.cutoff));
    if (!fading) d.alpha = Math.min(1, d.alpha + dt * 2.5);
    if (zone.cutoff && d.state !== 'leave' && d.state !== 'flee' && d.state !== 'jump' && d.state !== 'down') {
      d.state = 'leave';
      d.walkDir = d.x < this.host.cameraX() + this.host.viewW() / 2 ? -1 : 1;
      d.timer = 4;
    }
    // shy: any hero / enemy coming close, or a leopard on the attack, sends it off
    if (d.state === 'graze' || d.state === 'walk' || d.state === 'look') {
      let threatX: number | null = null;
      for (const p of this.host.players()) {
        if (p.lives > 0 && this.dist(p.x, p.z, d.x, d.z) < 190) threatX = p.x;
      }
      for (const e of this.host.enemies()) {
        if (e.hp > 0 && e.state !== 'down' && this.dist(e.x, e.z, d.x, d.z) < 170) threatX = e.x;
      }
      for (const l of this.leopards) {
        const hunting = l.state === 'charge' || l.state === 'pounce' || (l.state === 'stalk' && this.dist(l.x, l.z, d.x, d.z) < 260);
        if (hunting && this.dist(l.x, l.z, d.x, d.z) < 360) threatX = l.x;
      }
      if (threatX !== null) this.alarmDeer(d, threatX);
    }

    switch (d.state) {
      case 'walk':
        this.setClip(d, 'walk', 1);
        d.x += d.walkDir * 46 * dt;
        d.timer -= dt;
        if ((d.walkDir === 1 && d.x > zone.maxX - 40) || (d.walkDir === -1 && d.x < zone.minX + 40)) d.walkDir = d.walkDir === 1 ? -1 : 1;
        if (d.timer <= 0) {
          const r = Math.random();
          d.state = r < 0.55 ? 'graze' : r < 0.8 ? 'look' : 'walk';
          if (d.state === 'walk') d.walkDir = Math.random() < 0.5 ? 1 : -1;
          d.timer = d.state === 'look' ? clipDuration('deer', 'look-around') : rnd(2, 5);
        }
        break;
      case 'graze':
      case 'look':
        this.setClip(d, d.state === 'look' ? 'look-around' : 'idle', 1);
        d.timer -= dt;
        if (d.state === 'graze' && d.bellowCd <= 0 && this.onScreen(d.x, -40) && Math.random() < dt * 0.12) {
          this.host.sound.bellow();
          d.bellowCd = rnd(10, 18);
        }
        if (d.timer <= 0) {
          d.state = 'walk';
          d.walkDir = Math.random() < 0.6 ? d.walkDir : d.walkDir === 1 ? -1 : 1;
          d.timer = rnd(2, 4.5);
        }
        break;
      case 'alarm':
        this.setClip(d, 'idle', 0);
        d.timer -= dt;
        if (d.timer <= 0) {
          d.state = 'jump';
          d.fleeZ = this.clampZ(d.x, d.z + rnd(-50, 50));
          this.setClip(d, 'jump', 1);
          d.anim.blend = 0.5;
        }
        break;
      case 'jump': {
        this.setClip(d, 'jump', 1);
        d.x += d.fleeDir * 300 * dt;
        d.z += (d.fleeZ - d.z) * Math.min(1, dt * 3);
        if (d.anim.t >= clipDuration('deer', 'jump') - 0.02) {
          d.state = 'flee';
          d.timer = rnd(1.6, 3);
        }
        break;
      }
      case 'flee':
        this.setClip(d, 'run', 0.95);
        d.x += d.fleeDir * 400 * dt;
        d.timer -= dt;
        // keep away from the boss arena: turn round at the edge of the animal zone
        if ((d.fleeDir === 1 && d.x > zone.maxX) || (d.fleeDir === -1 && d.x < zone.minX)) d.fleeDir = d.fleeDir === 1 ? -1 : 1;
        if (d.timer <= 0 && !zone.cutoff) {
          d.state = 'walk';
          d.walkDir = d.fleeDir;
          d.timer = rnd(1.5, 3);
        }
        break;
      case 'leave':
        this.setClip(d, 'walk', 1);
        d.x += d.walkDir * 70 * dt;
        d.timer -= dt;
        if (d.timer <= 0) d.alpha = Math.max(0, d.alpha - dt * 1.2);
        break;
      case 'flinch':
        this.setClip(d, 'idle', 0);
        d.timer -= dt;
        if (d.timer <= 0) {
          d.state = 'jump';
          d.fleeZ = this.clampZ(d.x, d.z + rnd(-40, 40));
          this.setClip(d, 'jump', 1);
          d.anim.blend = 0.5;
        }
        break;
      case 'down':
        // caught: lies on its side; it fades once the leopard has finished (or the boss fight clears the area)
        this.setClip(d, 'idle', 0);
        d.roll = Math.min(Math.PI / 2 - 0.12, d.roll + dt * 5);
        d.timer += dt;
        if (d.timer > 14 || zone.cutoff) d.alpha = Math.max(0, d.alpha - dt * 1.2);
        break;
    }
    if (d.state !== 'leave' && d.state !== 'flee' && d.state !== 'jump') d.x = Math.max(zone.minX - 200, Math.min(zone.maxX, d.x));
    d.z = this.clampZ(d.x, d.z);
    d.mx = (d.x - x0) / Math.max(dt, 1e-4);
    d.mz = (d.z - z0) / Math.max(dt, 1e-4);
    if (d.state === 'graze' || d.state === 'look' || d.state === 'alarm' || d.state === 'flinch') {
      d.mx = d.mz = 0;
      if (d.state === 'graze' || d.state === 'look') d.face = d.walkDir === 1 ? 0 : Math.PI;
    }
    if (d.state !== 'down') this.steer(d, dt, d.state === 'jump' || d.state === 'flee' || d.state === 'alarm');
    this.tickAnim(d, dt);
  }

  // ------------------------------------------------------------------ heroes hitting animals
  /** Any hero attack that reaches an animal: deer bolt, the leopard flinches and turns on the attacker. */
  hitByAttack(p: Player, reach: number, isSpecial: boolean): void {
    const zTol = 46 + (isSpecial ? 24 : 0);
    const inReach = (x: number, z: number, half: number) => {
      if (Math.abs(z - p.z) > zTol) return false;
      const dx = x - p.x;
      return isSpecial ? Math.abs(dx) <= reach + half : dx * p.facing >= -half && dx * p.facing <= reach + half;
    };
    for (const l of this.leopards) {
      if (l.state === 'leave' || l.state === 'flinch' || p.attackHitIds.has(l.id)) continue;
      if (!inReach(l.x, l.z, 70 * this.host.depthScale(l.z))) continue;
      p.attackHitIds.add(l.id);
      l.hitFlash = 0.22;
      l.hitsTaken++;
      l.state = 'flinch';
      l.timer = 0.28;
      l.target = { kind: 'player', p };
      l.cooldown = 0;
      this.host.sound.hit();
      this.host.sound.growl();
      this.host.spark(l.x, l.z - 100 * this.host.depthScale(l.z), l.hitsTaken >= 6 ? 'IT RUNS OFF!' : 'GRRR!', '#e5e7eb');
    }
    for (const d of this.deer) {
      if (d.state === 'down' || d.state === 'flinch' || p.attackHitIds.has(d.id)) continue;
      if (!inReach(d.x, d.z, 80 * this.host.depthScale(d.z))) continue;
      p.attackHitIds.add(d.id);
      d.hitFlash = 0.22;
      d.state = 'flinch';
      d.timer = 0.15;
      d.fleeDir = d.x >= p.x ? 1 : -1;
      this.host.sound.hit();
      this.host.sound.bark();
    }
  }

  // ------------------------------------------------------------------ drawing
  /** Territory rings on the ground (drawn under every character). */
  drawGround(ctx: CanvasRenderingContext2D): void {
    const cx = this.host.cameraX();
    for (const l of this.leopards) {
      if (l.ring < 0.03 || !this.onScreen(l.x, TERRITORY + 40)) continue;
      const ds = this.host.depthScale(l.z);
      const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 160);
      ctx.save();
      ctx.globalAlpha = l.ring * l.alpha * 0.55 * pulse;
      ctx.strokeStyle = l.state === 'charge' || l.state === 'pounce' ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -performance.now() / 40;
      ctx.beginPath();
      ctx.ellipse(l.x - cx, l.z, TERRITORY * ds, TERRITORY * FORE * ds, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** depth-sorted drawables for the engine's main pass */
  drawables(): Array<{ z: number; draw: () => void }> {
    const out: Array<{ z: number; draw: () => void }> = [];
    for (const l of this.leopards) if (this.onScreen(l.x, 320)) out.push({ z: l.z, draw: () => this.drawBody(l, 'leopard') });
    for (const d of this.deer) if (this.onScreen(d.x, 340)) out.push({ z: d.z, draw: () => this.drawBody(d, 'deer') });
    return out;
  }

  private ctx: CanvasRenderingContext2D | null = null;
  setContext(ctx: CanvasRenderingContext2D): void {
    this.ctx = ctx;
  }

  private drawBody(b: Body, species: Species): void {
    if (!this.ctx || b.alpha <= 0) return;
    const ds = this.host.depthScale(b.z);
    const sx = b.x - this.host.cameraX();
    const lt = this.host.laneTop();
    const depthT = Math.max(0, Math.min(1, (b.z - lt) / Math.max(1, this.host.laneBottom() - lt)));
    const vw = this.host.viewW();
    drawWild3D(this.ctx, {
      id: b.id,
      species,
      screenX: sx,
      groundY: b.z,
      pxPerM: PX_PER_M * ds,
      clip: b.anim.clip as LeopardClip & DeerClip,
      time: b.anim.t,
      prevClip: b.anim.prev,
      prevTime: b.anim.prevT,
      blend: b.anim.blend,
      yaw: b.yaw,
      pitch: -this.host.slope(b.x) * Math.cos(b.yaw),
      roll: b.roll,
      azimuth: -((sx - vw / 2) / vw) * 0.55,
      elevation: ((9 + 10 * depthT) * Math.PI) / 180,
      flash: b.hitFlash,
      tint: b.hitFlash > 0 && b.hitFlash <= 0.11,
      alpha: b.alpha,
    });
  }
}
