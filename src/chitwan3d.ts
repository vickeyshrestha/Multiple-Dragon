import * as THREE from 'three';
import { getGraphicsSettings, isMaxFeatureOn, webglPixelRatio, isAppleMobile } from './graphicsSettings';
import { CHITWAN_SLOPE_END, CHITWAN_SLOPE_START, CHITWAN_WORLD_MAX, getChitwanWalkableBounds } from './stage4Assets';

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
  /** True when the GPU dropped this renderer's WebGL context (it never draws again until rebuilt). */
  public isContextLost(): boolean {
    return !!this.renderer?.getContext().isContextLost();
  }
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private dirLight: THREE.DirectionalLight;
  private ambLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private albedoTex: THREE.Texture | null = null;
  private bumpTex: THREE.Texture | null = null;
  private cloudTexs: THREE.Texture[] = [];
  private roadAlbedoTexs: THREE.Texture[] = [];
  private roadBumpTexs: THREE.Texture[] = [];
  private puddleMaskTexs: THREE.CanvasTexture[] = [];
  private staticReflectionTex: THREE.CanvasTexture | null = null;
  private puddleShaderUniforms: { uTime: { value: number } } = { uTime: { value: 0 } };
  private roadScene: THREE.Scene;
  private roadCamera: THREE.PerspectiveCamera;
  private roadDirLight: THREE.DirectionalLight;
  private roadAmbLight: THREE.AmbientLight;
  private roadMeshes: THREE.Mesh[] = [];
  private hillMeshes: THREE.Mesh[] = [];
  private clouds: CloudCluster3D[] = [];
  private viewW = 1280;
  private viewH = 720;
  private laneTop = 435;
  private laneBottom = 670;
  private camDist = 1175;
  private built = false;
  private disposed = false;
  private sunOcclusion = 0;
  /** MAXIMUM tier: 256x96 tessellated + displaced hills, stronger sky/ground GI bounce */
  private tessMode = isMaxFeatureOn('tessellation');
  private giMode = isMaxFeatureOn('globalIllumination');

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

    // Varied 2x2 cloud textures
    for (let i = 1; i <= 4; i++) {
      const ctex = loader.load(`/textures/chitwan_cloud_0${i}.png`);
      ctex.colorSpace = THREE.SRGBColorSpace;
      ctex.minFilter = THREE.LinearMipmapLinearFilter;
      ctex.magFilter = THREE.LinearFilter;
      this.cloudTexs.push(ctex);
    }

    // Road albedo, bump, puddle mask, and single lightweight static reflection texture
    this.roadScene = new THREE.Scene();
    this.roadCamera = new THREE.PerspectiveCamera(34, 16 / 9, 30, 5000);
    this.roadAmbLight = new THREE.AmbientLight(0xfef3c7, 0.95);
    this.roadScene.add(this.roadAmbLight);
    this.roadDirLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
    this.roadDirLight.position.set(500, 620, 480);
    this.roadScene.add(this.roadDirLight);

    const setupRoadTex = (url: string, isSRGB: boolean, onLoadImg?: (img: HTMLImageElement) => void) => {
      const tex = loader.load(url, (loaded) => {
        if (onLoadImg && loaded.image) onLoadImg(loaded.image as HTMLImageElement);
      });
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.rotation = 0;
      tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return tex;
    };
    const roadNames = [
      ['chitwan_road_albedo.png', 'chitwan_road_bump.png'],
      ['chitwan_road_albedo_2.png', 'chitwan_road_bump_2.png'],
      ['chitwan_road_albedo_3.png', 'chitwan_road_bump_3.png'],
      ['chitwan_road_albedo_4.png', 'chitwan_road_bump_4.png'],
    ];
    roadNames.forEach(([alb, bmp], idx) => {
      const maskTex = this.createEmptyMaskTexture();
      this.puddleMaskTexs.push(maskTex);
      this.roadAlbedoTexs.push(
        setupRoadTex(`/textures/${alb}`, true, (img) => {
          this.generatePuddleMaskFromAlbedo(img, idx);
        })
      );
      this.roadBumpTexs.push(setupRoadTex(`/textures/${bmp}`, false));
    });
    this.staticReflectionTex = this.buildStaticReflectionTexture();

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: !isAppleMobile(), // iPhone / iPad: no MSAA (GPU memory, see isAppleMobile)
        powerPreference: 'high-performance',
      });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(
        webglPixelRatio()
      );
    } catch {
      this.renderer = null;
    }
  }

  private createEmptyMaskTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    const mctx = c.getContext('2d')!;
    mctx.fillStyle = '#000000';
    mctx.fillRect(0, 0, 4, 4);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  /**
   * Auto-generates a 1:1 alpha puddle mask from each road albedo at stage load
   * by detecting smooth sky-tinted puddle pixels (B >= R - 10 & low local RGB contrast).
   */
  private generatePuddleMaskFromAlbedo(img: HTMLImageElement, variantIdx: number): void {
    const targetTex = this.puddleMaskTexs[variantIdx];
    if (!targetTex || this.disposed) return;
    const mw = 512;
    const mh = Math.max(128, Math.round((img.height / Math.max(1, img.width)) * mw));
    const c = document.createElement('canvas');
    c.width = mw;
    c.height = mh;
    const mctx = c.getContext('2d');
    if (!mctx) return;
    mctx.drawImage(img, 0, 0, mw, mh);
    const id = mctx.getImageData(0, 0, mw, mh);
    const d = id.data;
    const raw = new Uint8Array(mw * mh);

    for (let y = 1; y < mh - 1; y++) {
      for (let x = 1; x < mw - 1; x++) {
        const i = (y * mw + x) * 4;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        // Local RGB contrast against immediate 4-neighbors
        const iL = i - 4;
        const iR = i + 4;
        const iU = i - mw * 4;
        const iD = i + mw * 4;
        const contrast =
          (Math.abs(r - d[iL]) +
            Math.abs(r - d[iR]) +
            Math.abs(r - d[iU]) +
            Math.abs(r - d[iD]) +
            Math.abs(g - d[iL + 1]) +
            Math.abs(g - d[iR + 1]) +
            Math.abs(b - d[iL + 2]) +
            Math.abs(b - d[iR + 2])) *
          0.125;

        // Smooth sky-tinted puddle water (avoiding dark mud or bright dry gravel)
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        if (b >= r - 10 && contrast < 6.5 && lum > 105 && lum < 235) {
          raw[y * mw + x] = 255;
        }
      }
    }

    // 1-pass box blur to smooth puddle mask edges
    const out = new Uint8ClampedArray(d.length);
    for (let y = 1; y < mh - 1; y++) {
      for (let x = 1; x < mw - 1; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += raw[(y + dy) * mw + (x + dx)];
          }
        }
        const v = Math.min(255, Math.round(sum / 9));
        const i = (y * mw + x) * 4;
        out[i] = v;
        out[i + 1] = v;
        out[i + 2] = v;
        out[i + 3] = 255;
      }
    }
    mctx.putImageData(new ImageData(out, mw, mh), 0, 0);
    targetTex.image = c;
    targetTex.wrapS = THREE.ClampToEdgeWrapping;
    targetTex.wrapT = THREE.ClampToEdgeWrapping;
    targetTex.needsUpdate = true;
  }

  private buildStaticReflectionTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const rctx = c.getContext('2d')!;
    const drawBase = () => {
      // Bright blue sky gradient (#3B9EFF -> #87CEFA)
      const grad = rctx.createLinearGradient(0, c.height, 0, 0);
      grad.addColorStop(0, '#3B9EFF');
      grad.addColorStop(0.65, '#87CEFA');
      grad.addColorStop(1, '#bae6fd');
      rctx.fillStyle = grad;
      rctx.fillRect(0, 0, c.width, c.height);

      // Soft golden sun glint
      const sunG = rctx.createRadialGradient(380, 175, 6, 380, 175, 86);
      sunG.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      sunG.addColorStop(0.35, 'rgba(254, 240, 138, 0.65)');
      sunG.addColorStop(1, 'rgba(251, 191, 36, 0)');
      rctx.fillStyle = sunG;
      rctx.beginPath();
      rctx.arc(380, 175, 86, 0, Math.PI * 2);
      rctx.fill();
    };
    drawBase();

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    // Sample vertically flipped white cumulus clouds from chitwan_cloud_01 & 02 once loaded
    const loadCloud = (src: string, dx: number, dy: number, dw: number, dh: number) => {
      const im = new Image();
      im.onload = () => {
        if (this.disposed) return;
        rctx.save();
        rctx.translate(dx + dw * 0.5, dy + dh * 0.5);
        rctx.scale(1, -1);
        rctx.globalAlpha = 0.88;
        rctx.drawImage(im, -dw * 0.5, -dh * 0.5, dw, dh);
        rctx.restore();
        tex.needsUpdate = true;
      };
      im.src = src;
    };
    loadCloud('/textures/chitwan_cloud_01.png', 36, 34, 220, 134);
    loadCloud('/textures/chitwan_cloud_02.png', 240, 72, 245, 84);
    return tex;
  }

  public resize(viewW: number, viewH: number, laneTop: number, laneBottom = 670): void {
    const changed = viewW !== this.viewW || viewH !== this.viewH || laneTop !== this.laneTop || laneBottom !== this.laneBottom;
    this.viewW = Math.max(320, viewW);
    this.viewH = Math.max(240, viewH);
    this.laneTop = laneTop;
    this.laneBottom = laneBottom;
    const fovRad = (34 * Math.PI) / 180;
    this.camDist = (this.viewH * 0.5) / Math.tan(fovRad * 0.5);
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
    this.roadCamera.aspect = this.viewW / this.viewH;
    this.roadCamera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setPixelRatio(
        webglPixelRatio()
      );
      this.renderer.setSize(this.viewW, this.viewH, false);
    }
    if (!this.built || changed) {
      this.rebuild();
    }
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer) return;
    const wantTess = isMaxFeatureOn('tessellation');
    const wantGi = isMaxFeatureOn('globalIllumination');
    if (wantTess !== this.tessMode || wantGi !== this.giMode) {
      this.tessMode = wantTess;
      this.giMode = wantGi;
      this.rebuild();
    }
    this.renderer.setPixelRatio(
      webglPixelRatio()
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
    for (const rm of this.roadMeshes) {
      this.roadScene.remove(rm);
      rm.geometry.dispose();
      (rm.material as THREE.Material).dispose();
    }
    this.roadMeshes = [];
  }

  private rebuild(): void {
    this.built = true;
    this.clearScene();

    // 1. 4 Overlapping Layers of Short Rolling Siwalik/Churia Hills (128x64 segments)
    const hillBaseScreenY = this.laneTop - 32;
    const minX = -3000;
    const maxX = Math.round(CHITWAN_WORLD_MAX * 0.25) + 3000;
    const hazeColor = new THREE.Color('#a7f3d0');
    const white = new THREE.Color('#ffffff');
    const tmp = new THREE.Color();

    const hillLayers = [
      { z: -1160, depth: 310, maxScreenH: 64, seed: 3.1, haze: 0.42 },
      { z: -920, depth: 250, maxScreenH: 54, seed: 11.4, haze: 0.28 },
      { z: -700, depth: 200, maxScreenH: 46, seed: 23.7, haze: 0.14 },
      { z: -500, depth: 160, maxScreenH: 38, seed: 37.9, haze: 0.04 },
    ];

    // (they stand some 40-60 px tall: more rows than this cannot be seen, and were most of the stage's scenery polygons)
    const segX = this.tessMode ? 160 : 112;
    const segZ = this.tessMode ? 32 : 16;
    // GI approximation: brighter sky->ground hemisphere bounce + green terrain fill in MAXIMUM
    this.hemiLight.intensity = this.giMode ? 1.3 : 0.95;
    this.hemiLight.groundColor.set(this.giMode ? 0x4d7c0f : 0x365314);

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
        bumpScale: this.tessMode ? 0.45 : 0.3,
        roughness: 0.92,
        metalness: 0.0,
        vertexColors: true,
      });
      if (this.tessMode && this.bumpTex) {
        // Vertex displacement from the hills' height/bump map -> real geometric relief on the silhouettes
        mat.displacementMap = this.bumpTex;
        mat.displacementScale = 9 * pScale;
        mat.displacementBias = -4 * pScale;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.hillMeshes.push(mesh);
    }

    // 2. Varied 3D Volumetric Cloud Clusters (2x2 cloud sprites depth-staggered in upper sky band)
    const cloudZ = -560;
    const cScale = (this.camDist - cloudZ) / this.camDist;
    const sunScreenY = Math.max(46, this.laneTop * 0.24);
    const sunBandY3D = (this.viewH * 0.5 - sunScreenY) * cScale;

    for (let i = 0; i < 12; i++) {
      const grp = new THREE.Group();
      const layers = 3 + (i % 2);
      for (let p = 0; p < layers; p++) {
        const texIdx = (i + p * 3) % this.cloudTexs.length;
        const ctex = this.cloudTexs[texIdx];
        const aspect = texIdx === 1 ? 2.8 : texIdx === 0 ? 1.65 : 1.95;
        const h = (90 + ((i + p) % 3) * 26) * cScale;
        const w = h * aspect;
        const geo = new THREE.PlaneGeometry(w, h);
        const flipX = (i + p) % 2 === 1;
        if (flipX) {
          const uvAttr = geo.attributes.uv;
          for (let k = 0; k < uvAttr.count; k++) {
            uvAttr.setX(k, 1 - uvAttr.getX(k));
          }
        }
        const isRear = p === 0;
        const mat = new THREE.MeshBasicMaterial({
          map: ctex,
          transparent: true,
          opacity: isRear ? 0.72 : 0.92,
          color: isRear ? 0xdbeafe : 0xfffbeb,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        const ox = (p - (layers - 1) * 0.5) * 68 * cScale;
        const oy = ((p % 2 === 0 ? 10 : -8) + (texIdx === 0 ? 14 : 0)) * cScale;
        const oz = (p - 1) * 28 * cScale;
        mesh.position.set(ox, oy, oz);
        grp.add(mesh);
      }

      // Alternate clouds along the Sun's elevation band so they periodically occlude & reveal the Sun
      const inSunBand = i % 2 === 0;
      const baseY = inSunBand ? sunBandY3D + ((i % 4) - 1.5) * 14 * cScale : sunBandY3D + 54 * cScale;
      const baseX = -1000 + i * 620;
      grp.position.set(baseX, baseY, cloudZ - (i % 3) * 45);
      this.scene.add(grp);
      this.clouds.push({
        group: grp,
        baseX,
        baseY,
        z: cloudZ - (i % 3) * 45,
        speed: 34 + (i % 3) * 13,
        radius: 155 * cScale,
        phase: i * 0.85,
      });
    }

    // 3. 3D Rocky, Gravel & Muddy Road + Static Puddle Reflection Overlay (1:1 world space)
    this.buildRoadMeshes();
  }

  private buildRoadMeshes(): void {
    const segWidth = Math.round(Math.max(1280, this.viewW) * 1.48);
    const roadMinX = -6200; // Covers full Police Bazooka Special Attack left pan (-5600px) at t=0:00
    const roadMaxX = CHITWAN_WORLD_MAX + 3000;

    // Build contiguous edge-matched segments anchored at x=0 going both left and right
    const segments: Array<{ startX: number; endX: number; texIdx: number }> = [];
    const leftCount = Math.ceil(Math.abs(roadMinX) / segWidth);
    for (let k = leftCount; k >= 1; k--) {
      const startX = -k * segWidth;
      const endX = startX + segWidth;
      // Non-repeating sequence ending with Segment 4 (idx 3) right before x=0
      const texIdx = ((4 - (k % 4)) % 4 + 4) % 4;
      segments.push({ startX, endX, texIdx });
    }
    const rightCount = Math.ceil(roadMaxX / segWidth);
    for (let k = 0; k < rightCount; k++) {
      const startX = k * segWidth;
      const endX = startX + segWidth;
      const texIdx = k % 4; // 0 -> 1 -> 2 -> 3 -> 0 ... (never two identical in a row)
      segments.push({ startX, endX, texIdx });
    }

    const extraBottom = 48;
    // Seamless blending: every segment overlaps the next by BLEND px and fades in (vertex alpha 0 -> 1) over the
    // previous one, so the 4 different dirt textures cross-dissolve instead of meeting at a hard vertical seam.
    const BLEND = Math.round(segWidth * 0.3);
    const TOP_FEATHER = 46;
    // Per-texture brightness trim so neighbouring textures sit at a similar exposure
    const TEX_GAIN = [0.97, 1.0, 1.02, 0.99];

    const roadMats = [0, 1, 2, 3].map((t) => {
      const m = new THREE.MeshStandardMaterial({
        map: this.roadAlbedoTexs[t],
        bumpMap: this.roadBumpTexs[t],
        bumpScale: 0.25,
        roughness: 0.9,
        metalness: 0.04,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      });
      // Opacity comes ONLY from the vertex blend ramp: ignore any alpha baked into the albedo PNGs
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec4 sampledDiffuseColor = texture2D( map, vMapUv );
            diffuseColor.rgb *= sampledDiffuseColor.rgb;
          #endif`
        );
      };
      return m;
    });
    const puddleMats = [0, 1, 2, 3].map((t) => {
      const puddleMat = new THREE.MeshStandardMaterial({
        map: this.staticReflectionTex,
        alphaMap: this.puddleMaskTexs[t],
        transparent: true,
        opacity: 0.72,
        roughness: 0.08,
        metalness: 0.15,
        depthWrite: false,
        vertexColors: true,
      });
      puddleMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = this.puddleShaderUniforms.uTime;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace(
            '#include <map_fragment>',
            `#ifdef USE_MAP
              vec2 shimmerUv = vMapUv + vec2(sin(uTime * 1.6 + vMapUv.y * 8.0) * 0.018, cos(uTime * 2.1 + vMapUv.x * 6.0) * 0.012);
              vec4 sampledDiffuseColor = texture2D( map, shimmerUv );
              diffuseColor *= sampledDiffuseColor;
            #endif`
          );
      };
      return puddleMat;
    });

    segments.forEach((seg, sIdx) => {
      const first = sIdx === 0;
      const last = sIdx === segments.length - 1;
      const meshEnd = last ? seg.endX : seg.endX + BLEND; // runs underneath the next segment's fade-in
      const xs: number[] = [seg.startX];
      if (!first) {
        for (let k = 1; k <= 6; k++) xs.push(seg.startX + (BLEND * k) / 6); // smooth fade-in ramp
      }
      for (let x = Math.ceil((seg.startX + 1) / 160) * 160; x < meshEnd; x += 160) xs.push(x);
      if (seg.startX < CHITWAN_SLOPE_START && meshEnd > CHITWAN_SLOPE_START) xs.push(CHITWAN_SLOPE_START);
      if (seg.startX < CHITWAN_SLOPE_END && meshEnd > CHITWAN_SLOPE_END) xs.push(CHITWAN_SLOPE_END);
      xs.push(meshEnd);
      const uniqueXs = Array.from(new Set(xs.map((x) => Math.round(x)))).sort((a, b) => a - b);
      const span = Math.max(1, meshEnd - seg.startX);
      const gain = TEX_GAIN[seg.texIdx];

      const pos: number[] = [];
      const uv: number[] = [];
      const cols: number[] = [];
      const pcols: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i < uniqueXs.length; i++) {
        const wx = uniqueXs[i];
        const b = getChitwanWalkableBounds(wx, this.laneTop, this.laneBottom);
        const topY3D = this.viewH * 0.5 - b.minY;
        const featherY3D = topY3D - TOP_FEATHER;
        const botY3D = this.viewH * 0.5 - Math.max(this.viewH, b.maxY + extraBottom);
        const vSpan = Math.max(1, topY3D - botY3D);
        const u = (wx - seg.startX) / span;
        // 3 rows: top, top - TOP_FEATHER, bottom (top edge is softened by a continuous 2D grass verge in stage4Assets)
        pos.push(wx, topY3D, 0, wx, featherY3D, 0, wx, botY3D, 0);
        uv.push(u, 1, u, 1 - TOP_FEATHER / vSpan, u, 0);
        const fadeIn = first ? 1 : Math.min(1, Math.max(0, (wx - seg.startX) / BLEND));
        const a = fadeIn * fadeIn * (3 - 2 * fadeIn); // smoothstep
        const shade = (0.96 + Math.sin(wx * 0.0017) * 0.04) * gain;
        cols.push(shade, shade * 0.99, shade * 0.98, a, shade, shade * 0.99, shade * 0.98, a, shade * 0.96, shade * 0.95, shade * 0.94, a);
        pcols.push(1, 1, 1, a, 1, 1, 1, a, 1, 1, 1, a);
        if (i > 0) {
          const p0 = (i - 1) * 3;
          const p1 = i * 3;
          idx.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1);
          idx.push(p0 + 1, p0 + 2, p1 + 1, p0 + 2, p1 + 2, p1 + 1);
        }
      }

      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 4));
      roadGeo.setIndex(idx);
      roadGeo.computeVertexNormals();
      const roadMesh = new THREE.Mesh(roadGeo, roadMats[seg.texIdx]);
      roadMesh.frustumCulled = false;
      roadMesh.renderOrder = sIdx; // later segments draw on top of the overlap
      this.roadScene.add(roadMesh);
      this.roadMeshes.push(roadMesh);

      const puddleGeo = roadGeo.clone();
      puddleGeo.setAttribute('color', new THREE.Float32BufferAttribute(pcols, 4));
      const puddleMesh = new THREE.Mesh(puddleGeo, puddleMats[seg.texIdx]);
      puddleMesh.position.z = 1;
      puddleMesh.frustumCulled = false;
      puddleMesh.renderOrder = 1000 + sIdx;
      this.roadScene.add(puddleMesh);
      this.roadMeshes.push(puddleMesh);
    });
  }

  public renderRoad(cameraX: number, cameraY: number, elapsed: number): void {
    if (this.disposed || !this.renderer || this.roadMeshes.length === 0) return;
    this.puddleShaderUniforms.uTime.value = elapsed;
    const camCenterX = cameraX + this.viewW * 0.5;
    this.roadCamera.position.set(camCenterX, -cameraY, this.camDist);
    this.roadCamera.lookAt(camCenterX, -cameraY, 0);
    const lightDrop = getGraphicsSettings().bloomAndLighting ? this.sunOcclusion : this.sunOcclusion * 0.4;
    this.roadDirLight.intensity = 1.9 - lightDrop * 0.7;
    this.renderer.render(this.roadScene, this.roadCamera);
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
    for (const ctex of this.cloudTexs) ctex.dispose();
    for (const t of this.roadAlbedoTexs) t.dispose();
    for (const t of this.roadBumpTexs) t.dispose();
    for (const t of this.puddleMaskTexs) t.dispose();
    this.staticReflectionTex?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
