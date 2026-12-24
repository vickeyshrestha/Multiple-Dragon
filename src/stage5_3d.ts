import * as THREE from 'three';
import { STAGE5_WORLD_MAX, STAGE5_ZONE2_START } from './stage5Assets';
import { getGraphicsSettings, webglPixelRatio, isAppleMobile } from './graphicsSettings';

interface PrayerFlag {
  mesh: THREE.Mesh;
  baseX: number;
  phase: number;
}

interface VillagerBillboard {
  root: THREE.Group;
  plane: THREE.Mesh;
  worldX: number;
  phase: number;
}

interface YakBillboard {
  root: THREE.Group;
  plane: THREE.Mesh;
  worldX: number;
  phase: number;
}

interface MistRibbon {
  mesh: THREE.Mesh;
  baseX: number;
  speed: number;
  phase: number;
}

interface SnowFlake3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

// Left/right world extent so Police Special Attack left-scroll always has full road & mountains
const WORLD_LEFT_EXTENT = -6800;
const WORLD_RIGHT_EXTENT = STAGE5_WORLD_MAX + 1400;

/** Per-triangle planar UVs (projected on each face's own plane) for a non-indexed faceted geometry. */
function planarFaceUVs(geo: THREE.BufferGeometry, scale: number): void {
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const t = new THREE.Vector3();
  const bt = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.subVectors(b, a).cross(t.subVectors(c, a)).normalize();
    t.set(0, 1, 0);
    if (Math.abs(n.y) > 0.9) t.set(1, 0, 0);
    t.cross(n).normalize();
    bt.crossVectors(n, t);
    const off = (i / 3) * 0.37; // shift each facet to a different area of the texture
    [a, b, c].forEach((v, k) => {
      uv[(i + k) * 2] = v.dot(t) * scale + off;
      uv[(i + k) * 2 + 1] = v.dot(bt) * scale + off * 0.61;
    });
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Deterministic multi-octave ridged noise for unique, asymmetric Himalayan silhouettes.
 */
function ridgedNoise1D(x: number, seed: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 0.0021;
  let weight = 1.0;
  for (let o = 0; o < 5; o++) {
    const n =
      Math.sin(x * freq + seed * (o + 1) * 1.73) * 0.65 +
      Math.cos(x * freq * 1.618 - seed * (o + 2) * 0.91) * 0.35;
    let signal = 1.0 - Math.abs(n);
    signal = signal * signal * weight;
    weight = Math.max(0.25, Math.min(1.0, signal * 1.6));
    sum += signal * amp;
    freq *= 2.07;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Real-time Three.js WebGL 2.5D environment for Stage 5 (True Final Stage: Himalayas & Mustang).
 * Renders behind the 2D sprite canvas, syncing its perspective camera 1:1 with (cameraX, cameraY).
 */
export class Stage5World3D {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  /** True when the GPU dropped this renderer's WebGL context (it never draws again until rebuilt). */
  public isContextLost(): boolean {
    return !!this.renderer?.getContext().isContextLost();
  }
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private dirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private viewW = 1280;
  private viewH = 720;
  private laneTop = 435;
  private laneBottom = 685;
  private camDist = 1175;
  /** world y of the flat snow apron the back-row props (houses, stupas, boulders) stand on */
  private propGroundY = 0;
  private groundCamXUniform = { value: 0 };
  private groundCamDistUniform = { value: 1175 };
  private built = false;
  private disposed = false;

  private groundTex: THREE.Texture | null = null;
  private groundNormalTex: THREE.Texture | null = null;
  private groundRoughTex: THREE.Texture | null = null;
  private mistTex: THREE.CanvasTexture | null = null;
  private shadowTex: THREE.CanvasTexture | null = null;
  private mountainColorTex: THREE.Texture | null = null;
  private mountainNormalTex: THREE.Texture | null = null;
  private mountainRoughAoTex: THREE.Texture | null = null;
  private billboardTextures: THREE.Texture[] = [];
  private prayerFlags: PrayerFlag[] = [];
  private villagers: VillagerBillboard[] = [];
  private yaks: YakBillboard[] = [];
  /** World AABBs of the village houses & stupas (depth occluders for the Crystalwing overlay). */
  private occluderBoxes: THREE.Box3[] = [];
  private mistRibbons: MistRibbon[] = [];
  private snowInstanced: THREE.InstancedMesh | null = null;
  private snowParticles: SnowFlake3D[] = [];

  // Secret Underground Icy Cave Boss Sub-Zone
  public caveMode = false;
  private caveGroup: THREE.Group | null = null;
  private caveAltarCrystal: THREE.Mesh | null = null;
  private caveAltarRing: THREE.Mesh | null = null;
  private caveAltarLight: THREE.PointLight | null = null;
  private caveGoldLight: THREE.PointLight | null = null;
  private caveCeilingCenter: THREE.Mesh | null = null;
  private outdoorBg: THREE.Color | THREE.Texture | null = null;
  private chasmMesh: THREE.Mesh | null = null;
  private chasmTex: THREE.Texture | null = null;
  private snowSparkleUniform = { value: 1.0 };
  private dummy = new THREE.Object3D();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xa8c6e2, 0.00024);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 25, 5500);

    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x475569, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff7ed, 1.75);
    this.dirLight.position.set(400, 760, 520);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 100;
    this.dirLight.shadow.camera.far = 2400;
    this.dirLight.shadow.camera.left = -950;
    this.dirLight.shadow.camera.right = 950;
    this.dirLight.shadow.camera.top = 600;
    this.dirLight.shadow.camera.bottom = -600;
    this.dirLight.shadow.bias = -0.0008;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: !isAppleMobile(), // iPhone / iPad: no MSAA (GPU memory, see isAppleMobile)
        powerPreference: 'high-performance',
      });
      this.renderer.setClearColor(0x000000, 0);
      const gfx = getGraphicsSettings();
      this.renderer.setPixelRatio(webglPixelRatio());
      this.renderer.shadowMap.enabled = gfx.shadowQuality === 'REALISTIC';
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch {
      this.renderer = null;
    }
  }

  public resize(viewW: number, viewH: number, laneTop: number, laneBottom: number): void {
    this.viewW = Math.max(320, viewW);
    this.viewH = Math.max(240, viewH);
    this.laneTop = laneTop;
    this.laneBottom = laneBottom;
    const fovRad = (34 * Math.PI) / 180;
    this.camDist = (this.viewH * 0.5) / Math.tan(fovRad * 0.5);
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      const gfx = getGraphicsSettings();
      this.renderer.setPixelRatio(webglPixelRatio());
      this.renderer.shadowMap.enabled = gfx.shadowQuality === 'REALISTIC';
      this.renderer.setSize(this.viewW, this.viewH, false);
    }
    if (!this.built) {
      this.buildWorld();
    }
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer) return;
    const gfx = getGraphicsSettings();
    this.renderer.setPixelRatio(webglPixelRatio());
    this.renderer.shadowMap.enabled = gfx.shadowQuality === 'REALISTIC';
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.snowSparkleUniform.value = gfx.weatherAndShaders === 'HIGH' ? 1.0 : 0.0;
  }

  /** Map 2D screen/lane Y (`laneTop..laneBottom`) to 3D world (Y, Z) so projection matches 1:1. */
  private laneZToWorldYZ(laneZ: number): { y: number; z: number } {
    const t = Math.max(0, Math.min(1, (laneZ - this.laneTop) / Math.max(1, this.laneBottom - this.laneTop)));
    const z3d = -220 * (1 - t);
    const y2d = this.viewH * 0.5 - laneZ;
    const y3d = y2d * ((this.camDist - z3d) / this.camDist);
    return { y: y3d, z: z3d };
  }

  private buildWorld(): void {
    this.built = true;
    this.buildCleanSnowGround();
    this.buildHimalayanRanges();
    this.buildValleyMistRibbons();
    this.buildZone1PassProps();
    this.buildZone2MustangVillage();
    this.buildSnowParticles();
  }

  /**
   * Clean, glitch-free snow-covered ground plane with subtle snow-grain texture,
   * extending far to the left so Police Special Attack always drives on the road.
   */
  private buildCleanSnowGround(): void {
    const totalW = WORLD_RIGHT_EXTENT - WORLD_LEFT_EXTENT;
    const centerX = (WORLD_LEFT_EXTENT + WORLD_RIGHT_EXTENT) * 0.5;
    const back = this.laneZToWorldYZ(this.laneTop - 10);
    const front = this.laneZToWorldYZ(this.laneBottom + 24);
    const dy = front.y - back.y;
    const dz = front.z - back.z;
    const planeDepth = Math.hypot(dy, dz);

    const loader = new THREE.TextureLoader();
    const repeatX = Math.max(16, Math.round(totalW / 240));
    const setupSnowTex = (url: string, isSRGB: boolean) => {
      const tex = loader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, 1);
      tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return tex;
    };

    this.groundTex = setupSnowTex('/textures/himalayan_snow_albedo.png', true);
    this.groundNormalTex = setupSnowTex('/textures/himalayan_snow_normal.png', false);
    this.groundRoughTex = setupSnowTex('/textures/himalayan_snow_roughness.png', false);

    // depth rows so the per-vertex 1:1 scroll correction below stays exact across the lane
    const geo = new THREE.PlaneGeometry(totalW, planeDepth, 48, 24);
    geo.rotateX(-Math.PI / 2 + Math.atan2(-dy, dz));

    const mat = new THREE.MeshStandardMaterial({
      map: this.groundTex,
      normalMap: this.groundNormalTex,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: this.groundRoughTex,
      roughness: 0.9,
      metalness: 0.0,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSparkleEnable = this.snowSparkleUniform;
      shader.uniforms.uGroundCamX = this.groundCamXUniform;
      shader.uniforms.uGroundCamDist = this.groundCamDistUniform;
      shader.uniforms.uGroundLeft = { value: WORLD_LEFT_EXTENT };
      shader.uniforms.uGroundW = { value: totalW };
      shader.uniforms.uGroundBackZ = { value: back.z };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vSnowWorldPos;
           uniform float uGroundCamX;
           uniform float uGroundCamDist;
           uniform float uGroundLeft;
           uniform float uGroundW;
           uniform float uGroundBackZ;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vSnowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
           // The floor is tilted away from the camera, so its back rows would scroll slower than the 2D sprites
           // standing on them (bodies seemed to slide over the snow). Re-map the texture x so every lane row
           // scrolls 1:1 with the 2D camera; fade the correction out at the very back edge where 3D props stand.
           {
             float kz = uGroundCamDist / max(1.0, uGroundCamDist - vSnowWorldPos.z);
             float wFix = smoothstep(uGroundBackZ, uGroundBackZ + 10.0, vSnowWorldPos.z);
             float texX = uGroundCamX + (vSnowWorldPos.x - uGroundCamX) * mix(1.0, kz, wFix);
             vec3 fixedUv = vec3((texX - uGroundLeft) / uGroundW, uv.y, 1.0);
             #ifdef USE_MAP
               vMapUv = (mapTransform * fixedUv).xy;
             #endif
             #ifdef USE_NORMALMAP
               vNormalMapUv = (normalMapTransform * fixedUv).xy;
             #endif
             #ifdef USE_ROUGHNESSMAP
               vRoughnessMapUv = (roughnessMapTransform * fixedUv).xy;
             #endif
           }`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uSparkleEnable;
           varying vec3 vSnowWorldPos;
           float snowHash(vec2 p) {
             p = fract(p * vec2(123.34, 456.21));
             p += dot(p, p + 45.32);
             return fract(p.x * p.y);
           }`
        )
        .replace(
          '#include <dithering_fragment>',
          `if (uSparkleEnable > 0.5) {
             // 1. Subsurface Scattering (SSS): icy blue-scatter & subtle warm forward scatter in snow shadows
             float snowLum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
             float shadowBand = clamp(1.0 - snowLum * 1.12, 0.0, 1.0);
             vec3 sssBlue = vec3(0.16, 0.40, 0.74);
             vec3 sssWarm = vec3(0.96, 0.78, 0.56);
             gl_FragColor.rgb += sssBlue * (shadowBand * 0.24) + sssWarm * (snowLum * 0.035);

             // 2. Camera-dependent ice-crystal micro-glints (#FFFFFF)
             vec3 viewDir = normalize(cameraPosition - vSnowWorldPos);
             vec3 sunDir = normalize(vec3(0.42, 0.82, 0.55));
             vec3 halfVec = normalize(viewDir + sunDir);
             vec2 cell = floor(vSnowWorldPos.xz * 0.65);
             float h1 = snowHash(cell);
             float h2 = snowHash(cell + vec2(19.7, 37.3));
             float h3 = snowHash(cell + vec2(71.1, 13.9));
             if (h1 > 0.84) {
               vec3 microN = normalize(vec3((h2 - 0.5) * 1.4, 0.75 + h3 * 0.4, (h3 - 0.5) * 1.4));
               float spec = pow(max(dot(microN, halfVec), 0.0), 64.0);
               float glint = smoothstep(0.86, 0.99, spec);
               gl_FragColor.rgb += vec3(1.0) * glint * 1.15;
             }
           }
           #include <dithering_fragment>`
        );
    };
    mat.needsUpdate = true;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(centerX, (back.y + front.y) * 0.5 - 2, (back.z + front.z) * 0.5);
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // Flat snow apron behind the walkable floor: the houses, stupas, boulders and drifts stand on it instead of
    // hanging in the air past the floor's back edge (the tilted floor stops right behind the fighting lane).
    const apronDepth = 380;
    const apronY = back.y - 2;
    const apronTex = (t: THREE.Texture) => {
      const c = t.clone();
      c.repeat.set(repeatX, apronDepth / Math.max(1, planeDepth));
      c.needsUpdate = true;
      return c;
    };
    const apronMat = new THREE.MeshStandardMaterial({
      map: apronTex(this.groundTex),
      normalMap: apronTex(this.groundNormalTex),
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: apronTex(this.groundRoughTex),
      roughness: 0.9,
      metalness: 0.0,
    });
    const apronGeo = new THREE.PlaneGeometry(totalW, apronDepth, 1, 1);
    apronGeo.rotateX(-Math.PI / 2);
    const apron = new THREE.Mesh(apronGeo, apronMat);
    // overlap the floor's back edge slightly (and sit a hair lower) so there is no seam
    apron.position.set(centerX, apronY - 0.5, back.z + 6 - apronDepth * 0.5);
    apron.receiveShadow = true;
    this.scene.add(apron);
    this.propGroundY = apronY;
  }

  /**
   * 4 distinct depth layers of sculpted, multi-octave ridged Himalayan ranges
   * with slope-and-altitude granite/snow vertex shading and aerial perspective.
   */
  private buildHimalayanRanges(): void {
    const loader = new THREE.TextureLoader();
    const setupPbrTex = (url: string, isSRGB: boolean) => {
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

    this.mountainColorTex = setupPbrTex('/textures/himalayan_mountain_albedo.png', true);
    this.mountainNormalTex = setupPbrTex('/textures/himalayan_mountain_normal.png', false);
    this.mountainRoughAoTex = setupPbrTex('/textures/himalayan_mountain_roughness_ao.png', false);

    const baseY = this.viewH * 0.5 - this.laneTop - 36;
    const layers = [
      { z: -1650, segW: 130, rows: 10, depth: 520, maxH: 1060, seed: 11.3, haze: 0.42 },
      { z: -1120, segW: 105, rows: 10, depth: 420, maxH: 790, seed: 27.9, haze: 0.28 },
      { z: -700, segW: 85, rows: 9, depth: 320, maxH: 540, seed: 43.7, haze: 0.14 },
      { z: -390, segW: 70, rows: 8, depth: 220, maxH: 340, seed: 61.1, haze: 0.04 },
    ];

    const hazeColor = new THREE.Color(0x9fc2e3);
    const tmpColor = new THREE.Color();

    for (const layer of layers) {
      const cols = Math.ceil((WORLD_RIGHT_EXTENT - WORLD_LEFT_EXTENT) / layer.segW);
      const rows = layer.rows;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let r = 0; r <= rows; r++) {
        const rv = r / rows; // 0 = front foot, 1 = back ridge/summit
        // Ridge envelope peaks near rv = 0.65..0.85, drops cleanly at front foot
        const ridgeProfile = Math.sin(Math.min(1, rv * 1.15) * Math.PI * 0.85);
        for (let c = 0; c <= cols; c++) {
          const wx = WORLD_LEFT_EXTENT + c * layer.segW;
          const wz = layer.z - rv * layer.depth;

          // Asymmetric multi-octave ridge height + sharp glacial bowls
          const n1 = ridgedNoise1D(wx + rv * 180, layer.seed);
          const n2 = ridgedNoise1D(wx * 1.37 - rv * 140, layer.seed + 5.2);
          const asym = Math.sin(wx * 0.00085 + layer.seed) * 0.22 + 0.78;
          const rawH = (n1 * 0.68 + n2 * 0.32) * asym * layer.maxH * ridgeProfile;
          const wy = baseY + Math.max(0, rawH);

          positions.push(wx, wy, wz);
          // Normalized UVs scaled cleanly with texture.repeat(4, 4) across the mountain range
          uvs.push(wx / 2200, (wy - baseY) / 1400 + rv * 0.35);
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
      geo.setAttribute('uv2', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      // Subtle aerial-perspective vertex tint so distant ranges blend into cool alpine mist
      const colors = new Float32Array(positions.length);
      const white = new THREE.Color(0xffffff);
      for (let i = 0; i < positions.length / 3; i++) {
        tmpColor.copy(white).lerp(hazeColor, layer.haze);
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.MeshStandardMaterial({
        map: this.mountainColorTex,
        normalMap: this.mountainNormalTex,
        normalScale: new THREE.Vector2(1.5, 1.5),
        roughnessMap: this.mountainRoughAoTex,
        aoMap: this.mountainRoughAoTex,
        aoMapIntensity: 0.85,
        roughness: 1.0,
        metalness: 0.0,
        vertexColors: true,
        flatShading: false,
      });
      mat.needsUpdate = true;

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }
  }

  /**
   * Slow-drifting translucent valley cloud/mist ribbons between midground and distant peaks.
   */
  private buildValleyMistRibbons(): void {
    const mCanvas = document.createElement('canvas');
    mCanvas.width = 256;
    mCanvas.height = 64;
    const mCtx = mCanvas.getContext('2d')!;
    const grad = mCtx.createRadialGradient(128, 32, 12, 128, 32, 128);
    grad.addColorStop(0, 'rgba(241, 248, 255, 0.42)');
    grad.addColorStop(0.55, 'rgba(219, 234, 254, 0.18)');
    grad.addColorStop(1, 'rgba(219, 234, 254, 0)');
    mCtx.fillStyle = grad;
    mCtx.fillRect(0, 0, 256, 64);

    this.mistTex = new THREE.CanvasTexture(mCanvas);
    const mistMat = new THREE.MeshBasicMaterial({
      map: this.mistTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const mistGeo = new THREE.PlaneGeometry(780, 120);
    const baseY = this.viewH * 0.5 - this.laneTop + 55;

    for (let x = WORLD_LEFT_EXTENT + 400; x < WORLD_RIGHT_EXTENT; x += 950) {
      const m = new THREE.Mesh(mistGeo, mistMat);
      const z = -880 - ((Math.abs(x) / 950) % 2) * 340;
      m.position.set(x, baseY + (Math.abs(x) % 3) * 35, z);
      this.scene.add(m);
      this.mistRibbons.push({
        mesh: m,
        baseX: x,
        speed: 12 + (Math.abs(x) % 4) * 4,
        phase: x * 0.01,
      });
    }
  }

  private buildZone1PassProps(): void {
    const rockTex = new THREE.TextureLoader().load('/textures/stage5_rock_albedo.png');
    rockTex.wrapS = THREE.RepeatWrapping;
    rockTex.wrapT = THREE.RepeatWrapping;
    rockTex.colorSpace = THREE.SRGBColorSpace;
    rockTex.anisotropy = 4;
    const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, color: 0xc4ccd8, roughness: 0.88, flatShading: true });
    const snowDriftMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85, flatShading: true });
    const backEdge = this.laneZToWorldYZ(this.laneTop - 16);

    // Instanced boulders along the pass (including left extension for Special Attack)
    const rockGeo = new THREE.DodecahedronGeometry(26, 0);
    planarFaceUVs(rockGeo, 1 / 52); // each facet gets its own undistorted patch of the rock texture
    const rockCount = 78;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const rx = WORLD_LEFT_EXTENT + 300 + i * 168 + Math.sin(i * 3.1) * 35;
      this.dummy.position.set(rx, this.propGroundY + 8, backEdge.z - 25 - (i % 3) * 28);
      this.dummy.rotation.set(i * 0.4, i * 0.9, i * 0.2);
      const s = 0.7 + (i % 4) * 0.35;
      this.dummy.scale.set(s * 1.2, s * 0.8, s);
      this.dummy.updateMatrix();
      rockInst.setMatrixAt(i, this.dummy.matrix);
    }
    this.scene.add(rockInst);

    // Snowdrift mounds along back edge (including left extension)
    for (let x = WORLD_LEFT_EXTENT + 200; x < STAGE5_ZONE2_START; x += 380) {
      const drift = new THREE.Mesh(new THREE.SphereGeometry(55, 8, 6), snowDriftMat);
      drift.scale.set(2.1, 0.45, 0.9);
      drift.position.set(x, this.propGroundY + 4, backEdge.z - 28);
      drift.receiveShadow = true;
      this.scene.add(drift);
    }

    // 3D Prayer flag strings between cairns
    const flagColors = [0x2563eb, 0xf8fafc, 0xdc2626, 0x16a34a, 0xfacc15];
    const flagMats = flagColors.map((col) => new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.7 }));
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const flagGeo = new THREE.PlaneGeometry(18, 22);

    for (let sx = -1800; sx < STAGE5_ZONE2_START - 400; sx += 950) {
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 130, 6), poleMat);
      p1.position.set(sx, backEdge.y + 65, backEdge.z - 14);
      p1.castShadow = true;
      this.scene.add(p1);

      const p2 = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 130, 6), poleMat);
      p2.position.set(sx + 260, backEdge.y + 65, backEdge.z - 14);
      p2.castShadow = true;
      this.scene.add(p2);

      for (let f = 0; f < 10; f++) {
        const t = (f + 0.5) / 10;
        const fx = sx + t * 260;
        const sag = Math.sin(t * Math.PI) * 22;
        const fm = new THREE.Mesh(flagGeo, flagMats[f % flagMats.length]);
        fm.position.set(fx, backEdge.y + 118 - sag, backEdge.z - 14);
        this.scene.add(fm);
        this.prayerFlags.push({ mesh: fm, baseX: fx, phase: f * 0.55 + sx * 0.01 });
      }
    }
  }

  private buildZone2MustangVillage(): void {
    this.occluderBoxes = [];
    // 1. Procedural 512x512 Himalayan Dry-Stone & Mud-Mortar Wall + Paired Bump & Roughness Maps
    const stoneSize = 512;
    const sColor = document.createElement('canvas');
    sColor.width = stoneSize;
    sColor.height = stoneSize;
    const scCtx = sColor.getContext('2d')!;

    const sBump = document.createElement('canvas');
    sBump.width = stoneSize;
    sBump.height = stoneSize;
    const sbCtx = sBump.getContext('2d')!;

    const sRough = document.createElement('canvas');
    sRough.width = stoneSize;
    sRough.height = stoneSize;
    const srCtx = sRough.getContext('2d')!;

    // Dark recessed mortar base
    scCtx.fillStyle = '#3c352e';
    scCtx.fillRect(0, 0, stoneSize, stoneSize);
    sbCtx.fillStyle = '#242424';
    sbCtx.fillRect(0, 0, stoneSize, stoneSize);
    srCtx.fillStyle = '#f0f0f0';
    srCtx.fillRect(0, 0, stoneSize, stoneSize);

    const stonePalette = ['#7d776f', '#8f7d65', '#6e6a64', '#a18c6f', '#8c8376', '#b09e82', '#645f59'];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Irregular stacked flat slate/granite courses
    let cy = 0;
    while (cy < stoneSize) {
      const rowH = 16 + Math.floor(rand() * 14);
      let cx = -Math.floor(rand() * 24);
      while (cx < stoneSize) {
        const sw = 28 + Math.floor(rand() * 42);
        const sh = Math.max(10, rowH - 3 - Math.floor(rand() * 3));
        const col = stonePalette[Math.floor(rand() * stonePalette.length)];
        const bVal = 175 + Math.floor(rand() * 72);
        const rVal = 170 + Math.floor(rand() * 60);

        const drawStone = (ox: number) => {
          scCtx.fillStyle = col;
          scCtx.fillRect(cx + 2 + ox, cy + 2, sw - 4, sh);
          // Subtle top highlight & bottom shadow for chiseled stone edge
          scCtx.fillStyle = 'rgba(255,248,235,0.16)';
          scCtx.fillRect(cx + 2 + ox, cy + 2, sw - 4, 2);
          scCtx.fillStyle = 'rgba(20,16,12,0.25)';
          scCtx.fillRect(cx + 2 + ox, cy + sh, sw - 4, 2);

          sbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
          sbCtx.fillRect(cx + 2 + ox, cy + 2, sw - 4, sh);
          srCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
          srCtx.fillRect(cx + 2 + ox, cy + 2, sw - 4, sh);
        };
        drawStone(0);
        if (cx < 0) drawStone(stoneSize);
        if (cx + sw > stoneSize) drawStone(-stoneSize);
        cx += sw;
      }
      cy += rowH;
    }

    // Subtle surface grit & mud-plaster patches
    for (let i = 0; i < 3200; i++) {
      const gx = Math.floor(rand() * stoneSize);
      const gy = Math.floor(rand() * stoneSize);
      scCtx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.09)' : 'rgba(30,25,20,0.11)';
      scCtx.fillRect(gx, gy, 2, 2);
    }

    const stoneColorTex = new THREE.CanvasTexture(sColor);
    stoneColorTex.colorSpace = THREE.SRGBColorSpace;
    stoneColorTex.wrapS = THREE.RepeatWrapping;
    stoneColorTex.wrapT = THREE.RepeatWrapping;

    const stoneBumpTex = new THREE.CanvasTexture(sBump);
    stoneBumpTex.wrapS = THREE.RepeatWrapping;
    stoneBumpTex.wrapT = THREE.RepeatWrapping;

    const stoneRoughTex = new THREE.CanvasTexture(sRough);
    stoneRoughTex.wrapS = THREE.RepeatWrapping;
    stoneRoughTex.wrapT = THREE.RepeatWrapping;

    // Whitewash mud-plaster variant (pale chalky plaster over stone relief)
    const wColor = document.createElement('canvas');
    wColor.width = stoneSize;
    wColor.height = stoneSize;
    const wcCtx = wColor.getContext('2d')!;
    wcCtx.drawImage(sColor, 0, 0);
    wcCtx.fillStyle = 'rgba(236, 230, 218, 0.72)';
    wcCtx.fillRect(0, 0, stoneSize, stoneSize);
    for (let i = 0; i < 24; i++) {
      const px = rand() * stoneSize;
      const py = rand() * stoneSize;
      wcCtx.fillStyle = 'rgba(130, 114, 94, 0.22)';
      wcCtx.beginPath();
      wcCtx.arc(px, py, 24 + rand() * 36, 0, Math.PI * 2);
      wcCtx.fill();
    }
    const whitewashTex = new THREE.CanvasTexture(wColor);
    whitewashTex.colorSpace = THREE.SRGBColorSpace;
    whitewashTex.wrapS = THREE.RepeatWrapping;
    whitewashTex.wrapT = THREE.RepeatWrapping;

    // 2. Weathered Dark-Cedar Wood Grain Texture
    const wCanvas = document.createElement('canvas');
    wCanvas.width = 256;
    wCanvas.height = 256;
    const wCtx = wCanvas.getContext('2d')!;
    wCtx.fillStyle = '#4a2e1b';
    wCtx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      wCtx.fillStyle = y % 32 === 0 ? 'rgba(20, 10, 4, 0.55)' : y % 2 === 0 ? 'rgba(92, 58, 33, 0.4)' : 'rgba(34, 18, 8, 0.32)';
      wCtx.fillRect(0, y, 256, 2);
    }
    const woodTex = new THREE.CanvasTexture(wCanvas);
    woodTex.colorSpace = THREE.SRGBColorSpace;
    woodTex.wrapS = THREE.RepeatWrapping;
    woodTex.wrapT = THREE.RepeatWrapping;

    // 3. Compacted Earth/Stone Flat Rooftop Texture
    const rCanvas = document.createElement('canvas');
    rCanvas.width = 256;
    rCanvas.height = 256;
    const rCtx = rCanvas.getContext('2d')!;
    rCtx.fillStyle = '#7c7062';
    rCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      rCtx.fillStyle = i % 2 === 0 ? 'rgba(220,210,195,0.14)' : 'rgba(45,38,30,0.16)';
      rCtx.fillRect(Math.floor(rand() * 256), Math.floor(rand() * 256), 4, 3);
    }
    const roofTex = new THREE.CanvasTexture(rCanvas);
    roofTex.colorSpace = THREE.SRGBColorSpace;
    roofTex.wrapS = THREE.RepeatWrapping;
    roofTex.wrapT = THREE.RepeatWrapping;

    const stoneMat = new THREE.MeshStandardMaterial({
      map: stoneColorTex,
      bumpMap: stoneBumpTex,
      bumpScale: 4.0,
      roughnessMap: stoneRoughTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    stoneMat.needsUpdate = true;

    const whitewashStoneMat = new THREE.MeshStandardMaterial({
      map: whitewashTex,
      bumpMap: stoneBumpTex,
      bumpScale: 2.6,
      roughness: 0.88,
      metalness: 0.02,
    });
    whitewashStoneMat.needsUpdate = true;

    const whitewashMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.85 });
    const timberMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.82, metalness: 0.04 });
    timberMat.needsUpdate = true;
    const roofEarthMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95 });
    roofEarthMat.needsUpdate = true;
    const darkDoorMat = new THREE.MeshStandardMaterial({ color: 0x1c1510, roughness: 0.92 });
    const warmWindowMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.6,
      roughness: 0.4,
    });
    const firewoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x855e42, roughness: 0.9 });
    const snowPatchMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.6 });

    // Scale BoxGeometry UVs proportionally to world dimensions so stones never stretch/squash
    const scaleBoxUVs = (geo: THREE.BoxGeometry, bw: number, bh: number, bd: number, tile = 130) => {
      const uv = geo.attributes.uv;
      const norm = geo.attributes.normal;
      for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));
        if (nx > 0.5) {
          uv.setXY(i, (uv.getX(i) * bd) / tile, (uv.getY(i) * bh) / tile);
        } else if (ny > 0.5) {
          uv.setXY(i, (uv.getX(i) * bw) / tile, (uv.getY(i) * bd) / tile);
        } else {
          uv.setXY(i, (uv.getX(i) * bw) / tile, (uv.getY(i) * bh) / tile);
        }
      }
      uv.needsUpdate = true;
      return geo;
    };

    const backEdge = this.laneZToWorldYZ(this.laneTop - 18);

    // Traditional Mustang flat-roofed stone & mud-brick houses
    for (let hx = STAGE5_ZONE2_START + 220; hx < STAGE5_WORLD_MAX - 1000; hx += 620) {
      const house = new THREE.Group();
      const hw = 250 + ((hx / 620) % 2) * 45;
      const hh = 170 + ((hx / 620) % 3) * 22;
      const hd = 140;

      const bodyGeo = scaleBoxUVs(new THREE.BoxGeometry(hw, hh, hd), hw, hh, hd, 145);
      const body = new THREE.Mesh(bodyGeo, hx % 1240 === 0 ? whitewashStoneMat : stoneMat);
      body.position.y = hh * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      house.add(body);

      // Compacted earth/stone flat rooftop + dark-cedar parapet & exposed roof beam ends
      const roofGeo = scaleBoxUVs(new THREE.BoxGeometry(hw + 14, 10, hd + 14), hw + 14, 10, hd + 14, 120);
      const roof = new THREE.Mesh(roofGeo, roofEarthMat);
      roof.position.y = hh + 5;
      roof.castShadow = true;
      house.add(roof);

      const trimGeo = scaleBoxUVs(new THREE.BoxGeometry(hw + 20, 9, hd + 20), hw + 20, 9, hd + 20, 90);
      const roofTrim = new THREE.Mesh(trimGeo, timberMat);
      roofTrim.position.y = hh - 2;
      roofTrim.castShadow = true;
      house.add(roofTrim);

      for (let bx = -hw * 0.42; bx <= hw * 0.42; bx += 38) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 16), timberMat);
        beam.position.set(bx, hh - 7, hd * 0.5 + 6);
        house.add(beam);
      }

      // Snow drift ledge & stacked firewood pile on rooftop parapet
      const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.72, 7, hd * 0.65), snowPatchMat);
      roofSnow.position.set(-14, hh + 12, 8);
      house.add(roofSnow);

      for (let lx = 0; lx < 4; lx++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 34, 6), firewoodMat);
        log.rotation.z = Math.PI / 2;
        log.position.set(hw * 0.3, hh + 13 + (lx % 2) * 5, hd * 0.36 - Math.floor(lx / 2) * 7);
        house.add(log);
      }

      // Carved wooden balcony + railing posts
      const balcony = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(hw * 0.55, 10, 26), hw * 0.55, 10, 26, 80), timberMat);
      balcony.position.set(0, hh * 0.56, hd * 0.5 + 12);
      balcony.castShadow = true;
      house.add(balcony);

      // Traditional Tibetan/Mustang framed windows with warm amber interior glow
      for (const wx of [hw * 0.14, hw * 0.34]) {
        const wFrame = new THREE.Mesh(new THREE.BoxGeometry(28, 34, 6), timberMat);
        wFrame.position.set(wx, hh * 0.72, hd * 0.5 + 1);
        house.add(wFrame);
        const wPane = new THREE.Mesh(new THREE.BoxGeometry(18, 24, 7), warmWindowMat);
        wPane.position.set(wx, hh * 0.72, hd * 0.5 + 1.5);
        house.add(wPane);
      }

      // Carved timber doorframe & dark interior doorway
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(52, 74, 6), timberMat);
      doorFrame.position.set(-hw * 0.2, 37, hd * 0.5 + 1);
      house.add(doorFrame);

      const door = new THREE.Mesh(new THREE.BoxGeometry(40, 66, 7), darkDoorMat);
      door.position.set(-hw * 0.2, 33, hd * 0.5 + 1.5);
      house.add(door);

      // Compound dry-stone wall beside house with proportional UVs
      const wallGeo = scaleBoxUVs(new THREE.BoxGeometry(140, 44, 18), 140, 44, 18, 120);
      const wall = new THREE.Mesh(wallGeo, stoneMat);
      wall.position.set(hw * 0.5 + 75, 22, hd * 0.35);
      wall.castShadow = true;
      wall.receiveShadow = true;
      house.add(wall);

      house.position.set(hx, this.propGroundY, backEdge.z - 85);
      this.scene.add(house);
      this.occluderBoxes.push(new THREE.Box3().setFromObject(house));
    }

    // Mustang Chortens / Stupas
    for (let sx = STAGE5_ZONE2_START + 520; sx < STAGE5_WORLD_MAX - 1200; sx += 1240) {
      const stupa = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(84, 34, 84), whitewashMat);
      base.position.y = 17;
      base.castShadow = true;
      stupa.add(base);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(32, 12, 10), whitewashMat);
      dome.position.y = 52;
      dome.castShadow = true;
      stupa.add(dome);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(12, 42, 8), goldMat);
      spire.position.y = 95;
      stupa.add(spire);

      stupa.position.set(sx, this.propGroundY, backEdge.z - 34);
      this.scene.add(stupa);
      this.occluderBoxes.push(new THREE.Box3().setFromObject(stupa));
    }

    // --- 2.5D Billboard Mustang Villagers & Yaks (Textured PlaneGeometry + Soft Grounded Shadows) ---
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 128;
    shCanvas.height = 128;
    const shCtx = shCanvas.getContext('2d')!;
    const shGrad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
    shGrad.addColorStop(0, 'rgba(15, 23, 42, 0.52)');
    shGrad.addColorStop(0.6, 'rgba(15, 23, 42, 0.24)');
    shGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    shCtx.fillStyle = shGrad;
    shCtx.fillRect(0, 0, 128, 128);
    this.shadowTex = new THREE.CanvasTexture(shCanvas);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowGeo = new THREE.CircleGeometry(1, 24);
    shadowGeo.rotateX(-Math.PI / 2);

    const texLoader = new THREE.TextureLoader();
    const loadBillboardMat = (url: string) => {
      const tex = texLoader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.billboardTextures.push(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        forceSinglePass: true, // flat billboard: one pass looks identical
        roughness: 0.85,
        metalness: 0.0,
      });
      mat.needsUpdate = true;
      return mat;
    };

    const villagerConfigs = [
      { file: '/sprites/mustang/villager_elder_man.png', w: 56, h: 130 },
      { file: '/sprites/mustang/villager_young_woman.png', w: 48, h: 132 },
      { file: '/sprites/mustang/villager_young_man.png', w: 52, h: 132 },
      { file: '/sprites/mustang/villager_elder_woman.png', w: 50, h: 130 },
      { file: '/sprites/mustang/villager_child_hat.png', w: 40, h: 94 },
      { file: '/sprites/mustang/villager_girl.png', w: 44, h: 86 },
      { file: '/sprites/mustang/villager_boy.png', w: 36, h: 82 },
      { file: '/sprites/mustang/villager_elder_man.png', w: 56, h: 130 },
    ];
    const villagerMats = villagerConfigs.map((cfg) => loadBillboardMat(cfg.file));

    for (let i = 0; i < villagerConfigs.length; i++) {
      const cfg = villagerConfigs[i];
      const vx = STAGE5_ZONE2_START + 340 + i * 640;
      const root = new THREE.Group();

      const planeGeo = new THREE.PlaneGeometry(cfg.w, cfg.h);
      // Shift geometry up by h/2 so root.position.y sits flush at the feet
      planeGeo.translate(0, cfg.h * 0.5, 0);
      const plane = new THREE.Mesh(planeGeo, villagerMats[i]);
      plane.castShadow = true;
      plane.receiveShadow = true;
      if (i % 2 === 1) plane.scale.x = -1;
      root.add(plane);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.scale.set(cfg.w * 0.55, 1, 16);
      shadow.position.y = 0.5;
      root.add(shadow);

      const pos = this.laneZToWorldYZ(this.laneTop + 8);
      root.position.set(vx, pos.y, pos.z - 12);
      this.scene.add(root);
      this.villagers.push({ root, plane, worldX: vx, phase: i * 1.1 });
    }

    const yakAdultMat = loadBillboardMat('/sprites/mustang/yak_adult.png');
    const yakYoungMat = loadBillboardMat('/sprites/mustang/yak_young.png');
    const yakConfigs = [
      { mat: yakAdultMat, w: 184, h: 120 },
      { mat: yakYoungMat, w: 96, h: 90 },
      { mat: yakAdultMat, w: 184, h: 120 },
    ];

    for (let i = 0; i < yakConfigs.length; i++) {
      const cfg = yakConfigs[i];
      // in the open gaps between houses (odd gaps; the stupas stand in the even ones), clear of every wall & door
      const yx = STAGE5_ZONE2_START + 220 + (1 + i * 2) * 620 + 382;
      const root = new THREE.Group();

      const planeGeo = new THREE.PlaneGeometry(cfg.w, cfg.h);
      planeGeo.translate(0, cfg.h * 0.5, 0);
      const plane = new THREE.Mesh(planeGeo, cfg.mat);
      plane.castShadow = true;
      plane.receiveShadow = true;
      if (i % 2 === 1) plane.scale.x = -1;
      root.add(plane);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.scale.set(cfg.w * 0.48, 1, 22);
      shadow.position.y = 0.5;
      root.add(shadow);

      // Graze on the snow strip behind the street (house level), so they
      // share the houses' ground plane and never slide against the lane.
      root.position.set(yx, this.propGroundY, backEdge.z - 4 - (i % 2) * 4);
      this.scene.add(root);
      this.yaks.push({ root, plane, worldX: yx, phase: i * 1.4 });
    }
  }

  private buildSnowParticles(): void {
    const count = 420;
    const geo = new THREE.IcosahedronGeometry(2.8, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82 });
    this.snowInstanced = new THREE.InstancedMesh(geo, mat, count);
    this.snowInstanced.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      this.snowParticles.push({
        x: Math.random() * this.viewW,
        y: (Math.random() - 0.5) * this.viewH,
        z: -420 + Math.random() * 520,
        vx: -110 - Math.random() * 140,
        vy: -55 - Math.random() * 75,
        size: 0.6 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.scene.add(this.snowInstanced);
  }

  public showChasmOpening(worldX: number, laneZ: number, scale: number): void {
    if (this.disposed || this.caveMode) return;
    if (!this.chasmMesh) {
      const loader = new THREE.TextureLoader();
      this.chasmTex = loader.load('/textures/ice_chasm_opening.png');
      this.chasmTex.colorSpace = THREE.SRGBColorSpace;
      this.chasmTex.needsUpdate = true;

      const back = this.laneZToWorldYZ(this.laneTop - 10);
      const front = this.laneZToWorldYZ(this.laneBottom + 24);
      const dy = front.y - back.y;
      const dz = front.z - back.z;

      const geo = new THREE.PlaneGeometry(460, 256, 1, 1);
      geo.rotateX(-Math.PI / 2 + Math.atan2(-dy, dz));
      // oval fade so the image's square-cut bottom / right edges melt into the snow
      const fade = document.createElement('canvas');
      fade.width = 256;
      fade.height = 144;
      const fc = fade.getContext('2d');
      if (fc) {
        fc.fillStyle = '#000';
        fc.fillRect(0, 0, 256, 144);
        fc.save();
        fc.translate(128, 76);
        fc.scale(1, 144 / 256);
        const g = fc.createRadialGradient(0, 0, 0, 0, 0, 128);
        g.addColorStop(0, '#fff');
        g.addColorStop(0.72, '#fff');
        g.addColorStop(0.97, '#000');
        fc.fillStyle = g;
        fc.fillRect(-128, -136, 256, 272);
        fc.restore();
      }
      const fadeTex = new THREE.CanvasTexture(fade);
      const mat = new THREE.MeshBasicMaterial({
        map: this.chasmTex,
        alphaMap: fadeTex,
        transparent: true,
        depthWrite: false,
        // laneZToWorldYZ puts the hole exactly under its screen lane, but that point sits slightly below the flat
        // tilted floor mid-lane, so a depth test hid it: draw it over the snow instead
        depthTest: false,
      });
      this.chasmMesh = new THREE.Mesh(geo, mat);
      this.chasmMesh.renderOrder = 2;
      this.scene.add(this.chasmMesh);
    }
    const pos = this.laneZToWorldYZ(laneZ);
    this.chasmMesh.visible = true;
    this.chasmMesh.position.set(worldX, pos.y + 1.5, pos.z);
    const s = Math.max(0.05, scale);
    this.chasmMesh.scale.set(s, s, 1);
  }

  public hideChasmOpening(): void {
    if (this.chasmMesh) {
      this.chasmMesh.visible = false;
    }
  }

  public enterIcyCave(arenaCenterX: number): void {
    if (this.disposed || this.caveMode) return;
    this.caveMode = true;
    this.outdoorBg = this.scene.background;

    for (const ch of this.scene.children) {
      if (!(ch as THREE.Light).isLight && ch !== this.caveGroup) {
        ch.visible = false;
      }
    }

    this.scene.background = new THREE.Color('#071324');
    this.fog = new THREE.FogExp2('#071324', 0.00028);
    this.scene.fog = this.fog;
    this.hemiLight.color.set('#38bdf8');
    this.hemiLight.groundColor.set('#0d1f38');
    this.hemiLight.intensity = 1.25;
    this.dirLight.color.set('#8FD3FF');
    this.dirLight.intensity = 2.1;

    if (!this.caveGroup) {
      this.buildIcyCave(arenaCenterX);
      this.caveBuiltAt = arenaCenterX;
    } else if (arenaCenterX !== this.caveBuiltAt) {
      // pre-built on the loading screen: every piece is placed in world X, so the whole group just slides over
      this.caveGroup.position.x += arenaCenterX - this.caveBuiltAt;
      this.caveBuiltAt = arenaCenterX;
    }
    if (this.caveGroup) {
      this.caveGroup.visible = true;
    }
  }

  private caveBuiltAt = 0;

  /** Stage loading screen: build the icy cave and render it once (shaders compiled, textures uploaded), then
   *  restore the outdoor scene exactly as it was; the cave is reused (slid into place) when the chasm opens. */
  public warmIcyCave(cameraX: number, cameraY: number): void {
    if (this.disposed || this.caveMode || this.caveGroup) return;
    const vis = this.scene.children.map((ch) => [ch, ch.visible] as const);
    const fog = this.fog;
    const sceneFog = this.scene.fog;
    const bg = this.scene.background;
    const hemi = [this.hemiLight.color.clone(), this.hemiLight.groundColor.clone(), this.hemiLight.intensity] as const;
    const dir = [this.dirLight.color.clone(), this.dirLight.intensity] as const;
    this.enterIcyCave(cameraX + this.viewW * 0.5);
    try {
      this.updateAndRender(0, cameraX, cameraY, 0);
    } finally {
      this.caveMode = false;
      const g = this.caveGroup as THREE.Group | null; // (built by enterIcyCave above)
      if (g) g.visible = false;
      for (const [ch, v] of vis) ch.visible = v;
      this.fog = fog;
      this.scene.fog = sceneFog;
      this.scene.background = bg;
      this.hemiLight.color.copy(hemi[0]);
      this.hemiLight.groundColor.copy(hemi[1]);
      this.hemiLight.intensity = hemi[2];
      this.dirLight.color.copy(dir[0]);
      this.dirLight.intensity = dir[1];
    }
  }

  public openCaveCeiling(): void {
    if (this.caveCeilingCenter) {
      this.caveCeilingCenter.visible = false;
    }
  }

  public exitIcyCave(): void {
    if (!this.caveMode) return;
    this.caveMode = false;
    if (this.caveGroup) this.caveGroup.visible = false;
    for (const ch of this.scene.children) {
      if (ch !== this.caveGroup) ch.visible = true;
    }
    if (this.outdoorBg) this.scene.background = this.outdoorBg;
    this.fog = new THREE.FogExp2(0xa8c6e2, 0.00024);
    this.scene.fog = this.fog;
    this.hemiLight.color.set(0xe0f2fe);
    this.hemiLight.groundColor.set(0x475569);
    this.hemiLight.intensity = 0.95;
    this.dirLight.color.set(0xfff7ed);
    this.dirLight.intensity = 1.75;
  }

  private buildIcyCave(arenaCenterX: number): void {
    const group = new THREE.Group();
    this.caveGroup = group;

    const loader = new THREE.TextureLoader();
    const loadCaveTex = (url: string, rx: number, ry: number) => {
      const tex = loader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      this.billboardTextures.push(tex);
      return tex;
    };

    const floorTex = loadCaveTex('/textures/ice_cave_floor_albedo.png', 10, 4);
    const wallTex = loadCaveTex('/textures/ice_cave_wall_albedo.png', 6, 3);

    // 1. Frozen Cavern Floor (slick semi-reflective glacial floor receiving character shadows)
    const back = this.laneZToWorldYZ(this.laneTop - 16);
    const front = this.laneZToWorldYZ(this.laneBottom + 36);
    const dy = front.y - back.y;
    const dz = front.z - back.z;
    const planeDepth = Math.hypot(dy, dz);

    const floorGeo = new THREE.PlaneGeometry(3600, planeDepth, 1, 1);
    floorGeo.rotateX(-Math.PI / 2 + Math.atan2(-dy, dz));
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      bumpMap: floorTex,
      bumpScale: 0.15,
      roughness: 0.25,
      metalness: 0.15,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(arenaCenterX, (back.y + front.y) * 0.5, (back.z + front.z) * 0.5);
    floorMesh.receiveShadow = true;
    group.add(floorMesh);

    // 2. Sculpted Cavern Walls, Vaulted Arch & Recessed Background Alcoves
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      bumpMap: wallTex,
      bumpScale: 0.35,
      roughness: 0.45,
      metalness: 0.1,
    });

    // Helper for displaced organic rock/ice surface
    const displaceCaveGeometry = (geo: THREE.BufferGeometry, ampZ: number, ampY: number, seed: number) => {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n1 = Math.sin(vx * 0.011 + seed) * Math.cos(vy * 0.015 - seed * 0.7);
        const n2 = Math.sin(vx * 0.029 - vy * 0.021 + seed * 1.9) * 0.5;
        const disp = n1 + n2;
        pos.setZ(i, vz + disp * ampZ);
        pos.setY(i, vy + disp * ampY);
      }
      geo.computeVertexNormals();
    };

    // Main sculpted curved back cavern wall + overhanging arch
    const backWallGeo = new THREE.PlaneGeometry(2600, 920, 44, 18);
    const bwPos = backWallGeo.attributes.position;
    for (let i = 0; i < bwPos.count; i++) {
      const vx = bwPos.getX(i);
      const vy = bwPos.getY(i);
      // Curve top forward into an overhanging cavern vault and recess center alcove
      const topT = Math.max(0, (vy + 120) / 580);
      const archCurveZ = topT * topT * 240;
      const alcoveZ = -Math.cos((vx / 1300) * Math.PI * 1.5) * 75;
      bwPos.setZ(i, archCurveZ + alcoveZ);
    }
    displaceCaveGeometry(backWallGeo, 42, 18, 1.3);
    const backWall = new THREE.Mesh(backWallGeo, wallMat);
    backWall.position.set(arenaCenterX, back.y + 230, -395);
    backWall.receiveShadow = true;
    group.add(backWall);

    // 3 Recessed background rock alcoves/ridges for deep 2.5D parallax depth
    const ridgeConfigs = [
      { ox: -540, y: back.y + 150, z: -310, w: 460, h: 640, rotY: 0.34, seed: 3.1 },
      { ox: 540, y: back.y + 150, z: -310, w: 460, h: 640, rotY: -0.34, seed: 5.7 },
      { ox: 0, y: back.y + 240, z: -485, w: 960, h: 680, rotY: 0, seed: 8.4 },
    ];
    for (const rc of ridgeConfigs) {
      const rGeo = new THREE.PlaneGeometry(rc.w, rc.h, 16, 14);
      displaceCaveGeometry(rGeo, 48, 22, rc.seed);
      const rMesh = new THREE.Mesh(rGeo, wallMat);
      rMesh.position.set(arenaCenterX + rc.ox, rc.y, rc.z);
      rMesh.rotation.y = rc.rotY;
      rMesh.receiveShadow = true;
      group.add(rMesh);
    }

    // Center ceiling panel (retracts when UFO opens cave roof)
    const ceilGeo = new THREE.PlaneGeometry(780, 460, 14, 10);
    ceilGeo.rotateX(Math.PI * 0.44);
    displaceCaveGeometry(ceilGeo, 24, 28, 9.2);
    this.caveCeilingCenter = new THREE.Mesh(ceilGeo, wallMat);
    this.caveCeilingCenter.position.set(arenaCenterX, 345, -165);
    group.add(this.caveCeilingCenter);

    // 3. Instanced 3D Translucent Ice Stalactites & Stalagmites (60 FPS)
    const translucentIceMat = new THREE.MeshStandardMaterial({
      color: 0x8de6ff,
      emissive: 0x0b3656,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.82,
      flatShading: true,
    });

    const stalactiteGeo = new THREE.ConeGeometry(1, 1, 5);
    const stalactiteCount = 34;
    const stalactites = new THREE.InstancedMesh(stalactiteGeo, translucentIceMat, stalactiteCount);
    for (let i = 0; i < stalactiteCount; i++) {
      const t = i / (stalactiteCount - 1);
      const sx = arenaCenterX - 820 + t * 1640 + Math.sin(i * 3.7) * 28;
      const len = 85 + (Math.abs(Math.sin(i * 2.3)) * 135);
      const rad = 14 + (i % 4) * 6;
      const sz = -110 - (i % 5) * 52;
      const sy = 315 - len * 0.45 + (i % 3) * 14;
      this.dummy.position.set(sx, sy, sz);
      this.dummy.rotation.set(Math.PI, i * 0.9, Math.sin(i) * 0.08);
      this.dummy.scale.set(rad, len, rad);
      this.dummy.updateMatrix();
      stalactites.setMatrixAt(i, this.dummy.matrix);
    }
    stalactites.instanceMatrix.needsUpdate = true;
    group.add(stalactites);

    const stalagmiteCount = 26;
    const stalagmites = new THREE.InstancedMesh(stalactiteGeo, translucentIceMat, stalagmiteCount);
    for (let i = 0; i < stalagmiteCount; i++) {
      const t = i / (stalagmiteCount - 1);
      const sx = arenaCenterX - 860 + t * 1720 + Math.cos(i * 4.1) * 24;
      // Leave center clear for the Ancient Power Altar
      const nearAltar = Math.abs(sx - arenaCenterX) < 120;
      const len = nearAltar ? 45 : 95 + Math.abs(Math.cos(i * 1.9)) * 140;
      const rad = nearAltar ? 12 : 20 + (i % 4) * 8;
      const sz = -255 - (i % 4) * 28;
      this.dummy.position.set(sx, back.y + len * 0.42, sz);
      this.dummy.rotation.set(0, i * 1.1, Math.sin(i * 2.1) * 0.1);
      this.dummy.scale.set(rad, len, rad);
      this.dummy.updateMatrix();
      stalagmites.setMatrixAt(i, this.dummy.matrix);
    }
    stalagmites.instanceMatrix.needsUpdate = true;
    group.add(stalagmites);

    // 4. Foreground Framing Silhouettes at extreme top corners of camera view
    const fgSilMat = new THREE.MeshStandardMaterial({
      color: 0x050d1a,
      roughness: 0.95,
      flatShading: true,
    });
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const fgSpike = new THREE.Mesh(new THREE.ConeGeometry(42 + k * 14, 155 + k * 35, 5), fgSilMat);
        fgSpike.rotation.set(Math.PI, k * 0.8, side * (0.28 + k * 0.1));
        fgSpike.position.set(arenaCenterX + side * (520 - k * 65), 275 - k * 18, 290 - k * 25);
        group.add(fgSpike);
      }
    }

    // 5. Sculpted Ancient Power Altar / Shrine (Center-Back Focal Point)
    const shrineRockMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      bumpMap: wallTex,
      bumpScale: 0.3,
      color: 0x627d98,
      roughness: 0.65,
      flatShading: true,
    });
    const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(86, 112, 34, 8), shrineRockMat);
    plinthBase.position.set(arenaCenterX, back.y + 17, -218);
    plinthBase.receiveShadow = true;
    group.add(plinthBase);

    const altarPedestal = new THREE.Mesh(new THREE.CylinderGeometry(52, 72, 46, 7), shrineRockMat);
    altarPedestal.position.set(arenaCenterX, back.y + 52, -218);
    group.add(altarPedestal);

    // Crystalline ice shards encasing the shrine
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(16, 86 + (s % 2) * 26, 5), translucentIceMat);
      shard.position.set(
        arenaCenterX + Math.cos(ang) * 56,
        back.y + 62,
        -218 + Math.sin(ang) * 38
      );
      shard.rotation.z = -Math.cos(ang) * 0.32;
      shard.rotation.x = Math.sin(ang) * 0.25;
      group.add(shard);
    }

    this.caveAltarCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(40, 0),
      new THREE.MeshStandardMaterial({
        color: 0xa5f3fc,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.65,
        roughness: 0.12,
        transparent: true,
        opacity: 0.92,
      })
    );
    this.caveAltarCrystal.position.set(arenaCenterX, back.y + 132, -218);
    group.add(this.caveAltarCrystal);

    this.caveAltarRing = new THREE.Mesh(
      new THREE.TorusGeometry(62, 4.5, 8, 28),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );
    this.caveAltarRing.position.set(arenaCenterX, back.y + 132, -218);
    group.add(this.caveAltarRing);

    // Lightweight additive offscreen glow sprites behind altar crystal & flanking ice clusters
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const gCtx = glowCanvas.getContext('2d')!;
    const gGrad = gCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    gGrad.addColorStop(0, 'rgba(165, 243, 252, 0.95)');
    gGrad.addColorStop(0.38, 'rgba(34, 211, 238, 0.45)');
    gGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    gCtx.fillStyle = gGrad;
    gCtx.fillRect(0, 0, 128, 128);
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    this.billboardTextures.push(glowTex);

    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x67e8f9,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const altarGlowSprite = new THREE.Sprite(glowMat);
    altarGlowSprite.position.set(arenaCenterX, back.y + 132, -225);
    altarGlowSprite.scale.set(240, 240, 1);
    group.add(altarGlowSprite);

    // 6. Cavern Lighting: midnight-blue ambient fill + cyan/gold PointLights (decay=0 for pixel-scale world)
    const caveAmbient = new THREE.AmbientLight('#1e3a5f', 1.4);
    group.add(caveAmbient);

    this.caveAltarLight = new THREE.PointLight(0x38bdf8, 3.2, 1500, 0);
    this.caveAltarLight.position.set(arenaCenterX, back.y + 150, -140);
    group.add(this.caveAltarLight);

    this.caveGoldLight = new THREE.PointLight(0xfbbf24, 1.8, 950, 0);
    this.caveGoldLight.position.set(arenaCenterX, back.y + 125, -165);
    group.add(this.caveGoldLight);

    const sideCrystalLight = new THREE.PointLight(0x38bdf8, 1.8, 1100, 0);
    sideCrystalLight.position.set(arenaCenterX - 380, back.y + 130, -170);
    group.add(sideCrystalLight);

    this.scene.add(group);
  }

  /**
   * Village houses/stupas on screen, as camera-space boxes divided by camDist (so x/-z and y/-z are the
   * screen-projection ratios used by the 34-degree camera). Flat list: minX,minY,minZ,maxX,maxY,maxZ per box.
   * Empty in the cave.
   */
  public getScreenOccluders(cameraX: number, cameraY: number, out: number[]): number[] {
    out.length = 0;
    if (this.disposed || this.caveMode) return out;
    const cx = cameraX + this.viewW * 0.5;
    const cy = -cameraY;
    const inv = 1 / this.camDist;
    for (const b of this.occluderBoxes) {
      if (b.max.x < cameraX - this.viewW * 0.6 || b.min.x > cameraX + this.viewW * 1.6) continue;
      out.push(
        (b.min.x - cx) * inv, (b.min.y - cy) * inv, (b.min.z - this.camDist) * inv,
        (b.max.x - cx) * inv, (b.max.y - cy) * inv, (b.max.z - this.camDist) * inv,
      );
    }
    return out;
  }

  public updateAndRender(dt: number, cameraX: number, cameraY: number, elapsed: number): void {
    if (this.disposed || !this.renderer) return;

    if (this.caveMode) {
      const camCenterX = cameraX + this.viewW * 0.5;
      this.camera.position.set(camCenterX, -cameraY, this.camDist);
      this.camera.lookAt(camCenterX, -cameraY, 0);

      this.dirLight.position.set(camCenterX + 140, 520, 440);
      this.dirLight.target.position.set(camCenterX, -60, -120);
      this.dirLight.target.updateMatrixWorld();

      if (this.caveAltarCrystal) {
        this.caveAltarCrystal.rotation.y = elapsed * 1.4;
        this.caveAltarCrystal.position.y = this.laneZToWorldYZ(this.laneTop - 16).y + 115 + Math.sin(elapsed * 2.6) * 10;
      }
      if (this.caveAltarRing) {
        this.caveAltarRing.rotation.x = Math.PI * 0.35 + Math.sin(elapsed * 1.2) * 0.25;
        this.caveAltarRing.rotation.y = -elapsed * 1.8;
      }
      if (this.caveAltarLight) {
        this.caveAltarLight.intensity = 3.6 + Math.sin(elapsed * 4.2) * 0.9;
      }
      if (this.caveGoldLight) {
        this.caveGoldLight.intensity = 1.9 + Math.cos(elapsed * 3.1) * 0.6;
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const inZone1 = cameraX < STAGE5_ZONE2_START;
    this.fog.density = inZone1 ? 0.00028 : 0.00016;

    // Sync 3D camera 1:1 with 2D camera
    const camCenterX = cameraX + this.viewW * 0.5;
    this.camera.position.set(camCenterX, -cameraY, this.camDist);
    this.camera.lookAt(camCenterX, -cameraY, 0);
    this.groundCamXUniform.value = camCenterX;
    this.groundCamDistUniform.value = this.camDist;

    // Move directional shadow light along with camera
    this.dirLight.position.set(camCenterX + 360, 760, 520);
    this.dirLight.target.position.set(camCenterX, -80, -100);
    this.dirLight.target.updateMatrixWorld();

    // Animate drifting valley mist ribbons
    for (const mr of this.mistRibbons) {
      mr.mesh.position.x = mr.baseX + Math.sin(elapsed * 0.12 + mr.phase) * 140;
    }

    const lowWeather = getGraphicsSettings().weatherAndShaders === 'LOW';
    this.snowSparkleUniform.value = lowWeather ? 0.0 : 1.0;

    // Animate 3D prayer flags (static when Weather & Shaders = LOW)
    if (!lowWeather) {
      for (const pf of this.prayerFlags) {
        if (Math.abs(pf.baseX - camCenterX) > this.viewW) continue;
        pf.mesh.rotation.x = Math.sin(elapsed * 7.5 + pf.phase) * 0.45;
        pf.mesh.rotation.y = Math.cos(elapsed * 5.2 + pf.phase) * 0.25;
      }
    }

    // Animate 2.5D Mustang villager billboards (gentle vertical breathing & subtle sway)
    for (const v of this.villagers) {
      if (Math.abs(v.worldX - camCenterX) > this.viewW) continue;
      v.plane.scale.y = 1 + Math.sin(elapsed * 2.4 + v.phase) * 0.018;
      v.plane.rotation.z = Math.sin(elapsed * 1.3 + v.phase) * 0.018;
    }

    // Animate 2.5D Yak billboards (gentle grazing breathing & slight sway)
    for (const yk of this.yaks) {
      if (Math.abs(yk.worldX - camCenterX) > this.viewW) continue;
      yk.plane.scale.y = 1 + Math.sin(elapsed * 1.9 + yk.phase) * 0.016;
      yk.plane.rotation.z = Math.sin(elapsed * 1.1 + yk.phase) * 0.014;
    }

    // Update instanced 3D falling snow
    if (this.snowInstanced) {
      const baseCount = inZone1 ? this.snowParticles.length : 140;
      const activeCount = lowWeather ? Math.max(20, Math.round(baseCount * 0.3)) : baseCount;
      this.snowInstanced.count = activeCount;
      const windMult = inZone1 ? 1.0 : 0.28;
      for (let i = 0; i < activeCount; i++) {
        const sp = this.snowParticles[i];
        sp.x += sp.vx * windMult * dt;
        sp.y += sp.vy * dt;
        if (sp.x < -80) sp.x += this.viewW + 160;
        if (sp.y < -this.viewH * 0.55) {
          sp.y = this.viewH * 0.55;
          sp.x = Math.random() * (this.viewW + 160);
        }
        this.dummy.position.set(cameraX + sp.x, sp.y - cameraY + Math.sin(elapsed * 3 + sp.phase) * 4, sp.z);
        this.dummy.scale.setScalar(sp.size);
        this.dummy.updateMatrix();
        this.snowInstanced.setMatrixAt(i, this.dummy.matrix);
      }
      this.snowInstanced.instanceMatrix.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.groundTex?.dispose();
    this.groundNormalTex?.dispose();
    this.groundRoughTex?.dispose();
    this.mistTex?.dispose();
    this.shadowTex?.dispose();
    this.mountainColorTex?.dispose();
    this.mountainNormalTex?.dispose();
    this.mountainRoughAoTex?.dispose();
    this.chasmTex?.dispose();
    for (const t of this.billboardTextures) t.dispose();
    this.billboardTextures = [];
    this.renderer?.dispose();
    this.renderer = null;
  }
}
