/**
 * The LOADING screen before every stage, as the opening page of a comic: the stage's own scenery, its name slammed
 * across an ink slab, the four fighters with their dragons in slanted panels, a tip, and a hero who runs along a pipe
 * of glowing ooze and eats one momo after the other until he reaches the full plate.
 *
 * Laid out on a 1280 x 720 sheet (720 x 1280 on an upright screen). It only draws; shmupLoader.ts knows what is loaded.
 */
import { clamp01, COMIC, comicBar, comicLetters, comicTitle, halftone, INK, loadComicFont, pop, TEXT, wrapText, YELLOW } from './comicArt';
import type { FighterId } from './types';
import { isIPhone } from './graphicsSettings';
import { spriteUrl } from './sprites';

interface StagePage { name: string; line: string; art: string; color: string; tips: string[] }
const ALWAYS = ['Hurt? Eat. Momos give you your health back.', 'Smash the crates. There is food in them.'];
const PAGES: Record<string, StagePage> = {
  'STAGE 1-1': { name: 'KATHMANDU', line: 'Dusk falls on the old city, and the streets are not safe.', art: 'stage_1', color: '#f97316', tips: ['Break the cages open. The animals inside will fight for you.', ...ALWAYS] },
  'STAGE 1-2': { name: 'PURSUIT OF ANSWER', line: 'Up into the clouds, right behind them.', art: 'stage_12', color: '#38bdf8', tips: ['Bullets everywhere? That is what bombs are for.', 'Keep moving. The gaps between the bullets are your road.'] },
  'STAGE 2-1': { name: 'POKHARA', line: 'Rain and neon on the Fewa lakeshore.', art: 'stage_2', color: '#22d3ee', tips: ['Break the cages open. The animals inside will fight for you.', ...ALWAYS] },
  'STAGE 2-2': { name: "FISHTAIL'S BLINDSPOT", line: 'Lock and load. The jungle has teeth.', art: 'stage_22', color: '#4ade80', tips: ['Grab the capsules: S spreads, L is a laser, H is a machine gun.', 'Down and jump drops you through a ledge.'] },
  'STAGE 3-1': { name: 'CIYA CAFE', line: 'Something is brewing behind the cafe doors.', art: 'stage_3', color: '#f59e0b', tips: ['Clear the street, and the elevator doors will open.', ...ALWAYS] },
  'STAGE 3-2': { name: 'TERAI PURSUIT', line: 'Low over the hills, and full throttle.', art: 'stage_32', color: '#f472b6', tips: ['Hold the fire button to charge the plasma cannon, then let go.', 'The plasma blast goes through every enemy, but not through their bullets.'] },
  'STAGE 4': { name: 'CHITWAN', line: 'Jungle roads, wild beasts, and a river with teeth.', art: 'stage_4', color: '#84cc16', tips: ['Mind the river. The crocodiles are hungry, too.', ...ALWAYS] },
  'FINAL STAGE': { name: 'HIMALAYAS', line: 'Snow, silence, and the end of the road.', art: 'stage_5', color: '#a5b4fc', tips: ['Save your specials. You will need them up here.', ...ALWAYS] },
};
export const loadingPage = (title: string): StagePage => PAGES[title] ?? { ...PAGES['STAGE 1-1'], name: title };

/** the panels of loading_heroes.webp (336 x 744 px each), left to right */
export const LOADING_HEROES: ReadonlyArray<{ id: FighterId; name: string; color: string; deep: string }> = [
  { id: 'saroj', name: 'SAROJ', color: '#facc15', deep: '#a16207' },
  { id: 'khukuri', name: 'ABHAS', color: '#38bdf8', deep: '#075985' },
  { id: 'kiran', name: 'KIRAN', color: '#ef4444', deep: '#7f1d1d' },
  { id: 'striker', name: 'MANOJ', color: '#a855f7', deep: '#581c87' },
];
const pad = (n: number) => String(n).padStart(2, '0');
const RUN: Record<FighterId, { files: string[]; fps: number; h: number }> = {
  saroj: { files: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `saroj_hd/s02_${pad(n)}.webp`), fps: 16, h: 104 },
  kiran: { files: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `kiran_hd/s02_${pad(n)}.webp`), fps: 22, h: 104 },
  striker: { files: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `manoj_hd/s02_${pad(n)}.webp`), fps: 16, h: 104 },
  khukuri: { files: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `abhas_hd/s02_${pad(n)}.webp`), fps: 24, h: 104 },
};

