/**
 * The enemy aircraft of both jet stages, live 3D: quadcopter drones (Stage 1-2), Mirage and MiG fighters, Skyraider
 * propeller planes and Apache helicopters. public/assets/models/enemy_squad.glb = five downloads baked by
 * scratch/make_enemy_squad.mjs (1.5k - 11k triangles each, one 0.5 / 1K texture each, soft shading in the vertices).
 *
 * Every kind is a handful of instanced meshes (body, rotors, propellers, engine flames, the blur disc of a spinning
 * rotor), so a sky full of them is about a dozen draw calls. One transparent canvas covers the view; a strip under it
 * holds the same aircraft again in black at a third of the resolution: their shadows on the ground (Stage 1-2).
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { glIdleMs, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

export type SquadKind = 'drone' | 'mirage' | 'mig' | 'skyraider' | 'apache';
export const SQUAD_KINDS: SquadKind[] = ['drone', 'mirage', 'mig', 'skyraider', 'apache'];

export interface SquadItem {
  kind: SquadKind;
  /** screen px */
  x: number;
  y: number;
  /** nose-to-tail length in px */
  size: number;
  /** direction the nose points on the screen (radians, 0 = right, PI/2 = down) */
  heading: number;
  /** + = right wing dips */
  bank: number;
  /** + = nose up */
  pitch: number;
  /** clock of the spinning parts (seconds); it stops when the engine does */
  spin: number;
  /** 0..1: just been hit */
  flash: number;
  /** 0..1 engine flame */
  burn: number;
  /** 1 = as painted; less = scorched black */
  shade?: number;
}

type V3 = [number, number, number];
interface Spinner { part: string; at: V3; axis: 'x' | 'y' | 'z'; speed: number; disc: number }
interface Plan { spinners: Spinner[]; jets: V3[]; jetR: number }
/** pivots in model space: 1 = nose to tail, nose = +Z, up = +Y */
const PLANS: Record<SquadKind, Plan> = {
  drone: {
    spinners: [
      { part: 'prop0', at: [-0.428, 0.285, 0.427], axis: 'y', speed: 31, disc: 0.33 },
      { part: 'prop1', at: [0.428, 0.285, 0.428], axis: 'y', speed: -31, disc: 0.33 },
      { part: 'prop2', at: [0.428, 0.285, -0.427], axis: 'y', speed: 31, disc: 0.33 },
      { part: 'prop3', at: [-0.428, 0.285, -0.428], axis: 'y', speed: -31, disc: 0.33 },
    ],
    jets: [], jetR: 0,
  },
  mirage: { spinners: [], jets: [[0, -0.063, -0.485]], jetR: 0.042 },
  mig: { spinners: [], jets: [[-0.036, -0.06, -0.455], [0.036, -0.06, -0.455]], jetR: 0.03 },
  skyraider: { spinners: [{ part: 'prop', at: [0, 0.031, 0.516], axis: 'z', speed: 27, disc: 0.14 }], jets: [], jetR: 0 },
  apache: {
    spinners: [
      { part: 'rotor', at: [0, 0.128, 0.159], axis: 'y', speed: 15, disc: 0.46 },
      { part: 'tail', at: [0.026, 0.081, -0.433], axis: 'x', speed: 24, disc: 0.085 },
    ],
    jets: [], jetR: 0,
  },
};

const CAP = 64;
let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let canvasW = 0;
let canvasH = 0;
let lastUse = 0;
let idleTimer: number | null = null;

const scene = new THREE.Scene();
const shadowScene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -30000, 30000);
interface Batch { mesh: THREE.InstancedMesh; shadow: THREE.InstancedMesh | null; n: number }
const bodies = new Map<SquadKind, Batch>();
const spins = new Map<string, Batch>();
let discs: Batch | null = null;
let flames: Batch | null = null;
const uTime = { value: 0 };

{
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x6b7a5a, 2.1));
  const sun = new THREE.DirectionalLight(0xfff2d8, 3.1);
  sun.position.set(-6, 7, 9); // from the upper left, like the shadows on the ground say
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fd4ff, 0.9);
  rim.position.set(7, -5, 3);
  scene.add(rim);
}

