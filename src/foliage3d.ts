import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { webglPixelRatio, isAppleMobile, restfulTrees } from './graphicsSettings';
import { drawSilhouetteShadow } from './sprites';
import { ensureKathmanduFlowers, getKathmanduFlowerVariants, type FlowerVariant } from './kathmanduFlowers';
import { blowTrees, CELL_BOTTOM, CELL_TOP, ensureWindTree, getWindTree, TREE_TINTS, TREE_YAWS, treeWind, TreeStudio, WindTreeBatch, type TreeKind, type WindTreeModel } from './windTree';

/**
 * Performance: bake every static mesh under `group` (not under one of the `animated` sub-groups) into ONE mesh per
 * material, in the group's local space. A 3D tree drops from ~75 draw calls to ~8 with an identical look, because
 * only root / upper / crown sway as rigid groups.
 */
function mergeStaticChildren(group: THREE.Object3D, animated: Set<THREE.Object3D>): void {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const victims: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D): void => {
    for (const c of o.children) {
      if (animated.has(c)) continue;
      if ((c as THREE.Mesh).isMesh) {
        const m = c as THREE.Mesh;
        const mat = m.material as THREE.Material;
        let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
        if (!g.attributes.normal) g.computeVertexNormals();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
        if (!byMat.has(mat)) byMat.set(mat, []);
        byMat.get(mat)!.push(g);
        victims.push(m);
      }
      walk(c);
    }
  };
  walk(group);
  if (victims.length < 2) return;
  for (const m of victims) m.parent?.remove(m);
  // drop now-empty helper groups (e.g. branch pivots)
  const prune = (o: THREE.Object3D): void => {
    for (const c of [...o.children]) {
      if (animated.has(c)) continue;
      prune(c);
      if (!(c as THREE.Mesh).isMesh && c.children.length === 0) o.remove(c);
    }
  };
  prune(group);
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    group.add(new THREE.Mesh(merged, mat));
  }
}

interface TreeNode {
  root: THREE.Group;
  upper: THREE.Group;
  crown: THREE.Group;
  worldX: number;
  baseY: number;
  phase: number;
  height: number;
}

/** one animated tree along the road (all of them drawn by one WindTreeBatch) */
interface WindTree {
  worldX: number;
  baseScreenY: number;
  height: number;
  /** half its crown's width, px */
  half: number;
  side: number;
  phase: number;
  visible: boolean;
}

/** pictures of trees in a grid on one canvas; `at(i)` = where picture i is */
export interface TreeSheet {
  canvas: HTMLCanvasElement;
  count: number;
  cols: number;
  cellW: number;
  cellH: number;
}
/** draw picture `i` of a sheet with its trunk standing at (x, y), the tree `height` px tall */
export function drawTreeCell(ctx: CanvasRenderingContext2D, sh: TreeSheet, i: number, x: number, y: number, height: number): void {
  const h = height * (CELL_TOP + CELL_BOTTOM);
  const w = (h * sh.cellW) / sh.cellH;
  ctx.drawImage(sh.canvas, (i % sh.cols) * sh.cellW, Math.floor(i / sh.cols) * sh.cellH, sh.cellW, sh.cellH, x - w / 2, y - height * CELL_TOP, w, h);
}

/** Stage 1 instanced flower (one slot in its variant's InstancedMeshes) */
interface FlowerInstance {
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  phase: number;
}
interface FlowerBatch {
  meshes: THREE.InstancedMesh[];
  items: FlowerInstance[];
}

/** pooled 2D falling leaf (drawn on the game canvas right above the foliage layer) */
interface Leaf2D {
  active: boolean;
  x: number; // world x
  y: number; // screen y
  groundY: number;
  seed: number;
  size: number;
  color: string;
  rest: number; // >0: lying on the street, counting down before fading
  fade: number;
}

/** pictures in Chitwan's painted wind loop, painted a row at a time (a phone's GPU never holds the whole sheet) */
const FILM_FRAMES = 24;
const FILM_COLS = 6;
const FILM_CELL_H = 320;
/** Chitwan's painted curb flowers and wind streaks: picture size in game px, and how much sharper they are painted */
const FLOWER_CELL = { w: 40, h: 56, foot: 4, cols: 8, sharp: 2 };
const STREAK_CELL = { w: 200, h: 120, sharp: 1.5 };
const LEAF_POOL = 20;
const LEAF_COLORS = ['#5E8C31', '#7BA03F', '#C89B3C', '#B5651D'];

interface FlowerNode {
  root: THREE.Group;
  stem: THREE.Group;
  worldX: number;
  phase: number;
}

interface FallingLeaf {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  groundY: number;
}

interface WindWakerStreak {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  life: number;
  maxLife: number;
  scale: number;
}

/**
 * Real Three.js 3D WebGL foliage & Zelda: Wind Waker style wind engine.
 * Renders real 3D trees, 3D flowers, sparse drifting leaves, and curling 3D wind
 * ribbons on a transparent WebGL canvas composited into the 2.5D game world.
 */
