/**
 * Stage 1-2 mid-boss "CHOVAR KO GIDDHA": a giant vulture, live 3D with a full skeleton and 27 clips.
 * public/assets/models/boss_vulture(_lite).glb = vulture.glb baked by scratch/make_boss_gator.mjs (8.6k triangles).
 * Model space: nose = +Z, wings along X, back = +Y, feet at y = 0.
 *
 * World/camera space: a real perspective camera at the origin looks down -Z onto the jungle. The jets' flight plane
 * sits at depth planeDepth(); the bird can dive deep below it (small, hazed by fog, out of the jets' reach) or rise
 * past it toward the lens (huge). Full-viewport transparent renderer composited by the shmup stage.
 */
import * as THREE from 'three';
import { isTouchDevice, useFullModels } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const FOV = 40;
/** wingspan in world units */
export const VULTURE_SPAN = 8;
/** height of the body's middle above the feet, in model metres (the bird turns about it) */
const BODY_Y = 0.42;

export type VultureClip =
  | 'Attack' | 'BR_Idle1' | 'BR_Idle2' | 'BR_Idle3' | 'BR_Idle_ScratchL' | 'BR_Idle_ScratchR' | 'BR_Sitting' | 'Dead' | 'Death'
  | 'Eating' | 'Fly_Diving' | 'Fly_Gliding' | 'Fly_Landing' | 'Fly_TakeOff' | 'Fly_Up' | 'Flying' | 'Idle1' | 'Idle2' | 'Idle3'
  | 'Idle_Angry' | 'Idle_ScratchL' | 'Idle_ScratchR' | 'Sitting' | 'Turn_Left' | 'Turn_Right' | 'Walk1' | 'Walk2';

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
let portraitUrl: string | null = null;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 200);
const yawG = new THREE.Group(); // heading in the screen plane (0 = nose up the screen)
const pitchG = new THREE.Group(); // + = nose toward the camera (climbing)
const rollG = new THREE.Group(); // + = right wing dips
const base = new THREE.Group(); // model (+Z nose, +Y back) -> world (nose +Y, back toward the lens +Z)
yawG.add(pitchG);
pitchG.add(rollG);
rollG.add(base);
scene.add(yawG);
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const uHurt = { value: 0 };
/** where the chest is when it just stands there: clips that travel (take-off, landing, death) are held to it */
const chestRest = new THREE.Vector3();
const holder = new THREE.Group();
const rootShift = new THREE.Group();
let mixer: THREE.AnimationMixer | null = null;
const actions = new Map<string, THREE.AnimationAction>();
const bones: Partial<Record<'head' | 'neck' | 'wingL' | 'wingR' | 'footL' | 'footR' | 'chest', THREE.Object3D>> = {};

{
  scene.add(new THREE.HemisphereLight(0xe6f4ff, 0x4a4438, 2.3));
  const sun = new THREE.DirectionalLight(0xfff0d0, 3);
  sun.position.set(-6, 9, 14);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffb070, 1.3);
  rim.position.set(8, -6, 4);
  scene.add(rim);
  scene.fog = new THREE.Fog(0x4f7d5e, 18, 95); // the deeper (nearer the jungle) the hazier
  base.rotation.set(Math.PI / 2, 0, Math.PI, 'ZYX');
}

onCanvasCacheReset(() => dropRenderer());

/** loaded OR failed: nothing more is coming (the stage loader stops waiting) */
export function vultureSettled(): boolean {
  return loadState === 'ready' || loadState === 'failed';
}

export function clipLength(clip: VultureClip): number {
  return actions.get(clip)?.getClip().duration ?? 1.6;
}

