import * as THREE from 'three';
import { getGraphicsSettings } from './graphicsSettings';
import { CHITWAN_WORLD_MAX } from './stage4Assets';

interface CloudCluster3D {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  z: number;
  speed: number;
  radius: number;
  phase: number;
}

/**
 * Smooth, low-frequency rounded dome noise for short Siwalik / Churia rolling hills (no sharp peaks).
 */
function siwalikRollingHeight(x: number, rv: number, seed: number): number {
  const m1 = Math.cos(x * 0.0022 + seed) * 0.5 + 0.5;
  const m2 = Math.sin(x * 0.0041 - seed * 1.4 + rv * 1.1) * 0.5 + 0.5;
  const m3 = Math.cos(x * 0.0073 + seed * 0.6) * 0.5 + 0.5;
  return m1 * 0.52 + m2 * 0.34 + m3 * 0.14;
}

/**
 * Lightweight Three.js WebGL 3D backdrop for Stage 4 (Final Stage: Chitwan):
 * - 3–4 overlapping short rolling Siwalik/Churia foothill layers (128x64 subdivided domes)
 * - Multi-layered 3D volumetric clouds drifting across the upper sky & occluding/revealing the Sun
 */
export class ChitwanWorld3D {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private dirLight: THREE.DirectionalLight;
  private ambLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private albedoTex: THREE.Texture | null = null;
  private bumpTex: THREE.Texture | null = null;
  private hillMeshes: THREE.Mesh[] = [];
  private clouds: CloudCluster3D[] = [];
  private viewW = 1280;
  private viewH = 720;
  private laneTop = 435;
  private camDist = 1175;
  private built = false;
  private disposed = false;
  private sunOcclusion = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.00014);
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 30, 5000);

    this.ambLight = new THREE.AmbientLight(0xfef3c7, 0.85);
    this.scene.add(this.ambLight);

    this.hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x365314, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff1c2, 2.1);
    this.dirLight.position.set(620, 520, 420);
    this.scene.add(this.dirLight);

    const loader = new THREE.TextureLoader();
    const setupTex = (url: string, isSRGB: boolean) => {
      const tex = loader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(4, 2);
      tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return tex;
    };
    this.albedoTex = setupTex('/textures/chitwan_hills_albedo.png', true);
    this.bumpTex = setupTex('/textures/chitwan_hills_bump.png', false);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(
        getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
      );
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
      this.renderer.setPixelRatio(
        getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
      );
      this.renderer.setSize(this.viewW, this.viewH, false);
    }
    if (!this.built || changed) {
      this.rebuild();
    }
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(
      getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
    this.renderer.setSize(this.viewW, this.viewH, false);
  }

  public getSunOcclusion(): number {
    return this.sunOcclusion;
  }

  private clearScene(): void {
    for (const m of this.hillMeshes) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.hillMeshes = [];
    for (const cl of this.clouds) {
      this.scene.remove(cl.group);
      cl.group.traverse((ch) => {
        if (ch instanceof THREE.Mesh) {
          ch.geometry.dispose();
          (ch.material as THREE.Material).dispose();
        }
      });
    }
    this.clouds = [];
  }

  private rebuild(): void {
    this.built = true;
    this.clearScene();

    // 1. 4 Overlapping Layers of Short Rolling Siwalik/Churia Hills (128x64 segments)
    const hillBaseScreenY = this.laneTop - 32;
    const minX = -1400;
    const maxX = Math.round(CHITWAN_WORLD_MAX * 0.25) + 2600;
    const hazeColor = new THREE.Color('#a7f3d0');
    const white = new THREE.Color('#ffffff');
    const tmp = new THREE.Color();

    const hillLayers = [
      { z: -1160, depth: 310, maxScreenH: 64, seed: 3.1, haze: 0.42 },
      { z: -920, depth: 250, maxScreenH: 54, seed: 11.4, haze: 0.28 },
      { z: -700, depth: 200, maxScreenH: 46, seed: 23.7, haze: 0.14 },
      { z: -500, depth: 160, maxScreenH: 38, seed: 37.9, haze: 0.04 },
    ];

    const segX = 128;
    const segZ = 64;

    for (const layer of hillLayers) {
      const pScale = (this.camDist - layer.z) / this.camDist;
      const baseY3D = (this.viewH * 0.5 - hillBaseScreenY) * pScale;
      const maxH3D = layer.maxScreenH * pScale;

      const positions: number[] = [];
      const uvs: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];

      for (let r = 0; r <= segZ; r++) {
        const rv = r / segZ;
        // Smooth bell profile front-to-back so hills are rounded domes
        const ridgeProfile = Math.sin(rv * Math.PI);
        for (let c = 0; c <= segX; c++) {
          const u = c / segX;
          const wx = minX + u * (maxX - minX);
          const wz = layer.z - rv * layer.depth;
          const hNorm = siwalikRollingHeight(wx, rv, layer.seed);
          const wy = baseY3D + hNorm * maxH3D * ridgeProfile - 4 * pScale;

          positions.push(wx, wy, wz);
          uvs.push(u * 4, rv * 2);

          tmp.copy(white).lerp(hazeColor, layer.haze);
          colors.push(tmp.r, tmp.g, tmp.b);
        }
      }

      const stride = segX + 1;
      for (let r = 0; r < segZ; r++) {
        for (let c = 0; c < segX; c++) {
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
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        map: this.albedoTex,
        bumpMap: this.bumpTex,
        bumpScale: 0.3,
        roughness: 0.92,
        metalness: 0.0,
        vertexColors: true,
      });

      const mesh = new THREE.Mesh(geo, mat);
      this.scene.add(mesh);
      this.hillMeshes.push(mesh);
    }

    // 2. Dynamic 3D Volumetric Clouds in Upper Sky Band (covering & revealing the Sun)
    const cloudMatTop = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff7ed,
      emissiveIntensity: 0.35,
      roughness: 0.9,
      transparent: true,
      opacity: 0.88,
    });
    const cloudMatUnder = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.95,
      transparent: true,
      opacity: 0.82,
    });

    const cloudZ = -560;
    const cScale = (this.camDist - cloudZ) / this.camDist;
    const sunScreenY = Math.max(46, this.laneTop * 0.24);
    const sunBandY3D = (this.viewH * 0.5 - sunScreenY) * cScale;

    for (let i = 0; i < 10; i++) {
      const grp = new THREE.Group();
      const puffs = 5 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const rad = (34 + ((i + p) % 3) * 14) * cScale;
        const geo = new THREE.IcosahedronGeometry(rad, 1);
        const puff = new THREE.Mesh(geo, p % 2 === 0 ? cloudMatTop : cloudMatUnder);
        const ox = (p - (puffs - 1) * 0.5) * 42 * cScale;
        const oy = (p % 2 === 0 ? 8 : -10) * cScale;
        const oz = ((p % 3) - 1) * 18 * cScale;
        puff.position.set(ox, oy, oz);
        puff.scale.set(1.45, 0.78, 0.9);
        grp.add(puff);
      }

      // Alternate clouds along the Sun's elevation band so they periodically occlude & reveal the Sun
      const inSunBand = i % 2 === 0;
      const baseY = inSunBand ? sunBandY3D + ((i % 4) - 1.5) * 12 * cScale : sunBandY3D + 52 * cScale;
      const baseX = -1000 + i * 740;
      grp.position.set(baseX, baseY, cloudZ - (i % 3) * 45);
      this.scene.add(grp);
      this.clouds.push({
        group: grp,
        baseX,
        baseY,
        z: cloudZ - (i % 3) * 45,
        speed: 36 + (i % 3) * 14,
        radius: 140 * cScale,
        phase: i * 0.9,
      });
    }
  }

  public updateAndRender(cameraX: number, cameraY: number, elapsed: number): void {
    if (this.disposed || !this.renderer) return;
    const gfx = getGraphicsSettings();
    const lowWeather = gfx.weatherAndShaders === 'LOW';
    const parallaxX = cameraX * 0.18;
    const camCenterX = parallaxX + this.viewW * 0.5;

    this.camera.position.set(camCenterX, -cameraY * 0.18, this.camDist);
    this.camera.lookAt(camCenterX, -cameraY * 0.18, 0);

    // Compute Sun's 3D world position at cloud depth so clouds occlude it naturally
    const sunScreenX = this.viewW * 0.78 - cameraX * 0.04;
    const sunScreenY = Math.max(46, this.laneTop * 0.24 - cameraY * 0.08);
    const sunZ = -560;
    const sScale = (this.camDist - sunZ) / this.camDist;
    const sunWorldX = camCenterX + (sunScreenX - this.viewW * 0.5) * sScale;
    const sunWorldY = -cameraY * 0.18 + (this.viewH * 0.5 - sunScreenY) * sScale;

    let maxOcc = 0;
    const spanW = 7400;
    for (let i = 0; i < this.clouds.length; i++) {
      const cl = this.clouds[i];
      if (lowWeather && i % 2 === 1) {
        cl.group.visible = false;
        continue;
      }
      cl.group.visible = true;
      const wrapOffset = ((cl.baseX + elapsed * cl.speed - (camCenterX - spanW * 0.45)) % spanW + spanW) % spanW;
      const cx = camCenterX - spanW * 0.45 + wrapOffset;
      const cy = cl.baseY + Math.sin(elapsed * 0.55 + cl.phase) * 5;
      cl.group.position.set(cx, cy, cl.z);

      const dx = Math.abs(cx - sunWorldX);
      const dy = Math.abs(cy - sunWorldY);
      if (dx < cl.radius * 1.35 && dy < cl.radius * 0.72) {
        const occ = (1 - dx / (cl.radius * 1.35)) * (1 - dy / (cl.radius * 0.72));
        if (occ > maxOcc) maxOcc = occ;
      }
    }

    // Smoothly modulate directional sunlight & hills lighting as clouds pass over the Sun
    this.sunOcclusion += (Math.min(1, maxOcc * 1.25) - this.sunOcclusion) * 0.08;
    const lightDrop = gfx.bloomAndLighting && !lowWeather ? this.sunOcclusion : this.sunOcclusion * 0.4;
    this.dirLight.intensity = 2.15 - lightDrop * 0.95;
    this.ambLight.intensity = 0.88 - lightDrop * 0.2;

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearScene();
    this.albedoTex?.dispose();
    this.bumpTex?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
