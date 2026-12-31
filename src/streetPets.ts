/**
 * Stage 1-1 (Kathmandu) / Stage 2-1 (Pokhara) caged street animals.
 *
 * A couple of the street waves hide a wire cage (live 3D, sized to the animal inside) holding a rescued animal: a
 * labrador, a golden retriever or a badger (half Saroj's height), or a dachshund or a maine coon (60% of that). The
 * heroes smash the crate open (a few hits) and the animal joins the fight: it runs at the goons of that area and
 * bites / claws them (lunging, procedural: the models only have walk / run / idle-type clips). Once that batch of
 * goons is down (or it is hurt too badly) it runs off the nearer side of the screen: it never follows the heroes.
 *
 * Also here: the global "enemies vs animals" rule (EnemyAnimalReactions): an enemy that comes close to ANY animal
 * (these pets, the Final Stage leopard and deer, the Chitwan predators) has a 25% chance to react: half the time it
 * swings at the animal, half the time it backs away from it.
 */
import type { Enemy, Player } from './types';
import { drawWild3D, warmSpecies, wildModelReady, type PetSpecies, type WildClip } from './wildlife3d';
import { ANIMAL_ON_SCREEN_MAX } from './wildlife';

const FORE = 0.42;
/** Saroj's standing height at depth 1 (STANDARD_HUMAN_HEIGHT) */
const SAROJ_H = 184;
interface PetDef {
  /** drawn height (px at depth 1) and the model's height (m): sets the pixels per metre */
  heightPx: number;
  modelH: number;
  /** body length (m) for the crate size, and its half length for hits (px at depth 1) */
  lenM: number;
  rest: WildClip[];
  words: string[];
  voice: 'bark' | 'yip' | 'meow' | 'growl';
  dmg: number;
}
const BIG = SAROJ_H * 0.5;
const SMALL = BIG * 0.6;
const PETS: Record<PetSpecies, PetDef> = {
  labrador: { heightPx: BIG, modelH: 0.717, lenM: 1.1, rest: ['idle', 'wag-tail', 'eat'], words: ['BITE!', 'CHOMP!', 'WOOF!'], voice: 'bark', dmg: 9 },
  golden: { heightPx: BIG, modelH: 0.678, lenM: 1.1, rest: ['idle', 'sit', 'eat'], words: ['BITE!', 'CHOMP!', 'WOOF!'], voice: 'bark', dmg: 9 },
  badger: { heightPx: BIG * 0.4, modelH: 0.39, lenM: 0.82, rest: ['idle', 'sniff', 'stretch'], words: ['GNASH!', 'CHOMP!', 'GRRR!'], voice: 'growl', dmg: 11 },
  dachshund: { heightPx: SMALL, modelH: 0.38, lenM: 0.75, rest: ['idle', 'wag-tail', 'eat'], words: ['NIP!', 'YAP!', 'BITE!'], voice: 'yip', dmg: 6 },
  mainecoon: { heightPx: SMALL, modelH: 0.697, lenM: 1.0, rest: ['idle', 'act-cute', 'sleep'], words: ['SCRATCH!', 'HISS!', 'SWIPE!'], voice: 'meow', dmg: 6 },
};
const ALL: PetSpecies[] = ['labrador', 'golden', 'badger', 'dachshund', 'mainecoon'];

export interface PetWave {
  lockX: number;
  triggerX: number;
  cleared: boolean;
  spawned: boolean;
}

export interface PetHost {
  cameraX(): number;
  viewW(): number;
  laneTop(): number;
  laneBottom(): number;
  depthScale(z: number): number;
  slope(x: number): number;
  players(): Player[];
  enemies(): Enemy[];
  isBoss(e: Enemy): boolean;
  spark(x: number, y: number, text: string, color: string): void;
  sound: { voice(kind: 'bark' | 'yip' | 'meow' | 'growl' | 'yelp', x?: number): void; cage(broken: boolean): void; hit(): void; /** a pet's bite landing: the legacy hit effect */ bite(): void };
}

