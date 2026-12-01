import './style.css';
import { SoundEngine } from './audio';
import { CHARACTER_STORIES, CharacterStory } from './characterStories';
import { BeatEmUpEngine } from './engine';
import { DeviceChoice, getConnectedGamepads, pollGamepad } from './gamepad';
import { SpriteBank } from './sprites';
import { GamePersistence, getStoredPlayerName, setStoredPlayerName } from './supabaseClient';
import { FighterId, HighScoreRow, SavedSession } from './types';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const overlay = document.getElementById('ui-overlay') as HTMLDivElement;

const sprites = new SpriteBank();
const sound = new SoundEngine();
const persistence = new GamePersistence();

let activeSession: SavedSession | null = null;
let topScores: HighScoreRow[] = [];
let pressEnterListener: ((e: KeyboardEvent) => void) | null = null;
let local2PEnabled = false;
let p1DeviceChoice: DeviceChoice = 'keyboard';
let p2DeviceChoice: DeviceChoice = 'keyboard';
let p2SelectedFighter: FighterId = 'kiran';
let devModeUnlocked = false;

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

function clearPressEnterListener(): void {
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
    <div class="press-start-bg" id="press-enter-bg">
      <div class="panel" id="press-enter-panel" style="cursor:pointer;">
        <img
          src="/title-banner.jpg"
          alt="Injured Dragons From Kathmandu"
          style="width:min(540px,100%);height:auto;border-radius:8px;mix-blend-mode:lighten;display:block;margin:0 auto 10px;"
        />
        <button id="btn-press-enter" class="press-enter-btn">
          <span>PRESS START / TAP HERE</span>
        </button>
        <div style="font-size:10px;color:#94a3b8;margin-top:12px;letter-spacing:0.6px;opacity:0.85;">
          &copy; 2026 A GAME BY VICKEY SHRESTHA &bull; ALL RIGHTS RESERVED
        </div>
      </div>
    </div>
  `;

  const proceed = () => {
    clearPressEnterListener();
    if (!sound.isIntroPlaying()) sound.playIntroMusic();
    renderMainMenuScreen();
  };

  let typedBuf = '';
  pressEnterListener = (e: KeyboardEvent) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      proceed();
      return;
    }
    if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
      typedBuf = (typedBuf + e.key.toLowerCase()).slice(-14);
      if (typedBuf === 'vickeyshrestha') {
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
      }
    }
  };
  window.addEventListener('keydown', pressEnterListener);
  document.getElementById('press-enter-bg')?.addEventListener('click', proceed);
}

function renderMainMenuScreen(): void {
  clearPressEnterListener();
  const isPc = isPcDevice();
  overlay.innerHTML = `
    <div class="press-start-bg">
      <div class="panel" style="background:rgba(10,6,16,0.78);backdrop-filter:blur(4px);">
        <div class="arcade-title">MAIN MENU</div>
        <div class="subtitle">INJURED DRAGONS • SELECT MODE</div>
        <div class="menu-stack">
          <button id="menu-story" class="arcade-btn">1P STORY MODE</button>
          <button id="menu-local2p" class="arcade-btn ${isPc ? '' : 'disabled-btn'}" ${isPc ? '' : 'disabled'}>LOCAL 2 PLAYERS ${isPc ? '(PC)' : '(PC ONLY)'}</button>
          ${devModeUnlocked ? '<button id="menu-dev" class="arcade-btn" style="background:linear-gradient(180deg,#7c3aed 0%,#4c1d95 100%);border-color:#c084fc;">DEV MODE (STAGE SELECT)</button>' : ''}
          <button id="menu-options" class="arcade-btn secondary">OPTIONS &amp; CONTROLLERS</button>
          <button id="menu-multi" class="arcade-btn disabled-btn" disabled>ONLINE MULTIPLAYER (COMING SOON)</button>
          <button id="menu-credits" class="arcade-btn secondary">CREDITS</button>
          <button id="menu-scores" class="arcade-btn secondary">HIGH SCORES</button>
          <button id="menu-admin" class="arcade-btn secondary">ADMIN</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('menu-story')?.addEventListener('click', () => {
    local2PEnabled = false;
    renderFighterSelectScreen();
  });
  document.getElementById('menu-local2p')?.addEventListener('click', () => {
    if (!isPcDevice()) return;
    local2PEnabled = true;
    renderOptionsScreen(true);
  });
  document.getElementById('menu-dev')?.addEventListener('click', () => {
    renderDevModeScreen();
  });
  document.getElementById('menu-options')?.addEventListener('click', () => {
    renderOptionsScreen(false);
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
}

function renderDevModeScreen(): void {
  clearPressEnterListener();
  overlay.innerHTML = `
    <div class="press-start-bg">
      <div class="panel" style="background:rgba(15,10,30,0.92);border-color:#c084fc;max-width:560px;">
        <div class="arcade-title" style="color:#c084fc;">DEV MODE</div>
        <div class="subtitle">HIDDEN STAGE SELECT • VICKEY SHRESTHA EDITION</div>
        <div style="margin:10px 0;display:flex;gap:8px;justify-content:center;align-items:center;font-size:11px;color:#e2e8f0;">
          <span>FIGHTER:</span>
          <select id="dev-fighter" style="background:#0f172a;color:#facc15;border:1px solid #c084fc;border-radius:6px;padding:6px 10px;font-family:'Press Start 2P',monospace;font-size:10px;">
            <option value="saroj" ${selectedFighter === 'saroj' ? 'selected' : ''}>SAROJ</option>
            <option value="kiran" ${selectedFighter === 'kiran' ? 'selected' : ''}>KIRAN</option>
            <option value="striker" ${selectedFighter === 'striker' ? 'selected' : ''}>STRIKER (LFC)</option>
          </select>
        </div>
        <div class="menu-stack">
          <button id="dev-stage-1" class="arcade-btn">STAGE 1: KATHMANDU</button>
          <button id="dev-stage-2" class="arcade-btn">STAGE 2: POKHARA (THUNDERSTORM)</button>
          <button id="dev-stage-3" class="arcade-btn">STAGE 3: POKHARA, CIYA CAFE</button>
          <button id="dev-stage-4" class="arcade-btn">FINAL STAGE: CHITWAN</button>
          <button id="btn-dev-back" class="arcade-btn secondary">BACK TO MENU</button>
        </div>
      </div>
    </div>
  `;

  const fighterSel = document.getElementById('dev-fighter') as HTMLSelectElement | null;
  fighterSel?.addEventListener('change', (e) => {
    selectedFighter = (e.target as HTMLSelectElement).value as FighterId;
  });

  const launchStage = (stage: 1 | 2 | 3 | 4) => {
    overlay.innerHTML = '';
    engine.startNewGame(140, 100, 7, 0, null, stage, selectedFighter, {
      twoPlayer: local2PEnabled && isPcDevice(),
      p2Fighter: p2SelectedFighter,
      p1Device: local2PEnabled && isPcDevice() ? p1DeviceChoice : 'any',
      p2Device: p2DeviceChoice,
    });
  };

  document.getElementById('dev-stage-1')?.addEventListener('click', () => launchStage(1));
  document.getElementById('dev-stage-2')?.addEventListener('click', () => launchStage(2));
  document.getElementById('dev-stage-3')?.addEventListener('click', () => launchStage(3));
  document.getElementById('dev-stage-4')?.addEventListener('click', () => launchStage(4));
  document.getElementById('btn-dev-back')?.addEventListener('click', () => renderMainMenuScreen());
}

function renderOptionsScreen(from2PMenu = false): void {
  clearPressEnterListener();
  const isPc = isPcDevice();
  const pads = getConnectedGamepads();
  const padSummary =
    pads.length === 0
      ? '<span style="color:#94a3b8;">NO CONTROLLER DETECTED (PRESS ANY BUTTON ON PAD &amp; REFRESH)</span>'
      : pads
          .map(
            (gp) =>
              `<span style="color:${gp.brand === 'playstation' ? '#38bdf8' : '#4ade80'};margin-right:10px;">[${gp.index + 1}] ${gp.brand === 'playstation' ? 'PLAYSTATION' : 'XBOX / GENERIC'}</span>`
          )
          .join('');

  const deviceOptions = (sel: DeviceChoice): string => `
    <option value="keyboard" ${sel === 'keyboard' ? 'selected' : ''}>KEYBOARD</option>
    <option value="gamepad0" ${sel === 'gamepad0' ? 'selected' : ''}>CONTROLLER 1</option>
    <option value="gamepad1" ${sel === 'gamepad1' ? 'selected' : ''}>CONTROLLER 2</option>
  `;

  overlay.innerHTML = `
    <div class="press-start-bg">
      <div class="panel" style="background:rgba(10,6,16,0.86);backdrop-filter:blur(6px);max-width:660px;">
        <div class="arcade-title">OPTIONS</div>
        <div class="subtitle">CONTROLLERS &amp; LOCAL 2-PLAYER SETUP</div>

        <div style="background:rgba(15,23,42,0.8);border:1px solid #334155;border-radius:8px;padding:12px;margin-bottom:12px;text-align:left;font-size:11px;line-height:1.6;">
          <div style="color:#facc15;font-weight:700;margin-bottom:4px;">CONTROLLERS DETECTED:</div>
          <div>${padSummary}</div>
          <div style="color:#cbd5e1;margin-top:6px;">
            1P Mode supports <b>Keyboard + Controller</b> simultaneously (auto-switches on the fly!).<br/>
            In 1P Mode on PC, P2 can hop in anytime by pressing <b>NUM 0</b>!
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;background:rgba(15,23,42,0.8);border:1px solid #334155;border-radius:8px;padding:12px;margin-bottom:12px;">
          <span style="font-size:12px;font-weight:700;color:#fff;">LOCAL 2 PLAYERS ${isPc ? '(PC ONLY)' : '(PC REQUIRED)'}</span>
          <button id="opt-2p-toggle" class="arcade-btn ${isPc ? '' : 'disabled-btn'}" style="padding:8px 14px;font-size:11px;" ${isPc ? '' : 'disabled'}>
            ${local2PEnabled && isPc ? 'ON (2P CO-OP)' : 'OFF (1P)'}
          </button>
        </div>

        ${
          local2PEnabled && isPc
            ? `
          <div style="background:rgba(15,23,42,0.85);border:1px solid #38bdf8;border-radius:8px;padding:12px;margin-bottom:12px;text-align:left;font-size:11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span style="color:#facc15;font-weight:700;">PLAYER 1 DEVICE (Arrows + Z/X/C/A):</span>
              <select id="opt-p1-dev" style="background:#0f172a;color:#fff;border:1px solid #475569;padding:5px 8px;border-radius:4px;">${deviceOptions(p1DeviceChoice)}</select>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span style="color:#38bdf8;font-weight:700;">PLAYER 2 DEVICE (Numpad + U/I/O/P):</span>
              <select id="opt-p2-dev" style="background:#0f172a;color:#fff;border:1px solid #475569;padding:5px 8px;border-radius:4px;">${deviceOptions(p2DeviceChoice)}</select>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="color:#38bdf8;font-weight:700;">PLAYER 2 HERO:</span>
              <select id="opt-p2-hero" style="background:#0f172a;color:#fff;border:1px solid #475569;padding:5px 8px;border-radius:4px;">
                <option value="kiran" ${p2SelectedFighter === 'kiran' ? 'selected' : ''}>KIRAN</option>
                <option value="saroj" ${p2SelectedFighter === 'saroj' ? 'selected' : ''}>SAROJ</option>
                <option value="striker" ${p2SelectedFighter === 'striker' ? 'selected' : ''}>STRIKER (LFC)</option>
              </select>
            </div>
          </div>`
            : ''
        }

        <div class="btn-row">
          <button id="opt-refresh-pads" class="arcade-btn secondary">REFRESH CONTROLLERS</button>
          ${local2PEnabled && isPc ? '<button id="opt-go-select" class="arcade-btn">CHOOSE FIGHTERS ▶</button>' : ''}
          <button id="opt-back" class="arcade-btn secondary">BACK</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('opt-2p-toggle')?.addEventListener('click', () => {
    if (!isPcDevice()) return;
    local2PEnabled = !local2PEnabled;
    renderOptionsScreen(from2PMenu);
  });
  document.getElementById('opt-p1-dev')?.addEventListener('change', (e) => {
    p1DeviceChoice = (e.target as HTMLSelectElement).value as DeviceChoice;
  });
  document.getElementById('opt-p2-dev')?.addEventListener('change', (e) => {
    p2DeviceChoice = (e.target as HTMLSelectElement).value as DeviceChoice;
  });
  document.getElementById('opt-p2-hero')?.addEventListener('change', (e) => {
    p2SelectedFighter = (e.target as HTMLSelectElement).value as FighterId;
  });
  document.getElementById('opt-refresh-pads')?.addEventListener('click', () => {
    renderOptionsScreen(from2PMenu);
  });
  document.getElementById('opt-go-select')?.addEventListener('click', () => {
    renderFighterSelectScreen();
  });
  document.getElementById('opt-back')?.addEventListener('click', () => {
    if (from2PMenu && !local2PEnabled) renderMainMenuScreen();
    else renderMainMenuScreen();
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

        <div class="credits-role">PRODUCED BY</div>
        <div class="credits-name">VICKEY SHRESTHA</div>

        <div class="credits-role">EXECUTIVE MOMO SUPERVISOR</div>
        <div class="credits-name">VICKEY SHRESTHA (PAID IN BUFF MOMOS)</div>

        <div class="credits-role">STUNT DOUBLES &amp; ALIEN CLONES</div>
        <div class="credits-name">VICKEY'S CLONE &amp; HIS TWIN FROM LAKESIDE</div>

        <div class="credits-role">LEAD KATHMANDU TRAFFIC CONSULTANT</div>
        <div class="credits-name">KOTESHWOR CHOWK (STILL STUCK SINCE 2024)</div>

        <div class="credits-role">MISSING JACKET &amp; UNNATI INVESTIGATOR</div>
        <div class="credits-name">SAROJ (FLYING ECONOMY FROM CANADA)</div>

        <div class="credits-role">HEAVY ARTILLERY &amp; BAD AIMING</div>
        <div class="credits-name">NEPAL POLICE BAZOOKA &amp; TANK SQUAD</div>

        <div class="credits-role">SPECIAL THANKS</div>
        <div class="credits-name">POKHARA LAKESIDE CAFE &amp; BOUDHA HOT AIR BALLOONS</div>

        <div class="credits-role">TO BE CONTINUED...</div>
        <div class="credits-name">VICKEY DAI RETURNS SOON &bull; ONLINE CO-OP!</div>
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
  const timer = window.setTimeout(finish, 22200);
  window.addEventListener('keydown', onKey);
  document.getElementById('btn-skip-credits')?.addEventListener('click', finish);
}

async function renderHighScoresScreen(): Promise<void> {
  clearPressEnterListener();
  topScores = await persistence.fetchTopScores(10);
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
              <td><button class="arcade-btn admin-del-btn" data-id="${escapeHtml(l.id || '')}" data-created="${escapeHtml(l.created_at || '')}" style="padding:3px 7px;font-size:8px;">DEL</button></td>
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
  document.getElementById('btn-admin-refresh')?.addEventListener('click', () => {
    void renderAdminDashboardScreen();
  });
  document.getElementById('btn-admin-exit')?.addEventListener('click', renderMainMenuScreen);
}

let selectedFighter: FighterId = 'saroj';

function renderFighterSelectScreen(): void {
  clearPressEnterListener();
  const storedName = getStoredPlayerName();
  const statusPill = persistence.online
    ? `<span class="status-pill">SUPABASE CONNECTED</span>`
    : `<span class="status-pill offline">LOCAL SAVE MODE</span>`;

  const continueBtn = activeSession
    ? `<button id="btn-continue" class="arcade-btn secondary">CONTINUE (${activeSession.score} PTS)</button>`
    : '';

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
      <div class="arcade-title">CHOOSE YOUR FIGHTER</div>
      <div class="subtitle">INJURED DRAGONS • STAGE 1</div>

      <div class="fighter-grid">
        <div class="fighter-card" id="card-saroj" style="cursor:pointer;${selectedFighter === 'saroj' ? 'border:2px solid #facc15;box-shadow:0 0 18px rgba(250,204,21,0.45);' : 'opacity:0.78;border:2px solid #334155;'}">
          <img class="fighter-portrait" src="/portraits/saroj.jpg" alt="Saroj" />
          <div class="fighter-info" style="flex:1;">
            <h4>SAROJ</h4>
            <div class="stat-line">POWER <div class="stat-bar"><span style="width:88%"></span></div></div>
            <div class="stat-line">SPEED <div class="stat-bar"><span style="width:92%"></span></div></div>
            <div class="stat-line">TECH <div class="stat-bar"><span style="width:95%"></span></div></div>
          </div>
          <img src="/sprites/saroj_01.png" alt="Saroj Sprite" style="height:88px;object-fit:contain;" />
        </div>

        <div class="fighter-card" id="card-kiran" style="cursor:pointer;${selectedFighter === 'kiran' ? 'border:2px solid #facc15;box-shadow:0 0 18px rgba(250,204,21,0.45);' : 'opacity:0.78;border:2px solid #334155;'}">
          <img class="fighter-portrait" src="/portraits/kiran.jpg" alt="Kiran" />
          <div class="fighter-info" style="flex:1;">
            <h4>KIRAN</h4>
            <div class="stat-line">POWER <div class="stat-bar"><span style="width:92%"></span></div></div>
            <div class="stat-line">SPEED <div class="stat-bar"><span style="width:90%"></span></div></div>
            <div class="stat-line">TECH <div class="stat-bar"><span style="width:94%"></span></div></div>
          </div>
          <img src="/sprites/kiran/kiran_01.png" alt="Kiran Sprite" style="height:88px;object-fit:contain;" />
        </div>

        <div class="fighter-card" id="card-striker" style="cursor:pointer;${selectedFighter === 'striker' ? 'border:2px solid #ef4444;box-shadow:0 0 18px rgba(239,68,68,0.55);' : 'opacity:0.78;border:2px solid #334155;'}">
          <img class="fighter-portrait" src="/portraits/striker.jpg" alt="Striker" />
          <div class="fighter-info" style="flex:1;">
            <h4>STRIKER <span style="font-size:9px;color:#ef4444;">LFC</span></h4>
            <div class="stat-line">POWER <div class="stat-bar"><span style="width:94%"></span></div></div>
            <div class="stat-line">SPEED <div class="stat-bar"><span style="width:91%"></span></div></div>
            <div class="stat-line">BALL <div class="stat-bar"><span style="width:98%"></span></div></div>
          </div>
          <img src="/sprites/striker/striker_01.png" alt="Striker Sprite" style="height:88px;object-fit:contain;" />
        </div>
      </div>

      <div class="name-row">
        <label for="player-name">TAG:</label>
        <input id="player-name" type="text" maxlength="14" value="${escapeHtml(storedName)}" />
      </div>

      <div class="btn-row">
        <button id="btn-start" class="arcade-btn">FIGHT AS ${selectedFighter.toUpperCase()}!</button>
        ${continueBtn}
        <button id="btn-back-menu" class="arcade-btn secondary">BACK</button>
        ${sound.isMobile || !isPcDevice() ? '' : `<button id="btn-mute" class="arcade-btn secondary">${sound.muted ? 'MUSIC: OFF' : 'MUSIC: ON'}</button>`}
      </div>

      <div class="leaderboard">
        <h3>
          <span>TOP PALACE BRAWLERS</span>
          ${statusPill}
        </h3>
        ${rowsHtml}
      </div>
    </div>
  `;

  const nameInput = document.getElementById('player-name') as HTMLInputElement;

  document.getElementById('card-saroj')?.addEventListener('click', () => {
    selectedFighter = 'saroj';
    if (nameInput && ['KIRAN', 'STRIKER'].includes(nameInput.value.trim().toUpperCase())) nameInput.value = 'SAROJ';
    renderFighterSelectScreen();
  });
  document.getElementById('card-kiran')?.addEventListener('click', () => {
    selectedFighter = 'kiran';
    if (nameInput && ['SAROJ', 'STRIKER'].includes(nameInput.value.trim().toUpperCase())) nameInput.value = 'KIRAN';
    renderFighterSelectScreen();
  });
  document.getElementById('card-striker')?.addEventListener('click', () => {
    selectedFighter = 'striker';
    if (nameInput && ['SAROJ', 'KIRAN'].includes(nameInput.value.trim().toUpperCase())) nameInput.value = 'STRIKER';
    renderFighterSelectScreen();
  });

  document.getElementById('btn-start')?.addEventListener('click', async () => {
    const cleanName = nameInput.value.trim().toUpperCase() || selectedFighter.toUpperCase();
    setStoredPlayerName(cleanName);
    await persistence.initPlayer(cleanName);
    const story = CHARACTER_STORIES[selectedFighter] ?? CHARACTER_STORIES.saroj;
    showCharacterPrologue(story, () => {
      overlay.innerHTML = '';
      const use2P = local2PEnabled && isPcDevice();
      engine.startNewGame(140, 100, 7, 0, null, 1, selectedFighter, {
        twoPlayer: use2P,
        p2Fighter: p2SelectedFighter,
        p1Device: use2P ? p1DeviceChoice : 'any',
        p2Device: p2DeviceChoice,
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
    engine.startNewGame(
      Math.max(140, activeSession.checkpoint_x),
      Math.max(40, activeSession.hp),
      Math.max(1, activeSession.lives),
      activeSession.score,
      activeSession.id,
      1,
      selectedFighter
    );
  });

  document.getElementById('btn-back-menu')?.addEventListener('click', () => {
    renderMainMenuScreen();
  });

  document.getElementById('btn-mute')?.addEventListener('click', (e) => {
    const muted = sound.toggleMute();
    (e.target as HTMLButtonElement).textContent = muted ? 'MUSIC: OFF' : 'MUSIC: ON';
  });
}

function showCharacterPrologue(story: CharacterStory, onDone: () => void): void {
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
      <div class="arcade-title">CONTINUE?</div>
      <div class="subtitle">UNLIMITED CONTINUES • RESUME RIGHT WHERE YOU FELL</div>
      <div class="controls-grid">
        <div><b>CURRENT SCORE:</b> ${stats.score}</div>
        <div><b>ENEMIES KO:</b> ${stats.koCount}</div>
        <div><b>TIME:</b> ${Math.floor(stats.timeSeconds / 60)}:${String(stats.timeSeconds % 60).padStart(2, '0')}</div>
        <div><b>WARDEN:</b> ${stats.bossDefeated ? 'DEFEATED' : 'STILL STANDING'}</div>
      </div>
      <div class="btn-row">
        <button id="btn-continue" class="arcade-btn">CONTINUE (RIGHT HERE)</button>
        <button id="btn-retry" class="arcade-btn secondary">RESTART STAGE 1</button>
        <button id="btn-menu" class="arcade-btn secondary">MAIN MENU</button>
      </div>
      <div class="leaderboard">
        <h3><span>HIGH SCORES</span></h3>
        ${rowsHtml}
      </div>
    </div>
  `;

  document.getElementById('btn-continue')?.addEventListener('click', () => {
    overlay.innerHTML = '';
    engine.continueInPlace();
  });
  document.getElementById('btn-retry')?.addEventListener('click', () => {
    overlay.innerHTML = '';
    engine.startNewGame(140, 100, 7, 0, null);
  });
  document.getElementById('btn-menu')?.addEventListener('click', () => {
    renderMainMenuScreen();
  });
}

function bindTouchControls(): void {
  // Sega Saturn-style 8-directional circular D-pad
  const pad = document.getElementById('saturn-dpad');
  const nub = document.getElementById('saturn-nub');
  let activePointerId: number | null = null;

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
    });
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

  bindTouchControls();
  void persistence.logVisitTelemetry();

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
      const p0 = pollGamepad(0);
      const p1 = pollGamepad(1);
      const g = p0.connected && (p0.anyActive || !p1.connected) ? p0 : p1.connected ? p1 : null;
      if (controls.length > 0 && (p0.connected || p1.connected)) {
        menuFocusIdx = Math.max(0, Math.min(controls.length - 1, menuFocusIdx));
        applyMenuHighlight(controls);
      }
      if (g) {
        const now = performance.now();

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

        // Left / Right: cycle <select> options or switch fighter cards on Fighter Select
        if (g.mx !== 0) {
          if (g.mx !== lastNavDirX || now >= nextNavTimeX) {
            const focused = controls[menuFocusIdx];
            if (focused && focused.tagName === 'SELECT') {
              const sel = focused as HTMLSelectElement;
              if (sel.options.length > 0) {
                sel.selectedIndex = (sel.selectedIndex + (g.mx > 0 ? 1 : -1) + sel.options.length) % sel.options.length;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
              }
            } else if (document.getElementById('card-saroj') && document.getElementById('card-kiran')) {
              const targetCard = g.mx < 0 ? document.getElementById('card-saroj') : document.getElementById('card-kiran');
              targetCard?.click();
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
            document.getElementById('btn-dev-back') ||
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
  await Promise.all([
    renderVickeyIntro(),
    sprites.loadAll(),
    persistence.initPlayer(getStoredPlayerName()).then(async () => {
      activeSession = await persistence.loadActiveSession();
      topScores = await persistence.fetchTopScores(6);
    }),
  ]);

  // 4-second animated violent & gore "INJURED DRAGONS" intro before Press Start
  await renderGoreTitleIntro();

  renderPressEnterScreen();
}

void boot();
