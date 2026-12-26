/**
 * Stage 3-2 mid-boss "PIRO ACHAR": a live 3D dragon with a full skeleton and 34 clips, seen from the side (it faces the
 * jets, screen-left). public/assets/models/boss_ember(_lite).glb = baked by scratch/make_ember_dragon.mjs (15.8k tris).
 * Model space: nose = +Z, wings along X, up = +Y, feet at y = 0 in the standing clips.
 *
 * Every clip is cut into three parts - body & wings, neck & head, arms - so a breath, a bite, a claw swipe or a flinch
 * (made for standing) can play on the head and arms while the wings keep flying.
 *
 * World/camera space: a perspective camera at the origin looks down -Z (a side view of the sky); the jets fly at depth
 * emberPlaneDepth(). Full-viewport transparent renderer composited by the side-scrolling stage.
 */
import * as THREE from 'three';
import { ClipMix } from './clipMix';
import { isTouchDevice, useFullModels } from './graphicsSettings';
import { glIdleMs, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const FOV = 40;
/** wingspan in world units */
const SPAN = 8;
/** height of the middle of the body above the feet (model metres): the dragon is placed by this point */
const BODY_Y = 1;
/** wingspan of the model (metres) */
const MODEL_SPAN = 6.9;

export type EmberClip =
  | 'Attack1' | 'Attack2' | 'Attack_L' | 'Attack_R' | 'Dead' | 'Death' | 'Fire_Breathe' | 'Fly' | 'Fly_FallDead' | 'Fly_FallDeath'
  | 'Fly_Falling' | 'Fly_Hoover' | 'FlyDown' | 'FlyGlide' | 'FlyGlideDown' | 'FlyLand' | 'FlyTakeOff' | 'FlyUp' | 'HitReact1' | 'HitReact2'
  | 'Idle-Sit' | 'Idle1' | 'Idle2' | 'Idle3' | 'Idle4' | 'Idle5' | 'Idle6' | 'Run' | 'Sit-Idle' | 'Sit1' | 'Sleep1' | 'Turn_L' | 'Turn_R' | 'Walk';

type Part = 'body' | 'head' | 'arms';
const PARTS: Part[] = ['body', 'head', 'arms'];
function partOf(track: string): Part {
  if (/^(Neck\d|Head|Jaw|Tongue|Lip|Eye|Lid|Brow|Nose|Nostril)/.test(track)) return 'head';
  if (/^(Collar|Shoulder|ForeArm|Hand|Mid|Pinky|Point|Thumb)/.test(track)) return 'arms';
  return 'body';
}

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
let portraitUrl: string | null = null;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 200);
const posG = new THREE.Group();
const yawG = new THREE.Group();
const pitchG = new THREE.Group();
const rollG = new THREE.Group();
posG.add(yawG);
yawG.add(pitchG);
pitchG.add(rollG);
scene.add(posG);
const fog = new THREE.Fog(0x9fb8cc, 10, 60);
scene.fog = fog;
const fire = new THREE.PointLight(0xff7a22, 0, 7, 1.6);
const tmpV = new THREE.Vector3();
const uHurt = { value: 0 };
const uGlow = { value: 0 };
let mixer: THREE.AnimationMixer | null = null;
const clips = new Map<string, THREE.AnimationClip>();
const actions = new Map<string, THREE.AnimationAction>();
const bones: Partial<Record<'head' | 'mouth' | 'neck' | 'chest' | 'handL' | 'handR' | 'tail', THREE.Object3D>> = {};

{
  scene.add(new THREE.HemisphereLight(0xeaf3ff, 0x8a5a3c, 2.4));
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
  sun.position.set(-7, 9, 9);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xff8a4a, 1.6);
  rim.position.set(8, 2, -6);
  scene.add(rim, fire);
}

onCanvasCacheReset(() => releaseEmber());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function emberSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function emberClipLength(clip: EmberClip): number {
  return clips.get(clip)?.duration || 2;
}

