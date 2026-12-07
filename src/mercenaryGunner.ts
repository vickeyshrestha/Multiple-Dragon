/**
 * Mercenary shotgunner: bald, sunglasses, lit cigarette, 1990s digitized-photo look.
 * Frames come from enemy_shotgun_bald_walk.png / enemy_shotgun_bald_combat.png (2 rows x 4 cols each). They were
 * chroma-keyed offline (#00FF00 removed with a 1 px edge de-spill, the painted smoke wisp cut so the live cigarette
 * smoke can take over), cropped to each figure and shipped at 50 % as public/sprites/gunner_bald/*.png, so there is
 * zero per-frame keying work. Each frame carries its torso centre x (no sideways slide between poses), the boot
 * baseline is the crop's bottom edge (planted flush on groundY), plus the cigarette tip and barrel muzzle.
 * Every frame faces right; the engine mirrors them for facing left.
 */
export interface GunnerFrame {
  img: HTMLImageElement;
  w: number;
  h: number;
  /** torso centre x from the frame's left edge (source px) */
  cx: number;
  /** cigarette tip (source px from the frame's top-left) */
  cig: [number, number];
  /** barrel tip (source px from the frame's top-left) */
  muz: [number, number];
}

// [w, h, cx, cigX, cigY, muzX, muzY]
const WALK: number[][] = [
  [218, 363, 88.0, 121, 47, 217, 157], [224, 358, 97.0, 120, 44, 223, 157], [208, 358, 82.0, 104, 43, 206, 156], [241, 363, 111.0, 139, 44, 240, 157],
  [224, 364, 95.0, 121, 43, 223, 156], [220, 360, 93.0, 117, 43, 219, 157], [203, 365, 77.0, 100, 43, 202, 157], [240, 366, 111.0, 146, 47, 238, 157],
];
const COMBAT: number[][] = [
  [205, 343, 77.0, 114, 44, 203, 48], [213, 340, 82.0, 127, 47, 211, 42], [258, 332, 80.0, 90, 40, 257, 41], [260, 338, 82.0, 116, 45, 259, 47],
  [289, 334, 78.0, 107, 45, 286, 90], [214, 313, 88.0, 71, 37, 212, 17], [215, 319, 92.0, 65, 32, 213, 29], [336, 85, 167.5, 30, 4, 334, 42],
];

/** combat sheet poses */
export const GUNNER_POSE = {
  guard: 0, // shotgun across the chest
  pump: 1, // racking the fore-end
  raise: 2, // coming up to the shoulder, dead level
  aim: 3, // locked 180 deg horizontal aim (laser telegraph)
  fire: 4, // blast with muzzle flash
  recoil: 5, // shoulder kicked back
  hurt: 6, // staggered back
  dead: 7, // flat on his back
} as const;

/** world px per source px: the ~363 px standing frames land at the old 3D gunner's ~186 px height */
export const GUNNER_SCALE = 186 / 363;
/** world px (at depth scale 1) covered by one full 8-frame stride, so the boots never skate */
export const GUNNER_STRIDE_PX = 104;

let walk: GunnerFrame[] | null = null;
let combat: GunnerFrame[] | null = null;
let loading: Promise<boolean> | null = null;

export function gunnerSpritesReady(): boolean {
  return walk !== null && combat !== null;
}

export function getGunnerWalkFrame(cycles: number): GunnerFrame | null {
  if (!walk) return null;
  const i = Math.floor((((cycles % 1) + 1) % 1) * walk.length) % walk.length;
  return walk[i];
}

export function getGunnerCombatFrame(i: number): GunnerFrame | null {
  return combat?.[i] ?? null;
}

const loadSet = (sheet: string, table: number[][]): Promise<GunnerFrame[]> =>
  Promise.all(
    table.map(
      ([w, h, cx, cigX, cigY, muzX, muzY], i) =>
        new Promise<GunnerFrame>((resolve, reject) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            const done = () => resolve({ img, w, h, cx, cig: [cigX, cigY], muz: [muzX, muzY] });
            img.decode().then(done, done);
          };
          img.onerror = () => reject(new Error(`gunner frame ${sheet}_${i}`));
          img.src = `/sprites/gunner_bald/${sheet}_${i}.png`;
        })
    )
  );

/** Load + decode all 16 frames once (call at stage start; spawns queue until this resolves). */
export function ensureGunnerSprites(): Promise<boolean> {
  if (gunnerSpritesReady()) return Promise.resolve(true);
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (!loading) {
    loading = Promise.all([loadSet('walk', WALK), loadSet('combat', COMBAT)])
      .then(([w, c]) => {
        walk = w;
        combat = c;
        return true;
      })
      .catch((err) => {
        console.warn('[gunner] sprite load failed', err);
        loading = null;
        return false;
      });
  }
  return loading;
}
