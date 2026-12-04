/** HIGH is always the first-launch default; MAXIMUM is opt-in only (PC), behind a confirmation prompt. */
export type GraphicsPreset = 'LOW' | 'HIGH' | 'MAXIMUM';
export type ShadowQuality = 'REALISTIC' | 'SIMPLE';
export type WeatherShaderQuality = 'HIGH' | 'LOW';
export type ResolutionScaleMode = 'NATIVE' | 'PERFORMANCE';

export interface GraphicsSettings {
  preset: GraphicsPreset;
  bloomAndLighting: boolean;
  shadowQuality: ShadowQuality;
  weatherAndShaders: WeatherShaderQuality;
  resolutionScale: ResolutionScaleMode;
}

const STORAGE_KEY = 'nepal_arcade_graphics_v1';

const DEFAULT_SETTINGS: GraphicsSettings = {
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
    return {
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

export function applyGraphicsPreset(preset: GraphicsPreset): GraphicsSettings {
  if (preset === 'MAXIMUM') {
    // MAXIMUM = HIGH sub-settings + the advanced MAXIMUM-only render features
    currentSettings = { ...DEFAULT_SETTINGS, preset: 'MAXIMUM' };
  } else if (preset === 'LOW') {
    currentSettings = {
      preset: 'LOW',
      bloomAndLighting: false,
      shadowQuality: 'SIMPLE',
      weatherAndShaders: 'LOW',
      resolutionScale: 'PERFORMANCE',
    };
  } else {
    currentSettings = { ...DEFAULT_SETTINGS };
  }
  saveSettings();
  return currentSettings;
}

export function updateGraphicsSettings(patch: Partial<Omit<GraphicsSettings, 'preset'>>): GraphicsSettings {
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
