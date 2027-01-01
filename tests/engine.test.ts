import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { BeatEmUpEngine, PLAYER_MAX_HP, type GameCallbacks } from '../src/engine';
import { PALACE_X } from '../src/palace';
import type { SoundEngine } from '../src/audio';
import { SpriteBank } from '../src/sprites';
import { GamePersistence } from '../src/supabaseClient';
import type { Enemy, EnemyType, FighterId, Player } from '../src/types';

/**
 * Runs the real brawler with drawing and sound switched off. The tests reach into private engine members on purpose:
 * engine.ts is one big class, and these pin down the rules (damage, lives, waves, bosses) while it gets changed.
 */
interface Wave { triggerX: number; lockX: number; count: number; spawned: boolean; cleared: boolean; isBoss?: boolean; machine?: string }
interface Internals {
  player: Player;
  enemies: Enemy[];
  waves: Wave[];
  cameraX: number;
  stageLoad: unknown;
  keys: Set<string>;
  slotContinues: Map<Player, { phase: string; timer: number }>;
  update(dt: number): void;
  loop(ts: number): void;
  createEnemy(type: EnemyType, x: number, z: number): Enemy;
  damagePlayer(amount: number, dir: 1 | -1, knockdown: boolean, p?: Player): void;
  handlePlayerDeath(p?: Player): void;
  confirmSlotContinue(p: Player): void;
  rescaleBossHpForPlayers(): void;
  updateWavesAndCamera(): void;
}

/** answers any property with a do-nothing function (canvas context, sound engine) */
function stub<T>(props: Record<string, unknown> = {}): T {
  return new Proxy(props, {
    get: (t, k) => (k in t ? t[k as string] : k === 'then' ? undefined : () => undefined),
    set: (t, k, v) => ((t[k as string] = v), true),
  }) as T;
}

function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} };
  const pixels = (w = 1, h = 1) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.ceil(w) * Math.ceil(h) * 4) });
  return stub({
    canvas,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({ setTransform: () => {} }),
    measureText: (s: string) => ({ width: s.length * 8 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h),
    createImageData: pixels,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isContextLost: () => false,
  });
}

type Stage = 1 | 2 | 3 | 4 | 5;
let callbacks: { [K in keyof GameCallbacks]-?: Mock<NonNullable<GameCallbacks[K]>> };
let engine: BeatEmUpEngine;
let g: Internals;

function start(stage: Stage = 1, players = 1, fighter: FighterId = 'saroj'): void {
  const extra: FighterId[] = ['kiran', 'striker', 'khukuri'];
  engine.startNewGame(140, PLAYER_MAX_HP, 7, 0, null, stage, fighter, {
    extraConfigs: extra.slice(0, players - 1).map((f, i) => ({ fighter: f, device: `gamepad${i as 0 | 1 | 2}` as const })),
  });
  g.stageLoad = null; // skip the loading screen
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0); // frames are stepped by hand
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  window.innerWidth = 1280;
  window.innerHeight = 720;
  vi.spyOn(console, 'error').mockImplementation(() => {}); // three.js reports the missing GPU
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? fakeContext(this) : null;
  } as never);
  callbacks = {
    onGameOver: vi.fn(), onVictory: vi.fn(), onExitToMenu: vi.fn(), onGraphicsFilterChange: vi.fn(), onDevicesChanged: vi.fn(),
    onToggleFullscreen: vi.fn(), onGraphicsSettingsChanged: vi.fn(), onStageReached: vi.fn(), onStory: vi.fn(),
  };
  engine = new BeatEmUpEngine(document.createElement('canvas'), new SpriteBank(), stub<SoundEngine>({ muted: true }), new GamePersistence(), callbacks);
  g = engine as unknown as Internals;
});
afterEach(() => engine.stop());

