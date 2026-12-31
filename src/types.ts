export type Facing = 1 | -1;

export type FighterId = 'saroj' | 'kiran' | 'striker' | 'khukuri';

export type PlayerState =
  | 'idle'
  | 'walk'
  | 'punch1'
  | 'punch2'
  | 'punch3'
  | 'kick'
  | 'airAttack'
  | 'airPunch'
  | 'special'
  | 'block'
  | 'victory'
  | 'hurt'
  | 'falling'
  | 'down'
  | 'recovery';

export type EnemyType =
  | 'thug1'
  | 'thug2'
  | 'thug3'
  | 'punk'
  | 'kala'
  | 'rekha'
  | 'kalyani'
  | 'champa'
  | 'vickey'
  | 'mahanayak'
  | 'quesadilla1'
  | 'quesadilla2'
  | 'broccoli'
  | 'wakanda'
  | 'bearbahadur'
  | 'bhim'
  | 'monkey'
  | 'gunner'
  | 'stalker'
  | 'machine';

/** Stage 1-1 / 2-1 live-3D heavy-machinery mini-boss (wheeled excavator / big utility truck). */
export interface MachineBrain {
  kind: 'excavator' | 'truck';
  mode:
    | 'wake'
    | 'roam'
    | 'teleSlam'
    | 'slam'
    | 'teleCharge'
    | 'charge'
    | 'teleSweep'
    | 'sweep'
    | 'teleRam'
    | 'ram'
    | 'turn'
    | 'teleHazard'
    | 'hazard'
    | 'recover';
  /** seconds in the current mode */
  t: number;
  /** chassis heading (0 = facing screen-right, PI = left, +PI/2 = toward the camera) and its base direction */
  heading: number;
  fwd: 1 | -1;
  /** steering offset from the base direction while shifting lanes */
  steer: number;
  vx: number;
  vz: number;
  wheelSpin: number;
  /** excavator upper-body yaw (relative to the chassis), boom and stick pitch */
  slew: number;
  boom: number;
  stick: number;
  /** sprung-body pitch / roll (braking dive, hit wobble) */
  pitch: number;
  roll: number;
  rollV: number;
  /** attack cooldown and the last two attacks (never three in a row) */
  cd: number;
  last: string[];
  /** telegraphed target point (world x, lane z) and the swept side for the excavator swing */
  lockX: number;
  lockZ: number;
  side: 1 | -1;
  /** excavator swing: slew from a0 to a1 (radians relative to the chassis) */
  a0: number;
  a1: number;
  /** per-player hit cooldowns for the current attack */
  hitCd: Record<string, number>;
  /** attack already connected this swing */
  struck: boolean;
  /** screen-space markers from the last 3D draw */
  fx: { exX: number; exY: number; bX: number; bY: number; lX: number; lY: number; rX: number; rY: number; ok: boolean };
  smokeT: number;
  rumbleT: number;
  beepAt: number;
  drops: number;
  /** HP shown by the HUD's trailing damage bar */
  hpLag: number;
  lastHitter?: string;
}

/** Bhatbhate Bhim (Stage 2 / 3 biker): Harley harassment -> wipeout -> on-foot brawler. */
export type BhimPhase = 'BIKE_ATTACK' | 'BIKE_ACCIDENT_SLIDE' | 'RETURN_WAIT' | 'DUST_OFF' | 'ON_FOOT';

export type EnemyState =
  | 'idle'
  | 'walk'
  | 'windup'
  | 'punch'
  | 'kick'
  | 'baton'
  | 'sweep'
  | 'flying'
  | 'slam'
  | 'charge'
  | 'special'
  | 'hurt'
  | 'falling'
  | 'down'
  /** Boss Vickey calls his minions: two fingers in his mouth, a loud whistle */
  | 'whistle'
  /** Boss Vickey cracks his knuckles and beckons (untouchable) */
  | 'taunt'
  /** Boss Vickey laughs at a hero who just lost a life */
  | 'laugh';

export interface Fighter {
  id: string;
  x: number;
  z: number;
  yOffset: number; // height above ground (negative = in air)
  vx: number;
  vz: number;
  vy: number;
  facing: Facing;
  hp: number;
  maxHp: number;
  stateTimer: number;
  animTime: number;
  invulnTimer: number;
  /** knockdown hold override (seconds on the ground before getting up), consumed when landing */
  downHold?: number;
  /** Streets of Rage stagger: hits taken in a quick run; enough of them floors the hero (decays after a pause) */
  kdMeter?: number;
  kdLastHit?: number;
  /** HD hero animation helpers (Saroj): seconds standing idle, landing squash, block hit / release, hurt kind, and the
   *  combo-finisher flag (the 4th punch-chain hit is his spinning Dragon Whirlwind instead of the plain side kick) */
  idleFor?: number;
  landT?: number;
  blockHitT?: number;
  blockOutT?: number;
  hurtVar?: 0 | 1 | 2;
  whirl?: boolean;
  whirlReset?: boolean;
  hitFlash: number;
}

