import * as THREE from 'three';
import { STAGE5_WORLD_MAX, STAGE5_ZONE2_START } from './stage5Assets';

interface PrayerFlag {
  mesh: THREE.Mesh;
  baseX: number;
  phase: number;
}

interface Villager3D {
  root: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
  worldX: number;
  phase: number;
}

interface Yak3D {
  root: THREE.Group;
  head: THREE.Group;
  tail: THREE.Mesh;
  worldX: number;
  worldZ: number;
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
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private dirLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private viewW = 1280;
  private viewH = 720;
  private laneTop = 435;
  private laneBottom = 685;
  private camDist = 1175;
  private built = false;
  private disposed = false;

  private groundTex: THREE.CanvasTexture | null = null;
  private mistTex: THREE.CanvasTexture | null = null;
  private prayerFlags: PrayerFlag[] = [];
  private villagers: Villager3D[] = [];
  private yaks: Yak3D[] = [];
  private mistRibbons: MistRibbon[] = [];
  private snowInstanced: THREE.InstancedMesh | null = null;
  private snowParticles: SnowFlake3D[] = [];
  private dummy = new THREE.Object3D();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xa8c6e2, 0.00024);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 25, 5500);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x475569, 0.95);
    this.scene.add(hemi);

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
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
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
      this.renderer.setSize(this.viewW, this.viewH, false);
    }
    if (!this.built) {
      this.buildWorld();
    }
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

    const gCanvas = document.createElement('canvas');
    gCanvas.width = 256;
    gCanvas.height = 256;
    const gCtx = gCanvas.getContext('2d')!;
    gCtx.fillStyle = '#eaf2fb';
    gCtx.fillRect(0, 0, 256, 256);

    // Subtle crisp snow-grain & wind-packed track texture
    for (let i = 0; i < 1600; i++) {
      const gx = (i * 73) % 256;
      const gy = (i * 137) % 256;
      gCtx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(186, 206, 228, 0.28)';
      gCtx.fillRect(gx, gy, i % 5 === 0 ? 12 : 2, 2);
    }
    // Subtle alpine trail wheel/boot-worn center tint
    const trailGrad = gCtx.createLinearGradient(0, 0, 0, 256);
    trailGrad.addColorStop(0, 'rgba(226, 238, 250, 0.2)');
    trailGrad.addColorStop(0.5, 'rgba(203, 219, 238, 0.32)');
    trailGrad.addColorStop(1, 'rgba(236, 244, 252, 0.2)');
    gCtx.fillStyle = trailGrad;
    gCtx.fillRect(0, 0, 256, 256);

    this.groundTex = new THREE.CanvasTexture(gCanvas);
    this.groundTex.wrapS = THREE.RepeatWrapping;
    this.groundTex.wrapT = THREE.RepeatWrapping;
    this.groundTex.repeat.set(Math.round(totalW / 280), 2);

    const geo = new THREE.PlaneGeometry(totalW, planeDepth, 1, 1);
    geo.rotateX(-Math.PI / 2 + Math.atan2(-dy, dz));

    const mat = new THREE.MeshStandardMaterial({
      map: this.groundTex,
      roughness: 0.9,
      metalness: 0.02,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(centerX, (back.y + front.y) * 0.5 - 2, (back.z + front.z) * 0.5);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /**
   * 4 distinct depth layers of sculpted, multi-octave ridged Himalayan ranges
   * with slope-and-altitude granite/snow vertex shading and aerial perspective.
   */
  private buildHimalayanRanges(): void {
    const baseY = this.viewH * 0.5 - this.laneTop - 36;
    const layers = [
      { z: -1650, segW: 130, rows: 10, depth: 520, maxH: 1060, seed: 11.3, haze: 0.42 },
      { z: -1120, segW: 105, rows: 10, depth: 420, maxH: 790, seed: 27.9, haze: 0.28 },
      { z: -700, segW: 85, rows: 9, depth: 320, maxH: 540, seed: 43.7, haze: 0.14 },
      { z: -390, segW: 70, rows: 8, depth: 220, maxH: 340, seed: 61.1, haze: 0.04 },
    ];

    const hazeColor = new THREE.Color(0x9fc2e3);
    const rockDark = new THREE.Color(0x28313e);
    const rockLight = new THREE.Color(0x526072);
    const snowSun = new THREE.Color(0xf8fafc);
    const snowShade = new THREE.Color(0x90b3d8);
    const tmpColor = new THREE.Color();

    for (const layer of layers) {
      const cols = Math.ceil((WORLD_RIGHT_EXTENT - WORLD_LEFT_EXTENT) / layer.segW);
      const rows = layer.rows;
      const positions: number[] = [];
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
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const normals = geo.attributes.normal;
      const colors = new Float32Array(positions.length);
      for (let i = 0; i < normals.count; i++) {
        const ny = normals.getY(i);
        const nx = normals.getX(i);
        const py = positions[i * 3 + 1];
        const altNorm = Math.max(0, Math.min(1, (py - baseY) / layer.maxH));
        const sunFacing = Math.max(0, Math.min(1, nx * 0.55 + 0.55));

        // Slope & altitude snowline: gentler slopes & high crests hold snow; steep faces show dark granite
        const snowScore = ny * 0.78 + altNorm * 0.35;
        if (snowScore > 0.64) {
          tmpColor.copy(snowShade).lerp(snowSun, sunFacing);
        } else if (snowScore > 0.52) {
          const t = (snowScore - 0.52) / 0.12;
          const rCol = tmpColor.copy(rockDark).lerp(rockLight, sunFacing).clone();
          const sCol = snowShade.clone().lerp(snowSun, sunFacing);
          tmpColor.copy(rCol).lerp(sCol, t);
        } else {
          tmpColor.copy(rockDark).lerp(rockLight, sunFacing * 0.75);
        }

        // Aerial perspective haze blend
        tmpColor.lerp(hazeColor, layer.haze);
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.03,
        flatShading: true,
      });

      const mesh = new THREE.Mesh(geo, mat);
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
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, flatShading: true });
    const snowDriftMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85, flatShading: true });
    const backEdge = this.laneZToWorldYZ(this.laneTop - 16);

    // Instanced boulders along the pass (including left extension for Special Attack)
    const rockGeo = new THREE.DodecahedronGeometry(26, 0);
    const rockCount = 78;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const rx = WORLD_LEFT_EXTENT + 300 + i * 168 + Math.sin(i * 3.1) * 35;
      this.dummy.position.set(rx, backEdge.y + 8, backEdge.z - 25 - (i % 3) * 28);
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
      drift.position.set(x, backEdge.y + 4, backEdge.z - 28);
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

      house.position.set(hx, backEdge.y, backEdge.z - 85);
      this.scene.add(house);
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

      stupa.position.set(sx, backEdge.y, backEdge.z - 34);
      this.scene.add(stupa);
    }

    // --- 3D Mustang Villagers (High-Poly Anatomy + Woven Fabric Textures) ---
    const makeFabricTex = (baseHex: string, stripe1: string, stripe2: string) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d')!;
      g.fillStyle = baseHex;
      g.fillRect(0, 0, 256, 256);
      // Horizontal woven pangden / Himalayan stripes
      for (let y = 0; y < 256; y += 16) {
        if (y % 64 === 0) {
          g.fillStyle = stripe1;
          g.fillRect(0, y, 256, 6);
          g.fillStyle = stripe2;
          g.fillRect(0, y + 6, 256, 4);
        }
      }
      // Fine woven thread cross-hatch
      for (let i = 0; i < 256; i += 4) {
        g.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
        g.fillRect(i, 0, 2, 256);
        g.fillRect(0, i, 256, 2);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      return tex;
    };

    const weaveBumpCanvas = document.createElement('canvas');
    weaveBumpCanvas.width = 128;
    weaveBumpCanvas.height = 128;
    const wbCtx = weaveBumpCanvas.getContext('2d')!;
    wbCtx.fillStyle = '#808080';
    wbCtx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 4) {
      wbCtx.fillStyle = i % 8 === 0 ? '#b8b8b8' : '#585858';
      wbCtx.fillRect(i, 0, 2, 128);
      wbCtx.fillRect(0, i, 128, 2);
    }
    const weaveBumpTex = new THREE.CanvasTexture(weaveBumpCanvas);
    weaveBumpTex.wrapS = THREE.RepeatWrapping;
    weaveBumpTex.wrapT = THREE.RepeatWrapping;

    const skinCanvas = document.createElement('canvas');
    skinCanvas.width = 128;
    skinCanvas.height = 128;
    const skCtx = skinCanvas.getContext('2d')!;
    skCtx.fillStyle = '#d4946a';
    skCtx.fillRect(0, 0, 128, 128);
    skCtx.fillStyle = 'rgba(180, 90, 60, 0.16)';
    skCtx.beginPath();
    skCtx.arc(44, 68, 18, 0, Math.PI * 2);
    skCtx.arc(84, 68, 18, 0, Math.PI * 2);
    skCtx.fill();
    const skinTex = new THREE.CanvasTexture(skinCanvas);
    skinTex.colorSpace = THREE.SRGBColorSpace;

    const coatConfigs = [
      { base: '#6b1d2f', s1: '#eab308', s2: '#15803d' },
      { base: '#1e3a6e', s1: '#f97316', s2: '#fef3c7' },
      { base: '#78502b', s1: '#dc2626', s2: '#fde047' },
      { base: '#134e4a', s1: '#f59e0b', s2: '#e11d48' },
    ];
    const coatMats = coatConfigs.map((cfg) => {
      const m = new THREE.MeshStandardMaterial({
        map: makeFabricTex(cfg.base, cfg.s1, cfg.s2),
        bumpMap: weaveBumpTex,
        bumpScale: 1.4,
        roughness: 0.88,
      });
      m.needsUpdate = true;
      return m;
    });
    const skinMat = new THREE.MeshStandardMaterial({ map: skinTex, roughness: 0.68 });
    skinMat.needsUpdate = true;
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x2f2118, roughness: 0.85, bumpMap: weaveBumpTex, bumpScale: 0.8 });
    const furTrimMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.94 });
    const sashMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.82 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 });
    const dokoMat = new THREE.MeshStandardMaterial({
      map: makeFabricTex('#a17a4a', '#78552b', '#c29b61'),
      bumpMap: weaveBumpTex,
      bumpScale: 2.2,
      roughness: 0.92,
    });

    // Shared smooth geometries for villagers
    const vTorsoGeo = new THREE.CylinderGeometry(11.5, 14.5, 26, 24);
    const vSkirtGeo = new THREE.CylinderGeometry(14.5, 20.5, 24, 24);
    const vCollarGeo = new THREE.TorusGeometry(10.5, 2.6, 12, 24);
    const vSashGeo = new THREE.TorusGeometry(13.8, 2.4, 12, 24);
    const vArmGeo = new THREE.CylinderGeometry(3.8, 4.8, 22, 18);
    const vHandGeo = new THREE.SphereGeometry(3.6, 16, 12);
    const vBootGeo = new THREE.CylinderGeometry(4.5, 5.2, 16, 18);
    const vHeadGeo = new THREE.SphereGeometry(9.8, 24, 20);
    const vNoseGeo = new THREE.ConeGeometry(2.1, 4.5, 14);
    const vEyeGeo = new THREE.SphereGeometry(1.1, 12, 10);
    const vHatCrownGeo = new THREE.CylinderGeometry(9.6, 11.2, 10, 24);
    const vHatBrimGeo = new THREE.TorusGeometry(10.8, 2.8, 12, 24);
    const vDokoGeo = new THREE.CylinderGeometry(10.5, 5.5, 24, 20);

    for (let i = 0; i < 8; i++) {
      const vx = STAGE5_ZONE2_START + 340 + i * 640;
      const root = new THREE.Group();
      const cMat = coatMats[i % coatMats.length];

      // Bakhu upper coat, flared lower skirt, collar & sash
      const torso = new THREE.Mesh(vTorsoGeo, cMat);
      torso.position.y = 39;
      torso.castShadow = true;
      torso.receiveShadow = true;
      root.add(torso);

      const skirt = new THREE.Mesh(vSkirtGeo, cMat);
      skirt.position.y = 18;
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      root.add(skirt);

      const collar = new THREE.Mesh(vCollarGeo, furTrimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 51;
      root.add(collar);

      const sash = new THREE.Mesh(vSashGeo, sashMat);
      sash.rotation.x = Math.PI / 2;
      sash.position.y = 28;
      root.add(sash);

      // Boots
      for (const bx of [-5.5, 5.5]) {
        const boot = new THREE.Mesh(vBootGeo, leatherMat);
        boot.position.set(bx, 8, 1);
        boot.castShadow = true;
        root.add(boot);
      }

      // Arms (tucked in front against cold on even indices, relaxed on odd)
      const tucked = i % 2 === 0;
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(vArmGeo, cMat);
        arm.position.set(side * (tucked ? 11 : 14.5), 37, tucked ? 5 : 0);
        arm.rotation.z = side * (tucked ? 0.55 : 0.22);
        arm.rotation.x = tucked ? -0.65 : -0.1;
        arm.castShadow = true;
        root.add(arm);

        const hand = new THREE.Mesh(vHandGeo, skinMat);
        hand.position.set(side * (tucked ? 5 : 16.5), tucked ? 31 : 26, tucked ? 11 : 2);
        root.add(hand);
      }

      // Optional woven bamboo doko basket on back
      if (i % 3 === 1) {
        const doko = new THREE.Mesh(vDokoGeo, dokoMat);
        doko.position.set(0, 38, -14);
        doko.rotation.x = -0.15;
        doko.castShadow = true;
        root.add(doko);
      }

      // Sculpted head + nose + eyes + fur-trimmed Mustang hat
      const headGroup = new THREE.Group();
      const head = new THREE.Mesh(vHeadGeo, skinMat);
      head.castShadow = true;
      headGroup.add(head);

      const nose = new THREE.Mesh(vNoseGeo, skinMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, -0.5, 9.8);
      headGroup.add(nose);

      for (const ex of [-3.4, 3.4]) {
        const eye = new THREE.Mesh(vEyeGeo, eyeMat);
        eye.position.set(ex, 1.4, 9.0);
        headGroup.add(eye);
      }

      const hatCrown = new THREE.Mesh(vHatCrownGeo, leatherMat);
      hatCrown.position.y = 7.2;
      headGroup.add(hatCrown);
      const hatBrim = new THREE.Mesh(vHatBrimGeo, furTrimMat);
      hatBrim.rotation.x = Math.PI / 2;
      hatBrim.position.y = 3.5;
      headGroup.add(hatBrim);

      headGroup.position.y = 60;
      root.add(headGroup);

      const pos = this.laneZToWorldYZ(this.laneTop + 8);
      root.position.set(vx, pos.y, pos.z - 12);
      this.scene.add(root);
      this.villagers.push({ root, head: headGroup, torso, worldX: vx, phase: i * 1.1 });
    }

    // --- 3D Yaks (High-Poly Sculpted Anatomy + Fur/Horn Textures + Bells/Tassels) ---
    const makeFurTextures = (piebald: boolean) => {
      const fc = document.createElement('canvas');
      fc.width = 256;
      fc.height = 256;
      const fCtx = fc.getContext('2d')!;
      fCtx.fillStyle = '#231812';
      fCtx.fillRect(0, 0, 256, 256);

      const fb = document.createElement('canvas');
      fb.width = 256;
      fb.height = 256;
      const bCtx = fb.getContext('2d')!;
      bCtx.fillStyle = '#606060';
      bCtx.fillRect(0, 0, 256, 256);

      if (piebald) {
        fCtx.fillStyle = '#e7e2d8';
        fCtx.beginPath();
        fCtx.ellipse(90, 120, 56, 42, 0.3, 0, Math.PI * 2);
        fCtx.ellipse(195, 165, 44, 36, -0.4, 0, Math.PI * 2);
        fCtx.fill();
      }
      for (let i = 0; i < 2400; i++) {
        const fx = (i * 53) % 256;
        const fy = (i * 97) % 256;
        fCtx.fillStyle = i % 3 === 0 ? 'rgba(65, 45, 32, 0.45)' : 'rgba(18, 12, 8, 0.5)';
        fCtx.fillRect(fx, fy, 2, 12);
        bCtx.fillStyle = i % 2 === 0 ? '#b8b8b8' : '#353535';
        bCtx.fillRect(fx, fy, 2, 12);
      }
      const cTex = new THREE.CanvasTexture(fc);
      cTex.colorSpace = THREE.SRGBColorSpace;
      cTex.wrapS = THREE.RepeatWrapping;
      cTex.wrapT = THREE.RepeatWrapping;
      const bTex = new THREE.CanvasTexture(fb);
      bTex.wrapS = THREE.RepeatWrapping;
      bTex.wrapT = THREE.RepeatWrapping;
      return { cTex, bTex };
    };

    const yakDark = makeFurTextures(false);
    const yakPiebald = makeFurTextures(true);
    const yakDarkMat = new THREE.MeshStandardMaterial({
      map: yakDark.cTex,
      bumpMap: yakDark.bTex,
      bumpScale: 2.8,
      roughness: 0.94,
    });
    yakDarkMat.needsUpdate = true;

    const yakPiebaldMat = new THREE.MeshStandardMaterial({
      map: yakPiebald.cTex,
      bumpMap: yakPiebald.bTex,
      bumpScale: 2.8,
      roughness: 0.94,
    });
    yakPiebaldMat.needsUpdate = true;

    const hornCanvas = document.createElement('canvas');
    hornCanvas.width = 128;
    hornCanvas.height = 128;
    const hCtx = hornCanvas.getContext('2d')!;
    hCtx.fillStyle = '#e5dcc5';
    hCtx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 6) {
      hCtx.fillStyle = y % 12 === 0 ? 'rgba(110, 95, 72, 0.38)' : 'rgba(255, 250, 238, 0.35)';
      hCtx.fillRect(0, y, 128, 3);
    }
    const hornTex = new THREE.CanvasTexture(hornCanvas);
    hornTex.colorSpace = THREE.SRGBColorSpace;
    const hornMat = new THREE.MeshStandardMaterial({ map: hornTex, bumpMap: hornTex, bumpScale: 1.5, roughness: 0.52 });
    hornMat.needsUpdate = true;
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.88 });
    const tasselMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.85 });

    // Shared smooth 24-28 segment geometries for Yaks
    const yTorsoGeo = new THREE.SphereGeometry(28, 28, 20);
    const yHumpGeo = new THREE.SphereGeometry(18.5, 24, 18);
    const ySkirtGeo = new THREE.CylinderGeometry(20, 23, 18, 28);
    const yLegGeo = new THREE.CylinderGeometry(6.2, 4.4, 19, 20);
    const yHoofGeo = new THREE.CylinderGeometry(4.6, 5.4, 5, 20);
    const yHeadGeo = new THREE.SphereGeometry(13, 24, 18);
    const ySnoutGeo = new THREE.SphereGeometry(8.2, 20, 16);
    const yEarGeo = new THREE.ConeGeometry(3.2, 10, 16);
    const yHornCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 6, -10),
      new THREE.Vector3(2, 13, -19),
      new THREE.Vector3(10, 22, -21),
      new THREE.Vector3(17, 27, -15),
    ]);
    const yHornCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 6, 10),
      new THREE.Vector3(2, 13, 19),
      new THREE.Vector3(10, 22, 21),
      new THREE.Vector3(17, 27, 15),
    ]);
    const yHornGeoL = new THREE.TubeGeometry(yHornCurveL, 24, 2.7, 16, false);
    const yHornGeoR = new THREE.TubeGeometry(yHornCurveR, 24, 2.7, 16, false);
    const yTailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-8, -8, 0),
      new THREE.Vector3(-12, -20, 0),
    ]);
    const yTailGeo = new THREE.TubeGeometry(yTailCurve, 16, 3.6, 12, false);
    const yTailTuftGeo = new THREE.SphereGeometry(6.5, 16, 12);

    for (let i = 0; i < 5; i++) {
      const yx = STAGE5_ZONE2_START + 680 + i * 980;
      const yz = this.laneTop + 26 + (i % 2) * 14;
      const root = new THREE.Group();
      const fMat = i === 2 ? yakPiebaldMat : yakDarkMat;

      // Muscular torso + pronounced Himalayan shoulder hump + shaggy belly skirt
      const body = new THREE.Mesh(yTorsoGeo, fMat);
      body.scale.set(1.36, 0.84, 0.72);
      body.position.y = 35;
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);

      const hump = new THREE.Mesh(yHumpGeo, fMat);
      hump.scale.set(1.1, 0.92, 0.78);
      hump.position.set(16, 49, 0);
      hump.castShadow = true;
      root.add(hump);

      const skirt = new THREE.Mesh(ySkirtGeo, fMat);
      skirt.scale.set(1.52, 1.0, 0.82);
      skirt.position.set(-2, 22, 0);
      skirt.castShadow = true;
      root.add(skirt);

      // Four articulated legs + distinct dark hooves
      for (const lx of [-22, 20]) {
        for (const lz of [-11, 11]) {
          const leg = new THREE.Mesh(yLegGeo, fMat);
          leg.position.set(lx, 12, lz);
          leg.castShadow = true;
          root.add(leg);

          const hoof = new THREE.Mesh(yHoofGeo, hoofMat);
          hoof.position.set(lx, 2.5, lz);
          root.add(hoof);
        }
      }

      // Heavy lowered head + sculpted snout + ears + sweeping curved TubeGeometry horns
      const headGroup = new THREE.Group();
      const head = new THREE.Mesh(yHeadGeo, fMat);
      head.scale.set(1.16, 0.95, 0.88);
      head.castShadow = true;
      headGroup.add(head);

      const snout = new THREE.Mesh(ySnoutGeo, fMat);
      snout.scale.set(1.1, 0.82, 0.85);
      snout.position.set(12, -4, 0);
      headGroup.add(snout);

      for (const ez of [-11, 11]) {
        const ear = new THREE.Mesh(yEarGeo, fMat);
        ear.position.set(-2, 4, ez);
        ear.rotation.x = ez > 0 ? 1.1 : -1.1;
        headGroup.add(ear);
      }

      const hornL = new THREE.Mesh(yHornGeoL, hornMat);
      hornL.castShadow = true;
      headGroup.add(hornL);
      const hornR = new THREE.Mesh(yHornGeoR, hornMat);
      hornR.castShadow = true;
      headGroup.add(hornR);

      // Traditional Mustang brass bell & red woven yarn tassels on alternating Yaks
      if (i % 2 === 0) {
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 4.2, 6, 16), goldMat);
        bell.position.set(-2, -13, 0);
        headGroup.add(bell);
        const tassel = new THREE.Mesh(new THREE.ConeGeometry(2.4, 7, 12), tasselMat);
        tassel.position.set(-2, 8, -11);
        headGroup.add(tassel);
      }

      headGroup.position.set(36, 36, 0);
      root.add(headGroup);

      // Bushy curved tail
      const tailGroup = new THREE.Mesh(yTailGeo, fMat);
      const tuft = new THREE.Mesh(yTailTuftGeo, fMat);
      tuft.scale.set(0.8, 1.35, 0.8);
      tuft.position.set(-12, -21, 0);
      tailGroup.add(tuft);
      tailGroup.position.set(-34, 34, 0);
      root.add(tailGroup);

      const pos = this.laneZToWorldYZ(yz);
      root.position.set(yx, pos.y, pos.z);
      if (i % 2 === 1) root.scale.x = -1;
      this.scene.add(root);
      this.yaks.push({ root, head: headGroup, tail: tailGroup, worldX: yx, worldZ: yz, phase: i * 1.4 });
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

  public updateAndRender(dt: number, cameraX: number, cameraY: number, elapsed: number): void {
    if (this.disposed || !this.renderer) return;

    const inZone1 = cameraX < STAGE5_ZONE2_START;
    this.fog.density = inZone1 ? 0.00028 : 0.00016;

    // Sync 3D camera 1:1 with 2D camera
    const camCenterX = cameraX + this.viewW * 0.5;
    this.camera.position.set(camCenterX, -cameraY, this.camDist);
    this.camera.lookAt(camCenterX, -cameraY, 0);

    // Move directional shadow light along with camera
    this.dirLight.position.set(camCenterX + 360, 760, 520);
    this.dirLight.target.position.set(camCenterX, -80, -100);
    this.dirLight.target.updateMatrixWorld();

    // Animate drifting valley mist ribbons
    for (const mr of this.mistRibbons) {
      mr.mesh.position.x = mr.baseX + Math.sin(elapsed * 0.12 + mr.phase) * 140;
    }

    // Animate 3D prayer flags
    for (const pf of this.prayerFlags) {
      if (Math.abs(pf.baseX - camCenterX) > this.viewW) continue;
      pf.mesh.rotation.x = Math.sin(elapsed * 7.5 + pf.phase) * 0.45;
      pf.mesh.rotation.y = Math.cos(elapsed * 5.2 + pf.phase) * 0.25;
    }

    // Animate 3D Mustang villagers
    for (const v of this.villagers) {
      if (Math.abs(v.worldX - camCenterX) > this.viewW) continue;
      v.torso.scale.y = 1 + Math.sin(elapsed * 2.6 + v.phase) * 0.03;
      v.head.rotation.y = Math.sin(elapsed * 1.4 + v.phase) * 0.35;
    }

    // Animate 3D Yaks
    for (const yk of this.yaks) {
      if (Math.abs(yk.worldX - camCenterX) > this.viewW) continue;
      yk.head.rotation.z = -0.2 + Math.sin(elapsed * 1.8 + yk.phase) * 0.18;
      yk.tail.rotation.z = 0.5 + Math.sin(elapsed * 4.2 + yk.phase) * 0.2;
    }

    // Update instanced 3D falling snow
    if (this.snowInstanced) {
      const activeCount = inZone1 ? this.snowParticles.length : 140;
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
    this.mistTex?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
