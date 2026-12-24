/**
 * Final Stage opener: a live 3D Western Wyrm blocks the Himalayan pass a few steps in.
 *  - It stalks in from the right and roars (the first fight of the stage waits for it).
 *  - Frost breath: it rears its head and breathes a cone of ice along the ground in front of it.
 *  - Wing gust: it throws its wings open (twice) and the blast shoves the heroes back.
 *  - Tail sweep: it whips its whole body round, the tail clearing everything close by on both sides.
 *  - Charge: it lowers its head and rushes the hero.
 *  - No hit or death clips in the model: hits flash it; beaten, it gives a last roar, turns and stalks off up the pass.
 */

import { clipDuration, drawWild3D, ensureSpecies, wildModelReady, wildModelsFailed, type WildClip } from './wildlife3d';
import type { Player } from './types';

export interface WyrmHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  players(): Player[];
  damagePlayer(amount: number, dir: 1 | -1, p: Player, knockdown: boolean): void;
  spark(x: number, y: number, text: string, color: string): void;
  sound: { roar(): void; hit(): void; breath(): void; gust(): void; slam(): void };
  shake(amount: number): void;
}

type WState = 'enter' | 'roar' | 'stalk' | 'breath' | 'gust' | 'sweep' | 'charge' | 'beaten' | 'leave';

const PPM = 105;
const SCALE = 0.55; // model units -> metres: ~7 m nose to tail, ~2.8 m at the shoulder-wing (1.6x a hero)
const BASE_HP = 46;
const CLIP = { breath: '01_Tidal_Breath', roar: '02_Cliff_Call', gust: '03_Mantle_Display', walk: '04_Shore_Patrol' };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Frost {
  x: number;
  z: number;
  vx: number;
  life: number;
  max: number;
  r: number;
}

export class WyrmBoss {
  private on = false;
  private x = 0;
  private z = 0;
  private yaw = Math.PI;
  private facing: 1 | -1 = -1;
  private spin = 0;
  private state: WState = 'enter';
  private timer = 0;
  private clip = CLIP.walk;
  private t = 0;
  private prev?: string;
  private prevT = 0;
  private blend = 1;
  private speed = 1;
  private hp = BASE_HP;
  private maxHp = BASE_HP;
  private flash = 0;
  private alpha = 1;
  private cooldown = 0;
  private struck = new Set<string>();
  private frost: Frost[] = [];
  private holdX = 0;
  private roared50 = false;
  /** camera x the fight is locked at (the heroes can't scroll past it) */
  lockCam = 0;
  defeated = false;

  constructor(private host: WyrmHost) {}

  get active(): boolean {
    return this.on;
  }

  get failed(): boolean {
    return wildModelsFailed('wyrm');
  }

  get ready(): boolean {
    return wildModelReady('wyrm');
  }

  preload(): void {
    ensureSpecies('wyrm');
  }

  reset(): void {
    this.on = false;
    this.defeated = false;
    this.frost = [];
  }

  spawn(heroes: number): void {
    const h = this.host;
    this.lockCam = h.cameraX();
    const b = h.bounds(h.cameraX() + h.viewW());
    this.on = true;
    this.defeated = false;
    this.x = h.cameraX() + h.viewW() + 200;
    this.z = b.minY + (b.maxY - b.minY) * 0.5;
    this.holdX = h.cameraX() + h.viewW() * 0.7;
    this.facing = -1;
    this.yaw = Math.PI;
    this.spin = 0;
    this.state = 'enter';
    this.clip = CLIP.walk;
    this.t = 0;
    this.prev = undefined;
    this.blend = 1;
    this.speed = 1;
    this.maxHp = Math.round(BASE_HP * (1 + 0.55 * Math.max(0, heroes - 1)));
    this.hp = this.maxHp;
    this.alpha = 1;
    this.cooldown = 1;
    this.roared50 = false;
    this.frost = [];
  }

  private setClip(clip: string, keepTime = false): void {
    if (this.clip === clip) return;
    this.prev = this.clip;
    this.prevT = this.t;
    this.blend = 0;
    this.clip = clip;
    if (!keepTime) this.t = 0;
  }

