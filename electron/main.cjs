const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { autoUpdater } = require('electron-updater');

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

function setupAutoUpdater() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ status: 'checking' });
  });
  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({ status: 'available', version: info.version });
  });
  autoUpdater.on('update-not-available', (info) => {
    cleanStaleUpdaterCache();
    sendUpdateStatus({ status: 'up-to-date', version: info.version });
  });
  autoUpdater.on('download-progress', (prog) => {
    sendUpdateStatus({ status: 'downloading', percent: Math.round(prog.percent || 0) });
  });
  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({ status: 'downloaded', version: info.version });
  });
  autoUpdater.on('error', (err) => {
    sendUpdateStatus({ status: 'error', message: err ? String(err.message || err) : 'Update check failed' });
  });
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
        autoUpdater.checkForUpdates().catch(() => {});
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
  if (!app.isPackaged) {
    sendUpdateStatus({ status: 'up-to-date', version: app.getVersion() });
    return;
  }
  await autoUpdater.checkForUpdates();
});

ipcMain.handle('download-and-install-update', async () => {
  if (!app.isPackaged) return;
  cleanStaleUpdaterCache();
  await autoUpdater.downloadUpdate();
  // Clean old files and replace in-place cleanly via NSIS silent/interactive update
  autoUpdater.quitAndInstall(false, true);
});

ipcMain.handle('install-downloaded-update', () => {
  if (!app.isPackaged) return;
  autoUpdater.quitAndInstall(false, true);
});

app.whenReady().then(async () => {
  setupAutoUpdater();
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
