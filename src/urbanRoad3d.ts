import * as THREE from 'three';
import { isMaxFeatureOn, useFullModels, webglPixelRatio } from './graphicsSettings';

/** Albedo image aspect (2048x869) used until the texture finishes loading. */
const DEFAULT_TEX_ASPECT = 2048 / 869;

export type RoadSurface = 'asphalt' | 'forest';
/** Kathmandu keeps its asphalt; Pokhara (2-1) and the Ciya Cafe street (3-1) are pine-forest soil */
export const roadSurface = (stage: number): RoadSurface => (stage === 2 || stage === 3 ? 'forest' : 'asphalt');
/** [colour, relief] pictures of a surface; the website gets the lighter ones */
export function roadTextures(surface: RoadSurface): [string, string] {
  if (surface === 'asphalt') return ['/textures/urban_asphalt_albedo.png', '/textures/urban_asphalt_bump.png'];
  const q = useFullModels() ? '' : '_lite';
  return [`/textures/forest_ground_albedo${q}.webp`, `/textures/forest_ground_bump${q}.webp`];
}

/**
 * The PBR street band of Stages 1, 2 and 3: neutral asphalt, or the forest soil (scratch/make_forest_ground.mjs).
 * Renders a screen-aligned lit plane (laneTop..viewH) into its own canvas, scrolling the
 * repeat-wrapped albedo + bump textures with the camera. Uses MeshStandardMaterial with neutral
 * white lights so the asphalt stays charcoal-gray now and responds to dynamic lights added later.
 */
