/** First launch: MAXIMUM, except on iPhones, which start on HIGH (see DEFAULT_PRESET). All three are in Options. */
export type GraphicsPreset = 'LOW' | 'HIGH' | 'MAXIMUM';
export type ShadowQuality = 'REALISTIC' | 'SIMPLE';
export type WeatherShaderQuality = 'HIGH' | 'LOW';
export type ResolutionScaleMode = 'NATIVE' | 'PERFORMANCE';

/** Individually toggleable MAXIMUM-tier features (only take effect while preset === 'MAXIMUM'). */
export interface MaxFeatureFlags {
  asphaltSheen: boolean;
  softShadows: boolean;
  globalIllumination: boolean;
  tessellation: boolean;
  cloudShadows: boolean;
}
export type MaxFeatureKey = keyof MaxFeatureFlags;

export const MAX_FEATURE_LABELS: Array<{ key: MaxFeatureKey; label: string }> = [
  { key: 'asphaltSheen', label: 'SPECULAR ASPHALT SHEEN' },
  { key: 'softShadows', label: 'SOFT LONG SHADOWS' },
  { key: 'globalIllumination', label: 'GLOBAL ILLUMINATION' },
  { key: 'tessellation', label: 'TESSELLATION' },
  { key: 'cloudShadows', label: 'CLOUD SHADOWS' },
];

const DEFAULT_MAX_FEATURES: MaxFeatureFlags = {
  asphaltSheen: true,
  softShadows: true,
  globalIllumination: true,
  tessellation: true,
  cloudShadows: true,
};

export interface GraphicsSettings {
  maxFeatures: MaxFeatureFlags;
  preset: GraphicsPreset;
  bloomAndLighting: boolean;
  shadowQuality: ShadowQuality;
  weatherAndShaders: WeatherShaderQuality;
  resolutionScale: ResolutionScaleMode;
  /** iPhones: the 3D layers never go above this (1, 0.85, 0.7), lowered after a crash; picking a preset resets it */
  maxScale: number;
}

const STORAGE_KEY = 'nepal_arcade_graphics_v1';

/** the HIGH preset's settings (MAXIMUM = these + the MAXIMUM-only features) */
const DEFAULT_SETTINGS: GraphicsSettings = {
  maxFeatures: { ...DEFAULT_MAX_FEATURES },
  preset: 'HIGH',
  bloomAndLighting: true,
  shadowQuality: 'REALISTIC',
  weatherAndShaders: 'HIGH',
  resolutionScale: 'NATIVE',
  maxScale: 1,
};

/** the LOW preset's settings */
const LOW_SETTINGS: GraphicsSettings = {
  maxFeatures: { ...DEFAULT_MAX_FEATURES },
  preset: 'LOW',
  bloomAndLighting: false,
  shadowQuality: 'SIMPLE',
  weatherAndShaders: 'LOW',
  resolutionScale: 'PERFORMANCE',
  maxScale: 1,
};

/** every iPhone browser is WebKit underneath: on MAXIMUM it runs out of GPU memory and resets (black models, missing
 *  heroes, silent music), so iPhones start on HIGH, watched over by memoryGuard.ts */
export const DEFAULT_PRESET: GraphicsPreset = isIPhone() ? 'HIGH' : 'MAXIMUM';

function firstLaunch(): GraphicsSettings {
  return { ...DEFAULT_SETTINGS, preset: DEFAULT_PRESET };
}

function loadSettings(): GraphicsSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return firstLaunch();
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    const mf = (parsed.maxFeatures ?? {}) as Partial<MaxFeatureFlags>;
    const maxFeatures = { ...DEFAULT_MAX_FEATURES };
    for (const k of Object.keys(DEFAULT_MAX_FEATURES) as MaxFeatureKey[]) {
      if (typeof mf[k] === 'boolean') maxFeatures[k] = mf[k] as boolean;
    }
    return {
      maxFeatures,
      preset: parsed.preset === 'LOW' ? 'LOW' : parsed.preset === 'MAXIMUM' ? 'MAXIMUM' : 'HIGH',
      bloomAndLighting: typeof parsed.bloomAndLighting === 'boolean' ? parsed.bloomAndLighting : true,
      shadowQuality: parsed.shadowQuality === 'SIMPLE' ? 'SIMPLE' : 'REALISTIC',
      weatherAndShaders: parsed.weatherAndShaders === 'LOW' ? 'LOW' : 'HIGH',
      resolutionScale: parsed.resolutionScale === 'PERFORMANCE' ? 'PERFORMANCE' : 'NATIVE',
      maxScale: parsed.maxScale === 0.85 || parsed.maxScale === 0.7 ? parsed.maxScale : 1,
    };
  } catch {
    return firstLaunch();
  }
}

