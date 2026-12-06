/**
 * Temple Monkey (rhesus macaque) enemy: the rigged 3D model (public/assets/models/temple_monkey.glb, meshopt-compressed
 * by gltfpack) is baked ONCE per session into 2D sprite frames (see modelSprites.ts). The game draws them like any
 * other sprite (depth sorting, real-time silhouette / soft shadows), so any number of monkeys stays at 60 FPS on phones.
 */
import { bakeModelSprites, pickFrame, type BakedFrame } from './modelSprites';

export type MonkeyAnim = 'idle' | 'run' | 'jump' | 'pounce' | 'roar' | 'die';

/** glTF clip, frames to bake, in-game playback fps, loop */
const CLIPS: Record<MonkeyAnim, { clip: string; frames: number; fps: number; loop: boolean; cancelRise?: boolean }> = {
  idle: { clip: 'Idle', frames: 16, fps: 5, loop: true },
  run: { clip: 'Run', frames: 10, fps: 20, loop: true },
  jump: { clip: 'Jump', frames: 14, fps: 18, loop: false, cancelRise: true },
  pounce: { clip: 'Jump2', frames: 14, fps: 18, loop: false, cancelRise: true },
  roar: { clip: 'Roar', frames: 14, fps: 11, loop: false },
  die: { clip: 'Die', frames: 14, fps: 16, loop: false },
};

/** Baked at 230 px per metre (the monkey is ~0.8 m long), drawn in game at MONKEY_DRAW_SCALE. */
export const MONKEY_DRAW_SCALE = 0.58;

let frames: Record<MonkeyAnim, BakedFrame[]> | null = null;
let loading: Promise<boolean> | null = null;

export function monkeySpritesReady(): boolean {
  return frames !== null;
}

export function monkeyAnimInfo(anim: MonkeyAnim): { frames: number; fps: number; loop: boolean } {
  const c = CLIPS[anim];
  return { frames: c.frames, fps: c.fps, loop: c.loop };
}

/** Frame for an animation at time t (seconds since the animation started). */
export function getMonkeyFrame(anim: MonkeyAnim, t: number): BakedFrame | null {
  const info = CLIPS[anim];
  return pickFrame(frames?.[anim], t, info.fps, info.loop);
}

/** Starts (once) loading + baking the monkey sprites. Resolves true when ready. Never throws. */
export function ensureMonkeySprites(): Promise<boolean> {
  if (frames) return Promise.resolve(true);
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (!loading) {
    loading = bakeModelSprites<MonkeyAnim>({
      url: '/assets/models/temple_monkey.glb',
      clips: CLIPS,
      width: 360,
      height: 300,
      groundRow: 250,
      ppm: 230,
      yaw: Math.PI / 2, // Blender's monkey walks along -Y (glTF +Z): turn it to face screen-right
      recentre: false, // keep the anchor between the feet (the tail would pull a bbox centre backwards)
      pinBone: 'macaque_Pelvis_bone',
    })
      .then((f) => {
        frames = f;
        return true;
      })
      .catch((err) => {
        console.warn('[monkey] bake failed', err);
        loading = null;
        return false;
      });
  }
  return loading;
}
