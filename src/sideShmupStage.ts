/**
 * STAGE 3-1: "TERAI SKY PURSUIT" - a horizontal (left-to-right) Pulstar-style side-scrolling shmup bridging Stage 3
 * (Ciya Cafe, Pokhara) and Stage 4 (Chitwan). Self-contained like Stage 1-2: the engine hands it the canvas, per-player
 * input and a finish callback.
 *
 * - P1 flies the live 3D fighter in side profile (fighterJet3d.drawJetSide3D); P2-P4 the chroma-keyed side sheets
 *   (cruise / climb / dive / boost + a 4-frame break-up)
 * - auto-fire to the right; capsules [P] twin -> triple -> 5-way spread, [L] piercing wave-laser, [O] rotating shield
 *   orb pods, [M] homing wingman missiles; hold the fire button to charge the piercing Pulstar plasma beam
 * - ~2.6 minutes over a photographic, seamlessly looping Himalaya panorama (photoPanorama: 7 stitched aerial pans), with scout / needle / gunship / spiked-saucer squads
 * - mid-boss PIRO ACHAR, a fire-breathing dragon asleep on a thundercloud (live 3D, emberDragon3d; the fight: emberFight)
 * - UDNEY MOMO, the flying momo dragon (live 3D, sanctumDragon3d): laser sweep, plasma barrages and a depth-dive body slam
 * - Star Fox-style radio chatter; on touch devices the radio has its own comms dock under the play area
 * Everything is pooled (bullets, shots, stars, particles) so a dense screen costs no allocations per frame.
 */
import { FarBirds } from './farBirds';
import { drawJetSide3D, ensureJetModel, JET_PAINT, jetModelSettled } from './fighterJet3d';
import { ShmupLoader } from './shmupLoader';
import { offCanvasCacheReset, onCanvasCacheReset } from './canvasReset';
import { ensureSanctumModel, renderSanctum, sanctumPlaneDepth, sanctumSettled, sanctumPortrait, sanctumUnproject, type SanctumFrame } from './sanctumDragon3d';
import { BULLET_CAP, BULLET_SPEED, FIRE_REST, VolleyTurns, fanAngles, ringAngles } from './bulletGaps';
import { bulletShape, craftShape, dotTouches, jetShape, shapeDots, shapesTouch, spriteShape, type Capsule as HitCapsule } from './jetHits';
import { EnemySquad, Rota } from './enemySquad';
import { ensureSquadModel, releaseSquad, squadSettled, type SquadKind } from './enemySquad3d';
import { EmberFight, type EmberCue } from './emberFight';
import { emberPortrait, emberSettled, ensureEmberModel, releaseEmber } from './emberDragon3d';
import { drawPanorama, ensurePanorama, panoramaSettled, wispLayer } from './photoPanorama';
import { MONSTER_GROWLS, ShmupBossVoice, creatureVoice } from './shmupBossVoice';
import { ShmupRadio, type RadioLine } from './shmupRadio';
import { CineCam, JetOutro, JetShowcase, MOOD_STRATO, type CineTarget } from './shmupCinematic';
import type { ShmupHost, ShmupPilotInfo } from './shmupStage';
import type { FighterId } from './types';
import { EAGLE_DURATION, EagleAlly } from './eagleAlly';

const TAU = Math.PI * 2;
const TOUCH_UI = typeof window !== 'undefined' && 'ontouchstart' in window;
/** phone held upright: the game is shown wide at the top of the screen with free space under it */
const uprightPhone = (): boolean => typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const R = Math.random;

export interface SideShmupHost extends ShmupHost {
  /** the charge (fire) button is held for this slot */
  chargeHeld(slotIdx: number): boolean;
}

const ASSETS = {
  enemies: '/sprites/shmup/enemy_planes_side_pulstar.webp',
  jets: ['/sprites/shmup/jet_side_player2_crimson.webp', '/sprites/shmup/jet_side_player3_blue.webp', '/sprites/shmup/jet_side_player4_emerald.webp'],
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
export function releaseSideShmupArt(): void {
  imgCache.clear();
}

/** Warm every Stage 3-1 asset (call when Stage 3 starts so the hand-off is instant). */
export function ensureSideShmupAssets(): void {
  img(ASSETS.enemies);
  for (const j of ASSETS.jets) img(j);
  ensureJetModel();
  ensureEmberModel();
  ensureSquadModel();
  ensureSanctumModel();
  void ensurePanorama(); // Stage 3-1 photo panorama: load + stitch once, in the background
}

/** Stage length: the dragon arrives when the wave clock reaches this. */
/** panorama scroll (fraction of the flight scroll) and the faster cirrus layer above it */
const PANO_SCROLL = 0.22;
const WISP_SCROLL = 0.34;
const BIRD_SCROLL = 0.25; // a little nearer than the mountains
const STAGE_LEN = 159; // 212 s - 25%
const PATTERN_DENSITY = 0.6;

// ---------------------------------------------------------------- pooled entities
interface Bullet { on: boolean; x: number; y: number; vx: number; vy: number; r: number; c: number }
interface Shot { on: boolean; x: number; y: number; vx: number; vy: number; dmg: number; owner: number; kind: 0 | 1; r: number; id: number; t: number }
interface Missile { on: boolean; x: number; y: number; vx: number; vy: number; owner: number; life: number }
interface Beam { on: boolean; x: number; y: number; r: number; dmg: number; owner: number; id: number; t: number }
interface Star { on: boolean; x: number; y: number; vx: number; vy: number; t: number; val: number }
interface Boom { on: boolean; x: number; y: number; size: number; t: number; dur: number; kind: 0 | 2 | 3 }
interface Spark { on: boolean; x: number; y: number; vx: number; vy: number; life: number; max: number; c: string }
type CapKind = 'P' | 'L' | 'O' | 'M' | 'E';
interface Capsule { on: boolean; x: number; y: number; vx: number; vy: number; kind: CapKind; t: number }
type EType = 'scout' | 'needle' | 'gunship' | 'saucer';
interface Enemy {
  on: boolean; type: EType; x: number; y: number; vx: number; vy: number; hp: number; max: number; r: number; t: number;
  sx: number; sy: number; a: number; b: number; fireT: number; fireT2: number; flash: number; drop: CapKind | null;
  ang: number; path: number; lastHit: number;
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
  state: 'fly' | 'boom' | 'wait' | 'enter';
  t: number;
  invuln: number;
  spread: number; // 1..3 (twin / triple / 5-way)
  wave: number; // 0 = vulcan, 1..3 = wave-laser level
  orbs: number; // 0..2
  missiles: number; // 0..3
  charge: number; // 0..1
  wasHeld: boolean;
  fireT: number;
  missileT: number;
  orbT: number;
  orbAng: number;
  sheet: HTMLImageElement | null;
}

const BULLET_COLORS: Array<[string, string]> = [
  ['#ff4fd8', '#ffd1f5'],
  ['#22d3ee', '#d6fbff'],
  ['#facc15', '#fff7c2'],
  ['#a3e635', '#f0ffd0'],
  ['#a855f7', '#efe2ff'],
  ['#ff6a1a', '#fff1c4'],
];
const CAP_COLORS: Record<CapKind, string> = { P: '#fb923c', L: '#22d3ee', O: '#c084fc', M: '#a3e635', E: '#facc15' };
/** side sheet frame per class and its draw width as a multiple of the hit radius */
const ENEMY_FRAME: Record<EType, number> = { scout: 0, needle: 1, gunship: 2, saucer: 3 };
const ENEMY_DRAW_K: Record<EType, number> = { scout: 3.4, needle: 3.7, gunship: 2.9, saucer: 2.5 };

const FIGHTER_NAMES: Record<FighterId, string> = { saroj: 'SAROJ', kiran: 'KIRAN', striker: 'MANOJ', khukuri: 'ABHAS' };
const ALL_FIGHTERS: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];
const WING_COLORS = ['#facc15', '#38bdf8', '#f472b6', '#4ade80'];

// ------------------------------------------------------------------ radio script
type Who = 1 | 2 | 3 | 4 | 'DRAGON' | 'EMBER';
const S1: Array<[Who, string]> = [
  [1, "Ciya Cafe's chiya was perfect, but that Alienship slipped away again! Jets back in the air, squad!"],
  [2, 'Wait... you parked FOUR fighter jets behind a tea shop in Pokhara?!'],
  [1, "Of course. I'm a 'Dhani dad ko eklo choro'. Valet parking for jets is a basic human right."],
  [3, 'Round two of the pursuit! Follow the saucer trail south, all the way down to Chitwan!'],
  [4, 'The Ciya Cafe regulars swore they saw the Alienship hovering over Phewa Tal last night.'],
  [2, "They also swore the momo was 'fresh'. I'm not trusting Pokhara eyewitnesses anymore."],
];
const S2: Array<[Who, string]> = [
  [4, 'Radar contact! Biomech fighters coming out of the sun!'],
  [3, 'Are those... planes made of bones and purple jelly?!'],
  [1, "Whatever they are, Dad's insurance doesn't cover alien slime. Shoot first!"],
  [2, 'Hold the fire button to charge the plasma cannon! Let go and it punches through everything!'],
];
const S3: Array<[Who, string]> = [
  [2, 'Hey P1, how much does it cost to run these jets for one afternoon?'],
  [1, "Dad's accountant said the maintenance bill could buy half of Lakeside... every week."],
  [3, 'And you still borrowed 200 rupees from me for the micro bus last month?!'],
  [1, 'That was a cash-flow thing! Grab the capsules, the orb pods are on the house!'],
];
const S4: Array<[Who, string]> = [
  [4, "These biomech planes are growing new spikes mid-flight! They're alive!"],
  [3, 'Great. Even the enemy ships are healthier than my diet.'],
  [2, 'Gunships ahead! Bust them open, they always carry capsules!'],
  [1, "Look below, the hills are flattening out... we're dropping into the Terai!"],
];
const S5: Array<[Who, string]> = [
  [4, 'Rice paddies, sal forest... Chitwan is close. The Alienship trail ends somewhere down there.'],
  [3, 'Wait... why did the radar just go red? Something huge is climbing out of the gorge!'],
  [2, "That's not a plane. That's... a DRAGON?! The locals call it UDNEY MOMO, the flying momo!"],
];
const S_DRAGON_IN: Array<[Who, string]> = [
  ['DRAGON', 'MORTALS... YOU FLY OVER MY TERAI WITHOUT PAYING TRIBUTE?'],
  [1, "Tribute? I can get Dad to wire you something. How's next Tuesday?"],
  ['DRAGON', 'THEN I WILL TAKE YOUR TIN WINGS AS PAYMENT!'],
  [4, 'Watch its jaw! When it glows, a laser sweep is coming. If it dives into the distance, get out of the red lane!'],
];
const S_DRAGON_HALF: Array<[Who, string]> = [
  ['DRAGON', 'ENOUGH! FEEL THE FURY OF UDNEY MOMO!'],
  [3, "It's angry! It's REALLY angry! Charge your beams!"],
];
const S_DRAGON_DOWN: Array<[Who, string]> = [
  [2, "Udney Momo is going down! It's crashing into the jungle!"],
  [3, "Steamed, fried AND flame-grilled. That's one well-cooked momo!"],
  [3, 'Somebody tell the Chitwan rhinos to step aside!'],
  [4, 'The Alienship trail leads straight into Chitwan National Park.'],
  [1, "Then we land there. I'll tell the rangers the jets are a 'wildlife survey team'. Nobody questions a survey team!"],
  [2, "Next stop, Chitwan! Let's end this!"],
];

const S_EMBER: Record<EmberCue, Array<[Who, string]>> = {
  asleep: [[3, 'Uh... squad? There is a DRAGON asleep on that cloud. Nobody touch the horn.']],
  wake: [
    ['EMBER', 'WHO WOKE PIRO ACHAR?! I WAS HAVING THE BEST DREAM!'],
    [2, 'Piro Achar?! The spiciest thing in the Terai! Stay out of his fire!'],
  ],
  perch: [[1, "He's landing for a rest? In the middle of a FIGHT? I respect that. Shoot him!"]],
  nap: [
    [2, 'Is he... NAPPING? Look at his health! He is sleeping it all back!'],
    [1, 'My uncle does the same after dal bhat. Get ready, he will wake up fresh!'],
  ],
  napAgain: [[3, 'ANOTHER nap?! Okay, this HAS to be the last one. Nobody is that tired!']],
  fakeDead: [
    [3, 'We got him! He is... wait. Is he dead?'],
    [4, 'His tail is twitching. He is FAKING it! My brother does this on school days!'],
  ],
  rage: [['EMBER', 'FINE! NOW YOU GET THE EXTRA HOT!']],
  down: [
    [2, 'Piro Achar is down! Straight into the sal forest!'],
    [1, 'Too much spice, not enough wing. Eyes open, the trail goes on!'],
  ],
};

type DragonMode = 'enter' | 'hover' | 'laserWarn' | 'laser' | 'barrage' | 'diveOut' | 'laneWarn' | 'slam' | 'return' | 'die' | 'gone';

