import './style.css';
// glTF textures as <img> (survive iPhone GPU resets; see gltfImages.ts). Lazy: GLTFLoader stays out of the startup chunk.
void import('./gltfImages');
import { preloadStageTextures } from './texturePreload';
import { prepareTitleFilm, runTitleFilm, TITLE_FILM_URL, type TitleFilm } from './titleFilm';
import { setLoadingHero } from './loadingScreen';
import { playVideoCutscene } from './videoCutscene';
import { SoundEngine } from './audio';
import { onGraphicsLowered } from './memoryGuard';
import { DEFAULT_PRESET, applyGraphicsPreset, isAppleMobile, isIPhone, getGraphicsSettings, MAX_FEATURE_LABELS, setMaxFeature, updateGraphicsSettings, type GraphicsPreset, type MaxFeatureKey } from './graphicsSettings';
import { CHARACTER_STORIES, CharacterStory } from './characterStories';
import pkg from '../package.json';
import { BeatEmUpEngine, PLAYER_MAX_HP } from './engine';
import { DeviceChoice, getConnectedGamepads, getNintendoFlip, setNintendoFlip, padHardwareName, pollGamepad } from './gamepad';
import { SpriteBank } from './sprites';
import { focusGraphicsPreview, mountGraphicsPreview, type PreviewFeature } from './graphicsPreview';
import { showNameEntry, type NameEntry } from './nameEntry';
import { touchPad, type TouchAction } from './touchPad';
import { GamePersistence, getStoredPlayerName } from './supabaseClient';
import { FighterId, HighScoreRow, SavedSession } from './types';
import { loadLocalStageSave, saveLocalStageProgress } from './stageSave';
import { isNewerVersion } from './version';
import { endingStories, stageChapter, type ChapterStage } from './chapterStory';
import { showGraphicNovel } from './graphicNovel';
import { NOVEL_BY_FIGHTER, NOVELS, type NovelHero, type NovelStory } from './prologueStory';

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

/** Character select prompts follow the input in use: controller glyphs (A / B / Y), keyboard keys (ENTER / ESC),
 * or big tappable FIGHT / BACK buttons on touch. */
type PromptInput = 'pad' | 'key' | 'touch';
function initialPromptInput(pc: boolean): PromptInput {
  try {
    if (Array.from(navigator.getGamepads?.() ?? []).some(Boolean)) return 'pad';
  } catch {
    // no gamepad API
  }
  return pc ? 'key' : 'touch';
}
function setPromptInput(mode: PromptInput): void {
  const el = document.getElementById('fs-prompts');
  if (el && el.dataset.input !== mode) el.dataset.input = mode;
}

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
type WebkitFsDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void; webkitFullscreenEnabled?: boolean };
type WebkitFsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

function fullscreenElementNow(): Element | null {
  return document.fullscreenElement ?? (document as WebkitFsDocument).webkitFullscreenElement ?? null;
}

