/**
 * G.rev-style cinematics for the two aerial stages (Stage 1-2 top-down, Stage 3-2 side-scroller):
 *
 * - JetShowcase: the pre-stage 3D inspection of Player 1's jet. One continuous camera orbits it (low nose close-up,
 *   3/4 sweeps, under the engines, dead astern, a barrel roll, overhead) on a Catmull-Rom spline with dutch-angle
 *   rolls, through a sky with a low sun behind the jet and layered volumetric cloud banks streaming past. Its LAST
 *   key is computed every frame to be exactly the gameplay camera framing P1 at its own formation slot and size,
 *   so when the dissolve starts the playable P1 is already drawn in the same spot: the showcased jet simply becomes
 *   the playable jet. Wingmen (P2-P4) fly in from the screen edge as usual. Any fire / bomb / Enter / tap skips it.
 * - CineCam: the boss / mini-boss intro beat. A screen-space camera (pan + zoom + roll over the composed frame) that
 *   whip-pans between live targets (the boss's face, P1's jet, the two-shot) with exponential damping, a cinematic
 *   grade (vignette + anamorphic streak) and the jets re-rendered sharp while zoomed. It always eases back to the
 *   exact gameplay framing (identity) when the beat ends.
 * - JetOutro: the end-of-stage send-off. Three cut shots of the squadron blasting off at jet speed: roaring over a
 *   low camera, accelerating out of a tracking shot, and shrinking into the sun from astern.
 *
 * Nothing here touches physics, collisions, waves or scoring: it only changes what the camera shows, and every
 * override (jet showcase look, fog, camera transform, jet resolution) returns to the gameplay values when its
 * sequence ends, is skipped, or the stage is torn down (reset()).
 */
import { drawJetShowcase, JET_PAINT, setJetResolutionScale, setJetShowcaseBoost, type ShowcaseCam, type ShowcaseJet } from './fighterJet3d';
import { isTouchDevice } from './graphicsSettings';
import { onCanvasCacheReset } from './canvasReset';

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
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const TAN15 = Math.tan((15 * Math.PI) / 180);

/** camera basis for projecting world points to screen px (same conventions as three's lookAt) */
interface Basis {
  eye: V3;
  f: V3;
  r: V3;
  u: V3;
  /** px per (unit / depth) */
  k: number;
  W: number;
  H: number;
}
function basis(cam: ShowcaseCam, W: number, H: number): Basis {
  const f = norm(sub(cam.target, cam.eye));
  const r = norm(cross(f, cam.up));
  const u = cross(r, f);
  return { eye: cam.eye, f, r, u, k: H / 2 / Math.tan((cam.fov * Math.PI) / 360), W, H };
}
function project(b: Basis, p: V3): { x: number; y: number; z: number; s: number } | null {
  const v = sub(p, b.eye);
  const z = dot(v, b.f);
  if (z < 0.05) return null;
  const s = b.k / z;
  return { x: b.W / 2 + dot(v, b.r) * s, y: b.H / 2 - dot(v, b.u) * s, z, s };
}

// ------------------------------------------------------------------ sky, sun and volumetric clouds

export interface ShowcaseMood {
  /** fog colour (CSS + three hex); sky gradient zenith / horizon, the ground haze seen looking down, the sun's tint */
  css: string;
  hex: number;
  near: number;
  far: number;
  skyTop: string;
  skyBot: string;
  ground: string;
  sun: [number, number, number];
}
export const MOOD_JUNGLE: ShowcaseMood = { css: '#7f9a8a', hex: 0x9fb8b0, near: 1.6, far: 6.5, skyTop: '#3f74b8', skyBot: '#d8e6e2', ground: '#6f8f74', sun: [255, 214, 150] };
export const MOOD_STRATO: ShowcaseMood = { css: '#b8cbe4', hex: 0xc6d6ea, near: 1.8, far: 7.5, skyTop: '#2f5fae', skyBot: '#e6eef8', ground: '#c9d6e6', sun: [255, 226, 176] };

