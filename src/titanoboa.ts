/**
 * Chitwan: the titanoboa crossing. When everyone reaches the river bottom, a ~22 m snake (longer than the screen) swims
 * slowly across from right to left down the middle of the river: its head just out of the water, humps of its back
 * breaking the surface, the rest a dark shape below. Every part of the body follows the winding path the head took, at
 * one steady pace. It hisses as it enters and again halfway.
 *
 * First the heroes freeze, back off to a spot by the banks that the snake never touches, and a herd of wild boars runs
 * past in a panic (boarStampede.ts). Then it comes. It never attacks, but it is solid: anyone still in its way (a friend
 * joining in the middle of the scene) is shoved aside. The heroes stand frozen in fear and talk over the comms; when it is gone they have a short word about it. Fish, turtles, koi and ducks flee from it (see `threat`).
 */

import { drawSnake3D, ensureSnake, GROUND_TILT, releaseSnake3D, snakeFailed, snakeReady, type Spine } from './titanoboa3d';

export interface BoaHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  /** the living heroes themselves: the snake moves them out of its way */
  players(): Array<{ x: number; z: number }>;
  ripple(x: number, z: number, big: boolean): void;
  hiss(): void;
  /** the snake comes into view */
  arrive(): void;
  /** the boars that run from it, just ahead of it */
  herd: { readonly ready: boolean; readonly failed: boolean; readonly passed: boolean; start(laneZ: number): void };
  /** it bumped into a hero */
  bump(x: number, z: number): void;
}

/** where the snake is, for the animals that flee from it (world px) */
export interface BoaThreat {
  headX: number;
  tailX: number;
  z: number;
}

const PPM = 105; // game px per metre (Saroj ~1.75 m = 184 px)
const LENGTH_M = 22;
const GIRTH = 1.2; // a touch stouter than the model
const RADIUS = 0.02 * GIRTH; // body radius, as a share of its length
const POINTS = 97;
const TOTAL = 30; // seconds from nose in to tail out
const WAVE_LEN = 640; // px between two bends of its path
const WAVE_AMP = 34; // px either side of the lane
const HUMP_MID = 0.84; // how deep the middle of its body swims, and how far it rises and sinks from there (body radii)
const HUMP_AMP = 0.52;
const HERO_R = 10; // half the room a hero's feet take (px of depth)
const SOLID = 0.6; // how much of the drawn body's half height is solid (a hero in front of it covers the rest)
const RISE = Math.sqrt(1 - GROUND_TILT * GROUND_TILT); // px up the screen per px of height

const RUMBLE = 1.4; // seconds the ground shakes before the boars come into view
const STEP_SPEED = 165; // px / s the heroes back off at
const STAND_GAP = 66; // px between two heroes on the same bank

/** 'clear': the heroes back off; 'herd': the boars run past */
type Phase = 'idle' | 'wait' | 'clear' | 'herd' | 'swim' | 'done';

export class TitanoboaCrossing {
  phase: Phase = 'idle';
  /** the nose's world x */
  headX = 0;
  private laneZ = 0;
  private k = 1; // depth scale of its lane
  private v = 0;
  private t = 0;
  private hissed = false;
  private waitT = 0;
  private rippleT = 0;
  private ringT = 0;
  private rings: Array<{ x: number; z: number; t: number; big: boolean }> = [];
  /** when the snake last pushed each hero */
  private touched = new Map<object, number>();
  /** world x / z and height of the body, nose first (rebuilt every update) */
  private spine: Spine = { x: new Float32Array(POINTS), z: new Float32Array(POINTS), h: new Float32Array(POINTS), length: 1 };
  /** where each hero stands while it passes, and who is still walking there */
  private spots = new Map<object, { x: number; z: number }>();
  private stepping = new Set<object>();
  private screenX = new Float32Array(POINTS);
  private warmed = false;

  constructor(private host: BoaHost) {}

  reset(): void {
    this.phase = 'idle';
    this.warmed = false;
    this.rings = [];
    this.touched.clear();
    this.spots.clear();
    this.stepping.clear();
    releaseSnake3D(); // (its own renderer: freed between stages, warmed again by preload)
  }

  preload(): void {
    ensureSnake();
    // once it has loaded, draw it once off screen: shaders compile and its frame is sized before the scene starts
    if (!this.warmed && snakeReady()) {
      this.warmed = true;
      const cx = document.createElement('canvas').getContext('2d');
      if (cx) {
        this.place();
        this.toScreen();
        this.drawBody(cx);
      }
    }
  }

