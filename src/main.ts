import './style.css';
// glTF textures as <img> (survive iPhone GPU resets; see gltfImages.ts). Lazy: GLTFLoader stays out of the startup chunk.
void import('./gltfImages');
import { preloadStageTextures } from './texturePreload';
import { playVideoCutscene, type CutsceneStep } from './videoCutscene';
import { drawUfo3D } from './ufo3d';
import { SoundEngine } from './audio';
import { onGraphicsLowered } from './memoryGuard';
import { DEFAULT_PRESET, applyGraphicsPreset, isIPhone, getGraphicsSettings, MAX_FEATURE_LABELS, setMaxFeature, updateGraphicsSettings, type GraphicsPreset, type MaxFeatureKey } from './graphicsSettings';
import { CHARACTER_STORIES, CharacterStory } from './characterStories';
import pkg from '../package.json';
import { BeatEmUpEngine, PLAYER_MAX_HP } from './engine';
import { DeviceChoice, getConnectedGamepads, padHardwareName, pollGamepad } from './gamepad';
import { SpriteBank } from './sprites';
import { focusGraphicsPreview, mountGraphicsPreview, type PreviewFeature } from './graphicsPreview';
import { GamePersistence, getStoredPlayerName, setStoredPlayerName } from './supabaseClient';
import { FighterId, HighScoreRow, SavedSession } from './types';
import { loadLocalStageSave, saveLocalStageProgress } from './stageSave';
import { isNewerVersion } from './version';
import { DomTalkingPortrait } from './talkingPortrait';

interface DesktopUpdatePayload {
  status: 'checking' | 'available' | 'up-to-date' | 'downloading' | 'downloaded' | 'installing' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

interface AndroidAppUpdaterPlugin {
  getAppVersion: () => Promise<{ version: string }>;
  downloadAndInstallApk: (opts: { url: string }) => Promise<void>;
  exitApp?: () => Promise<void>;
  addListener: (
    event: 'updateProgress',
    cb: (data: { status: 'downloading' | 'installing'; percent?: number }) => void
  ) => Promise<{ remove: () => Promise<void> }>;
}

declare global {
  interface Window {
    desktopApp?: {
      isDesktop: boolean;
      platform?: string;
      arch?: string;
      version: string;
      toggleFullscreen: () => Promise<boolean>;
      isFullscreen: () => Promise<boolean>;
      quitApp: () => Promise<void>;
      checkForUpdates: () => Promise<void>;
      downloadAndInstallUpdate: () => Promise<void>;
      installDownloadedUpdate: () => Promise<void>;
      onUpdateStatus: (cb: (payload: DesktopUpdatePayload) => void) => void;
      onFullscreenChanged: (cb: (isFs: boolean) => void) => void;
    };
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
      platform?: string;
      Plugins?: {
        AppUpdater?: AndroidAppUpdaterPlugin;
        ScreenMode?: { setLandscapeFullscreen: (o: { enabled: boolean }) => Promise<{ enabled: boolean }> };
      };
    };
    __TAURI__?: unknown;
    __TAURI_INTERNALS__?: unknown;
  }
}

function isElectronWrapper(): boolean {
  return Boolean(window.desktopApp?.isDesktop);
}

function isTauriWrapper(): boolean {
  return Boolean(window.__TAURI__ || window.__TAURI_INTERNALS__);
}

function isAndroidNativeWrapper(): boolean {
  const cap = window.Capacitor;
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function') return cap.isNativePlatform();
  return Boolean(cap.platform && cap.platform !== 'web');
}

function isNativeWrapper(): boolean {
  return isElectronWrapper() || isTauriWrapper() || isAndroidNativeWrapper();
}

type GraphicsFilter = 'none' | 'scanlines' | 'trinitron';
const GFX_STORAGE_KEY = 'clash_graphics_filter';
let availableUpdateVersion: string | null = null;
const CURRENT_APP_VERSION = pkg.version;

let userInitiatedUpdateCheck = false;

function showArcadeUpdateOverlay(title: string, bodyHtml: string, percent: number | null = null, allowClose = false): void {
  let modal = document.getElementById('arcade-update-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'arcade-update-modal';
    modal.style.cssText =
      'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(4,2,10,0.84);backdrop-filter:blur(4px);padding:16px;';
    document.body.appendChild(modal);
  }
  const barHtml =
    percent !== null
      ? `<div style="width:100%;height:14px;background:#1e293b;border:2px solid #38bdf8;border-radius:6px;overflow:hidden;margin:14px 0 6px;">
           <div style="width:${Math.max(0, Math.min(100, percent))}%;height:100%;background:linear-gradient(90deg,#0284c7,#38bdf8,#4ade80);transition:width 0.15s ease;"></div>
         </div>`
      : '';
  modal.innerHTML = `
    <div class="panel" style="background:rgba(10,6,16,0.96);border-color:#38bdf8;max-width:460px;width:100%;padding:20px 18px;text-align:center;">
      <div class="arcade-title" style="font-size:14px;color:#facc15;margin-bottom:10px;">${escapeHtml(title)}</div>
      <div style="font-family:'Rajdhani',sans-serif;font-size:16px;font-weight:700;color:#e2e8f0;line-height:1.45;">${bodyHtml}</div>
      ${barHtml}
      ${
        allowClose
          ? '<div class="btn-row" style="justify-content:center;margin-top:16px;"><button id="arcade-update-close" class="arcade-btn secondary">CLOSE</button></div>'
          : ''
      }
    </div>
  `;
  document.getElementById('arcade-update-close')?.addEventListener('click', () => {
    modal?.remove();
  });
}

/**
 * Newest released version (+ its APK link). Reads /version.json from the Vercel site (CORS-enabled, no rate
 * limit); only if that fails does it ask GitHub's REST API, which allows just 60 unauthenticated calls an hour
 * per IP and answers HTTP 403 past that (that 403 used to block updates entirely).
 */
