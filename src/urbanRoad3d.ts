import * as THREE from 'three';
import { getGraphicsSettings } from './graphicsSettings';

/** Albedo image aspect (2048x869) used until the texture finishes loading. */
const DEFAULT_TEX_ASPECT = 2048 / 869;

/**
 * Neutral PBR asphalt street band for Stages 1, 2 and 3 (Kathmandu, Pokhara, Ciya Cafe street).
 * Renders a screen-aligned lit plane (laneTop..viewH) into its own canvas, scrolling the
 * repeat-wrapped albedo + bump textures with the camera. Uses MeshStandardMaterial with neutral
 * white lights so the asphalt stays charcoal-gray now and responds to dynamic lights added later.
 */
export class UrbanRoad3D {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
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

  constructor() {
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
    this.albedoTex = setup('/textures/urban_asphalt_albedo.png', true);
    this.bumpTex = setup('/textures/urban_asphalt_bump.png', false);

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
  }

  public resize(viewW: number, viewH: number, laneTop: number): void {
    if (!this.renderer || this.disposed) return;
    const bandH = Math.max(32, Math.round(viewH - laneTop));
    if (bandH === this.bandH && viewW === this.viewW) return;
    this.viewW = viewW;
    this.bandH = bandH;
    this.renderer.setPixelRatio(getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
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
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(viewW, bandH), this.material);
    this.mesh.position.set(viewW / 2, -bandH / 2, 0);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.updateRepeat();
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer || this.viewW === 0) return;
    this.renderer.setPixelRatio(getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(this.viewW, this.bandH, false);
  }

  private updateRepeat(): void {
    if (this.bandH <= 0) return;
    // One texture tile spans the full street depth vertically, keeping the image's aspect horizontally
    this.tileW = this.bandH * this.texAspect;
    const rx = this.viewW / this.tileW;
    this.albedoTex.repeat.set(rx, 1);
    this.bumpTex.repeat.set(rx, 1);
  }

  /** Renders the street band for the given world camera X; returns the canvas, or null if WebGL is unavailable. */
  public render(cameraX: number): HTMLCanvasElement | null {
    if (!this.renderer || this.disposed || !this.mesh) return null;
    const ox = (((cameraX / this.tileW) % 1) + 1) % 1;
    this.albedoTex.offset.x = ox;
    this.bumpTex.offset.x = ox;
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh?.geometry.dispose();
    this.material.dispose();
    this.albedoTex.dispose();
    this.bumpTex.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