  /** the heroes stand frozen while it crosses */
  get active(): boolean {
    return this.phase !== 'idle' && this.phase !== 'done';
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  get threat(): BoaThreat | null {
    return this.phase === 'swim' ? { headX: this.headX, tailX: this.spine.x[POINTS - 1], z: this.laneZ } : null;
  }

  /** this hero is on the move: backing off to a safe spot, or pushed aside by the snake */
  isMoving(p: object): boolean {
    return this.stepping.has(p) || this.phase === 'swim' && this.t - (this.touched.get(p) ?? -9) < 0.15;
  }

  /** begin: returns false when the model can never show (load failed), so the caller just skips the scene */
  start(): boolean {
    if (snakeFailed()) {
      this.phase = 'done';
      return false;
    }
    ensureSnake();
    this.phase = 'wait';
    this.waitT = 0;
    return true;
  }

  /** put it just off the right edge, a little to the far side of mid-river (clear of the comms box): there is room for
   *  a hero on either side */
  private place(): void {
    const h = this.host;
    const vw = h.viewW();
    const b = h.bounds(h.cameraX() + vw / 2);
    this.laneZ = b.minY + (b.maxY - b.minY) * 0.4;
    this.k = h.depthScale(this.laneZ);
    this.spine.length = PPM * LENGTH_M * this.k;
    this.headX = h.cameraX() + vw + 40;
    this.t = 0;
    this.buildSpine();
    this.v = (vw + 80 + this.spine.x[POINTS - 1] - this.headX) / TOTAL;
  }

  private begin(): void {
    this.place();
    this.hissed = false;
    this.rings = [];
    this.touched.clear();
    this.stepping.clear();
    this.phase = 'swim';
    this.host.arrive();
    this.host.hiss();
  }

  /** pick everyone's spot: the nearer bank, clear of the snake however deep or high its body passes there */
  private planSpots(): void {
    const h = this.host;
    const lo = h.cameraX() + 70;
    const hi = h.cameraX() + h.viewW() - 70;
    const R = this.spine.length * RADIUS;
    const room = R * SOLID + HERO_R + 5;
    const far = (x: number) => Math.min(this.pathZ(x) + R * 0.05 * RISE - room, this.laneZ - 72);
    const near = (x: number) => Math.max(this.pathZ(x) + R * (HUMP_MID + HUMP_AMP) * RISE + room, this.laneZ + 124);
    const banks: Array<Array<{ p: { x: number; z: number }; x: number }>> = [[], []];
    for (const p of h.players()) {
      const b = h.bounds(p.x);
      const x = Math.max(lo, Math.min(hi, p.x));
      const f = far(x) >= b.minY ? Math.abs(p.z - far(x)) : Infinity;
      const n = near(x) <= b.maxY ? Math.abs(p.z - near(x)) : Infinity;
      banks[n < f ? 1 : 0].push({ p, x });
    }
    banks.forEach((bank, side) => {
      bank.sort((a, b) => a.x - b.x);
      for (let i = 1; i < bank.length; i++) bank[i].x = Math.max(bank[i].x, bank[i - 1].x + STAND_GAP);
      for (let i = bank.length - 1; i >= 0; i--) bank[i].x = Math.min(bank[i].x, i === bank.length - 1 ? hi : bank[i + 1].x - STAND_GAP);
      for (const { p, x } of bank) {
        const b = h.bounds(x);
        // (already further out than needed: stay there)
        const z = side ? Math.max(p.z, near(x)) : Math.min(p.z, far(x));
        this.spots.set(p, { x, z: Math.max(b.minY, Math.min(b.maxY, z)) });
      }
    });
  }

  /** walk everyone to their spot; true when all have arrived */
  private stepAside(dt: number): boolean {
    this.stepping.clear();
    for (const p of this.host.players()) {
      const s = this.spots.get(p);
      if (!s) continue;
      const dx = s.x - p.x;
      const dz = s.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.5) continue;
      const u = Math.min(1, (STEP_SPEED * dt) / d);
      p.x += dx * u;
      p.z += dz * u;
      if (u < 1) this.stepping.add(p);
    }
    return this.stepping.size === 0;
  }

  /** the winding path is fixed in the river: the body slides along it, so no part of it ever skids sideways */
  private pathZ(x: number): number {
    return this.laneZ + WAVE_AMP * this.k * Math.sin((x * Math.PI * 2) / WAVE_LEN);
  }

  private pathSlope(x: number): number {
    return (((WAVE_AMP * this.k * Math.PI * 2) / WAVE_LEN) * Math.cos((x * Math.PI * 2) / WAVE_LEN)) / GROUND_TILT;
  }

