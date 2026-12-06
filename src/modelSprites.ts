/**
 * Rigged 3D models (meshopt-compressed .glb) -> 2D sprite frames, baked ONCE per session with a throwaway WebGL
 * renderer that is released straight after. In game the frames are ordinary sprites: they depth-sort with the 2D
 * fighters, cast the same real-time silhouette / soft shadows, and cost a drawImage each (60 FPS on phones, no live
 * WebGL context, zero overhead when none are on screen).
 *
 * Every frame is cut so the model's ground anchor sits at the BOTTOM-CENTRE of its canvas (symmetric width), the same
 * convention as the hero / goon PNGs, so drawSilhouetteShadow() works unchanged. `footPad` = pixels drawn below the
 * ground line (feet sinking into the ground plane, usually 0-2).
 */
import * as THREE from 'three';

export interface BakedFrame {
  c: HTMLCanvasElement;
  /** canvas px below the ground anchor at the bottom of the canvas */
  footPad: number;
}

export interface BakeClip {
  /** glTF animation name (first clip if omitted / not found) */
  clip?: string;
  frames: number;
  loop: boolean;
  /** hold this single clip time instead of sampling the whole clip */
  holdTime?: number;
  /** cancel the pinned bone's rise above its rest height (leaps: physics supplies the arc in game) */
  cancelRise?: boolean;
}

export interface BakeConfig<K extends string> {
  url: string;
  clips: Record<K, BakeClip>;
  /** bake canvas size + ground row (px) */
  width: number;
  height: number;
  groundRow: number;
  /** pixels per model unit, OR fit the rest-pose bounding-box height to this many pixels */
  ppm?: number;
  fitHeightPx?: number;
  /** yaw so the model faces screen-right (+X) */
  yaw: number;
  /** rebuild the bone rest pose from the skins' inverse bind matrices (models exported with identity bones) */
  restoreBindPose?: boolean;
  /** centre the rest-pose bounding box on the anchor and stand it on the ground (default true) */
  recentre?: boolean;
  /** bone whose horizontal drift is cancelled (root motion); matched by name prefix */
  pinBone?: string;
  /** called once after loading + yaw, before the model is measured (detach props, retint materials, ...) */
  prepare?: (model: THREE.Object3D, scene: THREE.Scene) => void;
  /** called after the pose is set for each frame, before rendering (extra procedural posing) */
  pose?: (model: THREE.Object3D, key: K, frameIndex: number) => void;
  exposure?: number;
}

