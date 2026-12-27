/**
 * The street of stages 2-1 and 3-1: pine soil, mossy boulders, broken rock and a leafy stone floor that flow into each
 * other as the players walk on. Same use as UrbanRoad3D (the asphalt of stage 1-1).
 *
 * public/textures/forest_street(_lite).webp = four strips on top of each other, baked by scratch/make_forest_street.mjs
 * already lit and lying down at the slant of the original road; forest_street_h.webp = how high everything stands, so
 * that at a border the stones stay visible while the soil closes in between them.
 * The ground never changes, so each piece of it is worked out once (TILE wide) and then only scrolled along.
 */
import * as THREE from 'three';
import { releaseGlCanvas } from './canvasReset';
import { fullPixelRatio, isMaxFeatureOn, useFullModels } from './graphicsSettings';

export const SOIL = 0, MOSS = 1, ROCK = 2, LEAVES = 3;
/** World px from the heart of one ground to the heart of the next. */
export const ZONE = 1500;
/** The grounds from the start of a stage to its end (8 of them cover the 9600 px street plus one screen). */
export const FOREST_ZONES: Record<number, readonly number[]> = {
  2: [SOIL, LEAVES, MOSS, ROCK, SOIL, MOSS, LEAVES, ROCK],
  3: [ROCK, MOSS, LEAVES, SOIL, ROCK, LEAVES, SOIL, MOSS],
};
export const hasForestStreet = (stage: number): boolean => stage in FOREST_ZONES;
export const forestStreetTextures = (): string[] => [`/textures/forest_street${useFullModels() ? '' : '_lite'}.webp`, '/textures/forest_street_h.webp'];

/** Length of one painted piece of street; each holds LAP more, so that no gap shows where two meet. */
export const TILE = 320;
const LAP = 2;
/** The numbers of the pieces on screen. */
export function streetTiles(cameraX: number, viewW: number): number[] {
  const out: number[] = [];
  for (let i = Math.floor(cameraX / TILE); i * TILE < cameraX + viewW; i++) out.push(i);
  return out;
}

/** One strip is four times as long as the street is deep. */
const STRIP = 4;

/** how far the sheen reaches, in widths of its bell curve */
const SHEEN_REACH = 2;

const VERT = `
varying vec2 vPx;
uniform vec2 uSize;
void main() {
  vPx = vec2(uv.x, 1.0 - uv.y) * uSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = `
precision highp float;
varying vec2 vPx; // px from the top left corner of the street
uniform sampler2D uMap, uTall;
uniform vec2 uSize;
uniform float uCam;
uniform int uZones[8];
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
int zone(int i) { return uZones[clamp(i, 0, 7)]; }
void main() {
  float up = uSize.y - vPx.y, wx = uCam + vPx.x, v = vPx.y / uSize.y;
  // where on the ground this is (the far side leans to the right, like everything painted on it)
  vec2 g = vec2(wx - up * 0.57, vPx.y * 1.9) / uSize.y;
  float n = (noise(g * 1.3 + 7.0) - 0.5) * 0.75 + (noise(g * 4.1) - 0.5) * 0.3 + (noise(g * 13.0) - 0.5) * 0.08;
  float z = max(0.0, (wx - up * 0.57) / ${ZONE.toFixed(1)} + n);
  int i = int(floor(z));
  float a = float(zone(i)), b = float(zone(i + 1)), t = smoothstep(0.14, 0.86, fract(z));
  vec2 st = vec2(wx / (uSize.y * ${STRIP.toFixed(1)}), clamp(v, 0.004, 0.996) * 0.25);
  vec2 dx = vec2(dFdx(st.x), 0.0), dy = vec2(0.0, 0.25 * fwidth(v));
  vec2 sa = st + vec2(0.0, a * 0.25), sb = st + vec2(0.0, b * 0.25);
  float ha = textureGrad(uTall, sa, dx, dy).r, hb = textureGrad(uTall, sb, dx, dy).r;
  float w = smoothstep(-0.2, 0.2, (hb - ha) * 0.9 * (1.0 - abs(t * 2.0 - 1.0)) + (t * 2.0 - 1.0) * 0.62);
  vec3 col = mix(textureGrad(uMap, sa, dx, dy).rgb, textureGrad(uMap, sb, dx, dy).rgb, w);
  // slow changes of light, so the pattern never looks repeated; the far side sinks into the shade of the houses
  col *= 0.82 + 0.16 * noise(g * 0.8 + 40.0) + 0.2 * noise(g * vec2(5.0, 0.5) + 90.0);
  col *= mix(0.8, 1.0, smoothstep(0.0, 0.3, v));
  gl_FragColor = vec4(col, 1.0);
}`;

export class ForestRoad3D {
  public readonly canvas: HTMLCanvasElement = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, -1, 1);
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private textures: THREE.Texture[];
  private loaded = 0;
  private viewW = 0;
  private bandH = 0;
  private ratio = 0;
  private tiles = new Map<number, HTMLCanvasElement>();
  private spare: HTMLCanvasElement[] = [];
  private sunX = 900;
  private sunColor = 0xffd27d;
  private sheen: { color: number; pic: HTMLCanvasElement | null } | null = null;

  constructor(public readonly stage: number) {
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
      this.renderer.setClearColor(0x000000, 0);
    } catch {
      this.renderer = null;
    }
    const loader = new THREE.TextureLoader();
    this.textures = forestStreetTextures().map((url) => {
      const tex = loader.load(url, () => this.loaded++);
      tex.wrapS = THREE.RepeatWrapping;
      tex.flipY = false; // strip 0 on top
      tex.colorSpace = THREE.NoColorSpace; // blended and shown as painted
      return tex;
    });
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uMap: { value: this.textures[0] },
        uTall: { value: this.textures[1] },
        uSize: { value: new THREE.Vector2(1, 1) },
        uCam: { value: 0 },
        uZones: { value: [...(FOREST_ZONES[stage] ?? FOREST_ZONES[2])] },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  /** True when the GPU dropped this renderer's WebGL context (it never draws again until rebuilt). */
  public isContextLost(): boolean {
    return !!this.renderer?.getContext().isContextLost();
  }

  public setLightSource(screenX: number, color: number): void {
    this.sunX = screenX;
    this.sunColor = color;
  }

  public resize(viewW: number, viewH: number, laneTop: number): void {
    const bandH = Math.max(32, Math.round(viewH - laneTop));
    if (!this.renderer || (bandH === this.bandH && viewW === this.viewW)) return;
    this.viewW = viewW;
    this.bandH = bandH;
    this.mesh.material.uniforms.uSize.value.set(TILE + LAP, bandH);
    this.ratio = 0;
    this.applyGraphicsSettings();
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer || this.viewW === 0) return;
    const ratio = fullPixelRatio(); // (the painted pieces cost nothing to keep sharp: no dynamic resolution here)
    if (ratio === this.ratio) return;
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(TILE + LAP, this.bandH, false);
    this.tiles.clear();
    this.spare.length = 0;
  }

  private paint(i: number): HTMLCanvasElement | null {
    const have = this.tiles.get(i);
    if (have) return have;
    if (!this.renderer || this.isContextLost()) return null;
    const c = this.spare.pop() ?? document.createElement('canvas');
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
    }
    const g = c.getContext('2d', { alpha: false });
    if (!g) return null;
    this.mesh.material.uniforms.uCam.value = i * TILE;
    this.renderer.render(this.scene, this.camera);
    g.drawImage(this.canvas, 0, 0);
    this.tiles.set(i, c);
    return c;
  }

  /** the light of the sun on the ground (MAXIMUM): the ground's own colour times 1 + sheen, which is what dodging by
   *  s / (1 + s) does */
  private sheenPicture(): HTMLCanvasElement | null {
    if (this.sheen?.color === this.sunColor) return this.sheen.pic;
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 48;
    const g = c.getContext('2d');
    if (g) {
      const col = new THREE.Color(this.sunColor);
      const px = g.createImageData(c.width, c.height);
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++) {
          const dx = ((x + 0.5) / c.width - 0.5) * 2 * SHEEN_REACH, dy = ((y + 0.5) / c.height - 0.5) * 2 * SHEEN_REACH;
          const k = 0.28 * Math.max(0, Math.exp(-dx * dx - dy * dy) - Math.exp(-SHEEN_REACH * SHEEN_REACH));
          [col.r, col.g, col.b].forEach((v, n) => (px.data[(y * c.width + x) * 4 + n] = Math.round((255 * v * k) / (1 + v * k))));
          px.data[(y * c.width + x) * 4 + 3] = 255;
        }
      g.putImageData(px, 0, 0);
    }
    this.sheen = { color: this.sunColor, pic: g ? c : null };
    return this.sheen.pic;
  }

  /** Draws the street from `top` down for the given world camera X; false while its pictures load or without WebGL. */
  public draw(ctx: CanvasRenderingContext2D, cameraX: number, top: number): boolean {
    if (!this.renderer || this.viewW === 0 || this.loaded < this.textures.length) return false;
    const now = streetTiles(cameraX, this.viewW);
    const first = now[0], last = now[now.length - 1];
    for (const [i, c] of this.tiles) {
      if (i >= first - 2 && i <= last + 2) continue;
      this.tiles.delete(i);
      if (this.spare.length < 3) this.spare.push(c);
    }
    const pics = now.map((i) => this.paint(i));
    if (pics.some((c) => !c)) return false;
    // from the right to the left: every piece lies over the seam of the next
    for (let k = now.length - 1; k >= 0; k--) ctx.drawImage(pics[k]!, now[k] * TILE - cameraX, top, TILE + LAP, this.bandH);
    // the next piece is ready before it scrolls in, one a frame
    const ahead = [last + 1, first - 1].find((i) => !this.tiles.has(i));
    if (ahead !== undefined) this.paint(ahead);
    if (isMaxFeatureOn('asphaltSheen')) {
      const pic = this.sheenPicture();
      const rx = this.bandH * 1.7 * SHEEN_REACH, ry = this.bandH * 0.8 * SHEEN_REACH;
      if (pic && this.sunX + rx > 0 && this.sunX - rx < this.viewW) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, top, this.viewW, this.bandH);
        ctx.clip();
        ctx.globalCompositeOperation = 'color-dodge';
        ctx.drawImage(pic, this.sunX - rx, top + this.bandH * 0.3 - ry, rx * 2, ry * 2);
        ctx.restore();
      }
    }
    return true;
  }

  public dispose(): void {
    this.tiles.clear();
    this.spare.length = 0;
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.textures.forEach((t) => t.dispose());
    const lost = this.isContextLost();
    this.renderer?.dispose();
    if (!lost) {
      releaseGlCanvas(this.canvas);
      this.renderer?.forceContextLoss(); // hand the memory back now, not at the next clean-up
    }
    this.renderer = null;
  }
}
