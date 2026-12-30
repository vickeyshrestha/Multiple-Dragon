const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const http = require('http');
const https = require('https');
const os = require('os');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// The game was renamed "Clash in Kathmandu" -> "Injured Dragons". Electron keys its data folder on the product
// name, so keep using the original folder: saved settings, Continue progress and high scores survive the rename.
app.setPath('userData', path.join(app.getPath('appData'), 'Clash in Kathmandu'));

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
  '.m4a': 'audio/mp4',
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

    // Fixed port = fixed page origin, so localStorage (graphics settings, saves, name) survives every relaunch.
    // If the port is taken, fall back to a random one (the userData mirror below still restores settings).
    let triedFallback = false;
    server.on('error', (err) => {
      if (!triedFallback && err && err.code === 'EADDRINUSE') {
        triedFallback = true;
        server.listen(0, '127.0.0.1');
      }
    });
    server.on('listening', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
    server.listen(FIXED_LOCAL_PORT, '127.0.0.1');
  });
}

// ===== Persistent settings mirror: every localStorage key is also kept in userData/saved-settings.json =====
const FIXED_LOCAL_PORT = 47817;
function savedSettingsPath() {
  return path.join(app.getPath('userData'), 'saved-settings.json');
}
ipcMain.on('storage-load', (event) => {
  try {
    const data = JSON.parse(fs.readFileSync(savedSettingsPath(), 'utf8'));
    event.returnValue = data && typeof data === 'object' ? data : {};
  } catch {
    event.returnValue = {};
  }
});
function writeSavedSettings(data) {
  try {
    if (!data || typeof data !== 'object') return;
    const file = savedSettingsPath();
    const tmp = `${file}.tmp`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  } catch {
    // Non-fatal: settings still live in localStorage
  }
}
ipcMain.on('storage-save', (_event, data) => writeSavedSettings(data));
ipcMain.on('app-version', (event) => {
  event.returnValue = app.getVersion();
});
ipcMain.on('storage-save-sync', (event, data) => {
  writeSavedSettings(data);
  event.returnValue = true;
});

// ===== Always fullscreen (macOS uses simple fullscreen: no Space animation, no menu bar) =====
function isWindowFullScreen(win) {
  if (!win || win.isDestroyed()) return true;
  return process.platform === 'darwin' ? win.isSimpleFullScreen() || win.isFullScreen() : win.isFullScreen();
}
/** Set once the app is exiting: the keep-fullscreen handlers must not fight the window closing. */
let quitting = false;

/**
 * Exit for real on every desktop OS. app.quit() can be vetoed (a window re-entering fullscreen while it closes,
 * a page unload handler), which left the game running on Exit and the old version alive during an update.
 */
function hardQuit() {
  if (quitting) return;
  quitting = true;
  try {
    if (localServer) localServer.close();
  } catch {
    // ignore
  }
  for (const w of BrowserWindow.getAllWindows()) {
    try {
      w.removeAllListeners();
      w.destroy();
    } catch {
      // already gone
    }
  }
  app.exit(0);
}

function forceFullScreen(win) {
  if (quitting || !win || win.isDestroyed()) return;
  if (process.platform === 'darwin') {
    if (!win.isSimpleFullScreen()) win.setSimpleFullScreen(true);
  } else if (!win.isFullScreen()) {
    win.setFullScreen(true);
  }
}

let splashActive = false;

