/**
 * The Chitwan titanoboa in 3D. The model (public/assets/models/chitwan_snake.glb, baked by scratch/straighten_snake.mjs)
 * is a snake laid out straight; every frame its skin is bent along the spine the game hands over. There is no animation
 * clip, so nothing loops or jumps, and the body on screen is exactly the body the heroes bump into.
 *
 * Scene units are game px: x = screen x, y = height over the water surface, z = depth toward the viewer.
 */
import * as THREE from 'three';
import { isTouchDevice } from './graphicsSettings';
import { onCanvasCacheReset, releaseGlCanvas, watchGlCanvas } from './canvasReset';

/** the river is seen from this angle: a px of depth on the ground shows as sin(angle) px on the screen */
const ELEVATION = Math.PI / 6;
export const GROUND_TILT = Math.sin(ELEVATION);

/** evenly spaced points from the nose to the tail tip: x (screen px), z (game depth, screen px), h (height over the water) */
export interface Spine {
  x: Float32Array;
  z: Float32Array;
  h: Float32Array;
  /** nose to tail, px */
  length: number;
}

let state: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let mesh: THREE.Mesh | null = null;
let restPos: Float32Array;
let restNor: Float32Array;

export const snakeReady = (): boolean => state === 'ready';
export const snakeFailed = (): boolean => state === 'failed';

export function ensureSnake(): void {
  if (state !== 'idle') return;
  state = 'loading';
  load().then(
    () => (state = 'ready'),
    (err) => {
      console.warn('[titanoboa] model load failed', err);
      state = 'failed';
    }
  );
}

const waterDepth = { value: 1 };

