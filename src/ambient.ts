/**
 * Ambient life (pure decoration, nobody can hurt them):
 * - BirdFlocks: small black street birds pecking along the road (Stages 1-1, 2-1, 3-1 street, Chitwan land, the
 *   Himalayan Mustang village). When a hero or a goon comes near they all burst up together and fly off.
 *   Each bird has a fixed, cheap blob shadow (independent of the graphics options).
 * - FishSchools: river fish in the Chitwan Rapti river, swimming in loose schools in every direction under the surface
 *   and darting away from anyone wading close.
 * Both render through wildlife3d's batched drawFlock3D (one render per flock / per school layer).
 */
import { drawFlock3D, ensureSpecies, type FlockItem } from './wildlife3d';

interface Mover {
  x: number;
  z: number;
}

export interface AmbientHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  /** heroes and goons: anything that flushes birds / scatters fish */
  movers(): Mover[];
  /** may birds live at this world x right now (stage / zone rules) */
  birdsAllowed(x: number): boolean;
  /** the river span fish swim in, or null (not Chitwan / not reached) */
  fishSpan(): { minX: number; maxX: number } | null;
  chirp(): void;
  /** the titanoboa, while it is crossing the river: every fish flees from it */
  threat(): { headX: number; tailX: number; z: number } | null;
}

/** px per metre at depth scale 1 (Saroj ~1.75 m = 184 px) */
const PPM = 105;
/** the bird model is ~0.23 model units long: drawn as a ~0.3 m myna-sized bird */
const BIRD_SCALE_M = 1.3;
/** the fish model is ~2 units long: drawn as ~0.45 m river fish */
const FISH_SCALE_M = 0.22;

interface Bird {
  id: string;
  x: number;
  z: number;
  /** height above the ground (px at depth 1) */
  h: number;
  yaw: number;
  state: 'peck' | 'hop' | 'fly';
  timer: number;
  vx: number;
  vz: number;
  vh: number;
  peckT: number;
  flapT: number;
  seed: number;
  /** 1 folded (on the ground) .. 0 spread (flying) */
  fold: number;
}

interface Flock {
  birds: Bird[];
  scared: boolean;
}

export class BirdFlocks {
  private flocks: Flock[] = [];
  private nextX = 0;
  private seq = 0;
  constructor(private host: AmbientHost) {}

  reset(): void {
    this.flocks = [];
    this.nextX = this.host.cameraX() + this.host.viewW() * 0.6;
  }

  get active(): boolean {
    return this.flocks.length > 0;
  }

  update(dt: number): void {
    const h = this.host;
    const camX = h.cameraX();
    const vw = h.viewW();
    // a new flock a little ahead of the camera every ~1.3-2.4 screens; at most two around
    if (this.flocks.length < 2 && camX + vw >= this.nextX) {
      const fx = camX + vw + 80 + Math.random() * 260;
      this.nextX = fx + vw * (1.3 + Math.random() * 1.1);
      if (h.birdsAllowed(fx)) {
        ensureSpecies('bird');
        const b = h.bounds(fx);
        const cz = b.minY + 30 + Math.random() * Math.max(20, b.maxY - b.minY - 60);
        const n = 3 + Math.floor(Math.random() * 4);
        const birds: Bird[] = [];
        for (let i = 0; i < n; i++) {
          birds.push({
            id: `bird${++this.seq}`,
            x: fx + (Math.random() - 0.5) * 150,
            z: Math.max(b.minY + 6, Math.min(b.maxY - 6, cz + (Math.random() - 0.5) * 60)),
            h: 0,
            yaw: Math.random() * Math.PI * 2,
            state: 'peck',
            timer: 0.4 + Math.random() * 1.6,
            vx: 0,
            vz: 0,
            vh: 0,
            peckT: Math.random() * 3,
            flapT: Math.random(),
            seed: Math.random() * 10,
            fold: 1,
          });
        }
        this.flocks.push({ birds, scared: false });
      }
    }
    const movers = h.movers();
    for (let fi = this.flocks.length - 1; fi >= 0; fi--) {
      const f = this.flocks[fi];
      // flushed together: the first bird that spots someone close sets the whole flock off
      if (!f.scared) {
        let threat: Mover | null = null;
        for (const bd of f.birds) {
          for (const m of movers) {
            if (Math.abs(m.x - bd.x) < 150 && Math.abs(m.z - bd.z) < 90) {
              threat = m;
              break;
            }
          }
          if (threat) break;
        }
        if (threat) {
          f.scared = true;
          h.chirp();
          for (const bd of f.birds) {
            const away = bd.x >= threat.x ? 1 : -1;
            bd.state = 'fly';
            bd.timer = Math.random() * 0.18; // not all on the same frame
            bd.vx = away * (240 + Math.random() * 120);
            bd.vz = (Math.random() - 0.5) * 60;
            bd.vh = 260 + Math.random() * 120;
          }
        }
      }
      let alive = 0;
      for (const bd of f.birds) {
        this.stepBird(bd, dt);
        if (bd.h < 900 && bd.x > camX - 400 && bd.x < camX + vw + 1800) alive++;
      }
      if (alive === 0 || (!f.scared && f.birds.every((bd) => bd.x < camX - 300))) this.flocks.splice(fi, 1);
    }
  }