let currentSettings: GraphicsSettings = loadSettings();
// First launch (no saved settings) starts on MAXIMUM. Saved settings from before MAXIMUM became the default were
// written as HIGH automatically (HIGH was the default), so they move up to MAXIMUM once; LOW and later choices stay.
const MAX_DEFAULT_KEY = 'nepal_arcade_graphics_max_default_v1';
try {
  if (!localStorage.getItem(MAX_DEFAULT_KEY)) {
    localStorage.setItem(MAX_DEFAULT_KEY, '1');
    if (currentSettings.preset === 'HIGH' && !isIPhone()) {
      currentSettings = { ...DEFAULT_SETTINGS, maxFeatures: currentSettings.maxFeatures, preset: 'MAXIMUM' };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
    }
  }
} catch {
  // ignore storage errors
}
// iPhones that still have an old default (first MAXIMUM, then LOW) move to HIGH once; whatever is picked after that
// stays, and so does a MAXIMUM picked by hand since LOW was the default.
const IPHONE_LOW_KEY = 'nepal_arcade_graphics_iphone_low_v1';
const IPHONE_HIGH_KEY = 'nepal_arcade_graphics_iphone_high_v1';
try {
  if (isIPhone() && !localStorage.getItem(IPHONE_HIGH_KEY)) {
    localStorage.setItem(IPHONE_HIGH_KEY, '1');
    if (currentSettings.preset === 'LOW' || !localStorage.getItem(IPHONE_LOW_KEY)) {
      currentSettings = { ...DEFAULT_SETTINGS, maxFeatures: currentSettings.maxFeatures };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
    }
  }
} catch {
  // ignore storage errors
}
// Until v1.2.90 the sprites alone could fill an iPhone's memory (picturePool.ts), and each of those crashes turned the
// graphics down a step for good. That was not the phone's fault: whoever was lowered gets the full look back, once.
const IPHONE_FORGIVEN_KEY = 'nepal_arcade_graphics_iphone_forgiven_v1';
try {
  if (isIPhone() && !localStorage.getItem(IPHONE_FORGIVEN_KEY)) {
    localStorage.setItem(IPHONE_FORGIVEN_KEY, '1');
    localStorage.removeItem('nepal_arcade_run_open_v1'); // (the note of an old crash: memoryGuard.ts)
    if (currentSettings.maxScale < 1) {
      currentSettings = { ...DEFAULT_SETTINGS, maxFeatures: currentSettings.maxFeatures };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
    }
  }
} catch {
  // ignore storage errors
}
const listeners = new Set<(s: GraphicsSettings) => void>();

function saveSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
  } catch {
    // Ignore storage quota / private mode errors
  }
  for (const cb of listeners) {
    cb(currentSettings);
  }
}

export function getGraphicsSettings(): GraphicsSettings {
  return currentSettings;
}

/** True only when the user explicitly confirmed the MAXIMUM tier. */
export function isMaximumGraphics(): boolean {
  return currentSettings.preset === 'MAXIMUM';
}

/** A MAXIMUM feature is active only while MAXIMUM is selected AND its individual toggle is ON. */
export function isMaxFeatureOn(key: MaxFeatureKey): boolean {
  return currentSettings.preset === 'MAXIMUM' && currentSettings.maxFeatures[key];
}

export function setMaxFeature(key: MaxFeatureKey, on: boolean): GraphicsSettings {
  currentSettings = { ...currentSettings, maxFeatures: { ...currentSettings.maxFeatures, [key]: on } };
  saveSettings();
  return currentSettings;
}

export function applyGraphicsPreset(preset: GraphicsPreset): GraphicsSettings {
  if (preset === 'MAXIMUM') {
    // MAXIMUM = HIGH sub-settings + the advanced MAXIMUM-only render features
    currentSettings = { ...DEFAULT_SETTINGS, maxFeatures: currentSettings.maxFeatures, preset: 'MAXIMUM' };
  } else if (preset === 'LOW') {
    currentSettings = { ...LOW_SETTINGS, maxFeatures: currentSettings.maxFeatures };
  } else {
    currentSettings = { ...DEFAULT_SETTINGS, maxFeatures: currentSettings.maxFeatures };
  }
  saveSettings();
  return currentSettings;
}