const RELEASE_REPO = 'vickeyshrestha/Multiple-Dragon';
async function fetchLatestReleaseInfo(timeoutMs = 8000): Promise<{ version: string; apkUrl: string }> {
  const withTimeout = async (url: string, init: RequestInit = {}) => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: ctrl.signal, cache: 'no-store' });
    } finally {
      window.clearTimeout(timer);
    }
  };
  const apkFor = (v: string) => `https://github.com/${RELEASE_REPO}/releases/download/v${v}/Injured-Dragons-${v}.apk`;
  // Cloudflare Pages first, then the Vercel site (both serve the same build), then GitHub
  for (const site of ['https://injured-dragons.pages.dev', 'https://clash-in-kathmandu.vercel.app']) {
    try {
      const res = await withTimeout(`${site}/version.json?t=${Date.now()}`);
      if (res.ok) {
        const data = (await res.json()) as { version?: string };
        const v = String(data.version || '').replace(/^v/i, '').trim();
        if (/^\d+\.\d+\.\d+/.test(v)) return { version: v, apkUrl: apkFor(v) };
      }
    } catch {
      // try the next source
    }
  }
  const res = await withTimeout(`https://api.github.com/repos/${RELEASE_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`Update server unreachable (HTTP ${res.status})`);
  const release = (await res.json()) as { tag_name?: string; assets?: Array<{ name?: string; browser_download_url?: string }> };
  const v = (release.tag_name || '').replace(/^v/i, '').trim();
  const apk = (release.assets || []).find((a) => a.name && /\.apk$/i.test(a.name) && a.browser_download_url);
  return { version: v, apkUrl: apk?.browser_download_url || (v ? apkFor(v) : '') };
}

async function runInAppUpdateFlow(): Promise<void> {
  if (!isNativeWrapper()) return;
  userInitiatedUpdateCheck = true;

  if (isElectronWrapper()) {
    showArcadeUpdateOverlay('SYSTEM UPDATE', 'Checking for updates...', null, false);
    await window.desktopApp!.checkForUpdates();
    return;
  }

  if (isAndroidNativeWrapper()) {
    const updater = window.Capacitor?.Plugins?.AppUpdater;
    if (!updater) {
      showArcadeUpdateOverlay('UPDATE ERROR', 'Native Android updater plugin is unavailable.', null, true);
      return;
    }
    showArcadeUpdateOverlay('SYSTEM UPDATE', 'Checking for updates...', null, false);
    let progressHandle: { remove: () => Promise<void> } | null = null;
    try {
      const { version: installedVer } = await updater.getAppVersion().catch(() => ({ version: CURRENT_APP_VERSION }));
      const { version: latestVer, apkUrl } = await fetchLatestReleaseInfo(15000);
      if (!latestVer || !isNewerVersion(latestVer, installedVer)) {
        showArcadeUpdateOverlay(
          'UP TO DATE',
          `You are already on the latest version! <span style="color:#4ade80;">(v${escapeHtml(installedVer)})</span>`,
          null,
          true
        );
        return;
      }
      if (!apkUrl) throw new Error(`No .apk found for v${latestVer}.`);

      showArcadeUpdateOverlay('SYSTEM UPDATE', `Downloading v${escapeHtml(latestVer)} — 0%...`, 0, false);
      progressHandle = await updater.addListener('updateProgress', (ev) => {
        if (ev.status === 'downloading') {
          const pct = ev.percent ?? 0;
          showArcadeUpdateOverlay('SYSTEM UPDATE', `Downloading v${escapeHtml(latestVer)} — ${pct}%...`, pct, false);
        } else if (ev.status === 'installing') {
          showArcadeUpdateOverlay('SYSTEM UPDATE', 'Installing...', 100, false);
        }
      });

      await updater.downloadAndInstallApk({ url: apkUrl });
      setTimeout(() => document.getElementById('arcade-update-modal')?.remove(), 1200);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Offline or update failed');
      showArcadeUpdateOverlay('UPDATE ERROR', `<span style="color:#f87171;">${escapeHtml(msg)}</span>`, null, true);
    } finally {
      if (progressHandle) {
        void progressHandle.remove();
      }
    }
  }
}

/**
 * Android APK launch gate: before the game opens, check GitHub for a newer release and download + install it.
 * Offline / slow network / any failure -> fall straight through and launch the installed version.
 */
async function androidLaunchUpdateGate(): Promise<void> {
  if (!isAndroidNativeWrapper()) return;
  const updater = window.Capacitor?.Plugins?.AppUpdater;
  if (!updater) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const close = () => document.getElementById('arcade-update-modal')?.remove();
  showArcadeUpdateOverlay('SYSTEM UPDATE', 'Checking for updates...', null, false);
  let progressHandle: { remove: () => Promise<void> } | null = null;
  try {
    const { version: installedVer } = await updater.getAppVersion().catch(() => ({ version: CURRENT_APP_VERSION }));
    const { version: latestVer, apkUrl } = await fetchLatestReleaseInfo(8000);
    if (!latestVer || !isNewerVersion(latestVer, installedVer) || !apkUrl) {
      close();
      return;
    }
    showArcadeUpdateOverlay('SYSTEM UPDATE', `New version v${escapeHtml(latestVer)} found. Downloading — 0%...`, 0, false);
    progressHandle = await updater.addListener('updateProgress', (ev) => {
      if (ev.status === 'downloading') {
        const pct = ev.percent ?? 0;
        showArcadeUpdateOverlay('SYSTEM UPDATE', `Downloading v${escapeHtml(latestVer)} — ${pct}%...`, pct, false);
      } else if (ev.status === 'installing') {
        showArcadeUpdateOverlay('SYSTEM UPDATE', 'Installing...', 100, false);
      }
    });
    await updater.downloadAndInstallApk({ url: apkUrl });
    // The Android installer is now on screen; if it is dismissed, the player can still play this version.
    await new Promise<void>((resolve) => {
      showArcadeUpdateOverlay(
        'INSTALLING UPDATE',
        `Tap <b>UPDATE</b> on the Android prompt to install v${escapeHtml(latestVer)}.<br/><br/>
         <button id="arcade-update-skip" class="arcade-btn secondary">PLAY v${escapeHtml(installedVer)} INSTEAD</button>`,
        100,
        false
      );
      document.getElementById('arcade-update-skip')?.addEventListener('click', () => resolve());
    });
    close();
  } catch {
    close(); // offline, timeout, rate limit, missing install permission: launch the installed version
  } finally {
    if (progressHandle) void progressHandle.remove();
  }
}

async function checkLatestReleaseOnLaunch(): Promise<void> {
  if (!isNativeWrapper()) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    const { version: latest } = await fetchLatestReleaseInfo(8000);
    const cur = window.desktopApp?.version || CURRENT_APP_VERSION;
    if (latest && isNewerVersion(latest, cur)) {
      availableUpdateVersion = latest;
      if (document.getElementById('menu-update') && document.getElementById('menu-story')) {
        renderMainMenuScreen();
      }
    }
  } catch {
    // Offline or rate-limited; ignore silently
  }
}
let currentGraphicsFilter: GraphicsFilter = (() => {
  try {
    const saved = localStorage.getItem(GFX_STORAGE_KEY);
    if (saved === 'scanlines' || saved === 'trinitron' || saved === 'none') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'none'; // first-time players start with no screen filter
})();

function applyGraphicsFilter(filter: GraphicsFilter): void {
  currentGraphicsFilter = filter;
  try {
    localStorage.setItem(GFX_STORAGE_KEY, filter);
  } catch {
    // Ignore storage errors
  }
  const shell = document.querySelector('.arcade-shell');
  if (shell) {
    shell.classList.remove('filter-none', 'filter-scanlines', 'filter-trinitron');
    shell.classList.add(`filter-${filter}`);
  }
}

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const overlay = document.getElementById('ui-overlay') as HTMLDivElement;

let desktopFullscreenState = false;
function isFullscreenActive(): boolean {
  if (window.desktopApp?.isDesktop) return desktopFullscreenState;
  return Boolean(document.fullscreenElement);
}

function syncFullscreenUi(): void {
  const active = isFullscreenActive();
  document.body.classList.toggle('is-fullscreen', active);
  const label = active ? 'EXIT FULLSCREEN' : 'FULLSCREEN';
  for (const id of ['menu-fullscreen', 'opt-fullscreen', 'btn-fullscreen']) {
    const el = document.getElementById(id);
    if (el) el.textContent = label;
  }
  const fab = document.getElementById('pc-fs-btn');
  if (fab) fab.textContent = active ? '✕ EXIT FS' : '⛶ FULLSCREEN';
}

async function toggleFullscreen(): Promise<void> {
  if (window.desktopApp?.isDesktop) {
    return;
  }
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    // Ignore if browser blocks non-gesture fullscreen
  }
  syncFullscreenUi();
}

const sprites = new SpriteBank();
const sound = new SoundEngine();
const persistence = new GamePersistence();

let activeSession: SavedSession | null = null;
let topScores: HighScoreRow[] = [];
let pressEnterListener: ((e: KeyboardEvent) => void) | null = null;
let local2PEnabled = false;
let multiplayerCount: 1 | 2 | 3 | 4 = 1;
let userCustomizedDevices = false;

// P1 defaults to AUTO: the keyboard or whichever controller is used first. Any other controller that presses
// Start drops in as P2 / P3 / P4 (it used to hard-assign P1 to controller 1 whenever one was plugged in, so a
// keyboard player's friend pressing Start took over Player 1).
const detectStartupDevices = (): [DeviceChoice, DeviceChoice, DeviceChoice, DeviceChoice] => {
  const connected = getConnectedGamepads().map((g) => (`gamepad${g.index}`) as DeviceChoice);
  const pads: DeviceChoice[] = [...connected, ...(['gamepad0', 'gamepad1', 'gamepad2', 'gamepad3'] as DeviceChoice[]).filter((p) => !connected.includes(p))];
  return ['any', pads[0], pads[1], pads[2]];
};

let [p1DeviceChoice, p2DeviceChoice, p3DeviceChoice, p4DeviceChoice] = detectStartupDevices();

if (typeof window !== 'undefined') {
  window.addEventListener('gamepadconnected', () => {
    if (userCustomizedDevices) return;
    // Only auto-assign on startup/menus before a run has started
    if (document.getElementById('overlay')?.style.display !== 'none') {
      [p1DeviceChoice, p2DeviceChoice, p3DeviceChoice, p4DeviceChoice] = detectStartupDevices();
    }
  });
}
if (typeof window !== 'undefined') {
  // Keyboard used in the menus -> AUTO P1 starts on the keyboard
  window.addEventListener('keydown', () => {
    if (document.getElementById('overlay')?.style.display !== 'none') engine.menuLastPadIndex = null;
  });
}
let p2SelectedFighter: FighterId = 'kiran';
let p3SelectedFighter: FighterId = 'striker';
let p4SelectedFighter: FighterId = 'khukuri';
let devModeUnlocked = false;
let devFlyCameraEnabled = false;
/** dev: 0 = off, 1 = one-hit kills everyone, 2 = one-hit kills regular enemies only (bosses / mini-bosses normal) */
let devOneHitMode: 0 | 1 | 2 = 0;
/** Dev Mode: bombs never run out in the jet stages (1-2; 3-2 has no bombs, its plasma beam charges instantly) / the run & gun (2-2) */
let devInfBombsJet = false;
let devInfBombsRun = false;

function buildExtraConfigs(): Array<{ fighter: FighterId; device: DeviceChoice }> {
  const all: Array<{ fighter: FighterId; device: DeviceChoice }> = [
    { fighter: p2SelectedFighter, device: p2DeviceChoice },
    { fighter: p3SelectedFighter, device: p3DeviceChoice },
    { fighter: p4SelectedFighter, device: p4DeviceChoice },
  ];
  return all.slice(0, Math.max(0, multiplayerCount - 1));
}

function isPcDevice(): boolean {
  return !(window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 900);
}

const engine = new BeatEmUpEngine(canvas, sprites, sound, persistence, {
  onGameOver: (stats) => {
    void handleRunEnd(false, stats);
  },
  onVictory: (stats) => {
    void handleRunEnd(true, stats);
  },
  onExitToMenu: () => {
    sound.stopMusic();
    sound.playIntroMusic();
    renderMainMenuScreen();
  },
  onGraphicsFilterChange: (filter) => {
    applyGraphicsFilter(filter);
  },
  onDevicesChanged: ([d1, d2, d3, d4]) => {
    userCustomizedDevices = true;
    p1DeviceChoice = d1;
    p2DeviceChoice = d2;
    p3DeviceChoice = d3;
    p4DeviceChoice = d4;
  },
  onGraphicsSettingsChanged: () => {
    // Pause-menu graphics edits are saved in graphicsSettings; the Options page re-reads them when opened
  },
  onToggleFullscreen: () => {
    void toggleFullscreen();
  },
  onStageReached: (stage) => {
    if (stage >= 2) {
      saveLocalStageProgress(stage, selectedFighter);
    }
  },
});

async function handleRunEnd(
  victory: boolean,
  stats: { score: number; koCount: number; timeSeconds: number; bossDefeated: boolean }
): Promise<void> {
  const playerName = getStoredPlayerName();
  await persistence.submitHighScore({
    player_name: playerName,
    score: stats.score,
    ko_count: stats.koCount,
    time_seconds: stats.timeSeconds,
    boss_defeated: stats.bossDefeated,
  });
  topScores = await persistence.fetchTopScores(6);
  activeSession = null;
  renderEndScreen(victory, stats);
}

let pressStartPadCleanup: (() => void) | null = null;

function clearPressEnterListener(): void {
  pressStartPadCleanup?.();
  pressStartPadCleanup = null;
  if (pressEnterListener) {
    window.removeEventListener('keydown', pressEnterListener);
    pressEnterListener = null;
  }
}

function renderVickeyIntro(): Promise<void> {
  return new Promise((resolve) => {
    const soundHint = !sound.isIntroPlaying()
      ? `<div class="tap-sound-hint" id="tap-sound-hint">TAP / CLICK FOR SOUND</div>`
      : '';
    overlay.innerHTML = `
      <div class="presents-screen">
        <div class="presents-logo">VICKEY ENTERTAINMENT</div>
        <div class="presents-sub">PRESENTS</div>
        ${soundHint}
      </div>
    `;
    window.setTimeout(() => {
      resolve();
    }, 4000);
  });
}

function renderGoreTitleIntro(): Promise<void> {
  return new Promise((resolve) => {
    const soundHint = !sound.isIntroPlaying()
      ? `<div class="tap-sound-hint" id="tap-sound-hint">TAP / CLICK FOR SOUND</div>`
      : '';
    overlay.innerHTML = `
      <div class="gore-intro">
        <div class="gore-splatter"></div>
        <div class="gore-slash"></div>
        <div class="gore-title">INJURED DRAGONS</div>
        <div class="gore-drips">
          <span class="gore-drip"></span>
          <span class="gore-drip"></span>
          <span class="gore-drip"></span>
          <span class="gore-drip"></span>
          <span class="gore-drip"></span>
          <span class="gore-drip"></span>
        </div>
        ${soundHint}
      </div>
    `;
    window.setTimeout(() => {
      resolve();
    }, 4000);
  });
}

function renderPressEnterScreen(): void {
  clearPressEnterListener();
  overlay.innerHTML = `
    <div class="press-start-bg brawl-title" id="press-enter-bg">
      ${brawlBackdrop()}
      <div class="brawl-title-inner" id="press-enter-panel">
        <img class="brawl-logo" src="/title-logo.webp" alt="Injured Dragons" />
        <button id="btn-press-enter" class="brawl-press" type="button">PRESS START</button>
      </div>
      <div class="brawl-lineup" aria-hidden="true">
        ${BRAWL_HEROES.map(
          (h, i) => `<div class="brawl-card" style="--i:${i};--tilt:${[-6, 3, -3, 6][i]}deg;--c:${h.color};"><img src="${h.portrait}" alt="" /><span>${h.name}</span></div>`
        ).join('')}
      </div>
      <div class="brawl-copy">&copy; 2026 A GAME BY VICKEY SHRESTHA &bull; ALL RIGHTS RESERVED</div>
    </div>
  `;

  const unlockDevMode = () => {
    devModeUnlocked = true;
    sound.resumeIfNeeded();
    sound.playGoChime();
    const panel = document.getElementById('press-enter-panel');
    if (panel && !document.getElementById('dev-unlocked-badge')) {
      const badge = document.createElement('div');
      badge.id = 'dev-unlocked-badge';
      badge.style.cssText =
        'margin-top:10px;padding:6px 12px;border-radius:6px;background:rgba(124,58,237,0.9);border:1.5px solid #c084fc;color:#fde047;font-family:"Press Start 2P",monospace;font-size:10px;';
      badge.textContent = 'DEV MODE UNLOCKED!';
      panel.appendChild(badge);
    }
  };

  const proceed = () => {
    clearPressEnterListener();
    if (!sound.isIntroPlaying()) sound.playIntroMusic();
    sound.playGoChime();
    renderMainMenuScreen();
  };

  let typedBuf = '';
  let mobileSeq: Array<'punch' | 'kick'> = [];
  const pushMobileInput = (move: 'punch' | 'kick') => {
    sound.resumeIfNeeded();
    sound.playWhoosh();
    mobileSeq = [...mobileSeq, move].slice(-5);
    if (mobileSeq.join(',') === 'punch,punch,kick,kick,punch') {
      unlockDevMode();
    }
  };

  // Mobile dev-mode code is entered on the regular on-screen PUNCH / KICK buttons while this screen is up
  const onTitlePunch = (e: Event) => {
    e.stopPropagation();
    pushMobileInput('punch');
  };
  const onTitleKick = (e: Event) => {
    e.stopPropagation();
    pushMobileInput('kick');
  };
  const atkBtn = document.getElementById('btn-atk');
  const kickBtn = document.getElementById('btn-kick');
  atkBtn?.addEventListener('pointerdown', onTitlePunch);
  kickBtn?.addEventListener('pointerdown', onTitleKick);
  pressStartPadCleanup = () => {
    atkBtn?.removeEventListener('pointerdown', onTitlePunch);
    kickBtn?.removeEventListener('pointerdown', onTitleKick);
  };

  pressEnterListener = (e: KeyboardEvent) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      proceed();
      return;
    }
    if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
      typedBuf = (typedBuf + e.key.toLowerCase()).slice(-14);
      if (typedBuf === 'vickeyshrestha') {
        unlockDevMode();
      }
    }
  };
  window.addEventListener('keydown', pressEnterListener);
  document.getElementById('press-enter-bg')?.addEventListener('click', proceed);
}

/** the four fighters shown on the title and main menu (photo panels, comic style) */
const BRAWL_HEROES = [
  { id: 'saroj', name: 'SAROJ', portrait: '/portraits/saroj.jpg', color: '#ef4444' },
  { id: 'kiran', name: 'KIRAN', portrait: '/portraits/kiran.jpg', color: '#22c55e' },
  { id: 'striker', name: 'MANOJ', portrait: '/portraits/striker.jpg', color: '#3b82f6' },
  { id: 'khukuri', name: 'ABHAS', portrait: '/portraits/khukuri.jpg', color: '#f59e0b' },
] as const;

/** title / menu backdrop: the dragon art slowly drifting, comic halftone dots and burst rays over it */
function brawlBackdrop(dim = false): string {
  return `<div class="brawl-bg${dim ? ' dim' : ''}"></div><div class="brawl-rays"></div><div class="brawl-dots"></div>`;
}

/** main menu entry: label, one-line pitch for the speech bubble, and which fighter presents it */
type BrawlItem = { id: string; label: string; desc: string; hero: number; disabled?: boolean; tone?: string };

function renderMainMenuScreen(): void {
  clearPressEnterListener();
  const stageSave = loadLocalStageSave();
  const canContinue = stageSave.unlockedStage >= 2;
  const appVer = window.desktopApp?.version || CURRENT_APP_VERSION;
  const nativeWrap = isNativeWrapper();
  const items: BrawlItem[] = [
    { id: 'menu-story', label: 'PLAY GAME', desc: 'A brand new brawl, from the Kathmandu streets to the very end!', hero: 0 },
    {
      id: 'menu-continue',
      label: 'CONTINUE',
      desc: canContinue ? 'Jump back in at the last stage you reached.' : 'Clear Stage 1 first to unlock CONTINUE.',
      hero: 1,
      disabled: !canContinue,
      tone: 'green',
    },
    ...(devModeUnlocked ? [{ id: 'menu-dev', label: 'DEV MODE', desc: 'Stage select and test tools.', hero: 3, tone: 'purple' }] : []),
    { id: 'menu-options', label: 'OPTIONS', desc: 'Graphics, sound and controllers.', hero: 2 },
    ...(nativeWrap
      ? [
          {
            id: 'menu-update',
            label: availableUpdateVersion ? `UPDATE TO v${escapeHtml(availableUpdateVersion)}` : 'CHECK FOR UPDATE',
            desc: availableUpdateVersion ? 'A new version is out: grab it now!' : `You are on v${escapeHtml(appVer)}.`,
            hero: 0,
            tone: availableUpdateVersion ? 'blue' : undefined,
          },
        ]
      : []),
    { id: 'menu-credits', label: 'CREDITS', desc: 'The crew behind Injured Dragons.', hero: 1 },
    { id: 'menu-scores', label: 'HIGH SCORES', desc: 'The toughest brawlers of all.', hero: 2 },
    ...(devModeUnlocked ? [{ id: 'menu-admin', label: 'ADMIN', desc: 'Admin tools.', hero: 3 }] : []),
    { id: 'menu-exit', label: 'EXIT GAME', desc: 'Leaving already? Kathmandu still needs you!', hero: 3, tone: 'red' },
  ];
  overlay.innerHTML = `
    <div class="press-start-bg brawl-menu">
      ${brawlBackdrop(true)}
      <div class="brawl-menu-head">
        <img class="brawl-menu-logo" src="/title-logo.webp" alt="Injured Dragons" />
        <div class="brawl-menu-title">MAIN MENU</div>
      </div>
      ${
        nativeWrap && availableUpdateVersion
          ? `<div id="menu-update-notice" class="brawl-update">NEW VERSION v${escapeHtml(availableUpdateVersion)} AVAILABLE!</div>`
          : ''
      }
      <div class="brawl-menu-body">
        <div class="menu-stack brawl-list">
          ${items
            .map(
              (it, i) =>
                `<button id="${it.id}" type="button" class="brawl-item${it.tone ? ` tone-${it.tone}` : ''}" style="--i:${i};" data-i="${i}" ${
                  it.disabled ? 'aria-disabled="true" data-locked="1"' : ''
                }><span>${it.label}</span></button>`
            )
            .join('')}
        </div>
        <div class="brawl-showcase" aria-hidden="true">
          <div class="brawl-panel"><img id="brawl-hero-img" src="${BRAWL_HEROES[0].portrait}" alt="" /><div id="brawl-hero-name" class="brawl-hero-name">${BRAWL_HEROES[0].name}</div></div>
          <div id="brawl-bubble" class="brawl-bubble">${items[0].desc}</div>
        </div>
      </div>
      <div class="brawl-hints">
        <span>${'ontouchstart' in window ? 'TAP TO CHOOSE' : '&#9650;&#9660; MOVE &nbsp; ENTER / A SELECT &nbsp; ESC / B BACK'}</span>
        <span id="menu-version-badge">v${escapeHtml(appVer)}</span>
      </div>
    </div>
  `;

  // one highlighted entry (keyboard, mouse, touch and controller all move the same one)
  const buttons = Array.from(overlay.querySelectorAll<HTMLButtonElement>('.brawl-item'));
  const heroImg = document.getElementById('brawl-hero-img') as HTMLImageElement | null;
  const heroName = document.getElementById('brawl-hero-name');
  const bubble = document.getElementById('brawl-bubble');
  const panel = overlay.querySelector<HTMLElement>('.brawl-panel');
  let sel = -1;
  const select = (i: number, quiet = false) => {
    i = (i + buttons.length) % buttons.length;
    if (i === sel) return;
    sel = i;
    buttons.forEach((b, k) => b.classList.toggle('is-sel', k === i));
    const it = items[i];
    const hero = BRAWL_HEROES[it.hero];
    if (heroImg && heroImg.getAttribute('src') !== hero.portrait) {
      heroImg.src = hero.portrait;
      if (heroName) heroName.textContent = hero.name;
      panel?.style.setProperty('--c', hero.color);
      panel?.classList.remove('pop');
      void panel?.offsetWidth; // restart the pop-in
      panel?.classList.add('pop');
    }
    if (bubble) {
      bubble.textContent = it.desc;
      bubble.classList.remove('pop');
      void bubble.offsetWidth;
      bubble.classList.add('pop');
    }
    if (!quiet) sound.playTypeBlip();
  };
  select(0, true);
  buttons.forEach((b, i) => {
    b.addEventListener('mouseenter', () => select(i));
    b.addEventListener('focus', () => select(i));
  });
  // a controller moves its own highlight (gp-selected): follow it
  const follow = new MutationObserver(() => {
    const k = buttons.findIndex((b) => b.classList.contains('gp-selected'));
    if (k >= 0) select(k);
  });
  buttons.forEach((b) => follow.observe(b, { attributes: true, attributeFilter: ['class'] }));
  pressStartPadCleanup = () => follow.disconnect();
  pressEnterListener = (e: KeyboardEvent) => {
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault();
      select(sel + (e.code === 'ArrowDown' ? 1 : -1));
    } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ') {
      e.preventDefault();
      buttons[sel]?.click();
    } else if (e.code === 'Escape' || e.code === 'Backspace') {
      e.preventDefault();
      renderPressEnterScreen();
    }
  };
  window.addEventListener('keydown', pressEnterListener);
  // locked entries (CONTINUE before Stage 2) stay visible and selectable, but do nothing
  buttons.forEach((b) =>
    b.addEventListener(
      'click',
      (e) => {
        if (b.dataset.locked) {
          e.stopImmediatePropagation();
          b.classList.remove('shake');
          void b.offsetWidth;
          b.classList.add('shake');
          return;
        }
        sound.playGoChime();
      },
      true
    )
  );

  document.getElementById('menu-story')?.addEventListener('click', () => {
    local2PEnabled = false;
    multiplayerCount = 1;
    renderFighterSelectScreen();
  });
  document.getElementById('menu-continue')?.addEventListener('click', () => {
    if (stageSave.unlockedStage >= 2) {
      renderContinueNoticeScreen();
    }
  });
  document.getElementById('menu-dev')?.addEventListener('click', () => {
    renderDevModeScreen();
  });
  document.getElementById('menu-options')?.addEventListener('click', () => {
    optionsPage = 'menu';
    renderOptionsScreen(false);
  });
  document.getElementById('menu-update')?.addEventListener('click', () => {
    void runInAppUpdateFlow();
  });
  document.getElementById('menu-credits')?.addEventListener('click', () => {
    renderCreditsScreen(() => renderMainMenuScreen(), 'BACK TO MENU');
  });
  document.getElementById('menu-scores')?.addEventListener('click', () => {
    void renderHighScoresScreen();
  });
  document.getElementById('menu-admin')?.addEventListener('click', () => {
    renderAdminLoginScreen();
  });
  document.getElementById('menu-exit')?.addEventListener('click', () => {
    if (window.desktopApp?.isDesktop) {
      void window.desktopApp.quitApp();
      return;
    }
    const updater = window.Capacitor?.Plugins?.AppUpdater;
    if (updater && typeof updater.exitApp === 'function') {
      sound.stopMusic();
      void updater.exitApp().catch(() => undefined);
      return;
    }
    {
      window.close();
      sound.stopMusic();
      sound.playIntroMusic();
      renderPressEnterScreen();
    }
  });
}

/** Shown every time CONTINUE is chosen: the stages keep getting upgraded, so a fresh run is recommended. */
function renderContinueNoticeScreen(): void {
  clearPressEnterListener();
  overlay.innerHTML = `
    <div class="press-start-bg">
      <div class="panel" style="background:rgba(10,6,16,0.92);border-color:#facc15;width:min(460px,92vw);max-width:460px;box-sizing:border-box;padding:18px 16px;">
        <div class="arcade-title" style="font-size:clamp(12px,3.6vw,15px);line-height:1.5;">HEADS UP, FIGHTER!</div>
        <p style="font-family:'Rajdhani',sans-serif;font-size:clamp(14px,4vw,16px);line-height:1.45;color:#e2e8f0;margin:12px 0 10px;font-weight:600;">
          Injured Dragons is updated regularly, and so are its stages: new enemies, bosses, effects and fixes keep landing in earlier stages too.
        </p>
        <p style="font-family:'Rajdhani',sans-serif;font-size:clamp(14px,4vw,16px);line-height:1.45;color:#facc15;margin:0 0 18px;font-weight:700;">
          We always recommend starting from the beginning to see every upgrade.
        </p>
        <div class="btn-row" style="justify-content:center;gap:12px;flex-wrap:wrap;">
          <button id="btn-continue-back" class="arcade-btn secondary" style="flex:1 1 140px;max-width:200px;">GO BACK</button>
          <button id="cont-notice-ok" class="arcade-btn" style="flex:1 1 140px;max-width:200px;background:linear-gradient(180deg,#16a34a 0%,#14532d 100%);border-color:#4ade80;">CONTINUE</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('btn-continue-back')?.addEventListener('click', () => renderMainMenuScreen());
  document.getElementById('cont-notice-ok')?.addEventListener('click', () => renderContinueStageScreen());
}

