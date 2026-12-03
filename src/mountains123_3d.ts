import * as THREE from 'three';
import { getGraphicsSettings } from './graphicsSettings';

function ridgedNoise1D(x: number, seed: number): number {
  let sum = 0;
  let amp = 0.56;
  let freq = 0.0032;
  let weight = 1.0;
  for (let o = 0; o < 5; o++) {
    const n =
      Math.sin(x * freq + seed * (o + 1) * 1.73) * 0.62 +
      Math.cos(x * freq * 1.618 - seed * (o + 2) * 0.91) * 0.38;
    let signal = 1.0 - Math.abs(n);
    signal = signal * signal * weight;
    weight = Math.max(0.25, Math.min(1.0, signal * 1.6));
    sum += signal * amp;
    freq *= 2.09;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Lightweight Three.js WebGL 3D mountain backdrop for Stages 1, 2, and 3.
 * Renders ONLY distant moonlit Himalayan peaks onto a transparent canvas
 * so 2D sky, moon, stars, planes, and city buildings composite seamlessly.
 */
export class Stage123Mountains3D {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private albedoTex: THREE.Texture | null = null;
  private normalTex: THREE.Texture | null = null;
  private snowCapTex: THREE.Texture | null = null;
  private mountainMeshes: THREE.Mesh[] = [];
  private activeStage: 1 | 2 | 3 | 0 = 0;
  private viewW = 1280;
  private viewH = 720;
  private laneTop = 435;
  private camDist = 1175;
  private disposed = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0d182e, 0.00026);
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 30, 5000);

    // Deep midnight-blue ambient + cool silver-blue moonlight directional light
    const amb = new THREE.AmbientLight(0x142038, 1.35);
    this.scene.add(amb);

    const moonDir = new THREE.DirectionalLight(0x9ec5ff, 1.85);
    moonDir.position.set(420, 680, 540);
    this.scene.add(moonDir);

    const loader = new THREE.TextureLoader();
    const setupTex = (url: string, isSRGB: boolean) => {
      const tex = loader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(4, 4);
      tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return tex;
    };
    this.albedoTex = setupTex('/textures/himalayan_mountain_night_albedo.png', true);
    this.normalTex = setupTex('/textures/himalayan_mountain_night_normal.png', false);
    this.snowCapTex = setupTex('/textures/himalayan_snowcap_albedo.png', true);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    } catch {
      this.renderer = null;
    }
  }

  public resize(viewW: number, viewH: number, laneTop: number): void {
    const changed = viewW !== this.viewW || viewH !== this.viewH || laneTop !== this.laneTop;
    this.viewW = Math.max(320, viewW);
    this.viewH = Math.max(240, viewH);
    this.laneTop = laneTop;
    const fovRad = (34 * Math.PI) / 180;
    this.camDist = (this.viewH * 0.5) / Math.tan(fovRad * 0.5);
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setPixelRatio(getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.setSize(this.viewW, this.viewH, false);
    }
    if (changed && this.activeStage !== 0) {
      const st = this.activeStage;
      this.activeStage = 0;
      this.configureStage(st);
    }
  }

  public configureStage(stage: 1 | 2 | 3): void {
    if (this.disposed || this.activeStage === stage) return;
    this.activeStage = stage;
    this.clearMeshes();

    const stageSeed = stage === 1 ? 19.4 : stage === 2 ? 47.8 : 83.2;
    const baseScreenY = this.laneTop - 88;
    const hazeColor = new THREE.Color(0x132240);
    const white = new THREE.Color(0xffffff);
    const tmp = new THREE.Color();

    // 3 distinct depth layers spanning parallax X range (-2200 .. +4400)
    const minX = -2200;
    const maxX = 4400;
    const layers = [
      { z: -1200, segW: 90, rows: 7, depth: 340, screenMaxH: 420, seedOffset: 0.0, haze: 0.44 },
      { z: -820, segW: 75, rows: 7, depth: 260, screenMaxH: 355, seedOffset: 13.7, haze: 0.26 },
      { z: -500, segW: 65, rows: 6, depth: 190, screenMaxH: 290, seedOffset: 29.1, haze: 0.1 },
    ];

    for (const layer of layers) {
      const pScale = (this.camDist - layer.z) / this.camDist;
      const baseY3D = (this.viewH * 0.5 - baseScreenY) * pScale;
      const maxH3D = layer.screenMaxH * pScale;

      const cols = Math.ceil((maxX - minX) / layer.segW);
      const rows = layer.rows;
      const positions: number[] = [];
      const uvs: number[] = [];
      const alts: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];

      for (let r = 0; r <= rows; r++) {
        const rv = r / rows;
        const ridgeProfile = Math.sin(Math.min(1, rv * 1.15) * Math.PI * 0.85);
        for (let c = 0; c <= cols; c++) {
          const wx = minX + c * layer.segW;
          const wz = layer.z - rv * layer.depth;

          const n1 = ridgedNoise1D(wx + rv * 140, stageSeed + layer.seedOffset);
          const n2 = ridgedNoise1D(wx * 1.43 - rv * 110, stageSeed + layer.seedOffset + 5.7);
          const asym = Math.sin(wx * 0.0012 + stageSeed) * 0.24 + 0.76;
          const rawH = (n1 * 0.66 + n2 * 0.34) * asym * maxH3D * ridgeProfile;
          const wy = baseY3D + Math.max(0, rawH);

          positions.push(wx, wy, wz);
          uvs.push(wx / 1400, (wy - baseY3D) / 900 + rv * 0.3);
          alts.push(Math.max(0, Math.min(1, rawH / Math.max(1, maxH3D * 0.72))));

          tmp.copy(white).lerp(hazeColor, layer.haze);
          colors.push(tmp.r, tmp.g, tmp.b);
        }
      }

      const stride = cols + 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i0 = r * stride + c;
          const i1 = i0 + 1;
          const i2 = i0 + stride;
          const i3 = i2 + 1;
          indices.push(i0, i1, i2, i1, i3, i2);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('aAlt', new THREE.Float32BufferAttribute(alts, 1));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const snowTex = this.snowCapTex;
      const layerHaze = layer.haze;
      const mat = new THREE.MeshStandardMaterial({
        map: this.albedoTex,
        normalMap: this.normalTex,
        normalScale: new THREE.Vector2(1.4, 1.4),
        roughness: 0.95,
        metalness: 0.0,
        vertexColors: true,
      });
      if (snowTex) {
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uSnowCapTex = { value: snowTex };
          shader.uniforms.uLayerHaze = { value: layerHaze };
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
               attribute float aAlt;
               varying float vMtnAlt;
               varying float vMtnSlope;
               varying vec2 vSnowCapUv;`
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
               vMtnAlt = aAlt;
               vMtnSlope = normal.y;
               vSnowCapUv = uv * 6.0;`
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
               uniform sampler2D uSnowCapTex;
               uniform float uLayerHaze;
               varying float vMtnAlt;
               varying float vMtnSlope;
               varying vec2 vSnowCapUv;`
            )
            .replace(
              '#include <map_fragment>',
              `#include <map_fragment>
               vec4 snowCapSample = texture2D(uSnowCapTex, vSnowCapUv);
               float snowLine = smoothstep(0.42, 0.72, vMtnAlt * 0.82 + vMtnSlope * 0.34);
               vec3 moonSnow = snowCapSample.rgb * vec3(0.84, 0.91, 1.0) * (1.0 - uLayerHaze * 0.35);
               diffuseColor.rgb = mix(diffuseColor.rgb, moonSnow, snowLine * 0.88);`
            );
        };
      }
      mat.needsUpdate = true;

      const mesh = new THREE.Mesh(geo, mat);
      this.scene.add(mesh);
      this.mountainMeshes.push(mesh);
    }
  }

  public updateAndRender(cameraX: number, cameraY: number): void {
    if (this.disposed || !this.renderer) return;
    const parallaxX = cameraX * 0.18;
    const camCenterX = parallaxX + this.viewW * 0.5;
    this.camera.position.set(camCenterX, -cameraY * 0.18, this.camDist);
    this.camera.lookAt(camCenterX, -cameraY * 0.18, 0);
    this.renderer.render(this.scene, this.camera);
  }

  private clearMeshes(): void {
    for (const m of this.mountainMeshes) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.mountainMeshes = [];
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(this.viewW, this.viewH, false);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearMeshes();
    this.albedoTex?.dispose();
    this.normalTex?.dispose();
    this.snowCapTex?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