export interface Player extends Fighter {
  state: PlayerState;
  lives: number;
  score: number;
  koCount: number;
  comboStep: number;
  comboWindow: number;
  attackHitIds: Set<string>;
  specialCharge: number; // 0..100
  specialUses: number; // max 3 per stage
  /** Bear Bahadur's ice breath: seconds of 50% movement slow + frost tint left. */
  chillTimer?: number;
  specialTier?: number; // 1..3: level of the NEXT special (police truck -> police bazooka sedan -> army F-16)
  soccerHitCombo: number; // 0..3 successful ball hits -> 4th is bicycle kick
  soccerKickStep: number; // 0..3 visual kick variant currently playing
  /** kick-button chain step (-1 / undefined: none) and whether this move is the chain's knockdown finisher */
  kickChain?: number;
  kickChainKO?: boolean;
  /** glide speed (px/s) of the current step-in */
  stepInSpeed?: number;
  /** seconds left of Manoj's shoulder-charge dash: nothing can hurt him */
  dashInvuln?: number;
  /** the current move's soccer ball hit something (melee hits are in attackHitIds) */
  comboHit?: boolean;
  /** px left of a quick forward step-in glide (a combo's closing move) */
  stepIn?: number;
  /** Kiran's taunt clock (seconds left): the stage-start / pre-boss "come on" beckon */
  tauntT?: number;
  /** wake-up grace after a knockdown (seconds left): protected without the respawn blink */
  wakeGrace?: number;
  /** Manoj: the ball leaves his boot / head on the move's contact frame, not on the button press */
  pendingBall?: { kind: 'shot' | 'spike' | 'header'; step: number; state: PlayerState; at: number } | null;
  bufferedInput?: 'atk' | 'kick' | 'jmp' | 'spc' | null;
  bufferTimer?: number;
}

export interface SoccerBall {
  owner: string;
  x: number;
  z: number;
  yOffset: number;
  vx: number;
  vz: number;
  vy: number;
  angle: number;
  spin: number;
  mode: 'possessed' | 'shot' | 'spike' | 'rebound';
  power: number;
  hitIds: Set<string>;
  bounces: number;
  isBicycle: boolean;
  timer: number;
}

