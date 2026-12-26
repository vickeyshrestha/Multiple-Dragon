/**
 * The animated trees: one for the streets (wind_tree.glb: Stages 1-1, 2-1, 2-2, 3-1) and a leaning riverside one with
 * half the polygons for Chitwan (wind_tree_chitwan.glb).
 *
 * Each model sways on some 400 bones. Rather than move those for every tree on every frame, its whole wind loop is
 * recorded once, at load, into a small texture; the vertex shader plays it back from there. All the trees on screen
 * are instances of one bark mesh and one leaf mesh (two draw calls in all), each at its own point of the loop, and
 * the weather sets how fast and how far they swing.
 */
import * as THREE from 'three';

export type TreeKind = 'street' | 'chitwan';
const MODEL_URL: Record<TreeKind, string> = { street: '/assets/models/wind_tree.glb', chitwan: '/assets/models/wind_tree_chitwan.glb' };
/** poses recorded from the loop (blended in between) */
const FRAMES = 24;

export const treeWind = {
  /** how many loops the animation has played */
  uLoop: { value: 0 },
  uWindT: { value: 0 },
  /** ~0.3 sunny breeze .. ~1 rain .. ~1.5 thunder gusts */
  uWind: { value: 0.3 },
  /** +1 blows right, -1 left */
  uWindDir: { value: 1 },
};

/** move the wind on: stronger wind swings the branches faster (never a jump when the weather changes) */
export function blowTrees(dt: number, wind: number, dir: number): void {
  treeWind.uWindT.value += dt;
  treeWind.uLoop.value = (treeWind.uLoop.value + dt * (0.24 + wind * 0.32)) % 1000;
  treeWind.uWind.value = wind;
  treeWind.uWindDir.value = dir;
}

export interface WindTreeModel {
  /** height 1, trunk base at (0,0,0) */
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material; leaves: boolean }>;
  /** the furthest any branch reaches out from the trunk's foot, whichever way the tree is turned (height = 1) */
  reach: number;
  /** half the width of its crown, for shadows and falling leaves */
  crown: number;
}

export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  height: number;
  yaw: number;
  /** 0..1: where in the loop it is, so neighbours never move together */
  phase: number;
  tint: THREE.Color;
}

