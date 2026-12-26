/**
 * The street of stages 2-1 and 3-1: pine soil, mossy boulders, broken rock and a leafy stone floor that flow into each
 * other as the players walk on. Same use as UrbanRoad3D (the asphalt of stage 1-1).
 *
 * public/textures/forest_street(_lite).webp = four strips on top of each other, baked by scratch/make_forest_street.mjs
 * already lit and lying down at the slant of the original road; forest_street_h.webp = how high everything stands, so
 * that at a border the stones stay visible while the soil closes in between them. One quad, at most 4 texture reads.
 */
import * as THREE from 'three';
import { releaseGlCanvas } from './canvasReset';
import { isMaxFeatureOn, useFullModels, webglPixelRatio } from './graphicsSettings';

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

/** One strip is four times as long as the street is deep. */
const STRIP = 4;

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
uniform float uCam, uSun, uSheen;
uniform int uZones[8];
uniform vec3 uSunColor;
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
  if (uSheen > 0.0) {
    vec2 d = (vPx - vec2(uSun, uSize.y * 0.3)) / vec2(uSize.y * 1.7, uSize.y * 0.8);
    col += col * uSunColor * uSheen * exp(-dot(d, d));
  }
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
        uSun: { value: 900 },
        uSunColor: { value: new THREE.Color(0xffd27d) },
        uSheen: { value: 0 },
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
    this.mesh.material.uniforms.uSun.value = screenX;
    this.mesh.material.uniforms.uSunColor.value.setHex(color);
  }

  public resize(viewW: number, viewH: number, laneTop: number): void {
    const bandH = Math.max(32, Math.round(viewH - laneTop));
    if (!this.renderer || (bandH === this.bandH && viewW === this.viewW)) return;
    this.viewW = viewW;
    this.bandH = bandH;
    this.mesh.material.uniforms.uSize.value.set(viewW, bandH);
    this.applyGraphicsSettings();
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer || this.viewW === 0) return;
    this.mesh.material.uniforms.uSheen.value = isMaxFeatureOn('asphaltSheen') ? 0.28 : 0;
    this.renderer.setPixelRatio(webglPixelRatio());
    this.renderer.setSize(this.viewW, this.bandH, false);
  }

  /** Renders the street for the given world camera X; null while its pictures load or without WebGL. */
  public render(cameraX: number): HTMLCanvasElement | null {
    if (!this.renderer || this.viewW === 0 || this.loaded < this.textures.length) return null;
    this.mesh.material.uniforms.uCam.value = cameraX;
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  public dispose(): void {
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
