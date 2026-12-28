/**
 * Stage 2-2 mid-boss "VAJRA-NAG, THE CRYSTAL STORM DRAGON": a live 3D crystal dragon (public/assets/models/
 * stage2_2_mid.glb = "crystal-dragon.glb", textures 4K -> 2K albedo / 1K normal + MR, then gltfpack -si 0.3 -cc, ~3 MB).
 * Static sculpt (standing, wings half raised, head turned to the viewer), animated with a vertex-shader rig:
 * - both wings flap about their shoulder hinges with an elbow fold that lags the stroke (a whip-like wingbeat)
 * - legs tuck back for flight, the curled tail sways and lifts, the head + neck turn (yaw) and nod (pitch)
 * - physically based crystal look: room-environment reflections, fresnel rim + glints on the violet crystals,
 *   an electric charge that crawls through the crystals before lightning attacks, depth haze, shatter-dissolve
 * The whole body yaws, pitches and banks in real 3D around its chest, and the stage scales it by a depth value
 * (it can fly far into the background and dive straight at the lens).
 *
 * Rig space = model space (body along X, head end at -X, feet at y = 0, wings spanning Z):
 * wing roots A (-0.6, 2.7, -0.75) [spans -Z] and B (-0.2, 2.8, 0.5) [spans +Z]; front hips (-1.29, 1.6);
 * hind hips (0.1, 1.4); neck base (-1.2, 3.1, 0.4); snout tip (-0.95, 3.8, 1.85); tail root (0.6, 0.9, -0.6).
 */
import * as THREE from 'three';
import { isTouchDevice, useFullModels } from './graphicsSettings';
import { glIdleMs, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/stage2_2_mid.glb';
/** phones / tablets in a browser: the same model with 1K textures (a quarter of the memory; Safari kills a tab that holds too much) */
const MODEL_URL_LITE = '/assets/models/stage2_2_mid_lite.glb';
/** world units per rig unit at depth 1 */
export const DRAGON_SCALE = 110;
/** side of the square render box (world units at depth 1), centred on the chest pivot */
export const DRAGON_BOX = 840;
const BOX_RIG = DRAGON_BOX / DRAGON_SCALE;
/** chest pivot in rig space: every body rotation turns about it and it is the stage's anchor point */
const PIV = new THREE.Vector3(-0.3, 2.4, 0);

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererPx = 0;
let lastUse = 0;
let idleTimer: number | null = null;
let envTex: THREE.Texture | null = null;
const rigMats: THREE.MeshStandardMaterial[] = [];

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-BOX_RIG / 2, BOX_RIG / 2, BOX_RIG / 2, -BOX_RIG / 2, 0.1, 60);
camera.position.set(0, 4.4, 10); // ~24 deg above: flight reads from slightly overhead, wings visible
camera.lookAt(0, 0, 0);
camera.updateProjectionMatrix();
camera.updateMatrixWorld(true);
const yawG = new THREE.Group();
const pitchG = new THREE.Group();
const rollG = new THREE.Group();
const offG = new THREE.Group();
yawG.add(pitchG);
pitchG.add(rollG);
rollG.add(offG);
offG.position.copy(PIV).multiplyScalar(-1);
scene.add(yawG);
const sparkLight = new THREE.PointLight(0x9fdcff, 0, 9, 1.4);
sparkLight.position.set(-0.8, 3.6, 1.6);
offG.add(sparkLight);

const uniforms = {
  uTime: { value: 0 },
  uFlap: { value: 0 },
  uFold: { value: 0 },
  uTuck: { value: 0 },
  uTail: { value: 0 },
  uHeadYaw: { value: 0 },
  uHeadPitch: { value: 0 },
  uCharge: { value: 0 },
  uHurt: { value: 0 },
  uDissolve: { value: 0 },
  uHaze: { value: 0 },
  uHazeCol: { value: new THREE.Color(0x9fb3c8) },
};

{
  scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x2a2438, 1.25));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.8); // warm Pokhara sun, high front-left
  sun.position.set(-4, 7, 6);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8fd8ff, 2.4); // cool sky rim from behind
  rim.position.set(5, 3, -6);
  scene.add(rim);
  const bounce = new THREE.DirectionalLight(0x6a5a3a, 0.7); // warm ground bounce from below
  bounce.position.set(0, -5, 3);
  scene.add(bounce);
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function dragonSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function dragonReady(): boolean {
  return loadState === 'ready';
}

