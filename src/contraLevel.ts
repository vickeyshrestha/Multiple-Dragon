/**
 * Stage 2-2 layout: Pokhara lakeside -> Sarangkot ridge outpost -> Seti river gorge -> ancient ruins, about 27 km of
 * world units. Pure data: platforms (ground, drop-through ledges, exploding bridges), water lanes, destructible props
 * and camera-x cues (arenas that lock the screen, placed spawns, radio beats, zone changes, the two bosses).
 */

/** ground surface / water surface / water floor (feet of a wading hero) */
export const GY = 560;
export const WS = 604;
export const WF = 676;
export const VH = 720;

export type PlatKind = 'grass' | 'rock' | 'wood' | 'stone' | 'metal' | 'bridge' | 'floor';
export interface Plat {
  id: number;
  x0: number;
  x1: number;
  y: number;
  /** drop-through (down + jump) ledges and docks */
  oneWay: boolean;
  /** ground slabs: solid walls to anyone below their top (shore edges) */
  ground: boolean;
  kind: PlatKind;
  thick: number;
  alive: boolean;
  /** exploding bridge: segment index and its fuse (s, -1 = armed but not lit) */
  fuse: number;
}
export interface Water { x0: number; x1: number; deep: boolean }
export type ObstKind = 'crate' | 'sandbag' | 'barrel' | 'barrier';
export interface ObstDef { kind: ObstKind; x: number; y: number }

export type EType = 'raptor' | 'dilo' | 'trike' | 'ankylo' | 'ptero' | 'trooper' | 'orb' | 'pod' | 'crawler' | 'drone' | 'turret' | 'alien';
export type CapKind = 'S' | 'L' | 'H' | 'B' | 'C';
export interface SpawnSpec {
  t: EType;
  /** R / L = enter from that screen edge; a number = absolute world x */
  at: 'R' | 'L' | number;
  /** absolute feet y for placed enemies (defaults to the ground / flight band) */
  y?: number;
  n?: number;
  /** seconds between members of the group */
  gap?: number;
  drop?: CapKind;
  runner?: boolean;
}
export type RadioId =
  | 'kickoff' | 'kickoff2' | 'ambush' | 'stealth' | 'bridge' | 'zoneB' | 'outpost' | 'midIn' | 'midHalf' | 'midDown'
  | 'zoneC' | 'river' | 'zoneD' | 'ruins' | 'finalPush' | 'bossIn' | 'bossHalf' | 'bossDown'
  | 'lore1' | 'lore2' | 'lore3' | 'lore4' | 'lore5' | 'lore6' | 'lore7' | 'midTalk1' | 'midTalk2' | 'midTalk3';
export type Cue =
  | { x: number; k: 'arena'; waves: SpawnSpec[][]; done?: boolean }
  | { x: number; k: 'spawn'; s: SpawnSpec[]; done?: boolean }
  | { x: number; k: 'radio'; id: RadioId; done?: boolean }
  | { x: number; k: 'zone'; zone: 0 | 1 | 2 | 3; done?: boolean }
  | { x: number; k: 'trickle'; mix: EType[]; every: number; done?: boolean }
  | { x: number; k: 'drone'; drop: CapKind; done?: boolean }
  | { x: number; k: 'mid'; done?: boolean }
  | { x: number; k: 'final'; done?: boolean };

export interface Deco { img: 'tal_barahi' | 'shanti_stupa' | 'sarangkot' | 'bindhyabasini'; x: number; y: number; h: number }
export interface Level {
  plats: Plat[];
  water: Water[];
  obst: ObstDef[];
  cues: Cue[];
  deco: Deco[];
  /** camera x where each zone's sky / scenery takes over */
  zoneX: number[];
  end: number;
  midX: number;
  finalX: number;
}

export const ZONE_NAMES = ['PHEWA LAKESIDE', 'SARANGKOT RIDGE OUTPOST', 'SETI RIVER GORGE', 'ANCIENT RUINS OF BEGNAS'];

