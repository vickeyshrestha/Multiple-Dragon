/**
 * "Depressed" 3D rhino street bystanders (True Final Stage, opening street only, before the first Quesadilla).
 * The rigged walk-cycle model (public/assets/models/depressed_3d_rhino.glb, meshopt-compressed by gltfpack, textures
 * capped at 512 px) is baked once into 2D frames by modelSprites.ts, with the head drooped for the sad look; walk speed
 * changes (slow stroll 0.55x / steering 0.75x / startled trot 1.9x) are playback-rate changes of the same cycle.
 * Stage 4 (Chitwan) PNG rhinos are a separate system and are not touched.
 */
import * as THREE from 'three';
import { bakeModelSprites, pickFrame, type BakedFrame } from './modelSprites';

export type RhinoAnim = 'walk' | 'stand';

/** one walk cycle baked at WALK_FRAMES; at timeScale 1 it plays at WALK_FPS */
const WALK_FRAMES = 20;
const WALK_FPS = 20;
export const RHINO_DRAW_SCALE = 0.5;
/** head-down droop (radians) while walking / while pausing to stare at the ground */
const DROOP_WALK = 0.14;
const DROOP_STAND = 0.38;

let frames: Record<RhinoAnim, BakedFrame[]> | null = null;
let loading: Promise<boolean> | null = null;

export function rhinoSpritesReady(): boolean {
  return frames !== null;
}

/** walk frame at cycle phase (seconds of animation time at timeScale 1) */
export function getRhinoWalkFrame(phase: number): BakedFrame | null {
  return pickFrame(frames?.walk, phase, WALK_FPS, true);
}

export function getRhinoStandFrame(): BakedFrame | null {
  return frames?.stand[0] ?? null;
}

const tmpQ = new THREE.Quaternion();
const parentQ = new THREE.Quaternion();
const AXIS_Z = new THREE.Vector3(0, 0, 1);
/** Tilt a bone's head end downwards by `rad` in world space (model faces +X, so nose-down = -Z rotation). */
function droopBone(bone: THREE.Object3D | null, rad: number): void {
  if (!bone || !bone.parent) return;
  bone.parent.getWorldQuaternion(parentQ);
  tmpQ.setFromAxisAngle(AXIS_Z, -rad);
  // local' = parentWorld^-1 * delta * parentWorld * local
  const local = bone.quaternion.clone();
  bone.quaternion.copy(parentQ.clone().invert().multiply(tmpQ).multiply(parentQ).multiply(local));
  bone.updateMatrixWorld(true);
}

export function ensureRhinoSprites(): Promise<boolean> {
  if (frames) return Promise.resolve(true);
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (!loading) {
    let neck: THREE.Object3D | null = null;
    let head: THREE.Object3D | null = null;
    loading = bakeModelSprites<RhinoAnim>({
      url: '/assets/models/depressed_3d_rhino.glb',
      clips: {
        walk: { frames: WALK_FRAMES, loop: true },
        stand: { frames: 1, loop: false, holdTime: 0 },
      },
      width: 640,
      height: 360,
      groundRow: 320,
      fitHeightPx: 250,
      yaw: RHINO_YAW,
      pinBone: 'Bip01_Pelvis',
      pose: (model, key) => {
        if (!neck) model.traverse((o) => { if (!neck && o.name.startsWith('Bip01_Neck')) neck = o; });
        if (!head) model.traverse((o) => { if (!head && o.name.startsWith('Bip01_Head')) head = o; });
        const total = key === 'stand' ? DROOP_STAND : DROOP_WALK;
        droopBone(neck, total * 0.55);
        droopBone(head, total * 0.45);
      },
    })
      .then((f) => {
        frames = f;
        return true;
      })
      .catch((err) => {
        console.warn('[rhino] bake failed', err);
        loading = null;
        return false;
      });
  }
  return loading;
}

/** yaw that turns the Sketchfab rhino to face screen-right (+X) */
const RHINO_YAW = 0;

export type StreetRhinoState = 'DEPRESSED_WALK' | 'PAUSE' | 'AVOIDING' | 'FLINCH' | 'STARTLED_FLEE' | 'LEAVING' | 'GORE_WINDUP' | 'GORE_CHARGE';

export interface StreetRhino {
  id: string;
  x: number;
  z: number;
  facing: 1 | -1;
  state: StreetRhinoState;
  timer: number;
  /** walk-cycle phase in animation seconds; advanced by dt * timeScale */
  phase: number;
  timeScale: number;
  hitFlash: number;
  fleeFromX: number;
  fleeDist: number;
  avoidZ: number;
  /** live 3D heading (0 = screen-right, PI = screen-left, +PI/2 = toward the camera), bank and its turn rate */
  yaw?: number;
  roll?: number;
  yawRate?: number;
  /** hero hits taken; the 5th one makes him charge and gore the attacker */
  hits?: number;
  goreTarget?: string;
  goreDone?: boolean;
}
