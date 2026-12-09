/**
 * Stage 2-2 3D soldiers (soldier / female soldier / sci-fi soldier, each with a sci-fi gun). The sculpts are static
 * A-pose meshes, so at load time each one gets a procedural skeleton (hips, spine, chest, head, arms, legs) with
 * automatic distance-based skin weights, the gun is parented to the chest and both arms reach it with two-bone IK.
 * A real gait drives the legs (hip / knee / ankle curves from a human walk + run cycle, pelvis twist + list, torso
 * counter-rotation, the stance foot pinned to the ground). Every pose is rendered ONCE into trimmed sprite frames
 * (walk, run, idle breathing, 4 aim angles + recoil, airborne); the stage only blits them, and the WebGL renderer
 * is disposed after baking.
 *
 * Model space: y up (soles at 0), facing +Z, the character's right hand on -X (the side turned to the camera).
 */
import * as THREE from 'three';
import type { Spr } from './contraArt';

interface Joints {
  pelvis: number; spine: number; chest: number; neck: number; top: number;
  sh: [number, number]; el: [number, number]; wr: [number, number]; tip: [number, number];
  hip: [number, number]; knee: number; ank: number; ankX: number; toeZ: number;
}
interface GunDef {
  url: string;
  /** rotation taking the model's barrel to +Z and its top to +Y (null = already) */
  basis: THREE.Matrix4 | null;
  /** barrel length in soldier units (metres) */
  len: number;
  /** hand points: [t along the gun from butt to muzzle, y above the bbox centre] in gun lengths */
  grip: [number, number];
  fore: [number, number];
  muzzleY: number;
  /** rifles sit in the shoulder pocket; pistols are held out at arm's length */
  stock: boolean;
}
interface SoldierDef { url: string; gun: number; j: Joints }

const GUNS: GunDef[] = [
  { url: '/assets/models/stage2_2_gun_rifle.glb', basis: null, len: 0.95, grip: [0.4, -0.06], fore: [0.68, -0.02], muzzleY: 0.03, stock: true },
  {
    url: '/assets/models/stage2_2_gun_blaster.glb',
    // barrel +X -> +Z, grip (+Z) -> down
    basis: new THREE.Matrix4().set(0, -1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 0, 0, 0, 0, 1),
    len: 0.55, grip: [0.32, 0.02], fore: [0.46, 0.0], muzzleY: 0.04, stock: false,
  },
  { url: '/assets/models/stage2_2_gun_heavy.glb', basis: null, len: 0.62, grip: [0.18, -0.2], fore: [0.58, -0.04], muzzleY: 0.12, stock: true },
];

const SOLDIERS: SoldierDef[] = [
  {
    url: '/assets/models/stage2_2_soldier.glb', gun: 0,
    j: { pelvis: 0.98, spine: 1.12, chest: 1.3, neck: 1.5, top: 1.8, sh: [0.18, 1.42], el: [0.36, 1.17], wr: [0.49, 0.99], tip: [0.58, 0.88], hip: [0.1, 0.92], knee: 0.52, ank: 0.11, ankX: 0.13, toeZ: 0.16 },
  },
  {
    url: '/assets/models/stage2_2_soldier_f.glb', gun: 1,
    j: { pelvis: 0.92, spine: 1.04, chest: 1.22, neck: 1.42, top: 1.7, sh: [0.15, 1.34], el: [0.26, 1.1], wr: [0.36, 0.88], tip: [0.42, 0.78], hip: [0.09, 0.86], knee: 0.47, ank: 0.09, ankX: 0.11, toeZ: 0.14 },
  },
  {
    url: '/assets/models/stage2_2_soldier_scifi.glb', gun: 2,
    j: { pelvis: 0.97, spine: 1.15, chest: 1.36, neck: 1.57, top: 1.85, sh: [0.2, 1.47], el: [0.33, 1.2], wr: [0.46, 1.0], tip: [0.55, 0.9], hip: [0.1, 0.93], knee: 0.53, ank: 0.1, ankX: 0.13, toeZ: 0.16 },
  },
];

