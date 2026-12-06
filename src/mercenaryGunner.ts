/**
 * 3D Mercenary Shotgun Villain. public/assets/models/mercenary_gunner.glb (gltfpack: meshopt + simplify 0.45,
 * textures capped at 512 px) has NO animation clips and its rig ships with every bone at identity, so the body is
 * baked in its modelled bind pose (modelSprites restoreBindPose) and motion is procedural in the engine: stride bob +
 * upper-body sway while pacing, recoil kick on the shot, knockback tilt on hits, flat-on-the-ground KO.
 * The shotgun is a separate rigid prop: detached before measuring and placed at hip-fire height per pose.
 */
import * as THREE from 'three';
import { bakeModelSprites, type BakedFrame } from './modelSprites';

export type GunnerPose = 'ready' | 'aim' | 'fire';
/** baked clips: breathing loops for the low-ready and aimed holds, the raise to the shoulder, recoil, walk */
type GunnerClip = 'ready' | 'raise' | 'aim' | 'fire' | 'walk';

export const GUNNER_DRAW_SCALE = 0.46;
const WALK_FRAMES = 10;
const READY_FRAMES = 6;
const RAISE_FRAMES = 6;
const AIM_FRAMES = 6;

let frames: Record<GunnerClip, BakedFrame[]> | null = null;
let loading: Promise<boolean> | null = null;

export function gunnerSpritesReady(): boolean {
  return frames !== null;
}

const pick = (list: BakedFrame[] | undefined, cycles: number): BakedFrame | null => {
  if (!list || list.length === 0) return null;
  const i = Math.floor((((cycles % 1) + 1) % 1) * list.length) % list.length;
  return list[i];
};

/** Static pose (first frame); kept for callers that only need a representative frame. */
export function getGunnerFrame(pose: GunnerPose): BakedFrame | null {
  return frames?.[pose][0] ?? null;
}

/** Stride frame (gun held at low ready) for a walk phase in cycles (any real number). */
export function getGunnerWalkFrame(cycles: number): BakedFrame | null {
  return pick(frames?.walk, cycles);
}

/** Breathing hold: 'ready' (low ready) or 'aim' (shouldered, aimed down the sights); breath in cycles. */
export function getGunnerHoldFrame(pose: 'ready' | 'aim', breathCycles: number): BakedFrame | null {
  return pick(frames?.[pose], breathCycles);
}

/** Raise from low ready (0) to aimed down sights (1). */
export function getGunnerRaiseFrame(k: number): BakedFrame | null {
  const list = frames?.raise;
  if (!list || list.length === 0) return null;
  return list[Math.max(0, Math.min(list.length - 1, Math.round(k * (list.length - 1))))];
}

/**
 * The rig is unusable (identity bones, no clips), so all motion is baked by deforming the body meshes directly:
 * - legs: vertices below the hips rotate about the hip line (near vs far leg split smoothly across the body depth),
 *   with a knee bend on the forward-swinging leg;
 * - arms: the A-pose arms are found from the mesh itself (principal axis of everything well outside the torso) and
 *   re-posed with a two-bone shoulder / elbow solve so both hands sit on the shotgun (low ready ... aimed down sights);
 * - breathing: chest swells a touch and the shoulders / arms / head rise and settle.
 */
