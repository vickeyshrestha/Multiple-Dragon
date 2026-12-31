/**
 * The painted Himalaya / Mustang houses of stage 5's village, as real 3D pieces inside the stage's perspective scene:
 * front, roof slope, side walls, roof edges, foot and the undersides of the eaves each lie on a plane of their own, so
 * the camera itself shows the right side of every house, at the right angle, wherever it stands on the screen.
 * Pictures and measurements: scratch/make_himalaya_houses.mjs (art/himalaya_houses/README.md).
 */
import * as THREE from 'three';
import { STAGE5_ZONE2_START } from './stage5Assets';
import { HIMALAYA_HOUSES, type HimalayaHouse } from './himalayaHousesData';

/** the atlases (also in STAGE_TEXTURES of texturePreload.ts: raise ?v= in both when they are cut again) */
export const HIMALAYA_ATLASES = ['/textures/himalaya_houses_1.webp', '/textures/himalaya_houses_2.webp'];
/** how deep the houses are, compared with their painted side walls */
const DEPTH = 0.7;
/** the houses down the street: low next to tall, the prayer wheels at the entrance, the monastery near the end; the last one hides where the finale's crowd begins */
export const VILLAGE_ORDER = ['prayer_wheels', 'lo_manthang', 'sherpa', 'shepherd', 'striped', 'tea_house', 'manang', 'lodge', 'yak_stable', 'abandoned', 'monastery', 'merchant'];
/** The village begins behind the first Quesadilla fight's arena (camera locked at 5300, screen up to 6580; the side
 *  wall of the first house reaches ~110 px to its left) and ends
 *  before the open snow of the last fight (finaleCrowd.ts). */
export const VILLAGE_START = STAGE5_ZONE2_START + 340;
export const VILLAGE_END = 13180;

export interface VillageHouse { h: HimalayaHouse; /** middle of its walls */ x: number; left: number; right: number }
/** one house after the other with equal gaps */
export const HIMALAYA_VILLAGE: VillageHouse[] = (() => {
  const hs = VILLAGE_ORDER.map((id) => HIMALAYA_HOUSES.find((h) => h.id === id)!);
  const gap = (VILLAGE_END - VILLAGE_START - hs.reduce((n, h) => n + (h.tip[0] + h.tip[1]) * h.s, 0)) / (hs.length - 1);
  let at = VILLAGE_START;
  return hs.map((h) => {
    const left = at, x = left + h.tip[0] * h.s, right = x + h.tip[1] * h.s;
    at = right + gap;
    return { h, x, left, right };
  });
})();
const spot = (id: string, dx: number) => HIMALAYA_VILLAGE.find((v) => v.h.id === id)!.x + dx;
/** where the villagers and yaks stand: beside the doors, never in them */
export const VILLAGER_X = [spot('lo_manthang', -150), spot('sherpa', 140), spot('striped', -140), spot('tea_house', -20), spot('manang', 130), spot('lodge', -150), spot('yak_stable', -10), spot('monastery', 170)];
export const YAK_X = [spot('shepherd', -120), spot('lodge', 170), spot('abandoned', 170)];

type P3 = [number, number, number];
const WHITE = [1, 1, 1];
/** the sides look away from the light a little */
const SIDE = [0.86, 0.88, 0.92];
const SNOW = [0.84, 0.89, 0.95];
/** the wood under the eaves: darkest at the wall */
const EAVES = [[0.13, 0.09, 0.065], [0.25, 0.18, 0.125]];
/** how far in the snow on a flat roof is full height: it is painted round at the ends */
const ROUND = 52;