async function load(): Promise<void> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync('/assets/models/chitwan_snake.glb');
  let found: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) found = o as THREE.Mesh;
  });
  if (!found) throw new Error('no mesh in the snake model');
  const m = found as THREE.Mesh;
  m.removeFromParent();
  m.frustumCulled = false;
  // (the file interleaves them: give the skin its own arrays, rewritten every frame)
  const own = (name: 'position' | 'normal'): Float32Array => {
    const src = m.geometry.getAttribute(name);
    const rest = new Float32Array(src.count * 3);
    for (let i = 0; i < src.count; i++) rest.set([src.getX(i), src.getY(i), src.getZ(i)], i * 3);
    m.geometry.setAttribute(name, new THREE.BufferAttribute(rest.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    return rest;
  };
  restPos = own('position');
  restNor = own('normal');
  const mat = m.material as THREE.MeshStandardMaterial;
  // Under the surface the skin sinks into the river's green and fades with depth. The change across the waterline is
  // gradual: a hard cut made patches of the back blink on and off as the body rolled through it.
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDepth = waterDepth;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH;\nuniform float uDepth;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float deep = clamp(-vH / uDepth, 0.0, 1.0);
        float veil = mix(0.82, 0.42, deep);
        vec3 sunk = mix(gl_FragColor.rgb * vec3(0.42, 0.62, 0.5), vec3(0.05, 0.15, 0.13), 0.35 + 0.6 * deep);
        gl_FragColor = mix(vec4(sunk * veil, veil), vec4(gl_FragColor.rgb, 1.0), smoothstep(-7.0, 5.0, vH));`
      );
  };
  scene.add(m);
  mesh = m;
}

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 8000);
{
  scene.add(new THREE.HemisphereLight(0xf1f7ff, 0x3b4a3c, 1.9));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sun.position.set(-0.6, 1.4, 0.7);
  scene.add(sun);
  camera.position.set(0, Math.sin(ELEVATION) * 4000, Math.cos(ELEVATION) * 4000);
  camera.lookAt(0, 0, 0);
}

let renderer: THREE.WebGLRenderer | null = null;
let rw = 0;
let rh = 0;

/** free the snake's own renderer (the scene is over); the next draw makes a new one */
export function releaseSnake3D(): void {
  if (!renderer) return;
  try {
    renderer.dispose();
    releaseGlCanvas(renderer.domElement);
    renderer.forceContextLoss();
  } catch {
    /* already lost */
  }
  renderer = null;
  rw = rh = 0;
}
onCanvasCacheReset(() => releaseSnake3D());

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer && renderer.getContext().isContextLost()) releaseSnake3D();
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !isTouchDevice(), powerPreference: 'high-performance' });
      watchGlCanvas(renderer.domElement);
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
    } catch {
      renderer = null;
    }
  }
  return renderer;
}

/** bend the straight skin along the spine; `girth` thickens the body without making it longer */
function bend(m: THREE.Mesh, sp: Spine, laneZ: number, girth: number): void {
  const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute;
  const nor = m.geometry.getAttribute('normal') as THREE.BufferAttribute;
  const P = pos.array as Float32Array;
  const N = nor.array as Float32Array;
  const last = sp.x.length - 1;
  const thick = sp.length * girth;
  // tangents at the points; interpolated between them, so the skin has no creases
  const T = new Float32Array((last + 1) * 3);
  for (let i = 0; i <= last; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(last, i + 1);
    const tx = sp.x[b] - sp.x[a];
    const ty = sp.h[b] - sp.h[a];
    const tz = (sp.z[b] - sp.z[a]) / GROUND_TILT;
    const l = Math.hypot(tx, ty, tz) || 1;
    T[i * 3] = tx / l;
    T[i * 3 + 1] = ty / l;
    T[i * 3 + 2] = tz / l;
  }
  for (let k = 0; k < P.length; k += 3) {
    const f = Math.max(0, Math.min(last - 1e-4, restPos[k] * last));
    const i = Math.floor(f);
    const u = f - i;
    const lerp = (a: Float32Array) => a[i] + (a[i + 1] - a[i]) * u;
    let tx = T[i * 3] + (T[i * 3 + 3] - T[i * 3]) * u;
    let ty = T[i * 3 + 1] + (T[i * 3 + 4] - T[i * 3 + 1]) * u;
    let tz = T[i * 3 + 2] + (T[i * 3 + 5] - T[i * 3 + 2]) * u;
    const l = Math.hypot(tx, ty, tz) || 1;
    tx /= l;
    ty /= l;
    tz /= l;
    // side = tangent x up, level with the water; up = side x tangent
    const sl = Math.hypot(tx, tz) || 1;
    const sx = -tz / sl;
    const sz = tx / sl;
    const ux = -sz * ty;
    const uy = sz * tx - sx * tz;
    const uz = sx * ty;
    const y = restPos[k + 1] * thick;
    const z = restPos[k + 2] * thick;
    P[k] = lerp(sp.x) + ux * y + sx * z;
    P[k + 1] = lerp(sp.h) + uy * y;
    P[k + 2] = (lerp(sp.z) - laneZ) / GROUND_TILT + uz * y + sz * z;
    const nx = restNor[k];
    const ny = restNor[k + 1];
    const nz = restNor[k + 2];
    N[k] = tx * nx + ux * ny + sx * nz;
    N[k + 1] = ty * nx + uy * ny;
    N[k + 2] = tz * nx + uz * ny + sz * nz;
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
}

export interface SnakeDrawOpts {
  spine: Spine;
  /** the middle of its lane (screen y) */
  laneZ: number;
  viewW: number;
  /** how far above / below the lane the picture reaches: constant through a crossing, so it is never resampled */
  reach: number;
  girth: number;
  /** body radius (px): one body below the surface is as dim as it gets */
  radius: number;
}

export function drawSnake3D(ctx: CanvasRenderingContext2D, o: SnakeDrawOpts): boolean {
  if (state !== 'ready' || !mesh) return false;
  const r = getRenderer();
  if (!r) return false;
  const pr = Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1 : 1.5);
  const pw = Math.ceil(o.viewW * pr);
  const ph = Math.ceil(o.reach * 2 * pr);
  if (pw !== rw || ph !== rh) {
    rw = pw;
    rh = ph;
    r.setPixelRatio(1);
    r.setSize(rw, rh, false);
  }
  bend(mesh, o.spine, o.laneZ, o.girth);
  waterDepth.value = o.radius * 2.2;
  camera.left = 0;
  camera.right = o.viewW;
  camera.top = o.reach;
  camera.bottom = -o.reach;
  camera.updateProjectionMatrix();
  r.render(scene, camera);
  ctx.drawImage(r.domElement, 0, 0, rw, rh, 0, o.laneZ - o.reach, o.viewW, o.reach * 2);
  return true;
}
