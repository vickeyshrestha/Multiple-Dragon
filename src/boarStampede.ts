/**
 * Chitwan: the wild boar stampede. Just before the titanoboa shows up, a herd of 15 bursts in from the right, tears
 * through the shallows and is gone past the left edge: running from something. They only run: nobody gets hurt, and
 * they swerve around the heroes.
 */

import { drawFlock3D, ensureSpecies, warmSpecies, wildModelReady, wildModelsFailed, type FlockItem } from './wildlife3d';

export interface StampedeHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  /** the living heroes: the herd parts around them */
  players(): Array<{ x: number; z: number }>;
  splash(x: number, z: number, droplets: number): void;
  /** lay the river over the legs of a wading body */
  wade(sx: number, footY: number, ds: number, halfW: number, depth: number): void;
  squeal(): void;
}

interface Boar {
  id: string;
  row: number;
  x: number;
  z: number;
  /** the line it wants to run along */
  lineZ: number;
  speed: number;
  size: number;
  t: number;
  yaw: number;
  splashT: number;
  seed: number;
}

const PX_PER_M = 105 * 1.3; // (drawn a little larger than life, like the other Chitwan boars)
const COUNT = 15;
const ROWS = 5;
/** the strip they run in, px either side of the lane they are given */
const BAND = [-36, 88];
const GAP = 165; // px between two boars on the same line
const HERO_ROOM = 34; // px of depth kept from a hero

export class BoarStampede {
  private boars: Boar[] = [];
  private squealT = 0;
  /** boars set up ahead of time */
  private warmed = 0;
  private warmCtx: CanvasRenderingContext2D | null = null;

  constructor(private host: StampedeHost) {}

  reset(): void {
    this.boars = [];
    this.warmed = 0;
  }

  /** call every frame on the way there: loads the model, then sets up one boar per frame so the herd starts without a hitch */
  preload(): void {
    ensureSpecies('boarherd');
    warmSpecies(['boarherd']);
    if (!this.ready || this.warmed >= COUNT) return;
    this.warmCtx ??= document.createElement('canvas').getContext('2d');
    if (!this.warmCtx) return;
    drawFlock3D(this.warmCtx, 'boarherd', [{ id: `herd${this.warmed++}`, sx: 0, sy: 0, scale: 60, time: 0, yaw: Math.PI, pitch: 0, roll: 0, clip: 'run' }], { elevation: 0.24 });
  }

  get ready(): boolean {
    return wildModelReady('boarherd');
  }

  get failed(): boolean {
    return wildModelsFailed('boarherd');
  }

  get active(): boolean {
    return this.boars.length > 0;
  }

  /** the herd is mostly through: only its tail is still on the left part of the screen */
  get passed(): boolean {
    const line = this.host.cameraX() + this.host.viewW() * 0.4;
    return this.boars.every((b) => b.x < line);
  }

  movers(): Array<{ x: number; z: number }> {
    return this.boars;
  }

  start(laneZ: number): void {
    const from = this.host.cameraX() + this.host.viewW() + 140;
    this.squealT = 0.3;
    this.boars = [];
    for (let i = 0; i < COUNT; i++) {
      const row = (i * 2) % ROWS; // (neighbours in the herd run on different lines)
      const lineZ = laneZ + BAND[0] + ((BAND[1] - BAND[0]) * row) / (ROWS - 1) + (Math.random() - 0.5) * 8;
      this.boars.push({
        id: `herd${i}`,
        row,
        x: from + i * 78 + Math.random() * 50,
        z: lineZ,
        lineZ,
        speed: 540 + Math.random() * 90,
        size: i % 5 === 3 ? 0.68 + Math.random() * 0.08 : 0.9 + Math.random() * 0.2, // (a few young ones among them)
        t: Math.random() * 2,
        yaw: Math.PI,
        splashT: Math.random() * 0.2,
        seed: Math.random() * 10,
      });
    }
  }

  update(dt: number): void {
    if (!this.boars.length) return;
    const h = this.host;
    const camX = h.cameraX();
    const vw = h.viewW();
    const heroes = h.players();
    const ahead: Array<Boar | undefined> = [];
    for (const b of this.boars) {
      b.t += dt * (b.speed / 350);
      let v = b.speed * (1 + 0.07 * Math.sin(b.t * 1.3 + b.seed));
      // never through the one in front on the same line
      const f = ahead[b.row];
      if (f && b.x - f.x < GAP) v = Math.min(v, f.speed * 0.95);
      ahead[b.row] = b;
      b.x -= v * dt;
      // swerve around anyone standing on its line
      let want = b.lineZ + Math.sin(b.t * 0.9 + b.seed) * 5;
      for (const p of heroes) {
        const dx = b.x - p.x;
        if (dx < -110 || dx > 420 || Math.abs(want - p.z) >= HERO_ROOM) continue;
        want = p.z + (want >= p.z ? HERO_ROOM : -HERO_ROOM);
      }
      const step = Math.max(-150 * dt, Math.min(150 * dt, (want - b.z) * Math.min(1, dt * 7)));
      b.z += step;
      const lean = dt > 0 ? Math.atan2(step / dt, v * 0.5) : 0;
      b.yaw += (Math.PI - lean - b.yaw) * Math.min(1, dt * 8);
      b.splashT -= dt;
      if (b.splashT <= 0 && b.x > camX - 80 && b.x < camX + vw + 80) {
        b.splashT = 0.13 + Math.random() * 0.1;
        h.splash(b.x + 30 - Math.random() * 90, b.z, 3);
      }
    }
    this.squealT -= dt;
    if (this.squealT <= 0) {
      this.squealT = 0.45 + Math.random() * 0.6;
      h.squeal();
    }
    this.boars = this.boars.filter((b) => b.x > camX - 220);
  }

  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    const camX = this.host.cameraX();
    const vw = this.host.viewW();
    const seen = this.boars.filter((b) => b.x > camX - 200 && b.x < camX + vw + 200).sort((a, b) => a.z - b.z);
    // boars at about the same depth share one render
    const groups: Boar[][] = [];
    for (const b of seen) {
      const g = groups[groups.length - 1];
      if (g && b.z - g[0].z < 13) g.push(b);
      else groups.push([b]);
    }
    return groups.map((g) => ({ z: g[g.length - 1].z, draw: () => this.drawGroup(ctx, g, camX) }));
  }

  private drawGroup(ctx: CanvasRenderingContext2D, g: Boar[], camX: number): void {
    const items: FlockItem[] = g.map((b) => ({
      id: b.id,
      sx: b.x - camX,
      sy: b.z,
      scale: PX_PER_M * this.host.depthScale(b.z) * b.size,
      time: b.t,
      yaw: b.yaw,
      pitch: 0,
      roll: 0,
      clip: 'run',
    }));
    if (!drawFlock3D(ctx, 'boarherd', items, { elevation: 0.24 })) return;
    for (const b of g) {
      const ds = this.host.depthScale(b.z);
      this.host.wade(b.x - camX, b.z, ds, 78 * b.size * ds, 27 * b.size * ds);
    }
  }
}