function renderContinueStageScreen(): void {
  clearPressEnterListener();
  const save = loadLocalStageSave();
  // Continue = any stage the player has reached, always from that stage's main starting point
  // (Stage 3 starts at the Ciya Cafe; its 3-1 jet section, like 1-2, is never offered on its own)
  const stages = ([1, 2, 3, 4, 5] as const).filter((st) => st <= save.unlockedStage);
  const labels: Record<1 | 2 | 3 | 4 | 5, string> = {
    1: 'STAGE 1-1: KATHMANDU',
    2: 'STAGE 2-1: POKHARA',
    3: 'STAGE 3-1: POKHARA CIYA CAFE',
    4: 'STAGE 4: CHITWAN',
    5: 'FINAL STAGE: HIMALAYAS',
  };
  if (save.fighter) selectedFighter = save.fighter;

  overlay.innerHTML = `
    <div class="press-start-bg">
      <div class="panel" style="background:rgba(10,16,24,0.92);border-color:#4ade80;max-width:560px;">
        <div class="arcade-title" style="color:#4ade80;">CONTINUE</div>
        <div class="subtitle">CHOOSE A STAGE YOU HAVE REACHED</div>
        <div style="margin:10px 0;display:flex;gap:8px;justify-content:center;align-items:center;font-size:11px;color:#e2e8f0;">
          <span>FIGHTER:</span>
          <select id="cont-fighter" style="background:#0f172a;color:#facc15;border:1px solid #4ade80;border-radius:6px;padding:6px 10px;font-family:'Press Start 2P',monospace;font-size:10px;">
            <option value="saroj" ${selectedFighter === 'saroj' ? 'selected' : ''}>SAROJ</option>
            <option value="kiran" ${selectedFighter === 'kiran' ? 'selected' : ''}>KIRAN</option>
            <option value="striker" ${selectedFighter === 'striker' ? 'selected' : ''}>MANOJ (LFC)</option>
            <option value="khukuri" ${selectedFighter === 'khukuri' ? 'selected' : ''}>ABHAS DHAUBANJAR (KHUKURI)</option>
          </select>
        </div>
        <div class="menu-stack">
          ${stages
            .map(
              (st) =>
                `<button class="arcade-btn cont-stage" data-stage="${st}" style="${
                  st === save.lastStage ? 'background:linear-gradient(180deg,#16a34a 0%,#14532d 100%);border-color:#4ade80;' : ''
                }">${labels[st]}${st === save.lastStage ? ' ◄ LAST' : ''}</button>`
            )
            .join('')}
          <button id="btn-continue-back" class="arcade-btn secondary">BACK TO MENU</button>
        </div>
      </div>
    </div>
  `;

  const fighterSel = document.getElementById('cont-fighter') as HTMLSelectElement | null;
  fighterSel?.addEventListener('change', (e) => {
    selectedFighter = (e.target as HTMLSelectElement).value as FighterId;
  });

  const launchStage = async (st: 1 | 2 | 3 | 4 | 5) => {
    overlay.innerHTML = '';
    sound.unlockAllAudio();
    if (st === 1) await playStage1Intro(selectedFighter);
    engine.updateViewportMode();
    if (!sprites.loaded) {
      await sprites.loadAll();
    }
    await preloadStageTextures(st);
    const useMulti = local2PEnabled && isPcDevice() && multiplayerCount > 1;
    engine.startNewGame(140, PLAYER_MAX_HP, 7, 0, null, st, selectedFighter, {
      twoPlayer: useMulti,
      playerCount: useMulti ? multiplayerCount : 1,
      p2Fighter: p2SelectedFighter,
      p1Device: isPcDevice() ? p1DeviceChoice : 'any',
      p2Device: p2DeviceChoice,
      slotDevices: [p2DeviceChoice, p3DeviceChoice, p4DeviceChoice],
      extraConfigs: useMulti ? buildExtraConfigs() : [],
    });
  };

  overlay.querySelectorAll<HTMLButtonElement>('.cont-stage').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = Number(btn.dataset.stage) as 1 | 2 | 3 | 4 | 5;
      if (stages.includes(st)) void launchStage(st);
    });
  });
  document.getElementById('btn-continue-back')?.addEventListener('click', () => renderMainMenuScreen());
}

function renderDevModeScreen(): void {
  clearPressEnterListener();
  overlay.innerHTML = `
    <div class="press-start-bg">
      <div class="panel" style="background:rgba(15,10,30,0.92);border-color:#c084fc;max-width:560px;">
        <div class="arcade-title" style="color:#c084fc;">DEV MODE</div>
        <div class="subtitle">HIDDEN STAGE SELECT • VICKEY SHRESTHA EDITION</div>
        <div style="margin:10px 0;display:flex;gap:8px;justify-content:center;align-items:center;font-size:11px;color:#e2e8f0;flex-wrap:wrap;">
          <span>FIGHTER:</span>
          <select id="dev-fighter" style="background:#0f172a;color:#facc15;border:1px solid #c084fc;border-radius:6px;padding:6px 10px;font-family:'Press Start 2P',monospace;font-size:10px;">
            <option value="saroj" ${selectedFighter === 'saroj' ? 'selected' : ''}>SAROJ</option>
            <option value="kiran" ${selectedFighter === 'kiran' ? 'selected' : ''}>KIRAN</option>
            <option value="striker" ${selectedFighter === 'striker' ? 'selected' : ''}>MANOJ (LFC)</option>
            <option value="khukuri" ${selectedFighter === 'khukuri' ? 'selected' : ''}>ABHAS DHAUBANJAR (KHUKURI)</option>
          </select>
          <button id="btn-dev-flycam" class="arcade-btn secondary" style="padding:6px 12px;font-size:10px;border-color:${devFlyCameraEnabled ? '#38bdf8' : '#64748b'};color:${devFlyCameraEnabled ? '#38bdf8' : '#cbd5e1'};">FLY CAMERA: ${devFlyCameraEnabled ? 'ON' : 'OFF'}</button>
          <button id="btn-dev-onehit" class="arcade-btn secondary" style="padding:6px 12px;font-size:10px;border-color:${devOneHitMode ? '#facc15' : '#64748b'};color:${devOneHitMode ? '#facc15' : '#cbd5e1'};">1 HIT KILL: ${devOneHitMode === 1 ? 'ALL' : devOneHitMode === 2 ? 'NON-BOSS ONLY' : 'OFF'}</button>
          <button id="btn-dev-infbomb-jet" class="arcade-btn secondary" style="padding:6px 12px;font-size:10px;border-color:${devInfBombsJet ? '#f472b6' : '#64748b'};color:${devInfBombsJet ? '#f472b6' : '#cbd5e1'};">INFINITE BOMBS JET (1-2 / 3-2): ${devInfBombsJet ? 'ON' : 'OFF'}</button>
          <button id="btn-dev-infbomb-run" class="arcade-btn secondary" style="padding:6px 12px;font-size:10px;border-color:${devInfBombsRun ? '#4ade80' : '#64748b'};color:${devInfBombsRun ? '#4ade80' : '#cbd5e1'};">INFINITE BOMBS RUN &amp; GUN (2-2): ${devInfBombsRun ? 'ON' : 'OFF'}</button>
        </div>
        <div class="menu-stack">
          <button id="dev-stage-1" class="arcade-btn">STAGE 1-1: KATHMANDU</button>
          <button id="dev-stage-1-2" class="arcade-btn" style="border-color:#facc15;color:#facc15;">STAGE 1-2: PURSUIT OF ANSWER (JET SHMUP)</button>
          <button id="dev-stage-2" class="arcade-btn">STAGE 2-1: POKHARA</button>
          <button id="dev-stage-2-2" class="arcade-btn" style="border-color:#4ade80;color:#4ade80;">STAGE 2-2: FISHTAIL&rsquo;S BLINDSPOT (RUN &amp; GUN)</button>
          <button id="dev-stage-3" class="arcade-btn">STAGE 3-1: POKHARA CIYA CAFE</button>
          <button id="dev-stage-3-1" class="arcade-btn" style="border-color:#f472b6;color:#f472b6;">STAGE 3-2: TERAI PURSUIT (SIDE JET SHMUP)</button>
          <button id="dev-stage-4" class="arcade-btn">STAGE 4: CHITWAN</button>
          <button id="dev-stage-5" class="arcade-btn" style="border-color:#38bdf8;color:#38bdf8;">FINAL STAGE: HIMALAYAS</button>
          <button id="dev-stage-5-cave" class="arcade-btn" style="border-color:#22d3ee;color:#22d3ee;">FINAL STAGE PART 2: HIDDEN CAVE</button>
          <button id="btn-dev-back" class="arcade-btn secondary">BACK TO MENU</button>
        </div>
      </div>
    </div>
  `;

  const fighterSel = document.getElementById('dev-fighter') as HTMLSelectElement | null;
  fighterSel?.addEventListener('change', (e) => {
    selectedFighter = (e.target as HTMLSelectElement).value as FighterId;
  });
  document.getElementById('btn-dev-flycam')?.addEventListener('click', () => {
    devFlyCameraEnabled = !devFlyCameraEnabled;
    renderDevModeScreen();
  });
  document.getElementById('btn-dev-onehit')?.addEventListener('click', () => {
    devOneHitMode = ((devOneHitMode + 1) % 3) as 0 | 1 | 2;
    renderDevModeScreen();
  });
  document.getElementById('btn-dev-infbomb-jet')?.addEventListener('click', () => {
    devInfBombsJet = !devInfBombsJet;
    renderDevModeScreen();
  });
  document.getElementById('btn-dev-infbomb-run')?.addEventListener('click', () => {
    devInfBombsRun = !devInfBombsRun;
    renderDevModeScreen();
  });

  const launchStage = async (stage: 1 | 2 | 3 | 4 | 5, startInIcyCave = false, shmup: false | '1-2' | '3-1' | '2-2' = false) => {
    overlay.innerHTML = '';
    sound.unlockAllAudio();
    if (stage === 1 && !shmup && !startInIcyCave) await playStage1Intro(selectedFighter);
    engine.updateViewportMode();
    if (!sprites.loaded) {
      await sprites.loadAll();
    }
    await preloadStageTextures(stage);
    const useMulti = local2PEnabled && isPcDevice() && multiplayerCount > 1;
    engine.startNewGame(140, PLAYER_MAX_HP, 7, 0, null, stage, selectedFighter, {
      twoPlayer: useMulti,
      playerCount: useMulti ? multiplayerCount : 1,
      p2Fighter: p2SelectedFighter,
      p1Device: isPcDevice() ? p1DeviceChoice : 'any',
      p2Device: p2DeviceChoice,
      slotDevices: [p2DeviceChoice, p3DeviceChoice, p4DeviceChoice],
      extraConfigs: useMulti ? buildExtraConfigs() : [],
      flyCamera: devFlyCameraEnabled,
      oneHitKill: devOneHitMode === 1,
      oneHitMinions: devOneHitMode === 2,
      infBombsJet: devInfBombsJet,
      infBombsRun: devInfBombsRun,
      startInIcyCave,
    });
    // Stage 1-2 / 3-1 are the jet shmups flown after Stage 1 / Stage 3: start from that stage's state and jump straight in
    if (shmup) engine.startShmupStage(shmup, shmup === '2-2'); // Stage 2-2 from Dev Mode: weapon / invuln / boss-warp keys
  };

  document.getElementById('dev-stage-1')?.addEventListener('click', () => { void launchStage(1); });
  document.getElementById('dev-stage-1-2')?.addEventListener('click', () => { void launchStage(1, false, '1-2'); });
  document.getElementById('dev-stage-2')?.addEventListener('click', () => { void launchStage(2); });
  document.getElementById('dev-stage-2-2')?.addEventListener('click', () => { void launchStage(2, false, '2-2'); });
  document.getElementById('dev-stage-3')?.addEventListener('click', () => { void launchStage(3); });
  document.getElementById('dev-stage-3-1')?.addEventListener('click', () => { void launchStage(3, false, '3-1'); });
  document.getElementById('dev-stage-4')?.addEventListener('click', () => { void launchStage(4); });
  document.getElementById('dev-stage-5')?.addEventListener('click', () => { void launchStage(5); });
  document.getElementById('dev-stage-5-cave')?.addEventListener('click', () => { void launchStage(5, true); });
  document.getElementById('btn-dev-back')?.addEventListener('click', () => renderMainMenuScreen());
}

type OptionsPage = 'menu' | 'audio' | 'graphics' | 'advanced' | 'controllers';
let optionsPage: OptionsPage = 'menu';

const OPT_ROW = 'display:flex;justify-content:space-between;align-items:center;gap:8px;';
const OPT_ROW_SEP = OPT_ROW + 'border-top:1px solid #1e293b;padding-top:6px;';
const OPT_SELECT = 'background:#0f172a;color:#fff;border:1px solid #475569;padding:5px 8px;border-radius:4px;';
const optCard = (border: string, inner: string, mb = 10): string =>
  `<div style="background:rgba(15,23,42,0.88);border:1px solid ${border};border-radius:8px;padding:12px;margin-bottom:${mb}px;text-align:left;font-size:11px;display:flex;flex-direction:column;gap:8px;">${inner}</div>`;
const optToggleBtn = (id: string, on: boolean, onLabel = 'ON', offLabel = 'OFF', extra = ''): string =>
  `<button id="${id}" ${extra} class="arcade-btn secondary" style="padding:5px 12px;font-size:10px;border-color:${on ? '#4ade80' : '#94a3b8'};color:${on ? '#4ade80' : '#cbd5e1'};">${on ? onLabel : offLabel}</button>`;

/** iPhones: MAXIMUM can run out of memory, so its first tap only shows the warning */
let maximumAsked = false;
function askMaximumFirst(): boolean {
  if (!isIPhone() || maximumAsked) {
    maximumAsked = false;
    return false;
  }
  maximumAsked = true;
  renderOptionsScreen(false);
  overlay.querySelector('[role=alert]')?.scrollIntoView({ block: 'center' }); // (the page is back at its top)
  return true;
}
function maximumWarning(preset: GraphicsPreset): string {
  if (!isIPhone() || (!maximumAsked && preset !== 'MAXIMUM')) return '';
  return `<div role="alert" style="color:#fca5a5;font-size:11px;line-height:1.5;padding:4px 0 8px;text-align:left;">MAXIMUM CAN RUN OUT OF MEMORY ON AN IPHONE AND CLOSE THE GAME. HIGH IS SAFER.${preset === 'MAXIMUM' ? '' : ' TAP MAXIMUM AGAIN TO USE IT ANYWAY.'}</div>`;
}

function renderOptionsScreen(_from2PMenu = false): void {
  clearPressEnterListener();
  const gfx = getGraphicsSettings();
  const isPc = isPcDevice();
  const page = optionsPage;

  const pageTitle =
    page === 'audio' ? 'OPTIONS • AUDIO' : page === 'graphics' ? 'OPTIONS • GRAPHICS' : page === 'advanced' ? 'ADVANCED SETTINGS' : page === 'controllers' ? 'OPTIONS • CONTROLLERS' : 'OPTIONS';
  const pageSubtitle =
    page === 'menu' ? 'SELECT A CATEGORY' : page === 'audio' ? 'MUSIC &amp; SOUND EFFECTS' : page === 'graphics' ? 'DISPLAY • QUALITY • ADVANCED' : page === 'advanced' ? 'MAXIMUM FEATURES' : 'DEVICES &amp; PLAYER ASSIGNMENT';

  let body = '';
  if (page === 'menu') {
    const cat = (id: string, label: string, desc: string, col: string) => `
      <button id="${id}" class="arcade-btn secondary" style="display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:100%;padding:14px 16px;margin-bottom:10px;border-color:${col};text-align:left;">
        <span style="color:${col};font-size:13px;">${label} ▶</span>
        <span style="color:#94a3b8;font-size:9px;line-height:1.7;">${desc}</span>
      </button>`;
    body =
      cat('opt-cat-audio', 'AUDIO', 'MUSIC &amp; SFX ON / OFF', '#facc15') +
      cat('opt-cat-graphics', 'GRAPHICS', 'FILTER • SCREEN MODE • PRESET • QUALITY • MAXIMUM FEATURES', '#38bdf8') +
      cat('opt-cat-controllers', 'CONTROLLERS', 'DETECTED PADS • PLAYER DEVICE ASSIGNMENT', '#4ade80');
  } else if (page === 'audio') {
    body = optCard(
      '#facc15',
      `<div style="${OPT_ROW}">
        <span style="color:#facc15;font-weight:700;">AUDIO (MUSIC &amp; SFX):</span>
        <button id="opt-audio" class="arcade-btn secondary" style="padding:5px 12px;font-size:10px;">${sound.muted ? 'OFF' : 'ON'}</button>
      </div>`
    );
  } else if (page === 'graphics' || page === 'advanced') {
    const display = `
      <div style="color:#facc15;font-weight:700;margin-bottom:2px;">DISPLAY:</div>
      <div style="${OPT_ROW}">
        <span style="color:#e2e8f0;font-weight:700;">GRAPHICS FILTER:</span>
        <select id="opt-filter" style="${OPT_SELECT}">
          <option value="trinitron" ${currentGraphicsFilter === 'trinitron' ? 'selected' : ''}>TRINITRON (SONY CRT)</option>
          <option value="scanlines" ${currentGraphicsFilter === 'scanlines' ? 'selected' : ''}>SCANLINES</option>
          <option value="none" ${currentGraphicsFilter === 'none' ? 'selected' : ''}>NONE (DEFAULT)</option>
        </select>
      </div>
      ${
        isPc
          ? `<div style="${OPT_ROW_SEP}">
        <span style="color:#e2e8f0;font-weight:700;">SCREEN MODE:</span>
        ${
          window.desktopApp?.isDesktop
            ? '<span style="color:#4ade80;font-weight:700;">FULLSCREEN (ALWAYS ON)</span>'
            : `<button id="opt-fullscreen" class="arcade-btn secondary" style="padding:5px 12px;font-size:10px;">${isFullscreenActive() ? 'EXIT FULLSCREEN' : 'FULLSCREEN'}</button>`
        }
      </div>`
          : ''
      }`;

    const quality = `
      <div style="color:#38bdf8;font-weight:700;margin-bottom:2px;">QUALITY (FPS &amp; DETAIL):</div>
      <div style="${OPT_ROW}">
        <span style="color:#facc15;font-weight:700;">GRAPHICS PRESET:</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          ${(['LOW', 'HIGH', 'MAXIMUM'] as const)
            .map((pr) => {
              const active = gfx.preset === pr;
              const col = pr === 'MAXIMUM' ? '#f472b6' : pr === 'HIGH' ? '#4ade80' : '#facc15';
              const label = `${pr === 'LOW' ? 'LOW (FPS BOOST)' : pr}${pr === DEFAULT_PRESET ? ' (DEFAULT)' : ''}`.replace('(FPS BOOST) (DEFAULT)', '(DEFAULT)');
              return `<button data-gfx-preset="${pr}" class="arcade-btn secondary" style="padding:5px 10px;font-size:10px;border-color:${active ? col : '#475569'};color:${active ? col : '#94a3b8'};${active ? `box-shadow:0 0 8px ${col};` : ''}">${label}</button>`;
            })
            .join('')}
        </div>
      </div>
      ${maximumWarning(gfx.preset)}
      <div style="${OPT_ROW_SEP}" data-preview="bloom">
        <span style="color:#e2e8f0;font-weight:700;">BLOOM &amp; DYNAMIC LIGHTS:</span>
        ${optToggleBtn('opt-gfx-bloom', gfx.bloomAndLighting)}
      </div>
      <div style="${OPT_ROW_SEP}" data-preview="shadowQuality">
        <span style="color:#e2e8f0;font-weight:700;">SHADOWS:</span>
        ${optToggleBtn('opt-gfx-shadow', gfx.shadowQuality === 'REALISTIC', 'REALISTIC', 'SIMPLE')}
      </div>
      <div style="${OPT_ROW_SEP}" data-preview="weather">
        <span style="color:#e2e8f0;font-weight:700;">WEATHER &amp; SHADERS:</span>
        ${optToggleBtn('opt-gfx-weather', gfx.weatherAndShaders === 'HIGH', 'HIGH', 'LOW')}
      </div>
      <div style="${OPT_ROW_SEP}" data-preview="resolution">
        <span style="color:#e2e8f0;font-weight:700;">RESOLUTION SCALE:</span>
        ${optToggleBtn('opt-gfx-res', gfx.resolutionScale === 'NATIVE', 'NATIVE', '1X (FAST)')}
      </div>`;

    const advancedBtn = `
      <button id="opt-advanced-pc" class="arcade-btn secondary" style="display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:100%;padding:12px 14px;margin-bottom:10px;border-color:#f472b6;text-align:left;">
        <span style="color:#f472b6;font-size:12px;">ADVANCED SETTINGS ▶</span>
        <span style="color:#94a3b8;font-size:9px;">MAXIMUM FEATURES • SHEEN • SOFT SHADOWS • GI • TESSELLATION • CLOUD SHADOWS</span>
      </button>`;
    const maxFeatures = optCard(
      '#f472b6',
      `<div style="color:#f472b6;font-weight:700;margin-bottom:2px;">MAXIMUM FEATURES:</div>` +
        (gfx.preset === 'MAXIMUM'
          ? ''
          : `<div style="${OPT_ROW}"><span style="color:#fde68a;">THESE APPLY ONLY ON THE MAXIMUM PRESET</span><button id="opt-adv-enable-max" class="arcade-btn secondary" style="padding:5px 10px;font-size:10px;border-color:#f472b6;color:#f472b6;">ENABLE MAXIMUM</button></div>${maximumWarning(gfx.preset)}`) +
        MAX_FEATURE_LABELS.map(
          (f, i) => `
        <div style="${i === 0 && gfx.preset === 'MAXIMUM' ? OPT_ROW : OPT_ROW_SEP}" data-preview="${f.key}">
          <span style="color:#e2e8f0;font-weight:700;">${f.label}:</span>
          ${optToggleBtn(`opt-max-${f.key}`, gfx.maxFeatures[f.key], 'ON', 'OFF', `data-max-feature="${f.key}"`)}
        </div>`
        ).join('')
    );
    const settingsCol = page === 'advanced' ? maxFeatures : optCard('#facc15', display) + optCard('#38bdf8', quality) + advancedBtn;

    body = `<div class="gfx-layout">
        <div class="gfx-preview-col">
          <div class="gfx-preview" id="gfx-preview">
            <canvas width="800" height="450"></canvas>
            <div class="gfx-preview-badge"></div>
            <div class="gfx-preview-callout" style="opacity:0;"></div>
            <div class="gfx-preview-label">LIVE VISUAL PREVIEW</div>
          </div>
        </div>
        <div>${settingsCol}</div>
      </div>`;
  } else {
    const pads = getConnectedGamepads();
    const padSummary =
      pads.length === 0
        ? '<span style="color:#94a3b8;">NO CONTROLLER DETECTED (PRESS ANY BUTTON ON PAD &amp; REFRESH)</span>'
        : pads
            .map(
              (gp) =>
                `<span style="color:${gp.brand === 'playstation' ? '#38bdf8' : '#4ade80'};margin-right:10px;">[${gp.index + 1}] ${escapeHtml(gp.name.toUpperCase())}</span>`
            )
            .join('');
    const padOpt = (i: number, sel: DeviceChoice): string => {
      const v = (`gamepad${i}`) as DeviceChoice;
      const hw = padHardwareName(i);
      return `<option value="${v}" ${sel === v ? 'selected' : ''}>#${i + 1}: ${hw ? escapeHtml(hw.toUpperCase()) : 'NOT CONNECTED'}</option>`;
    };
    const devSelectOptions = (sel: DeviceChoice, allowAuto = false): string => `
      ${allowAuto ? `<option value="any" ${sel === 'any' ? 'selected' : ''}>AUTO (KEYBOARD OR FIRST PAD USED)</option>` : ''}
      <option value="keyboard" ${sel === 'keyboard' ? 'selected' : ''}>KEYBOARD (ARROWS + Z/X/C/A)</option>
      ${[0, 1, 2, 3].map((i) => padOpt(i, sel)).join('')}
    `;
    const playerRow = (n: 1 | 2 | 3 | 4, col: string, sel: DeviceChoice) => `
      <div style="${n === 1 ? OPT_ROW : OPT_ROW_SEP}">
        <span style="color:${col};font-weight:700;">PLAYER ${n}:</span>
        <select id="opt-p${n}-dev" style="${OPT_SELECT}">${devSelectOptions(sel, n === 1)}</select>
      </div>`;
    body =
      `<div style="background:rgba(15,23,42,0.8);border:1px solid #334155;border-radius:8px;padding:10px 12px;margin-bottom:10px;text-align:left;font-size:11px;line-height:1.5;">
        <div style="color:#facc15;font-weight:700;margin-bottom:4px;">CONTROLLERS DETECTED:</div>
        <div>${padSummary}</div>
      </div>` +
      (isPc
        ? optCard(
            '#38bdf8',
            `<div style="color:#38bdf8;font-weight:700;margin-bottom:2px;">ASSIGN DEVICE PER PLAYER (NO AUTO-SWITCHING):</div>` +
              playerRow(1, '#facc15', p1DeviceChoice) +
              playerRow(2, '#38bdf8', p2DeviceChoice) +
              playerRow(3, '#4ade80', p3DeviceChoice) +
              playerRow(4, '#f472b6', p4DeviceChoice),
            12
          )
        : '');
  }

  overlay.innerHTML = `
    <div class="press-start-bg">
      <div class="panel options-panel${page === 'graphics' || page === 'advanced' ? ' wide' : ''}">
        <div class="options-head">
          <div class="arcade-title">${pageTitle}</div>
          <div class="subtitle">${pageSubtitle}</div>
        </div>
        <div class="options-scroll-body">${body}</div>
        <div class="btn-row options-foot">
          ${page === 'controllers' ? '<button id="opt-refresh-pads" class="arcade-btn secondary">REFRESH CONTROLLERS</button>' : ''}
          <button id="opt-back" class="arcade-btn secondary">${page === 'menu' ? 'BACK' : page === 'advanced' ? '◀ GRAPHICS' : '◀ CATEGORIES'}</button>
        </div>
      </div>
    </div>
  `;

  const go = (next: OptionsPage) => {
    optionsPage = next;
    renderOptionsScreen(false);
  };
  const previewRoot = document.getElementById('gfx-preview');
  if (previewRoot) {
    mountGraphicsPreview(previewRoot);
    overlay.querySelectorAll<HTMLElement>('[data-preview]').forEach((row) => {
      const key = row.dataset.preview as PreviewFeature;
      const spot = () => focusGraphicsPreview(key);
      row.addEventListener('mouseenter', spot);
      row.addEventListener('focusin', spot);
      row.addEventListener('click', () => focusGraphicsPreview(key, 3200), true);
    });
  }
  document.getElementById('opt-advanced-pc')?.addEventListener('click', () => {
    // (an iPhone is asked first: the page has its own ENABLE MAXIMUM button)
    if (getGraphicsSettings().preset !== 'MAXIMUM' && !isIPhone()) {
      applyGraphicsPreset('MAXIMUM');
      engine.applyGraphicsSettings();
    }
    go('advanced');
  });
  document.getElementById('opt-adv-enable-max')?.addEventListener('click', () => {
    if (askMaximumFirst()) return;
    applyGraphicsPreset('MAXIMUM');
    engine.applyGraphicsSettings();
    renderOptionsScreen(false);
  });
  document.getElementById('opt-cat-audio')?.addEventListener('click', () => go('audio'));
  document.getElementById('opt-cat-graphics')?.addEventListener('click', () => go('graphics'));
  document.getElementById('opt-cat-controllers')?.addEventListener('click', () => go('controllers'));

  const assignSlot = (slotIdx: 1 | 2 | 3 | 4, nextDev: DeviceChoice) => {
    const arr: [DeviceChoice, DeviceChoice, DeviceChoice, DeviceChoice] = [p1DeviceChoice, p2DeviceChoice, p3DeviceChoice, p4DeviceChoice];
    const prevDev = arr[slotIdx - 1];
    const conflictIdx = arr.findIndex((d, i) => i !== slotIdx - 1 && d === nextDev);
    if (conflictIdx >= 0) {
      arr[conflictIdx] = prevDev;
    }
    arr[slotIdx - 1] = nextDev;
    [p1DeviceChoice, p2DeviceChoice, p3DeviceChoice, p4DeviceChoice] = arr;
    userCustomizedDevices = true;
    renderOptionsScreen(false);
  };

  document.getElementById('opt-audio')?.addEventListener('click', (e) => {
    const muted = sound.toggleMute();
    (e.target as HTMLButtonElement).textContent = muted ? 'OFF' : 'ON';
  });
  document.getElementById('opt-filter')?.addEventListener('change', (e) => {
    applyGraphicsFilter((e.target as HTMLSelectElement).value as GraphicsFilter);
  });
  document.getElementById('opt-fullscreen')?.addEventListener('click', () => {
    void toggleFullscreen();
  });

  overlay.querySelectorAll<HTMLButtonElement>('[data-gfx-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.gfxPreset as GraphicsPreset;
      if (preset === getGraphicsSettings().preset) return;
      if (preset === 'MAXIMUM' && askMaximumFirst()) return;
      maximumAsked = false;
      const commit = () => {
        applyGraphicsPreset(preset);
        engine.applyGraphicsSettings();
        renderOptionsScreen(false);
      };
      commit();
    });
  });
  overlay.querySelectorAll<HTMLButtonElement>('[data-max-feature]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.maxFeature as MaxFeatureKey;
      setMaxFeature(key, !getGraphicsSettings().maxFeatures[key]);
      engine.applyGraphicsSettings();
      renderOptionsScreen(false);
    });
  });
  document.getElementById('opt-gfx-bloom')?.addEventListener('click', () => {
    updateGraphicsSettings({ bloomAndLighting: !getGraphicsSettings().bloomAndLighting });
    engine.applyGraphicsSettings();
    renderOptionsScreen(false);
  });
  document.getElementById('opt-gfx-shadow')?.addEventListener('click', () => {
    updateGraphicsSettings({ shadowQuality: getGraphicsSettings().shadowQuality === 'REALISTIC' ? 'SIMPLE' : 'REALISTIC' });
    engine.applyGraphicsSettings();
    renderOptionsScreen(false);
  });
  document.getElementById('opt-gfx-weather')?.addEventListener('click', () => {
    updateGraphicsSettings({ weatherAndShaders: getGraphicsSettings().weatherAndShaders === 'HIGH' ? 'LOW' : 'HIGH' });
    engine.applyGraphicsSettings();
    renderOptionsScreen(false);
  });
  document.getElementById('opt-gfx-res')?.addEventListener('click', () => {
    updateGraphicsSettings({ resolutionScale: getGraphicsSettings().resolutionScale === 'NATIVE' ? 'PERFORMANCE' : 'NATIVE' });
    engine.applyGraphicsSettings();
    renderOptionsScreen(false);
  });

  document.getElementById('opt-p1-dev')?.addEventListener('change', (e) => assignSlot(1, (e.target as HTMLSelectElement).value as DeviceChoice));
  document.getElementById('opt-p2-dev')?.addEventListener('change', (e) => assignSlot(2, (e.target as HTMLSelectElement).value as DeviceChoice));
  document.getElementById('opt-p3-dev')?.addEventListener('change', (e) => assignSlot(3, (e.target as HTMLSelectElement).value as DeviceChoice));
  document.getElementById('opt-p4-dev')?.addEventListener('change', (e) => assignSlot(4, (e.target as HTMLSelectElement).value as DeviceChoice));

  document.getElementById('opt-refresh-pads')?.addEventListener('click', () => {
    renderOptionsScreen(false);
  });
  document.getElementById('opt-back')?.addEventListener('click', () => {
    if (optionsPage === 'menu') {
      renderMainMenuScreen();
    } else if (optionsPage === 'advanced') {
      go('graphics');
    } else {
      go('menu');
    }
  });
}