  private len(clip: string): number {
    return clipDuration('wyrm', clip as WildClip) || 3;
  }

  private nearest(): Player | null {
    let best: Player | null = null;
    let bd = Infinity;
    for (const p of this.host.players()) {
      if (p.lives <= 0) continue;
      const d = Math.hypot(p.x - this.x, (p.z - this.z) * 2);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  private canHit(p: Player): boolean {
    return p.lives > 0 && p.invulnTimer <= 0 && p.yOffset > -70 && p.state !== 'down' && p.state !== 'falling';
  }

  private begin(s: WState, clip: string): void {
    this.state = s;
    this.timer = 0;
    this.struck.clear();
    this.setClip(clip);
  }

  update(dt: number): void {
    if (!this.on) return;
    const h = this.host;
    this.t += dt * this.speed;
    this.blend = Math.min(1, this.blend + dt * 4);
    this.flash = Math.max(0, this.flash - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.speed = 1;
    const k = PPM * h.depthScale(this.z) * SCALE;
    const p = this.nearest();
    switch (this.state) {
      case 'enter':
        this.facing = -1;
        this.setClip(CLIP.walk, true);
        this.x -= 150 * dt;
        if (this.x <= this.holdX) {
          this.begin('roar', CLIP.roar);
        }
        break;
      case 'roar':
        this.timer += dt;
        if (this.timer > 0.7 && this.timer - dt <= 0.7) {
          h.sound.roar();
          h.shake(10);
          h.spark(this.x, this.z - 4.2 * k, 'WESTERN WYRM!', '#7dd3fc');
        }
        if (this.timer >= this.len(CLIP.roar) * 0.95) {
          this.state = 'stalk';
          this.cooldown = 0.6;
        }
        break;
      case 'stalk': {
        if (!p) {
          this.setClip(CLIP.breath, true);
          break;
        }
        const dx = p.x - this.x;
        const dz = p.z - this.z;
        const adx = Math.abs(dx);
        this.facing = (Math.sign(dx) as 1 | -1) || this.facing;
        if (this.cooldown <= 0 && Math.abs(dz) < 70) {
          const r = Math.random();
          const near = adx < 420;
          if (near && r < 0.35) this.begin('sweep', CLIP.walk);
          else if (adx < 560 && r < 0.65) this.begin('breath', CLIP.breath);
          else if (near && r < 0.85) this.begin('gust', CLIP.gust);
          else if (adx > 380) this.begin('charge', CLIP.walk);
          else this.begin('breath', CLIP.breath);
          break;
        }
        // keep a breath's distance from the hero, lining up in depth
        const want = 330;
        const tx = p.x - Math.sign(dx || 1) * want;
        const mx = tx - this.x;
        if (Math.abs(mx) > 14) this.x += Math.sign(mx) * Math.min(80, Math.abs(mx) * 2) * dt;
        this.z += Math.sign(dz) * Math.min(55, Math.abs(dz) * 2) * dt;
        this.setClip(Math.abs(mx) > 14 || Math.abs(dz) > 12 ? CLIP.walk : CLIP.breath, true);
        break;
      }
      case 'breath': {
        // rear back (first second), then breathe ice along the ground in front for ~1.3 s
        this.timer += dt;
        const on = this.timer > 1.0 && this.timer < 2.3;
        if (this.timer > 1.0 && this.timer - dt <= 1.0) h.sound.breath();
        const mouthX = this.x + this.facing * 3.0 * k;
        if (on) {
          for (let i = 0; i < 3; i++) {
            const life = rnd(0.45, 0.7);
            this.frost.push({ x: mouthX, z: this.z + rnd(-8, 8), vx: this.facing * rnd(480, 640), life, max: life, r: rnd(10, 18) });
          }
          for (const q of h.players()) {
            if (!this.canHit(q) || this.struck.has(q.id)) continue;
            const d = (q.x - mouthX) * this.facing;
            if (d > -40 && d < 420 && Math.abs(q.z - this.z) < 60) {
              this.struck.add(q.id);
              h.damagePlayer(14, this.facing, q, true);
              h.spark(q.x, q.z - 130, 'FROST BREATH!', '#7dd3fc');
            }
          }
        }
        if (this.timer >= this.len(CLIP.breath) * 0.95) this.after();
        break;
      }
      case 'gust': {
        // the wings snap open at ~1.4 s and ~2.7 s: each blast shoves the heroes back
        this.timer += dt;
        for (const at of [1.3, 2.6]) {
          if (this.timer > at && this.timer - dt <= at) {
            h.sound.gust();
            h.shake(5);
            this.struck.clear();
            for (const q of h.players()) {
              if (!this.canHit(q)) continue;
              const d = Math.abs(q.x - this.x);
              if (d < 480 && Math.abs(q.z - this.z) < 90) {
                const dir = (q.x >= this.x ? 1 : -1) as 1 | -1;
                q.vx = dir * 520;
                if (d < 300) {
                  h.damagePlayer(8, dir, q, false);
                  h.spark(q.x, q.z - 130, 'WING GUST!', '#e0f2fe');
                }
              }
            }
          }
        }
        if (this.timer >= this.len(CLIP.gust) * 0.95) this.after();
        break;
      }
      case 'sweep': {
        // whip round once (0.25 s wind-up, 0.7 s turn): the tail clears both sides
        this.timer += dt;
        this.speed = 2;
        const u = Math.max(0, Math.min(1, (this.timer - 0.25) / 0.7));
        this.spin = u * Math.PI * 2 * -this.facing;
        if (u > 0.15 && u < 0.9) {
          for (const q of h.players()) {
            if (!this.canHit(q) || this.struck.has(q.id)) continue;
            if (Math.abs(q.x - this.x) < 3.6 * k && Math.abs(q.z - this.z) < 75) {
              this.struck.add(q.id);
              h.damagePlayer(15, (q.x >= this.x ? 1 : -1) as 1 | -1, q, true);
              h.spark(q.x, q.z - 130, 'TAIL SWEEP!', '#f97316');
              h.sound.slam();
            }
          }
        }
        if (u >= 1) {
          this.spin = 0;
          this.after();
        }
        break;
      }
      case 'charge': {
        // head down, rush the hero (about a second), then skid
        this.timer += dt;
        this.speed = 2.4;
        const run = this.timer > 0.35 && this.timer < 1.35;
        if (run) this.x += this.facing * 430 * dt;
        if (run) {
          for (const q of h.players()) {
            if (!this.canHit(q) || this.struck.has(q.id)) continue;
            const d = (q.x - this.x) * this.facing;
            if (d > -60 && d < 2.9 * k && Math.abs(q.z - this.z) < 60) {
              this.struck.add(q.id);
              h.damagePlayer(16, this.facing, q, true);
              h.spark(q.x, q.z - 130, 'WYRM CHARGE!', '#ef4444');
              h.sound.slam();
              h.shake(7);
            }
          }
        }
        if (this.timer > 1.6) this.after();
        break;
      }
      case 'beaten':
        this.timer += dt;
        if (this.timer > 0.6 && this.timer - dt <= 0.6) h.sound.roar();
        if (this.timer >= this.len(CLIP.roar) * 0.95) {
          this.state = 'leave';
          this.facing = 1;
        }
        break;
      case 'leave':
        // turns and stalks off up the pass, fading as it goes
        this.setClip(CLIP.walk, true);
        this.facing = 1;
        this.x += 150 * dt;
        this.alpha = Math.max(0, this.alpha - dt * 0.35);
        if (this.alpha <= 0 || this.x > h.cameraX() + h.viewW() + 500) {
          this.on = false;
          this.defeated = true;
        }
        break;
    }
    // frost particles
    for (let i = this.frost.length - 1; i >= 0; i--) {
      const f = this.frost[i];
      f.life -= dt;
      f.x += f.vx * dt;
      f.vx *= 1 - dt * 1.6;
      f.r += 40 * dt;
      if (f.life <= 0) this.frost.splice(i, 1);
    }
    if (this.state !== 'enter' && this.state !== 'leave') {
      const half = 2.6 * k;
      this.x = Math.max(h.cameraX() + half * 0.6, Math.min(h.cameraX() + h.viewW() - half * 0.6, this.x));
    }
    const b = h.bounds(this.x);
    this.z = Math.max(b.minY + 20, Math.min(b.maxY - 10, this.z));
    if (this.state !== 'sweep') {
      const want = this.facing > 0 ? 0 : Math.PI;
      let d = want - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 4);
    }
  }

  private after(): void {
    this.state = 'stalk';
    this.cooldown = rnd(1.0, 2.0);
    if (!this.roared50 && this.hp < this.maxHp * 0.5) {
      this.roared50 = true;
      this.begin('roar', CLIP.roar);
    }
  }

  hitByAttack(p: Player, reach: number, isSpecial: boolean): void {
    if (!this.on || this.state === 'enter' || this.state === 'beaten' || this.state === 'leave') return;
    const id = 'wyrm_boss';
    if (p.attackHitIds.has(id)) return;
    const k = PPM * this.host.depthScale(this.z) * SCALE;
    // its body is long: the hit lands anywhere along it
    const half = 2.4 * k;
    if (Math.abs(p.z - this.z) > 70 + (isSpecial ? 30 : 0)) return;
    const dx = this.x - p.x;
    const ok = isSpecial ? Math.abs(dx) <= reach + half : dx * p.facing >= -half && dx * p.facing <= reach + half;
    if (!ok) return;
    p.attackHitIds.add(id);
    this.hp -= isSpecial ? 4 : 1;
    this.flash = 0.18;
    this.host.sound.hit();
    if (this.hp <= 0) {
      this.begin('beaten', CLIP.roar);
      this.spin = 0;
      this.host.spark(this.x, this.z - 4 * k, 'THE WYRM RETREATS!', '#facc15');
      this.host.shake(8);
    }
  }

  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    if (!this.on || !wildModelReady('wyrm')) return [];
    return [{ z: this.z, draw: () => this.draw(ctx) }];
  }

  private draw(ctx: CanvasRenderingContext2D): void {
    const h = this.host;
    const ds = h.depthScale(this.z);
    const sx = this.x - h.cameraX();
    const vw = h.viewW();
    const k = PPM * ds * SCALE;
    drawWild3D(ctx, {
      id: 'wyrm_boss',
      species: 'wyrm',
      screenX: sx,
      groundY: this.z,
      pxPerM: k,
      clip: this.clip as WildClip,
      time: this.t,
      prevClip: this.prev as WildClip | undefined,
      prevTime: this.prevT,
      blend: this.blend,
      yaw: this.yaw + this.spin,
      pitch: 0,
      roll: 0,
      azimuth: -((sx - vw / 2) / vw) * 0.4,
      elevation: 0.2,
      flash: this.flash,
      tint: this.flash > 0.08,
      alpha: this.alpha,
    });
    this.drawFrost(ctx);
    if (this.state !== 'leave') this.drawBar(ctx, sx, this.z - 5.9 * k, ds);
  }

  private drawFrost(ctx: CanvasRenderingContext2D): void {
    if (!this.frost.length) return;
    const camX = this.host.cameraX();
    const k = PPM * this.host.depthScale(this.z) * SCALE;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.frost) {
      const a = Math.max(0, f.life / f.max);
      // from the mouth height down to the ground as it travels
      const travel = 1 - a;
      const y = f.z - (2.6 - 2.2 * travel) * k;
      const g = ctx.createRadialGradient(f.x - camX, y, 0, f.x - camX, y, f.r);
      g.addColorStop(0, `rgba(224, 242, 254, ${0.55 * a})`);
      g.addColorStop(0.6, `rgba(125, 211, 252, ${0.3 * a})`);
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x - camX, y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBar(ctx: CanvasRenderingContext2D, sx: number, ty: number, ds: number): void {
    const w = 170 * ds;
    ctx.save();
    ctx.globalAlpha = 0.9 * this.alpha;
    ctx.font = `bold ${Math.max(10, Math.round(12 * ds))}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillStyle = '#bae6fd';
    ctx.strokeText('WESTERN WYRM', sx, ty - 10);
    ctx.fillText('WESTERN WYRM', sx, ty - 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(sx - w / 2 - 2, ty - 2, w + 4, 10);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(sx - w / 2, ty, w * Math.max(0, this.hp / this.maxHp), 6);
    ctx.restore();
  }
}
