/**
 * Live 3D wildlife (wildlife3d.ts draws them; this file is their behaviour):
 * - True Final Stage (Himalayas): a territorial snow leopard and shy red deer stags (they replaced the street rhinos)
 * - Stage 4 (Chitwan): wild boar, striped hyena, jaguar and grizzly bear, each with its own territory circle
 *   (the bears start locked up in circus wagons, bearCages.ts, and only join in once the heroes let them out)
 * Every predator runs the same territorial brain with its own numbers (PRED below): its circle, speeds, which clips
 * it rests / warns / attacks with, how hard it hits and how many hits drive it off (boar / hyena can be killed).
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
import { clipDuration, drawWild3D, warmSpecies, wildModelReady, type DeerClip, type LeopardClip, type Species, type WildClip } from './wildlife3d';

/** lane depth px per ground px (the floor is foreshortened): ground distance = hypot(dx, dz / FORE) */
const FORE = 0.42;
export type PredSpecies = 'leopard' | 'jaguar' | 'boar' | 'hyena' | 'bear';
interface PredDef {
  territory: number;
  walk: number;
  /** chase speed (px/s) */
  run: number;
  /** resting clips: [standing idle, the settled one (sit / lie down / sniff ...)] */
  rest: [WildClip, WildClip];
  /** the warning before it attacks (a fair tell): clip, playback rate, seconds */
  alert: { clip: WildClip; rate: number; time: number };
  /** pounce: the clip's leap carries it (air / strike windows in game seconds); ram: a straight dash through the target */
  attack:
    | { kind: 'pounce'; clip: WildClip; rate: number; air: [number, number]; strike: [number, number]; range: number }
    | { kind: 'ram'; speed: number; time: number; range: number }
    /** paw maul: rears up on its hind legs pawing the air, then slams down with a raking forepaw strike (and a second,
     *  quicker swipe); hind-quarter distance (m) keeps the hind feet planted while it rears */
    | { kind: 'maul'; range: number; hind: number };
  damage: number;
  /** hits that drive it off (or kill it, when it has a death clip) */
  hits: number;
  death?: WildClip;
  word: string;
  /** half body length for hero hits (px at depth 1) */
  body: number;
  /** drawn size vs. life size (the snow leopard 1.5x) */
  size: number;
}
const PRED: Record<PredSpecies, PredDef> = {
  leopard: { territory: 250, walk: 72, run: 330, rest: ['idle', 'sit'], alert: { clip: 'idle', rate: 0.6, time: 0.5 }, attack: { kind: 'maul', range: 150, hind: 0.5 }, damage: 18, hits: 6, word: 'MAULED!', body: 100, size: 1.5 },
  jaguar: { territory: 340, walk: 70, run: 340, rest: ['idle', 'lie-down'], alert: { clip: 'idle', rate: 0.6, time: 0.5 }, attack: { kind: 'maul', range: 150, hind: 0.5 }, damage: 20, hits: 6, word: 'MAULED!', body: 95, size: 1.35 },
  boar: { territory: 300, walk: 60, run: 300, rest: ['idle', 'sniff'], alert: { clip: 'idle', rate: 1.6, time: 0.55 }, attack: { kind: 'ram', speed: 620, time: 0.55, range: 180 }, damage: 16, hits: 5, death: 'death', word: 'GORED!', body: 74, size: 1.35 },
  hyena: { territory: 310, walk: 66, run: 320, rest: ['idle', 'alert'], alert: { clip: 'alert', rate: 1.2, time: 0.6 }, attack: { kind: 'ram', speed: 580, time: 0.48, range: 160 }, damage: 12, hits: 4, death: 'death', word: 'BITTEN!', body: 73, size: 1.45 },
  bear: { territory: 380, walk: 58, run: 280, rest: ['idle', 'lie-down'], alert: { clip: 'roar', rate: 1, time: 1.15 }, attack: { kind: 'maul', range: 175, hind: 0.6 }, damage: 26, hits: 18, word: 'MAULED!', body: 128, size: 1.5 },
};
/** px per metre at depth scale 1 (heroes are ~1.75 m) */
const PX_PER_M = 66;
/** draw the dashed territory circles under predators (off: the territories are invisible) */
const SHOW_TERRITORY_RINGS = false;
const FADE = 0.22;
/** seconds a predator may spend on screen: then, unless beaten, it gives up and runs off the left of the screen */
export const ANIMAL_ON_SCREEN_MAX = 10;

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
  /** set once it is leaving for good: the screen side it runs out of (never fades out in view) */
  exitDir?: 1 | -1;
  /** a mid-boss drove it off: it is bolting off screen */
  shelled?: boolean;
  /** rearing up 0..1 (paw maul: nose-up pitch, hind feet kept planted) and the slam-down dip (negative) */
  rear?: number;
  /** height above the ground (m) while it jumps down out of its wagon */
  drop?: number;
  /** seconds it has spent on screen (see ANIMAL_ON_SCREEN_MAX) */
  shown?: number;
  /** last frame's motion, for steering */
  mx: number;
  mz: number;
}

type LeopardState = 'arrive' | 'freed' | 'roam' | 'prowl' | 'idle' | 'sit' | 'alert' | 'maul' | 'charge' | 'pounce' | 'ram' | 'recover' | 'return' | 'stalk' | 'hunt' | 'feed' | 'flinch' | 'leave' | 'dead';
type Target = { kind: 'player'; p: Player } | { kind: 'enemy'; e: Enemy } | { kind: 'deer'; d: Deer };

