/**
 * STAGE 1-2: "HIMALAYAN PURSUIT" - vertical-scrolling bullet-hell aerial shmup bridging Stage 1 (Kathmandu) and
 * Stage 2 (Pokhara). Self-contained: the engine hands it the canvas context, per-player input and a finish callback.
 *
 * - P1 flies the live 3D fighter (fighterJet3d), P2-P4 the chroma-keyed 2x4 sprite-sheet jets (8 frames each)
 * - auto-fire vulcan (1 -> 3 -> 5 -> 7 way), plasma laser, homing missiles, Giga bombs / shields from capsules
 * - ~3 minutes of escalating waves (drones, twin-wing interceptors, gunships, mini-carriers) with readable patterns
 * - mid-boss CHOVAR KO GIDDHA (live 3D giant vulture) that dives below / rises through the jets' flight plane
 * - Alienship boss (live 3D UFO) that, at 25% HP, freezes every bullet into stars and rockets toward the lens
 * - Star Fox-style radio chatter (shmupRadio) on a timeline
 * Everything is pooled (bullets, shots, stars, particles) so a dense screen costs no allocations per frame.
 */
import { drawJet3D, ensureJetModel, JET_PAINT, jetModelSettled } from './fighterJet3d';
import { ShmupLoader } from './shmupLoader';
import { offCanvasCacheReset, onCanvasCacheReset } from './canvasReset';
import { drawUfo3D, ensureUfoModel, ufo3dBroken, ufoModelSettled, ufoPortraitCanvas } from './ufo3d';
import { AirForceOneFlyby, airForceOneSettled, ensureAirForceOne, releaseAirForceOne } from './airForceOne3d';
import { BULLET_CAP, BULLET_SPEED, FIRE_REST, VolleyTurns, fanAngles, ringAngles } from './bulletGaps';
import { bulletShape, craftShape, dotTouches, featherShape, jetShape, shapeDots, shapesTouch, spriteShape, type Capsule as HitCapsule } from './jetHits';
import { EnemySquad, Rota } from './enemySquad';
import { ensureSquadModel, releaseSquad, squadSettled, type SquadKind } from './enemySquad3d';
import { ClipMix, clipLength, ensureVultureModel, planeDepth, renderVulture, vulturePortrait, vultureProject, vultureSettled, vultureUnproject, type VultureClip, type VultureFrame } from './vulture3d';
import { ShmupRadio, type RadioLine } from './shmupRadio';
import { CineCam, JetOutro, JetShowcase, MOOD_JUNGLE, type CineTarget } from './shmupCinematic';
import { Silhouette } from './shadowCaster';
import { EAGLE_CRIES, ShmupBossVoice, creatureVoice } from './shmupBossVoice';
import type { SoundEngine } from './audio';
import { EAGLE_DURATION, EagleAlly } from './eagleAlly';
import type { FighterId, Player } from './types';

const ALIEN_SHIP_VOICE = '/audio/voice/alien_ship.mp3';
const TAU = Math.PI * 2;
const TOUCH_UI = typeof window !== 'undefined' && 'ontouchstart' in window;
/** phone held upright: the game is shown wide at the top of the screen with free space under it */
const uprightPhone = (): boolean => typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const R = Math.random;

export interface ShmupPilotInfo {
  p: Player;
  fighter: FighterId;
  label: string;
  color: string;
  slotIdx: number;
}

export interface ShmupHost {
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  sound: SoundEngine;
  view(): { w: number; h: number };
  pilots(): ShmupPilotInfo[];
  /** analog/digital movement for a slot, -1..1 each axis */
  move(slotIdx: number): { mx: number; my: number };
  /** just-pressed gamepad buttons for a slot */
  padEdges(slotIdx: number): { bomb: boolean; skip: boolean };
  /** slot uses the keyboard (bomb on A / Space) */
  usesKeyboard(slotIdx: number): boolean;
  /** Dev Mode: bombs never run out (Stage 3-2, which has none: the plasma beam charges instantly) */
  infiniteBombs?: boolean;
  /** controller rumble for a slot's own pad (no-op on the keyboard) */
  rumble?(slotIdx: number, strong: number, weak: number, ms: number): void;
  finish(): void;
  /** the stage is under way (the intro title is up): the host shouts the stage's opening line */
  stageStarted?(): void;
}

const ASSETS = {
  bg: '/sprites/shmup/stage1_2_jungle_cloud_bg.webp',
  enemies: '/sprites/shmup/enemy_planes_top_gigawing.webp',
  clouds: '/sprites/shmup/stage1_2_cloud_layer.webp',
  jets: ['/sprites/shmup/jet_player2_crimson.webp', '/sprites/shmup/jet_player3_blue.webp', '/sprites/shmup/jet_player4_emerald.webp'],
};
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


/** iPhone memory: the section is over, let its art go (it loads again by itself if the section is played again). */
export function releaseShmupArt(): void {
  imgCache.clear();
}

/** Warm every Stage 1-2 asset (call when Stage 1 starts so the hand-off is instant). */
export function ensureShmupAssets(): void {
  img(ASSETS.bg);
  img(ASSETS.clouds);
  img(ASSETS.enemies);
  for (const j of ASSETS.jets) img(j);
  ensureJetModel();
  ensureUfoModel();
  ensureVultureModel();
  ensureSquadModel();
  ensureAirForceOne();
}

// ---------------------------------------------------------------- pooled entities
interface Bullet { on: boolean; x: number; y: number; vx: number; vy: number; r: number; c: number; ax: number; ay: number; life: number; grow: number }
interface Shot { on: boolean; x: number; y: number; vx: number; vy: number; dmg: number; owner: number; kind: 0 | 1 }
interface Missile { on: boolean; x: number; y: number; vx: number; vy: number; owner: number; life: number }
interface Star { on: boolean; x: number; y: number; vx: number; vy: number; t: number; val: number }
interface Boom { on: boolean; x: number; y: number; size: number; t: number; dur: number; kind: 0 | 1 | 2 | 3 }
interface Spark { on: boolean; x: number; y: number; vx: number; vy: number; life: number; max: number; c: string }
/** a loose feather: it cuts too, as long as the vulture is in the fight */
interface Plume { on: boolean; x: number; y: number; vx: number; vy: number; a: number; va: number; t: number; life: number; k: number }
/** a blast of wind off the wings */
interface Gust { on: boolean; x: number; y: number; ang: number; t: number }
type CapKind = 'P' | 'L' | 'M' | 'B' | 'E';
interface Capsule { on: boolean; x: number; y: number; vx: number; vy: number; kind: CapKind; t: number }
type EType = 'drone' | 'interceptor' | 'gunship' | 'carrier';
interface Enemy {
  on: boolean; type: EType; x: number; y: number; vx: number; vy: number; hp: number; max: number; r: number; t: number;
  sx: number; sy: number; a: number; b: number; side: number; fireT: number; fireT2: number; flash: number; drop: CapKind | null;
  ang: number; done: boolean; path: number;
  /** which 3D aircraft it is; null = an original sprite enemy */
  kind: SquadKind | null;
}
function pool<T>(n: number, mk: () => T): T[] {
  const a: T[] = [];
  for (let i = 0; i < n; i++) a.push(mk());
  return a;
}
function take<T extends { on: boolean }>(arr: T[]): T | null {
  for (let i = 0; i < arr.length; i++) if (!arr[i].on) return arr[i];
  return null;
}

interface Pilot {
  info: ShmupPilotInfo;
  idx: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bank: number;
  state: 'fly' | 'boom' | 'wait' | 'enter';
  t: number;
  invuln: number;
  spread: number; // 1..4 (1 / 3 / 5 / 7 ways)
  laser: number; // 0 = vulcan, 1..3 = laser level
  missiles: number; // 0..3
  bombs: number;
  shield: number;
  fireT: number;
  missileT: number;
  muzzle: number;
  sheet: HTMLImageElement | null;
  laserHitY: number;
}

// enemy bullet palette (Giga Wing-style readable colours); 5 = fire, FEATHER = the vulture's feathers
const BULLET_COLORS: Array<[string, string]> = [
  ['#ff4fd8', '#ffd1f5'],
  ['#22d3ee', '#d6fbff'],
  ['#facc15', '#fff7c2'],
  ['#a3e635', '#f0ffd0'],
  ['#a855f7', '#efe2ff'],
  ['#ff6a1a', '#fff1c4'],
];
/** bullet kind drawn as a razor feather */
const FEATHER = BULLET_COLORS.length;

/** Giga Wing sheet frame per enemy class, and its on-screen width as a multiple of the hit radius */
const ENEMY_FRAME: Record<'drone' | 'interceptor' | 'gunship' | 'carrier', number> = { drone: 0, interceptor: 1, gunship: 2, carrier: 3 };
const ENEMY_DRAW_K: Record<'drone' | 'interceptor' | 'gunship' | 'carrier', number> = { drone: 3.0, interceptor: 2.9, gunship: 2.3, carrier: 2.15 };

/** difficulty: share of bullets kept in every fan / ring (gaps, speed and the cap: bulletGaps.ts) */
const PATTERN_DENSITY = 0.6;

const FIGHTER_NAMES: Record<FighterId, string> = { saroj: 'SAROJ', kiran: 'KIRAN', striker: 'MANOJ', khukuri: 'ABHAS' };
const ALL_FIGHTERS: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];
const WING_COLORS = ['#facc15', '#38bdf8', '#f472b6', '#4ade80'];

// ------------------------------------------------------------------ radio script
type Who = 1 | 2 | 3 | 4 | 'ALIEN' | 'GIDDHA';
const S1: Array<[Who, string]> = [
  [1, 'Target acquired! Keep eyes on that giant circular Alienship!'],
  [2, 'We’re really pursuing an outer-space vessel? In Nepal? In this Economy?!'],
  [3, 'Bro, how are we even FLYING? We were on the Kathmandu highway two minutes ago!'],
  [1, "Oh, I forgot to tell you guys... I'm a 'Dhani dad ko eklo choro' (Rich Dad’s only son)!"],
  [4, 'Wait, what does that have to do with supersonic combat aircraft?'],
  [1, "It means I've owned a private, fully weaponized Fighter Jet squadron this whole time! Time to put Dad's bank account to good use!"],
  [2, 'A private jet? And you made me sit on a rooftop during the Kathmandu Boss Fight?!'],
  [3, 'Hey, look on the bright side! At least this jet has working air conditioning, right?'],
];
const S2: Array<[Who, string]> = [
  [4, "Enemy squadron coming in fast! They're flying... triangular boxes?!"],
  [1, 'Aba, break out the ammo! Teach these extraterrestrials how we handle unwelcome guests!'],
  [2, 'Wait, are they shooting gold coins or plasma?'],
  [3, "If they shoot gold, don't dodge! My wallet is as empty as my fuel gauge!"],
  [4, 'Watch your six! A giant drone is coming from the cloud banks!'],
  [2, "Hey P1, can your dad's private military buy us some armor? These lasers look expensive."],
  [1, 'Aba, shut up and grab the Upgrade Capsules! Look, they drop power-ups!'],
];
const S_AF1: Array<[Who, string]> = [
  [3, 'Uh... boys? Look DOWN. Is that AIR FORCE ONE?!'],
  [1, "Act natural. He's probably here for the momo. And nobody drop an alien on him!"],
];
const S3: Array<[Who, string]> = [
  [3, 'Whoa! I just grabbed a capsule! My blue lasers are sweeping the whole mountain!'],
  [4, 'Wow, so your jet gets the upgrade while mine shoots a single sad lane of fire?'],
  [1, "That's high-level budgeting, guys! Try flying closer to the glowing cargo containers!"],
  [2, 'I don’t think these aliens know they’re dealing with VIPs from Kathmandu. We should send them a billing invoice!'],
];
const S4: Array<[Who, string]> = [
  [4, 'The terrain is changing... Look at those sprawling green paddy fields and terraced mountains below!'],
  [3, "Beautiful. It would be a 10/10 vacation if there weren't 500 lasers on my screen!"],
  [2, "P1, is your dad's name on any of those lands below? Since you're so rich."],
  [1, "Maybe... but right now my dad’s money is the only thing keeping these afterburners on! Avoid those cloud pockets, they're hiding gunships!"],
];
const S5: Array<[Who, string]> = [
  [4, 'Friction is rising! Heavy gunships are flanking!'],
  [2, "I think I see the target... No, wait, that's just a huge mountain of metal."],
  [3, "That's them! The Alienship! The Big Round One!"],
  [1, "Alright team, lock and load. This is for all of Nepal... and for the fuel bill I'm about to send my father!"],
];
const S6: Array<[Who, string]> = [
  [4, 'Alienship is overhead! The size of that radar is insane!'],
  [1, "Focus fire on the outer shields! Don't let their radial bullet curtains trap you!"],
  [2, 'Who designed this circular geometry? They must be using illegal hacks!'],
  [3, 'Keep moving left and right! Do the Giga-wing weave!'],
];
const S_ALIEN: Array<[Who, string]> = [['ALIEN', '(Radio Static) ...EARTHLINGS... I AM NOT YOUR REAL ENEMY...']];
const S7: Array<[Who, string]> = [
  [2, 'Aba! It just shot straight into outer space?!'],
  [3, "And it said it's not our real enemy? Then why was it shooting thousands of geometric bullets at us?!"],
  [4, "Wait, it's heading West... toward Pokhara!"],
  [1, "We're pursuing! But wait... I can't let anyone in Pokhara see my private Fighter Jet. It's too flashy!"],
  [2, 'You literally just blew up fifty alien fighters over the Himalayas, and now you care about being discreet?!'],
  [1, "Okay, I will stop by Pokhara, but I cannot let everyone see my fighter jet there. So I better take local plane."],
  [1, "Logistics, guys! We'll hide the jets in the mountain ridges. I'll take a local passenger flight into Pokhara Lakeside. No one will suspect a 'Dhani dad ko eklo choro' there!"],
  [3, "Excellent. I hope the local flight has snacks. I'm starving!"],
  [4, 'Next stop, Pokhara Lakeside! Let’s meet the contact!'],
];
const S_MID_IN: Array<[Who, string]> = [
  ['GIDDHA', "SKRAAAWK! Fresh tin birds over Chovar gorge! I'll pick your wings clean like Dashain khasi!"],
  [1, "That vulture is bigger than a BUS! It's Chovar ko Giddha! Careful, his feathers cut like khukuris!"],
  [4, 'He climbs above us before he dives! When that ring locks onto you, MOVE!'],
];
const S_MID_FEAST: Array<[Who, string]> = [[2, "Is he... EATING that alien ship?! Shoot him while his beak is full!"]];
const S_MID_RAGE: Array<[Who, string]> = [['GIDDHA', 'SKREEEEE! Now you have made me HUNGRY!']];
const S_MID_DOWN: Array<[Who, string]> = [[3, 'Chovar ko Giddha is spiralling down into the gorge! No more free lunch for him, boys!']];

/**
 * enter: up out of the gorge, screeching into the lens; stalk: hovers over the jets, a volley of feathers on every wing
 * beat; gust: rears up and beats a storm at them; strafe: glides across, barrel-rolling, raining feathers; diveWarn /
 * dive / recover: up past the lens, then talons first onto the locked ring; feast: lands on an alien wreck and eats it
 * (the time to hit him); rage: at half health; die: over on his back, down into the gorge
 */
type MidMode = 'enter' | 'stalk' | 'climb' | 'gust' | 'strafe' | 'diveWarn' | 'dive' | 'recover' | 'feast' | 'rage' | 'die';

