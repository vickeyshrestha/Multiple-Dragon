/**
 * Stage 3-1 backdrop: the 3D rope suspension bridge (public/assets/models/stage3_1_mountain.glb, from
 * mountain_fbx.glb: LOD0 only, gltfpack -cc -si 0.6, ~20 KB, untextured) strung across the gorges the squadron flies
 * past. One tiny offscreen renderer draws ONLY the bridge's screen rectangle, and only while a bridge is on screen;
 * the camera yaws as the bridge scrolls by, so it turns in true 3D (parallax) against the painted cliffs.
 * Model: deck along Z (length ~9), width along X, towers up +Y.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { GL_IDLE_MS, onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

const MODEL_URL = '/assets/models/stage3_1_mountain.glb';
const FOV = 28;

let loadState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let renderer: THREE.WebGLRenderer | null = null;
let rendererW = 0;
let rendererH = 0;
let lastUse = 0;
let idleTimer: number | null = null;
let modelLen = 1;
let modelH = 0.2;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 3, 0.05, 100);
const holder = new THREE.Group();
scene.add(holder);
const fog = new THREE.Fog(0xb9d3e6, 6, 30);
scene.fog = fog;
{
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3b4a2a, 1.9));
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.2);
  sun.position.set(-3, 5, 4);
  scene.add(sun);
}

onCanvasCacheReset(() => dropRenderer());

export function ensureBridgeModel(): void {
  if (loadState !== 'idle') return;
  loadState = 'loading';
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(MODEL_URL);
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const k = 1 / Math.max(1e-6, size.z); // 1 unit = deck length
    model.scale.multiplyScalar(k);
    model.position.set(-c.x * k, -c.y * k, -c.z * k);
    modelLen = 1;
    modelH = size.y * k;
    // untextured grey source: weathered wood planks / hemp ropes
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false;
      m.material = wood;
    });
    // span the screen horizontally: deck (Z) -> world X
    holder.rotation.y = Math.PI / 2;
    holder.add(model);
  })().then(
    () => {
      loadState = 'ready';
    },
    (err) => {
      console.warn('[bridge3d] model load failed', err);
      loadState = 'failed';
    }
  );
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) dropRenderer();
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !isTouchDevice(), premultipliedAlpha: true, powerPreference: 'low-power' });
      watchGlCanvas(renderer.domElement);
    } catch {
      return null;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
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

/**
 * Draw the bridge with its deck centred at (cx, deckY), `width` px between the anchors. `pan` = -1..1, where the
 * bridge sits across the screen (the camera yaws with it); `haze` = 0..1 aerial perspective toward `fogColor`.
 */
export function drawBridge3D(ctx: CanvasRenderingContext2D, cx: number, deckY: number, width: number, pan: number, haze: number, fogColor: number): boolean {
  ensureBridgeModel();
  if (loadState !== 'ready') return false;
  const r = getRenderer();
  if (!r) return false;
  lastUse = performance.now();
  const cssW = Math.ceil(width * 1.25);
  const cssH = Math.ceil(width * 0.42);
  const pr = isTouchDevice() ? 0.8 : 1;
  const pw = Math.max(16, Math.round(cssW * pr));
  const ph = Math.max(8, Math.round(cssH * pr));
  if (pw !== rendererW || ph !== rendererH) {
    r.setPixelRatio(1);
    r.setSize(pw, ph, false);
    rendererW = pw;
    rendererH = ph;
  }
  const aspect = cssW / cssH;
  const dist = (modelLen * 1.25) / (2 * Math.tan(((FOV / 2) * Math.PI) / 180) * aspect);
  // seen from slightly above and in front; the yaw follows the scroll so the deck turns as it passes
  const yaw = -pan * 0.42;
  camera.aspect = aspect;
  camera.position.set(Math.sin(yaw) * dist, dist * 0.2 + modelH * 0.1, Math.cos(yaw) * dist);
  camera.lookAt(0, -modelH * 0.05, 0);
  camera.updateProjectionMatrix();
  fog.color.setHex(fogColor);
  fog.near = dist * (1.2 - haze * 0.9);
  fog.far = dist * (3.2 - haze * 2.0);
  r.render(scene, camera);
  ctx.drawImage(r.domElement, 0, 0, pw, ph, cx - cssW / 2, deckY - cssH / 2, cssW, cssH);
  return true;
}
