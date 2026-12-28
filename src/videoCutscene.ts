/**
 * Full-screen video cutscenes (MP4 clips + black title cards), played in a DOM layer above the game.
 *
 * - One <video> element is reused for every clip: the first play() happens inside the player's tap / key press,
 *   which unlocks sound for that element on iOS / Android, so later clips keep their audio.
 * - Clips are letterboxed with object-fit: contain, so the whole frame always stays on screen (in portrait the
 *   16:9 video shrinks to the screen width with black bars above / below).
 * - Cutscenes can be skipped (the whole sequence): Enter / Space / Esc / Z / X, gamepad A / X, or a tap.
 *   (Start is not used: it pauses the game underneath.) A short grace period (and a press that is already held when it starts) never skips by accident; game keys are
 *   swallowed so nothing reaches the game underneath.
 * - A clip that fails to load, or stalls for 12 s, is skipped instead of hanging the game.
 */

import { LoadingView } from './loadingScreen';

export type CutsceneStep =
  | {
      kind: 'video';
      src: string;
      caption?: string;
      sub?: string;
      /** big animated title block popping in `at` seconds into the clip (lines appear one by one) */
      fancy?: { at: number; kicker?: string; title: string; lines: string[] };
      /** keep the last frame (and its text) on screen this long after the clip ends (s) */
      holdEnd?: number;
      /** timed text synced to the clip's own clock (`until` may run into the holdEnd) */
      beats?: CutsceneBeat[];
    }
  | { kind: 'card'; text: string; sub?: string; seconds: number };

/** 'story': epilogue caption band; 'mystery': dark, glitching, typed-out whisper (a blinking cursor, dots that
 *  keep coming) */
export interface CutsceneBeat {
  at: number;
  until: number;
  kind: 'story' | 'mystery';
  text: string;
  sub?: string;
  /** mystery typing speed (characters / s, default 9) */
  cps?: number;
}

export interface CutsceneOptions {
  /**
   * work to finish before the game starts (asset loading). Started once the first clip can play through (or after
   * 5 s), so hundreds of asset requests don't starve the video of connections / bandwidth before it starts.
   */
  load?: () => Promise<unknown>;
  /** minimum time on the LOADING screen after the last step (s) */
  minLoadingSeconds?: number;
  /** the stage whose LOADING page is shown (default STAGE 1-1) */
  loadingTitle?: string;
  /** false = no LOADING screen at the end (mid-game cutscenes) */
  loadingScreen?: boolean;
}

