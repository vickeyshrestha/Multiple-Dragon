/**
 * Stage 4 (Chitwan): bears locked up in old circus wagons (live 3D). The heroes can smash the bars, under the same
 * "FREE ME" sign as the caged street animals, but a freed bear is still a wild bear: it leaps out, roars and goes for
 * whoever is nearest, heroes and enemies alike (wildlife.ts has its brain). Bears only come out of these wagons.
 */
import type { Player } from './types';
import { drawFreeMeSign, type PetWave } from './streetPets';
import { drawWild3D, warmSpecies, wildModelReady, type WildClip } from './wildlife3d';

/** px per metre at depth 1: the bears' own scale in wildlife.ts (66 x 1.5), so it does not change size as it gets out */
const PPM = 99;
/** the model, a touch larger so the bear has headroom; its floor and its top (m) */
const SIZE = 1.06;
export const WAGON_FLOOR = 1.21 * SIZE;
const WAGON_TOP = 2.7 * SIZE;
const WAGON_HALF = 1.6 * SIZE;
const HITS = 6;
const BURST = 0.8;

export interface BearCageHost {
  cameraX(): number;
  viewW(): number;
  laneTop(): number;
  laneBottom(): number;
  depthScale(z: number): number;
  players(): Player[];
  spark(x: number, y: number, text: string, color: string): void;
  /** the bear is out: from here on it is one of the stage's predators */
  release(x: number, z: number, yaw: number, floor: number): void;
  sound: { cage(broken: boolean): void; growl(): void };
}

interface Wagon {
  id: string;
  x: number;
  z: number;
  hp: number;
  shake: number;
  /** seconds since it burst open, 0 = locked */
  broke: number;
  /** the bear inside: heading and clips */
  yaw: number;
  clip: WildClip;
  t: number;
  prev: WildClip;
  prevT: number;
  blend: number;
  rest: number;
  growl: number;
}

export class BearCages {
  private wagons: Wagon[] = [];
  private bits: Array<{ x: number; y: number; vx: number; vy: number; rot: number; vr: number; len: number; life: number }> = [];
  private ctx: CanvasRenderingContext2D | null = null;
  private seq = 0;

  constructor(private host: BearCageHost) {}

  get active(): boolean {
    return this.wagons.length > 0;
  }

  /** New stage: two (sometimes three) of the waves on the flat road still ahead get a wagon. */
  reset(stage: number, waves: PetWave[], flatEnd: number): void {
    this.wagons = [];
    this.bits = [];
    if (stage !== 4) return;
    // not the first wave, nor the last one before the river (the robot's)
    const pool = waves.slice(1).filter((w) => !w.cleared && !w.spawned && w.lockX + 1800 < flatEnd);
    const n = Math.min(pool.length, Math.random() < 0.35 ? 3 : 2);
    if (n) warmSpecies(['bear', 'wagon']);
    for (let i = 0; i < n; i++) {
      const w = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const lt = this.host.laneTop();
      this.wagons.push({
        id: `wagon${++this.seq}`,
        x: w.triggerX + 130 + Math.random() * 120,
        // at the far side of the road, out of the way of the fight
        z: lt + (this.host.laneBottom() - lt) * (0.24 + Math.random() * 0.1),
        hp: HITS,
        shake: 0,
        broke: 0,
        yaw: Math.random() < 0.5 ? 0.16 : Math.PI - 0.16,
        clip: 'idle',
        t: Math.random() * 2,
        prev: 'idle',
        prevT: 0,
        blend: 1,
        rest: 2 + Math.random() * 2,
        growl: 0.5,
      });
    }
  }

  private onScreen(x: number, pad: number): boolean {
    const cx = this.host.cameraX();
    return x > cx - pad && x < cx + this.host.viewW() + pad;
  }

  private setClip(w: Wagon, clip: WildClip): void {
    if (w.clip === clip) return;
    w.prev = w.clip;
    w.prevT = w.t;
    w.clip = clip;
    w.t = 0;
    w.blend = 0;
  }

  update(dt: number): void {
    for (const w of this.wagons) {
      w.shake = Math.max(0, w.shake - dt * 4);
      if (w.broke) {
        w.broke += dt;
        continue;
      }
      w.t += dt;
      w.prevT += dt;
      w.blend = Math.min(1, w.blend + dt / 0.25);
      w.rest -= dt;
      w.growl -= dt;
      if (w.rest <= 0) {
        this.setClip(w, w.clip === 'idle' && Math.random() < 0.5 ? 'lie-down' : 'idle');
        w.rest = 3.5 + Math.random() * 3;
      }
      // somebody comes near: up on its feet and roaring at them
      const near = this.host.players().some((h) => h.lives > 0 && Math.abs(h.x - w.x) < 420);
      if (near && w.growl <= 0 && this.onScreen(w.x, -60)) {
        this.host.sound.growl();
        this.setClip(w, 'roar');
        w.growl = 4 + Math.random() * 3;
        w.rest = 1.6;
      }
    }
    for (const b of this.bits) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 1300 * dt;
      b.rot += b.vr * dt;
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    const cx = this.host.cameraX();
    this.wagons = this.wagons.filter((w) => w.x > cx - 1600);
  }