export function buildLevel(): Level {
  const plats: Plat[] = [];
  const water: Water[] = [];
  const obst: ObstDef[] = [];
  const cues: Cue[] = [];
  let id = 1;
  const plat = (x0: number, x1: number, y: number, kind: PlatKind, oneWay: boolean, ground: boolean, thick: number) => {
    const p: Plat = { id: id++, x0, x1, y, oneWay, ground, kind, thick, alive: true, fuse: -2 };
    plats.push(p);
    return p;
  };
  const ground = (x0: number, x1: number, kind: PlatKind = 'grass') => plat(x0, x1, GY, kind, false, true, VH - GY);
  const ledge = (x0: number, x1: number, y: number, kind: PlatKind = 'grass') => plat(x0, x1, y, kind, true, false, kind === 'wood' ? 16 : 44);
  const lake = (x0: number, x1: number, deep = false) => {
    water.push({ x0, x1, deep });
    plat(x0, x1, WF, 'floor', false, false, 0);
  };
  /** Contra-style exploding wooden bridge at ground level: 140-unit segments over water */
  const bridge = (x0: number, x1: number) => {
    lake(x0, x1);
    for (let x = x0; x < x1; x += 140) {
      const p = plat(x, Math.min(x1, x + 140), GY, 'bridge', false, false, 18);
      p.fuse = -1;
    }
  };
  const o = (kind: ObstKind, x: number, y = GY) => obst.push({ kind, x, y });
  const arena = (x: number, waves: SpawnSpec[][]) => cues.push({ x, k: 'arena', waves });
  const spawn = (x: number, s: SpawnSpec[]) => cues.push({ x, k: 'spawn', s });
  const radio = (x: number, rid: RadioId) => cues.push({ x, k: 'radio', id: rid });
  const R = (t: EType, n = 1, gap = 0.7, extra: Partial<SpawnSpec> = {}): SpawnSpec => ({ t, at: 'R', n, gap, ...extra });
  const Lf = (t: EType, n = 1, gap = 0.7, extra: Partial<SpawnSpec> = {}): SpawnSpec => ({ t, at: 'L', n, gap, ...extra });
  const P = (t: EType, x: number, y?: number, extra: Partial<SpawnSpec> = {}): SpawnSpec => ({ t, at: x, y, ...extra });

  // ================================================================ ZONE A: PHEWA LAKESIDE
  cues.push({ x: 0, k: 'zone', zone: 0 });
  radio(40, 'kickoff');
  radio(900, 'kickoff2');
  cues.push({ x: 300, k: 'trickle', mix: ['trooper', 'trooper', 'raptor'], every: 3.2 });
  ground(-600, 1700);
  ledge(620, 980, 430);
  ledge(1180, 1560, 430);
  ledge(1300, 1500, 310, 'rock');
  o('crate', 880);
  o('barrel', 1460);
  spawn(1200, [P('trooper', 1350, 310), P('trooper', 1500, 430)]);
  cues.push({ x: 1300, k: 'drone', drop: 'S' });
  lake(1700, 2500);
  ledge(1840, 2180, 470, 'grass');
  ground(2500, 3700);
  ledge(2700, 3150, 430);
  ledge(3250, 3650, 330, 'rock');
  o('sandbag', 3060);
  o('crate', 3420);
  radio(1700, 'lore1');
  radio(2350, 'ambush');
  arena(2500, [
    [R('trooper', 3, 0.8), R('raptor', 2, 1.2)],
    [Lf('raptor', 2, 0.9), R('raptor', 2, 0.9), R('ptero', 2, 1.5)],
    [P('trooper', 2900, 430), P('trooper', 3500, 330), P('dilo', 3050, 430), R('raptor', 2, 1)],
  ]);
  bridge(3700, 4320);
  radio(3500, 'bridge');
  ground(4320, 6000);
  ledge(4500, 4900, 430);
  ledge(4950, 5350, 320, 'rock');
  ledge(5500, 5900, 430);
  o('crate', 4560);
  o('sandbag', 5420);
  spawn(4300, [P('pod', 4760), P('pod', 5160, 320)]);
  arena(5000, [
    [P('dilo', 5560, 430), P('dilo', 5840, 430), R('trooper', 3, 0.9)],
    [R('orb', 2, 1.6), R('raptor', 3, 0.8)],
    [Lf('alien', 3, 0.6), R('trooper', 2, 1), P('turret', 5320, 320)],
  ]);
  radio(4700, 'lore2');
  radio(5900, 'stealth');
  lake(6000, 6900, true);
  ledge(6200, 6480, 450, 'grass');
  spawn(6000, [R('orb', 2, 2.2), R('ptero', 3, 1.4)]);
  spawn(6450, [R('ptero', 2, 1.2), R('orb', 1)]);
  ground(6900, 7800);
  o('barrel', 7300);
  arena(7000, [
    [R('trike', 1), R('raptor', 2, 1.2)],
    [R('trooper', 4, 0.7), R('ptero', 2, 1.5)],
  ]);

  // ================================================================ ZONE B: SARANGKOT RIDGE OUTPOST
  cues.push({ x: 7700, k: 'zone', zone: 1 });
  radio(7750, 'zoneB');
  cues.push({ x: 7750, k: 'trickle', mix: ['trooper', 'raptor', 'trooper', 'ptero'], every: 3.0 });
  ground(7800, 9800, 'rock');
  ledge(7950, 8350, 430, 'rock');
  ledge(8450, 8850, 310, 'rock');
  ledge(8950, 9400, 430, 'stone');
  o('sandbag', 8200);
  o('barrier', 8760);
  o('crate', 9120);
  o('barrel', 9320);
  cues.push({ x: 4400, k: 'drone', drop: 'C' });
  cues.push({ x: 6600, k: 'drone', drop: 'L' });
  cues.push({ x: 8100, k: 'drone', drop: 'H' });
  radio(8500, 'outpost');
  radio(10600, 'lore3');
  arena(8700, [
    [P('trooper', 9000, 430), P('trooper', 9300, 430), R('trooper', 2, 0.8), P('turret', 8800, 310)],
    [R('raptor', 4, 0.7), P('dilo', 9300, 430)],
    [R('ankylo', 1), Lf('raptor', 2, 1)],
  ]);
  bridge(9800, 10360);
  ground(10360, 12600, 'rock');
  ledge(10500, 10950, 430, 'stone');
  ledge(11050, 11450, 320, 'stone');
  ledge(11550, 12000, 430, 'rock');
  ledge(12100, 12500, 330, 'rock');
  o('crate', 10720);
  o('sandbag', 11220);
  o('barrel', 11380);
  o('barrier', 11820);
  o('crate', 12320);
  arena(10500, [
    [R('trooper', 3, 0.8), R('orb', 1)],
    [R('trike', 1), P('pod', 11300, 320)],
    [R('ptero', 3, 1), R('raptor', 2, 1)],
  ]);
  cues.push({ x: 11400, k: 'drone', drop: 'L' });
  arena(12000, [
    [R('ankylo', 1), P('trooper', 12300, 330), R('trooper', 1)],
    [R('raptor', 3, 0.6), Lf('raptor', 2, 0.6)],
    [R('orb', 2, 1.4), P('dilo', 12200, 330), P('dilo', 12450, 330)],
  ]);
  // mid-boss arena
  ground(12600, 15000, 'rock');
  ledge(13380, 13680, 430, 'stone');
  ledge(13960, 14260, 430, 'stone');
  // a higher perch between them: room to clear Krampus's stampede and his shockwaves
  ledge(13730, 13910, 320, 'stone');
  radio(13050, 'midIn');
  cues.push({ x: 13200, k: 'mid' });

  // ================================================================ ZONE C: SETI RIVER GORGE
  cues.push({ x: 14700, k: 'zone', zone: 2 });
  radio(14750, 'zoneC');
  radio(16800, 'lore4');
  cues.push({ x: 14750, k: 'trickle', mix: ['trooper', 'raptor', 'ptero', 'alien'], every: 2.8 });
  lake(15000, 16200, true);
  ledge(15000, 16200, 440, 'stone');
  plat(15420, 15620, GY, 'rock', false, true, VH - GY);
  spawn(15000, [R('ptero', 3, 1.1), P('trooper', 15500, GY)]);
  ground(16200, 17400);
  ledge(16400, 16800, 430);
  ledge(16900, 17300, 320, 'rock');
  o('crate', 16600);
  spawn(16000, [P('pod', 16700, 430), P('pod', 17100, 320)]);
  arena(16300, [
    [R('trooper', 2, 1), Lf('alien', 2, 0.6)],
    [P('dilo', 16500, 430), R('dilo', 1), R('raptor', 3, 0.8)],
    [R('orb', 2, 1.5), R('trooper', 2, 1)],
  ]);
  bridge(17400, 18000);
  ground(18000, 19400, 'stone');
  ledge(18200, 18600, 430, 'stone');
  ledge(18700, 19100, 320, 'stone');
  o('barrel', 18900);
  o('sandbag', 19200);
  cues.push({ x: 15600, k: 'drone', drop: 'C' });
  cues.push({ x: 17800, k: 'drone', drop: 'S' });
  cues.push({ x: 19900, k: 'drone', drop: 'L' });
  arena(18300, [
    [R('ptero', 4, 0.9), R('trooper', 2, 1)],
    [R('trike', 1), Lf('trike', 1)],
    [R('raptor', 4, 0.6), Lf('alien', 3, 0.5)],
  ]);
  radio(19300, 'river');
  radio(20700, 'lore5');
  lake(19400, 20400, true);
  ledge(19700, 20100, 440, 'stone');
  spawn(19400, [R('orb', 2, 1.8), R('ptero', 3, 1.2), P('turret', 19900, 440)]);
  ground(20400, 22000);
  o('crate', 20500);
  o('barrier', 21000);
  arena(20600, [
    [R('ankylo', 1), R('trooper', 3, 0.8)],
    [R('raptor', 3, 0.7), P('dilo', 21200, GY), R('dilo', 1)],
    [R('orb', 3, 1.2), R('ptero', 2, 1)],
  ]);
  cues.push({ x: 21300, k: 'drone', drop: 'B' });

  // ================================================================ ZONE D: ANCIENT RUINS OF BEGNAS
  // biomech alien runners: waves of 2-5 off the right edge and dropping from ledges (Zones A-C)
  spawn(2000, [R('alien', 3, 0.45)]);
  spawn(2650, [P('alien', 2900, 430), P('alien', 3050, 430), P('alien', 3500, 330)]);
  spawn(4400, [R('alien', 2, 0.5), P('alien', 5150, 320), P('alien', 5250, 320)]);
  spawn(7900, [R('alien', 4, 0.4)]);
  spawn(8400, [P('alien', 8700, 310), P('alien', 8800, 310), P('alien', 9200, 430)]);
  spawn(11000, [P('alien', 11300, 320), P('alien', 11400, 320), R('alien', 3, 0.45)]);
  spawn(13200, [R('alien', 5, 0.38)]);
  spawn(16600, [P('alien', 17100, 320), P('alien', 17200, 320), R('alien', 2, 0.5)]);
  spawn(18400, [P('alien', 18900, 320), P('alien', 19000, 320), P('alien', 18450, 430), R('alien', 2, 0.5)]);
  spawn(20800, [R('alien', 4, 0.42)]);

  cues.push({ x: 21900, k: 'zone', zone: 3 });
  radio(21950, 'zoneD');
  cues.push({ x: 21950, k: 'trickle', mix: ['trooper', 'raptor', 'alien', 'ptero', 'trooper'], every: 2.6 });
  ground(22000, 24000, 'stone');
  ledge(22200, 22600, 430, 'stone');
  ledge(22700, 23100, 310, 'stone');
  ledge(23300, 23800, 430, 'stone');
  o('barrier', 22500);
  o('barrel', 22650);
  o('crate', 23200);
  o('barrier', 23600);
  spawn(22000, [P('pod', 22400, 430), P('pod', 22900, 310), P('pod', 23500, 430)]);
  radio(22300, 'ruins');
  radio(24000, 'lore6');
  radio(25600, 'lore7');
  arena(22400, [
    [R('trooper', 4, 0.7)],
    [R('trike', 1), R('raptor', 3, 0.8)],
    [R('orb', 2, 1.4), R('ptero', 3, 1)],
  ]);
  bridge(24000, 24620);
  ground(24620, 26800, 'stone');
  ledge(24800, 25200, 430, 'stone');
  ledge(25300, 25700, 320, 'stone');
  ledge(25900, 26400, 430, 'stone');
  o('crate', 24900);
  o('sandbag', 25750);
  o('barrel', 26000);
  cues.push({ x: 23100, k: 'drone', drop: 'C' });
  cues.push({ x: 24600, k: 'drone', drop: 'S' });
  cues.push({ x: 26300, k: 'drone', drop: 'L' });
  arena(25000, [
    [R('ankylo', 1), Lf('ankylo', 1)],
    [R('trooper', 5, 0.6), R('orb', 1), P('turret', 25500, 320)],
    [R('raptor', 4, 0.5), Lf('raptor', 2, 0.6)],
  ]);
  arena(26400, [
    [R('dilo', 2, 1), R('ptero', 3, 1)],
    [R('trike', 2, 2.2), Lf('alien', 4, 0.5)],
  ]);
  radio(26900, 'finalPush');
  ground(26800, 27420, 'stone');
  // final arena: a hiding pool on the left, high ground on the right where the Rex stands
  lake(27420, 27800);
  ground(27800, 30500, 'stone');
  ledge(27860, 28160, 430, 'stone');
  ledge(28220, 28470, 320, 'stone');
  cues.push({ x: 27400, k: 'final' });

  cues.sort((a, b) => a.x - b.x);
  return {
    plats,
    water,
    obst,
    cues,
    deco: [
      { img: 'tal_barahi', x: 820, y: 0.66, h: 0.3 },
      { img: 'shanti_stupa', x: 3200, y: 0.52, h: 0.36 },
      { img: 'sarangkot', x: 4900, y: 0.5, h: 0.34 },
      { img: 'bindhyabasini', x: 7400, y: 0.54, h: 0.36 },
    ],
    zoneX: [0, 7700, 14700, 21900],
    end: 30500,
    midX: 13200,
    finalX: 27400,
  };
}
