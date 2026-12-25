/**
 * Live 3D wildlife for the True Final Stage (Himalayas): the rigged snow leopard and red deer stag, rendered every
 * frame through a real perspective camera (same approach as the old street rhinos).
 *
 * - full-detail models (300k triangles, 2048 px textures) on PCs; phones / tablets load a 90k-triangle, 1024 px
 *   version (Safari on iPhone drops the whole page when it runs out of GPU memory)
 * - every clip of each model is available (leopard: idle / walk / run / sit / pounce, deer: idle / walk / run /
 *   look-around / jump); the game passes the current clip + its time and the previous clip for a smooth crossfade
 * - 3-axis rotation (heading, slope pitch, bank into turns), camera parallax from the screen position, a real soft
 *   shadow on an invisible ground plane
 * - budget: ONE shared offscreen WebGLRenderer for both species (iPhones have a WebGL context limit), created lazily,
 *   released after a few idle seconds, rebuilt after a context loss / GPU reset
 */
import * as THREE from 'three';
import { isTouchDevice, useFullModels } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

/** 'snowman': the static breakable snowmen of the Final Stage hidden cave (no clips) */
export type Species = 'leopard' | 'deer' | 'snowman' | 'boar' | 'hyena' | 'jaguar' | 'bear' | PetSpecies | 'cage' | FlockSpecies | 'croc' | 'eagle';
/** ambient creatures drawn in batches (drawFlock3D): street birds, Chitwan river fish */
export type FlockSpecies = 'bird' | 'fish' | 'boa' | CreatureSpecies;
/** the 18-creatures pack: Chitwan river / jungle and the Stage 2-2 run & gun show-off animals */
export type CreatureSpecies = 'duck' | 'koi' | 'turtle' | 'rabbit' | 'crab' | 'elephant';
/** Stage 1-1 / 2-1 caged street animals (freed by the heroes, they help fight) and their steel cage (static, no clips) */
export type PetSpecies = 'labrador' | 'golden' | 'badger' | 'dachshund' | 'mainecoon';
export type PetClip = 'eat' | 'wag-tail' | 'sniff' | 'stretch' | 'act-cute' | 'sleep';
export type LeopardClip = 'idle' | 'walk' | 'run' | 'sit' | 'pounce';
export type DeerClip = 'idle' | 'walk' | 'run' | 'look-around' | 'jump';
/** Stage 4 Chitwan predators: boar (sniff, death), hyena (alert, death), jaguar (pounce, lie-down), bear (roar, lie-down) */
export type ChitwanClip = 'sniff' | 'death' | 'alert' | 'lie-down' | 'roar';
export type WildClip = LeopardClip | DeerClip | ChitwanClip | PetClip;

interface SpeciesDef {
  url: string;
  liteUrl: string;
  /** clips that play once and hold their last frame */
  once: string[];
  /** frame around the ground point, in metres: above (leaps), below, half width */
  up: number;
  down: number;
  half: number;
  /** clips whose own forward drift of the 'root' bone is cancelled (the game moves the animal instead) */
  pinZ?: string[];
}

const DEFS: Record<Species, SpeciesDef> = {
  leopard: { url: '/assets/models/snow_leopard.glb', liteUrl: '/assets/models/snow_leopard_lite.glb', once: ['pounce'], up: 2.7, down: 0.8, half: 2.5 },
  snowman: { url: '/assets/models/cave_snowman.glb', liteUrl: '/assets/models/cave_snowman_lite.glb', once: [], up: 2.2, down: 0.6, half: 1.3 },
  boar: { url: '/assets/models/wild_boar.glb', liteUrl: '/assets/models/wild_boar_lite.glb', once: ['death'], up: 2.0, down: 0.7, half: 1.9 },
  hyena: { url: '/assets/models/striped_hyena.glb', liteUrl: '/assets/models/striped_hyena_lite.glb', once: ['death'], up: 2.0, down: 0.7, half: 1.8 },
  jaguar: { url: '/assets/models/jaguar.glb', liteUrl: '/assets/models/jaguar_lite.glb', once: ['pounce', 'lie-down'], up: 2.8, down: 0.8, half: 2.4, pinZ: ['pounce'] },
  bear: { url: '/assets/models/grizzly_bear.glb', liteUrl: '/assets/models/grizzly_bear_lite.glb', once: ['lie-down'], up: 2.6, down: 0.8, half: 2.4 },
  deer: { url: '/assets/models/red_deer_stag.glb', liteUrl: '/assets/models/red_deer_stag_lite.glb', once: ['jump'], up: 4.3, down: 0.8, half: 2.9 },
  labrador: { url: '/assets/models/pet_labrador.glb', liteUrl: '/assets/models/pet_labrador_lite.glb', once: [], up: 1.15, down: 0.45, half: 0.85 },
  golden: { url: '/assets/models/pet_golden.glb', liteUrl: '/assets/models/pet_golden_lite.glb', once: [], up: 1.15, down: 0.45, half: 0.85 },
  badger: { url: '/assets/models/pet_badger.glb', liteUrl: '/assets/models/pet_badger_lite.glb', once: [], up: 0.75, down: 0.3, half: 0.7 },
  dachshund: { url: '/assets/models/pet_dachshund.glb', liteUrl: '/assets/models/pet_dachshund_lite.glb', once: [], up: 0.75, down: 0.3, half: 0.6 },
  mainecoon: { url: '/assets/models/pet_mainecoon.glb', liteUrl: '/assets/models/pet_mainecoon_lite.glb', once: [], up: 1.1, down: 0.4, half: 0.75 },
  cage: { url: '/assets/models/street_cage.glb', liteUrl: '/assets/models/street_cage.glb', once: [], up: 1.35, down: 0.45, half: 1.15 },
  // (metres of the raw model: the callers scale them to life size)
  bird: { url: '/assets/models/ambient_birds.glb', liteUrl: '/assets/models/ambient_birds.glb', once: [], up: 0.3, down: 0.3, half: 0.3 },
  fish: { url: '/assets/models/ambient_fish.glb', liteUrl: '/assets/models/ambient_fish.glb', once: [], up: 1.2, down: 1.2, half: 1.3 },
  boa: { url: '/assets/models/titanoboa.glb', liteUrl: '/assets/models/titanoboa_lite.glb', once: [], up: 1.4, down: 0.4, half: 2.2 },
  // (metric models: frames in metres around the ground / body point)
  duck: { url: '/assets/models/creature_duck.glb', liteUrl: '/assets/models/creature_duck_lite.glb', once: [], up: 0.5, down: 0.12, half: 0.4 },
  koi: { url: '/assets/models/creature_koi.glb', liteUrl: '/assets/models/creature_koi_lite.glb', once: [], up: 0.25, down: 0.25, half: 0.45 },
  turtle: { url: '/assets/models/creature_turtle.glb', liteUrl: '/assets/models/creature_turtle_lite.glb', once: [], up: 0.2, down: 0.1, half: 0.3 },
  rabbit: { url: '/assets/models/creature_rabbit.glb', liteUrl: '/assets/models/creature_rabbit_lite.glb', once: [], up: 0.55, down: 0.08, half: 0.4 },
  crab: { url: '/assets/models/creature_crab.glb', liteUrl: '/assets/models/creature_crab_lite.glb', once: [], up: 0.12, down: 0.05, half: 0.22 },
  // Mahanayak's pets (model units, drawn ~3x: a 3 m mugger); room below for the belly-up flip
  eagle: { url: '/assets/models/creature_eagle.glb', liteUrl: '/assets/models/creature_eagle_lite.glb', once: ['04_Takeoff', '07_Land', '08_Attack_Dive', '10_Screech', '11_Hit', '12_Death'], up: 1, down: 1, half: 1.2 },
  croc: { url: '/assets/models/boss_croc.glb', liteUrl: '/assets/models/boss_croc_lite.glb', once: ['07_Attack_Bite', '09_Attack_Tail_Whip', '11_Hit', '10_Roar_Hiss'], up: 0.95, down: 0.5, half: 1.75 },
  elephant: { url: '/assets/models/creature_elephant.glb', liteUrl: '/assets/models/creature_elephant_lite.glb', once: [], up: 3.8, down: 0.4, half: 3.4 },
};