function renderCreditsScreen(onDone: () => void, skipLabel = 'SKIP ▶'): void {
  clearPressEnterListener();
  sound.playEndingMusic();
  overlay.innerHTML = `
    <div class="credits-stage">
      <div class="credits-roll">
        <h2>INJURED DRAGONS</h2>
        <div class="subtitle">THE OFFICIAL VERY SERIOUS CREDITS</div>

        <div class="credits-role">DIRECTED BY</div>
        <div class="credits-name">VICKEY SHRESTHA</div>

        <div class="credits-role">WRITTEN BY</div>
        <div class="credits-name">VICKEY SHRESTHA (AT 3 AM, AFTER TWO CHIYAS)</div>

        <div class="credits-role">PRODUCED BY</div>
        <div class="credits-name">VICKEY SHRESTHA (BUDGET: ONE PLATE OF MOMO)</div>

        <div class="credits-role">EXECUTIVE MOMO SUPERVISOR</div>
        <div class="credits-name">VICKEY SHRESTHA (PAID IN BUFF MOMOS)</div>

        <div class="credits-role">LEAD PROGRAMMER</div>
        <div class="credits-name">VICKEY SHRESTHA</div>

        <div class="credits-role">SENIOR BUG CREATOR</div>
        <div class="credits-name">VICKEY SHRESTHA</div>

        <div class="credits-role">JUNIOR BUG FIXER</div>
        <div class="credits-name">ALSO VICKEY SHRESTHA (UNDERPAID)</div>

        <div class="credits-role">ART DIRECTION &amp; STICK FIGURES</div>
        <div class="credits-name">VICKEY SHRESTHA</div>

        <div class="credits-role">3D MODELS, UFOs &amp; SUSPICIOUSLY SAD RHINOS</div>
        <div class="credits-name">VICKEY SHRESTHA</div>

        <div class="credits-role">MUSIC, SOUND FX &amp; DRAMATIC GRUNTS</div>
        <div class="credits-name">VICKEY SHRESTHA (INTO A PILLOW)</div>

        <div class="credits-role">THE VILLAIN</div>
        <div class="credits-name">VICKEY SHRESTHA</div>

        <div class="credits-role">THE OTHER VILLAIN</div>
        <div class="credits-name">VICKEY SHRESTHA IN A TUXEDO WITH A SLEDGEHAMMER</div>

        <div class="credits-role">ALL THREE CLONES</div>
        <div class="credits-name">VICKEY, VICKEY &amp; THE TWIN FROM LAKESIDE (ALSO VICKEY)</div>

        <div class="credits-role">ALIEN CAPTAIN</div>
        <div class="credits-name">VICKEY SHRESTHA (VOICE CRACKED ON PURPOSE)</div>

        <div class="credits-role">STUNT DOUBLE</div>
        <div class="credits-name">VICKEY SHRESTHA (NO STUNTS WERE PERFORMED SAFELY)</div>

        <div class="credits-role">LEAD KATHMANDU TRAFFIC CONSULTANT</div>
        <div class="credits-name">VICKEY SHRESTHA (STILL STUCK AT KOTESHWOR SINCE 2024)</div>

        <div class="credits-role">ROBOT SCORPION PILOT</div>
        <div class="credits-name">VICKEY SHRESTHA (NO LICENSE)</div>

        <div class="credits-role">RHINO WRANGLER</div>
        <div class="credits-name">VICKEY SHRESTHA (THE RHINOS ARE FINE, JUST SAD)</div>

        <div class="credits-role">CATERING</div>
        <div class="credits-name">VICKEY SHRESTHA'S KITCHEN (CHOWMEIN ONLY)</div>

        <div class="credits-role">QUALITY ASSURANCE</div>
        <div class="credits-name">VICKEY SHRESTHA ("IT WORKS ON MY MACHINE")</div>

        <div class="credits-role">LEGAL DEPARTMENT</div>
        <div class="credits-name">VICKEY SHRESTHA (HAS WATCHED ONE COURTROOM DRAMA)</div>

        <div class="credits-role">MARKETING BUDGET</div>
        <div class="credits-name">RS. 0 &bull; MANAGED BY VICKEY SHRESTHA</div>

        <div class="credits-role">NO ANIMALS WERE HARMED</div>
        <div class="credits-name">EXCEPT VICKEY'S SLEEP SCHEDULE</div>

        <div class="credits-role">SPECIAL THANKS</div>
        <div class="credits-name">VICKEY SHRESTHA, FOR THANKING HIMSELF</div>

        <div class="credits-role">VERY SPECIAL THANKS</div>
        <div class="credits-name">YOU, FOR PLAYING A GAME MADE BY ONE GUY AND A LOT OF CHIYA</div>

        <div class="credits-role">TO BE CONTINUED...</div>
        <div class="credits-name">VICKEY DAI RETURNS SOON &bull; MORE CHAOS!</div>

        <div class="credits-role">&copy; VICKEY SHRESTHA</div>
        <div class="credits-name">ALL RIGHTS RESERVED. ALL WRONGS ALSO RESERVED.</div>
      </div>
      <button id="btn-skip-credits" class="prologue-skip-btn">${skipLabel}</button>
    </div>
  `;

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    window.removeEventListener('keydown', onKey);
    sound.stopEndingMusic();
    onDone();
  };
  const onKey = (e: KeyboardEvent) => {
    if (['KeyZ', 'Enter', 'Space', 'Escape'].includes(e.code)) {
      e.preventDefault();
      finish();
    }
  };
  const timer = window.setTimeout(finish, 46200);
  window.addEventListener('keydown', onKey);
  document.getElementById('btn-skip-credits')?.addEventListener('click', finish);
}

let highScoresVisit = 0;
async function renderHighScoresScreen(): Promise<void> {
  clearPressEnterListener();
  // show the screen right away: on a slow network the fetch can take seconds (it used to look like a dead button)
  const visit = ++highScoresVisit;
  overlay.innerHTML = `
    <div class="panel">
      <div class="arcade-title">HIGH SCORES</div>
      <div class="subtitle">TOP PALACE &amp; LAKESIDE BRAWLERS</div>
      <div class="leaderboard" style="margin-top:8px;">
        <div class="lb-row" style="justify-content:center;"><span style="animation:pulseBlink 1.1s ease-in-out infinite;">LOADING SCORES...</span></div>
      </div>
      <div class="btn-row">
        <button id="btn-scores-back" class="arcade-btn secondary">BACK TO MENU</button>
      </div>
    </div>
  `;
  document.getElementById('btn-scores-back')?.addEventListener('click', () => {
    highScoresVisit++; // a late answer must not replace the menu
    renderMainMenuScreen();
  });
  topScores = await persistence.fetchTopScores(10);
  if (visit !== highScoresVisit) return;
  const rowsHtml =
    topScores.length === 0
      ? `<div class="lb-row"><span>-</span><span>NO SCORES YET</span><span>0</span><span>0 KO</span><span>--</span></div>`
      : topScores
          .map(
            (r, idx) => `
        <div class="lb-row">
          <span>#${idx + 1}</span>
          <span>${escapeHtml(r.player_name)}</span>
          <span>${r.score}</span>
          <span>${r.ko_count} KO</span>
          <span>${r.boss_defeated ? 'WIN' : 'KO'}</span>
        </div>`
          )
          .join('');

  overlay.innerHTML = `
    <div class="panel">
      <div class="arcade-title">HIGH SCORES</div>
      <div class="subtitle">TOP PALACE &amp; LAKESIDE BRAWLERS</div>
      <div class="leaderboard" style="margin-top:8px;">
        ${rowsHtml}
      </div>
      <div class="btn-row">
        <button id="btn-scores-back" class="arcade-btn secondary">BACK TO MENU</button>
      </div>
    </div>
  `;
  document.getElementById('btn-scores-back')?.addEventListener('click', renderMainMenuScreen);
}

function renderAdminLoginScreen(): void {
  clearPressEnterListener();
  overlay.innerHTML = `
    <div class="panel" style="max-width:440px;">
      <div class="arcade-title">ADMIN PORTAL</div>
      <div class="subtitle">AUTHORIZED PERSONNEL ONLY</div>
      <div class="name-row" style="flex-direction:column;gap:8px;margin:14px 0;">
        <input id="admin-user" type="text" placeholder="USERNAME" style="width:240px;text-transform:none;" />
        <input id="admin-pass" type="password" placeholder="PASSWORD" style="width:240px;text-transform:none;" />
      </div>
      <div id="admin-err" style="color:#ef4444;font-size:12px;min-height:18px;margin-bottom:6px;"></div>
      <div class="btn-row">
        <button id="btn-admin-login" class="arcade-btn">LOGIN</button>
        <button id="btn-admin-back" class="arcade-btn secondary">BACK</button>
      </div>
    </div>
  `;

  const tryLogin = () => {
    const u = (document.getElementById('admin-user') as HTMLInputElement)?.value.trim();
    const p = (document.getElementById('admin-pass') as HTMLInputElement)?.value.trim();
    if (u === 'vickeyshrestha' && p === 'vickeyshrestha') {
      persistence.markOwnerDevice(); // the owner's own browser is never tracked
      void renderAdminDashboardScreen();
    } else {
      const err = document.getElementById('admin-err');
      if (err) err.textContent = 'INVALID USERNAME OR PASSWORD';
    }
  };

  document.getElementById('btn-admin-login')?.addEventListener('click', tryLogin);
  document.getElementById('admin-pass')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') tryLogin();
  });
  document.getElementById('btn-admin-back')?.addEventListener('click', renderMainMenuScreen);
}

async function renderAdminDashboardScreen(): Promise<void> {
  clearPressEnterListener();
  const logs = await persistence.fetchVisitLogs(50);
  const rowsHtml =
    logs.length === 0
      ? `<tr><td colspan="7" style="text-align:center;color:#94a3b8;">NO LOGIN TELEMETRY RECORDED YET</td></tr>`
      : logs
          .map((l) => {
            const loc = [l.city, l.region, l.country].filter(Boolean).join(', ') || 'Unknown';
            const when = l.created_at ? new Date(l.created_at).toLocaleString() : '-';
            return `<tr>
              <td>${escapeHtml(when)}</td>
              <td>${escapeHtml(l.ip_address || 'Hidden')}</td>
              <td>${escapeHtml(loc)}</td>
              <td>${escapeHtml(l.device_type)}</td>
              <td>${escapeHtml(`${l.os_name} / ${l.browser_name}`)}</td>
              <td>${escapeHtml(l.screen_res || '-')}</td>
              <td style="white-space:nowrap;"><button class="arcade-btn admin-del-btn" data-id="${escapeHtml(l.id || '')}" data-created="${escapeHtml(l.created_at || '')}" style="padding:3px 7px;font-size:8px;">DEL</button>${
                l.ip_address
                  ? ` <button class="arcade-btn secondary admin-ignore-btn" data-ip="${escapeHtml(l.ip_address)}" style="padding:3px 7px;font-size:8px;">HIDE IP</button>`
                  : ''
              }</td>
            </tr>`;
          })
          .join('');

  overlay.innerHTML = `
    <div class="panel" style="width:min(860px,96%);">
      <div class="arcade-title">ADMIN TELEMETRY</div>
      <div class="subtitle">PLAYER ACCESS LOGS (${logs.length} RECENT)</div>
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>TIME</th>
              <th>IP ADDRESS</th>
              <th>GEO LOCATION</th>
              <th>DEVICE</th>
              <th>OS / BROWSER</th>
              <th>SCREEN</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="btn-row">
        <button id="btn-admin-refresh" class="arcade-btn">REFRESH</button>
        <button id="btn-admin-exit" class="arcade-btn secondary">BACK TO MENU</button>
      </div>
    </div>
  `;

  document.querySelectorAll<HTMLButtonElement>('.admin-del-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id || undefined;
      const created = btn.dataset.created || undefined;
      await persistence.deleteVisitLog(id, created);
      void renderAdminDashboardScreen();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('.admin-ignore-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.ip) persistence.ignoreIp(btn.dataset.ip);
      void renderAdminDashboardScreen();
    });
  });
  document.getElementById('btn-admin-refresh')?.addEventListener('click', () => {
    void renderAdminDashboardScreen();
  });
  document.getElementById('btn-admin-exit')?.addEventListener('click', renderMainMenuScreen);
}

let selectedFighter: FighterId = 'saroj';

/** fighter select roster: the four fighters (slot 5 is the "?" future fighter) */
const SELECT_ROSTER: Array<{ id: FighterId; name: string; tag: string; sub?: string; color: string; stats: Array<[string, number]> }> = [
  { id: 'saroj', name: 'SAROJ', tag: 'SAROJ', color: '#f87171', stats: [['POWER', 88], ['SPEED', 92], ['TECH', 95]] },
  { id: 'kiran', name: 'KIRAN', tag: 'KIRAN', color: '#4ade80', stats: [['POWER', 92], ['SPEED', 90], ['TECH', 94]] },
  { id: 'striker', name: 'MANOJ', tag: 'MANOJ', sub: 'LFC', color: '#f87171', stats: [['POWER', 94], ['SPEED', 91], ['BALL', 98]] },
  { id: 'khukuri', name: 'ABHAS DHAUBANJAR', tag: 'ABHAS', sub: 'KHUKURI', color: '#38bdf8', stats: [['BLADE', 97], ['SPEED', 93], ['KICK', 90]] },
];

/**
 * CHOOSE YOUR FIGHTER: an arcade board on painted purple-and-silver frames (public/select/frame_land.webp 16:9,
 * frame_port.webp 9:16, swapped by the screen's own shape). Every piece sits in % of the frame (style.css .fs-*).
 * The big ring shows the highlighted fighter; slot 5 is the "?" future fighter.
 */
