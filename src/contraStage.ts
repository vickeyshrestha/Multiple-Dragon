/**
 * STAGE 2-2: "PHEWA JURASSIC RUN" - a side-scrolling run-and-gun bridging Stage 2 (Pokhara) and Stage 3 (Ciya Cafe).
 * Self-contained like the jet stages: the engine hands it the canvas, per-player input and a finish callback.
 *
 * - heroes: the four chroma-keyed 2x4 <hero>_contra sheets (idle, run A/B, run-fire, aim up, jump, crouch, hurt)
 * - 8-way aim + fire, jump, drop through ledges (down + jump), crouch, screen-clear bombs; [S] spread, [L] rapid
 *   piercing laser, [H] heavy machine gun, [B] extra bomb capsules from supply drones and crates
 * - bottom water lanes: wade, or hold DOWN to dive (hidden from gunfire) with a short grace window on surfacing
 * - multi-tier drop-through ledges, exploding bridges, crates / sandbags / barrels / alien barriers
 * - raptors, dilophosaurs, armored triceratops & ankylosaurs, pterosaurs, alien troopers, recon orbs, pods, crawlers,
 *   supply gunships and cliff turrets; 13 locked arenas, VAJRA-NAG the live 3D crystal storm dragon mid-boss and
 *   MAHA-MRIGA, THE ANTLERED SPIRIT: a live 3D spirit stag (spiritStag3d) that fights with agile melee
 * - Star Fox-style radio banter (ShmupRadio HTML overlay)
 * Everything is pooled; creatures, bosses, scenery tiles and patterns are pre-rendered once.
 */
import { alienSprites, blit, bossPortrait, creatureArt, HERO_H, heroRunDiag, heroSheet, heroUp, heroWalk, terrainArt, warmAlien, warmHeroSheets, warmTerrain, type CreatureArt, type HeroFrame, type HeroSheet, type Spr, type TerrainArt } from './contraArt';
import { buildLevel, GY, VH, WF, WS, ZONE_NAMES, type CapKind, type Cue, type EType, type Level, type ObstKind, type Plat, type RadioId, type SpawnSpec } from './contraLevel';
import { RetroWaterShader } from './waterShader';
import { ShmupRadio, type RadioLine } from './shmupRadio';
import { dinoFrames, dinoFramesSettled, ensureDinoFrames } from './dino3d';
import { promiseStep, ShmupLoader, type WarmStep } from './shmupLoader';
import { offCanvasCacheReset, onCanvasCacheReset } from './canvasReset';
import { ensureSoldierFrames, soldierFrames, soldierFramesSettled } from './soldier3d';
import { bridgeArt, bridgeArtSettled, ensureBridgeArt } from './bridge3d';
import { dragonMouth, dragonPoint, DRAGON_BOX, dragonSettled, ensureDragonModel, renderDragon, type DragonPose } from './stormDragon3d';
import { ensureStagModel, renderStag, STAG_BOX, STAG_CY, STAG_SCALE, stagPoint, stagSettled, type StagPose } from './spiritStag3d';
import type { ShmupHost, ShmupPilotInfo } from './shmupStage';
import type { FighterId } from './types';

export interface ContraHost extends ShmupHost {
  /** held buttons for a slot (jump / bomb are edge-detected here) */
  buttons(slotIdx: number): { fire: boolean; jump: boolean; bomb: boolean; lock: boolean };
  /** launched from Dev Mode: number keys swap weapons, I = invulnerable, 8 / 9 = warp to the bosses */
  devTools: boolean;
  /** Stage 2-1's lane top (host view px): the Pokhara backdrop's lakeshore line */
  pokharaLaneTop(): number;
  /** draw Stage 2-1's night Pokhara backdrop (sky traffic, moonlit 3D range, Phewa lake, rain / clouds behind) in host view px */
  pokharaBackdrop(ctx: CanvasRenderingContext2D, cameraX: number): void;
  /** Stage 2-1's foreground weather (rain streaks, wind-blown leaves) in host view px */
  pokharaForeground(ctx: CanvasRenderingContext2D): void;
  /** is it raining in the shared Pokhara weather (drives the rain splash rings) */
  pokharaRaining(): boolean;
}

const TAU = Math.PI * 2;
/** regular enemies never show a health bar (only the bosses do) */
const SHOW_ENEMY_HP = false as boolean;
const TOUCH_UI = typeof window !== 'undefined' && 'ontouchstart' in window;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const R = Math.random;

const PROPS = {
  tal_barahi: '/sprites/props/landmarks_pokhara/tal_barahi.png',
  shanti_stupa: '/sprites/props/landmarks_pokhara/shanti_stupa.png',
  sarangkot: '/sprites/props/landmarks_pokhara/sarangkot.png',
  bindhyabasini: '/sprites/props/landmarks_pokhara/bindhyabasini.png',
  boats: '/sprites/props/pokhara_boats.png',
  crate: '/sprites/props/prop_crate.png',
  momo: '/sprites/props/prop_momo_plate.png',
  chiya: '/sprites/props/prop_chiya.png',
  rupee: '/sprites/props/prop_rupee.png',
  gold: '/sprites/props/prop_gold.png',
  pulstar: '/sprites/shmup/enemy_planes_side_pulstar.webp',
};
type PropKey = keyof typeof PROPS;
const imgCache = new Map<string, HTMLImageElement>();
function img(src: string): HTMLImageElement {
  let i = imgCache.get(src);
  if (!i) {
    i = new Image();
    i.decoding = 'async';
    i.src = src;
    imgCache.set(src, i);
  }
  return i;
}
const ready = (i: HTMLImageElement | null | undefined): i is HTMLImageElement => !!i && i.complete && i.naturalWidth > 0;
const prop = (k: PropKey) => img(PROPS[k]);

/** Warm every Stage 2-2 asset (call when Stage 2 starts so the hand-off is instant). */
export function ensureContraAssets(): void {
  warmHeroSheets();
  warmAlien();
  warmTerrain();
  (Object.keys(PROPS) as PropKey[]).forEach((k) => prop(k));
  ensureDinoFrames();
  ensureSoldierFrames(); // 3D soldiers (rigged + baked once)
  ensureBridgeArt(); // stone-arch bridge (baked once)
  // the boss models stream in later, as the player nears them (see update)
  window.setTimeout(() => creatureArt(), 1500);
}

// ------------------------------------------------------------------ tuning
const SPEED = 270;
const JUMP_V = 940;
const GRAV = 2500;
const HERO_W = 50;
const HP_MAX = 5;
const SHOT_SPEED = 1180;
/** turrets sit on a pedestal so the gun is above the crouching-shot line (no ground enemy below it but the crawler bugs) */
const TURRET_LIFT = 66;
type Weapon = 'N' | 'S' | 'L' | 'H' | 'C';
const FIRE_GAP: Record<Weapon, number> = { N: 0.11, S: 0.2, L: 0.075, H: 0.068, C: 0.14 };
const CAP_COLORS: Record<CapKind, string> = { S: '#f97316', L: '#22d3ee', H: '#facc15', B: '#c084fc', C: '#4ade80' };
const CAP_NAMES: Record<CapKind, string> = { S: 'SPREAD SHOT', L: 'RAPID LASER', H: 'HEAVY MACHINE GUN', B: 'SCREEN-CLEAR BOMB', C: 'ENEMY CHASER' };

interface ESpec { hp: number; w: number; h: number; score: number; fly?: boolean }
const SPEC: Record<EType, ESpec> = {
  raptor: { hp: 3, w: 182, h: 171, score: 200 }, // +40%
  dilo: { hp: 5, w: 64, h: 116, score: 300 },
  trike: { hp: 12, w: 420, h: 238, score: 1500 }, // +40%; takes ~12 hits (exempt from the one-hit rule)
  ankylo: { hp: 14, w: 300, h: 140, score: 2000 }, // the 3D stegosaurus: ~14 hits (exempt from the one-hit rule)
  ptero: { hp: 3, w: 96, h: 40, score: 250, fly: true },
  trooper: { hp: 2, w: 50, h: 165, score: 150 }, // 3D soldiers, human height
  orb: { hp: 6, w: 70, h: 46, score: 500, fly: true },
  pod: { hp: 12, w: 84, h: 120, score: 800 }, // 1.3x art
  crawler: { hp: 2, w: 56, h: 32, score: 150 },
  drone: { hp: 5, w: 120, h: 50, score: 600, fly: true },
  turret: { hp: 10, w: 56, h: 122, score: 700 }, // gun on a TURRET_LIFT pedestal
  alien: { hp: 1, w: 72, h: 112, score: 300 }, // biomech runner: tight torso/head box
};

// ------------------------------------------------------------------ pooled entities
interface Hero {
  info: ShmupPilotInfo;
  idx: number;
  fighter: FighterId;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  ground: Plat | null;
  dropId: number;
  dropT: number;
  aimX: number;
  aimY: number;
  crouch: boolean;
  firing: boolean;
  wet: boolean;
  sub: boolean;
  subT: number;
  grace: number;
  hp: number;
  invuln: number;
  hurtT: number;
  state: 'play' | 'dead';
  deadT: number;
  weapon: Weapon;
  bombs: number;
  fireCd: number;
  flashT: number;
  animT: number;
  /** walk-cycle phase in frames (8-frame walk sheet) */
  walkT: number;
  moving: boolean;
  prevJump: boolean;
  prevBomb: boolean;
  bubbleT: number;
  shotN: number;
}
interface Enemy {
  on: boolean;
  id: number;
  t: EType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  hp: number;
  max: number;
  w: number;
  h: number;
  flash: number;
  mode: string;
  modeT: number;
  fireT: number;
  animT: number;
  grounded: boolean;
  lock: boolean;
  runner: boolean;
  drop: CapKind | null;
  baseY: number;
  aim: number;
  burst: number;
  spawned: number;
  /** which 3D soldier model (troopers) */
  skin: number;
  /** gait phase in cycles (troopers) */
  ph: number;
  /** time spent standing in the lake / the sideways push of a hop out of it */
  wetT: number;
  hopVx: number;
  /** soldiers: cooldown between evasive hops */
  dodgeT: number;
}
interface Shot { on: boolean; x: number; y: number; vx: number; vy: number; dmg: number; kind: 0 | 1 | 2 | 3 | 4; life: number; owner: number; pierce: boolean; hits: number[] }
type BKind = 'plasma' | 'spit' | 'mortar' | 'wave' | 'rock' | 'flame' | 'acid';
interface EBul { on: boolean; x: number; y: number; vx: number; vy: number; r: number; kind: BKind; life: number; dmg: number; tx: number; ty: number; t: number }
interface Pick { on: boolean; kind: CapKind | 'hp' | 'rupee' | 'gold'; x: number; y: number; vx: number; vy: number; t: number; rest: boolean }
interface Spark { on: boolean; x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; g: number; s: number }
interface Boom { on: boolean; x: number; y: number; size: number; t: number; dur: number }
interface Debris { on: boolean; x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; h: number; c: string; life: number }
interface Ring { on: boolean; x: number; y: number; t: number; max: number }
interface Obst { kind: ObstKind; x: number; y: number; w: number; h: number; hp: number; max: number; alive: boolean; flash: number; plat: Plat | null }
function pool<T>(n: number, mk: () => T): T[] {
  const a: T[] = [];
  for (let i = 0; i < n; i++) a.push(mk());
  return a;
}
function take<T extends { on: boolean }>(arr: T[]): T | null {
  for (let i = 0; i < arr.length; i++) if (!arr[i].on) return arr[i];
  return null;
}

const FIGHTER_NAMES: Record<FighterId, string> = { saroj: 'SAROJ', kiran: 'KIRAN', striker: 'MANOJ', khukuri: 'ABHAS' };
const ALL_FIGHTERS: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];
const SLOT_COLORS = ['#facc15', '#38bdf8', '#f472b6', '#4ade80'];

// ------------------------------------------------------------------ radio script
type Who = 1 | 2 | 3 | 4 | 'DRAGON' | 'STAG';
/** radio portrait of the crystal dragon, cropped from a live 3D frame */
let dragonPortraitUrl = '';
/** radio portrait of the stag, cropped from its first live 3D frame */
let stagPortraitUrl = '';
const SCRIPT: Record<RadioId, Array<[Who, string]>> = {
  kickoff: [
    [1, "Pokhara's boss is down, but that Alienship slipped away toward Ciya Cafe! On foot this time, squad. Lock and load!"],
    [2, "On foot? It's thirty degrees and humid as a momo steamer out here. I'm going shirtless."],
    [3, "Bro, these sleeveless vests ARE shirtless. That's official Pokhara monsoon formal wear."],
    [4, 'Fine by me. This six-pack has been waiting all year for a lakeside photoshoot.'],
  ],
  kickoff2: [
    [1, 'Real talk... how much protein does it take to keep abs like these while fighting aliens?'],
    [3, 'Two plates of buff momo, one dal bhat and four cups of Ciya Cafe chiya. Per stage.'],
    [2, "Chiya isn't protein."],
    [3, 'It is if you put enough milk in it! Now flex and fire!'],
  ],
  ambush: [
    [4, 'Wait... are those DINOSAURS coming out of the lake reeds?!'],
    [2, 'Raptors! With aliens riding shotgun! Since when does Phewa Tal have a Jurassic section?!'],
    [1, 'Aim in eight directions! Up-diagonal for the ones on the ledges, and keep that trigger down!'],
  ],
  bridge: [
    [3, 'Old stone bridge ahead. Anybody else hear cracking?'],
    [4, "Don't stop on it! The aliens have been chewing through the supports!"],
  ],
  stealth: [
    [2, 'Deep water ahead, and those flying saucers are scanning the surface.'],
    [1, "Hold DOWN in the water to dive. They can't hit what they can't see. Pop up and shoot!"],
    [4, 'Great. My abs AND my hair get a wash. Two birds, one lake.'],
  ],
  zoneB: [
    [1, 'Sarangkot ridge! The aliens built an outpost right on the paragliding launch!'],
    [3, 'Soldiers in alien gear up on the ledges. Shoot them down before they shoot us down!'],
    [2, 'Those are Nepali army fatigues... but their eyes are glowing green. Mind control!'],
  ],
  outpost: [
    [4, "Alien glyphs painted on the rocks. Pretty sure that means 'keep out'."],
    [3, "Or 'chiya ahead'. Either way, I'm going through."],
  ],
  midIn: [
    ['DRAGON', 'KRRRAAASH! THE STORM ANSWERS TO VAJRA-NAG! YOUR LITTLE GUNS ARE THUNDER WITHOUT LIGHTNING!'],
    [2, "A crystal dragon over Phewa?! That's not in any trekking brochure!"],
    [1, 'When its crystals crackle it breathes lightning. Get underneath it or behind it! Aim for the head!'],
    [4, "If it flies back into the clouds we can't touch it. Keep moving, the sky's about to strike!"],
    [3, 'And if it screeches from off-screen, CROUCH. It swoops in low!'],
  ],
  midHalf: [
    ['DRAGON', 'YOU CRACK MY CRYSTALS?! THEN DANCE IN A THOUSAND BOLTS!'],
    [3, "Its whole body is sparking now! It's like Kathmandu load-shedding in reverse!"],
  ],
  midDown: [
    [2, 'The crystal dragon is going down! The purple crystals are shattering!'],
    ['DRAGON', 'THE SKY... IS QUIET AGAIN. GUARD YOUR MOUNTAIN, LITTLE ONES... THE STRANGERS ARE NOT DONE...'],
    [1, "It sank into the lake... like it's going back to sleep. Rest, old guardian."],
    [4, 'Supply drops on the ground! Grab everything!'],
    [1, 'The trail drops into the Seti gorge. Ciya Cafe is on the other side!'],
  ],
  zoneC: [
    [3, "The Seti gorge... the water's so white it looks like milk tea."],
    [2, "Don't drink it. It's full of alien eggs."],
    [4, "Then why is that raptor drinking it?! Don't answer that. Shoot!"],
  ],
  river: [
    [1, 'Another deep stretch. Dive to dodge the saucers!'],
    [3, 'All this swimming is turning my six-pack into a twelve-pack.'],
  ],
  zoneD: [
    [4, "Ancient ruins at Begnas... and they're glowing purple. That's never good."],
    [2, 'These ruins are older than the Kathmandu traffic jam. And the dinosaurs are angrier.'],
  ],
  ruins: [
    [1, "Alien biomass everywhere. This must be where they're breeding the dinosaurs!"],
    [3, 'Somebody call the Department of Archaeology. And an exterminator.'],
  ],
  lore1: [
    [2, 'Okay, serious question. HOW are there dinosaurs in Pokhara?'],
    [1, "That Alienship didn't just fly over Phewa. It hovered over the lake for hours before Stage 2-1."],
    [4, "Fishtail's blindspot... the one side of Machhapuchhre nobody's allowed to climb. Nobody would see a landing there."],
    [3, "So the aliens parked behind a sacred mountain and started a dino farm. Classic."],
  ],
  lore2: [
    [4, 'These raptors have scars... like stitches. Somebody built them.'],
    [1, 'Fossils. The Kali Gandaki gorge is full of ammonite fossils, the shaligram stones. The aliens must have dug deeper.'],
    [2, "They're cooking dinosaurs out of fossil DNA?! That's not science, that's a horror movie!"],
    [3, "A horror movie with a really good lake view."],
  ],
  lore3: [
    [3, 'Why do the aliens need dinosaurs anyway? They already have laser guns.'],
    [1, "Lasers run out of charge. Dinosaurs eat whatever's around and never stop. Cheap, tough foot soldiers."],
    [4, "And the soldiers? Some of those guys were trekking guides last week. I recognise the jacket."],
    [2, "Then aim for their weapons when you can. We bring them home after this."],
  ],
  lore4: [
    [2, "That crystal dragon back there... it wasn't alien. It spoke our language."],
    [4, "Vajra-Nag. My aaama used to tell stories about a storm serpent sleeping under Machhapuchhre, guarding the summit."],
    [1, "Guarding the blindspot. That's why the aliens landed there. They didn't hide from the dragon, they went FOR it."],
    [3, "So they woke up an ancient legend and pointed it at us. Rude."],
  ],
  lore5: [
    [1, "Its crystals were glowing the same purple as the Alienship's engines."],
    [2, "They're feeding on it. Using its storm to power something."],
    [4, "Which means whatever's left at the end of this trail is going to be even worse."],
  ],
  lore6: [
    [3, "These ruins weren't built by anybody I've heard of. Look at the carvings. Dragons... and stars falling."],
    [1, "Someone has seen this before. A long, long time ago."],
    [2, "Great. So the aliens aren't visiting. They're coming BACK."],
  ],
  lore7: [
    [4, "Purple vines everywhere. They're wrapping the whole forest."],
    [1, "Then the ruins are their nest. Every dinosaur we've fought started here."],
    [3, "Burn the nest, end the farm. Then chiya. Strictly in that order."],
  ],
  midTalk1: [
    [4, "Vajra-Nag! We're not your enemy! Those purple crystals on your back... they're ALIEN!"],
    ['DRAGON', 'SILENCE! THE SKY-STRANGERS FREED ME FROM A THOUSAND YEARS OF STONE. THEY GAVE ME NEW CRYSTALS. NEW THUNDER!'],
    [1, "They didn't free you, they put a leash on you! Shoot the crystals, squad!"],
  ],
  midTalk2: [
    [2, "Every crystal we crack, it's roaring less like a monster and more like it's in pain!"],
    ['DRAGON', 'THE VOICES... THEY WHISPER... THE MOUNTAIN... I WAS THE MOUNTAIN\'S GUARDIAN...'],
    [3, "It's remembering! Keep it up, but don't get fried!"],
  ],
  midTalk3: [
    ['DRAGON', 'MAKE IT STOP! BREAK THE STAR-STONES... OR I WILL BREAK YOU!'],
    [4, "It's almost free! Finish it, gently as a hail of bullets can be!"],
  ],
  finalPush: [
    [2, 'Hoofbeats... something HUGE is galloping this way!'],
    [4, "Ciya Cafe is right past these ruins. Whatever this is, it's the last thing between us and chiya!"],
  ],
  bossIn: [
    ['STAG', 'WHO TREADS ON THE BONES OF BEGNAS? I AM MAHA-MRIGA, THE ANTLERED SPIRIT. THE STARS HAVE GIVEN ME A NEW HUNGER.'],
    [1, 'A giant glowing deer?! The alien goo turned the old forest spirit evil!'],
    [3, "He's FAST! When his antlers drop low he charges. Jump it, or get up on the ledges!"],
    [2, "Antlers lighting up means lightning! Keep moving, or dive into the pool! And never stand behind him, he kicks!"],
  ],
  bossHalf: [
    ['STAG', 'ENOUGH! FEEL THE FURY OF THE WILD!'],
    [4, "His fur is burning magenta and he's blinking around! Watch your backs! Aim for the head!"],
  ],
  bossDown: [
    [1, 'Maha-Mriga is down! The alien glow is leaving him...'],
    [2, 'Rest easy, old spirit. Begnas is free again.'],
    [3, 'Sweatiest leg day of my life. Ciya Cafe, here we come!'],
    [4, 'Last one to Ciya Cafe pays for the chiya. And the momos!'],
  ],
} as Record<RadioId, Array<[Who, string]>>;

// ------------------------------------------------------------------ bosses
type MidMode = 'enter' | 'hover' | 'breathWarn' | 'breath' | 'orbs' | 'stormUp' | 'storm' | 'stormDown' | 'swoopUp' | 'swoopWarn' | 'swoop' | 'slamUp' | 'slamAim' | 'slamFall' | 'slamLand' | 'takeoff' | 'die' | 'gone';
type StagMode = 'enter' | 'howlIntro' | 'stalk' | 'dashWarn' | 'dash' | 'skid' | 'leapWarn' | 'leap' | 'land' | 'rear' | 'kickWarn' | 'kick' | 'sweepWarn' | 'sweep' | 'flip' | 'bounce' | 'howl' | 'blinkOut' | 'blinkIn' | 'die' | 'gone';

