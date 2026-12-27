/**
 * The opening film: the three injured dragons fly over the Himalayas and land in Kathmandu, then the title screen
 * appears out of its last picture (title-bg.jpg shows the same scene). It runs inside the title screen, between the
 * backdrop and the logo; `filming` on the screen keeps logo, button and fighters away until the film's last second.
 *
 * Browsers refuse sound before the first tap or key press: the film then runs silently and that first press turns its
 * sound on; any other press skips it. A film that does not start or gets stuck is left out.
 */
export const TITLE_FILM_URL = '/video/title_dragons.mp4';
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
  v.volume = 0.85;
  v.src = TITLE_FILM_URL;
  v.load();
  return v;
}

export interface TitleFilm {
  /** a tap / key / button press; false once the film is over and the press belongs to the title screen.
   *  `real` = made by the player's hand (a controller press does not count for the browser's sound rule) */
  press(real: boolean): boolean;
}

export function runTitleFilm(screen: HTMLElement, video: HTMLVideoElement, opts: { muted: boolean; onEnd: () => void }): TitleFilm {
  screen.classList.add('filming', 'film-on');
  const hint = document.createElement('div');
  hint.className = 'tap-sound-hint title-film-hint';
  screen.append(video, hint);
  let revealed = false;
  let over = false;
  let silenced = false; // muted by the browser, not by the player
  let started = false;
  let last = 0;
  let still = 0;
  const say = () => (hint.textContent = silenced ? 'TAP / CLICK FOR SOUND' : 'SKIP ▶');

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
    screen.classList.remove('film-on');
    opts.onEnd();
    window.setTimeout(() => {
      video.pause();
      video.remove();
      video.removeAttribute('src');
      video.load(); // gives the decoder back (phones have few)
    }, quick ? 500 : 1600);
  };
  const play = () => {
    video.play()?.catch(() => {
      if (over || video.muted) return;
      silenced = true;
      video.muted = true;
      say();
      video.play()?.catch(() => end(true));
    });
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
  video.muted = opts.muted;
  say();
  play();

  return {
    press(real) {
      if (over || revealed) {
        end();
        return false;
      }
      if (silenced && real) {
        silenced = false;
        video.muted = false;
        say();
        play();
        return true;
      }
      end(true);
      return true;
    },
  };
}