  /** A hero attack: a few hits break the bars, and the bear is out. */
  hitByAttack(h: Player, reach: number, isSpecial: boolean): void {
    for (const w of this.wagons) {
      if (w.broke || h.attackHitIds.has(w.id)) continue;
      const ds = this.host.depthScale(w.z);
      const half = (WAGON_HALF * PPM + 10) * ds;
      if (Math.abs(w.z - h.z) > 62 + (isSpecial ? 24 : 0)) continue;
      const dx = w.x - h.x;
      if (!(isSpecial ? Math.abs(dx) <= reach + half : dx * h.facing >= -half && dx * h.facing <= reach + half)) continue;
      h.attackHitIds.add(w.id);
      w.hp -= isSpecial ? 2 : 1;
      w.shake = 1;
      const top = w.z - WAGON_TOP * PPM * ds - 10;
      if (w.hp > 0) {
        this.host.sound.cage(false);
        this.host.spark(w.x, top, 'CLANG!', '#cbd5e1');
        continue;
      }
      this.host.sound.cage(true);
      this.host.spark(w.x, top, 'FREED!', '#4ade80');
      w.broke = 0.001;
      this.host.release(w.x, w.z, w.yaw, WAGON_FLOOR);
      for (let i = 0; i < 16; i++) {
        this.bits.push({
          x: w.x + (Math.random() * 2 - 1) * half * 0.9,
          y: w.z - (WAGON_FLOOR + Math.random() * (WAGON_TOP - WAGON_FLOOR)) * PPM * ds,
          vx: (Math.random() - 0.5) * 620,
          vy: -160 - Math.random() * 420,
          rot: Math.PI / 2 + (Math.random() - 0.5) * 0.6,
          vr: (Math.random() - 0.5) * 16,
          len: (60 + Math.random() * 70) * ds,
          life: 0.8 + Math.random() * 0.4,
        });
      }
    }
  }

  setContext(ctx: CanvasRenderingContext2D): void {
    this.ctx = ctx;
  }

  drawables(): Array<{ z: number; draw: () => void }> {
    const out: Array<{ z: number; draw: () => void }> = [];
    for (const w of this.wagons) if (this.onScreen(w.x, 330)) out.push({ z: w.z, draw: () => this.drawWagon(w) });
    const locked = this.wagons.filter((w) => !w.broke && this.onScreen(w.x, 60));
    if (locked.length) {
      out.push({
        z: 99998,
        draw: () => {
          if (!this.ctx || !wildModelReady('wagon') || !wildModelReady('bear')) return;
          for (const w of locked) drawFreeMeSign(this.ctx, w.x - this.host.cameraX(), w.z - (WAGON_TOP + 0.3) * PPM * this.host.depthScale(w.z), this.host.viewW());
        },
      });
    }
    if (this.bits.length) out.push({ z: 99999, draw: () => this.drawBits() });
    return out;
  }

  private drawWagon(w: Wagon): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const ds = this.host.depthScale(w.z);
    const vw = this.host.viewW();
    const sx = w.x - this.host.cameraX();
    const lt = this.host.laneTop();
    const depthT = Math.max(0, Math.min(1, (w.z - lt) / Math.max(1, this.host.laneBottom() - lt)));
    const view = {
      screenX: sx + Math.sin(performance.now() / 22) * w.shake * 4,
      groundY: w.z,
      pxPerM: PPM * ds,
      azimuth: -((sx - vw / 2) / vw) * 0.55,
      elevation: ((9 + 10 * depthT) * Math.PI) / 180,
    };
    const wagon = (part: string[], more: { alpha?: number; lift?: number; pitch?: number; shadow?: boolean } = {}) =>
      drawWild3D(ctx, { ...view, id: w.id, species: 'wagon', clip: 'idle', time: 0, yaw: 0.1, pitch: 0, roll: 0, stretch: [SIZE, SIZE, SIZE], part, ...more });
    if (w.broke) {
      // the wreck stays; its roof flies off
      wagon(['base']);
      const u = w.broke / BURST;
      if (u < 1) wagon(['roof'], { alpha: Math.min(1, 2 - 2 * u), lift: 1.3 * Math.sin(u * 2.2), pitch: -0.7 * u, shadow: false });
      return;
    }
    wagon(['base', 'back']);
    drawWild3D(ctx, {
      ...view,
      id: `${w.id}_bear`,
      species: 'bear',
      frame: 'wagon', // (the very same camera, so it stands on the wagon's floor)
      clip: w.clip,
      time: w.t,
      prevClip: w.prev,
      prevTime: w.prevT,
      blend: w.blend,
      yaw: w.yaw,
      pitch: 0,
      roll: 0,
      lift: WAGON_FLOOR,
      shadow: false,
    });
    wagon(['front', 'roof'], { shadow: false });
  }

  private drawBits(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const cx = this.host.cameraX();
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#71767e';
    ctx.lineWidth = 5;
    for (const b of this.bits) {
      ctx.globalAlpha = Math.min(1, b.life * 2);
      const dx = Math.cos(b.rot) * b.len * 0.5;
      const dy = Math.sin(b.rot) * b.len * 0.5;
      ctx.beginPath();
      ctx.moveTo(b.x - cx - dx, b.y - dy);
      ctx.lineTo(b.x - cx + dx, b.y + dy);
      ctx.stroke();
    }
    ctx.restore();
  }
}
