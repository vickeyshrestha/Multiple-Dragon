/**
 * Stage texture preloader: fetches + decodes every ground / terrain / cliff texture a stage needs BEFORE it is shown,
 * and registers the decoded images in THREE.Cache, so each 3D layer's TextureLoader gets its image on the very next
 * tick instead of streaming multi-MB PNGs in while the stage is already playing (late-popping ground).
 * Plain 2D users (cutscene cliff, paddy field) read the same decoded images through getPreloadedImage().
 */
import * as THREE from 'three';
import { forestStreetTextures, hasForestStreet } from './forestRoad3d';
import { ensureWindTree } from './windTree';
import { ensureStreetMusicians } from './streetMusicians';
import { ensureKathmanduFlowers } from './kathmanduFlowers';
import { ensureChickenModel } from './chicken3d';
import { isIPhone } from './graphicsSettings';
import { LEAN_PICTURES } from './picturePool';
import { fetchAhead } from './fetchAhead';

const T = (f: string) => `/textures/${f}`;
const STAGE123 = [
  T('himalayan_mountain_night_albedo.png'),
  T('himalayan_mountain_night_normal.png'),
  T('golden_himalayan_mountain_albedo.png'),
  T('night_blue_mountain_albedo.png'),
  T('night_blue_mountain_bump.png'),
  T('himalayan_snowcap_albedo.png'),
  T('stone_kerb.webp'), // drawn by stoneKerb.ts
];
const CHITWAN = [
  T('chitwan_hills_albedo.png'),
  T('chitwan_hills_bump.png'),
  T('chitwan_cloud_01.png'),
  T('chitwan_cloud_02.png'),
  T('chitwan_cloud_03.png'),
  T('chitwan_cloud_04.png'),
  T('chitwan_road_albedo.png'),
  T('chitwan_road_bump.png'),
  T('chitwan_road_albedo_2.png'),
  T('chitwan_road_bump_2.png'),
  T('chitwan_road_albedo_3.png'),
  T('chitwan_road_bump_3.png'),
  T('chitwan_road_albedo_4.png'),
  T('chitwan_road_bump_4.png'),
];
export const STAGE_TEXTURES: Record<number, string[]> = {
  1: [...STAGE123, T('newari_houses.webp'), T('narayanhiti.webp')], // drawn by newariHouses.ts and palace.ts
  2: [...STAGE123, T('lakeside_houses.webp'), T('bat_cave.webp')], // bat_cave: batCave.ts
  3: [...STAGE123, T('lakeside_houses.webp'), T('ciya_tower.webp'), T('bat_cave.webp')], // bat_cave: the bats outside the elevator glass // drawn by ciyaTower.ts
  4: [...CHITWAN, T('stage4_chitwan_paddy_ground.jpg'), T('chitwan_houses_1.webp?v=3'), T('chitwan_houses_2.webp?v=3'), T('chitwan_hotel.webp?v=3')], // houses + lodge: chitwanHouses.ts
  5: [
    T('himalayan_snow_albedo.png'),
    T('himalayan_snow_normal.png'),
    T('himalayan_snow_roughness.png'),
    T('himalayan_mountain_albedo.png'),
    T('himalayan_mountain_normal.png'),
    T('himalayan_mountain_roughness_ao.png'),
    T('himalaya_houses_1.webp'), // the village: himalayaHouses.ts
    T('himalaya_houses_2.webp'),
    T('ice_chasm_opening.png'),
    T('ice_cave_floor_albedo.png'),
    T('ice_cave_wall_albedo.png'),
    // the Quesadilla ocean-leap ending reuses the Chitwan hills / clouds / textured cliff
    ...CHITWAN,
  ],
};

const images = new Map<string, Promise<HTMLImageElement | null>>();
THREE.Cache.enabled = true;
// The cache is for the stage textures above. Two things must not pile up in it for the whole session:
// - a glTF model's own pictures load from one-off blob: URLs that are never asked for again (a pure leak, everywhere);
// - on iPhones, every downloaded model file (the browser's HTTP cache has them anyway; Safari kills a tab that holds too much).
const cacheAdd = THREE.Cache.add.bind(THREE.Cache);
const iphone = isIPhone();
THREE.Cache.add = (key: string, file: unknown): void => {
  if (key.startsWith('image:blob:')) return;
  if (iphone && key.startsWith('file:')) return;
  cacheAdd(key, file);
};

/** the textures a stage uses (its 3D layers and the 2D pictures drawn from them) */
function stageList(stage: number): string[] {
  const road = hasForestStreet(stage) ? forestStreetTextures() : stage === 1 ? [T('urban_asphalt_albedo.png'), T('urban_asphalt_bump.png')] : [];
  return [...(STAGE_TEXTURES[stage] ?? []), ...road];
}

/**
 * iPhone memory: a new stage starts, so let the decoded textures of every other stage go (this one stays, and where the next is prepared early that one too).
 * Played again, a stage just downloads them again behind its loading screen. Not on computers.
 */
export function releaseOtherStageTextures(stage: number): void {
  if (!iphone) return;
  const keep = new Set([...stageList(stage), ...(LEAN_PICTURES ? [] : stageList(stage + 1))]);
  for (const url of [...images.keys()]) {
    if (!keep.has(url)) images.delete(url);
  }
  // also pictures the 3D layers fetched by themselves (TextureLoader): they are cached under the same key
  for (const key of Object.keys(THREE.Cache.files)) {
    if (key.startsWith('image:') && !keep.has(key.slice(6))) THREE.Cache.remove(key);
  }
}

function loadOne(url: string): Promise<HTMLImageElement | null> {
  let p = images.get(url);
  if (p) return p;
  p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const done = () => {
        THREE.Cache.add(`image:${url}`, img);
        resolve(img);
      };
      img.decode().then(done, done);
    };
    img.onerror = () => {
      images.delete(url);
      resolve(null);
    };
    img.src = url;
  });
  images.set(url, p);
  return p;
}

/** Fetch + decode a stage's textures (resolves when all are ready, or after `timeoutMs` so a slow link never hangs). */
export function preloadStageTextures(stage: number, timeoutMs = 12000): Promise<void> {
  const list = stageList(stage);
  const jobs: Promise<unknown>[] = list.map(loadOne);
  if (stage === 1 || stage === 2 || stage === 3) jobs.push(ensureWindTree('street'), ensureKathmanduFlowers()); // street trees + flowers ready before the stage appears
  if (stage === 4) jobs.push(ensureChickenModel(), ensureWindTree('chitwan')); // Chitwan street chickens
  if (stage === 1 || stage === 2) jobs.push(ensureStreetMusicians()); // background street musicians
  const all = Promise.all(jobs).then(() => undefined);
  return Promise.race([all, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}

/** Decoded image if it has been preloaded (null otherwise; never starts a download by itself). */
export function getPreloadedImage(url: string): HTMLImageElement | null {
  const img = THREE.Cache.get(`image:${url}`) as HTMLImageElement | undefined;
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

/** Warm the next stage in the background while the current one plays (iPhones only download it: fetchAhead.ts). */
export function warmNextStageTextures(stage: number): void {
  if (LEAN_PICTURES) fetchAhead(stageList(stage));
  else warmStageTextures(stage);
}

/** Load a stage's textures in the background. */
export function warmStageTextures(stage: number): void {
  void preloadStageTextures(stage, 60000);
}