const RIG_GLSL = `
uniform float uTime; uniform float uFlap; uniform float uFold; uniform float uTuck; uniform float uTail;
uniform float uHeadYaw; uniform float uHeadPitch;
uniform mat4 uToRig; uniform mat4 uFromRig;
varying vec3 vRig;
varying float vWing;
vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
// one wing: hinge along the body axis (X) at the shoulder, elbow fold further out that lags the stroke
void wing(inout vec3 p, inout vec3 n, vec3 root, float side, float mask) {
  float d = (p.z - root.z) * side; // span distance from the shoulder
  float w = smoothstep(0.0, 0.75, d) * mask;
  if (w <= 0.0) return;
  float a = uFlap * side * w;
  vec2 q = rot2(vec2(p.z - root.z, p.y - root.y), a);
  p.z = root.z + q.x; p.y = root.y + q.y;
  n.zy = rot2(n.zy, a);
  // elbow: the outer wing bends again (folds in on the upstroke, whips through on the downstroke)
  float we = smoothstep(1.0, 1.9, d) * mask;
  if (we > 0.0) {
    vec3 elbow = root + vec3(0.0, sin(uFlap) * 1.3, cos(uFlap) * 1.3 * side);
    float b = uFold * side * we;
    vec2 e = rot2(vec2(p.z - elbow.z, p.y - elbow.y), b);
    p.z = elbow.z + e.x; p.y = elbow.y + e.y;
    n.zy = rot2(n.zy, b);
  }
  // membrane ripple toward the trailing edge
  p.y += sin(uTime * 9.0 + d * 3.0 + p.x * 2.0) * 0.03 * smoothstep(1.2, 2.6, d) * mask;
  vWing = max(vWing, w);
}
void dragonRig(inout vec3 p, inout vec3 n) {
  vWing = 0.0;
  vec3 o = p;
  // ---- wings
  // wing masks follow each membrane's sloped lower edge (smooth everywhere: hard edges stretch triangles)
  float edgeA = 2.3 + (o.z + 0.5) * 0.54;
  float mA = smoothstep(-0.5, -0.78, o.z) * smoothstep(edgeA - 0.3, edgeA + 0.02, o.y) * smoothstep(0.4, 0.15, o.x);
  float edgeB = max(0.85, 2.45 - (o.z - 0.5) * 1.4);
  float mB = smoothstep(0.36, 0.6, o.z) * smoothstep(edgeB - 0.3, edgeB + 0.02, o.y) * smoothstep(-0.75, -0.5, o.x) * smoothstep(2.45, 2.2, o.z);
  wing(p, n, vec3(-0.6, 2.7, -0.75), -1.0, mA);
  wing(p, n, vec3(-0.2, 2.8, 0.5), 1.0, mB);
  // ---- legs tuck back for flight (rotate about the hips, feet swing toward the tail)
  float notWing = 1.0 - max(mA, mB);
  float hindX = smoothstep(-0.85, -0.5, o.x); // front / hind legs blend across the belly (complementary weights)
  float lf = (1.0 - hindX) * smoothstep(1.85, 1.35, o.y) * notWing;
  vec2 hf = vec2(-1.29, 1.6);
  float af = uTuck * 0.95 * lf;
  p.xy = hf + rot2(p.xy - hf, af);
  n.xy = rot2(n.xy, af);
  float tailM = max(smoothstep(0.4, 0.7, o.x) * smoothstep(1.6, 1.3, o.y), smoothstep(1.0, 1.3, o.z) * smoothstep(1.1, 0.85, o.y) * smoothstep(-0.8, -0.5, o.x)) * notWing;
  float lh = hindX * smoothstep(1.65, 1.2, o.y) * (1.0 - tailM) * notWing;
  vec2 hh = vec2(0.1, 1.4);
  float ah = uTuck * 1.15 * lh;
  p.xy = hh + rot2(p.xy - hh, ah);
  n.xy = rot2(n.xy, ah);
  // ---- tail: lifts to stream behind in flight and sways (a wave travelling down the curl)
  vec3 tr = vec3(0.6, 0.9, -0.6);
  float td = length(o.xz - tr.xz);
  float tw = tailM * smoothstep(0.0, 1.4, td);
  float sway = (sin(uTime * 2.3 - td * 1.7) * 0.2 + uTail * 0.15) * tw;
  vec2 tq = rot2(p.xz - tr.xz, sway);
  p.xz = tr.xz + tq;
  p.y += uTail * 0.55 * tw * smoothstep(0.0, 2.5, td);
  // ---- head + neck: turn (yaw about the neck base) and nod (pitch), blended up the neck so it twists smoothly
  float hm = smoothstep(2.85, 3.45, o.y) * smoothstep(-0.45, -0.72, o.x) * smoothstep(-0.75, -0.45, o.z) * notWing;
  vec3 nb = vec3(-1.2, 3.1, 0.4);
  // nod first (the sculpted head looks along +Z), then turn
  float hp = uHeadPitch * hm;
  vec2 pq = rot2(vec2(p.z - nb.z, p.y - nb.y), -hp);
  p.z = nb.z + pq.x; p.y = nb.y + pq.y;
  n.zy = rot2(n.zy, -hp);
  float hy = uHeadYaw * hm;
  vec2 hq = rot2(vec2(p.x - nb.x, p.z - nb.z), -hy);
  p.x = nb.x + hq.x; p.z = nb.z + hq.y;
  n.xz = rot2(n.xz, -hy);
  // breathing
  p += n * 0.012 * sin(uTime * 2.0) * smoothstep(3.2, 1.6, o.y) * smoothstep(0.4, 1.8, o.y) * notWing;
}`;