  private buildSpine(): void {
    const sp = this.spine;
    const step = sp.length / (POINTS - 1);
    const R = sp.length * RADIUS;
    let x = this.headX;
    for (let i = 0; i < POINTS; i++) {
      if (i > 0) x += step / Math.hypot(1, this.pathSlope(x + step * 0.4));
      const s = i / (POINTS - 1);
      sp.x[i] = x;
      sp.z[i] = this.pathZ(x);
      // humps of the back rise out of the water and sink again, drifting slowly along the body; the head rides high
      const body = R * (-HUMP_MID + HUMP_AMP * Math.sin(s * Math.PI * 2 * 3.4 - 1.9 - this.t * 0.55));
      const head = R * (-0.12 + 0.07 * Math.sin(this.t * 1.3));
      const w = Math.min(1, Math.max(0, (s - 0.05) / 0.09));
      sp.h[i] = head + (body - head) * w * w * (3 - 2 * w);
    }
  }

  /** where the middle of the body is seen at world x: the deeper it swims, the lower on the screen it shows */
  centerAt(x: number): number {
    const sp = this.spine;
    let i = 0;
    while (i < POINTS - 2 && sp.x[i + 1] < x) i++;
    const u = Math.min(1, Math.max(0, (x - sp.x[i]) / (sp.x[i + 1] - sp.x[i])));
    return this.pathZ(x) - (sp.h[i] + (sp.h[i + 1] - sp.h[i]) * u) * RISE;
  }

  /** the room the snake takes either side of centerAt(x), a hero's feet included (0 = nothing there) */
  halfWidthAt(x: number): number {
    const sp = this.spine;
    const R = sp.length * RADIUS;
    const nose = x - (sp.x[0] - HERO_R * 2);
    const tail = sp.x[POINTS - 1] - x;
    if (nose <= 0 || tail <= 0) return 0;
    // rounded at the nose, narrowing over the last third to the tail tip
    const n = Math.min(1, nose / (R * 2.2));
    const taper = Math.min(1, tail / (sp.length * 0.3));
    return (R * SOLID * (0.25 + 0.75 * taper) + HERO_R) * Math.sin((n * Math.PI) / 2) * Math.min(1, tail / 60);
  }

  /** nobody stands inside the snake: move them to the side of it they are on */
  private shove(): void {
    for (const p of this.host.players()) {
      const hw = this.halfWidthAt(p.x);
      if (hw <= 0) continue;
      const c = this.centerAt(p.x);
      const off = p.z - c;
      if (Math.abs(off) >= hw) continue;
      const b = this.host.bounds(p.x);
      let side = off >= 0 ? 1 : -1;
      if (side > 0 ? c + hw > b.maxY : c - hw < b.minY) side = -side;
      p.z = Math.max(b.minY, Math.min(b.maxY, c + side * hw));
      // (a splash and a thud for each new push, not for every ripple of the same one)
      if (this.t - (this.touched.get(p) ?? -9) > 2) this.host.bump(p.x, p.z);
      this.touched.set(p, this.t);
    }
  }