  private stepBird(bd: Bird, dt: number): void {
    const h = this.host;
    if (bd.state === 'fly') {
      if (bd.timer > 0) {
        bd.timer -= dt; // a beat of hesitation, then up
        bd.fold = Math.max(0.6, bd.fold - dt * 2);
        return;
      }
      bd.fold = Math.max(0, bd.fold - dt * 6);
      bd.flapT += dt * 1.35;
      bd.vh = Math.max(110, bd.vh - 120 * dt);
      bd.x += bd.vx * dt;
      bd.z += bd.vz * dt;
      bd.h += bd.vh * dt;
      const want = Math.atan2(bd.vz * 0.4, bd.vx);
      bd.yaw += Math.atan2(Math.sin(want - bd.yaw), Math.cos(want - bd.yaw)) * Math.min(1, dt * 10);
      return;
    }
    bd.fold = Math.min(1, bd.fold + dt * 4);
    bd.timer -= dt;
    if (bd.state === 'peck') {
      bd.peckT += dt;
      if (bd.timer <= 0) {
        // a short two-footed hop to a new spot (or just a turn)
        bd.state = 'hop';
        bd.timer = 0.32;
        const a = Math.random() * Math.PI * 2;
        const sp = Math.random() < 0.3 ? 0 : 55 + Math.random() * 40;
        bd.vx = Math.cos(a) * sp;
        bd.vz = Math.sin(a) * sp * 0.5;
        bd.vh = 120;
        if (sp > 0) bd.yaw = Math.atan2(bd.vz, bd.vx);
        else bd.yaw += (Math.random() - 0.5) * 2.4;
      }
    } else {
      bd.vh -= 900 * dt;
      bd.h = Math.max(0, bd.h + bd.vh * dt);
      const nx = bd.x + bd.vx * dt;
      const b = h.bounds(nx);
      const nz = Math.max(b.minY + 6, Math.min(b.maxY - 6, bd.z + bd.vz * dt));
      if (h.birdsAllowed(nx)) {
        bd.x = nx;
        bd.z = nz;
      }
      if (bd.timer <= 0 && bd.h <= 0) {
        bd.state = 'peck';
        bd.h = 0;
        bd.timer = 0.8 + Math.random() * 2.2;
      }
    }
  }