function rigMaterial(mat: THREE.MeshStandardMaterial, toRig: THREE.Matrix4): THREE.MeshStandardMaterial {
  const m = mat.clone();
  const fromRig = toRig.clone().invert();
  m.side = THREE.DoubleSide;
  m.envMapIntensity = 0.35;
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
          dragonRig(rp, rn);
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
        uniform float uHurt; uniform float uCharge; uniform float uDissolve; uniform float uTime; uniform float uHaze; uniform vec3 uHazeCol;
        varying vec3 vRig; varying float vWing;
        float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float dNoise(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
        // 3D cellular noise: F1 / F2 distances -> overlapping scale plates and the crevices between them
        vec2 dVoro(vec3 x) {
          vec3 p = floor(x); vec3 f = fract(x); float d1 = 8.0; float d2 = 8.0;
          for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec3 b = vec3(float(i), float(j), float(k));
            vec3 r = b - f + 0.85 * vec3(dHash(p + b), dHash(p + b + 17.3), dHash(p + b + 31.7));
            float d = dot(r, r);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
          }
          return vec2(sqrt(d1), sqrt(d2));
        }`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float dn = dNoise(vRig * 7.0) * 0.65 + dNoise(vRig * 21.0) * 0.35;
        if (uDissolve > 0.001 && dn < uDissolve) discard;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // natural micro-variation: scales get a faint oily sheen in patches, crystals stay glassy
        float cm0 = clamp((min(diffuseColor.r, diffuseColor.b) - diffuseColor.g) * 5.0, 0.0, 1.0);
        roughnessFactor = mix(roughnessFactor * (0.75 + 0.5 * dNoise(vRig * 13.0)), 0.12, cm0 * 0.8);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float cm = clamp((min(diffuseColor.r, diffuseColor.b) - diffuseColor.g) * 5.0, 0.0, 1.0);
        {
          // retexture, anchored to the source albedo's light/dark breakup but always DARKER than it (the hit flash
          // and the electric veins brighten him in the fight): deep sapphire scale plates with crevices, saturated
          // violet crystals, dark leathery wing membranes
          vec3 orig = diffuseColor.rgb;
          float lum = dot(orig, vec3(0.3, 0.59, 0.11));
          vec2 F = dVoro(vRig * 6.0);
          float crevice = 1.0 - smoothstep(0.02, 0.11, F.y - F.x);
          float dome = 1.0 - smoothstep(0.0, 0.6, F.x);
          float side = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 hide = mix(vec3(0.03, 0.04, 0.1), vec3(0.13, 0.18, 0.36), smoothstep(0.01, 0.3, lum));
          hide = mix(hide, hide * vec3(1.25, 1.2, 1.1), (1.0 - side) * 0.5); // a touch lighter underneath
          hide *= 0.75 + 0.4 * dome;
          hide *= 1.0 - 0.6 * crevice;
          hide += vec3(0.07, 0.03, 0.14) * pow(1.0 - dome, 2.5) * (1.0 - crevice); // violet sheen at plate rims
          vec3 crystal = mix(orig * vec3(0.85, 0.7, 1.05), vec3(0.3, 0.1, 0.6) * (0.55 + 0.9 * lum), 0.45);
          float wingK = smoothstep(0.3, 0.8, vWing);
          float bodyK = (1.0 - cm) * (1.0 - wingK);
          diffuseColor.rgb = mix(crystal, hide, bodyK);
          float veins = 1.0 - smoothstep(0.0, 0.05, abs(dNoise(vRig * vec3(1.5, 6.0, 1.5)) - 0.5));
          vec3 membrane = mix(vec3(0.06, 0.045, 0.15), vec3(0.17, 0.11, 0.32), dNoise(vRig * 2.2));
          membrane *= 1.0 - 0.45 * veins;
          diffuseColor.rgb = mix(diffuseColor.rgb, membrane, wingK * (1.0 - cm * 0.6) * 0.9);
        }
        {
          // violet crystals: glassy fresnel rim, sparkling glints and an electric charge crawling through them
          vec3 vd = normalize(vViewPosition);
          float fres = pow(1.0 - abs(dot(normal, vd)), 3.0);
          float glint = step(0.985, dHash(floor(vRig * 60.0) + floor(uTime * 6.0)));
          totalEmissiveRadiance += vec3(0.62, 0.36, 1.0) * cm * (fres * 0.9 + 0.12 + glint * 1.6);
          // electricity: thin veins along the noise iso-lines, crawling over the body, brightest through the crystals
          float nz = dNoise(vRig * 4.0 + vec3(0.0, uTime * 6.0, uTime * 3.0)) * 0.7 + dNoise(vRig * 11.0 - uTime * 4.0) * 0.3;
          float vein = 1.0 - smoothstep(0.0, 0.035, abs(nz - 0.5));
          float flick = 0.55 + 0.45 * step(0.4, fract(sin(floor(uTime * 24.0) * 12.9898) * 43758.5453));
          totalEmissiveRadiance += vec3(0.5, 0.82, 1.0) * uCharge * (vein * (1.4 + cm * 2.0) * flick + cm * 0.25);
          // wing membranes glow faintly when backlit
          totalEmissiveRadiance += vec3(0.25, 0.18, 0.6) * vWing * (1.0 - cm) * 0.22;
          float edge = uDissolve > 0.001 ? smoothstep(uDissolve + 0.08, uDissolve, dn) : 0.0;
          totalEmissiveRadiance += vec3(0.7, 0.9, 1.0) * edge * 5.0;
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.9, 0.95, 1.0), uHurt * 0.25);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeCol * gl_FragColor.a, uHaze);`
      );
  };
  m.customProgramCacheKey = () => 'storm-dragon-rig';
  return m;
}

