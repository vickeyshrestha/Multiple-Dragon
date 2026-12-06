/**
 * Distant sky traffic: airline flybys (Nepal Airlines A350 / Yeti Airlines ATR-72 / Buddha Air ATR-72) for the
 * Kathmandu + Pokhara skies, the Pokhara hot air balloons, and a shared collision-avoidance pass so nothing that
 * flies ever touches anything else (balloons, King Pakoda, planes, helicopters, paragliders).
 *
 * Priority (higher never moves for lower): balloons / fixed obstacles (King Pakoda + bubble) > planes >
 * helicopters > paragliders. Each lower object picks the nearest clear altitude around everything above it that is
 * within a horizontal look-ahead, and eases there (rate-limited, so the motion stays smooth).
 *
 * All sprites are pre-keyed PNGs; flyby frames are pre-scaled + haze-tinted once into cached canvases, so the per-frame
 * cost is a handful of drawImage calls (no getImageData, no filters).
 */
import { onCanvasCacheReset } from './canvasReset';
import { AIRLINER_META, type AirlineId } from './airlinerMeta';
import { BALLOON_META } from './balloonMeta';

export type SkyRect = { x0: number; y0: number; x1: number; y1: number; tag?: string };
export type { AirlineId };

const AIRLINES: AirlineId[] = ['nepal_airlines_a350', 'yeti_airlines', 'buddha_air'];

export const SKY_SPRITE_FILES: string[] = [
  ...AIRLINES.flatMap((a) => [0, 1, 2, 3, 4, 5].map((f) => `planes/${a}_${f}.png`)),
  ...[0, 1, 2, 3].flatMap((v) => [`balloons/balloon_${v}_idle.png`, `balloons/balloon_${v}_fire.png`]),
];

type ImgSrc = (name: string) => HTMLImageElement | undefined;
let imgSrc: ImgSrc | null = null;
export function setSkyImageSource(fn: ImgSrc): void {
  imgSrc = fn;
}

/** Fixed obstacles supplied by the engine each frame (Stage 1: King Pakoda + his speech bubble). */
let fixedAvoid: SkyRect[] = [];
export function setSkyAvoidRects(rects: SkyRect[]): void {
  fixedAvoid = rects;
}

// ---------------------------------------------------------------------------------------------------------------
// Sprite helpers

const scaledCache = new Map<string, HTMLCanvasElement>();
onCanvasCacheReset(() => scaledCache.clear());
function getImg(name: string): HTMLImageElement | null {
  const img = imgSrc?.(name);
  return img && img.naturalWidth > 0 ? img : null;
}
/** Pre-scaled (and optionally haze-tinted) copy of a sprite, built once. */
function scaledSprite(name: string, w: number, haze: string | null): HTMLCanvasElement | null {
  const iw = Math.max(1, Math.round(w));
  const key = `${name}|${iw}|${haze ?? ''}`;
  const hit = scaledCache.get(key);
  if (hit) return hit;
  const img = getImg(name);
  if (!img) return null;
  const c = document.createElement('canvas');
  c.width = iw;
  c.height = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * iw));
  const cx = c.getContext('2d');
  if (!cx) return null;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(img, 0, 0, c.width, c.height);
  if (haze) {
    cx.globalCompositeOperation = 'source-atop';
    cx.fillStyle = haze;
    cx.fillRect(0, 0, c.width, c.height);
  }
  if (scaledCache.size > 260) scaledCache.clear();
  scaledCache.set(key, c);
  return c;
}

/**
 * Draw an airliner frame. (cx, cy) = centre of the frame-0 silhouette; every frame is registered to it.
 * dir 1 = flying right (sprite default), -1 = mirrored. angle > 0 = nose down.
 */
/** nav / anti-collision light anchors in frame-0 UV space (u: tail 0 -> nose 1, v: top 0 -> bottom 1) */
const LIGHT_UV: Record<AirlineId, { wing: [number, number]; tail: [number, number]; beacon: [number, number] }> = {
  nepal_airlines_a350: { wing: [0.33, 0.31], tail: [0.05, 0.6], beacon: [0.6, 0.4] },
  yeti_airlines: { wing: [0.31, 0.34], tail: [0.09, 0.08], beacon: [0.62, 0.42] },
  buddha_air: { wing: [0.32, 0.33], tail: [0.08, 0.1], beacon: [0.62, 0.42] },
};