describe.each([1, 2, 3, 4, 5] as Stage[])('stage %i', (stage) => {
  it('starts, plays 10 seconds without an error, and brings in enemies', () => {
    start(stage);
    expect(callbacks.onStageReached).toHaveBeenCalledWith(stage);
    expect(g.player.hp).toBe(PLAYER_MAX_HP);
    g.keys.add('ArrowRight');
    let seen = 0;
    for (let i = 0; i < 600; i++) {
      g.player.hp = PLAYER_MAX_HP; // the test hero only walks: keep them standing
      g.update(1 / 60);
      seen = Math.max(seen, g.enemies.length);
    }
    expect(seen).toBeGreaterThan(0);
    expect(g.waves[0].spawned).toBe(true);
    for (const f of [g.player, ...g.enemies]) expect([f.x, f.z, f.hp].every(Number.isFinite), f.id).toBe(true);
  });

  it('waves run left to right and end with a boss', () => {
    start(stage);
    const xs = g.waves.map((w) => w.triggerX);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(g.waves[g.waves.length - 1].isBoss).toBe(true);
  });
});

describe('damage and lives', () => {
  beforeEach(() => start());

  it('a hit costs health; a block lets only a little through', () => {
    g.damagePlayer(20, 1, false);
    expect(g.player).toMatchObject({ hp: PLAYER_MAX_HP - 20, state: 'hurt' });
    g.player.state = 'block';
    g.damagePlayer(20, 1, false);
    expect(g.player.hp).toBe(PLAYER_MAX_HP - 25);
  });

  it('a blocked hit never kills', () => {
    g.player.hp = 1;
    g.player.state = 'block';
    g.damagePlayer(500, 1, true);
    expect(g.player.hp).toBe(1);
  });

  it('health stops at zero and the hero falls', () => {
    g.damagePlayer(9999, 1, false);
    expect(g.player).toMatchObject({ hp: 0, state: 'falling' });
  });

  it('losing a life refills health; losing the last one offers a continue', () => {
    g.player.hp = 0;
    g.handlePlayerDeath();
    expect(g.player).toMatchObject({ lives: 6, hp: g.player.maxHp });
    g.player.lives = 1;
    g.handlePlayerDeath();
    expect(g.player.lives).toBe(0);
    expect(g.slotContinues.get(g.player)?.phase).toBe('countdown');
    g.confirmSlotContinue(g.player);
    expect(g.player).toMatchObject({ lives: 7, hp: g.player.maxHp, specialUses: 3 });
    expect(callbacks.onGameOver).not.toHaveBeenCalled();
  });

  it('game over fires once the continue countdown runs out', () => {
    g.player.score = 1234;
    g.player.lives = 1;
    g.handlePlayerDeath();
    g.slotContinues.get(g.player)!.timer = 0.01;
    g.loop(performance.now() + 50);
    expect(callbacks.onGameOver).toHaveBeenCalledTimes(1);
    expect(callbacks.onGameOver.mock.calls[0][0]).toMatchObject({ score: 1234, bossDefeated: false });
    expect(engine.isPlaying).toBe(false);
  });
});

describe('waves', () => {
  it('a wave locks the arena until every enemy is down, then the way opens', () => {
    start();
    const [first, second] = g.waves;
    g.player.x = first.triggerX + 5;
    g.updateWavesAndCamera();
    expect(first).toMatchObject({ spawned: true, cleared: false });
    expect(g.enemies.length).toBeGreaterThan(0);
    g.player.x = second.triggerX + 5;
    g.updateWavesAndCamera();
    expect(first.cleared).toBe(false);
    expect(second.spawned).toBe(false);
    for (const e of g.enemies) Object.assign(e, { hp: 0, state: 'down' });
    g.updateWavesAndCamera();
    expect(first.cleared).toBe(true);
  });
});

