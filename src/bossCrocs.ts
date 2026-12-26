/**
 * Mahanayak's pets Khainee and Surtee as live 3D alligators in his river arena.
 *  - They come in at their master's sides and wait there, looking around and dozing, until his talk with the heroes is
 *    over. Then they rear up, roar and hunt.
 *  - They steer like real ones: always swimming the way they point, turning on the spot with the tail swinging. They
 *    snap from the front, roll at anyone a little further off and swing the tail at anyone behind.
 *  - They cannot be killed: every few hits flips one belly-up, a special knocks it out cold; after a few seconds it is
 *    back with a roar.
 *  - They are only beaten with their master: when Mahanayak falls they stop, stare at the heroes muttering in croc,
 *    and when he leaves they run off after him.
 *  Khainee is smitten (hearts when she is near Surtee); Surtee sulks.
 *
 * The river is seen at a slant: a px of depth on the screen is 1 / GROUND_TILT px on the ground. Headings, speeds and
 * reach are all worked out on the ground, so the bodies lie flat on it whichever way they turn.
 */

import { clamp, CrocPack, crocBody, GROUND_TILT, HALF, rnd, type Clip, type CrocBody, type CrocPackHost } from './crocPack';
import { ensureSpecies } from './wildlife3d';
import type { Player } from './types';

export { GROUND_TILT };

export interface CrocHost extends CrocPackHost {
  /** Mahanayak himself */
  master(): { x: number; z: number; facing: number } | null;
  /** he is still walking in or talking with the heroes: the pets wait beside him */
  talking(): boolean;
  /** Mahanayak is down (the fight is won) */
  bossDown(): boolean;
  /** Mahanayak is running off: the pets follow */
  bossLeaving(): boolean;
}

type Own = 'wait' | 'sulk' | 'stare' | 'leave';

interface Croc extends CrocBody<Own> {
  name: 'Khainee' | 'Surtee';
  sulkIn: number;
  heartAcc: number;
  say: string;
  sayT: number;
  said: boolean;
}

const MUTTER = ['Grrkh... hssshaa... krrrah!', 'Hrrmm... sss-ka... grrhh?', 'Kkhhh... mmrrah... hss!', 'Shhrrk... grrumm... khaa!'];

export class BossCrocs extends CrocPack<Own, Croc, CrocHost> {
  private minX = 0;
  private maxX = 0;
  private hearts: Array<{ x: number; z: number; vx: number; life: number }> = [];

  protected target(c: Croc): Player | null {
    return this.nearest(c);
  }

  protected recovered(c: Croc): void {
    this.enter(c, 'roar');
  }

  protected firstBite(c: Croc): number {
    return c.name === 'Khainee' ? 0.4 : 1.2;
  }

  protected untouchable(c: Croc): boolean {
    return c.state === 'wait' || c.state === 'stare' || c.state === 'leave';
  }

  reset(): void {
    this.list = [];
    this.hearts = [];
  }

  /** they come in with their master, from wherever he is */
  spawn(minX: number, maxX: number): void {
    this.minX = minX;
    this.maxX = maxX;
    this.list = (['Surtee', 'Khainee'] as const).map((name) => ({
      ...crocBody(`bosscroc_${name}`, 1),
      name,
      state: 'wait',
      sulkIn: rnd(7, 11),
      heartAcc: 0,
      say: '',
      sayT: 0,
      said: false,
    }));
    for (const c of this.list) {
      const s = this.slot(c);
      c.x = s.x;
      c.z = s.z;
      c.yaw = s.yaw;
    }
    ensureSpecies('croc');
  }

  /** their places at Mahanayak's sides, a little behind him: Khainee on the far side, Surtee on the near one */
  private slot(c: Croc): { x: number; z: number; yaw: number } {
    const m = this.host.master() ?? { x: this.maxX, z: NaN, facing: -1 };
    const f = m.facing >= 0 ? 1 : -1;
    const x = m.x - f * 135;
    const b = this.host.bounds(x);
    const mid = Number.isFinite(m.z) ? m.z : (b.minY + b.maxY) / 2;
    const lane = clamp(mid, b.minY + 30 + 62, b.maxY - 20 - 62);
    return { x: x - (c.name === 'Khainee' ? 0 : f * 45), z: lane + (c.name === 'Khainee' ? -62 : 62), yaw: f > 0 ? 0 : Math.PI };
  }