  /** returns true on the frame the snake has gone (the caller starts the after-talk) */
  update(dt: number): boolean {
    const h = this.host;
    if (this.phase === 'wait') {
      // a few seconds for the models to arrive, else skip the scene (or just the boars)
      this.waitT += dt;
      const herd = h.herd;
      if (snakeReady() && (herd.ready || herd.failed || this.waitT > 4)) {
        this.place();
        this.spots.clear();
        this.planSpots();
        this.phase = 'clear';
        this.waitT = 0;
      }
      else if (this.waitT > 6 || snakeFailed()) {
        this.phase = 'done';
        return true;
      }
      return false;
    }
    if (this.phase === 'clear') {
      this.waitT += dt;
      if (!this.stepAside(dt)) return false;
      if (!h.herd.ready) this.begin();
      else if (this.waitT >= RUMBLE) {
        this.phase = 'herd';
        h.herd.start(this.laneZ);
      }
      return false;
    }
    if (this.phase === 'herd') {
      if (h.herd.passed) this.begin();
      return false;
    }
    if (this.phase !== 'swim') return false;
    this.t += dt;
    this.headX -= this.v * dt;
    this.buildSpine();
    this.shove();
    const camX = h.cameraX();
    const vw = h.viewW();
    if (!this.hissed && this.headX - camX < vw * 0.5) {
      this.hissed = true;
      h.hiss();
    }
    // rings spreading off the head and from the humps
    this.ringT -= dt;
    if (this.ringT <= 0) {
      this.ringT = 0.24;
      this.rings.push({ x: this.headX + 14, z: this.pathZ(this.headX), t: 0, big: true });
      const i = Math.floor(Math.random() * POINTS);
      if (this.spine.h[i] > -this.spine.length * RADIUS) this.rings.push({ x: this.spine.x[i], z: this.spine.z[i], t: 0, big: false });
    }
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < 1.6);
    this.rippleT -= dt;
    if (this.rippleT <= 0) {
      this.rippleT = 0.5;
      h.ripple(this.headX, this.pathZ(this.headX), true);
    }
    if (this.spine.x[POINTS - 1] < camX - 40) {
      this.phase = 'done';
      this.touched.clear();
      releaseSnake3D(); // the crossing is over: free its renderer
      return true;
    }
    return false;
  }

  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    if (this.phase !== 'swim') return [];
    return [
      {
        z: this.laneZ,
        draw: () => {
          this.toScreen();
          this.drawRings(ctx);
          this.drawBowWave(ctx, -1);
          if (this.drawBody(ctx)) this.drawFoam(ctx);
          this.drawBowWave(ctx, 1);
        },
      },
    ];
  }

  private toScreen(): void {
    const camX = this.host.cameraX();
    for (let i = 0; i < POINTS; i++) this.screenX[i] = this.spine.x[i] - camX;
  }

  private drawBody(ctx: CanvasRenderingContext2D): boolean {
    const sp = this.spine;
    return drawSnake3D(ctx, {
      spine: { x: this.screenX, z: sp.z, h: sp.h, length: sp.length },
      laneZ: this.laneZ,
      viewW: this.host.viewW(),
      reach: Math.ceil(WAVE_AMP * this.k + sp.length * RADIUS * 3.2),
      girth: GIRTH,
      radius: sp.length * RADIUS,
    });
  }

  private drawRings(ctx: CanvasRenderingContext2D): void {
    const camX = this.host.cameraX();
    ctx.save();
    ctx.lineWidth = 2;
    for (const r of this.rings) {
      const u = r.t / 1.6;
      const rx = (r.big ? 26 + u * 120 : 16 + u * 70) * this.k;
      ctx.strokeStyle = `rgba(224, 242, 254, ${((1 - u) * (r.big ? 0.42 : 0.3)).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(r.x - camX, r.z, rx, rx * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** the wave its head pushes aside: far side (-1, behind the body) or near side (1), thinning out as it spreads */
  private drawBowWave(ctx: CanvasRenderingContext2D, side: -1 | 1): void {
    const R = this.spine.length * RADIUS;
    const at = (i: number): [number, number] => {
      const j = 1 + i;
      const spread = R * GROUND_TILT * (0.5 + i * 0.16) + Math.sin(this.t * 4 + i * 0.8) * 1.5;
      return [this.screenX[j], this.pathZ(this.spine.x[j]) + side * spread];
    };
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const fade = 1 - i / 11;
      ctx.strokeStyle = `rgba(236, 248, 255, ${(fade * 0.34).toFixed(3)})`;
      ctx.lineWidth = 1.5 + fade * 1.5;
      ctx.beginPath();
      ctx.moveTo(...at(i));
      ctx.lineTo(...at(i + 1));
      ctx.stroke();
    }
    ctx.restore();
  }

  /** foam lapping along the near side wherever the body breaks the surface */
  private drawFoam(ctx: CanvasRenderingContext2D): void {
    const sp = this.spine;
    const R = sp.length * RADIUS;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 2; i < POINTS - 4; i++) {
      // how much of the body is out of the water here (0..1): the foam fades in and out with it
      const out = Math.min(1, Math.max(0, (sp.h[i] + R * 0.95) / (R * 0.5)));
      if (out <= 0.02) continue;
      const y = (j: number) => {
        const w = Math.sqrt(Math.max(0, R * R - sp.h[j] * sp.h[j]));
        return sp.z[j] + w * GROUND_TILT + 2 + Math.sin(this.t * 3 + j * 0.9) * 1.5;
      };
      ctx.strokeStyle = `rgba(240, 250, 255, ${(out * 0.42).toFixed(3)})`;
      ctx.lineWidth = 2 + out * 1.5;
      ctx.beginPath();
      ctx.moveTo(this.screenX[i], y(i));
      ctx.lineTo(this.screenX[i + 1], y(i + 1));
      ctx.stroke();
    }
    ctx.restore();
  }
}