interface SpeciesData {
  state: 'idle' | 'loading' | 'ready' | 'failed';
  template: THREE.Group | null;
  clips: Map<string, THREE.AnimationClip>;
}
const data: Record<Species, SpeciesData> = {
  leopard: { state: 'idle', template: null, clips: new Map() },
  deer: { state: 'idle', template: null, clips: new Map() },
  snowman: { state: 'idle', template: null, clips: new Map() },
  boar: { state: 'idle', template: null, clips: new Map() },
  hyena: { state: 'idle', template: null, clips: new Map() },
  jaguar: { state: 'idle', template: null, clips: new Map() },
  bear: { state: 'idle', template: null, clips: new Map() },
  labrador: { state: 'idle', template: null, clips: new Map() },
  golden: { state: 'idle', template: null, clips: new Map() },
  badger: { state: 'idle', template: null, clips: new Map() },
  dachshund: { state: 'idle', template: null, clips: new Map() },
  mainecoon: { state: 'idle', template: null, clips: new Map() },
  cage: { state: 'idle', template: null, clips: new Map() },
  bird: { state: 'idle', template: null, clips: new Map() },
  fish: { state: 'idle', template: null, clips: new Map() },
  boa: { state: 'idle', template: null, clips: new Map() },
  duck: { state: 'idle', template: null, clips: new Map() },
  koi: { state: 'idle', template: null, clips: new Map() },
  turtle: { state: 'idle', template: null, clips: new Map() },
  rabbit: { state: 'idle', template: null, clips: new Map() },
  crab: { state: 'idle', template: null, clips: new Map() },
  elephant: { state: 'idle', template: null, clips: new Map() },
  croc: { state: 'idle', template: null, clips: new Map() },
  eagle: { state: 'idle', template: null, clips: new Map() },
};

interface Rig {
  species: Species;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  used: number;
  /** the skeleton's 'root' bone and its z at the start of each pinned clip */
  rootBone: THREE.Object3D | null;
  pinRest: Map<string, number>;
  /** bird: the two wing-root bones (scaled down to fold the wings against the body while it pecks) */
  wings: THREE.Object3D[];
}
const rigs = new Map<string, Rig>();
let cloneFn: ((o: THREE.Object3D) => THREE.Object3D) | null = null;

let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
const FOV = 26;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 120);
const SUN_DIR = new THREE.Vector3(-0.85, 1.5, -0.55).normalize();
const sun = new THREE.DirectionalLight(0xfff4e6, 0.55);
const shadowGround = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.4, transparent: true, depthWrite: false })
);
const tmpV = new THREE.Vector3();
{
  // cold, bright Himalayan light: blue sky fill, warm low sun key, cool rim to separate the fur from the snow
  scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x6f6a66, 1.7));
  sun.castShadow = true;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(sun.target);
  const key = new THREE.DirectionalLight(0xfff0dc, 2.3);
  key.position.set(-1.2, 2.2, 2.0);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc6d8ff, 1.0);
  rim.position.set(1.5, 1.4, -1.6);
  scene.add(rim);
  shadowGround.rotation.x = -Math.PI / 2;
  shadowGround.position.y = 0.002;
  shadowGround.receiveShadow = true;
  shadowGround.renderOrder = -1;
  scene.add(shadowGround);
}

onCanvasCacheReset(() => dropRenderer());

export function wildModelReady(s: Species): boolean {
  return data[s].state === 'ready';
}
export function wildModelsFailed(s: Species): boolean {
  return data[s].state === 'failed';
}
/** loaded OR failed for both species: nothing more is coming (the stage loader stops waiting) */
export function wildModelsSettled(): boolean {
  return (['leopard', 'deer'] as Species[]).every((s) => data[s].state === 'ready' || data[s].state === 'failed');
}
/** every species in the list has loaded or failed (stage loader gate) */
export function speciesSettled(list: Species[]): boolean {
  return list.every((s) => data[s].state === 'ready' || data[s].state === 'failed');
}
export function clipDuration(s: Species, clip: WildClip): number {
  return data[s].clips.get(clip)?.duration ?? 1;
}

export function ensureWildModels(): void {
  ensureSpecies('leopard');
  ensureSpecies('deer');
}

export function ensureSpecies(s: Species): void {
  {
    const d = data[s];
    if (d.state !== 'idle') return;
    d.state = 'loading';
    void loadSpecies(s).then(
      () => {
        d.state = 'ready';
      },
      (err) => {
        console.warn(`[wildlife3d] ${s} model load failed`, err);
        d.state = 'failed';
      }
    );
  }
}

