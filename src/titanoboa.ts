/**
 * Chitwan: the titanoboa crossing. When everyone reaches the river bottom, a ~10 m snake swims slowly across the whole
 * screen from right to left (about 25 s), half under the water. Twice it slows, rears its head and stares at one of
 * the heroes. The heroes stand frozen in fear and talk over the comms; when it is gone they have a short word about
 * it. Pure scenery: the snake never attacks.
 */

import { drawBoa3D, ensureSpecies, wildModelReady, wildModelsFailed } from './wildlife3d';

export interface BoaHost {
  cameraX(): number;
  viewW(): number;
  depthScale(z: number): number;
  bounds(x: number): { minY: number; maxY: number };
  players(): Array<{ x: number; z: number }>;
  ripple(x: number, z: number, big: boolean): void;
  hiss(): void;
}

const PPM = 105; // game px per metre (Saroj ~1.75 m = 184 px)
const LENGTH_M = 10; // a big green anaconda, nose to tail
const MODEL_LEN = 6.6; // the model's straight length in its own units
// the coiled body lies left of the model's centre point (model units; refined from each drawn frame)
const BODY_MIN = -3.5;
const BODY_MAX = -0.2;
const TOTAL = 25; // seconds on screen
const STARE = { rise: 1.5, hold: 2.4, fall: 1.2 };

type Phase = 'idle' | 'wait' | 'swim' | 'done';

export class TitanoboaCrossing {
  phase: Phase = 'idle';
  private t = 0;
  private x = 0;
  private z = 0;
  private v = 0;
  private animT = 0;
  private rear = 0;
  private stareIdx = 0;
  private stareT = -1;
  private lookAt: { x: number; z: number } | null = null;
  private rippleT = 0;
  private waitT = 0;
  /** the head's world x from the last draw */
  headX = 0;
  private offMin = 0;
  private offMax = 0;

  constructor(private host: BoaHost) {}

  reset(): void {
    this.phase = 'idle';
  }

  preload(): void {
    ensureSpecies('boa');
  }

  /** the heroes stand frozen while it crosses */
  get active(): boolean {
    return this.phase === 'wait' || this.phase === 'swim';
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  /** begin: returns false when the model can never show (load failed), so the caller just skips the scene */
  start(): boolean {
    if (wildModelsFailed('boa')) {
      this.phase = 'done';
      return false;
    }
    ensureSpecies('boa');
    this.phase = 'wait';
    this.waitT = 0;
    return true;
  }

  private begin(): void {
    const h = this.host;
    const camX = h.cameraX();
    const vw = h.viewW();
    const b = h.bounds(camX + vw / 2);
    // swim along the half of the river away from the heroes, so it passes behind or in front of them, not through them
    const ps = h.players();
    const mid = (b.minY + b.maxY) / 2;
    const avgZ = ps.length ? ps.reduce((a, p) => a + p.z, 0) / ps.length : mid;
    const range = b.maxY - b.minY;
    this.z = avgZ > mid ? b.minY + range * 0.28 : b.maxY - range * 0.22;
    const scale = this.scale();
    this.offMin = BODY_MIN * scale;
    this.offMax = BODY_MAX * scale;
    this.x = camX + vw - this.offMin + 30;
    this.headX = this.x + this.offMin;
    const dist = vw + (this.offMax - this.offMin) + 60;
    // two stares, each crawling at ~15% speed, inside the 25 s
    const stareTime = 2 * (STARE.rise + STARE.hold + STARE.fall);
    this.v = dist / (TOTAL - stareTime * 0.85);
    this.t = 0;
    this.animT = 0;
    this.rear = 0;
    this.stareIdx = 0;
    this.stareT = -1;
    this.phase = 'swim';
    this.host.hiss();
  }

  private scale(): number {
    return ((PPM * LENGTH_M) / MODEL_LEN) * this.host.depthScale(this.z);
  }

  /** returns true on the frame the snake has gone (the caller starts the after-talk) */
  update(dt: number): boolean {
    const h = this.host;
    if (this.phase === 'wait') {
      // a few seconds for the model to arrive, else skip the scene
      this.waitT += dt;
      if (wildModelReady('boa')) this.begin();
      else if (this.waitT > 6 || wildModelsFailed('boa')) {
        this.phase = 'done';
        return true;
      }
      return false;
    }
    if (this.phase !== 'swim') return false;
    this.t += dt;
    const camX = h.cameraX();
    const vw = h.viewW();
    const scale = this.scale();
    const headSx = this.headX - camX;
    // a stare when the head reaches 62% and 30% of the screen
    if (this.stareT < 0 && this.stareIdx < 2 && headSx < vw * (this.stareIdx === 0 ? 0.62 : 0.3)) {
      this.stareT = 0;
      this.stareIdx++;
      const ps = h.players();
      const p = ps.length ? ps[Math.floor(Math.random() * ps.length)] : null;
      this.lookAt = p ? { x: p.x, z: p.z } : null;
      h.hiss();
    }
    let speedK = 1;
    if (this.stareT >= 0) {
      this.stareT += dt;
      const { rise, hold, fall } = STARE;
      const st = this.stareT;
      const ease = (u: number) => u * u * (3 - 2 * u);
      if (st < rise) this.rear = ease(st / rise);
      else if (st < rise + hold) this.rear = 1 + Math.sin((st - rise) * 2.2) * 0.04;
      else if (st < rise + hold + fall) this.rear = 1 - ease((st - rise - hold) / fall);
      else {
        this.rear = 0;
        this.stareT = -1;
        this.lookAt = null;
      }
      speedK = 0.15 + 0.85 * (1 - Math.min(1, this.rear * 1.5));
    }
    this.x -= this.v * speedK * dt;
    // the slither keeps pace with the glide (slow and lazy while it stares)
    this.animT += dt * Math.max(0.3, (this.v * speedK) / (0.38 * scale));
    // a wake: rings off the head and along the body
    this.rippleT -= dt;
    if (this.rippleT <= 0) {
      this.rippleT = 0.32;
      h.ripple(this.headX, this.z + (Math.random() - 0.5) * 16, true);
      h.ripple(this.x + this.offMin + Math.random() * (this.offMax - this.offMin), this.z + (Math.random() - 0.5) * 40, false);
    }
    this.headX -= this.v * speedK * dt;
    if (this.x + this.offMax < camX - 20) {
      this.phase = 'done';
      return true;
    }
    return false;
  }

  drawables(ctx: CanvasRenderingContext2D): Array<{ z: number; draw: () => void }> {
    if (this.phase !== 'swim') return [];
    return [{ z: this.z, draw: () => this.draw(ctx) }];
  }

  private draw(ctx: CanvasRenderingContext2D): void {
    const h = this.host;
    const scale = this.scale();
    const sx = this.x - h.cameraX();
    const headWX = this.headX;
    const res = drawBoa3D(ctx, {
      sx,
      sy: this.z,
      scale,
      time: this.animT,
      rear: 0.1 + this.rear * 0.9, // the head always rides up at the surface a little
      look: this.lookAt ? { dx: this.lookAt.x - headWX, dz: this.lookAt.z - this.z } : null,
      elevation: 0.28,
      waterY: 0.17,
    });
    if (res) {
      const camX = h.cameraX();
      this.headX = res.hx + camX;
      this.offMin = res.minX + camX - this.x;
      this.offMax = res.maxX + camX - this.x;
    }
  }
}