export function updateGraphicsSettings(patch: Partial<Omit<GraphicsSettings, 'preset' | 'maxFeatures'>>): GraphicsSettings {
  const next: GraphicsSettings = {
    ...currentSettings,
    ...patch,
  };
  const allLow =
    !next.bloomAndLighting &&
    next.shadowQuality === 'SIMPLE' &&
    next.weatherAndShaders === 'LOW' &&
    next.resolutionScale === 'PERFORMANCE';
  next.preset = allLow ? 'LOW' : currentSettings.preset === 'MAXIMUM' ? 'MAXIMUM' : 'HIGH';
  currentSettings = next;
  saveSettings();
  return currentSettings;
}

/** After a crash on an iPhone: one step lighter, remembered. The real shadows go last. False = nothing left to lower. */
export function stepDownGraphics(): boolean {
  const s = currentSettings;
  if (s.preset === 'MAXIMUM') currentSettings = { ...s, preset: 'HIGH' };
  else if (s.maxScale > 0.85) currentSettings = { ...s, maxScale: 0.85 };
  else if (s.maxScale > 0.7) currentSettings = { ...s, maxScale: 0.7, bloomAndLighting: false, weatherAndShaders: 'LOW', resolutionScale: 'PERFORMANCE' };
  else if (s.shadowQuality === 'REALISTIC') currentSettings = { ...s, shadowQuality: 'SIMPLE', preset: 'LOW' };
  else return false;
  saveSettings();
  return true;
}

export function onGraphicsSettingsChange(cb: (s: GraphicsSettings) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Full-detail 3D models only in the installed builds (Windows / Mac desktop app, Android APK); every browser build
 * (the website on a PC, phone or tablet) streams the lite models, which download and decode much faster.
 */
export function useFullModels(): boolean {
  try {
    const w = window as unknown as {
      desktopApp?: { isDesktop?: boolean };
      __TAURI__?: unknown;
      __TAURI_INTERNALS__?: unknown;
      Capacitor?: { isNativePlatform?: () => boolean; platform?: string };
    };
    if (w.desktopApp?.isDesktop || w.__TAURI__ || w.__TAURI_INTERNALS__) return true;
    const cap = w.Capacitor;
    if (cap) return typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : !!cap.platform && cap.platform !== 'web';
  } catch {
    /* not in a browser */
  }
  return false;
}

/** Phones / tablets (coarse pointer or mobile UA). */
export function isTouchDevice(): boolean {
  try {
    return window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

/**
 * Pixel ratio for the Three.js layers. They are composited into the 1x game canvas, so on touch devices anything
 * above 1x is pure GPU cost (slower frames = laggy-feeling controls); desktops keep up to 1.5x supersampling.
 */
let layerScale = 1;
/** dynamic resolution of the 3D layers (memoryGuard.ts) */
export function setLayerScale(k: number): void {
  layerScale = k;
}
let restful = false;
/** a device that cannot hold 60 fps even with small layers: the 3D trees are drawn in every second frame (memoryGuard.ts) */
export function setRestfulTrees(on: boolean): void {
  restful = on;
}
export const restfulTrees = (): boolean => restful;
export function webglPixelRatio(): number {
  return fullPixelRatio() * layerScale;
}
/** the same without the dynamic part: for pictures that are painted once and kept */
export function fullPixelRatio(): number {
  if (getGraphicsSettings().resolutionScale === 'PERFORMANCE' || isTouchDevice()) return 1;
  return Math.min(window.devicePixelRatio || 1, 1.5);
}

/** iPhone / iPad (iPadOS reports a Mac with touch). Safari there kills the GPU process, or the whole tab, when the
 *  page holds too much GPU memory, so the full-screen 3D layers skip multisampling (~30 MB each at 1280x720). */
export function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** An iPhone, in any browser (asking for the desktop site makes it report a Mac: the small touch screen gives it away). */
export function isIPhone(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (/iPhone|iPod/i.test(navigator.userAgent)) return true;
  return isAppleMobile() && !/iPad/i.test(navigator.userAgent) && typeof screen !== 'undefined' && screen.width > 0 && Math.min(screen.width, screen.height) < 500;
}