export class UrbanRoad3D {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  /** True when the GPU dropped this renderer's WebGL context (it never draws again until rebuilt). */
  public isContextLost(): boolean {
    return !!this.renderer?.getContext().isContextLost();
  }
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);
  private albedoTex: THREE.Texture;
  private bumpTex: THREE.Texture;
  private material: THREE.MeshStandardMaterial;
  private mesh: THREE.Mesh | null = null;
  private texAspect = DEFAULT_TEX_ASPECT;
  private viewW = 0;
  private bandH = 0;
  private tileW = 1;
  private disposed = false;
  // MAXIMUM tier: NFS-style specular sheen, sky/ground bounce, tessellated displacement
  private sheenMode = false; // MAXIMUM 'asphaltSheen'
  private tessMode = false; // MAXIMUM 'tessellation'
  private sheenLight: THREE.PointLight;
  private hemiLight: THREE.HemisphereLight;
  private roughnessTex: THREE.CanvasTexture | null = null;
  private envTex: THREE.Texture | null = null;
  private sunScreenX = 900;

  constructor(readonly surface: RoadSurface = 'asphalt') {
    const [albedoUrl, bumpUrl] = roadTextures(surface);
    if (surface === 'forest') this.texAspect = 3;
    this.canvas = document.createElement('canvas');
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.setClearColor(0x000000, 0);
    } catch {
      this.renderer = null;
    }

    const loader = new THREE.TextureLoader();
    const setup = (url: string, srgb: boolean) => {
      const tex = loader.load(url, (t) => {
        const img = t.image as HTMLImageElement | undefined;
        if (srgb && img && img.width > 0 && img.height > 0) {
          this.texAspect = img.width / img.height;
          this.updateRepeat();
          albedoLoaded(img);
        }
      });
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 4;
      return tex;
    };
    const albedoLoaded = (img: HTMLImageElement) => this.buildRoughnessMap(img);
    this.albedoTex = setup(albedoUrl, true);
    this.bumpTex = setup(bumpUrl, false);

    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.albedoTex,
      bumpMap: this.bumpTex,
      bumpScale: 0.18,
      roughness: 0.85,
      metalness: 0.05,
    });

    // Neutral white lighting (no baked orange sun tint); directional light grazes the plane so bump reads
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.0));
    const dir = new THREE.DirectionalLight(0xffffff, 1.7);
    dir.position.set(500, 620, 480);
    this.scene.add(dir);

    // MAXIMUM-only lights (invisible / zero-intensity otherwise)
    this.sheenLight = new THREE.PointLight(0xffd27d, 0, 0, 0);
    this.scene.add(this.sheenLight);
    this.hemiLight = new THREE.HemisphereLight(0xffe2b0, 0x3a3530, 0);
    this.scene.add(this.hemiLight);
    this.sheenMode = isMaxFeatureOn('asphaltSheen');
    this.tessMode = isMaxFeatureOn('tessellation');
    if (this.sheenMode || this.tessMode) this.applyMode();
  }

  /** Sun (or moon) screen position + colour so the MAXIMUM specular sheen tracks it while the camera scrolls. */
  public setLightSource(screenX: number, color: number): void {
    this.sunScreenX = screenX;
    this.sheenLight.color.setHex(color);
  }

  /** Builds a roughness map from albedo luminance: dark tire tracks / damp patches -> glossy, coarse aggregate -> rough. */
  private buildRoughnessMap(img: HTMLImageElement): void {
    const w = 512;
    const h = Math.max(1, Math.round((img.height / img.width) * w));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d', { willReadFrequently: true });
    if (!cx) return;
    cx.drawImage(img, 0, 0, w, h);
    const data = cx.getImageData(0, 0, w, h);
    const d = data.data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    const mean = sum / (d.length / 4);
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      const t = Math.max(0, Math.min(1, (lum - (mean - 22)) / 44));
      // roughness = 0.68 * map -> 0.28 (glossy dark tracks) .. 0.68 (coarse aggregate)
      const v = Math.round((0.41 + 0.59 * t) * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    cx.putImageData(data, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    this.roughnessTex = tex;
    this.updateRepeat();
    if (this.sheenMode) this.applyMode();
  }

  /** Tiny procedural sky environment (warm sky, bright sun disc, dark ground) for envMap reflections. */
  private buildEnvMap(): THREE.Texture | null {
    if (!this.renderer) return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const cx = c.getContext('2d');
    if (!cx) return null;
    const g = cx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#1e3a5f');
    g.addColorStop(0.45, '#f4b26b');
    g.addColorStop(0.52, '#3b342e');
    g.addColorStop(1, '#141210');
    cx.fillStyle = g;
    cx.fillRect(0, 0, 256, 128);
    const sun = cx.createRadialGradient(160, 52, 0, 160, 52, 22);
    sun.addColorStop(0, 'rgba(255,248,220,1)');
    sun.addColorStop(1, 'rgba(255,210,125,0)');
    cx.fillStyle = sun;
    cx.fillRect(0, 0, 256, 128);
    const eq = new THREE.CanvasTexture(c);
    eq.mapping = THREE.EquirectangularReflectionMapping;
    eq.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const out = pmrem.fromEquirectangular(eq).texture;
    pmrem.dispose();
    eq.dispose();
    return out;
  }

  /** Switch material/geometry between HIGH (unchanged) and MAXIMUM. */
  private applyMode(): void {
    const m = this.material;
    const soil = this.surface === 'forest'; // dry needles: the sun warms them, they never shine like a road
    if (this.sheenMode) {
      if (!this.envTex) this.envTex = this.buildEnvMap();
      m.bumpScale = 0.32;
      m.roughness = soil ? 1 : 0.68;
      m.roughnessMap = this.roughnessTex;
      m.envMap = this.envTex;
      m.envMapIntensity = soil ? 0.35 : 1.4;
      this.sheenLight.intensity = soil ? 1.1 : 2.4;
      this.hemiLight.intensity = 0.35;
    } else {
      m.bumpScale = 0.18;
      m.roughness = 0.85;
      m.roughnessMap = null;
      m.envMap = null;
      m.envMapIntensity = 1;
      this.sheenLight.intensity = 0;
      this.hemiLight.intensity = 0;
    }
    if (this.tessMode) {
      m.displacementMap = this.bumpTex;
      m.displacementScale = 6;
      m.displacementBias = -3;
    } else {
      m.displacementMap = null;
      m.displacementScale = 1;
      m.displacementBias = 0;
    }
    m.needsUpdate = true;
  }

  public resize(viewW: number, viewH: number, laneTop: number): void {
    if (!this.renderer || this.disposed) return;
    const bandH = Math.max(32, Math.round(viewH - laneTop));
    if (bandH === this.bandH && viewW === this.viewW) return;
    this.viewW = viewW;
    this.bandH = bandH;
    this.renderer.setPixelRatio(webglPixelRatio());
    this.renderer.setSize(viewW, bandH, false);

    this.camera.left = 0;
    this.camera.right = viewW;
    this.camera.top = 0;
    this.camera.bottom = -bandH;
    this.camera.updateProjectionMatrix();

    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    // MAXIMUM: 256x96 tessellation for displacement relief; HIGH/LOW keep a single quad
    const seg = this.tessMode ? [256, 96] : [1, 1];
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(viewW, bandH, seg[0], seg[1]), this.material);
    this.mesh.position.set(viewW / 2, -bandH / 2, 0);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.updateRepeat();
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer || this.viewW === 0) return;
    const wantSheen = isMaxFeatureOn('asphaltSheen');
    const wantTess = isMaxFeatureOn('tessellation');
    if (wantSheen !== this.sheenMode) {
      this.sheenMode = wantSheen;
      this.applyMode();
    }
    if (wantTess !== this.tessMode) {
      this.tessMode = wantTess;
      this.applyMode();
      // Force geometry rebuild with the new tessellation level
      const w = this.viewW;
      const h = this.bandH;
      this.viewW = 0;
      this.resize(w, h, 0); // viewH - laneTop == previous band height
      return;
    }
    this.renderer.setPixelRatio(webglPixelRatio());
    this.renderer.setSize(this.viewW, this.bandH, false);
  }

  private updateRepeat(): void {
    if (this.bandH <= 0) return;
    // One texture tile spans the full street depth vertically, keeping the image's aspect horizontally
    this.tileW = this.bandH * this.texAspect;
    const rx = this.viewW / this.tileW;
    this.albedoTex.repeat.set(rx, 1);
    this.bumpTex.repeat.set(rx, 1);
    this.roughnessTex?.repeat.set(rx, 1);
  }

  /** Renders the street band for the given world camera X; returns the canvas, or null if WebGL is unavailable. */
  public render(cameraX: number): HTMLCanvasElement | null {
    if (!this.renderer || this.disposed || !this.mesh) return null;
    const ox = (((cameraX / this.tileW) % 1) + 1) % 1;
    this.albedoTex.offset.x = ox;
    this.bumpTex.offset.x = ox;
    if (this.roughnessTex) this.roughnessTex.offset.x = ox;
    if (this.sheenMode) {
      // Grazing sheen pool on the road directly beneath the sun, shimmering slightly as the camera scrolls
      const sx = Math.max(-200, Math.min(this.viewW + 200, this.sunScreenX));
      this.sheenLight.position.set(sx + Math.sin(cameraX * 0.004) * 40, -this.bandH * 0.3, 240);
    }
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  /** `now`: hand the graphics memory back at once (another road is about to be built) */
  public dispose(now = false): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh?.geometry.dispose();
    this.material.dispose();
    this.albedoTex.dispose();
    this.bumpTex.dispose();
    this.roughnessTex?.dispose();
    this.envTex?.dispose();
    this.renderer?.dispose();
    if (now) this.renderer?.forceContextLoss();
    this.renderer = null;
  }
}