const STYLE_ID = 'video-cutscene-style';
const CSS = `
.vcs-root{position:fixed;inset:0;z-index:2147483000;background:#000;overflow:hidden;
  display:flex;align-items:center;justify-content:center;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.vcs-video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;opacity:0;transition:opacity .35s ease}
.vcs-video.on{opacity:1}
.vcs-cap{position:absolute;left:50%;transform:translate(-50%,8px);opacity:0;transition:opacity .6s ease,transform .6s ease;
  bottom:max(6vh,calc((100vh - 56.25vw)/2 + 3vh));max-width:92vw;box-sizing:border-box;text-align:center;
  background:rgba(0,0,0,.62);border-left:3px solid #facc15;border-right:3px solid #facc15;padding:8px 14px;pointer-events:none}
.vcs-cap.on{opacity:1;transform:translate(-50%,0)}
@media (max-aspect-ratio:1/1){.vcs-cap{bottom:auto;top:calc(50% + 28.125vw + 14px)}}
.vcs-cap b{display:block;font-family:'Press Start 2P',monospace;color:#facc15;font-size:clamp(9px,2.2vw,15px);line-height:1.6;letter-spacing:1px}
.vcs-cap span{display:block;font-family:'Rajdhani',sans-serif;font-weight:700;color:#e2e8f0;font-size:clamp(12px,2.6vw,18px);line-height:1.3;margin-top:2px}
.vcs-card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
  padding:0 7vw;box-sizing:border-box;text-align:center;opacity:0;transition:opacity .7s ease;pointer-events:none}
.vcs-card.on{opacity:1}
.vcs-card b{font-family:'Press Start 2P',monospace;color:#f8fafc;font-size:clamp(13px,3.4vw,26px);line-height:1.7;
  text-shadow:0 0 18px rgba(250,204,21,.35)}
.vcs-card span{font-family:'Rajdhani',sans-serif;font-weight:600;color:#cbd5e1;font-size:clamp(14px,3.6vw,22px);line-height:1.4;max-width:720px}
.vcs-load{position:absolute;inset:0;display:none}
.vcs-load canvas{width:100%;height:100%;display:block}
.vcs-load.on{display:block}
.vcs-skip{position:absolute;right:2.2vw;bottom:2.4vh;font-family:'Press Start 2P',monospace;font-size:clamp(8px,1.4vw,12px);color:#e2e8f0;background:rgba(0,0,0,.55);border:1px solid rgba(250,204,21,.6);padding:7px 10px;border-radius:4px;opacity:0;transition:opacity .5s ease;pointer-events:none}
.vcs-skip.on{opacity:.85}
.vcs-fancy{position:absolute;left:50%;transform:translateX(-50%);width:min(860px,94vw);box-sizing:border-box;text-align:center;
  top:max(4vh,calc((100vh - 56.25vw)/2 + 3vh));pointer-events:none;opacity:0;transition:opacity .5s ease;
  background:linear-gradient(180deg,rgba(2,6,23,.82),rgba(2,6,23,.62));border:1px solid rgba(250,204,21,.35);border-radius:10px;padding:14px 14px 16px}
.vcs-fancy.on{opacity:1}
@media (max-aspect-ratio:1/1){.vcs-fancy{top:calc(50% + 28.6vw + 10px);background:none;border:none;padding-top:6px}}
.vcs-fancy .k{display:inline-block;font-family:'Press Start 2P',monospace;font-size:clamp(8px,1.6vw,11px);color:#fff;
  background:#dc2626;padding:6px 10px;border-radius:3px;letter-spacing:2px;box-shadow:0 0 14px rgba(220,38,38,.7);
  animation:vcsBlink 1s steps(2,start) infinite}
.vcs-fancy .t{font-family:'Press Start 2P',monospace;font-size:clamp(15px,4.2vw,34px);line-height:1.45;margin:12px 0 8px;
  background:linear-gradient(180deg,#fff7ae 0%,#facc15 45%,#f97316 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 3px 0 #7c2d12) drop-shadow(0 0 16px rgba(250,204,21,.45));transform:scale(.4) rotate(-4deg);opacity:0}
.vcs-fancy.on .t{animation:vcsPop .7s cubic-bezier(.2,1.6,.4,1) forwards}
.vcs-fancy .l{font-family:'Rajdhani',sans-serif;font-weight:700;color:#e2e8f0;font-size:clamp(14px,2.9vw,22px);line-height:1.35;
  text-shadow:0 2px 6px #000;opacity:0;transform:translateY(10px);transition:opacity .6s ease,transform .6s ease;margin-top:4px}
.vcs-fancy .l.on{opacity:1;transform:none}
.vcs-fancy .l em{font-style:normal;color:#facc15}
@keyframes vcsPop{0%{opacity:0;transform:scale(.4) rotate(-4deg)}70%{opacity:1;transform:scale(1.08) rotate(1deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
@keyframes vcsBlink{to{visibility:hidden}}
.vcs-beat{position:absolute;left:50%;transform:translateX(-50%);width:min(900px,94vw);box-sizing:border-box;text-align:center;
  pointer-events:none;opacity:0;transition:opacity .8s ease}
.vcs-beat.on{opacity:1}
.vcs-beat.story{top:max(4vh,calc((100vh - 56.25vw)/2 + 3vh));background:linear-gradient(180deg,rgba(2,6,23,.78),rgba(2,6,23,.5));
  border-top:2px solid rgba(250,204,21,.55);border-bottom:2px solid rgba(250,204,21,.55);padding:12px 16px}
.vcs-beat.story b{display:block;font-family:'Press Start 2P',monospace;color:#f8fafc;font-size:clamp(10px,2.3vw,17px);line-height:1.75;
  text-shadow:0 2px 0 #000,0 0 12px rgba(250,204,21,.3)}
.vcs-beat.story span{display:block;font-family:'Press Start 2P',monospace;color:#fde047;font-size:clamp(8px,1.7vw,12px);line-height:1.7;margin-top:8px}
@media (max-aspect-ratio:1/1){.vcs-beat.story{top:calc(50% + 28.6vw + 10px)}}
.vcs-veil{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity 1.2s ease;
  background:radial-gradient(ellipse at center,rgba(0,0,0,0) 30%,rgba(3,0,12,.82) 100%)}
.vcs-veil.on{opacity:1}
.vcs-beat.mystery{bottom:max(7vh,calc((100vh - 56.25vw)/2 + 5vh));padding:10px 14px;transition:opacity 1.1s ease}
@media (max-aspect-ratio:1/1){.vcs-beat.mystery{bottom:auto;top:calc(50% + 28.6vw + 12px)}}
.vcs-beat.mystery b{display:block;white-space:pre-line;font-family:'Press Start 2P',monospace;color:#c4b5fd;font-size:clamp(11px,2.6vw,20px);line-height:1.8;
  letter-spacing:2px;text-shadow:0 0 10px rgba(167,139,250,.9),0 0 28px rgba(124,58,237,.6),2px 0 rgba(34,211,238,.45),-2px 0 rgba(244,63,94,.35);
  animation:vcsFlicker 3.2s infinite}
.vcs-beat.mystery span{display:block;font-family:'Rajdhani',sans-serif;font-weight:600;font-style:italic;color:#e9d5ff;
  font-size:clamp(14px,2.8vw,22px);line-height:1.4;margin-top:8px;letter-spacing:1px;text-shadow:0 2px 8px #000,0 0 14px rgba(167,139,250,.55)}
.vcs-beat.mystery i{display:inline-block;width:.6em;height:1em;margin-left:4px;vertical-align:-0.12em;background:#c4b5fd;
  box-shadow:0 0 10px #a78bfa;animation:vcsBlink 0.8s steps(2,start) infinite}
@keyframes vcsFlicker{0%,100%{opacity:1;transform:none}46%{opacity:1}47%{opacity:.35;transform:translateX(2px) skewX(-6deg)}48%{opacity:1;transform:none}
  83%{opacity:.85}84%{opacity:.2;transform:translateX(-3px)}85%{opacity:1;transform:none}}
`;

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

