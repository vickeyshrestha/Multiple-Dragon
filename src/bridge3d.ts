/**
 * Stage 2-2 exploding bridge: the stone-arch bridge model (stage2_2_bridge.glb; its own atlas is flat grey, so the
 * look comes from a procedural shader: weathered ashlar sandstone, mossy damp waterline, iron lamp posts with warm
 * lanterns) baked ONCE into a side-view sprite. The stage slices that sprite per 140-unit fuse segment.
 */
import * as THREE from 'three';
import type { Spr } from './contraArt';

/** world units per model unit (the model spans ~39 units; bridges span ~560-620 world) */
export const BRIDGE_SCALE = 16;
/** model-space height drawn on the ground line: the near parapet's coping (flat along the span, unlike the humped
 * deck behind it), so the bridge's top edge lines up with the shore's grass */
const DECK_Y = 8.1;
/** the bridge body between the end piers (the low abutment slopes beyond it would spill onto the shore) */
const BODY_X = 16.5;
const RES = 1.6;
const ELEV = 0.12;

export interface BridgeArt {
  spr: Spr;
  /** world x of the bridge body's left / right ends relative to spr origin */
  x0: number;
  x1: number;
}
let art: BridgeArt | null = null;
let started = false;
let bakeSettled = false;
/** baked OR failed (the stage loader stops waiting) */
export function bridgeArtSettled(): boolean {
  return bakeSettled;
}

export function bridgeArt(): BridgeArt | null {
  return art;
}

export function ensureBridgeArt(): void {
  if (started) return;
  started = true;
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    let gltf: { scene: THREE.Object3D } | null = null;
    for (let a = 0; a < 4 && !gltf; a++) {
      try {
        gltf = await loader.loadAsync('/assets/models/stage2_2_bridge.glb');
      } catch (err) {
        if (a === 3) {
          console.warn('[bridge3d] load failed', err);
          return;
        }
        await new Promise((r) => setTimeout(r, 1500 * (a + 1)));
      }
    }
    if (!gltf) return;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setPixelRatio(1);
      art = bake(renderer, gltf.scene);
    } catch (err) {
      console.warn('[bridge3d] bake failed', err);
    } finally {
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
      }
    }
  })()
    .catch(() => undefined)
    .finally(() => {
      bakeSettled = true;
    });
}

const STONE_FRAG = /* glsl */ `
float bh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bh(i), bh(i + vec2(1, 0)), f.x), mix(bh(i + vec2(0, 1)), bh(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return 0.5 * bn(p) + 0.25 * bn(p * 2.03) + 0.125 * bn(p * 4.01) + 0.0625 * bn(p * 8.1); }
vec3 bridgeColor(vec3 P, vec3 Nn, out float emit) {
  emit = 0.0;
  vec3 an = abs(Nn);
  vec2 uv = (an.x > an.y && an.x > an.z) ? P.zy : (an.y > an.z ? P.xz : P.xy);
  // running-bond ashlar blocks
  vec2 b = uv / vec2(1.15, 0.52);
  b.x += mod(floor(b.y), 2.0) * 0.5;
  vec2 id = floor(b);
  vec2 f = fract(b);
  float edge = min(min(f.x, 1.0 - f.x) * 1.15, min(f.y, 1.0 - f.y) * 0.52);
  float mortar = smoothstep(0.018, 0.045, edge);
  float h = bh(id);
  vec3 stone = mix(vec3(0.60, 0.53, 0.42), vec3(0.74, 0.67, 0.55), h);
  stone = mix(stone, vec3(0.52, 0.50, 0.47), step(0.82, h) * 0.6); // the odd grey replacement block
  float grain = fbm(uv * 7.0);
  stone *= 0.78 + 0.36 * grain;
  stone *= 1.0 - 0.18 * smoothstep(0.045, 0.0, edge - 0.03); // chamfered block edges darken
  vec3 col = mix(vec3(0.28, 0.25, 0.21), stone, mortar);
  // grime streaks running down from the deck
  float streak = fbm(vec2(P.x * 3.1, P.y * 0.35));
  col *= 0.86 + 0.2 * streak;
  // damp waterline: darker, green-black algae, moss climbing the piers
  float low = 1.0 - smoothstep(0.4, 3.6 + 1.2 * fbm(uv * 0.8), P.y);
  float moss = low * smoothstep(0.35, 0.75, fbm(uv * 2.3 + 4.0));
  col = mix(col, col * vec3(0.42, 0.5, 0.36), low * 0.85);
  col = mix(col, vec3(0.22, 0.34, 0.14), moss * 0.75);
  // moss / lichen on the up-facing ledges and coping
  float top = smoothstep(0.75, 0.95, Nn.y);
  col = mix(col, vec3(0.36, 0.45, 0.2), top * smoothstep(0.45, 0.8, fbm(uv * 3.0)) * 0.55);
  // iron lamp posts with warm lanterns
  if (P.y > 8.55) {
    col = vec3(0.10, 0.10, 0.11) * (0.8 + 0.4 * grain);
    if (P.y > 9.3 && P.y < 11.15) { col = vec3(0.86, 0.6, 0.28) * (0.85 + 0.3 * grain); emit = 0.45; }
  }
  return col;
}
`;

function stoneMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBP;\nvarying vec3 vBN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = (modelMatrix * vec4(position, 1.0)).xyz;\nvBN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBP;\nvarying vec3 vBN;\nfloat bEmit;\n${STONE_FRAG}`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb = bridgeColor(vBP, normalize(vBN), bEmit);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * bEmit * 1.6;');
  };
  return m;
}

function bake(renderer: THREE.WebGLRenderer, root: THREE.Object3D): BridgeArt {
  const scene = new THREE.Scene();
  const mat = stoneMaterial();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const old = m.material as THREE.Material | THREE.Material[];
      (Array.isArray(old) ? old : [old]).forEach((x) => {
        for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose();
        x.dispose();
      });
      m.material = mat;
    }
  });
  scene.add(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x4a4030, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sun.position.set(-6, 10, 9);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9fc4ff, 0.5);
  fill.position.set(8, 2, 6);
  scene.add(fill);

  const pad = 0.4;
  const l = box.min.x - pad;
  const r = box.max.x + pad;
  const top = box.max.y + 1.2;
  const bottom = box.min.y - 0.8;
  const cam = new THREE.OrthographicCamera(l, r, top - DECK_Y, bottom - DECK_Y, -100, 100);
  // look slightly down at the deck so the walkway and the far balustrade read
  cam.position.set(0, DECK_Y + Math.sin(ELEV) * 30, Math.cos(ELEV) * 30);
  cam.lookAt(0, DECK_Y, 0);
  cam.updateProjectionMatrix();
  const wWorld = (r - l) * BRIDGE_SCALE;
  const hWorld = (top - bottom) * BRIDGE_SCALE;
  const pw = Math.round(wWorld * RES);
  const ph = Math.round(hWorld * RES);
  renderer.setSize(pw, ph, false);
  renderer.render(scene, cam);
  const c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  c.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
  // world origin: the ground line at the left end of the bridge body
  const spr: Spr = { c, ox: (-BODY_X - l) * BRIDGE_SCALE, oy: (top - DECK_Y) * BRIDGE_SCALE, w: wWorld, h: hWorld };
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.geometry.dispose();
  });
  mat.dispose();
  return { spr, x0: 0, x1: 2 * BODY_X * BRIDGE_SCALE };
}