// ------------------------------------------------------------------ the stage
export class ShmupStage {
  private ctx!: CanvasRenderingContext2D;
  private W = 1280;
  private H = 720;
  private u = 1;
  /** HUD / title text scale on top of u (portrait phones) */
  private hk = 1;
  /** extra drop (share of H) for hovering enemies / bosses so the portrait radio box never hides them */
  private skyTop = 0;
  private time = 0;
  private waveClock = 0;
  private phase: 'intro' | 'flight' | 'midboss' | 'bossEnter' | 'boss' | 'retreat' | 'outro' | 'fade' = 'intro';
  private phaseT = 0;
  private scroll = 0;
  private cloudScroll = 0;
  private scrollSpeed = 70;
  private shake = 0;
  private flash = 0;
  private fadeIn = 1;
  private fadeOut = 0;
  private radio: ShmupRadio;
  private pilots: Pilot[] = [];
  private bullets = pool<Bullet>(1100, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, r: 6, c: 0, ax: 0, ay: 0, life: 0, grow: 0 }));
  private shots = pool<Shot>(520, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, dmg: 1, owner: 0, kind: 0 }));
  private missiles = pool<Missile>(72, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, owner: 0, life: 0 }));
  private stars = pool<Star>(800, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, val: 50 }));
  private booms = pool<Boom>(90, () => ({ on: false, x: 0, y: 0, size: 60, t: 0, dur: 0.6, kind: 0 }));
  private sparks = pool<Spark>(360, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, c: '#fff' }));
  private caps = pool<Capsule>(16, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, kind: 'P' as CapKind, t: 0 }));
  private enemies = pool<Enemy>(64, () => ({
    on: false, type: 'drone' as EType, x: 0, y: 0, vx: 0, vy: 0, hp: 1, max: 1, r: 20, t: 0, sx: 0, sy: 0, a: 0, b: 0, side: 1,
    fireT: 0, fireT2: 0, flash: 0, drop: null as CapKind | null, ang: 0, done: false, path: 0, kind: null as SquadKind | null,
  }));
  private events: Array<{ t: number; run: () => void; done?: boolean }> = [];
  private radioCues: Array<{ t: number; lines: Array<[Who, string]>; clock: 'stage' | 'wave'; done?: boolean }> = [];
  private orbs: HTMLCanvasElement[] = [];
  /** cached Giga Wing enemy sprites: 0..3 = scout / needle / gunship / carrier (nose down), 4..7 = explosion */
  private enemyFrames: HTMLCanvasElement[] = [];
  private liveBullets = 0;
  private turns = new VolleyTurns();
  private bossSide = 1;
  private flameSprite: HTMLCanvasElement | null = null;
  private dragX = 0;
  private dragY = 0;
  private dragging = false;
  private lastPX = 0;
  private lastPY = 0;
  private alienPortrait = '';
  private vulturePortraitUrl = '';
  private speakers = new Map<number, { name: string; portrait: string; color: string }>();
  private killCount = 0;
  /** the golden eagle power-up: a gold E capsule now and then from a downed jet calls it in for 10 s */
  private eagleOwner = 0;
  /** no new eagle capsule before this (stage time): it is out, then 3 minutes after it has gone */
  private eagleReadyAt = 0;
  private eagleNextAt = 18;
  private eagle = new EagleAlly<Enemy>({
    view: 'top',
    W: () => this.W,
    H: () => this.H,
    u: () => this.u,
    span: () => 128 * this.u,
    anchor: () => {
      const p = this.pilots[this.eagleOwner];
      const q = p && p.state === 'fly' ? p : this.pilots.find((o) => o.state === 'fly');
      return q ? { x: q.x, y: q.y } : null;
    },
    targets: () => this.enemies.filter((e) => e.on),
    strike: (e) => this.damageEnemy(e, Math.max(4, e.max * (e.type === 'carrier' ? 0.1 : e.type === 'gunship' ? 0.16 : 0.3)), this.eagleOwner),
    screech: () => this.hostApi.sound.playEagleScreech(),
    slash: () => this.hostApi.sound.playTalonSlash(),
    spark: (x, y, n, c) => this.sparkBurst(x, y, n, c, 200),
  });
  private hudStageT = 8;
  // boss (Alienship)
  private boss = { on: false, x: 0, y: 0, w: 380, hp: 1, max: 1, t: 0, a: 0, fA: 0, fB: 0, fC: 0, flash: 0, b: 0, mode: 'enter' as 'enter' | 'fight' | 'retreat' | 'gone', elev: 62, scale: 1, alpha: 1, rt: 0 };
  private ufoBuf: HTMLCanvasElement | null = null;
  /** ground shadows: each caster's real silhouette (jets / boss from the previous frame, the mid-boss live) */
  private pilotShadows = [new Silhouette(), new Silhouette(), new Silhouette(), new Silhouette()];
  private pilotShadowOn = [false, false, false, false];
  private bossShadow = new Silhouette(0.3);
  private bossShadowOn = false;
  private midShadow = new Silhouette(0.22);
  private enemyShadows: Silhouette[] = [];
  // mid-boss (Chovar ko Giddha): world units, depth = distance below the lens
  private mid = {
    on: false, mode: 'enter' as MidMode,
    t: 0, life: 0, x: 0, y: 0, depth: 60, vx: 0, vy: 0, vd: 0, heading: 0, roll: 0, pitch: 0, hp: 1, max: 1, hurt: 0,
    cycle: 0, fireT: 0, tx: 0, ty: 0, td: 0, aimSX: 0, aimSY: 0, strafeDir: 1, spinV: 0, frame: null as VultureFrame | null, defeated: false, roarT: 0,
    /** wing beats so far, dives left in a row, extra roll of a barrel roll, half-health rage done, feast steps done */
    beat: 0, dives: 0, spin: 0, raged: false, step: 0, taunt: 'BR_Idle3' as VultureClip,
  };
  private midMix = new ClipMix();
  /** the alien wreck he feasts on */
  private wreck = { on: false, x: 0, y: 0, vy: 0, rot: 0 };
  private plumes = pool<Plume>(90, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, t: 0, life: 1, k: 1 }));
  private gusts = pool<Gust>(6, () => ({ on: false, x: 0, y: 0, ang: 0, t: 0 }));
  private featherSprite: HTMLCanvasElement | null = null;
  private plumeSprite: HTMLCanvasElement | null = null;
  /** seconds of slow motion left (real time) */
  private slowT = 0;
  /** pre-stage 3D jet showcase (jungle mist) and the boss / mini-boss intro camera */
  private show = new JetShowcase('top', MOOD_JUNGLE, 8.5);
  private outro = new JetOutro('top', MOOD_JUNGLE);
  private cine = new CineCam();
  private onPointerDown = (e: PointerEvent) => this.pointerDown(e);
  private onPointerMove = (e: PointerEvent) => this.pointerMove(e);
  private onPointerUp = () => {
    this.dragging = false;
  };

  /** Chovar ko Giddha's voice lines ("No Mercy" on arrival, random taunts while fighting, 8 s+ apart) */
  private midVoice: ShmupBossVoice | null = null;
  /** Alienship fight: the alien's voice, repeating with 6 s of quiet between plays */
  private alienVoiceT = 6;
  private alienVoiceBusy = false;

  /** the stage's opening shout has been asked for */
  private shouted = false;
  constructor(private hostApi: ShmupHost) {
    this.midVoice = creatureVoice(hostApi.sound, EAGLE_CRIES); // the vulture's cries (eagle / hawk calls)
    hostApi.sound.warmVoices([ALIEN_SHIP_VOICE]);
    ensureShmupAssets();
    this.radio = new ShmupRadio(hostApi.host, hostApi.sound);
    const c = hostApi.canvas.getContext('2d');
    if (c) this.ctx = c;
    this.buildSprites();
    onCanvasCacheReset(this.onGpuReset);
    const infos = hostApi.pilots();
    const used = new Set<FighterId>(infos.map((i) => i.fighter));
    const spare = ALL_FIGHTERS.filter((f) => !used.has(f));
    for (let n = 1; n <= 4; n++) {
      const real = infos[n - 1];
      const f = real ? real.fighter : spare.shift() ?? 'kiran';
      this.speakers.set(n, { name: `P${n} · ${FIGHTER_NAMES[f]}`, portrait: `/portraits/${f}.jpg?v=3`, color: real ? real.color : WING_COLORS[n - 1] });
    }
    infos.forEach((info) => this.addPilot(info));
    this.view();
    this.pilots.forEach((p) => this.placeForEntry(p, 1.0));
    this.buildTimeline();
    hostApi.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.cine.reset();
    this.loader = new ShmupLoader(this.warmSteps(), 'STAGE 1-2', () => {
      this.loader = null;
      hostApi.sound.playShmupMusic(false);
      hostApi.sound.playJetRoar(2.4);
      this.show.start();
    });
  }

  /** LOADING phase: every image / model of the stage, each 3D renderer drawn once offscreen to compile its shaders */
  private loader: ShmupLoader | null = null;
  private warmSteps() {
    const pic = (src: string) => ({
      ready: () => img(src).complete, // loaded or failed
      warm: (c: CanvasRenderingContext2D) => {
        const i = img(src);
        if (ready(i)) c.drawImage(i, 0, 0, 8, 8);
      },
    });
    return [
      pic(ASSETS.bg),
      pic(ASSETS.clouds),
      pic(ASSETS.enemies),
      ...ASSETS.jets.map(pic),
      { ready: jetModelSettled, warm: (c: CanvasRenderingContext2D, w: number, h: number) => drawJet3D(c, w / 2, h / 2, 104 * this.u, 0, 0, 1, JET_PAINT[0]) },
      {
        ready: jetModelSettled,
        warm: (c: CanvasRenderingContext2D, w: number, h: number) => {
          this.syncHandoff();
          this.show.warm(c, w, h, this.u);
        },
      },
      { ready: squadSettled, model: true, warm: (_c: CanvasRenderingContext2D, w: number, h: number) => this.squad.warm(w, h) },
      { ready: airForceOneSettled, model: true, warm: (c: CanvasRenderingContext2D, w: number, h: number) => this.flyby.warm(c, w, h) },
      { ready: ufoModelSettled, model: true, warm: (c: CanvasRenderingContext2D, w: number, h: number) => drawUfo3D(c, { key: 'warm', x: w / 2, y: h / 2, width: w * 0.5, time: 0, viewH: h, beam: 1 }) },
      {
        ready: vultureSettled,
        model: true,
        warm: (_c: CanvasRenderingContext2D, w: number, h: number) => {
          const d = planeDepth(w, h);
          const pt = vultureUnproject(w / 2, h / 2, d, w, h);
renderVulture(w, h, { x: pt.x, y: pt.y, depth: d, heading: 0, pitch: 0, roll: 0, mix: new ClipMix(), hurt: 1 });
        },
      },
    ];
  }

  /** P1 flies the 3D jet; P2 / P3 / P4 get the crimson / blue / emerald sheets by player number. */
  private addPilot(info: ShmupPilotInfo): Pilot {
    const num = Number(/\d/.exec(info.label)?.[0] ?? '1');
    const i = this.pilots.length;
    const p: Pilot = {
      info, idx: i, x: 0, y: 0, vx: 0, vy: 0, bank: 0, state: 'enter', t: 0, invuln: 3, spread: 1, laser: 0, missiles: 0,
      bombs: 2, shield: 0, fireT: 0, missileT: 0, muzzle: 0, sheet: info.slotIdx === 0 ? null : img(ASSETS.jets[(Math.max(2, num) - 2) % 3]), laserHitY: 0,
    };
    this.pilots.push(p);
    return p;
  }

  private squad = new EnemySquad('top', {
    u: () => this.u,
    H: () => this.H,
    aim: (x, y) => this.aimAt(x, y),
    crash: (x, y, size) => this.boom(x, y, size, 3, 0.35),
  });
  /** Air Force One, passing underneath */
  private flyby = new AirForceOneFlyby();

  private syncT = 0;
  /** the closing cutscene is running: nobody joins any more */
  get ending(): boolean {
    return this.outro.on;
  }

  /** Players who drop in mid-flight (PRESS START) scramble their jet up from the bottom of the screen. */
  private syncPilots(dt: number): void {
    this.syncT -= dt;
    if (this.syncT > 0) return;
    this.syncT = 0.3;
    for (const info of this.hostApi.pilots()) {
      if (this.pilots.some((p) => p.info.p === info.p)) continue;
      const p = this.addPilot(info);
      this.view();
      this.placeForEntry(p, 0);
      p.invuln = 3;
      this.hostApi.sound.playJetRoar(1.6);
    }
  }

  /** GPU reset (phones under memory pressure wipe every cached canvas): re-draw the stage's own sprite caches */
  private onGpuReset = () => {
    this.buildSprites();
    this.enemyFrames = [];
    this.fogTex = null;
  };

  destroy(): void {
    offCanvasCacheReset(this.onGpuReset);
    this.show.reset();
    this.outro.reset();
    releaseSquad();
    releaseAirForceOne();
    this.cine.reset(); // the jets' showcase emphasis never outlives the stage
    this.radio.destroy();
    this.hostApi.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  // ------------------------------------------------------------ input
  /** Keyboard / virtual-button edge from the engine. */
  onKey(code: string): void {
    if (this.loader) return; // LOADING screen: no input yet
    if (this.show.on && !this.show.released) {
      if (['KeyZ', 'Enter', 'KeyX', 'Space', 'KeyA', 'KeyC'].includes(code)) this.show.skip();
      return;
    }
    if (code === 'KeyZ' || code === 'Enter') {
      this.radio.skip();
      return;
    }
    if (code === 'KeyA' || code === 'Space' || code === 'KeyX' || code === 'KeyC') {
      for (const p of this.pilots) if (this.hostApi.usesKeyboard(p.info.slotIdx)) this.bomb(p);
    }
  }

  private pointerDown(e: PointerEvent): void {
    if (this.loader) return; // LOADING screen: no input yet
    if (this.show.on && !this.show.released) {
      this.show.skip();
      return;
    }
    if (e.pointerType === 'mouse') return; // desktop flies with keys / pads
    this.dragging = true;
    this.lastPX = e.clientX;
    this.lastPY = e.clientY;
  }

  private pointerMove(e: PointerEvent): void {
    if (!this.dragging) return;
    const rect = this.hostApi.canvas.getBoundingClientRect();
    const k = this.W / Math.max(1, rect.width);
    this.dragX += (e.clientX - this.lastPX) * k * 1.3;
    this.dragY += (e.clientY - this.lastPY) * k * 1.3;
    this.lastPX = e.clientX;
    this.lastPY = e.clientY;
  }

  // ------------------------------------------------------------ setup
  private view(): void {
    const v = this.hostApi.view();
    this.W = v.w;
    const portrait = v.h > v.w * 1.1;
    // touch devices: the bottom strip of the canvas is a dedicated radio (comms) panel; the play area is the rest
    this.fullH = v.h;
    // portrait: a slimmer dock (the radio box still fits) leaves more sky for enemies climbing in from below
    // upright phone: the radio sits under the wide game (style.css), so no comms strip inside it
    this.dockH = TOUCH_UI && !uprightPhone() ? Math.round(v.h * (portrait ? 0.145 : 0.2)) : 0;
    this.H = v.h - this.dockH;
    // portrait phones (540x960 canvas shown ~390 css px wide): slightly bigger sprites, much bigger HUD text
    this.u = portrait ? 0.88 : Math.max(0.62, Math.min(v.w, v.h) / 720);
    this.hk = portrait ? 1.75 : 1;
    // portrait: hovering enemies / bosses stay under the HUD (the radio lives in the dock or, without one, up top)
    this.skyTop = portrait ? (this.dockH > 0 ? 0.07 : 0.12) : 0;
  }

  /** Full canvas height and the comms dock (touch) under the play area. */
  private fullH = 720;
  private dockH = 0;
  private dockT = 0;
  get docked(): boolean {
    return this.dockH > 0;
  }

  /** Keep the HTML radio box pinned inside the comms dock (re-measured a few times a second). */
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

  /** The comms dock: a dark console strip with a signal header under the play area (touch devices). */
  private drawDock(ctx: CanvasRenderingContext2D): void {
    if (this.dockH <= 0) return;
    const W = this.W;
    const y = this.H;
    const h = this.dockH;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#0b1324');
    g.addColorStop(1, '#03060f');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, W, h);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, y, W, 2);
    ctx.fillStyle = 'rgba(56,189,248,0.25)';
    ctx.fillRect(0, y + 3, W, 1);
    if (!this.radio.busy) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // the stage title lives here on touch screens (up in the sky it covered enemies flying in from the top)
      ctx.font = `${Math.round(9 * this.u * this.hk * 0.8)}px "Press Start 2P", monospace`;
      ctx.fillStyle = '#facc15';
      ctx.fillText('STAGE 1-2 · PURSUIT OF ANSWER', W / 2, y + h * 0.36, W - 16);
      ctx.fillStyle = Math.floor(this.time * 1.5) % 2 === 0 ? 'rgba(56,189,248,0.55)' : 'rgba(56,189,248,0.3)';
      ctx.fillText('- SQUAD COMMS -', W / 2, y + h * 0.66);
      ctx.restore();
    }
  }

  /** Player 1's pilot (the one the showcase presents), and its gameplay slot */
  private leadPilot(): Pilot | undefined {
    return this.pilots.find((p) => p.info.slotIdx === 0) ?? this.pilots[0];
  }
  private entrySlot(p: Pilot): { x: number; y: number } {
    const n = this.pilots.length;
    const slotX = n === 1 ? 0.5 : 0.5 + (p.idx - (n - 1) / 2) * 0.16;
    return { x: this.W * slotX, y: this.H * 0.78 };
  }
  private syncHandoff(): void {
    const lead = this.leadPilot();
    if (!lead) return;
    const s = this.entrySlot(lead);
    this.show.setHandoff({ x: s.x, y: s.y, size: 104 * this.u });
  }

  private placeForEntry(p: Pilot, delay: number): void {
    const n = this.pilots.length;
    const slotX = n === 1 ? 0.5 : 0.5 + (p.idx - (n - 1) / 2) * 0.16;
    p.x = this.W * slotX;
    p.y = this.H + 120 * this.u;
    p.state = 'enter';
    p.t = -delay;
  }

  private buildSprites(): void {
    const mkOrb = (core: string, hi: string) => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d');
      if (!g) return c;
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.32, hi);
      gr.addColorStop(0.55, core);
      gr.addColorStop(0.78, core + '88');
      gr.addColorStop(1, core + '00');
      g.fillStyle = gr;
      g.fillRect(0, 0, 32, 32);
      return c;
    };
    this.orbs = BULLET_COLORS.map(([a, b]) => mkOrb(a, b));
    this.featherSprite = this.mkFeather(true);
    this.plumeSprite = this.mkFeather(false);
    // exhaust flame (additive)
    {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 96;
      const g = c.getContext('2d');
      if (g) {
        const gr = g.createLinearGradient(0, 0, 0, 96);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)');
        gr.addColorStop(0.2, 'rgba(125,249,255,0.9)');
        gr.addColorStop(0.6, 'rgba(56,130,255,0.45)');
        gr.addColorStop(1, 'rgba(30,60,255,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(6, 0);
        g.quadraticCurveTo(16, 110, 26, 0);
        g.fill();
      }
      this.flameSprite = c;
    }
  }

  /**
   * Giga Wing-style biomech enemy sheet (2x4): top row = the 4 enemy classes drawn nose-UP, so each is cropped to its
   * opaque bounds and pre-rotated 180 deg onto its own cached canvas (nose diving south, engines trailing above);
   * bottom row = the 4-frame biomech explosion. Built once when the image has loaded (one-time getImageData only).
   */
  private buildEnemySprites(): boolean {
    if (this.enemyFrames.length) return true;
    const sh = img(ASSETS.enemies);
    if (!ready(sh)) return false;
    const cw = Math.floor(sh.naturalWidth / 4);
    const ch = Math.floor(sh.naturalHeight / 2);
    const scan = document.createElement('canvas');
    scan.width = cw;
    scan.height = ch;
    const sg = scan.getContext('2d', { willReadFrequently: true });
    if (!sg) return false;
    const frames: HTMLCanvasElement[] = [];
    for (let i = 0; i < 8; i++) {
      const col = i % 4;
      const row = i < 4 ? 0 : 1;
      sg.clearRect(0, 0, cw, ch);
      sg.drawImage(sh, col * cw, row * ch, cw, ch, 0, 0, cw, ch);
      const data = sg.getImageData(0, 0, cw, ch).data;
      let x0 = cw;
      let y0 = ch;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          if (data[(y * cw + x) * 4 + 3] > 24) {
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
      if (i < 4) {
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        if (g) {
          g.translate(w / 2, h / 2);
          g.rotate(Math.PI); // nose down
          g.drawImage(scan, x0 - 1, y0 - 1, w, h, -w / 2, -h / 2, w, h);
        }
      } else {
        // explosion frames keep a square, centred canvas so the 4 frames line up
        const sz = Math.max(w, h);
        c.width = c.height = sz;
        c.getContext('2d')?.drawImage(scan, x0 - 1, y0 - 1, w, h, (sz - w) / 2, (sz - h) / 2, w, h);
      }
      frames.push(c);
    }
    this.enemyFrames = frames;
    return true;
  }

  private buildTimeline(): void {
    const ev = (t: number, run: () => void) => this.events.push({ t, run });
    const W = () => this.W;
    // early waves
    ev(4, () => this.vDrones(0.35, 5));
    ev(7, () => this.vDrones(0.65, 5));
    ev(10, () => this.sineDrones(0.28, 6));
    ev(13, () => this.sineDrones(0.72, 6));
    ev(16, () => this.interceptors(2));
    ev(20, () => {
      this.vDrones(0.25, 5);
      this.vDrones(0.75, 5);
    });
    ev(24, () => this.gunship(0.5, 'P'));
    ev(30, () => {
      this.interceptors(2);
      this.swarm(6);
    });
    ev(34.4, () => {
      // a fifth of the way in: 40 seconds of Air Force One, far below
      this.flyby.start();
      this.radio.interject(this.lines(S_AF1));
      this.hostApi.sound.playJetRoar(5);
    });
    ev(35, () => {
      this.sineDrones(0.22, 7);
      this.sineDrones(0.78, 7);
    });
    ev(40, () => {
      this.gunship(0.3, 'M');
      this.gunship(0.7, null);
    });
    ev(46, () => this.swarm(9));
    ev(50, () => this.carrier('P'));
    ev(62, () => {
      this.interceptors(2);
      this.later(1.2, () => this.interceptors(2));
      this.later(2.4, () => this.interceptors(2));
    });
    ev(70, () => {
      this.gunship(0.28, 'L');
      this.gunship(0.72, null);
    });
    ev(78, () => {
      this.swarm(8);
      this.sineDrones(0.5, 8);
    });
    ev(84, () => {
      this.interceptors(3);
      this.gunship(0.5, 'B');
    });
    ev(92, () => this.swarm(10));
    ev(98, () => this.startMidBoss()); // waves pause while Chovar ko Giddha is in the air
    ev(100, () => this.vDrones(0.5, 7));
    ev(104, () => {
      this.gunship(0.22, 'P');
      this.gunship(0.5, null);
      this.gunship(0.78, null);
    });
    ev(110, () => {
      this.interceptors(3);
      this.later(1.4, () => this.interceptors(3));
    });
    ev(116, () => this.carrier('M'));
    ev(126, () => {
      this.swarm(10);
      this.interceptors(2);
    });
    ev(132, () => {
      this.gunship(0.18, 'L');
      this.gunship(0.82, 'B');
    });
    ev(138, () => {
      this.sineDrones(0.2, 9);
      this.sineDrones(0.8, 9);
    });
    ev(144, () => {
      this.interceptors(3);
      this.later(1.0, () => this.interceptors(3));
      this.later(2.0, () => this.interceptors(3));
    });
    ev(150, () => {
      this.gunship(0.25, 'P');
      this.gunship(0.5, null);
      this.gunship(0.75, null);
    });
    ev(156, () => {
      this.carrier('B');
      this.swarm(8);
    });
    ev(164, () => {
      this.interceptors(3);
      this.vDrones(0.3, 7);
      this.vDrones(0.7, 7);
    });
    ev(172, () => this.startBoss());
    void W;
    this.radioCues.push(
      { t: 0.35, lines: S1, clock: 'stage' }, // right away: it plays over the pre-stage jet showcase
      { t: 31, lines: S2, clock: 'stage' },
      { t: 76, lines: S3, clock: 'wave' },
      { t: 122, lines: S4, clock: 'wave' },
      { t: 158, lines: S5, clock: 'wave' }
    );
  }

  private pending: Array<{ at: number; run: () => void }> = [];
  private later(sec: number, run: () => void): void {
    this.pending.push({ at: this.time + sec, run });
  }

  private lines(list: Array<[Who, string]>): RadioLine[] {
    return list.map(([who, text]) => {
      if (who === 'ALIEN')
        return { tag: 'ALIEN', name: 'ALIENSHIP', portrait: this.alienPortrait || '/sprites/boss_alien_dead.png', color: '#fb7185', text, hostile: true };
      if (who === 'GIDDHA')
        return { tag: 'BOSS', name: 'CHOVAR KO GIDDHA', portrait: this.vulturePortraitUrl || '/sprites/boss_alien_dead.png', color: '#fb923c', text, hostile: true };
      const s = this.speakers.get(who);
      return { tag: `P${who}`, name: s?.name ?? `P${who}`, portrait: s?.portrait ?? '/portraits/saroj.jpg?v=3', color: s?.color ?? '#facc15', text };
    });
  }

  // ------------------------------------------------------------ difficulty helpers
  private get diff(): number {
    return clamp(this.waveClock / 170, 0, 1);
  }
  private get hpScale(): number {
    return 1 + 0.55 * (this.pilots.length - 1);
  }
  private nearestPilot(x: number, y: number): Pilot | null {
    let best: Pilot | null = null;
    let bd = Infinity;
    for (const p of this.pilots) {
      if (p.state !== 'fly' && p.state !== 'enter') continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best ?? this.pilots[0] ?? null;
  }

  // ------------------------------------------------------------ spawners
  private spawnEnemy(type: EType, x: number, y: number): Enemy | null {
    const e = take(this.enemies);
    if (!e) return null;
    const u = this.u;
    // scout dart 1 (one shot) / needle fighter 32 / twin-hull gunship 85 / command saucer-carrier 150 (more with more jets)
    const base = { drone: 1, interceptor: 32, gunship: 85, carrier: 150 }[type];
    // scout darts (the low-level planes) always pop from a single shot, however many jets are flying
    const hp = type === 'drone' ? 1 : base * (1 + 0.3 * (this.pilots.length - 1));
    Object.assign(e, {
      on: true, type, x, y, vx: 0, vy: 0, hp, max: hp, r: { drone: 22, interceptor: 30, gunship: 58, carrier: 110 }[type] * u, t: 0,
      sx: x, sy: y, a: 0, b: 0, side: 1, fireT: 0.6 + R() * 1.2, fireT2: 1.5, flash: 0, drop: null, ang: Math.PI / 2, done: false, path: 0, kind: null,
    });
    return e;
  }

  /** whose turn it is: sprites and 3D aircraft share the waves */
  private rota = new Rota();

  /** a V of scout darts, or of old propeller fighters */
  private vDrones(cx: number, n: number): void {
    const kind = this.rota.next('v', [null, 'skyraider']);
    for (let i = 0; i < n; i++) {
      const off = i - (n - 1) / 2;
      const e = this.spawnEnemy('drone', this.W * cx + off * 46 * this.u, -40 * this.u - Math.abs(off) * 40 * this.u);
      if (e) {
        e.path = 0;
        e.kind = kind;
        if (kind) e.r = 26 * this.u;
        e.vy = (150 + 40 * this.diff) * this.u;
      }
    }
  }

  private sineDrones(cx: number, n: number): void {
    const kind = this.rota.next('sine', [null, 'drone']);
    for (let i = 0; i < n; i++) {
      const e = this.spawnEnemy('drone', this.W * cx, -40 * this.u - i * 58 * this.u);
      if (e) {
        e.path = 1;
        e.kind = kind;
        e.sx = this.W * cx;
        e.a = (110 + 40 * R()) * this.u;
        e.b = i * 0.55;
        e.vy = (170 + 40 * this.diff) * this.u;
      }
    }
  }

  private swarm(n: number): void {
    for (let i = 0; i < n; i++) {
      const e = this.spawnEnemy('drone', this.W * (0.08 + R() * 0.84), -40 * this.u - R() * 260 * this.u);
      if (e) {
        e.path = 2;
        e.kind = this.rota.next('swarm', [null, 'drone']);
        e.vx = (R() - 0.5) * 80 * this.u;
        e.vy = (190 + R() * 90 + 50 * this.diff) * this.u;
      }
    }
  }

  private interceptors(n: number): void {
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const e = this.spawnEnemy('interceptor', side < 0 ? -50 * this.u : this.W + 50 * this.u, this.H * (0.05 + 0.08 * Math.floor(i / 2)));
      if (e) {
        e.side = side;
        e.kind = this.rota.next('fighter', [null, 'mirage', null, 'mig']);
        const tgt = this.nearestPilot(this.W / 2, this.H);
        e.sx = clamp((tgt ? tgt.x : this.W / 2) + (R() - 0.5) * 160 * this.u, this.W * 0.15, this.W * 0.85);
        e.sy = this.H * (0.28 + this.skyTop + R() * 0.16);
      }
    }
  }

  private gunship(cx: number, drop: CapKind | null): void {
    const e = this.spawnEnemy('gunship', this.W * cx, -90 * this.u);
    if (e) {
      e.kind = this.rota.next('gunship', [null, 'apache']);
      e.sy = this.H * (0.16 + this.skyTop + R() * 0.12);
      e.drop = drop;
      e.fireT = 1.6;
    }
  }

  private carrier(drop: CapKind | null): void {
    // only one carrier at a time
    if (this.enemies.some((e) => e.on && e.type === 'carrier')) return;
    const e = this.spawnEnemy('carrier', this.W * 0.5, -160 * this.u);
    if (e) {
      e.sy = this.H * (0.2 + this.skyTop);
      e.drop = drop;
      e.fireT = 2.4;
    }
  }

  // ------------------------------------------------------------ bullets
  private bullet(x: number, y: number, ang: number, spd: number, c: number, r = 6): Bullet | null {
    // readability cap: never more than this many enemy bullets on screen at once (gaps stay dodgeable)
    if (this.liveBullets >= BULLET_CAP) return null;
    const b = take(this.bullets);
    if (!b) return null;
    this.liveBullets++;
    spd *= BULLET_SPEED;
    b.on = true;
    b.x = x;
    b.y = y;
    b.vx = Math.cos(ang) * spd * this.u;
    b.vy = Math.sin(ang) * spd * this.u;
    b.r = r * this.u;
    b.c = c;
    b.ax = 0;
    b.ay = 0;
    b.life = 0;
    b.grow = 0;
    return b;
  }

  private aimAt(x: number, y: number): number {
    const p = this.nearestPilot(x, y);
    return p ? Math.atan2(p.y - y, p.x - x) : Math.PI / 2;
  }

  /** px (scale 1) to the nearest jet: a volley opens up so that it has gaps there */
  private reach(x: number, y: number): number {
    const p = this.nearestPilot(x, y);
    return p ? Math.hypot(p.x - x, p.y - y) / this.u : 400;
  }

  private fan(x: number, y: number, n: number, spread: number, spd: number, c: number, ang = this.aimAt(x, y), r = 6): void {
    if (n > 3) n = Math.max(3, Math.round(n * PATTERN_DENSITY));
    for (const a of fanAngles('top', n, spread, ang, this.reach(x, y))) this.bullet(x, y, a, spd, c, r);
  }

  private ring(x: number, y: number, n: number, spd: number, c: number, off = 0, r = 6): void {
    n = Math.max(6, Math.round(n * PATTERN_DENSITY));
    for (const a of ringAngles('top', n, off, this.reach(x, y))) this.bullet(x, y, a, spd, c, r);
  }

  private bulletsToStars(cx?: number, cy?: number, rad?: number): void {
    for (const b of this.bullets) {
      if (!b.on) continue;
      if (rad !== undefined && cx !== undefined && cy !== undefined && (b.x - cx) ** 2 + (b.y - cy) ** 2 > rad * rad) continue;
      b.on = false;
      this.star(b.x, b.y, 50);
    }
  }

  private star(x: number, y: number, val: number): void {
    const s = take(this.stars);
    if (!s) return;
    s.on = true;
    s.x = x;
    s.y = y;
    s.vx = (R() - 0.5) * 120 * this.u;
    s.vy = (-60 - R() * 80) * this.u;
    s.t = 0;
    s.val = val;
  }

  private boom(x: number, y: number, size: number, kind: 0 | 1 | 2 | 3 = 0, dur = 0.6): void {
    const b = take(this.booms);
    if (!b) return;
    b.on = true;
    b.x = x;
    b.y = y;
    b.size = size;
    b.t = 0;
    b.dur = dur;
    b.kind = kind;
  }

  private sparkBurst(x: number, y: number, n: number, col: string, spd = 260): void {
    for (let i = 0; i < n; i++) {
      const s = take(this.sparks);
      if (!s) return;
      const a = R() * TAU;
      const v = (0.3 + R()) * spd * this.u;
      s.on = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v;
      s.life = 0.3 + R() * 0.4;
      s.max = s.life;
      s.c = col;
    }
  }

  private dropCapsule(x: number, y: number, kind?: CapKind | null): void {
    const c = take(this.caps);
    if (!c) return;
    const r = R();
    c.on = true;
    c.kind = kind ?? (r < 0.4 ? 'P' : r < 0.6 ? 'L' : r < 0.85 ? 'M' : 'B');
    c.x = clamp(x, 40 * this.u, this.W - 40 * this.u);
    c.y = y;
    c.vx = (R() < 0.5 ? -1 : 1) * 50 * this.u;
    c.vy = 55 * this.u;
    c.t = 0;
  }

  // ------------------------------------------------------------ player weapons
  private firePilot(p: Pilot, dt: number): void {
    const u = this.u;
    p.fireT -= dt;
    if (p.laser === 0 && p.fireT <= 0) {
      p.fireT = 0.075;
      const lanes = p.spread * 2 - 1;
      const spread = (lanes - 1) * 0.085;
      p.muzzle = -p.muzzle || 1;
      for (let i = 0; i < lanes; i++) {
        const s = take(this.shots);
        if (!s) break;
        const a = -Math.PI / 2 + (lanes === 1 ? 0 : (i / (lanes - 1) - 0.5) * spread);
        s.on = true;
        s.x = p.x + (lanes === 1 ? p.muzzle * 7 * u : 0);
        s.y = p.y - 40 * u;
        s.vx = Math.cos(a) * 1050 * u;
        s.vy = Math.sin(a) * 1050 * u;
        s.dmg = i === (lanes - 1) / 2 ? 1.2 : 1;
        s.owner = p.idx;
        s.kind = 0;
      }
      this.hostApi.sound.playShmupShot();
    }
    if (p.missiles > 0) {
      p.missileT -= dt;
      if (p.missileT <= 0) {
        p.missileT = 0.6;
        for (let k = 0; k < p.missiles * 2; k++) {
          const m = take(this.missiles);
          if (!m) break;
          const side = k % 2 === 0 ? -1 : 1;
          m.on = true;
          m.x = p.x + side * (26 + k * 4) * u;
          m.y = p.y + 6 * u;
          m.vx = side * (160 + k * 30) * u;
          m.vy = -120 * u;
          m.owner = p.idx;
          m.life = 0;
        }
      }
    }
  }

  private laserWidth(p: Pilot): number {
    return (12 + p.laser * 7) * this.u;
  }

  private bomb(p: Pilot): void {
    if (p.state !== 'fly' || p.bombs <= 0 || !this.combatOn()) return;
    if (!this.hostApi.infiniteBombs) p.bombs--;
    this.hostApi.rumble?.(p.info.slotIdx, 0.7, 0.9, 220);
    p.invuln = Math.max(p.invuln, 2);
    p.shield = Math.max(p.shield, 1.2);
    this.flash = 0.55;
    this.shake = Math.max(this.shake, 14);
    this.bulletsToStars();
    this.boom(p.x, p.y - 80 * this.u, 300 * this.u, 2, 0.9);
    for (const e of this.enemies) if (e.on && e.y > -40 && e.y < this.H) this.damageEnemy(e, 60, p.idx);
    if (this.boss.on && this.boss.mode === 'fight') this.damageBoss(120, p.idx);
    if (this.mid.on && this.midInPlane()) this.damageMid(90, p.idx);
    this.hostApi.sound.playBigExplosion(0.9);
  }

  private combatOn(): boolean {
    return this.phase === 'flight' || this.phase === 'midboss' || this.phase === 'bossEnter' || this.phase === 'boss';
  }

  // ------------------------------------------------------------ damage
  private damageEnemy(e: Enemy, dmg: number, owner: number): void {
    if (!e.on || e.y < -e.r) return;
    e.hp -= dmg;
    e.flash = 0.08;
    if (e.hp > 0) return;
    e.on = false;
    this.squad.down(e);
    this.killCount++;
    const big = e.type === 'gunship' || e.type === 'carrier';
    const score = { drone: 150, interceptor: 300, gunship: 1500, carrier: 6000 }[e.type];
    const p = this.pilots[owner];
    if (p) p.info.p.score += score;
    // the sheet's 4-frame biomech explosion (0.38 s); heavies get a second blast and a micro-shake
    this.boom(e.x, e.y, e.r * (big ? 3.0 : 3.4), 3, 0.38);
    if (big) this.later(0.12, () => this.boom(e.x + (R() - 0.5) * e.r, e.y + (R() - 0.5) * e.r, e.r * 2.2, 3, 0.38));
    this.sparkBurst(e.x, e.y, big ? 26 : 10, big ? '#fde68a' : '#c4b5fd');
    const nStars = { drone: 3, interceptor: 5, gunship: 14, carrier: 30 }[e.type];
    for (let i = 0; i < nStars; i++) this.star(e.x + (R() - 0.5) * e.r, e.y + (R() - 0.5) * e.r, 100);
    if (big) this.shake = Math.max(this.shake, e.type === 'carrier' ? 16 : 8);
    this.hostApi.sound.playShmupBoom(big);
    if (e.drop) this.dropCapsule(e.x, e.y, e.drop);
    else if (e.type === 'gunship') this.dropCapsule(e.x, e.y); // gunship bombers always carry a capsule
    else if (e.type === 'carrier') this.dropCapsule(e.x, e.y, (['L', 'M', 'B'] as CapKind[])[Math.floor(R() * 3)]);
    else if (e.type === 'interceptor' && this.killCount % 9 === 0) this.dropCapsule(e.x, e.y);
    if (e.type === 'carrier') this.dropCapsule(e.x + 40 * this.u, e.y, 'P');
    if (e.type === 'carrier') this.bulletsToStars(e.x, e.y, 320 * this.u);
    // now and then a downed jet drops the gold eagle capsule (never while the eagle is out or one is still floating)
    if (this.killCount >= this.eagleNextAt && this.time >= this.eagleReadyAt && !this.eagle.active && !this.caps.some((c) => c.on && c.kind === 'E')) {
      this.eagleNextAt = this.killCount + 45;
      this.dropCapsule(e.x + 30 * this.u, e.y, 'E');
    }
  }

  private damageBoss(dmg: number, owner: number): void {
    const b = this.boss;
    if (!b.on || b.mode !== 'fight') return;
    b.hp -= dmg;
    b.flash = 0.06;
    const p = this.pilots[owner];
    if (p) p.info.p.score += Math.round(dmg * 6);
    if (b.hp <= b.max * 0.25) this.startRetreat();
  }

  private midInPlane(): boolean {
    const pd = planeDepth(this.W, this.H);
    return Math.abs(this.mid.depth - pd) < pd * 0.32;
  }

  private damageMid(dmg: number, owner: number): void {
    const m = this.mid;
    if (!m.on || m.defeated || m.mode === 'enter' || m.mode === 'rage' || m.mode === 'die') return;
    m.hp -= dmg;
    m.hurt = 0.12;
    if (m.frame && R() < dmg * 0.04) this.shed(m.frame.bodyX, m.frame.bodyY, 1, 150);
    const p = this.pilots[owner];
    if (p) p.info.p.score += Math.round(dmg * 5);
    if (m.hp <= 0) this.killMid();
  }

  /** an enemy's outline, as drawn */
  private enemyShape(e: Enemy): HitCapsule[] {
    if (e.kind) return craftShape('top', this.squad.item(e));
    return spriteShape('top', e.type, e.x, e.y, e.r * ENEMY_DRAW_K[e.type], e.type === 'carrier' ? e.ang : clamp(-e.vx * 0.0015, -0.22, 0.22));
  }

  /** the vulture's outline: body, neck and the inner part of both wings */
  private midShape(): HitCapsule[] {
    const f = this.mid.frame;
    if (!f) return [];
    const s = f.spanPx;
    const part = (x: number, y: number, k: number, r: number): HitCapsule => [f.bodyX, f.bodyY, f.bodyX + (x - f.bodyX) * k, f.bodyY + (y - f.bodyY) * k, r * s];
    return [[f.bodyX, f.bodyY, f.bodyX, f.bodyY, s * 0.13], part(f.mouthX, f.mouthY, 0.95, 0.04), ...f.wings.map((w) => part(w.x, w.y, 0.85, 0.035))];
  }

  private hitPilot(p: Pilot): void {
    if (p.state !== 'fly' || p.invuln > 0) return;
    if (p.shield > 0) return;
    p.state = 'boom';
    p.t = 0;
    this.hostApi.rumble?.(p.info.slotIdx, 0.9, 1, 260);
    // a jet that goes down costs a life (never the last one: the bridge stage can't strand the squadron)
    p.info.p.lives = Math.max(1, p.info.p.lives - 1);
    p.spread = Math.max(1, p.spread - 1);
    if (p.laser > 0) p.laser = Math.max(0, p.laser - 1);
    p.missiles = Math.max(0, p.missiles - 1);
    p.bombs = Math.max(p.bombs, 2);
    this.shake = Math.max(this.shake, 10);
    this.bulletsToStars(p.x, p.y, 170 * this.u);
    this.sparkBurst(p.x, p.y, 22, '#fdba74', 320);
    this.hostApi.sound.playShmupBoom(true);
    if (p.idx === 0) this.boom(p.x, p.y, 120 * this.u, 1, 0.6);
  }

  // ------------------------------------------------------------ mid-boss: CHOVAR KO GIDDHA
  private startMidBoss(): void {
    const m = this.mid;
    const pd = planeDepth(this.W, this.H);
    Object.assign(m, {
      on: true, mode: 'enter', t: 0, life: 0, x: 0, y: -6, depth: pd * 2.9, vx: 0, vy: 0, vd: 0, heading: 0, roll: 0, pitch: 0,
      hp: 1560 * this.hpScale, max: 1560 * this.hpScale, // 2400 - 35%
      hurt: 0, cycle: 0, fireT: 1, defeated: false, roarT: 0.4,
      beat: 0, dives: 0, spin: 0, raged: false, step: 0,
    });
    this.phase = 'midboss';
    this.phaseT = 0;
    this.show.skip(); // (dev jumps straight to a boss: never stay in the showcase)
    this.midMix = new ClipMix();
    this.midMix.play('Fly_Gliding', { fade: 0.05 });
    // following him up out of the gorge -> his face as he screeches -> whip to P1's jet -> the squadron -> gameplay
    this.cine.start(5.1, [
      { until: 1.4, target: () => this.midCineTarget(1.5) },
      { until: 3.2, target: () => this.midFaceTarget(2.1, 0.07) },
      { until: 4, target: () => this.leadCineTarget(2.2, -0.08) },
      { until: 4.5, target: () => this.squadCineTarget(1.28, 0.02) },
    ], this.W, this.H);
    const url = vulturePortrait();
    if (url) this.vulturePortraitUrl = url;
    this.radio.play(this.lines(S_MID_IN));
    this.midVoice?.start(); // a cry the moment he shows up
    this.hostApi.sound.playDragonWings(5, 0.5);
  }

  private killMid(): void {
    const m = this.mid;
    m.defeated = true;
    this.midVoice?.stop();
    m.mode = 'die';
    m.t = 0;
    m.spinV = 0;
    m.spin = 0;
    this.midMix.play('Death', { from: 0.35, once: true, fade: 0.15 });
    this.breakWreck();
    // the last hit in slow motion, the camera on him as he goes over backwards
    this.slowT = 1.1;
    this.cine.start(2.3, [{ until: 1.7, target: () => this.midCineTarget(1.75) }], this.W, this.H);
    for (const p of this.pilots) p.info.p.score += 20000 / this.pilots.length;
    const f = m.frame;
    const bx = f ? f.bodyX : this.W / 2;
    const by = f ? f.bodyY : this.H * 0.3;
    this.boom(bx, by, 260 * this.u, 1, 0.9);
    this.shake = 18;
    this.flash = 0.35;
    this.bulletsToStars();
    for (let i = 0; i < 40; i++) this.star(bx + (R() - 0.5) * 200 * this.u, by + (R() - 0.5) * 120 * this.u, 200);
    this.shed(bx, by, 45, 260);
    this.dropCapsule(bx - 50 * this.u, by, 'M');
    this.dropCapsule(bx + 50 * this.u, by, 'P');
    this.midVoice?.cry();
    this.hostApi.sound.playBigExplosion(1);
    this.hostApi.sound.playShmupBoom(true);
    this.radio.play(this.lines(S_MID_DOWN));
  }

  /** a few loose feathers fly off */
  private shed(x: number, y: number, n: number, spd: number): void {
    for (let i = 0; i < n; i++) {
      const p = take(this.plumes);
      if (!p) return;
      const a = R() * TAU;
      const v = spd * this.u * (0.3 + R() * 0.7);
      Object.assign(p, { on: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: R() * TAU, va: (R() - 0.5) * 7, t: 0, life: 1.4 + R() * 1.6, k: 0.6 + R() * 0.7 });
    }
  }

  private breakWreck(): void {
    const k = this.wreck;
    if (!k.on) return;
    k.on = false;
    this.boom(k.x, k.y, 230 * this.u, 3, 0.5);
    this.boom(k.x + 50 * this.u, k.y - 20 * this.u, 150 * this.u, 1, 0.8);
    this.sparkBurst(k.x, k.y, 30, '#c4b5fd', 340);
    this.shake = Math.max(this.shake, 12);
    this.hostApi.sound.playShmupBoom(true);
  }

  /** he screeches: a ripple through the air */
  private screech(): void {
    const f = this.mid.frame;
    this.midVoice?.cry();
    if (f) {
      this.boom(f.mouthX, f.mouthY, 210 * this.u, 2, 0.55);
      this.later(0.16, () => this.boom(f.mouthX, f.mouthY, 300 * this.u, 2, 0.6));
    }
    this.shake = Math.max(this.shake, 9);
  }

  private updateMid(dt: number): void {
    const m = this.mid;
    if (!m.on) return;
    const W = this.W;
    const H = this.H;
    const u = this.u;
    const mix = this.midMix;
    const pd = planeDepth(W, H);
    m.t += dt;
    m.life += dt;
    m.hurt = Math.max(0, m.hurt - dt);
    if (m.roarT > 0) {
      m.roarT -= dt;
      if (m.roarT <= 0) this.hostApi.sound.playDragonFlyby();
    }
    const target = this.nearestPilot(W / 2, H * 0.7);
    const tx = target ? target.x : W / 2;
    const ty = target ? target.y : H * 0.75;
    const f = m.frame;
    const worldAt = (sx: number, sy: number, depth: number) => vultureUnproject(sx, sy, depth, W, H);
    const goal = (sx: number, sy: number, depth: number) => {
      const w = worldAt(sx, sy, depth);
      m.tx = w.x;
      m.ty = w.y;
      m.td = depth;
    };
    const rage = m.raged ? 1 : 0;
    let maxSpd = 9;
    let steer = 2.2;
    /** where he looks: at the jets, along his flight, or (feasting) straight down the screen */
    let face: 'target' | 'flight' | 'front' = 'target';
    /** how far he rears up toward the lens (null = nose follows the climb / dive) */
    let rear: number | null = null;
    const go = (mode: MidMode) => {
      m.mode = mode;
      m.t = 0;
      m.step = 0;
      m.spin = 0;
      m.beat = Math.floor(mix.time / clipLength(mix.clip) - 0.3);
    };
    /** once, when this mode's clock passes `at` */
    const cue = (n: number, at: number): boolean => {
      if (m.step !== n || m.t < at) return false;
      m.step++;
      return true;
    };
    /** true on every downstroke of the wings */
    const downbeat = (): boolean => {
      const b = Math.floor(mix.time / clipLength(mix.clip) - 0.3);
      if (b === m.beat) return false;
      m.beat = b;
      return true;
    };
    const lockOn = () => {
      m.aimSX = tx;
      m.aimSY = ty;
    };
    // half dead: he breaks off whatever he is doing (never in mid-dive or at the table)
    if (!m.raged && m.hp < m.max * 0.5 && (m.mode === 'stalk' || m.mode === 'gust' || m.mode === 'climb')) {
      go('rage');
      m.raged = true;
      this.bulletsToStars();
      this.slowT = 0.5;
      this.radio.play(this.lines(S_MID_RAGE));
      this.cine.start(2.5, [
        { until: 1.7, target: () => this.midFaceTarget(2, -0.07) },
        { until: 2.2, target: () => this.squadCineTarget(1.2, 0.02) },
      ], W, H);
    }
    switch (m.mode) {
      case 'enter': {
        // a wide spiral up out of the gorge on still wings, a few hard beats, then up on his tail, screeching
        const a = m.t * 2.1;
        if (m.t < 1.5) {
          goal(W / 2 + Math.cos(a) * W * 0.2, H * 0.4 + Math.sin(a) * H * 0.12, pd * 1.25);
          face = 'flight';
          maxSpd = 16;
          if (m.t > 0.7) mix.play('Fly_Up', { rate: 1.35, fade: 0.4 });
        } else {
          goal(W / 2, H * 0.32, pd * 0.8);
          rear = 1.05;
          steer = 3.2;
          if (cue(0, 1.5)) mix.play('Flying', { rate: 1.3, fade: 0.4 });
          if (cue(1, 2)) this.screech();
          if (downbeat() && f) this.shed(f.bodyX, f.bodyY, 5, 220);
        }
        if (m.t > 4.6) go('stalk');
        break;
      }
      case 'stalk': {
        // hovers AT the jets' altitude in the upper sky (shootable), weaving over the target: every downstroke throws
        // feathers, from the breast and from the wing tips in turn
        const a = m.life * 0.9;
        goal(clamp(tx + Math.cos(a) * W * 0.18, W * 0.17, W * 0.83), H * (0.25 + this.skyTop) + Math.sin(a * 1.3) * H * 0.05, pd);
        rear = 0.3;
        mix.play('Flying', { rate: 1.3 + 0.35 * rage, fade: 0.4 });
        if (downbeat() && f && target && m.t > 0.4) {
          const lost = 1 - m.hp / m.max;
          if (m.beat % 2 === 0) this.fan(f.bodyX, f.bodyY, 4 + Math.round(3 * lost), 0.6, 220, FEATHER, undefined, 7);
          else for (const w of f.wings) this.fan(w.x, w.y, 2 + rage, 0.24, 240, FEATHER, undefined, 7);
          this.shed(f.bodyX, f.bodyY, 2, 160);
          this.hostApi.sound.playDragonWings(1);
        }
        if (m.t > (m.cycle % 3 === 0 ? 4.4 : 3.2)) {
          const order: MidMode[] = ['climb', 'diveWarn', 'feast', 'strafe', 'climb', 'diveWarn', 'strafe'];
          go(order[m.cycle % order.length]);
          m.cycle++;
          const next = m.mode as MidMode;
          if (next === 'diveWarn') {
            m.dives = 1 + rage;
            lockOn();
          }
          if (next === 'strafe') m.strafeDir = m.x > 0 ? 1 : -1;
          if (next === 'feast') {
            Object.assign(this.wreck, { on: true, x: W * (tx < W / 2 ? 0.6 : 0.4), y: -H * 0.25, vy: 0, rot: R() * TAU });
            m.taunt = (['Idle_ScratchL', 'Idle_ScratchR', 'BR_Idle_ScratchL', 'BR_Idle_ScratchR', 'BR_Idle3', 'Idle3', 'BR_Sitting', 'Sitting', 'BR_Idle1', 'BR_Idle2', 'Idle1', 'Idle2'] as VultureClip[])[Math.floor(R() * 12)];
          }
        }
        break;
      }
      case 'climb': {
        // up beside the target, winding up
        goal(clamp(tx + (tx < W / 2 ? 1 : -1) * W * 0.12, W * 0.25, W * 0.75), H * (0.25 + this.skyTop * 0.6), pd * 0.9);
        rear = 0.75;
        maxSpd = 12;
        steer = 3;
        mix.play('Fly_Up', { rate: 0.9, fade: 0.35 });
        if (m.t > 1.1) {
          go('gust');
          this.screech();
        }
        break;
      }
      case 'gust': {
        // reared right up, he beats a storm at them: every stroke is a wall of feathers with one gap, and wind that
        // shoves the jets back
        m.tx = m.x;
        m.ty = m.y;
        m.td = pd * 0.9;
        maxSpd = 2;
        rear = 1;
        mix.play('Fly_Up', { rate: 1.15 + 0.2 * rage, fade: 0.2 });
        if (downbeat() && f && m.t < 3.4) {
          const ang = this.aimAt(f.bodyX, f.bodyY);
          const n = 13 + 2 * rage;
          const gap = 2 + Math.floor(R() * (n - 5));
          for (let i = 0; i < n; i++) if (i < gap || i > gap + 2) this.bullet(f.bodyX, f.bodyY, ang + (i / (n - 1) - 0.5) * 2, 215, FEATHER, 7);
          const g = take(this.gusts);
          if (g) Object.assign(g, { on: true, x: f.bodyX, y: f.bodyY, ang, t: 0 });
          this.shed(f.bodyX, f.bodyY, 6, 300);
          this.hostApi.sound.playDragonWings(1);
          this.shake = Math.max(this.shake, 6);
        }
        for (const p of this.pilots) if (p.state === 'fly') p.y = Math.min(Math.max(p.y, H * 0.9), p.y + 70 * u * dt);
        if (m.t > 3.7) go('stalk');
        break;
      }
      case 'strafe': {
        // slides off one side, then sweeps across on still wings, over in a barrel roll, raining feathers
        const d = m.strafeDir;
        face = 'flight';
        if (m.t < 1) {
          goal(d > 0 ? W * 1.3 : -W * 0.3, H * 0.12, pd);
          maxSpd = 17;
          mix.play('Flying', { rate: 1.7, fade: 0.3 });
          break;
        }
        const k = m.t - 1;
        goal(d > 0 ? -W * 0.4 : W * 1.4, H * (0.2 + this.skyTop) + Math.sin(k * 2.2) * H * 0.08, pd * 0.92);
        maxSpd = 10.5 + 2 * rage;
        steer = 2.8;
        mix.play('Fly_Gliding', { fade: 0.35 });
        const u2 = clamp((k - 1.15) / 0.95, 0, 1);
        m.spin = -d * TAU * u2 * u2 * (3 - 2 * u2);
        if (cue(0, 2.15)) this.hostApi.sound.playDragonFlyby();
        m.fireT -= dt;
        if (m.fireT <= 0 && f && f.bodyX > 0 && f.bodyX < W) {
          m.fireT = 0.2 - 0.04 * rage;
          const w = f.wings[Math.floor(R() * 2)];
          this.bullet(w.x, w.y, Math.PI / 2 + (R() - 0.5) * 0.5, 150 + R() * 60, FEATHER, 7);
          this.shed(w.x, w.y, 1, 90);
        }
        if (k > 1 && f && (d > 0 ? f.bodyX < -W * 0.12 : f.bodyX > W * 1.12)) go('stalk');
        else if (k > 5) go('stalk');
        break;
      }
      case 'diveWarn': {
        // hard beats up past the lens (huge, past the corner), the ring still following its target
        goal(m.aimSX < W / 2 ? W * 0.95 : W * 0.05, H * 0.02, pd * 0.34);
        maxSpd = 17;
        steer = 3.6;
        rear = 0.5;
        mix.play('Fly_Up', { rate: 1.6, fade: 0.25 });
        if (target && m.t < 0.85) {
          m.aimSX += (tx - m.aimSX) * Math.min(1, dt * 5);
          m.aimSY += (ty - m.aimSY) * Math.min(1, dt * 5);
        }
        if (m.t > 1.25) {
          go('dive');
          mix.play('Fly_Diving', { fade: 0.18 });
          this.hostApi.sound.playDragonFlyby();
          this.midVoice?.cry();
        }
        break;
      }
      case 'dive': {
        // wings back, from beside the lens straight down onto the locked ring
        goal(m.aimSX, m.aimSY, pd * 1.02);
        face = 'flight';
        maxSpd = 30;
        steer = 6;
        if ((m.depth >= pd * 0.92 && m.t > 0.3) || m.t > 1.4) {
          this.shake = Math.max(this.shake, 16);
          this.ring(m.aimSX, m.aimSY, 18 + Math.round(6 * this.diff), 170, FEATHER, R() * TAU, 7);
          this.boom(m.aimSX, m.aimSY, 200 * u, 2, 0.6);
          this.shed(m.aimSX, m.aimSY, 14, 320);
          this.hostApi.sound.playSlam();
          this.hostApi.sound.playTalonSlash();
          go('recover');
          mix.play('Fly_TakeOff', { from: 0.35, rate: 1.5, once: true, fade: 0.22 });
        }
        break;
      }
      case 'recover': {
        // a wing-thrashing climb back out; angry, he goes straight up for another one
        const w = worldAt(clamp(m.aimSX, W * 0.2, W * 0.8), H * 0.28, pd);
        m.tx = w.x;
        m.ty = w.y;
        m.td = pd * 1.05;
        maxSpd = 11;
        if (m.t > 0.9) mix.play('Flying', { rate: 1.5, fade: 0.35 });
        if (m.t > 1.2) {
          m.dives--;
          if (m.dives > 0) {
            go('diveWarn');
            lockOn();
          } else go('stalk');
        }
        break;
      }
      case 'feast': {
        const k = this.wreck;
        // the wreck drifts in from the top, smoking; he sweeps in and lands on it
        const home = H * (0.42 + this.skyTop * 0.6);
        if (m.t < 10.6) {
          k.y += (home - k.y) * Math.min(1, dt * 1.7);
          k.x += Math.sin(m.life * 0.8) * 10 * u * dt;
        }
        k.rot += dt * 0.12;
        if (R() < dt * 5) this.sparkBurst(k.x + (R() - 0.5) * 180 * u, k.y + (R() - 0.5) * 70 * u, 3, '#c4b5fd', 120);
        const depth = pd * 0.76;
        const here = vultureProject(m.x, m.y, m.depth, W, H);
        const legs = f && m.t > 1.6 && m.t < 10.8 ? f.feet.y - here.sy : 60 * u;
        const steps = clamp((m.t - 3.7) / 0.8, 0, 1) * 34 * u;
        goal(k.x, Math.max(H * 0.17, k.y - 26 * u + steps - legs), depth);
        maxSpd = 12;
        steer = 4;
        face = 'front';
        rear = m.t < 1.3 ? 0.4 : 0.85;
        const hungry = m.t > 5.9 && m.t < 9;
        if (cue(0, 0)) {
          mix.play('Fly_Gliding', { fade: 0.4 });
          this.radio.play(this.lines(S_MID_FEAST));
        } else if (cue(1, 1.3)) mix.play('Fly_Landing', { from: 1.35, rate: 1.1, once: true, fade: 0.35 });
        else if (cue(2, 3)) {
          this.shake = Math.max(this.shake, 6);
          mix.play(tx > k.x ? 'Turn_Left' : 'Turn_Right', { once: true, rate: 1.4, fade: 0.25 });
        } else if (cue(3, 3.7)) mix.play(rage ? 'Walk2' : 'Walk1', { fade: 0.25 }); // a few steps down to the meat
        else if (cue(4, 4.5)) mix.play(rage ? 'Idle_Angry' : m.taunt, { once: true, from: 0.4, fade: 0.35 });
        else if (cue(5, 5.6)) mix.play('Eating', { rate: 1.25, fade: 0.35, from: 0 });
        else if (cue(6, 9)) {
          mix.play('Attack', { once: true, rate: 1.25, fade: 0.2 });
        } else if (cue(7, 9.7)) {
          this.screech();
          if (f) this.ring(f.mouthX, f.mouthY, 20 + 6 * rage, 165, FEATHER, R() * TAU, 7);
        } else if (cue(8, 10.6)) mix.play('Fly_TakeOff', { from: 0.3, rate: 1.4, once: true, fade: 0.2 });
        else if (cue(9, 11.1)) {
          this.breakWreck();
          this.dropCapsule(k.x, k.y);
        }
        // tearing off scrap and flinging it over his shoulder
        m.fireT -= dt;
        if (hungry && f && m.fireT <= 0) {
          m.fireT = 0.72 - 0.17 * rage;
          for (let i = 0; i < 3; i++) {
            const b = this.bullet(f.mouthX, f.mouthY, -Math.PI / 2 + (R() - 0.5) * 2.1, 170 + R() * 80, 4, 8);
            if (b) b.ay = 210 * u;
          }
          this.sparkBurst(f.mouthX, f.mouthY, 8, '#c4b5fd', 220);
          this.hostApi.sound.playTalonSlash();
        }
        if (m.t > 11.9) go('stalk');
        break;
      }
      case 'rage': {
        // right up to the lens, wings flared, screaming
        goal(W / 2, H * 0.36, pd * 0.62);
        maxSpd = 14;
        steer = 4;
        rear = 1.1;
        if (cue(0, 0)) mix.play('Fly_Up', { rate: 1.3, fade: 0.25 });
        else if (cue(1, 0.6)) {
          this.screech();
          if (f) this.shed(f.bodyX, f.bodyY, 24, 330);
        } else if (cue(2, 1.5)) this.screech();
        if (m.t > 2.4) {
          go('diveWarn');
          m.dives = 2;
          lockOn();
        }
        break;
      }
      case 'die': {
        // thrown over on his back, then down into the gorge, turning slowly, feathers everywhere
        m.td = m.depth + (m.t < 0.8 ? 0 : 30);
        m.tx = m.x;
        m.ty = m.y - (m.t < 0.8 ? 0 : 2);
        maxSpd = m.t < 0.8 ? 3 : 18;
        m.spinV += ((m.t < 0.7 ? 0 : 3.4) - m.spinV) * Math.min(1, dt * 2);
        m.heading += m.spinV * dt;
        if (m.t > 2.2) mix.play('Dead', { fade: 0.4 });
        if (f && R() < dt * 14) this.shed(f.bodyX, f.bodyY, 1, 130);
        if (m.t > 0.8 && R() < dt * 6 && f) this.boom(f.bodyX + (R() - 0.5) * f.spanPx * 0.4, f.bodyY + (R() - 0.5) * f.spanPx * 0.2, 90 * u * (pd / m.depth), 0, 0.5);
        if (m.t > 3.8) {
          if (f) this.boom(f.bodyX, f.bodyY, 160 * u * (pd / m.depth), 1, 0.9);
          this.hostApi.sound.playShmupBoom(true);
          this.endMid();
        }
        break;
      }
    }
    mix.update(dt);
    // no escape: Chovar ko Giddha stays in the fight until the squadron brings him down (the waves wait for him)
    // steering (world units / s)
    const k = Math.min(1, dt * steer);
    m.vx += (clamp((m.tx - m.x) * 1.6, -maxSpd, maxSpd) - m.vx) * k;
    m.vy += (clamp((m.ty - m.y) * 1.6, -maxSpd, maxSpd) - m.vy) * k;
    m.vd += (clamp((m.td - m.depth) * 1.8, -maxSpd * 2.2, maxSpd * 2.2) - m.vd) * k;
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.depth = Math.max(pd * 0.22, m.depth + m.vd * dt);
    if (m.mode !== 'die') {
      // hovering he keeps his eyes on the jets, travelling he points the way he flies
      let wantH = Math.PI;
      if (face === 'flight') wantH = Math.hypot(m.vx, m.vy) > 0.8 ? Math.atan2(-m.vx, m.vy) : m.heading;
      else if (face === 'target') {
        const p = vultureProject(m.x, m.y, m.depth, W, H);
        wantH = Math.PI + clamp(Math.atan2(p.sx - tx, Math.max(60 * u, ty - p.sy)), -0.6, 0.6) * -1;
      }
      const dh = Math.atan2(Math.sin(wantH - m.heading), Math.cos(wantH - m.heading));
      const turn = clamp(dh * Math.min(1, dt * 5), -dt * 3.6, dt * 3.6);
      m.heading += turn;
      // into the turn when flying, into the drift when hovering
      const bank = face === 'flight' ? -(turn / Math.max(dt, 1e-3)) * 0.34 : m.mode === 'feast' && m.t > 1.6 ? 0 : m.vx * 0.055;
      m.roll += (clamp(bank, -0.8, 0.8) - m.roll) * Math.min(1, dt * 4);
    }
    const wantP = m.mode === 'die' ? 0 : rear ?? clamp(-m.vd * 0.07, -0.95, 0.9);
    m.pitch += (wantP - m.pitch) * Math.min(1, dt * 3.4);
    // contact: only while he is at the jets' altitude
    if (m.frame && this.midInPlane() && m.mode !== 'die' && m.mode !== 'enter' && m.mode !== 'rage') {
      const shape = this.midShape();
      for (const p of this.pilots) if (p.state === 'fly' && p.invuln <= 0 && shapesTouch(shape, jetShape('top', p, u))) this.hitPilot(p);
    }
  }

  private updatePlumes(dt: number): void {
    const sharp = this.mid.on && !this.mid.defeated && this.mid.mode !== 'die';
    const targets = sharp ? this.pilots.filter((p) => p.state === 'fly' && p.invuln <= 0 && p.shield <= 0) : [];
    for (const p of this.plumes) {
      if (!p.on) continue;
      p.t += dt;
      if (p.t > p.life) {
        p.on = false;
        continue;
      }
      // caught by the air, then rocking down with the wind of the flight
      const drag = 1 - Math.min(1, dt * 2.2);
      p.vx *= drag;
      p.vy = p.vy * drag + 95 * this.u * dt;
      p.x += (p.vx + Math.sin(p.t * 4 + p.k * 9) * 26 * this.u) * dt;
      p.y += p.vy * dt;
      p.a += p.va * dt;
      // (not while it is fading away)
      if (p.life - p.t > 0.35) {
        const f = featherShape(p.x, p.y, p.a, 40 * this.u * p.k * 0.8);
        for (const q of targets) {
          if (q.state !== 'fly' || (q.x - p.x) ** 2 + (q.y - p.y) ** 2 > (90 * this.u) ** 2 || !shapesTouch([f], jetShape('top', q, this.u))) continue;
          p.on = false;
          this.hitPilot(q);
          break;
        }
      }
    }
    for (const g of this.gusts) {
      if (g.on && (g.t += dt) > 0.75) g.on = false;
    }
  }

  /** boss-intro camera targets: the mini-boss on screen, then the squadron in formation */
  private midCineTarget(zoom: number): CineTarget | null {
    const m = this.mid;
    if (!m.on) return null;
    const p = vultureProject(m.x, m.y, m.depth, this.W, this.H);
    return { x: p.sx, y: p.sy, zoom };
  }

  /** Chovar ko Giddha's face (his beak on the 3D frame), else his body */
  private midFaceTarget(zoom: number, roll: number): CineTarget | null {
    const f = this.mid.frame;
    if (this.mid.on && f) return { x: f.mouthX * 0.7 + f.bodyX * 0.3, y: f.mouthY * 0.7 + f.bodyY * 0.3, zoom, roll };
    const t = this.midCineTarget(zoom);
    return t ? { ...t, roll } : null;
  }

  /** a tight shot of Player 1's jet */
  private leadCineTarget(zoom: number, roll: number): CineTarget | null {
    const p = this.leadPilot();
    if (!p || (p.state !== 'fly' && p.state !== 'enter')) return this.squadCineTarget(zoom * 0.7);
    return { x: p.x, y: p.y, zoom, roll };
  }

  private squadCineTarget(zoom: number, roll = 0): CineTarget | null {
    const fly = this.pilots.filter((p) => p.state === 'fly' || p.state === 'enter');
    if (!fly.length) return null;
    let x = 0;
    let y = 0;
    for (const p of fly) {
      x += p.x;
      y += p.y;
    }
    return { x: x / fly.length, y: Math.min(y / fly.length, this.H * 0.85), zoom, roll };
  }

  private endMid(): void {
    this.mid.on = false;
    this.wreck.on = false;
    if (this.phase === 'midboss') this.phase = 'flight';
  }

  // ------------------------------------------------------------ boss: ALIENSHIP
  private startBoss(): void {
    const b = this.boss;
    Object.assign(b, { on: true, x: this.W / 2, y: -this.H * 0.35, w: Math.min(this.W * 0.36, 440 * this.u), t: 0, mode: 'enter', elev: 62, scale: 1, alpha: 1, flash: 0 });
    b.max = 3380 * this.hpScale; // 5200 - 35%
    b.hp = b.max;
    this.phase = 'bossEnter';
    this.phaseT = 0;
    this.show.skip();
    // up into the alien ship's dome (tilted) -> whip down to P1's jet -> the squadron -> settle into gameplay
    this.cine.start(4.0, [
      { until: 1.7, target: () => ({ x: this.boss.x, y: Math.max(this.boss.y - this.boss.w * 0.08, this.H * 0.12), zoom: 1.9, roll: -0.06 }) },
      { until: 2.7, target: () => this.leadCineTarget(2.2, 0.08) },
      { until: 3.4, target: () => this.squadCineTarget(1.28, -0.02) },
    ], this.W, this.H);
    for (const e of this.enemies) if (e.on && e.type === 'carrier') e.done = true; // carriers clear the airspace
    const pc = ufoPortraitCanvas(this.time, 256);
    if (pc) {
      try {
        this.alienPortrait = pc.toDataURL('image/png');
      } catch {
        this.alienPortrait = '';
      }
    }
    this.hostApi.sound.playShmupMusic(true);
    this.hostApi.sound.playTractorHum(2.5);
    this.radio.play(this.lines(S6));
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b.on) return;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    const W = this.W;
    const H = this.H;
    if (b.mode === 'enter') {
      const k = clamp(b.t / 3.6, 0, 1);
      const e = 1 - (1 - k) ** 3;
      b.y = -H * 0.35 + (H * (0.24 + this.skyTop) + H * 0.35) * e;
      if (k >= 1) {
        b.mode = 'fight';
        b.t = 0;
        this.phase = 'boss';
      }
      return;
    }
    if (b.mode === 'retreat') {
      this.updateRetreat(dt);
      return;
    }
    if (b.mode !== 'fight') return;
    b.x = W / 2 + Math.sin(b.t * 0.42) * W * 0.26;
    b.y = H * (0.24 + this.skyTop) + Math.sin(b.t * 0.9) * H * 0.04;
    const ratio = b.hp / b.max;
    const sp = 1 + 0.15 * (this.pilots.length - 1);
    const cx = b.x;
    const cy = b.y + b.w * 0.05;
    b.fA -= dt;
    b.fB -= dt;
    b.fC -= dt;
    if (ratio > 0.7) {
      // phase 1: rotating radial rings + side-emitter aimed fans
      if (b.fA <= 0) {
        b.fA = 1.7;
        b.a += 0.19;
        this.ring(cx, cy, 22, 165 * sp, 0, b.a, 6);
      }
      if (b.fB <= 0) {
        b.fB = 1.7; // left and right in turn: together they filled each other's gaps
        this.bossSide = -this.bossSide;
        this.fan(cx + b.w * 0.38 * this.bossSide, cy, 7, 0.9, 235 * sp, 2);
      }
    } else if (ratio > 0.45) {
      // phase 2: twin counter-rotating spiral curtains + periodic dense ring
      if (b.fA <= 0) {
        b.fA = 0.27;
        b.a += 0.46;
        for (let k = 0; k < 2; k++) this.bullet(cx, cy, b.a + k * Math.PI, 175 * sp, 1, 6);
        this.bullet(cx, cy, -b.a * 0.8 + Math.PI / 2, 130 * sp, 4, 6);
      }
      if (b.fB <= 0) {
        b.fB = 4.2;
        this.ring(cx, cy, 24, 140 * sp, 0, R() * TAU, 6);
      }
    } else {
      // phase 3: flower curtain (alternating speeds), 4-arm spiral and fast aimed bursts
      if (b.fA <= 0) {
        b.fA = 0.95;
        b.a += 0.13;
        for (let i = 0; i < 16; i++) this.bullet(cx, cy, b.a + (i / 16) * TAU, (i % 2 ? 210 : 150) * sp, i % 2 ? 0 : 3, 6);
      }
      if (b.fC <= 0) {
        b.fC = 0.3;
        b.b += 0.42;
        for (let k = 0; k < 4; k++) this.bullet(cx, cy, b.b + (k * Math.PI) / 2, 185 * sp, 1, 5);
      }
      if (b.fB <= 0) {
        b.fB = 1.8;
        const a = this.aimAt(cx, cy);
        for (let i = 0; i < 5; i++) this.later(i * 0.06, () => this.bullet(cx, cy, a, 340 * sp, 2, 6));
      }
    }
  }

  private startRetreat(): void {
    const b = this.boss;
    b.mode = 'retreat';
    b.rt = 0;
    this.phase = 'retreat';
    this.phaseT = 0;
    // freeze every bullet into score stars and clear the sky
    this.bulletsToStars();
    for (const e of this.enemies) {
      if (!e.on) continue;
      this.boom(e.x, e.y, e.r * 3, 3, 0.38);
      e.on = false;
    }
    for (const p of this.pilots) p.info.p.score += 25000;
    this.flash = 0.4;
    this.shake = 12;
    this.radio.clear();
    this.radio.dropQueued(); // (fight chatter: over)
    this.radio.play(this.lines(S_ALIEN));
    this.hostApi.sound.playBigExplosion(0.8);
    this.hostApi.sound.playShmupBoom(true);
    this.hostApi.sound.playTractorHum(2.6);
  }

  private updateRetreat(dt: number): void {
    const b = this.boss;
    b.rt += dt;
    const t = b.rt;
    const W = this.W;
    const H = this.H;
    if (t < 2.8) {
      // shudders in place, venting sparks while it broadcasts
      b.x += (W / 2 - b.x) * Math.min(1, dt * 1.5);
      b.y += (H * 0.3 - b.y) * Math.min(1, dt * 1.5);
      this.shake = Math.max(this.shake, 4);
      if (R() < dt * 8) {
        this.sparkBurst(b.x + (R() - 0.5) * b.w * 0.7, b.y + (R() - 0.5) * b.w * 0.25, 8, '#67e8f9', 300);
        this.boom(b.x + (R() - 0.5) * b.w * 0.6, b.y + (R() - 0.5) * b.w * 0.2, 60 * this.u, 0, 0.45);
      }
    } else if (t < 5.2) {
      // banks and accelerates up toward the lens: true 3D foreshortening (view drops under the hull) + zoom blur
      const k = (t - 2.8) / 2.4;
      const e = k * k * k;
      if (k < 0.05) {
        this.hostApi.sound.playJetRoar(2.2);
        this.hostApi.sound.playDragonFlyby();
      }
      b.scale = 1 + e * 9;
      b.elev = 62 - k * 90;
      b.y = H * 0.3 + (H * 0.5 - H * 0.3) * Math.min(1, k * 1.6) - e * H * 0.25;
      b.x += (W / 2 - b.x) * Math.min(1, dt * 3);
      this.shake = Math.max(this.shake, 6 + 16 * k);
      this.scrollSpeed = 70 + 500 * k;
      if (k > 0.82) this.flash = Math.max(this.flash, (k - 0.82) / 0.18);
      b.alpha = 1 - clamp((k - 0.88) / 0.12, 0, 1);
    } else if (b.mode === 'retreat' && b.on) {
      b.on = false;
      b.mode = 'gone';
      this.flash = 1;
      this.scrollSpeed = 120;
      this.phase = 'outro';
      this.phaseT = 0;
      this.radio.dropQueued();
      this.radio.brisk = true;
      this.radio.play(this.lines(S7));
      this.outro.start(); // the squadron's send-off: three cut shots of them blasting off at jet speed
      this.hostApi.sound.playJetRoar(3);
    }
  }

  // ------------------------------------------------------------ update
  update(dt: number): void {
    if (!this.ctx) return;
    this.view();
    if (this.loader) {
      this.loader.update(Math.min(dt, 0.1), this.W, this.H);
      return;
    }
    const W = this.W;
    const H = this.H;
    const u = this.u;
    if (this.slowT > 0) {
      this.slowT -= dt;
      dt *= this.slowT > 0.25 ? 0.3 : 0.3 + 0.7 * (1 - Math.max(0, this.slowT) / 0.25);
    }
    this.time += dt;
    this.midVoice?.update(dt, this.phase === 'midboss' && this.mid.on && !this.mid.defeated);
    if (this.phase === 'boss' && this.boss.on && this.boss.mode === 'fight') {
      if (!this.alienVoiceBusy) {
        this.alienVoiceT -= dt;
        if (this.alienVoiceT <= 0) {
          this.alienVoiceBusy = true;
          this.hostApi.sound.playVoiceClip(ALIEN_SHIP_VOICE, 2.4, () => {
            this.alienVoiceBusy = false;
            this.alienVoiceT = 6;
          });
        }
      }
    }
    this.syncHandoff();
    if (this.outro.on) this.outro.update(dt, this.radio.busy);
    if (this.show.on) {
      const wasReleased = this.show.released;
      this.show.update(dt);
      if (this.show.released && !wasReleased) {
        // the dissolve begins: the showcased jet IS P1, already at its slot (the showcase camera ends on the exact
        // gameplay framing), so P1 just takes control there; the wingmen fly in from the bottom edge as usual
        const lead = this.leadPilot();
        let k = 0;
        for (const p of this.pilots) {
          if (p === lead) {
            const s = this.entrySlot(p);
            p.x = s.x;
            p.y = s.y;
            p.vx = 0;
            p.vy = 0;
            p.bank = 0;
            p.state = 'fly';
            p.invuln = Math.max(p.invuln, 2.2);
          } else this.placeForEntry(p, 0.35 + 0.2 * k++);
        }
        this.phaseT = 1.2;
      }
    }
    if (!this.show.on || this.show.released) this.phaseT += dt; // the intro waits for the showcase
    if (!this.shouted && this.phase === 'intro' && (!this.show.on || this.show.released)) {
      this.shouted = true;
      this.hostApi.stageStarted?.();
    }
    this.cine.update(dt, W, H);
    if (this.phase !== 'midboss' && this.phase !== 'intro' && this.waveClock < 172) this.waveClock += dt;
    this.hudStageT = Math.max(0, this.hudStageT - dt);
    this.fadeIn = Math.max(0, this.fadeIn - dt * 1.2);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.shake = Math.max(0, this.shake - dt * 30);
    if (this.phase !== 'retreat') this.scrollSpeed += (( this.phase === 'outro' ? 130 : 70) - this.scrollSpeed) * Math.min(1, dt * 1.5);
    this.scroll += this.scrollSpeed * u * dt;
    this.cloudScroll += this.scrollSpeed * 2.4 * u * dt;

    if (this.phase === 'intro' && this.phaseT > 3.2) {
      this.phase = 'flight';
      this.phaseT = 0;
    }
    // timeline
    for (const e of this.events) {
      if (e.done || this.waveClock < e.t) continue;
      e.done = true;
      if (this.phase === 'retreat' || this.phase === 'outro' || this.phase === 'fade') continue;
      e.run();
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.pending[i].at <= this.time) {
        const run = this.pending[i].run;
        this.pending.splice(i, 1);
        if (this.combatOn() || this.phase === 'retreat') run();
      }
    }
    // (once the ship runs, only the farewell is left to say)
    if (this.phase !== 'retreat' && this.phase !== 'outro' && this.phase !== 'fade') for (const c of this.radioCues) {
      if (c.done) continue;
      const clock = c.clock === 'stage' ? this.time : this.waveClock;
      if (clock >= c.t) {
        c.done = true;
        this.radio.play(this.lines(c.lines));
      }
    }
    // pad buttons
    for (const p of this.pilots) {
      const ed = this.hostApi.padEdges(p.info.slotIdx);
      if (this.show.on && !this.show.released) {
        if (ed.skip || ed.bomb) this.show.skip();
        continue;
      }
      if (ed.skip) this.radio.skip();
      if (ed.bomb) this.bomb(p);
    }
    this.radio.update(dt);
    this.syncDock(dt);
    if (this.combatOn()) this.syncPilots(dt);

    this.updatePilots(dt);
    this.updateEnemies(dt);
    this.squad.update(dt, this.enemies);
    if (this.waveClock < 34.5) this.flyby.keepReady();
    this.flyby.update(dt);
    if (this.eagle.active && this.outro.on) this.eagle.reset(); // (the stage is over: it has gone)
    if (this.eagle.active) {
      this.eagle.update(dt);
      // the 3 minutes before another capsule count from the moment it has flown off
      this.eagleReadyAt = this.time + 180;
    }
    else this.eagle.preload();
    this.updateMid(dt);
    this.updateBoss(dt);
    this.updateShots(dt);
    this.turns.tick(dt);
    this.updateBullets(dt);
    this.updateFx(dt);

    // the cutscene is the end: it runs until the squadron has finished talking, and the stage fades out over it
    if (this.phase === 'outro' && this.outro.ended) {
      this.phase = 'fade';
      this.phaseT = 0;
    }
    if (this.phase === 'fade') {
      this.fadeOut = clamp(this.phaseT / 1.4, 0, 1);
      if (this.phaseT > 1.6) {
        this.phase = 'intro'; // never re-enters: finish() replaces the stage
        this.hostApi.finish();
      }
    }
    void W;
    void H;
  }

  private updatePilots(dt: number): void {
    const u = this.u;
    const W = this.W;
    const H = this.H;
    const speed = 430 * u;
    for (const p of this.pilots) {
      p.invuln = Math.max(0, p.invuln - dt);
      p.shield = Math.max(0, p.shield - dt);
      const ox = p.x;
      const oy = p.y;
      if (p.state === 'enter') {
        p.t += dt;
        const n = this.pilots.length;
        const slotX = n === 1 ? 0.5 : 0.5 + (p.idx - (n - 1) / 2) * 0.16;
        const tx = W * slotX;
        const ty = H * 0.78;
        if (p.t > 0) {
          p.x += (tx - p.x) * Math.min(1, dt * 3);
          p.y += (ty - p.y) * Math.min(1, dt * 2.6);
        }
        if (p.t > 1.1 && Math.abs(p.y - ty) < 30 * u) {
          p.state = 'fly';
          p.invuln = Math.max(p.invuln, 2.2);
        }
      } else if (p.state === 'boom') {
        p.t += dt;
        if (p.t > 0.45) {
          p.state = 'wait';
          p.t = 0;
        }
      } else if (p.state === 'wait') {
        p.t += dt;
        if (p.t > 0.7) {
          this.placeForEntry(p, 0);
          p.invuln = 3;
        }
      } else {
        const mv = this.hostApi.move(p.info.slotIdx);
        let mx = mv.mx;
        let my = mv.my;
        const ml = Math.hypot(mx, my);
        if (ml > 1) {
          mx /= ml;
          my /= ml;
        }
        p.x += mx * speed * dt;
        p.y += my * speed * dt;
        if (p.idx === 0 && (this.dragX !== 0 || this.dragY !== 0)) {
          p.x += this.dragX;
          p.y += this.dragY;
        }
        p.x = clamp(p.x, 34 * u, W - 34 * u);
        p.y = clamp(p.y, 70 * u, H - 44 * u);
        if (this.combatOn() && this.phase !== 'bossEnter') this.firePilot(p, dt);
      }
      const ivx = (p.x - ox) / Math.max(dt, 1e-4);
      const ivy = (p.y - oy) / Math.max(dt, 1e-4);
      p.vx += (ivx - p.vx) * Math.min(1, dt * 10);
      p.vy += (ivy - p.vy) * Math.min(1, dt * 10);
      p.bank += (clamp(p.vx * 0.0018, -0.75, 0.75) - p.bank) * Math.min(1, dt * 8);
    }
    this.dragX = 0;
    this.dragY = 0;
    // capsules / stars magnet
    for (const c of this.caps) {
      if (!c.on) continue;
      c.t += dt;
      const near = this.nearestPilot(c.x, c.y);
      if (near && near.state === 'fly') {
        const dx = near.x - c.x;
        const dy = near.y - c.y;
        const d = Math.hypot(dx, dy);
        if (d < 150 * u) {
          c.vx += (dx / d) * 900 * u * dt;
          c.vy += (dy / d) * 900 * u * dt;
        }
        if (d < 36 * u) {
          c.on = false;
          this.grab(near, c.kind);
          continue;
        }
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < 30 * u || c.x > W - 30 * u) c.vx = -c.vx;
      c.vx *= 1 - Math.min(1, dt * 0.4);
      c.vy += (55 * u - c.vy) * Math.min(1, dt * 0.8);
      if (c.y > H + 40 * u) c.on = false;
    }
  }

  private grab(p: Pilot, kind: CapKind): void {
    this.hostApi.sound.playPowerUp();
    p.info.p.score += 1000;
    if (kind === 'E') {
      this.eagleOwner = p.idx;
      this.eagle.summon();
      this.eagleReadyAt = this.time + EAGLE_DURATION + 180;
      for (const c of this.caps) if (c.on && c.kind === 'E') c.on = false;
      this.sparkBurst(p.x, p.y, 22, '#facc15', 260);
      return;
    }
    if (kind === 'P') {
      if (p.laser > 0) p.laser = 0;
      else if (p.spread >= 4) p.info.p.score += 5000;
      else p.spread++;
    } else if (kind === 'L') {
      p.laser = Math.min(3, p.laser + 1);
    } else if (kind === 'M') {
      if (p.missiles >= 3) p.info.p.score += 5000;
      else p.missiles++;
    } else {
      p.bombs = Math.min(5, p.bombs + 1);
      p.shield = 5;
    }
    this.sparkBurst(p.x, p.y, 16, { P: '#fb923c', L: '#22d3ee', M: '#a3e635', B: '#f472b6', E: '#facc15' }[kind], 220);
  }

  private updateEnemies(dt: number): void {
    const u = this.u;
    const W = this.W;
    const H = this.H;
    const d = this.diff;
    for (const e of this.enemies) {
      if (!e.on) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      const firing = e.y > H * 0.04 && e.y < H * 0.7 && this.combatOn();
      switch (e.type) {
        case 'drone': {
          if (e.path === 1) {
            e.y += e.vy * dt;
            const nx = e.sx + Math.sin(e.t * 2.2 + e.b) * e.a;
            e.vx = (nx - e.x) / Math.max(dt, 1e-4);
            e.x = nx;
          } else {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
          }
          e.ang = Math.atan2(e.vy, e.vx);
          e.fireT -= dt;
          if (e.fireT <= 0 && firing) {
            e.fireT = (2.8 - 0.8 * d + R() * 1.0) * FIRE_REST;
            const aim = this.aimAt(e.x, e.y);
            if (d > 0.4 && R() < 0.5) {
              this.bullet(e.x - 7 * u, e.y, aim, 190 + 60 * d, 0, 6); // twin bolts
              this.bullet(e.x + 7 * u, e.y, aim, 190 + 60 * d, 0, 6);
            } else this.bullet(e.x, e.y, aim, 185 + 60 * d, 0, 6);
          }
          if (e.y > H + 60 * u) e.on = false;
          break;
        }
        case 'interceptor': {
          if (e.t < 1.0) {
            const dx = e.sx - e.x;
            const dy = e.sy - e.y;
            const k = Math.min(1, dt * 3.2);
            e.vx += (dx * 2.6 - e.vx) * k;
            e.vy += (dy * 2.6 - e.vy) * k;
          } else if (e.t < 1.45) {
            e.vx *= 1 - Math.min(1, dt * 5);
            e.vy *= 1 - Math.min(1, dt * 5);
            if (e.fireT2 > 0 && this.turns.take()) {
              e.fireT2 = 0;
              const aim = this.aimAt(e.x, e.y);
              const fire = () => e.on && this.fan(e.x, e.y, 3, 0.42, 225 + 50 * d, 3, aim, 6);
              fire();
              this.later(0.14, fire); // rapid double burst down the same lines: the gaps stay open
            }
          } else {
            e.vx += (-e.side * 420 * u - e.vx) * Math.min(1, dt * 2);
            e.vy += (-160 * u - e.vy) * Math.min(1, dt * 2);
          }
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (Math.hypot(e.vx, e.vy) > 20) e.ang = Math.atan2(e.vy, e.vx);
          if (e.t > 2 && (e.x < -80 * u || e.x > W + 80 * u || e.y < -80 * u)) e.on = false;
          break;
        }
        case 'gunship': {
          const hold = 7.5;
          if (e.t < 1.6) {
            const k = e.t / 1.6;
            e.y = -90 * u + (e.sy + 90 * u) * (1 - (1 - k) ** 3);
          } else if (e.t < 1.6 + hold) {
            e.x += Math.sin(e.t * 0.8) * 30 * u * dt;
            e.fireT -= dt;
            e.fireT2 -= dt;
            if (e.fireT <= 0 && firing && this.turns.take()) {
              e.fireT = (1.35 - 0.45 * d) * FIRE_REST;
              e.a += 0.23;
              // dense fan curtain sweeping down from the twin hulls (offset each volley so the gaps move)
              const n = 9 + Math.round(6 * d);
              this.fan(e.x, e.y + 14 * u, n, 1.5, 150 + 40 * d, 4, Math.PI / 2 + Math.sin(e.a) * 0.18, 6);
            }
            if (e.fireT2 <= 0 && firing && this.turns.take()) {
              e.fireT2 = 2 * FIRE_REST;
              this.fan(e.x, e.y, 3, 0.35, 250 + 60 * d, 2, undefined, 7);
            }
          } else {
            e.y += 70 * u * dt;
            e.fireT -= dt;
            if (e.fireT <= 0 && firing) {
              e.fireT = 1.1;
              this.ring(e.x, e.y, 10, 150, 4, e.a, 6);
            }
          }
          if (e.y > H + 120 * u) e.on = false;
          break;
        }
        case 'carrier': {
          if (e.done) {
            e.y -= 160 * u * dt;
            if (e.y < -200 * u) e.on = false;
            break;
          }
          if (e.t < 2.6) {
            const k = e.t / 2.6;
            e.y = -160 * u + (e.sy + 160 * u) * (1 - (1 - k) ** 3);
          } else if (e.t < 24) {
            e.x = W / 2 + Math.sin((e.t - 2.6) * 0.5) * W * 0.22;
            e.ang += dt * 0.9; // the command saucer turns slowly on its axis
            const cyc = (e.t - 2.6) % 6;
            e.fireT -= dt;
            if (cyc < 3) {
              if (e.fireT <= 0) {
                e.fireT = 0.3;
                e.a += 0.44;
                for (let k = 0; k < 2; k++) this.bullet(e.x, e.y, e.a + k * Math.PI, 160 + 30 * d, 1, 6);
              }
            } else if (cyc > 3.6 && e.fireT <= 0 && this.turns.take()) {
              e.fireT = 1.2;
              // concentric geometric rings: an inner fast ring inside a slower offset one
              const off = R() * TAU;
              this.ring(e.x, e.y, 24, 150 + 40 * d, 0, off, 6);
              this.ring(e.x, e.y, 16, 105 + 30 * d, 4, off + Math.PI / 16, 6);
            }
            e.fireT2 -= dt;
            if (e.fireT2 <= 0) {
              e.fireT2 = 3.5;
              for (const sd of [-1, 1]) {
                const dr = this.spawnEnemy('drone', e.x + sd * e.r * 0.8, e.y);
                if (dr) {
                  dr.path = 2;
                  dr.vx = sd * 120 * u;
                  dr.vy = 160 * u;
                }
              }
            }
          } else {
            e.y -= 90 * u * dt;
            if (e.y < -200 * u) e.on = false;
          }
          break;
        }
      }
      // body contact
      for (const p of this.pilots) {
        if (!e.on || p.state !== 'fly' || p.invuln > 0 || (p.x - e.x) ** 2 + (p.y - e.y) ** 2 > (e.r * 2.6 + 60 * u) ** 2) continue;
        if (shapesTouch(this.enemyShape(e), jetShape('top', p, u))) this.hitPilot(p);
      }
    }
  }

  private updateShots(dt: number): void {
    const u = this.u;
    const W = this.W;
    const H = this.H;
    const pd = planeDepth(W, H);
    const mid = this.mid;
    const midHit = mid.on && mid.frame && this.midInPlane() && mid.mode !== 'die';
    const midR = mid.frame ? mid.frame.spanPx * 0.22 : 0;
    const midShape = midHit ? this.midShape() : [];
    /** (the round core as before, and now the wings and tails that stick out of it) */
    const hitsEnemy = (e: Enemy, x: number, y: number) => {
      const d = (x - e.x) ** 2 + (y - e.y) ** 2;
      return d < (e.r + 6 * u) ** 2 || (d < (e.r * 2.6) ** 2 && dotTouches(this.enemyShape(e), x, y, 5 * u));
    };
    const b = this.boss;
    const bossHit = b.on && b.mode === 'fight';
    // the hull as drawn: seen from ~62 deg above the disc is nearly round (0.88 as tall as wide); the old flat
    // 0.36 x 0.2 ellipse let shots pass straight through the visible rim
    const bossR = b.w * 0.46;
    if (bossHit)
      for (const p of this.pilots) {
        if (p.state !== 'fly' || p.invuln > 0) continue;
        if (shapeDots(jetShape('top', p, u)).some((d) => (d.x - b.x) ** 2 + ((d.y - b.y) * 1.15) ** 2 < (bossR * 0.92 + d.r) ** 2)) this.hitPilot(p);
      }
    for (const s of this.shots) {
      if (!s.on) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y < -30 || s.x < -30 || s.x > W + 30) {
        s.on = false;
        continue;
      }
      for (const e of this.enemies) {
        if (!e.on || e.y < -e.r) continue;
        if (hitsEnemy(e, s.x, s.y)) {
          this.damageEnemy(e, s.dmg, s.owner);
          s.on = false;
          this.sparkBurst(s.x, s.y, 2, '#fde68a', 140);
          break;
        }
      }
      if (!s.on) continue;
      if (midHit && mid.frame && ((s.x - mid.frame.bodyX) ** 2 + (s.y - mid.frame.bodyY) ** 2 < midR * midR || dotTouches(midShape, s.x, s.y, 5 * u))) {
        this.damageMid(s.dmg, s.owner);
        s.on = false;
        this.sparkBurst(s.x, s.y, 2, '#fdba74', 140);
        continue;
      }
      if (bossHit && (s.x - b.x) ** 2 + ((s.y - b.y) * 1.15) ** 2 < bossR * bossR) {
        this.damageBoss(s.dmg, s.owner);
        s.on = false;
        this.sparkBurst(s.x, s.y, 2, '#67e8f9', 140);
      }
    }
    // homing missiles
    for (const m of this.missiles) {
      if (!m.on) continue;
      m.life += dt;
      let tx = m.x;
      let ty = -100;
      let best = Infinity;
      for (const e of this.enemies) {
        if (!e.on || e.y < 0) continue;
        const dd = (e.x - m.x) ** 2 + (e.y - m.y) ** 2;
        if (dd < best) {
          best = dd;
          tx = e.x;
          ty = e.y;
        }
      }
      if (bossHit) {
        const dd = (b.x - m.x) ** 2 + (b.y - m.y) ** 2;
        if (dd < best) {
          best = dd;
          tx = b.x;
          ty = b.y;
        }
      }
      if (midHit && mid.frame) {
        const dd = (mid.frame.bodyX - m.x) ** 2 + (mid.frame.bodyY - m.y) ** 2;
        if (dd < best) {
          tx = mid.frame.bodyX;
          ty = mid.frame.bodyY;
        }
      }
      const spd = 560 * u;
      const want = Math.atan2(ty - m.y, tx - m.x);
      let cur = Math.atan2(m.vy, m.vx);
      let dh = want - cur;
      while (dh > Math.PI) dh -= TAU;
      while (dh < -Math.PI) dh += TAU;
      cur += clamp(dh, -7 * dt, 7 * dt);
      const v = Math.min(spd, Math.hypot(m.vx, m.vy) + 900 * u * dt);
      m.vx = Math.cos(cur) * v;
      m.vy = Math.sin(cur) * v;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life > 2.6 || m.y < -40 || m.y > H + 40 || m.x < -40 || m.x > W + 40) {
        m.on = false;
        continue;
      }
      for (const e of this.enemies) {
        if (e.on && hitsEnemy(e, m.x, m.y)) {
          this.damageEnemy(e, 4, m.owner);
          this.boom(m.x, m.y, 40 * u, 0, 0.35);
          m.on = false;
          break;
        }
      }
      if (!m.on) continue;
      if (midHit && mid.frame && (m.x - mid.frame.bodyX) ** 2 + (m.y - mid.frame.bodyY) ** 2 < midR * midR) {
        this.damageMid(4, m.owner);
        this.boom(m.x, m.y, 40 * u, 0, 0.35);
        m.on = false;
        continue;
      }
      if (bossHit && (m.x - b.x) ** 2 + ((m.y - b.y) * 1.15) ** 2 < bossR * bossR) {
        this.damageBoss(4, m.owner);
        this.boom(m.x, m.y, 40 * u, 0, 0.35);
        m.on = false;
      }
    }
    // plasma lasers: pierce everything in the column
    for (const p of this.pilots) {
      p.laserHitY = 0;
      if (p.laser === 0 || p.state !== 'fly' || !this.combatOn() || this.phase === 'bossEnter') continue;
      const hw = this.laserWidth(p) / 2;
      const dps = 26 + 16 * p.laser;
      for (const e of this.enemies) {
        if (!e.on || e.y > p.y || e.y < -e.r) continue;
        if (Math.abs(e.x - p.x) < e.r + hw) {
          this.damageEnemy(e, dps * dt, p.idx);
          if (R() < dt * 20) this.sparkBurst(e.x + (R() - 0.5) * hw * 2, e.y + e.r * 0.5, 2, '#a5f3fc', 160);
        }
      }
      if (midHit && mid.frame && mid.frame.bodyY < p.y && Math.abs(mid.frame.bodyX - p.x) < midR + hw) this.damageMid(dps * dt, p.idx);
      if (bossHit && b.y < p.y && Math.abs(b.x - p.x) < bossR + hw) {
        this.damageBoss(dps * dt, p.idx);
        if (R() < dt * 20) this.sparkBurst(p.x, b.y + b.w * 0.12, 3, '#a5f3fc', 160);
      }
    }
    void pd;
  }

  private updateBullets(dt: number): void {
    const u = this.u;
    const W = this.W;
    const H = this.H;
    let live = 0;
    // (a raised shield is the ring you see)
    const jets = this.pilots.filter((p) => p.state === 'fly').map((p) => ({ p, shape: p.shield > 0 ? ([[p.x, p.y, p.x, p.y, 56 * u]] as HitCapsule[]) : jetShape('top', p, u) }));
    for (const b of this.bullets) {
      if (!b.on) continue;
      live++;
      b.vx += b.ax * dt;
      b.vy += b.ay * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life += dt;
      if (b.x < -40 || b.x > W + 40 || b.y < -60 || b.y > H + 40) {
        b.on = false;
        continue;
      }
      for (const { p, shape } of jets) {
        if (p.state !== 'fly') continue;
        const near = 70 * u + b.r * 4 + Math.hypot(b.vx, b.vy) * dt;
        if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 > near * near) continue;
        const bs = b.c === FEATHER ? featherShape(b.x, b.y, Math.atan2(b.vy, b.vx), b.r * 7) : bulletShape(b, dt);
        if (shapesTouch([bs], shape)) {
          if (p.shield > 0 || p.invuln > 0) {
            if (p.shield > 0) {
              b.on = false;
              this.star(b.x, b.y, 50);
            }
            continue;
          }
          b.on = false;
          this.hitPilot(p);
          break;
        }
      }
    }
    this.liveBullets = live;
    this.updatePlumes(dt);
  }

  private updateFx(dt: number): void {
    const u = this.u;
    for (const s of this.stars) {
      if (!s.on) continue;
      s.t += dt;
      if (s.t < 0.35) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 200 * u * dt;
        continue;
      }
      const p = this.nearestPilot(s.x, s.y);
      if (!p) {
        s.on = false;
        continue;
      }
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const d = Math.hypot(dx, dy) || 1;
      const v = Math.min(1600, 300 + s.t * 1100) * u;
      s.x += (dx / d) * v * dt;
      s.y += (dy / d) * v * dt;
      if (d < 24 * u) {
        s.on = false;
        p.info.p.score += s.val;
        this.hostApi.sound.playStarPickup();
      }
    }
    for (const b of this.booms) {
      if (!b.on) continue;
      b.t += dt;
      if (b.t >= b.dur) b.on = false;
    }
    for (const s of this.sparks) {
      if (!s.on) continue;
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - Math.min(1, dt * 3);
      s.vy *= 1 - Math.min(1, dt * 3);
      if (s.life <= 0) s.on = false;
    }
  }

  // ------------------------------------------------------------ render
  render(ctx: CanvasRenderingContext2D): void {
    this.ctx = ctx;
    this.view();
    if (this.loader) {
      this.loader.draw(ctx, this.W, this.H);
      return;
    }
    const W = this.W;
    const H = this.H;
    const u = this.u;
    ctx.save();
    if (this.shake > 0) ctx.translate((R() - 0.5) * this.shake, (R() - 0.5) * this.shake);
    this.cine.apply(ctx, W, H); // boss-intro camera (identity in gameplay)
    this.drawBackground(ctx);
    const pd = planeDepth(W, H);
    const m = this.mid;
    let midFrame: VultureFrame | null = null;
    if (m.on) {
      // the body rises a touch on every downstroke
      const flap = this.midMix.clip === 'Flying' || this.midMix.clip === 'Fly_Up' ? -Math.cos((this.midMix.time / clipLength(this.midMix.clip)) * TAU) * 0.14 : 0;
      midFrame = renderVulture(W, H, {
        x: m.x, y: m.y + flap, depth: m.depth, heading: m.heading, pitch: m.pitch, roll: m.roll + m.spin, mix: this.midMix,
        hurt: m.hurt > 0 && Math.floor(this.time * 16) % 2 === 0 ? 1 : 0, // flickers, so a steady laser doesn't paint him solid red
      });
      m.frame = midFrame;
    }
    const far = m.depth >= pd && m.mode !== 'feast';
    if (midFrame && far) this.drawMid(ctx, midFrame, pd);
    this.drawGroundFog(ctx);
    if (!this.outro.on) this.flyby.draw(ctx, W, H, { dx: 170 * u, dy: 84 * u });
    this.squadFrame = this.squad.render(W, H, this.enemies, { dx: 128 * u, dy: 62 * u, k: 0.66 });
    this.drawGroundShadows(ctx, midFrame, pd); // over the haze: under it they washed out to nothing
    this.drawEnemies(ctx);
    this.drawBoss(ctx);
    // feasting he sits on the wreck, under the jets' shots and the bullets
    this.drawWreck(ctx);
    if (midFrame && m.mode === 'feast') this.drawMid(ctx, midFrame, pd);
    this.drawCapsules(ctx);
    this.drawShots(ctx);
    if (!this.show.on || this.show.released) this.drawPilots(ctx); // the showcase renders the squadron itself
    this.eagle.draw(ctx);
    this.drawCloudLayer(ctx);
    this.drawPlumes(ctx);
    this.drawBullets(ctx);
    this.drawStarsAndFx(ctx);
    if (midFrame && !far && m.mode !== 'feast') this.drawMid(ctx, midFrame, pd);
    if (m.on && (m.mode === 'diveWarn' || m.mode === 'dive')) this.drawReticle(ctx, m.aimSX, m.aimSY, m.t);
    ctx.restore();
    this.cine.drawBars(ctx, W, H);
    if (this.show.on) {
      this.syncHandoff();
      this.show.draw(ctx, W, H, u, this.time);
    }
    if (this.outro.on) this.outro.draw(ctx, W, H, this.pilots.length, this.time);
    this.drawDock(ctx);
    if ((!this.show.on || this.show.released) && !this.outro.on) this.drawHud(ctx);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, this.flash)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if ((this.phase === 'intro' && (!this.show.on || this.show.released)) || (this.phase === 'flight' && this.phaseT < 1.2 && this.time < 6)) this.drawTitle(ctx);
    const fade = Math.max(this.fadeIn, this.fadeOut);
    if (fade > 0) {
      ctx.fillStyle = this.fadeOut > 0 ? `rgba(255,255,255,${fade})` : `rgba(0,0,0,${fade})`;
      ctx.fillRect(0, 0, W, this.fullH);
    }
    void u;
  }

  private drawBackground(ctx: CanvasRenderingContext2D): void {
    const W = this.W;
    const H = this.H;
    const bg = img(ASSETS.bg);
    if (!ready(bg)) {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    const s = W / bg.naturalWidth;
    const th = bg.naturalHeight * s;
    // mirrored tiling = seamless loop: odd tiles are drawn flipped vertically
    const off = this.scroll % (th * 2);
    let y = off - th * 2;
    let idx = 0;
    while (y < H) {
      const flip = idx % 2 === 1;
      if (y + th > 0) {
        if (flip) {
          ctx.save();
          ctx.translate(0, y + th);
          ctx.scale(1, -1);
          ctx.drawImage(bg, 0, 0, W, th);
          ctx.restore();
        } else ctx.drawImage(bg, 0, y, W, th);
      }
      y += th;
      idx++;
    }
  }

  /**
   * Low ground haze drifting over the jungle, under the jets' altitude: anything diving deep (Chovar ko Giddha)
   * fades into it. One small cached noise-blob texture (1/4 res, seamless), stretched over the screen twice with
   * different drifts: a handful of drawImage calls a frame.
   */
  private fogTex: HTMLCanvasElement | null = null;
  private drawGroundFog(ctx: CanvasRenderingContext2D): void {
    const W = this.W;
    const H = this.H;
    if (!this.fogTex) {
      const c = document.createElement('canvas');
      const tw = 256;
      const th = 256;
      c.width = tw;
      c.height = th;
      const g = c.getContext('2d');
      if (g) {
        let seed = 17;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 46; i++) {
          const x = rnd() * tw;
          const y = rnd() * th;
          const r = 22 + rnd() * 48;
          const a = 0.12 + rnd() * 0.2;
          // wrap so the tile repeats seamlessly in both directions
          for (const ox of [-tw, 0, tw]) {
            for (const oy of [-th, 0, th]) {
              const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
              gr.addColorStop(0, `rgba(226,240,232,${a})`);
              gr.addColorStop(1, 'rgba(226,240,232,0)');
              g.fillStyle = gr;
              g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
            }
          }
        }
      }
      this.fogTex = c;
    }
    const tex = this.fogTex;
    const sz = Math.max(W, H) * 0.9; // one tile spans most of the screen
    ctx.save();
    for (let layer = 0; layer < 2; layer++) {
      const sp = layer === 0 ? 0.55 : 0.85;
      const offY = ((this.scroll * sp) % sz + sz) % sz;
      const offX = ((Math.sin(this.time * (layer ? 0.11 : 0.07) + layer * 2) * W * 0.3) % sz + sz) % sz;
      ctx.globalAlpha = layer === 0 ? 0.55 : 0.4;
      for (let y = offY - sz; y < H; y += sz) {
        for (let x = -offX; x < W; x += sz) ctx.drawImage(tex, x, y, sz, sz);
      }
    }
    ctx.restore();
  }

  private drawCloudLayer(ctx: CanvasRenderingContext2D): void {
    const cl = img(ASSETS.clouds);
    if (!ready(cl)) return;
    const W = this.W;
    const H = this.H;
    const s = (W / cl.naturalWidth) * 1.15;
    const tw = cl.naturalWidth * s;
    const th = cl.naturalHeight * s;
    const off = this.cloudScroll % (th * 2);
    ctx.save();
    ctx.globalAlpha = 0.42;
    let y = off - th * 2;
    let idx = 0;
    const x0 = (W - tw) / 2 + Math.sin(this.time * 0.15) * W * 0.05;
    while (y < H) {
      if (y + th > 0) {
        ctx.save();
        // mirrored horizontally too, so the drifting banks never line up with the clouds baked into the terrain
        ctx.translate(x0 + tw, idx % 2 ? y + th : y);
        ctx.scale(-1, idx % 2 ? -1 : 1);
        ctx.drawImage(cl, 0, 0, tw, th);
        ctx.restore();
      }
      y += th;
      idx++;
    }
    ctx.restore();
  }

  /**
   * Stencil shadows on the jungle far below: every jet, enemy craft, the alien ship and Chovar ko Giddha cast their
   * true silhouette, offset right and a little down along the low sun (so even jets at the bottom edge keep theirs on screen), shrunk by the drop to the terrain.
   */
  private drawGroundShadows(ctx: CanvasRenderingContext2D, midFrame: VultureFrame | null, pd: number): void {
    const u = this.u;
    const dx = 128 * u;
    const dy = 62 * u;
    const K = 0.66;
    const A = 0.5;
    const m = this.mid;
    if (midFrame && m.on) {
      const terrain = pd * 6;
      const near = clamp(m.depth / terrain, 0, 1); // 1 = skimming the canopy: the shadow tucks in under him
      this.midShadow.capture(midFrame.canvas, 0, 0, midFrame.srcW, midFrame.srcH, this.W, this.H);
      const mp = vultureProject(m.x, m.y, m.depth, this.W, this.H);
      const k = K + (1 - K) * near;
      const ox = mp.sx + dx * 1.4 * (1 - near);
      const oy = mp.sy + dy * 1.4 * (1 - near);
      const sink = clamp((m.depth - pd * 1.15) / (pd * 2.6), 0, 1);
      this.midShadow.draw(ctx, ox + (this.W / 2 - mp.sx) * k, oy + (this.H / 2 - mp.sy) * k, k, A * (1 - 0.6 * sink));
    }
    if (this.enemyShadows.length === 0 && this.enemyFrames.length) {
      this.enemyShadows = this.enemyFrames.map((f) => {
        const sh = new Silhouette(0.3);
        sh.capture(f, 0, 0, f.width, f.height, f.width, f.height);
        return sh;
      });
    }
    if (this.enemyShadows.length) {
      this.squadFrame?.shadows(ctx, A);
      for (const e of this.enemies) {
        if (!e.on || (e.kind && this.squadFrame)) continue;
        const fi = ENEMY_FRAME[e.type];
        const sh = this.enemyShadows[fi];
        const spr = this.enemyFrames[fi];
        if (!sh || !spr) continue;
        const k = ((e.r * ENEMY_DRAW_K[e.type]) / spr.width) * K;
        const rot = e.type === 'carrier' ? e.ang : clamp(-e.vx * 0.0015, -0.22, 0.22);
        sh.draw(ctx, e.x + dx, e.y + dy, k, A, rot);
      }
    }
    const b = this.boss;
    if (b.on && this.bossShadowOn && (b.mode !== 'retreat' || b.scale <= 1.02)) {
      this.bossShadow.draw(ctx, b.x + dx * 1.9, b.y + dy * 1.9, K, A * 0.85);
    }
    for (const p of this.pilots) {
      if (!this.pilotShadowOn[p.idx] || p.state === 'wait' || p.state === 'boom') continue;
      this.pilotShadows[p.idx]?.draw(ctx, p.x + dx, p.y + dy, K, A);
    }
  }

  private drawMid(ctx: CanvasRenderingContext2D, f: VultureFrame, pd: number): void {
    const m = this.mid;
    ctx.save();
    // diving below the jets he melts into the ground haze (the 3D fog tints him, this fades him out)
    const sink = clamp((m.depth - pd * 1.15) / (pd * 2.6), 0, 1);
    if (sink > 0) ctx.globalAlpha = 1 - 0.82 * sink * sink * (3 - 2 * sink);
    // at full speed he drags a blur behind him
    if (m.mode === 'dive' || m.mode === 'strafe' || (m.mode === 'diveWarn' && m.t > 0.3)) {
      const a = ctx.globalAlpha;
      for (let k = 3; k >= 1; k--) {
        const q = vultureProject(m.x - m.vx * 0.022 * k, m.y - m.vy * 0.022 * k, Math.max(pd * 0.2, m.depth - m.vd * 0.022 * k), this.W, this.H);
        const p = vultureProject(m.x, m.y, m.depth, this.W, this.H);
        const z = q.pxPerUnit / p.pxPerUnit;
        ctx.globalAlpha = a * (0.26 - k * 0.06);
        ctx.drawImage(f.canvas, 0, 0, f.srcW, f.srcH, q.sx - p.sx * z, q.sy - p.sy * z, this.W * z, this.H * z);
      }
      ctx.globalAlpha = a;
    }
    ctx.drawImage(f.canvas, 0, 0, f.srcW, f.srcH, 0, 0, this.W, this.H);
    ctx.restore();
  }

  /** a feather, quill to the left: `sharp` = the glowing-edged ones that cut, else a plain loose one */
  private mkFeather(sharp: boolean): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 32;
    const g = c.getContext('2d');
    if (!g) return c;
    const vane = () => {
      g.beginPath();
      g.moveTo(16, 16);
      g.quadraticCurveTo(44, 3, 90, 15);
      g.quadraticCurveTo(48, 31, 16, 16);
      g.closePath();
    };
    if (sharp) {
      g.shadowColor = '#ff8a1f';
      g.shadowBlur = 9;
      g.fillStyle = '#ffb45a';
      vane();
      g.fill();
      g.fill();
      g.shadowBlur = 0;
      g.lineWidth = 3;
      g.strokeStyle = '#fff3cf';
      vane();
      g.stroke();
    }
    const gr = g.createLinearGradient(16, 0, 90, 0);
    gr.addColorStop(0, '#8b6a48');
    gr.addColorStop(0.55, '#4c3626');
    gr.addColorStop(1, '#1d1512');
    g.fillStyle = gr;
    vane();
    g.fill();
    g.strokeStyle = sharp ? '#ffe0a3' : '#c9ad87';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(5, 17);
    g.quadraticCurveTo(48, 14, 86, 15.5);
    g.stroke();
    return c;
  }

  private drawFeather(ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number, a: number, len: number): void {
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.save();
    ctx.transform(c, s, -s, c, x, y);
    ctx.drawImage(spr, -len * 0.55, -len / 6, len, len / 3);
    ctx.restore();
  }

  /** loose feathers and the wind off his wings */
  private drawPlumes(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    ctx.save();
    ctx.lineCap = 'round';
    for (const g of this.gusts) {
      if (!g.on) continue;
      const k = g.t / 0.75;
      for (let i = 0; i < 3; i++) {
        const r = (90 + k * 620 - i * 46) * u;
        if (r < 40 * u) continue;
        ctx.strokeStyle = `rgba(235, 245, 255, ${(0.3 * (1 - k) * (1 - i * 0.25)).toFixed(3)})`;
        ctx.lineWidth = (12 - i * 3) * u * (1 - k * 0.6);
        ctx.beginPath();
        ctx.arc(g.x, g.y, r, g.ang - 0.75 + i * 0.12, g.ang + 0.75 - i * 0.12);
        ctx.stroke();
      }
    }
    if (this.plumeSprite) {
      for (const p of this.plumes) {
        if (!p.on) continue;
        ctx.globalAlpha = 0.75 * Math.min(1, (p.life - p.t) * 2);
        // turning over as it falls: it narrows and widens
        this.drawFeather(ctx, this.plumeSprite, p.x, p.y, p.a, 40 * u * p.k * (0.55 + 0.45 * Math.abs(Math.cos(p.t * 3 + p.k * 5))));
      }
    }
    ctx.restore();
  }

  /** the alien wreck he feasts on: the saucer-carrier, dark and tilted, burning */
  private drawWreck(ctx: CanvasRenderingContext2D): void {
    const k = this.wreck;
    const spr = this.enemyFrames[ENEMY_FRAME.carrier];
    if (!k.on || !spr) return;
    const u = this.u;
    const w = 330 * u;
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.scale(1, 0.6);
    ctx.rotate(k.rot);
    ctx.drawImage(spr, -w / 2, (-w / 2) * (spr.height / spr.width), w, w * (spr.height / spr.width));
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.9;
      const f = 0.5 + 0.5 * Math.sin(this.time * (9 + i) + i * 2);
      const s = (34 + 22 * f) * u;
      ctx.globalAlpha = 0.35 + 0.3 * f;
      ctx.drawImage(this.orbs[5], k.x + Math.cos(a) * 110 * u - s / 2, k.y + Math.sin(a) * 52 * u - s / 2 - 8 * u, s, s);
    }
    ctx.restore();
  }

  private drawReticle(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    const u = this.u;
    const r = (70 - t * 26) * u;
    ctx.save();
    ctx.strokeStyle = Math.floor(t * 12) % 2 ? '#ff3b3b' : '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(18 * u, r), 0, TAU);
    ctx.stroke();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + t * 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3);
      ctx.lineTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7);
      ctx.stroke();
    }
    ctx.font = `${Math.round(10 * u)}px "Press Start 2P", monospace`;
    ctx.fillStyle = '#ff3b3b';
    ctx.textAlign = 'center';
    ctx.fillText('INCOMING!', x, y - r - 10 * u);
    ctx.restore();
  }

  /** this frame's 3D aircraft (null: no 3D, the old sprites stand in) */
  private squadFrame: ReturnType<EnemySquad['render']> = null;
  private drawEnemies(ctx: CanvasRenderingContext2D): void {
    const have3d = this.squadFrame !== null;
    if (!this.buildEnemySprites()) return;
    if (this.squadFrame) {
      this.squad.drawSmoke(ctx);
      this.squadFrame.draw(ctx);
    }
    const u = this.u;
    const fl = this.flameSprite;
    for (const e of this.enemies) {
      if (!e.on) continue;
      const spr = this.enemyFrames[ENEMY_FRAME[e.type]];
      // display width from the class size; height keeps the sprite's aspect
      const dw = e.r * ENEMY_DRAW_K[e.type];
      const as3d = have3d && e.kind !== null;
      const dh = dw * (spr.height / spr.width);
      // nose-down sprites bank into their sideways drift; the carrier turns slowly on its axis
      const rot = e.type === 'carrier' ? e.ang : clamp(-e.vx * 0.0015, -0.22, 0.22);
      if (!as3d) {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(rot);
        // engine thruster glow trailing above (behind) the hull
        if (fl && e.type !== 'carrier') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.55 + 0.25 * Math.sin(this.time * 40 + e.sx);
          const fw = dw * (e.type === 'gunship' ? 0.16 : 0.12);
          const flen = dh * (0.42 + 0.08 * Math.sin(this.time * 33 + e.sy));
          ctx.scale(1, -1);
          ctx.drawImage(fl, -fw / 2, dh * 0.38, fw, flen);
          ctx.restore();
        }
        ctx.drawImage(spr, -dw / 2, -dh / 2, dw, dh);
        if (e.flash > 0) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.55;
          ctx.drawImage(spr, -dw / 2, -dh / 2, dw, dh);
        }
        ctx.restore();
      }
      if ((e.type === 'gunship' || e.type === 'carrier') && e.hp < e.max) {
        const w = e.r * 1.6;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(e.x - w / 2, e.y - e.r - 12 * u, w, 4 * u);
        ctx.fillStyle = '#f87171';
        ctx.fillRect(e.x - w / 2, e.y - e.r - 12 * u, w * clamp(e.hp / e.max, 0, 1), 4 * u);
      }
    }
  }

  /** 2D Alienship for when the phone's GPU dropped the 3D one (never a black disc / an invisible target) */
  private drawBossFallback(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
    const r = w * 0.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.88);
    const hull = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    hull.addColorStop(0, '#e2e8f0');
    hull.addColorStop(0.45, '#94a3b8');
    hull.addColorStop(0.85, '#475569');
    hull.addColorStop(1, '#1e293b');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.6)';
    ctx.lineWidth = Math.max(1, r * 0.02);
    for (const k of [0.62, 0.8]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * k, 0, TAU);
      ctx.stroke();
    }
    // rim lights, spinning
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + this.time * 0.9;
      const on = (i + Math.floor(this.time * 6)) % 3 === 0;
      ctx.fillStyle = on ? (this.boss.flash > 0 ? '#ffffff' : '#67e8f9') : 'rgba(103,232,249,0.35)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, r * 0.045, 0, TAU);
      ctx.fill();
    }
    const dome = ctx.createRadialGradient(-r * 0.08, -r * 0.1, 0, 0, 0, r * 0.34);
    dome.addColorStop(0, '#cffafe');
    dome.addColorStop(0.6, '#22d3ee');
    dome.addColorStop(1, '#0e7490');
    ctx.fillStyle = dome;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.32, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawBoss(ctx: CanvasRenderingContext2D): void {
    const b = this.boss;
    if (!b.on) return;
    const W = this.W;
    const H = this.H;
    if (b.mode !== 'retreat' || b.scale <= 1.02) {
      // engine glow under the hull
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.w * 0.6);
      g.addColorStop(0, 'rgba(103,232,249,0.35)');
      g.addColorStop(1, 'rgba(103,232,249,0)');
      ctx.fillStyle = g;
      ctx.fillRect(b.x - b.w, b.y - b.w, b.w * 2, b.w * 2);
      ctx.restore();
      // hits read through the sparks and the beam flaring (no flat overlay: the hull is seen from steeply above)
      this.bossShadowOn = !ufo3dBroken() && drawUfo3D(ctx, { key: 'shmupBoss', x: b.x, y: b.y, width: b.w, time: this.time, elevDeg: b.elev, viewH: H, beam: 0.4 + (b.flash > 0 ? 0.6 : 0), shadowOut: this.bossShadow });
      if (!this.bossShadowOn) this.drawBossFallback(ctx, b.x, b.y, b.w);
      return;
    }
    // retreat rush: render at a capped size into a buffer, then blit scaled with a radial zoom blur
    if (!this.ufoBuf) this.ufoBuf = document.createElement('canvas');
    const cap = Math.min(900, W * 0.8);
    const bw = Math.ceil(cap * 1.4);
    const bh = Math.ceil(cap * 1.45);
    if (this.ufoBuf.width !== bw || this.ufoBuf.height !== bh) {
      this.ufoBuf.width = bw;
      this.ufoBuf.height = bh;
    }
    const bc = this.ufoBuf.getContext('2d');
    if (!bc) return;
    bc.clearRect(0, 0, bw, bh);
    const want = b.w * b.scale;
    const drawW = Math.min(want, cap);
    drawUfo3D(bc, { key: 'shmupBoss', x: bw / 2, y: bh / 2, width: drawW, time: this.time, elevDeg: b.elev, viewH: bh, beam: 1 });
    const k = want / drawW;
    ctx.save();
    // engine flare blooming as it rushes the lens
    ctx.globalCompositeOperation = 'lighter';
    const fr = want * 0.5;
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, fr);
    g.addColorStop(0, `rgba(255,255,255,${0.5 * b.alpha})`);
    g.addColorStop(0.3, `rgba(103,232,249,${0.35 * b.alpha})`);
    g.addColorStop(1, 'rgba(103,232,249,0)');
    ctx.fillStyle = g;
    ctx.fillRect(b.x - fr, b.y - fr, fr * 2, fr * 2);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 3; i >= 0; i--) {
      const s = k * (1 - i * 0.07);
      ctx.globalAlpha = b.alpha * (i === 0 ? 1 : 0.22);
      ctx.drawImage(this.ufoBuf, b.x - (bw / 2) * s, b.y - (bh / 2) * s, bw * s, bh * s);
    }
    ctx.restore();
  }

  private drawCapsules(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    const colors: Record<CapKind, string> = { P: '#fb923c', L: '#22d3ee', M: '#a3e635', B: '#f472b6', E: '#facc15' };
    for (const c of this.caps) {
      if (!c.on) continue;
      const pulse = 1 + Math.sin(c.t * 8) * 0.08;
      const w = 34 * u * pulse;
      const h = 22 * u * pulse;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
      g.addColorStop(0, colors[c.kind] + 'aa');
      g.addColorStop(1, colors[c.kind] + '00');
      ctx.fillStyle = g;
      ctx.fillRect(-w, -w, w * 2, w * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#0b1020';
      ctx.strokeStyle = colors[c.kind];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = colors[c.kind];
      ctx.font = `${Math.round(12 * u)}px "Press Start 2P", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.kind, 0, 1 * u);
      ctx.restore();
    }
  }

  private drawShots(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#fde68a';
    for (const s of this.shots) {
      if (!s.on) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.vy, s.vx) + Math.PI / 2);
      ctx.fillStyle = '#fff7c2';
      ctx.fillRect(-2 * u, -9 * u, 4 * u, 18 * u);
      ctx.fillStyle = 'rgba(250,204,21,0.55)';
      ctx.fillRect(-4 * u, -11 * u, 8 * u, 22 * u);
      ctx.restore();
    }
    for (const m of this.missiles) {
      if (!m.on) continue;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(Math.atan2(m.vy, m.vx));
      ctx.fillStyle = 'rgba(163,230,53,0.5)';
      ctx.fillRect(-16 * u, -2.5 * u, 14 * u, 5 * u);
      ctx.fillStyle = '#ecfccb';
      ctx.fillRect(-4 * u, -2.5 * u, 10 * u, 5 * u);
      ctx.restore();
    }
    // lasers
    for (const p of this.pilots) {
      if (p.laser === 0 || p.state !== 'fly' || !this.combatOn() || this.phase === 'bossEnter') continue;
      const w = this.laserWidth(p) * (0.9 + 0.2 * Math.sin(this.time * 40));
      const top = 0;
      const y0 = p.y - 44 * u;
      const g = ctx.createLinearGradient(p.x - w, 0, p.x + w, 0);
      g.addColorStop(0, 'rgba(34,211,238,0)');
      g.addColorStop(0.3, 'rgba(34,211,238,0.65)');
      g.addColorStop(0.5, 'rgba(255,248,220,0.95)');
      g.addColorStop(0.7, 'rgba(250,204,21,0.65)');
      g.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - w, top, w * 2, y0 - top);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(p.x, y0, w * 0.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPilots(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    for (const p of this.pilots) {
      if (p.state === 'wait') continue;
      const blink = p.invuln > 0 && p.state === 'fly' && Math.floor(this.time * 18) % 2 === 0;
      const alpha = blink ? 0.45 : 1;
      if (p.state === 'boom') {
        this.drawJetExplosion(ctx, p);
        continue;
      }
      const size = 104 * u;
      {
        // every pilot flies the 3D jet in their own paint (P1 purple, P2 red, P3 navy, P4 emerald)
        // twin afterburner cones (behind the 3D jet)
        const fl = this.flameSprite;
        if (fl) {
          const boost = clamp(-p.vy / 300, 0, 1);
          const len = (34 + 30 * boost + Math.sin(this.time * 50) * 4) * u;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = alpha;
          for (const sd of [-1, 1]) {
            const ex = p.x + sd * 9 * u * Math.cos(p.bank);
            ctx.drawImage(fl, ex - 7 * u, p.y + size * 0.36, 14 * u, len);
          }
          ctx.restore();
        }
        const sh = this.pilotShadows[p.idx];
        this.pilotShadowOn[p.idx] = drawJet3D(ctx, p.x, p.y, size, p.bank, clamp(-p.vy * 0.0008, -0.25, 0.25), alpha, JET_PAINT[p.info.slotIdx % 4], sh);
        if (!this.pilotShadowOn[p.idx]) this.drawFallbackJet(ctx, p, alpha);
      }
      if (p.shield > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(103,232,249,${0.45 + 0.25 * Math.sin(this.time * 12)})`;
        ctx.lineWidth = 3 * u;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 58 * u, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      // player tag
      if (this.pilots.length > 1) {
        ctx.save();
        ctx.font = `${Math.round(8 * u)}px "Press Start 2P", monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = p.info.color;
        ctx.fillText(p.info.label, p.x, p.y + 66 * u);
        ctx.restore();
      }
    }
  }

  private drawFallbackJet(ctx: CanvasRenderingContext2D, p: Pilot, alpha: number): void {
    const u = this.u;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.fillStyle = p.info.color;
    ctx.beginPath();
    ctx.moveTo(0, -40 * u);
    ctx.lineTo(30 * u, 26 * u);
    ctx.lineTo(0, 14 * u);
    ctx.lineTo(-30 * u, 26 * u);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawJetExplosion(ctx: CanvasRenderingContext2D, p: Pilot): void {
    const u = this.u;
    const k = clamp(p.t / 0.45, 0, 0.999);
    const sh = p.sheet ?? img(ASSETS.jets[0]);
    if (!ready(sh)) return;
    const cw = sh.naturalWidth / 4;
    const ch = sh.naturalHeight / 2;
    // P2-4: the sheet's own 4-frame break-up; P1 (3D jet): the fireball + smoke frames
    const frame = p.sheet ? Math.floor(k * 4) : 2 + Math.floor(k * 2);
    const dh = 130 * u;
    const dw = dh * (cw / ch);
    ctx.drawImage(sh, frame * cw, ch, cw, ch, p.x - dw / 2, p.y - dh / 2, dw, dh);
  }

  private drawBullets(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bullets) {
      if (!b.on) continue;
      if (b.c === FEATHER) {
        if (this.featherSprite) this.drawFeather(ctx, this.featherSprite, b.x, b.y, Math.atan2(b.vy, b.vx), b.r * 7);
        continue;
      }
      const s = b.r * 2.6;
      ctx.drawImage(this.orbs[b.c], b.x - s / 2, b.y - s / 2, s, s);
    }
  }

  private drawStarsAndFx(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gold = this.orbs[2];
    for (const s of this.stars) {
      if (!s.on) continue;
      const tw = 7 * u * (1 + 0.3 * Math.sin(s.t * 20 + s.x));
      ctx.drawImage(gold, s.x - tw, s.y - tw, tw * 2, tw * 2);
    }
    for (const s of this.sparks) {
      if (!s.on) continue;
      ctx.globalAlpha = s.life / s.max;
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x - 1.5 * u, s.y - 1.5 * u, 3 * u, 3 * u);
    }
    ctx.restore();
    // explosions: the jet sheets' fireball / smoke-ring frames (kind 2 = shockwave ring)
    const sh = img(ASSETS.jets[0]);
    for (const b of this.booms) {
      if (!b.on) continue;
      const k = b.t / b.dur;
      if (b.kind === 2) {
        ctx.save();
        ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
        ctx.lineWidth = 6 * u * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * (0.2 + k), 0, TAU);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (b.kind === 3 && this.enemyFrames.length === 8) {
        // biomech explosion: flash -> purple burst -> fireball -> smoke ring, one frame each over 0.38 s
        const fr = this.enemyFrames[4 + Math.min(3, Math.floor(k * 4))];
        const s = b.size * (0.85 + k * 0.3);
        ctx.save();
        if (k > 0.8) ctx.globalAlpha = 1 - (k - 0.8) / 0.2;
        ctx.drawImage(fr, b.x - s / 2, b.y - s / 2, s, s);
        ctx.restore();
        continue;
      }
      if (ready(sh)) {
        const cw = sh.naturalWidth / 4;
        const ch = sh.naturalHeight / 2;
        const frame = k < 0.55 ? 2 : 3;
        const s = b.size * (0.7 + k * 0.5);
        ctx.save();
        ctx.globalAlpha = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
        ctx.drawImage(sh, frame * cw + cw * 0.06, ch + ch * 0.06, cw * 0.88, ch * 0.88, b.x - s / 2, b.y - s / 2, s, s);
        ctx.restore();
      }
    }
  }

  private drawTitle(ctx: CanvasRenderingContext2D): void {
    const W = this.W;
    const H = this.H;
    const u = this.u * this.hk;
    const t = this.time;
    const a = t < 0.4 ? t / 0.4 : t > 3.4 ? Math.max(0, 1 - (t - 3.4) / 0.8) : 1;
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(2,6,23,0.65)';
    ctx.fillRect(0, H * 0.36, W, H * 0.2);
    ctx.textAlign = 'center';
    // text shrinks to fit narrow (portrait) screens
    const fit = (txt: string, px: number, y: number, col: string) => {
      let f = Math.round(px);
      ctx.font = `${f}px "Press Start 2P", monospace`;
      while (f > 6 && ctx.measureText(txt).width > W * 0.92) {
        f--;
        ctx.font = `${f}px "Press Start 2P", monospace`;
      }
      ctx.fillStyle = col;
      ctx.fillText(txt, W / 2, y);
    };
    fit('STAGE 1-2', 13 * u, H * 0.42, '#facc15');
    fit('PURSUIT OF ANSWER', 22 * u, H * 0.48, '#ffffff');
    if (TOUCH_UI) {
      fit('AUTO-FIRE - DRAG OR STICK TO FLY', 8 * u, H * 0.525, '#7dd3fc');
      fit('SPECIAL / KICK: BOMB - PUNCH: SKIP RADIO', 8 * u, H * 0.55, '#7dd3fc');
    } else fit('AUTO-FIRE - MOVE: ARROWS / STICK / DRAG - BOMB: A / SPACE / SPECIAL - SKIP RADIO: Z', 8 * u, H * 0.53, '#7dd3fc');
    ctx.restore();
  }

  private drawHud(ctx: CanvasRenderingContext2D): void {
    const W = this.W;
    const u = this.u * this.hk;
    const fs = Math.round(8 * u);
    ctx.save();
    ctx.font = `${fs}px "Press Start 2P", monospace`;
    ctx.textBaseline = 'top';
    const colW = Math.min(250 * u, W / Math.max(1, this.pilots.length) - 8);
    this.pilots.forEach((p, i) => {
      const x = 10 + i * (colW + 6);
      const y = 8;
      ctx.fillStyle = 'rgba(2,6,23,0.6)';
      ctx.fillRect(x, y, colW, 44 * u);
      ctx.strokeStyle = p.info.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, colW, 44 * u);
      ctx.fillStyle = p.info.color;
      ctx.textAlign = 'left';
      ctx.fillText(`${p.info.label} ${FIGHTER_NAMES[p.info.fighter]}`, x + 6, y + 5 * u);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.floor(p.info.p.score)).padStart(8, '0'), x + colW - 6, y + 5 * u);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      const wpn = p.laser > 0 ? `LASER L${p.laser}` : `VULCAN ${['1', '3', '5', '7'][p.spread - 1]}W`;
      ctx.fillText(`${wpn}${p.missiles ? ` +MSL${p.missiles}` : ''}`, x + 6, y + 18 * u);
      ctx.fillStyle = '#f472b6';
      ctx.fillText(`BOMB x${p.bombs}`, x + 6, y + 31 * u);
      ctx.fillStyle = '#facc15';
      ctx.textAlign = 'right';
      ctx.fillText(`JET x${p.info.p.lives}`, x + colW - 6, y + 31 * u);
    });
    // boss / mid-boss bars, else flight progress
    // portrait: a wider bar so long boss names (CHOVAR KO GIDDHA  (OUT OF REACH)) fit over it
    const barW = this.skyTop > 0 ? Math.min(W * 0.84, 560 * u) : Math.min(W * 0.5, 560 * u);
    const bx = (W - barW) / 2;
    // portrait: below the HUD boxes (and below the radio box when it has no dock and sits up top)
    const by = this.skyTop > 0 ? (this.dockH > 0 ? 58 * u : this.H * 0.235) : 62 * u;
    const bar = (label: string, ratio: number, col: string) => {
      ctx.fillStyle = 'rgba(2,6,23,0.7)';
      ctx.fillRect(bx - 4, by - 4, barW + 8, 24 * u);
      ctx.fillStyle = '#3f0d16';
      ctx.fillRect(bx, by + 8 * u, barW, 9 * u);
      ctx.fillStyle = col;
      ctx.fillRect(bx, by + 8 * u, barW * clamp(ratio, 0, 1), 9 * u);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      let fs = Math.round(7 * u);
      ctx.font = `${fs}px "Press Start 2P", monospace`;
      // shrink the label until it fits over the bar
      while (fs > 5 && ctx.measureText(label).width > barW) ctx.font = `${--fs}px "Press Start 2P", monospace`;
      ctx.fillText(label, W / 2, by - 1);
    };
    const b = this.boss;
    if (b.on && (b.mode === 'fight' || b.mode === 'enter')) {
      bar('ALIENSHIP', b.mode === 'enter' ? clamp(b.t / 3.6, 0, 1) : b.hp / b.max, '#fb7185');
      // the 25% retreat threshold
      ctx.fillStyle = '#facc15';
      ctx.fillRect(bx + barW * 0.25 - 1, by + 6 * u, 2, 13 * u);
    } else if (this.mid.on && !this.mid.defeated) {
      bar(this.midInPlane() ? 'CHOVAR KO GIDDHA' : 'CHOVAR KO GIDDHA  (OUT OF REACH)', this.mid.hp / this.mid.max, '#fb923c');
    } else if (this.combatOn()) {
      ctx.fillStyle = 'rgba(2,6,23,0.55)';
      ctx.fillRect(bx, by + 8 * u, barW, 5 * u);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(bx, by + 8 * u, barW * clamp(this.waveClock / 172, 0, 1), 5 * u);
      if (this.dockH <= 0) {
        ctx.fillStyle = '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.font = `${Math.round(7 * u)}px "Press Start 2P", monospace`;
        ctx.fillText('STAGE 1-2  PURSUIT OF ANSWER', W / 2, this.skyTop > 0 ? by + 23 * u : by - 1);
      }
    }
    ctx.restore();
  }
}