async function loadSpecies(s: Species): Promise<void> {
  const [{ GLTFLoader }, { MeshoptDecoder }, SkeletonUtils] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    import('three/examples/jsm/utils/SkeletonUtils.js'),
  ]);
  cloneFn = (o) => SkeletonUtils.clone(o);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const def = DEFS[s];
  const gltf = await loader.loadAsync(useFullModels() ? def.url : def.liteUrl);
  const d = data[s];
  for (const c of gltf.animations) d.clips.set(c.name, c);
  const model = gltf.scene;
  if (s === 'bird') {
    // the file is a flock of five: keep bird 01 (body + beak), the others are separate skinned meshes
    const drop: THREE.Object3D[] = [];
    model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.name !== 'mesh_0' && o.name !== 'mesh_1') drop.push(o);
    });
    for (const o of drop) o.removeFromParent();
  }
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = s !== 'boa';
      m.receiveShadow = false;
      m.frustumCulled = false; // skinned: the bind-pose bounds don't follow leaps
      if (s === 'cage') {
        // untextured steel: with no environment map a very metallic surface renders almost black, so it is drawn as
        // brushed galvanised steel lit by the scene's lights instead
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          const sm = mat as THREE.MeshStandardMaterial;
          if (sm.isMeshStandardMaterial) {
            sm.color.setRGB(0.62, 0.64, 0.66);
            sm.metalness = 0.35;
            sm.roughness = 0.38;
          }
        }
        m.receiveShadow = true;
      }
    }
  });
  // metric models standing on y = 0; the head points along +Z: turn it to face +X (screen-right), centre it on x/z = 0
  const holder = new THREE.Group();
  // (the bird model looks down -Z; the titanoboa already lies along X with its head at -X = screen-left)
  holder.rotation.y = s === 'bird' ? -Math.PI / 2 : s === 'boa' ? 0 : s === 'koi' ? Math.PI : Math.PI / 2; // (the koi swims along -X)
  holder.add(model);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder, true);
  const c = box.getCenter(new THREE.Vector3());
  holder.position.set(-c.x, -box.min.y, -c.z);
  const root = new THREE.Group();
  root.add(holder);
  d.template = root;
}

function acquire(id: string, s: Species): Rig | null {
  const have = rigs.get(id);
  if (have && have.species === s) return have;
  const d = data[s];
  if (!d.template || !cloneFn) return null;
  // reuse a rig of this species nobody has drawn for a moment (cloning a skinned model mid-fight is a hitch)
  const t = performance.now();
  for (const [oid, r] of rigs) {
    if (r.species === s && t - r.used > 1500) {
      rigs.delete(oid);
      for (const a of r.actions.values()) {
        a.reset();
        a.play();
        a.setEffectiveWeight(0);
      }
      r.root.position.set(0, 0, 0);
      r.root.rotation.set(0, 0, 0);
      r.root.scale.set(1, 1, 1);
      for (const w of r.wings) w.scale.setScalar(1);
      r.used = t;
      rigs.set(id, r);
      return r;
    }
  }
  const root = cloneFn(d.template) as THREE.Group;
  const model = root.children[0].children[0];
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const [name, clip] of d.clips) {
    const a = mixer.clipAction(clip);
    if (DEFS[s].once.includes(name)) {
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
    }
    a.play();
    a.setEffectiveWeight(0);
    actions.set(name, a);
  }
  let rootBone: THREE.Object3D | null = null;
  model.traverse((o) => {
    if (!rootBone && o.name === 'root') rootBone = o;
  });
  const pinRest = new Map<string, number>();
  for (const name of DEFS[s].pinZ ?? []) {
    const clip = d.clips.get(name);
    const track = clip?.tracks.find((t) => t.name === 'root.position');
    if (track) pinRest.set(name, track.values[2]);
  }
  const wings: THREE.Object3D[] = [];
  if (s === 'bird') {
    model.traverse((o) => {
      if (/Bird_01_Bone00[15]/.test(o.name)) wings.push(o);
    });
  }
  const rig: Rig = { species: s, root, mixer, actions, used: performance.now(), rootBone, pinRest, wings };
  rigs.set(id, rig);
  return rig;
}

/** Forget animals that have not been drawn for a while (they left / were removed). */
function sweep(now: number): void {
  const newest = new Map<Species, Rig>();
  for (const rig of rigs.values()) {
    const n = newest.get(rig.species);
    if (!n || rig.used > n.used) newest.set(rig.species, rig);
  }
  for (const [id, rig] of rigs) {
    if (newest.get(rig.species) === rig) continue;
    if (now - rig.used > 20000) {
      rig.mixer.stopAllAction();
      rig.mixer.uncacheRoot(rig.mixer.getRoot());
      rigs.delete(id);
    }
  }
}

function dropRenderer(): void {
  if (!renderer) return;
  try {
    renderer.dispose();
    releaseGlCanvas(renderer.domElement);
    renderer.forceContextLoss();
  } catch {
    /* already lost */
  }
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  renderer = null;
  rendererW = rendererH = 0;
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    try {
      const canvas = document.createElement('canvas');
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isTouchDevice(), powerPreference: 'high-performance' });
      watchGlCanvas(renderer.domElement);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch {
      renderer = null;
      return null;
    }
  }
  if (idleTimer === null) {
    idleTimer = window.setInterval(() => {
      const now = performance.now();
      sweep(now);
      if (now - lastUse > GL_IDLE_MS) {
        dropRenderer();
        if (idleTimer !== null) window.clearInterval(idleTimer);
        idleTimer = null;
      }
    }, 2000);
  }
  return renderer;
}

export interface WildDrawOpts {
  id: string;
  species: Species;
  /** screen x of the body centre / screen y of the ground under it */
  screenX: number;
  groundY: number;
  /** CSS px per metre at this depth */
  pxPerM: number;
  clip: WildClip;
  /** seconds into `clip` (looping clips wrap, one-shot clips clamp) */
  time: number;
  /** crossfade: the clip being faded out, its time, and the weight of `clip` (1 = fully blended in) */
  prevClip?: WildClip;
  prevTime?: number;
  blend?: number;
  /** heading: 0 = facing screen-right, PI = screen-left, +PI/2 = straight at the camera */
  yaw: number;
  pitch: number;
  roll: number;
  /** camera azimuth (parallax) and elevation, radians */
  azimuth: number;
  elevation: number;
  flash?: number;
  tint?: boolean;
  /** 0..1 fade (leaving / spawning at the screen edge) */
  alpha?: number;
  /** 0..1 collapse (a smashed snowman slumps down and spreads) */
  squash?: number;
  /** raise the body (metres): keeps the hind feet on the ground while a cat rears up (big pitch) */
  lift?: number;
}

function clipTime(s: Species, clip: string, t: number): number {
  const dur = data[s].clips.get(clip)?.duration ?? 1;
  if (DEFS[s].once.includes(clip)) return Math.max(0, Math.min(dur - 1e-4, t));
  return ((t % dur) + dur) % dur;
}

