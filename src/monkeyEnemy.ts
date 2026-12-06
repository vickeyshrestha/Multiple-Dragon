/**
 * Temple Monkey (rhesus macaque) enemy: the rigged 3D model (public/assets/models/temple_monkey.glb, meshopt-compressed
 * by gltfpack) is rendered ONCE per session into cropped 2D sprite frames per animation. The game then draws them like
 * any other sprite, so any number of monkeys costs a few drawImage calls (locked 60 FPS on phones) and no WebGL
 * context stays alive after baking.
 */
import * as THREE from 'three';

export type MonkeyAnim = 'idle' | 'run' | 'jump' | 'pounce' | 'roar' | 'die';

export interface MonkeyFrame {
  c: HTMLCanvasElement;
  /** crop offset from the ground anchor (bake px): draw at anchor + (ox, oy) */
  ox: number;
  oy: number;
}

/** glTF clip name, frames to bake, bake playback fps hint (frames/s in game), loop */
const CLIPS: Record<MonkeyAnim, { clip: string; frames: number; fps: number; loop: boolean; from?: number; to?: number }> = {
  idle: { clip: 'Idle', frames: 16, fps: 5, loop: true },
  run: { clip: 'Run', frames: 10, fps: 20, loop: true },
  jump: { clip: 'Jump', frames: 14, fps: 18, loop: false },
  pounce: { clip: 'Jump2', frames: 14, fps: 18, loop: false },
  roar: { clip: 'Roar', frames: 14, fps: 11, loop: false },
  die: { clip: 'Die', frames: 14, fps: 16, loop: false },
};

/** Bake resolution: pixels per metre (the monkey is ~0.8 m long). Drawn in game at MONKEY_DRAW_SCALE. */
const PPM = 230;
const BAKE_W = 360;
const BAKE_H = 300;
const GROUND_ROW = 250; // y pixel of the ground plane in the bake canvas
export const MONKEY_DRAW_SCALE = 0.58;

let frames: Record<MonkeyAnim, MonkeyFrame[]> | null = null;
let loading: Promise<boolean> | null = null;

export function monkeySpritesReady(): boolean {
  return frames !== null;
}

export function monkeyAnimInfo(anim: MonkeyAnim): { frames: number; fps: number; loop: boolean } {
  const c = CLIPS[anim];
  return { frames: c.frames, fps: c.fps, loop: c.loop };
}

/** Frame for an animation at time t (seconds since the animation started). */
export function getMonkeyFrame(anim: MonkeyAnim, t: number): MonkeyFrame | null {
  const list = frames?.[anim];
  if (!list || list.length === 0) return null;
  const info = CLIPS[anim];
  let i = Math.floor(Math.max(0, t) * info.fps);
  i = info.loop ? i % list.length : Math.min(list.length - 1, i);
  return list[i];
}

/** Starts (once) loading + baking the monkey sprites. Resolves true when ready. Never throws. */
export function ensureMonkeySprites(): Promise<boolean> {
  if (frames) return Promise.resolve(true);
  if (!loading) {
    loading = bake().catch((err) => {
      console.warn('[monkey] bake failed', err);
      loading = null;
      return false;
    });
  }
  return loading;
}

