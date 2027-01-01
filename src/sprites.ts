import { onCanvasCacheReset } from './canvasReset';
import { EnemyState, EnemyType, FighterId, PlayerState } from './types';
import { getGraphicsSettings, isIPhone, isMaxFeatureOn, isTouchDevice } from './graphicsSettings';
import { SKY_SPRITE_FILES } from './skyTraffic';
import { LEAN_PICTURES, PicturePool, pictureGroup } from './picturePool';

export const STANDARD_HUMAN_HEIGHT = 184;

/** HD goon sheets (2048 px, 12 poses each, hip-anchored webp): 1 guard, 2-4 guard walk, 5 wind-up, 6 punch, 7 kick,
 * 8 hit, 9 knocked into the air, 10 lying flat, 11 rising on an elbow, 12 kneeling about to stand */
export const HD_GOON: Partial<Record<EnemyType, string>> = {
  thug1: 'olive',
  thug2: 'hoodie',
  thug3: 'leather',
  punk: 'punk',
  kala: 'kala',
  rekha: 'rekha',
  kalyani: 'kalyani',
};
/** seconds at the end of a live knockdown spent getting up (matches the engine's GETUP_TIME) */
const HD_GETUP = 0.42;
/** what the HD hero sheets need beyond state + animTime (kept on the Player by the engine) */
export interface HeroAnimCtx {
  idleFor: number;
  landT: number;
  blockHitT: number;
  blockOutT: number;
  hurtVar: 0 | 1 | 2;
  whirl: boolean;
  dead: boolean;
  /** Kiran's taunt clock (seconds left), 0 = none */
  tauntT?: number;
}

/** Saroj HD sheets (public/sprites/saroj_hd): sNN_FF = sheet NN frame FF, mNN = master turnaround views */
const sj = (sheet: number, f: number) => `saroj_hd/s${String(sheet).padStart(2, '0')}_${String(f).padStart(2, '0')}.webp`;
/** frame `first + i` of a sheet, i stepping through `count` frames evenly over `dur` seconds (holds the last) */
const sjRun = (sheet: number, first: number, count: number, t: number, dur: number) =>
  sj(sheet, first + Math.min(count - 1, Math.floor((Math.max(0, t) / dur) * count)));
/** seconds each Saroj attack lasts (the engine's state timers): the frame sequences are timed to these */
/** landing squash length (impact, deep crouch, rising, settling into the guard) */
export const SAROJ_LAND_T = 0.22;
export const SAROJ_ATTACK_DUR = { punch1: 0.24, punch2: 0.24, punch3: 0.36, kick: 0.34, whirl: 0.5, airAttack: 0.36, airPunch: 0.36 };
/**
 * Saroj's attacks with per-frame timing: quick wind-up, the strike frame(s) held longest, quick recovery, so the frame
 * before contact reads (no flicker) and the knockdown freeze lands on the full strike. `w` = relative frame lengths,
 * `impact` = strike frames (1-based); the whole move still lasts `dur` (the engine's state timer).
 */
export interface SarojMove { sheet: number; first: number; dur: number; w: number[]; impact: number[] }
export const SAROJ_MOVES: Record<'punch1' | 'punch2' | 'punch3' | 'kick' | 'whirl' | 'airAttack' | 'airPunch', SarojMove> = {
  punch1: { sheet: 3, first: 1, dur: 0.24, w: [0, 0.05, 0.05, 0.075, 0.045, 0.02], impact: [4] },
  punch2: { sheet: 3, first: 7, dur: 0.24, w: [0, 0.05, 0.05, 0.075, 0.045, 0.02], impact: [4] },
  punch3: { sheet: 4, first: 1, dur: 0.36, w: [0, 0.05, 0, 0.045, 0.045, 0.085, 0.045, 0.05, 0.04, 0, 0, 0], impact: [6] },
  kick: { sheet: 5, first: 1, dur: 0.34, w: [0, 0.045, 0.05, 0, 0.05, 0.06, 0.045, 0.045, 0, 0.045, 0, 0], impact: [6] },
  whirl: { sheet: 8, first: 1, dur: 0.5, w: [0, 0.05, 0.05, 0, 0.06, 0.07, 0.045, 0.065, 0.045, 0.065, 0.05, 0], impact: [6, 8, 10] },
  airAttack: { sheet: 7, first: 1, dur: 0.36, w: [0, 0.055, 0.075, 0.12, 0.07, 0.04], impact: [4] },
  airPunch: { sheet: 7, first: 7, dur: 0.36, w: [0, 0.055, 0.075, 0.12, 0.07, 0.04], impact: [4] },
};
/**
 * No shown frame lasts under ~0.04 s of game time (about two screen refreshes): a 0 weight skips a frame that would
 * only flash by (a duplicate guard pose or an in-between), since 12 frames in a 0.24-0.36 s move read as flicker.
 */
/** frames of a sheet played evenly over `dur` seconds (holds the last) */
const seqRun = (img: (s: number, f: number) => string, sheet: number, frames: number[], t: number, dur: number) =>
  img(sheet, frames[Math.min(frames.length - 1, Math.floor((Math.max(0, t) / dur) * frames.length))]);
/** knockdown: hit, launched, airborne, slam, bounce, slide (in-betweens dropped so each pose holds ~0.054 s) */
const FALL_SEQ = [1, 2, 3, 5, 6, 8, 9];
/** seconds into the move at which frame `f` (1-based) starts */
export function sarojFrameStart(m: SarojMove, f: number): number {
  const tot = m.w.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < f - 1; i++) acc += m.w[i];
  return (acc / tot) * m.dur;
}
/** the frame (1-based) showing `t` seconds into the move (holds the last) */
export function sarojFrameAt(m: SarojMove, t: number): number {
  const tot = m.w.reduce((a, b) => a + b, 0);
  let acc = 0;
  const k = (Math.max(0, t) / m.dur) * tot;
  for (let i = 0; i < m.w.length; i++) {
    acc += m.w[i];
    if (k < acc) return i + 1;
  }
  return m.w.length;
}
const sjMove = (m: SarojMove, t: number) => sj(m.sheet, m.first + sarojFrameAt(m, t) - 1);

/** seconds standing still before a hero's idle extra (look-around / juggle / taunt) starts; it repeats every 10 s
 *  (Kiran: every 8 s). Abhas gets the same once his HD sprites are in. */
export const IDLE_EXTRA_START = 2;
/** guard -> relaxed -> looks at you -> scans the street -> turns away -> back into the guard (after 6 s idle, every 10 s) */
const SAROJ_LOOK = ['m06', 'm05', 'm02', 'm01', 'm01', 'm02', 'm03', 'm04', 'm04', 'm03', 'm02', 'm05'];

export const SAROJ_HD_FILES: string[] = [
  ...Array.from({ length: 12 * 12 }, (_, i) => sj(Math.floor(i / 12) + 1, (i % 12) + 1)),
  ...[1, 2, 3, 4, 5, 6].map((n) => `saroj_hd/m0${n}.webp`),
];

function sarojHdFrame(state: PlayerState, t: number, air: boolean, vy: number, c: HeroAnimCtx): string {
  const M = SAROJ_MOVES;
  if (state === 'airAttack') return sjMove(M.airAttack, t); // flying side kick
  if (state === 'airPunch') return sjMove(M.airPunch, t); // diving air punch
  if (air && state !== 'falling' && state !== 'hurt' && state !== 'down') {
    // the jump arc by vertical speed: burst off the ground, tuck to the apex, legs reaching for the landing
    if (vy < -570) return sj(6, 2);
    if (vy < -480) return sj(6, 3);
    if (vy < -340) return sj(6, 4);
    if (vy < -220) return sj(6, 5);
    if (vy < 120) return sj(6, 6);
    if (vy < 300) return sj(6, 7);
    if (vy < 460) return sj(6, 8);
    return sj(6, 9);
  }
  switch (state) {
    case 'idle': {
      if (c.blockOutT > 0) return sj(1, 12); // arms coming down out of the block
      if (c.landT > 0) return sj(6, [10, 11, 12, 1][Math.min(3, Math.floor((SAROJ_LAND_T - c.landT) / 0.055))]); // landing squash
      const cyc = (c.idleFor - IDLE_EXTRA_START) % 10;
      if (c.idleFor > IDLE_EXTRA_START && cyc < 4) return `saroj_hd/${SAROJ_LOOK[Math.min(11, Math.floor((cyc / 4) * 12))]}.webp`;
      return sj(1, (Math.floor(t * 8) % 8) + 1); // breathing / bouncing guard
    }
    case 'walk':
      if (c.landT > 0) return sj(6, 12);
      return sj(2, (Math.floor(t * 16) % 12) + 1);
    case 'block':
      if (c.blockHitT > 0) return sj(1, 11);
      return t < 0.06 ? sj(1, 9) : sj(1, 10);
    case 'punch1':
      return sjMove(M.punch1, t); // jab
    case 'punch2':
      return sjMove(M.punch2, t); // cross
    case 'punch3':
      return sjMove(M.punch3, t); // rising uppercut
    case 'kick':
      return sjMove(c.whirl ? M.whirl : M.kick, t);
    case 'special':
      return sjMove(M.whirl, t);
    case 'hurt':
      return c.hurtVar === 2 ? sjRun(9, 7, 6, t, 0.26) : c.hurtVar === 1 ? sjRun(9, 4, 3, t, 0.26) : sjRun(9, 1, 3, t, 0.26);
    case 'falling':
      return seqRun(sj, 10, FALL_SEQ, t, 0.38); // launched, airborne, slams down, bounces, slides
    case 'down':
      return c.dead ? sj(10, 12) : sj(10, 10 + (Math.floor(t * 2.5) % 2)); // groaning on his back / knocked out
    case 'recovery':
      return seqRun(sj, 11, [1, 2, 3, 5, 7, 8, 9, 10], t, 0.5); // sits up, kneels, stands
    case 'victory': {
      // fist pump, a smile, dusts the jacket, straightens the collar, then arms crossed
      const seq = [0.14, 0.3, 0.46, 0.6, 0.8, 1.15, 1.5, 1.7, 2.0, 2.35, 2.7];
      const i = seq.findIndex((s) => t < s);
      return i >= 0 ? sj(12, i + 1) : sj(12, 11 + (Math.floor((t - 2.7) / 0.7) % 2));
    }
  }
  return sj(1, 1);
}

/** Manoj HD sheets (public/sprites/manoj_hd): sNN_FF = sheet NN frame FF, mNN = master turnaround views */
const mj = (sheet: number, f: number) => `manoj_hd/s${String(sheet).padStart(2, '0')}_${String(f).padStart(2, '0')}.webp`;
const mjRun = (sheet: number, first: number, count: number, t: number, dur: number) =>
  mj(sheet, first + Math.min(count - 1, Math.floor((Math.max(0, t) / dur) * count)));
/** the bicycle kick: airborne scissor (frames 1-8, ~0.5 s of jump), landing roll and back up into the guard */
export const MANOJ_BICYCLE_DUR = 0.72;
/**
 * Manoj's timed moves (same shape as Saroj's): `impact` = the fist / shoulder contact frames, or the frame the boot /
 * head meets the ball (the ball is launched then, not on the button press).
 */