type PetState = 'caged' | 'free' | 'help' | 'bite' | 'flinch' | 'leave';
interface Pet {
  id: string;
  sp: PetSpecies;
  wave: PetWave;
  x: number;
  z: number;
  /** crate: hits left, shake, break animation (0 = whole, >0 seconds since it burst) */
  cageHp: number;
  cageShake: number;
  cageBroke: number;
  state: PetState;
  timer: number;
  cooldown: number;
  hp: number;
  hitFlash: number;
  yaw: number;
  face: number;
  hop: number;
  lunge: number;
  dir: 1 | -1;
  target: Enemy | null;
  struck: boolean;
  clip: WildClip;
  t: number;
  prev: WildClip | null;
  prevT: number;
  blend: number;
  rate: number;
  restT: number;
  voiceCd: number;
  exitDir: 1 | -1;
  /** seconds on screen since it got out (see ANIMAL_ON_SCREEN_MAX) */
  shown?: number;
}

/** a cartoon hand with its index finger pointing down, the fingertip at (0, 0), about 38 px tall */
function drawPointingHand(ctx: CanvasRenderingContext2D, k: number): void {
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  // the finger
  ctx.moveTo(-4.5, -20);
  ctx.lineTo(-4.5, -4.5);
  ctx.arc(0, -4.5, 4.5, Math.PI, 0, true);
  ctx.lineTo(4.5, -14);
  // three curled fingers
  ctx.arc(8, -14, 3.5, Math.PI, 0, true);
  ctx.arc(14.5, -15.5, 3.2, Math.PI, 0, true);
  // the back of the hand and the wrist
  ctx.lineTo(17.7, -27);
  ctx.quadraticCurveTo(17, -33, 12, -35);
  ctx.lineTo(-1, -35);
  // the thumb
  ctx.quadraticCurveTo(-7, -33, -11.5, -25);
  ctx.quadraticCurveTo(-13.5, -20.5, -10, -19.5);
  ctx.quadraticCurveTo(-7.5, -19.5, -4.5, -24);
  ctx.closePath();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#b91c1c';
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#7c2d12';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4.5, -14);
  ctx.lineTo(4.5, -22);
  ctx.moveTo(11.4, -15);
  ctx.lineTo(11.4, -22);
  ctx.stroke();
}

/** "FREE ME" with a finger prodding down at (x, y), a cage's top, in the style of the GO arrow; the words stay on screen */
export function drawFreeMeSign(ctx: CanvasRenderingContext2D, x: number, y: number, vw: number): void {
  const now = performance.now() / 1000;
  const size = vw < 760 ? 13 : 16;
  const half = size * 3.7;
  const tip = y - 8 - Math.abs(Math.sin(now * 4.2)) * 9;
  ctx.save();
  ctx.translate(x, tip);
  drawPointingHand(ctx, size / 16);
  ctx.restore();
  ctx.save();
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#b91c1c';
  ctx.fillStyle = Math.floor(now * 5) % 2 ? '#facc15' : '#fff7c2';
  const tx = Math.max(half + 8, Math.min(vw - half - 8, x));
  const ty = tip - 44 * (size / 16);
  ctx.strokeText('FREE ME', tx, ty);
  ctx.fillText('FREE ME', tx, ty);
  ctx.restore();
}

export class StreetPets {
  private pets: Pet[] = [];
  private ctx: CanvasRenderingContext2D | null = null;
  private seq = 0;
  /** crate debris (bars flying off when it bursts) */
  private bits: Array<{ x: number; y: number; vx: number; vy: number; rot: number; vr: number; len: number; life: number }> = [];

  constructor(private host: PetHost) {}

  get active(): boolean {
    return this.pets.length > 0;
  }

  /** New stage: 2 (sometimes 3) of the street waves still ahead get a crate, each with a different animal. */
  private stage = 0;