async function bake(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync('/assets/models/temple_monkey.glb');

  const canvas = document.createElement('canvas');
  canvas.width = BAKE_W;
  canvas.height = BAKE_H;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(BAKE_W, BAKE_H, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x5a4a3a, 1.6));
    const sun = new THREE.DirectionalLight(0xffe6c4, 2.6);
    sun.position.set(-1.2, 2.2, 2.0); // Kathmandu afternoon sun: upper-left, in front
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xc8d8ff, 0.9);
    rim.position.set(1.5, 1.2, -1.5);
    scene.add(rim);

    const model = gltf.scene;
    // Blender's monkey walks along -Y (glTF +Z after export): turn it to face screen-right (+X)
    model.rotation.y = Math.PI / 2;
    scene.add(model);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.frustumCulled = false;
    });

    // Orthographic side-on camera, a little elevated (beat-'em-up 3/4 view); ground y=0 lands on GROUND_ROW
    const halfW = BAKE_W / PPM / 2;
    const top = GROUND_ROW / PPM;
    const bottom = -(BAKE_H - GROUND_ROW) / PPM;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.01, 20);
    const elev = (12 * Math.PI) / 180;
    cam.position.set(0, Math.sin(elev) * 5, Math.cos(elev) * 5);
    cam.lookAt(0, 0, 0);
    // keep the ground anchor on GROUND_ROW despite the tilt: shift the frustum instead of the camera target
    cam.updateMatrixWorld();
    const groundNdc = new THREE.Vector3(0, 0, 0).project(cam).y;
    const wantNdc = 1 - (GROUND_ROW / BAKE_H) * 2;
    const shift = ((wantNdc - groundNdc) / 2) * (top - bottom);
    cam.top -= shift;
    cam.bottom -= shift;
    cam.updateProjectionMatrix();

    const mixer = new THREE.AnimationMixer(model);
    const out = {} as Record<MonkeyAnim, MonkeyFrame[]>;
    const centreX = BAKE_W / 2;
    // Root motion lives on the pelvis: the game moves enemies itself, so pin the pelvis horizontally and (for leaps)
    // drop its rise above the rest height; physics supplies the jump arc in game
    const pelvis = model.getObjectByName('macaque_Pelvis_bone') ?? null;
    const pw = new THREE.Vector3();
    model.updateMatrixWorld(true);
    const rest = pelvis ? pelvis.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
    for (const anim of Object.keys(CLIPS) as MonkeyAnim[]) {
      const spec = CLIPS[anim];
      const clip = gltf.animations.find((a) => a.name === spec.clip);
      out[anim] = [];
      if (!clip) continue;
      mixer.stopAllAction();
      const action = mixer.clipAction(clip);
      action.reset().play();
      const cancelRise = anim === 'jump' || anim === 'pounce';
      for (let k = 0; k < spec.frames; k++) {
        const t = spec.loop ? (k / spec.frames) * clip.duration : (k / Math.max(1, spec.frames - 1)) * clip.duration * 0.999;
        mixer.setTime(t);
        model.position.set(0, 0, 0);
        model.updateMatrixWorld(true);
        if (pelvis) {
          pelvis.getWorldPosition(pw);
          model.position.x = -(pw.x - rest.x);
          if (cancelRise) model.position.y = -Math.max(0, pw.y - rest.y);
          model.updateMatrixWorld(true);
        }
        renderer.render(scene, cam);
        out[anim].push(cropFrame(canvas, centreX, GROUND_ROW));
      }
      action.stop();
    }
    frames = out;
    return true;
  } finally {
    renderer.dispose();
    try {
      renderer.forceContextLoss();
    } catch {
      /* ignore */
    }
  }
}

/** Copy the rendered frame into a CPU-backed canvas cropped to its visible pixels (survives GPU resets). */
function cropFrame(src: HTMLCanvasElement, anchorX: number, anchorY: number): MonkeyFrame {
  const tmp = document.createElement('canvas');
  tmp.width = src.width;
  tmp.height = src.height;
  const tg = tmp.getContext('2d', { willReadFrequently: true })!;
  tg.drawImage(src, 0, 0);
  const data = tg.getImageData(0, 0, tmp.width, tmp.height).data;
  let x0 = tmp.width;
  let y0 = tmp.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < tmp.height; y++) {
    for (let x = 0; x < tmp.width; x++) {
      if (data[(y * tmp.width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) {
    x0 = y0 = 0;
    x1 = y1 = 1;
  }
  const w = x1 - x0 + 3;
  const h = y1 - y0 + 3;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d', { willReadFrequently: true })!.drawImage(tmp, x0 - 1, y0 - 1, w, h, 0, 0, w, h);
  return { c, ox: x0 - 1 - anchorX, oy: y0 - 1 - anchorY };
}