/** Manoj's ground shots: wind-up, the boot on the ball at 0.095 s, follow-through, step back to the guard */
const KICK_W = [0, 0.045, 0, 0.05, 0.075, 0, 0.06, 0, 0.055, 0.055, 0, 0];
export const MANOJ_MOVES: Record<'punch1' | 'punch2' | 'punch3' | 'kick0' | 'kick1' | 'kick2' | 'bicycle' | 'airAttack' | 'airPunch', SarojMove> = {
  punch1: { sheet: 3, first: 1, dur: 0.24, w: [0, 0.05, 0.05, 0.075, 0.045, 0.02], impact: [4] }, // jab
  punch2: { sheet: 3, first: 7, dur: 0.24, w: [0, 0.05, 0.05, 0.075, 0.045, 0.02], impact: [4] }, // hook
  punch3: { sheet: 4, first: 1, dur: 0.36, w: [0, 0, 0.07, 0.055, 0.09, 0.055, 0, 0.05, 0.04, 0, 0, 0], impact: [4, 5, 6] }, // shoulder charge
  kick0: { sheet: 5, first: 1, dur: 0.34, w: KICK_W, impact: [5] }, // instep shot
  kick1: { sheet: 6, first: 1, dur: 0.34, w: KICK_W, impact: [5] }, // side-foot drive
  kick2: { sheet: 7, first: 1, dur: 0.34, w: KICK_W, impact: [5] }, // volley
  // takeoff, scissor, the ball at frame 6 (same 0.235 s as before), falling back, then the landing on his back, the
  // crouch and the guard each held long enough to read (they used to flash by in 0.2 s)
  bicycle: { sheet: 8, first: 1, dur: MANOJ_BICYCLE_DUR, w: [0.05, 0.06, 0, 0.06, 0.065, 0.1, 0, 0.125, 0.085, 0.07, 0.065, 0.04], impact: [6] },
  airAttack: { sheet: 10, first: 1, dur: 0.36, w: [0, 0.05, 0.06, 0.12, 0.08, 0.05], impact: [4] }, // air volley smash
  airPunch: { sheet: 10, first: 7, dur: 0.36, w: [0, 0.05, 0.06, 0.12, 0.08, 0.05], impact: [4] }, // flying header
};
/** Manoj's move for an attack state (the kick state is one of three shots, or the bicycle kick on step 3) */
export function manojMoveFor(state: PlayerState, kickStep: number): SarojMove | null {
  const M = MANOJ_MOVES;
  switch (state) {
    case 'punch1':
    case 'punch2':
    case 'punch3':
    case 'airAttack':
    case 'airPunch':
      return M[state];
    case 'kick':
      return kickStep >= 3 ? M.bicycle : kickStep === 2 ? M.kick2 : kickStep === 1 ? M.kick1 : M.kick0;
    case 'special':
      return M.bicycle;
    default:
      return null;
  }
}
const mjMove = (m: SarojMove, t: number) => mj(m.sheet, m.first + sarojFrameAt(m, t) - 1);
const MANOJ_LOOK = SAROJ_LOOK.map((v) => v);

/**
 * Standing idle long enough (2 s, then every 10 s): even cycles are the keepy-uppy juggle, odd ones the look-around.
 * Returns the juggle clock (0..4 s) while juggling.
 */
function manojJuggleT(idleFor: number): number | null {
  if (idleFor <= IDLE_EXTRA_START) return null;
  const k = idleFor - IDLE_EXTRA_START;
  const cyc = k % 10;
  if (cyc >= 4 || Math.floor(k / 10) % 2 !== 0) return null;
  return cyc;
}
/** juggle clip over 4 s: two runs of touches 1-10 (0.14 s each), the neck catch (11, 12 held), then the drop to the feet */
function manojJuggleFrame(jt: number): number {
  if (jt < 2.8) return (Math.floor(jt / 0.14) % 10) + 1;
  if (jt < 3.0) return 11;
  if (jt < 3.5) return 12;
  return 1;
}
/** where the ball sits on each juggle frame (game px in front of the body centre, height above the feet) */
const JUGGLE_BALL: Array<[number, number]> = [
  [30, 24], [66, 36], [44, 92], [46, 98], [34, 128], [52, 96], [10, 214], [24, 186], [40, 118], [78, 42], [14, 162], [12, 150],
];
/** the possessed ball during the keepy-uppy idle ({dx, h}), interpolated between touches; null when not juggling */
export function manojJuggleBall(idleFor: number): { dx: number; h: number } | null {
  const jt = manojJuggleT(idleFor);
  if (jt === null) return null;
  if (jt >= 3.5) {
    // rolls off the neck and drops back to the feet
    const k = Math.min(1, (jt - 3.5) / 0.4);
    return { dx: 12 + (26 - 12) * k, h: 150 * (1 - k * k) };
  }
  if (jt >= 2.8) return { dx: jt < 3.0 ? 14 + (12 - 14) * ((jt - 2.8) / 0.2) : 12, h: jt < 3.0 ? 118 + (150 - 118) * ((jt - 2.8) / 0.2) : 150 };
  const u = jt / 0.14;
  const i = Math.floor(u) % 10;
  const k = u - Math.floor(u);
  const a = JUGGLE_BALL[i];
  const b = JUGGLE_BALL[(i + 1) % 10 === 0 && jt + 0.14 >= 2.8 ? 10 : (i + 1) % 10];
  // a little loft between touches
  return { dx: a[0] + (b[0] - a[0]) * k, h: a[1] + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * 18 };
}

export const MANOJ_HD_FILES: string[] = [
  ...Array.from({ length: 15 * 12 }, (_, i) => mj(Math.floor(i / 12) + 1, (i % 12) + 1)),
  ...[1, 2, 3, 4, 5, 6].map((n) => `manoj_hd/m0${n}.webp`),
];

function manojHdFrame(state: PlayerState, t: number, air: boolean, vy: number, c: HeroAnimCtx, kickStep: number): string {
  const mv = manojMoveFor(state, kickStep);
  if (mv && (state === 'airAttack' || state === 'airPunch' || mv === MANOJ_MOVES.bicycle)) return mjMove(mv, t);
  if (air && state !== 'falling' && state !== 'hurt' && state !== 'down') {
    // jump arc by vertical speed: takeoff, rising tuck, apex, legs reaching for the ground
    if (vy < -570) return mj(9, 2);
    if (vy < -440) return mj(9, 3);
    if (vy < -300) return mj(9, 4);
    if (vy < -120) return mj(9, 5);
    if (vy < 120) return mj(9, 6);
    if (vy < 300) return mj(9, 7);
    if (vy < 460) return mj(9, 8);
    return mj(9, 9);
  }
  switch (state) {
    case 'idle': {
      if (c.blockOutT > 0) return mj(1, 12);
      if (c.landT > 0) return mj(9, [10, 11, 12, 1][Math.min(3, Math.floor((SAROJ_LAND_T - c.landT) / 0.055))]);
      const jt = manojJuggleT(c.idleFor);
      if (jt !== null) return mj(15, manojJuggleFrame(jt)); // keepy-uppy
      const cyc = (c.idleFor - IDLE_EXTRA_START) % 10;
      if (c.idleFor > IDLE_EXTRA_START && cyc < 4) return `manoj_hd/${MANOJ_LOOK[Math.min(11, Math.floor((cyc / 4) * 12))]}.webp`;
      return mj(1, (Math.floor(t * 8) % 8) + 1); // bouncing ready stance
    }
    case 'walk':
      if (c.landT > 0) return mj(9, 12);
      return mj(2, (Math.floor(t * 16) % 12) + 1); // dribbling jog (touches on 1 and 7)
    case 'block':
      if (c.blockHitT > 0) return mj(1, 11);
      return t < 0.06 ? mj(1, 9) : mj(1, 10);
    case 'punch1':
    case 'punch2':
    case 'punch3':
    case 'kick':
    case 'special':
      return mjMove(mv!, t);
    case 'hurt':
      return c.hurtVar === 2 ? mjRun(11, 7, 6, t, 0.26) : c.hurtVar === 1 ? mjRun(11, 4, 3, t, 0.26) : mjRun(11, 1, 3, t, 0.26);
    case 'falling':
      return seqRun(mj, 12, FALL_SEQ, t, 0.38);
    case 'down':
      return c.dead ? mj(12, 12) : mj(12, 10 + (Math.floor(t * 2.5) % 2));
    case 'recovery':
      return seqRun(mj, 13, [1, 2, 3, 4, 5, 6, 7, 8, 9], t, 0.5); // kip-up (the guard frames 10-12 dropped)
    case 'victory': {
      // goal celebration: the run, the knee slide, arms up, points to the sky, kisses the crest, then fists up
      const seq = [0.14, 0.3, 0.46, 0.66, 0.9, 1.2, 1.6, 1.85, 2.2, 2.55];
      const i = seq.findIndex((s) => t < s);
      return i >= 0 ? mj(14, i + 1) : mj(14, 11 + (Math.floor((t - 2.55) / 0.7) % 2));
    }
  }
  return mj(1, 1);
}

/**
 * Sprites replaced under the SAME file name: browsers (Chrome) keep the web copy of /sprites/* for a day and serve it
 * stale for up to a week, so a redrawn sheet would keep showing the old frames. Bump the number here whenever files
 * with these name prefixes are replaced; the new ?v= gives them a fresh URL.
 */
const SPRITE_REV: Array<[prefix: string, rev: number]> = [['kiran_hd/s02_', 4]];
export function spriteUrl(fname: string): string {
  const hit = SPRITE_REV.find(([prefix]) => fname.startsWith(prefix));
  return hit ? `/sprites/${fname}?v=${hit[1]}` : `/sprites/${fname}`;
}

/** Kiran HD sheets (public/sprites/kiran_hd): sNN_FF = sheet NN frame FF, mNN = master turnaround views */
const kj = (sheet: number, f: number) => `kiran_hd/s${String(sheet).padStart(2, '0')}_${String(f).padStart(2, '0')}.webp`;
/** Kiran's kick-button chain (teep -> roundhouse -> head kick on quick repeats) and his clinch-knee combo finisher */
export const KIRAN_KICK_DUR = [0.34, 0.34, 0.4, 0.5];
/**
 * Kiran's timed Muay Thai moves (w in seconds; 0 skips a frame that would only flash by). `impact` = the frames the
 * fist / elbow / shin / knee is on target. The kick state is one of four moves by `soccerKickStep`: 0 teep,
 * 1 roundhouse, 2 switch head kick, 3 clinch with two knees (the punch combo's finisher).
 */
export const KIRAN_MOVES: Record<'punch1' | 'punch2' | 'punch3' | 'teep' | 'round' | 'head' | 'knees' | 'airAttack' | 'airPunch', SarojMove> = {
  punch1: { sheet: 3, first: 1, dur: 0.24, w: [0, 0.05, 0.05, 0.075, 0.045, 0.02], impact: [4] }, // jab
  punch2: { sheet: 3, first: 7, dur: 0.24, w: [0, 0.05, 0.05, 0.075, 0.045, 0.02], impact: [4] }, // cross
  punch3: { sheet: 4, first: 1, dur: 0.36, w: [0, 0.05, 0.045, 0, 0.05, 0.08, 0.055, 0.045, 0.035, 0, 0, 0], impact: [6] }, // rising elbow
  teep: { sheet: 7, first: 1, dur: 0.34, w: [0, 0, 0.045, 0.05, 0.07, 0.05, 0.045, 0.04, 0.04, 0, 0, 0], impact: [5] },
  round: { sheet: 5, first: 1, dur: 0.34, w: [0, 0, 0.045, 0.045, 0.045, 0.06, 0.045, 0.05, 0.05, 0, 0, 0], impact: [6] },
  head: { sheet: 8, first: 1, dur: 0.4, w: [0, 0, 0.045, 0.05, 0.05, 0.07, 0.055, 0.05, 0.045, 0.035, 0, 0], impact: [6] },
  // grabs the neck, first knee (6), drops the foot, second knee (9), shoves away
  knees: { sheet: 6, first: 1, dur: 0.5, w: [0, 0.06, 0.045, 0.05, 0.05, 0.07, 0.045, 0.05, 0.065, 0.065, 0, 0], impact: [6, 9] },
  // flying knee: the knee stays up after contact until he lands (the last frame holds)
  airAttack: { sheet: 10, first: 1, dur: 0.36, w: [0.04, 0.045, 0.045, 0.14, 0.09], impact: [4] },
  // superman punch: leap, cocking, the full punch held to the landing (landing frames 11-12 are left to the jump)
  airPunch: { sheet: 10, first: 7, dur: 0.36, w: [0.06, 0.07, 0, 0.23], impact: [4] },
};
export function kiranMoveFor(state: PlayerState, kickStep: number): SarojMove | null {
  const M = KIRAN_MOVES;
  switch (state) {
    case 'punch1':
    case 'punch2':
    case 'punch3':
    case 'airAttack':
    case 'airPunch':
      return M[state];
    case 'kick':
      return kickStep >= 3 ? M.knees : kickStep === 2 ? M.head : kickStep === 1 ? M.round : M.teep;
    case 'special':
      return M.head;
    default:
      return null;
  }
}
const kjMove = (m: SarojMove, t: number) => kj(m.sheet, m.first + sarojFrameAt(m, t) - 1);
/** the taunt (sheet 15): neck roll, shoulders, thumb across the nose, a bounce, knee check, palm up, "come on", guard */
const KIRAN_TAUNT_END = [0.2, 0.45, 0.7, 0.95, 1.3, 1.5, 1.75, 1.9, 2.1, 2.45, 2.85, 3.0];
/** the short stage-start / pre-boss version: thumb across the nose, palm up, beckon, beckon, guard */
export const KIRAN_TAUNT_SHORT = 1.3;
const KIRAN_TAUNT_SHORT_SEQ: Array<[number, number]> = [[0.3, 5], [0.55, 9], [0.85, 10], [1.15, 11], [1.3, 12]];
/** Kiran taunts after 2 s of standing still, then every 8 s (every other time he looks around instead) */
function kiranIdleExtra(idleFor: number): string | null {
  if (idleFor <= IDLE_EXTRA_START) return null;
  const k = idleFor - IDLE_EXTRA_START;
  const cyc = k % 8;
  if (cyc >= 3) return null;
  if (Math.floor(k / 8) % 2 === 0) {
    const i = KIRAN_TAUNT_END.findIndex((e) => cyc < e);
    return kj(15, i < 0 ? 12 : i + 1);
  }
  return `kiran_hd/${SAROJ_LOOK[Math.min(11, Math.floor((cyc / 3) * 12))]}.webp`;
}