export function houseGeometry(h: HimalayaHouse): THREE.BufferGeometry {
  const pos: number[] = [], uvs: number[] = [], col: number[] = [], idx: number[] = [];
  const [AW, AH] = h.size, D = -h.depth * DEPTH;
  /** four corners, counterclockwise as seen from the side that shows */
  const quad = (p: P3[], uv: number[][], ...c: number[][]) => {
    const n = pos.length / 3;
    for (let i = 0; i < 4; i++) { pos.push(...p[i]); uvs.push(uv[i][0] / AW, 1 - uv[i][1] / AH); col.push(...c[i % c.length]); }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const s of [-1, 1] as const) {
    const i = s < 0 ? 0 : 1;
    /** a side picture between two heights: x (at the upper / lower one) out from the middle, near end in front */
    const side = (r: number[], rows: [number, number], y1: number, y0: number, x1: number, x0: number) => {
      const v = (y: number) => r[1] + ((rows[0] - y) / (rows[0] - rows[1])) * r[3], u = r[0] + r[2];
      const near = [[x0, y0, 0], [x1, y1, 0]] as P3[], far = [[x0, y0, D], [x1, y1, D]] as P3[];
      const c: P3[] = s > 0 ? [near[0], far[0], far[1], near[1]] : [far[0], near[0], near[1], far[1]];
      const a = [[r[0], v(y0)], [u, v(y0)], [u, v(y1)], [r[0], v(y1)]];
      quad(c.map(([x, y, z]) => [x * s, y, z] as P3), s > 0 ? a : [a[1], a[0], a[3], a[2]], SIDE);
    };
    /** a plain strip between two lines that run back */
    const strip = (xa: number, xb: number, ya: number, za: number, yb: number, zb: number, up: boolean, inner: number[], outer: number[]) => {
      const p: P3[] = [[xa * s, ya, za], [xb * s, ya, za], [xb * s, yb, zb], [xa * s, yb, zb]];
      const c = [inner, outer, outer, inner], keep = up === s > 0;
      quad(keep ? p : p.reverse(), [[5, 5], [5, 5], [5, 5], [5, 5]], ...(keep ? c : c.reverse()));
    };
    const w1 = h.wall[0][i] - 3, w0 = h.wall[1][i] - 3, wr = (s < 0 && h.uv.wl) || h.uv.w!, bend = h.kind === 'gable' ? h.h.roof : h.h.under;
    side(wr, h.w, h.w[0], bend, w1, w1);
    side(wr, h.w, bend, 0, w1, w0);
    if (h.plinth && h.p) {
      strip(w0, h.plinth[i] - 3, h.h.floor, 0, h.h.floor, D, true, SNOW, SNOW);
      side(h.uv.p!, h.p, h.p[0], 0, h.plinth[i] - 3, h.plinth[i] - 3);
    }
    const t = h.tip[i] - 3;
    if (h.lower) {
      strip(w1, t, h.lower[1], 0, h.lower[0], D / 2, false, EAVES[0], EAVES[1]);
      strip(w1, t, h.lower[0], D / 2, h.lower[1], D, false, EAVES[0], EAVES[1]);
    } else {
      strip(w1, t, h.h.under, 0, h.h.under, D, false, EAVES[0], EAVES[1]);
      // both pictures of the roof's edge are round where they meet: full snow across the corner, just behind it
      const r = h.uv.f!, y1 = h.h.roof, y0 = h.h.under + 8, v = (y: number) => r[1] + ((h.f[0] - y) / (h.f[0] - h.f[1])) * r[3];
      const u = (x: number) => r[0] + ((h.fx[0] + x * s) / (h.fx[0] + h.fx[1])) * r[2], a = t - ROUND, b = t - 2 * ROUND, z = -ROUND * DEPTH;
      const c: P3[] = [[a * s, y0, 0], [(t - 2) * s, y0, z], [(t - 2) * s, y1 - 20, z], [a * s, y1, 0]], q = [[u(a), v(y0)], [u(b), v(y0)], [u(b), v(y1)], [u(a), v(y1)]];
      quad(s > 0 ? c : [c[1], c[0], c[3], c[2]], s > 0 ? q : [q[1], q[0], q[3], q[2]], [0.93, 0.94, 0.96]);
    }
    side(h.uv.e!, h.e, h.e[0], h.e[1], t, t);
  }
  const face = (r: number[], y1: number, z1: number, y0: number, c: number[]) =>
    quad([[-h.fx[0], y0, 0], [h.fx[1], y0, 0], [h.fx[1], y1, z1], [-h.fx[0], y1, z1]], [[r[0], r[1] + r[3]], [r[0] + r[2], r[1] + r[3]], [r[0] + r[2], r[1]], [r[0], r[1]]], c);
  if (h.r) face(h.uv.r!, h.r[0], ((h.r[0] - h.r[1]) / (h.h.ridge! - h.r[1])) * (D / 2), h.r[1], WHITE);
  face(h.uv.f!, h.f[0], 0, 0, WHITE);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** The pictures as they are painted (no scene light, no fog), with soft edges. */
function houseMaterial(tex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, tint: { value: new THREE.Color().setRGB(0.95, 0.97, 1, THREE.LinearSRGBColorSpace) } },
    vertexShader: 'attribute vec3 color; varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 tint; varying vec2 vUv; varying vec3 vC; void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.06) discard; gl_FragColor = vec4(t.rgb * vC * tint, t.a); }',
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, // (the pictures are premultiplied)
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

export class HimalayaVillage {
  public readonly group = new THREE.Group();
  private readonly houses: { mesh: THREE.Mesh; v: VillageHouse }[] = [];
  private readonly textures: THREE.Texture[];
  private readonly materials: THREE.ShaderMaterial[];

  private warm = false;

  /** y = the snow they stand on, z = the plane of their fronts */
  constructor(private readonly y: number, private readonly z: number, anisotropy: number) {
    const loader = new THREE.TextureLoader();
    this.textures = HIMALAYA_ATLASES.map((url) => {
      const t = loader.load(url);
      t.premultiplyAlpha = true;
      t.anisotropy = Math.min(4, anisotropy);
      return t;
    });
    this.materials = this.textures.map(houseMaterial);
    for (const v of HIMALAYA_VILLAGE) {
      const mesh = new THREE.Mesh(houseGeometry(v.h), this.materials[v.h.atlas]);
      mesh.frustumCulled = false; // (update() hides the ones off the screen)
      this.group.add(mesh);
      this.houses.push({ mesh, v });
    }
  }

  /** Things at the houses' depth would drift against the street in front: keep every house level with its place there. */
  public update(cx: number, camDist: number, viewW: number): void {
    const k = (camDist - this.z) / camDist;
    // drawn once, wherever they are, as soon as the pictures are there: no hitch when the first house comes into view
    const all = !this.warm && this.textures.every((t) => !!t.image);
    if (all) this.warm = true;
    for (const { mesh, v } of this.houses) {
      const dx = v.x - cx;
      mesh.visible = all || (v.right > cx - viewW * 0.65 && v.left < cx + viewW * 0.65);
      if (!mesh.visible) continue;
      mesh.position.set(cx + dx * k, this.y, this.z);
      mesh.scale.setScalar(k * v.h.s);
      mesh.renderOrder = -10 - Math.abs(dx) / 1000; // (from the edges of the screen inwards: that is back to front)
    }
  }

  /** The houses near the screen as boxes: walls, and the roof ridge of the gables further back. */
  public boxes(cx: number, camDist: number, viewW: number): THREE.Box3[] {
    const k = (camDist - this.z) / camDist, out: THREE.Box3[] = [];
    for (const { h, x, left, right } of HIMALAYA_VILLAGE) {
      if (right < cx - viewW * 0.65 || left > cx + viewW * 0.65) continue;
      const m = k * h.s, X = cx + (x - cx) * k, D = h.depth * DEPTH * m;
      const box = (a: number, b: number, y0: number, y1: number, z0: number, z1: number) => out.push(new THREE.Box3(new THREE.Vector3(X - a * m, this.y + y0 * m, this.z - z0), new THREE.Vector3(X + b * m, this.y + y1 * m, this.z - z1)));
      box(h.wall[1][0], h.wall[1][1], 0, h.h.under, D, 0);
      if (h.h.ridge) box(h.tip[0], h.tip[1], h.h.under, h.h.ridge - 6, D / 2 + 1, D / 2);
      else box(h.tip[0] - 20, h.tip[1] - 20, h.h.under, h.h.roof - 8, D, 0);
    }
    return out;
  }

  public dispose(): void {
    for (const t of this.textures) t.dispose();
    for (const m of this.materials) m.dispose();
    for (const { mesh } of this.houses) mesh.geometry.dispose();
  }
}
