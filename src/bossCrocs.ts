/**
 * Mahanayak's pets Khainee and Surtee as live 3D mugger crocodiles in his river arena.
 *  - They hunt the heroes: swim / sprint after the nearest one, bite from the front, tail-whip anyone behind.
 *  - They cannot be killed: every few hits flips one belly-up, stunned (legs paddling the air) for a few seconds;
 *    then it rolls back over with a roar and comes again.
 *  - They are only beaten with their master: when Mahanayak falls they stop, stare at the heroes muttering in croc,
 *    and when he leaves they swim off after him.
 *  Khainee is smitten (hearts when she is near Surtee); Surtee sulks.
 */

import { clipDuration, drawWild3D, ensureSpecies, wildModelReady, wildModelsFailed, type WildClip } from './wildlife3d';
import type { Player } from './types';

export interface CrocHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  players(): Player[];
  damagePlayer(amount: number, dir: 1 | -1, p: Player): void;
  spark(x: number, y: number, text: string, color: string): void;
  splash(x: number, z: number, n: number): void;
  sound: { playSlam(): void; hit(): void; growl(): void };
  /** Mahanayak is down (the fight is won) */
  bossDown(): boolean;
  /** Mahanayak is running off: the pets follow */
  bossLeaving(): boolean;
  /** river surface over the submerged body */
  waterCover(sx: number, waterY: number, ds: number, halfW: number, depth: number, moving: boolean): void;
}

type CState = 'swim' | 'chase' | 'bite' | 'whip' | 'hurt' | 'flipped' | 'rollback' | 'stare' | 'leave';

interface Croc {
  id: string;
  name: 'Khainee' | 'Surtee';
  x: number;
  z: number;
  yaw: number;
  facing: 1 | -1;
  state: CState;
  timer: number;
  clip: WildClip;
  t: number;
  prev?: WildClip;
  prevT: number;
  blend: number;
  hits: number;
  cooldown: number;
  struck: boolean;
  roll: number;
  flash: number;
  heartAcc: number;
  alpha: number;
  say: string;
  sayT: number;
  said: boolean;
}

