/**
 * Stage 2-2 3D dinosaurs (velociraptor + triceratops + stegosaurus). Static sculpts (public/assets/models/stage2_2_raptor.glb,
 * stage2_2_trike.glb, textures -> 1K, gltfpack -si 0.07 / 0.12 -cc) animated with a vertex-shader rig:
 * alternating legs swing from the hips with a knee bend, the tail sways, the head bobs, the raptor tucks for its
 * pounce and the triceratops lowers its horns to charge.
 * Performance: the rigged model is rendered ONCE per pose into sprite frames when it loads (a full run cycle, a
 * leap, a horn charge cycle), then the stage just blits frames - real 3D-shaded motion at sprite cost, however
 * many dinosaurs are on screen. The WebGL renderer is disposed as soon as the frames are baked.
 *
 * Model space: x lateral, y up (feet at 0), z forward (head at +Z). Frames are rendered facing screen-right in a
 * slight 3/4 view; the stage mirrors them for left-facing dinosaurs.
 */
import * as THREE from 'three';
import type { Spr } from './contraArt';

type Species = 'raptor' | 'trike' | 'stego';

interface SpeciesDef {
  url: string;
  /** world units per model unit */
  scale: number;
  /** model z of the legs (the ground anchor) */
  anchorZ: number;
  /** frame box in model units around the anchor: left, right (along the body), top */
  box: { l: number; r: number; top: number; bottom: number };
  rig: string;
}

const COMMON = `
uniform float uPhase; uniform float uLeap; uniform float uCharge;
vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
// swing a leg about its hip (z,y plane), then bend the lower leg about the moved knee
void leg(inout vec3 p, inout vec3 n, float w, vec2 hip, float kneeY, float a, float bend) {
  if (w <= 0.0) return;
  vec2 q = vec2(p.z, p.y);
  vec2 r = hip + rot2(q - hip, a * w);
  vec2 knee = hip + rot2(vec2(hip.x, kneeY) - hip, a);
  float lw = w * smoothstep(kneeY + 0.06 * hip.y, kneeY - 0.06 * hip.y, q.y);
  r = knee + rot2(r - knee, bend * lw);
  p.z = r.x; p.y = r.y;
  n.zy = rot2(n.zy, a * w + bend * lw);
}`;

const RAPTOR_RIG = `${COMMON}
void dinoRig(inout vec3 p, inout vec3 n) {
  vec3 o = p;
  // the sculpt holds its neck bolt upright with the head turned sideways (+X, at the lens once framed): swing the
  // head round to the running direction (+Z), then lay the neck forward and lift the snout level
  float hy = smoothstep(0.82, 0.95, o.y) * smoothstep(0.55, 0.7, o.z);
  vec2 hxz = rot2(vec2(p.x, p.z - 0.8), 1.5708 * hy);
  p.x = hxz.x; p.z = 0.8 + hxz.y;
  n.xz = rot2(n.xz, 1.5708 * hy);
  float nk = (-0.75 + sin(uPhase * 2.0) * 0.06 - uLeap * 0.25) * smoothstep(0.62, 0.84, o.y) * smoothstep(0.45, 0.62, o.z);
  vec2 nq = rot2(vec2(p.z - 0.6, p.y - 0.72), nk);
  p.z = 0.6 + nq.x; p.y = 0.72 + nq.y;
  n.zy = rot2(n.zy, nk);
  vec2 hb = vec2(0.6, 0.72) + rot2(vec2(0.2, 0.2), -0.75);
  float hl = 0.6 * hy;
  vec2 hq2 = rot2(vec2(p.z, p.y) - hb, hl);
  p.z = hb.x + hq2.x; p.y = hb.y + hq2.y;
  n.zy = rot2(n.zy, hl);
  float right = smoothstep(-0.04, 0.04, o.x);
  float lm = max(smoothstep(0.52, 0.4, o.y) * smoothstep(0.74, 0.62, o.z) * smoothstep(0.02, 0.14, o.z), smoothstep(0.13, 0.07, o.y));
  float run = 1.0 - uLeap;
  float aR = sin(uPhase) * 0.62 * run + uLeap * 0.75;
  float aL = sin(uPhase + 3.14159) * 0.62 * run + uLeap * 0.6;
  float bR = -(0.5 + 0.5 * cos(uPhase)) * 0.9 * run - uLeap * 1.1;
  float bL = -(0.5 + 0.5 * cos(uPhase + 3.14159)) * 0.9 * run - uLeap * 1.1;
  vec3 pr = p; vec3 nr = n; leg(pr, nr, lm, vec2(0.40, 0.5), 0.27, aR, bR);
  vec3 pl = p; vec3 nl = n; leg(pl, nl, lm, vec2(0.46, 0.5), 0.27, aL, bL);
  p = mix(pl, pr, right); n = normalize(mix(nl, nr, right));
  // tail: counter-sway + lift on the leap
  float tw = smoothstep(0.15, -0.85, o.z);
  vec2 tx = rot2(vec2(p.z - 0.15, p.x), sin(uPhase) * 0.12 * tw * run);
  p.z = 0.15 + tx.x; p.x = tx.y;
  vec2 ty = rot2(vec2(p.z - 0.15, p.y - 0.62), -uLeap * 0.1 * tw);
  p.z = 0.15 + ty.x; p.y = 0.62 + ty.y;
  // feathered arms flare on the pounce
  float aw = smoothstep(0.5, 0.62, o.z) * smoothstep(0.66, 0.5, o.y) * smoothstep(0.3, 0.42, o.y) * smoothstep(0.1, 0.2, abs(o.x));
  p.x += sign(o.x) * uLeap * 0.12 * aw;
  p.y += uLeap * 0.05 * aw;
  // running lean (torso tips forward over the hips, tail lifts) + a roll over each planted foot - real 3D body motion
  float up = smoothstep(0.28, 0.5, o.y);
  float lean = -(0.14 + uLeap * 0.08) * up;
  vec2 lq = rot2(vec2(p.z - 0.43, p.y - 0.45), lean);
  p.z = 0.43 + lq.x; p.y = 0.45 + lq.y;
  n.zy = rot2(n.zy, lean);
  float roll = sin(uPhase) * 0.08 * run * up;
  vec2 rq = rot2(vec2(p.x, p.y - 0.45), roll);
  p.x = rq.x; p.y = 0.45 + rq.y;
  n.xy = rot2(n.xy, roll);
}`;