let puffLit: HTMLCanvasElement | null = null;
let puffShade: HTMLCanvasElement | null = null;
onCanvasCacheReset(() => {
  puffLit = null;
  puffShade = null;
});
function puffSprites(): [HTMLCanvasElement, HTMLCanvasElement] {
  if (puffLit && puffShade) return [puffLit, puffShade];
  const mk = (stops: Array<[number, string]>) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [o, col] of stops) gr.addColorStop(o, col);
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
    return c;
  };
  puffLit = mk([
    [0, 'rgba(255,255,255,0.95)'],
    [0.45, 'rgba(250,250,252,0.75)'],
    [0.75, 'rgba(240,244,250,0.3)'],
    [1, 'rgba(240,244,250,0)'],
  ]);
  puffShade = mk([
    [0, 'rgba(150,164,190,0.8)'],
    [0.5, 'rgba(160,174,198,0.5)'],
    [1, 'rgba(170,182,204,0)'],
  ]);
  return [puffLit, puffShade];
}

interface Puff {
  o: V3;
  r: number;
}
interface Cluster {
  p: V3;
  puffs: Puff[];
}
/**
 * World-space cloud banks around the flight path: each a cluster of soft puffs drawn twice (a shadowed core offset
 * away from the sun, then the sunlit body), depth-sorted and split into the layers behind / in front of the jet. The
 * field wraps along Z around the camera so it streams past forever.
 */
class CloudField {
  private clusters: Cluster[] = [];
  private readonly span = 90;
  constructor(seed: number) {
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = isTouchDevice() ? 16 : 30;
    for (let i = 0; i < n; i++) {
      const deck = i % 3 === 0; // a third of the banks form the deck far below
      const p: V3 = [(rnd() - 0.5) * 46, deck ? -7 - rnd() * 4 : (rnd() - 0.62) * 9, rnd() * this.span];
      const puffs: Puff[] = [];
      const m = deck ? 9 : 6 + Math.floor(rnd() * 4);
      const big = deck ? 2.6 : 1.1 + rnd() * 1.2;
      for (let j = 0; j < m; j++) {
        puffs.push({ o: [(rnd() - 0.5) * big * 2.6, (rnd() - 0.4) * big * 0.7, (rnd() - 0.5) * big * 1.6], r: big * (0.55 + rnd() * 0.6) });
      }
      this.clusters.push({ p, puffs });
    }
  }

  /** draw the puffs farther (back) or nearer (front) than `split` depth; `travel` = distance flown along +Z */
  draw(ctx: CanvasRenderingContext2D, b: Basis, sunX: number, sunY: number, travel: number, split: number, layer: 'back' | 'front', alpha: number): void {
    if (alpha <= 0.01) return;
    const [lit, shade] = puffSprites();
    const items: Array<{ x: number; y: number; z: number; r: number; fade: number }> = [];
    const z0 = b.eye[2] - this.span * 0.35;
    for (const c of this.clusters) {
      const cz = z0 + ((((c.p[2] - travel - z0) % this.span) + this.span) % this.span);
      for (const pf of c.puffs) {
        const q = project(b, [c.p[0] + pf.o[0], c.p[1] + pf.o[1], cz + pf.o[2]]);
        if (!q) continue;
        if (layer === 'back' ? q.z < split : q.z >= split) continue;
        const r = pf.r * q.s;
        if (r < 2 || q.x < -r || q.x > b.W + r || q.y < -r || q.y > b.H + r) continue;
        // fade puffs that are about to hit the lens, and the far ones into the haze
        const fade = smooth(0.4, 2.2, q.z) * (1 - smooth(this.span * 0.45, this.span * 0.62, q.z));
        if (fade <= 0.01) continue;
        items.push({ x: q.x, y: q.y, z: q.z, r, fade });
      }
    }
    items.sort((a, b2) => b2.z - a.z);
    ctx.save();
    for (const it of items) {
      const d = Math.max(1, Math.hypot(it.x - sunX, it.y - sunY));
      const dx = (it.x - sunX) / d;
      const dy = (it.y - sunY) / d;
      const a = alpha * it.fade * (layer === 'front' ? 0.7 : 1);
      ctx.globalAlpha = a * 0.75;
      ctx.drawImage(shade, it.x + dx * it.r * 0.28 - it.r, it.y + dy * it.r * 0.28 - it.r, it.r * 2, it.r * 2);
      ctx.globalAlpha = a;
      ctx.drawImage(lit, it.x - dx * it.r * 0.12 - it.r * 0.92, it.y - dy * it.r * 0.12 - it.r * 0.92, it.r * 1.84, it.r * 1.84);
    }
    ctx.restore();
  }
}

