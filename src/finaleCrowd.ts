/**
 * The open snow behind the Mustang village, where Quesadilla comes back (stage 5): the silhouette crowd of Stage 1-1's
 * Kathmandu (ktmCrowd.ts, its people and its poses) has come to cheer for the Dragons.
 * - It stands in the 3D world, well behind the last house: that house hides where it begins, and it goes on for ever to the right.
 *   Three rows, one quad each; a small shader picks everybody's pose, so nothing is drawn per person.
 * - Now and then somebody shouts: comic balloons (FinaleChants), drawn on the 2D canvas behind the fighters.
 */
import * as THREE from 'three';
import { CROWD_CARD_W, CROWD_FPS, CROWD_FRAMES, CROWD_STRIP_W, bakeRow, type RowSpec } from './ktmCrowd';
import { HIMALAYA_VILLAGE } from './himalayaHouses';

const LAST = HIMALAYA_VILLAGE[HIMALAYA_VILLAGE.length - 1];
/** where the crowd begins: in the middle of the last house's walls */
export const CROWD_START_X = LAST.x;
/** ... and where it comes out from behind that house */
export const CROWD_VISIBLE_X = LAST.right;
/** the camera has passed the village once its left edge is here: the last roof is off the screen */
export const OPEN_SNOW_X = LAST.right + 140;

/** They stand well behind the village: their height on screen, how far below laneTop their feet are (behind a bank of
 *  snow, like the Kathmandu crowd behind the shops), night blue with a cold rim of snow light; z = how far away they are,
 *  which sets how slowly they pass by. */
const ROWS: Array<RowSpec & { z: number }> = [
  { seed: 707, rate: 0, ground: -36, person: 70, body: '#4a6186', rim: 'rgba(200, 225, 255, 0.4)', tall: true, z: -1050 },
  { seed: 808, rate: 0, ground: -29, person: 79, body: '#33476a', rim: 'rgba(200, 225, 255, 0.55)', tall: true, z: -930 },
  { seed: 909, rate: 0, ground: -22, person: 88, body: '#1d2a42', rim: 'rgba(205, 230, 255, 0.75)', tall: true, z: -820 },
];
const BANK_H = 40, BANK_Z = -720;
/** where the dragon sees them (behind the houses, before it) */
const BOX_Z = -600;

/** a long heap of shovelled snow in front of them (repeats every CROWD_STRIP_W px): hides the feet */
function bakeBank(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CROWD_STRIP_W;
  c.height = BANK_H;
  const g = c.getContext('2d');
  if (!g) return c;
  const wave = (x: number, a: number, b: number) => { const t = (x / CROWD_STRIP_W) * Math.PI * 2; return Math.sin(t * a + 1) * 0.5 + Math.sin(t * b + 2.2) * 0.3 + Math.sin(t * 23) * 0.2; };
  for (const [top, amp, a, b, hi, lo] of [[9, 5, 5, 13, '#e6eef8', '#a9bdd6'], [20, 4, 7, 11, '#eef4fb', '#c6d2e2']] as const) {
    const fill = g.createLinearGradient(0, top - amp, 0, BANK_H);
    fill.addColorStop(0, hi);
    fill.addColorStop(1, lo);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, BANK_H);
    for (let x = 0; x <= CROWD_STRIP_W; x += 4) g.lineTo(x, top + wave(x, a, b) * amp);
    g.lineTo(CROWD_STRIP_W, BANK_H);
    g.fill();
  }
  return c;
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
/** sx = screen px, u = px along the endless strip; every card changes its frame on a clock of its own (as in ktmCrowd.ts) */
const FRAG = `
precision highp float;
uniform sampler2D map; uniform float viewW, scroll, begin, time, row, frames;
varying vec2 vUv;
void main(){
  float sx = vUv.x * viewW;
  if (sx < begin) discard;
  float u = sx + scroll, card = floor(u / ${CROWD_CARD_W}.0);
  float clock = time * ${CROWD_FPS.toFixed(1)} * (0.85 + mod(card * 37.0 + row * 11.0, 7.0) * 0.05) + card * 1.7 + row;
  float f = mod(floor(clock), frames);
  vec4 t = texture2D(map, vec2(mod(u, ${CROWD_STRIP_W}.0) / ${CROWD_STRIP_W}.0, 1.0 - (f + clamp(1.0 - vUv.y, 0.004, 0.996)) / frames));
  if (t.a < 0.05) discard;
  gl_FragColor = t;
}`;