  /** one depth-sorted drawable per flock (each flock is a single batched render) */
  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    const h = this.host;
    const camX = h.cameraX();
    const vw = h.viewW();
    const out: Array<{ z: number; draw: () => void }> = [];
    for (const f of this.flocks) {
      const vis = f.birds.filter((bd) => bd.x - camX > -60 && bd.x - camX < vw + 60);
      if (vis.length === 0) continue;
      const zs = vis.map((bd) => bd.z).sort((a, b) => a - b);
      // flying birds are drawn above everyone (they are well up in the air)
      const z = f.scared ? 1e6 : zs[Math.floor(zs.length / 2)];
      out.push({
        z,
        draw: () => {
          // fixed cheap blob shadows: one ellipse per bird, shrinking and fading as it climbs
          ctx.save();
          for (const bd of vis) {
            const ds = h.depthScale(bd.z);
            const k = Math.max(0, 1 - bd.h / 260);
            if (k <= 0) continue;
            ctx.globalAlpha = 0.32 * k;
            ctx.fillStyle = '#000';
            ctx.beginPath();
            ctx.ellipse(bd.x - camX, bd.z + 1, (11 + 4 * k) * ds * k, 3.6 * ds * k, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          const items: FlockItem[] = vis.map((bd) => {
            const ds = h.depthScale(bd.z);
            const t = bd.peckT * 5.2 + bd.seed;
            // sharp downward pecks while foraging, a nose-up climb in flight
            const peck = bd.state === 'peck' ? Math.pow(Math.max(0, Math.sin(t)), 5) * 0.75 : 0;
            const pitch = bd.state === 'fly' ? (bd.timer > 0 ? 0 : -0.35) : -peck;
            return {
              id: bd.id,
              sx: bd.x - camX,
              sy: bd.z,
              scale: PPM * BIRD_SCALE_M * ds,
              // on the ground: the clip's wings-down frame with the wings folded in; flying: the flap cycle
              time: bd.state === 'fly' && bd.timer <= 0 ? bd.flapT : 0.34,
              yaw: bd.yaw,
              pitch,
              roll: bd.state === 'fly' ? Math.sin(bd.flapT * 4 + bd.seed) * 0.12 : 0,
              lift: (bd.h / (PPM * BIRD_SCALE_M)) + 0.035,
              fold: bd.fold,
            };
          });
          drawFlock3D(ctx, 'bird', items, { elevation: 0.32 });
        },
      });
    }
    return out;
  }
}

interface Fish {
  id: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  t: number;
  /** offset from the school leader */
  ox: number;
  oz: number;
  /** its own place in the loose school, reshuffled now and then */
  hx: number;
  hz: number;
  shuffle: number;
  dart: number;
  size: number;
}

interface School {
  /** bolting from the titanoboa: to the left ahead of it, or to the right when it is already past them */
  fleeing?: -1 | 0 | 1;
  x: number;
  z: number;
  heading: number;
  turn: number;
  timer: number;
  fish: Fish[];
}

/** the titanoboa: how close its head gets before a school bolts, and how fast (px / s; the snake does ~110) */
const FLEE_DIST = 430;
const FLEE_SPEED = 290;

export class FishSchools {
  private schools: School[] = [];
  private seq = 0;
  /** the snake emptied the river: new schools swim in from the edges instead of being there already */
  private emptied = false;
  constructor(private host: AmbientHost) {}

  reset(): void {
    this.schools = [];
    this.emptied = false;
  }

