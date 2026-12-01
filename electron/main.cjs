const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { autoUpdater } = require('electron-updater');

// Maximize local GPU/CPU hardware utilization and controller support
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('enable-features', 'CanvasOopRasterization');
app.commandLine.appendSwitch('enable-gamepad-extensions');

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

      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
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
    mainWindow.webContents.send('fullscreen-changed', false);
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const isMacFs = process.platform === 'darwin' && input.meta && input.control && input.key.toLowerCase() === 'f';
    if (input.type === 'keyDown' && (input.key === 'F11' || (input.key === 'Enter' && input.alt) || isMacFs)) {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

ipcMain.handle('toggle-fullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('is-fullscreen', () => {
  return mainWindow ? mainWindow.isFullScreen() : false;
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
