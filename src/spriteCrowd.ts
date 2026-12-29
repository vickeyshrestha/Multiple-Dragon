// Photo-real bystanders cut from green-screen sheets: locals of Pokhara and the tourists and backpackers who also turn
// up (sparingly) in Kathmandu and Chitwan. Each is a 3-frame strip (watch / flinch / cheer), FRAME_H px tall, feet on
// the bottom edge, facing right.

export const CROWD_FRAME_H = 300;

export interface CrowdPerson {
  /** frame width in the strip */
  fw: number;
  /** standing height in the Stage 1 bystander units (an adult man is about 66) */
  units: number;
}

export const CROWD: Record<string, CrowdPerson> = {
  gurung_grandma: { fw: 146, units: 58 },
  gurkha: { fw: 159, units: 64 },
  tibetan_grandma: { fw: 161, units: 57 },
  monk: { fw: 148, units: 65 },
  boatman: { fw: 210, units: 64 },
  momo_vendor: { fw: 161, units: 66 },
  porter: { fw: 175, units: 71 }, // the duffel bags rise above his head
  sherpa_guide: { fw: 159, units: 66 },
  college_girl: { fw: 157, units: 62 },
  magar_woman: { fw: 195, units: 62 },
  teen: { fw: 170, units: 66 },
  schoolboys: { fw: 230, units: 52 },
  backpacker_man: { fw: 179, units: 71 },
  backpacker_woman: { fw: 173, units: 64 },
  hippie: { fw: 165, units: 68 },
  map_backpacker: { fw: 188, units: 67 },
  selfie_tourist: { fw: 257, units: 62 },
  indian_tourist: { fw: 141, units: 66 },
  trekker_couple: { fw: 255, units: 68 },
  paraglider: { fw: 155, units: 68 },
};

const imgs = new Map<string, HTMLImageElement>();

/** the person's strip, loading it on first use; null until it is ready */
export function crowdImage(name: string): HTMLImageElement | null {
  let img = imgs.get(name);
  if (!img) {
    img = new Image();
    img.src = `/sprites/npcs_pkr/${name}.webp`;
    imgs.set(name, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** watch a while, flinch, cheer, settle: a calm loop that speeds up when a fight lands close by */
const SEQ = [0, 0, 0, 1, 2, 2, 2, 1];

/**
 * One bystander standing on `ground` at screen x, `heightPx` tall, turned toward `faceRight`.
 * False while the picture is still loading.
 */
export function drawCrowdPerson(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  ground: number,
  heightPx: number,
  time: number,
  seed: number,
  faceRight: boolean,
  excited = false
): boolean {
  const p = CROWD[name];
  const img = p && crowdImage(name);
  if (!img) return false;
  const fps = excited ? 6 : 2.6 + (seed % 7) * 0.12;
  const frame = SEQ[Math.floor(time * fps + seed * 1.37) % SEQ.length];
  const h = heightPx;
  const w = (p.fw / CROWD_FRAME_H) * h;
  ctx.save();
  ctx.translate(x, ground);
  if (!faceRight) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.3, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(img, frame * p.fw, 0, p.fw, CROWD_FRAME_H, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}
