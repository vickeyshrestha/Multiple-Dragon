import * as THREE from 'three';
import { getGraphicsSettings, webglPixelRatio, isAppleMobile } from './graphicsSettings';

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
 * Rounded circular-edge massif noise for Stage 1 Annapurna/Machhapuchhre silhouettes.
 */
function dawnMassifHeight(x: number, rv: number, seed: number): number {
  const dome = Math.pow(Math.max(0, Math.sin(x * 0.0018 + seed) * 0.5 + 0.5), 0.72);
  const ridge = ridgedNoise1D(x + rv * 120, seed + 4.1);
  const bowl = Math.sin(x * 0.0044 - rv * 2.1 + seed * 0.7) * 0.14;
  return Math.max(0, dome * 0.52 + ridge * 0.48 + bowl);
}

/**
 * Stage 2: Broad, sweeping multi-tiered Himalayan ridges, wide rounded alpine shoulders & terraced foothills.
 */
function stage2RidgeHeight(x: number, rv: number, seed: number): number {
  const sweep = Math.pow(Math.max(0, Math.sin(x * 0.0014 + seed) * 0.5 + 0.5), 0.65);
  const terrace = Math.sin(rv * Math.PI * 2.2 + x * 0.0021) * 0.12;
  const ridge = ridgedNoise1D(x + rv * 130, seed + 2.7);
  return Math.max(0, sweep * 0.56 + ridge * 0.36 + terrace);
}

/**
 * Stage 3: Towering high-altitude alpine massifs, deep saddle passes & steep craggy glacial faces.
 */
function stage3AlpineHeight(x: number, rv: number, seed: number): number {
  const saddle = Math.pow(Math.abs(Math.sin(x * 0.0022 + seed)), 1.25);
  const crag = ridgedNoise1D(x * 1.25 - rv * 100, seed + 6.9);
  const steep = Math.pow(Math.max(0, crag), 1.15);
  return Math.max(0, saddle * 0.42 + steep * 0.58);
}

interface DawnCloudSprite {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  speed: number;
  phase: number;
}

/**
 * Lightweight Three.js WebGL 3D mountain backdrop for Stages 1, 2, and 3.
 * Stage 1: Golden Dawn Himalayas with partly hidden sun, drifting valley clouds, and conditional volumetric god rays.
 * Stages 2 & 3: Distant moonlit Himalayan peaks onto a transparent canvas.
 */
export class Stage123Mountains3D {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  /** True when the GPU dropped this renderer's WebGL context (it never draws again until rebuilt). */
  public isContextLost(): boolean {
    return !!this.renderer?.getContext().isContextLost();
  }
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private ambLight: THREE.AmbientLight;
  private dirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private albedoTex: THREE.Texture | null = null;
  private goldenAlbedoTex: THREE.Texture | null = null;
  private nightBlueAlbedoTex: THREE.Texture | null = null;
  private nightBlueBumpTex: THREE.Texture | null = null;
  private normalTex: THREE.Texture | null = null;
  private snowCapTex: THREE.Texture | null = null;
  private cloudTex: THREE.CanvasTexture | null = null;
  private sunTex: THREE.CanvasTexture | null = null;
  private moonTex: THREE.CanvasTexture | null = null;
  private rayTex: THREE.CanvasTexture | null = null;
  private mountainMeshes: THREE.Mesh[] = [];
  private stage1Extras: THREE.Object3D[] = [];
  private dawnClouds: DawnCloudSprite[] = [];
  private starPoints: THREE.Points | null = null;
  private starMat: THREE.PointsMaterial | null = null;
  private sunGlowSprite: THREE.Sprite | null = null;
  private godRayGroup: THREE.Group | null = null;
  private godRayMats: THREE.MeshBasicMaterial[] = [];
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

    // Deep midnight-blue ambient + cool silver-blue moonlight directional light (default for Stages 2 & 3)
    this.ambLight = new THREE.AmbientLight(0x142038, 1.35);
    this.scene.add(this.ambLight);