/** Title art ("PRESS START" dragons + logo) from the bundled game, inlined so the splash never touches disk again. */
function titleArtDataUrl(file) {
  try {
    const p = path.join(__dirname, '..', 'dist', file);
    const mime = /\.webp$/i.test(file) ? 'image/webp' : /\.png$/i.test(file) ? 'image/png' : 'image/jpeg';
    return `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
  } catch {
    return '';
  }
}

function buildSplashHtml() {
  const bg = titleArtDataUrl('title-bg.jpg');
  const logo = titleArtDataUrl('title-logo.webp');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{margin:0;height:100%;background:#050408;color:#e2e8f0;font-family:'Courier New',monospace;overflow:hidden;}
.bg{position:fixed;inset:0;background:#050408 ${bg ? `url('${bg}') center / cover no-repeat` : ''};filter:brightness(.8);}
.w{position:relative;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;}
.logo{width:min(380px,48vh);filter:drop-shadow(0 0 24px rgba(220,38,38,.45));}
h1{color:#facc15;font-size:26px;letter-spacing:3px;margin:0;text-shadow:0 0 12px rgba(250,204,21,.45);}
.panel{background:rgba(5,4,8,.72);border:2px solid rgba(220,38,38,.7);border-radius:10px;padding:14px 22px;display:flex;flex-direction:column;align-items:center;gap:12px;}
#s{font-size:16px;font-weight:bold;letter-spacing:1px;text-shadow:0 2px 4px #000;}
.b{width:420px;max-width:80vw;height:16px;border:2px solid #38bdf8;border-radius:6px;overflow:hidden;background:#1e293b;}
#f{width:0%;height:100%;background:linear-gradient(90deg,#0284c7,#38bdf8,#4ade80);transition:width .15s;}
</style></head><body><div class="bg"></div><div class="w">${logo ? `<img class="logo" src="${logo}">` : '<h1>INJURED DRAGONS</h1>'}
<div class="panel"><div id="s">CHECKING FOR UPDATES...</div><div class="b"><div id="f"></div></div></div></div>
<script>window.__setStatus=function(t,p){document.getElementById('s').textContent=t;if(p!==null&&p!==undefined)document.getElementById('f').style.width=p+'%';};</script>
</body></html>`;
}

/**
 * Windows: the old game has to exit so the silent installer can replace its files, and the silent install takes a
 * while with nothing of its own on screen. This standalone splash (PowerShell + WinForms, not part of the app, so
 * the installer never closes it) shows the PRESS START dragon art, a moving bar and the time so far for as long as
 * the installer runs, and closes once the freshly installed game opens its window.
 * A PowerShell spawned 'detached' straight from here gets no console and quits at once (that is why this splash
 * never showed): it is started through wscript instead (hidden, outlives this copy), or failing that cmd's 'start'.
 * Resolves once the splash is actually on screen (or after 9 s), so the old copy only quits after it is up.
 */
function showWindowsInstallSplash(version, installerFile) {
  return new Promise((resolve) => {
    try {
      const tmp = os.tmpdir();
      const img = path.join(tmp, 'cik-update-splash.jpg');
      const ready = path.join(tmp, 'cik-update-splash.ready');
      try { fs.rmSync(ready, { force: true }); } catch { /* none */ }
      try { fs.copyFileSync(path.join(__dirname, '..', 'dist', 'title-bg.jpg'), img); } catch { /* plain background */ }
      const q = (x) => String(x).replace(/'/g, "''");
      const exe = q(path.basename(process.execPath, '.exe'));
      const inst = q(path.basename(installerFile || '', '.exe'));
      const ver = String(version).replace(/[^0-9A-Za-z.\-]/g, '');
      const ps1 = path.join(tmp, 'cik-update-splash.ps1');
      fs.writeFileSync(ps1, [
        'Add-Type -AssemblyName System.Windows.Forms',
        'Add-Type -AssemblyName System.Drawing',
        '[System.Windows.Forms.Application]::EnableVisualStyles()',
        '$f = New-Object System.Windows.Forms.Form',
        "$f.FormBorderStyle = 'None'; $f.WindowState = 'Maximized'; $f.TopMost = $true; $f.ShowInTaskbar = $true",
        "$f.Text = 'Injured Dragons - Updating'",
        '$f.BackColor = [System.Drawing.Color]::FromArgb(5, 4, 8)',
        `if (Test-Path '${q(img)}') { $pb = New-Object System.Windows.Forms.PictureBox; $pb.Dock = 'Fill'; $pb.SizeMode = 'Zoom'; $pb.Image = [System.Drawing.Image]::FromFile('${q(img)}'); $f.Controls.Add($pb) }`,
        '$bar = New-Object System.Windows.Forms.ProgressBar',
        "$bar.Dock = 'Bottom'; $bar.Height = 14; $bar.Style = 'Marquee'; $bar.MarqueeAnimationSpeed = 25",
        '$l = New-Object System.Windows.Forms.Label',
        "$l.Dock = 'Bottom'; $l.Height = 96; $l.TextAlign = 'MiddleCenter'",
        "$l.Font = New-Object System.Drawing.Font('Consolas', 18, [System.Drawing.FontStyle]::Bold)",
        '$l.ForeColor = [System.Drawing.Color]::FromArgb(250, 204, 21); $l.BackColor = [System.Drawing.Color]::FromArgb(5, 4, 8)',
        `$base = 'UPDATING TO v${ver} - INSTALLING, PLEASE WAIT'`,
        "$l.Text = $base + [Environment]::NewLine + 'The game will start by itself when the update is done'",
        '$f.Controls.Add($l); $f.Controls.Add($bar)',
        `$f.Add_Shown({ Set-Content -Path '${q(ready)}' -Value 1 })`,
        "$f.Add_KeyDown({ if ($_.KeyCode -eq 'Escape') { $f.Close() } }); $f.KeyPreview = $true",
        '$start = Get-Date; $n = 0; $gone = $null',
        '$t = New-Object System.Windows.Forms.Timer; $t.Interval = 500',
        '$t.Add_Tick({',
        '  $s = [int]((Get-Date) - $start).TotalSeconds',
        '  $script:n = ($script:n + 1) % 4',
        "  $l.Text = $base + ('.' * $script:n) + [Environment]::NewLine + ('{0}:{1:00} - the game will start by itself when the update is done' -f [int][math]::Floor($s / 60), ($s % 60))",
        `  $up = $false; try { $up = [bool](Get-Process -Name '${exe}','Injured Dragons' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.StartTime -gt $start }) } catch {}`,
        // the installer finished (or never started) and no game window came up: give it 40 s, then go
        `  $busy = $true; if ('${inst}' -ne '') { $busy = [bool](Get-Process -Name '${inst}' -ErrorAction SilentlyContinue) }`,
        '  if ($busy) { $script:gone = $null } elseif (-not $script:gone) { $script:gone = Get-Date }',
        '  $idle = $script:gone -and ((Get-Date) - $script:gone).TotalSeconds -gt 40',
        '  if ($up -or $idle -or $s -gt 900) { $t.Stop(); $f.Close() }',
        '})',
        '$t.Start(); [System.Windows.Forms.Application]::Run($f)',
      ].join('\r\n'), 'utf8');
      const vbs = path.join(tmp, 'cik-update-splash.vbs');
      fs.writeFileSync(vbs, 'CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""' + ps1 + '""", 0, False\r\n', 'utf8');
      const launch = (cmd, args) => {
        try {
          const c = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
          c.on('error', () => {});
          c.unref();
        } catch { /* next way */ }
      };
      launch('wscript.exe', ['//B', '//Nologo', vbs]);
      const t0 = Date.now();
      let fallback = false;
      const poll = setInterval(() => {
        if (fs.existsSync(ready) || Date.now() - t0 > 9000) { clearInterval(poll); resolve(); return; }
        if (!fallback && Date.now() - t0 > 4000) {
          fallback = true;
          launch('cmd.exe', ['/c', 'start', '""', '/min', 'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1]);
        }
      }, 100);
    } catch {
      resolve(); // purely cosmetic: the update itself carries on
    }
  });
}

function setSplash(text, percent) {
  if (!splashActive || !mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents
    .executeJavaScript(`window.__setStatus && window.__setStatus(${JSON.stringify(text)}, ${percent === null || percent === undefined ? 'null' : Number(percent)})`)
    .catch(() => {});
}

function sendUpdateStatus(payload) {
  if (splashActive) {
    if (payload.status === 'downloading') setSplash(`DOWNLOADING v${payload.version} — ${payload.percent || 0}%`, payload.percent || 0);
    else if (payload.status === 'installing') setSplash(`INSTALLING v${payload.version}...`, 100);
    return;
  }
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

function fetchText(url, timeoutMs = 15000, accept = '*/*') {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'InjuredDragons-Updater', Accept: accept } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        fetchText(new URL(res.headers.location, url).toString(), timeoutMs, accept).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        const err = new Error(`HTTP ${res.statusCode}`);
        err.statusCode = res.statusCode;
        reject(err);
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve(body));
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('Request timed out')));
  });
}