const TRIKE_RIG = `${COMMON}
void dinoRig(inout vec3 p, inout vec3 n) {
  vec3 o = p;
  float right = smoothstep(-0.15, 0.15, o.x);
  float front = smoothstep(0.0, 0.8, o.z);
  float cols = smoothstep(0.7, 1.0, o.z) * smoothstep(2.8, 2.5, o.z) + smoothstep(-2.0, -1.7, o.z) * smoothstep(-0.2, -0.5, o.z);
  float lm = smoothstep(1.65, 1.15, o.y) * cols;
  float amp = mix(0.32, 0.5, uCharge);
  float s0 = sin(uPhase) * amp;
  float s1 = sin(uPhase + 3.14159) * amp;
  float b0 = -(0.5 + 0.5 * cos(uPhase)) * 0.55;
  float b1 = -(0.5 + 0.5 * cos(uPhase + 3.14159)) * 0.55;
  // diagonal pairs: front-right with hind-left
  vec3 pFR = p; vec3 nFR = n; leg(pFR, nFR, lm, vec2(1.6, 1.7), 0.75, s0, b0);
  vec3 pFL = p; vec3 nFL = n; leg(pFL, nFL, lm, vec2(1.6, 1.7), 0.75, s1, b1);
  vec3 pHR = p; vec3 nHR = n; leg(pHR, nHR, lm, vec2(-1.0, 1.7), 0.75, s1, b1);
  vec3 pHL = p; vec3 nHL = n; leg(pHL, nHL, lm, vec2(-1.0, 1.7), 0.75, s0, b0);
  vec3 pF = mix(pFL, pFR, right); vec3 pH = mix(pHL, pHR, right);
  vec3 nF = mix(nFL, nFR, right); vec3 nH = mix(nHL, nHR, right);
  p = mix(pH, pF, front); n = normalize(mix(nH, nF, front));
  // tail sway
  float tw = smoothstep(-1.6, -4.2, o.z);
  vec2 tx = rot2(vec2(p.z + 1.6, p.x), sin(uPhase) * 0.1 * tw);
  p.z = tx.x - 1.6; p.x = tx.y;
  // head: nods with the gait, drops the horns forward to charge
  float hw = smoothstep(1.5, 2.1, o.z) * smoothstep(1.0, 1.5, o.y);
  vec2 hq = rot2(vec2(p.z - 1.8, p.y - 2.3), (sin(uPhase * 2.0) * 0.05 - uCharge * 0.32) * hw);
  p.z = 1.8 + hq.x; p.y = 2.3 + hq.y;
}`;

