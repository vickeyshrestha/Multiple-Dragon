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
  stepTimer: number;
}

interface SnowChunk {
  startX: number;
  width: number;
  mesh: THREE.Mesh;
  heightCanvas: HTMLCanvasElement;
  heightCtx: CanvasRenderingContext2D;
  colorCanvas: HTMLCanvasElement;
  colorCtx: CanvasRenderingContext2D;
  heightTex: THREE.CanvasTexture;
  colorTex: THREE.CanvasTexture;
  dirty: boolean;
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

/**
 * Real-time Three.js WebGL 2.5D environment for Stage 5 (True Final Stage: Himalayas & Mustang).
 * Renders behind the 2D sprite canvas, syncing its perspective camera 1:1 with (cameraX, cameraY)
 * and maintaining a Red Dead Redemption 2-style deformable 3D snow trail mesh.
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

  private snowChunks: SnowChunk[] = [];
  private prayerFlags: PrayerFlag[] = [];
  private villagers: Villager3D[] = [];
  private yaks: Yak3D[] = [];
  private snowInstanced: THREE.InstancedMesh | null = null;
  private snowParticles: SnowFlake3D[] = [];
  private dummy = new THREE.Object3D();
  private blizzardFadeAcc = 0;
  private texUploadAcc = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xa5c4e0, 0.00028);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 25, 5000);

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
    // t=0 (back edge laneTop) -> z = -220; t=1 (front edge laneBottom) -> z = 0
    const z3d = -220 * (1 - t);
    const screenY = laneZ;
    const y2d = this.viewH * 0.5 - screenY;
    // Perspective compensation so projected screenY === laneZ at z3d
    const y3d = y2d * ((this.camDist - z3d) / this.camDist);
    return { y: y3d, z: z3d };
  }

  private buildWorld(): void {
    this.built = true;
    this.buildSnowGroundChunks();
    this.buildHimalayanPeaks();
    this.buildZone1PassProps();
    this.buildZone2MustangVillage();
    this.buildSnowParticles();
  }

  private buildSnowGroundChunks(): void {
    const chunkW = STAGE5_WORLD_MAX / 2; // 6600 each
    const back = this.laneZToWorldYZ(this.laneTop);
    const front = this.laneZToWorldYZ(this.laneBottom);
    const dy = front.y - back.y;
    const dz = front.z - back.z;
    const planeDepth = Math.hypot(dy, dz);
    const tiltAngle = Math.atan2(dy, dz); // tilt plane from back to front

    for (let cIdx = 0; cIdx < 2; cIdx++) {
      const startX = cIdx * chunkW;
      const hCanvas = document.createElement('canvas');
      hCanvas.width = 1024;
      hCanvas.height = 128;
      const hCtx = hCanvas.getContext('2d')!;
      hCtx.fillStyle = '#a0a0a0'; // neutral snow height (160/255)
      hCtx.fillRect(0, 0, hCanvas.width, hCanvas.height);

      const cCanvas = document.createElement('canvas');
      cCanvas.width = 1024;
      cCanvas.height = 128;
      const cCtx = cCanvas.getContext('2d')!;
      cCtx.fillStyle = cIdx === 0 ? '#eef6ff' : '#e6eef8';
      cCtx.fillRect(0, 0, cCanvas.width, cCanvas.height);
      // Subtle wind-swept snow ripples
      for (let i = 0; i < 180; i++) {
        const rx = (i * 59) % 1024;
        const ry = (i * 31) % 128;
        cCtx.fillStyle = i % 2 === 0 ? 'rgba(203, 213, 225, 0.25)' : 'rgba(255, 255, 255, 0.35)';
        cCtx.fillRect(rx, ry, 28, 3);
      }

      const heightTex = new THREE.CanvasTexture(hCanvas);
      heightTex.wrapS = THREE.ClampToEdgeWrapping;
      heightTex.wrapT = THREE.ClampToEdgeWrapping;
      const colorTex = new THREE.CanvasTexture(cCanvas);
      colorTex.wrapS = THREE.ClampToEdgeWrapping;
      colorTex.wrapT = THREE.ClampToEdgeWrapping;

      const geo = new THREE.PlaneGeometry(chunkW, planeDepth, 200, 22);
      // Rotate plane so its +Y maps along the tilted ground vector (back -> front)
      geo.rotateX(-Math.PI / 2 + Math.atan2(-dy, dz));

      const mat = new THREE.MeshStandardMaterial({
        map: colorTex,
        displacementMap: heightTex,
        displacementScale: 24,
        displacementBias: -15,
        bumpMap: heightTex,
        bumpScale: 3.5,
        roughness: 0.88,
        metalness: 0.04,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(startX + chunkW * 0.5, (back.y + front.y) * 0.5 - 2, (back.z + front.z) * 0.5);
      mesh.receiveShadow = true;
      // Unused tiltAngle reference kept explicit for clarity
      void tiltAngle;
      this.scene.add(mesh);

      this.snowChunks.push({
        startX,
        width: chunkW,
        mesh,
        heightCanvas: hCanvas,
        heightCtx: hCtx,
        colorCanvas: cCanvas,
        colorCtx: cCtx,
        heightTex,
        colorTex,
        dirty: true,
      });
    }
  }

  private buildHimalayanPeaks(): void {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78, flatShading: true });

    // Multi-layered jagged 3D Himalayan peaks across the whole stage
    for (let i = 0; i < 38; i++) {
      const x = i * 380 - 200;
      const layer = i % 3;
      const z = layer === 0 ? -1150 : layer === 1 ? -760 : -460;
      const h = layer === 0 ? 780 + (i % 4) * 90 : layer === 1 ? 560 + (i % 3) * 80 : 390 + (i % 3) * 65;
      const r = h * 0.62;
      const baseY = this.viewH * 0.5 - this.laneTop - 40;

      const peakGroup = new THREE.Group();
      const bodyGeo = new THREE.ConeGeometry(r, h, 6);
      const body = new THREE.Mesh(bodyGeo, rockMat);
      body.position.y = h * 0.5;
      body.rotation.y = (i * 0.7) % Math.PI;
      peakGroup.add(body);

      const capGeo = new THREE.ConeGeometry(r * 0.48, h * 0.46, 6);
      const cap = new THREE.Mesh(capGeo, snowMat);
      cap.position.y = h * 0.77;
      cap.rotation.y = body.rotation.y;
      peakGroup.add(cap);

      peakGroup.position.set(x, baseY, z);
      this.scene.add(peakGroup);
    }
  }

  private buildZone1PassProps(): void {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, flatShading: true });
    const snowDriftMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85, flatShading: true });
    const backEdge = this.laneZToWorldYZ(this.laneTop - 16);

    // Instanced boulders along the Himalayan pass
    const rockGeo = new THREE.DodecahedronGeometry(26, 0);
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, 48);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    for (let i = 0; i < 48; i++) {
      const rx = 180 + i * 132 + Math.sin(i * 3.1) * 35;
      this.dummy.position.set(rx, backEdge.y + 8, backEdge.z - 25 - (i % 3) * 28);
      this.dummy.rotation.set(i * 0.4, i * 0.9, i * 0.2);
      const s = 0.7 + (i % 4) * 0.35;
      this.dummy.scale.set(s * 1.2, s * 0.8, s);
      this.dummy.updateMatrix();
      rockInst.setMatrixAt(i, this.dummy.matrix);
    }
    this.scene.add(rockInst);

    // Snowdrift mounds along back edge
    for (let x = 120; x < STAGE5_ZONE2_START; x += 360) {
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

    for (let sx = 420; sx < STAGE5_ZONE2_START - 400; sx += 950) {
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
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x948979, roughness: 0.92 });
    const whitewashMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.85 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const darkDoorMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.95 });
    const snowPatchMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.6 });

    const backEdge = this.laneZToWorldYZ(this.laneTop - 18);

    // Traditional Mustang flat-roofed stone & mud-brick houses
    for (let hx = STAGE5_ZONE2_START + 220; hx < STAGE5_WORLD_MAX - 1000; hx += 620) {
      const house = new THREE.Group();
      const hw = 250 + ((hx / 620) % 2) * 45;
      const hh = 170 + ((hx / 620) % 3) * 22;
      const hd = 140;

      const body = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), hx % 1240 === 0 ? whitewashMat : stoneMat);
      body.position.y = hh * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      house.add(body);

      // Flat roof parapet & timber beam overhang
      const roof = new THREE.Mesh(new THREE.BoxGeometry(hw + 18, 14, hd + 18), timberMat);
      roof.position.y = hh + 7;
      roof.castShadow = true;
      house.add(roof);

      // Snow patch resting on roof ledge
      const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.78, 8, hd * 0.72), snowPatchMat);
      roofSnow.position.set(-10, hh + 16, 6);
      house.add(roofSnow);

      // Carved wooden balcony & doorway
      const balcony = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.55, 10, 26), timberMat);
      balcony.position.set(0, hh * 0.56, hd * 0.5 + 12);
      balcony.castShadow = true;
      house.add(balcony);

      const door = new THREE.Mesh(new THREE.BoxGeometry(42, 68, 6), darkDoorMat);
      door.position.set(-hw * 0.2, 34, hd * 0.5 + 1);
      house.add(door);

      // Compound stone wall beside house
      const wall = new THREE.Mesh(new THREE.BoxGeometry(140, 44, 18), stoneMat);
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

    // 3D Mustang Villagers in traditional winter attire
    const coatColors = [0x7c2d12, 0x1e3a8a, 0x713f12, 0x581c87];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.7 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const vx = STAGE5_ZONE2_START + 340 + i * 640;
      const root = new THREE.Group();
      const coatMat = new THREE.MeshStandardMaterial({ color: coatColors[i % coatColors.length], roughness: 0.85 });

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(12, 18, 44, 8), coatMat);
      torso.position.y = 32;
      torso.castShadow = true;
      root.add(torso);

      const legs = new THREE.Mesh(new THREE.BoxGeometry(16, 20, 12), hatMat);
      legs.position.y = 10;
      root.add(legs);

      const headGroup = new THREE.Group();
      const head = new THREE.Mesh(new THREE.SphereGeometry(10, 10, 8), skinMat);
      headGroup.add(head);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(11, 13, 9, 8), hatMat);
      hat.position.y = 7;
      headGroup.add(hat);
      headGroup.position.y = 62;
      root.add(headGroup);

      const pos = this.laneZToWorldYZ(this.laneTop + 8);
      root.position.set(vx, pos.y, pos.z - 12);
      this.scene.add(root);
      this.villagers.push({ root, head: headGroup, torso, worldX: vx, phase: i * 1.1 });
    }

    // 3D Yaks grazing in Mustang snow
    const furMat = new THREE.MeshStandardMaterial({ color: 0x2c1e16, roughness: 0.95, flatShading: true });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });
    for (let i = 0; i < 5; i++) {
      const yx = STAGE5_ZONE2_START + 680 + i * 980;
      const yz = this.laneTop + 26 + (i % 2) * 14;
      const root = new THREE.Group();

      const body = new THREE.Mesh(new THREE.BoxGeometry(66, 36, 32), furMat);
      body.position.y = 32;
      body.castShadow = true;
      root.add(body);

      const hump = new THREE.Mesh(new THREE.SphereGeometry(20, 8, 6), furMat);
      hump.position.set(16, 46, 0);
      root.add(hump);

      const legGeo = new THREE.CylinderGeometry(5, 4, 22, 6);
      for (const lx of [-22, 20]) {
        for (const lz of [-10, 10]) {
          const leg = new THREE.Mesh(legGeo, furMat);
          leg.position.set(lx, 11, lz);
          leg.castShadow = true;
          root.add(leg);
        }
      }

      const headGroup = new THREE.Group();
      const head = new THREE.Mesh(new THREE.BoxGeometry(24, 22, 22), furMat);
      headGroup.add(head);
      for (const hz of [-11, 11]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(3.5, 18, 6), hornMat);
        horn.position.set(4, 14, hz);
        horn.rotation.z = -0.35;
        horn.rotation.x = hz > 0 ? 0.45 : -0.45;
        headGroup.add(horn);
      }
      headGroup.position.set(36, 36, 0);
      root.add(headGroup);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(5, 22, 6), furMat);
      tail.position.set(-36, 28, 0);
      tail.rotation.z = 0.5;
      root.add(tail);

      const pos = this.laneZToWorldYZ(yz);
      root.position.set(yx, pos.y, pos.z);
      if (i % 2 === 1) root.scale.x = -1;
      this.scene.add(root);
      this.yaks.push({ root, head: headGroup, tail, worldX: yx, worldZ: yz, phase: i * 1.4, stepTimer: 0 });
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

  /**
   * Stamp a Red Dead Redemption 2-style carved snow trench & outer white rim onto the 3D trail map.
   */
  public stampSnowTrail(worldX: number, worldZ: number, radiusPx = 18, depth = 0.72): void {
    const chunk = this.snowChunks.find((c) => worldX >= c.startX - 40 && worldX <= c.startX + c.width + 40);
    if (!chunk) return;
    const u = (worldX - chunk.startX) / chunk.width;
    const v = (worldZ - this.laneTop) / Math.max(1, this.laneBottom - this.laneTop);
    if (v < -0.05 || v > 1.05) return;

    const tx = u * chunk.heightCanvas.width;
    const ty = (1 - Math.max(0, Math.min(1, v))) * chunk.heightCanvas.height;
    // Scale radius into texel space
    const rx = Math.max(2.5, (radiusPx / chunk.width) * chunk.heightCanvas.width);
    const ry = Math.max(2.0, (radiusPx / Math.max(1, this.laneBottom - this.laneTop)) * chunk.heightCanvas.height * 0.65);

    const hCtx = chunk.heightCtx;
    const cCtx = chunk.colorCtx;

    // 1. Raised bright snow rim around the trench
    hCtx.save();
    hCtx.translate(tx, ty);
    hCtx.scale(1, ry / rx);
    const rimGrad = hCtx.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx * 1.45);
    rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    rimGrad.addColorStop(0.5, `rgba(255, 255, 255, ${(0.36 * depth).toFixed(2)})`);
    rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    hCtx.fillStyle = rimGrad;
    hCtx.beginPath();
    hCtx.arc(0, 0, rx * 1.45, 0, Math.PI * 2);
    hCtx.fill();