export class FinaleCrowd {
  public readonly group = new THREE.Group();
  private readonly rows: Array<{ mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; tex: THREE.Texture; z: number; h: number; ground: number; sway: number }> = [];

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0.5, 0.5, 0);
    const add = (canvas: HTMLCanvasElement, frames: number, z: number, ground: number, i: number) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.premultiplyAlpha = true;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.wrapS = THREE.RepeatWrapping;
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: tex }, viewW: { value: 1280 }, scroll: { value: 0 }, begin: { value: 0 }, time: { value: 0 }, row: { value: i }, frames: { value: frames } },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthTest: false, // painted over the mountains' foothills and under the houses, whatever their depths are
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = -40 + i; // (before the houses, the furthest row first)
      this.group.add(mesh);
      this.rows.push({ mesh, tex, z, h: canvas.height / frames, ground, sway: frames > 1 ? 2.5 : 0 });
    };
    ROWS.forEach((r, i) => add(bakeRow(r), CROWD_FRAMES, r.z, r.ground, i));
    add(bakeBank(), 1, BANK_Z, -16, 3);
  }

  /** cx = middle of the camera; everything is laid out in screen px and pushed back to its depth */
  public update(cx: number, camDist: number, viewW: number, viewH: number, laneTop: number, time: number): void {
    const cameraX = cx - viewW / 2;
    this.group.visible = CROWD_START_X < cameraX + viewW;
    if (!this.group.visible) return;
    this.rows.forEach(({ mesh, z, h, ground, sway }, i) => {
      const k = (camDist - z) / camDist, u = mesh.material.uniforms;
      mesh.position.set(cx - (viewW / 2) * k, (viewH / 2 - (laneTop + ground)) * k, z);
      mesh.scale.set(viewW * k, h * k, 1);
      u.viewW.value = viewW;
      u.scroll.value = cameraX / k - Math.sin(time * 0.7 + i * 2.1) * sway;
      u.begin.value = CROWD_START_X - cameraX;
      u.time.value = time;
    });
  }

  /** the crowd as a box, for the dragon that flies behind it */
  public box(cx: number, camDist: number, viewW: number, viewH: number, laneTop: number): THREE.Box3 | null {
    const sx = CROWD_START_X - (cx - viewW / 2);
    if (sx >= viewW) return null;
    const { person, ground } = ROWS[2], z = BOX_Z, k = (camDist - z) / camDist, y = (s: number) => (viewH / 2 - s) * k;
    return new THREE.Box3(new THREE.Vector3(cx + (Math.max(0, sx) - viewW / 2) * k, y(laneTop), z - 1), new THREE.Vector3(cx + (viewW / 2) * k, y(laneTop + ground - person * 0.95), z));
  }

  public dispose(): void {
    for (const { mesh, tex } of this.rows) { tex.dispose(); mesh.material.dispose(); }
    this.rows[0]?.mesh.geometry.dispose();
  }
}

export const CHANTS = [
  'LONG LIVE DRAGONS!', 'WE ARE ALL WITH YOU!', 'DRAGONS! DRAGONS!', 'JAI NEPAL!', 'FIGHT ON, DRAGONS!', "DON'T GIVE UP!",
  'MUSTANG STANDS WITH YOU!', 'YOU ARE NOT ALONE!', 'WE BELIEVE IN YOU!', 'HIT HIM AGAIN!', 'SAVE OUR VILLAGE!', 'DRAGONS NEVER FALL!',
];
const SHOW = 2.6;
interface Shout { text: string; /** place along the crowd */ x: number; y: number; age: number; tilt: number; yellow: boolean }

export class FinaleChants {
  public readonly shouts: Shout[] = [];
  private next = 1.2;
  private order: string[] = [];

  constructor(private readonly cheer: () => void = () => {}, private readonly rnd: () => number = Math.random) {}