const STEGO_RIG = `${COMMON}
void dinoRig(inout vec3 p, inout vec3 n) {
  vec3 o = p;
  float right = smoothstep(-0.15, 0.15, o.x);
  float front = smoothstep(0.9, 1.6, o.z);
  float cols = smoothstep(-0.95, -0.65, o.z) * smoothstep(0.65, 0.35, o.z) + smoothstep(1.85, 2.15, o.z) * smoothstep(3.2, 2.9, o.z);
  float lm = smoothstep(1.3, 0.9, o.y) * cols;
  float s0 = sin(uPhase) * 0.3;
  float s1 = sin(uPhase + 3.14159) * 0.3;
  float b0 = -(0.5 + 0.5 * cos(uPhase)) * 0.5;
  float b1 = -(0.5 + 0.5 * cos(uPhase + 3.14159)) * 0.5;
  vec3 pFR = p; vec3 nFR = n; leg(pFR, nFR, lm, vec2(2.5, 1.35), 0.62, s0, b0);
  vec3 pFL = p; vec3 nFL = n; leg(pFL, nFL, lm, vec2(2.5, 1.35), 0.62, s1, b1);
  vec3 pHR = p; vec3 nHR = n; leg(pHR, nHR, lm, vec2(-0.15, 1.6), 0.8, s1, b1);
  vec3 pHL = p; vec3 nHL = n; leg(pHL, nHL, lm, vec2(-0.15, 1.6), 0.8, s0, b0);
  vec3 pF = mix(pFL, pFR, right); vec3 pH = mix(pHL, pHR, right);
  vec3 nF = mix(nFL, nFR, right); vec3 nH = mix(nHL, nHR, right);
  p = mix(pH, pF, front); n = normalize(mix(nH, nF, front));
  // tail: lazy sway on the walk; the thagomizer swipe (uCharge) whips it out toward the lens and back, lifted
  float tw = smoothstep(-0.8, -4.4, o.z);
  float sway = (sin(uPhase) * 0.07 + uCharge * sin(uPhase) * 0.75) * tw;
  vec2 tx = rot2(vec2(p.z + 0.8, p.x), sway);
  p.z = tx.x - 0.8; p.x = tx.y;
  n.zx = rot2(n.zx, sway);
  p.y += uCharge * 0.4 * tw * tw * (0.6 + 0.4 * abs(sin(uPhase)));
  // head: a low nod with the gait
  float hw = smoothstep(3.0, 3.6, o.z);
  vec2 hq = rot2(vec2(p.z - 3.2, p.y - 1.9), sin(uPhase * 2.0) * 0.05 * hw);
  p.z = 3.2 + hq.x; p.y = 1.9 + hq.y;
  // body sways over the planted legs
  float roll = sin(uPhase) * 0.035 * smoothstep(0.9, 1.6, o.y);
  vec2 rq = rot2(vec2(p.x, p.y - 1.0), roll);
  p.x = rq.x; p.y = 1.0 + rq.y;
}`;

const DEFS: Record<Species, SpeciesDef> = {
  raptor: { url: '/assets/models/stage2_2_raptor.glb', scale: 171, anchorZ: 0.43, box: { l: -1.32, r: 1.15, top: 1.2, bottom: -0.16 }, rig: RAPTOR_RIG },
  stego: { url: '/assets/models/stage2_2_stego.glb', scale: 34, anchorZ: 1.2, box: { l: -5.8, r: 3.6, top: 4.5, bottom: -0.45 }, rig: STEGO_RIG },
  trike: { url: '/assets/models/stage2_2_trike.glb', scale: 61.6, anchorZ: 0.3, box: { l: -4.7, r: 4.4, top: 4.3, bottom: -0.45 }, rig: TRIKE_RIG },
};

/** sprite pixels per world unit (matches the 2D creature art) */
const RES = 1.6;
/** view: facing screen-right, turned a little toward the lens, seen from slightly above */
const YAW = Math.PI / 2 - 0.42;
const ELEV = 0.2;

export interface DinoFrames {
  run: Spr[];
  /** raptor pounce / trike horn-charge cycle / stegosaurus tail swipe */
  alt: Spr[];
}

const frames: Partial<Record<Species, DinoFrames>> = {};
let started = false;
let bakeSettled = false;
/** baked OR failed (the stage loader stops waiting) */
export function dinoFramesSettled(): boolean {
  return bakeSettled;
}

export function dinoFrames(s: Species): DinoFrames | null {
  return frames[s] ?? null;
}

/** iPhone memory: Stage 2-2 is over, drop the baked frames (only once the bake has finished; ensureDinoFrames bakes again). */
export function releaseDinoFrames(): void {
  if (!bakeSettled) return;
  for (const k of Object.keys(frames) as Species[]) delete frames[k];
  started = false;
  bakeSettled = false;
}