/** sky gradient (its horizon follows the camera pitch; bent toward the ground haze when looking down) */
function drawSky(ctx: CanvasRenderingContext2D, b: Basis, mood: ShowcaseMood, alpha: number): void {
  if (alpha <= 0.01) return;
  const down = smooth(0.25, 0.85, -b.f[1]);
  ctx.save();
  ctx.globalAlpha = alpha;
  const flat = norm([b.f[0], 0, b.f[2]]);
  const hz = Math.abs(b.f[1]) < 0.97 ? project(b, add(b.eye, mul(flat, 400))) : null;
  const hy = hz ? clamp(hz.y, -b.H, b.H * 2) : b.H * 0.5;
  const g = ctx.createLinearGradient(0, hy - b.H * 0.9, 0, hy + b.H * 0.25);
  g.addColorStop(0, mood.skyTop);
  g.addColorStop(0.8, mood.skyBot);
  g.addColorStop(1, mood.skyBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, b.W, b.H);
  if (down > 0.01) {
    ctx.globalAlpha = alpha * down;
    ctx.fillStyle = mood.ground;
    ctx.fillRect(0, 0, b.W, b.H);
  }
  ctx.restore();
}

/** the low sun behind the jet: glow, disc and slow god rays (drawn under the jet) */
function drawSun(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, mood: ShowcaseMood, alpha: number, time: number): void {
  if (alpha <= 0.01) return;
  const [r, g, b] = mood.sun;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, R * 6);
  halo.addColorStop(0, `rgba(${r},${g},${b},0.55)`);
  halo.addColorStop(0.25, `rgba(${r},${g},${b},0.18)`);
  halo.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(x - R * 6, y - R * 6, R * 12, R * 12);
  // god rays: thin wedges slowly turning
  ctx.translate(x, y);
  ctx.rotate(time * 0.05);
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2;
    const w = 0.05 + 0.04 * Math.sin(i * 2.3);
    const L = R * (7 + 3 * Math.sin(i * 1.7 + time * 0.4));
    const gr = ctx.createLinearGradient(0, 0, Math.cos(a0) * L, Math.sin(a0) * L);
    gr.addColorStop(0, `rgba(${r},${g},${b},0.16)`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a0 - w) * L, Math.sin(a0 - w) * L);
    ctx.lineTo(Math.cos(a0 + w) * L, Math.sin(a0 + w) * L);
    ctx.closePath();
    ctx.fill();
  }
  ctx.rotate(-time * 0.05);
  const disc = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
  disc.addColorStop(0, 'rgba(255,255,250,1)');
  disc.addColorStop(0.6, `rgba(255,${Math.min(255, g + 30)},${Math.min(255, b + 60)},0.9)`);
  disc.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** lens-flare ghosts along the sun -> centre line and an anamorphic streak (drawn over everything) */