  private nearest(c: Croc): Player | null {
    let best: Player | null = null;
    let bd = Infinity;
    for (const p of this.host.players()) {
      if (p.lives <= 0) continue;
      const d = Math.hypot(p.x - c.x, (p.z - c.z) / GROUND_TILT);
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
      c.flash = Math.max(0, c.flash - dt);
      c.cooldown = Math.max(0, c.cooldown - dt);
      c.sayT = Math.max(0, c.sayT - dt);
      c.timer += dt;
      // the fight is over: stop, stare and mutter; then follow the master out
      if (leaving && c.state !== 'leave') this.enter(c, 'leave');
      else if (down && c.state !== 'stare' && c.state !== 'leave') {
        this.enter(c, 'stare');
        c.say = MUTTER[(c.name === 'Khainee' ? 1 : 0) + Math.floor(Math.random() * 2) * 2];
        c.sayT = 0;
        c.said = false;
      }
      this.step(c, dt);
      this.animate(c, dt);
      if (c.state !== 'leave' && c.state !== 'wait') {
        // (drawn back in gently when it waited past the edge of the arena)
        const lo = this.minX;
        const hi = this.maxX;
        if (c.x < lo) c.x = Math.min(lo, c.x + 260 * dt);
        if (c.x > hi) c.x = Math.max(hi, c.x - 260 * dt);
      }
      if (c.state !== 'leave') {
        const b = h.bounds(c.x);
        c.z = clamp(c.z, b.minY + 30, b.maxY - 18);
      }
      this.wake(c, dt);
    }
    this.keepApart(dt);
    // hearts: Khainee near Surtee
    const k = this.list.find((c) => c.name === 'Khainee');
    const s = this.list.find((c) => c.name === 'Surtee');
    if (k && s && k.state !== 'flipped' && k.state !== 'out' && Math.hypot(k.x - s.x, k.z - s.z) < 300) {
      k.heartAcc += dt;
      if (k.heartAcc > 0.8) {
        k.heartAcc = 0;
        this.hearts.push({ x: k.x + Math.cos(k.yaw) * 120, z: k.z - 60, vx: (Math.random() - 0.5) * 16, life: 1.3 });
      }
    }
    // everyone gone once they swam off screen
    if (leaving) this.list = this.list.filter((c) => c.x < h.cameraX() + h.viewW() + 400);
  }

  /** the two never swim through each other */
  private keepApart(dt: number): void {
    const [a, b] = this.list;
    if (!a || !b || a.state === 'wait' || a.state === 'leave') return;
    if (Math.abs(a.x - b.x) > HALF * 1.7) return;
    const gap = 74 - Math.abs(a.z - b.z);
    if (gap <= 0) return;
    const push = Math.min(gap, 90 * dt) / 2;
    const dir = a.z >= b.z ? 1 : -1;
    a.z += dir * push;
    b.z -= dir * push;
    for (const c of [a, b]) {
      const e = this.host.bounds(c.x); // (never up onto the bank)
      c.z = clamp(c.z, e.minY + 30, e.maxY - 18);
    }
  }