onCanvasCacheReset(() => releaseSquad());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function squadSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}
export function squadReady(): boolean {
  return loadState === 'ready';
}

function batch(geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean, cap = CAP): Batch {
  const mk = (m: THREE.Material, parent: THREE.Scene) => {
    const mesh = new THREE.InstancedMesh(geo, m, cap);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    parent.add(mesh);
    return mesh;
  };
  return { mesh: mk(mat, scene), shadow: shadow ? mk(black, shadowScene) : null, n: 0 };
}
const black = new THREE.MeshBasicMaterial({ color: 0x03120b, side: THREE.DoubleSide, toneMapped: false });

/** a four-bladed main rotor (the model's own blades are too thin to survive simplifying) */
function rotorGeometry(r: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const box = (w: number, h: number, l: number, off: number, turn: number) => {
    const g = new THREE.BoxGeometry(w, h, l).toNonIndexed();
    g.translate(0, 0, off);
    g.rotateY(turn);
    pos.push(...(g.getAttribute('position').array as Float32Array));
  };
  box(0.035, 0.03, 0.035, 0, 0);
  for (let i = 0; i < 4; i++) box(0.02, 0.005, r, r / 2, (i * Math.PI) / 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function ensureSquadModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync('/assets/models/enemy_squad.glb');
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const src = o as THREE.Mesh;
      if (!src.isMesh) return;
      // ("apache|tail": the loader may tidy the name, the parent keeps it in its data)
      const [kind, part] = String(src.userData.name ?? src.name).split('|') as [SquadKind, string];
      const plan = PLANS[kind];
      if (!plan) return;
      const old = src.material as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshPhongMaterial({ map: old.map, vertexColors: true, side: THREE.DoubleSide, shininess: 38, specular: kind === 'drone' ? 0x333333 : 0x5a6068 });
      if (old.map) old.map.anisotropy = 4;
      const geo = floatGeometry(src.geometry).applyMatrix4(src.matrixWorld);
      if (part === 'body') bodies.set(kind, batch(geo, mat, true));
      else {
        const s = plan.spinners.find((q) => q.part === part);
        if (s) spins.set(`${kind}|${part}`, batch(geo.translate(-s.at[0], -s.at[1], -s.at[2]), mat, true));
      }
    });
    spins.set('apache|rotor', batch(rotorGeometry(0.46), new THREE.MeshPhongMaterial({ color: 0x3a4038, shininess: 20 }), true));
    // the blur of a spinning rotor: a faint disc with sweeping streaks
    const disc = new THREE.ShaderMaterial({
      uniforms: { uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vP;
        void main(){ float r = length(vP); float a = atan(vP.y, vP.x);
          float s = 0.5 + 0.5 * sin(a * 4.0 + uTime * 9.0) * sin(a * 2.0 - uTime * 5.0);
          float e = smoothstep(1.0, 0.94, r) * (0.45 + 0.55 * smoothstep(0.2, 1.0, r));
          gl_FragColor = vec4(vec3(0.82, 0.88, 0.9) * (0.55 + 0.45 * s), e * (0.13 + 0.15 * s)); }`,
    });
    discs = batch(new THREE.CircleGeometry(1, 28), disc, false, CAP * 4);
    // engine flames: a cone from the nozzle (z = 0) back to z = -1
    const cone = new THREE.CylinderGeometry(1, 0.25, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
    const flame = new THREE.ShaderMaterial({
      uniforms: { uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, forceSinglePass: true,
      vertexShader: 'varying float vZ; varying float vF; varying float vS; void main(){ vZ = -position.z; vS = instanceMatrix[3][0]; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(normal.xy, 0.0)); vF = abs(n.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uTime; varying float vZ; varying float vF; varying float vS;
        void main(){ float k = pow(1.0 - vZ, 1.4) * pow(vF, 1.2) * (0.8 + 0.2 * sin(uTime * 45.0 + vS + vZ * 16.0));
          gl_FragColor = vec4(mix(vec3(1.0, 0.95, 0.8), vec3(1.0, 0.38, 0.08), smoothstep(0.0, 0.6, vZ)), k); }`,
    });
    flames = batch(cone, flame, false, CAP * 2);
  })().then(
    () => {
      loadState = bodies.size === SQUAD_KINDS.length ? 'ready' : 'failed';
    },
    (err) => {
      console.warn('[squad] model load failed', err);
      loadState = 'failed';
    }
  );
}