export const KIRAN_HD_FILES: string[] = [
  ...Array.from({ length: 15 * 12 }, (_, i) => kj(Math.floor(i / 12) + 1, (i % 12) + 1)),
  ...[1, 2, 3, 4, 5, 6].map((n) => `kiran_hd/m0${n}.webp`),
];

function kiranHdFrame(state: PlayerState, t: number, air: boolean, vy: number, c: HeroAnimCtx, kickStep: number): string {
  const mv = kiranMoveFor(state, kickStep);
  if (mv && (state === 'airAttack' || state === 'airPunch')) return kjMove(mv, t);
  if (air && state !== 'falling' && state !== 'hurt' && state !== 'down') {
    // jump arc by vertical speed: takeoff, tuck, apex, legs reaching for the ground
    if (vy < -570) return kj(9, 2);
    if (vy < -440) return kj(9, 3);
    if (vy < -300) return kj(9, 4);
    if (vy < -120) return kj(9, 5);
    if (vy < 120) return kj(9, 6);
    if (vy < 300) return kj(9, 7);
    return kj(9, 8);
  }
  switch (state) {
    case 'idle': {
      if ((c.tauntT ?? 0) > 0) {
        const tt = KIRAN_TAUNT_SHORT - (c.tauntT ?? 0);
        return kj(15, (KIRAN_TAUNT_SHORT_SEQ.find(([e]) => tt < e) ?? [0, 12])[1]);
      }
      if (c.blockOutT > 0) return kj(1, 12);
      if (c.landT > 0) return kj(9, [10, 11, 12, 1][Math.min(3, Math.floor((SAROJ_LAND_T - c.landT) / 0.055))]);
      const extra = kiranIdleExtra(c.idleFor);
      if (extra) return extra;
      return kj(1, (Math.floor(t * 8) % 8) + 1); // Muay Thai guard, bouncing on the balls of his feet
    }
    case 'walk':
      if (c.landT > 0) return kj(9, 12);
      return kj(2, (Math.floor(t * 22) % 12) + 1); // long-stride walk: 6 frames a step, ~80 px a step -> 22 fps keeps the feet planted at walk speed
    case 'block':
      if (c.blockHitT > 0) return kj(1, 11);
      return t < 0.06 ? kj(1, 9) : kj(1, 10); // shin check
    case 'punch1':
    case 'punch2':
    case 'punch3':
    case 'kick':
    case 'special':
      return kjMove(mv!, t);
    case 'hurt':
      return c.hurtVar === 2 ? seqRun(kj, 11, [7, 8, 9, 10, 12], t, 0.26) : c.hurtVar === 1 ? seqRun(kj, 11, [4, 5, 6], t, 0.26) : seqRun(kj, 11, [1, 2, 3], t, 0.26);
    case 'falling':
      return seqRun(kj, 12, FALL_SEQ, t, 0.38);
    case 'down':
      return c.dead ? kj(12, 12) : kj(12, 10 + (Math.floor(t * 2.5) % 2));
    case 'recovery':
      return seqRun(kj, 13, [1, 2, 3, 4, 5, 6, 7, 8, 11], t, 0.5); // rolls up, sits, kneels, rises straight into the guard (9-10 face the camera: read as a freeze)
    case 'victory': {
      // fist raised, both fists up, the wai bow, the Ram Muay pose, then a raised fist held
      const seq = [0.14, 0.3, 0.5, 0.75, 0.95, 1.3, 1.6, 1.9, 2.25, 2.5];
      const i = seq.findIndex((s) => t < s);
      return i >= 0 ? kj(14, i + 1) : kj(14, 11 + (Math.floor((t - 2.5) / 0.7) % 2));
    }
  }
  return kj(1, 1);
}

/** Boss Vickey HD sheets (public/sprites/vickey_hd, cut by scratch/make_vickey_hd.py): sNN_FF = sheet NN frame FF */
const vk = (sheet: number, f: number) => `vickey_hd/s${String(sheet).padStart(2, '0')}_${String(f).padStart(2, '0')}.webp`;
export const VICKEY_HD_FILES: string[] = Array.from({ length: 12 * 12 }, (_, i) => vk(Math.floor(i / 12) + 1, (i % 12) + 1));
/** drawn scale of the HD frames at depth 1: standing upright he is ~245 px, as tall as the old boss sprite */
export const VICKEY_HD_SCALE = 0.6;
/** seconds of his special moves (the engine times the states with these) */
export const VICKEY_WHISTLE_DUR = 1.3;
export const VICKEY_TAUNT_DUR = 1.6;
export const VICKEY_LAUGH_DUR = 3.0;

/**
 * Boss Vickey's HD frame for a state (Stage 1-1 / 2-1 / the Stage 3-2 elevator; the rooftop tuxedo Vickey has his own
 * sheets). `alt` picks the second variant (cross instead of jab, body hit instead of face hit); `getUpK` 0..1 = how far
 * through getting up from a knockdown.
 */
export function vickeyHdFrame(state: EnemyState, animTime: number, dead: boolean, alt = false, getUpK = 0): string {
  const step = (dur: number, n: number) => Math.min(n - 1, Math.floor((Math.max(0, animTime) / dur) * n));
  switch (state) {
    case 'walk':
      return vk(2, 1 + (Math.floor(animTime * 15) % 12));
    case 'windup':
      return vk(1, 7);
    case 'punch':
      return vk(3, (alt ? 7 : 1) + step(0.34, 6));
    case 'kick':
      return vk(6, 1 + step(0.48, 12));
    case 'slam': {
      // fists up (1-6) until the slam lands at 0.25 s, the impact (7-8), then back up (9-12)
      if (animTime < 0.25) return vk(4, 1 + Math.min(5, Math.floor((animTime / 0.25) * 6)));
      if (animTime < 0.37) return vk(4, animTime < 0.31 ? 7 : 8);
      return vk(4, 9 + Math.min(3, Math.floor((animTime - 0.37) / 0.035)));
    }
    case 'charge':
      return animTime < 0.12 ? vk(5, animTime < 0.06 ? 3 : 4) : vk(5, 5 + (Math.floor(animTime * 14) % 6));
    case 'hurt':
      return vk(8, (alt ? 4 : 1) + step(0.28, 3));
    case 'falling':
      return vk(9, 1 + Math.min(6, Math.floor(animTime * 16)));
    case 'down':
      if (dead) return vk(9, 12);
      if (getUpK > 0) return vk(10, 1 + Math.min(11, Math.floor(getUpK * 12)));
      if (animTime < 0.15) return vk(9, 8);
      if (animTime < 0.3) return vk(9, 9);
      return vk(9, 10 + (Math.floor(animTime * 2) % 2));
    case 'whistle':
      return vk(7, 1 + step(VICKEY_WHISTLE_DUR, 12));
    case 'taunt':
      return vk(11, 1 + step(VICKEY_TAUNT_DUR, 12));
    case 'laugh':
      return animTime < 2 ? vk(12, 1 + step(2, 10)) : vk(12, 11 + (Math.floor(animTime * 3) % 2));
    default:
      return vk(1, 1 + (Math.floor(animTime * 9) % 8));
  }
}

/** Abhas HD sheets (public/sprites/abhas_hd): sNN_FF = sheet NN frame FF, mNN = master turnaround views */
const aj = (sheet: number, f: number) => `abhas_hd/s${String(sheet).padStart(2, '0')}_${String(f).padStart(2, '0')}.webp`;
/** Abhas's kick-button chain: front kick -> side kick -> roundhouse (the knockdown) */
export const ABHAS_KICK_DUR = [0.34, 0.34, 0.42];
/** the great arc swing: the punch combo's 4th hit (and his special), knocks down */
export const ABHAS_ARC_DUR = 0.5;
/**
 * Abhas's timed khukuri moves (w in seconds, normalised to dur; 0 skips a frame). `impact` = the frames the blade /
 * boot is on target. The kick state is one of four moves by `soccerKickStep`: 0 front kick, 1 side kick, 2 roundhouse,
 * 3 the great arc swing.
 */
export const ABHAS_MOVES: Record<'punch1' | 'punch2' | 'punch3' | 'front' | 'side' | 'round' | 'arc' | 'airAttack' | 'airPunch', SarojMove> = {
  punch1: { sheet: 3, first: 1, dur: 0.26, w: [0, 0.05, 0.05, 0.08, 0.05, 0.03], impact: [4] }, // forehand slash
  punch2: { sheet: 3, first: 7, dur: 0.26, w: [0.04, 0.05, 0.04, 0.08, 0.05, 0], impact: [4] }, // backhand slash
  punch3: { sheet: 4, first: 1, dur: 0.36, w: [0, 0.045, 0.045, 0.04, 0.04, 0.05, 0.06, 0.045, 0.035, 0, 0, 0], impact: [6, 7] }, // rising slash
  front: { sheet: 5, first: 1, dur: 0.34, w: [0, 0, 0.045, 0.045, 0.06, 0.05, 0.045, 0.05, 0.045, 0, 0, 0], impact: [5, 6] },
  side: { sheet: 7, first: 1, dur: 0.34, w: [0, 0, 0.045, 0.045, 0.06, 0.05, 0.045, 0.05, 0.045, 0, 0, 0], impact: [5, 6] },
  round: { sheet: 8, first: 1, dur: 0.42, w: [0, 0, 0.05, 0.05, 0.06, 0.06, 0.06, 0.05, 0.05, 0.04, 0, 0], impact: [5, 6, 7] },
  // winds the blade back, overhead, then one great sweep down to the road
  arc: { sheet: 6, first: 1, dur: ABHAS_ARC_DUR, w: [0, 0, 0.06, 0.06, 0.06, 0.05, 0.05, 0.05, 0.05, 0.07, 0.02, 0], impact: [6, 7, 8] },
  // flying side kick: the leg stays out until he lands (the last frame holds)
  airAttack: { sheet: 10, first: 1, dur: 0.36, w: [0.04, 0.05, 0.05, 0.22], impact: [3] },
  // aerial slash: blade up, the cut, the follow-through held to the landing
  airPunch: { sheet: 10, first: 7, dur: 0.36, w: [0.05, 0.06, 0.05, 0.08, 0.12], impact: [4] },
};
export function abhasMoveFor(state: PlayerState, kickStep: number): SarojMove | null {
  const M = ABHAS_MOVES;
  switch (state) {
    case 'punch1':
    case 'punch2':
    case 'punch3':
    case 'airAttack':
    case 'airPunch':
      return M[state];
    case 'kick':
      return kickStep >= 3 ? M.arc : kickStep === 2 ? M.round : kickStep === 1 ? M.side : M.front;
    case 'special':
      return M.arc;
    default:
      return null;
  }
}
const ajMove = (m: SarojMove, t: number) => aj(m.sheet, m.first + sarojFrameAt(m, t) - 1);
/** the taunt (sheet 15): relaxes, flips the khukuri and catches it, rests it on his shoulder, scratches his head,
 *  laughs, points the blade, palm up, "come on" twice, back to the guard */