  reset(stage: number, waves: PetWave[]): void {
    this.pets = [];
    this.bits = [];
    this.stage = stage;
    if (stage !== 1 && stage !== 2) return;
    // street waves only: not the first one (tutorial-ish), nor the mini-boss / boss arenas at the end
    const pool = waves.slice(1, 9).filter((w) => !w.cleared && !(w as { machine?: unknown }).machine && !(w as { isBoss?: boolean }).isBoss);
    const n = Math.min(pool.length, Math.random() < 0.3 ? 3 : 2);
    const kinds = [...ALL].sort(() => Math.random() - 0.5);
    for (let i = 0; i < n; i++) {
      const w = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const sp = kinds[i];
      const lt = this.host.laneTop();
      const lb = this.host.laneBottom();
      warmSpecies([sp, 'cage']);
      this.pets.push({
        id: `pet${++this.seq}`,
        sp,
        wave: w,
        // right at the start of the fight, so the heroes reach the crate before the goons (see holdsWave)
        x: w.triggerX + 40 + Math.random() * 120,
        z: lt + (lb - lt) * (0.25 + Math.random() * 0.3),
        cageHp: 4,
        cageShake: 0,
        cageBroke: 0,
        state: 'caged',
        timer: 0,
        cooldown: 0,
        hp: 60,
        hitFlash: 0,
        yaw: Math.PI * 0.62,
        face: Math.PI * 0.62,
        hop: 0,
        lunge: 0,
        dir: -1,
        target: null,
        struck: false,
        clip: 'idle',
        t: Math.random() * 2,
        prev: null,
        prevT: 0,
        blend: 1,
        rate: 1,
        restT: 2 + Math.random() * 3,
        voiceCd: 2,
        exitDir: 1,
      });
    }
  }

  /** a crate or a freed animal is on screen (Stage 1-1's street traffic stays away from it) */
  /**
   * The goons of a wave with a locked-up animal wait until it is freed, so it can join the fight
   * (unless the heroes walk well past the crate and leave it).
   */
  holdsWave(w: PetWave, leadX: number): boolean {
    return this.pets.some((p) => p.wave === w && p.state === 'caged' && leadX < p.x + 380);
  }

  inView(): boolean {
    const cx = this.host.cameraX();
    const vw = this.host.viewW();
    return this.pets.some((p) => p.x > cx - 200 && p.x < cx + vw + 200 && (p.state !== 'leave' || p.cageBroke === 0));
  }

  private onScreen(x: number, pad: number): boolean {
    const cx = this.host.cameraX();
    return x > cx - pad && x < cx + this.host.viewW() + pad;
  }

  private dist(ax: number, az: number, bx: number, bz: number): number {
    return Math.hypot(ax - bx, (az - bz) / FORE);
  }

  private setClip(p: Pet, clip: WildClip, rate = 1): void {
    p.rate = rate;
    if (p.clip === clip) return;
    p.prev = p.clip;
    p.prevT = p.t;
    p.blend = 0;
    p.clip = clip;
    p.t = 0;
  }

