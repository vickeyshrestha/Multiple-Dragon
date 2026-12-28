/**
 * Stage 2-2 final boss "MAHA-MRIGA, THE ANTLERED SPIRIT": a live 3D shaggy spirit stag (public/assets/models/
 * stage2_2_boss.glb = "Stage 2-2 boss final.glb", textures 8K/4K -> 2K/1K, then gltfpack -si 0.3 -cc, ~3.2 MB).
 * Static sculpt (no skeleton), so it moves with a vertex-shader rig:
 * - four legs swing from the hips (gallop / trot offsets + per-leg bias for rears, flails and buck kicks)
 * - the head + antlers pitch about the neck (gore / antler sweeps), the tail lifts and sways
 * - the whole coat ripples like fur in the wind; the magenta fur tips glow (stronger when enraged)
 * - antler aura for charged attacks, a dissolve (blink-teleport) with a burning magenta edge, hurt flash
 * The body turns, rears, pitches and flips with real 3D transforms (yaw / pitch about any pivot).
 *
 * Rig space: model turned -35.9 deg about Y so the body runs along X (head at -X), centred in X/Z, hooves at y=0,
 * height 1.89. Legs (x,z): front-far (-0.40,-0.25), front-near (-0.27,0.19), hind-far (0.34,-0.20),
 * hind-near (0.60,0.16); hips at y~0.62; neck pivot (-0.33,1.02); antlers y>1.42; tail x>0.62.
 * Rendered by an orthographic camera into a square offscreen canvas the side-scroller blits at the boss position.
 */
import * as THREE from 'three';
import { isTouchDevice, useFullModels } from './graphicsSettings';
import { glIdleMs, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/stage2_2_boss.glb';
/** phones / tablets in a browser: the same model with 1K textures (a quarter of the memory; Safari kills a tab that holds too much) */
const MODEL_URL_LITE = '/assets/models/stage2_2_boss_lite.glb';
/** world units per rig unit (stag ~390 world units tall with antlers) */
export const STAG_SCALE = 206;
/** side of the square render box, world units, and the rig-space y at its centre */
export const STAG_BOX = 780;
export const STAG_CY = 1.0;
const BOX_RIG = STAG_BOX / STAG_SCALE;

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererPx = 0;
let lastUse = 0;
let idleTimer: number | null = null;

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-BOX_RIG / 2, BOX_RIG / 2, BOX_RIG / 2, -BOX_RIG / 2, 0.1, 40);
const yawG = new THREE.Group();
const pivotG = new THREE.Group();
const pitchG = new THREE.Group();
const unpivotG = new THREE.Group();
yawG.add(pivotG);
pivotG.add(pitchG);
pitchG.add(unpivotG);
scene.add(yawG);
const auraLight = new THREE.PointLight(0xff3fbf, 0, 4, 1.6);
auraLight.position.set(-0.5, 1.6, 0.6);
scene.add(auraLight);

const uniforms = {
  uTime: { value: 0 },
  uLegPhase: { value: 0 },
  uLegAmp: { value: 0 },
  uLegOff: { value: new THREE.Vector4(0, Math.PI, Math.PI, 0) },
  uLegBias: { value: new THREE.Vector4(0, 0, 0, 0) },
  uHead: { value: 0 },
  uNeckFix: { value: 0.32 },
  uTail: { value: 0 },
  uGlow: { value: 0 },
  uAntler: { value: 0 },
  uHurt: { value: 0 },
  uDissolve: { value: 0 },
};

{
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x3a2a3a, 1.7));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff4fc4, 2.2); // magenta back-rim from the alien biomass
  rim.position.set(4, 2.5, -5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x6fd6ff, 0.9);
  fill.position.set(5, 1, 4);
  scene.add(fill);
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function stagSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function stagReady(): boolean {
  return loadState === 'ready';
}

