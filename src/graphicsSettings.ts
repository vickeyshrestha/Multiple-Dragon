/** HIGH is always the first-launch default; MAXIMUM is opt-in only (PC), behind a confirmation prompt. */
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
}

const STORAGE_KEY = 'nepal_arcade_graphics_v1';

const DEFAULT_SETTINGS: GraphicsSettings = {
  maxFeatures: { ...DEFAULT_MAX_FEATURES },
  preset: 'HIGH',
  bloomAndLighting: true,
  shadowQuality: 'REALISTIC',
  weatherAndShaders: 'HIGH',
  resolutionScale: 'NATIVE',
};

function loadSettings(): GraphicsSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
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
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let currentSettings: GraphicsSettings = loadSettings();
// Mobile (browser or installed APK): first launch is explicitly locked to HIGH, never MAXIMUM
try {
  const isMobile =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
  if (isMobile && !localStorage.getItem(STORAGE_KEY)) {
    currentSettings = { ...DEFAULT_SETTINGS, preset: 'HIGH' };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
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
    currentSettings = {
      maxFeatures: currentSettings.maxFeatures,
      preset: 'LOW',
      bloomAndLighting: false,
      shadowQuality: 'SIMPLE',
      weatherAndShaders: 'LOW',
      resolutionScale: 'PERFORMANCE',
    };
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

export function onGraphicsSettingsChange(cb: (s: GraphicsSettings) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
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
export function webglPixelRatio(): number {
  if (getGraphicsSettings().resolutionScale === 'PERFORMANCE' || isTouchDevice()) return 1;
  return Math.min(window.devicePixelRatio || 1, 1.5);
}