function renderFighterSelectScreen(): void {
  clearPressEnterListener();
  const storedName = getStoredPlayerName();
  const pc = isPcDevice();
  const continueBtn = activeSession
    ? `<button id="btn-continue" class="fs-btn">CONTINUE (${activeSession.score} PTS)</button>`
    : '';
  if (!SELECT_ROSTER.some((r) => r.id === selectedFighter)) selectedFighter = 'saroj';

  overlay.innerHTML = `
    <div class="fs-screen">
      <div class="fs-stage">
        <div class="fs-title">CHOOSE YOUR FIGHTER</div>
        <div class="fs-ring"><img id="fs-ring-img" src="" alt="" /><div class="fs-ring-shade"></div></div>
        <div class="fs-name">
          <div id="fs-name" class="fs-name-main"></div>
          <div id="fs-name-sub" class="fs-name-sub"></div>
        </div>
        <div class="fs-panel">
          <div class="fs-panel-head">FIGHTER STATS</div>
          <div id="fs-stats" class="fs-stats"></div>
          <div class="fs-keys">${pc ? 'Z PUNCH &middot; X KICK &middot; C JUMP &middot; A SPECIAL' : 'TAP A FIGHTER &middot; TAP AGAIN TO FIGHT'}</div>
        </div>
        <div class="fs-actions">
          <div class="fs-tag-row">
            <label for="player-name">TAG</label>
            <input id="player-name" type="text" maxlength="14" value="${escapeHtml(storedName)}" />
          </div>
          <div class="fs-btns">
            <button id="btn-start" class="fs-btn fs-btn-go"></button>
            ${continueBtn}
            <button id="btn-back-menu" class="fs-btn">BACK</button>
            ${pc && !window.desktopApp?.isDesktop ? `<button id="btn-fullscreen" class="fs-btn fs-btn-sm">${isFullscreenActive() ? 'EXIT FULLSCREEN' : 'FULLSCREEN'}</button>` : ''}
            ${sound.isMobile || !pc ? '' : `<button id="btn-mute" class="fs-btn fs-btn-sm">${sound.muted ? 'MUSIC: OFF' : 'MUSIC: ON'}</button>`}
          </div>
        </div>
        <div class="fs-slots fighter-grid">
          ${SELECT_ROSTER.map(
            (r, i) =>
              `<button type="button" class="fs-slot" id="card-${r.id}" style="--i:${i};--c:${r.color};" aria-label="${r.name}"><img src="/portraits/${r.id}.jpg" alt="" /><span>${r.tag}</span></button>`
          ).join('')}
          <div class="fs-slot fs-slot-q" id="fs-slot-future" style="--i:4;" role="img" aria-label="Future fighter: coming soon"><b>?</b><span>SOON</span></div>
        </div>
      </div>
    </div>
  `;

  const nameInput = document.getElementById('player-name') as HTMLInputElement;
  const ringImg = document.getElementById('fs-ring-img') as HTMLImageElement | null;
  const ring = overlay.querySelector<HTMLElement>('.fs-ring');
  const allTags = ['SAROJ', 'KIRAN', 'STRIKER', 'MANOJ', 'KHUKURI', 'ABHAS', 'ABHAS DHAUBANJAR'];

  // highlight a fighter in place (no re-render, so the board doesn't re-animate)
  const show = (id: FighterId, quiet = false) => {
    const r = SELECT_ROSTER.find((x) => x.id === id) ?? SELECT_ROSTER[0];
    const changed = selectedFighter !== r.id || !ringImg?.getAttribute('src');
    const prevTag = nameInput?.value.trim().toUpperCase() ?? '';
    selectedFighter = r.id;
    if (nameInput && (prevTag === '' || allTags.includes(prevTag))) nameInput.value = r.tag;
    const story = CHARACTER_STORIES[r.id];
    if (ringImg && changed) {
      ringImg.src = `/portraits/${r.id}.jpg`;
      ring?.classList.remove('swap');
      void ring?.offsetWidth;
      ring?.classList.add('swap');
    }
    const nm = document.getElementById('fs-name');
    if (nm) nm.textContent = r.name;
    const sub = document.getElementById('fs-name-sub');
    if (sub) sub.textContent = [r.sub, story ? `${story.prologueTitle} \u00b7 ${story.prologueSubtitle}` : ''].filter(Boolean).join('  \u2022  ');
    const stats = document.getElementById('fs-stats');
    if (stats)
      stats.innerHTML = r.stats
        .map(([k, v]) => `<div class="fs-stat"><span>${k}</span><div class="fs-bar"><i style="width:${v}%"></i></div><b>${v}</b></div>`)
        .join('');
    const go = document.getElementById('btn-start');
    if (go) go.textContent = `FIGHT AS ${(story?.displayName ?? r.name).toUpperCase()}!`;
    overlay.querySelectorAll<HTMLElement>('.fs-slot').forEach((el) => el.classList.toggle('sel', el.id === `card-${r.id}`));
    if (changed && !quiet) sound.playTypeBlip();
  };
  show(selectedFighter, true);

  SELECT_ROSTER.forEach((r) => {
    document.getElementById(`card-${r.id}`)?.addEventListener('click', () => {
      // touch: tap a fighter, tap the same one again to fight
      if (!pc && selectedFighter === r.id) {
        document.getElementById('btn-start')?.click();
        return;
      }
      show(r.id);
    });
  });
  const future = document.getElementById('fs-slot-future');
  future?.addEventListener('click', () => {
    future.classList.remove('deny');
    void future.offsetWidth;
    future.classList.add('deny');
  });
  // keyboard: arrows move along the roster, Enter fights, Esc goes back (typing in the TAG box is left alone)
  pressEnterListener = (e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement | null)?.tagName === 'INPUT';
    const idx = SELECT_ROSTER.findIndex((r) => r.id === selectedFighter);
    if (!typing && (e.code === 'ArrowRight' || e.code === 'ArrowDown')) {
      e.preventDefault();
      show(SELECT_ROSTER[(idx + 1) % SELECT_ROSTER.length].id);
    } else if (!typing && (e.code === 'ArrowLeft' || e.code === 'ArrowUp')) {
      e.preventDefault();
      show(SELECT_ROSTER[(idx - 1 + SELECT_ROSTER.length) % SELECT_ROSTER.length].id);
    } else if (e.code === 'Enter') {
      e.preventDefault();
      document.getElementById('btn-start')?.click();
    } else if (!typing && e.code === 'Escape') {
      e.preventDefault();
      renderMainMenuScreen();
    }
  };
  window.addEventListener('keydown', pressEnterListener);

  document.getElementById('btn-start')?.addEventListener('click', async () => {
    const cleanName = nameInput.value.trim().toUpperCase() || selectedFighter.toUpperCase();
    setStoredPlayerName(cleanName);
    await persistence.initPlayer(cleanName);
    const story = CHARACTER_STORIES[selectedFighter] ?? CHARACTER_STORIES.saroj;
    showCharacterPrologue(story, async () => {
      overlay.innerHTML = '';
      await playStage1Intro(selectedFighter);
      engine.updateViewportMode();
      const use2P = local2PEnabled && isPcDevice() && multiplayerCount > 1;
      engine.startNewGame(140, PLAYER_MAX_HP, 7, 0, null, 1, selectedFighter, {
        twoPlayer: use2P,
        playerCount: use2P ? multiplayerCount : 1,
        p2Fighter: p2SelectedFighter,
        p1Device: isPcDevice() ? p1DeviceChoice : 'any',
        p2Device: p2DeviceChoice,
        slotDevices: [p2DeviceChoice, p3DeviceChoice, p4DeviceChoice],
        extraConfigs: use2P ? buildExtraConfigs() : [],
      });
    });
  });

  document.getElementById('btn-continue')?.addEventListener('click', async () => {
    if (!activeSession) return;
    sound.startMusic();
    const cleanName = nameInput.value.trim().toUpperCase() || selectedFighter.toUpperCase();
    setStoredPlayerName(cleanName);
    await persistence.initPlayer(cleanName);
    overlay.innerHTML = '';
    await preloadStageTextures(1);
    engine.startNewGame(
      Math.max(140, activeSession.checkpoint_x),
      Math.max(80, activeSession.hp),
      Math.max(1, activeSession.lives),
      activeSession.score,
      activeSession.id,
      1,
      selectedFighter,
      {
        p1Device: isPcDevice() ? p1DeviceChoice : 'any',
        slotDevices: [p2DeviceChoice, p3DeviceChoice, p4DeviceChoice],
      }
    );
  });

  document.getElementById('btn-back-menu')?.addEventListener('click', () => {
    renderMainMenuScreen();
  });
  document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
    void toggleFullscreen();
  });

  document.getElementById('btn-mute')?.addEventListener('click', (e) => {
    const muted = sound.toggleMute();
    (e.target as HTMLButtonElement).textContent = muted ? 'MUSIC: OFF' : 'MUSIC: ON';
  });
}

/** Stage 1 opening: the hero's video cutscene (Saroj: Canada -> Doha -> Kathmandu; everyone: the TIA landing),
 * then a LOADING screen that holds until every Stage 1 asset is decoded, so the stage starts without stutter. */
function playStage1Intro(fighter: FighterId): Promise<void> {
  sound.stopIntroMusic();
  sound.stopMusic();
  const landing: CutsceneStep = {
    kind: 'video',
    src: '/video/land_kathmandu.mp4',
    caption: 'LANDED AT TIA, KATHMANDU',
    sub: 'Tribhuvan International Airport',
  };
  const steps: CutsceneStep[] =
    fighter === 'saroj'
      ? [
          { kind: 'video', src: '/video/saroj_cutscene.mp4' },
          { kind: 'card', text: 'SAROJ DECIDES TO SAVE HER.', seconds: 3 },
          { kind: 'video', src: '/video/takeoff_toronto.mp4', caption: 'TOOK OFF FROM TORONTO, CANADA', sub: 'Next stop: Kathmandu, the cheap way' },
          {
            kind: 'card',
            text: 'CHEAP TRANSIT IN DOHA',
            sub: 'The cheapest ticket money can buy. Saroj spends the layover sleeping on the airport floor.',
            seconds: 5,
          },
          landing,
        ]
      : fighter === 'striker'
        ? [
            { kind: 'video', src: '/video/manoj_cutscene.mp4' },
            { kind: 'card', text: 'MANOJ LEFT IN ANGER.', sub: 'And he is absolutely furious at Chelsea.', seconds: 4 },
            { kind: 'video', src: '/video/takeoff_lax.mp4', caption: 'AND MANOJ TOOK OFF FROM LAX', sub: 'Los Angeles International Airport' },
            {
              kind: 'card',
              text: 'THE TRANSIT OF DOOM',
              sub: "Still in his sweaty Liverpool jersey, unwashed since the last time Liverpool won the league, Manoj sat through his layover while fellow passengers fainted from the smell.",
              seconds: 5,
            },
            landing,
          ]
        : [landing];
  const load = async () => {
    if (!sprites.loaded) await sprites.loadAll();
    await preloadStageTextures(1);
    await fetch('/audio/bgm.mp3').then((r) => r.arrayBuffer()).catch(() => undefined); // stage theme into the cache
  };
  return playVideoCutscene(steps, { load, minLoadingSeconds: 2.5 });
}

function showCharacterPrologue(story: CharacterStory, onDone: () => void): void {
  if (story.id === 'saroj') {
    showSarojComicPrologue(onDone);
    return;
  }
  if (story.id === 'kiran') {
    showKiranComicPrologue(onDone);
    return;
  }
  if (story.id === 'striker') {
    showManojComicPrologue(onDone);
    return;
  }
  if (story.id === 'khukuri') {
    showKhukuriComicPrologue(onDone);
    return;
  }
  const paragraphsHtml = story.prologueParagraphs.map((p) => `<p>${p}</p>`).join('');
  overlay.innerHTML = `
    <div class="prologue-stage">
      <div class="prologue-stars"></div>
      <div class="prologue-fade-top"></div>
      <div class="prologue-perspective">
        <div class="prologue-crawl" id="prologue-crawl">
          <h2>${story.prologueTitle}</h2>
          <h3>${story.prologueSubtitle}</h3>
          ${paragraphsHtml}
        </div>
      </div>
      <button id="btn-skip-prologue" class="prologue-skip-btn">SKIP [Z / TAP] ▶</button>
    </div>
  `;

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(autoTimer);
    window.removeEventListener('keydown', onKey);
    onDone();
  };

  const onKey = (e: KeyboardEvent) => {
    if (['KeyZ', 'Enter', 'Space', 'Escape'].includes(e.code)) {
      e.preventDefault();
      finish();
    }
  };

  const autoTimer = window.setTimeout(finish, 26800);
  window.addEventListener('keydown', onKey);
  document.getElementById('btn-skip-prologue')?.addEventListener('click', finish);
  document.querySelector('.prologue-stage')?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id !== 'btn-skip-prologue') finish();
  });
}

function showSarojComicPrologue(onDone: () => void): void {
  const panels = [
    {
      issue: 'ISSUE #1 • TIM HORTONS IN CANADA',
      caption: 'PEACEFULLY SIPPING A TIM HORTONS DOUBLE-DOUBLE IN CANADA, SAROJ GETS AN URGENT CALL FROM NEPAL...',
      speaker: 'SAROJ',
      dialogue: 'Nothing beats a Canadian double-double! Wait... why is my phone blowing up at 3 AM?!',
      sfx: 'RING!!',
      sfxColor: '#ef4444',
    },
    {
      issue: 'ISSUE #2 • THE MOMO & JACKET CRISIS',
      caption: 'SHOCKING NEWS: HIS EX UNNATI WAS ALLEGEDLY KIDNAPPED—AND SHE STILL HAS HIS OLIVE BOMBER JACKET & TWO PLATES OF MOMOS!',
      speaker: 'SAROJ',
      dialogue: 'Kidnapped?! AND she never paid me back for two plates of buff momos?! Oh, it is ON!',
      sfx: 'WHAT?!',
      sfxColor: '#f97316',
    },
    {
      issue: 'ISSUE #3 • THREE ECONOMY LAYOVERS',
      caption: 'BOOKING THE CHEAPEST ECONOMY FLIGHT WITH THREE SUSPICIOUS LAYOVERS, SAROJ FLIES BACK TO KATHMANDU...',
      speaker: 'SAROJ',
      dialogue: 'No legroom, zero sleep, and middle seats all the way—somebody is catching these hands!',
      sfx: 'WHOOSH!',
      sfxColor: '#38bdf8',
    },
    {
      issue: 'ISSUE #4 • CLEAN UP THE STREETS',
      caption: 'LANDING AT TRIBHUVAN AIRPORT, SAROJ HITS THE STREETS TO FIND UNNATI, VICKEY DAI, AND HIS JACKET!',
      speaker: 'SAROJ',
      dialogue: 'Time to clean up Kathmandu and get my olive bomber jacket back!',
      sfx: 'POW!!',
      sfxColor: '#dc2626',
    },
  ];

  showAnimatedComicPanels(panels, '/portraits/saroj.jpg', 'Saroj', '#b45309', '#451a03', 'FIGHT ▶', onDone, (ctx, idx, panelT, w, h, drawSpr, drawBurst) => {
    const p = panels[idx];
    if (idx === 0) {
      const grd = ctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#0f172a');
      grd.addColorStop(1, '#1e293b');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, h - 55, w, 55);
      // Coffee cup + maple leaf badge
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(46, 30, 180, 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px "Press Start 2P", monospace';
      ctx.fillText('TIMMIES CANADA', 56, 55);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(460, h - 110, 190, 55);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(520, h - 148, 30, 38);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(516, h - 152, 38, 8);
      // Ringing phone bounce
      ctx.save();
      ctx.translate(610, h - 132);
      ctx.rotate(Math.sin(panelT * 24) * 0.16);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-14, -22, 28, 44);
      ctx.restore();
      drawSpr(ctx, `saroj_${String(1 + (Math.floor(panelT * 6) % 2)).padStart(2, '0')}.png`, 260, h - 18, 225, false);
      drawBurst(ctx, 610, 78, 44, p.sfx, p.sfxColor);
    } else if (idx === 1) {
      ctx.fillStyle = '#1f0b14';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3b0764';
      ctx.fillRect(0, h - 55, w, 55);
      const momo = sprites.get('props/prop_momo_plate.png');
      if (momo) ctx.drawImage(momo, 480, h - 115 + Math.sin(panelT * 5) * 6, 110, 74);
      drawSpr(ctx, 'saroj_07.png', 240, h - 18, 230, false);
      drawBurst(ctx, 430, 82, 48, p.sfx, p.sfxColor);
    } else if (idx === 2) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0284c7');
      sky.addColorStop(1, '#0f172a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 5; i++) {
        const cx = ((w - ((panelT * 260 + i * 190) % (w + 180))) + w + 180) % (w + 180) - 90;
        ctx.beginPath();
        ctx.ellipse(cx, 55 + (i % 3) * 50, 56, 20, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Airplane
      const px = 140 + ((panelT * 140) % 480);
      const py = 150 + Math.sin(panelT * 4) * 10;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(px, py, 95, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(px - 80, py - 8);
      ctx.lineTo(px - 108, py - 46);
      ctx.lineTo(px - 52, py - 14);
      ctx.fill();
      drawBurst(ctx, 590, 84, 48, p.sfx, p.sfxColor);
    } else {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(0, h - 55, w, 55);
      const punchIdx = 5 + (Math.floor(panelT * 8) % 3);
      drawSpr(ctx, `saroj_${String(punchIdx).padStart(2, '0')}.png`, 260, h - 18, 235, false);
      drawSpr(ctx, `vickey_${String(1 + (Math.floor(panelT * 6) % 3)).padStart(2, '0')}.png`, 545, h - 18, 220, true);
      drawBurst(ctx, 410, 96, 52, p.sfx, p.sfxColor);
    }
  });
}

function showKiranComicPrologue(onDone: () => void): void {
  const panels = [
    {
      issue: 'ISSUE #1 • BANGKOK MUAY THAI CAMP',
      caption: 'AFTER SIX INTENSE WEEKS OF MUAY THAI TRAINING IN BANGKOK (AND WAY TOO MUCH MANGO STICKY RICE), KIRAN PREPARES TO RETURN...',
      speaker: 'KIRAN',
      dialogue: 'Six weeks of Muay Thai elbows and flying knees! Time to bring this heat back to Nepal!',
      sfx: 'HI-YAH!',
      sfxColor: '#facc15',
    },
    {
      issue: 'ISSUE #2 • CHAOS AT RATNAPARK',
      caption: 'STEPPING OFF THE BUS AT RATNAPARK, HE DISCOVERS KATHMANDU OVERRUN BY IDENTICAL GUYS IN MAROON KURTAS!',
      speaker: 'KIRAN',
      dialogue: 'Hold up... why are there twenty identical maroon-kurta guys blocking Ratnapark?!',
      sfx: 'CLONES?!',
      sfxColor: '#38bdf8',
    },
    {
      issue: 'ISSUE #3 • NOT THE CHIYA SPOT!',
      caption: 'NOBODY MESSES WITH HIS CITY, HIS GYM MEMBERSHIP, OR HIS EVENING CHIYA SPOT!',
      speaker: 'KIRAN',
      dialogue: 'They closed my gym AND knocked over my evening chiya?! Unforgivable!',
      sfx: 'NO WAY!',
      sfxColor: '#f97316',
    },
    {
      issue: 'ISSUE #4 • FLYING KICK JUSTICE',
      caption: 'WRAPPING HIS KNUCKLES TIGHT, KIRAN LAUNCHES FLYING MUAY THAI KICKS INTO ACTION!',
      speaker: 'KIRAN',
      dialogue: 'Guard up, clones! Bangkok Muay Thai meets Kathmandu streets!',
      sfx: 'SMASH!!',
      sfxColor: '#ef4444',
    },
  ];

  showAnimatedComicPanels(panels, '/portraits/kiran.jpg', 'Kiran', '#c2410c', '#1c1917', 'FIGHT ▶', onDone, (ctx, idx, panelT, w, h, drawSpr, drawBurst) => {
    const p = panels[idx];
    if (idx === 0) {
      const grd = ctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#451a03');
      grd.addColorStop(1, '#1c1917');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, h - 55, w, 55);
      // Heavy bag
      ctx.save();
      ctx.translate(490, 40);
      ctx.rotate(Math.sin(panelT * 5) * 0.08);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-26, 30, 52, 160);
      ctx.restore();
      const kIdx = 19 + (Math.floor(panelT * 10) % 5);
      drawSpr(ctx, `kiran/kiran_${String(kIdx).padStart(2, '0')}.png`, 310, h - 18, 240, false);
      drawBurst(ctx, 595, 86, 48, p.sfx, p.sfxColor);
    } else if (idx === 1) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, h - 55, w, 55);
      drawSpr(ctx, 'kiran/kiran_01.png', 180, h - 18, 235, false);
      drawSpr(ctx, 'vickey_01.png', 460, h - 18, 215, true);
      drawSpr(ctx, 'vickey_02.png', 590, h - 18, 215, true);
      drawBurst(ctx, 360, 82, 48, p.sfx, p.sfxColor);
    } else if (idx === 2) {
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#312e81';
      ctx.fillRect(0, h - 55, w, 55);
      const tea = sprites.get('props/prop_chiya.png');
      if (tea) ctx.drawImage(tea, 510, h - 120 + Math.sin(panelT * 6) * 5, 72, 72);
      drawSpr(ctx, 'kiran/kiran_07.png', 270, h - 18, 240, false);
      drawBurst(ctx, 430, 82, 48, p.sfx, p.sfxColor);
    } else {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(0, h - 55, w, 55);
      const fk = 25 + (Math.floor(panelT * 9) % 5);
      drawSpr(ctx, `kiran/kiran_${String(fk).padStart(2, '0')}.png`, 265 + Math.sin(panelT * 6) * 18, h - 32, 240, false);
      drawSpr(ctx, 'enemy_01.png', 540, h - 18, 215, true);
      drawBurst(ctx, 420, 92, 52, p.sfx, p.sfxColor);
    }
  });
}