async function fetchJson(url, timeoutMs = 15000) {
  return JSON.parse(await fetchText(url, timeoutMs, 'application/vnd.github+json'));
}

/**
 * Latest release as { tag_name, assets: [{ name, browser_download_url }] }.
 * Reads the electron-builder manifest (latest.yml / latest-mac.yml) through the plain github.com
 * "releases/latest/download" redirect, which is NOT subject to the 60-requests-per-hour limit of the
 * unauthenticated REST API (that limit is what produced "HTTP 403" and silently skipped auto-updates).
 * The manifest is uploaded together with its installers, so a release whose assets are still building
 * reads as "nothing new yet". Linux (no manifest) and manifest failures fall back to the REST API.
 */
async function fetchLatestRelease(timeoutMs = 15000) {
  const manifest = process.platform === 'win32' ? 'latest.yml' : process.platform === 'darwin' ? 'latest-mac.yml' : null;
  if (manifest) {
    try {
      const yml = await fetchText(`https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/${manifest}`, timeoutMs);
      const verMatch = yml.match(/^version:\s*['"]?([^'"\s]+)/m);
      if (verMatch) {
        const version = verMatch[1].replace(/^v/i, '');
        const names = new Set();
        for (const m of yml.matchAll(/^\s*(?:-\s*url|path):\s*['"]?([^'"\s]+)/gm)) names.add(m[1]);
        const assets = [...names].map((name) => ({
          name,
          browser_download_url: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/v${version}/${encodeURIComponent(name)}`,
        }));
        return { tag_name: `v${version}`, assets };
      }
    } catch (err) {
      // 404: the newest release has no manifest yet (still building) -> treat as no update
      if (err && err.statusCode === 404) return { tag_name: '', assets: [] };
    }
  }
  return fetchJson(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`, timeoutMs);
}

function selectReleaseAsset(assets) {
  if (!Array.isArray(assets)) return null;
  if (process.platform === 'win32') {
    return assets.find((a) => /\.exe$/i.test(a.name) && !/\.blockmap$/i.test(a.name)) || null;
  }
  if (process.platform === 'darwin') {
    // prefer the .zip (plain extract, no disk image to mount), fall back to the .dmg
    const pickArch = (list) => {
      if (process.arch === 'arm64') {
        return list.find((a) => /(arm64|aarch64)/i.test(a.name)) || list.find((a) => !/(x64|x86_64|intel)/i.test(a.name)) || null;
      }
      return list.find((a) => /(x64|intel|x86_64)/i.test(a.name)) || list.find((a) => !/(arm64|aarch64)/i.test(a.name)) || null;
    };
    const zips = assets.filter((a) => /-mac-.*\.zip$/i.test(a.name) && !/\.blockmap$/i.test(a.name));
    const dmgs = assets.filter((a) => /\.dmg$/i.test(a.name) && !/\.blockmap$/i.test(a.name));
    return pickArch(zips) || pickArch(dmgs) || dmgs[0] || null;
  }
  return null;
}

function downloadFileWithProgress(url, destPath, version) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'InjuredDragons-Updater' } }, (res) => {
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
    const release = await fetchLatestRelease();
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
    installVersion = version;
    await installDownloadedPackage(destPath);
  } catch (err) {
    updateInProgress = false;
    sendUpdateStatus({ status: 'error', message: err ? String(err.message || err) : 'Update installation failed' });
  }
}

/** Run the downloaded installer silently, exit, and relaunch the freshly installed game. */
let installVersion = '';
async function installDownloadedPackage(destPath) {
  if (process.platform === 'win32') {
    // Launch the NSIS installer itself (a GUI exe: no console window) with the same switches electron-updater
    // uses: --updated (in-place update, reuses the existing install folder), /S (silent), --force-run (start the
    // game again when done). We exit right away so the installer never waits on a running copy.
    const args = ['--updated', '/S', '--force-run'];
    await showWindowsInstallSplash(installVersion, destPath); // on screen before this copy hands over
    const launchElevated = () => {
      // install folder needs admin rights (e.g. Program Files): ShellExecute shows the UAC prompt
      const ps = `Start-Process -FilePath '${destPath.replace(/'/g, "''")}' -ArgumentList '${args.join("','")}' -Verb RunAs`;
      try {
        spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      } catch {
        // nothing else we can do; the old version keeps working
      }
    };
    try {
      const child = spawn(destPath, args, { detached: true, stdio: 'ignore', windowsHide: true });
      child.on('error', launchElevated); // EACCES / elevation required
      child.unref();
    } catch {
      launchElevated();
    }
    setTimeout(hardQuit, 600);
    return;
  }
  if (process.platform === 'darwin') {
    let targetApp = path.resolve(process.execPath, '..', '..', '..');
    if (!targetApp.endsWith('.app')) {
      const idx = process.execPath.indexOf('.app/');
      if (idx !== -1) targetApp = process.execPath.slice(0, idx + 4);
    }
    const work = path.join('/tmp', `cik-update-${Date.now()}`);
    const isZip = /\.zip$/i.test(destPath);
    const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
    // One statement per line (the old ' && '-joined version produced "then && ..." -> sh syntax error -> nothing ran)
    const script = [
      `exec >/tmp/cik-update.log 2>&1`,
      `PID=${process.pid}`,
      // the running game keeps showing the PRESS START splash while the new bundle is copied in (its main process
      // and the inlined splash page are already in memory); it is closed right before the new version opens
      `mkdir -p ${q(work)}`,
      isZip
        ? `ditto -x -k ${q(destPath)} ${q(work + '/x')}`
        : `hdiutil attach -nobrowse -noverify -noautoopen -mountpoint ${q(work + '/x')} ${q(destPath)}`,
      `SRC_APP=$(find ${q(work + '/x')} -maxdepth 2 -name '*.app' -print -quit)`,
      // the new bundle keeps its own name (the game was renamed), next to where the old one was
      `DEST_APP=${q(path.dirname(targetApp))}/"$(basename "$SRC_APP")"`,
      `if [ -n "$SRC_APP" ] && rm -rf ${q(targetApp)} && rm -rf "$DEST_APP" && ditto "$SRC_APP" "$DEST_APP"; then`,
      `  xattr -dr com.apple.quarantine "$DEST_APP" 2>/dev/null || true`,
      `  OK=1`,
      `else`,
      `  OK=0`,
      `fi`,
      isZip ? `true` : `hdiutil detach ${q(work + '/x')} -quiet || true`,
      `rm -rf ${q(work)}`,
      `kill $PID 2>/dev/null || true`,
      `for i in $(seq 1 50); do kill -0 $PID 2>/dev/null || break; sleep 0.1; done`,
      `kill -9 $PID 2>/dev/null || true`,
      `if [ "$OK" = 1 ]; then`,
      `  rm -f ${q(destPath)}`,
      `  open "$DEST_APP"`,
      `else`,
      // could not replace the app (e.g. no write access): hand the download to Finder for a manual install
      `  open ${q(destPath)}`,
      `fi`,
    ].join('\n');
    const child = spawn('/bin/sh', ['-c', script], { detached: true, stdio: 'ignore' });
    child.unref();
    setTimeout(hardQuit, 120000); // safety net only: the update script closes this copy once the new one is ready
  }
}

/**
 * Launch gate: before the game opens, check GitHub for a newer release and, if there is one, download it and
 * install it (the installer relaunches the new version). Returns true when an install is underway.
 * Offline / timeout / any error -> false, and the installed version launches as usual.
 */
async function runLaunchUpdate() {
  if (!app.isPackaged || (process.platform !== 'win32' && process.platform !== 'darwin')) return false;
  splashActive = true;
  try {
    await mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(buildSplashHtml())}`);
    mainWindow.show();
    const release = await fetchLatestRelease(8000);
    const latestVer = String(release.tag_name || '').replace(/^v/i, '').trim();
    const asset = selectReleaseAsset(release.assets);
    if (!latestVer || !isNewerVersion(latestVer, app.getVersion()) || !asset || !asset.browser_download_url) {
      setSplash('UP TO DATE — LAUNCHING...', 100);
      return false;
    }
    updateInProgress = true;
    setSplash(`NEW VERSION v${latestVer} FOUND — DOWNLOADING...`, 0);
    const tmpDir = process.platform === 'darwin' ? '/tmp' : os.tmpdir();
    const destPath = path.join(tmpDir, asset.name);
    await downloadFileWithProgress(asset.browser_download_url, destPath, latestVer);
    setSplash(`INSTALLING v${latestVer}... THE GAME WILL RESTART`, 100);
    installVersion = latestVer;
    await installDownloadedPackage(destPath);
    return true;
  } catch {
    updateInProgress = false;
    setSplash('OFFLINE — LAUNCHING INSTALLED VERSION...', 100);
    return false;
  } finally {
    splashActive = false;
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
    title: 'Injured Dragons',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    forceFullScreen(mainWindow);
    mainWindow.show();
    forceFullScreen(mainWindow);
    setTimeout(() => forceFullScreen(mainWindow), 150);
    setTimeout(() => forceFullScreen(mainWindow), 800);
    if (app.isPackaged && process.platform !== 'win32' && process.platform !== 'darwin') {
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
    forceFullScreen(mainWindow);
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('fullscreen-changed', true);
  });
  // Game page finished loading (after the update splash): make sure it is still fullscreen
  mainWindow.webContents.on('did-finish-load', () => forceFullScreen(mainWindow));
  mainWindow.on('restore', () => forceFullScreen(mainWindow));
  mainWindow.on('unmaximize', () => forceFullScreen(mainWindow));

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && (input.key === 'F11' || (input.key === 'Enter' && input.alt))) {
      event.preventDefault();
      forceFullScreen(mainWindow);
    }
  });

  if (await runLaunchUpdate()) return; // installing the new version; it relaunches itself
  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

ipcMain.handle('toggle-fullscreen', () => {
  if (!mainWindow) return true;
  forceFullScreen(mainWindow);
  return true;
});

ipcMain.handle('is-fullscreen', () => {
  return isWindowFullScreen(mainWindow);
});

ipcMain.handle('quit-app', () => {
  hardQuit();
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

// Only one copy of the game may run: a second process sharing the same profile can't open Chromium's
// cache/storage and stalls on the intro. A second launch just brings the running game to the front.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      forceFullScreen(mainWindow);
    }
  });
  app.whenReady().then(async () => {
    await createWindow();
  });
}

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  // a fullscreen game has no dock-only state worth keeping: closing the window ends the game on every OS
  hardQuit();
});