function windMaterial(map: THREE.Texture | null, leaves: boolean, poses: THREE.DataTexture): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: leaves ? 0.32 : 0, side: leaves ? THREE.DoubleSide : THREE.FrontSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, treeWind, { uPoses: { value: poses } });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform highp sampler2D uPoses;
        uniform float uLoop;
        uniform float uWindT;
        uniform float uWind;
        uniform float uWindDir;
        attribute vec4 aBone; // two bones and their weights
        attribute float aPhase;
        vec3 posed(int row, vec3 p) {
          vec4 v = vec4(p, 1.0);
          int a = int(aBone.x + 0.5) * 3;
          int b = int(aBone.y + 0.5) * 3;
          vec4 r0 = texelFetch(uPoses, ivec2(a, row), 0) * aBone.z + texelFetch(uPoses, ivec2(b, row), 0) * aBone.w;
          vec4 r1 = texelFetch(uPoses, ivec2(a + 1, row), 0) * aBone.z + texelFetch(uPoses, ivec2(b + 1, row), 0) * aBone.w;
          vec4 r2 = texelFetch(uPoses, ivec2(a + 2, row), 0) * aBone.z + texelFetch(uPoses, ivec2(b + 2, row), 0) * aBone.w;
          return vec3(dot(r0, v), dot(r1, v), dot(r2, v));
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `float at = fract(uLoop + aPhase) * ${FRAMES}.0;
        int f0 = int(at) % ${FRAMES};
        int f1 = (f0 + 1) % ${FRAMES};
        vec3 still = posed(${FRAMES}, position);
        vec3 moved = mix(posed(f0, position), posed(f1, position), fract(at));
        // slow gusts roll over the street from tree to tree
        float gust = 0.5 + 0.5 * sin(uWindT * (0.55 + uWind * 0.6) + aPhase * 6.283);
        vec3 transformed = still + (moved - still) * (0.6 + uWind * 0.55 + gust * (0.2 + uWind * 0.35));`
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
        {
          // the whole tree leans with the wind (the trunk stays planted) and the leaf tips tremble
          float h = clamp(transformed.y, 0.0, 1.0);
          float size = length(instanceMatrix[1].xyz);
          mvPosition.x += uWindDir * uWind * (0.03 + gust * 0.045) * h * h * size;
          ${leaves ? 'mvPosition.xy += vec2(sin(uWindT * (6.0 + uWind * 6.0) + position.x * 47.0 + position.y * 31.0), cos(uWindT * (5.0 + uWind * 5.0) + position.z * 43.0 - position.y * 29.0)) * (0.0008 + uWind * 0.0032) * size;' : ''}
        }
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`
      );
  };
  mat.customProgramCacheKey = () => `wind-tree-${leaves}`;
  return mat;
}

/** plays the clip once and writes every bone's matrix (3 x 4 numbers) per pose, plus the average pose as the last row */
function recordPoses(scene: THREE.Object3D, mesh: THREE.SkinnedMesh, clip: THREE.AnimationClip, fit: THREE.Matrix4): THREE.DataTexture {
  const bones = mesh.skeleton.bones;
  const w = bones.length * 3;
  const out = new Float32Array(w * (FRAMES + 1) * 4);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const t0 = Math.min(...clip.tracks.filter((t) => t.times.length > 1).map((t) => t.times[0]));
  const m = new THREE.Matrix4();
  const sum = w * FRAMES * 4;
  for (let f = 0; f < FRAMES; f++) {
    // (a hair short of the end: at exactly the clip's length the mixer starts over)
    mixer.setTime(t0 + ((clip.duration - t0) * f) / FRAMES);
    scene.updateMatrixWorld(true);
    for (let b = 0; b < bones.length; b++) {
      m.multiplyMatrices(bones[b].matrixWorld, mesh.skeleton.boneInverses[b]).multiply(mesh.bindMatrix).premultiply(fit);
      const e = m.elements;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const v = e[c * 4 + r];
          const i = (b * 3 + r) * 4 + c;
          out[f * w * 4 + i] = v;
          out[sum + i] += v / FRAMES;
        }
      }
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
  const tex = new THREE.DataTexture(out, w, FRAMES + 1, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return tex;
}

const models: Partial<Record<TreeKind, WindTreeModel>> = {};
const loading: Partial<Record<TreeKind, Promise<WindTreeModel | null>>> = {};

export function getWindTree(kind: TreeKind): WindTreeModel | null {
  return models[kind] ?? null;
}

export function ensureWindTree(kind: TreeKind): Promise<WindTreeModel | null> {
  return (loading[kind] ??= load(kind).then(
    (m) => (models[kind] = m),
    (err) => {
      console.warn(`[trees] the ${kind} tree failed to load, keeping the built-in ones`, err);
      return null;
    }
  ));
}

async function load(kind: TreeKind): Promise<WindTreeModel> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(MODEL_URL[kind]);
  gltf.scene.updateMatrixWorld(true);
  const skins: THREE.SkinnedMesh[] = [];
  gltf.scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) skins.push(o as THREE.SkinnedMesh);
  });
  const clip = gltf.animations[0];
  if (skins.length < 2 || !clip) throw new Error('no animated tree in the file');

  const posed = skins.map((m) => {
    const n = m.geometry.getAttribute('position').count;
    const p = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) m.localToWorld(m.getVertexPosition(i, v)).toArray(p, i * 3);
    return p;
  });
  const box = new THREE.Box3();
  for (const p of posed) for (let i = 0; i < p.length; i += 3) box.expandByPoint(new THREE.Vector3(p[i], p[i + 1], p[i + 2]));
  // the trunk (the lowest part) stands on the origin
  let tx = 0;
  let tz = 0;
  let tn = 0;
  const h = box.max.y - box.min.y;
  for (const p of posed) {
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 1] > box.min.y + h * 0.04) continue;
      tx += p[i];
      tz += p[i + 2];
      tn++;
    }
  }
  tx /= Math.max(1, tn);
  tz /= Math.max(1, tn);
  const fit = new THREE.Matrix4().makeScale(1 / h, 1 / h, 1 / h).multiply(new THREE.Matrix4().makeTranslation(-tx, -box.min.y, -tz));

  const parts = skins.map((m, k) => {
    const src = m.material as THREE.MeshStandardMaterial;
    const leaves = src.transparent || src.alphaTest > 0;
    const n = m.geometry.getAttribute('position').count;
    const plain = (name: string, size: number) => {
      const a = m.geometry.getAttribute(name);
      const o = new Float32Array(n * size);
      for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) o[i * size + c] = a.getComponent(i, c);
      return o;
    };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(plain('position', 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(plain('uv', 2), 2));
    const normal = plain('normal', 3);
    const shade = new Float32Array(n * 3).fill(1);
    if (leaves) {
      // lit as one round crown, not as hundreds of flat cards
      const v = new THREE.Vector3();
      const crown = new THREE.Box3().setFromArray(posed[k]);
      const mid = crown.getCenter(new THREE.Vector3());
      const size = crown.getSize(new THREE.Vector3());
      for (let i = 0; i < n; i++) {
        v.set(posed[k][i * 3] - tx, (posed[k][i * 3 + 1] - box.min.y - h * 0.45) * 1.1 + h * 0.1, posed[k][i * 3 + 2] - tz).normalize();
        v.toArray(normal, i * 3);
        // darker deep inside the crown and on its underside, bright on the outer tips
        const out = Math.hypot((posed[k][i * 3] - mid.x) / size.x, (posed[k][i * 3 + 1] - mid.y) / size.y, (posed[k][i * 3 + 2] - mid.z) / size.z) * 2;
        const up = (posed[k][i * 3 + 1] - mid.y) / size.y + 0.5;
        shade.fill((0.3 + 0.7 * Math.min(1, out) ** 1.8) * (0.62 + 0.38 * Math.min(1, up * 1.3)), i * 3, i * 3 + 3);
      }
    }
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    const ji = m.geometry.getAttribute('skinIndex');
    const jw = m.geometry.getAttribute('skinWeight');
    const bone = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const order = [0, 1, 2, 3].sort((a, b) => jw.getComponent(i, b) - jw.getComponent(i, a));
      const w0 = jw.getComponent(i, order[0]);
      const w1 = jw.getComponent(i, order[1]);
      bone.set([ji.getComponent(i, order[0]), ji.getComponent(i, order[1]), w0 / (w0 + w1), w1 / (w0 + w1)], i * 4);
    }
    g.setAttribute('aBone', new THREE.BufferAttribute(bone, 4));
    if (m.geometry.index) g.setIndex(Array.from(m.geometry.index.array));
    const map = src.map;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
    }
    return { geometry: g, material: windMaterial(map, leaves, recordPoses(gltf.scene, m, clip, fit)), leaves };
  });
  let reach = 0;
  for (const p of posed) for (let i = 0; i < p.length; i += 3) reach = Math.max(reach, Math.hypot(p[i] - tx, p[i + 2] - tz) / h);
  return { parts, reach: reach + 0.05, crown: (box.max.x - box.min.x) / h / 2 };
}

/** up to `max` trees, drawn together: place the ones on screen with set(), then show(count) */
export class WindTreeBatch {
  readonly meshes: THREE.InstancedMesh[];
  private phase: THREE.InstancedBufferAttribute;
  private tmp = { m: new THREE.Matrix4(), r: new THREE.Matrix4() };

  constructor(m: WindTreeModel, max: number) {
    this.phase = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.phase.setUsage(THREE.DynamicDrawUsage);
    this.meshes = m.parts.map((p) => {
      // (the vertex data is shared; only the per-tree numbers belong to this batch)
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(p.geometry.attributes)) g.setAttribute(k, a);
      g.setIndex(p.geometry.index);
      g.setAttribute('aPhase', this.phase);
      const im = new THREE.InstancedMesh(g, p.material, max);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.count = 0;
      im.userData.leaves = p.leaves;
      return im;
    });
  }

  set(i: number, s: TreeSpot): void {
    const t = this.tmp;
    // half as deep as it is wide: no branch reaches out of the picture toward the viewer
    t.m.makeScale(s.height, s.height, s.height * 0.5).setPosition(s.x, s.y, s.z).multiply(t.r.makeRotationY(s.yaw));
    this.phase.setX(i, s.phase);
    for (const im of this.meshes) {
      im.setMatrixAt(i, t.m);
      im.setColorAt(i, im.userData.leaves ? s.tint : BARK);
    }
  }

  show(count: number): void {
    this.phase.needsUpdate = true;
    for (const im of this.meshes) {
      im.count = count;
      im.visible = count > 0;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const im of this.meshes) {
      im.removeFromParent();
      im.dispose();
    }
  }
}
const BARK = new THREE.Color(0.95, 0.85, 0.75);

/** a few sides of each model, so a row of trees doesn't look stamped */
export const TREE_YAWS: Record<TreeKind, number[]> = { street: [0.35, 1.95, 3.5, 5.1], chitwan: [0.15, 3.0, 5.9, 3.6] };
export const TREE_TINTS = [new THREE.Color(0.92, 1.18, 0.5), new THREE.Color(0.78, 1.08, 0.52), new THREE.Color(1.06, 1.16, 0.46), new THREE.Color(0.84, 1.2, 0.48)];

/** how a tree sits in its picture (height = 1): room above the crown and below the ground line */
export const CELL_TOP = 1.1;
export const CELL_BOTTOM = 0.07;

/** draws trees in a grid of pictures (transparent, seen straight on) with someone else's renderer */
export class TreeStudio {
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera();
  private batch: WindTreeBatch;

  constructor(private m: WindTreeModel, max: number, light: { sky: number; sun: number; amb: number; key: number }) {
    this.batch = new WindTreeBatch(m, max);
    this.scene.add(...this.batch.meshes, new THREE.AmbientLight(light.sky, light.amb));
    const key = new THREE.DirectionalLight(light.sun, light.key);
    key.position.set(320, 620, 520);
    this.scene.add(key);
  }

  /** width / height of one picture */
  get cellAspect(): number {
    return (2 * this.m.reach) / (CELL_TOP + CELL_BOTTOM);
  }

  shoot(renderer: THREE.WebGLRenderer, cols: number, trees: Array<{ yaw: number; phase: number; tint: THREE.Color }>): void {
    const w = 2 * this.m.reach;
    const h = CELL_TOP + CELL_BOTTOM;
    const rows = Math.ceil(trees.length / cols);
    trees.forEach((t, i) => this.batch.set(i, { x: ((i % cols) + 0.5) * w, y: -Math.floor(i / cols) * h - CELL_TOP, z: 0, height: 1, ...t }));
    this.batch.show(trees.length);
    Object.assign(this.cam, { left: 0, right: cols * w, top: 0, bottom: -rows * h, near: 0.1, far: 10 });
    this.cam.position.z = 5;
    this.cam.updateProjectionMatrix();
    renderer.render(this.scene, this.cam);
  }

  dispose(): void {
    this.batch.dispose();
  }
}