const PPM = 105;
const SCALE = 1.5; // model units -> metres (a ~4 m mugger beside a 1.75 m hero)
const HITS_TO_FLIP = 4;
const MUTTER = ['Grrkh... hssshaa... krrrah!', 'Hrrmm... sss-ka... grrhh?', 'Kkhhh... mmrrah... hss!', 'Shhrrk... grrumm... khaa!'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class BossCrocs {
  private list: Croc[] = [];
  private minX = 0;
  private maxX = 0;
  private hearts: Array<{ x: number; z: number; vx: number; life: number }> = [];

  constructor(private host: CrocHost) {}

  get active(): boolean {
    return this.list.length > 0;
  }

  /** the 3D pets can't show (model failed): the caller uses its 2D crocs instead */
  get failed(): boolean {
    return wildModelsFailed('croc');
  }

  preload(): void {
    ensureSpecies('croc');
  }

  reset(): void {
    this.list = [];
    this.hearts = [];
  }

  spawn(minX: number, maxX: number): void {
    this.minX = minX;
    this.maxX = maxX;
    const mk = (name: 'Khainee' | 'Surtee', x: number, f: number): Croc => {
      const b = this.host.bounds(x);
      return {
        id: `bosscroc_${name}`,
        name,
        x,
        z: b.minY + (b.maxY - b.minY) * f,
        yaw: Math.PI,
        facing: -1,
        state: 'swim',
        timer: rnd(1.2, 2.2),
        clip: '05_Swim' as WildClip,
        t: Math.random() * 2,
        prevT: 0,
        blend: 1,
        hits: 0,
        cooldown: 1.5,
        struck: false,
        roll: 0,
        flash: 0,
        heartAcc: 0,
        alpha: 1,
        say: '',
        sayT: 0,
        said: false,
      };
    };
    const sx = minX + (maxX - minX) * 0.75;
    this.list = [mk('Surtee', sx, 0.62), mk('Khainee', sx - 180, 0.4)];
    ensureSpecies('croc');
  }

  private setClip(c: Croc, clip: string, keepTime = false): void {
    if (c.clip === clip) return;
    c.prev = c.clip;
    c.prevT = c.t;
    c.blend = 0;
    c.clip = clip as WildClip;
    if (!keepTime) c.t = 0;
  }

  private len(clip: string): number {
    return clipDuration('croc', clip as WildClip) || 1.5;
  }

  private nearest(c: Croc): Player | null {
    let best: Player | null = null;
    let bd = Infinity;
    for (const p of this.host.players()) {
      if (p.lives <= 0) continue;
      const d = Math.hypot(p.x - c.x, (p.z - c.z) * 2);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  update(dt: number): void {
    if (!this.list.length) return;
    const h = this.host;
    const down = h.bossDown();
    const leaving = h.bossLeaving();
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const ht = this.hearts[i];
      ht.life -= dt;
      ht.z -= 26 * dt;
      ht.x += ht.vx * dt;
      if (ht.life <= 0) this.hearts.splice(i, 1);
    }
    for (const c of this.list) {
      c.t += dt;
      c.blend = Math.min(1, c.blend + dt * 6);
      c.flash = Math.max(0, c.flash - dt);
      c.cooldown = Math.max(0, c.cooldown - dt);
      c.sayT = Math.max(0, c.sayT - dt);
      // the fight is over: stop, stare and mutter; then follow the master out
      if (leaving && c.state !== 'leave') {
        c.state = 'leave';
        c.roll = 0;
      } else if (down && c.state !== 'stare' && c.state !== 'leave') {
        c.state = 'stare';
        c.timer = 0;
        c.say = MUTTER[(c.name === 'Khainee' ? 1 : 0) + Math.floor(Math.random() * 2) * 2];
        c.sayT = 0;
        c.said = false;
      }
      this.step(c, dt);
      c.x = Math.max(this.minX - (c.state === 'leave' ? 9999 : 0), Math.min(this.maxX + (c.state === 'leave' ? 9999 : 0), c.x));
      if (c.state !== 'leave') {
        const b = h.bounds(c.x);
        c.z = Math.max(b.minY + 30, Math.min(b.maxY - 18, c.z));
      }
      // turn smoothly toward its heading
      const want = c.facing > 0 ? 0 : Math.PI;
      if (c.state !== 'flipped' && c.state !== 'rollback') {
        let d = want - c.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        c.yaw += d * Math.min(1, dt * 7);
      }
    }
    // hearts: Khainee near Surtee
    const k = this.list.find((c) => c.name === 'Khainee');
    const s = this.list.find((c) => c.name === 'Surtee');
    if (k && s && k.state !== 'flipped' && Math.hypot(k.x - s.x, k.z - s.z) < 300) {
      k.heartAcc += dt;
      if (k.heartAcc > 0.8) {
        k.heartAcc = 0;
        this.hearts.push({ x: k.x + k.facing * 80, z: k.z - 60, vx: (Math.random() - 0.5) * 16, life: 1.3 });
      }
    }
    // everyone gone once they swam off screen
    if (leaving) this.list = this.list.filter((c) => c.x < h.cameraX() + h.viewW() + 400);
  }

  private step(c: Croc, dt: number): void {
    const h = this.host;
    switch (c.state) {
      case 'swim':
      case 'chase': {
        const p = this.nearest(c);
        c.timer -= dt;
        if (!p) {
          this.setClip(c, '01_Idle_Lurk', true);
          return;
        }
        const dx = p.x - c.x;
        const dz = p.z - c.z;
        const adx = Math.abs(dx);
        // Surtee sulks now and then (drifts away instead of hunting for a moment)
        const sulking = c.name === 'Surtee' && c.timer > 0 && c.state === 'swim';
        if (!sulking) c.state = 'chase';
        const reachX = 235;
        if (!sulking && c.cooldown <= 0 && adx < reachX && Math.abs(dz) < 48) {
          // front: bite; behind it (it overshot): tail whip
          const ahead = Math.sign(dx) === c.facing || adx < 40;
          c.state = ahead ? 'bite' : 'whip';
          this.setClip(c, ahead ? '07_Attack_Bite' : '09_Attack_Tail_Whip');
          c.struck = false;
          c.timer = 0;
          return;
        }
        const speed = sulking ? 40 : adx > 360 ? 175 : 110;
        const tx = sulking ? c.x - Math.sign(dx) * 60 : p.x - Math.sign(dx) * 205;
        const mx = tx - c.x;
        if (Math.abs(mx) > 6) {
          c.x += Math.sign(mx) * Math.min(speed, Math.abs(mx) * 3) * dt;
          c.facing = (sulking ? -Math.sign(dx) : Math.sign(dx)) as 1 | -1 || c.facing;
        } else c.facing = (Math.sign(dx) as 1 | -1) || c.facing;
        c.z += Math.sign(dz) * Math.min(70, Math.abs(dz) * 2) * dt;
        this.setClip(c, speed > 150 ? '04_Run_Sprint' : '05_Swim', true);
        return;
      }
      case 'bite':
      case 'whip': {
        c.timer += dt;
        const bite = c.state === 'bite';
        const [a, b] = bite ? [0.42, 0.8] : [0.55, 0.95];
        if (bite && c.timer < b) c.x += c.facing * (c.timer > a ? 220 : 30) * dt; // the lunge
        if (!c.struck && c.timer > a && c.timer < b) {
          for (const p of h.players()) {
            if (p.lives <= 0 || p.invulnTimer > 0 || p.yOffset < -30 || p.state === 'down' || p.state === 'falling') continue;
            const dx = p.x - c.x;
            const inFront = dx * c.facing > -30 && Math.abs(dx) < 255;
            const behind = dx * c.facing < 40 && Math.abs(dx) < 230;
            if ((bite ? inFront : behind) && Math.abs(p.z - c.z) < 55) {
              c.struck = true;
              h.damagePlayer(bite ? 16 : 12, (bite ? c.facing : -c.facing) as 1 | -1, p);
              h.spark(p.x, p.z - 120, bite ? 'CROC BITE!' : 'TAIL WHIP!', '#ef4444');
              h.splash(c.x + c.facing * 90, c.z, 10);
              h.sound.playSlam();
              break;
            }
          }
        }
        if (c.timer >= this.len(c.clip) * 0.92) {
          c.state = 'chase';
          c.cooldown = rnd(1.4, 2.4);
        }
        return;
      }
      case 'hurt':
        c.timer -= dt;
        if (c.timer <= 0) c.state = 'chase';
        return;
      case 'flipped': {
        // belly up, legs paddling the air: helpless for a few seconds
        c.timer -= dt;
        c.roll = Math.min(Math.PI, c.roll + dt * 9);
        this.setClip(c, '03_Walk_Crawl', true);
        if (c.timer <= 0) {
          c.state = 'rollback';
          c.timer = 0.5;
          h.splash(c.x, c.z, 14);
        }
        return;
      }
      case 'rollback':
        c.roll = Math.max(0, c.roll - dt * 7);
        c.timer -= dt;
        if (c.timer <= 0 && c.roll <= 0) {
          c.state = 'chase';
          c.hits = 0;
          c.cooldown = 1.2;
          this.setClip(c, '10_Roar_Hiss');
          h.sound.growl();
        }
        return;
      case 'stare': {
        // face the nearest hero and mutter at them
        c.timer += dt;
        c.roll = Math.max(0, c.roll - dt * 7);
        const p = this.nearest(c);
        if (p) c.facing = p.x >= c.x ? 1 : -1;
        this.setClip(c, c.timer < 3 ? '10_Roar_Hiss' : '01_Idle_Lurk');
        if (!c.said && c.timer > 0.6) {
          c.said = true;
          c.sayT = 4.2;
        }
        return;
      }
      case 'leave':
        c.facing = 1;
        c.x += 230 * dt;
        this.setClip(c, '04_Run_Sprint', true);
        return;
    }
  }

  /** a hero attack: hits count toward the flip; a flipped croc can't be hurt (they never die) */
  hitByAttack(p: Player, reach: number, isSpecial: boolean): void {
    for (const c of this.list) {
      if (c.state === 'flipped' || c.state === 'rollback' || c.state === 'stare' || c.state === 'leave') continue;
      if (p.attackHitIds.has(c.id)) continue;
      const ds = this.host.depthScale(c.z);
      const half = 170 * ds;
      if (Math.abs(p.z - c.z) > 50 + (isSpecial ? 30 : 0)) continue;
      const dx = c.x - p.x;
      const ok = isSpecial ? Math.abs(dx) <= reach + half : dx * p.facing >= -half && dx * p.facing <= reach + half;
      if (!ok) continue;
      p.attackHitIds.add(c.id);
      c.hits += isSpecial ? HITS_TO_FLIP : 1;
      c.flash = 0.2;
      this.host.sound.hit();
      if (c.hits >= HITS_TO_FLIP) {
        c.state = 'flipped';
        c.timer = rnd(3.2, 4.2);
        this.host.spark(c.x, c.z - 90 * ds, 'FLIPPED!', '#facc15');
        this.host.splash(c.x, c.z, 16);
      } else if (c.state !== 'bite' && c.state !== 'whip') {
        c.state = 'hurt';
        c.timer = 0.35;
        this.setClip(c, '11_Hit');
      }
    }
  }

  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    if (!this.list.length || !wildModelReady('croc')) return [];
    return this.list.map((c) => ({ z: c.z, draw: () => this.draw(ctx, c) }));
  }

  private draw(ctx: CanvasRenderingContext2D, c: Croc): void {
    const h = this.host;
    const ds = h.depthScale(c.z);
    const sx = c.x - h.cameraX();
    const k = PPM * ds * SCALE;
    const vw = h.viewW();
    drawWild3D(ctx, {
      id: c.id,
      species: 'croc',
      screenX: sx,
      groundY: c.z,
      pxPerM: k,
      clip: c.clip,
      time: c.t * (c.state === 'flipped' ? 1.8 : 1),
      prevClip: c.prev,
      prevTime: c.prevT,
      blend: c.blend,
      yaw: c.yaw,
      pitch: 0,
      roll: c.roll,
      azimuth: -((sx - vw / 2) / vw) * 0.5,
      elevation: 0.32,
      flash: c.flash,
      tint: c.flash > 0.1,
      lift: c.roll > 0.2 ? Math.sin(c.roll / 2) * 0.32 : -0.06,
    });
    // half in the river: the surface over its legs and belly (less when it is belly up)
    h.waterCover(sx, c.z - (c.roll > 1.5 ? 6 : 14) * ds, ds, 190 * ds, (c.roll > 1.5 ? 10 : 22) * ds, c.state === 'chase' || c.state === 'leave');
    this.drawTag(ctx, c, sx, ds);
  }

  private drawTag(ctx: CanvasRenderingContext2D, c: Croc, sx: number, ds: number): void {
    const camX = this.host.cameraX();
    ctx.save();
    if (c.name === 'Khainee') {
      ctx.font = `${Math.round(18 * ds)}px sans-serif`;
      ctx.textAlign = 'center';
      for (const ht of this.hearts) {
        const a = Math.max(0, Math.min(1, ht.life / 1.3));
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = '#f472b6';
        ctx.fillText('\u2665', ht.x - camX, ht.z - (1 - a) * 10);
      }
      ctx.globalAlpha = 1;
    }
    const ty = c.z - 74 * ds + Math.sin(performance.now() / 450 + c.x * 0.01) * 2;
    ctx.font = `bold ${Math.max(10, Math.round(13 * ds))}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.fillStyle = c.name === 'Khainee' ? 'rgba(251, 207, 232, 0.92)' : 'rgba(186, 230, 253, 0.92)';
    ctx.globalAlpha = 0.85;
    const label = c.state === 'flipped' ? `${c.name.toUpperCase()} ?!` : c.name.toUpperCase();
    ctx.strokeText(label, sx, ty);
    ctx.fillText(label, sx, ty);
    // croc talk while they stare the heroes down
    if (c.sayT > 0) {
      ctx.globalAlpha = Math.min(1, c.sayT * 2);
      ctx.font = `bold ${Math.max(10, Math.round(12 * ds))}px "Rajdhani", sans-serif`;
      const w = ctx.measureText(c.say).width + 22;
      const by = ty - 46 * ds;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - w / 2, by - 26, w, 30, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 8, by + 4);
      ctx.lineTo(sx, by + 16);
      ctx.lineTo(sx + 8, by + 4);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillText(c.say, sx, by - 6);
    }
    ctx.restore();
  }
}