/** load both models and bake their animation frames (idempotent, async, failure leaves the 2D art in place) */
export function ensureDinoFrames(): void {
  if (started) return;
  started = true;
  void (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(1);
      for (const sp of ['raptor', 'trike', 'stego'] as Species[]) {
        try {
          // retry: a dropped download (busy connection) shouldn't leave the 2D stand-ins forever
          let gltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
          for (let attempt = 0; attempt < 4 && !gltf; attempt++) {
            try {
              gltf = await loader.loadAsync(DEFS[sp].url);
            } catch (err) {
              if (attempt === 3) throw err;
              await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
            }
          }
          if (!gltf) continue;
          frames[sp] = bake(renderer, sp, gltf.scene);
          await new Promise((r) => setTimeout(r, 0)); // let the game breathe between species
        } catch (err) {
          console.warn('[dino3d] failed', sp, err);
        }
      }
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

function bake(renderer: THREE.WebGLRenderer, sp: Species, root: THREE.Object3D): DinoFrames {
  const def = DEFS[sp];
  const uniforms = { uPhase: { value: 0 }, uLeap: { value: 0 }, uCharge: { value: 0 } };
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const toRig = rootInv.clone().multiply(mesh.matrixWorld);
    const fromRig = toRig.clone().invert();
    const src = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const m = src.clone();
    m.side = THREE.DoubleSide;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, { uToRig: { value: toRig }, uFromRig: { value: fromRig } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform mat4 uToRig; uniform mat4 uFromRig;\n${def.rig}`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            vec3 rp = (uToRig * vec4(transformed, 1.0)).xyz;
            vec3 rn = normalize(mat3(uToRig) * objectNormal);
            dinoRig(rp, rn);
            transformed = (uFromRig * vec4(rp, 1.0)).xyz;
            #ifndef FLAT_SHADED
              vNormal = normalize(normalMatrix * normalize(mat3(uFromRig) * rn));
            #endif
          }`
        );
    };
    m.customProgramCacheKey = () => `dino-rig-${sp}`;
    mesh.material = m;
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x4a3b2a, 1.6));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
  sun.position.set(-3, 6, 5);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbfe3ff, 1.4);
  rim.position.set(4, 3, -5);
  scene.add(rim);
  // turn the body to face screen-right, anchor (legs) at the origin
  const holder = new THREE.Group();
  holder.matrixAutoUpdate = false;
  const bodyM = new THREE.Matrix4().makeRotationY(YAW).multiply(new THREE.Matrix4().makeTranslation(0, 0, -def.anchorZ)).multiply(rootInv);
  holder.matrix.copy(bodyM);
  holder.add(root);
  const bob = new THREE.Group();
  bob.add(holder);
  scene.add(bob);
  // orthographic camera framing the box (in model units, along screen x after the turn)
  const b = def.box;
  const cam = new THREE.OrthographicCamera(b.l, b.r, b.top, b.bottom, -50, 50);
  cam.position.set(0, Math.sin(ELEV) * 10, Math.cos(ELEV) * 10);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  const wWorld = (b.r - b.l) * def.scale;
  const hWorld = (b.top - b.bottom) * def.scale;
  const pw = Math.round(wWorld * RES);
  const ph = Math.round(hWorld * RES);
  renderer.setSize(pw, ph, false);
  const ox = -b.l * def.scale;
  const oy = b.top * def.scale;
  const snap = (): Spr => {
    renderer.render(scene, cam);
    const c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    c.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
    return { c, ox, oy, w: wWorld, h: hWorld };
  };
  const run: Spr[] = [];
  const alt: Spr[] = [];
  const N = 8;
  for (let i = 0; i < N; i++) {
    const ph2 = (i / N) * Math.PI * 2;
    uniforms.uPhase.value = ph2;
    uniforms.uLeap.value = 0;
    uniforms.uCharge.value = 0;
    // body rises twice per stride (each footfall)
    bob.position.y = Math.abs(Math.sin(ph2)) * (sp === 'raptor' ? 0.035 : 0.05);
    run.push(snap());
  }
  if (sp === 'raptor') {
    // pounce: one tucked pose, slightly pitched nose-down
    uniforms.uPhase.value = 0;
    uniforms.uLeap.value = 1;
    bob.position.y = 0.06;
    bob.rotation.z = 0;
    holder.matrix.copy(new THREE.Matrix4().makeRotationY(YAW).multiply(new THREE.Matrix4().makeRotationX(0.12)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -def.anchorZ)).multiply(rootInv));
    alt.push(snap());
  } else {
    for (let i = 0; i < N; i++) {
      const ph2 = (i / N) * Math.PI * 2;
      uniforms.uPhase.value = ph2;
      uniforms.uCharge.value = 1;
      bob.position.y = Math.abs(Math.sin(ph2)) * (sp === 'stego' ? 0.03 : 0.08);
      alt.push(snap());
    }
  }
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mm of mats) {
        for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose();
        mm.dispose();
      }
    }
  });
  return { run, alt };
}
