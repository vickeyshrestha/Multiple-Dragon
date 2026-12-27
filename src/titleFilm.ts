/**
 * The opening film: the three injured dragons fly over the Himalayas and land in Kathmandu, then the title screen
 * appears out of its last picture (title-bg.jpg shows the same scene). It runs inside the title screen, between the
 * backdrop and the logo; `filming` on the screen keeps logo, button and fighters away until the film's last second.
 *
 * The film has no sound of its own: the title song plays over it. Browsers refuse the song before the first tap or key
 * press; that press starts it (audio.ts). The film cannot be skipped: until its end no press reaches the title screen.
 * It is shown as on a Sony Trinitron (`.film-crt` over it, style.css), whatever screen filter the player has chosen.
 * Only a film that does not start or gets stuck is left out.
 */
export const TITLE_FILM_URL = '/video/title_dragons.mp4?v=2';
/** the logo starts to appear this long before the film ends (s) */
export const REVEAL_LEAD = 1.3;
const START_PATIENCE = 3;
const STALL_PATIENCE = 2.5;

export function prepareTitleFilm(): HTMLVideoElement {
  const v = document.createElement('video');
  v.className = 'title-film';
  v.preload = 'auto';
  v.playsInline = true;
  v.setAttribute('webkit-playsinline', '');
  v.disablePictureInPicture = true;
  v.muted = true; // also what lets it start without a tap
  v.src = TITLE_FILM_URL;
  v.load();
  return v;
}

export interface TitleFilm {
  /** a tap / key / button press: true while the film runs (nothing happens), false once the title screen may have it.
   *  `real` = made by the player's hand: starts a song the browser held back, so the hint for it goes */
  press(real: boolean): boolean;
}

export function runTitleFilm(screen: HTMLElement, video: HTMLVideoElement, opts: { songWaiting: boolean }): TitleFilm {
  screen.classList.add('filming', 'film-on');
  const hint = document.createElement('div');
  hint.className = 'tap-sound-hint title-film-hint';
  hint.textContent = 'TAP / CLICK FOR SOUND';
  const crt = document.createElement('div');
  crt.className = 'film-crt';
  screen.append(video, crt);
  if (opts.songWaiting) screen.append(hint);
  let revealed = false;
  let over = false;
  let started = false;
  let last = 0;
  let still = 0;

  const reveal = () => {
    if (revealed) return;
    revealed = true;
    screen.classList.remove('filming');
    screen.classList.add('from-film');
    hint.remove();
  };
  const end = (quick = false) => {
    if (over) return;
    over = true;
    window.clearInterval(watch);
    reveal();
    if (quick) screen.classList.add('film-quick');
    video.classList.add('gone');
    crt.classList.add('gone');
    screen.classList.remove('film-on');
    window.setTimeout(() => {
      video.pause();
      video.remove();
      crt.remove();
      video.removeAttribute('src');
      video.load(); // gives the decoder back (phones have few)
    }, quick ? 500 : 1600);
  };
  const play = () => {
    video.play()?.catch(() => end(true));
  };

  const tick = 0.2;
  const watch = window.setInterval(() => {
    if (!screen.isConnected) return end(true); // another screen took over
    if (document.hidden) return;
    const t = video.currentTime;
    if (t > last) {
      started = true;
      still = 0;
      last = t;
    } else still += tick;
    if (video.ended) return end();
    if (video.duration && t >= video.duration - REVEAL_LEAD) reveal();
    if (still > (started ? STALL_PATIENCE : START_PATIENCE)) return end(true);
    if (video.paused && started) play(); // the phone paused it (a call, another app)
  }, tick * 1000);
  video.onended = () => end();
  video.onerror = () => end(true);
  play();

  return {
    press(real) {
      if (real) hint.remove();
      return !over;
    },
  };
}
