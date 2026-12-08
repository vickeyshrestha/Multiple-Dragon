/**
 * G.rev-style cinematics for the two aerial stages (Stage 1-2 top-down, Stage 3-2 side-scroller):
 *
 * - JetShowcase: the 5-10 s pre-stage 3D inspection of the squadron. One continuous camera glides through
 *   keyframes (low nose close-up -> sweeping 3/4 bank -> tight engine pass -> pull back over the formation -> the
 *   gameplay framing) on a Catmull-Rom spline, so there are no hard cuts. The stage's radio starts right away.
 *   Any fire / bomb / Enter / tap skips it (a short dissolve, never a jump).
 * - CineCam: the boss / mini-boss intro beat. A screen-space camera (pan + zoom over the composed frame) that tracks
 *   live targets (the boss, then the squadron, then the arena framing) with exponential damping: continuous, no
 *   teleports, no blackout, and it always eases back to the exact gameplay framing (identity) when the beat ends.
 *
 * Nothing here touches physics, collisions, waves or scoring: it only changes what the camera shows, and every
 * override (jet showcase look, fog, camera transform) returns to the gameplay values when its sequence ends,
 * is skipped, or the stage is torn down (reset()).
 */
import { drawJetShowcase, JET_PAINT, setJetShowcaseBoost, type ShowcaseCam, type ShowcaseJet } from './fighterJet3d';

type V3 = [number, number, number];
interface Key {
  t: number;
  eye: V3;
  target: V3;
  up: V3;
  fov: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
/** Catmull-Rom on one component */
const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
const crV = (a: V3, b: V3, c: V3, d: V3, t: number): V3 => [cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t), cr(a[2], b[2], c[2], d[2], t)];

/**
 * Camera keyframes around the lead jet (jet units: nose +Z, wings X, up +Y). The last key is the stage's own
 * gameplay viewpoint (top-down chase for 1-2, left-flank profile for 3-2), so the dissolve into gameplay lines up.
 */
const KEYS_TOP: Key[] = [
  { t: 0.0, eye: [0.62, -0.1, 1.15], target: [0, 0.02, 0.32], up: [0, 1, 0], fov: 36 }, // low, dramatic nose close-up
  { t: 0.27, eye: [1.35, 0.28, 0.3], target: [0, 0, 0.08], up: [0, 1, 0], fov: 38 }, // sweeping 3/4 as it banks
  { t: 0.52, eye: [0.38, 0.24, -1.05], target: [0, 0.03, -0.42], up: [0, 1, 0], fov: 36 }, // tight engine / thruster pass
  { t: 0.76, eye: [-0.8, 1.15, -2.3], target: [0, 0, -0.7], up: [0, 1, 0.2], fov: 40 }, // rise behind: the formation
  { t: 1.0, eye: [0, 3.6, -1.3], target: [0, 0, 0.3], up: [0, 0.15, 1], fov: 38 }, // settle into the top-down chase view
];
const KEYS_SIDE: Key[] = [
  { t: 0.0, eye: [-0.6, -0.12, 1.12], target: [0, 0.02, 0.32], up: [0, 1, 0], fov: 36 },
  { t: 0.27, eye: [-1.3, 0.32, -0.25], target: [0, 0, 0.05], up: [0, 1, 0], fov: 38 },
  { t: 0.52, eye: [-0.42, 0.2, -1.05], target: [0, 0.03, -0.42], up: [0, 1, 0], fov: 36 },
  { t: 0.76, eye: [-2.1, 1.0, -1.7], target: [0.4, 0, -0.6], up: [0, 1, 0], fov: 40 },
  { t: 1.0, eye: [-3.9, 0.7, 0.2], target: [0.5, 0, 0.2], up: [0, 1, 0], fov: 36 }, // the side-scroller's flank view
];
/** wingmen around the lead (P1 at the origin) */
const FORM_TOP: V3[] = [[0, 0, 0], [-1.15, -0.12, -0.95], [1.15, -0.12, -0.95], [0, -0.2, -1.9]];
const FORM_SIDE: V3[] = [[0, 0, 0], [0.95, -0.5, -0.85], [1.9, 0.38, -1.45], [0.95, 0.75, -2.1]];