/** Pose, render and composite one animal. Returns false when 3D is unavailable (the caller draws nothing). */
export function drawWild3D(ctx: CanvasRenderingContext2D, o: WildDrawOpts): boolean {
  ensureSpecies(o.species);
  if (data[o.species].state !== 'ready') return false;
  const rig = acquire(o.id, o.species);
  if (!rig) return false;
  const r = getRenderer();
  if (!r) return false;
  const now = performance.now();
  lastUse = now;
  rig.used = now;

  // ---- pose: explicit clip times + weights (pause-safe: nothing advances on its own) ----
  const blend = o.prevClip && o.prevClip !== o.clip ? Math.max(0, Math.min(1, o.blend ?? 1)) : 1;
  for (const [name, a] of rig.actions) {
    let w = 0;
    let t = 0;
    if (name === o.clip) {
      w = blend;
      t = o.time;
    } else if (name === o.prevClip && blend < 1) {
      w = 1 - blend;
      t = o.prevTime ?? 0;
    }
    a.enabled = w > 0;
    a.setEffectiveWeight(w);
    if (w > 0) {
      a.paused = false;
      a.time = clipTime(o.species, name, t);
    }
  }
  rig.mixer.update(0);
  const pinZ = rig.pinRest.get(o.clip);
  if (pinZ !== undefined && rig.rootBone) rig.rootBone.position.z = pinZ; // cancel the clip's own lunge: the game moves it
  rig.root.rotation.set(o.roll, -o.yaw, o.pitch, 'YXZ');
  rig.root.position.y = o.lift ?? 0;
  const sq = Math.max(0, Math.min(1, o.squash ?? 0));
  rig.root.scale.set(1 + sq * 0.45, Math.max(0.05, 1 - sq * 0.9), 1 + sq * 0.45);
  rig.root.updateMatrixWorld(true);

  // ---- framing (1 unit = 1 metre) ----
  const def = DEFS[o.species];
  const k = o.pxPerM;
  const cssW = Math.ceil(def.half * 2 * k);
  const above = def.up * k;
  const cssH = Math.ceil(above + def.down * k);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
  const pw = Math.max(2, Math.round(cssW * pr));
  const ph = Math.max(2, Math.round(cssH * pr));
  // grow-only drawing buffer (resizing a WebGL canvas reallocates it): render into the bottom-left viewport
  if (pw > rendererW || ph > rendererH) {
    rendererW = Math.max(rendererW, Math.ceil(pw / 64) * 64);
    rendererH = Math.max(rendererH, Math.ceil(ph / 64) * 64);
    r.setPixelRatio(1);
    r.setSize(rendererW, rendererH, false);
  }
  r.setViewport(0, 0, pw, ph);
  // clear only this picture's corner of the shared buffer (it only grows: a full clear per draw got costly)
  r.setScissor(0, 0, pw, ph);
  r.setScissorTest(true);
  const fovR = (FOV * Math.PI) / 180;
  const dist = cssH / k / (2 * Math.tan(fovR / 2));
  camera.aspect = cssW / cssH;
  camera.fov = FOV;
  const ce = Math.cos(o.elevation);
  // aim so the ground point (0,0,0) sits `above` px from the top of the frame
  const lookY = (above - cssH / 2) / k;
  camera.position.set(Math.sin(o.azimuth) * ce * dist, lookY + Math.sin(o.elevation) * dist, Math.cos(o.azimuth) * ce * dist);
  camera.lookAt(0, lookY, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // ---- real soft shadow ----
  const mapSize = isTouchDevice() ? 512 : 1024;
  if (sun.shadow.mapSize.x !== mapSize) {
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const sc = sun.shadow.camera;
  const ext = def.half * 1.3;
  sc.left = -ext;
  sc.right = ext;
  sc.top = def.up;
  sc.bottom = -ext;
  sc.near = 0.1;
  sc.far = 14;
  sc.updateProjectionMatrix();
  sun.position.copy(SUN_DIR).multiplyScalar(6);
  sun.target.position.set(0, 0, 0);
  sun.target.updateMatrixWorld();
  shadowGround.scale.set(def.half * 5, def.half * 5, 1);
  shadowGround.updateMatrixWorld();

  scene.add(rig.root);
  r.render(scene, camera);
  scene.remove(rig.root);

  // place the frame so the ground point lands exactly on (screenX, groundY)
  tmpV.set(0, 0, 0).project(camera);
  const gx = ((tmpV.x + 1) / 2) * cssW;
  const gy = ((1 - tmpV.y) / 2) * cssH;
  ctx.save();
  if (o.alpha !== undefined && o.alpha < 1) ctx.globalAlpha = Math.max(0, o.alpha);
  if (o.flash && o.flash > 0) {
    ctx.filter = o.tint ? 'sepia(1) saturate(6) hue-rotate(-50deg) brightness(1.1)' : `brightness(${(1 + o.flash * 5).toFixed(2)})`;
  }
  ctx.drawImage(r.domElement, 0, rendererH - ph, pw, ph, o.screenX - gx, o.groundY - gy, cssW, cssH);
  ctx.restore();
  return true;
}

// ------------------------------------------------------------------------------------------------------------------
// Batched ambient creatures: every bird of a flock / every fish on screen posed into ONE scene and rendered in ONE
// pass with an orthographic camera (1 unit = 1 CSS px), so a school of twelve fish costs one render + one blit.
// No real-time shadows here: the callers draw their own fixed, cheap blob shadows (independent of graphics options).

export interface FlockItem {
  id: string;
  /** screen point of the body centre (fish) / the ground under it (bird) */
  sx: number;
  sy: number;
  /** CSS px per model unit */
  scale: number;
  /** seconds into the species' clip (looping) */
  time: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** model units the body is raised above sy (hops, flight) */
  lift?: number;
  /** bird: 0 = wings spread (flight clip as authored), 1 = folded against the body */
  fold?: number;
  /** the clip to play (default: the species' first clip) */
  clip?: string;
}

const flockScene = new THREE.Scene();
const flockCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 4000);
const flockHemi = new THREE.HemisphereLight(0xffffff, 0x5b5146, 1.9);
const flockKey = new THREE.DirectionalLight(0xfff2dd, 2.2);
const flockPivots: THREE.Group[] = [];
{
  flockScene.add(flockHemi);
  flockKey.position.set(-0.6, 1.4, 1.2);
  flockScene.add(flockKey);
  flockScene.add(flockKey.target);
}

/**
 * Render a whole flock / school at once. `elevation` tilts the creatures' backs toward the viewer (the game's camera
 * looks down onto the street / water); `light` picks open daylight or the green-blue light under the river surface.
 */
export function drawFlock3D(
  ctx: CanvasRenderingContext2D,
  species: FlockSpecies,
  items: FlockItem[],
  o: { elevation: number; light?: 'day' | 'water' | 'night'; alpha?: number }
): boolean {
  if (items.length === 0) return true;
  ensureSpecies(species);
  if (data[species].state !== 'ready') return false;
  const r = getRenderer();
  if (!r) return false;
  const now = performance.now();
  lastUse = now;
  const def = DEFS[species];
  // screen rect covering every creature
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const it of items) {
    const rad = def.half * it.scale + 4;
    const up = (it.lift ?? 0) * it.scale;
    x0 = Math.min(x0, it.sx - rad);
    x1 = Math.max(x1, it.sx + rad);
    y0 = Math.min(y0, it.sy - up - rad);
    y1 = Math.max(y1, it.sy - up + rad);
  }
  x0 = Math.floor(x0);
  y0 = Math.floor(y0);
  const cssW = Math.min(2400, Math.ceil(x1 - x0));
  const cssH = Math.min(1600, Math.ceil(y1 - y0));
  if (cssW < 2 || cssH < 2) return true;
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
  const pw = Math.max(2, Math.round(cssW * pr));
  const ph = Math.max(2, Math.round(cssH * pr));
  if (pw > rendererW || ph > rendererH) {
    rendererW = Math.max(rendererW, Math.ceil(pw / 64) * 64);
    rendererH = Math.max(rendererH, Math.ceil(ph / 64) * 64);
    r.setPixelRatio(1);
    r.setSize(rendererW, rendererH, false);
  }
  r.setViewport(0, 0, pw, ph);
  // clear only this picture's corner of the shared buffer (it only grows: a full clear per draw got costly)
  r.setScissor(0, 0, pw, ph);
  r.setScissorTest(true);
  flockCam.left = x0;
  flockCam.right = x0 + cssW;
  flockCam.top = -y0;
  flockCam.bottom = -(y0 + cssH);
  flockCam.position.set(0, 0, 2000);
  flockCam.lookAt(0, 0, 0);
  flockCam.updateProjectionMatrix();
  flockCam.updateMatrixWorld();
  if (o.light === 'night') {
    // Stage 2-2's moonlit jungle: cool, dim fill and a pale moon key
    flockHemi.color.setRGB(0.55, 0.64, 0.86);
    flockHemi.groundColor.setRGB(0.1, 0.11, 0.16);
    flockHemi.intensity = 1.25;
    flockKey.intensity = 1.1;
  } else if (o.light === 'water') {
    flockHemi.color.setRGB(0.62, 0.86, 0.84);
    flockHemi.groundColor.setRGB(0.12, 0.2, 0.18);
    flockHemi.intensity = 1.5;
    flockKey.intensity = 1.1;
  } else {
    flockHemi.color.setRGB(1, 1, 1);
    flockHemi.groundColor.setRGB(0.36, 0.32, 0.27);
    flockHemi.intensity = 1.9;
    flockKey.intensity = 2.2;
  }
  let used = 0;
  for (const it of items) {
    const rig = acquire(it.id, species);
    if (!rig) continue;
    rig.used = now;
    const name = it.clip && rig.actions.has(it.clip) ? it.clip : (rig.actions.keys().next().value as string | undefined);
    for (const [n, a] of rig.actions) {
      const on = n === name;
      a.enabled = on;
      a.setEffectiveWeight(on ? 1 : 0);
      if (on) {
        a.paused = false;
        a.time = clipTime(species, n, it.time);
      }
    }
    rig.mixer.update(0);
    const fold = Math.max(0, Math.min(1, it.fold ?? 0));
    for (const w of rig.wings) w.scale.setScalar(1 - fold * 0.65);
    rig.root.rotation.set(it.roll, -it.yaw, it.pitch, 'YXZ');
    rig.root.position.set(0, it.lift ?? 0, 0);
    let pv = flockPivots[used];
    if (!pv) {
      pv = new THREE.Group();
      flockPivots[used] = pv;
    }
    pv.position.set(it.sx, -it.sy, it.sy); // lower on screen = nearer the viewer
    pv.rotation.set(o.elevation, 0, 0);
    pv.scale.setScalar(it.scale);
    pv.add(rig.root);
    flockScene.add(pv);
    used++;
  }
  flockScene.updateMatrixWorld(true);
  r.render(flockScene, flockCam);
  for (let i = 0; i < used; i++) {
    const pv = flockPivots[i];
    pv.clear();
    flockScene.remove(pv);
  }
  ctx.save();
  if (o.alpha !== undefined && o.alpha < 1) ctx.globalAlpha = Math.max(0, o.alpha);
  ctx.drawImage(r.domElement, 0, rendererH - ph, pw, ph, x0, y0, cssW, cssH);
  ctx.restore();
  return true;
}