  update(dt: number): void {
    const h = this.host;
    const span = h.fishSpan();
    const threat = h.threat();
    if (threat) this.emptied = true;
    if (!span) {
      this.schools = [];
      return;
    }
    const camX = h.cameraX();
    const vw = h.viewW();
    const lo = Math.max(span.minX, camX - 250);
    const hi = Math.min(span.maxX, camX + vw + 250);
    // keep 3 schools around the visible river (4-7 fish each: ~10-16 fish in view, like a real clear river)
    this.schools = this.schools.filter((s) => s.x > camX - 700 && s.x < camX + vw + 700);
    // the first schools are already swimming in the visible water; later ones drift in from an edge, heading inward
    const firstFill = this.schools.length === 0 && !this.emptied;
    const inLo = Math.max(span.minX + 40, camX + 80);
    const inHi = Math.min(span.maxX - 40, camX + vw - 80);
    while (!threat && hi > lo + 200 && this.schools.length < 3) {
      ensureSpecies('fish');
      const inView = firstFill && inHi > inLo + 100;
      const leftEdge = Math.random() < 0.5;
      const x = inView ? inLo + ((this.schools.length + Math.random() * 0.8) / 3) * (inHi - inLo) : leftEdge ? lo : hi;
      const b = h.bounds(x);
      const z = b.minY + 30 + Math.random() * Math.max(10, b.maxY - b.minY - 50);
      const n = 4 + Math.floor(Math.random() * 4);
      const fish: Fish[] = [];
      for (let i = 0; i < n; i++) {
        fish.push({
          id: `fish${++this.seq}`,
          x: x + (Math.random() - 0.5) * 80,
          z: z + (Math.random() - 0.5) * 30,
          yaw: 0,
          speed: 0,
          t: Math.random() * 2,
          ox: 0,
          oz: 0,
          hx: (Math.random() - 0.5) * 220,
          hz: (Math.random() - 0.5) * 80,
          shuffle: 2 + Math.random() * 5,
          dart: 0,
          size: 0.8 + Math.random() * 0.45,
        });
      }
      const heading = inView ? Math.random() * Math.PI * 2 : (leftEdge ? 0 : Math.PI) + (Math.random() - 0.5) * 1.2;
      this.schools.push({ x, z, heading, turn: 0, timer: 1 + Math.random() * 3, fish });
    }
    const movers = h.movers();
    for (const s of this.schools) {
      if (threat && (s.fleeing || threat.headX - s.x < FLEE_DIST)) {
        if (!s.fleeing) s.fleeing = s.x < threat.headX ? -1 : 1;
        this.flee(s, dt, threat.z, s.fleeing);
        continue;
      }
      s.fleeing = 0;
      // the school wanders in every direction (left / right, toward and away from the viewer)
      s.timer -= dt;
      if (s.timer <= 0) {
        s.timer = 1.5 + Math.random() * 3.5;
        // mostly straight cruising with gentle bends (real schools don't swim in tight circles)
        s.turn = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 0.6;
      }
      s.heading += s.turn * dt;
      // the whole school veers away from anyone wading close to it
      for (const m of movers) {
        const dx = s.x - m.x;
        const dz = (s.z - m.z) * 2.2;
        if (dx * dx + dz * dz < 200 * 200) {
          const away = Math.atan2(dz, dx);
          let d = away - s.heading;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          s.heading += d * Math.min(1, dt * 2.5);
        }
      }
      const b = h.bounds(s.x);
      const nx = s.x + Math.cos(s.heading) * 38 * dt;
      const nz = s.z + Math.sin(s.heading) * 16 * dt;
      if (nz < b.minY + 25 || nz > b.maxY - 15) s.heading = -s.heading;
      if (nx < span.minX + 40 || nx > span.maxX - 40) s.heading = Math.PI - s.heading;
      s.x = Math.max(span.minX, Math.min(span.maxX, nx));
      s.z = Math.max(b.minY + 20, Math.min(b.maxY - 10, nz));
      for (const f of s.fish) {
        // scatter from anyone wading close
        for (const m of movers) {
          const dx = f.x - m.x;
          const dz = f.z - m.z;
          if (Math.abs(dx) < 110 && Math.abs(dz) < 50 && f.dart <= 0) {
            f.dart = 0.7;
            const a = Math.atan2(dz * 2, dx) + (Math.random() - 0.5) * 0.6;
            f.ox += Math.cos(a) * 140;
            f.oz += Math.sin(a) * 50;
          }
        }
        f.dart = Math.max(0, f.dart - dt);
        // drift back to its place in the school; now and then pick a new place, like real fish milling about
        f.shuffle -= dt;
        if (f.shuffle <= 0) {
          f.shuffle = 3 + Math.random() * 6;
          f.hx = (Math.random() - 0.5) * 220;
          f.hz = (Math.random() - 0.5) * 80;
        }
        f.ox += (f.hx - f.ox) * Math.min(1, dt * 0.35);
        f.oz += (f.hz - f.oz) * Math.min(1, dt * 0.35);
        // keep a little room from the others
        for (const g of s.fish) {
          if (g === f) continue;
          const sx = f.x - g.x;
          const sz = (f.z - g.z) * 2;
          const dd = sx * sx + sz * sz;
          if (dd < 34 * 34 && dd > 0.01) {
            const k = (34 - Math.sqrt(dd)) * dt * 1.6;
            f.x += (sx / Math.sqrt(dd)) * k;
            f.z += (sz / Math.sqrt(dd)) * k * 0.5;
          }
        }
        const tx = s.x + f.ox;
        const tz = s.z + f.oz;
        const dx = tx - f.x;
        const dz = tz - f.z;
        const d = Math.hypot(dx, dz * 2);
        // close to its place it just glides along with the school (no orbiting the spot); further off it swims there
        const near = f.dart <= 0 && d < 40;
        const want = f.dart > 0 ? 260 : near ? 38 * (0.55 + d / 90) : Math.min(90, 38 + (d - 40) * 0.9);
        f.speed += (want - f.speed) * Math.min(1, dt * (f.dart > 0 ? 8 : 1.5));
        const toSpot = Math.atan2(dz, dx);
        const off = Math.atan2(Math.sin(toSpot - s.heading), Math.cos(toSpot - s.heading));
        const head = near ? s.heading + Math.max(-0.5, Math.min(0.5, off * (d / 80))) : toSpot;
        let dy = head - f.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        f.yaw += dy * Math.min(1, dt * (f.dart > 0 ? 9 : near ? 0.9 : 1.8));
        f.x += Math.cos(f.yaw) * f.speed * dt;
        f.z += Math.sin(f.yaw) * f.speed * 0.45 * dt;
        const fb = h.bounds(f.x);
        f.z = Math.max(fb.minY + 14, Math.min(fb.maxY - 6, f.z));
        // the tail beats faster when it swims faster
        f.t += dt * (0.6 + f.speed / 70);
      }
    }
  }