interface Arm {
  side: 1 | -1;
  S: THREE.Vector3; // shoulder
  dir: THREE.Vector3; // rest arm axis (shoulder -> hand), unit
  len: number;
  upper: number; // upper-arm length (forearm = len - upper)
}
export interface BodyPose {
  /** walk phase in radians (null = legs at rest) */
  walk: number | null;
  /** hand targets in body-relative units of H (x forward, y up from the feet, z toward the camera); null = rest */
  near: THREE.Vector3 | null;
  far: THREE.Vector3 | null;
  /** -1..1 breath (chest swell + shoulder rise) */
  breath: number;
}
interface BodyDeformer {
  H: number;
  apply(pose: BodyPose): void;
}
function makeBodyDeformer(model: THREE.Object3D, skip: THREE.Object3D | null): BodyDeformer {
  const parts: Array<{ attr: THREE.BufferAttribute; orig: Float32Array; S: Float32Array; inv: THREE.Matrix4; armW: Float32Array; armSide: Int8Array; armT: Float32Array }> = [];
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || o === skip || !m.geometry?.attributes.position) return;
    const src = m.geometry.attributes.position as THREE.BufferAttribute;
    // dequantize (gltfpack stores int16 positions) into a writable float attribute
    const n = src.count;
    const orig = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      orig[i * 3] = src.getX(i);
      orig[i * 3 + 1] = src.getY(i);
      orig[i * 3 + 2] = src.getZ(i);
    }
    const geo = m.geometry.clone();
    const attr = new THREE.BufferAttribute(orig.slice(), 3);
    geo.setAttribute('position', attr);
    m.geometry = geo;
    // positions in "S" space: world orientation (faces +X, +Y up, +Z toward camera), no later translation
    const S = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set(orig[i * 3], orig[i * 3 + 1], orig[i * 3 + 2]).applyMatrix4(m.matrixWorld);
      S[i * 3] = v.x;
      S[i * 3 + 1] = v.y;
      S[i * 3 + 2] = v.z;
      box.expandByPoint(v);
    }
    parts.push({ attr, orig, S, inv: m.matrixWorld.clone().invert(), armW: new Float32Array(n), armSide: new Int8Array(n), armT: new Float32Array(n) });
  });
  const H = Math.max(1e-6, box.max.y - box.min.y);
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const y0 = box.min.y;
  const hipY = y0 + 0.47 * H;
  const kneeY = y0 + 0.25 * H;
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  // ---- find both arms: principal axis of the points clearly outside the torso, per side ----
  const arms: Arm[] = [];
  for (const side of [1, -1] as const) {
    const pts: number[] = [];
    for (const p of parts) {
      for (let i = 0; i < p.S.length; i += 3) {
        if (side * (p.S[i + 2] - cz) > 0.21 * H && p.S[i + 1] > hipY) pts.push(p.S[i], p.S[i + 1], p.S[i + 2]);
      }
    }
    if (pts.length < 30) continue;
    const c = new THREE.Vector3();
    for (let i = 0; i < pts.length; i += 3) c.add(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
    c.multiplyScalar(3 / pts.length);
    // covariance + power iteration
    const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < pts.length; i += 3) {
      const d = [pts[i] - c.x, pts[i + 1] - c.y, pts[i + 2] - c.z];
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) C[r * 3 + q] += d[r] * d[q];
    }
    let d = new THREE.Vector3(0, -1, side);
    for (let it = 0; it < 30; it++) {
      d = new THREE.Vector3(C[0] * d.x + C[1] * d.y + C[2] * d.z, C[3] * d.x + C[4] * d.y + C[5] * d.z, C[6] * d.x + C[7] * d.y + C[8] * d.z).normalize();
    }
    if (d.z * side < 0) d.negate(); // shoulder -> hand points away from the body
    // shoulder: where the axis crosses 0.15 H off the body centre; hand: farthest point along the axis
    const tS = (cz + side * 0.15 * H - c.z) / (Math.abs(d.z) > 1e-4 ? d.z : 1e-4);
    const S0 = c.clone().addScaledVector(d, tS);
    let tMax = 0;
    for (let i = 0; i < pts.length; i += 3) tMax = Math.max(tMax, (pts[i] - S0.x) * d.x + (pts[i + 1] - S0.y) * d.y + (pts[i + 2] - S0.z) * d.z);
    arms.push({ side, S: S0, dir: d, len: tMax, upper: tMax * 0.47 });
  }
  // per-vertex arm membership (rest pose): which arm, how much, and where along it
  for (const p of parts) {
    for (let i = 0, j = 0; i < p.S.length; i += 3, j++) {
      const x = p.S[i];
      const y = p.S[i + 1];
      const z = p.S[i + 2];
      for (const arm of arms) {
        const w = smooth(0.1 * H, 0.165 * H, arm.side * (z - cz)) * smooth(hipY - 0.02 * H, hipY + 0.04 * H, y);
        if (w <= 0) continue;
        p.armW[j] = w;
        p.armSide[j] = arm.side;
        p.armT[j] = (x - arm.S.x) * arm.dir.x + (y - arm.S.y) * arm.dir.y + (z - arm.S.z) * arm.dir.z;
      }
    }
  }

  // two-bone solve -> rotations for the upper arm and forearm
  const solve = (arm: Arm, target: THREE.Vector3) => {
    const a = arm.upper;
    const b = arm.len - arm.upper;
    const T = new THREE.Vector3(cx + target.x * H, y0 + target.y * H, cz + target.z * H);
    const toT = T.clone().sub(arm.S);
    const dist = Math.max(Math.abs(a - b) + 1e-4, Math.min(a + b - 1e-4, toT.length()));
    const u = toT.normalize();
    const cosA = (a * a + dist * dist - b * b) / (2 * a * dist);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    // elbow hangs down and a little out to the side / back
    const pole = new THREE.Vector3(-0.25, -1, arm.side * 0.55);
    const pp = pole.addScaledVector(u, -pole.dot(u)).normalize();
    const E = arm.S.clone().addScaledVector(u, a * cosA).addScaledVector(pp, a * sinA);
    const Hd = arm.S.clone().addScaledVector(u, dist);
    const qU = new THREE.Quaternion().setFromUnitVectors(arm.dir, E.clone().sub(arm.S).normalize());
    const qF = new THREE.Quaternion().setFromUnitVectors(arm.dir, Hd.clone().sub(E).normalize());
    const E0 = arm.S.clone().addScaledVector(arm.dir, a);
    return { qU, qF, E, E0 };
  };

  const v = new THREE.Vector3();
  const vu = new THREE.Vector3();
  const vf = new THREE.Vector3();
  return {
    H,
    apply(pose) {
      const sols = new Map<number, ReturnType<typeof solve>>();
      for (const arm of arms) {
        const t = arm.side > 0 ? pose.near : pose.far;
        if (t) sols.set(arm.side, solve(arm, t));
      }
      const rise = 0.006 * H * pose.breath;
      const swell = 0.016 * pose.breath;
      const walk = pose.walk;
      for (const p of parts) {
        const arr = p.attr.array as Float32Array;
        for (let i = 0, j = 0; i < p.orig.length; i += 3, j++) {
          let x = p.S[i];
          let y = p.S[i + 1];
          let z = p.S[i + 2];
          const aw = p.armW[j];
          // legs (never the hands that hang down near the hips)
          if (walk !== null) {
            const w = smooth(hipY + 0.05 * H, hipY - 0.07 * H, y) * (1 - aw);
            if (w > 0) {
              const A = 0.4; // hip swing (rad)
              const near = A * Math.sin(walk);
              const far = -near;
              const kneeNear = 0.55 * Math.max(0, Math.cos(walk));
              const kneeFar = 0.55 * Math.max(0, -Math.cos(walk));
              const s = smooth(cz - 0.05 * H, cz + 0.05 * H, z); // 0 = far leg, 1 = near leg
              const kb = (kneeFar + (kneeNear - kneeFar) * s) * smooth(kneeY + 0.03 * H, kneeY - 0.05 * H, y);
              if (kb > 0) {
                const dx = x - cx;
                const dy = y - kneeY;
                const c = Math.cos(-kb);
                const sn = Math.sin(-kb);
                x = cx + dx * c - dy * sn;
                y = kneeY + dx * sn + dy * c;
              }
              const ang = (far + (near - far) * s) * w;
              const dx = x - cx;
              const dy = y - hipY;
              const c = Math.cos(ang);
              const sn = Math.sin(ang);
              x = cx + dx * c - dy * sn;
              y = hipY + dx * sn + dy * c;
            }
          }
          // arms
          if (aw > 0) {
            const sol = sols.get(p.armSide[j]);
            const arm = p.armSide[j] > 0 ? arms.find((r) => r.side > 0) : arms.find((r) => r.side < 0);
            if (sol && arm) {
              v.set(x, y, z);
              vu.copy(v).sub(arm.S).applyQuaternion(sol.qU).add(arm.S);
              vf.copy(v).sub(sol.E0).applyQuaternion(sol.qF).add(sol.E);
              const fw = smooth(arm.upper - 0.05 * H, arm.upper + 0.05 * H, p.armT[j]);
              const nx = vu.x + (vf.x - vu.x) * fw;
              const ny = vu.y + (vf.y - vu.y) * fw;
              const nz = vu.z + (vf.z - vu.z) * fw;
              x += (nx - x) * aw;
              y += (ny - y) * aw;
              z += (nz - z) * aw;
            }
          }
          // breathing: chest swells, everything above the waist rises a touch
          if (pose.breath !== 0) {
            const up = smooth(y0 + 0.5 * H, y0 + 0.78 * H, p.S[i + 1]);
            const chest = up * (1 - smooth(y0 + 0.8 * H, y0 + 0.88 * H, p.S[i + 1])) * (1 - aw);
            x += (x - cx) * swell * chest;
            z += (z - cz) * swell * 0.6 * chest;
            y += rise * up * (1 - aw); // arms follow the breath through their hand targets
          }
          v.set(x, y, z).applyMatrix4(p.inv);
          arr[i] = v.x;
          arr[i + 1] = v.y;
          arr[i + 2] = v.z;
        }
        p.attr.needsUpdate = true;
      }
    },
  };
}