export interface Enemy extends Fighter {
  type: EnemyType;
  name: string;
  state: EnemyState;
  armor: number; // 0..1, boss has super armor during windup/slam
  aiCooldown: number;
  /** Rekha / Kalyani mid-range leap: time to the next leap roll, and horizontal speed of the current leap. */
  leapRollTimer?: number;
  /** Stage 1-1 Vickey: hits taken in a row (combo breaker), when the last landed, no flinching until (elapsed s),
   *  seconds to his next whistle, and whether this whistle already called the minions */
  lockHits?: number;
  lockLastHit?: number;
  poiseUntil?: number;
  whistleCd?: number;
  whistled?: boolean;
  /** Boss Vickey: seconds to his next taunt; the frame variant (jab / cross ...) flips each time his state changes */
  tauntCd?: number;
  vkAlt?: boolean;
  vkLastState?: string;
  /** the Stage 3-2 elevator mid-boss Vickey (the Kathmandu clone back again, not the rooftop tuxedo one) */
  elevBoss?: boolean;
  /** Stage 3 rooftop: set once the enemy has walked inside the walls (they are clamped from then on). */
  inStage3Zone?: boolean;
  leapSpeed?: number;
  /** Temple monkey: current baked animation + the elapsed-clock time it started (drawing only). */
  mkAnim?: string;
  mkStart?: number;
  /** mercenary gunner: 0 = low ready .. 1 = shouldered, aimed down the sights */
  gunRaise?: number;
  /** shotgunner actually covered ground this frame (walk cycle vs guard stance) */
  gunMoving?: boolean;
  /** direction the body was knocked when it hit the road (dead bodies lie with the head pointing this way) */
  koDir?: 1 | -1;
  /** Stage 3 sledgehammer Vickey: current heavy move, slam cooldown, swing already connected, walk stride phase */
  ciyaMove?: 'swing' | 'slam';
  ciyaSlamCd?: number;
  ciyaHit?: boolean;
  ciyaStride?: number;
  machine?: MachineBrain;
  /** bosses / mini-bosses: the player count their HP pool was scaled for (re-scaled when someone drops in) */
  hpPlayers?: number;
  /** Streets of Rage poise: knockdown meter filled by hits (resets after a pause in the combo) and when it was last hit */
  kdMeter?: number;
  kdLastHit?: number;
  attackHitPlayer: boolean;
  scoreValue: number;
  damage: number;
  speed: number;
  targetPlayerId?: string;
  targetTimer?: number;
  flankSide?: 1 | -1;
  flankZ?: number;
  tacticTimer?: number;
  strafeDir?: 1 | -1;
  // Streets-of-Rage style tactical layer (standard goons only)
  aiTactic?: GoonTactic;
  aiTacticTimer?: number;
  tacticRollCooldown?: number; // seconds before the next front-cone tactical roll
  lastTacticHp?: number;
  detourPhase?: 1 | 2 | 3; // FLANK_DETOUR waypoint: sidestep -> cross behind -> snap in
  detourDirZ?: 1 | -1; // flank lane below (+1) or above (-1) the player
  detourOffset?: number; // flank lane distance from the player's lane: 65..95
  detourBehind?: number; // how far behind the player's back to cross to: 85..120
  holdDist?: number; // per-enemy CIRCLE_HOLD perimeter radius: 180..280
  holdLaneZ?: number; // per-enemy depth-lane stagger magnitude while holding
  holdTime?: number; // seconds spent passive in CIRCLE_HOLD
  /** Stage 1 traffic hazard: CPU is evading the bottom lane toward this Y; undefined = normal combat. */
  hazardDodgeZ?: number;
  /** reached the safe side of the road: fights on, but stays out of the vehicle's lane */
  hazardSafe?: boolean;
  // Bhatbhate Bhim biker state
  bhimPhase?: BhimPhase;
  bikeHitsRemaining?: number;
  bikeDir?: 1 | -1;
  bikeRunning?: boolean; // false = waiting off-screen before the next pass
  bikeTimer?: number;
  bikeHitAnim?: number; // seconds left showing the knocked-back-on-bike frame
  bikeHitPlayers?: string[]; // players already rammed this pass
  // True Final cave co-bosses (Wakanda / Bear Bahadur Bazooka)
  duoEnter?: boolean; // walking in from the screen edge after the 50% tremor
  duoPose?: 'inhale' | 'breath'; // synchronized Big Ben breath attack pose
  duoHitIds?: string[]; // players already scorched / frozen this sweep
  duoSweep?: { sx: number; sz: number; ex: number; ez: number };
}

export type GoonTactic = 'ENGAGE' | 'CIRCLE_HOLD' | 'COMMITTED_RETREAT' | 'FLANK_DETOUR';

export type ItemType = 'momo' | 'momo_plate' | 'tea' | 'tandoori' | 'rupee' | 'gold';

/** 'snowman': the live 3D snowmen of the Final Stage hidden cave */
export type BreakableType = 'crate' | 'car' | 'snowman';

export interface BreakableProp {
  id: string;
  type: BreakableType;
  x: number;
  z: number;
  hp: number;
  maxHp?: number;
  hitFlash: number;
  dropType: ItemType | 'none';
}

export interface GroundItem {
  id: string;
  type: ItemType;
  x: number;
  z: number;
  bobPhase: number;
  ttl: number;
  startX?: number;
  startZ?: number;
  jumpTimer?: number;
  jumpDur?: number;
}

export interface HitSpark {
  x: number;
  y: number;
  text?: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export interface BloodParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  settled: boolean;
}

export interface BloodPool {
  x: number;
  z: number;
  rx: number;
  ry: number;
  maxRx: number;
  maxRy: number;
  life: number;
  maxLife: number;
}

export interface GoreChunk {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  w: number;
  h: number;
  color: string;
  life: number;
  settled: boolean;
}

export interface HighScoreRow {
  id?: string;
  player_name: string;
  score: number;
  ko_count: number;
  time_seconds: number;
  boss_defeated: boolean;
  created_at?: string;
}

export interface PlayerProfile {
  id: string;
  player_name: string;
  session_token: string;
  best_score: number;
  highest_stage: number;
  total_ko: number;
  boss_defeated: boolean;
}

export interface SavedSession {
  id: string;
  player_id: string;
  stage: number;
  checkpoint_x: number;
  score: number;
  hp: number;
  lives: number;
  status: string;
}