describe('local co-op', () => {
  it('seats up to four heroes', () => {
    start(1, 4);
    expect(engine.extraPlayers.map((s) => [s.label, s.fighter])).toEqual([['P2', 'kiran'], ['P3', 'striker'], ['P4', 'khukuri']]);
  });

  it('bosses get tougher with more players', () => {
    start(1, 1);
    const solo = g.createEnemy('vickey', 500, 500).maxHp;
    start(1, 2);
    expect(g.createEnemy('vickey', 500, 500).maxHp).toBe(solo * 2);
    start(1, 4);
    expect(g.createEnemy('vickey', 500, 500).maxHp).toBe(solo * 6);
  });

  it('a boss already in play scales up when players join, keeping its share of health', () => {
    start(1, 1);
    const boss = g.createEnemy('vickey', 500, 500);
    const solo = boss.maxHp;
    boss.hp = solo / 2;
    start(1, 3);
    g.enemies = [boss];
    g.rescaleBossHpForPlayers();
    expect(boss.maxHp).toBe(solo * 4);
    expect(boss.hp).toBe(solo * 2);
  });

  it('the game goes on while one hero is still standing', () => {
    start(1, 2);
    g.player.lives = 0;
    g.loop(performance.now() + 50);
    expect(callbacks.onGameOver).not.toHaveBeenCalled();
    expect(engine.isPlaying).toBe(true);
  });
});

describe('the story pages between the stages', () => {
  type Told = { ufoAbduction: unknown; stageTransitionTimer: number; caveExtraction: unknown; stageIntroCutscene: unknown; currentStage: number; finishChitwanStage(): void; playFarewellVideo(): void; startShmupStage(kind?: string): void };
  const t = () => engine as unknown as Told;
  const told = () => callbacks.onStory.mock.calls.map((c) => c[0]);

  it.each([
    ['1-2', 1, (): void => { t().ufoAbduction = { x: 600, z: 500, timer: 11.79, heliX: 600, heliY: 100, bumpTriggered: true, blastTriggered: true }; }, undefined],
    ['2-2', 2, (): void => { t().stageTransitionTimer = 0.01; }, '2-2'],
    ['3-2', 3, (): void => { t().stageTransitionTimer = 0.01; }, '3-1'],
  ] as const)('page %s comes after stage %i-1, and the stage only once it has been read', (page, stage, clear, kind) => {
    start(stage, 1, 'kiran');
    const fly = vi.spyOn(t(), 'startShmupStage').mockImplementation(() => {});
    t().stageIntroCutscene = null;
    clear();
    for (let i = 0; i < 5; i++) g.update(1 / 30);
    expect(told()).toEqual([page]);
    expect(callbacks.onStory.mock.calls[0][1]).toBe('kiran');
    expect(engine.isPlaying).toBe(false); // the game stands still
    expect(fly).not.toHaveBeenCalled();
    callbacks.onStory.mock.calls[0][2]();
    expect(engine.isPlaying).toBe(true);
    expect(fly).toHaveBeenCalledTimes(1);
    expect(fly.mock.calls[0][0]).toBe(kind);
  });
  it('Chitwan leads to the page of the final stage; score and lives come along, and the stage counts as reached at once', () => {
    start(4);
    g.player.lives = 3;
    g.player.score = 5000;
    t().finishChitwanStage();
    expect(told()).toEqual(['5']);
    expect(callbacks.onStageReached).toHaveBeenLastCalledWith(5);
    expect(t().currentStage).toBe(4);
    callbacks.onStory.mock.calls[0][2]();
    expect(t().currentStage).toBe(5);
    expect(engine.isPlaying).toBe(true);
    expect(g.player.lives).toBe(3);
    expect(g.player.score).toBe(6500);
  });
  it('once the saucer has the three bosses: the ending stories, and only then the farewell video', () => {
    start(5);
    const film = vi.spyOn(t(), 'playFarewellVideo').mockImplementation(() => {});
    t().stageIntroCutscene = null;
    t().caveExtraction = { bodies: [], idx: 0, phase: 'fade', t: 0.29, ufoX: 0, ufoY: 0, fromX: 0, fromY: 0, flash: 0, sparkles: [] };
    for (let i = 0; i < 4; i++) g.update(1 / 30);
    expect(told()).toEqual(['ending']);
    expect(film).not.toHaveBeenCalled();
    callbacks.onStory.mock.calls[0][2]();
    expect(film).toHaveBeenCalledTimes(1);
  });
});