const ABHAS_TAUNT_END = [0.25, 0.5, 0.75, 1.0, 1.3, 1.6, 1.9, 2.15, 2.4, 2.65, 2.85, 3.0];
/** Abhas taunts after 2 s of standing still, then every 8 s (every other time he looks around instead) */
function abhasIdleExtra(idleFor: number): string | null {
  if (idleFor <= IDLE_EXTRA_START) return null;
  const k = idleFor - IDLE_EXTRA_START;
  const cyc = k % 8;
  if (cyc >= 3) return null;
  if (Math.floor(k / 8) % 2 === 0) {
    const i = ABHAS_TAUNT_END.findIndex((e) => cyc < e);
    return aj(15, i < 0 ? 12 : i + 1);
  }
  return `abhas_hd/${SAROJ_LOOK[Math.min(11, Math.floor((cyc / 3) * 12))]}.webp`;
}

export const ABHAS_HD_FILES: string[] = [
  ...Array.from({ length: 15 * 12 }, (_, i) => aj(Math.floor(i / 12) + 1, (i % 12) + 1)),
  ...[1, 2, 3, 4, 5, 6].map((n) => `abhas_hd/m0${n}.webp`),
];

function abhasHdFrame(state: PlayerState, t: number, air: boolean, vy: number, c: HeroAnimCtx, kickStep: number): string {
  const mv = abhasMoveFor(state, kickStep);
  if (mv && (state === 'airAttack' || state === 'airPunch')) return ajMove(mv, t);
  if (air && state !== 'falling' && state !== 'hurt' && state !== 'down') {
    // jump arc by vertical speed: takeoff, tuck, apex, legs reaching for the ground
    if (vy < -570) return aj(9, 3);
    if (vy < -440) return aj(9, 4);
    if (vy < -300) return aj(9, 5);
    if (vy < -120) return aj(9, 6);
    if (vy < 120) return aj(9, 7);
    if (vy < 300) return aj(9, 8);
    return aj(9, 9);
  }
  switch (state) {
    case 'idle': {
      if (c.blockOutT > 0) return aj(1, 12);
      if (c.landT > 0) return aj(9, [10, 11, 12, 1][Math.min(3, Math.floor((SAROJ_LAND_T - c.landT) / 0.055))]);
      const extra = abhasIdleExtra(c.idleFor);
      if (extra) return extra;
      return aj(1, (Math.floor(t * 8) % 8) + 1); // khukuri guard, breathing
    }
    case 'walk':
      if (c.landT > 0) return aj(9, 12);
      return aj(2, (Math.floor(t * 24) % 12) + 1); // 6 frames a step, ~72 px a step -> 24 fps keeps the feet planted
    case 'block':
      if (c.blockHitT > 0) return aj(1, 11);
      return t < 0.06 ? aj(1, 9) : aj(1, 10); // blade raised across
    case 'punch1':
    case 'punch2':
    case 'punch3':
    case 'kick':
    case 'special':
      return ajMove(mv!, t);
    case 'hurt':
      return c.hurtVar === 2 ? seqRun(aj, 11, [7, 8, 9, 10, 12], t, 0.26) : c.hurtVar === 1 ? seqRun(aj, 11, [4, 5, 6], t, 0.26) : seqRun(aj, 11, [1, 2, 3], t, 0.26);
    case 'falling':
      return seqRun(aj, 12, FALL_SEQ, t, 0.38);
    case 'down':
      return c.dead ? aj(12, 12) : aj(12, 10 + (Math.floor(t * 2.5) % 2));
    case 'recovery':
      return seqRun(aj, 13, [1, 2, 3, 4, 5, 6, 7, 8, 9], t, 0.5); // rolls, sits, kneels, rises into the guard (10-12 repeat 9)
    case 'victory': {
      // relaxes, flips the khukuri, catches it, raises it high, lowers it, then a grin held
      const seq = [0.14, 0.3, 0.55, 0.8, 1.1, 1.4, 1.65, 1.9, 2.2, 2.5];
      const i = seq.findIndex((s) => t < s);
      return i >= 0 ? aj(14, i + 1) : aj(14, 11 + (Math.floor((t - 2.5) / 0.7) % 2));
    }
  }
  return aj(1, 1);
}

export function hdGoonFrame(id: string, n: number): string {
  return `goons/${id}/${id}_${String(n).padStart(2, '0')}.webp`;
}
/** lying-body length (px) of each sheet's frame 10, against a 361 px standing frame: the generator drew some bodies
 *  short, so a goon visibly shrank on hitting the road */
const HD_LIE_LEN: Record<string, number> = { olive: 253, hoodie: 296, leather: 286, punk: 309, kala: 293, rekha: 321, kalyani: 307 };
/** Extra draw scale for the airborne / lying / getting-up frames (9-12) so a body on the ground reads ~90% of its
 *  standing height; 1 for every other frame. */
export function hdGoonPoseScale(fname: string): number {
  const m = /^goons\/(\w+)\/\w+_(\d\d)\.webp$/.exec(fname);
  if (!m || Number(m[2]) < 9) return 1;
  const len = HD_LIE_LEN[m[1]];
  return len ? Math.min(1.3, Math.max(1, 325 / len)) : 1;
}

export type GlowColorKey = 'fire' | 'amber' | 'cyan' | 'magenta' | 'red' | 'green';

const silhouetteCache = new Map<string, Shade>();
const coloredGlowCache = new Map<GlowColorKey, HTMLCanvasElement>();

const GLOW_PALETTES: Record<GlowColorKey, { inner: string; mid: string; outer: string }> = {
  fire: { inner: '#FFF3B0', mid: '#FF7B00', outer: 'rgba(255, 80, 0, 0)' },
  amber: { inner: '#FEF08A', mid: '#F59E0B', outer: 'rgba(245, 158, 11, 0)' },
  cyan: { inner: '#E0F2FE', mid: '#38BDF8', outer: 'rgba(56, 189, 248, 0)' },
  magenta: { inner: '#FCE7F3', mid: '#EC4899', outer: 'rgba(236, 72, 153, 0)' },
  red: { inner: '#FEE2E2', mid: '#EF4444', outer: 'rgba(239, 68, 68, 0)' },
  green: { inner: '#DCFCE7', mid: '#22C55E', outer: 'rgba(34, 197, 94, 0)' },
};

/** Pre-render and cache a reusable 128x128 soft radial glow texture per color for zero-lag additive bloom. */
export function getColoredGlowTexture(key: GlowColorKey): HTMLCanvasElement | null {
  const existing = coloredGlowCache.get(key);
  if (existing) return existing;
  try {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const gctx = c.getContext('2d');
    if (!gctx) return null;
    const pal = GLOW_PALETTES[key];
    const grad = gctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, pal.inner);
    grad.addColorStop(0.38, pal.mid);
    grad.addColorStop(1, pal.outer);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 128, 128);
    coloredGlowCache.set(key, c);
    return c;
  } catch {
    return null;
  }
}

export function getFireGlowTexture(): HTMLCanvasElement | null {
  return getColoredGlowTexture('fire');
}

/** Stamp a pre-rendered radial glow texture with additive blending and immediately restore state. */
export function stampAdditiveGlow(
  ctx: CanvasRenderingContext2D,
  key: GlowColorKey,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha: number
): void {
  if (!getGraphicsSettings().bloomAndLighting) return;
  if (alpha <= 0.005) return;
  const glow = getColoredGlowTexture(key);
  if (!glow) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glow, cx - rx, cy - ry, rx * 2, ry * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** One picture's shadow: its black silhouette and, for soft shadows, a blurred copy. */
interface Shade {
  sil: HTMLCanvasElement | null;
  soft: HTMLCanvasElement | null;
  softR: number;
  bytes: number;
  used: number;
}
/** iPhones keep them at half size (a quarter of the memory; flattened and faint on the ground it does not show) */
const SHADE_SCALE = isIPhone() ? 0.5 : 1;
const SHADE_LIMIT = (isIPhone() ? 24 : isTouchDevice() ? 64 : 192) * 1048576;
/** least recently drawn first */
const shades = new Set<Shade>();
let shadeBytes = 0;
let canvasShades = new WeakMap<HTMLCanvasElement, Shade>();

export function silhouetteBytes(): number {
  return shadeBytes;
}

/** Let go of the shadows not drawn for the longest time until they fit `limit`; the ones on screen now stay. */
export function trimSilhouettes(limit: number): void {
  const now = performance.now();
  for (const s of shades) {
    if (shadeBytes <= limit || now - s.used < 2000) return;
    shades.delete(s);
    shadeBytes -= s.bytes;
    // (Safari holds on to a canvas's memory until its size is 0)
    for (const c of [s.sil, s.soft]) if (c) c.width = c.height = 0;
    s.sil = s.soft = null;
    s.bytes = 0;
  }
}

/** a sprite from a file (an <img>, or on iPhones a bitmap that answers like one), not a canvas the game painted */
export function isPicture(img: HTMLImageElement | HTMLCanvasElement): img is HTMLImageElement {
  return 'naturalWidth' in img;
}

/** The cached shadow of a sprite picture (made at its first use). */
export function getShade(img: HTMLImageElement | HTMLCanvasElement): Shade | null {
  const isImg = isPicture(img);
  const w = isImg ? img.naturalWidth : img.width;
  const h = isImg ? img.naturalHeight : img.height;
  if ((isImg && !img.complete) || w === 0 || h === 0) return null;
  let s = isImg ? silhouetteCache.get(img.src) : canvasShades.get(img);
  if (!s?.sil) {
    try {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * SHADE_SCALE));
      c.height = Math.max(1, Math.round(h * SHADE_SCALE));
      const sctx = c.getContext('2d');
      if (!sctx) return null;
      sctx.drawImage(img, 0, 0, c.width, c.height);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = '#000000';
      sctx.fillRect(0, 0, c.width, c.height);
      s = { sil: c, soft: null, softR: 0, bytes: c.width * c.height * 4, used: 0 };
    } catch {
      return null;
    }
    shadeBytes += s.bytes;
    if (isImg) silhouetteCache.set(img.src, s);
    else canvasShades.set(img, s);
    s.used = performance.now();
    shades.add(s);
    if (shadeBytes > SHADE_LIMIT) trimSilhouettes(SHADE_LIMIT);
    return s;
  }
  s.used = performance.now();
  shades.delete(s);
  shades.add(s);
  return s;
}

onCanvasCacheReset(() => {
  silhouetteCache.clear();
  coloredGlowCache.clear();
  shades.clear();
  shadeBytes = 0;
  canvasShades = new WeakMap();
});
/** Blurred copy of a silhouette in source pixels; radius bucketed so a sprite is blurred once, not every frame. */
function getSoftSilhouette(s: Shade, radiusSrcPx: number): HTMLCanvasElement {
  const sil = s.sil!;
  const r = Math.round(radiusSrcPx);
  if (s.soft && s.softR === r) return s.soft;
  const c = document.createElement('canvas');
  c.width = sil.width;
  c.height = sil.height;
  const g = c.getContext('2d');
  if (!g) return sil;
  g.filter = `blur(${r}px)`;
  g.drawImage(sil, 0, 0);
  if (!s.soft) {
    s.bytes += c.width * c.height * 4;
    shadeBytes += c.width * c.height * 4;
  }
  s.soft = c;
  s.softR = r;
  return c;
}

export interface SilhouetteShadowOptions {
  facing?: 1 | -1;
  yOffset?: number;
  slopeRad?: number;
  baseAlpha?: number;
  scaleY?: number;
  skewX?: number;
  footPadPx?: number;
}

/**
 * MAXIMUM tier: active sun/moon position in canvas *device* pixels (set once per frame by the engine).
 * When set, silhouette shadows compute their angle & length from each entity's distance to the light.
 */
let dynamicShadowLight: { deviceX: number; viewWDevice: number } | null = null;

export function setDynamicShadowLight(light: { deviceX: number; viewWDevice: number } | null): void {
  dynamicShadowLight = light;
}

/**
 * Draw a real-time ground-projected silhouette shadow anchored at (groundX, groundY).
 * Supports jump-height shrinking/fading and sloped terrain alignment.
 */
/** Stages without a dynamic light (open daylight, e.g. the True Final snowfield) can still ask for feathered shadows. */
let softShadowsByDefault = false;
export function setSoftShadowsByDefault(on: boolean): void {
  softShadowsByDefault = on;
}

