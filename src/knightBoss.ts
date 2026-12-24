/**
 * Stage 3-1 street mini-boss: a live 3D armoured knight with a longsword.
 *  - Once the two street fights are won he marches in alone from the right, plants himself and roars a battle cry.
 *  - He duels the nearest hero: walks up with his guard raised, then picks a slash, an overhead cleave, a spinning cut
 *    (hits both sides), a five-cut combo, or blocks and answers with a parry-riposte. He backs off and taunts.
 *  - Ordinary hits make him flinch (not while he is swinging); every few hits, or one special, knocks him down.
 *  - Beaten, he kneels and plants his sword (the oath of yielding), then fades away: only then the elevator opens.
 */

import { clipDuration, drawWild3D, ensureSpecies, wildModelReady, wildModelsFailed, type WildClip } from './wildlife3d';
import type { Player } from './types';

export interface KnightHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  players(): Player[];
  damagePlayer(amount: number, dir: 1 | -1, p: Player, knockdown: boolean): void;
  spark(x: number, y: number, text: string, color: string): void;
  sound: { slash(): void; clang(): void; hit(): void; roar(): void; whoosh(): void };
  shake(amount: number): void;
}

type KState = 'enter' | 'cry' | 'guard' | 'attack' | 'block' | 'hurt' | 'down' | 'back' | 'taunt' | 'yield' | 'gone';

interface Attack {
  clip: string;
  /** strike windows (s into the clip); each can land once */
  hits: Array<[number, number]>;
  dmg: number;
  reach: number;
  /** also hits behind him (spin) */
  both?: boolean;
  /** steps forward during these windows (px/s) */
  lunge?: number;
  word: string;
  /** knocks the hero off his feet (light cuts only make him flinch); for a combo only its last cut */
  floors?: boolean;
}