  update(dt: number): void {
    const cx = this.host.cameraX();
    const vw = this.host.viewW();
    for (const p of this.pets) {
      p.t += dt * p.rate;
      p.prevT += dt;
      p.blend = Math.min(1, p.blend + dt / 0.2);
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      p.cageShake = Math.max(0, p.cageShake - dt * 4);
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.voiceCd -= dt;
      if (p.cageBroke > 0) p.cageBroke += dt;
      const def = PETS[p.sp];
      // out of its cage for ten seconds on screen: off it goes, out the left of the screen
      if (p.state !== 'caged' && p.state !== 'leave' && this.onScreen(p.x, -40)) {
        p.shown = (p.shown ?? 0) + dt;
        if (p.shown >= ANIMAL_ON_SCREEN_MAX && p.state !== 'bite') {
          this.leave(p);
          p.exitDir = -1;
        }
      }
      const x0 = p.x;
      const z0 = p.z;
      switch (p.state) {
        case 'caged': {
          // waiting inside: idles through its resting clips, calls out when a hero comes near
          p.restT -= dt;
          if (p.restT <= 0) {
            this.setClip(p, def.rest[Math.floor(Math.random() * def.rest.length)]);
            p.restT = 2.5 + Math.random() * 3;
          }
          const near = this.host.players().some((h) => h.lives > 0 && Math.abs(h.x - p.x) < 380);
          if (p.voiceCd <= 0 && this.onScreen(p.x, -40)) {
            // calls out for help whenever it's in view: eagerly once a hero is close, now and then from afar
            this.host.sound.voice(def.voice, p.x);
            p.voiceCd = near ? 2.5 + Math.random() * 2.5 : 4 + Math.random() * 4;
            if (near) this.setClip(p, def.rest.includes('wag-tail') ? 'wag-tail' : 'idle');
          }
          break;
        }
        case 'free':
          // just out: a happy wag / stretch, then into the fight (or off, if the goons here are already beaten)
          this.setClip(p, def.rest.includes('wag-tail') ? 'wag-tail' : def.rest[1], 1.3);
          p.timer -= dt;
          p.hop = Math.max(0, Math.sin(Math.min(1, (0.6 - p.timer) / 0.35) * Math.PI)) * 14;
          if (p.timer <= 0) {
            p.hop = 0;
            p.state = 'help';
          }
          break;
        case 'help': {
          if (p.wave.cleared || p.hp <= 0) {
            this.leave(p);
            break;
          }
          const t = p.target && p.target.hp > 0 && p.target.state !== 'down' && this.onScreen(p.target.x, 40) ? p.target : this.pickTarget(p);
          p.target = t;
          if (!t) {
            // nobody to bite right now: trot over near the closest hero and wait
            const h = this.host.players().filter((q) => q.lives > 0).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
            const gx = h ? h.x - (h.x > p.x ? 90 : -90) : p.x;
            const left = this.moveToward(p, gx, h ? h.z + 18 : p.z, 160, dt);
            this.setClip(p, left > 8 ? 'walk' : 'idle', 1.2);
            break;
          }
          const side = p.x <= t.x ? -1 : 1;
          const gx = t.x + side * 58;
          const left = this.moveToward(p, gx, t.z + 4, 330, dt);
          this.setClip(p, left > 20 ? 'run' : 'idle', left > 20 ? 1 : 1);
          if (left < 26 && p.cooldown <= 0) {
            p.state = 'bite';
            p.timer = 0;
            p.struck = false;
            p.dir = t.x >= p.x ? 1 : -1;
          }
          break;
        }
        case 'bite': {
          // the lunge: a quick hop at the goon, jaws / claws first
          p.timer += dt;
          const u = p.timer / 0.42;
          this.setClip(p, 'run', 1.6);
          p.hop = Math.sin(Math.min(1, u) * Math.PI) * 20;
          p.lunge = Math.sin(Math.min(1, u) * Math.PI);
          p.x += p.dir * (u < 0.5 ? 170 : -60) * dt;
          p.face = p.dir === 1 ? 0 : Math.PI;
          const t = p.target;
          if (!p.struck && u > 0.4 && t && t.hp > 0 && Math.abs(t.x - p.x) < 110 && Math.abs(t.z - p.z) < 44) {
            p.struck = true;
            t.hp = Math.max(0, t.hp - def.dmg);
            t.hitFlash = 0.2;
            if (t.hp <= 0) {
              t.state = 'falling';
              t.stateTimer = 0.42;
              t.vx = p.dir * 200;
            } else if (t.state === 'idle' || t.state === 'walk' || t.state === 'windup' || t.state === 'hurt') {
              t.state = 'hurt';
              t.stateTimer = 0.28;
              t.animTime = 0;
            }
            this.host.sound.bite();
            if (p.voiceCd <= 0) {
              this.host.sound.voice(def.voice, p.x);
              p.voiceCd = 1.2;
            }
            this.host.spark(t.x, t.z - 120, def.words[Math.floor(Math.random() * def.words.length)], '#fbbf24');
          }
          if (u >= 1) {
            p.hop = 0;
            p.lunge = 0;
            p.state = 'help';
            p.cooldown = 0.75 + Math.random() * 0.35;
          }
          break;
        }
        case 'flinch':
          this.setClip(p, 'idle', 0);
          p.timer -= dt;
          if (p.timer <= 0) p.state = p.hp <= 0 ? 'leave' : 'help';
          if (p.hp <= 0) {
            p.exitDir = this.nearSide(p.x);
            this.host.sound.voice('yelp', p.x);
          }
          break;
        case 'leave':
          // off the nearer side of the screen, fully visible, and gone
          this.setClip(p, 'run', 1);
          p.x += p.exitDir * 360 * dt;
          p.z += ((this.host.laneTop() + this.host.laneBottom()) * 0.5 - p.z) * Math.min(1, dt * 0.8);
          p.face = p.exitDir === 1 ? 0 : Math.PI;
          p.hop = 0;
          p.lunge = 0;
          break;
      }
      // heading follows the motion (turns through the camera on a reversal), faces its spot when still
      const mx = p.x - x0;
      const mz = p.z - z0;
      if (p.state !== 'caged' && p.state !== 'bite') {
        if (Math.abs(mx) + Math.abs(mz) > 0.3) p.face = Math.atan2(mz / FORE, mx);
      }
      let d = p.face - p.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      p.yaw += Math.max(-dt * 9, Math.min(dt * 9, d));
    }
    for (const b of this.bits) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 1300 * dt;
      b.rot += b.vr * dt;
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    // gone once off screen (or far behind / ahead)
    this.pets = this.pets.filter((p) => {
      if (p.state === 'leave') return p.x > cx - 160 && p.x < cx + vw + 160;
      return p.x > cx - 1600 || p.state !== 'caged';
    });
  }