export function ensureDragonModel(): void {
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
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      // rig space = the source model's space (gltfpack quantisation lives in the node transforms)
      const toRig = rootInv.clone().multiply(mesh.matrixWorld);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const rigged = mats.map((mm) => {
        const r = rigMaterial(mm as THREE.MeshStandardMaterial, toRig);
        rigMats.push(r);
        return r;
      });
      mesh.material = Array.isArray(mesh.material) ? rigged : rigged[0];
    });
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(rootInv);
    holder.add(root);
    offG.add(holder);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[storm dragon] model load failed', err);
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
    renderer.toneMappingExposure = 1.1;
    rendererPx = 0;
    void buildEnv(renderer);
    idleTimer = window.setInterval(() => {
      if (renderer && performance.now() - lastUse > glIdleMs()) dropRenderer();
    }, 1500);
  }
  return renderer;
}

/** a soft studio environment for real reflections on the scales and crystals */
async function buildEnv(r: THREE.WebGLRenderer): Promise<void> {
  try {
    const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
    if (r !== renderer) return;
    const pm = new THREE.PMREMGenerator(r);
    envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environment = envTex;
  } catch {
    /* reflections are optional */
  }
}

function dropRenderer(): void {
  if (idleTimer !== null) {
    window.clearInterval(idleTimer);
    idleTimer = null;
  }
  scene.environment = null;
  if (envTex) {
    envTex.dispose();
    envTex = null;
  }
  if (renderer) {
    renderer.dispose();
    releaseGlCanvas(renderer.domElement);
    renderer.forceContextLoss();
    renderer = null;
  }
}

