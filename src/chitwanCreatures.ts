/**
 * Chitwan's 3D creatures from the 18-creatures pack (scenery only, never in the fight):
 *  - African elephants: a few, far apart, on the riverbank strip behind the safari fence (dry land only). They breathe,
 *    forage, drink, stroll a little and sometimes trumpet, at the scale of the background villagers.
 *  - Ducks: small families paddling near the far bank of the river; they dabble and preen, and paddle off quickly when
 *    anyone wades close.
 *  - Turtles and koi: swimming slowly under the river surface, drifting away from people.
 */

import { creatureClipLen, drawFlock3D, ensureSpecies, wildModelReady, type CreatureSpecies, type FlockItem } from './wildlife3d';

export interface CreatureHost {
  cameraX(): number;
  cameraY(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  movers(): Array<{ x: number; z: number }>;
  /** the river bottom (x range), where ducks / turtles / koi live */
  river: { x0: number; x1: number };
  /** the titanoboa, while it is crossing the river: everything in the water flees from it */
  threat(): { headX: number; tailX: number; z: number } | null;
  /** the dry land (x range) behind whose fence the elephants walk */
  land: { x0: number; x1: number };
  /** lay the river surface over a floating body below its waterline */
  waterCover(sx: number, waterY: number, ds: number, halfW: number, depth: number, moving: boolean): void;
}

const PPM = 105;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

// ------------------------------------------------------------------ elephants
interface Elephant {
  id: string;
  home: number;
  x: number;
  dir: 1 | -1;
  clip: string;
  t: number;
  left: number;
  yaw: number;
}
const ELE_PPM = 38; // the background strip's scale, kept a bit under true size so the elephants never dominate (its villagers are ~82 px)
const ELE_REST = ['01_Breathe', '03_Forage', '07_Drink', '01_Breathe', '03_Forage'];

// ------------------------------------------------------------------ ducks
interface Duck {
  id: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  clip: string;
  t: number;
  left: number;
  ox: number;
  oz: number;
}
interface DuckFamily {
  home: number;
  x: number;
  z: number;
  heading: number;
  pause: number;
  scared: number;
  /** bolting from the titanoboa: -1 to the left ahead of it, 1 to the right when it is already past them */
  flee: -1 | 0 | 1;
  ducks: Duck[];
}

// ------------------------------------------------------------------ turtles and koi
interface Swimmer {
  id: string;
  sp: 'turtle' | 'koi';
  x: number;
  z: number;
  yaw: number;
  speed: number;
  turn: number;
  timer: number;
  clip: string;
  t: number;
  size: number;
  dart: number;
  /** px / s it bolts at (0 = calm; negative = to the left) */
  flee: number;
}
/** the titanoboa: how close its head gets before an animal bolts */
const FLEE_DIST = 460;

export class ChitwanCreatures {
  private elephants: Elephant[] = [];
  private families: DuckFamily[] = [];
  private swimmers: Swimmer[] = [];
  private seq = 0;
  private on = false;

  constructor(private host: CreatureHost) {}

  reset(stage: number): void {
    this.elephants = [];
    this.families = [];
    this.swimmers = [];
    this.on = stage === 4;
    if (!this.on) return;
    const h = this.host;
    // three elephants, far apart, on the dry land's riverbank strip
    for (const fx of [0.16, 0.5, 0.84]) {
      const home = h.land.x0 + (h.land.x1 - h.land.x0) * fx + rnd(-300, 300);
      this.elephants.push({ id: `ele${++this.seq}`, home, x: home, dir: Math.random() < 0.5 ? 1 : -1, clip: pick(ELE_REST), t: Math.random() * 4, left: rnd(4, 9), yaw: 0 });
    }
    // two duck families on the river, near the far bank
    for (const fx of [0.12, 0.5]) {
      const home = h.river.x0 + (h.river.x1 - h.river.x0) * fx + rnd(200, 600);
      const b = h.bounds(home);
      const z = b.minY + rnd(20, 55);
      const n = 3 + Math.floor(Math.random() * 3);
      const ducks: Duck[] = [];
      for (let i = 0; i < n; i++) {
        ducks.push({ id: `duck${++this.seq}`, x: home - i * 34, z: z + rnd(-8, 8), yaw: Math.PI, speed: 0, clip: '03_Swim_Paddle', t: Math.random() * 3, left: rnd(2, 6), ox: -i * 36 - rnd(0, 10), oz: rnd(-14, 14) });
      }
      this.families.push({ home, x: home, z, heading: Math.PI, pause: 0, scared: 0, flee: 0, ducks });
    }
    // two turtles and four koi spread along the river
    for (let i = 0; i < 6; i++) {
      const sp: 'turtle' | 'koi' = i < 2 ? 'turtle' : 'koi';
      const x = h.river.x0 + 300 + Math.random() * (h.river.x1 - h.river.x0 - 900);
      const b = h.bounds(x);
      this.swimmers.push({
        id: `${sp}${++this.seq}`,
        sp,
        x,
        z: rnd(b.minY + 30, b.maxY - 20),
        yaw: Math.random() * Math.PI * 2,
        speed: 0,
        turn: 0,
        timer: rnd(1, 4),
        clip: sp === 'koi' ? '01_Cruise' : '05_Swim_Paddle',
        t: Math.random() * 3,
        size: sp === 'koi' ? rnd(0.85, 1.15) : rnd(1.8, 2.1), // (a big river turtle, ~55 cm)
        dart: 0,
        flee: 0,
      });
    }
  }