export function ensureEmberModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(useFullModels() ? '/assets/models/boss_ember.glb' : '/assets/models/boss_ember_lite.glb');
    const root = gltf.scene;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = false; // skinned: the bind-pose bounds don't follow the wings
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat.name === 'Eyes') {
          mat.emissive.set(0xffa31a);
          mat.emissiveMap = mat.map;
          mat.emissiveIntensity = 2.6;
        } else if (mat.name === 'Wings') mat.color.setRGB(2.5, 1.05, 0.62);
        else mat.color.setRGB(2.2, 1.12, 0.78); // (the texture is a very dark brown: lost against the hills)
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uHurt = uHurt;
          shader.uniforms.uGlow = uGlow;
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uHurt; uniform float uGlow;')
            .replace(
              '#include <opaque_fragment>',
              `float edge = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 3.0);
              outgoingLight += vec3(1.0, 0.36, 0.1) * edge * (0.5 + 0.5 * uGlow);
              #include <opaque_fragment>`
            )
            .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.75, 0.55) * gl_FragColor.a, uHurt * 0.3);');
        };
      }
      const n = o.name;
      if (n.startsWith('Head_')) bones.head = o;
      else if (n.startsWith('Tongue3')) bones.mouth = o;
      else if (n.startsWith('Neck3')) bones.neck = o;
      else if (n.startsWith('Chest')) bones.chest = o;
      else if (/^HandL/.test(n)) bones.handL = o;
      else if (/^HandR/.test(n)) bones.handR = o;
      else if (n.startsWith('Tail9')) bones.tail = o;
    });
    mixer = new THREE.AnimationMixer(root);
    for (const c of gltf.animations) {
      clips.set(c.name, c);
      for (const part of PARTS) {
        const a = mixer.clipAction(new THREE.AnimationClip(`${c.name}|${part}`, c.duration, c.tracks.filter((t) => partOf(t.name) === part)));
        a.play();
        a.enabled = false;
        actions.set(`${c.name}|${part}`, a);
      }
    }
    root.position.y -= BODY_Y;
    const holder = new THREE.Group();
    holder.scale.setScalar(SPAN / MODEL_SPAN);
    holder.add(root);
    rollG.add(holder);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[ember] model load failed', err);
      loadState = 'failed';
    }
  );
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) releaseEmber();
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
    renderer.toneMappingExposure = 1.3;
    rendererW = 0;
    rendererH = 0;
    idleTimer = window.setInterval(() => {
      if (renderer && performance.now() - lastUse > glIdleMs()) releaseEmber();
    }, 1500);
  }
  return renderer;
}