const pictures = new Map<string, HTMLImageElement>();
function picture(url: string): HTMLImageElement | null {
  let img = pictures.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onerror = () => pictures.delete(url); // asked for again the next time it is wanted
    img.src = url;
    pictures.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

let hero: FighterId = 'saroj';
/** Who runs along the bar: the fighter that was chosen. */
export function setLoadingHero(id: FighterId): void {
  hero = id;
}

/** The screen that was drawn last: the next one for the same stage goes on from there instead of opening again. */
let last: { title: string; at: number; since: number; shown: number } | null = null;
const seconds = () => performance.now() / 1000;

export class LoadingView {
  private page: StagePage;
  private since: number;
  private tip: number;
  /** how far the bar already was when this screen took over from the one before */
  readonly from: number;

  constructor(private title: string) {
    this.page = loadingPage(title);
    const now = seconds();
    const goesOn = last && last.title === title && now - last.at < 1.5 && last.shown < 0.99 ? last : null;
    this.since = goesOn ? goesOn.since : now;
    this.from = goesOn ? goesOn.shown : 0;
    this.tip = Math.floor(this.since / 7);
    loadComicFont();
    this.fetch();
  }

  private fetch(): void {
    const art = `/select/${this.page.art}.webp`;
    if (isIPhone()) {
      // iPhone memory: only this stage's poster stays (each is a 7.9 MB picture once decoded)
      for (const url of [...pictures.keys()]) if (url.startsWith('/select/') && url !== art && url !== '/select/loading_heroes.webp') pictures.delete(url);
    }
    picture(art);
    picture('/select/loading_heroes.webp');
    picture('/sprites/props/prop_momo.png');
    picture('/sprites/props/prop_momo_plate.png');
    for (const f of RUN[hero].files) picture(spriteUrl(f));
  }

  /** `shown` = 0..1 along the bar, `leave` = 0..1 while the page is wiped away at the end. */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, shown: number, leave = 0): void {
    const now = seconds();
    const t = now - this.since;
    last = { title: this.title, at: now, since: this.since, shown };
    const tall = h > w * 1.1;
    const SW = tall ? 720 : 1280;
    const SH = tall ? 1280 : 720;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.textBaseline = 'alphabetic';
    this.scenery(ctx, w, h, t, tall);
    const s = Math.min(w / SW, h / SH);
    ctx.translate((w - SW * s) / 2, (h - SH * s) / 2);
    ctx.scale(s, s);
    if (tall) {
      this.fighters(ctx, 48, 58, 134, 456, 48, t);
      this.words(ctx, 46, 742, 620, 112, t);
      this.tips(ctx, { x: 48, y: 902, w: 620, h: 118 }, t);
      this.run(ctx, 60, 1168, 560, shown, t);
    } else {
      this.fighters(ctx, 612, 36, 132, 500, 64, t);
      this.words(ctx, 58, 226, 520, 124, t);
      this.tips(ctx, { x: 62, y: 398, w: 484, h: 112 }, t);
      this.run(ctx, 70, 652, 1064, shown, t);
    }
    ctx.restore();
    if (leave > 0) {
      // a black brush stroke across the page
      const x = -w * 0.35 + w * 1.7 * leave;
      for (const [d, fill] of [[w * 0.03, '#b91c1c'], [w * 0.015, YELLOW], [0, '#05030a']] as const) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(-10, -10);
        ctx.lineTo(x + d + w * 0.2, -10);
        ctx.lineTo(x + d - w * 0.1, h + 10);
        ctx.lineTo(-10, h + 10);
        ctx.fill();
      }
    }
  }

  // ------------------------------------------------------------------ pieces
  private scenery(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, tall: boolean): void {
    ctx.fillStyle = '#150a2c';
    ctx.fillRect(0, 0, w, h);
    const art = picture(`/select/${this.page.art}.webp`);
    if (art) {
      const f = Math.max(w / art.naturalWidth, h / art.naturalHeight) * (1.05 + Math.min(0.12, t * 0.012));
      const dw = art.naturalWidth * f;
      const dh = art.naturalHeight * f;
      ctx.drawImage(art, (w - dw) * 0.5, (h - dh) * 0.35, dw, dh);
    }
    ctx.fillStyle = 'rgba(24, 8, 52, 0.2)';
    ctx.fillRect(0, 0, w, h);
    // burst rays behind the fighters
    ctx.save();
    ctx.translate(w * (tall ? 0.5 : 0.74), h * (tall ? 0.26 : 0.42));
    ctx.rotate(t * 0.08);
    ctx.globalAlpha = 0.17;
    ctx.fillStyle = this.page.color;
    const far = Math.max(w, h) * 1.2;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * far, Math.sin(a) * far);
      ctx.lineTo(Math.cos(a + 0.19) * far, Math.sin(a + 0.19) * far);
    }
    ctx.fill();
    ctx.restore();
    // the ink slab under the words
    const k = pop(t / 0.3);
    const off = (tall ? h : w) * 0.7 * (1 - k);
    for (const [d, fill] of [[0.022, 'rgba(185, 28, 28, 0.95)'], [0.012, YELLOW], [0, 'rgba(20, 11, 44, 0.96)']] as const) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      if (tall) {
        ctx.moveTo(-10, h * (0.475 - d * 0.6) + off);
        ctx.lineTo(w + 10, h * (0.42 - d * 0.6) + off);
        ctx.lineTo(w + 10, h + 10 + off);
        ctx.lineTo(-10, h + 10 + off);
      } else {
        ctx.moveTo(-10 - off, -10);
        ctx.lineTo(w * (0.52 + d) - off, -10);
        ctx.lineTo(w * (0.4 + d) - off, h + 10);
        ctx.lineTo(-10 - off, h + 10);
      }
      ctx.fill();
    }
    const tile = halftone();
    const p = tile && ctx.createPattern(tile, 'repeat');
    if (p) {
      ctx.fillStyle = p;
      ctx.globalAlpha = 0.17;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.24;
      ctx.fillRect(0, h * 0.74, w, h * 0.26);
      ctx.globalAlpha = 1;
    }
  }

  /** Four slanted panels that slam in one after the other, from above and from below. */
  private fighters(ctx: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, slant: number, t: number): void {
    const art = picture('/select/loading_heroes.webp');
    const shape = (g: number) => {
      const e = g * (1 + slant / h);
      ctx.beginPath();
      ctx.moveTo(slant - e, -g);
      ctx.lineTo(slant + w + g, -g);
      ctx.lineTo(w + e, h + g);
      ctx.lineTo(-g, h + g);
      ctx.closePath();
    };
    LOADING_HEROES.forEach((f, i) => {
      const k = t - 0.12 - i * 0.09;
      if (k <= 0) return;
      const mine = f.id === hero;
      ctx.save();
      const from = (1 - pop(k / 0.26)) * (i % 2 ? 1 : -1);
      ctx.translate(x0 + i * (w + 15) - from * slant, y0 + from * (h + 260) + (mine ? -10 : 8) + Math.sin(t * 1.6 + i * 1.3) * 3);
      ctx.translate(9, 11);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      shape(8);
      ctx.fill();
      ctx.translate(-9, -11);
      ctx.fillStyle = mine ? '#fff' : f.color;
      shape(mine ? 10 : 8);
      ctx.fill();
      ctx.fillStyle = INK;
      shape(4);
      ctx.fill();
      ctx.save();
      shape(0);
      ctx.clip();
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, f.color);
      g.addColorStop(1, f.deep);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w + slant, h);
      if (art) {
        // the face stays in the middle of the panel, leaning with it
        const z = Math.max((w + slant) / 336, h / 744) * (1.02 + 0.02 * Math.sin(t * 0.9 + i));
        ctx.drawImage(art, i * 336, 0, 336, 744, (w + slant) / 2 - 168 * z, (h - 744 * z) * 0.4, 336 * z, 744 * z);
      }
      // his colour rises from below; light runs over the panel
      const c = ctx.createLinearGradient(0, h * 0.62, 0, h);
      c.addColorStop(0, 'rgba(0, 0, 0, 0)');
      c.addColorStop(1, f.deep);
      ctx.fillStyle = c;
      ctx.fillRect(0, h * 0.6, w + slant, h * 0.4);
      const shine = ((t * 0.45 - i * 0.1) % 1.6) * (w + slant) * 2 - slant;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(shine + slant, 0);
      ctx.lineTo(shine + slant + 34, 0);
      ctx.lineTo(shine + 34, h);
      ctx.lineTo(shine, h);
      ctx.fill();
      ctx.restore();
      ctx.translate(4, h - 46);
      ctx.rotate(-0.05);
      comicBar(ctx, { x: -10, y: 0, w: w * 0.92, h: 40 }, f.color, 'rgba(0,0,0,0.65)', 5);
      comicLetters(ctx, f.name, w * 0.46 - 10, 31, 32, '#fff', { ink: 7, align: 'center', max: w * 0.76 });
      ctx.restore();
    });
  }

  private words(ctx: CanvasRenderingContext2D, x: number, y: number, max: number, px: number, t: number): void {
    ctx.save();
    ctx.font = `${px}px ${COMIC}`;
    px = Math.min(px, (px * max) / Math.max(1, ctx.measureText(this.page.name).width));
    ctx.translate(-600 * (1 - pop((t - 0.05) / 0.25)), 0);
    ctx.font = `34px ${COMIC}`;
    comicBar(ctx, { x: x + 10, y: y - px - 60, w: ctx.measureText(this.title).width + 48, h: 44 }, '#b91c1c', 'rgba(0,0,0,0.6)', 5);
    comicLetters(ctx, this.title, x + 34, y - px - 26, 34, '#fff');
    ctx.restore();
    if (t > 0.14) comicTitle(ctx, this.page.name, x, y, px, t - 0.14, max);
    ctx.globalAlpha = clamp01((t - 0.35) / 0.2);
    ctx.font = `700 27px ${TEXT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ede9fe';
    wrapText(ctx, this.page.line, max - 60).slice(0, 2).forEach((l, i) => ctx.fillText(l, x + 6, y + 54 + i * 32));
    ctx.globalAlpha = 1;
  }

  /** The narrator's box; every few seconds he turns to the next tip. */
  private tips(ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, t: number): void {
    const q = t - 0.4;
    if (q <= 0) return;
    const list = this.page.tips;
    const turn = q % 4.5;
    const tip = list[(this.tip + Math.floor(q / 4.5)) % list.length];
    ctx.save();
    ctx.globalAlpha = clamp01(q / 0.15);
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate(-0.012);
    const s = 0.9 + 0.1 * pop(Math.min(q, turn) / 0.2);
    ctx.scale(s, s);
    ctx.translate(-r.w / 2, -r.h / 2);
    comicBar(ctx, { x: 0, y: 0, w: r.w, h: r.h }, '#fef3c7', 'rgba(0,0,0,0.65)', 6, 0.07);
    comicBar(ctx, { x: 18, y: -20, w: 78, h: 34 }, '#16a34a', 'rgba(0,0,0,0.5)', 4);
    comicLetters(ctx, 'TIP', 57, 7, 27, '#fff', { ink: 5, align: 'center' });
    ctx.font = `700 26px ${TEXT}`;
    ctx.fillStyle = '#1c1033';
    ctx.textAlign = 'left';
    const lines = wrapText(ctx, tip, r.w - 54).slice(0, 3);
    lines.forEach((l, i) => ctx.fillText(l, 28, r.h / 2 + 15 - (lines.length - 1) * 14 + i * 29));
    ctx.restore();
  }

  /** The pipe of ooze, the row of momos on it, and the hero who eats his way to the plate. */
  private run(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, shown: number, t: number): void {
    const h = 34;
    const k = clamp01(shown);
    ctx.save();
    ctx.translate(0, 260 * (1 - pop((t - 0.2) / 0.28)));
    const head = x + w * k;
    // pipe
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.roundRect(x - 2, y + 4, w + 20, h + 10, 20);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(x - 9, y - 7, w + 18, h + 14, 22);
    ctx.fill();
    ctx.fillStyle = '#2a2140';
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 1, w + 6, h + 2, 17);
    ctx.fill();
    // ooze: its surface swells, bubbles rise in it, and it drips from the pipe
    if (k > 0.004) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 16);
      ctx.clip();
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, '#d9f99d');
      g.addColorStop(0.35, '#84cc16');
      g.addColorStop(1, '#3f7d0a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y);
      for (let px = x; px < head; px += 12) ctx.lineTo(px, y + 4 + Math.sin(px * 0.045 + t * 5) * 2.6);
      ctx.lineTo(head, y + 5);
      ctx.quadraticCurveTo(head + 14 + Math.sin(t * 7) * 3, y + h * 0.55, head, y + h);
      ctx.fill();
      ctx.fillStyle = 'rgba(247, 254, 231, 0.6)';
      for (let i = 0; i < 26; i++) {
        const bx = x + ((i * 97.3) % w);
        if (bx > head - 6) continue;
        const u = (t * (0.5 + (i % 5) * 0.12) + i * 0.37) % 1;
        ctx.beginPath();
        ctx.arc(bx + Math.sin(t * 2 + i) * 3, y + h - u * h, 1.6 + (i % 3) * 1.1, 0, 7);
        ctx.fill();
      }
      ctx.restore();
      for (let i = 0; i < 9; i++) {
        const dx = x + 26 + (i * w) / 9 + ((i * 31) % 40);
        if (dx > head - 12) continue;
        const u = (t * 0.55 + i * 0.29) % 1;
        const len = 9 + (i % 3) * 6 + Math.min(1, u * 1.6) * 9;
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.roundRect(dx - 7, y + h - 2, 14, len + 5, 7);
        ctx.fill();
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        ctx.roundRect(dx - 4, y + h - 5, 8, len + 4, 4);
        ctx.fill();
      }
    }
    // momos still to be eaten
    const momo = picture('/sprites/props/prop_momo.png');
    const n = Math.round(w / 90);
    for (let i = 1; i < n; i++) {
      const mx = x + (w * i) / n;
      const gone = (head + 16 - mx) / 40;
      if (gone >= 1) continue;
      if (gone > 0) {
        // munch: crumbs fly
        ctx.fillStyle = '#fef9c3';
        for (let c = 0; c < 6; c++) ctx.fillRect(mx - 3 + Math.cos(c * 1.1 + i) * 34 * gone, y - 34 - Math.sin(c * 1.3 + 0.6) * 26 * gone, 5 * (1 - gone) + 1, 5 * (1 - gone) + 1);
        continue;
      }
      const my = y - 9 - Math.abs(Math.sin(t * 3.4 + i * 0.6)) * 5;
      if (momo) ctx.drawImage(momo, mx - 19, my - 30, 38, 30);
      else {
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(mx, my - 12, 12, 0, 7);
        ctx.fill();
      }
    }
    const plate = picture('/sprites/props/prop_momo_plate.png');
    const px = x + w + 40;
    if (plate) {
      // (the picture is cut off on its right: an oval gives the plate its rim back)
      const py = y - 11 - (k > 0.97 ? Math.abs(Math.sin(t * 12)) * 8 : 0);
      ctx.save();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(px + 4, py, 66, 36, 0, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px + 4, py, 61, 32, 0, 0, 7);
      ctx.clip();
      ctx.drawImage(plate, px - 60, py - 33, 130, 66);
      ctx.restore();
    }
    // the hero
    const run = RUN[hero];
    const img = picture(spriteUrl(run.files[Math.floor(t * run.fps) % run.files.length]));
    if (img) {
      const iw = (img.naturalWidth / img.naturalHeight) * run.h;
      // a glow in his colour, so that he stands out from the dark
      const glow = ctx.createRadialGradient(head, y - 52, 4, head, y - 52, 74);
      const own = LOADING_HEROES.find((f) => f.id === hero)?.color ?? YELLOW;
      glow.addColorStop(0, own);
      glow.addColorStop(1, `${own}00`);
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = glow;
      ctx.fillRect(head - 76, y - 128, 152, 126);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(head, y - 4, 26, 5, 0, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const ly = y - 22 - i * 20;
        const lx = head - 34 - ((t * 190 + i * 23) % 46);
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx - 24, ly);
      }
      ctx.stroke();
      ctx.save();
      ctx.translate(head, y - 1 - Math.abs(Math.sin(t * run.fps * 0.78)) * 4);
      ctx.transform(1, 0, -0.1, 1, 0, 0);
      ctx.drawImage(img, -iw / 2, -run.h, iw, run.h);
      ctx.restore();
    }
    comicLetters(ctx, `LOADING${'.'.repeat(1 + (Math.floor(t * 3) % 3))}`, x + 20, y + h - 6, 27, '#fff', { ink: 7 });
    comicLetters(ctx, `${Math.round(k * 100)}%`, x + w - 14, y + h - 6, 27, YELLOW, { ink: 7, align: 'right' });
    ctx.restore();
  }
}