describe('the way to Vickey in stage 1-1', () => {
  it('leads a few steps on from the excavator, to a fight right in front of the palace', () => {
    start(1);
    const boss = g.waves.find((w) => w.isBoss)!;
    const digger = g.waves.find((w) => w.machine)!;
    const arenaEnd = digger.lockX + 1280 - 35; // as far right as a hero can stand when the excavator falls
    expect(boss.triggerX - arenaEnd).toBeGreaterThan(200);
    expect(boss.lockX + 640).toBe(PALACE_X);
    for (const w of g.waves) if (!w.isBoss) w.spawned = w.cleared = true;
    g.player.x = arenaEnd;
    g.updateWavesAndCamera();
    expect(boss.spawned).toBe(false);
    g.player.x = boss.triggerX + 1;
    g.updateWavesAndCamera();
    expect(boss.spawned).toBe(true);
  });
  it('in stage 2-1 is a walk on from the truck fight, at the far end of the promenade', () => {
    start(2);
    const viewW = (g as unknown as { viewW: number }).viewW;
    const boss = g.waves.find((w) => w.isBoss)!;
    const truck = g.waves.find((w) => w.machine)!;
    expect(boss.lockX).toBe(Math.min(8320, 9600 - viewW));
    // the truck arena ends at its lock + one screen: Vickey only starts some steps past that
    expect(boss.triggerX).toBeGreaterThan(truck.lockX + viewW + 150);
  });
});

describe.each(['quesadilla1', 'quesadilla2'] as EnemyType[])("%s's stomp", (type) => {
  /** he raises his foot with the hero `ahead` px in front of him; returns the health lost and how long he rests */
  function stomp(o: { ahead?: number; keys?: string[]; jumpAt?: number } = {}): { lost: number; rest: number } {
    start(5);
    (g as unknown as { stageIntroCutscene: unknown }).stageIntroCutscene = null;
    for (const w of g.waves) w.spawned = w.cleared = true;
    g.cameraX = 1000;
    Object.assign(g.player, { x: 1500, z: 560, yOffset: 0, vy: 0, invulnTimer: 0, state: 'idle' });
    const q = g.createEnemy(type, 1500 + (o.ahead ?? 134), 560);
    Object.assign(q, { state: 'windup', armor: 1, stateTimer: 1, facing: (o.ahead ?? 134) > 0 ? -1 : 1, yOffset: 0, vy: 0, animTime: 0, targetPlayerId: g.player.id });
    g.enemies = [q];
    for (const k of o.keys ?? []) g.keys.add(k);
    let hp = g.player.hp, lost = 0, slammed = false, rest = 0;
    for (let i = 0; i < 120; i++) {
      if (o.jumpAt !== undefined && i === Math.round(o.jumpAt * 60)) (engine as unknown as { handleJumpPress(p: Player): void }).handleJumpPress(g.player);
      g.update(1 / 60);
      lost += Math.max(0, hp - g.player.hp);
      hp = g.player.hp;
      if (q.state === 'slam') slammed = true;
      else if (slammed) { rest = q.aiCooldown; break; }
    }
    expect(slammed).toBe(true);
    return { lost, rest };
  }

  it('still hurts a hero who stays where they are, and then he rests', () => {
    const r = stomp();
    expect(r.lost).toBeGreaterThan(0);
    expect(r.rest).toBeGreaterThan(0.8);
  });

  it('misses a hero who walks away or changes lane during the warning', () => {
    expect(stomp({ keys: ['ArrowLeft'] }).lost).toBe(0);
    expect(stomp({ keys: ['ArrowUp'] }).lost).toBe(0);
    expect(stomp({ keys: ['ArrowDown'] }).lost).toBe(0);
  });

  it('misses a hero in the air, and one who lands after the foot is down', () => {
    for (const jumpAt of [0.45, 0.7, 0.95]) expect(stomp({ jumpAt }).lost).toBe(0);
    expect(stomp({ jumpAt: 0 }).lost).toBeGreaterThan(0); // (much too early)
  });
});