export interface ShowcaseMood {
  /** fog / backdrop mask colour (CSS + three hex) and how far into the squadron it reaches (jet units) */
  css: string;
  hex: number;
  near: number;
  far: number;
}
export const MOOD_JUNGLE: ShowcaseMood = { css: '#7f9a8a', hex: 0x7f9a8a, near: 1.6, far: 6.5 }; // dense jungle mist
export const MOOD_STRATO: ShowcaseMood = { css: '#b8cbe4', hex: 0xb8cbe4, near: 1.8, far: 7.5 }; // 60,000 ft cloud deck

export class JetShowcase {
  on = false;
  t = 0;
  /** total length, s (configurable; the last FADE seconds dissolve into gameplay) */
  readonly dur: number;
  static readonly FADE = 0.9;
  private keys: Key[];
  private form: V3[];
  /** true once the dissolve started: the stage brings its jets in for gameplay then */
  released = false;

  constructor(view: 'top' | 'side', private mood: ShowcaseMood, dur = 7.5) {
    this.dur = clamp(dur, 5, 10);
    this.keys = view === 'top' ? KEYS_TOP : KEYS_SIDE;
    this.form = view === 'top' ? FORM_TOP : FORM_SIDE;
  }

  start(): void {
    this.on = true;
    this.t = 0;
    this.released = false;
  }

  /** fire / bomb / Enter / tap: jump to the dissolve (it still fades, never cuts) */
  skip(): void {
    if (!this.on) return;
    this.t = Math.max(this.t, this.dur - JetShowcase.FADE * 0.7);
  }

  /** returns true on the frame the sequence ends */
  update(dt: number): boolean {
    if (!this.on) return false;
    this.t += dt;
    if (!this.released && this.t >= this.dur - JetShowcase.FADE) this.released = true;
    if (this.t >= this.dur) {
      this.on = false;
      return true;
    }
    return false;
  }

  /** 1 while the showcase owns the screen, fading to 0 across the dissolve */
  get alpha(): number {
    if (!this.on) return 0;
    return 1 - smooth(this.dur - JetShowcase.FADE, this.dur, this.t);
  }

  /** the camera at the current time (eased so it starts and settles gently) */
  private cam(): ShowcaseCam {
    const u = smooth(0, 1, clamp(this.t / this.dur, 0, 1)) * 0.5 + clamp(this.t / this.dur, 0, 1) * 0.5;
    const K = this.keys;
    let i = 0;
    while (i < K.length - 2 && u > K[i + 1].t) i++;
    const a = K[Math.max(0, i - 1)];
    const b = K[i];
    const c = K[i + 1];
    const d = K[Math.min(K.length - 1, i + 2)];
    const s = clamp((u - b.t) / Math.max(1e-4, c.t - b.t), 0, 1);
    return {
      eye: crV(a.eye, b.eye, c.eye, d.eye, s),
      target: crV(a.target, b.target, c.target, d.target, s),
      up: crV(a.up, b.up, c.up, d.up, s),
      fov: cr(a.fov, b.fov, c.fov, d.fov, s),
    };
  }

  /** the squadron, P1 in the lead, gently banking / bobbing (count = players in the stage, 1..4) */
  private jets(count: number, time: number): ShowcaseJet[] {
    const out: ShowcaseJet[] = [];
    const n = clamp(count, 1, 4);
    for (let i = 0; i < n; i++) {
      const f = this.form[i];
      const ph = time * 1.3 + i * 1.7;
      // the lead rolls through a slow showcase bank during the 3/4 sweep
      const sweep = i === 0 ? 0.55 * Math.sin(clamp((this.t / this.dur - 0.12) / 0.4, 0, 1) * Math.PI) : 0;
      out.push({
        pos: [f[0] + Math.sin(ph * 0.7) * 0.04, f[1] + Math.sin(ph) * 0.05, f[2] + Math.sin(ph * 0.5) * 0.03],
        bank: sweep + Math.sin(ph * 0.8) * 0.12,
        pitch: Math.sin(ph * 0.6) * 0.05,
        yaw: 0,
        paint: JET_PAINT[i % JET_PAINT.length],
      });
    }
    return out;
  }

