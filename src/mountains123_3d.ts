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
 * Rounded circular-edge massif noise for Stage 1 Annapurna/Machhapuchhre silhouettes.
 */
function dawnMassifHeight(x: number, rv: number, seed: number): number {
  const dome = Math.pow(Math.max(0, Math.sin(x * 0.0018 + seed) * 0.5 + 0.5), 0.72);
  const ridge = ridgedNoise1D(x + rv * 120, seed + 4.1);
  const bowl = Math.sin(x * 0.0044 - rv * 2.1 + seed * 0.7) * 0.14;
  return Math.max(0, dome * 0.52 + ridge * 0.48 + bowl);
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
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private ambLight: THREE.AmbientLight;
  private dirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private albedoTex: THREE.Texture | null = null;
  private goldenAlbedoTex: THREE.Texture | null = null;
  private normalTex: THREE.Texture | null = null;
  private snowCapTex: THREE.Texture | null = null;
  private cloudTex: THREE.CanvasTexture | null = null;
  private sunTex: THREE.CanvasTexture | null = null;
  private rayTex: THREE.CanvasTexture | null = null;
  private mountainMeshes: THREE.Mesh[] = [];
  private stage1Extras: THREE.Object3D[] = [];
  private dawnClouds: DawnCloudSprite[] = [];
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
    this.goldenAlbedoTex = setupTex('/textures/golden_himalayan_mountain_albedo.png', true);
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

    if (stage === 1) {
      this.configureStage1GoldenDawn();
      return;
    }

    // Restore Stage 2 & 3 nighttime moonlit Himalayan lighting
    this.scene.fog = new THREE.FogExp2(0x0d182e, 0.00026);
    this.ambLight.color.set(0x142038);
    this.ambLight.intensity = 1.35;
    this.hemiLight.intensity = 0;
    this.dirLight.color.set(0x9ec5ff);
    this.dirLight.intensity = 1.85;
    this.dirLight.position.set(420, 680, 540);

    const stageSeed = stage === 2 ? 47.8 : 83.2;
    const baseScreenY = this.laneTop - 88;
    const hazeColor = new THREE.Color(0x132240);
    const white = new THREE.Color(0xffffff);
    const tmp = new THREE.Color();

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

  public updateAndRender(cameraX: number, cameraY: number, elapsed = 0): void {
    if (this.disposed || !this.renderer) return;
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
    this.sunGlowSprite = null;
    this.godRayGroup = null;
    this.godRayMats = [];
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(getGraphicsSettings().resolutionScale === 'PERFORMANCE' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.applyBloomVisibility();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearMeshes();
    this.albedoTex?.dispose();
    this.goldenAlbedoTex?.dispose();
    this.normalTex?.dispose();
    this.snowCapTex?.dispose();
    this.cloudTex?.dispose();
    this.sunTex?.dispose();
    this.rayTex?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
