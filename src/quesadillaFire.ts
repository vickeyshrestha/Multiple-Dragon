/** Quesadilla's fire breath (sprites/quesadilla/breath_fire.png, made by scratch/make_quesadilla_fire.mjs): 14 frames in
 *  a row: 0-2 bursting out, 3-10 burning (a loop), 11-13 breaking away from the mouth. */
export const FIRE_BREATH_TIME = 1.05;
export const FIRE_FRAMES = 14;
export const FIRE_END = 11;
export const FIRE_W = 300;
export const FIRE_H = 210;
/** where a frame's upper left corner goes on the 540 x 340 body picture */
export const FIRE_AT = [402, 51] as const;

/** the frame to show when the attack still lasts `left` seconds */
export function fireBreathFrame(left: number): number {
  const t = FIRE_BREATH_TIME - left;
  if (t < 0.135) return Math.max(0, Math.floor(t / 0.045));
  if (left < 0.165) return Math.min(FIRE_FRAMES - 1, FIRE_END + Math.floor((0.165 - left) / 0.055));
  return 3 + (Math.floor((t - 0.135) * 16) % 8);
}