  /** quiet = somebody else talks or a cutscene plays: nobody starts to shout. bossX = where he stands (screen), so no balloon hides behind him. */
  public update(dt: number, cameraX: number, viewW: number, laneTop: number, quiet: boolean, bossX: number | null): void {
    for (const s of this.shouts) s.age += dt;
    while (this.shouts.length && this.shouts[0].age >= SHOW) this.shouts.shift();
    if (quiet) return;
    this.next -= dt;
    if (this.next > 0) return;
    const from = Math.max(170, CROWD_START_X - cameraX + 330), to = viewW - 170;
    if (from >= to) { this.next = 0.5; return; }
    // a free place: not behind him, not on another balloon
    const free = Array.from({ length: 8 }, () => from + this.rnd() * (to - from)).find((x) => (bossX === null || Math.abs(x - bossX) > 270) && this.shouts.every((s) => Math.abs(s.x - cameraX - x) > 330));
    if (free === undefined) { this.next = 0.6; return; }
    if (!this.order.length) this.order = CHANTS.map((c) => [this.rnd(), c] as const).sort((a, b) => a[0] - b[0]).map((c) => c[1]);
    this.shouts.push({ text: this.order.pop()!, x: cameraX + free, y: laneTop - 178 - this.rnd() * 34, age: 0, tilt: (this.rnd() - 0.5) * 0.14, yellow: this.rnd() < 0.4 });
    this.cheer();
    // once in a while, and sometimes somebody answers right away
    this.next = this.shouts.length < 2 && this.rnd() < 0.35 ? 0.55 : 4 + this.rnd() * 3.5;
  }

  public clear(): void {
    this.shouts.length = 0;
    this.next = 1.2;
  }

  public draw(ctx: CanvasRenderingContext2D, cameraX: number, laneTop: number): void {
    for (const s of this.shouts) {
      const x = s.x - cameraX, p = Math.min(1, s.age / 0.2), left = SHOW - s.age;
      ctx.save();
      ctx.globalAlpha = Math.min(1, left / 0.25);
      ctx.font = '25px "Bangers", "Rajdhani", sans-serif';
      const words = s.text.split(' '), full = ctx.measureText(s.text).width;
      // two lines when it is long
      let lines = [s.text];
      if (full > 190 && words.length > 1) {
        let best = 1e9;
        for (let i = 1; i < words.length; i++) { const l = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(...l.map((t) => ctx.measureText(t).width)); if (w < best) { best = w; lines = l; } }
      }
      const rx = Math.max(...lines.map((l) => ctx.measureText(l).width)) / 2 + 30, ry = lines.length * 14 + 22;
      // pops up out of the crowd, a little too big at first, and trembles while it is shouted
      const pop = p < 1 ? p * (2.2 - 1.2 * p) : 1 + Math.sin(s.age * 26) * 0.012 * Math.max(0, 1 - s.age / 1.2);
      const footY = laneTop - 92;
      ctx.translate(x, footY + (s.y - footY) * Math.min(1, pop));
      ctx.scale(pop, pop);
      ctx.rotate(s.tilt);
      const shape = () => {
        ctx.beginPath();
        const N = 15, tailAt = Math.PI / 2;
        for (let i = 0; i < N * 2; i++) {
          const a = tailAt + ((i + 1) / (N * 2)) * Math.PI * 2 - Math.PI / (N * 2), spike = i % 2 === 0 ? 1 : 1.17 + ((i * 7) % 5) * 0.035;
          ctx.lineTo(Math.cos(a) * rx * spike, Math.sin(a) * ry * spike);
        }
        // the tail points down at whoever shouts
        ctx.lineTo(20, ry * 0.95);
        ctx.lineTo(4, Math.max(ry + 22, footY - s.y));
        ctx.lineTo(-4, ry * 0.98);
        ctx.closePath();
      };
      ctx.translate(4, 5);
      shape();
      ctx.fillStyle = 'rgba(8, 12, 24, 0.75)';
      ctx.fill();
      ctx.translate(-4, -5);
      shape();
      ctx.fillStyle = s.yellow ? '#ffe45c' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.lineJoin = 'miter';
      ctx.strokeStyle = '#10131f';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#c81e1e';
      ctx.lineWidth = 0;
      lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * 27 + 1));
      ctx.restore();
    }
  }
}