/** world units per metre (soldiers ~165-175 units tall, like the heroes) */
export const SOLDIER_SCALE = 95;
/** sprite pixels per world unit */
const RES = 1.35;
const YAW = Math.PI / 2 - 0.38;
const ELEV = 0.16;
/** frame box in model units around the feet (gun can reach well forward / overhead) */
const BOX = { l: -0.75, r: 1.35, top: 2.55, bottom: -0.08 };
/** aim frames: local angles (+ = down), straight up to 45 degrees down */
export const SOLDIER_AIMS = [-Math.PI / 2, -Math.PI / 4, 0, Math.PI / 4];

export interface SoldierFrames {
  walk: Spr[];
  run: Spr[];
  idle: Spr[];
  aim: Spr[];
  fire: Spr[];
  air: Spr;
  /** muzzle offsets from the feet in world units (facing right), per aim frame */
  muzzle: Array<{ x: number; y: number }>;
  /** muzzle for walk / run frames */
  moveMuzzle: { x: number; y: number };
  /** world units travelled per gait cycle (stance foot stays planted at this rate) */
  walkCycle: number;
  runCycle: number;
}

const frames: Array<SoldierFrames | null> = [null, null, null];
let started = false;
let bakeSettled = false;
/** baked OR failed (the stage loader stops waiting) */
export function soldierFramesSettled(): boolean {
  return bakeSettled;
}

export function soldierFrames(i: number): SoldierFrames | null {
  return frames[i % frames.length] ?? null;
}

export function ensureSoldierFrames(): void {
  if (started) return;
  started = true;
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const load = async (url: string) => {
      for (let a = 0; a < 4; a++) {
        try {
          return await loader.loadAsync(url);
        } catch (err) {
          if (a === 3) throw err;
          await new Promise((r) => setTimeout(r, 1500 * (a + 1)));
        }
      }
      throw new Error('unreachable');
    };
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setPixelRatio(1);
      for (let i = 0; i < SOLDIERS.length; i++) {
        try {
          const def = SOLDIERS[i];
          const [body, gun] = await Promise.all([load(def.url), load(GUNS[def.gun].url)]);
          frames[i] = bake(renderer, def, body.scene, GUNS[def.gun], gun.scene);
          await new Promise((r) => setTimeout(r, 0));
        } catch (err) {
          console.warn('[soldier3d] failed', i, err);
        }
      }
    } finally {
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
      }
    }
  })()
    .catch(() => undefined)
    .finally(() => {
      bakeSettled = true;
    });
}

// ------------------------------------------------------------------ skinning
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function segDist(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz || 1)));
  const dx = p.x - (a.x + abx * t), dy = p.y - (a.y + aby * t), dz = p.z - (a.z + abz * t);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

interface Rig {
  bones: THREE.Bone[];
  root: THREE.Bone; spine: THREE.Bone; chest: THREE.Bone; neck: THREE.Bone;
  arm: Record<1 | -1, { sh: THREE.Bone; el: THREE.Bone; wr: THREE.Bone; tip: THREE.Bone }>;
  leg: Record<1 | -1, { th: THREE.Bone; kn: THREE.Bone; an: THREE.Bone; toe: THREE.Bone }>;
}

function buildRig(j: Joints): Rig {
  const bones: THREE.Bone[] = [];
  const mk = (parent: THREE.Bone | null, x: number, y: number, z: number) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };
  const root = mk(null, 0, j.pelvis, 0);
  const spine = mk(root, 0, j.spine - j.pelvis, 0);
  const chest = mk(spine, 0, j.chest - j.spine, 0);
  const neck = mk(chest, 0, j.neck - j.chest, 0);
  mk(neck, 0, j.top - j.neck, 0);
  const arm = {} as Rig['arm'];
  const leg = {} as Rig['leg'];
  for (const s of [1, -1] as const) {
    const sh = mk(chest, s * j.sh[0], j.sh[1] - j.chest, 0);
    const el = mk(sh, s * (j.el[0] - j.sh[0]), j.el[1] - j.sh[1], 0.01);
    const wr = mk(el, s * (j.wr[0] - j.el[0]), j.wr[1] - j.el[1], 0.02);
    const tip = mk(wr, s * (j.tip[0] - j.wr[0]), j.tip[1] - j.wr[1], 0.01);
    arm[s] = { sh, el, wr, tip };
    const th = mk(root, s * j.hip[0], j.hip[1] - j.pelvis, 0);
    const kn = mk(th, s * 0.01, j.knee - j.hip[1], 0.01);
    const an = mk(kn, s * (j.ankX - j.hip[0] - 0.01), j.ank - j.knee, -0.03);
    const toe = mk(an, 0, 0.025 - j.ank, j.toeZ + 0.03);
    leg[s] = { th, kn, an, toe };
  }
  return { bones, root, spine, chest, neck, arm, leg };
}