/** muzzle position relative to the ground anchor, in bake px (facing right); the engine scales it */
export const GUNNER_MUZZLE = { x: 0, y: 0 };

export function ensureGunnerSprites(): Promise<boolean> {
  if (frames) return Promise.resolve(true);
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (!loading) {
    let gun: THREE.Object3D | null = null;
    const gunQ = new THREE.Quaternion();
    const gunS = new THREE.Vector3();
    let gunLen = 1;
    let bodyH = 1;
    let scene: THREE.Scene | null = null;
    const FIT_PX = 400;
    let body: BodyDeformer | null = null;
    // hold poses (units of body height; x forward from the body centre, y up from the feet, z toward the camera):
    // trigger-hand grip point and barrel angle (rad, + = muzzle up). The support hand is derived from the gun.
    const READY = { hand: new THREE.Vector3(0.075, 0.555, 0.1), barrel: -0.36, gunZ: 0.1 };
    const AIM = { hand: new THREE.Vector3(0.16, 0.772, 0.075), barrel: 0, gunZ: 0.075 };
    const GRIP_AT = 0.3; // trigger grip along the gun from the butt (0) to the muzzle (1)
    const FORE_AT = 0.62; // pump / fore-end
    const ease = (t: number) => t * t * (3 - 2 * t);
    loading = bakeModelSprites<GunnerClip>({
      url: '/assets/models/mercenary_gunner.glb',
      clips: {
        ready: { frames: READY_FRAMES, loop: true },
        raise: { frames: RAISE_FRAMES, loop: false },
        aim: { frames: AIM_FRAMES, loop: true },
        fire: { frames: 1, loop: false },
        walk: { frames: WALK_FRAMES, loop: true },
      },
      width: 460,
      height: 470,
      groundRow: 450,
      fitHeightPx: FIT_PX,
      yaw: Math.PI / 2,
      restoreBindPose: true,
      prepare: (model, sc) => {
        scene = sc;
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          const matName = mesh.isMesh ? ((Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name ?? '') : '';
          if (!gun && mesh.isMesh && (/gun/i.test(matName) || /gun/i.test(o.name))) gun = o;
        });
        if (gun) {
          const g = gun as THREE.Mesh;
          g.updateMatrixWorld(true);
          g.getWorldQuaternion(gunQ);
          g.getWorldScale(gunS);
          const gb = new THREE.Box3().setFromObject(g, true);
          const sz = gb.getSize(new THREE.Vector3());
          gunLen = Math.max(sz.x, sz.y, sz.z);
          g.parent?.remove(g);
          // gunmetal + walnut look instead of the flat untextured beige
          const mat = g.material as THREE.MeshStandardMaterial;
          if (mat?.color) {
            mat.color.setHex(0x55504a);
            mat.metalness = 0.55;
            mat.roughness = 0.42;
          }
        }
        const bb = new THREE.Box3().setFromObject(model, true);
        bodyH = bb.max.y - bb.min.y;
        body = makeBodyDeformer(model, gun);
      },
      pose: (_model, clip, k) => {
        // clip -> hold blend (0 low ready .. 1 aimed), breath, recoil
        let blend = 0;
        let breath = 0;
        let kick = 0;
        let walk: number | null = null;
        if (clip === 'walk') walk = (k / WALK_FRAMES) * Math.PI * 2;
        else if (clip === 'ready') breath = Math.sin((k / READY_FRAMES) * Math.PI * 2);
        else if (clip === 'raise') blend = ease(k / (RAISE_FRAMES - 1));
        else if (clip === 'aim') {
          blend = 1;
          breath = 0.45 * Math.sin((k / AIM_FRAMES) * Math.PI * 2); // shallow breath while holding the sights
        } else if (clip === 'fire') {
          blend = 1;
          kick = 1;
        }
        const L = gunLen / Math.max(1e-6, bodyH); // gun length in body heights
        const rise = 0.006 * breath;
        const barrel = READY.barrel + (AIM.barrel - READY.barrel) * blend + kick * 0.13;
        const hand = READY.hand.clone().lerp(AIM.hand, blend);
        hand.x -= kick * 0.035; // recoil shoves the shoulder back
        hand.y += kick * 0.012 + rise;
        const gunZ = READY.gunZ + (AIM.gunZ - READY.gunZ) * blend;
        const axis = new THREE.Vector3(Math.cos(barrel), Math.sin(barrel), 0);
        // support hand under the pump: along the barrel from the grip, reaching across the body
        const support = hand.clone().addScaledVector(axis, (FORE_AT - GRIP_AT) * L);
        support.y -= 0.004 + 0.034 * blend; // cradles the pump from below once the gun is shouldered
        support.z = gunZ - 0.03;
        body?.apply({ walk, near: hand, far: support, breath });
        if (!gun || !scene) return;
        const g = gun as THREE.Mesh;
        if (!g.parent) scene.add(g);
        // the prop already points +X after the yaw but sags ~14 deg muzzle-down: level it (+0.25), then the barrel angle
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.25 + barrel);
        q.multiply(gunQ);
        g.quaternion.copy(q);
        g.scale.copy(gunS);
        // gun centre: from the grip, half a gun minus the grip offset along the barrel; sits just above the hand
        const centre = hand.clone().addScaledVector(axis, (0.5 - GRIP_AT) * L);
        centre.y += 0.022 - 0.06 * blend; // the box centre sits above the grip once the gun is level
        g.position.set(0, 0, 0);
        g.updateMatrixWorld(true);
        const c = new THREE.Box3().setFromObject(g, true).getCenter(new THREE.Vector3());
        g.position.set(centre.x * bodyH - c.x, centre.y * bodyH - c.y, gunZ * bodyH - c.z);
        g.updateMatrixWorld(true);
        if (clip === 'aim' && k === 0) {
          // muzzle = front end of the placed barrel (top of the box at the front)
          const ppm = FIT_PX / bodyH;
          const gb = new THREE.Box3().setFromObject(g, true);
          GUNNER_MUZZLE.x = gb.max.x * ppm;
          GUNNER_MUZZLE.y = -(gb.max.y - 0.012 * bodyH) * ppm;
        }
      },
    })
      .then((f) => {
        frames = f;
        return true;
      })
      .catch((err) => {
        console.warn('[gunner] bake failed', err);
        loading = null;
        return false;
      });
  }
  return loading;
}

/** debug: every baked clip */
export function __debugFrames(): Record<string, BakedFrame[]> {
  return (frames ?? {}) as Record<string, BakedFrame[]>;
}