export function drawSilhouetteShadow(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  groundX: number,
  groundY: number,
  drawW: number,
  drawH: number,
  opts: SilhouetteShadowOptions = {}
): void {
  const yOffset = opts.yOffset ?? 0;
  const jumpFactor = Math.max(0.45, Math.min(1, 1 + yOffset / 280));
  if (getGraphicsSettings().shadowQuality === 'SIMPLE') {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.35 * jumpFactor).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(groundX, groundY + 2, Math.max(16, drawW * 0.34) * jumpFactor, Math.max(6, drawW * 0.09) * jumpFactor, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const shade = getShade(img);
  const sil = shade?.sil;
  if (!shade || !sil) return;
  const facing = opts.facing ?? 1;
  const slopeRad = opts.slopeRad ?? 0;
  let baseAlpha = opts.baseAlpha ?? 0.4;
  let scaleY = opts.scaleY ?? -0.28;
  let skewX = opts.skewX ?? -0.36;
  const footPadPx = opts.footPadPx ?? 0;
  let soft = false;
  if (dynamicShadowLight && isMaxFeatureOn('softShadows')) {
    // Entity's on-screen X in device px (works inside any caller transform: flipped / scaled / translated)
    const m = ctx.getTransform();
    const entityDeviceX = m.a * groundX + m.c * groundY + m.e;
    const nd = (entityDeviceX - dynamicShadowLight.deviceX) / Math.max(1, dynamicShadowLight.viewWDevice);
    const and = Math.min(1.4, Math.abs(nd));
    // Lean away from the light; lengthen with distance, shorten as the entity passes beneath it
    skewX = -Math.sign(nd) * Math.min(1.7, and * 1.9) - 0.05;
    scaleY = -(0.2 + Math.min(0.55, and * 0.62));
    baseAlpha = 0.48 - Math.min(0.1, and * 0.12);
    soft = true;
  }
  if (!soft && softShadowsByDefault) {
    soft = true; // daylight: same sun-angle projection, just a feathered penumbra and a slightly lighter core
    baseAlpha *= 0.92;
  }
  // feathered penumbra: pre-blurred silhouette cached per sprite (a per-entity ctx.filter blur each frame is costly)
  const shadowSrc = soft ? getSoftSilhouette(shade, Math.max(1, Math.min(6, (2 * sil.width) / Math.max(1, Math.abs(drawW))))) : sil;
  ctx.save();
  ctx.translate(groundX, groundY);
  if (slopeRad !== 0) {
    ctx.rotate(slopeRad);
  }
  ctx.globalAlpha *= baseAlpha * jumpFactor;
  // Project onto the ground plane with horizontal shear & vertical flip-flatten
  ctx.transform(facing * jumpFactor, 0, skewX * jumpFactor, scaleY * jumpFactor, 0, 0);
  ctx.drawImage(shadowSrc, -drawW / 2, -drawH + footPadPx, drawW, drawH);
  ctx.restore();
}

export class SpriteBank {
  private images = new Map<string, HTMLImageElement>();
  private cleanedCanvases = new Map<string, HTMLCanvasElement>();
  private boundsCache = new Map<string, { topPad: number; bottomPad: number; visibleHeight: number }>();
  private canvasBoundsCache = new WeakMap<HTMLCanvasElement, { topPad: number; bottomPad: number; visibleHeight: number }>();
  private standardScaleCache = new Map<string, number>();
  private padCanvas: HTMLCanvasElement | null = null;
  public loaded = false;
  /** iPhones and iPads: what is drawn in place of the <img> elements (picturePool.ts) */
  private pool: PicturePool | null = LEAN_PICTURES ? new PicturePool(() => this.images.keys(), (n) => this.images.get(n)?.src) : null;

  constructor() {
    // GPU reset: the de-fringed hero frames are cached canvases and come back blank (heroes vanished whenever an
    // idle / cleaned frame showed): re-clean them from the decoded images, and drop canvas-keyed caches
    onCanvasCacheReset(() => {
      this.padCanvas = null;
      this.canvasBoundsCache = new WeakMap();
      if (this.pool) {
        this.cleanedCanvases.clear(); // (made again when they are next drawn)
        this.pool.renew();
        return;
      }
      for (const [fname, img] of this.images) {
        if (!this.needsWhiteHaloCleanup(fname)) continue;
        try {
          this.cleanedCanvases.set(fname, this.defringeOuterWhiteHalo(img));
        } catch {
          this.cleanedCanvases.delete(fname); // falls back to the raw image
        }
      }
    });
  }

  private needsWhiteHaloCleanup(fname: string): boolean {
    return (
      /^saroj_(\d+|air_punch)\.png$/.test(fname) ||
      /^kiran\/kiran_\d+\.png$/.test(fname) ||
      /^(rekha|kala|kalyani)\/\1_\d+\.png$/.test(fname)
    );
  }

  private defringeOuterWhiteHalo(img: HTMLImageElement): HTMLCanvasElement {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx || w === 0 || h === 0) return c;
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // 2 inward passes along outer silhouette boundary (protects interior whites like Kiran's stripes & soles)
    for (let pass = 0; pass < 2; pass++) {
      const toClear: number[] = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const a = data[idx + 3];
          if (a < 25) continue;

          let isOuterBoundary = false;
          for (let dy = -1; dy <= 1 && !isOuterBoundary; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
                isOuterBoundary = true;
                break;
              }
              if (data[(ny * w + nx) * 4 + 3] < 25) {
                isOuterBoundary = true;
                break;
              }
            }
          }
          if (!isOuterBoundary) continue;

          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const isWhiteGray = r > 170 && g > 170 && b > 170 && Math.max(r, g, b) - Math.min(r, g, b) < 45;
          if (a < 235 || isWhiteGray) {
            toClear.push(idx);
          }
        }
      }
      for (let i = 0; i < toClear.length; i++) {
        data[toClear[i] + 3] = 0;
      }
    }

    // Color decontamination on remaining 1px anti-aliased edge pixels (25 <= alpha < 255)
    const orig = new Uint8ClampedArray(data);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const a = orig[idx + 3];
        if (a < 25 || a >= 255) continue;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const nIdx = (ny * w + nx) * 4;
            if (orig[nIdx + 3] === 255) {
              sumR += orig[nIdx];
              sumG += orig[nIdx + 1];
              sumB += orig[nIdx + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          data[idx] = Math.round(sumR / cnt);
          data[idx + 1] = Math.round(sumG / cnt);
          data[idx + 2] = Math.round(sumB / cnt);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  getVisibleBounds(img: HTMLImageElement | HTMLCanvasElement): { topPad: number; bottomPad: number; visibleHeight: number } {
    const isImg = isPicture(img);
    if (isImg) {
      const cached = this.boundsCache.get(img.src);
      if (cached !== undefined) return cached;
      if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
        return { topPad: 0, bottomPad: 0, visibleHeight: img.height || 1 };
      }
    } else {
      const cached = this.canvasBoundsCache.get(img);
      if (cached !== undefined) return cached;
    }
    try {
      if (!this.padCanvas) this.padCanvas = document.createElement('canvas');
      const w = isImg ? img.naturalWidth : img.width;
      const h = isImg ? img.naturalHeight : img.height;
      this.padCanvas.width = w;
      this.padCanvas.height = h;
      const ctx = this.padCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return { topPad: 0, bottomPad: 0, visibleHeight: h };
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, w, h).data;
      let topPad = 0;
      for (let y = 0; y < h; y++) {
        let rowHasOpaque = false;
        const rowStart = y * w * 4;
        for (let x = 0; x < w; x++) {
          if (data[rowStart + x * 4 + 3] > 24) {
            rowHasOpaque = true;
            break;
          }
        }
        if (rowHasOpaque) break;
        topPad++;
      }
      let bottomPad = 0;
      for (let y = h - 1; y >= 0; y--) {
        let rowHasOpaque = false;
        const rowStart = y * w * 4;
        for (let x = 0; x < w; x++) {
          if (data[rowStart + x * 4 + 3] > 24) {
            rowHasOpaque = true;
            break;
          }
        }
        if (rowHasOpaque) break;
        bottomPad++;
      }
      const visibleHeight = Math.max(1, h - topPad - bottomPad);
      const res = { topPad, bottomPad, visibleHeight };
      if (isImg) this.boundsCache.set(img.src, res);
      else this.canvasBoundsCache.set(img, res);
      return res;
    } catch {
      const res = { topPad: 0, bottomPad: 0, visibleHeight: (isImg ? img.naturalHeight : img.height) || 1 };
      if (isImg) this.boundsCache.set(img.src, res);
      else this.canvasBoundsCache.set(img, res);
      return res;
    }
  }

  getBottomPad(img: HTMLImageElement | HTMLCanvasElement): number {
    return this.getVisibleBounds(img).bottomPad;
  }

  /** Compute uniform aspect-preserving scale so a human's standing visible height equals STANDARD_HUMAN_HEIGHT. */
  getStandardHumanScale(standingFrameName: string, fallbackScale: number): number {
    const cached = this.standardScaleCache.get(standingFrameName);
    if (cached !== undefined) return cached;
    const img = this.get(standingFrameName);
    if (!img || !img.complete || img.naturalHeight === 0) return fallbackScale;
    const { visibleHeight } = this.getVisibleBounds(img);
    const scale = STANDARD_HUMAN_HEIGHT / Math.max(1, visibleHeight);
    this.standardScaleCache.set(standingFrameName, scale);
    return scale;
  }

  async loadAll(): Promise<void> {
    const files: string[] = ['enemy_01_punch.png', 'saroj_air_punch.png', 'boss_alien_dead.png', 'bg_pokhara_night.png', 'bg_pokhara_elevator_tall.jpg'];
    for (let i = 1; i <= 19; i++) files.push(`saroj_${String(i).padStart(2, '0')}.png`);
    files.push(...SAROJ_HD_FILES, ...MANOJ_HD_FILES, ...KIRAN_HD_FILES, ...ABHAS_HD_FILES, ...VICKEY_HD_FILES);
    for (let i = 1; i <= 30; i++) files.push(`kiran/kiran_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 72; i++) files.push(`striker/striker_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 38; i++) files.push(`khukuri/khukuri_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 28; i++) files.push(`punk/punk_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 31; i++) files.push(`kala/kala_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 25; i++) files.push(`kalyani/kalyani_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 27; i++) files.push(`rekha/rekha_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 6; i++) files.push(`champa/champa_walk_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 8; i++) files.push(`champa/champa_combat_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 31; i++) files.push(`mahanayak/mahanayak_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 9; i++) files.push(`vickey_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 9; i++) files.push(`enemy_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 39; i++) files.push(`exp_${String(i).padStart(2, '0')}.png`);
    files.push('enemy_91_dead.png', 'enemy_91_dead_sm.png'); // flat K.O. bodies (image_93 sheet; _sm = sized for the Olive Jacket thug)
    for (const id of Object.values(HD_GOON)) for (let i = 1; i <= 12; i++) files.push(hdGoonFrame(id!, i));

    const propFiles = [
      'props/prop_momo.png',
      'props/prop_momo_plate.png',
      'props/prop_chiya.png',
      'props/prop_tandoori.png',
      'props/prop_crate.png',
      'props/car_s1_1.png',
      'props/car_s1_2.png',
      'props/car_s1_3.png',
      'props/car_s1_4.png',
      'props/car_s1_5.png',
      'props/car_s2_1.png',
      'props/car_s2_2.png',
      'props/car_s2_3.png',
      'props/car_s2_4.png',
      'props/car_s2_5.png',
      'props/dharahara.png',
      'props/ufo.png',
      'hazard/microbus_01.png',
      'hazard/microbus_02.png',
      'hazard/maruti_01.png',
      'hazard/maruti_02.png',
      'hazard/taxi_01.png',
      'hazard/taxi_02.png',
      'bhim/bike_ride.png',
      'bhim/bike_charge.png',
      'bhim/bike_hit.png',
      'bhim/bike_slide.png',
      'bhim/bike_dustoff.png',
      'bhim/foot_walk1.png',
      'bhim/foot_walk2.png',
      'bhim/foot_jump.png',
      'bhim/foot_punch.png',
      'bhim/foot_hurt.png',
      'bhim/foot_ko.png',
      'special/l2_drive.png',
      'special/l2_brake.png',
      'special/l2_aim.png',
      'special/l2_fire.png',
      'special/l2_duck.png',
      'special/l2_exit.png',
      'special/l3_entry.png',
      'special/l3_missile.png',
      'special/l3_lock.png',
      'special/l3_salvo.png',
      'special/l3_barrage.png',
      'special/l3_climb.png',
      'special/l3_exit.png',
      'special/gib_0_0.png',
      'special/gib_0_1.png',
      'special/gib_0_2.png',
      'special/gib_0_3.png',
      'special/gib_0_4.png',
      'special/gib_0_5.png',
      'special/gib_1_0.png',
      'special/gib_1_1.png',
      'special/gib_1_2.png',
      'special/gib_1_3.png',
      'special/gib_1_4.png',
      'special/gib_1_5.png',
      'special/gib_2_0.png',
      'special/gib_2_1.png',
      'special/gib_2_2.png',
      'special/gib_2_3.png',
      'special/gib_2_4.png',
      'special/gib_2_5.png',
      'special/crater_medium.png',
      'special/crater_deep_f16.png',
      'special/crater_deep_f16_embers.png',
      'props/rhino.png',
      'props/tiger.png',
      'props/crocodile.png',
      'props/elephant.png',
      'props/puddle_1.png',
      'props/puddle_2.png',
      'props/puddle_3.png',
      'props/puddle_4.png',
      'props/puddle_5.png',
      'props/prop_rupee.png',
      'props/prop_gold.png',
      'props/soccer_ball.png',
      'props/bullet_bike.png',
      'special/l1_drive.png',
      'special/l1_dismount.png',
      'special/l1_rifle.png',
      'special/l1_cover.png',
      'special/l1_climb.png',
      'special/l1_parked.png',
      'special/l1_mount.png',
      'special/l1_fire.png',
      'special/l1_backblast.png',
      'police/cop5.png',
      'police/cop6.png',
      'police/cop7.png',
      'police/police_wheel_01.png',
      'police/police_wheel_02.png',
      'police/police_wheel_03.png',
      'police/police_wheel_04.png',
      'police/police_cop_01.png',
      'police/police_cop_02.png',
      'police/police_cop_03.png',
      'police/police_cop_04.png',
      'police/police_fire_01.png',
      'police/police_fire_02.png',
      'police/police_cop_close.png',
      'police/police_rocket_01.png',
      'police/police_rocket_02.png',
      'police/police_smoke.png',
      'quesadilla/q_01.png',
      'quesadilla/q_02.png',
      'quesadilla/breath_body.png', // (q_03 without its chopped-off flame)
      'quesadilla/breath_end.png',
      'quesadilla/breath_fire.png',
      'quesadilla/q_04.png',
      'quesadilla/q_05.png',
      'quesadilla/q_06.png',
      'quesadilla2/q_01.png',
      'quesadilla2/q_02.png',
      'quesadilla2/q_03.png',
      'quesadilla2/q_04.png',
      'quesadilla2/q_05.png',
      'quesadilla2/q_06.png',
      'cave_duo/wakanda_0_0.png',
      'cave_duo/wakanda_0_1.png',
      'cave_duo/wakanda_0_2.png',
      'cave_duo/wakanda_0_3.png',
      'cave_duo/wakanda_1_0.png',
      'cave_duo/wakanda_1_1.png',
      'cave_duo/wakanda_1_2.png',
      'cave_duo/bear_0_0.png',
      'cave_duo/bear_0_1.png',
      'cave_duo/bear_0_2.png',
      'cave_duo/bear_0_3.png',
      'cave_duo/bear_1_0.png',
      'cave_duo/bear_1_1.png',
      'cave_duo/bear_1_2.png',
      'king_pakoda/kp_0.png',
      'king_pakoda/kp_1.png',
      'king_pakoda/kp_2.png',
      'king_pakoda/kp_3.png',
      'king_pakoda/kp_4.png',
      'king_pakoda/kp_5.png',
      'king_pakoda/kp_6.png',
      'king_pakoda/kp_7.png',
      'broccoli/walk_01.png',
      'broccoli/walk_02.png',
      'broccoli/walk_03.png',
      'broccoli/walk_04.png',
      'broccoli/walk_05.png',
      'broccoli/walk_06.png',
      'broccoli/walk_07.png',
      'broccoli/punch_01.png',
      'broccoli/punch_02.png',
      'broccoli/punch_03.png',
      'broccoli/punch_04.png',
      'broccoli/jump_01.png',
      'broccoli/jump_02.png',
      'broccoli/jump_03.png',
      'broccoli/jump_04.png',
      'broccoli/kd_01.png',
      'broccoli/kd_02.png',
      'broccoli/kd_03.png',
      'broccoli/kd_04.png',
      'saroj_walk/saroj_walk_01.png',
      'saroj_walk/saroj_walk_02.png',
      'saroj_walk/saroj_walk_03.png',
      'saroj_walk/saroj_walk_04.png',
      'saroj_walk/saroj_walk_05.png',
      'saroj_walk/saroj_walk_06.png',
      'saroj_walk/saroj_walk_07.png',
      'saroj_walk/saroj_walk_08.png',
      'kiran_walk/kiran_walk_01.png',
      'kiran_walk/kiran_walk_02.png',
      'kiran_walk/kiran_walk_03.png',
      'kiran_walk/kiran_walk_04.png',
      'kiran_walk/kiran_walk_05.png',
      'kiran_walk/kiran_walk_06.png',
      'kiran_walk/kiran_walk_07.png',
      'kiran_walk/kiran_walk_08.png',
      'chitwan/rhino_01.png',
      'chitwan/rhino_02.png',
      'chitwan/rhino_03.png',
      'chitwan/rhino_04.png',
      'chitwan/rhino_05.png',
      'chitwan/rhino_06.png',
      'chitwan/rhino_walk_01.png',
      'chitwan/rhino_walk_02.png',
      'chitwan/rhino_walk_03.png',
      'chitwan/rhino_walk_04.png',
      'chitwan/rhino_walk_05.png',
      'chitwan/rhino_walk_06.png',
      'chitwan/tiger_01.png',
      'chitwan/tiger_02.png',
      'chitwan/tiger_03.png',
      'chitwan/tiger_04.png',
      'chitwan/tiger_05.png',
      'chitwan/tiger_06.png',
      'chitwan/elephant_01.png',
      'chitwan/elephant_02.png',
      'chitwan/elephant_03.png',
      'chitwan/elephant_04.png',
      'chitwan/elephant_05.png',
      'chitwan/croc_01.png',
      'chitwan/croc_02.png',
      'chitwan/croc_03.png',
      'chitwan/croc_04.png',
      'chitwan/croc_05.png',
      'chitwan/croc_06.png',
      'chitwan/croc_07.png',
      'chitwan/croc_08.png',
      'chitwan/tree_banyan.png',
      'chitwan/tree_palm.png',
      'chitwan/tharu_man_01.png',
      'chitwan/tharu_man_02.png',
      'chitwan/tharu_man_03.png',
      'chitwan/tharu_man_04.png',
      'chitwan/tharu_woman_basket_01.png',
      'chitwan/tharu_woman_basket_02.png',
      'chitwan/tharu_woman_basket_03.png',
      'chitwan/tharu_woman_basket_04.png',
      'chitwan/tharu_elder_01.png',
      'chitwan/tharu_elder_02.png',
      'chitwan/tharu_elder_03.png',
      'chitwan/tharu_elder_04.png',
      'chitwan/tharu_woman_red_01.png',
      'chitwan/tharu_woman_red_02.png',
      'chitwan/tharu_woman_red_03.png',
      'chitwan/tharu_woman_red_04.png',
      'chitwan/tharu_child_01.png',
      'chitwan/tharu_child_02.png',
      'chitwan/tharu_child_03.png',
      'chitwan/tharu_child_04.png',
    ];
    files.push(...propFiles);
    files.push(...SKY_SPRITE_FILES); // airline flybys / landing frames + Pokhara balloons

    // Each sprite gets 3 tries (cache-busted retries); a file that still fails is skipped instead of
    // rejecting the whole load, which used to leave the game frozen on the "presents" screen.
    const loadOne = (fname: string, attempt: number): Promise<void> =>
      new Promise<void>((resolve) => {
        const img = new Image();
        let settled = false;
        const fail = () => {
          if (settled) return;
          settled = true;
          if (attempt < 3) {
            window.setTimeout(() => void loadOne(fname, attempt + 1).then(resolve), 250 * attempt);
          } else {
            console.warn(`Failed to load sprite: ${fname}`);
            resolve();
          }
        };
        const timer = window.setTimeout(fail, 15000);
        img.onload = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          this.images.set(fname, img);
          if (!this.pool && this.needsWhiteHaloCleanup(fname)) {
            this.cleanedCanvases.set(fname, this.defringeOuterWhiteHalo(img));
          }
          resolve();
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          fail();
        };
        img.src = attempt === 1 ? spriteUrl(fname) : `/sprites/${fname}?retry=${attempt}-${Date.now()}`;
      });
    await Promise.all(files.map((fname) => loadOne(fname, 1)));
    this.loaded = true;
  }

  get(fname: string): HTMLImageElement | undefined {
    const img = this.images.get(fname);
    return (img && this.pool?.get(fname)) ?? img;
  }

  /** sprite folders a stage certainly draws, besides the heroes */
  private static readonly STAGE_GROUPS: Record<number, string[]> = {
    1: ['hazard', 'bhim'],
    2: ['bhim'],
    3: ['bhim'],
    4: ['mahanayak'],
    5: ['quesadilla', 'broccoli', 'cave_duo'],
  };

  /** iPhones and iPads: get this stage's sprites ready and let go of all others. Anything else is fetched when it is first drawn. */
  prepareStage(stage: number, fighters: FighterId[]): Promise<void> {
    if (!this.pool) return Promise.resolve();
    this.cleanedCanvases.clear();
    const hero: Record<FighterId, string> = { saroj: 'saroj_hd', striker: 'manoj_hd', kiran: 'kiran_hd', khukuri: 'abhas_hd' };
    return this.pool.stage([...new Set(fighters.map((f) => hero[f])), ...Object.values(HD_GOON).map((id) => pictureGroup(hdGoonFrame(id!, 1))), 'police', ...SpriteBank.STAGE_GROUPS[stage]]);
  }

  /** A jet or run & gun section begins: it brings its own pictures. */
  releaseAll(): void {
    this.cleanedCanvases.clear();
    this.pool?.clear();
  }

  /** megabytes of sprites held for drawing (0 where the browser looks after them itself) */
  get heldMB(): number {
    return this.pool?.megabytes ?? 0;
  }

  /** Stage loading screen: draw every sprite once (tiny) so the browser uploads them to the GPU before play. */
  warmGpu(ctx: CanvasRenderingContext2D): void {
    if (this.pool) return; // (never all of them on an iPhone: see picturePool.ts)
    for (const [fname, img] of this.images) {
      const src = this.cleanedCanvases.get(fname) ?? img;
      try {
        ctx.drawImage(src, 0, 0, 2, 2);
      } catch {
        /* a broken image just stays cold */
      }
    }
  }

  getClean(fname: string): HTMLImageElement | HTMLCanvasElement | undefined {
    const clean = this.cleanedCanvases.get(fname);
    if (clean) return clean;
    if (this.pool && this.needsWhiteHaloCleanup(fname)) {
      const img = this.images.get(fname);
      if (!img) return undefined;
      const c = this.defringeOuterWhiteHalo(img);
      this.cleanedCanvases.set(fname, c);
      return c;
    }
    return this.get(fname);
  }

  getPlayerFrame(
    state: PlayerState,
    animTime: number,
    isAirborne: boolean,
    vy = 0,
    fighter: FighterId = 'saroj',
    soccerKickStep = 0,
    hd?: HeroAnimCtx
  ): string {
    if (fighter === 'saroj' && hd) return sarojHdFrame(state, animTime, isAirborne, vy, hd);
    if (fighter === 'striker' && hd) return manojHdFrame(state, animTime, isAirborne, vy, hd, soccerKickStep);
    if (fighter === 'kiran' && hd) return kiranHdFrame(state, animTime, isAirborne, vy, hd, soccerKickStep);
    if (fighter === 'khukuri' && hd) return abhasHdFrame(state, animTime, isAirborne, vy, hd, soccerKickStep);
    if (fighter === 'kiran') {
      return this.getKiranFrame(state, animTime, isAirborne, vy);
    }
    if (fighter === 'striker') {
      return this.getStrikerFrame(state, animTime, isAirborne, vy, soccerKickStep);
    }
    if (fighter === 'khukuri') {
      return this.getKhukuriFrame(state, animTime, isAirborne, vy);
    }
    if (state === 'airAttack') {
      return animTime < 0.12 ? 'saroj_09.png' : 'saroj_07.png';
    }
    if (state === 'airPunch') {
      return 'saroj_air_punch.png';
    }
    if (isAirborne && !['falling', 'hurt', 'down'].includes(state)) {
      return vy < -120 ? 'saroj_09.png' : 'saroj_10.png';
    }
    switch (state) {
      case 'idle':
        return 'saroj_01.png';
      case 'walk': {
        const idx = (Math.floor(animTime * 11) % 8) + 1;
        return `saroj_walk/saroj_walk_0${idx}.png`;
      }
      case 'punch1':
        return 'saroj_05.png';
      case 'punch2':
        return 'saroj_06.png';
      case 'punch3': {
        const seq = ['saroj_11.png', 'saroj_12.png'];
        return seq[Math.min(seq.length - 1, Math.floor(animTime * 10))];
      }
      case 'kick': {
        const seq = ['saroj_07.png', 'saroj_08.png'];
        return seq[Math.min(seq.length - 1, Math.floor(animTime * 9))];
      }
      case 'special': {
        const seq = ['saroj_08.png', 'saroj_12.png', 'saroj_07.png'];
        return seq[Math.floor(animTime * 14) % seq.length];
      }
      case 'hurt':
        return Math.floor(animTime * 10) % 2 === 0 ? 'saroj_14.png' : 'saroj_16.png';
      case 'falling':
        return animTime < 0.2 ? 'saroj_17.png' : 'saroj_18.png';
      case 'down':
        return 'saroj_19.png';
      case 'block':
      case 'victory':
        return 'saroj_01.png';
      case 'recovery':
        return animTime < 0.18 ? 'saroj_15.png' : 'saroj_13.png';
    }
  }

  private getStrikerFrame(
    state: PlayerState,
    animTime: number,
    isAirborne: boolean,
    vy: number,
    soccerKickStep: number
  ): string {
    const f = (n: number) => `striker/striker_${String(n).padStart(2, '0')}.png`;
    // Jump + Punch / Jump + Kick -> Volleyball aerial spike (61..66)
    if (state === 'airPunch' || state === 'airAttack') {
      const seq = [61, 62, 63, 64, 65, 66];
      return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.36) * seq.length))]);
    }
    if (state === 'special' || (state === 'kick' && soccerKickStep === 3)) {
      // Bicycle kick (55..60)
      const seq = [55, 56, 57, 58, 59, 60];
      return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.46) * seq.length))]);
    }
    if (isAirborne && !['falling', 'hurt', 'down'].includes(state)) {
      return vy < -120 ? f(15) : f(17);
    }
    switch (state) {
      case 'idle': {
        const seq = [1, 2, 3, 4, 5, 6, 5, 4];
        return f(seq[Math.floor(animTime * 7) % seq.length]);
      }
      case 'walk': {
        const seq = [7, 8, 9, 10, 11, 12];
        return f(seq[Math.floor(animTime * 10) % seq.length]);
      }
      case 'punch1': {
        const seq = [19, 20, 21];
        return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.22) * seq.length))]);
      }
      case 'punch2': {
        const seq = [22, 23, 24];
        return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.24) * seq.length))]);
      }
      case 'punch3': {
        const seq = [25, 26, 27, 28, 29, 30];
        return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.34) * seq.length))]);
      }
      case 'kick': {
        const banks = [
          [37, 38, 39, 40, 41, 42], // Kick 1: standard instep shot
          [43, 44, 45, 46, 47, 48], // Kick 2: aggressive side-foot power drive
          [49, 50, 51, 52, 53, 54], // Kick 3: thunderous high follow-through
        ];
        const seq = banks[Math.min(2, Math.max(0, soccerKickStep))];
        return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.34) * seq.length))]);
      }
      case 'block':
        return Math.floor(animTime * 8) % 2 === 0 ? f(33) : f(34);
      case 'victory': {
        const seq = [67, 68, 69, 68];
        return f(seq[Math.floor(animTime * 5) % seq.length]);
      }
      case 'hurt':
        return Math.floor(animTime * 10) % 2 === 0 ? f(31) : f(32);
      case 'falling':
        return f(35);
      case 'down':
        return animTime < 0.2 ? f(36) : f(72);
      case 'recovery':
        return f(18);
    }
  }

  private getKhukuriFrame(state: PlayerState, animTime: number, isAirborne: boolean, vy: number): string {
    const f = (n: number) => `khukuri/khukuri_${String(n).padStart(2, '0')}.png`;
    // Jump + Punch -> Aerial Khukuri Slash
    if (state === 'airPunch') {
      const seq = [8, 9, 10, 10, 11, 12];
      return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.34) * seq.length))]);
    }
    // Jump + Kick -> Aerial Side Kick
    if (state === 'airAttack') {
      const seq = [20, 21, 22, 22, 23, 24];
      return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.36) * seq.length))]);
    }
    if (isAirborne && !['falling', 'hurt', 'down'].includes(state)) {
      if (vy < -220) return f(14);
      if (vy <= 120) return f(15);
      return f(16);
    }
    switch (state) {
      case 'idle': {
        const seq = [1, 2, 3, 4, 5, 6];
        return f(seq[Math.floor(animTime * 9) % seq.length]);
      }
      case 'walk': {
        const seq = [31, 32, 33, 34, 35, 36, 37, 38];
        return f(seq[Math.floor(animTime * 12) % seq.length]);
      }
      case 'punch1':
      case 'punch2':
      case 'punch3': {
        const dur = state === 'punch3' ? 0.36 : 0.26;
        const seq = [7, 8, 9, 10, 11, 12];
        return f(seq[Math.min(seq.length - 1, Math.floor((animTime / dur) * seq.length))]);
      }
      case 'kick': {
        const seq = [19, 20, 21, 22, 23, 24];
        return f(seq[Math.min(seq.length - 1, Math.floor((animTime / 0.34) * seq.length))]);
      }
      case 'special': {
        const seq = [8, 10, 21];
        return f(seq[Math.floor(animTime * 11) % seq.length]);
      }
      case 'block':
        return f(4);
      case 'victory':
        return Math.floor(animTime * 4) % 2 === 0 ? f(8) : f(1);
      case 'hurt':
        return Math.floor(animTime * 10) % 2 === 0 ? f(25) : f(26);
      case 'falling':
        return animTime < 0.18 ? f(27) : f(28);
      case 'down':
        return animTime < 0.22 ? f(29) : f(30);
      case 'recovery':
        return animTime < 0.17 ? f(17) : f(18);
    }
  }

  private getKiranFrame(state: PlayerState, animTime: number, isAirborne: boolean, vy: number): string {
    // Row 5 (25..30): flyingKick
    if (state === 'airAttack') {
      const seq = [25, 26, 27, 28, 29, 30];
      const idx = seq[Math.min(seq.length - 1, Math.floor((animTime / 0.36) * seq.length))];
      return `kiran/kiran_${String(idx).padStart(2, '0')}.png`;
    }
    // Row 4 (19..24): flyingPunch
    if (state === 'airPunch') {
      const seq = [19, 20, 21, 22, 23, 24];
      const idx = seq[Math.min(seq.length - 1, Math.floor((animTime / 0.34) * seq.length))];
      return `kiran/kiran_${String(idx).padStart(2, '0')}.png`;
    }
    if (isAirborne && !['falling', 'hurt', 'down'].includes(state)) {
      return vy < -120 ? 'kiran/kiran_26.png' : 'kiran/kiran_27.png';
    }
    switch (state) {
      case 'idle': {
        // Row 1 (1..3): Muay Thai guard stance
        const seq = [1, 2, 3, 2];
        const idx = seq[Math.floor(animTime * 6) % seq.length];
        return `kiran/kiran_${String(idx).padStart(2, '0')}.png`;
      }
      case 'walk': {
        const idx = (Math.floor(animTime * 11) % 8) + 1;
        return `kiran_walk/kiran_walk_0${idx}.png`;
      }
      case 'punch1': {
        // Row 2 (7..8)
        const idx = animTime < 0.09 ? 7 : 8;
        return `kiran/kiran_${String(idx).padStart(2, '0')}.png`;
      }
      case 'punch2': {
        // Row 2 (9..10)
        const idx = animTime < 0.09 ? 9 : 10;
        return `kiran/kiran_${String(idx).padStart(2, '0')}.png`;
      }
      case 'punch3': {
        // Row 2 (11..12)
        const idx = animTime < 0.09 ? 11 : 12;
        return `kiran/kiran_${String(idx).padStart(2, '0')}.png`;
      }
      case 'kick': {
        // Row 3 (13..18): Muay Thai kick
        const seq = [13, 14, 15, 16, 17, 18];
        const idx = seq[Math.min(seq.length - 1, Math.floor((animTime / 0.34) * seq.length))];
        return `kiran/kiran_${String(idx).padStart(2, '0')}.png`;
      }
      case 'special': {
        const seq = [17, 28, 22];
        const idx = seq[Math.floor(animTime * 11) % seq.length];
        return `kiran/kiran_${String(idx).padStart(2, '0')}.png`;
      }
      case 'hurt':
        return 'kiran/kiran_01.png';
      case 'block':
      case 'victory':
        return 'kiran/kiran_01.png';
      case 'falling':
      case 'down':
        return 'kiran/kiran_24.png';
      case 'recovery':
        return 'kiran/kiran_06.png';
    }
  }

  getEnemyFrame(type: EnemyType, state: EnemyState, animTime: number, dead = false, stateTimer = 0): string {
    const hd = HD_GOON[type];
    if (hd) {
      const f = (n: number) => hdGoonFrame(hd, n);
      switch (state) {
        case 'walk':
          return f([2, 3, 4, 3][Math.floor(animTime * 8) % 4]);
        case 'windup':
          return f(5);
        case 'punch':
        case 'baton':
          return animTime < 0.07 ? f(5) : f(6);
        case 'kick':
        case 'sweep':
        case 'flying':
        case 'charge':
        case 'special':
          return f(7);
        case 'hurt':
          return f(8);
        case 'falling':
          return animTime < 0.1 ? f(8) : f(9);
        case 'down':
          if (dead || stateTimer >= HD_GETUP) return f(10);
          return stateTimer > HD_GETUP * 0.5 ? f(11) : f(12); // rise on an elbow, then kneel, then stand
        default:
          return f(1);
      }
    }
    if (type === 'broccoli') {
      switch (state) {
        case 'idle':
          return 'broccoli/walk_01.png';
        case 'walk': {
          const seq = [
            'broccoli/walk_01.png',
            'broccoli/walk_02.png',
            'broccoli/walk_03.png',
            'broccoli/walk_04.png',
            'broccoli/walk_05.png',
            'broccoli/walk_06.png',
            'broccoli/walk_07.png',
          ];
          return seq[Math.floor(animTime * 8) % seq.length];
        }
        case 'windup':
          return animTime < 0.14 ? 'broccoli/punch_01.png' : 'broccoli/punch_02.png';
        case 'punch':
          if (animTime < 0.08) return 'broccoli/punch_02.png';
          if (animTime < 0.28) return 'broccoli/punch_03.png';
          return 'broccoli/punch_04.png';
        case 'flying':
        case 'charge':
          if (animTime < 0.12) return 'broccoli/jump_01.png';
          if (animTime < 0.30) return 'broccoli/jump_02.png';
          if (animTime < 0.52) return 'broccoli/jump_03.png';
          return 'broccoli/jump_04.png';
        case 'slam':
          return animTime < 0.16 ? 'broccoli/jump_04.png' : 'broccoli/punch_03.png';
        case 'hurt':
          return 'broccoli/kd_01.png';
        case 'falling':
          if (animTime < 0.15) return 'broccoli/kd_01.png';
          if (animTime < 0.34) return 'broccoli/kd_02.png';
          return 'broccoli/kd_03.png';
        case 'down':
          return animTime < 0.18 ? 'broccoli/kd_03.png' : 'broccoli/kd_04.png';
        default:
          return 'broccoli/walk_01.png';
      }
    }

    if (type === 'vickey') return vickeyHdFrame(state, animTime, dead);

    if (type === 'kala') {
      switch (state) {
        case 'idle': {
          const seq = ['kala/kala_01.png', 'kala/kala_02.png', 'kala/kala_03.png', 'kala/kala_02.png'];
          return seq[Math.floor(animTime * 5) % seq.length];
        }
        case 'walk': {
          const seq = ['kala/kala_04.png', 'kala/kala_05.png', 'kala/kala_06.png', 'kala/kala_07.png'];
          return seq[Math.floor(animTime * 8) % seq.length];
        }
        case 'windup':
          return 'kala/kala_18.png';
        case 'punch': {
          const seq = ['kala/kala_12.png', 'kala/kala_13.png', 'kala/kala_14.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 9))];
        }
        case 'kick': {
          const seq = ['kala/kala_15.png', 'kala/kala_16.png', 'kala/kala_17.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 8))];
        }
        case 'baton':
          return animTime < 0.14 ? 'kala/kala_18.png' : 'kala/kala_19.png';
        case 'sweep':
          return 'kala/kala_20.png';
        case 'flying':
        case 'charge':
          return animTime < 0.22 ? 'kala/kala_21.png' : 'kala/kala_22.png';
        case 'hurt': {
          const seq = ['kala/kala_23.png', 'kala/kala_24.png', 'kala/kala_25.png', 'kala/kala_26.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 11))];
        }
        case 'falling': {
          const seq = ['kala/kala_27.png', 'kala/kala_28.png', 'kala/kala_29.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 7))];
        }
        case 'down':
          return animTime < 0.35 ? 'kala/kala_30.png' : 'kala/kala_31.png';
        default:
          return 'kala/kala_01.png';
      }
    }

    if (type === 'kalyani') {
      switch (state) {
        case 'idle': {
          const seq = ['kalyani/kalyani_01.png', 'kalyani/kalyani_02.png'];
          return seq[Math.floor(animTime * 4) % seq.length];
        }
        case 'walk': {
          // _06 / _07 in the source sheet face LEFT (the rest face right), which flipped her every stride:
          // ping-pong the right-facing stride frames instead
          const seq = ['kalyani/kalyani_03.png', 'kalyani/kalyani_04.png', 'kalyani/kalyani_05.png', 'kalyani/kalyani_04.png'];
          return seq[Math.floor(animTime * 8) % seq.length];
        }
        case 'windup':
          return 'kalyani/kalyani_10.png';
        case 'punch':
          return animTime < 0.14 ? 'kalyani/kalyani_12.png' : 'kalyani/kalyani_08.png';
        case 'kick': {
          const seq = ['kalyani/kalyani_13.png', 'kalyani/kalyani_14.png', 'kalyani/kalyani_15.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 9))];
        }
        case 'baton': {
          const seq = ['kalyani/kalyani_10.png', 'kalyani/kalyani_11.png', 'kalyani/kalyani_08.png', 'kalyani/kalyani_09.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 11))];
        }
        case 'sweep':
          return animTime < 0.16 ? 'kalyani/kalyani_20.png' : 'kalyani/kalyani_09.png';
        case 'flying':
        case 'charge': {
          const seq = ['kalyani/kalyani_16.png', 'kalyani/kalyani_17.png', 'kalyani/kalyani_18.png', 'kalyani/kalyani_19.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 8))];
        }
        case 'hurt':
          return Math.floor(animTime * 10) % 2 === 0 ? 'kalyani/kalyani_21.png' : 'kalyani/kalyani_22.png';
        case 'falling':
          return animTime < 0.18 ? 'kalyani/kalyani_22.png' : 'kalyani/kalyani_23.png';
        case 'down':
          return animTime < 0.35 ? 'kalyani/kalyani_24.png' : 'kalyani/kalyani_25.png';
        default:
          return 'kalyani/kalyani_01.png';
      }
    }

    if (type === 'rekha') {
      switch (state) {
        case 'idle': {
          const seq = ['rekha/rekha_01.png', 'rekha/rekha_02.png'];
          return seq[Math.floor(animTime * 4) % seq.length];
        }
        case 'walk': {
          // _06 / _07 in the source sheet face LEFT (the rest face right), which flipped her every stride:
          // ping-pong the right-facing stride frames instead
          const seq = ['rekha/rekha_03.png', 'rekha/rekha_04.png', 'rekha/rekha_05.png', 'rekha/rekha_04.png'];
          return seq[Math.floor(animTime * 8) % seq.length];
        }
        case 'windup':
          return 'rekha/rekha_10.png';
        case 'punch': {
          const seq = ['rekha/rekha_08.png', 'rekha/rekha_09.png', 'rekha/rekha_10.png', 'rekha/rekha_11.png', 'rekha/rekha_12.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 13))];
        }
        case 'kick': {
          const seq = ['rekha/rekha_13.png', 'rekha/rekha_14.png', 'rekha/rekha_15.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 9))];
        }
        case 'baton': {
          const seq = ['rekha/rekha_16.png', 'rekha/rekha_17.png', 'rekha/rekha_22.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 9))];
        }
        case 'sweep':
          return animTime < 0.18 ? 'rekha/rekha_21.png' : 'rekha/rekha_15.png';
        case 'flying':
        case 'charge': {
          const seq = ['rekha/rekha_16.png', 'rekha/rekha_18.png', 'rekha/rekha_19.png', 'rekha/rekha_20.png', 'rekha/rekha_21.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 9))];
        }
        case 'hurt':
          return Math.floor(animTime * 10) % 2 === 0 ? 'rekha/rekha_23.png' : 'rekha/rekha_24.png';
        case 'falling':
          return animTime < 0.18 ? 'rekha/rekha_24.png' : 'rekha/rekha_25.png';
        case 'down':
          return animTime < 0.35 ? 'rekha/rekha_26.png' : 'rekha/rekha_27.png';
        default:
          return 'rekha/rekha_01.png';
      }
    }

    if (type === 'champa') {
      switch (state) {
        case 'idle':
        case 'windup':
          return 'champa/champa_combat_01.png';
        case 'walk': {
          const seq = [
            'champa/champa_walk_01.png',
            'champa/champa_walk_02.png',
            'champa/champa_walk_03.png',
            'champa/champa_walk_04.png',
            'champa/champa_walk_05.png',
            'champa/champa_walk_06.png',
          ];
          return seq[Math.floor(animTime * 9.5) % seq.length];
        }
        case 'punch':
          return 'champa/champa_combat_02.png';
        case 'kick':
        case 'baton':
        case 'sweep':
          return 'champa/champa_combat_03.png';
        case 'flying':
        case 'charge':
          return 'champa/champa_combat_04.png';
        case 'hurt':
          return 'champa/champa_combat_05.png';
        case 'falling':
          return 'champa/champa_combat_06.png';
        case 'down':
          // 07 = lying KO, 08 = kneeling get-up. Dead stays flat; alive kneels only for the final 0.45s before rising.
          if (dead) return 'champa/champa_combat_07.png';
          return stateTimer > 0.45 ? 'champa/champa_combat_07.png' : 'champa/champa_combat_08.png';
        default:
          return 'champa/champa_combat_01.png';
      }
    }

    if (type === 'mahanayak') {
      switch (state) {
        case 'idle': {
          const seq = ['mahanayak/mahanayak_01.png', 'mahanayak/mahanayak_02.png', 'mahanayak/mahanayak_03.png', 'mahanayak/mahanayak_02.png'];
          return seq[Math.floor(animTime * 4) % seq.length];
        }
        case 'walk': {
          const seq = ['mahanayak/mahanayak_04.png', 'mahanayak/mahanayak_05.png', 'mahanayak/mahanayak_06.png', 'mahanayak/mahanayak_07.png'];
          return seq[Math.floor(animTime * 8) % seq.length];
        }
        case 'windup':
          return 'mahanayak/mahanayak_08.png';
        case 'punch': {
          const seq = [
            'mahanayak/mahanayak_08.png',
            'mahanayak/mahanayak_09.png',
            'mahanayak/mahanayak_10.png',
            'mahanayak/mahanayak_11.png',
            'mahanayak/mahanayak_12.png',
            'mahanayak/mahanayak_13.png',
          ];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 14))];
        }
        case 'kick': {
          const seq = [
            'mahanayak/mahanayak_14.png',
            'mahanayak/mahanayak_15.png',
            'mahanayak/mahanayak_16.png',
            'mahanayak/mahanayak_17.png',
            'mahanayak/mahanayak_18.png',
            'mahanayak/mahanayak_19.png',
          ];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 12))];
        }
        case 'baton':
        case 'slam': {
          const seq = ['mahanayak/mahanayak_20.png', 'mahanayak/mahanayak_21.png', 'mahanayak/mahanayak_22.png', 'mahanayak/mahanayak_23.png'];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 10))];
        }
        case 'sweep':
        case 'flying':
        case 'charge': {
          const seq = [
            'mahanayak/mahanayak_26.png',
            'mahanayak/mahanayak_27.png',
            'mahanayak/mahanayak_28.png',
            'mahanayak/mahanayak_29.png',
            'mahanayak/mahanayak_30.png',
            'mahanayak/mahanayak_31.png',
          ];
          return seq[Math.min(seq.length - 1, Math.floor(animTime * 10))];
        }
        case 'hurt':
          return Math.floor(animTime * 9) % 2 === 0 ? 'mahanayak/mahanayak_05.png' : 'mahanayak/mahanayak_18.png';
        case 'falling':
          return 'mahanayak/mahanayak_24.png';
        case 'down':
          return 'mahanayak/mahanayak_31.png';
        default:
          return 'mahanayak/mahanayak_01.png';
      }
    }

    if (type === 'punk') {
      const f = (n: number) => `punk/punk_${String(n).padStart(2, '0')}.png`;
      switch (state) {
        case 'idle': {
          const seq = [1, 2, 3, 2];
          return f(seq[Math.floor(animTime * 5) % seq.length]);
        }
        case 'walk': {
          const seq = [4, 5, 6, 7, 8, 7, 6, 5];
          return f(seq[Math.floor(animTime * 9) % seq.length]);
        }
        case 'windup':
          return f(9);
        case 'punch': {
          const seq = [9, 10, 11, 12, 13, 14];
          return f(seq[Math.min(seq.length - 1, Math.floor(animTime * 13))]);
        }
        case 'kick':
        case 'sweep': {
          const seq = [15, 16, 17, 18, 19, 20, 21];
          return f(seq[Math.min(seq.length - 1, Math.floor(animTime * 12))]);
        }
        case 'hurt': {
          const seq = [22, 23, 24];
          return f(seq[Math.min(seq.length - 1, Math.floor(animTime * 10))]);
        }
        case 'falling':
          return animTime < 0.18 ? f(25) : f(26);
        case 'down':
          return animTime < 0.25 ? f(27) : f(28);
        default:
          return f(1);
      }
    }

    if (type === 'thug1') {
      // Olive Jacket Enforcer — consistent single actor & shirt across all states
      switch (state) {
        case 'idle':
          return 'exp_29.png';
        case 'walk':
          return 'exp_29.png'; // no stride frames yet: hold the guard (alternating with the wind-up pumped the fists)
        case 'windup':
          return 'exp_06.png';
        case 'punch':
          return animTime < 0.15 ? 'exp_05.png' : 'exp_30.png';
        case 'hurt':
        case 'falling':
          return 'exp_07.png';
        case 'down':
          return dead ? 'enemy_91_dead_sm.png' : 'exp_14.png'; // dead: flat on the road; alive: propped up, about to rise
        default:
          return 'exp_29.png';
      }
    }

    if (type === 'thug2') {
      // Heavyweight Hoodie — 100% photorealistic 4-frame walk + attack + dead from expanded sheet
      switch (state) {
        case 'idle':
          return 'exp_16.png';
        case 'walk': {
          const seq = ['exp_17.png', 'exp_18.png', 'exp_19.png', 'exp_18.png'];
          return seq[Math.floor(animTime * 8) % seq.length];
        }
        case 'windup':
          return 'exp_21.png';
        case 'punch':
          return 'exp_20.png';
        case 'hurt':
        case 'falling':
          return 'exp_11.png';
        case 'down':
          return 'exp_31.png';
        default:
          return 'exp_16.png';
      }
    }

    // thug3: Black Leather Jacket Enforcer — consistent single actor (enemy_07/08/09)
    switch (state) {
      case 'idle':
      case 'windup':
        return 'enemy_07.png';
      case 'walk':
        return 'enemy_07.png'; // no stride frames yet: hold the guard (alternating with the punch pumped the fists)
      case 'punch':
        return 'enemy_08.png';
      case 'hurt':
      case 'falling':
        return 'enemy_07.png';
      case 'down':
        return dead ? 'enemy_91_dead.png' : 'enemy_09.png'; // dead: flat on the road; alive: propped up, about to rise
      default:
        return 'enemy_07.png';
    }
  }
}
