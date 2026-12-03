const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const http = require('http');
const https = require('https');
const os = require('os');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const GITHUB_OWNER = 'vickeyshrestha';
const GITHUB_REPO = 'Multiple-Dragon';

// Maximize local GPU/CPU hardware utilization and controller support
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('enable-gamepad-extensions');
if (process.platform === 'darwin') {
  // Use native Metal backend on macOS without Linux/Windows-only zero-copy/OOP raster flags that can stall macOS
  app.commandLine.appendSwitch('use-angle', 'metal');
} else {
  app.commandLine.appendSwitch('enable-zero-copy');
  app.commandLine.appendSwitch('enable-features', 'CanvasOopRasterization');
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

let mainWindow = null;
let localServer = null;

function cleanStaleUpdaterCache() {
  try {
    const cacheRoots = [];
    if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
      cacheRoots.push(path.join(process.env.LOCALAPPDATA, 'clash-in-kathmandu-updater'));
    } else if (process.platform === 'darwin') {
      cacheRoots.push(path.join(app.getPath('home'), 'Library', 'Caches', 'clash-in-kathmandu-updater'));
    }
    for (const root of cacheRoots) {
      for (const dir of [path.join(root, 'pending'), root]) {
        if (!fs.existsSync(dir)) continue;
        for (const entry of fs.readdirSync(dir)) {
          const full = path.join(dir, entry);
          const stat = fs.statSync(full);
          // Remove old downloaded installer packages / temp files left from previous updates
          if (stat.isFile() && /\.(exe|dmg|zip|tmp|partial|blockmap)$/i.test(entry)) {
            fs.unlinkSync(full);
          }
        }
      }
    }
  } catch {
    // Non-fatal cleanup error
  }
}

function startStaticServer(distDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = (req.url || '/').split('?')[0];
      let relPath = decodeURIComponent(reqUrl);
      if (relPath === '/' || relPath === '') relPath = '/index.html';
      const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(distDir, safePath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      const stat = fs.statSync(filePath);
      const total = stat.size;
      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const range = req.headers.range;

      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', mime);

      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (match) {
          const start = match[1] ? parseInt(match[1], 10) : 0;
          const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
          if (start <= end && start < total) {
            res.writeHead(206, {
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Content-Length': end - start + 1,
            });
            fs.createReadStream(filePath, { start, end }).pipe(res);
            return;
          }
        }
      }

      res.writeHead(200, { 'Content-Length': total });
      fs.createReadStream(filePath).pipe(res);
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', payload);
  }
}

function isNewerVersion(latestRaw, currentRaw) {
  const clean = (v) => String(v || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const a = clean(latestRaw);
  const b = clean(currentRaw);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { 'User-Agent': 'ClashInKathmandu-Updater', Accept: 'application/vnd.github+json' } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fetchJson(res.headers.location).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.setTimeout(15000, () => req.destroy(new Error('Request timed out')));
  });
}

function selectReleaseAsset(assets) {
  if (!Array.isArray(assets)) return null;
  if (process.platform === 'win32') {
    return assets.find((a) => /\.exe$/i.test(a.name) && !/\.blockmap$/i.test(a.name)) || null;
  }
  if (process.platform === 'darwin') {
    const dmgs = assets.filter((a) => /\.dmg$/i.test(a.name));
    if (process.arch === 'arm64') {
      return (
        dmgs.find((a) => /(arm64|aarch64)/i.test(a.name)) ||
        dmgs.find((a) => !/(x64|x86_64|intel)/i.test(a.name)) ||
        dmgs[0] ||
        null
      );
    }
    return (
      dmgs.find((a) => /(x64|intel|x86_64)/i.test(a.name)) ||
      dmgs.find((a) => !/(arm64|aarch64)/i.test(a.name)) ||
      dmgs[0] ||
      null
    );
  }
  return null;
}

function downloadFileWithProgress(url, destPath, version) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'ClashInKathmandu-Updater' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        downloadFileWithProgress(res.headers.location, destPath, version).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`Download failed (HTTP ${res.statusCode})`));
        return;
      }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      let received = 0;
      let lastPct = -1;
      const out = fs.createWriteStream(destPath);
      res.on('data', (chunk) => {
        received += chunk.length;
        if (total > 0) {
          const pct = Math.min(100, Math.round((received / total) * 100));
          if (pct !== lastPct) {
            lastPct = pct;
            sendUpdateStatus({ status: 'downloading', version, percent: pct });
          }
        }
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(destPath)));
      out.on('error', (err) => {
        try { fs.unlinkSync(destPath); } catch {}
        reject(err);
      });
    });
    req.on('error', (err) => {
      try { fs.unlinkSync(destPath); } catch {}
      reject(err);
    });
    req.setTimeout(30000, () => req.destroy(new Error('Download timed out')));
  });
}

let cachedLatestRelease = null;
let updateInProgress = false;

