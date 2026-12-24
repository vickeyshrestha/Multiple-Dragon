/**
 * Stage 2-2 (run & gun) show-off animals from the creatures pack, life size and never in the fight:
 *  - rabbits on open grass (sniff, listen, groom, rise to look out; hop off when a hero runs up)
 *  - crabs on the lake shores (face the camera and scuttle sideways, forage, wave a claw)
 *  - a couple of turtles and a few koi swimming under the lake surface
 * Side view: world x / y are the stage's own units (the hero is 178 tall, ~102 per metre).
 */

import type { Level } from './contraLevel';
import { GY, WS } from './contraLevel';
import { creatureClipLen, drawFlock3D, ensureSpecies, warmSpecies, wildModelReady, type FlockItem } from './wildlife3d';

const PPM = 102;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

interface Critter {
  id: string;
  sp: 'rabbit' | 'crab' | 'turtle' | 'koi';
  x: number;
  y: number;
  x0: number;
  x1: number;
  dir: 1 | -1;
  clip: string;
  t: number;
  left: number;
  vx: number;
  size: number;
  scared: number;
}

export class ContraCritters {
  private list: Critter[] = [];
  private seq = 0;

  constructor(level: Level) {
    const inWater = (x: number) => level.water.some((w) => x > w.x0 - 120 && x < w.x1 + 120);
    // rabbits: long grass slabs well away from water, ~1 per 4000 units
    const grass = level.plats.filter((p) => p.ground && p.kind === 'grass' && p.y === GY && p.x1 - p.x0 > 700);
    let lastRabbit = -1e9;
    for (const p of grass) {
      for (let x = p.x0 + 300; x < p.x1 - 300; x += 600) {
        if (x - lastRabbit < 3800 || inWater(x) || x < 900) continue;
        lastRabbit = x;
        this.add('rabbit', x, GY, p.x0 + 60, p.x1 - 60, 1);
      }
    }
    // crabs: two on the shore of each of the first few lakes; a turtle in two lakes, koi in three
    level.water.forEach((w, i) => {
      if (i < 4) {
        for (const side of [-1, 1]) {
          const edge = side < 0 ? w.x0 : w.x1;
          const x = edge - side * -rnd(40, 160);
          this.add('crab', x, GY, x - 120, x + 120, 1.5); // (a big shore crab: life-size ones vanish in the dark)
        }
      }
      // just under the surface: the lake bottom sits behind the HUD strip on most screens
      const y0 = WS + 16;
      const y1 = WS + 46;
      if (i === 1 || i === 2) this.add('turtle', rnd(w.x0 + 150, w.x1 - 150), rnd(y0, y1), w.x0 + 60, w.x1 - 60, rnd(1.4, 1.7));
      if (i === 0 || i === 3 || i === 4) {
        const n = 2 + Math.floor(Math.random() * 2);
        for (let k = 0; k < n; k++) this.add('koi', rnd(w.x0 + 100, w.x1 - 100), rnd(y0, y1), w.x0 + 50, w.x1 - 50, rnd(0.85, 1.15));
      }
    });
  }

  private add(sp: Critter['sp'], x: number, y: number, x0: number, x1: number, size: number): void {
    const first = sp === 'rabbit' ? '01_Idle_Breath' : sp === 'crab' ? '01_Idle' : sp === 'koi' ? '01_Cruise' : '05_Swim_Paddle';
    this.list.push({ id: `cc${++this.seq}`, sp, x, y, x0, x1, dir: Math.random() < 0.5 ? 1 : -1, clip: first, t: Math.random() * 3, left: rnd(1, 4), vx: 0, size, scared: 0 });
  }

  private warmed = false;
  update(dt: number, camX: number, viewW: number, heroes: Array<{ x: number; y: number }>): void {
    if (!this.warmed) {
      this.warmed = true;
      warmSpecies([...new Set(this.list.map((c) => c.sp))]);
    }
    for (const c of this.list) {
      const near = c.x > camX - 600 && c.x < camX + viewW + 600;
      if (!near) continue;
      ensureSpecies(c.sp);
      c.t += dt;
      c.left -= dt;
      c.scared = Math.max(0, c.scared - dt);
      if (c.sp === 'rabbit') this.rabbit(c, dt, heroes);
      else if (c.sp === 'crab') this.crab(c, dt, heroes);
      else this.swim(c, dt, heroes);
      c.x = Math.max(c.x0, Math.min(c.x1, c.x));
    }
  }

  private rabbit(c: Critter, dt: number, heroes: Array<{ x: number; y: number }>): void {
    for (const h of heroes) {
      if (Math.abs(h.x - c.x) < 240 && Math.abs(h.y - c.y) < 140 && c.scared <= 0) {
        c.scared = 2.6;
        c.dir = h.x > c.x ? -1 : 1;
        if (c.x <= c.x0 + 20 || c.x >= c.x1 - 20) c.dir = (-c.dir) as 1 | -1;
        c.clip = '04_Hop_Forward';
        c.t = 0;
      }
    }
    if (c.clip === '04_Hop_Forward') {
      // a hop covers ground only while airborne, quick when it bolts
      const len = creatureClipLen('rabbit', c.clip) || 1.3;
      const rate = c.scared > 0 ? 1.8 : 1;
      c.t += dt * (rate - 1);
      const ph = (c.t % len) / len;
      c.vx = ph > 0.15 && ph < 0.75 ? c.dir * (c.scared > 0 ? 260 : 70) : 0;
      c.x += c.vx * dt;
      if (c.scared <= 0 && c.left <= 0) {
        c.clip = pick(['01_Idle_Breath', '02_Nose_Sniff', '03_Ear_Listen']);
        c.left = rnd(2, 4);
        c.t = 0;
      }
      return;
    }
    if (c.left > 0) return;
    const r = Math.random();
    if (r < 0.35) {
      c.clip = '04_Hop_Forward';
      c.dir = c.x < c.x0 + 100 ? 1 : c.x > c.x1 - 100 ? -1 : Math.random() < 0.5 ? 1 : -1;
      c.left = (creatureClipLen('rabbit', c.clip) || 1.3) * (1 + Math.floor(Math.random() * 3));
    } else {
      c.clip = pick(['01_Idle_Breath', '02_Nose_Sniff', '03_Ear_Listen', '06_Groom_Face', '07_Rise_Lookout', '05_Hindfoot_Thump']);
      c.left = creatureClipLen('rabbit', c.clip) || 3;
    }
    c.t = 0;
  }