  private step(c: Croc, dt: number): void {
    const h = this.host;
    const run: Clip = c.name === 'Khainee' ? 'Run2' : 'Run1';
    switch (c.state) {
      case 'wait': {
        if (!h.talking()) {
          this.enter(c, 'roar');
          c.timer = c.name === 'Khainee' ? 0 : -0.45; // (one after the other)
          return;
        }
        const s = this.slot(c);
        const dx = s.x - c.x;
        const dz = (s.z - c.z) / GROUND_TILT;
        const d = Math.hypot(dx, dz);
        const moving = c.speed > 25;
        if (d > (moving ? 14 : 45)) {
          // keep up with him (backing straight up is no problem when he steps back a little)
          const ahead = dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw);
          if (ahead < 0 && d < 120) {
            this.steer(c, s.yaw, dt, 1.2);
            c.x += (dx / d) * Math.min(d, 40 * dt);
            c.z += (dz / d) * Math.min(d, 40 * dt) * GROUND_TILT;
            this.play(c, 'Walk', -0.6, 0.4);
            c.speed = 0;
            return;
          }
          this.steer(c, Math.atan2(dz, dx + Math.cos(s.yaw) * 60), dt, 1.6);
          this.advance(c, Math.min(260, d * 1.6 + 25), dt, 4);
          if (c.speed < 95) this.play(c, 'Walk', clamp(c.speed / 75, 0.5, 1.4), 0.4);
          else this.gait(c, run);
          return;
        }
        const off = this.steer(c, s.yaw, dt, 1.1);
        if (Math.abs(off) > 0.35) this.pivot(c, off, dt);
        else if (c.name === 'Khainee') {
          // can't take her eyes off him (he is on the viewer's side of her)
          this.lounge(c, dt, [Math.cos(s.yaw) < 0 ? 'Idle_LookLeft' : 'Idle_LookRight', 'Idle1', 'Idle3']);
        } else this.lounge(c, dt, ['Sleep', 'Idle_Look', Math.cos(s.yaw) < 0 ? 'Idle_LookLeft' : 'Idle_LookRight', 'Idle2']);
        return;
      }
      case 'chase': {
        const p = this.nearest(c);
        if (!p) {
          this.lounge(c, dt, ['Idle_Look', 'Idle1', 'Idle2']);
          return;
        }
        const l = this.local(c, p.x, p.z);
        const dist = Math.hypot(l.ahead, l.side);
        c.sulkIn -= dt;
        if (c.name === 'Surtee' && c.sulkIn <= 0 && dist > 260) {
          this.enter(c, 'sulk');
          c.idleT = 0;
          return;
        }
        const other = this.list.find((o) => o !== c);
        const myTurn = c.cooldown <= 0 && !(other && this.busy(other)); // (one at a time: it stays fair)
        this.hunt(c, p, myTurn, dt, run);
        return;
      }
      case 'sulk': {
        // Surtee has had enough: he turns his back for a moment
        const p = this.nearest(c);
        const want = p ? Math.atan2((c.z - p.z) / GROUND_TILT, c.x - p.x) : c.yaw;
        const off = this.steer(c, want, dt, 1.4);
        if (Math.abs(off) > 0.4) this.pivot(c, off, dt);
        else this.lounge(c, dt, ['Sleep', 'Idle_Look']);
        if (c.timer > 4.2) {
          this.enter(c, 'chase');
          c.sulkIn = rnd(10, 16);
        }
        return;
      }
      case 'stare': {
        // face the nearest hero and mutter at them
        const p = this.nearest(c);
        const off = p ? this.steer(c, Math.atan2((p.z - c.z) / GROUND_TILT, p.x - c.x), dt, 1.3) : 0;
        if (Math.abs(off) > 0.4) this.pivot(c, off, dt);
        else this.lounge(c, dt, c.timer < 5 ? ['Idle3', 'Idle1'] : ['Idle_Look', 'Idle1', 'Idle2']);
        if (!c.said && c.timer > 0.6) {
          c.said = true;
          c.sayT = 4.2;
          h.sound.growl();
        }
        return;
      }
      case 'leave': {
        const off = this.steer(c, 0, dt, 2.6);
        if (Math.abs(off) > 1.2) {
          this.pivot(c, off, dt);
          return;
        }
        this.advance(c, 260, dt);
        this.gait(c, run);
        return;
      }
      default:
        this.fight(c, dt);
    }
  }

  protected drawTag(ctx: CanvasRenderingContext2D, c: Croc, sx: number, ds: number): void {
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
    const ty = c.z - 92 * ds + Math.sin(performance.now() / 450 + c.x * 0.01) * 2;
    ctx.font = `bold ${Math.max(10, Math.round(13 * ds))}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.fillStyle = c.name === 'Khainee' ? 'rgba(251, 207, 232, 0.92)' : 'rgba(186, 230, 253, 0.92)';
    ctx.globalAlpha = 0.85;
    const label = c.state === 'flipped' || c.state === 'out' ? `${c.name.toUpperCase()} ?!` : c.name.toUpperCase();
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