// ------------------------------------------------------------------ the Chitwan titanoboa
export interface BoaDrawOpts {
  /** screen point under the middle of the coiled body (ctx space: x = screen px, y = game z) */
  sx: number;
  sy: number;
  /** CSS px per model unit */
  scale: number;
  /** seconds into the slither clip */
  time: number;
  /** 0 = head on the water, 1 = reared up high */
  rear: number;
  /** where it stares, relative to the head in screen px (x) and game z px (z); null = straight ahead */
  look: { dx: number; dz: number } | null;
  elevation: number;
  /** model units above the belly where the river surface cuts the body */
  waterY: number;
}

const boaScene = new THREE.Scene();
const boaCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 4000);
const boaPivot = new THREE.Group();
/**
 * The boa has its own small renderer (not the shared one: copying that big shared buffer every frame was costly, and the
 * old two-pass draw, a clipped dim silhouette then the clipped skin, now and then lost its first pass for a frame, which
 * flickered). One pass: its skin shader turns everything under the river surface into the dim water-green silhouette.
 */
let boaRenderer: THREE.WebGLRenderer | null = null;
let boaRW = 0;
let boaRH = 0;
const boaWater = { n: { value: new THREE.Vector3(0, 1, 0) }, d: { value: 0 }, col: { value: new THREE.Vector3(0x12 / 255, 0x2f / 255, 0x2a / 255) } }; // (raw screen colour: it is written after the colour conversion)
let boaMatsDone = false;