const RIG_GLSL = `
uniform float uTime; uniform float uLegPhase; uniform float uLegAmp; uniform vec4 uLegOff; uniform vec4 uLegBias;
uniform float uHead; uniform float uTail; uniform float uNeckFix;
uniform mat4 uToRig; uniform mat4 uFromRig;
varying vec3 vRig;
varying float vAntler;
vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float legW(vec3 p, vec2 c) { vec2 d = p.xz - c; return exp(-dot(d, d) / 0.012); }
void stagRig(inout vec3 p, inout vec3 n) {
  // legs: weighted by the nearest leg column, bending more toward the hoof
  float w0 = legW(p, vec2(-0.40, -0.25));
  float w1 = legW(p, vec2(-0.27, 0.19));
  float w2 = legW(p, vec2(0.34, -0.20));
  float w3 = legW(p, vec2(0.60, 0.16));
  float ws = w0 + w1 + w2 + w3 + 1e-4;
  vec4 sw = sin(vec4(uLegPhase) + uLegOff) * uLegAmp + uLegBias;
  float swing = (w0 * sw.x + w1 * sw.y + w2 * sw.z + w3 * sw.w) / ws;
  float px = (w0 * -0.40 + w1 * -0.27 + w2 * 0.34 + w3 * 0.60) / ws;
  float lm = smoothstep(0.66, 0.38, p.y) * smoothstep(0.03, 0.35, ws);
  float a = -swing * lm;
  vec2 hip = vec2(px, 0.64);
  p.xy = hip + rot2(p.xy - hip, a);
  n.xy = rot2(n.xy, a);
  // lower leg flick (knee / hock) for a livelier stride
  float km = smoothstep(0.32, 0.12, p.y) * smoothstep(0.03, 0.35, ws);
  float kb = -cos(uLegPhase + dot(vec4(w0, w1, w2, w3) / ws, uLegOff)) * uLegAmp * 0.6 * km;
  vec2 knee = vec2(p.x, 0.3);
  p.xy = knee + rot2(p.xy - knee, kb);
  // head + antlers about the neck (+ = nose down, antlers forward)
  // wide soft mask: the neck bends over a long span instead of shearing at a seam
  float hm = smoothstep(-0.12, -0.46, p.x) * smoothstep(0.74, 1.12, p.y);
  vec2 neck = vec2(-0.33, 1.02);
  float ha = uHead * hm;
  p.xy = neck + rot2(p.xy - neck, ha);
  n.xy = rot2(n.xy, ha);
  // the sculpt's head is turned ~17 deg to the stag's own left: swing it back straight along the spine
  float hy = smoothstep(-0.3, -0.5, p.x) * smoothstep(0.82, 1.06, p.y);
  vec2 nz = vec2(-0.36, 0.0);
  p.xz = nz + rot2(p.xz - nz, uNeckFix * hy);
  n.xz = rot2(n.xz, uNeckFix * hy);
  // tail: lift + sway
  float tm = smoothstep(0.6, 0.86, p.x) * smoothstep(0.3, 0.62, p.y);
  p.y += uTail * 0.16 * tm;
  p.z += sin(uTime * 3.1 + p.y * 4.0) * 0.07 * tm;
  // living coat: a wind ripple along the fur
  p += n * 0.0065 * sin(uTime * 7.0 + p.x * 17.0 + p.y * 11.0 + p.z * 9.0);
  vAntler = smoothstep(1.38, 1.6, p.y);
}`;