// ------------------------------------------------------------------ the stage
export class ContraStage {
  private ctx!: CanvasRenderingContext2D;
  private W = 1280;
  private H = 720;
  private fullH = 720;
  private dockH = 0;
  private dockT = 0;
  /** world -> screen scale, visible world width, play band top */
  private k = 1;
  private VW = 1280;
  private offY = 0;
  private u = 1;
  private time = 0;
  private camX = 0;
  private lockX: number | null = null;
  private shake = 0;
  private flash = 0;
  private fadeIn = 1;
  private fadeOut = 0;
  private phase: 'play' | 'outro' | 'fade' = 'play';
  private phaseT = 0;
  private zone = 0;
  private zoneBanner = 0;
  private titleT = 0;
  private goArrow = 0;
  private radio: ShmupRadio;
  private level: Level;
  private heroes: Hero[] = [];
  private enemies = pool<Enemy>(64, () => ({
    on: false, id: 0, t: 'raptor' as EType, x: 0, y: 0, vx: 0, vy: 0, face: -1 as 1 | -1, hp: 1, max: 1, w: 10, h: 10, flash: 0,
    mode: '', modeT: 0, fireT: 0, animT: 0, grounded: false, lock: false, runner: false, drop: null as CapKind | null, baseY: 0, aim: 0, burst: 0, spawned: 0, skin: 0, ph: 0, wetT: 0, hopVx: 0, dodgeT: 0,
  }));
  /** the Phewa-lake GLSL water (same shader as Stage 2's lakeshore), rendered full-view and clipped to the water lanes */
  private water3d: RetroWaterShader | null = null;
  /** pre-rendered soft clouds + mist wisps (built once) */
  private skyFx: { clouds: HTMLCanvasElement[]; wisps: HTMLCanvasElement[] } | null = null;
  private shots = pool<Shot>(260, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, dmg: 1, kind: 0 as 0 | 1 | 2 | 3, life: 0, owner: 0, pierce: false, hits: [] as number[] }));
  private ebul = pool<EBul>(320, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, r: 6, kind: 'plasma' as BKind, life: 0, dmg: 1, tx: 0, ty: 0, t: 0 }));
  private picks = pool<Pick>(24, () => ({ on: false, kind: 'hp' as Pick['kind'], x: 0, y: 0, vx: 0, vy: 0, t: 0, rest: false }));
  private sparks = pool<Spark>(420, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, c: '#fff', g: 0, s: 2 }));
  private booms = pool<Boom>(80, () => ({ on: false, x: 0, y: 0, size: 60, t: 0, dur: 0.6 }));
  private debris = pool<Debris>(90, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, w: 6, h: 6, c: '#555', life: 0 }));
  private rings = pool<Ring>(40, () => ({ on: false, x: 0, y: 0, t: 0, max: 0.8 }));
  private obst: Obst[] = [];
  private cueIdx = 0;
  private arena: { cue: Extract<Cue, { k: 'arena' }>; wave: number; queue: Array<{ at: number; s: SpawnSpec }>; t: number; gapT: number } | null = null;
  private trickle: { mix: EType[]; every: number; t: number } | null = null;
  private queue: Array<{ at: number; s: SpawnSpec; lock: boolean }> = [];
  private serial = 1;
  private art: CreatureArt;
  private pul: HTMLCanvasElement[] = [];
  private glow = new Map<string, HTMLCanvasElement>();
  private pat = new Map<string, CanvasPattern>();
  private layers: { hillsFar: HTMLCanvasElement; hillsNear: HTMLCanvasElement; jungle: HTMLCanvasElement; ruins: HTMLCanvasElement; fern: HTMLCanvasElement } | null = null;
  private speakers = new Map<number, { name: string; portrait: string; color: string }>();
  private midPic = '';
  private bolts: Array<{ x: number; t: number }> = [];
  private sfxShotT = 0;
  private sfxZapT = 0;
  private dev: { invuln: boolean } = { invuln: false };
  private devHint = 0;
  private mid = {
    on: false, mode: 'enter' as MidMode, last: '' as MidMode | '', t: 0, n: 0, hit: false, hitMask: 0, x: 0, y: 0, vx: 0, vy: 0,
    sx: 0, sy: 0, sd: 1, depth: 1, haze: 0, face: -1 as 1 | -1, yaw: 0.35, yawT: 0.35, pitch: 0, roll: 0,
    flapPh: 0, beat: 1, beatT: 1, beatRate: 7.5, glide: 0, glideT: 0, tuck: 1, rest: 0, headYaw: -1.3, headPitch: 0, charge: 0,
    hp: 1, max: 1, flash: 0, flashCd: 0, p2: false, halfSaid: false, talk: 0, cycle: 0, dissolve: 0, deadT: 0, boomT: 0, crashed: false, crashT: 0,
    homeX: 0, beamA: 0, beamA0: 0, beamA1: 0, beamLen: 0, beamX: 0, beamY: 0, sfxT: 0, swoopDir: 1 as 1 | -1, slamX: 0,
    trailT: 0, trail: [] as Array<{ x: number; y: number; a: number; d: number }>,
  };
  private stag = {
    on: false, mode: 'enter' as StagMode, last: '' as StagMode | '', pick: '' as StagMode | '', t: 0, n: 0, hit: false, x: 0, y: GY, vx: 0, vy: 0, air: false,
    face: -1 as 1 | -1, yaw: 0.35, hp: 1, max: 1, flash: 0, flashCd: 0, p2: false, halfSaid: false, cycle: 0, homeX: 0,
    gait: 0, legPhase: 0, legAmp: 0, legBias: [0, 0, 0, 0] as [number, number, number, number], head: 0, tail: 0, glow: 0.2, antler: 0,
    pitch: 0, pivotX: 0, pivotY: 0, squash: 0, dissolve: 0, deadT: 0, boomT: 0, trailT: 0, trail: [] as Array<{ x: number; y: number; a: number }>,
  };
  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') this.radio.skip();
  };

  constructor(private hostApi: ContraHost) {
    ensureContraAssets();
    this.radio = new ShmupRadio(hostApi.host, hostApi.sound);
    const c = hostApi.canvas.getContext('2d');
    if (c) this.ctx = c;
    this.level = buildLevel();
    this.art = creatureArt();
    this.midPic = bossPortrait();
    this.buildStatics();
    onCanvasCacheReset(this.onGpuReset);
    // no sandbag (egg / stone stacks) or energy-barrier roadblocks in Stage 2-2: the path stays open
    // Stage 2-2 is clear of blockers: no sandbags, barriers, crates or explosive barrels
    if (!ContraStage.NO_OBSTACLES) for (const od of this.level.obst) this.addObst(od.kind, od.x, od.y);
    const infos = hostApi.pilots();
    const used = new Set<FighterId>(infos.map((i) => i.fighter));
    const spare = ALL_FIGHTERS.filter((f) => !used.has(f));
    for (let n = 1; n <= 4; n++) {
      const real = infos[n - 1];
      const f = real ? real.fighter : spare.shift() ?? 'kiran';
      this.speakers.set(n, { name: `P${n} · ${FIGHTER_NAMES[f]}`, portrait: `/portraits/${f}.jpg`, color: real ? real.color : SLOT_COLORS[n - 1] });
    }
    this.view();
    infos.forEach((info) => this.addHero(info, 120 + this.heroes.length * 60));
    hostApi.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.loader = new ShmupLoader(this.warmSteps(infos.map((i) => i.fighter)), 'STAGE 2-2', () => {
      this.loader = null;
      hostApi.sound.playContraMusic(false);
      this.titleT = 4.2;
      if (hostApi.devTools) this.devHint = 9;
    });
  }

  /** LOADING phase: hero sheets keyed, 3D creatures / soldiers / bridge baked, both boss models loaded and drawn once
   *  (they used to stream in mid-stage), then one full frame offscreen, so the stage never hitches while playing */
  private loader: ShmupLoader | null = null;
  private warmSteps(fighters: FighterId[]): WarmStep[] {
    ensureDragonModel();
    ensureStagModel();
    const fs = [...new Set(fighters)];
    return [
      ...fs.map((f) => ({ ready: () => !!(heroSheet(f) && heroWalk(f) && heroRunDiag(f) && heroUp(f)) })),
      { ready: () => !!alienSprites() },
      { ready: () => !!terrainArt() },
      { ready: dinoFramesSettled },
      { ready: soldierFramesSettled },
      { ready: bridgeArtSettled },
      { ready: dragonSettled, warm: () => void renderDragon(this.midPose(), Math.round(DRAGON_BOX * this.k)) },
      { ready: stagSettled, warm: () => void renderStag(this.stagPose(), Math.round(STAG_BOX * this.k)) },
      promiseStep(Promise.resolve(), (c) => this.render(c)),
    ];
  }

  get docked(): boolean {
    return this.dockH > 0;
  }

  /** GPU reset (phones under memory pressure wipe every cached canvas): re-draw the stage's own caches */
  private onGpuReset = () => {
    this.buildStatics();
    this.pul = [];
    this.nightCache.clear();
  };

  destroy(): void {
    offCanvasCacheReset(this.onGpuReset);
    this.radio.destroy();
    // free the water shader's WebGL context
    const gl = this.water3d?.canvas.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.water3d = null;
    this.hostApi.canvas.removeEventListener('pointerdown', this.onPointerDown);
  }

  // ------------------------------------------------------------ input
  onKey(code: string): void {
    if (this.loader) return; // LOADING screen: no input yet
    if (code === 'KeyZ' || code === 'Enter') this.radio.skip();
    if (!this.hostApi.devTools) return;
    const wp: Record<string, Weapon> = { Digit1: 'N', Digit2: 'S', Digit3: 'L', Digit4: 'H' };
    if (wp[code]) for (const h of this.heroes) h.weapon = wp[code];
    if (code === 'Digit0') for (const h of this.heroes) h.bombs = Math.min(9, h.bombs + 1);
    if (code === 'KeyI') {
      this.dev.invuln = !this.dev.invuln;
      this.devHint = 3;
    }
    if (code === 'Digit8') this.warp(this.level.midX - 900);
    if (code === 'Digit9') this.warp(this.level.finalX - 900);
  }

  /** Dev Mode: jump the camera ahead (skipping every cue before it) */
  private warp(x: number): void {
    if (this.mid.on || this.stag.on || x <= this.camX) return;
    for (const e of this.enemies) e.on = false;
    for (const b of this.ebul) b.on = false;
    this.arena = null;
    this.lockX = null;
    this.queue.length = 0;
    while (this.cueIdx < this.level.cues.length && this.level.cues[this.cueIdx].x < x) {
      const c = this.level.cues[this.cueIdx++];
      if (c.k === 'zone') this.zone = c.zone;
      if (c.k === 'trickle') this.trickle = { mix: c.mix.filter((t) => t !== 'ptero'), every: c.every, t: 2 };
      if (c.k === 'mid') {
        this.mid.on = false;
        this.mid.mode = 'gone';
      }
    }
    this.camX = x;
    this.heroes.forEach((h, i) => {
      h.x = x + 160 + i * 50;
      h.y = GY - 200;
      h.vy = 0;
      h.ground = null;
      h.state = 'play';
      h.hp = HP_MAX;
    });
    this.radio.clear();
  }

  // ------------------------------------------------------------ setup
  private view(): void {
    const v = this.hostApi.view();
    this.W = v.w;
    this.fullH = v.h;
    const portrait = v.h > v.w * 1.1;
    this.dockH = TOUCH_UI ? Math.round(v.h * (portrait ? 0.17 : 0.2)) : 0;
    this.H = v.h - this.dockH;
    this.k = this.H / VH;
    this.VW = this.W / this.k;
    this.offY = 0;
    this.viewL = 0;
    this.u = portrait ? Math.max(0.8, this.W / 380) : Math.max(0.62, Math.min(v.w, v.h) / 720);
    if (this.VW < 760) {
      // narrow / portrait: the game still thinks in a 760-unit-wide view (spawns, bosses, camera lead), but portrait
      // phones only show its middle 640 units, so the playfield is drawn ~19% bigger and the black bands shrink
      const fit = portrait ? clamp((this.W * VH) / Math.max(1, this.H), 640, 760) : 760;
      this.k = this.W / fit;
      this.VW = 760;
      this.viewL = (760 - fit) / 2;
      // the band sits right under the HUD (hero panels + stage title) when there is room, else centred as before
      const hudBottom = portrait ? 8 * this.u + 82 * this.u : 0;
      const slack = Math.max(0, this.H - VH * this.k);
      this.offY = portrait ? Math.min(slack, Math.max(hudBottom, slack * 0.42)) : slack * 0.42;
    }
  }
  /** world units cropped off each side of the logical 760-unit view when drawing (portrait phones) */
  private viewL = 0;

  private syncDock(dt: number): void {
    this.dockT -= dt;
    if (this.dockT > 0) return;
    this.dockT = 0.4;
    if (this.dockH <= 0) {
      this.radio.dock(null);
      return;
    }
    const cr = this.hostApi.canvas.getBoundingClientRect();
    const hr = this.hostApi.host.getBoundingClientRect();
    if (cr.height < 1) return;
    const k = cr.height / this.fullH;
    this.radio.dock({ left: cr.left - hr.left, top: cr.top - hr.top + this.H * k, width: cr.width, height: this.dockH * k });
  }

  private addHero(info: ShmupPilotInfo, x: number): Hero {
    const h: Hero = {
      info, idx: this.heroes.length, fighter: info.fighter, color: info.color || SLOT_COLORS[this.heroes.length % 4], x, y: GY - 260, vx: 0, vy: 0, face: 1,
      ground: null, dropId: 0, dropT: 0, aimX: 1, aimY: 0, crouch: false, firing: false, wet: false, sub: false, subT: 0, grace: 0,
      hp: HP_MAX, invuln: 2.5, hurtT: 0, state: 'play', deadT: 0, weapon: 'N', bombs: 2, fireCd: 0, flashT: 0, animT: 0, walkT: 0, moving: false,
      prevJump: true, prevBomb: true, bubbleT: 0, shotN: 0,
    };
    this.heroes.push(h);
    return h;
  }

  private syncT = 0;
  /** Players who drop in mid-stage (PRESS START) parachute in from the top-left. */
  private syncHeroes(dt: number): void {
    this.syncT -= dt;
    if (this.syncT > 0) return;
    this.syncT = 0.3;
    for (const info of this.hostApi.pilots()) {
      if (this.heroes.some((h) => h.info.p === info.p)) continue;
      const h = this.addHero(info, this.camX + 140);
      h.y = -40;
      this.hostApi.sound.playGoChime();
    }
  }

  private addObst(kind: ObstKind, x: number, y: number): void {
    const dims: Record<ObstKind, [number, number, number]> = { crate: [70, 66, 6], sandbag: [116, 52, 12], barrel: [44, 62, 3], barrier: [56, 156, 18] };
    const [w, h, hp] = dims[kind];
    let plat: Plat | null = null;
    if (kind === 'crate' || kind === 'sandbag') {
      plat = { id: 90000 + this.obst.length, x0: x - w / 2, x1: x + w / 2, y: y - h, oneWay: true, ground: false, kind: 'floor', thick: 0, alive: true, fuse: -2 };
      this.level.plats.push(plat);
    }
    this.obst.push({ kind, x, y, w, h, hp, max: hp, alive: true, flash: 0, plat });
  }

  // ------------------------------------------------------------ pre-rendered statics
  private buildStatics(): void {
    const glow = (c: string) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const g = cv.getContext('2d');
      if (g) {
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, '#ffffff');
        gr.addColorStop(0.25, c);
        gr.addColorStop(0.6, c + '66');
        gr.addColorStop(1, c + '00');
        g.fillStyle = gr;
        g.fillRect(0, 0, 64, 64);
      }
      this.glow.set(c, cv);
    };
    ['#fb923c', '#facc15', '#22d3ee', '#4ade80', '#c084fc', '#ef4444', '#ffffff', '#a3e635', '#f97316', '#e879f9', '#38bdf8'].forEach(glow);
    const tile = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const g = cv.getContext('2d');
      if (g) draw(g);
      return cv;
    };
    const noise = (g: CanvasRenderingContext2D, w: number, h: number, n: number, cols: string[], sz: number) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = cols[i % cols.length];
        const s = sz * (0.5 + R());
        g.fillRect(R() * w, R() * h, s, s * (0.6 + R() * 0.6));
      }
    };
    const mkPat = (key: string, cv: HTMLCanvasElement) => {
      const p = this.ctx?.createPattern(cv, 'repeat');
      if (p) this.pat.set(key, p);
    };
    mkPat('dirt', tile(128, 128, (g) => {
      g.fillStyle = '#4a3523';
      g.fillRect(0, 0, 128, 128);
      noise(g, 128, 128, 260, ['#3a291b', '#5b4330', '#2c1f14', '#6b5038'], 5);
      g.fillStyle = 'rgba(120,110,95,0.6)';
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.ellipse(R() * 128, R() * 128, 4 + R() * 7, 3 + R() * 4, R() * 3, 0, TAU);
        g.fill();
      }
    }));
    mkPat('rock', tile(128, 128, (g) => {
      g.fillStyle = '#5a5650';
      g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 14; i++) {
        const x = R() * 128;
        const y = R() * 128;
        const r = 10 + R() * 20;
        const gr = g.createLinearGradient(x - r, y - r, x + r, y + r);
        gr.addColorStop(0, '#8a857c');
        gr.addColorStop(1, '#3c3934');
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(x, y, r, r * 0.7, R() * 3, 0, TAU);
        g.fill();
      }
      noise(g, 128, 128, 160, ['rgba(0,0,0,0.25)', 'rgba(255,255,255,0.08)'], 3);
    }));
    mkPat('stone', tile(128, 64, (g) => {
      g.fillStyle = '#7d7466';
      g.fillRect(0, 0, 128, 64);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          const x = c * 44 + (r % 2) * 22 - 22;
          const gr = g.createLinearGradient(0, r * 32, 0, r * 32 + 32);
          gr.addColorStop(0, '#a29784');
          gr.addColorStop(1, '#5d5547');
          g.fillStyle = gr;
          g.fillRect(x + 2, r * 32 + 2, 40, 28);
          g.fillRect(x + 2 + 132, r * 32 + 2, 40, 28);
        }
      }
      noise(g, 128, 64, 120, ['rgba(40,30,20,0.25)', 'rgba(255,255,255,0.08)', 'rgba(60,90,40,0.25)'], 3);
    }));
    mkPat('metal', tile(96, 96, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 96);
      gr.addColorStop(0, '#5b6472');
      gr.addColorStop(1, '#2b313b');
      g.fillStyle = gr;
      g.fillRect(0, 0, 96, 96);
      g.strokeStyle = 'rgba(0,0,0,0.5)';
      g.lineWidth = 2;
      g.strokeRect(1, 1, 46, 46);
      g.strokeRect(49, 1, 46, 46);
      g.strokeRect(1, 49, 94, 46);
      g.fillStyle = '#9aa3b2';
      for (const [x, y] of [[6, 6], [42, 6], [54, 6], [90, 6], [6, 54], [90, 54]]) g.fillRect(x - 1.5, y - 1.5, 3, 3);
    }));
    mkPat('wood', tile(128, 32, (g) => {
      g.fillStyle = '#6b4a2b';
      g.fillRect(0, 0, 128, 32);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? '#7a5532' : '#5e3f24';
        g.fillRect(i * 32, 0, 30, 32);
        g.strokeStyle = 'rgba(30,18,8,0.5)';
        g.beginPath();
        g.moveTo(i * 32 + 6, 4);
        g.lineTo(i * 32 + 24, 28);
        g.stroke();
      }
    }));
    mkPat('grass', tile(128, 24, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 24);
      gr.addColorStop(0, '#7cc04a');
      gr.addColorStop(0.5, '#4f8f2c');
      gr.addColorStop(1, '#2f5a1c');
      g.fillStyle = gr;
      g.fillRect(0, 4, 128, 20);
      g.strokeStyle = '#8fd65a';
      g.lineWidth = 1.5;
      for (let i = 0; i < 40; i++) {
        const x = R() * 128;
        g.beginPath();
        g.moveTo(x, 8);
        g.lineTo(x + (R() - 0.5) * 4, 0);
        g.stroke();
      }
    }));
    // scenery layers (tiling, 2048 world units wide)
    const TW = 2048;
    const hills = (h: number, amp: number, base: string, top: string, seed: number, trees: boolean) =>
      tile(TW, h, (g) => {
        const ys: number[] = [];
        for (let x = 0; x <= TW; x += 8) {
          const t = (x / TW) * TAU;
          ys.push(h - amp * (0.55 + 0.25 * Math.sin(t * 2 + seed) + 0.12 * Math.sin(t * 5 + seed * 2) + 0.06 * Math.sin(t * 11 + seed * 3)));
        }
        const gr = g.createLinearGradient(0, h - amp, 0, h);
        gr.addColorStop(0, top);
        gr.addColorStop(1, base);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(0, h);
        ys.forEach((y, i) => g.lineTo(i * 8, y));
        g.lineTo(TW, h);
        g.closePath();
        g.fill();
        if (trees) {
          g.fillStyle = 'rgba(20,50,25,0.45)';
          ys.forEach((y, i) => {
            if (i % 2) return;
            g.beginPath();
            g.arc(i * 8 + 4, y + 6, 6 + ((i * 7) % 5), 0, TAU);
            g.fill();
          });
        }
      });
    const jungle = tile(TW, 420, (g) => {
      const tree = (x: number, s: number, dark: boolean) => {
        g.save();
        g.translate(x, 420);
        g.scale(s, s);
        g.strokeStyle = dark ? '#1d2b14' : '#33421f';
        g.lineWidth = 9;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(14, -120, 4, -230);
        g.stroke();
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + (i - 3.5) * 0.42;
          g.fillStyle = dark ? '#16351a' : i % 2 ? '#2f6a2a' : '#245a24';
          g.beginPath();
          g.moveTo(4, -230);
          g.quadraticCurveTo(4 + Math.cos(a) * 70, -240 + Math.sin(a) * 50 - 20, 4 + Math.cos(a) * 130, -230 + Math.sin(a) * 30 + 40);
          g.quadraticCurveTo(4 + Math.cos(a) * 60, -226 + Math.sin(a) * 30, 4, -224);
          g.fill();
        }
        g.restore();
      };
      const bush = (x: number, r: number, c: string) => {
        g.fillStyle = c;
        for (let i = 0; i < 5; i++) {
          g.beginPath();
          g.arc(x + (i - 2) * r * 0.6, 420 - r * (0.7 + (i % 2) * 0.3), r, 0, TAU);
          g.fill();
        }
      };
      for (let i = 0; i < 22; i++) {
        const x = (i / 22) * TW + ((i * 97) % 60);
        for (const off of [0, TW, -TW]) bush(x + off, 40 + ((i * 13) % 30), i % 2 ? '#1f4a22' : '#2a5c27');
      }
      for (let i = 0; i < 14; i++) {
        const x = (i / 14) * TW + ((i * 53) % 90);
        for (const off of [0, TW, -TW]) tree(x + off, 0.8 + ((i * 31) % 10) / 20, i % 3 === 0);
      }
    });
    const ruins = tile(TW, 420, (g) => {
      for (let i = 0; i < 12; i++) {
        const x = (i / 12) * TW + ((i * 41) % 70);
        const h = 160 + ((i * 67) % 180);
        const w = 46 + ((i * 17) % 30);
        for (const off of [0, TW, -TW]) {
          const gr = g.createLinearGradient(x + off, 0, x + off + w, 0);
          gr.addColorStop(0, '#6b6152');
          gr.addColorStop(1, '#3a342b');
          g.fillStyle = gr;
          g.fillRect(x + off, 420 - h, w, h);
          g.fillStyle = '#7d7262';
          g.fillRect(x + off - 8, 420 - h - 14, w + 16, 16);
          g.strokeStyle = 'rgba(20,16,10,0.5)';
          g.lineWidth = 2;
          for (let y = 420 - h + 30; y < 420; y += 34) {
            g.beginPath();
            g.moveTo(x + off, y);
            g.lineTo(x + off + w, y);
            g.stroke();
          }
          // dark moss and hanging vines on the old stone
          g.strokeStyle = 'rgba(38,66,34,0.85)';
          g.lineWidth = 3;
          for (let v = 0; v < 3; v++) {
            const vx = x + off + w * (0.2 + v * 0.3);
            const len = h * (0.25 + ((i * 13 + v * 29) % 40) / 100);
            g.beginPath();
            g.moveTo(vx, 420 - h);
            g.quadraticCurveTo(vx + 6, 420 - h + len * 0.5, vx - 2, 420 - h + len);
            g.stroke();
          }
          g.fillStyle = 'rgba(44,74,38,0.7)';
          g.fillRect(x + off - 8, 420 - h - 16, w + 16, 6);
        }
        if (i % 3 === 0) {
          // broken arch
          g.strokeStyle = '#5a5143';
          g.lineWidth = 22;
          g.beginPath();
          g.arc(x + 120, 420 - 150, 70, Math.PI, Math.PI * 1.7);
          g.stroke();
        }
      }
    });
    const fern = tile(260, 150, (g) => {
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.3;
        g.strokeStyle = i % 2 ? '#14381a' : '#1c4a20';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(130, 150);
        g.quadraticCurveTo(130 + Math.cos(a) * 60, 150 + Math.sin(a) * 110, 130 + Math.cos(a) * 125, 150 + Math.sin(a) * 90 + 50);
        g.stroke();
      }
    });
    this.layers = {
      hillsFar: hills(300, 210, '#4f6f7f', '#86a2b0', 1.3, false),
      hillsNear: hills(300, 170, '#2f5a32', '#4f7f44', 4.1, true),
      jungle,
      ruins,
      fern,
    };
  }

  /** shmup enemy sheet: frame 2 = gunship (supply drone), 3 = spiked saucer (recon orb), 4-7 = explosion */
  private pulFrames(): HTMLCanvasElement[] {
    if (this.pul.length) return this.pul;
    const sh = prop('pulstar');
    if (!ready(sh)) return this.pul;
    const cw = Math.floor(sh.naturalWidth / 4);
    const ch = Math.floor(sh.naturalHeight / 2);
    const scan = document.createElement('canvas');
    scan.width = cw;
    scan.height = ch;
    const sg = scan.getContext('2d', { willReadFrequently: true });
    if (!sg) return this.pul;
    const out: HTMLCanvasElement[] = [];
    for (let i = 0; i < 8; i++) {
      sg.clearRect(0, 0, cw, ch);
      sg.drawImage(sh, (i % 4) * cw, (i < 4 ? 0 : 1) * ch, cw, ch, 0, 0, cw, ch);
      const d = sg.getImageData(0, 0, cw, ch).data;
      let x0 = cw;
      let y0 = ch;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < ch; y += 2) {
        for (let x = 0; x < cw; x += 2) {
          if (d[(y * cw + x) * 4 + 3] > 24) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < x0) {
        x0 = 0;
        y0 = 0;
        x1 = cw - 1;
        y1 = ch - 1;
      }
      const w = x1 - x0 + 3;
      const h = y1 - y0 + 3;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')?.drawImage(scan, x0 - 1, y0 - 1, w, h, 0, 0, w, h);
      out.push(c);
    }
    this.pul = out;
    return out;
  }

  // ------------------------------------------------------------ world queries
  private nearestHero(x: number, y: number): Hero | null {
    let best: Hero | null = null;
    let bd = Infinity;
    for (const h of this.heroes) {
      if (h.state !== 'play') continue;
      const d = Math.abs(h.x - x) + Math.abs(h.y - y) * 0.5;
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    return best;
  }

  /** top of the solid ground (ground slab, bridge or water floor) under x */
  private groundAt(x: number): number {
    let y = WF;
    for (const p of this.level.plats) {
      if (!p.alive || p.oneWay || x < p.x0 || x > p.x1) continue;
      if (p.y < y) y = p.y;
    }
    return y;
  }

  /** the platform a falling body (feet prevY -> y) lands on, or null */
  private landOn(x: number, prevY: number, y: number, skipId = 0): Plat | null {
    let best: Plat | null = null;
    for (const p of this.level.plats) {
      if (!p.alive || p.id === skipId || x < p.x0 - 4 || x > p.x1 + 4) continue;
      if (p.y >= prevY - 1 && p.y <= y + 1 && (!best || p.y < best.y)) best = p;
    }
    return best;
  }

  private inWater(x: number): { deep: boolean } | null {
    for (const w of this.level.water) if (x >= w.x0 && x <= w.x1) return w;
    return null;
  }

  private heroBox(h: Hero): [number, number, number, number] {
    const hh = h.crouch ? 92 : h.ground ? 150 : 128;
    return [h.x - HERO_W / 2, h.y - hh, h.x + HERO_W / 2, h.y];
  }

  // ------------------------------------------------------------ update
  update(rawDt: number): void {
    if (this.loader) {
      this.view();
      this.loader.update(Math.min(rawDt, 0.1), this.W, this.fullH);
      return;
    }
    const dt = Math.min(1 / 30, rawDt * 1.3);
    this.time += dt;
    this.view();
    this.syncDock(dt);
    this.radio.update(dt);
    this.updateRainSplashes(dt);
    this.syncHeroes(dt);
    this.fadeIn = Math.max(0, this.fadeIn - dt * 0.9);
    this.titleT = Math.max(0, this.titleT - dt);
    this.zoneBanner = Math.max(0, this.zoneBanner - dt);
    this.goArrow = Math.max(0, this.goArrow - dt);
    this.devHint = Math.max(0, this.devHint - dt);
    this.shake = Math.max(0, this.shake - dt * 28);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.sfxShotT -= dt;
    this.sfxZapT -= dt;

    if (this.phase === 'fade') {
      this.fadeOut = Math.min(1, this.fadeOut + dt * 0.7);
      this.updateFx(dt);
      if (this.fadeOut >= 1) {
        this.phase = 'play';
        this.fadeOut = 2; // never re-enters: finish() replaces the stage
        this.hostApi.finish();
      }
      return;
    }
    this.updateCamera(dt);
    // stream the boss models in ahead of their arenas (not all at once at stage start)
    if (this.camX > this.level.midX - 5000) ensureDragonModel();
    if (this.camX > this.level.finalX - 7000) ensureStagModel();
    this.updateCues(dt);
    for (const h of this.heroes) this.updateHero(h, dt);
    this.updateQueue(dt);
    this.updateEnemies(dt);
    if (this.mid.on) this.updateMid(dt);
    if (this.stag.on) this.updateStag(dt);
    this.updateBolts(dt);
    this.updateShots(dt);
    this.updateEBullets(dt);
    this.updatePicks(dt);
    this.updateBridges(dt);
    this.updateFx(dt);
    if (this.phase === 'outro') {
      this.phaseT += dt;
      if (this.phaseT > 3.2 && (!this.radio.busy || this.phaseT > 10)) {
        this.phase = 'fade';
        this.fadeOut = 0;
      }
    }
  }

  private updateCamera(dt: number): void {
    let lead = -Infinity;
    let rear = Infinity;
    for (const h of this.heroes) {
      if (h.state !== 'play') continue;
      if (h.x > lead) lead = h.x;
      if (h.x < rear) rear = h.x;
    }
    if (lead === -Infinity) return;
    let target = lead - this.VW * 0.4;
    // old-school co-op: the screen only scrolls when EVERY living player pushes right; the rearmost player is never
    // dragged by the left edge (the leader is held at the right edge instead until the others catch up)
    target = Math.min(target, rear - 60);
    if (this.phase === 'outro') target = this.camX;
    // the next blocking cue (arena / boss) holds the camera at its x until it has been processed
    const nc = this.level.cues[this.cueIdx];
    if (nc && (nc.k === 'arena' || nc.k === 'mid' || nc.k === 'final')) target = Math.min(target, nc.x);
    if (this.lockX !== null) target = Math.min(target, this.lockX);
    target = Math.min(target, this.level.end - this.VW);
    if (target > this.camX) this.camX += Math.min(target - this.camX, Math.max(140, (target - this.camX) * 6) * dt);
  }

  private updateCues(dt: number): void {
    const cues = this.level.cues;
    while (this.cueIdx < cues.length) {
      const c = cues[this.cueIdx];
      const right = this.camX + this.VW;
      const mid = this.camX + this.VW / 2;
      let fire = false;
      if (c.k === 'arena' || c.k === 'mid' || c.k === 'final') fire = this.camX >= c.x - 1 && !this.arena && this.lockX === null;
      else if (c.k === 'spawn') fire = right >= c.x;
      else fire = mid >= c.x;
      if (!fire) break;
      this.cueIdx++;
      this.runCue(c);
    }
    if (this.arena) this.updateArena(dt);
    else if (this.trickle && this.lockX === null && !this.mid.on && !this.stag.on && this.phase === 'play') {
      const tr = this.trickle;
      tr.t -= dt;
      if (tr.t <= 0) {
        tr.t = tr.every * 0.75 * (0.75 + R() * 0.5); // a bit busier than the cue pace
        let free = 0;
        for (const e of this.enemies) if (e.on && !e.lock) free++;
        if (free < 7) {
          const t = tr.mix[Math.floor(R() * tr.mix.length)];
          this.spawn({ t, at: R() < 0.22 && t !== 'ptero' ? 'L' : 'R', runner: t === 'trooper' && R() < 0.5 }, false);
        }
      }
    }
  }

  private runCue(c: Cue): void {
    switch (c.k) {
      case 'zone':
        this.zone = c.zone;
        this.zoneBanner = c.zone === 0 ? 0 : 3.4;
        if (c.zone > 0) {
          // checkpoint: everyone topped up a little
          for (const h of this.heroes) if (h.state === 'play') h.hp = Math.min(HP_MAX, h.hp + 2);
          this.hostApi.sound.playStageClear();
        }
        break;
      case 'radio':
        this.say(c.id);
        break;
      case 'trickle':
        this.trickle = { mix: c.mix.filter((t) => t !== 'ptero'), every: c.every, t: c.every };
        break;
      case 'spawn':
        for (const s of c.s) this.enqueue(s, false);
        break;
      case 'drone':
        this.spawn({ t: 'drone', at: 'R', drop: c.drop }, false);
        break;
      case 'arena':
        this.lockX = c.x;
        this.arena = { cue: c, wave: -1, queue: [], t: 0, gapT: 0.4 };
        break;
      case 'mid':
        this.lockX = c.x;
        this.startMid();
        break;
      case 'final':
        this.lockX = c.x;
        this.startStag();
        break;
    }
  }

  private updateArena(dt: number): void {
    const a = this.arena;
    if (!a) return;
    if (this.camX < a.cue.x - 2) return; // still scrolling into place
    a.t += dt;
    // only on-screen lock enemies hold the arena (stragglers off-screen can't softlock it), plus a safety timeout
    let alive = 0;
    for (const e of this.enemies) if (e.on && e.lock && e.x > this.camX - 80 && e.x < this.camX + this.VW + 80) alive++;
    const pending = this.queue.some((q) => q.lock);
    if ((alive > 0 || pending) && a.t < 45) return;
    a.gapT -= dt;
    if (a.gapT > 0) return;
    a.wave++;
    if (a.wave >= a.cue.waves.length) {
      this.arena = null;
      this.lockX = null;
      this.goArrow = 3;
      for (const h of this.heroes) h.info.p.score += 1000;
      this.hostApi.sound.playGoChime();
      return;
    }
    a.gapT = 1.0;
    a.t = 0;
    for (const s of a.cue.waves[a.wave]) this.enqueue(s, true);
  }

  private enqueue(s: SpawnSpec, lock: boolean): void {
    const n = s.n ?? 1;
    for (let i = 0; i < n; i++) this.queue.push({ at: this.time + i * (s.gap ?? 0.7), s, lock });
  }

  private updateQueue(_dt: number): void {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      if (this.time < q.at) continue;
      this.queue.splice(i, 1);
      this.spawn(q.s, q.lock);
    }
  }

  private static readonly NO_DROPS = false; // weapon capsules drop; health pickups (momo / chiya) stay out of Stage 2-2
  private static readonly NO_OBSTACLES = true;

  private spawn(s: SpawnSpec, lock: boolean): Enemy | null {
    if (s.t === 'ptero' || s.t === 'pod' || s.t === 'turret' || s.t === 'crawler') return null; // no flying dinos, bug pods or turrets in Stage 2-2
    if (s.t === 'dilo') s = { ...s, t: 'trooper' }; // the frilled spitter is gone: a soldier holds its post
    const e = take(this.enemies);
    if (!e) return null;
    const sp = SPEC[s.t];
    const nPlayers = Math.max(1, this.heroes.length);
    e.on = true;
    e.id = this.serial++;
    e.t = s.t;
    e.w = sp.w;
    e.h = sp.h;
    e.max = e.hp = Math.ceil(sp.hp * (sp.hp >= 10 ? 1 + 0.35 * (nPlayers - 1) : 1));
    e.flash = 0;
    e.mode = 'go';
    e.modeT = 0;
    e.fireT = 0.8 + R() * 1.4;
    e.animT = R() * 4;
    e.lock = lock;
    e.runner = !!s.runner;
    e.drop = s.drop ?? null;
    e.vx = 0;
    e.vy = 0;
    e.aim = Math.PI;
    e.burst = 0;
    e.spawned = 0;
    e.skin = Math.floor(R() * 3);
    e.ph = R();
    e.wetT = 0;
    e.hopVx = 0;
    e.dodgeT = 0;
    e.grounded = false;
    let sy = s.y;
    if (typeof s.at === 'number') {
      e.x = s.at;
      // enemies only ever enter from a screen edge: a placement inside the view moves to the nearer edge
      const camL = this.camX;
      const camR = this.camX + this.VW;
      if (e.x > camL - 60 && e.x < camR + 60) {
        e.x = e.x < camL + this.VW / 2 ? camL - 70 : camR + 70;
        if (sy !== undefined && !sp.fly && !this.level.plats.some((p) => p.alive && Math.abs(p.y - sy!) < 2 && e.x >= p.x0 && e.x <= p.x1)) sy = undefined;
      }
    } else e.x = s.at === 'R' ? this.camX + this.VW + 70 : this.camX - 70;
    e.face = e.x > this.camX + this.VW / 2 ? -1 : 1;
    if (sp.fly) {
      e.y = sy ?? (s.t === 'drone' ? 150 + R() * 40 : 140 + R() * 150);
      e.baseY = e.y;
    } else {
      e.y = sy ?? this.groundAt(e.x);
      e.grounded = true;
    }
    if (s.t === 'turret' || s.t === 'pod') e.face = -1;
    return e;
  }

  // ------------------------------------------------------------ heroes
  private updateHero(h: Hero, dt: number): void {
    h.animT += dt;
    h.invuln = Math.max(0, h.invuln - dt);
    h.hurtT = Math.max(0, h.hurtT - dt);
    h.flashT = Math.max(0, h.flashT - dt);
    h.grace = Math.max(0, h.grace - dt);
    h.dropT = Math.max(0, h.dropT - dt);
    h.fireCd -= dt;
    if (h.state === 'dead') {
      h.deadT += dt;
      if (h.deadT > 1.5) {
        h.state = 'play';
        h.hp = HP_MAX;
        h.invuln = 3;
        h.x = this.camX + 120 + h.idx * 40;
        h.y = -60;
        h.vy = 0;
        h.vx = 0;
        h.ground = null;
        h.weapon = 'N';
        h.bombs = Math.max(h.bombs, 2);
      }
      return;
    }
    const slot = h.info.slotIdx;
    const mv = this.hostApi.move(slot);
    const bt = this.hostApi.buttons(slot);
    let mx = mv.mx > 0.35 ? 1 : mv.mx < -0.35 ? -1 : 0;
    let my = mv.my > 0.45 ? 1 : mv.my < -0.45 ? -1 : 0;
    let fire = bt.fire || this.phase === 'play'; // Stage 2-2 auto-fire
    let jumpEdge = bt.jump && !h.prevJump;
    const bombEdge = bt.bomb && !h.prevBomb;
    h.prevJump = bt.jump;
    h.prevBomb = bt.bomb;
    if (this.phase === 'outro') {
      mx = 1;
      my = 0;
      fire = false;
      jumpEdge = false;
    }
    if (bombEdge && h.bombs > 0) this.bomb(h);

    const water = this.inWater(h.x);
    const wasWet = h.wet;
    h.wet = !!water && h.y > WS - 6;
    if (h.wet && !wasWet && h.vy > 200) this.splash(h.x, WS, 1.2);
    const onFloor = h.ground !== null && h.ground.kind === 'floor' && h.wet;
    const wantSub = h.wet && onFloor && my > 0;
    if (wantSub) {
      if (!h.sub) this.splash(h.x, WS, 0.6);
      h.sub = true;
      h.subT += dt;
    } else if (h.sub) {
      h.sub = false;
      h.subT = 0;
      h.grace = 0.5;
      this.splash(h.x, WS, 0.8);
    }
    h.crouch = !!h.ground && !h.wet && my > 0 && mx === 0;
    // holding FIRE (punch: X key / pad X / touch ATK) or Shift plants the hero: the stick only aims (auto-fire keeps shooting)
    const lock = (bt.lock || bt.fire) && !!h.ground;
    // movement
    const spd = SPEED * (h.wet ? 0.62 : 1);
    if (h.sub) h.vx = mx * 70;
    else if (h.crouch || lock) h.vx = 0;
    else h.vx = mx * spd;
    if (mx !== 0) h.face = mx > 0 ? 1 : -1;
    h.moving = h.vx !== 0 && !!h.ground;
    // walk cycle: ~11.5 fps at full run speed, slower when wading
    if (Math.abs(h.vx) > 5) h.walkT += dt * 11.5 * Math.max(0.65, Math.abs(h.vx) / SPEED);
    else h.walkT = 0;
    // aim (Contra rules: up = aim up, up+dir = diagonal, down+dir = low diagonal, down in the air = straight down)
    if (my < 0) {
      h.aimX = mx;
      h.aimY = -1;
    } else if (my > 0 && mx !== 0) {
      h.aimX = mx;
      h.aimY = 1;
    } else if (my > 0 && !h.ground) {
      h.aimX = 0;
      h.aimY = 1;
    } else {
      h.aimX = h.face;
      h.aimY = 0;
    }
    if (h.aimX !== 0) h.face = h.aimX > 0 ? 1 : -1;
    // jump / drop-through
    if (jumpEdge && h.ground && !h.sub) {
      if (my > 0 && h.ground.oneWay) {
        h.dropId = h.ground.id;
        h.dropT = 0.3;
        h.ground = null;
        h.y += 2;
      } else {
        h.vy = -JUMP_V * (h.wet ? 0.95 : 1);
        h.ground = null;
        if (h.wet) this.splash(h.x, WS, 0.7);
      }
    }
    // integrate
    const prevX = h.x;
    h.x += h.vx * dt;
    const lo = this.camX + 28;
    const hi = this.camX + this.VW - 28;
    if (this.phase !== 'outro') h.x = clamp(h.x, lo, hi);
    // walls: ground slabs (shore edges) and solid props
    for (const p of this.level.plats) {
      if (!p.alive || !p.ground || h.y <= p.y + 6) continue;
      if (h.x + HERO_W / 2 > p.x0 && h.x - HERO_W / 2 < p.x1) h.x = prevX <= p.x0 ? p.x0 - HERO_W / 2 : prevX >= p.x1 ? p.x1 + HERO_W / 2 : h.x;
    }
    for (const o of this.obst) {
      if (!o.alive || h.y <= o.y - o.h + 6) continue;
      const half = o.w / 2 + HERO_W / 2 - 6;
      if (Math.abs(h.x - o.x) < half) h.x = prevX < o.x ? o.x - half : o.x + half;
    }
    if (h.ground) {
      const g = h.ground;
      if (!g.alive || h.x < g.x0 - 6 || h.x > g.x1 + 6) h.ground = null;
    }
    if (!h.ground) {
      const prevY = h.y;
      h.vy = Math.min(1400, h.vy + GRAV * dt * (h.wet ? 0.6 : 1));
      h.y += h.vy * dt;
      if (h.vy >= 0) {
        const p = this.landOn(h.x, prevY, h.y, h.dropT > 0 ? h.dropId : 0);
        if (p) {
          h.y = p.y;
          h.vy = 0;
          h.ground = p;
          if (p.fuse === -1) this.lightBridge(p);
        }
      }
      if (h.y > WF) {
        h.y = WF;
        h.vy = 0;
      }
    } else {
      h.y = h.ground.y;
      if (h.ground.fuse === -1) this.lightBridge(h.ground);
    }
    // fire
    h.firing = fire && !h.sub && h.hurtT <= 0;
    if (h.firing && h.fireCd <= 0) this.fire(h);
    if (h.sub) {
      h.bubbleT -= dt;
      if (h.bubbleT <= 0) {
        h.bubbleT = 0.12 + R() * 0.15;
        this.spark(h.x + (R() - 0.5) * 20, WS + 10 + R() * 30, (R() - 0.5) * 20, -60 - R() * 50, 0.6, 'rgba(220,240,255,0.8)', -40, 2 + R() * 2);
        if (R() < 0.3) this.ring(h.x + (R() - 0.5) * 30, WS);
      }
    }
    // pickups
    const [bx0, by0, bx1, by1] = this.heroBox(h);
    for (const p of this.picks) {
      if (!p.on || p.x < bx0 - 24 || p.x > bx1 + 24 || p.y < by0 - 20 || p.y > by1 + 30) continue;
      this.collect(h, p);
    }
  }

  private heroMuzzle(h: Hero): { x: number; y: number } {
    const p = this.heroPose(h);
    if (p && h.aimY <= 0) {
      const { sh, f } = p;
      if (f.mx !== null && f.my !== null) return { x: h.x + (f.mx - f.ax) * sh.k * h.face, y: h.y + (f.my - f.ay) * sh.k };
    }
    if (h.aimX === 0 && h.aimY < 0) return { x: h.x + h.face * 16, y: h.y - HERO_H - 4 };
    if (h.aimX === 0 && h.aimY > 0) return { x: h.x + h.face * 6, y: h.y - 20 };
    if (h.aimY > 0) return { x: h.x + h.face * 52, y: h.y - 70 };
    if (h.crouch) return { x: h.x + h.face * 70, y: h.y - 58 };
    return { x: h.x + h.face * 70, y: h.y - 112 };
  }

  private fire(h: Hero): void {
    h.fireCd = FIRE_GAP[h.weapon];
    h.flashT = 0.05;
    h.shotN++;
    const m = this.heroMuzzle(h);
    const len = Math.hypot(h.aimX, h.aimY) || 1;
    const dx = h.aimX / len;
    const dy = h.aimY / len;
    const base = Math.atan2(dy, dx);
    const mkShot = (ang: number, kind: 0 | 1 | 2 | 3 | 4, dmg: number, speed: number, pierce: boolean) => {
      const s = take(this.shots);
      if (!s) return;
      s.on = true;
      s.x = m.x;
      s.y = m.y;
      s.vx = Math.cos(ang) * speed;
      s.vy = Math.sin(ang) * speed;
      s.kind = kind;
      s.dmg = dmg;
      s.life = kind === 4 ? 1.8 : 0.95;
      s.owner = h.idx;
      s.pierce = pierce;
      s.hits.length = 0;
    };
    switch (h.weapon) {
      case 'S':
        for (let i = -2; i <= 2; i++) mkShot(base + i * 0.17, 1, 1, SHOT_SPEED * 0.85, false);
        break;
      case 'L':
        mkShot(base, 2, 1.5, SHOT_SPEED * 1.35, true);
        break;
      case 'H':
        mkShot(base + (R() - 0.5) * 0.12, 3, 1.45, SHOT_SPEED * 1.05, false);
        break;
      case 'C':
        // twin homing chasers that curl onto the nearest target
        mkShot(base - 0.22, 4, 1.25, SHOT_SPEED * 0.7, false);
        mkShot(base + 0.22, 4, 1.25, SHOT_SPEED * 0.7, false);
        break;
      default:
        mkShot(base, 0, 1, SHOT_SPEED, false);
    }
    if (h.shotN % 2 === 0) {
      // brass casings fly up and back
      this.spark(m.x - h.face * 30, m.y + 6, -h.face * (60 + R() * 80), -160 - R() * 120, 0.6, '#d4a64a', 1400, 2.4);
    }
    if (this.sfxShotT <= 0) {
      this.sfxShotT = h.weapon === 'H' ? 0.09 : 0.07;
      this.hostApi.sound.playShmupShot();
    }
  }

  private bomb(h: Hero): void {
    if (!this.hostApi.infiniteBombs) h.bombs--;
    this.hostApi.rumble?.(h.info.slotIdx, 0.75, 0.9, 240);
    this.flash = 1;
    this.shake = 22;
    this.hostApi.sound.playBigExplosion(0.9);
    for (const b of this.ebul) b.on = false;
    for (const e of this.enemies) {
      if (!e.on || e.x < this.camX - 40 || e.x > this.camX + this.VW + 40) continue;
      this.boom(e.x, e.y - e.h / 2, 70);
      this.hurtEnemy(e, 25, h.idx);
    }
    if (this.mid.on && this.mid.mode !== 'die') this.hurtMid(40, h.idx, true);
    if (this.stag.on && this.stag.mode !== 'die') this.hurtStag(40, h.idx);
    for (let i = 0; i < 14; i++) this.boom(this.camX + R() * this.VW, 120 + R() * 420, 50 + R() * 60);
  }

  private hurtHero(h: Hero, dmg: number, fromX: number): void {
    if (h.state !== 'play' || h.invuln > 0 || h.grace > 0 || h.sub || this.dev.invuln || this.phase !== 'play') return;
    h.hp -= dmg;
    h.invuln = 1.6;
    h.hurtT = 0.4;
    this.hostApi.rumble?.(h.info.slotIdx, h.hp <= 0 ? 0.95 : 0.6, h.hp <= 0 ? 1 : 0.85, h.hp <= 0 ? 280 : 150);
    const dir = h.x < fromX ? -1 : 1;
    h.vx = 0;
    if (h.ground && !h.wet) {
      h.vy = -380;
      h.ground = null;
    }
    h.x += dir * 18;
    this.shake = Math.max(this.shake, 8);
    this.hostApi.sound.playPunch(true);
    for (let i = 0; i < 8; i++) this.spark(h.x, h.y - 90, (R() - 0.5) * 300, -R() * 300, 0.5, '#ef4444', 900, 3);
    if (h.hp <= 0) {
      h.state = 'dead';
      h.deadT = 0;
      h.info.p.lives = Math.max(1, h.info.p.lives - 1);
      this.boom(h.x, h.y - 80, 90);
      this.hostApi.sound.playKoGrunt();
    }
  }

  private collect(h: Hero, p: Pick): void {
    p.on = false;
    const sc = h.info.p;
    if (p.kind === 'hp') {
      h.hp = Math.min(HP_MAX, h.hp + 2);
      this.hostApi.sound.playPickup();
      this.popText(h.x, h.y - 190, '+HEALTH', '#4ade80');
    } else if (p.kind === 'rupee' || p.kind === 'gold') {
      sc.score += p.kind === 'gold' ? 1000 : 500;
      this.hostApi.sound.playStarPickup();
      this.popText(h.x, h.y - 190, p.kind === 'gold' ? '+1000' : '+500', '#facc15');
    } else if (p.kind === 'B') {
      h.bombs = Math.min(5, h.bombs + 1);
      this.hostApi.sound.playPowerUp();
      this.popText(h.x, h.y - 190, '+1 BOMB', CAP_COLORS.B);
    } else {
      if (h.weapon === p.kind) sc.score += 2000;
      h.weapon = p.kind;
      this.hostApi.sound.playPowerUp();
      this.popText(h.x, h.y - 190, CAP_NAMES[p.kind], CAP_COLORS[p.kind]);
    }
  }

  private texts: Array<{ x: number; y: number; s: string; c: string; t: number }> = [];
  private popText(x: number, y: number, s: string, c: string): void {
    if (this.texts.length > 10) this.texts.shift();
    this.texts.push({ x, y, s, c, t: 1.2 });
  }

  // ------------------------------------------------------------ bridges
  private lightBridge(p: Plat): void {
    // light the touched segment and every armed segment chained to its right
    const segs = this.level.plats.filter((q) => q.kind === 'bridge' && q.fuse === -1);
    let cur: Plat | undefined = p;
    let i = 0;
    while (cur) {
      cur.fuse = 0.55 + i * 0.42;
      i++;
      const x1: number = cur.x1;
      cur = segs.find((q) => q.fuse === -1 && Math.abs(q.x0 - x1) < 1);
    }
    // segments to the left of the touched one blow early
    let left = segs.find((q) => q.fuse === -1 && Math.abs(q.x1 - p.x0) < 1);
    while (left) {
      left.fuse = 0.3;
      const x0 = left.x0;
      left = segs.find((q) => q.fuse === -1 && Math.abs(q.x1 - x0) < 1);
    }
  }

  private updateBridges(dt: number): void {
    for (const p of this.level.plats) {
      if (p.kind !== 'bridge' || !p.alive || p.fuse < 0) continue;
      p.fuse -= dt;
      // burning fuse: sparks and dust shaken out of the stonework (no flashing overlay)
      if (R() < 0.7) this.spark(p.x0 + R() * (p.x1 - p.x0), p.y - 4, (R() - 0.5) * 160, -80 - R() * 220, 0.45, R() < 0.5 ? '#fbbf24' : '#f97316', 700, 2 + R() * 2);
      if (R() < 0.3) this.spark(p.x0 + R() * (p.x1 - p.x0), p.y + 10, (R() - 0.5) * 40, 30 + R() * 60, 0.7, 'rgba(160,150,130,0.8)', 300, 3 + R() * 3);
      if (p.fuse <= 0) {
        p.alive = false;
        const cx = (p.x0 + p.x1) / 2;
        this.boom(cx, GY - 10, 90);
        this.boom(cx + 40, GY + 6, 60);
        this.hostApi.sound.playShmupBoom(true);
        this.shake = Math.max(this.shake, 10);
        for (let i = 0; i < 6; i++) this.debrisAt(cx + (R() - 0.5) * 120, GY, i % 2 ? '#a39883' : '#7d735f', 14);
        this.splash(cx, WS, 1.4);
      }
    }
  }

  // ------------------------------------------------------------ enemies
  private updateEnemies(dt: number): void {
    const camL = this.camX;
    const camR = this.camX + this.VW;
    for (const e of this.enemies) {
      if (!e.on) continue;
      e.animT += dt;
      e.modeT += dt;
      e.flash = Math.max(0, e.flash - dt);
      const tgt = this.nearestHero(e.x, e.y);
      const dx = tgt ? tgt.x - e.x : -1;
      const dy = tgt ? tgt.y - 70 - (e.y - e.h / 2) : 0;
      switch (e.t) {
        case 'raptor':
          this.uRaptor(e, dt, dx, tgt);
          break;
        case 'dilo':
          this.uDilo(e, dt, dx, tgt);
          break;
        case 'trike':
          this.uTrike(e, dt, dx, tgt);
          break;
        case 'ankylo':
          this.uAnkylo(e, dt, dx);
          break;
        case 'ptero':
          this.uPtero(e, dt, dx, tgt);
          break;
        case 'trooper':
          this.uTrooper(e, dt, dx, dy, tgt);
          break;
        case 'orb':
          this.uOrb(e, dt, tgt);
          break;
        case 'pod':
          this.uPod(e, dt, dx);
          break;
        case 'crawler':
          this.uCrawler(e, dt, dx);
          break;
        case 'drone':
          e.x += -230 * dt;
          e.y = e.baseY + Math.sin(e.animT * 2.4) * 16;
          e.face = -1;
          break;
        case 'turret':
          this.uTurret(e, dt, tgt);
          break;
        case 'alien':
          this.uAlien(e, dt, dx, tgt);
          break;
      }
      if (!e.on) continue;
      // nobody wades around in the lake: after a beat in the water every walker hops out toward the heroes
      if (!SPEC[e.t].fly && e.mode !== 'die') {
        if (e.grounded && e.y >= WF - 1 && this.inWater(e.x)) {
          e.wetT += dt;
          if (e.wetT > 0.35) {
            e.wetT = 0;
            if (tgt) e.face = tgt.x > e.x ? 1 : -1;
            e.vy = -1000 - R() * 120;
            e.hopVx = e.face * (260 + R() * 80);
            e.grounded = false;
            this.splash(e.x, WS, 0.9);
          }
        } else if (e.grounded) {
          e.wetT = 0;
          e.hopVx = 0;
        }
        if (!e.grounded && e.hopVx !== 0) e.x += e.hopVx * dt;
      }
      // contact damage
      if (e.t !== 'pod' && e.t !== 'turret' && e.t !== 'drone' && e.t !== 'orb' && e.mode !== 'die') {
        const ex0 = e.x - e.w * 0.38;
        const ex1 = e.x + e.w * 0.38;
        const ey0 = SPEC[e.t].fly ? e.y - e.h / 2 : e.y - e.h;
        const ey1 = SPEC[e.t].fly ? e.y + e.h / 2 : e.y;
        for (const h of this.heroes) {
          if (h.state !== 'play') continue;
          const [hx0, hy0, hx1, hy1] = this.heroBox(h);
          if (hx1 > ex0 && hx0 < ex1 && hy1 > ey0 && hy0 < ey1) this.hurtHero(h, e.t === 'trike' && e.mode === 'charge' ? 2 : 1, e.x);
        }
      }
      // despawn far off-screen
      if (e.x < camL - 420 || e.x > camR + 900 || e.y > VH + 200) {
        if (e.t === 'pod' || e.t === 'turret') {
          if (e.x < camL - 420) e.on = false;
        } else e.on = false;
      }
    }
  }

  /** gravity + landing for ground creatures; returns true when standing */
  private walkPhys(e: Enemy, dt: number): boolean {
    if (e.grounded) {
      // still supported?
      let sup = false;
      for (const p of this.level.plats) {
        if (p.alive && Math.abs(p.y - e.y) < 2 && e.x >= p.x0 - 6 && e.x <= p.x1 + 6) {
          sup = true;
          break;
        }
      }
      if (!sup) e.grounded = false;
    }
    if (!e.grounded) {
      const prev = e.y;
      e.vy = Math.min(1500, e.vy + GRAV * dt);
      e.y += e.vy * dt;
      if (e.vy >= 0) {
        const p = this.landOn(e.x, prev, e.y);
        if (p) {
          e.y = p.y;
          e.vy = 0;
          e.grounded = true;
          if (p.kind === 'floor' && this.inWater(e.x)) this.splash(e.x, WS, 0.8);
        }
      }
    }
    return e.grounded;
  }

  /** is there floor at the same height a step ahead? */
  private ledgeAhead(e: Enemy, dist: number): boolean {
    const x = e.x + e.face * dist;
    for (const p of this.level.plats) if (p.alive && Math.abs(p.y - e.y) < 2 && x >= p.x0 && x <= p.x1) return true;
    return false;
  }

  private uRaptor(e: Enemy, dt: number, dx: number, tgt: Hero | null): void {
    const g = this.walkPhys(e, dt);
    if (g) {
      if (e.mode === 'leap') e.mode = 'go';
      if (Math.abs(dx) > 140) e.face = dx > 0 ? 1 : -1;
      e.vx = e.face * 385;
      e.fireT -= dt;
      const above = tgt && tgt.y < e.y - 70 && Math.abs(dx) < 340;
      // pounce: a hero 180-300 ahead on the same level gets leapt at
      if (tgt && !tgt.sub && e.fireT <= 0 && dx * e.face > 180 && dx * e.face < 300 && Math.abs(tgt.y - e.y) < 60) {
        e.vy = -620;
        e.vx = e.face * 560;
        e.grounded = false;
        e.mode = 'leap';
        e.fireT = 1.4 + R();
        e.x += e.vx * dt;
        return;
      }
      const edge = !this.ledgeAhead(e, 50);
      const block = this.obst.some((o) => o.alive && Math.abs(o.x - (e.x + e.face * 60)) < o.w / 2 + 10 && e.y > o.y - o.h);
      if ((above && e.fireT <= 0) || (edge && tgt && Math.sign(dx) === e.face && R() < 0.9) || block) {
        e.vy = above ? -1000 : -820;
        e.vx = e.face * 420;
        e.grounded = false;
        e.mode = 'leap';
        e.fireT = 1.2 + R();
      }
    }
    e.x += e.vx * dt;
  }

  /** biomech runner: sprints one way, spits acid down the lane, pounces gaps and lunges; ignores divers */
  private uAlien(e: Enemy, dt: number, dx: number, tgt: Hero | null): void {
    const g = this.walkPhys(e, dt);
    if (e.mode === 'die') {
      e.vx *= Math.max(0, 1 - 8 * dt);
      e.x += e.vx * dt;
      if (e.modeT > 0.35) e.on = false;
      return;
    }
    const live = tgt && !tgt.sub ? tgt : null; // a submerged hero is invisible: just run past
    const onScreen = e.x > this.camX + 40 && e.x < this.camX + this.VW - 40;
    if (e.mode === 'spit') {
      e.vx = 0;
      if (e.modeT > 0.14 && e.burst === 0) {
        e.burst = 1;
        if (live) {
          this.bullet(e.x + e.face * 62, e.y - 92, e.face * 660, 0, 'acid', 9, 1);
          this.hostApi.sound.playWhoosh();
        }
      }
      if (e.modeT > 0.35) {
        e.mode = 'go';
        e.fireT = 1.0 + R() * 1.0;
      }
      return;
    }
    if (g) {
      if (e.mode === 'leap') e.mode = 'go';
      e.vx = e.face * 420;
      e.fireT -= dt;
      const ahead = live ? dx * e.face : -1;
      const lane = live ? Math.abs(live.y - e.y) < 120 : false;
      if (live && onScreen && lane && ahead > 260 && e.fireT <= 0) {
        e.mode = 'spit';
        e.modeT = 0;
        e.burst = 0;
        e.vx = 0;
        return;
      }
      const raised = e.y < GY - 40;
      const edge = !this.ledgeAhead(e, 46);
      const lunge = live && lane && ahead > 110 && ahead < 280 && e.fireT < 1.0 && R() < 4 * dt;
      // gaps at ground level are leapt; from a raised ledge it mostly just drops off
      if ((edge && (!raised || e.ph < 0.35)) || lunge) {
        e.vy = lunge ? -560 : -760;
        e.vx = e.face * (lunge ? 520 : 470);
        e.grounded = false;
        e.mode = 'leap';
        if (lunge) e.fireT = 1.4 + R();
      }
    }
    e.x += e.vx * dt;
  }

  private uDilo(e: Enemy, dt: number, dx: number, tgt: Hero | null): void {
    this.walkPhys(e, dt);
    e.face = dx > 0 ? 1 : -1;
    if (e.mode === 'spit') {
      if (e.modeT > 0.45 && e.burst === 0 && tgt) {
        e.burst = 1;
        const mx = e.x + e.face * 34;
        const my = e.y - 108;
        const T = clamp(Math.abs(tgt.x - mx) / 430, 0.55, 1.35);
        const vx = (tgt.x - mx) / T;
        const vy = (tgt.y - 60 - my - 0.5 * 900 * T * T) / T;
        this.bullet(mx, my, vx, vy, 'spit', 9, 1);
        this.hostApi.sound.playWhoosh();
      }
      if (e.modeT > 0.9) {
        e.mode = 'go';
        e.fireT = 2 + R() * 1.2;
      }
      return;
    }
    e.fireT -= dt;
    if (Math.abs(dx) > 480 && this.ledgeAhead(e, 30) && e.grounded) e.x += e.face * 70 * dt;
    if (e.fireT <= 0 && Math.abs(dx) < 900 && e.x > this.camX && e.x < this.camX + this.VW) {
      e.mode = 'spit';
      e.modeT = 0;
      e.burst = 0;
    }
  }

  private uTrike(e: Enemy, dt: number, dx: number, tgt: Hero | null): void {
    this.walkPhys(e, dt);
    if (e.mode === 'warn') {
      e.vx = 0;
      if (R() < 0.4) this.spark(e.x - e.face * 60, e.y - 4, -e.face * (40 + R() * 80), -R() * 80, 0.5, 'rgba(160,140,110,0.8)', 300, 4);
      if (e.modeT > 0.6) {
        e.mode = 'charge';
        e.modeT = 0;
        this.hostApi.sound.playRhinoGrunt();
      }
    } else if (e.mode === 'charge') {
      e.vx = e.face * 620;
      if (R() < 0.5) this.spark(e.x - e.face * 80, e.y - 4, -e.face * 60, -R() * 100, 0.5, 'rgba(160,140,110,0.8)', 300, 5);
      const passed = tgt ? (tgt.x - e.x) * e.face < -260 : true;
      const wall = e.x < this.camX + 60 || e.x > this.camX + this.VW - 60 || !this.ledgeAhead(e, 90);
      if ((passed && e.modeT > 0.6) || e.modeT > 2.4 || (wall && e.modeT > 0.3)) {
        e.mode = 'skid';
        e.modeT = 0;
        if (wall) this.shake = Math.max(this.shake, 6);
      }
    } else if (e.mode === 'skid') {
      e.vx *= 0.9;
      if (e.modeT > 0.5) {
        e.mode = 'go';
        e.fireT = 0.8 + R() * 0.7;
      }
    } else {
      e.face = dx > 0 ? 1 : -1;
      e.vx = this.ledgeAhead(e, 90) ? e.face * 70 : 0;
      e.fireT -= dt;
      if (e.fireT <= 0 && tgt && Math.abs(tgt.y - e.y) < 110 && Math.abs(dx) < 900 && e.x > this.camX && e.x < this.camX + this.VW) {
        e.mode = 'warn';
        e.modeT = 0;
      }
    }
    e.x += e.vx * dt;
  }

  private uAnkylo(e: Enemy, dt: number, dx: number): void {
    this.walkPhys(e, dt);
    if (e.mode === 'swing') {
      if (e.modeT > 0.35 && e.burst === 0) {
        e.burst = 1;
        this.bullet(e.x + e.face * 90, e.y, e.face * 430, 0, 'wave', 22, 1);
        this.bullet(e.x - e.face * 100, e.y, -e.face * 430, 0, 'wave', 22, 1);
        this.shake = Math.max(this.shake, 6);
        this.hostApi.sound.playSlam();
      }
      if (e.modeT > 0.8) {
        e.mode = 'go';
        e.fireT = 1.7 + R() * 0.8;
      }
      return;
    }
    e.face = dx > 0 ? 1 : -1;
    if (this.ledgeAhead(e, 100)) e.x += e.face * 55 * dt;
    e.fireT -= dt;
    if (e.fireT <= 0 && e.x > this.camX && e.x < this.camX + this.VW) {
      e.mode = 'swing';
      e.modeT = 0;
      e.burst = 0;
    }
  }

  private uPtero(e: Enemy, dt: number, dx: number, tgt: Hero | null): void {
    if (e.mode === 'dive' && tgt) {
      const ax = tgt.x - e.x;
      const ay = tgt.y - 90 - e.y;
      const d = Math.hypot(ax, ay) || 1;
      e.vx += ((ax / d) * 560 - e.vx) * dt * 3;
      e.vy += ((ay / d) * 560 - e.vy) * dt * 3;
      if (e.y > tgt.y - 110 || e.modeT > 1.3) {
        e.mode = 'climb';
        e.modeT = 0;
      }
    } else if (e.mode === 'climb') {
      e.vy += (-340 - e.vy) * dt * 3;
      if (e.y < e.baseY) {
        e.mode = 'go';
        e.fireT = 1.6 + R();
      }
    } else {
      const want = e.face * 190;
      e.vx += (want - e.vx) * dt * 2;
      e.vy = Math.cos(e.animT * 2.2) * 50;
      e.fireT -= dt;
      if (tgt && e.fireT <= 0 && Math.abs(dx) < 180 && e.x > this.camX + 40 && e.x < this.camX + this.VW - 40) {
        e.mode = 'dive';
        e.modeT = 0;
        this.hostApi.sound.playWhoosh();
      }
      // swing back and forth across the screen instead of leaving at once
      if (e.x < this.camX + 60 && e.face < 0 && R() < 0.6 * dt * 10) e.face = 1;
      if (e.x > this.camX + this.VW - 60 && e.face > 0 && e.modeT > 2) e.face = -1;
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (e.vx !== 0) e.face = e.vx > 0 ? 1 : -1;
  }

  /** aim frame for the trooper's current aim (0 up, 1 up-diagonal, 2 level, 3 down-diagonal) */
  private aimIndex(e: Enemy): number {
    let la = e.face > 0 ? e.aim : Math.PI - e.aim;
    while (la > Math.PI) la -= TAU;
    while (la < -Math.PI) la += TAU;
    return clamp(Math.round(la / (Math.PI / 4)) + 2, 0, 3);
  }

  /** world muzzle of a trooper's gun (3D soldier frames when baked, else the old rifle) */
  private trooperMuzzle(e: Enemy, moving: boolean): { x: number; y: number } {
    const F = soldierFrames(e.skin);
    if (!F) return moving ? { x: e.x + e.face * 30, y: e.y - 84 } : { x: e.x + Math.cos(e.aim) * 36, y: e.y - 84 + Math.sin(e.aim) * 36 };
    const m = moving ? F.moveMuzzle : F.muzzle[this.aimIndex(e)];
    return { x: e.x + e.face * m.x, y: e.y + m.y };
  }

  /** a platform a soldier can jump up onto: 60-250 above its feet, covering the landing spot ahead */
  private ledgeAbove(e: Enemy, dir: number): Plat | null {
    let best: Plat | null = null;
    const lx = e.x + dir * 110;
    for (const p of this.level.plats) {
      if (!p.alive || p.kind === 'floor' || p.y > e.y - 60 || p.y < e.y - 250) continue;
      if (lx < p.x0 + 20 || lx > p.x1 - 20) continue;
      if (!best || p.y > best.y) best = p;
    }
    return best;
  }

  /** jump with enough lift to clear `rise` units, carrying vx */
  private soldierJump(e: Enemy, rise: number, vx: number): void {
    e.vy = -Math.min(1180, Math.sqrt(2 * GRAV * Math.max(60, rise + 45)));
    e.vx = vx;
    e.grounded = false;
    e.mode = 'go';
    e.burst = 0;
  }

  private uTrooper(e: Enemy, dt: number, dx: number, dy: number, tgt: Hero | null): void {
    // gait phase follows ground speed so the planted foot never skates (reversed when backing off)
    const F = soldierFrames(e.skin);
    const fast = e.runner || Math.abs(e.vx) > 160;
    if (F && e.vx !== 0) e.ph += (e.vx * e.face >= 0 ? 1 : -1) * (Math.abs(e.vx) * dt) / (fast ? F.runCycle : F.walkCycle);
    e.dodgeT = Math.max(0, e.dodgeT - dt);
    const camL = this.camX + 34;
    const camR = this.camX + this.VW - 34;
    const onScreen = e.x > camL && e.x < camR;
    const g = this.walkPhys(e, dt);
    if (!g) {
      e.x += e.vx * dt;
      // once in play a soldier never drifts off-screen where it can't be shot (it stays on the playfield plane)
      if (!e.runner && e.spawned > 0) e.x = clamp(e.x, camL, camR);
      return;
    }
    if (onScreen) e.spawned = 1;
    const live = tgt && !tgt.sub ? tgt : null;
    // evasive hop: a hero shot closing in at body height
    if (live && onScreen && e.dodgeT <= 0) {
      for (const sh of this.shots) {
        if (!sh.on || Math.sign(sh.vx) !== Math.sign(e.x - sh.x) || Math.abs(sh.x - e.x) > 190 || sh.y < e.y - e.h || sh.y > e.y) continue;
        e.dodgeT = 1.3 + R() * 0.8;
        if (R() < 0.45) {
          this.soldierJump(e, 150, e.face * (R() < 0.5 ? 120 : -120));
          e.x += e.vx * dt;
          return;
        }
        break;
      }
    }
    if (e.runner) {
      e.vx = e.face * 300;
      if (!this.ledgeAhead(e, 20)) {
        // runners hop down off ledges, and leap gaps / water at ground level
        if (e.y < GY - 20) {
          e.vy = -300;
          e.grounded = false;
        } else this.soldierJump(e, 140, e.face * 340);
      } else if (live && live.y < e.y - 80 && R() < 1.5 * dt) {
        const up = this.ledgeAbove(e, e.face);
        if (up) this.soldierJump(e, e.y - up.y, e.face * 300);
      }
      e.fireT -= dt;
      if (e.fireT <= 0 && live && Math.sign(dx) === e.face) {
        e.fireT = 1.2 + R() * 1.0;
        const m = this.trooperMuzzle(e, true);
        // snap-shot on the run, roughly at the hero (no longer only dead level)
        const a = Math.atan2(live.y - 90 - m.y, live.x - m.x);
        const base = e.face > 0 ? 0 : Math.PI;
        const d = clamp(Math.atan2(Math.sin(a - base), Math.cos(a - base)), -0.5, 0.5);
        this.plasma(m.x, m.y, base + d, 420);
      }
      e.x += e.vx * dt;
      return;
    }
    if (e.mode === 'aim') {
      e.vx = 0;
      e.face = dx > 0 ? 1 : -1;
      // the pose snaps to 45 deg, the shots track the hero and lead a moving target
      e.aim = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.burst++;
        e.fireT = 0.14;
        const m = this.trooperMuzzle(e, false);
        let ang = e.aim;
        if (live) {
          const sp = 460;
          const tt = Math.hypot(live.x - m.x, live.y - 80 - m.y) / sp;
          const px = live.x + live.vx * tt * 0.7;
          const py = live.y - 80 + (live.ground ? 0 : live.vy * tt * 0.3);
          const a = Math.atan2(py - m.y, px - m.x);
          const d = Math.atan2(Math.sin(a - e.aim), Math.cos(a - e.aim));
          ang = e.aim + clamp(d, -0.42, 0.42); // stays within the drawn barrel's sector
        }
        this.plasma(m.x, m.y, ang + (R() - 0.5) * 0.05, 460);
        if (e.burst >= 4) {
          e.mode = 'go';
          e.modeT = 0;
          e.fireT = 0.9 + R() * 0.8;
          e.burst = 0;
        }
      }
      return;
    }
    e.face = dx > 0 ? 1 : -1;
    const dist = Math.abs(dx);
    const canStep = this.ledgeAhead(e, 24);
    const back = (-e.face) as 1 | -1;
    // vertical play: jump up to a hero on a ledge, drop down to one below, leap gaps toward them
    if (live && live.y < e.y - 70 && dist < 520) {
      const up = this.ledgeAbove(e, e.face) ?? this.ledgeAbove(e, back);
      if (up && R() < 2.2 * dt) {
        const dir = this.ledgeAbove(e, e.face) === up ? e.face : back;
        this.soldierJump(e, e.y - up.y, dir * 240);
        e.x += e.vx * dt;
        return;
      }
    }
    if (live && !canStep && dist > 120) {
      if (live.y > e.y + 60) {
        e.vy = -320; // hop down off the ledge toward the hero
        e.vx = e.face * 230;
        e.grounded = false;
        e.x += e.vx * dt;
        return;
      }
      if (e.y >= GY - 20 && R() < 3 * dt) {
        this.soldierJump(e, 150, e.face * 330); // leap the gap / water
        e.x += e.vx * dt;
        return;
      }
    }
    // sprint to a firing range, then keep repositioning (short dashes) instead of standing like a target
    if (dist > 430 && canStep) e.vx = e.face * 280;
    else if (dist < 210 && this.ledgeAhead({ ...e, face: back } as Enemy, 24)) e.vx = back * 200;
    else {
      const dash = Math.sin(e.animT * 1.9 + e.id * 1.7);
      const dirD = dash > 0.6 ? e.face : dash < -0.75 ? back : 0;
      e.vx = dirD !== 0 && this.ledgeAhead({ ...e, face: dirD } as Enemy, 24) ? dirD * 230 : 0;
    }
    e.aim = e.face > 0 ? 0 : Math.PI;
    e.fireT -= dt;
    if (e.fireT <= 0 && live && onScreen) {
      e.mode = 'aim';
      e.modeT = 0;
      e.fireT = 0.25;
      e.burst = 0;
    }
    e.x += e.vx * dt;
    if (e.spawned > 0) e.x = clamp(e.x, camL, camR);
  }

  private uOrb(e: Enemy, dt: number, tgt: Hero | null): void {
    const tx = tgt ? clamp(tgt.x + Math.sin(e.animT * 0.7 + e.id) * 220, this.camX + 80, this.camX + this.VW - 80) : e.x;
    const ty = e.baseY + Math.sin(e.animT * 1.3) * 40;
    e.x += (tx - e.x) * dt * 0.9;
    e.y += (ty - e.y) * dt * 1.5;
    e.fireT -= dt;
    if (e.fireT <= 0 && tgt && e.x > this.camX && e.x < this.camX + this.VW) {
      e.fireT = 2.2 + R() * 0.6;
      e.burst++;
      if (e.burst % 2) {
        const a = Math.atan2(tgt.y - 80 - e.y, tgt.x - e.x);
        for (let i = -1; i <= 1; i++) this.plasma(e.x, e.y + 10, a + i * 0.22, 330);
      } else {
        for (let i = 0; i < 8; i++) this.plasma(e.x, e.y, (i / 8) * TAU + e.animT, 260);
      }
    }
  }

  private uPod(e: Enemy, dt: number, dx: number): void {
    this.walkPhys(e, dt);
    if (e.mode === 'open') {
      if (e.modeT > 0.5 && e.burst === 0) {
        e.burst = 1;
        let n = 0;
        for (const q of this.enemies) if (q.on && q.t === 'crawler') n++;
        if (n < 6) {
          const c = this.spawn({ t: 'crawler', at: e.x, y: e.y }, e.lock);
          if (c) {
            c.vy = -500;
            c.grounded = false;
            c.face = dx > 0 ? 1 : -1;
          }
        }
        this.hostApi.sound.playCaptureZap();
      }
      if (e.modeT > 1.3) {
        e.mode = 'go';
        e.fireT = 3.8 + R() * 1.6;
      }
      return;
    }
    e.fireT -= dt;
    if (e.fireT <= 0 && Math.abs(dx) < 820 && e.x < this.camX + this.VW + 40) {
      e.mode = 'open';
      e.modeT = 0;
      e.burst = 0;
    }
  }

  private uCrawler(e: Enemy, dt: number, dx: number): void {
    const g = this.walkPhys(e, dt);
    if (g) {
      e.face = dx > 0 ? 1 : -1;
      e.vx = e.face * 340;
      e.fireT -= dt;
      if (Math.abs(dx) < 230 && e.fireT <= 0) {
        e.vy = -620;
        e.vx = e.face * 460;
        e.grounded = false;
        e.fireT = 1.4;
      }
    }
    e.x += e.vx * dt;
  }

  private uTurret(e: Enemy, dt: number, tgt: Hero | null): void {
    if (!tgt) return;
    const want = Math.round(Math.atan2(tgt.y - 80 - (e.y - 36 - TURRET_LIFT), tgt.x - e.x) / (Math.PI / 4)) * (Math.PI / 4);
    let d = want - e.aim;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    e.aim += clamp(d, -dt * 2.4, dt * 2.4);
    e.fireT -= dt;
    if (e.fireT <= 0 && Math.abs(d) < 0.2 && e.x > this.camX && e.x < this.camX + this.VW) {
      e.fireT = 1.7;
      this.plasma(e.x + Math.cos(e.aim) * 40, e.y - 36 - TURRET_LIFT + Math.sin(e.aim) * 40, e.aim, 400);
    }
  }

  private hurtEnemy(e: Enemy, dmg: number, owner: number): void {
    if (!e.on || e.mode === 'die') return;
    // Stage 2-2: every non-boss enemy dies to a single hit, except the triceratops, which soaks a burst
    if (e.t === 'trike' || e.t === 'ankylo') e.hp -= dmg >= 25 ? 4 : dmg > 0 ? 1 : 0;
    else e.hp = dmg > 0 ? 0 : e.hp;
    e.flash = 0.08;
    if (e.hp > 0) return;
    const sc = SPEC[e.t].score;
    const hero = this.heroes[owner];
    if (hero) hero.info.p.score += sc;
    if (e.t === 'alien') {
      // flash frame, smoke frame, then back to the pool (uAlien)
      e.mode = 'die';
      e.modeT = 0;
      this.hostApi.sound.playShmupBoom(false);
      for (let i = 0; i < 8; i++) this.spark(e.x, e.y - 70, (R() - 0.5) * 420, -R() * 360, 0.6, '#a3e635', 1000, 3 + R() * 2);
      return;
    }
    e.on = false;
    const big = e.t === 'trike' || e.t === 'ankylo' || e.t === 'drone' || e.t === 'turret' || e.t === 'pod';
    const cy = SPEC[e.t].fly ? e.y : e.y - e.h / 2;
    this.boom(e.x, cy, big ? 120 : 64);
    if (big) {
      this.boom(e.x - 40, cy + 10, 80);
      this.boom(e.x + 40, cy - 10, 80);
      this.shake = Math.max(this.shake, 8);
    }
    this.hostApi.sound.playShmupBoom(big);
    const gore = e.t === 'trooper' || e.t === 'crawler' || e.t === 'pod' ? '#a3e635' : e.t === 'orb' || e.t === 'drone' || e.t === 'turret' ? '#94a3b8' : '#7f1d1d';
    for (let i = 0; i < (big ? 18 : 9); i++) this.spark(e.x, cy, (R() - 0.5) * 520, -R() * 420, 0.7, gore, 1100, 3 + R() * 3);
    if (big) for (let i = 0; i < 5; i++) this.debrisAt(e.x, cy, e.t === 'orb' || e.t === 'drone' || e.t === 'turret' ? '#475569' : '#5b4a33', 12);
    // drops
    if (e.drop) this.dropPick(e.x, cy, e.drop);
    else {
      const r = R();
      if (r < 0.045) this.dropPick(e.x, cy, 'hp');
      else if (r < 0.1) this.dropPick(e.x, cy, 'rupee');
      else if (r < 0.125) this.dropPick(e.x, cy, 'gold');
      else if (r < (big ? 0.6 : 0.2)) this.dropPick(e.x, cy, (['S', 'L', 'C', 'S', 'L', 'C', 'H', 'B'] as CapKind[])[Math.floor(R() * 8)]);
    }
  }

  private dropPick(x: number, y: number, kind: Pick['kind']): void {
    // Stage 2-2 has no item drops (enemies, crates, gunships and bosses leave nothing behind)
    if (ContraStage.NO_DROPS || kind === 'hp') return;
    const p = take(this.picks);
    if (!p) return;
    p.on = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = (R() - 0.5) * 160;
    p.vy = -420;
    p.t = 0;
    p.rest = false;
  }

  // ------------------------------------------------------------ projectiles
  private bullet(x: number, y: number, vx: number, vy: number, kind: BKind, r: number, dmg: number): EBul | null {
    const b = take(this.ebul);
    if (!b) return null;
    b.on = true;
    b.x = x;
    b.y = y;
    b.vx = vx;
    b.vy = vy;
    b.kind = kind;
    b.r = r;
    b.dmg = dmg;
    b.life = kind === 'wave' ? 3.2 : kind === 'flame' ? 0.75 : 5;
    b.t = 0;
    return b;
  }

  private plasma(x: number, y: number, ang: number, speed: number): void {
    this.bullet(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed, 'plasma', 7, 1);
    if (this.sfxZapT <= 0) {
      this.sfxZapT = 0.12;
      this.hostApi.sound.playCaptureZap();
    }
  }

  private updateShots(dt: number): void {
    const camL = this.camX - 40;
    const camR = this.camX + this.VW + 40;
    for (const s of this.shots) {
      if (!s.on) continue;
      if (s.kind === 4) this.steerChaser(s, dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0 || s.x < camL || s.x > camR || s.y < -40 || s.y > VH + 20) {
        s.on = false;
        continue;
      }
      // props
      let hit = false;
      for (const o of this.obst) {
        if (!o.alive || Math.abs(s.x - o.x) > o.w / 2 || s.y < o.y - o.h || s.y > o.y) continue;
        this.hitObst(o, s.dmg, s.owner);
        hit = true;
        break;
      }
      if (hit) {
        this.impact(s);
        s.on = false;
        continue;
      }
      // the ground itself stops shots fired low
      if (s.vy > 0 && s.y > this.groundAt(s.x) + 4) {
        this.impact(s);
        s.on = false;
        continue;
      }
      for (const e of this.enemies) {
        if (!e.on || e.mode === 'die') continue;
        const fly = SPEC[e.t].fly;
        const ey0 = fly ? e.y - e.h / 2 : e.y - e.h;
        const ey1 = fly ? e.y + e.h / 2 : e.y;
        if (s.x < e.x - e.w / 2 || s.x > e.x + e.w / 2 || s.y < ey0 || s.y > ey1) continue;
        if (s.pierce) {
          if (s.hits.includes(e.id)) continue;
          s.hits.push(e.id);
        }
        this.hurtEnemy(e, s.dmg, s.owner);
        this.impact(s);
        if (!s.pierce) {
          s.on = false;
          break;
        }
      }
      if (!s.on) continue;
      if (this.mid.on && this.mid.mode !== 'die' && this.mid.mode !== 'gone') this.shotVsMid(s);
      if (s.on && this.stag.on && this.stag.mode !== 'die' && this.stag.mode !== 'gone') this.shotVsStag(s);
    }
  }

  /** C weapon: turn toward the nearest live enemy (or boss) in front of the shot */
  private steerChaser(s: Shot, dt: number): void {
    let bx = 0;
    let by = 0;
    let bd = 900 * 900;
    const consider = (x: number, y: number) => {
      const d = (x - s.x) ** 2 + (y - s.y) ** 2;
      if (d < bd) {
        bd = d;
        bx = x;
        by = y;
      }
    };
    for (const e of this.enemies) {
      if (!e.on || e.mode === 'die' || e.x < this.camX - 20 || e.x > this.camX + this.VW + 20) continue;
      consider(e.x, SPEC[e.t].fly ? e.y : e.y - e.h * 0.5);
    }
    const m = this.mid;
    if (m.on && m.mode !== 'die' && m.mode !== 'gone' && m.depth > 0.85) consider(m.x, m.y);
    const g = this.stag;
    if (g.on && g.mode !== 'die' && g.mode !== 'gone') consider(g.x, g.y - 200);
    const sp = Math.hypot(s.vx, s.vy) || 1;
    const nsp = Math.min(SHOT_SPEED * 1.1, sp + 900 * dt);
    let a = Math.atan2(s.vy, s.vx);
    if (bd < 900 * 900) {
      let da = Math.atan2(by - s.y, bx - s.x) - a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      a += clamp(da, -8 * dt, 8 * dt);
    }
    s.vx = Math.cos(a) * nsp;
    s.vy = Math.sin(a) * nsp;
    if (R() < 0.5) this.spark(s.x, s.y, -s.vx * 0.1, -s.vy * 0.1, 0.25, '#86efac', 0, 2);
  }

  private impact(s: Shot): void {
    const c = s.kind === 4 ? '#4ade80' : s.kind === 2 ? '#22d3ee' : s.kind === 1 ? '#fb923c' : '#facc15';
    for (let i = 0; i < 3; i++) this.spark(s.x, s.y, (R() - 0.5) * 260 - s.vx * 0.1, (R() - 0.5) * 260, 0.22, c, 0, 2.5);
  }

  private hitObst(o: Obst, dmg: number, owner: number): void {
    o.hp -= dmg;
    o.flash = 0.06;
    if (o.hp > 0) return;
    o.alive = false;
    if (o.plat) o.plat.alive = false;
    const cy = o.y - o.h / 2;
    const hero = this.heroes[owner];
    if (hero) hero.info.p.score += o.kind === 'barrier' ? 800 : 300;
    this.boom(o.x, cy, o.kind === 'barrel' ? 150 : 80);
    this.hostApi.sound.playShmupBoom(o.kind === 'barrel' || o.kind === 'barrier');
    const col = o.kind === 'crate' ? '#7a5532' : o.kind === 'sandbag' ? '#a8956a' : o.kind === 'barrel' ? '#b91c1c' : '#475569';
    for (let i = 0; i < 8; i++) this.debrisAt(o.x, cy, col, o.kind === 'sandbag' ? 10 : 14);
    if (o.kind === 'barrel') {
      // explosive: wipes everything nearby
      this.shake = Math.max(this.shake, 14);
      for (const e of this.enemies) if (e.on && Math.hypot(e.x - o.x, e.y - e.h / 2 - cy) < 190) this.hurtEnemy(e, 12, owner);
      for (const q of this.obst) if (q.alive && q !== o && Math.abs(q.x - o.x) < 170) this.hitObst(q, 10, owner);
      if (this.mid.on && Math.abs(this.mid.x - o.x) < 260) this.hurtMid(25, owner, true);
    }
    if (o.kind === 'crate') {
      const r = R();
      this.dropPick(o.x, cy, r < 0.45 ? (['S', 'L', 'H', 'B'] as CapKind[])[Math.floor(R() * 4)] : r < 0.75 ? 'hp' : 'gold');
    }
  }

  private updateEBullets(dt: number): void {
    const camL = this.camX - 120;
    const camR = this.camX + this.VW + 120;
    for (const b of this.ebul) {
      if (!b.on) continue;
      b.t += dt;
      b.life -= dt;
      if (b.kind === 'spit' || b.kind === 'mortar') b.vy += 900 * dt;
      if (b.kind === 'rock') b.vy += 1300 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 'wave') {
        // shockwaves roll along whatever ground they reach; they die at gaps and water
        const gy = this.groundAt(b.x);
        if (Math.abs(gy - b.y) > 4) b.life = 0;
        if (R() < 0.6) this.spark(b.x, b.y - 4, (R() - 0.5) * 60, -80 - R() * 120, 0.4, 'rgba(180,150,110,0.85)', 600, 4);
      }
      if (b.kind === 'flame' && R() < 0.4) this.spark(b.x, b.y, b.vx * 0.2, -40, 0.3, '#fb923c', -100, 4);
      // ground impacts
      if ((b.kind === 'mortar' || b.kind === 'rock' || b.kind === 'spit') && b.vy > 0) {
        const gy = this.groundAt(b.x);
        const wet = this.inWater(b.x) && gy >= WF - 1;
        const surf = wet ? WS : gy;
        if (b.y >= surf) {
          b.on = false;
          if (wet) this.splash(b.x, WS, b.kind === 'spit' ? 0.5 : 1.2);
          if (b.kind !== 'spit') {
            this.boom(b.x, surf - 10, b.kind === 'rock' ? 70 : 90);
            this.hostApi.sound.playShmupBoom(false);
            const rad = b.kind === 'rock' ? 60 : 80;
            for (const h of this.heroes) {
              if (h.state !== 'play') continue;
              if (Math.abs(h.x - b.x) < rad && Math.abs(h.y - 60 - surf) < rad + 60) this.hurtHero(h, 1, b.x);
            }
          }
          continue;
        }
      }
      if (b.life <= 0 || b.x < camL || b.x > camR || b.y < -200 || b.y > VH + 40) {
        b.on = false;
        continue;
      }
      // heroes (divers are invisible to everything)
      for (const h of this.heroes) {
        if (h.state !== 'play' || h.sub) continue;
        const [x0, y0, x1, y1] = this.heroBox(h);
        if (b.kind === 'wave') {
          if (h.ground && Math.abs(h.y - b.y) < 4 && b.x > x0 - b.r && b.x < x1 + b.r) {
            this.hurtHero(h, 1, b.x);
            b.on = false;
            break;
          }
          continue;
        }
        if (b.x + b.r > x0 && b.x - b.r < x1 && b.y + b.r > y0 && b.y - b.r < y1) {
          this.hurtHero(h, b.dmg, b.x);
          if (b.kind !== 'flame') b.on = false;
          break;
        }
      }
    }
  }

  private updatePicks(dt: number): void {
    for (const p of this.picks) {
      if (!p.on) continue;
      p.t += dt;
      if (!p.rest) {
        const prev = p.y;
        p.vy += 1300 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.vy > 0) {
          const pl = this.landOn(p.x, prev, p.y);
          if (pl) {
            p.y = pl.y;
            if (p.vy > 300) p.vy = -p.vy * 0.35;
            else {
              p.rest = true;
              p.vy = 0;
            }
          }
        }
        if (p.y > WF) {
          p.y = WF;
          p.rest = true;
        }
      }
      if (p.x < this.camX - 100 || p.t > 22) p.on = false;
    }
  }

  // ------------------------------------------------------------ FX
  private spark(x: number, y: number, vx: number, vy: number, life: number, c: string, g: number, s: number): void {
    const p = take(this.sparks);
    if (!p) return;
    p.on = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = p.max = life;
    p.c = c;
    p.g = g;
    p.s = s;
  }
  private boom(x: number, y: number, size: number): void {
    const b = take(this.booms);
    if (!b) return;
    b.on = true;
    b.x = x;
    b.y = y;
    b.size = size;
    b.t = 0;
    b.dur = 0.55 + size / 400;
    for (let i = 0; i < 6; i++) this.spark(x, y, (R() - 0.5) * size * 7, (R() - 0.7) * size * 7, 0.5 + R() * 0.3, R() < 0.5 ? '#fb923c' : '#facc15', 500, 2.5);
  }
  private debrisAt(x: number, y: number, c: string, s: number): void {
    const d = take(this.debris);
    if (!d) return;
    d.on = true;
    d.x = x;
    d.y = y;
    d.vx = (R() - 0.5) * 520;
    d.vy = -260 - R() * 420;
    d.a = R() * TAU;
    d.va = (R() - 0.5) * 16;
    d.w = s * (0.5 + R());
    d.h = s * (0.4 + R() * 0.6);
    d.c = c;
    d.life = 1.6;
  }
  private ring(x: number, y: number): void {
    const r = take(this.rings);
    if (!r) return;
    r.on = true;
    r.x = x;
    r.y = y;
    r.t = 0;
    r.max = 0.9;
  }
  private splash(x: number, y: number, k: number): void {
    for (let i = 0; i < 10 * k; i++) this.spark(x + (R() - 0.5) * 30, y, (R() - 0.5) * 240 * k, -150 - R() * 330 * k, 0.6, 'rgba(210,235,255,0.9)', 1200, 2.5 + R() * 2);
    this.ring(x, y);
    this.ring(x + 10, y);
  }
  private updateFx(dt: number): void {
    for (const p of this.sparks) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.on = false;
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const b of this.booms) {
      if (!b.on) continue;
      b.t += dt;
      if (b.t >= b.dur) b.on = false;
    }
    for (const d of this.debris) {
      if (!d.on) continue;
      d.life -= dt;
      d.vy += 1500 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.a += d.va * dt;
      const gy = this.groundAt(d.x);
      if (d.y > gy && d.vy > 0) {
        d.y = gy;
        d.vy *= -0.3;
        d.vx *= 0.6;
        d.va *= 0.5;
      }
      if (d.life <= 0) d.on = false;
    }
    for (const r of this.rings) {
      if (!r.on) continue;
      r.t += dt;
      if (r.t >= r.max) r.on = false;
    }
    for (const o of this.obst) o.flash = Math.max(0, o.flash - dt);
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t -= dt;
      t.y -= 40 * dt;
      if (t.t <= 0) this.texts.splice(i, 1);
    }
  }

  // ------------------------------------------------------------ radio
  private say(id: RadioId): void {
    const lines = SCRIPT[id];
    if (!lines || !lines.length) return;
    const out: RadioLine[] = lines.map(([who, text]) => {
      if (who === 'DRAGON') return { tag: 'DRAGON', name: 'VAJRA-NAG, THE CRYSTAL STORM DRAGON', portrait: dragonPortraitUrl || this.midPic, color: '#7dd3fc', text, hostile: true };
      if (who === 'STAG') return { tag: 'SPIRIT', name: 'MAHA-MRIGA, THE ANTLERED SPIRIT', portrait: stagPortraitUrl || this.midPic, color: '#f0abfc', text, hostile: true };
      const sp = this.speakers.get(who) ?? { name: `P${who}`, portrait: '/portraits/saroj.jpg', color: '#e2e8f0' };
      return { tag: `P${who}`, name: sp.name, portrait: sp.portrait, color: sp.color, text };
    });
    this.radio.play(out);
  }

  // ------------------------------------------------------------ MID-BOSS: VAJRA-NAG, THE CRYSTAL STORM DRAGON (live 3D)
  private playerScale(): number {
    return 1 + 0.55 * (Math.max(1, this.heroes.length) - 1);
  }

  private startMid(): void {
    const m = this.mid;
    m.on = true;
    m.t = 0;
    m.max = m.hp = Math.round(324 * this.playerScale()); // -40%
    m.p2 = false;
    m.halfSaid = false;
    m.talk = 0;
    m.cycle = 0;
    m.last = '';
    m.dissolve = 0;
    m.charge = 0;
    m.face = -1;
    m.yaw = 0.2;
    m.yawT = 0.2;
    m.depth = 0.36;
    m.haze = 0.6;
    m.x = this.camX + this.VW + 260;
    m.y = 150;
    m.tuck = 1;
    m.rest = 0;
    m.trail.length = 0;
    this.midSet('enter');
    this.trickle = null;
    this.hostApi.sound.playContraMusic('mid'); // same track as the first Quesadilla encounter
  }

  private midSet(mode: MidMode): void {
    const m = this.mid;
    if (mode !== m.mode) m.last = m.mode;
    m.mode = mode;
    m.t = 0;
    m.n = 0;
    m.hit = false;
    m.hitMask = 0;
    m.sx = m.x;
    m.sy = m.y;
    m.sd = m.depth;
  }

  /** tween the anchor from where the mode began toward (tx, ty, td) over D seconds */
  private midFly(tx: number, ty: number, td: number, D: number): number {
    const m = this.mid;
    const u = clamp(m.t / D, 0, 1);
    const e = u * u * (3 - 2 * u);
    m.x = m.sx + (tx - m.sx) * e;
    m.y = m.sy + (ty - m.sy) * e;
    m.depth = m.sd + (td - m.sd) * e;
    return u;
  }

  private midPose(): DragonPose {
    const m = this.mid;
    const beat = Math.sin(m.flapPh);
    const flight = { flap: -0.82 + beat * 0.68 * m.beat - m.glide * 0.18, fold: 1.05 + Math.sin(m.flapPh - 0.8) * 0.55 * m.beat };
    return {
      yaw: m.yaw,
      pitch: m.pitch,
      roll: m.roll,
      flap: flight.flap + (0.05 - flight.flap) * m.rest,
      fold: flight.fold * (1 - m.rest),
      tuck: m.tuck,
      tail: 1 - m.rest * 0.8,
      headYaw: m.headYaw,
      headPitch: m.headPitch,
      charge: m.charge,
      hurt: m.flash > 0 ? 0.28 : 0, // auto-fire keeps him flashing: keep it subtle so the hide never washes out
      dissolve: m.dissolve,
      // sky haze only while it is actually far back: a leftover haze value on the near dragon washed the hide out pale
      haze: m.haze * clamp((1 - m.depth) / 0.3, 0, 1),
      time: this.time,
    };
  }

  /** world-space snout tip */
  private midMouth(): { x: number; y: number } {
    const m = this.mid;
    const p = dragonMouth(this.midPose());
    return { x: m.x + p.x * m.depth, y: m.y + p.y * m.depth };
  }

  /** 0 = miss, 1 = body, 2 = head (only reachable when it is close to the playfield) */
  private midHitTest(x: number, y: number): 0 | 1 | 2 {
    const m = this.mid;
    if (m.depth < 0.8 || m.dissolve > 0.4 || m.mode === 'enter' || m.mode === 'die' || m.mode === 'gone') return 0;
    if (m.y < -120 || m.x < this.camX - 300 || m.x > this.camX + this.VW + 300) return 0;
    const d = m.depth;
    const mo = this.midMouth();
    if (Math.hypot(x - mo.x + m.face * 30 * d, y - mo.y) < 70 * d) return 2;
    const ex = (x - m.x) / (200 * d);
    const ey = (y - m.y - 10 * d) / (110 * d);
    return ex * ex + ey * ey < 1 ? 1 : 0;
  }

  /** body contact against every hero, once per hero per move */
  private midContact(dmg: number): void {
    const m = this.mid;
    if (m.depth < 0.8 || m.dissolve > 0.4) return;
    const d = m.depth;
    for (const h of this.heroes) {
      if (h.state !== 'play' || m.hitMask & (1 << h.idx)) continue;
      const [x0, y0, x1, y1] = this.heroBox(h);
      const cx = clamp(m.x, x0, x1);
      const cy = clamp(m.y + 10 * d, y0, y1);
      const ex = (cx - m.x) / (190 * d);
      const ey = (cy - m.y - 10 * d) / (100 * d);
      if (ex * ex + ey * ey < 1) {
        m.hitMask |= 1 << h.idx;
        this.hurtHero(h, dmg, m.x);
        if (h.state === 'play') {
          h.vy = -560;
          h.ground = null;
        }
      }
    }
  }

  /** feet-on-ground anchor height for a standing (landed) dragon */
  private midStandY(x: number): number {
    const p = this.midPose();
    const foot = dragonPoint({ ...p, tuck: 0 }, -0.3, 0, 0.3);
    return this.groundAt(x) - foot.y;
  }

  private updateMid(dt: number): void {
    const m = this.mid;
    m.t += dt;
    m.flash = Math.max(0, m.flash - dt);
    m.flashCd -= dt;
    const L = this.camX + 260;
    const Rr = this.camX + this.VW - 260;
    const tgt = this.nearestHero(m.x, m.y);
    const toward: 1 | -1 = tgt ? (tgt.x >= m.x ? 1 : -1) : -1;
    const ease = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
    const seg = (a: number, b: number) => {
      const u = clamp((m.t - a) / (b - a), 0, 1);
      return u * u * (3 - 2 * u);
    };
    const px = m.x;
    const py = m.y;
    const hoverY = 300;
    m.beatRate = 7.5;
    m.beatT = 1;
    m.glideT = 0;
    let pitchT: number | null = null;
    let rollT: number | null = null;
    let headPitchT = 0.15;
    let headYawT = -1.3;
    let chargeT = m.p2 ? 0.16 : 0;
    m.yawT = m.face < 0 ? 0.35 : Math.PI - 0.35;

    switch (m.mode) {
      case 'enter': {
        // far flyby in the clouds -> hard bank toward the lens -> dive at the camera -> flare + roar
        const A = this.camX + this.VW + 260;
        m.face = -1;
        if (m.t < 1.9) {
          const u = m.t / 1.9;
          m.x = A + (this.camX + 240 - A) * u;
          m.y = 150 + Math.sin(m.t * 2.2) * 12;
          m.depth = 0.36;
          m.haze = 0.6;
          m.yawT = 0.2;
          m.beatRate = 8;
          if (m.n === 0 && m.t > 0.25) {
            m.n = 1;
            this.flash = 0.35;
            this.hostApi.sound.playConcussionThump();
          }
        } else if (m.t < 2.8) {
          const u = seg(1.9, 2.8);
          m.x = this.camX + 240 + (this.VW * 0.42 - 240) * u;
          m.y = 150 + 60 * u;
          m.depth = 0.36 + 0.26 * u;
          m.haze = 0.6 - 0.3 * u;
          m.yawT = Math.PI / 2 + 0.15;
          rollT = 0.65 * Math.sin(u * Math.PI);
          headYawT = -0.9;
        } else if (m.t < 3.7) {
          const u = seg(2.8, 3.7);
          m.x = this.camX + this.VW * 0.42 + this.VW * 0.12 * u;
          m.y = 210 + 110 * u;
          m.depth = 0.62 + 0.63 * u;
          m.haze = 0.3 * (1 - u);
          m.yawT = Math.PI / 2 + 0.1;
          pitchT = -0.4;
          m.beatT = 0.25;
          m.glideT = 1;
          headYawT = -0.7;
          headPitchT = 0.35;
          if (m.n === 1) {
            m.n = 2;
            this.hostApi.sound.playDragonFlyby();
          }
        } else {
          const u = seg(3.7, 4.5);
          const hx = this.camX + this.VW - 330;
          m.x = this.camX + this.VW * 0.54 + (hx - this.camX - this.VW * 0.54) * u;
          m.y = 320 + (hoverY - 320) * u;
          m.depth = 1.25 - 0.25 * u;
          m.haze = 0;
          m.yawT = Math.PI / 2 + 0.1 - (Math.PI / 2 + 0.1 - 0.35) * u;
          pitchT = 0.35 * (1 - u);
          m.beatRate = 10;
          headYawT = -0.55;
          headPitchT = -0.35;
          chargeT = 0.9;
          if (m.n === 2) {
            m.n = 3;
            this.hostApi.sound.playBossRoar();
            this.shake = 16;
            for (let i = 0; i < 18; i++) this.spark(m.x + (R() - 0.5) * 300, m.y + (R() - 0.5) * 200, (R() - 0.5) * 400, (R() - 0.5) * 400, 0.5, '#a5f3fc', 0, 3);
          }
          if (m.t > 5.0) {
            m.homeX = hx;
            this.midSet('hover');
          }
        }
        break;
      }
      case 'hover': {
        m.face = toward;
        // holds its spot in the air (no drift, no bob) so the heroes get a real window to shoot it
        m.x = ease(m.x, m.homeX, 4);
        m.y = ease(m.y, hoverY, 4);
        m.depth = ease(m.depth, 1, 4);
        m.haze = ease(m.haze, 0, 4);
        if (tgt) headPitchT = clamp(Math.atan2(tgt.y - 90 - m.y, Math.abs(tgt.x - m.x)) * 0.7, -0.3, 0.7);
        if (m.t > (m.p2 ? 1.8 : 2.6)) this.midPick(tgt);
        break;
      }
      case 'breathWarn': {
        chargeT = 1;
        m.beatRate = 6;
        m.y = ease(m.y, hoverY - 20, 3);
        const mo = this.midMouth();
        headPitchT = clamp(Math.atan2(Math.sin(m.beamA0), Math.abs(Math.cos(m.beamA0))) * 0.8, -0.2, 0.9);
        if (R() < 0.9) this.spark(mo.x, mo.y, (R() - 0.5) * 200, (R() - 0.5) * 200, 0.25, R() < 0.5 ? '#e0f2fe' : '#7dd3fc', 0, 2 + R() * 2);
        if (m.t > (m.p2 ? 0.5 : 0.75)) {
          this.midSet('breath');
          this.hostApi.sound.playBossRoar();
        }
        break;
      }
      case 'breath': {
        chargeT = 1;
        m.beatRate = 6;
        const D1 = 1.25;
        const D2 = m.p2 ? 0.8 : 0;
        const u = m.t < D1 ? seg(0, D1) : 1 - clamp((m.t - D1) / Math.max(0.01, D2), 0, 1);
        m.beamA = m.beamA0 + (m.beamA1 - m.beamA0) * u;
        headPitchT = clamp(Math.atan2(Math.sin(m.beamA), Math.abs(Math.cos(m.beamA))) * 0.8, -0.2, 0.9);
        pitchT = 0.12; // recoil
        this.midBeam(dt);
        if (m.t > D1 + D2 + 0.15) {
          m.beamLen = 0;
          this.midSet('hover');
        }
        break;
      }
      case 'orbs': {
        // rears up and spits crackling ball lightning at the heroes
        m.face = toward;
        chargeT = 0.8;
        pitchT = m.t > 0.3 ? 0.35 : 0;
        m.beatRate = 9;
        headPitchT = 0.2;
        const shots = m.p2 ? 5 : 3;
        const k = Math.floor((m.t - 0.45) / 0.16);
        if (m.t > 0.45 && k >= m.n && m.n < shots) {
          m.n++;
          const mo = this.midMouth();
          const a = tgt ? Math.atan2(tgt.y - 80 - mo.y, tgt.x - mo.x) : Math.PI / 2;
          const spread = (m.n - 1 - (shots - 1) / 2) * 0.17;
          const b = this.bullet(mo.x, mo.y, Math.cos(a + spread) * 330, Math.sin(a + spread) * 330, 'plasma', 16, 1);
          if (b) b.life = 4;
          this.hostApi.sound.playCaptureZap();
          for (let i = 0; i < 8; i++) this.spark(mo.x, mo.y, Math.cos(a) * 300 + (R() - 0.5) * 200, Math.sin(a) * 300 + (R() - 0.5) * 200, 0.3, '#bae6fd', 0, 3);
        }
        if (m.t > 0.6 + shots * 0.16 + 0.4) this.midSet('hover');
        break;
      }
      case 'stormUp': {
        // soars far back into the clouds, out of reach
        const u = this.midFly(this.camX + this.VW * 0.5, 150, 0.48, 1.2);
        m.haze = 0.45 * u;
        m.yawT = -Math.PI / 2 + (m.face < 0 ? -0.5 : 0.5); // flies away from the lens
        pitchT = 0.3;
        m.beatRate = 10;
        if (u >= 1) this.midSet('storm');
        break;
      }
      case 'storm': {
        // hangs in the storm clouds and calls lightning down on the heroes
        m.face = toward;
        m.y = 150 + Math.sin(this.time * 1.7) * 10;
        m.haze = 0.45;
        chargeT = 1;
        m.yawT = Math.PI / 2 + toward * -0.6; // looking down at the arena
        headYawT = -0.8;
        headPitchT = 0.5;
        const D = m.p2 ? 3.4 : 2.6;
        const every = m.p2 ? 0.26 : 0.36;
        if (m.t > 0.3 && m.t < D - 0.6 && Math.floor(m.t / every) > m.n) {
          m.n = Math.floor(m.t / every);
          const live = this.heroes.filter((h) => h.state === 'play');
          const h = live.length ? live[m.n % live.length] : null;
          const x = clamp((h ? h.x + h.vx * 0.5 : this.camX + R() * this.VW) + (R() - 0.5) * 140, this.camX + 40, this.camX + this.VW - 40);
          this.bolts.push({ x, t: -0.7 });
          if (R() < 0.35) this.flash = Math.max(this.flash, 0.15);
        }
        if (m.t > D) {
          m.homeX = tgt && tgt.x < this.camX + this.VW / 2 ? Rr : L;
          this.midSet('stormDown');
        }
        break;
      }
      case 'stormDown': {
        // dives back out of the clouds straight at the lens, then levels out
        const u = this.midFly(m.homeX, hoverY, 1, 1.0);
        m.haze = 0.45 * (1 - u);
        m.yawT = Math.PI / 2 + 0.1;
        pitchT = -0.35 * (1 - u);
        m.beatT = 0.4;
        m.glideT = 1;
        if (u >= 1) {
          m.face = toward;
          this.midSet('hover');
        }
        break;
      }
      case 'swoopUp': {
        // climbs out over the top of the screen
        const u = this.midFly(m.sx - m.face * 120, -320, 1, 0.75);
        pitchT = 0.5;
        m.beatRate = 11;
        if (u >= 1) {
          m.swoopDir = tgt && tgt.x > this.camX + this.VW / 2 ? -1 : 1;
          if (R() < 0.3) m.swoopDir = (m.swoopDir * -1) as 1 | -1;
          this.midSet('swoopWarn');
          this.hostApi.sound.playLockOnBeep(2);
        }
        break;
      }
      case 'swoopWarn':
        m.y = -400;
        if (m.t > (m.p2 ? 0.55 : 0.8)) {
          this.midSet('swoop');
          this.hostApi.sound.playDragonFlyby();
        }
        break;
      case 'swoop': {
        // a low strafing pass across the whole arena: crouch under it
        const D = m.p2 ? 1.0 : 1.2;
        const u = clamp(m.t / D, 0, 1);
        const dir = m.swoopDir;
        const x0 = dir > 0 ? this.camX - 320 : this.camX + this.VW + 320;
        m.x = x0 + dir * (this.VW + 640) * u;
        const low = GY - 228;
        m.y = low + (60 - low) * (2 * u - 1) * (2 * u - 1);
        m.depth = 1;
        m.haze = 0;
        m.face = dir;
        m.yawT = dir < 0 ? 0.35 : Math.PI - 0.35;
        m.yaw = m.yawT;
        m.beatT = 0.15;
        m.glideT = 1;
        rollT = -dir * 0.25;
        headPitchT = 0.25;
        if (m.y > low - 60) this.midContact(2);
        if (u >= 1) {
          m.homeX = dir > 0 ? Rr : L;
          m.x = m.homeX;
          m.y = -300;
          this.midSet('stormDown');
        }
        break;
      }
      case 'slamUp': {
        const u = this.midFly(m.sx, -360, 1, 0.6);
        pitchT = 0.6;
        m.beatRate = 12;
        if (u >= 1) {
          m.slamX = tgt ? tgt.x : this.camX + this.VW / 2;
          this.midSet('slamAim');
          this.hostApi.sound.playLockOnBeep(2);
        }
        break;
      }
      case 'slamAim': {
        const D = m.p2 ? 0.7 : 1.0;
        if (tgt && m.t < D - 0.25) m.slamX = ease(m.slamX, tgt.x, 6);
        m.slamX = clamp(m.slamX, this.camX + 200, this.camX + this.VW - 200);
        m.x = m.slamX;
        m.y = -360;
        if (m.t > D) {
          m.face = toward;
          m.yaw = m.yawT = m.face < 0 ? 0.35 : Math.PI - 0.35;
          this.midSet('slamFall');
        }
        break;
      }
      case 'slamFall': {
        // plummets feet-first and lands with a crystal shockwave
        m.tuck = ease(m.tuck, 0, 14);
        m.rest = ease(m.rest, 1, 10);
        m.beatT = 0;
        const sy = this.midStandY(m.x);
        m.y = Math.min(sy, -360 + 2400 * m.t * m.t + 600 * m.t);
        pitchT = 0;
        if (m.y >= sy) {
          m.y = sy;
          const gx = m.x;
          const gy = this.groundAt(gx);
          this.shake = 22;
          this.hostApi.sound.playSlam();
          this.hostApi.sound.playShmupBoom(true);
          this.boom(gx, gy - 20, 140);
          this.bullet(gx - 140, gy - 14, -560, 0, 'wave', 26, 1);
          this.bullet(gx + 140, gy - 14, 560, 0, 'wave', 26, 1);
          const n = m.p2 ? 9 : 6;
          for (let i = 0; i < n; i++) this.bullet(gx + (R() - 0.5) * 120, gy - 40, (R() - 0.5) * 760, -680 - R() * 420, 'rock', 12, 1);
          for (let i = 0; i < 22; i++) this.spark(gx + (R() - 0.5) * 260, gy - 8, (R() - 0.5) * 700, -R() * 600, 0.7, R() < 0.5 ? '#c4b5fd' : '#a5f3fc', 1200, 3 + R() * 3);
          for (const h of this.heroes) if (h.state === 'play' && Math.abs(h.x - gx) < 170 && Math.abs(h.y - gy) < 80) this.hurtHero(h, 2, gx);
          this.midSet('slamLand');
        }
        break;
      }
      case 'slamLand': {
        // grounded: a big damage window, then a tail whip behind it before taking off
        m.tuck = 0;
        m.rest = 1;
        m.beatT = 0;
        m.y = this.midStandY(m.x);
        headPitchT = m.t < 0.4 ? -0.3 : 0.2;
        headYawT = -0.9;
        if (m.t > 0.55 && m.t < 0.8) {
          // tail whip: the body twists, the tail sweeps the ground behind
          m.yaw = m.yawT + Math.sin(((m.t - 0.55) / 0.25) * Math.PI) * 0.6 * -m.face;
          if (m.n === 0) {
            m.n = 1;
            this.hostApi.sound.playWhoosh();
          }
          for (const h of this.heroes) {
            if (h.state !== 'play' || m.hitMask & (1 << h.idx)) continue;
            const bx = m.x - m.face * 230;
            if (Math.abs(h.x - bx) < 190 && h.y > m.y) {
              m.hitMask |= 1 << h.idx;
              this.hurtHero(h, 2, m.x);
            }
          }
        }
        if (m.t > (m.p2 ? 1.0 : 1.5)) {
          m.homeX = m.x < this.camX + this.VW / 2 ? L : Rr;
          this.midSet('takeoff');
          this.hostApi.sound.playWhoosh();
        }
        break;
      }
      case 'takeoff': {
        const u = this.midFly(m.homeX, hoverY, 1, 0.9);
        m.tuck = ease(m.tuck, 1, 4);
        m.rest = ease(m.rest, 0, 6);
        m.beatRate = 12;
        pitchT = 0.3 * (1 - u);
        if (u >= 1) this.midSet('hover');
        break;
      }
      case 'die': {
        // electrocuted by its own storm: spins down, crashes, shatters into crystal dust
        m.deadT += dt;
        m.boomT -= dt;
        chargeT = 0.6 + 0.4 * Math.sin(this.time * 40);
        m.beatT = 0.2;
        m.depth = ease(m.depth, 1, 2);
        m.haze = 0;
        const gy = this.groundAt(m.x) - 150; // lying on its side after the crash
        if (!m.crashed) {
          m.vy += 1400 * dt;
          m.y += m.vy * dt;
          m.x += m.face * 120 * dt;
          m.roll += dt * 4.5;
          rollT = m.roll;
          pitchT = -0.5;
          if (m.y >= gy) {
            m.y = gy;
            m.crashed = true;
            m.crashT = m.deadT;
            m.roll = 0.9;
            this.shake = 26;
            this.boom(m.x, this.groundAt(m.x) - 40, 180);
            this.hostApi.sound.playBigExplosion(0.8);
            for (let i = 0; i < 30; i++) this.spark(m.x + (R() - 0.5) * 400, this.groundAt(m.x) - 10, (R() - 0.5) * 800, -R() * 700, 0.8, R() < 0.5 ? '#c4b5fd' : '#a5f3fc', 1300, 3 + R() * 3);
          }
        } else {
          m.y = gy;
          rollT = 0.9;
          m.tuck = ease(m.tuck, 0.3, 2);
          m.dissolve = clamp((m.deadT - m.crashT - 0.5) / 2.2, 0, 1);
        }
        if (m.boomT <= 0 && m.dissolve < 0.8) {
          m.boomT = 0.14;
          this.boom(m.x + (R() - 0.5) * 380, m.y + (R() - 0.5) * 240, 60 + R() * 70);
          this.hostApi.sound.playShmupBoom(R() < 0.4);
        }
        if (R() < 0.7) this.spark(m.x + (R() - 0.5) * 360, m.y + (R() - 0.5) * 220, (R() - 0.5) * 200, -80 - R() * 200, 0.7, R() < 0.5 ? '#e0f2fe' : '#c4b5fd', -40, 2 + R() * 2);
        if (m.crashed && m.dissolve >= 1) {
          this.flash = 0.8;
          m.on = false;
          m.mode = 'gone';
          this.lockX = null;
          this.goArrow = 3;
          const gx = clamp(m.x, this.camX + 120, this.camX + this.VW - 120);
          this.dropPick(gx - 60, GY - 220, (['S', 'L', 'H', 'C'] as CapKind[])[Math.floor(R() * 4)]);
          this.dropPick(gx + 60, GY - 220, 'hp');
          this.dropPick(gx, GY - 240, 'B');
          for (const h of this.heroes) h.info.p.score += 30000;
          this.say('midDown');
          this.hostApi.sound.playContraMusic(false);
        }
        break;
      }
      case 'gone':
        return;
    }

    // ---- shared animation: wingbeat, facing turn, bank / pitch from velocity, head tracking, charge
    if (m.mode !== 'die' && m.mode !== 'slamFall' && m.mode !== 'slamLand') {
      m.tuck = ease(m.tuck, 1, 3);
      m.rest = ease(m.rest, 0, 4);
    }
    m.beat = ease(m.beat, m.beatT, 4);
    m.glide = ease(m.glide, m.glideT, 4);
    const prevSin = Math.sin(m.flapPh);
    m.flapPh += dt * m.beatRate * (0.4 + m.beat * 0.6);
    if (prevSin > 0 && Math.sin(m.flapPh) <= 0 && m.depth > 0.8 && m.beat > 0.6 && m.y > -100 && R() < 0.5) this.hostApi.sound.playWhoosh();
    if (m.mode !== 'swoop' && m.mode !== 'slamLand') m.yaw = ease(m.yaw, m.yawT, 4.5);
    const vx = dt > 0 ? (m.x - px) / dt : 0;
    const vy = dt > 0 ? (m.y - py) / dt : 0;
    m.pitch = ease(m.pitch, pitchT ?? clamp(-vy / 1100, -0.5, 0.45), 4);
    if (m.mode !== 'die') m.roll = ease(m.roll, rollT ?? clamp(-vx / 1500, -0.5, 0.5) + (m.yawT - m.yaw) * 0.35, 3.5);
    m.headYaw = ease(m.headYaw, headYawT, 4);
    m.headPitch = ease(m.headPitch, headPitchT, 5);
    m.charge = ease(m.charge, chargeT, 5);
    // afterimages on the fast passes
    const fast = m.mode === 'swoop' || m.mode === 'stormDown' || (m.mode === 'enter' && m.t > 2.8 && m.t < 3.8);
    m.trailT -= dt;
    if (fast && m.trailT <= 0) {
      m.trailT = 0.05;
      m.trail.push({ x: m.x, y: m.y, a: 1, d: m.depth });
      if (m.trail.length > 6) m.trail.shift();
    }
    for (const t of m.trail) t.a -= dt * 3.4;
    while (m.trail.length && m.trail[0].a <= 0) m.trail.shift();
    // brushing past the dragon hurts too (not while it is far away or slamming)
    if (m.mode === 'hover' || m.mode === 'orbs' || m.mode === 'breathWarn' || m.mode === 'breath' || m.mode === 'takeoff' || m.mode === 'slamLand') {
      m.hitMask = m.mode === 'slamLand' ? m.hitMask : 0;
      if (m.mode !== 'slamLand') this.midContact(1);
    }
    if (m.mode !== 'die' && m.talk < 1 && m.hp < m.max * 0.8) {
      m.talk = 1;
      this.say('midTalk1');
    } else if (m.mode !== 'die' && m.talk < 2 && m.halfSaid && m.hp < m.max * 0.38) {
      m.talk = 2;
      this.say('midTalk2');
    } else if (m.mode !== 'die' && m.talk < 3 && m.hp < m.max * 0.15) {
      m.talk = 3;
      this.say('midTalk3');
    }
    if (!m.halfSaid && m.hp < m.max * 0.5 && m.mode !== 'die') {
      m.halfSaid = true;
      m.p2 = true;
      this.say('midHalf');
      this.flash = 0.5;
      this.hostApi.sound.playBossRoar();
      for (let i = 0; i < 28; i++) this.spark(m.x + (R() - 0.5) * 360, m.y + (R() - 0.5) * 240, (R() - 0.5) * 600, (R() - 0.5) * 600, 0.7, '#a5f3fc', 0, 3);
    }
  }

  /** next attack: never the same twice in a row, a storm every fifth pick */
  private midPick(tgt: Hero | null): void {
    const m = this.mid;
    m.cycle++;
    let opts: MidMode[] = ['breathWarn', 'orbs', 'swoopUp', 'slamUp', 'breathWarn'];
    if (m.p2) opts.push('orbs', 'slamUp');
    if (m.cycle % 7 === 0) opts = ['stormUp'];
    let next = opts[Math.floor(R() * opts.length)];
    if (next === m.last && opts.length > 1) next = opts[(opts.indexOf(next) + 1) % opts.length];
    if (next === 'breathWarn') {
      // the sweep starts under the dragon and rakes outward past the target
      m.face = tgt ? (tgt.x >= m.x ? 1 : -1) : m.face;
      const mo = this.midMouth();
      const nearX = m.x + m.face * 90;
      const farX = (tgt ? tgt.x : m.x + m.face * 500) + m.face * 380;
      m.beamA0 = Math.atan2(GY - mo.y, nearX - mo.x);
      m.beamA1 = Math.atan2(GY - mo.y, farX - mo.x);
      this.hostApi.sound.playLockOnBeep(1);
    }
    this.midSet(next);
  }

  /** the lightning breath: a jagged beam from the snout to wherever it meets the ground */
  private midBeam(dt: number): void {
    const m = this.mid;
    const mo = this.midMouth();
    const cx = Math.cos(m.beamA);
    const cy = Math.sin(m.beamA);
    let len = 0;
    let ex = mo.x;
    let ey = mo.y;
    for (; len < 1700; len += 16) {
      ex = mo.x + cx * len;
      ey = mo.y + cy * len;
      if (ey >= this.groundAt(ex) - 2 || ex < this.camX - 100 || ex > this.camX + this.VW + 100) break;
    }
    m.beamLen = len;
    m.beamX = ex;
    m.beamY = ey;
    m.sfxT -= dt;
    if (m.sfxT <= 0) {
      m.sfxT = 0.11;
      this.hostApi.sound.playCaptureZap();
      this.boom(ex, ey - 12, 46);
    }
    for (let i = 0; i < 3; i++) this.spark(ex, ey - 4, (R() - 0.5) * 500, -R() * 500, 0.45, R() < 0.5 ? '#e0f2fe' : '#7dd3fc', 1100, 2 + R() * 2);
    this.shake = Math.max(this.shake, 4);
    for (const h of this.heroes) {
      if (h.state !== 'play' || h.sub) continue;
      const [x0, y0, x1, y1] = this.heroBox(h);
      const hx = (x0 + x1) / 2;
      const hy = (y0 + y1) / 2;
      const t = clamp((hx - mo.x) * cx + (hy - mo.y) * cy, 0, len);
      const d = Math.hypot(mo.x + cx * t - hx, mo.y + cy * t - hy);
      if (d < 26 + (y1 - y0) / 2 * 0.6) this.hurtHero(h, 1, mo.x);
    }
  }

  private shotVsMid(s: Shot): void {
    const zone = this.midHitTest(s.x, s.y);
    if (!zone) return;
    if (s.pierce) {
      if (s.hits.includes(-1)) return;
      s.hits.push(-1);
    }
    this.hurtMid(s.dmg * (zone === 2 ? 1.5 : 0.8), s.owner, false);
    this.impact(s);
    // crystal chips
    for (let i = 0; i < 2; i++) this.spark(s.x, s.y, -s.vx * 0.15 + (R() - 0.5) * 220, -R() * 220, 0.3, zone === 2 ? '#f0abfc' : '#c4b5fd', 700, 2);
    if (!s.pierce) s.on = false;
  }

  private hurtMid(dmg: number, owner: number, _splash: boolean): void {
    const m = this.mid;
    if (m.mode === 'enter' || m.mode === 'die' || m.mode === 'gone' || m.depth < 0.8 || m.y < -120) return;
    m.hp -= dmg;
    if (m.flashCd <= 0) {
      m.flash = 0.05;
      m.flashCd = 0.2;
    }
    const h = this.heroes[owner];
    if (h) h.info.p.score += Math.round(dmg * 10);
    if (m.hp <= 0) {
      m.hp = 0;
      this.midSet('die');
      m.deadT = 0;
      m.boomT = 0;
      m.vy = -200;
      m.crashed = false;
      m.beamLen = 0;
      m.trail.length = 0;
      this.bolts.length = 0;
      for (const b of this.ebul) b.on = false;
      this.hostApi.sound.playBossRoar();
    }
  }

  /** spirit / storm lightning bolts (both bosses): a warning column, then the strike */
  private updateBolts(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      const prev = b.t;
      b.t += dt;
      if (prev < 0 && b.t >= 0) {
        this.hostApi.sound.playConcussionThump();
        this.shake = Math.max(this.shake, 6);
        const gy = this.groundAt(b.x);
        this.boom(b.x, (gy >= WF - 1 ? WS : gy) - 20, 80);
        // submerged heroes are safe from the lightning
        for (const h of this.heroes) if (h.state === 'play' && !h.sub && Math.abs(h.x - b.x) < 52) this.hurtHero(h, 1, b.x);
      }
      if (b.t > 0.25) this.bolts.splice(i, 1);
    }
  }

  // ------------------------------------------------------------ FINAL BOSS: MAHA-MRIGA, THE ANTLERED SPIRIT (live 3D)
  private startStag(): void {
    const s = this.stag;
    s.on = true;
    s.t = 0;
    s.max = s.hp = Math.round(456 * this.playerScale()); // 760 - 40%
    s.p2 = false;
    s.halfSaid = false;
    s.cycle = 0;
    s.last = '';
    s.pick = '';
    s.dissolve = 0;
    s.glow = 0.2;
    s.face = -1;
    s.yaw = 0.35;
    s.trail.length = 0;
    this.bolts.length = 0;
    // bounds a full leap in from off the right edge
    s.x = this.level.finalX + this.VW + 420;
    s.y = GY - 520;
    s.homeX = this.level.finalX + this.VW - 300;
    s.vx = (s.homeX - s.x) / 1.15;
    s.vy = -600;
    s.air = true;
    this.stagSet('enter');
    this.trickle = null;
    this.hostApi.sound.playContraMusic(true);
    this.hostApi.sound.playDragonFlyby();
  }

  private stagSet(mode: StagMode): void {
    const s = this.stag;
    if (mode !== s.mode) s.last = s.mode;
    s.mode = mode;
    s.t = 0;
    s.n = 0;
    s.hit = false;
  }

  /** current 3D pose snapshot (also used for hit boxes) */
  private stagPose(): StagPose {
    const s = this.stag;
    const gallop = s.gait > 0.5;
    return {
      yaw: s.yaw,
      pitch: s.pitch,
      pivotX: s.pivotX,
      pivotY: s.pivotY,
      legPhase: s.legPhase,
      legAmp: s.legAmp,
      legOff: gallop ? [0, 0.7, Math.PI, Math.PI + 0.7] : [0, Math.PI, Math.PI, 0],
      legBias: s.legBias,
      head: clamp(s.head, -0.5, 0.6),
      tail: s.tail,
      glow: s.glow,
      antler: s.antler,
      hurt: s.flash > 0 ? 0.55 : 0,
      dissolve: s.dissolve,
      squash: s.squash,
      time: this.time,
    };
  }

  /** world position of a rig point on the stag */
  private stagAt(rx: number, ry: number): { x: number; y: number } {
    const p = stagPoint(this.stagPose(), rx, ry);
    return { x: this.stag.x + p.x, y: this.stag.y + p.y };
  }

  /** a melee strike: hits every hero overlapping the box once per swing */
  private stagStrike(x0: number, y0: number, x1: number, y1: number, dmg: number): void {
    const s = this.stag;
    if (s.hit) return;
    for (const h of this.heroes) {
      if (h.state !== 'play' || h.invuln > 0) continue;
      const [hx0, hy0, hx1, hy1] = this.heroBox(h);
      if (hx1 > Math.min(x0, x1) && hx0 < Math.max(x0, x1) && hy1 > y0 && hy0 < y1) {
        this.hurtHero(h, dmg, s.x);
        s.hit = true;
        if (h.state === 'play') {
          // knocked flying
          h.vy = -620;
          h.ground = null;
          h.x += (h.x < s.x ? -1 : 1) * 40;
        }
      }
    }
  }

  private stagShock(x: number, y: number, power: number): void {
    this.shake = Math.max(this.shake, 10 + power * 8);
    this.hostApi.sound.playSlam();
    for (let i = 0; i < 12; i++) this.spark(x + (R() - 0.5) * 120, y - 4, (R() - 0.5) * 520, -R() * 420, 0.6, 'rgba(180,150,110,0.9)', 1100, 4 + R() * 3);
    if (Math.abs(this.groundAt(x) - y) < 4) {
      this.bullet(x - 90, y - 14, -520 - power * 120, 0, 'wave', 24, 1);
      this.bullet(x + 90, y - 14, 520 + power * 120, 0, 'wave', 24, 1);
    } else this.splash(x, WS, 1.6);
    for (const h of this.heroes) {
      if (h.state === 'play' && h.ground && Math.abs(h.x - x) < 150 + power * 40 && Math.abs(h.y - y) < 60) this.hurtHero(h, 1, x);
    }
  }

  private stagFloor(x: number): number {
    const gy = this.groundAt(x);
    return gy >= WF - 1 ? WF : gy;
  }

  private updateStag(dt: number): void {
    const s = this.stag;
    s.t += dt;
    s.flash = Math.max(0, s.flash - dt);
    s.flashCd -= dt;
    const tgt = this.nearestHero(s.x, s.y);
    const L = this.camX + 190;
    const Rr = this.camX + this.VW - 190;
    const dx = tgt ? tgt.x - s.x : -300;
    const toward: 1 | -1 = dx >= 0 ? 1 : -1;
    const ease = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
    // agile 3D turn: spins through a 3/4 front view toward the new facing
    // attacks swing him further round to the lens so both antlers read
    const showAntlers = s.mode === 'sweepWarn' || s.mode === 'sweep' || s.mode === 'dashWarn' || s.mode === 'howl' || s.mode === 'howlIntro' || s.mode === 'rear';
    const yawOff = 0.35 + (showAntlers ? 0.3 : 0);
    const yawTo = s.face < 0 ? yawOff : Math.PI - yawOff;
    s.yaw = ease(s.yaw, yawTo, s.mode === 'dash' ? 4 : 9);
    s.glow = ease(s.glow, s.p2 ? 1 : 0.25, 2);
    // relax the pose toward neutral unless an attack drives it
    const relax = (k: number) => {
      s.pitch = ease(s.pitch, 0, k);
      s.head = ease(s.head, 0, k);
      s.squash = ease(s.squash, 0, k);
      s.antler = ease(s.antler, 0, k * 0.6);
      for (let i = 0; i < 4; i++) s.legBias[i] = ease(s.legBias[i], 0, k);
    };
    // gravity while airborne; true on touchdown
    const fly = () => {
      s.vy += 2600 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const floor = this.stagFloor(s.x);
      if (s.vy > 0 && s.y >= floor) {
        s.y = floor;
        s.air = false;
        return true;
      }
      return false;
    };
    // afterimages for the fast moves
    const fast = s.mode === 'dash' || s.mode === 'leap' || s.mode === 'bounce' || s.mode === 'flip' || s.mode === 'enter' || s.mode === 'blinkOut';
    s.trailT -= dt;
    if (fast && s.trailT <= 0) {
      s.trailT = 0.045;
      s.trail.push({ x: s.x, y: s.y, a: 1 });
      if (s.trail.length > 7) s.trail.shift();
    }
    for (const t of s.trail) t.a -= dt * 3.2;
    while (s.trail.length && s.trail[0].a <= 0) s.trail.shift();

    switch (s.mode) {
      case 'enter':
        s.gait = 1;
        s.legAmp = 0.2;
        s.legBias = [0.7, 0.5, -0.6, -0.5];
        s.pitch = clamp(-s.vy / 2600, -0.4, 0.4);
        s.pivotX = 0;
        s.pivotY = 0.85;
        if (fly()) {
          s.vx = 0;
          s.pitch = 0;
          this.stagShock(s.x, s.y, 1.4);
          this.say('bossIn');
          this.stagSet('howlIntro');
        }
        break;
      case 'howlIntro':
        relax(6);
        s.head = ease(s.head, -0.45, 6);
        s.antler = Math.min(1.5, s.antler + dt * 3);
        s.pitch = ease(s.pitch, 0.35, 5);
        s.pivotX = 0.47;
        s.pivotY = 0;
        s.legBias[0] = Math.sin(this.time * 16) * 0.7;
        s.legBias[1] = Math.cos(this.time * 16) * 0.7;
        if (s.t > 0.25 && s.n === 0) {
          s.n = 1;
          this.hostApi.sound.playBossRoar();
          this.shake = 16;
        }
        if (s.t > 1.8) this.stagSet('stalk');
        break;
      case 'stalk': {
        relax(8);
        s.face = toward;
        s.gait = 0;
        const want = tgt ? tgt.x - s.face * 380 : s.x;
        let v = clamp((want - s.x) * 2.4, -340, 340);
        if (v * s.face < 0) v = clamp(v, -140, 140); // backing off: short wary back-steps, not a glide
        if (Math.abs(v) < 24) v = 0;
        s.vx = ease(s.vx, v, 6);
        s.x = clamp(s.x + s.vx * dt, L, Rr);
        const spd = Math.abs(s.vx);
        s.legAmp = ease(s.legAmp, spd < 12 ? 0 : Math.min(0.4, 0.16 + spd / 1000), 8);
        // planted hooves: stride rate follows ground speed (leg ~130 units), reversed when stepping back
        s.legPhase += dt * Math.sign(s.vx * s.face) * (spd / (Math.max(0.14, s.legAmp) * 130));
        s.tail = ease(s.tail, 0.2, 3);
        if (s.t > (s.p2 ? 0.45 : 0.8) + R() * 0.3) {
          s.vx = 0;
          this.stagPick(tgt, dx);
        }
        break;
      }
      case 'dashWarn':
        s.face = toward;
        s.head = ease(s.head, 0.6, 10);
        s.antler = Math.min(1.2, s.antler + dt * 4);
        s.squash = ease(s.squash, 0.06, 8);
        s.legAmp = 0;
        s.legBias[1] = Math.sin(s.t * 26) * 0.5; // pawing the ground
        if (R() < 0.5) this.spark(s.x + s.face * 70, s.y - 4, -s.face * (60 + R() * 120), -R() * 160, 0.5, 'rgba(160,140,110,0.85)', 600, 4);
        if (s.t > (s.p2 ? 0.32 : 0.48)) {
          this.stagSet('dash');
          this.hostApi.sound.playHarleyRev(0.8);
        }
        break;
      case 'dash': {
        s.gait = 1;
        s.legAmp = 0.7;
        s.legPhase += dt * 24;
        s.head = ease(s.head, 0.55, 10);
        s.squash = ease(s.squash, 0, 8);
        s.legBias[1] = ease(s.legBias[1], 0, 10);
        s.x += s.face * (s.p2 ? 1350 : 1150) * dt;
        if (R() < 0.8) this.spark(s.x - s.face * 120, s.y - 4, -s.face * 200, -R() * 200, 0.5, 'rgba(160,140,110,0.85)', 600, 5);
        const tip = this.stagAt(-0.86, 1.3);
        this.stagStrike(tip.x - 60, s.y - 380, tip.x + 60, s.y, 2);
        this.stagStrike(s.x - 150, s.y - 250, s.x + 150, s.y, 2);
        if ((s.face < 0 && s.x <= L) || (s.face > 0 && s.x >= Rr) || s.t > 2.5) {
          s.x = clamp(s.x, L, Rr);
          this.stagSet('skid');
          this.hostApi.sound.playTireScreech();
        }
        break;
      }
      case 'skid':
        s.legAmp = ease(s.legAmp, 0, 6);
        s.pitch = ease(s.pitch, 0.18, 10);
        s.pivotX = 0.47;
        s.pivotY = 0;
        s.legBias = [-0.5, -0.4, 0.3, 0.2];
        if (R() < 0.7) this.spark(s.x + s.face * 100, s.y - 4, s.face * 160, -R() * 220, 0.5, 'rgba(160,140,110,0.85)', 600, 5);
        if (s.t > 0.4) {
          s.face = toward;
          // enraged: doubles back at once
          if (s.p2 && s.last === 'dash' && R() < 0.45) this.stagSet('dashWarn');
          else this.stagSet('stalk');
        }
        break;
      case 'leapWarn':
        s.face = toward;
        s.squash = ease(s.squash, 0.2, 12);
        s.head = ease(s.head, 0.3, 10);
        s.legAmp = ease(s.legAmp, 0, 10);
        if (s.t > (s.p2 ? 0.24 : 0.36)) {
          const tx = clamp(tgt ? tgt.x + tgt.vx * 0.3 : s.x, L - 60, Rr + 60);
          const T = 0.95;
          s.vx = (tx - s.x) / T;
          s.vy = -0.5 * 2600 * T;
          s.air = true;
          s.pivotX = 0;
          s.pivotY = 0.85;
          this.stagSet('leap');
          this.hostApi.sound.playWhoosh();
        }
        break;
      case 'leap': {
        s.squash = ease(s.squash, -0.06, 12);
        s.pitch = clamp(-s.vy / 2600, -0.45, 0.45);
        s.legAmp = 0;
        s.legBias = [0.8, 0.6, -0.7, -0.6];
        s.head = ease(s.head, 0.35, 6);
        const lead = this.stagAt(-0.45, 0.2);
        this.stagStrike(lead.x - 90, s.y - 300, lead.x + 90, s.y + 10, 2);
        if (fly()) {
          s.vx = 0;
          this.stagShock(s.x + s.face * 80, s.y, 1);
          this.stagSet('land');
        }
        break;
      }
      case 'land':
        s.squash = ease(s.squash, 0.14, 20);
        s.pitch = ease(s.pitch, 0, 10);
        s.legBias = [0, 0, 0, 0];
        if (s.t > 0.3) {
          if (s.p2 && s.last === 'leap' && R() < 0.5) this.stagSet('sweepWarn');
          else this.stagSet('stalk');
        }
        break;
      case 'rear': {
        // up on the hind legs, flailing, then a hoof slam - three (four when enraged) times, walking forward
        s.face = toward;
        s.pivotX = 0.47;
        s.pivotY = 0;
        const cyc = 0.46;
        const k = (s.t % cyc) / cyc;
        const up = k < 0.72;
        s.pitch = up ? ease(s.pitch, 0.9, 9) : ease(s.pitch, 0, 30);
        s.head = ease(s.head, up ? -0.3 : 0.2, 9);
        s.legBias[0] = up ? Math.sin(this.time * 30) * 0.9 + 0.5 : -0.2;
        s.legBias[1] = up ? Math.cos(this.time * 30) * 0.9 + 0.5 : -0.2;
        s.legAmp = 0;
        const idx = Math.floor(s.t / cyc);
        if (!up && s.n <= idx) {
          s.n = idx + 1;
          s.hit = false;
          s.x = clamp(s.x + s.face * 70, L, Rr);
          const hoof = this.stagAt(-0.4, 0);
          this.stagShock(hoof.x, s.y, 0.4);
          this.stagStrike(hoof.x - 120, s.y - 220, hoof.x + 120, s.y + 10, 2);
          if (idx === 0) this.hostApi.sound.playBossRoar();
        }
        if (s.t > cyc * (s.p2 ? 4 : 3)) this.stagSet('stalk');
        break;
      }
      case 'kickWarn':
        // the target is behind him: a hind-leg buck kick without turning
        s.pivotX = -0.33;
        s.pivotY = 0;
        s.head = ease(s.head, 0.5, 10);
        s.legBias[2] = ease(s.legBias[2], 0.45, 12);
        s.legBias[3] = ease(s.legBias[3], 0.45, 12);
        s.pitch = ease(s.pitch, -0.12, 10);
        if (s.t > 0.26) {
          this.stagSet('kick');
          this.hostApi.sound.playWhoosh();
        }
        break;
      case 'kick': {
        s.pitch = ease(s.pitch, -0.42, 18);
        s.legBias[2] = ease(s.legBias[2], -1.3, 22);
        s.legBias[3] = ease(s.legBias[3], -1.3, 22);
        const hoof = this.stagAt(0.75, 0.2);
        this.stagStrike(hoof.x - 140, s.y - 260, hoof.x + 140, s.y + 10, 2);
        if (s.t > 0.12 && s.n === 0) {
          s.n = 1;
          this.shake = Math.max(this.shake, 8);
          for (let i = 0; i < 10; i++) this.spark(hoof.x, s.y - 120, -s.face * (200 + R() * 300), (R() - 0.5) * 300, 0.4, '#f0abfc', 0, 3);
        }
        if (s.t > 0.45) this.stagSet('stalk');
        break;
      }
      case 'sweepWarn':
        s.face = toward;
        s.head = ease(s.head, -0.5, 12);
        s.antler = Math.min(1.4, s.antler + dt * 5);
        s.legAmp = 0;
        if (s.t > (s.p2 ? 0.22 : 0.34)) {
          this.stagSet('sweep');
          this.hostApi.sound.playKhukuriSlash();
        }
        break;
      case 'sweep': {
        // antlers scoop forward through the ground and up
        // a lunging gallop: the whole body dips onto the front legs while the head drives the antlers through
        const k = clamp(s.t / 0.3, 0, 1);
        const scoop = Math.sin(k * Math.PI * 0.85);
        s.head = ease(s.head, -0.35 + scoop * 0.85, 18);
        s.pivotX = -0.4;
        s.pivotY = 0;
        s.pitch = ease(s.pitch, -0.2 * scoop, 14);
        s.gait = 1;
        s.legAmp = ease(s.legAmp, s.t < 0.36 ? 0.45 : 0, 10);
        s.legPhase += dt * (s.t < 0.36 ? 15 : 0);
        if (s.t < 0.36) s.x = clamp(s.x + s.face * 300 * dt, L, Rr);
        const tip = this.stagAt(-0.86, 1.25);
        this.stagStrike(Math.min(s.x, tip.x) - 40, s.y - 400, Math.max(s.x, tip.x) + s.face * 70 + 40, s.y, 2);
        if (s.t > 0.18 && s.n === 0) {
          s.n = 1;
          const wx = s.x + s.face * 200;
          this.bullet(wx, this.stagFloor(wx) - 14, s.face * 640, 0, 'wave', 26, 1);
          for (let i = 0; i < 14; i++) this.spark(tip.x, tip.y, s.face * (200 + R() * 400), (R() - 0.5) * 400, 0.45, '#67e8f9', 0, 3);
        }
        if (s.t > 0.5) {
          // enraged: a second scoop straight away (once)
          if (s.p2 && s.last !== 'sweep') this.stagSet('sweepWarn');
          else this.stagSet('stalk');
        }
        break;
      }
      case 'flip': {
        // evasive backflip away from the target, bursting spirit orbs as it lands
        if (s.n === 0) {
          s.n = 1;
          s.face = toward;
          const tx = clamp(s.x - toward * 520, L, Rr);
          s.vx = (tx - s.x) / 0.9;
          s.vy = -1170;
          s.air = true;
          s.pivotX = 0;
          s.pivotY = 0.85;
          this.hostApi.sound.playWhoosh();
        }
        s.pitch = Math.min(TAU, (s.t / 0.88) * TAU);
        s.legBias = [0.9, 0.9, -0.8, -0.8];
        s.legAmp = 0;
        if (fly()) {
          s.pitch = 0;
          s.vx = 0;
          this.stagShock(s.x, s.y, 0.5);
          const head = this.stagAt(-0.6, 1.2);
          for (let i = 0; i < 9; i++) {
            const a = (s.face > 0 ? 0 : Math.PI) + (i - 4) * 0.2;
            this.plasma(head.x, head.y, a, 360);
          }
          this.stagSet('stalk');
        }
        break;
      }
      case 'bounce': {
        // pinball: leap to the screen edge, kick off it and dive-kick the target; 2 (3 enraged) times
        if (!s.air) {
          if (s.n >= (s.p2 ? 3 : 2) * 2) {
            s.vx = 0;
            this.stagSet('stalk');
            break;
          }
          const edgeX = (tgt ? tgt.x : s.x) < (L + Rr) / 2 ? Rr + 120 : L - 120;
          s.vx = (edgeX - s.x) / 0.55;
          s.vy = -1500;
          s.air = true;
          s.pivotX = 0;
          s.pivotY = 0.85;
          s.n++;
          this.hostApi.sound.playWhoosh();
        }
        s.legAmp = 0;
        if (s.vx !== 0) s.face = s.vx > 0 ? 1 : -1;
        s.pitch = ease(s.pitch, s.vy < 0 ? 0.4 : -0.55, 8);
        s.legBias = s.vy < 0 ? [0.8, 0.7, -0.7, -0.6] : [-0.6, -0.5, 0.4, 0.4];
        // wall kick at the edge (once per jump: n is odd while heading out)
        if (s.n % 2 === 1 && (s.x >= Rr + 100 || s.x <= L - 100)) {
          s.x = clamp(s.x, L - 100, Rr + 100);
          const tx = tgt ? tgt.x : (L + Rr) / 2;
          const ty = tgt ? tgt.y : GY;
          for (let i = 0; i < 16; i++) this.spark(s.x + (s.x > tx ? 80 : -80), s.y - 200, (R() - 0.5) * 300, (R() - 0.5) * 500, 0.5, '#f0abfc', 300, 3);
          this.shake = Math.max(this.shake, 8);
          this.hostApi.sound.playMetalClang();
          const T = 0.5;
          s.vx = (tx - s.x) / T;
          s.vy = (ty - s.y - 0.5 * 2600 * T * T) / T;
          s.face = s.vx > 0 ? 1 : -1;
          s.hit = false;
          s.n++;
        }
        const body = this.stagAt(-0.2, 0.4);
        this.stagStrike(body.x - 150, s.y - 330, body.x + 150, s.y + 10, 2);
        if (fly()) {
          s.vx = 0;
          s.hit = false;
          if (s.n % 2 === 1) s.n++; // landed without reaching a wall
          this.stagShock(s.x, s.y, 0.8);
          s.pitch = 0;
          s.x = clamp(s.x, L, Rr);
        }
        break;
      }
      case 'howl': {
        // antlers charge with spirit lightning, then bolts strike where the heroes stand
        s.face = toward;
        s.pivotX = 0.47;
        s.pivotY = 0;
        s.pitch = ease(s.pitch, 0.3, 6);
        s.head = ease(s.head, -0.5, 6);
        s.antler = Math.min(1.8, s.antler + dt * 2.2);
        s.legAmp = 0;
        if (R() < 0.9) {
          const a = this.stagAt(-0.5 + (R() - 0.5) * 0.7, 1.55 + R() * 0.3);
          this.spark(a.x, a.y, (R() - 0.5) * 80, -60 - R() * 120, 0.4, R() < 0.5 ? '#67e8f9' : '#f0abfc', -50, 3);
        }
        if (s.t > 0.5 && s.n === 0) {
          s.n = 1;
          this.hostApi.sound.playBossRoar();
          const n = s.p2 ? 6 : 4;
          const live = this.heroes.filter((h) => h.state === 'play');
          for (let i = 0; i < n; i++) {
            const h = live.length ? live[i % live.length] : null;
            const jit = i >= live.length ? (R() - 0.5) * 500 : 0;
            const x = clamp((h ? h.x : this.camX + R() * this.VW) + jit, this.camX + 30, this.camX + this.VW - 30);
            this.bolts.push({ x, t: -0.75 - i * 0.22 });
          }
        }
        if (s.t > 1.9) this.stagSet('stalk');
        break;
      }
      case 'blinkOut':
        s.dissolve = Math.min(1, s.dissolve + dt * 3);
        s.legAmp = 0;
        if (s.dissolve >= 1) {
          // reappear behind the target, facing its back
          if (tgt) {
            const side: 1 | -1 = tgt.face > 0 ? -1 : 1;
            s.x = clamp(tgt.x + side * 300, L, Rr);
            s.face = side > 0 ? -1 : 1;
            s.yaw = s.face < 0 ? 0.35 : Math.PI - 0.35;
          }
          s.y = this.stagFloor(s.x);
          this.stagSet('blinkIn');
          this.hostApi.sound.playCaptureZap();
          for (let i = 0; i < 20; i++) this.spark(s.x + (R() - 0.5) * 260, s.y - R() * 360, (R() - 0.5) * 200, -R() * 200, 0.6, '#f0abfc', -100, 3);
        }
        break;
      case 'blinkIn':
        s.dissolve = Math.max(0, s.dissolve - dt * 4);
        if (s.dissolve <= 0) this.stagSet('sweepWarn');
        break;
      case 'die':
        s.deadT += dt;
        s.boomT -= dt;
        s.legAmp = 0;
        s.legBias = [0.9, 0.9, 0.5, 0.5];
        s.squash = ease(s.squash, 0.18, 1.5);
        s.pivotX = 0;
        s.pivotY = 0;
        s.pitch = ease(s.pitch, -0.25, 1.2);
        s.head = ease(s.head, 0.7, 1.5);
        s.glow = 1.5;
        s.dissolve = clamp((s.deadT - 1.6) / 3.2, 0, 1);
        if (s.air) fly();
        if (s.boomT <= 0 && s.deadT < 4.4) {
          s.boomT = 0.12;
          this.boom(s.x + (R() - 0.5) * 340, s.y - 40 - R() * 340, 70 + R() * 80);
          this.hostApi.sound.playShmupBoom(R() < 0.4);
          this.shake = Math.max(this.shake, 8);
        }
        if (R() < 0.8) this.spark(s.x + (R() - 0.5) * 300, s.y - R() * 380, (R() - 0.5) * 60, -80 - R() * 160, 1.2, R() < 0.6 ? '#f0abfc' : '#67e8f9', -60, 3 + R() * 2);
        if (s.deadT > 4.9) {
          this.flash = 1.2;
          this.shake = 26;
          for (let i = 0; i < 12; i++) this.boom(s.x + (R() - 0.5) * 420, s.y - R() * 420, 120);
          this.hostApi.sound.playBigExplosion(1);
          s.mode = 'gone';
          s.on = false;
          for (const h of this.heroes) h.info.p.score += 80000;
          this.say('bossDown');
          this.phase = 'outro';
          this.phaseT = 0;
          this.lockX = null;
          this.hostApi.sound.playStageClear();
        }
        return;
      case 'gone':
        return;
    }
    // ground the stag between moves
    if (!s.air && s.mode !== 'blinkOut' && s.mode !== 'blinkIn') s.y = this.stagFloor(s.x);
    // body contact
    if (s.dissolve < 0.5) {
      for (const h of this.heroes) {
        if (h.state !== 'play') continue;
        const [x0, y0, x1, y1] = this.heroBox(h);
        if (x1 > s.x - 120 && x0 < s.x + 120 && y1 > s.y - 230 && y0 < s.y) this.hurtHero(h, 1, s.x);
      }
    }
    if (!s.halfSaid && s.hp < s.max * 0.5) {
      s.halfSaid = true;
      s.p2 = true;
      this.say('bossHalf');
      this.flash = 0.6;
      this.hostApi.sound.playBossRoar();
      for (let i = 0; i < 30; i++) this.spark(s.x + (R() - 0.5) * 300, s.y - R() * 380, (R() - 0.5) * 500, -R() * 500, 0.9, '#f0abfc', 300, 4);
    }
  }

  /** pick the next attack from range + position, never the same one twice in a row */
  private stagPick(tgt: Hero | null, dx: number): void {
    const s = this.stag;
    const dist = Math.abs(dx);
    const behind = tgt ? dx * s.face < 0 : false;
    let opts: StagMode[];
    if (dist < 280) opts = behind ? ['kickWarn', 'kickWarn', 'flip'] : ['sweepWarn', 'rear', 'flip', 'sweepWarn'];
    else if (dist < 650) opts = ['dashWarn', 'leapWarn', 'rear', 'bounce'];
    else opts = ['leapWarn', 'dashWarn', 'howl', 'bounce'];
    if (s.p2) opts.push('blinkOut', 'howl', 'dashWarn');
    if (s.cycle % 5 === 4) opts = ['howl'];
    s.cycle++;
    // never the same move twice in a row (the list can hold duplicates, so filter rather than step to a neighbour)
    const fresh = opts.filter((o) => o !== s.pick);
    if (fresh.length) opts = fresh;
    // after an antler sweep or a buck kick up close, back off with a leap or a dash instead of grinding in place
    if (dist < 280 && (s.pick === 'sweepWarn' || s.pick === 'kickWarn' || s.pick === 'rear')) opts = ['leapWarn', 'dashWarn', 'flip'];
    let next = opts[Math.floor(R() * opts.length)];
    s.pick = next;
    if (next !== 'kickWarn' && next !== 'flip' && next !== 'blinkOut') s.face = dx >= 0 ? 1 : -1;
    this.stagSet(next);
    if (next === 'dashWarn' || next === 'howl') this.hostApi.sound.playLockOnBeep(2);
  }

  private shotVsStag(sh: Shot): void {
    const s = this.stag;
    if (s.dissolve > 0.5 || s.mode === 'enter') return;
    const head = this.stagAt(-0.6, 1.2);
    const inHead = Math.abs(sh.x - head.x) < 70 && Math.abs(sh.y - head.y) < 70;
    const body = this.stagAt(0.05, 0.75);
    const inBody = Math.abs(sh.x - body.x) < 170 && Math.abs(sh.y - body.y) < 110;
    const legs = Math.abs(sh.x - s.x) < 150 && sh.y > s.y - 160 && sh.y < s.y;
    if (!inHead && !inBody && !legs) return;
    if (sh.pierce) {
      if (sh.hits.includes(-2)) return;
      sh.hits.push(-2);
    }
    this.hurtStag(sh.dmg * (inHead ? 1.4 : 0.75), sh.owner);
    this.impact(sh);
    if (inHead) this.spark(sh.x, sh.y, (R() - 0.5) * 200, -R() * 200, 0.35, '#f0abfc', 300, 3);
    if (!sh.pierce) sh.on = false;
  }

  private hurtStag(dmg: number, owner: number): void {
    const s = this.stag;
    if (s.mode === 'enter' || s.mode === 'die' || s.mode === 'gone' || s.dissolve > 0.5) return;
    s.hp -= dmg;
    // rate-limited flicker so constant fire doesn't bleach the fur
    if (s.flashCd <= 0) {
      s.flash = 0.05;
      s.flashCd = 0.2;
    }
    const h = this.heroes[owner];
    if (h) h.info.p.score += Math.round(dmg * 10);
    if (s.hp <= 0) {
      s.hp = 0;
      this.stagSet('die');
      s.deadT = 0;
      s.boomT = 0;
      s.dissolve = 0;
      s.vx = 0;
      s.trail.length = 0;
      this.bolts.length = 0;
      for (const b of this.ebul) b.on = false;
      for (const e of this.enemies) if (e.on) this.hurtEnemy(e, 99, owner);
      this.hostApi.sound.playBossRoar();
    }
  }

  // ================================================================ RENDER
  render(ctx: CanvasRenderingContext2D): void {
    if (this.loader && ctx === this.ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.loader.draw(ctx, this.W, this.fullH);
      return;
    }
    // portrait: draw only the middle of the logical view (camX is restored right after, so the game never sees it)
    const camLogical = this.camX;
    this.camX += this.viewL;
    try {
      this.renderFrame(ctx);
    } finally {
      this.camX = camLogical;
    }
  }

  private renderFrame(ctx: CanvasRenderingContext2D): void {
    const W = this.W;
    const H = this.fullH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, W, H);
    const sx = this.shake > 0 ? (R() - 0.5) * this.shake : 0;
    const sy = this.shake > 0 ? (R() - 0.5) * this.shake : 0;
    const bandH = VH * this.k;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, this.offY, W, Math.min(bandH, this.H - this.offY));
    ctx.clip();
    this.drawBackdrop(ctx, sx, sy);
    // world space
    ctx.setTransform(this.k, 0, 0, this.k, sx - this.camX * this.k, this.offY + sy);
    this.drawWorld(ctx);
    // Stage 2-1's rain streaks / wind over the playfield
    {
      const m = this.pokharaMap();
      ctx.setTransform(m.s, 0, 0, m.s, m.ox, 0);
      this.hostApi.pokharaForeground(ctx);
    }
    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawHud(ctx);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, this.flash * 0.7)})`;
      ctx.fillRect(0, 0, W, H);
    }
    const fade = Math.max(this.fadeIn, Math.min(1, this.fadeOut));
    if (fade > 0) {
      ctx.fillStyle = `rgba(0,0,0,${fade})`;
      ctx.fillRect(0, 0, W, H);
    }
  }


  /** host-view px -> screen mapping of Stage 2-1's Pokhara backdrop (its lakeshore sits on our ground line) */
  private pokharaMap(): { s: number; ox: number } {
    const lt = Math.max(1, this.hostApi.pokharaLaneTop());
    const shoreY = this.offY + (GY - 4) * this.k;
    const s = shoreY / lt;
    return { s, ox: (this.W - this.W * s) / 2 };
  }

  /** a moonlit copy of a daytime parallax layer (tinted once, cached) */
  private nightCache = new Map<HTMLCanvasElement, HTMLCanvasElement>();
  private night(cv: HTMLCanvasElement): HTMLCanvasElement {
    let n = this.nightCache.get(cv);
    if (n) return n;
    n = document.createElement('canvas');
    n.width = cv.width;
    n.height = cv.height;
    const g = n.getContext('2d');
    if (g) {
      g.drawImage(cv, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(12,24,58,0.58)';
      g.fillRect(0, 0, n.width, n.height);
      g.fillStyle = 'rgba(70,110,170,0.12)'; // cool moonlight lift so the foliage keeps its shape
      g.fillRect(0, 0, n.width, n.height * 0.4);
    }
    this.nightCache.set(cv, n);
    return n;
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
    const k = this.k;
    const W = this.W;
    const top = this.offY;
    const z = this.zone;
    const zx = this.level.zoneX;
    const blend = z > 0 ? clamp((this.camX - zx[z]) / 900, 0, 1) : 1;
    // Stage 2-1's whole night environment: moonlit 3D Machhapuchhre range, hot-air balloons, planes, helicopters,
    // paragliders, clouds, rain and wind, Phewa lake with Tal Barahi and the boats
    {
      const m = this.pokharaMap();
      ctx.save();
      ctx.translate(m.ox + sx * 0.2, sy * 0.2);
      ctx.scale(m.s, m.s);
      this.hostApi.pokharaBackdrop(ctx, (this.camX * k) / m.s);
      ctx.restore();
      // Stage 2-1's lake stops 16 px above its lane line and only the yellow bottom of its sky gradient shows below
      // that: continue the lake from the lake's own bottom edge down
      const ly = Math.floor(sy * 0.2 + (this.hostApi.pokharaLaneTop() - 16) * m.s) - 1;
      const lg = ctx.createLinearGradient(0, ly, 0, top + VH * k + 40);
      lg.addColorStop(0, '#16405a');
      lg.addColorStop(1, '#06182a');
      ctx.fillStyle = lg;
      ctx.fillRect(0, ly, W, this.H * k + 200);
    }
    const L = this.layers;
    if (!L) return;
    // tiled parallax layers drawn in world-scaled screen space
    const tileLayer = (cv: HTMLCanvasElement, par: number, yWorld: number, alpha = 1) => {
      const tw = cv.width * k;
      const th = cv.height * k;
      let x = -((this.camX * par * k) % tw);
      if (x > 0) x -= tw;
      ctx.globalAlpha = alpha;
      for (; x < W; x += tw) ctx.drawImage(cv, x + sx * par, top + yWorld * k + sy * par, tw + 1, th);
      ctx.globalAlpha = 1;
    };
    if (z === 3 || (z === 2 && blend < 1)) tileLayer(this.night(L.ruins), 0.45, GY - 420 + 10, z === 3 ? blend : 0);
    // the crystal dragon far back in the sky flies behind the jungle
    if (this.mid.on && this.midLayer() === 'far') {
      ctx.save();
      ctx.setTransform(k, 0, 0, k, sx - this.camX * k, top + sy);
      this.drawMid(ctx);
      ctx.restore();
    }
    const T = terrainArt();
    if (T) {
      // a back row of darker moonlit palms at 0.6 parallax (deterministic, no tiling seams)
      const par = 0.6;
      const step = 460;
      const base = top + (GY - 40) * k + sy * par;
      const wl = (this.camX * par) - 300;
      const wr = (this.camX * par) + this.VW + 300;
      ctx.globalAlpha = z === 3 ? 0.75 : 1;
      ctx.filter = 'brightness(0.62)';
      for (let i = Math.floor(wl / step); i * step < wr; i++) {
        const hsh = ContraStage.hash(i * 1.913 + 7);
        const im = hsh > 0.5 ? T.palm2 : T.palm;
        if (hsh < 0.3) continue;
        const h = (170 + hsh * 80) * k;
        const w = (h * im.width) / im.height;
        const x = (i * step + hsh * 140 - this.camX * par) * k + sx * par;
        ctx.save();
        ctx.translate(x, base + hsh * 14 * k);
        if (hsh * 7 % 1 > 0.5) ctx.scale(-1, 1);
        ctx.drawImage(im, -w / 2, -h, w, h);
        ctx.restore();
      }
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
    } else tileLayer(this.night(L.jungle), 0.6, GY - 420 + 24, z === 3 ? 0.75 : 1);
    // low mist drifting through the jungle line
    const fx = this.skyFx;
    if (fx) {
      ctx.globalAlpha = 0.14; // faint moonlit mist
      for (let i = 0; i < 4; i++) {
        const cv = fx.wisps[i % fx.wisps.length];
        const span = W + cv.width * k * 1.6;
        const x = (((i * 0.29 * span + this.time * (9 + i * 3) - this.camX * 0.6 * k) % span) + span) % span - cv.width * k * 0.8;
        ctx.drawImage(cv, x, top + (GY - 250 + (i % 2) * 40) * k, cv.width * k * 1.6, cv.height * k * 1.2);
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawWorld(ctx: CanvasRenderingContext2D): void {
    const camL = this.camX - 60;
    const camR = this.camX + this.VW + 60;
    const T = terrainArt();
    if (T) this.drawPalms(ctx, T, camL, camR);
    this.drawPlats(ctx, camL, camR);
    if (T) this.drawUnderbrush(ctx, T, camL, camR, false);
    this.drawObst(ctx, camL, camR);
    this.drawPicks(ctx);
    this.drawEnemies(ctx, camL, camR);
    if (this.mid.on && this.midLayer() === 'mid') this.drawMid(ctx);
    this.drawBolts(ctx);
    if (this.stag.on) this.drawStag(ctx);
    for (const h of this.heroes) this.drawHero(ctx, h);
    this.drawWater(ctx, camL, camR);
    this.drawShoreFoam(ctx, camL, camR);
    this.drawRainSplashes(ctx);
    this.drawShots(ctx);
    this.drawEBullets(ctx);
    this.drawFx(ctx);
    if (this.mid.on && this.midLayer() === 'near') this.drawMid(ctx); // diving at the lens: over everything
    // foreground ferns
    const L = this.layers;
    if (T) this.drawUnderbrush(ctx, T, camL, camR, true);
    else if (L) {
      const step = 1300;
      const first = Math.floor((this.camX * 1.15) / step) - 1;
      for (let i = first; i < first + 3 + this.VW / step; i++) {
        const x = (i * step - this.camX * 1.15) + this.camX + ((i * 389) % 500);
        if (this.inWater(x + 120)) continue;
        ctx.drawImage(this.night(L.fern), x, VH - 120, 260, 150);
      }
    }
    // GO arrow
    if (this.goArrow > 0 && Math.floor(this.time * 3) % 2 === 0) {
      const x = this.camX + this.VW - 150;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 4;
      ctx.font = 'bold 44px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.strokeText('GO', x, 210);
      ctx.fillText('GO', x, 210);
      ctx.beginPath();
      ctx.moveTo(x + 70, 196);
      ctx.lineTo(x + 40, 176);
      ctx.lineTo(x + 40, 216);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, t.t * 2);
      ctx.font = '14px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(t.s, t.x + 2, t.y + 2);
      ctx.fillStyle = t.c;
      ctx.fillText(t.s, t.x, t.y);
      ctx.globalAlpha = 1;
    }
  }

  /** each bridge's full span (its contiguous fuse segments), so a segment knows its slice of the baked bridge */
  private bridgeSpans: Map<Plat, [number, number]> | null = null;
  private drawBridgeSeg(ctx: CanvasRenderingContext2D, p: Plat): boolean {
    const A = bridgeArt();
    if (!A) return false;
    if (!this.bridgeSpans) {
      const m = new Map<Plat, [number, number]>();
      const segs = this.level.plats.filter((q) => q.kind === 'bridge').sort((a, b) => a.x0 - b.x0);
      let run: Plat[] = [];
      const flush = () => {
        if (!run.length) return;
        const span: [number, number] = [run[0].x0, run[run.length - 1].x1];
        for (const q of run) m.set(q, span);
        run = [];
      };
      for (const q of segs) {
        if (run.length && Math.abs(q.x0 - run[run.length - 1].x1) > 1) flush();
        run.push(q);
      }
      flush();
      this.bridgeSpans = m;
    }
    const span = this.bridgeSpans.get(p);
    if (!span) return false;
    const s = A.spr;
    const kx = (span[1] - span[0]) / (A.x1 - A.x0); // stretch the model to the span (vertical scale stays)
    const pxk = s.c.width / s.w;
    const wx0 = p.x0;
    const wx1 = p.x1;
    const sx0 = (s.ox + (wx0 - span[0]) / kx) * pxk;
    const sx1 = (s.ox + (wx1 - span[0]) / kx) * pxk;
    ctx.drawImage(s.c, sx0, 0, sx1 - sx0, s.c.height, wx0, p.y - s.oy, wx1 - wx0, s.h);
    return true;
  }

  // ------------------------------------------------------------ photoreal terrain + foliage (stage2_2_terrain_foliage)
  private soilPat: CanvasPattern | null = null;
  private soilPattern(ctx: CanvasRenderingContext2D, T: TerrainArt): CanvasPattern | null {
    if (!this.soilPat) {
      this.soilPat = ctx.createPattern(T.soil, 'repeat');
      const k = 230 / (T.soil.width / 2); // one source cell ~230 world wide
      this.soilPat?.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
    }
    return this.soilPat;
  }

  /** is the plat continued at the same height on that side (ground, ledge or bridge), i.e. not a drop-off edge? */
  private platJoined(p: Plat, side: -1 | 1): boolean {
    const ex = side < 0 ? p.x0 : p.x1;
    for (const q of this.level.plats) {
      if (q === p || !q.alive || q.kind === 'floor' || Math.abs(q.y - p.y) > 4) continue;
      if (side < 0 ? Math.abs(q.x1 - ex) < 3 : Math.abs(q.x0 - ex) < 3) return true;
    }
    return false;
  }

  /** grass & moss overhang strip tiled along the top (mirrored every other tile so it never shows a seam) */
  private grassStrip(ctx: CanvasRenderingContext2D, T: TerrainArt, p: Plat, x0: number, x1: number, gh: number): void {
    const g = T.grass;
    const gw = (gh * g.width) / g.height;
    const top = p.y - gh * 0.3; // blades rise ~20 above the floor line, the moss / roots hang below it
    const sx0 = p.x0 - 8;
    const first = Math.max(0, Math.floor((x0 - sx0) / gw) - 1);
    for (let i = first, x = sx0 + first * gw; x < Math.min(x1, p.x1 + 8); i++, x += gw - 2) {
      const w = Math.min(gw, p.x1 + 8 - x);
      if (w <= 4) break;
      const flip = (i + Math.floor(p.x0 / 97)) % 2 === 1;
      const sw = (w / gw) * g.width;
      if (flip) {
        ctx.save();
        ctx.translate(x + w, top);
        ctx.scale(-1, 1);
        ctx.drawImage(g, g.width - sw, 0, sw, g.height, 0, 0, w, gh);
        ctx.restore();
      } else ctx.drawImage(g, 0, 0, sw, g.height, x, top, w, gh);
    }
  }

  private drawGroundT(ctx: CanvasRenderingContext2D, T: TerrainArt, p: Plat, x0: number, x1: number): void {
    // rock & damp soil body
    ctx.fillStyle = this.soilPattern(ctx, T) ?? '#3b3026';
    ctx.fillRect(x0, p.y + 6, x1 - x0, VH - p.y);
    const sh = ctx.createLinearGradient(0, p.y, 0, VH);
    sh.addColorStop(0, 'rgba(0,0,0,0.05)');
    sh.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = sh;
    ctx.fillRect(x0, p.y + 6, x1 - x0, VH - p.y);
    // jagged moss-draped cliff caps over the drop-off corners
    const cw = 128;
    const ch = (cw * T.capL.height) / T.capL.width;
    if (!this.platJoined(p, -1)) ctx.drawImage(T.capL, p.x0 - 30, p.y - 16, cw, ch);
    if (!this.platJoined(p, 1)) ctx.drawImage(T.capR, p.x1 - cw + 30, p.y - 16, cw, ch);
    this.grassStrip(ctx, T, p, x0, x1, 66);
  }

  private drawLedgeT(ctx: CanvasRenderingContext2D, T: TerrainArt, p: Plat, x0: number, x1: number): void {
    // a floating rock slab: soil body with a tapered underside, rock caps hanging off both ends
    ctx.beginPath();
    ctx.moveTo(x0, p.y);
    ctx.lineTo(x1, p.y);
    ctx.lineTo(x1 - 10, p.y + p.thick * 0.8);
    ctx.quadraticCurveTo((x0 + x1) / 2, p.y + p.thick * 1.5, x0 + 10, p.y + p.thick * 0.8);
    ctx.closePath();
    ctx.fillStyle = this.soilPattern(ctx, T) ?? '#3b3026';
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();
    const cw = Math.min(96, (p.x1 - p.x0) * 0.32);
    const ch = (cw * T.capL.height) / T.capL.width;
    ctx.drawImage(T.capL, p.x0 - cw * 0.2, p.y - cw * 0.12, cw, ch);
    ctx.drawImage(T.capR, p.x1 - cw * 0.8, p.y - cw * 0.12, cw, ch);
    this.grassStrip(ctx, T, p, x0, x1, 50);
  }

  private static hash(n: number): number {
    const v = Math.sin(n * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  }

  /** world-locked wet palms standing on the ground segments, behind the actors (moonlit) */
  private drawPalms(ctx: CanvasRenderingContext2D, T: TerrainArt, camL: number, camR: number): void {
    for (const p of this.level.plats) {
      if (!p.alive || !p.ground || p.kind === 'floor' || p.x1 < camL - 400 || p.x0 > camR + 400) continue;
      const step = 680;
      for (let x = Math.ceil(p.x0 / step) * step; x < p.x1 - 60; x += step) {
        const hsh = ContraStage.hash(x * 0.37 + p.y);
        if (hsh < 0.35) continue;
        const px = x + (hsh - 0.5) * 220;
        if (px < camL - 250 || px > camR + 250 || px < p.x0 + 40 || px > p.x1 - 40) continue;
        const im = hsh > 0.58 ? T.palm2 : T.palm;
        const h = 270 + hsh * 90;
        const w = (h * im.width) / im.height;
        const flip = ContraStage.hash(x + 3.1) > 0.5;
        ctx.save();
        ctx.translate(px, p.y + 6);
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(im, -w / 2, -h, w, h);
        ctx.restore();
      }
    }
  }

  /** fern / broad-leaf clusters on the grass line and ledge ends, reeds and shrubs on the shoreline banks */
  private drawUnderbrush(ctx: CanvasRenderingContext2D, T: TerrainArt, camL: number, camR: number, front: boolean): void {
    for (const p of this.level.plats) {
      const natural = p.kind === 'grass' || p.kind === 'rock' || p.kind === 'stone';
      if (!p.alive || !natural || p.x1 < camL - 200 || p.x0 > camR + 200) continue;
      if (p.ground) {
        const step = front ? 1150 : 340;
        for (let x = Math.ceil(p.x0 / step) * step; x < p.x1; x += step) {
          const hsh = ContraStage.hash(x * 0.71 + (front ? 9 : 0));
          if (hsh < (front ? 0.45 : 0.25)) continue;
          const bx = x + (hsh - 0.5) * 160;
          if (bx < p.x0 + 50 || bx > p.x1 - 50 || bx < camL - 160 || bx > camR + 160) continue;
          const im = !front && hsh > 0.8 ? T.reeds : T.fern;
          const h = front ? 120 + hsh * 30 : 78 + hsh * 34;
          const w = (h * im.width) / im.height;
          ctx.globalAlpha = front ? 0.9 : 1;
          ctx.drawImage(im, bx - w / 2, (front ? VH + 8 : p.y + 10) - h, w, h);
        }
        ctx.globalAlpha = 1;
        // reeds on the banks where the ground drops into the lake
        if (!front) {
          for (const side of [-1, 1] as const) {
            if (this.platJoined(p, side)) continue;
            const ex = side < 0 ? p.x0 : p.x1;
            if (!this.inWater(ex - side * 30)) continue;
            const h = 84;
            const w = (h * T.reeds.width) / T.reeds.height;
            ctx.drawImage(T.reeds, ex - side * 10 - w / 2, WS + 10 - h, w, h);
          }
        }
      } else if (!front) {
        // a bush tucked at one end of the ledge
        const left = ContraStage.hash(p.id) > 0.5;
        const h = 54;
        const w = (h * T.fern.width) / T.fern.height;
        if (p.x1 - p.x0 > w * 1.4) ctx.drawImage(T.fern, left ? p.x0 + 18 : p.x1 - 18 - w, p.y + 8 - h, w, h);
      }
    }
  }

  /** animated foam and ripples where the cliff banks meet the lake */
  private drawShoreFoam(ctx: CanvasRenderingContext2D, camL: number, camR: number): void {
    for (const p of this.level.plats) {
      if (!p.alive || !p.ground || p.kind === 'floor' || p.x1 < camL - 150 || p.x0 > camR + 150) continue;
      for (const side of [-1, 1] as const) {
        if (this.platJoined(p, side)) continue;
        const ex = side < 0 ? p.x0 : p.x1;
        if (ex < camL - 150 || ex > camR + 150 || !this.inWater(ex - side * 30)) continue;
        const out = -side; // into the water
        for (let i = 0; i < 5; i++) {
          const ph = (this.time * 0.55 + i * 0.2) % 1;
          const x = ex + out * (8 + ph * 90);
          ctx.strokeStyle = `rgba(214,240,255,${0.5 * (1 - ph)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(x, WS + 2 + i * 2, 16 + ph * 26, 3 + ph * 2, 0, 0, TAU);
          ctx.stroke();
        }
        // churned foam hugging the rock
        ctx.fillStyle = 'rgba(236,248,255,0.55)';
        for (let i = 0; i < 6; i++) {
          const wob = Math.sin(this.time * 3 + i * 1.7) * 3;
          ctx.beginPath();
          ctx.ellipse(ex + out * (4 + i * 7) + wob, WS + 1 + (i % 2), 7 - i * 0.6, 2.4, 0, 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  /** pooled rain splash rings on the platforms and the lake surface */
  private splashes = pool<{ on: boolean; x: number; y: number; t: number }>(90, () => ({ on: false, x: 0, y: 0, t: 0 }));
  private splashAcc = 0;
  private updateRainSplashes(dt: number): void {
    for (const s of this.splashes) if (s.on && (s.t += dt) > 0.38) s.on = false;
    if (!this.hostApi.pokharaRaining()) return;
    this.splashAcc += dt * 46;
    while (this.splashAcc >= 1) {
      this.splashAcc -= 1;
      const x = this.camX + R() * this.VW;
      let y = this.groundAt(x);
      if (y >= WF - 1 && this.inWater(x)) y = WS;
      else if (R() < 0.4) {
        // sometimes land on a ledge over that spot instead
        for (const p of this.level.plats) if (p.alive && p.oneWay && p.kind !== 'floor' && x >= p.x0 && x <= p.x1 && p.y < y) { y = p.y; break; }
      }
      const s = take(this.splashes);
      if (!s) break;
      s.on = true;
      s.x = x;
      s.y = y;
      s.t = 0;
    }
  }
  private drawRainSplashes(ctx: CanvasRenderingContext2D): void {
    ctx.lineWidth = 1.4;
    for (const s of this.splashes) {
      if (!s.on) continue;
      const f = s.t / 0.38;
      ctx.strokeStyle = `rgba(205,228,255,${0.55 * (1 - f)})`;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 2 + f * 11, 1 + f * 2.6, 0, 0, TAU);
      ctx.stroke();
    }
  }

  private drawPlats(ctx: CanvasRenderingContext2D, camL: number, camR: number): void {
    const P = this.pat;
    const T = terrainArt();
    for (const p of this.level.plats) {
      if (!p.alive || p.kind === 'floor' || p.x1 < camL || p.x0 > camR) continue;
      const x0 = Math.max(p.x0, camL);
      const x1 = Math.min(p.x1, camR);
      const natural = p.kind === 'grass' || p.kind === 'rock' || p.kind === 'stone';
      if (T && natural && p.ground) {
        this.drawGroundT(ctx, T, p, x0, x1);
        continue;
      }
      if (T && natural && !p.ground) {
        this.drawLedgeT(ctx, T, p, x0, x1);
        continue;
      }
      if (p.ground) {
        const body = P.get(p.kind === 'rock' ? 'rock' : p.kind === 'stone' ? 'stone' : 'dirt');
        ctx.fillStyle = body ?? '#4a3523';
        ctx.fillRect(x0, p.y + 10, x1 - x0, VH - p.y);
        const sh = ctx.createLinearGradient(0, p.y, 0, VH);
        sh.addColorStop(0, 'rgba(0,0,0,0)');
        sh.addColorStop(1, 'rgba(0,0,0,0.45)');
        ctx.fillStyle = sh;
        ctx.fillRect(x0, p.y + 10, x1 - x0, VH - p.y);
        ctx.fillStyle = P.get(p.kind === 'stone' ? 'stone' : 'grass') ?? '#4f8f2c';
        if (p.kind === 'stone') {
          ctx.fillRect(x0, p.y, x1 - x0, 16);
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(x0, p.y, x1 - x0, 3);
        } else if (p.kind === 'rock') {
          ctx.fillStyle = P.get('grass') ?? '#4f8f2c';
          ctx.fillRect(x0, p.y - 4, x1 - x0, 18);
        } else ctx.fillRect(x0, p.y - 4, x1 - x0, 20);
        // shore edges
        for (const ex of [p.x0, p.x1]) {
          if (ex < camL || ex > camR) continue;
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(ex === p.x0 ? ex : ex - 8, p.y, 8, VH - p.y);
        }
      } else if (p.kind === 'bridge' && this.drawBridgeSeg(ctx, p)) {
        // the baked stone-arch bridge slice
      } else if (p.kind === 'bridge') {
        ctx.fillStyle = P.get('wood') ?? '#6b4a2b';
        ctx.fillRect(x0, p.y, x1 - x0, 16);
        ctx.fillStyle = '#3b2715';
        ctx.fillRect(x0, p.y + 16, x1 - x0, 4);
        // rails + posts
        ctx.strokeStyle = '#4a3020';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x0, p.y - 34);
        ctx.lineTo(x1, p.y - 34);
        ctx.stroke();
        ctx.lineWidth = 6;
        for (let x = Math.ceil(x0 / 70) * 70; x < x1; x += 70) {
          ctx.beginPath();
          ctx.moveTo(x, p.y);
          ctx.lineTo(x, p.y - 38);
          ctx.moveTo(x, p.y + 18);
          ctx.lineTo(x, WS + 30);
          ctx.stroke();
        }
        if (p.fuse >= 0 && Math.floor(this.time * 10) % 2 === 0) {
          ctx.fillStyle = 'rgba(239,68,68,0.6)';
          ctx.fillRect(x0, p.y, x1 - x0, 16);
        }
      } else {
        // floating ledge
        const pk = p.kind === 'wood' ? 'wood' : p.kind === 'metal' ? 'metal' : p.kind === 'stone' ? 'stone' : 'rock';
        ctx.fillStyle = P.get(pk) ?? '#555';
        if (p.kind === 'wood') {
          ctx.fillRect(x0, p.y, x1 - x0, p.thick);
          ctx.strokeStyle = '#3b2715';
          ctx.lineWidth = 6;
          for (let x = Math.ceil(x0 / 120) * 120 + 20; x < x1; x += 120) {
            ctx.beginPath();
            ctx.moveTo(x, p.y + p.thick);
            ctx.lineTo(x, WS + 40);
            ctx.stroke();
          }
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(x0, p.y);
        ctx.lineTo(x1, p.y);
        ctx.lineTo(x1 - 10, p.y + p.thick * 0.7);
        ctx.quadraticCurveTo((x0 + x1) / 2, p.y + p.thick * 1.35, x0 + 10, p.y + p.thick * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fill();
        ctx.fillStyle = P.get(pk) ?? '#555';
        ctx.fillRect(x0, p.y, x1 - x0, p.thick * 0.55);
        if (p.kind === 'grass' || p.kind === 'rock') {
          ctx.fillStyle = P.get('grass') ?? '#4f8f2c';
          ctx.fillRect(x0 - 4, p.y - 6, x1 - x0 + 8, 16);
          // hanging vines
          ctx.strokeStyle = '#2f5a1c';
          ctx.lineWidth = 2;
          for (let x = p.x0 + 20 + (p.id % 5) * 9; x < p.x1 - 10; x += 46) {
            if (x < camL || x > camR) continue;
            const len = 20 + ((x * 7 + p.id * 13) % 50);
            const sw = Math.sin(this.time * 1.4 + x) * 3;
            ctx.beginPath();
            ctx.moveTo(x, p.y + 8);
            ctx.quadraticCurveTo(x + sw, p.y + len * 0.6, x + sw * 1.5, p.y + len);
            ctx.stroke();
          }
        } else if (p.kind === 'metal') {
          ctx.fillStyle = '#facc15';
          for (let x = Math.ceil(x0 / 40) * 40; x < x1; x += 40) ctx.fillRect(x, p.y, 20, 4);
          ctx.fillStyle = 'rgba(34,211,238,0.7)';
          ctx.fillRect(x0, p.y + p.thick * 0.55 - 3, x1 - x0, 2);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(x0, p.y, x1 - x0, 3);
        }
      }
    }
  }

  private drawObst(ctx: CanvasRenderingContext2D, camL: number, camR: number): void {
    const crate = prop('crate');
    for (const o of this.obst) {
      if (!o.alive || o.x < camL - 80 || o.x > camR + 80) continue;
      const x0 = o.x - o.w / 2;
      const y0 = o.y - o.h;
      switch (o.kind) {
        case 'crate':
          if (ready(crate)) ctx.drawImage(crate, x0 - 4, y0 - 6, o.w + 8, o.h + 8);
          else {
            ctx.fillStyle = '#7a5532';
            ctx.fillRect(x0, y0, o.w, o.h);
          }
          break;
        case 'sandbag':
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4 - (r === 2 ? 1 : 0); c++) {
              const bx = x0 + c * 29 + (r % 2) * 14 + 2;
              const by = o.y - (r + 1) * 17;
              const g = ctx.createLinearGradient(0, by, 0, by + 17);
              g.addColorStop(0, '#c9b689');
              g.addColorStop(1, '#7a6a48');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.ellipse(bx + 14, by + 9, 15, 9, 0, 0, TAU);
              ctx.fill();
              ctx.strokeStyle = '#4a3f28';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }
          }
          break;
        case 'barrel': {
          const g = ctx.createLinearGradient(x0, 0, x0 + o.w, 0);
          g.addColorStop(0, '#7f1d1d');
          g.addColorStop(0.4, '#dc2626');
          g.addColorStop(1, '#450a0a');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.roundRect(x0, y0, o.w, o.h, 8);
          ctx.fill();
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(x0, y0 + 12, o.w, 5);
          ctx.fillRect(x0, y0 + o.h - 17, o.w, 5);
          ctx.fillStyle = '#a3e635';
          ctx.font = '12px "Press Start 2P", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('☢', o.x, y0 + o.h * 0.62);
          break;
        }
        case 'barrier': {
          ctx.fillStyle = '#334155';
          ctx.fillRect(x0, y0, 12, o.h);
          ctx.fillRect(x0 + o.w - 12, y0, 12, o.h);
          const pulse = 0.45 + Math.sin(this.time * 6) * 0.2;
          const g = ctx.createLinearGradient(x0, 0, x0 + o.w, 0);
          g.addColorStop(0, `rgba(192,132,252,${pulse})`);
          g.addColorStop(0.5, `rgba(244,114,182,${pulse + 0.2})`);
          g.addColorStop(1, `rgba(192,132,252,${pulse})`);
          ctx.fillStyle = g;
          ctx.fillRect(x0 + 12, y0 + 6, o.w - 24, o.h - 12);
          ctx.strokeStyle = 'rgba(255,255,255,0.5)';
          ctx.lineWidth = 1;
          for (let y = y0 + 12; y < o.y - 6; y += 14) {
            ctx.beginPath();
            ctx.moveTo(x0 + 12, y + Math.sin(this.time * 9 + y) * 3);
            ctx.lineTo(x0 + o.w - 12, y);
            ctx.stroke();
          }
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(x0 + 2, y0 + 4, 8, 6);
          ctx.fillRect(x0 + o.w - 10, y0 + 4, 8, 6);
          break;
        }
      }
      if (o.flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(x0, y0, o.w, o.h);
      }
      if (o.hp < o.max && o.kind !== 'barrel') {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x0, y0 - 10, o.w, 5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x0, y0 - 10, o.w * (o.hp / o.max), 5);
      }
    }
  }

  private drawPicks(ctx: CanvasRenderingContext2D): void {
    for (const p of this.picks) {
      if (!p.on) continue;
      if (p.t > 18 && Math.floor(p.t * 8) % 2) continue;
      const bob = p.rest ? Math.sin(p.t * 4) * 3 : 0;
      const y = p.y - 22 + bob;
      if (p.kind === 'S' || p.kind === 'L' || p.kind === 'H' || p.kind === 'B' || p.kind === 'C') {
        const c = CAP_COLORS[p.kind];
        const gl = this.glow.get(c === '#f97316' ? '#f97316' : c === '#22d3ee' ? '#22d3ee' : c === '#facc15' ? '#facc15' : '#c084fc');
        if (gl) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(gl, p.x - 34, y - 34, 68, 68);
          ctx.globalCompositeOperation = 'source-over';
        }
        // winged capsule
        ctx.fillStyle = '#e5e7eb';
        ctx.beginPath();
        ctx.moveTo(p.x - 18, y);
        ctx.lineTo(p.x - 34, y - 10 + Math.sin(p.t * 12) * 4);
        ctx.lineTo(p.x - 26, y + 6);
        ctx.moveTo(p.x + 18, y);
        ctx.lineTo(p.x + 34, y - 10 + Math.sin(p.t * 12) * 4);
        ctx.lineTo(p.x + 26, y + 6);
        ctx.fill();
        ctx.fillStyle = c;
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + Math.PI / 6;
          ctx.lineTo(p.x + Math.cos(a) * 18, y + Math.sin(a) * 18);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.font = '14px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(p.kind, p.x + 1, y + 7);
      } else {
        const im = prop(p.kind === 'hp' ? (p.t % 2 < 1 ? 'momo' : 'chiya') : p.kind);
        if (ready(im)) {
          const s = 44;
          ctx.drawImage(im, p.x - s / 2, y - s / 2, s, s * (im.naturalHeight / im.naturalWidth));
        } else {
          ctx.fillStyle = p.kind === 'hp' ? '#4ade80' : '#facc15';
          ctx.beginPath();
          ctx.arc(p.x, y, 12, 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, camL: number, camR: number): void {
    const A = this.art;
    const pul = this.pulFrames();
    for (const e of this.enemies) {
      if (!e.on || e.x < camL - 150 || e.x > camR + 150) continue;
      let flip = e.face < 0;
      let soldier = false;
      let alpha = 1;
      let spr: Spr | null = null;
      let sc = 1;
      switch (e.t) {
        case 'raptor': {
          const f3 = dinoFrames('raptor');
          if (f3) spr = !e.grounded ? f3.alt[0] : f3.run[Math.floor(e.animT * 15) % f3.run.length];
          else {
            spr = !e.grounded ? A.raptorLeap : A.raptorRun[Math.floor(e.animT * 12) % 6];
            sc = 2.24; // the 2D stand-in (shown while the 3D frames bake) at the raptor size
          }
          break;
        }
        case 'dilo':
          spr = e.mode === 'spit' ? A.dilo[2] : A.dilo[Math.floor(e.animT * 3) % 2];
          break;
        case 'trike': {
          const f3 = dinoFrames('trike');
          if (f3) spr = e.mode === 'charge' ? f3.alt[Math.floor(e.animT * 14) % f3.alt.length] : f3.run[Math.floor(e.animT * (e.vx !== 0 ? 7 : 2.5)) % f3.run.length];
          else {
            spr = A.trike[Math.floor(e.animT * (e.mode === 'charge' ? 12 : 4)) % 4];
            sc = 2.1;
          }
          break;
        }
        case 'ankylo': {
          // 3D stegosaurus: slow plodding walk, the swing plays the full thagomizer tail swipe
          const f3 = dinoFrames('stego');
          if (f3) spr = e.mode === 'swing' ? f3.alt[Math.min(f3.alt.length - 1, Math.floor((e.modeT / 0.8) * f3.alt.length))] : f3.run[Math.floor(e.animT * 5) % f3.run.length];
          else {
            sc = 1.45; // 2D stand-in while the 3D frames bake
            spr = e.mode === 'swing' && e.modeT > 0.2 && e.modeT < 0.6 ? A.ankylo[4] : A.ankylo[Math.floor(e.animT * 3) % 4];
          }
          break;
        }
        case 'ptero':
          spr = A.ptero[Math.floor(e.animT * (e.mode === 'dive' ? 4 : 9)) % 4];
          break;
        case 'trooper': {
          const F = soldierFrames(e.skin);
          if (F) {
            soldier = true;
            if (!e.grounded) spr = F.air;
            else if (e.mode === 'aim') {
              const ai = this.aimIndex(e);
              spr = e.burst > 0 && e.fireT > 0.1 ? F.fire[ai] : F.aim[ai];
            } else if (e.vx !== 0) {
              const arr = e.runner || Math.abs(e.vx) > 160 ? F.run : F.walk;
              spr = arr[Math.floor((((e.ph % 1) + 1) % 1) * arr.length) % arr.length];
            } else spr = F.idle[Math.floor(e.animT * 2.5) % F.idle.length];
          } else spr = e.vx !== 0 ? A.trooper[Math.floor(e.animT * 8) % 4] : A.trooper[4];
          break;
        }
        case 'crawler':
          spr = A.crawler[Math.floor(e.animT * 10) % 2];
          break;
        case 'alien': {
          const F = alienSprites();
          flip = e.face > 0; // sheet faces left
          if (F) {
            if (e.mode === 'die') {
              spr = e.modeT < 0.15 ? F[6] : F[7];
              if (e.modeT >= 0.15) alpha = clamp(1 - (e.modeT - 0.15) / 0.2, 0, 1);
            } else if (e.mode === 'spit') spr = F[4];
            else if (!e.grounded) spr = F[5];
            else spr = F[Math.floor(e.animT * 14) % 4];
          }
          break;
        }
        case 'pod':
          sc = 1.3;
          spr = A.pod[e.mode === 'open' ? (e.modeT < 0.25 || e.modeT > 1.1 ? 1 : 2) : 0];
          break;
      }
      // ground shadow
      if (!SPEC[e.t].fly && e.mode !== 'die') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, e.w * 0.42, 6, 0, 0, TAU);
        ctx.fill();
      }
      if (spr) {
        if (alpha < 1) ctx.globalAlpha = alpha;
        blit(ctx, spr, e.x, e.y, flip, sc);
        ctx.globalAlpha = 1;
        if (e.flash > 0 && e.mode !== 'die') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.7;
          blit(ctx, spr, e.x, e.y, flip, sc);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
        if (e.t === 'trooper' && !soldier) this.drawRifle(ctx, e);
        if (e.t === 'trike' && e.mode === 'warn') {
          ctx.fillStyle = Math.floor(this.time * 12) % 2 ? '#ef4444' : '#fde047';
          ctx.font = '18px "Press Start 2P", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('!', e.x, e.y - e.h - 20);
        }
      } else if (e.t === 'orb' || e.t === 'drone') {
        const fr = pul[e.t === 'orb' ? 3 : 2];
        if (fr) {
          const w = e.t === 'orb' ? 90 : 150;
          const h = w * (fr.height / fr.width);
          ctx.save();
          ctx.translate(e.x, e.y);
          if (e.t === 'orb') ctx.rotate(Math.sin(e.animT) * 0.2);
          ctx.drawImage(fr, -w / 2, -h / 2, w, h);
          if (e.flash > 0) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.6;
            ctx.drawImage(fr, -w / 2, -h / 2, w, h);
          }
          ctx.restore();
        }
        if (e.t === 'drone' && !ContraStage.NO_DROPS) {
          // hanging supply capsule
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y + 14);
          ctx.lineTo(e.x, e.y + 44);
          ctx.stroke();
          const c = e.drop ? CAP_COLORS[e.drop] : '#e5e7eb';
          ctx.fillStyle = c;
          ctx.strokeStyle = '#111827';
          ctx.beginPath();
          ctx.roundRect(e.x - 16, e.y + 44, 32, 26, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#111827';
          ctx.font = '12px "Press Start 2P", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(e.drop ?? '?', e.x + 1, e.y + 63);
        } else {
          const gl = this.glow.get('#ef4444');
          if (gl) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(gl, e.x - 16, e.y - 6, 32, 32);
            ctx.globalCompositeOperation = 'source-over';
          }
        }
      } else if (e.t === 'turret') {
        this.drawTurret(ctx, e);
      }
      // mini health bar on the big ones
      if (SHOW_ENEMY_HP && (e.t === 'trike' || e.t === 'ankylo' || e.t === 'pod' || e.t === 'turret') && e.hp < e.max) {
        const bw = e.w * 0.6;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - bw / 2, e.y - e.h - 16, bw, 5);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(e.x - bw / 2, e.y - e.h - 16, bw * (e.hp / e.max), 5);
      }
    }
  }

  private drawRifle(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const sx = e.x + e.face * 2;
    const sy = e.y - 84;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(e.aim);
    ctx.strokeStyle = '#2a1f40';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(16, 2);
    ctx.stroke();
    ctx.fillStyle = '#1e1b2e';
    ctx.fillRect(4, -5, 34, 9);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(10, -2, 20, 3);
    if (e.mode === 'aim' && e.fireT < 0.08) {
      const g = this.glow.get('#4ade80');
      if (g) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(g, 30, -14, 28, 28);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.restore();
  }

  private drawTurret(ctx: CanvasRenderingContext2D, e: Enemy): void {
    // riveted pedestal
    const pg = ctx.createLinearGradient(e.x - 22, 0, e.x + 22, 0);
    pg.addColorStop(0, '#292524');
    pg.addColorStop(0.45, '#78716c');
    pg.addColorStop(1, '#1c1917');
    ctx.fillStyle = pg;
    ctx.fillRect(e.x - 22, e.y - TURRET_LIFT - 4, 44, TURRET_LIFT + 4);
    ctx.fillStyle = '#44403c';
    ctx.fillRect(e.x - 30, e.y - 10, 60, 10);
    ctx.fillStyle = '#a8a29e';
    for (let i = 0; i < 3; i++) ctx.fillRect(e.x - 16 + i * 14, e.y - TURRET_LIFT + 10, 3, 3);
    ctx.save();
    ctx.translate(0, -TURRET_LIFT);
    ctx.fillStyle = '#44403c';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - 10, 40, 14, 0, Math.PI, 0);
    ctx.fill();
    const g = ctx.createLinearGradient(0, e.y - 64, 0, e.y - 10);
    g.addColorStop(0, '#94a3b8');
    g.addColorStop(1, '#1f2937');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(e.x, e.y - 30, 26, Math.PI, 0);
    ctx.fill();
    ctx.save();
    ctx.translate(e.x, e.y - 36);
    ctx.rotate(e.aim);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, -6, 46, 12);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(40, -4, 6, 8);
    ctx.restore();
    ctx.fillStyle = e.flash > 0 ? '#fff' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(e.x, e.y - 36, 6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------ heroes
  private heroFrame(h: Hero): number {
    if (h.hurtT > 0) return 7;
    if (h.aimY < 0) return 4;
    if (!h.ground) return 5;
    if (h.crouch || h.sub) return 6;
    if (h.moving) {
      const a = Math.floor(h.animT * 9) % 2;
      return h.firing ? (a ? 3 : 1) : a ? 2 : 1;
    }
    return 0;
  }

  /** Walking on the ground or wading: the dedicated 8-frame walk sheet. Every other pose stays on the _contra sheet. */
  private heroWalking(h: Hero): boolean {
    return Math.abs(h.vx) > 5 && !!h.ground && !h.sub && !h.crouch && h.hurtT <= 0 && h.aimY >= 0;
  }

  private heroPose(h: Hero): { sh: HeroSheet; f: HeroFrame } | null {
    // straight up: the dedicated vertical firing pose (diagonal-up keeps the _contra aim pose)
    if (h.aimX === 0 && h.aimY < 0 && h.hurtT <= 0 && !h.sub) {
      const up = heroUp(h.fighter);
      const sh0 = heroSheet(h.fighter);
      if (up && sh0) return { sh: sh0, f: up };
    }
    // running (or wading) while aiming diagonally up: the dedicated run-and-fire cycle, ~13 FPS scaled by speed
    if (Math.abs(h.vx) > 5 && !!h.ground && !h.sub && !h.crouch && h.hurtT <= 0 && h.aimY < 0 && h.aimX !== 0) {
      const d = heroRunDiag(h.fighter);
      const f = d && d.frames[Math.floor(h.walkT * 1.13) % d.frames.length];
      if (d && f) return { sh: d, f };
    }
    if (this.heroWalking(h)) {
      const w = heroWalk(h.fighter);
      const f = w && w.frames[Math.floor(h.walkT) % w.frames.length];
      if (w && f) return { sh: w, f };
    }
    const sh = heroSheet(h.fighter);
    const f = sh && sh.frames[this.heroFrame(h)];
    return sh && f ? { sh, f } : null;
  }

  private drawHero(ctx: CanvasRenderingContext2D, h: Hero): void {
    if (h.state === 'dead') return;
    if (h.invuln > 0 && h.hurtT <= 0 && Math.floor(h.invuln * 12) % 2 === 0) return;
    const pose = this.heroPose(h);
    // shadow
    if (h.ground && !h.wet) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(h.x, h.y, 30, 7, 0, 0, TAU);
      ctx.fill();
    }
    const yOff = h.sub ? 70 : 0;
    if (!pose) {
      ctx.fillStyle = h.color;
      ctx.fillRect(h.x - 20, h.y - 150 + yOff, 40, 150);
      return;
    }
    const { sh, f } = pose;
    ctx.save();
    ctx.translate(h.x, h.y + yOff);
    ctx.scale(h.face * sh.k, sh.k);
    ctx.drawImage(f.c, -f.ax, -f.ay);
    ctx.restore();
    // procedural muzzle flash for poses without a baked one
    if (h.flashT > 0 && !h.sub) {
      const m = this.heroMuzzle(h);
      const gl = this.glow.get(h.weapon === 'L' ? '#22d3ee' : '#facc15');
      if (gl) {
        ctx.globalCompositeOperation = 'lighter';
        const s = h.weapon === 'H' ? 60 : 44;
        ctx.drawImage(gl, m.x - s / 2, m.y - s / 2, s, s);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    // player tag
    if (!h.sub) {
      const ty = h.y - (h.crouch ? 120 : 196);
      ctx.fillStyle = h.color;
      ctx.beginPath();
      ctx.moveTo(h.x - 7, ty - 10);
      ctx.lineTo(h.x + 7, ty - 10);
      ctx.lineTo(h.x, ty);
      ctx.closePath();
      ctx.fill();
      ctx.font = '10px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`P${h.info.slotIdx + 1}`, h.x, ty - 14);
    } else {
      // diver indicator: snorkel bubbles + a faint "hidden" ring
      ctx.strokeStyle = 'rgba(186,230,253,0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.ellipse(h.x, WS, 46, 10, 0, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = h.color;
      ctx.font = '9px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('HIDDEN', h.x, WS - 22);
    }
  }

  private drawWater(ctx: CanvasRenderingContext2D, camL: number, camR: number): void {
    // 3D shader water: one render per frame, only while a lane is on screen
    let gl: HTMLCanvasElement | null = null;
    if (this.level.water.some((w) => !(w.x1 < camL || w.x0 > camR))) {
      if (!this.water3d || this.water3d.isContextLost()) this.water3d = new RetroWaterShader();
      if (this.water3d.render(this.time, this.camX / this.VW, WS / VH, WS / VH, 0, 1, 2)) gl = this.water3d.canvas;
    }
    for (const w of this.level.water) {
      if (w.x1 < camL || w.x0 > camR) continue;
      const x0 = Math.max(w.x0, camL);
      const x1 = Math.min(w.x1, camR);
      if (gl) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, WS - 2, x1 - x0, VH - WS + 2);
        ctx.clip();
        ctx.fillStyle = w.deep ? 'rgba(8,40,62,0.5)' : 'rgba(30,90,110,0.3)'; // body under the translucent shader
        ctx.fillRect(x0, WS + 4, x1 - x0, VH - WS);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(gl, this.camX, 0, this.VW, VH);
        ctx.restore();
      } else {
        const g = ctx.createLinearGradient(0, WS, 0, VH);
        g.addColorStop(0, w.deep ? 'rgba(30,96,120,0.78)' : 'rgba(60,140,160,0.7)');
        g.addColorStop(1, w.deep ? 'rgba(6,30,48,0.95)' : 'rgba(18,60,72,0.92)');
        ctx.fillStyle = g;
        ctx.fillRect(x0, WS, x1 - x0, VH - WS);
      }
      // surface
      ctx.strokeStyle = gl ? 'rgba(220,245,255,0.4)' : 'rgba(220,245,255,0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 12) {
        const y = WS + Math.sin(x * 0.04 + this.time * 2.4) * 2.2 + Math.sin(x * 0.11 - this.time * 3) * 1.2;
        if (x === x0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < (gl ? 0 : 6); i++) {
        const xx = x0 + ((i * 173 + this.time * 30) % Math.max(1, x1 - x0));
        ctx.beginPath();
        ctx.moveTo(xx, WS + 12 + i * 9);
        ctx.lineTo(xx + 30, WS + 12 + i * 9);
        ctx.stroke();
      }
      // foam where the shore meets the water
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (const ex of [w.x0, w.x1]) {
        if (ex < camL || ex > camR) continue;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(ex + (ex === w.x0 ? 8 : -8) + Math.sin(this.time * 3 + i) * 4, WS + 2 + i * 3, 4 - i * 0.6, 0, TAU);
          ctx.fill();
        }
      }
    }
    for (const r of this.rings) {
      if (!r.on) continue;
      const k = r.t / r.max;
      ctx.strokeStyle = `rgba(230,250,255,${0.7 * (1 - k)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, 10 + k * 60, 3 + k * 8, 0, 0, TAU);
      ctx.stroke();
    }
  }

  private drawShots(ctx: CanvasRenderingContext2D): void {
    // pass 1 (normal blend): a dark rim + solid core, so shots stay visible against the bright sky, snow and spray
    // (additive-only shots washed out to nothing over the white Himalaya)
    ctx.lineCap = 'round';
    for (const s of this.shots) {
      if (!s.on) continue;
      const sp = Math.hypot(s.vx, s.vy) || 1;
      const ux = s.vx / sp;
      const uy = s.vy / sp;
      const len = s.kind === 2 ? 46 : s.kind === 3 ? 30 : 20;
      const wdt = s.kind === 2 ? 5 : s.kind === 3 ? 6 : s.kind === 1 ? 5 : 4;
      ctx.strokeStyle = 'rgba(40,16,0,0.75)';
      ctx.lineWidth = wdt + 3;
      ctx.beginPath();
      ctx.moveTo(s.x - ux * len, s.y - uy * len);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      ctx.strokeStyle = s.kind === 4 ? '#16a34a' : s.kind === 2 ? '#0891b2' : s.kind === 1 ? '#ea580c' : '#f59e0b';
      ctx.lineWidth = wdt;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.shots) {
      if (!s.on) continue;
      const sp = Math.hypot(s.vx, s.vy) || 1;
      const ux = s.vx / sp;
      const uy = s.vy / sp;
      if (s.kind === 2) {
        ctx.strokeStyle = 'rgba(34,211,238,0.95)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(s.x - ux * 46, s.y - uy * 46);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
        ctx.strokeStyle = '#ecfeff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        const len = s.kind === 3 ? 30 : 20;
        ctx.strokeStyle = s.kind === 4 ? 'rgba(134,239,172,0.95)' : s.kind === 1 ? 'rgba(251,146,60,0.95)' : s.kind === 3 ? 'rgba(250,204,21,0.95)' : 'rgba(253,224,71,0.95)';
        ctx.lineWidth = s.kind === 3 ? 6 : s.kind === 1 ? 5 : 4;
        ctx.beginPath();
        ctx.moveTo(s.x - ux * len, s.y - uy * len);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
        ctx.fillStyle = '#fffbe6';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.kind === 3 ? 3.5 : 2.5, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawEBullets(ctx: CanvasRenderingContext2D): void {
    // mortar reticles on the ground first
    for (const b of this.ebul) {
      if (!b.on) continue;
      if (b.kind === 'mortar' || b.kind === 'rock') {
        const tx = b.kind === 'rock' ? b.tx : b.tx;
        const gy = this.groundAt(tx);
        const ty = this.inWater(tx) && gy >= WF - 1 ? WS : gy;
        const pulse = 0.5 + Math.sin(this.time * 18) * 0.3;
        ctx.strokeStyle = `rgba(239,68,68,${pulse})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 44, 9, 0, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(tx - 52, ty);
        ctx.lineTo(tx + 52, ty);
        ctx.stroke();
      }
    }
    for (const b of this.ebul) {
      if (!b.on) continue;
      switch (b.kind) {
        case 'plasma': {
          const g = this.glow.get('#e879f9');
          if (g) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(g, b.x - 15, b.y - 15, 30, 30);
            ctx.globalCompositeOperation = 'source-over';
          }
          ctx.fillStyle = '#fdf4ff';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 4, 0, TAU);
          ctx.fill();
          break;
        }
        case 'acid': {
          const g = this.glow.get('#a3e635');
          if (g) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(g, b.x - 22, b.y - 16, 44, 32);
            ctx.globalCompositeOperation = 'source-over';
          }
          const dir = Math.sign(b.vx) || 1;
          ctx.fillStyle = 'rgba(132,204,22,0.55)';
          ctx.beginPath();
          ctx.ellipse(b.x - dir * 12, b.y, 14, 4, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#ecfccb';
          ctx.beginPath();
          ctx.ellipse(b.x, b.y, 8, 5, 0, 0, TAU);
          ctx.fill();
          break;
        }
        case 'spit': {
          const g = this.glow.get('#a3e635');
          if (g) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(g, b.x - 16, b.y - 16, 32, 32);
            ctx.globalCompositeOperation = 'source-over';
          }
          ctx.fillStyle = '#d9f99d';
          ctx.beginPath();
          ctx.ellipse(b.x, b.y, 7, 5, Math.atan2(b.vy, b.vx), 0, TAU);
          ctx.fill();
          break;
        }
        case 'mortar':
          ctx.fillStyle = '#1f2937';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 10, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 4, 0, TAU);
          ctx.fill();
          this.trail(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
          break;
        case 'rock': {
          ctx.fillStyle = '#57534e';
          ctx.strokeStyle = '#1c1917';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * TAU + b.t * 3;
            const rr = b.r * (0.75 + ((i * 37) % 10) / 30);
            ctx.lineTo(b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          break;
        }
        case 'wave': {
          const g = ctx.createLinearGradient(0, b.y - 46, 0, b.y);
          g.addColorStop(0, 'rgba(250,204,21,0)');
          g.addColorStop(1, 'rgba(251,146,60,0.85)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(b.x - 30, b.y);
          ctx.quadraticCurveTo(b.x, b.y - 60, b.x + 30, b.y);
          ctx.closePath();
          ctx.fill();
          break;
        }
        case 'flame': {
          const k = 1 - b.life / 0.75;
          const g = this.glow.get(k < 0.4 ? '#facc15' : '#fb923c');
          if (g) {
            ctx.globalCompositeOperation = 'lighter';
            const s = 30 + k * 50;
            ctx.drawImage(g, b.x - s / 2, b.y - s / 2, s, s);
            ctx.globalCompositeOperation = 'source-over';
          }
          break;
        }
      }
    }
  }

  private trail(x: number, y: number): void {
    if (R() < 0.5) this.spark(x, y, (R() - 0.5) * 30, (R() - 0.5) * 30, 0.4, 'rgba(148,163,184,0.6)', -40, 5);
  }

  private drawFx(ctx: CanvasRenderingContext2D): void {
    for (const d of this.debris) {
      if (!d.on) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.a);
      ctx.globalAlpha = Math.min(1, d.life * 2);
      ctx.fillStyle = d.c;
      ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    const pul = this.pulFrames();
    for (const b of this.booms) {
      if (!b.on) continue;
      const k = b.t / b.dur;
      const fr = pul.length === 8 ? pul[4 + Math.min(3, Math.floor(k * 4))] : null;
      if (fr) {
        const s = b.size * (0.9 + k * 0.5);
        ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
        ctx.drawImage(fr, b.x - s / 2, b.y - s / 2, s, s * (fr.height / fr.width));
        ctx.globalAlpha = 1;
      } else {
        const g = this.glow.get(k < 0.3 ? '#ffffff' : k < 0.6 ? '#facc15' : '#fb923c');
        if (g) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 1 - k;
          const s = b.size * (0.6 + k);
          ctx.drawImage(g, b.x - s, b.y - s, s * 2, s * 2);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    }
    for (const p of this.sparks) {
      if (!p.on) continue;
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ boss drawing
  /** the dragon in one of three layers: 'far' (behind the jungle, hazed), 'mid' (with the enemies), 'near' (over everything) */
  private midLayer(): 'far' | 'mid' | 'near' {
    const d = this.mid.depth;
    return d < 0.75 ? 'far' : d > 1.06 ? 'near' : 'mid';
  }

  /** drawn in world space (the caller sets the world transform) */
  private drawMid(ctx: CanvasRenderingContext2D): void {
    const m = this.mid;
    const d = m.depth;
    if (m.mode === 'swoopWarn' || m.mode === 'slamAim') {
      this.drawMidWarn(ctx);
      return;
    }
    const pose = this.midPose();
    // ground shadow (only near the playfield)
    if (d > 0.8 && m.dissolve < 0.9) {
      const gy = this.groundAt(m.x);
      const alt = clamp((gy - m.y) / 520, 0, 1);
      ctx.fillStyle = `rgba(0,0,0,${0.32 * (1 - alt * 0.6) * (1 - m.dissolve)})`;
      ctx.beginPath();
      ctx.ellipse(m.x, gy, 230 * d * (1 - alt * 0.45), 20 * d, 0, 0, TAU);
      ctx.fill();
    }
    const B = DRAGON_BOX * d;
    const cv = renderDragon(pose, Math.round(B * this.k));
    if (cv) {
      if (m.trail.length) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const t of m.trail) {
          if (t.a <= 0) continue;
          ctx.globalAlpha = t.a * 0.2;
          const tb = DRAGON_BOX * t.d;
          ctx.drawImage(cv, t.x - tb / 2, t.y - tb / 2, tb, tb);
        }
        ctx.restore();
      }
      ctx.drawImage(cv, m.x - B / 2, m.y - B / 2, B, B);
      if (dragonPortraitUrl === '' && m.mode === 'hover' && d > 0.95) dragonPortraitUrl = this.makeDragonPortrait(cv, pose);
    } else {
      // model still streaming: a dark winged silhouette
      ctx.fillStyle = `rgba(40,30,70,${0.8 - m.haze * 0.5})`;
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, 170 * d, 60 * d, 0, 0, TAU);
      ctx.fill();
    }
    // crackling arcs around the crystals while charged
    if (m.charge > 0.3 && m.dissolve < 0.6) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(186,230,253,${0.5 * m.charge})`;
      ctx.lineWidth = 2.2;
      const n = Math.round(2 + m.charge * 4);
      for (let i = 0; i < n; i++) {
        const a0 = R() * TAU;
        let x = m.x + Math.cos(a0) * 150 * d;
        let y = m.y + Math.sin(a0) * 80 * d;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 0; j < 5; j++) {
          x += (R() - 0.5) * 60 * d;
          y += (R() - 0.5) * 60 * d;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    // breath: charging glow at the snout, the warning line, then the beam
    if (m.mode === 'breathWarn' || m.mode === 'breath') {
      const mo = this.midMouth();
      const g = this.glow.get('#7dd3fc');
      if (g) {
        ctx.globalCompositeOperation = 'lighter';
        const sz = (m.mode === 'breath' ? 150 : 50 + m.t * 160) * d;
        ctx.drawImage(g, mo.x - sz / 2, mo.y - sz / 2, sz, sz);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (m.mode === 'breathWarn') {
        const flick = 0.35 + 0.35 * Math.sin(this.time * 40);
        ctx.strokeStyle = `rgba(186,230,253,${flick})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(mo.x, mo.y);
        const t = (GY - mo.y) / Math.max(0.2, Math.sin(m.beamA0));
        ctx.lineTo(mo.x + Math.cos(m.beamA0) * t, mo.y + Math.sin(m.beamA0) * t);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (m.beamLen > 0) this.drawLightning(ctx, mo.x, mo.y, m.beamX, m.beamY, 1);
    }
    if (m.mode !== 'die' && m.mode !== 'gone' && m.mode !== 'enter' && d > 0.8 && m.y > -100) {
      this.bossBar(ctx, clamp(m.x, this.camX + 170, this.camX + this.VW - 170), Math.max(36, m.y - 250 * d), m.hp, m.max, 'VAJRA-NAG');
    }
    if (d <= 0.8 && m.mode !== 'enter' && m.mode !== 'die') {
      // out of reach marker
      ctx.fillStyle = 'rgba(224,242,254,0.85)';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('OUT OF REACH', m.x, m.y - 150 * d);
      ctx.textAlign = 'left';
    }
  }

  /** swoop / slam warnings while the dragon is off-screen */
  private drawMidWarn(ctx: CanvasRenderingContext2D): void {
    const m = this.mid;
    const blink = Math.sin(this.time * 24) > 0;
    if (m.mode === 'swoopWarn' && blink) {
      const x = m.swoopDir > 0 ? this.camX + 40 : this.camX + this.VW - 40;
      const y = GY - 228;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(x + m.swoopDir * 30, y);
      ctx.lineTo(x - m.swoopDir * 10, y - 26);
      ctx.lineTo(x - m.swoopDir * 10, y + 26);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 22px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CROUCH!', x + m.swoopDir * 70, y - 40);
      ctx.textAlign = 'left';
    }
    if (m.mode === 'slamAim') {
      const gy = this.groundAt(m.slamX);
      const r = 90 + Math.sin(this.time * 18) * 12;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(m.slamX, gy, r * 1.8, 18, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = blink ? '#f43f5e' : '#fda4af';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(m.slamX, gy, r * 1.8, 18, 0, 0, TAU);
      ctx.stroke();
    }
  }

  /** a jagged multi-layer lightning bolt between two points */
  private drawLightning(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(4, Math.round(len / 34));
    const nx = -(y1 - y0) / (len || 1);
    const ny = (x1 - x0) / (len || 1);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const j = i === 0 || i === steps ? 0 : (R() - 0.5) * 46 * Math.sin(u * Math.PI);
      pts.push([x0 + (x1 - x0) * u + nx * j, y0 + (y1 - y0) * u + ny * j]);
    }
    for (const [lw, c] of [[44, 'rgba(56,189,248,0.22)'], [18, 'rgba(125,211,252,0.65)'], [6, '#f0f9ff']] as Array<[number, string]>) {
      ctx.strokeStyle = c;
      ctx.lineWidth = lw * w;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
    // forks
    ctx.strokeStyle = 'rgba(186,230,253,0.7)';
    ctx.lineWidth = 2.5 * w;
    for (let f = 0; f < 3; f++) {
      const p = pts[1 + Math.floor(R() * (pts.length - 2))];
      let x = p[0];
      let y = p[1];
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 0; i < 3; i++) {
        x += (R() - 0.5) * 70;
        y += (R() - 0.2) * 50;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /** radio portrait: crop the dragon's head out of a rendered frame */
  private makeDragonPortrait(cv: HTMLCanvasElement, pose: DragonPose): string {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      const g = c.getContext('2d');
      if (!g) return '';
      g.fillStyle = '#0b1424';
      g.fillRect(0, 0, 160, 160);
      const k = cv.width / DRAGON_BOX;
      const mo = dragonMouth(pose);
      const cx = (DRAGON_BOX / 2 + mo.x - this.mid.face * 50) * k;
      const cy = (DRAGON_BOX / 2 + mo.y - 20) * k;
      const half = 105 * k;
      g.drawImage(cv, cx - half, cy - half, half * 2, half * 2, 0, 0, 160, 160);
      return c.toDataURL('image/png');
    } catch {
      return '';
    }
  }

  private drawBolts(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bolts) {
      const gy = this.groundAt(b.x);
      const ty = gy >= WF - 1 ? WS : gy;
      if (b.t < 0) {
        const a = 0.25 + Math.sin(this.time * 30) * 0.15;
        ctx.fillStyle = `rgba(240,171,252,${a * 0.6})`;
        ctx.fillRect(b.x - 30, 0, 60, ty);
        ctx.strokeStyle = `rgba(240,171,252,${a + 0.3})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(b.x, ty, 52, 10, 0, 0, TAU);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fade = Math.max(0, 1 - b.t * 4);
        for (const [w, c] of [[60, 'rgba(240,171,252,0.35)'], [26, 'rgba(165,243,252,0.8)'], [8, '#ffffff']] as Array<[number, string]>) {
          ctx.strokeStyle = c;
          ctx.lineWidth = w * fade + 1;
          ctx.beginPath();
          ctx.moveTo(b.x, -20);
          let y = -20;
          while (y < ty) {
            y += 40;
            ctx.lineTo(b.x + (R() - 0.5) * 30, Math.min(y, ty));
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  private drawStag(ctx: CanvasRenderingContext2D): void {
    const s = this.stag;
    const pose = this.stagPose();
    const cv = renderStag(pose, Math.round(STAG_BOX * this.k));
    const bx = (x: number) => x - STAG_BOX / 2;
    const by = (y: number) => y - STAG_CY * STAG_SCALE - STAG_BOX / 2;
    // ground shadow (shrinks while airborne)
    const gy = this.groundAt(s.x);
    const floor = gy >= WF - 1 ? WS : gy;
    const alt = clamp((floor - s.y) / 400, 0, 1);
    if (s.dissolve < 0.9) {
      ctx.fillStyle = `rgba(0,0,0,${0.38 * (1 - alt * 0.7) * (1 - s.dissolve)})`;
      ctx.beginPath();
      ctx.ellipse(s.x, floor, 200 * (1 - alt * 0.5), 18, 0, 0, TAU);
      ctx.fill();
    }
    if (cv) {
      // magenta afterimages on the fast moves
      if (s.trail.length) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const t of s.trail) {
          if (t.a <= 0) continue;
          ctx.globalAlpha = t.a * 0.22;
          ctx.drawImage(cv, bx(t.x), by(t.y), STAG_BOX, STAG_BOX);
        }
        ctx.restore();
      }
      ctx.drawImage(cv, bx(s.x), by(s.y), STAG_BOX, STAG_BOX);
      if (stagPortraitUrl === '' && s.mode !== 'die') stagPortraitUrl = this.makeStagPortrait(cv);
    } else {
      // model still streaming in: a dark silhouette placeholder
      ctx.fillStyle = 'rgba(30,40,70,0.9)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - 160, 180, 90, 0, 0, TAU);
      ctx.fill();
    }
    // antler aura
    if (s.antler > 0.05 && s.dissolve < 0.8) {
      const a = this.stagAt(-0.55, 1.65);
      const g = this.glow.get('#22d3ee');
      if (g) {
        ctx.globalCompositeOperation = 'lighter';
        const sz = 80 + s.antler * 70 + Math.sin(this.time * 20) * 10;
        ctx.globalAlpha = Math.min(1, s.antler) * 0.5;
        ctx.drawImage(g, a.x - sz / 2, a.y - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    // glowing eye
    if (s.dissolve < 0.6) {
      const e = this.stagAt(-0.62, 1.22);
      const g = this.glow.get(s.p2 ? '#e879f9' : '#38bdf8');
      if (g) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(g, e.x - 16, e.y - 16, 32, 32);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    if (s.mode !== 'die' && s.mode !== 'gone' && s.mode !== 'enter') this.bossBar(ctx, clamp(s.x, this.camX + 160, this.camX + this.VW - 160), Math.max(40, s.y - 440), s.hp, s.max, 'MAHA-MRIGA');
  }

  /** radio portrait: crop the stag's head out of its first rendered frame */
  private makeStagPortrait(cv: HTMLCanvasElement): string {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      const g = c.getContext('2d');
      if (!g) return '';
      g.fillStyle = '#12081f';
      g.fillRect(0, 0, 160, 160);
      const k = cv.width / STAG_BOX;
      const head = stagPoint(this.stagPose(), -0.55, 1.35);
      const cx = (STAG_BOX / 2 + head.x) * k;
      const cy = (STAG_BOX / 2 + STAG_CY * STAG_SCALE + head.y) * k;
      const half = 140 * k;
      g.drawImage(cv, cx - half, cy - half, half * 2, half * 2, 0, 0, 160, 160);
      return c.toDataURL('image/png');
    } catch {
      return '';
    }
  }

  private bossBar(ctx: CanvasRenderingContext2D, x: number, y: number, hp: number, max: number, name: string): void {
    const w = 260;
    ctx.fillStyle = 'rgba(2,6,23,0.75)';
    ctx.fillRect(x - w / 2 - 4, y - 18, w + 8, 30);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(x - w / 2, y, w, 9);
    ctx.fillStyle = hp / max < 0.5 ? '#f97316' : '#ef4444';
    ctx.fillRect(x - w / 2, y, w * clamp(hp / max, 0, 1), 9);
    ctx.fillStyle = '#fde68a';
    ctx.font = '10px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(name, x, y - 5);
  }

  // ------------------------------------------------------------ HUD
  private drawHud(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    const W = this.W;
    const pad = 8 * u;
    const n = Math.max(1, this.heroes.length);
    const colW = Math.min(250 * u, (W - pad * 2) / Math.min(4, n) - pad);
    this.heroes.forEach((h, i) => {
      const x = pad + i * (colW + pad);
      const y = pad;
      const bh = 50 * u;
      ctx.fillStyle = 'rgba(2,6,23,0.72)';
      ctx.fillRect(x, y, colW, bh);
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, colW, bh);
      ctx.font = `${Math.round(9 * u)}px "Press Start 2P", monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = h.color;
      ctx.fillText(`P${h.info.slotIdx + 1} ${FIGHTER_NAMES[h.fighter]}`, x + 6 * u, y + 13 * u);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(String(Math.floor(h.info.p.score)).padStart(8, '0'), x + colW - 6 * u, y + 13 * u);
      // HP pips
      for (let j = 0; j < HP_MAX; j++) {
        ctx.fillStyle = j < h.hp && h.state === 'play' ? '#ef4444' : '#334155';
        ctx.fillRect(x + 6 * u + j * 13 * u, y + 20 * u, 10 * u, 9 * u);
      }
      // weapon badge
      const wc = h.weapon === 'N' ? '#94a3b8' : CAP_COLORS[h.weapon];
      ctx.fillStyle = wc;
      ctx.fillRect(x + 6 * u, y + 33 * u, 14 * u, 13 * u);
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(h.weapon === 'N' ? 'M' : h.weapon, x + 13 * u, y + 44 * u);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(`B×${h.bombs}`, x + 26 * u, y + 44 * u);
      ctx.textAlign = 'right';
      ctx.fillText(h.state === 'dead' ? 'RESPAWN' : `LIFE×${h.info.p.lives}`, x + colW - 6 * u, y + 44 * u);
    });
    // persistent stage info, centred at the top (like the other stages); drops below the hero panels when they span the width
    {
      const panelsW = Math.min(4, n) * (colW + pad) + pad;
      const ty = panelsW > W * 0.5 - 140 * u ? pad + 50 * u + 14 * u : pad + 12 * u;
      ctx.textAlign = 'center';
      ctx.font = `${Math.round(8 * u)}px "Press Start 2P", monospace`;
      const label = "STAGE 2-2: FISHTAIL'S BLINDSPOT";
      const tw = ctx.measureText(label).width + 16 * u;
      ctx.fillStyle = 'rgba(2,6,23,0.6)';
      ctx.fillRect(W / 2 - tw / 2, ty - 10 * u, tw, 26 * u);
      ctx.fillStyle = '#facc15';
      ctx.fillText(label, W / 2, ty);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `${Math.round(6 * u)}px "Press Start 2P", monospace`;
      ctx.fillText(ZONE_NAMES[this.zone] ?? '', W / 2, ty + 11 * u);
    }
    // stage title / zone banner
    const cx = W / 2;
    const cy = this.offY + VH * this.k * 0.36;
    if (this.titleT > 0) {
      const a = Math.min(1, this.titleT, (4.2 - this.titleT) * 2);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(2,6,23,0.7)';
      ctx.fillRect(0, cy - 46 * u, W, 92 * u);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.font = `${Math.round(24 * u)}px "Press Start 2P", monospace`;
      ctx.fillText('STAGE 2-2', cx, cy - 8 * u);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `${Math.round(12 * u)}px "Press Start 2P", monospace`;
      ctx.fillText("FISHTAIL'S BLINDSPOT", cx, cy + 24 * u);
      ctx.globalAlpha = 1;
    } else if (this.zoneBanner > 0) {
      const a = Math.min(1, this.zoneBanner, (3.4 - this.zoneBanner) * 2);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(2,6,23,0.6)';
      ctx.fillRect(0, cy - 30 * u, W, 60 * u);
      ctx.fillStyle = '#4ade80';
      ctx.font = `${Math.round(10 * u)}px "Press Start 2P", monospace`;
      ctx.fillText('CHECKPOINT', cx, cy - 8 * u);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `${Math.round(15 * u)}px "Press Start 2P", monospace`;
      ctx.fillText(ZONE_NAMES[this.zone], cx, cy + 16 * u);
      ctx.globalAlpha = 1;
    }
    if (this.phase === 'outro' && this.phaseT > 0.8) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.font = `${Math.round(16 * u)}px "Press Start 2P", monospace`;
      ctx.fillText('STAGE 2-2 CLEAR!', cx, cy);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `${Math.round(10 * u)}px "Press Start 2P", monospace`;
      ctx.fillText('NEXT STOP: CIYA CAFE  ▶', cx, cy + 26 * u);
    }
    // controls hint at the start
    if (this.time < 14 && !TOUCH_UI) {
      ctx.globalAlpha = Math.min(1, (14 - this.time) / 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(2,6,23,0.65)';
      const hy = this.offY + VH * this.k - 34 * u;
      ctx.fillRect(cx - 330 * u, hy - 14 * u, 660 * u, 22 * u);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `${Math.round(8 * u)}px "Press Start 2P", monospace`;
      ctx.fillText('ARROWS: MOVE / AIM 8-WAY · X: FIRE · C/SPACE: JUMP · DOWN+JUMP: DROP · A: BOMB · SHIFT: AIM LOCK', cx, hy);
      ctx.globalAlpha = 1;
    }
    if (this.hostApi.devTools && (this.devHint > 0 || this.dev.invuln)) {
      ctx.textAlign = 'right';
      ctx.fillStyle = this.dev.invuln ? '#4ade80' : '#c084fc';
      ctx.font = `${Math.round(7 * u)}px "Press Start 2P", monospace`;
      ctx.fillText(`DEV · 1-4 WEAPON · 0 BOMB · I INVULN ${this.dev.invuln ? 'ON' : 'OFF'} · 8 MID-BOSS · 9 FINAL BOSS`, W - 8 * u, this.offY + VH * this.k - 8 * u);
    }
  }
}