/** quantised attributes as plain floats, so a matrix can be baked into them */
function floatGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const o = new THREE.BufferGeometry();
  o.setIndex(g.getIndex());
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = name === 'color' ? 3 : a.itemSize;
    const f = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) f[i * n + k] = a.getComponent(i, k);
    o.setAttribute(name, new THREE.BufferAttribute(f, n));
  }
  return o;
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) releaseSquad();
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !isTouchDevice(), premultipliedAlpha: true, powerPreference: 'high-performance' });
      watchGlCanvas(renderer.domElement);
    } catch {
      return null;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    canvasW = 0;
    canvasH = 0;
    idleTimer = window.setInterval(() => {
      if (renderer && performance.now() - lastUse > glIdleMs()) releaseSquad();
    }, 1500);
  }
  return renderer;
}

/** Gives its graphics memory back (it is built again if it is drawn again). */
export function releaseSquad(): void {
  if (idleTimer !== null) {
    window.clearInterval(idleTimer);
    idleTimer = null;
  }
  if (renderer) {
    renderer.dispose();
    releaseGlCanvas(renderer.domElement);
    renderer.forceContextLoss();
    renderer = null;
  }
}

export interface SquadFrame {
  /** draws the ground shadows, then (separately) the aircraft */
  shadows(ctx: CanvasRenderingContext2D, alpha: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
}

const tilt = new THREE.Matrix4();
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const m2 = new THREE.Matrix4();
const e0 = new THREE.Euler();
const col = new THREE.Color();
const Z_TO: Record<Spinner['axis'], THREE.Matrix4> = {
  x: new THREE.Matrix4().makeRotationY(Math.PI / 2),
  y: new THREE.Matrix4().makeRotationX(-Math.PI / 2),
  z: new THREE.Matrix4(),
};

/** the aircraft's turn in the world: `top` = seen from above and a little from the bottom of the screen, `side` = from its flank */
function orient(view: 'top' | 'side', it: SquadItem, out: THREE.Matrix4): THREE.Matrix4 {
  if (view === 'top') {
    // model: nose +Z, up +Y -> world: nose along the heading in the screen plane, back toward the lens (+Z)
    tilt.makeRotationX(-0.3);
    out.makeRotationZ(Math.PI / 2 - it.heading); // (world y is up, the screen's is down; nose starts at -Y)
    m1.makeRotationX(Math.PI / 2);
    out.premultiply(tilt).multiply(m1);
  } else {
    // nose to the left, turned a little toward the lens and seen from slightly above
    const left = Math.cos(it.heading) < 0;
    tilt.makeRotationX(0.24);
    out.makeRotationZ(left ? Math.PI - it.heading : -it.heading);
    m1.makeRotationY(left ? -Math.PI / 2 + 0.38 : Math.PI / 2 - 0.38);
    out.premultiply(tilt).multiply(m1);
  }
  e0.set(-it.pitch, 0, it.bank, 'XYZ');
  return out.multiply(m1.makeRotationFromEuler(e0));
}

function put(b: Batch | null | undefined, m: THREE.Matrix4, sm: THREE.Matrix4 | null, c?: THREE.Color): void {
  if (!b || b.n >= b.mesh.instanceMatrix.count) return;
  b.mesh.setMatrixAt(b.n, m);
  if (c) b.mesh.setColorAt(b.n, c);
  if (sm && b.shadow) b.shadow.setMatrixAt(b.n, sm);
  b.n++;
}

/** Draws all of them. `shadow` = how far the shadows fall from their aircraft (px) and how much smaller they are. */
export function renderSquad(view: 'top' | 'side', viewW: number, viewH: number, items: SquadItem[], time: number, shadow?: { dx: number; dy: number; k: number }): SquadFrame | null {
  ensureSquadModel();
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  lastUse = performance.now();
  const ratio = isTouchDevice() ? 0.85 : Math.min(1.5, window.devicePixelRatio || 1);
  const pw = Math.max(64, Math.round(viewW * ratio));
  const ph = Math.max(36, Math.round(viewH * ratio));
  const sw = shadow ? Math.round(viewW * 0.3) : 0;
  const sh = shadow ? Math.round(viewH * 0.3) : 0;
  if (pw !== canvasW || ph + sh !== canvasH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph + sh, false);
    canvasW = pw;
    canvasH = ph + sh;
  }
  uTime.value = time % 1000;
  const all = [...bodies.values(), ...spins.values(), ...(discs ? [discs] : []), ...(flames ? [flames] : [])];
  for (const b of all) b.n = 0;
  items.forEach((it, i) => {
    const plan = PLANS[it.kind];
    // each at a height of its own, so two that cross never cut into each other
    const z = (items.length - i) * 380 - 12000;
    orient(view, it, m0);
    const rot = m0.clone();
    m0.scale(new THREE.Vector3(it.size, it.size, it.size)).setPosition(it.x, -it.y, z);
    let sm: THREE.Matrix4 | null = null;
    if (shadow) {
      const s = it.size * shadow.k;
      sm = rot.scale(new THREE.Vector3(s, s, s)).setPosition(it.x + shadow.dx, -it.y - shadow.dy, z);
    }
    const f = it.flash > 0 ? 1 + 2.6 * it.flash : (it.shade ?? 1);
    col.setRGB(f, f, f);
    put(bodies.get(it.kind), m0, sm, col);
    for (const s of plan.spinners) {
      m1.makeTranslation(s.at[0], s.at[1], s.at[2]);
      const a = it.spin * s.speed;
      if (s.axis === 'x') m2.makeRotationX(a);
      else if (s.axis === 'y') m2.makeRotationY(a);
      else m2.makeRotationZ(a);
      m1.multiply(m2);
      const sp = sm ? new THREE.Matrix4().multiplyMatrices(sm, m1) : null;
      put(spins.get(`${it.kind}|${s.part}`), new THREE.Matrix4().multiplyMatrices(m0, m1), sp, s.part === 'rotor' ? undefined : col);
      if (it.burn > 0) {
        m2.makeTranslation(s.at[0], s.at[1], s.at[2]).multiply(Z_TO[s.axis]).scale(new THREE.Vector3(s.disc, s.disc, s.disc));
        put(discs, m2.premultiply(m0), null);
      }
    }
    if (it.burn > 0)
      for (const j of plan.jets) {
        m2.makeTranslation(j[0], j[1], j[2]).scale(new THREE.Vector3(plan.jetR, plan.jetR, (0.16 + 0.2 * it.burn) * (0.92 + 0.08 * Math.sin(time * 50 + i))));
        put(flames, m2.premultiply(m0), null);
      }
  });
  for (const b of all) {
    for (const q of [b.mesh, b.shadow]) {
      if (!q) continue;
      q.count = b.n;
      q.visible = b.n > 0;
      q.instanceMatrix.needsUpdate = true;
    }
    if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
  }
  camera.right = viewW;
  camera.bottom = -viewH;
  camera.updateProjectionMatrix();
  r.setScissorTest(false);
  r.setViewport(0, 0, canvasW, canvasH);
  r.clear();
  // (the picture on top; measured from the bottom, as the graphics card does)
  r.setScissorTest(true);
  if (shadow) {
    r.setViewport(0, 0, sw, sh);
    r.setScissor(0, 0, sw, sh);
    r.render(shadowScene, camera);
  }
  r.setViewport(0, sh, pw, ph);
  r.setScissor(0, sh, pw, ph);
  r.render(scene, camera);
  const cv = r.domElement;
  return {
    shadows: (ctx, alpha) => {
      if (!shadow) return;
      // twice, the second a touch wider: a soft edge (the same look as the other shadows)
      ctx.save();
      ctx.globalAlpha = alpha * 0.45;
      const o = 2.5;
      ctx.drawImage(cv, 0, ph, sw, sh, -o, -o, viewW + o * 2, viewH + o * 2);
      ctx.globalAlpha = alpha * 0.75;
      ctx.drawImage(cv, 0, ph, sw, sh, 0, 0, viewW, viewH);
      ctx.restore();
    },
    draw: (ctx) => ctx.drawImage(cv, 0, 0, pw, ph, 0, 0, viewW, viewH),
  };
}
