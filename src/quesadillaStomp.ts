/** Quesadilla's earthquake stomp: he raises his foot for a second ("STOMP!"), then it comes down in front of him.
 *  Only the moment it lands hurts, and only on the ground: walk clear, change lane, get behind him or jump. */
export const STOMP_WARNING = 1.0;
/** seconds into the slam when the foot lands, and how long the ground shakes hard enough to hurt */
export const STOMP_LANDS = 0.05;
export const STOMP_HURTS = 0.14;
/** px in front of him / behind him / to either side in depth */
export const STOMP_FRONT = 200;
export const STOMP_BACK = 90;
export const STOMP_DEPTH = 52;
/** a hero this high off the ground is safe */
export const STOMP_JUMP = 18;
/** he needs a moment before the next attack (the others: 0.35): the heroes' chance to hit back */
export const STOMP_REST = 1.0;

/** ahead = how far the hero stands in front of him (negative: behind), dz = depth between them, yOffset = the hero's (up is negative) */
export function stompHits(sinceSlam: number, ahead: number, dz: number, yOffset: number): boolean {
  return (
    sinceSlam >= STOMP_LANDS &&
    sinceSlam <= STOMP_LANDS + STOMP_HURTS &&
    ahead <= STOMP_FRONT &&
    ahead >= -STOMP_BACK &&
    Math.abs(dz) <= STOMP_DEPTH &&
    yOffset > -STOMP_JUMP
  );
}
