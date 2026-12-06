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

export const GUNNER_DRAW_SCALE = 0.46;

let frames: Record<GunnerPose, BakedFrame[]> | null = null;
let loading: Promise<boolean> | null = null;

export function gunnerSpritesReady(): boolean {
  return frames !== null;
}

export function getGunnerFrame(pose: GunnerPose): BakedFrame | null {
  return frames?.[pose][0] ?? null;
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
    loading = bakeModelSprites<GunnerPose>({
      url: '/assets/models/mercenary_gunner.glb',
      clips: {
        ready: { frames: 1, loop: false },
        aim: { frames: 1, loop: false },
        fire: { frames: 1, loop: false },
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
      },
      pose: (_model, key) => {
        if (!gun || !scene) return;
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