/** any territorial predator (the snow leopard was the first) */
interface Leopard extends Body {
  sp: PredSpecies;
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

type DeerState = 'graze' | 'walk' | 'look' | 'shy' | 'alarm' | 'jump' | 'flee' | 'leave' | 'down' | 'flinch';
interface Deer extends Body {
  state: DeerState;
  /** flee direction (+1 / -1) and how long to keep running */
  fleeDir: 1 | -1;
  fleeZ: number;
  walkDir: 1 | -1;
  bellowCd: number;
  /** shy: the hero / enemy it is easing away from, and the lane it is drifting to */
  shyFrom?: { x: number; z: number } | null;
  shyZ?: number;
  /** struck by a hero: once the bolt is over it runs off screen instead of settling back */
  spooked?: boolean;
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
  sound: { growl(sp: PredSpecies): void; snarl(sp: PredSpecies): void; bark(): void; bellow(): void; hit(): void; /** an animal's bite / claw landing: the legacy hit effect */ bite(): void };
}

export interface WildZone {
  /** animals may spawn right now */
  open: boolean;
  /** a boss is near / fighting: everything leaves and nothing comes back */
  cutoff: boolean;
  /** world x range animals may roam in */
  minX: number;
  maxX: number;
  /** a robot / machine mini-boss is out: it deals with any predator still around (x of the machine), which bolts away */
  shellFrom?: { x: number; blast(x: number, z: number): void };
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Wildlife {
  private leopards: Leopard[] = [];
  private deer: Deer[] = [];
  private nextDeerCam = 0;
  private nextLeopardCam = 0;
  private seq = 0;
  /** which predators this stage has, how many at once, and whether deer graze here */
  /** per-enemy maul cooldown (performance.now() ms) */
  private maulCd = new WeakMap<object, number>();
  /** claw-rake marks left in the air by a paw maul */
  private slashes: Array<{ x: number; z: number; h: number; dir: 1 | -1; t: number; flip: boolean }> = [];
  private predKinds: PredSpecies[] = ['leopard'];
  private maxPred = 1;
  private preyOn = true;

  constructor(private host: WildHost) {}

  reset(cameraX: number, stage = 5): void {
    this.leopards = [];
    this.deer = [];
    this.slashes = [];
    this.nextDeerCam = cameraX + 60;
    this.nextLeopardCam = cameraX + 420;
    if (stage === 4) {
      this.predKinds = ['boar', 'hyena', 'jaguar'];
      this.maxPred = 2;
      this.preyOn = false;
    } else {
      this.predKinds = ['leopard'];
      this.maxPred = 1;
      this.preyOn = true;
    }
  }

  private def(l: Leopard): PredDef {
    return PRED[l.sp];
  }

  get active(): boolean {
    return this.leopards.length > 0 || this.deer.length > 0;
  }

  preload(): void {
    // load and warm them at stage start, so the first one to run in never hitches
    warmSpecies(this.preyOn ? [...this.predKinds, 'deer'] : [...this.predKinds]);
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
    if (this.preyOn && wildModelReady('deer') && cx >= this.nextDeerCam && this.deer.filter((d) => d.state !== 'down').length < 3) {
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
    // predators: the leopard one at a time every ~1300-2300 px (80% of the time); Chitwan's four up to two at a
    // time, every ~900-1600 px (85%): each pads in from the edge to its spot
    const ready = this.predKinds.filter((k) => wildModelReady(k) && !this.leopards.some((l) => l.sp === k));
    if (ready.length && cx >= this.nextLeopardCam && this.leopards.filter((l) => l.state !== 'leave' && l.state !== 'dead').length < this.maxPred) {
      const sp = ready[Math.floor(Math.random() * ready.length)];
      if (Math.random() < (this.maxPred > 1 ? 0.85 : 0.8)) {
        const homeX = Math.min(zone.maxX - 60, cx + vw * rnd(0.62, 0.85));
        if (homeX > zone.minX + 60 && homeX > cx + vw * 0.4) {
          const w = this.host.walkable(homeX);
          const homeZ = rnd(w.minY + 40, w.maxY - 30);
          const x = cx + vw + 160;
          const b = this.newBody(sp, x, this.clampZ(x, homeZ), 'walk', Math.PI);
          this.leopards.push({
            ...b,
            sp,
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
      this.nextLeopardCam = cx + (this.maxPred > 1 ? rnd(900, 1600) : rnd(1300, 2300));
    }
  }

  /** A bear breaks out of its wagon (its floor `floor` metres up): it leaps down, roars, and then nobody is safe. */
  release(sp: PredSpecies, x: number, z: number, yaw: number, floor: number): void {
    const b = this.newBody(sp, x, z, 'run', yaw);
    const goalZ = this.clampZ(x, z + 58);
    this.leopards.push({
      ...b,
      sp,
      state: 'freed',
      drop: floor,
      homeX: x,
      homeZ: goalZ,
      goalX: x,
      goalZ,
      target: null,
      cooldown: 0,
      hitsTaken: 0,
      lungeVx: floor,
      lungeVz: goalZ - z,
      struck: false,
      ring: 0,
      growlCd: 0,
    });
  }

  // ------------------------------------------------------------------ update
  update(dt: number, zone: WildZone): void {
    if (!zone.cutoff) this.spawn(zone);
    for (const l of this.leopards) this.updateLeopard(l, dt, zone);
    for (const d of this.deer) this.updateDeer(d, dt, zone);
    for (const s of this.slashes) s.t += dt;
    this.slashes = this.slashes.filter((s) => s.t < 0.32);
    const cx = this.host.cameraX();
    const vw = this.host.viewW();
    // gone: faded out, left the screen, or far behind / ahead of the camera
    const far = (b: Body) => b.x < cx - 700 || b.x > cx + vw + 900;
    this.leopards = this.leopards.filter((l) => !(far(l) || (l.state === 'dead' && l.alpha <= 0) || (l.state === 'leave' && !this.onScreen(l.x, 240))));
    this.deer = this.deer.filter(
      (d) =>
        !(
          far(d) ||
          ((d.state === 'leave' || d.state === 'down') && d.alpha <= 0) ||
          (d.state === 'leave' && !this.onScreen(d.x, 260)) ||
          (d.state === 'flee' && !this.onScreen(d.x, 260) && (d.spooked || Math.abs(d.x - (cx + vw / 2)) > vw))
        )
    );
  }

  /** nearest hero / enemy inside the leopard's territory (the circle around it) that it may chase (within its leash
   *  of home: otherwise it would growl and give up over and over) */
  private findIntruder(l: Leopard): Target | null {
    let best: Target | null = null;
    let bestD = this.def(l).territory;
    // (no leash while it is coming in or hunting: whatever steps into its circle gets attacked)
    const leash = l.state === 'arrive' || l.state === 'prowl' ? Infinity : this.def(l).territory * 1.7;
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
    const r = this.def(l).territory * rnd(0.15, 0.6);
    const x = Math.max(zone.minX + 40, Math.min(zone.maxX - 40, l.homeX + Math.cos(a) * r));
    l.goalX = x;
    l.goalZ = this.clampZ(x, l.homeZ + Math.sin(a) * r * FORE);
  }

  /** Hunting: the nearest hero / enemy it can sense (about three territories away, inside the animal zone). */
  private findPrey(l: Leopard, zone: WildZone): Target | null {
    // it senses anything on screen (or about three territories away, if that is further)
    const scent = Math.max(this.def(l).territory * 3, this.host.viewW() * 1.15);
    let best: Target | null = null;
    let bestD = scent;
    const inZone = (x: number) => x > zone.minX - 60 && x < zone.maxX + 160;
    for (const p of this.host.players()) {
      if (p.lives <= 0 || p.hp <= 0 || !inZone(p.x)) continue;
      const d = this.dist(p.x, p.z, l.x, l.z);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'player', p };
      }
    }
    for (const e of this.host.enemies()) {
      if (e.hp <= 0 || e.state === 'down' || this.host.isBoss(e) || !inZone(e.x)) continue;
      const d = this.dist(e.x, e.z, l.x, l.z);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'enemy', e };
      }
    }
    return best;
  }

  /** Off to hunt something it senses (true), or nothing around (false). */
  private tryProwl(l: Leopard, zone: WildZone): boolean {
    const t = this.findPrey(l, zone);
    if (!t) return false;
    l.state = 'prowl';
    l.target = t;
    return true;
  }

  private startAlert(l: Leopard, t: Target, quick = false): void {
    l.state = 'alert';
    l.target = t;
    const a = this.def(l).alert;
    // aggressive: the growl / roar is the only tell, the charge follows at once
    l.timer = quick ? 0.04 : 0.12;
    this.setClip(l, a.clip, a.rate);
    if (l.growlCd <= 0 && this.onScreen(l.x, 40)) {
      this.host.sound.growl(l.sp);
      l.growlCd = 3;
    }
  }

  private updateLeopard(l: Leopard, dt: number, zone: WildZone): void {
    const x0 = l.x;
    const z0 = l.z;
    if (l.hitFlash > 0) l.hitFlash -= dt;
    if (l.cooldown > 0) l.cooldown -= dt;
    if (l.growlCd > 0) l.growlCd -= dt;
    if (l.state !== 'dead' || l.timer > 0) l.alpha = Math.min(1, l.alpha + dt * 2.5);

    if (zone.shellFrom && !l.shelled && l.state !== 'dead' && l.alpha > 0.5 && this.onScreen(l.x, 0)) {
      // the mini-boss deals with it first: a shell lands right by it and it runs for its life, away from the machine
      l.shelled = true;
      zone.shellFrom.blast(l.x + (Math.random() - 0.5) * 50, l.z);
      l.hitFlash = 0.3;
      l.state = 'leave';
      l.target = null;
      l.timer = 4;
      l.exitDir = l.x >= zone.shellFrom.x ? 1 : -1;
      this.host.sound.growl(l.sp);
    }
    // ten seconds on screen and it has had enough: it runs off the left (never in the middle of a strike)
    if (l.state !== 'leave' && l.state !== 'dead' && this.onScreen(l.x, -40)) {
      l.shown = (l.shown ?? 0) + dt;
      const striking = l.state === 'pounce' || l.state === 'maul' || l.state === 'ram' || l.state === 'freed';
      if (l.shown >= ANIMAL_ON_SCREEN_MAX && !striking) {
        l.state = 'leave';
        l.target = null;
        l.timer = 4;
        l.exitDir = -1;
        this.host.sound.snarl(l.sp);
      }
    }
    if (zone.cutoff && l.state !== 'leave' && l.state !== 'dead') {
      l.state = 'leave';
      l.target = null;
      l.timer = 4;
    }
    if (l.state === 'leave' && !l.exitDir) l.exitDir = this.nearSide(l.x);
    if (l.drop && l.state !== 'freed') l.drop = Math.max(0, l.drop - dt * 6);
    const def = this.def(l);
    const fighting = l.state === 'freed' || l.state === 'alert' || l.state === 'charge' || l.state === 'pounce' || l.state === 'ram' || l.state === 'maul' || l.state === 'recover';
    if (l.state !== 'maul' && l.rear) l.rear *= Math.max(0, 1 - dt * 10);
    // territory: anyone walking in (heroes / enemies) gets attacked (not while leaving, eating or already busy)
    // (arriving ones too: it attacks the moment it comes in, never strolls to a spot first)
    if (!fighting && l.state !== 'leave' && l.state !== 'dead' && l.state !== 'flinch' && l.cooldown <= 0) {
      const t = this.findIntruder(l);
      if (t) this.startAlert(l, t);
    }
    // the territory ring shows while someone is inside it or the leopard is fighting
    const want = l.state !== 'dead' && (fighting || (l.state !== 'leave' && this.findIntruder(l))) ? 1 : 0;
    l.ring += (want - l.ring) * Math.min(1, dt * 4);

    switch (l.state) {
      case 'freed': {
        // the leap down out of the wagon (0.5 s), then a long roar: a fair warning to get clear
        l.timer += dt;
        const u = Math.min(1, l.timer / 0.5);
        l.drop = Math.max(0, l.lungeVx * (1 - u * u) + Math.sin(u * Math.PI) * 0.3);
        l.z = l.goalZ - l.lungeVz * (1 - u);
        if (u < 1) this.setClip(l, 'run', 0.9);
        else {
          l.drop = 0;
          this.setClip(l, def.alert.clip, def.alert.rate);
          if (l.growlCd <= 0) {
            this.host.sound.growl(l.sp);
            l.growlCd = 3;
          }
        }
        if (l.timer >= 0.5 + def.alert.time) {
          l.lungeVx = l.lungeVz = 0;
          l.state = 'idle';
          l.timer = 0.2;
        }
        break;
      }
      case 'arrive': {
        if (this.tryProwl(l, zone)) break;
        this.setClip(l, 'walk', 1);
        const left = this.moveToward(l, l.homeX, l.homeZ, 80, dt);
        if (left < 6) {
          l.state = 'idle';
          l.timer = rnd(1.5, 3);
        }
        break;
      }
      case 'roam': {
        // patrolling its patch (nothing to hunt in range): a purposeful prowl, only brief pauses to look around
        if (this.tryProwl(l, zone)) break;
        this.setClip(l, 'walk', 1.15);
        const left = this.moveToward(l, l.goalX, l.goalZ, def.walk * 1.25, dt);
        if (left < 6) {
          l.state = Math.random() < 0.06 ? 'sit' : 'idle';
          l.timer = l.state === 'sit' ? rnd(1.5, 3) : rnd(0.4, 1.1);
        }
        break;
      }
      case 'prowl': {
        // hunting: low, quick stalk straight at what it senses; the territory check above springs the attack the
        // moment the prey is inside its circle (its home moves with it, inside the animal zone)
        const tp = l.target ? this.targetPos(l.target) : null;
        if (!tp || !tp.ok || this.dist(tp.x, tp.z, l.x, l.z) > Math.max(def.territory * 3.6, this.host.viewW() * 1.4)) {
          l.target = null;
          if (!this.tryProwl(l, zone)) {
            this.pickRoamGoal(l, zone);
            l.state = 'roam';
          }
          break;
        }
        // far off it lopes in at a run, then drops to a quick stalk for the last stretch
        const farOff = this.dist(tp.x, tp.z, l.x, l.z) > def.territory * 1.5;
        this.setClip(l, farOff ? 'run' : 'walk', farOff ? 0.75 : 1.35);
        const gx = Math.max(zone.minX + 20, Math.min(zone.maxX + 120, tp.x));
        this.moveToward(l, gx, tp.z, farOff ? def.run * 0.7 : def.walk * 1.8, dt);
        l.homeX = l.x;
        l.homeZ = l.z;
        break;
      }
      case 'idle':
      case 'sit':
        this.setClip(l, l.state === 'sit' ? def.rest[1] : def.rest[0], 1);
        l.timer -= dt;
        if (this.tryProwl(l, zone)) break;
        if (l.timer <= 0) {
          if (this.preyOn && this.tryHunt(l)) break;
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
        const leash = l.target?.kind === 'deer' ? def.territory * 4 : def.territory * 1.9;
        if (!tp || !tp.ok || l.timer <= 0 || this.dist(tp.x, tp.z, l.homeX, l.homeZ) > leash) {
          l.state = 'return';
          l.target = null;
          break;
        }
        this.setClip(l, 'run', 0.9);
        const left = this.moveToward(l, tp.x - Math.sign(tp.x - l.x || 1) * 40, tp.z, l.target?.kind === 'deer' ? def.run + 50 : def.run, dt);
        if (left < def.attack.range) this.startPounce(l, tp.x, tp.z);
        break;
      }
      case 'ram': {
        // straight dash through where the target stood: dodge sideways (up / down the lane) or jump it
        if (def.attack.kind !== 'ram') break;
        this.setClip(l, 'run', 1.25);
        l.x += l.lungeVx * dt;
        l.z = this.clampZ(l.x, l.z + l.lungeVz * dt);
        l.timer -= dt;
        if (!l.struck) this.pounceStrike(l);
        if (l.timer <= 0) {
          l.state = 'recover';
          l.timer = 0.35;
          l.cooldown = 0.45;
        }
        break;
      }
      case 'maul': {
        // the paw maul (0.95 s): rear up pawing the air -> slam down raking with the forepaw -> a second, quicker
        // swipe -> settle; it lunges a little on each strike
        if (def.attack.kind !== 'maul') break;
        l.timer += dt;
        const t = l.timer;
        const ease = (a: number, b: number) => {
          const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
          return u * u * (3 - 2 * u);
        };
        let push = 0;
        if (t < 0.3) {
          // rearing: hind feet planted, forepaws raised and pawing (a held run-cycle frame with a little flutter)
          l.rear = ease(0, 0.3);
          this.setClip(l, 'run', 0);
          l.anim.t = 0.235 + Math.sin(t * 26) * 0.025;
          push = 40;
        } else if (t < 0.46) {
          // the slam: nose comes down hard, forepaws raking forward
          l.rear = 1 - 1.25 * ease(0.3, 0.42);
          this.setClip(l, 'run', 1.6);
          push = 420;
          if (t - dt < 0.36 && t >= 0.36) this.addSlash(l, false);
          if (!l.struck && t > 0.34) this.pounceStrike(l);
        } else if (t < 0.7) {
          // the second swipe: a quick half-rear and rake
          l.rear = -0.25 + 0.7 * Math.sin(Math.PI * ease(0.46, 0.7));
          this.setClip(l, 'run', 1.2);
          push = t > 0.58 ? 260 : 30;
          if (t - dt < 0.6 && t >= 0.6) {
            this.addSlash(l, true);
            if (this.onScreen(l.x, 40)) this.host.sound.snarl(l.sp);
          }
          if (!l.struck && t > 0.58) this.pounceStrike(l);
        } else {
          l.rear = (l.rear ?? 0) * Math.max(0, 1 - dt * 10);
          this.setClip(l, def.rest[0], 1);
        }
        l.x += l.lungeVx * push * dt;
        l.z = this.clampZ(l.x, l.z + l.lungeVz * push * dt);
        if (t >= 0.95) {
          l.rear = 0;
          l.state = 'recover';
          l.timer = 0.3;
          l.cooldown = 0.45;
        }
        break;
      }
      case 'pounce': {
        if (def.attack.kind !== 'pounce') break;
        const at = def.attack;
        this.setClip(l, at.clip, at.rate);
        // game seconds into the leap
        const t = l.anim.t / at.rate;
        const dur = clipDuration(l.sp, at.clip) / at.rate;
        // the lunge: airborne through the middle of the clip
        if (t > at.air[0] && t < at.air[1]) {
          l.x += l.lungeVx * dt;
          l.z = this.clampZ(l.x, l.z + l.lungeVz * dt);
        }
        if (!l.struck && t > at.strike[0] && t < at.strike[1]) this.pounceStrike(l);
        if (t >= dur - 0.02) {
          l.state = 'recover';
          l.timer = 0.3;
          l.cooldown = 0.45;
        }
        break;
      }
      case 'recover':
        this.setClip(l, def.rest[0], 1);
        l.timer -= dt;
        if (l.timer <= 0) {
          const again = this.findIntruder(l);
          if (again && l.target?.kind !== 'deer') this.startAlert(l, again, true);
          else if (l.target?.kind !== 'deer' && this.tryProwl(l, zone)) {
            // straight back on the hunt
          } else {
            l.state = 'return';
            l.target = null;
          }
        }
        break;
      case 'return': {
        if (!l.target && this.tryProwl(l, zone)) break;
        // walk home (or sprint to a roam spot)
        const gx = l.target ? l.homeX : l.goalX;
        const gz = l.target ? l.homeZ : l.goalZ;
        const far = this.dist(l.x, l.z, gx, gz) > def.territory * 0.9;
        this.setClip(l, far ? 'run' : 'walk', far ? 0.85 : 1);
        const left = this.moveToward(l, gx, gz, far ? def.run * 0.8 : def.walk * 1.1, dt);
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
        this.setClip(l, def.rest[1], 1);
        l.timer -= dt;
        if (l.timer <= 0) {
          l.homeX = l.x;
          l.homeZ = l.z;
          l.state = 'idle';
          l.timer = 2;
        }
        break;
      case 'flinch':
        this.setClip(l, def.rest[0], 0);
        l.timer -= dt;
        if (l.timer <= 0) {
          if (l.hitsTaken >= def.hits && def.death) {
            l.state = 'dead';
            l.timer = 3;
            this.setClip(l, def.death, 1);
            this.host.sound.snarl(l.sp);
          } else if (l.hitsTaken >= def.hits) {
            l.state = 'leave';
            this.host.sound.snarl(l.sp);
          } else {
            const t = l.target ?? this.findIntruder(l);
            if (t) this.startAlert(l, t, true);
            else l.state = 'return';
          }
        }
        break;
      case 'leave': {
        // off toward the nearest screen edge, and gone
        // (the side is fixed when it starts leaving, so the moving camera never turns it round; it stays fully
        // visible and is removed once it is off screen)
        const dir = l.exitDir ?? this.nearSide(l.x);
        this.setClip(l, 'run', l.shelled ? 1.3 : 1);
        l.x += dir * def.run * (l.shelled ? 1.35 : 0.9) * dt;
        l.z = this.clampZ(l.x, l.z);
        break;
      }
      case 'dead':
        // beaten for good (boar / hyena): the death clip, then it fades into the grass
        if (def.death) this.setClip(l, def.death, 1);
        l.timer -= dt;
        if (l.timer <= 0) l.alpha = Math.max(0, l.alpha - dt * 1.2);
        break;
    }
    // stay inside the stage's animal zone (never wanders into a boss arena)
    if (l.state !== 'leave') l.x = Math.max(zone.minX, Math.min(zone.maxX, l.x));
    l.z = this.clampZ(l.x, l.z);
    l.mx = (l.x - x0) / Math.max(dt, 1e-4);
    l.mz = (l.z - z0) / Math.max(dt, 1e-4);
    if (l.state === 'freed' || l.state === 'alert' || l.state === 'idle' || l.state === 'sit' || l.state === 'feed' || l.state === 'flinch' || l.state === 'recover' || l.state === 'dead') {
      l.mx = l.mz = 0;
      if (l.state !== 'alert') l.face = l.yaw;
    }
    if (l.state !== 'dead') this.steer(l, dt, l.state === 'charge' || l.state === 'ram' || l.state === 'alert' || l.state === 'leave');
    this.tickAnim(l, dt);
  }

  /** The attack itself: a pounce (the clip's leap, moved to land on the target) or a ram (a dash through its spot). */
  private startPounce(l: Leopard, tx: number, tz: number): void {
    const at = this.def(l).attack;
    l.struck = false;
    const dx = tx - l.x;
    const dzg = (tz - l.z) / FORE;
    l.face = Math.atan2(dzg, dx);
    if (at.kind === 'maul') {
      l.state = 'maul';
      l.timer = 0;
      l.rear = 0;
      l.lungeVx = Math.cos(l.face);
      l.lungeVz = Math.sin(l.face) * FORE;
    } else if (at.kind === 'pounce') {
      l.state = 'pounce';
      this.setClip(l, at.clip, at.rate);
      l.anim.blend = 0.6; // snap into the leap
      const air = at.air[1] - at.air[0];
      l.lungeVx = Math.max(-420, Math.min(420, dx / air));
      l.lungeVz = Math.max(-90, Math.min(90, (tz - l.z) / air));
    } else {
      // ram: aim through the target and a bit past it, at a fixed speed (a readable straight line)
      l.state = 'ram';
      l.timer = at.time;
      const d = Math.max(1, Math.hypot(dx, dzg));
      l.lungeVx = (dx / d) * at.speed;
      l.lungeVz = (dzg / d) * at.speed * FORE;
    }
    if (this.onScreen(l.x, 40)) this.host.sound.snarl(l.sp);
  }

  /** The pounce lands: everything under the leopard's front paws gets mauled (heroes AND enemies), or a deer is caught. */
  private pounceStrike(l: Leopard): void {
    const def = this.def(l);
    const dir: 1 | -1 = Math.cos(l.yaw) >= 0 ? 1 : -1;
    const hx = l.x + Math.cos(l.yaw) * def.body * 0.8; // front paws / tusks / jaws, along its real heading
    const hz = l.z + Math.sin(l.yaw) * def.body * 0.8 * FORE;
    const reach = (def.attack.kind === 'ram' ? 64 : 78) * Math.max(1, def.size * 0.8);
    let hit = false;
    for (const p of this.host.players()) {
      if (p.lives <= 0 || p.hp <= 0 || p.invulnTimer > 0 || p.yOffset < -95) continue;
      if ((p as { state: string }).state === 'down' || (p as { state: string }).state === 'falling') continue;
      if (Math.abs(p.x - hx) <= reach && Math.abs(p.z - hz) <= 40 * Math.max(1, def.size * 0.75)) {
        this.host.damagePlayer(def.damage, dir, p);
        this.host.spark(p.x, p.z - 120, def.word, '#ef4444');
        hit = true;
      }
    }
    for (const e of this.host.enemies()) {
      if (e.hp <= 0 || e.state === 'down' || e.state === 'falling' || this.host.isBoss(e)) continue;
      if (Math.abs(e.x - hx) <= reach && Math.abs(e.z - hz) <= 40 * Math.max(1, def.size * 0.75)) {
        // a non-boss takes four mauls to go down (a quarter of its full health each, never one-shot), and the same
        // enemy can't be mauled again for a second; only the killing maul throws it to the ground, the others make it
        // stagger
        const now = performance.now();
        if ((this.maulCd.get(e) ?? 0) > now) continue;
        this.maulCd.set(e, now + 1100);
        e.hp = Math.max(0, e.hp - Math.min(Math.round(def.damage * 2.2), Math.ceil((e.maxHp || e.hp) / 4)));
        e.hitFlash = 0.22;
        if (e.hp <= 0) {
          e.state = 'falling';
          e.stateTimer = 0.42;
          e.vx = dir * 240;
        } else {
          e.state = 'hurt';
          e.stateTimer = 0.32;
          e.animTime = 0;
          e.vx = 0;
          e.x += dir * 18;
        }
        this.host.spark(e.x, e.z - 115, def.word, '#facc15');
        this.host.sound.bite();
        hit = true;
      }
    }
    if (l.target?.kind === 'deer') {
      const d = l.target.d;
      // the deer gets away unless the leopard lands right on it (and a little luck)
      if (d.state !== 'down' && Math.abs(d.x - hx) <= reach + 10 && Math.abs(d.z - hz) <= 44 && Math.random() < 0.55) {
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
  /** claw marks raked through the air in front of a mauling cat */
  private addSlash(l: Leopard, flip: boolean): void {
    const dir: 1 | -1 = Math.cos(l.yaw) >= 0 ? 1 : -1;
    const def = this.def(l);
    this.slashes.push({ x: l.x + dir * def.body * 1.25, z: l.z + 2, h: def.body * 0.72, dir, t: 0, flip });
    this.host.sound.bite();
  }

  /** the screen side (-1 left / +1 right) nearer to x: where a frightened / beaten animal runs off */
  private nearSide(x: number): 1 | -1 {
    return x < this.host.cameraX() + this.host.viewW() / 2 ? -1 : 1;
  }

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
    const fading = d.state === 'down' && (d.timer > 14 || zone.cutoff);
    if (!fading) d.alpha = Math.min(1, d.alpha + dt * 2.5);
    if (zone.cutoff && d.state !== 'leave' && d.state !== 'flee' && d.state !== 'jump' && d.state !== 'down') {
      d.state = 'leave';
      d.walkDir = this.nearSide(d.x);
      d.timer = 4;
    }
    // shy (like the old street rhinos): a hero / enemy coming near makes it ease away to the open side and lane; one
    // right on top of it, or a hunting leopard, makes it bolt
    if (d.state === 'graze' || d.state === 'walk' || d.state === 'look' || d.state === 'shy') {
      let near: { x: number; z: number } | null = null;
      let nearD = Infinity;
      let boltX: number | null = null;
      const consider = (x: number, z: number, shyR: number) => {
        const dd = this.dist(x, z, d.x, d.z);
        if (dd < nearD && dd < shyR) {
          nearD = dd;
          near = { x, z };
        }
        if (dd < 95) boltX = x;
      };
      for (const p of this.host.players()) if (p.lives > 0) consider(p.x, p.z, 280);
      for (const e of this.host.enemies()) if (e.hp > 0 && e.state !== 'down') consider(e.x, e.z, 230);
      for (const l of this.leopards) {
        const hunting = l.state === 'charge' || l.state === 'pounce' || (l.state === 'stalk' && this.dist(l.x, l.z, d.x, d.z) < 260);
        if (hunting && this.dist(l.x, l.z, d.x, d.z) < 360) boltX = l.x;
      }
      if (boltX !== null) this.alarmDeer(d, boltX);
      else if (near) {
        const n: { x: number; z: number } = near;
        if (d.state !== 'shy') {
          d.state = 'shy';
          d.walkDir = d.x >= n.x ? 1 : -1;
          // drift toward whichever side of the lane has more room away from the intruder
          const lt = this.host.laneTop();
          const lb = this.host.laneBottom();
          d.shyZ = n.z - lt > lb - n.z ? Math.max(lt + 14, n.z - 70) : Math.min(lb - 12, n.z + 70);
        }
        d.shyFrom = n;
        d.timer = 1.2;
      }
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
      case 'shy': {
        // easing away: a brisk walk / trot away from the intruder, curving to the open lane; pushed to the edge of the
        // animal zone it leaves for good (never turns back through the hero)
        const from = d.shyFrom;
        const closeness = from ? Math.max(0, 1 - this.dist(from.x, from.z, d.x, d.z) / 280) : 0;
        const speed = 70 + 120 * closeness;
        this.setClip(d, speed > 120 ? 'run' : 'walk', speed > 120 ? 0.55 : 1.25);
        d.x += d.walkDir * speed * dt;
        if (d.shyZ !== undefined) d.z += Math.max(-60, Math.min(60, (d.shyZ - d.z) * 2.5)) * dt;
        d.timer -= dt;
        const atEdge = (d.walkDir === 1 && d.x > zone.maxX - 20) || (d.walkDir === -1 && d.x < zone.minX + 20);
        if (atEdge) {
          d.state = 'leave';
          d.timer = 4;
        } else if (d.timer <= 0) {
          d.state = 'graze';
          d.shyFrom = null;
          d.timer = rnd(1.5, 3.5);
        }
        break;
      }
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
          // struck by a hero: bolt straight out of the nearer screen side
          if (d.spooked) d.fleeDir = d.exitDir ?? this.nearSide(d.x);
        }
        break;
      }
      case 'flee':
        this.setClip(d, 'run', 0.95);
        d.x += d.fleeDir * 400 * dt;
        d.timer -= dt;
        if (d.spooked) break; // runs on off screen (removed there)
        // keep away from the boss arena: turn round at the edge of the animal zone
        if ((d.fleeDir === 1 && d.x > zone.maxX) || (d.fleeDir === -1 && d.x < zone.minX)) d.fleeDir = d.fleeDir === 1 ? -1 : 1;
        if (d.timer <= 0 && !zone.cutoff) {
          d.state = 'walk';
          d.walkDir = d.fleeDir;
          d.timer = rnd(1.5, 3);
        }
        break;
      case 'leave':
        // trots out of the nearer screen side, fully visible (removed once off screen)
        this.setClip(d, 'run', 0.6);
        d.x += d.walkDir * 190 * dt;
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
    if (d.state !== 'leave' && d.state !== 'flee' && d.state !== 'jump' && d.state !== 'shy') d.x = Math.max(zone.minX - 200, Math.min(zone.maxX, d.x));
    d.z = this.clampZ(d.x, d.z);
    d.mx = (d.x - x0) / Math.max(dt, 1e-4);
    d.mz = (d.z - z0) / Math.max(dt, 1e-4);
    if (d.state === 'graze' || d.state === 'look' || d.state === 'alarm' || d.state === 'flinch') {
      d.mx = d.mz = 0;
      if (d.state === 'graze' || d.state === 'look') d.face = d.walkDir === 1 ? 0 : Math.PI;
    }
    if (d.state !== 'down') this.steer(d, dt, d.state === 'jump' || d.state === 'flee' || d.state === 'alarm' || d.state === 'shy');
    this.tickAnim(d, dt);
  }

  /** the animals enemies may swing at / shy away from (the global 25% rule, streetPets.EnemyAnimalReactions) */
  /** the fight's final KO: every predator still about gives up and runs off the left of the screen */
  scatterPredators(): void {
    for (const l of this.leopards) {
      if (l.state === 'leave' || l.state === 'dead') continue;
      l.state = 'leave';
      l.target = null;
      l.timer = 4;
      l.exitDir = -1;
      l.rear = 0;
      if (this.onScreen(l.x, 0)) this.host.sound.snarl(l.sp);
    }
  }

  targets(): Array<{ id: string; x: number; z: number; hit(fromX: number): void }> {
    const out: Array<{ id: string; x: number; z: number; hit(fromX: number): void }> = [];
    for (const l of this.leopards) {
      if (l.state === 'leave' || l.state === 'dead' || l.state === 'arrive' || l.state === 'freed' || l.alpha < 0.8) continue;
      out.push({
        id: l.id,
        x: l.x,
        z: l.z,
        hit: (fromX: number) => {
          // a goon lands a punch: it flinches, and turns on him
          if (l.state === 'flinch') return;
          l.hitFlash = 0.2;
          l.hitsTaken++;
          l.rear = 0;
          l.state = 'flinch';
          l.timer = 0.25;
          l.cooldown = 0;
          const e = this.host.enemies().find((q) => Math.abs(q.x - fromX) < 1);
          l.target = e ? { kind: 'enemy', e } : null;
          this.host.sound.hit();
          this.host.sound.growl(l.sp);
        },
      });
    }
    for (const d of this.deer) {
      if (d.state === 'down' || d.state === 'leave' || d.state === 'flee' || d.state === 'jump') continue;
      out.push({
        id: d.id,
        x: d.x,
        z: d.z,
        hit: (fromX: number) => {
          d.hitFlash = 0.2;
          d.state = 'flinch';
          d.timer = 0.15;
          d.spooked = true;
          d.exitDir = this.nearSide(d.x);
          d.fleeDir = d.x >= fromX ? 1 : -1;
          this.host.sound.bark();
        },
      });
    }
    return out;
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
      if (l.state === 'leave' || l.state === 'dead' || l.state === 'flinch' || l.state === 'freed' || p.attackHitIds.has(l.id)) continue;
      const def = this.def(l);
      if (!inReach(l.x, l.z, def.body * this.host.depthScale(l.z))) continue;
      p.attackHitIds.add(l.id);
      l.hitFlash = 0.22;
      l.hitsTaken++;
      l.rear = 0;
      l.state = 'flinch';
      l.timer = 0.28;
      l.target = { kind: 'player', p };
      l.cooldown = 0;
      this.host.sound.hit();
      this.host.sound.growl(l.sp);
      const beaten = l.hitsTaken >= def.hits;
      this.host.spark(l.x, l.z - 100 * this.host.depthScale(l.z), beaten ? (def.death ? 'DOWN!' : 'IT RUNS OFF!') : 'GRRR!', '#e5e7eb');
    }
    for (const d of this.deer) {
      if (d.state === 'down' || d.state === 'flinch' || p.attackHitIds.has(d.id)) continue;
      if (!inReach(d.x, d.z, 80 * this.host.depthScale(d.z))) continue;
      p.attackHitIds.add(d.id);
      d.hitFlash = 0.22;
      d.state = 'flinch';
      d.timer = 0.15;
      d.spooked = true;
      d.exitDir = this.nearSide(d.x);
      d.fleeDir = d.exitDir;
      this.host.sound.hit();
      this.host.sound.bark();
    }
  }

  // ------------------------------------------------------------------ drawing
  /** Territory rings on the ground (drawn under every character). */
  drawGround(ctx: CanvasRenderingContext2D): void {
    // the territories still work, but their rings are not drawn any more (kept switchable for debugging)
    if (!SHOW_TERRITORY_RINGS) return;
    const cx = this.host.cameraX();
    for (const l of this.leopards) {
      const R = this.def(l).territory;
      if (l.ring < 0.03 || !this.onScreen(l.x, R + 40)) continue;
      const ds = this.host.depthScale(l.z);
      const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 160);
      ctx.save();
      ctx.globalAlpha = l.ring * l.alpha * 0.55 * pulse;
      ctx.strokeStyle = l.state === 'charge' || l.state === 'pounce' || l.state === 'ram' ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -performance.now() / 40;
      ctx.beginPath();
      ctx.ellipse(l.x - cx, l.z, R * ds, R * FORE * ds, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** depth-sorted drawables for the engine's main pass */
  drawables(): Array<{ z: number; draw: () => void }> {
    const out: Array<{ z: number; draw: () => void }> = [];
    for (const l of this.leopards) if (this.onScreen(l.x, 320)) out.push({ z: l.z, draw: () => this.drawBody(l, l.sp) });
    for (const s of this.slashes) out.push({ z: s.z + 1, draw: () => this.drawSlash(s) });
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
      pxPerM: PX_PER_M * ds * (species in PRED ? PRED[species as PredSpecies].size : 1), // predators drawn larger than life
      clip: b.anim.clip as LeopardClip & DeerClip,
      time: b.anim.t,
      prevClip: b.anim.prev,
      prevTime: b.anim.prevT,
      blend: b.anim.blend,
      yaw: b.yaw,
      pitch: -this.host.slope(b.x) * Math.cos(b.yaw) + (b.rear ?? 0) * 0.72,
      roll: b.roll,
      azimuth: -((sx - vw / 2) / vw) * 0.55,
      elevation: ((9 + 10 * depthT) * Math.PI) / 180,
      flash: b.hitFlash,
      tint: b.hitFlash > 0 && b.hitFlash <= 0.11,
      alpha: b.alpha,
      lift: species in PRED && PRED[species as PredSpecies].attack.kind === 'maul' && (b.rear ?? 0) > 0
        ? Math.sin((b.rear ?? 0) * 0.72) * (PRED[species as PredSpecies].attack as { hind: number }).hind
        : (b.drop ?? 0),
    });
  }

  /** a claw rake: three curved streaks (white-hot core, red glow) swept through the air, fading fast */
  private drawSlash(s: { x: number; z: number; h: number; dir: 1 | -1; t: number; flip: boolean }): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const ds = this.host.depthScale(s.z);
    const x = s.x - this.host.cameraX();
    const y = s.z - s.h * ds;
    const u = s.t / 0.32;
    const grow = Math.min(1, s.t / 0.07);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s.dir * ds, ds * (s.flip ? -1 : 1));
    ctx.rotate(-0.35);
    ctx.globalAlpha = Math.max(0, 1 - u) * 0.38; // only a light trace of the claws
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 15;
      const r = 62 + off * 0.4;
      const a0 = -1.15;
      const a1 = a0 + 2.1 * grow;
      for (const [w, col] of [[10, 'rgba(239,68,68,0.45)'], [4.5, 'rgba(254,226,226,0.95)'], [1.6, '#ffffff']] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w * (1 - u * 0.6);
        ctx.beginPath();
        ctx.arc(-10, off, r, a0, a1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