export async function bakeModelSprites<K extends string>(cfg: BakeConfig<K>): Promise<Record<K, BakedFrame[]>> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(cfg.url);

  const canvas = document.createElement('canvas');
  canvas.width = cfg.width;
  canvas.height = cfg.height;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(cfg.width, cfg.height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = cfg.exposure ?? 1.15;
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x5a4a3a, 1.6));
    const sun = new THREE.DirectionalLight(0xffe6c4, 2.6);
    sun.position.set(-1.2, 2.2, 2.0); // afternoon sun: upper-left, in front
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xc8d8ff, 0.9);
    rim.position.set(1.5, 1.2, -1.5);
    scene.add(rim);

    // pivot: yaw the model to face +X and stand it on y = 0, centred on x = 0
    const pivot = new THREE.Group();
    const model = gltf.scene;
    pivot.add(model);
    pivot.rotation.y = cfg.yaw;
    scene.add(pivot);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.frustumCulled = false;
        m.castShadow = false;
        m.receiveShadow = false;
      }
    });
    if (cfg.restoreBindPose) {
      // some converted models ship every bone at identity (no usable rest pose) and no animations: draw each skinned
      // part as a plain mesh in its modelled bind pose instead (bind pose == the sculpt, so skinning is not needed)
      const swaps: Array<[THREE.SkinnedMesh, THREE.Mesh]> = [];
      model.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (sm.isSkinnedMesh) {
          const m = new THREE.Mesh(sm.geometry, sm.material);
          m.name = sm.name;
          m.position.copy(sm.position);
          m.quaternion.copy(sm.quaternion);
          m.scale.copy(sm.scale);
          m.frustumCulled = false;
          swaps.push([sm, m]);
        }
      });
      for (const [sm, m] of swaps) {
        sm.parent?.add(m);
        sm.parent?.remove(sm);
      }
    }
    pivot.updateMatrixWorld(true);
    cfg.prepare?.(model, scene);
    pivot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(pivot, true);
    const size = box.getSize(new THREE.Vector3());
    const ppm = cfg.fitHeightPx ? cfg.fitHeightPx / Math.max(1e-6, size.y) : (cfg.ppm ?? 100);
    if (cfg.recentre !== false) {
      // centre the rest pose on x = 0 and stand it on y = 0 (world space, after the yaw)
      const c = box.getCenter(new THREE.Vector3());
      pivot.position.set(-c.x, -box.min.y, -c.z);
    }
    const baseX = pivot.position.x;
    const baseY = pivot.position.y;

    // orthographic, slightly elevated side view; world y = 0 lands on groundRow
    const halfW = cfg.width / ppm / 2;
    const top = cfg.groundRow / ppm;
    const bottom = -(cfg.height - cfg.groundRow) / ppm;
    const span = Math.max(size.x, size.y, size.z) * 6 + 10;
    const cam = new THREE.OrthographicCamera(-halfW, halfW, top, bottom, 0.01, span * 2);
    const elev = (12 * Math.PI) / 180;
    cam.position.set(0, Math.sin(elev) * span, Math.cos(elev) * span);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const groundNdc = new THREE.Vector3(0, 0, 0).project(cam).y;
    const wantNdc = 1 - (cfg.groundRow / cfg.height) * 2;
    const shift = ((wantNdc - groundNdc) / 2) * (top - bottom);
    cam.top -= shift;
    cam.bottom -= shift;
    cam.updateProjectionMatrix();

    let pin: THREE.Object3D | null = null;
    if (cfg.pinBone) {
      model.traverse((o) => {
        if (!pin && o.name.startsWith(cfg.pinBone!)) pin = o;
      });
    }
    const pw = new THREE.Vector3();
    const rest = new THREE.Vector3();
    if (pin) (pin as THREE.Object3D).getWorldPosition(rest);

    const mixer = new THREE.AnimationMixer(model);
    const out = {} as Record<K, BakedFrame[]>;
    for (const key of Object.keys(cfg.clips) as K[]) {
      const spec = cfg.clips[key];
      const clip = gltf.animations.find((a) => a.name === spec.clip) ?? gltf.animations[0];
      out[key] = [];
      mixer.stopAllAction();
      const action = clip ? mixer.clipAction(clip) : null;
      action?.reset().play();
      for (let k = 0; k < spec.frames; k++) {
        const dur = clip?.duration ?? 0;
        const t =
          spec.holdTime !== undefined
            ? spec.holdTime
            : spec.loop
              ? (k / spec.frames) * dur
              : (k / Math.max(1, spec.frames - 1)) * dur * 0.999;
        mixer.setTime(t);
        pivot.position.x = baseX;
        pivot.position.y = baseY;
        pivot.updateMatrixWorld(true);
        cfg.pose?.(model, key, k);
        pivot.updateMatrixWorld(true);
        if (pin) {
          (pin as THREE.Object3D).getWorldPosition(pw);
          pivot.position.x = baseX - (pw.x - rest.x);
          if (spec.cancelRise) pivot.position.y = baseY - Math.max(0, pw.y - rest.y);
          pivot.updateMatrixWorld(true);
        }
        renderer.render(scene, cam);
        out[key].push(cutFrame(canvas, cfg.width / 2, cfg.groundRow));
      }
      action?.stop();
    }
    return out;
  } finally {
    renderer.dispose();
    try {
      renderer.forceContextLoss();
    } catch {
      /* already gone */
    }
  }
}

/** Copy a rendered frame into a CPU-backed canvas (survives GPU resets), anchor at the bottom-centre. */
function cutFrame(src: HTMLCanvasElement, anchorX: number, anchorY: number): BakedFrame {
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
    const row = y * tmp.width;
    for (let x = 0; x < tmp.width; x++) {
      if (data[(row + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) {
    x0 = x1 = anchorX;
    y0 = y1 = anchorY - 1;
  }
  const half = Math.ceil(Math.max(anchorX - x0, x1 - anchorX)) + 2;
  const top = Math.max(0, y0 - 1);
  const bottom = Math.max(anchorY, y1 + 1);
  const w = half * 2;
  const h = bottom - top;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d', { willReadFrequently: true })!.drawImage(tmp, anchorX - half, top, w, h, 0, 0, w, h);
  return { c, footPad: bottom - anchorY };
}

/** Frame at time t (s) for a clip baked at `frames` and played at `fps`. */
export function pickFrame(list: BakedFrame[] | undefined, t: number, fps: number, loop: boolean): BakedFrame | null {
  if (!list || list.length === 0) return null;
  let i = Math.floor(Math.max(0, t) * fps);
  i = loop ? i % list.length : Math.min(list.length - 1, i);
  return list[i];
}