  private near(x: number, margin: number): boolean {
    const camX = this.host.cameraX();
    return x > camX - margin && x < camX + this.host.viewW() + margin;
  }

  update(dt: number): void {
    if (!this.on) return;
    const h = this.host;
    const camX = h.cameraX();
    const vw = h.viewW();
    // load each kind only when it is about to show
    if (this.elephants.some((e) => this.near(e.x, 900))) ensureSpecies('elephant');
    if (camX + vw > h.river.x0 - 1600) {
      ensureSpecies('duck');
      ensureSpecies('turtle');
      ensureSpecies('koi');
    }
    for (const e of this.elephants) this.updateElephant(e, dt);
    const movers = h.movers();
    const threat = h.threat();
    for (const f of this.families) {
      if (threat && (f.flee || threat.headX - f.x < FLEE_DIST)) f.flee ||= f.x < threat.headX ? -1 : 1;
      else if (!threat && f.flee) {
        // safe again: the family settles further down the river, out of sight
        f.flee = 0;
        f.x = f.home = this.refuge();
        for (const d of f.ducks) d.x = f.x + d.ox;
      }
      this.updateFamily(f, dt, movers);
    }
    for (const s of this.swimmers) {
      if (threat && (s.flee || threat.headX - s.x < FLEE_DIST)) {
        this.fleeSwimmer(s, dt, threat);
        continue;
      }
      if (s.flee) {
        s.flee = 0;
        s.x = this.refuge();
        s.speed = 0;
      }
      this.updateSwimmer(s, dt, movers);
    }
  }

  /** a spot in the river past the right edge of the screen */
  private refuge(): number {
    const { x1 } = this.host.river;
    const from = this.host.cameraX() + this.host.viewW() + 300;
    return Math.min(x1 - 100, from + Math.random() * Math.max(0, x1 - 100 - from));
  }