function drawFlare(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, alpha: number): void {
  if (alpha <= 0.01) return;
  const cx = W / 2;
  const cy = H / 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const ghosts: Array<[number, number, string]> = [
    [0.35, 0.05, '160,200,255'],
    [0.7, 0.025, '255,190,140'],
    [1.25, 0.07, '140,255,210'],
    [1.6, 0.04, '200,160,255'],
  ];
  for (const [k, s, col] of ghosts) {
    const gx = x + (cx - x) * k;
    const gy = y + (cy - y) * k;
    const r = Math.min(W, H) * s;
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
    g.addColorStop(0, `rgba(${col},${0.16 * alpha})`);
    g.addColorStop(0.7, `rgba(${col},${0.08 * alpha})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
  }
  const sg = ctx.createLinearGradient(x - W * 0.5, y, x + W * 0.5, y);
  sg.addColorStop(0, 'rgba(160,200,255,0)');
  sg.addColorStop(0.5, `rgba(200,225,255,${0.22 * alpha})`);
  sg.addColorStop(1, 'rgba(160,200,255,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(x - W * 0.5, y - 2, W, 4);
  ctx.restore();
}

/** shared scene draw: sky, sun, back clouds, 3D jets, front clouds, flare */
function drawCineScene(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  cam: ShowcaseCam,
  jets: ShowcaseJet[],
  mood: ShowcaseMood,
  clouds: CloudField,
  travel: number,
  jetAlpha: number,
  skyAlpha: number,
  time: number
): void {
  const b = basis(cam, W, H);
  // camera-relative low sun: always behind the jet, drifting with the camera's heading for a little parallax
  const yaw = Math.atan2(b.f[0], b.f[2]);
  const lead = jets.length ? project(b, jets[0].pos) : null;
  const jx = lead ? lead.x : W / 2;
  const sunX = W * 0.5 + (jx - W * 0.5) * 0.25 - W * 0.22 + Math.sin(yaw) * W * 0.08;
  const sunY = H * 0.27 + Math.cos(yaw * 0.7) * H * 0.04 + b.f[1] * H * 0.3;
  const sunR = Math.min(W, H) * 0.045;
  drawSky(ctx, b, mood, skyAlpha);
  drawSun(ctx, sunX, sunY, sunR, mood, skyAlpha, time);
  const split = lead ? lead.z : 3;
  clouds.draw(ctx, b, sunX, sunY, travel, split, 'back', skyAlpha);
  drawJetShowcase(ctx, 0, 0, W, H, jets, cam, { color: mood.hex, near: split + 2, far: split + 45 }, jetAlpha);
  clouds.draw(ctx, b, sunX, sunY, travel, split, 'front', skyAlpha);
  drawFlare(ctx, sunX, sunY, W, H, skyAlpha);
}

// ------------------------------------------------------------------ pre-stage showcase

/**
 * Orbit keys around P1 (jet units: nose +Z, wings X, up +Y). The final key is computed from the gameplay framing
 * (handoffKey), so it is not listed here.
 */
const KEYS_TOP: Key[] = [
  { t: 0.0, eye: [0.55, -0.08, 1.25], target: [0, 0.02, 0.3], up: [0.18, 1, 0], fov: 34 }, // low nose close-up, dutch
  { t: 0.14, eye: [1.45, 0.15, 0.45], target: [0, 0, 0.1], up: [0, 1, 0], fov: 36 }, // right 3/4
  { t: 0.28, eye: [1.1, -0.38, -1.0], target: [0, 0, -0.2], up: [-0.22, 1, 0], fov: 36 }, // under the right engines
  { t: 0.42, eye: [-0.15, 0.42, -1.55], target: [0, 0.02, -0.35], up: [0, 1, 0], fov: 34 }, // dead astern, on the burners
  { t: 0.56, eye: [-1.45, 0.3, -0.4], target: [0, 0, 0], up: [0.25, 1, 0], fov: 36 }, // left flank through the barrel roll
  { t: 0.7, eye: [-1.0, 0.95, 1.2], target: [0, 0, 0.15], up: [0, 1, 0], fov: 38 }, // high left front
  { t: 0.85, eye: [0.25, 2.6, 0.2], target: [0, 0, 0.1], up: [0, 0.3, 1], fov: 34 }, // overhead, the frame rolls nose-up
];
const KEYS_SIDE: Key[] = [
  { t: 0.0, eye: [-0.55, -0.1, 1.25], target: [0, 0.02, 0.3], up: [-0.18, 1, 0], fov: 34 },
  { t: 0.14, eye: [1.4, 0.2, 0.5], target: [0, 0, 0.1], up: [0, 1, 0], fov: 36 },
  { t: 0.28, eye: [1.0, -0.38, -1.05], target: [0, 0, -0.2], up: [0.22, 1, 0], fov: 36 },
  { t: 0.42, eye: [0.15, 0.45, -1.55], target: [0, 0.02, -0.35], up: [0, 1, 0], fov: 34 },
  { t: 0.56, eye: [-1.45, 0.35, -0.5], target: [0, 0, 0], up: [0.22, 1, 0], fov: 36 },
  { t: 0.7, eye: [-1.6, 0.9, 0.9], target: [0, 0, 0.15], up: [0, 1, 0], fov: 38 },
  { t: 0.85, eye: [-2.7, 0.55, 0.3], target: [0, 0, 0.1], up: [0, 1, 0], fov: 34 },
];
/** wingmen around the lead (P1 at the origin), used by the outro */
const FORM_TOP: V3[] = [[0, 0, 0], [-1.15, -0.12, -0.95], [1.15, -0.12, -0.95], [0, -0.2, -1.9]];
const FORM_SIDE: V3[] = [[0, 0, 0], [0.95, -0.5, -0.85], [1.9, 0.38, -1.45], [0.95, 0.75, -2.1]];

/** where P1 will be drawn in gameplay: screen px of its centre and its nose-to-tail size */
export interface JetHandoff {
  x: number;
  y: number;
  size: number;
}

/**
 * The gameplay camera, framing the jet at (h.x, h.y) at h.size px: same direction, lens and up as drawJet3D (top:
 * above and a little behind, nose up the screen) / drawJetSide3D (off the left flank, a touch above).
 */
function handoffKey(view: 'top' | 'side', W: number, H: number, h: JetHandoff): Key {
  const k = H / 2 / TAN15;
  // px per jet unit in gameplay: drawJet3D frames 0.86 jet lengths per `size` (1.5 size px square over a 1.29 unit
  // view); drawJetSide3D frames exactly `size` px per unit
  const S = Math.max(8, view === 'top' ? h.size / 0.86 : h.size);
  const D = k / S;
  const dir = view === 'top' ? norm([0, 0.95, -0.3]) : norm([-Math.cos(0.18), Math.sin(0.18), 0]);
  const upHint: V3 = view === 'top' ? [0, 0, 1] : [0, 1, 0];
  const ref: V3 = view === 'top' ? [0, 0, 0.04] : [0, 0, 0]; // the point the gameplay renderer centres its square on
  const f = mul(dir, -1);
  const r = norm(cross(f, upHint));
  const u = cross(r, f);
  const ox = (h.x - W / 2) / S;
  const oy = (h.y - H / 2) / S;
  const C = add(add(ref, mul(r, -ox)), mul(u, oy));
  return { t: 1, eye: add(C, mul(dir, D)), target: C, up: upHint, fov: 30 };
}

export class JetShowcase {
  on = false;
  t = 0;
  /** total length, s (the last FADE seconds dissolve into gameplay) */
  readonly dur: number;
  static readonly FADE = 0.9;
  private keys: Key[];
  private clouds: CloudField;
  private handoff: JetHandoff | null = null;
  /** true once the dissolve started: the stage brings its jets in for gameplay then */
  released = false;

  constructor(private view: 'top' | 'side', private mood: ShowcaseMood, dur = 8.5) {
    this.dur = clamp(dur, 5, 10);
    this.keys = view === 'top' ? KEYS_TOP : KEYS_SIDE;
    this.clouds = new CloudField(view === 'top' ? 71 : 913);
  }

  start(): void {
    this.on = true;
    this.t = 0;
    this.released = false;
  }

  /** loading screen: draw one mid-orbit frame offscreen so the showcase renderer, sky and cloud sprites are built */
  warm(ctx: CanvasRenderingContext2D, W: number, H: number, u: number): void {
    const on = this.on;
    const t = this.t;
    this.on = true;
    this.t = this.dur * 0.3;
    try {
      this.draw(ctx, W, H, u, 0);
    } finally {
      this.on = on;
      this.t = t;
    }
  }

  /** where P1 sits in gameplay (call every frame before update / draw) */
  setHandoff(h: JetHandoff): void {
    this.handoff = h;
  }

  /** fire / bomb / Enter / tap: jump to the dissolve (it still fades, never cuts to black) */
  skip(): void {
    if (!this.on) return;
    this.t = Math.max(this.t, this.dur - JetShowcase.FADE);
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

  /** 0..1 progress of the camera path: reaches the handoff exactly when the dissolve starts */
  private get prog(): number {
    const lin = clamp(this.t / (this.dur - JetShowcase.FADE), 0, 1);
    return smooth(0, 1, lin) * 0.4 + lin * 0.6;
  }

  private cam(W: number, H: number): ShowcaseCam {
    const u = this.prog;
    const K = this.handoff ? [...this.keys, handoffKey(this.view, W, H, this.handoff)] : this.keys;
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

  /** P1 alone: gentle bob, a full barrel roll mid-orbit, settling to the exact gameplay pose for the handoff */
  private lead(time: number): ShowcaseJet {
    const u = this.prog;
    const live = 1 - smooth(0.78, 0.98, u);
    const roll = Math.PI * 2 * smooth(0.47, 0.63, u);
    return {
      pos: [Math.sin(time * 0.9) * 0.04 * live, Math.sin(time * 1.3) * 0.05 * live, Math.sin(time * 0.6) * 0.03 * live],
      bank: roll * (u < 0.7 ? 1 : 0) + Math.sin(time * 1.05) * 0.12 * live,
      pitch: Math.sin(time * 0.8) * 0.05 * live,
      yaw: 0,
      paint: JET_PAINT[0],
    };
  }

  /**
   * Draw over the stage's (already drawn) background: sky, sun, clouds and the 3D jet. In the last stretch the sky
   * and clouds thin out so the real stage shows through by the time the dissolve hands over. `u` = UI scale.
   */
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, u: number, time: number): void {
    const a = this.alpha;
    if (a <= 0) return;
    const cam = this.cam(W, H);
    const skyA = a * (1 - smooth(0.84, 0.995, this.prog));
    drawCineScene(ctx, W, H, cam, [this.lead(time)], this.mood, this.clouds, time * 9, a, skyA, time);
    // cinema bars + skip hint
    const bar = Math.round(H * 0.085 * a * (1 - smooth(0.9, 1, this.prog) * 0.6));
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

// ------------------------------------------------------------------ end-of-stage send-off

/** seconds on each camera while they talk */
const TALK_SHOT = 6.5;
const TALK_MAX = 60;

/**
 * The squadron's send-off, and the last thing seen of the stage: A) a low camera ahead of them: they roar over and past
 * the lens; then, for as long as they are still talking on the radio, B) flying along with them, cut between four slow
 * cameras; C) a tracking shot that keeps pace until they hit the burners and leave it behind; D) from astern, shrinking
 * into the sun until the stage has faded out. A white flash covers each cut. It never hands back to the game.
 */
export class JetOutro {
  on = false;
  t = 0;
  /** the last shot is well under way: the stage may fade out (over the running cutscene) */
  ended = false;
  private step: 'over' | 'talk' | 'leave' | 'away' = 'over';
  private s = 0;
  private cruise = 0;
  private form: V3[];
  private clouds: CloudField;

  constructor(private view: 'top' | 'side', private mood: ShowcaseMood) {
    this.form = view === 'top' ? FORM_TOP : FORM_SIDE;
    this.clouds = new CloudField(view === 'top' ? 301 : 557);
  }

  start(): void {
    this.reset();
    this.on = true;
  }

  /** `talking` = the radio is still busy: stay with them */
  update(dt: number, talking: boolean): void {
    if (!this.on) return;
    this.t += dt;
    this.s += dt;
    if (this.t > TALK_MAX) talking = false; // whatever the radio does, the stage ends
    const go = (step: typeof this.step) => {
      this.step = step;
      this.s = 0;
    };
    if (this.step === 'over' && this.s >= 2.2) go(talking ? 'talk' : 'leave');
    else if (this.step === 'talk') {
      if (!talking) go('leave');
      else if (this.s >= TALK_SHOT) {
        this.cruise++;
        this.s = 0;
      }
    } else if (this.step === 'leave' && this.s >= 2.2) go('away');
    if (this.step === 'away' && this.s >= 1.2) this.ended = true;
  }

  /** current shot (0 over, 1 leaving, 2 away, 3+ alongside), its local time and the distance flown in it */
  private shot(): { i: number; s: number; z: number } {
    const s = this.s;
    if (this.step === 'talk') return { i: 3 + (this.cruise % 4), s, z: 9 * s };
    const i = this.step === 'over' ? 0 : this.step === 'leave' ? 1 : 2;
    const z = i === 0 ? -16 + 7 * s + 2.4 * s * s : i === 1 ? 9 * s + 0.4 + 2.4 * s * s * s : 1.5 + 3 * s + 6 * s * s;
    return { i, s, z };
  }

  private jets(count: number, z: number, i: number, s: number, time: number): ShowcaseJet[] {
    const out: ShowcaseJet[] = [];
    const n = clamp(count, 1, 4);
    for (let k = 0; k < n; k++) {
      const f = this.form[k];
      const ph = time * 1.4 + k * 1.9;
      const climb = i === 2 ? s * s * 0.5 : 0;
      out.push({
        pos: [f[0] + Math.sin(ph * 0.7) * 0.03, f[1] + Math.sin(ph) * 0.04 + climb, f[2] + z],
        bank: (i === 1 ? -0.35 * smooth(0, 1.4, s) : 0) + Math.sin(ph * 0.8) * 0.08,
        pitch: i === 2 ? 0.18 * smooth(0, 1, s) : i === 0 ? 0.08 : 0,
        yaw: 0,
        paint: JET_PAINT[k % JET_PAINT.length],
      });
    }
    return out;
  }

  private cam(i: number, s: number, z: number): ShowcaseCam {
    const side = this.view === 'side' ? -1 : 1;
    if (i === 0) {
      // low, ahead and a little to the side: they come straight at the lens and thunder overhead
      return { eye: [0.9 * side, -0.55, 0], target: [0, 0.1, Math.min(z, -0.4) + 0.5], up: [0.12 * side, 1, 0], fov: 46 };
    }
    if (i === 1) {
      // tracking alongside at the formation's cruise speed: the burners kick in and they leave the frame ahead
      const cz = 9 * s;
      return { eye: [2.3 * side, 0.4, cz - 0.7], target: [0, 0, cz + 1.4], up: [0, 1, 0], fov: 42 };
    }
    if (i >= 3) {
      // alongside while they talk: each camera drifts slowly past them
      const cz = 9 * s;
      const k = s / TALK_SHOT - 0.5;
      const at = (eye: V3, target: V3, roll: number, fov: number): ShowcaseCam => ({ eye: [eye[0] * side, eye[1], eye[2] + cz], target: [target[0] * side, target[1], target[2] + cz], up: [roll * side, 1, 0], fov });
      if (i === 3) return at([2.7, 0.5 + 0.25 * k, 0.2 + 1.6 * k], [0, 0, -0.5], 0.05, 42);
      if (i === 4) return at([1.2 - 1.3 * k, 0.4, 2.9], [0, -0.05, -0.6], -0.08, 40);
      if (i === 5) return at([-0.8 + 1.4 * k, 1.35, -4.2 + 0.5 * k], [0, 0, 1.6], 0, 40);
      return at([-2.2, -0.55 - 0.2 * k, 1.5 - 1.2 * k], [0, 0.05, -0.6], 0.12, 44);
    }
    // astern and slightly above, holding still: they shrink toward the sun
    return { eye: [0.4 * side, 0.7, -3.2], target: [0, 0.35, 6], up: [0, 1, 0], fov: 38 };
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, count: number, time: number): void {
    if (!this.on) return;
    const { i, s, z } = this.shot();
    const cam = this.cam(i, s, z);
    // the clouds hold still in the world, so the moving camera (shot B) sweeps them past
    drawCineScene(ctx, W, H, cam, this.jets(count, z, i, s, time), this.mood, this.clouds, 0, 1, 1, time);
    const bar = Math.round(H * 0.085);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    // a white flash over each cut, and a flash-in from the game at the start
    const fl = 1 - smooth(0, this.step === 'over' ? 0.35 : 0.16, this.s);
    if (fl > 0) {
      ctx.fillStyle = `rgba(255,255,255,${fl})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  reset(): void {
    this.on = false;
    this.t = 0;
    this.s = 0;
    this.cruise = 0;
    this.step = 'over';
    this.ended = false;
  }
}

// ------------------------------------------------------------------ boss-intro camera

/** a screen-space target the boss-intro camera frames: centre (px), zoom (1 = gameplay framing) and roll (rad) */
export interface CineTarget {
  x: number;
  y: number;
  zoom: number;
  roll?: number;
}

export class CineCam {
  private on = false;
  private t = 0;
  private dur = 0;
  private segs: Array<{ until: number; target: () => CineTarget | null }> = [];
  x = 0;
  y = 0;
  zoom = 1;
  roll = 0;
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
    return this.on || this.zoom > 1.002 || Math.abs(this.roll) > 0.001 || this.bars > 0.01 || this.boostK > 0.01;
  }

  update(dt: number, W: number, H: number): void {
    let tx = W / 2;
    let ty = H / 2;
    let tz = 1;
    let tr = 0;
    if (this.on) {
      this.t += dt;
      const seg = this.segs.find((s) => this.t < s.until);
      const tg = seg?.target() ?? null;
      if (tg) {
        tx = tg.x;
        ty = tg.y;
        tz = tg.zoom;
        tr = tg.roll ?? 0;
      }
      if (this.t >= this.dur) this.on = false;
    }
    // exponential damping: quick whip pans between targets during the beat, a gentle settle afterwards
    const k = 1 - Math.exp(-dt * (this.on ? 4.2 : 3.2));
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    this.zoom += (tz - this.zoom) * k;
    this.roll += (tr - this.roll) * k;
    if (!this.on && Math.abs(this.zoom - 1) < 0.002) this.zoom = 1;
    if (!this.on && Math.abs(this.roll) < 0.0008) this.roll = 0;
    this.bars += ((this.on ? 1 : 0) - this.bars) * (1 - Math.exp(-dt * 4));
    // the jets' showcase detail (panel lines, bump, glossier shading) rides the beat and is fully off once combat runs
    this.boostK += ((this.on ? 1 : 0) - this.boostK) * (1 - Math.exp(-dt * 3));
    if (this.boostK < 0.01 && !this.on) this.boostK = 0;
    setJetShowcaseBoost(this.boostK);
    setJetResolutionScale(this.zoom);
  }

  /** apply the camera to the world layer (call after ctx.save(), before drawing the world) */
  apply(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    if (this.zoom <= 1.0005 && Math.abs(this.roll) < 0.0008) return;
    const r = this.roll;
    // a rolled frame needs a little extra zoom so no empty corner ever shows
    const cover = Math.abs(Math.cos(r)) + (Math.max(W, H) / Math.min(W, H)) * Math.abs(Math.sin(r));
    const z = Math.max(this.zoom, cover);
    const cx = clamp(this.x, W / (2 * z), W - W / (2 * z));
    const cy = clamp(this.y, H / (2 * z), H - H / (2 * z));
    ctx.translate(W / 2, H / 2);
    if (r) ctx.rotate(r);
    ctx.scale(z, z);
    ctx.translate(-cx, -cy);
  }

  /** letterbox bars + cinematic grade (vignette, anamorphic streak) over the world, under the HUD */
  drawBars(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    if (this.bars <= 0.01) return;
    const k = this.bars;
    ctx.save();
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, `rgba(4,6,14,${0.55 * k})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createLinearGradient(0, 0, W, 0);
    sg.addColorStop(0, 'rgba(120,170,255,0)');
    sg.addColorStop(0.5, `rgba(150,195,255,${0.12 * k})`);
    sg.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, H / 2 - 1.5, W, 3);
    ctx.restore();
    const b = Math.round(H * 0.085 * k);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, b);
    ctx.fillRect(0, H - b, W, b);
  }

  reset(): void {
    this.on = false;
    this.t = 0;
    this.zoom = 1;
    this.roll = 0;
    this.bars = 0;
    this.boostK = 0;
    setJetShowcaseBoost(0);
    setJetResolutionScale(1);
  }
}