/** Swap a dialogue-box face placeholder (data-src) for a whole-photo talking portrait canvas. */
function mountTalkingFace(id: string): DomTalkingPortrait | null {
  const host = document.getElementById(id);
  const src = host?.dataset.src;
  if (!host || !src) return null;
  const tp = new DomTalkingPortrait(src, 44, 52, '#0f172a');
  tp.canvas.style.display = 'block';
  host.appendChild(tp.canvas);
  return tp;
}

function showAnimatedComicPanels(
  panels: Array<{ issue: string; caption: string; speaker: string; dialogue: string; sfx: string; sfxColor: string }>,
  portraitSrc: string,
  portraitAlt: string,
  headerBg: string,
  stageBg: string,
  finalBtnText: string,
  onDone: () => void,
  drawScene: (
    ctx: CanvasRenderingContext2D,
    idx: number,
    panelT: number,
    w: number,
    h: number,
    drawSpr: (ctx: CanvasRenderingContext2D, fname: string, cx: number, botY: number, h: number, flip?: boolean) => void,
    drawBurst: (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, text: string, color: string) => void
  ) => void
): void {
  overlay.innerHTML = `
    <div class="prologue-stage" style="background:radial-gradient(circle at 50% 35%, ${stageBg} 0%, #07090f 80%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;box-sizing:border-box;overflow:hidden;">
      <div style="width:100%;max-width:760px;max-height:94%;box-sizing:border-box;display:flex;flex-direction:column;background:#fef3c7;border:3px solid #09090b;box-shadow:0 12px 30px rgba(0,0,0,0.75);border-radius:10px;overflow:hidden;color:#09090b;">
        <div style="background:${headerBg};color:#fef08a;padding:6px 10px;display:flex;justify-content:space-between;align-items:center;gap:6px;border-bottom:3px solid #09090b;font-family:'Press Start 2P',monospace;font-size:clamp(7px,1.8vw,10px);flex-shrink:0;">
          <span id="acomic-issue" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">${panels[0].issue}</span>
          <span id="acomic-page" style="white-space:nowrap;flex-shrink:0;">1 / ${panels.length}</span>
        </div>
        <div id="acomic-caption" style="background:#fde047;color:#09090b;padding:6px 10px;border-bottom:3px solid #09090b;font-family:'Rajdhani',sans-serif;font-weight:800;font-size:clamp(11px,2.8vw,15px);line-height:1.2;text-transform:uppercase;flex-shrink:0;word-break:break-word;">
          ${panels[0].caption}
        </div>
        <div id="acomic-canvas-wrap" style="position:relative;background:#0f172a;display:flex;justify-content:center;align-items:center;flex:1;min-height:0;overflow:hidden;cursor:pointer;">
          <canvas id="acomic-canvas" width="760" height="340" style="display:block;width:100%;height:auto;max-height:100%;object-fit:contain;"></canvas>
        </div>
        <div style="background:#ffffff;padding:8px 10px;border-top:3px solid #09090b;display:flex;gap:8px;align-items:center;flex-shrink:0;">
          <span id="acomic-face" data-src="${portraitSrc}" title="${portraitAlt}" style="width:44px;height:52px;border:2px solid #09090b;border-radius:6px;flex-shrink:0;overflow:hidden;background:#0f172a;display:block;"></span>
          <div style="flex:1;min-width:0;">
            <div style="font-family:'Press Start 2P',monospace;font-size:8px;color:${headerBg};margin-bottom:2px;">${panels[0].speaker}:</div>
            <div id="acomic-dialogue" style="font-family:'Rajdhani',sans-serif;font-weight:700;font-size:clamp(13px,3.2vw,17px);line-height:1.2;color:#0f172a;word-break:break-word;">“${panels[0].dialogue}”</div>
          </div>
        </div>
        <div style="background:#09090b;padding:7px 10px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0;">
          <div style="display:flex;gap:5px;align-items:center;" id="acomic-dots">
            ${panels.map((_, i) => `<span class="acomic-dot" style="width:8px;height:8px;border-radius:50%;background:${i === 0 ? '#facc15' : '#475569'};display:inline-block;"></span>`).join('')}
          </div>
          <div style="display:flex;gap:6px;">
            <button id="btn-anext-panel" class="arcade-btn" style="padding:6px 10px;font-size:clamp(8px,2vw,10px);white-space:nowrap;">NEXT ▶</button>
            <button id="btn-askip-comic" class="arcade-btn secondary" style="padding:6px 10px;font-size:clamp(8px,2vw,10px);white-space:nowrap;">SKIP ▶▶</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const cCanvas = document.getElementById('acomic-canvas') as HTMLCanvasElement | null;
  const cCtx = cCanvas?.getContext('2d') ?? null;
  const issueEl = document.getElementById('acomic-issue');
  const pageEl = document.getElementById('acomic-page');
  const capEl = document.getElementById('acomic-caption');
  const dlgEl = document.getElementById('acomic-dialogue');
  const talkFace = mountTalkingFace('acomic-face');
  const nextBtn = document.getElementById('btn-anext-panel') as HTMLButtonElement | null;
  const dotsWrap = document.getElementById('acomic-dots');

  let idx = 0;
  let panelT = 0;
  let raf = 0;
  let last = performance.now();
  let finished = false;

  const setPanel = (n: number) => {
    idx = n;
    panelT = 0;
    const p = panels[idx];
    if (issueEl) issueEl.textContent = p.issue;
    if (pageEl) pageEl.textContent = `${idx + 1} / ${panels.length}`;
    if (capEl) capEl.textContent = p.caption;
    if (dlgEl) dlgEl.textContent = `“${p.dialogue}”`;
    talkFace?.say(p.dialogue);
    if (nextBtn) nextBtn.textContent = idx + 1 >= panels.length ? finalBtnText : 'NEXT ▶';
    dotsWrap?.querySelectorAll<HTMLElement>('.acomic-dot').forEach((d, di) => {
      d.style.background = di === idx ? '#facc15' : di < idx ? headerBg : '#475569';
    });
    if (idx === 0) sound.playGoChime();
    else if (idx === 1) sound.playWhoosh();
    else if (idx === 2) sound.playSiren();
    else sound.playPunch(true);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    onDone();
  };

  const advance = () => {
    if (idx + 1 >= panels.length) finish();
    else setPanel(idx + 1);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      finish();
    } else if (['KeyZ', 'Enter', 'Space'].includes(e.code)) {
      e.preventDefault();
      advance();
    }
  };
  window.addEventListener('keydown', onKey);
  document.getElementById('btn-anext-panel')?.addEventListener('click', advance);
  document.getElementById('acomic-canvas-wrap')?.addEventListener('click', advance);
  document.getElementById('btn-askip-comic')?.addEventListener('click', finish);

  const drawSpr = (ctx: CanvasRenderingContext2D, fname: string, cx: number, botY: number, h: number, flip = false) => {
    const im = sprites.get(fname);
    if (!im) return;
    const w = im.width * (h / im.height);
    ctx.save();
    ctx.translate(cx, botY);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, -w / 2, -h, w, h);
    ctx.restore();
  };

  const drawBurst = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, text: string, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(panelT * 6) * 0.06);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.62;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  };

  const renderLoop = (now: number) => {
    if (finished) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    panelT += dt;
    if (cCtx && cCanvas) {
      cCtx.clearRect(0, 0, cCanvas.width, cCanvas.height);
      drawScene(cCtx, idx, panelT, cCanvas.width, cCanvas.height, drawSpr, drawBurst);
    }
    raf = requestAnimationFrame(renderLoop);
  };
  setPanel(0);
  raf = requestAnimationFrame(renderLoop);
}

function showManojComicPrologue(onDone: () => void): void {
  const panels = [
    {
      issue: 'ISSUE #1 • ANFIELD VIBES IN KATHMANDU',
      caption: 'SUNDAY MORNING IN KATHMANDU. DIE-HARD LIVERPOOL FAN MANOJ WAS ENJOYING MATCHDAY & MOMOS...',
      speaker: 'MANOJ',
      dialogue: 'LIVERPOOL 4 - 0! YOU’LL NEVER WALK ALONE! Nothing can ruin this Sunday!',
      sfx: 'YNWA!!',
      sfxColor: '#ef4444',
      dur: 5.5,
    },
    {
      issue: 'ISSUE #2 • THE BLUE NIGHTMARE',
      caption: 'SUDDENLY, A MYSTERIOUS BLUE PORTAL OPENED OUTSIDE HIS WINDOW—AND WORSE, CHELSEA BANNERS APPEARED!',
      speaker: 'MANOJ',
      dialogue: 'HOLD ON... BLUE FLAGS?! CHELSEA PROPAGANDA ON MY STREET?! MY EYES ARE BURNING!',
      sfx: 'BOOOO!!',
      sfxColor: '#38bdf8',
      dur: 5.8,
    },
    {
      issue: 'ISSUE #3 • BROTHER VICKEY CLONED?!',
      caption: 'ALIENS HAD BEAMED DOWN AND CLONED HIS OWN BROTHER VICKEY DAI—PROGRAMMING EVERY CLONE TO CHEER FOR CHELSEA!',
      speaker: 'MANOJ',
      dialogue: 'THEY CLONED MY BROTHER VICKEY?! AND PUT HIM IN A CHELSEA SCARF?! THAT IS A RED CARD!',
      sfx: 'GASP!!',
      sfxColor: '#facc15',
      dur: 6.2,
    },
    {
      issue: 'ISSUE #4 • KICKOFF FOR REVENGE',
      caption: 'LACING UP HIS LIVERPOOL KIT AND MATCH BALL, MANOJ STORMS OUT TO SAVE HIS BROTHER & BAN CHELSEA FROM NEPAL!',
      speaker: 'MANOJ',
      dialogue: 'NOBODY MESSES WITH BROTHER VICKEY OR LIVERPOOL! TIME TO BICYCLE-KICK THESE ALIENS BACK TO STAMFORD BRIDGE!',
      sfx: 'POW!!',
      sfxColor: '#f97316',
      dur: 6.0,
    },
  ];

  overlay.innerHTML = `
    <div class="prologue-stage" style="background:radial-gradient(circle at 50% 35%, #2a1810 0%, #09070d 80%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;box-sizing:border-box;overflow:hidden;">
      <div style="width:100%;max-width:760px;max-height:94%;box-sizing:border-box;display:flex;flex-direction:column;background:#fef3c7;border:3px solid #09090b;box-shadow:0 12px 30px rgba(0,0,0,0.75);border-radius:10px;overflow:hidden;color:#09090b;">
        <div style="background:#b91c1c;color:#fef08a;padding:6px 10px;display:flex;justify-content:space-between;align-items:center;gap:6px;border-bottom:3px solid #09090b;font-family:'Press Start 2P',monospace;font-size:clamp(7px,1.8vw,10px);flex-shrink:0;">
          <span id="comic-issue" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">${panels[0].issue}</span>
          <span id="comic-page" style="white-space:nowrap;flex-shrink:0;">1 / 4</span>
        </div>
        <div id="comic-caption" style="background:#fde047;color:#09090b;padding:6px 10px;border-bottom:3px solid #09090b;font-family:'Rajdhani',sans-serif;font-weight:800;font-size:clamp(11px,2.8vw,15px);line-height:1.2;letter-spacing:0.2px;text-transform:uppercase;flex-shrink:0;word-break:break-word;">
          ${panels[0].caption}
        </div>
        <div id="comic-canvas-wrap" style="position:relative;background:#1e293b;display:flex;justify-content:center;align-items:center;flex:1;min-height:0;overflow:hidden;cursor:pointer;">
          <canvas id="comic-canvas" width="760" height="340" style="display:block;width:100%;height:auto;max-height:100%;object-fit:contain;"></canvas>
        </div>
        <div style="background:#ffffff;padding:8px 10px;border-top:3px solid #09090b;display:flex;gap:8px;align-items:center;flex-shrink:0;">
          <span id="comic-face" data-src="/portraits/striker.jpg" style="width:44px;height:52px;border:2px solid #09090b;border-radius:6px;flex-shrink:0;overflow:hidden;background:#0f172a;display:block;"></span>
          <div style="flex:1;min-width:0;">
            <div style="font-family:'Press Start 2P',monospace;font-size:8px;color:#b91c1c;margin-bottom:2px;">${panels[0].speaker}:</div>
            <div id="comic-dialogue" style="font-family:'Rajdhani',sans-serif;font-weight:700;font-size:clamp(13px,3.2vw,17px);line-height:1.2;color:#0f172a;word-break:break-word;">“${panels[0].dialogue}”</div>
          </div>
        </div>
        <div style="background:#09090b;padding:7px 10px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0;">
          <div style="display:flex;gap:5px;align-items:center;" id="comic-dots">
            ${panels.map((_, i) => `<span class="comic-dot" data-idx="${i}" style="width:8px;height:8px;border-radius:50%;background:${i === 0 ? '#ef4444' : '#475569'};display:inline-block;"></span>`).join('')}
          </div>
          <div style="display:flex;gap:6px;">
            <button id="btn-next-panel" class="arcade-btn" style="padding:6px 10px;font-size:clamp(8px,2vw,10px);white-space:nowrap;">NEXT ▶</button>
            <button id="btn-skip-comic" class="arcade-btn secondary" style="padding:6px 10px;font-size:clamp(8px,2vw,10px);white-space:nowrap;">SKIP ▶▶</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const cCanvas = document.getElementById('comic-canvas') as HTMLCanvasElement | null;
  const cCtx = cCanvas?.getContext('2d') ?? null;
  const issueEl = document.getElementById('comic-issue');
  const pageEl = document.getElementById('comic-page');
  const capEl = document.getElementById('comic-caption');
  const dlgEl = document.getElementById('comic-dialogue');
  const talkFace = mountTalkingFace('comic-face');
  const nextBtn = document.getElementById('btn-next-panel') as HTMLButtonElement | null;
  const dotsWrap = document.getElementById('comic-dots');

  const getSpr = (k: string) => sprites.get(k);
  let idx = 0;
  let panelT = 0;
  let raf = 0;
  let last = performance.now();
  let finished = false;

  const setPanel = (n: number) => {
    idx = n;
    panelT = 0;
    const p = panels[idx];
    if (issueEl) issueEl.textContent = p.issue;
    if (pageEl) pageEl.textContent = `${idx + 1} / ${panels.length}`;
    if (capEl) capEl.textContent = p.caption;
    if (dlgEl) dlgEl.textContent = `“${p.dialogue}”`;
    talkFace?.say(p.dialogue);
    if (nextBtn) nextBtn.textContent = idx + 1 >= panels.length ? 'KICKOFF ▶' : 'NEXT ▶';
    if (dotsWrap) {
      dotsWrap.querySelectorAll<HTMLElement>('.comic-dot').forEach((d, di) => {
        d.style.background = di === idx ? '#ef4444' : di < idx ? '#facc15' : '#475569';
      });
    }
    if (idx === 0) sound.playGoChime();
    else if (idx === 1) sound.playWhoosh();
    else if (idx === 2) sound.playSiren();
    else sound.playPunch(true);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    onDone();
  };

  const advance = () => {
    if (idx + 1 >= panels.length) finish();
    else setPanel(idx + 1);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      finish();
    } else if (['KeyZ', 'Enter', 'Space'].includes(e.code)) {
      e.preventDefault();
      advance();
    }
  };
  window.addEventListener('keydown', onKey);
  document.getElementById('btn-next-panel')?.addEventListener('click', advance);
  document.getElementById('comic-canvas-wrap')?.addEventListener('click', advance);
  document.getElementById('btn-skip-comic')?.addEventListener('click', finish);

  const drawComicStarburst = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, text: string, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(panelT * 6) * 0.06);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.62;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  };

  const drawSpriteFit = (
    ctx: CanvasRenderingContext2D,
    fname: string,
    cx: number,
    botY: number,
    h: number,
    flip = false
  ) => {
    const im = getSpr(fname);
    if (!im) return;
    const w = im.width * (h / im.height);
    ctx.save();
    ctx.translate(cx, botY);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, -w / 2, -h, w, h);
    ctx.restore();
  };

  const renderLoop = (now: number) => {
    if (finished) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    panelT += dt;
    const cur = panels[idx];
    if (cCtx && cCanvas) {
      const w = cCanvas.width;
      const h = cCanvas.height;
      cCtx.clearRect(0, 0, w, h);

      // Textured comic sky / room backdrop
      const bg = cCtx.createLinearGradient(0, 0, 0, h);
      if (idx === 0) {
        bg.addColorStop(0, '#450a0a');
        bg.addColorStop(1, '#1e1b18');
      } else if (idx === 1) {
        bg.addColorStop(0, '#0f172a');
        bg.addColorStop(1, '#1e3a8a');
      } else if (idx === 2) {
        bg.addColorStop(0, '#1e1b4b');
        bg.addColorStop(1, '#312e81');
      } else {
        bg.addColorStop(0, '#7f1d1d');
        bg.addColorStop(1, '#18181b');
      }
      cCtx.fillStyle = bg;
      cCtx.fillRect(0, 0, w, h);

      // Halftone Ben-Day comic dots texture across panel
      cCtx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let gx = 12; gx < w; gx += 22) {
        for (let gy = 12; gy < h - 75; gy += 22) {
          cCtx.beginPath();
          cCtx.arc(gx, gy, 2.2, 0, Math.PI * 2);
          cCtx.fill();
        }
      }

      // Ground / Floor with texture stripes
      cCtx.fillStyle = idx === 0 ? '#78350f' : '#334155';
      cCtx.fillRect(0, h - 76, w, 76);
      cCtx.strokeStyle = '#09090b';
      cCtx.lineWidth = 3;
      cCtx.beginPath();
      cCtx.moveTo(0, h - 76);
      cCtx.lineTo(w, h - 76);
      cCtx.stroke();

      if (idx === 0) {
        // Panel 1: Living room with Liverpool pennant, TV screen "LIVERPOOL 4-0", momo plate, Manoj dribbling
        cCtx.fillStyle = '#b91c1c';
        cCtx.fillRect(46, 36, 170, 52);
        cCtx.strokeStyle = '#fef08a';
        cCtx.strokeRect(46, 36, 170, 52);
        cCtx.fillStyle = '#fef08a';
        cCtx.font = 'bold 12px "Press Start 2P", monospace';
        cCtx.fillText('LIVERPOOL FC', 58, 66);

        // TV showing score
        cCtx.fillStyle = '#09090b';
        cCtx.fillRect(440, 48, 250, 145);
        cCtx.fillStyle = '#15803d';
        cCtx.fillRect(454, 60, 222, 114);
        cCtx.fillStyle = '#ffffff';
        cCtx.font = 'bold 13px "Press Start 2P", monospace';
        cCtx.fillText('LIV 4 - 0', 506, 115);
        cCtx.font = '10px "Press Start 2P", monospace';
        cCtx.fillStyle = '#fef08a';
        cCtx.fillText('YNWA! FULL TIME', 488, 145);

        const idleFrame = `striker/striker_${String(1 + (Math.floor(panelT * 7) % 6)).padStart(2, '0')}.png`;
        drawSpriteFit(cCtx, idleFrame, 260, h - 22, 235, false);
        drawSpriteFit(cCtx, 'props/soccer_ball.png', 302 + Math.sin(panelT * 7) * 8, h - 20 - Math.abs(Math.sin(panelT * 7)) * 8, 34, false);
        drawSpriteFit(cCtx, 'props/prop_momo_plate.png', 130, h - 22, 54, false);
        drawComicStarburst(cCtx, 385, 92, 52, cur.sfx, cur.sfxColor);
      } else if (idx === 1) {
        // Panel 2: Blue Chelsea banner & portal shocking Manoj
        const pulse = 0.6 + Math.sin(panelT * 8) * 0.25;
        cCtx.fillStyle = `rgba(37, 99, 235, ${pulse * 0.35})`;
        cCtx.beginPath();
        cCtx.ellipse(575, 145, 125, 95, 0, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.fillStyle = '#1d4ed8';
        cCtx.strokeStyle = '#ffffff';
        cCtx.lineWidth = 4;
        cCtx.fillRect(470, 95, 220, 74);
        cCtx.strokeRect(470, 95, 220, 74);
        cCtx.fillStyle = '#ffffff';
        cCtx.font = 'bold 14px "Press Start 2P", monospace';
        cCtx.fillText('CHELSEA ZONE', 492, 138);

        drawSpriteFit(cCtx, Math.floor(panelT * 8) % 2 === 0 ? 'striker/striker_31.png' : 'striker/striker_32.png', 235, h - 20, 235, false);
        drawSpriteFit(cCtx, 'props/soccer_ball.png', 278, h - 18, 34, false);
        drawComicStarburst(cCtx, 360, 88, 54, cur.sfx, cur.sfxColor);
      } else if (idx === 2) {
        // Panel 3: UFO cloning Brother Vickey!
        const ufoY = 58 + Math.sin(panelT * 3) * 8;
        cCtx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        cCtx.beginPath();
        cCtx.moveTo(495, ufoY + 25);
        cCtx.lineTo(425, h - 28);
        cCtx.lineTo(615, h - 28);
        cCtx.closePath();
        cCtx.fill();
        // live 3D saucer (old sprite only while the model streams in)
        if (!drawUfo3D(cCtx, { key: 'story', x: 525, y: ufoY + 10, width: 176, time: performance.now() / 1000, elevDeg: -10, beam: 0.8 })) {
          drawSpriteFit(cCtx, 'props/ufo.png', 525, ufoY + 52, 85, false);
        }
        drawSpriteFit(cCtx, 'vickey_01.png', 485, h - 24, 225, true);
        drawSpriteFit(cCtx, 'vickey_04.png', 575, h - 24, 225, true);
        // Chelsea mini sign on clone
        cCtx.fillStyle = '#2563eb';
        cCtx.fillRect(540, 128, 120, 28);
        cCtx.fillStyle = '#ffffff';
        cCtx.font = 'bold 9px "Press Start 2P", monospace';
        cCtx.fillText('I <3 CHELSEA', 547, 146);

        drawSpriteFit(cCtx, 'striker/striker_68.png', 200, h - 20, 235, false);
        drawComicStarburst(cCtx, 330, 90, 50, cur.sfx, cur.sfxColor);
      } else {
        // Panel 4: Manoj Bicycle-Kicking the ball straight into the Chelsea sign!
        const kickIdx = 55 + Math.min(5, Math.floor((panelT % 1.4) / 0.22));
        drawSpriteFit(cCtx, `striker/striker_${kickIdx}.png`, 220, h - 42, 235, false);
        const ballX = 290 + ((panelT * 420) % 410);
        const ballY = 175 - Math.sin(((panelT * 420) % 410) / 410 * Math.PI) * 55;
        cCtx.save();
        cCtx.translate(ballX, ballY);
        cCtx.rotate(panelT * 14);
        const bImg = getSpr('props/soccer_ball.png');
        if (bImg) cCtx.drawImage(bImg, -22, -22, 44, 44);
        cCtx.restore();

        cCtx.save();
        cCtx.translate(605, 170);
        cCtx.rotate(Math.sin(panelT * 18) * 0.14);
        cCtx.fillStyle = '#1d4ed8';
        cCtx.fillRect(-75, -32, 150, 64);
        cCtx.strokeStyle = '#ef4444';
        cCtx.lineWidth = 4;
        cCtx.strokeRect(-75, -32, 150, 64);
        cCtx.fillStyle = '#ffffff';
        cCtx.font = 'bold 11px "Press Start 2P", monospace';
        cCtx.textAlign = 'center';
        cCtx.fillText('CHELSEA', 0, 5);
        cCtx.restore();
        drawComicStarburst(cCtx, 470, 92, 56, cur.sfx, cur.sfxColor);
      }
    }

    raf = requestAnimationFrame(renderLoop);
  };

  setPanel(0);
  raf = requestAnimationFrame(renderLoop);
}