export function ensureVultureModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(useFullModels() ? '/assets/models/boss_vulture.glb' : '/assets/models/boss_vulture_lite.glb');
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(root, true).getSize(tmpV);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = false; // skinned: the bind-pose bounds don't follow the wings
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.metalness = 0; // feathers (there is no environment map to reflect)
        mat.roughness = 0.8;
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uHurt = uHurt;
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uHurt;')
            .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.35, 0.15) * gl_FragColor.a, uHurt * 0.16);');
        };
      }
      const n = o.name;
      if (n.startsWith('Head_')) bones.head = o;
      else if (n.startsWith('Neck3')) bones.neck = o;
      else if (n.startsWith('Chest')) bones.chest = o;
      else if (/^FingMid\.?L/.test(n)) bones.wingL = o;
      else if (/^FingMid\.?R/.test(n)) bones.wingR = o;
      else if (/^Foot\.?L/.test(n)) bones.footL = o;
      else if (/^Foot\.?R/.test(n)) bones.footR = o;
    });
    mixer = new THREE.AnimationMixer(root);
    for (const c of gltf.animations) {
      const a = mixer.clipAction(c);
      a.play();
      a.setEffectiveWeight(0);
      actions.set(c.name, a);
    }
    holder.scale.setScalar(VULTURE_SPAN / Math.max(1e-6, size.x));
    root.position.y -= BODY_Y;
    rootShift.add(root);
    holder.add(rootShift);
    base.add(holder);
    const rest = new ClipMix();
    rest.layers = [{ clip: 'Idle1', time: 0, weight: 1, rate: 0, once: true }];
    applyMix(rest);
    if (bones.chest) chestLocal(chestRest);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[vulture] model load failed', err);
      loadState = 'failed';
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
    rendererW = 0;
    rendererH = 0;
    idleTimer = window.setInterval(() => {
      if (renderer && performance.now() - lastUse > GL_IDLE_MS) dropRenderer();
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

/** World units per screen px at a given depth (distance from the lens). */
function unitsPerPx(depth: number, viewH: number): number {
  return (2 * depth * Math.tan(((FOV / 2) * Math.PI) / 180)) / viewH;
}

/** Depth of the jets' flight plane: the wingspan there is ~42% of the screen's short-ish side. */
export function planeDepth(viewW: number, viewH: number): number {
  const spanPx = 0.42 * Math.min(viewW, viewH * 1.45);
  return VULTURE_SPAN / (spanPx * unitsPerPx(1, viewH));
}

export function vultureProject(x: number, y: number, depth: number, viewW: number, viewH: number): { sx: number; sy: number; pxPerUnit: number } {
  const u = unitsPerPx(depth, viewH);
  return { sx: viewW / 2 + x / u, sy: viewH / 2 - y / u, pxPerUnit: 1 / u };
}

export function vultureUnproject(sx: number, sy: number, depth: number, viewW: number, viewH: number): { x: number; y: number } {
  const u = unitsPerPx(depth, viewH);
  return { x: (sx - viewW / 2) * u, y: -(sy - viewH / 2) * u };
}

/** The clips being mixed: a new one fades in over all the others, so a change never snaps. */
export class ClipMix {
  layers: Array<{ clip: VultureClip; time: number; weight: number; rate: number; once: boolean }> = [{ clip: 'Flying', time: 0, weight: 1, rate: 1, once: false }];
  private fade = 0.3;

  get clip(): VultureClip {
    return this.layers[this.layers.length - 1].clip;
  }

  /** seconds into the current clip */
  get time(): number {
    return this.layers[this.layers.length - 1].time;
  }

  play(clip: VultureClip, o: { rate?: number; fade?: number; from?: number; once?: boolean; restart?: boolean } = {}): void {
    const cur = this.layers[this.layers.length - 1];
    if (cur.clip === clip) {
      cur.rate = o.rate ?? 1;
      if (o.restart) cur.time = o.from ?? 0;
      return;
    }
    const i = this.layers.findIndex((l) => l.clip === clip);
    const old = i >= 0 ? this.layers.splice(i, 1)[0] : null; // (still fading out: carry on from there)
    this.layers.push({ clip, time: o.from ?? (o.once ? 0 : old?.time ?? 0), weight: old?.weight ?? 0, rate: o.rate ?? 1, once: !!o.once });
    this.fade = Math.max(0.05, o.fade ?? 0.3);
  }

  update(dt: number): void {
    const cur = this.layers[this.layers.length - 1];
    for (const l of this.layers) l.time += dt * l.rate;
    const w = Math.min(1, cur.weight + dt / this.fade);
    const rest = 1 - cur.weight;
    for (const l of this.layers) if (l !== cur) l.weight *= rest > 0 ? (1 - w) / rest : 0;
    cur.weight = w;
    this.layers = this.layers.filter((l) => l === cur || l.weight > 0.004);
  }
}

export interface VulturePose {
  /** world position: x/y in units, depth = distance below the lens (larger = deeper toward the jungle) */
  x: number;
  y: number;
  depth: number;
  heading: number;
  pitch: number;
  roll: number;
  mix: ClipMix;
  hurt: number;
}

export interface VultureFrame {
  canvas: HTMLCanvasElement;
  srcW: number;
  srcH: number;
  /** beak (screen px) and the unit direction it points in */
  mouthX: number;
  mouthY: number;
  dirX: number;
  dirY: number;
  bodyX: number;
  bodyY: number;
  /** wing tips and talons (screen px) */
  wings: Array<{ x: number; y: number }>;
  feet: { x: number; y: number };
  /** on-screen wingspan */
  spanPx: number;
}

/** the chest's place in the holder's space */
function chestLocal(out: THREE.Vector3): THREE.Vector3 {
  holder.updateWorldMatrix(true, true);
  return holder.worldToLocal((bones.chest as THREE.Object3D).getWorldPosition(out));
}

const TRAVELS: VultureClip[] = ['Fly_TakeOff', 'Fly_Landing', 'Death', 'Dead'];
function applyMix(mix: ClipMix): void {
  for (const [name, a] of actions) {
    const l = mix.layers.find((q) => q.clip === name);
    a.enabled = !!l;
    a.setEffectiveWeight(l?.weight ?? 0);
    if (!l) continue;
    const d = a.getClip().duration;
    a.paused = false;
    a.time = l.once ? Math.max(0, Math.min(d - 1e-3, l.time)) : ((l.time % d) + d) % d;
  }
  mixer?.update(0);
  // the stage moves the bird: a clip's own travel is taken out, as far as that clip is mixed in
  rootShift.position.set(0, 0, 0);
  const w = mix.layers.reduce((n, l) => n + (TRAVELS.includes(l.clip) ? l.weight : 0), 0);
  if (w > 0 && bones.chest) {
    chestLocal(tmpV).sub(chestRest).multiplyScalar(-w);
    rootShift.position.copy(tmpV);
  }
}

export function renderVulture(viewW: number, viewH: number, pose: VulturePose): VultureFrame | null {
  ensureVultureModel();
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  lastUse = performance.now();
  const ratio = isTouchDevice() ? 0.7 : 1;
  const pw = Math.max(64, Math.round(viewW * ratio));
  const ph = Math.max(36, Math.round(viewH * ratio));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }
  applyMix(pose.mix);
  uHurt.value = pose.hurt;
  yawG.position.set(pose.x, pose.y, -pose.depth);
  yawG.rotation.set(0, 0, pose.heading);
  pitchG.rotation.set(pose.pitch, 0, 0);
  rollG.rotation.set(0, pose.roll, 0);
  yawG.updateMatrixWorld(true);

  camera.aspect = viewW / viewH;
  camera.position.set(0, 0, 0);
  camera.lookAt(0, 0, -1);
  camera.updateProjectionMatrix();
  r.render(scene, camera);

  const at = (o: THREE.Object3D | undefined) => {
    if (!o) return vultureProject(pose.x, pose.y, pose.depth, viewW, viewH);
    o.getWorldPosition(tmpV2);
    return vultureProject(tmpV2.x, tmpV2.y, Math.max(0.5, -tmpV2.z), viewW, viewH);
  };
  const head = at(bones.head);
  const neck = at(bones.neck);
  const bp = at(bones.chest);
  let dx = head.sx - neck.sx;
  let dy = head.sy - neck.sy;
  const dl = Math.hypot(dx, dy);
  if (dl < 2) {
    dx = -Math.sin(pose.heading);
    dy = -Math.cos(pose.heading);
  } else {
    dx /= dl;
    dy /= dl;
  }
  const beak = 0.12 * VULTURE_SPAN * 0.54 * head.pxPerUnit;
  const wl = at(bones.wingL);
  const wr = at(bones.wingR);
  const fl = at(bones.footL);
  const fr = at(bones.footR);
  return {
    canvas: r.domElement, srcW: pw, srcH: ph,
    mouthX: head.sx + dx * beak, mouthY: head.sy + dy * beak, dirX: dx, dirY: dy,
    bodyX: bp.sx, bodyY: bp.sy,
    wings: [{ x: wl.sx, y: wl.sy }, { x: wr.sx, y: wr.sy }],
    feet: { x: (fl.sx + fr.sx) / 2, y: (fl.sy + fr.sy) / 2 },
    spanPx: VULTURE_SPAN * bp.pxPerUnit,
  };
}

/** One-time radio portrait (its angry face, head-on) as a data URL; null until the model is ready. */
export function vulturePortrait(): string | null {
  if (portraitUrl) return portraitUrl;
  if (loadState !== 'ready') return null;
  const r = getRenderer();
  if (!r) return null;
  const S = 256;
  r.setPixelRatio(1);
  r.setSize(S, S, false);
  const mix = new ClipMix();
  mix.layers = [{ clip: 'Idle_Angry', time: 1.6, weight: 1, rate: 0, once: true }];
  applyMix(mix);
  uHurt.value = 0;
  // standing upright, three-quarter on, and the lens right up at its head
  yawG.position.set(0, 0, -10);
  yawG.rotation.set(0, 0, Math.PI);
  pitchG.rotation.set(Math.PI / 2, 0, 0);
  rollG.rotation.set(0, 0, 0.55);
  yawG.updateMatrixWorld(true);
  const head = bones.head?.getWorldPosition(tmpV) ?? tmpV.set(0, 1, -10);
  camera.aspect = 1;
  camera.position.set(head.x, head.y - 0.05, head.z + 2.3);
  camera.lookAt(head.x, head.y - 0.05, head.z);
  camera.updateProjectionMatrix();
  const fog = scene.fog;
  scene.fog = null;
  r.render(scene, camera);
  scene.fog = fog;
  try {
    portraitUrl = r.domElement.toDataURL('image/png');
  } catch {
    portraitUrl = null;
  }
  rollG.rotation.set(0, 0, 0);
  rendererW = 0;
  return portraitUrl;
}
