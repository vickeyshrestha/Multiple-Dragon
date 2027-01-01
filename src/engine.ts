import { SoundEngine } from './audio';
import { preloadStageTextures, releaseOtherStageTextures, warmNextStageTextures, warmStageTextures } from './texturePreload';
import { setLoadingHero } from './loadingScreen';
import { promiseStep, ShmupLoader, type WarmStep } from './shmupLoader';
import { chickenModelSettled } from './chicken3d';
import { dragonModelSettled } from './crystalDragon3d';
import { ufoModelSettled } from './ufo3d';
import { tankModelSettled } from './tank3d';
import { policeTruckSettled } from './policeTruck3d';
import { POLICE_ARRIVE, policeGear, policeRoll, policeSpot, policeSteer } from './policeDrive';
import { machineModelSettled } from './heavyMachine3d';
import { heliModelSettled } from './heli3d';
import { getGraphicsSettings, isIPhone, isMaxFeatureOn, applyGraphicsPreset, updateGraphicsSettings, setMaxFeature, MAX_FEATURE_LABELS, type GraphicsPreset, type MaxFeatureKey } from './graphicsSettings';
import { CHARACTER_STORIES, CRYSTALWING_FAREWELL_LINE, getPoliceThanksDialogue, CRYSTALWING_TAUNTS, getBroccoliIntroDialogue, getBroccoliOutroDialogue, getQuesadillaConfessionDialogue, QUESADILLA_MINI_DEFEAT_DIALOGUE } from './characterStories';
import { Foliage3DEngine } from './foliage3d';
import { chickenModelReady, drawChicken3D, ensureChickenModel, type ChickenKind } from './chicken3d';
import { dragonModelReady, ensureDragonModel, renderDragon, unprojectDragonPoint, type DragonAnim, type DragonFrame } from './crystalDragon3d';
import { ensureWindTree } from './windTree';
import { brandLabel, ControllerBrand, detectControllerBrand, DeviceChoice, drawGamepadButtonIcon, GamepadInput, padShortName, pollGamepad, vibrateGamepad } from './gamepad';
import { drawSilhouetteShadow, getFireGlowTexture, isPicture, setDynamicShadowLight, setSoftShadowsByDefault, SpriteBank, HD_GOON, hdGoonFrame, hdGoonPoseScale, SAROJ_ATTACK_DUR, SAROJ_LAND_T, SAROJ_MOVES, sarojFrameAt, sarojFrameStart, type SarojMove, MANOJ_BICYCLE_DUR, manojMoveFor, manojJuggleBall, KIRAN_KICK_DUR, KIRAN_TAUNT_SHORT, kiranMoveFor, ABHAS_KICK_DUR, ABHAS_ARC_DUR, abhasMoveFor, VICKEY_HD_SCALE, vickeyHdFrame, VICKEY_WHISTLE_DUR, VICKEY_TAUNT_DUR, VICKEY_LAUGH_DUR, IDLE_EXTRA_START } from './sprites';
import { airlinerWheelDrop, drawAirliner, setSkyAvoidRects, setSkyImageSource, type AirlineId, type SkyRect } from './skyTraffic';
import { getPalaceLayer, PALACE_X } from './palace';
import { pulseStageCrowd, renderForegroundStreetLamps, renderKathmanduStage, renderPokharaBackdrop, setDistantWaterRenderer, pokharaBossLockX, pokharaTankX, setPokharaTank3DDrawer, setStageFocusX, WORLD_WIDTH } from './stageRenderer';
import { drawUfo3D, drawUfoGroundShadow, ensureUfoModel, ufoPortraitCanvas } from './ufo3d';
import { IronStalker } from './ironStalker';
import { acquireTankRig, drawTank3D, ensureTankModel, releaseTankRig, tankModelReady, type TankRig } from './tank3d';
import { drawPoliceTruck3D, ensurePoliceTruckModel, getPoliceTruckPortrait, POLICE_DEPTH_K, POLICE_ROOF_H, POLICE_TOTAL_H, policeTruckReady, releasePoliceTruckRenderer } from './policeTruck3d';
import { drawMachine3D, ensureMachineModel, MACHINE_DEPTH_K, machineModelReady, releaseMachineRenderer, type MachineKind } from './heavyMachine3d';
import { renderStage3StreetBuilding, renderStage3Elevator, renderStage3Rooftop, preloadStage3ElevAssets } from './stage3Assets';
import { CHITWAN_SLOPE_DROP, CHITWAN_SLOPE_END, CHITWAN_SLOPE_START, CHITWAN_WORLD_MAX, ChitwanCroc, ChitwanRhino, drawChitwanCroc, drawChitwanRhino, getChitwanWalkableBounds, preloadChitwanPaddy, renderChitwanEpilogue, renderChitwanStage } from './stage4Assets';
import { STOMP_LANDS, STOMP_REST, STOMP_WARNING, stompHits } from './quesadillaStomp';
import { FIRE_AT, FIRE_BREATH_TIME, FIRE_END, FIRE_H, FIRE_W, fireBreathFrame } from './quesadillaFire';
import { CROWD_VISIBLE_X, FinaleChants, OPEN_SNOW_X } from './finaleCrowd';
import { STAGE5_WORLD_MAX, STAGE5_ZONE2_START, getQuesadillaCanvas, getStage5WalkableBounds, renderStage5EndingCutscene, renderStage5HimalayasMustang } from './stage5Assets';
import { Stage5World3D } from './stage5_3d';
import { Stage123Mountains3D } from './mountains123_3d';
import { ChitwanWorld3D } from './chitwan3d';
import { UrbanRoad3D } from './urbanRoad3d';
import { PauseMenuView, type PauseConfirm, type PausePage, type PauseRow } from './pauseMenu';
import { ForestRoad3D, hasForestStreet } from './forestRoad3d';
import { GamePersistence } from './supabaseClient';
import { BloodParticle, BloodPool, BreakableProp, Enemy, EnemyType, FighterId, GoonTactic, GoreChunk, GroundItem, HitSpark, ItemType, MachineBrain, Player, SoccerBall } from './types';
import { RetroWaterShader } from './waterShader';
import { consumeGpuReset, gpuStats, resetCanvasCaches } from './canvasReset';
import { guardFrame, guardGpuReset, guardOn, guardReadout, guardRunClosed, guardStageStart } from './memoryGuard';
import { releaseSectionArt } from './sectionMemory';
import { readySection } from './fetchAhead';
import { LEAN_PICTURES } from './picturePool';
import { drawHeli3D, drawHeliGroundShadow, ensureHeliModel, heliModelFailed, heliModelReady, type HeliDrawResult } from './heli3d';
import { ANIMAL_ON_SCREEN_MAX, Wildlife, type WildZone } from './wildlife';
import { drawWindLeaf, ensureWindLeaves, windLeafKinds, windLeavesPending, windLeavesReady } from './windLeaves';
import { drawWild3D, speciesSettled, warmSpecies, wildModelsSettled } from './wildlife3d';
import { warmStageVehicles } from './warm3d';
import { EnemyAnimalReactions, StreetPets } from './streetPets';
import { BearCages } from './bearCages';
import { BirdFlocks, FishSchools, type AmbientHost } from './ambient';
import { BoarStampede } from './boarStampede';
import { TitanoboaCrossing } from './titanoboa';
import { ChitwanCreatures } from './chitwanCreatures';
import { BossCrocs } from './bossCrocs';
import { drawFarCroc, RiverCrocs } from './riverCrocs';
import type { CrocPackHost } from './crocPack';
import { ShmupRadio, type RadioLine } from './shmupRadio';
import { speakerVoice } from './speakerVoices';
import { ensureGunnerSprites, getGunnerCombatFrame, getGunnerWalkFrame, GUNNER_POSE, GUNNER_SCALE, GUNNER_STRIDE_PX, gunnerSpritesReady, type GunnerFrame } from './mercenaryGunner';
/** Which side the head is on in each lying K.O. frame as drawn unflipped: 1 = right, -1 = left. */
/** Final Stage: plays (from the top) for each Quesadilla dialogue line, cut the moment another line shows */
const QUESADILLA_VOICE = '/audio/voice/quesadilla_voice.mp3';
const CANNON_FIRE = '/audio/sfx/cannon_fire.m4a';
/** ?diag=1 in the URL: on-screen GPU / audio health readout (phones have no console) */
const DIAG = typeof location !== 'undefined' && /[?&]diag=1/.test(location.search);
const STAGE_LOAD_TITLE: Record<number, string> = { 1: 'STAGE 1-1', 2: 'STAGE 2-1', 3: 'STAGE 3-1', 4: 'STAGE 4', 5: 'FINAL STAGE' };
const KO_HEAD_SIDE: Record<string, 1 | -1> = {
  'enemy_91_dead.png': 1,
  'enemy_91_dead_sm.png': 1,
  'exp_31.png': 1,
  'punk/punk_28.png': -1,
  'punk/punk_27.png': -1,
  'kala/kala_30.png': -1,
  'kala/kala_31.png': -1,
  'kalyani/kalyani_24.png': 1,
  'kalyani/kalyani_25.png': 1,
  'rekha/rekha_26.png': 1,
  'rekha/rekha_27.png': 1,
  'champa/champa_combat_07.png': 1,
  ...Object.fromEntries(Object.values(HD_GOON).map((id) => [hdGoonFrame(id!, 10), -1 as const])), // HD sheets: head on the left
};
/** pump 0.20 s + raise + locked aim: the whole fair telegraph before the blast */
const GUNNER_WINDUP = 0.65;
import { BloodFx } from './bloodFx';
import { getMonkeyFrame, MONKEY_DRAW_SCALE, type MonkeyAnim } from './monkeyEnemy';
import { setWallStage } from './wallTextures';
import { WeatherSystem } from './weather';
import { drawTalkingPortrait, mouthFor, talkOpen } from './talkingPortrait';
import type { ChapterStage } from './chapterStory';
import { playVideoCutscene } from './videoCutscene';
import { ShmupStage, ensureShmupAssets } from './shmupStage';
import { HYPE_THEMES, drawHypeWord, measureHype } from './hypeText';
import { playStageShout } from './stageShout';
import { SideShmupStage, ensureSideShmupAssets, type SideShmupHost } from './sideShmupStage';
import { ContraStage, ensureContraAssets, type ContraHost } from './contraStage';
/** the disguised alien's voice while the UFO extracts a body */
const ALIEN_EXTRACT_VOICE = '/audio/voice/alien_extract.mp3';

interface ExtraPlayerSlot {
  id: 'player2' | 'player3' | 'player4';
  label: 'P2' | 'P3' | 'P4';
  color: string;
  player: Player;
  fighter: FighterId;
  device: DeviceChoice;
  brand: 'keyboard' | ControllerBrand;
  latestGp: GamepadInput | null;
  usesMainKeys: boolean;
  respawnDropPending: boolean;
  targetEnemy: { id: string; name: string; hp: number; maxHp: number; isBoss: boolean; timer: number } | null;
}

interface StreetTrash {
  /** wind particles: 'leaf' = baked 3D leaf (95%), 'paper' = the old newspaper (5%); 'can' rolls on the ground */
  kind: 'paper' | 'can' | 'leaf';
  /** leaf: which of the four leaves, its tumble progress and size (px) */
  leafKind?: number;
  spin?: number;
  size?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  color: string;
}

interface PendingJoinSlot {
  slotNum: 2 | 3 | 4;
  label: 'P2' | 'P3' | 'P4';
  color: string;
  device: DeviceChoice;
  brand: 'keyboard' | ControllerBrand;
  fighterIdx: number;
  navDirY: number;
  nextNavTime: number;
}

interface WaveZone {
  triggerX: number;
  lockX: number;
  count: number;
  spawned: boolean;
  cleared: boolean;
  isBoss?: boolean;
  bossKind?: 'mini' | 'final';
  /** Stage 1-1 / 2-1 heavy-machinery mini-boss fight (spawns the parked machine instead of goons) */
  machine?: MachineKind;
}

export interface GameCallbacks {
  onGameOver: (stats: { score: number; koCount: number; timeSeconds: number; bossDefeated: boolean }) => void;
  onVictory: (stats: { score: number; koCount: number; timeSeconds: number; bossDefeated: boolean }) => void;
  onExitToMenu?: () => void;
  onGraphicsFilterChange?: (filter: 'none' | 'scanlines' | 'trinitron') => void;
  onDevicesChanged?: (devices: [DeviceChoice, DeviceChoice, DeviceChoice, DeviceChoice]) => void;
  onToggleFullscreen?: () => void;
  onGraphicsSettingsChanged?: () => void;
  onStageReached?: (stage: 1 | 2 | 3 | 4 | 5) => void;
  /** Shows the graphic-novel page before a stage (or the ending's stories) and calls `done` when the player has read it. */
  onStory?: (story: ChapterStage | 'ending', hero: FighterId, done: () => void) => void;
}

const MAX_ACTIVE_ENEMIES = 6;
/** the boss conversation being shown */
type BossCutsceneMode = 'intro' | 'outro' | 'apology' | 'miniOutro' | 'policeThanks';
// Streets-of-Rage style goon AI tuning
const PLAYER_WALK_SPEED = 290;
const GOON_REPOSITION_SPEED_CAP = PLAYER_WALK_SPEED * 0.82; // reposition / circling never outruns the player
const GOON_BACKSTEP_SPEED = PLAYER_WALK_SPEED * 0.95; // face-to-face backstep: 95% of hero walk speed, so you must chase
const GOON_ARENA_MARGIN = 60; // goons repositioning stay inside [cameraX + 60, cameraX + viewW - 60]
const GOON_MAX_HOLD = 2.5; // max seconds a goon stays passive before it is promoted to an attack slot
const GOON_BACKSTAB_RANGE = 360;
const GOON_CONE_DX = 260; // player's front threat cone: in front, |dx| < 260 ...
const GOON_CONE_DZ = 36; // ... and |dz| < 36
const GOON_SAFE_STANDOFF = 320; // committed retreat ends (-> flank detour) past this distance
const GOON_FLANK_MIN_DZ = 65; // flank detour lane sits 65-95px above/below the player's lane
const GOON_FLANK_MAX_DZ = 95;
const GOON_FLANK_SAFE_DX = 130; // horizontal separation kept while sidestepping, clear of the punch hitbox
const GOON_MAX_ATTACKERS = 2;
const GOON_ATTACK_STATES = ['windup', 'punch', 'kick', 'baton', 'sweep', 'flying', 'slam', 'charge'];
const NEWS_HELI_LINES = [
  'Who IS this big guy?!',
  'What is he doing at the Palace?!',
  'Someone help our hero Saroj!',
  'LIVE: Giant man throwing hands!',
  'Is that Vickey Dai?! Wait—no!',
  'Camera crew, zoom in on him!',
  'Breaking News: Momos in danger!',
];
const TANK_POLICE_LINES = [
  'Nepal Police here! Stop this clone!',
  'Surrender now, Vickey Twin!',
  'Hands up! Leave Pokhara alone!',
  'Target locked! Firing warning shot!',
  'Step away from Lakeside, clone!',
];
const Z_HIT_TOLERANCE = 44;
const GRAVITY = 1550;

// Stage 1 Left Lane Vehicle Hazard (public/sprites/hazard, built by scratch/process_hazards_bhim.py)
type KtmVehicle = 'microbus' | 'maruti' | 'taxi';
const KTM_VEHICLES: KtmVehicle[] = ['microbus', 'maruti', 'taxi'];
const HAZARD_INTERVAL = 15;
const HAZARD_WARN = 2.5;
/** Enemy AI tempo multiplier (~13% faster reactions, attack cadence and evasion than the original tuning). */
const AI_TEMPO = 1.13;
/** Street goons (not bosses): a touch calmer than AI_TEMPO, so their attack cadence and recovery give a little more room. */
const GOON_TEMPO = 1.02;
/** after a knockdown: seconds of protection once back on his feet (no blink); ends early when he attacks */
const WAKE_GRACE = 0.7;
/** Rekha / Kalyani: mid-range leap window (px) and the chance per ~0.5 s decision while inside it. */
const LADY_LEAP_MIN = 140;
const LADY_LEAP_MAX = 260;
const LADY_LEAP_CHANCE = 0.38;
/** World x of the Stage 1 end-of-level roadblock car (breakable 'sf_bonus_car'): traffic stops once it is in view. */
const STAGE1_ROADBLOCK_X = 7910;
const HAZARD_VEH_SCALE = 0.75;
/** Half body length in stored sprite px (frames are padded so the body centre is the image centre). */
const HAZARD_BODY_HALF: Record<KtmVehicle, number> = { microbus: 250, maruti: 232, taxi: 278 };
/** Bhatbhate Bhim Harley: half bike length in stored px, pass speed. */
const BHIM_BIKE_HALF = 190;
const BHIM_BIKE_SPEED = 640;

interface HazardParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  kind: 0 | 1 | 2; // 0 gray dust, 1 brown dust, 2 spark
}
/** Police Special pickup truck render scale (0.90 = 10% smaller than the original) */
const POLICE_TRUCK_SCALE = 0.9;
/** Truck centre x inside every special/l1_*.png frame (one bumper/ground-keyed window). */
const L1_PICKUP_ANCHOR_X = 250;



/** Crater decal ground alignment: vertical perspective squash + street tilt (radians, ~-5 degrees). */
const CRATER_SQUASH_Y = 0.78;
const CRATER_ROAD_TILT = (-5 * Math.PI) / 180;

/** Special-attack blast particle kinds */
const BFX = { FLASH: 0, RING: 1, SMOKE: 2, SPARK: 3, FIREBALL: 4, CHUNK: 5, PILLAR: 6, EMBER: 7, DUST: 8, DISTORT: 9 } as const;
interface BlastFx {
  k: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  vr: number;
  g: number;
  floor: number;
  c: number;
  grow: number;
}

/** Enemy states that count as an active attack (attack-slot bookkeeping). */
const ATTACKING_STATES: ReadonlySet<string> = new Set(GOON_ATTACK_STATES);

const BLOOD_PALETTE = ['#dc2626', '#991b1b', '#ef4444', '#7f1d1d'];

/** player health pool (doubled from the original 100) */
export const PLAYER_MAX_HP = 200;

/** Stage 1-1 (about 9600 px): windy first half, thunderstorm and rain from here on */
const STAGE1_STORM_X = 4800;

let smokePuff: HTMLCanvasElement | null = null;
/** one soft pale-grey smoke puff, drawn once and stamped along the Level 3 missiles' trails */
function missileSmokePuff(): HTMLCanvasElement {
  if (smokePuff) return smokePuff;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(226, 228, 232, 0.85)');
  grad.addColorStop(0.5, 'rgba(190, 194, 202, 0.45)');
  grad.addColorStop(1, 'rgba(160, 165, 175, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  smokePuff = c;
  return c;
}

export class BeatEmUpEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: SpriteBank;
  private sound: SoundEngine;
  private persistence: GamePersistence;
  private callbacks: GameCallbacks;
  private weather: WeatherSystem;
  private foliage3d = new Foliage3DEngine();

  public viewW = 1280;
  public viewH = 720;
  public laneTop = 435;
  public laneBottom = 685;
  public isMobilePortrait = false;
  public currentStage: 1 | 2 | 3 | 4 | 5 = 1;
  public selectedFighter: FighterId = 'saroj';
  private stage3Phase: 'street' | 'elevator' | 'rooftop' = 'street';
  private stage3Elevator = {
    mode: 'none' as 'none' | 'entering' | 'riding' | 'arrived',
    timer: 0,
    doorOpen: 0,
    floor: 1,
    rideDist: 0,
    clearedBatches: 0,
    nextWaveDelay: 0,
    rooftopReveal: 0,
    elevatorAscentProgress: 0,
  };
  /** the elevator window's city pan, 0 (street) .. 1 (rooftop view), eased toward the ride's progress */
  private elevViewAscent = 0;
  public extraPlayers: ExtraPlayerSlot[] = [];
  public get player2(): Player | null {
    return this.extraPlayers[0]?.player ?? null;
  }
  public get p2Fighter(): FighterId {
    return this.extraPlayers[0]?.fighter ?? 'kiran';
  }
  public set p2Fighter(val: FighterId) {
    if (this.extraPlayers[0]) this.extraPlayers[0].fighter = val;
  }
  public p1Device: DeviceChoice = 'any';
  /** Pad last used to drive the menus (null = keyboard / mouse), so AUTO P1 starts on that device. */
  public menuLastPadIndex: number | null = null;
  public p2Device: DeviceChoice = 'gamepad0';
  public p1ActiveBrand: 'keyboard' | ControllerBrand = 'keyboard';
  public get p2ActiveBrand(): 'keyboard' | ControllerBrand {
    return this.extraPlayers[0]?.brand ?? 'keyboard';
  }
  public set p2ActiveBrand(val: 'keyboard' | ControllerBrand) {
    if (this.extraPlayers[0]) this.extraPlayers[0].brand = val;
  }
  public p2UsesMainKeys = false;
  private p1ActivePadIndex = 0;
  /** P1 has played on a controller this session: that pad stays P1's (Start pauses) even after P1 touches the keyboard */
  private p1PadUsed = false;
  private slotDevices: DeviceChoice[] = ['gamepad0', 'gamepad1', 'gamepad2'];
  private streetTrash: StreetTrash[] = [];
  private pendingJoins: PendingJoinSlot[] = [];
  private slotContinues = new Map<
    Player,
    { phase: 'countdown' | 'hero_select' | 'game_over'; timer: number; heroIdx: number; navDir: number; navTime: number }
  >();
  private readonly isMacOS = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent);

  private keys = new Set<string>();
  private running = false;
  private pausedNow = false;
  private get paused(): boolean {
    return this.pausedNow;
  }
  /** Opening the menu always starts it on its first page; `is-paused` hides the touch buttons where they would lie over it. */
  private set paused(on: boolean) {
    if (on === this.pausedNow) return;
    this.pausedNow = on;
    if (on) {
      this.pauseMenuIdx = 0;
      this.pauseAssignMode = false;
      this.pauseGfxMode = false;
      this.pauseConfirm = null;
      this.pauseView.opened();
    }
    document.body.classList.toggle('is-paused', on);
    const btn = document.getElementById('btn-pause');
    if (btn) btn.textContent = on ? '▶' : 'II';
  }
  private pauseView = new PauseMenuView();
  private pauseMenuIdx = 0;
  private pauseNavDir = 0;
  private pauseNavXHeld = false;
  private pauseAssignMode = false;
  private pauseAssignIdx = 0;
  /** Pause > Options > Graphics sub-page (live graphics changes). */
  private pauseGfxMode = false;
  /** Canvas confirmation modal over the pause menu (quit to menu, MAXIMUM tier, restart required). */
  private pauseConfirm: (PauseConfirm & { onYes: () => void }) | null = null;
  private pauseConfirmNavHeld = false;
  /** Native Android app in "fullscreen rotate" mode: allow the 16:9 landscape layout on a phone. */
  public allowTouchLandscape = false;
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  /** Per-player movement/combo tracking used by the goon tactical AI */
  private goonAiTrack = new Map<string, { x: number; vx: number; wasSwinging: boolean; comboEndTimer: number }>();
  private cameraX = 0;
  public cameraY = 0;
  private waterShader = new RetroWaterShader();
  /** Separate GL context for distant background lakes / rivers so it never resizes the shoreline shader */
  private distantWaterShader = new RetroWaterShader();
  /** Enemies currently in a knockdown, so each knockdown excites the Stage 1 crowd once */
  private crowdKnockdowns = new WeakSet<object>();
  private screenShake = 0;
  private goArrowTimer = 0;
  /** GO is waiting for the final-KO cinematic to finish */
  private goPromptDeferred = false;
  /** GO prompt waiting for the player to move on: voice repeats after a 5s break until then. */
  private goPrompt: { x: number; camX: number; stage: number; phase: string; next: number } | null = null;
  private bossBannerTimer = 0;
  private fightBannerTimer = 0;
  private heroThankTimer = 0;
  private heroSurprisedTimer = 0;
  /** Fighter-jet shmups (Stage 1-2 between Stages 1 and 2, Stage 3-1 between 3 and 4); while set it owns update / render / input */
  private shmupStage: ShmupStage | SideShmupStage | ContraStage | null = null;
  private get shmup(): ShmupStage | SideShmupStage | ContraStage | null {
    return this.shmupStage;
  }
  private set shmup(s: ShmupStage | SideShmupStage | ContraStage | null) {
    this.shmupStage = s;
    // the jet stages and the Stage 2-2 run & gun always run through the Sony Trinitron CRT look, whatever the menu filter is
    document.querySelector('.arcade-shell')?.classList.toggle('force-trinitron', !!s);
  }
  /** touch buttons held during the Stage 2-2 run & gun */
  private touchHeld = new Set<string>();
  /** touch KICK / JUMP / SPECIAL held (the Stage 3-1 charge beam) */
  private touchChargeHeld = false;
  private ufoAbduction: {
    x: number;
    z: number;
    facing: 1 | -1;
    timer: number;
    heliX: number;
    heliY: number;
    bumpTriggered: boolean;
    blastTriggered: boolean;
  } | null = null;
  private sessionId: string | null = null;
  private lastCheckpointSaved = -1;
  private sarojPortrait: HTMLImageElement;
  private kiranPortrait: HTMLImageElement;
  private strikerPortrait: HTMLImageElement;
  private khukuriPortrait: HTMLImageElement;
  private vickeyPortrait: HTMLImageElement;
  private mahanayakPortrait: HTMLImageElement;
  private soccerBalls: SoccerBall[] = [];
  private bossCutscene: {
    mode: BossCutsceneMode;
    step: number;
    animTime: number;
    popTime: number;
  } | null = null;
  private epilogueTimer = 0;
  private stage5EndingTimer = 0;
  /** the Quesadilla swim-away video is on screen: the game holds still underneath it */
  private stage5EndingVideo = false;
  /** Chitwan 3D hills + clouds, only alive during the True Final ending (Quesadilla's ocean leap) */
  private endingHills3d: ChitwanWorld3D | null = null;
  private stage5CavePhase: 'outdoor' | 'chasm_drop' | 'cave_fight' = 'outdoor';
  private stage5ChasmDropTimer = 0;
  private chasmParticles: Array<{ x: number; y: number; vx: number; vy: number; size: number; isMist: boolean; life: number; maxLife: number }> = [];
  private broccoliEpilogueTimer = 0;
  /** True Final cave co-bosses: Wakanda (fire) + Bear Bahadur Bazooka (ice) join Broccoli at 50% HP. */
  private caveDuo: { triggered: boolean; attackTimer: number; phase: 'chase' | 'position' | 'telegraph' | 'sweep'; phaseTimer: number; members: Enemy[] } = {
    triggered: false,
    attackTimer: 0,
    phase: 'chase',
    phaseTimer: 0,
    members: [],
  };
  /** Persistent blood pools under the three dead cave bosses (never fade, survive the extraction). */
  private caveBossPools: BloodPool[] = [];
  private caveBossPooled = new WeakSet<Enemy>();
  private caveDuoFx: Array<{ x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; ice: boolean }> = [];
  private caveVictoryDelay = 0;
  /** Sequential UFO extraction of Broccoli, Wakanda and Bear Bahadur after all three are down. */
  private caveExtraction: {
    bodies: Array<{ en: Enemy; gone: boolean }>;
    idx: number;
    phase: 'fly' | 'lock' | 'lift' | 'flash' | 'post' | 'fade';
    t: number;
    ufoX: number;
    ufoY: number;
    fromX: number;
    fromY: number;
    flash: number;
    sparkles: Array<{ x: number; y: number; vy: number; life: number }>;
  } | null = null;
  private noBackupBannerTimer = 0;
  private stage5World3d: Stage5World3D | null = null;
  private dragonOccluders: number[] = [];
  private mountains123: Stage123Mountains3D | null = null;
  /** Neutral PBR asphalt street band for Stages 1-3 */
  private urbanRoad: UrbanRoad3D | ForestRoad3D | null = null;
  private readonly renderUrbanRoad = (ctx: CanvasRenderingContext2D, camX: number): boolean => {
    if (!this.urbanRoad) return false;
    const sun = isMaxFeatureOn('asphaltSheen') ? this.getSunScreenPos() : null;
    if (sun) this.urbanRoad.setLightSource(sun.x, 0xffd27d); // warm golden-amber sun sheen
    if (this.urbanRoad instanceof ForestRoad3D) return this.urbanRoad.draw(ctx, camX, this.laneTop);
    const street = this.urbanRoad.render(camX);
    if (street) ctx.drawImage(street, 0, this.laneTop, this.viewW, this.viewH - this.laneTop);
    return !!street;
  };
  private chitwan3d: ChitwanWorld3D | null = null;
  private flyCameraMode = false;
  private oneHitKillMode = false;
  private oneHitMinionsMode = false;
  /** Dev Mode: bombs never run out in the jet stages / the run & gun */
  private infBombsJet = false;
  private infBombsRun = false;
  private snowFootprints: Array<{ x: number; z: number; facing: 1 | -1; life: number; maxLife: number }> = [];
  private rhinos: ChitwanRhino[] = [];
  private ktmHazard = {
    phase: 'idle' as 'idle' | 'warning' | 'driving',
    timer: HAZARD_INTERVAL,
    vehicle: 'microbus' as KtmVehicle,
    x: 0,
    z: 0,
    speed: 500,
    animTime: 0,
    emitAcc: 0,
    hitIds: new Set<string>(),
    /** -1 = bottom lane, right-to-left; +1 = top lane, left-to-right */
    dir: -1 as 1 | -1,
    laneZ: 0,
  };
  private hazardParticles: HazardParticle[] = [];
  /** per vehicle pass: which goons missed the warning (25%) and stay in its way */
  private hazardOblivious = new Map<string, boolean>();
  private bhimDeferredWave: WaveZone | null = null;
  private hitStop = 0;
  /**
   * Final-KO cinematic: the last standing enemy of a batch goes down -> the camera pushes in on the fight (never
   * cutting off a living hero), letterbox bars slide in and the KO plays out in slow motion. t counts real seconds.
   */
  private finalKo: { t: number; en: Enemy; cheer: string; theme: number; order: number[]; spot: number; scale: number; celebrated?: boolean } | null = null;
  private finalKoAlive: Enemy[] = [];
  /**
   * After the final-KO slow motion the heroes celebrate (a victory pose or a taunt) as the last part of the cinematic:
   * the letterbox stays, nobody can be moved until it is over, and any predator on screen runs off to the left.
   */
  private koCelebrate: { t: number; dur: number; posed: Set<Player> } | null = null;
  /** it ends with the final-KO cinematic itself (the camera back out): control comes back as soon as possible */
  private static readonly KO_CELEBRATE_DUR = 3.1;
  /** the final-KO cinematic is running (the slow motion or the celebration after it): the heroes take no input */
  private heroesInCinematic(): boolean {
    return !this.shmup && (!!this.finalKo || !!this.koCelebrate);
  }
  private startKoCelebration(): void {
    this.koCelebrate = { t: 0, dur: BeatEmUpEngine.KO_CELEBRATE_DUR, posed: new Set() };
    this.wildlife.scatterPredators();
  }
  /** each hero strikes a pose as soon as he is standing free (one still landing his hit or a jump joins in after) */
  private updateKoCelebration(dt: number, simDt = dt): void {
    const c = this.koCelebrate;
    if (!c) return;
    // a cutscene or the stage's end takes over: the celebration just stops
    if (this.bossCutscene || this.stageIntroCutscene || this.ufoAbduction || this.stageTransitionTimer > 0 || this.shmup) {
      this.endKoCelebration();
      return;
    }
    c.t += dt;
    if (c.t >= c.dur) {
      this.endKoCelebration();
      return;
    }
    // the poses play at full speed while the rest of the shot is still in slow motion
    const extra = Math.max(0, dt * 1.3 - simDt);
    for (const p of c.posed) {
      if (p.state === 'victory') p.animTime += extra;
      else if (p.state === 'idle') p.idleFor = (p.idleFor ?? 0) + extra;
    }
    if (c.t > c.dur - 0.45) return; // (too late to start a pose)
    for (const { p, fighter } of this.getAllPlayerEntries()) {
      // (straight out of the finishing blow: it has landed)
      if (p.lives <= 0 || c.posed.has(p) || p.yOffset !== 0 || !['idle', 'walk', 'punch1', 'punch2', 'punch3', 'kick'].includes(p.state)) continue;
      p.stateTimer = 0;
      p.stepIn = 0;
      p.bufferedInput = null;
      p.whirl = false;
      c.posed.add(p);
      p.vx = 0;
      // (Saroj has no taunt, only a look round: he always celebrates)
      if (fighter === 'saroj' || Math.random() < 0.5) {
        p.state = 'victory';
        p.animTime = 0;
      } else {
        // the taunt / showboat: his idle extra (Kiran's and Abhas's taunt, Manoj's ball juggling)
        p.state = 'idle';
        p.idleFor = IDLE_EXTRA_START + 0.01;
      }
    }
  }
  private endKoCelebration(): void {
    const c = this.koCelebrate;
    if (!c) return;
    this.koCelebrate = null; // (a GO held back for the cinematic now shows)
    for (const p of c.posed) {
      if (p.state === 'victory') p.state = 'idle';
      p.idleFor = 0;
    }
  }
  /** how far the letterbox bars are in during the celebration (they slide out over its last 0.35 s) */
  private koCelebrateBars(): number {
    const c = this.koCelebrate;
    return c ? Math.max(0, Math.min(1, (c.dur - c.t) / 0.35)) : 0;
  }
  /** the stage just started: shout its line once the heroes take control */
  private stageShoutArmed = false;
  /**
   * Each stage's opening shout: "GO FOR IT, MAN!" by default; Stage 1-2, Stage 2-2 and the Himalayas have their own.
   * (a beat-'em-up stage number, or a jet / run & gun stage's kind: its '3-1' is the one shown as Stage 3-2)
   */
  private static stageShoutFor(stage: number | '1-2' | '2-2' | '3-1'): { text: string; url: string } {
    if (stage === '1-2' || stage === '2-2' || stage === 5) return { text: "YEAH! THE WORLD'S WAITIN' FOR YA", url: '/audio/voice/stage/world_waitin.mp3' };
    return { text: 'GO FOR IT, MAN!', url: '/audio/voice/stage/go_for_it.mp3' };
  }
  private shoutStage(stage: number | '1-2' | '2-2' | '3-1'): void {
    const { text, url } = BeatEmUpEngine.stageShoutFor(stage);
    playStageShout(this.canvas.parentElement ?? document.body, text);
    this.sound.playLoudVoice(url, 1.5);
  }
  /** fires the shout on the first moment the heroes can move: loaded, no opening cutscene or talk, not paused */
  private watchStageShout(): void {
    if (!this.stageShoutArmed || !this.running || this.paused || this.isStageLoading || this.stageLoad) return;
    if (this.stageIntroCutscene || this.bossCutscene || this.bossIntroPending || this.ufoAbduction) return;
    this.stageShoutArmed = false;
    this.shoutStage(this.currentStage);
  }
  /** said over the STAGE CLEARED! banner, shuffled so none comes twice in a row */
  private static readonly STAGE_CLEAR_VOICES = [
    "/audio/voice/stage/clear_proved_yourself.mp3",
    '/audio/voice/stage/clear_best_fight.mp3',
    '/audio/voice/stage/clear_great_super.mp3',
  ];
  private clearVoiceBag: string[] = [];
  /** said as a hero's CONTINUE? countdown comes up (out of lives): one of two, never the same twice running */
  private static readonly CONTINUE_VOICES = ['/audio/voice/stage/continue_stand_up.mp3', '/audio/voice/stage/continue_cant_give_up.mp3'];
  private lastContinueVoice = -1;
  private playContinueVoice(): void {
    const n = BeatEmUpEngine.CONTINUE_VOICES.length;
    const i = this.lastContinueVoice < 0 ? Math.floor(Math.random() * n) : (this.lastContinueVoice + 1 + Math.floor(Math.random() * (n - 1))) % n;
    this.lastContinueVoice = i;
    this.sound.playLoudVoice(BeatEmUpEngine.CONTINUE_VOICES[i], 1.5);
  }
  private lastClearVoice = '';
  private playStageClearVoice(): void {
    if (this.clearVoiceBag.length === 0) {
      // a fresh shuffle of all three, never starting with the one just heard
      const bag = [...BeatEmUpEngine.STAGE_CLEAR_VOICES].sort(() => Math.random() - 0.5);
      if (bag[0] === this.lastClearVoice) bag.push(bag.shift() as string);
      this.clearVoiceBag = bag;
    }
    const url = this.clearVoiceBag.shift() as string;
    this.lastClearVoice = url;
    this.sound.playLoudVoice(url, 1.5, 0.45); // (just after the jingle's first hit, as the banner lands)
  }
  /** the next KO's cheer, picked ahead so its announcer line is already loaded when it comes */
  private nextCheer = Math.floor(Math.random() * BeatEmUpEngine.FINAL_KO_CHEERS.length);
  /** the voice line for a cheer: public/audio/voice/ko/<the words in lower case, joined by _>.mp3 */
  private static cheerVoiceUrl(cheer: string): string {
    return `/audio/voice/ko/${cheer.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}.mp3`;
  }
  private static readonly FINAL_KO_DUR = 3.1;
  /** one of these is shouted across the screen on each final KO */
  /** where the cheer may stand, as fractions of the screen (its centre): mostly the middle, clear of the fighters */
  private static readonly FINAL_KO_SPOTS: [number, number][] = [
    [0.5, 0.3], [0.5, 0.42], [0.38, 0.3], [0.62, 0.3], [0.4, 0.45], [0.6, 0.45], [0.3, 0.38], [0.7, 0.38],
    [0.5, 0.86], [0.38, 0.86], [0.62, 0.86], [0.5, 0.12], [0.36, 0.12], [0.64, 0.12],
    [0.5, 0.22], [0.34, 0.22], [0.66, 0.22], [0.26, 0.5], [0.74, 0.5], [0.5, 0.58], [0.3, 0.62], [0.7, 0.62],
    [0.26, 0.84], [0.74, 0.84], [0.22, 0.26], [0.78, 0.26], [0.5, 0.72], [0.2, 0.7], [0.8, 0.7], [0.24, 0.12], [0.76, 0.12],
  ];
  /** the final-KO cheers: each is shown as written and said by its own voice line (public/audio/voice/ko) */
  private static readonly FINAL_KO_CHEERS = [
    "That was only warmin' up!",
    'You have fists of god!',
    "I can't believe my eyes!",
    'Perfect!',
    'KO!',
    'Thats enough! Unbeatable',
    'Thats it, buddy!',
  ];
  /** 90s arcade lettering themes for the cheer (hypeText.ts) */
  private static readonly FINAL_KO_THEMES = HYPE_THEMES;
  /** real seconds the final KO stays in full slow motion (then it eases back over the rest of FINAL_KO_DUR) */
  private static readonly FINAL_KO_SLOW = 2.45;
  /** when the last full knockdown hit-stop fired (game seconds) */
  private lastKdStopAt = -9;
  private riverCrocs: ChitwanCroc[] = [];
  /** Boss drawn outside this.enemies during outro / exit cutscenes (Mahanayak, Quesadilla mid-boss) */
  private cutsceneActor: Enemy | null = null;
  private pendingMiniExitDone: (() => void) | null = null;
  /** Boss gets up (optional) then walks/sprints off the right edge, then onDone fires */
  private bossExit: { phase: 'getup' | 'run'; timer: number; getupDur: number; speed: number; animRate: number; onDone: () => void } | null = null;
  private crocHearts: Array<{ x: number; z: number; vx: number; life: number; maxLife: number }> = [];
  private waterRipples: Array<{ x: number; z: number; rx: number; ry: number; life: number; maxLife: number }> = [];
  private waterSplashes: Array<{ x: number; y: number; vx: number; vy: number; life: number; maxLife: number }> = [];
  private bossOutroPos: { x: number; z: number; facing: 1 | -1 } | null = null;
  private bossIntroPending = false;
  private bossOutroDelayTimer = 0;
  private bossOutroPendingPos: { x: number; z: number; facing: 1 | -1 } | null = null;
  private bossTransform: { x: number; z: number; facing: 1 | -1; timer: number; duration: number; sparkAcc: number } | null = null;
  private bossDeadAlienPos: { x: number; z: number; facing: 1 | -1; lingerTimer: number } | null = null;
  private stageIntroCutscene: { stage: 1 | 2 | 3 | 4 | 5; timer: number; duration: number; airline: AirlineId; touchFx: boolean } | null = null;
  /** Arrival landing timeline (s): main-gear touchdown, then nose-down +0.45s, rollout frame, full stop. */
  private static readonly LAND_T1 = 2.4;
  /** King Pakoda + his bubble, fed to the sky traffic as no-fly boxes (screen space). */
  private kpSkyRects: SkyRect[] = [];
  private newsHeliSpeech = { lineIdx: 0, showTimer: 3.4, hideTimer: 0 };
  private newsChannel: { name: string; color: string } = { name: 'KANTIPUR TV', color: '#dc2626' };
  private respawnDropPending = false;
  private p2RespawnDropPending = false;
  private p1TargetEnemy: { id: string; name: string; hp: number; maxHp: number; isBoss: boolean; timer: number } | null = null;
  private p2TargetEnemy: { id: string; name: string; hp: number; maxHp: number; isBoss: boolean; timer: number } | null = null;
  private groundShakeTimer = 0;
  private stageTransitionTimer = 0;
  /** how long the STAGE x-1 CLEARED! banner stays up before the next chapter */
  private static readonly STAGE_CLEAR_BANNER_DUR = 4.0;
  private tankState: {
    fireTimer: number;
    muzzleFlash: number;
    smokeTimer: number;
    facing: 1 | -1;
    shell: { sx: number; sy: number; tx: number; ty: number; t: number; dur: number } | null;
    speechIdx: number;
    speechShow: number;
    speechHide: number;
  } = { fireTimer: 10.0, muzzleFlash: 0, smokeTimer: 0, facing: -1, shell: null, speechIdx: 0, speechShow: 3.4, speechHide: 0 };

  public player: Player;
  public enemies: Enemy[] = [];
  public items: GroundItem[] = [];
  public breakables: BreakableProp[] = [];
  public sparks: HitSpark[] = [];
  public blood: BloodParticle[] = [];
  public bloodPools: BloodPool[] = [];
  /** ground splat decals (Gilla pack): spill, creep, wash away in the rain */
  private bloodFx = new BloodFx();
  public gore: GoreChunk[] = [];
  private waves: WaveZone[] = [];
  private nearItem: GroundItem | null = null;
  private policeSpecial: {
    timer: number;
    savedCamX: number;
    leftCamX: number;
    truckX: number;
    truckZ: number;
    enginePlayed: boolean;
    brakePlayed: boolean;
    voicePlayed: boolean;
    missileSoundPlayed: boolean;
    bombardTriggered: boolean;
    bombardSpawnAcc: number;
    explosions: Array<{ x: number; y: number; r: number; life: number; maxLife: number; style?: 2 }>;
    isStage3Upper?: boolean;
    isStage4Final?: boolean;
    savedCamY?: number;
    savedStage3Phase?: 'street' | 'elevator' | 'rooftop';
    savedFloor?: number;
    savedRideDist?: number;
    animFloor?: number;
    animRideDist?: number;
    stage3SpecialView?: 'fade_out_upper' | 'street' | 'rocket_up' | 'fade_to_upper' | 'restore';
    fadeAlpha?: number;
    /** Escalation tier: 1 police truck, 2 police sedan bazooka, 3 Nepal Army F-16 */
    variant?: 1 | 2 | 3;
    skyLift?: number;
    skyLiftMax?: number;
    skyColor?: string;
    sfx?: Set<string>;
    pillars?: Array<{ x: number; z: number; life: number; max: number; seed: number }>;
    chainStep?: number;
  } | null = null;
  private blastFx: BlastFx[] = [];
  private attackTokenCache = new Map<string, Set<Enemy>>();
  private silhouetteCache = new Map<string, HTMLCanvasElement>();
  /** Static images pre-baked through a canvas filter once (ctx.filter per frame is expensive). */
  private filteredImageCache = new Map<string, HTMLCanvasElement>();
  /** Smoothed real frame time (ms) and the particle budget derived from it (1 = full, down to 0.45 under load). */
  private frameTimeAvg = 16.6;
  private particleBudget = 1;
  /** Phewa / river reflection: one snapshot of the scenery above the water per frame. */
  private waterMirrorCanvas: HTMLCanvasElement | null = null;
  /** Special-vehicle lighting: cached sun rim masks + two reusable scratch canvases (reflection / specular). */
  private vehRimCache = new Map<string, HTMLCanvasElement>();
  private vehReflCanvas: HTMLCanvasElement | null = null;
  private vehSpecCanvas: HTMLCanvasElement | null = null;
  private craterBlendCache = new Map<string, HTMLCanvasElement>();
  /** Bazooka / Airstrike gibs from fx_blast_giblets.png: kind 0 meat, 1 bone, 2 splatter spray. */
  private specialGibs: Array<{
    kind: 0 | 1 | 2;
    f: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    rot: number;
    vr: number;
    size: number;
    maxBounces: number;
    bounces: number;
    settled: boolean;
    hold: number;
    life: number;
    maxLife: number;
    trailAcc: number;
  }> = [];
  private gibTrail: Array<{ x: number; y: number; f: number; size: number; rot: number; life: number; maxLife: number }> = [];
  private gibSplats: Array<{ x: number; z: number; rot: number; size: number }> = [];
  private gibSceneKey = '';
  /** Defeated goons stay lying on the street (render only; removed from all AI / wave logic). */
  private corpses: Enemy[] = [];
  /** True Final Stage (Himalayas): territorial snow leopard + shy red deer stags, kept away from both boss fights */
  private wildlife = new Wildlife({
    cameraX: () => this.cameraX,
    viewW: () => this.viewW,
    viewH: () => this.viewH,
    laneTop: () => this.laneTop,
    laneBottom: () => this.laneBottom,
    walkable: (x) => this.getWalkableBounds(x),
    depthScale: (z) => this.getDepthScale(z),
    slope: (x) => this.getGroundSlopeRad(x),
    players: () => this.getAllPlayerEntries().map((e) => e.p),
    // (the robot / machines are never prey: predators keep clear of them)
    enemies: () => this.enemies.filter((e) => e.type !== 'stalker' && !e.machine),
    isBoss: (e) => this.isBossType(e.type),
    damagePlayer: (amount, dir, p) => this.animalHitPlayer(amount, dir, true, p),
    spark: (x, y, text, color) => this.spawnSpark(x, y, text, color),
    sound: {
      growl: (sp) => (sp === 'leopard' ? this.sound.playLeopardGrowl() : this.sound.playBeastGrowl(sp)),
      snarl: (sp) => (sp === 'leopard' ? this.sound.playLeopardSnarl() : this.sound.playBeastAttack(sp)),
      bark: () => this.sound.playDeerBark(),
      bellow: () => this.sound.playDeerBellow(),
      hit: () => this.playCallbackHit(),
      bite: () => this.sound.playAnimalHit(false),
    },
  });
  /** Stage 1-1 / 2-1 caged street animals: freed by the heroes, they help fight the goons of that area */
  private pets = new StreetPets({
    cameraX: () => this.cameraX,
    viewW: () => this.viewW,
    laneTop: () => this.laneTop,
    laneBottom: () => this.laneBottom,
    depthScale: (z) => this.getDepthScale(z),
    slope: (x) => this.getGroundSlopeRad(x),
    players: () => this.getAllPlayerEntries().map((e) => e.p),
    enemies: () => this.enemies,
    isBoss: (e) => this.isBossType(e.type),
    spark: (x, y, text, color) => this.spawnSpark(x, y, text, color),
    sound: {
      voice: (k, x) => {
        if (x !== undefined && (k === 'bark' || k === 'yip' || k === 'meow')) {
          const pan = ((x - this.cameraX) / this.viewW - 0.5) * 1.4;
          const d = Math.min(...this.getAllPlayerEntries().map((e) => Math.abs(e.p.x - x)), 2000);
          this.sound.playAnimalCall(k, pan, 1 - Math.min(1, d / 900));
        } else this.sound.playPetVoice(k);
      },
      cage: (broken) => this.sound.playCageHit(broken),
      hit: () => this.playCallbackHit(),
      bite: () => this.sound.playAnimalHit(false),
    },
  });
  /** Stage 4: bears in circus wagons; let out, they attack anyone */
  private bearCages = new BearCages({
    cameraX: () => this.cameraX,
    viewW: () => this.viewW,
    laneTop: () => this.laneTop,
    laneBottom: () => this.laneBottom,
    depthScale: (z) => this.getDepthScale(z),
    players: () => this.getAllPlayerEntries().map((e) => e.p),
    spark: (x, y, text, color) => this.spawnSpark(x, y, text, color),
    release: (x, z, yaw, floor) => this.wildlife.release('bear', x, z, yaw, floor),
    sound: { cage: (broken) => this.sound.playCageHit(broken), growl: () => this.sound.playBeastGrowl('bear') },
  });
  /** decoration: street birds that peck and fly off, Chitwan river fish (see ambient.ts) */
  private ambientHost: AmbientHost = {
    cameraX: () => this.cameraX,
    viewW: () => this.viewW,
    depthScale: (z) => this.getDepthScale(z),
    bounds: (x) => this.getWalkableBounds(x),
    movers: () => [
      ...this.getAllPlayerEntries().map((e) => e.p).filter((p) => p.lives > 0),
      ...this.enemies.filter((e) => e.hp > 0),
      ...this.stampede.movers(),
    ],
    birdsAllowed: (x) => this.birdsAllowedAt(x),
    fishSpan: () =>
      this.currentStage === 4 && this.cameraX + this.viewW > CHITWAN_SLOPE_END ? { minX: CHITWAN_SLOPE_END + 120, maxX: CHITWAN_WORLD_MAX - 80 } : null,
    chirp: () => this.sound.playBirdFlush(),
    threat: () => this.boa.threat,
  };
  private birds = new BirdFlocks(this.ambientHost);
  /** Chitwan: the herd of wild boars that runs from the titanoboa, just ahead of it */
  private stampede = new BoarStampede({
    cameraX: () => this.cameraX,
    viewW: () => this.viewW,
    depthScale: (z) => this.getDepthScale(z),
    players: () => this.getAllPlayerEntries().map((e) => e.p).filter((p) => p.lives > 0),
    splash: (x, z, n) => this.spawnRiverSplash(x, z, n),
    wade: (sx, footY, ds, halfW, depth) => this.drawWading(sx, footY, ds, halfW, depth, true),
    squeal: () => this.sound.playBeastAttack('boar'),
  });
  /** Chitwan: the titanoboa swims across the river bottom while the frozen heroes talk over the comms */
  private boa = new TitanoboaCrossing({
    cameraX: () => this.cameraX,
    viewW: () => this.viewW,
    depthScale: (z) => this.getDepthScale(z),
    bounds: (x) => this.getWalkableBounds(x),
    players: () => this.getAllPlayerEntries().map((e) => e.p).filter((p) => p.lives > 0),
    ripple: (x, z, big) => this.waterRipples.push({ x, z, rx: big ? 18 : 12, ry: big ? 6 : 4, life: big ? 1.2 : 0.9, maxLife: big ? 1.2 : 0.9 }),
    hiss: () => this.sound.playSnakeHiss(),
    arrive: () => this.boaSay('see'),
    herd: this.stampede,
    bump: (x, z) => {
      this.spawnRiverSplash(x, z, 9);
      this.sound.playPunch(false);
    },
  });
  private boaRadio: ShmupRadio | null = null;
  /** Mahanayak's pets Khainee & Surtee as live 3D crocodiles (can't be killed: they flip belly-up, stunned) */
  private bossCrocs = new BossCrocs({
    ...this.crocHost(),
    master: () => this.enemies.find((e) => e.type === 'mahanayak') ?? null,
    talking: () => this.bossIntroPending || this.bossCutscene?.mode === 'intro',
    bossDown: () => this.bossCutscene?.mode === 'outro' || !!this.bossExit || this.enemies.some((e) => e.type === 'mahanayak' && e.hp <= 0),
    bossLeaving: () => !!this.bossExit,
  });
  /** the wild alligators of the Rapti: calm until a human comes into their water */
  private wildCrocs = new RiverCrocs({
    ...this.crocHost(),
    goons: () => this.enemies.filter((e) => e.hp > 0 && !e.machine && e.type !== 'stalker' && !this.isBossType(e.type)), // (never Mahanayak, their master)
    biteGoon: (en, dir) => {
      en.hp = Math.max(0, en.hp - 36);
      en.hitFlash = 0.22;
      en.state = 'falling';
      en.stateTimer = 0.38;
      en.vx = dir * 240;
    },
  });
  /** Chitwan scenery from the creatures pack: ducks / turtles / koi in the river */
  private creatures = new ChitwanCreatures({
    cameraX: () => this.cameraX,
    viewW: () => this.viewW,
    depthScale: (z) => this.getDepthScale(z),
    bounds: (x) => this.getWalkableBounds(x),
    movers: () => [
      ...this.getAllPlayerEntries().map((e) => e.p).filter((p) => p.lives > 0),
      ...this.enemies.filter((e) => e.hp > 0),
      ...this.stampede.movers(),
    ],
    river: { x0: CHITWAN_SLOPE_END + 100, x1: 21600 },
    threat: () => this.boa.threat,
    waterCover: (sx, waterY, ds, halfW, depth, moving) => this.drawWading(sx, waterY + depth, ds, halfW, depth, moving),
  });
  private fish = new FishSchools(this.ambientHost);
  /** the global rule: enemies near any animal have a 25% chance to swing at it or back away from it */
  private animalReact = new EnemyAnimalReactions();
  /** 3D mercenary shotgunner: guaranteed street waves, pending spawns (waiting on the bake), boss reinforcements */
  private gunnerQuotaWaves = new Set<WaveZone>();
  private gunnerPending = 0;
  private gunnerBossReinforced = false;
  private gunnerCaveTimer = -1;
  private buckshot: Array<{ x: number; prevX: number; z: number; h: number; vx: number; life: number; blast: number }> = [];
  private buckshotHits = new Set<string>();
  private gunFlashes: Array<{ x: number; z: number; h: number; facing: 1 | -1; life: number }> = [];
  /** Live 3D tank: Stage 2 background ally (turret tracks the boss) */
  private pokharaTankRig: TankRig | null = null;
  private pokharaTankAim = { yaw: 2.2, pitch: 0 };
  /** last drawn Stage 2 muzzle: world x + screen y (shell launch point / targeting line) */
  private pokharaTankMuzzle: { x: number; y: number } | null = null;
  /** Chitwan's mid-boss: a live 3D scorpion robot that comes with the last wave before the slope */
  private stalkerWave: WaveZone | null = null;
  private stalkerPending = false;
  /** trailing part of its health bar */
  private stalkerHpLag = 0;
  private stalker = new IronStalker({
    cameraX: () => this.cameraX,
    viewW: () => this.viewW,
    depthScale: (z) => this.getDepthScale(z),
    bounds: (x) => this.getWalkableBounds(x),
    edge: () => CHITWAN_SLOPE_START,
    players: () => this.getAllPlayerEntries().map((e) => e.p),
    goons: () => this.enemies.filter((e) => e.hp > 0 && e.type !== 'stalker' && !this.isBhimMounted(e)),
    damagePlayer: (amount, dir, p) => this.damagePlayer(amount, dir, true, p),
    hurtGoon: (en, amount, dir) => {
      en.hp = Math.max(0, en.hp - amount);
      en.hitFlash = 0.25;
      en.armor = 0;
      en.state = 'falling';
      en.stateTimer = 0.45;
      en.vx = dir * 320;
      this.sound.playPunch(true);
      this.spawnBlood(en.x, en.z - 80, en.z, dir, 12);
      this.spawnSpark(en.x, en.z - 110, `-${amount}`, '#f97316');
    },
    spark: (x, y, text, color) => this.spawnSpark(x, y, text, color),
    dust: (x, z, n) => {
      const R = Math.random;
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2;
        const v = n > 6 ? 90 + R() * 130 : 30 + R() * 40;
        this.pushBlast({ k: BFX.DUST, x: x + Math.cos(a) * 14, y: z - 4 + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.4 - 25 - R() * 40, life: 0.5 + R() * 0.5, size: 12 + R() * 14, c: 0, grow: 0.9 });
      }
      if (n > 6) for (let i = 0; i < 8; i++) this.hazardParticles.push({ x, y: z - 6, vx: (R() - 0.5) * 380, vy: -140 - R() * 200, life: 0.4, max: 0.4, size: 2, kind: 2 });
    },
    blast: (x, y, big) => this.spawnBlast(big ? 2 : 1, x, y, big ? 1.1 : 0.7),
    smoulder: (x, y, m) => {
      const R = Math.random;
      this.pushBlast({ k: BFX.SMOKE, x: x + (R() - 0.5) * m, y, vx: -16 + (R() - 0.5) * 26, vy: -60 - R() * 45, life: 1.8 + R() * 0.9, size: 18 + R() * 18, c: R() < 0.7 ? 1 : 0, grow: 0.7 });
      if (R() < 0.6) this.pushBlast({ k: BFX.FIREBALL, x: x + (R() - 0.5) * m * 1.4, y: y + 6, vy: -50 - R() * 40, life: 0.35 + R() * 0.2, size: 9 + R() * 9, c: 0, grow: 0.4 });
      if (R() < 0.4) this.hazardParticles.push({ x: x + (R() - 0.5) * m * 2, y: y + 10, vx: (R() - 0.5) * 200, vy: -80 - R() * 120, life: 0.35, max: 0.35, size: 2, kind: 2 });
    },
    shake: (n) => {
      this.screenShake = Math.max(this.screenShake, n);
    },
    sound: {
      step: (v) => this.sound.playStalkerStep(v),
      screech: () => this.sound.playStalkerScreech(),
      whirr: () => this.sound.playStalkerWhirr(),
      slash: () => this.sound.playTalonSlash(),
      slam: () => this.sound.playSlam(),
      boom: () => this.sound.playTankShellBoom(),
    },
  });
  private blastSprites = new Map<string, HTMLCanvasElement>();
  private blastQueue: Array<{ at: number; x: number; y: number; tier: 1 | 2 | 3; scale: number; crater: 0 | 1 | 2; first: boolean }> = [];
  private blastClock = 0;
  private screenFlash = 0;
  private hPunch = 0;
  /** Scorched craters stamped into the road by specials; world coords, persist until the stage is left/restarted. */
  private permanentDecals: Array<{ x: number; z: number; kind: 'crater_medium' | 'crater_deep_f16'; scale: number; rot: number; flip: boolean; ember: number }> = [];

  constructor(
    canvas: HTMLCanvasElement,
    sprites: SpriteBank,
    sound: SoundEngine,
    persistence: GamePersistence,
    callbacks: GameCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.sprites = sprites;
    setSkyImageSource((name) => this.sprites.get(name));
    this.sound = sound;
    this.persistence = persistence;
    this.callbacks = callbacks;
    setDistantWaterRenderer((c, x, y, w, h, cam, kind, time) => this.renderDistantWater(c, x, y, w, h, cam, kind, time));
    setPokharaTank3DDrawer((c, tx, ty) => this.drawPokharaTank3D(c, tx, ty));
    this.canvas.addEventListener('contextlost', () => {
      this.gpuLostSeen = true;
    });
    this.canvas.addEventListener('contextrestored', () => {
      this.gpuLostSeen = true;
      this.gpuCheckAt = 0;
    });

    this.updateViewportMode();
    this.weather = new WeatherSystem({
      width: this.viewW,
      height: this.viewH,
      floorTopY: this.laneTop,
      groundY: this.laneBottom,
    });
    this.weather.onLightning = () => {
      if (this.weatherAudible()) this.sound.playThunder();
    };
    window.addEventListener('resize', () => this.updateViewportMode());

    this.sarojPortrait = new Image();
    this.sarojPortrait.src = '/portraits/saroj.jpg?v=3';
    this.kiranPortrait = new Image();
    this.kiranPortrait.src = '/portraits/kiran.jpg';
    this.strikerPortrait = new Image();
    this.strikerPortrait.src = '/portraits/striker.jpg?v=3';
    this.khukuriPortrait = new Image();
    this.khukuriPortrait.src = '/portraits/khukuri.jpg';
    this.vickeyPortrait = new Image();
    this.vickeyPortrait.src = '/portraits/vickey.jpg?v=2';
    this.mahanayakPortrait = new Image();
    this.mahanayakPortrait.src = '/portraits/mahanayak.png';

    this.player = this.createPlayer(140, PLAYER_MAX_HP, 7, 0);
    this.initKeyListeners();
  }

  /** True while a stage's LOADING screen is up (beat 'em up stages or the shmup / run & gun stages). */
  public get isStageLoading(): boolean {
    return !!this.stageLoad || !!(this.shmup as { loader?: unknown } | null)?.loader;
  }

  /** True while a run is active (the page shows overlay touch controls in native landscape). */
  public get isPlaying(): boolean {
    return this.running;
  }

  public updateViewportMode(): void {
    // Always the wide 16:9 view, phones held upright included (the page shows it full width over the touch
    // controls). The tall 540x960 view is kept below but no longer chosen.
    const portrait = false;
    this.isMobilePortrait = portrait;
    if (portrait) {
      this.viewW = 540;
      this.viewH = 960;
      this.laneTop = 580;
      this.laneBottom = 915;
    } else {
      this.viewW = 1280;
      this.viewH = 720;
      this.laneTop = 435;
      this.laneBottom = 685;
    }
    if (this.canvas.width !== this.viewW || this.canvas.height !== this.viewH) {
      this.canvas.width = this.viewW;
      this.canvas.height = this.viewH;
    }
    if (this.weather) {
      this.weather.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    }
    this.foliage3d.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    this.stage5World3d?.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    this.mountains123?.resize(this.viewW, this.viewH, this.laneTop);
    this.urbanRoad?.resize(this.viewW, this.viewH, this.laneTop);
    this.chitwan3d?.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    if (this.player) {
      this.player.z = Math.max(this.laneTop + 14, Math.min(this.laneBottom - 10, this.player.z));
    }
  }

  /** 3D layers waiting for their new size (dynamic resolution), one every few frames */
  private layerQueue: Array<{ applyGraphicsSettings(): void }> = [];
  private layerWait = 0;
  private guardMemory(dt: number): void {
    if (dt > 0 && !this.paused && !this.stageLoad && guardFrame(dt * 1000)) {
      this.layerQueue = [this.foliage3d, this.mountains123, this.urbanRoad, this.chitwan3d, this.stage5World3d].filter((l) => !!l) as typeof this.layerQueue;
    }
    if (this.layerQueue.length && --this.layerWait <= 0) {
      this.layerWait = 4;
      const l = this.layerQueue.shift()!;
      // (a layer let go in the meantime is skipped)
      if ([this.foliage3d, this.mountains123, this.urbanRoad, this.chitwan3d, this.stage5World3d].some((x) => x === l)) l.applyGraphicsSettings();
    }
  }

  public applyGraphicsSettings(): void {
    this.layerQueue.length = 0;
    this.updateViewportMode();
    this.stage5World3d?.applyGraphicsSettings();
    this.foliage3d.applyGraphicsSettings();
    this.mountains123?.applyGraphicsSettings();
    this.urbanRoad?.applyGraphicsSettings();
    this.chitwan3d?.applyGraphicsSettings();
  }

  private createPlayer(x: number, hp: number, lives: number, score: number, id = 'player'): Player {
    return {
      id,
      x,
      z: (this.laneTop + this.laneBottom) / 2,
      yOffset: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      facing: 1,
      hp: Math.min(PLAYER_MAX_HP, hp),
      maxHp: PLAYER_MAX_HP,
      state: 'idle',
      stateTimer: 0,
      animTime: 0,
      invulnTimer: 0,
      hitFlash: 0,
      lives,
      score,
      koCount: 0,
      comboStep: 0,
      comboWindow: 0,
      attackHitIds: new Set(),
      specialCharge: 100,
      specialUses: 3,
      specialTier: 1,
      soccerHitCombo: 0,
      soccerKickStep: 0,
    };
  }

  private getAllPlayerEntries(): Array<{
    p: Player;
    fighter: FighterId;
    slotIdx: number;
    label: string;
    color: string;
    device: DeviceChoice;
    slot: ExtraPlayerSlot | null;
  }> {
    const out: Array<{
      p: Player;
      fighter: FighterId;
      slotIdx: number;
      label: string;
      color: string;
      device: DeviceChoice;
      slot: ExtraPlayerSlot | null;
    }> = [
      {
        p: this.player,
        fighter: this.selectedFighter,
        slotIdx: 0,
        label: 'P1',
        color: '#facc15',
        device: this.p1Device,
        slot: null,
      },
    ];
    this.extraPlayers.forEach((s, idx) => {
      out.push({
        p: s.player,
        fighter: s.fighter,
        slotIdx: idx + 1,
        label: s.label,
        color: s.color,
        device: s.device,
        slot: s,
      });
    });
    return out;
  }

  /** A dark strip behind a centred HUD label (current font) so it stays readable over sun glare / bright sky. */
  private drawHudLabelBacking(ctx: CanvasRenderingContext2D, text: string, cx: number, baseY: number, fontPx: number): void {
    const tw = ctx.measureText(text).width + 16;
    const prev = ctx.fillStyle;
    ctx.fillStyle = 'rgba(8, 6, 16, 0.62)';
    ctx.fillRect(cx - tw / 2, baseY - fontPx - 5, tw, fontPx + 10);
    ctx.fillStyle = prev;
  }

  private getStageHudLabel(): string {
    if (this.currentStage === 5) {
      return this.stage5CavePhase === 'outdoor' ? 'FINAL STAGE: HIMALAYAS' : 'FINAL STAGE PART 2: HIDDEN CAVE';
    }
    if (this.currentStage === 4) return 'STAGE 4: CHITWAN';
    if (this.currentStage === 3) return 'STAGE 3-1: POKHARA CIYA CAFE';
    if (this.currentStage === 2) return 'STAGE 2-1: POKHARA';
    return 'STAGE 1-1: KATHMANDU';
  }

  /**
   * STAGE 2-1 / 3-1 CLEARED! in a chunky comic-turtle style: a slimy sewer-green plank slams in, each letter of the
   * green "STAGE x-1" and the orange "CLEARED!" pops in one after the other, bobs and tilts, slime drips off the plank,
   * and the whole thing fades out over the last 0.4 s.
   */
  private drawStageClearBanner(ctx: CanvasRenderingContext2D, w: number, h: number, compact: boolean): void {
    const t = BeatEmUpEngine.STAGE_CLEAR_BANNER_DUR - this.stageTransitionTimer;
    const stageNo = this.currentStage === 3 ? '3-1' : this.currentStage === 2 ? '2-1' : '1-1';
    const next =
      this.currentStage === 3 ? 'NEXT: STAGE 3-2  ·  TERAI PURSUIT' : this.currentStage === 2 ? "NEXT: STAGE 2-2  ·  FISHTAIL'S BLINDSPOT" : 'NEXT: STAGE 1-2';
    const fade = Math.min(1, this.stageTransitionTimer / 0.4);
    const u = compact ? Math.min(1, w / 520) : Math.min(1.25, w / 1100);
    const cy = h * 0.26; // high up, so the heroes' victory poses below stay in the clear
    ctx.save();
    ctx.globalAlpha = fade;

    // the plank: slams in from a tilt, slimy green with a dark rim and torn ends
    const slam = Math.min(1, t / 0.28);
    const back = slam < 1 ? 1 - Math.pow(1 - slam, 3) : 1;
    const bandH = 190 * u;
    const bandW = Math.min(w * 0.96, 980 * u);
    ctx.save();
    ctx.translate(w / 2, cy);
    ctx.rotate((-0.035 + (1 - back) * -0.25));
    ctx.scale(0.6 + 0.4 * back, 0.6 + 0.4 * back);
    const torn = (dir: 1 | -1): void => {
      const x0 = (dir * bandW) / 2;
      for (let i = 0; i <= 8; i++) {
        const yy = -bandH / 2 + (bandH * i) / 8;
        ctx.lineTo(x0 + dir * (i % 2 === 0 ? 0 : 16 * u), yy);
      }
    };
    ctx.beginPath();
    ctx.moveTo(-bandW / 2, -bandH / 2);
    ctx.lineTo(bandW / 2, -bandH / 2);
    torn(1);
    ctx.lineTo(-bandW / 2, bandH / 2);
    for (let i = 8; i >= 0; i--) {
      const yy = -bandH / 2 + (bandH * i) / 8;
      ctx.lineTo(-bandW / 2 - (i % 2 === 0 ? 0 : 16 * u), yy);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -bandH / 2, 0, bandH / 2);
    // see-through, so the heroes' victory poses show behind it (the letters stay solid)
    g.addColorStop(0, 'rgba(31, 61, 26, 0.42)');
    g.addColorStop(0.5, 'rgba(18, 40, 15, 0.34)');
    g.addColorStop(1, 'rgba(10, 26, 8, 0.42)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 6 * u;
    ctx.strokeStyle = 'rgba(5, 8, 5, 0.7)';
    ctx.stroke();
    ctx.lineWidth = 2.5 * u;
    ctx.strokeStyle = 'rgba(132, 204, 22, 0.85)';
    ctx.stroke();
    // rivets
    ctx.fillStyle = 'rgba(101, 163, 13, 0.7)';
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sx * (bandW / 2 - 30 * u), sy * (bandH / 2 - 18 * u), 6 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    // slime drips off the bottom edge
    ctx.fillStyle = 'rgba(132, 204, 22, 0.8)';
    for (let i = 0; i < 9; i++) {
      const dx = -bandW / 2 + 60 * u + ((bandW - 120 * u) * i) / 8 + Math.sin(i * 5.3) * 18 * u;
      const len = (14 + ((i * 37) % 30)) * u * Math.min(1, Math.max(0, (t - 0.3 - i * 0.05) / 1.2));
      if (len <= 0) continue;
      ctx.beginPath();
      ctx.moveTo(dx - 7 * u, bandH / 2 - 2);
      ctx.quadraticCurveTo(dx - 6 * u, bandH / 2 + len * 0.7, dx, bandH / 2 + len);
      ctx.quadraticCurveTo(dx + 6 * u, bandH / 2 + len * 0.7, dx + 7 * u, bandH / 2 - 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(dx, bandH / 2 + len, 6.5 * u, 0, Math.PI * 2);
      ctx.fill();
    }

    // letters: each pops in, then bobs and tilts on its own
    const word = (text: string, y: number, size: number, start: number, fillA: string, fillB: string, rim: string): void => {
      ctx.font = `${size}px "Bangers", Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const gap = size * 0.09;
      const widths = [...text].map((ch) => ctx.measureText(ch).width + gap);
      const total = widths.reduce((a, b) => a + b, 0);
      let x = -total / 2;
      [...text].forEach((ch, i) => {
        const cw = widths[i];
        const lt = t - start - i * 0.055;
        x += cw;
        if (lt <= 0 || ch === ' ') return;
        const pop = lt < 0.22 ? 1.6 - 0.6 * (lt / 0.22) : 1 + Math.sin(lt * 18) * Math.exp(-lt * 6) * 0.15;
        const bob = Math.sin(this.elapsed * 5 + i * 0.9) * 3 * u;
        const tilt = Math.sin(i * 2.7) * 0.11 + Math.sin(this.elapsed * 4 + i) * 0.03;
        ctx.save();
        ctx.translate(x - cw / 2, y + bob);
        ctx.rotate(tilt);
        ctx.scale(pop, pop);
        ctx.lineJoin = 'round';
        ctx.lineWidth = size * 0.14;
        ctx.strokeStyle = '#000';
        ctx.strokeText(ch, 0, size * 0.06);
        ctx.strokeText(ch, 0, 0);
        ctx.lineWidth = size * 0.05;
        ctx.strokeStyle = rim;
        ctx.strokeText(ch, 0, 0);
        const lg = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
        lg.addColorStop(0, fillA);
        lg.addColorStop(1, fillB);
        ctx.fillStyle = lg;
        ctx.fillText(ch, 0, 0);
        // glossy highlight on the upper half
        ctx.save();
        ctx.beginPath();
        ctx.rect(-size, -size, size * 2, size * 0.85);
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillText(ch, 0, 0);
        ctx.restore();
        ctx.restore();
      });
    };
    const big = 78 * u;
    word(`STAGE ${stageNo}`, -bandH * 0.2, big, 0.2, '#bef264', '#3f8f1a', '#a3e635');
    word('CLEARED!', bandH * 0.22, big * 0.92, 0.2 + 0.055 * 9, '#fde047', '#ea580c', '#7c2d12');
    ctx.restore();

    // next stop, written on a little purple tag under the plank
    if (t > 1.3) {
      const k = Math.min(1, (t - 1.3) / 0.35);
      ctx.save();
      ctx.globalAlpha = fade * k;
      ctx.translate(w / 2, cy + bandH / 2 + 52 * u + (1 - k) * 20);
      ctx.rotate(0.02);
      ctx.font = `${Math.round(30 * u)}px "Bangers", Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(next).width + 44 * u;
      ctx.fillStyle = '#4c1d95';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -22 * u, tw, 44 * u, 10 * u);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 6 * u;
      ctx.strokeText(next, 0, 2 * u);
      ctx.fillStyle = '#f5f3ff';
      ctx.fillText(next, 0, 2 * u);
      ctx.restore();
    }
    ctx.restore();
  }

  private getActivePlayerCount(): number {
    return 1 + this.extraPlayers.length;
  }

  private getAvailableFighters(): FighterId[] {
    const roster: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];
    const used = new Set<FighterId>([this.selectedFighter, ...this.extraPlayers.map((e) => e.fighter)]);
    return roster.filter((f) => !used.has(f));
  }

  /** beat-'em-up cutscenes hold drop-in joins; in the shmup / run & gun stages their (possibly stale) flags never do */
  private joinCutsceneBlocked(): boolean {
    if (this.shmup) return false;
    return !!(this.stageIntroCutscene || this.bossCutscene || this.bossIntroPending || this.ufoAbduction);
  }

  private startJoinHeroSelect(device: DeviceChoice, brand: 'keyboard' | ControllerBrand): void {
    if (this.isMobilePortrait) return;
    if (this.extraPlayers.length + this.pendingJoins.length >= 3) return;
    if (this.pendingJoins.some((pj) => pj.device === device)) return;
    if (this.extraPlayers.some((ep) => ep.device === device)) return;

    const takenNums = new Set<number>([
      ...this.extraPlayers.map((e) => (e.id === 'player2' ? 2 : e.id === 'player3' ? 3 : 4)),
      ...this.pendingJoins.map((pj) => pj.slotNum),
    ]);
    // Preferred: the slot this device is assigned to in Options; otherwise the lowest free slot (any pad can drop in)
    const desiredNum =
      ([2, 3, 4] as const).find((n) => this.slotDevices[n - 2] === device && !takenNums.has(n)) ??
      ([2, 3, 4] as const).find((n) => !takenNums.has(n));
    if (!desiredNum) return;
    const slotNum: 2 | 3 | 4 = desiredNum;

    const avail = this.getAvailableFighters();
    if (avail.length === 0) return;

    if (this.p1Device === 'any') {
      if (device === 'keyboard' && this.p1ActiveBrand === 'keyboard') return; // the keyboard already plays P1
      if (device === 'keyboard') {
        this.p1Device = (`gamepad${this.p1ActivePadIndex}`) as DeviceChoice;
      } else if (this.p1ActiveBrand === 'keyboard') {
        this.p1Device = 'keyboard';
      } else {
        this.p1Device = (`gamepad${this.p1ActivePadIndex}`) as DeviceChoice;
      }
    }

    const colors: Record<2 | 3 | 4, string> = { 2: '#38bdf8', 3: '#4ade80', 4: '#f472b6' };
    this.pendingJoins.push({
      slotNum,
      label: (`P${slotNum}`) as 'P2' | 'P3' | 'P4',
      color: colors[slotNum],
      device,
      brand,
      fighterIdx: 0,
      navDirY: 0,
      nextNavTime: 0,
    });
    this.sound.playGoChime();
  }

  private confirmPendingJoin(pj: PendingJoinSlot): void {
    this.pendingJoins = this.pendingJoins.filter((item) => item !== pj);
    if (this.isMobilePortrait || this.extraPlayers.length >= 3) return;

    const avail = this.getAvailableFighters();
    if (avail.length === 0) return;
    const fighter = avail[pj.fighterIdx % avail.length];

    const id = (`player${pj.slotNum}`) as 'player2' | 'player3' | 'player4';
    const spawnX = Math.max(this.cameraX + 55, Math.min(this.cameraX + this.viewW - 55, this.player.x - 50 * (pj.slotNum - 1)));
    const newPlayer = this.createPlayer(spawnX, PLAYER_MAX_HP, 5, 0, id);
    newPlayer.z = Math.min(this.laneBottom - 20, Math.max(this.laneTop + 20, this.player.z + 20 * (pj.slotNum - 1)));
    newPlayer.specialUses = 3; // a new challenger always starts with full specials
    newPlayer.invulnTimer = 2.0;

    this.extraPlayers.push({
      id,
      label: pj.label,
      color: pj.color,
      player: newPlayer,
      fighter,
      device: pj.device,
      brand: pj.brand,
      latestGp: null,
      usesMainKeys: pj.device === 'keyboard',
      respawnDropPending: false,
      targetEnemy: null,
    });
    if (fighter === 'striker' && !this.soccerBalls.some((b) => b.owner === id)) {
      this.soccerBalls.push(this.createSoccerBall(id, newPlayer));
    }
    this.sound.playGoChime();
    this.spawnSpark(newPlayer.x, newPlayer.z - 125, `${pj.label} JOINED!`, pj.color);
  }

  public joinPlayer2(
    mode: 'numpad' | 'mainKeys' | 'gamepad' = 'gamepad',
    padIdx = 0,
    padBrand: ControllerBrand = 'xbox'
  ): void {
    const dev: DeviceChoice = mode === 'gamepad' ? ((`gamepad${Math.min(3, Math.max(0, padIdx))}`) as DeviceChoice) : 'keyboard';
    const brand: 'keyboard' | ControllerBrand = mode === 'gamepad' ? padBrand : 'keyboard';
    this.startJoinHeroSelect(dev, brand);
  }

  private getPortraitForFighter(fighter: FighterId): HTMLImageElement {
    if (fighter === 'kiran') return this.kiranPortrait;
    if (fighter === 'striker') return this.strikerPortrait;
    if (fighter === 'khukuri') return this.khukuriPortrait;
    return this.sarojPortrait;
  }

  public getWalkableBounds(x: number): { minY: number; maxY: number } {
    if (this.currentStage === 4) {
      return getChitwanWalkableBounds(x, this.laneTop, this.laneBottom);
    }
    if (this.currentStage === 5) {
      return getStage5WalkableBounds(x, this.laneTop, this.laneBottom);
    }
    return { minY: this.laneTop, maxY: this.laneBottom };
  }

  private isDesktopApp(): boolean {
    return Boolean((window as unknown as { desktopApp?: { isDesktop?: boolean } }).desktopApp?.isDesktop);
  }

  private getPauseMainRows(): PauseRow[] {
    return [
      { id: 'resume', label: 'RESUME GAME', desc: "Break's over. Let's get back to the brawl!" },
      { id: 'options', label: 'OPTIONS', desc: 'Sound, picture and controllers. Set it up your way!' },
      { id: 'quit', label: 'MAIN MENU', desc: 'Leaving already? Kathmandu still needs you!', tone: 'red' },
    ];
  }

  private getPausePage(): PausePage {
    return !this.pauseAssignMode ? 'main' : this.pauseGfxMode ? 'graphics' : 'options';
  }

  private getPauseOptionsRows(): PauseRow[] {
    if (this.pauseGfxMode) {
      const g = getGraphicsSettings();
      const max = g.preset === 'MAXIMUM';
      const pair = (id: string, label: string, on: boolean, yes: string, no: string, desc: string): PauseRow => ({ id, label, value: on ? yes : no, step: [on ? 1 : 0, 2], off: !on, desc });
      const what: Record<MaxFeatureKey, string> = {
        asphaltSheen: 'Sun and moonlight glide over the street while you walk.',
        softShadows: 'Long shadows with soft edges.',
        globalIllumination: 'Light bounces off the ground and tints everything near it.',
        tessellation: 'Real bumps and dents in the ground instead of a flat one.',
        cloudShadows: 'Shadows of the clouds drift across the stage.',
      };
      return [
        { id: 'gfx_preset', label: 'QUALITY', value: g.preset, step: [['LOW', 'HIGH', 'MAXIMUM'].indexOf(g.preset), 3], desc: 'LOW is the fastest, HIGH fits most devices, MAXIMUM is for strong graphics cards.' },
        pair('gfx_bloom', 'BLOOM & LIGHTS', g.bloomAndLighting, 'ON', 'OFF', 'Glowing lamps, sun and explosions.'),
        pair('gfx_shadow', 'SHADOWS', g.shadowQuality === 'REALISTIC', 'REALISTIC', 'SIMPLE', 'REALISTIC follows the shape of every fighter. SIMPLE is faster.'),
        pair('gfx_weather', 'WEATHER & WATER', g.weatherAndShaders === 'HIGH', 'HIGH', 'LOW', 'Rain, snow, wind and living water. LOW is faster.'),
        pair('gfx_res', 'RESOLUTION', g.resolutionScale === 'NATIVE', 'NATIVE', '1X (FAST)', 'NATIVE is the sharpest. 1X helps when the game stutters.'),
        // the same switches as Main Menu > Options > Graphics > Advanced (they only work on MAXIMUM)
        ...MAX_FEATURE_LABELS.map((f): PauseRow => ({
          id: `gfxmax_${f.key}`,
          label: f.label.replace('SPECULAR ASPHALT SHEEN', 'STREET SHEEN').replace('SOFT LONG SHADOWS', 'SOFT SHADOWS'),
          value: !max ? 'MAX ONLY' : g.maxFeatures[f.key] ? 'ON' : 'OFF',
          off: !max || !g.maxFeatures[f.key],
          step: max ? [g.maxFeatures[f.key] ? 1 : 0, 2] : undefined,
          tone: 'pink',
          desc: what[f.key] + (max ? '' : ' Switching it on also turns on MAXIMUM quality.'),
        })),
        { id: 'back', label: 'BACK', desc: 'Back to the options.' },
      ];
    }
    const filters = ['trinitron', 'scanlines', 'none'];
    const filter = this.getCurrentGraphicsFilter();
    const rows: PauseRow[] = [
      { id: 'audio', label: 'SOUND', value: this.sound.muted ? 'OFF' : 'ON', step: [this.sound.muted ? 0 : 1, 2], off: this.sound.muted, desc: 'Music and sound effects. M does it too, any time!' },
      { id: 'filter', label: 'SCREEN FILTER', value: filter === 'none' ? 'OFF' : filter.toUpperCase(), step: [filters.indexOf(filter), 3], off: filter === 'none', desc: 'The look of an old arcade screen, or a clean modern picture.' },
      { id: 'graphics', label: 'GRAPHICS', tone: 'blue', desc: 'Quality, shadows, weather and all the shiny stuff.' },
    ];
    if (!this.isMobilePortrait) {
      const isFs = this.isDesktopApp() || Boolean(document.fullscreenElement ?? (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement) || window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
      const devs: DeviceChoice[] = [this.p1Device, this.slotDevices[0] ?? 'gamepad0', this.slotDevices[1] ?? 'gamepad1', this.slotDevices[2] ?? 'gamepad2'];
      rows.push({ id: 'screen', label: 'SCREEN', value: isFs ? 'FULLSCREEN' : 'WINDOWED', step: [isFs ? 1 : 0, 2], desc: 'Fill the whole screen. Bigger screen, bigger brawl!' });
      devs.forEach((d, i) => rows.push({ id: `p${i + 1}`, label: `PLAYER ${i + 1}`, value: this.formatDeviceLabel(d), desc: i === 0 ? 'Keyboard or controller? AUTO takes whichever you touch.' : `What player ${i + 1} fights with.` }));
    }
    rows.push({ id: 'back', label: 'BACK', desc: 'All set? Then back to the pause menu.' });
    return rows;
  }

  private activatePauseOptionRow(id: string, dir: 1 | -1 = 1): void {
    if (id === 'audio') {
      this.sound.toggleMute();
      this.sound.playWhoosh();
    } else if (id === 'filter') {
      this.cycleGraphicsFilter(dir);
    } else if (id === 'screen') {
      if (!this.isDesktopApp()) {
        this.callbacks.onToggleFullscreen?.();
      }
      this.sound.playWhoosh();
    } else if (id === 'p1') {
      this.cyclePlayerDevice(1, dir);
    } else if (id === 'p2') {
      this.cyclePlayerDevice(2, dir);
    } else if (id === 'p3') {
      this.cyclePlayerDevice(3, dir);
    } else if (id === 'p4') {
      this.cyclePlayerDevice(4, dir);
    } else if (id === 'graphics') {
      this.pauseGfxMode = true;
      this.pauseAssignIdx = 0;
      this.sound.playWhoosh();
    } else if (id.startsWith('gfx_') || id.startsWith('gfxmax_')) {
      this.changePauseGraphics(id, dir);
    } else if (id === 'back') {
      if (this.pauseGfxMode) {
        this.leavePauseGraphics();
      } else {
        this.pauseAssignMode = false;
      }
      this.sound.playWhoosh();
    }
  }

  private leavePauseGraphics(): void {
    this.pauseGfxMode = false;
    this.pauseAssignIdx = Math.max(0, this.getPauseOptionsRows().findIndex((r) => r.id === 'graphics'));
  }

  /** ESC / B / Start inside the options pages: graphics -> options -> pause menu. */
  private pauseOptionsBack(): void {
    if (this.pauseGfxMode) this.leavePauseGraphics();
    else this.pauseAssignMode = false;
  }

  /** Live graphics changes from the pause menu. Everything applies on the fly except Stage 5 shadow maps. */
  private changePauseGraphics(id: string, dir: 1 | -1, warned = false): void {
    const g = getGraphicsSettings();
    const prevShadow = g.shadowQuality;
    const commit = () => {
      this.applyGraphicsSettings();
      this.callbacks.onGraphicsSettingsChanged?.();
      this.sound.playWhoosh();
      if (this.currentStage === 5 && getGraphicsSettings().shadowQuality !== prevShadow) {
        this.openPauseConfirm({
          title: 'RESTART REQUIRED',
          lines: ['Shadows change after a restart in this stage.', 'You can CONTINUE from your last checkpoint.'],
          yes: 'RESTART NOW',
          no: 'LATER',
          sel: 1,
          onYes: () => window.location.reload(),
        });
      }
    };
    const next: GraphicsPreset = (['LOW', 'HIGH', 'MAXIMUM'] as const)[((['LOW', 'HIGH', 'MAXIMUM'] as const).indexOf(g.preset) + dir + 3) % 3];
    if (isIPhone() && !warned && g.preset !== 'MAXIMUM' && (id.startsWith('gfxmax_') || (id === 'gfx_preset' && next === 'MAXIMUM'))) {
      this.openPauseConfirm({
        title: 'MAXIMUM ON IPHONE?',
        lines: ['It can run out of memory', 'and close the game. HIGH is safer.'],
        yes: 'USE MAXIMUM',
        no: 'NO',
        sel: 1,
        onYes: () => this.changePauseGraphics(id, dir, true),
      });
      return;
    }
    if (id.startsWith('gfxmax_')) {
      const key = id.slice('gfxmax_'.length) as MaxFeatureKey;
      if (g.preset !== 'MAXIMUM') {
        // these features only exist on MAXIMUM: switching one on turns MAXIMUM on
        applyGraphicsPreset('MAXIMUM');
        setMaxFeature(key, true);
        commit();
        return;
      }
      setMaxFeature(key, !g.maxFeatures[key]);
      commit();
      return;
    }
    if (id === 'gfx_preset') {
      applyGraphicsPreset(next);
    } else if (id === 'gfx_bloom') {
      updateGraphicsSettings({ bloomAndLighting: !g.bloomAndLighting });
    } else if (id === 'gfx_shadow') {
      updateGraphicsSettings({ shadowQuality: g.shadowQuality === 'REALISTIC' ? 'SIMPLE' : 'REALISTIC' });
    } else if (id === 'gfx_weather') {
      updateGraphicsSettings({ weatherAndShaders: g.weatherAndShaders === 'HIGH' ? 'LOW' : 'HIGH' });
    } else if (id === 'gfx_res') {
      updateGraphicsSettings({ resolutionScale: g.resolutionScale === 'NATIVE' ? 'PERFORMANCE' : 'NATIVE' });
    }
    commit();
  }

  private openPauseConfirm(c: NonNullable<BeatEmUpEngine['pauseConfirm']>): void {
    this.pauseConfirm = c;
    this.sound.playWhoosh();
  }

  private askExitToMenu(): void {
    this.openPauseConfirm({
      title: 'QUIT TO MAIN MENU?',
      lines: ['Progress since your last', 'checkpoint will be lost.'],
      yes: 'YES, QUIT',
      no: 'NO',
      sel: 1,
      onYes: () => {
        this.paused = false;
        this.stop();
        this.callbacks.onExitToMenu?.();
      },
    });
  }

  private resolvePauseConfirm(yes: boolean): void {
    const c = this.pauseConfirm;
    this.pauseConfirm = null;
    this.sound.playWhoosh();
    if (c && yes) c.onYes();
  }

  private formatDeviceLabel(dev: DeviceChoice): string {
    if (dev === 'keyboard') return 'KEYBOARD';
    if (dev === 'any') return 'AUTO';
    const idx = Number(dev.slice(7)) || 0;
    const name = padShortName(idx);
    return name ? `${name} (#${idx + 1})` : `PAD #${idx + 1} (NONE)`;
  }

  private cyclePlayerDevice(slotIdx: 1 | 2 | 3 | 4, dir: 1 | -1 = 1): void {
    const order: DeviceChoice[] =
      slotIdx === 1 ? ['any', 'keyboard', 'gamepad0', 'gamepad1', 'gamepad2', 'gamepad3'] : ['keyboard', 'gamepad0', 'gamepad1', 'gamepad2', 'gamepad3'];
    const arr: [DeviceChoice, DeviceChoice, DeviceChoice, DeviceChoice] = [
      this.p1Device,
      this.slotDevices[0] ?? 'gamepad0',
      this.slotDevices[1] ?? 'gamepad1',
      this.slotDevices[2] ?? 'gamepad2',
    ];
    const prevDev = arr[slotIdx - 1];
    const curIdx = Math.max(0, order.indexOf(prevDev));
    const nextDev = order[(curIdx + dir + order.length) % order.length];
    const conflictIdx = arr.findIndex((d, i) => i !== slotIdx - 1 && d === nextDev);
    if (conflictIdx >= 0) {
      arr[conflictIdx] = prevDev;
    }
    arr[slotIdx - 1] = nextDev;

    this.p1Device = arr[0];
    this.p1ActiveBrand = arr[0] === 'keyboard' || arr[0] === 'any' ? 'keyboard' : 'xbox';
    if (arr[0].startsWith('gamepad')) this.p1ActivePadIndex = Number(arr[0].slice(7)) || 0;
    this.slotDevices = [arr[1], arr[2], arr[3]];

    // Update any already-joined local co-op players immediately
    for (const ep of this.extraPlayers) {
      const num = ep.id === 'player2' ? 2 : ep.id === 'player3' ? 3 : 4;
      ep.device = arr[num - 1];
      ep.brand = ep.device === 'keyboard' ? 'keyboard' : 'xbox';
    }
    try {
      localStorage.setItem('cik_device_assignments', JSON.stringify(arr));
    } catch {
      // ignore
    }
    this.callbacks.onDevicesChanged?.(arr);
    this.sound.playWhoosh();
  }

  private getCurrentGraphicsFilter(): 'none' | 'scanlines' | 'trinitron' {
    try {
      const saved = localStorage.getItem('clash_graphics_filter');
      if (saved === 'none' || saved === 'scanlines' || saved === 'trinitron') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'trinitron';
  }

  private cycleGraphicsFilter(dir: 1 | -1 = 1): void {
    const order: Array<'none' | 'scanlines' | 'trinitron'> = ['trinitron', 'scanlines', 'none'];
    const cur = this.getCurrentGraphicsFilter();
    const idx = Math.max(0, order.indexOf(cur));
    const next = order[(idx + dir + order.length) % order.length];
    try {
      localStorage.setItem('clash_graphics_filter', next);
    } catch {
      // Ignore storage errors
    }
    const shell = document.querySelector('.arcade-shell');
    if (shell) {
      shell.classList.remove('filter-none', 'filter-scanlines', 'filter-trinitron');
      shell.classList.add(`filter-${next}`);
    }
    this.callbacks.onGraphicsFilterChange?.(next);
    this.sound.playWhoosh();
  }

  private initKeyListeners(): void {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (!this.running) return;
      this.sound.resumeIfNeeded();

      const kbJoinOpen =
        !this.isMobilePortrait &&
        this.extraPlayers.length + this.pendingJoins.length < 3 &&
        this.p1ActiveBrand !== 'keyboard' &&
        this.p1Device !== 'keyboard' &&
        !this.extraPlayers.some((s) => s.device === 'keyboard');
      const kbJoinKey = this.pendingJoins.some((pj) => pj.device === 'keyboard') || (code === 'Enter' && kbJoinOpen);
      if (this.boaRadio?.busy && !this.paused && !e.repeat && (code === 'KeyZ' || (code === 'Enter' && !kbJoinKey))) this.boaRadio.skip();
      if (this.shmup && !this.paused && code !== 'Escape' && code !== 'KeyP' && !kbJoinKey) {
        if (code === 'Space') e.preventDefault();
        this.keys.add(code); // the jets steer from the held arrow keys
        if (!e.repeat && this.slotContinues.size > 0 && this.kbContinueKey(code)) return; // Stage 2-2: CONTINUE
        if (!e.repeat) this.shmup.onKey(code);
        return;
      }
      if (code === 'Escape' || code === 'KeyP') {
        if (this.paused) this.pauseBack();
        else this.paused = true;
        return;
      }
      if (this.paused) {
        if (['Enter', 'Space', 'Tab'].includes(code)) e.preventDefault();
        this.pauseKey(code);
        return;
      }
      if (code === 'KeyM') {
        this.sound.toggleMute();
        return;
      }

      if (!this.keys.has(code)) {
        this.keys.add(code);
        if (!this.paused) {
          // Keyboard Hero Select if keyboard player is joining
          const kbJoin = this.pendingJoins.find((pj) => pj.device === 'keyboard');
          if (kbJoin) {
            const avail = this.getAvailableFighters();
            if (avail.length > 0) {
              if (code === 'ArrowUp' || code === 'ArrowLeft') {
                kbJoin.fighterIdx = (kbJoin.fighterIdx - 1 + avail.length) % avail.length;
                this.sound.playWhoosh();
                return;
              }
              if (code === 'ArrowDown' || code === 'ArrowRight') {
                kbJoin.fighterIdx = (kbJoin.fighterIdx + 1) % avail.length;
                this.sound.playWhoosh();
                return;
              }
              if (code === 'Enter' || code === 'KeyZ' || code === 'Space') {
                this.confirmPendingJoin(kbJoin);
                return;
              }
              if (code === 'KeyX') {
                this.pendingJoins = this.pendingJoins.filter((pj) => pj !== kbJoin);
                return;
              }
            }
          }

          if (this.shmup) {
            // Stage 1-2: the only keyboard action the engine handles mid-flight is the drop-in join
            if (code === 'Enter' && kbJoinOpen && !this.pendingJoins.some((pj) => pj.device === 'keyboard')) this.startJoinHeroSelect('keyboard', 'keyboard');
            return;
          }

          // Per-player Continue / Hero Re-select on Keyboard when dead while teammates are alive
          if (this.kbContinueKey(code)) return;

          // Drop-in extra player via Keyboard Enter ONLY when P1 is on a Controller and keyboard is free
          if (
            !this.isMobilePortrait &&
            this.extraPlayers.length + this.pendingJoins.length < 3 &&
            !this.joinCutsceneBlocked()
          ) {
            if (
              code === 'Enter' &&
              this.p1ActiveBrand !== 'keyboard' &&
              this.p1Device !== 'keyboard' &&
              !this.extraPlayers.some((s) => s.device === 'keyboard') &&
              !this.pendingJoins.some((pj) => pj.device === 'keyboard')
            ) {
              this.startJoinHeroSelect('keyboard', 'keyboard');
              return;
            }
          }

          if (this.stageIntroCutscene) {
            if (this.stageIntroCutscene.timer >= 0.6 && ['KeyZ', 'Enter', 'Space'].includes(code)) {
              this.stageIntroCutscene = null;
              this.sound.playWhoosh();
            }
            return;
          }
          if (this.bossCutscene) {
            if (code === 'KeyZ' || code === 'Enter' || code === 'Space') this.advanceBossCutscene();
            return;
          }
          if (this.bossIntroPending) return;

          const p1AllowsKb = this.p1Device === 'any' || this.p1Device === 'keyboard';
          if (p1AllowsKb && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyZ', 'KeyX', 'KeyC', 'KeyA', 'Space'].includes(code)) {
            this.p1ActiveBrand = 'keyboard';
          }
          if (p1AllowsKb && this.player.lives > 0) {
            if (code === 'KeyZ') this.handleAttackPress(this.player);
            if (code === 'KeyX') this.handleKickPress(this.player);
            if (code === 'KeyC' || code === 'Space') this.handleJumpPress(this.player);
            if (code === 'KeyA') this.handleSpecialPress(this.player);
          }

          for (const slot of this.extraPlayers) {
            if (slot.player.lives <= 0) continue;
            if (slot.device === 'keyboard') {
              slot.brand = 'keyboard';
              if (code === 'KeyZ') this.handleAttackPress(slot.player);
              if (code === 'KeyX') this.handleKickPress(slot.player);
              if (code === 'KeyC' || code === 'Space') this.handleJumpPress(slot.player);
              if (code === 'KeyA') this.handleSpecialPress(slot.player);
            }
          }
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    // a key (or touch) released while the window lost focus never sends its up event: drop every held input,
    // or the hero keeps running in that direction when play resumes
    const releaseAll = () => {
      this.keys.clear();
      this.touchHeld.clear();
      this.touchChargeHeld = false;
    };
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseAll();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.running) return;
      const rect = this.canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.viewW;
      const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.viewH;
      const p1Cont = this.player.lives <= 0 ? this.slotContinues.get(this.player) : undefined;
      // (the countdown itself only takes START: on a phone the glowing II button)
      if (p1Cont && p1Cont.phase === 'hero_select' && px >= 12 && px <= 432 && py >= 12 && py <= 86) {
        this.confirmSlotContinue(this.player);
        return;
      }

      if (!this.paused) return;
      if (this.pauseConfirm) {
        const pick = this.pauseView.hitConfirm(px, py, this.viewW, this.viewH);
        if (pick !== null) this.resolvePauseConfirm(pick === 0);
        return;
      }
      const rows = this.pauseAssignMode ? this.getPauseOptionsRows() : this.getPauseMainRows();
      const hit = this.pauseView.hit(px, py, this.viewW, this.viewH, this.getPausePage(), rows.length);
      if (!hit) return;
      if (this.pauseAssignMode) {
        this.pauseAssignIdx = hit.idx;
        this.activatePauseOptionRow(rows[hit.idx].id, hit.dir);
      } else {
        this.pauseMenuIdx = hit.idx;
        this.activatePauseMain();
      }
    });
    // the mouse picks the row it is over
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.paused || !this.running || e.pointerType !== 'mouse') return;
      const rect = this.canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.viewW;
      const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.viewH;
      if (this.pauseConfirm) {
        this.pauseConfirm.sel = this.pauseView.hitConfirm(px, py, this.viewW, this.viewH) ?? this.pauseConfirm.sel;
        return;
      }
      const n = this.pauseAssignMode ? this.getPauseOptionsRows().length : 3;
      const hit = this.pauseView.hit(px, py, this.viewW, this.viewH, this.getPausePage(), n);
      if (!hit) return;
      if (this.pauseAssignMode) this.pauseAssignIdx = hit.idx;
      else this.pauseMenuIdx = hit.idx;
    });
  }

  /** one step out of the pause menu: question -> page -> pause menu -> the game */
  private pauseBack(): void {
    if (this.pauseConfirm) this.resolvePauseConfirm(false);
    else if (this.pauseAssignMode) this.pauseOptionsBack();
    else this.paused = false;
  }

  /** the pause menu's arrows and Enter (keyboard, and the touch d-pad and buttons) */
  private pauseKey(code: string): void {
    if (this.pauseConfirm) {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(code)) {
        this.pauseConfirm.sel = this.pauseConfirm.sel === 0 ? 1 : 0;
        this.sound.playWhoosh();
      } else if (code === 'Enter' || code === 'Space') {
        this.resolvePauseConfirm(this.pauseConfirm.sel === 0);
      }
      return;
    }
    if (this.pauseAssignMode) {
      const rows = this.getPauseOptionsRows();
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        this.pauseAssignIdx = (this.pauseAssignIdx + (code === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
        this.sound.playWhoosh();
      } else if (code === 'ArrowLeft' || code === 'ArrowRight') {
        const curRow = rows[this.pauseAssignIdx];
        if (curRow && curRow.id !== 'back') {
          this.activatePauseOptionRow(curRow.id, code === 'ArrowRight' ? 1 : -1);
        }
      } else if (code === 'Enter' || code === 'Space') {
        const curRow = rows[this.pauseAssignIdx];
        if (curRow) this.activatePauseOptionRow(curRow.id, 1);
      }
      return;
    }

    if (code === 'ArrowUp' || code === 'ArrowDown') {
      const dir = code === 'ArrowDown' ? 1 : -1;
      this.pauseMenuIdx = (this.pauseMenuIdx + dir + 3) % 3;
      this.sound.playWhoosh();
    } else if (code === 'Enter' || code === 'Space') {
      this.activatePauseMain();
    }
  }

  private activatePauseMain(): void {
    if (this.pauseMenuIdx === 0) this.paused = false;
    else if (this.pauseMenuIdx === 1) {
      this.pauseAssignMode = true;
      this.pauseAssignIdx = 0;
      this.sound.playWhoosh();
    } else this.askExitToMenu();
  }

  public setVirtualInput(action: 'up' | 'down' | 'left' | 'right' | 'atk' | 'kick' | 'jmp' | 'spc', pressed: boolean): void {
    if (pressed) {
      this.sound.resumeIfNeeded();
    }
    const map: Record<string, string> = {
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
    };
    if (map[action]) {
      const wasDown = this.keys.has(map[action]);
      if (pressed && !wasDown && this.running && this.paused && !Object.values(map).some((k) => this.keys.has(k))) this.pauseKey(map[action]);
      if (pressed) this.keys.add(map[action]);
      else this.keys.delete(map[action]);
      // Touch d-pad on the Continue hero picker: UP / LEFT = previous hero, DOWN / RIGHT = next (once per push)
      const padCont = pressed && !wasDown && this.running && !this.paused && this.player.lives <= 0 ? this.slotContinues.get(this.player) : undefined;
      const otherHeld = Object.values(map).some((k) => k !== map[action] && this.keys.has(k)); // diagonals: first direction wins
      if (padCont && padCont.phase !== 'game_over' && !otherHeld) {
        padCont.phase = 'hero_select';
        padCont.heroIdx = (padCont.heroIdx + (action === 'up' || action === 'left' ? 3 : 1)) % 4;
        this.sound.playWhoosh();
      }
      return;
    }
    if (pressed && this.running && this.paused) {
      if (action === 'atk' || action === 'jmp') this.pauseKey('Enter');
      else this.pauseBack();
      return;
    }
    const mobileCont = pressed && this.running && this.player.lives <= 0 ? this.slotContinues.get(this.player) : undefined;
    if (mobileCont && mobileCont.phase !== 'game_over') {
      if (mobileCont.phase === 'countdown') return; // only START (the II button) continues
      if (action === 'left' || action === 'up') {
        mobileCont.heroIdx = (mobileCont.heroIdx + 3) % 4;
        this.sound.playWhoosh();
      } else if (action === 'right' || action === 'down') {
        mobileCont.heroIdx = (mobileCont.heroIdx + 1) % 4;
        this.sound.playWhoosh();
      } else if (action === 'atk' || action === 'jmp') {
        this.confirmSlotContinue(this.player);
      }
      return;
    }
    if (this.shmup) {
      if (pressed) this.touchHeld.add(action);
      else this.touchHeld.delete(action);
      if (this.shmup instanceof ContraStage) {
        if (pressed && this.running && !this.paused && action === 'atk') this.shmup.onKey('KeyZ'); // tap also skips the radio
        return;
      }
      if (action !== 'atk') this.touchChargeHeld = pressed; // Stage 3-1: hold to charge the plasma beam
      if (pressed && this.running && !this.paused) this.shmup.onKey(action === 'atk' ? 'KeyZ' : 'KeyA');
      return;
    }
    if (pressed && this.running && !this.paused) {
      if (this.stageIntroCutscene) {
        if (this.stageIntroCutscene.timer >= 0.6 && action === 'atk') {
          this.stageIntroCutscene = null;
          this.sound.playWhoosh();
        }
        return;
      }
      if (this.bossCutscene) {
        if (action === 'atk') this.advanceBossCutscene();
        return;
      }
      if (this.bossIntroPending) return;
      if (action === 'atk') this.handleAttackPress();
      if (action === 'kick') this.handleKickPress();
      if (action === 'jmp') this.handleJumpPress();
      if (action === 'spc') this.handleSpecialPress();
    }
  }

  private getViewportWorldBounds(): { viewLeft: number; viewRight: number } {
    return {
      viewLeft: this.cameraX,
      viewRight: this.cameraX + this.viewW,
    };
  }

  private getEnemyHalfWidth(type: EnemyType): number {
    if (type === 'bhim') return 72;
    if (type === 'monkey') return 42;
    if (type === 'gunner') return 44;
    if (type === 'stalker') return this.stalker.halfX(this.laneTop + 80);
    if (type === 'machine') return this.machineLenPx(this.currentStage === 2 ? 'truck' : 'excavator', this.laneTop + 120) * 0.45;
    if (type === 'quesadilla1' || type === 'quesadilla2') {
      const folder = type === 'quesadilla2' ? 'quesadilla2' : 'quesadilla';
      const qImg = this.sprites.get(`${folder}/q_01.png`);
      return qImg ? qImg.width * 1.28 * 0.5 : 220;
    }
    if (type === 'broccoli') {
      const bImg = this.sprites.get('broccoli/walk_01.png');
      return bImg ? bImg.width * this.getBroccoliBossScale() * 0.5 : 135;
    }
    if (type === 'wakanda' || type === 'bearbahadur') return 75 * this.getCaveDuoScale();
    const frame = this.sprites.getEnemyFrame(type, 'idle', 0);
    const img = this.sprites.get(frame);
    if (img) {
      const isBoss = type === 'vickey' || type === 'mahanayak';
      const scale = isBoss
        ? type === 'vickey' ? VICKEY_HD_SCALE : 1.42
        : this.sprites.getStandardHumanScale(
            HD_GOON[type]
              ? hdGoonFrame(HD_GOON[type]!, 1)
              : type === 'kala'
              ? 'kala/kala_01.png'
              : type === 'kalyani'
                ? 'kalyani/kalyani_01.png'
                : type === 'rekha'
                  ? 'rekha/rekha_01.png'
                  : type === 'champa'
                    ? 'champa/champa_combat_01.png'
                    : type === 'punk'
                      ? 'punk/punk_01.png'
                      : 'enemy_01.png',
            1.24
          );
      return img.width * scale * 0.5;
    }
    return type === 'vickey' || type === 'mahanayak' ? 110 : 65;
  }

  /** boss / mini-boss HP pool multiplier for the number of heroes in the fight */
  private bossHpMult(n: number): number {
    return n > 1 ? (n - 1) * 2 : 1;
  }

  /** a hero dropped in mid-fight: grow every live boss / mini-boss HP pool (keeping its current HP fraction) */
  private rescaleBossHpForPlayers(): void {
    const n = this.getActivePlayerCount();
    for (const en of this.enemies) {
      if (en.hpPlayers === undefined || en.hp <= 0 || n <= en.hpPlayers) continue;
      const k = this.bossHpMult(n) / this.bossHpMult(en.hpPlayers);
      en.maxHp = Math.round(en.maxHp * k);
      en.hp = Math.max(1, Math.round(en.hp * k));
      if (en.machine) en.machine.hpLag = en.hp;
      en.hpPlayers = n;
    }
  }

  /** dev: one-hit kills for this enemy (full mode: everyone; minions mode: everyone but bosses and mini-bosses) */
  /** Seconds at the end of a live knockdown spent getting back up (lying -> stagger -> fighting). */
  private static readonly GETUP_TIME = 0.42;

  /** Knockdown resistance (Streets of Rage poise): 0 = keeps its own scripted reactions (never knocked down by this). */
  private knockdownResist(en: Enemy): number {
    switch (en.type) {
      case 'thug2':
      case 'kala':
        return 9;
      case 'vickey':
      case 'mahanayak':
        return 14;
      case 'quesadilla1':
      case 'quesadilla2':
      case 'broccoli':
      case 'wakanda':
      case 'bearbahadur':
      case 'bhim':
      case 'stalker':
      case 'machine':
        return 0;
      default:
        return en.hpPlayers !== undefined ? 14 : 5; // standard goons: a full combo, a jump attack or a special puts them down
    }
  }

  /** Adds a hit's poise damage; true when it knocks the (still alive) enemy off their feet. */
  private addKnockdownHit(en: Enemy, power: number): boolean {
    const resist = this.knockdownResist(en);
    if (resist <= 0 || en.machine) return false;
    if (this.elapsed - (en.kdLastHit ?? -99) > 1.1) en.kdMeter = 0; // combo dropped: poise recovers
    en.kdLastHit = this.elapsed;
    en.kdMeter = (en.kdMeter ?? 0) + power;
    if (en.kdMeter < resist) return false;
    en.kdMeter = 0;
    return true;
  }

  /** Sends a live enemy flying onto the road; they land, lie there, then get back up (see enemyLanded / 'down'). */
  private knockDownEnemy(en: Enemy, dir: 1 | -1, heavy: boolean): void {
    en.state = 'falling';
    en.stateTimer = 0.36;
    en.animTime = 0;
    en.vx = dir * (heavy ? 250 : 200);
    en.vz = 0;
    en.attackHitPlayer = false;
    en.armor = 0;
    this.impactFreeze(heavy, false);
  }

  /**
   * Knockdown / KO hit-stop: the frame holds (0.22 s, a KO 0.26 s), then the enemy launches out of it with a hard
   * shake. Ones landing close together (crowds, juggles) keep a short 0.08 s freeze so the fight never stutters.
   */
  private impactFreeze(heavy: boolean, ko: boolean): void {
    if (this.elapsed - this.lastKdStopAt > 0.5) {
      this.lastKdStopAt = this.elapsed;
      this.hitStop = Math.max(this.hitStop, ko ? 0.26 : 0.22);
      this.screenShake = Math.max(this.screenShake, ko ? 13 : heavy ? 11 : 9);
    } else {
      this.hitStop = Math.max(this.hitStop, 0.08);
    }
  }

  /** 0 = not getting up; otherwise 0..1 progress through the get-up at the end of a live knockdown. */
  private enemyGetUpK(en: Enemy): number {
    if (en.state !== 'down' || en.hp <= 0 || en.stateTimer >= BeatEmUpEngine.GETUP_TIME) return 0;
    return Math.min(1, Math.max(0.001, 1 - en.stateTimer / BeatEmUpEngine.GETUP_TIME));
  }

  private oneHitFor(en: Enemy): boolean {
    if (this.oneHitKillMode) return true;
    return this.oneHitMinionsMode && en.hpPlayers === undefined && !this.isBossType(en.type) && !en.machine && en.type !== 'stalker';
  }

  private isBossType(t: EnemyType): boolean {
    return t === 'vickey' || t === 'mahanayak' || t === 'quesadilla1' || t === 'quesadilla2' || t === 'broccoli' || t === 'wakanda' || t === 'bearbahadur';
  }

  /** Cave bosses (Broccoli, Wakanda, Bear Bahadur) all share one height: 0.75 of the original cave-boss height, then 45% smaller. */
  private static readonly CAVE_BOSS_SHRINK = 0.55;

  /** Broccoli stands as tall as his co-bosses Wakanda and Bear Bahadur. */
  private getBroccoliBossScale(): number {
    return this.getCaveBossBaseScale() * 0.75 * BeatEmUpEngine.CAVE_BOSS_SHRINK;
  }

  /** Original Broccoli height reference (2x Mahanayak): the co-boss size is still derived from it. */
  private getCaveBossBaseScale(): number {
    const mahanayakImg = this.sprites.get('mahanayak/mahanayak_01.png');
    const targetBossH = (mahanayakImg ? this.sprites.getVisibleBounds(mahanayakImg).visibleHeight : 175) * 1.42 * 2.0;
    const bRefImg = this.sprites.get('broccoli/walk_01.png');
    const bVisH = bRefImg ? this.sprites.getVisibleBounds(bRefImg).visibleHeight : 280;
    return targetBossH / Math.max(1, bVisH);
  }

  private getBossDialogueLines(mode: BossCutsceneMode) {
    if (mode === 'miniOutro') return QUESADILLA_MINI_DEFEAT_DIALOGUE;
    const story = CHARACTER_STORIES[this.selectedFighter] ?? CHARACTER_STORIES.saroj;
    const heroName = story.displayName;
    if (mode === 'policeThanks') return getPoliceThanksDialogue(heroName);
    if (mode === 'apology') {
      return story.alienApologyDialogue;
    }
    if (this.currentStage === 5) {
      if (this.stage5CavePhase === 'cave_fight') {
        return mode === 'intro' ? getBroccoliIntroDialogue(heroName) : getBroccoliOutroDialogue(heroName);
      }
      if (mode === 'outro') {
        return getQuesadillaConfessionDialogue(heroName);
      }
      const activeWave = this.waves.find((w) => w.spawned && !w.cleared && w.isBoss);
      return activeWave?.bossKind === 'mini' ? story.stage5MiniBossDialogue : story.stage5BossDialogue;
    }
    if (this.currentStage === 4) {
      return mode === 'intro' ? story.stage4BossIntroDialogue : story.stage4BossOutroDialogue;
    }
    if (this.currentStage === 3) {
      return mode === 'intro' ? story.stage3BossIntroDialogue : story.stage3BossOutroDialogue;
    }
    if (this.currentStage === 2) {
      return mode === 'intro' ? story.stage2BossIntroDialogue : story.stage2BossOutroDialogue;
    }
    return mode === 'intro' ? story.bossIntroDialogue : story.bossOutroDialogue;
  }

  /** which Quesadilla line the voice is playing for (mode:step), or null */
  private quesVoiceKey: string | null = null;
  /** Every frame: a NEW Quesadilla line restarts his voice from the top; any other speaker / no dialogue stops it. */
  private syncQuesadillaVoice(): void {
    const cs = this.bossCutscene;
    let key: string | null = null;
    if (cs && this.currentStage === 5 && this.running) {
      const ln = this.getBossDialogueLines(cs.mode)[cs.step];
      if (ln && ln.speaker === 'boss' && /QUESADILLA/i.test(ln.name)) key = `${cs.mode}:${cs.step}`;
    }
    if (key === this.quesVoiceKey) return;
    if (this.quesVoiceKey) this.sound.stopVoiceClip(QUESADILLA_VOICE);
    this.quesVoiceKey = key;
    if (key) this.sound.playRawClip(QUESADILLA_VOICE, 1);
  }

  /** seconds left of the pre-boss freeze while Kiran taunts (the world holds still, only his taunt plays) */
  private tauntFreeze = 0;
  private hadStageIntro = false;
  /** Kiran (any player) beckons "come on": at the start of a stage, and right before a boss fight (with a freeze) */
  private startKiranTaunt(freeze: boolean): void {
    let any = false;
    for (const e of this.getAllPlayerEntries()) {
      if (e.fighter !== 'kiran' || e.p.lives <= 0 || e.p.yOffset < 0 || (e.p.state !== 'idle' && e.p.state !== 'walk')) continue;
      e.p.state = 'idle';
      e.p.tauntT = KIRAN_TAUNT_SHORT;
      any = true;
    }
    if (any && freeze) this.tauntFreeze = 0.8;
  }
  /** a stage intro just ended (skipped or played out): Kiran taunts */
  private syncKiranTaunt(): void {
    const intro = !!this.stageIntroCutscene;
    if (this.hadStageIntro && !intro && !this.shmup) this.startKiranTaunt(false);
    this.hadStageIntro = intro;
  }

  /** which cutscene line (mode:step) the speaker's gibberish voice is playing for, or null */
  private cutVoiceKey: string | null = null;
  private voiceHushed = false;
  /** Every frame: the speaking character's voice plays while their photo talks; a new line restarts it, silence stops it. */
  private syncCutsceneVoice(): void {
    if (this.paused) {
      // paused: nobody talks (the radio's line voice too); a cutscene line still talking picks its voice up again
      if (!this.voiceHushed) this.sound.stopRadioVoice();
      this.voiceHushed = true;
      this.cutVoiceKey = null;
      return;
    }
    this.voiceHushed = false;
    const cs = this.bossCutscene;
    let key: string | null = null;
    let voice: string | null = null;
    if (cs && this.running) {
      const ln = this.getBossDialogueLines(cs.mode)[cs.step];
      if (ln && !/QUESADILLA/i.test(ln.name) && cs.popTime < Math.min(4.2, 0.7 + ln.text.length * 0.045)) {
        voice = speakerVoice(ln.name);
        if (voice) key = `${cs.mode}:${cs.step}`;
      }
    }
    if (key === this.cutVoiceKey) return;
    if (this.cutVoiceKey) this.sound.stopRadioVoice();
    this.cutVoiceKey = key;
    if (key && voice) this.sound.playRadioVoice(voice);
  }

  private advanceBossCutscene(): void {
    const cs = this.bossCutscene;
    if (!cs) return;
    this.sound.playWhoosh();
    cs.step += 1;
    cs.popTime = 0;
    const lines = this.getBossDialogueLines(cs.mode);
    if (cs.step >= lines.length) {
      if (cs.mode === 'intro') {
        this.bossCutscene = null;
        this.bossIntroPending = false;
        this.bossOutroDelayTimer = 0;
        this.bossOutroPendingPos = null;
        this.startKiranTaunt(true);
        this.bossBannerTimer = 3.0;
        this.fightBannerTimer = 1.4;
        this.sound.playFightVoice();
        this.sound.playGoChime();
        this.sound.playSiren();
      } else if (cs.mode === 'miniOutro') {
        // Quesadilla finished his "tactical retreat" line: get up, sprint off right, then unlock the camera
        this.bossCutscene = null;
        const onDone = this.pendingMiniExitDone ?? (() => undefined);
        this.pendingMiniExitDone = null;
        if (this.cutsceneActor) {
          this.bossExit = { phase: 'getup', timer: 0, getupDur: 1.0, speed: 380, animRate: 2.2, onDone };
          this.sound.playWhoosh();
        } else {
          onDone();
        }
      } else if (cs.mode === 'policeThanks') {
        this.bossCutscene = null;
        const done = this.pendingPoliceThanksDone;
        this.pendingPoliceThanksDone = null;
        done?.();
      } else if (cs.mode === 'outro' && this.currentStage === 5) {
        this.bossCutscene = null;
        this.bossIntroPending = false;
        this.bossOutroDelayTimer = 0;
        this.bossOutroPendingPos = null;
        if (this.stage5CavePhase === 'outdoor') {
          this.bossOutroPos = null;
          const startEnding = () => this.playQuesadillaSwimAwayVideo();
          if (this.cutsceneActor) {
            // "TACTICAL RETREAT NUMBER TWO!": he scrambles up and sprints off the right edge, then the cliff leap
            this.bossExit = { phase: 'getup', timer: 0, getupDur: 1.0, speed: 380, animRate: 2.2, onDone: startEnding };
            this.sound.playWhoosh();
          } else {
            startEnding();
          }
        } else {
          const pos = this.bossOutroPos ?? { x: this.cameraX + this.viewW * 0.68, z: this.laneTop + 125, facing: -1 as const };
          this.bossOutroPos = null;
          this.stage5World3d?.openCaveCeiling();
          this.screenShake = 14;
          this.sound.playSiren();
          this.ufoAbduction = {
            x: this.clampCutsceneX(pos.x),
            z: pos.z,
            facing: pos.facing,
            timer: 0,
            heliX: 0,
            heliY: 0,
            bumpTriggered: false,
            blastTriggered: false,
          };
        }
      } else if (cs.mode === 'outro' && this.currentStage === 4) {
        // No UFO apology / alien-departure epilogue after Chitwan: Mahanayak walks off the right edge, then stage clear
        this.bossCutscene = null;
        this.bossIntroPending = false;
        this.sound.playGoChime();
        if (this.cutsceneActor) {
          this.bossExit = { phase: 'run', timer: 0, getupDur: 0, speed: 230, animRate: 1, onDone: () => this.finishChitwanStage() };
        } else {
          this.finishChitwanStage();
        }
      } else if (cs.mode === 'apology') {
        this.bossCutscene = null;
        this.epilogueTimer = 0.001;
        this.sound.playEndingMusic();
        this.sound.playGoChime();
      } else {
        this.bossCutscene = null;
        this.bossIntroPending = false;
        this.bossOutroDelayTimer = 0;
        this.bossOutroPendingPos = null;
        const pos = this.bossOutroPos ?? { x: this.cameraX + this.viewW * 0.68, z: this.laneTop + 125, facing: -1 as const };
        this.bossTransform = { x: this.clampCutsceneX(pos.x), z: pos.z, facing: pos.facing, timer: 0, duration: 3.0, sparkAcc: 0 };
        this.sound.playSiren();
      }
    }
  }

  public startNewGame(
    startX = 140,
    hp = PLAYER_MAX_HP,
    lives = 7,
    score = 0,
    existingSessionId: string | null = null,
    stage: 1 | 2 | 3 | 4 | 5 = 1,
    fighter: FighterId = this.selectedFighter,
    options?: {
      twoPlayer?: boolean;
      playerCount?: 1 | 2 | 3 | 4;
      p2Fighter?: FighterId;
      p1Device?: DeviceChoice;
      p2Device?: DeviceChoice;
      slotDevices?: DeviceChoice[];
      extraConfigs?: Array<{ fighter: FighterId; device: DeviceChoice }>;
      flyCamera?: boolean;
      oneHitKill?: boolean;
      oneHitMinions?: boolean;
      infBombsJet?: boolean;
      infBombsRun?: boolean;
      startInIcyCave?: boolean;
    }
  ): void {
    this.dropPaintedCaches();
    releaseOtherStageTextures(stage); // iPhones only: the other stages' textures go
    warmStageTextures(stage);
    if (stage < 5) warmNextStageTextures(stage + 1);
    if (stage === 1) readySection('1-2', ensureShmupAssets); // Stage 1-2 jets, dragon, UFO and sky load in the background
    if (stage === 3) readySection('3-1', ensureSideShmupAssets); // Stage 3-1 side jets, Sanctum Dragon and the photo panorama
    if (stage === 2) readySection('2-2', () => ensureContraAssets()); // Stage 2-2 hero sheets, creatures and the spirit stag
    this.flyCameraMode = Boolean(options?.flyCamera);
    if (options !== undefined) {
      this.oneHitKillMode = Boolean(options.oneHitKill);
      this.oneHitMinionsMode = !this.oneHitKillMode && Boolean(options.oneHitMinions);
      this.infBombsJet = Boolean(options.infBombsJet);
      this.infBombsRun = Boolean(options.infBombsRun);
    }
    const prevP1GameOver = stage >= 2 && !options && this.player.lives <= 0;
    const prevExtras = stage >= 2 && !options ? [...this.extraPlayers] : [];
    const gameOverPlayers: Player[] = [];
    // Stage-to-stage carry keeps the special escalation; New Game / stage select (options given) restarts at Level 1
    const carryTier = stage >= 2 && !options && existingSessionId !== null && !prevP1GameOver ? this.player?.specialTier ?? 1 : 1;
    this.stop();
    this.sound.stopVoiceClip(ALIEN_EXTRACT_VOICE); // the disguised-alien extraction voice never bleeds into the next stage
    this.currentStage = stage;
    this.callbacks.onStageReached?.(stage);
    this.selectedFighter = fighter;
    this.elapsed = 0;
    this.player = this.createPlayer(startX, prevP1GameOver ? 0 : hp, prevP1GameOver ? 0 : lives, score, 'player');
    this.player.specialTier = carryTier;
    this.extraPlayers = [];
    if (options?.slotDevices && options.slotDevices.length > 0) {
      this.slotDevices = options.slotDevices;
    }
    const slotIds: Array<'player2' | 'player3' | 'player4'> = ['player2', 'player3', 'player4'];
    const slotLabels: Array<'P2' | 'P3' | 'P4'> = ['P2', 'P3', 'P4'];
    const slotColors = ['#38bdf8', '#4ade80', '#f472b6'];

    if (options && !this.isMobilePortrait) {
      // 'any' = AUTO: P1 is whoever plays first (keyboard or any pad); other devices join as P2-P4 with Start
      this.p1Device = options.p1Device ?? 'any';
      const configs: Array<{ fighter: FighterId; device: DeviceChoice }> = options.extraConfigs
        ? options.extraConfigs
        : options.twoPlayer
          ? [{ fighter: options.p2Fighter ?? (fighter === 'saroj' ? 'kiran' : 'saroj'), device: options.p2Device ?? 'gamepad0' }]
          : [];
      configs.slice(0, 3).forEach((cfg, idx) => {
        const pl = this.createPlayer(Math.max(80, startX - 45 * (idx + 1)), PLAYER_MAX_HP, 5, 0, slotIds[idx]);
        pl.z = Math.min(this.laneBottom - 20, this.laneTop + 36 + idx * 44);
        pl.specialUses = 3;
        this.extraPlayers.push({
          id: slotIds[idx],
          label: slotLabels[idx],
          color: slotColors[idx],
          player: pl,
          fighter: cfg.fighter,
          device: cfg.device,
          brand: cfg.device.startsWith('gamepad') ? 'xbox' : 'keyboard',
          latestGp: null,
          usesMainKeys: false,
          respawnDropPending: false,
          targetEnemy: null,
        });
      });
    } else if (prevExtras.length > 0 && !this.isMobilePortrait) {
      prevExtras.forEach((prev, idx) => {
        const isDead = prev.player.lives <= 0;
        const pl = this.createPlayer(
          Math.max(80, startX - 45 * (idx + 1)),
          isDead ? 0 : PLAYER_MAX_HP,
          prev.player.lives,
          prev.player.score,
          prev.id
        );
        pl.z = Math.min(this.laneBottom - 20, this.laneTop + 36 + idx * 44);
        pl.specialUses = isDead ? 0 : 3;
        pl.specialTier = isDead ? 1 : prev.player.specialTier ?? 1;
        this.extraPlayers.push({
          ...prev,
          player: pl,
          latestGp: null,
          respawnDropPending: false,
          targetEnemy: null,
        });
        if (isDead) gameOverPlayers.push(pl);
      });
    } else if (this.isMobilePortrait) {
      this.p1Device = 'any';
    }

    this.p1ActiveBrand = this.p1Device.startsWith('gamepad') ? 'xbox' : 'keyboard';
    if (this.p1Device.startsWith('gamepad')) this.p1ActivePadIndex = Number(this.p1Device.slice(7)) || 0;
    if (this.p1Device === 'any' && this.menuLastPadIndex !== null) {
      const mp = navigator.getGamepads?.()[this.menuLastPadIndex];
      if (mp && mp.connected) {
        this.p1ActiveBrand = detectControllerBrand(mp.id);
        this.p1ActivePadIndex = this.menuLastPadIndex;
      }
    }
    this.p1TargetEnemy = null;
    this.cameraX = Math.max(0, startX - 240);
    this.cameraY = 0;
    this.enemies = [];
    this.streetTrash = [];
    this.pendingJoins = [];
    this.slotContinues.clear();
    this.startGlowOn = false;
    document.getElementById('btn-pause')?.classList.remove('start-glow');
    if (prevP1GameOver) {
      this.slotContinues.set(this.player, { phase: 'game_over', timer: 0, heroIdx: 0, navDir: 0, navTime: 0 });
    }
    for (const pl of gameOverPlayers) {
      this.slotContinues.set(pl, { phase: 'game_over', timer: 0, heroIdx: 0, navDir: 0, navTime: 0 });
    }
    this.soccerBalls = [];
    if (fighter === 'striker') {
      this.soccerBalls.push(this.createSoccerBall('player', this.player));
    }
    for (const s of this.extraPlayers) {
      if (s.fighter === 'striker') {
        this.soccerBalls.push(this.createSoccerBall(s.id, s.player));
      }
    }
    this.sparks = [];
    this.blood = [];
    this.bloodPools = [];
    this.bloodFx.clear();
    this.bloodFx.preload();
    this.gore = [];
    this.nearItem = null;
    this.policeSpecial = null;
    this.permanentDecals = [];
    this.corpses = [];
    this.wildlife.reset(this.cameraX, this.currentStage);
    this.boa.reset();
    this.stampede.reset();
    this.boaRadio?.clear();
    this.boaDuck = 1;
    this.sound.setMusicDuck(1);
    this.birds.reset();
    this.fish.reset();
    this.gunnerPending = 0;
    this.gunnerBossReinforced = false;
    this.gunnerCaveTimer = -1;
    this.buckshot = [];
    this.resetNewsHeli();
    this.buckshotHits.clear();
    this.gunFlashes = [];
    this.gunnerSmoke = [];
    this.dragon = null;
    this.dragonShards = [];
    this.dragonFrame = null;
    this.chickens = [];
    this.chickenFeathers = [];
    this.chickenNextSpawnX = 0;
    this.gunnerSmokeT.clear();
    if (this.pokharaTankRig) releaseTankRig(this.pokharaTankRig);
    this.pokharaTankRig = null;
    this.pokharaTankMuzzle = null;
    this.pokharaTankAim = { yaw: 2.2, pitch: 0 };
    this.stalkerWave = null;
    this.stalkerPending = false;
    this.stalker.reset();
    this.resetMachineBoss();
    this.resetPoliceAlly();
    this.goPrompt = null;
    this.sound.stopSpecialImpactLoop(0.05);
    this.specialGibs = [];
    this.gibTrail = [];
    this.gibSplats = [];
    this.blastFx = [];
    this.blastQueue = [];
    this.screenFlash = 0;
    this.hPunch = 0;
    this.bossCutscene = null;
    this.bossIntroPending = false;
    this.bossOutroDelayTimer = 0;
    this.bossOutroPendingPos = null;
    this.bossOutroPos = null;
    this.bossTransform = null;
    this.bossDeadAlienPos = null;
    this.ufoAbduction = null;
    this.cutsceneActor = null;
    this.bossExit = null;
    this.heroSurprisedTimer = 0;
    this.fightBannerTimer = 0;
    this.epilogueTimer = 0;
    this.stage5EndingTimer = 0;
    this.stage5EndingVideo = false;
    this.stage5CavePhase = 'outdoor';
    this.stage5ChasmDropTimer = 0;
    this.chasmParticles = [];
    this.broccoliEpilogueTimer = 0;
    this.caveDuo = { triggered: false, attackTimer: 0, phase: 'chase', phaseTimer: 0, members: [] };
    this.caveBossPools = [];
    this.caveBossPooled = new WeakSet<Enemy>();
    this.caveDuoFx = [];
    this.caveVictoryDelay = 0;
    this.caveExtraction = null;
    this.kingPakodaLeave = null;
    this.kingPakodaOnScreen = 0;
    this.kingPakodaLastT = -1;
    this.noBackupBannerTimer = 0;
    this.stage5World3d?.exitIcyCave();
    this.snowFootprints = [];
    this.rhinos = [];
    this.ktmHazard.phase = 'idle';
    this.ktmHazard.timer = HAZARD_INTERVAL;
    this.hazardParticles = [];
    this.bhimDeferredWave = null;
    this.riverCrocs = [];
    this.crocHearts = [];
    this.waterRipples = [];
    this.waterSplashes = [];
    this.respawnDropPending = false;
    this.groundShakeTimer = 0;
    this.stageTransitionTimer = 0;
    this.finalKo = null;
    this.finalKoAlive = [];
    this.koCelebrate = null;
    this.goPromptDeferred = false;
    // First arrival (Stage 1) is always the Nepal Airlines A350; later arrivals are Yeti Airlines or Buddha Air
    const arrivalAirline: AirlineId = stage === 1 ? 'nepal_airlines_a350' : Math.random() < 0.5 ? 'yeti_airlines' : 'buddha_air';
    this.stageIntroCutscene =
      // Abhas is in Kathmandu already when his story begins: no plane for him in Stage 1
      !(stage === 1 && this.selectedFighter === 'khukuri') && !this.flyCameraMode && !options?.startInIcyCave && startX <= 200
        ? { stage, timer: 0, duration: 6.0, airline: arrivalAirline, touchFx: false }
        : null;
    const channels = [
      { name: 'KANTIPUR TV', color: '#dc2626' },
      { name: 'AP1 HD', color: '#2563eb' },
      { name: 'NEWS 24', color: '#b91c1c' },
      { name: 'AVENUE TV', color: '#059669' },
      { name: 'IMAGE NEWS', color: '#d97706' },
      { name: 'HIMALAYA TV', color: '#7c3aed' },
    ];
    this.newsChannel = channels[Math.floor(Math.random() * channels.length)];
    this.tankState = { fireTimer: 10.0, muzzleFlash: 0, smokeTimer: 0, facing: -1, shell: null, speechIdx: 0, speechShow: 3.4, speechHide: 0 };
    this.items = [
      { id: 'item_init_1', type: 'momo', x: 2850, z: this.laneTop + 150, bobPhase: 1, ttl: 999 },
    ];
    // (Stage 1-1 / 2-1 street: only two food crates now; the animal cages take their place)
    this.breakables = [
      { id: 'brk_2', type: 'crate', x: 2450, z: this.laneTop + 185, hp: 2, hitFlash: 0, dropType: 'momo_plate' },
      { id: 'brk_4', type: 'crate', x: 5650, z: this.laneTop + 175, hp: 2, hitFlash: 0, dropType: 'tandoori' },
    ];
    this.sessionId = existingSessionId;
    this.lastCheckpointSaved = -1;
    this.sound.bossMode = false;
    this.sound.startMusic(stage, true); // every stage start plays its BGM from the top
    this.weather.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    this.foliage3d.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    this.stage5World3d?.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    this.mountains123?.resize(this.viewW, this.viewH, this.laneTop);
    this.setTreeGround();
    this.foliage3d.configureStage(stage);
    if (stage === 1) ensureHeliModel(); // Stage 1 boss: live 3D Nepal News chopper
    if (stage === 1 || stage === 2 || stage === 3) void ensureWindTree('street'); // animated trees (normally already preloaded)
    if (stage === 4) void ensureWindTree('chitwan');
    if (stage === 5) void ensureDragonModel(); // Crystalwing circles the Two-Headed Quesadilla fight
    if (stage === 4) void ensureChickenModel(); // Final Stage Chitwan street chickens (normally already preloaded)
    // live 3D wildlife: True Final Stage snow leopard + red deer, Stage 4 Chitwan boar / hyena / jaguar / bear
    this.wildlife.reset(this.cameraX, stage);
    this.creatures.reset(stage);
    this.bossCrocs.reset();
    this.wildCrocs.reset();
    if (stage === 4) this.wildCrocs.spawn();
    this.boa.reset();
    this.stampede.reset();
    this.boaRadio?.destroy();
    this.boaRadio = null;
    this.boaDuck = 1;
    this.sound.setMusicDuck(1);
    this.birds.reset();
    this.fish.reset();
    // load + warm every 3D creature this stage shows, now, so none of them hitches when it first comes into view
    if (stage !== 5) warmSpecies(['bird']);
    if (stage === 4) warmSpecies(['fish', 'duck', 'turtle', 'koi', 'croc', 'bear', 'wagon']);
    if (stage === 4 || stage === 5) this.wildlife.preload();
    if (stage === 5) warmSpecies(['snowman']); // the hidden cave's breakable 3D snowmen (streams in during the pass)
    if (stage === 2) ensureTankModel(); // live 3D tank (the police ally)
    if (stage === 4) warmSpecies(['stalker']); // the robot mid-boss
    if (stage === 1) ensureMachineModel('excavator'); // Stage 1-1 mini-boss (replaces the roadblock car)
    if (stage === 2) ensureMachineModel('truck'); // Stage 2-1 mini-boss right before Boss Vickey
    if (stage === 5) ensurePoliceTruckModel(); // Nepal Police ally in the first Quesadilla fight
    warmStageVehicles(stage); // ...and draw each once off screen when loaded: no hitch when it first rolls in
    if (stage === 5) this.sound.warmVoices([QUESADILLA_VOICE]);
    if (stage === 2 || stage === 5) this.sound.warmVoices([CANNON_FIRE]); // (the allies' first shot must not come late)
    setSoftShadowsByDefault(stage === 5); // open snowfield daylight: feathered silhouette shadows
    this.sound.warmVoices(['/audio/voice/airstrike.mp3', ALIEN_EXTRACT_VOICE]);
    ensureUfoModel(); // live 3D UFO (boss abductions, epilogues, cave extraction, true ending)
    if (stage === 1 || stage === 2 || stage === 3 || stage === 5) void ensureGunnerSprites(); // 3D mercenary shotgunner // bake the temple monkey frames (~1 s, once per session)
    this.stage3Phase = 'street';
    this.elevViewAscent = 0;
    if (this.currentStage === 3) preloadStage3ElevAssets();
    void document.fonts?.load('48px "Bangers"').catch(() => undefined); // (K.O.! and the stage-clear banner)
    this.sound.warmLoudVoice(BeatEmUpEngine.cheerVoiceUrl(BeatEmUpEngine.FINAL_KO_CHEERS[this.nextCheer]));
    // the stage-start shout, as soon as the heroes are in control (watchStageShout), and the stage-clear voices
    this.stageShoutArmed = true;
    this.sound.warmLoudVoice(BeatEmUpEngine.stageShoutFor(stage).url);
    if (stage < 4) for (const u of BeatEmUpEngine.STAGE_CLEAR_VOICES) this.sound.warmLoudVoice(u);
    for (const u of BeatEmUpEngine.CONTINUE_VOICES) this.sound.warmLoudVoice(u);
    this.stage3Elevator = {
      mode: 'none',
      timer: 0,
      doorOpen: 0,
      floor: 1,
      rideDist: 0,
      clearedBatches: 0,
      nextWaveDelay: 0,
      rooftopReveal: 0,
      elevatorAscentProgress: 0,
    };

    // Fixed weather for every stage (no random rolls): Stage 1-1 windy, then the storm breaks halfway (see
    // STAGE1_STORM_X); 2-1 rain; 3-1 a clear night; Chitwan sunny; the Himalaya snow
    this.weather.clearNight = stage === 3;
    if (stage === 1) {
      this.weather.setPreset('cloudy');
    } else if (stage === 3) {
      this.weather.setPreset('sunny');
    } else if (stage === 2) {
      this.weather.setPreset('rain');
    } else if (stage === 4) {
      this.weather.setPreset('sunny');
    } else if (stage === 5) {
      this.weather.setPreset('snow');
    } else {
      this.weather.setPreset('sunny');
    }
    if (stage === 5) {
      if (!this.stage5World3d) {
        this.stage5World3d = new Stage5World3D();
      }
      this.stage5World3d.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
      if (options?.startInIcyCave) {
        const caveCamX = STAGE5_WORLD_MAX - this.viewW;
        this.cameraX = caveCamX;
        const pStartX = caveCamX + this.viewW * 0.28;
        this.player.x = pStartX;
        this.player.facing = 1;
        for (const ep of this.extraPlayers) {
          ep.player.x = pStartX - 48;
          ep.player.facing = 1;
        }
        for (const wv of this.waves) {
          wv.spawned = true;
          wv.cleared = true;
        }
        this.stage5CavePhase = 'cave_fight'; // (snowmen placed once the stage's props are set up, below)
        this.stage5World3d.enterIcyCave(caveCamX + this.viewW * 0.5);
        this.stage5World3d.updateAndRender(0, this.cameraX, this.cameraY, 0);
        const broccoli = this.createEnemy('broccoli', caveCamX + this.viewW * 0.72, this.laneTop + 115);
        broccoli.facing = -1;
        this.enemies.push(broccoli);
        this.sound.playBroccoliBossMusic();
        if (!this.flyCameraMode) {
          this.bossCutscene = { mode: 'intro', step: 0, animTime: 0, popTime: 0 };
        }
      }
    } else if (this.stage5World3d) {
      this.stage5World3d.dispose();
      this.stage5World3d = null;
    }
    if (stage === 1 || stage === 2 || stage === 3) {
      if (!this.mountains123) {
        this.mountains123 = new Stage123Mountains3D();
      }
      this.mountains123.resize(this.viewW, this.viewH, this.laneTop);
      this.mountains123.configureStage(stage);
    } else if (this.mountains123) {
      this.mountains123.dispose();
      this.mountains123 = null;
    }
    if (stage === 1 || stage === 2 || stage === 3) {
      const forest = hasForestStreet(stage);
      if (this.urbanRoad && (forest ? (this.urbanRoad as ForestRoad3D).stage !== stage : !(this.urbanRoad instanceof UrbanRoad3D))) {
        this.urbanRoad.dispose();
        this.urbanRoad = null;
      }
      if (!this.urbanRoad) this.urbanRoad = forest ? new ForestRoad3D(stage) : new UrbanRoad3D();
      this.urbanRoad.resize(this.viewW, this.viewH, this.laneTop);
    } else if (this.urbanRoad) {
      this.urbanRoad.dispose();
      this.urbanRoad = null;
    }
    if (stage === 4) {
      preloadChitwanPaddy();
      if (!this.chitwan3d) {
        this.chitwan3d = new ChitwanWorld3D();
      }
      this.chitwan3d.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    } else if (this.chitwan3d) {
      this.chitwan3d.dispose();
      this.chitwan3d = null;
    }

    if (stage === 4) {
      const midZ = (x: number, off = 0) => {
        const b = this.getWalkableBounds(x);
        return (b.minY + b.maxY) * 0.5 + off;
      };
      this.items = [
        { id: 'item_s4_1', type: 'momo_plate', x: 3200, z: midZ(3200, 10), bobPhase: 0, ttl: 999 },
        { id: 'item_s4_2', type: 'tandoori', x: 7600, z: midZ(7600, 20), bobPhase: 1, ttl: 999 },
        { id: 'item_s4_3', type: 'momo_plate', x: 12200, z: midZ(12200, 15), bobPhase: 2, ttl: 999 },
        { id: 'item_s4_4', type: 'tandoori', x: 17400, z: midZ(17400, 15), bobPhase: 3, ttl: 999 },
        { id: 'item_s4_5', type: 'momo_plate', x: 20600, z: midZ(20600, 10), bobPhase: 1, ttl: 999 },
      ];
      this.breakables = [
        { id: 's4_brk_1', type: 'crate', x: 1400, z: this.getWalkableBounds(1400).minY + 70, hp: 2, hitFlash: 0, dropType: 'momo' },
        { id: 's4_brk_2', type: 'crate', x: 4800, z: this.getWalkableBounds(4800).minY + 175, hp: 2, hitFlash: 0, dropType: 'tea' },
        { id: 's4_brk_3', type: 'crate', x: 8600, z: this.getWalkableBounds(8600).minY + 75, hp: 2, hitFlash: 0, dropType: 'momo_plate' },
        { id: 's4_brk_4', type: 'crate', x: 12400, z: this.getWalkableBounds(12400).minY + 165, hp: 2, hitFlash: 0, dropType: 'tea' },
        { id: 's4_brk_5', type: 'crate', x: 16200, z: this.getWalkableBounds(16200).minY + 80, hp: 2, hitFlash: 0, dropType: 'tandoori' },
        { id: 's4_brk_6', type: 'crate', x: 19600, z: this.getWalkableBounds(19600).minY + 160, hp: 2, hitFlash: 0, dropType: 'momo_plate' },
      ];
      this.rhinos = [
        { id: 'rhino_1', x: 1800, z: midZ(1800, 5), facing: -1, state: 'docile', timer: 0, patrolDir: -1, animTime: 0 },
        { id: 'rhino_2', x: 4400, z: midZ(4400, 0), facing: 1, state: 'docile', timer: 0, patrolDir: 1, animTime: 1 },
        // (two rhinos: the Chitwan predators below share the jungle road now)
      ];
      this.riverCrocs = [
        { id: 'croc_1', x: 16900, z: this.getWalkableBounds(16900).minY + 72, facing: 1, state: 'swimming', timer: 0, cooldown: 0, patrolDir: 1, minX: 16400, maxX: 17900 },
        { id: 'croc_2', x: 18600, z: this.getWalkableBounds(18600).maxY - 45, facing: -1, state: 'swimming', timer: 0, cooldown: 0, patrolDir: -1, minX: 17900, maxX: 19600 },
        { id: 'croc_3', x: 21000, z: midZ(21000, 10), facing: -1, state: 'swimming', timer: 0, cooldown: 0, patrolDir: -1, minX: 20400, maxX: 21400 },
      ];
      // 3-Zone Final Stage (24600px): Flat Street -> 20° Descending Bend (11400..13200) -> Lower Riverfront & Boss Mahanayak
      this.waves = [
        { triggerX: 320, lockX: 250, count: 4, spawned: false, cleared: false },
        { triggerX: 1700, lockX: 1600, count: 4, spawned: false, cleared: false },
        { triggerX: 3150, lockX: 3050, count: 4, spawned: false, cleared: false },
        { triggerX: 4600, lockX: 4500, count: 4, spawned: false, cleared: false },
        { triggerX: 6050, lockX: 5950, count: 4, spawned: false, cleared: false },
        { triggerX: 7500, lockX: 7400, count: 5, spawned: false, cleared: false },
        { triggerX: 9000, lockX: 8900, count: 4, spawned: false, cleared: false },
        // (the robot's arena stops short of the slope; no fight on the 20° bend itself)
        { triggerX: 10200, lockX: 10100, count: 4, spawned: false, cleared: false },
        { triggerX: 13800, lockX: 13700, count: 5, spawned: false, cleared: false },
        { triggerX: 15600, lockX: 15500, count: 5, spawned: false, cleared: false },
        { triggerX: 17400, lockX: 17300, count: 4, spawned: false, cleared: false },
        { triggerX: 19200, lockX: 19100, count: 5, spawned: false, cleared: false },
        { triggerX: 20800, lockX: 20700, count: 5, spawned: false, cleared: false },
        { triggerX: 22400, lockX: 22300, count: 3, spawned: false, cleared: false, isBoss: true },
      ];
    } else if (stage === 5) {
      const midZ = (x: number, off = 0) => {
        const b = this.getWalkableBounds(x);
        return (b.minY + b.maxY) * 0.5 + off;
      };
      this.items = [
        { id: 'item_s5_1', type: 'tea', x: 2100, z: midZ(2100, 10), bobPhase: 0, ttl: 999 },
        { id: 'item_s5_2', type: 'momo_plate', x: 4700, z: midZ(4700, 15), bobPhase: 1, ttl: 999 },
        { id: 'item_s5_3', type: 'tandoori', x: 6900, z: midZ(6900, 10), bobPhase: 2, ttl: 999 },
        { id: 'item_s5_4', type: 'momo_plate', x: 9600, z: midZ(9600, 15), bobPhase: 3, ttl: 999 },
        { id: 'item_s5_5', type: 'tea', x: 11200, z: midZ(11200, 10), bobPhase: 1, ttl: 999 },
      ];
      this.breakables = [
        { id: 's5_brk_1', type: 'crate', x: 1200, z: this.getWalkableBounds(1200).minY + 70, hp: 2, hitFlash: 0, dropType: 'momo' },
        { id: 's5_brk_2', type: 'crate', x: 3400, z: this.getWalkableBounds(3400).minY + 155, hp: 2, hitFlash: 0, dropType: 'tea' },
        { id: 's5_brk_3', type: 'crate', x: 7500, z: this.getWalkableBounds(7500).minY + 80, hp: 2, hitFlash: 0, dropType: 'momo_plate' },
        { id: 's5_brk_4', type: 'crate', x: 10300, z: this.getWalkableBounds(10300).minY + 160, hp: 2, hitFlash: 0, dropType: 'tandoori' },
      ];
      // True Final Stage (14760px): Zone 1 Himalayan Pass -> Mini-Boss Quesadilla -> Zone 2 Mustang Village (all twelve houses) -> open snow with
      // the cheering crowd: Two-Headed Quesadilla
      this.waves = [
        { triggerX: 320, lockX: 250, count: 4, spawned: false, cleared: false },
        { triggerX: 1500, lockX: 1400, count: 4, spawned: false, cleared: false },
        { triggerX: 2800, lockX: 2700, count: 5, spawned: false, cleared: false },
        { triggerX: 4100, lockX: 4000, count: 5, spawned: false, cleared: false },
        { triggerX: 5400, lockX: 5300, count: 1, spawned: false, cleared: false, isBoss: true, bossKind: 'mini' },
        { triggerX: 7000, lockX: 6900, count: 4, spawned: false, cleared: false },
        { triggerX: 8500, lockX: 8400, count: 5, spawned: false, cleared: false },
        { triggerX: 10000, lockX: 9900, count: 5, spawned: false, cleared: false },
        { triggerX: 11500, lockX: 11400, count: 5, spawned: false, cleared: false },
        { triggerX: 13800, lockX: 13400, count: 1, spawned: false, cleared: false, isBoss: true, bossKind: 'final' },
      ];
      if (this.stage5CavePhase === 'cave_fight') {
        for (const wv of this.waves) {
          wv.spawned = true;
          wv.cleared = true;
        }
        this.breakables = [];
        this.placeCaveSnowmen(); // started straight in the hidden cave
      }
    } else if (stage === 3) {
      this.items = [
        { id: 'item_s3_1', type: 'tea', x: 760, z: this.laneTop + 140, bobPhase: 0, ttl: 999 },
        { id: 'item_s3_2', type: 'momo_plate', x: 1350, z: this.laneTop + 145, bobPhase: 1, ttl: 999 },
      ];
      this.breakables = [
        { id: 's3_brk_1', type: 'crate', x: 520, z: this.laneTop + 75, hp: 2, hitFlash: 0, dropType: 'momo' },
        { id: 's3_brk_2', type: 'crate', x: 3860, z: this.laneTop + 170, hp: 2, hitFlash: 0, dropType: 'tandoori' },
      ];
      // 1.5x Stage 3: 2 Street Waves -> 8 Batches inside Elevator -> Rooftop Boss Vickey Clone #3
      this.waves = [
        { triggerX: 220, lockX: 140, count: 4, spawned: false, cleared: false },
        { triggerX: 740, lockX: 540, count: 4, spawned: false, cleared: false },
        { triggerX: 2050, lockX: 2000, count: 3, spawned: false, cleared: false },
        { triggerX: 2050, lockX: 2000, count: 4, spawned: false, cleared: false },
        { triggerX: 2050, lockX: 2000, count: 4, spawned: false, cleared: false },
        { triggerX: 2050, lockX: 2000, count: 4, spawned: false, cleared: false },
        { triggerX: 2050, lockX: 2000, count: 4, spawned: false, cleared: false },
        { triggerX: 2050, lockX: 2000, count: 4, spawned: false, cleared: false },
        { triggerX: 2050, lockX: 2000, count: 5, spawned: false, cleared: false },
        { triggerX: 2050, lockX: 2000, count: 5, spawned: false, cleared: false },
        { triggerX: 3580, lockX: 3450, count: 3, spawned: false, cleared: false, isBoss: true },
      ];
    } else {
      // 1.5x Longer Stages 1 & 2 (9600px): 10 street waves + Boss Arena
      this.waves = [
        { triggerX: 320, lockX: 250, count: 3, spawned: false, cleared: false },
        { triggerX: 1120, lockX: 1050, count: 4, spawned: false, cleared: false },
        { triggerX: 1950, lockX: 1850, count: 4, spawned: false, cleared: false },
        { triggerX: 2800, lockX: 2700, count: 4, spawned: false, cleared: false },
        { triggerX: 3650, lockX: 3550, count: 4, spawned: false, cleared: false },
        { triggerX: 4500, lockX: 4400, count: 4, spawned: false, cleared: false },
        { triggerX: 5350, lockX: 5250, count: 4, spawned: false, cleared: false },
        { triggerX: 6200, lockX: 6100, count: 5, spawned: false, cleared: false },
        { triggerX: 7050, lockX: 6950, count: 4, spawned: false, cleared: false },
        // heavy-machinery mini-boss parked where the roadblock car used to be (arena keeps it on screen)
        this.machineWaveZone(stage === 1 ? 'excavator' : 'truck'),
        // stage 1: a walk along the palace first, then the fight with the palace in the middle of the screen
        stage === 1
          ? { triggerX: PALACE_X - this.viewW / 2 + 460, lockX: PALACE_X - this.viewW / 2, count: 3, spawned: false, cleared: false, isBoss: true }
          : // stage 2: Vickey waits at the far end of the promenade, a short walk on from the truck fight
            {
              triggerX: pokharaBossLockX(this.viewW) + Math.round(Math.min(330, this.viewW * 0.3)),
              lockX: pokharaBossLockX(this.viewW),
              count: 3,
              spawned: false,
              cleared: false,
              isBoss: true,
            },
      ];
    }

    for (const w of this.waves) {
      // a direct icy-cave start (Dev Mode) has the whole outdoor Stage 5 behind it: the cave branch above ran before
      // this list was built, so its waves must be marked done here or wave 1 locks the hero back at the stage start
      if (w.lockX + 350 < startX || options?.startInIcyCave) {
        w.spawned = true;
        w.cleared = true;
      }
    }
    // caged street animals in two or three of the street waves still ahead (Stage 1-1 / 2-1 only)
    this.pets.reset(stage, this.waves);
    this.bearCages.reset(stage, this.waves, CHITWAN_SLOPE_START); // Chitwan: the caged bears
    const machineWave = this.waves.find((w) => w.machine);
    this.machineParked =
      machineWave && !machineWave.cleared ? { kind: machineWave.machine!, x: STAGE1_ROADBLOCK_X, z: (this.laneTop + this.laneBottom) * 0.5 } : null;
    // Mercenary gunner quotas: Stage 1 = 2 street waves (early-mid + mid-late, all before the roadblock car),
    // Stage 2 = 3 (early / mid / late lakeside). Spread over the waves still ahead, so checkpoint restarts keep them.
    this.gunnerQuotaWaves.clear();
    if (stage === 1 || stage === 2) {
      const street = this.waves.filter((w) => !w.isBoss && !w.machine && !w.spawned && (stage !== 1 || w.lockX + this.viewW < STAGE1_ROADBLOCK_X));
      const marks = stage === 1 ? [0.25, 0.7] : [0.15, 0.5, 0.85];
      for (const m of marks) if (street.length) this.gunnerQuotaWaves.add(street[Math.min(street.length - 1, Math.floor(m * street.length))]);
    }
    // Stage 4 mid-boss, the Iron Stalker: walks in with the last flat-street wave, right before the 20° downhill bend
    if (stage === 4) {
      const flat = this.waves.filter((w) => !w.isBoss && w.lockX + 300 < CHITWAN_SLOPE_START);
      const w = flat[flat.length - 1];
      this.stalkerWave = w && !w.spawned ? w : null;
    }

    setLoadingHero(this.selectedFighter);
    this.stageLoad = new ShmupLoader(this.stageLoadSteps(stage), STAGE_LOAD_TITLE[stage], () => {
      this.stageLoad = null;
    });

    guardStageStart(`stage ${stage}`);
    this.running = true;
    this.paused = false;
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  /** Chitwan's roadside trees stand on the road's edge down the slope too */
  private setTreeGround(): void {
    this.foliage3d.groundAt = this.currentStage === 4 ? (x) => this.getWalkableBounds(x).minY - this.cameraY : null;
  }

  /** LOADING screen held at every stage start until the stage's real assets are in: stage textures, every sprite
   *  uploaded to the GPU, each 3D model the stage uses loaded and drawn once offscreen (shader programs compiled),
   *  the Final Stage's icy cave pre-built, then two full frames rendered behind the loading screen. */
  private stageLoad: ShmupLoader | null = null;
  private stageLoadSteps(stage: 1 | 2 | 3 | 4 | 5): WarmStep[] {
    const steps: WarmStep[] = [
      promiseStep(preloadStageTextures(stage, 20000)),
      { ready: () => this.sprites.loaded, warm: (c) => this.sprites.warmGpu(c) },
      promiseStep(this.sprites.prepareStage(stage, this.getAllPlayerEntries().map((e) => e.fighter))), // (iPhones)
      { ready: ufoModelSettled, model: true, warm: (c, w, h) => void drawUfo3D(c, { key: 'warm', x: w / 2, y: h / 2, width: 300, time: 0, viewH: h }) },
    ];
    const machine = (kind: MachineKind): WarmStep => ({
      ready: () => machineModelSettled(kind), model: true,
      warm: (c, w, h) => void drawMachine3D(c, kind, { screenX: w / 2, groundY: h * 0.75, lenPx: 320, heading: 0, wheelSpin: 0 }),
    });
    if (stage === 1) {
      steps.push(
        { ready: heliModelSettled, model: true, warm: (c, w, h) => void drawHeli3D(c, { x: w / 2, y: h * 0.35, lengthPx: 320, viewW: w, viewH: h, yaw: 0, pitch: 0, roll: 0, time: 0 }) },
        machine('excavator')
      );
    }
    if (stage === 2) steps.push(machine('truck'));
    if (stage === 2) {
      steps.push({
        ready: tankModelSettled, model: true,
        warm: (c, w, h) => {
          const rig = acquireTankRig();
          if (!rig) return;
          try {
            drawTank3D(c, rig, { screenX: w / 2, groundY: h * 0.75, hullPx: 300, heading: 0, aimYaw: 0, pitch: 0 });
          } finally {
            releaseTankRig(rig);
          }
        },
      });
    }
    if (stage === 1 || stage === 2 || stage === 3 || stage === 5) steps.push(promiseStep(ensureGunnerSprites()));
    if (stage === 4) {
      steps.push({
        ready: () => speciesSettled(['boar', 'hyena', 'jaguar', 'bear', 'wagon']), model: true,
        warm: (c, w, h) => {
          for (const sp of ['boar', 'hyena', 'jaguar', 'bear', 'wagon'] as const) {
            void drawWild3D(c, { id: `warm_${sp}`, species: sp, screenX: w / 2, groundY: h * 0.75, pxPerM: 66, clip: 'idle', time: 0, yaw: 0, pitch: 0, roll: 0, azimuth: 0, elevation: 0.25 });
          }
        },
      });
      steps.push({
        ready: chickenModelSettled, model: true,
        warm: (c, w, h) => {
          for (const kind of ['rooster', 'hen'] as ChickenKind[]) {
            drawChicken3D(c, { kind, screenX: w / 2, groundY: h * 0.75, heightPx: 54, yaw: 0, pitch: 0, roll: 0, hopPx: 0, azimuth: 0, elevation: 0.3 });
          }
        },
      });
    }
    if (stage === 5) {
      steps.push(
        {
          ready: dragonModelSettled, model: true,
          warm: (_c, w, h) => {
            const pt = unprojectDragonPoint(w / 2, h * 0.4, -10, w, h);
            renderDragon(w, h, 0, { x: pt.x, y: pt.y, z: pt.z, yaw: 0, pitch: 0, roll: 0, anim: 'fly' });
          },
        },
        {
          ready: wildModelsSettled, model: true,
          warm: (c, w, h) => {
            const o = { screenX: w / 2, groundY: h * 0.75, pxPerM: 66, time: 0, yaw: 0, pitch: 0, roll: 0, azimuth: 0, elevation: 0.25 };
            void drawWild3D(c, { ...o, id: 'warm_leopard', species: 'leopard', clip: 'idle' });
            void drawWild3D(c, { ...o, id: 'warm_deer', species: 'deer', clip: 'idle' });
          },
        },
        {
          ready: policeTruckSettled, model: true,
          warm: (c, w, h) => void drawPoliceTruck3D(c, { screenX: w / 2, groundY: h * 0.75, lenPx: 320, heading: 0, aimYaw: 0, wheelSpin: 0 }),
        },
        { ready: () => true, warm: () => this.stage5World3d?.warmIcyCave(this.cameraX, this.cameraY) }
      );
    }
    // the stage itself: two real frames behind the loading screen (3D worlds, weather, foliage, the first screen's sprites)
    // (the airport-arrival intro is hidden for these frames: it covers the world, which would then compile mid-play)
    const frame: WarmStep = {
      ready: () => true,
      warm: () => {
        const intro = this.stageIntroCutscene;
        this.stageIntroCutscene = null;
        try {
          this.render();
        } finally {
          this.stageIntroCutscene = intro;
        }
      },
    };
    steps.push(frame, frame);
    return steps;
  }

  /** Stage 1 (or 3) is cleared: fly the Stage 1-2 (or 3-1) aerial pursuit, then land in Stage 2 (or 4).
   *  Stage 2 cleared: the Stage 2-2 run & gun on foot, then on to Stage 3. */
  private shmupStageKind: '1-2' | '3-1' | '2-2' = '1-2';
  public startShmupStage(kind: '1-2' | '3-1' | '2-2' = '1-2', devTools = false): void {
    this.shmupStageKind = kind;
    if (this.shmup) return;
    guardStageStart(`section ${kind}`);
    this.stageLoad = null; // the shmup / run & gun stages hold their own LOADING screen
    setLoadingHero(this.selectedFighter);
    this.sound.stopVoiceClip(ALIEN_EXTRACT_VOICE);
    this.touchChargeHeld = false;
    this.touchHeld.clear();
    const host = this.canvas.parentElement ?? document.body;
    this.ufoAbduction = null;
    // the beat-'em-up is suspended for the whole shmup / run & gun stage: no cutscene of it can still be pending
    // (a leftover boss-outro flag from the stage before used to block drop-in joins in Stage 2-2 and 3-2)
    this.bossCutscene = null;
    this.bossIntroPending = false;
    this.stageIntroCutscene = null;
    this.stageTransitionTimer = 0;
    this.finalKo = null;
    this.finalKoAlive = [];
    this.koCelebrate = null;
    this.goPromptDeferred = false;
    this.keys.clear();
    this.dropPaintedCaches();
    if (LEAN_PICTURES && kind !== '2-2') releaseOtherStageTextures(-1); // (no street in a jet section)
    // The jet / run & gun stage brings its own 3D renderers: free the street stage's 3D scenery meanwhile (each one
    // is rebuilt at the next stage start). Holding both sets crashed Safari's GPU process on iPhones.
    const free = (l: { dispose(): void } | null) => {
      if (!l) return;
      try {
        (l as unknown as { renderer?: { forceContextLoss(): void } | null }).renderer?.forceContextLoss();
      } catch {
        /* already lost */
      }
      l.dispose();
    };
    if (kind !== '2-2') {
      free(this.mountains123); // Stage 2-2 draws the Pokhara mountains behind the run & gun
      this.mountains123 = null;
    }
    free(this.urbanRoad);
    this.urbanRoad = null;
    free(this.chitwan3d);
    this.chitwan3d = null;
    free(this.stage5World3d);
    this.stage5World3d = null;
    const kbMove = () => {
      let mx = 0;
      let my = 0;
      if (this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('ArrowRight')) mx += 1;
      if (this.keys.has('ArrowUp')) my -= 1;
      if (this.keys.has('ArrowDown')) my += 1;
      return { mx, my };
    };
    const slotOf = (slotIdx: number) => (slotIdx > 0 ? this.extraPlayers[slotIdx - 1] ?? null : null);
    const padOf = (slotIdx: number): GamepadInput | null => (slotIdx === 0 ? this.latestP1Gp : slotOf(slotIdx)?.latestGp ?? null);
    const usesKeyboard = (slotIdx: number) => {
      if (slotIdx === 0) return this.p1Device === 'any' || this.p1Device === 'keyboard';
      const sl = slotOf(slotIdx);
      return !!sl && (sl.usesMainKeys || sl.device === 'keyboard');
    };
    const api: SideShmupHost & ContraHost = {
      stageStarted: () => this.shoutStage(kind),
      host,
      canvas: this.canvas,
      sound: this.sound,
      view: () => ({ w: this.viewW, h: this.viewH }),
      pilots: () => {
        const all = this.getAllPlayerEntries();
        const alive = all.filter((e) => e.p.lives > 0);
        return (alive.length ? alive : all.slice(0, 1)).map((e) => ({ p: e.p, fighter: e.fighter, label: e.label, color: e.color, slotIdx: e.slotIdx }));
      },
      move: (slotIdx) => {
        const kb = usesKeyboard(slotIdx) ? kbMove() : { mx: 0, my: 0 };
        const g = padOf(slotIdx);
        return { mx: kb.mx !== 0 ? kb.mx : g?.mx ?? 0, my: kb.my !== 0 ? kb.my : g?.mz ?? 0 };
      },
      padEdges: (slotIdx) => {
        const g = padOf(slotIdx);
        return { bomb: !!g && (g.specialPressed || g.jumpPressed || g.kickPressed), skip: !!g && g.punchPressed };
      },
      usesKeyboard,
      rumble: (slotIdx: number, strong: number, weak: number, ms: number) => this.rumbleSlot(slotIdx, strong, weak, ms),
      chargeHeld: (slotIdx: number) => {
        const kb =
          usesKeyboard(slotIdx) &&
          (this.keys.has('KeyX') || this.keys.has('Space') || this.keys.has('KeyA') || this.keys.has('KeyC'));
        return kb || (slotIdx === 0 && this.touchChargeHeld) || !!padOf(slotIdx)?.fireHeld;
      },
      devTools,
      infiniteBombs: kind === '2-2' ? this.infBombsRun : this.infBombsJet,
      pokharaLaneTop: () => this.laneTop,
      pokharaBackdrop: (ctx: CanvasRenderingContext2D, camX: number) => {
        this.mountains123?.updateAndRender(camX, 0, this.elapsed, this.weather.isLightningActive() ? this.weather.getLightningIntensity() : 0);
        renderPokharaBackdrop(ctx, camX, this.elapsed, this.viewW, this.viewH, this.laneTop, this.mountains123?.canvas);
        this.weather.drawBackgroundWeather(ctx);
      },
      windTrees: (dt: number, treePx: number) => this.foliage3d.liveSheet(dt, treePx),
      pokharaForeground: (ctx: CanvasRenderingContext2D) => this.weather.drawForegroundWeather(ctx),
      pokharaRaining: () => this.weather.preset === 'rain',
      heroOut: (p: Player) => this.startSlotContinue(p),
      continueCard: (ctx: CanvasRenderingContext2D, p: Player, x: number, y: number, w: number, h: number) => {
        const cont = this.slotContinues.get(p);
        const e = this.getAllPlayerEntries().find((en) => en.p === p);
        if (!cont || !e) return;
        const isKb = e.slot ? e.slot.device === 'keyboard' : this.p1ActiveBrand === 'keyboard';
        this.drawSlotContinueCard(ctx, x, y, w, h, e.label, e.color, isKb, cont);
      },
      buttons: (slotIdx: number) => {
        const kb = usesKeyboard(slotIdx);
        const t = slotIdx === 0 ? this.touchHeld : null;
        const g = padOf(slotIdx);
        return {
          fire: (kb && this.keys.has('KeyX')) || !!t?.has('atk') || !!t?.has('kick') || !!g?.fireHeld,
          jump: (kb && (this.keys.has('KeyC') || this.keys.has('Space'))) || !!t?.has('jmp') || !!g?.jumpPressed,
          bomb: (kb && this.keys.has('KeyA')) || !!t?.has('spc') || !!g?.specialPressed,
          lock: kb && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')),
        };
      },
      finish: () => {
        const sh = this.shmup;
        this.shmup = null;
        sh?.destroy();
        if (guardOn) releaseSectionArt(kind); // iPhones: the finished section's art goes (it loads again if replayed)
        this.touchHeld.clear();
        this.setTouchLabels(null);
        const [chapter, nextStage] = ({ '1-2': ['2-1', 2], '2-2': ['3-1', 3], '3-1': ['4', 4] } as const)[kind];
        this.tellStory(chapter, () => this.startNewGame(140, PLAYER_MAX_HP, this.player.lives, this.player.score, this.sessionId, nextStage, this.selectedFighter));
      },
    };
    this.shmup = kind === '3-1' ? new SideShmupStage(api) : kind === '2-2' ? new ContraStage(api) : new ShmupStage(api);
    this.setTouchLabels(kind);
  }

  /** Touch buttons say what they do in each mode (the jets / run & gun reuse the brawler's four buttons). */
  private setTouchLabels(kind: '1-2' | '3-1' | '2-2' | null): void {
    const labels: Record<string, [string, string, string, string]> = {
      // auto-fire jets: PUNCH skips the radio, the others drop a bomb / charge the plasma beam
      '1-2': ['SKIP', 'BOMB', 'BOMB', 'BOMB'],
      '3-1': ['SKIP', 'BEAM', 'BEAM', 'BEAM'],
      '2-2': ['FIRE', 'FIRE', 'JUMP', 'BOMB'],
    };
    const l = (kind && labels[kind]) || ['PUNCH', 'KICK', 'JUMP', 'SPECIAL'];
    ['btn-atk', 'btn-kick', 'btn-jmp', 'btn-spc'].forEach((id, i) => {
      const el = document.getElementById(id);
      if (el && el.textContent !== l[i]) el.textContent = l[i];
    });
  }

  /** The game stands still while the page shows its story (graphicNovel.ts), then goes on with `next`. */
  private tellStory(story: ChapterStage | 'ending', next: () => void): void {
    const tell = this.callbacks.onStory;
    if (!tell) return next();
    // progress counts from here: whoever leaves during the story has still reached the stage
    const reached = ({ '2-1': 2, '3-1': 3, '4': 4, '5': 5 } as Partial<Record<string, 2 | 3 | 4 | 5>>)[story];
    if (reached) this.callbacks.onStageReached?.(reached);
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.keys.clear();
    this.touchHeld.clear();
    this.sound.stopVoiceClip(ALIEN_EXTRACT_VOICE);
    this.sound.stopSpecialImpactLoop(0.05);
    tell(story, this.selectedFighter, () => {
      this.running = true;
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
      next(); // (a new stage cancels this loop and starts its own)
    });
  }

  public stop(): void {
    guardRunClosed();
    this.running = false;
    this.sound.setRainAmbience(false);
    this.quesVoiceKey = null;
    this.sound.stopVoiceClip(QUESADILLA_VOICE);
    this.cutVoiceKey = null;
    this.sound.stopRadioVoice();
    if (this.shmup) {
      this.shmup.destroy();
      this.shmup = null;
      this.setTouchLabels(null);
    }
    cancelAnimationFrame(this.rafId);
    this.sound.stopMusic();
    this.sound.stopSpecialImpactLoop(0.05);
    if (this.stage5World3d) {
      this.stage5World3d.dispose();
      this.stage5World3d = null;
    }
    if (this.mountains123) {
      this.mountains123.dispose();
      this.mountains123 = null;
    }
  }

  public togglePause(): boolean {
    if (!this.running) return false;
    this.paused = !this.paused;
    return this.paused;
  }

  private latestP1Gp: GamepadInput | null = null;

  private pollControllers(): void {
    if (this.isMobilePortrait) {
      this.latestP1Gp = null;
      return;
    }

    const pads = [pollGamepad(0), pollGamepad(1), pollGamepad(2), pollGamepad(3)];
    const padIndexOf = (dev: DeviceChoice): number => {
      if (dev === 'gamepad0') return 0;
      if (dev === 'gamepad1') return 1;
      if (dev === 'gamepad2') return 2;
      if (dev === 'gamepad3') return 3;
      return -1;
    };

    let gp1: GamepadInput | null = null;
    let gp1Idx = 0;
    if (this.p1Device === 'any') {
      const assignedPads = new Set(this.extraPlayers.map((s) => padIndexOf(s.device)).filter((i) => i >= 0));
      for (const pj of this.pendingJoins) {
        const pi = padIndexOf(pj.device);
        if (pi >= 0) assignedPads.add(pi);
      }
      const ownPad = this.p1ActiveBrand !== 'keyboard' || this.p1PadUsed ? this.p1ActivePadIndex : -1;
      const freeActive =
        ownPad >= 0 && pads[ownPad]?.connected && !assignedPads.has(ownPad)
          ? ownPad
          : pads.findIndex((p, idx) => p.connected && p.anyActive && !p.startPressed && !assignedPads.has(idx));
      if (this.p1ActiveBrand === 'keyboard') {
        // P1 on the keyboard: a pad pressing Start drops in as the next player instead of taking over P1
        const joinIdx = pads.findIndex((p, idx) => p.connected && p.startPressed && !assignedPads.has(idx) && !(this.p1PadUsed && idx === this.p1ActivePadIndex));
        if (
          joinIdx >= 0 &&
          this.extraPlayers.length + this.pendingJoins.length < 3 &&
          !this.paused &&
          !this.joinCutsceneBlocked() &&
          !this.flyCameraMode
        ) {
          this.joinPlayer2('gamepad', joinIdx, pads[joinIdx].brand);
          this.latestP1Gp = null;
          return;
        }
      }
      if (freeActive >= 0) {
        gp1 = pads[freeActive];
        gp1Idx = freeActive;
      } else {
        const firstConn = pads.findIndex((p, idx) => p.connected && !assignedPads.has(idx));
        if (firstConn >= 0) {
          gp1 = pads[firstConn];
          gp1Idx = firstConn;
        }
      }
    } else {
      const p1i = padIndexOf(this.p1Device);
      if (p1i >= 0) {
        gp1 = pads[p1i];
        gp1Idx = p1i;
      }
    }
    // with every seat taken (no drop-in possible), Start on a controller that isn't another player's still pauses
    // (a reconnected pad can come back under a new index); otherwise an unassigned pad's Start is a drop-in join
    if (!(gp1 && gp1.startPressed) && this.extraPlayers.length + this.pendingJoins.length >= 3) {
      const taken = new Set(this.extraPlayers.map((sl) => padIndexOf(sl.device)).filter((i) => i >= 0));
      for (const pj of this.pendingJoins) taken.add(padIndexOf(pj.device));
      const stray = pads.findIndex((p, idx) => p.connected && p.startPressed && !taken.has(idx));
      if (stray >= 0) {
        gp1 = pads[stray];
        gp1Idx = stray;
      }
    }
    this.latestP1Gp = gp1 && gp1.connected ? gp1 : null;
    if (this.latestP1Gp && this.p1Device.startsWith('gamepad')) {
      this.p1ActiveBrand = this.latestP1Gp.brand;
      this.p1ActivePadIndex = gp1Idx;
    }

    if (this.latestP1Gp) {
      const g = this.latestP1Gp;
      if (
        this.extraPlayers.length < 3 &&
        this.p1ActiveBrand === 'keyboard' &&
        g.startPressed &&
        !(this.p1PadUsed && gp1Idx === this.p1ActivePadIndex) &&
        !this.paused &&
        !this.joinCutsceneBlocked() &&
        !this.flyCameraMode
      ) {
        this.joinPlayer2('gamepad', gp1Idx, g.brand);
        this.latestP1Gp = null;
        return;
      }
      if (g.anyActive) {
        this.p1ActiveBrand = g.brand;
        this.p1ActivePadIndex = gp1Idx;
        this.p1PadUsed = true;
        this.sound.resumeIfNeeded();
      }
      const p1Cont = !this.paused ? this.slotContinues.get(this.player) : undefined;
      if (p1Cont && p1Cont.phase !== 'game_over') {
        if (p1Cont.phase === 'countdown') {
          if (g.startPressed) {
            p1Cont.phase = 'hero_select';
            this.sound.playGoChime();
            return;
          }
        } else {
          const now = performance.now();
          const dir = g.mz !== 0 ? g.mz : g.mx;
          if (dir !== 0) {
            if (dir !== p1Cont.navDir || now >= p1Cont.navTime) {
              p1Cont.heroIdx = (p1Cont.heroIdx + (dir > 0 ? 1 : 3)) % 4;
              this.sound.playWhoosh();
              p1Cont.navDir = dir;
              p1Cont.navTime = now + 220;
            }
          } else {
            p1Cont.navDir = 0;
            p1Cont.navTime = 0;
          }
          if (g.startPressed || g.confirmPressed || g.jumpPressed || g.punchPressed) {
            this.confirmSlotContinue(this.player);
            return;
          }
        }
      }
      if (g.startPressed) {
        if (this.paused && this.pauseConfirm) {
          this.resolvePauseConfirm(false);
          return;
        }
        if (this.paused && this.pauseAssignMode) {
          this.pauseOptionsBack();
          return;
        }
        this.paused = !this.paused;
        return;
      }
      if (this.paused) {
        if (this.pauseConfirm) {
          const nav = g.mx !== 0 || g.mz !== 0;
          if (nav && !this.pauseConfirmNavHeld) {
            this.pauseConfirm.sel = this.pauseConfirm.sel === 0 ? 1 : 0;
            this.sound.playWhoosh();
          }
          this.pauseConfirmNavHeld = nav;
          if (g.confirmPressed) this.resolvePauseConfirm(this.pauseConfirm.sel === 0);
          else if (g.backPressed) this.resolvePauseConfirm(false);
          return;
        }
        if (this.pauseAssignMode) {
          const rows = this.getPauseOptionsRows();
          if (g.mz !== 0) {
            if (g.mz !== this.pauseNavDir) {
              this.pauseAssignIdx = (this.pauseAssignIdx + (g.mz > 0 ? 1 : -1) + rows.length) % rows.length;
              this.sound.playWhoosh();
            }
            this.pauseNavDir = g.mz;
          } else {
            this.pauseNavDir = 0;
          }
          if (g.mx !== 0 && !this.pauseNavXHeld) {
            const curRow = rows[this.pauseAssignIdx];
            if (curRow && curRow.id !== 'back') {
              this.activatePauseOptionRow(curRow.id, g.mx > 0 ? 1 : -1);
            }
            this.pauseNavXHeld = true;
          } else if (g.mx === 0) {
            this.pauseNavXHeld = false;
          }
          if (g.backPressed) {
            this.pauseOptionsBack();
            return;
          }
          if (g.confirmPressed) {
            const curRow = rows[this.pauseAssignIdx];
            if (curRow) this.activatePauseOptionRow(curRow.id, 1);
            return;
          }
          return;
        }

        if (g.mz !== 0) {
          if (g.mz !== this.pauseNavDir) {
            this.pauseMenuIdx = (this.pauseMenuIdx + (g.mz > 0 ? 1 : -1) + 3) % 3;
            this.sound.playWhoosh();
          }
          this.pauseNavDir = g.mz;
        } else {
          this.pauseNavDir = 0;
        }
        if (g.backPressed) {
          this.paused = false;
          return;
        }
        if (g.confirmPressed) {
          this.activatePauseMain();
          return;
        }
      }
      if (!this.paused) {
        if (this.stageIntroCutscene && this.stageIntroCutscene.timer >= 0.6 && (g.punchPressed || g.jumpPressed)) {
          this.stageIntroCutscene = null;
          this.sound.playWhoosh();
          return;
        }
        if (this.bossCutscene && g.punchPressed) {
          this.advanceBossCutscene();
          return;
        }
        if (!this.shmup && !this.stageIntroCutscene && !this.bossCutscene && !this.bossIntroPending && this.player.lives > 0) {
          if (g.punchPressed) this.handleAttackPress(this.player);
          if (g.kickPressed) this.handleKickPress(this.player);
          if (g.jumpPressed) this.handleJumpPress(this.player);
          if (g.specialPressed) this.handleSpecialPress(this.player);
        }
      }
    }

    // Poll P2..P4 assigned controllers
    for (const slot of this.extraPlayers) {
      const idx = padIndexOf(slot.device);
      if (idx < 0) {
        slot.latestGp = null;
        continue;
      }
      const raw = pads[idx];
      if (!raw.connected) {
        slot.latestGp = null;
        continue;
      }
      slot.latestGp = raw;
      slot.brand = raw.brand;
      if (raw.anyActive) this.sound.resumeIfNeeded();
      const slotCont = !this.paused ? this.slotContinues.get(slot.player) : undefined;
      if (slotCont) {
        if (slotCont.phase === 'game_over') {
          continue;
        }
        if (slotCont.phase === 'countdown') {
          if (raw.startPressed) {
            slotCont.phase = 'hero_select';
            this.sound.playGoChime();
            continue;
          }
        } else {
          const now = performance.now();
          const dir = raw.mz !== 0 ? raw.mz : raw.mx;
          if (dir !== 0) {
            if (dir !== slotCont.navDir || now >= slotCont.navTime) {
              slotCont.heroIdx = (slotCont.heroIdx + (dir > 0 ? 1 : 3)) % 4;
              this.sound.playWhoosh();
              slotCont.navDir = dir;
              slotCont.navTime = now + 220;
            }
          } else {
            slotCont.navDir = 0;
            slotCont.navTime = 0;
          }
          if (raw.startPressed || raw.confirmPressed || raw.jumpPressed || raw.punchPressed) {
            this.confirmSlotContinue(slot.player);
            continue;
          }
        }
      }
      if (raw.startPressed) {
        this.paused = !this.paused;
        return;
      }
      if (!this.paused && this.stageIntroCutscene && this.stageIntroCutscene.timer >= 0.6 && (raw.punchPressed || raw.jumpPressed)) {
        this.stageIntroCutscene = null;
        this.sound.playWhoosh();
        continue;
      }
      if (!this.paused && this.bossCutscene && raw.punchPressed) {
        this.advanceBossCutscene();
        continue;
      }
      if (!this.shmup && !this.paused && !this.stageIntroCutscene && !this.bossCutscene && !this.bossIntroPending && slot.player.lives > 0) {
        if (raw.punchPressed) this.handleAttackPress(slot.player);
        if (raw.kickPressed) this.handleKickPress(slot.player);
        if (raw.jumpPressed) this.handleJumpPress(slot.player);
        if (raw.specialPressed) this.handleSpecialPress(slot.player);
      }
    }

    // Handle controller Hero Select for any pending P2..P4 joiners
    for (const pj of [...this.pendingJoins]) {
      const idx = padIndexOf(pj.device);
      if (idx < 0) continue;
      const raw = pads[idx];
      if (!raw || !raw.connected) continue;
      pj.brand = raw.brand;
      const avail = this.getAvailableFighters();
      if (avail.length === 0) {
        this.pendingJoins = this.pendingJoins.filter((item) => item !== pj);
        continue;
      }
      const now = performance.now();
      const dir = raw.mz !== 0 ? raw.mz : raw.mx;
      if (dir !== 0) {
        if (dir !== pj.navDirY || now >= pj.nextNavTime) {
          pj.fighterIdx = (pj.fighterIdx + (dir > 0 ? 1 : -1) + avail.length) % avail.length;
          this.sound.playWhoosh();
          pj.navDirY = dir;
          pj.nextNavTime = now + 220;
        }
      } else {
        pj.navDirY = 0;
        pj.nextNavTime = 0;
      }
      if (raw.confirmPressed || raw.startPressed || raw.punchPressed) {
        this.confirmPendingJoin(pj);
        continue;
      }
      if (raw.backPressed) {
        this.pendingJoins = this.pendingJoins.filter((item) => item !== pj);
        continue;
      }
    }

    // Drop-in additional players (up to P4) if Start pressed on an unassigned controller
    if (!this.isMobilePortrait && this.extraPlayers.length + this.pendingJoins.length < 3 && !this.paused && !this.joinCutsceneBlocked()) {
      const claimed = new Set<number>();
      const p1Idx = padIndexOf(this.p1Device);
      if (p1Idx >= 0) claimed.add(p1Idx);
      else if (this.p1ActiveBrand !== 'keyboard' || this.p1PadUsed) claimed.add(this.p1ActivePadIndex);
      for (const s of this.extraPlayers) {
        const si = padIndexOf(s.device);
        if (si >= 0) claimed.add(si);
      }
      for (const pj of this.pendingJoins) {
        const pi = padIndexOf(pj.device);
        if (pi >= 0) claimed.add(pi);
      }
      for (let i = 0; i < pads.length; i++) {
        if (!claimed.has(i) && pads[i].connected && pads[i].startPressed) {
          this.startJoinHeroSelect((`gamepad${i}`) as DeviceChoice, pads[i].brand);
          break;
        }
      }
    }
  }

  private loop(ts: number): void {
    if (!this.running) return;
    // rAF timestamps can trail the performance.now() taken when a stage starts: never step time backwards
    const dt = Math.max(0, Math.min(0.05, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.checkGpuHealth();
    this.updateStartGlow();
    this.guardMemory(dt);
    // Adaptive particle budget: smoothed frame time over the 16.6 ms (60 FPS) budget trims weather / blood particles
    if (dt > 0) {
      this.frameTimeAvg += (dt * 1000 - this.frameTimeAvg) * 0.05;
      const target = this.frameTimeAvg > 18.5 ? Math.max(0.45, 16.6 / this.frameTimeAvg) : 1;
      this.particleBudget += (target - this.particleBudget) * 0.02;
      this.weather.setParticleBudget(this.particleBudget);
    }

    if (this.stageLoad && !this.shmup) {
      try {
        this.stageLoad.update(dt, this.viewW, this.viewH);
        if (this.stageLoad) {
          this.ctx.save();
          this.ctx.setTransform(1, 0, 0, 1, 0, 0);
          this.stageLoad.draw(this.ctx, this.viewW, this.viewH);
          this.ctx.restore();
        }
      } catch (err) {
        console.error('Stage loading error:', err);
        this.stageLoad = null;
      }
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
      return;
    }
    try {
      this.pollControllers();
      if (this.paused || !this.running) {
        this.sound.stopSpecialImpactLoop(0.15);
        this.sound.setRainAmbience(false);
      } // restarts on resume while bombarding
      if (!this.paused) {
        for (const [, cont] of this.slotContinues.entries()) {
          if (cont.phase === 'countdown') {
            const secBefore = Math.floor(cont.timer);
            cont.timer -= dt;
            const secAfter = Math.floor(cont.timer);
            if (secAfter !== secBefore && secAfter >= 0) this.sound.playContinueTick(secAfter <= 3);
            if (cont.timer <= 0) {
              cont.phase = 'game_over';
              cont.timer = 0;
            }
          }
        }
        const anyAliveOrContinuing = this.getAllPlayerEntries().some((e) => {
          if (e.p.lives > 0) return true;
          const c = this.slotContinues.get(e.p);
          return c !== undefined && c.phase !== 'game_over';
        });
        if (!anyAliveOrContinuing) {
          const lp = this.player;
          this.stop();
          void this.persistence.saveSessionCheckpoint({
            sessionId: this.sessionId,
            checkpointX: lp.x,
            score: lp.score,
            hp: 0,
            lives: 0,
            status: 'game_over',
          });
          this.callbacks.onGameOver({
            score: lp.score,
            koCount: lp.koCount,
            timeSeconds: Math.round(this.elapsed),
            bossDefeated: false,
          });
          return;
        }
        let simDt = dt * 1.3;
        let timeK = 1;
        if (this.hitStop > 0) {
          this.hitStop = Math.max(0, this.hitStop - dt);
          timeK = 0.08; // brief impact freeze
        }
        if (this.finalKo && !this.shmup) {
          this.finalKo.t += dt;
          // the heroes celebrate right after the last hit, through the slow motion (a boss gets his own outro)
          if (!this.finalKo.celebrated) {
            this.finalKo.celebrated = true;
            if (!this.isBossType(this.finalKo.en.type)) this.startKoCelebration();
          }
          if (this.finalKo.t >= BeatEmUpEngine.FINAL_KO_DUR) this.finalKo = null;
          else timeK = Math.min(timeK, this.finalKoTimeScale(this.finalKo.t));
        }
        this.updateKoCelebration(dt, simDt);
        simDt *= timeK;
        this.syncKiranTaunt();
        if (this.tauntFreeze > 0) {
          // Kiran's pre-boss beckon: everyone else on screen holds still for a beat while he taunts
          this.tauntFreeze = Math.max(0, this.tauntFreeze - dt);
          for (const { p } of this.getAllPlayerEntries()) if (p.tauntT) p.tauntT = Math.max(0, p.tauntT - simDt);
        } else {
          this.update(simDt);
          if (!this.shmup) this.watchFinalKo();
          if (!this.shmup) this.watchStageShout();
        }
        if (!this.running) return; // the run is over, or a story is being told
      }
      this.syncQuesadillaVoice();
      this.syncCutsceneVoice();
      this.render();
      if (DIAG) this.drawDiag();
    } catch (err) {
      console.error('Game loop error:', err);
    }
    this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
  }

  /** game-speed factor during the final-KO cinematic: 22 % while the body flies, then back to full speed */
  private finalKoTimeScale(t: number): number {
    const slow = BeatEmUpEngine.FINAL_KO_SLOW;
    if (t < slow) return 0.22;
    const k = Math.min(1, (t - slow) / (BeatEmUpEngine.FINAL_KO_DUR - slow));
    return 0.22 + 0.78 * k * k * (3 - 2 * k);
  }

  /** after each update: did the last standing enemy of a batch just go down? */
  private watchFinalKo(): void {
    const alive = this.enemies.filter((e) => e.hp > 0);
    const before = this.finalKoAlive;
    this.finalKoAlive = alive;
    if (alive.length > 0 || before.length === 0 || this.finalKo) return;
    if (this.bossCutscene || this.stageIntroCutscene || this.bhimDeferredWave || this.gunnerPending > 0) return;
    if (!this.waves.some((w) => w.spawned && !w.cleared)) return; // (not a batch fight)
    const fallen = before.filter((e) => e.hp <= 0);
    if (fallen.length === 0) return; // they walked off / despawned instead of being beaten
    const focus = fallen.find((e) => this.isBossType(e.type)) ?? fallen[fallen.length - 1];
    const cheerAt = this.nextCheer;
    // the next one is never the same as this one
    this.nextCheer = (cheerAt + 1 + Math.floor(Math.random() * (BeatEmUpEngine.FINAL_KO_CHEERS.length - 1))) % BeatEmUpEngine.FINAL_KO_CHEERS.length;
    // the spots in a random order that still leans to the middle (the list is sorted middle-first)
    const order = BeatEmUpEngine.FINAL_KO_SPOTS.map((_, i) => ({ i, k: Math.random() + i * 0.06 })).sort((a, b) => a.k - b.k).map((o) => o.i);
    this.finalKo = { t: 0, en: focus, cheer: BeatEmUpEngine.FINAL_KO_CHEERS[cheerAt], theme: Math.floor(Math.random() * BeatEmUpEngine.FINAL_KO_THEMES.length), order, spot: -1, scale: 1 };
    this.sound.playLoudVoice(BeatEmUpEngine.cheerVoiceUrl(BeatEmUpEngine.FINAL_KO_CHEERS[cheerAt]), 1.5);
    this.sound.warmLoudVoice(BeatEmUpEngine.cheerVoiceUrl(BeatEmUpEngine.FINAL_KO_CHEERS[this.nextCheer])); // (the camera follows the body as it flies)
    this.sound.playWhoosh();
    this.sound.playSlam(); // a deep thud under the hit
    this.wildlife.scatterPredators(); // (no threat is left on screen for the cinematic)
  }

  /**
   * The camera for the final-KO cinematic: how far it has pushed in (eases in over 0.22 s, holds, eases out) and the
   * part of the screen it shows. The shot frames the fallen enemy and every living hero; the zoom never goes so far
   * that a hero would leave the screen (so in multiplayer it pushes in less, or not at all).
   */
  /** (full: the shot as it is once fully pushed in, whatever the moment) */
  private finalKoCamera(full = false): { zoom: number; x0: number; y0: number; amount: number } | null {
    const ko = this.finalKo;
    if (!ko || this.shmup) return null;
    const t = ko.t, T = BeatEmUpEngine.FINAL_KO_DUR;
    const inK = Math.min(1, t / 0.22);
    const holdEnd = BeatEmUpEngine.FINAL_KO_SLOW + 0.05;
    const outK = t > holdEnd ? Math.min(1, (t - holdEnd) / (T - holdEnd)) : 0;
    const amount = full ? 1 : (1 - Math.pow(1 - inK, 3)) * (1 - outK * outK * (3 - 2 * outK));
    if (amount <= 0.001) return null;
    const W = this.viewW, H = this.viewH;
    const clampX = (x: number): number => Math.max(0, Math.min(W, x));
    const clampY = (y: number): number => Math.max(0, Math.min(H, y));
    const fx = ko.en.x - this.cameraX, fy = ko.en.z + ko.en.yOffset * 0.6 - this.cameraY;
    let bx0 = clampX(fx - 90), bx1 = clampX(fx + 90), by0 = clampY(fy - 190), by1 = clampY(fy + 40);
    for (const { p } of this.getAllPlayerEntries()) {
      if (p.lives <= 0) continue;
      const px = p.x - this.cameraX, py = p.z - this.cameraY;
      bx0 = Math.min(bx0, clampX(px - 80));
      bx1 = Math.max(bx1, clampX(px + 80));
      by0 = Math.min(by0, clampY(py - 230 + p.yOffset));
      by1 = Math.max(by1, clampY(py + 30));
    }
    const maxZoom = this.isMobilePortrait ? 1.3 : 1.45;
    const fit = Math.min(W / Math.max(1, (bx1 - bx0) * 1.12), H / Math.max(1, (by1 - by0) * 1.12));
    const target = Math.max(1, Math.min(maxZoom, fit));
    const zoom = 1 + (target - 1) * amount;
    if (zoom <= 1.001) return { zoom: 1, x0: 0, y0: 0, amount };
    const ww = W / zoom, wh = H / zoom;
    // aim between the fallen enemy and the middle of the whole shot
    const cx = ((bx0 + bx1) / 2) * 0.6 + fx * 0.4;
    const cy = ((by0 + by1) / 2) * 0.7 + (fy - 90) * 0.3;
    let x0 = Math.max(0, Math.min(W - ww, cx - ww / 2));
    let y0 = Math.max(0, Math.min(H - wh, cy - wh / 2));
    // keep the whole shot inside the zoomed view (it always fits: the zoom was chosen for that)
    x0 = Math.min(x0, bx0); x0 = Math.max(x0, bx1 - ww);
    y0 = Math.min(y0, by0); y0 = Math.max(y0, by1 - wh);
    x0 = Math.max(0, Math.min(W - ww, x0));
    y0 = Math.max(0, Math.min(H - wh, y0));
    return { zoom, x0, y0, amount };
  }

  /**
   * The final KO's screen shake, timed in real seconds (the slow motion doesn't stretch it): a hard jolt on the hit,
   * then fast jitter that dies away over 0.4 s.
   */
  private finalKoShake(): { x: number; y: number } | null {
    const ko = this.finalKo;
    if (!ko || ko.t > 0.4) return null;
    const k = 1 - ko.t / 0.4;
    const amp = (this.isMobilePortrait ? 9 : 14) * k * k;
    const f = ko.t * 60;
    return { x: Math.sin(f * 2.9) * amp * (0.6 + Math.random() * 0.4), y: Math.cos(f * 3.7) * amp * 0.7 * (0.6 + Math.random() * 0.4) };
  }

  /** letterbox bars and a dark vignette while the final-KO cinematic runs */
  private drawFinalKoFrame(cam: { zoom: number; x0: number; y0: number; amount: number }): void {
    const amount = cam.amount;
    const ctx = this.ctx, W = this.viewW, H = this.viewH;
    ctx.save();
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vg.addColorStop(1, `rgba(0, 0, 0, ${0.5 * amount})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    const bar = Math.round(H * 0.085 * Math.max(amount, this.koCelebrateBars())); // (held through the celebration)
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    // a random cheer in the comic-turtle lettering, solid, up on the side of the screen away from the final blow
    const ko = this.finalKo;
    if (!ko) {
      ctx.restore();
      return;
    }
    const t = ko.t;
    let hitter: Player | null = null;
    let best = Infinity;
    for (const { p } of this.getAllPlayerEntries()) {
      if (p.lives <= 0) continue;
      const d = Math.abs(p.x - ko.en.x) + Math.abs(p.z - ko.en.z);
      if (d < best) { best = d; hitter = p; }
    }
    // the fighters are measured in the fully pushed-in shot, so the word's spot doesn't hop as the camera moves in
    const shot = this.finalKoCamera(true) ?? cam;
    const shotX = (wx: number): number => (wx - this.cameraX - shot.x0) * shot.zoom;
    const shotY = (wy: number): number => (wy - this.cameraY - shot.y0) * shot.zoom;
    const letters = [...ko.cheer];
    let size = Math.round((this.isMobilePortrait ? 38 : 56) * Math.min(1.2, Math.max(0.7, W / 1100)));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const measure = (): number[] => measureHype(ctx, ko.cheer, size).widths;
    let widths = measure();
    const room = W * 0.56; // (the longer lines shrink to fit)
    const total0 = widths.reduce((a, b) => a + b, 0);
    if (total0 > room) {
      size = Math.max(18, Math.floor((size * room) / total0));
      widths = measure();
    }
    let total = widths.reduce((a, b) => a + b, 0);
    // where it goes: a random spot near the middle of the screen that keeps clear of the hitter and the one going down
    const fighters: [number, number, number, number][] = [];
    {
      // the one going down: from where it is now (maybe high in the air) to the ground, and a bit along its flight
      const fx = ko.en.x, fz = ko.en.z, air = Math.min(0, ko.en.yOffset), ahead = Math.sign(ko.en.vx) * 150;
      fighters.push([shotX(fx - 110 + Math.min(0, ahead)), shotY(fz + air - 220), shotX(fx + 110 + Math.max(0, ahead)), shotY(fz + 40)]);
      if (hitter) fighters.push([shotX(hitter.x - 80), shotY(hitter.z - 230 + hitter.yOffset), shotX(hitter.x + 80), shotY(hitter.z + 30)]);
      // and the HUD: P1's panel up on the left and the row of player tags along the top
      fighters.push([0, 0, W * 0.36, H * 0.17], [0, 0, W, H * 0.075]);
    }
    const margin = W * 0.04;
    const geom = (k: number) => {
      const boxW = (total + size * 1.2) * k, boxH = size * 2.1 * k; // the word with its starburst
      const minCx = margin + boxW / 2, maxCx = Math.max(minCx, W - margin - boxW / 2);
      const minCy = bar + boxH / 2 + 4, maxCy = Math.max(minCy, H - bar - boxH / 2 - 4);
      const at = (i: number): [number, number] => {
        const [u, v] = BeatEmUpEngine.FINAL_KO_SPOTS[i];
        return [Math.max(minCx, Math.min(maxCx, W * u)), Math.max(minCy, Math.min(maxCy, H * v))];
      };
      const overlap = (i: number): number => {
        const [cx, cy] = at(i);
        let o = 0;
        for (const [x0, y0, x1, y1] of fighters) {
          const ox = Math.min(cx + boxW / 2, x1) - Math.max(cx - boxW / 2, x0);
          const oy = Math.min(cy + boxH / 2, y1) - Math.max(cy - boxH / 2, y0);
          if (ox > 0 && oy > 0) o += ox * oy;
        }
        return o / (boxW * boxH);
      };
      return { at, overlap };
    };
    // keep the spot while it stays (nearly) clear; else the first clear spot in this KO's random order, and if the
    // fighters leave no room at full size, a smaller word
    if (ko.spot < 0 || geom(ko.scale).overlap(ko.spot) > 0.04) {
      let pick = ko.order[0], pickK = 1, least = Infinity;
      search: for (const k of [1, 0.82, 0.66]) {
        const g = geom(k);
        for (const i of ko.order) {
          const o = g.overlap(i);
          if (o <= 0.03) {
            pick = i;
            pickK = k;
            least = 0;
            break search;
          }
          if (o < least - 0.02) {
            least = o;
            pick = i;
            pickK = k;
          }
        }
      }
      ko.spot = pick;
      ko.scale = pickK;
    }
    if (ko.scale < 1) {
      size = Math.max(16, Math.round(size * ko.scale));
      widths = measure();
    }
    const spotAt = geom(ko.scale).at;
    total = widths.reduce((a, b) => a + b, 0);
    const [spotX, spotY] = spotAt(ko.spot);
    let x = spotX - total / 2;
    const y = spotY;
    const th = BeatEmUpEngine.FINAL_KO_THEMES[ko.theme] ?? BeatEmUpEngine.FINAL_KO_THEMES[0];
    const dir = spotX < W / 2 ? -1 : 1; // letters fly in from the nearer screen edge
    const wordX0 = x;
    const exitT = BeatEmUpEngine.FINAL_KO_SLOW + 0.05;
    drawHypeWord(ctx, { letters, widths, total, size, x: wordX0, y, t, exitT, dir, th, fade: Math.min(1, amount * 2), elapsed: this.elapsed, W });
    ctx.restore();
  }

  private handlePickupPress(p: Player = this.player): boolean {
    if (['hurt', 'falling', 'down', 'recovery', 'special'].includes(p.state)) return false;
    const pickupIdx = this.items.findIndex(
      (it) => Math.abs(it.x - p.x) < 66 && Math.abs(it.z - p.z) < 42 && p.yOffset > -24
    );
    if (pickupIdx !== -1) {
      const item = this.items.splice(pickupIdx, 1)[0];
      this.applyItemPickup(item, p);
      return true;
    }
    return false;
  }

  /**
   * Any airborne frame of a normal jump counts for an air attack: the old "> 10px up" rule turned a fast
   * Jump->Kick tap (same or next frame, common on touch screens) into a grounded kick in mid-air, which
   * can't hit Bhim's bike. Grounded combo states (e.g. Manoj's bicycle kick) keep their own attack.
   */
  private isAirborneForAirAttack(p: Player): boolean {
    return p.yOffset < 0 && !['punch1', 'punch2', 'punch3', 'kick'].includes(p.state);
  }

  /** Pressed in the last few px before touching down: run it as a grounded attack the moment you land. */
  private bufferLandingPress(p: Player, act: 'kick' | 'atk'): boolean {
    if (p.vy > 0 && p.yOffset > -14 && p.state !== 'airAttack' && p.state !== 'airPunch') {
      p.bufferedInput = act;
      p.bufferTimer = 0.18;
      return true;
    }
    return false;
  }

  /** a combo's closing move steps in (up to 50 px) so the nearest enemy in front ends up `gap` px away: the hits
   *  before it pushed him back (Kiran's clinch knees, Abhas's rising slash and arc swing) */
  private comboStepIn(p: Player, gap: number, lunge = 0, maxStep = 50, speed = 340, minStep = 0): void {
    let best = Infinity;
    for (const en of this.enemies) {
      if (en.hp <= 0 || en.state === 'down' || en.state === 'falling' || Math.abs(en.z - p.z) > Z_HIT_TOLERANCE) continue;
      const ahead = (en.x - p.x) * p.facing;
      if (ahead > 0 && ahead < 100 + maxStep) best = Math.min(best, ahead);
    }
    // `lunge`: the dash with no one in front; `minStep`: a dash that always travels (it shoves the goon along)
    p.stepIn = best < Infinity ? Math.min(maxStep, Math.max(minStep, best - gap)) : Math.max(lunge, minStep);
    p.stepInSpeed = speed;
  }

  /** the previous punch / kick landed on something (an enemy, a crate or car, or Manoj's ball hit it): only then
   *  does the next press carry the combo on; swinging at the air just repeats the plain first move */
  private lastMoveConnected(p: Player): boolean {
    return p.attackHitIds.size > 0 || !!p.comboHit;
  }

  /** the hero swings during his wake-up grace: the protection ends there (it is for getting up, not for free hits) */
  private endWakeGrace(p: Player): void {
    if (p.wakeGrace && p.wakeGrace > 0) {
      p.wakeGrace = 0;
      p.invulnTimer = Math.min(p.invulnTimer, 0);
    }
  }

  private handleKickPress(p: Player = this.player): void {
    if (this.heroesInCinematic()) return; // (the final-KO cinematic: no control until it is over)
    if (['hurt', 'falling', 'down', 'recovery', 'special'].includes(p.state)) return;
    this.endWakeGrace(p);
    const fighter = this.getAllPlayerEntries().find((e) => e.p === p)?.fighter ?? this.selectedFighter;

    if (this.isAirborneForAirAttack(p)) {
      if (this.bufferLandingPress(p, 'kick')) return;
      if (p.state !== 'airAttack' && p.state !== 'airPunch') {
        p.state = 'airAttack';
        p.stateTimer = 0.36;
        p.animTime = 0;
        p.attackHitIds.clear();
        this.sound.playWhoosh();
        if (fighter === 'striker') this.queueBall(p, 'spike', 0);
      }
      return;
    }

    const isAttacking = ['punch1', 'punch2', 'punch3', 'kick'].includes(p.state);
    if (isAttacking && p.stateTimer > 0.08) {
      p.bufferedInput = 'kick';
      p.bufferTimer = 0.15;
      return;
    }

    // Mashing kick plays a chain of different moves that ends in a knockdown finisher (Saroj and Abhas 3, Manoj and Kiran 4)
    const chainLen = fighter === 'saroj' || fighter === 'khukuri' ? 3 : fighter === 'striker' || fighter === 'kiran' ? 4 : 0;
    if (chainLen > 0) {
      const prev = p.kickChain ?? -1;
      const next = p.comboWindow > 0 && prev >= 0 && prev < chainLen - 1 && this.lastMoveConnected(p) ? prev + 1 : 0;
      p.kickChain = next;
      p.kickChainKO = next === chainLen - 1;
    }
    p.comboHit = false;

    if (fighter === 'saroj' && chainLen > 0) {
      const step = p.kickChain ?? 0;
      // side kick -> rising uppercut -> Dragon Whirlwind
      p.state = step === 1 ? 'punch3' : 'kick';
      p.whirl = step === 2;
      p.whirlReset = false;
      p.stateTimer = step === 2 ? SAROJ_ATTACK_DUR.whirl : step === 1 ? 0.36 : 0.34;
      if (step === 1) this.comboStepIn(p, 60);
      p.animTime = 0;
      p.comboStep = 3;
      p.comboWindow = p.stateTimer + 0.2;
      p.attackHitIds.clear();
      this.sound.playWhoosh();
      return;
    }

    if (fighter === 'striker') {
      const step = p.kickChain ?? 0; // instep shot -> side-foot drive -> volley -> bicycle kick
      p.soccerKickStep = step;
      if (step === 3) {
        // 4th kick combo: spectacular bicycle kick!
        p.soccerHitCombo = 0;
        p.state = 'kick';
        p.stateTimer = MANOJ_BICYCLE_DUR; // scissor in the air, landing roll, back up
        p.animTime = 0;
        p.vy = -380;
        p.yOffset = -1;
        p.vx = -p.facing * 90;
        p.invulnTimer = Math.max(p.invulnTimer, 0.6);
        p.attackHitIds.clear();
        this.sound.playPunch(true);
        this.queueBall(p, 'shot', 3);
        return;
      }
      p.state = 'kick';
      p.stateTimer = 0.34;
      p.animTime = 0;
      p.comboStep = 3;
      p.comboWindow = p.stateTimer + 0.2;
      p.attackHitIds.clear();
      this.sound.playWhoosh();
      this.queueBall(p, 'shot', step);
      return;
    }

    if (fighter === 'kiran') {
      // quick repeats chain teep -> roundhouse -> switch head kick -> clinch knees
      const step = p.kickChain ?? 0;
      p.soccerKickStep = step;
      p.whirl = false;
      p.whirlReset = false;
      p.state = 'kick';
      p.stateTimer = KIRAN_KICK_DUR[step];
      p.animTime = 0;
      p.comboStep = 3;
      p.comboWindow = p.stateTimer + 0.2;
      if (step === 3) this.comboStepIn(p, 60);
      p.attackHitIds.clear();
      this.sound.playWhoosh();
      return;
    }

    if (fighter === 'khukuri') {
      // quick repeats chain front kick -> side kick -> roundhouse
      const step = p.kickChain ?? 0;
      p.soccerKickStep = step;
      p.whirl = false;
      p.state = 'kick';
      p.stateTimer = ABHAS_KICK_DUR[step];
      p.animTime = 0;
      p.comboStep = 3;
      p.comboWindow = p.stateTimer + 0.2;
      p.attackHitIds.clear();
      this.sound.playWhoosh();
      return;
    }
    p.whirl = false; // the kick button is the plain high side kick (sheet 5)
    p.state = 'kick';
    p.stateTimer = 0.34;
    p.animTime = 0;
    p.comboStep = 3;
    p.comboWindow = 0.45;
    p.attackHitIds.clear();
    this.sound.playWhoosh();
  }

  private handleAttackPress(p: Player = this.player): void {
    if (this.heroesInCinematic()) return; // (the final-KO cinematic: no control until it is over)
    if (['hurt', 'falling', 'down', 'recovery', 'special'].includes(p.state)) return;
    this.endWakeGrace(p);

    if (this.handlePickupPress(p)) return;
    const fighter = this.getAllPlayerEntries().find((e) => e.p === p)?.fighter ?? this.selectedFighter;

    if (this.isAirborneForAirAttack(p)) {
      if (this.bufferLandingPress(p, 'atk')) return;
      if (p.state !== 'airAttack' && p.state !== 'airPunch') {
        p.state = 'airPunch';
        p.stateTimer = 0.36;
        p.animTime = 0;
        p.attackHitIds.clear();
        this.sound.playWhoosh();
        if (fighter === 'striker') this.queueBall(p, 'header', 0);
      }
      return;
    }

    // Combo chain: punch1 -> punch2 -> punch3 -> kick finisher (150ms input buffer if pressed early)
    const isAttacking = ['punch1', 'punch2', 'punch3', 'kick'].includes(p.state);
    if (isAttacking && p.stateTimer > 0.08) {
      p.bufferedInput = 'atk';
      p.bufferTimer = 0.15;
      return;
    }
    p.kickChain = -1; // a punch starts the punch combo: the kick chain starts over
    p.kickChainKO = false;

    const maxCombo = fighter === 'striker' ? 3 : 4;
    if (p.comboWindow > 0 && this.lastMoveConnected(p)) {
      p.comboStep = (p.comboStep + 1) % maxCombo;
    } else {
      p.comboStep = 0;
    }
    p.comboHit = false;

    const states = ['punch1', 'punch2', 'punch3', 'kick'] as const;
    p.state = states[p.comboStep];
    // Saroj's 4th chain hit is his spinning Dragon Whirlwind (sheet 8), his 3rd a full rising uppercut
    p.whirl = fighter === 'saroj' && p.state === 'kick';
    p.whirlReset = false;
    // Kiran's 4th chain hit is the clinch with two knees
    if (fighter === 'kiran' && p.state === 'kick') {
      p.soccerKickStep = 3;
      this.comboStepIn(p, 60);
    }
    // Abhas's 4th chain hit is the great arc swing
    if (fighter === 'khukuri' && p.state === 'kick') p.soccerKickStep = 3;
    if (fighter === 'khukuri' && (p.state === 'punch3' || p.state === 'kick')) this.comboStepIn(p, p.state === 'kick' ? 80 : 70);
    // Manoj's 3rd hit is a shoulder charge: a fast dash of a couple of feet in behind the shoulder, every time (the
    // jabs leave the goon right in front of him, so a dash that stopped at the goon barely moved: now it bulldozes
    // him back along the way), untouchable while he charges
    if (fighter === 'striker' && p.state === 'punch3') {
      this.comboStepIn(p, 55, 90, 120, 800, 85);
      p.dashInvuln = 0.26;
      p.invulnTimer = Math.max(p.invulnTimer, 0.26);
    }
    // Saroj's uppercut, Kiran's rising elbow and Manoj's hook are short: they step in after the jabs pushed the goon back
    if ((fighter === 'saroj' || fighter === 'kiran') && p.state === 'punch3') this.comboStepIn(p, 60);
    if (fighter === 'striker' && p.state === 'punch2') this.comboStepIn(p, 65);
    p.stateTimer =
      p.whirl
        ? SAROJ_ATTACK_DUR.whirl
        : fighter === 'kiran' && p.state === 'kick'
          ? KIRAN_KICK_DUR[3]
          : fighter === 'khukuri' && p.state === 'kick'
          ? ABHAS_ARC_DUR
          : p.state === 'kick'
          ? 0.34
          : p.state === 'punch3' && (fighter === 'striker' || fighter === 'khukuri' || fighter === 'saroj' || fighter === 'kiran')
            ? 0.36
            : fighter === 'khukuri'
              ? 0.26
              : 0.24;
    p.animTime = 0;
    p.comboWindow = 0.55;
    p.attackHitIds.clear();
    this.sound.playWhoosh();
  }

  private handleJumpPress(p: Player = this.player): void {
    if (this.heroesInCinematic()) return; // (the final-KO cinematic: no control until it is over)
    if (['hurt', 'falling', 'down', 'recovery', 'special'].includes(p.state)) return;
    const isAttacking = ['punch1', 'punch2', 'punch3', 'kick'].includes(p.state);
    const inPunchCancel = isAttacking && p.stateTimer <= 0.12;
    if (p.yOffset === 0 && (!isAttacking || inPunchCancel)) {
      p.state = 'idle';
      p.stateTimer = 0;
      p.vy = -640;
      p.yOffset = -1;
      this.sound.playWhoosh();
      return;
    }
    if (isAttacking || p.yOffset < 0) {
      p.bufferedInput = 'jmp';
      p.bufferTimer = 0.15;
    }
  }

  private handleSpecialPress(p: Player = this.player): void {
    if (this.heroesInCinematic()) return; // (the final-KO cinematic: no control until it is over)
    if (this.currentStage === 5 && (this.stage5CavePhase === 'cave_fight' || this.enemies.some((e) => e.type === 'broccoli'))) {
      this.noBackupBannerTimer = 2.4;
      this.sound.playWhoosh();
      return;
    }
    if (this.policeSpecial || p.specialUses <= 0) return;
    if (['hurt', 'falling', 'down', 'recovery'].includes(p.state)) return;
    // Boss already beaten: the outro cutscene plays where the boss fell, so a special (which pans the camera away) is
    // locked out until the next stage, otherwise players miss the cutscene.
    if (
      this.bossOutroDelayTimer > 0 ||
      this.bossCutscene ||
      this.caveExtraction ||
      this.enemies.some((e) => this.isBossType(e.type) && e.hp <= 0)
    ) {
      return;
    }

    p.specialUses--;
    // Escalation: 1st = Police Truck, 2nd = Police bazooka sedan, 3rd = Army F-16, then the cycle repeats
    const tier = p.specialTier ?? 1;
    p.specialTier = tier >= 3 ? 1 : tier + 1;
    p.invulnTimer = 0;
    // Freeze player & all enemies in exact current pose/position (even mid-air kick/jump!)
    if (tier === 3) {
      this.sound.playLockOn();
      this.sound.playVoiceClip('/audio/voice/airstrike.mp3', 2.4); // "Airstrike!" call-out for the F-16
    } else this.sound.playPoliceWarning();

    const savedCamX = this.cameraX;
    const isStage3Upper = this.currentStage === 3 && (this.stage3Phase === 'elevator' || this.stage3Phase === 'rooftop');
    let savedCamY = this.cameraY;
    if (isStage3Upper) {
      const maxVerticalScroll = Math.round(this.viewH * 10.0); // Skyscraper scale (~7200px at 720p)
      if (this.stage3Phase === 'rooftop') {
        savedCamY = -maxVerticalScroll;
      } else {
        const perFloorPx = maxVerticalScroll / 10.5;
        const effectiveFloor = Math.max(1.5, this.stage3Elevator.floor + this.stage3Elevator.elevatorAscentProgress * 0.35);
        savedCamY = -Math.round(Math.min(maxVerticalScroll * 0.94, effectiveFloor * perFloorPx));
      }
      this.cameraY = savedCamY;
    }
    const isStage4Final = this.currentStage === 4;
    // Chitwan: always pan back up the slope to the flat top road (x <= 0), however far right the
    // player is (Mahanayak's arena sits below the slope at x > CHITWAN_SLOPE_END). A fixed
    // savedCamX - 5600 offset stopped short on the lower river level there.
    const leftCamX = isStage4Final ? Math.min(savedCamX - 5600, 0) : savedCamX - 5600;
    const stage3LeftCamX = isStage3Upper ? -5600 : leftCamX;
    // Truck parks at screen centre once the pan lands; its wheel baseline comes from the top-road elevation there
    const z1Bounds = isStage4Final ? this.getWalkableBounds(leftCamX + this.viewW / 2) : null;
    const truckZ = z1Bounds
      ? (z1Bounds.minY + z1Bounds.maxY) * 0.5
      : this.laneTop + (this.laneBottom - this.laneTop) * 0.62;
    this.policeSpecial = {
      timer: 0,
      savedCamX,
      savedCamY,
      leftCamX: stage3LeftCamX,
      truckX: stage3LeftCamX - 380,
      truckZ,
      enginePlayed: false,
      brakePlayed: false,
      voicePlayed: false,
      missileSoundPlayed: false,
      bombardTriggered: false,
      bombardSpawnAcc: 0,
      explosions: [],
      isStage3Upper,
      isStage4Final,
      savedStage3Phase: this.stage3Phase,
      savedFloor: this.stage3Elevator.floor,
      savedRideDist: this.stage3Elevator.rideDist,
      animFloor: this.stage3Elevator.floor,
      animRideDist: this.stage3Elevator.rideDist,
      stage3SpecialView: isStage3Upper ? 'fade_out_upper' : undefined,
      fadeAlpha: 0,
      variant: tier as 1 | 2 | 3,
      skyLift: 0,
      skyLiftMax: tier === 3 && !isStage3Upper ? Math.round(this.viewH * 0.24) : 0,
      skyColor: tier === 3 && !isStage3Upper ? this.sampleSkyColor() : undefined,
      sfx: new Set(),
      pillars: [],
      chainStep: 0,
    };
  }

  private specialTierColor(p: Player): string {
    const t = p.specialTier ?? 1;
    return t === 3 ? '#fb923c' : t === 2 ? '#facc15' : '#38bdf8';
  }

  /** Police-truck (Level 1) boss damage; Level 2/3 scale it. */
  private getPoliceBossDamage(en: Enemy): number {
    return en.type === 'mahanayak'
      ? Math.round(en.maxHp * 0.15)
      : en.type === 'quesadilla1' || en.type === 'quesadilla2'
        ? Math.round(en.maxHp * 0.18)
        : 380;
  }

  /**
   * Shared special-attack hit for every tier. Every regular (non-boss) enemy on screen is killed outright, at any tier.
   * Bosses and mid-bosses keep the old impact: bosses take the police hit (LV2 x1.2, LV3 x1.35) and are never
   * finished off; Bhatbhate Bhim on his Harley is blasted off the bike (wipeout -> returns on foot); the robot
   * mid-boss takes reduced damage. viewX = the camera's left edge when the special was called (the camera pans during it).
   */
  private applySpecialVariantHit(en: Enemy, v: 1 | 2 | 3, p: Player, viewX?: number): void {
    if (en.hp <= 0) return;
    const label = v === 3 ? 'AIRSTRIKE' : v === 2 ? 'BAZOOKA' : 'POLICE';
    const tierMult = v === 3 ? 1.35 : v === 2 ? 1.2 : 1; // LV2 +20%, LV3 +35% over LV1
    const pct = 0.5 * tierMult;
    if (this.isBhimMounted(en)) {
      const dmg = Math.ceil(en.maxHp * pct);
      en.hp = Math.max(1, en.hp - dmg);
      en.hitFlash = 0.45;
      this.spawnBlood(en.x, en.z - 110, en.z, 1, 16);
      if (v >= 2 && this.gibSpritesReady()) this.spawnSpecialGibs(en, 300);
      this.spawnSpark(en.x, en.z - 150, `${label} -${dmg}!`, '#ef4444');
      if (en.bhimPhase === 'BIKE_ATTACK') {
        // Knocked off the Harley: same wipeout as the third jump kick
        en.bikeHitsRemaining = 0;
        en.bhimPhase = 'BIKE_ACCIDENT_SLIDE';
        en.vx = 760;
        en.bikeHitAnim = 0;
        this.spawnSpark(en.x, en.z - 180, 'WIPEOUT!!', '#facc15');
      }
      return;
    }
    if (en.machine) {
      // mini-boss: takes the boss police hit (scaled by tier) and is never finished off by a special
      const dmg = Math.round(380 * tierMult);
      en.hp = Math.max(1, en.hp - dmg);
      en.hitFlash = 0.45;
      en.machine.rollV += 3;
      en.machine.lastHitter = p.id;
      this.spawnBlast(1, en.x, en.z - 60, 0.9);
      this.spawnSpark(en.x, en.z - 200, `${label} -${dmg}!`, '#ef4444');
      p.score += 600;
      return;
    }
    if (en.type === 'stalker') {
      // plating: reduced special damage (enough to stagger it), no gore
      const dmg = Math.ceil(en.maxHp * 0.3 * tierMult);
      en.hp = Math.max(1, en.hp - dmg);
      en.hitFlash = 0.45;
      this.stalker.hurt(dmg);
      this.spawnBlast(1, en.x, en.z - 30, 0.8);
      this.spawnSpark(en.x, en.z - 170, `${label} -${dmg}!`, '#ef4444');
      p.score += Math.round(en.scoreValue * 0.25);
      return;
    }
    const isBoss = this.isBossType(en.type);
    if (isBoss && en.state === 'down') return;
    const onScreen = viewX === undefined || (en.x >= viewX - 80 && en.x <= viewX + this.viewW + 80);
    const kill = !isBoss && onScreen;
    const dmg = isBoss
      ? Math.round(this.getPoliceBossDamage(en) * tierMult)
      : kill
        ? en.hp
        : Math.ceil(en.maxHp * pct);
    const before = en.hp;
    en.hp = kill ? 0 : Math.max(1, en.hp - dmg);
    en.hitFlash = 0.45;
    en.armor = 0;
    en.hazardDodgeZ = undefined;
    en.state = 'falling';
    en.stateTimer = v === 3 ? 0.55 : 0.45;
    en.vx = v === 3 ? 260 : 220;
    if (v >= 2 && this.gibSpritesReady()) this.spawnSpecialGibs(en, en.vx);
    else this.spawnGore(en.x, en.z - 80, en.z, v === 3 ? 12 : 8);
    this.spawnBlood(en.x, en.z - 90, en.z, 1, v === 3 ? 26 : 18);
    this.spawnBlood(en.x, en.z - 90, en.z, -1, v === 3 ? 18 : 12);
    if (kill) {
      // KO'd by the special: full kill credit, same falling-corpse path as a normal finishing blow
      en.animTime = 0;
      p.koCount++;
      p.score += en.scoreValue;
      if (en.type === 'gunner') this.sound.playKoGrunt();
      this.spawnSpark(en.x, en.z - 140, `${label} KO!`, '#ef4444');
      return;
    }
    this.spawnSpark(en.x, en.z - 140, `${label} -${before - en.hp}!`, '#ef4444');
    p.score += Math.round(en.scoreValue * 0.25);
  }

  private specialSedanScale(z: number): number {
    // x0.7: a real saloon next to the heroes (roof about shoulder high on Saroj), no longer as big as the pickup
    return (this.isMobilePortrait ? 0.975 : 1.44) * 0.7 * this.getDepthScale(z);
  }

  private specialJetScale(): number {
    return this.isMobilePortrait ? 1.06 : 1.625;
  }

  /** r = seconds since the vehicle starts arriving (Level 1 timeline: arrival 4.0s, ammo out at +2.45s). */
  private specialSedanFrame(r: number): string {
    if (r < 0.85) return 'l2_drive';
    if (r < 1.55) return 'l2_brake';
    if (r < 2.45) return 'l2_aim';
    if (r < 2.8) return 'l2_fire';
    return 'l2_duck'; // stays parked: officer reloads behind cover
  }

  private specialSedanMuzzle(tx: number, tz: number): { x: number; y: number } {
    const sc = this.specialSedanScale(tz);
    // Muzzle at (348, 35) in the 448x181 frame, drawn centred on tx with its bottom on the road
    return { x: tx + (348 - 224) * sc, y: tz + 3 * this.getDepthScale(tz) - (181 - 35) * sc };
  }

  /** Jet pose in world-pass coordinates (y can be above the street: the camera is tilted up by skyLift). */
  private getSpecialJetPose(r: number, ps: { leftCamX: number; skyLiftMax?: number }): { x: number; y: number; frame: string } | null {
    if (r < 0) return null;
    const lift = ps.skyLiftMax ?? 0;
    const baseY = this.laneTop * 0.36 - lift * 0.4;
    const from = ps.leftCamX - 320;
    const hold = ps.leftCamX + this.viewW * 0.4;
    if (r < 1.2) {
      const k = r / 1.2;
      return { x: from + (hold - from) * (1 - Math.pow(1 - k, 3)), y: baseY, frame: 'l3_entry' };
    }
    const LEAVE = 5.05; // flies off 1s before the hanging missiles start to move (r = 6.05)
    if (r < LEAVE) {
      const frame = r < 1.5 ? 'l3_entry' : r < 2.0 ? 'l3_lock' : r < 2.45 ? 'l3_salvo' : r < 3.0 ? 'l3_barrage' : 'l3_entry';
      return { x: hold + (r - 1.2) * 35, y: baseY, frame };
    }
    const c = r - LEAVE;
    if (c > 1.8) return null;
    return {
      x: hold + (LEAVE - 1.2) * 35 + 380 * c + 700 * c * c,
      y: baseY - (150 * c + 620 * c * c),
      frame: c < 0.35 ? 'l3_climb' : 'l3_exit',
    };
  }

  private drawSpecialSedan(r: number, tx: number, tz: number, worldX: number): void {
    const img = this.sprites.get(`special/${this.specialSedanFrame(r)}.png`);
    if (!img || tx < -600 || tx > this.viewW + 600) return;
    const ctx = this.ctx;
    const ds = this.getDepthScale(tz);
    const sc = this.specialSedanScale(tz);
    const dw = img.width * sc;
    const dh = img.height * sc;
    const moving = r < 0.85;
    const bob = moving && Math.floor(r * 12) % 2 === 1 ? -1.5 * ds : 0;
    const shake = r >= 2.45 && r < 2.8 ? (Math.random() - 0.5) * 4 : 0;
    const left = tx - dw / 2 + shake;
    const top = tz + 3 * ds - dh + bob;
    const strobe = Math.floor(r * 8) % 2 === 0;
    this.drawVehicleReflection(img, left, top, dw, dh, tz + 3 * ds, worldX);
    drawSilhouetteShadow(ctx, img, tx, tz, dw, dh, {
      facing: 1,
      footPadPx: 3 * ds,
      slopeRad: this.getGroundSlopeRad(worldX),
      baseAlpha: 0.42,
      scaleY: -0.26,
      skewX: -0.32,
    });
    ctx.drawImage(img, left, top, dw, dh);
    this.drawVehicleSpecular(img, left, top, dw, dh, strobe ? 'red' : 'blue');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = strobe ? 'rgba(239, 68, 68, 0.35)' : 'rgba(59, 130, 246, 0.35)';
    ctx.beginPath();
    ctx.arc(tx - dw / 2 + (strobe ? 200 : 224) * sc, tz + 3 * ds - dh + 8 * sc, 22 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (r >= 2.45 && r < 2.8) this.drawBazookaFireBloomAndLight(tx, tz, dw, dh);
    if (r >= 1.6 && r < 6.05) {
      this.drawSpecialSpeech(tx + 30, tz + 3 * ds - dh - 22, 'NEPAL POLICE!', 'FIRE IN THE HOLE!', '#1e3a8a');
    }
  }

  private drawSpecialJet(r: number, ps: { leftCamX: number; skyLiftMax?: number }, offsetY = 0): void {
    const pose = this.getSpecialJetPose(r, ps);
    if (!pose) return;
    const img = this.sprites.get(`special/${pose.frame}.png`);
    if (!img) return;
    const ctx = this.ctx;
    const sc = this.specialJetScale();
    const dw = img.width * sc;
    const dh = img.height * sc;
    const jx = pose.x - this.cameraX;
    const jy = pose.y + offsetY;
    this.drawJetGroundShadow(img, pose.x, jx, jy, dw, dh);
    const jitter = pose.frame === 'l3_barrage' ? (Math.random() - 0.5) * 3 : 0;
    ctx.drawImage(img, jx - dw / 2, jy - dh / 2 + jitter, dw, dh);
    this.drawVehicleSpecular(img, jx - dw / 2, jy - dh / 2 + jitter, dw, dh, null); // too high to mirror in the road
    if (r >= 1.5 && r < 3.0) {
      this.drawSpecialSpeech(jx - 40, jy + dh / 2 + 52, 'NEPAL ARMY AIR!', 'TARGET LOCKED!', '#166534');
    }
  }

  private vehScratch(which: 'refl' | 'spec', w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
    let c = which === 'refl' ? this.vehReflCanvas : this.vehSpecCanvas;
    if (!c) {
      c = document.createElement('canvas');
      if (which === 'refl') this.vehReflCanvas = c;
      else this.vehSpecCanvas = c;
    }
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.filter = 'none';
    g.clearRect(0, 0, w, h);
    return { c, g };
  }

  /**
   * How strongly the road mirrors a special vehicle: wet asphalt in rain is a near-mirror, dry asphalt only shows a
   * faint sheen (asphaltSheen MAX feature), Chitwan dirt / grass only reflects when rain-soaked. Never on the river or
   * inside the Stage 3 elevator; off with LOW weather / shaders.
   */
  private vehicleReflectionStrength(worldX: number, groundY: number): number {
    if (getGraphicsSettings().weatherAndShaders === 'LOW') return 0;
    if (this.currentStage === 3 && this.stage3Phase === 'elevator' && this.policeSpecial?.stage3SpecialView !== 'street') return 0;
    const rain = this.weather.preset === 'rain';
    if (this.currentStage === 4) {
      if (!rain || this.isInChitwanRiver(worldX, groundY)) return 0;
      return 0.2;
    }
    if (this.currentStage === 5) return rain ? 0.24 : 0.1; // packed snow / ice
    if (hasForestStreet(this.currentStage)) return rain ? 0.12 : 0; // soil soaks it up
    if (rain) return 0.34;
    return isMaxFeatureOn('asphaltSheen') ? 0.13 : 0.07;
  }

  /** Mirrored, fading copy of a vehicle sprite on the road below its ground line (wet ripples in rain). */
  private drawVehicleReflection(img: HTMLImageElement, left: number, top: number, dw: number, dh: number, groundY: number, worldX: number): void {
    const strength = this.vehicleReflectionStrength(worldX, groundY);
    if (strength <= 0) return;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return;
    const { c, g } = this.vehScratch('refl', w, h);
    g.setTransform(1, 0, 0, -1, 0, h);
    g.drawImage(img, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    // fade out with distance from the contact line (row 0 = the wheels after the flip)
    const contact = Math.max(0, Math.min(0.5, (top + dh - groundY) / dh));
    g.globalCompositeOperation = 'destination-in';
    const fg = g.createLinearGradient(0, 0, 0, h);
    fg.addColorStop(0, 'rgba(0,0,0,1)');
    fg.addColorStop(Math.min(0.95, contact + 0.12), 'rgba(0,0,0,0.75)');
    fg.addColorStop(Math.min(1, contact + 0.5), 'rgba(0,0,0,0)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fg;
    g.fillRect(0, 0, w, h);
    // the road tints what it mirrors
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = this.currentStage === 4 ? 'rgba(52,40,26,0.35)' : this.currentStage === 5 ? 'rgba(200,220,240,0.25)' : 'rgba(20,26,36,0.35)';
    g.fillRect(0, 0, w, h);

    const ctx = this.ctx;
    const ry = 2 * groundY - top - dh; // mirror of [top, top + dh] about the ground line
    ctx.save();
    ctx.globalAlpha = strength;
    if (this.weather.preset === 'rain') {
      // horizontal ripple: draw in thin strips, each nudged sideways
      const t = performance.now() / 1000;
      const strip = Math.max(2, Math.round(h / 60));
      for (let sy = 0; sy < h; sy += strip) {
        const k = sy / h;
        const off = Math.sin(sy * 0.09 + t * 5.5) * (1 + k * 4) * (dw / w);
        ctx.drawImage(c, 0, sy, w, Math.min(strip, h - sy), left + off, ry + (sy / h) * dh, dw, (Math.min(strip, h - sy) / h) * dh + 0.5);
      }
    } else {
      if (getGraphicsSettings().shadowQuality === 'REALISTIC') ctx.filter = 'blur(1.5px)';
      ctx.drawImage(c, left, ry, dw, dh);
    }
    ctx.restore();
  }

  /** Sun rim mask for a sprite: its edges facing the light (cached per image + light side). */
  private getVehicleRim(img: HTMLImageElement, lightFromLeft: boolean, shift: number): HTMLCanvasElement {
    const key = `${img.src}|${lightFromLeft ? 'L' : 'R'}|${shift}`;
    let c = this.vehRimCache.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'destination-out';
      g.drawImage(img, lightFromLeft ? shift : -shift, shift * 1.4);
      g.globalCompositeOperation = 'source-in';
      const rg = g.createLinearGradient(0, 0, 0, c.height);
      rg.addColorStop(0, 'rgba(255,255,255,1)');
      rg.addColorStop(0.6, 'rgba(255,250,235,0.75)');
      rg.addColorStop(1, 'rgba(255,250,235,0.25)');
      g.fillStyle = rg;
      g.fillRect(0, 0, c.width, c.height);
      this.vehRimCache.set(key, c);
    }
    return c;
  }

  /**
   * Specular lighting on a special vehicle, masked to the sprite and added on top of it: a sun rim on the edges that
   * face the light, a glint sweeping across the bodywork, a cold-white flash during lightning and (police) the red /
   * blue light-bar strobe washing over the roof. Needs BLOOM & LIGHTING.
   */
  private drawVehicleSpecular(img: HTMLImageElement, left: number, top: number, dw: number, dh: number, strobe: 'red' | 'blue' | null): void {
    if (!getGraphicsSettings().bloomAndLighting) return;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return;
    const preset = this.weather.preset;
    const sunK = preset === 'sunny' ? 1 : preset === 'snow' ? 0.75 : preset === 'cloudy' ? 0.55 : 0.4;
    const lightning = this.weather.isLightningActive() ? Math.max(0, Math.min(1, this.weather.getLightningIntensity())) : 0;
    const sun = this.getSunScreenPos();
    const lightFromLeft = sun ? sun.x < left + dw / 2 : true;
    const { c, g } = this.vehScratch('spec', w, h);

    // sweeping glint: a soft diagonal band crossing the body every ~3.2 s
    const t = performance.now() / 1000;
    const ph = (t % 3.2) / 3.2;
    const bx = (lightFromLeft ? ph : 1 - ph) * w * 1.6 - w * 0.3;
    const band = w * 0.12;
    const gg = g.createLinearGradient(bx - band, 0, bx + band + h * 0.35, h);
    const ga = 0.32 * sunK;
    gg.addColorStop(0, 'rgba(255,255,255,0)');
    gg.addColorStop(0.5, `rgba(255,252,240,${ga})`);
    gg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gg;
    g.fillRect(0, 0, w, h);
    // broad top-down sky sheen on roof / bonnet
    const sg = g.createLinearGradient(0, 0, 0, h);
    sg.addColorStop(0, `rgba(220,235,255,${0.14 * sunK})`);
    sg.addColorStop(0.5, 'rgba(220,235,255,0)');
    g.fillStyle = sg;
    g.fillRect(0, 0, w, h);
    if (strobe) {
      const tg = g.createLinearGradient(0, 0, 0, h * 0.7);
      const col = strobe === 'red' ? '255,60,60' : '70,130,255';
      tg.addColorStop(0, `rgba(${col},0.3)`);
      tg.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = tg;
      g.fillRect(0, 0, w, h);
    }
    if (lightning > 0) {
      g.fillStyle = `rgba(215,230,255,${0.45 * lightning})`;
      g.fillRect(0, 0, w, h);
    }
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-over';
    const shift = Math.max(2, Math.round(Math.min(w, h) / 110));
    g.globalAlpha = Math.min(1, 0.55 * sunK + 0.6 * lightning);
    g.drawImage(this.getVehicleRim(img, lightFromLeft, shift), 0, 0);
    g.globalAlpha = 1;

    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(c, left, top, dw, dh);
    ctx.restore();
  }

  /** Blood pools are capped at 25: the oldest one is recycled so long fights never pile up draw calls. */
  private addBloodPool(pool: (typeof this.bloodPools)[number]): void {
    // a death pool waits for the body to land, then keeps creeping out (with a couple of runs off its edge);
    // a khukuri slash leaves a smaller wet splat that spills quickly
    const death = pool.maxRx >= 40;
    const w = pool.maxRx * (death ? 2.6 : 2.4);
    this.bloodFx.splat(pool.x, pool.z, w, { delay: death ? 0.4 : 0.05, grow: death ? 2.8 : 0.9, life: death ? 26 : 14 });
    if (death) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.bloodFx.splat(pool.x + dir * w * 0.42, pool.z + 3, w * 0.45, { delay: 1.0, grow: 1.6, life: 24 });
      this.bloodFx.splat(pool.x - dir * w * 0.3, pool.z - 2, w * 0.32, { delay: 1.6, grow: 1.4, life: 22 });
    }
  }

  /** `img` drawn once through `filter` into a cached canvas: same look as ctx.filter, none of the per-frame cost. */
  private getFilteredImage(img: HTMLImageElement, filter: string): CanvasImageSource {
    const key = `${img.src}|${filter}`;
    let c = this.filteredImageCache.get(key);
    if (!c) {
      if (!img.naturalWidth) return img;
      c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d')!;
      g.filter = filter;
      g.drawImage(img, 0, 0);
      this.filteredImageCache.set(key, c);
    }
    return c;
  }

  /** Black silhouette of a sprite (cached) for projected shadows. */
  private getSilhouette(img: HTMLImageElement): HTMLCanvasElement {
    const key = img.src;
    let c = this.silhouetteCache.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#000';
      g.fillRect(0, 0, c.width, c.height);
      this.silhouetteCache.set(key, c);
    }
    return c;
  }

  /**
   * Real-time F-16 ground shadow: the jet's own silhouette flattened onto the road below it, pushed away from the
   * sun by its altitude, fading / spreading as it climbs. Soft (blurred) with REALISTIC shadows, hard with SIMPLE.
   * Never drawn on the Chitwan river or inside the Stage 3 elevator.
   */
  private drawJetGroundShadow(img: HTMLImageElement, worldX: number, jx: number, jy: number, dw: number, dh: number): void {
    if (this.currentStage === 3 && this.stage3Phase === 'elevator' && this.policeSpecial?.stage3SpecialView !== 'street') return;
    const b = this.getWalkableBounds(worldX);
    const groundY = b.minY + (b.maxY - b.minY) * 0.14; // upper road: stays in view while the camera is tilted up
    const altitude = groundY - jy;
    if (altitude < 20) return;
    const sun = this.getSunScreenPos();
    const away = sun ? (jx >= sun.x ? 1 : -1) : 1;
    const sx = jx + away * Math.min(260, altitude * 0.22);
    const sWorldX = sx + this.cameraX;
    if (this.currentStage === 4 && (this.isInChitwanRiver(sWorldX, groundY) || this.isInChitwanRiver(sWorldX - dw * 0.4, groundY) || this.isInChitwanRiver(sWorldX + dw * 0.4, groundY))) return;
    const soft = getGraphicsSettings().shadowQuality === 'REALISTIC';
    const altK = Math.min(1, altitude / 900);
    const spread = 1 + altK * 0.25;
    const w = dw * spread;
    const h = dh * 0.2 * spread; // flattened onto the road plane
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = (soft ? 0.55 : 0.5) * (1 - altK * 0.4);
    if (soft) ctx.filter = `blur(${Math.round(2 + altK * 6)}px)`;
    ctx.translate(sx, groundY);
    ctx.rotate(CRATER_ROAD_TILT * 0.6 + Math.max(-0.07, Math.min(0.07, this.getGroundSlopeRad(sWorldX))));
    ctx.drawImage(this.getSilhouette(img), -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  private drawSpecialSpeech(bx: number, by: number, line1: string, line2: string, c1: string): void {
    const ctx = this.ctx;
    ctx.save();
    const bw = this.isMobilePortrait ? 220 : 280;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx - bw / 2, by - 36, bw, 46, 10);
    ctx.fill();
    ctx.stroke();
    ctx.font = this.isMobilePortrait ? 'bold 8px "Press Start 2P", monospace' : 'bold 9.5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = c1;
    ctx.fillText(line1, bx, by - 17);
    ctx.fillStyle = '#dc2626';
    ctx.fillText(line2, bx, by - 1);
    ctx.restore();
  }

  /** Sky strip revealed above the scene while the Level 3 camera is tilted up. */
  private drawSpecialSkyBand(lift: number, color: string): void {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 0, 0, lift + 4);
    g.addColorStop(0, '#0b1730');
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, this.viewW + 40, lift + 26);
  }

  private sampleSkyColor(): string {
    try {
      const c = this.canvas;
      let r = 0;
      let g = 0;
      let b = 0;
      // one read-back of the whole top row (8 separate reads can make Chrome drop GPU acceleration for the canvas)
      const row = this.ctx.getImageData(0, 1, c.width, 1).data;
      for (let i = 0; i < 8; i++) {
        const o = Math.floor(((i + 0.5) / 8) * c.width) * 4;
        r += row[o];
        g += row[o + 1];
        b += row[o + 2];
      }
      return `rgb(${Math.round(r / 8)}, ${Math.round(g / 8)}, ${Math.round(b / 8)})`;
    } catch {
      return '#1e3a5f';
    }
  }

  private drawSpecialFirePillars(pillars: Array<{ x: number; z: number; life: number; max: number; seed: number }>): void {
    const ctx = this.ctx;
    ctx.save();
    for (const p of pillars) {
      const k = Math.max(0, p.life / p.max);
      const ds = this.getDepthScale(p.z);
      const h = 200 * ds * Math.sqrt(k);
      const w = 48 * ds * (0.6 + 0.4 * k);
      const px = p.x - this.cameraX;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const f = i / 5;
        const wob = Math.sin(this.elapsed * 22 + p.seed + i * 1.7) * 7 * ds;
        const rr = w * (1.1 - f * 0.6);
        const g = ctx.createRadialGradient(px + wob, p.z - h * f, 2, px + wob, p.z - h * f, rr);
        g.addColorStop(0, `rgba(255, 250, 210, ${0.75 * k})`);
        g.addColorStop(0.45, `rgba(251, 146, 60, ${0.55 * k})`);
        g.addColorStop(1, 'rgba(185, 28, 28, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(px + wob, p.z - h * f, rr, h * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // ===================== Special-attack blast VFX (3 bespoke tiers) + permanent ground craters =====================

  /** Soft radial sprites (built once) so hundreds of smoke / fire puffs cost one drawImage each. */
  private getBlastSprite(name: string): HTMLCanvasElement {
    let c = this.blastSprites.get(name);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    const stops: Record<string, Array<[number, string]>> = {
      smokeDark: [[0, 'rgba(34,34,38,0.9)'], [0.55, 'rgba(30,30,34,0.55)'], [1, 'rgba(25,25,28,0)']],
      smokeGray: [[0, 'rgba(118,114,108,0.85)'], [0.55, 'rgba(96,92,88,0.45)'], [1, 'rgba(80,78,74,0)']],
      smokeBrown: [[0, 'rgba(92,72,54,0.85)'], [0.55, 'rgba(70,56,44,0.45)'], [1, 'rgba(60,48,38,0)']],
      smokeBlack: [[0, 'rgba(10,9,9,0.95)'], [0.6, 'rgba(14,12,12,0.6)'], [1, 'rgba(12,10,10,0)']],
      fire: [[0, 'rgba(255,255,230,1)'], [0.25, 'rgba(255,214,102,0.95)'], [0.55, 'rgba(249,115,22,0.75)'], [0.82, 'rgba(185,28,28,0.35)'], [1, 'rgba(120,20,20,0)']],
      fireGold: [[0, 'rgba(255,255,245,1)'], [0.3, 'rgba(255,236,170,0.95)'], [0.65, 'rgba(250,190,70,0.55)'], [1, 'rgba(230,120,30,0)']],
      flash: [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,240,200,0.85)'], [1, 'rgba(255,200,120,0)']],
      dust: [[0, 'rgba(176,150,118,0.7)'], [0.6, 'rgba(150,126,98,0.35)'], [1, 'rgba(130,110,86,0)']],
    };
    for (const [o, col] of stops[name] ?? stops.flash) gr.addColorStop(o, col);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    this.blastSprites.set(name, c);
    return c;
  }

  private pushBlast(p: Partial<BlastFx> & { k: number; x: number; y: number; life: number; size: number }): void {
    if (this.blastFx.length > 1100) return;
    this.blastFx.push({ vx: 0, vy: 0, max: p.life, rot: 0, vr: 0, g: 0, floor: p.y, c: 0, grow: 0, ...p });
  }

  /** tier 1 = police concussion / flash-smoke, 2 = HE anti-armor warhead, 3 = thermobaric carpet impact. */
  private spawnBlast(tier: 1 | 2 | 3, x: number, y: number, scale = 1): void {
    const s = scale;
    const R = () => Math.random();
    if (tier === 1) {
      this.pushBlast({ k: BFX.FLASH, x, y: y - 26, life: 0.08, size: 130 * s, c: 1 });
      this.pushBlast({ k: BFX.FIREBALL, x, y: y - 24, life: 0.3, size: 62 * s, c: 0, grow: 1.2 });
      this.pushBlast({ k: BFX.RING, x, y, life: 0.45, size: 270 * s, c: 0 });
      for (let i = 0; i < 6; i++) {
        this.pushBlast({ k: BFX.SMOKE, x: x + (R() - 0.5) * 50 * s, y: y - 20 - R() * 30, vx: (R() - 0.5) * 70, vy: -60 - R() * 90, life: 1.6 + R() * 0.9, size: (34 + R() * 30) * s, c: 0, grow: 0.7 });
      }
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI * (0.05 + R() * 0.9);
        const sp = 280 + R() * 420;
        this.pushBlast({ k: BFX.SPARK, x, y: y - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.55 + R() * 0.35, size: 2, g: 1600, floor: y + 6, c: 0 });
      }
      this.hPunch = Math.max(this.hPunch, 5);
      return;
    }
    if (tier === 2) {
      this.pushBlast({ k: BFX.FLASH, x, y: y - 30, life: 0.12, size: 190 * s, c: 0 });
      // mushroom: stem + rising cap
      this.pushBlast({ k: BFX.FIREBALL, x, y: y - 30, vy: -40, life: 0.85, size: 90 * s, c: 0, grow: 0.9 });
      this.pushBlast({ k: BFX.FIREBALL, x: x + (R() - 0.5) * 10, y: y - 70 * s, vy: -150 * s, life: 0.95, size: 110 * s, c: 1, grow: 1.1 });
      this.pushBlast({ k: BFX.FIREBALL, x: x - 40 * s, y: y - 40 * s, vy: -80, life: 0.7, size: 60 * s, c: 1, grow: 0.9 });
      this.pushBlast({ k: BFX.FIREBALL, x: x + 42 * s, y: y - 44 * s, vy: -90, life: 0.7, size: 60 * s, c: 1, grow: 0.9 });
      this.pushBlast({ k: BFX.DISTORT, x, y: y - 20, life: 0.3, size: 430 * s, c: 0 });
      for (let i = 0; i < 18; i++) {
        const a = -Math.PI * (0.1 + R() * 0.8);
        const sp = (300 + R() * 560) * Math.sqrt(s);
        this.pushBlast({ k: BFX.CHUNK, x: x + (R() - 0.5) * 30, y: y - 20, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.0 + R() * 0.7, size: 4 + R() * 7 * s, rot: R() * 6, vr: (R() - 0.5) * 16, g: 1500, floor: y + 4 + R() * 20, c: R() < 0.55 ? 1 : 0 });
      }
      for (let i = 0; i < 7; i++) {
        this.pushBlast({ k: BFX.SMOKE, x: x + (R() - 0.5) * 36 * s, y: y - 60 * s - i * 26 * s, vx: (R() - 0.5) * 30, vy: -40 - R() * 50, life: 2.4 + R() * 1.2, size: (50 + R() * 40) * s, c: 3, grow: 0.5 });
      }
      this.screenShake = Math.max(this.screenShake, 10);
      return;
    }
    // tier 3: thermobaric impact
    this.pushBlast({ k: BFX.PILLAR, x, y, life: 0.95, size: 380 * s, c: 0, rot: R() * 10 });
    this.pushBlast({ k: BFX.FIREBALL, x, y: y - 40, vy: -60, life: 0.7, size: 110 * s, c: 2, grow: 1.0 });
    this.pushBlast({ k: BFX.DUST, x, y, life: 0.65, size: 380 * s, c: 0 });
    this.pushBlast({ k: BFX.DUST, x, y, life: 0.9, size: 250 * s, c: 1 });
    this.pushBlast({ k: BFX.RING, x, y, life: 0.5, size: 320 * s, c: 1 });
    for (let i = 0; i < 20; i++) {
      const a = -Math.PI * (0.15 + R() * 0.7);
      const sp = 120 + R() * 380;
      this.pushBlast({ k: BFX.EMBER, x: x + (R() - 0.5) * 60, y: y - 30 - R() * 80, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.2 + R() * 0.9, size: 2 + R() * 2.5, g: 260, rot: R() * 6, vr: (R() - 0.5) * 20, c: 0 });
    }
    for (let i = 0; i < 5; i++) {
      this.pushBlast({ k: BFX.SMOKE, x: x + (R() - 0.5) * 90 * s, y: y - 30 - R() * 60, vx: (R() - 0.5) * 60, vy: -30 - R() * 50, life: 2.2 + R() * 1.0, size: (60 + R() * 40) * s, c: 2, grow: 0.55 });
    }
    this.screenFlash = 0.12;
    this.screenShake = Math.max(this.screenShake, 16);
  }

  /** 5-6 diagonal impacts sweeping left -> right across the screen, 70ms apart. */
  private queueCarpetChain(camX: number, sloped: boolean, stampCraters: boolean): void {
    const n = 5 + (Math.random() < 0.5 ? 1 : 0);
    const craterSlots = new Set<number>();
    if (stampCraters) {
      const want = 3 + Math.floor(Math.random() * 3); // 3..5
      while (craterSlots.size < Math.min(want, n)) craterSlots.add(Math.floor(Math.random() * n));
    }
    for (let i = 0; i < n; i++) {
      const x = camX + this.viewW * (0.08 + (0.84 * i) / (n - 1)) + (Math.random() - 0.5) * 40;
      const b = sloped ? this.getWalkableBounds(x) : { minY: this.laneTop, maxY: this.laneBottom };
      // diagonal sweep: alternating near/far lanes so the chain reads as a diagonal carpet
      const f = i % 2 === 0 ? 0.3 + Math.random() * 0.15 : 0.6 + Math.random() * 0.2;
      this.blastQueue.push({
        at: this.blastClock + i * 0.07,
        x,
        y: b.minY + (b.maxY - b.minY) * f,
        tier: 3,
        scale: 0.95 + Math.random() * 0.25,
        crater: craterSlots.has(i) ? (Math.random() < 0.6 ? 2 : 1) : 0,
        first: i === 0,
      });
    }
  }

  private addCrater(x: number, z: number, kind: 'crater_medium' | 'crater_deep_f16', scale: number, ember: boolean): void {
    if (this.currentStage === 3 && this.stage3Phase !== 'street') return; // elevator / rooftop floors move away
    if (this.currentStage === 4 && this.isInChitwanRiver(x, z)) return; // never on the Rapti river water
    // Keep the whole decal on the asphalt (never spilling onto the sidewalk / kerb)
    const img = this.sprites.get(`special/${kind}.png`);
    const b = this.getWalkableBounds(x);
    if (img) {
      const half = (img.height * scale * this.getDepthScale(z) * CRATER_SQUASH_Y) / 2;
      const lo = b.minY + half * 1.05;
      const hi = b.maxY - half * 0.45;
      z = lo <= hi ? Math.max(lo, Math.min(hi, z)) : (b.minY + b.maxY) / 2;
    }
    this.permanentDecals.push({
      x,
      z,
      kind,
      scale,
      rot: (Math.random() - 0.5) * 0.03, // tiny per-crater variation around the street tilt
      flip: Math.random() < 0.5,
      ember: ember ? 4 : 0,
    });
    if (this.permanentDecals.length > 36) this.permanentDecals.shift();
  }

  private updateBlastFx(dt: number): void {
    this.blastClock += dt;
    for (let i = this.blastQueue.length - 1; i >= 0; i--) {
      const q = this.blastQueue[i];
      if (q.at > this.blastClock) continue;
      this.blastQueue.splice(i, 1);
      this.spawnBlast(q.tier, q.x, q.y, q.scale);
      if (q.first) this.hitStop = Math.max(this.hitStop, 0.07);
      if (q.crater) this.addCrater(q.x, q.y, q.crater === 2 ? 'crater_deep_f16' : 'crater_medium', q.crater === 2 ? 1.0 : 0.9, q.crater === 2);
    }
    for (const d of this.permanentDecals) if (d.ember > 0) d.ember = Math.max(0, d.ember - dt);
    if (this.screenFlash > 0) this.screenFlash = Math.max(0, this.screenFlash - dt);
    if (this.hPunch > 0) this.hPunch = Math.max(0, this.hPunch - dt * 45);
    const fx = this.blastFx;
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i];
      p.life -= dt;
      if (p.life <= 0) {
        fx[i] = fx[fx.length - 1];
        fx.pop();
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.grow) p.size += p.size * p.grow * dt;
      if (p.k === BFX.SMOKE) {
        p.vx *= 1 - Math.min(1, 0.8 * dt);
        p.vy *= 1 - Math.min(1, 0.35 * dt);
      } else if ((p.k === BFX.SPARK || p.k === BFX.CHUNK) && p.y > p.floor && p.vy > 0) {
        p.y = p.floor;
        p.vy *= -0.32;
        p.vx *= 0.6;
        if (Math.abs(p.vy) < 40) p.g = 0;
      }
    }
  }

  /** Ground decal layer: drawn on the road, under shadows / fighters / items. */
  /** Crater sprite with a feathered (radial) alpha edge and slightly lowered saturation, cached per sprite. */
  private getBlendedCrater(img: HTMLImageElement): HTMLCanvasElement {
    const dirt = this.currentStage >= 2; // earth roads: warm the asphalt-grey rubble
    const key = img.src + (dirt ? '|dirt' : '');
    let c = this.craterBlendCache.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d')!;
      g.filter = dirt ? 'sepia(0.6) saturate(1.1) hue-rotate(-8deg) contrast(0.94)' : 'saturate(0.72) contrast(0.94)';
      g.drawImage(img, 0, 0);
      g.filter = 'none';
      g.globalCompositeOperation = 'destination-in';
      g.save();
      g.translate(c.width / 2, c.height / 2);
      g.scale(1, c.height / c.width);
      const r = c.width / 2;
      const m = g.createRadialGradient(0, 0, r * 0.5, 0, 0, r);
      m.addColorStop(0, 'rgba(0,0,0,1)');
      m.addColorStop(0.7, 'rgba(0,0,0,0.75)');
      m.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = m;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
      this.craterBlendCache.set(key, c);
    }
    return c;
  }

  private drawGroundDecals(): void {
    if (this.permanentDecals.length === 0) return;
    const ctx = this.ctx;
    const emberImg = this.sprites.get('special/crater_deep_f16_embers.png');
    for (const d of this.permanentDecals) {
      const img = this.sprites.get(`special/${d.kind}.png`);
      if (!img) continue;
      const ds = this.getDepthScale(d.z);
      const w = img.width * d.scale * ds;
      const h = img.height * d.scale * ds * CRATER_SQUASH_Y; // perspective squash onto the road plane
      const sx = d.x - this.cameraX;
      if (sx + w < -20 || sx - w > this.viewW + 20) continue;
      // Sit flush on the diagonal street: fixed ~-5deg road tilt + any real ground slope (Chitwan hills)
      const slope = CRATER_ROAD_TILT + Math.max(-0.07, Math.min(0.07, this.getGroundSlopeRad(d.x)));
      ctx.save();
      ctx.translate(sx, d.z);
      ctx.rotate(slope + d.rot);
      if (d.flip) ctx.scale(-1, 1);
      // 1) soft scorch halo that fades into the surrounding road (no hard decal edge)
      ctx.globalCompositeOperation = 'multiply';
      const halo = ctx.createRadialGradient(0, 0, Math.min(w, h) * 0.15, 0, 0, w * 0.78);
      halo.addColorStop(0, 'rgba(40, 28, 20, 0.55)');
      halo.addColorStop(0.55, 'rgba(70, 52, 38, 0.28)');
      halo.addColorStop(1, 'rgba(120, 100, 80, 0)');
      ctx.save();
      ctx.scale(1, h / w);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // 2) the crater itself, edge-feathered + desaturated so the road texture shows through its rim
      const blended = this.getBlendedCrater(img);
      ctx.globalAlpha = 0.88;
      ctx.drawImage(blended, -w / 2, -h / 2, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.42;
      ctx.drawImage(blended, -w / 2, -h / 2, w, h);
      // 3) faint dusty ejecta rim catching the light
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.35;
      ctx.save();
      ctx.scale(1, h / w);
      const rim = ctx.createRadialGradient(0, 0, w * 0.34, 0, 0, w * 0.6);
      rim.addColorStop(0, 'rgba(255, 236, 200, 0)');
      rim.addColorStop(0.6, 'rgba(255, 236, 200, 0.5)');
      rim.addColorStop(1, 'rgba(255, 236, 200, 0)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      if (d.ember > 0 && d.kind === 'crater_deep_f16') {
        const k = d.ember / 4;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, k * 1.3) * (0.85 + Math.random() * 0.15);
        if (emberImg) ctx.drawImage(emberImg, -w / 2, -h / 2, w, h);
        ctx.globalAlpha = k * 0.5;
        const g = this.getBlastSprite('fire');
        ctx.drawImage(g, -w * 0.3, -h * 0.3, w * 0.6, h * 0.6);
      }
      ctx.restore();
    }
  }

  private drawBlastFx(): void {
    const fx = this.blastFx;
    if (fx.length === 0 && this.screenFlash <= 0) return;
    const ctx = this.ctx;
    const cam = this.cameraX;
    ctx.save();
    // 1) ground-hugging dust + smoke (normal blending)
    const smokeNames = ['smokeGray', 'smokeDark', 'smokeBrown', 'smokeBlack'];
    for (const p of fx) {
      if (p.k !== BFX.SMOKE && p.k !== BFX.DUST) continue;
      const a = Math.min(1, p.life / p.max);
      if (p.k === BFX.DUST) {
        const k = 1 - a;
        const r = p.size * (1 - Math.pow(1 - k, 3));
        ctx.globalAlpha = a * (p.c === 0 ? 0.55 : 0.4);
        ctx.drawImage(this.getBlastSprite('dust'), p.x - cam - r, p.y - r * 0.26, r * 2, r * 0.52);
        continue;
      }
      ctx.globalAlpha = Math.min(1, a * 1.4) * 0.8;
      ctx.drawImage(this.getBlastSprite(smokeNames[p.c] ?? 'smokeGray'), p.x - cam - p.size, p.y - p.size, p.size * 2, p.size * 2);
    }
    // 2) burning chunks (dark rock, hot ones glow) with thin smoke trails
    for (const p of fx) {
      if (p.k !== BFX.CHUNK) continue;
      const a = Math.min(1, p.life * 2);
      ctx.globalAlpha = a * 0.45;
      ctx.strokeStyle = '#6b6b6b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - cam, p.y);
      ctx.lineTo(p.x - cam - p.vx * 0.06, p.y - p.vy * 0.06);
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(p.x - cam, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c === 1 ? '#f97316' : '#27272a';
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      if (p.c === 1) {
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(-p.size / 4, -p.size / 6, p.size / 2, p.size / 3);
      }
      ctx.restore();
    }
    // 3) additive light: fireballs, pillars, flashes, rings, sparks, embers
    ctx.globalCompositeOperation = 'lighter';
    for (const p of fx) {
      const a = Math.max(0, Math.min(1, p.life / p.max));
      const sx = p.x - cam;
      switch (p.k) {
        case BFX.FIREBALL: {
          const spr = this.getBlastSprite(p.c === 2 ? 'fireGold' : 'fire');
          ctx.globalAlpha = Math.min(1, a * (p.c === 1 ? 1.0 : 1.35)) * (p.c === 1 ? 0.8 : 1);
          const r = p.size;
          if (p.c === 1) {
            // crimson-orange mushroom cap: wider than tall
            ctx.drawImage(spr, sx - r * 1.25, p.y - r * 0.8, r * 2.5, r * 1.6);
          } else {
            ctx.drawImage(spr, sx - r, p.y - r, r * 2, r * 2);
          }
          break;
        }
        case BFX.PILLAR: {
          const k = 1 - a;
          const h = p.size * (k < 0.25 ? k / 0.25 : 1) * (0.8 + 0.2 * a);
          const w = 44 + 30 * a;
          const spr = this.getBlastSprite('fireGold');
          for (let i = 0; i < 6; i++) {
            const f = i / 6;
            const wob = Math.sin(this.elapsed * 26 + p.rot + i * 1.9) * 9;
            ctx.globalAlpha = a * (1 - f * 0.55);
            const ww = w * (1.25 - f * 0.7);
            ctx.drawImage(spr, sx + wob - ww, p.y - h * f - h * 0.22, ww * 2, h * 0.44);
          }
          break;
        }
        case BFX.FLASH: {
          ctx.globalAlpha = a;
          const r = p.size * (1.2 - a * 0.4);
          ctx.drawImage(this.getBlastSprite('flash'), sx - r, p.y - r, r * 2, r * 2);
          break;
        }
        case BFX.RING:
        case BFX.DISTORT: {
          const k = 1 - a;
          const r = p.size * (1 - Math.pow(1 - k, 3));
          ctx.globalAlpha = a * (p.k === BFX.DISTORT ? 0.5 : 0.65);
          ctx.strokeStyle = p.k === BFX.DISTORT ? '#ffffff' : p.c === 1 ? '#fde68a' : '#e2e8f0';
          ctx.lineWidth = p.k === BFX.DISTORT ? 2 : 5 * a + 1;
          ctx.beginPath();
          ctx.ellipse(sx, p.y, r, r * 0.3, 0, 0, Math.PI * 2);
          ctx.stroke();
          if (p.k === BFX.DISTORT) {
            // refraction shimmer: a second, offset faint ring
            ctx.globalAlpha = a * 0.25;
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.ellipse(sx, p.y - 4, r * 0.94, r * 0.29, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          break;
        }
        case BFX.SPARK: {
          ctx.globalAlpha = a;
          ctx.strokeStyle = '#fdba74';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx, p.y);
          ctx.lineTo(sx - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.stroke();
          break;
        }
        case BFX.EMBER: {
          ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(p.rot * 3));
          ctx.fillStyle = a > 0.5 ? '#fde68a' : '#fb923c';
          ctx.save();
          ctx.translate(sx, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
          ctx.restore();
          break;
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    if (this.screenFlash > 0) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(255, 220, 150, ${((this.screenFlash / 0.12) * 0.35).toFixed(3)})`;
      ctx.fillRect(-60, -this.viewH * 2, this.viewW + 120, this.viewH * 5);
    }
    ctx.restore();
  }

  /** True once the fx_blast_giblets sprites are loaded. */
  /** Shows the GO arrow and starts the repeating GO voice prompt. */
  private startGoPrompt(): void {
    // the final-KO cinematic (slow motion, then the heroes' celebration) plays out first: GO comes after it
    if (this.heroesInCinematic()) {
      this.goPromptDeferred = true;
      return;
    }
    this.goPromptDeferred = false;
    this.goArrowTimer = 3.5;
    const len = this.sound.playGoSpeech();
    this.goPrompt = {
      x: this.player.x,
      camX: this.cameraX,
      stage: this.currentStage,
      phase: this.stage3Phase,
      next: len + 5,
    };
  }

  /** Repeats the GO voice (and re-flashes the arrow) after a 5s break until the player moves on. */
  private updateGoPrompt(dt: number): void {
    const g = this.goPrompt;
    if (!g) return;
    const movedOn =
      Math.abs(this.player.x - g.x) > 160 ||
      this.cameraX - g.camX > 80 ||
      this.currentStage !== g.stage ||
      this.stage3Phase !== g.phase ||
      this.waves.some((w) => w.spawned && !w.cleared) ||
      !!this.bossCutscene ||
      !!this.stageIntroCutscene ||
      !this.running;
    if (movedOn) {
      this.goPrompt = null;
      return;
    }
    if (this.policeSpecial) return; // hold the countdown during a special cinematic
    g.next -= dt / 1.3; // real seconds (simulation runs at 1.3x)
    if (g.next <= 0) {
      this.goArrowTimer = 3.5;
      g.next = this.sound.playGoSpeech() + 5;
    }
  }

  /** Keeps a defeated goon's body on the ground in its knocked-down pose instead of vanishing. */
  /** A falling enemy hits the road. Dead Black Leather / Olive Jacket thugs swap to their flat K.O. body this frame. */
  private enemyLanded(en: Enemy): void {
    en.state = 'down';
    en.stateTimer = en.hp > 0 ? 1.2 : 1.6; // the living lie still ~0.8 s, then take GETUP_TIME to rise
    if (en.hp > 0 && !this.isBossType(en.type) && en.type !== 'monkey') {
      this.sound.playBodyThud();
      const ds = this.getDepthScale(en.z);
      for (let k = 0; k < 3; k++) {
        this.pushBlast({ k: BFX.DUST, x: en.x + (k - 1) * 24 * ds, y: en.z + 1, vx: (k - 1) * 26, life: 0.4 + Math.random() * 0.15, size: (22 + Math.random() * 10) * ds, c: 0 });
      }
    } else if (en.hp > 0) {
      this.sound.playBodyThud();
    }
    if (en.hp <= 0) this.playDeathVoiceFor(en.type);
    // knocked backwards away from the hit: remember which way, so the body lies head-first in that direction
    en.koDir = en.vx > 1 ? 1 : en.vx < -1 ? -1 : ((-en.facing) as 1 | -1);
    if (en.hp <= 0 && (en.type === 'thug1' || en.type === 'thug3')) {
      en.yOffset = 0;
      en.vy = 0;
      this.sound.playBodyThud();
      const ds = this.getDepthScale(en.z);
      for (let k = 0; k < 4; k++) {
        this.pushBlast({ k: BFX.DUST, x: en.x + (k - 1.5) * 26 * ds, y: en.z + 1, vx: (k - 1.5) * 30, life: 0.45 + Math.random() * 0.2, size: (26 + Math.random() * 14) * ds, c: 0 });
      }
    }
  }

  private leaveCorpse(en: Enemy): void {
    if (this.isBossType(en.type) || this.isBhimMounted(en)) return; // bosses / the mounted biker have their own outros
    en.state = 'down';
    en.stateTimer = 0;
    en.vx = 0;
    en.vy = 0;
    en.yOffset = 0;
    en.hitFlash = 0;
    this.corpses.push(en);
    if (this.corpses.length > 48) this.corpses.shift();
  }

  private gibSpritesReady(): boolean {
    const im = this.sprites.get('special/gib_0_0.png');
    return !!im && im.naturalWidth > 0;
  }

  /**
   * Bazooka / Airstrike gore outburst: 6-10 meat chunks, 4-6 bones and 10-15 splatter sprites from the hit entity's
   * body centre, thrown in a wide radial arc biased by the blast force.
   */
  private spawnSpecialGibs(en: Enemy, impactForce: number): void {
    const ds = this.getDepthScale(en.z);
    const cy = en.z - 88 * ds; // body centre
    const rr = (a: number, b: number) => a + Math.random() * (b - a);
    const ri = (a: number, b: number) => Math.floor(rr(a, b + 1));
    const b = this.getWalkableBounds(en.x);
    const push = (kind: 0 | 1 | 2, count: number) => {
      for (let n = 0; n < count; n++) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        const splatter = kind === 2;
        this.specialGibs.push({
          kind,
          f: Math.floor(Math.random() * 6),
          x: en.x + rr(-14, 14) * ds,
          y: cy + rr(-22, 22) * ds,
          z: Math.max(b.minY + 8, Math.min(b.maxY - 6, en.z + rr(-26, 26))),
          vx: dir * rr(120, 320) * (splatter ? 0.8 : 1) + impactForce * 0.4,
          vy: rr(-450, -220) * (splatter ? 0.7 : 1),
          rot: rr(0, Math.PI * 2),
          vr: splatter ? rr(-1.5, 1.5) : rr(-8, 8),
          size: splatter ? rr(28, 52) : kind === 1 ? rr(22, 40) : rr(22, 36),
          maxBounces: Math.random() < 0.5 ? 1 : 2,
          bounces: 0,
          settled: false,
          hold: 0,
          life: splatter ? rr(0.45, 0.85) : 99,
          maxLife: splatter ? 0 : 99,
          trailAcc: 0,
        });
        const g = this.specialGibs[this.specialGibs.length - 1];
        g.maxLife = g.life;
      }
    };
    push(0, ri(6, 10));
    push(1, ri(4, 6));
    push(2, ri(10, 15));
    // Hard cap so stacked airstrikes stay cheap
    if (this.specialGibs.length > 420) this.specialGibs.splice(0, this.specialGibs.length - 420);
  }

  private updateSpecialGibs(dt: number): void {
    const key = `${this.currentStage}:${this.stage3Phase}`;
    if (key !== this.gibSceneKey) {
      // Scene changed (stage or Stage 3 street/elevator/rooftop): clear everything
      this.gibSceneKey = key;
      this.specialGibs = [];
      this.gibTrail = [];
      this.gibSplats = [];
      this.corpses = [];
    }
    const GRAV = 650;
    const damp = Math.pow(0.98, dt * 60);
    for (let i = this.specialGibs.length - 1; i >= 0; i--) {
      const g = this.specialGibs[i];
      if (g.kind === 2) {
        // Splatter sprays: short ballistic burst, then gone
        g.life -= dt;
        g.vy += GRAV * 0.7 * dt;
        g.vx *= damp;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.rot += g.vr * dt;
        if (g.life <= 0 || g.y > g.z + 6) this.specialGibs.splice(i, 1);
        continue;
      }
      if (g.settled) {
        g.hold += dt;
        if (g.hold >= 4.5 + 1.5) this.specialGibs.splice(i, 1);
        continue;
      }
      g.vy += GRAV * dt;
      g.vx *= damp;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.rot += g.vr * dt;
      if (g.kind === 0) {
        // Meat chunks leave a decaying trail of tiny blood flecks
        g.trailAcc += dt;
        if (g.trailAcc >= 0.035) {
          g.trailAcc = 0;
          this.gibTrail.push({ x: g.x, y: g.y, f: Math.random() < 0.5 ? 3 : 4, size: g.size * 0.38, rot: Math.random() * 6.28, life: 0.38, maxLife: 0.38 });
        }
      }
      if (g.y >= g.z && g.vy > 0) {
        g.y = g.z;
        g.bounces++;
        g.vy = -g.vy * 0.25;
        g.vx *= 0.5;
        g.vr *= 0.5;
        if (this.gibSplats.length > 80) this.gibSplats.shift();
        this.gibSplats.push({ x: g.x, z: g.z, rot: Math.random() * 6.28, size: g.size * (0.7 + Math.random() * 0.4) });
        if (g.bounces >= g.maxBounces || Math.abs(g.vy) < 40) {
          g.settled = true;
          g.vx = 0;
          g.vy = 0;
          g.vr = 0;
          g.y = g.z;
        }
      }
    }
    for (let i = this.gibTrail.length - 1; i >= 0; i--) {
      const t = this.gibTrail[i];
      t.life -= dt;
      if (t.life <= 0) this.gibTrail.splice(i, 1);
    }
  }

  private drawGibSprite(kind: number, f: number, x: number, y: number, size: number, rot: number, alpha: number, squashY = 1): void {
    const im = this.sprites.get(`special/gib_${kind}_${f}.png`);
    if (!im || !im.naturalWidth) return;
    const ctx = this.ctx;
    const s = size / Math.max(im.naturalWidth, im.naturalHeight);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (squashY !== 1) ctx.scale(1, squashY);
    ctx.rotate(rot);
    ctx.drawImage(im, (-im.naturalWidth * s) / 2, (-im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
    ctx.restore();
  }

  /** ground = true: road layer (blood splat decals + settled gibs); false: airborne debris, sprays and trails. */
  private drawSpecialGibs(ground: boolean): void {
    if (this.specialGibs.length === 0 && this.gibSplats.length === 0 && this.gibTrail.length === 0) return;
    const cx = this.cameraX;
    const mob = this.isMobilePortrait ? 0.72 : 1;
    if (ground) {
      for (const sp of this.gibSplats) {
        this.drawGibSprite(2, 2, sp.x - cx, sp.z, sp.size * mob * this.getDepthScale(sp.z), sp.rot, 0.82, 0.5);
      }
      for (const g of this.specialGibs) {
        if (!g.settled) continue;
        const a = g.hold < 4.5 ? 1 : Math.max(0, 1 - (g.hold - 4.5) / 1.5);
        this.drawGibSprite(g.kind, g.f, g.x - cx, g.y - g.size * 0.18, g.size * mob * this.getDepthScale(g.z), g.rot, a);
      }
      return;
    }
    for (const t of this.gibTrail) {
      this.drawGibSprite(2, t.f, t.x - cx, t.y, t.size * mob, t.rot, 0.75 * (t.life / t.maxLife));
    }
    for (const g of this.specialGibs) {
      if (g.settled) continue;
      const ds = this.getDepthScale(g.z) * mob;
      if (g.kind === 2) {
        const k = 1 - g.life / g.maxLife;
        this.drawGibSprite(2, g.f, g.x - cx, g.y, g.size * ds * (0.7 + k * 0.6), g.rot, Math.min(1, (g.life / g.maxLife) * 1.6));
      } else {
        this.drawGibSprite(g.kind, g.f, g.x - cx, g.y, g.size * ds, g.rot, 1);
      }
    }
  }

  private applyItemPickup(item: GroundItem, p: Player = this.player): void {
    this.sound.playPickup();
    switch (item.type) {
      case 'momo':
        p.hp = Math.min(p.maxHp, p.hp + 40);
        this.spawnSpark(p.x, p.z - 120, '+40 HP MOMO!', '#4ade80');
        break;
      case 'momo_plate':
        p.hp = Math.min(p.maxHp, p.hp + 80);
        this.spawnSpark(p.x, p.z - 120, '+80 HP MOMO PLATE!', '#4ade80');
        break;
      case 'tea':
        p.hp = Math.min(p.maxHp, p.hp + 100);
        this.spawnSpark(p.x, p.z - 120, '+100 HP CHIYA!', '#38bdf8');
        break;
      case 'tandoori':
        p.hp = Math.min(p.maxHp, p.hp + 150);
        this.spawnSpark(p.x, p.z - 120, '+150 HP TANDOORI!', '#fb923c');
        break;
      case 'rupee':
        p.score += 500;
        this.spawnSpark(p.x, p.z - 120, '+500 RUPEES!', '#facc15');
        break;
      case 'gold':
        p.score += 1000;
        this.spawnSpark(p.x, p.z - 120, '+1000 GOLD!', '#fde047');
        break;
    }
    p.score += 100;
  }

  /** the shared weather is on screen and running (brawler stages and the Stage 2-2 run & gun; not the jets) */
  private weatherAudible(): boolean {
    return this.running && !this.paused && this.weather.preset === 'rain' && (!this.shmup || this.shmup instanceof ContraStage);
  }

  private update(dt: number): void {
    this.sound.setRainAmbience(this.weatherAudible());
    if (this.shmup) {
      this.elapsed += dt;
      if (this.shmup instanceof ContraStage) this.weather.update(dt * 60); // Stage 2-2 shares Stage 2-1's rain / wind / lightning
      this.shmup.update(dt / 1.3);
      return;
    }
    this.elapsed += dt;
    if (this.currentStage === 1 && this.weather.preset !== 'rain' && this.player.x >= STAGE1_STORM_X) this.weather.rollInStorm();
    this.weather.update(dt * 60);
    if (this.currentStage === 1) this.updateNewsHeli(dt);

    if (this.flyCameraMode) {
      let mx = 0;
      let my = 0;
      if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) mx -= 1;
      if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) mx += 1;
      if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) my -= 1;
      if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) my += 1;
      if (this.latestP1Gp) {
        if (mx === 0) mx = this.latestP1Gp.mx;
        if (my === 0) my = this.latestP1Gp.mz;
      }
      const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1900 : 760) / 1.3;
      const stageMax =
        this.currentStage === 5 ? STAGE5_WORLD_MAX : this.currentStage === 4 ? CHITWAN_WORLD_MAX : WORLD_WIDTH;
      this.cameraX = Math.max(-6200, Math.min(stageMax, this.cameraX + mx * speed * dt));
      this.cameraY = Math.max(-7600, Math.min(1200, this.cameraY + my * speed * dt));
      if (this.currentStage === 5) {
        this.stage5World3d?.updateAndRender(dt, this.cameraX, this.cameraY, this.elapsed);
      } else if (this.currentStage === 4) {
        this.chitwan3d?.updateAndRender(this.cameraX, this.cameraY, this.elapsed);
        this.foliage3d.updateAndRender(dt, this.cameraX, false, false);
      } else if (this.currentStage !== 3) {
        this.mountains123?.updateAndRender(this.cameraX, this.cameraY, this.elapsed, this.weather.isLightningActive() ? this.weather.getLightningIntensity() : 0);
        this.foliage3d.updateAndRender(
          dt,
          this.cameraX,
          this.weather.preset === 'rain',
          this.weather.isLightningActive(),
          this.weather.preset
        );
      } else {
        this.mountains123?.updateAndRender(this.cameraX, this.cameraY, this.elapsed, this.weather.isLightningActive() ? this.weather.getLightningIntensity() : 0);
        if (this.stage3Phase === 'street') this.foliage3d.updateAndRender(dt, this.cameraX, this.weather.preset === 'rain', this.weather.isLightningActive(), this.weather.preset);
      }
      return;
    }

    if (this.currentStage === 4) {
      this.chitwan3d?.updateAndRender(this.cameraX, this.cameraY, this.elapsed);
    }
    if (this.currentStage === 5) {
      for (let fi = this.snowFootprints.length - 1; fi >= 0; fi--) {
        this.snowFootprints[fi].life -= dt;
        if (this.snowFootprints[fi].life <= 0) {
          this.snowFootprints.splice(fi, 1);
        }
      }
      const addFootprint = (fx: number, fz: number, fFacing: 1 | -1) => {
        if (this.snowFootprints.length >= 90) return;
        const last = this.snowFootprints[this.snowFootprints.length - 1];
        if (!last || Math.hypot(last.x - fx, last.z - fz) > 26) {
          this.snowFootprints.push({ x: fx, z: fz, facing: fFacing, life: 4.5, maxLife: 4.5 });
        }
      };
      for (const entry of this.getAllPlayerEntries()) {
        if (entry.p.lives > 0 && entry.p.yOffset === 0 && entry.p.state === 'walk') {
          addFootprint(entry.p.x, entry.p.z, entry.p.facing);
        }
      }
      for (const en of this.enemies) {
        if (en.hp > 0 && en.yOffset === 0 && en.state === 'walk') {
          addFootprint(en.x, en.z, en.facing);
        }
      }
      this.stage5World3d?.updateAndRender(dt, this.cameraX, this.cameraY, this.elapsed);
    }
    if (this.groundShakeTimer > 0) {
      this.groundShakeTimer = Math.max(0, this.groundShakeTimer - dt);
      this.screenShake = 11;
    } else if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 28);
    }
    if (this.goArrowTimer > 0) this.goArrowTimer = Math.max(0, this.goArrowTimer - dt);
    if (this.goPromptDeferred && !this.heroesInCinematic()) this.startGoPrompt();
    this.updateGoPrompt(dt);
    if (this.bossBannerTimer > 0) this.bossBannerTimer = Math.max(0, this.bossBannerTimer - dt);
    if (this.fightBannerTimer > 0) this.fightBannerTimer = Math.max(0, this.fightBannerTimer - dt);
    if (this.heroThankTimer > 0) this.heroThankTimer = Math.max(0, this.heroThankTimer - dt);
    if (this.heroSurprisedTimer > 0) this.heroSurprisedTimer = Math.max(0, this.heroSurprisedTimer - dt);
    if (this.noBackupBannerTimer > 0) this.noBackupBannerTimer = Math.max(0, this.noBackupBannerTimer - dt);

    if (this.broccoliEpilogueTimer > 0) {
      this.broccoliEpilogueTimer += dt / 1.3;
      if (this.broccoliEpilogueTimer >= 15.0) {
        this.broccoliEpilogueTimer = 0;
        this.winStage();
      }
      return;
    }

    if (this.epilogueTimer > 0) {
      this.epilogueTimer += dt / 1.3; // 15 real-time seconds epilogue
      if (this.epilogueTimer >= 15.0) {
        this.epilogueTimer = 0;
        this.finishChitwanStage();
      }
      return;
    }

    if (this.stage5EndingVideo) return;

    if (this.stage5EndingTimer > 0) {
      this.stage5EndingTimer += dt;
      if (this.stage5EndingTimer >= 10.5) {
        this.stage5EndingTimer = 0;
        this.stage5CavePhase = 'chasm_drop';
        this.stage5ChasmDropTimer = 0.001;
        this.screenShake = 14;
        this.sound.playSlam();
      }
      return;
    }

    if (this.stage5ChasmDropTimer > 0) {
      const prevT = this.stage5ChasmDropTimer;
      this.stage5ChasmDropTimer += dt;
      const t = this.stage5ChasmDropTimer;
      const arenaCenterX = this.cameraX + this.viewW * 0.5;
      const chasmZ = this.laneTop + 118;

      if (t < 1.95) {
        // Phase 1 (0.0s - 0.4s): Rumble & Crack
        let chasmScale = 0.05;
        if (t < 0.4) {
          this.screenShake = 10 + Math.sin(t * 45) * 3;
        } else if (t < 1.0) {
          // Phase 2 (0.4s - 1.0s): Ease-out chasm expansion + snow/ice debris burst
          const expP = (t - 0.4) / 0.6;
          chasmScale = 0.05 + 0.95 * (1 - Math.pow(1 - expP, 3));
        } else {
          chasmScale = 1.0;
        }

        if (prevT < 0.4 && t >= 0.4) {
          this.screenShake = 16;
          this.sound.playSlam();
          this.chasmParticles = [];
          for (let i = 0; i < 22; i++) {
            const ang = (i / 22) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
            const spd = 95 + Math.random() * 195;
            this.chasmParticles.push({
              x: this.viewW * 0.5 + Math.cos(ang) * (24 + Math.random() * 65),
              y: chasmZ + Math.sin(ang) * 14,
              vx: Math.cos(ang) * spd,
              vy: -230 - Math.random() * 260,
              size: 5 + Math.random() * 8,
              isMist: false,
              life: 0,
              maxLife: 1.15,
            });
          }
          for (let m = 0; m < 8; m++) {
            this.chasmParticles.push({
              x: this.viewW * 0.5 + (Math.random() - 0.5) * 150,
              y: chasmZ + (Math.random() - 0.5) * 26,
              vx: (Math.random() - 0.5) * 24,
              vy: -42 - Math.random() * 38,
              size: 28 + Math.random() * 26,
              isMist: true,
              life: 0,
              maxLife: 1.55,
            });
          }
        }

        for (let i = this.chasmParticles.length - 1; i >= 0; i--) {
          const pt = this.chasmParticles[i];
          pt.life += dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          if (!pt.isMist) pt.vy += 880 * dt;
          if (pt.life >= pt.maxLife) this.chasmParticles.splice(i, 1);
        }

        this.stage5World3d?.showChasmOpening(arenaCenterX, chasmZ, chasmScale);

        // Phase 3 (1.0s - 1.95s): Players leap & arc directly into the dark center of the chasm
        if (t >= 1.0) {
          const jumpP = Math.min(1, (t - 1.0) / 0.95);
          for (const entry of this.getAllPlayerEntries()) {
            entry.p.x += (arenaCenterX - entry.p.x) * Math.min(1, dt * 5.2);
            entry.p.z += (chasmZ - 4 - entry.p.z) * Math.min(1, dt * 5.2);
            entry.p.state = 'idle';
            if (jumpP < 0.45) {
              entry.p.yOffset = -Math.sin((jumpP / 0.45) * Math.PI) * 115;
            } else {
              const fallP = (jumpP - 0.45) / 0.55;
              entry.p.yOffset = fallP * 185;
            }
          }
        }
      }

      if (prevT < 1.95 && t >= 1.95) {
        this.stage5World3d?.hideChasmOpening();
        this.stage5World3d?.enterIcyCave(arenaCenterX);
        this.chasmParticles = [];
        this.sound.playBroccoliBossMusic(); // True Final Stage boss: Broccoli in the icy cave
        const bx = this.cameraX + this.viewW * 0.72;
        const bz = this.laneTop + 115;
        const broccoli = this.createEnemy('broccoli', bx, bz);
        broccoli.facing = -1;
        this.enemies.push(broccoli);
        this.screenShake = 10;
        this.sound.playGoChime();
      }

      if (t >= 1.95) {
        const dropNorm = Math.min(1, (t - 1.95) / 0.8);
        for (const entry of this.getAllPlayerEntries()) {
          entry.p.x += (this.cameraX + this.viewW * 0.28 - entry.p.x) * Math.min(1, dt * 4.5);
          entry.p.state = 'idle';
          entry.p.yOffset = -320 * (1 - dropNorm * dropNorm);
        }
      }

      this.stage5World3d?.updateAndRender(dt, this.cameraX, this.cameraY, this.elapsed);
      if (t >= 2.75) {
        this.stage5ChasmDropTimer = 0;
        this.stage5CavePhase = 'cave_fight';
        this.placeCaveSnowmen();
        for (const entry of this.getAllPlayerEntries()) {
          entry.p.yOffset = 0;
          entry.p.vy = 0;
          entry.p.state = 'idle';
          entry.p.facing = 1;
        }
        this.bossCutscene = { mode: 'intro', step: 0, animTime: 0, popTime: 0 };
      }
      return;
    }

    if (this.stageIntroCutscene) {
      this.stageIntroCutscene.timer += dt;
      const sic = this.stageIntroCutscene;
      if (!sic.touchFx && sic.timer >= BeatEmUpEngine.LAND_T1) {
        // main gear kiss: tire chirp + reverse thrust roar
        sic.touchFx = true;
        this.sound.playTireChirp();
        this.sound.playReverseThrust(sic.airline === 'nepal_airlines_a350' ? 2.3 : 1.9);
      }
      if (this.stageIntroCutscene.timer >= this.stageIntroCutscene.duration) {
        this.stageIntroCutscene = null;
      }
      return;
    }

    if (this.p1TargetEnemy) {
      this.p1TargetEnemy.timer -= dt;
      if (this.p1TargetEnemy.timer <= 0) this.p1TargetEnemy = null;
    }
    if (this.p2TargetEnemy) {
      this.p2TargetEnemy.timer -= dt;
      if (this.p2TargetEnemy.timer <= 0) this.p2TargetEnemy = null;
    }

    if (this.bossCutscene) {
      this.bossCutscene.animTime += dt;
      this.bossCutscene.popTime += dt;
      if (this.cutsceneActor) this.cutsceneActor.animTime += dt;
      if (this.currentStage === 5) this.updateCrystalDragon(dt); // keeps circling the backdrop during the boss intro talk
      // Khainee & Surtee wait at their master's sides during his talk, and stare the heroes down during the last one
      if (this.bossCrocs.active && (this.bossCutscene.mode === 'intro' || this.bossCutscene.mode === 'outro')) this.bossCrocs.update(dt);
      return;
    }

    if (this.bossExit) {
      const be = this.bossExit;
      const actor = this.cutsceneActor;
      be.timer += dt;
      if (this.bossCrocs.active) this.bossCrocs.update(dt); // ...and follow their master out
      this.updateSparksAndItems(dt);
      if (!actor) {
        this.bossExit = null;
        be.onDone();
        return;
      }
      actor.animTime += dt * (be.phase === 'run' ? be.animRate : 1);
      if (be.phase === 'getup') {
        actor.state = be.timer < be.getupDur * 0.35 ? 'down' : 'hurt';
        if (be.timer >= be.getupDur) {
          be.phase = 'run';
          actor.state = 'walk';
          actor.animTime = 0;
        }
      } else {
        actor.state = 'walk';
        actor.facing = 1;
        actor.x += be.speed * dt;
        const eb = this.getWalkableBounds(actor.x);
        actor.z = Math.max(eb.minY + 12, Math.min(eb.maxY - 10, actor.z));
        if (actor.x > this.cameraX + this.viewW + 150) {
          this.bossExit = null;
          this.cutsceneActor = null;
          be.onDone();
        }
      }
      return;
    }

    if (this.dragon?.phase === 'farewell') {
      this.updateDragonFarewell(dt);
      this.updateSparksAndItems(dt);
      if (this.cutsceneActor) this.cutsceneActor.animTime += dt;
      return;
    }

    if (this.bossOutroDelayTimer > 0) {
      this.bossOutroDelayTimer = Math.max(0, this.bossOutroDelayTimer - dt);
      if (this.bossOutroDelayTimer === 0) {
        const activeWave = this.waves.find((w) => w.spawned && !w.cleared && w.isBoss);
        const isMiniQuesadilla = this.currentStage === 5 && activeWave?.bossKind === 'mini';
        if (activeWave && !isMiniQuesadilla) activeWave.cleared = true;
        if (this.currentStage === 5) {
          for (const entry of this.getAllPlayerEntries()) {
            if (entry.p.state === 'victory') entry.p.state = 'idle';
          }
          if (isMiniQuesadilla) {
            const unlockAndContinue = () => {
              if (activeWave) activeWave.cleared = true;
              this.startGoPrompt();
              this.sound.startMusic(5);
            };
            const q = this.enemies.find((e) => e.type === 'quesadilla1');
            this.enemies = [];
            if (q) {
              // Defeat line first (he stays down), then he wakes up and sprints off right; camera stays locked until gone
              q.state = 'down';
              q.animTime = 0;
              q.yOffset = 0;
              q.vy = 0;
              q.vx = 0;
              q.hitFlash = 0;
              this.cutsceneActor = q;
              // once he is gone, the heroes salute the fallen Nepal Police crew before moving on
              this.pendingMiniExitDone = () => {
                if (this.policeAlly && (this.policeAlly.phase === 'wreck' || this.policeAlly.phase === 'launched')) {
                  this.pendingPoliceThanksDone = unlockAndContinue;
                  this.bossCutscene = { mode: 'policeThanks', step: 0, animTime: 0, popTime: 0 };
                } else {
                  unlockAndContinue();
                }
              };
              this.bossCutscene = { mode: 'miniOutro', step: 0, animTime: 0, popTime: 0 };
            } else {
              unlockAndContinue();
            }
          } else {
            const q2 = this.stage5CavePhase === 'outdoor' ? this.enemies.find((e) => e.type === 'quesadilla2') : undefined;
            this.bossOutroPendingPos = q2 ? null : this.bossOutroPendingPos;
            if (q2) {
              // Two-Headed Quesadilla stays down (as himself) through Crystalwing's farewell and his confession,
              // then gets up and sprints off right before the cliff-leap ending
              q2.state = 'down';
              q2.animTime = 0;
              q2.yOffset = 0;
              q2.vy = 0;
              q2.vx = 0;
              q2.hitFlash = 0;
              this.cutsceneActor = q2;
              this.bossOutroPos = null;
            } else {
              this.bossOutroPos =
                this.bossOutroPendingPos ?? { x: this.cameraX + this.viewW * 0.68, z: this.laneTop + 125, facing: -1 };
              this.bossOutroPos.x = this.clampCutsceneX(this.bossOutroPos.x);
              this.bossOutroPendingPos = null;
            }
            this.enemies = [];
            const confess = () => {
              this.bossCutscene = { mode: 'outro', step: 0, animTime: 0, popTime: 0 };
            };
            if (q2 && this.dragon) this.startDragonFarewell(confess);
            else confess();
          }
          return;
        }
        this.bossOutroPos =
          this.bossOutroPendingPos ?? { x: this.cameraX + this.viewW * 0.68, z: this.laneTop + 125, facing: -1 };
        this.bossOutroPos.x = this.clampCutsceneX(this.bossOutroPos.x);
        this.bossOutroPendingPos = null;
        if (this.currentStage === 4) {
          // Mahanayak stands (brushing himself off) through his outro, then walks off right — no alien sequence
          const pos = this.bossOutroPos;
          const r = this.enemies.find((e) => e.type === 'mahanayak') ?? this.createEnemy('mahanayak', pos.x, pos.z);
          r.state = 'idle';
          r.animTime = 0;
          r.yOffset = 0;
          r.vy = 0;
          r.vx = 0;
          r.hitFlash = 0;
          r.facing = this.player.x >= r.x ? 1 : -1;
          this.cutsceneActor = r;
          this.bossOutroPos = null;
        }
        this.enemies = [];
        this.bossCutscene = { mode: 'outro', step: 0, animTime: 0, popTime: 0 };
        return;
      }
    }

    if (this.bossTransform) {
      const bt = this.bossTransform;
      bt.timer += dt;
      bt.sparkAcc += dt;
      if (bt.sparkAcc >= 0.14) {
        bt.sparkAcc = 0;
        const ox = (Math.random() - 0.5) * 90;
        const oy = -18 - Math.random() * 28;
        this.spawnSpark(
          bt.x + ox,
          bt.z + oy,
          bt.timer < 1.5 ? '*MORPH*' : '*GLORP*',
          Math.random() < 0.5 ? '#4ade80' : '#c084fc'
        );
      }
      this.updateSparksAndItems(dt);
      if (bt.timer >= bt.duration) {
        this.bossDeadAlienPos = { x: this.clampCutsceneX(bt.x), z: bt.z, facing: bt.facing, lingerTimer: 1.0 };
        this.bossTransform = null;
        this.bossOutroPos = null;
      }
      return;
    }

    if (this.caveExtraction) {
      this.updateCaveExtraction(dt);
      return;
    }

    if (this.ufoAbduction) {
      const ua = this.ufoAbduction;
      const prevT = ua.timer;
      ua.timer += dt;
      // the alien speaks the moment its tractor beam grabs the body (same beamStart as drawUfoAbduction)
      const beamStartT = this.currentStage === 1 ? 4.1 : 1.3;
      if (prevT < beamStartT && ua.timer >= beamStartT) this.sound.playVoiceClip(ALIEN_EXTRACT_VOICE, 2.2);
      this.updateSparksAndItems(dt);

      if (this.currentStage === 1) {
        const live3d = heliModelReady() && this.newsHeli.init; // the 3D chopper runs its own strike / crash FX
        if (!ua.bumpTriggered && ua.timer >= (live3d ? 0.8 : 1.0)) {
          ua.bumpTriggered = true;
          this.screenShake = Math.max(this.screenShake, live3d ? 8 : 10);
          this.sound.playSlam();
          if (!live3d) this.spawnSpark(ua.heliX + this.cameraX, ua.heliY, 'CLANG!', '#facc15');
        }
        if (!ua.blastTriggered && ua.timer >= 2.85) {
          ua.blastTriggered = true;
          if (!live3d) {
            this.screenShake = 14;
            this.sound.playSlam();
            this.sound.playKO();
          }
        }
        if (prevT < 7.8 && ua.timer >= 7.8) {
          this.heroSurprisedTimer = 4.0;
          this.spawnSpark(this.player.x, this.player.z - 150, 'WHOA!!', '#38bdf8');
          this.sound.playGoChime();
        }
        if (ua.timer >= 11.8) {
          this.ufoAbduction = null;
          this.heroSurprisedTimer = 0;
          this.fightBannerTimer = 0;
          this.tellStory('1-2', () => this.startShmupStage());
          return;
        }
      } else if (this.currentStage === 5) {
        this.stage5World3d?.updateAndRender(dt, this.cameraX, this.cameraY, this.elapsed);
        if (prevT < 4.5 && ua.timer >= 4.5) {
          this.heroSurprisedTimer = 4.0;
          this.spawnSpark(this.player.x, this.player.z - 150, 'WHOA!!', '#38bdf8');
          this.sound.playGoChime();
        }
        if (ua.timer >= 6.4) {
          this.ufoAbduction = null;
          this.heroSurprisedTimer = 0;
          this.fightBannerTimer = 0;
          this.tellStory('ending', () => this.playFarewellVideo());
        }
      } else {
        if (prevT < 5.0 && ua.timer >= 5.0) {
          this.heroSurprisedTimer = 4.0;
          this.spawnSpark(this.player.x, this.player.z - 150, 'WHOA!!', '#38bdf8');
          this.sound.playGoChime();
        }
        if (ua.timer >= 9.0) {
          this.ufoAbduction = null;
          this.heroSurprisedTimer = 0;
          this.fightBannerTimer = 0;
          if (this.currentStage < 4) {
            this.stageTransitionTimer = BeatEmUpEngine.STAGE_CLEAR_BANNER_DUR;
            this.sound.playStageClear();
            this.playStageClearVoice();
            void document.fonts?.load('48px "Bangers"').catch(() => undefined); // (the banner's comic lettering)
            for (const { p } of this.getAllPlayerEntries()) {
              if (p.lives <= 0) continue;
              p.state = 'victory'; // the heroes celebrate under the see-through banner
              p.animTime = 0;
              p.vx = 0;
              p.yOffset = 0;
            }
          } else {
            this.winStage();
          }
        }
      }
      return;
    }

    if (this.stageTransitionTimer > 0) {
      this.stageTransitionTimer = Math.max(0, this.stageTransitionTimer - dt);
      for (const { p } of this.getAllPlayerEntries()) if (p.state === 'victory') p.animTime += dt;
      if (this.stageTransitionTimer === 0) {
        if (this.currentStage === 3) {
          // Stage 3 (Ciya Cafe) -> the Stage 3-1 Terai sky pursuit -> Stage 4 (Chitwan)
          this.tellStory('3-2', () => this.startShmupStage('3-1'));
          return;
        }
        if (this.currentStage === 2) {
          // Stage 2 (Pokhara) -> the Stage 2-2 Phewa Jurassic run & gun on foot -> Stage 3 (Ciya Cafe)
          this.tellStory('2-2', () => this.startShmupStage('2-2'));
          return;
        }
        const nextStage: 1 | 2 | 3 | 4 = this.currentStage === 1 ? 2 : 4;
        this.startNewGame(140, PLAYER_MAX_HP, this.player.lives, this.player.score, this.sessionId, nextStage, this.selectedFighter);
      }
      return;
    }

    if (this.bossDeadAlienPos) {
      this.updateSparksAndItems(dt);
      if (this.bossDeadAlienPos.lingerTimer > 0) {
        this.bossDeadAlienPos.lingerTimer -= dt;
        if (this.bossDeadAlienPos.lingerTimer <= 0) {
          const dead = this.bossDeadAlienPos;
          this.bossDeadAlienPos = null;
          dead.x = this.clampCutsceneX(dead.x);
          const compact = this.isMobilePortrait;
          const localTargetX = dead.x - this.cameraX;
          const clampedX = Math.max(
            105,
            Math.min(this.viewW - 105, localTargetX + Math.sin(this.elapsed * 1.15) * (compact ? 42 : 70))
          );
          const initHy = (compact ? 215 : 138) + Math.sin(this.elapsed * 2.8) * 9;
          const nh = this.newsHeli;
          const live = this.currentStage === 1 && heliModelReady() && nh.init ? this.newsHeliScreen(nh.x, nh.alt, nh.z) : null;
          this.ufoAbduction = {
            x: dead.x,
            z: dead.z,
            facing: dead.facing,
            timer: 0,
            heliX: live ? live.sx : clampedX,
            heliY: live ? live.sy : initHy,
            bumpTriggered: false,
            blastTriggered: false,
          };
        }
      }
      return;
    }

    if (this.policeSpecial) {
      this.updatePoliceSpecial(dt);
      // Ground impact sound loops from the first impact until the bombardment completes:
      // Level 3 = jet missile impacts, Levels 1 & 2 = ground explosion
      const lps = this.policeSpecial as { variant?: number; bombardTriggered: boolean } | null;
      if (lps?.bombardTriggered) {
        if (lps.variant === 3) this.sound.startSpecialImpactLoop('/audio/special_jet_impact.mp3');
        else this.sound.startGroundBlastBarrage(); // Levels 1 & 2: overlapping explosions
      }
      else if (!lps) this.sound.stopSpecialImpactLoop();
      this.updateBlastFx(dt);
      this.updateSpecialGibs(dt);
      this.updateSparksAndItems(dt);
      if ((this.currentStage !== 3 || this.stage3Phase === 'street') && !this.epilogueTimer) {
        this.foliage3d.updateAndRender(
          dt,
          this.cameraX,
          this.weather.preset === 'rain',
          this.weather.isLightningActive(),
          this.weather.preset
        );
      }
      return;
    }

    this.sound.stopSpecialImpactLoop();
    this.updateWreckedCarSmoke(dt);
    this.updateBlastFx(dt);
    this.updateSpecialGibs(dt);
    if (this.currentStage === 4) this.updateBoaCrossing(dt);
    if (this.boa.active) {
      // frozen with fear: no input, everyone stands still and watches the snake
      for (const e of this.getAllPlayerEntries()) {
        const p = e.p;
        if (p.lives <= 0) continue;
        if (p.yOffset < 0 || p.vy !== 0) {
          p.vy += GRAVITY * dt;
          p.yOffset = Math.min(0, p.yOffset + p.vy * dt);
          if (p.yOffset >= 0) p.vy = 0;
        }
        p.state = this.boa.isMoving(p) ? 'walk' : 'idle'; // (backing off to a safe spot by the bank)
        p.vx = 0;
        p.vz = 0;
        p.animTime += dt;
        if (this.boa.phase === 'swim') p.facing = this.boa.headX >= p.x ? 1 : -1;
        else p.facing = 1; // (the noise comes from the right)
      }
    } else {
      if (this.player.lives > 0) this.updatePlayer(dt, this.player, false, this.latestP1Gp);
      for (const slot of this.extraPlayers) {
        if (slot.player.lives > 0) this.updatePlayer(dt, slot.player, true, slot.latestGp, slot);
      }
    }
    if (this.soccerBalls.length > 0) this.updateSoccerBalls(dt);
    if (this.currentStage !== 3 && !this.epilogueTimer) {
      this.updateStreetTrash(dt);
    }

    // (Vickey no longer shouts voice lines during his fight)
    if (this.currentStage === 3) {
      this.updateStage3ElevatorFlow(dt);
    }
    if (this.currentStage === 4) {
      this.updateRhinos(dt);
      this.updateChickens(dt);
      if (!this.bossIntroPending) {
        // (his 2D pets wait for the talk to end, too)
        if (this.wildCrocs.failed) this.updateRiverCrocs(dt);
        else this.wildCrocs.update(dt);
      }
      if (this.bossCrocs.active) this.bossCrocs.update(dt);
      this.updateWaterEffects(dt);
    }
    if (this.currentStage === 5) {
      this.updateCrystalDragon(dt);
      this.updateFinaleChants(dt);
    }
    this.updateKtmHazard(dt);
    this.updateWavesAndCamera();
    this.rescaleBossHpForPlayers();
    this.updateEnemies(dt);
    if (this.currentStage === 4 || this.currentStage === 5 || this.wildlife.active) this.wildlife.update(dt, this.wildZone());
    if (this.pets.active) this.pets.update(dt);
    if (this.bearCages.active) this.bearCages.update(dt);
    if (!this.epilogueTimer) {
      this.birds.update(dt);
      this.fish.update(dt);
      if (this.currentStage === 4) this.creatures.update(dt);
    }
    if (this.pets.active || this.wildlife.active) {
      this.animalReact.update(dt, this.enemies, (e) => this.isBossType(e.type), [...this.pets.targets(), ...(this.wildlife.active ? this.wildlife.targets() : [])]);
    }
    this.updateGunnerSystem(dt);
    if (this.currentStage === 4) this.updateStalker(dt);
    if (this.currentStage === 1 || this.currentStage === 2) this.updateMachineSystem(dt);
    if (this.currentStage === 5) this.updatePoliceAlly(dt);
    this.updateCaveDuo(dt);
    this.clampStage3Enemies();
    this.updateSparksAndItems(dt);
    if ((this.currentStage !== 3 || this.stage3Phase === 'street') && !this.epilogueTimer) {
      this.foliage3d.updateAndRender(
        dt,
        this.cameraX,
        this.weather.preset === 'rain',
        this.weather.isLightningActive(),
        this.weather.preset
      );
    }
    if (this.currentStage === 1 || this.currentStage === 2 || this.currentStage === 3) {
      this.mountains123?.updateAndRender(this.cameraX, this.cameraY, this.elapsed, this.weather.isLightningActive() ? this.weather.getLightningIntensity() : 0);
    }

    if (this.enemies.some((e) => e.type === 'vickey')) {
      if (this.currentStage === 1) {
        if (this.newsHeliSpeech.showTimer > 0) {
          this.newsHeliSpeech.showTimer = Math.max(0, this.newsHeliSpeech.showTimer - dt);
          if (this.newsHeliSpeech.showTimer === 0) {
            this.newsHeliSpeech.hideTimer = 1.25;
          }
        } else if (this.newsHeliSpeech.hideTimer > 0) {
          this.newsHeliSpeech.hideTimer = Math.max(0, this.newsHeliSpeech.hideTimer - dt);
          if (this.newsHeliSpeech.hideTimer === 0) {
            let next = Math.floor(Math.random() * NEWS_HELI_LINES.length);
            if (next === this.newsHeliSpeech.lineIdx) next = (next + 1) % NEWS_HELI_LINES.length;
            this.newsHeliSpeech.lineIdx = next;
            this.newsHeliSpeech.showTimer = 3.5;
          }
        }
      } else if (this.currentStage === 2) {
        // Stage 2: Background Tank fires at boss every 10 seconds + random Nepal Police speech
        if (this.tankState.speechShow > 0) {
          this.tankState.speechShow = Math.max(0, this.tankState.speechShow - dt);
          if (this.tankState.speechShow === 0) this.tankState.speechHide = 1.4;
        } else if (this.tankState.speechHide > 0) {
          this.tankState.speechHide = Math.max(0, this.tankState.speechHide - dt);
          if (this.tankState.speechHide === 0) {
            let next = Math.floor(Math.random() * TANK_POLICE_LINES.length);
            if (next === this.tankState.speechIdx) next = (next + 1) % TANK_POLICE_LINES.length;
            this.tankState.speechIdx = next;
            this.tankState.speechShow = 3.6;
          }
        }
        const boss = this.enemies.find((e) => e.type === 'vickey' && e.hp > 0);
        const tankCenterX = pokharaTankX(this.viewW);
        if (boss) {
          this.tankState.facing = boss.x >= tankCenterX ? 1 : -1;
        }
        if (this.cameraX >= 7250) this.updatePokharaTankAim(dt); // 3D turret + barrel track the live boss
        if (this.tankState.muzzleFlash > 0) {
          this.tankState.muzzleFlash = Math.max(0, this.tankState.muzzleFlash - dt * 2.5);
        }
        if (this.tankState.smokeTimer > 0) {
          this.tankState.smokeTimer = Math.max(0, this.tankState.smokeTimer - dt);
        }
        if (this.tankState.shell) {
          const sh = this.tankState.shell;
          sh.t += dt;
          if (sh.t >= sh.dur) {
            this.tankState.shell = null;
            if (boss && boss.hp > 0) {
              const tankDmg = 22;
              boss.hp = Math.max(1, boss.hp - tankDmg);
              boss.hitFlash = 0.22;
              this.screenShake = Math.max(this.screenShake, 7);
              this.sound.playSlam();
              this.spawnSpark(boss.x, boss.z - 95, `KABOOM! -${tankDmg}`, '#facc15');
            }
          }
        } else if (boss && !this.policeSpecial) {
          this.tankState.fireTimer -= dt;
          if (this.tankState.fireTimer <= 0) {
            this.tankState.fireTimer = 10.0;
            this.tankState.muzzleFlash = 1.0;
            this.tankState.smokeTimer = 1.6;
            this.sound.playCannonFire();
            const m3 = this.pokharaTankMuzzle;
            const tankBarrelWorldX = m3 ? m3.x : tankCenterX + this.tankState.facing * 106;
            const tankBarrelWorldY = m3 ? m3.y : this.laneTop - 16 - 64;
            this.tankState.shell = {
              sx: tankBarrelWorldX,
              sy: tankBarrelWorldY,
              tx: boss.x,
              ty: boss.z - 65,
              t: 0,
              dur: 0.42,
            };
          }
        }
      }
    }
  }

  private updatePoliceSpecial(dt: number): void {
    const ps = this.policeSpecial;
    if (!ps) return;
    ps.timer += dt;
    const t = ps.timer;

    // Update explosion fireballs
    for (let i = ps.explosions.length - 1; i >= 0; i--) {
      ps.explosions[i].life -= dt;
      if (ps.explosions[i].life <= 0) ps.explosions.splice(i, 1);
    }
    if (ps.pillars) {
      for (let i = ps.pillars.length - 1; i >= 0; i--) {
        ps.pillars[i].life -= dt;
        if (ps.pillars[i].life <= 0) ps.pillars.splice(i, 1);
      }
    }

    if (ps.isStage3Upper) {
      this.updateStage3UpperPoliceSpecial(dt);
      return;
    }

    // Phase 1 (0.0s .. 4.0s): Camera scrolls left for 4 full seconds until complete stop
    if (t < 4.0) {
      const k = Math.min(1, t / 4.0);
      const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.cameraX = ps.savedCamX + (ps.leftCamX - ps.savedCamX) * ease;
      if (ps.isStage4Final) {
        this.cameraY = this.getWalkableBounds(this.cameraX).minY - this.laneTop;
      }
      return;
    }

    // Level 3 only (4.0s .. 5.0s): one more camera move - tilt up into the sky where the jet flies.
    // Everything after this point runs on the Level 1 timeline shifted by this extra second.
    const variant = ps.variant ?? 1;
    const D = variant === 3 ? 1.0 : 0;
    if (variant === 3 && t < 4.0 + D) {
      this.cameraX = ps.leftCamX;
      if (ps.isStage4Final) this.cameraY = 0;
      const k = Math.min(1, (t - 4.0) / D);
      ps.skyLift = (ps.skyLiftMax ?? 0) * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
      return;
    }
    const tt = t - D;
    const once = (key: string) => {
      if (!ps.sfx) ps.sfx = new Set();
      if (ps.sfx.has(key)) return false;
      ps.sfx.add(key);
      return true;
    };

    // Phase 2 (4.0s .. 5.2s): Smooth roll-in until the vehicle reaches center of screen (jet: sky entry)
    const centerTruckX = ps.leftCamX + this.viewW / 2;
    if (tt < 5.2) {
      this.cameraX = ps.leftCamX;
      if (ps.isStage4Final) this.cameraY = 0;
      if (!ps.enginePlayed) {
        ps.enginePlayed = true;
        if (variant === 3) this.sound.playJetArrive();
        else if (variant === 2) this.sound.playSedanArrive();
        else this.sound.playPoliceEngine(1.0);
      }
      if (tt >= 5.12 && !ps.brakePlayed) {
        ps.brakePlayed = true;
        if (variant !== 3) this.sound.playTireScreech();
      }
      const pRoll = (tt - 4.0) / 1.2;
      const easeOut = 1 - Math.pow(1 - pRoll, 3);
      ps.truckX = (ps.leftCamX - 380) + (centerTruckX - (ps.leftCamX - 380)) * easeOut;
      return;
    }

    ps.truckX = centerTruckX;
    if (variant === 1) {
      // 3-round rifle burst once the officer has the rifle up; the truck then stays parked (like Level 2)
      for (const [k, at] of [['r1', 5.75], ['r2', 5.82], ['r3', 5.89]] as const) {
        if (tt >= at && once(k)) this.sound.playRifleShot();
      }
    }

    // Phase 3 (5.2s .. 10.05s): crew / pilot sequence, ammo fired at 6.45s and held on screen
    if (tt < 10.05) {
      this.cameraX = ps.leftCamX;
      if (ps.isStage4Final) this.cameraY = 0;
      if (variant === 3 && tt >= 5.5 && once('lock')) this.sound.playLockOn();
      if (tt >= 6.45 && tt - dt < 6.45) {
        if (variant === 1) {
          this.sound.playSedanMissileFire(); // same launch sound as Level 2
          this.screenShake = 12;
        } else if (variant === 2) {
          this.sound.playSedanMissileFire();
          this.screenShake = 9;
        } else {
          this.sound.playJetMissileFire();
          this.screenShake = 8;
        }
      }
      if (variant === 3 && tt >= 9.05 && once('climb')) this.sound.playJetRoar(1.8);
      return;
    }

    // Phase 4 (10.05s .. 14.05s): Camera strictly follows the ammo!
    if (!ps.missileSoundPlayed) {
      ps.missileSoundPlayed = true;
      this.sound.playMissileIncoming(4.0);
    }

    const kBack = Math.min(1, (tt - 10.05) / 4.0);
    if (variant === 3) {
      // tilt back down to the street while following the missiles
      const kd = kBack < 0.5 ? 2 * kBack * kBack : 1 - Math.pow(-2 * kBack + 2, 2) / 2;
      ps.skyLift = (ps.skyLiftMax ?? 0) * (1 - kd);
    }
    const rocketStartX = ps.leftCamX + this.viewW * 0.72;
    const rocketEndX = ps.savedCamX + this.viewW * 0.55;
    const rocketWorldX = rocketStartX + (rocketEndX - rocketStartX) * kBack;
    this.cameraX = Math.max(ps.leftCamX, Math.min(ps.savedCamX, rocketWorldX - this.viewW * 0.45));
    if (ps.isStage4Final) {
      this.cameraY = this.getWalkableBounds(this.cameraX).minY - this.laneTop;
    }

    // Phase 5 (14.05s .. 17.05s): 3 full seconds of continuous ground bombardment + flying meat & blood!
    if (tt >= 14.05) {
      ps.skyLift = 0;
      if (ps.isStage4Final) {
        this.cameraX = ps.savedCamX;
        this.cameraY = this.getWalkableBounds(ps.savedCamX).minY - this.laneTop;
      }
      ps.bombardSpawnAcc += dt;
      if (variant === 2) {
        // Level 2: HE warhead blasts rippling outward from the rocket's impact point, wave after wave
        if (ps.bombardSpawnAcc >= 0.16 && tt < 16.9) {
          ps.bombardSpawnAcc = 0;
          ps.chainStep = (ps.chainStep ?? 0) + 1;
          const k = ((ps.chainStep - 1) % 6) + 1;
          const cx = ps.savedCamX + this.viewW * 0.55;
          this.screenShake = Math.max(this.screenShake, 10);
          for (const side of [-1, 1]) {
            const ex = cx + side * k * 105;
            if (ex < ps.savedCamX - 40 || ex > ps.savedCamX + this.viewW + 40) continue;
            const eb = ps.isStage4Final ? this.getWalkableBounds(ex) : { minY: this.laneTop, maxY: this.laneBottom };
            this.spawnBlast(2, ex, eb.minY + 24 + Math.random() * Math.max(60, eb.maxY - eb.minY - 40), 0.72);
          }
        }
      } else if (variant === 3) {
        // Level 3: repeated carpet-bombing chains sweeping left -> right
        if (ps.bombardSpawnAcc >= 0.62 && tt < 16.5) {
          ps.bombardSpawnAcc = 0;
          this.queueCarpetChain(ps.savedCamX, ps.isStage4Final ?? false, false);
        }
      } else if (ps.bombardSpawnAcc >= 0.14 && tt < 16.9) {
        // Level 1: tactical concussion / flash-smoke charges (sound: looped ground explosion)
        ps.bombardSpawnAcc = 0;
        const ex = ps.savedCamX + 55 + Math.random() * Math.max(200, this.viewW - 110);
        const eb = ps.isStage4Final ? this.getWalkableBounds(ex) : { minY: this.laneTop, maxY: this.laneBottom };
        this.spawnBlast(1, ex, eb.minY + 18 + Math.random() * Math.max(80, eb.maxY - eb.minY - 30), 1);
      }
    }

    if (tt >= 14.05 && !ps.bombardTriggered) {
      ps.bombardTriggered = true;
      this.sound.playKO();
      if (variant === 1) {
        this.screenShake = Math.max(this.screenShake, 5);
        for (let i = 0; i < 10; i++) {
          const ex = ps.savedCamX + 60 + ((i * 97) % Math.max(200, this.viewW - 100));
          const eb = ps.isStage4Final ? this.getWalkableBounds(ex) : { minY: this.laneTop, maxY: this.laneBottom };
          this.spawnBlast(1, ex, eb.minY + 20 + ((i * 61) % Math.max(80, eb.maxY - eb.minY - 30)), 1.1);
        }
        // the ammo blast scorches the road exactly like the Level 2 warhead: one permanent crater at the impact centre
        const cx = ps.savedCamX + this.viewW * 0.55;
        const cb = ps.isStage4Final ? this.getWalkableBounds(cx) : { minY: this.laneTop, maxY: this.laneBottom };
        this.addCrater(cx, (cb.minY + cb.maxY) * 0.5, 'crater_medium', 1.05, false);
      } else if (variant === 2) {
        // The warhead itself: one huge HE detonation + a scorched crater where it landed
        const cx = ps.savedCamX + this.viewW * 0.55;
        const cb = ps.isStage4Final ? this.getWalkableBounds(cx) : { minY: this.laneTop, maxY: this.laneBottom };
        const cy = (cb.minY + cb.maxY) * 0.5;
        this.spawnBlast(2, cx, cy, 1.75);
        this.spawnBlast(2, cx - 90, cy + 28, 0.9);
        this.spawnBlast(2, cx + 95, cy - 18, 0.9);
        this.hitStop = Math.max(this.hitStop, 0.045);
        this.addCrater(cx, cy, 'crater_medium', 1.05, false);
      } else {
        // First carpet chain stamps the permanent craters
        this.queueCarpetChain(ps.savedCamX, ps.isStage4Final ?? false, true);
      }

      // Every tier: every regular enemy on screen is killed; bosses / mid-bosses take the usual big hit
      const p = this.player;
      for (const en of this.enemies) this.applySpecialVariantHit(en, variant, p, ps.savedCamX);

      // Smash crates on screen (special attack has no effect on the blocking car)
      for (let bi = this.breakables.length - 1; bi >= 0; bi--) {
        const brk = this.breakables[bi];
        if (brk.hp <= 0 || brk.type === 'car') continue;
        if (brk.x >= ps.savedCamX && brk.x <= ps.savedCamX + this.viewW) {
          this.breakables.splice(bi, 1);
          this.onPropSmashed(brk);
          if (brk.dropType !== 'none') {
            this.items.push({
              id: `brk_drop_${Date.now()}_${Math.random()}`,
              type: brk.dropType,
              x: brk.x,
              z: brk.z,
              bobPhase: 0,
              ttl: 30,
            });
          }
        }
      }
    }

    // Keep advancing fallen enemies during bombardment
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      if (en.state === 'falling') {
        en.x += en.vx * dt;
        if (en.hp > 0) {
          const activeWave = this.waves.find((w) => w.spawned && !w.cleared);
          const eMinX = activeWave ? activeWave.lockX + 35 : this.cameraX + 25;
          const eMaxX = activeWave ? activeWave.lockX + this.viewW - 35 : (this.currentStage === 5 ? STAGE5_WORLD_MAX : this.currentStage === 4 ? CHITWAN_WORLD_MAX : WORLD_WIDTH) - 40;
          en.x = Math.max(eMinX, Math.min(eMaxX, en.x));
        }
        const fallB = this.getWalkableBounds(en.x);
        en.z = Math.max(fallB.minY + 12, Math.min(fallB.maxY - 10, en.z));
        en.stateTimer -= dt;
        if (en.stateTimer <= 0) {
          if (en.type === 'mahanayak' && en.hp <= 0) {
            // Mahanayak is never killed — he gets back up and brushes himself off
            en.state = 'idle';
            en.yOffset = 0;
            en.vy = 0;
            en.vx = 0;
          } else {
            this.enemyLanded(en);
          }
        }
      }
    }

    if (tt >= 17.2) {
      this.cameraX = ps.savedCamX;
      ps.skyLift = 0;
      this.policeSpecial = null;
      // (the hero no longer thanks the police after the special)
      if (variant === 3) this.sound.speakCopLine('Air support complete. Good hunting', 1.05);
    }
  }

  private updateStage3UpperPoliceSpecial(dt: number): void {
    const ps = this.policeSpecial;
    if (!ps) return;
    const t = ps.timer;
    const centerTruckX = ps.leftCamX + this.viewW / 2;
    const CAM_SPEED = 1400; // matches standard horizontal 5600px / 4.0s
    const VERT_SPEED = Math.max(2200, Math.round(this.viewH * 3.2)); // dramatic ~3.1s drop from 7200px skyscraper rooftop
    const streetExitCamX = Math.max(0, 1460 - this.viewW);
    const savedCamY = ps.savedCamY ?? -this.viewH;
    const dropDur = Math.max(0.55, Math.abs(savedCamY) / VERT_SPEED);
    const panLeftDur = Math.max(1.0, Math.abs(streetExitCamX - ps.leftCamX) / CAM_SPEED);
    const tArrive = dropDur + panLeftDur;
    const tFire = tArrive + 1.2;
    const tLaunch = tFire + 1.25;
    const tReturnStart = tFire + 4.85;
    const tClimbStart = tReturnStart + panLeftDur;
    const tBombard = tClimbStart + dropDur;
    const tEnd = tBombard + 3.15;
    ps.fadeAlpha = 0;

    // 1. Scroll straight down shaft from Rooftop/Elevator to Street level (keep cameraX fixed so upper enemies stay pinned to ground)
    if (t < dropDur) {
      ps.stage3SpecialView = 'street';
      const p = Math.min(1, t / dropDur);
      const easeInOut = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      this.cameraY = savedCamY * (1 - easeInOut);
      this.cameraX = ps.savedCamX;
      return;
    }

    // 2. Pan left along Street to far-left (-5600) at standard speed (1400 px/s)
    if (t < tArrive) {
      ps.stage3SpecialView = 'street';
      this.cameraY = 0;
      const p = Math.min(1, (t - dropDur) / panLeftDur);
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      this.cameraX = streetExitCamX + (ps.leftCamX - streetExitCamX) * ease;
      return;
    }

    // 3. Police vehicle rolls in (exact standard 1.2s)
    if (t < tFire) {
      ps.stage3SpecialView = 'street';
      this.cameraX = ps.leftCamX;
      this.cameraY = 0;
      if (!ps.enginePlayed) {
        ps.enginePlayed = true;
        if (ps.variant === 3) this.sound.playJetArrive();
        else if (ps.variant === 2) this.sound.playSedanArrive();
        else this.sound.playPoliceEngine(1.0);
      }
      if (t >= tArrive + 1.12 && !ps.brakePlayed) {
        ps.brakePlayed = true;
        if (ps.variant !== 3) this.sound.playTireScreech();
      }
      const pRoll = (t - tArrive) / 1.2;
      const easeOut = 1 - Math.pow(1 - pRoll, 3);
      ps.truckX = ps.leftCamX - 380 + (centerTruckX - (ps.leftCamX - 380)) * easeOut;
      return;
    }

    ps.truckX = centerTruckX;

    // 4. Cops pop out and fire launcher (exact standard 4.85s hold)
    if (t < tReturnStart) {
      ps.stage3SpecialView = 'street';
      this.cameraX = ps.leftCamX;
      this.cameraY = 0;
      if (t >= tLaunch && t - dt < tLaunch) {
        if (ps.variant === 3) this.sound.playJetMissileFire();
        else this.sound.playSedanMissileFire(); // Level 1 + 2 share the launch sound
        this.screenShake = 12;
      }
      return;
    }

    // 5. Reverse camera path following rockets at standard speed (Street pan right -> Elevator/Rooftop climb)
    if (!ps.missileSoundPlayed) {
      ps.missileSoundPlayed = true;
      this.sound.playMissileIncoming(panLeftDur + dropDur);
    }
    if (t < tClimbStart) {
      ps.stage3SpecialView = 'rocket_up';
      this.cameraY = 0;
      const k = Math.min(1, (t - tReturnStart) / panLeftDur);
      const rocketStartX = ps.leftCamX + this.viewW * 0.72;
      const rocketEndX = streetExitCamX + this.viewW * 0.55;
      const rocketWorldX = rocketStartX + (rocketEndX - rocketStartX) * k;
      this.cameraX = Math.max(ps.leftCamX, Math.min(streetExitCamX, rocketWorldX - this.viewW * 0.45));
      return;
    }
    if (t < tBombard) {
      ps.stage3SpecialView = 'rocket_up';
      const k = Math.min(1, (t - tClimbStart) / dropDur);
      const easeInOut = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.cameraY = savedCamY * easeInOut;
      this.cameraX = ps.savedCamX;
      return;
    }

    // 6. Full 3.0s bombardment right inside target area!
    ps.stage3SpecialView = 'restore';
    this.cameraX = ps.savedCamX;
    this.cameraY = savedCamY;

    ps.bombardSpawnAcc += dt;
    if (ps.bombardSpawnAcc >= 0.14 && t < tBombard + 2.85) {
      ps.bombardSpawnAcc = 0;
      this.screenShake = 14;
      if (ps.variant === 3) this.sound.playSlam();
      const ex = ps.savedCamX + 55 + Math.random() * Math.max(200, this.viewW - 110);
      const eb = this.getWalkableBounds(ex);
      this.spawnBlast(ps.variant ?? 1, ex, eb.minY + 18 + Math.random() * Math.max(80, eb.maxY - eb.minY - 30), ps.variant === 2 ? 0.75 : 1);
    }

    if (!ps.bombardTriggered) {
      ps.bombardTriggered = true;
      this.screenShake = 20;
      if (ps.variant === 3) this.sound.playSlam();
      this.sound.playKO();
      for (let i = 0; i < 10; i++) {
        this.spawnBlast(
          ps.variant ?? 1,
          ps.savedCamX + 60 + ((i * 97) % Math.max(200, this.viewW - 100)),
          this.laneTop + 20 + ((i * 61) % Math.max(80, this.laneBottom - this.laneTop - 30)),
          ps.variant === 2 ? 0.9 : 1
        );
      }
      for (const en of this.enemies) {
        if (en.state === 'down' && !this.isBhimMounted(en)) continue;
        this.applySpecialVariantHit(en, ps.variant ?? 1, this.player, ps.savedCamX);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      if (en.state === 'falling') {
        en.x += en.vx * dt;
        en.z = Math.max(this.laneTop + 12, Math.min(this.laneBottom - 10, en.z));
        en.stateTimer -= dt;
        if (en.stateTimer <= 0) {
          if (en.type === 'mahanayak' && en.hp <= 0) {
            // Mahanayak is never killed — he gets back up and brushes himself off
            en.state = 'idle';
            en.yOffset = 0;
            en.vy = 0;
            en.vx = 0;
          } else {
            this.enemyLanded(en);
          }
        }
      }
    }

    if (t >= tEnd) {
      this.cameraX = ps.savedCamX;
      this.cameraY = 0;
      this.policeSpecial = null;
      // (the hero no longer thanks the police after the special)
    }
  }

  /** Manoj: arm the ball for the move he just started; it leaves on the move's contact frame (updatePlayer) */
  private queueBall(p: Player, kind: 'shot' | 'spike' | 'header', step: number): void {
    const m = manojMoveFor(p.state, step);
    p.pendingBall = { kind, step, state: p.state, at: m ? sarojFrameStart(m, m.impact[0]) : 0 };
  }

  /** release a queued ball on its contact frame (or at once if the move was cut short by landing / the next move) */
  private updatePendingBall(p: Player): void {
    const pb = p.pendingBall;
    if (!pb) return;
    if (p.state === 'hurt' || p.state === 'falling' || p.state === 'down' || p.state === 'recovery' || p.lives <= 0) {
      p.pendingBall = null; // knocked out of the move: the ball stays at his feet
      return;
    }
    if (p.state === pb.state && p.animTime < pb.at) return;
    p.pendingBall = null;
    if (pb.kind === 'shot') this.launchSoccerShot(p, pb.step);
    else this.launchSoccerSpike(p, pb.kind === 'header');
  }

  private createSoccerBall(owner: string, p: Player): SoccerBall {
    return {
      owner,
      x: p.x + p.facing * 26,
      z: p.z + 2,
      yOffset: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      angle: 0,
      spin: 0,
      mode: 'possessed',
      power: 26,
      hitIds: new Set(),
      bounces: 0,
      isBicycle: false,
      timer: 0,
    };
  }

  private getBallForPlayer(p: Player): SoccerBall | null {
    return this.soccerBalls.find((b) => b.owner === p.id || (b.owner === 'p1' && p === this.player)) ?? null;
  }

  private launchSoccerShot(p: Player, step: number): void {
    const ball = this.getBallForPlayer(p);
    if (!ball) return;
    if (ball.mode !== 'possessed') {
      // Allow a crisp mid-range one-touch volley only if the ball is already returning close to feet
      const nearFeet = Math.hypot(ball.x - p.x, ball.z - p.z) < 88 && ball.yOffset > -65;
      if (!nearFeet) return;
    }
    const speeds = [640, 750, 860, 980];
    const powers = [28, 34, 42, 62];
    const vyArcs = [-120, -165, -210, -250];
    // from the boot on the contact frame: low on the ground shots; the bicycle kick drives down from above his head
    ball.x = p.x + p.facing * (step === 3 ? 30 : 36);
    ball.z = p.z + 2;
    ball.yOffset = step === 3 ? Math.min(-78, p.yOffset - 112) : -16;
    ball.vx = p.facing * speeds[step];
    ball.vz = 0;
    ball.vy = step === 3 ? 60 : vyArcs[step];
    ball.spin = p.facing * (14 + step * 5);
    ball.mode = 'shot';
    ball.power = powers[step];
    ball.isBicycle = step === 3;
    ball.hitIds.clear();
    ball.bounces = 0;
    ball.timer = 0;
    this.spawnSpark(ball.x, ball.z - 22, step === 3 ? 'BICYCLE KICK!' : 'STRIKE!', step === 3 ? '#facc15' : '#ef4444');
  }

  private launchSoccerSpike(p: Player, header = false): void {
    const ball = this.getBallForPlayer(p);
    if (!ball) return;
    if (ball.mode !== 'possessed') {
      const nearBody = Math.hypot(ball.x - p.x, ball.z - p.z) < 96;
      if (!nearBody) return;
    }
    // air volley: off the boot in front of him; flying header: off his forehead at the end of the dive
    ball.x = p.x + p.facing * (header ? 56 : 50);
    ball.z = p.z + 2;
    ball.yOffset = Math.min(-55, p.yOffset - (header ? 88 : 50));
    ball.vx = p.facing * (header ? 500 : 520);
    ball.vz = 0;
    ball.vy = header ? 620 : 640; // spike sharply downward toward ground-level opponents
    ball.spin = p.facing * 20;
    ball.mode = 'spike';
    ball.power = 46;
    ball.isBicycle = false;
    ball.hitIds.clear();
    ball.bounces = 0;
    ball.timer = 0;
    this.spawnSpark(ball.x, ball.z + ball.yOffset - 16, header ? 'DIVING HEADER!' : 'VOLLEY SPIKE!', '#38bdf8');
  }

  private startBallRebound(ball: SoccerBall, p: Player, bounceScale = 1): void {
    ball.mode = 'rebound';
    ball.timer = 0;
    const dx = p.x - ball.x;
    const dz = p.z - ball.z;
    const dist = Math.hypot(dx, dz);
    // Intelligent rebound: travel speed and loft scale with distance back to striker (never teleports)
    const travelTime = Math.max(0.28, Math.min(0.72, dist / 620));
    ball.vx = (dx / travelTime) * bounceScale;
    ball.vz = dz / travelTime;
    ball.vy = -(220 + Math.min(220, dist * 0.45));
    ball.spin = -Math.sign(ball.vx || 1) * 12;
  }

  private updateSoccerBalls(dt: number): void {
    const BALL_GRAVITY = 1050;
    for (const ball of this.soccerBalls) {
      const p =
        this.getAllPlayerEntries().find((e) => e.p.id === ball.owner || (ball.owner === 'p1' && e.slotIdx === 0))?.p ??
        null;
      if (!p || p.lives <= 0) continue;

      if (ball.mode === 'possessed') {
        // Ball stays under the striker's feet with natural dribbling/footwork bob & subtle roll
        const isPunch = p.state === 'punch1' || p.state === 'punch2' || p.state === 'punch3';
        const footSide =
          p.state === 'walk'
            ? Math.sin(p.animTime * 10) * 8
            : isPunch
              ? Math.sin(p.animTime * 14) * 5
              : Math.sin(p.animTime * 7) * 6;
        ball.x = p.x + p.facing * 26 + footSide;
        ball.z = p.z + 3;
        ball.yOffset = p.yOffset < 0 ? p.yOffset * 0.85 : p.state === 'idle' ? -Math.abs(Math.sin(p.animTime * 7)) * 5 : 0;
        ball.angle += (p.state === 'walk' ? p.facing * 8 : footSide * 0.4) * dt;
        // HD Manoj: the ball follows his touches (keepy-uppy, dribble) and sits on the boot / head until contact
        const juggle = p.state === 'idle' && p.yOffset === 0 ? manojJuggleBall(p.idleFor ?? 0) : null;
        if (juggle) {
          ball.x = p.x + p.facing * juggle.dx;
          ball.yOffset = -juggle.h;
          ball.angle += p.facing * 6 * dt;
        } else if (p.state === 'walk' && p.yOffset === 0) {
          // touches on dribble frames 1 and 7: pushed ahead, rolls on, he catches it up
          const ph = ((p.animTime * 16) % 6) / 6;
          ball.x = p.x + p.facing * (24 + Math.sin(ph * Math.PI) * 18);
          ball.yOffset = 0;
        } else if (p.pendingBall && p.state === 'kick' && p.pendingBall.step < 3) {
          ball.x = p.x + p.facing * 36; // planted in front, waiting for the boot
          ball.yOffset = 0;
        } else if (p.pendingBall && p.state === 'kick') {
          ball.x = p.x + p.facing * 22; // flicked up for the bicycle kick
          ball.yOffset = Math.min(-20, p.yOffset - 40 - Math.min(1, p.animTime / 0.2) * 70);
        } else if (p.pendingBall && p.state === 'airPunch') {
          ball.x = p.x + p.facing * (34 + Math.min(1, p.animTime / 0.2) * 22);
          ball.yOffset = p.yOffset - 88;
        } else if (p.pendingBall && p.state === 'airAttack') {
          ball.x = p.x + p.facing * (30 + Math.min(1, p.animTime / 0.2) * 20);
          ball.yOffset = p.yOffset - 50;
        }
        continue;
      }

      ball.timer += dt;
      ball.x += ball.vx * dt;
      ball.z += ball.vz * dt;
      ball.vy += BALL_GRAVITY * dt;
      ball.yOffset += ball.vy * dt;
      ball.angle += ball.spin * dt;
      const bBounds = this.getWalkableBounds(ball.x);
      ball.z = Math.max(bBounds.minY + 8, Math.min(bBounds.maxY - 6, ball.z));

      // Ground bounce physics
      if (ball.yOffset >= 0) {
        ball.yOffset = 0;
        if (ball.mode === 'spike') {
          this.screenShake = Math.max(this.screenShake, 7);
          this.sound.playSlam();
          this.spawnSpark(ball.x, ball.z - 12, 'BOOM!', '#38bdf8');
          if (this.isInChitwanRiver(ball.x, ball.z)) {
            this.spawnRiverSplash(ball.x, ball.z, 8);
          }
          // Splash shockwave hits nearby ground enemies on spike bounce
          for (const en of this.enemies) {
            if (en.hp <= 0 || en.state === 'down' || ball.hitIds.has(en.id) || this.isBhimMounted(en)) continue;
            const reachX =
              en.type === 'stalker'
                ? Math.max(0, Math.abs(en.x - ball.x) - this.stalker.halfX(en.z))
                : en.machine
                  ? this.machineEdgeDist(en, ball.x)
                  : en.x - ball.x;
            if (Math.hypot(reachX, en.z - ball.z) <= 68 && en.yOffset > -40) {
              this.applyBallHitEnemy(ball, p, en);
            }
          }
          this.startBallRebound(ball, p);
          continue;
        }
        ball.bounces++;
        ball.vy = -Math.max(140, Math.abs(ball.vy) * 0.56);
        ball.vx *= 0.86;
        if (this.isInChitwanRiver(ball.x, ball.z)) {
          this.spawnRiverSplash(ball.x, ball.z, 4);
        }
        if (ball.mode === 'shot' && ball.bounces >= 2) {
          this.startBallRebound(ball, p);
          continue;
        }
      }

      // Check collision with enemies while in shot/spike flight
      if (ball.mode === 'shot' || ball.mode === 'spike') {
        let hitEnemy = false;
        for (const en of this.enemies) {
          if (en.hp <= 0 || en.state === 'down' || ball.hitIds.has(en.id) || this.isBhimMounted(en)) continue;
          if (Math.abs(en.z - ball.z) > (en.machine ? this.machineSpan(en).halfZ + 12 : 40)) continue;
          if (en.machine ? this.machineEdgeDist(en, ball.x) > 10 : Math.abs(en.x - ball.x) > (en.type === 'stalker' ? this.stalker.halfX(en.z) + 10 : 36)) continue;
          if (Math.abs(en.yOffset - ball.yOffset) > (en.type === 'stalker' || en.machine ? 160 : ball.isBicycle ? 170 : 95)) continue;
          this.applyBallHitEnemy(ball, p, en);
          hitEnemy = true;
          break;
        }
        if (hitEnemy) {
          this.startBallRebound(ball, p);
          continue;
        }

        // Check collision with breakables (crates & blocking car — does not count toward bicycle combo)
        let hitProp = false;
        for (let bi = this.breakables.length - 1; bi >= 0; bi--) {
          const brk = this.breakables[bi];
          if (brk.hp <= 0 || ball.hitIds.has(brk.id)) continue;
          const zTol = brk.type === 'car' ? (this.isMobilePortrait ? 420 : 145) : 44;
          const xTol = brk.type === 'car' ? this.getCarRenderMetrics().edgeOffset + 22 : 38;
          if (Math.abs(brk.z - ball.z) > zTol || Math.abs(brk.x - ball.x) > xTol) continue;
          ball.hitIds.add(brk.id);
          p.comboHit = true;
          brk.hp = Math.max(0, brk.hp - (ball.isBicycle ? 3 : 2));
          brk.hitFlash = 0.16;
          this.sound.playSoccerHit();
          if (brk.type === 'car') this.sound.playMetalHit(brk.hp <= 0);
          this.screenShake = Math.max(this.screenShake, brk.hp <= 0 ? 10 : 5);
          this.spawnSpark(ball.x, ball.z - 40, brk.hp <= 0 ? 'SMASH!' : 'THUD!', '#fb923c');
          if (brk.hp <= 0) {
            const wasCar = brk.type === 'car';
            if (!wasCar) {
              this.breakables.splice(bi, 1);
              this.onPropSmashed(brk);
            }
            p.score += wasCar ? 1500 : 150;
            if (wasCar) this.sound.playSlam();
            if (brk.dropType !== 'none') {
              this.items.push({
                id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                type: brk.dropType,
                x: wasCar ? brk.x + 215 : brk.x,
                z: brk.z,
                bobPhase: 0,
                ttl: 45,
                ...(wasCar ? { startX: brk.x + 20, startZ: brk.z, jumpTimer: 0, jumpDur: 0.55 } : {}),
              });
            }
          }
          hitProp = true;
          break;
        }
        if (hitProp) {
          this.startBallRebound(ball, p, 0.9);
          continue;
        }

        // Screen edge rebound
        if (ball.x <= this.cameraX + 24 || ball.x >= this.cameraX + this.viewW - 24 || ball.timer > 1.35) {
          this.startBallRebound(ball, p, 0.88);
          continue;
        }
      }

      // Intelligent rebound steering & possession recovery when back near striker
      if (ball.mode === 'rebound') {
        const dx = p.x + p.facing * 22 - ball.x;
        const dz = p.z - ball.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 38 && Math.abs(ball.yOffset - p.yOffset) <= 75) {
          ball.mode = 'possessed';
          ball.vx = 0;
          ball.vz = 0;
          ball.vy = 0;
          ball.yOffset = 0;
          continue;
        }
        // Gentle homing pull on rebound velocity so ball smoothly curves back to feet
        const desiredVx = Math.max(-720, Math.min(720, dx * 3.2));
        const desiredVz = Math.max(-360, Math.min(360, dz * 3.2));
        ball.vx += (desiredVx - ball.vx) * Math.min(1, dt * 6);
        ball.vz += (desiredVz - ball.vz) * Math.min(1, dt * 6);
        if (ball.timer > 2.4) {
          // Safety catch if player ran very far away
          ball.x = p.x + p.facing * 26;
          ball.z = p.z + 2;
          ball.yOffset = 0;
          ball.mode = 'possessed';
        }
      }
    }
  }

  private applyBallHitEnemy(ball: SoccerBall, p: Player, en: Enemy): void {
    ball.hitIds.add(en.id);
    if (this.vickeyUntouchable(en)) {
      this.spawnSpark(en.x, en.z - 120, 'NO EFFECT!', '#94a3b8');
      return;
    }
    p.comboHit = true; // Manoj's kick chain carries on when the ball lands
    const isBoss = en.type === 'vickey' || en.type === 'mahanayak';
    const isKnockdown = ball.isBicycle || ball.mode === 'spike' || ball.power >= 40;
    const hitDir: 1 | -1 = ball.vx >= 0 ? 1 : -1;

    // Count ONLY opponent hits toward the 4-hit Bicycle Kick combo (not crates/cars/misses)
    if (!ball.isBicycle) {
      p.soccerHitCombo = Math.min(3, p.soccerHitCombo + 1);
    }

    if (en.machine) {
      const dmg = this.oneHitFor(en) ? en.hp : isKnockdown ? ball.power : Math.max(4, Math.round(ball.power * 0.6));
      this.hurtMachine(en, dmg, p, isKnockdown);
      this.sound.playSoccerHit();
      const sp = this.machineSpan(en);
      this.spawnMachineSparks(Math.max(sp.x0, Math.min(sp.x1, ball.x)), en.z - 70 - Math.random() * 50, isKnockdown, ball.isBicycle ? `GOAL! -${dmg}` : isKnockdown ? `KRAANG! -${dmg}` : 'CLANG!');
      this.vibratePlayerPad(p, isKnockdown ? 0.55 : 0.2, 0.7, isKnockdown ? 120 : 60);
      return;
    }
    if (en.type === 'stalker') {
      // plating: metal clang + sparks (never blood), light shots do half
      const dmg = this.oneHitFor(en) ? en.hp : isKnockdown ? ball.power : Math.max(3, Math.round(ball.power * 0.5));
      en.hp = Math.max(0, en.hp - dmg);
      this.stalker.hurt(dmg);
      en.hitFlash = isKnockdown ? 0.16 : 0.08;
      this.sound.playSoccerHit();
      this.sound.playMetalHit(false);
      this.screenShake = Math.max(this.screenShake, isKnockdown ? 8 : 3);
      this.vibratePlayerPad(p, isKnockdown ? 0.55 : 0.2, 0.7, isKnockdown ? 120 : 60);
      const hl = this.stalker.halfX(en.z);
      const ix = Math.max(en.x - hl, Math.min(en.x + hl, ball.x));
      const iy = en.z - 60 - Math.random() * 40;
      this.spawnSpark(ix, iy - 20, ball.isBicycle ? `GOAL! -${dmg}` : isKnockdown ? `KRAANG! -${dmg}` : 'CLANG!', ball.isBicycle ? '#facc15' : '#cbd5e1');
      for (let k = 0; k < (isKnockdown ? 12 : 6); k++) {
        this.hazardParticles.push({ x: ix, y: iy, vx: (Math.random() - 0.5) * 320, vy: -120 - Math.random() * 200, life: 0.35, max: 0.35, size: 2, kind: 2 });
      }
      const snap = { id: en.id, name: en.name, hp: en.hp, maxHp: en.maxHp, isBoss: false, timer: en.hp <= 0 ? 1.4 : 2.5 };
      if (p.id === 'player2') this.p2TargetEnemy = snap;
      else this.p1TargetEnemy = snap;
      if (en.hp <= 0) {
        p.koCount++;
        p.score += en.scoreValue;
        this.sound.playKO();
      }
      return;
    }

    en.hp = this.oneHitFor(en) ? 0 : Math.max(0, en.hp - ball.power);
    en.hitFlash = 0.2;
    this.sound.playSoccerHit();
    this.screenShake = Math.max(this.screenShake, isKnockdown ? 10 : 5);
    this.vibratePlayerPad(p, isKnockdown ? 0.78 : 0.42, 0.85, isKnockdown ? 170 : 90);
    this.spawnSpark(
      en.x,
      en.z - 80,
      ball.isBicycle ? `GOAL! -${ball.power}` : `-${ball.power}`,
      ball.isBicycle ? '#facc15' : '#38bdf8'
    );
    this.spawnBlood(en.x, en.z - 80, en.z, hitDir, isKnockdown ? 14 : 7);

    const targetInfo = { id: en.id, name: en.name, hp: en.hp, maxHp: en.maxHp, isBoss, timer: 2.5 };
    if (p.id === 'player2') this.p2TargetEnemy = targetInfo;
    else this.p1TargetEnemy = targetInfo;

    if (en.hp <= 0) {
      en.state = 'falling';
      en.stateTimer = 0.36;
      en.vx = hitDir * 240;
      en.animTime = 0;
      p.koCount++;
      p.score += en.scoreValue;
      this.sound.playKO();
      this.spawnSpark(en.x, en.z - 125, 'RED CARD KO!', '#ef4444');
    } else if (isKnockdown && (!isBoss || en.armor === 0)) {
      en.state = 'falling';
      en.stateTimer = 0.34;
      en.vx = hitDir * 220;
      en.animTime = 0;
    } else if ((!isBoss || en.armor === 0) && !this.ktmVickeyShrugsOff(en)) {
      en.state = 'hurt';
      en.stateTimer = 0.28;
      en.animTime = 0;
    }
  }

  private drawSoccerBall(ball: SoccerBall): void {
    const img = this.sprites.get('props/soccer_ball.png');
    if (!img) return;
    const ds = this.getDepthScale(ball.z);
    const size = 30 * ds;
    const sx = ball.x - this.cameraX;
    const sy = ball.z + ball.yOffset * ds;
    const ctx = this.ctx;

    // Ground shadow scales slightly smaller as ball rises
    const shadowScale = Math.max(0.45, 1 + ball.yOffset / 240);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(sx, ball.z + 4, 14 * ds * shadowScale, 5 * ds * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(sx, sy - size * 0.45);
    ctx.rotate(ball.angle);
    if (ball.isBicycle && ball.mode === 'shot') {
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 14;
    } else if (ball.mode === 'spike') {
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
    }
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  private updatePlayer(
    dt: number,
    p: Player = this.player,
    isP2 = false,
    gpInput: GamepadInput | null = null,
    slot?: ExtraPlayerSlot
  ): void {
    if ((p.respawnWait ?? 0) > 0) {
      // waiting above the screen until Boss Vickey has finished laughing, then the usual respawn drop
      p.respawnWait = Math.max(0, (p.respawnWait ?? 0) - dt);
      p.yOffset = -560;
      p.vy = p.respawnWait > 0 ? 0 : 180;
      p.vx = 0;
      p.invulnTimer = Math.max(p.invulnTimer, 2.8);
      if (p.respawnWait > 0) return;
    }
    const activeFighter = slot ? slot.fighter : isP2 ? this.p2Fighter : this.selectedFighter;
    const isSarojOrKiranWalk = p.state === 'walk' && (activeFighter === 'saroj' || activeFighter === 'kiran' || activeFighter === 'khukuri');
    if (!isSarojOrKiranWalk) {
      p.animTime += dt;
    }
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.wakeGrace && p.wakeGrace > 0) p.wakeGrace = Math.max(0, p.wakeGrace - dt);
    if (p.dashInvuln && p.dashInvuln > 0) p.dashInvuln = Math.max(0, p.dashInvuln - dt);
    if (p.stepIn && p.stepIn > 0) {
      // combo step-in: a quick glide forward at the start of the move
      if (p.state !== 'kick' && p.state !== 'punch3' && p.state !== 'punch2') p.stepIn = 0;
      else {
        const d = Math.min(p.stepIn, (p.stepInSpeed ?? 340) * dt);
        p.x += p.facing * d;
        p.stepIn -= d;
        // Manoj's shoulder charge carries whoever is right in front of him along with it
        if (p.state === 'punch3' && p.dashInvuln && p.dashInvuln > 0) {
          for (const en of this.enemies) {
            if (en.hp <= 0 || en.state === 'down' || Math.abs(en.z - p.z) > Z_HIT_TOLERANCE) continue;
            const ahead = (en.x - p.x) * p.facing;
            if (ahead <= -10 || ahead >= 62) continue;
            if (this.isBossType(en.type)) p.stepIn = 0; // a boss doesn't get shoved: the charge stops at him
            else en.x = p.x + p.facing * 62;
          }
        }
      }
    }
    if (p.chillTimer && p.chillTimer > 0) p.chillTimer = Math.max(0, p.chillTimer - dt / 1.3);
    if (p.hitFlash > 0) p.hitFlash -= dt;
    if (p.comboWindow > 0) p.comboWindow -= dt;
    p.specialCharge = Math.min(100, p.specialCharge + dt * 5.5);
    // HD hero animation clocks (landing squash, block flinch / release, standing-idle time for the look-around)
    if (p.landT) p.landT = Math.max(0, p.landT - dt);
    if (p.blockHitT) p.blockHitT = Math.max(0, p.blockHitT - dt);
    if (p.blockOutT) p.blockOutT = Math.max(0, p.blockOutT - dt);
    p.idleFor = p.state === 'idle' && p.yOffset === 0 ? (p.idleFor ?? 0) + dt : 0;
    if (p.tauntT) p.tauntT = p.state === 'idle' && p.yOffset === 0 ? Math.max(0, p.tauntT - dt) : 0;
    if (p.pendingBall) this.updatePendingBall(p);

    // Airborne physics
    if (p.yOffset < 0 || p.vy !== 0) {
      p.vy += GRAVITY * dt;
      p.yOffset += p.vy * dt;
      if (p.yOffset >= 0) {
        p.yOffset = 0;
        p.vy = 0;
        const dropPending = slot ? slot.respawnDropPending : isP2 ? this.p2RespawnDropPending : this.respawnDropPending;
        if (dropPending) {
          if (slot) slot.respawnDropPending = false;
          else if (isP2) this.p2RespawnDropPending = false;
          else this.respawnDropPending = false;
          this.groundShakeTimer = 2.0;
          this.screenShake = 14;
          this.sound.playSlam();
          this.spawnSpark(p.x, p.z - 25, 'SHOCKWAVE!', '#facc15');
          for (const en of this.enemies) {
            if (en.hp <= 0 || en.state === 'down' || this.isBhimMounted(en) || en.machine) continue;
            const pushDir: 1 | -1 = en.x >= p.x ? 1 : -1;
            const dmg = 14;
            en.hp = Math.max(0, en.hp - dmg);
            en.hitFlash = 0.25;
            en.armor = 0;
            en.state = 'falling';
            en.stateTimer = 0.34;
            en.vx = pushDir * 230;
            if (en.hp <= 0) {
              p.koCount++;
              p.score += en.scoreValue;
              this.sound.playKO();
            } else {
              this.spawnSpark(en.x, en.z - 95, `-${dmg}`, '#facc15');
            }
          }
        }
        if (p.state === 'airAttack' || p.state === 'airPunch') {
          p.state = 'idle';
        }
        if (p.state === 'idle' || p.state === 'walk') p.landT = SAROJ_LAND_T;
        if (this.isInChitwanRiver(p.x, p.z)) {
          this.spawnRiverSplash(p.x, p.z, 10);
        }
      }
    }

    if (p.stateTimer > 0) {
      p.stateTimer -= dt;
      if (p.stateTimer <= 0) {
        if (p.state === 'falling') {
          if (p.hp <= 0) this.playDeathVoiceFor('hero');
          p.state = 'down';
          p.stateTimer = p.downHold ?? (p.hp > 0 ? 0.65 : 0.45); // stays down a beat before getting up (SoR2 / SoR4)
          p.downHold = undefined;
        } else if (p.state === 'down') {
          if (p.hp <= 0) {
            this.handlePlayerDeath(p, isP2);
            return;
          }
          p.state = 'recovery';
          p.stateTimer = 0.5;
          // safe while getting up and for a short wake-up grace once standing (no blink: that is only the respawn),
          // so goons waiting over him can't juggle him straight back down; his own attack ends the grace
          p.invulnTimer = Math.max(p.invulnTimer, 0.5 + WAKE_GRACE);
          p.wakeGrace = 0.5 + WAKE_GRACE;
        } else {
          p.state = 'idle';
        }
      }
    }

    if (p.bufferTimer && p.bufferTimer > 0) {
      p.bufferTimer = Math.max(0, p.bufferTimer - dt);
      if (p.bufferTimer === 0) p.bufferedInput = null;
    }
    if (
      p.bufferedInput &&
      (p.state === 'idle' ||
        p.state === 'walk' ||
        (['punch1', 'punch2', 'punch3', 'kick'].includes(p.state) && p.stateTimer <= 0.08))
    ) {
      const act = p.bufferedInput;
      p.bufferedInput = null;
      p.bufferTimer = 0;
      if (act === 'atk') this.handleAttackPress(p);
      else if (act === 'kick') this.handleKickPress(p);
      else if (act === 'jmp') this.handleJumpPress(p);
      else if (act === 'spc') this.handleSpecialPress(p);
    }

    // Movement (frozen while waiting for boss intro walk-up)
    const canMove =
      !this.bossIntroPending &&
      !this.heroesInCinematic() &&
      (['idle', 'walk'].includes(p.state) || (p.yOffset < 0 && !['hurt', 'falling'].includes(p.state)));
    if (this.bossIntroPending && p.yOffset === 0) {
      p.state = 'idle';
    }
    let mx = 0;
    let mz = 0;
    if (canMove) {
      if (!isP2) {
        if (this.p1Device === 'any' || this.p1Device === 'keyboard') {
          if (this.keys.has('ArrowLeft')) mx -= 1;
          if (this.keys.has('ArrowRight')) mx += 1;
          if (this.keys.has('ArrowUp')) mz -= 1;
          if (this.keys.has('ArrowDown')) mz += 1;
        }
      } else if (slot?.device === 'keyboard') {
        if (this.keys.has('ArrowLeft')) mx -= 1;
        if (this.keys.has('ArrowRight')) mx += 1;
        if (this.keys.has('ArrowUp')) mz -= 1;
        if (this.keys.has('ArrowDown')) mz += 1;
      }
      if (gpInput && (gpInput.mx !== 0 || gpInput.mz !== 0)) {
        mx = gpInput.mx;
        mz = gpInput.mz;
      }

      if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
      const chillMul = p.chillTimer && p.chillTimer > 0 ? 0.5 : 1; // Bear Bahadur's ice breath slow
      const moveVx = mx * 290 * chillMul;
      const moveVz = mz * 185 * chillMul;
      p.x += moveVx * dt;
      p.z += moveVz * dt;

      if (p.yOffset === 0 && ['idle', 'walk'].includes(p.state)) {
        const isMoving = mx !== 0 || mz !== 0;
        p.state = isMoving ? 'walk' : 'idle';
        if (isMoving && (activeFighter === 'saroj' || activeFighter === 'kiran' || activeFighter === 'khukuri')) {
          const moveSpeed = Math.hypot(moveVx, moveVz);
          const speedScale = Math.max(0.45, Math.min(1.4, moveSpeed / 290));
          // Kiran's long-stride walk: further up the road he is drawn smaller, so his steps cover less ground and
          // have to come quicker for his feet to stay planted (the step rate follows the depth scale)
          const depthStep = activeFighter === 'kiran' || activeFighter === 'khukuri' ? 1 / Math.max(0.6, this.getDepthScale(p.z)) : 1;
          p.animTime += dt * speedScale * depthStep;
        }
        if (isMoving && this.isInChitwanRiver(p.x, p.z) && Math.random() < 0.22) {
          this.spawnRiverSplash(p.x, p.z, 3);
        }
      }
    } else if (p.state === 'falling') {
      p.x += p.vx * dt;
    }

    // Clamp to active screen bounds, blocking car, Stage 3 zone, & dynamic walkable lane depth
    const stageWorldMax = this.currentStage === 5 ? STAGE5_WORLD_MAX : this.currentStage === 4 ? CHITWAN_WORLD_MAX : WORLD_WIDTH;
    const activeWave = this.waves.find((w) => w.spawned && !w.cleared);
    let minX = activeWave ? activeWave.lockX + 35 : this.cameraX + 35;
    let zoneMaxX = stageWorldMax - 40;
    if (this.currentStage === 3) {
      if (this.stage3Phase === 'street') {
        zoneMaxX = 1860;
      } else if (this.stage3Phase === 'elevator') {
        minX = this.cameraX; // real walls: elevatorXBounds(p.z) below
        zoneMaxX = this.cameraX + this.viewW;
      } else {
        minX = Math.max(minX, 3425);
        zoneMaxX = 4460;
      }
    }
    const blockingCar = this.breakables.find((b) => b.type === 'car' && b.hp > 0);
    const carMetrics = this.getCarRenderMetrics();
    const parked = this.machineParked;
    const carMaxX = blockingCar
      ? blockingCar.x - carMetrics.edgeOffset
      : parked
        ? parked.x - this.machineBox(parked.kind, parked.z).front - 16
        : zoneMaxX;
    const maxX = Math.min(activeWave ? activeWave.lockX + this.viewW - 35 : zoneMaxX, carMaxX);
    p.x = Math.max(minX, Math.min(maxX, p.x));
    const pBounds = this.getWalkableBounds(p.x);
    p.z = Math.max(pBounds.minY + 12, Math.min(pBounds.maxY - 10, p.z));
    if (this.currentStage === 3 && this.stage3Phase === 'elevator') {
      // Cabin walls follow the drawn perspective floor (depends on screen width): never on the side walls
      const eb = this.elevatorXBounds(p.z);
      p.x = Math.max(eb.min, Math.min(eb.max, p.x));
    }

    const bossVictoryWave = this.waves.find((w) => w.spawned && !w.cleared);
    if (bossVictoryWave?.isBoss && bossVictoryWave.bossKind !== 'mini' && (this.enemies.find((e) => this.isBossType(e.type))?.hp ?? 1) <= 0) {
      if ((this.selectedFighter === 'striker' || this.selectedFighter === 'saroj' || this.selectedFighter === 'kiran' || this.selectedFighter === 'khukuri') && this.player.yOffset === 0 && ['idle', 'walk'].includes(this.player.state)) {
        this.player.state = 'victory';
        this.player.animTime = 0;
      }
      if (this.player2 && (this.p2Fighter === 'striker' || this.p2Fighter === 'saroj' || this.p2Fighter === 'kiran' || this.p2Fighter === 'khukuri') && this.player2.yOffset === 0 && ['idle', 'walk'].includes(this.player2.state)) {
        this.player2.state = 'victory';
        this.player2.animTime = 0;
      }
    }
    const checkFighter = slot ? slot.fighter : isP2 ? this.p2Fighter : this.selectedFighter;
    // Khukuri fighter also supports Shift block & boss victory pose
    if (
      (checkFighter === 'striker' || checkFighter === 'khukuri' || checkFighter === 'saroj' || checkFighter === 'kiran') &&
      !isP2 &&
      p.yOffset === 0 &&
      ['idle', 'walk', 'block'].includes(p.state) &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'))
    ) {
      p.state = 'block';
    } else if (p.state === 'block' && !this.keys.has('ShiftLeft') && !this.keys.has('ShiftRight')) {
      p.state = 'idle';
      p.blockOutT = 0.09;
    }
    // Check player attack hitboxes (striker's kicks/aerials deal damage through the physical ball!)
    if (['punch1', 'punch2', 'punch3', 'kick', 'airAttack', 'airPunch', 'special'].includes(p.state)) {
      if (!(checkFighter === 'striker' && ['kick', 'airAttack', 'airPunch'].includes(p.state))) {
        this.checkPlayerHits(p, checkFighter);
      } else if (p.state === 'airAttack' || p.state === 'airPunch') {
        this.checkAerialBikeHits(p);
      }
    }
  }

  /** the gamepad index a player slot plays on (0 = P1, 1..3 = P2..P4), or -1 for the keyboard */
  private padIndexForSlot(slotIdx: number): number {
    const fromDevice = (d: DeviceChoice): number => (/^gamepad[0-3]$/.test(d) ? Number(d.slice(7)) : -1);
    if (slotIdx === 0) {
      if (this.p1ActiveBrand === 'keyboard') return -1;
      return this.p1Device.startsWith('gamepad') ? fromDevice(this.p1Device) : this.p1ActivePadIndex;
    }
    const slot = this.extraPlayers[slotIdx - 1];
    if (!slot || slot.brand === 'keyboard') return -1;
    return fromDevice(slot.device);
  }

  /** rumble one player's own controller (every player, P1..P4) */
  public rumbleSlot(slotIdx: number, strong: number, weak: number, durationMs: number): void {
    const idx = this.padIndexForSlot(slotIdx);
    if (idx >= 0) vibrateGamepad(idx, strong, weak, durationMs);
  }

  /** who: a Player (P1..P4), or the legacy flag (false = P1, true = P2) */
  private vibratePlayerPad(who: boolean | Player, strong: number, weak: number, durationMs: number): void {
    let slotIdx = 0;
    if (who === true) slotIdx = this.extraPlayers.findIndex((s) => s.id === 'player2') + 1;
    else if (who !== false && who !== this.player) slotIdx = this.extraPlayers.findIndex((s) => s.player === who) + 1;
    if (slotIdx > 0 || who === false || who === this.player) {
      this.rumbleSlot(slotIdx, strong, weak, durationMs);
    } else if (who === true && this.p2ActiveBrand !== 'keyboard' && (this.p2Device === 'gamepad0' || this.p2Device === 'gamepad1')) {
      vibrateGamepad(this.p2Device === 'gamepad1' ? 1 : 0, strong, weak, durationMs);
    }
  }

  /** Returns the world-space Khukuri blade segment (base -> tip) at normalized slash progress t (0..1). */
  /** Bhim's motorcycle hurtbox vs a player's attack: bike length + reach in x, generous depth (|dz| <= 46). */
  private bikeHitInReach(p: Player, en: Enemy, reach: number, isSpecial: boolean): boolean {
    if (Math.abs(en.z - p.z) > 46 + (isSpecial ? 24 : 0)) return false;
    const bdx = en.x - p.x;
    const half = BHIM_BIKE_HALF * this.getBhimScale() * this.getDepthScale(en.z);
    return isSpecial ? Math.abs(bdx) <= reach + half : bdx * p.facing >= -half - 12 && bdx * p.facing <= reach + half + 12;
  }

  /**
   * Manoj (striker) deals his kicks / aerials through the football, which ignores the mounted biker, so his
   * jump punch / jump kick also gets a direct body check against Bhim's bike (same rules as every other hero).
   */
  private checkAerialBikeHits(p: Player): void {
    const isP2 = p.id === 'player2';
    for (const en of this.enemies) {
      if (!this.isBhimMounted(en) || en.bhimPhase !== 'BIKE_ATTACK' || !en.bikeRunning) continue;
      if (en.hp <= 0 || p.attackHitIds.has(en.id)) continue;
      if (!this.bikeHitInReach(p, en, 92, false)) continue;
      p.attackHitIds.add(en.id);
      this.handleBhimBikeHit(p, en, true, isP2);
    }
  }

  /** who is striking right now (wildlife / pet / croc hit callbacks pick the matching impact sound) */
  private strikeCtx: { p: Player; fighter: FighterId; t: number } | null = null;
  /** an enemy's kick is the hit being applied (damagePlayer plays the kick impact instead of the punch) */
  private incomingKick = false;
  /** last time each death voice played (men / women), so two goons dying together still both cry out */
  private lastDeathVoice = { m: -9, f: -9 };

  /** impact sound for a hero's move: punch, kick, jump kick, jump punch (Manoj's kicks thump like his football) */
  private playStrikeSfx(p: Player, fighter: FighterId, heavy: boolean): void {
    if (p.state === 'airAttack') this.sound.playJumpKick();
    else if (p.state === 'airPunch') this.sound.playJumpPunch();
    else if (p.state === 'kick') {
      if (fighter === 'striker') this.sound.playSoccerHit();
      else this.sound.playKick(heavy);
    } else this.sound.playPunch(heavy);
  }

  /** generic "something got hit" callback: the current hero's move if one is landing this frame, else a punch */
  private playCallbackHit(): void {
    const c = this.strikeCtx;
    if (c && this.elapsed - c.t < 0.05) this.playStrikeSfx(c.p, c.fighter, false);
    else this.sound.playPunch(false);
  }

  /** a human enemy / hero has died and their body has just settled: their last breath (one at a time) */
  private playDeathVoiceFor(type: EnemyType | 'hero'): void {
    const female = type === 'kala' || type === 'rekha' || type === 'kalyani' || type === 'champa';
    const male = type === 'hero' || type === 'thug1' || type === 'thug2' || type === 'thug3' || type === 'punk' || type === 'gunner' || type === 'vickey' || type === 'bhim';
    if (!female && !male) return;
    const k = female ? 'f' : 'm';
    // a real clock: the stage clock (elapsed) restarts at 0 every stage, which used to mute every death voice of a new
    // stage until it caught up with the last death of the stage before
    const now = performance.now() / 1000;
    if (now - this.lastDeathVoice[k] < 0.12) return;
    this.lastDeathVoice[k] = now;
    this.sound.playDeathVoice(female);
  }

  /**
   * Saroj's measured strike boxes (game px from his body centre to the striking fist / boot on the HD frames, plus ~20 px
   * for the target's body) and the part of each move that can connect: null while winding up or recovering.
   * jab / cross: arm out on frames 3-5 of 6; uppercut: frames 5-8 of 12; side kick: frames 5-8; Dragon Whirlwind: the two
   * spinning kicks and the palm strike (each target can be hit again by the palm); air attacks: from the extension on.
   */
  /** the timed move Saroj is performing now (the 'kick' state is either the side kick or the Dragon Whirlwind) */
  private sarojMove(p: Player): SarojMove | null {
    const M = SAROJ_MOVES;
    switch (p.state) {
      case 'punch1':
      case 'punch2':
      case 'punch3':
      case 'airAttack':
      case 'airPunch':
        return M[p.state];
      case 'kick':
        return p.whirl ? M.whirl : M.kick;
      default:
        return null;
    }
  }

  /**
   * A strike connected: if a wind-up frame is still on screen, jump to the move's next impact frame so the knockdown
   * freeze always holds the full strike (the move still ends on time).
   */
  private sarojSnapToImpact(p: Player, move?: SarojMove | null): void {
    const m = move === undefined ? this.sarojMove(p) : move;
    if (!m) return;
    const cur = sarojFrameAt(m, p.animTime);
    const target = m.impact.find((f) => f >= cur);
    if (target === undefined || target === cur) return;
    const t = sarojFrameStart(m, target) + 0.001;
    p.stateTimer = Math.max(0.02, p.stateTimer - (t - p.animTime));
    p.animTime = t;
  }

  /**
   * Saroj's measured strike boxes (game px from his body centre to the striking fist / boot on the HD frames, plus ~20 px
   * for the target's body). A strike connects from the first frame its fist / boot is fully out until the frame after
   * its last impact (air attacks: until landing). The Dragon Whirlwind's closing palm strike can hit a target again.
   */
  private sarojHitbox(p: Player): number | null {
    const m = this.sarojMove(p);
    if (!m) return 92;
    const last = m.impact[m.impact.length - 1];
    const from = sarojFrameStart(m, m.impact[0]);
    const to = p.state === 'airAttack' || p.state === 'airPunch' ? 99 : sarojFrameStart(m, Math.min(m.w.length, last + 1) + 1);
    if (p.whirl && p.state === 'kick' && !p.whirlReset && p.animTime >= sarojFrameStart(m, 10)) {
      p.whirlReset = true;
      p.attackHitIds.clear(); // the closing palm strike lands as its own hit
    }
    if (p.animTime < from || p.animTime > to) return null;
    const reach: Record<string, number> = { punch1: 95, punch2: 95, punch3: 78, airAttack: 135, airPunch: 100 };
    return p.state === 'kick' ? (p.whirl ? 112 : 115) : reach[p.state];
  }

  /**
   * Manoj's measured fist / shoulder boxes on the HD frames (jab 77 px, hook 65 px, shoulder charge ~60 px out from his
   * body centre, plus ~20 px for the target's body): live from the contact frame until the frame after the last one.
   * His kicks, the bicycle kick, the air volley and the flying header hit through the ball (updateSoccerBalls).
   */
  /**
   * Kiran's measured strike boxes on the HD frames (game px from his body centre to the fist / elbow / foot / knee, plus
   * ~20 px for the target's body): live from the first impact frame to the frame after the last (air attacks: until
   * landing). The clinch's second knee can hit a target again.
   */
  private kiranHitbox(p: Player): number | null {
    const m = kiranMoveFor(p.state, p.soccerKickStep);
    if (!m) return 92;
    const knees = p.state === 'kick' && p.soccerKickStep === 3;
    if (knees && !p.whirlReset && p.animTime >= sarojFrameStart(m, 8)) {
      p.whirlReset = true;
      p.attackHitIds.clear(); // the second knee lands as its own hit
    }
    const last = m.impact[m.impact.length - 1];
    const from = sarojFrameStart(m, m.impact[0]);
    const to = p.state === 'airAttack' || p.state === 'airPunch' ? 99 : sarojFrameStart(m, Math.min(m.w.length, last + 1) + 1);
    if (p.animTime < from || p.animTime > to) return null;
    if (knees && p.animTime > sarojFrameStart(m, 8) && p.animTime < sarojFrameStart(m, 9)) return null; // between the knees
    if (p.state === 'kick') return [113, 121, 120, 78][p.soccerKickStep] ?? 115;
    const reach: Record<string, number> = { punch1: 102, punch2: 99, punch3: 78, airAttack: 92, airPunch: 100, special: 120 };
    return reach[p.state] ?? 92;
  }

  /**
   * Abhas HD: how far the blade / boot reaches in front of his body on the strike frames (sheet metrics + ~20 px for
   * the target's body), live from the first impact frame to the frame after the last (air attacks: until landing).
   */
  private abhasHitbox(p: Player): number | null {
    const m = abhasMoveFor(p.state, p.soccerKickStep);
    if (!m) return 92;
    const last = m.impact[m.impact.length - 1];
    const from = sarojFrameStart(m, m.impact[0]);
    const to = p.state === 'airAttack' || p.state === 'airPunch' ? 99 : sarojFrameStart(m, Math.min(m.w.length, last + 1) + 1);
    if (p.animTime < from || p.animTime > to) return null;
    if (p.state === 'kick') return [118, 120, 115, 110][p.soccerKickStep] ?? 115; // front, side, roundhouse, arc swing
    const reach: Record<string, number> = { punch1: 95, punch2: 112, punch3: 92, airAttack: 120, airPunch: 108 };
    return reach[p.state] ?? 92;
  }

  private manojHitbox(p: Player): number | null {
    const m = manojMoveFor(p.state, p.soccerKickStep);
    if (!m || (p.state !== 'punch1' && p.state !== 'punch2' && p.state !== 'punch3')) return 92;
    const last = m.impact[m.impact.length - 1];
    const from = sarojFrameStart(m, m.impact[0]);
    const to = sarojFrameStart(m, Math.min(m.w.length, last + 1) + 1);
    if (p.animTime < from || p.animTime > to) return null;
    return p.state === 'punch1' ? 97 : p.state === 'punch2' ? 85 : 80;
  }

  private checkPlayerHits(p: Player = this.player, fighter: FighterId = this.selectedFighter): void {
    this.strikeCtx = { p, fighter, t: this.elapsed };
    const isP2 = p.id === 'player2';
    const isSpecial = p.state === 'special';
    const isKhukuriSlash =
      fighter === 'khukuri' &&
      (p.state === 'punch1' || p.state === 'punch2' || p.state === 'punch3' || p.state === 'airPunch' || (p.state === 'kick' && p.soccerKickStep === 3));
    const isFinisher = p.state === 'kick' || p.state === 'airAttack' || p.state === 'airPunch';
    let reach = (fighter === 'kiran' ? 98 : 92) + (isSpecial ? 55 : 0);
    if (fighter === 'saroj' && !isSpecial) {
      // HD Saroj: each strike connects only on its impact frames, as far as the fist / boot actually reaches
      const hb = this.sarojHitbox(p);
      if (!hb) return;
      reach = hb;
    } else if (fighter === 'striker' && !isSpecial) {
      const hb = this.manojHitbox(p);
      if (!hb) return;
      reach = hb;
    } else if (fighter === 'kiran' && !isSpecial) {
      const hb = this.kiranHitbox(p);
      if (!hb) return;
      reach = hb;
    } else if (fighter === 'khukuri' && !isSpecial) {
      const hb = this.abhasHitbox(p);
      if (!hb) return;
      reach = hb;
    }
    const baseDmg =
      isKhukuriSlash
        ? p.state === 'punch1'
          ? 20
          : p.state === 'punch2'
            ? 24
            : p.state === 'punch3'
              ? 32
              : 30
        : p.state === 'punch1'
          ? 16
          : p.state === 'punch2'
            ? 20
            : p.state === 'punch3'
              ? 24
              : isSpecial
                ? 42
                : 30;

    // Check Breakable Props (Crate, SF-Style Blocking Car - special attack has no effect on car)
    for (let bi = this.breakables.length - 1; bi >= 0; bi--) {
      const brk = this.breakables[bi];
      if (brk.hp <= 0 || (isSpecial && brk.type === 'car') || p.attackHitIds.has(brk.id)) continue;
      const zTol = brk.type === 'car' ? (this.isMobilePortrait ? 420 : 145) : Z_HIT_TOLERANCE + 10;
      if (Math.abs(brk.z - p.z) > zTol) continue;
      const dx = brk.x - p.x;
      const xReach = brk.type === 'car' ? reach + this.getCarRenderMetrics().edgeOffset + 26 : reach;
      const hitInFront = isSpecial
        ? Math.abs(dx) <= xReach
        : dx * p.facing >= -18 && dx * p.facing <= xReach;
      if (!hitInFront) continue;

      p.attackHitIds.add(brk.id);
      const hitPower = brk.type === 'car' ? (isSpecial ? 4 : isFinisher ? 2 : 1) : 1;
      brk.hp = Math.max(0, brk.hp - hitPower);
      brk.hitFlash = 0.14;
      if (brk.type === 'car') {
        this.sound.playMetalHit(brk.hp <= 0 || isFinisher);
        if (brk.hp <= 0) this.sound.playSlam();
      } else {
        this.playStrikeSfx(p, fighter, brk.hp <= 0);
      }
      this.screenShake = brk.hp <= 0 ? (brk.type === 'car' ? 12 : 6) : 4;
      this.vibratePlayerPad(p, brk.hp <= 0 ? 0.72 : 0.3, brk.hp <= 0 ? 0.9 : 0.45, brk.hp <= 0 ? 170 : 75);
      const breakWords =
        brk.type === 'car'
          ? ['CRUNCH!', 'SMASH!', 'SHATTER!', 'CLANG!', 'BOOM!']
          : brk.type === 'snowman'
            ? ['POOF!', 'CRUNCH!', 'SPLAT!', 'BRRR!']
            : ['SMASH!', 'CRACK!', 'PUFF!', 'KABOOM!'];
      this.spawnSpark(
        brk.x + (brk.type === 'car' ? (Math.random() - 0.5) * 70 : 0),
        brk.z - (brk.type === 'car' ? 55 : 45),
        breakWords[Math.floor(Math.random() * breakWords.length)],
        brk.type === 'car' ? '#fb923c' : '#facc15'
      );

      if (brk.hp <= 0) {
        const wasCar = brk.type === 'car';
        if (!wasCar) {
          this.breakables.splice(bi, 1);
          this.onPropSmashed(brk);
        }
        p.score += wasCar ? 1500 : 150;
        if (wasCar) {
          p.lives += 1;
          p.hp = p.maxHp;
          this.spawnSpark(brk.x, brk.z - 125, '1UP + FULL HP!', '#22c55e');
          this.startGoPrompt();
          this.sound.playPickup();
        }
        if (brk.dropType !== 'none') {
          this.items.push({
            id: `brk_drop_${Date.now()}_${Math.random()}`,
            type: brk.dropType,
            x: wasCar ? brk.x + 215 : brk.x,
            z: brk.z,
            bobPhase: 0,
            ttl: 30,
            ...(wasCar ? { startX: brk.x + 20, startZ: brk.z, jumpTimer: 0, jumpDur: 0.55 } : {}),
          });
        }
      }
    }

    if (this.wildlife.active) this.wildlife.hitByAttack(p, reach, isSpecial);
    if (this.pets.active) this.pets.hitByAttack(p, reach, isSpecial);
    if (this.bearCages.active) this.bearCages.hitByAttack(p, reach, isSpecial); // (after the wildlife: the last hit on the bars never hits the bear)
    if (this.bossCrocs.active) this.bossCrocs.hitByAttack(p, reach, isSpecial);
    if (this.wildCrocs.active) this.wildCrocs.hitByAttack(p, reach, isSpecial);

    for (const en of this.enemies) {
      if (en.type === 'stalker') {
        if (en.hp > 0 && !p.attackHitIds.has(en.id)) this.checkStalkerHit(p, en, reach, isSpecial, isFinisher, isP2, baseDmg);
        continue;
      }
      if (en.machine) {
        if (en.hp > 0 && !p.attackHitIds.has(en.id)) this.checkMachineHit(p, en, reach, isSpecial, isFinisher, baseDmg);
        continue;
      }
      if (en.state === 'down' || en.hp <= 0 || p.attackHitIds.has(en.id)) continue;
      if (Math.abs(en.z - p.z) > Z_HIT_TOLERANCE + (isSpecial ? 24 : 0)) continue;
      if (this.isBhimMounted(en)) {
        // On the Harley only aerial attacks (jump kick OR jump punch) connect; everything else clangs off the chrome
        if (en.bhimPhase !== 'BIKE_ATTACK' || !en.bikeRunning) continue;
        if (!this.bikeHitInReach(p, en, reach, isSpecial)) continue;
        p.attackHitIds.add(en.id);
        this.handleBhimBikeHit(p, en, p.state === 'airAttack' || p.state === 'airPunch', isP2);
        continue;
      }

      const dx = en.x - p.x;
      const hitInFront = isSpecial
        ? Math.abs(dx) <= reach
        : dx * p.facing >= -42 && dx * p.facing <= reach;
      if (!hitInFront) continue;

      p.attackHitIds.add(en.id);
      if (this.vickeyUntouchable(en)) {
        // taunting / whistling / laughing Vickey: the blow just glances off
        this.spawnSpark((p.x + en.x) / 2, en.z - 120, 'NO EFFECT!', '#94a3b8');
        continue;
      }

      en.hp = this.oneHitFor(en) ? 0 : en.hp - baseDmg;
      en.hitFlash = 0.14;
      if (fighter === 'saroj') this.sarojSnapToImpact(p); // the hit-stop holds the full strike, not a wind-up frame
      else if (fighter === 'striker' && (p.state === 'punch1' || p.state === 'punch2' || p.state === 'punch3')) this.sarojSnapToImpact(p, manojMoveFor(p.state, 0));
      else if (fighter === 'kiran') this.sarojSnapToImpact(p, kiranMoveFor(p.state, p.soccerKickStep));
      else if (fighter === 'khukuri') this.sarojSnapToImpact(p, abhasMoveFor(p.state, p.soccerKickStep));
      p.score += en.type === 'vickey' ? 60 : 40;
      p.specialCharge = Math.min(100, p.specialCharge + 8);

      const heavy = isFinisher || isSpecial || (isKhukuriSlash && p.state === 'punch3');
      if (isKhukuriSlash) {
        this.sound.playKhukuriSlash();
      } else {
        this.playStrikeSfx(p, fighter, heavy);
      }
      this.screenShake = heavy ? 8 : 4;
      this.vibratePlayerPad(p, heavy ? 0.62 : 0.24, heavy ? 0.85 : 0.42, heavy ? 145 : 70);
      const targetSnapshot = {
        id: en.id,
        name: en.name,
        hp: Math.max(0, en.hp),
        maxHp: en.maxHp,
        isBoss: this.isBossType(en.type),
        timer: en.hp <= 0 ? 1.4 : 4.2,
      };
      if (isP2) this.p2TargetEnemy = targetSnapshot;
      else this.p1TargetEnemy = targetSnapshot;
      const lightWords = isKhukuriSlash ? ['SLASH!', 'CUT!', 'KHUKURI!', 'NICK!'] : ['POW!', 'CRACK!', 'PUFF!', 'SPLASH!'];
      const heavyWords = isKhukuriSlash ? ['DEEP CUT!', 'CLEAVE!', 'KHUKURI!', 'CRIT SLASH!'] : ['SMASH!', 'KABOOM!', 'CRACK!', 'SPLASH!', 'PUFF!'];
      const word = heavy
        ? heavyWords[Math.floor(Math.random() * heavyWords.length)]
        : lightWords[Math.floor(Math.random() * lightWords.length)];
      this.spawnSpark(
        (p.x + en.x) / 2,
        en.z - 105 + en.yOffset,
        word,
        isKhukuriSlash ? '#ef4444' : heavy ? '#facc15' : '#fb923c'
      );
      const bloodAmount = isKhukuriSlash ? (heavy ? 28 : 20) : heavy ? 18 : 11;
      this.spawnBlood((p.x + en.x) / 2, en.z - 105 + en.yOffset, en.z, dx >= 0 ? 1 : -1, bloodAmount);
      if (isKhukuriSlash && en.hp > 0) {
        this.addBloodPool({
          x: en.x + (dx >= 0 ? 22 : -22),
          z: en.z + 2,
          rx: 5,
          ry: 2,
          maxRx: heavy ? 32 : 24,
          maxRy: heavy ? 11 : 8,
          life: 4.5,
          maxLife: 4.5,
        });
      }

      if (en.hp <= 0) {
        en.hp = 0;
        en.state = 'falling';
        en.stateTimer = 0.36;
        en.vx = (dx >= 0 ? 1 : -1) * 180;
        this.impactFreeze(true, true); // the KO blow holds on screen
        p.koCount++;
        p.score += en.scoreValue;
        this.sound.playKO();
        if (en.type === 'gunner') this.sound.playKoGrunt();
        if (en.type !== 'mahanayak') {
          // Resident Evil-style expanding blood pool on death
          this.addBloodPool({
            x: en.x + (dx >= 0 ? 45 : -45),
            z: en.z + 2,
            rx: 6,
            ry: 3,
            maxRx: en.type === 'vickey' ? 68 : 46,
            maxRy: en.type === 'vickey' ? 24 : 16,
            life: 8.0,
            maxLife: 8.0,
          });
        }
        if (Math.random() < 0.03 && en.type !== 'vickey') {
          this.items.push({
            id: `drop_${Date.now()}_${Math.random()}`,
            type: Math.random() < 0.78 ? 'momo' : 'tea',
            x: en.x,
            z: en.z,
            bobPhase: 0,
            ttl: 20,
          });
        }
      } else if (en.state === 'falling') {
        en.vx += (dx >= 0 ? 1 : -1) * 60; // juggled mid-fall: keeps falling, knocked a little further
      } else if (en.armor <= 0 || isSpecial) {
        // Streets of Rage poise: jabs 1, 3rd punch 2 (3 when it ends the combo), kick finisher 3, jump attacks 5, special 8
        const lastStep = fighter === 'striker';
        const inKickChain = (p.kickChain ?? -1) >= 0;
        const power = isSpecial
          ? 8
          : p.state === 'airAttack' || p.state === 'airPunch'
            ? 5
            : inKickChain
              ? p.kickChainKO
                ? 6 // the kick chain's finisher floors every ordinary goon
                : p.kickChain === 0
                  ? 2 // a lone kick (and the chain's opener)
                  : 1 // the chain's lead-in hits are light, so the whole chain plays out
              : fighter === 'khukuri' && p.state === 'kick' && p.soccerKickStep === 3
              ? 6 // the great arc swing floors every ordinary goon
              : p.state === 'kick'
              ? 3
              : p.state === 'punch3'
                ? lastStep ? 3 : 2
                : 1;
        const dir: 1 | -1 = dx >= 0 ? 1 : -1;
        if (this.addKnockdownHit(en, power)) {
          this.knockDownEnemy(en, dir, heavy);
        } else if (this.ktmVickeyShrugsOff(en)) {
          // (no flinch: he shrugs it off / breaks the combo)
        } else {
          en.state = 'hurt';
          en.stateTimer = heavy ? 0.34 : 0.28; // heavier blows stagger a little longer
          en.animTime = 0;
          // the kick chain's lead-in kicks and the first two punches barely shove: the combo stays in reach
          en.x += dir * (inKickChain && !p.kickChainKO ? 10 : !inKickChain && (p.state === 'punch1' || p.state === 'punch2') ? 6 : heavy ? 36 : 16);
        }
      }
    }
  }

  private handleBhimBikeHit(p: Player, en: Enemy, isJumpKick: boolean, isP2: boolean): void {
    const snap = () => {
      const t = { id: en.id, name: en.name, hp: Math.max(0, en.hp), maxHp: en.maxHp, isBoss: false, timer: 4.2 };
      if (isP2) this.p2TargetEnemy = t;
      else this.p1TargetEnemy = t;
    };
    if (!isJumpKick) {
      this.sound.playMetalClang();
      this.spawnSpark(en.x, en.z - 120, 'CLANG! JUMP ATTACK!', '#cbd5e1');
      for (let k = 0; k < 10; k++) {
        this.hazardParticles.push({
          x: (p.x + en.x) / 2,
          y: en.z - 70 - Math.random() * 30,
          vx: (Math.random() - 0.5) * 320,
          vy: -120 - Math.random() * 180,
          life: 0.35,
          max: 0.35,
          size: 2,
          kind: 2,
        });
      }
      snap();
      return;
    }
    en.bikeHitsRemaining = Math.max(0, (en.bikeHitsRemaining ?? 3) - 1);
    en.hp = Math.max(1, en.hp - Math.round(en.maxHp * 0.12));
    en.hitFlash = 0.2;
    p.score += 300;
    p.specialCharge = Math.min(100, p.specialCharge + 12);
    if (this.strikeCtx && this.strikeCtx.p === p) this.playStrikeSfx(p, this.strikeCtx.fighter, true);
    else this.sound.playPunch(true);
    this.screenShake = 10;
    this.hitStop = 0.09;
    this.vibratePlayerPad(p, 0.7, 0.9, 160);
    this.spawnBlood(en.x, en.z - 120, en.z, en.x >= p.x ? 1 : -1, 10);
    if (en.bikeHitsRemaining > 0) {
      en.bikeHitAnim = 0.42;
      const b = this.getWalkableBounds(en.x);
      en.z = Math.max(b.minY + 14, Math.min(b.maxY - 12, en.z + (en.z < p.z ? -48 : 48)));
      this.spawnSpark(en.x, en.z - 150, en.bikeHitsRemaining === 2 ? 'BOOT TO THE BIKER! 2 MORE' : 'WOBBLE! 1 MORE!', '#facc15');
    } else {
      en.bhimPhase = 'BIKE_ACCIDENT_SLIDE';
      en.vx = 760;
      en.bikeHitAnim = 0;
      this.sound.playCarCrash();
      this.sound.playTireScreech();
      this.screenShake = 16;
      this.hitStop = 0.14;
      this.spawnSpark(en.x, en.z - 140, 'WIPEOUT!!', '#ef4444');
    }
    snap();
  }

  private updateBhimBike(en: Enemy, players: Player[], dt: number): void {
    const leftEdge = this.cameraX;
    const rightEdge = this.cameraX + this.viewW;
    const ds = this.getDepthScale(en.z);
    const sc = this.getBhimScale() * ds;
    const dir = en.bikeDir ?? 1;
    const target =
      players.length > 0
        ? players.reduce((a, b) => (Math.abs(b.x - en.x) < Math.abs(a.x - en.x) ? b : a))
        : this.player;
    const clampZ = () => {
      const b = this.getWalkableBounds(en.x);
      en.z = Math.max(b.minY + 14, Math.min(b.maxY - 12, en.z));
    };
    en.state = 'idle';
    switch (en.bhimPhase) {
      case 'BIKE_ATTACK': {
        en.bikeHitAnim = Math.max(0, (en.bikeHitAnim ?? 0) - dt);
        if (!en.bikeRunning) {
          en.bikeTimer = (en.bikeTimer ?? 0) - dt;
          en.x = dir === 1 ? leftEdge - 160 : rightEdge + 160;
          if (en.bikeTimer <= 0) {
            en.bikeRunning = true;
            en.bikeHitPlayers = [];
            en.facing = dir;
            en.z = target.z + (Math.random() - 0.5) * 70;
            clampZ();
            this.sound.playHarleyRev(1.5);
            if (Math.random() < 0.6) this.sound.playCarHorn();
          }
          return;
        }
        en.facing = dir;
        en.x += dir * BHIM_BIKE_SPEED * dt;
        // Steer toward the target's lane, capped so the player can sidestep or time a jump kick
        const dz = target.z - en.z;
        en.z += Math.max(-72 * dt, Math.min(72 * dt, dz));
        clampZ();
        const half = BHIM_BIKE_HALF * sc;
        for (const p of players) {
          if ((en.bikeHitPlayers ?? []).includes(p.id)) continue;
          if (p.invulnTimer > 0 || p.state === 'down' || p.state === 'falling' || p.hp <= 0) continue;
          if (p.yOffset < -60) continue; // airborne (jump kick) clears the bike
          if (Math.abs(p.z - en.z) > 34 || Math.abs(p.x - en.x) > half) continue;
          en.bikeHitPlayers = [...(en.bikeHitPlayers ?? []), p.id];
          if (p.state === 'block') p.state = 'idle';
          this.damagePlayer(Math.round(en.damage * 1.25), dir, true, p);
          if ((p.state as string) === 'falling') {
            p.vx = dir * 480;
            p.vy = -300;
            p.stateTimer = 0.7;
          }
          p.invulnTimer = 2.1; // tumble + get-up
          this.sound.playCarCrash();
          this.screenShake = 13;
          this.spawnSpark(p.x, p.z - 150, 'HARLEY HIT!', '#ef4444');
        }
        // Exhaust puffs from the rear pipe (vz reused as the emitter accumulator while mounted)
        en.vz = (en.vz ?? 0) + dt * 40;
        while (en.vz >= 1) {
          en.vz -= 1;
          this.hazardParticles.push({
            x: en.x - dir * half * 0.95,
            y: en.z - 22 * ds - Math.random() * 10,
            vx: -dir * (40 + Math.random() * 80),
            vy: -15 - Math.random() * 35,
            life: 0.5,
            max: 0.5,
            size: 3 + Math.floor(Math.random() * 3),
            kind: 0,
          });
        }
        if ((dir === 1 && en.x > rightEdge + 160) || (dir === -1 && en.x < leftEdge - 160)) {
          en.bikeRunning = false;
          en.bikeDir = dir === 1 ? -1 : 1;
          en.bikeTimer = 0.9 + Math.random() * 0.6;
        }
        return;
      }
      case 'BIKE_ACCIDENT_SLIDE': {
        en.facing = dir;
        en.x += dir * (en.vx || 400) * dt;
        en.vx = Math.max(420, (en.vx || 420) - 380 * dt);
        en.vz = (en.vz ?? 0) + dt * 70;
        while (en.vz >= 1) {
          en.vz -= 1;
          const spark = Math.random() < 0.55;
          this.hazardParticles.push({
            x: en.x + dir * BHIM_BIKE_HALF * sc * (spark ? 0.75 : -0.6),
            y: en.z - 6 - Math.random() * 10,
            vx: -dir * (spark ? 160 + Math.random() * 220 : 40 + Math.random() * 60),
            vy: spark ? -80 - Math.random() * 160 : -20 - Math.random() * 30,
            life: spark ? 0.35 : 0.6,
            max: spark ? 0.35 : 0.6,
            size: spark ? 2 : 4,
            kind: spark ? 2 : 1,
          });
        }
        if (en.x < leftEdge - 180 || en.x > rightEdge + 180) {
          en.bhimPhase = 'RETURN_WAIT';
          en.bikeTimer = 1.2;
        }
        return;
      }
      case 'RETURN_WAIT': {
        en.bikeTimer = (en.bikeTimer ?? 0) - dt;
        if (en.bikeTimer <= 0) {
          // Walks back in on foot from the same edge he slid out of
          en.bhimPhase = 'DUST_OFF';
          en.bikeTimer = 1.7;
          en.animTime = 0;
          en.x = dir === 1 ? rightEdge + 70 : leftEdge - 70;
          en.facing = dir === 1 ? -1 : 1;
          clampZ();
          if (this.bhimDeferredWave) {
            const w = this.bhimDeferredWave;
            this.bhimDeferredWave = null;
            this.spawnWaveEnemies(w, true);
          }
        }
        return;
      }
      case 'DUST_OFF': {
        en.bikeTimer = (en.bikeTimer ?? 0) - dt;
        const inX = dir === 1 ? rightEdge - 150 : leftEdge + 150;
        if (Math.abs(inX - en.x) > 6 && en.bikeTimer > 0.95) {
          en.x += Math.sign(inX - en.x) * 170 * dt;
          en.state = 'walk';
        }
        if (en.bikeTimer <= 0) {
          en.bhimPhase = 'ON_FOOT';
          en.state = 'idle';
          en.aiCooldown = 0.35;
          en.vx = 0;
          en.vz = 0;
        }
        return;
      }
      default:
        return;
    }
  }

  private updateWavesAndCamera(): void {
    const activeWave = this.waves.find((w) => w.spawned && !w.cleared);

    if (activeWave) {
      // Smoothly pan camera to wave lockX
      this.cameraX += (activeWave.lockX - this.cameraX) * 0.1;

      if (activeWave.isBoss) {
        const boss = this.enemies.find((e) => this.isBossType(e.type));
        // If boss dies (or is already dead), immediately KO all remaining non-boss enemies on screen
        if (!boss || boss.hp <= 0) {
          for (const other of this.enemies) {
            if (!this.isBossType(other.type) && other.hp > 0) {
              other.hp = 0;
              other.state = 'falling';
              other.stateTimer = 0.35;
              other.vx = other.x >= this.player.x ? 180 : -180;
              this.player.koCount++;
              this.player.score += other.scoreValue;
              this.spawnGore(other.x, other.z - 80, other.z, 10);
              this.spawnSpark(other.x, other.z - 110, 'KO!', '#facc15');
            }
          }
          if ((!boss || boss.state === 'down' || (boss.type === 'mahanayak' && boss.hp <= 0)) && this.bossOutroDelayTimer <= 0 && !this.bossCutscene) {
            this.saveCheckpoint(activeWave.lockX + 120);
            this.bossOutroPendingPos = boss
              ? { x: this.clampCutsceneX(boss.x), z: boss.z, facing: boss.facing }
              : { x: this.cameraX + this.viewW * 0.68, z: this.laneTop + 125, facing: -1 };
            this.bossOutroDelayTimer = 2.0;
          }
        }
        return;
      }

      let aliveCount = 0;
      for (const e of this.enemies) if (e.hp > 0 || e.state !== 'down') aliveCount++;
      if (aliveCount === 0) {
        activeWave.cleared = true;
        this.saveCheckpoint(activeWave.lockX + (activeWave.machine ? 400 : 120));
        this.startGoPrompt();
      }
      return;
    }

    if (this.currentStage === 5 && this.stage5CavePhase === 'cave_fight') {
      // All three cave bosses must be down (Broccoli + Wakanda + Bear Bahadur) before the triple extraction
      const broccoli = this.enemies.find((e) => e.type === 'broccoli');
      if (
        broccoli &&
        broccoli.hp <= 0 &&
        broccoli.state === 'down' &&
        this.caveDuoAllDown() &&
        this.caveVictoryDelay <= 0 &&
        !this.caveExtraction &&
        !this.bossCutscene
      ) {
        // All three bosses are down: the fight is over. Cancel any queued mercenary and KO whoever is still standing
        // (an off-screen or late gunner must never hold the UFO extraction hostage).
        this.gunnerCaveTimer = -1;
        this.gunnerPending = 0;
        for (const other of this.enemies) {
          if (other.hp > 0) {
            other.hp = 0;
            other.state = 'falling';
            other.stateTimer = 0.35;
            other.vx = other.x >= this.player.x ? 180 : -180;
            this.player.koCount++;
            this.player.score += other.scoreValue;
            this.spawnSpark(other.x, other.z - 110, 'KO!', '#facc15');
          }
        }
        this.caveVictoryDelay = 1.2;
      }
    }

    // Free scrolling forward (follow leading living player across P1..P4)
    const alivePlayers = this.getAllPlayerEntries()
      .map((e) => e.p)
      .filter((pl) => pl.lives > 0);
    const leadX =
      alivePlayers.length > 0 ? Math.max(...alivePlayers.map((pl) => pl.x)) : this.player.x;

    if (this.currentStage === 3 && this.stage3Phase === 'elevator') {
      this.cameraX = 2000;
      const nextElevWave = this.waves.slice(2, 10).find((w) => !w.spawned);
      if (nextElevWave && this.stage3Elevator.mode === 'riding' && this.stage3Elevator.nextWaveDelay <= 0) {
        nextElevWave.spawned = true;
        this.spawnWaveEnemies(nextElevWave);
      }
      return;
    }

    const minCam = this.currentStage === 3 && this.stage3Phase === 'rooftop' ? 3400 : 0;
    const stageWorldMax = this.currentStage === 5 ? STAGE5_WORLD_MAX : this.currentStage === 4 ? CHITWAN_WORLD_MAX : WORLD_WIDTH;
    const maxCam =
      this.currentStage === 3
        ? this.stage3Phase === 'street'
          ? Math.max(0, 1920 - this.viewW)
          : Math.max(3400, 4520 - this.viewW)
        : stageWorldMax - this.viewW;
    const minPlayerX =
      alivePlayers.length > 0 ? Math.min(...alivePlayers.map((pl) => pl.x)) : this.player.x;
    const allowBacktrackStage3Street =
      this.currentStage === 3 &&
      this.stage3Phase === 'street' &&
      Boolean(this.waves[0]?.cleared && this.waves[1]?.cleared);
    const maxCamForTrailing =
      alivePlayers.length > 1 && !allowBacktrackStage3Street
        ? Math.max(minCam, minPlayerX - 48)
        : maxCam;
    const desiredCam = Math.max(minCam, Math.min(maxCam, maxCamForTrailing, leadX - this.viewW * 0.36));
    const targetCam = allowBacktrackStage3Street ? desiredCam : Math.max(this.cameraX, desiredCam);
    this.cameraX += (targetCam - this.cameraX) * 0.14;
    if (this.currentStage === 4) {
      const leadBounds = this.getWalkableBounds(leadX);
      const targetCamY = leadBounds.minY - this.laneTop;
      this.cameraY += (targetCamY - this.cameraY) * 0.12;
    } else {
      this.cameraY = 0;
    }

    // Trigger next wave
    // co-op: a fight (whose arena pans the camera to its lock point) only starts once the REARMOST living player
    // reaches it, so the camera never jumps ahead and drags the players behind with the screen's left edge
    const triggerX = alivePlayers.length > 1 && !allowBacktrackStage3Street ? minPlayerX : leadX;
    const nextWave = this.waves.find((w) => !w.spawned && triggerX >= w.triggerX && !(this.pets.active && this.pets.holdsWave(w, triggerX)) && !this.boaHoldsWave(w));
    if (nextWave) {
      nextWave.spawned = true;
      this.spawnWaveEnemies(nextWave);
    }
  }

  private updateStage3ElevatorFlow(dt: number): void {
    const el = this.stage3Elevator;
    if (this.stage3Phase === 'street') {
      const streetCleared = Boolean(this.waves[0]?.cleared && this.waves[1]?.cleared);
      if (streetCleared && el.mode === 'none') {
        el.doorOpen = Math.min(1, el.doorOpen + dt * 1.4);
        const doorCenterX = 850;
        const anyTouch = this.getAllPlayerEntries().some(
          ({ p }) => p.lives > 0 && Math.abs(p.x - doorCenterX) <= 56 && p.z <= this.laneTop + 40
        );
        if (el.doorOpen >= 0.7 && anyTouch) {
          el.mode = 'entering';
          el.timer = 0;
          this.sound.playGoChime();
          this.spawnSpark(doorCenterX, this.laneTop - 10, 'GOING UP!', '#facc15');
        }
      } else if (el.mode === 'entering') {
        el.timer += dt;
        el.doorOpen = Math.max(0, 1 - el.timer * 1.6);
        this.player.x += (850 - this.player.x) * Math.min(1, dt * 6);
        this.player.z += (this.laneTop + 16 - this.player.z) * Math.min(1, dt * 6);
        this.player.state = 'walk';
        this.extraPlayers.forEach((s, idx) => {
          s.player.x += (825 - idx * 22 - s.player.x) * Math.min(1, dt * 6);
          s.player.z += (this.laneTop + 20 - s.player.z) * Math.min(1, dt * 6);
        });
        if (el.timer >= 0.85) {
          this.stage3Phase = 'elevator';
          el.mode = 'riding';
          el.timer = 0;
          el.doorOpen = 0;
          el.rooftopReveal = 0;
          el.floor = 2;
          el.clearedBatches = 0;
          el.nextWaveDelay = 0.7;
          this.cameraX = 2000;
          this.player.x = 2320;
          this.player.z = (this.laneTop + this.laneBottom) * 0.52;
          this.player.state = 'idle';
          this.extraPlayers.forEach((s, idx) => {
            s.player.x = 2240 - idx * 40;
            s.player.z = Math.min(this.laneBottom - 16, this.player.z + 20 * (idx + 1));
            s.player.state = 'idle';
          });
          this.items.push({
            id: `elev_momo_${Date.now()}`,
            type: 'momo_plate',
            x: 2550,
            z: (this.laneTop + this.laneBottom) * 0.55,
            bobPhase: 0,
            ttl: 60,
          });
        }
      }
      return;
    }

    if (this.stage3Phase === 'elevator') {
      const doneBatches = this.waves.slice(2, 10).filter((w) => w.cleared).length;
      if (doneBatches > el.clearedBatches) {
        el.clearedBatches = doneBatches;
        el.floor = Math.min(11, 2 + doneBatches);
        el.nextWaveDelay = 0.85;
        this.sound.playPickup();
        if (doneBatches === 4) {
          this.items.push({
            id: `elev_heal_${Date.now()}`,
            type: 'tandoori',
            x: 2550,
            z: (this.laneTop + this.laneBottom) * 0.55,
            bobPhase: 0,
            ttl: 60,
          });
        }
      }
      if (el.nextWaveDelay > 0) {
        el.nextWaveDelay = Math.max(0, el.nextWaveDelay - dt);
      }
      {
        // the city view creeps up with the ride (no jumps when a batch falls) and reaches the rooftop framing on arrival
        const target = el.mode === 'riding' ? el.elevatorAscentProgress * 0.9 : el.mode === 'none' || el.mode === 'entering' ? 0 : 1;
        this.elevViewAscent += (target - this.elevViewAscent) * Math.min(1, dt * (el.mode === 'riding' ? 0.5 : 1.6));
      }
      if (el.mode === 'riding') {
        el.rideDist += dt * 240;
        if (!this.policeSpecial) {
          const batchFrac = doneBatches / 8;
          const distFrac = Math.min(1, el.rideDist / 4600);
          el.elevatorAscentProgress = Math.max(
            el.elevatorAscentProgress,
            Math.min(0.98, batchFrac * 0.65 + distFrac * 0.35)
          );
        }
        if (doneBatches >= 8) {
          el.mode = 'arrived';
          el.timer = 0;
          el.floor = 11;
          el.elevatorAscentProgress = 1;
          this.sound.playGoChime();
          this.spawnSpark(2550, this.laneTop + 20, 'ROOFTOP ARRIVED!', '#facc15');
        }
      } else if (el.mode === 'arrived') {
        if (!this.policeSpecial) {
          el.elevatorAscentProgress = 1;
        }
        el.timer += dt;
        // The lift slows to a stop while the rooftop exit door slides down into the back window, then the door opens
        el.rooftopReveal = Math.min(1, el.timer / BeatEmUpEngine.ELEV_DOOR_ARRIVE);
        if (el.rooftopReveal < 1) {
          el.rideDist += dt * 110 * (1 - el.rooftopReveal);
        } else {
          el.doorOpen = Math.min(1, Math.max(0, el.timer - BeatEmUpEngine.ELEV_DOOR_ARRIVE - 0.3) / 1.4);
        }
        // Player must walk to the top exit section of the elevator to step out onto the rooftop
        const exitCenterX = 2000 + this.viewW / 2;
        const anyExit = this.getAllPlayerEntries().some(
          ({ p }) => p.lives > 0 && Math.abs(p.x - exitCenterX) <= 95 && p.z <= this.laneTop + 38
        );
        if (el.doorOpen >= 0.85 && anyExit) {
          this.stage3Phase = 'rooftop';
          el.mode = 'none';
          this.cameraX = 3400;
          this.player.x = 3515;
          this.player.z = (this.laneTop + this.laneBottom) * 0.55;
          this.player.facing = 1;
          this.player.state = 'idle';
          this.extraPlayers.forEach((s, idx) => {
            s.player.x = 3475 - idx * 36;
            s.player.z = Math.min(this.laneBottom - 16, this.player.z + 20 * (idx + 1));
            s.player.facing = 1;
            s.player.state = 'idle';
          });
        }
      }
    }
  }

  /** seconds the rooftop exit door takes to slide into the elevator's back window as the lift slows to a stop */
  private static readonly ELEV_DOOR_ARRIVE = 2.8;

  /** Bhatbhate Bhim appears only in Stage 2 (Batches 1, 4, 7 on bike) and Stage 3 (street Batch 2 bike; elevator + rooftop on foot). */
  private getBhimModeForWave(wave: WaveZone): 'bike' | 'foot' | null {
    const idx = this.waves.indexOf(wave);
    // Stage 2: first batch, then again after every 2 cleared batches (batches 1, 4, 7) — never the boss wave
    if (this.currentStage === 2 && !wave.isBoss && idx % 3 === 0) return 'bike';
    if (this.currentStage === 3) {
      if (idx === 1) return 'bike';
      if (idx === 5 || wave.isBoss) return 'foot';
    }
    return null;
  }

  private getBhimScale(): number {
    return this.sprites.getStandardHumanScale('bhim/foot_walk1.png', 0.56) * 1.06;
  }

  private isBhimMounted(en: Enemy): boolean {
    return en.type === 'bhim' && en.bhimPhase !== undefined && en.bhimPhase !== 'ON_FOOT';
  }

  private spawnBhimBike(): void {
    const b = this.getWalkableBounds(this.cameraX + this.viewW / 2);
    const en = this.createEnemy('bhim', this.cameraX - 160, (b.minY + b.maxY) / 2);
    en.bhimPhase = 'BIKE_ATTACK';
    en.bikeHitsRemaining = 3;
    en.bikeDir = 1;
    en.bikeRunning = false;
    en.bikeTimer = 1.1;
    en.bikeHitAnim = 0;
    en.bikeHitPlayers = [];
    en.facing = 1;
    this.enemies.push(en);
    this.sound.playHarleyRev(1.6);
    this.spawnSpark(this.cameraX + this.viewW / 2, this.laneTop - 30, 'BHATBHATE BHIM! JUMP ATTACK HIM!', '#f97316');
  }

  private spawnBhimOnFoot(x: number, z: number, dropFromRoof: boolean): void {
    const en = this.createEnemy('bhim', x, z);
    en.bhimPhase = 'ON_FOOT';
    if (dropFromRoof) {
      en.yOffset = -620;
      en.vy = 160;
    }
    this.enemies.push(en);
  }

  private spawnWaveEnemies(wave: WaveZone, afterBhim = false): void {
    if (wave.machine) {
      this.spawnMachineBoss(wave.machine);
      return;
    }
    const bhimMode = afterBhim ? null : this.getBhimModeForWave(wave);
    if (bhimMode === 'bike') {
      // Solo Bike Wave: a pure 1-on-1 motorcycle showdown; the rest of the batch waits until he is knocked off
      this.spawnBhimBike();
      this.bhimDeferredWave = wave;
      return;
    }
    if (bhimMode === 'foot') {
      const inElev = this.currentStage === 3 && this.stage3Phase === 'elevator';
      const fb = this.getWalkableBounds(wave.lockX + this.viewW * 0.5);
      if (inElev) {
        this.spawnBhimOnFoot(2560, (fb.minY + fb.maxY) / 2, true);
      } else {
        const { viewRight } = this.getViewportWorldBounds();
        const bx = Math.max(viewRight, wave.lockX + this.viewW) + 110;
        this.spawnBhimOnFoot(bx, fb.minY + 150, false);
      }
    }
    const types: EnemyType[] = ['thug1', 'thug2', 'thug3', 'punk', 'kala', 'rekha', 'kalyani', 'champa'];
    const nPlayers = this.getActivePlayerCount();
    const enemyMult = nPlayers === 1 ? 1 : (nPlayers - 1) * 2;
    const maxCap = nPlayers > 1 ? 18 : MAX_ACTIVE_ENEMIES + 2;
    const targetNonBoss = Math.min(18, wave.count * enemyMult + 2);
    const count = wave.isBoss ? Math.min(MAX_ACTIVE_ENEMIES - this.enemies.length, wave.count) : Math.max(0, Math.min(maxCap - this.enemies.length, targetNonBoss));

    if (wave.isBoss) {
      this.sound.playBossMusic(this.currentStage === 5 && wave.bossKind === 'mini');
      this.sound.playSiren();
      this.bossBannerTimer = 0;
      this.bossIntroPending = true;
      const bossType: EnemyType =
        this.currentStage === 5
          ? wave.bossKind === 'mini'
            ? 'quesadilla1'
            : 'quesadilla2'
          : this.currentStage === 4
            ? 'mahanayak'
            : 'vickey';
      const { viewLeft: camLeft, viewRight: camRight } = this.getViewportWorldBounds();
      const spawnLeft = Math.min(camLeft, wave.lockX);
      const spawnRight = Math.max(camRight, wave.lockX + this.viewW);
      const bossHalfW = this.getEnemyHalfWidth(bossType);
      const bossSpawnX = spawnRight + bossHalfW + 40;
      const boss = this.createEnemy(bossType, bossSpawnX, this.getWalkableBounds(bossSpawnX).minY + 125);
      if (bossType === 'vickey' && (this.currentStage === 1 || this.currentStage === 3)) {
        // the kurta Vickey (stage 1-1, stage 3 rooftop): 30% more HP than the shared pool (the machine mini-bosses keep theirs)
        boss.hp = boss.maxHp = Math.round(boss.maxHp * BeatEmUpEngine.KTM_VICKEY_HP);
        boss.whistleCd = 7;
      }
      this.enemies.push(boss);
      if (this.currentStage === 4) this.spawnMahanayakPetCrocs(wave.lockX);
      // Always spawn 2 of Kala, Kalyani, or Rekha off-screen during the boss fight
      const ladyVillains: EnemyType[] = (['kala', 'kalyani', 'rekha', 'champa'] as EnemyType[]).sort(() => Math.random() - 0.5);
      for (let i = 0; i < Math.min(2, count - 1); i++) {
        const lt = ladyVillains[i % ladyVillains.length];
        const lHalfW = this.getEnemyHalfWidth(lt);
        const fromRight = i % 2 === 0;
        const lx = fromRight ? spawnRight + lHalfW + 40 + i * 35 : spawnLeft - lHalfW - 40 - i * 35;
        this.enemies.push(
          this.createEnemy(lt, lx, this.getWalkableBounds(lx).minY + 55 + i * 110)
        );
      }
      return;
    }

    // Shuffle enemy types and deal round-robin to minimize duplicate villains on screen
    const shuffled = [...types].sort(() => Math.random() - 0.5);
    const inElevator = this.currentStage === 3 && this.stage3Phase === 'elevator';
    for (let i = 0; i < count; i++) {
      const t = shuffled[i % shuffled.length];
      const waveBounds = this.getWalkableBounds(wave.lockX + this.viewW * 0.5);
      const sz = waveBounds.minY + 35 + ((i * 53) % Math.max(80, waveBounds.maxY - waveBounds.minY - 60));
      if (inElevator) {
        // In Stage 3 elevator, enemies drop straight down from the roof hatch
        const eb = this.elevatorXBounds(sz, 70);
        const sx = eb.min + ((i + 0.5) / Math.max(1, count)) * Math.max(0, eb.max - eb.min) + (Math.random() - 0.5) * 40;
        const en = this.createEnemy(t, sx, sz);
        en.yOffset = -540 - i * 85;
        en.vy = 160;
        this.enemies.push(en);
      } else {
        const { viewLeft: camLeft, viewRight: camRight } = this.getViewportWorldBounds();
        const spawnLeft = Math.min(camLeft, wave.lockX);
        const spawnRight = Math.max(camRight, wave.lockX + this.viewW);
        const halfW = this.getEnemyHalfWidth(t);
        const fromRight = i % 2 === 0;
        const sx = fromRight
          ? spawnRight + halfW + 40 + i * 35
          : spawnLeft - halfW - 40 - i * 35;
        this.enemies.push(this.createEnemy(t, sx, sz));
      }
    }
    if (this.gunnerQuotaWaves.has(wave)) {
      this.gunnerQuotaWaves.delete(wave);
      this.spawnGunner();
    }
    if (wave === this.stalkerWave) {
      this.stalkerWave = null;
      this.spawnStalker();
    }
  }

  private createEnemy(type: EnemyType, x: number, z: number): Enemy {
    const punkNames = [
      'MOMO BIKRAM',
      'CHOWK CHOMPER',
      'TURBO THAPA',
      'BIKASH THE BRICK',
      'CHAIYA CRUSHER',
      'DALBHAT DANNY',
      'SUMO SHYAM',
      'RAMBO RAJAN',
      'LASSI LOKESH',
      'KHUKURI KISHOR',
      'RINGROAD ROCKET',
      'GUNDRUK GANGSTER',
      'PAAN PUNCHER',
      'THAMEL THUNDER',
      'SUKUTI SLASHER',
    ];
    const bikerPunkNames = [
      'MOHAWK MADAN',
      'CHROME CHIRAG',
      'BIKER BISHNU',
      'SPARKPLUG SURAJ',
      'SPIKE SHAMBHU',
      'WHEELIE WAGLE',
      'CHOPPER CHETAN',
      'NITRO NABIN',
    ];
    const randomPunkName = () => punkNames[Math.floor(Math.random() * punkNames.length)];
    const randomBikerName = () => bikerPunkNames[Math.floor(Math.random() * bikerPunkNames.length)];
    const monkeyNames = ['SWAYAMBHU SNATCHER', 'PASHUPATI PRANKSTER', 'BANDAR BAHADUR', 'MANDIR MISCHIEF', 'BANANA BANDIT', 'PRASAD PIRATE'];
    const randomMonkeyName = () => monkeyNames[Math.floor(Math.random() * monkeyNames.length)];
    const gunnerNames = ['BUCKSHOT BHAIRAB', 'SHOTGUN SHAMSHER', 'MERC MILAN', 'PUMP-ACTION PRAKASH', 'SLUG SUNDAR'];
    const randomGunnerName = () => gunnerNames[Math.floor(Math.random() * gunnerNames.length)];
    // CPU difficulty tuned 1.5x, Boss Vickey tuned 2x
    const configs: Record<EnemyType, { name: string; hp: number; dmg: number; spd: number; score: number }> = {
      thug1: { name: randomPunkName(), hp: 105, dmg: 14, spd: 180, score: 225 },
      thug2: { name: randomPunkName(), hp: 175, dmg: 23, spd: 132, score: 360 },
      thug3: { name: randomPunkName(), hp: 130, dmg: 18, spd: 165, score: 285 },
      punk: { name: randomBikerName(), hp: 145, dmg: 20, spd: 175, score: 380 },
      kala: { name: 'KALA', hp: 105, dmg: 12, spd: 160, score: 340 },
      rekha: { name: 'REKHA', hp: 110, dmg: 13, spd: 165, score: 360 },
      kalyani: { name: 'KALYANI', hp: 108, dmg: 13, spd: 162, score: 355 },
      champa: { name: 'CHATPATE CHAMPA', hp: 112, dmg: 13, spd: 168, score: 365 },
      vickey: { name: 'VICKEY SHRESTHA', hp: 1240, dmg: 44, spd: 175, score: 5000 },
      mahanayak: { name: 'MAHANAYAK', hp: 2400, dmg: 54, spd: 205, score: 8000 },
      quesadilla1: { name: 'QUESADILLA', hp: 2880, dmg: 60, spd: 175, score: 10000 },
      quesadilla2: { name: 'TWO-HEADED QUESADILLA', hp: 2400, dmg: 70, spd: 190, score: 15000 },
      broccoli: { name: 'BROCCOLI', hp: 2800, dmg: 65, spd: 215, score: 25000 },
      wakanda: { name: 'WAKANDA', hp: 1500, dmg: 38, spd: 150, score: 12000 },
      bearbahadur: { name: 'BEAR BAHADUR BAZOOKA', hp: 1500, dmg: 34, spd: 145, score: 12000 },
      bhim: { name: 'BHATBHATE BHIM', hp: 390, dmg: 28, spd: 176, score: 2500 }, // tough biker: ~1.3x a heavy goon
      monkey: { name: randomMonkeyName(), hp: 150, dmg: 9, spd: 255, score: 300 }, // fast temple macaque (tough enough to need a real combo)
      gunner: { name: randomGunnerName(), hp: 85, dmg: 16, spd: 125, score: 650 }, // 3D mercenary shotgunner (ranged)
      stalker: { name: 'IRON STALKER', hp: 1000, dmg: 26, spd: 90, score: 4000 }, // Stage 4 mid-boss (live 3D robot)
      machine: { name: 'HEAVY MACHINE', hp: 1240, dmg: 44, spd: 120, score: 6000 }, // Stage 1-1 / 2-1 mini-boss (HP = Boss Vickey's pool)
    };
    const c = configs[type];
    const isAgileLady = type === 'kala' || type === 'rekha' || type === 'kalyani' || type === 'champa';
    const isBoss = this.isBossType(type);
    const nPlayers = this.getActivePlayerCount();
    const bossHpMult = isBoss ? this.bossHpMult(nPlayers) : 1;
    const bossDiffMult = isBoss && nPlayers > 1 ? 1 + (nPlayers - 1) * 0.5 : 1;
    const hp = Math.round(c.hp * bossHpMult);
    const dmg = Math.round(c.dmg * bossDiffMult);
    const spd = Math.round(c.spd * (isBoss && nPlayers > 1 ? Math.min(1.9, 1 + (nPlayers - 1) * 0.25) : 1));
    return {
      id: `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      name: c.name,
      x,
      z,
      yOffset: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      facing: x > this.player.x ? -1 : 1,
      hp,
      maxHp: hp,
      hpPlayers: isBoss ? nPlayers : undefined,
      state: 'idle',
      stateTimer: 0,
      animTime: 0,
      invulnTimer: 0,
      hitFlash: 0,
      armor: 0,
      aiCooldown: (isAgileLady ? 0.65 + Math.random() * 0.45 : 0.4 + Math.random() * 0.5) / bossDiffMult,
      attackHitPlayer: false,
      scoreValue: c.score,
      damage: dmg,
      speed: spd,
    };
  }

  /** Stage 3 elevator / rooftop walls (same as the player clamp): no enemy walks or is knocked outside them. */

  // ===== Stage 1 far backdrop: KING PAKODA hovering over the distant Himalayas =====

  /** Torso point of the aligned 300x280 King Pakoda frames (every frame shares it). */
  private static readonly KING_PAKODA_TORSO = { x: 181.6, y: 196.9 };
  private kingPakodaFrames: { w: number; canvases: HTMLCanvasElement[] } | null = null;

  // ---- GPU reset recovery (mobile): a GPU process reset wipes every cached canvas and WebGL layer ----
  private gpuCheckAt = 0;
  private gpuLostSeen = false;
  private lastGpuRecovery = -1e9;
  private gpuWatched = new WeakSet<HTMLCanvasElement>();

  /** Polled ~1x/s from the loop: notices lost 2D / WebGL contexts and rebuilds everything once the GPU is back. */
  private checkGpuHealth(): void {
    const now = performance.now();
    if (now < this.gpuCheckAt) return;
    this.gpuCheckAt = now + 1000;
    // a 3D renderer's context lost / restored, or every 2D canvas wiped: also covers the jet / run & gun stages
    if (consumeGpuReset()) this.gpuLostSeen = true;
    const glLayers = [this.foliage3d, this.mountains123, this.urbanRoad, this.chitwan3d, this.stage5World3d];
    for (const l of glLayers) {
      if (l && !this.gpuWatched.has(l.canvas)) {
        this.gpuWatched.add(l.canvas);
        const c = l.canvas;
        c.addEventListener('webglcontextlost', () => {
          // only layers still in use count (old ones are released on purpose during a rebuild)
          if ([this.foliage3d, this.mountains123, this.urbanRoad, this.chitwan3d, this.stage5World3d].some((x) => x?.canvas === c)) this.gpuLostSeen = true;
        });
      }
    }
    if (this.ctx.isContextLost?.()) {
      this.gpuLostSeen = true;
      return; // wait for the browser to hand the context back
    }
    const glLost = glLayers.some((l) => l?.isContextLost()) || this.waterShader.isContextLost() || this.distantWaterShader.isContextLost();
    if (!this.gpuLostSeen && !glLost) return;
    if (now - this.lastGpuRecovery < 4000) return; // never thrash if the GPU keeps dropping contexts
    this.recoverFromGpuReset();
  }

  /** Throw away every cached canvas and WebGL layer; all of them rebuild on their next draw. */
  private gpuRecoveries = 0;
  /** ?diag=1: a small readout of GPU / audio health, for phones without a console. A fixed HTML strip at the very
   *  top of the screen, above everything (the comms box / touch dock covered the old canvas text). */
  private diagEl: HTMLDivElement | null = null;
  private diagAt = 0;
  private drawDiag(): void {
    const now = performance.now();
    if (now < this.diagAt) return;
    this.diagAt = now + 250;
    if (!this.diagEl) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;left:0;right:0;top:env(safe-area-inset-top,0);z-index:2147483646;pointer-events:none;' +
        'background:rgba(0,0,0,.78);color:#4ade80;font:10px/1.35 monospace;padding:3px 6px;white-space:pre-wrap;word-break:break-all';
      document.body.appendChild(el);
      this.diagEl = el;
    }
    this.diagEl.textContent = [
      `gl lost ${gpuStats.glLost} restored ${gpuStats.glRestored} wipes ${gpuStats.wipes} recoveries ${this.gpuRecoveries}`,
      `${guardReadout()} sprites ${Math.round(this.sprites.heldMB)}MB`,
      this.sound.diagnostics(),
      `2d lost:${this.ctx.isContextLost?.() ?? '?'} stage:${this.currentStage}${this.shmup ? ' shmup' : ''} fps:${Math.round(1000 / Math.max(1, this.frameTimeAvg))}`,
    ].join('\n');
  }

  /** iPhones: a stage or section begins behind its loading screen, so everything painted for the one before goes (each
   *  piece is painted again when it is next drawn, exactly as after a GPU reset). It used to pile up from stage to stage. */
  private dropPaintedCaches(): void {
    if (!LEAN_PICTURES) return;
    this.sprites.releaseAll();
    resetCanvasCaches();
    this.filteredImageCache.clear();
    this.silhouetteCache.clear();
    this.vehRimCache.clear();
    this.craterBlendCache.clear();
    this.blastSprites.clear();
    this.kingPakodaFrames = null;
  }

  private recoverFromGpuReset(): void {
    this.gpuRecoveries++;
    this.lastGpuRecovery = performance.now();
    this.gpuLostSeen = false;
    if (guardGpuReset()) this.callbacks.onGraphicsSettingsChanged?.(); // (the layers below are rebuilt with it)
    console.warn('[engine] GPU context reset detected: rebuilding cached canvases and 3D layers');
    resetCanvasCaches();
    this.sound.recoverMusic();
    // Safari never repaints page elements that only move (the joystick knob lost its gradient): rebuild their layers
    for (const id of ['touch-controls', 'ui-overlay']) {
      const el = document.getElementById(id);
      if (!el) continue;
      const d = el.style.display;
      el.style.display = 'none';
      void el.offsetHeight;
      el.style.display = d;
    }
    this.filteredImageCache.clear();
    this.vehRimCache.clear();
    this.craterBlendCache.clear();
    this.blastSprites.clear();
    this.kingPakodaFrames = null;
    this.waterMirrorCanvas = null;
    this.vehReflCanvas = null;
    this.vehSpecCanvas = null;
    this.cloudShadowCanvas = null;
    this.weather.rebakeCanvases();

    // free the old WebGL contexts right away so phones near their context limit don't drop the new ones
    for (const l of [this.foliage3d, this.mountains123, this.urbanRoad, this.chitwan3d, this.stage5World3d]) {
      try {
        (l as unknown as { renderer?: { forceContextLoss(): void } | null } | null)?.renderer?.forceContextLoss();
      } catch {
        /* already lost */
      }
    }
    const stage = this.currentStage;
    this.foliage3d = new Foliage3DEngine();
    this.foliage3d.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    this.setTreeGround();
    this.foliage3d.configureStage(stage as 1 | 2 | 3 | 4 | 5);
    this.waterShader = new RetroWaterShader();
    this.distantWaterShader = new RetroWaterShader();
    if (this.mountains123) {
      this.mountains123.dispose();
      this.mountains123 = new Stage123Mountains3D();
      this.mountains123.resize(this.viewW, this.viewH, this.laneTop);
      if (stage === 1 || stage === 2 || stage === 3) this.mountains123.configureStage(stage);
    }
    if (this.urbanRoad) {
      this.urbanRoad.dispose();
      this.urbanRoad = hasForestStreet(this.currentStage) ? new ForestRoad3D(this.currentStage) : new UrbanRoad3D();
      this.urbanRoad.resize(this.viewW, this.viewH, this.laneTop);
    }
    if (this.chitwan3d) {
      this.chitwan3d.dispose();
      this.chitwan3d = new ChitwanWorld3D();
      this.chitwan3d.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
    }
    if (this.stage5World3d) {
      this.stage5World3d.dispose();
      this.stage5World3d = new Stage5World3D();
      this.stage5World3d.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
      if (this.stage5CavePhase === 'cave_fight') this.stage5World3d.enterIcyCave(this.cameraX + this.viewW * 0.5);
    }
  }
  private readonly drawKingPakodaBackdrop = (): void => this.drawKingPakoda();
  /** Set the moment Vickey falls: King Pakoda flies off to the left (the UFO swoops in from the upper right). */
  private kingPakodaLeave: { t0: number; x: number; y: number } | null = null;
  /** Seconds King Pakoda has actually been on screen (the airport intro doesn't count), for the one-time bubble. */
  private kingPakodaOnScreen = 0;
  private kingPakodaLastT = -1;

  private isStage1BossDefeated(): boolean {
    return (
      !!this.bossTransform ||
      !!this.bossDeadAlienPos ||
      !!this.ufoAbduction ||
      this.bossCutscene?.mode === 'outro' ||
      this.enemies.some((e) => e.type === 'vickey' && e.hp <= 0)
    );
  }

  /** Frames pre-scaled + mist-tinted once into offscreen canvases (no per-frame filters or pixel reads). */
  private getKingPakodaFrames(drawW: number): HTMLCanvasElement[] | null {
    const w = Math.round(drawW);
    if (this.kingPakodaFrames && this.kingPakodaFrames.w === w) return this.kingPakodaFrames.canvases;
    const canvases: HTMLCanvasElement[] = [];
    for (let i = 0; i < 8; i++) {
      const img = this.sprites.get(`king_pakoda/kp_${i}.png`);
      if (!img || !img.naturalWidth) return null;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = Math.round((img.height / img.width) * w);
      const cx = c.getContext('2d');
      if (!cx) return null;
      cx.drawImage(img, 0, 0, c.width, c.height);
      // Himalayan distance haze: cool blue-violet wash over the gold, only where he is opaque
      cx.globalCompositeOperation = 'source-atop';
      cx.fillStyle = 'rgba(120, 128, 190, 0.28)';
      cx.fillRect(0, 0, c.width, c.height);
      canvases.push(c);
    }
    this.kingPakodaFrames = { w, canvases };
    return canvases;
  }

  private drawKingPakoda(): void {
    if (this.currentStage !== 1) return;
    const compact = this.viewW < 760;
    const drawW = compact ? 132 : 158;
    const frames = this.getKingPakodaFrames(drawW);
    if (!frames) return;
    const ctx = this.ctx;
    const t = this.elapsed;
    this.kpSkyRects = [];
    if (this.kingPakodaLastT >= 0) this.kingPakodaOnScreen += Math.max(0, Math.min(0.1, t - this.kingPakodaLastT));
    this.kingPakodaLastT = t;
    // Ultra-slow deep-horizon drift across the whole stage (never leaves the screen) + a lazy patrol sway
    const prog = Math.max(0, Math.min(1, this.cameraX / Math.max(1, WORLD_WIDTH - this.viewW)));
    let baseX = this.viewW * (0.74 - prog * 0.4) + Math.sin(t * 0.23) * this.viewW * 0.05;
    let baseY = Math.max(this.laneTop * 0.42, this.isMobilePortrait ? 190 : 150) + Math.sin(t * 0.31) * 6;

    // Vickey defeated: fly away to the LEFT and up, opposite the UFO's upper-right approach
    if (!this.kingPakodaLeave && this.isStage1BossDefeated()) this.kingPakodaLeave = { t0: t, x: baseX, y: baseY };
    const leave = this.kingPakodaLeave;
    let alpha = 0.88;
    let FPS = 11;
    if (leave) {
      const LEAVE_DUR = 2.6;
      const lp = Math.max(0, (t - leave.t0) / LEAVE_DUR);
      if (lp >= 1) return;
      const ease = lp * lp;
      const s0 = frames[0].width / 300;
      const offLeft = -BeatEmUpEngine.KING_PAKODA_TORSO.x * s0 - 40; // mirrored: his far edge sits torsoX*s right of the torso
      baseX = leave.x + (offLeft - leave.x) * ease;
      baseY = leave.y - (this.isMobilePortrait ? 70 : 90) * ease;
      FPS = 16; // harder wingbeats for the getaway
      alpha = 0.88 * (lp > 0.8 ? (1 - lp) / 0.2 : 1);
    }

    const cyc = (((t * FPS) % 8) + 8) % 8; // elapsed can dip below 0 right after a stage starts
    const frame = Math.min(7, Math.floor(cyc));
    // Wingbeat-synced lift: rises on the downstroke (frames 5-7), sinks while the wings come up
    const lift = -Math.sin(((cyc - 4.5) / 8) * Math.PI * 2) * 5;
    const c = frames[frame];
    const s = c.width / 300;
    const left = baseX - BeatEmUpEngine.KING_PAKODA_TORSO.x * s;
    const top = baseY + lift - BeatEmUpEngine.KING_PAKODA_TORSO.y * s;
    // no-fly box for the sky traffic (planes / helicopters keep clear of him), trimmed to his wings + body
    this.kpSkyRects.push({ x0: left + c.width * 0.06, y0: top + c.height * 0.2, x1: left + c.width * 0.94, y1: top + c.height * 0.98 });
    ctx.save();
    ctx.globalAlpha = alpha;
    if (leave) {
      // mirrored around his torso so the heads lead the way left
      ctx.translate(baseX, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(c, -BeatEmUpEngine.KING_PAKODA_TORSO.x * s, top);
    } else {
      ctx.drawImage(c, left, top);
    }
    ctx.restore();

    // Arcade comic speech bubble: said ONCE, early in the stage (7s), never repeated
    const bt = this.kingPakodaOnScreen - 1.0;
    if (!leave && bt >= 0 && bt < 7) {
      const pop = Math.min(1, bt / 0.18);
      const fade = bt > 6.6 ? Math.max(0, (7 - bt) / 0.4) : 1;
      this.drawKingPakodaBubble(left + c.width * 0.5, top + c.height * 0.22, left, left + c.width, compact, pop, fade);
    }
  }

  private drawKingPakodaBubble(headX: number, headY: number, spriteL: number, spriteR: number, compact: boolean, pop: number, fade: number): void {
    const ctx = this.ctx;
    const lines = ['SOMEONE IS WAITING YOU', 'FURTHER DOWN THIS MISSION'];
    const fs = compact ? 7 : 9;
    ctx.save();
    ctx.font = `${fs}px "Press Start 2P", monospace`;
    const textW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const pad = compact ? 7 : 9;
    const bw = textW + pad * 2;
    const bh = fs * 4.4 + pad * 2;
    // Bubble sits beside him at head height (left if there is room, else right); the tail points at the heads
    const onLeft = spriteL + 20 - bw >= 8;
    const bx = onLeft ? spriteL + 20 - bw : Math.min(this.viewW - bw - 8, spriteR - 20);
    const by = Math.max(this.isMobilePortrait ? 100 : 128, headY - bh * 0.85);
    this.kpSkyRects.push({ x0: bx - 4, y0: by - 4, x1: bx + bw + 4, y1: by + bh + 4 });
    ctx.globalAlpha = fade;
    ctx.translate(bx + bw / 2, by + bh / 2);
    const sc = 0.7 + 0.3 * pop + (pop < 1 ? Math.sin(pop * Math.PI) * 0.08 : 0);
    ctx.scale(sc, sc);
    ctx.translate(-(bx + bw / 2), -(by + bh / 2));
    const tipX = headX;
    const tipY = headY;
    const edgeX = onLeft ? bx + bw - 2 : bx + 2;
    const midY = by + bh * 0.62;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0b0b10';
    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.moveTo(edgeX, midY - 8);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(edgeX, midY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const r = 9;
    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    ctx.arcTo(bx + bw, by, bx + bw, by + bh, r);
    ctx.arcTo(bx + bw, by + bh, bx, by + bh, r);
    ctx.arcTo(bx, by + bh, bx, by, r);
    ctx.arcTo(bx, by, bx + bw, by, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // cover the tail seam
    ctx.fillRect(onLeft ? edgeX - 4 : edgeX, midY - 6, 4, 12);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dc2626';
    ctx.fillText('KING PAKODA:', bx + pad, by + pad + fs);
    ctx.fillStyle = '#111827';
    ctx.fillText(lines[0], bx + pad, by + pad + fs * 2.6);
    ctx.fillText(lines[1], bx + pad, by + pad + fs * 3.9);
    ctx.restore();
  }

  /**
   * Stage 3 elevator cabin floor edges in world x at depth z. Mirrors renderStage3Elevator's trapezoid
   * (back edge viewW*0.22..0.78 at laneTop, full width at viewH) so it holds on any screen aspect.
   */
  private elevatorXBounds(z: number, margin = 42): { min: number; max: number } {
    const winX = this.viewW * 0.22;
    const t = Math.max(0, Math.min(1, (z - this.laneTop) / Math.max(1, this.viewH - this.laneTop)));
    const inset = winX * (1 - t) + margin;
    return { min: this.cameraX + inset, max: this.cameraX + this.viewW - inset };
  }

  private stage3ZoneX(): { min: number; max: number } | null {
    if (this.currentStage !== 3) return null;
    if (this.stage3Phase === 'elevator') return { min: this.cameraX, max: this.cameraX + this.viewW };
    if (this.stage3Phase === 'rooftop') return { min: 3425, max: 4460 };
    return null;
  }

  private clampStage3Enemies(): void {
    const zone = this.stage3ZoneX();
    if (!zone) return;
    const elevator = this.stage3Phase === 'elevator';
    const clampOne = (en: Enemy) => {
      // Rooftop enemies walk in from off-screen: the walls apply once they are inside
      if (!elevator && !en.inStage3Zone) {
        if (en.x >= zone.min && en.x <= zone.max) en.inStage3Zone = true;
        else return;
      }
      en.x = Math.max(zone.min, Math.min(zone.max, en.x));
      if (en.yOffset >= 0 || elevator) {
        const b = this.getWalkableBounds(en.x);
        en.z = Math.max(b.minY + 12, Math.min(b.maxY - 10, en.z));
      }
      if (elevator) {
        const eb = this.elevatorXBounds(en.z);
        en.x = Math.max(eb.min, Math.min(eb.max, en.x));
      }
    };
    for (const en of this.enemies) clampOne(en);
    for (const body of this.corpses) clampOne(body);
  }

  private updateEnemies(dt: number): void {
    const aliveList = this.getAllPlayerEntries()
      .map((e) => e.p)
      .filter((pl) => pl.lives > 0);
    const bossWave = this.waves.find((w) => w.spawned && !w.cleared && w.isBoss);
    const targetCounts = new Map<string, number>();
    for (const other of this.enemies) {
      if (other.hp > 0 && other.targetPlayerId) {
        targetCounts.set(other.targetPlayerId, (targetCounts.get(other.targetPlayerId) ?? 0) + 1);
      }
    }

    // Track each player's horizontal velocity and combo endings for goon retreat decisions
    for (const pl of aliveList) {
      const t = this.goonAiTrack.get(pl.id) ?? { x: pl.x, vx: 0, wasSwinging: false, comboEndTimer: 0 };
      const instVx = dt > 0 ? (pl.x - t.x) / dt : 0;
      t.vx = t.vx * 0.8 + Math.max(-600, Math.min(600, instVx)) * 0.2;
      t.x = pl.x;
      const swinging = ['punch1', 'punch2', 'punch3', 'kick', 'special', 'airAttack', 'airPunch'].includes(pl.state);
      t.comboEndTimer = t.wasSwinging && !swinging ? 0.35 : Math.max(0, t.comboEndTimer - dt);
      t.wasSwinging = swinging;
      this.goonAiTrack.set(pl.id, t);
    }

    this.attackTokenCache.clear();
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      const isBoss = en.type === 'vickey' || en.type === 'mahanayak';
      // Keep bosses inside the arena once their intro walk-in has completed
      if (bossWave && isBoss && !this.bossIntroPending) {
        const m = this.isMobilePortrait ? 80 : 45;
        en.x = Math.max(bossWave.lockX + m, Math.min(bossWave.lockX + this.viewW - m, en.x));
      }

      en.targetTimer = (en.targetTimer ?? 0) - dt;
      en.tacticTimer = (en.tacticTimer ?? 0) - dt;

      let p = this.player;
      if (aliveList.length > 0) {
        const currentTarget = en.targetPlayerId ? aliveList.find((pl) => pl.id === en.targetPlayerId) : undefined;
        if (!currentTarget || (aliveList.length > 1 && en.targetTimer <= 0)) {
          if (currentTarget) {
            targetCounts.set(currentTarget.id, Math.max(0, (targetCounts.get(currentTarget.id) ?? 1) - 1));
          }
          let bestPl = aliveList[0];
          let bestScore = Infinity;
          for (const cand of aliveList) {
            const count = targetCounts.get(cand.id) ?? 0;
            const dist = Math.hypot(cand.x - en.x, (cand.z - en.z) * 1.4);
            const score = count * 240 + dist * 0.35 + Math.random() * 280;
            if (score < bestScore) {
              bestScore = score;
              bestPl = cand;
            }
          }
          p = bestPl;
          en.targetPlayerId = p.id;
          targetCounts.set(p.id, (targetCounts.get(p.id) ?? 0) + 1);
          en.targetTimer = isBoss ? 2.0 + Math.random() * 1.6 : 1.8 + Math.random() * 1.8;
        } else {
          p = currentTarget;
        }
      }

      if (!en.flankSide || en.tacticTimer <= 0) {
        let leftCount = 0;
        let rightCount = 0;
        for (const other of this.enemies) {
          if (other === en || other.hp <= 0 || other.state === 'down' || other.state === 'falling') continue;
          if (other.targetPlayerId === p.id) {
            if (other.x < p.x) leftCount++;
            else rightCount++;
          }
        }
        if (leftCount < rightCount) en.flankSide = -1;
        else if (rightCount < leftCount) en.flankSide = 1;
        else en.flankSide = Math.random() < 0.5 ? -1 : 1;
        en.flankZ = ((i % 5) - 2) * 11 + (Math.random() - 0.5) * 10;
        en.strafeDir = Math.random() < 0.5 ? 1 : -1;
        en.tacticTimer = 1.4 + Math.random() * 1.4;
      }
      const isAgileLady = en.type === 'kala' || en.type === 'rekha' || en.type === 'kalyani' || en.type === 'champa';
      en.animTime += dt;
      if (en.hitFlash > 0) en.hitFlash -= dt;
      if (en.aiCooldown > 0) en.aiCooldown -= dt;
      if (this.isBhimMounted(en)) {
        this.updateBhimBike(en, aliveList, dt);
        continue;
      }
      if (this.policeStomp && this.policeStomp.en === en && this.updatePoliceStompQ(en, dt)) continue;
      if (en.type === 'stalker') {
        // moved by updateStalker; its wreck stays on the road
        if (en.hp <= 0) {
          this.stalker.die();
          this.spawnSpark(en.x, en.z - 200, 'ROBOT DESTROYED!', '#facc15');
          this.enemies.splice(i, 1);
        }
        continue;
      }
      if (en.machine) {
        if (this.updateMachineAI(en, aliveList, dt)) this.enemies.splice(i, 1);
        continue;
      }

      // Smooth vertical jump arc / roof-drop physics for airborne enemies
      if (en.yOffset < 0 || en.vy < 0) {
        en.vy += GRAVITY * dt;
        en.yOffset += en.vy * dt;
        if (en.yOffset >= 0) {
          en.yOffset = 0;
          en.vy = 0;
          if (this.isInChitwanRiver(en.x, en.z)) {
            this.spawnRiverSplash(en.x, en.z, 9);
          }
        }
      }
      if (en.yOffset < 0 && en.state === 'idle') {
        continue;
      }

      if (this.bossIntroPending) {
        if (this.isBossType(en.type)) {
          const dxIntro = p.x - en.x;
          const dzIntro = p.z - en.z;
          en.facing = dxIntro >= 0 ? 1 : -1;
          en.state = 'walk';
          en.x += Math.sign(dxIntro) * 155 * dt;
          if (Math.abs(dzIntro) > 8) en.z += Math.sign(dzIntro) * 75 * dt;
          const introB = this.getWalkableBounds(en.x);
          en.z = Math.max(introB.minY + 12, Math.min(introB.maxY - 10, en.z));
          const onScreen = en.x <= this.cameraX + this.viewW - 130;
          if (onScreen && Math.abs(dxIntro) <= 220) {
            this.bossIntroPending = false;
            en.state = 'idle';
            p.state = 'idle';
            this.bossCutscene = { mode: 'intro', step: 0, animTime: 0, popTime: 0 };
          }
          continue;
        } else if (en.state !== 'falling' && en.state !== 'down') {
          en.state = 'idle';
          en.facing = p.x >= en.x ? 1 : -1;
          continue;
        }
      }
      // the final-KO cinematic: anyone still standing about just watches the heroes celebrate (no attacks)
      if (this.heroesInCinematic() && en.hp > 0 && en.state !== 'falling' && en.state !== 'down') {
        en.state = 'idle';
        en.vx = 0;
        continue;
      }

      if (en.state === 'falling') {
        en.x += en.vx * dt;
        if (en.hp > 0) {
          const activeWave = this.waves.find((w) => w.spawned && !w.cleared);
          const eMinX = activeWave ? activeWave.lockX + 35 : this.cameraX + 25;
          const eMaxX = activeWave ? activeWave.lockX + this.viewW - 35 : (this.currentStage === 5 ? STAGE5_WORLD_MAX : this.currentStage === 4 ? CHITWAN_WORLD_MAX : WORLD_WIDTH) - 40;
          en.x = Math.max(eMinX, Math.min(eMaxX, en.x));
        }
        const fallB = this.getWalkableBounds(en.x);
        en.z = Math.max(fallB.minY + 12, Math.min(fallB.maxY - 10, en.z));
        en.stateTimer -= dt;
        if (en.stateTimer <= 0) {
          if (en.type === 'mahanayak' && en.hp <= 0) {
            // Mahanayak is never killed — he gets back up and brushes himself off
            en.state = 'idle';
            en.yOffset = 0;
            en.vy = 0;
            en.vx = 0;
          } else {
            this.enemyLanded(en);
          }
        }
        continue;
      }

      if (en.state === 'down') {
        if (this.isBossType(en.type) && en.hp <= 0 && this.bossOutroDelayTimer > 0) {
          continue;
        }
        if (en.hp <= 0 && (en.type === 'broccoli' || this.isCaveCoBoss(en.type))) {
          continue; // cave bosses stay down as corpses until the UFO extracts them
        }
        en.stateTimer -= dt;
        if (en.stateTimer <= 0) {
          if (en.hp <= 0) {
            this.enemies.splice(i, 1);
            this.leaveCorpse(en);
          } else {
            en.state = 'idle';
            en.aiCooldown = 0.45 / (this.isBossType(en.type) ? AI_TEMPO : GOON_TEMPO);
          }
        }
        continue;
      }

      if (en.state === 'hurt') {
        en.stateTimer -= dt;
        if (en.stateTimer <= 0) en.state = 'idle';
        continue;
      }

      if (this.isCaveCoBoss(en.type)) {
        this.updateCaveCoBossAI(en, p, dt);
        continue;
      }

      // Stage 1 traffic hazard: drop the attack and run out of the vehicle's lane; once clear, fight on as usual
      // (updateHazardDodge keeps them on the safe side until it has passed)
      if (en.hazardDodgeZ !== undefined && !en.hazardSafe && en.yOffset >= 0) {
        const dzD = en.hazardDodgeZ - en.z;
        if (Math.abs(dzD) > 3) {
          en.state = 'walk';
          en.armor = 0;
          en.attackHitPlayer = false;
          en.z += Math.sign(dzD) * Math.min(Math.abs(dzD), Math.max(150, en.speed) * 1.5 * dt);
          en.facing = p.x >= en.x ? 1 : -1;
          const hb = this.getWalkableBounds(en.x);
          en.z = Math.max(hb.minY + 12, Math.min(hb.maxY - 10, en.z));
          continue;
        }
        en.hazardSafe = true;
      }

      if (en.type === 'monkey') {
        this.updateMonkeyAI(en, p, dt);
        continue;
      }
      if (en.type === 'gunner') {
        this.updateGunnerAI(en, p, dt);
        continue;
      }

      const dx = p.x - en.x;
      const dz = p.z - en.z;

      if (en.state === 'windup') {
        en.stateTimer -= dt;
        if (en.stateTimer <= 0) {
          if (en.type === 'quesadilla1' || en.type === 'quesadilla2') {
            if (en.armor === 1) {
              // Finishing 1.0s telegraphed foot raise -> Ground Stomp Slam!
              en.state = 'slam';
              en.stateTimer = 0.55;
            } else {
              const r = Math.random();
              if (Math.abs(dx) > 145 || r < 0.38) {
                en.state = 'special'; // Fire Breath
                en.stateTimer = FIRE_BREATH_TIME;
                en.armor = 1;
                this.sound.playWhoosh();
              } else {
                en.state = 'kick'; // Heavy Kick
                en.stateTimer = 0.52;
                en.armor = 1;
              }
            }
          } else if (en.type === 'broccoli') {
            const r = Math.random();
            if (Math.abs(dx) > 190 && r < 0.52) {
              en.state = 'flying';
              en.stateTimer = 0.62;
              en.vy = -520;
              en.yOffset = -1;
              en.armor = 1;
              this.sound.playWhoosh();
            } else if (Math.abs(dx) > 140 && r < 0.78) {
              en.state = 'slam';
              en.stateTimer = 0.52;
              en.armor = 1;
              this.sound.playWhoosh();
            } else {
              en.state = 'punch';
              en.stateTimer = 0.36;
            }
          } else if ((en.type === 'vickey' || en.type === 'mahanayak') && Math.random() < 0.48) {
            en.state = Math.abs(dx) > 170 ? 'charge' : en.type === 'mahanayak' ? 'kick' : this.isKtmVickey(en) && Math.random() < 0.5 ? 'kick' : 'slam';
            en.stateTimer = en.state === 'charge' ? 0.65 : 0.48;
          } else if (en.type === 'mahanayak') {
            const r = Math.random();
            en.state = r < 0.38 ? 'punch' : r < 0.74 ? 'kick' : 'flying';
            en.stateTimer = en.state === 'flying' ? 0.56 : 0.44;
            en.armor = 1;
            if (en.state === 'flying') {
              en.vy = -440;
              en.yOffset = -1;
            }
          } else if (isAgileLady) {
            const r = Math.random();
            if ((Math.abs(dx) > 115 && r < 0.34) || r < 0.14) {
              en.state = 'flying';
              en.stateTimer = 0.56;
              en.vy = -440;
              en.yOffset = -1;
            } else if (r < 0.42) {
              en.state = 'kick';
              en.stateTimer = 0.4;
            } else if (r < 0.68) {
              en.state = 'baton';
              en.stateTimer = 0.4;
            } else if (r < 0.84) {
              en.state = 'sweep';
              en.stateTimer = 0.38;
            } else {
              en.state = 'punch';
              en.stateTimer = 0.36;
            }
          } else if (en.type === 'punk') {
            en.state = Math.random() < 0.52 ? 'punch' : 'kick';
            en.stateTimer = en.state === 'kick' ? 0.42 : 0.36;
          } else {
            en.state = 'punch';
            en.stateTimer = 0.32;
          }
          en.animTime = 0;
          en.attackHitPlayer = false;
        }
        continue;
      }

      if (this.isKtmVickey(en) && this.updateKtmVickeyWhistle(en, p, dt)) continue;

      if (['punch', 'kick', 'baton', 'sweep', 'flying', 'slam', 'charge', 'special'].includes(en.state)) {
        const isQuesadilla = en.type === 'quesadilla1' || en.type === 'quesadilla2';
        en.stateTimer -= dt;
        if (en.state === 'charge') {
          en.x += en.facing * 420 * dt;
          en.armor = 1;
        } else if (en.state === 'flying') {
          en.x += en.facing * (en.type === 'broccoli' ? 320 : en.leapSpeed ?? 245) * dt;
          const activeWave = this.waves.find((w) => w.spawned && !w.cleared);
          const eMinX = activeWave ? activeWave.lockX + 35 : this.cameraX + 25;
          const eMaxX = activeWave ? activeWave.lockX + this.viewW - 35 : (this.currentStage === 5 ? STAGE5_WORLD_MAX : this.currentStage === 4 ? CHITWAN_WORLD_MAX : WORLD_WIDTH) - 40;
          en.x = Math.max(eMinX, Math.min(eMaxX, en.x));
          if (en.type === 'broccoli' && en.yOffset >= 0 && en.animTime > 0.25 && en.armor === 1) {
            en.armor = 0;
            this.screenShake = 10;
            this.sound.playSlam();
            this.spawnSpark(en.x, en.z - 20, 'ANCIENT SLAM!', '#38bdf8');
          }
        } else if (en.state === 'slam') {
          en.armor = 1;
          const triggerT = isQuesadilla ? STOMP_LANDS : 0.25;
          if (en.animTime >= triggerT && en.animTime <= triggerT + 0.12 && !en.attackHitPlayer) {
            this.screenShake = isQuesadilla ? 18 : 10;
            this.sound.playSlam();
            for (let si = 0; si <= this.extraPlayers.length; si++) this.rumbleSlot(si, 0.55, 0.7, 150); // the ground shakes for everyone
            this.spawnSpark(
              en.x + en.facing * 40,
              en.z - 20,
              isQuesadilla ? 'EARTHQUAKE STOMP!' : en.type === 'broccoli' ? 'ANCIENT SURGE!' : 'GROUND SLAM!',
              en.type === 'broccoli' ? '#38bdf8' : '#ef4444'
            );
          }
        }

        // Hit check against player
        const isBoss = this.isBossType(en.type);
        const reach =
          en.state === 'special' && isQuesadilla
            ? 300
            : en.state === 'slam'
              ? en.type === 'broccoli'
                ? 230
                : 145
              : en.state === 'kick' && isQuesadilla
                ? 155
                : en.state === 'baton' || en.state === 'flying'
                  ? en.type === 'broccoli'
                    ? 195
                    : 96
                  : en.type === 'broccoli'
                    ? 185
                    : isBoss
                      ? 122
                      : 78;
        const zTol = isQuesadilla && en.state === 'special' ? 80 : en.type === 'broccoli' ? Z_HIT_TOLERANCE + 22 : Z_HIT_TOLERANCE;
        if (
          !en.attackHitPlayer &&
          p.invulnTimer <= 0 &&
          !['down', 'falling'].includes(p.state) &&
          (isQuesadilla && en.state === 'slam'
            ? stompHits(en.animTime, dx * en.facing, dz, p.yOffset)
            : Math.abs(dz) <= zTol && Math.abs(dx) <= reach && (en.state === 'slam' || dx * en.facing >= -15))
        ) {
          en.attackHitPlayer = true;
          this.incomingKick = en.state === 'kick' || en.state === 'sweep';
          this.damagePlayer(
            en.damage,
            en.facing,
            en.state === 'slam' || en.state === 'charge' || en.state === 'flying' || en.state === 'sweep' || (isQuesadilla && (en.state === 'kick' || en.state === 'special')),
            p
          );
        }

        if (en.stateTimer <= 0) {
          const stomped = isQuesadilla && en.state === 'slam';
          en.state = 'idle';
          en.armor = 0;
          en.yOffset = 0;
          en.vy = 0;
          en.aiCooldown = (stomped ? STOMP_REST : isQuesadilla ? 0.35 : en.type === 'mahanayak' ? 0.24 : en.type === 'vickey' ? 0.35 : isAgileLady ? 0.85 + Math.random() * 0.35 : 0.55) / (this.isBossType(en.type) ? AI_TEMPO : GOON_TEMPO);
          en.leapSpeed = undefined;
        }
        continue;
      }

      // Approach AI (deadzone on dx prevents rapid left/right sprite flipping near player)
      if (Math.abs(dx) > 26) {
        en.facing = dx > 0 ? 1 : -1;
      }
      const isBossApproach = this.isBossType(en.type);
      const isQuesadillaApproach = en.type === 'quesadilla1' || en.type === 'quesadilla2';
      const desiredDist = isQuesadillaApproach ? 140 : isBossApproach ? 92 : en.type === 'kalyani' ? 84 : isAgileLady ? 76 : 68;
      const flankSide = en.flankSide ?? (en.x < p.x ? -1 : 1);
      // Attack Slot System: max 2 enemies hold active attack slots per player (left & right flanks);
      // additional enemies enter a circling/taunting state at a safe distance until a slot opens.
      const hasAttackSlot = isBossApproach || this.getAttackTokens(p).has(en);
      // allocation-free count (this runs per enemy, per frame)
      let activeAttackers = 0;
      for (const other of this.enemies) {
        if (other === en || other.hp <= 0 || other.targetPlayerId !== p.id) continue;
        if (ATTACKING_STATES.has(other.state)) activeAttackers++;
      }
      const playerSwinging = ['punch1', 'punch2', 'punch3', 'kick', 'special'].includes(p.state);

      // Rekha / Kalyani: frequent mid-range (140-260px) leaping attacks, ~38% per 0.5s decision
      if (
        (en.type === 'rekha' || en.type === 'kalyani') &&
        Math.abs(dx) >= LADY_LEAP_MIN &&
        Math.abs(dx) <= LADY_LEAP_MAX &&
        Math.abs(dz) <= 40 &&
        en.aiCooldown <= 0 &&
        activeAttackers < 2 &&
        (en.leapRollTimer = (en.leapRollTimer ?? 0) - dt) <= 0 &&
        ((en.leapRollTimer = 0.5), Math.random() < LADY_LEAP_CHANCE)
      ) {
        // Flying kick (Rekha) / whip strike (Kalyani) leap timed to land on the player
        en.facing = dx >= 0 ? 1 : -1;
        en.state = 'flying';
        en.stateTimer = 0.56;
        en.vy = -440;
        en.yOffset = -1;
        en.armor = 0;
        en.animTime = 0;
        en.attackHitPlayer = false;
        en.leapSpeed = Math.max(245, Math.min(400, (Math.abs(dx) - desiredDist * 0.6) / 0.5));
        this.sound.playWhoosh();
        continue;
      }
      // Streets-of-Rage tactical layer for standard goons (retreat / circle-hold / backstab).
      // APPROACH falls through to the classic approach + attack logic below.
      if (!isBossApproach && this.updateGoonTactic(en, p, i, dt, hasAttackSlot, desiredDist, dx, dz)) continue;

      // Quesadilla can also telegraph Fire Breath from mid-range
      if (isQuesadillaApproach && Math.abs(dx) > desiredDist && Math.abs(dx) <= 270 && Math.abs(dz) <= 44 && en.aiCooldown <= 0 && Math.random() < 0.028) {
        en.facing = dx >= 0 ? 1 : -1;
        en.state = 'windup';
        en.stateTimer = 0.25;
        en.armor = 0; // 0 = fire breath / kick; 1 = 1.0s telegraphed stomp
        en.animTime = 0;
      } else if ((isAgileLady || en.type === 'mahanayak') && hasAttackSlot && Math.abs(dx) > desiredDist && Math.abs(dx) <= 220 && Math.abs(dz) <= 32 && en.aiCooldown <= 0 && Math.random() < (en.type === 'mahanayak' ? 0.032 : 0.011)) {
        en.facing = dx >= 0 ? 1 : -1;
        en.state = 'flying';
        en.stateTimer = 0.56;
        en.vy = -440;
        en.yOffset = -1;
        en.armor = en.type === 'mahanayak' ? 1 : 0;
        en.animTime = 0;
        en.attackHitPlayer = false;
      } else if (!isBossApproach && !hasAttackSlot && playerSwinging && Math.abs(dx) < 88 && Math.abs(dz) < 28 && en.aiCooldown <= 0 && Math.random() < (isAgileLady ? 0.08 : 0.035) * GOON_TEMPO) {
        // Smart defensive backstep / sidestep for non-slot enemies when player swings nearby
        en.aiCooldown = 0.48;
        en.strafeDir = en.z >= p.z ? 1 : -1;
        en.state = 'walk';
      } else if (hasAttackSlot && Math.abs(dx) <= desiredDist && Math.abs(dz) <= 24 && en.aiCooldown <= 0 && (isBossApproach || activeAttackers < 2)) {
        en.facing = dx >= 0 ? 1 : -1;
        en.state = 'windup';
        if (isQuesadillaApproach && Math.random() < 0.36) {
          // a full second of foot-raise telegraph before the Ground Stomp
          en.stateTimer = STOMP_WARNING;
          en.armor = 1;
          this.spawnSpark(en.x, en.z - 220, 'STOMP!', '#facc15');
        } else {
          en.stateTimer = (0.2 + Math.random() * 0.15) / AI_TEMPO;
          en.armor = isQuesadillaApproach ? 0 : isBossApproach ? 1 : 0;
        }
        en.animTime = 0;
      } else {
        en.state = 'walk';
        const circling = !hasAttackSlot;
        const circlePace = circling ? Math.sin(this.elapsed * 2.1 + i * 1.3) * 28 : 0;
        const waitOffset = circling ? 92 + circlePace : !isBossApproach && (en.aiCooldown > 0 || activeAttackers >= 2) ? 52 : 0;
        const targetX = p.x + flankSide * (desiredDist - 6 + waitOffset);
        const crossingPlayer = (en.x - p.x) * flankSide < -12 && Math.abs(dx) < 110;
        const rawTargetZ = crossingPlayer
          ? p.z + (en.strafeDir ?? 1) * 44
          : p.z + (waitOffset > 0 ? (en.flankZ ?? 0) + (circling ? Math.cos(this.elapsed * 1.7 + i) * 18 : 0) : 0);
        const enBounds = this.getWalkableBounds(en.x);
        const targetZ = Math.max(enBounds.minY + 12, Math.min(enBounds.maxY - 10, rawTargetZ));

        const diffX = targetX - en.x;
        const diffZ = targetZ - en.z;
        const stepX = Math.abs(diffX) > 6 ? Math.sign(diffX) : 0;
        const stepZ = Math.abs(diffZ) > 8 ? Math.sign(diffZ) : 0;

        // Soft separation from nearby enemies so mobs disperse around players
        let sepX = 0;
        let sepZ = 0;
        for (const other of this.enemies) {
          if (other === en || other.hp <= 0 || other.state === 'down' || other.state === 'falling') continue;
          const odx = en.x - other.x;
          const odz = en.z - other.z;
          if (Math.abs(odx) < 44 && Math.abs(odz) < 22) {
            sepX += (odx >= 0 ? 1 : -1) * 58;
            sepZ += (odz >= 0 ? 1 : -1) * 42;
          }
        }

        const speedMult = Math.abs(dx) > 190 && (isAgileLady || isBossApproach || en.type === 'punk') ? 1.16 : 1;
        en.x += (stepX * en.speed * speedMult + sepX) * dt;
        const activeWalkWave = this.waves.find((w) => w.spawned && !w.cleared);
        if (activeWalkWave) {
          en.x = Math.max(activeWalkWave.lockX + 30, Math.min(activeWalkWave.lockX + this.viewW - 30, en.x));
        }
        const postBounds = this.getWalkableBounds(en.x);
        en.z += (stepZ * (en.speed * 0.78) + sepZ) * dt;
        en.z = Math.max(postBounds.minY + 12, Math.min(postBounds.maxY - 10, en.z));
        if ((stepX !== 0 || stepZ !== 0) && this.isInChitwanRiver(en.x, en.z) && Math.random() < 0.14) {
          this.spawnRiverSplash(en.x, en.z, 2);
        }
      }
    }
  }

  /**
   * Attack tokens: at most GOON_MAX_ATTACKERS enemies per player may close in, preferably one from the front and
   * one from behind. Computed once per frame per player.
   */
  private getAttackTokens(p: Player): Set<Enemy> {
    const cached = this.attackTokenCache.get(p.id);
    if (cached) return cached;
    const ranked = this.enemies
      .filter((o) => o.hp > 0 && o.state !== 'down' && o.state !== 'falling' && o.targetPlayerId === p.id)
      .map((o) => ({ o, s: this.goonSlotPriority(o, p) }))
      .sort((a, b) => a.s - b.s);
    const set = new Set<Enemy>();
    if (ranked.length > 0) {
      const first = ranked[0];
      set.add(first.o);
      const firstFront = Math.sign(first.o.x - p.x) === p.facing;
      const rest = ranked.slice(1);
      if (rest.length > 0 && GOON_MAX_ATTACKERS > 1) {
        // Prefer a partner on the other side of the player (front + back pincer) if it is not much worse ranked
        const other = rest.find((r) => (Math.sign(r.o.x - p.x) === p.facing) !== firstFront && r.s - rest[0].s < 260);
        set.add((other ?? rest[0]).o);
      }
    }
    this.attackTokenCache.set(p.id, set);
    return set;
  }

  /** Lower = higher priority for an attack token. */
  private goonSlotPriority(e: Enemy, p: Player): number {
    let s = Math.hypot(e.x - p.x, e.z - p.z);
    if (this.isBossType(e.type)) return s - 2000; // bosses always hold a token
    if (GOON_ATTACK_STATES.includes(e.state)) s -= 900; // never strip a token mid-attack
    if (e.aiTactic === 'COMMITTED_RETREAT') s += 600; // retreating goons free their token
    const behind = (p.facing === 1 && e.x < p.x) || (p.facing === -1 && e.x > p.x);
    if (behind && Math.abs(e.x - p.x) < GOON_BACKSTAB_RANGE) s -= 220; // blind-spot ambushers get first dibs
    if (e.aiTactic === 'FLANK_DETOUR' && (e.detourPhase ?? 1) >= 2) s -= 160; // already circling behind
    if ((e.holdTime ?? 0) > GOON_MAX_HOLD) s -= 500; // waited long enough: rotate in
    if (e.aiTactic === 'ENGAGE') s -= 120; // stickiness, avoids token flip-flop
    return s;
  }

  /**
   * Streets of Rage 2 / Final Fight style tactical state machine for standard goons.
   *   ENGAGE            - holds an attack token: falls through to the classic approach + attack logic (returns false).
   *   CIRCLE_HOLD       - no token: paces an outer perimeter (180-280px) on a staggered depth lane, outside the front cone.
   *   COMMITTED_RETREAT - backs away continuously until caught (counter-attacks) or cornered / 320px away -> FLANK_DETOUR.
   *   FLANK_DETOUR      - 3 waypoints: sidestep to an upper/lower lane at a safe x, cross behind the player's back,
   *                       then snap onto the player's lane and back-stab (token) or hold the back perimeter (no token).
   * Returns true when it fully handled this frame's movement/attack.
   */
  private updateGoonTactic(
    en: Enemy,
    p: Player,
    i: number,
    dt: number,
    hasAttackSlot: boolean,
    desiredDist: number,
    dx: number,
    dz: number
  ): boolean {
    if (en.holdDist === undefined) {
      en.holdDist = 180 + Math.random() * 100;
      en.holdLaneZ = 40 + Math.random() * 32; // magnitude; front-side holders stay outside the |dz| < 36 threat cone
      en.tacticRollCooldown = (0.6 + Math.random() * 0.8) / AI_TEMPO;
    }
    en.tacticRollCooldown = Math.max(0, (en.tacticRollCooldown ?? 0) - dt * AI_TEMPO);
    en.aiTacticTimer = (en.aiTacticTimer ?? 0) + dt; // time spent in the current tactic
    const wasHit = en.lastTacticHp !== undefined && en.hp < en.lastTacticHp;
    en.lastTacticHp = en.hp;

    const camMin = this.cameraX + GOON_ARENA_MARGIN;
    const camMax = this.cameraX + this.viewW - GOON_ARENA_MARGIN;
    const playerVulnerable = p.hp > 0 && p.state !== 'down' && p.state !== 'falling';
    const sideOfPlayer: 1 | -1 = en.x >= p.x ? 1 : -1;
    const inFront = sideOfPlayer === p.facing;
    const adx = Math.abs(dx);
    const attackRange = desiredDist + 10;
    let tactic: GoonTactic = en.aiTactic ?? 'ENGAGE';

    const setTactic = (t: GoonTactic) => {
      if (t !== tactic) en.aiTacticTimer = 0;
      tactic = t;
      en.aiTactic = t;
    };
    const startDetour = () => {
      setTactic('FLANK_DETOUR');
      en.detourPhase = 1;
      en.detourOffset = GOON_FLANK_MIN_DZ + Math.random() * (GOON_FLANK_MAX_DZ - GOON_FLANK_MIN_DZ);
      en.detourBehind = 85 + Math.random() * 35;
      en.detourDirZ = this.pickFlankLaneDir(en, p, en.detourOffset);
    };

    if (!playerVulnerable) {
      // Player is grounded: everyone drifts back to the perimeter instead of piling on
      if (tactic !== 'CIRCLE_HOLD') setTactic('CIRCLE_HOLD');
    } else if (tactic === 'COMMITTED_RETREAT') {
      const caught = adx < attackRange && Math.abs(dz) < 30;
      const atEdge = en.x <= camMin + 6 || en.x >= camMax - 6;
      if (wasHit) {
        setTactic('ENGAGE'); // the player caught us and landed a hit: the exchange is on
        en.tacticRollCooldown = 1.6;
      } else if (caught) {
        // Cornered rat: turn and swing at the pursuer (a close-quarters exchange), then fight normally
        setTactic('ENGAGE');
        en.tacticRollCooldown = 1.6;
        en.facing = dx >= 0 ? 1 : -1;
        en.state = 'windup';
        en.stateTimer = 0.14 + Math.random() * 0.08;
        en.armor = 0;
        en.animTime = 0;
        en.aiCooldown = 0;
        return true;
      } else if (atEdge || adx > GOON_SAFE_STANDOFF || en.aiTacticTimer > 6) {
        startDetour(); // never straight back along the same lane
      }
    } else if (tactic === 'FLANK_DETOUR') {
      if (wasHit || en.aiTacticTimer > 7.5) {
        setTactic('ENGAGE');
        en.tacticRollCooldown = 1.4;
      }
    } else if (en.tacticRollCooldown <= 0 && !hasAttackSlot) {
      // Caught in the player's front threat cone without an attack token: commit to a tactical decision
      const inCone = inFront && Math.abs(dz) < GOON_CONE_DZ && adx < GOON_CONE_DX;
      if (inCone) {
        const roomBehindMe = sideOfPlayer === 1 ? camMax - en.x : en.x - camMin;
        if (roomBehindMe < 150 || Math.random() < 0.65) startDetour();
        else setTactic('COMMITTED_RETREAT');
      }
    }

    // Token bookkeeping for the non-committed states
    if (tactic === 'ENGAGE' && !hasAttackSlot) setTactic('CIRCLE_HOLD');
    else if (tactic === 'CIRCLE_HOLD' && hasAttackSlot && playerVulnerable) setTactic('ENGAGE');

    if (tactic === 'CIRCLE_HOLD') en.holdTime = (en.holdTime ?? 0) + dt;
    else if (tactic === 'ENGAGE' && adx <= desiredDist + 30 && Math.abs(dz) <= 40) en.holdTime = 0;

    if (tactic === 'ENGAGE') return false;

    if (tactic === 'COMMITTED_RETREAT') {
      // Back-pedal away from the player, still facing them, until caught or cornered
      const tx = en.x + sideOfPlayer * 120;
      const tz = en.z + Math.sign(en.z - p.z || 1) * 14; // slight drift off the lane while backing away
      this.moveGoonToward(en, tx, tz, GOON_BACKSTEP_SPEED, dt, true);
      en.facing = sideOfPlayer === 1 ? -1 : 1;
      return true;
    }

    if (tactic === 'FLANK_DETOUR') {
      const b = this.getWalkableBounds(en.x);
      const zMin = b.minY + 12;
      const zMax = b.maxY - 10;
      const off = en.detourOffset ?? GOON_FLANK_MIN_DZ;
      let flankZ = Math.max(zMin, Math.min(zMax, p.z + (en.detourDirZ ?? -1) * off));
      if (Math.abs(flankZ - p.z) < GOON_FLANK_MIN_DZ - 15) {
        // Player drifted toward that edge: swap to the other depth lane
        en.detourDirZ = en.detourDirZ === 1 ? -1 : 1;
        flankZ = Math.max(zMin, Math.min(zMax, p.z + en.detourDirZ * off));
      }
      const behindX = p.x - p.facing * (en.detourBehind ?? 100);
      const phase = en.detourPhase ?? 1;
      const laneClear = Math.abs(en.z - p.z) >= GOON_FLANK_MIN_DZ - 12;

      if (phase === 1) {
        // Vertical sidestep toward the flank lane, never within 130px of the player's x
        const tx = adx < GOON_FLANK_SAFE_DX ? p.x + sideOfPlayer * GOON_FLANK_SAFE_DX : en.x;
        this.moveGoonToward(en, tx, flankZ, en.speed * 1.05, dt, true);
        en.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(en.z - flankZ) < 10) en.detourPhase = 2;
        return true;
      }

      if (phase === 2) {
        if (!laneClear && adx < GOON_FLANK_SAFE_DX) {
          en.detourPhase = 1; // got pushed back onto the player's lane: sidestep again first
          return true;
        }
        // Cross behind the player's back along the flank lane (follows the back if the player turns)
        this.moveGoonToward(en, behindX, flankZ, en.speed * 1.12, dt, true);
        en.facing = behindX >= en.x ? 1 : -1;
        if (!inFront && Math.abs(en.x - behindX) < 22) en.detourPhase = 3;
        return true;
      }

      // Phase 3: we are behind the player
      if (inFront) {
        // The player turned around to face us: keep circling to the new back side, or back off
        if (Math.random() < 0.6) en.detourPhase = 2;
        else setTactic('COMMITTED_RETREAT');
        return true;
      }
      if (!hasAttackSlot) {
        // No token: hold the back perimeter on a staggered lane until one frees up
        en.flankSide = sideOfPlayer;
        setTactic('CIRCLE_HOLD');
        en.tacticRollCooldown = 1.2;
        return true;
      }
      if (adx <= desiredDist + 6 && Math.abs(dz) <= 22 && en.aiCooldown <= 0.3) {
        // Snap-in ambush: back-stab through the shared windup -> punch/kick/grab pipeline
        en.facing = dx >= 0 ? 1 : -1;
        en.state = 'windup';
        en.stateTimer = 0.1 + Math.random() * 0.08;
        en.armor = 0;
        en.animTime = 0;
        en.aiCooldown = 0;
        en.holdTime = 0;
        setTactic('ENGAGE');
        en.tacticRollCooldown = 1.2;
        return true;
      }
      const snapX = p.x - p.facing * (desiredDist - 4);
      this.moveGoonToward(en, snapX, p.z, en.speed * 1.2, dt, true);
      en.facing = dx >= 0 ? 1 : -1;
      return true;
    }

    // CIRCLE_HOLD: outer perimeter at 180-280px on a staggered lane, pacing gently
    const holdDist = en.holdDist ?? 230;
    let side: 1 | -1 = en.flankSide ?? sideOfPlayer;
    if ((side === 1 && p.x + holdDist > camMax) || (side === -1 && p.x - holdDist < camMin)) side = side === 1 ? -1 : 1;
    const frontSide = side === p.facing;
    // Lane stagger: index-based sign, and front-side holders keep out of the threat cone
    const laneSign = i % 2 === 0 ? -1 : 1;
    const laneMag = en.holdLaneZ ?? 50;
    const laneZ = frontSide ? laneSign * laneMag : laneSign * laneMag * 0.6;
    const paceX = Math.sin(this.elapsed * 1.6 + i * 1.7) * 30;
    const holdX = Math.max(camMin, Math.min(camMax, p.x + side * holdDist + paceX));
    const holdZ = p.z + laneZ + Math.cos(this.elapsed * 1.3 + i) * 10;
    this.moveGoonToward(en, holdX, holdZ, Math.min(en.speed * 0.72, GOON_REPOSITION_SPEED_CAP), dt, true);
    en.facing = dx >= 0 ? 1 : -1;
    return true;
  }

  /** Picks the flank depth lane (+1 = toward the camera/lower street, -1 = upper) with more room, avoiding the Stage 1 traffic lane. */
  private pickFlankLaneDir(en: Enemy, p: Player, offset: number): 1 | -1 {
    const b = this.getWalkableBounds(p.x);
    const zMin = b.minY + 12;
    const zMax = b.maxY - 10;
    let roomUp = p.z - zMin;
    let roomDown = zMax - p.z;
    const hazardLive = this.currentStage === 1 && this.ktmHazard.phase !== 'idle';
    if (hazardLive && this.ktmHazard.dir < 0 && p.z + offset > this.ktmHazard.laneZ - 86) roomDown = -1; // car in the bottom lane
    if (hazardLive && this.ktmHazard.dir > 0 && p.z - offset < this.ktmHazard.laneZ + 86) roomUp = -1; // car in the top lane
    if (roomUp >= offset && roomDown >= offset) {
      // Both fit: keep to the side we're already on, with a little randomness
      return Math.random() < 0.75 ? (en.z >= p.z ? 1 : -1) : en.z >= p.z ? -1 : 1;
    }
    if (roomUp === roomDown) return Math.random() < 0.5 ? -1 : 1;
    return roomUp > roomDown ? -1 : 1;
  }

  /** Steps a goon toward a target with soft separation, walkable/arena clamping, and walk/idle state. */
  private moveGoonToward(en: Enemy, tx: number, tz: number, speed: number, dt: number, clampToCamera: boolean): void {
    const b = this.getWalkableBounds(en.x);
    const targetZ = Math.max(b.minY + 12, Math.min(b.maxY - 10, tz));
    const diffX = tx - en.x;
    const diffZ = targetZ - en.z;
    const stepX = Math.abs(diffX) > 6 ? Math.sign(diffX) : 0;
    const stepZ = Math.abs(diffZ) > 8 ? Math.sign(diffZ) : 0;

    let sepX = 0;
    let sepZ = 0;
    for (const other of this.enemies) {
      if (other === en || other.hp <= 0 || other.state === 'down' || other.state === 'falling') continue;
      const odx = en.x - other.x;
      const odz = en.z - other.z;
      if (Math.abs(odx) < 44 && Math.abs(odz) < 22) {
        sepX += (odx >= 0 ? 1 : -1) * 58;
        sepZ += (odz >= 0 ? 1 : -1) * 42;
      }
    }

    const moveX = stepX * Math.min(speed, Math.abs(diffX) / Math.max(dt, 1e-4));
    const moveZ = stepZ * Math.min(speed * 0.78, Math.abs(diffZ) / Math.max(dt, 1e-4));
    en.x += (moveX + sepX) * dt;
    if (clampToCamera) {
      const camMin = this.cameraX + GOON_ARENA_MARGIN;
      const camMax = this.cameraX + this.viewW - GOON_ARENA_MARGIN;
      // Only clamp once inside the arena, so goons still walking in from off-screen are not teleported
      if (en.x >= camMin - 4 && en.x <= camMax + 4) en.x = Math.max(camMin, Math.min(camMax, en.x));
    }
    const activeWalkWave = this.waves.find((w) => w.spawned && !w.cleared);
    if (activeWalkWave) {
      en.x = Math.max(activeWalkWave.lockX + 30, Math.min(activeWalkWave.lockX + this.viewW - 30, en.x));
    }
    const postBounds = this.getWalkableBounds(en.x);
    en.z += (moveZ + sepZ) * dt;
    en.z = Math.max(postBounds.minY + 12, Math.min(postBounds.maxY - 10, en.z));
    en.state = stepX !== 0 || stepZ !== 0 ? 'walk' : 'idle';
    if ((stepX !== 0 || stepZ !== 0) && this.isInChitwanRiver(en.x, en.z) && Math.random() < 0.14) {
      this.spawnRiverSplash(en.x, en.z, 2);
    }
  }

  /** set just before damagePlayer: the blow is an animal's (bite / claw / gore), heard as the legacy hit effect */
  private incomingAnimal = false;
  private animalHitPlayer(amount: number, dir: 1 | -1, knockdown: boolean, p: Player): void {
    this.incomingAnimal = true;
    this.damagePlayer(amount, dir, knockdown, p);
    this.incomingAnimal = false;
  }

  private damagePlayer(amount: number, dir: 1 | -1, knockdown: boolean, p: Player = this.player): void {
    const byKick = this.incomingKick;
    this.incomingKick = false;
    const byAnimal = this.incomingAnimal;
    this.incomingAnimal = false;
    if (this.oneHitKillMode || this.oneHitMinionsMode) return;
    if (p.wakeGrace && p.wakeGrace > 0 && p.invulnTimer > 0) return; // just got up: no juggling him straight back down
    if (p.dashInvuln && p.dashInvuln > 0) return; // Manoj's shoulder-charge dash
    if (this.heroesInCinematic()) return; // the final-KO cinematic: nothing hurts the heroes while they celebrate
    if (p.state === 'block') {
      const chip = Math.max(2, Math.floor(amount * 0.25));
      p.hp = Math.max(1, p.hp - chip);
      p.vx = dir * 90;
      p.blockHitT = 0.18;
      this.sound.playPunch(false);
      this.spawnSpark(p.x + p.facing * 20, p.z - 105, `BLOCK -${chip}`, '#38bdf8');
      return;
    }
    p.hp = Math.max(0, p.hp - amount);
    p.hitFlash = 0.2;
    // Streets of Rage: a hero caught by a quick run of hits (4 inside ~1.2 s, or a kick finishing 3) is floored too
    if (!knockdown && p.hp > 0) {
      if (p.kdLastHit === undefined || this.elapsed - p.kdLastHit > 1.2) p.kdMeter = 0;
      p.kdLastHit = this.elapsed;
      p.kdMeter = (p.kdMeter ?? 0) + (byKick ? 1.5 : 1);
      if (p.kdMeter >= 4) knockdown = true;
    }
    // hit reaction (HD heroes): reeling stagger once the knockdown meter is close to full, else face or stomach
    p.hurtVar = (p.kdMeter ?? 0) >= 2.5 ? 2 : byKick ? 1 : Math.random() < 0.5 ? 0 : 1;
    if (knockdown) p.kdMeter = 0;
    if (byAnimal) this.sound.playAnimalHit(knockdown);
    else if (byKick) this.sound.playKick(knockdown);
    else this.sound.playPunch(knockdown);
    this.screenShake = knockdown ? 9 : 4;
    this.vibratePlayerPad(p, knockdown ? 0.85 : 0.48, knockdown ? 1.0 : 0.68, knockdown ? 210 : 120);
    this.spawnSpark(p.x, p.z - 105, `-${amount}`, '#ef4444');
    this.spawnBlood(p.x, p.z - 105, p.z, dir, knockdown ? 16 : 9);

    if (p.hp <= 0 || knockdown) {
      p.state = 'falling';
      p.stateTimer = 0.38;
      p.vx = dir * 180;
      p.animTime = 0;
    } else {
      p.state = 'hurt';
      p.stateTimer = 0.26;
      p.animTime = 0;
    }
  }

  private handlePlayerDeath(p: Player = this.player, isP2 = false): void {
    p.lives--;
    this.vickeyLaughAt(p);
    if (p.lives > 0) {
      p.hp = p.maxHp;
      p.state = 'idle';
      p.stateTimer = 0;
      p.yOffset = -560;
      p.vy = 180;
      p.invulnTimer = 2.8;
      const slot = this.extraPlayers.find((s) => s.player === p);
      if (slot) slot.respawnDropPending = true;
      else if (isP2) this.p2RespawnDropPending = true;
      else this.respawnDropPending = true;
      this.spawnSpark(p.x, p.z - 130, `${p.lives} LIVES LEFT`, '#facc15');
      // Boss Vickey is laughing at them: the hero drops back in only once his victory laugh is over
      const laughLeft = Math.max(0, ...this.enemies.filter((e) => e.type === 'vickey' && e.hp > 0 && e.state === 'laugh').map((e) => e.stateTimer));
      if (laughLeft > 0) p.respawnWait = laughLeft;
    } else {
      this.startSlotContinue(p);
    }
  }

  /** A player is out of lives: start their 10 s CONTINUE countdown (brawler stages and Stage 2-2). */
  private startSlotContinue(p: Player): void {
    {
      const label = this.getAllPlayerEntries().find((e) => e.p === p)?.label ?? 'P1';
      p.hp = 0;
      const roster: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];
      const curFighter = this.getAllPlayerEntries().find((e) => e.p === p)?.fighter ?? this.selectedFighter;
      this.slotContinues.set(p, {
        phase: 'countdown',
        timer: 10.0,
        heroIdx: Math.max(0, roster.indexOf(curFighter)),
        navDir: 0,
        navTime: 0,
      });
      this.sound.playGoChime();
      this.playContinueVoice();
      this.spawnSpark(p.x, p.z - 120, `${label} OUT!`, '#ef4444');
    }
  }

  /** The phone's II (START) button in a run: continues on the CONTINUE screen, otherwise pauses. */
  public touchStart(): void {
    const cont = this.running && !this.paused && this.player.lives <= 0 ? this.slotContinues.get(this.player) : undefined;
    if (cont && cont.phase === 'countdown') {
      cont.phase = 'hero_select';
      this.sound.playGoChime();
      return;
    }
    if (cont && cont.phase === 'hero_select') {
      this.confirmSlotContinue(this.player);
      return;
    }
    this.togglePause();
  }

  /** the II button glows while P1's CONTINUE countdown waits for START */
  private startGlowOn = false;
  private updateStartGlow(): void {
    const cont = this.running && !this.paused && this.player.lives <= 0 ? this.slotContinues.get(this.player) : undefined;
    const on = cont?.phase === 'countdown';
    if (on === this.startGlowOn) return;
    this.startGlowOn = on;
    document.getElementById('btn-pause')?.classList.toggle('start-glow', on);
  }

  /** Keyboard input for a pending per-player CONTINUE / hero re-select; true when the key was used. */
  private kbContinueKey(code: string): boolean {
    const kbContPlayer =
      (this.p1Device === 'any' || this.p1Device === 'keyboard') && this.slotContinues.has(this.player)
        ? this.player
        : this.extraPlayers.find((s) => s.device === 'keyboard' && this.slotContinues.has(s.player))?.player;
    if (kbContPlayer) {
      const cont = this.slotContinues.get(kbContPlayer)!;
      if (cont.phase === 'countdown') {
        if (code === 'Enter') {
          cont.phase = 'hero_select';
          this.sound.playGoChime();
          return true;
        }
      } else if (cont.phase === 'hero_select') {
        if (code === 'ArrowUp' || code === 'ArrowLeft') {
          cont.heroIdx = (cont.heroIdx + 3) % 4;
          this.sound.playWhoosh();
          return true;
        }
        if (code === 'ArrowDown' || code === 'ArrowRight') {
          cont.heroIdx = (cont.heroIdx + 1) % 4;
          this.sound.playWhoosh();
          return true;
        }
        if (code === 'Enter' || code === 'KeyZ' || code === 'Space') {
          this.confirmSlotContinue(kbContPlayer);
          return true;
        }
      }
    }
    return false;
  }

  private confirmSlotContinue(p: Player): void {
    const cont = this.slotContinues.get(p);
    if (!cont) return;
    const roster: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];
    const chosen = roster[cont.heroIdx % roster.length];
    this.slotContinues.delete(p);

    const slot = this.extraPlayers.find((s) => s.player === p);
    if (slot) {
      slot.fighter = chosen;
      p.lives = 5;
      if (!this.shmup) slot.respawnDropPending = true;
    } else {
      this.selectedFighter = chosen;
      p.lives = 7;
      if (!this.shmup) this.respawnDropPending = true;
    }
    p.hp = p.maxHp;
    p.state = 'idle';
    p.stateTimer = 0;
    p.animTime = 0;
    p.yOffset = -560;
    p.vy = 180;
    p.vx = 0;
    p.vz = 0;
    p.invulnTimer = 3.2;
    p.specialUses = 3; // continue = full special stock
    p.specialTier = 1; // continue = new life-cycle: escalation restarts at Level 1
    const ownerId = slot ? slot.id : 'player';
    if (this.shmup) {
      this.sound.playGoChime(); // Stage 2-2: the run & gun respawns the hero itself
      return;
    }
    if (chosen === 'striker') {
      if (!this.soccerBalls.some((b) => b.owner === ownerId)) {
        this.soccerBalls.push(this.createSoccerBall(ownerId, p));
      }
    } else {
      this.soccerBalls = this.soccerBalls.filter((b) => b.owner !== ownerId && (slot || b.owner !== 'p1'));
    }
    this.sound.playGoChime();
    this.spawnSpark(p.x, p.z - 130, 'CONTINUE!', '#22c55e');
  }

  public continueInPlace(): void {
    this.slotContinues.clear();
    this.startGlowOn = false;
    document.getElementById('btn-pause')?.classList.remove('start-glow');
    const revive = (pl: Player, lives: number, isP2: boolean) => {
      pl.lives = lives;
      pl.hp = pl.maxHp;
      pl.state = 'idle';
      pl.stateTimer = 0;
      pl.animTime = 0;
      pl.yOffset = -560;
      pl.vy = 180;
      pl.vx = 0;
      pl.vz = 0;
      pl.invulnTimer = 3.2;
      pl.specialUses = 3;
      pl.specialTier = 1;
      if (isP2) this.p2RespawnDropPending = true;
      else this.respawnDropPending = true;
      this.spawnSpark(pl.x, pl.z - 130, 'CONTINUE!', '#22c55e');
    };

    revive(this.player, 7, false);
    for (const s of this.extraPlayers) {
      revive(s.player, 5, true);
      s.respawnDropPending = true;
    }

    this.paused = false;
    this.running = true;
    this.lastTs = performance.now();
    this.sound.resumeIfNeeded();
    if (this.currentStage === 5 && this.stage5CavePhase === 'cave_fight') {
      this.sound.playBroccoliBossMusic();
    } else if (this.enemies.some((e) => this.isBossType(e.type) && e.hp > 0)) {
      const isS5Mini =
        this.currentStage === 5 &&
        this.waves.some((w) => w.spawned && !w.cleared && w.isBoss && w.bossKind === 'mini');
      this.sound.playBossMusic(isS5Mini);
    } else {
      this.sound.startMusic(this.currentStage);
    }
    this.sound.playGoChime();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  private updateRhinos(dt: number): void {
    // (gone once it has trotted off the left of the screen)
    this.rhinos = this.rhinos.filter((r) => r.state !== 'leave' || r.x > this.cameraX - 260);
    const players = this.getAllPlayerEntries()
      .map((e) => e.p)
      .filter((pl) => pl.lives > 0);
    for (const r of this.rhinos) {
      r.animTime += dt;
      // ten seconds on screen and it trots off the left of the screen (not in the middle of a charge)
      const inView = r.x > this.cameraX + 40 && r.x < this.cameraX + this.viewW - 40;
      if (r.state !== 'leave' && inView) {
        r.shown = (r.shown ?? 0) + dt;
        if (r.shown >= ANIMAL_ON_SCREEN_MAX && (r.state === 'docile' || r.state === 'cooldown')) {
          r.state = 'leave';
          this.spawnSpark(r.x, r.z - 80, 'SNORT!', '#f97316');
        }
      }
      if (r.state === 'leave') {
        r.facing = -1;
        r.x -= 230 * dt;
        continue;
      }
      if (r.state === 'docile') {
        r.x += r.patrolDir * 48 * dt;
        r.facing = r.patrolDir;
        if (r.x < 700) r.patrolDir = 1;
        if (r.x > 4800) r.patrolDir = -1;

        // Trigger bowed-head horn attack when ANY hero or villain walks within 1.5x proximity (<= 248px)
        let targetX: number | null = null;
        let bestDist = 248;
        for (const p of players) {
          if (p.lives <= 0) continue;
          const d = Math.hypot(p.x - r.x, (p.z - r.z) * 1.4);
          if (d < bestDist) {
            bestDist = d;
            targetX = p.x;
          }
        }
        for (const en of this.enemies) {
          if (en.hp <= 0 || en.state === 'down') continue;
          const d = Math.hypot(en.x - r.x, (en.z - r.z) * 1.4);
          if (d < bestDist) {
            bestDist = d;
            targetX = en.x;
          }
        }
        if (targetX !== null) {
          r.state = 'telegraph';
          r.timer = 0.22;
          r.facing = targetX >= r.x ? 1 : -1;
          this.sound.playSlam();
          this.spawnSpark(r.x, r.z - 80, 'SNORT!', '#f97316');
        }
      } else if (r.state === 'telegraph') {
        r.timer -= dt;
        if (r.timer <= 0) {
          r.state = 'charging';
          r.timer = 0.85;
        }
      } else if (r.state === 'charging') {
        r.x += r.facing * 410 * dt;
        r.timer -= dt;
        let hitAny = false;
        for (const p of players) {
          if (p.lives > 0 && p.invulnTimer <= 0 && !['down', 'falling'].includes(p.state)) {
            if (Math.abs(p.x - r.x) <= 96 && Math.abs(p.z - r.z) <= 54) {
              this.animalHitPlayer(22, r.facing, true, p);
              this.spawnSpark(r.x, r.z - 110, 'RHINO GORE!', '#ef4444');
              hitAny = true;
            }
          }
        }
        for (const en of this.enemies) {
          if (en.hp > 0 && en.state !== 'down' && en.state !== 'falling') {
            if (Math.abs(en.x - r.x) <= 96 && Math.abs(en.z - r.z) <= 54) {
              en.hp = Math.max(0, en.hp - 45);
              en.hitFlash = 0.22;
              en.state = 'falling';
              en.stateTimer = 0.42;
              en.vx = r.facing * 260;
              this.spawnSpark(en.x, en.z - 110, 'RHINO GORE!', '#facc15');
              hitAny = true;
            }
          }
        }
        if (hitAny || r.timer <= 0) {
          r.state = 'strike';
          r.timer = 0.24;
        }
      } else if (r.state === 'strike') {
        r.timer -= dt;
        if (r.timer <= 0) {
          r.state = 'cooldown';
          r.timer = 2.5;
        }
      } else {
        r.timer -= dt;
        if (r.timer <= 0) {
          r.state = 'docile';
        }
      }
    }
  }

  // ===================== Stage 1: Two-Way Vehicle Hazard =====================
  /** Depth (z) of a traffic lane: bottom lane drives right-to-left, top lane left-to-right; each drives down the
   * middle of its own half of the road (not hugging the kerb). */
  private hazardLaneZ(dir: 1 | -1): number {
    const top = this.getWalkableBounds(this.cameraX + this.viewW / 2).minY;
    const span = this.laneBottom - top;
    return dir < 0 ? top + span * 0.75 : top + span * 0.25;
  }

  /** The end-of-level roadblock car has entered the viewport: no new traffic, so nothing clips through it. */
  private stage1RoadblockInView(): boolean {
    return this.cameraX + this.viewW >= STAGE1_ROADBLOCK_X - this.getCarRenderMetrics().edgeOffset;
  }

  private updateKtmHazard(dt: number): void {
    for (let i = this.hazardParticles.length - 1; i >= 0; i--) {
      const d = this.hazardParticles[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.hazardParticles.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 1 - Math.min(1, 2.2 * dt);
      d.vy += (d.kind === 2 ? 640 : -12) * dt;
    }
    const hz = this.ktmHazard;
    if (this.currentStage !== 1 || this.epilogueTimer) {
      hz.phase = 'idle';
      return;
    }
    const paused =
      Boolean(this.bossCutscene) ||
      this.bossIntroPending ||
      Boolean(this.policeSpecial) ||
      this.bossOutroDelayTimer > 0 ||
      Boolean(this.ufoAbduction) ||
      this.stage1RoadblockInView() ||
      this.pets.inView(); // no street traffic through a rescue

    if (hz.phase !== 'driving') {
      if (paused) {
        if (hz.phase === 'warning') {
          hz.phase = 'idle';
          hz.timer = HAZARD_WARN + 3;
        }
        this.updateHazardDodge();
        return;
      }
      hz.timer -= dt;
      if (hz.phase === 'idle' && hz.timer <= HAZARD_WARN) {
        hz.phase = 'warning';
        hz.vehicle = KTM_VEHICLES[Math.floor(Math.random() * KTM_VEHICLES.length)];
        hz.dir = Math.random() < 0.5 ? 1 : -1; // random lane each pass
        hz.laneZ = this.hazardLaneZ(hz.dir);
        this.sound.playCarHorn();
      }
      if (hz.phase === 'warning' && hz.timer <= 0) {
        const laneZ = this.hazardLaneZ(hz.dir);
        const half = HAZARD_BODY_HALF[hz.vehicle] * HAZARD_VEH_SCALE * this.getDepthScale(laneZ);
        hz.phase = 'driving';
        hz.z = laneZ;
        hz.laneZ = laneZ;
        // front bumper enters 150px off-screen on the side it comes from
        hz.x = hz.dir < 0 ? this.cameraX + this.viewW + 150 + half : this.cameraX - 150 - half;
        hz.speed = 450 + Math.random() * 100;
        hz.animTime = 0;
        hz.emitAcc = 0;
        hz.hitIds.clear();
        hz.timer = HAZARD_INTERVAL; // spawn-to-spawn cadence
        this.sound.playPoliceEngine(1.4);
      }
    } else {
      hz.timer -= dt;
      hz.x += hz.dir * hz.speed * dt; // non-interruptible
      hz.animTime += dt;
      const ds = this.getDepthScale(hz.z);
      const half = HAZARD_BODY_HALF[hz.vehicle] * HAZARD_VEH_SCALE * ds;

      // Rear-tyre dust spray (rear wheel trails the direction of travel)
      hz.emitAcc += dt * 85;
      while (hz.emitAcc >= 1) {
        hz.emitAcc -= 1;
        if (this.hazardParticles.length > 260) break;
        this.hazardParticles.push({
          x: hz.x - hz.dir * (half * 0.62 + Math.random() * 14),
          y: hz.z - 4 - Math.random() * 12 * ds,
          vx: -hz.dir * (40 + Math.random() * 170),
          vy: -18 - Math.random() * 55,
          life: 0.45 + Math.random() * 0.4,
          max: 0.85,
          size: 2 + Math.floor(Math.random() * 3),
          kind: Math.random() < 0.5 ? 0 : 1,
        });
      }

      // Footprint collision: body length x 80px of depth (a vehicle is far wider than a person), centred on its lane
      const inBox = (x: number, z: number) => Math.abs(z - hz.z) <= 40 && x >= hz.x - half && x <= hz.x + half;
      let crashed = false;
      for (const { p } of this.getAllPlayerEntries()) {
        if (p.lives <= 0 || p.hp <= 0 || hz.hitIds.has(p.id)) continue;
        if (p.invulnTimer > 0 || p.state === 'down' || p.state === 'falling' || p.state === 'recovery') continue;
        if (!inBox(p.x, p.z)) continue;
        hz.hitIds.add(p.id);
        if (p.state === 'block') p.state = 'idle'; // you cannot block a microbus
        this.damagePlayer(25, hz.dir, true, p);
        if ((p.state as string) === 'falling') {
          p.vx = hz.dir * 560;
          p.vy = -360;
          p.stateTimer = 0.75;
        }
        p.invulnTimer = 2.2; // i-frames through tumble + get-up (ends as he stands)
        this.spawnSpark(p.x, p.z - 150, 'HIT & RUN!', '#ef4444');
        crashed = true;
      }
      for (const en of this.enemies) {
        if (en.hp <= 0 || en.state === 'falling' || en.state === 'down' || hz.hitIds.has(en.id)) continue;
        if (this.isBossType(en.type) || en.machine || en.yOffset < -20 || !inBox(en.x, en.z)) continue;
        hz.hitIds.add(en.id);
        en.hp = Math.max(0, en.hp - 28);
        en.hitFlash = 0.25;
        en.armor = 0;
        en.hazardDodgeZ = undefined;
        en.state = 'falling';
        en.stateTimer = 0.7;
        en.vx = hz.dir * 560;
        en.vy = -320;
        en.yOffset = -1;
        this.spawnBlood(en.x, en.z - 90, en.z, hz.dir, 12);
        this.spawnSpark(en.x, en.z - 140, en.hp <= 0 ? 'ROADKILL!' : 'BEEP BEEP!', '#facc15');
        crashed = true;
      }
      if (crashed) {
        this.sound.playCarCrash();
        this.screenShake = 14;
      }
      if (hz.dir < 0 ? hz.x + half < this.cameraX - 150 : hz.x - half > this.cameraX + this.viewW + 150) {
        hz.phase = 'idle';
        hz.timer = Math.max(hz.timer, HAZARD_WARN + 1);
      }
    }
    this.updateHazardDodge();
  }

  /** CPUs become aware 2s before the vehicle reaches their column and run up out of the hazard lane. */
  private updateHazardDodge(): void {
    const hz = this.ktmHazard;
    const active = this.currentStage === 1 && hz.phase !== 'idle';
    const laneZ = hz.phase === 'idle' ? this.hazardLaneZ(hz.dir) : hz.laneZ;
    const half = HAZARD_BODY_HALF[hz.vehicle] * HAZARD_VEH_SCALE * this.getDepthScale(laneZ);
    const dir = hz.dir;
    if (!active) this.hazardOblivious.clear();
    for (const en of this.enemies) {
      if (!active || en.hp <= 0 || en.state === 'falling' || en.state === 'down') {
        en.hazardDodgeZ = undefined;
        en.hazardSafe = false;
        continue;
      }
      let tArrive: number;
      let passed: boolean;
      if (hz.phase === 'warning') {
        const entryX = dir < 0 ? this.cameraX + this.viewW + 150 : this.cameraX - 150;
        tArrive = Math.max(0, hz.timer) + Math.max(0, (en.x - entryX) * dir) / 500;
        passed = false;
      } else if (dir < 0) {
        tArrive = Math.max(0, hz.x - half - en.x) / hz.speed;
        passed = hz.x + half < en.x - 30;
      } else {
        tArrive = Math.max(0, en.x - (hz.x + half)) / hz.speed;
        passed = hz.x - half > en.x + 30;
      }
      if (en.hazardDodgeZ !== undefined) {
        if (passed) {
          en.hazardDodgeZ = undefined;
          en.hazardSafe = false;
          en.aiCooldown = Math.max(en.aiCooldown, 0.25);
        } else if (en.hazardSafe && en.yOffset >= 0) {
          // fighting on the safe side: never step back into the live lane
          en.z = dir < 0 ? Math.min(en.z, laneZ - 100) : Math.max(en.z, laneZ + 100);
        }
        continue;
      }
      const inLane = dir < 0 ? en.z > laneZ - 100 : en.z < laneZ + 100;
      if (!passed && tArrive <= 2.0 && inLane && en.yOffset >= 0) {
        // 25% of goons never notice the horn and stay in the road (rolled once per enemy per vehicle)
        if (!this.hazardOblivious.has(en.id)) this.hazardOblivious.set(en.id, Math.random() < 0.25);
        if (this.hazardOblivious.get(en.id)) continue;
        const b = this.getWalkableBounds(en.x);
        // run vertically away from whichever lane is live
        en.hazardDodgeZ = dir < 0 ? Math.min(b.minY + 30 + Math.random() * 50, laneZ - 104) : Math.max(b.maxY - 20 - Math.random() * 50, laneZ + 104);
        if (['windup', 'punch', 'kick', 'baton', 'sweep', 'charge', 'special', 'slam'].includes(en.state)) {
          en.state = 'walk';
        }
        this.spawnSpark(en.x, en.z - 160, '!', '#facc15');
      }
    }
  }

  private drawKtmHazardVehicle(): void {
    const hz = this.ktmHazard;
    const ds = this.getDepthScale(hz.z);
    const sc = HAZARD_VEH_SCALE * ds;
    const frame = Math.floor(hz.animTime * 10) % 2; // ~10 FPS driving loop
    const img = this.sprites.get(`hazard/${hz.vehicle}_0${frame + 1}.png`);
    if (!img) return;
    const ctx = this.ctx;
    const sx = hz.x - this.cameraX;
    const half = HAZARD_BODY_HALF[hz.vehicle] * sc;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(sx, hz.z, half * 1.02, 13 * ds, 0, 0, Math.PI * 2);
    ctx.fill();
    const dw = img.width * sc;
    const dh = img.height * sc;
    const bob = frame === 1 ? -1.5 * ds : 0;
    if (hz.dir > 0) {
      // top lane: mirrored to face right
      ctx.translate(sx, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -dw / 2, hz.z + 3 * ds - dh + bob, dw, dh);
    } else {
      ctx.drawImage(img, sx - dw / 2, hz.z + 3 * ds - dh + bob, dw, dh);
    }
    ctx.restore();
  }

  private drawHazardParticles(): void {
    if (this.hazardParticles.length === 0) return;
    const ctx = this.ctx;
    const cols = ['#9ca3af', '#8b6b4a', '#fde047'];
    ctx.save();
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = cols[k];
      for (let i = 0; i < this.hazardParticles.length; i++) {
        const d = this.hazardParticles[i];
        if (d.kind !== k) continue;
        // Dithered retro specks: hard-edged squares, every other speck at half alpha
        ctx.globalAlpha = Math.max(0, Math.min(1, d.life / d.max)) * (i % 2 === 0 ? 0.85 : 0.5);
        ctx.fillRect(Math.round(d.x - this.cameraX), Math.round(d.y), d.size, d.size);
      }
    }
    ctx.restore();
  }

  private drawKtmHazardWarning(): void {
    const hz = this.ktmHazard;
    if (this.currentStage !== 1 || hz.phase !== 'warning') return;
    const ctx = this.ctx;
    const on = Math.floor(this.elapsed * 6) % 2 === 0;
    const w = this.isMobilePortrait ? 250 : 300;
    const h = 62;
    // Anchored where the vehicle enters: right edge above the bottom lane, or left edge below the top lane
    const fromLeft = hz.dir > 0;
    const laneY = hz.laneZ - 16;
    const x = fromLeft ? 14 : this.viewW - w - 14;
    const y = fromLeft ? Math.round(laneY + 14 + 12) : Math.round(hz.laneZ - 42 - h);
    ctx.save();
    ctx.globalAlpha = on ? 1 : 0.55;
    ctx.fillStyle = on ? 'rgba(185, 28, 28, 0.9)' : 'rgba(69, 10, 10, 0.85)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
    // Warning triangle
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(x + 30, y + 12);
    ctx.lineTo(x + 50, y + 48);
    ctx.lineTo(x + 10, y + 48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x + 30, y + 45);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${this.isMobilePortrait ? 9 : 11}px "Press Start 2P", monospace`;
    ctx.fillText('VEHICLE APPROACHING!', x + 60, y + 26);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 17px "Noto Sans Devanagari", "Mangal", sans-serif';
    ctx.fillText('गाडी आउँदैछ!', x + 60, y + 50);
    // Flashing chevrons on the live lane at the edge the vehicle will come from (pointing its way)
    if (on) {
      const ly = fromLeft ? laneY : this.laneBottom - 30;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
      for (let k = 0; k < 3; k++) {
        const cx = fromLeft ? 30 + k * 26 : this.viewW - 30 - k * 26;
        ctx.save();
        if (fromLeft) {
          ctx.translate(cx, 0);
          ctx.scale(-1, 1);
          ctx.translate(-cx, 0);
        }
        ctx.beginPath();
        ctx.moveTo(cx, ly - 14);
        ctx.lineTo(cx - 14, ly);
        ctx.lineTo(cx, ly + 14);
        ctx.lineTo(cx + 6, ly + 14);
        ctx.lineTo(cx - 8, ly);
        ctx.lineTo(cx + 6, ly - 14);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // ===================== Bhatbhate Bhim rendering =====================
  /**
   * Temple monkey AI: scampers fast to a pounce range beside the player, crouches (windup), then leaps in a low arc
   * and bites on contact. Backs off between pounces and screeches now and then. Hurt / knockdown / KO use the
   * shared enemy states (handled before this is called).
   */
  private updateMonkeyAI(en: Enemy, p: Player, dt: number): void {
    const dx = p.x - en.x;
    const dz = p.z - en.z;
    const adx = Math.abs(dx);
    const clampToArena = () => {
      const w = this.waves.find((wv) => wv.spawned && !wv.cleared);
      if (w) en.x = Math.max(w.lockX + 30, Math.min(w.lockX + this.viewW - 30, en.x));
      const b = this.getWalkableBounds(en.x);
      en.z = Math.max(b.minY + 12, Math.min(b.maxY - 10, en.z));
    };

    if (en.state === 'flying') {
      en.stateTimer -= dt;
      en.x += en.vx * dt;
      clampToArena();
      if (
        !en.attackHitPlayer &&
        p.invulnTimer <= 0 &&
        p.state !== 'down' &&
        p.state !== 'falling' &&
        Math.abs(dz) <= Z_HIT_TOLERANCE &&
        Math.abs(p.x - en.x) <= 50 &&
        en.yOffset > -120
      ) {
        en.attackHitPlayer = true;
        this.animalHitPlayer(en.damage, en.facing, false, p);
        this.spawnSpark(en.x, en.z - 70, Math.random() < 0.5 ? 'BITE!' : 'SCRATCH!', '#f97316');
        en.vx *= -0.35; // bounce off the victim
      }
      const landed = en.yOffset >= 0 && en.vy === 0 && en.stateTimer < -0.12;
      if (landed || en.stateTimer < -1.6) {
        en.state = 'idle';
        en.vx = 0;
        en.yOffset = 0;
        en.vy = 0;
        en.aiCooldown = (0.75 + Math.random() * 0.75) / GOON_TEMPO;
      }
      return;
    }

    if (en.state === 'windup') {
      en.stateTimer -= dt;
      if (adx > 8) en.facing = dx > 0 ? 1 : -1;
      if (en.stateTimer <= 0) {
        en.state = 'flying';
        en.stateTimer = 0;
        en.vy = -420;
        en.yOffset = -1;
        en.vx = en.facing * Math.max(240, Math.min(430, adx * 1.85));
        en.attackHitPlayer = false;
        this.sound.playWhoosh();
      }
      return;
    }

    if (en.state === 'special') {
      en.stateTimer -= dt;
      if (en.stateTimer <= 0) {
        en.state = 'idle';
        en.aiCooldown = 0.35 / AI_TEMPO;
      }
      return;
    }

    // idle / walk / just recovered from a hit
    if (adx > 22) en.facing = dx > 0 ? 1 : -1;
    en.tacticRollCooldown = (en.tacticRollCooldown ?? 2.5) - dt;
    const side = dx > 0 ? -1 : 1; // the side of the player the monkey is on
    if (en.aiCooldown > 0) {
      // regroup a little out of reach, bobbing up and down the lane
      this.moveGoonToward(en, p.x + side * 165, p.z + Math.sin(this.elapsed * 2.2 + en.x * 0.01) * 26, en.speed * 0.55, dt, true);
      if (adx > 22) en.facing = dx > 0 ? 1 : -1;
      return;
    }
    const onScreen = en.x > this.cameraX + 20 && en.x < this.cameraX + this.viewW - 20;
    if (onScreen && adx > 85 && adx < 255 && Math.abs(dz) < 24 && p.state !== 'down') {
      en.state = 'windup';
      en.stateTimer = 0.26;
      en.facing = dx > 0 ? 1 : -1;
      return;
    }
    if (onScreen && adx > 200 && en.tacticRollCooldown <= 0) {
      en.tacticRollCooldown = 4 + Math.random() * 4;
      if (Math.random() < 0.45) {
        en.state = 'special';
        en.stateTimer = 0.9;
        this.spawnSpark(en.x, en.z - 70, 'SCREECH!', '#fde047');
        return;
      }
    }
    this.moveGoonToward(en, p.x + side * 175, p.z, en.speed, dt, false);
    if (adx > 22) en.facing = dx > 0 ? 1 : -1;
  }

  // ===================== 3D Mercenary Shotgun Villain =====================

  /** Bring a gunner in from a screen edge (queued until his sprites are baked, so a quota is never lost). */
  private spawnGunner(): void {
    if (!gunnerSpritesReady()) {
      this.gunnerPending++;
      return;
    }
    const { viewLeft, viewRight } = this.getViewportWorldBounds();
    const fromRight = Math.random() < 0.6;
    const x = fromRight ? viewRight + 90 : viewLeft - 90;
    const b = this.getWalkableBounds(Math.max(viewLeft, Math.min(viewRight, x)));
    const g = this.createEnemy('gunner', x, b.minY + 30 + Math.random() * Math.max(40, b.maxY - b.minY - 60));
    g.aiCooldown = 1.2;
    this.enemies.push(g);
  }

  /** Pending / boss-fight spawns + buckshot flight and damage (players only: no friendly fire). */
  private updateGunnerSystem(dt: number): void {
    if (this.gunnerPending > 0 && gunnerSpritesReady() && !this.bossCutscene) {
      this.gunnerPending--;
      this.spawnGunner();
    }
    // Stage 3 rooftop boss: one reinforcement once the boss is below ~75% HP
    if (this.currentStage === 3 && !this.gunnerBossReinforced && !this.bossIntroPending && !this.bossCutscene) {
      const boss = this.enemies.find((e) => e.type === 'vickey' && e.hp > 0);
      if (boss && boss.hp <= boss.maxHp * 0.75) {
        this.gunnerBossReinforced = true;
        this.spawnGunner();
        this.spawnSpark(this.cameraX + this.viewW * 0.5, this.laneTop + 40, 'MERCENARY BACKUP!', '#f97316');
      }
    }
    // True Final cave: one reinforcement shortly after Wakanda + Bear Bahadur join Broccoli
    if (this.gunnerCaveTimer >= 0 && !this.bossCutscene) {
      this.gunnerCaveTimer -= dt;
      if (this.gunnerCaveTimer < 0) {
        this.spawnGunner();
        this.spawnSpark(this.cameraX + this.viewW * 0.5, this.laneTop + 40, 'MERCENARY BACKUP!', '#f97316');
      }
    }

    this.updateGunnerSmoke(dt);
    for (let i = this.gunFlashes.length - 1; i >= 0; i--) {
      this.gunFlashes[i].life -= dt;
      if (this.gunFlashes[i].life <= 0) this.gunFlashes.splice(i, 1);
    }
    if (this.buckshot.length === 0) return;
    const players = this.getAllPlayerEntries()
      .map((e) => e.p)
      .filter((pl) => pl.lives > 0);
    for (let i = this.buckshot.length - 1; i >= 0; i--) {
      const b = this.buckshot[i];
      b.prevX = b.x;
      b.x += b.vx * dt;
      b.life -= dt;
      const lo = Math.min(b.prevX, b.x);
      const hi = Math.max(b.prevX, b.x);
      for (const pl of players) {
        const key = `${b.blast}:${pl.id}`;
        if (this.buckshotHits.has(key)) continue;
        if (pl.x < lo - 14 || pl.x > hi + 14) continue;
        if (Math.abs(pl.z - b.z) > 20) continue; // sidestep the lane...
        if (pl.yOffset < -45) continue; // ...or jump over the blast
        if (pl.invulnTimer > 0 || pl.state === 'down' || pl.state === 'falling') continue;
        this.buckshotHits.add(key);
        this.damagePlayer(16, b.vx > 0 ? 1 : -1, true, pl);
      }
      if (b.life <= 0 || b.x < this.cameraX - 80 || b.x > this.cameraX + this.viewW + 80) this.buckshot.splice(i, 1);
    }
    if (this.buckshot.length === 0) this.buckshotHits.clear();
  }

  /**
   * Shotgunner AI: holds mid-long range (220-350 px) on the player's lane (|dz| <= 18), then a fair 0.65 s telegraph:
   * pump rack (0.20 s) -> raise -> 180 deg locked aim with a red laser down the lane, then a dead-level buckshot blast
   * (fire 0.14 s + recoil 0.26 s) and a 2 s reload in guard.
   */
  private updateGunnerAI(en: Enemy, p: Player, dt: number): void {
    const dx = p.x - en.x;
    const dz = p.z - en.z;
    const adx = Math.abs(dx);
    if (en.state === 'windup') {
      en.stateTimer -= dt;
      if (en.stateTimer <= 0) this.fireGunner(en);
      return;
    }
    if (en.state === 'special') {
      en.stateTimer -= dt;
      if (en.stateTimer <= 0) {
        en.state = 'idle';
        en.aiCooldown = 2.0; // reload
      }
      return;
    }
    if (adx > 24) en.facing = dx > 0 ? 1 : -1;
    const camMin = this.cameraX + 70;
    const camMax = this.cameraX + this.viewW - 70;
    let side = dx > 0 ? -1 : 1; // stay on the side he is already on...
    let tx = p.x + side * 285;
    if (tx < camMin || tx > camMax) {
      side = -side as 1 | -1; // ...unless that spot is off-screen
      tx = p.x + side * 285;
    }
    tx = Math.max(camMin, Math.min(camMax, tx));
    const onScreen = en.x > camMin - 10 && en.x < camMax + 10;
    const inRange = adx >= 220 && adx <= 350 && Math.abs(dz) <= 18;
    if (onScreen && inRange && en.aiCooldown <= 0 && p.state !== 'down' && p.lives > 0) {
      en.state = 'windup';
      en.stateTimer = GUNNER_WINDUP;
      en.facing = dx > 0 ? 1 : -1; // dead-straight 0 / 180 deg, never diagonal
      this.sound.playShotgunPump();
      return;
    }
    if (Math.abs(tx - en.x) < 10 && Math.abs(dz) < 6) {
      en.state = 'idle';
      return;
    }
    const x0 = en.x;
    const z0 = en.z;
    this.moveGoonToward(en, tx, p.z, en.speed, dt, false);
    if (adx > 24) en.facing = dx > 0 ? 1 : -1; // always faces his target, even while backpedalling
    // stride phase follows the distance actually covered (runs backwards while backpedalling) -> zero foot-skate;
    // at his 125 px/s pace that is ~10-12 frames/s, slowing smoothly with Math.hypot of the real motion
    const mx = en.x - x0;
    const mz = en.z - z0;
    const dist = Math.hypot(mx, mz);
    const dir = Math.abs(mx) > Math.abs(mz) * 0.3 ? Math.sign(mx) * en.facing : 1;
    en.mkStart = (en.mkStart ?? 0) + (dir * dist) / (GUNNER_STRIDE_PX * this.getDepthScale(en.z));
    en.gunMoving = dist > 0.05;
  }

  /** The frame he is showing right now (drives drawing, the laser origin and the cigarette smoke). */
  private gunnerFrame(en: Enemy): GunnerFrame | null {
    if (this.enemyGetUpK(en) > 0.45) return getGunnerCombatFrame(GUNNER_POSE.hurt); // getting back up
    if (en.state === 'falling' || en.state === 'down' || en.hp <= 0) return getGunnerCombatFrame(GUNNER_POSE.dead);
    if (en.state === 'hurt') return getGunnerCombatFrame(GUNNER_POSE.hurt);
    if (en.state === 'windup') {
      const t = GUNNER_WINDUP - en.stateTimer;
      return getGunnerCombatFrame(t < 0.2 ? GUNNER_POSE.pump : t < 0.32 ? GUNNER_POSE.raise : GUNNER_POSE.aim);
    }
    if (en.state === 'special') return getGunnerCombatFrame(en.stateTimer > 0.26 ? GUNNER_POSE.fire : GUNNER_POSE.recoil);
    if (en.state === 'walk' && en.gunMoving) return getGunnerWalkFrame(en.mkStart ?? 0);
    return getGunnerCombatFrame(GUNNER_POSE.guard);
  }

  /** A point of the current frame (source px) in world space: x, and height above the ground. */
  private gunnerPoint(en: Enemy, f: GunnerFrame, px: number, py: number): { x: number; h: number } {
    const s = GUNNER_SCALE * this.getDepthScale(en.z);
    return { x: en.x + en.facing * (px - f.cx) * s, h: (f.h - py) * s - en.yOffset * this.getDepthScale(en.z) };
  }

  private fireGunner(en: Enemy): void {
    en.state = 'special';
    en.stateTimer = 0.4; // fire frame 0.14 s, then recoil 0.26 s
    const f = getGunnerCombatFrame(GUNNER_POSE.fire);
    const m = f ? this.gunnerPoint(en, f, f.muz[0] - 70, f.muz[1]) : { x: en.x + en.facing * 60, h: 120 };
    const blast = Math.floor(Math.random() * 1e9);
    for (let k = 0; k < 5; k++) {
      this.buckshot.push({
        x: m.x,
        prevX: m.x,
        z: en.z, // straight down his lane: vy = 0
        h: m.h + (k - 2) * 2.5,
        vx: en.facing * (1450 + k * 60),
        life: 0.7,
        blast,
      });
    }
    this.sound.playShotgunBlast();
    this.screenShake = Math.max(this.screenShake, 4);
  }

  /** cigarette smoke wisps (world x, height above ground at spawn), per living gunner */
  private gunnerSmoke: Array<{ x: number; z: number; y: number; vx: number; seed: number; t: number }> = [];
  private gunnerSmokeT = new Map<string, number>();
  private gunnerDeadAt = new WeakMap<Enemy, number>();

  private updateGunnerSmoke(dt: number): void {
    for (const en of this.enemies) {
      if (en.type !== 'gunner') continue;
      if (en.hp <= 0 || en.state === 'falling' || en.state === 'down') {
        if (!this.gunnerDeadAt.has(en)) this.gunnerDeadAt.set(en, this.elapsed);
        continue;
      }
      let t = (this.gunnerSmokeT.get(en.id) ?? Math.random() * 0.18) - dt;
      if (t <= 0) {
        t += 0.18;
        const f = this.gunnerFrame(en);
        if (f) {
          const tip = this.gunnerPoint(en, f, f.cig[0] + 2, f.cig[1] - 1);
          const n = Math.random() < 0.5 ? 1 : 2;
          for (let k = 0; k < n; k++) this.gunnerSmoke.push({ x: tip.x, z: en.z, y: en.z - tip.h, vx: 0, seed: Math.random() * 6.28, t: 0 });
        }
      }
      this.gunnerSmokeT.set(en.id, t);
    }
    for (let i = this.gunnerSmoke.length - 1; i >= 0; i--) {
      const s = this.gunnerSmoke[i];
      s.t += dt;
      if (s.t >= 0.85) {
        this.gunnerSmoke.splice(i, 1);
        continue;
      }
      s.vx = Math.sin(this.elapsed * 3 + s.seed) * 8;
      s.x += s.vx * dt;
      s.y += -22 * dt;
    }
    if (this.gunnerSmoke.length > 160) this.gunnerSmoke.splice(0, this.gunnerSmoke.length - 160);
  }

  private drawGunnerSmoke(): void {
    if (this.gunnerSmoke.length === 0) return;
    const ctx = this.ctx;
    ctx.save();
    for (const s of this.gunnerSmoke) {
      const k = s.t / 0.85;
      const a = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * 0.55;
      const r = (2.2 + k * 6) * this.getDepthScale(s.z);
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath();
      ctx.arc(s.x - this.cameraX, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawGunner(en: Enemy, ds: number): void {
    const f = this.gunnerFrame(en);
    if (!f) return;
    const lying = en.state === 'falling' || en.state === 'down' || en.hp <= 0;
    const ctx = this.ctx;
    const s = GUNNER_SCALE * ds;
    const w = f.w * s;
    const h = f.h * s;
    const sx = en.x - this.cameraX;
    if (lying) {
      // persistent dark blood pool under the body (grows in, never fades)
      const born = this.gunnerDeadAt.get(en) ?? this.elapsed;
      const g = Math.min(1, (this.elapsed - born) / 2.2);
      const rx = (16 + 50 * g) * ds;
      const ry = (5 + 13 * g) * ds;
      const px = sx - en.facing * w * 0.12;
      ctx.save();
      ctx.globalAlpha = 0.82;
      const grad = ctx.createRadialGradient(px, en.z, 1, px, en.z, rx);
      grad.addColorStop(0, '#2a0505');
      grad.addColorStop(0.7, '#5b0f0f');
      grad.addColorStop(1, 'rgba(91, 15, 15, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, en.z + 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(sx, en.z + 1, w * 0.48, 6 * ds, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // silhouette shadow, centred on the torso (frames are not centred on their crop)
      drawSilhouetteShadow(ctx, f.img, sx + en.facing * (w / 2 - f.cx * s), en.z, w, h, {
        facing: en.facing,
        yOffset: en.yOffset,
        slopeRad: this.getGroundSlopeRad(en.x),
        baseAlpha: 0.4,
        scaleY: -0.28,
        skewX: -0.36,
        footPadPx: 0,
      });
    }
    ctx.save();
    ctx.translate(sx, en.z + en.yOffset * ds);
    // KO frame has his head on the left: lie head-first in the direction he was knocked
    ctx.scale(lying && en.koDir ? -en.koDir : en.facing, 1);
    if (en.hitFlash > 0) ctx.filter = 'brightness(2.0)';
    // feet: the crop's bottom edge sits flush on the ground; x: torso centre on en.x (no slide between frames)
    ctx.drawImage(f.img, -f.cx * s, -h + (lying ? 3 * ds : 0), w, h);
    ctx.restore();

    // fair telegraph: vivid red laser dead-level down his firing lane, from the barrel tip to the target / screen edge
    if (en.state === 'windup' && en.hp > 0 && GUNNER_WINDUP - en.stateTimer >= 0.2) {
      const m = this.gunnerPoint(en, f, f.muz[0], f.muz[1]);
      const mx = m.x - this.cameraX;
      const my = en.z - m.h;
      let endX = en.facing > 0 ? this.viewW + 20 : -20;
      for (const entry of this.getAllPlayerEntries()) {
        const pl = entry.p;
        if (pl.lives <= 0 || Math.abs(pl.z - en.z) > 18) continue;
        const px = pl.x - this.cameraX;
        if ((px - mx) * en.facing > 0 && Math.abs(px - mx) < Math.abs(endX - mx)) endX = px - en.facing * 6;
      }
      const pulse = 0.6 + 0.4 * Math.sin(this.elapsed * 30);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255, 25, 25, ${(0.28 * pulse).toFixed(3)})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(endX, my);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255, 25, 25, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(endX, my, 0, endX, my, 10 + 4 * pulse);
      glow.addColorStop(0, `rgba(255, 220, 220, ${(0.95 * pulse).toFixed(3)})`);
      glow.addColorStop(0.35, `rgba(255, 30, 30, ${(0.8 * pulse).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(endX, my, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ===================== Stage 3 Ciya Cafe boss: tuxedo Vickey with a sledgehammer =====================

  /** Live slam shockwaves (world x/z of the hammer impact) + stone debris thrown by each impact. */

  /** Stage 1-1 Vickey's HP pool vs the shared Vickey pool */
  private static readonly KTM_VICKEY_HP = 1.3;
  /** hits in a row (no pause over 1.2 s) he takes before the combo breaker */
  private static readonly KTM_VICKEY_BREAK_HITS = 5;

  /** Boss Vickey in the kurta (stage 1-1 Kathmandu, stage 3 rooftop): combo breaker, whistle for minions, taunt, laugh */
  private isKtmVickey(en: Enemy): boolean {
    return en.type === 'vickey' && (this.currentStage === 1 || this.currentStage === 3);
  }

  /** taunting / whistling / laughing Vickey can't be hurt */
  private vickeyUntouchable(en: Enemy): boolean {
    return this.isKtmVickey(en) && (en.state === 'taunt' || en.state === 'whistle' || en.state === 'laugh');
  }

  /**
   * Stage 1-1 Vickey can't be stun-locked: called when a hit would make him flinch. True = he doesn't flinch
   * (still shrugging off a breaker / whistling, or this hit sets off the combo breaker: a ground slam that knocks the
   * hero down, then 1.8 s of no flinching).
   */
  private ktmVickeyShrugsOff(en: Enemy): boolean {
    if (!this.isKtmVickey(en)) return false;
    if (en.state === 'whistle' || en.state === 'taunt' || en.state === 'laugh' || (en.poiseUntil ?? 0) > this.elapsed) return true;
    if (this.elapsed - (en.lockLastHit ?? -99) > 1.2) en.lockHits = 0;
    en.lockLastHit = this.elapsed;
    en.lockHits = (en.lockHits ?? 0) + 1;
    if (en.lockHits < BeatEmUpEngine.KTM_VICKEY_BREAK_HITS) return false;
    en.lockHits = 0;
    en.poiseUntil = this.elapsed + 1.8;
    en.state = 'slam';
    en.stateTimer = 0.5;
    en.animTime = 0.12; // the slam lands almost at once
    en.armor = 1;
    en.attackHitPlayer = false;
    en.vx = 0;
    this.spawnSpark(en.x, en.z - 160, 'COMBO BREAKER!', '#f97316');
    return true;
  }

  /**
   * Boss Vickey's own moves (Stage 1-1, the Stage 3-2 elevator): with all his minions down, now and then he whistles
   * and 2-3 more run in; now and then he taunts from a distance; he laughs when a hero loses a life. True = busy with one.
   */
  private updateKtmVickeyWhistle(en: Enemy, p: Player, dt: number): boolean {
    if (en.state === 'whistle' || en.state === 'taunt' || en.state === 'laugh') {
      en.stateTimer -= dt;
      en.vx = 0;
      if (en.state === 'whistle' && !en.whistled && en.animTime >= 0.75) {
        en.whistled = true;
        this.spawnKtmVickeyMinions(2 + (Math.random() < 0.5 ? 1 : 0));
      }
      if (en.state !== 'laugh') en.facing = p.x >= en.x ? 1 : -1;
      if (en.stateTimer <= 0) {
        en.state = 'idle';
        en.armor = 0;
        en.aiCooldown = 0.3;
      }
      return true;
    }
    en.whistleCd = (en.whistleCd ?? 7) - dt;
    en.tauntCd = (en.tauntCd ?? 6) - dt;
    if (en.yOffset < 0 || (en.state !== 'idle' && en.state !== 'walk')) return false;
    const minionsUp = this.enemies.some((o) => o !== en && o.hp > 0);
    if (en.whistleCd <= 0 && !minionsUp) {
      // only once his minions are all down
      en.whistleCd = 15 + Math.random() * 6;
      this.startVickeyMove(en, p, 'whistle', VICKEY_WHISTLE_DUR);
      en.whistled = false;
      this.sound.playVickeyWhistle();
      this.spawnSpark(en.x, en.z - 175, 'FWEEET!', '#fde047');
      return true;
    }
    if (en.tauntCd <= 0 && Math.abs(p.x - en.x) > 230 && Math.random() < dt * 0.8) {
      en.tauntCd = 9 + Math.random() * 6;
      this.startVickeyMove(en, p, 'taunt', VICKEY_TAUNT_DUR);
      this.spawnSpark(en.x, en.z - 175, 'COME ON!', '#f97316');
      return true;
    }
    return false;
  }

  private startVickeyMove(en: Enemy, p: Player, state: 'whistle' | 'taunt' | 'laugh', dur: number): void {
    en.state = state;
    en.stateTimer = dur;
    en.animTime = 0;
    en.armor = 1;
    en.vx = 0;
    en.attackHitPlayer = false;
    if (state !== 'laugh') en.facing = p.x >= en.x ? 1 : -1;
  }

  /** a hero just lost a life: every Boss Vickey on his feet laughs at them for three seconds */
  private vickeyLaughAt(p: Player): void {
    let laughed = false;
    for (const en of this.enemies) {
      if (!this.isKtmVickey(en) || en.hp <= 0 || en.yOffset < 0) continue;
      if (en.state === 'falling' || en.state === 'down' || en.state === 'whistle' || en.state === 'slam' || en.state === 'charge') continue;
      this.startVickeyMove(en, p, 'laugh', VICKEY_LAUGH_DUR);
      en.facing = p.x >= en.x ? 1 : -1;
      laughed = true;
    }
    if (laughed) this.sound.playVickeyLaugh();
  }

  /** the minions Vickey whistles for: in from both edges of the screen */
  private spawnKtmVickeyMinions(n: number): void {
    const types: EnemyType[] = (['thug1', 'thug2', 'thug3', 'punk', 'kala', 'rekha', 'kalyani', 'champa'] as EnemyType[]).sort(() => Math.random() - 0.5);
    const { viewLeft, viewRight } = this.getViewportWorldBounds();
    const room = Math.max(0, MAX_ACTIVE_ENEMIES - this.enemies.filter((e) => e.hp > 0).length);
    for (let i = 0; i < Math.min(n, room); i++) {
      const t = types[i];
      const halfW = this.getEnemyHalfWidth(t);
      const fromRight = i % 2 === 0;
      const x = fromRight ? viewRight + halfW + 40 + i * 30 : viewLeft - halfW - 40 - i * 30;
      const b = this.getWalkableBounds(x);
      this.enemies.push(this.createEnemy(t, x, b.minY + 40 + ((i * 97) % Math.max(60, b.maxY - b.minY - 70))));
    }
  }

  // ===================== Live 3D tank (Stage 2 ally) =====================

  /** Shared turret easing: yaw/pitch toward a target, 0.08 per 60 Hz frame (frame-rate independent). */
  private easeTankAim(aim: { aimYaw?: number; yaw?: number; pitch: number }, yaw: number, pitch: number, dt: number): void {
    const k = 1 - Math.pow(1 - 0.08, Math.max(0, dt) * 60);
    const cur = aim.aimYaw ?? aim.yaw ?? 0;
    let d = yaw - cur;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const next = cur + d * k;
    if (aim.aimYaw !== undefined) aim.aimYaw = next;
    else aim.yaw = next;
    aim.pitch += (pitch - aim.pitch) * k;
  }

  /** 2.5D lane depth (screen px) -> world depth toward the camera, for turret yaw. */
  private static readonly TANK_DEPTH_K = 2.4;

  /** Stage 2: the background ally's turret tracks the live boss every frame (gameplay untouched). */
  private updatePokharaTankAim(dt: number): void {
    const boss = this.enemies.find((e) => e.type === 'vickey' && e.hp > 0);
    const tankX = pokharaTankX(this.viewW);
    const tankZ = this.laneTop - 12;
    const hull = this.pokharaTankHullPx();
    let yaw = 2.2;
    let pitch = 0.04;
    if (boss) {
      const dx = boss.x - tankX;
      const dz = (boss.z - tankZ) * BeatEmUpEngine.TANK_DEPTH_K;
      yaw = Math.atan2(dz, dx);
      const ds = this.getDepthScale(boss.z);
      const targetH = 70 * ds - boss.yOffset; // chest; follows jumps / knock-ups
      pitch = Math.max(-0.14, Math.min(0.32, Math.atan2(targetH - hull * 0.3, Math.max(80, Math.hypot(dx, dz)))));
    }
    this.easeTankAim(this.pokharaTankAim, yaw, pitch, dt);
  }

  private pokharaTankHullPx(): number {
    return this.viewW < 760 ? 165 : 205;
  }

  /** stageRenderer callback: draws the 3D ally tank in place of the 2D sprite (null -> 2D fallback). */
  private drawPokharaTank3D(ctx: CanvasRenderingContext2D, tx: number, ty: number) {
    if (!tankModelReady()) return null;
    if (!this.pokharaTankRig) this.pokharaTankRig = acquireTankRig();
    const rig = this.pokharaTankRig;
    if (!rig) return null;
    const flash = this.tankState.muzzleFlash;
    const res = drawTank3D(ctx, rig, {
      screenX: tx,
      groundY: ty - 2,
      hullPx: this.pokharaTankHullPx(),
      heading: 2.2, // parked three-quarters toward the viewer; the turret does the tracking
      aimYaw: this.pokharaTankAim.yaw,
      pitch: this.pokharaTankAim.pitch,
      recoil: flash > 0 ? Math.min(1, flash * 1.25) ** 2 : 0,
    });
    if (!res.ok) return null;
    this.pokharaTankMuzzle = { x: res.muzzleX + this.cameraX, y: res.muzzleY };
    return { ok: true, muzzleX: res.muzzleX, muzzleY: res.muzzleY, facing: -1 as const };
  }

  // ===================== Iron Stalker (Stage 4 mid-boss, ironStalker.ts) =====================

  private spawnStalker(): void {
    if (!this.stalker.ready) {
      this.stalkerPending = true; // (still streaming in: it comes as soon as it can)
      return;
    }
    this.stalkerPending = false;
    const half = this.stalker.halfX(this.laneTop + 80);
    const x = Math.max(this.cameraX + this.viewW + half * 0.6, CHITWAN_SLOPE_START - half);
    const b = this.getWalkableBounds(x);
    const en = this.createEnemy('stalker', x, b.minY + (b.maxY - b.minY) * 0.45);
    en.facing = -1;
    this.enemies.push(en);
    this.stalker.begin(en);
    this.stalkerHpLag = en.hp;
    this.machineBannerT = 2.8;
    this.machineBannerKind = 'stalker';
    this.sound.playSiren();
  }

  private updateStalker(dt: number): void {
    if (this.stalkerPending && !this.bossCutscene) this.spawnStalker();
    if (this.machineBannerT > 0) this.machineBannerT = Math.max(0, this.machineBannerT - dt);
    const en = this.enemies.find((e) => e.type === 'stalker');
    if (en) this.stalkerHpLag = Math.max(en.hp, this.stalkerHpLag - en.maxHp * 0.35 * dt);
    this.stalker.update(dt);
  }

  /** Player melee on the robot: hits anywhere along its body; light jabs do half, and enough damage staggers it. */
  private checkStalkerHit(p: Player, en: Enemy, reach: number, isSpecial: boolean, isFinisher: boolean, isP2: boolean, baseDmg: number): void {
    if (Math.abs(en.z - p.z) > Z_HIT_TOLERANCE + 24 + (isSpecial ? 24 : 0)) return;
    const hl = this.stalker.halfX(en.z);
    const near = en.x - hl;
    const far = en.x + hl;
    let hit: boolean;
    if (p.x >= near && p.x <= far) hit = true;
    else if (isSpecial) hit = Math.min(Math.abs(p.x - near), Math.abs(p.x - far)) <= reach;
    else {
      const edge = p.facing > 0 ? near - p.x : p.x - far;
      hit = edge >= -42 && edge <= reach;
    }
    if (!hit) return;
    p.attackHitIds.add(en.id);
    const light = p.state === 'punch1' || p.state === 'punch2';
    const dmg = this.oneHitFor(en) ? en.hp : light ? Math.max(3, Math.round(baseDmg * 0.5)) : baseDmg;
    en.hp = Math.max(0, en.hp - dmg);
    this.stalker.hurt(dmg);
    en.hitFlash = light ? 0.08 : 0.16;
    p.score += light ? 10 : 40;
    p.specialCharge = Math.min(100, p.specialCharge + (light ? 3 : 8));
    const heavy = isFinisher || isSpecial || p.state === 'punch3';
    this.sound.playMetalHit(heavy);
    if (heavy) this.sound.playPunch(true);
    this.screenShake = heavy ? 7 : 3;
    this.vibratePlayerPad(p, heavy ? 0.55 : 0.2, heavy ? 0.75 : 0.35, heavy ? 120 : 60);
    const ix = Math.max(near, Math.min(far, p.x + p.facing * 40));
    const iy = en.z - 70 - Math.random() * 40;
    this.spawnSpark(ix, iy - 20, light ? 'CLANG!' : heavy ? 'KRAANG!' : 'DENT!', light ? '#cbd5e1' : '#facc15');
    for (let k = 0; k < (heavy ? 12 : 6); k++) {
      this.hazardParticles.push({ x: ix, y: iy, vx: (Math.random() - 0.5) * 320, vy: -120 - Math.random() * 200, life: 0.35, max: 0.35, size: 2, kind: 2 });
    }
    const snap = { id: en.id, name: en.name, hp: Math.max(0, en.hp), maxHp: en.maxHp, isBoss: false, timer: en.hp <= 0 ? 1.4 : 4.2 };
    if (isP2) this.p2TargetEnemy = snap;
    else this.p1TargetEnemy = snap;
    if (en.hp <= 0) {
      p.koCount++;
      p.score += en.scoreValue;
      this.sound.playKO();
    }
  }

  // ===================== Stage 1-1 / 2-1: live-3D heavy-machinery mini-boss =====================
  // The roadblock car is gone: a wheeled excavator (Stage 1-1) / big utility truck (Stage 2-1) sits parked in its
  // place, wakes up when the players reach it and fights inside a camera-locked arena. HP = Boss Vickey's pool.

  // ===================== Final Stage: Nepal Police armoured truck (ally in the first Quesadilla fight) =====================

  private policeAlly: {
    phase: 'enter' | 'fight' | 'parked' | 'launched' | 'wreck';
    x: number;
    z: number;
    heading: number;
    aimYaw: number;
    wheelSpin: number;
    speed: number;
    gear: 1 | -1;
    tx: number;
    tz: number;
    waitT: number;
    fireT: number;
    recoil: number;
    flash: number;
    t: number;
    lift: number;
    vy: number;
    vx: number;
    roll: number;
    rollV: number;
    pitch: number;
    bounces: number;
    fxT: number;
    sirenT: number;
    muzzleWX: number;
    muzzleY: number;
    shot: { x0: number; y0: number; x1: number; y1: number; t: number; hit: boolean } | null;
  } | null = null;
  private policeStomp: { en: Enemy; t: number; x0: number; z0: number; tx: number; tz: number; hit: boolean } | null = null;
  private policeStompDone = false;
  private pendingPoliceThanksDone: (() => void) | null = null;

  private resetPoliceAlly(): void {
    this.policeAlly = null;
    this.policeStomp = null;
    this.policeStompDone = false;
    this.pendingPoliceThanksDone = null;
    releasePoliceTruckRenderer();
  }

  private policeLenPx(z: number): number {
    return Math.min(360, Math.max(210, this.viewW * 0.3)) * Math.sqrt(this.getDepthScale(z));
  }

  private policeMiniWave(): WaveZone | undefined {
    return this.waves.find((w) => w.isBoss && w.bossKind === 'mini');
  }

  /** Back half of the arena lane, inside the locked camera, so the heroes keep the foreground. */
  private pickPoliceTarget(a: NonNullable<BeatEmUpEngine['policeAlly']>): void {
    const L = this.policeLenPx(a.z);
    const minX = this.cameraX + L * 0.55;
    const maxX = this.cameraX + this.viewW - L * 0.55;
    const q = this.enemies.find((e) => e.type === 'quesadilla1');
    // keep some distance from Quesadilla so the shots read, but roam the whole width
    a.tx = policeSpot(a.x, minX, maxX, q ? q.x : null, L * 0.6, Math.random);
    const b = this.getWalkableBounds(a.tx);
    a.tz = b.minY + 18 + Math.random() * Math.max(10, (b.maxY - b.minY) * 0.42);
    a.gear = policeGear(a.heading, a.tx - a.x, (a.tz - a.z) * POLICE_DEPTH_K);
  }

  private updatePoliceAlly(dt: number): void {
    const wave = this.policeMiniWave();
    if (!wave) return;
    const q = this.enemies.find((e) => e.type === 'quesadilla1');
    let a = this.policeAlly;

    // ---- arrival: once the fight is on (intro dialogue done) the truck races in from the left, siren wailing
    if (!a) {
      if (!wave.spawned || wave.cleared || !q || q.hp <= 0 || this.bossIntroPending || this.bossCutscene || !policeTruckReady()) return;
      const L = this.policeLenPx(this.laneTop + 60);
      const b = this.getWalkableBounds(this.cameraX);
      a = this.policeAlly = {
        phase: 'enter',
        x: this.cameraX - L * 0.75,
        z: b.minY + 30,
        heading: 0,
        aimYaw: 0,
        wheelSpin: 0,
        speed: 300,
        gear: 1,
        tx: 0,
        tz: 0,
        waitT: 0,
        fireT: 2.5,
        recoil: 0,
        flash: 0,
        t: 0,
        lift: 0,
        vy: 0,
        vx: 0,
        roll: 0,
        rollV: 0,
        pitch: 0,
        bounces: 0,
        fxT: 0,
        sirenT: 0,
        muzzleWX: 0,
        muzzleY: 0,
        shot: null,
      };
      a.tx = this.cameraX + this.viewW * 0.3;
      a.tz = a.z + 20;
      this.spawnSpark(this.cameraX + this.viewW * 0.5, this.laneTop - 10, 'NEPAL POLICE TO THE RESCUE!', '#60a5fa');
    }
    a.t += dt;
    a.recoil = Math.max(0, a.recoil - dt * 4);
    a.flash = Math.max(0, a.flash - dt * 4);

    // ---- the shell in flight (fast tracer, ~0.18 s)
    if (a.shot) {
      a.shot.t += dt;
      if (!a.shot.hit && a.shot.t >= 0.18) {
        a.shot.hit = true;
        const tq = this.enemies.find((e) => e.type === 'quesadilla1');
        this.spawnBlast(1, a.shot.x1, a.shot.y1, 0.75);
        this.sound.playTankShellBoom(0.35); // (under the cannon's own thunder)
        if (tq && tq.hp > 0 && Math.abs(tq.x - a.shot.x1) < 140) {
          const dmg = Math.max(1, Math.round(tq.maxHp * 0.025));
          tq.hp = Math.max(1, tq.hp - dmg);
          tq.hitFlash = 0.22;
          this.screenShake = Math.max(this.screenShake, 6);
          this.spawnSpark(tq.x, tq.z - 150, `POLICE FIRE! -${dmg}`, '#60a5fa');
        }
      }
      if (a.shot.t > 0.32) a.shot = null;
    }

    // survived the fight (Quesadilla fled before he could stomp it): park where it stands, never tag along
    if ((a.phase === 'enter' || a.phase === 'fight') && (wave.cleared || !q || q.hp <= 0 || this.pendingMiniExitDone || this.bossCutscene?.mode === 'miniOutro')) {
      if (!this.policeStomp) a.phase = 'parked';
    }
    if (a.phase === 'parked') {
      a.speed = Math.sign(a.speed) * Math.max(0, Math.abs(a.speed) - 400 * dt);
      a.x += Math.cos(a.heading) * a.speed * dt;
      a.z += (Math.sin(a.heading) * a.speed * dt) / POLICE_DEPTH_K;
      a.wheelSpin += (a.speed * dt) / Math.max(1, this.policeLenPx(a.z) * 0.1);
      return;
    }
    if (a.phase === 'enter' || a.phase === 'fight') {
      // Quesadilla snaps at 40% HP: he goes for the truck (once)
      if (q && q.hp > 0 && !this.policeStompDone && !this.policeStomp && q.hp <= q.maxHp * 0.4 && a.phase === 'fight') {
        const L = this.policeLenPx(a.z);
        const side = q.x < a.x ? -1 : 1;
        this.policeStomp = { en: q, t: 0, x0: q.x, z0: q.z, tx: a.x + side * L * 0.22, tz: a.z + 3, hit: false };
        this.policeStompDone = true;
        q.armor = 1;
        this.sound.playBossRoar();
        this.spawnSpark(q.x, q.z - 190, 'QUESADILLA IS FURIOUS!', '#ef4444');
      }
      // drive: steer toward the target, ease off near it, idle a moment, pick the next spot
      const stomping = !!this.policeStomp;
      const dxT = a.tx - a.x;
      const dzT = (a.tz - a.z) * POLICE_DEPTH_K;
      const dist = Math.hypot(dxT, dzT);
      const driving = !stomping && a.waitT <= 0 && dist > POLICE_ARRIVE;
      if (driving) {
        policeSteer(a, dxT, dzT, a.phase === 'enter' ? 300 : 175, dt);
      } else if (!stomping) {
        if (a.phase === 'enter') {
          a.phase = 'fight';
          a.waitT = 0.8;
        }
        if (a.waitT <= 0) a.waitT = 1.2 + Math.random() * 1.6;
        a.waitT -= dt;
        if (a.waitT <= 0) this.pickPoliceTarget(a);
      }
      if (!driving) policeRoll(a, 0, dt);
      a.x += Math.cos(a.heading) * a.speed * dt;
      a.z += (Math.sin(a.heading) * a.speed * dt) / POLICE_DEPTH_K;
      const b = this.getWalkableBounds(a.x);
      a.z = Math.max(b.minY + 8, Math.min(b.maxY - 10, a.z));
      a.wheelSpin += (a.speed * dt) / Math.max(1, this.policeLenPx(a.z) * 0.1);
      // turret tracks Quesadilla
      if (q && q.hp > 0) {
        const want = Math.atan2((q.z - a.z) * POLICE_DEPTH_K, q.x - a.x);
        let d = want - a.aimYaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        a.aimYaw += Math.max(-2.6 * dt, Math.min(2.6 * dt, d));
        // fire every 5 s
        if (a.phase === 'fight' && !stomping && !this.bossCutscene) {
          a.fireT -= dt;
          if (a.fireT <= 0 && Math.abs(d) < 0.25) {
            a.fireT = 5;
            a.recoil = 1;
            a.shot = { x0: a.muzzleWX || a.x, y0: a.muzzleY || a.z - 120, x1: q.x, y1: q.z - 80 + q.yOffset, t: 0, hit: false };
            this.sound.playCannonFire();
            const R = Math.random;
            for (let i = 0; i < 3; i++) {
              this.pushBlast({ k: BFX.SMOKE, x: a.shot.x0, y: a.shot.y0, vx: (R() - 0.5) * 40, vy: -30 - R() * 30, life: 0.8 + R() * 0.4, size: 12 + R() * 10, c: 1, grow: 0.8 });
            }
          }
        }
      }
    } else if (a.phase === 'launched') {
      a.vy -= 1900 * dt;
      a.lift += a.vy * dt;
      a.x += a.vx * dt;
      a.roll += a.rollV * dt;
      a.pitch += (Math.sin(a.t * 6) * 0.25 - a.pitch) * Math.min(1, dt * 3);
      const L = this.policeLenPx(a.z);
      const rest = -(POLICE_TOTAL_H - POLICE_ROOF_H) * L;
      const minX = this.cameraX + L * 0.5;
      const maxX = this.cameraX + this.viewW - L * 0.5;
      if (a.x < minX || a.x > maxX) {
        a.x = Math.max(minX, Math.min(maxX, a.x));
        a.vx *= -0.3;
      }
      a.fxT -= dt;
      if (a.fxT <= 0) {
        a.fxT = 0.05;
        const R = Math.random;
        this.pushBlast({ k: BFX.SMOKE, x: a.x + (R() - 0.5) * L * 0.3, y: a.z - a.lift - L * 0.22, vx: (R() - 0.5) * 30, vy: -20 - R() * 30, life: 0.9 + R() * 0.5, size: 14 + R() * 12, c: 1, grow: 0.8 });
      }
      if (a.vy < 0 && a.lift <= (a.bounces === 0 ? 0 : rest)) {
        if (a.bounces === 0) {
          // crashes down on its roof: big hit, one bounce, flips the rest of the way over
          a.bounces = 1;
          a.lift = 0;
          a.vy = 320;
          a.vx *= 0.35;
          const target = Math.PI * Math.round((a.roll - Math.PI) / (Math.PI * 2)) * 2 + Math.PI;
          a.rollV = (target - a.roll) / 0.34;
          this.spawnBlast(2, a.x, a.z - L * 0.1, 1.1);
          this.sound.playCarCrash();
          this.sound.playMetalClang(0.05, 0.2);
          this.screenShake = Math.max(this.screenShake, 18);
          for (const { p: pl } of this.getAllPlayerEntries()) this.vibratePlayerPad(pl, 0.8, 1, 300);
          const R = Math.random;
          for (let i = 0; i < 14; i++) {
            this.pushBlast({ k: BFX.CHUNK, x: a.x + (R() - 0.5) * L * 0.4, y: a.z - L * 0.15, vx: (R() - 0.5) * 560, vy: -240 - R() * 300, life: 1 + R() * 0.5, size: 4 + R() * 5, g: 900, rot: R() * 6, vr: (R() - 0.5) * 16, c: 1 });
          }
        } else {
          // settles upside-down for good
          const target = Math.PI * Math.round((a.roll - Math.PI) / (Math.PI * 2)) * 2 + Math.PI;
          a.roll = target;
          a.rollV = 0;
          a.pitch = 0;
          a.lift = rest;
          a.vy = 0;
          a.vx = 0;
          a.phase = 'wreck';
          a.t = 0;
          this.spawnBlast(2, a.x, a.z - L * 0.18, 1.2);
          this.sound.playBigExplosion(0.9);
          this.screenShake = Math.max(this.screenShake, 14);
        }
      }
    } else {
      // ---- the burning wreck stays for the rest of the scene
      if (a.x < this.cameraX - 600 || a.x > this.cameraX + this.viewW + 600) return;
      const L = this.policeLenPx(a.z);
      a.fxT -= dt;
      if (a.fxT <= 0) {
        a.fxT = 0.15;
        const R = Math.random;
        this.pushBlast({ k: BFX.SMOKE, x: a.x + (R() - 0.5) * L * 0.4, y: a.z - L * 0.2, vx: -12 + (R() - 0.5) * 22, vy: -55 - R() * 35, life: 1.6 + R() * 0.8, size: 13 + R() * 13, c: R() < 0.15 ? 3 : R() < 0.6 ? 1 : 0, grow: 0.6 });
        this.pushBlast({ k: BFX.FIREBALL, x: a.x + (R() - 0.5) * L * 0.5, y: a.z - L * 0.12 - R() * L * 0.08, vy: -45 - R() * 40, life: 0.35 + R() * 0.25, size: 10 + R() * 12, c: 0, grow: 0.45 });
        if (R() < 0.35) this.pushBlast({ k: BFX.EMBER, x: a.x + (R() - 0.5) * L * 0.4, y: a.z - L * 0.18, vx: (R() - 0.5) * 60, vy: -90 - R() * 80, life: 0.9 + R() * 0.6, size: 2 + R() * 2, c: 0 });
      }
    }
  }

  /** Quesadilla's scripted rage stomp on the truck: roar, leap onto it, slam. Returns true while it owns his update. */
  private updatePoliceStompQ(en: Enemy, dt: number): boolean {
    const st = this.policeStomp;
    if (!st || st.en !== en) return false;
    const a = this.policeAlly;
    if (en.hp <= 0 || !a) {
      this.policeStomp = null;
      if (a && (a.phase === 'fight' || a.phase === 'enter')) this.launchPoliceTruck(en.x < a.x ? 1 : -1);
      return false;
    }
    st.t += dt;
    en.armor = 1;
    en.vx = 0;
    en.vy = 0;
    en.facing = st.tx >= st.x0 ? 1 : -1;
    const ROAR = 0.75;
    const LEAP = 0.8;
    if (st.t < ROAR) {
      if (en.state !== 'windup') {
        en.state = 'windup';
        en.animTime = 0;
      }
      en.yOffset = 0;
    } else if (st.t < ROAR + LEAP) {
      if (en.state !== 'flying') {
        en.state = 'flying';
        en.animTime = 0;
        this.sound.playWhoosh();
      }
      const u = (st.t - ROAR) / LEAP;
      const e = u * u * (3 - 2 * u);
      en.x = st.x0 + (st.tx - st.x0) * e;
      en.z = st.z0 + (st.tz - st.z0) * e;
      en.yOffset = -Math.sin(Math.PI * u) * 260;
    } else {
      en.yOffset = 0;
      if (!st.hit) {
        st.hit = true;
        en.state = 'slam';
        en.animTime = 0;
        en.stateTimer = 0.55;
        en.attackHitPlayer = true; // the slam is aimed at the truck, not the heroes
        this.sound.playSlam();
        this.spawnSpark(en.x, en.z - 40, 'RAGE STOMP!', '#ef4444');
        this.launchPoliceTruck(en.x < a.x ? 1 : -1);
      }
      if (st.t > ROAR + LEAP + 0.7) {
        this.policeStomp = null;
        en.state = 'idle';
        en.animTime = 0;
        en.armor = 0;
        en.aiCooldown = 0.6;
        return false;
      }
    }
    return true;
  }

  private launchPoliceTruck(dir: number): void {
    const a = this.policeAlly;
    if (!a || a.phase === 'launched' || a.phase === 'wreck') return;
    const L = this.policeLenPx(a.z);
    a.phase = 'launched';
    a.t = 0;
    a.shot = null;
    a.speed = 0;
    a.vy = 860;
    a.vx = dir * 240;
    a.lift = 0;
    a.bounces = 0;
    // roll about its long axis; it must come down past the roof (one and a half turns, toward the camera)
    a.rollV = (Math.PI * 2.6) / 0.9;
    this.spawnBlast(2, a.x, a.z - L * 0.2, 1.0);
    this.sound.playBigExplosion(0.8);
    this.sound.playMetalClang(0, 0.22);
    this.screenShake = Math.max(this.screenShake, 20);
    for (let si = 0; si <= this.extraPlayers.length; si++) this.rumbleSlot(si, 0.8, 1, 260);
    // the roof turret is torn off and tumbles away
    const R = Math.random;
    for (let i = 0; i < 10; i++) {
      this.pushBlast({ k: BFX.CHUNK, x: a.x, y: a.z - L * 0.4, vx: dir * (120 + R() * 380), vy: -380 - R() * 260, life: 1.2 + R() * 0.5, size: 5 + R() * 6, g: 900, rot: R() * 6, vr: (R() - 0.5) * 18, c: 1 });
    }
    this.spawnSpark(a.x, a.z - L * 0.6, 'OFFICER DOWN!', '#93c5fd');
  }

  private pushPoliceDrawables(drawables: Array<{ z: number; draw: () => void }>): void {
    const a = this.policeAlly;
    if (!a || a.x < this.cameraX - 700 || a.x > this.cameraX + this.viewW + 700) return;
    drawables.push({ z: a.phase === 'wreck' ? a.z - 0.5 : a.z, draw: () => this.drawPoliceAlly(a) });
  }

  private drawPoliceAlly(a: NonNullable<BeatEmUpEngine['policeAlly']>): void {
    const ctx = this.ctx;
    const L = this.policeLenPx(a.z);
    const alive = a.phase === 'enter' || a.phase === 'fight' || a.phase === 'parked';
    const sx = a.x - this.cameraX;
    const res = drawPoliceTruck3D(ctx, {
      screenX: sx,
      groundY: a.z,
      lenPx: L,
      heading: a.heading,
      aimYaw: a.aimYaw,
      wheelSpin: a.wheelSpin,
      lift: a.lift,
      roll: a.roll,
      pitch: a.pitch,
      recoil: a.recoil,
      flash: a.flash,
      char: a.phase === 'wreck' ? Math.min(1, 0.45 + a.t / 1.5) : a.phase === 'launched' ? 0.3 : 0,
      noTurret: !alive,
      vibY: alive && a.phase !== 'parked' && Math.abs(a.speed) > 20 ? Math.sin(this.realClock() * 40) * 0.6 : 0,
    });
    if (!res.ok) return;
    if (alive) {
      a.muzzleWX = res.muzzleX + this.cameraX;
      a.muzzleY = res.muzzleY;
      // red / blue lightbar
      const blink = Math.floor(this.realClock() * 6) % 2 === 0;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [bx, by, red] of [
        [res.beaconLX, res.beaconLY, blink],
        [res.beaconRX, res.beaconRY, !blink],
      ] as const) {
        const r = L * 0.16;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
        g.addColorStop(0, red ? 'rgba(255,90,90,0.95)' : 'rgba(90,150,255,0.95)');
        g.addColorStop(0.25, red ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(bx - r, by - r, r * 2, r * 2);
      }
      ctx.restore();
    }
    const sh = a.shot;
    if (sh) {
      const u = Math.min(1, sh.t / 0.18);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (sh.t < 0.08) {
        // muzzle flash
        const mx = sh.x0 - this.cameraX;
        const g = ctx.createRadialGradient(mx, sh.y0, 0, mx, sh.y0, 34);
        g.addColorStop(0, 'rgba(255,250,220,1)');
        g.addColorStop(0.4, 'rgba(255,190,80,0.7)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(mx - 34, sh.y0 - 34, 68, 68);
      }
      if (!sh.hit) {
        const hx = sh.x0 + (sh.x1 - sh.x0) * u - this.cameraX;
        const hy = sh.y0 + (sh.y1 - sh.y0) * u;
        const tx = sh.x0 + (sh.x1 - sh.x0) * Math.max(0, u - 0.35) - this.cameraX;
        const ty = sh.y0 + (sh.y1 - sh.y0) * Math.max(0, u - 0.35);
        const g = ctx.createLinearGradient(tx, ty, hx, hy);
        g.addColorStop(0, 'rgba(255,200,90,0)');
        g.addColorStop(1, 'rgba(255,245,200,1)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private machineParked: { kind: MachineKind; x: number; z: number } | null = null;
  private machineWrecks: Array<{ kind: MachineKind; x: number; z: number; heading: number; slew: number; boom: number; stick: number; t: number; booms: number; fxT: number }> = [];
  private machineFires: Array<{ x: number; z: number; t: number; life: number; fxT: number; hitCd: Record<string, number> }> = [];
  private machineCracks: Array<{ x: number; z: number; t: number; seed: number }> = [];
  private machineBannerT = 0;
  private machineBannerKind: MachineKind | 'stalker' = 'excavator';

  private resetMachineBoss(): void {
    this.machineParked = null;
    this.machineWrecks = [];
    this.machineFires = [];
    this.machineCracks = [];
    this.machineBannerT = 0;
    releaseMachineRenderer();
  }

  /** The arena wave: locked so the parked machine (where the roadblock car stood) is well inside the screen. */
  private machineWaveZone(kind: MachineKind): WaveZone {
    const lockX = Math.max(7000, Math.round(STAGE1_ROADBLOCK_X - this.viewW * 0.66));
    return { triggerX: Math.max(7120, lockX + 100), lockX, count: 0, spawned: false, cleared: false, machine: kind };
  }

  /** Model length (px) at a lane depth (bumper to bucket for the excavator). */
  private machineLenPx(kind: MachineKind, z: number): number {
    const base = kind === 'excavator' ? Math.min(530, Math.max(280, this.viewW * 0.41)) : Math.min(470, Math.max(250, this.viewW * 0.36));
    return base * Math.sqrt(this.getDepthScale(z));
  }

  /** Body extent behind / ahead of the chassis centre along its heading, and lane half-depth (px). */
  private machineBox(kind: MachineKind, z: number): { back: number; front: number; halfZ: number } {
    const L = this.machineLenPx(kind, z);
    return kind === 'excavator'
      ? { back: L * 0.4, front: L * 0.27, halfZ: Math.max(26, L * 0.085) }
      : { back: L * 0.48, front: L * 0.5, halfZ: Math.max(28, L * 0.095) };
  }

  private machineSpan(en: Enemy): { x0: number; x1: number; halfZ: number } {
    const mb = en.machine!;
    const b = this.machineBox(mb.kind, en.z);
    return mb.fwd > 0 ? { x0: en.x - b.back, x1: en.x + b.front, halfZ: b.halfZ } : { x0: en.x - b.front, x1: en.x + b.back, halfZ: b.halfZ };
  }

  /** Horizontal distance from x to the machine's body (0 inside). */
  private machineEdgeDist(en: Enemy, x: number): number {
    const sp = this.machineSpan(en);
    return x < sp.x0 ? sp.x0 - x : x > sp.x1 ? x - sp.x1 : 0;
  }

  private machineDmgMult(en: Enemy): number {
    return en.damage / 44; // Boss Vickey's player-count difficulty scaling
  }

  private spawnMachineBoss(kind: MachineKind): void {
    const park = this.machineParked;
    const x = park?.x ?? this.cameraX + this.viewW + 220;
    const z = park?.z ?? (this.laneTop + this.laneBottom) * 0.5;
    this.machineParked = null;
    const en = this.createEnemy('machine', x, z);
    // HP pool = Boss Vickey's (same player-count scaling); only her HP / difficulty numbers are referenced
    const ref = this.createEnemy('vickey', x, z);
    en.hp = en.maxHp = ref.maxHp;
    en.hpPlayers = ref.hpPlayers;
    en.damage = ref.damage;
    en.name = kind === 'excavator' ? 'RAMPAGE EXCAVATOR' : 'RUNAWAY UTILITY TRUCK';
    en.facing = -1;
    const brain: MachineBrain = {
      kind,
      mode: 'wake',
      t: 0,
      heading: Math.PI,
      fwd: -1,
      steer: 0,
      vx: 0,
      vz: 0,
      wheelSpin: 0,
      slew: 0,
      boom: kind === 'excavator' ? -0.32 : 0,
      stick: kind === 'excavator' ? 0.5 : 0,
      pitch: 0,
      roll: 0,
      rollV: 0,
      cd: 1.4,
      last: [],
      lockX: 0,
      lockZ: z,
      side: 1,
      a0: 0,
      a1: 0,
      hitCd: {},
      struck: false,
      fx: { exX: 0, exY: 0, bX: 0, bY: 0, lX: 0, lY: 0, rX: 0, rY: 0, ok: false },
      smokeT: 0,
      rumbleT: 0,
      beepAt: 0,
      drops: 0,
      hpLag: en.hp,
    };
    en.machine = brain;
    this.enemies.push(en);
    this.machineBannerT = 2.8;
    this.machineBannerKind = kind;
    this.sound.playSiren();
    this.sound.playCarHorn();
    this.screenShake = Math.max(this.screenShake, 6);
  }

  private setMachineMode(mb: MachineBrain, mode: MachineBrain['mode']): void {
    mb.mode = mode;
    mb.t = 0;
    mb.struck = false;
    mb.beepAt = 0;
    mb.hitCd = {};
  }

  private easeTo(cur: number, target: number, rate: number, dt: number): number {
    const d = target - cur;
    const step = rate * dt;
    return Math.abs(d) <= step ? target : cur + Math.sign(d) * step;
  }

  private updateMachineAI(en: Enemy, players: Player[], dt: number): boolean {
    const mb = en.machine;
    if (!mb) return true;
    en.yOffset = 0;
    en.vy = 0;
    en.vx = 0;
    if (en.state !== 'idle') {
      en.state = 'idle';
      en.stateTimer = 0;
    }
    if (en.hp <= 0) {
      this.destroyMachine(en);
      return true;
    }
    const exc = mb.kind === 'excavator';
    const K = MACHINE_DEPTH_K;
    mb.t += dt;
    mb.cd -= dt;
    for (const k of Object.keys(mb.hitCd)) {
      mb.hitCd[k] -= dt;
      if (mb.hitCd[k] <= 0) delete mb.hitCd[k];
    }
    mb.hpLag = en.hp >= mb.hpLag ? en.hp : Math.max(en.hp, mb.hpLag - en.maxHp * 0.3 * dt);
    // sprung body wobble (hits, braking)
    mb.rollV += (-mb.roll * 70 - mb.rollV * 7) * dt;
    mb.roll += mb.rollV * dt;
    mb.roll = Math.max(-0.08, Math.min(0.08, mb.roll));

    const L = this.machineLenPx(mb.kind, en.z);
    const box = this.machineBox(mb.kind, en.z);
    const rage = en.hp < en.maxHp * 0.5;
    const tempo = rage ? 1.3 : 1;
    const dmgK = this.machineDmgMult(en);
    const viewL = this.cameraX;
    const viewR = this.cameraX + this.viewW;

    let p: Player | null = null;
    let bd = Infinity;
    for (const pl of players) {
      const d = Math.abs(pl.x - en.x) + Math.abs(pl.z - en.z) * 2 + (pl.state === 'down' ? 500 : 0);
      if (d < bd) {
        bd = d;
        p = pl;
      }
    }
    const dx = p ? p.x - en.x : 0;
    const dzl = p ? p.z - en.z : 0;
    let vx = 0;
    let vz = 0;
    const baseHeading = mb.fwd > 0 ? 0 : Math.PI;
    const turned = Math.abs(mb.heading - baseHeading) < 0.5;
    const reach = L * 0.56; // bucket reach (3D px) from the chassis centre
    const laneToward = (z: number, speed: number) => Math.max(-speed, Math.min(speed, (z - en.z) * 3));
    const slewToward = (wx: number, wz: number) => {
      let a = Math.atan2((wz - en.z) * K, wx - en.x) - mb.heading;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      return Math.max(-1.15, Math.min(1.15, a));
    };
    const pick = (choice: MachineBrain['mode'], alt: MachineBrain['mode']): MachineBrain['mode'] =>
      mb.last.length >= 2 && mb.last[0] === choice && mb.last[1] === choice ? alt : choice;
    const startAttack = (mode: MachineBrain['mode']) => {
      this.setMachineMode(mb, mode);
      mb.last.unshift(mode);
      mb.last.length = Math.min(mb.last.length, 2);
    };

    switch (mb.mode) {
      case 'wake': {
        const dur = exc ? 1.9 : 1.6;
        // hold the wake-up until the 3D model is in (normally loaded long before; capped so a failed load still fights)
        if (!machineModelReady(mb.kind) && mb.lockX < 6) {
          mb.lockX += dt; // lockX doubles as the load-wait timer until the first attack sets it
          mb.t = 0;
          break;
        }
        if (mb.t > 0.15 && mb.beepAt === 0) {
          mb.beepAt = 1;
          this.sound.playHarleyRev(1.2);
        }
        if (exc) {
          mb.boom = this.easeTo(mb.boom, mb.t > 0.6 ? 0.18 : -0.32, 0.9, dt);
          mb.stick = this.easeTo(mb.stick, mb.t > 0.6 ? -0.1 : 0.5, 1.1, dt);
        }
        mb.smokeT -= dt * 3;
        if (mb.t >= dur) {
          this.setMachineMode(mb, 'roam');
          mb.cd = 0.8;
        }
        break;
      }
      case 'roam': {
        if (!p) break;
        if (Math.abs(dx) > L * 0.22) {
          const want: 1 | -1 = dx >= 0 ? 1 : -1;
          if (want !== mb.fwd) mb.fwd = want;
        }
        if (exc) {
          const wantX = p.x - mb.fwd * reach * 0.92;
          vx = Math.max(-120 * tempo, Math.min(120 * tempo, (wantX - en.x) * 1.6));
          vz = laneToward(p.z, 68 * tempo);
          mb.slew = this.easeTo(mb.slew, slewToward(p.x, p.z), 1.6, dt);
          const d3 = Math.hypot(dx, dzl * K) / L;
          mb.boom = this.easeTo(mb.boom, Math.max(-0.2, Math.min(0.42, 0.16 - (d3 - 0.55) * 0.7)) + Math.sin(this.elapsed * 1.7) * 0.03, 0.8, dt);
          mb.stick = this.easeTo(mb.stick, -0.05 + Math.sin(this.elapsed * 1.3) * 0.05, 0.8, dt);
          if (mb.cd <= 0 && turned) {
            const ahead = dx * mb.fwd;
            const adz = Math.abs(dzl);
            if (adz < 55 && ahead > L * 0.18 && ahead < L * 0.82) startAttack(pick('teleSlam', 'teleSweep'));
            else if (adz < 50 && ahead >= L * 0.82) startAttack(pick('teleCharge', 'teleSlam'));
            else if (adz >= 55 && adz < 200 && Math.abs(dx) < L * 0.8) startAttack(pick('teleSweep', 'teleSlam'));
            else if (mb.cd < -2.2) startAttack(adz < 90 ? 'teleCharge' : 'teleSlam');
          }
        } else {
          const D = Math.max(L * 0.95, Math.min(L * 1.6, this.viewW * 0.45));
          let wantX = p.x - mb.fwd * D;
          const lo = viewL + box.back + 12;
          const hi = viewR - box.back - 12;
          wantX = Math.max(lo, Math.min(hi, wantX));
          vx = Math.max(-170 * tempo, Math.min(170 * tempo, (wantX - en.x) * 1.4));
          vz = laneToward(p.z, 80 * tempo);
          if (mb.cd <= 0 && turned) {
            const ahead = dx * mb.fwd;
            if (ahead < L * 0.55 || (rage && Math.random() < 0.35 && mb.last[0] !== 'teleHazard')) startAttack('teleHazard');
            else startAttack(pick('teleRam', 'teleHazard'));
          }
        }
        break;
      }
      // ---------------- excavator: telegraphed bucket slam ----------------
      case 'teleSlam': {
        const dur = 0.95 / tempo;
        if (mb.t <= dt * 1.5 && p) {
          // lock the landing point (planted: the machine does not move while it aims)
          let lx = p.x - en.x;
          let lz = (p.z - en.z) * K;
          const d = Math.hypot(lx, lz);
          const r = Math.max(reach * 0.45, Math.min(reach * 1.15, d));
          if (d > 1) {
            lx = (lx / d) * r;
            lz = (lz / d) * r;
          } else {
            lx = mb.fwd * reach;
            lz = 0;
          }
          const b = this.getWalkableBounds(en.x + lx);
          mb.lockX = en.x + lx;
          mb.lockZ = Math.max(b.minY + 10, Math.min(b.maxY - 8, en.z + lz / K));
        }
        mb.slew = this.easeTo(mb.slew, slewToward(mb.lockX, mb.lockZ), 3.2, dt);
        mb.boom = this.easeTo(mb.boom, 0.62, 1.6, dt);
        mb.stick = this.easeTo(mb.stick, -0.72, 2.0, dt);
        this.machineBeep(mb, dur);
        if (mb.t >= dur) this.setMachineMode(mb, 'slam');
        break;
      }
      case 'slam': {
        mb.boom = this.easeTo(mb.boom, -0.3, 8.5, dt);
        mb.stick = this.easeTo(mb.stick, 0.45, 9, dt);
        if (mb.t >= 0.15 && !mb.struck) {
          mb.struck = true;
          this.machineSlamImpact(mb.lockX, mb.lockZ, Math.round(34 * dmgK));
        }
        if (mb.t >= 0.5) {
          this.setMachineMode(mb, 'recover');
          mb.cd = rage ? 1.1 : 1.8;
        }
        break;
      }
      // ---------------- excavator: telegraphed rush ----------------
      case 'teleCharge': {
        const dur = 1.0 / tempo;
        if (mb.t <= dt * 1.5 && p) {
          mb.fwd = p.x >= en.x ? 1 : -1;
          mb.lockZ = p.z;
        }
        vx = -mb.fwd * 55; // backs up, revving
        vz = laneToward(mb.lockZ, 150);
        mb.slew = this.easeTo(mb.slew, 0, 2.5, dt);
        mb.boom = this.easeTo(mb.boom, 0.02, 1.5, dt);
        mb.stick = this.easeTo(mb.stick, 0.75, 2, dt);
        mb.smokeT -= dt * 4;
        this.machineBeep(mb, dur);
        if (mb.t >= dur) {
          this.setMachineMode(mb, 'charge');
          this.sound.playHarleyRev(0.9);
        }
        break;
      }
      case 'charge': {
        vx = mb.fwd * 600 * Math.sqrt(tempo);
        const front = mb.fwd > 0 ? en.x + box.front : en.x - box.front;
        if ((mb.fwd > 0 ? front >= viewR - 14 : front <= viewL + 14) || mb.t > 2.4) {
          this.machineBrake(en);
          this.setMachineMode(mb, 'recover');
          mb.cd = rage ? 1.0 : 1.6;
        }
        break;
      }
      // ---------------- excavator: telegraphed boom swing across the lanes ----------------
      case 'teleSweep': {
        const dur = 0.8 / tempo;
        if (mb.t <= dt * 1.5 && p) {
          const a = slewToward(p.x, p.z);
          const sg: 1 | -1 = a >= 0 ? 1 : -1;
          mb.side = sg;
          mb.a0 = Math.max(-1.2, Math.min(1.2, a - sg * 1.15));
          mb.a1 = Math.max(-1.25, Math.min(1.25, a + sg * 0.6));
        }
        mb.slew = this.easeTo(mb.slew, mb.a0, 2.6, dt);
        mb.boom = this.easeTo(mb.boom, -0.12, 1.4, dt);
        mb.stick = this.easeTo(mb.stick, 0.32, 1.6, dt);
        this.machineBeep(mb, dur);
        if (mb.t >= dur) {
          this.setMachineMode(mb, 'sweep');
          this.sound.playWhoosh();
        }
        break;
      }
      case 'sweep': {
        const dur = 0.42;
        const k = Math.min(1, mb.t / dur);
        const prev = mb.slew;
        mb.slew = mb.a0 + (mb.a1 - mb.a0) * (k * k * (3 - 2 * k));
        this.machineSweepHits(en, prev, mb.slew, L, Math.round(24 * dmgK));
        if (mb.t >= dur + 0.05) {
          this.setMachineMode(mb, 'recover');
          mb.cd = rage ? 1.0 : 1.6;
        }
        break;
      }
      // ---------------- truck: telegraphed lane ram ----------------
      case 'teleRam': {
        const dur = 1.1 / tempo;
        if (mb.t <= dt * 1.5 && p) {
          mb.fwd = p.x >= en.x ? 1 : -1;
          mb.lockZ = p.z;
          this.sound.playCarHorn();
        }
        vx = -mb.fwd * 40;
        vz = laneToward(mb.lockZ, 150);
        mb.smokeT -= dt * 4;
        this.machineBeep(mb, dur);
        if (mb.t >= dur) {
          this.setMachineMode(mb, 'ram');
          this.sound.playHarleyRev(1.0);
        }
        break;
      }
      case 'ram': {
        vx = mb.fwd * 720 * (rage ? 1.12 : 1);
        if (rage && p) vz = laneToward(p.z, 75); // phase 2: homes in on the target's lane
        const backEdge = mb.fwd > 0 ? en.x - box.back : en.x + box.back;
        if ((mb.fwd > 0 ? backEdge > viewR - L * 0.38 : backEdge < viewL + L * 0.38) || mb.t > 3) {
          this.machineBrake(en);
          this.setMachineMode(mb, 'turn');
          mb.lockX = mb.fwd * 520; // skid speed
          mb.fwd = mb.fwd > 0 ? -1 : 1;
        }
        break;
      }
      case 'turn': {
        // skid to a stop, then swing the nose round through the camera side
        mb.lockX = this.easeTo(mb.lockX, 0, 1100, dt);
        vx = mb.lockX;
        vz = laneToward((this.laneTop + this.laneBottom) * 0.5, 40);
        if (mb.t >= 1.15) {
          this.setMachineMode(mb, 'roam');
          mb.cd = rage ? 0.6 : 1.0;
        }
        break;
      }
      // ---------------- truck: burning-oil hazard ----------------
      case 'teleHazard': {
        const dur = 0.85 / tempo;
        if (mb.t <= dt * 1.5 && p) mb.fwd = p.x >= en.x ? 1 : -1;
        this.machineBeep(mb, dur);
        if (mb.t >= dur) {
          this.setMachineMode(mb, 'hazard');
          mb.drops = 0;
          mb.lockX = 0;
        }
        break;
      }
      case 'hazard': {
        vx = -mb.fwd * 240; // reverses, spilling burning oil from the rear
        const maxDrops = rage ? 4 : 3;
        mb.lockX -= dt;
        if (mb.lockX <= 0 && mb.drops < maxDrops) {
          mb.lockX = 0.38;
          mb.drops++;
          const rx = mb.fwd > 0 ? en.x - box.back * 0.95 : en.x + box.back * 0.95;
          this.machineFires.push({ x: rx, z: en.z + (Math.random() - 0.5) * 14, t: 0, life: 4.6, fxT: 0, hitCd: {} });
          this.sound.playBodyThud();
        }
        const rear = mb.fwd > 0 ? en.x - box.back : en.x + box.back;
        if (mb.t >= 1.7 || (mb.fwd > 0 ? rear <= viewL + 10 : rear >= viewR - 10)) {
          this.setMachineMode(mb, 'recover');
          mb.cd = rage ? 1.0 : 1.5;
        }
        break;
      }
      case 'recover': {
        if (exc) {
          mb.boom = this.easeTo(mb.boom, 0.12, 0.9, dt);
          mb.stick = this.easeTo(mb.stick, -0.05, 1, dt);
        }
        if (mb.t >= (rage ? 0.55 : 0.85)) this.setMachineMode(mb, 'roam');
        break;
      }
    }

    // heading: base direction + steering while shifting lanes (wheeled: no sideways crab)
    mb.steer = this.easeTo(mb.steer, Math.max(-0.42, Math.min(0.42, (vz * K) / (Math.abs(vx) + 110))), 1.6, dt);
    const headingTarget = (mb.fwd > 0 ? 0 : Math.PI) + mb.fwd * mb.steer;
    const turnRate = mb.mode === 'turn' ? 3.2 : exc ? 2.1 : 2.4;
    mb.heading = this.easeTo(mb.heading, headingTarget, turnRate, dt);
    en.facing = mb.fwd;

    // integrate + keep inside the arena (the truck's ram may run partly off-screen before it turns)
    const prevVx = mb.vx;
    mb.vx = vx;
    mb.vz = vz;
    en.x += vx * dt;
    en.z += vz * dt;
    const offOk = mb.mode === 'ram' || mb.mode === 'turn';
    const sp = this.machineSpan(en);
    const minX = offOk ? viewL - L * 0.2 : viewL + 6 + (en.x - sp.x0);
    const maxX = offOk ? viewR + L * 0.2 : viewR - 6 - (sp.x1 - en.x);
    en.x = Math.max(minX, Math.min(maxX, en.x));
    const b = this.getWalkableBounds(en.x);
    en.z = Math.max(b.minY + box.halfZ * 0.6, Math.min(b.maxY - box.halfZ * 0.4, en.z));
    const along = vx * Math.cos(mb.heading) + vz * K * Math.sin(mb.heading);
    mb.wheelSpin += (along / (L * (exc ? 0.104 : 0.2))) * dt;
    mb.pitch = this.easeTo(mb.pitch, Math.max(-0.05, Math.min(0.05, ((vx - prevVx) / Math.max(dt, 1e-3)) * mb.fwd * 0.00006)), 0.4, dt);

    // engine: rumble, exhaust smoke
    const onScreen = en.x + L * 0.5 > viewL && en.x - L * 0.5 < viewR;
    mb.rumbleT -= dt;
    if (mb.rumbleT <= 0 && onScreen) {
      mb.rumbleT = 0.24;
      this.sound.playTankRumble(Math.abs(vx) > 20 ? 0.9 : 0.4);
    }
    mb.smokeT -= dt;
    if (mb.smokeT <= 0 && mb.fx.ok) {
      const revving = mb.mode === 'teleCharge' || mb.mode === 'teleRam' || mb.mode === 'wake' || mb.mode === 'charge' || mb.mode === 'ram';
      mb.smokeT = revving ? 0.05 : 0.16;
      const R = Math.random;
      this.pushBlast({
        k: BFX.SMOKE,
        x: mb.fx.exX + this.cameraX + (R() - 0.5) * 6,
        y: mb.fx.exY - 4,
        vx: -mb.fwd * (20 + R() * 30) + (R() - 0.5) * 16,
        vy: -60 - R() * 50,
        life: 0.9 + R() * 0.6,
        size: (revving ? 9 : 6) + R() * 6,
        c: revving && R() < 0.5 ? 3 : 1,
        grow: 0.6,
      });
    }
    this.machineCrushAndBlock(en, dmgK);
    return false;
  }

  /** Lock-on beeps speeding up through a telegraph. */
  private machineBeep(mb: MachineBrain, dur: number): void {
    if (mb.t >= mb.beepAt) {
      const u = Math.min(1, mb.t / dur);
      this.sound.playLockOnBeep(u);
      mb.beepAt = mb.t + Math.max(0.09, 0.36 - u * 0.26);
    }
  }

  private machineBrake(en: Enemy): void {
    const mb = en.machine!;
    this.sound.playTireScreech();
    mb.rollV += 1.6;
    this.screenShake = Math.max(this.screenShake, 5);
    const R = Math.random;
    for (let i = 0; i < 8; i++) {
      this.pushBlast({ k: BFX.DUST, x: en.x + (R() - 0.5) * 160, y: en.z - 4, vx: mb.fwd * (40 + R() * 80), vy: -20 - R() * 30, life: 0.7 + R() * 0.5, size: 14 + R() * 12, c: 0, grow: 0.8 });
    }
  }

  private machineSlamImpact(x: number, z: number, dmg: number): void {
    this.sound.playSlam();
    this.sound.playBigExplosion(0.45);
    this.screenShake = Math.max(this.screenShake, 13);
    this.groundShakeTimer = Math.max(this.groundShakeTimer, 0.5);
    this.spawnBlast(1, x, z - 8, 0.75);
    const R = Math.random;
    for (let i = 0; i < 14; i++) {
      const a = R() * Math.PI * 2;
      this.pushBlast({ k: BFX.DUST, x: x + Math.cos(a) * 30, y: z - 4 + Math.sin(a) * 10, vx: Math.cos(a) * (90 + R() * 120), vy: -30 - R() * 60, life: 0.8 + R() * 0.5, size: 14 + R() * 14, c: 0, grow: 0.9 });
    }
    for (let i = 0; i < 10; i++) {
      this.pushBlast({ k: BFX.CHUNK, x, y: z - 10, vx: (R() - 0.5) * 380, vy: -200 - R() * 220, life: 0.9 + R() * 0.4, size: 3 + R() * 4, g: 900, rot: R() * 6, vr: (R() - 0.5) * 14, c: 1 });
    }
    this.machineCracks.push({ x, z, t: 0, seed: R() * 1000 });
    if (this.machineCracks.length > 6) this.machineCracks.shift();
    for (const { p: pl } of this.getAllPlayerEntries()) {
      if (pl.lives <= 0 || pl.state === 'down' || pl.invulnTimer > 0) continue;
      const nx = (pl.x - x) / 100;
      const nz = (pl.z - z) / 44;
      const d = nx * nx + nz * nz;
      if (d <= 1 && pl.yOffset >= -70) {
        // under the bucket
        this.damagePlayer(dmg, pl.x >= x ? 1 : -1, true, pl);
        this.vibratePlayerPad(pl, 1, 1, 260);
        this.spawnSpark(pl.x, pl.z - 130, 'CRUSHED!', '#f97316');
      } else if (pl.yOffset >= -30) {
        // shockwave ring: lighter hit, no knockdown
        const sx = (pl.x - x) / 190;
        const sz = (pl.z - z) / 70;
        if (sx * sx + sz * sz <= 1) {
          this.damagePlayer(Math.round(dmg * 0.3), pl.x >= x ? 1 : -1, false, pl);
          this.vibratePlayerPad(pl, 0.5, 0.6, 140);
        }
      }
    }
  }

  /** Boom swing: hits anyone the bucket passes over between the previous and current slew angles. */
  private machineSweepHits(en: Enemy, prevSlew: number, slew: number, L: number, dmg: number): void {
    const mb = en.machine!;
    const K = MACHINE_DEPTH_K;
    const lo = Math.min(prevSlew, slew) - 0.18;
    const hi = Math.max(prevSlew, slew) + 0.18;
    for (const { p: pl } of this.getAllPlayerEntries()) {
      if (pl.lives <= 0 || pl.state === 'down' || pl.invulnTimer > 0 || pl.yOffset < -80 || mb.hitCd[pl.id]) continue;
      const lx = pl.x - en.x;
      const lz = (pl.z - en.z) * K;
      const r = Math.hypot(lx, lz);
      if (r < L * 0.2 || r > L * 0.72) continue;
      let a = Math.atan2(lz, lx) - mb.heading;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      if (a < lo || a > hi) continue;
      mb.hitCd[pl.id] = 1;
      // knocked along the swing direction
      const swingDir = Math.sign(mb.a1 - mb.a0) || 1;
      const tang = Math.cos(mb.heading + a + (swingDir * Math.PI) / 2);
      this.damagePlayer(dmg, tang >= 0 ? 1 : -1, true, pl);
      this.vibratePlayerPad(pl, 0.85, 0.9, 200);
      this.sound.playMetalClang();
      this.spawnSpark(pl.x, pl.z - 130, 'BUCKET SWING!', '#f97316');
    }
  }

  /** Solid body for players; a charging / ramming machine runs them over. */
  private machineCrushAndBlock(en: Enemy, dmgK: number): void {
    const mb = en.machine!;
    const sp = this.machineSpan(en);
    const charging = mb.mode === 'charge' || mb.mode === 'ram';
    for (const { p: pl } of this.getAllPlayerEntries()) {
      if (pl.lives <= 0 || pl.yOffset < -80) continue;
      const pz = Math.abs(pl.z - en.z);
      if (pz > sp.halfZ || pl.x < sp.x0 - 12 || pl.x > sp.x1 + 12) continue;
      if (charging && !mb.hitCd[pl.id] && pl.invulnTimer <= 0 && pl.state !== 'down' && pl.state !== 'falling') {
        mb.hitCd[pl.id] = 1.1;
        this.damagePlayer(Math.round((mb.kind === 'truck' ? 30 : 28) * dmgK), mb.fwd, true, pl);
        this.vibratePlayerPad(pl, 1, 1, 280);
        pl.x = mb.fwd > 0 ? sp.x1 + 34 : sp.x0 - 34;
        this.sound.playCarCrash();
        this.screenShake = Math.max(this.screenShake, 10);
        this.spawnSpark(pl.x, pl.z - 130, mb.kind === 'truck' ? 'RAMMED!' : 'RUN OVER!', '#ef4444');
        continue;
      }
      // push out along the shallowest side
      const penL = pl.x - (sp.x0 - 12);
      const penR = sp.x1 + 12 - pl.x;
      const penZ = sp.halfZ - pz;
      const b = this.getWalkableBounds(pl.x);
      const nz = pl.z >= en.z ? en.z + sp.halfZ + 1 : en.z - sp.halfZ - 1;
      const zOk = nz <= b.maxY - 10 && nz >= b.minY + 12;
      if (zOk && penZ < Math.min(penL, penR)) pl.z = nz;
      else if (penL < penR) pl.x = sp.x0 - 12;
      else pl.x = sp.x1 + 12;
    }
  }

  private hurtMachine(en: Enemy, dmg: number, p: Player, heavy: boolean): void {
    const mb = en.machine!;
    en.hp = Math.max(0, en.hp - dmg);
    en.hitFlash = heavy ? 0.16 : 0.08;
    mb.lastHitter = p.id;
    mb.rollV += (heavy ? 1.6 : 0.6) * (p.x < en.x ? 1 : -1);
    this.sound.playMetalHit(heavy); // recorded steel impact (heavier on finishers / specials)
    this.screenShake = Math.max(this.screenShake, heavy ? 6 : 3);
    if (en.hp <= 0) {
      p.koCount++;
      p.score += en.scoreValue;
      this.sound.playKO();
    }
  }

  private spawnMachineSparks(x: number, y: number, heavy: boolean, text: string): void {
    this.spawnSpark(x, y - 20, text, heavy ? '#facc15' : '#cbd5e1');
    for (let k = 0; k < (heavy ? 12 : 6); k++) {
      this.hazardParticles.push({ x, y, vx: (Math.random() - 0.5) * 320, vy: -120 - Math.random() * 200, life: 0.35, max: 0.35, size: 2, kind: 2 });
    }
  }

  /** Player melee on the machine: wide body hitbox, light jabs chip it, nothing staggers it. */
  private checkMachineHit(p: Player, en: Enemy, reach: number, isSpecial: boolean, isFinisher: boolean, baseDmg: number): void {
    const sp = this.machineSpan(en);
    if (Math.abs(en.z - p.z) > sp.halfZ + 22 + (isSpecial ? 24 : 0)) return;
    let hit: boolean;
    if (p.x >= sp.x0 && p.x <= sp.x1) hit = true;
    else if (isSpecial) hit = Math.min(Math.abs(p.x - sp.x0), Math.abs(p.x - sp.x1)) <= reach;
    else {
      const edge = p.facing > 0 ? sp.x0 - p.x : p.x - sp.x1;
      hit = edge >= -42 && edge <= reach;
    }
    if (!hit) return;
    p.attackHitIds.add(en.id);
    const light = p.state === 'punch1' || p.state === 'punch2';
    const heavy = isFinisher || isSpecial || p.state === 'punch3';
    const dmg = this.oneHitFor(en) ? en.hp : light ? Math.max(4, Math.round(baseDmg * 0.6)) : baseDmg;
    this.hurtMachine(en, dmg, p, heavy);
    p.score += light ? 10 : 40;
    p.specialCharge = Math.min(100, p.specialCharge + (light ? 3 : 8));
    this.vibratePlayerPad(p, heavy ? 0.55 : 0.2, heavy ? 0.75 : 0.35, heavy ? 120 : 60);
    const ix = Math.max(sp.x0, Math.min(sp.x1, p.x + p.facing * 40));
    this.spawnMachineSparks(ix, en.z - 80 - Math.random() * 60, heavy, light ? 'CLANG!' : heavy ? `KRAANG! -${dmg}` : `DENT! -${dmg}`);
  }

  private destroyMachine(en: Enemy): void {
    const mb = en.machine!;
    this.machineWrecks.push({ kind: mb.kind, x: en.x, z: en.z, heading: mb.heading, slew: mb.slew, boom: mb.boom, stick: mb.stick, t: 0, booms: 0, fxT: 0.3 });
    this.spawnSpark(en.x, en.z - 240, mb.kind === 'excavator' ? 'EXCAVATOR WRECKED!' : 'UTILITY TRUCK WRECKED!', '#facc15');
    // the old roadblock-car reward: 1UP + full HP for whoever landed the final blow, plus a tandoori drop
    const killer = this.getAllPlayerEntries().find(({ p }) => p.id === mb.lastHitter)?.p ?? this.player;
    if (killer.lives > 0) {
      killer.lives += 1;
      killer.hp = killer.maxHp;
      this.spawnSpark(killer.x, killer.z - 150, '1UP + FULL HP!', '#22c55e');
      this.sound.playPickup();
    }
    const b = this.getWalkableBounds(en.x);
    this.items.push({
      id: `machine_drop_${Date.now()}`,
      type: 'tandoori',
      x: en.x,
      z: Math.max(b.minY + 20, Math.min(b.maxY - 10, en.z + 50)),
      bobPhase: 0,
      ttl: 40,
      startX: en.x,
      startZ: en.z,
      jumpTimer: 0,
      jumpDur: 0.6,
    });
    // spilled oil burns out quickly once the truck is gone
    for (const f of this.machineFires) f.life = Math.min(f.life, f.t + 0.8);
  }

  /** Wreck explosion chain + smoke, burning oil, slam cracks, banner timer. */
  private updateMachineSystem(dt: number): void {
    if (this.machineBannerT > 0) this.machineBannerT = Math.max(0, this.machineBannerT - dt);
    for (const wk of this.machineWrecks) {
      wk.t += dt;
      const L = this.machineLenPx(wk.kind, wk.z);
      const seq = [0, 0.32, 0.66, 1.0, 1.45];
      while (wk.booms < seq.length && wk.t >= seq[wk.booms]) {
        const last = wk.booms === seq.length - 1;
        const bx = wk.x + (Math.random() - 0.5) * L * (last ? 0.2 : 0.7);
        const by = wk.z - L * (last ? 0.16 : 0.08 + Math.random() * 0.22);
        this.spawnBlast(last ? 2 : 1, bx, by, last ? 1.25 : 0.9);
        if (last) this.sound.playBigExplosion(1);
        else this.sound.playTankShellBoom();
        this.screenShake = Math.max(this.screenShake, last ? 16 : 8);
        if (last) {
          for (const { p: pl } of this.getAllPlayerEntries()) this.vibratePlayerPad(pl, 0.9, 1, 320);
          const R = Math.random;
          for (let i = 0; i < 16; i++) {
            this.pushBlast({ k: BFX.CHUNK, x: wk.x + (R() - 0.5) * L * 0.3, y: wk.z - L * 0.2, vx: (R() - 0.5) * 620, vy: -260 - R() * 320, life: 1.1 + R() * 0.5, size: 4 + R() * 5, g: 900, rot: R() * 6, vr: (R() - 0.5) * 16, c: 1 });
          }
        }
        wk.booms++;
      }
      if (wk.x < this.cameraX - 500 || wk.x > this.cameraX + this.viewW + 500) continue;
      wk.fxT -= dt;
      if (wk.fxT <= 0) {
        wk.fxT = wk.t < 6 ? 0.15 : 0.3;
        const R = Math.random;
        this.pushBlast({ k: BFX.SMOKE, x: wk.x + (R() - 0.4) * L * 0.35, y: wk.z - L * 0.32, vx: -14 + (R() - 0.5) * 24, vy: -60 - R() * 45, life: 1.8 + R() * 0.9, size: 20 + R() * 20, c: R() < 0.25 ? 3 : R() < 0.7 ? 1 : 0, grow: 0.7 });
        if (wk.t < 10 && R() < 0.8) {
          this.pushBlast({ k: BFX.FIREBALL, x: wk.x + (R() - 0.5) * L * 0.3, y: wk.z - L * 0.26 - R() * 8, vy: -50 - R() * 40, life: 0.35 + R() * 0.2, size: 11 + R() * 10, c: 0, grow: 0.4 });
        }
      }
    }
    for (let i = this.machineFires.length - 1; i >= 0; i--) {
      const f = this.machineFires[i];
      f.t += dt;
      if (f.t >= f.life) {
        this.machineFires.splice(i, 1);
        continue;
      }
      for (const k of Object.keys(f.hitCd)) {
        f.hitCd[k] -= dt;
        if (f.hitCd[k] <= 0) delete f.hitCd[k];
      }
      const lit = f.t > 0.3 && f.t < f.life - 0.3;
      if (lit) {
        const mEn = this.enemies.find((e) => e.machine);
        const dmg = Math.round(10 * (mEn ? this.machineDmgMult(mEn) : 1));
        for (const { p: pl } of this.getAllPlayerEntries()) {
          if (pl.lives <= 0 || pl.state === 'down' || pl.invulnTimer > 0 || pl.yOffset < -24 || f.hitCd[pl.id]) continue;
          const nx = (pl.x - f.x) / 62;
          const nz = (pl.z - f.z) / 24;
          if (nx * nx + nz * nz > 1) continue;
          f.hitCd[pl.id] = 0.8;
          this.damagePlayer(dmg, pl.x >= f.x ? 1 : -1, false, pl);
          this.spawnSpark(pl.x, pl.z - 120, 'BURNING OIL!', '#fb923c');
        }
      }
      f.fxT -= dt;
      if (lit && f.fxT <= 0 && f.x > this.cameraX - 80 && f.x < this.cameraX + this.viewW + 80) {
        f.fxT = 0.09;
        const R = Math.random;
        this.pushBlast({ k: BFX.FIREBALL, x: f.x + (R() - 0.5) * 90, y: f.z - 4 - R() * 6, vx: (R() - 0.5) * 20, vy: -60 - R() * 60, life: 0.32 + R() * 0.25, size: 9 + R() * 9, c: 0, grow: 0.5 });
        if (R() < 0.3) this.pushBlast({ k: BFX.SMOKE, x: f.x + (R() - 0.5) * 70, y: f.z - 30, vx: (R() - 0.5) * 20, vy: -50 - R() * 30, life: 1.2 + R() * 0.5, size: 12 + R() * 10, c: 3, grow: 0.7 });
      }
    }
    for (let i = this.machineCracks.length - 1; i >= 0; i--) {
      this.machineCracks[i].t += dt;
      if (this.machineCracks[i].t > 4) this.machineCracks.splice(i, 1);
    }
  }

  // ---------------- drawing ----------------

  private pushMachineDrawables(drawables: Array<{ z: number; draw: () => void }>): void {
    if (this.currentStage !== 1 && this.currentStage !== 2) return;
    const machine = this.enemies.find((e) => e.machine);
    if (this.machineFires.length || this.machineCracks.length || machine) {
      drawables.push({ z: -1e6, draw: () => this.drawMachineGround(machine) }); // painted on the road, under everyone
    }
    const park = this.machineParked;
    if (park && park.x > this.cameraX - 700 && park.x < this.cameraX + this.viewW + 700) {
      drawables.push({
        z: park.z,
        draw: () => {
          const exc = park.kind === 'excavator';
          const L = this.machineLenPx(park.kind, park.z);
          const res = drawMachine3D(this.ctx, park.kind, {
            screenX: park.x - this.cameraX,
            groundY: park.z,
            lenPx: L,
            heading: Math.PI,
            wheelSpin: 0,
            boom: exc ? -0.32 : 0,
            stick: exc ? 0.5 : 0,
          });
          if (!res.ok) this.drawMachineFallback(park.x - this.cameraX, park.z, L);
        },
      });
    }
    for (const wk of this.machineWrecks) {
      if (wk.x < this.cameraX - 700 || wk.x > this.cameraX + this.viewW + 700) continue;
      drawables.push({
        z: wk.z - 0.5,
        draw: () => {
          const sink = Math.min(1, wk.t / 0.9);
          drawMachine3D(this.ctx, wk.kind, {
            screenX: wk.x - this.cameraX,
            groundY: wk.z + sink * 4,
            lenPx: this.machineLenPx(wk.kind, wk.z),
            heading: wk.heading,
            wheelSpin: 0,
            slew: wk.slew + 0.25 * sink,
            boom: wk.boom + (-0.36 - wk.boom) * sink, // boom slumps onto the road
            stick: wk.stick + (0.7 - wk.stick) * sink,
            bodyRoll: 0.05 * sink,
            bodyPitch: -0.03 * sink,
            char: Math.min(1, wk.t / 1.4),
            flash: wk.t < 1.5 ? Math.max(0, Math.sin(wk.t * 22)) * 0.5 : 0,
          });
        },
      });
    }
  }

  private drawMachineFallback(sx: number, gy: number, L: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, gy, L * 0.42, L * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a16207';
    ctx.fillRect(sx - L * 0.36, gy - L * 0.42, L * 0.72, L * 0.3);
    ctx.fillStyle = '#1f2937';
    for (const wx of [-0.22, 0.22]) {
      ctx.beginPath();
      ctx.arc(sx + wx * L, gy - L * 0.08, L * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawMachineEnemy(en: Enemy): void {
    const mb = en.machine;
    if (!mb) return;
    const L = this.machineLenPx(mb.kind, en.z);
    const moving = Math.abs(mb.vx) + Math.abs(mb.vz) > 5;
    const revving = mb.mode === 'wake' || mb.mode === 'teleCharge' || mb.mode === 'teleRam';
    const vib = Math.sin(this.elapsed * 34) * (revving ? 1.8 : moving ? 1.3 : 0.5);
    const tele = mb.mode.startsWith('tele');
    const rage = en.hp < en.maxHp * 0.5;
    const glow = tele ? 0.3 + 0.3 * Math.sin(this.elapsed * 20) : rage ? 0.1 + 0.07 * Math.sin(this.elapsed * 5) : 0;
    const sx = en.x - this.cameraX;
    const res = drawMachine3D(this.ctx, mb.kind, {
      screenX: sx,
      groundY: en.z,
      lenPx: L,
      heading: mb.heading,
      wheelSpin: mb.wheelSpin,
      slew: mb.slew,
      boom: mb.boom,
      stick: mb.stick,
      bodyPitch: mb.pitch,
      bodyRoll: mb.roll,
      vibY: vib,
      flash: en.hitFlash > 0 ? 1 : 0,
      glow,
    });
    if (!res.ok) {
      this.drawMachineFallback(sx, en.z, L);
      mb.fx.ok = false;
      return;
    }
    mb.fx = { exX: res.exhaustX, exY: res.exhaustY, bX: res.beaconX, bY: res.beaconY, lX: res.lightX, lY: res.lightY, rX: res.rearX, rY: res.rearY, ok: true };
    // amber beacon (always), headlight flashes while lining up a ram / charge, hazard strobe
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beaconOn = Math.sin(this.elapsed * (mb.mode === 'teleHazard' || mb.mode === 'hazard' ? 26 : 9)) > 0;
    if (beaconOn) {
      const g = ctx.createRadialGradient(res.beaconX, res.beaconY, 0, res.beaconX, res.beaconY, 26);
      g.addColorStop(0, 'rgba(255, 200, 60, 0.95)');
      g.addColorStop(1, 'rgba(255, 140, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(res.beaconX - 26, res.beaconY - 26, 52, 52);
    }
    if ((mb.mode === 'teleRam' || mb.mode === 'teleCharge' || mb.mode === 'ram' || mb.mode === 'charge') && Math.sin(this.elapsed * 30) > -0.2) {
      const r = mb.mode === 'ram' || mb.mode === 'charge' ? 60 : 44;
      const g = ctx.createRadialGradient(res.lightX, res.lightY, 0, res.lightX, res.lightY, r);
      g.addColorStop(0, 'rgba(255, 255, 230, 0.95)');
      g.addColorStop(0.35, 'rgba(255, 240, 180, 0.45)');
      g.addColorStop(1, 'rgba(255, 220, 120, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(res.lightX - r, res.lightY - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  /** Telegraphs, burning oil and slam cracks painted on the road surface. */
  private drawMachineGround(en: Enemy | undefined): void {
    const ctx = this.ctx;
    const cam = this.cameraX;
    // slam cracks
    for (const c of this.machineCracks) {
      const a = Math.max(0, 1 - c.t / 4);
      ctx.save();
      ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = 'rgba(20, 16, 12, 0.55)';
      ctx.beginPath();
      ctx.ellipse(c.x - cam, c.z, 70, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 7; i++) {
        const ang = ((c.seed + i * 53) % 360) * (Math.PI / 180);
        let px = c.x - cam;
        let py = c.z;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let s = 1; s <= 3; s++) {
          px += Math.cos(ang + Math.sin(c.seed + i * 3 + s) * 0.5) * 30;
          py += Math.sin(ang + Math.sin(c.seed + i * 7 + s) * 0.5) * 10;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    // burning oil
    for (const f of this.machineFires) {
      const fade = Math.min(1, f.t / 0.3) * Math.min(1, (f.life - f.t) / 0.5);
      const x = f.x - cam;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = 'rgba(12, 10, 8, 0.78)';
      ctx.beginPath();
      ctx.ellipse(x, f.z, 64, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      if (f.t > 0.3) {
        ctx.globalCompositeOperation = 'lighter';
        const flick = 0.75 + 0.25 * Math.sin(this.elapsed * 23 + f.x);
        const g = ctx.createRadialGradient(x, f.z - 6, 0, x, f.z - 6, 72);
        g.addColorStop(0, `rgba(255, 170, 60, ${(0.55 * flick).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 80, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, f.z - 6, 72, 30, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (!en?.machine || en.hp <= 0) return;
    const mb = en.machine;
    const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 22);
    const L = this.machineLenPx(mb.kind, en.z);
    ctx.save();
    if (mb.mode === 'teleSlam') {
      const x = mb.lockX - cam;
      const u = Math.min(1, mb.t / (0.95 / (en.hp < en.maxHp * 0.5 ? 1.3 : 1)));
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.16 + 0.14 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, mb.lockZ, 100, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 90, 90, ${(0.6 + 0.4 * pulse).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, mb.lockZ, 100 * (1 - u) + 8, 44 * (1 - u) + 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 118, mb.lockZ);
      ctx.lineTo(x + 118, mb.lockZ);
      ctx.moveTo(x, mb.lockZ - 52);
      ctx.lineTo(x, mb.lockZ + 52);
      ctx.stroke();
    } else if (mb.mode === 'teleCharge' || mb.mode === 'teleRam') {
      const sp = this.machineSpan(en);
      const z = mb.mode === 'teleRam' ? mb.lockZ : en.z;
      const x0 = mb.fwd > 0 ? sp.x1 - cam : 0;
      const x1 = mb.fwd > 0 ? this.viewW : sp.x0 - cam;
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.12 + 0.12 * pulse).toFixed(3)})`;
      ctx.fillRect(x0, z - sp.halfZ, x1 - x0, sp.halfZ * 2);
      ctx.strokeStyle = `rgba(255, 110, 110, ${(0.5 + 0.4 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(x0, z - sp.halfZ, x1 - x0, sp.halfZ * 2);
      // marching chevrons
      ctx.fillStyle = `rgba(255, 200, 200, ${(0.55 + 0.35 * pulse).toFixed(3)})`;
      const step = 60;
      const off = (this.elapsed * 240) % step;
      for (let cx = mb.fwd > 0 ? x0 + off : x1 - off; mb.fwd > 0 ? cx < x1 : cx > x0; cx += mb.fwd * step) {
        ctx.beginPath();
        ctx.moveTo(cx, z - 12);
        ctx.lineTo(cx + mb.fwd * 14, z);
        ctx.lineTo(cx, z + 12);
        ctx.lineTo(cx + mb.fwd * 6, z);
        ctx.closePath();
        ctx.fill();
      }
    } else if (mb.mode === 'teleSweep' || mb.mode === 'sweep') {
      const K = MACHINE_DEPTH_K;
      const r0 = L * 0.2;
      const r1 = L * 0.72;
      const lo = Math.min(mb.a0, mb.a1);
      const hi = Math.max(mb.a0, mb.a1);
      const N = 18;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const a = mb.heading + lo + ((hi - lo) * i) / N;
        const px = en.x - cam + Math.cos(a) * r1;
        const pz = en.z + (Math.sin(a) * r1) / K;
        if (i === 0) ctx.moveTo(px, pz);
        else ctx.lineTo(px, pz);
      }
      for (let i = N; i >= 0; i--) {
        const a = mb.heading + lo + ((hi - lo) * i) / N;
        ctx.lineTo(en.x - cam + Math.cos(a) * r0, en.z + (Math.sin(a) * r0) / K);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(239, 68, 68, ${(mb.mode === 'sweep' ? 0.08 : 0.12 + 0.12 * pulse).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 110, 110, ${(0.45 + 0.4 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (mb.mode === 'teleHazard') {
      const sp = this.machineSpan(en);
      const rx = (mb.fwd > 0 ? sp.x0 : sp.x1) - cam;
      ctx.fillStyle = `rgba(251, 146, 60, ${(0.14 + 0.14 * pulse).toFixed(3)})`;
      const w = L * 0.9;
      ctx.fillRect(mb.fwd > 0 ? rx - w : rx, en.z - sp.halfZ, w, sp.halfZ * 2);
      ctx.font = '14px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(253, 186, 116, ${(0.6 + 0.4 * pulse).toFixed(3)})`;
      ctx.fillText('! OIL !', mb.fwd > 0 ? rx - w / 2 : rx + w / 2, en.z + 5);
    }
    ctx.restore();
  }

  /** Mini-boss HP bar: hazard-striped frame, amber bar with a trailing damage chunk. */
  private drawMachineHud(ctx: CanvasRenderingContext2D, en: Enemy, compact: boolean, isMulti3Plus: boolean): void {
    const hpLag = en.machine?.hpLag ?? this.stalkerHpLag;
    const w = this.viewW;
    const bHudW = compact ? w - 24 : 430;
    const bHudX = compact ? 12 : this.extraPlayers.length > 0 ? (w - bHudW) / 2 : w - 446;
    const bHudY = compact ? 116 : isMulti3Plus ? 106 : this.extraPlayers.length > 0 ? 48 : 14;
    const H = 64;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 9, 20, 0.86)';
    ctx.fillRect(bHudX, bHudY, bHudW, H);
    // yellow / black hazard stripes along the top edge
    ctx.save();
    ctx.beginPath();
    ctx.rect(bHudX, bHudY, bHudW, 6);
    ctx.clip();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(bHudX, bHudY, bHudW, 6);
    ctx.fillStyle = '#111827';
    for (let x = bHudX - 12; x < bHudX + bHudW; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, bHudY + 6);
      ctx.lineTo(x + 6, bHudY);
      ctx.lineTo(x + 12, bHudY);
      ctx.lineTo(x + 6, bHudY + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(bHudX, bHudY, bHudW, H);
    ctx.font = compact ? '8px "Press Start 2P", monospace' : '9px "Press Start 2P", monospace';
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'left';
    ctx.fillText('MINI-BOSS', bHudX + 14, bHudY + 23);
    ctx.font = compact ? '9px "Press Start 2P", monospace' : '11px "Press Start 2P", monospace';
    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'right';
    ctx.fillText(en.name, bHudX + bHudW - 14, bHudY + 23);
    const bw = bHudW - 28;
    const bx = bHudX + 14;
    const by = bHudY + 32;
    const ratio = Math.max(0, en.hp / en.maxHp);
    const lag = Math.max(ratio, Math.min(1, hpLag / en.maxHp));
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(bx, by, bw, 18);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(bx, by, bw * lag, 18);
    const g = ctx.createLinearGradient(0, by, 0, by + 18);
    const rage = ratio < 0.5;
    g.addColorStop(0, rage ? '#fb923c' : '#fcd34d');
    g.addColorStop(1, rage ? '#c2410c' : '#d97706');
    ctx.fillStyle = g;
    ctx.fillRect(bx, by, bw * ratio, 18);
    // quarter ticks
    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    for (let q = 1; q < 4; q++) ctx.fillRect(bx + (bw * q) / 4 - 1, by, 2, 18);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, 18);
    ctx.restore();
  }

  /** "WARNING" banner as the machine wakes up. */
  private drawMachineBanner(ctx: CanvasRenderingContext2D, w: number, h: number, compact: boolean): void {
    const t = this.machineBannerT;
    const a = Math.min(1, t / 0.4) * Math.min(1, (2.8 - t) / 0.25);
    if (a <= 0) return;
    const cy = h * 0.34;
    const bandH = compact ? 64 : 84;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10, 8, 6, 0.72)';
    ctx.fillRect(0, cy - bandH / 2, w, bandH);
    const stripe = (y: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, w, 8);
      ctx.clip();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, y, w, 8);
      ctx.fillStyle = '#111827';
      const off = (this.elapsed * 80) % 20;
      for (let x = -20 + off; x < w + 20; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, y + 8);
        ctx.lineTo(x + 8, y);
        ctx.lineTo(x + 15, y);
        ctx.lineTo(x + 7, y + 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    stripe(cy - bandH / 2);
    stripe(cy + bandH / 2 - 8);
    ctx.textAlign = 'center';
    ctx.font = compact ? '12px "Press Start 2P", monospace' : '18px "Press Start 2P", monospace';
    ctx.fillStyle = Math.floor(this.elapsed * 6) % 2 === 0 ? '#ef4444' : '#fbbf24';
    ctx.fillText('WARNING: MINI-BOSS', w / 2, cy - (compact ? 4 : 6));
    ctx.font = compact ? '9px "Press Start 2P", monospace' : '12px "Press Start 2P", monospace';
    ctx.fillStyle = '#fde68a';
    ctx.fillText({ excavator: 'RAMPAGE EXCAVATOR', truck: 'RUNAWAY UTILITY TRUCK', stalker: 'IRON STALKER' }[this.machineBannerKind], w / 2, cy + (compact ? 16 : 22));
    ctx.restore();
  }

  /** Buckshot tracers + additive muzzle flashes. */
  private drawBuckshot(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.buckshot) {
      const x = b.x - this.cameraX;
      const y = b.z - b.h;
      const tail = Math.sign(b.vx) * 46;
      const g = ctx.createLinearGradient(x - tail, y, x, y);
      g.addColorStop(0, 'rgba(255, 170, 60, 0)');
      g.addColorStop(1, 'rgba(255, 230, 160, 0.95)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - tail, y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    const glow = getFireGlowTexture();
    for (const fl of this.gunFlashes) {
      const x = fl.x - this.cameraX;
      const y = fl.z - fl.h;
      const a = Math.min(1, fl.life / 0.09);
      if (glow) {
        ctx.globalAlpha = a;
        ctx.drawImage(glow, x - 34, y - 34, 68, 68);
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(255, 210, 120, 0.95)';
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + fl.facing * 34, y);
      ctx.lineTo(x, y + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ===================== Final Stage Chitwan: live 3D street chickens (rooster + hens, passive, flee from heroes) =====================

  private chickens: Array<{
    id: number;
    kind: ChickenKind;
    x: number;
    z: number;
    hop: number; // px above the ground
    vh: number; // px/s upward
    vx: number;
    vz: number;
    yaw: number;
    heading: number;
    state: 'PECK' | 'ROAM' | 'FLEE';
    timer: number;
    seed: number;
    speed: number;
  }> = [];
  private chickenFeathers: Array<{ x: number; z: number; h: number; vx: number; vh: number; life: number; rot: number; vr: number; c: string }> = [];
  private chickenNextSpawnX = 0;
  private chickenSeq = 0;
  private chickenCluckCd = 0;

  // ===================== True Final Stage: live 3D Crystalwing kaiju dragon over the Two-Headed Quesadilla fight =====================

  private dragon: {
    phase: 'fight' | 'farewell';
    t: number;
    age: number;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    roll: number;
    anim: DragonAnim;
    animSpeed: number;
    lineOrder: number[];
    nextLine: number;
    showTimer: number;
    line: string | null;
    pop: number;
    ft: number;
    p0: [number, number, number];
    p1: [number, number, number];
    p2: [number, number, number];
    stareYaw: number;
    starePitch: number;
    cues: number;
    vanished: boolean;
    flash: number;
    onDone: (() => void) | null;
  } | null = null;
  private finaleChants = new FinaleChants(() => this.sound.swellCrowd());
  private dragonShards: Array<{ x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; rot: number; vr: number }> = [];
  private dragonFrame: DragonFrame | null = null;
  private dragonRenderT = -1;
  private static readonly DRAGON_LINE_SHOW = 4.4;

  /** Background figure-8 over the Mustang skyline (camera space, ~33 m away). */
  private dragonFightPos(t: number): [number, number, number] {
    const th = t * 0.17;
    return [15 * Math.sin(th), 5.4 + 1.1 * Math.sin(th * 1.3 + 1), -33 + 6 * Math.sin(2 * th)];
  }

  /** Crystalwing circles the backdrop from the moment the camera has left the village behind (through the
   *  intro talk and the fight) until Quesadilla is beaten. */
  private isDragonFightActive(): boolean {
    if (this.currentStage !== 5 || this.stage5CavePhase !== 'outdoor') return false;
    const fw = this.waves.find((w) => w.isBoss && w.bossKind === 'final');
    if (!fw || fw.cleared) return false;
    if (this.cameraX + this.viewW >= fw.lockX - 700 && !dragonModelReady()) void ensureDragonModel(); // (ready in time)
    // only over the open snow: once the last house is off the screen (and then it stays, wherever a special moves the camera)
    return this.cameraX >= OPEN_SNOW_X || (fw.spawned && !!this.dragon);
  }

  /** The crowd on the open snow shouts for the Dragons once in a while (not over the dragon's own lines or a talk). */
  private updateFinaleChants(dt: number): void {
    const boss = this.enemies.find((e) => e.type === 'quesadilla2');
    if (this.stage5CavePhase !== 'outdoor' || this.stage5ChasmDropTimer > 0) {
      this.finaleChants.clear();
      return;
    }
    const quiet = !!this.bossCutscene || !!this.policeSpecial || this.bossIntroPending || !!this.dragon?.line;
    this.finaleChants.update(dt, this.cameraX, this.viewW, this.laneTop, quiet, boss ? boss.x - this.cameraX : null);
  }

  private updateCrystalDragon(dt: number): void {
    const d0 = this.dragon;
    if (d0?.phase === 'farewell') return; // driven by the outro cutscene block
    if (!this.isDragonFightActive()) {
      if (d0) this.dragon = null;
      return;
    }
    if (!dragonModelReady()) {
      void ensureDragonModel();
      return;
    }
    if (!d0) {
      const order = CRYSTALWING_TAUNTS.map((_, i) => i).sort(() => Math.random() - 0.5);
      const t0 = (-1.25 / 0.17) + Math.random() * 2;
      const [x, y, z] = this.dragonFightPos(t0);
      this.dragon = {
        phase: 'fight', t: t0, age: 0, x, y, z, yaw: Math.PI / 2, pitch: 0, roll: 0, anim: 'fly', animSpeed: 1,
        lineOrder: order, nextLine: 3.5, showTimer: 0, line: null, pop: 0,
        ft: 0, p0: [0, 0, 0], p1: [0, 0, 0], p2: [0, 0, 0], stareYaw: 0, starePitch: 0, cues: 0, vanished: false, flash: 0, onDone: null,
      };
      this.sound.playDragonWings(2, 0.5);
    }
    const d = this.dragon!;
    d.age += dt;
    d.t += dt;
    const [px, py, pz] = this.dragonFightPos(d.t);
    // entry: swoops in out of the far haze over the first 3 s
    const ent = Math.min(1, d.age / 3);
    const entE = 1 - (1 - ent) * (1 - ent);
    const nx = px;
    const ny = py + (1 - entE) * 6;
    const nz = pz - (1 - entE) * 70;
    this.steerDragon(d, nx - d.x, ny - d.y, nz - d.z, dt);
    d.x = nx;
    d.y = ny;
    d.z = nz;
    d.anim = 'fly';
    d.animSpeed = 1;

    // random taunts while Quesadilla is still standing
    const bossUp = this.enemies.some((e) => e.type === 'quesadilla2' && e.hp > 0);
    if (d.showTimer > 0) {
      d.showTimer -= dt;
      d.pop += dt;
      if (d.showTimer <= 0 || !bossUp) {
        d.showTimer = 0;
        d.line = null;
      }
    } else if (bossUp && d.age > 2) {
      d.nextLine -= dt;
      if (d.nextLine <= 0) {
        if (d.lineOrder.length === 0) d.lineOrder = CRYSTALWING_TAUNTS.map((_, i) => i).sort(() => Math.random() - 0.5);
        d.line = CRYSTALWING_TAUNTS[d.lineOrder.shift()!];
        d.showTimer = BeatEmUpEngine.DRAGON_LINE_SHOW;
        d.pop = 0;
        d.nextLine = 3.5 + Math.random() * 2.5;
        this.sound.playDragonWings(2, 0.35);
      }
    }
  }

  /** Face the direction of travel, bank into turns, nose follows climb / dive. */
  private steerDragon(d: NonNullable<BeatEmUpEngine['dragon']>, vx: number, vy: number, vz: number, dt: number): void {
    const h = Math.hypot(vx, vz);
    if (h < 1e-5 || dt <= 0) return;
    const target = Math.atan2(vx, vz);
    let dy = target - d.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const turn = dy * Math.min(1, dt * 3.2);
    d.yaw += turn;
    const rate = turn / dt;
    d.roll += (Math.max(-0.65, Math.min(0.65, -rate * 0.55)) - d.roll) * Math.min(1, dt * 3);
    d.pitch += (Math.max(-0.4, Math.min(0.4, Math.atan2(vy, h) * 0.8)) - d.pitch) * Math.min(1, dt * 3);
  }

  /** Quesadilla is down: Crystalwing swoops into the foreground, stares the hero down, says its line, then charges the lens. */
  private startDragonFarewell(onDone: () => void): void {
    const d = this.dragon;
    if (!d || !dragonModelReady()) {
      onDone();
      return;
    }
    d.phase = 'farewell';
    d.ft = 0;
    d.cues = 0;
    d.line = null;
    d.showTimer = 0;
    d.onDone = onDone;
    d.p0 = [d.x, d.y, d.z];
    const p = this.player;
    const psx = p.x - this.cameraX;
    const side = psx < this.viewW * 0.5 ? 1 : -1; // hover on the open side of the screen, facing back at the hero
    const stare = unprojectDragonPoint(this.viewW * (0.5 + side * 0.17), this.viewH * 0.34, -12.5, this.viewW, this.viewH);
    d.p2 = [stare.x, stare.y, stare.z];
    d.p1 = [-side * 8.5, 2.4, -23]; // low banking dive across the far side of the arena first
    const tgt = unprojectDragonPoint(psx, p.z - 120 * this.getDepthScale(p.z), -9.5, this.viewW, this.viewH);
    d.stareYaw = Math.atan2(tgt.x - stare.x, Math.max(2.5, tgt.z - stare.z));
    d.starePitch = Math.max(-0.42, Math.min(0.05, Math.atan2(tgt.y - stare.y, Math.hypot(tgt.x - stare.x, tgt.z - stare.z)) * 0.7));
    this.sound.playDragonWings(3, 0.4);
  }

  private static catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  private dragonSwoopPoint(d: NonNullable<BeatEmUpEngine['dragon']>, s: number): [number, number, number] {
    // p0 -> p1 -> p2 through a Catmull-Rom spline with mirrored end tangents
    const pts = [d.p0, d.p0, d.p1, d.p2, d.p2];
    const seg = Math.min(1.999, s * 2);
    const i = Math.floor(seg);
    const u = seg - i;
    const a = pts[i];
    const b = pts[i + 1];
    const c = pts[i + 2];
    const e = pts[i + 3];
    return [0, 1, 2].map((k) => BeatEmUpEngine.catmull(a[k], b[k], c[k], e[k], u)) as [number, number, number];
  }

  /** Farewell timeline: 0-2.6 swoop in, 2.6-6.9 hover + roar + line, 6.9-7.9 charge into the camera, then flash + shards. */
  private updateDragonFarewell(dt: number): void {
    const d = this.dragon;
    if (!d) return;
    const prev = d.ft;
    d.ft += dt;
    const t = d.ft;
    const cue = (at: number) => prev < at && t >= at;
    const SWOOP = 2.6;
    const STARE_END = 6.9;
    const CHARGE_END = 7.9;
    if (t < SWOOP) {
      const u = t / SWOOP;
      const s = u * u * (3 - 2 * u);
      const [nx, ny, nz] = this.dragonSwoopPoint(d, s);
      this.steerDragon(d, nx - d.x, ny - d.y, nz - d.z, dt);
      d.x = nx;
      d.y = ny;
      d.z = nz;
      d.anim = 'fly';
      d.animSpeed = 1.35;
      if (cue(1.5)) this.sound.playDragonWings(3, 0.36);
    } else if (t < STARE_END) {
      const bob = Math.sin((t - SWOOP) * 2.6) * 0.18;
      d.x += (d.p2[0] - d.x) * Math.min(1, dt * 4);
      d.y += (d.p2[1] + bob - d.y) * Math.min(1, dt * 4);
      d.z += (d.p2[2] - d.z) * Math.min(1, dt * 4);
      // last beat of the stare: it turns its head square to the lens before charging
      const lens = t > STARE_END - 0.6;
      let dy = (lens ? Math.atan2(-d.x, -d.z) : d.stareYaw) - d.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      d.yaw += dy * Math.min(1, dt * (lens ? 6 : 3.5));
      d.pitch += (d.starePitch - d.pitch) * Math.min(1, dt * 3);
      d.roll += (0 - d.roll) * Math.min(1, dt * 3);
      if (cue(2.85)) {
        d.anim = 'roar';
        d.animSpeed = 1;
        this.sound.playBossRoar();
        this.screenShake = Math.max(this.screenShake, 9);
      }
      if (cue(3.1)) {
        d.line = CRYSTALWING_FAREWELL_LINE;
        d.pop = 0;
        d.showTimer = STARE_END - 3.1;
      }
      if (cue(5.6)) d.anim = 'fly';
      d.pop += dt;
      d.showTimer = Math.max(0, d.showTimer - dt);
      if (d.showTimer <= 0) d.line = null;
    } else if (t < CHARGE_END && !d.vanished) {
      d.line = null;
      if (prev < STARE_END) {
        d.p0 = [d.x, d.y, d.z];
        this.sound.playDragonFlyby();
      }
      const u = (t - STARE_END) / (CHARGE_END - STARE_END);
      const e = u * u * u;
      const ec = 1 - (1 - u) * (1 - u); // lines up on the lens early, then the depth rush
      d.x = d.p0[0] + (0 - d.p0[0]) * ec;
      d.y = d.p0[1] + (-0.9 - d.p0[1]) * ec; // body below the lens so the head (not the belly) leads into it
      d.z = d.p0[2] + (-0.4 - d.p0[2]) * e;
      let dy = Math.atan2(-d.x, Math.max(0.5, -d.z)) - d.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      d.yaw += dy * Math.min(1, dt * 9);
      d.pitch += (-0.12 - d.pitch) * Math.min(1, dt * 6);
      d.roll += (0 - d.roll) * Math.min(1, dt * 6);
      d.anim = 'fly';
      d.animSpeed = 2.1;
      this.screenShake = Math.max(this.screenShake, 3 + 10 * e);
      if (d.z > -1.2) this.vanishDragon(d);
    } else if (!d.vanished) {
      this.vanishDragon(d);
    }
    if (d.flash > 0) d.flash = Math.max(0, d.flash - dt * 1.4);
    this.updateDragonShards(dt);
    if (d.vanished && t >= CHARGE_END + 1.3) {
      const done = d.onDone;
      this.dragon = null;
      this.dragonShards = [];
      done?.();
    }
  }

  private vanishDragon(d: NonNullable<BeatEmUpEngine['dragon']>): void {
    d.vanished = true;
    d.flash = 1;
    this.screenShake = Math.max(this.screenShake, 18);
    this.sound.playFreeze();
    const cx = this.viewW / 2;
    const cy = this.viewH / 2;
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 260 + Math.random() * 900;
      const max = 0.7 + Math.random() * 0.8;
      this.dragonShards.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: max, max, size: 6 + Math.random() * 18, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 });
    }
  }

  private updateDragonShards(dt: number): void {
    for (const s of this.dragonShards) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - dt * 1.2;
      s.vy = s.vy * (1 - dt * 1.2) + 220 * dt;
      s.rot += s.vr * dt;
    }
    this.dragonShards = this.dragonShards.filter((s) => s.life > 0);
  }

  /** The 3D dragon itself (behind the fighters during the fight, over everything during the farewell). */
  private drawCrystalDragon(layer: 'back' | 'front'): void {
    const d = this.dragon;
    if (!d || d.vanished) return;
    if ((layer === 'back') !== (d.phase === 'fight')) return;
    const dt = this.dragonRenderT < 0 ? 1 / 60 : Math.max(0, this.elapsed - this.dragonRenderT);
    this.dragonRenderT = this.elapsed;
    // while it circles the backdrop the village houses hide it (they sit nearer than its flight path)
    const occ = this.stage5World3d ? this.stage5World3d.getScreenOccluders(this.cameraX, this.cameraY, this.dragonOccluders) : undefined;
    const fr = renderDragon(this.viewW, this.viewH, dt, { x: d.x, y: d.y, z: d.z, yaw: d.yaw, pitch: d.pitch, roll: d.roll, anim: d.anim, animSpeed: d.animSpeed }, occ);
    this.dragonFrame = fr;
    if (!fr || !fr.visible) return;
    const ctx = this.ctx;
    ctx.save();
    if (d.phase === 'fight') {
      ctx.globalAlpha = Math.min(1, d.age / 1.2);
      // distant dragon: a touch of atmospheric haze so it sits in the sky, not on top of it
      ctx.filter = 'saturate(0.9) brightness(1.04)';
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fr.canvas, 0, 0, this.viewW, this.viewH);
    ctx.restore();
  }

  /** Letterbox, speech bubble, crystal shards and the white-out flash (drawn above the HUD). */
  private drawCrystalDragonOverlay(): void {
    const d = this.dragon;
    const ctx = this.ctx;
    if (d?.phase === 'farewell') {
      this.drawCrystalDragon('front'); // above the HUD: the close-up owns the screen
      const inA = Math.min(1, d.ft / 0.6);
      const outA = d.vanished ? Math.max(0, 1 - (d.ft - 7.9) / 1.2) : 1;
      const bar = this.viewH * 0.11 * Math.min(inA, outA);
      if (bar > 0.5) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, this.viewW, bar);
        ctx.fillRect(0, this.viewH - bar, this.viewW, bar);
      }
    }
    if (d && d.line && this.dragonFrame?.visible && !d.vanished && !this.bossCutscene) {
      this.drawDragonBubble(d.line, this.dragonFrame.headX, this.dragonFrame.headY, d.pop, d.phase === 'farewell');
    }
    if (this.dragonShards.length) {
      ctx.save();
      for (const s of this.dragonShards) {
        const a = Math.max(0, s.life / s.max);
        ctx.globalAlpha = a;
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.size > 14 ? '#bae6fd' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -s.size);
        ctx.lineTo(s.size * 0.35, 0);
        ctx.lineTo(0, s.size * 0.6);
        ctx.lineTo(-s.size * 0.35, 0);
        ctx.closePath();
        ctx.fill();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      ctx.restore();
    }
    if (d && d.flash > 0) {
      ctx.save();
      const g = ctx.createRadialGradient(this.viewW / 2, this.viewH / 2, 10, this.viewW / 2, this.viewH / 2, this.viewW * 0.75);
      g.addColorStop(0, `rgba(255,255,255,${d.flash.toFixed(3)})`);
      g.addColorStop(0.5, `rgba(186,230,253,${(d.flash * 0.85).toFixed(3)})`);
      g.addColorStop(1, `rgba(56,189,248,${(d.flash * 0.6).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }
  }

  private drawDragonBubble(msg: string, hx: number, hy: number, pop: number, big: boolean): void {
    const ctx = this.ctx;
    const compact = this.isMobilePortrait;
    const fs = big ? (compact ? 15 : 19) : compact ? 13 : 15;
    ctx.save();
    ctx.font = `bold ${fs}px "Rajdhani", sans-serif`;
    const maxW = big ? (compact ? 250 : 360) : compact ? 220 : 290;
    const words = msg.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width > maxW - 26 && cur) {
        lines.push(cur);
        cur = w;
      } else cur = next;
    }
    if (cur) lines.push(cur);
    const lh = fs + 3;
    const bw = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 28);
    const bh = lines.length * lh + 30;
    const s = Math.min(1, pop / 0.18);
    const scale = 0.6 + 0.4 * s + Math.sin(Math.min(1, pop / 0.3) * Math.PI) * 0.06;
    const preferRight = hx < this.viewW * 0.55;
    const topLimit = big ? this.viewH * 0.12 + 8 : 118;
    let bx = preferRight ? hx + 40 : hx - bw - 40;
    let by = hy - bh - 20;
    bx = Math.max(12, Math.min(this.viewW - bw - 12, bx));
    by = Math.max(topLimit, Math.min(this.viewH - bh - 90, by));
    const ox = bx + bw / 2;
    const oy = by + bh / 2;
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.translate(-ox, -oy);
    ctx.globalAlpha = s;
    // tail toward the dragon's head
    const tx = Math.max(bx + 18, Math.min(bx + bw - 18, hx));
    const tailBaseY = hy < by ? by : by + bh;
    ctx.fillStyle = '#000';
    this.fillRoundedRect(ctx, bx + 4, by + 4, bw, bh, 12);
    ctx.fillStyle = '#ecfeff';
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx - 12, tailBaseY);
    ctx.lineTo(hx, hy);
    ctx.lineTo(tx + 12, tailBaseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    this.fillRoundedRect(ctx, bx, by, bw, bh, 12);
    this.strokeRoundedRect(ctx, bx, by, bw, bh, 12);
    ctx.fillRect(tx - 10, tailBaseY - (tailBaseY === by ? -1 : 4), 20, 4);
    // name tab
    ctx.font = `${compact ? 8 : 9}px "Press Start 2P", monospace`;
    const name = 'CRYSTALWING';
    const nw = ctx.measureText(name).width + 14;
    ctx.fillStyle = '#0369a1';
    this.fillRoundedRect(ctx, bx + 12, by - 10, nw, 18, 5);
    ctx.fillStyle = '#e0f2fe';
    ctx.textAlign = 'left';
    ctx.fillText(name, bx + 19, by + 3);
    ctx.font = `bold ${fs}px "Rajdhani", sans-serif`;
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, by + 22 + fs * 0.75 + i * lh));
    ctx.restore();
  }

  private updateChickens(dt: number): void {
    if (this.currentStage !== 4) return;
    this.chickenCluckCd = Math.max(0, this.chickenCluckCd - dt);
    // spawn small flocks (1 rooster + 1-2 hens) just ahead of the camera on the street before the downhill; max 4 alive
    if (chickenModelReady() && this.chickens.length <= 1 && this.cameraX + this.viewW >= this.chickenNextSpawnX) {
      const fx = this.cameraX + this.viewW + 60 + Math.random() * 160;
      this.chickenNextSpawnX = this.cameraX + this.viewW + 1100 + Math.random() * 600;
      if (fx < CHITWAN_SLOPE_START - 120) {
        const b = this.getWalkableBounds(fx);
        const cz = b.minY + 30 + Math.random() * Math.max(20, b.maxY - b.minY - 70);
        const hens = Math.random() < 0.5 ? 1 : 2;
        const kinds: ChickenKind[] = ['rooster', ...Array.from({ length: hens }, () => 'hen' as ChickenKind)];
        for (const [k, kind] of kinds.entries()) {
          if (this.chickens.length >= 4) break;
          const a = Math.random() * Math.PI * 2;
          this.chickens.push({
            id: ++this.chickenSeq,
            kind,
            x: fx + (k - 1) * 46 + (Math.random() - 0.5) * 20,
            z: Math.max(b.minY + 10, Math.min(b.maxY - 8, cz + (Math.random() - 0.5) * 50)),
            hop: 0,
            vh: 0,
            vx: 0,
            vz: 0,
            yaw: a,
            heading: a,
            state: 'PECK',
            timer: 0.8 + Math.random() * 2,
            seed: Math.random() * 6.28,
            speed: 0,
          });
        }
      }
    }
    const players = this.getAllPlayerEntries()
      .map((e) => e.p)
      .filter((pl) => pl.lives > 0);
    for (let i = this.chickens.length - 1; i >= 0; i--) {
      const c = this.chickens[i];
      if (c.x < this.cameraX - 500 || c.x > this.cameraX + this.viewW + 1600) {
        this.chickens.splice(i, 1);
        continue;
      }
      let near: Player | null = null;
      let nearD = Infinity;
      for (const pl of players) {
        const d = Math.hypot(pl.x - c.x, pl.z - c.z); // 2.5D street distance
        if (d < nearD) {
          nearD = d;
          near = pl;
        }
      }
      if (near && nearD < 145 && c.state !== 'FLEE') {
        c.state = 'FLEE';
        c.speed = 210 + Math.random() * 40;
        if (this.chickenCluckCd <= 0) {
          this.sound.playCluck(c.kind === 'rooster');
          this.chickenCluckCd = 0.5;
        }
      }
      if (c.state === 'FLEE') {
        if (!near || nearD > 240) {
          c.state = 'PECK';
          c.timer = 0.6 + Math.random() * 1.4;
        } else {
          c.heading = Math.atan2(c.z - near.z, c.x - near.x); // straight away from the hero, across x and depth
          c.vx = Math.cos(c.heading) * c.speed;
          c.vz = Math.sin(c.heading) * c.speed;
          if (c.hop <= 0 && Math.random() < dt * 6) c.vh = 95; // panicked hop-flaps
          if (Math.random() < dt * 3.5) {
            const cols = c.kind === 'rooster' ? ['#7c2d12', '#b45309', '#1f2937', '#f5f5f4'] : ['#a16207', '#d6d3d1', '#78350f', '#fef3c7'];
            this.chickenFeathers.push({ x: c.x, z: c.z, h: 18 + c.hop, vx: (Math.random() - 0.5) * 50, vh: 30 + Math.random() * 30, life: 1.4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, c: cols[Math.floor(Math.random() * cols.length)] });
          }
        }
      } else {
        c.timer -= dt;
        if (c.timer <= 0) {
          if (c.state === 'PECK') {
            c.state = 'ROAM';
            c.timer = 1 + Math.random() * 2;
            c.heading = Math.random() * Math.PI * 2;
            c.speed = 28 + Math.random() * 18;
          } else {
            c.state = 'PECK';
            c.timer = 1 + Math.random() * 2.5;
          }
        }
        const sp = c.state === 'ROAM' ? c.speed : 0;
        c.vx = Math.cos(c.heading) * sp;
        c.vz = Math.sin(c.heading) * sp;
      }
      // hop physics
      if (c.hop > 0 || c.vh > 0) {
        c.vh -= 620 * dt;
        c.hop = Math.max(0, c.hop + c.vh * dt);
        if (c.hop === 0) c.vh = 0;
      }
      // move, staying on the street (never into the river, never off the lanes)
      const nx = c.x + c.vx * dt;
      let nz = c.z + c.vz * dt;
      const b = this.getWalkableBounds(nx);
      if (nz < b.minY + 6 || nz > b.maxY - 6) {
        nz = Math.max(b.minY + 6, Math.min(b.maxY - 6, nz));
        c.heading = Math.atan2(-Math.sin(c.heading), Math.cos(c.heading)); // bounce off the lane edge
      }
      if (this.isInChitwanRiver(nx, nz) || nx > CHITWAN_SLOPE_END) {
        c.heading = Math.atan2(Math.sin(c.heading), -Math.abs(Math.cos(c.heading)) - 0.3);
      } else {
        c.x = nx;
        c.z = nz;
      }
      // turn the body smoothly toward the way it is going
      if (Math.abs(c.vx) + Math.abs(c.vz) > 1) {
        let d = Math.atan2(c.vz, c.vx) - c.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        c.yaw += d * Math.min(1, dt * (c.state === 'FLEE' ? 12 : 5));
      }
    }
    for (let i = this.chickenFeathers.length - 1; i >= 0; i--) {
      const f = this.chickenFeathers[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.chickenFeathers.splice(i, 1);
        continue;
      }
      f.vh = Math.max(-26, f.vh - 90 * dt); // light: floats down
      f.h = Math.max(0, f.h + f.vh * dt);
      f.x += (f.vx + Math.sin(f.life * 6 + f.rot) * 20) * dt;
      f.rot += f.vr * dt;
    }
  }

  private drawChicken(c: (typeof this.chickens)[number]): void {
    const ds = this.getDepthScale(c.z);
    const sx = c.x - this.cameraX;
    if (sx < -120 || sx > this.viewW + 120) return; // viewport cull: off-screen birds cost nothing
    const t = this.elapsed + c.seed;
    const depthT = Math.max(0, Math.min(1, (c.z - this.laneTop) / Math.max(1, this.laneBottom - this.laneTop)));
    let pitch = 0;
    let roll = 0;
    let hopPx = c.hop;
    if (c.state === 'PECK') {
      pitch = Math.pow(Math.max(0, Math.sin(t * 6.5)), 6) * 0.85; // sharp downward pecks
    } else if (c.state === 'ROAM') {
      hopPx += Math.abs(Math.sin(t * 11)) * 3; // waddle-hop
      roll = Math.sin(t * 11) * 0.09;
    } else {
      roll = Math.sin(t * 30) * 0.28; // frantic wing flutter
      pitch = -0.12;
      hopPx += Math.abs(Math.sin(t * 22)) * 2;
    }
    drawChicken3D(this.ctx, {
      kind: c.kind,
      screenX: sx,
      groundY: c.z,
      heightPx: (c.kind === 'rooster' ? 54 : 44) * ds,
      yaw: c.yaw,
      pitch,
      roll,
      hopPx: hopPx * ds,
      azimuth: -((sx - this.viewW / 2) / this.viewW) * 0.5,
      elevation: ((12 + 12 * depthT) * Math.PI) / 180,
    });
  }

  private drawChickenFeathers(): void {
    if (this.chickenFeathers.length === 0) return;
    const ctx = this.ctx;
    ctx.save();
    for (const f of this.chickenFeathers) {
      const ds = this.getDepthScale(f.z);
      ctx.globalAlpha = Math.min(1, f.life * 1.5);
      ctx.fillStyle = f.c;
      ctx.save();
      ctx.translate(f.x - this.cameraX, f.z - f.h * ds);
      ctx.rotate(f.rot);
      ctx.scale(Math.max(0.2, Math.abs(Math.cos(f.rot * 2))), 1);
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5 * ds, 1.6 * ds, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // ===================== True Final Stage: Himalayan wildlife (snow leopard + red deer, see wildlife.ts) =====================

  /** Where the animals may live right now: the open Himalayan pass and Mustang village, never near a boss fight. */
  private wildZone(): WildZone {
    if (this.currentStage === 4) {
      // Chitwan: anywhere before Mahanayak's riverfront arena, never during / near the boss fight
      const boss = this.waves.find((w) => w.isBoss);
      const bossX = boss?.lockX ?? 22300;
      const bossLive = !!boss?.spawned || this.enemies.some((e) => e.hp > 0 && this.isBossType(e.type));
      const camRight = this.cameraX + this.viewW;
      // ...and never in the Rapti river: once the water comes into view no new predator appears, any left go away
      const river = this.cameraX + this.viewW * 0.6 > CHITWAN_SLOPE_START;
      // ...and never while the robot (or any machine mini-boss) is out: it deals with any predator still around first
      const machine = this.liveMachine();
      const cutoff = bossLive || camRight > bossX - 260 || !!this.epilogueTimer || river || !!machine;
      return {
        open: !cutoff && camRight < Math.min(bossX - 900, CHITWAN_SLOPE_START - 100),
        cutoff,
        minX: 0,
        maxX: Math.min(bossX - 520, CHITWAN_SLOPE_START - 300),
        shellFrom: machine ? { x: machine.x, blast: (x, z) => this.machineShellsAnimal(x, z) } : undefined,
      };
    }
    const outdoor = this.currentStage === 5 && this.stage5CavePhase === 'outdoor';
    const mini = this.waves.find((w) => w.isBoss && w.bossKind === 'mini');
    const fin = this.waves.find((w) => w.isBoss && w.bossKind === 'final');
    const miniX = mini?.lockX ?? 5300;
    const finX = fin?.lockX ?? 13400;
    const pastMini = !!mini?.cleared;
    // the next boss arena ahead, and the stretch the animals may use before it
    const bossX = pastMini ? finX : miniX;
    const minX = pastMini ? miniX + this.viewW + 150 : 0;
    const maxX = bossX - 520;
    const bossLive = this.waves.some((w) => w.isBoss && w.spawned && !w.cleared) || this.enemies.some((e) => e.hp > 0 && this.isBossType(e.type));
    const camRight = this.cameraX + this.viewW;
    const machine = this.liveMachine();
    const cutoff = !outdoor || bossLive || camRight > bossX - 260 || (pastMini && fin?.spawned === true) || !!machine;
    const open = !cutoff && camRight < bossX - 900 && this.cameraX + this.viewW * 0.5 >= minX;
    return { open, cutoff, minX, maxX, shellFrom: machine ? { x: machine.x, blast: (x, z) => this.machineShellsAnimal(x, z) } : undefined };
  }

  /** Temple monkey: baked 3D-model frames (see monkeyEnemy.ts) + a soft contact shadow. */
  private drawMonkey(en: Enemy, ds: number): void {
    const dead = en.hp <= 0;
    let anim: MonkeyAnim = 'idle';
    if (en.state === 'falling' || en.state === 'down') anim = 'die';
    else if (en.state === 'walk') anim = 'run';
    else if (en.state === 'windup' || en.state === 'flying') anim = 'jump';
    else if (en.state === 'special') anim = 'roar';
    if (en.mkAnim !== anim) {
      en.mkAnim = anim;
      en.mkStart = this.elapsed;
    }
    let t = this.elapsed - (en.mkStart ?? this.elapsed);
    if (anim === 'jump') t = en.state === 'windup' ? Math.min(t, 3 / 18) : Math.max(t, 4 / 18); // crouch, then airborne frames
    if (anim === 'die' && !dead) {
      // knocked down: collapse onto the side, then scramble back up during the last 0.35 s
      const lieT = 9 / 16;
      t = Math.min(t, lieT);
      if (en.state === 'down' && en.stateTimer < 0.35) t = lieT * Math.max(0, en.stateTimer / 0.35);
    }
    if (en.state === 'hurt') t = 0;
    const f = getMonkeyFrame(anim, t);
    if (!f) return;

    const ctx = this.ctx;
    const s = MONKEY_DRAW_SCALE * ds;
    const sx = en.x - this.cameraX;
    const sy = en.z + en.yOffset * ds;
    const w = f.c.width * s;
    const h = f.c.height * s;
    const footPad = f.footPad * s;
    // same real-time projected silhouette (soft penumbra on MAX shadows) as the heroes and goons
    drawSilhouetteShadow(ctx, f.c, sx, en.z, w, h, {
      facing: en.facing,
      yOffset: en.yOffset,
      slopeRad: this.getGroundSlopeRad(en.x),
      baseAlpha: 0.4,
      scaleY: -0.28,
      skewX: -0.36,
      footPadPx: footPad,
    });

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(en.facing, 1);
    if (en.state === 'hurt') ctx.rotate(-0.12);
    if (en.hitFlash > 0) ctx.filter = 'brightness(2.0)';
    ctx.drawImage(f.c, -w / 2, -h + footPad, w, h);
    ctx.restore();
  }

  private drawBhim(en: Enemy, ds: number): void {
    const phase = en.bhimPhase ?? 'ON_FOOT';
    if (phase === 'RETURN_WAIT') return;
    let file: string;
    if (phase === 'BIKE_ATTACK') {
      file = (en.bikeHitAnim ?? 0) > 0 ? 'bike_hit' : Math.floor(en.animTime * 8) % 2 === 0 ? 'bike_ride' : 'bike_charge';
    } else if (phase === 'BIKE_ACCIDENT_SLIDE') {
      file = 'bike_slide';
    } else if (phase === 'DUST_OFF') {
      file = en.state === 'walk' ? (Math.floor(en.animTime * 6.5) % 2 === 0 ? 'foot_walk1' : 'foot_walk2') : 'bike_dustoff';
    } else if (en.state === 'down' || (en.state === 'falling' && en.stateTimer < 0.12)) {
      file = 'foot_ko';
    } else if (en.state === 'hurt' || en.state === 'falling') {
      file = 'foot_hurt';
    } else if (en.yOffset < -4) {
      file = 'foot_jump';
    } else if (['punch', 'kick', 'baton', 'sweep', 'charge', 'slam', 'special'].includes(en.state)) {
      file = 'foot_punch';
    } else if (en.state === 'walk') {
      file = Math.floor(en.animTime * 6.5) % 2 === 0 ? 'foot_walk1' : 'foot_walk2';
    } else {
      file = 'foot_walk1';
    }
    const img = this.sprites.get(`bhim/${file}.png`);
    if (!img) return;
    // KO: lie flat, then blink out
    const scale = this.getBhimScale() * ds;
    const sx = en.x - this.cameraX;
    const sy = en.z + en.yOffset * ds;
    const mounted = phase === 'BIKE_ATTACK' || phase === 'BIKE_ACCIDENT_SLIDE';
    if (mounted) {
      const ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(sx, en.z, BHIM_BIKE_HALF * scale * 1.05, 11 * ds, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      drawSilhouetteShadow(this.ctx, img, sx, en.z, img.width * scale, img.height * scale, {
        facing: en.facing,
        yOffset: en.yOffset,
        slopeRad: 0,
        baseAlpha: 0.4,
        scaleY: -0.28,
        skewX: -0.36,
        footPadPx: 0,
      });
    }
    this.drawSprite(img, sx, sy + 2 * ds, scale, en.facing, en.hitFlash > 0);

    const ctx = this.ctx;
    const topY = sy - img.height * scale;
    if (phase === 'BIKE_ATTACK' && en.bikeRunning) {
      // Name tag + remaining jump-kick pips
      ctx.save();
      ctx.font = 'bold 9px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      const label = en.name;
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(17, 24, 39, 0.8)';
      ctx.beginPath();
      ctx.roundRect(sx - tw / 2, topY - 30, tw, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.fillText(label, sx, topY - 18);
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = k < (en.bikeHitsRemaining ?? 0) ? '#facc15' : 'rgba(148, 163, 184, 0.5)';
        ctx.beginPath();
        ctx.arc(sx - 14 + k * 14, topY - 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (phase === 'DUST_OFF') {
      // Tough-guy bark
      const text = "Mero Harley! Now you're dead!";
      ctx.save();
      ctx.font = 'bold 10px "Press Start 2P", monospace';
      const tw = ctx.measureText(text).width + 20;
      const bx = Math.max(8, Math.min(this.viewW - tw - 8, sx - tw / 2));
      const by = Math.max(60, topY - 46);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 28, 8);
      ctx.fill();
      ctx.stroke();
      const tailX = Math.max(bx + 16, Math.min(bx + tw - 16, sx));
      ctx.beginPath();
      ctx.moveTo(tailX - 7, by + 27);
      ctx.lineTo(tailX, by + 38);
      ctx.lineTo(tailX + 7, by + 27);
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.textAlign = 'left';
      ctx.fillText(text, bx + 10, by + 19);
      ctx.restore();
    }
  }

  /** what every live 3D alligator needs from the game */
  private crocHost(): CrocPackHost {
    return {
      cameraX: () => this.cameraX,
      viewW: () => this.viewW,
      depthScale: (z) => this.getDepthScale(z),
      bounds: (x) => this.getWalkableBounds(x),
      players: () => this.getAllPlayerEntries().map((e) => e.p).filter((p) => p.lives > 0),
      damagePlayer: (amount, dir, p) => this.animalHitPlayer(amount, dir, true, p),
      spark: (x, y, text, color) => this.spawnSpark(x, y, text, color),
      splash: (x, z, n) => this.spawnRiverSplash(x, z, n),
      sound: {
        playSlam: () => this.sound.playSlam(),
        hit: () => this.playCallbackHit(),
        growl: () => this.sound.playBeastGrowl('boar'),
      },
      waterCover: (sx, waterY, ds, halfW, depth, moving) => this.drawWading(sx, waterY + depth, ds, halfW, depth, moving, false),
    };
  }

  /** the old 2D crocodiles: only when the 3D model can't be shown */
  private updateRiverCrocs(dt: number): void {
    const players = this.getAllPlayerEntries()
      .map((e) => e.p)
      .filter((pl) => pl.lives > 0);
    for (let hi = this.crocHearts.length - 1; hi >= 0; hi--) {
      const h = this.crocHearts[hi];
      h.life -= dt;
      h.z -= 26 * dt;
      h.x += h.vx * dt;
      if (h.life <= 0) this.crocHearts.splice(hi, 1);
    }
    for (const c of this.riverCrocs) {
      if (c.cooldown > 0) c.cooldown = Math.max(0, c.cooldown - dt);

      if (c.state === 'coil') {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.state = 'lunging';
          c.timer = 0.38;
          c.didHit = false;
          this.spawnRiverSplash(c.x, c.z, 14);
        }
        continue;
      }

      if (c.state === 'lunging') {
        c.x = Math.max(c.minX, Math.min(c.maxX, c.x + c.facing * 240 * dt));
        c.timer -= dt;
        if (!c.didHit) {
          for (const p of players) {
            if (p.lives > 0 && p.invulnTimer <= 0 && p.yOffset > -28 && !['down', 'falling'].includes(p.state)) {
              if (Math.abs(p.x - c.x) <= 145 && Math.abs(p.z - c.z) <= 52) {
                this.animalHitPlayer(18, c.facing, true, p);
                this.spawnSpark(c.x, c.z - 75, 'CROC BITE!', '#ef4444');
                c.didHit = true;
                break;
              }
            }
          }
        }
        if (!c.didHit) {
          for (const en of this.enemies) {
            // Crocs never bite Mahanayak (their master) or any other boss; heroes & street goons only
            if (this.isBossType(en.type)) continue;
            if (en.hp > 0 && en.yOffset > -28 && !['down', 'falling'].includes(en.state)) {
              if (Math.abs(en.x - c.x) <= 145 && Math.abs(en.z - c.z) <= 52) {
                en.hp = Math.max(0, en.hp - 36);
                en.hitFlash = 0.22;
                en.state = 'falling';
                en.stateTimer = 0.38;
                en.vx = c.facing * 240;
                this.spawnSpark(en.x, en.z - 85, 'CROC BITE!', '#facc15');
                c.didHit = true;
                break;
              }
            }
          }
        }
        if (c.timer <= 0 || c.didHit) {
          c.state = 'snapping';
          c.timer = 0.22;
          this.sound.playSlam();
          this.spawnRiverSplash(c.x, c.z, 10);
        }
        continue;
      }

      if (c.state === 'snapping') {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.state = 'swimming';
          c.cooldown = 2.5;
        }
        continue;
      }

      if (c.name) {
        this.updatePetCrocSwim(c, dt);
      } else {
        c.x += c.patrolDir * 16 * dt;
        c.facing = c.patrolDir;
        if (c.x <= c.minX) c.patrolDir = 1;
        if (c.x >= c.maxX) c.patrolDir = -1;
      }

      if (c.cooldown > 0) continue;

      // Trigger open-jaw lunge when any Hero or Villain wades into river proximity (<= 175px)
      let targetX: number | null = null;
      for (const p of players) {
        if (p.lives > 0 && p.yOffset > -28 && !['down', 'falling'].includes(p.state)) {
          if (Math.abs(p.x - c.x) <= 175 && Math.abs(p.z - c.z) <= 56) {
            targetX = p.x;
            break;
          }
        }
      }
      if (targetX === null) {
        for (const en of this.enemies) {
          if (this.isBossType(en.type)) continue; // never target Mahanayak / bosses
          if (en.hp > 0 && en.yOffset > -28 && !['down', 'falling'].includes(en.state)) {
            if (Math.abs(en.x - c.x) <= 175 && Math.abs(en.z - c.z) <= 56) {
              targetX = en.x;
              break;
            }
          }
        }
      }
      if (targetX !== null) {
        c.facing = targetX >= c.x ? 1 : -1;
        c.state = 'coil';
        c.timer = 0.2;
        c.didHit = false;
      }
    }
  }

  private drawPetCrocTag(c: ChitwanCroc): void {
    const ctx = this.ctx;
    const ds = this.getDepthScale(c.z);
    const sx = c.x - this.cameraX;
    ctx.save();
    // Floating hearts from Khainee
    if (c.name === 'Khainee') {
      ctx.font = `${Math.round(18 * ds)}px sans-serif`;
      ctx.textAlign = 'center';
      for (const h of this.crocHearts) {
        const a = Math.max(0, Math.min(1, h.life / h.maxLife));
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = '#f472b6';
        ctx.fillText('\u2665', h.x - this.cameraX, h.z - (1 - a) * 10);
      }
      ctx.globalAlpha = 1;
    }
    // Subtle name tag above the waterline
    const ty = c.z - 92 * ds + Math.sin(this.elapsed * 2.2 + c.x * 0.01) * 2;
    ctx.font = `bold ${Math.max(10, Math.round(13 * ds))}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.fillStyle = c.name === 'Khainee' ? 'rgba(251, 207, 232, 0.92)' : 'rgba(186, 230, 253, 0.92)';
    ctx.globalAlpha = 0.85;
    ctx.strokeText(c.name ?? '', sx, ty);
    ctx.fillText(c.name ?? '', sx, ty);
    ctx.restore();
  }

  private waterMirrorSeen = { key: '', uses: 0, camX: 0 };
  /**
   * Distant background water (Phewa Lake band in Stages 2-3, Rapti River strip in Chitwan): a wobbling mirror of
   * the scenery just above the waterline, then the animated 3D water surface composited on top (reflective far,
   * coloured near). Returns false when WebGL is unavailable so the stage falls back to its flat fill.
   */
  private renderDistantWater(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, parallaxCamX: number, kind: 'lake' | 'river', time: number): boolean {
    const resW = 640;
    const resH = Math.max(16, Math.min(160, Math.round(h * 1.5)));
    if (!this.distantWaterShader.render(time, parallaxCamX / Math.max(1, w), 0, 0, 0, 1, kind === 'lake' ? 3 : 4, { w: resW, h: resH })) return false;
    const tr = ctx.getTransform();
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    // Reflection: base fill (in case the mirror source is clipped), then mirrored slices with ripple wobble
    ctx.fillStyle = kind === 'lake' ? '#1d5f8e' : '#5fb4dc';
    ctx.fillRect(x, y, w, h);
    // Snapshot the band above the water ONCE (drawing a canvas onto itself copies the whole canvas per call)
    const bandTop = Math.max(0, y - h);
    const bandH = y - bandTop;
    const sx = tr.a * x + tr.e;
    const sy0 = tr.d * bandTop + tr.f;
    const snapW = Math.max(1, Math.round(tr.a * w));
    const snapH = Math.max(1, Math.round(tr.d * bandH));
    let snap = this.waterMirrorCanvas;
    if (!snap) snap = this.waterMirrorCanvas = document.createElement('canvas');
    if (snap.width !== snapW || snap.height !== snapH) {
      snap.width = snapW;
      snap.height = snapH;
    }
    // Reading the half-painted picture back makes the graphics chip stop and start again (phones above all), so one copy
    // lasts three frames: the ripples hide that. Not after a jump or for another water.
    const key = `${kind} ${snapW} ${snapH} ${Math.round(sy0)}`;
    const seen = this.waterMirrorSeen;
    const fresh = seen.key !== key || seen.uses >= 2 || Math.abs(parallaxCamX - seen.camX) > 8;
    if (fresh) Object.assign(seen, { key, uses: 0, camX: parallaxCamX });
    else seen.uses++;
    const sg = snap.getContext('2d')!;
    if (fresh) sg.clearRect(0, 0, snapW, snapH);
    if (fresh && bandH > 0) sg.drawImage(ctx.canvas, sx, sy0, snapW, snapH, 0, 0, snapW, snapH);
    const slice = 2;
    for (let k = 0; k < h; k += slice) {
      const srcY = y - k - slice;
      if (srcY < 0) break;
      const depthK = k / h;
      const wob = Math.sin(k * 0.9 + time * 2.4) * (0.6 + depthK * 3.2) + Math.sin(k * 0.37 - time * 1.3) * depthK * 2;
      ctx.globalAlpha = 0.9 - depthK * 0.4;
      ctx.drawImage(snap, 0, tr.d * (srcY - bandTop), snapW, tr.d * slice, x - 4 + wob, y + k, w + 8, slice);
    }
    ctx.globalAlpha = 1;
    // Cool water tint over the reflection, then the shader surface
    // Lift the reflection (night scenery is very dark) with a lighter blue screen wash instead of darkening it
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = kind === 'lake' ? 'rgba(46, 110, 170, 0.34)' : 'rgba(120, 190, 235, 0.4)';
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.distantWaterShader.canvas, x, y, w, h);
    ctx.restore();
    return true;
  }

  /** Stages 2 & 3 (Pokhara lakeside street): high-resolution 640x360 Phewa Lake water along the bottom shore. */
  private drawLakeshoreWater(): void {
    const shoreY = (this.viewH - 54) / this.viewH;
    if (this.waterShader.render(this.elapsed, this.cameraX / this.viewW, shoreY, shoreY, 0, 1, 2)) {
      const ctx = this.ctx;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.waterShader.canvas, 0, 0, this.viewW, this.viewH);
      ctx.restore();
    }
  }

  /** Sun screen position per stage (matches each stage renderer's sun disc); null where no sun is shown. */
  private getSunScreenPos(): { x: number; y: number } | null {
    const st = this.currentStage;
    if (st === 1) return { x: Math.min(this.viewW - 140, 920) - this.cameraX * 0.03, y: Math.max(150, this.laneTop - 195) };
    if (st === 2 || (st === 3 && this.stage3Phase === 'street')) {
      return { x: Math.min(this.viewW - 160, 860) - this.cameraX * 0.025, y: Math.max(135, this.laneTop - 210) };
    }
    if (st === 4) return { x: this.viewW * 0.78 - this.cameraX * 0.04, y: Math.max(46, this.laneTop * 0.24 - this.cameraY * 0.08) };
    return null;
  }

  private cloudShadowCanvas: HTMLCanvasElement | null = null;
  /** Smoothed cloud-shadow strength / sharpness so weather changes fade instead of popping */
  private cloudShadowK = 0;
  private cloudShadowSoft = 0.5;

  /**
   * MAXIMUM cloud shadows: soft cloud-shaped shade drifting with the wind across the street, props, buildings and
   * fighters. Driven by light & weather: crisp and strong in sunshine, broader and softer when cloudy, a faint
   * overcast dimming in rain / snow, weaker where no sun is visible. Low sun stretches them along the ground.
   */
  private drawCloudShadows(): void {
    const preset = this.weather.preset;
    const sun = this.getSunScreenPos();
    const targetK = (preset === 'sunny' ? 0.42 : preset === 'cloudy' ? 0.3 : preset === 'snow' ? 0.14 : 0.1) * (sun ? 1 : 0.55);
    const targetSoft = preset === 'sunny' ? 0.25 : preset === 'cloudy' ? 0.6 : 1;
    const ease = Math.min(1, 0.03 * 60 * (1 / 60));
    this.cloudShadowK += (targetK - this.cloudShadowK) * ease;
    this.cloudShadowSoft += (targetSoft - this.cloudShadowSoft) * ease;
    if (this.cloudShadowK < 0.01) return;

    const W = this.viewW;
    const H = this.viewH;
    const cw = Math.max(80, Math.round(W / 4));
    const ch = Math.max(45, Math.round(H / 4));
    this.cloudShadowCanvas ??= document.createElement('canvas');
    const oc = this.cloudShadowCanvas;
    if (oc.width !== cw || oc.height !== ch) {
      oc.width = cw;
      oc.height = ch;
    }
    const o = oc.getContext('2d');
    if (!o) return;
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, cw, ch);
    o.scale(cw / W, ch / H);

    // Low sun = long stretched shadows; drift direction follows the wind (left -> right)
    const sunLow = sun ? Math.min(1, Math.max(0, sun.y / Math.max(1, this.laneTop))) : 0.5;
    const stretch = 1.6 + sunLow * 1.4;
    const soft = this.cloudShadowSoft;
    const count = preset === 'sunny' ? 5 : 7;
    const span = W * 2.4;
    const groundTop = this.laneTop - 170;
    for (let i = 0; i < count; i++) {
      const seed = i * 0.6180339;
      const speed = 18 + (i % 3) * 7;
      const cx = ((((seed % 1) * span + this.elapsed * speed - this.cameraX * 0.85) % span) + span) % span - W * 0.6;
      const cy = groundTop + ((i * 0.381966 * 3) % 1) * (H - groundTop) * 0.95;
      const base = 70 + ((i * 0.7548776) % 1) * 90;
      // Each cloud = a few overlapping lumps for an organic outline
      for (let j = 0; j < 4; j++) {
        const ox = (j - 1.5) * base * 0.55 * stretch + Math.sin(i * 3.1 + j * 1.7) * base * 0.3;
        const oy = Math.cos(i * 2.3 + j * 2.1) * base * 0.18;
        const r = base * (0.7 + ((i + j * 0.37) % 1) * 0.5);
        o.save();
        o.translate(cx + ox, cy + oy);
        o.scale(stretch, 0.42);
        const g = o.createRadialGradient(0, 0, r * (0.55 - soft * 0.45), 0, 0, r);
        g.addColorStop(0, 'rgba(0, 0, 0, 0.75)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        o.fillStyle = g;
        o.fillRect(-r, -r, r * 2, r * 2);
        o.restore();
      }
    }
    // Fade out toward the sky so only the street, buildings and fighters receive shade
    o.globalCompositeOperation = 'destination-in';
    const mask = o.createLinearGradient(0, groundTop - 40, 0, groundTop + 140);
    mask.addColorStop(0, 'rgba(0, 0, 0, 0)');
    mask.addColorStop(1, 'rgba(0, 0, 0, 1)');
    o.fillStyle = mask;
    o.fillRect(0, 0, W, H);

    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = this.cloudShadowK;
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(oc, 0, 0, W, H);
    ctx.restore();
  }

  /** MAXIMUM: GI approximation for 2D sprites — warm sky fill from above, terrain-coloured bounce from below. */
  private drawGlobalIlluminationGrade(): void {
    const ctx = this.ctx;
    const ground = this.currentStage === 4 ? 'rgba(96, 128, 64, 0.20)' : 'rgba(92, 82, 72, 0.18)';
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, 0, this.viewH);
    g.addColorStop(0, 'rgba(255, 214, 150, 0.22)');
    g.addColorStop(0.55, 'rgba(255, 214, 150, 0)');
    g.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, ground);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
    ctx.restore();
  }

  private quesadillaBoxPortrait: HTMLCanvasElement | null = null;
  /** The second fight's talk card: the same Quesadilla as in the first, close up, with the cardboard head taped on. He looks at the hero. */
  private quesadillaDisguisePortrait(): HTMLCanvasElement | undefined {
    const img = this.sprites.get('quesadilla/q_01.png');
    if (!img) return undefined;
    const W = 440, H = 560, scale = 1.9;
    const c = (this.quesadillaBoxPortrait ??= document.createElement('canvas'));
    c.width = W; // (also wipes it)
    c.height = H;
    const g = c.getContext('2d');
    if (!g) return undefined;
    g.imageSmoothingQuality = 'high';
    g.translate(W / 2, 0);
    g.scale(-1, 1);
    g.translate((img.width / 2 - 345) * scale, (img.height + 58) * scale); // (his head and the box in the middle, room for its spikes)
    g.drawImage(img, (-img.width * scale) / 2, -img.height * scale, img.width * scale, img.height * scale);
    this.drawQuesadillaDisguise('q_01.png', img.width, img.height, scale, this.realClock(), g);
    return c;
  }

  /**
   * Quesadilla's terrible "two-headed" disguise: a lopsided cardboard kaiju mask duct-taped / strung on
   * beside his real head. Drawn in the sprite's local space (already translated, facing-flipped, KO-rotated).
   */
  private drawQuesadillaDisguise(frameFile: string, iw: number, ih: number, scale: number, animTime: number, ctx = this.ctx): void {
    // Real-head centre per frame in source-image pixels (540x340 sprites, facing right)
    const heads: Record<string, [number, number]> = {
      'q_01.png': [372, 40],
      'q_02.png': [386, 56],
      'breath_body.png': [420, 76],
      'breath_end.png': [420, 76],
      'q_04.png': [378, 72],
      'q_05.png': [322, 30],
      'q_06.png': [388, 86],
    };
    const [hx, hy] = heads[frameFile] ?? heads['q_01.png'];
    const px = (-iw / 2 + hx - 52) * scale;
    const py = (-ih + hy - 8) * scale;
    const s = scale;
    const wobble = Math.sin(animTime * 7) * 0.06; // flops around because it is badly attached
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.32 + wobble);

    // String tied from the mask down around his neck
    ctx.strokeStyle = 'rgba(236, 226, 196, 0.9)';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(-6 * s, 14 * s);
    ctx.quadraticCurveTo(26 * s, 52 * s, 64 * s, 40 * s);
    ctx.stroke();

    // Cardboard kaiju head (lopsided snout)
    ctx.fillStyle = '#9c7a4a';
    ctx.strokeStyle = '#4a3418';
    ctx.lineWidth = Math.max(1.2, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo(-34 * s, -6 * s);
    ctx.lineTo(-18 * s, -26 * s);
    ctx.lineTo(4 * s, -30 * s);
    ctx.lineTo(30 * s, -18 * s);
    ctx.lineTo(44 * s, -6 * s);
    ctx.lineTo(40 * s, 6 * s);
    ctx.lineTo(10 * s, 12 * s);
    ctx.lineTo(-26 * s, 16 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Corrugated cardboard edge lines
    ctx.strokeStyle = 'rgba(74, 52, 24, 0.45)';
    ctx.lineWidth = Math.max(0.8, 1 * s);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((-20 + i * 14) * s, -22 * s);
      ctx.lineTo((-24 + i * 14) * s, 10 * s);
      ctx.stroke();
    }
    // Marker-drawn spikes on top
    ctx.fillStyle = '#d9d2a0';
    ctx.beginPath();
    ctx.moveTo(-16 * s, -25 * s);
    ctx.lineTo(-12 * s, -38 * s);
    ctx.lineTo(-6 * s, -28 * s);
    ctx.lineTo(0, -42 * s);
    ctx.lineTo(6 * s, -29 * s);
    ctx.closePath();
    ctx.fill();
    // Googly-ish drawn eye (slightly too big)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8 * s, -14 * s, 6.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc((9 + Math.sin(animTime * 9) * 2) * s, (-13 + Math.cos(animTime * 11) * 1.5) * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
    // Felt-tip zigzag teeth
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(14 * s, 4 * s);
    for (let i = 1; i <= 6; i++) ctx.lineTo((14 + i * 4.5) * s, (i % 2 ? 9 : 3) * s);
    ctx.stroke();
    // Two strips of silver duct tape holding it onto his real head
    ctx.fillStyle = 'rgba(176, 182, 190, 0.95)';
    ctx.strokeStyle = 'rgba(90, 96, 104, 0.9)';
    ctx.lineWidth = Math.max(0.8, 1 * s);
    const tape = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.save();
      ctx.translate(x * s, y * s);
      ctx.rotate(r);
      ctx.fillRect((-w / 2) * s, (-h / 2) * s, w * s, h * s);
      ctx.strokeRect((-w / 2) * s, (-h / 2) * s, w * s, h * s);
      ctx.restore();
    };
    tape(40, -10, 34, 9, 0.5);
    tape(34, 8, 30, 8, -0.35);
    ctx.restore();
  }

  /** Chitwan stage clear: carry progress straight into the True Final Stage. */
  private finishChitwanStage(): void {
    const carryHp = Math.max(90, this.player.hp);
    const carryLives = Math.max(1, this.player.lives);
    const carryScore = this.player.score + 1500;
    this.tellStory('5', () => this.startNewGame(140, carryHp, carryLives, carryScore, this.sessionId, 5, this.selectedFighter));
  }

  /** Mahanayak boss fight: exactly 2 named pet crocs (Khainee & Surtee) swim inside the river arena. */
  private spawnMahanayakPetCrocs(lockX: number): void {
    const minX = lockX + 120;
    const maxX = lockX + this.viewW - 120;
    if (!this.bossCrocs.failed) {
      // live 3D Khainee & Surtee (they hunt the heroes; see bossCrocs.ts)
      this.riverCrocs = [];
      this.crocHearts = [];
      this.wildCrocs.reset(); // (their water ends well before the arena)
      this.bossCrocs.spawn(minX, maxX);
      return;
    }
    const zAt = (x: number, f: number) => {
      const b = this.getWalkableBounds(x);
      return b.minY + (b.maxY - b.minY) * f;
    };
    const sx = lockX + this.viewW * 0.58;
    const kx = sx - 170;
    this.riverCrocs = [
      { id: 'croc_surtee', name: 'Surtee', x: sx, z: zAt(sx, 0.62), facing: 1, state: 'swimming', timer: 0, cooldown: 1.5, patrolDir: 1, minX, maxX, moodTimer: 1.6, moodMode: 'ahead' },
      { id: 'croc_khainee', name: 'Khainee', x: kx, z: zAt(kx, 0.5), facing: 1, state: 'swimming', timer: 0, cooldown: 2.0, patrolDir: 1, minX, maxX, heartAcc: 0 },
    ];
    this.crocHearts = [];
  }

  /** Swimming personalities: Surtee sulks (turns away / swims ahead), Khainee follows lovingly with hearts. */
  private updatePetCrocSwim(c: ChitwanCroc, dt: number): void {
    const partner = this.riverCrocs.find((o) => o !== c && o.name);
    const clampZ = (z: number) => {
      const b = this.getWalkableBounds(c.x);
      return Math.max(b.minY + 30, Math.min(b.maxY - 20, z));
    };
    if (!partner) {
      c.x += c.patrolDir * 16 * dt;
      c.facing = c.patrolDir;
    } else if (c.name === 'Surtee') {
      c.moodTimer = (c.moodTimer ?? 0) - dt;
      if (c.moodTimer <= 0) {
        if (c.moodMode === 'ahead') {
          c.moodMode = 'wait';
          c.moodTimer = 1.6 + Math.random() * 1.2;
        } else {
          c.moodMode = 'ahead';
          c.moodTimer = 1.3 + Math.random() * 0.9;
          // Turn away from Khainee (unless that would run into the arena edge)
          const away: 1 | -1 = c.x >= partner.x ? 1 : -1;
          c.patrolDir = (away === 1 && c.x > c.maxX - 160) || (away === -1 && c.x < c.minX + 160) ? (away === 1 ? -1 : 1) : away;
        }
      }
      if (c.moodMode === 'ahead') {
        c.x += c.patrolDir * 44 * dt;
        c.facing = c.patrolDir;
      } else {
        // Pauses and lets Khainee catch up, glancing back once she is close
        c.x += c.patrolDir * 8 * dt;
        c.facing = Math.abs(partner.x - c.x) < 200 ? (partner.x >= c.x ? 1 : -1) : c.patrolDir;
      }
      c.z = clampZ(c.z + Math.sin(this.elapsed * 0.7) * 6 * dt);
    } else {
      // Khainee: stays close beside/behind Surtee, always looking at him
      const tx = partner.x - partner.facing * 150;
      const tz = partner.z - 26 + Math.sin(this.elapsed * 1.3) * 22;
      const dx = tx - c.x;
      if (Math.abs(dx) > 8) c.x += Math.sign(dx) * Math.min(52, Math.abs(dx) * 1.6) * dt;
      const dz = tz - c.z;
      if (Math.abs(dz) > 4) c.z += Math.sign(dz) * Math.min(22, Math.abs(dz) * 1.4) * dt;
      c.z = clampZ(c.z);
      c.facing = partner.x >= c.x ? 1 : -1;
      c.heartAcc = (c.heartAcc ?? 0) + dt;
      if (c.heartAcc >= 0.6 && Math.hypot(partner.x - c.x, partner.z - c.z) < 280) {
        c.heartAcc = 0;
        this.crocHearts.push({ x: c.x + c.facing * 90, z: c.z - 70, vx: (Math.random() - 0.5) * 16, life: 1.3, maxLife: 1.3 });
      }
    }
    if (c.x <= c.minX) {
      c.x = c.minX;
      c.patrolDir = 1;
    }
    if (c.x >= c.maxX) {
      c.x = c.maxX;
      c.patrolDir = -1;
    }
  }

  private winStage(): void {
    this.stop();
    this.sound.playStageClear();
    const p = this.player;
    void this.persistence.saveSessionCheckpoint({
      sessionId: this.sessionId,
      checkpointX: p.x,
      score: p.score,
      hp: p.hp,
      lives: p.lives,
      status: 'victory',
    });
    this.callbacks.onVictory({
      score: p.score + 1500,
      koCount: p.koCount,
      timeSeconds: Math.round(this.elapsed),
      bossDefeated: true,
    });
  }

  private saveCheckpoint(checkpointX: number): void {
    if (checkpointX <= this.lastCheckpointSaved) return;
    this.lastCheckpointSaved = checkpointX;
    void this.persistence
      .saveSessionCheckpoint({
        sessionId: this.sessionId,
        checkpointX,
        score: this.player.score,
        hp: this.player.hp,
        lives: this.player.lives,
        status: 'active',
      })
      .then((id) => {
        if (id) this.sessionId = id;
      });
  }

  private updateSparksAndItems(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      this.sparks[i].life -= dt;
      this.sparks[i].y -= 28 * dt;
      if (this.sparks[i].life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.blood.length - 1; i >= 0; i--) {
      const b = this.blood[i];
      b.life -= dt;
      if (!b.settled) {
        b.vy += 1150 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y >= b.z) {
          b.y = b.z;
          b.vx = 0;
          b.vy = 0;
          b.settled = true;
        }
      }
      if (b.life <= 0) this.blood.splice(i, 1);
    }
    this.bloodFx.update(dt, this.weather.preset === 'rain' && !this.shmup);
    for (let i = this.bloodPools.length - 1; i >= 0; i--) {
      const pool = this.bloodPools[i];
      pool.life -= dt;
      pool.rx = Math.min(pool.maxRx, pool.rx + 28 * dt);
      pool.ry = Math.min(pool.maxRy, pool.ry + 10 * dt);
      if (pool.life <= 0) this.bloodPools.splice(i, 1);
    }
    for (let i = this.gore.length - 1; i >= 0; i--) {
      const g = this.gore[i];
      g.life -= dt;
      if (!g.settled) {
        g.vy += 1200 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.rot += g.vrot * dt;
        if (g.y >= g.z) {
          g.y = g.z;
          g.vx *= 0.25;
          g.vy = 0;
          g.vrot = 0;
          g.settled = true;
        }
      }
      if (g.life <= 0) this.gore.splice(i, 1);
    }
    for (const brk of this.breakables) {
      if (brk.hitFlash > 0) brk.hitFlash -= dt;
    }
    for (let i = this.snowBursts.length - 1; i >= 0; i--) {
      this.snowBursts[i].t += dt;
      if (this.snowBursts[i].t > 1.1) this.snowBursts.splice(i, 1);
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.bobPhase += dt * 4;
      if (it.jumpDur && it.jumpTimer !== undefined && it.jumpTimer < it.jumpDur) {
        it.jumpTimer = Math.min(it.jumpDur, it.jumpTimer + dt);
      }
      it.ttl -= dt;
      if (it.ttl <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      // Auto pick up when ANY alive player (P1-P4) walks over item (after jump-out finishes)
      const landed = !it.jumpDur || it.jumpTimer === undefined || it.jumpTimer >= it.jumpDur;
      if (landed) {
        const picker = this.getAllPlayerEntries().find(
          (e) => e.p.lives > 0 && Math.abs(it.x - e.p.x) < 48 && Math.abs(it.z - e.p.z) < 36 && e.p.yOffset > -28
        );
        if (picker) {
          this.items.splice(i, 1);
          this.applyItemPickup(it, picker.p);
          continue;
        }
      }
    }
    const p = this.player;
    this.nearItem =
      this.items.find((it) => Math.abs(it.x - p.x) < 66 && Math.abs(it.z - p.z) < 42 && p.yOffset > -24) ?? null;
    const atkBtn = document.getElementById('btn-atk');
    if (atkBtn) {
      atkBtn.textContent = this.nearItem ? 'PICK UP' : 'PUNCH';
    }
  }

  /** a robot / heavy-machine mini-boss that is alive right now (predators stay away while it is out) */
  private liveMachine(): { x: number } | null {
    return this.enemies.find((e) => e.hp > 0 && (e.type === 'stalker' || !!e.machine)) ?? null;
  }

  /** the mini-boss deals with a predator first: a shell bursts right beside it */
  private machineShellsAnimal(x: number, z: number): void {
    this.spawnBlast(1, x, z - 20, 0.7);
    this.screenShake = Math.max(this.screenShake, 6);
    this.sound.playSlam();
  }

  /** the first river-bottom fight waits for the titanoboa to pass */
  private boaHoldsWave(w: { triggerX: number }): boolean {
    if (this.currentStage !== 4 || (w as { lockX?: number }).lockX !== 13700) return false;
    // (only while the snake crosses: holding it through the after-talk let the heroes walk past the arena, and the
    // camera then snapped back to it)
    return !this.boa.done;
  }

  private boaDuck = 1;
  private updateBoaCrossing(dt: number): void {
    this.boaRadio?.update(dt);
    // the music sinks very low while the snake is out (not muted), and comes back up after
    const duckTo = this.boa.active ? 0.14 : 1;
    this.boaDuck += (duckTo - this.boaDuck) * Math.min(1, dt * (this.boa.active ? 2.5 : 0.8));
    if (Math.abs(this.boaDuck - duckTo) < 0.01) this.boaDuck = duckTo;
    this.sound.setMusicDuck(this.boaDuck);
    if (this.boa.phase === 'idle') {
      const alive = this.getAllPlayerEntries().map((e) => e.p).filter((p) => p.lives > 0);
      if (alive.length === 0) return;
      const rear = Math.min(...alive.map((p) => p.x));
      if (rear > CHITWAN_SLOPE_START) {
        this.boa.preload();
        this.stampede.preload();
        this.sound.preloadSnakeHiss();
      }
      const camYTarget = this.getWalkableBounds(Math.max(...alive.map((p) => p.x))).minY - this.laneTop;
      const settled = Math.abs(this.cameraY - camYTarget) < 6;
      const fighting = this.enemies.some((en) => en.hp > 0);
      // ...and the camera wholly past the bend, so the far hills and river have settled at the river-bottom level
      const sceneryLevel = this.cameraX >= CHITWAN_SLOPE_END + 40;
      if (rear >= CHITWAN_SLOPE_END + 150 && settled && sceneryLevel && !fighting && !this.epilogueTimer && !this.policeSpecial) {
        if (this.boa.start()) {
          for (const p of alive) this.spawnSpark(p.x, p.z - 200 * this.getDepthScale(p.z), '!', '#facc15');
          this.boaSay('herd');
          this.sound.playStampede(7.5);
        }
      }
      return;
    }
    this.stampede.update(dt);
    if (this.stampede.active) this.screenShake = Math.max(this.screenShake, 2);
    if (this.boa.update(dt)) this.boaSay('gone');
  }

  /** the team over the comms: whoever is playing first, the rest of the squad fill in */
  private boaSay(which: 'herd' | 'see' | 'gone'): void {
    const names: Record<FighterId, string> = { saroj: 'SAROJ', kiran: 'KIRAN', striker: 'MANOJ', khukuri: 'ABHAS' };
    const entries = this.getAllPlayerEntries();
    const roster: Array<{ tag: string; f: FighterId; color: string }> = entries.map((e, i) => ({ tag: `P${i + 1}`, f: e.fighter, color: e.color }));
    const palette = ['#facc15', '#38bdf8', '#f472b6', '#4ade80'];
    for (const f of ['saroj', 'kiran', 'striker', 'khukuri'] as FighterId[]) {
      if (!roster.some((r) => r.f === f)) roster.push({ tag: 'COMMS', f, color: palette[roster.length % 4] });
    }
    const script: Array<[number, string]> =
      which === 'herd'
        ? [
            [0, 'FREEZE! Do you feel that? The ground is shaking... get to the side, NOW!'],
            [1, 'Wild boars! A whole herd! What are they running FROM?!'],
          ]
        : which === 'see'
        ? [
            [0, 'Oh man... Nobody. Move.'],
            [1, 'Is that... a python?!'],
            [2, 'Python?! Look at the size of it... that is an ANACONDA!'],
            [0, 'Anaconda? No way... that thing is a TITANOBOA!'],
            [3, "It's still going... how LONG is that thing?! Don't move, don't even breathe..."],
          ]
        : [
            [1, '...Is it gone? Tell me it is gone.'],
            [0, 'We were THIS close to being swallowed whole by that giant snake!'],
            [2, "Crocodiles? Bring 'em on. But a snake that size? No. Thank. You."],
          ];
    const lines: RadioLine[] = script.map(([i, text]) => {
      const r = roster[i % roster.length];
      return { tag: r.tag, name: names[r.f], portrait: `/portraits/${r.f}.jpg?v=3`, color: r.color, text };
    });
    if (!this.boaRadio) this.boaRadio = new ShmupRadio(this.canvas.parentElement ?? document.body, this.sound);
    if (which !== 'herd') this.boaRadio.dropQueued(); // the snake is here / gone: straight on to that
    this.boaRadio.play(lines);
  }

  /** street birds: Stage 1-1 / 2-1, the Stage 3-1 street, Chitwan's dry land, the Himalayan village past the blizzard */
  private birdsAllowedAt(x: number): boolean {
    const st = this.currentStage;
    if (st === 1 || st === 2) return true;
    if (st === 3) return this.stage3Phase === 'street';
    if (st === 4) return x < CHITWAN_SLOPE_START - 150;
    if (st === 5) return this.stage5CavePhase === 'outdoor' && x >= STAGE5_ZONE2_START + 200;
    return false;
  }

  private riverWaterOk = false;

  /**
   * Wading in the Rapti: the river surface (this frame's water render) is laid back over everything below the
   * knee at ~70%, so legs read as underwater and stay faintly visible; a soft ring marks the waterline.
   */
  private wadeCanvas: HTMLCanvasElement | null = null;
  private drawWading(sx: number, footY: number, ds: number, halfW: number, kneeH: number, moving: boolean, ring = true): void {
    const ctx = this.ctx;
    const bob = moving ? Math.sin(this.elapsed * 9 + sx * 0.05) * 1.5 * ds : Math.sin(this.elapsed * 2.4 + sx * 0.03) * ds;
    const top = footY - kneeH + bob;
    // the water patch fades out at its sides and below the feet, so it melts into the river (no hard box)
    const hw = halfW * 1.35;
    const x0 = sx - hw;
    const W = hw * 2;
    const topY = top - 5 * ds;
    const bottom = footY + 12 * ds;
    const H = bottom - topY;
    if (W < 2 || H < 2) return;
    const K = 1.5;
    const pw = Math.ceil(W * K);
    const ph = Math.ceil(H * K);
    let cvs = this.wadeCanvas;
    if (!cvs) cvs = this.wadeCanvas = document.createElement('canvas');
    if (cvs.width < pw || cvs.height < ph) {
      cvs.width = Math.max(cvs.width, pw + 32);
      cvs.height = Math.max(cvs.height, ph + 32);
    }
    const sc = cvs.getContext('2d');
    if (!sc) return;
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.globalCompositeOperation = 'source-over';
    sc.clearRect(0, 0, pw + 2, ph + 2);
    sc.setTransform(K, 0, 0, K, 0, 0);
    sc.save();
    sc.beginPath();
    sc.ellipse(hw, top - topY, hw, 4 * ds, 0, Math.PI, 0, true); // the surface bulges a touch toward the viewer
    sc.lineTo(W, H);
    sc.lineTo(0, H);
    sc.closePath();
    sc.clip();
    const cv = this.waterShader.canvas;
    if (this.riverWaterOk) {
      const kx = cv.width / this.viewW;
      const ky = cv.height / this.viewH;
      sc.imageSmoothingEnabled = true;
      sc.drawImage(cv, x0 * kx, (topY - this.cameraY) * ky, W * kx, H * ky, 0, 0, W, H);
    } else {
      sc.fillStyle = 'rgb(30, 104, 128)';
      sc.fillRect(0, 0, W, H);
    }
    sc.restore();
    sc.globalCompositeOperation = 'destination-in';
    const gx = sc.createLinearGradient(0, 0, W, 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)');
    gx.addColorStop(0.27, 'rgba(0,0,0,1)');
    gx.addColorStop(0.73, 'rgba(0,0,0,1)');
    gx.addColorStop(1, 'rgba(0,0,0,0)');
    sc.fillStyle = gx;
    sc.fillRect(0, 0, W, H);
    const gy = sc.createLinearGradient(0, 0, 0, H);
    gy.addColorStop(0, 'rgba(0,0,0,1)');
    gy.addColorStop(Math.max(0.05, Math.min(0.95, (footY - 1 * ds - topY) / H)), 'rgba(0,0,0,1)');
    gy.addColorStop(1, 'rgba(0,0,0,0)');
    sc.fillStyle = gy;
    sc.fillRect(0, 0, W, H);
    sc.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.drawImage(cvs, 0, 0, pw, ph, x0, topY, W, H);
    ctx.restore();
    if (!ring) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(sx, top, halfW * 0.62, 4.5 * ds, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private isInChitwanRiver(x: number, z: number): boolean {
    if (this.currentStage !== 4) return false;
    const bounds = this.getWalkableBounds(x);
    if (x >= CHITWAN_SLOPE_END) return z >= bounds.minY - 8;
    if (x >= CHITWAN_SLOPE_START) {
      const t = (x - CHITWAN_SLOPE_START) / (CHITWAN_SLOPE_END - CHITWAN_SLOPE_START);
      const shoreZ = (bounds.maxY - 12) * (1 - t) + (bounds.minY - 8) * t;
      return z >= shoreZ;
    }
    return false;
  }

  private spawnRiverSplash(x: number, z: number, droplets: number): void {
    this.waterRipples.push({ x, z, rx: 10, ry: 4, life: 0.7, maxLife: 0.7 });
    for (let i = 0; i < droplets; i++) {
      this.waterSplashes.push({
        x: x + (Math.random() - 0.5) * 26,
        y: z - 4,
        vx: (Math.random() - 0.5) * 140,
        vy: -110 - Math.random() * 140,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.65,
      });
    }
  }

  private updateWaterEffects(dt: number): void {
    for (let i = this.waterRipples.length - 1; i >= 0; i--) {
      const rp = this.waterRipples[i];
      rp.life -= dt;
      rp.rx += 58 * dt;
      rp.ry += 18 * dt;
      if (rp.life <= 0) this.waterRipples.splice(i, 1);
    }
    for (let i = this.waterSplashes.length - 1; i >= 0; i--) {
      const sp = this.waterSplashes[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 580 * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.waterSplashes.splice(i, 1);
    }
  }

  private spawnSpark(x: number, y: number, text: string, color: string): void {
    this.sparks.push({ x, y, text, color, life: 0.55, maxLife: 0.55, size: 18 });
  }

  private spawnGore(x: number, y: number, z: number, count: number): void {
    const colors = ['#7f1d1d', '#991b1b', '#b91c1c', '#dc2626', '#fca5a5'];
    for (let i = 0; i < count; i++) {
      this.gore.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 30,
        z: Math.max(this.laneTop + 10, Math.min(this.laneBottom - 8, z + (Math.random() - 0.5) * 40)),
        vx: (Math.random() - 0.5) * 620,
        vy: -320 - Math.random() * 520,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 18,
        w: 6 + Math.random() * 9,
        h: 5 + Math.random() * 7,
        color: colors[i % colors.length],
        life: 3.5 + Math.random() * 2.5,
        settled: false,
      });
    }
  }

  private spawnBlood(x: number, y: number, z: number, dir: 1 | -1, count: number): void {
    const palette = BLOOD_PALETTE;
    // the spray lands as a splat a few steps away, a moment later (big hits always, light ones every other time)
    if (count >= 10 || Math.random() < 0.5) {
      const w = Math.min(84, 22 + count * 2.6);
      this.bloodFx.splat(x + dir * (18 + count * 2.2), z + (Math.random() - 0.5) * 10, w, { delay: 0.26, grow: 0.35, life: 16 });
    }
    count = Math.max(1, Math.round(count * this.particleBudget));
    if (this.blood.length > 220) return; // hard ceiling on live blood droplets
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.25) * 220;
      this.blood.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 16,
        z: z + (Math.random() - 0.5) * 14,
        vx: dir * (70 + Math.random() * 190) + spread * 0.35,
        vy: -140 - Math.random() * 260,
        size: 2.5 + Math.random() * 4,
        color: palette[i % palette.length],
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1.0,
        settled: false,
      });
    }
  }

  private render(): void {
    setWallStage(this.currentStage);
    const ctx = this.ctx;
    if (this.shmup) {
      this.shmup.render(ctx);
      const soloCont = this.player.lives <= 0 ? this.slotContinues.get(this.player) : undefined;
      if (soloCont?.phase === 'countdown' && this.getActivePlayerCount() === 1) this.drawArcadeContinueOverlay(soloCont, this.p1ActiveBrand === 'keyboard');
      if (!this.isMobilePortrait && this.viewW >= 700 && !this.shmup.docked && !(this.shmup as { ending?: boolean }).ending) this.drawJoinSlots(ctx, this.viewW, this.viewH - 92, true); // drop-in mid-flight
      if (this.paused) this.drawPauseOverlay(ctx, this.viewW, this.viewH, this.viewW < 700 || this.viewH < 420);
      return;
    }
    if (this.broccoliEpilogueTimer > 0) {
      renderChitwanEpilogue(ctx, this.broccoliEpilogueTimer, this.viewW, this.viewH, (x, y, w) => this.drawUfo('epilogue', x, y, w), 'broccoli');
      return;
    }
    if (this.broccoliEpilogueTimer > 0) {
      renderChitwanEpilogue(ctx, this.broccoliEpilogueTimer, this.viewW, this.viewH, (x, y, w) => this.drawUfo('epilogue', x, y, w), 'broccoli');
      return;
    }
    if (this.epilogueTimer > 0) {
      renderChitwanEpilogue(ctx, this.epilogueTimer, this.viewW, this.viewH, (x, y, w) => this.drawUfo('epilogue', x, y, w));
      return;
    }
    if (this.stage5EndingTimer > 0) {
      if (!this.endingHills3d) {
        try {
          this.endingHills3d = new ChitwanWorld3D();
          this.endingHills3d.resize(this.viewW, this.viewH, this.laneTop, this.laneBottom);
        } catch {
          this.endingHills3d = null;
        }
      }
      const eh = this.endingHills3d;
      eh?.updateAndRender(this.stage5EndingTimer * 36, 0, this.elapsed);
      renderStage5EndingCutscene(ctx, this.stage5EndingTimer, this.viewW, this.viewH, this.sprites.get('quesadilla/q_01.png'), {
        hills3d: eh && !eh.isContextLost() ? eh.canvas : null,
        hillsOffsetY: this.viewH * 0.66 - this.laneTop + 2,
        drawWater: (seaY) => {
          const y = seaY / this.viewH;
          if (!this.waterShader.render(this.elapsed, this.stage5EndingTimer * 0.05, y, y, 0, 1, 1)) return false;
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(this.waterShader.canvas, 0, 0, this.viewW, this.viewH);
          ctx.restore();
          return true;
        },
      });
      return;
    }
    if (this.endingHills3d) {
      this.endingHills3d.dispose();
      this.endingHills3d = null;
    }
    ctx.save();
    const koCam = this.finalKoCamera();
    if (koCam) {
      ctx.scale(koCam.zoom, koCam.zoom);
      ctx.translate(-koCam.x0, -koCam.y0);
    }
    const koShake = this.finalKoShake();
    if (koShake) ctx.translate(koShake.x, koShake.y);
    if (this.screenShake > 0) {
      ctx.translate((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
    }
    if (this.hPunch > 0) ctx.translate((Math.random() < 0.5 ? -1 : 1) * this.hPunch, 0); // L1 concussion camera punch
    // Level 3 special: the whole scene is tilted down (camera looks up into the sky the jet flies through)
    const specialLift = this.policeSpecial?.skyLift ?? 0;
    if (specialLift > 0.5) {
      this.drawSpecialSkyBand(specialLift, this.policeSpecial?.skyColor ?? '#1e3a5f');
      ctx.translate(0, specialLift);
    }

    if (this.currentStage === 5) {
      // their noise: as loud as much of them is on the screen, softer while somebody talks
      const crowdSeen = this.stage5CavePhase === 'outdoor' ? (this.cameraX + this.viewW - CROWD_VISIBLE_X) / (this.viewW * 0.8) : 0;
      if (crowdSeen > 0) this.sound.crowdAmbience(this.paused ? 0 : (0.25 + 0.75 * Math.min(1, crowdSeen)) * (this.bossCutscene ? 0.55 : 1));
      if (this.stage5World3d && this.stage5World3d.canvas.width > 0 && this.stage5World3d.canvas.height > 0) {
        // 2.5D Alpine sky gradient behind the Three.js WebGL 3D world
        const sky = ctx.createLinearGradient(0, 0, 0, this.viewH);
        const inZone2 = this.cameraX >= STAGE5_ZONE2_START;
        sky.addColorStop(0, this.stage5CavePhase === 'cave_fight' ? '#020817' : inZone2 ? '#0f2747' : '#09162b');
        sky.addColorStop(0.55, this.stage5CavePhase === 'cave_fight' ? '#081b33' : inZone2 ? '#3b6ea0' : '#264b73');
        sky.addColorStop(1, this.stage5CavePhase === 'cave_fight' ? '#0b2545' : '#cbe1f5');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
        ctx.drawImage(this.stage5World3d.canvas, 0, 0, this.viewW, this.viewH);
      } else {
        renderStage5HimalayasMustang(ctx, this.cameraX, this.elapsed, this.viewW, this.viewH, this.laneTop);
      }
      if (this.stage5ChasmDropTimer > 0 && this.stage5ChasmDropTimer < 1.95) {
        const cx = this.viewW * 0.5;
        const cy = this.laneTop + 118;
        const glow = getGraphicsSettings().bloomAndLighting ? getFireGlowTexture() : null;
        if (glow && this.stage5ChasmDropTimer >= 0.4) {
          const openP = Math.min(1, (this.stage5ChasmDropTimer - 0.4) / 0.6);
          const pulse = 0.72 + Math.sin(this.elapsed * 7.5) * 0.18;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.42 * openP * pulse;
          const gw = 260 * openP;
          const gh = 135 * openP;
          ctx.drawImage(glow, cx - gw * 0.5, cy - gh * 0.65, gw, gh);
          ctx.fillStyle = `rgba(77, 243, 255, ${(0.18 * openP * pulse).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(cx, cy - 10, 95 * openP, 38 * openP, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        for (const pt of this.chasmParticles) {
          const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
          ctx.save();
          ctx.globalAlpha = pt.isMist ? alpha * 0.38 : alpha;
          if (pt.isMist) {
            ctx.fillStyle = '#a5f3fc';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = pt.size > 9 ? '#bae6fd' : '#f8fafc';
            ctx.translate(pt.x, pt.y);
            ctx.rotate(pt.life * 6);
            ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size * 0.75);
          }
          ctx.restore();
        }
      }
    } else if (this.currentStage === 4) {
      const tigerFrames = [1, 2, 3, 4, 5, 6]
        .map((n) => this.sprites.get(`chitwan/tiger_0${n}.png`))
        .filter((im): im is HTMLImageElement => Boolean(im));
      const elephantFrames = [1, 2, 3, 4, 5]
        .map((n) => this.sprites.get(`chitwan/elephant_0${n}.png`))
        .filter((im): im is HTMLImageElement => Boolean(im));
      const loadFrames = (prefix: string, count: number) =>
        Array.from({ length: count }, (_, idx) => this.sprites.get(`chitwan/${prefix}_0${idx + 1}.png`)).filter(
          (im): im is HTMLImageElement => Boolean(im)
        );
      renderChitwanStage(
        ctx,
        this.cameraX,
        this.elapsed,
        this.viewW,
        this.viewH,
        this.laneTop,
        this.laneBottom,
        {
          tiger: this.sprites.get('props/tiger.png'),
          croc: this.sprites.get('props/crocodile.png'),
          croc3d: (sx, sy, len, n) => sx < -160 || sx > this.viewW + 160 || drawFarCroc(ctx, sx, sy, len, n, this.elapsed),
          elephant: this.sprites.get('props/elephant.png'),
          tigerFrames,
          elephantFrames,
          banyanTree: this.sprites.get('chitwan/tree_banyan.png'),
          windTree: (x, y, h, n) => this.foliage3d.drawFilmTree(this.ctx, x, y, h, n),
          palmTree: this.sprites.get('chitwan/tree_palm.png'),
          tharuManFrames: loadFrames('tharu_man', 4),
          tharuWomanBasketFrames: loadFrames('tharu_woman_basket', 4),
          tharuElderFrames: loadFrames('tharu_elder', 4),
          tharuWomanRedFrames: loadFrames('tharu_woman_red', 4),
          tharuChildFrames: loadFrames('tharu_child', 4),
        },
        this.cameraY,
        this.chitwan3d?.canvas,
        this.chitwan3d?.getSunOcclusion() ?? 0,
        () => this.chitwan3d?.renderRoad(this.cameraX, this.cameraY, this.elapsed)
      );
      // Retro 320x180 WebGL GLSL Riverfront Water Shader (Zone 2 diagonal flood -> full Zone 3 Riverfront boss arena)
      if (this.cameraX + this.viewW > CHITWAN_SLOPE_START) {
        const x0 = this.cameraX;
        const x1 = this.cameraX + this.viewW;
        const shorePxAt = (wx: number) => {
          const b = this.getWalkableBounds(wx);
          if (wx < CHITWAN_SLOPE_START) return this.viewH + 60;
          if (wx >= CHITWAN_SLOPE_END) return b.minY - 8 - this.cameraY;
          const t = (wx - CHITWAN_SLOPE_START) / (CHITWAN_SLOPE_END - CHITWAN_SLOPE_START);
          return ((b.maxY - 12) * (1 - t) + (b.minY - 8) * t) - this.cameraY;
        };
        const y0 = shorePxAt(Math.max(x0, CHITWAN_SLOPE_START)) / this.viewH;
        const y1 = shorePxAt(x1) / this.viewH;
        const startU = Math.max(0, (CHITWAN_SLOPE_START - x0) / this.viewW);
        this.riverWaterOk = this.waterShader.render(this.elapsed, this.cameraX / this.viewW, y0, y1, startU, 1, 1);
        if (this.riverWaterOk) {
          ctx.save();
          ctx.imageSmoothingEnabled = true; // 640x360 high-quality Chitwan water, smoothly upscaled
          ctx.drawImage(this.waterShader.canvas, 0, 0, this.viewW, this.viewH);
          ctx.restore();
        }
      }
      for (const rp of this.waterRipples) {
        const rpx = rp.x - this.cameraX;
        const rpy = rp.z - this.cameraY;
        const alpha = Math.max(0, Math.min(0.42, (rp.life / rp.maxLife) * 0.6));
        ctx.save();
        ctx.strokeStyle = `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(rpx, rpy, rp.rx, rp.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (this.currentStage === 3) {
      const bgNightImg = this.sprites.get('bg_pokhara_night.png');
      const ps = this.policeSpecial;
      if (ps?.isStage3Upper) {
        // Continuous vertical stack during Stage 3 upper-floor Police Special:
        // Upper Floor (savedCamY, up to -3*viewH) -> Tiled Building Shaft -> Street (0)
        const upperBaseY = ps.savedCamY ?? -this.viewH;
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, this.viewW, this.viewH);

        // Tile Ciya Cafe building/elevator-shaft exterior seamlessly across the full vertical scroll distance
        const floorBandH = 180;
        const shaftTopY = upperBaseY + this.viewH - this.cameraY;
        const shaftBotY = -this.cameraY;
        if (shaftBotY > 0 && shaftTopY < this.viewH) {
          ctx.save();
          const bGrad = ctx.createLinearGradient(0, 0, this.viewW, 0);
          bGrad.addColorStop(0, '#0f172a');
          bGrad.addColorStop(0.18, '#1e293b');
          bGrad.addColorStop(0.5, '#292238');
          bGrad.addColorStop(0.82, '#1e293b');
          bGrad.addColorStop(1, '#0f172a');
          ctx.fillStyle = bGrad;
          const yStart = Math.max(0, shaftTopY);
          const yEnd = Math.min(this.viewH, shaftBotY);
          ctx.fillRect(0, yStart, this.viewW, yEnd - yStart);

          // Vertical steel shaft columns
          ctx.fillStyle = '#334155';
          ctx.fillRect(this.viewW * 0.22 - 8, yStart, 10, yEnd - yStart);
          ctx.fillRect(this.viewW * 0.78 - 2, yStart, 10, yEnd - yStart);

          // Repeating building floor bands, warm lit windows & passing floor markers
          const firstWorldY = Math.floor((this.cameraY + yStart) / floorBandH) * floorBandH;
          for (let wy = firstWorldY; wy <= this.cameraY + yEnd; wy += floorBandH) {
            if (wy >= 0 || wy < upperBaseY) continue;
            const sy = wy - this.cameraY;
            ctx.fillStyle = '#475569';
            ctx.fillRect(0, sy, this.viewW, 8);
            ctx.fillStyle = '#ca8a04';
            ctx.fillRect(this.viewW * 0.22, sy + 2, this.viewW * 0.56, 3);
            for (let wx = this.viewW * 0.26; wx < this.viewW * 0.72; wx += 96) {
              ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
              ctx.fillRect(wx, sy + 24, 52, 84);
              ctx.strokeStyle = '#64748b';
              ctx.lineWidth = 2;
              ctx.strokeRect(wx, sy + 24, 52, 84);
            }
            const floorIdx = Math.max(1, Math.min(10, Math.round((Math.abs(wy) / Math.max(1, this.viewH * 10)) * 10)));
            ctx.fillStyle = 'rgba(250, 204, 21, 0.65)';
            ctx.font = 'bold 11px "Press Start 2P", monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`${String(floorIdx).padStart(2, '0')}F`, this.viewW * 0.14, sy + 24);
          }
          ctx.restore();
        }

        const upperOffsetY = upperBaseY - this.cameraY;
        if (upperOffsetY < this.viewH && upperOffsetY + this.viewH > 0) {
          ctx.save();
          ctx.translate(0, upperOffsetY);
          if (ps.savedStage3Phase === 'rooftop') {
            renderStage3Rooftop(
              ctx,
              this.cameraX,
              this.elapsed,
              this.viewW,
              this.viewH,
              this.laneTop,
              this.laneBottom,
              bgNightImg
            );
          } else {
            renderStage3Elevator(
              ctx,
              this.elapsed,
              this.viewW,
              this.viewH,
              this.laneTop,
              this.laneBottom,
              this.stage3Elevator.floor,
              this.stage3Elevator.rideDist,
              0,
              false,
              bgNightImg,
              0,
              false,
              { mahanayak: this.sprites.get('mahanayak/mahanayak_01.png'), vickey: this.sprites.get('vickey_01.png') }
            );
          }
          ctx.restore();
        }

        const streetOffsetY = -this.cameraY;
        if (streetOffsetY < this.viewH && streetOffsetY + this.viewH > 0) {
          const streetExitCamX = Math.max(0, 1460 - this.viewW);
          const savedCamY = ps.savedCamY ?? -this.viewH;
          const vertSpeed = Math.max(2200, Math.round(this.viewH * 3.2));
          const dropDur = Math.max(0.55, Math.abs(savedCamY) / vertSpeed);
          const panLeftDur = Math.max(1.0, Math.abs(streetExitCamX - ps.leftCamX) / 1400);
          const tClimbStart = dropDur + panLeftDur + 1.2 + 4.85 + panLeftDur;
          const streetCamX = ps.timer < dropDur || ps.timer >= tClimbStart ? streetExitCamX : this.cameraX;
          ctx.save();
          ctx.translate(0, streetOffsetY);
          renderKathmanduStage(
            ctx,
            streetCamX,
            this.elapsed,
            this.viewW,
            this.viewH,
            this.laneTop,
            3,
            0,
            -1,
            0,
            false,
            1,
            this.mountains123?.canvas,
            this.renderUrbanRoad
          );
          renderStage3StreetBuilding(
            ctx,
            streetCamX,
            this.elapsed,
            this.viewW,
            this.viewH,
            this.laneTop,
            this.laneBottom,
            ps.timer >= 0.4 && ps.timer < 1.3 ? 1 : 0,
            false
          );
          ctx.restore();
        }
      } else {
        const activePhase = this.stage3Phase;
        const activeFloor = this.stage3Elevator.floor;
        const activeRide = this.stage3Elevator.rideDist;

        if (activePhase === 'street') {
          renderKathmanduStage(
            ctx,
            this.cameraX,
            this.elapsed,
            this.viewW,
            this.viewH,
            this.laneTop,
            3,
            0,
            -1,
            0,
            false,
            1,
            this.mountains123?.canvas,
            this.renderUrbanRoad
          );
          renderStage3StreetBuilding(
            ctx,
            this.cameraX,
            this.elapsed,
            this.viewW,
            this.viewH,
            this.laneTop,
            this.laneBottom,
            this.stage3Elevator.doorOpen,
            Boolean(this.waves[0]?.cleared && this.waves[1]?.cleared) && this.stage3Elevator.mode === 'none'
          );
          this.drawLakeshoreWater();
        } else if (activePhase === 'elevator') {
          renderStage3Elevator(
            ctx,
            this.elapsed,
            this.viewW,
            this.viewH,
            this.laneTop,
            this.laneBottom,
            activeFloor,
            activeRide,
            this.stage3Elevator.doorOpen,
            this.stage3Elevator.mode === 'riding',
            bgNightImg,
            this.stage3Elevator.rooftopReveal,
            this.stage3Elevator.mode === 'arrived' && this.stage3Elevator.doorOpen >= 0.85,
            { mahanayak: this.sprites.get('mahanayak/mahanayak_01.png'), vickey: this.sprites.get('vickey_01.png') },
            this.elevViewAscent,
            this.sprites.get('bg_pokhara_elevator_tall.jpg')
          );
        } else {
          renderStage3Rooftop(
            ctx,
            this.cameraX,
            this.elapsed,
            this.viewW,
            this.viewH,
            this.laneTop,
            this.laneBottom,
            bgNightImg
          );
        }
      }
    } else {
      if (this.currentStage === 1) {
        // Stage 1 bystanders face the player and get excited on knockdowns nearby
        setStageFocusX(this.player.x);
        for (const en of this.enemies) {
          const falling = en.state === 'falling';
          if (falling && !this.crowdKnockdowns.has(en)) pulseStageCrowd(en.x, this.elapsed);
          if (falling) this.crowdKnockdowns.add(en);
          else this.crowdKnockdowns.delete(en);
        }
      }
      const stage2Boss = this.currentStage === 2 ? this.enemies.find((e) => e.type === 'vickey' && e.hp > 0) : undefined;
      const colonelShout =
        Boolean(stage2Boss) &&
        !this.bossCutscene &&
        !this.policeSpecial &&
        this.tankState.fireTimer <= 1.0 &&
        this.tankState.fireTimer > 0;
      setSkyAvoidRects(this.currentStage === 1 ? this.kpSkyRects : []);
      renderKathmanduStage(
        ctx,
        this.cameraX,
        this.elapsed,
        this.viewW,
        this.viewH,
        this.laneTop,
        this.currentStage,
        this.tankState.muzzleFlash,
        this.tankState.facing,
        this.tankState.smokeTimer,
        colonelShout,
        this.currentStage === 2 ? 2 : 0,
        this.mountains123?.canvas,
        this.renderUrbanRoad,
        this.currentStage === 1 ? this.drawKingPakodaBackdrop : null
      );
      this.weather.drawBackgroundWeather(ctx);
      this.drawPokharaPuddles();
      if (this.currentStage === 2) this.drawLakeshoreWater();
    }

    if (this.currentStage !== 5 && (this.currentStage !== 3 || this.stage3Phase === 'street') && !this.epilogueTimer && this.foliage3d.canvas.width > 0 && this.foliage3d.canvas.height > 0) {
      this.foliage3d.drawLayer(ctx, this.cameraX);
      this.foliage3d.drawLeaves2D(ctx, this.cameraX); // Stage 1: pooled falling leaves from the billboard trees
    }
    if (this.currentStage !== 3 && !this.epilogueTimer) {
      this.drawStreetTrash();
    }

    // MAXIMUM tier (individually toggleable): sun-driven soft long shadows + GI grade below
    const shadowSun = isMaxFeatureOn('softShadows') ? this.getSunScreenPos() : null;
    const giSun = isMaxFeatureOn('globalIllumination') ? this.getSunScreenPos() : null;
    {
      const m0 = ctx.getTransform();
      setDynamicShadowLight(shadowSun ? { deviceX: shadowSun.x * m0.a + m0.e, viewWDevice: this.viewW * m0.a } : null);
    }

    // Apply vertical camera tracking:
    // - Stage 3 upper-floor Police Special anchors upper-floor entities to their Rooftop/Elevator world layer
    // - Stage 4 tracks sloped world Y via -this.cameraY
    ctx.save();
    if (this.currentStage === 3 && this.policeSpecial?.isStage3Upper) {
      const upperBaseY = this.policeSpecial.savedCamY ?? -this.viewH;
      const upperOffsetY = upperBaseY - this.cameraY;
      if (upperOffsetY !== 0) {
        ctx.translate(0, upperOffsetY);
      }
    } else if (this.cameraY !== 0) {
      ctx.translate(0, -this.cameraY);
    }

    // Permanent special-attack craters: road decal layer, under blood / shadows / fighters
    this.drawGroundDecals();
    if (this.wildlife.active) this.wildlife.drawGround(ctx);
    if (this.currentStage === 4) {
      this.fish.drawGround(ctx);
      this.creatures.drawGround(ctx);
    }
    this.drawNewsHeliGroundShadow();
    if (this.currentStage === 1 || this.currentStage === 2 || (this.currentStage === 3 && this.stage3Phase === 'street')) this.foliage3d.drawTreeContactShadows(ctx, this.cameraX);

    this.drawCaveBossPools();

    // ground blood: splats spill, creep and wash away in the rain (one drawImage each)
    this.bloodFx.draw(ctx, this.cameraX, this.viewW);

    this.drawSpecialGibs(true); // road layer: splat decals + settled gibs

    // Organic meat & bone gibs (no blocky rectangles)
    for (const g of this.gore) {
      const gx = g.x - this.cameraX;
      if (gx < -60 || gx > this.viewW + 60) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, g.life / 0.6));
      ctx.translate(gx, g.y);
      ctx.rotate(g.rot);

      // Irregular organic meat chunk
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, g.w * 0.65, g.h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Darker meat muscle highlight
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(-g.w * 0.15, g.h * 0.08, g.w * 0.35, g.h * 0.25, 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Small white bone tip on larger chunks
      if (g.w > 10) {
        ctx.fillStyle = '#fef2f2';
        ctx.beginPath();
        ctx.arc(g.w * 0.45, -g.h * 0.1, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Depth-sorted render list (items + player + enemies)
    const drawables: Array<{ z: number; draw: () => void }> = [];

    for (const item of this.items) {
      drawables.push({ z: item.z, draw: () => this.drawItem(item) });
    }
    for (const brk of this.breakables) {
      drawables.push({ z: brk.z, draw: () => this.drawBreakable(brk) });
    }
    for (const sb of this.snowBursts) drawables.push({ z: sb.z, draw: () => this.drawSnowBurst(sb) });
    if (this.player.lives > 0) {
      drawables.push({ z: this.player.z, draw: () => this.drawPlayer(this.player, this.selectedFighter, false, 'P1', '#facc15') });
    }
    const slotColors = ['#38bdf8', '#22c55e', '#f472b6'];
    this.extraPlayers.forEach((slot, idx) => {
      if (slot.player.lives > 0) {
        const col = slotColors[idx % slotColors.length];
        drawables.push({ z: slot.player.z, draw: () => this.drawPlayer(slot.player, slot.fighter, true, slot.label, col) });
      }
    });
    for (const body of this.corpses) {
      if (body.x < this.cameraX - 260 || body.x > this.cameraX + this.viewW + 260) continue;
      drawables.push({ z: body.z - 0.5, draw: () => this.drawEnemy(body) }); // living fighters at the same depth stand in front
    }
    for (const en of this.enemies) {
      drawables.push({ z: en.z, draw: () => this.drawEnemy(en) });
    }
    if (this.buckshot.length > 0 || this.gunFlashes.length > 0) {
      const zTop = Math.max(0, ...this.buckshot.map((b) => b.z), ...this.gunFlashes.map((g) => g.z)) + 1;
      drawables.push({ z: zTop, draw: () => this.drawBuckshot() });
    }
    for (const ch of this.chickens) {
      if (ch.x < this.cameraX - 120 || ch.x > this.cameraX + this.viewW + 120) continue;
      drawables.push({ z: ch.z, draw: () => this.drawChicken(ch) });
    }
    if (this.birds.active) drawables.push(...this.birds.drawables(this.ctx));
    if (this.stampede.active) drawables.push(...this.stampede.drawables(this.ctx));
    if (this.boa.active) drawables.push(...this.boa.drawables(this.ctx));
    if (this.bossCrocs.active) drawables.push(...this.bossCrocs.drawables(this.ctx));
    if (this.pets.active) {
      this.pets.setContext(this.ctx);
      drawables.push(...this.pets.drawables());
    }
    if (this.bearCages.active) {
      this.bearCages.setContext(this.ctx);
      drawables.push(...this.bearCages.drawables());
    }
    if (this.wildlife.active) {
      this.wildlife.setContext(this.ctx);
      drawables.push(...this.wildlife.drawables());
    }
    if (this.currentStage === 4) drawables.push(...this.stalker.drawables(this.ctx));
    this.pushMachineDrawables(drawables);
    if (this.currentStage === 5) this.pushPoliceDrawables(drawables);
    if (this.cutsceneActor) {
      const actor = this.cutsceneActor;
      drawables.push({ z: actor.z, draw: () => this.drawEnemy(actor) });
    }
    if (this.caveExtraction) {
      const ce = this.caveExtraction;
      ce.bodies.forEach((b, bi) => {
        if (b.gone || (bi === ce.idx && (ce.phase === 'lift' || ce.phase === 'flash'))) return;
        drawables.push({ z: b.en.z - 0.5, draw: () => this.drawEnemy(b.en) });
      });
    }
    for (const ball of this.soccerBalls) {
      drawables.push({ z: ball.z + 2, draw: () => this.drawSoccerBall(ball) });
    }
    const rhinoFrames =
      this.currentStage === 4
        ? [1, 2, 3, 4, 5, 6]
            .map((n) => this.sprites.get(`chitwan/rhino_0${n}.png`))
            .filter((im): im is HTMLImageElement => Boolean(im))
        : undefined;
    const rhinoWalkFrames =
      this.currentStage === 4
        ? [1, 2, 3, 4, 5, 6]
            .map((n) => this.sprites.get(`chitwan/rhino_walk_0${n}.png`))
            .filter((im): im is HTMLImageElement => Boolean(im))
        : undefined;
    for (const r of this.rhinos) {
      drawables.push({
        z: r.z,
        draw: () =>
          drawChitwanRhino(
            ctx,
            r,
            this.cameraX,
            this.elapsed,
            this.getDepthScale(r.z),
            this.sprites.get('props/rhino.png'),
            rhinoFrames,
            rhinoWalkFrames
          ),
      });
    }
    const crocFrames = [1, 2, 3, 4, 5, 6, 7, 8]
      .map((n) => this.sprites.get(`chitwan/croc_0${n}.png`))
      .filter((im): im is HTMLImageElement => Boolean(im));
    if (this.wildCrocs.active) drawables.push(...this.wildCrocs.drawables(this.ctx));
    for (const c of this.wildCrocs.failed ? this.riverCrocs : []) {
      drawables.push({
        z: c.z,
        draw: () =>
          drawChitwanCroc(
            ctx,
            c,
            this.cameraX,
            this.elapsed,
            this.getDepthScale(c.z),
            this.sprites.get('props/crocodile.png'),
            crocFrames
          ),
      });
      if (c.name) {
        drawables.push({ z: c.z + 0.5, draw: () => this.drawPetCrocTag(c) });
      }
    }

    if (this.currentStage === 1 && this.ktmHazard.phase === 'driving') {
      drawables.push({ z: this.ktmHazard.z, draw: () => this.drawKtmHazardVehicle() });
    }

    if (this.policeSpecial?.isStage4Final) {
      drawables.push({
        z: this.policeSpecial.truckZ,
        draw: () => this.drawPoliceTruckSprite(),
      });
    }

    this.drawCrystalDragon('back');
    if (this.currentStage === 5 && this.stage5CavePhase === 'outdoor' && !this.bossCutscene && !this.policeSpecial) this.finaleChants.draw(this.ctx, this.cameraX, this.laneTop);
    drawables.sort((a, b) => a.z - b.z);
    drawables.forEach((d) => d.draw());
    this.drawGunnerSmoke();
    this.drawChickenFeathers();
    this.drawHazardParticles();
    this.drawCaveDuoFx();

    if (this.bossOutroPos || this.bossTransform || this.bossDeadAlienPos) {
      this.drawBossAlienTransform();
    }

    if (this.policeSpecial) {
      this.drawPoliceSpecial(this.policeSpecial.isStage4Final);
    }
    this.drawBlastFx();

    // Water splash droplets in Chitwan River
    for (const sp of this.waterSplashes) {
      const sx = sp.x - this.cameraX;
      const alpha = Math.max(0, Math.min(1, sp.life / sp.maxLife));
      ctx.fillStyle = `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sp.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mortal Kombat-style Blood droplets & splatter
    if (this.blood.length) {
      const a0 = ctx.globalAlpha;
      for (const b of this.blood) {
        if (b.settled) continue; // landed drops become part of the splat decal
        const bx = b.x - this.cameraX;
        if (bx < -20 || bx > this.viewW + 20) continue;
        ctx.globalAlpha = a0 * Math.max(0, Math.min(1, b.life / 0.35));
        ctx.fillStyle = b.color;
        ctx.beginPath();
        // stretched along the direction of flight, like the pack's droplets
        const sp = Math.hypot(b.vx, b.vy);
        const k = Math.min(2.4, 1 + sp / 380);
        ctx.ellipse(bx, b.y, b.size * k, b.size * 0.72, Math.atan2(b.vy, b.vx), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = a0;
    }

    this.drawSpecialGibs(false); // airborne bazooka / airstrike debris

    // Organic meat & bone gibs (no blocky rectangles)
    for (const g of this.gore) {
      const gx = g.x - this.cameraX;
      if (gx < -60 || gx > this.viewW + 60) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, g.life / 0.6));
      ctx.translate(gx, g.y);
      ctx.rotate(g.rot);

      // Irregular organic meat chunk
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, g.w * 0.65, g.h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Darker meat muscle highlight
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(-g.w * 0.15, g.h * 0.08, g.w * 0.35, g.h * 0.25, 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Small white bone tip on larger chunks
      if (g.w > 10) {
        ctx.fillStyle = '#fef2f2';
        ctx.beginPath();
        ctx.arc(g.w * 0.45, -g.h * 0.1, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Hit flash (BloodyRoarSudeshans 10-spike impact flash) + floating impact text
    for (const sp of this.sparks) {
      const sx = sp.x - this.cameraX;
      const sy = sp.y + 18;
      const alpha = Math.max(0, sp.life / sp.maxLife);
      const spikes = 10;
      // star flash toned down 65% (the impact words keep their full size)
      const outerR = Math.max(24, sp.size * 1.8) * (1.25 - alpha * 0.25) * 0.35;
      const innerR = outerR * 0.32;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(sp.maxLife * 7.3);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let k = 0; k < spikes * 2; k++) {
        const r = k % 2 === 0 ? outerR : innerR;
        const a = (k * Math.PI) / spikes;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 16px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 4;
      ctx.strokeText(sp.text || '', sx, sp.y);
      ctx.fillStyle = sp.color;
      ctx.fillText(sp.text || '', sx, sp.y);
      ctx.restore();
    }

    ctx.restore();
    if (this.currentStage === 5 && this.cameraX < STAGE5_ZONE2_START) {
      // Zone 1 Himalayan Blizzard wind streaks
      ctx.save();
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.36)';
      ctx.lineWidth = 2;
      for (let bi = 0; bi < 26; bi++) {
        const bx = ((bi * 97 - this.elapsed * 520) % (this.viewW + 120) + (this.viewW + 120)) % (this.viewW + 120) - 60;
        const by = ((bi * 61 + this.elapsed * 210) % this.viewH);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - 24, by + 12);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (isMaxFeatureOn('cloudShadows') && !this.epilogueTimer && !(this.currentStage === 3 && this.stage3Phase === 'elevator')) this.drawCloudShadows();
    if (giSun) this.drawGlobalIlluminationGrade();
    // The Stage 3 elevator is indoors: no rain / snow / lightning falls inside the cab (rooftop keeps its weather)
    if (!(this.currentStage === 3 && this.stage3Phase === 'elevator')) this.weather.drawForegroundWeather(ctx);
    this.drawForegroundNewsHelicopter();
    this.drawUfoAbduction();
    this.drawCaveExtraction();
    if (this.currentStage === 1 || this.currentStage === 2 || (this.currentStage === 3 && this.stage3Phase === 'street')) {
      renderForegroundStreetLamps(ctx, this.cameraX, this.elapsed, this.viewW, this.viewH, this.currentStage === 3 ? 2 : this.currentStage);
    }

    ctx.restore();
    if (koCam || this.koCelebrate) this.drawFinalKoFrame(koCam ?? { zoom: 1, x0: 0, y0: 0, amount: 0 });
    this.drawArcadeHud();
    this.drawKtmHazardWarning();
    if (this.dragon || this.dragonShards.length) this.drawCrystalDragonOverlay();
  }

  private drawForegroundNewsHelicopter(): void {
    if (this.currentStage === 2) {
      this.drawStage2TankTargeting();
      return;
    }
    if (this.currentStage !== 1) return;
    if (!heliModelFailed() && this.drawNewsHeli3D()) return;
    this.drawLegacyNewsHelicopter();
  }

  /** 2D fallback chopper (no WebGL / model failed). */
  private drawLegacyNewsHelicopter(): void {
    const boss = this.enemies.find((e) => e.type === 'vickey');
    const targetPos = boss ?? this.bossTransform ?? this.bossDeadAlienPos ?? this.ufoAbduction ?? this.bossOutroPos;
    if (!targetPos) return;

    const ctx = this.ctx;
    const t = this.elapsed;
    const compact = this.isMobilePortrait;
    const targetX = targetPos.x - this.cameraX;
    const targetY = targetPos.z;

    const ua = this.ufoAbduction;
    // Helicopter hovers in world space above the boss arena (or locks to crash trajectory when bumped by UFO)
    const arenaCamX = this.policeSpecial ? this.policeSpecial.savedCamX : this.cameraX;
    const arenaLocalTargetX = targetPos.x - arenaCamX;
    const clampedLocalX = Math.max(
      105,
      Math.min(this.viewW - 105, arenaLocalTargetX + Math.sin(t * 1.15) * (compact ? 42 : 70))
    );
    let hx = ua ? ua.heliX : arenaCamX + clampedLocalX - this.cameraX;
    let hy = ua ? ua.heliY : (compact ? 215 : 138) + Math.sin(t * 2.8) * 9;
    const dir: 1 | -1 = targetX >= hx ? 1 : -1;

    // If UFO has bumped the helicopter (t >= 1.0s), animate tail fire, spin, drop behind mountain, and blast!
    const mountainRidgeY = this.laneTop - 105;
    if (ua && ua.timer >= 1.0) {
      const crashT = ua.timer - 1.0;
      const crashDur = 1.95;
      const crashP = Math.min(1, crashT / crashDur);
      const crashX = ua.heliX - crashP * 115;

      // Mountain blast at 2.85s .. 3.85s
      if (ua.timer >= 2.85 && ua.timer < 3.9) {
        const bp = (ua.timer - 2.85) / 1.05;
        const bx = ua.heliX - 115;
        const by = mountainRidgeY + 6;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.viewW, mountainRidgeY + 12);
        ctx.clip();

        // Fireball & smoke plume rising from behind mountain
        const fireR = (28 + Math.sin(bp * Math.PI) * 54) * (1 - bp * 0.25);
        const fireGrad = ctx.createRadialGradient(bx, by - bp * 26, 4, bx, by - bp * 26, fireR);
        fireGrad.addColorStop(0, `rgba(254, 240, 138, ${(1 - bp) * 0.95})`);
        fireGrad.addColorStop(0.45, `rgba(249, 115, 22, ${(1 - bp) * 0.85})`);
        fireGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = fireGrad;
        ctx.beginPath();
        ctx.arc(bx, by - bp * 26, fireR, 0, Math.PI * 2);
        ctx.fill();

        // Expanding dark blast smoke behind ridge
        ctx.fillStyle = `rgba(30, 41, 59, ${(1 - bp) * 0.75})`;
        ctx.beginPath();
        ctx.arc(bx - 16, by - 22 - bp * 48, 22 + bp * 28, 0, Math.PI * 2);
        ctx.arc(bx + 18, by - 18 - bp * 42, 18 + bp * 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (crashT >= crashDur) return;

      const crashY = ua.heliY + crashP * crashP * (mountainRidgeY + 65 - ua.heliY);
      const spinAngle = crashP * Math.PI * 3.8;
      const crashScale = (compact ? 1.2 : 1.5) * (1 - crashP * 0.45);

      ctx.save();
      // Clip at mountain ridge so helicopter visibly drops behind the mountain
      ctx.beginPath();
      ctx.rect(0, 0, this.viewW, mountainRidgeY + 10);
      ctx.clip();

      ctx.translate(crashX, crashY);
      ctx.rotate(spinAngle);
      ctx.scale(dir * crashScale, crashScale);

      // Tail fire & dark smoke trail
      for (let f = 0; f < 4; f++) {
        ctx.fillStyle = f % 2 === 0 ? 'rgba(249, 115, 22, 0.85)' : 'rgba(250, 204, 21, 0.85)';
        ctx.beginPath();
        ctx.arc(-50 - f * 8, -4 + Math.sin(t * 30 + f) * 4, 7 - f * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
      ctx.beginPath();
      ctx.arc(-68, -8, 11, 0, Math.PI * 2);
      ctx.fill();

      // Simplified spinning fuselage during crash
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(-52, -3, 32, 6);
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = this.newsChannel.color;
      ctx.fillRect(-24, 2, 38, 4.5);
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.ellipse(14, -2, 11, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (hx < -180 || hx > this.viewW + 180) return;

    ctx.save();

    // 1. Spotlight beam following the boss on the ground (off once UFO arrives)
    if (!ua) {
    const noseX = hx + dir * 20;
    const noseY = hy + 16;
    const beamGrad = ctx.createLinearGradient(noseX, noseY, targetX, targetY);
    beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.38)');
    beamGrad.addColorStop(0.65, 'rgba(253, 224, 71, 0.16)');
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0.04)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(noseX - 6, noseY);
    ctx.lineTo(noseX + 6, noseY);
    ctx.lineTo(targetX + 86, targetY);
    ctx.lineTo(targetX - 86, targetY);
    ctx.closePath();
    ctx.fill();

    // Glowing spotlight pool on the ground around the boss
    const poolGrad = ctx.createRadialGradient(targetX, targetY, 8, targetX, targetY, 92);
    poolGrad.addColorStop(0, 'rgba(254, 249, 195, 0.34)');
    poolGrad.addColorStop(0.65, 'rgba(253, 224, 71, 0.16)');
    poolGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = poolGrad;
      ctx.beginPath();
      ctx.ellipse(targetX, targetY + 2, 92, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Detailed 3D Foreground News Helicopter (random real Nepali TV channel)
    ctx.save();
    ctx.translate(hx, hy);
    const heliScale = compact ? 1.2 : 1.5;
    ctx.scale(dir * heliScale, heliScale);

    // 3D Tail boom (cylindrical gradient) & swept tail fin
    const tailGrad = ctx.createLinearGradient(0, -4, 0, 4);
    tailGrad.addColorStop(0, '#ffffff');
    tailGrad.addColorStop(0.6, '#e2e8f0');
    tailGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(-20, -4.5);
    ctx.lineTo(-52, -2);
    ctx.lineTo(-52, 3);
    ctx.lineTo(-20, 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = this.newsChannel.color;
    ctx.beginPath();
    ctx.moveTo(-48, -2);
    ctx.lineTo(-58, -16);
    ctx.lineTo(-49, -16);
    ctx.lineTo(-42, -2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.lineWidth = 2;
    const tailR = 9 + Math.sin(t * 58) * 6;
    ctx.beginPath();
    ctx.moveTo(-51, -11 - tailR);
    ctx.lineTo(-51, -11 + tailR);
    ctx.stroke();

    // Top turbine engine cowling & exhaust pipe
    const engGrad = ctx.createLinearGradient(0, -17, 0, -9);
    engGrad.addColorStop(0, '#64748b');
    engGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = engGrad;
    ctx.beginPath();
    ctx.roundRect(-16, -16, 24, 7.5, 3);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-19, -14, 5, 4);

    // 3D Main Fuselage with cylindrical shading
    const bodyGrad = ctx.createLinearGradient(0, -13, 0, 13);
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.55, '#f1f5f9');
    bodyGrad.addColorStop(0.85, '#cbd5e1');
    bodyGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Side sliding door seam & accent channel stripe
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-14, -7, 13, 14);
    ctx.fillStyle = this.newsChannel.color;
    ctx.fillRect(-24, 2, 38, 4.5);

    // 3D Curved Cockpit Glass with pilot silhouette & sky glint
    const glassGrad = ctx.createLinearGradient(6, -9, 25, 6);
    glassGrad.addColorStop(0, '#7dd3fc');
    glassGrad.addColorStop(0.5, '#0284c7');
    glassGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.ellipse(14, -2, 12, 7.2, -0.08, 0, Math.PI * 2);
    ctx.fill();
    // Pilot head silhouette inside cockpit
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.beginPath();
    ctx.arc(12, -1, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // Glass specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.ellipse(16, -5.5, 5, 1.8, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Gimballed 3D Camera Pod & Spotlight Housing under nose
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(13, 12.5, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(13.5, 12.5, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(15.5, 12.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 3D Landing Skids with cross-tubes
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-19, 15);
    ctx.lineTo(20, 15);
    ctx.moveTo(-9, 10.5);
    ctx.lineTo(-11, 15);
    ctx.moveTo(8, 10.5);
    ctx.lineTo(10, 15);
    ctx.stroke();

    // Spinning 3D Main Rotor + Hub
    const rotorW = 40 + Math.sin(t * 54) * 24;
    ctx.fillStyle = '#334155';
    ctx.fillRect(-3, -20, 6, 5);
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-rotorW, -20);
    ctx.lineTo(rotorW, -20);
    ctx.stroke();

    // Blinking red strobe
    if (Math.floor(t * 6) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-53, -16, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Random Real Nepali News Channel Badge
    ctx.save();
    ctx.scale(dir, 1);
    ctx.font = 'bold 6.5px "Rajdhani", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.fillText(this.newsChannel.name, -6 * dir, -1.5);
    ctx.restore();

    ctx.restore();

    if (boss) this.drawNewsHeliBubble(hx, hy);

    ctx.restore();
  }

  private drawNewsHeliBubble(hx: number, hy: number): void {
    const ctx = this.ctx;
    const compact = this.isMobilePortrait;
    ctx.save();
    // 3. Random comic dialogue bubble next to the helicopter (only during live fight)
    if (!this.bossCutscene && !this.policeSpecial && this.newsHeliSpeech.showTimer > 0) {
      const msg = NEWS_HELI_LINES[this.newsHeliSpeech.lineIdx];
      ctx.font = compact ? 'bold 13px "Rajdhani", sans-serif' : 'bold 15px "Rajdhani", sans-serif';
      const textW = ctx.measureText(msg).width;
      const bw = Math.min(compact ? 240 : 280, Math.max(150, textW + 28));
      const bh = 36;
      // Place bubble to the left or right of the chopper without going offscreen
      const preferRight = hx < this.viewW * 0.55;
      const bx = preferRight
        ? Math.min(this.viewW - bw - 14, hx + 58)
        : Math.max(14, hx - bw - 58);
      const by = hy - 14;

      // Hard comic drop shadow
      ctx.fillStyle = '#000000';
      this.fillRoundedRect(ctx, bx + 4, by + 4, bw, bh, 10);

      // Bubble body
      ctx.fillStyle = '#fffbeb';
      this.fillRoundedRect(ctx, bx, by, bw, bh, 10);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#000000';
      this.strokeRoundedRect(ctx, bx, by, bw, bh, 10);

      // Tail pointing to helicopter
      ctx.beginPath();
      if (preferRight) {
        ctx.moveTo(bx + 2, by + 12);
        ctx.lineTo(bx - 16, hy + 2);
        ctx.lineTo(bx + 2, by + 24);
      } else {
        ctx.moveTo(bx + bw - 2, by + 12);
        ctx.lineTo(bx + bw + 16, hy + 2);
        ctx.lineTo(bx + bw - 2, by + 24);
      }
      ctx.closePath();
      ctx.fillStyle = '#fffbeb';
      ctx.fill();
      ctx.stroke();

      // Cover tail seam
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(preferRight ? bx - 1 : bx + bw - 3, by + 13, 4, 10);

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(msg, bx + bw / 2, by + 23);
    }

    ctx.restore();
  }

  // ===================== Stage 1 boss: live 3D "Nepal News" helicopter =====================

  private newsHeli = {
    x: 0, alt: 330, z: -60, vx: 0, vz: 0, speed: 0, yaw: 0, pitch: 0, roll: 0, yawRate: 0, pt: 0, init: false,
    aimX: 0, aimY: 0, aimInit: false, flash: 0, impacted: false, exploded: false,
    crash: null as null | { sx0: number; sy0: number; L0: number; z0: number; yaw0: number },
    last: null as null | { sx: number; sy: number; L: number; z: number; groundY: number; engineX: number; engineY: number; chinX: number; chinY: number; visible: boolean },
    expl: null as null | { x: number; y: number; t: number },
  };
  private heliFx: Array<{ x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; fire: boolean; masked: boolean }> = [];
  private heliMaskCanvas: HTMLCanvasElement | null = null;
  private static readonly HELI_PALACE_Z = -180;

  private resetNewsHeli(): void {
    const h = this.newsHeli;
    h.init = false;
    h.aimInit = false;
    h.crash = null;
    h.expl = null;
    h.impacted = false;
    h.exploded = false;
    h.flash = 0;
    h.last = null;
    this.heliFx = [];
  }

  private newsHeliTarget(): { x: number; z: number } | null {
    const boss = this.enemies.find((e) => e.type === 'vickey');
    return boss ?? this.bossTransform ?? this.bossDeadAlienPos ?? this.ufoAbduction ?? this.bossOutroPos ?? null;
  }

  /** world (x, altitude, depth z: -160 far .. +40 near) -> screen centre, length and the ground line under it */
  private newsHeliScreen(x: number, alt: number, z: number): { sx: number; sy: number; L: number; groundY: number } {
    const s = 1 + z / 520;
    const groundY = this.laneTop + 90 + z * 0.5;
    return {
      sx: this.viewW / 2 + (x - this.cameraX - this.viewW / 2) * s,
      sy: groundY - alt * s,
      L: (this.isMobilePortrait ? 175 : 235) * s,
      groundY,
    };
  }

  private updateNewsHeli(dt: number): void {
    const h = this.newsHeli;
    if (this.currentStage !== 1 || !this.newsHeliTarget()) {
      if (h.init) this.resetNewsHeli();
      return;
    }
    if (h.flash > 0) h.flash = Math.max(0, h.flash - dt * 3);
    const tgt = this.newsHeliTarget()!;
    const tx = tgt.x - this.cameraX;
    const ty = tgt.z;
    if (!h.aimInit) {
      h.aimX = tx;
      h.aimY = ty;
      h.aimInit = true;
    }
    const kA = 1 - Math.pow(1 - 0.16, Math.max(0, dt) * 60); // 0.16 gimbal lerp per 60 Hz frame
    h.aimX += (tx - h.aimX) * kA;
    h.aimY += (ty - h.aimY) * kA;
    const ua = this.ufoAbduction;
    if (!ua) {
      // ---- free figure-eight patrol over the arena sky (never locked to the boss) ----
      h.pt += dt;
      const arenaCamX = this.policeSpecial ? this.policeSpecial.savedCamX : this.cameraX;
      const w = 0.3;
      const tx = arenaCamX + this.viewW * 0.5 + Math.sin(w * h.pt) * this.viewW * 0.32;
      const tz = -60 + Math.sin(2 * w * h.pt) * 100;
      const talt = 330 + Math.sin(0.9 * h.pt) * 32;
      if (!h.init) {
        h.x = tx;
        h.z = tz;
        h.alt = talt;
        h.init = true;
        h.yaw = 0;
      }
      const nvx = dt > 0 ? (tx - h.x) / dt : 0;
      const nvz = dt > 0 ? (tz - h.z) / dt : 0;
      h.x = tx;
      h.z = tz;
      h.alt = talt;
      const speed = Math.hypot(nvx, nvz);
      const accel = dt > 0 ? (speed - h.speed) / dt : 0;
      h.vx = nvx;
      h.vz = nvz;
      h.speed = speed;
      if (speed > 8) {
        let d = Math.atan2(nvz, nvx) - h.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const step = Math.max(-1.8 * dt, Math.min(1.8 * dt, d * Math.min(1, dt * 3)));
        h.yaw = Math.atan2(Math.sin(h.yaw + step), Math.cos(h.yaw + step));
        const rate = dt > 0 ? step / dt : 0;
        h.yawRate += (rate - h.yawRate) * Math.min(1, dt * 4);
      }
      const maxRoll = (24 * Math.PI) / 180;
      h.roll += (Math.max(-maxRoll, Math.min(maxRoll, (speed * h.yawRate) / 260)) - h.roll) * Math.min(1, dt * 3);
      const wantPitch = -Math.max(-0.2, Math.min(0.2, accel / 260)) - Math.min(0.12, speed / 2600);
      h.pitch += (wantPitch - h.pitch) * Math.min(1, dt * 3);
      return;
    }
    // ---- UFO strike & crash (driven by the abduction timer) ----
    const t = ua.timer;
    if (t < 0.8) {
      h.roll *= Math.max(0, 1 - dt * 3);
      h.pitch += (0.06 - h.pitch) * Math.min(1, dt * 3); // flares to a hover, noticing the saucer
      return;
    }
    if (!h.impacted) {
      h.impacted = true;
      const s = this.newsHeliScreen(h.x, h.alt, h.z);
      h.crash = { sx0: s.sx, sy0: s.sy, L0: s.L, z0: h.z, yaw0: h.yaw };
      h.flash = 1;
      this.screenShake = Math.max(this.screenShake, 8);
      this.sound.playBigExplosion(0.55);
      this.spawnSpark(s.sx + this.cameraX, s.sy - 30, 'KRAKOOM!', '#fb923c');
    }
    const ct = t - 0.8;
    if (ct >= 2.1 && !h.exploded) {
      h.exploded = true;
      const pal = this.newsHeliCrashPoint();
      h.expl = { x: pal.x, y: pal.y, t: 0 };
      this.screenShake = Math.max(this.screenShake, 14);
      this.sound.playBigExplosion(1);
      this.sound.playKO();
    }
    if (h.expl) h.expl.t += dt;
    // smoke & flame from the engine while it falls
    const last = h.last;
    if (!h.exploded && last && last.visible) {
      const masked = this.newsHeliCrashZ(ct) < BeatEmUpEngine.HELI_PALACE_Z;
      for (let i = 0; i < 3; i++) {
        const fire = i === 0;
        this.heliFx.push({
          x: last.engineX + (Math.random() - 0.5) * 8,
          y: last.engineY + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 30 + 20,
          vy: fire ? -30 - Math.random() * 30 : -45 - Math.random() * 40,
          life: fire ? 0.35 : 1.1 + Math.random() * 0.6,
          max: fire ? 0.35 : 1.5,
          size: fire ? 7 + Math.random() * 5 : 8 + Math.random() * 6,
          fire,
          masked,
        });
      }
    }
    for (let i = this.heliFx.length - 1; i >= 0; i--) {
      const f = this.heliFx[i];
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.size += dt * (f.fire ? 6 : 22);
      if (f.life <= 0) this.heliFx.splice(i, 1);
    }
  }

  /** where the wreck ends up: behind the middle of the palace roof (screen px) */
  private newsHeliCrashPoint(): { x: number; y: number } {
    const pal = getPalaceLayer(this.cameraX, this.laneTop - 18, this.viewW);
    if (!pal) return { x: this.viewW * 0.45, y: this.laneTop - 120 };
    return { x: Math.max(80, Math.min(this.viewW - 80, pal.cx + 40)), y: pal.roofY };
  }

  private newsHeliCrashZ(ct: number): number {
    const c = this.newsHeli.crash;
    if (!c) return this.newsHeli.z;
    const u = Math.max(0, Math.min(1, (ct - 0.5) / 1.6));
    return c.z0 + (-320 - c.z0) * u;
  }

  /** Composite `draw` through an offscreen layer with the palace silhouette punched out (= behind the palace). */
  private drawBehindPalace(draw: (g: CanvasRenderingContext2D) => void): void {
    const main = this.ctx;
    const cw = main.canvas.width;
    const ch = main.canvas.height;
    let c = this.heliMaskCanvas;
    if (!c) c = this.heliMaskCanvas = document.createElement('canvas');
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.filter = 'none';
    g.clearRect(0, 0, cw, ch);
    g.setTransform(main.getTransform());
    draw(g);
    const pal = getPalaceLayer(this.cameraX, this.laneTop - 18, this.viewW);
    if (pal) {
      g.globalCompositeOperation = 'destination-out';
      g.drawImage(pal.img, pal.x, pal.y, pal.w, pal.h);
      g.globalCompositeOperation = 'source-over';
    }
    main.save();
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.drawImage(c, 0, 0);
    main.restore();
  }

  /** current pose + screen placement (patrol, hover or crash) */
  private newsHeliPlacement(): { sx: number; sy: number; L: number; z: number; groundY: number; yaw: number; pitch: number; roll: number; rotor: number; burn: number; visible: boolean } {
    const h = this.newsHeli;
    const ua = this.ufoAbduction;
    const bob = Math.sin(this.elapsed * 2.6) * 4;
    if (!ua || ua.timer < 0.8 || !h.crash) {
      const s = this.newsHeliScreen(h.x, h.alt, h.z);
      return { sx: s.sx, sy: s.sy + bob, L: s.L, z: h.z, groundY: s.groundY, yaw: h.yaw, pitch: h.pitch, roll: h.roll, rotor: 1, burn: 0, visible: true };
    }
    const c = h.crash;
    const ct = ua.timer - 0.8;
    if (ct >= 2.1) return { sx: 0, sy: 0, L: 0, z: -320, groundY: 0, yaw: 0, pitch: 0, roll: 0, rotor: 0, burn: 1, visible: false };
    const end = this.newsHeliCrashPoint();
    const lurch = Math.min(1, ct / 0.5);
    const u = Math.max(0, Math.min(1, (ct - 0.5) / 1.6));
    const ease = u * u;
    // yaw spin ramps to ~7.5 rad/s during the impact, then holds through the tailspin
    const spin = ct < 0.5 ? (7.5 * ct * ct) / (2 * 0.5) : 7.5 * 0.25 + 7.5 * (ct - 0.5);
    const sx = c.sx0 - 34 * lurch + (end.x - (c.sx0 - 34)) * ease + Math.sin(ct * 9) * 6 * (1 - u);
    const sy = c.sy0 + 14 * lurch - Math.sin(Math.min(1, u * 1.6) * Math.PI) * 70 + (end.y - c.sy0 - 14) * ease;
    const z = this.newsHeliCrashZ(ct);
    const s = 1 + z / 520;
    return {
      sx,
      sy,
      L: c.L0 * Math.max(0.42, s / (1 + c.z0 / 520)),
      z,
      groundY: this.laneTop + 90 + z * 0.5,
      yaw: c.yaw0 + spin,
      pitch: -0.785 * Math.min(1, Math.max(0, (ct - 0.3) / 1.0)),
      roll: Math.PI * 0.92 * Math.min(1, Math.max(0, (ct - 0.5) / 1.6)),
      rotor: 1 - 0.4 * u,
      burn: Math.min(1, ct / 1.8),
      visible: true,
    };
  }

  /** Ground layer: the chopper's projected shadow (spinning blades included) on the street below it. */
  private drawNewsHeliGroundShadow(): void {
    if (this.currentStage !== 1 || !this.newsHeli.init || !heliModelReady() || !this.newsHeliTarget()) return;
    const pl = this.newsHeliPlacement();
    if (!pl.visible) return;
    const behind = Math.max(0, Math.min(1, (pl.z + 150) / 60)); // fades as it recedes past the street
    if (behind <= 0.02) return;
    drawHeliGroundShadow(this.ctx, {
      x: pl.sx,
      groundY: pl.groundY,
      lengthPx: pl.L,
      altitudePx: pl.groundY - pl.sy,
      yaw: pl.yaw,
      pitch: pl.pitch,
      roll: pl.roll,
      time: this.realClock(),
      rotor: pl.rotor,
      alpha: behind,
    });
  }

  /** Foreground: gimbal spotlight on the boss, the 3D chopper, crash smoke / fire and the behind-palace blast. */
  private drawNewsHeli3D(): boolean {
    if (!heliModelReady()) {
      ensureHeliModel();
      return false;
    }
    const h = this.newsHeli;
    const target = this.newsHeliTarget();
    if (!target || !h.init) return true;
    const ctx = this.ctx;
    const ua = this.ufoAbduction;
    const pl = this.newsHeliPlacement();
    const prev = h.last;

    // 1. volumetric spotlight from the chin gimbal, aimed at the boss independently of the flight path
    const ct = ua ? ua.timer - 0.8 : -1;
    const lightOn = !ua || ct < 0 || (ct < 0.5 && Math.random() < 0.45);
    if (lightOn && prev && pl.visible) {
      const cx0 = prev.chinX;
      const cy0 = prev.chinY;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const dx = h.aimX - cx0;
      const dy = h.aimY - cy0;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const spread = 78;
      const g = ctx.createLinearGradient(cx0, cy0, h.aimX, h.aimY);
      g.addColorStop(0, 'rgba(255, 250, 220, 0.34)');
      g.addColorStop(0.6, 'rgba(253, 230, 138, 0.12)');
      g.addColorStop(1, 'rgba(253, 224, 71, 0.05)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx0 + nx * 3, cy0 + ny * 3);
      ctx.lineTo(cx0 - nx * 3, cy0 - ny * 3);
      ctx.lineTo(h.aimX - nx * spread, h.aimY - ny * spread * 0.3);
      ctx.lineTo(h.aimX + nx * spread, h.aimY + ny * spread * 0.3);
      ctx.closePath();
      ctx.fill();
      // inner hot core
      ctx.fillStyle = 'rgba(255, 252, 235, 0.08)';
      ctx.beginPath();
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(h.aimX - nx * spread * 0.45, h.aimY - ny * spread * 0.14);
      ctx.lineTo(h.aimX + nx * spread * 0.45, h.aimY + ny * spread * 0.14);
      ctx.closePath();
      ctx.fill();
      // light pool on the ground around the boss
      const pg = ctx.createRadialGradient(h.aimX, h.aimY, 6, h.aimX, h.aimY, 96);
      pg.addColorStop(0, 'rgba(255, 249, 210, 0.3)');
      pg.addColorStop(0.6, 'rgba(253, 224, 71, 0.12)');
      pg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(h.aimX, h.aimY + 2, 96, 27, 0, 0, Math.PI * 2);
      ctx.fill();
      // glowing searchlight lens
      const lg = ctx.createRadialGradient(cx0, cy0, 0, cx0, cy0, 14);
      lg.addColorStop(0, 'rgba(255,255,255,0.95)');
      lg.addColorStop(0.4, 'rgba(254, 240, 138, 0.6)');
      lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(cx0, cy0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. the chopper itself (behind the palace once it has receded past the palace layer)
    let res: HeliDrawResult | null = null;
    if (pl.visible && pl.sx > -pl.L * 1.2 && pl.sx < this.viewW + pl.L * 1.2) {
      const opts = {
        x: pl.sx, y: pl.sy, lengthPx: pl.L, viewW: this.viewW, viewH: this.viewH,
        yaw: pl.yaw, pitch: pl.pitch, roll: pl.roll, time: this.realClock(), rotor: pl.rotor, burn: pl.burn, flash: h.flash,
      };
      // depth crossfade around the palace layer: in front -> genuinely occluded by the palace silhouette
      const m = Math.max(0, Math.min(1, (BeatEmUpEngine.HELI_PALACE_Z + 30 - pl.z) / 60));
      if (m <= 0) res = drawHeli3D(ctx, opts);
      else if (m >= 1) this.drawBehindPalace((g) => { res = drawHeli3D(g, opts); });
      else {
        this.drawBehindPalace((g) => {
          res = drawHeli3D(g, opts);
        });
        ctx.save();
        ctx.globalAlpha = 1 - m;
        drawHeli3D(ctx, opts);
        ctx.restore();
      }
    }
    const r = res as HeliDrawResult | null;
    h.last = r && r.ok
      ? { sx: pl.sx, sy: pl.sy, L: pl.L, z: pl.z, groundY: pl.groundY, engineX: r.engineX, engineY: r.engineY, chinX: r.chinX, chinY: r.chinY, visible: true }
      : prev ? { ...prev, visible: pl.visible } : null;

    // 3. crash smoke & flames
    if (this.heliFx.length > 0) {
      const drawFx = (g: CanvasRenderingContext2D, masked: boolean) => {
        for (const f of this.heliFx) {
          if (f.masked !== masked) continue;
          const a = Math.max(0, f.life / f.max);
          if (f.fire) {
            const fg = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.size);
            fg.addColorStop(0, `rgba(255, 245, 200, ${(0.95 * a).toFixed(3)})`);
            fg.addColorStop(0.5, `rgba(249, 115, 22, ${(0.8 * a).toFixed(3)})`);
            fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
            g.fillStyle = fg;
          } else {
            g.fillStyle = `rgba(24, 24, 27, ${(0.55 * a).toFixed(3)})`;
          }
          g.beginPath();
          g.arc(f.x, f.y, f.size, 0, Math.PI * 2);
          g.fill();
        }
      };
      drawFx(ctx, false);
      if (this.heliFx.some((f) => f.masked)) this.drawBehindPalace((g) => drawFx(g, true));
    }

    // 4. impact flash at the strike point
    if (ua && ct >= 0 && ct < 0.5 && h.crash) {
      const k = 1 - ct / 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fx = h.crash.sx0;
      const fy = h.crash.sy0;
      const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, 150 * (0.6 + 0.4 * (1 - k)));
      fg.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * k).toFixed(3)})`);
      fg.addColorStop(0.35, `rgba(253, 186, 116, ${(0.7 * k).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(fx - 160, fy - 160, 320, 320);
      ctx.restore();
    }

    // 5. massive behind-palace explosion
    if (h.expl && h.expl.t < 1.6) this.drawNewsHeliExplosion(h.expl.x, h.expl.y, h.expl.t);

    // 6. comic bubble during the live fight
    const boss = this.enemies.find((e) => e.type === 'vickey');
    if (boss && pl.visible) this.drawNewsHeliBubble(pl.sx, pl.sy - pl.L * 0.1);
    return true;
  }

  private drawNewsHeliExplosion(ex: number, ey: number, et: number): void {
    const k = Math.min(1, et / 1.2);
    const fade = et < 0.15 ? et / 0.15 : Math.max(0, 1 - (et - 0.15) / 1.45);
    this.drawBehindPalace((g) => {
      // warm sky backlight around the palace silhouette
      const bl = g.createRadialGradient(ex, ey, 10, ex, ey, 420);
      bl.addColorStop(0, `rgba(255, 220, 150, ${(0.85 * fade).toFixed(3)})`);
      bl.addColorStop(0.4, `rgba(249, 115, 22, ${(0.45 * fade).toFixed(3)})`);
      bl.addColorStop(1, 'rgba(127, 29, 29, 0)');
      g.fillStyle = bl;
      g.fillRect(ex - 430, ey - 430, 860, 860);
      // expanding fiery shockwave ring
      const rr = 30 + k * 420;
      g.strokeStyle = `rgba(253, 186, 116, ${(0.75 * (1 - k)).toFixed(3)})`;
      g.lineWidth = 10 * (1 - k) + 2;
      g.beginPath();
      g.ellipse(ex, ey, rr, rr * 0.32, 0, 0, Math.PI * 2);
      g.stroke();
      // billowing dark smoke plume (behind the fire)
      for (let i = 0; i < 7; i++) {
        const py = ey - 30 - k * (120 + i * 26);
        const px = ex + Math.sin(i * 1.7 + et * 1.3) * (16 + i * 6);
        const pr = 24 + i * 9 + k * 30;
        g.fillStyle = `rgba(28, 25, 23, ${(0.6 * Math.min(1, et / 0.3) * Math.max(0, 1 - (et - 0.6) / 1.0)).toFixed(3)})`;
        g.beginPath();
        g.arc(px, py, pr, 0, Math.PI * 2);
        g.fill();
      }
      // rising fireball
      for (let i = 0; i < 4; i++) {
        const fy = ey - k * (70 + i * 34);
        const fr = (70 - i * 10) * (0.5 + 0.5 * Math.sin(Math.min(1, et / 0.6) * Math.PI * 0.5)) * (1 - k * 0.35);
        const fg = g.createRadialGradient(ex, fy, 4, ex, fy, Math.max(6, fr));
        fg.addColorStop(0, `rgba(255, 250, 220, ${(0.95 * fade).toFixed(3)})`);
        fg.addColorStop(0.45, `rgba(249, 115, 22, ${(0.85 * fade).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(185, 28, 28, 0)');
        g.fillStyle = fg;
        g.beginPath();
        g.arc(ex + Math.sin(i * 2.1) * 12, fy, Math.max(6, fr), 0, Math.PI * 2);
        g.fill();
      }
    });
    // orange-red rim light on the palace edge facing the blast
    const pal = getPalaceLayer(this.cameraX, this.laneTop - 18, this.viewW);
    if (pal && fade > 0.02) {
      let c = this.heliRimCanvas;
      if (!c) c = this.heliRimCanvas = document.createElement('canvas');
      const w = Math.ceil(pal.w);
      const h = Math.ceil(pal.h);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      const g = c.getContext('2d')!;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, h);
      g.drawImage(pal.img, 0, 0, w, h);
      g.globalCompositeOperation = 'source-in';
      const rg = g.createRadialGradient(ex - pal.x, ey - pal.y, 10, ex - pal.x, ey - pal.y, 546);
      rg.addColorStop(0, 'rgba(255, 170, 90, 1)');
      rg.addColorStop(0.5, 'rgba(234, 88, 12, 0.5)');
      rg.addColorStop(1, 'rgba(120, 20, 10, 0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, w, h);
      const ctx = this.ctx;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45 * fade;
      ctx.drawImage(c, pal.x, pal.y, pal.w, pal.h);
      ctx.restore();
    }
  }
  private heliRimCanvas: HTMLCanvasElement | null = null;

  private drawStage2TankTargeting(): void {
    const boss = this.enemies.find((e) => e.type === 'vickey' && e.hp > 0);
    if (!boss || this.policeSpecial) return;

    const ctx = this.ctx;
    const t = this.elapsed;
    const bx = boss.x - this.cameraX;
    const by = boss.z - 68;
    const m3 = this.pokharaTankMuzzle;
    const tankBarrelX = (m3 ? m3.x : pokharaTankX(this.viewW) + this.tankState.facing * 106) - this.cameraX;
    const tankBarrelY = m3 ? m3.y : this.laneTop - 16 - 64;

    ctx.save();
    // Dashed targeting line from background tank barrel to the boss crosshair
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tankBarrelX, tankBarrelY);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.setLineDash([]);

    // Animated tactical crossover / crosshair icon locked on Stage 2 boss
    const pulse = 1 + Math.sin(t * 7) * 0.12;
    const r = 22 * pulse;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - r - 7, by);
    ctx.lineTo(bx - 6, by);
    ctx.moveTo(bx + 6, by);
    ctx.lineTo(bx + r + 7, by);
    ctx.moveTo(bx, by - r - 7);
    ctx.lineTo(bx, by - 6);
    ctx.moveTo(bx, by + 6);
    ctx.lineTo(bx, by + r + 7);
    ctx.stroke();

    // Flying tank shell projectile
    if (this.tankState.shell) {
      const sh = this.tankState.shell;
      const p = Math.min(1, sh.t / sh.dur);
      const sx = sh.sx + (sh.tx - sh.sx) * p - this.cameraX;
      const sy = sh.sy + (sh.ty - sh.sy) * p - Math.sin(p * Math.PI) * 32;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nepal Police tank comic speech bubble
    if (!this.bossCutscene && this.tankState.speechShow > 0) {
      const tankCx = pokharaTankX(this.viewW) - this.cameraX;
      const tankTopY = this.laneTop - 16 - 126;
      if (tankCx > -140 && tankCx < this.viewW + 140) {
        const msg = TANK_POLICE_LINES[this.tankState.speechIdx];
        const compact = this.isMobilePortrait;
        ctx.font = compact ? 'bold 12px "Rajdhani", sans-serif' : 'bold 14px "Rajdhani", sans-serif';
        const bw = Math.min(compact ? 250 : 290, Math.max(170, ctx.measureText(msg).width + 26));
        const bh = 34;
        const bx = Math.max(12, Math.min(this.viewW - bw - 12, tankCx - bw / 2));
        const by = tankTopY - bh - 12;

        ctx.fillStyle = '#000000';
        this.fillRoundedRect(ctx, bx + 3, by + 3, bw, bh, 9);
        ctx.fillStyle = '#eff6ff';
        this.fillRoundedRect(ctx, bx, by, bw, bh, 9);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#1e3a8a';
        this.strokeRoundedRect(ctx, bx, by, bw, bh, 9);

        ctx.fillStyle = '#1e3a8a';
        ctx.textAlign = 'center';
        ctx.fillText(msg, bx + bw / 2, by + 22);
      }
    }
    ctx.restore();
  }

  private drawPoliceTruckSprite(): void {
    const ps = this.policeSpecial;
    if (!ps) return;
    const t = ps.timer;
    const tx = ps.truckX - this.cameraX;
    const tz = ps.truckZ;
    if ((ps.variant ?? 1) === 3) return; // jet is drawn in the sky pass
    if (ps.variant === 2) {
      if (t >= 4.0) this.drawSpecialSedan(t - 4.0, tx, tz, ps.truckX);
      return;
    }
    if (t >= 4.0) this.drawL1PickupWithBubble(t, tx, tz, ps.truckX);
  }

  private drawPoliceSpecial(skipTruck = false): void {
    const ps = this.policeSpecial;
    if (!ps) return;
    const ctx = this.ctx;
    const t = ps.timer;

    if (ps.isStage3Upper) {
      this.drawStage3UpperPoliceSpecial();
      return;
    }

    const variant = ps.variant ?? 1;
    const tt = t - (variant === 3 ? 1.0 : 0); // Level 3 runs the Level 1 timeline 1s later (extra sky tilt)
    const tx = ps.truckX - this.cameraX;
    const tz = ps.truckZ;
    const centerTruckX = ps.leftCamX + this.viewW / 2;
    if (variant === 2 && !skipTruck && tt >= 4.0) this.drawSpecialSedan(tt - 4.0, tx, tz, ps.truckX);
    if (variant === 3) this.drawSpecialJet(tt - 4.0, ps);
    // 1. Draw carmove -> carStop -> cop1 -> cop2 -> cop3 -> cop4 (unless already Z-sorted in drawables for Stage 4)
    if (variant === 1 && !skipTruck && t >= 4.0) this.drawL1PickupWithBubble(t, tx, tz, ps.truckX);

    // 2. Rockets pop out right as cop4.png starts (6.45s) and are tracked across the stage until landing (14.08s)
    if (tt >= 6.45 && tt < 14.08) {
      const rFile = Math.floor(tt * 16) % 2 === 0 ? 'police/police_rocket_01.png' : 'police/police_rocket_02.png';
      const rImg = this.sprites.get(rFile);
      if (rImg) {
        // Ammo origin: truck bazooka (L1), sedan officer's bazooka (L2), under the F-16's wings (L3)
        const l1m = this.l1PickupMuzzle(centerTruckX, tz);
        let muzzleX = l1m.x;
        let muzzleY = l1m.y;
        if (variant === 2) {
          const m = this.specialSedanMuzzle(centerTruckX, tz);
          muzzleX = m.x;
          muzzleY = m.y;
        } else if (variant === 3) {
          const pose = this.getSpecialJetPose(2.45, ps);
          const js = this.specialJetScale();
          muzzleX = (pose?.x ?? centerTruckX) + 20 * js;
          muzzleY = (pose?.y ?? 0) + 45 * js;
        }
        const midScreenX = ps.leftCamX + this.viewW * 0.72;
        const rocketEndX = ps.savedCamX + this.viewW * 0.55;

        let leadRocketWorldX: number;
        if (tt < 10.05) {
          const pOut = Math.min(1, (tt - 6.45) / 1.1);
          leadRocketWorldX = muzzleX + (midScreenX - muzzleX) * (1 - Math.pow(1 - pOut, 2));
        } else {
          const kBack = Math.min(1, (tt - 10.05) / 4.0);
          leadRocketWorldX = midScreenX + (rocketEndX - midScreenX) * kBack;
        }

        const ammoScale = variant === 3 ? 0.8 : 1;
        const rw = (this.isMobilePortrait ? 126 : 210) * 0.95 * ammoScale;
        const rh = (this.isMobilePortrait ? 30 : 50) * 0.95 * ammoScale;
        const diveT = Math.max(0, Math.min(1, (tt - 12.45) / 1.6));
        const diveAngle = diveT * (variant === 3 ? 0.85 : 0.68);
        const ammoCount = variant === 2 ? 1 : variant === 3 ? 4 : 3;
        for (let r = 0; r < ammoCount; r++) {
          const rWorldX = leadRocketWorldX - r * (this.isMobilePortrait ? 70 : 115) * 0.95 * ammoScale;
          const rx = rWorldX - this.cameraX - rw / 2;
          // Chitwan: rockets follow the road's elevation down the slope toward the river arena
          const slopeDrop = ps.isStage4Final
            ? this.getWalkableBounds(leadRocketWorldX).minY - this.getWalkableBounds(centerTruckX).minY
            : 0;
          const spread = variant === 1 ? (r - 1) * (this.isMobilePortrait ? 30 : 48) * 0.95 : variant === 3 ? (r - 1.5) * (this.isMobilePortrait ? 22 : 34) : 0;
          const baseY = muzzleY + (variant === 3 ? 0 : slopeDrop) + spread;
          const rBounds = ps.isStage4Final ? this.getWalkableBounds(leadRocketWorldX) : { minY: this.laneTop, maxY: this.laneBottom };
          const groundTargetY = rBounds.minY + 80 + r * (variant === 3 ? 38 : 45);
          const ry = baseY + (groundTargetY - baseY) * (diveT * diveT);
          this.drawRocketGroundLight(rx + rw / 2, rWorldX, ry + rh / 2);
          ctx.save();
          ctx.translate(rx + rw / 2, ry + rh / 2);
          ctx.rotate(diveAngle);
          if (!(ps.variant === 3 && this.drawJetMissile(r))) {
            this.drawRocketExhaustBloom(-rw * 0.24, 0, rw * 0.44);
            ctx.drawImage(rImg, -rw / 2, -rh / 2, rw, rh);
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.28;
            ctx.drawImage(rImg, -rw / 2, -rh / 2, rw, rh);
          }
          ctx.restore();
        }
      }
    }

    // 3. Draw explosions (fireballs) during bombardment
    this.drawPoliceExplosions();
  }

  private drawPoliceExplosions(): void {
    const ps = this.policeSpecial;
    if (!ps) return;
    const ctx = this.ctx;
    const t = ps.timer;
    const smokeImg = this.sprites.get('police/police_smoke.png');
    const glow = getGraphicsSettings().bloomAndLighting ? getFireGlowTexture() : null;
    if (ps.pillars && ps.pillars.length > 0) this.drawSpecialFirePillars(ps.pillars);
    for (const ex of ps.explosions) {
      const exX = ex.x - this.cameraX;
      const alpha = Math.max(0, Math.min(1, ex.life / ex.maxLife));
      const radius = ex.r * 0.95 * (1.35 - alpha * 0.45);
      if (glow) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // Toned-down ambient ground & center bloom fading smoothly with explosion
        const exFlicker = 1 + (Math.random() - 0.5) * 0.10; // +/- 5%
        ctx.globalAlpha = alpha * (0.08 + Math.random() * 0.06); // 0.08 .. 0.14
        const gx = radius * 1.5;
        const gy = radius * 0.44;
        ctx.drawImage(glow, exX - gx, ex.y + 6 - gy, gx * 2, gy * 2);
        ctx.globalAlpha = alpha * (0.18 + Math.random() * 0.10); // 0.18 .. 0.28
        const br = radius * 1.4 * exFlicker;
        ctx.drawImage(glow, exX - br, ex.y - 24 - br, br * 2, br * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.restore();
      }
      if (ex.style === 2) {
        // Level 2 look: white-hot core, pale-blue shock glow, amber edge, heavy dark smoke cap
        ctx.save();
        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = '#1f2125';
        ctx.beginPath();
        ctx.arc(exX, ex.y - 24 - radius * 0.45, radius * (1.05 + (1 - alpha) * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        const g2 = ctx.createRadialGradient(exX, ex.y - 24, 2, exX, ex.y - 24, radius);
        g2.addColorStop(0, '#ffffff');
        g2.addColorStop(0.2, '#e0f2fe');
        g2.addColorStop(0.42, '#fbbf24');
        g2.addColorStop(0.7, '#ea580c');
        g2.addColorStop(1, 'rgba(40, 20, 10, 0)');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.arc(exX, ex.y - 24, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      const grad = ctx.createRadialGradient(exX, ex.y - 24, 4, exX, ex.y - 24, radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, '#fde047');
      grad.addColorStop(0.62, '#f97316');
      grad.addColorStop(0.88, '#dc2626');
      grad.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(exX, ex.y - 24, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      if (smokeImg) {
        ctx.globalAlpha = alpha * 0.65;
        ctx.drawImage(smokeImg, exX - radius * 0.7, ex.y - radius * 1.1, radius * 1.4, radius * 1.4);
      }
      ctx.restore();
    }

    ctx.save();
    const bannerY = (this.isMobilePortrait ? 190 : 92) - (ps.skyLift ?? 0); // stays put while the L3 camera tilts
    ctx.fillStyle = Math.floor(t * 10) % 2 === 0 ? 'rgba(29, 78, 216, 0.85)' : 'rgba(220, 38, 38, 0.85)';
    ctx.fillRect(0, bannerY, this.viewW, 32);
    ctx.textAlign = 'center';
    const lvl = ps.variant ?? 1;
    const bannerText = `LVL ${lvl} ${
      lvl === 3 ? 'NEPAL ARMY AIR SUPPORT — AIRSTRIKE!' : lvl === 2 ? 'NEPAL POLICE BACKUP — BAZOOKA!' : 'NEPAL POLICE BACKUP — FIRE SUPPORT!'
    }`;
    // Shrink the font if the longer LVL-prefixed line would overflow narrow screens
    let fontPx = this.isMobilePortrait ? 9 : 14;
    ctx.font = `${fontPx}px "Press Start 2P", monospace`;
    while (fontPx > 6 && ctx.measureText(bannerText).width > this.viewW - 16) {
      fontPx--;
      ctx.font = `${fontPx}px "Press Start 2P", monospace`;
    }
    ctx.fillStyle = '#fef08a';
    ctx.fillText(bannerText, this.viewW / 2, bannerY + 21);
    ctx.restore();
  }

  private drawStage3UpperPoliceSpecial(): void {
    const ps = this.policeSpecial;
    if (!ps) return;
    const ctx = this.ctx;
    const t = ps.timer;
    const tx = ps.truckX - this.cameraX;
    const tz = ps.truckZ;
    const streetOffsetY = -this.cameraY;
    const upperBaseY = ps.savedCamY ?? -this.viewH;
    const toStreetDeltaY = -upperBaseY;

    const CAM_SPEED = 1400;
    const VERT_SPEED = Math.max(2200, Math.round(this.viewH * 3.2));
    const streetExitCamX = Math.max(0, 1460 - this.viewW);
    const savedCamY = ps.savedCamY ?? upperBaseY;
    const dropDur = Math.max(0.55, Math.abs(savedCamY) / VERT_SPEED);
    const panLeftDur = Math.max(1.0, Math.abs(streetExitCamX - ps.leftCamX) / CAM_SPEED);
    const tArrive = dropDur + panLeftDur;
    const tFire = tArrive + 1.2;
    const tLaunch = tFire + 1.25;
    const tReturnStart = tFire + 4.85;
    const tClimbStart = tReturnStart + panLeftDur;
    const tBombard = tClimbStart + dropDur;

    // 1. Draw police vehicle & cops on street (exact standard frame timings)
    if (t >= tArrive && t < tClimbStart && (ps.variant ?? 1) !== 1) {
      ctx.save();
      ctx.translate(0, toStreetDeltaY);
      if (ps.variant === 2) this.drawSpecialSedan(t - tArrive, tx, tz, ps.truckX);
      else this.drawSpecialJet(t - tArrive, ps);
      ctx.restore();
    } else if (t >= tArrive && t < tClimbStart && streetOffsetY < this.viewH + 200) {
      // HD Level 1 pickup: halts at tFire, RPG fires at tLaunch (= tFire + 1.25), stays parked on this path
      ctx.save();
      ctx.translate(0, toStreetDeltaY);
      this.drawL1Pickup(t - tFire, tx, tz, ps.truckX, t < tFire);
      if (t >= tFire + 0.4 && t < tReturnStart) this.drawL1Bubble(tx, tz);
      ctx.restore();
    }

    // 2. Stage 3 Elevator/Rooftop rocket trajectories:
    //    - Firing on Street (tLaunch .. tClimbStart): launch diagonally upward-right (-38 deg)
    //    - Bombardment back at Elevator/Rooftop (tBombard .. tBombard + 2.4s): streak from top-left off-screen at +40 deg nose-first into ground
    const rFile = Math.floor(t * 16) % 2 === 0 ? 'police/police_rocket_01.png' : 'police/police_rocket_02.png';
    const rImg = this.sprites.get(rFile);
    if (rImg && t >= tLaunch && t < tBombard + 2.4) {
      const rw = (this.isMobilePortrait ? 126 : 210) * 0.95;
      const rh = (this.isMobilePortrait ? 30 : 50) * 0.95;
      const l1m = this.l1PickupMuzzle(ps.truckX, tz);
      const muzzleX = l1m.x;
      const muzzleY = l1m.y;
      const midScreenX = ps.leftCamX + this.viewW * 0.72;
      const rocketEndX = streetExitCamX + this.viewW * 0.55;

      if (t < tClimbStart) {
        // Firing phase on street: diagonal upward-right (-38 deg, vx > 0, vy < 0)
        let leadRocketWorldX: number;
        if (t < tReturnStart) {
          const pOut = Math.min(1, (t - tLaunch) / 1.1);
          leadRocketWorldX = muzzleX + (midScreenX - muzzleX) * (1 - Math.pow(1 - pOut, 2));
        } else {
          const kBack = Math.min(1, (t - tReturnStart) / panLeftDur);
          leadRocketWorldX = midScreenX + (rocketEndX - midScreenX) * kBack;
        }
        const vx = 1;
        const vy = -0.78; // ~ -38 deg upward-right
        const launchAngle = Math.atan2(vy, vx);
        const dxTravel = Math.max(0, leadRocketWorldX - muzzleX);
        const leadRocketWorldY = muzzleY + dxTravel * vy;

        ctx.save();
        ctx.translate(0, toStreetDeltaY);
        const spacing = this.isMobilePortrait ? 68 : 110;
        for (let r = 0; r < 3; r++) {
          const rWorldX = leadRocketWorldX - r * spacing * Math.cos(launchAngle);
          const rx = rWorldX - this.cameraX;
          const ry = leadRocketWorldY - r * spacing * Math.sin(launchAngle) + (r - 1) * 18;
          this.drawRocketGroundLight(rx, rWorldX, ry);
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(launchAngle);
          if (!(ps.variant === 3 && this.drawJetMissile(r))) {
            this.drawRocketExhaustBloom(-rw * 0.24, 0, rw * 0.44);
            ctx.drawImage(rImg, -rw / 2, -rh / 2, rw, rh);
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.28;
            ctx.drawImage(rImg, -rw / 2, -rh / 2, rw, rh);
          }
          ctx.restore();
        }
        ctx.restore();
      } else if (t >= tBombard) {
        // Bombardment phase back at Elevator/Rooftop: streak from top-left off-screen at +40 deg nose-first into walkable ground
        const rel = t - tBombard;
        const flightDur = 0.55;
        const targets = [
          { x: this.viewW * 0.36, y: this.laneTop + (this.laneBottom - this.laneTop) * 0.35, delay: 0.0 },
          { x: this.viewW * 0.54, y: this.laneTop + (this.laneBottom - this.laneTop) * 0.58, delay: 0.14 },
          { x: this.viewW * 0.72, y: this.laneTop + (this.laneBottom - this.laneTop) * 0.78, delay: 0.28 },
          { x: this.viewW * 0.44, y: this.laneTop + (this.laneBottom - this.laneTop) * 0.65, delay: 0.62 },
          { x: this.viewW * 0.65, y: this.laneTop + (this.laneBottom - this.laneTop) * 0.42, delay: 0.78 },
          { x: this.viewW * 0.80, y: this.laneTop + (this.laneBottom - this.laneTop) * 0.70, delay: 0.94 },
        ];
        const tan40 = 0.84; // ~ +40 deg downward-right (vx > 0, vy > 0)
        for (const tgt of targets) {
          const prog = (rel - tgt.delay) / flightDur;
          if (prog < 0 || prog > 1) continue;
          const startY = -120;
          const startX = tgt.x - (tgt.y - startY) / tan40;
          const curX = startX + (tgt.x - startX) * prog;
          const curY = startY + (tgt.y - startY) * prog;
          const diveAngle = Math.atan2(tgt.y - startY, tgt.x - startX);
          this.drawRocketGroundLight(curX, curX + this.cameraX, curY);
          ctx.save();
          ctx.translate(curX, curY);
          ctx.rotate(diveAngle);
          if (!(ps.variant === 3 && this.drawJetMissile(tgt.delay * 7))) {
            this.drawRocketExhaustBloom(-rw * 0.24, 0, rw * 0.44);
            ctx.drawImage(rImg, -rw / 2, -rh / 2, rw, rh);
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.28;
            ctx.drawImage(rImg, -rw / 2, -rh / 2, rw, rh);
          }
          ctx.restore();
        }
      }
    }

    this.drawPoliceExplosions();
  }

  /** LV1 pickup + the "GOOD LUCK SIR!" bubble (standard timeline: halts at 5.2s, stays parked). */
  private drawL1PickupWithBubble(t: number, tx: number, tz: number, worldX: number): void {
    this.drawL1Pickup(t - 5.2, tx, tz, worldX, t < 5.2);
    if (t >= 5.6 && t < 10.05) this.drawL1Bubble(tx, tz);
  }

  private drawL1Bubble(tx: number, tz: number): void {
    const ctx = this.ctx;
    const u = this.l1PickupScale();
    ctx.save();
    const bx = tx + (this.isMobilePortrait ? 0 : 20);
    const by = tz - 150 * u - 28;
    const bw = this.isMobilePortrait ? 245 : 310;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx - bw / 2, by - 36, bw, 46, 10);
    ctx.fill();
    ctx.stroke();
    ctx.font = this.isMobilePortrait ? 'bold 8px "Press Start 2P", monospace' : 'bold 9.5px "Press Start 2P", monospace';
    ctx.fillStyle = '#1e3a8a';
    ctx.textAlign = 'center';
    ctx.fillText('GOOD LUCK SIR!', bx, by - 17);
    ctx.fillStyle = '#dc2626';
    ctx.fillText('HERE COMES YOUR SUPPORT!', bx, by - 1);
    ctx.restore();
  }

  /** Level 1 pickup frame for s = seconds since the truck halts (fire at s = 1.25, same timers as before). */
  private l1PickupFrame(s: number, exiting: boolean): string {
    // Officer stays on the road the whole time (no bed/ground flip-flopping); each pose is held long enough to read
    if (exiting || s < 0) return 'special/l1_drive.png';
    if (s < 0.5) return 'special/l1_dismount.png';
    if (s < 1.25) return 'special/l1_rifle.png';
    if (s < 1.6) return 'special/l1_fire.png';
    if (s < 2.5) return 'special/l1_backblast.png';
    return 'special/l1_rifle.png'; // standing guard beside the parked truck
  }

  /** Same on-screen size as the old police/*.png art (truck ~305 "old px" bumper to bumper). */
  private l1PickupScale(): number {
    // x0.85: the officer beside the pickup stands as tall as Saroj, so a hero fits through its doors
    return (this.isMobilePortrait ? 1.38 : 2.35) * 0.95 * POLICE_TRUCK_SCALE * 0.85;
  }

  /** RPG muzzle (world x / screen y) relative to the truck centre and ground line. */
  private l1PickupMuzzle(truckCentreX: number, tz: number): { x: number; y: number } {
    const u = this.l1PickupScale();
    return { x: truckCentreX + 80 * u, y: tz - 113 * u };
  }

  /**
   * Draws the HD Level 1 Nepal Police pickup (special_level1_police_pickup.png) centred at screen x tx on ground tz.
   * s = seconds since the truck halted; exiting = peeling out to the right.
   */
  private drawL1Pickup(s: number, tx: number, tz: number, worldX: number, exiting: boolean): void {
    const file = this.l1PickupFrame(s, exiting);
    const img = this.sprites.get(file);
    if (!img || !img.naturalWidth) return;
    const ctx = this.ctx;
    const u = this.l1PickupScale();
    const dw = img.naturalWidth * u;
    const dh = img.naturalHeight * u;
    if (tx + dw < -200 || tx - dw > this.viewW + 200) return;
    const left = tx - L1_PICKUP_ANCHOR_X * u; // truck centre sits at tx in every frame
    const footPad = this.sprites.getBottomPad(img) * u;
    const top = tz - dh + footPad;
    this.drawVehicleReflection(img, left, top, dw, dh, tz, worldX);
    drawSilhouetteShadow(ctx, img, left + dw / 2, tz, dw, dh, {
      facing: 1,
      footPadPx: footPad,
      slopeRad: this.getGroundSlopeRad(worldX),
      baseAlpha: 0.42,
      scaleY: -0.26,
      skewX: -0.32,
    });
    ctx.drawImage(img, left, top, dw, dh);
    this.drawVehicleSpecular(img, left, top, dw, dh, Math.floor(performance.now() / 125) % 2 === 0 ? 'red' : 'blue');

    // Additive lighting: rifle burst flashes, RPG muzzle flash + backblast bloom on the street and fighters
    if (!exiting && s >= 0.55 && s < 0.77) {
      const k = ((s - 0.55) / 0.073) % 1;
      if (k < 0.45) this.drawL1Flash(tx + 8 * u, tz - 100 * u, 70 * u, 0.55, tz);
    } else if (!exiting && s >= 1.25 && s < 2.5) {
      const m = this.l1PickupMuzzle(tx, tz);
      const fade = s < 1.6 ? 1 : Math.max(0, 1 - (s - 1.6) / 0.9);
      this.drawL1Flash(m.x - 30 * u, m.y, 85 * u, 0.5 * fade, tz);
      if (s < 1.6) this.drawBazookaFireBloomAndLight(tx, tz, 320 * u, 141 * u);
    }
  }

  /** Instant high-intensity orange/white additive light (flash core + a pool of light on the road below). */
  private drawL1Flash(x: number, y: number, r: number, intensity: number, groundY: number): void {
    if (intensity <= 0.01 || !getGraphicsSettings().bloomAndLighting) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,240,${0.85 * intensity})`);
    g.addColorStop(0.35, `rgba(255,190,90,${0.45 * intensity})`);
    g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    // light pool cast on the street, near fighters
    ctx.translate(x, groundY);
    ctx.scale(1, 0.32);
    const pr = r * 2.4;
    const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, pr);
    pg.addColorStop(0, `rgba(255,200,120,${0.32 * intensity})`);
    pg.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = pg;
    ctx.fillRect(-pr, -pr, pr * 2, pr * 2);
    ctx.restore();
  }

  private drawBazookaFireBloomAndLight(tx: number, tz: number, dw: number, dh: number): void {
    if (!getGraphicsSettings().bloomAndLighting) return;
    const glow = getFireGlowTexture();
    if (!glow) return;
    const ctx = this.ctx;
    const flickerScale = 1 + (Math.random() - 0.5) * 0.10; // +/- 5%
    const bloomAlpha = 0.18 + Math.random() * 0.10; // 0.18 .. 0.28
    const ambientAlpha = 0.08 + Math.random() * 0.06; // 0.08 .. 0.14

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Bazooka backblast flame bloom centered on rear nozzle fire
    const bx = tx - dw * 0.24;
    const by = tz - dh * 0.66;
    const br = dw * 0.3 * flickerScale;
    ctx.globalAlpha = bloomAlpha;
    ctx.drawImage(glow, bx - br, by - br, br * 2, br * 2);

    // 2. Dynamic surrounding warm orange light on truck body, policeman, road asphalt & background
    ctx.globalAlpha = ambientAlpha;
    const bodyR = dw * 0.52;
    ctx.drawImage(glow, tx - dw * 0.06 - bodyR, tz - dh * 0.52 - bodyR, bodyR * 2, bodyR * 2);
    const roadR = dw * 0.45;
    ctx.drawImage(glow, tx - dw * 0.16 - roadR, tz + 6 - roadR * 0.55, roadR * 2, roadR * 1.1);
    const bgR = dw * 0.61;
    ctx.drawImage(glow, bx - bgR, by - bgR, bgR * 2, bgR * 2);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /**
   * Level 3: one of the F-16's air-to-air missiles (a smooth pre-rendered 3D model, no polygons at run time), drawn
   * nose-first along +x at the current transform: a grey smoke trail streaming behind, the motor's flame and bloom
   * at the nozzle, then the missile itself. False while its picture is not loaded (the old rocket stands in).
   */
  private drawJetMissile(seed: number): boolean {
    const img = this.sprites.get('special/l3_missile.png');
    if (!img) return false;
    const ctx = this.ctx;
    const len = this.isMobilePortrait ? 82 : 128; // a real missile is about a fifth of the F-16's length
    const h = (len * img.height) / img.width;
    const tail = -len / 2 + 2;
    const t = this.elapsed;
    // smoke trail: soft pale puffs that grow, drift and thin out the further behind they are
    const puff = missileSmokePuff();
    for (let k = 9; k >= 1; k--) {
      const f = k / 9;
      const px = tail - len * (0.18 + f * 2.2);
      const py = Math.sin(t * 3.1 + k * 1.7 + seed * 2.3) * (2 + f * 10);
      const pr = h * (0.55 + f * 1.7);
      ctx.globalAlpha = 0.7 * (1 - f) + 0.1;
      ctx.drawImage(puff, px - pr, py - pr, pr * 2, pr * 2);
    }
    ctx.globalAlpha = 1;
    this.drawRocketExhaustBloom(tail - len * 0.12, 0, len * 0.42);
    // motor flame: amber plume around a white-hot core, flickering in length
    const fl = len * (0.42 + Math.random() * 0.14);
    const fh = h * 0.42;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const plume = ctx.createLinearGradient(tail, 0, tail - fl, 0);
    plume.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
    plume.addColorStop(0.35, 'rgba(255, 128, 32, 0.75)');
    plume.addColorStop(1, 'rgba(200, 40, 0, 0)');
    ctx.fillStyle = plume;
    ctx.beginPath();
    ctx.moveTo(tail, -fh);
    ctx.quadraticCurveTo(tail - fl * 0.45, -fh * 0.9, tail - fl, 0);
    ctx.quadraticCurveTo(tail - fl * 0.45, fh * 0.9, tail, fh);
    ctx.closePath();
    ctx.fill();
    const core = ctx.createLinearGradient(tail, 0, tail - fl * 0.45, 0);
    core.addColorStop(0, 'rgba(255, 255, 255, 1)');
    core.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.ellipse(tail - fl * 0.16, 0, fl * 0.24, fh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.drawImage(img, -len / 2, -h / 2, len, h);
    return true;
  }

  private drawRocketExhaustBloom(lx: number, ly: number, baseR: number): void {
    if (!getGraphicsSettings().bloomAndLighting) return;
    const glow = getFireGlowTexture();
    if (!glow) return;
    const ctx = this.ctx;
    const flickerScale = 1 + (Math.random() - 0.5) * 0.10; // +/- 5%
    const r = baseR * flickerScale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.18 + Math.random() * 0.10; // 0.18 .. 0.28
    ctx.drawImage(glow, lx - r, ly - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawRocketGroundLight(screenX: number, worldX: number, rocketScreenY: number): void {
    if (!getGraphicsSettings().bloomAndLighting) return;
    const glow = getFireGlowTexture();
    if (!glow) return;
    const ctx = this.ctx;
    const wb = this.getWalkableBounds(worldX);
    const groundY = (wb.minY + wb.maxY) * 0.5;
    const heightAboveGround = Math.max(0, groundY - rocketScreenY);
    const heightNorm = Math.min(1, heightAboveGround / 480);
    const alpha = 0.36 * (1 - heightNorm * 0.428); // 0.21 .. 0.36 (was 0.08 .. 0.14)
    const rx = (this.isMobilePortrait ? 72 : 118) * (1 + heightNorm * 0.65);
    const ry = rx * 0.26;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(glow, screenX - rx, groundY - ry, rx * 2, ry * 2);
    // hot core right under the rocket
    ctx.globalAlpha = alpha * 0.75;
    ctx.drawImage(glow, screenX - rx * 0.45, groundY - ry * 0.45, rx * 0.9, ry * 0.9);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private getDepthScale(z: number): number {
    const t = Math.max(0, Math.min(1, (z - this.cameraY - this.laneTop) / Math.max(1, this.laneBottom - this.laneTop)));
    // Arabian Fight-style pseudo-3D scaling: smaller when up/far, larger when down/close
    return 0.78 + t * 0.54;
  }

  private getGroundSlopeRad(worldX: number): number {
    if (this.currentStage === 4 && worldX >= CHITWAN_SLOPE_START && worldX <= CHITWAN_SLOPE_END) {
      return Math.atan(CHITWAN_SLOPE_DROP / (CHITWAN_SLOPE_END - CHITWAN_SLOPE_START));
    }
    return 0;
  }

  /** Project world X onto screen X, matching Stage 5's 3D snow ground perspective so items/crates never slide. */
  private projectGroundX(worldX: number, worldZ: number): number {
    if (this.currentStage !== 5) {
      return worldX - this.cameraX;
    }
    const t = Math.max(0, Math.min(1, (worldZ - this.laneTop) / Math.max(1, this.laneBottom - this.laneTop)));
    const z3d = -220 * (1 - t);
    const camDist = (this.viewH * 0.5) / Math.tan((34 * Math.PI) / 360);
    const camCenterX = this.cameraX + this.viewW * 0.5;
    return this.viewW * 0.5 + (worldX - camCenterX) * (camDist / (camDist - z3d));
  }

  /** The hidden cave's three breakable snowmen: one at the back in the middle, one on each side (out of the centre of
   *  the boss fight). Each soaks 4 hits and drops some food. */
  private placeCaveSnowmen(): void {
    this.breakables = this.breakables.filter((b) => b.type !== 'snowman');
    this.snowBursts = [];
    const spots: Array<{ fx: number; depth: number; drop: ItemType }> = [
      { fx: 0.5, depth: 0.08, drop: 'momo_plate' },
      { fx: 0.09, depth: 0.42, drop: 'tea' },
      { fx: 0.91, depth: 0.42, drop: 'momo' },
    ];
    spots.forEach((sp, i) => {
      const x = this.cameraX + this.viewW * sp.fx;
      const b = this.getWalkableBounds(x);
      this.breakables.push({
        id: `cave_snowman_${i}`,
        type: 'snowman',
        x,
        z: b.minY + 16 + (b.maxY - b.minY - 30) * sp.depth,
        hp: 4,
        maxHp: 4,
        hitFlash: 0,
        dropType: sp.drop,
      });
    });
  }

  /** smashed snowmen: a short collapse (live 3D, squashing down) + a puff of snow */
  private snowBursts: Array<{ x: number; z: number; t: number; seed: number }> = [];
  private onPropSmashed(brk: BreakableProp): void {
    if (brk.type !== 'snowman') return;
    this.snowBursts.push({ x: brk.x, z: brk.z, t: 0, seed: Math.random() * 1000 });
    this.screenShake = Math.max(this.screenShake, 7);
  }

  private drawCaveSnowman(brk: BreakableProp, sx: number, ds: number, squash: number, alpha: number): void {
    const ratio = brk.maxHp ? Math.max(0, brk.hp / brk.maxHp) : 1;
    // hits make it wobble, and the more damaged it is the more it leans
    const wob = brk.hitFlash > 0 ? Math.sin(brk.hitFlash * 70) * 0.09 : 0;
    const lean = (1 - ratio) * 0.12 * (brk.x % 2 < 1 ? 1 : -1);
    const ok = drawWild3D(this.ctx, {
      id: brk.id,
      species: 'snowman',
      screenX: sx,
      groundY: brk.z,
      pxPerM: 82 * ds,
      clip: 'idle',
      time: 0,
      yaw: Math.PI / 2 - ((sx - this.viewW / 2) / this.viewW) * 0.5,
      pitch: lean + wob,
      roll: wob * 0.5,
      azimuth: 0,
      elevation: ((10 + 10 * Math.max(0, Math.min(1, (brk.z - this.laneTop) / Math.max(1, this.laneBottom - this.laneTop)))) * Math.PI) / 180,
      flash: brk.hitFlash > 0 ? brk.hitFlash : 0,
      squash,
      alpha,
    });
    if (!ok) {
      // model still streaming in: a soft placeholder shadow so the spot isn't empty
      const ctx = this.ctx;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(sx, brk.z + 3, 40 * ds, 11 * ds, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawSnowBurst(sb: { x: number; z: number; t: number; seed: number }): void {
    const ds = this.getDepthScale(sb.z);
    const sx = sb.x - this.cameraX;
    const k = Math.min(1, sb.t / 0.45);
    // the snowman slumps into a heap and fades
    if (sb.t < 0.75) {
      const fake: BreakableProp = { id: `cave_snowman_burst_${sb.seed}`, type: 'snowman', x: sb.x, z: sb.z, hp: 0, maxHp: 4, hitFlash: 0, dropType: 'none' };
      this.drawCaveSnowman(fake, sx, ds, k, Math.max(0, 1 - sb.t / 0.75));
    }
    // puff of powder snow
    const ctx = this.ctx;
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + sb.seed;
      const sp = (60 + ((sb.seed * (i + 3)) % 50)) * ds;
      const r = sp * Math.min(1, sb.t * 2.2);
      const px = sx + Math.cos(a) * r;
      const py = sb.z - 50 * ds + Math.sin(a) * r * 0.55 - 40 * ds * Math.sin(Math.min(1, sb.t * 1.6) * Math.PI) + sb.t * sb.t * 60 * ds;
      ctx.globalAlpha = Math.max(0, 0.85 * (1 - sb.t / 1.1));
      ctx.fillStyle = i % 3 === 0 ? '#dbeafe' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(px, py, (7 + (i % 4) * 3) * ds * (1 + sb.t), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBreakable(brk: BreakableProp): void {
    const sx = this.projectGroundX(brk.x, brk.z);
    const ctx = this.ctx;
    const ds = this.getDepthScale(brk.z);

    if (brk.type === 'car') {
      this.drawBreakableCar(sx, brk.z, ds, brk);
      return;
    }
    if (brk.type === 'snowman') {
      this.drawCaveSnowman(brk, sx, ds, 0, 1);
      return;
    }

    const img = this.sprites.get('props/prop_crate.png');

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(sx, brk.z + 4, 34 * ds, 10 * ds, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!img) return;
    const targetH = 92 * ds;
    const scale = targetH / img.height;
    const dw = img.width * scale;
    const dh = targetH;
    ctx.save();
    if (brk.hitFlash > 0) {
      if (this.isMobilePortrait) ctx.globalAlpha = 0.6;
      else ctx.filter = 'brightness(2.0)';
    }
    ctx.drawImage(img, sx - dw / 2, brk.z - dh + 4, dw, dh);
    ctx.restore();
  }

  private wreckSmokeT = 0;

  /** Smashed roadblock car (Stage 1 + Stage 2): billowing volumetric smoke keeps pouring out of the engine bay and the cabin. */
  private updateWreckedCarSmoke(dt: number): void {
    if (this.currentStage !== 1 && this.currentStage !== 2) return;
    const car = this.breakables.find((b) => b.type === 'car' && b.hp <= 0);
    if (!car) return;
    const sx = this.projectGroundX(car.x, car.z);
    if (sx < -300 || sx > this.viewW + 300) return;
    this.wreckSmokeT -= dt;
    if (this.wreckSmokeT > 0) return;
    this.wreckSmokeT = 0.15;
    const { topTarget, dh } = this.getCarRenderMetrics();
    const dw = dh * (214 / 188);
    const wx = sx + this.cameraX; // blast particles live in camera-x world space
    const R = Math.random;
    const scale = Math.max(0.6, dh / 300);
    // [x offset (fraction of car width), y (fraction of car height from the top), weight]
    const vents: Array<[number, number, number]> = [
      [-0.27, 0.42, 0.9], // open engine bay (front)
      [0.05, 0.3, 0.35], // gutted cabin
      [0.3, 0.26, 0.55], // rear / trunk
    ];
    for (const [fx, fy, w] of vents) {
      if (R() > w) continue;
      const r = R();
      this.pushBlast({
        k: BFX.SMOKE,
        x: wx + fx * dw + (R() - 0.5) * dw * 0.06,
        y: topTarget + dh * fy + (R() - 0.5) * 6,
        vx: -10 + (R() - 0.5) * 22 + Math.sin(this.elapsed * 0.7) * 8,
        vy: (-52 - R() * 34) * scale,
        life: 1.5 + R() * 0.8,
        size: (7 + R() * 7) * scale,
        c: r < 0.08 ? 3 : r < 0.4 ? 1 : 0,
        grow: 0.45,
      });
    }
    if (R() < 0.18) {
      this.pushBlast({ k: BFX.EMBER, x: wx - 0.27 * dw + (R() - 0.5) * 20, y: topTarget + dh * 0.44, vx: (R() - 0.5) * 40, vy: -70 - R() * 60, life: 0.9 + R() * 0.5, size: 1.4 + R(), g: 110, rot: R() * 6, vr: (R() - 0.5) * 10, c: 0 });
    }
  }

  private getCarRenderMetrics(): { topTarget: number; botTarget: number; dh: number; edgeOffset: number } {
    const topTarget = this.isMobilePortrait ? this.laneTop - 65 : this.laneTop - 105;
    const botTarget = this.isMobilePortrait ? this.laneBottom + 12 : this.viewH - 10;
    const rawDh = (botTarget - topTarget) / 0.78;
    const dh = this.isMobilePortrait ? Math.min(rawDh, 340) : rawDh;
    const edgeOffset = dh * (214 / 188) * 0.36;
    return { topTarget, botTarget, dh, edgeOffset };
  }

  /** Rows of 3D-shaded traffic cones + caution tape closing the road under the blocking car (mobile only). */
  private drawMobileConeBarrier(left: number, right: number, yTop: number, yBottom: number): void {
    const ctx = this.ctx;
    const rows = 4;
    const cones: { x: number; y: number; s: number }[] = [];
    for (let r = 0; r < rows; r++) {
      const y = yTop + ((yBottom - yTop) * (r + 0.5)) / rows;
      const s = 0.85 + (r / (rows - 1)) * 0.35;
      const cols = r % 2 === 0 ? 3 : 2;
      const span = right - left - 30;
      for (let c = 0; c < cols; c++) {
        const t = cols === 3 ? c / 2 : 0.25 + c * 0.5;
        const jitter = Math.sin(r * 12.9 + c * 7.3) * 6;
        cones.push({ x: left + 18 + span * t + jitter, y, s });
      }
    }

    // Caution tape linking the front (left-most) cone of each row
    const front = cones.filter((_, i) => i === 0 || cones[i - 1].y !== cones[i].y);
    ctx.save();
    for (let i = 0; i < front.length - 1; i++) {
      const a = front[i];
      const b = front[i + 1];
      const ay = a.y - 30 * a.s;
      const by = b.y - 30 * b.s;
      const sway = Math.sin(this.elapsed * 3 + i) * 2;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(a.x, ay);
      ctx.quadraticCurveTo((a.x + b.x) / 2 + 6, (ay + by) / 2 + 8 + sway, b.x, by);
      ctx.stroke();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = '#111827';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    for (const c of cones) this.drawTrafficCone(c.x, c.y, c.s);
  }

  private drawTrafficCone(x: number, y: number, s: number): void {
    const ctx = this.ctx;
    const h = 46 * s;
    const baseW = 34 * s;
    const botW = 22 * s;
    const topW = 5 * s;
    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(x + 4 * s, y + 2, baseW * 0.7, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Black rubber base (slab with top face)
    ctx.fillStyle = '#18181b';
    ctx.fillRect(x - baseW / 2, y - 6 * s, baseW, 6 * s);
    ctx.fillStyle = '#3f3f46';
    ctx.beginPath();
    ctx.moveTo(x - baseW / 2, y - 6 * s);
    ctx.lineTo(x - baseW / 2 + 4 * s, y - 10 * s);
    ctx.lineTo(x + baseW / 2 - 4 * s, y - 10 * s);
    ctx.lineTo(x + baseW / 2, y - 6 * s);
    ctx.closePath();
    ctx.fill();
    // Cone body with cylindrical shading
    const by = y - 9 * s;
    const ty = by - h;
    const grad = ctx.createLinearGradient(x - botW / 2, 0, x + botW / 2, 0);
    grad.addColorStop(0, '#9a3412');
    grad.addColorStop(0.3, '#fb923c');
    grad.addColorStop(0.45, '#fed7aa');
    grad.addColorStop(0.7, '#ea580c');
    grad.addColorStop(1, '#7c2d12');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - botW / 2, by);
    ctx.lineTo(x - topW / 2, ty);
    ctx.quadraticCurveTo(x, ty - 2 * s, x + topW / 2, ty);
    ctx.lineTo(x + botW / 2, by);
    ctx.quadraticCurveTo(x, by + 3 * s, x - botW / 2, by);
    ctx.closePath();
    ctx.fill();
    // Reflective white bands
    const band = (f0: number, f1: number) => {
      const y0 = by - h * f0;
      const y1 = by - h * f1;
      const w0 = botW + (topW - botW) * f0;
      const w1 = botW + (topW - botW) * f1;
      const g = ctx.createLinearGradient(x - w0 / 2, 0, x + w0 / 2, 0);
      g.addColorStop(0, '#a1a1aa');
      g.addColorStop(0.42, '#ffffff');
      g.addColorStop(1, '#71717a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w0 / 2, y0);
      ctx.quadraticCurveTo(x, y0 + 2 * s, x + w0 / 2, y0);
      ctx.lineTo(x + w1 / 2, y1);
      ctx.quadraticCurveTo(x, y1 + 2 * s, x - w1 / 2, y1);
      ctx.closePath();
      ctx.fill();
    };
    band(0.28, 0.42);
    band(0.6, 0.72);
    // Outline
    ctx.strokeStyle = 'rgba(67,20,7,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - botW / 2, by);
    ctx.lineTo(x - topW / 2, ty);
    ctx.lineTo(x + topW / 2, ty);
    ctx.lineTo(x + botW / 2, by);
    ctx.stroke();
    ctx.restore();
  }

  private drawBreakableCar(sx: number, _z: number, _ds: number, brk: BreakableProp): void {
    const ctx = this.ctx;
    const maxHp = brk.maxHp || 20;
    const ratio = Math.max(0, brk.hp / maxHp);
    const dmgFrame = ratio > 0.8 ? 1 : ratio > 0.6 ? 2 : ratio > 0.4 ? 3 : ratio > 0.2 ? 4 : 5;
    const stagePrefix = this.currentStage === 2 ? 's2' : 's1';
    const img = this.sprites.get(`props/car_${stagePrefix}_${dmgFrame}.png`);

    const shakeX = brk.hitFlash > 0 ? Math.sin(this.elapsed * 95) * 6 : 0;
    const shakeY = brk.hitFlash > 0 ? Math.cos(this.elapsed * 85) * 3 : 0;
    const { topTarget, dh, edgeOffset } = this.getCarRenderMetrics();

    if (img) {
      const dw = img.width * (dh / img.height);
      const drawY = topTarget - dh * 0.202 + shakeY;
      ctx.save();
      if (brk.hitFlash > 0) {
        if (this.isMobilePortrait) ctx.globalAlpha = 0.65;
        else ctx.filter = 'brightness(1.85)';
      }
      ctx.drawImage(img, sx + shakeX - dw / 2, drawY, dw, dh);
      ctx.restore();
    }

    // Mobile only: the car is height-capped, so close the open road below it with construction cones
    // (kept under the burnt wreck as well, so the gap below the car never looks empty)
    if (this.isMobilePortrait) {
      this.drawMobileConeBarrier(sx - edgeOffset, sx + edgeOffset, topTarget + dh * 0.62, this.viewH - 14);
    }

    // Blinking "ATTACK!" pointer above the car (no car health bar)
    if (brk.hp > 0 && Math.abs(this.player.x - brk.x) < 560) {
      if (Math.floor(this.elapsed * 3.8) % 2 === 0) {
        ctx.save();
        const py = topTarget - 14 + Math.sin(this.elapsed * 8) * 4;
        ctx.font = 'bold 12px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#09090b';
        ctx.fillText('ATTACK!', sx + 2, py + 2);
        ctx.fillStyle = '#facc15';
        ctx.fillText('ATTACK!', sx, py);
        // Downward pointer arrow pointing to the car
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx - 10, py + 8);
        ctx.lineTo(sx + 10, py + 8);
        ctx.lineTo(sx, py + 20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawItem(item: GroundItem): void {
    let worldX = item.x;
    let worldZ = item.z;
    let arcY = Math.sin(item.bobPhase) * 4;
    if (item.jumpDur && item.jumpTimer !== undefined && item.jumpTimer < item.jumpDur && item.startX !== undefined && item.startZ !== undefined) {
      const jp = item.jumpTimer / item.jumpDur;
      worldX = item.startX + (item.x - item.startX) * jp;
      worldZ = item.startZ + (item.z - item.startZ) * jp;
      arcY = -Math.sin(jp * Math.PI) * 90;
    }
    const sx = this.projectGroundX(worldX, worldZ);
    const sy = worldZ + arcY;
    const ctx = this.ctx;
    const ds = this.getDepthScale(worldZ);

    const map: Record<ItemType, { file: string; h: number }> = {
      momo: { file: 'props/prop_momo.png', h: 36 },
      momo_plate: { file: 'props/prop_momo_plate.png', h: 42 },
      tea: { file: 'props/prop_chiya.png', h: 44 },
      tandoori: { file: 'props/prop_tandoori.png', h: 38 },
      rupee: { file: 'props/prop_rupee.png', h: 34 },
      gold: { file: 'props/prop_gold.png', h: 40 },
    };

    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(sx, item.z + 4, 22 * ds, 6 * ds, 0, 0, Math.PI * 2);
    ctx.fill();

    const cfg = map[item.type];
    const img = this.sprites.get(cfg.file);
    if (!img) return;
    const dh = cfg.h * ds;
    const dw = img.width * (dh / img.height);
    ctx.drawImage(img, sx - dw / 2, sy - dh, dw, dh);
  }

  private drawPlayer(
    p: Player = this.player,
    fighter: FighterId = this.selectedFighter,
    isExtra = false,
    tagLabel = isExtra ? 'P2' : 'P1',
    tagColor = isExtra ? '#38bdf8' : '#facc15'
  ): void {
    const fname = this.sprites.getPlayerFrame(p.state, p.animTime, p.yOffset < 0, p.vy, fighter, p.soccerKickStep, {
      idleFor: p.idleFor ?? 0,
      landT: p.landT ?? 0,
      blockHitT: p.blockHitT ?? 0,
      blockOutT: p.blockOutT ?? 0,
      hurtVar: p.hurtVar ?? 0,
      whirl: !!p.whirl,
      dead: p.hp <= 0,
      tauntT: p.tauntT ?? 0,
    });
    const img = this.sprites.getClean(fname);
    if (!img || (p.respawnWait ?? 0) > 0) return; // (held off-screen until Boss Vickey stops laughing)

    const ds = this.getDepthScale(p.z);
    const refFrame =
      fighter === 'kiran'
        ? 'kiran_hd/s01_01.webp'
        : fighter === 'striker'
          ? 'manoj_hd/s01_01.webp'
          : fighter === 'khukuri'
            ? 'abhas_hd/s01_01.webp'
            : 'saroj_hd/s01_01.webp'; // HD guard stance = standard human height
    const fallbackScale = 0.458;
    const scale = this.sprites.getStandardHumanScale(refFrame, fallbackScale) * ds;
    const walkBob =
      p.state === 'walk' && p.yOffset === 0 && fighter !== 'saroj' && fighter !== 'kiran' && fighter !== 'striker' && fighter !== 'khukuri'
        ? Math.abs(Math.sin(p.animTime * 12)) * -3
        : 0;
    const koRot = 0; // every hero has drawn knockdown frames now
    const footPad = koRot === 0 ? this.sprites.getBottomPad(img) * scale : 0;
    const sx = p.x - this.cameraX;
    const sy = p.z + p.yOffset * ds + walkBob + footPad;

    // Real-time projected silhouette shadow pinned to groundY (p.z), shrinking/fading on jump & aligned on slope
    drawSilhouetteShadow(this.ctx, img, sx, p.z, img.width * scale, img.height * scale, {
      facing: p.facing,
      yOffset: p.yOffset,
      slopeRad: this.getGroundSlopeRad(p.x),
      baseAlpha: 0.4,
      scaleY: -0.28,
      skewX: -0.36,
      footPadPx: footPad,
    });

    const chasmClipping = this.stage5ChasmDropTimer >= 1.0 && this.stage5ChasmDropTimer < 1.95 && p.yOffset > 0;
    if (chasmClipping) {
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.rect(0, 0, this.viewW, this.laneTop + 132);
      this.ctx.clip();
      this.ctx.globalAlpha = Math.max(0, 1 - (p.yOffset - 15) / 145);
    } else if (
      p.invulnTimer > 0 &&
      !(p.wakeGrace && p.wakeGrace > 0) &&
      p.state !== 'falling' &&
      p.state !== 'down' &&
      p.state !== 'recovery' &&
      !(p.state === 'kick' && p.soccerKickStep === 3) && // the bicycle kick's dodge frames
      !(p.dashInvuln && p.dashInvuln > 0) && // the shoulder-charge dash
      Math.floor(p.invulnTimer * 16) % 2 === 0
    ) {
      // blinks only for the respawn / join grace, never through a knockdown or get-up
      this.ctx.globalAlpha = 0.45;
    }

    this.drawSprite(img, sx, sy, scale, p.facing, p.hitFlash > 0, koRot);
    if (chasmClipping) {
      this.ctx.restore();
    }
    if (p.yOffset >= -6 && this.isInChitwanRiver(p.x, p.z)) {
      const lying = p.state === 'falling' || p.lives <= 0;
      this.drawWading(sx, p.z, ds, (lying ? 70 : 40) * ds, (lying ? 14 : 50) * ds, Math.abs(p.vx) + Math.abs(p.vz) > 5);
    }
    this.ctx.globalAlpha = 1;

    if (this.extraPlayers.length > 0) {
      const ctx = this.ctx;
      ctx.save();
      const tagY = sy - img.height * scale - 12;
      ctx.fillStyle = tagColor;
      ctx.fillRect(sx - 16, tagY - 12, 32, 15);
      ctx.fillStyle = '#09090b';
      ctx.font = 'bold 9px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(tagLabel, sx, tagY - 1);
      ctx.restore();
    }

    if (!isExtra && this.heroSurprisedTimer > 0) {
      const ctx = this.ctx;
      ctx.save();
      const by = sy - img.height * scale - 28;
      const msg =
        this.currentStage === 1
          ? 'WAIT... AN ALIEN?! A UFO JUST TOOK HIM! TO POKHARA!'
          : this.currentStage === 2
            ? 'ANOTHER ALIEN?! NEXT STOP: POKHARA CIYA CAFE!'
            : this.selectedFighter === 'saroj'
              ? 'THREE ALIEN CLONES?! TIME TO GRAB MY JACKET & MOMOS!'
              : 'ANOTHER UFO?! POKHARA & MY CHIYA SPOT ARE FINALLY SAFE!';
      ctx.font = 'bold 11px "Rajdhani", sans-serif';
      const bw = Math.min(this.viewW - 40, ctx.measureText(msg).width + 26);
      const bx = Math.max(bw / 2 + 12, Math.min(this.viewW - bw / 2 - 12, sx));
      ctx.fillStyle = '#fefce8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx - bw / 2, by - 28, bw, 34, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(msg, bx, by - 7);
      ctx.restore();
    } else if (this.heroThankTimer > 0) {
      const ctx = this.ctx;
      ctx.save();
      const by = sy - img.height * scale - 24;
      const bw = 270;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(sx - bw / 2, by - 26, bw, 32, 8);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 11px "Rajdhani", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText('THANK YOU, I OWE YOU A BIG ONE!', sx, by - 6);
      ctx.restore();
    }
  }

  private drawEnemy(en: Enemy): void {
    const ds = this.getDepthScale(en.z);
    if (this.isCaveCoBoss(en.type)) {
      this.drawCaveCoBoss(en, ds);
      return;
    }
    if (en.type === 'bhim') {
      this.drawBhim(en, ds);
      return;
    }
    if (en.type === 'monkey') {
      this.drawMonkey(en, ds);
      return;
    }
    if (en.type === 'gunner') {
      this.drawGunner(en, ds);
      return;
    }
    if (en.type === 'stalker') return; // (drawn by ironStalker.ts)
    if (en.machine) {
      this.drawMachineEnemy(en);
      return;
    }
    if (en.type === 'quesadilla1' || en.type === 'quesadilla2') {
      // Second encounter is the SAME Quesadilla (single-head sprites) wearing a taped-on fake second head
      const folder = 'quesadilla';
      const fire = en.state === 'special' ? fireBreathFrame(en.stateTimer) : -1;
      const frameFile =
        en.state === 'special'
          ? fire >= FIRE_END ? 'breath_end.png' : 'breath_body.png'
          : en.state === 'kick'
            ? 'q_04.png'
            : en.state === 'windup' && en.armor === 1
              ? 'q_05.png'
              : en.state === 'slam' || en.state === 'hurt' || en.state === 'falling' || en.state === 'down'
                ? 'q_06.png'
                : en.state === 'walk'
                  ? Math.floor(en.animTime * 6) % 2 === 0
                    ? 'q_01.png'
                    : 'q_02.png'
                  : 'q_01.png';
      const qImg = this.sprites.get(`${folder}/${frameFile}`) ?? getQuesadillaCanvas(en.type === 'quesadilla2', 'idle');
      const scale = 1.28 * ds; // ~2x Mahanayak height (~405px)
      const koRot = en.state === 'down' || en.state === 'falling' ? -Math.PI / 2 : 0;
      const footPad = koRot === 0 && isPicture(qImg) ? this.sprites.getBottomPad(qImg) * scale : 0;
      const sx = en.x - this.cameraX;
      const sy = en.z + en.yOffset * ds + footPad;
      drawSilhouetteShadow(this.ctx, qImg, sx, en.z, qImg.width * scale, qImg.height * scale, {
        facing: en.facing,
        yOffset: en.yOffset,
        slopeRad: this.getGroundSlopeRad(en.x),
        baseAlpha: 0.45,
        scaleY: -0.26,
        skewX: -0.34,
        footPadPx: footPad,
      });
      this.ctx.save();
      this.ctx.translate(sx, sy);
      this.ctx.scale(en.facing, 1);
      if (koRot !== 0) {
        this.ctx.rotate(koRot);
      }
      if (en.hitFlash > 0) {
        this.ctx.filter = 'brightness(2.0)';
      }
      this.ctx.drawImage(qImg, (-qImg.width * scale) / 2, -qImg.height * scale, qImg.width * scale, qImg.height * scale);
      if (en.type === 'quesadilla2' && isPicture(qImg)) {
        this.drawQuesadillaDisguise(frameFile, qImg.width, qImg.height, scale, en.animTime);
      }
      const fireImg = fire >= 0 ? this.sprites.get('quesadilla/breath_fire.png') : null;
      if (fireImg) {
        this.ctx.filter = 'none';
        this.ctx.drawImage(fireImg, fire * FIRE_W, 0, FIRE_W, FIRE_H, (-qImg.width / 2 + FIRE_AT[0]) * scale, (-qImg.height + FIRE_AT[1]) * scale, FIRE_W * scale, FIRE_H * scale);
      }
      this.ctx.restore();

      // Dynamic additive fire-breath bloom illuminating snow & fighters
      if (en.state === 'special') {
        const glow = getGraphicsSettings().bloomAndLighting ? getFireGlowTexture() : null;
        if (glow) {
          const ctx = this.ctx;
          // at the mouth, in the heart of the flame, and its light on the snow below
          const at = (px: number, py: number): [number, number] => [sx + en.facing * (px - qImg.width / 2) * scale, sy + (py - qImg.height) * scale];
          const [mouthX, mouthY] = at(412, 91), [midX, midY] = at(590, 160);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (0.34 + Math.random() * 0.08) * (fire < FIRE_END ? 1 : 0.75 - (fire - FIRE_END) * 0.3);
          if (fire < FIRE_END) ctx.drawImage(glow, mouthX - 75 * ds, mouthY - 75 * ds, 150 * ds, 150 * ds);
          if (fire > 1) {
            ctx.drawImage(glow, midX - 190 * ds, midY - 150 * ds, 380 * ds, 300 * ds);
            ctx.drawImage(glow, midX - 190 * ds, en.z - 60 * ds, 380 * ds, 120 * ds);
          }
          ctx.restore();
        }
      }
      return;
    }

    // getting up from a knockdown: the lying frame first, then the stagger frame as they come up
    const getUpK = HD_GOON[en.type] ? 0 : this.enemyGetUpK(en); // HD sheets carry their own get-up poses
    const vkHd = en.type === 'vickey';
    if (vkHd && en.vkLastState !== en.state) {
      en.vkLastState = en.state;
      en.vkAlt = !en.vkAlt; // jab / cross, face / body hit take turns
    }
    const fname = vkHd
      ? vickeyHdFrame(en.state, en.animTime, en.hp <= 0, en.vkAlt, getUpK)
      : getUpK > 0.45
        ? this.sprites.getEnemyFrame(en.type, 'hurt', 0.05, false, 0)
        : this.sprites.getEnemyFrame(en.type, en.state, en.animTime, en.hp <= 0, en.stateTimer);
    const img = this.sprites.getClean(fname);
    if (!img) return;
    const isBoss = en.type === 'vickey' || en.type === 'mahanayak';
    let baseScale: number;
    if (en.type === 'broccoli') {
      baseScale = this.getBroccoliBossScale();
    } else if (isBoss) {
      baseScale = en.type === 'vickey' ? VICKEY_HD_SCALE : 1.42;
    } else {
      const hdRef = HD_GOON[en.type];
      const refFrame = hdRef
        ? hdGoonFrame(hdRef, 1)
        : en.type === 'kala'
          ? 'kala/kala_01.png'
          : en.type === 'kalyani'
            ? 'kalyani/kalyani_01.png'
            : en.type === 'rekha'
              ? 'rekha/rekha_01.png'
              : en.type === 'champa'
                ? 'champa/champa_combat_01.png'
                : en.type === 'punk'
                  ? 'punk/punk_01.png'
                  : en.type === 'thug1'
                    ? 'exp_29.png' // Olive Jacket: own standing frame (shorter source art than enemy_01)
                    : en.type === 'thug2'
                      ? 'exp_16.png' // Heavyweight Hoodie
                      : en.type === 'thug3'
                        ? 'enemy_07.png' // Black Leather Jacket
                        : 'enemy_01.png';
      const fallbackScale = hdRef
        ? 0.51
        : en.type === 'kala'
          ? 1.7
          : en.type === 'kalyani'
            ? 1.35
            : en.type === 'rekha'
              ? 1.34
              : en.type === 'champa'
                ? 1.0
                : en.type === 'punk'
                  ? 1.12
                  : en.type === 'thug1'
                    ? 1.61
                    : en.type === 'thug2'
                      ? 1.36
                      : 1.26;
      baseScale = this.sprites.getStandardHumanScale(refFrame, fallbackScale) * (en.type === 'thug2' ? 1.06 : 1); // the Heavyweight stands a head taller
    }
    const scale = baseScale * ds * (HD_GOON[en.type] ? hdGoonPoseScale(fname) : 1);
    const walkBob = en.state === 'walk' && !vkHd ? Math.abs(Math.sin(en.animTime * 11)) * -4 : 0; // (the HD walk bobs itself)
    const attackOffset = vkHd
      ? 0
      : en.state === 'punch' ? en.facing * 14 * ds : en.state === 'windup' ? -en.facing * 6 * ds : 0;
    const koRot = en.type === 'mahanayak' && ((en.state === 'down' && getUpK <= 0.45) || en.state === 'falling') ? -Math.PI / 2 : 0;
    const footPad = koRot === 0 ? this.sprites.getBottomPad(img) * scale : 0;
    const sx = en.x - this.cameraX + attackOffset;
    const sy = en.z + en.yOffset * ds + walkBob + footPad;

    const flatKO = en.hp <= 0 && en.state === 'down' && (en.type === 'thug1' || en.type === 'thug3');
    {
      // Real-time projected silhouette shadow pinned to groundY (en.z), shrinking/fading on jump & aligned on slope
      // (skipped for the flat K.O. bodies: they lie on the road, nothing to project)
      if (!flatKO) drawSilhouetteShadow(this.ctx, img, sx, en.z, img.width * scale, img.height * scale, {
        facing: en.facing,
        yOffset: en.yOffset,
        slopeRad: this.getGroundSlopeRad(en.x),
        baseAlpha: 0.4,
        scaleY: -0.28,
        skewX: -0.36,
        footPadPx: footPad,
      });

      // dead bodies: mirror the K.O. sprite so the head points the way the body was knocked (not always the sprite's side)
      const headSide = en.hp <= 0 && en.state === 'down' && en.koDir ? KO_HEAD_SIDE[fname] : undefined;
      const drawFacing = headSide ? ((headSide * en.koDir!) as 1 | -1) : en.facing;
      this.drawSprite(img, sx, sy, scale, drawFacing, en.hitFlash > 0, koRot);
    }
    if (en.yOffset >= -6 && this.isInChitwanRiver(en.x, en.z)) {
      const lying = en.state === 'down';
      const big = isBoss ? 1.3 : 1;
      this.drawWading(sx, en.z, ds, (lying ? 70 : 40) * big * ds, (lying ? 14 : 50 * big) * ds, Math.abs(en.vx) + Math.abs(en.vz) > 5);
    }

    // Stylish "BOSS" crown badge above Boss head
    if (isBoss && en.hp > 0) {
      const badgeY = (sy - img.height * scale) - 22 + Math.sin(this.elapsed * 4.5) * 3;
      const bw = 76;
      const bh = 22;
      const ctx = this.ctx;
      ctx.save();
      // Glow
      ctx.shadowColor = 'rgba(239, 68, 68, 0.85)';
      ctx.shadowBlur = 10;
      const grad = ctx.createLinearGradient(sx - bw / 2, badgeY - bh, sx + bw / 2, badgeY);
      grad.addColorStop(0, '#991b1b');
      grad.addColorStop(0.5, '#dc2626');
      grad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - bw / 2, badgeY - bh, bw, bh, 6);
      ctx.fill();
      ctx.stroke();

      // Golden crown icon on left of badge
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#facc15';
      const cx = sx - 25;
      const cy = badgeY - 6;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy);
      ctx.lineTo(cx - 8, cy - 8);
      ctx.lineTo(cx - 3, cy - 4);
      ctx.lineTo(cx, cy - 10);
      ctx.lineTo(cx + 3, cy - 4);
      ctx.lineTo(cx + 8, cy - 8);
      ctx.lineTo(cx + 7, cy);
      ctx.closePath();
      ctx.fill();

      // "BOSS" text
      ctx.font = 'bold 10px "Press Start 2P", monospace';
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'left';
      ctx.fillText('BOSS', sx - 12, badgeY - 6);
      ctx.restore();

      // Comic shouting bubble when Vickey is speaking ("%#$%$#$" + skull icon)
      if (en.type === 'vickey' && this.sound.isBossVoicePlaying()) {
        const shakeX = Math.sin(this.elapsed * 34) * 2;
        const shakeY = Math.cos(this.elapsed * 28) * 1.5;
        const bblW = 136;
        const bblH = 34;
        const bx = Math.max(8, Math.min(this.viewW - bblW - 8, sx - bblW / 2 + shakeX));
        const by = Math.max(58, badgeY - bh - bblH - 14 + shakeY);

        ctx.save();
        // Spiky shouting speech bubble
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, bblW, bblH, 8);
        ctx.fill();
        ctx.stroke();

        // Pointer tail toward Vickey
        const tailX = Math.max(bx + 18, Math.min(bx + bblW - 18, sx));
        ctx.beginPath();
        ctx.moveTo(tailX - 7, by + bblH - 1);
        ctx.lineTo(tailX, by + bblH + 10);
        ctx.lineTo(tailX + 7, by + bblH - 1);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(tailX - 7, by + bblH);
        ctx.lineTo(tailX, by + bblH + 10);
        ctx.lineTo(tailX + 7, by + bblH);
        ctx.stroke();

        // Unreadable comic swear text "%#$%$#$"
        ctx.font = 'bold 11px "Press Start 2P", monospace';
        ctx.fillStyle = '#111827';
        ctx.textAlign = 'left';
        ctx.fillText('%#$%$#$', bx + 10, by + 23);

        // Crisp drawn skull icon on the right of the bubble
        const skX = bx + bblW - 22;
        const skY = by + 16;
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(skX, skY - 2, 7.5, Math.PI, 0, false);
        ctx.lineTo(skX + 7.5, skY + 2);
        ctx.lineTo(skX + 4.5, skY + 5);
        ctx.lineTo(skX + 4.5, skY + 8);
        ctx.lineTo(skX - 4.5, skY + 8);
        ctx.lineTo(skX - 4.5, skY + 5);
        ctx.lineTo(skX - 7.5, skY + 2);
        ctx.closePath();
        ctx.fill();
        // Eye sockets
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(skX - 2.8, skY - 1, 2, 0, Math.PI * 2);
        ctx.arc(skX + 2.8, skY - 1, 2, 0, Math.PI * 2);
        ctx.fill();
        // Teeth slits
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(skX - 2, skY + 5);
        ctx.lineTo(skX - 2, skY + 8);
        ctx.moveTo(skX + 2, skY + 5);
        ctx.lineTo(skX + 2, skY + 8);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawSprite(
    img: HTMLImageElement | HTMLCanvasElement,
    sx: number,
    sy: number,
    scale: number,
    facing: 1 | -1,
    flash: boolean,
    rotation = 0
  ): void {
    const dw = img.width * scale;
    const dh = img.height * scale;
    this.ctx.save();
    this.ctx.translate(sx, sy);
    this.ctx.scale(facing, 1);
    if (rotation !== 0) {
      this.ctx.translate(0, -22);
      this.ctx.rotate(rotation);
    }
    if (flash) {
      if (this.isMobilePortrait || this.isMacOS) {
        this.ctx.globalAlpha = 0.6;
      } else {
        this.ctx.filter = 'brightness(2.2) saturate(1.4)';
      }
    }
    this.ctx.drawImage(img, -dw / 2, -dh, dw, dh);
    this.ctx.restore();
  }

  private updateStreetTrash(dt: number): void {
    const minX = this.cameraX - 100;
    const maxX = this.cameraX + this.viewW + 140;
    const isStorm = this.weather.preset === 'rain';
    const windSpeed = isStorm ? -135 : -42;

    for (let i = this.streetTrash.length - 1; i >= 0; i--) {
      const t = this.streetTrash[i];
      if (t.kind === 'paper' || t.kind === 'leaf') {
        if (t.kind === 'leaf') t.spin = (t.spin ?? 0) + (t.vrot / (Math.PI * 2)) * (isStorm ? 1.9 : 1) * dt;
        t.x += (t.vx + windSpeed) * dt;
        t.y += (t.vy + Math.sin(this.elapsed * 4.5 + i * 1.7) * (isStorm ? 46 : 22)) * dt;
        t.rot += t.vrot * (isStorm ? 1.9 : 1) * dt;
        if (t.y < this.laneTop - 110) t.vy = Math.abs(t.vy) + 12;
        if (t.y > this.laneBottom - 6) t.vy = -Math.abs(t.vy) - 10;
      } else {
        // Rolling metallic can on the street ground
        t.x += (t.vx + windSpeed * 0.45) * dt;
        t.rot += ((t.vx + windSpeed * 0.45) / 8) * dt;
      }
      if (t.x < minX || t.x > maxX) {
        this.streetTrash.splice(i, 1);
      }
    }

    let paperCount = 0;
    let canCount = 0;
    for (const t of this.streetTrash) {
      if (t.kind === 'paper' || t.kind === 'leaf') paperCount++;
      else if (t.kind === 'can') canCount++;
    }
    // the snowy Final Stage (Himalayas) has no wind-blown leaves or papers at all
    const snowy = this.currentStage === 5;
    if (!snowy) ensureWindLeaves();
    // 95% of the wind particles are 3D leaves, 5% the old newspapers (all papers only if the leaves can't load)
    const leafKinds = windLeavesReady() ? windLeafKinds() : 0;
    const asLeaf = leafKinds > 0 && Math.random() >= 0.05;
    if (!snowy && paperCount < 8 && Math.random() < dt * (isStorm ? 2.8 : 1.5) && (asLeaf || leafKinds > 0 || !windLeavesPending())) {
      const colors = ['#f8fafc', '#f1f5f9', '#fef3c7', '#e2e8f0'];
      this.streetTrash.push({
        kind: asLeaf ? 'leaf' : 'paper',
        leafKind: Math.floor(Math.random() * Math.max(1, leafKinds)),
        spin: Math.random(),
        size: 24 + Math.random() * 14,
        x: this.cameraX + this.viewW + 30 + Math.random() * 80,
        y: this.laneTop - 55 + Math.random() * (this.laneBottom - this.laneTop + 35),
        vx: -24 - Math.random() * 34,
        vy: -14 + Math.random() * 28,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 5.2,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
    if (canCount < 2 && Math.random() < dt * 0.35) {
      const canColors = ['#dc2626', '#2563eb', '#16a34a', '#eab308'];
      const fromRight = Math.random() < 0.72;
      this.streetTrash.push({
        kind: 'can',
        x: fromRight ? this.cameraX + this.viewW + 24 : this.cameraX - 24,
        y: this.laneTop + 16 + Math.random() * Math.max(24, this.laneBottom - this.laneTop - 28),
        vx: fromRight ? -(18 + Math.random() * 24) : 16 + Math.random() * 20,
        vy: 0,
        rot: Math.random() * Math.PI * 2,
        vrot: 0,
        color: canColors[Math.floor(Math.random() * canColors.length)],
      });
    }
  }

  private drawStreetTrash(): void {
    if (this.streetTrash.length === 0) return;
    const ctx = this.ctx;
    for (const t of this.streetTrash) {
      const sx = t.x - this.cameraX;
      if (sx < -40 || sx > this.viewW + 40) continue;
      ctx.save();
      if (t.kind === 'leaf') {
        ctx.restore();
        drawWindLeaf(ctx, t.leafKind ?? 0, t.spin ?? 0, sx, t.y, t.size ?? 22);
        continue;
      }
      ctx.translate(sx, t.y);
      if (t.kind === 'paper') {
        ctx.rotate(t.rot);
        ctx.fillStyle = t.color;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.moveTo(-10, -7);
        ctx.lineTo(11, -6);
        ctx.lineTo(9, 7);
        ctx.lineTo(-11, 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.75)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        // Newspaper headline & text columns
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.fillRect(-7, -4.5, 14, 2);
        ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
        ctx.fillRect(-7, -1, 6, 1.3);
        ctx.fillRect(1, -1, 6, 1.3);
        ctx.fillRect(-7, 2, 6, 1.3);
        ctx.fillRect(1, 2, 6, 1.3);
      } else {
        // Ground shadow under rolling can
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 5, 8, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(t.rot);
        ctx.fillStyle = t.color;
        ctx.fillRect(-6, -4, 12, 8);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-6, -4, 2.5, 8);
        ctx.fillRect(3.5, -4, 2.5, 8);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(-2, -3, 4, 2);
      }
      ctx.restore();
    }
  }

  /** Classic arcade CONTINUE? screen (1-player): huge 9..0 countdown dead-centre with a pulsing prompt. */
  private drawArcadeContinueOverlay(cont: { timer: number }, isKb: boolean): void {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const cx = w / 2;
    const cy = h / 2;
    const sec = Math.max(0, Math.min(9, Math.floor(cont.timer)));
    const frac = cont.timer - Math.floor(cont.timer); // 1 -> 0 within each second
    const compact = w < 700;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // CONTINUE?
    ctx.font = `bold ${compact ? 26 : 44}px "Press Start 2P", monospace`;
    ctx.lineWidth = compact ? 6 : 9;
    ctx.strokeStyle = '#000000';
    ctx.strokeText('CONTINUE?', cx, cy - (compact ? 120 : 170));
    ctx.fillStyle = '#facc15';
    ctx.fillText('CONTINUE?', cx, cy - (compact ? 120 : 170));
    // Huge number: punches in at the start of each second
    const pop = 1 + Math.max(0, frac - 0.75) * 1.6;
    const size = Math.round((compact ? 120 : 190) * pop);
    ctx.font = `bold ${size}px "Press Start 2P", monospace`;
    ctx.lineWidth = compact ? 10 : 16;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(String(sec), cx, cy + 6);
    ctx.fillStyle = sec <= 3 ? '#ef4444' : '#ffffff';
    ctx.shadowColor = sec <= 3 ? 'rgba(239, 68, 68, 0.8)' : 'rgba(56, 189, 248, 0.7)';
    ctx.shadowBlur = 24;
    ctx.fillText(String(sec), cx, cy + 6);
    ctx.shadowBlur = 0;
    // Prompt
    if (Math.floor(this.elapsed * 2.5) % 2 === 0) {
      ctx.font = `bold ${compact ? 10 : 16}px "Press Start 2P", monospace`;
      ctx.lineWidth = 5;
      const touch = this.isMobilePortrait || window.matchMedia('(hover: none) and (pointer: coarse)').matches;
      const prompt = touch ? 'TAP II TO CONTINUE' : isKb ? 'PRESS ENTER TO CONTINUE' : 'PRESS START TO CONTINUE';
      ctx.strokeText(prompt, cx, cy + (compact ? 110 : 160));
      ctx.fillStyle = '#4ade80';
      ctx.fillText(prompt, cx, cy + (compact ? 110 : 160));
    }
    ctx.restore();
  }

  private drawSlotContinueCard(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    color: string,
    isKb: boolean,
    cont: { phase: 'countdown' | 'hero_select' | 'game_over'; timer: number; heroIdx: number }
  ): void {
    ctx.save();
    ctx.fillStyle = cont.phase === 'game_over' ? 'rgba(24, 8, 12, 0.94)' : 'rgba(12, 9, 20, 0.94)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = cont.phase === 'game_over' ? '#ef4444' : '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    if (cont.phase === 'game_over') {
      // Skull Game Over icon on the left
      const skX = x + 28;
      const skY = y + h / 2 - 2;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(skX, skY - 3, 12, Math.PI, 0, false);
      ctx.lineTo(skX + 12, skY + 3);
      ctx.lineTo(skX + 7, skY + 8);
      ctx.lineTo(skX + 7, skY + 13);
      ctx.lineTo(skX - 7, skY + 13);
      ctx.lineTo(skX - 7, skY + 8);
      ctx.lineTo(skX - 12, skY + 3);
      ctx.closePath();
      ctx.fill();
      // Eye sockets
      ctx.fillStyle = '#18080c';
      ctx.beginPath();
      ctx.arc(skX - 4.5, skY - 1, 3, 0, Math.PI * 2);
      ctx.arc(skX + 4.5, skY - 1, 3, 0, Math.PI * 2);
      ctx.fill();
      // Teeth slits
      ctx.strokeStyle = '#18080c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(skX - 3, skY + 8);
      ctx.lineTo(skX - 3, skY + 13);
      ctx.moveTo(skX, skY + 8);
      ctx.lineTo(skX, skY + 13);
      ctx.moveTo(skX + 3, skY + 8);
      ctx.lineTo(skX + 3, skY + 13);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.font = w < 260 ? 'bold 10px "Press Start 2P", monospace' : 'bold 13px "Press Start 2P", monospace';
      ctx.fillStyle = '#ef4444';
      ctx.fillText(`${label} GAME OVER`, x + 50, y + h / 2 - 2);
      ctx.font = w < 260 ? '7px "Press Start 2P", monospace' : '8px "Press Start 2P", monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('OUT OF GAME', x + 50, y + h / 2 + 16);
      ctx.restore();
      return;
    }

    if (cont.phase === 'countdown') {
      const sec = Math.max(0, Math.min(9, Math.floor(cont.timer)));
      ctx.font = w < 260 ? 'bold 10px "Press Start 2P", monospace' : 'bold 12px "Press Start 2P", monospace';
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.fillText(`${label} CONTINUE?`, x + 10, y + 26);

      ctx.font = w < 260 ? 'bold 20px "Press Start 2P", monospace' : 'bold 26px "Press Start 2P", monospace';
      ctx.fillStyle = sec <= 3 ? '#ef4444' : '#38bdf8';
      ctx.textAlign = 'right';
      ctx.fillText(String(sec), x + w - 14, y + 36);

      if (Math.floor(this.elapsed * 2.5) % 2 === 0) {
        ctx.font = w < 260 ? '8px "Press Start 2P", monospace' : '9px "Press Start 2P", monospace';
        ctx.fillStyle = '#4ade80';
        ctx.textAlign = 'center';
        ctx.fillText(isKb ? 'PRESS ENTER TO CONTINUE' : 'PRESS START TO CONTINUE', x + w / 2, y + h - 14);
      }
    } else {
      const roster: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];
      const heroId = roster[cont.heroIdx % roster.length];
      const heroName = (CHARACTER_STORIES[heroId]?.displayName ?? heroId.toUpperCase()).slice(0, w < 260 ? 8 : 12);
      const portrait = this.getPortraitForFighter(heroId);
      const pSize = h - 20;
      if (portrait.complete && portrait.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + 8, y + 10, pSize, pSize, 5);
        ctx.clip();
        drawTalkingPortrait(ctx, portrait, portrait.naturalWidth, portrait.naturalHeight, x + 8, y + 10, pSize, pSize, undefined, 0, '#0b1220');
        ctx.restore();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 8, y + 10, pSize, pSize);
      }
      const tx = x + pSize + 18;
      ctx.textAlign = 'left';
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.fillStyle = color;
      ctx.fillText(`${label} SELECT HERO`, tx, y + 22);
      ctx.font = w < 260 ? 'bold 9px "Press Start 2P", monospace' : 'bold 11px "Press Start 2P", monospace';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`▲▼ ${heroName}`, tx, y + 43);
      ctx.font = '7px "Press Start 2P", monospace';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(isKb ? 'ENTER / Z: FIGHT' : 'A / START: FIGHT', tx, y + h - 12);
    }
    ctx.restore();
  }

  private drawArcadeHud(): void {
    const ctx = this.ctx;
    const p = this.player;
    const w = this.viewW;
    const h = this.viewH;
    const compact = this.isMobilePortrait;

    if (this.flyCameraMode) {
      ctx.save();
      const pillW = Math.min(w - 24, 680);
      const pillX = (w - pillW) / 2;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      this.fillRoundedRect(ctx, pillX, 12, pillW, 34, 8);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      this.strokeRoundedRect(ctx, pillX, 12, pillW, 34, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.font = compact ? '8px "Press Start 2P", monospace' : '10px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `FLY CAM  X:${Math.round(this.cameraX)}  Y:${Math.round(this.cameraY)}  •  ARROWS/WASD  •  SHIFT=FAST  •  P/ESC/START=PAUSE`,
        w / 2,
        34
      );
      ctx.restore();
      if (this.paused) this.drawPauseOverlay(ctx, w, h, compact); // fly cam skips the HUD, never the pause menu
      return;
    }

    const extraCount = this.extraPlayers.length;
    const isMulti3Plus = !compact && extraCount >= 2;
    const boss = this.enemies.find((e) => e.type === 'broccoli') ?? this.enemies.find((e) => this.isBossType(e.type));
    const machineBoss = boss ? undefined : this.enemies.find((e) => (e.machine || e.type === 'stalker') && e.hp > 0);

    if (isMulti3Plus) {
      const allEntries = this.getAllPlayerEntries();
      const colors = ['#facc15', '#38bdf8', '#22c55e', '#f472b6'];
      const gap = 8;
      const cardW = Math.floor((w - 24 - (allEntries.length - 1) * gap) / allEntries.length);
      allEntries.forEach(({ p: pl, fighter, label, slot }, idx) => {
        const cx = 12 + idx * (cardW + gap);
        const col = colors[idx % colors.length];
        const cont = pl.lives <= 0 ? this.slotContinues.get(pl) : undefined;
        if (cont) {
          const isKb = slot ? slot.device === 'keyboard' : this.p1ActiveBrand === 'keyboard';
          this.drawSlotContinueCard(ctx, cx, 10, cardW, 72, label, col, isKb, cont);
          return;
        }
        ctx.fillStyle = 'rgba(12, 9, 20, 0.82)';
        ctx.fillRect(cx, 10, cardW, 72);
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, 10, cardW, 72);

        const pName = CHARACTER_STORIES[fighter]?.displayName ?? fighter.toUpperCase();
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = col;
        ctx.fillText(`${label} ${pName.slice(0, 7)} x${pl.lives}`, cx + 8, 28);

        ctx.font = '9px "Press Start 2P", monospace';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'right';
        ctx.fillText(`${String(pl.score).padStart(6, '0')}`, cx + cardW - 8, 28);
        ctx.textAlign = 'left';

        const barW = cardW - 74;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx + 8, 36, barW, 12);
        const ratio = Math.max(0, pl.hp / pl.maxHp);
        ctx.fillStyle = ratio > 0.35 ? col : '#ef4444';
        ctx.fillRect(cx + 8, 36, barW * ratio, 12);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 8, 36, barW, 12);

        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(`KO:${pl.koCount}`, cx + 14 + barW, 46);

        ctx.fillStyle = pl.specialUses > 0 ? this.specialTierColor(pl) : '#64748b';
        ctx.fillText(`LV${pl.specialTier ?? 1} x${pl.specialUses}`, cx + 8, 68);

        const brand = slot ? slot.brand : this.p1ActiveBrand;
        const padIdx = slot ? (slot.device.startsWith('gamepad') ? Number(slot.device.slice(7)) || 0 : -1) : this.p1ActivePadIndex;
        const devLabel =
          brand === 'keyboard' || padIdx < 0
            ? 'KB'
            : padShortName(padIdx) ?? brandLabel(brand);
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'right';
        ctx.fillText(devLabel, cx + cardW - 8, 68);
        ctx.textAlign = 'left';
      });

      const mins = Math.floor(this.elapsed / 60);
      const secs = String(Math.floor(this.elapsed % 60)).padStart(2, '0');
      ctx.textAlign = 'center';
      ctx.font = '10px "Press Start 2P", monospace';
      ctx.fillStyle = '#fde68a';
      const stageLabel = this.getStageHudLabel();
      this.drawHudLabelBacking(ctx, `${stageLabel}  ${mins}:${secs}`, w / 2, 98, 10);
      ctx.fillText(`${stageLabel}  ${mins}:${secs}`, w / 2, 98);
      ctx.textAlign = 'left';
    } else {
      // Top-left Player HUD
      const hudW = compact ? w - 24 : 420;
      const p1Cont = p.lives <= 0 ? this.slotContinues.get(p) : undefined;
      if (p1Cont) {
        this.drawSlotContinueCard(ctx, 12, 12, hudW, 74, 'P1', '#facc15', this.p1ActiveBrand === 'keyboard', p1Cont);
        if (p1Cont.phase === 'countdown' && this.getActivePlayerCount() === 1) {
          this.drawArcadeContinueOverlay(p1Cont, this.p1ActiveBrand === 'keyboard');
        }
      } else {
        ctx.fillStyle = 'rgba(12, 9, 20, 0.78)';
        ctx.fillRect(12, 12, hudW, 74);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.strokeRect(12, 12, hudW, 74);

        ctx.font = compact ? '11px "Press Start 2P", monospace' : '13px "Press Start 2P", monospace';
        ctx.fillStyle = '#facc15';
        const p1Name = CHARACTER_STORIES[this.selectedFighter]?.displayName ?? this.selectedFighter.toUpperCase();
        ctx.fillText(`${p1Name} x${p.lives}`, 24, 34);

        ctx.font = compact ? '10px "Press Start 2P", monospace' : '11px "Press Start 2P", monospace';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'right';
        ctx.fillText(`SCORE ${String(p.score).padStart(6, '0')}`, 12 + hudW - 14, 34);
        ctx.textAlign = 'left';

        // Health bar
        const hpW = compact ? hudW - 125 : 260;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(24, 44, hpW, 14);
        const hpRatio = Math.max(0, p.hp / p.maxHp);
        ctx.fillStyle = hpRatio > 0.35 ? '#22c55e' : '#ef4444';
        ctx.fillRect(24, 44, hpW * hpRatio, 14);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(24, 44, hpW, 14);

        // Police Special uses remaining (3 per stage)
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = p.specialUses > 0 ? this.specialTierColor(p) : '#64748b';
        ctx.fillText(`SP LV.${p.specialTier ?? 1} x${p.specialUses}`, 24, 75);

        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(`KO:${p.koCount}`, 24 + hpW + 12, 56);
      }

      // P1 Active Device Icon Strip on PC (bigger & clearer in 2P mode too)
      if (!compact) {
        ctx.save();
        ctx.fillStyle = 'rgba(12, 9, 20, 0.8)';
        ctx.fillRect(12, 90, 290, 32);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(12, 90, 290, 32);
        ctx.font = 'bold 10px "Press Start 2P", monospace';
        ctx.fillStyle = '#e2e8f0';
        if (this.p1ActiveBrand === 'keyboard') {
          ctx.fillText('P1 KB: Z X C A', 22, 111);
        } else {
          ctx.fillText(`P1 ${brandLabel(this.p1ActiveBrand)}:`, 22, 111);
          drawGamepadButtonIcon(ctx, 134, 106, this.p1ActiveBrand, 'punch', 11);
          drawGamepadButtonIcon(ctx, 162, 106, this.p1ActiveBrand, 'kick', 11);
          drawGamepadButtonIcon(ctx, 190, 106, this.p1ActiveBrand, 'jump', 11);
          drawGamepadButtonIcon(ctx, 218, 106, this.p1ActiveBrand, 'special', 11);
        }
        ctx.restore();
      }

      // Stage & Timer
      const mins = Math.floor(this.elapsed / 60);
      const secs = String(Math.floor(this.elapsed % 60)).padStart(2, '0');
      ctx.textAlign = 'center';
      ctx.font = compact ? '10px "Press Start 2P", monospace' : '11px "Press Start 2P", monospace';
      ctx.fillStyle = '#fde68a';
      const stageLabel = this.getStageHudLabel();
      this.drawHudLabelBacking(ctx, `${stageLabel}  ${mins}:${secs}`, w / 2, compact ? 106 : 32, compact ? 10 : 11);
      ctx.fillText(`${stageLabel}  ${mins}:${secs}`, w / 2, compact ? 106 : 32);
      ctx.textAlign = 'left';

      // Top-right P2 HUD (when P2 is active in 2P Local Co-op)
      const p2 = this.player2;
      if (p2 && !compact) {
        const p2X = w - hudW - 12;
        const p2Cont = p2.lives <= 0 ? this.slotContinues.get(p2) : undefined;
        if (p2Cont) {
          this.drawSlotContinueCard(ctx, p2X, 12, hudW, 74, 'P2', '#38bdf8', this.p2ActiveBrand === 'keyboard', p2Cont);
        } else {
          ctx.fillStyle = 'rgba(12, 9, 20, 0.78)';
          ctx.fillRect(p2X, 12, hudW, 74);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.strokeRect(p2X, 12, hudW, 74);

          ctx.font = '13px "Press Start 2P", monospace';
          ctx.fillStyle = '#38bdf8';
          const p2Name = CHARACTER_STORIES[this.p2Fighter]?.displayName ?? this.p2Fighter.toUpperCase();
          ctx.fillText(`P2 ${p2Name} x${p2.lives}`, p2X + 12, 34);

          ctx.font = '11px "Press Start 2P", monospace';
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'right';
          ctx.fillText(`SCORE ${String(p2.score).padStart(6, '0')}`, p2X + hudW - 14, 34);
          ctx.textAlign = 'left';

          const hpW = 260;
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(p2X + 12, 44, hpW, 14);
          const p2Ratio = Math.max(0, p2.hp / p2.maxHp);
          ctx.fillStyle = p2Ratio > 0.35 ? '#38bdf8' : '#ef4444';
          ctx.fillRect(p2X + 12, 44, hpW * p2Ratio, 14);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(p2X + 12, 44, hpW, 14);

          ctx.font = '10px "Press Start 2P", monospace';
          ctx.fillStyle = p2.specialUses > 0 ? this.specialTierColor(p2) : '#64748b';
          ctx.fillText(`SP LV.${p2.specialTier ?? 1} x${p2.specialUses}`, p2X + 12, 75);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillText(`KO:${p2.koCount}`, p2X + 12 + hpW + 12, 56);
        }

        // P2 Active Device Icon Strip (bigger & clearer)
        ctx.save();
        ctx.fillStyle = 'rgba(12, 9, 20, 0.8)';
        ctx.fillRect(w - 302, 90, 290, 32);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(w - 302, 90, 290, 32);
        ctx.font = 'bold 10px "Press Start 2P", monospace';
        ctx.fillStyle = '#e2e8f0';
        if (this.p2ActiveBrand === 'keyboard') {
          ctx.fillText('P2 KB: Z X C A', w - 292, 111);
        } else {
          ctx.fillText(`P2 ${brandLabel(this.p2ActiveBrand)}:`, w - 292, 111);
          drawGamepadButtonIcon(ctx, w - 180, 106, this.p2ActiveBrand, 'punch', 11);
          drawGamepadButtonIcon(ctx, w - 152, 106, this.p2ActiveBrand, 'kick', 11);
          drawGamepadButtonIcon(ctx, w - 124, 106, this.p2ActiveBrand, 'jump', 11);
          drawGamepadButtonIcon(ctx, w - 96, 106, this.p2ActiveBrand, 'special', 11);
        }
        ctx.restore();
      }
    }

    // Final Fight-style Enemy Health Bar below Player HUD (P1 on left, P2 on right)
    const drawTargetBar = (
      target: { id: string; name: string; hp: number; maxHp: number; isBoss: boolean; timer: number } | null,
      bx: number,
      by: number,
      bw: number,
      accentColor: string
    ) => {
      if (!target) return;
      if (compact && target.isBoss && boss) return;
      const live = this.enemies.find((e) => e.id === target.id);
      const curHp = live ? Math.max(0, live.hp) : target.hp;
      const ratio = Math.max(0, Math.min(1, curHp / target.maxHp));
      const bh = compact ? 34 : 38;

      ctx.save();
      ctx.fillStyle = 'rgba(12, 9, 20, 0.84)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, bw, bh);

      ctx.font = compact ? '8px "Press Start 2P", monospace' : '9px "Press Start 2P", monospace';
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'left';
      ctx.fillText(target.name, bx + 8, by + (compact ? 13 : 14));

      const barX = bx + 8;
      const barY = by + (compact ? 18 : 20);
      const innerW = bw - 16;
      const barH = compact ? 9 : 11;
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(barX, barY, innerW, barH);
      ctx.fillStyle = ratio > 0.35 ? '#f97316' : '#ef4444';
      ctx.fillRect(barX, barY, innerW * ratio, barH);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(barX, barY, innerW, barH);
      ctx.restore();
    };

    if (compact) {
      drawTargetBar(this.p1TargetEnemy, 12, boss ? 186 : 116, Math.min(w - 24, 300), '#f97316');
    } else if (isMulti3Plus) {
      drawTargetBar(this.p1TargetEnemy, 12, 106, 260, '#f97316');
      drawTargetBar(this.p2TargetEnemy, w - 272, 106, 260, '#38bdf8');
    } else {
      drawTargetBar(this.p1TargetEnemy, 12, 126, 290, '#f97316');
      if (this.player2) {
        drawTargetBar(this.p2TargetEnemy, w - 302, 126, 290, '#38bdf8');
      }
    }

    if (boss) {
      const bHudW = compact ? w - 24 : 430;
      const bHudX = compact ? 12 : this.extraPlayers.length > 0 ? (w - bHudW) / 2 : w - 446;
      const bHudY = compact ? 116 : isMulti3Plus ? 106 : this.extraPlayers.length > 0 ? 48 : 14;
      ctx.fillStyle = 'rgba(12, 9, 20, 0.85)';
      ctx.fillRect(bHudX, bHudY, bHudW, 64);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(bHudX, bHudY, bHudW, 64);

      ctx.font = compact ? '10px "Press Start 2P", monospace' : '12px "Press Start 2P", monospace';
      ctx.fillStyle = '#fca5a5';
      ctx.textAlign = 'right';
      const bossHudTitle =
        this.currentStage === 5
          ? boss.type === 'broccoli'
            ? 'BROCCOLI - ICY CAVE'
            : boss.type === 'quesadilla1'
            ? 'QUESADILLA - HIMALAYAS'
            : 'TWO-HEADED QUESADILLA - MUSTANG'
          : this.currentStage === 4
            ? 'MAHANAYAK - CHITWAN'
            : this.currentStage === 3
              ? 'VICKEY CLONE #3 - ROOFTOP'
              : this.currentStage === 2
                ? 'VICKEY TWIN - POKHARA'
                : 'VICKEY - PALACE WARDEN';
      ctx.fillText(bossHudTitle, bHudX + bHudW - 14, bHudY + 22);
      ctx.textAlign = 'left';

      const bw = bHudW - 28;
      const bx = bHudX + 14;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, bHudY + 32, bw, 18);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(bx, bHudY + 32, bw * Math.max(0, boss.hp / boss.maxHp), 18);
      ctx.strokeStyle = '#facc15';
      ctx.strokeRect(bx, bHudY + 32, bw, 18);
      this.drawCaveDuoBars(ctx, bHudX, bHudY + 70, bHudW, compact);
    } else if (machineBoss) {
      this.drawMachineHud(ctx, machineBoss, compact, isMulti3Plus);
    }
    if (this.machineBannerT > 0) this.drawMachineBanner(ctx, w, h, compact);

    // Top-of-screen P2 / P3 / P4 Press Start prompts & Hero Select cards on PC (or "INSERT COIN" on Mobile)
    if (compact) {
      if (!this.player2 && Math.floor(this.elapsed * 2.4) % 2 === 0) {
        ctx.save();
        ctx.font = '9px "Press Start 2P", monospace';
        ctx.textAlign = 'right';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 3;
        ctx.strokeText('INSERT COIN', w - 26, 75);
        ctx.fillStyle = '#fde047';
        ctx.fillText('INSERT COIN', w - 26, 75);
        ctx.restore();
      }
    } else {
      this.drawJoinSlots(ctx, w, 44, !boss && !machineBoss);
    }

    // Flashing GO -> Arrow:
    // - Stage 3 Street once elevator door opens: point directly to street elevator door
    // - Stage 3 Elevator while going up: point UP; once arrived on rooftop & door opens: point to exit door
    const stage3DoorOpen =
      this.currentStage === 3 &&
      this.stage3Phase === 'street' &&
      Boolean(this.waves[0]?.cleared && this.waves[1]?.cleared) &&
      this.stage3Elevator.mode === 'none' &&
      this.stage3Elevator.doorOpen > 0.35 &&
      !this.heroesInCinematic(); // (no GO during the final-KO cinematic)
    const stage3ElevPhase = this.currentStage === 3 && this.stage3Phase === 'elevator' && !this.heroesInCinematic();

    if (stage3DoorOpen && Math.floor(this.elapsed * 7) % 2 === 0) {
      const doorScreenX = 850 - this.cameraX;
      ctx.save();
      ctx.font = compact ? '18px "Press Start 2P", monospace' : '24px "Press Start 2P", monospace';
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 5;
      if (doorScreenX > w - 40) {
        ctx.textAlign = 'right';
        ctx.strokeText('GO ▶', w - 28, compact ? 220 : 155);
        ctx.fillText('GO ▶', w - 28, compact ? 220 : 155);
      } else if (doorScreenX < 40) {
        ctx.textAlign = 'left';
        ctx.strokeText('◀ GO', 28, compact ? 220 : 155);
        ctx.fillText('◀ GO', 28, compact ? 220 : 155);
      } else {
        const clampedX = Math.max(80, Math.min(w - 80, doorScreenX));
        const arrowY = Math.max(85, this.laneTop - 95);
        ctx.textAlign = 'center';
        ctx.strokeText('GO ▼', clampedX, arrowY);
        ctx.fillText('GO ▼', clampedX, arrowY);
      }
      ctx.restore();
    } else if (stage3ElevPhase && Math.floor(this.elapsed * 7) % 2 === 0) {
      const elevDoorOpen = this.stage3Elevator.mode === 'arrived' && this.stage3Elevator.doorOpen > 0.35;
      const elevRidingUp = this.stage3Elevator.mode === 'riding' && this.goArrowTimer > 0;
      if (elevDoorOpen || elevRidingUp) {
        ctx.save();
        ctx.font = compact ? '18px "Press Start 2P", monospace' : '24px "Press Start 2P", monospace';
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#b91c1c';
        ctx.lineWidth = 5;
        ctx.textAlign = 'center';
        const gy = elevDoorOpen ? Math.max(95, this.laneTop - 95) : compact ? 180 : 130;
        ctx.strokeText('GO ▲', w / 2, gy);
        ctx.fillText('GO ▲', w / 2, gy);
        ctx.restore();
      }
    } else if (!stage3DoorOpen && !stage3ElevPhase && this.goArrowTimer > 0 && Math.floor(this.elapsed * 7) % 2 === 0) {
      ctx.save();
      ctx.font = compact ? '20px "Press Start 2P", monospace' : '26px "Press Start 2P", monospace';
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 5;
      ctx.textAlign = 'right';
      ctx.strokeText('GO ▶', w - 28, compact ? 220 : 155);
      ctx.fillText('GO ▶', w - 28, compact ? 220 : 155);
      ctx.restore();
    }

    // Boss Siren & Intro Banner
    if (this.bossBannerTimer > 0) {
      const sirenColor = Math.floor(this.elapsed * 8) % 2 === 0 ? 'rgba(220, 38, 38, 0.92)' : 'rgba(29, 78, 216, 0.92)';
      // Flashing siren beacons at top corners
      ctx.fillStyle = sirenColor;
      ctx.beginPath();
      ctx.arc(36, 108, 14, 0, Math.PI * 2);
      ctx.arc(w - 36, 108, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
      ctx.fillRect(0, h * 0.28, w, 84);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, h * 0.28, w, 84);
      ctx.textAlign = 'center';
      ctx.font = compact ? '11px "Press Start 2P", monospace' : '18px "Press Start 2P", monospace';
      ctx.fillStyle = '#facc15';
      const bannerTitle =
        this.currentStage === 5 && this.stage5CavePhase === 'cave_fight'
          ? 'HERE COMES THE TRUE FINAL BOSS - BROCCOLI'
          : this.currentStage === 2
            ? 'HERE COMES THE BOSS - VICKEY TWIN CLONE'
            : this.currentStage === 4
            ? 'HERE COMES THE BOSS - MAHANAYAK'
            : 'HERE COMES THE BOSS - VICKEY SHRESTHA';
      ctx.fillText(bannerTitle, w / 2, h * 0.28 + 50);
      ctx.textAlign = 'left';
    }

    if (this.oneHitKillMode || this.oneHitMinionsMode) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = compact ? '9px "Press Start 2P", monospace' : '10px "Press Start 2P", monospace';
      ctx.fillStyle = '#facc15';
      ctx.fillText(this.oneHitKillMode ? 'DEV: 1-HIT KILL + INVINCIBLE' : 'DEV: 1-HIT KILL (NON-BOSS) + INVINCIBLE', w / 2, compact ? 122 : 50);
      ctx.restore();
    }

    if (this.noBackupBannerTimer > 0) {
      const alpha = Math.min(1, this.noBackupBannerTimer * 2.5);
      const pulse = 0.85 + Math.sin(this.elapsed * 18) * 0.15;
      const bw = compact ? Math.min(w - 24, 340) : 470;
      const bh = compact ? 44 : 52;
      const bx = (w - bw) / 2;
      // phones: below the boss bars (the icy cave stacks Broccoli's bar and the duo's two bars under the HUD)
      const by = compact ? Math.max(116, Math.round(h * 0.29)) : 98;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.textAlign = 'center';
      ctx.font = compact ? 'bold 10px "Press Start 2P", monospace' : 'bold 13px "Press Start 2P", monospace';
      ctx.fillStyle = '#f87171';
      ctx.fillText('Cannot call Backup from here', w / 2, by + bh * 0.62);
      ctx.restore();
    }

    if (this.fightBannerTimer > 0) {
      ctx.save();
      const pulse = 1 + Math.sin(this.elapsed * 24) * 0.08;
      ctx.translate(w / 2, h * 0.44);
      ctx.scale(pulse, pulse);
      ctx.textAlign = 'center';
      ctx.font = compact ? 'bold 28px "Press Start 2P", monospace' : 'bold 44px "Press Start 2P", monospace';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 8;
      ctx.strokeText('FIGHT!', 0, 0);
      ctx.fillStyle = '#facc15';
      ctx.fillText('FIGHT!', 0, 0);
      ctx.restore();
    }

    if (this.stageTransitionTimer > 0) this.drawStageClearBanner(ctx, w, h, compact);

    if (this.stageIntroCutscene) {
      this.renderStageIntroCutscene(ctx, w, h, compact);
    }

    if (this.bossCutscene) {
      this.renderBossCutscene(ctx, w, h, compact);
    }

    if (this.paused) this.drawPauseOverlay(ctx, w, h, compact);

    // Bottom Control Prompts Bar (desktop only, and ONLY when at least one player is using Keyboard)
    const isTouchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    const anyUsingKeyboard =
      this.p1ActiveBrand === 'keyboard' ||
      this.extraPlayers.some((s) => s.brand === 'keyboard') ||
      this.pendingJoins.some((pj) => pj.device === 'keyboard');
    if (!compact && !isTouchDevice && anyUsingKeyboard && !this.paused) {
      ctx.fillStyle = 'rgba(9, 7, 15, 0.84)';
      ctx.fillRect(0, h - 34, w, 34);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, h - 34);
      ctx.lineTo(w, h - 34);
      ctx.stroke();

      const prompts = [
        { key: 'ARROWS', label: 'MOVE', active: false },
        { key: 'Z', label: 'PUNCH', active: false },
        { key: 'X', label: 'KICK', active: false },
        { key: 'C', label: 'JUMP', active: false },
        { key: 'A', label: 'SPECIAL', active: false },
        { key: 'P', label: 'PAUSE', active: false },
        { key: 'M', label: this.sound.muted ? 'UNMUTE' : 'MUTE', active: false },
      ];

      ctx.font = '12px "Rajdhani", sans-serif';
      let px = 16;
      const py = h - 12;
      for (const pr of prompts) {
        ctx.fillStyle = pr.active ? '#facc15' : '#eab308';
        ctx.fillText(`[${pr.key}]`, px, py);
        px += ctx.measureText(`[${pr.key}]`).width + 4;
        ctx.fillStyle = pr.active ? '#4ade80' : '#e2e8f0';
        ctx.fillText(pr.label, px, py);
        px += ctx.measureText(pr.label).width + 16;
      }
    }
  }

  /** Top-right P2 / P3 / P4 "PRESS START" prompts and drop-in Hero Select cards (PC); also drawn over the shmups. */
  private drawJoinSlots(ctx: CanvasRenderingContext2D, w: number, boxY: number, show: boolean): void {
    const slotDefs: Array<{ num: 2 | 3 | 4; label: 'P2' | 'P3' | 'P4'; color: string }> = [
      { num: 2, label: 'P2', color: '#38bdf8' },
      { num: 3, label: 'P3', color: '#4ade80' },
      { num: 4, label: 'P4', color: '#f472b6' },
    ];
    const availFighters = this.getAvailableFighters();
    const pendingOrOpen = slotDefs.filter(
      (sd) => !this.extraPlayers.some((ep) => ep.label === sd.label)
    );
    if (pendingOrOpen.length > 0 && show) {
      const boxW = 214;
      const gap = 8;
      const startX = w - 12 - pendingOrOpen.length * boxW - (pendingOrOpen.length - 1) * gap;
      pendingOrOpen.forEach((sd, idx) => {
        const bx = startX + idx * (boxW + gap);
        const pj = this.pendingJoins.find((item) => item.slotNum === sd.num);
        if (pj && availFighters.length > 0) {
          const heroId = availFighters[pj.fighterIdx % availFighters.length];
          const heroName = (CHARACTER_STORIES[heroId]?.displayName ?? heroId.toUpperCase()).slice(0, 10);
          const portrait = this.getPortraitForFighter(heroId);
          ctx.save();
          ctx.fillStyle = 'rgba(12, 9, 20, 0.94)';
          this.fillRoundedRect(ctx, bx, boxY, boxW, 74, 6);
          ctx.strokeStyle = sd.color;
          ctx.lineWidth = 2;
          this.strokeRoundedRect(ctx, bx, boxY, boxW, 74, 6);
          if (portrait.complete && portrait.naturalWidth > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(bx + 8, boxY + 13, 46, 48, 5);
            ctx.clip();
            drawTalkingPortrait(ctx, portrait, portrait.naturalWidth, portrait.naturalHeight, bx + 8, boxY + 13, 46, 48, undefined, 0, '#0b1220');
            ctx.restore();
            ctx.strokeStyle = sd.color;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(bx + 8, boxY + 13, 46, 48);
          }
          ctx.font = 'bold 8px "Press Start 2P", monospace';
          ctx.fillStyle = sd.color;
          ctx.fillText(`${sd.label} SELECT HERO`, bx + 62, boxY + 20);
          ctx.font = 'bold 9px "Press Start 2P", monospace';
          ctx.fillStyle = '#fde047';
          ctx.fillText(`▲▼ ${heroName}`, bx + 62, boxY + 41);
          ctx.font = '7px "Press Start 2P", monospace';
          ctx.fillStyle = '#cbd5e1';
          ctx.fillText(pj.device === 'keyboard' ? 'ENTER:OK X:BACK' : 'A/START:OK B:BACK', bx + 62, boxY + 60);
          ctx.restore();
        } else if (Math.floor(this.elapsed * 2.2) % 2 === 0) {
          const slotDev = this.slotDevices[sd.num - 2] ?? 'gamepad0';
          const promptTxt = slotDev === 'keyboard' ? `${sd.label} PRESS ENTER` : `${sd.label} PRESS START`;
          ctx.save();
          ctx.fillStyle = 'rgba(12, 9, 20, 0.8)';
          this.fillRoundedRect(ctx, bx, boxY, boxW, 30, 6);
          ctx.strokeStyle = sd.color;
          ctx.lineWidth = 1.5;
          this.strokeRoundedRect(ctx, bx, boxY, boxW, 30, 6);
          ctx.font = 'bold 9px "Press Start 2P", monospace';
          ctx.fillStyle = sd.color;
          ctx.textAlign = 'center';
          ctx.fillText(promptTxt, bx + boxW / 2, boxY + 19);
          ctx.restore();
        }
      });
    }
  }

  private drawPauseOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, _compact: boolean): void {
    const hero = ({ saroj: ['SAROJ', '#ef4444'], kiran: ['KIRAN', '#22c55e'], striker: ['MANOJ', '#3b82f6'], khukuri: ['ABHAS', '#f59e0b'] } as Record<string, string[]>)[this.selectedFighter] ?? ['SAROJ', '#ef4444'];
    const air = this.shmup ? ({ '1-2': 'STAGE 1-2', '3-1': 'STAGE 3-2', '2-2': 'STAGE 2-2' } as Record<string, string>)[this.shmupStageKind] : undefined;
    const main = !this.pauseAssignMode;
    this.pauseView.draw(ctx, w, h, {
      page: this.getPausePage(),
      rows: main ? this.getPauseMainRows() : this.getPauseOptionsRows(),
      sel: main ? this.pauseMenuIdx : this.pauseAssignIdx,
      stage: air ?? this.getStageHudLabel(),
      stats: this.shmup ? '' : `SCORE ${String(this.player.score).padStart(6, '0')}   •   LIVES ${this.player.lives}   •   KO ${this.player.koCount}`,
      hero: { name: hero[0], color: hero[1], portrait: this.getPortraitForFighter(this.selectedFighter) },
      confirm: this.pauseConfirm,
      touch: window.matchMedia('(hover: none) and (pointer: coarse)').matches,
    });
  }

  private drawBossAlienTransform(): void {
    const ctx = this.ctx;
    const bt = this.bossTransform;
    const deadAlien = this.bossDeadAlienPos;
    const pos = bt ?? deadAlien ?? this.bossOutroPos;
    if (!pos) return;

    const ds = this.getDepthScale(pos.z);
    const sx = pos.x - this.cameraX;
    const sy = pos.z;

    const humanFname = vickeyHdFrame('down', 0, true);
    const humanImg = this.sprites.get(humanFname);
    const alienImg = this.sprites.get('boss_alien_dead.png');

    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 4, 62 * ds, 12 * ds, 0, 0, Math.PI * 2);
    ctx.fill();

    if (deadAlien) {
      if (alienImg) {
        ctx.save();
        const scale = 1.18 * ds;
        ctx.translate(sx, sy + 4);
        ctx.scale(pos.facing, 1);
        const w = alienImg.width * scale;
        const h = alienImg.height * scale;
        ctx.drawImage(alienImg, -w / 2, -h, w, h);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    if (this.currentStage === 5 && this.stage5CavePhase === 'cave_fight' && !bt) {
      const bDead = this.sprites.get('broccoli/kd_04.png');
      if (bDead) {
        const bScale = this.getBroccoliBossScale() * ds;
        const footPad = this.sprites.getBottomPad(bDead) * bScale;
        ctx.save();
        ctx.translate(sx, sy + footPad);
        ctx.scale(pos.facing, 1);
        const bw = bDead.width * bScale;
        const bh = bDead.height * bScale;
        ctx.drawImage(bDead, -bw / 2, -bh, bw, bh);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    if (!bt) {
      // During outro dialogue before transformation: Vickey lies defeated
      if (humanImg) {
        this.drawSprite(humanImg, sx, sy, VICKEY_HD_SCALE * ds, pos.facing, false);
      }
      ctx.restore();
      return;
    }

    // 3-second natural morph from Vickey Clone into dead Alien
    const progress = Math.max(0, Math.min(1, bt.timer / bt.duration));
    const jitter = Math.sin(bt.timer * 48) * (1 - progress) * 5;
    const pulse = 1 + Math.sin(bt.timer * 24) * 0.06 * (1 - progress);

    // Bio-luminescent green/purple transformation aura
    const auraAlpha = Math.sin(progress * Math.PI) * 0.65;
    if (auraAlpha > 0.02) {
      const grad = ctx.createRadialGradient(sx, sy - 22 * ds, 10, sx, sy - 22 * ds, 95 * ds);
      grad.addColorStop(0, `rgba(74, 222, 128, ${auraAlpha})`);
      grad.addColorStop(0.55, `rgba(168, 85, 247, ${auraAlpha * 0.6})`);
      grad.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(sx, sy - 22 * ds, 95 * ds, 46 * ds, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cross-fade & organic stretch between human sprite (0..0.6) and alien sprite (0.35..1.0)
    const humanAlpha = Math.max(0, 1 - progress / 0.6);
    if (humanImg && humanAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = humanAlpha;
      ctx.translate(sx + jitter, sy);
      ctx.scale(pos.facing * (1 + progress * 0.2), 1 - progress * 0.25);
      const scale = VICKEY_HD_SCALE * ds * pulse;
      const w = humanImg.width * scale;
      const h = humanImg.height * scale;
      ctx.drawImage(humanImg, -w / 2, -h, w, h);
      ctx.restore();
    }

    const alienAlpha = Math.max(0, Math.min(1, (progress - 0.3) / 0.55));
    if (alienImg && alienAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = alienAlpha;
      const settleScale = 0.85 + 0.15 * Math.min(1, (progress - 0.3) / 0.7);
      const scale = 1.18 * ds * settleScale * pulse;
      ctx.translate(sx + jitter * 0.4, sy + 4);
      ctx.scale(pos.facing, 1);
      const w = alienImg.width * scale;
      const h = alienImg.height * scale;
      ctx.drawImage(alienImg, -w / 2, -h, w, h);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPokharaPuddles(): void {
    const isPokhara = this.currentStage === 2;
    const isRaining = this.weather.preset === 'rain';
    if (isPokhara && !isRaining) return;
    if (!isPokhara && this.weather.preset === 'snow') return;

    const ctx = this.ctx;
    const roadSpan = Math.max(180, this.laneBottom - this.laneTop);
    const puddles = isPokhara
      ? [
          { x: 520, zFrac: 0.45, idx: 2, scale: 0.34, rot: -0.06, phase: 0.1 },
          { x: 1380, zFrac: 0.68, idx: 4, scale: 0.31, rot: 0.08, phase: 1.4 },
          { x: 2260, zFrac: 0.38, idx: 5, scale: 0.35, rot: -0.09, phase: 2.3 },
          { x: 3180, zFrac: 0.62, idx: 3, scale: 0.27, rot: 0.05, phase: 0.7 },
          { x: 4060, zFrac: 0.48, idx: 1, scale: 0.36, rot: -0.04, phase: 1.9 },
          { x: 5580, zFrac: 0.66, idx: 2, scale: 0.34, rot: 0.07, phase: 2.8 },
          { x: 6820, zFrac: 0.54, idx: 4, scale: 0.33, rot: -0.05, phase: 1.2 },
          { x: 8280, zFrac: 0.62, idx: 3, scale: 0.34, rot: 0.06, phase: 2.1 },
        ]
      : [
          { x: 580, zFrac: 0.56, idx: 4, scale: 0.33, rot: 0.05, phase: 0.3 },
          { x: 1460, zFrac: 0.42, idx: 2, scale: 0.31, rot: -0.07, phase: 1.6 },
          { x: 2380, zFrac: 0.65, idx: 5, scale: 0.35, rot: 0.06, phase: 2.1 },
          { x: 3260, zFrac: 0.46, idx: 3, scale: 0.26, rot: -0.05, phase: 0.9 },
          { x: 4180, zFrac: 0.61, idx: 1, scale: 0.34, rot: 0.04, phase: 1.8 },
          { x: 5640, zFrac: 0.52, idx: 4, scale: 0.32, rot: -0.06, phase: 2.6 },
          { x: 6940, zFrac: 0.48, idx: 2, scale: 0.33, rot: 0.05, phase: 1.1 },
          { x: 8340, zFrac: 0.58, idx: 5, scale: 0.34, rot: -0.04, phase: 2.4 },
        ];

    for (const pd of puddles) {
      const sx = pd.x - this.cameraX;
      if (sx < -160 || sx > this.viewW + 160) continue;
      const sy = this.laneTop + roadSpan * pd.zFrac;
      const ds = this.getDepthScale(sy);
      const img = this.sprites.get(`props/puddle_${pd.idx}.png`);
      if (!img) continue;

      const dw = img.width * pd.scale * ds;
      const dh = img.height * pd.scale * 0.56 * ds;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(pd.rot);

      // Subtle wet-asphalt underlay matched to each stage's street color
      ctx.fillStyle = isPokhara ? 'rgba(15, 23, 42, 0.38)' : 'rgba(42, 30, 36, 0.46)';
      ctx.beginPath();
      ctx.ellipse(0, 0, dw * 0.48, dh * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = isPokhara ? 0.72 : 0.66;
      // filter baked once per image (was a per-frame ctx.filter)
      const puddleSrc = this.isMobilePortrait
        ? img
        : this.getFilteredImage(img, isPokhara ? 'brightness(0.82) saturate(0.82)' : 'brightness(0.76) sepia(0.32) hue-rotate(-14deg) saturate(0.78)');
      ctx.drawImage(puddleSrc, -dw / 2, -dh / 2, dw, dh);

      // Warm dusk sky tint on Kathmandu puddles so cool water blends naturally with sunset street
      if (!isPokhara) {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.ellipse(0, 0, dw * 0.38, dh * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Extra water splashes & expanding ripples when raindrops hit the puddle
      if (isRaining) {
        for (let s = 0; s < 2; s++) {
          const sp = (this.elapsed * 1.45 + pd.phase + s * 0.5) % 1;
          const rx = (s === 0 ? -0.18 : 0.2) * dw;
          const ry = (s === 0 ? 0.08 : -0.1) * dh;
          const ringR = (6 + sp * 22) * ds;

          ctx.globalAlpha = (1 - sp) * 0.75;
          ctx.strokeStyle = isPokhara ? '#bae6fd' : '#fde68a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(rx, ry, ringR, ringR * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Tiny splashing water droplets arcing upward on impact
          if (sp < 0.45) {
            const dp = sp / 0.45;
            const arcY = -Math.sin(dp * Math.PI) * 14 * ds;
            ctx.fillStyle = isPokhara ? '#e0f2fe' : '#fef3c7';
            ctx.beginPath();
            ctx.arc(rx - dp * 8 * ds, ry + arcY, 1.8 * ds, 0, Math.PI * 2);
            ctx.arc(rx + dp * 8 * ds, ry + arcY * 0.85, 1.5 * ds, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.restore();
    }
  }

  // ===== True Final cave co-bosses: WAKANDA (fire) + BEAR BAHADUR BAZOOKA (ice) =====

  private isCaveCoBoss(t: EnemyType): boolean {
    return t === 'wakanda' || t === 'bearbahadur';
  }

  /** Co-bosses render at 0.75x the cave-boss base height, same as Broccoli (the sheets are stored with a 300px standing pose). */
  private getCaveDuoScale(): number {
    const b = this.sprites.get('broccoli/walk_01.png');
    const bh = b ? this.sprites.getVisibleBounds(b).visibleHeight * this.getCaveBossBaseScale() : 480;
    return (bh * 0.75 * BeatEmUpEngine.CAVE_BOSS_SHRINK) / 300;
  }

  /** Feet x (sprite px, facing right) of each standing pose so the body never jitters between frames. */
  private static readonly CAVE_DUO_ANCHOR: Record<string, number> = {
    wakanda_0_0: 73.6,
    wakanda_0_1: 83.6,
    wakanda_0_2: 68.8,
    wakanda_0_3: 76.2,
    wakanda_1_0: 83.8,
    wakanda_1_1: 105.4,
    bear_0_0: 74.5,
    bear_0_1: 76.1,
    bear_0_2: 81.9,
    bear_0_3: 79.3,
    bear_1_0: 88.8,
    bear_1_1: 77.9,
  };

  private getCaveCoBossFrame(en: Enemy): string {
    const base = en.type === 'wakanda' ? 'wakanda' : 'bear';
    let f: string;
    if (en.state === 'down') f = '1_2';
    else if (en.state === 'hurt' || en.state === 'falling') f = '1_1';
    else if (en.duoPose === 'breath') f = '1_0';
    else if (en.duoPose === 'inhale') f = '0_2';
    else if (en.state === 'windup' || en.state === 'punch') f = '0_3';
    else if (en.state === 'walk') f = Math.floor(en.animTime * 5) % 2 === 0 ? '0_0' : '0_1';
    else f = '0_0';
    return `${base}_${f}`;
  }

  private drawCaveCoBoss(en: Enemy, ds: number): void {
    const key = this.getCaveCoBossFrame(en);
    const img = this.sprites.get(`cave_duo/${key}.png`);
    if (!img) return;
    const scale = this.getCaveDuoScale() * ds;
    const ax = BeatEmUpEngine.CAVE_DUO_ANCHOR[key] ?? img.width / 2;
    const lunge = en.state === 'punch' ? en.facing * 16 * ds : en.state === 'windup' && !en.duoPose ? -en.facing * 6 * ds : 0;
    const sx = en.x - this.cameraX + (img.width / 2 - ax) * scale * en.facing + lunge;
    const sy = en.z + en.yOffset * ds;
    drawSilhouetteShadow(this.ctx, img, sx, en.z, img.width * scale, img.height * scale, {
      facing: en.facing,
      yOffset: en.yOffset,
      slopeRad: this.getGroundSlopeRad(en.x),
      baseAlpha: 0.4,
      scaleY: -0.28,
      skewX: -0.36,
      footPadPx: 0,
    });
    this.drawSprite(img, sx, sy, scale, en.facing, en.hitFlash > 0 && en.hp > 0, 0);
  }

  /** Mouth position (world x, screen y) and cone reach (from the feet) of a co-boss's breath pose. */
  private getCaveDuoCone(en: Enemy): { mx: number; my: number; near: number; far: number } {
    const ice = en.type === 'bearbahadur';
    const img = this.sprites.get(ice ? 'cave_duo/bear_1_0.png' : 'cave_duo/wakanda_1_0.png');
    const s = this.getCaveDuoScale() * this.getDepthScale(en.z);
    const w = img ? img.width : 460;
    const h = img ? img.height : 275;
    const ax = ice ? 88.8 : 83.8;
    return {
      mx: en.x + en.facing * (ax + 70) * s,
      my: en.z - h * (ice ? 0.86 : 0.8) * s,
      near: (ax + 40) * s,
      far: (w - ax - 10) * s,
    };
  }

  private caveDeadStuck = new Map<Enemy, number>();

  private caveDuoAllDown(): boolean {
    if (!this.caveDuo.triggered) return false;
    return this.enemies.filter((e) => this.isCaveCoBoss(e.type)).every((e) => e.hp <= 0 && e.state === 'down');
  }

  private spawnCaveDuo(): void {
    const cd = this.caveDuo;
    cd.triggered = true;
    cd.attackTimer = 4.0;
    cd.phase = 'chase';
    cd.members = [];
    const midZ = (this.laneTop + this.laneBottom) / 2;
    const w = this.createEnemy('wakanda', this.cameraX - 110, midZ - 20);
    w.facing = 1;
    w.duoEnter = true;
    w.state = 'walk';
    const b = this.createEnemy('bearbahadur', this.cameraX + this.viewW + 110, midZ + 20);
    b.facing = -1;
    b.duoEnter = true;
    b.state = 'walk';
    this.enemies.push(w, b);
    this.screenShake = 18;
    this.sound.playBossRoar();
    this.sound.playSlam();
    this.spawnSpark(this.cameraX + this.viewW * 0.5, this.laneTop + 30, 'TREMOR!!', '#f97316');
    this.spawnSpark(this.cameraX + 120, midZ - 150, 'WAKANDA!', '#f97316');
    this.spawnSpark(this.cameraX + this.viewW - 120, midZ - 150, 'BEAR BAHADUR!', '#38bdf8');
    this.gunnerCaveTimer = 2.5; // a mercenary shotgunner joins shortly after the duo
  }

  private updateCaveDuo(dt: number): void {
    if (this.currentStage !== 5 || this.stage5CavePhase !== 'cave_fight') return;
    const rdt = dt / 1.3;
    const cd = this.caveDuo;
    const broccoli = this.enemies.find((e) => e.type === 'broccoli');

    // Dead-boss watchdog: some kill paths (specials, projectiles, 1-hit-kill mid-move) can leave a cave boss at 0 HP in
    // an attack / jump / entrance pose that never reaches 'down', which used to block the UFO extraction forever.
    for (const e of this.enemies) {
      if (!(e.type === 'broccoli' || this.isCaveCoBoss(e.type))) continue;
      if (e.hp > 0 || e.state === 'down') {
        this.caveDeadStuck.delete(e);
        continue;
      }
      if (e.state !== 'falling') {
        e.state = 'falling';
        e.stateTimer = 0.35;
        e.vx = 0;
      }
      const t = (this.caveDeadStuck.get(e) ?? 0) + rdt;
      this.caveDeadStuck.set(e, t);
      if (t > 1.6) {
        e.state = 'down';
        e.stateTimer = 1.6;
        e.yOffset = 0;
        e.vy = 0;
        e.vx = 0;
        e.duoEnter = false;
        e.duoPose = undefined;
        this.caveDeadStuck.delete(e);
      }
    }

    // Persistent blood pools under every fallen cave boss (grow in, never fade)
    for (const e of this.enemies) {
      if ((e.type === 'broccoli' || this.isCaveCoBoss(e.type)) && e.hp <= 0) {
        // Corpses stay fully on screen so the UFO can extract them
        e.x = Math.max(this.cameraX + 110, Math.min(this.cameraX + this.viewW - 110, e.x));
      }
      if ((e.type === 'broccoli' || this.isCaveCoBoss(e.type)) && e.hp <= 0 && e.state === 'down' && !this.caveBossPooled.has(e)) {
        this.caveBossPooled.add(e);
        const big = e.type === 'broccoli';
        this.caveBossPools.push({ x: e.x, z: e.z + 4, rx: 8, ry: 3, maxRx: big ? 110 : 82, maxRy: big ? 30 : 24, life: 0, maxLife: 2.2 });
      }
    }
    this.growCaveBossPools(rdt);
    this.updateCaveDuoFx(rdt);

    if (!cd.triggered && broccoli && broccoli.hp <= broccoli.maxHp * 0.5 && !this.bossCutscene && !this.bossIntroPending) {
      this.spawnCaveDuo();
    }

    if (this.caveVictoryDelay > 0) {
      this.caveVictoryDelay = Math.max(0, this.caveVictoryDelay - rdt);
      if (this.caveVictoryDelay === 0) this.startCaveExtraction();
      return;
    }
    if (!cd.triggered) return;

    const alive = this.enemies.filter((e) => this.isCaveCoBoss(e.type) && e.hp > 0);
    if (alive.length === 0) {
      cd.phase = 'chase';
      cd.members = [];
      return;
    }
    const arenaL = this.cameraX;
    const arenaR = this.cameraX + this.viewW;
    const ready = (e: Enemy) => e.hp > 0 && !e.duoEnter && e.state !== 'falling' && e.state !== 'down' && e.yOffset >= 0;

    if (cd.phase === 'chase') {
      cd.attackTimer -= rdt;
      if (cd.attackTimer <= 0) {
        const members = alive.filter(ready);
        if (members.length === 0) {
          cd.attackTimer = 0.5;
          return;
        }
        cd.members = members;
        cd.phase = 'position';
        cd.phaseTimer = 0;
        for (const m of members) {
          m.armor = 1;
          m.state = 'walk';
          m.duoPose = undefined;
        }
      }
      return;
    }

    cd.members = cd.members.filter((m) => m.hp > 0 && this.enemies.includes(m));
    if (cd.members.length === 0) {
      this.endCaveDuoAttack();
      return;
    }
    cd.phaseTimer += rdt;
    const topZ = (x: number) => this.getWalkableBounds(x).minY + 16;
    const botZ = (x: number) => this.getWalkableBounds(x).maxY - 14;

    if (cd.phase === 'position') {
      let allThere = true;
      for (const m of cd.members) {
        const isW = m.type === 'wakanda';
        const tx = isW ? arenaL + 70 : arenaR - 70;
        const tz = topZ(tx);
        const dx = tx - m.x;
        const dz = tz - m.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 8) {
          allThere = false;
          const sp = Math.max(260, m.speed * 1.9) * dt;
          const k = Math.min(1, sp / dist);
          m.x += dx * k;
          m.z += dz * k;
          m.state = 'walk';
          m.facing = dx >= 0 ? 1 : -1;
        } else {
          m.state = 'idle';
          m.facing = isW ? 1 : -1;
        }
      }
      if (allThere || cd.phaseTimer >= 2.6) {
        cd.phase = 'telegraph';
        cd.phaseTimer = 0;
        for (const m of cd.members) {
          m.facing = m.type === 'wakanda' ? 1 : -1;
          m.state = 'windup';
          m.duoPose = 'inhale';
          m.animTime = 0;
        }
        this.sound.playWhoosh();
      }
      return;
    }

    if (cd.phase === 'telegraph') {
      for (const m of cd.members) {
        if (cd.phaseTimer < 0.05) {
          const cone = this.getCaveDuoCone(m);
          this.spawnSpark(m.x, cone.my - 95, m.type === 'wakanda' ? 'INHALE!' : 'DEEP BREATH!', m.type === 'wakanda' ? '#fb923c' : '#7dd3fc');
        }
      }
      if (cd.phaseTimer >= 0.55) {
        cd.phase = 'sweep';
        cd.phaseTimer = 0;
        for (const m of cd.members) {
          const isW = m.type === 'wakanda';
          const ex = isW ? arenaR - 90 : arenaL + 90;
          m.duoSweep = { sx: m.x, sz: m.z, ex, ez: botZ(ex) };
          m.duoPose = 'breath';
          m.state = 'special';
          m.duoHitIds = [];
          this.sound.playBreathSweep(!isW, 1.9);
        }
        this.screenShake = Math.max(this.screenShake, 7);
      }
      return;
    }

    // BREATHING_SWEEP: diagonal march with mirrored y, crossing at the arena centre
    const SWEEP_DUR = 1.9;
    const u = Math.min(1, cd.phaseTimer / SWEEP_DUR);
    const players = this.getAllPlayerEntries()
      .map((e) => e.p)
      .filter((pl) => pl.lives > 0 && pl.hp > 0);
    for (const m of cd.members) {
      const sw = m.duoSweep;
      if (!sw) continue;
      m.x = sw.sx + (sw.ex - sw.sx) * u;
      m.z = sw.sz + (sw.ez - sw.sz) * u;
      const ice = m.type === 'bearbahadur';
      const cone = this.getCaveDuoCone(m);
      // Cone particles (embers / frost crystals), scaled by the adaptive particle budget
      const n = this.particleBudget < 0.6 ? 1 : 3;
      for (let k = 0; k < n; k++) {
        const along = cone.near * 0.4 + Math.random() * (cone.far - cone.near * 0.4);
        const spread = 10 + along * 0.22;
        this.caveDuoFx.push({
          x: m.x + m.facing * along,
          y: cone.my + (Math.random() - 0.5) * spread * 1.4,
          vx: m.facing * (60 + Math.random() * 120),
          vy: ice ? (Math.random() - 0.5) * 50 : -40 - Math.random() * 90,
          life: 0.5 + Math.random() * 0.35,
          max: 0.85,
          size: ice ? 3 + Math.random() * 3 : 2 + Math.random() * 3,
          ice,
        });
      }
      // Players only: the cones never touch Broccoli, the other co-boss or any CPU enemy
      for (const pl of players) {
        if (m.duoHitIds?.includes(pl.id)) continue;
        if (pl.invulnTimer > 0 || pl.state === 'down' || pl.state === 'falling' || pl.state === 'recovery') continue;
        const along = (pl.x - m.x) * m.facing;
        if (along < cone.near * 0.55 || along > cone.far) continue;
        if (Math.abs(pl.z - m.z) > 26 + along * 0.12) continue;
        m.duoHitIds?.push(pl.id);
        if (ice) {
          this.damagePlayer(Math.round(m.damage * 0.7), m.facing, false, pl);
          pl.chillTimer = 1.5;
          this.sound.playFreeze();
          this.spawnSpark(pl.x, pl.z - 140, 'FROZEN!', '#7dd3fc');
        } else {
          this.damagePlayer(Math.round(m.damage * 0.9), m.facing, true, pl);
          this.spawnSpark(pl.x, pl.z - 140, 'SCORCHED!', '#f97316');
        }
      }
    }
    if (u >= 1) this.endCaveDuoAttack();
  }

  private endCaveDuoAttack(): void {
    const cd = this.caveDuo;
    for (const m of cd.members) {
      m.armor = 0;
      m.duoPose = undefined;
      m.duoSweep = undefined;
      if (m.hp > 0 && (m.state === 'special' || m.state === 'windup' || m.state === 'walk')) m.state = 'idle';
      m.aiCooldown = 0.6;
    }
    cd.members = [];
    cd.phase = 'chase';
    cd.phaseTimer = 0;
    cd.attackTimer = 7.5;
  }

  /** Heavy brawler chase between Big Ben cycles: walk in, wind up, lunge-shove. */
  private updateCaveCoBossAI(en: Enemy, p: Player, dt: number): void {
    const cd = this.caveDuo;
    if (cd.phase !== 'chase' && cd.members.includes(en)) return; // driven by the synchronized attack
    const arenaL = this.cameraX + 60;
    const arenaR = this.cameraX + this.viewW - 60;
    if (en.duoEnter) {
      const tx = en.type === 'wakanda' ? this.cameraX + 150 : this.cameraX + this.viewW - 150;
      const dxIn = tx - en.x;
      en.state = 'walk';
      en.facing = dxIn >= 0 ? 1 : -1;
      en.x += Math.sign(dxIn) * Math.min(Math.abs(dxIn), 230 * dt);
      if (Math.abs(dxIn) < 6) {
        en.duoEnter = false;
        en.state = 'idle';
        en.aiCooldown = 0.4;
      }
      return;
    }
    const reach = 120 * this.getDepthScale(en.z);
    const dx = p.x - en.x;
    const dz = p.z - en.z;
    if (en.state === 'windup') {
      en.stateTimer -= dt;
      if (en.stateTimer <= 0) {
        en.state = 'punch';
        en.stateTimer = 0.3;
        en.attackHitPlayer = false;
        this.sound.playWhoosh();
      }
      return;
    }
    if (en.state === 'punch') {
      en.stateTimer -= dt;
      en.x += en.facing * 200 * dt;
      if (!en.attackHitPlayer) {
        for (const entry of this.getAllPlayerEntries()) {
          const pl = entry.p;
          if (pl.lives <= 0 || pl.hp <= 0 || pl.invulnTimer > 0 || pl.state === 'down' || pl.state === 'falling') continue;
          const ax = (pl.x - en.x) * en.facing;
          if (ax > -20 && ax < reach && Math.abs(pl.z - en.z) <= 24 && pl.yOffset > -80) {
            en.attackHitPlayer = true;
            this.damagePlayer(en.damage, en.facing, Math.random() < 0.35, pl);
            break;
          }
        }
      }
      if (en.stateTimer <= 0) {
        en.state = 'idle';
        en.aiCooldown = (0.9 + Math.random() * 0.5) / AI_TEMPO;
      }
      en.x = Math.max(arenaL, Math.min(arenaR, en.x));
      return;
    }
    en.facing = dx >= 0 ? 1 : -1;
    if (Math.abs(dx) <= reach * 0.95 && Math.abs(dz) <= 18) {
      en.state = 'idle';
      if (en.aiCooldown <= 0) {
        en.state = 'windup';
        en.stateTimer = 0.42;
      }
    } else {
      en.state = 'walk';
      const stand = p.x - Math.sign(dx || 1) * reach * 0.75;
      const ddx = stand - en.x;
      if (Math.abs(ddx) > 4) en.x += Math.sign(ddx) * Math.min(Math.abs(ddx), en.speed * dt);
      if (Math.abs(dz) > 4) en.z += Math.sign(dz) * Math.min(Math.abs(dz), en.speed * 0.6 * dt);
    }
    en.x = Math.max(arenaL, Math.min(arenaR, en.x));
    const b = this.getWalkableBounds(en.x);
    en.z = Math.max(b.minY + 12, Math.min(b.maxY - 10, en.z));
  }

  private growCaveBossPools(rdt: number): void {
    for (const pool of this.caveBossPools) {
      if (pool.life >= pool.maxLife) continue;
      pool.life = Math.min(pool.maxLife, pool.life + rdt);
      const k = 1 - Math.pow(1 - pool.life / pool.maxLife, 2);
      pool.rx = 8 + (pool.maxRx - 8) * k;
      pool.ry = 3 + (pool.maxRy - 3) * k;
    }
  }

  private drawCaveBossPools(): void {
    if (this.caveBossPools.length === 0) return;
    const ctx = this.ctx;
    for (const pool of this.caveBossPools) {
      const px = pool.x - this.cameraX;
      ctx.save();
      ctx.globalAlpha = 0.86;
      const grad = ctx.createRadialGradient(px, pool.z, 2, px, pool.z, pool.rx);
      grad.addColorStop(0, '#3b0707');
      grad.addColorStop(0.6, '#7f1d1d');
      grad.addColorStop(1, 'rgba(153, 27, 27, 0.2)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, pool.z, pool.rx, pool.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private updateCaveDuoFx(rdt: number): void {
    for (let i = this.caveDuoFx.length - 1; i >= 0; i--) {
      const f = this.caveDuoFx[i];
      f.life -= rdt;
      f.x += f.vx * rdt;
      f.y += f.vy * rdt;
      if (f.life <= 0) this.caveDuoFx.splice(i, 1);
    }
    if (this.caveDuoFx.length > 260) this.caveDuoFx.splice(0, this.caveDuoFx.length - 260);
  }

  private drawCaveDuoFx(): void {
    const ctx = this.ctx;
    if (this.caveDuoFx.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const f of this.caveDuoFx) {
        const a = Math.max(0, f.life / f.max);
        const x = f.x - this.cameraX;
        if (f.ice) {
          ctx.fillStyle = `rgba(186, 230, 253, ${(0.85 * a).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(x, f.y - f.size);
          ctx.lineTo(x + f.size * 0.6, f.y);
          ctx.lineTo(x, f.y + f.size);
          ctx.lineTo(x - f.size * 0.6, f.y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = a > 0.55 ? `rgba(254, 215, 120, ${a.toFixed(2)})` : `rgba(249, 115, 22, ${a.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(x, f.y, f.size * (0.6 + a * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    // Ice-breath chill: frost glow + orbiting crystals on slowed players, bright freeze flash right after the hit
    for (const entry of this.getAllPlayerEntries()) {
      const pl = entry.p;
      const ct = pl.chillTimer ?? 0;
      if (ct <= 0 || pl.lives <= 0) continue;
      const x = pl.x - this.cameraX;
      const y = pl.z + pl.yOffset;
      const flash = ct > 1.3 ? (ct - 1.3) / 0.2 : 0;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y - 70, 6, x, y - 70, 70);
      g.addColorStop(0, `rgba(186, 230, 253, ${(0.18 + flash * 0.5).toFixed(2)})`);
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 70, y - 140, 140, 140);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.75)';
      for (let k = 0; k < 6; k++) {
        const ang = this.elapsed * 2.2 + k * 1.047;
        const cx = x + Math.cos(ang) * 30;
        const cy = y - 60 + Math.sin(ang * 1.3) * 45;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4);
        ctx.lineTo(cx + 2.5, cy);
        ctx.lineTo(cx, cy + 4);
        ctx.lineTo(cx - 2.5, cy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Extra boss bars under Broccoli's: WAKANDA + BEAR BAHADUR BAZOOKA (dead ones stay at 0). */
  private drawCaveDuoBars(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, compact: boolean): void {
    if (this.currentStage !== 5 || !this.caveDuo.triggered) return;
    const duo = this.enemies.filter((e) => this.isCaveCoBoss(e.type));
    if (duo.length === 0) return;
    const order: EnemyType[] = ['wakanda', 'bearbahadur'];
    duo.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    const gap = 8;
    const bw = (w - gap) / 2;
    duo.forEach((en, i) => {
      const bx = x + i * (bw + gap);
      const fire = en.type === 'wakanda';
      ctx.fillStyle = 'rgba(12, 9, 20, 0.85)';
      ctx.fillRect(bx, y, bw, 38);
      ctx.strokeStyle = fire ? '#f97316' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, y, bw, 38);
      ctx.fillStyle = fire ? '#fdba74' : '#bae6fd';
      ctx.textAlign = 'left';
      const label = fire ? 'WAKANDA' : 'BEAR BAHADUR BAZOOKA';
      let fs = compact ? 7 : 9;
      ctx.font = `${fs}px "Press Start 2P", monospace`;
      while (fs > 5 && ctx.measureText(label).width > bw - 12) {
        fs--;
        ctx.font = `${fs}px "Press Start 2P", monospace`;
      }
      ctx.fillText(label, bx + 6, y + 14);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx + 6, y + 20, bw - 12, 11);
      ctx.fillStyle = fire ? '#ea580c' : '#0284c7';
      ctx.fillRect(bx + 6, y + 20, (bw - 12) * Math.max(0, en.hp / en.maxHp), 11);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 6, y + 20, bw - 12, 11);
    });
  }

  // ===== ALIEN_TRIPLE_EXTRACTION =====

  private startCaveExtraction(): void {
    const order: EnemyType[] = ['broccoli', 'wakanda', 'bearbahadur'];
    const bodies: Array<{ en: Enemy; gone: boolean }> = [];
    for (const t of order) {
      const en = this.enemies.find((e) => e.type === t);
      if (en) bodies.push({ en, gone: false });
    }
    for (const b of bodies) {
      b.en.state = 'down';
      b.en.hp = 0;
      b.en.yOffset = 0;
      b.en.hitFlash = 0;
    }
    this.enemies = [];
    this.caveDuoFx = [];
    for (const entry of this.getAllPlayerEntries()) {
      entry.p.chillTimer = 0;
      if (['walk', 'punch1', 'punch2', 'punch3', 'kick', 'block'].includes(entry.p.state)) entry.p.state = 'idle';
    }
    const startX = this.cameraX + this.viewW + 200;
    this.caveExtraction = {
      bodies,
      idx: 0,
      phase: bodies.length > 0 ? 'fly' : 'post',
      t: 0,
      ufoX: startX,
      ufoY: -140,
      fromX: startX,
      fromY: -140,
      flash: 0,
      sparkles: [],
    };
    this.stage5World3d?.openCaveCeiling();
    this.screenShake = 12;
    this.sound.playSiren();
  }

  private updateCaveExtraction(dt: number): void {
    const ce = this.caveExtraction;
    if (!ce) return;
    const rdt = dt / 1.3;
    ce.t += rdt;
    this.updateSparksAndItems(dt);
    this.stage5World3d?.updateAndRender(dt, this.cameraX, this.cameraY, this.elapsed);
    this.growCaveBossPools(rdt);
    if (ce.flash > 0) ce.flash = Math.max(0, ce.flash - rdt);
    for (let i = ce.sparkles.length - 1; i >= 0; i--) {
      const sp = ce.sparkles[i];
      sp.life -= rdt;
      sp.y += sp.vy * rdt;
      if (sp.life <= 0) ce.sparkles.splice(i, 1);
    }
    const hoverY = this.viewW < 760 ? 195 : 172; // low enough that the dome never clips the top edge / HUD
    const body = ce.bodies[ce.idx]?.en;
    if (body && (ce.phase === 'lock' || ce.phase === 'lift')) {
      for (let k = 0; k < 2; k++) {
        ce.sparkles.push({
          x: body.x + (Math.random() - 0.5) * 120 * this.getDepthScale(body.z),
          y: body.z - Math.random() * 30,
          vy: -(140 + Math.random() * 160),
          life: 0.6 + Math.random() * 0.6,
        });
      }
    }
    const next = (phase: 'fly' | 'lock' | 'lift' | 'flash' | 'post' | 'fade') => {
      ce.phase = phase;
      ce.t = 0;
    };
    switch (ce.phase) {
      case 'fly': {
        if (!body) {
          next('post');
          break;
        }
        const dur = ce.idx === 0 ? 1.1 : 0.75;
        const u = Math.min(1, ce.t / dur);
        const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        ce.ufoX = ce.fromX + (body.x - ce.fromX) * e;
        ce.ufoY = ce.fromY + (hoverY - ce.fromY) * e;
        if (u >= 1) {
          next('lock');
          this.sound.playLockOn();
          this.sound.playTractorHum(1.75);
          this.sound.playVoiceClip(ALIEN_EXTRACT_VOICE, 2.2); // alien voice on every body it takes
        }
        break;
      }
      case 'lock':
        if (ce.t >= 0.6) next('lift');
        break;
      case 'lift':
        if (ce.t >= 1.1) {
          next('flash');
          ce.flash = 0.3;
          ce.bodies[ce.idx].gone = true;
          this.sound.playCaptureZap();
          this.screenShake = Math.max(this.screenShake, 5);
        }
        break;
      case 'flash':
        if (ce.t >= 0.3) {
          ce.idx++;
          ce.fromX = ce.ufoX;
          ce.fromY = ce.ufoY;
          next(ce.idx < ce.bodies.length ? 'fly' : 'post');
        }
        break;
      case 'post':
        if (ce.t > 0.35) ce.ufoY -= 180 * rdt;
        if (ce.t >= 0.8) next('fade');
        break;
      case 'fade':
        ce.ufoY -= 180 * rdt;
        if (ce.t >= 0.3) {
          this.caveExtraction = null;
          // the thieves' story and the hero's own ending, then the farewell video (Nepal waves the Alienship off to the
          // moon) -> credits -> high scores
          this.tellStory('ending', () => this.playFarewellVideo());
        }
        break;
    }
  }

  /** The live 3D UFO (falls back to the old sprite only while the model streams in / without WebGL). */
  private drawUfo(key: string, x: number, y: number, w: number, opts: { alpha?: number; beam?: number; elevDeg?: number } = {}): void {
    const ctx = this.ctx;
    if (drawUfo3D(ctx, { key, x, y, width: w, time: this.realClock(), viewH: this.viewH, ...opts })) return;
    const img = this.sprites.get('props/ufo.png');
    if (!img) return;
    const h = img.height * (w / img.width);
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    ctx.restore();
  }

  /** wall-clock seconds (keeps the saucer spinning through paused / cutscene frames where elapsed stands still) */
  private realClock(): number {
    return performance.now() / 1000;
  }

  private drawCaveExtraction(): void {
    const ce = this.caveExtraction;
    if (!ce) return;
    const ctx = this.ctx;
    const ufoSX = ce.ufoX - this.cameraX;
    const ufoSY = ce.ufoY + Math.sin(this.elapsed * 4.5) * 4;
    const body = ce.bodies[ce.idx]?.en;
    const compact = this.viewW < 760;

    // Cyan-purple additive tractor beam locked on the current body
    if (body && (ce.phase === 'lock' || ce.phase === 'lift' || ce.phase === 'flash')) {
      const a = ce.phase === 'lock' ? Math.min(1, ce.t / 0.25) : ce.phase === 'flash' ? Math.max(0, 1 - ce.t / 0.3) : 1;
      const pulse = 0.85 + Math.sin(this.elapsed * 18) * 0.15;
      const gx = body.x - this.cameraX;
      const gy = body.z + 6;
      const half = 95 * this.getDepthScale(body.z);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(0, ufoSY + 20, 0, gy);
      grad.addColorStop(0, `rgba(103, 232, 249, ${(0.55 * a * pulse).toFixed(2)})`);
      grad.addColorStop(0.5, `rgba(168, 85, 247, ${(0.32 * a * pulse).toFixed(2)})`);
      grad.addColorStop(1, `rgba(103, 232, 249, ${(0.16 * a).toFixed(2)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ufoSX - 26, ufoSY + 20);
      ctx.lineTo(ufoSX + 26, ufoSY + 20);
      ctx.lineTo(gx + half, gy);
      ctx.lineTo(gx - half, gy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(165, 243, 252, ${(0.35 * a).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(gx, gy, half, half * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(216, 180, 254, ${(0.6 * a).toFixed(2)})`;
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        const rp = (this.elapsed * 1.5 + r * 0.33) % 1;
        const ry = gy - rp * (gy - ufoSY - 22);
        const rx = 22 + (1 - rp) * (half - 22);
        ctx.beginPath();
        ctx.ellipse(gx + (ufoSX - gx) * rp, ry, rx, rx * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (ce.sparkles.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const sp of ce.sparkles) {
        const a = Math.max(0, Math.min(1, sp.life / 0.4));
        ctx.fillStyle = `rgba(236, 254, 255, ${a.toFixed(2)})`;
        const x = sp.x - this.cameraX;
        ctx.fillRect(x - 1, sp.y - 4, 2, 8);
        ctx.fillRect(x - 4, sp.y - 1, 8, 2);
      }
      ctx.restore();
    }

    // Only the body being lifted rises (the others stay on the ground in the depth-sorted pass)
    if (body && ce.phase === 'lift') {
      const u = Math.min(1, ce.t / 1.1);
      const e = u * u * (3 - 2 * u);
      const isB = body.type === 'broccoli';
      const img = isB ? this.sprites.get('broccoli/kd_04.png') : this.sprites.get(`cave_duo/${body.type === 'wakanda' ? 'wakanda' : 'bear'}_1_2.png`);
      if (img) {
        const ds = this.getDepthScale(body.z);
        const baseScale = (isB ? this.getBroccoliBossScale() : this.getCaveDuoScale()) * ds;
        const scale = baseScale * (1 - e * 0.45);
        const gx = body.x - this.cameraX;
        const x = gx + (ufoSX - gx) * e + Math.sin(ce.t * 6.5) * 10 * e;
        const y = body.z + 4 - e * (body.z - ufoSY - 40);
        const tilt = Math.sin(ce.t * 4.2) * 0.2 * e;
        const alpha = u > 0.88 ? Math.max(0, 1 - (u - 0.88) / 0.12) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(tilt);
        ctx.scale(body.facing, 1);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, -dw / 2, -dh, dw, dh);
        ctx.restore();
      }
    }

    {
      const ufoW = compact ? 210 : 270;
      const beamOn = body && (ce.phase === 'lock' || ce.phase === 'lift' || ce.phase === 'flash') ? 1 : 0;
      if (body) drawUfoGroundShadow(ctx, ufoSX, body.z + 4, ufoW, body.z - ufoSY);
      this.drawUfo('cave', ufoSX, ufoSY, ufoW, { beam: beamOn });
    }

    // White-cyan capture flash at the top of the beam
    if (ce.flash > 0) {
      const a = ce.flash / 0.3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(ufoSX, ufoSY + 20, 4, ufoSX, ufoSY + 20, 170);
      g.addColorStop(0, `rgba(255, 255, 255, ${a.toFixed(2)})`);
      g.addColorStop(0.4, `rgba(103, 232, 249, ${(0.7 * a).toFixed(2)})`);
      g.addColorStop(1, 'rgba(103, 232, 249, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(ufoSX - 170, ufoSY - 150, 340, 340);
      ctx.fillStyle = `rgba(224, 250, 255, ${(0.25 * a).toFixed(2)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
    }

    if (ce.phase === 'fade') {
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, ce.t / 0.3).toFixed(2)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
  }

  /** Clamp a world X so boss KO / alien morph / UFO abduction stays fully inside the visible screen. */
  private clampCutsceneX(x: number): number {
    const m = this.isMobilePortrait ? 110 : 90;
    return Math.max(this.cameraX + m, Math.min(this.cameraX + this.viewW - m, x));
  }

  private drawUfoAbduction(): void {
    const ua = this.ufoAbduction;
    if (!ua) return;

    const ctx = this.ctx;
    const t = ua.timer;
    const compact = this.viewW < 760;
    const targetX = ua.x - this.cameraX;
    const hoverY = compact ? 195 : 172; // low enough that the dome never clips the top edge / HUD

    const hasHeliCrash = this.currentStage === 1;
    const beamStart = hasHeliCrash ? 4.1 : 1.3;
    const pullStart = hasHeliCrash ? 4.4 : 1.6;
    const beamEnd = hasHeliCrash ? 6.6 : 3.8;
    const departEnd = hasHeliCrash ? 7.8 : 5.0;

    let ufoX = targetX;
    let ufoY = hoverY;
    if (hasHeliCrash) {
      const hitT = heliModelReady() && this.newsHeli.init ? 0.8 : 1.0;
      if (t < hitT) {
        // Swoop in to bump the news helicopter
        const p = Math.min(1, t / hitT);
        const ease = 1 - Math.pow(1 - p, 3);
        ufoX = ua.heliX + (this.viewW - ua.heliX + 180) * (1 - ease);
        ufoY = -120 + (ua.heliY + 120) * ease;
      } else if (t < 3.4) {
        // Recoil up and away from the strike, then hover & watch the crash + blast before moving to the alien body
        const rk = Math.min(1, (t - hitT) / 0.7);
        const re = 1 - Math.pow(1 - rk, 3);
        ufoX = ua.heliX + 150 * re + Math.sin(t * 4) * 5;
        ufoY = ua.heliY - 12 - 80 * re;
      } else if (t < beamStart) {
        // Glide over to hover above the dead alien body
        const p = (t - 3.4) / (beamStart - 3.4);
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        ufoX = ua.heliX + 150 + (targetX - ua.heliX - 150) * ease;
        ufoY = ua.heliY - 92 + (hoverY - (ua.heliY - 92)) * ease;
      } else if (t >= beamEnd && t < departEnd) {
        const p = (t - beamEnd) / (departEnd - beamEnd);
        const ease = p * p;
        ufoX = targetX + (this.viewW - targetX + 220) * ease;
        ufoY = hoverY - 260 * ease;
      } else if (t >= departEnd) {
        return;
      }
    } else {
      if (t < 1.3) {
        const p = Math.min(1, t / 1.3);
        const ease = 1 - Math.pow(1 - p, 3);
        ufoX = targetX + (this.viewW - targetX + 180) * (1 - ease);
        ufoY = -120 + (hoverY + 120) * ease;
      } else if (t >= beamEnd && t < departEnd) {
        const p = (t - beamEnd) / (departEnd - beamEnd);
        const ease = p * p;
        ufoX = targetX + (this.viewW - targetX + 220) * ease;
        ufoY = hoverY - 260 * ease;
      } else if (t >= departEnd) {
        return;
      }
    }

    const isBroccoliAbduct = this.currentStage === 5 && this.stage5CavePhase === 'cave_fight';
    const alienImg = isBroccoliAbduct ? this.sprites.get('broccoli/kd_04.png') : this.sprites.get('boss_alien_dead.png');
    const ds = this.getDepthScale(ua.z);
    const groundY = ua.z;

    if (t >= beamStart && t < beamEnd) {
      const beamAlpha =
        t < beamStart + 0.3
          ? (t - beamStart) / 0.3
          : t > beamEnd - 0.3
            ? Math.max(0, (beamEnd - t) / 0.3)
            : 1;
      const pulse = 0.8 + Math.sin(t * 16) * 0.15;

      ctx.save();
      const beamGrad = ctx.createLinearGradient(ufoX, ufoY + 25, targetX, groundY + 8);
      beamGrad.addColorStop(0, `rgba(74, 222, 128, ${0.58 * beamAlpha * pulse})`);
      beamGrad.addColorStop(0.55, `rgba(56, 189, 248, ${0.32 * beamAlpha * pulse})`);
      beamGrad.addColorStop(1, `rgba(74, 222, 128, ${0.12 * beamAlpha})`);
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(ufoX - 24, ufoY + 22);
      ctx.lineTo(ufoX + 24, ufoY + 22);
      ctx.lineTo(targetX + 86 * ds, groundY + 8);
      ctx.lineTo(targetX - 86 * ds, groundY + 8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(134, 239, 172, ${0.75 * beamAlpha})`;
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        const rp = (t * 1.4 + r * 0.33) % 1;
        const ry = groundY - rp * (groundY - ufoY - 25);
        const rx = 24 + (1 - rp) * 58 * ds;
        ctx.beginPath();
        ctx.ellipse(targetX, ry, rx, rx * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (t < beamEnd - 0.15 && alienImg) {
      const pullP = t < pullStart ? 0 : Math.min(1, (t - pullStart) / 2.0);
      const easePull = pullP * pullP;
      const bodyY = groundY + 4 - easePull * (groundY - ufoY - 12);
      const shrink = 1 - easePull * 0.72;
      const alpha = pullP > 0.85 ? Math.max(0, 1 - (pullP - 0.85) / 0.15) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      const scale = (isBroccoliAbduct ? this.getBroccoliBossScale() : 1.18) * ds * shrink;
      ctx.translate(targetX, bodyY);
      ctx.scale(ua.facing, 1);
      const aw = alienImg.width * scale;
      const ah = alienImg.height * scale;
      ctx.drawImage(alienImg, -aw / 2, -ah, aw, ah);
      ctx.restore();
    }

    {
      const ufoW = compact ? 210 : 270;
      const bob = Math.sin(t * 4.5) * 4;
      drawUfoGroundShadow(ctx, ufoX, groundY + 4, ufoW, groundY - ufoY);
      this.drawUfo('abduct', ufoX, ufoY + bob, ufoW, { beam: t >= beamStart && t < beamEnd ? 1 : 0 });
    }
  }

  private renderBossCutscene(ctx: CanvasRenderingContext2D, w: number, h: number, compact: boolean): void {
    const cs = this.bossCutscene;
    if (!cs) return;
    const linesList = this.getBossDialogueLines(cs.mode);
    const line = linesList[Math.min(cs.step, linesList.length - 1)];
    const isSaroj = line.speaker === 'player';
    // South Park jaw flap on the speaker's photo for a stretch scaled to the line length
    const talkFrame = cs.popTime < Math.min(4.2, 0.7 + line.text.length * 0.045) ? talkOpen(cs.popTime) : 0;

    ctx.save();

    // Comic dramatic backdrop
    ctx.fillStyle = 'rgba(8, 6, 18, 0.78)';
    ctx.fillRect(0, 0, w, h);

    // Subtle diagonal comic speed-lines
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.08)';
    ctx.lineWidth = 3;
    for (let i = -h; i < w + h; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - h * 0.35, h);
      ctx.stroke();
    }

    // Pop-in spring curve (0..0.18s)
    const pNorm = Math.min(1, cs.popTime / 0.18);
    const popScale = pNorm < 0.7 ? 0.72 + (pNorm / 0.7) * 0.36 : 1.08 - ((pNorm - 0.7) / 0.3) * 0.08;

    const cardW = compact ? 164 : 230;
    const cardH = compact ? 205 : 285;
    const leftX = compact ? 112 : 165;
    const rightX = w - (compact ? 112 : 165);
    const portraitY = compact ? 250 : h * 0.45;

    this.drawComicPortrait(
      ctx,
      this.selectedFighter === 'kiran'
        ? this.kiranPortrait
        : this.selectedFighter === 'striker'
          ? this.strikerPortrait
          : this.selectedFighter === 'khukuri'
            ? this.khukuriPortrait
            : this.sarojPortrait,
      leftX,
      portraitY,
      cardW,
      cardH,
      -0.045,
      isSaroj ? 1.05 * (isSaroj ? popScale : 1) : 0.92,
      isSaroj,
      CHARACTER_STORIES[this.selectedFighter]?.displayName ?? this.selectedFighter.toUpperCase(),
      '#facc15',
      '#1e293b',
      isSaroj ? talkFrame : 0
    );

    if (cs.mode === 'apology') {
      {
        const uw = compact ? 190 : 250;
        const uh = uw * 0.3;
        const ux = w * 0.68;
        const uy = (compact ? 155 : 145) + Math.sin(cs.animTime * 2.4) * 7;
        ctx.save();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.beginPath();
        ctx.moveTo(ux - 26, uy + uh * 0.35);
        ctx.lineTo(ux + 26, uy + uh * 0.35);
        ctx.lineTo(ux + 95, h * 0.65);
        ctx.lineTo(ux - 95, h * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        this.drawUfo('apology', ux, uy, uw, { beam: 0.6 });
      }
    }

    const activeS5Boss = this.currentStage === 5 ? this.waves.find((w) => w.spawned && !w.cleared && w.isBoss) : undefined;
    const rightPortrait =
      cs.mode === 'policeThanks'
        ? (getPoliceTruckPortrait() ?? this.sprites.get('props/ufo.png'))
        : cs.mode === 'apology'
        ? (ufoPortraitCanvas(this.realClock()) ?? this.sprites.get('props/ufo.png'))
        : this.currentStage === 5 && this.stage5CavePhase === 'cave_fight'
          ? this.sprites.get('broccoli/walk_01.png')
          : this.currentStage === 5
            ? (activeS5Boss?.bossKind === 'mini' ? this.sprites.get('quesadilla/q_01.png') : this.quesadillaDisguisePortrait()) ??
              getQuesadillaCanvas(activeS5Boss?.bossKind !== 'mini', 'idle')
            : this.currentStage === 4
              ? this.mahanayakPortrait
              : this.vickeyPortrait;
    const rightTitle =
      cs.mode === 'policeThanks'
        ? 'NEPAL POLICE'
        : cs.mode === 'apology'
        ? 'ALIEN CAPTAIN'
        : this.currentStage === 5 && this.stage5CavePhase === 'cave_fight'
          ? 'BROCCOLI'
          : this.currentStage === 5
            ? activeS5Boss?.bossKind === 'mini'
              ? 'QUESADILLA'
              : 'TWO-HEADED QUESADILLA'
            : this.currentStage === 4
              ? 'MAHANAYAK'
              : this.currentStage === 3
                ? 'VICKEY CLONE #3'
                : this.currentStage === 2
                  ? 'VICKEY TWIN'
                  : 'VICKEY CLONE';

    this.drawComicPortrait(
      ctx,
      rightPortrait ?? this.vickeyPortrait,
      rightX,
      portraitY,
      cardW,
      cardH,
      0.045,
      !isSaroj ? 1.05 * (!isSaroj ? popScale : 1) : 0.92,
      !isSaroj,
      rightTitle,
      cs.mode === 'apology' || cs.mode === 'policeThanks' ? '#38bdf8' : '#ef4444',
      cs.mode === 'apology' || cs.mode === 'policeThanks' ? '#0f172a' : '#450a0a',
      !isSaroj ? talkFrame : 0
    );

    // Comic speech bubble
    const bw = compact ? w - 40 : 610;
    const bh = compact ? 220 : 196;
    const bx = w / 2;
    const by = compact ? 530 : h * 0.56;

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(popScale, popScale);

    const left = -bw / 2;
    const top = -bh / 2;
    const radius = 22;

    // Hard comic drop shadow
    ctx.fillStyle = '#000000';
    this.fillRoundedRect(ctx, left + 8, top + 8, bw, bh, radius);

    // Speech bubble body
    ctx.fillStyle = '#fffbeb';
    this.fillRoundedRect(ctx, left, top, bw, bh, radius);

    // Speech bubble tail pointing toward speaker
    ctx.beginPath();
    if (compact) {
      const tailX = isSaroj ? left + 85 : left + bw - 85;
      ctx.moveTo(tailX - 20, top + 2);
      ctx.lineTo(tailX + (isSaroj ? -34 : 34), top - 34);
      ctx.lineTo(tailX + 20, top + 2);
    } else if (isSaroj) {
      ctx.moveTo(left + 2, -16);
      ctx.lineTo(left - 44, -42);
      ctx.lineTo(left + 2, 20);
    } else {
      ctx.moveTo(left + bw - 2, -16);
      ctx.lineTo(left + bw + 44, -42);
      ctx.lineTo(left + bw - 2, 20);
    }
    ctx.closePath();
    ctx.fillStyle = '#fffbeb';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    // Re-stroke bubble border cleanly
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#000000';
    this.strokeRoundedRect(ctx, left, top, bw, bh, radius);

    // Cover seam where tail joins bubble
    ctx.fillStyle = '#fffbeb';
    if (compact) {
      const tailX = isSaroj ? left + 85 : left + bw - 85;
      ctx.fillRect(tailX - 18, top - 2, 36, 8);
    } else if (isSaroj) {
      ctx.fillRect(left - 2, -14, 8, 32);
    } else {
      ctx.fillRect(left + bw - 6, -14, 8, 32);
    }

    // Speaker tag pill at top-left of bubble
    ctx.font = compact ? 'bold 11px "Press Start 2P", monospace' : 'bold 13px "Press Start 2P", monospace';
    const baseTagW = compact ? (isSaroj ? 108 : 176) : (isSaroj ? 120 : 196);
    const tagW = Math.max(baseTagW, Math.ceil(ctx.measureText(line.name).width) + 26); // long names grow the pill
    ctx.fillStyle = isSaroj ? '#facc15' : '#ef4444';
    this.fillRoundedRect(ctx, left + 20, top - 18, tagW, 34, 8);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000000';
    this.strokeRoundedRect(ctx, left + 20, top - 18, tagW, 34, 8);
    ctx.fillStyle = isSaroj ? '#09090b' : '#ffffff';
    ctx.font = compact ? 'bold 11px "Press Start 2P", monospace' : 'bold 13px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(line.name, left + 20 + tagW / 2, top + 4);

    // Dialogue text (word-wrapped)
    ctx.fillStyle = '#0f172a';
    ctx.font = compact ? 'bold 21px "Rajdhani", sans-serif' : 'bold 25px "Rajdhani", sans-serif';
    ctx.textAlign = 'left';
    const maxTextW = bw - 48;
    const words = line.text.split(' ');
    const lines: string[] = [];
    let curr = '';
    for (const word of words) {
      const test = curr ? `${curr} ${word}` : word;
      if (ctx.measureText(test).width > maxTextW) {
        if (curr) lines.push(curr);
        curr = word;
      } else {
        curr = test;
      }
    }
    if (curr) lines.push(curr);

    const lineH = compact ? 28 : 32;
    let ty = top + (compact ? 56 : 58);
    for (const l of lines) {
      ctx.fillText(l, left + 24, ty);
      ty += lineH;
    }

    // Blinking PUNCH prompt
    if (Math.floor(cs.animTime * 3.5) % 2 === 0) {
      const isTouchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
      const promptText = isTouchDevice ? 'TAP PUNCH ▶' : 'PRESS PUNCH [Z] ▶';
      ctx.font = compact ? '11px "Press Start 2P", monospace' : '12px "Press Start 2P", monospace';
      ctx.fillStyle = '#b91c1c';
      ctx.textAlign = 'right';
      ctx.fillText(promptText, left + bw - 20, top + bh - 18);
    }

    ctx.restore();
    ctx.restore();
  }

  /**
   * Natural runway landing: curved easeOutQuad glide slope from the upper left (frame 2, landing light on the
   * runway) -> main-gear kiss with smoke + 2px gear compression (frame 3) -> nose lowers 0.45s later (frame 4) ->
   * rollout with drag/braking easing to a full stop (frame 5). Horizontal speed is continuous at touchdown.
   */
  private drawArrivalLanding(ctx: CanvasRenderingContext2D, airline: AirlineId, t: number, w: number, h: number, horizonY: number, compact: boolean): void {
    const big = airline === 'nepal_airlines_a350';
    const pw = (compact ? w * 0.6 : Math.min(470, w * 0.35)) * (big ? 1.1 : 1);
    const runwayY = horizonY + 66;
    const T1 = BeatEmUpEngine.LAND_T1;
    const TN = T1 + 0.45;
    const TR = TN + 0.55;
    const TS = T1 + 2.8;
    const xT = w * (compact ? 0.4 : 0.34);
    const xS = w * (compact ? 0.58 : 0.57);
    const rollDur = TS - T1;
    const v1 = (3 * (xS - xT)) / rollDur; // rollout: x = xT + v1*T/3*(1-(1-s)^3), v(0)=v1, v(T)=0
    const x0 = -pw * 0.62;
    const v0 = Math.max(v1, (2 * (xT - x0)) / T1 - v1); // approach decelerates linearly v0 -> v1
    const yStart = compact ? h * 0.16 : h * 0.1;
    let x: number;
    let wheelY: number;
    let frame: number;
    let angle = 0;
    let bounce = 0;
    if (t < T1) {
      const p = t / T1;
      x = x0 + v0 * t + 0.5 * ((v1 - v0) / T1) * t * t;
      wheelY = yStart + (runwayY - yStart) * (1 - (1 - p) * (1 - p)); // easeOutQuad: sink rate bleeds off into the flare
      frame = 2;
      angle = 0.05 * (1 - p) - 0.015 * p;
      // landing light washing the runway ahead
      if (p > 0.25) {
        const lx = x + pw * 0.72;
        const a = Math.min(1, (p - 0.25) / 0.5) * 0.32;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(lx, runwayY + 6);
        ctx.scale(1, 0.16);
        const lg = ctx.createRadialGradient(0, 0, 0, 0, 0, pw * 0.55);
        lg.addColorStop(0, `rgba(255, 248, 210, ${a})`);
        lg.addColorStop(1, 'rgba(255, 240, 200, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(-pw * 0.55, -pw * 0.55, pw * 1.1, pw * 1.1);
        ctx.restore();
      }
    } else {
      const s = Math.min(1, (t - T1) / rollDur);
      x = xT + ((v1 * rollDur) / 3) * (1 - Math.pow(1 - s, 3));
      wheelY = runwayY;
      frame = t < TN ? 3 : t < TR ? 4 : 5;
      bounce = t - T1 < 0.32 ? 2 * Math.sin(Math.PI * ((t - T1) / 0.32)) : 0; // gear compression cushion
      if (t < TN) angle = 0.03 * ((t - T1) / 0.45); // nose lowering towards the nose-wheel touchdown
    }
    // shadow on the runway, tightening as the wheels near the ground
    const alt = Math.max(0, runwayY - wheelY);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.28 * Math.max(0.15, 1 - alt / 260)})`;
    ctx.beginPath();
    ctx.ellipse(x + pw * 0.04, runwayY + 6, pw * 0.42 * (1 - Math.min(0.4, alt / 600)), 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const cy = wheelY - airlinerWheelDrop(airline, frame, pw) + bounce;
    drawAirliner(ctx, airline, frame, x, cy, pw, 1, angle);

    // white tire-smoke burst from the main gear (on top of the sprite's own puff)
    const st = t - T1;
    if (st >= 0 && st < 1.1) {
      const gearX = x + pw * 0.03;
      ctx.save();
      for (let i = 0; i < 7; i++) {
        const k = st / 1.1;
        const px = gearX - i * pw * 0.035 - k * pw * (0.12 + i * 0.03);
        const py = runwayY - 4 - k * (10 + i * 3);
        const r = pw * (0.022 + i * 0.006) + k * pw * 0.05;
        ctx.fillStyle = `rgba(241, 245, 249, ${(1 - k) * (0.55 - i * 0.05)})`;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * True Final ending: Quesadilla, beaten, runs off and swims away (video cutscene, replacing the canvas ocean leap),
   * then the story carries on exactly as before: ending music + the chasm drop into the ice cave.
   */
  private playFarewellVideo(): void {
    this.stage5EndingVideo = true;
    this.sound.stopMusic(); // the clip has its own soundtrack
    void playVideoCutscene(
      [
        {
          kind: 'video',
          src: '/video/vickey_farewell.mp4',
          holdEnd: 6.5,
          beats: [
            { at: 0.4, until: 3.95, kind: 'story', text: 'BROCCOLI, WAKANDA & BEAR BAHADUR WERE KIDNAPPED BY THE ALIENS', sub: 'BOUND FOR THE MOON!' },
            {
              at: 4.2,
              until: 8.4,
              kind: 'mystery',
              cps: 18,
              text: 'WHO IS THIS STRANGER......',
              sub: 'Some say Vickey has quietly guarded Earth from the shadows all along...',
            },
            { at: 8.6, until: 11.8, kind: 'story', text: 'NEPAL WAVES GOODBYE TO THE SPACE BROS!', sub: 'FROM MUSTANG TO PHEWA, THE HIMALAYAS ARE FREE AGAIN' },
            { at: 12.1, until: 14.85, kind: 'story', text: 'THE DURBAR SQUARES CELEBRATE', sub: 'PEACE RETURNS TO THE VALLEY' },
            { at: 15.05, until: 17.85, kind: 'story', text: 'BANISHED TO THE MOON FOR GOOD!', sub: 'NEPAL & THE HIMALAYAS ARE SAFE!' },
            {
              at: 18.1,
              until: 99,
              kind: 'mystery',
              text: '????????\nTO BE CONTINUED..................',
              sub: "...for Earth's silent savior, the real mission has only just begun.",
            },
          ],
        },
      ],
      { loadingScreen: false }
    ).then(() => {
      this.stage5EndingVideo = false;
      this.winStage(); // same hand-off the canvas farewell made when it finished: credits -> high scores
    });
  }

  private playQuesadillaSwimAwayVideo(): void {
    this.stage5EndingVideo = true;
    this.sound.stopMusic();
    void playVideoCutscene(
      [
        {
          kind: 'video',
          src: '/video/quesadilla_swim_away.mp4',
          holdEnd: 3.5,
          fancy: {
            at: 0.8,
            kicker: 'BREAKING NEWS',
            title: 'QUESADILLA HAS LEFT NEPAL. FOREVER.',
            lines: [
              'Last seen doing the backstroke toward the Bay of Bengal.',
              'Sources say he is hunting a *secret formula* to finally grow taller.',
              'He packed: 3 pairs of elevator shoes, 1 stool, zero shame.',
            ],
          },
        },
      ],
      { loadingScreen: false }
    ).then(() => {
      this.stage5EndingVideo = false;
      this.sound.playEndingMusic();
      this.sound.playGoChime();
      // same hand-off the canvas ending made when it finished
      this.stage5CavePhase = 'chasm_drop';
      this.stage5ChasmDropTimer = 0.001;
      this.screenShake = 14;
      this.sound.playSlam();
    });
  }

  private renderStageIntroCutscene(ctx: CanvasRenderingContext2D, w: number, h: number, compact: boolean): void {
    const sc = this.stageIntroCutscene;
    if (!sc) return;
    const t = sc.timer;
    const isPokhara = sc.stage === 2 || sc.stage === 3;
    const isChitwan = sc.stage === 4;
    const isMustang = sc.stage === 5;
    const story = CHARACTER_STORIES[this.selectedFighter] ?? CHARACTER_STORIES.saroj;
    const title =
      sc.stage === 5
        ? 'FINAL STAGE: HIMALAYAS'
        : sc.stage === 4
          ? story.stage4ArrivalTitle
          : sc.stage === 3
            ? story.stage3ArrivalTitle
            : sc.stage === 2
              ? story.stage2ArrivalTitle
              : story.stage1ArrivalTitle;
    const body =
      sc.stage === 5
        ? `${story.displayName} boards a Twin Otter into the clouds of Lukla—heading straight for the ancient threat in Mustang!`
        : sc.stage === 4
          ? story.stage4ArrivalText
          : sc.stage === 3
            ? story.stage3ArrivalText
            : sc.stage === 2
              ? story.stage2ArrivalText
              : story.stage1ArrivalText;

    ctx.save();
    // Dramatic sky backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (isMustang) {
      sky.addColorStop(0, '#091830');
      sky.addColorStop(0.55, '#1d4d78');
      sky.addColorStop(1, '#93c5fd');
    } else if (isPokhara) {
      sky.addColorStop(0, '#0c1938');
      sky.addColorStop(0.5, '#1e4068');
      sky.addColorStop(1, '#e07a5f');
    } else {
      sky.addColorStop(0, '#120d26');
      sky.addColorStop(0.55, '#4b1f44');
      sky.addColorStop(1, '#c85038');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Distant Himalayas silhouette
    const horizonY = compact ? h * 0.44 : h * 0.52;
    ctx.fillStyle = isPokhara ? '#1e293b' : '#261830';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w * 0.18, horizonY - 120);
    ctx.lineTo(w * 0.36, horizonY - 40);
    ctx.lineTo(w * 0.54, horizonY - (isPokhara ? 155 : 130)); // Fishtail / Himalayas
    if (isPokhara) {
      ctx.lineTo(w * 0.58, horizonY - 135);
      ctx.lineTo(w * 0.63, horizonY - 150);
    }
    ctx.lineTo(w * 0.82, horizonY - 45);
    ctx.lineTo(w, horizonY - 110);
    ctx.lineTo(w, horizonY);
    ctx.closePath();
    ctx.fill();

    // Snow caps
    ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.beginPath();
    ctx.moveTo(w * 0.18, horizonY - 120);
    ctx.lineTo(w * 0.12, horizonY - 75);
    ctx.lineTo(w * 0.24, horizonY - 75);
    ctx.closePath();
    ctx.fill();

    // Airport Runway & Control Tower
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, horizonY, w, h - horizonY);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, horizonY + 18, w, 74);
    // Dashed runway centerline
    ctx.fillStyle = '#f8fafc';
    for (let rx = 24; rx < w; rx += 64) {
      ctx.fillRect(rx, horizonY + 52, 34, 4);
    }
    // Blinking runway edge lights
    const blinkOn = Math.floor(t * 5) % 2 === 0;
    for (let rx = 30; rx < w; rx += 72) {
      ctx.fillStyle = blinkOn ? '#facc15' : '#713f12';
      ctx.beginPath();
      ctx.arc(rx, horizonY + 22, 3.5, 0, Math.PI * 2);
      ctx.arc(rx, horizonY + 86, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Airport Terminal Sign
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(w - (compact ? 195 : 260), horizonY - 52, compact ? 180 : 240, 44);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(w - (compact ? 195 : 260), horizonY - 52, compact ? 180 : 240, 44);
    ctx.fillStyle = '#facc15';
    ctx.font = compact ? '9px "Press Start 2P", monospace' : '11px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      isMustang ? 'LUKLA AIRPORT' : isChitwan ? 'CHITWAN SAFARI' : isPokhara ? 'POKHARA AIRPORT' : 'KATHMANDU TIA',
      w - (compact ? 105 : 140),
      horizonY - 25
    );
    ctx.textAlign = 'left';

    this.drawArrivalLanding(ctx, sc.airline, t, w, h, horizonY, compact);

    // Bottom Story Card with Hero Portrait & Arrival Text
    const cardW = compact ? w - 28 : 740;
    const cardH = compact ? 185 : 152;
    const cardX = (w - cardW) / 2;
    const cardY = h - cardH - (compact ? 36 : 28);

    ctx.fillStyle = 'rgba(9, 7, 16, 0.9)';
    this.fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 14);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    this.strokeRoundedRect(ctx, cardX, cardY, cardW, cardH, 14);

    // Portrait thumbnail
    const pSize = compact ? 86 : 112;
    const pImg =
      this.selectedFighter === 'kiran'
        ? this.kiranPortrait
        : this.selectedFighter === 'striker'
          ? this.strikerPortrait
          : this.selectedFighter === 'khukuri'
            ? this.khukuriPortrait
            : this.sarojPortrait;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cardX + 14, cardY + (cardH - pSize) / 2, pSize, pSize);
    ctx.clip();
    if (pImg.complete && pImg.naturalWidth > 0) {
      ctx.drawImage(pImg, cardX + 14, cardY + (cardH - pSize) / 2, pSize, pSize);
    }
    ctx.restore();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(cardX + 14, cardY + (cardH - pSize) / 2, pSize, pSize);

    // Title & Story text
    const tx = cardX + pSize + 28;
    const maxW = cardW - pSize - 44;
    ctx.fillStyle = '#facc15';
    ctx.font = compact ? 'bold 10px "Press Start 2P", monospace' : 'bold 13px "Press Start 2P", monospace';
    ctx.fillText(title, tx, cardY + 32);

    ctx.fillStyle = '#f8fafc';
    ctx.font = compact ? 'bold 16px "Rajdhani", sans-serif' : 'bold 20px "Rajdhani", sans-serif';
    const words = body.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const wd of words) {
      const test = cur ? `${cur} ${wd}` : wd;
      if (ctx.measureText(test).width > maxW) {
        if (cur) lines.push(cur);
        cur = wd;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    let ly = cardY + 60;
    for (const ln of lines) {
      ctx.fillText(ln, tx, ly);
      ly += compact ? 22 : 26;
    }

    if (t >= 0.6 && Math.floor(t * 3) % 2 === 0) {
      ctx.fillStyle = '#93c5fd';
      ctx.font = compact ? '9px "Press Start 2P", monospace' : '10px "Press Start 2P", monospace';
      ctx.textAlign = 'right';
      ctx.fillText('PUNCH / TAP TO SKIP ▶', cardX + cardW - 16, cardY + cardH - 12);
    }
    ctx.restore();
  }

  private drawComicPortrait(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | HTMLCanvasElement,
    cx: number,
    cy: number,
    cardW: number,
    cardH: number,
    tilt: number,
    scale: number,
    active: boolean,
    label: string,
    accent: string,
    bgColor: string,
    talkOpenAmt = 0
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.scale(scale, scale);
    ctx.globalAlpha = active ? 1 : 0.72;

    const left = -cardW / 2;
    const top = -cardH / 2;

    // Comic drop shadow
    ctx.fillStyle = '#000000';
    ctx.fillRect(left + 8, top + 8, cardW, cardH);

    // Outer comic frame
    ctx.fillStyle = active ? accent : '#475569';
    ctx.fillRect(left, top, cardW, cardH);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(left, top, cardW, cardH);

    // Inner image viewport
    const pad = 10;
    const iw = cardW - pad * 2;
    const ih = cardH - pad * 2 - 34;
    const ix = left + pad;
    const iy = top + pad;

    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();
    ctx.fillStyle = bgColor;
    ctx.fillRect(ix, iy, iw, ih);

    const isImg = isPicture(img);
    const nw = isImg ? img.naturalWidth : img.width;
    const nh = isImg ? img.naturalHeight : img.height;
    const mouth = isImg ? mouthFor(img.src) : undefined;
    if (mouth && isImg && img.complete && nw > 0 && nh > 0) {
      // hero / boss photos: always whole (never cropped), with the talking jaw on the marked mouth line
      drawTalkingPortrait(ctx, img, nw, nh, ix, iy, iw, ih, mouth, talkOpenAmt);
    } else if ((!isImg || img.complete) && nw > 0 && nh > 0) {
      const imgAspect = nw / nh;
      const boxAspect = iw / ih;
      let dw = iw;
      let dh = ih;
      let dx = ix;
      let dy = iy;
      if (imgAspect > boxAspect) {
        dh = ih;
        dw = ih * imgAspect;
        dx = ix - (dw - iw) / 2;
      } else {
        dw = iw;
        dh = iw / imgAspect;
        dy = iy - (dh - ih) * 0.22; // Keep faces centered higher
      }
      ctx.drawImage(img, dx, dy, dw, dh);
    }
    ctx.restore();

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(ix, iy, iw, ih);

    // Nameplate banner at bottom of portrait
    ctx.fillStyle = '#09090b';
    ctx.fillRect(ix, iy + ih + 4, iw, 28);
    ctx.fillStyle = active ? accent : '#cbd5e1';
    // Shrink long names (e.g. TWO-HEADED QUESADILLA) to fit inside the nameplate
    let capPx = 11;
    ctx.font = `bold ${capPx}px "Press Start 2P", monospace`;
    while (capPx > 7 && ctx.measureText(label).width > iw - 10) {
      capPx -= 1;
      ctx.font = `bold ${capPx}px "Press Start 2P", monospace`;
    }
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, iy + ih + 23);

    ctx.restore();
  }

  private fillRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }

  private strokeRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.stroke();
  }
}