function getBoaRenderer(): THREE.WebGLRenderer | null {
  if (boaRenderer && boaRenderer.getContext().isContextLost()) releaseBoa3D();
  if (!boaRenderer) {
    try {
      const canvas = document.createElement('canvas');
      boaRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isTouchDevice(), powerPreference: 'high-performance' });
      boaRenderer.setClearColor(0x000000, 0);
      boaRenderer.outputColorSpace = THREE.SRGBColorSpace;
      boaRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      boaRenderer.toneMappingExposure = 1.12;
      boaRenderer.setPixelRatio(1);
      boaRW = boaRH = 0;
    } catch {
      boaRenderer = null;
      return null;
    }
  }
  return boaRenderer;
}

/** free the boa's own renderer (the scene is over); the next draw makes a new one */
export function releaseBoa3D(): void {
  if (boaRenderer) {
    boaRenderer.dispose();
    boaRenderer.forceContextLoss();
  }
  boaRenderer = null;
  boaRW = boaRH = 0;
}

/** the boa's skin shader: below the river surface plane (world space) it draws as the dim see-through silhouette */
function prepBoaMaterials(root: THREE.Object3D): void {
  if (boaMatsDone) return;
  boaMatsDone = true;
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (seen.has(mat)) continue;
      seen.add(mat);
      mat.transparent = true;
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uWaterN = boaWater.n;
        sh.uniforms.uWaterD = boaWater.d;
        sh.uniforms.uWaterCol = boaWater.col;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vBoaW;')
          .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvBoaW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vBoaW;\nuniform vec3 uWaterN;\nuniform float uWaterD;\nuniform vec3 uWaterCol;')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (dot(vBoaW, uWaterN) < uWaterD) gl_FragColor = vec4(uWaterCol, 0.6);');
      };
      mat.customProgramCacheKey = () => 'boa-water';
      mat.needsUpdate = true;
    }
  });
}
{
  boaScene.add(new THREE.HemisphereLight(0xf1f7ff, 0x3b4a3c, 1.7));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
  key.position.set(-0.8, 1.6, 1.1);
  boaScene.add(key);
  boaScene.add(key.target);
  boaScene.add(boaPivot);
}
interface BoaRig {
  rig: Rig;
  chain: THREE.Object3D[];
  rest: Array<{ q: THREE.Quaternion; p: THREE.Vector3 }>;
}
let boaRig: BoaRig | null = null;
/** the frame around the snake in model units from its frame point: it only grows, so after a few frames it is fixed */
const boaFrame = { l: -1, r: 1, t: -0.5, b: 0.5 };
/** the frame is sized once, from the whole slither cycle, before the first picture (no growing mid-swim) */
let boaFramePrimed = false;
const bq2 = new THREE.Quaternion();
const bv = new THREE.Vector3();
const bv2 = new THREE.Vector3();
const bv3 = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0);
/** the neck: the root joint tilts the head end up, these bones bend the body back down flat on the water */
const NECK0 = 3;
const NECK1 = 19;

/** rotate a bone by a world-space rotation, keeping its children attached */
function rotateBoneWorld(b: THREE.Object3D, rw: THREE.Quaternion): void {
  const parent = b.parent;
  if (!parent) return;
  parent.getWorldQuaternion(bq2);
  // local' = Qp^-1 * Rw * Qp * local
  const conj = bq2.clone().invert().multiply(rw).multiply(bq2);
  b.quaternion.premultiply(conj);
  b.updateMatrixWorld(true);
}