  private nearSide(x: number): 1 | -1 {
    return x < this.host.cameraX() + this.host.viewW() / 2 ? -1 : 1;
  }

  private leave(p: Pet): void {
    p.state = 'leave';
    p.target = null;
    p.exitDir = this.nearSide(p.x);
    if (p.voiceCd <= 0) {
      this.host.sound.voice(PETS[p.sp].voice, p.x);
      p.voiceCd = 3;
    }
  }

  private pickTarget(p: Pet): Enemy | null {
    let best: Enemy | null = null;
    let bd = Infinity;
    for (const e of this.host.enemies()) {
      if (e.hp <= 0 || e.state === 'down' || e.state === 'falling' || this.host.isBoss(e) || !this.onScreen(e.x, 20)) continue;
      const d = this.dist(e.x, e.z, p.x, p.z);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private moveToward(p: Pet, gx: number, gz: number, speed: number, dt: number): number {
    const dx = gx - p.x;
    const dz = (gz - p.z) / FORE;
    const d = Math.hypot(dx, dz);
    if (d > 1) {
      const k = Math.min(d, speed * dt) / d;
      p.x += dx * k;
      p.z += dz * k * FORE;
    }
    const lt = this.host.laneTop() + 8;
    const lb = this.host.laneBottom() - 6;
    p.z = Math.max(lt, Math.min(lb, p.z));
    return d;
  }

  /** A hero attack: cracks the crate (a few hits bust it open). Freed animals are never hurt by the heroes. */
  hitByAttack(h: Player, reach: number, isSpecial: boolean): void {
    for (const p of this.pets) {
      if (p.state !== 'caged' || h.attackHitIds.has(p.id)) continue;
      const ds = this.host.depthScale(p.z);
      const half = (this.cageSize(p)[0] * this.ppm(p) * 0.55 + 10) * ds;
      if (Math.abs(p.z - h.z) > 46 + (isSpecial ? 24 : 0)) continue;
      const dx = p.x - h.x;
      const inReach = isSpecial ? Math.abs(dx) <= reach + half : dx * h.facing >= -half && dx * h.facing <= reach + half;
      if (!inReach) continue;
      h.attackHitIds.add(p.id);
      p.cageHp -= isSpecial ? 2 : 1;
      p.cageShake = 1;
      if (p.cageHp > 0) {
        this.host.sound.cage(false);
        this.host.spark(p.x, p.z - this.cageHeightPx(p) * ds - 10, 'CLANG!', '#cbd5e1');
        continue;
      }
      // burst open: bars fly, the animal hops out
      this.host.sound.cage(true);
      this.host.sound.voice(PETS[p.sp].voice, p.x);
      this.host.spark(p.x, p.z - this.cageHeightPx(p) * ds - 10, 'FREED!', '#4ade80');
      p.cageBroke = 0.001;
      p.state = p.wave.cleared ? 'leave' : 'free';
      p.timer = 0.6;
      p.exitDir = this.nearSide(p.x);
      p.face = h.x < p.x ? 0 : Math.PI;
      const ch = this.cageHeightPx(p) * ds;
      for (let i = 0; i < 12; i++) {
        this.bits.push({
          x: p.x + (Math.random() - 0.5) * ch,
          y: p.z - Math.random() * ch,
          vx: (Math.random() - 0.5) * 520,
          vy: -200 - Math.random() * 420,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 18,
          len: (16 + Math.random() * 26) * ds,
          life: 0.7 + Math.random() * 0.4,
        });
      }
    }
  }

  /** the animals enemies may swing at / shy away from (the 25% rule) */
  targets(): Array<{ id: string; x: number; z: number; hit(fromX: number): void }> {
    return this.pets
      .filter((p) => p.state === 'help' || p.state === 'bite')
      .map((p) => ({
        id: p.id,
        x: p.x,
        z: p.z,
        hit: (fromX: number) => {
          p.hp -= 15;
          p.hitFlash = 0.2;
          p.state = 'flinch';
          p.timer = 0.3;
          p.x += (p.x >= fromX ? 1 : -1) * 26;
          this.host.sound.voice('yelp', p.x);
        },
      }));
  }

  private ppm(p: Pet): number {
    const d = PETS[p.sp];
    const k = p.sp === 'golden' && this.stage === 1 ? 0.85 : 1; // Kathmandu's golden retriever (and its cage) 15% smaller
    return (d.heightPx * k) / d.modelH;
  }

  /** the cage's width, height and depth (m, on the animal's own scale): room for its head and its whole length */
  private cageSize(p: Pet): [number, number, number] {
    const d = PETS[p.sp];
    return [d.lenM * 0.98, Math.max(d.modelH * 1.3, d.lenM * 0.62), d.lenM * 1.02];
  }

  private cageHeightPx(p: Pet): number {
    return this.cageSize(p)[1] * this.ppm(p);
  }

  setContext(ctx: CanvasRenderingContext2D): void {
    this.ctx = ctx;
  }

  drawables(): Array<{ z: number; draw: () => void }> {
    const out: Array<{ z: number; draw: () => void }> = [];
    for (const p of this.pets) {
      if (!this.onScreen(p.x, 260)) continue;
      out.push({ z: p.z, draw: () => this.drawPet(p) });
    }
    // the signs are never hidden behind fighters
    if (this.pets.some((p) => p.state === 'caged' && this.onScreen(p.x, 60))) out.push({ z: 99998, draw: () => this.drawSigns() });
    if (this.bits.length) out.push({ z: 99999, draw: () => this.drawBits() });
    return out;
  }

  private drawPet(p: Pet): void {
    const ctx = this.ctx;
    if (!ctx || !wildModelReady(p.sp)) return;
    const ds = this.host.depthScale(p.z);
    const sx = p.x - this.host.cameraX();
    const vw = this.host.viewW();
    const lt = this.host.laneTop();
    const depthT = Math.max(0, Math.min(1, (p.z - lt) / Math.max(1, this.host.laneBottom() - lt)));
    const az = -((sx - vw / 2) / vw) * 0.55;
    const el = ((9 + 10 * depthT) * Math.PI) / 180;
    const caged = wildModelReady('cage') && (p.cageBroke === 0 || p.cageBroke < 0.35);
    if (caged) this.drawCage(ctx, p, 'back', sx, ds, az, el);
    drawWild3D(ctx, {
      id: p.id,
      species: p.sp,
      screenX: sx,
      groundY: p.z - p.hop * ds,
      pxPerM: this.ppm(p) * ds,
      clip: p.clip,
      time: p.t,
      prevClip: p.prev ?? undefined,
      prevTime: p.prevT,
      blend: p.blend,
      yaw: p.yaw,
      pitch: -this.host.slope(p.x) * Math.cos(p.yaw) - p.lunge * 0.22,
      roll: 0,
      azimuth: az,
      elevation: el,
      flash: p.hitFlash,
      tint: p.hitFlash > 0 && p.hitFlash <= 0.11,
    });
    if (caged) this.drawCage(ctx, p, 'front', sx, ds, az, el);
  }

  /** half of the cage; it rattles when hit and slumps / fades as it bursts */
  private drawCage(ctx: CanvasRenderingContext2D, p: Pet, part: 'back' | 'front', sx: number, ds: number, az: number, el: number): void {
    const shake = Math.sin(performance.now() / 22) * p.cageShake * 4;
    const burst = p.cageBroke > 0 ? p.cageBroke / 0.35 : 0;
    drawWild3D(ctx, {
      id: `${p.id}_cage`,
      species: 'cage',
      screenX: sx + shake,
      groundY: p.z + 2,
      pxPerM: this.ppm(p) * ds,
      clip: 'idle',
      time: 0,
      yaw: 0.12,
      pitch: 0,
      roll: shake * 0.01,
      azimuth: az,
      elevation: el,
      stretch: this.cageSize(p),
      part,
      alpha: 1 - burst,
      squash: burst * 0.8,
    });
  }

  private drawSigns(): void {
    if (!this.ctx) return;
    for (const p of this.pets) {
      if (p.state !== 'caged' || !this.onScreen(p.x, 60) || !wildModelReady('cage') || !wildModelReady(p.sp)) continue;
      drawFreeMeSign(this.ctx, p.x - this.host.cameraX(), p.z - this.cageHeightPx(p) * this.host.depthScale(p.z) * 1.22, this.host.viewW());
    }
  }

  private drawBits(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const cx = this.host.cameraX();
    ctx.save();
    ctx.lineCap = 'round';
    for (const b of this.bits) {
      ctx.globalAlpha = Math.min(1, b.life * 2);
      ctx.strokeStyle = '#8b929c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(b.x - cx - Math.cos(b.rot) * b.len * 0.5, b.y - Math.sin(b.rot) * b.len * 0.5);
      ctx.lineTo(b.x - cx + Math.cos(b.rot) * b.len * 0.5, b.y + Math.sin(b.rot) * b.len * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * The global rule: an enemy that comes close to an animal has a 25% chance to react to it, rolled once per
 * enemy-animal meeting (re-rolled after a few seconds): half of those swing at the animal, half back away from it.
 */
export class EnemyAnimalReactions {
  private memo = new WeakMap<Enemy, Map<string, { kind: 'none' | 'attack' | 'flee'; t: number; struck: boolean }>>();

  update(dt: number, enemies: Enemy[], isBoss: (e: Enemy) => boolean, animals: Array<{ id: string; x: number; z: number; hit(fromX: number): void }>): void {
    if (!animals.length) return;
    for (const e of enemies) {
      if (e.hp <= 0 || isBoss(e) || e.state === 'down' || e.state === 'falling' || e.state === 'hurt') continue;
      let m = this.memo.get(e);
      if (!m) {
        m = new Map();
        this.memo.set(e, m);
      }
      for (const a of animals) {
        const d = Math.hypot(e.x - a.x, (e.z - a.z) / FORE);
        let r = m.get(a.id);
        if (r) r.t -= dt;
        if (d > 150) continue;
        if (!r || r.t <= 0) {
          const roll = Math.random();
          r = { kind: roll < 0.125 ? 'attack' : roll < 0.25 ? 'flee' : 'none', t: 4, struck: false };
          m.set(a.id, r);
        }
        if (r.kind === 'flee' && r.t > 2.6) {
          // backs off, keeping an eye on it
          const away = e.x >= a.x ? 1 : -1;
          e.x += away * 170 * dt;
          e.facing = away === 1 ? -1 : 1;
        } else if (r.kind === 'attack' && !r.struck) {
          e.facing = a.x >= e.x ? 1 : -1;
          if (e.state === 'idle' || e.state === 'walk') {
            e.state = 'punch';
            e.stateTimer = 0.35;
            e.animTime = 0;
          }
          if (e.state === 'punch' && e.animTime > 0.15 && d < 120) {
            r.struck = true;
            a.hit(e.x);
          }
        }
      }
    }
  }
}