    this.hemiLight = new THREE.HemisphereLight(0xffd2a1, 0x231b42, 0);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0x9ec5ff, 1.85);
    this.dirLight.position.set(420, 680, 540);
    this.scene.add(this.dirLight);

    const loader = new THREE.TextureLoader();
    const setupTex = (url: string, isSRGB: boolean, rx = 4, ry = 4) => {
      const tex = loader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return tex;
    };
    this.albedoTex = setupTex('/textures/himalayan_mountain_night_albedo.png', true);
    this.goldenAlbedoTex = setupTex('/textures/golden_himalayan_mountain_albedo.png', true);
    this.nightBlueAlbedoTex = setupTex('/textures/night_blue_mountain_albedo.png', true, 5, 5);
    this.nightBlueBumpTex = setupTex('/textures/night_blue_mountain_bump.png', false, 5, 5);
    this.normalTex = setupTex('/textures/himalayan_mountain_night_normal.png', false);
    this.snowCapTex = setupTex('/textures/himalayan_snowcap_albedo.png', true);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: !isAppleMobile(), // iPhone / iPad: no MSAA (GPU memory, see isAppleMobile)
        powerPreference: 'high-performance',
      });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(webglPixelRatio());
    } catch {
      this.renderer = null;
    }
  }

  private ensureDawnTextures(): void {
    if (!this.cloudTex) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      const puffs = [
        { x: 74, y: 74, r: 46, a: 0.45 },
        { x: 128, y: 60, r: 58, a: 0.56 },
        { x: 182, y: 76, r: 44, a: 0.44 },
        { x: 102, y: 52, r: 40, a: 0.4 },
        { x: 156, y: 54, r: 42, a: 0.42 },
      ];
      for (const p of puffs) {
        const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
        g.addColorStop(0, `rgba(255, 244, 232, ${p.a})`);
        g.addColorStop(0.55, `rgba(255, 210, 161, ${(p.a * 0.5).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255, 210, 161, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      this.cloudTex = new THREE.CanvasTexture(c);
      this.cloudTex.colorSpace = THREE.SRGBColorSpace;
    }

    if (!this.sunTex) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
      g.addColorStop(0, 'rgba(255, 252, 235, 1.0)');
      g.addColorStop(0.22, 'rgba(255, 224, 160, 0.92)');
      g.addColorStop(0.5, 'rgba(255, 168, 92, 0.35)');
      g.addColorStop(1, 'rgba(255, 140, 66, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      this.sunTex = new THREE.CanvasTexture(c);
      this.sunTex.colorSpace = THREE.SRGBColorSpace;
    }

    if (!this.rayTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, 'rgba(255, 228, 180, 0.72)');
      g.addColorStop(0.45, 'rgba(255, 198, 128, 0.28)');
      g.addColorStop(1, 'rgba(255, 175, 100, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 256);
      // Soft horizontal fade so beam edges never look hard
      ctx.globalCompositeOperation = 'destination-in';
      const hg = ctx.createLinearGradient(0, 0, 128, 0);
      hg.addColorStop(0, 'rgba(255,255,255,0)');
      hg.addColorStop(0.5, 'rgba(255,255,255,1)');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, 128, 256);
      this.rayTex = new THREE.CanvasTexture(c);
      this.rayTex.colorSpace = THREE.SRGBColorSpace;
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
      this.renderer.setPixelRatio(webglPixelRatio());
      this.renderer.setSize(this.viewW, this.viewH, false);
      this.shownAt = null;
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
    this.shownAt = null;
    this.clearMeshes();

    if (stage === 1) {
      this.configureStage1GoldenDawn();
      return;
    }

    this.configureStage23Night(stage);
  }

  private ensureNightMoonTexture(): void {
    if (this.moonTex) return;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const cx = 128;
    const cy = 128;
    const r = 74;
    const moonGrad = ctx.createRadialGradient(cx - 18, cy - 18, 10, cx, cy, r);
    moonGrad.addColorStop(0, '#f8fbff');
    moonGrad.addColorStop(0.65, '#dceaff');
    moonGrad.addColorStop(1, '#9fc2f5');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle lunar maria / craters
    ctx.fillStyle = 'rgba(110, 145, 195, 0.24)';
    const maria = [
      { x: cx - 22, y: cy - 16, rx: 18, ry: 13 },
      { x: cx + 18, y: cy - 8, rx: 15, ry: 18 },
      { x: cx - 8, y: cy + 22, rx: 20, ry: 11 },
      { x: cx + 26, y: cy + 24, rx: 10, ry: 9 },
    ];
    for (const m of maria) {
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, m.rx, m.ry, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    this.moonTex = new THREE.CanvasTexture(c);
    this.moonTex.colorSpace = THREE.SRGBColorSpace;
  }

  private configureStage23Night(stage: 2 | 3): void {
    this.ensureDawnTextures();
    this.ensureNightMoonTexture();

    this.scene.fog = new THREE.FogExp2('#071124', 0.00022);
    this.ambLight.color.set('#0B1730');
    this.ambLight.intensity = 1.35;
    this.hemiLight.color.set('#4c76b8');
    this.hemiLight.groundColor.set('#050b1a');
    this.hemiLight.intensity = 0.72;
    this.dirLight.color.set('#7AB5FF');
    this.dirLight.intensity = 1.95;
    this.dirLight.position.set(420, 680, 540);

    const stageSeed = stage === 2 ? 47.8 : 83.2;
    const baseScreenY = this.laneTop - 88;
    const hazeColor = new THREE.Color('#0b1833');
    const silverTint = new THREE.Color('#dbeafe');
    const tmp = new THREE.Color();

    const minX = -2200;
    const maxX = 4400;
    const layers =
      stage === 2
        ? [
            { z: -1220, segW: 64, rows: 10, depth: 360, screenMaxH: 410, seedOffset: 0.0, haze: 0.44 },
            { z: -840, segW: 56, rows: 10, depth: 270, screenMaxH: 345, seedOffset: 13.7, haze: 0.25 },
            { z: -510, segW: 50, rows: 9, depth: 200, screenMaxH: 280, seedOffset: 29.1, haze: 0.09 },
          ]
        : [
            { z: -1240, segW: 58, rows: 12, depth: 380, screenMaxH: 470, seedOffset: 0.0, haze: 0.42 },
            { z: -850, segW: 52, rows: 11, depth: 290, screenMaxH: 395, seedOffset: 17.3, haze: 0.23 },
            { z: -515, segW: 46, rows: 10, depth: 215, screenMaxH: 325, seedOffset: 33.9, haze: 0.08 },
          ];

    for (const layer of layers) {
      const pScale = (this.camDist - layer.z) / this.camDist;
      const baseY3D = (this.viewH * 0.5 - baseScreenY) * pScale;
      const maxH3D = layer.screenMaxH * pScale;

      const cols = Math.ceil((maxX - minX) / layer.segW);
      const rows = layer.rows;
      const positions: number[] = [];
      const uvs: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];

      for (let r = 0; r <= rows; r++) {
        const rv = r / rows;
        const ridgeProfile = Math.sin(Math.min(1, rv * 1.12) * Math.PI * 0.88);
        for (let c = 0; c <= cols; c++) {
          const wx = minX + c * layer.segW;
          const wz = layer.z - rv * layer.depth;

          const hSample =
            stage === 2
              ? stage2RidgeHeight(wx, rv, stageSeed + layer.seedOffset)
              : stage3AlpineHeight(wx, rv, stageSeed + layer.seedOffset);
          const asym = Math.sin(wx * 0.0012 + stageSeed) * 0.2 + 0.8;
          const rawH = hSample * asym * maxH3D * ridgeProfile;
          const wy = baseY3D + Math.max(0, rawH);

          positions.push(wx, wy, wz);
          uvs.push(wx / 1100, (wy - baseY3D) / 760 + rv * 0.3);

          tmp.copy(silverTint).lerp(hazeColor, layer.haze);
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
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        map: this.nightBlueAlbedoTex,
        bumpMap: this.nightBlueBumpTex,
        bumpScale: 0.45,
        roughness: 0.88,
        metalness: 0.05,
        vertexColors: true,
      });

      const mesh = new THREE.Mesh(geo, mat);
      this.scene.add(mesh);
      this.mountainMeshes.push(mesh);
    }

    // Starfield across upper night sky (extended vertically for Stage 3 elevator climb)
    const starCount = 175;
    const starPos = new Float32Array(starCount * 3);
    const starYSpan = stage === 3 ? 2100 : 750;
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = -1800 + ((i * 397) % 5800);
      starPos[i * 3 + 1] = 120 + ((i * 211) % starYSpan);
      starPos[i * 3 + 2] = -1380 - (i % 5) * 40;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe2eeff,
      size: 6.5,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.starPoints);
    this.stage1Extras.push(this.starPoints);

    // Full Moon in upper sky behind distant peaks
    const moonZ = -1080;
    const moonScale = (this.camDist - moonZ) / this.camDist;
    const moonX = stage === 2 ? 980 : 1120;
    const moonScreenY = stage === 3 ? -320 : this.laneTop - 275;
    const moonY = (this.viewH * 0.5 - moonScreenY) * moonScale;
    this.dirLight.position.set(moonX, moonY + 120, 420);

    if (this.moonTex) {
      const moonSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.moonTex,
          color: 0xffffff,
          transparent: true,
          depthWrite: false,
        })
      );
      moonSprite.position.set(moonX, moonY, moonZ);
      moonSprite.scale.set(220 * moonScale, 220 * moonScale, 1);
      this.scene.add(moonSprite);
      this.stage1Extras.push(moonSprite);
    }

    if (this.sunTex) {
      this.sunGlowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.sunTex,
          color: 0x7ab5ff,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.sunGlowSprite.position.set(moonX, moonY, moonZ + 16);
      this.sunGlowSprite.scale.set(480 * moonScale, 480 * moonScale, 1);
      this.scene.add(this.sunGlowSprite);
      this.stage1Extras.push(this.sunGlowSprite);
    }

    // Sparse slow-drifting cool slate-blue night mist/clouds in valleys
    if (this.cloudTex) {
      for (let i = 0; i < 12; i++) {
        const z = i % 2 === 0 ? -640 : -960;
        const pScale = (this.camDist - z) / this.camDist;
        const cx = -1100 + i * 420;
        const cy = (this.viewH * 0.5 - (this.laneTop - (85 + (i % 4) * 38))) * pScale;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.cloudTex,
            color: 0x1a2e52,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
          })
        );
        sp.position.set(cx, cy, z);
        sp.scale.set((340 + (i % 3) * 95) * pScale, (110 + (i % 2) * 35) * pScale, 1);
        this.scene.add(sp);
        this.stage1Extras.push(sp);
        this.dawnClouds.push({
          sprite: sp,
          baseX: cx,
          baseY: cy,
          speed: 5 + (i % 3) * 2.5,
          phase: i * 1.3,
        });
      }
    }

    // Subtle volumetric moonlight rays (toggled by graphicsSettings.bloomAndLighting)
    if (this.rayTex) {
      this.godRayGroup = new THREE.Group();
      this.godRayGroup.position.set(moonX, moonY, moonZ + 45);
      this.godRayMats = [];
      const rayAngles = [-0.52, -0.28, -0.05, 0.2, 0.46];
      for (let i = 0; i < rayAngles.length; i++) {
        const rayLen = (640 + (i % 2) * 120) * moonScale;
        const rayW = (115 + (i % 2) * 30) * moonScale;
        const geo = new THREE.PlaneGeometry(rayW, rayLen);
        geo.translate(0, -rayLen * 0.5, 0);
        const mat = new THREE.MeshBasicMaterial({
          map: this.rayTex,
          color: 0x9ec5ff,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          forceSinglePass: true, // flat additive plane: one pass looks identical and skips three's per-draw program re-check
        });
        const ray = new THREE.Mesh(geo, mat);
        ray.rotation.z = rayAngles[i];
        this.godRayGroup.add(ray);
        this.godRayMats.push(mat);
      }
      this.scene.add(this.godRayGroup);
      this.stage1Extras.push(this.godRayGroup);
    }

    this.applyBloomVisibility();
  }

  private configureStage1GoldenDawn(): void {
    this.ensureDawnTextures();
    this.scene.fog = new THREE.FogExp2('#2c1d3d', 0.00021);
    this.ambLight.color.set('#34254f');
    this.ambLight.intensity = 1.2;
    this.hemiLight.color.set('#ffd2a1');
    this.hemiLight.groundColor.set('#231b42');
    this.hemiLight.intensity = 1.05;
    this.dirLight.color.set('#ffba7a');
    this.dirLight.intensity = 2.3;
    this.dirLight.position.set(560, 440, 340);

    const stageSeed = 19.4;
    const baseScreenY = this.laneTop - 88;
    const hazeColor = new THREE.Color('#3b2854');
    const warmTint = new THREE.Color('#fff2e6');
    const tmp = new THREE.Color();

    const minX = -2200;
    const maxX = 4400;
    const layers = [
      { z: -1220, segW: 60, rows: 11, depth: 360, screenMaxH: 430, seedOffset: 0.0, haze: 0.42 },
      { z: -840, segW: 52, rows: 10, depth: 280, screenMaxH: 360, seedOffset: 13.7, haze: 0.24 },
      { z: -510, segW: 46, rows: 9, depth: 210, screenMaxH: 295, seedOffset: 29.1, haze: 0.08 },
    ];

    for (const layer of layers) {
      const pScale = (this.camDist - layer.z) / this.camDist;
      const baseY3D = (this.viewH * 0.5 - baseScreenY) * pScale;
      const maxH3D = layer.screenMaxH * pScale;

      const cols = Math.ceil((maxX - minX) / layer.segW);
      const rows = layer.rows;
      const positions: number[] = [];
      const uvs: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];

      for (let r = 0; r <= rows; r++) {
        const rv = r / rows;
        const ridgeProfile = Math.sin(Math.min(1, rv * 1.12) * Math.PI * 0.88);
        for (let c = 0; c <= cols; c++) {
          const wx = minX + c * layer.segW;
          const wz = layer.z - rv * layer.depth;

          const m1 = dawnMassifHeight(wx, rv, stageSeed + layer.seedOffset);
          const m2 = dawnMassifHeight(wx * 1.38 + 220, rv * 0.8, stageSeed + layer.seedOffset + 8.3);
          const asym = Math.sin(wx * 0.0011 + stageSeed) * 0.22 + 0.78;
          const rawH = (m1 * 0.65 + m2 * 0.35) * asym * maxH3D * ridgeProfile;
          const wy = baseY3D + Math.max(0, rawH);

          positions.push(wx, wy, wz);
          uvs.push(wx / 1200, (wy - baseY3D) / 800 + rv * 0.35);

          tmp.copy(warmTint).lerp(hazeColor, layer.haze);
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
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        map: this.goldenAlbedoTex,
        normalMap: this.normalTex,
        normalScale: new THREE.Vector2(1.85, 1.85),
        bumpMap: this.goldenAlbedoTex,
        bumpScale: 3.2,
        roughness: 0.95,
        metalness: 0.0,
        vertexColors: true,
      });

      const mesh = new THREE.Mesh(geo, mat);
      this.scene.add(mesh);
      this.mountainMeshes.push(mesh);
    }

    // Partially Hidden Early Dawn Sun behind the midground peaks
    const sunZ = -680;
    const sunScale = (this.camDist - sunZ) / this.camDist;
    const sunX = 1120;
    const sunY = (this.viewH * 0.5 - (this.laneTop - 210)) * sunScale;

    if (this.sunTex) {
      const sunCore = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.sunTex,
          color: 0xfff5d6,
          transparent: true,
          depthWrite: false,
        })
      );
      sunCore.position.set(sunX, sunY, sunZ);
      sunCore.scale.set(290 * sunScale, 290 * sunScale, 1);
      this.scene.add(sunCore);
      this.stage1Extras.push(sunCore);

      this.sunGlowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.sunTex,
          color: 0xffb86c,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.sunGlowSprite.position.set(sunX, sunY, sunZ + 12);
      this.sunGlowSprite.scale.set(620 * sunScale, 620 * sunScale, 1);
      this.scene.add(this.sunGlowSprite);
      this.stage1Extras.push(this.sunGlowSprite);
    }

    // Subtle Drifting Dawn Cloud Banks wrapped among peaks and valleys
    if (this.cloudTex) {
      for (let i = 0; i < 16; i++) {
        const z = i % 2 === 0 ? -620 : -940;
        const pScale = (this.camDist - z) / this.camDist;
        const cx = -1200 + i * 330;
        const cy = (this.viewH * 0.5 - (this.laneTop - (95 + (i % 4) * 42))) * pScale;
        const nearSun = Math.abs(cx - sunX) < 950;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.cloudTex,
            color: nearSun ? 0xffd2a1 : 0xdcc3e8,
            transparent: true,
            opacity: nearSun ? 0.58 : 0.42,
            depthWrite: false,
          })
        );
        sp.position.set(cx, cy, z);
        const w = (360 + (i % 3) * 110) * pScale;
        const h = (125 + (i % 2) * 40) * pScale;
        sp.scale.set(w, h, 1);
        this.scene.add(sp);
        this.stage1Extras.push(sp);
        this.dawnClouds.push({
          sprite: sp,
          baseX: cx,
          baseY: cy,
          speed: 7 + (i % 4) * 3,
          phase: i * 1.1,
        });
      }
    }

    // Volumetric Light Rays / Crepuscular God Rays originating from the partly visible Sun
    if (this.rayTex) {
      this.godRayGroup = new THREE.Group();
      this.godRayGroup.position.set(sunX, sunY, sunZ + 45);
      this.godRayMats = [];
      const rayAngles = [-0.62, -0.4, -0.2, 0.0, 0.22, 0.44, 0.66];
      for (let i = 0; i < rayAngles.length; i++) {
        const ang = rayAngles[i];
        const rayLen = (680 + (i % 2) * 140) * sunScale;
        const rayW = (130 + (i % 3) * 35) * sunScale;
        const geo = new THREE.PlaneGeometry(rayW, rayLen);
        geo.translate(0, -rayLen * 0.5, 0);
        const mat = new THREE.MeshBasicMaterial({
          map: this.rayTex,
          color: 0xffd2a1,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          forceSinglePass: true, // flat additive plane: one pass looks identical and skips three's per-draw program re-check
        });
        const ray = new THREE.Mesh(geo, mat);
        ray.rotation.z = ang;
        this.godRayGroup.add(ray);
        this.godRayMats.push(mat);
      }
      this.scene.add(this.godRayGroup);
      this.stage1Extras.push(this.godRayGroup);
    }

    this.applyBloomVisibility();
  }

  private applyBloomVisibility(): void {
    const bloomOn = getGraphicsSettings().bloomAndLighting;
    if (this.sunGlowSprite) this.sunGlowSprite.visible = bloomOn;
    if (this.godRayGroup) this.godRayGroup.visible = bloomOn;
  }

  /** where the shown picture was taken from; null = it has to be drawn again */
  private shownAt: { x: number; y: number } | null = null;

  public updateAndRender(cameraX: number, cameraY: number, elapsed = 0, lightningIntensity = 0): void {
    if (this.disposed || !this.renderer) return;
    // so far away that a picture lasts two frames: they move by less than a pixel meanwhile (not for lightning or jumps)
    const last = this.shownAt;
    if (last && lightningIntensity <= 0 && Math.abs(cameraX - last.x) < 12 && Math.abs(cameraY - last.y) < 12) {
      this.shownAt = null;
      return;
    }
    this.shownAt = { x: cameraX, y: cameraY };
    const gfx = getGraphicsSettings();
    const bloomOn = gfx.bloomAndLighting;
    const highWeather = gfx.weatherAndShaders === 'HIGH';

    if (this.activeStage === 1) {
      this.applyBloomVisibility();
      for (const cl of this.dawnClouds) {
        cl.sprite.position.x = cl.baseX + Math.sin(elapsed * 0.08 + cl.phase) * 120 + (elapsed * cl.speed) % 500;
        cl.sprite.position.y = cl.baseY + Math.cos(elapsed * 0.35 + cl.phase) * 6;
      }
      if (this.godRayGroup && this.godRayGroup.visible) {
        for (let i = 0; i < this.godRayMats.length; i++) {
          this.godRayMats[i].opacity = 0.20 + Math.sin(elapsed * 1.1 + i * 0.9) * 0.07;
        }
      }
    } else if (this.activeStage === 2 || this.activeStage === 3) {
      this.applyBloomVisibility();
      if (this.starMat) {
        this.starMat.opacity = 0.72 + Math.sin(elapsed * 2.1) * 0.16;
      }
      const strikePulse = bloomOn && highWeather ? Math.min(1, Math.max(0, lightningIntensity)) : 0;
      if (strikePulse > 0.02) {
        this.dirLight.color.set('#B8D4FF');
        this.dirLight.intensity = 1.95 + strikePulse * 1.35;
      } else {
        this.dirLight.color.set('#7AB5FF');
        this.dirLight.intensity = 1.95;
      }
      for (const cl of this.dawnClouds) {
        cl.sprite.position.x = cl.baseX + Math.sin(elapsed * 0.06 + cl.phase) * 90 + (elapsed * cl.speed) % 450;
        cl.sprite.position.y = cl.baseY + Math.cos(elapsed * 0.3 + cl.phase) * 5;
        (cl.sprite.material as THREE.SpriteMaterial).color.setHex(strikePulse > 0.05 ? 0x4c6b9e : 0x1a2e52);
      }
      if (this.godRayGroup && this.godRayGroup.visible) {
        for (let i = 0; i < this.godRayMats.length; i++) {
          this.godRayMats[i].opacity = 0.13 + Math.sin(elapsed * 0.9 + i * 1.1) * 0.04 + strikePulse * 0.08;
        }
      }
    }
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
    for (const obj of this.stage1Extras) {
      this.scene.remove(obj);
      if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      } else if (obj instanceof THREE.Group) {
        obj.traverse((ch) => {
          if (ch instanceof THREE.Mesh) {
            ch.geometry.dispose();
            (ch.material as THREE.Material).dispose();
          }
        });
      }
    }
    this.stage1Extras = [];
    this.dawnClouds = [];
    this.starPoints = null;
    this.starMat = null;
    this.sunGlowSprite = null;
    this.godRayGroup = null;
    this.godRayMats = [];
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(webglPixelRatio());
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.shownAt = null;
    this.applyBloomVisibility();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearMeshes();
    this.albedoTex?.dispose();
    this.goldenAlbedoTex?.dispose();
    this.nightBlueAlbedoTex?.dispose();
    this.nightBlueBumpTex?.dispose();
    this.normalTex?.dispose();
    this.snowCapTex?.dispose();
    this.cloudTex?.dispose();
    this.sunTex?.dispose();
    this.moonTex?.dispose();
    this.rayTex?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
