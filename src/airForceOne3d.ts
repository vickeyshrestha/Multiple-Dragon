/**
 * Stage 1-2: Air Force One cruises by underneath the fight - live 3D, from the bottom of the screen to the top in 40 s.
 * public/assets/models/air_force_one(_lite).glb = baked by scratch/make_enemy_squad.mjs (14.9k triangles, one texture).
 *
 * It sways through slow turns, climbs a little toward the lens and sinks away again. Vapour streams from its four
 * engines and wing tips, its lights blink, cloud banks slide by below it and thin ones over it, and its shadow
 * follows on the jungle. Everything soft is one instanced mesh of puffs; the shadow is a strip under the picture.
 */
import * as THREE from 'three';
import { isTouchDevice, useFullModels } from './graphicsSettings';
import { glIdleMs, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

/** seconds from the nose coming in at the bottom to the tail leaving at the top */
export const FLYBY_TIME = 40;
const FOV = 30;
const TAN = Math.tan((FOV * Math.PI) / 360);
const TAU = Math.PI * 2;
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
type V3 = [number, number, number];
/** model space: 1 = nose to tail, nose = +Z, up = +Y */
const ENGINES: V3[] = [[-0.283, -0.08, -0.06], [-0.163, -0.09, 0.06], [0.163, -0.09, 0.06], [0.283, -0.08, -0.06]];
const TIPS: V3[] = [[0.455, 0.015, -0.24], [-0.455, 0.015, -0.24]];

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let canvasW = 0;
let canvasH = 0;
let lastUse = 0;
let idleTimer: number | null = null;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 20);
const plane = new THREE.Group();
scene.add(plane);
const fog = new THREE.Fog(0xa9c0b0, 1, 6);
scene.fog = fog;
const black = new THREE.MeshBasicMaterial({ color: 0x03120b, side: THREE.DoubleSide, toneMapped: false, fog: false });
{
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x7a9a78, 1.9));
  const sun = new THREE.DirectionalLight(0xfff0d2, 3);
  sun.position.set(-6, 6, 9);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fd4ff, 1.1);
  rim.position.set(8, -4, 2);
  scene.add(rim);
}