const PPM = 105; // px per metre at depth scale 1 (a 1.86 m knight ~ 195 px, Vickey's height)
const CLIP = {
  march: 'km_march_forward_sword',
  idle: 'km_warrior_idle_b_sword',
  walk: 'km_walk_forward_sword',
  back: 'km_walk_backward',
  cry: 'km_battle_cry',
  block: 'km_block',
  hit: 'km_hit_front',
  down: 'km_knockdown_getup',
  taunt: 'km_taunt',
  yield: 'km_kneel_oath',
  dodge: 'km_dodge_back',
};
const ATTACKS: Attack[] = [
  { clip: 'km_attack_slash_sword', hits: [[1.3, 1.75]], dmg: 13, reach: 230, lunge: 120, word: 'SLASH!' },
  { clip: 'km_attack_overhead', hits: [[1.55, 1.95]], dmg: 17, reach: 215, lunge: 60, word: 'CLEAVE!', floors: true },
  { clip: 'km_spin_slash', hits: [[1.0, 1.45]], dmg: 12, reach: 210, both: true, word: 'SPIN CUT!', floors: true },
  { clip: 'km_attack_combo', hits: [[0.45, 0.72], [1.05, 1.28], [1.55, 1.82], [2.55, 2.82], [3.15, 3.38]], dmg: 6, reach: 225, lunge: 70, word: 'COMBO!', floors: true },
];
const RIPOSTE: Attack = { clip: 'km_parry_riposte_sword', hits: [[1.85, 2.2]], dmg: 15, reach: 230, lunge: 90, word: 'RIPOSTE!', floors: true };
const HITS_TO_DOWN = 7;
const BASE_HP = 34;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class KnightBoss {
  private on = false;
  private x = 0;
  private z = 0;
  private yaw = Math.PI;
  private facing: 1 | -1 = -1;
  private state: KState = 'gone';
  private timer = 0;
  private clip = CLIP.march;
  private t = 0;
  private prev?: string;
  private prevT = 0;
  private blend = 1;
  private hp = BASE_HP;
  private maxHp = BASE_HP;
  private stagger = 0;
  private flash = 0;
  private alpha = 1;
  private cooldown = 0;
  private atk: Attack = ATTACKS[0];
  private landed = new Set<number>();
  private blocks = 0;
  private holdX = 0;
  /** done: beaten and gone (or skipped because the model could not load) */
  defeated = false;

  constructor(private host: KnightHost) {}

  get active(): boolean {
    return this.on;
  }

  /** the 3D model could not load: the stage goes on without him */
  get failed(): boolean {
    return wildModelsFailed('knight');
  }

  get ready(): boolean {
    return wildModelReady('knight');
  }

  preload(): void {
    ensureSpecies('knight');
  }

  reset(): void {
    this.on = false;
    this.state = 'gone';
    this.defeated = false;
  }

  /** he marches in from beyond the right edge of the screen; heroes alive scale his health */
  spawn(heroes: number): void {
    const h = this.host;
    const b = h.bounds(h.cameraX() + h.viewW());
    this.on = true;
    this.defeated = false;
    this.x = h.cameraX() + h.viewW() + 70;
    this.z = b.minY + (b.maxY - b.minY) * 0.55;
    this.holdX = h.cameraX() + h.viewW() * 0.72;
    this.facing = -1;
    this.yaw = Math.PI;
    this.state = 'enter';
    this.clip = CLIP.march;
    this.t = 0;
    this.prev = undefined;
    this.blend = 1;
    this.maxHp = Math.round(BASE_HP * (1 + 0.55 * Math.max(0, heroes - 1)));
    this.hp = this.maxHp;
    this.stagger = 0;
    this.alpha = 1;
    this.cooldown = 1.2;
    this.blocks = 0;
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
    return clipDuration('knight', clip as WildClip) || 2;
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

  private startAttack(a: Attack): void {
    this.state = 'attack';
    this.atk = a;
    this.landed.clear();
    this.setClip(a.clip);
    this.timer = 0;
    this.host.sound.whoosh();
  }

  update(dt: number): void {
    if (!this.on) return;
    const h = this.host;
    this.t += dt;
    this.blend = Math.min(1, this.blend + dt * 5);
    this.flash = Math.max(0, this.flash - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    const p = this.nearest();
    switch (this.state) {
      case 'enter': {
        // march in to his spot, sword in hand
        this.facing = -1;
        this.setClip(CLIP.march, true);
        this.x -= 150 * dt;
        if (this.x <= this.holdX) {
          this.state = 'cry';
          this.setClip(CLIP.cry);
          this.timer = 0;
        }
        break;
      }
      case 'cry':
        this.timer += dt;
        if (this.timer > 0.55 && this.timer - dt <= 0.55) {
          h.sound.roar();
          h.shake(6);
          h.spark(this.x, this.z - 215, 'FOR HONOUR!', '#facc15');
        }
        if (this.timer >= this.len(CLIP.cry) * 0.9) {
          this.state = 'guard';
          this.cooldown = 0.6;
        }
        break;
      case 'guard': {
        if (!p) {
          this.setClip(CLIP.idle, true);
          break;
        }
        const dx = p.x - this.x;
        const dz = p.z - this.z;
        const adx = Math.abs(dx);
        this.facing = (Math.sign(dx) as 1 | -1) || this.facing;
        const want = 170;
        const lined = Math.abs(dz) < 40;
        if (this.cooldown <= 0 && adx < want + 70 && lined) {
          const r = Math.random();
          const behind = this.host.players().some((q) => q !== p && q.lives > 0 && (q.x - this.x) * this.facing < 0 && Math.abs(q.x - this.x) < 200 && Math.abs(q.z - this.z) < 45);
          this.startAttack(behind || r < 0.2 ? ATTACKS[2] : r < 0.5 ? ATTACKS[0] : r < 0.75 ? ATTACKS[1] : ATTACKS[3]);
          break;
        }
        // step in on the hero (or keep a sword's length while recovering), lining up in depth
        const tx = p.x - Math.sign(dx || 1) * want;
        const mx = tx - this.x;
        const moving = Math.abs(mx) > 10 || Math.abs(dz) > 10;
        if (Math.abs(mx) > 10) this.x += Math.sign(mx) * Math.min(95, Math.abs(mx) * 3) * dt;
        this.z += Math.sign(dz) * Math.min(60, Math.abs(dz) * 2.5) * dt;
        this.setClip(moving ? (mx * this.facing < 0 ? CLIP.back : CLIP.walk) : CLIP.idle, true);
        break;
      }
      case 'attack': {
        this.timer += dt;
        const a = this.atk;
        a.hits.forEach(([s, e], i) => {
          const inWin = this.timer >= s && this.timer <= e;
          if (inWin && a.lunge) this.x += this.facing * a.lunge * dt;
          if (!inWin || this.landed.has(i)) return;
          for (const q of h.players()) {
            if (q.lives <= 0 || q.invulnTimer > 0 || q.yOffset < -60 || q.state === 'down' || q.state === 'falling') continue;
            const ddx = q.x - this.x;
            const front = ddx * this.facing > -40 && Math.abs(ddx) < a.reach;
            const back = a.both && Math.abs(ddx) < a.reach;
            if ((front || back) && Math.abs(q.z - this.z) < 48) {
              this.landed.add(i);
              h.damagePlayer(a.dmg, (ddx >= 0 ? 1 : -1) as 1 | -1, q, !!a.floors && i === a.hits.length - 1);
              h.spark(q.x, q.z - 130, a.word, '#ef4444');
              h.sound.slash();
              h.shake(a.dmg > 14 ? 7 : 4);
            }
          }
        });
        if (this.timer >= this.len(a.clip) * 0.94) {
          // after a long string he backs off for a breath (sometimes taunting)
          const r = Math.random();
          this.cooldown = rnd(0.9, 1.8);
          if (a === ATTACKS[3] || r < 0.25) {
            this.state = 'back';
            this.timer = rnd(0.8, 1.3);
          } else if (r < 0.37) {
            this.state = 'taunt';
            this.setClip(CLIP.taunt);
            this.timer = 0;
          } else this.state = 'guard';
        }
        break;
      }
      case 'back':
        this.timer -= dt;
        this.setClip(CLIP.back, true);
        if (p) this.facing = p.x >= this.x ? 1 : -1;
        this.x -= this.facing * 85 * dt;
        if (this.timer <= 0) this.state = 'guard';
        break;
      case 'taunt':
        this.timer += dt;
        if (this.timer >= this.len(CLIP.taunt) * 0.9) this.state = 'guard';
        break;
      case 'block':
        // guard up: the blow glances off, then he answers with a parry-riposte
        this.timer += dt;
        if (this.timer > 0.55) this.startAttack(RIPOSTE);
        break;
      case 'hurt':
        this.timer -= dt;
        if (this.timer <= 0) this.state = 'guard';
        break;
      case 'down': {
        this.timer += dt;
        const L = this.len(CLIP.down);
        if (this.timer < 0.8) this.x -= this.facing * 120 * dt * (1 - this.timer / 0.8);
        if (this.timer >= L * 0.95) {
          this.state = 'guard';
          this.stagger = 0;
          this.cooldown = 0.5;
        }
        break;
      }
      case 'yield':
        // he kneels and plants his sword, then fades away
        this.timer += dt;
        if (this.timer > 4.2) this.alpha = Math.max(0, this.alpha - dt * 0.8);
        if (this.alpha <= 0) {
          this.on = false;
          this.state = 'gone';
          this.defeated = true;
        }
        break;
    }
    // stay on screen and on the pavement
    if (this.state !== 'enter') {
      const minX = h.cameraX() + 70;
      const maxX = h.cameraX() + h.viewW() - 70;
      this.x = Math.max(minX, Math.min(maxX, this.x));
    }
    const b = h.bounds(this.x);
    this.z = Math.max(b.minY + 10, Math.min(b.maxY - 6, this.z));
    // turn smoothly toward the side he faces
    const want = this.facing > 0 ? 0 : Math.PI;
    let d = want - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 8);
  }

  /** a hero attack: flinch, block, knockdown or the yield */
  hitByAttack(p: Player, reach: number, isSpecial: boolean): void {
    if (!this.on || this.state === 'enter' || this.state === 'cry' || this.state === 'yield' || this.state === 'down') return;
    const id = 'knight_boss';
    if (p.attackHitIds.has(id)) return;
    const ds = this.host.depthScale(this.z);
    const half = 55 * ds;
    if (Math.abs(p.z - this.z) > 46 + (isSpecial ? 28 : 0)) return;
    const dx = this.x - p.x;
    const ok = isSpecial ? Math.abs(dx) <= reach + half : dx * p.facing >= -half && dx * p.facing <= reach + half;
    if (!ok) return;
    p.attackHitIds.add(id);
    const h = this.host;
    // facing the blow with his guard up, now and then he blocks it and answers
    const facingIt = Math.sign(p.x - this.x) === this.facing;
    if (!isSpecial && facingIt && (this.state === 'guard' || this.state === 'back') && this.blocks < 3 && Math.random() < 0.22) {
      this.blocks++;
      this.state = 'block';
      this.setClip(CLIP.block);
      this.timer = 0;
      h.sound.clang();
      h.spark(this.x + this.facing * 40, this.z - 150, 'BLOCKED!', '#93c5fd');
      return;
    }
    this.hp -= isSpecial ? 4 : 1;
    this.flash = 0.18;
    h.sound.hit();
    h.sound.clang();
    if (this.hp <= 0) {
      this.state = 'yield';
      this.setClip(CLIP.yield);
      this.timer = 0;
      if (p.x !== this.x) this.facing = p.x > this.x ? 1 : -1;
      h.spark(this.x, this.z - 220, 'THE KNIGHT YIELDS!', '#facc15');
      h.shake(8);
      return;
    }
    this.stagger += isSpecial ? HITS_TO_DOWN : 1;
    if (this.stagger >= HITS_TO_DOWN) {
      this.state = 'down';
      this.setClip(CLIP.down);
      this.timer = 0;
      this.blocks = 0;
      this.facing = p.x >= this.x ? 1 : -1;
      h.spark(this.x, this.z - 160, 'KNOCKED DOWN!', '#facc15');
      h.shake(6);
    } else if (this.state !== 'attack') {
      this.state = 'hurt';
      this.timer = 0.4;
      this.setClip(CLIP.hit);
    }
  }

  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    if (!this.on || !wildModelReady('knight')) return [];
    return [{ z: this.z, draw: () => this.draw(ctx) }];
  }

  private draw(ctx: CanvasRenderingContext2D): void {
    const h = this.host;
    const ds = h.depthScale(this.z);
    const sx = this.x - h.cameraX();
    const vw = h.viewW();
    // the knockdown clip ends lying on his back: hold the kneel's last frame while yielding
    drawWild3D(ctx, {
      id: 'knight_boss',
      species: 'knight',
      screenX: sx,
      groundY: this.z,
      pxPerM: PPM * ds,
      clip: this.clip as WildClip,
      time: this.state === 'yield' ? Math.min(this.t, this.len(CLIP.yield) - 0.05) : this.t,
      prevClip: this.prev as WildClip | undefined,
      prevTime: this.prevT,
      blend: this.blend,
      yaw: this.yaw,
      pitch: 0,
      roll: 0,
      azimuth: -((sx - vw / 2) / vw) * 0.4,
      elevation: 0.14,
      flash: this.flash,
      tint: this.flash > 0.08,
      alpha: this.alpha,
    });
    this.drawBar(ctx, sx, ds);
  }

  private drawBar(ctx: CanvasRenderingContext2D, sx: number, ds: number): void {
    if (this.state === 'yield' && this.alpha < 1) return;
    const ty = this.z - 212 * ds;
    const w = 120 * ds;
    ctx.save();
    ctx.globalAlpha = 0.9 * this.alpha;
    ctx.font = `bold ${Math.max(10, Math.round(12 * ds))}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeText('BLACK KNIGHT', sx, ty - 10);
    ctx.fillText('BLACK KNIGHT', sx, ty - 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(sx - w / 2 - 2, ty - 2, w + 4, 10);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(sx - w / 2, ty, w * Math.max(0, this.hp / this.maxHp), 6);
    ctx.restore();
  }
}