export interface DragonPose {
  /** about the vertical axis: 0 = head to screen-left in profile, PI/2 = head to the camera, PI = head right */
  yaw: number;
  /** + = nose up */
  pitch: number;
  /** bank about the body axis, + = rolls the near wing down */
  roll: number;
  /** wing stroke angle, + = up (about -1.1 .. 0.4) */
  flap: number;
  /** elbow fold of the outer wing */
  fold: number;
  /** 0 standing .. 1 legs tucked for flight */
  tuck: number;
  tail: number;
  /** head turn about the neck, rig radians (0 = the sculpt, looking at the viewer; ~-1.4 = straight ahead) */
  headYaw: number;
  /** + = nose down */
  headPitch: number;
  charge: number;
  hurt: number;
  dissolve: number;
  /** 0 = clear .. 1 = fully hazed into the sky (far background) */
  haze: number;
  time: number;
}

function applyPose(pose: DragonPose): void {
  yawG.rotation.set(0, pose.yaw, 0);
  pitchG.rotation.set(0, 0, -pose.pitch);
  rollG.rotation.set(pose.roll, 0, 0);
  scene.updateMatrixWorld(true);
}

/** Render the dragon into a square canvas covering DRAGON_BOX (x depth) world units centred on its chest pivot. */
export function renderDragon(pose: DragonPose, px: number): HTMLCanvasElement | null {
  ensureDragonModel();
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  lastUse = performance.now();
  const ratio = isTouchDevice() ? 0.55 : 0.75;
  const size = Math.max(96, Math.min(1100, Math.round(px * ratio)));
  if (Math.abs(size - rendererPx) > 24 || rendererPx === 0) {
    r.setPixelRatio(1);
    r.setSize(size, size, false);
    rendererPx = size;
  }
  uniforms.uTime.value = pose.time;
  uniforms.uFlap.value = pose.flap;
  uniforms.uFold.value = pose.fold;
  uniforms.uTuck.value = pose.tuck;
  uniforms.uTail.value = pose.tail;
  uniforms.uHeadYaw.value = pose.headYaw;
  uniforms.uHeadPitch.value = pose.headPitch;
  uniforms.uCharge.value = pose.charge;
  uniforms.uHurt.value = pose.hurt;
  uniforms.uDissolve.value = pose.dissolve;
  uniforms.uHaze.value = pose.haze;
  sparkLight.intensity = pose.charge * 7;
  applyPose(pose);
  r.render(scene, camera);
  return r.domElement;
}

const tmpV = new THREE.Vector3();
/** a rig point -> offset in world units from the chest anchor (x right, y down), at depth 1 */
export function dragonPoint(pose: DragonPose, rx: number, ry: number, rz: number): { x: number; y: number } {
  applyPose(pose);
  tmpV.set(rx, ry, rz);
  offG.localToWorld(tmpV);
  tmpV.project(camera);
  return { x: (tmpV.x * DRAGON_BOX) / 2, y: (-tmpV.y * DRAGON_BOX) / 2 };
}

/** world offset of the snout tip (follows the head turn + nod) */
export function dragonMouth(pose: DragonPose): { x: number; y: number } {
  // snout relative to the neck base, turned by the head yaw (about Y) then nodded (about the neck's X)
  const nb = { x: -1.2, y: 3.1, z: 0.4 };
  const dx = -0.95 - nb.x;
  const dy0 = 3.8 - nb.y;
  const dz0 = 1.85 - nb.z;
  // nod (about the neck's X while the sculpted head faces +Z), then turn about Y - same order as the shader
  const cp = Math.cos(-pose.headPitch);
  const sp = Math.sin(-pose.headPitch);
  const dz = cp * dz0 - sp * dy0;
  const dy = sp * dz0 + cp * dy0;
  const c = Math.cos(-pose.headYaw);
  const s = Math.sin(-pose.headYaw);
  return dragonPoint(pose, nb.x + c * dx - s * dz, nb.y + dy, nb.z + s * dx + c * dz);
}