// ------------------------------------------------------------------ the stage
export class SideShmupStage {
  private ctx!: CanvasRenderingContext2D;
  private W = 1280;
  private H = 720;
  private fullH = 720;
  private dockH = 0;
  private dockT = 0;
  private u = 1;
  private hk = 1;
  private portrait = false;
  private time = 0;
  private waveClock = 0;
  private phase: 'intro' | 'flight' | 'boss' | 'outro' | 'fade' = 'intro';
  private phaseT = 0;
  private scroll = 0;
  private scrollSpeed = 90;
  private shake = 0;
  private flash = 0;
  private fadeIn = 1;
  private fadeOut = 0;
  private radio: ShmupRadio;
  private pilots: Pilot[] = [];
  private bullets = pool<Bullet>(900, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, r: 6, c: 0 }));
  private shots = pool<Shot>(420, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, dmg: 1, owner: 0, kind: 0 as 0 | 1, r: 6, id: 0, t: 0 }));
  private missiles = pool<Missile>(48, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, owner: 0, life: 0 }));
  private beams = pool<Beam>(12, () => ({ on: false, x: 0, y: 0, r: 20, dmg: 0, owner: 0, id: 0, t: 0 }));
  private stars = pool<Star>(600, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, val: 50 }));
  private booms = pool<Boom>(90, () => ({ on: false, x: 0, y: 0, size: 60, t: 0, dur: 0.6, kind: 0 as 0 | 2 | 3 }));
  private sparks = pool<Spark>(320, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, c: '#fff' }));
  private caps = pool<Capsule>(16, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, kind: 'P' as CapKind, t: 0 }));
  private enemies = pool<Enemy>(56, () => ({
    on: false, type: 'scout' as EType, x: 0, y: 0, vx: 0, vy: 0, hp: 1, max: 1, r: 20, t: 0, sx: 0, sy: 0, a: 0, b: 0,
    fireT: 0, fireT2: 0, flash: 0, drop: null as CapKind | null, ang: 0, path: 0, lastHit: -1, kind: null as SquadKind | null,
  }));
  private events: Array<{ t: number; run: () => void; done?: boolean }> = [];
  private radioCues: Array<{ t: number; lines: Array<[Who, string]>; clock: 'stage' | 'wave'; done?: boolean }> = [];
  private pending: Array<{ at: number; run: () => void }> = [];
  private orbSprites: HTMLCanvasElement[] = [];
  private flameSprite: HTMLCanvasElement | null = null;
  private enemyFrames: HTMLCanvasElement[] = [];
  private liveBullets = 0;
  private turns = new VolleyTurns();
  private shotSerial = 1;
  private killCount = 0;
  /** the golden eagle power-up: a gold E capsule now and then from a downed jet calls it in for 10 s */
  private eagleOwner = 0;
  /** no new eagle capsule before this (stage time): it is out, then 3 minutes after it has gone */
  private eagleReadyAt = 0;
  private eagleNextAt = 14;
  private eagle = new EagleAlly<Enemy>({
    view: 'side',
    W: () => this.W,
    H: () => this.H,
    u: () => this.u,
    span: () => 165 * this.u,
    anchor: () => {
      const p = this.pilots[this.eagleOwner];
      const q = p && p.state === 'fly' ? p : this.pilots.find((o) => o.state === 'fly');
      return q ? { x: q.x, y: q.y } : null;
    },
    targets: () => this.enemies.filter((e) => e.on),
    strike: (e) => this.damageEnemy(e, Math.max(4, e.max * (e.type === 'saucer' ? 0.1 : e.type === 'gunship' ? 0.16 : 0.3)), this.eagleOwner),
    screech: () => this.hostApi.sound.playEagleScreech(),
    slash: () => this.hostApi.sound.playTalonSlash(),
    spark: (x, y, n, c) => this.sparkBurst(x, y, n, c, 200),
  });
  private dragX = 0;
  private dragY = 0;
  private dragging = false;
  private lastPX = 0;
  private lastPY = 0;
  private dragonPortraitUrl = '';
  private speakers = new Map<number, { name: string; portrait: string; color: string }>();
  private birds = new FarBirds(); // migrating flocks far behind the fight
  // boss
  private dragon = {
    on: false, mode: 'enter' as DragonMode, t: 0, x: 0, y: 0, depthK: 1, hp: 1, max: 1, hurt: 0, cycle: 0, fireT: 0, fireT2: 0,
    spiral: 0, laserA0: 0, laserA1: 0, laserAng: 0, laneY: 0, tx: 0, ty: 0, jaw: 0, glow: 0, roll: 0, pitch: 0, yaw: 0,
    frame: null as SanctumFrame | null, halfSaid: false, lastBeam: -1, dieT: 0, boomT: 0, reinforceT: 14,
  };
  // mid-boss (Piro Achar)
  private emberPortraitUrl = '';
  private emberBeam = -1;
  private ember = new EmberFight({
    W: () => this.W,
    H: () => this.H,
    u: () => this.u,
    bandY: (f) => this.bandY(f),
    nearest: (x, y) => this.nearestPilot(x, y),
    jets: () => this.pilots.filter((p) => p.state === 'fly' && p.invuln <= 0),
    hit: (j) => this.hitPilot(j as Pilot),
    outline: (j) => shapeDots(jetShape('side', j as Pilot, this.u)),
    bullet: (x, y, a, v, c, rr) => void this.bullet(x, y, a, v, c, rr),
    fan: (x, y, n, sp, v, c, a, rr) => this.fan(x, y, n, sp, v, c, a, rr),
    ring: (x, y, n, v, c, o, rr) => this.ring(x, y, n, v, c, o, rr),
    clearBullets: () => this.bulletsToStars(),
    boom: (x, y, s, k, d) => this.boom(x, y, s, k, d),
    sparks: (x, y, n, c, v) => this.sparkBurst(x, y, n, c, v),
    shake: (v) => {
      this.shake = Math.max(this.shake, v);
    },
    flash: (v) => {
      this.flash = Math.max(this.flash, v);
    },
    fog: () => this.skyColors().fog,
    say: (cue) => {
      // (what is happening now comes before whatever the squad was still chatting about)
      this.radio.dropQueued();
      if (cue === 'asleep' || cue === 'fakeDead') this.radio.cut();
      this.radio.play(this.lines(S_EMBER[cue]));
    },
    sound: () => this.hostApi.sound,
  });
  private onPointerDown = (e: PointerEvent) => this.pointerDown(e);
  private onPointerMove = (e: PointerEvent) => this.pointerMove(e);
  private onPointerUp = () => {
    this.dragging = false;
  };

  /** Udney Momo's voice lines ("No Mercy" on arrival, random taunts while fighting, 8 s+ apart) */
  private dragonVoice: ShmupBossVoice | null = null;

  /** the stage's opening shout has been asked for */
  private shouted = false;
  constructor(private hostApi: SideShmupHost) {
    this.dragonVoice = creatureVoice(hostApi.sound, MONSTER_GROWLS); // the final dragon growls (no spoken lines)
    ensureSideShmupAssets();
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
    this.pilots.forEach((p) => this.placeForEntry(p, 0.8));
    this.buildTimeline();
    hostApi.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.cine.reset();
    this.loader = new ShmupLoader(this.warmSteps(), 'STAGE 3-2', () => {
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
      pic(ASSETS.enemies),
      ...ASSETS.jets.map(pic),
      { ready: panoramaSettled, warm: (c: CanvasRenderingContext2D, w: number, h: number) => drawPanorama(c, 0, w, h) },
      { ready: jetModelSettled, warm: (c: CanvasRenderingContext2D, w: number, h: number) => drawJetSide3D(c, w / 2, h / 2, 150 * this.u, 0, 0, 1, JET_PAINT[0]) },
      {
        ready: jetModelSettled,
        warm: (c: CanvasRenderingContext2D, w: number, h: number) => {
          this.syncHandoff();
          this.show.warm(c, w, h, this.u);
        },
      },
      { ready: squadSettled, model: true, warm: (_c: CanvasRenderingContext2D, w: number, h: number) => this.squad.warm(w, h) },
      { ready: emberSettled, model: true, warm: (c: CanvasRenderingContext2D) => this.ember.warm(c) },
      {
        ready: sanctumSettled,
        model: true,
        warm: (_c: CanvasRenderingContext2D, w: number, h: number) => {
          const d = sanctumPlaneDepth(w, h);
          const pt = sanctumUnproject(w / 2, h / 2, d, w, h);
          renderSanctum(w, h, 0, { x: pt.x, y: pt.y, depth: d, yaw: 0, pitch: 0, roll: 0, flapRate: 1, flapAmp: 0.45, glide: 0, jaw: 0.5, glow: 0.5, hurt: 1, fogColor: this.skyColors().fog });
        },
      },
    ];
  }

  /** pre-stage 3D jet showcase (60,000 ft cloud fog) and the boss intro camera */
  private show = new JetShowcase('side', MOOD_STRATO, 8.5);
  private outro = new JetOutro('side', MOOD_STRATO);
  private cine = new CineCam();

  get docked(): boolean {
    return this.dockH > 0;
  }

  private addPilot(info: ShmupPilotInfo): Pilot {
    const num = Number(/\d/.exec(info.label)?.[0] ?? '1');
    const p: Pilot = {
      info, idx: this.pilots.length, x: 0, y: 0, vx: 0, vy: 0, state: 'enter', t: 0, invuln: 3, spread: 1, wave: 0, orbs: 0,
      missiles: 0, charge: 0, wasHeld: false, fireT: 0, missileT: 0, orbT: 0, orbAng: 0,
      sheet: info.slotIdx === 0 ? null : img(ASSETS.jets[(Math.max(2, num) - 2) % 3]),
    };
    this.pilots.push(p);
    return p;
  }

  private squad = new EnemySquad('side', {
    u: () => this.u,
    H: () => this.H,
    aim: (x, y) => this.aimAt(x, y),
    crash: () => {},
  });

  private syncT = 0;
  /** the closing cutscene is running: nobody joins any more */
  get ending(): boolean {
    return this.outro.on;
  }

  /** Players who drop in mid-flight (PRESS START) scramble their jet in from the left edge. */
  private syncPilots(dt: number): void {
    this.syncT -= dt;
    if (this.syncT > 0) return;
    this.syncT = 0.3;
    for (const info of this.hostApi.pilots()) {
      if (this.pilots.some((p) => p.info.p === info.p)) continue;
      const p = this.addPilot(info);
      this.placeForEntry(p, 0);
      p.invuln = 3;
      this.hostApi.sound.playJetRoar(1.6);
    }
  }

  /** GPU reset (phones under memory pressure wipe every cached canvas): re-draw the stage's own sprite caches */
  private onGpuReset = () => {
    this.buildSprites();
    this.enemyFrames = [];
    this.ember.resetPictures();
  };

  destroy(): void {
    offCanvasCacheReset(this.onGpuReset);
    this.show.reset();
    this.outro.reset();
    this.cine.reset(); // the jets' showcase emphasis never outlives the stage
    this.radio.destroy();
    releaseEmber();
    releaseSquad();
    this.hostApi.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  // ------------------------------------------------------------ input
  onKey(code: string): void {
    if (this.loader) return; // LOADING screen: no input yet
    if (this.show.on && !this.show.released) {
      if (['KeyZ', 'Enter', 'KeyX', 'Space', 'KeyA', 'KeyC'].includes(code)) this.show.skip();
      return;
    }
    if (code === 'KeyZ' || code === 'Enter') this.radio.skip();
  }

  private pointerDown(e: PointerEvent): void {
    if (this.loader) return; // LOADING screen: no input yet
    if (this.show.on && !this.show.released) {
      this.show.skip();
      return;
    }
    if (e.pointerType === 'mouse') return;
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
    this.portrait = v.h > v.w * 1.1;
    this.fullH = v.h;
    // upright phone: the radio sits under the wide game (style.css), so no comms strip inside it
    this.dockH = TOUCH_UI && !uprightPhone() ? Math.round(v.h * (this.portrait ? 0.17 : 0.2)) : 0;
    this.H = v.h - this.dockH;
    // portrait phones: smaller craft so the narrow screen still shows what's coming; much bigger HUD text
    this.u = this.portrait ? 0.7 : Math.max(0.62, Math.min(v.w, v.h) / 720);
    this.hk = this.portrait ? 1.75 : 1;
  }

  /** Top of the flyable sky (under the HUD boxes). */
  private get skyY(): number {
    return 8 + 44 * this.u * this.hk + 14 * this.u;
  }

  /** Player 1's pilot (the one the showcase presents), and its gameplay slot */
  private leadPilot(): Pilot | undefined {
    return this.pilots.find((p) => p.info.slotIdx === 0) ?? this.pilots[0];
  }
  private entrySlot(p: Pilot): { x: number; y: number } {
    return { x: this.W * (this.portrait ? 0.14 : 0.16), y: this.slotY(p) };
  }
  private syncHandoff(): void {
    const lead = this.leadPilot();
    if (!lead) return;
    const s = this.entrySlot(lead);
    this.show.setHandoff({ x: s.x, y: s.y, size: 150 * this.u });
  }

  private placeForEntry(p: Pilot, delay: number): void {
    p.x = -140 * this.u;
    p.y = this.slotY(p);
    p.state = 'enter';
    p.t = -delay;
  }

  private slotY(p: Pilot): number {
    const n = Math.max(1, this.pilots.length);
    const top = this.skyY;
    const span = this.H - top;
    return top + span * (n === 1 ? 0.5 : 0.25 + (p.idx / (n - 1)) * 0.5);
  }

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
    this.orbSprites = BULLET_COLORS.map(([a, b]) => mkOrb(a, b));
    // afterburner flame pointing LEFT (exhaust trails behind a right-facing jet)
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 32;
    const g = c.getContext('2d');
    if (g) {
      const gr = g.createLinearGradient(96, 0, 0, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.2, 'rgba(125,249,255,0.9)');
      gr.addColorStop(0.6, 'rgba(56,130,255,0.45)');
      gr.addColorStop(1, 'rgba(30,60,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(96, 6);
      g.quadraticCurveTo(-14, 16, 96, 26);
      g.fill();
    }
    this.flameSprite = c;
  }

  /** Pulstar-style side sheet: top row = 4 enemy classes facing left (cropped), bottom row = 4-frame explosion. */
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
      sg.clearRect(0, 0, cw, ch);
      sg.drawImage(sh, (i % 4) * cw, (i < 4 ? 0 : 1) * ch, cw, ch, 0, 0, cw, ch);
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
        c.getContext('2d')?.drawImage(scan, x0 - 1, y0 - 1, w, h, 0, 0, w, h);
      } else {
        const sz = Math.max(w, h);
        c.width = c.height = sz;
        c.getContext('2d')?.drawImage(scan, x0 - 1, y0 - 1, w, h, (sz - w) / 2, (sz - h) / 2, w, h);
      }
      frames.push(c);
    }
    this.enemyFrames = frames;
    return true;
  }

  /** progress through the stage: 0 = high Himalaya, 1 = deep in the Terai */
  private get progress(): number {
    return clamp(this.waveClock / STAGE_LEN, 0, 1);
  }

  private get teraiK(): number {
    return smooth(0.55, 0.88, this.progress);
  }

  private skyColors(): { top: string; bot: string; fog: number } {
    const k = this.teraiK;
    const mix = (a: number[], b: number[]) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
    const top = mix([86, 146, 214], [104, 160, 205]);
    const bot = mix([214, 232, 245], [244, 222, 176]);
    const fog = mix([190, 212, 232], [236, 218, 182]);
    return { top: `rgb(${top.join(',')})`, bot: `rgb(${bot.join(',')})`, fog: (fog[0] << 16) | (fog[1] << 8) | fog[2] };
  }

  private drawBackground(ctx: CanvasRenderingContext2D): void {
    const W = this.W;
    const H = this.H;
    // photographic Himalaya panorama (seamless mirror loop); sky gradient only until it has finished stitching
    if (drawPanorama(ctx, this.scroll * PANO_SCROLL, W, H)) return;
    const sky = this.skyColors();
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, sky.top);
    gr.addColorStop(0.75, sky.bot);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
  }

  /** thin high-altitude cirrus drifting a little faster than the mountains, over the terrain and under the jets */
  private drawForeground(ctx: CanvasRenderingContext2D): void {
    const c = wispLayer();
    const H = this.H;
    const k = (H * 0.9) / c.height;
    const tw = c.width * k;
    const off = (((this.scroll * WISP_SCROLL) % tw) + tw) % tw;
    ctx.save();
    ctx.globalAlpha = 0.16;
    for (let x = -off; x < this.W; x += tw) ctx.drawImage(c, x, H * 0.02, tw + 0.5, c.height * k);
    ctx.restore();
  }


  // ------------------------------------------------------------ timeline
  private buildTimeline(): void {
    // authored on the original 212 s clock, compressed by 25% (TS = 0.75)
    const TS = 0.75;
    const ev = (t: number, run: () => void) => this.events.push({ t: t === STAGE_LEN ? t : t * TS, run });
    ev(4, () => this.scoutSquad(0.3, 5, 0.06));
    ev(8, () => this.scoutSquad(0.7, 5, 0.06));
    ev(12, () => this.scoutV(0.5, 5));
    ev(16, () => this.needles(2));
    ev(20, () => {
      this.scoutSquad(0.25, 6, 0.1);
      this.scoutSquad(0.75, 6, 0.1);
    });
    ev(25, () => this.gunship(0.5, 'P'));
    ev(31, () => this.needles(3));
    ev(36, () => this.scoutV(0.35, 7));
    ev(40, () => this.scoutV(0.68, 7));
    ev(45, () => this.saucer('O'));
    ev(55, () => {
      this.scoutSquad(0.5, 7, 0.14);
      this.needles(2);
    });
    ev(61, () => this.gunship(0.3, 'L'));
    ev(64, () => this.gunship(0.72, null));
    ev(71, () => this.needles(3));
    ev(76, () => {
      this.scoutSquad(0.22, 6, 0.08);
      this.scoutSquad(0.78, 6, 0.08);
    });
    ev(82, () => this.saucer('M'));
    ev(91, () => this.startEmber()); // (the wave clock waits until he is beaten)
    ev(94, () => this.scoutV(0.5, 9));
    ev(99, () => {
      this.needles(2);
      this.later(1.2, () => this.needles(2));
    });
    ev(105, () => {
      this.gunship(0.25, 'P');
      this.gunship(0.75, null);
    });
    ev(114, () => this.scoutSquad(0.4, 8, 0.16));
    ev(118, () => this.scoutSquad(0.65, 8, 0.16));
    ev(123, () => this.saucer('O'));
    ev(134, () => {
      this.needles(3);
      this.scoutV(0.3, 6);
    });
    ev(140, () => this.gunship(0.5, 'M'));
    ev(146, () => {
      this.scoutSquad(0.2, 7, 0.1);
      this.scoutSquad(0.8, 7, 0.1);
    });
    ev(152, () => {
      this.needles(3);
      this.later(1.0, () => this.needles(2));
    });
    ev(158, () => this.saucer('L'));
    ev(170, () => {
      this.gunship(0.28, 'P');
      this.gunship(0.72, null);
    });
    ev(178, () => this.scoutV(0.5, 9));
    ev(184, () => {
      this.needles(3);
      this.scoutSquad(0.3, 6, 0.12);
    });
    ev(192, () => {
      this.gunship(0.5, 'O');
      this.scoutSquad(0.75, 6, 0.1);
    });
    ev(200, () => this.needles(3));
    ev(STAGE_LEN, () => this.startDragon());
    this.radioCues.push(
      { t: 0.35, lines: S1, clock: 'stage' }, // right away: it plays over the pre-stage jet showcase
      { t: 33 * TS, lines: S2, clock: 'wave' },
      { t: 78 * TS, lines: S3, clock: 'wave' },
      { t: 124 * TS, lines: S4, clock: 'wave' },
      { t: 186 * TS, lines: S5, clock: 'wave' }
    );
  }

  private later(sec: number, run: () => void): void {
    this.pending.push({ at: this.time + sec, run });
  }

  private lines(list: Array<[Who, string]>): RadioLine[] {
    return list.map(([who, text]) => {
      if (who === 'DRAGON')
        return { tag: 'BOSS', name: 'UDNEY MOMO', portrait: this.dragonPortraitUrl || '/sprites/boss_alien_dead.png', color: '#f472b6', text, hostile: true };
      if (who === 'EMBER')
        return { tag: 'BOSS', name: 'PIRO ACHAR', portrait: this.emberPortraitUrl || '/sprites/boss_alien_dead.png', color: '#fb923c', text, hostile: true };
      const s = this.speakers.get(who);
      return { tag: `P${who}`, name: s?.name ?? `P${who}`, portrait: s?.portrait ?? '/portraits/saroj.jpg?v=3', color: s?.color ?? '#facc15', text };
    });
  }

  // ------------------------------------------------------------ helpers
  private get diff(): number {
    return clamp(this.waveClock / STAGE_LEN, 0, 1);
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

  private combatOn(): boolean {
    return this.phase === 'flight' || this.phase === 'boss';
  }

  /** y in the flyable band, from a 0..1 fraction */
  private bandY(f: number): number {
    const top = this.skyY + 20 * this.u;
    return top + (this.H - 30 * this.u - top) * f;
  }

  // ------------------------------------------------------------ spawners
  private spawnEnemy(type: EType, x: number, y: number): Enemy | null {
    const e = take(this.enemies);
    if (!e) return null;
    const base = { scout: 1, needle: 30, gunship: 110, saucer: 150 }[type];
    // scouts (the low-level planes) always pop from a single shot
    const hp = type === 'scout' ? 1 : base * (1 + 0.3 * (this.pilots.length - 1));
    const kind = type === 'gunship' ? this.rota.next('gunship', [null, 'apache']) : null;
    Object.assign(e, {
      on: true, type, kind, x, y, vx: 0, vy: 0, hp, max: hp, r: { scout: 22, needle: 24, gunship: 52, saucer: 50 }[type] * this.u, t: 0,
      sx: x, sy: y, a: 0, b: 0, fireT: 0.8 + R() * 1.4, fireT2: 1.5, flash: 0, drop: null, ang: 0, path: 0, lastHit: -1,
    });
    return e;
  }

  /** whose turn it is: sprites and 3D aircraft share the waves */
  private rota = new Rota();

  /** a line of scouts weaving on a sine wave */
  private scoutSquad(yf: number, n: number, amp: number): void {
    const kind = this.rota.next('squad', [null, 'skyraider']);
    for (let i = 0; i < n; i++) {
      const e = this.spawnEnemy('scout', this.W + 40 * this.u + i * 62 * this.u, this.bandY(yf));
      if (e) {
        e.path = 0;
        e.kind = kind;
        e.sy = this.bandY(yf);
        e.a = this.H * amp + 30 * this.u;
        e.b = i * 0.5;
        e.vx = -(200 + 50 * this.diff) * this.u;
      }
    }
  }

  /** a V of scouts flying straight in */
  private scoutV(yf: number, n: number): void {
    const kind = this.rota.next('v', [null, 'mig']);
    for (let i = 0; i < n; i++) {
      const off = i - (n - 1) / 2;
      const e = this.spawnEnemy('scout', this.W + 40 * this.u + Math.abs(off) * 50 * this.u, this.bandY(yf) + off * 40 * this.u);
      if (e) {
        e.path = 1;
        e.kind = kind;
        e.vx = -(230 + 50 * this.diff) * this.u;
      }
    }
  }

  /** needle interceptors: dash in, stop, aimed burst, dash away */
  private needles(n: number): void {
    for (let i = 0; i < n; i++) {
      const e = this.spawnEnemy('needle', this.W + 60 * this.u, this.bandY(0.15 + R() * 0.7));
      if (e) {
        e.kind = this.rota.next('needle', [null, 'mirage']);
        e.sx = this.W * (0.55 + R() * 0.25);
        e.sy = clamp((this.nearestPilot(this.W, this.H / 2)?.y ?? this.H / 2) + (R() - 0.5) * 180 * this.u, this.bandY(0.05), this.bandY(0.95));
        e.t = -i * 0.35;
      }
    }
  }

  private gunship(yf: number, drop: CapKind | null): void {
    const e = this.spawnEnemy('gunship', this.W + 100 * this.u, this.bandY(yf));
    if (e) {
      e.sx = this.W * (this.portrait ? 0.72 : 0.78);
      e.sy = this.bandY(yf);
      e.drop = drop;
      e.fireT = 1.6;
    }
  }

  private saucer(drop: CapKind | null): void {
    if (this.enemies.some((e) => e.on && e.type === 'saucer')) return;
    const e = this.spawnEnemy('saucer', this.W + 120 * this.u, this.bandY(0.5));
    if (e) {
      e.sx = this.W * (this.portrait ? 0.68 : 0.72);
      e.sy = this.bandY(0.45);
      e.drop = drop;
      e.fireT = 2.2;
    }
  }

  // ------------------------------------------------------------ bullets
  private bullet(x: number, y: number, ang: number, spd: number, c: number, r = 6): Bullet | null {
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
    return b;
  }

  private aimAt(x: number, y: number): number {
    const p = this.nearestPilot(x, y);
    return p ? Math.atan2(p.y - y, p.x - x) : Math.PI;
  }

  /** px (scale 1) to the nearest jet: a volley opens up so that it has gaps there */
  private reach(x: number, y: number): number {
    const p = this.nearestPilot(x, y);
    return p ? Math.hypot(p.x - x, p.y - y) / this.u : 400;
  }

  private fan(x: number, y: number, n: number, spread: number, spd: number, c: number, ang = this.aimAt(x, y), r = 6): void {
    if (n > 3) n = Math.max(3, Math.round(n * PATTERN_DENSITY));
    for (const a of fanAngles('side', n, spread, ang, this.reach(x, y))) this.bullet(x, y, a, spd, c, r);
  }

  private ring(x: number, y: number, n: number, spd: number, c: number, off = 0, r = 6): void {
    n = Math.max(6, Math.round(n * PATTERN_DENSITY));
    for (const a of ringAngles('side', n, off, this.reach(x, y))) this.bullet(x, y, a, spd, c, r);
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
    s.vx = (R() - 0.2) * 140 * this.u;
    s.vy = (R() - 0.5) * 140 * this.u;
    s.t = 0;
    s.val = val;
  }

  private boom(x: number, y: number, size: number, kind: 0 | 2 | 3 = 0, dur = 0.6): void {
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
    c.kind = kind ?? (r < 0.35 ? 'P' : r < 0.55 ? 'L' : r < 0.78 ? 'O' : 'M');
    c.x = clamp(x, 40 * this.u, this.W - 40 * this.u);
    c.y = clamp(y, this.bandY(0.05), this.bandY(0.95));
    c.vx = -60 * this.u;
    c.vy = (R() < 0.5 ? -1 : 1) * 40 * this.u;
    c.t = 0;
  }

  // ------------------------------------------------------------ player weapons
  private shot(p: Pilot, x: number, y: number, ang: number, spd: number, dmg: number, kind: 0 | 1, r: number): void {
    const s = take(this.shots);
    if (!s) return;
    s.on = true;
    s.x = x;
    s.y = y;
    s.vx = Math.cos(ang) * spd;
    s.vy = Math.sin(ang) * spd;
    s.dmg = dmg;
    s.owner = p.idx;
    s.kind = kind;
    s.r = r;
    s.id = this.shotSerial++;
    s.t = 0;
  }

  private firePilot(p: Pilot, dt: number): void {
    const u = this.u;
    const nx = p.x + 58 * u;
    p.fireT -= dt;
    if (p.fireT <= 0) {
      if (p.wave > 0) {
        // Pulstar wave-laser: expanding piercing crescents
        p.fireT = 0.17;
        this.shot(p, nx, p.y, 0, 820 * u, 3 + 1.5 * p.wave, 1, (12 + 3 * p.wave) * u);
      } else {
        p.fireT = 0.08;
        if (p.spread === 1) {
          this.shot(p, nx, p.y - 6 * u, 0, 1100 * u, 1, 0, 6 * u);
          this.shot(p, nx, p.y + 6 * u, 0, 1100 * u, 1, 0, 6 * u);
        } else {
          const angs = p.spread === 2 ? [-0.12, 0, 0.12] : [-0.24, -0.12, 0, 0.12, 0.24];
          for (const a of angs) this.shot(p, nx, p.y, a, 1100 * u, a === 0 ? 1.2 : 1, 0, 6 * u);
        }
      }
      this.hostApi.sound.playShmupShot();
    }
    if (p.missiles > 0) {
      p.missileT -= dt;
      if (p.missileT <= 0) {
        p.missileT = 0.7;
        for (let k = 0; k < p.missiles; k++) {
          const m = take(this.missiles);
          if (!m) break;
          const side = k % 2 === 0 ? -1 : 1;
          m.on = true;
          m.x = p.x - 6 * u;
          m.y = p.y + side * 14 * u;
          m.vx = 160 * u;
          m.vy = side * (180 + k * 40) * u;
          m.owner = p.idx;
          m.life = 0;
        }
      }
    }
    // orb pods fire small shots of their own
    if (p.orbs > 0) {
      p.orbT -= dt;
      if (p.orbT <= 0) {
        p.orbT = 0.3;
        for (let k = 0; k < p.orbs; k++) {
          const o = this.orbPos(p, k);
          this.shot(p, o.x + 10 * u, o.y, 0, 900 * u, 1, 0, 5 * u);
        }
      }
    }
  }

  private orbPos(p: Pilot, k: number): { x: number; y: number } {
    const a = p.orbAng + (k * TAU) / Math.max(1, p.orbs);
    const r = 50 * this.u;
    return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.85 };
  }

  /** release of the charge button: the Pulstar plasma blast (goes through every enemy; it leaves their bullets alone) */
  private releaseCharge(p: Pilot): void {
    const c = p.charge;
    p.charge = 0;
    if (c < 0.22 || p.state !== 'fly' || !this.combatOn()) return;
    const b = take(this.beams);
    if (!b) return;
    b.on = true;
    b.x = p.x + 64 * this.u;
    b.y = p.y;
    b.r = (16 + 44 * c) * this.u;
    b.dmg = 25 + 115 * c;
    b.owner = p.idx;
    b.id = this.shotSerial++;
    b.t = 0;
    this.flash = Math.max(this.flash, 0.12 * c);
    this.shake = Math.max(this.shake, 6 * c);
    if (c > 0.6) this.hostApi.sound.playBigExplosion(0.35);
    else this.hostApi.sound.playShmupBoom(false);
  }

  // ------------------------------------------------------------ damage
  private damageEnemy(e: Enemy, dmg: number, owner: number): void {
    if (!e.on || e.x > this.W + e.r) return;
    e.hp -= dmg;
    e.flash = 0.08;
    if (e.hp > 0) return;
    e.on = false;
    this.squad.down(e);
    this.killCount++;
    const big = e.type === 'gunship' || e.type === 'saucer';
    const p = this.pilots[owner];
    if (p) p.info.p.score += { scout: 150, needle: 300, gunship: 1500, saucer: 4000 }[e.type];
    this.boom(e.x, e.y, e.r * (big ? 3.0 : 3.4), 3, 0.4);
    if (big) this.later(0.12, () => this.boom(e.x + (R() - 0.5) * e.r, e.y + (R() - 0.5) * e.r, e.r * 2.2, 3, 0.4));
    this.sparkBurst(e.x, e.y, big ? 24 : 9, big ? '#fde68a' : '#f0abfc');
    const nStars = { scout: 3, needle: 5, gunship: 14, saucer: 24 }[e.type];
    for (let i = 0; i < nStars; i++) this.star(e.x + (R() - 0.5) * e.r, e.y + (R() - 0.5) * e.r, 100);
    if (big) this.shake = Math.max(this.shake, e.type === 'saucer' ? 12 : 8);
    this.hostApi.sound.playShmupBoom(big);
    if (e.drop) this.dropCapsule(e.x, e.y, e.drop);
    else if (e.type === 'gunship') this.dropCapsule(e.x, e.y);
    else if (e.type === 'saucer') this.dropCapsule(e.x, e.y, R() < 0.5 ? 'O' : 'M');
    else if (this.killCount % 11 === 0) this.dropCapsule(e.x, e.y);
    if (e.type === 'saucer') this.bulletsToStars(e.x, e.y, 300 * this.u);
    // now and then a downed jet drops the gold eagle capsule (never while the eagle is out or one is still floating)
    if (this.killCount >= this.eagleNextAt && this.time >= this.eagleReadyAt && !this.eagle.active && !this.caps.some((c) => c.on && c.kind === 'E')) {
      this.eagleNextAt = this.killCount + 45;
      this.dropCapsule(e.x + 30 * this.u, e.y, 'E');
    }
  }

  /** an enemy's outline, as drawn */
  private enemyShape(e: Enemy): HitCapsule[] {
    if (e.kind) return craftShape('side', this.squad.item(e));
    return spriteShape('side', e.type, e.x, e.y, e.r * ENEMY_DRAW_K[e.type], e.type === 'saucer' ? Math.sin(e.ang) * 0.25 : clamp(-e.vy * 0.0016, -0.3, 0.3));
  }

  private hitPilot(p: Pilot): void {
    if (p.state !== 'fly' || p.invuln > 0) return;
    p.state = 'boom';
    p.t = 0;
    p.charge = 0;
    this.hostApi.rumble?.(p.info.slotIdx, 0.9, 1, 260);
    // a jet that goes down costs a life (never the last one: the bridge stage can't strand the squadron)
    p.info.p.lives = Math.max(1, p.info.p.lives - 1);
    p.spread = Math.max(1, p.spread - 1);
    if (p.wave > 0) p.wave = Math.max(0, p.wave - 1);
    p.missiles = Math.max(0, p.missiles - 1);
    p.orbs = Math.max(0, p.orbs - 1);
    this.shake = Math.max(this.shake, 10);
    this.bulletsToStars(p.x, p.y, 170 * this.u);
    this.sparkBurst(p.x, p.y, 22, '#fdba74', 320);
    this.hostApi.sound.playShmupBoom(true);
    if (p.idx === 0 || !p.sheet) this.boom(p.x, p.y, 120 * this.u, 0, 0.6);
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
      if (p.wave > 0) p.wave = 0;
      else if (p.spread >= 3) p.info.p.score += 5000;
      else p.spread++;
    } else if (kind === 'L') {
      p.wave = Math.min(3, p.wave + 1);
    } else if (kind === 'O') {
      if (p.orbs >= 2) p.info.p.score += 5000;
      else p.orbs++;
    } else if (p.missiles >= 3) p.info.p.score += 5000;
    else p.missiles++;
    this.sparkBurst(p.x, p.y, 16, CAP_COLORS[kind], 220);
  }

  // ------------------------------------------------------------ the boss: UDNEY MOMO (flying momo dragon)
  private get pd(): number {
    return sanctumPlaneDepth(this.W, this.H);
  }

  private dragonDepth(): number {
    return this.pd * (1 + this.dragon.depthK * 2.6);
  }

  private dragonInPlane(): boolean {
    const d = this.dragon;
    return d.on && d.depthK < 0.18 && (d.mode === 'hover' || d.mode === 'laserWarn' || d.mode === 'laser' || d.mode === 'barrage' || d.mode === 'slam' || d.mode === 'return');
  }

  /** body hit ellipse (screen px) */
  private dragonBody(): { x: number; y: number; rx: number; ry: number } | null {
    const f = this.dragon.frame;
    if (!f) return null;
    return { x: (this.dragon.x + f.chestX) / 2, y: (this.dragon.y + f.chestY) / 2, rx: f.spanPx * 0.34, ry: f.spanPx * 0.15 };
  }

  private hitsDragon(x: number, y: number, pad: number): boolean {
    const b = this.dragonBody();
    const f = this.dragon.frame;
    if (!b || !f) return false;
    const dx = (x - b.x) / (b.rx + pad);
    const dy = (y - b.y) / (b.ry + pad);
    if (dx * dx + dy * dy < 1) return true;
    const hr = f.spanPx * 0.09 + pad;
    return (x - f.mouthX) ** 2 + (y - f.mouthY) ** 2 < hr * hr;
  }

  /** the Sanctum Dragon's face (its mouth on the 3D frame), else its body */
  private dragonFaceTarget(zoom: number, roll: number): CineTarget | null {
    const d = this.dragon;
    if (!d.on) return null;
    const f = d.frame;
    if (f) return { x: Math.min(f.mouthX, this.W * 0.86), y: f.mouthY, zoom, roll };
    return { x: Math.min(d.x, this.W * 0.82), y: d.y, zoom: zoom * 0.75, roll };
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
    return { x: Math.max(x / fly.length, this.W * 0.2), y: y / fly.length, zoom, roll };
  }

  // ------------------------------------------------------------ the mid-boss: PIRO ACHAR
  private startEmber(): void {
    // anything still flying about is scared off by the thunder
    for (const e of this.enemies) if (e.on) this.damageEnemy(e, 9999, 0);
    this.bulletsToStars();
    const url = emberPortrait();
    if (url) this.emberPortraitUrl = url;
    this.ember.start(1900 * (1 + 0.5 * (this.pilots.length - 1)));
    this.emberBeam = -1;
    const face = (zoom: number, roll: number): CineTarget | null => {
      const f = this.ember.frame;
      return f ? { x: Math.min(f.mouthX * 0.5 + f.chestX * 0.5, this.W * 0.86), y: f.mouthY * 0.6 + f.chestY * 0.4, zoom, roll } : null;
    };
    // the sleeping dragon -> the squadron slows down beside him -> his face as he wakes and roars
    this.cine.start(6, [
      { until: 1.9, target: () => face(1.7, 0.04) },
      { until: 2.9, target: () => this.squadCineTarget(1.5, -0.05) },
      { until: 5.7, target: () => face(1.55, 0.05) },
    ], this.W, this.H);
    this.hostApi.sound.playShmupMusic(true);
  }

  private damageEmber(dmg: number, owner: number): void {
    if (!this.ember.exposed) return;
    const p = this.pilots[owner];
    if (p) p.info.p.score += Math.round(dmg * 5);
    if (!this.ember.damage(dmg)) return;
    for (const q of this.pilots) q.info.p.score += 20000 / this.pilots.length;
    const { x, y } = this.ember;
    for (let i = 0; i < 40; i++) this.star(x + (R() - 0.5) * 260 * this.u, y + (R() - 0.5) * 120 * this.u, 200);
    this.dropCapsule(x - 60 * this.u, y - 30 * this.u, 'M');
    this.dropCapsule(x - 20 * this.u, y + 30 * this.u, 'P');
  }

  private updateEmber(dt: number): void {
    if (!this.ember.on) return;
    this.ember.update(dt);
    if (this.ember.on) return;
    // gone: its graphics memory back before Udney Momo needs it
    releaseEmber();
    if (this.phase === 'flight') this.hostApi.sound.playShmupMusic(false);
  }

  private startDragon(): void {
    const d = this.dragon;
    const hp = 3800 * (1 + 0.5 * (this.pilots.length - 1));
    Object.assign(d, {
      on: true, mode: 'enter', t: 0, x: this.W * 1.15, y: this.bandY(0.45), depthK: 1, hp, max: hp, hurt: 0, cycle: 0, fireT: 1, fireT2: 0,
      spiral: 0, jaw: 0, glow: 0, roll: 0, pitch: 0, yaw: 0, halfSaid: false, lastBeam: -1, dieT: 0, boomT: 0, reinforceT: 16,
    });
    this.phase = 'boss';
    this.phaseT = 0;
    this.show.skip(); // (dev jumps straight to the boss: never stay in the showcase)
    // the dragon's face (dutch tilt) -> whip to P1's jet, rolled the other way -> the two-shot -> settle
    this.cine.start(4.0, [
      { until: 1.7, target: () => this.dragonFaceTarget(1.95, 0.07) },
      { until: 2.7, target: () => this.leadCineTarget(2.2, -0.08) },
      { until: 3.4, target: () => this.squadCineTarget(1.28, 0.02) },
    ], this.W, this.H);
    const url = sanctumPortrait();
    if (url) this.dragonPortraitUrl = url;
    this.radio.play(this.lines(S_DRAGON_IN));
    this.dragonVoice?.start(); // a growl the moment he shows up
    this.hostApi.sound.playShmupMusic(true);
    this.dragonVoice?.cry();
    this.hostApi.sound.playDragonWings(4, 0.5);
  }

  private damageDragon(dmg: number, owner: number): void {
    const d = this.dragon;
    if (!this.dragonInPlane()) return;
    d.hp -= dmg;
    d.hurt = 0.12;
    const p = this.pilots[owner];
    if (p) p.info.p.score += Math.round(dmg * 5);
    if (!d.halfSaid && d.hp < d.max * 0.5) {
      d.halfSaid = true;
      this.radio.play(this.lines(S_DRAGON_HALF));
      this.dragonVoice?.cry();
    }
    if (d.hp <= 0) this.killDragon();
  }

  private killDragon(): void {
    const d = this.dragon;
    d.mode = 'die';
    this.dragonVoice?.stop();
    d.t = 0;
    d.hp = 0;
    this.bulletsToStars();
    for (const e of this.enemies) if (e.on) this.damageEnemy(e, 9999, 0);
    this.dragonVoice?.cry();
    this.hostApi.sound.playBigExplosion(1);
    this.shake = 16;
    for (const p of this.pilots) p.info.p.score += 50000;
  }

  private go(mode: DragonMode): void {
    this.dragon.mode = mode;
    this.dragon.t = 0;
  }

  private updateDragon(dt: number): void {
    const d = this.dragon;
    if (!d.on) return;
    const W = this.W;
    const u = this.u;
    d.t += dt;
    d.hurt = Math.max(0, d.hurt - dt);
    const hoverX = W * (this.portrait ? 0.66 : 0.72);
    const rage = d.hp < d.max * 0.5 ? 1 : 0;
    const ease = (cur: number, to: number, k: number) => cur + (to - cur) * Math.min(1, dt * k);
    const mouth = () => (d.frame ? { x: d.frame.mouthX, y: d.frame.mouthY } : { x: d.x - 120 * u, y: d.y - 20 * u });
    // reinforcement scouts (capsule carriers) during the fight
    if (d.mode !== 'die' && d.mode !== 'gone' && d.mode !== 'enter') {
      d.reinforceT -= dt;
      if (d.reinforceT <= 0) {
        d.reinforceT = 17;
        this.scoutSquad(R() < 0.5 ? 0.15 : 0.85, 5, 0.05);
        this.later(2, () => {
          const e = this.spawnEnemy('gunship', this.W + 100 * this.u, this.bandY(R() < 0.5 ? 0.12 : 0.88));
          if (e) {
            e.sx = this.W * 0.86;
            e.sy = e.y;
            e.fireT = 3;
          }
        });
      }
    }
    switch (d.mode) {
      case 'enter': {
        // climbs out of the gorge far behind the flight plane, gliding in to the hover spot
        const k = clamp(d.t / 4, 0, 1);
        d.x = ease(d.x, hoverX, 1.2);
        d.y = ease(d.y, this.bandY(0.45), 1.5);
        d.depthK = 1 - smooth(0, 1, k);
        d.pitch = 0.25 * (1 - k);
        if (d.t > 4.2) {
          d.depthK = 0;
          this.go('hover');
          d.fireT = 1.2;
        }
        break;
      }
      case 'hover': {
        const tgt = this.nearestPilot(d.x, d.y);
        d.ty = clamp((tgt?.y ?? this.H / 2) * 0.6 + this.bandY(0.45) * 0.4, this.bandY(0.2), this.bandY(0.8));
        d.x = ease(d.x, hoverX + Math.sin(this.time * 0.6) * W * 0.04, 1.5);
        d.y = ease(d.y, d.ty + Math.sin(this.time * 1.3) * 26 * u, 1.2);
        d.depthK = ease(d.depthK, 0, 3);
        d.pitch = ease(d.pitch, clamp((d.ty - d.y) * -0.002, -0.2, 0.2), 3);
        d.jaw = ease(d.jaw, 0, 6);
        d.glow = ease(d.glow, 0, 4);
        d.fireT -= dt;
        if (d.fireT <= 0 && this.combatOn()) {
          d.fireT = (1.1 - rage * 0.3) * FIRE_REST;
          const m = mouth();
          this.fan(m.x, m.y, 3, 0.3, 230, 0, undefined, 7);
        }
        if (d.t > 1.8 - rage * 0.5) {
          const order: DragonMode[] = ['barrage', 'laserWarn', 'barrage', 'diveOut'];
          const next = order[d.cycle % order.length];
          d.cycle++;
          if (next === 'laserWarn') {
            const m = mouth();
            const aim = this.aimAt(m.x, m.y);
            const dir = R() < 0.5 ? -1 : 1;
            // 45 deg arc centred on the target, sweeping through it
            d.laserA0 = aim - dir * (Math.PI / 8);
            d.laserA1 = aim + dir * (Math.PI / 8);
            d.laserAng = d.laserA0;
            this.dragonVoice?.cry();
          }
          if (next === 'barrage') {
            d.fireT = 0.2;
            d.fireT2 = 0;
          }
          this.go(next);
        }
        break;
      }
      case 'laserWarn': {
        // 0.7 s telegraph: the jaw opens and the throat glows
        d.jaw = ease(d.jaw, 1, 8);
        d.glow = clamp(d.t / 0.7, 0, 1);
        d.y = ease(d.y, d.ty, 1);
        if (d.t >= 0.7) {
          this.go('laser');
          this.shake = Math.max(this.shake, 6);
          this.hostApi.sound.playBigExplosion(0.4);
        }
        break;
      }
      case 'laser': {
        const dur = 1.5;
        const k = clamp(d.t / dur, 0, 1);
        d.laserAng = d.laserA0 + (d.laserA1 - d.laserA0) * smooth(0, 1, k);
        d.glow = 1;
        d.jaw = 1;
        // beam hit test: distance from each jet to the ray from the mouth
        const m = mouth();
        const cx = Math.cos(d.laserAng);
        const cy = Math.sin(d.laserAng);
        const hw = (this.portrait ? 18 : 24) * u;
        for (const p of this.pilots) {
          if (p.state !== 'fly' || p.invuln > 0) continue;
          const burnt = shapeDots(jetShape('side', p, u)).some((q) => (q.x - m.x) * cx + (q.y - m.y) * cy >= 0 && Math.abs((q.x - m.x) * -cy + (q.y - m.y) * cx) < hw + q.r);
          if (burnt) this.hitPilot(p);
        }
        // the beam also burns away bullets... and nothing of yours
        if (R() < dt * 30) this.sparkBurst(m.x + cx * W * 0.3 * R(), m.y + cy * W * 0.3 * R(), 2, '#f9a8d4', 120);
        if (d.t >= dur) {
          this.go('hover');
          d.fireT = 1.4;
        }
        break;
      }
      case 'barrage': {
        // aimed plasma fans interleaved with a two-armed spiral
        const dur = 3.4;
        d.jaw = ease(d.jaw, 0.6, 6);
        d.glow = ease(d.glow, 0.35, 4);
        d.y = ease(d.y, d.ty + Math.sin(this.time * 1.6) * 30 * u, 1);
        const m = mouth();
        d.fireT -= dt;
        if (d.fireT <= 0) {
          d.fireT = (0.62 - rage * 0.12) * FIRE_REST;
          this.fan(m.x, m.y, 7, 0.75, 220 + rage * 30, 4, undefined, 7);
        }
        d.fireT2 -= dt;
        if (d.fireT2 <= 0) {
          d.fireT2 = 0.14 - rage * 0.02;
          d.spiral += 0.4;
          for (let k = 0; k < 2; k++) this.bullet(m.x, m.y, d.spiral + k * Math.PI, 150, 0, 6);
        }
        if (d.t >= dur) {
          this.go('hover');
          d.fireT = 1.2;
        }
        break;
      }
      case 'diveOut': {
        // stays in the flight plane and rockets off the right edge of the screen, banking hard
        const k = clamp(d.t / 0.9, 0, 1);
        const span = d.frame ? d.frame.spanPx : 500 * u;
        if (d.t < dt * 1.5) this.hostApi.sound.playJetRoar(1.1);
        d.depthK = 0;
        d.x += (160 + 1500 * k * k) * (W / 1280) * dt;
        d.roll = Math.sin(Math.min(1, d.t / 0.7) * Math.PI * 0.5) * 0.45;
        d.pitch = -0.12 * k;
        d.jaw = ease(d.jaw, 0, 6);
        d.glow = ease(d.glow, 0, 4);
        if (R() < dt * 30) this.sparkBurst(d.x - span * 0.3, d.y + (R() - 0.5) * 50 * u, 1, '#e2e8f0', 80);
        if (d.x > W + span * 0.8 || d.t >= 2.5) {
          d.x = W + span * 0.8;
          const tgt = this.nearestPilot(W / 2, this.H / 2);
          d.laneY = clamp(tgt?.y ?? this.H / 2, this.bandY(0.12), this.bandY(0.88));
          this.go('laneWarn');
          this.hostApi.sound.playDragonWings(3, 0.36);
        }
        break;
      }
      case 'laneWarn': {
        // 0.65 s red danger lane; the dragon lines up just off the right edge
        d.depthK = 0;
        d.y = ease(d.y, d.laneY, 4);
        d.roll = ease(d.roll, 0, 4);
        if (d.t >= 0.65) {
          this.go('slam');
          d.depthK = 0;
          d.y = d.laneY;
          d.x = W + (d.frame ? d.frame.spanPx * 0.7 : 400 * u);
          d.pitch = 0;
          d.glow = 0.6;
          this.dragonVoice?.cry();
          this.hostApi.sound.playJetRoar(1.4);
        }
        break;
      }
      case 'slam': {
        // full-speed body slam along the lane
        const vx = Math.max(420, 620 * (W / 1280)) * (1 + rage * 0.15);
        d.x -= vx * dt;
        d.depthK = 0;
        d.jaw = ease(d.jaw, 0.8, 6);
        const b = this.dragonBody();
        if (b) {
          for (const p of this.pilots) {
            if (p.state !== 'fly' || p.invuln > 0) continue;
            if (shapeDots(jetShape('side', p, u)).some((q) => this.hitsDragon(q.x, q.y, q.r))) this.hitPilot(p);
          }
        }
        if (R() < dt * 25) this.sparkBurst(d.x + (R() - 0.3) * 200 * u, d.y + (R() - 0.5) * 60 * u, 2, '#fda4af', 100);
        if (d.x < -(d.frame ? d.frame.spanPx * 0.8 : 500 * u)) {
          this.go('return');
          d.depthK = 1;
          d.x = W * 1.1;
          d.y = this.bandY(0.45);
        }
        break;
      }
      case 'return': {
        const k = clamp(d.t / 2.2, 0, 1);
        d.depthK = 1 - smooth(0, 1, k);
        d.x = ease(d.x, hoverX, 1.6);
        d.y = ease(d.y, this.bandY(0.45), 1.6);
        d.jaw = ease(d.jaw, 0, 6);
        d.glow = ease(d.glow, 0, 4);
        if (d.t >= 2.3) {
          this.go('hover');
          d.fireT = 1.2;
        }
        break;
      }
      case 'die': {
        // multi-stage 3D explosion: blasts ripple over the body as it sinks into the jungle
        d.jaw = 1;
        d.glow = Math.max(0, 1 - d.t);
        d.y += (40 + d.t * 70) * u * dt;
        d.x += 30 * u * dt;
        d.pitch = ease(d.pitch, -0.6, 1);
        d.roll = ease(d.roll, 0.7, 0.8);
        d.hurt = Math.floor(d.t * 14) % 2 === 0 ? 0.12 : 0;
        d.boomT -= dt;
        const b = this.dragonBody();
        if (d.boomT <= 0 && b && d.t < 2.6) {
          d.boomT = 0.11;
          const bx = b.x + (R() - 0.5) * b.rx * 1.8;
          const by = b.y + (R() - 0.5) * b.ry * 1.8;
          this.boom(bx, by, (90 + R() * 90) * u, R() < 0.5 ? 3 : 0, 0.5);
          this.sparkBurst(bx, by, 6, '#fde68a', 260);
          this.hostApi.sound.playShmupBoom(true);
          this.shake = Math.max(this.shake, 8);
        }
        if (d.t > 2.6 && d.t - dt <= 2.6 && b) {
          this.flash = 1;
          this.shake = 22;
          this.boom(b.x, b.y, 520 * u, 2, 1.0);
          this.boom(b.x, b.y, 380 * u, 0, 0.9);
          for (let i = 0; i < 60; i++) this.star(b.x + (R() - 0.5) * b.rx * 2, b.y + (R() - 0.5) * b.ry * 2, 200);
          this.hostApi.sound.playBigExplosion(1);
          this.hostApi.sound.playShmupBoom(true);
        }
        if (d.t > 3.0) {
          d.on = false;
          d.mode = 'gone';
          this.phase = 'outro';
          this.phaseT = 0;
          this.radio.dropQueued(); // (fight chatter: over)
          this.radio.brisk = true;
          this.radio.play(this.lines(S_DRAGON_DOWN));
          this.outro.start(); // the squadron's send-off: three cut shots of them blasting off at jet speed
          this.hostApi.sound.playJetRoar(3);
        }
        break;
      }
      default:
        break;
    }
    if (d.mode !== 'diveOut' && d.mode !== 'die') d.roll = ease(d.roll, 0, 3);
  }

  // ------------------------------------------------------------ update
  update(dt: number): void {
    if (!this.ctx) return;
    this.view();
    if (this.loader) {
      this.loader.update(Math.min(dt, 0.1), this.W, this.H);
      return;
    }
    this.time += dt;
    this.dragonVoice?.update(dt, this.dragon.on && this.dragon.mode !== 'die');
    this.syncHandoff();
    if (this.outro.on) this.outro.update(dt, this.radio.busy);
    if (this.show.on) {
      const wasReleased = this.show.released;
      this.show.update(dt);
      if (this.show.released && !wasReleased) {
        // the dissolve begins: the showcased jet IS P1, already at its slot (the showcase camera ends on the exact
        // gameplay framing), so P1 just takes control there; the wingmen fly in from the left edge as usual
        const lead = this.leadPilot();
        let k = 0;
        for (const p of this.pilots) {
          if (p === lead) {
            const s = this.entrySlot(p);
            p.x = s.x;
            p.y = s.y;
            p.vx = 0;
            p.vy = 0;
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
    this.cine.update(dt, this.W, this.H);
    if (this.phase === 'flight' && this.waveClock < STAGE_LEN && !this.ember.on) this.waveClock += dt;
    this.fadeIn = Math.max(0, this.fadeIn - dt * 1.2);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.shake = Math.max(0, this.shake - dt * 30);
    const want = this.phase === 'outro' || this.phase === 'fade' ? 260 : this.phase === 'boss' ? 70 : 90;
    this.scrollSpeed += (want - this.scrollSpeed) * Math.min(1, dt * 1.2);
    const scrollPx = this.scrollSpeed * this.u * dt;
    this.scroll += scrollPx;
    if (!this.show.on || this.show.released) this.birds.update(dt, scrollPx * BIRD_SCROLL, this.W, this.H, this.u, this.phase === 'intro' || (this.phase === 'flight' && !this.ember.on));
    if (this.phase === 'intro' && this.phaseT > 3.2) {
      this.phase = 'flight';
      this.phaseT = 0;
    }
    for (const e of this.events) {
      if (e.done || this.waveClock < e.t) continue;
      e.done = true;
      if (this.phase === 'outro' || this.phase === 'fade') continue;
      e.run();
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.pending[i].at <= this.time) {
        const run = this.pending[i].run;
        this.pending.splice(i, 1);
        if (this.combatOn()) run();
      }
    }
    // (once the dragon falls, only the farewell is left to say)
    if (this.dragon.mode !== 'die' && this.phase !== 'outro' && this.phase !== 'fade') for (const c of this.radioCues) {
      if (c.done) continue;
      const clock = c.clock === 'stage' ? this.time : this.waveClock;
      if (clock >= c.t) {
        c.done = true;
        this.radio.play(this.lines(c.lines));
      }
    }
    for (const p of this.pilots) {
      const ed = this.hostApi.padEdges(p.info.slotIdx);
      if (this.show.on && !this.show.released) {
        if (ed.skip || ed.bomb) this.show.skip();
        continue;
      }
      if (ed.skip) this.radio.skip();
    }
    this.radio.update(dt);
    this.syncDock(dt);
    if (this.combatOn()) this.syncPilots(dt);

    this.updatePilots(dt);
    this.updateEnemies(dt);
    this.squad.update(dt, this.enemies);
    if (this.eagle.active && this.outro.on) this.eagle.reset(); // (the stage is over: it has gone)
    if (this.eagle.active) {
      this.eagle.update(dt);
      // the 3 minutes before another capsule count from the moment it has flown off
      this.eagleReadyAt = this.time + 180;
    }
    else this.eagle.preload();
    this.updateEmber(dt);
    this.updateDragon(dt);
    this.touchDragon();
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
  }

  private updatePilots(dt: number): void {
    const u = this.u;
    const W = this.W;
    const H = this.H;
    const speed = 400 * u;
    for (const p of this.pilots) {
      p.invuln = Math.max(0, p.invuln - dt);
      p.orbAng += dt * 3.6;
      const ox = p.x;
      const oy = p.y;
      if (p.state === 'enter') {
        p.t += dt;
        const tx = W * (this.portrait ? 0.14 : 0.16);
        const ty = this.slotY(p);
        if (p.t > 0) {
          p.x += (tx - p.x) * Math.min(1, dt * 2.8);
          p.y += (ty - p.y) * Math.min(1, dt * 3);
        }
        if (p.t > 1.1 && Math.abs(p.x - tx) < 30 * u) {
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
        p.x = clamp(p.x, 40 * u, W - 70 * u);
        p.y = clamp(p.y, this.skyY, H - 26 * u);
        if (this.phase === 'outro' || this.phase === 'fade') {
          // descent into Chitwan: the squadron banks down and away to the right
          p.x += 220 * u * dt * clamp(this.phaseT - 2, 0, 3);
          p.y += 40 * u * dt;
        }
        const held = this.hostApi.chargeHeld(p.info.slotIdx);
        if (this.combatOn()) {
          this.firePilot(p, dt);
          if (held) p.charge = this.hostApi.infiniteBombs ? 1 : Math.min(1, p.charge + dt / 1.1);
          else if (p.wasHeld) this.releaseCharge(p);
        } else p.charge = 0;
        p.wasHeld = held;
      }
      const ivx = (p.x - ox) / Math.max(dt, 1e-4);
      const ivy = (p.y - oy) / Math.max(dt, 1e-4);
      p.vx += (ivx - p.vx) * Math.min(1, dt * 10);
      p.vy += (ivy - p.vy) * Math.min(1, dt * 10);
    }
    this.dragX = 0;
    this.dragY = 0;
    // capsules drift back with the scroll; a jet nearby pulls them in
    for (const c of this.caps) {
      if (!c.on) continue;
      c.t += dt;
      const near = this.nearestPilot(c.x, c.y);
      if (near && near.state === 'fly') {
        const dx = near.x - c.x;
        const dy = near.y - c.y;
        const dd = Math.hypot(dx, dy) || 1;
        if (dd < 140 * u) {
          c.vx += (dx / dd) * 900 * u * dt;
          c.vy += (dy / dd) * 900 * u * dt;
        }
        if (dd < 36 * u) {
          c.on = false;
          this.grab(near, c.kind);
          continue;
        }
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.y < this.skyY || c.y > H - 24 * u) c.vy = -c.vy;
      c.vx += (-60 * u - c.vx) * Math.min(1, dt * 0.8);
      c.vy *= 1 - Math.min(1, dt * 0.3);
      if (c.x < -40 * u) c.on = false;
    }
  }

  private updateEnemies(dt: number): void {
    const u = this.u;
    const W = this.W;
    const d = this.diff;
    for (const e of this.enemies) {
      if (!e.on) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      const firing = e.x < W * 0.96 && e.x > W * 0.25 && this.combatOn();
      switch (e.type) {
        case 'scout': {
          e.x += e.vx * dt;
          if (e.path === 0) {
            const ny = e.sy + Math.sin(e.t * 2.4 + e.b) * e.a;
            e.vy = (ny - e.y) / Math.max(dt, 1e-4);
            e.y = ny;
          }
          e.fireT -= dt;
          if (e.fireT <= 0 && firing) {
            e.fireT = (2.6 - 0.7 * d + R() * 1.0) * FIRE_REST;
            this.bullet(e.x - e.r, e.y, this.aimAt(e.x, e.y), 190 + 60 * d, 0, 6);
          }
          if (e.x < -60 * u) e.on = false;
          break;
        }
        case 'needle': {
          if (e.t < 0) break;
          if (e.t < 1.0) {
            const k = Math.min(1, dt * 3.2);
            e.vx += ((e.sx - e.x) * 2.8 - e.vx) * k;
            e.vy += ((e.sy - e.y) * 2.8 - e.vy) * k;
          } else if (e.t < 1.5) {
            e.vx *= 1 - Math.min(1, dt * 5);
            e.vy *= 1 - Math.min(1, dt * 5);
            if (e.fireT2 > 0 && this.turns.take()) {
              e.fireT2 = 0;
              const aim = this.aimAt(e.x, e.y);
              this.fan(e.x - e.r, e.y, 3, 0.3, 240 + 50 * d, 1, aim, 6);
              this.later(0.14, () => e.on && this.fan(e.x - e.r, e.y, 3, 0.3, 240 + 50 * d, 1, aim, 6));
            }
          } else {
            // dash away to the left past the jets
            e.vx += (-720 * u - e.vx) * Math.min(1, dt * 2.5);
            e.vy *= 1 - Math.min(1, dt * 2);
          }
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.t > 2 && e.x < -80 * u) e.on = false;
          break;
        }
        case 'gunship': {
          const hold = 8.5;
          if (e.t < 2) {
            const k = e.t / 2;
            e.x = W + 100 * u + (e.sx - W - 100 * u) * (1 - (1 - k) ** 3);
          } else if (e.t < 2 + hold) {
            e.y = e.sy + Math.sin((e.t - 2) * 0.9) * 30 * u;
            e.fireT -= dt;
            e.fireT2 -= dt;
            if (e.fireT <= 0 && firing && this.turns.take()) {
              e.fireT = (1.45 - 0.45 * d) * FIRE_REST;
              e.a += 0.23;
              // spread volley toward the jets, offset each time so the gaps move
              this.fan(e.x - e.r * 0.8, e.y + 8 * u, 9 + Math.round(5 * d), 1.1, 160 + 40 * d, 4, Math.PI + Math.sin(e.a) * 0.15, 6);
            }
            if (e.fireT2 <= 0 && firing && this.turns.take()) {
              e.fireT2 = 2.2 * FIRE_REST;
              this.fan(e.x - e.r, e.y, 3, 0.3, 250 + 60 * d, 2, undefined, 7);
            }
          } else {
            e.x -= 90 * u * dt;
            if (e.x < -120 * u) e.on = false;
          }
          break;
        }
        case 'saucer': {
          e.ang += dt * 1.1;
          if (e.t < 2.4) {
            const k = e.t / 2.4;
            e.x = W + 120 * u + (e.sx - W - 120 * u) * (1 - (1 - k) ** 3);
            e.y = e.sy;
          } else if (e.t < 17) {
            e.y = e.sy + Math.sin((e.t - 2.4) * 0.7) * (this.H * 0.18);
            const cyc = (e.t - 2.4) % 5;
            e.fireT -= dt;
            if (cyc < 2.4) {
              if (e.fireT <= 0) {
                e.fireT = 0.2;
                e.a += 0.34;
                for (let k = 0; k < 2; k++) this.bullet(e.x, e.y, e.a + k * Math.PI, 150 + 30 * d, 4, 6);
              }
            } else if (cyc > 3 && e.fireT <= 0 && this.turns.take()) {
              e.fireT = 0.95;
              const off = R() * TAU;
              this.ring(e.x, e.y, 22, 150 + 40 * d, 0, off, 6);
              this.ring(e.x, e.y, 14, 105 + 30 * d, 1, off + Math.PI / 14, 6);
            }
          } else {
            e.x += 120 * u * dt;
            e.y -= 60 * u * dt;
            if (e.x > W + 160 * u) e.on = false;
          }
          break;
        }
      }
      for (const p of this.pilots) {
        if (e.on && p.state === 'fly' && p.invuln <= 0 && (p.x - e.x) ** 2 + (p.y - e.y) ** 2 < (e.r * 2.6 + 80 * u) ** 2 && shapesTouch(this.enemyShape(e), jetShape('side', p, u))) this.hitPilot(p);
        // orb pods grind anything they touch
        for (let k = 0; k < p.orbs && p.state === 'fly'; k++) {
          const o = this.orbPos(p, k);
          if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 < (e.r + 12 * u) ** 2) this.damageEnemy(e, 22 * dt, p.idx);
        }
      }
    }
  }

  /** flying into the Sanctum Dragon hurts, whatever it is doing (its slam has its own check) */
  private touchDragon(): void {
    if (!this.dragonInPlane() || this.dragon.mode === 'slam' || this.dragon.mode === 'return') return;
    for (const p of this.pilots) if (p.state === 'fly' && p.invuln <= 0 && shapeDots(jetShape('side', p, this.u)).some((q) => this.hitsDragon(q.x, q.y, q.r * 0.6))) this.hitPilot(p);
  }

  private updateShots(dt: number): void {
    const u = this.u;
    const W = this.W;
    const H = this.H;
    const dHit = this.dragonInPlane();
    const eHit = this.ember.exposed;
    /** the wings, noses and tails that stick out of an enemy's round core */
    const hitsOutline = (e: Enemy, x: number, y: number, r: number) => (x - e.x) ** 2 + (y - e.y) ** 2 < (e.r * 2.6 + r) ** 2 && dotTouches(this.enemyShape(e), x, y, r);
    for (const s of this.shots) {
      if (!s.on) continue;
      s.t += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.kind === 1) s.r += 34 * u * dt; // the wave-laser crescent widens as it travels
      if (s.x > W + 40 || s.y < -40 || s.y > H + 40) {
        s.on = false;
        continue;
      }
      for (const e of this.enemies) {
        if (!e.on || e.x > W + e.r) continue;
        const rr = e.r + s.r;
        if ((s.x - e.x) ** 2 + ((s.y - e.y) * (s.kind === 1 ? 0.55 : 1)) ** 2 < rr * rr || (s.kind !== 1 && hitsOutline(e, s.x, s.y, 5 * u))) {
          if (s.kind === 1) {
            if (e.lastHit >= s.id) continue; // a wave hits each enemy once
            e.lastHit = s.id;
            this.damageEnemy(e, s.dmg, s.owner);
            continue;
          }
          this.damageEnemy(e, s.dmg, s.owner);
          s.on = false;
          this.sparkBurst(s.x, s.y, 2, '#fde68a', 140);
          break;
        }
      }
      if (!s.on) continue;
      if (eHit && this.ember.hits(s.x, s.y, s.kind === 1 ? s.r * 0.5 : 4 * u)) {
        if (s.kind === 1) {
          if (this.emberBeam < s.id) {
            this.emberBeam = s.id;
            this.damageEmber(s.dmg, s.owner);
          }
        } else {
          this.damageEmber(s.dmg, s.owner);
          s.on = false;
          this.sparkBurst(s.x, s.y, 2, '#fdba74', 140);
        }
        continue;
      }
      if (dHit && this.hitsDragon(s.x, s.y, s.kind === 1 ? s.r * 0.5 : 4 * u)) {
        if (s.kind === 1) {
          if (this.dragon.lastBeam < s.id) {
            this.dragon.lastBeam = s.id;
            this.damageDragon(s.dmg, s.owner);
          }
        } else {
          this.damageDragon(s.dmg, s.owner);
          s.on = false;
          this.sparkBurst(s.x, s.y, 2, '#f9a8d4', 140);
        }
      }
    }
    // charge beams: big piercing plasma balls (enemy bullets fly on through them)
    for (const b of this.beams) {
      if (!b.on) continue;
      b.t += dt;
      b.x += 1300 * u * dt;
      if (b.x - b.r > W) {
        b.on = false;
        continue;
      }
      for (const e of this.enemies) {
        if (!e.on || e.lastHit >= b.id) continue;
        if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < (e.r + b.r) ** 2 || hitsOutline(e, b.x, b.y, b.r * 0.8)) {
          e.lastHit = b.id;
          this.damageEnemy(e, b.dmg, b.owner);
          this.sparkBurst(e.x, e.y, 8, '#e9d5ff', 220);
        }
      }
      if (eHit && this.emberBeam < b.id && this.ember.hits(b.x, b.y, b.r * 0.6)) {
        this.emberBeam = b.id;
        this.damageEmber(b.dmg, b.owner);
        this.boom(b.x, b.y, b.r * 3, 2, 0.4);
      }
      if (dHit && this.dragon.lastBeam < b.id && this.hitsDragon(b.x, b.y, b.r * 0.6)) {
        this.dragon.lastBeam = b.id;
        this.damageDragon(b.dmg, b.owner);
        this.boom(b.x, b.y, b.r * 3, 2, 0.4);
      }
    }
    // homing wingman missiles
    const df = eHit ? this.ember.frame : this.dragon.frame;
    for (const m of this.missiles) {
      if (!m.on) continue;
      m.life += dt;
      let tx = m.x + 400 * u;
      let ty = m.y;
      let best = Infinity;
      for (const e of this.enemies) {
        if (!e.on || e.x > W) continue;
        const dd = (e.x - m.x) ** 2 + (e.y - m.y) ** 2;
        if (dd < best) {
          best = dd;
          tx = e.x;
          ty = e.y;
        }
      }
      if ((dHit || eHit) && df) {
        const dd = (df.chestX - m.x) ** 2 + (df.chestY - m.y) ** 2;
        if (dd < best) {
          tx = df.chestX;
          ty = df.chestY;
        }
      }
      const spd = 580 * u;
      const wantA = Math.atan2(ty - m.y, tx - m.x);
      let cur = Math.atan2(m.vy, m.vx);
      let dh = wantA - cur;
      while (dh > Math.PI) dh -= TAU;
      while (dh < -Math.PI) dh += TAU;
      cur += clamp(dh, -7 * dt, 7 * dt);
      const v = Math.min(spd, Math.hypot(m.vx, m.vy) + 900 * u * dt);
      m.vx = Math.cos(cur) * v;
      m.vy = Math.sin(cur) * v;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life > 2.6 || m.x > W + 40 || m.x < -40 || m.y < -40 || m.y > H + 40) {
        m.on = false;
        continue;
      }
      for (const e of this.enemies) {
        if (e.on && ((m.x - e.x) ** 2 + (m.y - e.y) ** 2 < (e.r + 6 * u) ** 2 || hitsOutline(e, m.x, m.y, 5 * u))) {
          this.damageEnemy(e, 4, m.owner);
          this.boom(m.x, m.y, 40 * u, 0, 0.35);
          m.on = false;
          break;
        }
      }
      if (m.on && eHit && this.ember.hits(m.x, m.y, 4 * u)) {
        this.damageEmber(4, m.owner);
        this.boom(m.x, m.y, 40 * u, 0, 0.35);
        m.on = false;
      }
      if (m.on && dHit && this.hitsDragon(m.x, m.y, 4 * u)) {
        this.damageDragon(4, m.owner);
        this.boom(m.x, m.y, 40 * u, 0, 0.35);
        m.on = false;
      }
    }
  }

  private updateBullets(dt: number): void {
    const u = this.u;
    const W = this.W;
    const H = this.H;
    let live = 0;
    const shapes = new Map(this.pilots.map((p) => [p, jetShape('side', p, u)] as const));
    for (const b of this.bullets) {
      if (!b.on) continue;
      live++;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -40 || b.x > W + 60 || b.y < -40 || b.y > H + 20) {
        b.on = false;
        continue;
      }
      for (const p of this.pilots) {
        if (p.state !== 'fly') continue;
        // orb pods soak bullets
        let soaked = false;
        for (let k = 0; k < p.orbs; k++) {
          const o = this.orbPos(p, k);
          if ((o.x - b.x) ** 2 + (o.y - b.y) ** 2 < (14 * u + b.r) ** 2) {
            soaked = true;
            break;
          }
        }
        if (soaked) {
          b.on = false;
          this.star(b.x, b.y, 50);
          break;
        }
        const near = 85 * u + b.r + Math.hypot(b.vx, b.vy) * dt;
        const shape = shapes.get(p);
        if (p.invuln > 0 || !shape || (p.x - b.x) ** 2 + (p.y - b.y) ** 2 > near * near) continue;
        if (shapesTouch([bulletShape(b, dt)], shape)) {
          b.on = false;
          this.hitPilot(p);
          break;
        }
      }
    }
    this.liveBullets = live;
  }

  private updateFx(dt: number): void {
    const u = this.u;
    for (const s of this.stars) {
      if (!s.on) continue;
      s.t += dt;
      if (s.t < 0.35) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        continue;
      }
      const p = this.nearestPilot(s.x, s.y);
      if (!p) {
        s.on = false;
        continue;
      }
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const dd = Math.hypot(dx, dy) || 1;
      const v = Math.min(1600, 300 + s.t * 1100) * u;
      s.x += (dx / dd) * v * dt;
      s.y += (dy / dd) * v * dt;
      if (dd < 24 * u) {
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
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    if (this.shake > 0) ctx.translate((R() - 0.5) * this.shake, (R() - 0.5) * this.shake);
    this.cine.apply(ctx, W, H); // boss-intro camera (identity in gameplay)
    this.drawBackground(ctx);
    this.birds.draw(ctx);
    const em = this.ember.on && this.ember.render();
    if (em && this.ember.behind) this.ember.draw(ctx);
    const d = this.dragon;
    let frame: SanctumFrame | null = null;
    if (d.on) {
      const depth = this.dragonDepth();
      const w = sanctumUnproject(d.x, d.y, depth, W, H);
      frame = renderSanctum(W, H, 1 / 60, {
        x: w.x, y: w.y, depth, yaw: d.mode === 'slam' ? -0.2 : 0, pitch: d.pitch, roll: d.roll,
        flapRate: d.mode === 'slam' ? 0.4 : d.mode === 'laser' ? 0.6 : d.mode === 'diveOut' || d.mode === 'return' ? 1.5 : 1,
        flapAmp: d.mode === 'laser' ? 0.25 : 0.45,
        glide: d.mode === 'slam' || d.mode === 'die' ? 1 : 0,
        jaw: d.jaw, glow: d.glow,
        hurt: d.hurt > 0 && Math.floor(this.time * 16) % 2 === 0 ? 1 : 0,
        fogColor: this.skyColors().fog,
      });
      d.frame = frame;
      // deep (behind the hills' haze) vs in the flight plane
      if (frame && d.depthK >= 0.35) ctx.drawImage(frame.canvas, 0, 0, frame.srcW, frame.srcH, 0, 0, W, H);
    }
    this.drawForeground(ctx);
    if (d.on && d.mode === 'laneWarn') this.drawLane(ctx);
    this.drawEnemies(ctx);
    if (em && !this.ember.behind) this.ember.draw(ctx);
    if (frame && d.depthK < 0.35) {
      ctx.drawImage(frame.canvas, 0, 0, frame.srcW, frame.srcH, 0, 0, W, H);
      if (d.glow > 0.05) this.drawMouthGlow(ctx, frame);
    }
    if (d.on && d.mode === 'laser' && frame) this.drawLaser(ctx, frame);
    this.drawCapsules(ctx);
    this.drawShots(ctx);
    if (!this.show.on || this.show.released) this.drawPilots(ctx); // the showcase renders the squadron itself
    this.eagle.draw(ctx);
    this.drawBullets(ctx);
    this.drawStarsAndFx(ctx);
    ctx.restore();
    this.cine.drawBars(ctx, W, H);
    if (this.show.on) {
      this.syncHandoff();
      this.show.draw(ctx, W, H, this.u, this.time);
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
  }

  private drawLane(ctx: CanvasRenderingContext2D): void {
    const d = this.dragon;
    const h = (this.portrait ? 120 : 150) * this.u;
    const blink = Math.floor(d.t * 10) % 2 === 0;
    ctx.save();
    ctx.fillStyle = `rgba(239,68,68,${blink ? 0.32 : 0.18})`;
    ctx.fillRect(0, d.laneY - h / 2, this.W, h);
    ctx.fillStyle = 'rgba(254,202,202,0.9)';
    ctx.fillRect(0, d.laneY - h / 2, this.W, 2);
    ctx.fillRect(0, d.laneY + h / 2 - 2, this.W, 2);
    if (blink) {
      ctx.font = `${Math.round(16 * this.u * this.hk * 0.8)}px "Press Start 2P", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fee2e2';
      ctx.fillText('!! DANGER !!', this.W / 2, d.laneY);
    }
    ctx.restore();
  }

  private drawMouthGlow(ctx: CanvasRenderingContext2D, f: SanctumFrame): void {
    const d = this.dragon;
    const r = f.spanPx * (0.05 + 0.08 * d.glow) * (0.9 + 0.2 * Math.sin(this.time * 40));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(f.mouthX, f.mouthY, 0, f.mouthX, f.mouthY, r);
    g.addColorStop(0, `rgba(255,255,255,${0.9 * d.glow})`);
    g.addColorStop(0.35, `rgba(244,114,182,${0.7 * d.glow})`);
    g.addColorStop(1, 'rgba(168,85,247,0)');
    ctx.fillStyle = g;
    ctx.fillRect(f.mouthX - r, f.mouthY - r, r * 2, r * 2);
    if (d.mode === 'laserWarn') {
      // aim guide along where the sweep starts
      ctx.strokeStyle = `rgba(255,120,180,${0.25 + 0.35 * d.glow})`;
      ctx.setLineDash([10 * this.u, 8 * this.u]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(f.mouthX, f.mouthY);
      ctx.lineTo(f.mouthX + Math.cos(d.laserA0) * this.W * 1.5, f.mouthY + Math.sin(d.laserA0) * this.W * 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLaser(ctx: CanvasRenderingContext2D, f: SanctumFrame): void {
    const d = this.dragon;
    const len = this.W * 1.6;
    const hw = (this.portrait ? 18 : 24) * this.u * (0.9 + 0.2 * Math.sin(this.time * 50));
    ctx.save();
    ctx.translate(f.mouthX, f.mouthY);
    ctx.rotate(d.laserAng);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, -hw * 1.8, 0, hw * 1.8);
    g.addColorStop(0, 'rgba(168,85,247,0)');
    g.addColorStop(0.3, 'rgba(236,72,153,0.6)');
    g.addColorStop(0.5, 'rgba(255,245,250,0.98)');
    g.addColorStop(0.7, 'rgba(236,72,153,0.6)');
    g.addColorStop(1, 'rgba(168,85,247,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, -hw * 1.8, len, hw * 3.6);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, hw * 1.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawEnemies(ctx: CanvasRenderingContext2D): void {
    if (!this.buildEnemySprites()) return;
    // the 3D aircraft (without 3D the old sprites stand in)
    const frame = this.squad.render(this.W, this.H, this.enemies);
    if (frame) {
      this.squad.drawSmoke(ctx);
      frame.draw(ctx);
    }
    const u = this.u;
    const fl = this.flameSprite;
    for (const e of this.enemies) {
      if (!e.on || (e.type === 'needle' && e.t < 0)) continue;
      const spr = this.enemyFrames[ENEMY_FRAME[e.type]];
      const as3d = frame !== null && e.kind !== null;
      const dw = e.r * ENEMY_DRAW_K[e.type];
      const dh = dw * (spr.height / spr.width);
      // nose-left sprites pitch with their climb / dive; the spiked saucer spins slowly
      const rot = e.type === 'saucer' ? Math.sin(e.ang) * 0.25 : clamp(-e.vy * 0.0016, -0.3, 0.3);
      if (!as3d) {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(rot);
        if (fl && e.type !== 'saucer') {
          // engine glow trailing to the right (behind)
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.5 + 0.25 * Math.sin(this.time * 40 + e.sy);
          const fh = dh * (e.type === 'gunship' ? 0.16 : 0.2);
          const flen = dw * (0.35 + 0.08 * Math.sin(this.time * 33 + e.sx));
          ctx.scale(-1, 1);
          ctx.drawImage(fl, -dw * 0.45 - flen, -fh / 2, flen, fh);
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
      if ((e.type === 'gunship' || e.type === 'saucer') && e.hp < e.max) {
        const w = e.r * 1.6;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(e.x - w / 2, e.y - e.r - 12 * u, w, 4 * u);
        ctx.fillStyle = '#f87171';
        ctx.fillRect(e.x - w / 2, e.y - e.r - 12 * u, w * clamp(e.hp / e.max, 0, 1), 4 * u);
      }
    }
  }

  private drawCapsules(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    for (const c of this.caps) {
      if (!c.on) continue;
      const pulse = 1 + Math.sin(c.t * 8) * 0.08;
      const w = 34 * u * pulse;
      const h = 22 * u * pulse;
      const col = CAP_COLORS[c.kind];
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
      g.addColorStop(0, col + 'aa');
      g.addColorStop(1, col + '00');
      ctx.fillStyle = g;
      ctx.fillRect(-w, -w, w * 2, w * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#0b1020';
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = col;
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
    for (const s of this.shots) {
      if (!s.on) continue;
      if (s.kind === 1) {
        // wave-laser crescent ")"
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.strokeStyle = 'rgba(34,211,238,0.55)';
        ctx.lineWidth = 7 * u;
        ctx.beginPath();
        ctx.arc(-s.r * 0.6, 0, s.r * 1.2, -0.9, 0.9);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(240,253,255,0.95)';
        ctx.lineWidth = 2.5 * u;
        ctx.stroke();
        ctx.restore();
        continue;
      }
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.vy, s.vx));
      ctx.fillStyle = 'rgba(250,204,21,0.55)';
      ctx.fillRect(-11 * u, -3.5 * u, 22 * u, 7 * u);
      ctx.fillStyle = '#fff7c2';
      ctx.fillRect(-9 * u, -1.8 * u, 18 * u, 3.6 * u);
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
    for (const b of this.beams) {
      if (!b.on) continue;
      // trailing plasma comet
      const g = ctx.createLinearGradient(b.x - b.r * 4, 0, b.x + b.r, 0);
      g.addColorStop(0, 'rgba(168,85,247,0)');
      g.addColorStop(0.7, 'rgba(192,132,252,0.55)');
      g.addColorStop(1, 'rgba(240,230,255,0.95)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(b.x - b.r * 1.5, b.y, b.r * 2.5, b.r * 0.8, 0, 0, TAU);
      ctx.fill();
      const o = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 1.3);
      o.addColorStop(0, 'rgba(255,255,255,1)');
      o.addColorStop(0.4, 'rgba(216,180,254,0.85)');
      o.addColorStop(1, 'rgba(147,51,234,0)');
      ctx.fillStyle = o;
      ctx.fillRect(b.x - b.r * 1.3, b.y - b.r * 1.3, b.r * 2.6, b.r * 2.6);
    }
    ctx.restore();
  }

  private drawPilots(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    for (const p of this.pilots) {
      if (p.state === 'wait') continue;
      if (p.state === 'boom') {
        this.drawJetExplosion(ctx, p);
        continue;
      }
      const blink = p.invuln > 0 && p.state === 'fly' && Math.floor(this.time * 18) % 2 === 0;
      const alpha = blink ? 0.45 : 1;
      const size = 150 * u;
      {
        // every pilot flies the 3D jet in their own paint (P1 purple, P2 red, P3 navy, P4 emerald)
        // afterburner behind the tail (left), longer when boosting forward
        const fl = this.flameSprite;
        if (fl) {
          const boost = clamp(p.vx / 300, 0, 1);
          const len = (34 + 34 * boost + Math.sin(this.time * 50) * 4) * u;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = alpha;
          ctx.drawImage(fl, p.x - size * 0.42 - len, p.y - 7 * u, len, 14 * u);
          ctx.restore();
        }
        const pitch = clamp(-p.vy * 0.0012, -0.35, 0.35);
        const roll = clamp(p.vy * 0.0014, -0.45, 0.45);
        if (!drawJetSide3D(ctx, p.x, p.y, size, pitch, roll, alpha, JET_PAINT[p.info.slotIdx % 4])) this.drawFallbackJet(ctx, p, alpha);
      }
      // charge glow at the nose
      if (p.charge > 0.05 && p.state === 'fly') {
        const r = (8 + 26 * p.charge) * u * (p.charge >= 1 ? 0.9 + 0.2 * Math.sin(this.time * 40) : 1);
        const nx = p.x + 64 * u;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(nx, p.y, 0, nx, p.y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.45, 'rgba(216,180,254,0.75)');
        g.addColorStop(1, 'rgba(147,51,234,0)');
        ctx.fillStyle = g;
        ctx.fillRect(nx - r, p.y - r, r * 2, r * 2);
        ctx.restore();
      }
      // orb pods
      for (let k = 0; k < p.orbs; k++) {
        const o = this.orbPos(p, k);
        const s = 26 * u;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(this.orbSprites[4], o.x - s / 2, o.y - s / 2, s, s);
        ctx.restore();
        ctx.fillStyle = '#f5f3ff';
        ctx.beginPath();
        ctx.arc(o.x, o.y, 4 * u, 0, TAU);
        ctx.fill();
      }
      if (p.state === 'fly') {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = p.info.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4 * u, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (this.pilots.length > 1) {
        ctx.save();
        ctx.font = `${Math.round(8 * u)}px "Press Start 2P", monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = p.info.color;
        ctx.fillText(p.info.label, p.x - 10 * u, p.y - 34 * u);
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
    ctx.moveTo(44 * u, 0);
    ctx.lineTo(-30 * u, -14 * u);
    ctx.lineTo(-20 * u, 0);
    ctx.lineTo(-30 * u, 12 * u);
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
    const frame = p.sheet ? Math.floor(k * 4) : 2 + Math.floor(k * 2);
    const dw = 150 * u;
    const dh = dw * (ch / cw);
    ctx.drawImage(sh, frame * cw, ch, cw, ch, p.x - dw / 2, p.y - dh / 2, dw, dh);
  }

  private drawBullets(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bullets) {
      if (!b.on) continue;
      const s = b.r * 2.6;
      ctx.drawImage(this.orbSprites[b.c], b.x - s / 2, b.y - s / 2, s, s);
    }
  }

  private drawStarsAndFx(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gold = this.orbSprites[2];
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
      ctx.font = `${Math.round(9 * this.u * this.hk * 0.8)}px "Press Start 2P", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = Math.floor(this.time * 1.5) % 2 === 0 ? 'rgba(56,189,248,0.55)' : 'rgba(56,189,248,0.3)';
      ctx.fillText('- SQUAD COMMS -', W / 2, y + h / 2);
      ctx.restore();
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
    ctx.fillRect(0, H * 0.36, W, H * 0.22);
    ctx.textAlign = 'center';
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
    fit('STAGE 3-2', 13 * u, H * 0.42, '#facc15');
    fit('TERAI PURSUIT', 22 * u, H * 0.48, '#ffffff');
    if (TOUCH_UI) {
      fit('AUTO-FIRE - DRAG OR STICK TO FLY', 8 * u, H * 0.525, '#7dd3fc');
      fit('HOLD KICK / JUMP / SPECIAL: CHARGE BEAM', 8 * u, H * 0.555, '#7dd3fc');
    } else {
      fit('AUTO-FIRE - MOVE: ARROWS / STICK / DRAG - SKIP RADIO: Z', 8 * u, H * 0.525, '#7dd3fc');
      fit('HOLD X / SPACE / A (PAD: A / B / X) THEN RELEASE: CHARGE BEAM', 8 * u, H * 0.555, '#7dd3fc');
    }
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
      const wpn = p.wave > 0 ? `WAVE L${p.wave}` : `VULCAN ${['2', '3', '5'][p.spread - 1]}W`;
      ctx.fillText(`${wpn}${p.missiles ? ` +M${p.missiles}` : ''}${p.orbs ? ` +O${p.orbs}` : ''}`, x + 6, y + 18 * u);
      // charge meter
      const mw = colW * 0.52;
      ctx.fillStyle = 'rgba(88,28,135,0.6)';
      ctx.fillRect(x + 6, y + 32 * u, mw, 6 * u);
      ctx.fillStyle = p.charge >= 1 && Math.floor(this.time * 12) % 2 === 0 ? '#ffffff' : '#c084fc';
      ctx.fillRect(x + 6, y + 32 * u, mw * p.charge, 6 * u);
      ctx.fillStyle = '#facc15';
      ctx.textAlign = 'right';
      ctx.fillText(`JET x${p.info.p.lives}`, x + colW - 6, y + 31 * u);
    });
    const barW = Math.min(W * (this.portrait ? 0.8 : 0.5), 560 * u);
    const bx = (W - barW) / 2;
    const by = 8 + 44 * u + 14 * u;
    const d = this.dragon;
    if (d.on && d.mode !== 'die') {
      ctx.fillStyle = 'rgba(2,6,23,0.7)';
      ctx.fillRect(bx - 4, by - 4, barW + 8, 24 * u);
      ctx.fillStyle = '#3f0d16';
      ctx.fillRect(bx, by + 8 * u, barW, 9 * u);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(bx, by + 8 * u, barW * (d.mode === 'enter' ? clamp(d.t / 4, 0, 1) : clamp(d.hp / d.max, 0, 1)), 9 * u);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `${Math.round(7 * u)}px "Press Start 2P", monospace`;
      ctx.fillText(this.dragonInPlane() || d.mode === 'enter' ? 'UDNEY MOMO' : 'UDNEY MOMO  (OUT OF REACH)', W / 2, by - 1);
    } else if (this.ember.on && this.ember.mode !== 'die') {
      const e = this.ember;
      ctx.fillStyle = 'rgba(2,6,23,0.7)';
      ctx.fillRect(bx - 4, by - 4, barW + 8, 24 * u);
      ctx.fillStyle = '#431407';
      ctx.fillRect(bx, by + 8 * u, barW, 9 * u);
      ctx.fillStyle = e.healing ? '#4ade80' : e.raged ? '#ef4444' : '#fb923c';
      ctx.fillRect(bx, by + 8 * u, barW * (e.mode === 'enter' ? clamp(e.t / 5, 0, 1) * (e.hp / e.max) : clamp(e.hp / e.max, 0, 1)), 9 * u);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `${Math.round(7 * u)}px "Press Start 2P", monospace`;
      ctx.fillText(e.healing ? 'PIRO ACHAR  (NAPPING: HEALING!)' : e.behind ? 'PIRO ACHAR  (OUT OF REACH)' : 'PIRO ACHAR', W / 2, by - 1);
    } else if (this.combatOn() && !this.portrait) {
      ctx.fillStyle = 'rgba(2,6,23,0.55)';
      ctx.fillRect(bx, by + 8 * u, barW, 5 * u);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(bx, by + 8 * u, barW * this.progress, 5 * u);
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'center';
      ctx.font = `${Math.round(7 * u)}px "Press Start 2P", monospace`;
      ctx.fillText('STAGE 3-2  TERAI PURSUIT', W / 2, by - 1);
    }
    ctx.restore();
  }
}