function showKhukuriComicPrologue(onDone: () => void): void {
  const panels = [
    {
      issue: 'ISSUE #1 • VICE CITY VIBES IN THAMEL',
      caption: 'ROCKING HIS MIAMI BEACH SHIRT, ABHAS DHAUBANJAR PARKED HIS PRIZED BLUE ROYAL ENFIELD BULLET 350CC FOR A MOMO BREAK...',
      speaker: 'ABHAS DHAUBANJAR',
      dialogue: 'Fresh buff momos and a freshly polished Bullet 350cc—life in Kathmandu does not get better than this!',
      sfx: 'THUMP!',
      sfxColor: '#38bdf8',
    },
    {
      issue: 'ISSUE #2 • THE GRAND THEFT BULLET!',
      caption: 'TWO MINUTES LATER, VICKEY’S MAROON-KURTA CLONES HOTWIRED THE ROYAL ENFIELD AND ROARED DOWN THE STREET!',
      speaker: 'ABHAS DHAUBANJAR',
      dialogue: 'HEY!! THAT IS MY ROYAL ENFIELD BULLET 350CC! STOP RIGHT THERE, KURTA THIEVES!',
      sfx: 'VROOOM!!',
      sfxColor: '#ef4444',
    },
    {
      issue: 'ISSUE #3 • CURVED NEPALI STEEL!',
      caption: 'WITH ONLY TIRE MARKS AND COLD MOMOS LEFT BEHIND, ABHAS DRAWS HIS ANCESTRAL NEPALESE KHUKURI...',
      speaker: 'ABHAS DHAUBANJAR',
      dialogue: 'Nobody steals a man’s Bullet! Time to slice through every Vickey clone from Kathmandu to Chitwan!',
      sfx: 'SHING!!',
      sfxColor: '#facc15',
    },
    {
      issue: 'ISSUE #4 • NO MERCY ON THE STREETS',
      caption: 'LEAVING BEACH RELAXATION BEHIND, ABHAS DHAUBANJAR STEPS INTO BATTLE!',
      speaker: 'ABHAS DHAUBANJAR',
      dialogue: 'I want my Bullet keys back—and my Khukuri is hungry!',
      sfx: 'SLASH!!',
      sfxColor: '#f97316',
    },
  ];

  overlay.innerHTML = `
    <div class="prologue-stage" style="background:radial-gradient(circle at 50% 35%, #0f2744 0%, #07090f 80%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;box-sizing:border-box;overflow:hidden;">
      <div style="width:100%;max-width:760px;max-height:94%;box-sizing:border-box;display:flex;flex-direction:column;background:#ecfeff;border:3px solid #09090b;box-shadow:0 12px 30px rgba(0,0,0,0.75);border-radius:10px;overflow:hidden;color:#09090b;">
        <div style="background:#0369a1;color:#fef08a;padding:6px 10px;display:flex;justify-content:space-between;align-items:center;gap:6px;border-bottom:3px solid #09090b;font-family:'Press Start 2P',monospace;font-size:clamp(7px,1.8vw,10px);flex-shrink:0;">
          <span id="kcomic-issue" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">${panels[0].issue}</span>
          <span id="kcomic-page" style="white-space:nowrap;flex-shrink:0;">1 / 4</span>
        </div>
        <div id="kcomic-caption" style="background:#fde047;color:#09090b;padding:6px 10px;border-bottom:3px solid #09090b;font-family:'Rajdhani',sans-serif;font-weight:800;font-size:clamp(11px,2.8vw,15px);line-height:1.2;text-transform:uppercase;flex-shrink:0;word-break:break-word;">
          ${panels[0].caption}
        </div>
        <div id="kcomic-canvas-wrap" style="position:relative;background:#0f172a;display:flex;justify-content:center;align-items:center;flex:1;min-height:0;overflow:hidden;cursor:pointer;">
          <canvas id="kcomic-canvas" width="760" height="340" style="display:block;width:100%;height:auto;max-height:100%;object-fit:contain;"></canvas>
        </div>
        <div style="background:#ffffff;padding:8px 10px;border-top:3px solid #09090b;display:flex;gap:8px;align-items:center;flex-shrink:0;">
          <span id="kcomic-face" data-src="/portraits/khukuri.jpg" style="width:44px;height:52px;border:2px solid #09090b;border-radius:6px;flex-shrink:0;overflow:hidden;background:#0f172a;display:block;"></span>
          <div style="flex:1;min-width:0;">
            <div style="font-family:'Press Start 2P',monospace;font-size:8px;color:#0369a1;margin-bottom:2px;">${panels[0].speaker}:</div>
            <div id="kcomic-dialogue" style="font-family:'Rajdhani',sans-serif;font-weight:700;font-size:clamp(13px,3.2vw,17px);line-height:1.2;color:#0f172a;word-break:break-word;">“${panels[0].dialogue}”</div>
          </div>
        </div>
        <div style="background:#09090b;padding:7px 10px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0;">
          <div style="display:flex;gap:5px;align-items:center;" id="kcomic-dots">
            ${panels.map((_, i) => `<span class="kcomic-dot" style="width:8px;height:8px;border-radius:50%;background:${i === 0 ? '#38bdf8' : '#475569'};display:inline-block;"></span>`).join('')}
          </div>
          <div style="display:flex;gap:6px;">
            <button id="btn-knext-panel" class="arcade-btn" style="padding:6px 10px;font-size:clamp(8px,2vw,10px);white-space:nowrap;">NEXT ▶</button>
            <button id="btn-kskip-comic" class="arcade-btn secondary" style="padding:6px 10px;font-size:clamp(8px,2vw,10px);white-space:nowrap;">SKIP ▶▶</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const cCanvas = document.getElementById('kcomic-canvas') as HTMLCanvasElement | null;
  const cCtx = cCanvas?.getContext('2d') ?? null;
  const issueEl = document.getElementById('kcomic-issue');
  const pageEl = document.getElementById('kcomic-page');
  const capEl = document.getElementById('kcomic-caption');
  const dlgEl = document.getElementById('kcomic-dialogue');
  const talkFace = mountTalkingFace('kcomic-face');
  const nextBtn = document.getElementById('btn-knext-panel') as HTMLButtonElement | null;
  const dotsWrap = document.getElementById('kcomic-dots');
  const getSpr = (k: string) => sprites.get(k);

  let idx = 0;
  let panelT = 0;
  let raf = 0;
  let last = performance.now();
  let finished = false;

  const setPanel = (n: number) => {
    idx = n;
    panelT = 0;
    const p = panels[idx];
    if (issueEl) issueEl.textContent = p.issue;
    if (pageEl) pageEl.textContent = `${idx + 1} / ${panels.length}`;
    if (capEl) capEl.textContent = p.caption;
    if (dlgEl) dlgEl.textContent = `“${p.dialogue}”`;
    talkFace?.say(p.dialogue);
    if (nextBtn) nextBtn.textContent = idx + 1 >= panels.length ? 'FIGHT ▶' : 'NEXT ▶';
    if (dotsWrap) {
      dotsWrap.querySelectorAll<HTMLElement>('.kcomic-dot').forEach((d, di) => {
        d.style.background = di === idx ? '#38bdf8' : di < idx ? '#facc15' : '#475569';
      });
    }
    if (idx === 0) sound.playGoChime();
    else if (idx === 1) sound.playTireScreech();
    else if (idx === 2) sound.playWhoosh();
    else sound.playPunch(true);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    onDone();
  };

  const advance = () => {
    if (idx + 1 >= panels.length) finish();
    else setPanel(idx + 1);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      finish();
    } else if (['KeyZ', 'Enter', 'Space'].includes(e.code)) {
      e.preventDefault();
      advance();
    }
  };
  window.addEventListener('keydown', onKey);
  document.getElementById('btn-knext-panel')?.addEventListener('click', advance);
  document.getElementById('kcomic-canvas-wrap')?.addEventListener('click', advance);
  document.getElementById('btn-kskip-comic')?.addEventListener('click', finish);

  const drawSpr = (ctx: CanvasRenderingContext2D, fname: string, cx: number, botY: number, h: number, flip = false) => {
    const im = getSpr(fname);
    if (!im) return;
    const w = im.width * (h / im.height);
    ctx.save();
    ctx.translate(cx, botY);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, -w / 2, -h, w, h);
    ctx.restore();
  };

  const drawStarburst = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, text: string, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(panelT * 6) * 0.06);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.62;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  };

  const renderLoop = (now: number) => {
    if (finished) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    panelT += dt;
    const cur = panels[idx];

    if (cCtx && cCanvas) {
      const w = cCanvas.width;
      const h = cCanvas.height;
      const bg = cCtx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, idx === 1 ? '#31102f' : '#0c4a6e');
      bg.addColorStop(1, '#1e293b');
      cCtx.fillStyle = bg;
      cCtx.fillRect(0, 0, w, h);

      cCtx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let gx = 12; gx < w; gx += 22) {
        for (let gy = 12; gy < h - 75; gy += 22) {
          cCtx.beginPath();
          cCtx.arc(gx, gy, 2.2, 0, Math.PI * 2);
          cCtx.fill();
        }
      }
      cCtx.fillStyle = '#334155';
      cCtx.fillRect(0, h - 76, w, 76);
      cCtx.strokeStyle = '#09090b';
      cCtx.lineWidth = 3;
      cCtx.beginPath();
      cCtx.moveTo(0, h - 76);
      cCtx.lineTo(w, h - 76);
      cCtx.stroke();

      if (idx === 0) {
        drawSpr(cCtx, 'props/prop_momo_plate.png', 120, h - 22, 54, false);
        drawSpr(cCtx, `khukuri/khukuri_${String(1 + (Math.floor(panelT * 8) % 6)).padStart(2, '0')}.png`, 245, h - 18, 250, false);
        drawSpr(cCtx, 'props/bullet_bike.png', 520, h - 22 + Math.sin(panelT * 10) * 1.2, 165, true);
        drawStarburst(cCtx, 385, 92, 50, cur.sfx, cur.sfxColor);
      } else if (idx === 1) {
        const bikeX = 360 + ((panelT * 290) % 450);
        // Tire skid marks & exhaust smoke
        cCtx.fillStyle = '#09090b';
        cCtx.fillRect(260, h - 26, Math.max(20, bikeX - 260), 5);
        drawSpr(cCtx, 'vickey_01.png', bikeX - 8, h - 62, 190, false);
        drawSpr(cCtx, 'props/bullet_bike.png', bikeX, h - 22 + Math.sin(panelT * 24) * 2, 165, true);
        drawSpr(cCtx, 'khukuri/khukuri_25.png', 165, h - 18, 250, false);
        drawStarburst(cCtx, 340, 88, 54, cur.sfx, cur.sfxColor);
      } else if (idx === 2) {
        drawSpr(cCtx, 'props/prop_momo_plate.png', 135, h - 22, 50, false);
        const fIdx = 7 + (Math.floor(panelT * 6) % 3);
        drawSpr(cCtx, `khukuri/khukuri_${String(fIdx).padStart(2, '0')}.png`, 365, h - 18, 260, false);
        drawStarburst(cCtx, 515, 95, 52, cur.sfx, cur.sfxColor);
      } else {
        const fIdx = 7 + (Math.floor(panelT * 12) % 6);
        drawSpr(cCtx, `khukuri/khukuri_${String(fIdx).padStart(2, '0')}.png`, 290, h - 18, 260, false);
        drawSpr(cCtx, 'vickey_07.png', 515, h - 20, 235, true);
        drawStarburst(cCtx, 415, 105, 56, cur.sfx, cur.sfxColor);
      }
    }
    raf = requestAnimationFrame(renderLoop);
  };

  setPanel(0);
  raf = requestAnimationFrame(renderLoop);
}

function renderEndScreen(
  victory: boolean,
  stats: { score: number; koCount: number; timeSeconds: number; bossDefeated: boolean }
): void {
  if (victory) {
    renderCreditsScreen(() => {
      void restartFromVickeyIntro();
    });
    return;
  }

  const rowsHtml = topScores
    .map(
      (r, idx) => `
      <div class="lb-row">
        <span>#${idx + 1}</span>
        <span>${escapeHtml(r.player_name)}</span>
        <span>${r.score}</span>
        <span>${r.ko_count} KO</span>
        <span>${r.boss_defeated ? 'WIN' : 'KO'}</span>
      </div>`
    )
    .join('');

  overlay.innerHTML = `
    <div class="panel">
      <div class="arcade-title">GAME OVER</div>
      <div class="subtitle">TRY AGAIN OR RETURN TO MAIN MENU</div>
      <div class="controls-grid">
        <div><b>FINAL SCORE:</b> ${stats.score}</div>
        <div><b>ENEMIES KO:</b> ${stats.koCount}</div>
        <div><b>TIME:</b> ${Math.floor(stats.timeSeconds / 60)}:${String(stats.timeSeconds % 60).padStart(2, '0')}</div>
        <div><b>WARDEN:</b> ${stats.bossDefeated ? 'DEFEATED' : 'STILL STANDING'}</div>
      </div>
      <div class="btn-row">
        <button id="btn-retry" class="arcade-btn">RETRY STAGE 1-1</button>
        <button id="btn-menu" class="arcade-btn secondary">MAIN MENU</button>
      </div>
      <div class="leaderboard">
        <h3><span>HIGH SCORES</span></h3>
        ${rowsHtml}
      </div>
    </div>
  `;

  document.getElementById('btn-retry')?.addEventListener('click', () => {
    overlay.innerHTML = '';
    engine.startNewGame(140, PLAYER_MAX_HP, 7, 0, null, 1, selectedFighter, {
      p1Device: isPcDevice() ? p1DeviceChoice : 'any',
      slotDevices: [p2DeviceChoice, p3DeviceChoice, p4DeviceChoice],
    });
  });
  document.getElementById('btn-menu')?.addEventListener('click', () => {
    renderMainMenuScreen();
  });
}

const NATIVE_LANDSCAPE_KEY = 'cik_native_landscape';

function syncNativeLandscapeLayout(): void {
  const on = document.body.classList.contains('native-fs-rotate') && window.innerWidth > window.innerHeight;
  document.body.classList.toggle('native-landscape', on);
  engine.allowTouchLandscape = document.body.classList.contains('native-fs-rotate');
  engine.updateViewportMode();
  const btn = document.getElementById('native-fs-btn');
  if (btn) btn.textContent = document.body.classList.contains('native-fs-rotate') ? '✕ EXIT FULLSCREEN' : '⟳ FULLSCREEN ROTATE';
}

async function setNativeFullscreenRotate(enabled: boolean): Promise<void> {
  const plugin = window.Capacitor?.Plugins?.ScreenMode;
  if (!plugin) return; // APK built before this feature: no-op
  try {
    await plugin.setLandscapeFullscreen({ enabled });
  } catch {
    return;
  }
  document.body.classList.toggle('native-fs-rotate', enabled);
  try {
    localStorage.setItem(NATIVE_LANDSCAPE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
  syncNativeLandscapeLayout();
  setTimeout(syncNativeLandscapeLayout, 350); // after the activity finishes rotating
}

/** Installed Android app (APK) only: one-tap landscape fullscreen. The browser version keeps its normal layout. */
function setupNativeFullscreenRotate(): void {
  if (!isAndroidNativeWrapper() || !window.Capacitor?.Plugins?.ScreenMode) return;
  const btn = document.createElement('button');
  btn.id = 'native-fs-btn';
  btn.className = 'native-fs-btn';
  btn.type = 'button';
  btn.addEventListener('click', () => {
    void setNativeFullscreenRotate(!document.body.classList.contains('native-fs-rotate'));
  });
  document.body.appendChild(btn);
  window.addEventListener('resize', syncNativeLandscapeLayout);
  let saved = false;
  try {
    saved = localStorage.getItem(NATIVE_LANDSCAPE_KEY) === '1';
  } catch {
    // ignore
  }
  syncNativeLandscapeLayout();
  if (saved) void setNativeFullscreenRotate(true);
}

let landscapeTipShown = false;

/**
 * Phone browsers held upright: a 4-second tip, once per visit, when a run starts. The page cannot rotate the
 * phone or close other tabs itself, so it only suggests them (rotation still depends on the phone and browser).
 */
function showLandscapeTip(): void {
  if (landscapeTipShown || isNativeWrapper() || !('ontouchstart' in window) || window.innerWidth >= window.innerHeight) return;
  landscapeTipShown = true;
  const tip = document.createElement('div');
  tip.className = 'landscape-tip';
  tip.setAttribute('role', 'status');
  tip.innerHTML = `
    <div class="landscape-tip-icon" aria-hidden="true"><i></i></div>
    <div>
      <b>TRY LANDSCAPE!</b>
      <span>Turn on auto-rotate and hold your phone sideways for a bigger view. Closing other browser tabs helps too.</span>
      <small>Some phones and browsers may not show it correctly.</small>
    </div>`;
  document.body.appendChild(tip);
  requestAnimationFrame(() => tip.classList.add('on'));
  const close = () => {
    window.removeEventListener('resize', onTurn);
    tip.classList.remove('on');
    setTimeout(() => tip.remove(), 300);
  };
  const onTurn = () => {
    if (window.innerWidth > window.innerHeight) close(); // they turned it: done
  };
  window.addEventListener('resize', onTurn);
  tip.addEventListener('pointerdown', close);
  setTimeout(close, 4000);
}

/** iPhones: say so when the graphics were turned down after a crash (memoryGuard.ts) */
onGraphicsLowered(() => {
  document.querySelector('.landscape-tip.lowered')?.remove();
  const tip = document.createElement('div');
  tip.className = 'landscape-tip lowered';
  tip.setAttribute('role', 'status');
  tip.innerHTML = `
    <div>
      <b>GRAPHICS TURNED DOWN</b>
      <span>The game stopped unexpectedly, probably because the phone ran out of memory, so it now uses lighter graphics. You can change this in Options.</span>
    </div>`;
  document.body.appendChild(tip);
  const close = () => {
    tip.classList.remove('on');
    setTimeout(() => tip.remove(), 300);
  };
  tip.addEventListener('pointerdown', close);
  // at the start of a visit: only once the title screen is up
  const show = () => {
    if (!engine.isPlaying && !document.getElementById('btn-press-enter')) {
      setTimeout(show, 300);
      return;
    }
    tip.classList.add('on');
    setTimeout(close, 8000);
  };
  requestAnimationFrame(show);
});

/** Bluetooth / USB controller on a phone or tablet: the moment a controller button or stick is used, the on-screen
 *  buttons disappear (body.pad-active); touching the screen again brings them back. */
function bindControllerHidesTouch(): void {
  const rest: number[][] = [];
  const padInUse = (): boolean => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (!gp || !gp.connected) continue;
      if (gp.buttons.some((b) => b.pressed || b.value > 0.5)) return true;
      // sticks: compare with the resting position seen first (some pads idle off-centre or report odd axes)
      const base = (rest[i] ??= gp.axes.map((a) => a));
      if (gp.axes.some((a, k) => Math.abs(a - (base[k] ?? 0)) > 0.5)) return true;
    }
    return false;
  };
  setInterval(() => {
    if (!document.body.classList.contains('pad-active') && padInUse()) document.body.classList.add('pad-active');
  }, 120);
  const back = (e: PointerEvent | TouchEvent) => {
    if ('pointerType' in e && e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    document.body.classList.remove('pad-active');
  };
  window.addEventListener('touchstart', back, { capture: true, passive: true });
  window.addEventListener('pointerdown', back, { capture: true, passive: true });
  window.addEventListener('gamepaddisconnected', () => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    if (![...pads].some((g) => g && g.connected)) document.body.classList.remove('pad-active');
  });
}

function bindTouchControls(): void {
  // Sega Saturn-style 8-directional circular D-pad
  const pad = document.getElementById('saturn-dpad');
  const nub = document.getElementById('saturn-nub');
  let activePointerId: number | null = null;

  // Mobile browsers (iOS Safari especially) zoom on a quick double tap and ignore user-scalable=no. The controls
  // bar swallows its touches outright (every button works off pointer events, so no click is lost), and anywhere
  // else in the page a second tap within 350 ms and pinch gestures are cancelled.
  const controls = document.querySelector('.touch-controls');
  const swallow = (e: Event) => {
    if (e.cancelable) e.preventDefault();
  };
  controls?.addEventListener('touchstart', swallow, { passive: false });
  controls?.addEventListener('touchend', swallow, { passive: false });
  controls?.addEventListener('dblclick', swallow);
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = performance.now();
      const t = e.target as Element | null;
      // menus / buttons keep their clicks (they already can't zoom: touch-action manipulation)
      const interactive = !!t?.closest?.('button, a, input, select, textarea, label, [role="button"], [contenteditable="true"]');
      if (!interactive && now - lastTouchEnd < 350 && e.cancelable) e.preventDefault();
      lastTouchEnd = now;
    },
    { passive: false }
  );
  document.addEventListener('dblclick', (e) => e.preventDefault());
  for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, swallow, { passive: false });

  const clearDirs = () => {
    engine.setVirtualInput('up', false);
    engine.setVirtualInput('down', false);
    engine.setVirtualInput('left', false);
    engine.setVirtualInput('right', false);
    if (nub) nub.style.transform = 'translate(-50%, -50%)';
  };

  const updateSaturnDirection = (clientX: number, clientY: number) => {
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist < 10) {
      clearDirs();
      return;
    }

    const maxR = rect.width * 0.3;
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    if (nub) {
      const nx = Math.cos(angle) * clamped;
      const ny = Math.sin(angle) * clamped;
      nub.style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`;
    }

    // 8-way sector mapping (each sector 45 deg = PI/4)
    const deg = ((angle * 180) / Math.PI + 360) % 360;
    const right = deg >= 337.5 || deg < 22.5 || (deg >= 22.5 && deg < 67.5) || (deg >= 292.5 && deg < 337.5);
    const down = (deg >= 22.5 && deg < 67.5) || (deg >= 67.5 && deg < 112.5) || (deg >= 112.5 && deg < 157.5);
    const left = (deg >= 112.5 && deg < 157.5) || (deg >= 157.5 && deg < 202.5) || (deg >= 202.5 && deg < 247.5);
    const up = (deg >= 202.5 && deg < 247.5) || (deg >= 247.5 && deg < 292.5) || (deg >= 292.5 && deg < 337.5);

    engine.setVirtualInput('up', up);
    engine.setVirtualInput('down', down);
    engine.setVirtualInput('left', left);
    engine.setVirtualInput('right', right);
  };

  pad?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    activePointerId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    updateSaturnDirection(e.clientX, e.clientY);
  });

  pad?.addEventListener('pointermove', (e) => {
    if (activePointerId === e.pointerId) {
      e.preventDefault();
      updateSaturnDirection(e.clientX, e.clientY);
    }
  });

  const endDrag = (e: PointerEvent) => {
    if (activePointerId === e.pointerId) {
      activePointerId = null;
      clearDirs();
    }
  };
  pad?.addEventListener('pointerup', endDrag);
  pad?.addEventListener('pointercancel', endDrag);
  pad?.addEventListener('lostpointercapture', endDrag); // capture lost without an up/cancel: never leave a direction held

  const pauseBtn = document.getElementById('btn-pause');
  pauseBtn?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const paused = engine.togglePause();
    pauseBtn.textContent = paused ? '▶' : 'II';
  });

  [
    { id: 'btn-atk', act: 'atk' as const },
    { id: 'btn-kick', act: 'kick' as const },
    { id: 'btn-jmp', act: 'jmp' as const },
    { id: 'btn-spc', act: 'spc' as const },
  ].forEach(({ id, act }) => {
    const el = document.getElementById(id);
    el?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      engine.setVirtualInput(act, true);
      el.classList.add('pressed'); // lights up the see-through button (iOS does not apply :active reliably)
    });
    // releases matter for held actions (the Stage 3-1 charge beam)
    const release = () => {
      engine.setVirtualInput(act, false);
      el?.classList.remove('pressed');
    };
    el?.addEventListener('pointerup', release);
    el?.addEventListener('pointercancel', release);
    el?.addEventListener('pointerleave', release);
  });
}

