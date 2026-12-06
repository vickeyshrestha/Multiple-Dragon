/**
 * Stage 3 (Ciya Cafe rooftop) boss art: Vickey in a black tuxedo with a sledgehammer.
 * Frames were chroma-keyed offline from boss_vickey_ciya_walk.png / boss_vickey_ciya_combat.png (green removed, 1 px
 * edge de-spill, each cell cropped to the figure) and shipped at 50 % as public/sprites/vickey_ciya/*.png, so there
 * is zero per-frame keying work. Each frame carries its torso centre and shoe-baseline padding so every pose plants
 * flush on groundY with no sideways slide or vertical jitter when the hammer swings wide / overhead.
 */
export interface CiyaFrame {
  name: string;
  w: number;
  h: number;
  /** torso centre x from the frame's left edge (source px) */
  cx: number;
  /** transparent rows under the shoes (the slam frame's dust ring sits below the feet) */
  pad: number;
}
const WALK: Array<[number, number, number, number]> = [
  [184, 346, 75.0, 1.0], [150, 338, 71.5, 1.0], [154, 350, 79.0, 1.0], [212, 348, 92.0, 1.0],
  [192, 348, 81.5, 0.5], [180, 330, 102.0, 1.0], [160, 349, 76.0, 0.5], [212, 348, 96.5, 1.0],
];
const COMBAT: Array<[number, number, number, number]> = [
  [190, 324, 98.5, 0.5], [179, 331, 101.5, 1.0], [184, 350, 86.0, 1.0], [196, 334, 100.5, 0.5],
  [287, 338, 102.5, 0.5], [218, 362, 120.5, 1.0], [318, 314, 131.5, 14.5], [195, 342, 95.5, 0.5],
];
const mk = (sheet: string, t: Array<[number, number, number, number]>): CiyaFrame[] =>
  t.map(([w, h, cx, pad], i) => ({ name: `vickey_ciya/${sheet}_${i}.png`, w, h, cx, pad }));
export const CIYA_WALK = mk('walk', WALK);
export const CIYA_COMBAT = mk('combat', COMBAT);
/** walk cycle order (frame 6 swaps the hammer onto his shoulder, which would pop mid-stride, so it is skipped) */
export const CIYA_WALK_CYCLE = [0, 1, 2, 3, 4, 5, 7];
/** combat poses, mapped to what the sheet actually shows */
export const CIYA_POSE = {
  guard: 0, // hammer diagonally across the chest
  swingWindup: 3, // cocked back over the shoulder, both hands
  swingActive: 4, // full horizontal swing, arms extended
  slamWindup: 5, // raised high overhead
  slamImpact: 6, // head crashed into the floor (dust)
  recover: 7, // braced low hold after the blow
} as const;
/** world px per source px: standing frames (~347 px) match the old Stage 3 Vickey's ~246 px height */
export const CIYA_SCALE = 246 / 347;