/** Draw the titanoboa: slithering in place (the game slides it along), rearing its head and staring, half under the river. Returns the head's screen point. */
export function drawBoa3D(ctx: CanvasRenderingContext2D, o: BoaDrawOpts): { hx: number; hy: number; minX: number; maxX: number; pts: Array<{ x: number; y: number }> } | null {
  ensureSpecies('boa');
  if (data.boa.state !== 'ready') return null;
  const r = getBoaRenderer();
  if (!r) return null;
  const now = performance.now();
  const rig = acquire('titanoboa', 'boa');
  if (!rig) return null;
  rig.used = now;
  prepBoaMaterials(rig.root);
  if (!boaRig || boaRig.rig !== rig) {
    const bones: THREE.Object3D[] = [];
    rig.root.traverse((n) => {
      if ((n as THREE.Bone).isBone) bones.push(n);
    });
    const chain: THREE.Object3D[] = [];
    let c: THREE.Object3D | undefined = bones[0];
    while (c) {
      chain.push(c);
      c = c.children.find((k: THREE.Object3D) => (k as THREE.Bone).isBone);
    }
    boaRig = { rig, chain, rest: chain.map((n) => ({ q: n.quaternion.clone(), p: n.position.clone() })) };
  }
  const { chain, rest } = boaRig;
  // the neck edits are re-applied every frame: start again from the rest values (the clip overwrites the bones it animates)
  for (let i = 0; i < chain.length && i <= NECK1; i++) {
    chain[i].quaternion.copy(rest[i].q);
    chain[i].position.copy(rest[i].p);
  }
  const name = rig.actions.keys().next().value as string | undefined;
  for (const [n, a] of rig.actions) {
    const on = n === name;
    a.enabled = on;
    a.setEffectiveWeight(on ? 1 : 0);
    if (on) {
      a.paused = false;
      a.time = clipTime('boa', n, o.time);
    }
  }
  boaPivot.clear();
  boaPivot.add(rig.root);
  boaPivot.position.set(o.sx, -o.sy, 0);
  boaPivot.rotation.set(o.elevation, 0, 0);
  boaPivot.scale.setScalar(o.scale);
  const act = name ? rig.actions.get(name) : undefined;
  if (!boaFramePrimed && act && name) {
    boaFramePrimed = true;
    const dur = data.boa.clips.get(name)?.duration ?? 1;
    for (let k = 0; k < 24; k++) {
      act.time = (dur * k) / 24;
      rig.mixer.update(0);
      boaPivot.updateMatrixWorld(true);
      for (const bn of chain) {
        bn.getWorldPosition(bv);
        const ux = (bv.x - o.sx) / o.scale;
        const uy = (-bv.y - o.sy) / o.scale;
        boaFrame.l = Math.min(boaFrame.l, ux - 0.7);
        boaFrame.r = Math.max(boaFrame.r, ux + 0.7);
        boaFrame.t = Math.min(boaFrame.t, uy - 0.7);
        boaFrame.b = Math.max(boaFrame.b, uy + 0.7);
      }
    }
    act.time = clipTime('boa', name, o.time);
  }
  rig.mixer.update(0);
  boaPivot.updateMatrixWorld(true);

  if (chain.length > NECK1 + 1 && (o.rear > 0.001 || o.look)) {
    const anchor = chain[NECK1];
    const anchorPos = anchor.getWorldPosition(new THREE.Vector3());
    const up = UPV.clone().applyQuaternion(boaPivot.quaternion);
    chain[1].getWorldPosition(bv);
    const hd = bv.sub(anchorPos);
    hd.addScaledVector(up, -hd.dot(up)).normalize();
    const pitchAxis = bv2.crossVectors(hd, up).normalize();
    const R = new THREE.Quaternion().setFromAxisAngle(pitchAxis, o.rear * 1.2);
    if (o.look) {
      // the target direction in the pivot's ground plane: screen x, and game z toward the viewer (+Z, tilted)
      const tgt = bv3.set(o.look.dx, 0, o.look.dz * 1.6).applyQuaternion(boaPivot.quaternion);
      tgt.addScaledVector(up, -tgt.dot(up)).normalize();
      const ang = Math.atan2(bv.crossVectors(hd, tgt).dot(up), hd.dot(tgt));
      const yaw = new THREE.Quaternion().setFromAxisAngle(up, Math.max(-1.25, Math.min(1.25, ang)) * Math.min(1, o.rear * 1.6));
      R.premultiply(yaw);
    }
    rotateBoneWorld(chain[0], R);
    const n = NECK1 - NECK0 + 1;
    const frac = new THREE.Quaternion().slerp(R.clone().invert(), 1 / n);
    for (let i = NECK0; i <= NECK1; i++) rotateBoneWorld(chain[i], frac);
    // keep everything behind the neck where it was: slide the root so the anchor bone returns to its spot
    const moved = anchor.getWorldPosition(new THREE.Vector3());
    const root = chain[0];
    const wp = root.getWorldPosition(new THREE.Vector3()).add(anchorPos.sub(moved));
    root.parent?.worldToLocal(wp);
    root.position.copy(wp);
    root.updateMatrixWorld(true);
  }
  const head = chain[1].getWorldPosition(new THREE.Vector3());

  // body points along the spine (screen), for the wake the game draws where it breaks the surface
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 2; i < chain.length; i += 7) {
    chain[i].getWorldPosition(bv);
    pts.push({ x: bv.x, y: -bv.y });
  }
  // a FIXED frame (model units around the frame point; the coils lie left of it): the same size every frame, so the
  // picture is never resampled at a slightly different scale from one frame to the next (that shimmered)
  for (const bn of chain) {
    bn.getWorldPosition(bv);
    const ux = (bv.x - o.sx) / o.scale;
    const uy = (-bv.y - o.sy) / o.scale;
    boaFrame.l = Math.min(boaFrame.l, ux - 0.6);
    boaFrame.r = Math.max(boaFrame.r, ux + 0.6);
    boaFrame.t = Math.min(boaFrame.t, uy - 0.6);
    boaFrame.b = Math.max(boaFrame.b, uy + 0.6);
  }
  const x0 = Math.floor(o.sx + boaFrame.l * o.scale);
  const y0 = Math.floor(o.sy + boaFrame.t * o.scale);
  const cssW = Math.min(2600, Math.ceil((boaFrame.r - boaFrame.l) * o.scale));
  const cssH = Math.min(1600, Math.ceil((boaFrame.b - boaFrame.t) * o.scale));
  // (a dim shape mostly under water: ~1.25 px per css px is plenty, and keeps the per-frame copy cheap)
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1 : 1.25);
  const pw = Math.max(2, Math.round(cssW * pr));
  const ph = Math.max(2, Math.round(cssH * pr));
  if (pw > boaRW || ph > boaRH) {
    // (sized once in practice: the frame is primed from the whole slither cycle)
    boaRW = Math.max(boaRW, Math.ceil(pw / 32) * 32);
    boaRH = Math.max(boaRH, Math.ceil(ph / 32) * 32);
    r.setSize(boaRW, boaRH, false);
  }
  r.setViewport(0, 0, pw, ph);
  boaCam.left = x0;
  boaCam.right = x0 + cssW;
  boaCam.top = -y0;
  boaCam.bottom = -(y0 + cssH);
  boaCam.position.set(0, 0, 2000);
  boaCam.lookAt(0, 0, 0);
  boaCam.updateProjectionMatrix();
  boaCam.updateMatrixWorld();
  // the river surface plane (world space): below it the skin shader draws the dim silhouette, above it the real skin
  const up = UPV.clone().applyQuaternion(boaPivot.quaternion);
  const wpt = boaPivot.localToWorld(new THREE.Vector3(0, o.waterY, 0));
  boaWater.n.value.copy(up);
  boaWater.d.value = up.dot(wpt);
  r.render(boaScene, boaCam);
  boaPivot.remove(rig.root);
  ctx.drawImage(r.domElement, 0, boaRH - ph, pw, ph, x0, y0, cssW, cssH);
  return { hx: head.x, hy: -head.y, minX: x0, maxX: x0 + cssW, pts };
}

/** a creature clip's length in seconds (0 until the model has loaded) */
export function creatureClipLen(s: FlockSpecies, clip: string): number {
  return data[s].clips.get(clip)?.duration ?? 0;
}

// ------------------------------------------------------------------ the jet stages' golden eagle (free 3D flight)
export interface EagleDrawOpts {
  id: string;
  /** screen point of the body centre */
  x: number;
  y: number;
  /** wingspan on screen, css px */
  span: number;
  /** direction of flight in the screen plane: 0 = right, PI/2 = down (canvas angles) */
  heading: number;
  /** turn about its own length: 0 = seen from the side (back up), PI/2 = back to the viewer (seen from above) */
  roll: number;
  clip: string;
  time: number;
  prevClip?: string;
  prevTime?: number;
  /** 0..1 crossfade from prevClip into clip */
  blend?: number;
  alpha?: number;
}
const eagleScene = new THREE.Scene();
const eagleCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 4000);
const eaglePivot = new THREE.Group();
{
  eagleScene.add(new THREE.HemisphereLight(0xfff7e8, 0x4a4036, 2.0));
  const key = new THREE.DirectionalLight(0xffe9c4, 2.4);
  key.position.set(-0.6, 1.2, 1.6);
  eagleScene.add(key);
  const rim = new THREE.DirectionalLight(0xbcd6ff, 0.9);
  rim.position.set(0.8, -0.4, -1.2);
  eagleScene.add(rim);
  eagleScene.add(eaglePivot);
}
let eagleSpanM = 0;
const eqA = new THREE.Quaternion();
const eqB = new THREE.Quaternion();
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