  private crab(c: Critter, dt: number, heroes: Array<{ x: number; y: number }>): void {
    for (const h of heroes) {
      if (Math.abs(h.x - c.x) < 160 && Math.abs(h.y - c.y) < 120 && c.scared <= 0) {
        c.scared = 2;
        c.dir = h.x > c.x ? -1 : 1;
        c.clip = c.dir < 0 ? '02_Scuttle_L' : '03_Scuttle_R';
        c.t = 0;
        c.left = 2;
      }
    }
    if (c.clip === '02_Scuttle_L' || c.clip === '03_Scuttle_R') {
      c.x += (c.clip === '02_Scuttle_L' ? -1 : 1) * (c.scared > 0 ? 75 : 32) * dt;
      if (c.x <= c.x0 + 2) c.clip = '03_Scuttle_R';
      if (c.x >= c.x1 - 2) c.clip = '02_Scuttle_L';
    }
    if (c.left > 0) return;
    const r = Math.random();
    if (r < 0.4) {
      c.clip = c.x < (c.x0 + c.x1) / 2 ? '03_Scuttle_R' : '02_Scuttle_L';
      if (Math.random() < 0.3) c.clip = c.clip === '03_Scuttle_R' ? '02_Scuttle_L' : '03_Scuttle_R';
      c.left = (creatureClipLen('crab', c.clip) || 2) * (1 + Math.floor(Math.random() * 2));
    } else {
      c.clip = pick(['01_Idle', '07_Forage', '04_Display', '05_Pinch', '01_Idle']);
      c.left = creatureClipLen('crab', c.clip) || 3;
    }
    c.t = 0;
  }

  private swim(c: Critter, dt: number, heroes: Array<{ x: number; y: number }>): void {
    for (const h of heroes) {
      if (Math.abs(h.x - c.x) < 150 && h.y > WS - 40 && c.scared <= 0) {
        c.scared = 1.4;
        c.dir = h.x > c.x ? -1 : 1;
        if (c.sp === 'koi') {
          c.clip = '05_Burst';
          c.t = 0;
        }
      }
    }
    const idle = c.clip === '02_Hover' || c.clip === '01_Idle_Breathe';
    const v = c.scared > 0 ? (c.sp === 'koi' ? 170 : 70) : idle ? 0 : c.sp === 'koi' ? 34 : 16;
    c.vx += (c.dir * v - c.vx) * Math.min(1, dt * 2.5);
    c.x += c.vx * dt;
    c.y += Math.sin(c.t * 0.7 + c.x * 0.01) * 6 * dt;
    c.y = Math.max(WS + 14, Math.min(WS + 50, c.y));
    if (c.x <= c.x0 + 5) c.dir = 1;
    if (c.x >= c.x1 - 5) c.dir = -1;
    if (c.left > 0 || c.scared > 0) return;
    c.left = rnd(2.5, 6);
    if (Math.random() < 0.25) c.dir = (-c.dir) as 1 | -1;
    if (c.sp === 'koi') c.clip = pick(['01_Cruise', '01_Cruise', '02_Hover', '03_Carve']);
    else c.clip = Math.random() < 0.25 ? '01_Idle_Breathe' : '05_Swim_Paddle';
    c.t = 0;
  }

  private items(sp: Critter['sp'], camL: number, camR: number): FlockItem[] {
    const out: FlockItem[] = [];
    for (const c of this.list) {
      if (c.sp !== sp || c.x < camL - 60 || c.x > camR + 60) continue;
      // side view: walkers turn their flank to us, the crab faces us and scuttles sideways, swimmers head where they go
      const yaw = sp === 'crab' ? Math.PI / 2 : c.dir > 0 ? 0.25 : Math.PI - 0.25;
      out.push({ id: c.id, sx: c.x, sy: c.y, scale: PPM * c.size, time: c.t, yaw, pitch: 0, roll: 0, clip: c.clip });
    }
    return out;
  }

  /** on the ground (world space, after the platforms): rabbits and crabs with soft contact shadows */
  drawGround(ctx: CanvasRenderingContext2D, camL: number, camR: number): void {
    for (const sp of ['rabbit', 'crab'] as const) {
      if (!wildModelReady(sp)) continue;
      const it = this.items(sp, camL, camR);
      if (!it.length) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (const i of it) {
        ctx.beginPath();
        ctx.ellipse(i.sx, i.sy, sp === 'rabbit' ? 20 : 13, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawFlock3D(ctx, sp, it, { elevation: 0.14, light: 'night' });
    }
  }

  /** under the lake surface (drawn before the water, which tints them): turtles and koi */
  drawUnderwater(ctx: CanvasRenderingContext2D, camL: number, camR: number): void {
    for (const sp of ['turtle', 'koi'] as const) {
      if (!wildModelReady(sp)) continue;
      const it = this.items(sp, camL, camR);
      if (it.length) drawFlock3D(ctx, sp, it, { elevation: 0.2, light: 'night', alpha: 0.9 });
    }
  }
}
