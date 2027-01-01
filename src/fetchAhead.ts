/**
 * iPhone / iPad: get the files of what comes next, without unpacking them.
 *
 * Everywhere else a stage start also prepares the section after it (jets, run & gun, panorama, 3D bosses) and the next
 * stage's textures, so the hand-off is instant. Unpacked, all that is a few hundred MB that lie unused for the whole
 * stage. On an iPhone the files only go into the browser's cache, one after the other; the section or stage unpacks
 * them behind its own loading screen.
 */
import { LEAN_PICTURES } from './picturePool';

const M = (f: string) => `/assets/models/${f}.glb`;
const SHMUP = (f: string) => `/sprites/shmup/${f}.webp`;
const CONTRA = (f: string) => `/sprites/contra/${f}.webp`;

/** files of the section that follows a stage (only a head start: one that is missing here loads when it is needed) */
export const SECTION_FILES: Record<'1-2' | '2-2' | '3-1', string[]> = {
  '1-2': [
    SHMUP('stage1_2_jungle_cloud_bg'), SHMUP('stage1_2_cloud_layer'), SHMUP('enemy_planes_top_gigawing'),
    SHMUP('jet_player2_crimson'), SHMUP('jet_player3_blue'), SHMUP('jet_player4_emerald'),
    M('player1_fighter_jet'), M('boss_vulture_lite'), M('enemy_squad'), M('air_force_one_lite'),
  ],
  '2-2': [
    ...['saroj', 'kiran', 'striker', 'khukuri'].flatMap((h) => [CONTRA(`${h}_contra`), CONTRA(`${h}_contra_walk`), CONTRA(`${h}_contra_rundiag`)]),
    CONTRA('contra_shootup'), CONTRA('enemy_contra_alien_runner'), CONTRA('stage2_2_terrain_foliage'),
    M('stage2_2_raptor'), M('stage2_2_stego'), M('stage2_2_trike'), M('stage2_2_bridge'),
    M('stage2_2_soldier'), M('stage2_2_soldier_f'), M('stage2_2_soldier_scifi'), M('stage2_2_gun_rifle'), M('stage2_2_gun_blaster'), M('stage2_2_gun_heavy'),
    M('stage2_2_krampus_lite'), M('stage2_2_golem_lite'),
  ],
  '3-1': [
    SHMUP('enemy_planes_side_pulstar'), SHMUP('jet_side_player2_crimson'), SHMUP('jet_side_player3_blue'), SHMUP('jet_side_player4_emerald'),
    M('player1_fighter_jet'), M('boss_ember_lite'), M('enemy_squad'), M('sanctum_dragon_boss'),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => `/assets/stage3_2_bg/${i}.jpg`),
  ],
};

const asked = new Set<string>();
let chain: Promise<unknown> = Promise.resolve();

/** download these quietly, one at a time, and keep nothing */
export function fetchAhead(urls: string[]): void {
  for (const u of urls) {
    if (asked.has(u)) continue;
    asked.add(u);
    chain = chain.then(() =>
      fetch(u)
        .then((r) => r.arrayBuffer())
        .catch(() => asked.delete(u))
    );
  }
}

/** the section after this stage: prepared now (computers), or only downloaded (iPhones) */
export function readySection(section: '1-2' | '2-2' | '3-1', prepare: () => void): void {
  if (LEAN_PICTURES) fetchAhead(SECTION_FILES[section]);
  else prepare();
}