/** distance-weighted skinning with anatomical region gating (arms vs torso, left vs right leg) */
function skinWeights(geo: THREE.BufferGeometry, j: Joints, rig: Rig): void {
  const id = (b: THREE.Bone) => rig.bones.indexOf(b);
  type Seg = { b: number; a: THREE.Vector3; c: THREE.Vector3 };
  const torso: Seg[] = [
    { b: id(rig.root), a: v3(0, j.pelvis - 0.12, 0), c: v3(0, j.spine, 0) },
    { b: id(rig.spine), a: v3(0, j.spine, 0), c: v3(0, j.chest, 0) },
    { b: id(rig.chest), a: v3(0, j.chest, 0), c: v3(0, j.neck - 0.03, 0) },
    { b: id(rig.chest), a: v3(0, j.neck - 0.05, 0), c: v3(j.sh[0] * 0.75, j.sh[1], 0) },
    { b: id(rig.chest), a: v3(0, j.neck - 0.05, 0), c: v3(-j.sh[0] * 0.75, j.sh[1], 0) },
    { b: id(rig.neck), a: v3(0, j.neck, 0), c: v3(0, j.top, 0.02) },
  ];
  const armSegs = (s: 1 | -1): Seg[] => {
    const A = rig.arm[s];
    return [
      { b: id(A.sh), a: v3(s * j.sh[0], j.sh[1], 0), c: v3(s * j.el[0], j.el[1], 0.01) },
      { b: id(A.el), a: v3(s * j.el[0], j.el[1], 0.01), c: v3(s * j.wr[0], j.wr[1], 0.02) },
      { b: id(A.wr), a: v3(s * j.wr[0], j.wr[1], 0.02), c: v3(s * j.tip[0], j.tip[1], 0.03) },
      { b: id(rig.chest), a: v3(s * j.sh[0] * 0.6, j.sh[1] + 0.02, 0), c: v3(s * j.sh[0], j.sh[1], 0) },
    ];
  };
  const legSegs = (s: 1 | -1): Seg[] => {
    const L = rig.leg[s];
    const kx = s * (j.hip[0] + 0.01);
    return [
      { b: id(L.th), a: v3(s * j.hip[0], j.hip[1], 0), c: v3(kx, j.knee, 0.01) },
      { b: id(L.kn), a: v3(kx, j.knee, 0.01), c: v3(s * j.ankX, j.ank, -0.02) },
      { b: id(L.an), a: v3(s * j.ankX, j.ank, -0.02), c: v3(s * j.ankX, 0.03, j.toeZ) },
    ];
  };
  const armS = { 1: armSegs(1), [-1]: armSegs(-1) } as Record<1 | -1, Seg[]>;
  const legS = { 1: legSegs(1), [-1]: legSegs(-1) } as Record<1 | -1, Seg[]>;
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  const p = new THREE.Vector3();
  const cand: Seg[] = [];
  const ws: Array<{ b: number; w: number }> = [];
  const armpitY = j.sh[1] - 0.1;
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i);
    const s: 1 | -1 = p.x >= 0 ? 1 : -1;
    const ax = s * p.x;
    // inner edge of the hanging arm, armpit -> inner wrist
    const k = Math.max(0, Math.min(1, (armpitY - p.y) / Math.max(0.05, armpitY - j.wr[1])));
    const xin = p.y > armpitY ? j.sh[0] - 0.035 : j.sh[0] - 0.02 + (j.wr[0] - 0.09 - (j.sh[0] - 0.02)) * k;
    const armD = p.y < j.tip[1] - 0.12 ? -1 : ax - xin;
    cand.length = 0;
    if (armD > -0.025) cand.push(...armS[s]);
    if (armD < 0.025) {
      cand.push(...torso);
      if (p.y < j.hip[1] + 0.08) {
        if (Math.abs(p.x) < 0.03) cand.push(...legS[1], ...legS[-1]);
        else cand.push(...legS[s]);
      }
    }
    ws.length = 0;
    for (const sg of cand) {
      const d = segDist(p, sg.a, sg.c);
      const w = 1 / Math.pow(d + 0.012, 4);
      const ex = ws.find((q) => q.b === sg.b);
      if (ex) ex.w = Math.max(ex.w, w);
      else ws.push({ b: sg.b, w });
    }
    ws.sort((a, b) => b.w - a.w);
    let tot = 0;
    for (let q = 0; q < 4 && q < ws.length; q++) tot += ws[q].w;
    for (let q = 0; q < 4; q++) {
      si[i * 4 + q] = q < ws.length ? ws[q].b : 0;
      sw[i * 4 + q] = q < ws.length ? ws[q].w / tot : 0;
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

/** de-quantize a glTF geometry into plain float attributes with the node transform baked in */
function floatGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  const src = mesh.geometry;
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = src.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!a) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  if (src.index) g.setIndex(src.index.clone());
  mesh.updateWorldMatrix(true, false);
  const uv = g.getAttribute('uv');
  if (uv) g.deleteAttribute('uv');
  g.applyMatrix4(mesh.matrixWorld);
  if (uv) g.setAttribute('uv', uv);
  return g;
}

