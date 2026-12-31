/**
 * (The finale of stage 5 uses the same people in its 3D world: finaleCrowd.ts.)
 * Stage 1-1: a packed Kathmandu crowd between the faded city and the street's shops, as cheap as a backdrop.
 *
 * - Three rows of silhouette crowd at increasing depth (each its own parallax), painted ONCE into a small atlas
 *   (3 rows x 4 animation frames); nothing is drawn per person while playing.
 * - Animation is frame swapping only. Every person has their own pose timing baked into the frames (cheering,
 *   waving, a Nepal flag, a phone held up, just watching), each card-width section of a row swaps frames on its own
 *   clock, and whole rows sway a little: no robotic unison.
 * - Depth: the further the row, the more it melts into the dusk haze; every head and shoulder line catches a warm
 *   rim from the sunset sky behind, so the silhouettes read against the houses.
 * - Budget: about 3 rows x 5 cards = 15 drawImage calls a frame, ~4-5 MB of canvas, no image files.
 */
import { onCanvasCacheReset } from './canvasReset';

export interface RowSpec {
  seed: number;
  /** parallax (the near city moves at 0.47, the shops at 1) */
  rate: number;
  /** feet below laneTop (negative = up the screen) */
  ground: number;
  /** a standing adult's height, px */
  person: number;
  /** body colour: the front row darkest, the back ones melting into the haze */
  body: string;
  rim: string;
  /** drawn big: rounder shoulders, a waist, coats and bent arms instead of plain blocks */
  tall?: boolean;
}
const ROWS: RowSpec[] = [
  { seed: 101, rate: 0.56, ground: -30, person: 40, body: '#3d2a44', rim: 'rgba(255, 170, 120, 0.55)' },
  { seed: 202, rate: 0.64, ground: -22, person: 48, body: '#2b1d31', rim: 'rgba(255, 160, 105, 0.7)' },
  { seed: 303, rate: 0.72, ground: -14, person: 57, body: '#1b1220', rim: 'rgba(255, 150, 90, 0.85)' },
];
/** Chitwan in the midday sun (the boss's riverfront): the same silhouettes, earthier, a sunlit rim instead of the dusk */
const DAY_ROWS: RowSpec[] = [
  { seed: 404, rate: 0.56, ground: -30, person: 40, body: '#4a4234', rim: 'rgba(255, 228, 160, 0.55)' },
  { seed: 505, rate: 0.64, ground: -22, person: 48, body: '#342d22', rim: 'rgba(255, 222, 150, 0.7)' },
  { seed: 606, rate: 0.72, ground: -14, person: 57, body: '#211c15', rim: 'rgba(255, 215, 140, 0.85)' },
];
export const CROWD_FRAMES = 4;
export const CROWD_STRIP_W = 1200;
const FRAMES = CROWD_FRAMES;
const STRIP_W = CROWD_STRIP_W;
export const CROWD_CARD_W = 300; // screen px per independently-timed section
const CARD_W = CROWD_CARD_W;
export const CROWD_FPS = 4.5;
const FPS = CROWD_FPS;

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Kind = 'cheer' | 'wave' | 'flag' | 'phone' | 'watch';
interface Person {
  x: number;
  h: number;
  kind: Kind;
  phase: number;
  topi: boolean;
  bun: boolean;
  lean: number;
}