export function playVideoCutscene(steps: CutsceneStep[], opts: CutsceneOptions = {}): Promise<void> {
  if (!document.getElementById(STYLE_ID)) {
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'vcs-root';
  root.innerHTML = `
    <video class="vcs-video" playsinline webkit-playsinline preload="auto"></video>
    <div class="vcs-cap"><b></b><span></span></div>
    <div class="vcs-card"><b></b><span></span></div>
    <div class="vcs-fancy"></div>
    <div class="vcs-veil"></div>
    <div class="vcs-beat"><b></b><span></span></div>
    <div class="vcs-skip">SKIP ▶ ENTER / A / TAP</div>
    <div class="vcs-load"><canvas></canvas></div>`;
  document.body.appendChild(root);
  const video = root.querySelector('video') as HTMLVideoElement;
  const cap = root.querySelector('.vcs-cap') as HTMLElement;
  const card = root.querySelector('.vcs-card') as HTMLElement;
  const load = root.querySelector('.vcs-load') as HTMLElement;
  const fancy = root.querySelector('.vcs-fancy') as HTMLElement;
  const beatEl = root.querySelector('.vcs-beat') as HTMLElement;
  const veil = root.querySelector('.vcs-veil') as HTMLElement;

  // background work, kicked off once the first clip is safely buffered: asset loading + buffering the later clips
  // (the browser cache then serves the real <video>)
  let buffers: HTMLVideoElement[] = [];
  let loading: Promise<unknown> | null = null;
  const startBackground = () => {
    if (loading) return;
    loading = opts.load ? opts.load().catch(() => undefined) : Promise.resolve();
    buffers = steps
      .filter((s): s is Extract<CutsceneStep, { kind: 'video' }> => s.kind === 'video')
      .slice(1)
      .map((s) => {
        const b = document.createElement('video');
        b.muted = true;
        b.preload = 'auto';
        b.src = s.src;
        return b;
      });
  };
  window.setTimeout(startBackground, 5000);

  // SKIP: ends the current step and every step after it (the LOADING hold still runs when asked for)
  const skipHint = root.querySelector('.vcs-skip') as HTMLElement;
  const t0Skip = performance.now();
  let skipped = false;
  let endStep: (() => void) | null = null;
  const canSkip = () => !skipped && performance.now() - t0Skip > 700;
  const skip = () => {
    if (!canSkip()) return;
    skipped = true;
    skipHint.classList.remove('on');
    endStep?.();
  };
  window.setTimeout(() => !skipped && skipHint.classList.add('on'), 900);
  // swallow game keys while the cutscene plays (Esc would otherwise open the pause menu underneath)
  const onKey = (e: KeyboardEvent) => {
    if (['Enter', 'Space', 'Escape', 'KeyZ', 'KeyX', 'KeyC', 'KeyA', 'KeyP'].includes(e.code)) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat && ['Enter', 'Space', 'Escape', 'KeyZ', 'KeyX'].includes(e.code)) skip();
    }
  };
  window.addEventListener('keydown', onKey, true);
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    skip();
  });
  // gamepads: A (0) / X (2) on a fresh press (buttons already held when the cutscene began don't count; Start is left
  // alone: the game underneath reads it as pause)
  const padHeld = new Map<number, boolean>();
  const readPads = (): void => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      const down = [0, 2].some((i) => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
      const was = padHeld.get(gp.index);
      padHeld.set(gp.index, down);
      if (down && was === false) skip();
    }
  };
  readPads();
  const padTimer = window.setInterval(readPads, 50);

  const runVideo = (s: Extract<CutsceneStep, { kind: 'video' }>) =>
    new Promise<void>((resolve) => {
      let done = false;
      let lastT = -1;
      let stallT = 0;
      const timers: number[] = [];
      const finish = () => {
        if (done) return;
        done = true;
        endStep = null;
        timers.forEach((t) => window.clearTimeout(t));
        window.clearInterval(watch);
        video.onended = null;
        video.onerror = null;
        video.classList.remove('on');
        cap.classList.remove('on');
        fancy.classList.remove('on');
        beatEl.classList.remove('on');
        veil.classList.remove('on');
        cancelAnimationFrame(beatRaf);
        video.pause();
        resolve();
      };
      endStep = finish;
      // timed beats follow the clip's own clock (a slow start never desyncs them), then run on into the hold
      let beatRaf = 0;
      let endedAt = 0;
      let shown: CutsceneBeat | null = null;
      let typed = -1;
      const beatB = beatEl.querySelector('b') as HTMLElement;
      const beatS = beatEl.querySelector('span') as HTMLElement;
      const tickBeats = () => {
        if (done) return;
        const t = video.ended || endedAt ? (video.duration || 0) + (performance.now() - (endedAt || performance.now())) / 1000 : video.currentTime;
        const b = (s.beats ?? []).find((x) => t >= x.at && t < x.until) ?? null;
        if (b !== shown) {
          shown = b;
          typed = -1;
          beatEl.classList.remove('on');
          if (b) {
            beatEl.className = `vcs-beat ${b.kind}`;
            beatB.textContent = b.kind === 'mystery' ? '' : b.text;
            beatS.textContent = b.sub ?? '';
            // snap (no fade) to the new beat's state: a mystery whisper only fades up once its line is typed out
            beatS.style.transition = 'none';
            beatS.style.opacity = b.kind === 'mystery' ? '0' : '1';
            void beatEl.offsetWidth;
            beatS.style.transition = 'opacity 1.4s ease';
            beatEl.classList.add('on');
          }
          veil.classList.toggle('on', !!b && b.kind === 'mystery');
        }
        if (b && b.kind === 'mystery') {
          // typed out slowly; the trailing dots keep crawling in, then the whisper underneath fades up
          const n = Math.min(b.text.length, Math.floor((t - b.at) * (b.cps ?? 9)));
          if (n !== typed) {
            typed = n;
            beatB.innerHTML = '';
            beatB.textContent = b.text.slice(0, n);
            beatB.appendChild(document.createElement('i'));
            if (n >= b.text.length) beatS.style.opacity = '1';
          }
        }
        beatRaf = requestAnimationFrame(tickBeats);
      };
      if (s.beats?.length) beatRaf = requestAnimationFrame(tickBeats);
      (cap.querySelector('b') as HTMLElement).textContent = s.caption ?? '';
      (cap.querySelector('span') as HTMLElement).textContent = s.sub ?? '';
      video.onended = s.holdEnd
        ? () => {
            endedAt = performance.now();
            timers.push(window.setTimeout(finish, (s.holdEnd ?? 0) * 1000));
          }
        : finish;
      video.onerror = finish;
      video.oncanplaythrough = startBackground;
      const start = () => {
        const p = video.play();
        if (p) {
          p.catch(() => {
            if (done) return;
            // autoplay with sound refused (no recent gesture): play muted rather than not at all
            video.muted = true;
            video.play().catch(() => undefined);
          });
        }
      };
      video.muted = false;
      video.src = s.src;
      video.load(); // explicit load: assigning src alone could leave the element idle (never requested the file)
      start();
      video.classList.add('on');
      if (s.caption) timers.push(window.setTimeout(() => cap.classList.add('on'), 700));
      if (s.fancy) {
        const f = s.fancy;
        fancy.innerHTML = `${f.kicker ? `<span class="k">${f.kicker}</span>` : ''}<div class="t"></div>${f.lines.map(() => '<div class="l"></div>').join('')}`;
        (fancy.querySelector('.t') as HTMLElement).textContent = f.title;
        const ls = fancy.querySelectorAll<HTMLElement>('.l');
        // lines are trusted strings from the game; *word* marks a highlighted word
        f.lines.forEach((line, i) => {
          ls[i].innerHTML = line.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string).replace(/\*(.+?)\*/g, '<em>$1</em>');
        });
        timers.push(window.setTimeout(() => fancy.classList.add('on'), f.at * 1000));
        ls.forEach((el, i) => timers.push(window.setTimeout(() => el.classList.add('on'), (f.at + 0.7 + i * 1.1) * 1000)));
      }
      // stall guard: nothing loaded after 3 s -> reload once; no progress for 12 s -> move on
      let retried = false;
      const watch = window.setInterval(() => {
        // paused by the browser / OS (call, notification, background tab): pick it back up
        if (video.paused && !video.ended && video.readyState >= 2) start();
        if (video.currentTime !== lastT) {
          lastT = video.currentTime;
          stallT = 0;
        } else if (!video.paused || video.readyState < 3) {
          stallT += 0.5;
          if (!retried && stallT >= 3 && video.readyState === 0) {
            retried = true;
            video.load();
            start();
          }
          if (stallT >= 12) finish();
        }
      }, 500);
    });

  const runCard = (s: Extract<CutsceneStep, { kind: 'card' }>) =>
    new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        endStep = null;
        window.clearTimeout(t0);
        window.clearTimeout(t1);
        card.classList.remove('on');
        window.setTimeout(resolve, 450);
      };
      endStep = finish;
      (card.querySelector('b') as HTMLElement).textContent = s.text;
      (card.querySelector('span') as HTMLElement).textContent = s.sub ?? '';
      const t0 = window.setTimeout(() => !done && card.classList.add('on'), 30);
      const t1 = window.setTimeout(finish, s.seconds * 1000);
    });

  return (async () => {
    for (const s of steps) {
      if (skipped) break;
      if (s.kind === 'video') await runVideo(s);
      else await runCard(s);
    }
    window.clearInterval(padTimer);
    skipped = true; // nothing left to skip
    skipHint.classList.remove('on');
    video.removeAttribute('src');
    video.load();
    buffers.forEach((b) => {
      b.removeAttribute('src');
      b.load();
    });
    if (opts.loadingScreen === false) {
      window.removeEventListener('keydown', onKey, true);
      root.style.transition = 'opacity .4s ease';
      root.style.opacity = '0';
      await sleep(400);
      root.remove();
      return;
    }
    // LOADING: hold until the stage assets are in (and at least a beat, so it never just flickers)
    cap.style.display = 'none';
    card.style.display = 'none';
    load.classList.add('on');
    const minMs = (opts.minLoadingSeconds ?? 1.6) * 1000;
    const t0 = performance.now();
    startBackground();
    let loaded = false;
    (loading ?? Promise.resolve()).then(
      () => (loaded = true),
      () => (loaded = true)
    );
    // the same page as the stage's own loading screen, which goes on from where this one ends
    const view = new LoadingView(opts.loadingTitle ?? 'STAGE 1-1');
    const canvas = load.querySelector('canvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    for (;;) {
      const el = performance.now() - t0;
      const w = Math.min(1600, Math.round(window.innerWidth * Math.min(1.5, window.devicePixelRatio || 1)));
      const h = Math.round((w * window.innerHeight) / Math.max(1, window.innerWidth));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (ctx) view.draw(ctx, w, h, 0.6 * (1 - Math.exp(-el / minMs)));
      if (loaded && el >= minMs) break;
      if (el > 45000) break; // never trap the player on a broken network
      await new Promise((r) => requestAnimationFrame(r));
    }
    window.removeEventListener('keydown', onKey, true);
    root.remove();
  })();
}
