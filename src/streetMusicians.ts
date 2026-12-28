/**
 * Background street musicians for Stage 1 (Kathmandu) and Stage 2 (Pokhara): a seated guitarist, a guitarist on a
 * cajon and a saxophonist, from the "people with musical instruments" 3D scan.
 *
 * Performance: the scan is ~80k triangles with 4K-8K textures (20 MB) and has no rig, so instead of running a live
 * WebGL renderer every frame the three players were baked OFFLINE from the 3D model into tiny 16-frame sprite sheets
 * (public/sprites/musicians/*.webp, ~40 KB each): a looping 3D groove (body twist, nod on the beat, sax sway) seen
 * through a near-orthographic camera. At runtime a player is two drawImage calls (adjacent frames cross-faded so the
 * motion is smooth at any frame rate) plus a contact shadow.
 */

interface MusicianSheet {
  url: string;
  /** frame size in sheet pixels */
  fw: number;
  fh: number;
  cols: number;
  frames: number;
  /** ground point (under hips / feet) inside a frame */
  ax: number;
  ay: number;
  /** baked pixels per metre */
  ppm: number;
  /** horizontal position in the scan (metres): keeps the trio's natural spacing */
  worldX: number;
  /** seconds per groove cycle, phase offset */
  cycle: number;
  phase: number;
  /** contact-shadow half width (metres) */
  shadowW: number;
}

const SHEETS: MusicianSheet[] = [
  { url: '/sprites/musicians/guitar_man.webp', fw: 130, fh: 148, cols: 8, frames: 16, ax: 66.2, ay: 143.5, ppm: 92, worldX: -1.005, cycle: 1.7, phase: 0, shadowW: 0.42 },
  { url: '/sprites/musicians/guitar_woman.webp', fw: 117, fh: 128, cols: 8, frames: 16, ax: 37.1, ay: 124.2, ppm: 92, worldX: 0.14, cycle: 1.5, phase: 0.35, shadowW: 0.4 },
  { url: '/sprites/musicians/sax_woman.webp', fw: 71, fh: 164, cols: 8, frames: 16, ax: 34.6, ay: 159.6, ppm: 92, worldX: 1.336, cycle: 2.2, phase: 0.7, shadowW: 0.24 },
];
const GROUP_CENTRE_X = (SHEETS[0].worldX + SHEETS[2].worldX) / 2;
/** on-screen pixels per metre on the background sidewalk (matches the old 2D dancers, ~60 px for a standing adult) */
const PX_PER_M = 44;

const images: Array<HTMLImageElement | null> = SHEETS.map(() => null);
let loading: Promise<void> | null = null;

export function ensureStreetMusicians(): Promise<void> {
  if (!loading) {
    loading = Promise.all(
      SHEETS.map(
        (s, i) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
              images[i] = img;
              resolve();
            };
            img.onerror = () => resolve();
            img.src = s.url;
          })
      )
    ).then(() => undefined);
  }
  return loading;
}

export type MusicianLight = 'dusk' | 'night';
const TINTS: Record<MusicianLight, string> = {
  dusk: 'rgba(70, 30, 45, 0.2)', // Kathmandu sunset: warm, slightly darker
  night: 'rgba(14, 26, 74, 0.32)', // Pokhara moonlight: cool blue
};
/** Lighting-matched copies of the sheets, built once per light (no per-frame canvas filters). */
const tinted: Record<string, HTMLCanvasElement | null> = {};
function getSheet(i: number, light: MusicianLight): CanvasImageSource | null {
  const img = images[i];
  if (!img) return null;
  const key = `${i}:${light}`;
  if (tinted[key] === undefined) {
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d');
      if (!g) throw new Error('no 2d');
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = TINTS[light];
      g.fillRect(0, 0, c.width, c.height);
      tinted[key] = c;
    } catch {
      tinted[key] = null;
    }
  }
  return tinted[key] ?? img;
}

/** Draw the trio with its ground line at (x, y). Returns false until the sheets have loaded. */
/** `size` = 1 at the old sidewalk scale (Stage 1-1 draws them life-size next to the heroes) */
export function drawStreetMusicians(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, light: MusicianLight = 'dusk', size = 1): boolean {
  const pxPerM = PX_PER_M * size;
  if (!loading) void ensureStreetMusicians();
  if (images.some((im) => !im)) return false;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  SHEETS.forEach((s, i) => {
    const img = getSheet(i, light)!;
    const k = pxPerM / s.ppm;
    const px = x + (s.worldX - GROUP_CENTRE_X) * pxPerM;
    // soft contact shadow
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px, y, s.shadowW * pxPerM, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // groove cycle: cross-fade the two nearest baked frames for smooth motion
    const f = ((((time / s.cycle + s.phase) % 1) + 1) % 1) * s.frames;
    const i0 = Math.floor(f) % s.frames;
    const i1 = (i0 + 1) % s.frames;
    const a = f - Math.floor(f);
    const dw = s.fw * k;
    const dh = s.fh * k;
    const dx = px - s.ax * k;
    const dy = y - s.ay * k;
    const blit = (idx: number) =>
      ctx.drawImage(img, (idx % s.cols) * s.fw, Math.floor(idx / s.cols) * s.fh, s.fw, s.fh, dx, dy, dw, dh);
    ctx.globalAlpha = 1;
    blit(i0);
    if (a > 0.02) {
      ctx.globalAlpha = a;
      blit(i1);
    }
  });
  // floating music notes drifting up from the guitars and the sax
  ctx.globalAlpha = 1;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  for (let n = 0; n < 3; n++) {
    const s = SHEETS[n];
    const t = (time * 0.55 + n * 0.37) % 1;
    const nx = x + (s.worldX - GROUP_CENTRE_X) * pxPerM + Math.sin(time * 2.6 + n * 2) * 6 + (n === 2 ? 4 : 10);
    const ny = y - ((n === 2 ? 76 : 58) + t * 26) * size;
    ctx.fillStyle = `rgba(250, 204, 21, ${(Math.sin(t * Math.PI) * 0.95).toFixed(3)})`;
    ctx.fillText(n === 1 ? '♪' : '♫', nx, ny);
  }
  ctx.restore();
  return true;
}