const MAX = 420;
const aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
const aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
const aKind = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
const puffGeo = new THREE.InstancedBufferGeometry();
puffGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
puffGeo.setIndex([0, 1, 2, 0, 2, 3]);
puffGeo.setAttribute('aPos', aPos);
puffGeo.setAttribute('aCol', aCol);
puffGeo.setAttribute('aKind', aKind);
/** soft puffs facing the lens; aKind = (seed, 1 = pure light) */
const puffs = new THREE.Mesh(
  puffGeo,
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 aPos; attribute vec4 aCol; attribute vec2 aKind; varying vec2 vP; varying vec4 vC; varying vec2 vK;
      void main(){ vP = position.xy; vC = aCol; vK = aKind; vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0); mv.xy += position.xy * aPos.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vP; varying vec4 vC; varying vec2 vK;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float r = length(vP); if (r > 1.0) discard; float a = (1.0 - r) * (1.0 - r) * (1.0 + 2.0 * r);
        if (vK.y < 0.5) a *= 0.45 + 0.8 * n(vP * 2.4 + vK.x * 17.0) * (0.6 + 0.4 * n(vP * 6.0 + vK.x * 5.0));
        a = clamp(a * vC.a, 0.0, 1.0); gl_FragColor = vec4(vC.rgb * a, a * (1.0 - vK.y)); }`,
  })
);
puffs.frustumCulled = false;
puffs.renderOrder = 5;
scene.add(puffs);

onCanvasCacheReset(() => releaseAirForceOne());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function airForceOneSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function ensureAirForceOne(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(useFullModels() ? '/assets/models/air_force_one.glb' : '/assets/models/air_force_one_lite.glb');
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      const map = (mesh.material as THREE.MeshStandardMaterial).map;
      if (map) map.anisotropy = 8;
      mesh.material = new THREE.MeshPhongMaterial({ map, vertexColors: true, side: THREE.DoubleSide, shininess: 70, specular: 0x8a8f96 });
    });
    plane.add(gltf.scene);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[air force one] model load failed', err);
      loadState = 'failed';
    }
  );
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) releaseAirForceOne();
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
    renderer.toneMappingExposure = 1.1;
    canvasW = 0;
    canvasH = 0;
    idleTimer = window.setInterval(() => {
      if (renderer && performance.now() - lastUse > glIdleMs()) releaseAirForceOne();
    }, 1500);
  }
  return renderer;
}

/** Gives its graphics memory back once it has flown past. */
export function releaseAirForceOne(): void {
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

interface Vapour { x: number; y: number; z: number; vx: number; t: number; life: number; r0: number; r1: number; a: number; seed: number }
interface Bank { x: number; y: number; z: number; r: number; a: number; seed: number }

export class AirForceOneFlyby {
  on = false;
  t = 0;
  private vapour: Vapour[] = [];
  private banks: Bank[] = [];
  private emitT = 0;
  private tipT = 0;

  start(): void {
    this.on = true;
    this.t = 0;
    this.vapour = [];
    this.banks = [];
    // cloud banks: heaps of puffs, most below the aircraft, some thin ones above it
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const heaps = isTouchDevice() ? 9 : 14;
    for (let i = 0; i < heaps; i++) {
      const over = i % 4 === 3;
      const cx = (rnd() - 0.5) * 2.6;
      const cy = (i / heaps) * 3.4;
      const z = over ? 0.3 + rnd() * 0.25 : -0.35 - rnd() * 0.5;
      for (let j = 0; j < 6; j++)
        this.banks.push({ x: cx + (rnd() - 0.5) * 0.62, y: cy + (rnd() - 0.5) * 0.24, z: z + (rnd() - 0.5) * 0.08, r: 0.12 + rnd() * 0.18, a: over ? 0.2 : 0.42, seed: rnd() });
    }
  }

  /** still to come: keep what the stage loader prepared (it is dropped when idle otherwise) */
  keepReady(): void {
    lastUse = performance.now();
  }

  stop(): void {
    if (!this.on) return;
    this.on = false;
    releaseAirForceOne();
  }

  update(dt: number): void {
    if (!this.on) return;
    this.t += dt;
    for (const v of this.vapour) {
      v.t += dt;
      v.y -= 0.3 * dt;
      v.x += v.vx * dt;
    }
    this.vapour = this.vapour.filter((v) => v.t < v.life);
    for (const b of this.banks) b.y -= (0.17 + b.z * 0.12) * dt;
    this.emitT -= dt;
    this.tipT -= dt;
    if (this.t > FLYBY_TIME + 0.4) this.stop();
  }

  private length(W: number, H: number): number {
    return Math.min(H * 0.86, W * 0.8);
  }

  /** where it is: screen px of its middle, height (+ = nearer the lens), and how it is leaning */
  pose(W: number, H: number): { x: number; y: number; z: number; f: number; bank: number; yaw: number; pitch: number } {
    const k = Math.max(0, Math.min(1, this.t / FLYBY_TIME));
    const L = this.length(W, H);
    const D = H / L / (2 * TAN);
    // rises toward the lens to the middle of its flight, then sinks away
    const z = D * (0.2 * Math.sin(k * Math.PI) - 0.13 * smooth(0.6, 1, k) - 0.05);
    const f = D / (D - z);
    const half0 = (L / 2) * (D / (D + 0.05 * D));
    const half1 = (L / 2) * (D / (D + 0.18 * D));
    const y = H + half0 + (-half1 - (H + half0)) * k;
    // slow S-turns: it leans first and slides after
    const w = k * TAU * 1.35;
    return { x: W * (0.5 + 0.1 * Math.sin(w)), y, z, f, bank: 0.3 * Math.cos(w + 0.35) * smooth(0, 0.08, k), yaw: -0.13 * Math.cos(w), pitch: 0.05 * Math.sin(k * TAU * 2) };
  }

  /** draws its shadow on the ground, then the aircraft with its clouds and trails */
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, shadow: { dx: number; dy: number }): void {
    if (!this.on) return;
    ensureAirForceOne();
    if (loadState !== 'ready') return;
    const r = getRenderer();
    if (!r) return;
    lastUse = performance.now();
    const touch = isTouchDevice();
    const ratio = touch ? 0.75 : Math.min(1.5, window.devicePixelRatio || 1);
    const pw = Math.max(64, Math.round(W * ratio));
    const ph = Math.max(36, Math.round(H * ratio));
    const sw = Math.round(W * 0.25);
    const sh = Math.round(H * 0.25);
    if (pw !== canvasW || ph + sh !== canvasH) {
      r.setPixelRatio(1);
      r.setSize(pw, ph + sh, false);
      canvasW = pw;
      canvasH = ph + sh;
    }
    const L = this.length(W, H);
    const D = H / L / (2 * TAN);
    const p = this.pose(W, H);
    plane.position.set((p.x - W / 2) / L / p.f, -(p.y - H / 2) / L / p.f, p.z);
    // nose up the screen, back toward the lens, seen a little from behind; then its own lean
    plane.matrixAutoUpdate = false;
    plane.matrix
      .makeRotationX(-0.3)
      .multiply(M.makeRotationZ(Math.PI + p.yaw))
      .multiply(M.makeRotationX(Math.PI / 2))
      .multiply(M.makeRotationFromEuler(E.set(-p.pitch, 0, p.bank)))
      .setPosition(plane.position);
    plane.matrixWorldNeedsUpdate = true;
    camera.aspect = W / H;
    camera.position.set(0, 0, D);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    fog.near = D - 0.6;
    fog.far = D + 3.6;
    this.emit(touch);
    this.fill(p);

    r.setScissorTest(false);
    r.setViewport(0, 0, canvasW, canvasH);
    r.clear();
    r.setScissorTest(true);
    puffs.visible = false;
    scene.overrideMaterial = black;
    r.setViewport(0, 0, sw, sh);
    r.setScissor(0, 0, sw, sh);
    r.render(scene, camera);
    scene.overrideMaterial = null;
    puffs.visible = true;
    r.setViewport(0, sh, pw, ph);
    r.setScissor(0, sh, pw, ph);
    r.render(scene, camera);

    const cv = r.domElement;
    ctx.save();
    ctx.translate(p.x + shadow.dx, p.y + shadow.dy);
    ctx.scale(0.8, 0.8);
    ctx.translate(-p.x, -p.y);
    ctx.globalAlpha = 0.2;
    ctx.drawImage(cv, 0, ph, sw, sh, -4, -4, W + 8, H + 8);
    ctx.globalAlpha = 0.3;
    ctx.drawImage(cv, 0, ph, sw, sh, 0, 0, W, H);
    ctx.restore();
    ctx.drawImage(cv, 0, 0, pw, ph, 0, 0, W, H);
  }

  private emit(touch: boolean): void {
    const add = (at: V3, life: number, r0: number, r1: number, a: number) => {
      V.set(at[0], at[1], at[2]).applyMatrix4(plane.matrix);
      this.vapour.push({ x: V.x, y: V.y, z: V.z, vx: (Math.random() - 0.5) * 0.012, t: 0, life, r0, r1, a, seed: Math.random() });
    };
    if (this.emitT <= 0) {
      this.emitT = touch ? 0.13 : 0.085;
      for (const e of ENGINES) add(e, touch ? 3 : 4, 0.014, 0.07, 0.95);
    }
    if (this.tipT <= 0) {
      this.tipT = touch ? 0.07 : 0.045;
      for (const e of TIPS) add(e, 1.5, 0.007, 0.022, 0.75);
    }
  }

  private fill(p: { z: number }): void {
    let n = 0;
    const put = (x: number, y: number, z: number, r: number, cr: number, cg: number, cb: number, a: number, seed: number, light: number) => {
      if (n >= MAX || a <= 0.004) return;
      aPos.setXYZW(n, x, y, z, r);
      aCol.setXYZW(n, cr, cg, cb, a);
      aKind.setXY(n, seed, light);
      n++;
    };
    const show = smooth(0, 2.5, this.t) * (1 - smooth(FLYBY_TIME - 3, FLYBY_TIME, this.t));
    const bank = (b: Bank) => {
      const y = ((((b.y + 1.7) % 3.4) + 3.4) % 3.4) - 1.7;
      put(b.x, y, b.z, b.r, 0.95, 0.97, 1, b.a * show * (1 - smooth(1.3, 1.7, Math.abs(y))), b.seed, 0);
    };
    for (const b of this.banks) if (b.z < 0) bank(b);
    for (const v of this.vapour) {
      const k = v.t / v.life;
      put(v.x, v.y, v.z, v.r0 + (v.r1 - v.r0) * Math.sqrt(k), 1, 1, 1, v.a * smooth(0, 0.05, k) * (1 - k) ** 1.3, v.seed, 0);
    }
    const lamp = (at: V3, r: number, cr: number, cg: number, cb: number, a: number) => {
      V.set(at[0], at[1], at[2]).applyMatrix4(plane.matrix);
      put(V.x, V.y, V.z + 0.02, r, cr, cg, cb, a, 0, 1);
    };
    for (const e of ENGINES) lamp(e, 0.016, 1, 0.55, 0.2, 0.55 + 0.15 * Math.sin(this.t * 31 + e[0] * 40));
    // (his left is +X: red to port, green to starboard)
    lamp(TIPS[0], 0.02, 1, 0.12, 0.1, 0.9);
    lamp(TIPS[1], 0.02, 0.1, 1, 0.35, 0.9);
    const beat = this.t % 1.4;
    if (beat < 0.09 || (beat > 0.18 && beat < 0.25)) for (const e of TIPS) lamp(e, 0.055, 1, 1, 1, 1);
    if ((this.t + 0.7) % 1.2 < 0.14) lamp([0, 0.075, 0.08], 0.05, 1, 0.15, 0.1, 1);
    for (const b of this.banks) if (b.z >= 0) bank(b);
    void p;
    puffGeo.instanceCount = n;
    aPos.needsUpdate = aCol.needsUpdate = aKind.needsUpdate = true;
  }

  /** drawn once off screen while the stage loads */
  warm(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    this.start();
    this.t = 20;
    this.draw(ctx, W, H, { dx: 0, dy: 0 });
    this.on = false;
  }
}
const M = new THREE.Matrix4();
const E = new THREE.Euler();
const V = new THREE.Vector3();