    // 2. Deep carved inner trench
    const pitGrad = hCtx.createRadialGradient(0, 0, 0, 0, 0, rx);
    pitGrad.addColorStop(0, `rgba(12, 12, 12, ${(0.82 * depth).toFixed(2)})`);
    pitGrad.addColorStop(0.65, `rgba(32, 32, 32, ${(0.48 * depth).toFixed(2)})`);
    pitGrad.addColorStop(1, 'rgba(32, 32, 32, 0)');
    hCtx.fillStyle = pitGrad;
    hCtx.beginPath();
    hCtx.arc(0, 0, rx, 0, Math.PI * 2);
    hCtx.fill();
    hCtx.restore();

    // 3. Cool blue-gray ambient occlusion shadow inside trench + crisp white outer rim on color map
    cCtx.save();
    cCtx.translate(tx, ty);
    cCtx.scale(1, ry / rx);
    const aoRim = cCtx.createRadialGradient(0, 0, rx * 0.6, 0, 0, rx * 1.4);
    aoRim.addColorStop(0, 'rgba(255, 255, 255, 0)');
    aoRim.addColorStop(0.5, `rgba(255, 255, 255, ${(0.28 * depth).toFixed(2)})`);
    aoRim.addColorStop(1, 'rgba(255, 255, 255, 0)');
    cCtx.fillStyle = aoRim;
    cCtx.beginPath();
    cCtx.arc(0, 0, rx * 1.4, 0, Math.PI * 2);
    cCtx.fill();