  /** swim for its life: out of the snake's lane and off the screen */
  private fleeSwimmer(s: Swimmer, dt: number, threat: { headX: number; z: number }): void {
    const koi = s.sp === 'koi';
    if (!s.flee) {
      s.flee = (koi ? rnd(270, 330) : rnd(185, 215)) * (s.x < threat.headX ? -1 : 1); // (a turtle in a panic: only just faster than the snake looks)
      s.clip = koi ? '05_Burst' : '05_Swim_Paddle';
    }
    s.t += dt * (koi ? 2 : 3.2);
    const b = this.host.bounds(s.x);
    const side = s.z >= threat.z ? 1 : -1;
    const dir = s.flee < 0 ? -1 : 1;
    const room = side > 0 ? b.maxY - 12 - s.z : s.z - b.minY - 25;
    const want = (dir < 0 ? Math.PI : 0) + dir * side * Math.min(0.6, Math.max(0, room / 80));
    s.yaw += Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)) * Math.min(1, dt * (koi ? 7 : 4));
    s.speed += (Math.abs(s.flee) - s.speed) * Math.min(1, dt * 4);
    s.x += Math.cos(s.yaw) * s.speed * dt;
    s.z = Math.max(b.minY + 25, Math.min(b.maxY - 12, s.z + Math.sin(s.yaw) * s.speed * 0.45 * dt));
  }

  private updateElephant(e: Elephant, dt: number): void {
    e.t += dt;
    e.left -= dt;
    if (e.clip === '02_Walk') {
      e.x += e.dir * 26 * dt;
      if (Math.abs(e.x - e.home) > 170) e.dir = (e.x > e.home ? -1 : 1) as 1 | -1;
      e.yaw += ((e.dir > 0 ? 0 : Math.PI) - e.yaw) * Math.min(1, dt * 2);
    }
    if (e.left > 0) return;
    // daily routine: mostly calm (breathe / forage / drink), a short stroll now and then, a rare trumpet
    const r = Math.random();
    if (e.clip !== '02_Walk' && r < 0.35) {
      e.clip = '02_Walk';
      e.dir = Math.abs(e.x - e.home) > 90 ? ((e.x > e.home ? -1 : 1) as 1 | -1) : Math.random() < 0.5 ? 1 : -1;
      e.left = rnd(4, 7);
    } else if (r < 0.45) {
      e.clip = '04_Trumpet';
      e.left = creatureClipLen('elephant', '04_Trumpet') || 4;
    } else {
      e.clip = pick(ELE_REST);
      e.left = (creatureClipLen('elephant', e.clip) || 5) * (1 + Math.floor(Math.random() * 2));
      // turn a little toward the viewer while standing
      e.yaw = (e.dir > 0 ? 0 : Math.PI) + (e.dir > 0 ? 0.45 : -0.45);
    }
    e.t = 0;
  }

  private updateFamily(f: DuckFamily, dt: number, movers: Array<{ x: number; z: number }>): void {
    const h = this.host;
    const b = h.bounds(f.x);
    if (f.flee) {
      f.scared = 1;
      f.heading = f.flee < 0 ? Math.PI : 0;
      f.pause = 0;
    }
    // paddle off from anyone wading close
    if (!f.flee) for (const m of movers) {
      if (Math.abs(m.x - f.x) < 170 && Math.abs(m.z - f.z) < 90) {
        f.scared = 2.2;
        f.heading = m.x > f.x ? Math.PI : 0;
        f.pause = 0;
      }
    }
    f.scared = Math.max(0, f.scared - dt);
    if (f.scared <= 0) {
      if (f.pause > 0) f.pause -= dt;
      else if (Math.random() < dt * 0.08) f.pause = rnd(4, 8); // the family stops to feed and preen
      if (Math.abs(f.x - f.home) > 320) f.heading = f.x > f.home ? Math.PI : 0;
      else if (Math.random() < dt * 0.1) f.heading = Math.random() < 0.5 ? Math.PI : 0;
    }
    const v = f.flee ? 230 : f.scared > 0 ? 85 : f.pause > 0 ? 0 : 22;
    f.x += Math.cos(f.heading) * v * dt;
    if (!f.flee) f.x = Math.max(h.river.x0 + 60, Math.min(h.river.x1 - 60, f.x));
    f.z = Math.max(b.minY + 14, Math.min(b.minY + 80, f.z + Math.sin(f.heading) * v * 0.2 * dt));
    const dirX = Math.cos(f.heading) >= 0 ? 1 : -1;
    for (const d of f.ducks) {
      d.t += dt;
      // the line trails behind the leader
      const tx = f.x + d.ox * dirX;
      const tz = f.z + d.oz;
      const dx = tx - d.x;
      const dz = tz - d.z;
      const dist = Math.hypot(dx, dz * 2);
      const want = dist < 6 ? 0 : Math.min(f.flee ? 260 : f.scared > 0 ? 110 : 40, dist * (f.flee ? 4 : 1.2));
      d.speed += (want - d.speed) * Math.min(1, dt * 3);
      if (dist > 4) {
        let dy = Math.atan2(dz, dx) - d.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        d.yaw += dy * Math.min(1, dt * 3);
      }
      d.x += Math.cos(d.yaw) * d.speed * dt;
      d.z += Math.sin(d.yaw) * d.speed * 0.5 * dt;
      // what it does with its head: paddle while moving, dabble / preen while the family rests
      d.left -= dt;
      if (f.scared > 0 || d.speed > 12) {
        if (d.clip !== '03_Swim_Paddle') {
          d.clip = '03_Swim_Paddle';
          d.t = 0;
        }
      } else if (d.left <= 0) {
        d.clip = pick(['08_Dabble', '06_Preen_Flank', '03_Swim_Paddle', '08_Dabble']);
        d.left = creatureClipLen('duck', d.clip) || 3;
        d.t = 0;
      }
    }
  }

  private updateSwimmer(s: Swimmer, dt: number, movers: Array<{ x: number; z: number }>): void {
    const h = this.host;
    s.t += dt * (s.dart > 0 ? 1.8 : 1);
    s.timer -= dt;
    if (s.timer <= 0) {
      s.timer = rnd(2, 5);
      s.turn = Math.random() < 0.5 ? 0 : (Math.random() - 0.5) * 0.5;
      if (s.sp === 'koi') s.clip = pick(['01_Cruise', '01_Cruise', '02_Hover', '03_Carve']);
      else {
        s.clip = Math.random() < 0.25 ? '01_Idle_Breathe' : '05_Swim_Paddle';
        // turtles cross the river on the diagonal (toward / away from the bank as they go)
        const right = Math.cos(s.yaw) >= 0;
        const into = Math.random() < 0.5 ? 1 : -1;
        s.yaw = (right ? 0 : Math.PI) + (right ? into : -into) * (0.55 + Math.random() * 0.3);
        s.turn = 0;
      }
    }
    for (const m of movers) {
      const dx = s.x - m.x;
      const dz = s.z - m.z;
      if (Math.abs(dx) < 130 && Math.abs(dz) < 60) {
        s.dart = 1.2;
        s.yaw = Math.atan2(dz * 2, dx);
        s.clip = s.sp === 'koi' ? '05_Burst' : '05_Swim_Paddle';
      }
    }
    s.dart = Math.max(0, s.dart - dt);
    s.yaw += s.turn * dt;
    const b = h.bounds(s.x);
    const idle = s.clip === '02_Hover' || s.clip === '01_Idle_Breathe';
    const want = s.dart > 0 ? (s.sp === 'koi' ? 150 : 60) : idle ? 4 : s.sp === 'koi' ? 30 : 14;
    s.speed += (want - s.speed) * Math.min(1, dt * 2);
    let nx = s.x + Math.cos(s.yaw) * s.speed * dt;
    let nz = s.z + Math.sin(s.yaw) * s.speed * 0.45 * dt;
    if (nz < b.minY + 25 || nz > b.maxY - 12) {
      s.yaw = -s.yaw;
      nz = s.z;
    }
    if (nx < h.river.x0 + 80 || nx > h.river.x1 - 80) {
      s.yaw = Math.PI - s.yaw;
      nx = s.x;
    }
    s.x = nx;
    s.z = nz;
  }

  /** the elephants, drawn by the stage between the background strip and the safari fence (screen space) */
  drawBehindFence(ctx: CanvasRenderingContext2D): void {
    if (!this.on || !wildModelReady('elephant')) return;
    const h = this.host;
    const camX = h.cameraX();
    const camY = h.cameraY();
    const items: FlockItem[] = [];
    for (const e of this.elephants) {
      if (!this.near(e.x, 260)) continue;
      const sx = e.x - camX;
      const gy = h.bounds(e.x).minY - 15 - camY;
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.ellipse(sx, gy, 1.7 * ELE_PPM, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      items.push({ id: e.id, sx, sy: gy, scale: ELE_PPM, time: e.t, yaw: e.yaw, pitch: 0, roll: 0, clip: e.clip });
    }
    drawFlock3D(ctx, 'elephant', items, { elevation: 0.1 });
  }

  /** ground layer (under everyone): turtles and koi under the surface, then the floating ducks */
  drawGround(ctx: CanvasRenderingContext2D): void {
    if (!this.on) return;
    const h = this.host;
    const camX = h.cameraX();
    const under: Record<'turtle' | 'koi', FlockItem[]> = { turtle: [], koi: [] };
    for (const s of this.swimmers) {
      if (!this.near(s.x, 80)) continue;
      const ds = h.depthScale(s.z);
      under[s.sp].push({ id: s.id, sx: s.x - camX, sy: s.z, scale: PPM * s.size * ds, time: s.t, yaw: s.yaw, pitch: 0, roll: 0, clip: s.clip });
    }
    // koi seen from above through the water; turtles at the ground's own viewing angle, so they lie along the river's
    // diagonal perspective instead of flat on the screen
    if (under.koi.length) drawFlock3D(ctx, 'koi' as CreatureSpecies, under.koi, { elevation: 1.0, light: 'water', alpha: 0.82 });
    if (under.turtle.length) drawFlock3D(ctx, 'turtle' as CreatureSpecies, under.turtle, { elevation: 0.55, light: 'water', alpha: 0.75 });
    if (!wildModelReady('duck')) return;
    const ducks: FlockItem[] = [];
    const covers: Array<[number, number, number, boolean]> = [];
    for (const f of this.families) {
      for (const d of f.ducks) {
        if (!this.near(d.x, 80)) continue;
        const ds = h.depthScale(d.z);
        const sx = d.x - camX;
        // floating: a little of the body rides under the surface
        ducks.push({ id: d.id, sx, sy: d.z, scale: PPM * ds, time: d.t, yaw: d.yaw, pitch: 0, roll: 0, lift: -0.09, clip: d.clip });
        covers.push([sx, d.z, ds, d.speed > 12]);
      }
    }
    if (ducks.length) {
      drawFlock3D(ctx, 'duck', ducks, { elevation: 0.42 });
      for (const [sx, z, ds, mv] of covers) h.waterCover(sx, z, ds, 30 * ds, 12 * ds, mv);
    }
  }
}