function rigMaterial(mat: THREE.MeshStandardMaterial, toRig: THREE.Matrix4): THREE.MeshStandardMaterial {
  const m = mat.clone();
  const fromRig = toRig.clone().invert();
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uToRig: { value: toRig }, uFromRig: { value: fromRig } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${RIG_GLSL}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 rp = (uToRig * vec4(transformed, 1.0)).xyz;
          vec3 rn = normalize(mat3(uToRig) * objectNormal);
          stagRig(rp, rn);
          vRig = rp;
          transformed = (uFromRig * vec4(rp, 1.0)).xyz;
          #ifndef FLAT_SHADED
            vNormal = normalize(normalMatrix * normalize(mat3(uFromRig) * rn));
          #endif
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uHurt; uniform float uGlow; uniform float uAntler; uniform float uDissolve; uniform float uTime;
        varying vec3 vRig; varying float vAntler;
        float sHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float sNoise(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float dn = sNoise(vRig * 9.0) * 0.7 + sNoise(vRig * 23.0) * 0.3;
        if (uDissolve > 0.001 && dn < uDissolve) discard;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float mg = clamp((min(diffuseColor.r, diffuseColor.b) - diffuseColor.g) * 4.0, 0.0, 1.0);
          float pulse = 0.75 + 0.25 * sin(uTime * 4.0 + vRig.x * 6.0);
          totalEmissiveRadiance += vec3(1.0, 0.16, 0.7) * mg * (0.25 + uGlow * 2.4) * pulse;
          totalEmissiveRadiance += vec3(0.45, 0.9, 1.0) * vAntler * uAntler * (1.2 + 0.6 * sin(uTime * 22.0));
          float edge = uDissolve > 0.001 ? smoothstep(uDissolve + 0.09, uDissolve, dn) : 0.0;
          totalEmissiveRadiance += vec3(1.0, 0.3, 0.85) * edge * 4.0;
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.85, 0.9), uHurt * 0.45);`
      );
  };
  m.customProgramCacheKey = () => 'spirit-stag-rig';
  return m;
}

export function ensureStagModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(isTouchDevice() && !useFullModels() ? MODEL_URL_LITE : MODEL_URL);
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const rootInv = root.matrixWorld.clone().invert();
    // rig space: turn the body onto the X axis, centre X/Z, hooves at y = 0 (bbox measured in the turned frame)
    const turn = new THREE.Matrix4().makeRotationY((-35.9 * Math.PI) / 180);
    const box = new THREE.Box3();
    const tmp = new THREE.Vector3();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.getAttribute('position');
      const mw = rootInv.clone().multiply(mesh.matrixWorld).premultiply(turn);
      for (let i = 0; i < pos.count; i += 7) box.expandByPoint(tmp.fromBufferAttribute(pos, i).applyMatrix4(mw));
    });
    const c = box.getCenter(new THREE.Vector3());
    const recentre = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z);
    const toRigRoot = recentre.clone().multiply(turn);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      const toRig = toRigRoot.clone().multiply(rootInv).multiply(mesh.matrixWorld);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const rigged = mats.map((mm) => rigMaterial(mm as THREE.MeshStandardMaterial, toRig));
      mesh.material = Array.isArray(mesh.material) ? rigged : rigged[0];
    });
    // the rig's geometry stays in model space; this wrapper places it in rig space for the transforms above it
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(toRigRoot.clone().multiply(rootInv));
    holder.add(root);
    unpivotG.add(holder);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[stag] model load failed', err);
      loadState = 'failed';
      // a dropped download retries a few seconds later (the next render call restarts the load)
      window.setTimeout(() => {
        if (loadState === 'failed') loadState = 'idle';
      }, 4000);
    }
  );
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !isTouchDevice(), premultipliedAlpha: true, powerPreference: 'high-performance' });
      watchGlCanvas(renderer.domElement);
    } catch {
      return null;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    rendererPx = 0;
    idleTimer = window.setInterval(() => {
      if (renderer && performance.now() - lastUse > glIdleMs()) dropRenderer();
    }, 1500);
  }
  return renderer;
}

function dropRenderer(): void {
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

export interface StagPose {
  /** rotation about the vertical axis: 0.35 = facing screen-left (3/4 to the lens), PI - 0.35 = facing right */
  yaw: number;
  /** rotation about the body's lateral axis, + = nose up (rears, flips), around (pivotX, pivotY) in rig units */
  pitch: number;
  pivotX: number;
  pivotY: number;
  legPhase: number;
  legAmp: number;
  /** per-leg phase offsets (front-far, front-near, hind-far, hind-near) */
  legOff: [number, number, number, number];
  /** per-leg static swing (+ = forward) */
  legBias: [number, number, number, number];
  head: number;
  tail: number;
  glow: number;
  antler: number;
  hurt: number;
  dissolve: number;
  /** vertical squash (crouch before a leap) */
  squash: number;
  time: number;
}

/** Render the stag into a square canvas covering STAG_BOX world units centred STAG_CY rig units above its hooves. */
export function renderStag(pose: StagPose, px: number): HTMLCanvasElement | null {
  ensureStagModel();
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  lastUse = performance.now();
  const ratio = isTouchDevice() ? 0.55 : 0.75;
  const size = Math.max(128, Math.min(1100, Math.round(px * ratio)));
  if (size !== rendererPx) {
    r.setPixelRatio(1);
    r.setSize(size, size, false);
    rendererPx = size;
  }
  uniforms.uTime.value = pose.time;
  uniforms.uLegPhase.value = pose.legPhase;
  uniforms.uLegAmp.value = pose.legAmp;
  uniforms.uLegOff.value.set(...pose.legOff);
  uniforms.uLegBias.value.set(...pose.legBias);
  uniforms.uHead.value = pose.head;
  uniforms.uTail.value = pose.tail;
  uniforms.uGlow.value = pose.glow;
  uniforms.uAntler.value = pose.antler;
  uniforms.uHurt.value = pose.hurt;
  uniforms.uDissolve.value = pose.dissolve;
  auraLight.intensity = 0.6 + pose.antler * 6 + pose.glow * 2;

  yawG.rotation.set(0, pose.yaw, 0);
  yawG.scale.set(1, 1 - pose.squash, 1);
  pivotG.position.set(pose.pivotX, pose.pivotY, 0);
  pitchG.rotation.set(0, 0, -pose.pitch);
  unpivotG.position.set(-pose.pivotX, -pose.pivotY, 0);
  scene.updateMatrixWorld(true);

  // slightly elevated orthographic side view
  camera.position.set(0, STAG_CY + 1.6, 9);
  camera.lookAt(0, STAG_CY, 0);
  camera.updateProjectionMatrix();
  r.render(scene, camera);
  return r.domElement;
}

/** rig point -> offset in world units from the hooves (x right, y down), for the current yaw/pitch */
export function stagPoint(pose: StagPose, rx: number, ry: number): { x: number; y: number } {
  const c = Math.cos(-pose.pitch);
  const s = Math.sin(-pose.pitch);
  const dx = rx - pose.pivotX;
  const dy = ry - pose.pivotY;
  const px = pose.pivotX + c * dx - s * dy;
  const py = pose.pivotY + s * dx + c * dy;
  const sx = px * Math.cos(pose.yaw);
  return { x: sx * STAG_SCALE, y: -py * (1 - pose.squash) * STAG_SCALE };
}