function escapeHtml(str: string): string {
  return str.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));
}

async function restartFromVickeyIntro(): Promise<void> {
  sound.playIntroMusic();
  await renderVickeyIntro();
  await renderGoreTitleIntro();
  renderPressEnterScreen();
}

async function boot(): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#050408';
    ctx.fillRect(0, 0, engine.viewW, engine.viewH);
  }

  await androidLaunchUpdateGate();

  bindTouchControls();
  bindControllerHidesTouch();
  // 'in-game' while a run is active: upright phones then show the game wide over the controls, sideways phones float
  // the controls over the game (style.css)
  setInterval(() => {
    if (document.body.classList.contains('in-game') !== engine.isPlaying) {
      document.body.classList.toggle('in-game', engine.isPlaying);
      window.dispatchEvent(new Event('resize'));
    }
    if (engine.isPlaying && !landscapeTipShown && !engine.isStageLoading) showLandscapeTip();
  }, 200);
  setupNativeFullscreenRotate();
  applyGraphicsFilter(currentGraphicsFilter);
  void persistence.logVisitTelemetry();
  void checkLatestReleaseOnLaunch();

  if (isPcDevice() && !window.desktopApp?.isDesktop) {
    const shell = document.querySelector('.arcade-shell');
    if (shell && !document.getElementById('pc-fs-btn')) {
      const fsBtn = document.createElement('button');
      fsBtn.id = 'pc-fs-btn';
      fsBtn.className = 'pc-fs-btn';
      fsBtn.type = 'button';
      fsBtn.textContent = isFullscreenActive() ? '✕ EXIT FS' : '⛶ FULLSCREEN';
      fsBtn.addEventListener('click', () => {
        void toggleFullscreen();
      });
      shell.appendChild(fsBtn);
    }
  }

  document.addEventListener('fullscreenchange', () => syncFullscreenUi());
  window.addEventListener('keydown', (e) => {
    if (!window.desktopApp?.isDesktop && (e.key === 'F11' || (e.key === 'Enter' && e.altKey))) {
      e.preventDefault();
      void toggleFullscreen();
    }
  });

  if (window.desktopApp?.isDesktop) {
    document.body.classList.add('desktop-app');
    void window.desktopApp.isFullscreen().then((fs) => {
      desktopFullscreenState = fs;
      syncFullscreenUi();
    });
    window.desktopApp.onFullscreenChanged((fs) => {
      desktopFullscreenState = fs;
      syncFullscreenUi();
    });
    window.desktopApp.onUpdateStatus((payload) => {
      if (payload.status === 'checking') {
        if (userInitiatedUpdateCheck) {
          showArcadeUpdateOverlay('SYSTEM UPDATE', 'Checking for updates...', null, false);
        }
      } else if (payload.status === 'up-to-date') {
        const curV = payload.version ?? window.desktopApp?.version ?? CURRENT_APP_VERSION;
        if (userInitiatedUpdateCheck) {
          userInitiatedUpdateCheck = false;
          showArcadeUpdateOverlay(
            'UP TO DATE',
            `You are already on the latest version! <span style="color:#4ade80;">(v${escapeHtml(curV)})</span>`,
            null,
            true
          );
        }
      } else if (payload.status === 'available') {
        if (payload.version) {
          availableUpdateVersion = payload.version;
          if (document.getElementById('menu-update') && document.getElementById('menu-story')) {
            renderMainMenuScreen();
          }
        }
        if (userInitiatedUpdateCheck) {
          userInitiatedUpdateCheck = false;
          showArcadeUpdateOverlay(
            'SYSTEM UPDATE',
            `Downloading v${escapeHtml(payload.version ?? '')} — 0%...`,
            0,
            false
          );
          void window.desktopApp?.downloadAndInstallUpdate();
        }
      } else if (payload.status === 'downloading') {
        const pct = payload.percent ?? 0;
        showArcadeUpdateOverlay(
          'SYSTEM UPDATE',
          `Downloading v${escapeHtml(payload.version ?? availableUpdateVersion ?? '')} — ${pct}%...`,
          pct,
          false
        );
      } else if (payload.status === 'installing' || payload.status === 'downloaded') {
        showArcadeUpdateOverlay('SYSTEM UPDATE', 'Installing...', 100, false);
      } else if (payload.status === 'error') {
        userInitiatedUpdateCheck = false;
        showArcadeUpdateOverlay(
          'UPDATE ERROR',
          `<span style="color:#f87171;">${escapeHtml(payload.message || 'Check your internet connection')}</span>`,
          null,
          true
        );
      }
    });
  }

  // Menu / UI Controller Poller (Up/Down/Left/Right navigation, Start/A confirm, B back, Start skips credits/prologue)
  let menuFocusIdx = 0;
  let lastOverlaySig = '';
  let lastNavDirY = 0;
  let lastNavDirX = 0;
  let nextNavTimeY = 0;
  let nextNavTimeX = 0;

  const getMenuControls = (): HTMLElement[] =>
    Array.from(overlay.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled)')).filter(
      (el) => el.offsetParent !== null
    );

  const applyMenuHighlight = (controls: HTMLElement[]) => {
    controls.forEach((el, idx) => {
      if (idx === menuFocusIdx) el.classList.add('gp-selected');
      else el.classList.remove('gp-selected');
    });
  };

  const pollMenuGamepad = () => {
    if (overlay.innerHTML.trim() !== '') {
      const sig = `${overlay.childElementCount}:${overlay.querySelector('.arcade-title')?.textContent ?? ''}:${getMenuControls().map((c) => c.id).join(',')}`;
      const controls = getMenuControls();
      if (sig !== lastOverlaySig) {
        lastOverlaySig = sig;
        menuFocusIdx = 0;
      }
      const pads = [pollGamepad(0), pollGamepad(1), pollGamepad(2), pollGamepad(3)];
      const activeIdx = pads.findIndex((p) => p.connected && p.anyActive);
      if (activeIdx >= 0) engine.menuLastPadIndex = activeIdx; // AUTO P1 starts on the pad that drove the menus
      const g =
        pads.find((p) => p.connected && p.anyActive) ??
        pads.find((p) => p.connected) ??
        null;
      const fighterGrid = overlay.querySelector<HTMLElement>('.fighter-grid');
      const fighterOrder: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];

      if (controls.length > 0 && g && !fighterGrid) {
        menuFocusIdx = Math.max(0, Math.min(controls.length - 1, menuFocusIdx));
        applyMenuHighlight(controls);
      }
      if (g) {
        const now = performance.now();

        if (fighterGrid) {
          const cols = Math.max(1, getComputedStyle(fighterGrid).gridTemplateColumns.split(' ').filter(Boolean).length);
          const curIdx = Math.max(0, fighterOrder.indexOf(selectedFighter));

          if (g.mz !== 0) {
            if (g.mz !== lastNavDirY || now >= nextNavTimeY) {
              const step = g.mz > 0 ? cols : -cols;
              const nextIdx = (curIdx + step + fighterOrder.length) % fighterOrder.length;
              document.getElementById(`card-${fighterOrder[nextIdx]}`)?.click();
              nextNavTimeY = now + (g.mz !== lastNavDirY ? 260 : 160);
            }
            lastNavDirY = g.mz;
          } else {
            lastNavDirY = 0;
            nextNavTimeY = 0;
          }

          if (g.mx !== 0) {
            if (g.mx !== lastNavDirX || now >= nextNavTimeX) {
              const step = g.mx > 0 ? 1 : -1;
              const nextIdx = (curIdx + step + fighterOrder.length) % fighterOrder.length;
              document.getElementById(`card-${fighterOrder[nextIdx]}`)?.click();
              nextNavTimeX = now + (g.mx !== lastNavDirX ? 260 : 160);
            }
            lastNavDirX = g.mx;
          } else {
            lastNavDirX = 0;
            nextNavTimeX = 0;
          }

          // A / Cross or Start launches fight as selected character
          if (g.startPressed || g.jumpPressed) {
            sound.resumeIfNeeded();
            document.getElementById('btn-start')?.click();
          } else if (g.specialPressed) {
            // B / Circle goes back
            document.getElementById('btn-back-menu')?.click();
          }
          requestAnimationFrame(pollMenuGamepad);
          return;
        }

        // Up / Down navigation across menu buttons and option selects
        if (g.mz !== 0 && controls.length > 0) {
          if (g.mz !== lastNavDirY || now >= nextNavTimeY) {
            menuFocusIdx = (menuFocusIdx + (g.mz > 0 ? 1 : -1) + controls.length) % controls.length;
            applyMenuHighlight(controls);
            controls[menuFocusIdx]?.scrollIntoView({ block: 'nearest' });
            nextNavTimeY = now + (g.mz !== lastNavDirY ? 260 : 140);
          }
          lastNavDirY = g.mz;
        } else {
          lastNavDirY = 0;
          nextNavTimeY = 0;
        }

        // Left / Right: cycle <select> options
        if (g.mx !== 0) {
          if (g.mx !== lastNavDirX || now >= nextNavTimeX) {
            const focused = controls[menuFocusIdx];
            if (focused && focused.tagName === 'SELECT') {
              const sel = focused as HTMLSelectElement;
              if (sel.options.length > 0) {
                sel.selectedIndex = (sel.selectedIndex + (g.mx > 0 ? 1 : -1) + sel.options.length) % sel.options.length;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
              }
            }
            nextNavTimeX = now + (g.mx !== lastNavDirX ? 260 : 160);
          }
          lastNavDirX = g.mx;
        } else {
          lastNavDirX = 0;
          nextNavTimeX = 0;
        }

        // Start or A/Cross confirms / skips credits & prologue
        if (g.startPressed || g.jumpPressed) {
          sound.resumeIfNeeded();
          const specialScreenBtn =
            document.getElementById('press-enter-bg') ||
            document.getElementById('btn-skip-credits') ||
            document.getElementById('btn-skip-prologue');
          if (specialScreenBtn) {
            specialScreenBtn.click();
          } else {
            const focused = controls[menuFocusIdx];
            if (focused) {
              if (focused.tagName === 'SELECT') {
                const sel = focused as HTMLSelectElement;
                if (sel.options.length > 0) {
                  sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length;
                  sel.dispatchEvent(new Event('change', { bubbles: true }));
                }
              } else {
                focused.click();
              }
            }
          }
        } else if (g.specialPressed) {
          const backBtn =
            document.getElementById('opt-back') ||
            document.getElementById('btn-online-back') ||
            document.getElementById('btn-gfx-back') ||
            document.getElementById('btn-dev-back') ||
            document.getElementById('btn-continue-back') ||
            document.getElementById('btn-back-menu') ||
            document.getElementById('btn-scores-back') ||
            document.getElementById('btn-admin-back') ||
            document.getElementById('btn-admin-exit') ||
            document.getElementById('btn-skip-credits') ||
            document.getElementById('btn-menu');
          if (backBtn) {
            backBtn.click();
          } else if (document.getElementById('btn-skip-prologue')) {
            renderFighterSelectScreen();
          } else if (document.getElementById('menu-story')) {
            renderPressEnterScreen();
          }
        }
      }
    } else {
      lastOverlaySig = '';
      lastNavDirY = 0;
      lastNavDirX = 0;
    }
    requestAnimationFrame(pollMenuGamepad);
  };
  requestAnimationFrame(pollMenuGamepad);

  // Start intro music immediately (and unlock on first tap/click/key if browser blocks autoplay)
  sound.playIntroMusic();
  const unlockIntroAudio = () => {
    sound.unlockAllAudio();
    if (sound.introMode && !sound.isIntroPlaying()) {
      sound.playIntroMusic();
    }
    document.getElementById('tap-sound-hint')?.remove();
    if (sound.isIntroPlaying() || !sound.introMode) {
      window.removeEventListener('pointerdown', unlockIntroAudio);
      window.removeEventListener('touchstart', unlockIntroAudio);
      window.removeEventListener('click', unlockIntroAudio);
      window.removeEventListener('keydown', unlockIntroAudio);
    }
  };
  window.addEventListener('pointerdown', unlockIntroAudio);
  window.addEventListener('touchstart', unlockIntroAudio);
  window.addEventListener('click', unlockIntroAudio);
  window.addEventListener('keydown', unlockIntroAudio);

  // Run 4-second intro banner in parallel with preloading sprites + Supabase
  // Online lookups are capped at 8s (slow / stalled network just means offline mode)
  const onlineInit = persistence.initPlayer(getStoredPlayerName()).then(async () => {
    activeSession = await persistence.loadActiveSession();
    topScores = await persistence.fetchTopScores(6);
  });
  await Promise.all([
    renderVickeyIntro(),
    sprites.loadAll().catch((err) => console.warn('Sprite preload error', err)),
    Promise.race([onlineInit.catch(() => undefined), new Promise<void>((r) => window.setTimeout(r, 8000))]),
  ]);

  // 4-second animated violent & gore "INJURED DRAGONS" intro before Press Start
  await renderGoreTitleIntro();

  renderPressEnterScreen();
}

void boot();

// Dev-only test hook (stripped from production builds)
if (import.meta.env.DEV) (window as unknown as { __engine: unknown }).__engine = engine;