  /** bolt from the titanoboa: every fish for itself, off the screen */
  private flee(s: School, dt: number, laneZ: number, dir: -1 | 1): void {
    s.heading = dir < 0 ? Math.PI : 0;
    s.x += dir * FLEE_SPEED * dt;
    for (const f of s.fish) {
      // out of its lane, each at its own pace and angle
      const side = f.z >= laneZ ? 1 : -1;
      const b = this.host.bounds(f.x);
      const edge = side > 0 ? b.maxY - 6 - f.z : f.z - b.minY - 14;
      const want = s.heading + dir * side * Math.min(0.75, Math.max(0, edge / 70)) + Math.sin(f.t * 1.7 + f.hx) * 0.22;
      const dy = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw));
      f.yaw += dy * Math.min(1, dt * 8);
      f.speed += (FLEE_SPEED * (0.85 + f.size * 0.25) - f.speed) * Math.min(1, dt * 6);
      f.x += Math.cos(f.yaw) * f.speed * dt;
      f.z = Math.max(b.minY + 14, Math.min(b.maxY - 6, f.z + Math.sin(f.yaw) * f.speed * 0.45 * dt));
      f.t += dt * (0.6 + f.speed / 70);
    }
  }

  /** drawn in the ground layer, under everyone: one batched render for every fish on screen */
  drawGround(ctx: CanvasRenderingContext2D): void {
    if (this.schools.length === 0) return;
    const h = this.host;
    const camX = h.cameraX();
    const vw = h.viewW();
    const items: FlockItem[] = [];
    for (const s of this.schools) {
      for (const f of s.fish) {
        const sx = f.x - camX;
        if (sx < -80 || sx > vw + 80) continue;
        const ds = h.depthScale(f.z);
        items.push({
          id: f.id,
          sx,
          sy: f.z,
          scale: PPM * FISH_SCALE_M * f.size * ds,
          time: f.t,
          yaw: f.yaw,
          pitch: 0,
          roll: Math.sin(f.t * 2.3) * 0.08,
        });
      }
    }
    // seen from above through the water: backs toward the viewer, green-blue light, softened by the surface
    drawFlock3D(ctx, 'fish', items, { elevation: 1.05, light: 'water', alpha: 0.62 });
  }
}