/** Draw the golden eagle anywhere on screen at any attitude (rolls, loops, dives). False until its model is ready. */
export function drawEagle3D(ctx: CanvasRenderingContext2D, o: EagleDrawOpts): boolean {
  ensureSpecies('eagle');
  if (data.eagle.state !== 'ready' || !data.eagle.template) return false;
  const r = getRenderer();
  if (!r) return false;
  const now = performance.now();
  lastUse = now;
  if (!eagleSpanM) {
    const box = new THREE.Box3().setFromObject(data.eagle.template, true);
    const sz = box.getSize(new THREE.Vector3());
    eagleSpanM = Math.max(0.2, sz.z, sz.x * 0.8);
  }
  const rig = acquire(o.id, 'eagle');
  if (!rig) return false;
  rig.used = now;
  const blend = Math.max(0, Math.min(1, o.blend ?? 1));
  for (const [n, a] of rig.actions) {
    const main = n === o.clip;
    const prev = !main && blend < 1 && n === o.prevClip;
    a.enabled = main || prev;
    a.setEffectiveWeight(main ? blend : prev ? 1 - blend : 0);
    if (main) a.time = clipTime('eagle', n, o.time);
    else if (prev) a.time = clipTime('eagle', n, o.prevTime ?? 0);
    a.paused = false;
  }
  rig.mixer.update(0);
  const k = o.span / eagleSpanM;
  // the model stands on y = 0: lift it so it turns about the middle of its body
  rig.root.position.set(0, -0.18 * eagleSpanM, 0);
  eaglePivot.clear();
  eaglePivot.add(rig.root);
  eaglePivot.position.set(o.x, -o.y, 0);
  eqA.setFromAxisAngle(AXIS_Z, -o.heading);
  eqB.setFromAxisAngle(AXIS_X, o.roll);
  eaglePivot.quaternion.copy(eqA).multiply(eqB);
  eaglePivot.scale.setScalar(k);
  eaglePivot.updateMatrixWorld(true);
  const half = o.span * 0.78;
  const x0 = Math.floor(o.x - half);
  const y0 = Math.floor(o.y - half);
  const css = Math.ceil(half * 2);
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.75);
  const pw = Math.max(2, Math.round(css * pr));
  if (pw > rendererW || pw > rendererH) {
    rendererW = Math.max(rendererW, Math.ceil(pw / 64) * 64);
    rendererH = Math.max(rendererH, Math.ceil(pw / 64) * 64);
    r.setPixelRatio(1);
    r.setSize(rendererW, rendererH, false);
  }
  r.setViewport(0, 0, pw, pw);
  r.setScissor(0, 0, pw, pw);
  r.setScissorTest(true);
  eagleCam.left = x0;
  eagleCam.right = x0 + css;
  eagleCam.top = -y0;
  eagleCam.bottom = -(y0 + css);
  eagleCam.position.set(0, 0, 2000);
  eagleCam.lookAt(0, 0, 0);
  eagleCam.updateProjectionMatrix();
  eagleCam.updateMatrixWorld();
  r.render(eagleScene, eagleCam);
  eaglePivot.remove(rig.root);
  ctx.save();
  if (o.alpha !== undefined && o.alpha < 1) ctx.globalAlpha = Math.max(0, o.alpha);
  ctx.drawImage(r.domElement, 0, rendererH - pw, pw, pw, x0, y0, css, css);
  ctx.restore();
  return true;
}

// ------------------------------------------------------------------ pre-warm (no hitch when an animal first shows)
const warmQueue: Species[] = [];
const warmed = new Set<Species>();
let warmTimer: number | null = null;
let warmCtx: CanvasRenderingContext2D | null = null;

/**
 * Load these species now and, as each arrives, draw it once off screen through its real draw path: the WebGL context,
 * shaders, textures and a posed rig are all ready before the animal ever appears (call at stage start).
 */
export function warmSpecies(list: Species[]): void {
  for (const sp of list) {
    ensureSpecies(sp);
    if (!warmed.has(sp) && !warmQueue.includes(sp)) warmQueue.push(sp);
  }
  if (warmTimer === null && warmQueue.length) warmTimer = window.setInterval(warmStep, 350);
}

function warmStep(): void {
  // one species per tick, so the work is spread out
  let i = warmQueue.findIndex((sp) => data[sp].state !== 'loading' && data[sp].state !== 'idle');
  if (i < 0) {
    if (!warmQueue.length && warmTimer !== null) {
      window.clearInterval(warmTimer);
      warmTimer = null;
    }
    return;
  }
  const sp = warmQueue.splice(i, 1)[0];
  if (data[sp].state !== 'ready') return; // failed: nothing to warm
  warmed.add(sp);
  if (!warmCtx) {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    warmCtx = c.getContext('2d');
  }
  const ctx = warmCtx;
  if (!ctx) return;
  const clip = (data[sp].clips.keys().next().value as string | undefined) ?? '';
  const id = `warm_${sp}`;
  try {
    if (sp === 'boa') return; // (the titanoboa warms itself before its scene)
    if (sp === 'eagle') {
      drawEagle3D(ctx, { id, x: 0, y: 0, span: 120, heading: 0, roll: 0, clip, time: 0 });
    } else if (sp === 'bird' || sp === 'fish' || sp === 'duck' || sp === 'koi' || sp === 'turtle' || sp === 'rabbit' || sp === 'crab' || sp === 'elephant') {
      drawFlock3D(ctx, sp, [{ id, sx: 0, sy: 0, scale: 60, time: 0, yaw: 0, pitch: 0, roll: 0, clip }], { elevation: 0.3 });
    } else {
      drawWild3D(ctx, {
        id, species: sp, screenX: 0, groundY: 0, pxPerM: 100, clip: clip as WildClip, time: 0,
        yaw: 0, pitch: 0, roll: 0, azimuth: 0, elevation: 0.3,
      });
    }
  } catch (err) {
    console.warn('[wildlife3d] warm-up failed for', sp, err);
  }
  // the warm rig is free for the first real animal of this kind
  const rig = rigs.get(id);
  if (rig) rig.used = performance.now() - 1600;
  // (and the flock pass for water creatures in the river light, which builds its own shader variants)
  if (sp === 'fish' || sp === 'koi' || sp === 'turtle') {
    try {
      drawFlock3D(ctx, sp, [{ id: id + '_w', sx: 0, sy: 0, scale: 60, time: 0, yaw: 0, pitch: 0, roll: 0, clip }], { elevation: 0.3, light: 'water' });
    } catch {
      /* ignore */
    }
  }
}

// (dev builds: let the test scripts see what has loaded / warmed)
if (import.meta.env.DEV) (window as unknown as { __wild3d: unknown }).__wild3d = { data, warmed, rigs };