/** Steady airliner lighting: red beacon pulse + white double-flash strobes (wingtip, tail). */
function drawAirlinerLights(
  ctx: CanvasRenderingContext2D,
  airline: AirlineId,
  cx: number,
  cy: number,
  width: number,
  dir: 1 | -1,
  angle: number,
  t: number
): void {
  const f0 = AIRLINER_META[airline].frames[0];
  const s = width / f0.w;
  const uv = LIGHT_UV[airline];
  const ph = t % 1.3; // strobe cycle: two quick flashes
  const strobe = ph < 0.06 || (ph > 0.16 && ph < 0.22) ? 1 : 0;
  const beacon = Math.max(0, Math.sin(t * 5.2)) ** 6;
  if (!strobe && beacon < 0.05) return;
  ctx.save();
  ctx.translate(cx, cy);
  if (dir < 0) ctx.scale(-1, 1);
  if (angle) ctx.rotate(angle);
  ctx.globalCompositeOperation = 'lighter';
  const dot = (u: number, v: number, r: number, col: string, a: number) => {
    const x = (u - 0.5) * f0.w * s;
    const y = (v - 0.5) * f0.h * s;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${col}, ${a.toFixed(2)})`);
    g.addColorStop(1, `rgba(${col}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const r = Math.max(2.5, width * 0.035);
  if (strobe) {
    dot(uv.wing[0], uv.wing[1], r, '255, 255, 255', 0.95);
    dot(uv.tail[0], uv.tail[1], r * 0.8, '255, 255, 255', 0.8);
  }
  if (beacon >= 0.05) dot(uv.beacon[0], uv.beacon[1], r * 0.9, '255, 60, 50', 0.85 * beacon);
  ctx.restore();
}

export function drawAirliner(
  ctx: CanvasRenderingContext2D,
  airline: AirlineId,
  frame: number,
  cx: number,
  cy: number,
  width: number,
  dir: 1 | -1,
  angle: number,
  alpha = 1,
  haze: string | null = null,
  prescale = false
): boolean {
  const meta = AIRLINER_META[airline];
  const f0 = meta.frames[0];
  const f = meta.frames[frame];
  const s = width / f0.w;
  const name = `planes/${airline}_${frame}.png`;
  const src: CanvasImageSource | null = prescale ? scaledSprite(name, f.w * s, haze) : getImg(name);
  if (!src) return false;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  if (dir < 0) ctx.scale(-1, 1);
  if (angle) ctx.rotate(angle);
  ctx.drawImage(src, (f.ox - f0.w / 2) * s, (f.oy - f0.h / 2) * s, f.w * s, f.h * s);
  ctx.restore();
  return true;
}

/** Height of the frame-0 silhouette for a given draw width. */
export function airlinerHeight(airline: AirlineId, width: number): number {
  const f0 = AIRLINER_META[airline].frames[0];
  return (f0.h / f0.w) * width;
}

/** Vertical distance from the frame-0 centre down to this frame's wheel-contact line (for runway placement). */
export function airlinerWheelDrop(airline: AirlineId, frame: number, width: number): number {
  const meta = AIRLINER_META[airline];
  const f0 = meta.frames[0];
  const f = meta.frames[frame];
  const s = width / f0.w;
  return (f.oy + (f.wheelY ?? f.h) - f0.h / 2) * s;
}

// ---------------------------------------------------------------------------------------------------------------
// Avoidance

const MARGIN = 6;
interface Placement {
  off: number;
  alpha: number;
  seen: number; // frame counter of the last placement
}
class SkyAvoider {
  obstacles: SkyRect[] = [];
  private placements = new Map<string, Placement>();
  private frameNo = 0;
  lastFeasible = true;
  lastAlpha = 1;
  reset(): void {
    this.placements.clear();
  }
  beginFrame(): void {
    this.frameNo++;
    this.obstacles.length = 0;
  }
  add(r: SkyRect): void {
    this.obstacles.push(r);
  }
  /** True when a w x h box centred at (cx, y) clears every obstacle within `look` px horizontally. */
  isClear(cx: number, y: number, w: number, h: number, look: number): boolean {
    const l = cx - w / 2 - look;
    const r = cx + w / 2 + look;
    for (const o of this.obstacles) {
      if (o.x1 <= l || o.x0 >= r) continue;
      if (Math.min(o.y1 + MARGIN, y + h / 2) - Math.max(o.y0 - MARGIN, y - h / 2) > 0) return false;
    }
    return true;
  }
  /** Nearest clear centre-y for a w x h object at cx, considering obstacles within `look` px horizontally. */
  findY(cx: number, y0: number, w: number, h: number, yMin: number, yMax: number, look: number): number {
    const l = cx - w / 2 - look;
    const r = cx + w / 2 + look;
    const rel: SkyRect[] = [];
    for (const o of this.obstacles) if (o.x1 > l && o.x0 < r) rel.push(o);
    const lo = yMin + h / 2;
    const hi = Math.max(lo, yMax - h / 2);
    const clampY = (y: number) => Math.max(lo, Math.min(hi, y));
    const overlap = (y: number) => {
      let sum = 0;
      for (const o of rel) {
        const a = Math.min(o.y1 + MARGIN, y + h / 2) - Math.max(o.y0 - MARGIN, y - h / 2);
        if (a > 0) sum += a;
      }
      return sum;
    };
    const base = clampY(y0);
    this.lastFeasible = true;
    if (rel.length === 0 || overlap(base) === 0) return base;
    let best = base;
    let bestCost = Infinity;
    for (const o of rel) {
      for (const c of [o.y0 - MARGIN - h / 2 - 0.5, o.y1 + MARGIN + h / 2 + 0.5]) {
        const y = clampY(c);
        const ov = overlap(y);
        const cost = ov * 1000 + Math.abs(y - y0);
        if (cost < bestCost) {
          bestCost = cost;
          best = y;
        }
      }
    }
    this.lastFeasible = bestCost < 1000;
    return best;
  }
  /**
   * Stateful placement: eases this object's vertical offset towards the nearest clear altitude (max `rate` px/s),
   * registers its final rect as an obstacle for everything of lower priority, and returns its centre y.
   */
  place(id: string, cx: number, y0: number, w: number, h: number, yMin: number, yMax: number, look: number, rate: number, dt: number, fadeable = false): number {
    const target = this.findY(cx, y0, w, h, yMin, yMax, look) - y0;
    let p = this.placements.get(id);
    const feasible = this.lastFeasible;
    if (!p || this.frameNo - p.seen > 3) {
      // first sight / re-entering the screen: start on a clear altitude (it was off-screen, so no visible jump)
      p = { off: target, seen: this.frameNo, alpha: feasible ? 1 : 0 };
      this.placements.set(id, p);
    } else {
      p.seen = this.frameNo;
      const step = rate * dt;
      p.off += Math.max(-step, Math.min(step, target - p.off));
    }
    const y = y0 + p.off;
    if (fadeable) {
      // Boxed in (no clear altitude within the look-ahead) or not clear yet: fade into the haze before any contact,
      // and back in once the air is clear. A faded-out flyer is not an obstacle for anyone.
      let danger = !feasible;
      if (!danger) {
        for (const o of this.obstacles) {
          if (o.x1 > cx - w / 2 - 110 && o.x0 < cx + w / 2 + 110 && o.y1 + 4 > y - h / 2 && o.y0 - 4 < y + h / 2) {
            danger = true;
            break;
          }
        }
      }
      p.alpha = Math.max(0, Math.min(1, p.alpha + (danger ? -14 : 2.5) * dt));
    }
    this.lastAlpha = p.alpha;
    if (p.alpha > 0.02) this.add({ x0: cx - w / 2, y0: y - h / 2, x1: cx + w / 2, y1: y + h / 2, tag: id });
    return y;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Scene state

interface Plane {
  id: number;
  airline: AirlineId;
  w: number;
  h: number;
  dir: 1 | -1;
  sx: number; // sky-space x (screen x + cameraX * PLANE_PAR)
  speed: number;
  baseY: number;
  vyc: number;
  off: number;
  y: number;
  vy: number;
  /** avoidance: committed altitude offset target, vertical rate of the offset, seconds the cruise lane has been clear */
  tgt: number;
  vOff: number;
  clearT: number;
  seen: boolean;
  /** smoothed nose pitch (rad) */
  pitch: number;
  phase: number;
  trail: number[]; // flat [sx, y, sx, y, ...] newest last
  trailT: number;
}
interface Balloon {
  variant: number;
  scale: number;
  par: number;
  wx: number;
  vx: number;
  cy: number;
  off: number;
  firing: number; // seconds of burn left
  climbT: number; // -1 = not climbing
  climbDur: number;
  climbFrom: number;
  lift: number;
  cooldown: number;
  // per-frame layout
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
}
interface SkyState {
  lastTime: number;
  planes: Plane[];
  balloons: Balloon[];
  nextSpawn: number;
  nextId: number;
  avoider: SkyAvoider;
  frameKey: string;
  dt: number;
  cameraX: number;
  viewW: number;
  laneTop: number;
  compact: boolean;
}
export type SkyKind = 'ktm' | 'pkr';
const PLANE_PAR = 0.06;
const states: Record<SkyKind, SkyState> = {
  ktm: newState(),
  pkr: newState(),
};
function newState(): SkyState {
  return {
    lastTime: -1,
    planes: [],
    balloons: [],
    nextSpawn: 0,
    nextId: 1,
    avoider: new SkyAvoider(),
    frameKey: '',
    dt: 0,
    cameraX: 0,
    viewW: 1280,
    laneTop: 435,
    compact: false,
  };
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function pickAirline(): AirlineId {
  const r = Math.random();
  return r < 0.4 ? 'yeti_airlines' : r < 0.8 ? 'buddha_air' : 'nepal_airlines_a350';
}

/** Airliners cruise a high lane at the top of the sky (box edges, not centres), above balloons / King Pakoda. */
function planeBounds(st: SkyState, _kind: SkyKind): { yMin: number; yMax: number } {
  return { yMin: st.laneTop * 0.012, yMax: st.laneTop * 0.3 };
}
/** Preferred cruise altitude (centre y): just below the HUD panels; they only climb higher to pass over things. */
function cruiseBounds(st: SkyState): { lo: number; hi: number } {
  return { lo: st.laneTop * 0.205, hi: st.laneTop * 0.255 };
}

function spawnPlane(st: SkyState, kind: SkyKind, time: number): void {
  const airline = pickAirline();
  const big = airline === 'nepal_airlines_a350';
  const k = st.compact ? 0.84 : 1;
  const w = (big ? rnd(122, 140) : rnd(98, 118)) * k; // natural size for cruise altitude
  const h = airlinerHeight(airline, w);
  void kind;
  const other = st.planes[st.planes.length - 1];
  let dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  const screenX0 = (d: number) => (d > 0 ? -w * 0.6 - 30 : st.viewW + w * 0.6 + 30);
  let speed = (big ? rnd(50, 60) : rnd(38, 50)) * k;
  if (other) {
    // A second airliner only trails the first: same heading, same speed -> the gap between them never closes
    dir = other.dir;
    speed = other.speed;
    const otherX = other.sx - st.cameraX * PLANE_PAR;
    const gap = dir > 0 ? otherX - other.w / 2 - (screenX0(dir) + w / 2) : screenX0(dir) - w / 2 - (otherX + other.w / 2);
    if (gap < 220) {
      st.nextSpawn = time + 1.5;
      return;
    }
  }
  const cb = cruiseBounds(st);
  const baseY = rnd(cb.lo, cb.hi);
  const screenX = screenX0(dir);
  const mid = (cb.lo + cb.hi) / 2;
  st.planes.push({
    id: st.nextId++,
    airline,
    w,
    h,
    dir,
    sx: screenX + st.cameraX * PLANE_PAR,
    speed,
    baseY,
    vyc: (baseY < mid ? 1 : -1) * rnd(0.6, 1.2), // gentle descent from high / climb from low
    off: 0,
    y: baseY,
    vy: 0,
    tgt: 0,
    vOff: 0,
    clearT: 0,
    seen: false,
    pitch: 0,
    phase: Math.random() * 10,
    trail: [],
    trailT: 0,
  });
  st.nextSpawn = time + rnd(4, 10);
}

function initBalloons(st: SkyState): void {
  // 3 far / high (scale 0.55, parallax 0.14) + 2 nearer mid-sky (scale 0.78, parallax 0.24); all 4 designs.
  const far = [0, 2, 3];
  const near = [1, Math.floor(Math.random() * 4)];
  const vFar = rnd(6, 9);
  const vNear = rnd(8, 12);
  st.balloons = [
    ...far.map((v, i) => mkBalloon(v, 0.55, 0.14, i / far.length, vFar)),
    ...near.map((v, i) => mkBalloon(v, 0.78, 0.24, (i + 0.35) / near.length, vNear)),
  ];
}
function mkBalloon(variant: number, scale: number, par: number, slot: number, vx: number): Balloon {
  return {
    variant,
    scale,
    par,
    wx: slot, // fraction of the wrap span (same speed inside a depth group = they never catch each other)
    vx,
    cy: 0,
    off: rnd(-12, 12),
    firing: 0,
    climbT: -1,
    climbDur: 1,
    climbFrom: 0,
    lift: 0,
    cooldown: rnd(0.5, 5),
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    visible: false,
  };
}

function updateBalloons(st: SkyState, time: number, dt: number): void {
  const base = st.compact ? 92 : 100;
  // Two depth bands that can never touch (+-14px buoyancy range each) and sit below the airliner lane
  const far = st.laneTop * 0.29;
  const near = st.laneTop * 0.515;
  for (const b of st.balloons) {
    b.cy = b.scale < 0.7 ? far : near;
    b.h = base * b.scale;
    const m = BALLOON_META[b.variant].idle;
    b.w = (b.h * m.w) / m.h;
    const span = st.viewW + 520;
    const raw = b.wx * span + b.vx * time - st.cameraX * b.par;
    b.x = (((raw % span) + span) % span) - 260;
    // Burner-driven buoyancy: slow sink while cruising, +14..22px smooth climb per burn
    if (b.climbT >= 0) {
      b.climbT += dt;
      const p = Math.min(1, b.climbT / b.climbDur);
      const e = p * p * (3 - 2 * p);
      b.off = b.climbFrom - b.lift * e;
      if (p >= 1) b.climbT = -1;
    } else {
      b.off += 3.2 * dt;
    }
    if (b.firing > 0) b.firing = Math.max(0, b.firing - dt);
    b.cooldown -= dt;
    if (b.off > 8) b.cooldown = Math.min(b.cooldown, 0.4);
    if (b.cooldown <= 0 && b.firing <= 0 && b.climbT < 0) {
      if (b.off > -8) {
        b.firing = rnd(0.9, 1.4);
        b.lift = rnd(14, 22);
        b.climbFrom = b.off;
        b.climbT = 0;
        b.climbDur = b.firing + 0.7;
      }
      b.cooldown = rnd(3.5, 7.0);
    }
    b.off = Math.max(-14, Math.min(14, b.off));
    b.y = b.cy + b.off;
    b.visible = b.x + b.w / 2 >= -160 && b.x - b.w / 2 <= st.viewW + 160;
  }
}

function updatePlanes(st: SkyState, kind: SkyKind, time: number, dt: number): void {
  const { yMin, yMax } = planeBounds(st, kind);
  if (st.planes.length < 2 && time >= st.nextSpawn) spawnPlane(st, kind, time);
  for (let i = st.planes.length - 1; i >= 0; i--) {
    const p = st.planes[i];
    p.sx += p.dir * p.speed * dt;
    p.baseY += p.vyc * dt;
    const cb = cruiseBounds(st);
    if (p.baseY < cb.lo || p.baseY > cb.hi) {
      p.vyc = 0; // reached the cruise band edge: level off (never bounce back)
      p.baseY = Math.max(cb.lo, Math.min(cb.hi, p.baseY));
    }
    const cx = p.sx - st.cameraX * PLANE_PAR;
    if ((p.dir > 0 && cx > st.viewW + p.w + 60) || (p.dir < 0 && cx < -p.w - 60) || cx < -2000 || cx > st.viewW + 2000) {
      st.planes.splice(i, 1);
      continue;
    }
  }
  for (const p of st.planes) {
    const cx = p.sx - st.cameraX * PLANE_PAR;
    const w = p.w + 8;
    const hBox = p.h + 6;
    const prevY = p.y;
    // Airliner-style avoidance: look far ahead, COMMIT to one altitude change (no flip-flopping over/under), ease
    // into it with a gentle spring at a capped climb rate, and only return to cruise once the lane has stayed clear.
    const LOOK = 460;
    const want = st.avoider.findY(cx, p.baseY, w, hBox, yMin, yMax, LOOK) - p.baseY;
    if (!p.seen) {
      p.seen = true; // spawns off-screen: start on a clear altitude
      p.tgt = want;
      p.off = want;
      p.vOff = 0;
    } else if (!st.avoider.isClear(cx, p.baseY + p.tgt, w, hBox, LOOK)) {
      p.tgt = want; // committed altitude is no longer clear: pick the nearest clear one
      p.clearT = 0;
    } else if (p.tgt !== 0) {
      p.clearT = st.avoider.isClear(cx, p.baseY, w, hBox, LOOK) ? p.clearT + dt : 0;
      if (p.clearT > 1.8) p.tgt = 0; // back down / up to the cruise lane, just as smoothly
    }
    if (dt > 0) {
      const wn = 0.9; // critically damped spring (~4 s to settle), climb rate capped like a real airliner
      const acc = wn * wn * (p.tgt - p.off) - 2 * wn * p.vOff;
      p.vOff = Math.max(-26, Math.min(26, p.vOff + acc * dt));
      p.off += p.vOff * dt;
    }
    p.y = p.baseY + p.off;
    st.avoider.add({ x0: cx - w / 2, y0: p.y - hBox / 2, x1: cx + w / 2, y1: p.y + hBox / 2, tag: `plane${p.id}` });
    if (dt > 0) p.vy = p.vy * 0.9 + ((p.y - prevY) / dt) * 0.1;
    // nose follows the climb rate smoothly (level in cruise; at most ~5 degrees)
    const pitchTarget = Math.max(-0.09, Math.min(0.09, Math.atan2(p.vy, p.speed)));
    p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.5);
    // contrail sample (sky space) at the tail
    p.trailT += dt;
    if (p.trailT >= 0.08) {
      p.trailT = 0;
      p.trail.push(cx - p.dir * p.w * 0.47 + st.cameraX * PLANE_PAR, p.y + p.h * 0.02);
      if (p.trail.length > 60) p.trail.splice(0, 2);
    }
  }
}

/** Begin (or reuse, if this time was already laid out) the sky frame for a stage sky. */
export function beginSkyFrame(kind: SkyKind, time: number, cameraX: number, viewW: number, laneTop: number): SkyFrame {
  const st = states[kind];
  const key = `${time}`;
  if (st.frameKey === key) return new SkyFrame(st, kind, true);
  if (st.lastTime < 0 || time < st.lastTime - 0.5 || time - st.lastTime > 5) {
    // new stage / restart: fresh sky
    st.planes = [];
    st.balloons = [];
    st.avoider.reset();
    st.nextSpawn = time + 1.2;
    st.lastTime = time;
  }
  st.dt = Math.max(0, Math.min(0.1, time - st.lastTime));
  st.lastTime = time;
  st.frameKey = key;
  st.cameraX = cameraX;
  st.viewW = viewW;
  st.laneTop = laneTop;
  st.compact = viewW < 760;
  st.avoider.beginFrame();
  if (kind === 'pkr') {
    if (st.balloons.length === 0) initBalloons(st);
    updateBalloons(st, time, st.dt);
    st.balloons.forEach((b, i) => st.avoider.add({ x0: b.x - b.w / 2 - 4, y0: b.y - b.h / 2 - 4, x1: b.x + b.w / 2 + 4, y1: b.y + b.h / 2 + 4, tag: `balloon${i}` }));
  } else {
    for (const r of fixedAvoid) st.avoider.add({ ...r, tag: 'fixed' });
  }
  updatePlanes(st, kind, time, st.dt);
  return new SkyFrame(st, kind, false);
}

export class SkyFrame {
  constructor(
    private st: SkyState,
    private kind: SkyKind,
    private reused: boolean
  ) {}
  /**
   * Place a lower-priority flyer (helicopter / paraglider): returns its collision-free centre y.
   * Call in priority order, every frame. (cx, y0) = its own intended centre; w x h its box.
   */
  place(id: string, cx: number, y0: number, w: number, h: number): number {
    const key = `${this.kind}:${id}`;
    if (this.reused) return lastPlaced.get(key) ?? y0;
    const y = this.st.avoider.place(id, cx, y0, w, h, this.st.laneTop * 0.19, this.st.laneTop - 112, 280, 230, this.st.dt, true);
    lastPlaced.set(key, y);
    lastAlpha.set(key, this.st.avoider.lastAlpha);
    return y;
  }
  /** Opacity of a placed flyer (fades out when it has nowhere clear to fly). */
  alpha(id: string): number {
    return lastAlpha.get(`${this.kind}:${id}`) ?? 1;
  }
}
const lastPlaced = new Map<string, number>();
const lastAlpha = new Map<string, number>();

// ---------------------------------------------------------------------------------------------------------------
// Drawing

const HAZE: Record<SkyKind, string> = {
  ktm: 'rgba(150, 120, 190, 0.18)',
  pkr: 'rgba(170, 160, 200, 0.14)',
};

export function drawSkyPlanes(ctx: CanvasRenderingContext2D, kind: SkyKind, time: number): void {
  const st = states[kind];
  for (const p of st.planes) {
    const cx = p.sx - st.cameraX * PLANE_PAR;
    if (cx < -p.w - 40 || cx > st.viewW + p.w + 40) continue;
    const bob = Math.sin(time * 0.7 + p.phase) * 0.6; // barely-there air current, not a bounce
    // contrail: faint, fading behind the tail
    const n = p.trail.length / 2;
    if (n >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      const tailX = cx - p.dir * p.w * 0.47;
      let px = tailX;
      let py = p.y + bob + p.h * 0.02;
      for (let i = n - 1; i >= 0; i--) {
        const x = p.trail[i * 2] - st.cameraX * PLANE_PAR;
        const y = p.trail[i * 2 + 1] + bob;
        const age = (n - 1 - i) / n;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.26 * (1 - age)})`;
        ctx.lineWidth = 1.2 + p.w / 90 + age * 2.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
        px = x;
        py = y;
      }
      ctx.restore();
    }
    // smoothed pitch from the actual climb rate: level in cruise, nose up/down only while changing altitude
    const angle = p.pitch;
    // ONE airframe sprite only: the alternate frames are separate renders whose outline doesn't line up, and
    // swapping them made the wings / fuselage jitter like flapping. Lights blink procedurally on top instead.
    drawAirliner(ctx, p.airline, 0, cx, p.y + bob, p.w, p.dir, angle, 0.95, HAZE[kind], true);
    drawAirlinerLights(ctx, p.airline, cx, p.y + bob, p.w, p.dir, angle, time + p.phase);
  }
}

export function drawSkyBalloons(ctx: CanvasRenderingContext2D, time: number): void {
  const st = states.pkr;
  for (const b of st.balloons) {
    if (!b.visible) continue;
    const fire = b.firing > 0;
    const fm = BALLOON_META[b.variant][fire ? 'fire' : 'idle'];
    const im = BALLOON_META[b.variant].idle;
    const s = b.h / im.h;
    const name = `balloons/balloon_${b.variant}_${fire ? 'fire' : 'idle'}.png`;
    const c = scaledSprite(name, fm.w * s, b.scale < 0.7 ? 'rgba(170, 170, 210, 0.16)' : 'rgba(170, 170, 210, 0.08)');
    if (!c) continue;
    // ~12 Hz burner flicker: tiny alternating scale pulse on the fire frame
    const flick = fire ? (Math.floor(time * 12) & 1 ? 1.012 : 0.994) : 1;
    const left = b.x - (im.w * s) / 2 + fm.ox * s;
    const top = b.y - (im.h * s) / 2 + fm.oy * s;
    if (flick !== 1) {
      const pivotX = b.x;
      const pivotY = b.y + b.h * 0.25;
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.scale(flick, flick);
      ctx.drawImage(c, left - pivotX, top - pivotY);
      ctx.restore();
      // burner glow pulse
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gx = b.x;
      const gy = b.y + b.h * 0.24;
      const r = b.w * (Math.floor(time * 12) & 1 ? 0.3 : 0.24);
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
      g.addColorStop(0, 'rgba(255, 190, 90, 0.35)');
      g.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
      ctx.restore();
    } else {
      ctx.drawImage(c, left, top);
    }
  }
}

/** Debug / tests: current flyer boxes. */
export function debugSkyState(kind: SkyKind): { planes: SkyRect[]; balloons: SkyRect[]; obstacles: SkyRect[] } {
  const st = states[kind];
  return {
    planes: st.planes.map((p) => {
      const cx = p.sx - st.cameraX * PLANE_PAR;
      return { x0: cx - p.w / 2, y0: p.y - p.h / 2, x1: cx + p.w / 2, y1: p.y + p.h / 2, tag: `plane${p.id}` };
    }),
    balloons: st.balloons.map((b) => ({ x0: b.x - b.w / 2, y0: b.y - b.h / 2, x1: b.x + b.w / 2, y1: b.y + b.h / 2 })),
    obstacles: st.avoider.obstacles.slice(),
  };
}