  /**
   * Draw over the stage's (already drawn) background: the dense mood fog that masks the plain backdrop, the 3D
   * squadron, letterbox bars and the skip hint. `u` = the stage's UI scale.
   */
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, u: number, count: number, time: number): void {
    const a = this.alpha;
    if (a <= 0) return;
    ctx.save();
    // heavy atmospheric fog: soft-masks the background during the close-ups (thinner toward the frame centre)
    ctx.globalAlpha = a * 0.86;
    ctx.fillStyle = this.mood.css;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.1, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(10,16,24,0.38)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    drawJetShowcase(ctx, 0, 0, W, H, this.jets(count, time), this.cam(), { color: this.mood.hex, near: this.mood.near, far: this.mood.far }, a);
    // cinema bars + skip hint
    const bar = Math.round(H * 0.085 * a);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    if (this.t > 0.8 && !this.released) {
      ctx.globalAlpha = Math.min(1, (this.t - 0.8) * 2) * 0.85;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `${Math.round(8 * u)}px "Press Start 2P", monospace`;
      ctx.textAlign = 'right';
      ctx.fillText('SKIP ▶  FIRE / ENTER', W - 14 * u, Math.max(bar - 8 * u, 16 * u));
      ctx.globalAlpha = 1;
    }
  }

  reset(): void {
    this.on = false;
    this.t = 0;
    this.released = false;
  }
}

/** a screen-space target the boss-intro camera frames: centre (px) and zoom (1 = gameplay framing) */
export interface CineTarget {
  x: number;
  y: number;
  zoom: number;
}

export class CineCam {
  private on = false;
  private t = 0;
  private dur = 0;
  private segs: Array<{ until: number; target: () => CineTarget | null }> = [];
  x = 0;
  y = 0;
  zoom = 1;
  bars = 0;
  private boostK = 0;

  /** segments: each frames its (live) target until `until` seconds; afterwards the camera settles to gameplay */
  start(dur: number, segs: Array<{ until: number; target: () => CineTarget | null }>, W: number, H: number): void {
    this.on = true;
    this.t = 0;
    this.dur = dur;
    this.segs = segs;
    if (this.zoom <= 1.0005) {
      this.x = W / 2;
      this.y = H / 2;
    }
  }

  get active(): boolean {
    return this.on || this.zoom > 1.002 || this.bars > 0.01 || this.boostK > 0.01;
  }

  update(dt: number, W: number, H: number): void {
    let tx = W / 2;
    let ty = H / 2;
    let tz = 1;
    if (this.on) {
      this.t += dt;
      const seg = this.segs.find((s) => this.t < s.until);
      const tg = seg?.target() ?? null;
      if (tg) {
        tx = tg.x;
        ty = tg.y;
        tz = tg.zoom;
      }
      if (this.t >= this.dur) this.on = false;
    }
    // exponential damping: continuous position + velocity feel, never a jump
    const k = 1 - Math.exp(-dt * (this.on ? 2.6 : 3.2));
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    this.zoom += (tz - this.zoom) * k;
    if (!this.on && Math.abs(this.zoom - 1) < 0.002) this.zoom = 1;
    this.bars += ((this.on ? 1 : 0) - this.bars) * (1 - Math.exp(-dt * 4));
    // the jets' showcase specular / AO emphasis rides the beat and is fully off once combat runs
    this.boostK += ((this.on ? 1 : 0) - this.boostK) * (1 - Math.exp(-dt * 3));
    if (this.boostK < 0.01 && !this.on) this.boostK = 0;
    setJetShowcaseBoost(this.boostK);
  }

  /** apply the camera to the world layer (call after ctx.save(), before drawing the world) */
  apply(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    if (this.zoom <= 1.0005) return;
    const z = this.zoom;
    // keep the zoomed view inside the frame (no empty edges)
    const cx = clamp(this.x, W / (2 * z), W - W / (2 * z));
    const cy = clamp(this.y, H / (2 * z), H - H / (2 * z));
    ctx.translate(W / 2, H / 2);
    ctx.scale(z, z);
    ctx.translate(-cx, -cy);
  }

  /** letterbox bars over the world (under the HUD) */
  drawBars(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    if (this.bars <= 0.01) return;
    const b = Math.round(H * 0.07 * this.bars);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, b);
    ctx.fillRect(0, H - b, W, b);
  }

  reset(): void {
    this.on = false;
    this.t = 0;
    this.zoom = 1;
    this.bars = 0;
    this.boostK = 0;
    setJetShowcaseBoost(0);
  }
}
