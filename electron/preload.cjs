const { contextBridge, ipcRenderer } = require('electron');
let pkg = {};
try {
  pkg = require('../package.json');
} catch {
  // sandboxed preload: version falls back below
}

function appVersionFromMain() {
  try {
    return ipcRenderer.sendSync('app-version') || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

// ===== Settings persistence: mirror localStorage <-> userData/saved-settings.json =====
// Restores any saved key that is missing (e.g. a new page origin), before the game's scripts read their settings.
(function persistLocalStorage() {
  if (typeof location === 'undefined' || location.protocol !== 'http:') return; // skip the update splash page
  let store;
  try {
    store = window.localStorage;
  } catch {
    return;
  }
  try {
    const saved = ipcRenderer.sendSync('storage-load') || {};
    for (const k of Object.keys(saved)) {
      if (typeof saved[k] === 'string' && store.getItem(k) === null) store.setItem(k, saved[k]);
    }
  } catch {
    // ignore
  }
  const snapshot = () => {
    const out = {};
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k !== null) out[k] = store.getItem(k);
    }
    return out;
  };
  let last = '';
  const flush = (sync) => {
    try {
      const data = snapshot();
      const json = JSON.stringify(data);
      if (json === last) return;
      last = json;
      if (sync) ipcRenderer.sendSync('storage-save-sync', data);
      else ipcRenderer.send('storage-save', data);
    } catch {
      // ignore
    }
  };
  setInterval(() => flush(false), 1500);
  window.addEventListener('storage', () => flush(false));
  window.addEventListener('pagehide', () => flush(true));
  window.addEventListener('beforeunload', () => flush(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(false);
  });
})();

contextBridge.exposeInMainWorld('desktopApp', {
  isDesktop: true,
  platform: process.platform,
  arch: process.arch,
  version: pkg.version || appVersionFromMain(),
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('is-fullscreen'),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  downloadAndInstallUpdate: () => ipcRenderer.invoke('download-and-install-update'),
  installDownloadedUpdate: () => ipcRenderer.invoke('install-downloaded-update'),
  onUpdateStatus: (callback) => {
    ipcRenderer.on('update-status', (_event, payload) => callback(payload));
  },
  onFullscreenChanged: (callback) => {
    ipcRenderer.on('fullscreen-changed', (_event, isFs) => callback(Boolean(isFs)));
  },
});