/** one silhouette at pose step `p` (0..3) */
function drawPerson(g: CanvasRenderingContext2D, pr: Person, ground: number, p: number, lights: Array<[number, number]>, tall = false): void {
  const h = pr.h;
  const u = h / 60;
  const step = (p + pr.phase) % FRAMES;
  const bob = pr.kind === 'watch' ? (step % 2) * u : step === 2 ? -1.5 * u : 0;
  const cx = pr.x + pr.lean * u;
  const headR = 5.2 * u;
  const headY = ground - h + headR + bob;
  const shY = headY + headR + 3 * u;
  const shW = (tall ? 9.2 : 11.5) * u;
  // body: shoulders down to below the frame (the rows overlap, legs are hidden)
  if (tall) {
    g.beginPath();
    g.moveTo(cx - 2.6 * u, shY - 3 * u);
    g.bezierCurveTo(cx - 4.5 * u, shY - 0.5 * u, cx - shW, shY - 0.6 * u, cx - shW, shY + 4.5 * u);
    g.bezierCurveTo(cx - shW * 0.95, shY + 12 * u, cx - 6.6 * u, shY + 15 * u, cx - 6.8 * u, shY + 20 * u);
    g.quadraticCurveTo(cx - 7.6 * u, shY + 30 * u, cx - 9 * u, ground + 2);
    g.lineTo(cx + 9 * u, ground + 2);
    g.quadraticCurveTo(cx + 7.6 * u, shY + 30 * u, cx + 6.8 * u, shY + 20 * u);
    g.bezierCurveTo(cx + 6.6 * u, shY + 15 * u, cx + shW * 0.95, shY + 12 * u, cx + shW, shY + 4.5 * u);
    g.bezierCurveTo(cx + shW, shY - 0.6 * u, cx + 4.5 * u, shY - 0.5 * u, cx + 2.6 * u, shY - 3 * u);
    g.closePath();
    g.fill();
  }
  g.beginPath();
  g.moveTo(cx - shW, shY + 3 * u);
  g.quadraticCurveTo(cx - shW, shY - 1 * u, cx - shW * 0.45, shY - 1.5 * u);
  g.lineTo(cx + shW * 0.45, shY - 1.5 * u);
  g.quadraticCurveTo(cx + shW, shY - 1 * u, cx + shW, shY + 3 * u);
  g.lineTo(cx + shW * 0.85, ground + 2);
  g.lineTo(cx - shW * 0.85, ground + 2);
  g.closePath();
  if (!tall) g.fill();
  // neck + head
  g.fillRect(cx - 2 * u, headY + headR - u, 4 * u, 4 * u);
  g.beginPath();
  g.ellipse(cx, headY, headR * 0.9, headR, 0, 0, Math.PI * 2);
  g.fill();
  if (pr.topi) {
    // Dhaka topi: a short slanted cap
    g.beginPath();
    g.moveTo(cx - headR * 0.95, headY - headR * 0.35);
    g.lineTo(cx - headR * 0.8, headY - headR * 1.45);
    g.lineTo(cx + headR * 0.95, headY - headR * 1.15);
    g.lineTo(cx + headR * 0.95, headY - headR * 0.35);
    g.closePath();
    g.fill();
  } else if (pr.bun) {
    g.beginPath();
    g.arc(cx - headR * 0.6, headY - headR * 0.75, headR * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  // arms
  const arm = (side: -1 | 1, up: number) => {
    // up: 0 = down by the side, 1 = straight up
    const sx = cx + side * shW * 0.85;
    const sy = shY + 1.5 * u;
    const len = (tall ? 17 : 15) * u;
    const ang = Math.PI / 2 - up * Math.PI * 0.95; // from pointing down to pointing up
    const ex = sx + side * Math.cos(ang) * len * 0.35;
    const ey = sy + Math.sin(ang) * len;
    g.lineWidth = 3.4 * u;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(sx, sy);
    if (tall) {
      // the elbow bends outwards
      g.lineJoin = 'round';
      g.lineTo((sx + ex) / 2 + side * (2 + 3 * Math.sin(Math.PI * Math.min(1, up))) * u, (sy + ey) / 2 + 1.5 * u);
    }
    g.lineTo(ex, ey);
    g.stroke();
    return [ex, ey] as const;
  };
  const POSE: Record<Kind, Array<[number, number]>> = {
    cheer: [[0.15, 0.15], [0.7, 0.2], [1, 1], [0.2, 0.75]],
    wave: [[0.1, 0.8], [0.1, 0.95], [0.1, 0.75], [0.1, 0.95]],
    flag: [[0.1, 0.9], [0.1, 1], [0.1, 0.9], [0.1, 1]],
    phone: [[0.1, 0.72], [0.1, 0.74], [0.1, 0.72], [0.1, 0.74]],
    watch: [[0, 0], [0, 0], [0.05, 0], [0, 0.05]],
  };
  const [l, r] = POSE[pr.kind][step];
  arm(-1, l);
  const [hx, hy] = arm(1, r);
  if (pr.kind === 'flag') {
    // a small Nepal flag (two stacked pennants) on a stick, waving
    const sway = (step % 2 ? 1 : -1) * 1.5 * u;
    g.lineWidth = 1.2 * u;
    g.beginPath();
    g.moveTo(hx, hy);
    g.lineTo(hx + sway * 0.3, hy - 14 * u);
    g.stroke();
    g.beginPath();
    g.moveTo(hx + sway * 0.3, hy - 14 * u);
    g.lineTo(hx + 9 * u + sway, hy - 9 * u);
    g.lineTo(hx + 3 * u, hy - 8 * u);
    g.lineTo(hx + 8 * u + sway, hy - 3 * u);
    g.lineTo(hx, hy - 3 * u);
    g.closePath();
    g.fill();
  } else if (pr.kind === 'phone') {
    lights.push([hx, hy - 2 * u]);
  }
}

/** the row's people in all their poses: CROWD_FRAMES strips of CROWD_STRIP_W px, one below the other */
export function bakeRow(row: RowSpec): HTMLCanvasElement {
  const r = rng(row.seed);
  const H = Math.ceil(row.person * 1.55); // room for raised arms and flags
  const c = document.createElement('canvas');
  c.width = STRIP_W;
  c.height = H * FRAMES;
  const g = c.getContext('2d');
  if (!g) return c;
  // two staggered ranks per row so it reads as a packed crowd, people every ~0.45 of a body width
  const people: Person[] = [];
  for (let rank = 0; rank < 2; rank++) {
    let x = -10 + r() * 8;
    while (x < STRIP_W - row.person * 0.3) {
      const kid = r() < 0.12;
      const h = row.person * (kid ? 0.72 : 0.9 + r() * 0.18) * (rank ? 0.97 : 1);
      const k = r();
      const kind: Kind = k < 0.4 ? 'cheer' : k < 0.6 ? 'wave' : k < 0.7 ? 'flag' : k < 0.78 ? 'phone' : 'watch';
      people.push({ x, h, kind, phase: Math.floor(r() * FRAMES), topi: !kid && r() < 0.22, bun: r() < 0.25, lean: (r() - 0.5) * 3 });
      x += row.person * (0.34 + r() * 0.2);
    }
  }
  for (let f = 0; f < FRAMES; f++) {
    const ground = H * (f + 1) - 1;
    g.save();
    g.beginPath();
    g.rect(0, H * f, STRIP_W, H);
    g.clip();
    const lights: Array<[number, number]> = [];
    // pass 1: the warm rim (each silhouette nudged up), pass 2: the bodies over it -> only the top edges glow
    for (const pass of [0, 1]) {
      for (let i = 0; i < people.length; i++) {
        const pr = people[i];
        const back = i < people.length / 2; // the first rank stands behind
        g.save();
        if (pass === 0) {
          g.translate(0, -1.4);
          g.fillStyle = g.strokeStyle = row.rim;
        } else {
          g.fillStyle = g.strokeStyle = row.body;
          if (back) g.globalAlpha = 0.92;
        }
        // near either end the person is drawn wrapped round as well, so the strip tiles without a seam
        const reach = row.person;
        for (const ox of pr.x < reach ? [0, STRIP_W] : pr.x > STRIP_W - reach ? [0, -STRIP_W] : [0]) {
          drawPerson(g, { ...pr, x: pr.x + ox }, ground - (back ? row.person * 0.08 : 0), f, pass && ox === 0 ? lights : [], row.tall);
        }
        g.restore();
      }
    }
    // the odd phone screen glowing in the dusk
    g.fillStyle = 'rgba(190, 225, 255, 0.9)';
    for (const [lx, ly] of lights) g.fillRect(lx - 1.5, ly - 2.5, 3, 4);
    g.restore();
  }
  return c;
}

const strips: Array<HTMLCanvasElement | null> = ROWS.map(() => null);
const dayStrips: Array<HTMLCanvasElement | null> = DAY_ROWS.map(() => null);
onCanvasCacheReset(() => {
  strips.fill(null);
  dayStrips.fill(null);
});

/** the crowd's left end, for a crowd that starts somewhere along the street (it goes on past the right of the screen) */
export interface CrowdStart {
  /** screen x where the nearest row reaches full strength; the rows further back begin a little before it */
  x: number;
}
/** how far (px) each row fades in, and how far before the front row the rows behind it begin */
const FADE = 170;
const STAGGER = [150, 80, 0];

/** The three crowd rows, back to front, for a camera at `cameraX` (Chitwan: the daylight rows from `start` on). */
export function drawKtmCrowd(
  ctx: CanvasRenderingContext2D,
  cameraX: number,
  viewW: number,
  laneTop: number,
  time: number,
  opts?: { day?: boolean; start?: CrowdStart }
): void {
  const rows = opts?.day ? DAY_ROWS : ROWS;
  const cache = opts?.day ? dayStrips : strips;
  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri];
    let s = cache[ri];
    if (!s) {
      s = bakeRow(row);
      cache[ri] = s;
    }
    // a crowd that starts along the street: nothing left of the row's start, then it fades in, a person-width at a time
    const begin = opts?.start ? opts.start.x - STAGGER[ri] - FADE : -Infinity;
    if (begin >= viewW) continue;
    const H = s.height / FRAMES;
    const sway = Math.sin(time * 0.7 + ri * 2.1) * 2.5;
    const scroll = cameraX * row.rate - sway;
    const top = Math.round(laneTop + row.ground - H + 1);
    // cut the screen into cards; each card shows its slice of the strip at its own frame
    const first = Math.floor(scroll / CARD_W);
    for (let card = first; card * CARD_W - scroll < viewW; card++) {
      const sx = card * CARD_W - scroll;
      const srcX = (((card * CARD_W) % STRIP_W) + STRIP_W) % STRIP_W;
      const w = Math.min(CARD_W, STRIP_W - srcX);
      const clock = time * FPS * (0.85 + ((card * 37 + ri * 11) % 7) * 0.05) + card * 1.7 + ri;
      const f = ((Math.floor(clock) % FRAMES) + FRAMES) % FRAMES;
      const dx = Math.round(sx);
      if (dx + w <= begin) continue;
      if (dx >= begin + FADE) {
        ctx.drawImage(s, srcX, f * H, w, H, dx, top, w, H);
        continue;
      }
      // the fade-in: slices that grow more solid towards the right
      const SL = 10;
      for (let x = Math.max(dx, Math.floor(begin)); x < dx + w; x += SL) {
        const a = Math.min(1, (x + SL / 2 - begin) / FADE);
        if (a <= 0) continue;
        const ww = Math.min(SL, dx + w - x);
        ctx.globalAlpha = a * a;
        ctx.drawImage(s, srcX + (x - dx), f * H, ww, H, x, top, ww, H);
      }
      ctx.globalAlpha = 1;
    }
  }
}