async function checkLatestGitHubRelease(silent = false) {
  if (!silent) sendUpdateStatus({ status: 'checking' });
  try {
    const release = await fetchJson(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`);
    const latestVer = String(release.tag_name || '').replace(/^v/i, '').trim();
    const curVer = app.getVersion();
    const asset = selectReleaseAsset(release.assets);
    if (latestVer && isNewerVersion(latestVer, curVer) && asset && asset.browser_download_url) {
      cachedLatestRelease = { version: latestVer, asset };
      sendUpdateStatus({ status: 'available', version: latestVer });
      return cachedLatestRelease;
    }
    cachedLatestRelease = null;
    if (!silent) sendUpdateStatus({ status: 'up-to-date', version: curVer });
    return null;
  } catch (err) {
    if (!silent) {
      sendUpdateStatus({ status: 'error', message: err ? String(err.message || err) : 'Offline or check failed' });
    }
    return null;
  }
}

async function performInPlaceUpdate() {
  if (updateInProgress) return;
  updateInProgress = true;
  try {
    const releaseInfo = cachedLatestRelease || (await checkLatestGitHubRelease(false));
    if (!releaseInfo) {
      updateInProgress = false;
      return;
    }
    const { version, asset } = releaseInfo;
    sendUpdateStatus({ status: 'downloading', version, percent: 0 });
    const tmpDir = process.platform === 'darwin' ? '/tmp' : os.tmpdir();
    const destPath = path.join(tmpDir, asset.name);
    await downloadFileWithProgress(asset.browser_download_url, destPath, version);
    sendUpdateStatus({ status: 'installing', version, percent: 100 });

    if (process.platform === 'win32') {
      const installDir = path.dirname(process.execPath);
      const child = spawn(destPath, ['/S', `/D=${installDir}`], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      setTimeout(() => app.quit(), 350);
    } else if (process.platform === 'darwin') {
      // Resolve running .app bundle path dynamically from process.execPath
      let targetApp = path.resolve(process.execPath, '..', '..', '..');
      if (!targetApp.endsWith('.app')) {
        const idx = process.execPath.indexOf('.app/');
        if (idx !== -1) targetApp = process.execPath.slice(0, idx + 4);
      }
      const mountPoint = path.join('/tmp', `cik-update-mnt-${Date.now()}`);
      const script = [
        'sleep 1',
        `mkdir -p "${mountPoint}"`,
        `hdiutil attach -nobrowse -quiet -mountpoint "${mountPoint}" "${destPath}"`,
        `SRC_APP=$(find "${mountPoint}" -maxdepth 2 -name "*.app" -print -quit)`,
        'if [ -n "$SRC_APP" ]; then',
        `  rm -rf "${targetApp}"`,
        `  ditto "$SRC_APP" "${targetApp}"`,
        `  xattr -cr "${targetApp}" || true`,
        'fi',
        `hdiutil detach "${mountPoint}" -quiet || true`,
        `rmdir "${mountPoint}" 2>/dev/null || true`,
        `rm -f "${destPath}"`,
        `open -n "${targetApp}"`,
      ].join(' && ');
      const child = spawn('/bin/sh', ['-c', script], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      setTimeout(() => app.quit(), 350);
    }
  } catch (err) {
    updateInProgress = false;
    sendUpdateStatus({ status: 'error', message: err ? String(err.message || err) : 'Update installation failed' });
  }
}

async function createWindow() {
  Menu.setApplicationMenu(null);
  cleanStaleUpdaterCache();

  const distDir = path.join(__dirname, '..', 'dist');
  const { server, port } = await startStaticServer(distDir);
  localServer = server;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    fullscreen: true,
    simpleFullscreen: process.platform === 'darwin',
    autoHideMenuBar: true,
    backgroundColor: '#050408',
    show: false,
    title: 'Clash in Kathmandu — Injured Dragons',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.setFullScreen(true);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(true);
      }
    }, 150);
    if (app.isPackaged) {
      setTimeout(() => {
        void checkLatestGitHubRelease(true);
      }, 2500);
    }
  });

  mainWindow.on('enter-full-screen', () => {
    mainWindow.webContents.send('fullscreen-changed', true);
  });
  mainWindow.on('leave-full-screen', () => {
    // Keep native desktop app always in fullscreen
    if (!mainWindow.isDestroyed()) {
      mainWindow.setFullScreen(true);
    }
    mainWindow.webContents.send('fullscreen-changed', true);
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && (input.key === 'F11' || (input.key === 'Enter' && input.alt))) {
      event.preventDefault();
      if (!mainWindow.isDestroyed() && !mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(true);
      }
    }
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

ipcMain.handle('toggle-fullscreen', () => {
  if (!mainWindow) return true;
  mainWindow.setFullScreen(true);
  return true;
});

ipcMain.handle('is-fullscreen', () => {
  return mainWindow ? mainWindow.isFullScreen() : true;
});

ipcMain.handle('quit-app', () => {
  app.quit();
});

ipcMain.handle('check-for-updates', async () => {
  await checkLatestGitHubRelease(false);
});

ipcMain.handle('download-and-install-update', async () => {
  await performInPlaceUpdate();
});

ipcMain.handle('install-downloaded-update', async () => {
  await performInPlaceUpdate();
});

app.whenReady().then(async () => {
  await createWindow();
});

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