export class Foliage3DEngine {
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
  private trees: TreeNode[] = [];
  private windTrees: WindTree[] = [];
  private batch: WindTreeBatch | null = null;
  /** one still picture of each side of the tree: its shadow on the street */
  private sides: HTMLCanvasElement[] = [];
  /** Stage 2-2: live pictures of a few trees, for its 2D scenery */
  private live: { studio: TreeStudio; sheet: TreeSheet; trees: Array<{ yaw: number; phase: number; tint: THREE.Color }> } | null = null;
  /** Chitwan's background trees: the whole wind loop painted once, no polygons at all afterwards */
  private film: TreeSheet | null = null;
  /** ... and its flowers and wind streaks: with these three, the 3D layer rests for the whole stage */
  private paintedFlowers: HTMLCanvasElement | null = null;
  private paintedStreaks: HTMLCanvasElement | null = null;
  /** screen y of the ground at a world x, where the road isn't level (Chitwan's slope) */
  public groundAt: ((worldX: number) => number) | null = null;
  private flowerBatches: FlowerBatch[] = [];
  private flowerTmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'ZXY'), p: new THREE.Vector3(), s: new THREE.Vector3() };
  private leafPool: Leaf2D[] = Array.from({ length: LEAF_POOL }, () => ({ active: false, x: 0, y: 0, groundY: 0, seed: 0, size: 5, color: LEAF_COLORS[0], rest: 0, fade: 1 }));
  private leaf2dTimer = 0;
  private flowers: FlowerNode[] = [];
  private leaves: FallingLeaf[] = [];
  private streaks: WindWakerStreak[] = [];
  private leafSpawnTimer = 0;
  private streakSpawnTimer = 0;
  private activeStage: 1 | 2 | 3 | 4 | 5 = 1;
  private viewW = 1280;
  private viewH = 720;
  private laneTop = 435;
  private laneBottom = 685;
  private camDist = 1175;
  private elapsed = 0;
  /** smoothed wind (0.3 breeze .. ~1.5 thunder gust) so weather changes ease in */
  private wind = 0.3;

  // Shared geometries & materials for leaves / wind streaks
  private leafGeo: THREE.ShapeGeometry;
  private leafMaterials: THREE.MeshStandardMaterial[];
  private streakGeos: THREE.TubeGeometry[];
  /** wind streak materials waiting for their next streak */
  private streakMats: THREE.MeshBasicMaterial[] = [];

  constructor() {
    this.canvas = document.createElement('canvas');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 20, 4500);

    this.ambLight = new THREE.AmbientLight(0xfff1d6, 1.15);
    this.scene.add(this.ambLight);
    this.dirLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    this.dirLight.position.set(320, 620, 520);
    this.scene.add(this.dirLight);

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

    // Build shared diamond/almond leaf shape
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(4.5, 4, 0, 11);
    leafShape.quadraticCurveTo(-4.5, 4, 0, 0);
    this.leafGeo = new THREE.ShapeGeometry(leafShape, 4);
    this.leafMaterials = [0x4ade80, 0x22c55e, 0xa3e635, 0xfacc15].map(
      (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, side: THREE.DoubleSide })
    );

    // Build 2 Zelda Wind Waker curling ribbon tube shapes
    this.streakGeos = [this.buildWindWakerTube(1), this.buildWindWakerTube(-1)];
  }

  private buildWindWakerTube(curlDir: 1 | -1): THREE.TubeGeometry {
    const pts: THREE.Vector3[] = [];
    const len = 150;
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      if (t < 0.65) {
        const u = t / 0.65;
        pts.push(new THREE.Vector3(u * len - len * 0.4, Math.sin(u * Math.PI) * 14 * curlDir, Math.sin(u * 3) * 8));
      } else {
        // Classic Wind Waker tight spiral curl at the tip
        const u = (t - 0.65) / 0.35;
        const a = u * Math.PI * 2.1 * curlDir;
        const r = 18 * (1 - u * 0.65);
        pts.push(new THREE.Vector3(len * 0.6 + Math.sin(a) * r, (14 + r - Math.cos(a) * r) * curlDir, u * 10));
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 32, 2.2, 5, false);
  }

  public applyGraphicsSettings(): void {
    if (!this.renderer || this.film) return; // (painted: nothing left to render)
    this.renderer.setPixelRatio(webglPixelRatio());
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.rested = true; // the canvas is empty now
  }

  public resize(viewW: number, viewH: number, laneTop: number, laneBottom: number): void {
    const changed =
      this.viewW !== viewW || this.viewH !== viewH || this.laneTop !== laneTop || this.laneBottom !== laneBottom;
    this.viewW = viewW;
    this.viewH = viewH;
    this.laneTop = laneTop;
    this.laneBottom = laneBottom;

    const fovRad = THREE.MathUtils.degToRad(34);
    this.camDist = viewH / 2 / Math.tan(fovRad / 2);
    this.camera.aspect = viewW / viewH;
    this.camera.updateProjectionMatrix();

    if (this.renderer && !(this.film && !changed)) {
      this.renderer.setPixelRatio(webglPixelRatio());
      this.renderer.setSize(viewW, viewH, false);
      this.rested = true; // the canvas is empty now
    }
    if (changed && this.activeStage !== 5) {
      this.buildStageFoliage(this.activeStage);
    }
  }

  public configureStage(stage: 1 | 2 | 3 | 4 | 5): void {
    this.activeStage = stage;
    this.buildStageFoliage(stage);
    // wipe the last frame so a stage without foliage never shows the previous stage's trees
    if (this.renderer) {
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, true, true);
    }
  }

  private clearAll(): void {
    for (const t of this.trees) this.scene.remove(t.root);
    this.batch?.dispose();
    this.batch = null;
    this.live?.studio.dispose();
    this.live = null;
    if (this.film && this.renderer) {
      this.renderer.setPixelRatio(webglPixelRatio()); // (Chitwan had switched this layer off)
      this.renderer.setSize(this.viewW, this.viewH, false);
      this.rested = true; // the canvas is empty now
    }
    this.film = null;
    this.paintedFlowers = null;
    this.windTrees = [];
    for (const l of this.leafPool) l.active = false;
    for (const f of this.flowers) this.scene.remove(f.root);
    for (const fb of this.flowerBatches) for (const m of fb.meshes) {
      this.scene.remove(m);
      m.dispose();
    }
    this.flowerBatches = [];
    for (const l of this.leaves) this.scene.remove(l.mesh);
    for (const s of this.streaks) {
      this.scene.remove(s.mesh);
      this.streakMats.push(s.material);
    }
    this.trees = [];
    this.flowers = [];
    this.leaves = [];
    this.streaks = [];
  }

  private toThreeY(screenY: number): number {
    return this.viewH / 2 - screenY;
  }

  private buildStageFoliage(stage: 1 | 2 | 3 | 4 | 5): void {
    this.clearAll();
    if (stage === 5) return; // Stage 5 has no 3D trees/flowers (Stage 3: street section only)

    // Lighting matched per stage atmosphere
    if (stage === 2 || stage === 3) {
      // Pokhara night: cool moonlight, but bright enough that the trees read as green next to the lit street
      // (the old slate 0x94a3b8 @ 1.0 / 0xcbd5e1 @ 1.15 left the canopies almost black)
      this.ambLight.color.setHex(0xdbe4ff);
      this.ambLight.intensity = 1.55;
      this.dirLight.color.setHex(0xe8edff);
      this.dirLight.intensity = 1.6;
    } else if (stage === 4) {
      this.ambLight.color.setHex(0xfef3c7);
      this.ambLight.intensity = 1.3;
      this.dirLight.color.setHex(0xfffbeb);
      this.dirLight.intensity = 1.75;
    } else {
      this.ambLight.color.setHex(0xfde68a);
      this.ambLight.intensity = 1.2;
      this.dirLight.color.setHex(0xfef08a);
      this.dirLight.intensity = 1.45;
    }

    // Sparse, hand-picked scenic world X positions so a few 3D trees & flowers frame the street
    const treePositions =
      stage === 1
        ? [620, 1740, 2940, 4240, 5660, 7120, 7840]
        : stage === 2
          ? [520, 1620, 2860, 4120, 5580, 6940, 7720] // (none in the Vickey arena: it would hide the pillars)
          : stage === 3
            ? [300, 1240, 1820]
            : [560, 2100, 3950, 5850, 8150, 10600, 12950, 15200, 17850, 20200];

    const flowerPositions =
      stage === 1
        ? [380, 960, 1500, 2240, 3380, 4560, 5980, 6780, 7540]
        : stage === 2
          ? [410, 1140, 1980, 2990, 3840, 4920, 6120, 7420]
          : stage === 3
            ? [120, 640, 1460]
            : [420, 1280, 2650, 3600, 4920, 6720, 7950, 9600, 11400, 13450, 14950];

    const leafPalette =
      stage === 2
        ? [0x15803d, 0x166534, 0x0f766e]
        : stage === 4
          ? [0x22c55e, 0x16a34a, 0x65a30d]
          : [0x16a34a, 0x22c55e, 0x4d7c0f];

    // Chitwan's flowers first: they are painted together with its trees (at once, when the tree is loaded already)
    if (stage === 4) this.buildProceduralFlowers(flowerPositions);

    // the animated tree (the built-in ones only if its model cannot load)
    const kind: TreeKind = stage === 4 ? 'chitwan' : 'street';
    const ready = getWindTree(kind);
    if (ready) this.buildWindTrees(treePositions, ready, kind);
    else
      void ensureWindTree(kind).then((m) => {
        if (this.activeStage !== stage || this.windTrees.length > 0 || this.trees.length > 0) return;
        if (m) this.buildWindTrees(treePositions, m, kind);
        else this.buildProceduralTrees(treePositions, leafPalette);
      });

    const kathmanduSet = stage === 1 || stage === 2 || stage === 3;
    if (kathmanduSet) {
      // the colourful Kathmandu flower set, same curb clusters as before
      const ready = getKathmanduFlowerVariants();
      if (ready) this.buildFlowerSet(flowerPositions, ready);
      else
        void ensureKathmanduFlowers().then((list) => {
          if (this.activeStage !== stage || this.flowerBatches.length > 0) return;
          if (list) this.buildFlowerSet(flowerPositions, list);
          else this.buildProceduralFlowers(flowerPositions);
        });
      return;
    }
  }

  /** Curb clusters of 3-4 flowers; every flower of one variant is drawn by one InstancedMesh per material. */
  private buildFlowerSet(flowerPositions: number[], list: FlowerVariant[]): void {
    const items: FlowerInstance[][] = list.map(() => []);
    for (let i = 0; i < flowerPositions.length; i++) {
      const wx = flowerPositions[i];
      const clusterCount = 3 + (i % 2);
      for (let c = 0; c < clusterCount; c++) {
        const fx = wx + (c - 1.5) * 18 + Math.sin(i + c) * 5;
        const fy = this.laneTop + 4 + (c % 2) * 8;
        const v = (i * 2 + c) % list.length; // neighbours always differ in colour
        items[v].push({
          x: fx,
          y: this.toThreeY(fy),
          z: 10 - (c % 2) * 4,
          size: 48 + ((i * 7 + c * 5) % 4) * 5, // ~48-63 px tall: thin stems, blooms readable at street scale
          yaw: ((i * 3 + c * 5) % 7) * 0.9,
          phase: i * 0.9 + c * 1.4,
        });
      }
    }
    for (let v = 0; v < list.length; v++) {
      if (items[v].length === 0) continue;
      const meshes = list[v].parts.map((p) => {
        const im = new THREE.InstancedMesh(p.geometry, p.material, items[v].length);
        im.frustumCulled = false; // instances span the whole street; per-flower culling happens in the update
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(im);
        return im;
      });
      this.flowerBatches.push({ meshes, items: items[v] });
    }
  }

  private buildProceduralFlowers(flowerPositions: number[]): void {
    const flowerColors = [0xf97316, 0xfacc15, 0xec4899, 0xef4444, 0xa855f7];
    for (let i = 0; i < flowerPositions.length; i++) {
      const wx = flowerPositions[i];
      // Cluster of 3-4 3D flowers along the curb & upper street edge
      const clusterCount = 3 + (i % 2);
      for (let c = 0; c < clusterCount; c++) {
        const fx = wx + (c - 1.5) * 18 + Math.sin(i + c) * 5;
        const fy = this.laneTop + 4 + (c % 2) * 8;
        const fl = this.create3DFlower(fx, fy, flowerColors[(i + c) % flowerColors.length], i * 0.9 + c * 1.4);
        this.flowers.push(fl);
        this.scene.add(fl.root);
      }
    }
  }

  private screenX(worldX: number, cameraX: number): number {
    return this.viewW / 2 + (worldX - (cameraX + this.viewW / 2)) * (this.camDist / (this.camDist + 16));
  }

  /** 12-20 leaves alive while a tree is on screen; fixed pool, no allocation; frozen while no tree is in view. */
  private updateLeaves2D(dt: number, cameraX: number, anyVisible: boolean, windDir = 1): void {
    let alive = 0;
    for (const l of this.leafPool) if (l.active) alive++;
    if (!anyVisible && alive === 0) return;
    const target = Math.round((12 + 4 + 4 * Math.sin(this.elapsed * 0.3)) * (0.8 + this.wind * 0.7)); // 12..20 in a breeze, ~2x in a storm
    this.leaf2dTimer -= dt;
    if (anyVisible && alive < target && this.leaf2dTimer <= 0) {
      this.leaf2dTimer = (0.12 + Math.random() * 0.18) / (0.7 + this.wind);
      const vis = this.windTrees.filter((b) => b.visible);
      const free = this.leafPool.find((l) => !l.active);
      if (vis.length && free) {
        const b = vis[Math.floor(Math.random() * vis.length)];
        const sc = this.camDist / (this.camDist + 16);
        // spawn inside the canopy box: top ~95 % .. ~40 % of the tree height, across ~70 % of its width
        free.active = true;
        free.x = b.worldX + (Math.random() - 0.5) * b.half * 1.4;
        free.y = b.baseScreenY - b.height * sc * (0.4 + Math.random() * 0.55);
        free.groundY = this.laneTop + 6 + Math.random() * Math.max(30, (this.laneBottom - this.laneTop) * 0.55);
        free.seed = Math.random() * 6.283;
        free.size = 4 + Math.random() * 3;
        free.color = LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)];
        free.rest = 0;
        free.fade = 1;
      }
    }
    for (const l of this.leafPool) {
      if (!l.active) continue;
      if (l.y >= l.groundY) {
        // settled on the street: lie still briefly, then fade out
        if (l.rest <= 0) l.rest = 0.7 + Math.random() * 0.8;
        l.rest -= dt;
        if (l.rest <= 0) {
          l.fade -= dt * 2.2;
          if (l.fade <= 0) l.active = false;
        }
        continue;
      }
      const vy = 18 + ((l.seed * 1000) % 14); // 18..32 px/s
      l.x += Math.sin(this.elapsed * 2.2 + l.seed) * 28 * dt; // wide pendulum sway
      l.x += windDir * Math.max(0, this.wind - 0.3) * 150 * dt; // blown sideways in strong wind
      l.y = Math.min(l.groundY, l.y + vy * dt);
      if (l.x < cameraX - 400 || l.x > cameraX + this.viewW + 400) l.active = false;
    }
  }

  /** Draw the pooled leaves onto the game canvas (right after the foliage layer is composited). */
  public drawLeaves2D(ctx: CanvasRenderingContext2D, cameraX: number): void {
    if (this.windTrees.length === 0) return;
    for (const l of this.leafPool) {
      if (!l.active) continue;
      const x = this.screenX(l.x, cameraX);
      if (x < -20 || x > this.viewW + 20) continue;
      const landed = l.y >= l.groundY;
      const flip = landed ? 0.55 : Math.cos(this.elapsed * 5 + l.seed); // 3D-like flutter: the leaf turns edge-on and back
      const rot = landed ? l.seed : Math.sin(this.elapsed * 2.2 + l.seed) * 0.9 + l.seed;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, l.fade)) * (0.75 + 0.25 * Math.abs(flip));
      ctx.translate(x, l.y);
      ctx.rotate(rot);
      ctx.scale(Math.max(0.12, Math.abs(flip)), 1);
      ctx.fillStyle = l.color;
      const r = l.size;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.62, 0, 0, r);
      ctx.quadraticCurveTo(-r * 0.62, 0, 0, -r);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40, 30, 10, 0.35)'; // midrib
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.8);
      ctx.lineTo(0, r * 0.8);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Real-time ground shadows (ground-decal pass): the tree's own canopy silhouette projected onto the street with the
   * same sun / street-lamp projection as the heroes (soft penumbra, leans away from the nearest light), swaying with
   * the tree, plus a dark oval contact shadow at the trunk.
   */
  public drawTreeContactShadows(ctx: CanvasRenderingContext2D, cameraX: number): void {
    const sc = this.camDist / (this.camDist + 16);
    for (const b of this.windTrees) {
      if (!b.visible) continue;
      const x = this.screenX(b.worldX, cameraX);
      const img = this.sides[b.side];
      if (img) {
        const drawH = b.height * sc * (CELL_TOP + CELL_BOTTOM);
        // the shadow sways along: sheared by what the wind moves the crown
        const shear = (treeWind.uWindDir.value * treeWind.uWind.value * (0.035 + 0.02 * Math.sin(this.elapsed * 1.6 + b.phase * 6.283))) / 0.28;
        ctx.save();
        ctx.translate(x, b.baseScreenY);
        ctx.transform(1, 0, -shear, 1, 0, 0);
        ctx.translate(-x, -b.baseScreenY);
        drawSilhouetteShadow(ctx, img, x, b.baseScreenY, (drawH * img.width) / img.height, drawH, {
          facing: 1,
          baseAlpha: 0.46,
          scaleY: -0.28,
          skewX: -0.36,
          footPadPx: b.height * sc * CELL_BOTTOM,
        });
        ctx.restore();
      }
      const rx = Math.max(22, b.half * 0.2);
      ctx.save();
      const g = ctx.createRadialGradient(x, b.baseScreenY, 2, x, b.baseScreenY, rx);
      g.addColorStop(0, 'rgba(8, 8, 10, 0.42)');
      g.addColorStop(1, 'rgba(8, 8, 10, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, b.baseScreenY + 1, rx, rx * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private buildProceduralTrees(treePositions: number[], leafPalette: number[]): void {
    for (let i = 0; i < treePositions.length; i++) {
      const wx = treePositions[i];
      const h = 155 + (i % 3) * 28;
      // Place trunk base on the upper street edge right below the sidewalk curb
      const tree = this.create3DTree(wx, this.laneTop + 14, h, leafPalette[i % leafPalette.length], i * 1.37);
      this.trees.push(tree);
      this.scene.add(tree.root);
    }
  }

  private buildWindTrees(treePositions: number[], m: WindTreeModel, kind: TreeKind): void {
    const base = kind === 'chitwan' ? 290 : 335;
    this.windTrees = treePositions.map((x, i) => {
      const height = base + ((i * 37) % 3) * 32; // towering over the heroes (~180 px)
      return { worldX: x, baseScreenY: this.laneTop + 14, height, half: height * m.crown, side: i % 4, phase: (i * 0.382) % 1, visible: false };
    });
    const r = this.renderer;
    if (!r) return;
    if (kind === 'chitwan') {
      this.paintChitwan(r, m);
      return;
    }
    this.batch = new WindTreeBatch(m, treePositions.length);
    this.scene.add(...this.batch.meshes);
    const light = { sky: 0xffffff, sun: 0xffffff, amb: 1.4, key: 1.6 };
    const w0 = treeWind.uWind.value;
    const l0 = treeWind.uLoop.value;
    const t0 = treeWind.uWindT.value;
    treeWind.uWind.value = 0.4;
    treeWind.uLoop.value = treeWind.uWindT.value = 0;
    const yaws = TREE_YAWS[kind];
    const four = new TreeStudio(m, 4, light);
    const sh = this.paint(four, 4, 200, yaws.map((yaw) => ({ yaw, phase: 0, tint: TREE_TINTS[0] })), 1);
    this.sides = yaws.map((_, i) => {
      const c = document.createElement('canvas');
      c.width = Math.floor(sh.cellW);
      c.height = Math.floor(sh.cellH);
      c.getContext('2d')?.drawImage(sh.canvas, i * sh.cellW, 0, sh.cellW, sh.cellH, 0, 0, c.width, c.height);
      return c;
    });
    four.dispose();
    treeWind.uWind.value = w0;
    treeWind.uLoop.value = l0;
    treeWind.uWindT.value = t0;
    r.setPixelRatio(webglPixelRatio());
    r.setSize(this.viewW, this.viewH, false);
  }

  /**
   * Chitwan has so much 3D on screen that its roadside costs no polygons at all while playing: the trees' wind loop,
   * the curb flowers and the wind streaks are painted once, then only pictures are drawn and this 3D layer rests.
   */
  private paintChitwan(r: THREE.WebGLRenderer, m: WindTreeModel): void {
    const saved = [treeWind.uWind.value, treeWind.uLoop.value, treeWind.uWindT.value];
    treeWind.uWind.value = 0.4;
    treeWind.uLoop.value = treeWind.uWindT.value = 0;
    const st = new TreeStudio(m, FILM_COLS, { sky: 0xfef3c7, sun: 0xfffbeb, amb: 1.2, key: 1.7 });
    const film = document.createElement('canvas');
    let sheet: TreeSheet | null = null;
    for (let i = 0; i < FILM_FRAMES; i += FILM_COLS) {
      const row = this.paint(st, FILM_COLS, FILM_CELL_H, Array.from({ length: FILM_COLS }, (_, k) => ({ yaw: TREE_YAWS.chitwan[0], phase: (i + k) / FILM_FRAMES, tint: TREE_TINTS[3] })), 1);
      if (!sheet) {
        film.width = row.canvas.width;
        film.height = (row.canvas.height * FILM_FRAMES) / FILM_COLS;
        sheet = { ...row, canvas: film, count: FILM_FRAMES };
      }
      film.getContext('2d')?.drawImage(row.canvas, 0, (i / FILM_COLS) * row.cellH);
    }
    st.dispose();
    [treeWind.uWind.value, treeWind.uLoop.value, treeWind.uWindT.value] = saved;

    const F = FLOWER_CELL;
    const scene = new THREE.Scene();
    scene.add(this.ambLight.clone(), this.dirLight.clone());
    const rows = Math.ceil(this.flowers.length / F.cols);
    this.flowers.forEach((fl, i) => {
      this.scene.remove(fl.root);
      const g = new THREE.Group();
      g.position.set(((i % F.cols) + 0.5) * F.w, -(Math.floor(i / F.cols) + 1) * F.h + F.foot, 0);
      fl.stem.rotation.set(0, 0, 0);
      g.add(fl.stem);
      scene.add(g);
    });
    this.paintedFlowers = this.snap(r, scene, F.cols * F.w, rows * F.h, F.sharp);
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });

    if (!this.paintedStreaks) {
      const S = STREAK_CELL;
      const sky = new THREE.Scene();
      const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.streakGeos.forEach((g, i) => {
        const q = new THREE.Mesh(g, white);
        q.position.set((i + 0.4) * S.w, -S.h / 2, 0);
        sky.add(q);
      });
      this.paintedStreaks = this.snap(r, sky, S.w * this.streakGeos.length, S.h, S.sharp);
      white.dispose();
    }

    // the GPU can have its memory back: the pictures are all this stage needs
    for (const p of m.parts) {
      p.geometry.dispose();
      (p.material as THREE.MeshLambertMaterial).map?.dispose();
    }
    r.setPixelRatio(1);
    r.setSize(2, 2, false);
    this.film = sheet;
  }

  /** one picture of a flat little scene (x to the right, y down from 0) */
  private snap(r: THREE.WebGLRenderer, scene: THREE.Scene, w: number, h: number, sharp: number): HTMLCanvasElement {
    r.setPixelRatio(1);
    r.setSize(w * sharp, h * sharp, false);
    const cam = new THREE.OrthographicCamera(0, w, 0, -h, 0.1, 2000);
    cam.position.z = 1000;
    r.render(scene, cam);
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    c.getContext('2d')?.drawImage(this.canvas, 0, 0);
    return c;
  }

  /** put the roadside plants and the wind streaks on the game canvas */
  public drawLayer(ctx: CanvasRenderingContext2D, cameraX: number): void {
    if (!this.film) {
      // (a picture from the frame before moves along with the street)
      ctx.drawImage(this.canvas, this.shownCamX - cameraX, 0, this.viewW, this.viewH);
      return;
    }
    const mid = this.viewW / 2;
    const sc = this.camDist / (this.camDist + 16);
    const wind = treeWind.uWind.value;
    ctx.save();
    for (let i = 0; i < this.windTrees.length; i++) {
      const b = this.windTrees[i];
      if (!b.visible) continue;
      const at = ((treeWind.uLoop.value + b.phase) % 1) * FILM_FRAMES;
      const f = Math.floor(at) % FILM_FRAMES;
      // the crown leans and rocks with the weather (the breeze itself is in the pictures)
      const lean = treeWind.uWindDir.value * (wind * (0.035 + 0.02 * Math.sin(this.elapsed * 1.6 + b.phase * 6.283)) - 0.012);
      ctx.save();
      ctx.transform(1, 0, -lean, 1, this.screenX(b.worldX, cameraX), b.baseScreenY);
      if (i % 2) ctx.scale(-1, 1);
      drawTreeCell(ctx, this.film, f, 0, 0, b.height * sc);
      // the next picture fades in over it: these trees are big, and would be seen to tick
      ctx.globalAlpha = at - Math.floor(at);
      drawTreeCell(ctx, this.film, (f + 1) % FILM_FRAMES, 0, 0, b.height * sc);
      ctx.restore();
    }
    if (this.paintedFlowers) {
      const F = FLOWER_CELL;
      this.flowers.forEach((fl, i) => {
        if (!fl.root.visible) return;
        const drop = this.viewH / 2 - fl.root.position.y - this.laneTop;
        const y = (this.groundAt ? this.groundAt(fl.worldX) : this.laneTop) + drop;
        ctx.save();
        ctx.translate(fl.worldX - cameraX, y);
        ctx.rotate(-fl.stem.rotation.z);
        ctx.drawImage(this.paintedFlowers!, (i % F.cols) * F.w * F.sharp, Math.floor(i / F.cols) * F.h * F.sharp, F.w * F.sharp, F.h * F.sharp, -F.w / 2, F.foot - F.h, F.w, F.h);
        ctx.restore();
      });
    }
    if (this.paintedStreaks) {
      const S = STREAK_CELL;
      for (const st of this.streaks) {
        const p = st.mesh.position;
        const k = this.camDist / (this.camDist - p.z);
        const i = this.streakGeos.indexOf(st.mesh.geometry as THREE.TubeGeometry);
        ctx.save();
        ctx.globalAlpha = Math.max(0, st.material.opacity);
        ctx.translate(mid + (p.x - cameraX - mid) * k, this.viewH / 2 - p.y * k);
        ctx.scale(st.mesh.scale.x * k, st.mesh.scale.y * k);
        ctx.drawImage(this.paintedStreaks, i * S.w * S.sharp, 0, S.w * S.sharp, S.h * S.sharp, -0.4 * S.w, -S.h / 2, S.w, S.h);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /** a grid of tree pictures on this engine's own canvas (use it in the same frame) */
  private paint(studio: TreeStudio, cols: number, cellH: number, trees: Array<{ yaw: number; phase: number; tint: THREE.Color }>, ratio: number): TreeSheet {
    const r = this.renderer!;
    const ch = Math.round(cellH * ratio);
    const cw = Math.round(ch * studio.cellAspect);
    const W = cw * cols;
    const H = ch * Math.ceil(trees.length / cols);
    if (this.canvas.width !== W || this.canvas.height !== H) {
      r.setPixelRatio(1);
      r.setSize(W, H, false);
    }
    studio.shoot(r, cols, trees);
    return { canvas: this.canvas, count: trees.length, cols, cellW: cw, cellH: ch };
  }

  /** Stage 2-2 (its street has no use for this canvas meanwhile): four live trees, the last two darker for the back row */
  public liveSheet(dt: number, treePx: number): TreeSheet | null {
    const m = getWindTree('street');
    if (!this.renderer || !m || this.isContextLost()) return null;
    if (!this.live) {
      const back = new THREE.Color(0.36, 0.52, 0.4);
      this.live = {
        studio: new TreeStudio(m, 4, { sky: 0xb9ccff, sun: 0xdce6ff, amb: 0.95, key: 1.25 }),
        sheet: { canvas: this.canvas, count: 4, cols: 2, cellW: 1, cellH: 1 },
        trees: TREE_YAWS.street.map((yaw, i) => ({ yaw, phase: i * 0.29, tint: i < 2 ? new THREE.Color(0.8, 1.1, 0.6) : back })),
      };
    }
    this.wind += (1.05 - this.wind) * Math.min(1, dt * 1.6);
    blowTrees(dt, this.wind, -1);
    this.live.sheet = this.paint(this.live.studio, 2, Math.min(560, Math.max(200, treePx)), this.live.trees, 1);
    return this.live.sheet;
  }

  /** Chitwan's background tree number `n` at (x, y): false while the film isn't there */
  public drawFilmTree(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, n: number): boolean {
    if (!this.film) return false;
    const at = ((((this.elapsed * 0.3 + n * 0.37) % 1) + 1) % 1) * FILM_FRAMES;
    ctx.save();
    ctx.translate(x, y);
    if (n % 4 === 0) ctx.scale(-1, 1);
    ctx.rotate(Math.sin(this.elapsed * 0.9 + n) * 0.008);
    drawTreeCell(ctx, this.film, Math.floor(at) % FILM_FRAMES, 0, 0, height);
    ctx.restore();
    return true;
  }

  private create3DTree(worldX: number, screenY: number, height: number, leafColor: number, phase: number): TreeNode {
    const root = new THREE.Group();
    const baseY = this.toThreeY(screenY);
    root.position.set(worldX, baseY, -16);

    // Subtle ground contact shadow disc on the asphalt
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(28, 16),
      new THREE.MeshBasicMaterial({ color: 0x09090b, transparent: true, opacity: 0.36, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2 + 0.18;
    shadow.scale.set(1.3, 0.48, 1);
    shadow.position.y = 1;
    root.add(shadow);

    const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
    const darkBarkMat = new THREE.MeshStandardMaterial({ color: 0x3e2412, roughness: 0.95 });

    // Flared 3D surface roots gripping the ground
    for (let r = 0; r < 4; r++) {
      const a = (r / 4) * Math.PI * 2 + 0.4;
      const rootLimb = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 5.4, 22, 6), darkBarkMat);
      rootLimb.position.set(Math.cos(a) * 10, 4, Math.sin(a) * 6);
      rootLimb.rotation.z = -Math.cos(a) * 1.15;
      rootLimb.rotation.x = Math.sin(a) * 0.85;
      root.add(rootLimb);
    }

    const lowerH = height * 0.36;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(8, 13.5, lowerH, 10), barkMat);
    trunk.position.y = lowerH / 2;
    root.add(trunk);

    // Upper bending trunk + forked limbs
    const upper = new THREE.Group();
    upper.position.y = lowerH;
    root.add(upper);

    const upperH = height * 0.32;
    const upperTrunk = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 8.2, upperH, 9), barkMat);
    upperTrunk.position.y = upperH / 2;
    upper.add(upperTrunk);

    // Primary & secondary 3D branches extending visibly outward
    const branchSpecs = [
      { dir: -1, y: upperH * 0.38, len: height * 0.27, angZ: 0.72, angY: 0.35 },
      { dir: 1, y: upperH * 0.46, len: height * 0.28, angZ: -0.68, angY: -0.3 },
      { dir: -1, y: upperH * 0.78, len: height * 0.22, angZ: 0.54, angY: -0.45 },
      { dir: 1, y: upperH * 0.84, len: height * 0.21, angZ: -0.5, angY: 0.45 },
    ];
    for (const b of branchSpecs) {
      const bGrp = new THREE.Group();
      bGrp.position.set(0, b.y, 0);
      bGrp.rotation.y = b.angY;
      bGrp.rotation.z = b.angZ;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 4.6, b.len, 7), barkMat);
      limb.position.y = b.len / 2;
      bGrp.add(limb);

      // Forked twig off each main branch
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, b.len * 0.55, 6), darkBarkMat);
      twig.position.set(b.dir * 8, b.len * 0.72, 4);
      twig.rotation.z = -b.dir * 0.55;
      bGrp.add(twig);
      upper.add(bGrp);
    }

    // Detailed multi-layered 3D foliage crown: inner leaf clusters + 50 outer leaf sprigs
    const crown = new THREE.Group();
    crown.position.y = upperH * 0.92;
    upper.add(crown);

    const baseCol = new THREE.Color(leafColor);
    const mats = [
      new THREE.MeshStandardMaterial({ color: baseCol.clone().multiplyScalar(0.75), roughness: 0.82, flatShading: true, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: baseCol, roughness: 0.78, flatShading: true, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: baseCol.clone().lerp(new THREE.Color(0xbef264), 0.28), roughness: 0.74, flatShading: true, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: baseCol.clone().lerp(new THREE.Color(0xfef08a), 0.18), roughness: 0.72, flatShading: true, side: THREE.DoubleSide }),
    ];

    const puffs = [
      { x: 0, y: 18, z: 0, r: height * 0.19, m: 1 },
      { x: -24, y: 6, z: 10, r: height * 0.15, m: 0 },
      { x: 25, y: 8, z: -8, r: height * 0.155, m: 2 },
      { x: -12, y: 30, z: -10, r: height * 0.145, m: 2 },
      { x: 14, y: 26, z: 12, r: height * 0.14, m: 1 },
      { x: -32, y: -4, z: -6, r: height * 0.12, m: 0 },
      { x: 32, y: -2, z: 8, r: height * 0.125, m: 1 },
    ];
    for (const p of puffs) {
      const geo = new THREE.IcosahedronGeometry(p.r, 1);
      const mesh = new THREE.Mesh(geo, mats[p.m]);
      mesh.position.set(p.x, p.y, p.z);
      mesh.scale.set(1.1, 0.85, 1.0);
      mesh.rotation.set(phase, p.x * 0.08, 0);
      crown.add(mesh);
    }

    // Individual protruding 3D leaf sprigs around the outer canopy for crisp leaf silhouette
    const sprigShape = new THREE.Shape();
    sprigShape.moveTo(0, 0);
    sprigShape.quadraticCurveTo(6, 7, 0, 17);
    sprigShape.quadraticCurveTo(-6, 7, 0, 0);
    const sprigGeo = new THREE.ShapeGeometry(sprigShape, 4);
    for (let s = 0; s < 54; s++) {
      const phi = Math.acos(1 - (2 * (s + 0.5)) / 54);
      const theta = Math.PI * (1 + Math.sqrt(5)) * s + phase;
      const rad = height * (0.21 + ((s * 17) % 10) * 0.008);
      const lx = Math.sin(phi) * Math.cos(theta) * rad * 1.2;
      const ly = 14 + Math.cos(phi) * rad * 0.85;
      const lz = Math.sin(phi) * Math.sin(theta) * rad * 0.9;
      const leaf = new THREE.Mesh(sprigGeo, mats[(s + 1) % mats.length]);
      leaf.position.set(lx, ly, lz);
      leaf.rotation.set(Math.sin(theta) * 0.7, theta, Math.cos(phi) * 0.8);
      leaf.scale.setScalar(0.95 + (s % 3) * 0.25);
      crown.add(leaf);
    }

    const animated = new Set<THREE.Object3D>([upper, crown]);
    mergeStaticChildren(crown, animated);
    mergeStaticChildren(upper, animated);
    mergeStaticChildren(root, animated);
    return { root, upper, crown, worldX, baseY, phase, height };
  }

  private create3DFlower(worldX: number, screenY: number, petalColor: number, phase: number): FlowerNode {
    const root = new THREE.Group();
    root.position.set(worldX, this.toThreeY(screenY), 10);

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
    const stem = new THREE.Group();
    root.add(stem);

    const h = 22 + (Math.abs(Math.sin(phase)) * 12);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, h, 5), stemMat);
    stalk.position.y = h / 2;
    stem.add(stalk);

    // Pair of basal 3D leaves
    for (const s of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(3.2, 9, 4), stemMat);
      leaf.position.set(s * 4.5, h * 0.38, 0);
      leaf.rotation.z = -s * 1.05;
      stem.add(leaf);
    }

    // Flower head (golden center + 5 3D tilted petals)
    const head = new THREE.Group();
    head.position.y = h;
    head.rotation.x = 0.35;
    stem.add(head);

    const center = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 7, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
    );
    head.add(center);

    const petalMat = new THREE.MeshStandardMaterial({ color: petalColor, roughness: 0.55, side: THREE.DoubleSide });
    const petalGeo = new THREE.CircleGeometry(4.2, 6);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.position.set(Math.cos(a) * 5.2, 0.5, Math.sin(a) * 5.2);
      petal.rotation.x = -Math.PI / 2 + 0.38;
      petal.rotation.z = a;
      head.add(petal);
    }

    mergeStaticChildren(stem, new Set([stem]));
    return { root, stem, worldX, phase };
  }

  private spawnLeafFromTree(tree: TreeNode, windDir: number, windStrength: number): void {
    const mat = this.leafMaterials[Math.floor(Math.random() * this.leafMaterials.length)];
    const mesh = new THREE.Mesh(this.leafGeo, mat);
    const scale = 0.85 + Math.random() * 0.55;
    mesh.scale.setScalar(scale);
    mesh.position.set(
      tree.worldX + (Math.random() - 0.5) * 44,
      tree.baseY + tree.height * (0.68 + Math.random() * 0.28),
      (Math.random() - 0.5) * 28
    );
    this.scene.add(mesh);
    this.leaves.push({
      mesh,
      vx: windDir * (35 + windStrength * 110 + Math.random() * 35),
      vy: -(24 + Math.random() * 24),
      vz: (Math.random() - 0.5) * 22,
      rx: (Math.random() - 0.5) * 5,
      ry: (Math.random() - 0.5) * 5,
      rz: (Math.random() - 0.5) * 5,
      life: 0,
      maxLife: 2.8 + Math.random() * 1.4,
      groundY: this.toThreeY(this.laneTop + 10 + Math.random() * Math.max(40, (this.laneBottom - this.laneTop) * 0.7)),
    });
  }

  private spawnWindWakerStreak(cameraX: number, windDir: number, windStrength: number): void {
    const geo = this.streakGeos[Math.floor(Math.random() * this.streakGeos.length)];
    // reused, never thrown away: with the last material of its kind gone, three.js also drops its shader, and compiling
    // that anew for the next streak froze the game every few seconds
    const mat = this.streakMats.pop() ?? new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    mat.color.setHex(windStrength > 0.85 ? 0xe0f2fe : 0xffffff);
    mat.opacity = 0;
    const mesh = new THREE.Mesh(geo, mat);
    const scale = 0.75 + Math.random() * 0.65;
    mesh.scale.set(windDir * scale, scale, scale);
    const startX = cameraX + (windDir > 0 ? -90 : this.viewW + 90) + Math.random() * (this.viewW * 0.55) * windDir;
    const startY = this.toThreeY(65 + Math.random() * (this.laneBottom - 120));
    const startZ = -18 + Math.random() * 55;
    mesh.position.set(startX, startY, startZ);
    this.scene.add(mesh);

    this.streaks.push({
      mesh,
      material: mat,
      baseX: startX,
      baseY: startY,
      baseZ: startZ,
      speed: windDir * (210 + windStrength * 260),
      life: 0,
      maxLife: windStrength > 0.85 ? 0.95 : 1.35,
      scale,
    });
  }

  /** camera of the picture on the canvas; `rested` = the last frame showed an older one again */
  private shownCamX = 0;
  private rested = true;

  public updateAndRender(
    dt: number,
    cameraX: number,
    isStorm: boolean,
    lightningActive: boolean,
    weather?: 'sunny' | 'cloudy' | 'rain' | 'snow'
  ): void {
    if (!this.renderer || this.activeStage === 5) return;
    this.elapsed += dt;
    // wind by weather: gentle sunny breeze, breezier when cloudy/snowing, hard thunderstorm gusts (lightning = gust)
    const windTarget = isStorm || weather === 'rain' ? 1.05 + (lightningActive ? 0.45 : 0) : weather === 'cloudy' ? 0.55 : weather === 'snow' ? 0.48 : 0.3;
    this.wind += (windTarget - this.wind) * Math.min(1, dt * 1.6);
    blowTrees(dt, this.wind, isStorm ? -1 : 1);

    // Wind direction (-1 left or +1 right during calm breeze; strong right/left storm gusts during rain/thunder)
    const windDir = isStorm ? -1 : 1;
    const gust = isStorm ? 0.35 * Math.sin(this.elapsed * 4.5) + (lightningActive ? 0.45 : 0) : 0.08 * Math.sin(this.elapsed * 1.4);
    const windStrength = (isStorm ? 1.15 : 0.32) + Math.max(0, gust);

    // Sync Three.js camera with 2D scrolling cameraX
    this.camera.position.set(cameraX + this.viewW / 2, 0, this.camDist);
    this.camera.lookAt(cameraX + this.viewW / 2, 0, 0);

    // Animate visible 3D trees & spawn sparse falling leaves
    const visibleTrees: TreeNode[] = [];
    for (const tr of this.trees) {
      const inView = !(tr.worldX < cameraX - 200 || tr.worldX > cameraX + this.viewW + 200);
      tr.root.visible = inView; // off-screen trees cost no matrix updates or draw calls
      if (!inView) continue;
      visibleTrees.push(tr);
      const sway = Math.sin(this.elapsed * (isStorm ? 5.2 : 1.9) + tr.phase) * (isStorm ? 0.095 : 0.025);
      const lean = -windDir * windStrength * 0.075;
      tr.upper.rotation.z = lean + sway;
      tr.crown.rotation.z = sway * 1.35;
      tr.crown.rotation.x = Math.cos(this.elapsed * (isStorm ? 4.4 : 1.5) + tr.phase) * (isStorm ? 0.06 : 0.018);
    }

    // Stage 1 flower set: on-screen flowers packed to the front of each batch (count = visible), swaying in the breeze
    const T = this.flowerTmp;
    for (const fb of this.flowerBatches) {
      let n = 0;
      for (const it of fb.items) {
        if (it.x < cameraX - 80 || it.x > cameraX + this.viewW + 80) continue;
        const sway = Math.sin(this.elapsed * (2.2 + this.wind * 4.8) + it.phase) * (0.04 + this.wind * 0.17);
        T.e.set(Math.cos(this.elapsed * (1.8 + this.wind * 2.4) + it.phase) * (0.02 + this.wind * 0.08), it.yaw, -windDir * (this.wind + Math.max(0, gust)) * 0.16 + sway);
        T.q.setFromEuler(T.e);
        T.p.set(it.x, it.y, it.z);
        T.s.setScalar(it.size);
        T.m.compose(T.p, T.q, T.s);
        for (const m of fb.meshes) m.setMatrixAt(n, T.m);
        n++;
      }
      for (const m of fb.meshes) {
        m.count = n;
        m.visible = n > 0;
        if (n > 0) m.instanceMatrix.needsUpdate = true;
      }
    }

    for (const fl of this.flowers) {
      const inView = !(fl.worldX < cameraX - 80 || fl.worldX > cameraX + this.viewW + 80);
      fl.root.visible = inView;
      if (!inView) continue;
      const sway = Math.sin(this.elapsed * (isStorm ? 7.5 : 2.6) + fl.phase) * (isStorm ? 0.24 : 0.07);
      fl.stem.rotation.z = -windDir * windStrength * 0.16 + sway;
      fl.stem.rotation.x = Math.cos(this.elapsed * 2.1 + fl.phase) * (isStorm ? 0.12 : 0.03);
    }

    // the animated trees: those on screen go to the front of the batch
    if (this.windTrees.length > 0) {
      let n = 0;
      for (let i = 0; i < this.windTrees.length; i++) {
        const b = this.windTrees[i];
        b.visible = b.worldX > cameraX - 60 - b.half * 2 && b.worldX < cameraX + this.viewW + 60 + b.half * 2;
        if (!b.visible) continue;
        if (this.groundAt) b.baseScreenY = this.groundAt(b.worldX) + 14;
        this.batch?.set(n, { x: b.worldX, y: this.toThreeY(b.baseScreenY), z: -16, height: b.height, yaw: TREE_YAWS.street[b.side], phase: b.phase, tint: TREE_TINTS[(i * 3) % 4] });
        n++;
      }
      this.batch?.show(n);
      this.updateLeaves2D(dt, cameraX, n > 0, windDir);
    }

    // Drop VERY few leaves from visible trees, drifting in wind direction
    this.leafSpawnTimer -= dt;
    if (this.leafSpawnTimer <= 0 && visibleTrees.length > 0 && this.leaves.length < (isStorm ? 12 : 6)) {
      this.leafSpawnTimer = isStorm ? 0.55 + Math.random() * 0.45 : 1.2 + Math.random() * 1.1;
      const srcTree = visibleTrees[Math.floor(Math.random() * visibleTrees.length)];
      this.spawnLeafFromTree(srcTree, windDir, windStrength);
    }

    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const lf = this.leaves[i];
      lf.life += dt;
      if (lf.life >= lf.maxLife || lf.mesh.position.y <= lf.groundY) {
        this.scene.remove(lf.mesh);
        this.leaves.splice(i, 1);
        continue;
      }
      lf.mesh.position.x += (lf.vx + Math.sin(this.elapsed * 4 + i) * 18) * dt;
      lf.mesh.position.y += lf.vy * dt;
      lf.mesh.position.z += lf.vz * dt;
      lf.mesh.rotation.x += lf.rx * dt;
      lf.mesh.rotation.y += lf.ry * dt;
      lf.mesh.rotation.z += lf.rz * dt;
    }

    // Zelda: Wind Waker curling 3D wind streaks across the screen
    this.streakSpawnTimer -= dt;
    if (this.streakSpawnTimer <= 0 && this.streaks.length < (isStorm ? 5 : 2)) {
      this.streakSpawnTimer = isStorm ? 0.38 + Math.random() * 0.35 : 1.35 + Math.random() * 1.1;
      this.spawnWindWakerStreak(cameraX, windDir, windStrength);
    }

    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const st = this.streaks[i];
      st.life += dt;
      const p = st.life / st.maxLife;
      if (p >= 1) {
        this.scene.remove(st.mesh);
        this.streakMats.push(st.material);
        this.streaks.splice(i, 1);
        continue;
      }
      st.mesh.position.x += st.speed * dt;
      st.mesh.position.y += Math.sin(p * Math.PI * 2) * 14 * dt;
      st.material.opacity = Math.sin(p * Math.PI) * (isStorm ? 0.44 : 0.24);
    }

    if (this.film) return;
    if (restfulTrees() && !this.rested && Math.abs(cameraX - this.shownCamX) < 30) {
      this.rested = true;
      return;
    }
    this.rested = false;
    this.shownCamX = cameraX;
    this.renderer.render(this.scene, this.camera);
  }
}