    const aoPit = cCtx.createRadialGradient(0, 0, 0, 0, 0, rx);
    aoPit.addColorStop(0, `rgba(118, 146, 184, ${(0.62 * depth).toFixed(2)})`);
    aoPit.addColorStop(0.7, `rgba(148, 174, 206, ${(0.34 * depth).toFixed(2)})`);
    aoPit.addColorStop(1, 'rgba(148, 174, 206, 0)');
    cCtx.fillStyle = aoPit;
    cCtx.beginPath();
    cCtx.arc(0, 0, rx, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    chunk.dirty = true;
  }

  public updateAndRender(dt: number, cameraX: number, cameraY: number, elapsed: number): void {
    if (this.disposed || !this.renderer) return;

    const inZone1 = cameraX < STAGE5_ZONE2_START;
    this.fog.density = inZone1 ? 0.00034 : 0.00018;

    // Sync 3D camera 1:1 with 2D camera
    const camCenterX = cameraX + this.viewW * 0.5;
    this.camera.position.set(camCenterX, -cameraY, this.camDist);
    this.camera.lookAt(camCenterX, -cameraY, 0);

    // Move directional shadow light along with camera
    this.dirLight.position.set(camCenterX + 360, 760, 520);
    this.dirLight.target.position.set(camCenterX, -80, -100);
    this.dirLight.target.updateMatrixWorld();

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

    // Animate 3D Yaks + leave subtle snow impressions beneath hooves
    for (const yk of this.yaks) {
      if (Math.abs(yk.worldX - camCenterX) > this.viewW) continue;
      yk.head.rotation.z = -0.2 + Math.sin(elapsed * 1.8 + yk.phase) * 0.18;
      yk.tail.rotation.z = 0.5 + Math.sin(elapsed * 4.2 + yk.phase) * 0.2;
      yk.stepTimer += dt;
      if (yk.stepTimer >= 0.85) {
        yk.stepTimer = 0;
        this.stampSnowTrail(yk.worldX + (Math.random() - 0.5) * 16, yk.worldZ, 18, 0.48);
      }
    }

    // Subtle snow-filling recovery during heavy Zone 1 blizzard
    this.blizzardFadeAcc += dt;
    if (inZone1 && this.blizzardFadeAcc >= 0.25) {
      this.blizzardFadeAcc = 0;
      const c0 = this.snowChunks[0];
      if (c0) {
        c0.heightCtx.fillStyle = 'rgba(160, 160, 160, 0.015)';
        c0.heightCtx.fillRect(0, 0, c0.heightCanvas.width, c0.heightCanvas.height);
        c0.colorCtx.fillStyle = 'rgba(238, 246, 255, 0.015)';
        c0.colorCtx.fillRect(0, 0, c0.colorCanvas.width, c0.colorCanvas.height);
        c0.dirty = true;
      }
    }

    // Throttle texture uploads to ~20Hz max for smooth 60 FPS
    this.texUploadAcc += dt;
    if (this.texUploadAcc >= 0.05) {
      this.texUploadAcc = 0;
      for (const c of this.snowChunks) {
        if (c.dirty) {
          c.heightTex.needsUpdate = true;
          c.colorTex.needsUpdate = true;
          c.dirty = false;
        }
      }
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
    for (const c of this.snowChunks) {
      c.heightTex.dispose();
      c.colorTex.dispose();
      c.mesh.geometry.dispose();
      (c.mesh.material as THREE.Material).dispose();
    }
    this.snowChunks = [];
    this.renderer?.dispose();
    this.renderer = null;
  }
}
