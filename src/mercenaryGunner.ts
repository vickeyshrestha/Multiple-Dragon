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
type GunnerClip = GunnerPose | 'walk';

export const GUNNER_DRAW_SCALE = 0.46;
const WALK_FRAMES = 10;

let frames: Record<GunnerClip, BakedFrame[]> | null = null;
let loading: Promise<boolean> | null = null;

export function gunnerSpritesReady(): boolean {
  return frames !== null;
}

export function getGunnerFrame(pose: GunnerPose): BakedFrame | null {
  return frames?.[pose][0] ?? null;
}

/** Stride frame (gun held at the hip) for a walk phase in cycles (any real number). */
export function getGunnerWalkFrame(cycles: number): BakedFrame | null {
  const list = frames?.walk;
  if (!list || list.length === 0) return null;
  const i = Math.floor((((cycles % 1) + 1) % 1) * list.length) % list.length;
  return list[i];
}

/**
 * The rig is unusable (identity bones, no clips), so the walk is baked by deforming the body meshes directly: leg
 * vertices below the hips rotate about the hip line (near leg vs far leg split smoothly across the body depth, so the
 * coat never tears), with a knee bend on the forward-swinging leg.
 */
interface LegDeformer {
  apply(phase: number | null): void;
}
function makeLegDeformer(model: THREE.Object3D, skip: THREE.Object3D | null): LegDeformer {
  const parts: Array<{ attr: THREE.BufferAttribute; orig: Float32Array; S: Float32Array; inv: THREE.Matrix4 }> = [];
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
    parts.push({ attr, orig, S, inv: m.matrixWorld.clone().invert() });
  });
  const H = Math.max(1e-6, box.max.y - box.min.y);
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const hipY = box.min.y + 0.47 * H;
  const kneeY = box.min.y + 0.25 * H;
  const v = new THREE.Vector3();
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  return {
    apply(phase) {
      for (const p of parts) {
        const arr = p.attr.array as Float32Array;
        if (phase === null) {
          arr.set(p.orig);
          p.attr.needsUpdate = true;
          continue;
        }
        const A = 0.4; // hip swing (rad)
        const near = A * Math.sin(phase);
        const far = -near;
        // knee flex on whichever leg is swinging forward (foot lifts clear of the ground)
        const kneeNear = 0.55 * Math.max(0, Math.cos(phase));
        const kneeFar = 0.55 * Math.max(0, -Math.cos(phase));
        for (let i = 0; i < p.orig.length; i += 3) {
          let x = p.S[i];
          let y = p.S[i + 1];
          const z = p.S[i + 2];
          const w = smooth(hipY + 0.05 * H, hipY - 0.07 * H, y); // 1 on the legs, 0 on the torso
          if (w <= 0) {
            arr[i] = p.orig[i];
            arr[i + 1] = p.orig[i + 1];
            arr[i + 2] = p.orig[i + 2];
            continue;
          }
          const s = smooth(cz - 0.05 * H, cz + 0.05 * H, z); // 0 = far leg, 1 = near leg
          // knee bend first (lower leg about the knee, heel goes back), then the whole leg about the hip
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
          v.set(cx + dx * c - dy * sn, hipY + dx * sn + dy * c, z).applyMatrix4(p.inv);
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
    let legs: LegDeformer | null = null;
    loading = bakeModelSprites<GunnerClip>({
      url: '/assets/models/mercenary_gunner.glb',
      clips: {
        ready: { frames: 1, loop: false },
        aim: { frames: 1, loop: false },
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
        legs = makeLegDeformer(model, gun);
      },
      pose: (_model, clip, k) => {
        legs?.apply(clip === 'walk' ? (k / WALK_FRAMES) * Math.PI * 2 : null);
        if (!gun || !scene) return;
        const key: GunnerPose = clip === 'walk' ? 'ready' : clip;
        const g = gun as THREE.Mesh;
        if (!g.parent) scene.add(g);
        // the prop already points +X after the yaw but sags ~14 deg muzzle-down: level it, then tilt for the pose
        const tilt = 0.25 + (key === 'ready' ? -0.45 : key === 'fire' ? 0.28 : 0);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt);
        q.multiply(gunQ);
        g.quaternion.copy(q);
        g.scale.copy(gunS);
        // place the gun's centre so the grip sits at the near hip (hip-fire stance), barrel out in front
        const back = key === 'fire' ? 0.04 * bodyH : 0;
        const hipY = (key === 'ready' ? 0.47 : 0.53) * bodyH;
        g.position.set(0.03 * bodyH + gunLen * 0.3 - back, hipY, 0.11 * bodyH);
        g.updateMatrixWorld(true);
        // centre the actual bounding box on that point (the mesh origin is not at its centre)
        const c = new THREE.Box3().setFromObject(g, true).getCenter(new THREE.Vector3());
        g.position.x += 0.03 * bodyH + gunLen * 0.3 - back - c.x;
        g.position.y += hipY - c.y;
        g.position.z += 0.11 * bodyH - c.z;
        g.updateMatrixWorld(true);
        if (key === 'aim') {
          const ppm = FIT_PX / bodyH;
          GUNNER_MUZZLE.x = (0.03 * bodyH + gunLen * 0.8) * ppm;
          GUNNER_MUZZLE.y = -hipY * ppm - 6;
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