/** Launched from the Home Screen icon (or an installed web app): no browser bars, so it already fills the screen. */
function isHomeScreenApp(): boolean {
  return (
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone Safari has no fullscreen for a page (only for a video, which is what YouTube uses); iPads and other browsers do. */
function canPageGoFullscreen(): boolean {
  const el = document.documentElement as WebkitFsElement;
  const enabled = document.fullscreenEnabled ?? (document as WebkitFsDocument).webkitFullscreenEnabled;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen) && enabled !== false;
}

function isFullscreenActive(): boolean {
  if (window.desktopApp?.isDesktop) return desktopFullscreenState;
  return Boolean(fullscreenElementNow()) || isHomeScreenApp();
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

/** iPhone Safari: the way to the whole screen is the Home Screen icon, so say how. */
function showHomeScreenHint(): void {
  if (document.getElementById('home-screen-hint')) return;
  const box = document.createElement('div');
  box.id = 'home-screen-hint';
  box.className = 'home-screen-hint';
  box.setAttribute('role', 'dialog');
  const STEP_IMG_H = [244, 411, 272, 305, 293]; // (the pictures are 440 wide: keeps their room before they load)
  const steps: [string, string][] = [
    ['TAP THE <b>PAGE MENU</b> BUTTON ON THE LEFT OF THE ADDRESS BAR, AT THE BOTTOM OF SAFARI.', 'TAP THE PAGE MENU BUTTON'],
    ['IN THE MENU, TAP <b>SHARE</b>.', 'TAP SHARE'],
    ['TAP <b>VIEW MORE</b> AT THE BOTTOM RIGHT TO SEE THE REST OF THE OPTIONS.', 'TAP VIEW MORE'],
    ['SCROLL DOWN AND TAP <b>ADD TO HOME SCREEN</b>.', 'TAP ADD TO HOME SCREEN'],
    ['LEAVE <b>OPEN AS WEB APP</b> ON AND TAP <b>ADD</b>. THEN OPEN <b>INJURED DRAGONS</b> FROM ITS NEW ICON ON YOUR HOME SCREEN.', 'TAP ADD'],
  ];
  // iPhones get the picture guide (the pictures load only when this opens); others get the short text
  const body = isIPhone()
    ? '<ol class="home-screen-hint-steps">' +
      steps.map(([text, alt], i) => `<li><div class="home-screen-hint-step"><span class="home-screen-hint-num">${i + 1}</span><span>${text}</span></div><img src="/guide/ios_step${i + 1}.webp" alt="${alt}" width="440" height="${STEP_IMG_H[i]}"></li>`).join('') +
      '</ol>'
    : '<p>1. TAP <b>SHARE</b> <span class="home-screen-hint-share">⬆</span> (OR <b>•••</b> THEN SHARE)<br>2. TAP <b>ADD TO HOME SCREEN</b><br>3. OPEN <b>INJURED DRAGONS</b> FROM THAT ICON</p>';
  box.innerHTML =
    '<div class="home-screen-hint-card">' +
    '<div class="home-screen-hint-title">PLAY FULLSCREEN</div>' +
    '<p>SAFARI ON IPHONE DOES NOT LET A GAME FILL THE SCREEN. ADD IT TO THE HOME SCREEN INSTEAD:</p>' +
    body +
    '<p class="home-screen-hint-note">IT OPENS WITH NO SAFARI BARS. ITS SAVES ARE SEPARATE FROM THE SAFARI ONES.</p>' +
    '<button type="button" class="arcade-btn secondary">GOT IT</button>' +
    '</div>';
  const close = (): void => box.remove();
  box.addEventListener('click', (e) => {
    if (e.target === box || (e.target as HTMLElement).tagName === 'BUTTON') close();
  });
  document.body.appendChild(box);
}

async function toggleFullscreen(): Promise<void> {
  if (window.desktopApp?.isDesktop || isHomeScreenApp()) {
    return;
  }
  if (!canPageGoFullscreen()) {
    showHomeScreenHint();
    return;
  }
  try {
    const doc = document as WebkitFsDocument;
    if (!fullscreenElementNow()) {
      const el = document.documentElement as WebkitFsElement;
      if (el.requestFullscreen) await el.requestFullscreen();
      else await el.webkitRequestFullscreen?.(); // iPads before iPadOS 16.4
    } else if (document.exitFullscreen) {
      await document.exitFullscreen();
    } else {
      await doc.webkitExitFullscreen?.();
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
  onStory: (story, hero, done) => {
    const tell = story === 'ending' ? showEndingStories : (h: FighterId, go: () => void) => showStageChapter(story, h, go);
    tell(hero, () => {
      overlay.innerHTML = '';
      done();
    });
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
  const store = (name: string) =>
    persistence.submitHighScore({
      player_name: name,
      score: stats.score,
      ko_count: stats.koCount,
      time_seconds: stats.timeSeconds,
      boss_defeated: stats.bossDefeated,
    });
  activeSession = null;
  if (victory) {
    // the page closed before the name was sealed: the run still counts, under the fighter's name
    const leaving = () => void store(getStoredPlayerName());
    window.addEventListener('pagehide', leaving, { once: true });
    renderNameEntry(
      stats,
      async (name) => {
        window.removeEventListener('pagehide', leaving);
        await store(name);
        topScores = await persistence.fetchTopScores(10);
        const rank = topScores.findIndex((r) => r.player_name === name && r.score === stats.score) + 1;
        return rank ? `RANK ${rank} IN THE HALL OF LEGENDS` : '';
      },
      () => renderEndScreen(true, stats)
    );
    return;
  }
  // the continue countdown already ran out: straight to the game-over screen, the score is saved meanwhile
  void store(getStoredPlayerName());
  renderEndScreen(victory, stats);
}

let nameEntry: NameEntry | null = null;
/** the winner signs the run (nameEntry.ts), over the last picture of the hero's own ending */
function renderNameEntry(stats: { score: number; koCount: number; timeSeconds: number }, onSeal: (name: string) => Promise<string>, onDone: () => void): void {
  clearPressEnterListener();
  sound.playEndingMusic();
  const hero = ({ saroj: 'saroj', kiran: 'kiran', striker: 'manoj', khukuri: 'abhas' } as Record<string, string>)[selectedFighter] ?? 'saroj';
  nameEntry = showNameEntry(
    overlay,
    {
      heroName: SELECT_ROSTER.find((r) => r.id === selectedFighter)?.tag ?? 'SAROJ',
      art: `/prologue/fin_${hero}_9.webp`,
      stats,
      touch: !isPcDevice() || 'ontouchstart' in window,
      blip: () => sound.playTypeBlip(),
      chime: () => sound.playSealHit(),
      onSeal,
    },
    onDone
  );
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

/** Title screen. With `film` it opens with the dragons flying in and appears out of the film's last picture. */
function renderPressEnterScreen(film?: HTMLVideoElement): void {
  clearPressEnterListener();
  overlay.innerHTML = `
    <div class="press-start-bg brawl-title" id="press-enter-bg">
      ${brawlBackdrop()}
      <div class="brawl-title-inner" id="press-enter-panel">
        <img class="brawl-logo" src="/title-logo.webp" alt="Injured Dragons" />
        <button id="btn-press-enter" class="brawl-press" type="button">PRESS START</button>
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

  const screen = document.getElementById('press-enter-bg') as HTMLElement;
  let running: TitleFilm | null = null;
  if (film) {
    running = runTitleFilm(screen, film, { songWaiting: !sound.muted && !sound.isIntroPlaying() });
    showLandscapeTip('film');
  }

  const proceed = (e?: Event) => {
    if (running?.press(e?.isTrusted ?? false)) return; // the film cannot be skipped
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
  // (a PUNCH that no other press follows is somebody pressing start)
  let startTimer = 0;
  const onTitlePunch = () => {
    pushMobileInput('punch');
    window.clearTimeout(startTimer);
    startTimer = window.setTimeout(proceed, 700);
  };
  const onTitleKick = () => {
    window.clearTimeout(startTimer);
    pushMobileInput('kick');
  };
  const atkBtn = document.getElementById('btn-atk');
  const kickBtn = document.getElementById('btn-kick');
  atkBtn?.addEventListener('pointerdown', onTitlePunch);
  kickBtn?.addEventListener('pointerdown', onTitleKick);
  pressStartPadCleanup = () => {
    window.clearTimeout(startTimer);
    atkBtn?.removeEventListener('pointerdown', onTitlePunch);
    kickBtn?.removeEventListener('pointerdown', onTitleKick);
  };

  pressEnterListener = (e: KeyboardEvent) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) proceed(e);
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
  screen.addEventListener('click', proceed);
}

/** the four fighters shown on the title and main menu (photo panels, comic style) */
const BRAWL_HEROES = [
  { id: 'saroj', name: 'SAROJ', portrait: '/portraits/saroj.jpg?v=3', color: '#ef4444' },
  { id: 'kiran', name: 'KIRAN', portrait: '/portraits/kiran.jpg', color: '#22c55e' },
  { id: 'striker', name: 'MANOJ', portrait: '/portraits/striker.jpg?v=3', color: '#3b82f6' },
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

type StageNo = 1 | 2 | 3 | 4 | 5;
/** the CONTINUE screens: each stage's own scenery (public/select/stage_N.webp), its name and one line about it */
const CONTINUE_STAGES: Array<{ st: StageNo; no: string; name: string; line: string }> = [
  { st: 1, no: 'STAGE 1-1', name: 'KATHMANDU', line: 'Dusk falls on the old city, and the streets are not safe.' },
  { st: 2, no: 'STAGE 2-1', name: 'POKHARA', line: 'Rain and neon on the Fewa lakeshore.' },
  { st: 3, no: 'STAGE 3-1', name: 'CIYA CAFE', line: 'Something is brewing behind the cafe doors.' },
  { st: 4, no: 'STAGE 4', name: 'CHITWAN', line: 'Jungle roads, wild beasts, and a river with teeth.' },
  { st: 5, no: 'FINAL STAGE', name: 'HIMALAYAS', line: 'Snow, silence, and the end of the road.' },
];
const stageArt = (st: StageNo) => `/select/stage_${st}.webp`;

/** Shown every time CONTINUE is chosen: the stages keep getting upgraded, so a fresh run is recommended. */
function renderContinueNoticeScreen(): void {
  clearPressEnterListener();
  overlay.innerHTML = `
    <div class="cs-screen">
      <div class="cs-art on" style="background-image:url('${stageArt(loadLocalStageSave().lastStage)}')"></div>
      <div class="cs-shade cs-shade-notice"></div>
      <div class="cs-notice">
        <div class="cs-kicker">BEFORE YOU CONTINUE</div>
        <h1 class="cs-name">THE FIGHT HAS CHANGED</h1>
        <p class="cs-line">Injured Dragons is updated regularly, and so are its stages: new enemies, bosses, effects and fixes keep landing in earlier stages too.</p>
        <p class="cs-line cs-gold">We always recommend starting from the beginning to see every upgrade.</p>
        <div class="cs-actions">
          <button id="cont-notice-ok" type="button" class="cs-btn cs-btn-go">CONTINUE</button>
          <button id="btn-continue-back" type="button" class="cs-btn">GO BACK</button>
        </div>
      </div>
    </div>
  `;
  const go = () => renderContinueStageScreen();
  document.getElementById('btn-continue-back')?.addEventListener('click', () => renderMainMenuScreen());
  document.getElementById('cont-notice-ok')?.addEventListener('click', go);
  pressEnterListener = (e: KeyboardEvent) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      // (a button reached with Tab does its own thing)
      ((document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.cs-btn') ?? document.getElementById('cont-notice-ok'))?.click();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      renderMainMenuScreen();
    }
  };
  window.addEventListener('keydown', pressEnterListener);
}

/** CONTINUE: pick any stage already reached (always from its main starting point; the jet / run & gun parts are never
 *  offered on their own). The highlighted stage fills the screen; choosing it goes on to the fighter select. */
function renderContinueStageScreen(focus?: StageNo): void {
  clearPressEnterListener();
  const save = loadLocalStageSave();
  const open = CONTINUE_STAGES.filter((s) => s.st <= save.unlockedStage);
  const touch = !isPcDevice();
  if (save.fighter && !focus) selectedFighter = save.fighter;

  overlay.innerHTML = `
    <div class="cs-screen">
      ${open.map((s) => `<div class="cs-art" data-art="${s.st}" style="background-image:url('${stageArt(s.st)}')"></div>`).join('')}
      <div class="cs-shade"></div>
      <div class="cs-top"><span>CONTINUE</span><i></i><span class="cs-top-sub">SELECT STAGE</span></div>
      <div class="cs-info" id="cs-info">
        <div class="cs-kicker"><span id="cs-no"></span><em id="cs-last">LAST PLAYED</em></div>
        <h1 id="cs-name" class="cs-name"></h1>
        <p id="cs-line" class="cs-line"></p>
      </div>
      <div class="cs-rail" data-nav-x>
        ${CONTINUE_STAGES.map((s, i) =>
          s.st <= save.unlockedStage
            ? `<button type="button" id="cs-stage-${s.st}" class="cs-card" data-stage="${s.st}" style="--i:${i};" aria-label="${s.no}: ${s.name}"><img src="${stageArt(s.st)}" alt="" /><span><small>${s.no}</small>${s.name}</span></button>`
            : `<div class="cs-card cs-locked" style="--i:${i};" aria-label="Locked stage"><span><small>${s.no}</small>LOCKED</span></div>`
        ).join('')}
      </div>
      <div class="cs-foot">
        <button id="btn-continue-back" type="button" class="cs-btn">BACK</button>
        <span class="cs-hint">${touch ? 'TAP A STAGE, TAP AGAIN TO CHOOSE IT' : '&#9668; &#9658; SELECT &nbsp;&nbsp; ENTER / A CONFIRM &nbsp;&nbsp; ESC / B BACK'}</span>
        <button id="cs-go" type="button" class="cs-btn cs-btn-go">CHOOSE FIGHTER</button>
      </div>
    </div>
  `;

  const cards = Array.from(overlay.querySelectorAll<HTMLButtonElement>('.cs-card[data-stage]'));
  const info = document.getElementById('cs-info');
  let sel = -1;
  const select = (i: number, quiet = false) => {
    i = (i + open.length) % open.length;
    if (i === sel) return;
    sel = i;
    const s = open[i];
    cards.forEach((c, k) => c.classList.toggle('sel', k === i));
    overlay.querySelectorAll<HTMLElement>('.cs-art').forEach((a) => a.classList.toggle('on', a.dataset.art === String(s.st)));
    document.getElementById('cs-no')!.textContent = s.no;
    document.getElementById('cs-name')!.textContent = s.name;
    document.getElementById('cs-line')!.textContent = s.line;
    document.getElementById('cs-last')!.style.display = s.st === save.lastStage ? '' : 'none';
    info?.classList.remove('in');
    void info?.offsetWidth; // restart the text's entrance
    info?.classList.add('in');
    if (!quiet) sound.playTypeBlip();
  };
  const choose = () => {
    sound.playGoChime();
    renderFighterSelectScreen(open[sel].st);
  };
  select(Math.max(0, open.findIndex((s) => s.st === (focus ?? save.lastStage))), true);
  cards[sel]?.setAttribute('data-gp-first', '');
  cards.forEach((c, i) => {
    if (!touch) c.addEventListener('mouseenter', () => select(i));
    if (!touch) c.addEventListener('focus', () => select(i));
    c.addEventListener('click', () => {
      if (touch && i !== sel) select(i);
      else {
        select(i, true);
        choose();
      }
    });
  });
  // a controller moves its own highlight (gp-selected): follow it when it moves
  let padAt = -1;
  const follow = new MutationObserver(() => {
    const k = cards.findIndex((c) => c.classList.contains('gp-selected'));
    if (k >= 0 && k !== padAt) select(k);
    padAt = k;
  });
  cards.forEach((c) => follow.observe(c, { attributes: true, attributeFilter: ['class'] }));
  pressStartPadCleanup = () => follow.disconnect();
  document.getElementById('cs-go')?.addEventListener('click', choose);
  document.getElementById('btn-continue-back')?.addEventListener('click', () => renderMainMenuScreen());
  pressEnterListener = (e: KeyboardEvent) => {
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
      e.preventDefault();
      select(sel + (e.code === 'ArrowRight' || e.code === 'ArrowDown' ? 1 : -1));
    } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ') {
      e.preventDefault();
      if (document.activeElement?.id === 'btn-continue-back') renderMainMenuScreen();
      else choose();
    } else if (e.code === 'Escape' || e.code === 'Backspace') {
      e.preventDefault();
      renderMainMenuScreen();
    }
  };
  window.addEventListener('keydown', pressEnterListener);
}

/** CONTINUE, after the fighter select: the story page before the stage, then the stage */
async function launchContinuedStage(st: StageNo): Promise<void> {
  clearPressEnterListener();
  await stageStory(st);
  overlay.innerHTML = '';
  sound.unlockAllAudio();
  if (st === 1) await loadStage1();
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
          <button id="dev-ending" class="arcade-btn" style="border-color:#c084fc;color:#c084fc;">ENDING STORY</button>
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
    clearPressEnterListener();
    await stageStory(stage, startInIcyCave ? null : shmup);
    overlay.innerHTML = '';
    sound.unlockAllAudio();
    if (stage === 1 && !shmup && !startInIcyCave) await loadStage1();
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

  document.getElementById('dev-ending')?.addEventListener('click', () => {
    showEndingStories(selectedFighter, () => {
      // (a try-out: nothing is stored)
      renderNameEntry({ score: 123450, koCount: 210, timeSeconds: 2715 }, async () => 'RANK 1 IN THE HALL OF LEGENDS', () => {
        sound.stopEndingMusic();
        sound.playIntroMusic();
        renderDevModeScreen();
      });
    });
  });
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
  `<div class="opt-card" style="--c:${border};background:rgba(15,23,42,0.88);border:1px solid ${border};border-radius:8px;padding:12px;margin-bottom:${mb}px;text-align:left;font-size:11px;display:flex;flex-direction:column;gap:8px;">${inner}</div>`;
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
        ? '<span style="color:#94a3b8;">NO CONTROLLER DETECTED (PRESS ANY BUTTON ON PAD &amp; REFRESH)</span><br><span style="color:#64748b;">SWITCH PRO IN CHROME: SWITCH THE PAD OFF AND ON (OR RESTART CHROME), KEEP THE GAME IN ONE TAB, THEN PRESS A BUTTON</span>'
        : pads
            .map(
              (gp) =>
                `<span style="color:${gp.brand === 'playstation' ? '#38bdf8' : gp.brand === 'nintendo' ? '#f87171' : '#4ade80'};margin-right:10px;">[${gp.index + 1}] ${escapeHtml(gp.name.toUpperCase())}</span>`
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
      (pads.some((gp) => gp.brand === 'nintendo') || getNintendoFlip()
        ? optCard(
            '#f87171',
            `<div style="${OPT_ROW}">
              <span style="color:#f87171;font-weight:700;">SWITCH PAD A/B + X/Y:</span>
              <select id="opt-nin-flip" style="${OPT_SELECT}">
                <option value="0" ${getNintendoFlip() ? '' : 'selected'}>AUTOMATIC</option>
                <option value="1" ${getNintendoFlip() ? 'selected' : ''}>SWAPPED (IF THEY FEEL REVERSED)</option>
              </select>
            </div>`,
            12
          )
        : '') +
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
    <div class="press-start-bg comic-options">
      ${brawlBackdrop(true)}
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

  document.getElementById('opt-nin-flip')?.addEventListener('change', (e) => setNintendoFlip((e.target as HTMLSelectElement).value === '1'));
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
  if (!sound.endingMode) sound.playEndingMusic(); // (after the name entry it is already playing)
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
/** a score row's fighter (the board stores the fighter's tag as the name) */
function scoreHero(name: string): { portrait: string; color: string } | null {
  const h = BRAWL_HEROES.find((x) => x.name === name.trim().toUpperCase());
  return h ? { portrait: h.portrait, color: h.color } : null;
}
const fmtScore = (n: number): string => Math.max(0, Math.round(n)).toLocaleString('en-US');
const fmtRunTime = (sec: number): string => {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * HIGH SCORES: the hall of fame on the menu's own backdrop. The top three stand on a podium as comic portrait panels
 * (gold in the middle and raised, silver and bronze either side) whose scores count up; places 4-10 slide in as
 * slanted bars like the menu's. Anyone who beat the game wears a crown.
 */
async function renderHighScoresScreen(): Promise<void> {
  clearPressEnterListener();
  // show the screen right away: on a slow network the fetch can take seconds (it used to look like a dead button)
  const visit = ++highScoresVisit;
  const back = () => {
    highScoresVisit++; // a late answer must not replace the menu
    renderMainMenuScreen();
  };
  const frame = (podium: string, list: string) => `
    <div class="press-start-bg brawl-menu hs-board">
      ${brawlBackdrop(true)}
      <div class="brawl-menu-head hs-head">
        <img class="brawl-menu-logo" src="/title-logo.webp" alt="Injured Dragons" />
        <div class="hs-titles">
          <div class="brawl-menu-title">HIGH SCORES</div>
          <div class="hs-sub">HALL OF FAME &middot; TOP PALACE &amp; LAKESIDE BRAWLERS</div>
        </div>
      </div>
      <div class="hs-body">
        <div class="hs-podium">${podium}</div>
        <div class="hs-list">${list}</div>
      </div>
      <div class="brawl-hints">
        <button id="btn-scores-back" type="button" class="hs-back"><span>&#9664; BACK</span></button>
        <span>${'ontouchstart' in window ? 'TAP BACK TO RETURN' : 'ESC / B BACK'}</span>
      </div>
    </div>`;
  const podiumCard = (place: 1 | 2 | 3, r: HighScoreRow | null) => {
    const hero = r ? scoreHero(r.player_name) : null;
    const medal = ['', 'gold', 'silver', 'bronze'][place];
    const label = ['', '1ST', '2ND', '3RD'][place];
    return `
      <div class="hs-card hs-${medal}" style="--d:${[0, 0.25, 0.1, 0.4][place]}s;${hero ? `--c:${hero.color};` : ''}">
        <div class="hs-rank"><span>${label}</span></div>
        ${r?.boss_defeated ? '<div class="hs-crown" title="Beat the game">&#9819;</div>' : ''}
        <div class="hs-photo">${
          hero ? `<img src="${hero.portrait}" alt="" />` : `<div class="hs-unknown">?</div>`
        }</div>
        <div class="hs-name">${r ? escapeHtml(r.player_name) : '???'}</div>
        <div class="hs-score" ${r ? `data-count="${r.score}"` : ''}>${r ? '0' : '------'}</div>
        <div class="hs-meta">${r ? `${r.ko_count} KO &middot; ${fmtRunTime(r.time_seconds)}${r.boss_defeated ? ' &middot; <b>CHAMPION</b>' : ''}` : 'BE THE FIRST LEGEND'}</div>
      </div>`;
  };
  const podiumOf = (rows: HighScoreRow[]) => [2, 1, 3].map((pl) => podiumCard(pl as 1 | 2 | 3, rows[pl - 1] ?? null)).join('');
  const listOf = (rows: HighScoreRow[]) =>
    rows
      .slice(3)
      .map((r, k) => {
        const hero = scoreHero(r.player_name);
        return `
        <div class="hs-row" style="--i:${k};${hero ? `--c:${hero.color};` : ''}">
          <span class="hs-row-rank">${k + 4}</span>
          <span class="hs-row-pic">${hero ? `<img src="${hero.portrait}" alt="" />` : ''}</span>
          <span class="hs-row-name">${escapeHtml(r.player_name)}${r.boss_defeated ? ' <i class="hs-mini-crown">&#9819;</i>' : ''}</span>
          <span class="hs-row-ko">${r.ko_count} KO</span>
          <span class="hs-row-time">${fmtRunTime(r.time_seconds)}</span>
          <span class="hs-row-score">${fmtScore(r.score)}</span>
        </div>`;
      })
      .join('');

  overlay.innerHTML = frame(
    [2, 1, 3].map((pl) => `<div class="hs-card hs-${['', 'gold', 'silver', 'bronze'][pl]} hs-loading" style="--d:0s;"><div class="hs-photo"></div><div class="hs-name">&nbsp;</div><div class="hs-score">LOADING</div></div>`).join(''),
    Array.from({ length: 4 }, (_, k) => `<div class="hs-row hs-loading" style="--i:${k};"><span></span></div>`).join('')
  );
  document.getElementById('btn-scores-back')?.addEventListener('click', back);
  pressEnterListener = (e: KeyboardEvent) => {
    if (e.code === 'Escape' || e.code === 'Backspace' || e.code === 'Enter' || e.code === 'KeyX') {
      e.preventDefault();
      back();
    }
  };
  window.addEventListener('keydown', pressEnterListener);

  topScores = await persistence.fetchTopScores(10);
  if (visit !== highScoresVisit) return;
  const board = overlay.querySelector('.hs-board');
  if (!board) return;
  const podiumEl = board.querySelector('.hs-podium');
  const listEl = board.querySelector('.hs-list');
  if (podiumEl) podiumEl.innerHTML = podiumOf(topScores);
  if (listEl) {
    listEl.innerHTML =
      topScores.length > 3
        ? listOf(topScores)
        : `<div class="hs-empty">${topScores.length === 0 ? 'NO SCORES YET. GO MAKE HISTORY!' : 'MORE SPOTS OPEN ON THE BOARD!'}</div>`;
  }
  // the podium scores roll up like an arcade counter
  const counters = Array.from(board.querySelectorAll<HTMLElement>('.hs-score[data-count]'));
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t0 = performance.now();
  const roll = (now: number) => {
    if (visit !== highScoresVisit) return;
    let busy = false;
    for (const el of counters) {
      const target = Number(el.dataset.count) || 0;
      const delay = Number(el.closest<HTMLElement>('.hs-card')?.style.getPropertyValue('--d').replace('s', '')) || 0;
      const k = still ? 1 : Math.min(1, Math.max(0, (now - t0 - (delay + 0.35) * 1000) / 1100));
      el.textContent = fmtScore(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) busy = true;
    }
    if (busy) requestAnimationFrame(roll);
  };
  requestAnimationFrame(roll);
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
 * `resume` = the stage picked on the CONTINUE screen: fight from there, and BACK returns to it.
 */
function renderFighterSelectScreen(resume?: StageNo): void {
  const goBack = () => (resume ? renderContinueStageScreen(resume) : renderMainMenuScreen());
  const resumeAt = CONTINUE_STAGES.find((s) => s.st === resume);
  clearPressEnterListener();
  const pc = isPcDevice();
  const continueBtn = activeSession && !resume
    ? `<button type="button" id="btn-continue" class="fs-prompt"><i class="fs-glyph fs-glyph-y">Y</i><i class="fs-key fs-key-click">CLICK</i>CONTINUE <small>${activeSession.score} PTS</small></button>`
    : '';
  if (!SELECT_ROSTER.some((r) => r.id === selectedFighter)) selectedFighter = 'saroj';

  overlay.innerHTML = `
    <div class="fs-screen">
      <div class="fs-stage">
        <video class="fs-film" src="${TITLE_FILM_URL}" muted loop autoplay playsinline preload="auto" aria-hidden="true"></video>
        <div class="fs-embers" aria-hidden="true">${Array.from({ length: 22 }, (_, i) => {
          const x = (i * 37 + 11) % 100;
          return `<i style="--x:${x}%;--s:${(0.35 + ((i * 7) % 5) * 0.12).toFixed(2)};--d:${(5 + ((i * 13) % 7) * 0.8).toFixed(1)}s;--dl:${(-((i * 29) % 90) / 10).toFixed(1)}s;--dx:${((i * 17) % 9) - 4}"></i>`;
        }).join('')}</div>
        <div class="fs-title">CHOOSE YOUR FIGHTER</div>
        <div class="fs-ring"><img id="fs-ring-img" src="" alt="" /><div class="fs-ring-shade"></div></div>
        <div class="fs-name">
          <div id="fs-name" class="fs-name-main"></div>
          <div id="fs-name-sub" class="fs-name-sub"></div>
        </div>
        <div class="fs-panel">
          ${resumeAt ? `<div class="fs-resume">${resumeAt.no} <br />${resumeAt.name}</div>` : ''}
          <div class="fs-panel-head">FIGHTER STATS</div>
          <div id="fs-stats" class="fs-stats"></div>
          <div class="fs-keys">${pc ? 'Z PUNCH &middot; X KICK &middot; C JUMP &middot; A SPECIAL' : 'TAP A FIGHTER &middot; TAP AGAIN TO FIGHT'}</div>
        </div>
        <div class="fs-prompts" id="fs-prompts" data-input="${initialPromptInput(pc)}">
          ${continueBtn}
          <button type="button" id="btn-start" class="fs-prompt"><i class="fs-glyph fs-glyph-a">A</i><i class="fs-key">ENTER</i><i class="fs-tap">&#9654;</i>FIGHT</button>
          <button type="button" id="btn-back-menu" class="fs-prompt"><i class="fs-glyph fs-glyph-b">B</i><i class="fs-key">ESC</i><i class="fs-tap">&#9664;</i>BACK</button>
        </div>
        <div class="fs-slots fighter-grid">
          ${SELECT_ROSTER.map(
            (r, i) =>
              `<button type="button" class="fs-slot" id="card-${r.id}" style="--i:${i};--c:${r.color};" aria-label="${r.name}"><img src="/portraits/${r.id}.jpg?v=3" alt="" /><span>${r.tag}</span></button>`
          ).join('')}
          <div class="fs-slot fs-slot-q" id="fs-slot-future" style="--i:4;" role="img" aria-label="Future fighter: coming soon"><b>?</b><span>SOON</span></div>
        </div>
      </div>
    </div>
  `;

  const ringImg = document.getElementById('fs-ring-img') as HTMLImageElement | null;
  const ring = overlay.querySelector<HTMLElement>('.fs-ring');

  /** the high scores list the fighter's name */
  const scoreName = () => SELECT_ROSTER.find((r) => r.id === selectedFighter)?.tag ?? 'SAROJ';

  // highlight a fighter in place (no re-render, so the board doesn't re-animate)
  const show = (id: FighterId, quiet = false) => {
    const r = SELECT_ROSTER.find((x) => x.id === id) ?? SELECT_ROSTER[0];
    const changed = selectedFighter !== r.id || !ringImg?.getAttribute('src');
    selectedFighter = r.id;
    const story = CHARACTER_STORIES[r.id];
    if (ringImg && changed) {
      ringImg.src = `/portraits/${r.id}.jpg?v=3`;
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
  // keyboard: arrows move along the roster, Enter fights, Esc goes back
  pressEnterListener = (e: KeyboardEvent) => {
    setPromptInput('key');
    const idx = SELECT_ROSTER.findIndex((r) => r.id === selectedFighter);
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
      e.preventDefault();
      show(SELECT_ROSTER[(idx + 1) % SELECT_ROSTER.length].id);
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
      e.preventDefault();
      show(SELECT_ROSTER[(idx - 1 + SELECT_ROSTER.length) % SELECT_ROSTER.length].id);
    } else if (e.code === 'Enter') {
      e.preventDefault();
      document.getElementById('btn-start')?.click();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      goBack();
    }
  };
  window.addEventListener('keydown', pressEnterListener);
  overlay.querySelector('.fs-screen')?.addEventListener('pointerdown', (e) => {
    setPromptInput((e as PointerEvent).pointerType === 'touch' ? 'touch' : 'key');
  });

  let starting = false;
  document.getElementById('btn-start')?.addEventListener('click', async () => {
    if (starting) return;
    starting = true;
    // the select screen's keys go now: its Esc (back to the main menu) must not reach into the game (Esc = pause)
    clearPressEnterListener();
    document.getElementById('btn-start')?.classList.add('go'); // instant feedback: the fight is on its way
    // the online profile is nice to have, never worth a wait: a slow / paused / blocked server used to leave this
    // screen frozen for seconds after A / ENTER / tap, so it looked like the fighter could not be picked
    await Promise.race([persistence.initPlayer(scoreName()).catch(() => null), new Promise((r) => setTimeout(r, 1200))]);
    if (resume) {
      await launchContinuedStage(resume);
      return;
    }
    const story = CHARACTER_STORIES[selectedFighter] ?? CHARACTER_STORIES.saroj;
    showCharacterPrologue(story, async () => {
      overlay.innerHTML = '';
      await loadStage1();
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
    if (!activeSession || starting) return;
    starting = true;
    clearPressEnterListener();
    sound.startMusic();
    await Promise.race([persistence.initPlayer(scoreName()).catch(() => null), new Promise((r) => setTimeout(r, 1200))]);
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
    goBack();
  });
}

/** After the graphic novel: a LOADING screen that holds until every Stage 1 asset is decoded, so the stage starts
 * without stutter. The game itself then opens with the plane landing in Kathmandu (engine: stageIntroCutscene). */
function loadStage1(): Promise<void> {
  const load = async () => {
    if (!sprites.loaded) await sprites.loadAll();
    await preloadStageTextures(1);
    await fetch('/audio/stage1_maryo.mp3').then((r) => r.arrayBuffer()).catch(() => undefined); // stage theme into the cache
  };
  setLoadingHero(selectedFighter);
  return playVideoCutscene([], { load, minLoadingSeconds: 1.6 });
}

/** The hero's opening story, told as a noir graphic novel. */
function showCharacterPrologue(story: CharacterStory, onDone: () => void): void {
  tellNovel(NOVELS[novelHero(story.id)], onDone);
}

const novelHero = (fighter: string): NovelHero => NOVEL_BY_FIGHTER[fighter] ?? 'saroj';

/** The page before a stage. */
function showStageChapter(stage: ChapterStage, fighter: FighterId, onDone: () => void): void {
  tellNovel(stageChapter(stage, novelHero(fighter)), onDone);
}

/** After the last boss: who the three thieves were, then the hero's own ending. */
function showEndingStories(fighter: FighterId, onDone: () => void): void {
  const [thieves, epilogue] = endingStories(novelHero(fighter));
  tellNovel(thieves, () => tellNovel(epilogue, onDone));
}

/** The story that belongs in front of a stage picked from a menu (Stage 1-1: the hero's prologue; the cave: none). */
function stageStory(stage: StageNo, air: false | '1-2' | '3-1' | '2-2' | null = false): Promise<void> {
  return new Promise((go) => {
    if (air === null) go();
    else if (air) showStageChapter(air === '3-1' ? '3-2' : air, selectedFighter, go);
    else if (stage === 1) showCharacterPrologue(CHARACTER_STORIES[selectedFighter], go);
    else showStageChapter(({ 2: '2-1', 3: '3-1', 4: '4', 5: '5' } as const)[stage], selectedFighter, go);
  });
}

function tellNovel(novel: NovelStory, onDone: () => void): void {
  sound.beginStory(); // no game music under the story; it stays off until the stage begins
  showGraphicNovel(overlay, novel, { context: () => sound.novelContext(), isMuted: () => sound.muted }, onDone);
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

  renderGameOverScreen(stats);
}

/** The run is lost (every continue ran out): a full-screen GAME OVER, then the game starts again from the very
 * beginning, "Vickey Entertainment presents". Enter / a tap skips once the title has landed. */
function renderGameOverScreen(stats: { score: number; koCount: number }): void {
  clearPressEnterListener();
  sound.stopMusic();
  const letters = 'GAME OVER'
    .split('')
    .map((ch, i) => (ch === ' ' ? '<span class="go-gap"></span>' : `<span style="animation-delay:${0.25 + i * 0.09}s">${ch}</span>`))
    .join('');
  overlay.innerHTML = `
    <div class="game-over-stage">
      <div class="go-title">${letters}</div>
      <div class="go-rule"></div>
      <div class="go-stats">FINAL SCORE <b>${stats.score}</b> &nbsp;·&nbsp; ENEMIES KO <b>${stats.koCount}</b></div>
      <div class="go-fade"></div>
    </div>`;
  let done = false;
  const timers: number[] = [];
  const finish = (): void => {
    if (done) return;
    done = true;
    timers.forEach((t) => clearTimeout(t));
    window.removeEventListener('keydown', onKey, true);
    overlay.removeEventListener('pointerdown', onTap);
    overlay.innerHTML = '';
    // the stopped run's last frame (CONTINUE? 0) must not show through the intro as it fades in
    const c2d = canvas.getContext('2d');
    if (c2d) {
      c2d.save();
      c2d.setTransform(1, 0, 0, 1, 0, 0);
      c2d.fillStyle = '#000';
      c2d.fillRect(0, 0, canvas.width, canvas.height);
      c2d.restore();
    }
    void restartFromVickeyIntro();
  };
  let canSkip = false;
  const onKey = (e: KeyboardEvent): void => {
    if (e.repeat || !canSkip || (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape')) return;
    e.preventDefault();
    e.stopPropagation();
    finish();
  };
  const onTap = (): void => {
    if (canSkip) finish();
  };
  window.addEventListener('keydown', onKey, true);
  overlay.addEventListener('pointerdown', onTap);
  timers.push(window.setTimeout(() => (canSkip = true), 1800));
  timers.push(window.setTimeout(() => overlay.querySelector('.game-over-stage')?.classList.add('go-out'), 5200));
  timers.push(window.setTimeout(finish, 6400));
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
let landscapeTipAtFilm = false;

/**
 * Phone browsers held upright: a 4-second tip, once per visit when the opening film starts and once when a run starts.
 * The page cannot rotate the phone or close other tabs itself, so it only suggests them (rotation still depends on the phone and browser).
 */
function showLandscapeTip(at: 'film' | 'run'): void {
  if ((at === 'film' ? landscapeTipAtFilm : landscapeTipShown) || isNativeWrapper() || !('ontouchstart' in window) || window.innerWidth >= window.innerHeight) return;
  if (at === 'film') landscapeTipAtFilm = true;
  else landscapeTipShown = true;
  document.querySelector('.landscape-tip')?.remove();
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

  /** every press goes to the game (a run, the pause menu) and to the page's menus */
  const send = (action: Exclude<TouchAction, 'start'>, pressed: boolean) => {
    engine.setVirtualInput(action, pressed);
    touchPad.set(action, pressed);
  };
  const clearDirs = () => {
    send('up', false);
    send('down', false);
    send('left', false);
    send('right', false);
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

    send('up', up);
    send('down', down);
    send('left', left);
    send('right', right);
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
    if (engine.isPlaying) engine.togglePause();
    else touchPad.set('start', true);
  });
  for (const up of ['pointerup', 'pointercancel', 'pointerleave']) pauseBtn?.addEventListener(up, () => touchPad.set('start', false));

  [
    { id: 'btn-atk', act: 'atk' as const },
    { id: 'btn-kick', act: 'kick' as const },
    { id: 'btn-jmp', act: 'jmp' as const },
    { id: 'btn-spc', act: 'spc' as const },
  ].forEach(({ id, act }) => {
    const el = document.getElementById(id);
    el?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      send(act, true);
      el.classList.add('pressed'); // lights up the see-through button (iOS does not apply :active reliably)
    });
    // releases matter for held actions (the Stage 3-1 charge beam)
    const release = () => {
      send(act, false);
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
  const film = prepareTitleFilm();
  await renderVickeyIntro();
  renderPressEnterScreen(film);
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
    if (engine.isPlaying && !landscapeTipShown && !engine.isStageLoading) showLandscapeTip('run');
  }, 200);
  setupNativeFullscreenRotate();
  applyGraphicsFilter(currentGraphicsFilter);
  void persistence.logVisitTelemetry();
  void checkLatestReleaseOnLaunch();

  // iPhones and iPads get the button too (in the menus): an iPad goes fullscreen, an iPhone is shown the Home Screen way.
  // Not when launched from the Home Screen icon: that already fills the screen.
  const appleTouch = isAppleMobile();
  if ((isPcDevice() || appleTouch) && !window.desktopApp?.isDesktop && !isHomeScreenApp()) {
    const shell = document.querySelector('.arcade-shell');
    if (shell && !document.getElementById('pc-fs-btn')) {
      const fsBtn = document.createElement('button');
      fsBtn.id = 'pc-fs-btn';
      fsBtn.className = appleTouch ? 'pc-fs-btn apple-touch' : 'pc-fs-btn';
      fsBtn.type = 'button';
      fsBtn.textContent = isFullscreenActive() ? '✕ EXIT FS' : '⛶ FULLSCREEN';
      fsBtn.addEventListener('click', () => {
        void toggleFullscreen();
      });
      shell.appendChild(fsBtn);
    }
  }

  document.addEventListener('fullscreenchange', () => syncFullscreenUi());
  document.addEventListener('webkitfullscreenchange', () => syncFullscreenUi());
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

  // the on-screen pad moves the same highlight; a finger on the menu itself puts it away again
  let touchNav = false;
  let menuSince = 0;
  overlay.addEventListener('pointerdown', () => {
    if (!touchNav) return;
    touchNav = false;
    getMenuControls().forEach((el) => el.classList.remove('gp-selected'));
  });

  const pollMenuGamepad = () => {
    let touch = touchPad.read(); // (always read: a press made in the game must not reach the next menu)
    if (overlay.innerHTML.trim() !== '') {
      const sig = `${overlay.childElementCount}:${overlay.querySelector('.arcade-title')?.textContent ?? ''}:${getMenuControls().map((c) => c.id).join(',')}`;
      const controls = getMenuControls();
      if (sig !== lastOverlaySig) {
        if (!lastOverlaySig || lastOverlaySig.endsWith(':')) menuSince = performance.now();
        lastOverlaySig = sig;
        menuFocusIdx = Math.max(0, controls.findIndex((c) => c.hasAttribute('data-gp-first')));
      }
      const pads = [pollGamepad(0), pollGamepad(1), pollGamepad(2), pollGamepad(3)];
      const activeIdx = pads.findIndex((p) => p.connected && p.anyActive);
      if (activeIdx >= 0) engine.menuLastPadIndex = activeIdx; // AUTO P1 starts on the pad that drove the menus
      if (nameEntry?.open) {
        nameEntry.pad(touch ?? pads.find((p) => p.connected && p.anyActive) ?? null, performance.now());
        requestAnimationFrame(pollMenuGamepad);
        return;
      }
      const fighterGrid = overlay.querySelector<HTMLElement>('.fighter-grid');
      // a menu that opens in the middle of a fight must not take the punches still being thrown
      if (engine.isPlaying || performance.now() - menuSince < 500) touch = null;
      if (touch && touch.punchPressed && document.getElementById('press-enter-bg')) touch = null; // the title counts its punches itself
      if (touch && !touchNav && !fighterGrid && (touch.mz || touch.mx || touch.confirmPressed)) {
        // first push after touching: start from the entry the menu already marks, or only show where it starts
        touchNav = true;
        const marked = controls.findIndex((c) => c.matches('.is-sel, .cs-card.sel'));
        if (marked >= 0) menuFocusIdx = marked;
        else if (!touch.confirmPressed) {
          lastNavDirY = touch.mz;
          lastNavDirX = touch.mx;
          nextNavTimeY = nextNavTimeX = performance.now() + 320;
        }
      }
      const g =
        touch ??
        pads.find((p) => p.connected && p.anyActive) ??
        pads.find((p) => p.connected) ??
        null;
      const fighterOrder: FighterId[] = ['saroj', 'kiran', 'striker', 'khukuri'];

      if (controls.length > 0 && (g || touchNav) && !fighterGrid) {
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
              if (nextIdx !== curIdx) document.getElementById(`card-${fighterOrder[nextIdx]}`)?.click();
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
              if (nextIdx !== curIdx) document.getElementById(`card-${fighterOrder[nextIdx]}`)?.click();
              nextNavTimeX = now + (g.mx !== lastNavDirX ? 260 : 160);
            }
            lastNavDirX = g.mx;
          } else {
            lastNavDirX = 0;
            nextNavTimeX = 0;
          }

          if (g.mx !== 0 || g.startPressed || g.confirmPressed || g.backPressed || g.kickPressed) setPromptInput('pad');
          // A / Cross or Start launches fight as selected character
          if (g.startPressed || g.confirmPressed) {
            sound.resumeIfNeeded();
            document.getElementById('btn-start')?.click();
          } else if (g.backPressed) {
            // B / Circle goes back
            document.getElementById('btn-back-menu')?.click();
          } else if (g.kickPressed) {
            document.getElementById('btn-continue')?.click(); // Y / Triangle: continue the saved run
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
            } else if (controls.length > 0 && overlay.querySelector('[data-nav-x]')) {
              // a row of cards: left / right moves along it
              menuFocusIdx = (menuFocusIdx + (g.mx > 0 ? 1 : -1) + controls.length) % controls.length;
              applyMenuHighlight(controls);
            }
            nextNavTimeX = now + (g.mx !== lastNavDirX ? 260 : 160);
          }
          lastNavDirX = g.mx;
        } else {
          lastNavDirX = 0;
          nextNavTimeX = 0;
        }

        // Start or A/Cross confirms / skips credits & prologue
        if (g.startPressed || g.confirmPressed) {
          sound.resumeIfNeeded();
          const specialScreenBtn =
            document.getElementById('press-enter-bg') ||
            document.getElementById('btn-skip-credits') ||
            document.getElementById('btn-novel-next'); // graphic novel: the next picture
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
        } else if (g.backPressed) {
          const backBtn =
            document.getElementById('opt-back') ||
            document.getElementById('btn-online-back') ||
            document.getElementById('btn-gfx-back') ||
            document.getElementById('btn-dev-back') ||
            document.getElementById('btn-continue-back') ||
            document.getElementById('btn-back-menu') ||
            document.getElementById('btn-scores-back') ||
            document.getElementById('btn-skip-credits') ||
            document.getElementById('btn-menu');
          if (backBtn) {
            backBtn.click();
          } else if (document.getElementById('btn-novel-next')) {
            document.getElementById('btn-novel-prev')?.click(); // graphic novel: a page back
          } else if (document.getElementById('menu-story')) {
            renderPressEnterScreen();
          }
        }
      } else {
        lastNavDirY = 0;
        lastNavDirX = 0;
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
    overlay.querySelector('.title-film-hint')?.remove();
    if (sound.isIntroPlaying() || !sound.introMode) {
      window.removeEventListener('pointerdown', unlockIntroAudio);
      window.removeEventListener('touchstart', unlockIntroAudio);
      window.removeEventListener('touchend', unlockIntroAudio);
      window.removeEventListener('click', unlockIntroAudio);
      window.removeEventListener('keydown', unlockIntroAudio);
    }
  };
  window.addEventListener('pointerdown', unlockIntroAudio);
  window.addEventListener('touchstart', unlockIntroAudio);
  window.addEventListener('touchend', unlockIntroAudio); // browsers allow sound when the finger lifts, not when it lands
  window.addEventListener('click', unlockIntroAudio);
  window.addEventListener('keydown', unlockIntroAudio);

  // Run 4-second intro banner in parallel with preloading sprites + Supabase
  // Online lookups are capped at 8s (slow / stalled network just means offline mode)
  const onlineInit = persistence.initPlayer(getStoredPlayerName()).then(async () => {
    activeSession = await persistence.loadActiveSession();
    topScores = await persistence.fetchTopScores(6);
  });
  const film = prepareTitleFilm(); // loads while the banner shows
  await Promise.all([
    renderVickeyIntro(),
    sprites.loadAll().catch((err) => console.warn('Sprite preload error', err)),
    Promise.race([onlineInit.catch(() => undefined), new Promise<void>((r) => window.setTimeout(r, 8000))]),
  ]);

  renderPressEnterScreen(film);
}

void boot();

// Dev-only test hook (stripped from production builds)
if (import.meta.env.DEV) (window as unknown as { __engine: unknown }).__engine = engine;