// ------------------------------------------------------------------ gait
const per = (p: number, c: number) => ((((p - c) % 1) + 1.5) % 1) - 0.5;
const bump = (p: number, c: number, w: number) => Math.exp(-((per(p, c) / w) ** 2));
const D = Math.PI / 180;
interface Gait { hip: number; knee: number; ankle: number }
function walkLeg(p: number): Gait {
  return {
    hip: (20 * Math.cos(2 * Math.PI * p) + 3) * D,
    knee: (14 * bump(p, 0.1, 0.07) + 60 * bump(p, 0.72, 0.12) + 4) * D,
    ankle: (7 * bump(p, 0, 0.05) + 6 * bump(p, 0.4, 0.1) - 18 * bump(p, 0.6, 0.06) + 5 * bump(p, 0.85, 0.1)) * D,
  };
}
function runLeg(p: number): Gait {
  return {
    hip: (34 * Math.cos(2 * Math.PI * p) + 10) * D,
    knee: (28 * bump(p, 0.12, 0.07) + 102 * bump(p, 0.68, 0.14) + 8) * D,
    ankle: (8 * bump(p, 0, 0.05) - 26 * bump(p, 0.42, 0.07) + 10 * bump(p, 0.8, 0.1)) * D,
  };
}

// ------------------------------------------------------------------ bake
function bake(renderer: THREE.WebGLRenderer, def: SoldierDef, bodyRoot: THREE.Object3D, gd: GunDef, gunRoot: THREE.Object3D): SoldierFrames {
  const j = def.j;
  let srcMesh: THREE.Mesh | null = null;
  bodyRoot.updateMatrixWorld(true);
  bodyRoot.traverse((o) => {
    if (!srcMesh && (o as THREE.Mesh).isMesh) srcMesh = o as THREE.Mesh;
  });
  if (!srcMesh) throw new Error('no mesh');
  const sm = srcMesh as THREE.Mesh;
  const geo = floatGeometry(sm);
  const rig = buildRig(j);
  skinWeights(geo, j, rig);
  const mat = (Array.isArray(sm.material) ? sm.material[0] : sm.material) as THREE.MeshStandardMaterial;
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.add(rig.root);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(rig.bones));

  // gun: normalised so the butt sits at the origin, barrel +Z, bbox centre on y = 0, length gd.len
  gunRoot.updateMatrixWorld(true);
  const gunInner = new THREE.Group();
  gunInner.add(gunRoot);
  if (gd.basis) gunRoot.applyMatrix4(gd.basis);
  gunRoot.updateMatrixWorld(true);
  const gb = new THREE.Box3().setFromObject(gunRoot);
  const glen = gb.max.z - gb.min.z || 1;
  const gk = gd.len / glen;
  gunInner.scale.setScalar(gk);
  gunInner.position.set(-((gb.min.x + gb.max.x) / 2) * gk, -((gb.min.y + gb.max.y) / 2) * gk, -gb.min.z * gk);
  gunRoot.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && 'emissiveIntensity' in m) m.emissiveIntensity = Math.min(m.emissiveIntensity, 1.6);
    (o as THREE.Mesh).frustumCulled = false;
  });
  const gun = new THREE.Group();
  gun.add(gunInner);
  rig.chest.add(gun);
  const gp = (t: number, y: number) => new THREE.Vector3(0, y * gd.len, t * gd.len);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x3b3328, 1.5));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
  sun.position.set(-3, 6, 5);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbfe3ff, 1.3);
  rim.position.set(4, 3, -5);
  scene.add(rim);
  const holder = new THREE.Group();
  holder.add(mesh);
  scene.add(holder);
  const cam = new THREE.OrthographicCamera(BOX.l, BOX.r, BOX.top, BOX.bottom, -50, 50);
  cam.position.set(0, Math.sin(ELEV) * 10, Math.cos(ELEV) * 10);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  const S = SOLDIER_SCALE;
  const wWorld = (BOX.r - BOX.l) * S;
  const hWorld = (BOX.top - BOX.bottom) * S;
  const pw = Math.round(wWorld * RES);
  const ph = Math.round(hWorld * RES);
  renderer.setSize(pw, ph, false);

  // ---- posing helpers
  const tq = new THREE.Quaternion();
  const tv = new THREE.Vector3();
  const aimBone = (b: THREE.Bone, child: THREE.Bone, dirWorld: THREE.Vector3) => {
    (b.parent as THREE.Object3D).getWorldQuaternion(tq);
    const dl = dirWorld.clone().applyQuaternion(tq.invert()).normalize();
    b.quaternion.setFromUnitVectors(child.position.clone().normalize(), dl);
    b.updateMatrixWorld(true);
  };
  const ik = (s: 1 | -1, target: THREE.Vector3, poleChest: THREE.Vector3, handDir: THREE.Vector3) => {
    const A = rig.arm[s];
    const Sp = A.sh.getWorldPosition(new THREE.Vector3());
    const L1 = A.el.position.length();
    const L2 = A.wr.position.length();
    const toT = target.clone().sub(Sp);
    const d = Math.min(Math.max(toT.length(), 0.05), L1 + L2 - 1e-3);
    const dir = toT.normalize();
    const cosA = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
    rig.chest.getWorldQuaternion(tq);
    const pole = poleChest.clone().applyQuaternion(tq);
    const perp = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const elbow = Sp.clone().add(dir.clone().multiplyScalar(L1 * cosA)).add(perp.multiplyScalar(L1 * Math.sqrt(1 - cosA * cosA)));
    aimBone(A.sh, A.el, elbow.clone().sub(Sp));
    const wrist = Sp.clone().add(dir.multiplyScalar(d));
    aimBone(A.el, A.wr, wrist.sub(elbow));
    aimBone(A.wr, A.tip, handDir);
  };
  interface Pose { gait: 'walk' | 'run' | 'stand' | 'air'; p: number; aim: number; recoil: number; breathe: number }
  const pose = (P: Pose) => {
    for (const b of rig.bones) b.quaternion.identity();
    rig.root.position.set(0, j.pelvis, 0);
    let lean = 0.05;
    const p = P.p;
    if (P.gait === 'walk' || P.gait === 'run') {
      const run = P.gait === 'run';
      const legFn = run ? runLeg : walkLeg;
      for (const s of [-1, 1] as const) {
        // the right leg (-X) leads at p = 0
        const g = legFn(s < 0 ? p : (p + 0.5) % 1);
        const L = rig.leg[s];
        L.th.rotation.set(-g.hip, 0, 0);
        L.kn.rotation.set(g.knee, 0, 0);
        L.an.rotation.set(-g.ankle, 0, 0);
      }
      const tw = Math.cos(2 * Math.PI * p) * (run ? 9 : 6) * D;
      rig.root.rotation.set(0, tw, -Math.sin(2 * Math.PI * p) * (run ? 2 : 3) * D, 'YXZ');
      rig.root.position.x = -Math.sin(2 * Math.PI * p) * (run ? 0.01 : 0.018);
      rig.spine.rotation.set(0, -tw * 0.7, Math.sin(2 * Math.PI * p) * 1.5 * D, 'YXZ');
      rig.chest.rotation.set(0, -tw * 0.3, 0, 'YXZ');
      lean = run ? 0.2 : 0.07;
    } else if (P.gait === 'air') {
      for (const s of [-1, 1] as const) {
        const L = rig.leg[s];
        L.th.rotation.set(s < 0 ? -0.9 : -0.35, 0, 0);
        L.kn.rotation.set(s < 0 ? 1.4 : 0.9, 0, 0);
        L.an.rotation.set(0.25, 0, 0);
      }
      lean = 0.12;
    } else {
      // stance: feet a little apart, knees soft, weight shifting with the breath
      for (const s of [-1, 1] as const) {
        const L = rig.leg[s];
        L.th.rotation.set(s < 0 ? -0.12 : 0.1, 0, s * 0.05);
        L.kn.rotation.set(0.12, 0, 0);
        L.an.rotation.set(0.02, 0, 0);
      }
      rig.root.rotation.set(0, 0, Math.sin(P.breathe * Math.PI * 2) * 0.012);
    }
    rig.spine.rotation.x += lean + P.aim * 0.12 - P.recoil * 0.05 + Math.sin(P.breathe * Math.PI * 2) * 0.012;
    rig.chest.rotation.x += P.aim * 0.1;
    rig.neck.rotation.set(P.aim * 0.45 - lean * 0.6, 0, 0);
    mesh.updateMatrixWorld(true);
    // gun: stock in the right shoulder pocket (rifles) or held out front (pistol), pitched to the aim
    const shY = j.sh[1] - j.chest;
    const aim = P.aim - P.recoil * 0.12;
    if (gd.stock) {
      const lift = P.aim < 0 ? -P.aim * 0.06 : 0;
      gun.position.set(-j.sh[0] * 0.55, shY - 0.05 + lift, 0.07 - P.recoil * 0.035);
    } else {
      const reach = 0.42 - P.recoil * 0.05;
      gun.position.set(-j.sh[0] * 0.25, shY - 0.1 - Math.sin(P.aim) * 0.05, 0.05);
      gun.position.add(tv.set(0, -Math.sin(aim) * reach, Math.cos(aim) * reach));
      gun.position.sub(gp(gd.grip[0], gd.grip[1]).applyAxisAngle(tv.set(1, 0, 0), aim));
    }
    gun.rotation.set(aim, 0, 0);
    gun.updateMatrixWorld(true);
    // arms to the gun
    const fwd = new THREE.Vector3(0, 0, 1).transformDirection(gun.matrixWorld);
    const down = new THREE.Vector3(0, -1, 0).transformDirection(gun.matrixWorld);
    const gripW = gun.localToWorld(gp(gd.grip[0], gd.grip[1]));
    const foreW = gun.localToWorld(gp(gd.fore[0], gd.fore[1]));
    const handR = fwd.clone().multiplyScalar(0.45).add(down.clone().multiplyScalar(0.9)).normalize();
    ik(-1, gripW.clone().sub(handR.clone().multiplyScalar(0.05)), new THREE.Vector3(-0.7, -1, -0.35), handR);
    const handL = fwd.clone().multiplyScalar(0.9).add(down.clone().multiplyScalar(0.35)).normalize();
    ik(1, foreW.clone().sub(handL.clone().multiplyScalar(0.05)).add(down.clone().multiplyScalar(0.02)), new THREE.Vector3(0.35, -1, 0.1), handL);
    // pin the lowest sole to the ground (airborne frames keep their lift)
    if (P.gait !== 'air') {
      let minY = Infinity;
      for (const s of [-1, 1] as const) {
        const L = rig.leg[s];
        const heel = L.an.localToWorld(new THREE.Vector3(0, -j.ank + 0.015, -0.05));
        const toe = L.toe.getWorldPosition(new THREE.Vector3());
        minY = Math.min(minY, heel.y, toe.y - 0.02);
      }
      rig.root.position.y -= minY;
      mesh.updateMatrixWorld(true);
    } else {
      rig.root.position.y += 0.05;
      mesh.updateMatrixWorld(true);
    }
  };

  const snap = (): Spr => {
    renderer.render(scene, cam);
    const full = document.createElement('canvas');
    full.width = pw;
    full.height = ph;
    const fg = full.getContext('2d', { willReadFrequently: true });
    if (!fg) return { c: full, ox: -BOX.l * S, oy: BOX.top * S, w: wWorld, h: hWorld };
    fg.drawImage(renderer.domElement, 0, 0);
    // trim to the opaque bounds (keeps memory low with ~33 frames per soldier)
    const d = fg.getImageData(0, 0, pw, ph).data;
    let x0 = pw, y0 = ph, x1 = -1, y1 = -1;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        if (d[(y * pw + x) * 4 + 3] > 6) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return { c: full, ox: -BOX.l * S, oy: BOX.top * S, w: wWorld, h: hWorld };
    x0 = Math.max(0, x0 - 1);
    y0 = Math.max(0, y0 - 1);
    const cw = Math.min(pw, x1 + 2) - x0;
    const chh = Math.min(ph, y1 + 2) - y0;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = chh;
    c.getContext('2d')?.drawImage(full, x0, y0, cw, chh, 0, 0, cw, chh);
    return { c, ox: -BOX.l * S - x0 / RES, oy: BOX.top * S - y0 / RES, w: cw / RES, h: chh / RES };
  };
  const muzzleNow = () => {
    const m = gun.localToWorld(gp(1, gd.muzzleY)).applyMatrix4(cam.matrixWorldInverse);
    return { x: m.x * S, y: -m.y * S };
  };

  // stride length: how far the planted foot slides back (relative to the pelvis) during stance, measured unturned
  const stride = (gait: 'walk' | 'run', stance: number) => {
    holder.rotation.set(0, 0, 0);
    let zmin = Infinity, zmax = -Infinity;
    for (let i = 0; i < 24; i++) {
      pose({ gait, p: i / 24, aim: 0, recoil: 0, breathe: 0 });
      const z = rig.leg[-1].an.getWorldPosition(new THREE.Vector3()).z - rig.root.getWorldPosition(new THREE.Vector3()).z;
      zmin = Math.min(zmin, z);
      zmax = Math.max(zmax, z);
    }
    return ((zmax - zmin) / stance) * S;
  };
  const walkCycle = stride('walk', 0.6);
  const runCycle = stride('run', 0.42);
  holder.rotation.set(0, YAW, 0);

  const walk: Spr[] = [];
  const run: Spr[] = [];
  const idle: Spr[] = [];
  const aimF: Spr[] = [];
  const fire: Spr[] = [];
  const muzzle: Array<{ x: number; y: number }> = [];
  const N = 10;
  for (let i = 0; i < N; i++) {
    pose({ gait: 'walk', p: i / N, aim: 0.05, recoil: 0, breathe: 0 });
    walk.push(snap());
  }
  let moveMuzzle = muzzleNow();
  for (let i = 0; i < N; i++) {
    pose({ gait: 'run', p: i / N, aim: 0.05, recoil: 0, breathe: 0 });
    run.push(snap());
  }
  for (let i = 0; i < 4; i++) {
    pose({ gait: 'stand', p: 0, aim: 0, recoil: 0, breathe: i / 4 });
    idle.push(snap());
  }
  for (const a of SOLDIER_AIMS) {
    pose({ gait: 'stand', p: 0, aim: a, recoil: 0, breathe: 0 });
    aimF.push(snap());
    muzzle.push(muzzleNow());
    pose({ gait: 'stand', p: 0, aim: a, recoil: 1, breathe: 0 });
    fire.push(snap());
  }
  pose({ gait: 'walk', p: 0, aim: 0.05, recoil: 0, breathe: 0 });
  moveMuzzle = muzzleNow();
  pose({ gait: 'air', p: 0, aim: 0.05, recoil: 0, breathe: 0 });
  const air = snap();

  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mm of mats) {
        for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose();
        mm.dispose();
      }
    }
  });
  sm.geometry.dispose();
  return { walk, run, idle, aim: aimF, fire, air, muzzle, moveMuzzle, walkCycle, runCycle };
}