/** Gives its graphics memory back (it is built again if it is drawn again). */
export function releaseEmber(): void {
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

function unitsPerPx(depth: number, viewH: number): number {
  return (2 * depth * Math.tan(((FOV / 2) * Math.PI) / 180)) / viewH;
}

/** Depth of the jets' flight plane: nose to tail he is ~38% of the screen width there. */
export function emberPlaneDepth(viewW: number, viewH: number): number {
  const spanPx = viewH > viewW * 1.1 ? viewW * 0.82 : 0.52 * Math.min(viewW, viewH * 1.8);
  return SPAN / (spanPx * unitsPerPx(1, viewH));
}

export function emberUnproject(sx: number, sy: number, depth: number, viewW: number, viewH: number): { x: number; y: number } {
  const u = unitsPerPx(depth, viewH);
  return { x: (sx - viewW / 2) * u, y: -(sy - viewH / 2) * u };
}

/** screen px from the point he is placed by down to his feet, at a depth */
export function emberFeetPx(depth: number, viewH: number): number {
  return ((BODY_Y * SPAN) / MODEL_SPAN) / unitsPerPx(depth, viewH);
}

export type EmberMix = ClipMix<EmberClip>;
export function newEmberMix(first: EmberClip): EmberMix {
  return new ClipMix<EmberClip>(first);
}

export interface EmberPose {
  /** where the middle of his body is (screen px) */
  sx: number;
  sy: number;
  depth: number;
  /** 0 = facing the jets (screen-left, a little toward the lens); PI = screen-right */
  yaw: number;
  /** + = nose up */
  pitch: number;
  roll: number;
  mix: EmberMix;
  /** played over the mix on the head (and, for `arms`, the arms) */
  over?: { clip: EmberClip; time: number; weight: number; arms: boolean };
  glow: number;
  hurt: number;
  fogColor: number;
}

export interface EmberFrame {
  canvas: HTMLCanvasElement;
  srcW: number;
  srcH: number;
  mouthX: number;
  mouthY: number;
  chestX: number;
  chestY: number;
  handX: number;
  handY: number;
  tailX: number;
  tailY: number;
  spanPx: number;
}

function applyMix(mix: EmberMix, over?: EmberPose['over']): void {
  if (!mixer) return;
  for (const a of actions.values()) a.enabled = false;
  const set = (clip: EmberClip, time: number, once: boolean, weight: (p: Part) => number) => {
    const src = clips.get(clip);
    if (!src || !mixer) return;
    const d = Math.max(1e-3, src.duration);
    for (const part of PARTS) {
      const w = weight(part);
      if (w <= 0.001) continue;
      const key = `${clip}|${part}`;
      const a = actions.get(key);
      if (!a) continue;
      a.enabled = true;
      a.paused = false;
      a.setEffectiveWeight(w);
      a.time = once ? Math.max(0, Math.min(d - 1e-3, time)) : ((time % d) + d) % d;
    }
  };
  const k = over?.weight ?? 0;
  const covered = (p: Part) => (p === 'head' || (p === 'arms' && over?.arms) ? k : 0);
  // (the same clip below and on top: one action can't be at two times, the top one wins)
  for (const l of mix.layers) set(l.clip, l.time, l.once, (p) => (over && l.clip === over.clip && covered(p) > 0 ? 0 : l.weight * (1 - covered(p))));
  if (over && k > 0) set(over.clip, over.time, true, covered);
  mixer.update(0);
}

export function renderEmber(viewW: number, viewH: number, pose: EmberPose): EmberFrame | null {
  ensureEmberModel();
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  lastUse = performance.now();
  const ratio = isTouchDevice() ? 0.6 : 1;
  const pw = Math.max(64, Math.round(viewW * ratio));
  const ph = Math.max(36, Math.round(viewH * ratio));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }
  applyMix(pose.mix, pose.over);
  uHurt.value = pose.hurt;
  uGlow.value = pose.glow;
  fog.color.setHex(pose.fogColor);
  const pd = emberPlaneDepth(viewW, viewH);
  fog.near = pd * 1.1;
  fog.far = pd * 5;
  const w = emberUnproject(pose.sx, pose.sy, pose.depth, viewW, viewH);
  posG.position.set(w.x, w.y, -pose.depth);
  yawG.rotation.set(0, -Math.PI / 2 + 0.42 + pose.yaw, 0);
  pitchG.rotation.set(-pose.pitch, 0, 0);
  rollG.rotation.set(0, 0, pose.roll);
  posG.updateMatrixWorld(true);
  camera.aspect = viewW / viewH;
  camera.position.set(0, 0, 0);
  camera.lookAt(0, 0, -1);
  camera.updateProjectionMatrix();
  fire.intensity = pose.glow * 60;
  bones.mouth?.getWorldPosition(fire.position);
  r.render(scene, camera);

  const at = (o: THREE.Object3D | undefined) => {
    if (!o) return { x: pose.sx, y: pose.sy };
    o.getWorldPosition(tmpV);
    const u = unitsPerPx(Math.max(0.5, -tmpV.z), viewH);
    return { x: viewW / 2 + tmpV.x / u, y: viewH / 2 - tmpV.y / u };
  };
  const m = at(bones.mouth);
  const c = at(bones.chest);
  const hl = at(bones.handL);
  const hr = at(bones.handR);
  const t = at(bones.tail);
  return {
    canvas: r.domElement, srcW: pw, srcH: ph,
    mouthX: m.x, mouthY: m.y, chestX: c.x, chestY: c.y,
    handX: (hl.x + hr.x) / 2, handY: (hl.y + hr.y) / 2, tailX: t.x, tailY: t.y,
    spanPx: SPAN / unitsPerPx(pose.depth, viewH),
  };
}

/** One-time radio portrait (roaring, three-quarter on) as a data URL; null until the model is ready. */
export function emberPortrait(): string | null {
  if (portraitUrl) return portraitUrl;
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  const S = 256;
  r.setPixelRatio(1);
  r.setSize(S, S, false);
  rendererW = 0;
  const mix = newEmberMix('Attack1');
  mix.layers[0].time = 0.7;
  applyMix(mix);
  uHurt.value = 0;
  uGlow.value = 0.4;
  posG.position.set(0, 0, -10);
  yawG.rotation.set(0, -0.6, 0);
  pitchG.rotation.set(0, 0, 0);
  rollG.rotation.set(0, 0, 0);
  posG.updateMatrixWorld(true);
  fire.intensity = 5;
  bones.mouth?.getWorldPosition(fire.position);
  const head = bones.head?.getWorldPosition(tmpV) ?? tmpV.set(0, 1, -8);
  camera.aspect = 1;
  camera.position.set(head.x - 0.3, head.y + 0.1, head.z + 2.1);
  camera.lookAt(head.x - 0.3, head.y - 0.05, head.z);
  camera.updateProjectionMatrix();
  scene.fog = null;
  r.render(scene, camera);
  scene.fog = fog;
  try {
    portraitUrl = r.domElement.toDataURL('image/png');
  } catch {
    portraitUrl = null;
  }
  return portraitUrl;
}
