import { LEAN_PICTURES } from './picturePool';

// Audio Engine: Uploaded MP3 background music + Web Audio API combat SFX

/** Every background-music slot (stages, boss fights, intro, credit roll), mapped to the original soundtrack files. */
type MusicKey =
  | 'intro'
  | 'stage1'
  | 'stage2'
  | 'stage3'
  | 'stage4'
  | 'stage5'
  | 'boss1'
  | 'boss2'
  | 'boss3'
  | 'boss4'
  | 'broccoli'
  | 'quesadilla1'
  | 'quesadilla2'
  | 'shmup'
  | 'shmupBoss'
  | 'contra'
  | 'ending';
/** Global background-music loudness multiplier (+20%). */
const BGM_GAIN = 1.2;

/** recorded combat / voice / weather one-shots */
const SFX = {
  punch: '/audio/sfx/punch.mp3',
  football: '/audio/sfx/football_impact.mp3',
  menDead: '/audio/sfx/men_dead.mp3',
  girlDead: '/audio/sfx/girl_dead.mp3',
  thunder: '/audio/sfx/thunder.mp3',
  thunder2: '/audio/sfx/thunder2.mp3',
  rain: '/audio/sfx/rain.mp3',
  dog: '/audio/sfx/dog.mp3',
  cat: '/audio/sfx/cat.mp3',
  metal: '/audio/sfx/metal_hit.mp3',
  shotgun: '/audio/sfx/shotgun_blast.mp3',
  cannon: '/audio/sfx/cannon_fire.m4a',
} as const;
/** recorded one-shots that start with dead air (or a soft whoosh) before the hit: played from the attack */
const AudioEngineTrim = new Set<string>([...Object.values(SFX).filter((u) => u !== SFX.rain), '/audio/go_speech.mp3']);
const MUSIC: Record<MusicKey, { src: string; volume: number }> = {
  intro: { src: '/audio/intro.mp3', volume: 0.55 },
  stage1: { src: '/audio/stage1_maryo.mp3', volume: 0.66 }, // Cob Web - Maryo Ni Maryo Ni (mixed ~4 dB softer than bgm.mp3)
  stage2: { src: '/audio/stage2.mp3', volume: 0.45 },
  stage3: { src: '/audio/stage3.mp3', volume: 0.45 },
  stage4: { src: '/audio/stage2.mp3', volume: 0.45 }, // Final Stage (Chitwan) shares the Pokhara theme
  stage5: { src: '/audio/bgm.mp3', volume: 0.42 }, // True Final Stage (Himalayas): the old Stage 1 theme
  boss1: { src: '/audio/boss.mp3', volume: 0.5 },
  boss2: { src: '/audio/boss.mp3', volume: 0.5 },
  boss3: { src: '/audio/boss.mp3', volume: 0.5 },
  boss4: { src: '/audio/boss.mp3', volume: 0.5 },
  broccoli: { src: '/audio/stage5.mp3', volume: 0.48 }, // icy-cave Broccoli fight keeps the True Final Stage theme
  quesadilla1: { src: '/audio/quesadilla_miniboss.mp3', volume: 0.5 }, // first Quesadilla encounter
  quesadilla2: { src: '/audio/boss.mp3', volume: 0.5 }, // two-headed Quesadilla
  ending: { src: '/audio/ending.mp3', volume: 0.45 },
  shmup: { src: '/audio/stage1_2.mp3', volume: 0.45 }, // Stage 1-2 aerial pursuit
  shmupBoss: { src: '/audio/stage1_2_boss.mp3', volume: 0.48 }, // Stage 1-2 Alienship fight
  contra: { src: '/audio/stage2_2.mp3', volume: 0.45 }, // Stage 2-2 Phewa Jurassic Run (dark synthwave)
};

/** a twentieth of a second of nothing (8 kHz, 8 bit) */
const SILENCE = `data:audio/wav;base64,${btoa('RIFF\xb4\x01\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x40\x1f\x00\x00\x40\x1f\x00\x00\x01\x00\x08\x00data\x90\x01\x00\x00' + '\x80'.repeat(400))}`;
const SHMUP_BLAST_URL = '/audio/shmup_explosion.wav';

/** the finale's crowd: how loud, and how many seconds two rounds of the recording overlap */
const CROWD_LEVEL = 0.42;
export const CROWD_BLEND = 4;
/** equal power: together the two rounds stay as loud as one */
const CROWD_FADE_IN = Float32Array.from({ length: 33 }, (_, i) => Math.sin((i / 32) * Math.PI * 0.5));
const CROWD_FADE_OUT = Float32Array.from({ length: 33 }, (_, i) => Math.cos((i / 32) * Math.PI * 0.5));
/** one round: it begins up to 8 s into the recording and leaves out its last, dying 1.5 s (rnd = 0..1) */
export function crowdRound(duration: number, rnd: number): { offset: number; length: number } {
  const offset = 0.2 + rnd * Math.min(8, duration * 0.2);
  return { offset, length: Math.max(CROWD_BLEND * 2 + 0.5, duration - 1.5 - offset) };
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private tracks = new Map<MusicKey, HTMLAudioElement>();
  /** Boss-fight track currently overriding the stage BGM (null = stage music). */
  private bossKey: MusicKey | null = null;
  private voiceBuffers = new Map<string, AudioBuffer>();
  private voiceLoading = new Map<string, Promise<AudioBuffer | null>>();
  private intentionallyPaused = true;
  public muted = false;
  public bossMode = false;
  public miniBossMode = false;
  public introMode = false;
  public endingMode = false;
  public currentStage: 1 | 2 | 3 | 4 | 5 = 1;
  /** Mobile/touch devices: music + SFX are always ON (no mute toggle). */
  public readonly isMobile: boolean =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window) &&
    Math.min(window.innerWidth, window.innerHeight) < 900;
  private primed = false;

  constructor() {
    if (this.isMobile) this.muted = false;
    if (typeof navigator !== 'undefined') {
      // iOS 17+: treat the game as media playback so Web Audio SFX are not silenced
      // by the ringer switch or by the background-music <audio> element.
      const nav = navigator as unknown as { audioSession?: { type: string } };
      try {
        if (nav.audioSession) nav.audioSession.type = 'playback';
      } catch {
        /* ignore */
      }
    }
    if (typeof window !== 'undefined') {
      // Mobile browsers only allow audio playback started inside a user gesture.
      // Keep listening on every gesture so any blocked track is (re)started immediately.
      const unlock = (e: Event) => this.unlockAllAudio(e);
      // touch: Chrome / Safari only count pointerup / touchend as the audio-unlocking gesture, not a touch pointerdown
      for (const evt of ['pointerdown', 'pointerup', 'touchend', 'keydown']) {
        window.addEventListener(evt, unlock, { capture: true, passive: true });
      }
      // music watchdog: a streamed track can stall or error out on a flaky mobile connection, or get paused by the
      // OS (audio focus, a call, a notification) and then never come back. Re-check the wanted track every 1.5 s.
      window.setInterval(() => this.musicWatchdog(), 1500);
      window.setInterval(() => this.sampleGoodPos(), 500);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !this.muted && !this.intentionallyPaused) {
          const active = this.getActiveTrack();
          if (active && active.paused) {
            void active.play().catch(() => {});
          }
        }
      });
    }
  }

  /** The track the game last started on purpose (null after an explicit stop): the only one the watchdog revives. */
  private wanted: HTMLAudioElement | null = null;
  private wdTime = -1;
  private wdStall = 0;

  private want(el: HTMLAudioElement | null): void {
    this.wanted = el;
    this.wdTime = -1;
    this.wdStall = 0;
    this.goodPos = -1;
  }

  /** Last position the wanted track was seen playing at (and when): a crashed media element reports ~0 */
  private goodPos = -1;
  private goodAt = 0;
  private sampleGoodPos(): void {
    const el = this.wanted;
    if (!el || el.paused || el.readyState < 2 || el.error) return;
    const t = el.currentTime;
    // only a moving clock (or a loop wrap near the end) counts: a crashed element sits frozen / reset near 0
    const wrap = Number.isFinite(el.duration) && this.goodPos > el.duration - 3;
    if (this.goodPos >= 0 && t <= this.goodPos && !wrap) return;
    this.goodPos = t;
    this.goodAt = performance.now();
  }

  /** After a GPU / media reset (phones under memory pressure): wake the audio context and bring the wanted music
   *  track back, re-fetching it if the reset broke the stream. */
  /** ?diag=1 overlay: audio context + wanted music track state */
  public diagnostics(): string {
    const el = this.wanted;
    const tr = el ? `${el.paused ? 'PAUSED' : 'play'} rs${el.readyState} t${el.currentTime.toFixed(1)}${el.error ? ' ERR' + el.error.code : ''}` : 'none';
    return `audio ctx:${this.ctx?.state ?? 'none'} muted:${this.muted} music:${tr} reloads:${this.wdReloads} replays:${this.wdReplays}`;
  }

  /**
   * After a GPU process crash (iOS Safari: the "glitch" that wipes every canvas) WebKit's media playback dies with it:
   * the <audio> elements keep saying "playing" with a frozen clock and the AudioContext goes silent while still
   * reporting "running". Patching them is not enough, so throw them all away: fresh music elements (the wanted one
   * picks up where it was), a fresh AudioContext, and re-prime everything on the next tap (iOS blocks play()
   * outside a gesture, and the player is always tapping in a fight).
   */
  public recoverMusic(): void {
    // rebuild now (works when iOS still allows it) and again on the next tap: a new AudioContext / <audio> started
    // outside a tap stays suspended / silent on iOS ("ctx:suspended" after a crash), one made inside a tap plays
    this.rebuildAudio();
    this.rebuildOnTap = true;
  }

  private rebuildOnTap = false;

  private rebuildAudio(): void {
    const old = this.wanted;
    let wantedKey: MusicKey | null = null;
    let at = 0;
    for (const [k, el] of this.tracks) {
      if (el === old) {
        wantedKey = k;
        at = el.currentTime;
        // the crashed element's clock is reset or frozen: carry on from the last good sample plus the time since
        if (this.goodPos >= 0) {
          const est = this.goodPos + (this.intentionallyPaused ? 0 : (performance.now() - this.goodAt) / 1000);
          if (est > at + 1) at = est;
          const dur = el.duration;
          if (Number.isFinite(dur) && dur > 1) at %= dur;
        }
      }
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        /* already gone */
      }
    }
    this.tracks.clear();
    this.parked.clear();
    this.specialImpactLoop = null;
    this.blastBarrageVoices = [];
    const oldCtx = this.ctx;
    this.ctx = null;
    if (oldCtx && oldCtx.state !== 'closed') void oldCtx.close().catch(() => {});
    this.primed = false;
    this.ensureCtx();
    if (!wantedKey) {
      this.want(null);
      return;
    }
    const el = this.track(wantedKey);
    el.preload = 'auto';
    try {
      el.currentTime = at;
    } catch {
      /* not seekable yet */
    }
    if (at > 0) el.addEventListener('loadedmetadata', () => { try { if (el.currentTime < 0.5) el.currentTime = at; } catch { /* ignore */ } }, { once: true });
    this.want(el);
    // a synthetic good sample: the second rebuild (on the next tap) carries on from here, not from the new element's 0
    this.goodPos = at;
    this.goodAt = performance.now();
    if (this.muted || this.intentionallyPaused) return;
    el.muted = false;
    void el.play().catch(() => {}); // blocked: the next tap (unlockAllAudio, primed reset above) starts it
  }

  private musicWatchdog(): void {
    const el = this.wanted;
    if (!el || this.muted || this.intentionallyPaused || (typeof document !== 'undefined' && document.hidden)) return;
    if (el !== this.getActiveTrack()) return;
    const reload = () => {
      this.wdReloads++;
      // carry on from the last position it was heard playing (a re-fetched element starts at 0 until it can seek)
      const t = this.goodPos >= 0 ? this.goodPos : el.currentTime;
      const src = el.currentSrc || el.src;
      el.src = src;
      el.load();
      if (t > 0.5) {
        el.addEventListener('loadedmetadata', () => {
          try {
            el.currentTime = t;
          } catch {
            /* not seekable */
          }
        }, { once: true });
      }
      void el.play().catch(() => {});
    };
    if (el.error) {
      reload(); // network / decode error: re-fetch the stream and carry on
      return;
    }
    if (el.paused) {
      this.wdReplays++;
      el.muted = false;
      void el.play().catch(() => {}); // blocked: unlockAllAudio retries on the next tap
      return;
    }
    // Playing but the clock isn't moving. While the element still has data to play (readyState >= 3) that is just a
    // busy page (a phone setting up a stage reads a stale clock), not a stall. A stream that is really out of data is
    // only re-fetched after a long wait: re-fetching restarts its download, and a short timer kept restarting the
    // stage BGM over and over on phones.
    const now = performance.now();
    const real = this.wdLast > 0 ? Math.min(3, (now - this.wdLast) / 1000) : 0;
    this.wdLast = now;
    if (el.readyState >= 3 || el.currentTime !== this.wdTime) {
      this.wdStall = 0;
      this.wdTime = el.currentTime;
      return;
    }
    this.wdStall += real;
    if (this.wdStall >= 12) {
      this.wdStall = 0;
      reload();
    }
  }

  private wdLast = 0;
  private wdReloads = 0;
  private wdReplays = 0;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    // iOS moves the context to 'interrupted' (not just 'suspended') when <audio> music starts,
    // a call comes in, or the app is backgrounded — resume from any non-running state.
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** For the graphic-novel stories, which mixes its own voices and weather (null while muted). */
  public novelContext(): AudioContext | null {
    return this.ensureCtx();
  }

  private createBgmTrack(src: string, volume: number, fallbackSrc?: string): HTMLAudioElement {
    const el = new Audio(src);
    el.loop = true;
    el.volume = volume;
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    if (fallbackSrc) {
      el.addEventListener('error', () => {
        if (!el.src.endsWith(fallbackSrc)) {
          el.src = fallbackSrc;
        }
      });
    }
    el.addEventListener('ended', () => {
      if (!this.muted && !this.intentionallyPaused && el === this.getActiveTrack()) {
        el.currentTime = 0;
        void el.play().catch(() => {});
      }
    });
    return el;
  }

  /** iPhones: tracks that hold a moment of silence instead of their music. Every track has to be played once inside a
   *  tap to be allowed later, and doing that with the music itself kept 17 songs buffered (75 MB) for the whole game. */
  private parked = new Set<HTMLAudioElement>();

  private park(el: HTMLAudioElement): void {
    if (this.parked.has(el)) return;
    el.pause();
    this.parked.add(el);
    el.src = SILENCE;
  }

  private track(key: MusicKey, forUnlock = false): HTMLAudioElement {
    let el = this.tracks.get(key);
    if (!forUnlock && el && this.parked.delete(el)) el.src = MUSIC[key].src;
    if (!el) {
      const silent = forUnlock && LEAN_PICTURES;
      el = this.createBgmTrack(silent ? SILENCE : MUSIC[key].src, Math.min(1, MUSIC[key].volume * BGM_GAIN * this.musicDuck));
      if (key !== 'intro') el.preload = 'metadata'; // stream on demand: 13 tracks are too much to prefetch on mobile
      if (silent) this.parked.add(el);
      this.tracks.set(key, el);
    }
    return el;
  }

  private stageKey(stage: 1 | 2 | 3 | 4 | 5 = this.currentStage): MusicKey {
    return (`stage${stage}` as MusicKey);
  }

  private ensureIntroBgm(): HTMLAudioElement {
    return this.track('intro');
  }

  private ensureEndingBgm(): HTMLAudioElement {
    return this.track('ending');
  }

  private ensureStageBgm(): HTMLAudioElement {
    return this.track(this.stageKey());
  }

  public resumeIfNeeded(): void {
    if (this.muted || this.intentionallyPaused) return;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  /** Track that should currently be audible, or null when music is intentionally stopped. */
  private getActiveTrack(): HTMLAudioElement | null {
    if (this.muted || this.intentionallyPaused) return null;
    if (this.endingMode) return this.ensureEndingBgm();
    if (this.introMode) return this.ensureIntroBgm();
    if (this.bossKey) return this.track(this.bossKey);
    return this.ensureStageBgm();
  }

  /**
   * Called on every user gesture. Resumes the AudioContext (SFX), primes all music
   * elements once so later programmatic play() calls are allowed on iOS/Android,
   * and restarts the active track if the browser blocked it earlier.
   */
  public unlockAllAudio(e?: Event): void {
    if (this.muted) return;
    // after a GPU process crash: rebuild inside a real tap (touchend / pointerup / key), never a touch-down
    if (this.rebuildOnTap && e && e.type !== 'pointerdown') {
      this.rebuildOnTap = false;
      this.rebuildAudio();
    }
    const active = this.getActiveTrack();
    if (this.primed && this.ctx?.state === 'running' && (!active || !active.paused)) {
      return;
    }
    const ctx = this.ensureCtx();
    if (ctx && !this.primed) {
      try {
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        /* ignore */
      }
    }
    if (!this.primed) {
      this.primed = true;
      // iOS only allows speechSynthesis after a speak() inside a user gesture: prime with a silent utterance
      try {
        if ('speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance(' ');
          u.volume = 0;
          window.speechSynthesis.speak(u);
        }
      } catch {
        /* ignore */
      }
      const all = (Object.keys(MUSIC) as MusicKey[]).map((k) => this.track(k, true));
      for (const el of all) {
        if (el === active || !el.paused) continue;
        el.muted = true;
        void el
          .play()
          .then(() => {
            if (el !== this.getActiveTrack()) {
              el.pause();
            }
            el.muted = this.muted;
          })
          .catch(() => {
            el.muted = this.muted;
          });
      }
    }
    if (active) {
      active.muted = false;
      if (active.paused) void active.play().then(() => this.ensureCtx()).catch(() => {});
    }
  }

  /** The prologue is on: no game music until the stage or the menu asks for its own (not even when M unmutes). */
  private storyMode = false;
  public beginStory(): void {
    this.stopMusic();
    this.storyMode = true;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    const active = this.endingMode
      ? this.ensureEndingBgm()
      : this.introMode
        ? this.ensureIntroBgm()
        : this.bossKey
          ? this.track(this.bossKey)
          : this.ensureStageBgm();
    for (const el of this.tracks.values()) el.muted = this.muted;
    if (!this.muted) {
      this.unlockAllAudio();
      if (active.paused && !this.storyMode) {
        this.intentionallyPaused = false;
        void active.play().catch(() => {});
      }
    }
    return this.muted;
  }

  public isIntroPlaying(): boolean {
    const el = this.tracks.get('intro');
    return !!el && !el.paused;
  }

  playIntroMusic(): void {
    this.storyMode = false;
    this.introMode = true;
    this.bossMode = false;
    this.miniBossMode = false;
    this.bossKey = null;
    this.intentionallyPaused = false;
    this.endingMode = false;
    const intro = this.ensureIntroBgm();
    this.pauseAllBgmTracks(intro);
    this.want(intro);
    intro.muted = this.muted;
    if (!this.muted && intro.paused) {
      void intro.play().catch(() => {});
    }
  }

  stopIntroMusic(): void {
    this.introMode = false;
    const intro = this.tracks.get('intro');
    if (intro && this.wanted === intro) this.want(null);
    if (intro) {
      intro.pause();
      intro.currentTime = 0;
    }
  }

  private pauseAllBgmTracks(except?: HTMLAudioElement | null): void {
    for (const tr of this.tracks.values()) {
      if (tr !== except && !tr.paused) {
        tr.pause();
      }
    }
  }

  /** `fromStart`: a fresh stage start (New Game / stage select / Main Menu -> stage) rewinds the stage BGM too;
   *  mid-stage returns to it (after a mini-boss, a revive) keep its position. */
  startMusic(stage: 1 | 2 | 3 | 4 | 5 = this.currentStage, fromStart = false): void {
    this.storyMode = false;
    this.stopIntroMusic();
    this.stopEndingMusic();
    this.currentStage = stage;
    this.bossMode = false;
    this.miniBossMode = false;
    this.bossKey = null;
    this.intentionallyPaused = false;
    // Every track that is not the new stage BGM restarts from the top next time it plays
    const keep = this.stageKey(stage);
    for (const [k, el] of this.tracks) {
      if (k === keep) continue;
      el.pause();
      if (LEAN_PICTURES) this.park(el);
      else el.currentTime = 0;
    }
    if (LEAN_PICTURES) this.dropLongVoices();
    const active = this.ensureStageBgm();
    this.pauseAllBgmTracks(active);
    if (fromStart) {
      active.pause();
      active.currentTime = 0;
    }
    this.want(active);
    active.muted = this.muted;
    if (!this.muted && active.paused) {
      void active.play().catch(() => {});
    }
  }

  playEndingMusic(): void {
    this.storyMode = false;
    this.stopIntroMusic();
    this.bossMode = false;
    this.miniBossMode = false;
    this.bossKey = null;
    this.endingMode = true;
    this.intentionallyPaused = false;
    const end = this.ensureEndingBgm();
    this.pauseAllBgmTracks(end);
    this.want(end);
    end.muted = this.muted;
    end.currentTime = 0;
    if (!this.muted) {
      void end.play().catch(() => {});
    }
  }

  stopEndingMusic(): void {
    this.endingMode = false;
    const end = this.tracks.get('ending');
    if (end && this.wanted === end) this.want(null);
    if (end) {
      end.pause();
      end.currentTime = 0;
    }
  }

  /**
   * Boss-fight music for the current stage. Stage 5: miniBoss = first Quesadilla encounter, otherwise the
   * two-headed Quesadilla (second encounter). The icy-cave Broccoli fight uses playBroccoliBossMusic().
   */
  playBossMusic(miniBoss = false): void {
    const st = this.currentStage;
    const key: MusicKey = st === 5 ? (miniBoss ? 'quesadilla1' : 'quesadilla2') : (`boss${st}` as MusicKey);
    this.playBossTrack(key, miniBoss);
  }

  /** Stage 1-2 aerial shmup: flight BGM, or the Alienship fight track. */
  playShmupMusic(boss: boolean): void {
    void this.getVoiceBuffer(SHMUP_BLAST_URL); // warm the plane-blast sample before the first kill
    this.currentStage = 1;
    this.playBossTrack(boss ? 'shmupBoss' : 'shmup', !boss);
  }

  /** True Final Stage boss: Broccoli under the icy cave. */
  playBroccoliBossMusic(): void {
    this.currentStage = 5;
    this.playBossTrack('broccoli', false);
  }

  /** Stage 2-2 run & gun: the run theme, the first-Quesadilla theme for the Vajra-Nag mid-boss, boss2 for the final boss */
  playContraMusic(boss: boolean | 'mid'): void {
    this.currentStage = 2;
    if (boss === 'mid') this.playBossTrack('quesadilla1', true);
    else this.playBossTrack(boss ? 'boss2' : 'contra', !boss);
  }

  private playBossTrack(key: MusicKey, miniBoss: boolean): void {
    this.storyMode = false;
    this.introMode = false;
    this.endingMode = false;
    this.bossMode = !miniBoss;
    this.miniBossMode = miniBoss;
    this.bossKey = key;
    this.intentionallyPaused = false;
    const boss = this.track(key);
    this.pauseAllBgmTracks(boss);
    this.want(boss);
    boss.muted = this.muted;
    boss.currentTime = 0;
    if (!this.muted) {
      void boss.play().catch(() => {});
    }
  }

  stopMusic(): void {
    this.intentionallyPaused = true;
    this.bossMode = false;
    this.miniBossMode = false;
    this.bossKey = null;
    this.endingMode = false;
    this.introMode = false;
    this.want(null);
    this.pauseAllBgmTracks(null);
  }

  private sfxPreloaded = false;
  private specialImpactLoop: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private specialImpactLoopWanted = false;
  /** Level 1/2 ground-blast barrage: overlapping one-shots of the explosion clip. */
  private blastBarrageTimer: ReturnType<typeof setTimeout> | null = null;
  private blastBarrageVoices: Array<{ src: AudioBufferSourceNode; gain: GainNode }> = [];

  private preloadSfx(): void {
    if (this.sfxPreloaded) return;
    this.sfxPreloaded = true;
    const urls = [
      '/audio/hit_effect.mp3',
      SFX.punch,
      SFX.football,
      SFX.menDead,
      SFX.girlDead,
      SFX.thunder,
      SFX.thunder2,
      SFX.dog,
      SFX.cat,
      SFX.shotgun,
      SFX.cannon,
      SFX.metal,
      '/audio/police2.mp3',
      '/audio/vickey_whistle.mp3',
      '/audio/vickey_laugh.mp3',
      '/audio/khukri.wav',
      '/audio/khukriblood.wav',
      '/audio/itemPick.wav',
      '/audio/StageClear.wav',
      '/audio/fight.mp3',
      '/audio/special_sedan_arrive.mp3',
      '/audio/special_sedan_fire.mp3',
      '/audio/special_jet_arrive.mp3',
      '/audio/special_jet_fire.mp3',
      '/audio/special_jet_impact.mp3',
      '/audio/special_ground_explosion.mp3',
      '/audio/go_speech.mp3',
    ];
    for (const u of urls) {
      void this.getVoiceBuffer(u);
    }
  }

  /** recorded one-shots with dead air (or a soft whoosh) before the hit: playback starts right at the attack */
  private leadIns = new WeakMap<AudioBuffer, number>();
  /** seconds to skip at the start of a clip: 10 ms before it first reaches 10% of its peak (measured once per clip) */
  private sfxLeadIn(url: string, buf: AudioBuffer): number {
    if (!AudioEngineTrim.has(url)) return 0;
    const known = this.leadIns.get(buf);
    if (known !== undefined) return known;
    const d = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < d.length; i++) {
      const v = Math.abs(d[i]);
      if (v > peak) peak = v;
    }
    let at = 0;
    const th = peak * 0.1;
    for (let i = 0; i < d.length; i++) {
      if (Math.abs(d[i]) >= th) {
        at = i;
        break;
      }
    }
    const lead = Math.max(0, at / buf.sampleRate - 0.01);
    this.leadIns.set(buf, lead);
    return lead;
  }

  private playSfxBuffer(url: string, volume = 1.0, maxDurationSec?: number): boolean {
    if (this.muted) return false;
    const ctx = this.ensureCtx();
    if (!ctx) return false;
    this.preloadSfx();
    const cached = this.voiceBuffers.get(url);
    if (cached) {
      const src = ctx.createBufferSource();
      src.buffer = cached;
      src.loop = false;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0, this.sfxLeadIn(url, cached));
      if (maxDurationSec !== undefined) {
        src.stop(ctx.currentTime + maxDurationSec);
      }
      return true;
    }
    void this.getVoiceBuffer(url).then((buf) => {
      if (!buf || this.muted) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = false;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0, this.sfxLeadIn(url, buf));
      if (maxDurationSec !== undefined) {
        src.stop(ctx.currentTime + maxDurationSec);
      }
    });
    return false;
  }

  /** the default hit: every punch (and any generic impact) */
  playPunch(heavy = false): void {
    this.playSfxBuffer(SFX.punch, heavy ? 1.1 : 0.95);
  }

  /** an animal's bite / claw / gore landing on a hero: the original (legacy) hit effect */
  playAnimalHit(heavy = false): void {
    this.playSfxBuffer('/audio/hit_effect.mp3', heavy ? 1.15 : 0.92);
  }

  /** kicks, jump kicks and jump punches all land with the punch impact */
  playKick(heavy = false): void {
    this.playPunch(heavy);
  }

  playJumpKick(): void {
    this.playPunch(true);
  }

  playJumpPunch(): void {
    this.playPunch(true);
  }

  /** Manoj's football smacking into someone / something */
  playSoccerHit(): void {
    this.playSfxBuffer(SFX.football, 1.05);
  }

  /** a human dies: the last breath as the body settles on the ground */
  playDeathVoice(female: boolean): void {
    this.playSfxBuffer(female ? SFX.girlDead : SFX.menDead, 1.5);
  }

  /** a hero's blow lands on steel (the excavator, the utility truck, the iron stalker, a car) */
  playMetalHit(heavy = false): void {
    this.playSpatial(SFX.metal, heavy ? 1.25 : 1.0, 0, 0.94 + Math.random() * 0.12);
  }

  /**
   * A recorded street-animal call placed in the scene: pan -1..1 from where it is on screen, volume falling off with
   * distance, and a slightly different pitch every time so repeats don't sound pasted (a small dog plays it higher).
   */
  playSpatial(url: string, volume: number, pan: number, rate = 1): void {
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.preloadSfx();
    const go = (buf: AudioBuffer) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      let out: AudioNode = gain;
      if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
        const sp = ctx.createStereoPanner();
        sp.pan.value = Math.max(-1, Math.min(1, pan));
        gain.connect(sp);
        out = sp;
      }
      out.connect(ctx.destination);
      src.start(0, this.sfxLeadIn(url, buf));
    };
    const cached = this.voiceBuffers.get(url);
    if (cached) go(cached);
    else void this.getVoiceBuffer(url).then((b) => b && !this.muted && go(b));
  }

  /** a recorded dog bark / cat meow from a street animal at `pan`, `near` 0..1 (1 = right by the heroes) */
  playAnimalCall(kind: 'bark' | 'yip' | 'meow', pan: number, near: number): void {
    const v = 0.45 + 0.55 * Math.max(0, Math.min(1, near));
    if (kind === 'meow') this.playSpatial(SFX.cat, 0.9 * v, pan, 0.95 + Math.random() * 0.1);
    else if (kind === 'yip') this.playSpatial(SFX.dog, 0.8 * v, pan, 1.35 + Math.random() * 0.12); // dachshund: smaller, higher
    else this.playSpatial(SFX.dog, 1.0 * v, pan, 0.92 + Math.random() * 0.12);
  }

  /** the music's current volume (0..1), so weather sounds can sit at the same level */
  private bgmLevel(): number {
    const t = this.getActiveTrack();
    return t ? t.volume : MUSIC.stage1.volume * BGM_GAIN * this.musicDuck;
  }

  private thunderFlip = false;
  /** lightning strike: a thunder clap as loud as the music (the two recordings take turns) */
  playThunder(): void {
    this.thunderFlip = !this.thunderFlip;
    this.playSfxBuffer(this.thunderFlip ? SFX.thunder : SFX.thunder2, Math.max(0.05, this.bgmLevel()));
  }

  private rainEl: HTMLAudioElement | null = null;
  private rainOn = false;
  private rainRetryAt = 0;
  /** rain ambience loop at 75% of the music level; call every frame with whether it is raining on screen */
  setRainAmbience(on: boolean): void {
    const want = on && !this.muted;
    if (!want) {
      if (this.rainOn && this.rainEl) this.rainEl.pause();
      this.rainRetryAt = 0;
      this.rainOn = false;
      return;
    }
    if (!this.rainEl) {
      this.rainEl = new Audio(SFX.rain);
      this.rainEl.loop = true;
      this.rainEl.preload = 'auto';
    }
    const el = this.rainEl;
    const vol = Math.max(0, Math.min(1, this.bgmLevel() * 0.75));
    if (Math.abs(el.volume - vol) > 0.01) el.volume = vol;
    if (el.paused && performance.now() >= this.rainRetryAt) {
      this.rainOn = true;
      this.rainRetryAt = performance.now() + 1000; // blocked until a tap: retry once a second
      void el.play().catch(() => {});
    }
  }

  playKhukuriSlash(): void {
    this.playSfxBuffer('/audio/khukriblood.wav', 1.05);
  }

  // ---- the crowd at the finale of stage 5 (finale_crowd.m4a): one recording, on for as long as the crowd is on the screen
  private crowdBuf: AudioBuffer | null = null;
  private crowdLoad = false;
  private crowdOut: GainNode | null = null;
  private crowdVoices: AudioBufferSourceNode[] = [];
  private crowdNext = 0;
  private crowdSeen = 0;
  private crowdWatch: ReturnType<typeof setInterval> | null = null;
  private crowdSwell = 0;

  /** Call every frame while the crowd is on the screen; level 0..1. Without calls (menu, cutscene, hidden page) it fades away. */
  crowdAmbience(level: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) {
      this.stopCrowd();
      return;
    }
    if (!this.crowdBuf) {
      if (this.crowdLoad) return;
      this.crowdLoad = true;
      fetch('/audio/finale_crowd.m4a')
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('crowd'))))
        .then((a) => ctx.decodeAudioData(a))
        .then((b) => (this.crowdBuf = b))
        .catch(() => {}); // (then they shout without a sound)
      return;
    }
    if (!this.crowdOut) {
      if (level <= 0) return;
      this.crowdOut = ctx.createGain();
      this.crowdOut.gain.value = 0;
      this.crowdOut.connect(ctx.destination);
      this.crowdNext = ctx.currentTime;
      this.crowdWatch = setInterval(() => {
        const idle = performance.now() - this.crowdSeen;
        if (this.muted || idle > 2600) this.stopCrowd();
        else if (idle > 400) this.crowdOut?.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      }, 200);
    }
    this.crowdSeen = performance.now();
    this.queueCrowd(ctx, this.crowdBuf);
    const swell = 1 + 0.45 * Math.max(0, 1 - (ctx.currentTime - this.crowdSwell) / 2.2);
    this.crowdOut.gain.setTargetAtTime(CROWD_LEVEL * Math.max(0, Math.min(1, level)) * swell, ctx.currentTime, 0.35);
  }

  /** somebody shouts: the whole crowd gets a little louder for a moment */
  swellCrowd(): void {
    if (this.ctx) this.crowdSwell = this.ctx.currentTime;
  }

  /** The next round is always waiting: it fades in while the one before fades out, and starts somewhere else every time. */
  private queueCrowd(ctx: AudioContext, buf: AudioBuffer): void {
    if (!this.crowdOut || this.crowdNext > ctx.currentTime + CROWD_BLEND + 1) return;
    const r = crowdRound(buf.duration, Math.random()), at = Math.max(ctx.currentTime, this.crowdNext);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf;
    g.gain.setValueAtTime(0, at);
    g.gain.setValueCurveAtTime(CROWD_FADE_IN, at, CROWD_BLEND);
    g.gain.setValueCurveAtTime(CROWD_FADE_OUT, at + r.length - CROWD_BLEND, CROWD_BLEND);
    src.connect(g);
    g.connect(this.crowdOut);
    src.start(at, r.offset, r.length);
    this.crowdVoices.push(src);
    src.onended = () => {
      g.disconnect();
      this.crowdVoices = this.crowdVoices.filter((v) => v !== src);
    };
    this.crowdNext = at + r.length - CROWD_BLEND;
  }

  private stopCrowd(): void {
    if (this.crowdWatch) clearInterval(this.crowdWatch);
    this.crowdWatch = null;
    for (const v of this.crowdVoices) {
      try { v.stop(); } catch { /* (already over) */ }
    }
    this.crowdVoices = [];
    this.crowdOut?.disconnect();
    this.crowdOut = null;
  }

  playWhoosh(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playSlam(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.32);
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  /** Startled chicken: 3 quick nasal "bawk" squawks (the rooster's are lower and longer). */
  playCluck(rooster = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = rooster ? 520 : 760;
    for (let k = 0; k < 3; k++) {
      const t0 = now + k * (rooster ? 0.13 : 0.1);
      const dur = rooster ? 0.12 : 0.08;
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const f0 = base * (k === 2 ? 1.35 : 1) * (0.95 + Math.random() * 0.1);
      osc.frequency.setValueAtTime(f0, t0);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.6, t0 + dur * 0.35);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.8, t0 + dur);
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 2.2;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
  }

  /** Heavy body hitting the road: short low thump + a dull scuff of noise. */
  playBodyThud(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const ng = ctx.createGain();
    ng.gain.value = 0.32;
    src.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
  }

  playKO(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 262, 196].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.18, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.17);
    });
  }

  playPickup(): void {
    this.playSfxBuffer('/audio/itemPick.wav', 0.95);
  }

  /** "GO!" prompt voice. Returns the clip length in seconds (estimate until it has loaded). */
  playGoSpeech(): number {
    const url = '/audio/go_speech.mp3';
    this.playSfxBuffer(url, 1.15);
    return this.voiceBuffers.get(url)?.duration ?? 1.2;
  }

  playStageClear(): void {
    this.playSfxBuffer('/audio/StageClear.wav', 1.0, 12);
  }

  playFightVoice(): void {
    this.playFilteredVoice('/audio/fight.mp3', 1.9);
  }

  /** Arcade continue countdown tick: woody clock tock, sharper and higher for the last 3 seconds. */
  playContinueTick(urgent = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 0.03, 'bandpass', urgent ? 3200 : 2200, 2000, urgent ? 0.3 : 0.22);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(urgent ? 1180 : 760, now);
    o.frequency.exponentialRampToValueAtTime(urgent ? 880 : 520, now + 0.09);
    g.gain.setValueAtTime(urgent ? 0.16 : 0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.14);
  }

  /** Cave co-boss entrance: deep growling roar over a rumbling tremor. */
  playBossRoar(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 1.4, 'lowpass', 420, 60, 0.42);
    for (const [f0, det] of [[92, 0], [61, 7]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 1.3);
      o.type = 'sawtooth';
      o.detune.value = det;
      o.frequency.setValueAtTime(f0 * 1.5, now);
      o.frequency.exponentialRampToValueAtTime(f0, now + 0.35);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.7, now + 1.3);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.2, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      o.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      o.stop(now + 1.4);
    }
  }

  /** Kaiju dragon wing beats: a few deep leathery whumps. */
  playDragonWings(beats = 3, gap = 0.42): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < beats; i++) this.noiseBurst(ctx, now + i * gap, 0.32, 'lowpass', 520, 90, 0.34);
  }

  /** Dragon charging straight through the camera: rising icy rush that drops into a deep pass-by. */
  playDragonFlyby(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 1.1, 'bandpass', 300, 2400, 0.32);
    this.noiseBurst(ctx, now + 0.9, 0.9, 'lowpass', 1800, 120, 0.42);
  }

  /** Breath sweep: roaring low flame (fire) or a hissing, crackling blizzard (ice). */
  playBreathSweep(ice: boolean, dur = 1.8): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (ice) {
      this.noiseBurst(ctx, now, dur, 'highpass', 2600, 5200, 0.16);
      this.noiseBurst(ctx, now + 0.05, dur * 0.9, 'bandpass', 1500, 900, 0.12);
    } else {
      this.noiseBurst(ctx, now, dur, 'lowpass', 1400, 380, 0.3);
      this.noiseBurst(ctx, now + 0.04, dur * 0.85, 'bandpass', 700, 260, 0.16);
    }
  }

  /** Ice breath hit: glassy freeze ping. */
  playFreeze(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [f, d] of [[1760, 0], [2637, 0.04], [3520, 0.08]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + d);
      g.gain.setValueAtTime(0.09, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.35);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + d);
      o.stop(now + d + 0.4);
    }
    this.noiseBurst(ctx, now, 0.18, 'highpass', 4000, 7000, 0.1);
  }

  /** UFO tractor beam hum: detuned rising drone with a slow wobble. */
  playTractorHum(dur = 1.7): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = 7;
    lfoG.gain.value = 9;
    lfo.connect(lfoG);
    for (const f of [118, 121.5, 236]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = f > 200 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(f, now);
      o.frequency.linearRampToValueAtTime(f * 1.6, now + dur);
      lfoG.connect(o.frequency);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(f > 200 ? 0.05 : 0.1, now + 0.2);
      g.gain.setValueAtTime(f > 200 ? 0.05 : 0.1, now + dur - 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      o.stop(now + dur + 0.05);
    }
    lfo.start(now);
    lfo.stop(now + dur + 0.05);
  }

  /** Airliner main-gear touchdown: two short rubber chirps. */
  playTireChirp(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [dt, f0, g0] of [[0, 1900, 0.13], [0.11, 1750, 0.09]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, now + dt);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.62, now + dt + 0.16);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1600;
      bp.Q.value = 3;
      g.gain.setValueAtTime(0.0001, now + dt);
      g.gain.exponentialRampToValueAtTime(g0, now + dt + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dt + 0.17);
      o.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      o.start(now + dt);
      o.stop(now + dt + 0.2);
    }
  }

  /** Short noise burst through a filter (building block for the creature / gun SFX below). */
  private sfxNoise(start: number, dur: number, type: BiquadFilterType, freq: number, q: number, peak: number, attack = 0.005): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  /** Low throaty snort-grunt (startled rhino). */
  playRhinoGrunt(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(92, now);
    o.frequency.exponentialRampToValueAtTime(58, now + 0.42);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.32, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    o.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.5);
    this.sfxNoise(now, 0.22, 'bandpass', 380, 1.2, 0.22, 0.01); // nostril snort
  }

  /** Snow leopard warning: a low, rolling throat growl (someone stepped into its territory). */
  playLeopardGrowl(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(74, now);
    o.frequency.linearRampToValueAtTime(88, now + 0.35);
    o.frequency.linearRampToValueAtTime(66, now + 0.9);
    // the rattle of a growl: the level shudders ~22 times a second
    const trem = ctx.createOscillator();
    trem.frequency.value = 22;
    const tremDepth = ctx.createGain();
    tremDepth.gain.value = 0.11;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 360;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.2, now + 0.08);
    g.gain.setValueAtTime(0.2, now + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    trem.connect(tremDepth);
    tremDepth.connect(g.gain);
    o.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    trem.start(now);
    o.stop(now + 1);
    trem.stop(now + 1);
    this.sfxNoise(now, 0.85, 'lowpass', 300, 0.8, 0.1, 0.06); // breathy rumble under it
  }

  /** Snow leopard pounce: a sharp hissing snarl. */
  playLeopardSnarl(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(210, now);
    o.frequency.exponentialRampToValueAtTime(120, now + 0.32);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.24, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    o.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.4);
    this.sfxNoise(now, 0.3, 'highpass', 2400, 0.7, 0.2, 0.008); // hiss
  }

  /** Rescued street animals: a dog bark, a small dog's yip, a cat's meow, a badger's growl, a hurt yelp. */
  playPetVoice(kind: 'bark' | 'yip' | 'meow' | 'growl' | 'yelp'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const note = (t0: number, f0: number, f1: number, dur: number, type: OscillatorType, peak: number, cut: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, now + t0);
      o.frequency.exponentialRampToValueAtTime(f1, now + t0 + dur);
      const bp = ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.value = cut;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + t0);
      g.gain.exponentialRampToValueAtTime(peak, now + t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t0 + dur);
      o.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      o.start(now + t0);
      o.stop(now + t0 + dur + 0.03);
    };
    if (kind === 'bark') {
      // "woof-woof": two short, rough barks
      for (const t0 of [0, 0.19]) {
        note(t0, 420, 210, 0.12, 'sawtooth', 0.2, 1500);
        this.sfxNoise(now + t0, 0.09, 'bandpass', 900, 1.1, 0.12, 0.006);
      }
    } else if (kind === 'yip') {
      for (const t0 of [0, 0.13, 0.26]) note(t0, 900, 560, 0.08, 'square', 0.12, 2600);
    } else if (kind === 'meow') {
      // "mrrr-OW": rising then falling, nasal
      note(0, 520, 820, 0.22, 'sawtooth', 0.12, 2200);
      note(0.2, 820, 430, 0.3, 'sawtooth', 0.12, 2000);
    } else if (kind === 'growl') {
      note(0, 120, 95, 0.55, 'sawtooth', 0.2, 500);
      this.sfxNoise(now, 0.5, 'lowpass', 420, 0.8, 0.12, 0.04);
    } else {
      // hurt yelp: high and short
      note(0, 1200, 700, 0.16, 'triangle', 0.16, 3000);
      note(0.18, 1000, 600, 0.12, 'triangle', 0.1, 3000);
    }
  }

  /** The giant snake: a loud, long hiss (recorded). */
  playSnakeHiss(): void {
    this.playSfxBuffer('/audio/snake_hiss.mp3', 2.4);
  }

  preloadSnakeHiss(): void {
    if (this.ensureCtx()) void this.getVoiceBuffer('/audio/snake_hiss.mp3');
  }

  /** 1 = normal music; lower values duck every music track (the titanoboa scene: very low, never muted) */
  private musicDuck = 1;
  setMusicDuck(k: number): void {
    this.duckBase = k;
    this.applyMusicDuck();
  }

  /** the music level: the stage's own duck (the snake crossing) times the dip under a loud voice line */
  private duckBase = 1;
  private voiceDuck = 1;
  private applyMusicDuck(): void {
    const k = this.duckBase * this.voiceDuck;
    if (Math.abs(k - this.musicDuck) < 0.005) return;
    this.musicDuck = k;
    for (const [key, el] of this.tracks) el.volume = Math.max(0, Math.min(1, MUSIC[key].volume * BGM_GAIN * k));
  }

  /** dips the music to `to` for `hold` seconds, sliding down and back up */
  private voiceDuckTimer = 0;
  private dipMusicFor(hold: number, to = 0.45): void {
    window.clearInterval(this.voiceDuckTimer);
    const start = performance.now();
    const step = (): void => {
      const t = (performance.now() - start) / 1000;
      const down = Math.min(1, t / 0.15), up = t > hold ? Math.min(1, (t - hold) / 0.5) : 0;
      this.voiceDuck = 1 - (1 - to) * down * (1 - up);
      this.applyMusicDuck();
      if (up >= 1) {
        window.clearInterval(this.voiceDuckTimer);
        this.voiceDuck = 1;
        this.applyMusicDuck();
      }
    };
    this.voiceDuckTimer = window.setInterval(step, 30);
    step();
  }

  /**
   * The big announcer lines (stage start, stage clear): half again as loud as anything else in the game, through a
   * limiter so the boost never distorts, and the music dips under them.
   */
  private loudBus: DynamicsCompressorNode | null = null;
  playLoudVoice(url: string, gain = 1.5, delaySec = 0): void {
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    void this.getVoiceBuffer(url).then((buf) => {
      if (!buf || this.muted) return;
      if (!this.loudBus || this.loudBus.context !== ctx) {
        const lim = ctx.createDynamicsCompressor();
        lim.threshold.value = -3;
        lim.knee.value = 0;
        lim.ratio.value = 20;
        lim.attack.value = 0.002;
        lim.release.value = 0.12;
        lim.connect(ctx.destination);
        this.loudBus = lim;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(this.loudBus);
      src.start(ctx.currentTime + delaySec);
      window.setTimeout(() => this.dipMusicFor(buf.duration), delaySec * 1000);
    });
  }

  /** fetch + decode a voice line ahead of time */
  warmLoudVoice(url: string): void {
    if (this.muted || !this.ctx) return;
    void this.getVoiceBuffer(url);
  }

  /** A flock of small birds bursting up: a few quick chirps over a soft flurry of wingbeats. */
  playBirdFlush(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t0 = now + i * 0.07 + Math.random() * 0.05;
      const f0 = 2600 + Math.random() * 1400;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(f0 * (0.6 + Math.random() * 0.3), t0 + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.1);
    }
    for (let i = 0; i < 6; i++) this.sfxNoise(now + i * 0.045, 0.04, 'bandpass', 900 + Math.random() * 500, 0.9, 0.05, 0.004);
  }

  /** The giant vulture: a harsh, broken scream over a deep rasp; dying, it falls away. */
  playVultureScreech(dying = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = dying ? 2 : 1.25;
    for (const [f0, f1, peak] of [[1250, dying ? 330 : 820, 0.16], [410, dying ? 95 : 240, 0.2]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * 0.7, now);
      o.frequency.linearRampToValueAtTime(f0, now + 0.12);
      o.frequency.exponentialRampToValueAtTime(f1, now + dur);
      const rasp = ctx.createOscillator();
      rasp.type = 'square';
      rasp.frequency.value = 27;
      const raspG = ctx.createGain();
      raspG.gain.value = f0 * 0.09;
      rasp.connect(raspG);
      raspG.connect(o.frequency);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f0 * 1.6;
      bp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.05);
      g.gain.setValueAtTime(peak, now + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      rasp.start(now);
      o.stop(now + dur + 0.05);
      rasp.stop(now + dur + 0.05);
    }
    this.sfxNoise(now, dur * 0.8, 'bandpass', 1900, 0.8, 0.13, 0.03);
  }

  /** The golden eagle's scream: a raspy, falling kee-eeer with a shrill vibrato. */
  playEagleScreech(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.75;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(2300, now);
    o.frequency.linearRampToValueAtTime(2900, now + 0.08);
    o.frequency.exponentialRampToValueAtTime(1350, now + dur);
    const vib = ctx.createOscillator();
    vib.frequency.value = 38;
    const vibG = ctx.createGain();
    vibG.gain.value = 120;
    vib.connect(vibG);
    vibG.connect(o.frequency);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.04);
    g.gain.setValueAtTime(0.16, now + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    vib.start(now);
    o.stop(now + dur + 0.05);
    vib.stop(now + dur + 0.05);
    this.sfxNoise(now, dur * 0.8, 'bandpass', 3200, 1.4, 0.05, 0.02);
  }

  /** Talons raking metal: a short bright scrape. */
  playTalonSlash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.sfxNoise(now, 0.09, 'highpass', 2400 + Math.random() * 1200, 0.8, 0.09, 0.003);
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(1800 + Math.random() * 600, now);
    o.frequency.exponentialRampToValueAtTime(700, now + 0.07);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.03, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.09);
  }

  /** The steel crate: a ringing clang per hit, a crash of bars when it bursts open. */
  playCageHit(broken: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const f of broken ? [310, 467, 733, 1120] : [520, 790, 1310]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f * (0.97 + Math.random() * 0.06), now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(broken ? 0.09 : 0.07, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (broken ? 0.7 : 0.35));
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      o.stop(now + 0.75);
    }
    this.sfxNoise(now, broken ? 0.35 : 0.08, 'highpass', 2400, 0.7, broken ? 0.18 : 0.1, 0.003);
  }

  /** Chitwan predators' warning (the leopard keeps its own growl): pitch / length / rattle per beast. */
  playBeastGrowl(kind: 'jaguar' | 'boar' | 'hyena' | 'bear'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const v = {
      jaguar: { f: 82, f2: 64, dur: 0.8, rattle: 24, peak: 0.2, cut: 420 },
      boar: { f: 150, f2: 105, dur: 0.45, rattle: 34, peak: 0.2, cut: 900 },
      hyena: { f: 330, f2: 520, dur: 0.55, rattle: 9, peak: 0.13, cut: 1500 },
      bear: { f: 62, f2: 48, dur: 1.15, rattle: 18, peak: 0.26, cut: 380 },
    }[kind];
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(v.f, now);
    o.frequency.exponentialRampToValueAtTime(v.f2, now + v.dur);
    const trem = ctx.createOscillator();
    trem.frequency.value = v.rattle;
    const depth = ctx.createGain();
    depth.gain.value = v.peak * 0.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = v.cut;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v.peak, now + 0.06);
    g.gain.setValueAtTime(v.peak, now + v.dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, now + v.dur);
    trem.connect(depth);
    depth.connect(g.gain);
    o.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    trem.start(now);
    o.stop(now + v.dur + 0.05);
    trem.stop(now + v.dur + 0.05);
    this.sfxNoise(now, v.dur * 0.9, 'lowpass', v.cut * 0.8, 0.8, v.peak * 0.45, 0.05);
  }

  /** A herd at full gallop through shallow water: a low rumble that swells and fades, with hooves and splashes on top. */
  playStampede(dur: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.sfxNoise(now, dur, 'lowpass', 95, 0.8, 0.5, dur * 0.45);
    for (let t = 0.4; t < dur - 0.3; t += 0.06 + Math.random() * 0.07) {
      const swell = Math.sin((Math.PI * t) / dur) ** 1.5;
      if (swell < 0.08) continue;
      this.sfxNoise(now + t, 0.09, 'lowpass', 150 + Math.random() * 120, 1.2, 0.3 * swell, 0.004);
      if (Math.random() < 0.35) this.sfxNoise(now + t, 0.16, 'bandpass', 1100 + Math.random() * 900, 0.7, 0.07 * swell, 0.012);
    }
  }

  /** Chitwan predators' attack: a short, sharp roar / squeal / bark. */
  playBeastAttack(kind: 'jaguar' | 'boar' | 'hyena' | 'bear'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const v = { jaguar: [230, 120, 0.34], boar: [620, 300, 0.3], hyena: [700, 420, 0.22], bear: [140, 70, 0.5] }[kind];
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(v[0], now);
    o.frequency.exponentialRampToValueAtTime(v[1], now + v[2]);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = v[0] * 2.5;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.24, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + v[2] + 0.04);
    o.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + v[2] + 0.08);
    this.sfxNoise(now, v[2], 'bandpass', v[0] * 3, 0.9, 0.16, 0.006);
  }

  /** Red deer alarm bark: one short, hoarse cough. */
  playDeerBark(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(420, now);
    o.frequency.exponentialRampToValueAtTime(230, now + 0.16);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    o.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.2);
    this.sfxNoise(now, 0.14, 'bandpass', 1500, 1.5, 0.12, 0.006);
  }

  /** Red deer stag bellow: a deep, rising-then-falling roar, heard now and then from a grazing stag. */
  playDeerBellow(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(95, now);
    o.frequency.linearRampToValueAtTime(150, now + 0.45);
    o.frequency.linearRampToValueAtTime(82, now + 1.2);
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = 520;
    formant.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.15);
    g.gain.setValueAtTime(0.14, now + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
    o.connect(formant);
    formant.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 1.3);
  }

  /** Shotgun pump-rack: two metallic clacks. */
  playShotgunPump(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.sfxNoise(now, 0.07, 'bandpass', 2600, 4, 0.3, 0.002);
    this.sfxNoise(now + 0.16, 0.08, 'bandpass', 2100, 4, 0.34, 0.002);
  }

  /** Heavy shotgun blast: sharp crack + low boom tail. */
  playShotgunBlast(): void {
    this.playSfxBuffer(SFX.shotgun, 1.0); // recorded blast, preloaded with the other one-shots
  }

  /** One pulse of a diesel tank engine (call every ~0.2 s while it drives): low chug + track clatter. */
  playTankRumble(intensity = 1): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const v = Math.max(0.05, Math.min(1, intensity));
    this.sfxNoise(now, 0.24, 'lowpass', 110, 1.6, 0.34 * v, 0.02);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(46 + Math.random() * 6, now);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16 * v, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    o.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.25);
    if (Math.random() < 0.6) this.sfxNoise(now + 0.08, 0.05, 'bandpass', 1500, 3, 0.07 * v, 0.003); // track links
  }

  /** One steel foot of the robot mid-boss coming down on the road. */
  playStalkerStep(v = 0.5): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.sfxNoise(now, 0.07, 'lowpass', 260, 1.2, 0.3 * v, 0.002);
    this.sfxNoise(now + 0.015, 0.04, 'bandpass', 2100 + Math.random() * 700, 5, 0.12 * v, 0.002);
    this.sfxNoise(now + 0.11, 0.035, 'bandpass', 1500 + Math.random() * 500, 5, 0.08 * v, 0.002);
  }

  /** Its servos winding up for a blow. */
  playStalkerWhirr(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, now);
    o.frequency.exponentialRampToValueAtTime(430, now + 0.45);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1300;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.07, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    o.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.52);
  }

  /** Its cry: tearing metal over a low growl. */
  playStalkerScreech(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.sfxNoise(now, 0.7, 'bandpass', 2600, 6, 0.28, 0.04);
    for (const [f0, f1, v] of [[920, 380, 0.07], [1370, 610, 0.05], [95, 52, 0.22]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, now);
      o.frequency.exponentialRampToValueAtTime(f1, now + 0.75);
      lfo.frequency.value = 34;
      depth.gain.value = f0 * 0.12;
      lfo.connect(depth);
      depth.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(v, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      o.stop(now + 0.82);
      lfo.start(now);
      lfo.stop(now + 0.82);
    }
  }

  /** Targeting lock-on blip (higher pitch = closer to firing). */
  playLockOnBeep(urgency = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(1180 + urgency * 520, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.09, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.1);
  }

  /** the allies' guns (the tank of stage 2-1, the police truck of stage 5): a recorded cannon shot */
  playCannonFire(): void {
    this.playSfxBuffer(SFX.cannon, 0.8);
  }

  /** Tank cannon round detonating: crack + deep boom + debris hiss. */
  playTankShellBoom(vol = 1): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.sfxNoise(now, 0.1, 'highpass', 1400, 0.7, 0.5 * vol, 0.001);
    this.sfxNoise(now, 1.1, 'lowpass', 300, 0.7, 0.85 * vol, 0.004);
    this.sfxNoise(now + 0.05, 0.8, 'bandpass', 2400, 0.8, 0.12 * vol, 0.05);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(90, now);
    o.frequency.exponentialRampToValueAtTime(28, now + 0.7);
    g.gain.setValueAtTime(0.7 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.82);
  }

  /** Deep male KO grunt. */
  playKoGrunt(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(150, now);
    o.frequency.exponentialRampToValueAtTime(82, now + 0.38);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 600;
    bp.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.28, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    o.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.45);
  }

  /** Reverse thrust / reverse-pitch props after touchdown: a rising-then-fading broadband roar. */
  playReverseThrust(dur = 2): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.92 + (Math.random() * 2 - 1) * 0.08;
      d[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, now);
    lp.frequency.linearRampToValueAtTime(1400, now + dur * 0.3);
    lp.frequency.linearRampToValueAtTime(300, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.32, now + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  /** Capture flash at the UFO: bright rising zap. */
  playCaptureZap(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(420, now);
    o.frequency.exponentialRampToValueAtTime(2400, now + 0.22);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.3);
    this.noiseBurst(ctx, now, 0.25, 'highpass', 3000, 8000, 0.12);
  }

  /** The name is sealed: one deep strike with a long bronze ring over it. */
  playSealHit(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const tone = (type: OscillatorType, from: number, to: number, gain: number, len: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, now);
      o.frequency.exponentialRampToValueAtTime(to, now + len * 0.4);
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + len);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      o.stop(now + len);
    };
    tone('sine', 120, 38, 0.5, 0.9);
    // the uneven partials of a temple bell
    for (const [k, gain, len] of [[1, 0.1, 2.6], [2.02, 0.06, 2], [2.74, 0.045, 1.5], [4.1, 0.025, 1]]) tone('sine', 220 * k, 219 * k, gain, len);
  }

  /** Arcade dialogue typewriter blip. */
  playTypeBlip(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(860 + Math.random() * 90, now);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.06);
  }

  playGoChime(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Cadillacs and Dinosaurs (CPS-1) style staccato "GO! GO! GO! GO!" + arcade fanfare
    const shouts = [
      { offset: 0.0, pitchStart: 205, pitchEnd: 148, chimeHz: 523.25 },
      { offset: 0.22, pitchStart: 218, pitchEnd: 155, chimeHz: 659.25 },
      { offset: 0.44, pitchStart: 232, pitchEnd: 162, chimeHz: 783.99 },
      { offset: 0.66, pitchStart: 252, pitchEnd: 170, chimeHz: 1046.5 },
    ];

    for (const s of shouts) {
      const t = now + s.offset;

      // 1. CPS-1 FM/Square arcade chime accent
      const chime = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chime.type = 'square';
      chime.frequency.setValueAtTime(s.chimeHz, t);
      chimeGain.gain.setValueAtTime(0.09, t);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      chime.connect(chimeGain);
      chimeGain.connect(ctx.destination);
      chime.start(t);
      chime.stop(t + 0.15);

      // 2. Formant-filtered vocal synth "GO!" shout
      const voice = ctx.createOscillator();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(s.pitchStart, t);
      voice.frequency.exponentialRampToValueAtTime(s.pitchEnd, t + 0.16);

      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(540, t);
      f1.Q.setValueAtTime(4.2, t);

      const f2 = ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.frequency.setValueAtTime(980, t);
      f2.Q.setValueAtTime(4.5, t);

      const vGain = ctx.createGain();
      vGain.gain.setValueAtTime(0.001, t);
      vGain.gain.linearRampToValueAtTime(0.32, t + 0.018);
      vGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      voice.connect(f1);
      voice.connect(f2);
      f1.connect(vGain);
      f2.connect(vGain);
      vGain.connect(ctx.destination);
      voice.start(t);
      voice.stop(t + 0.19);
    }
  }

  private async getVoiceBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.voiceBuffers.get(url);
    if (cached) return cached;
    const inflight = this.voiceLoading.get(url);
    if (inflight) return inflight;
    const ctx = this.ensureCtx();
    if (!ctx) return null;

    const task = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.voiceBuffers.set(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.voiceLoading.delete(url);
      }
    })();
    this.voiceLoading.set(url, task);
    return task;
  }

  /** iPhones, at a stage start: unpacked recordings of 5 s and more go (each loads again when it is next played) */
  private dropLongVoices(): void {
    for (const [url, b] of this.voiceBuffers) if (b.duration > 5 && !url.includes('explosion')) this.voiceBuffers.delete(url);
  }

  private bossVoicePlaying = false;

  public isBossVoicePlaying(): boolean {
    if (this.muted) this.bossVoicePlaying = false;
    return this.bossVoicePlaying;
  }

  /** One-shot character voice line through the clarity chain (gain > 1 = louder); onEnded fires when it finishes. */
  public playVoiceClip(url: string, gainBoost = 1.9, onEnded?: () => void): void {
    this.playFilteredVoice(url, gainBoost, onEnded);
  }

  /** Voice clips currently playing (or still decoding), so a stage change can cut them off. */
  private activeVoices = new Map<string, Set<AudioBufferSourceNode>>();
  private cancelledVoices = new Set<string>();

  /** Stop every playing instance of a voice clip (and any still loading) right now. */
  public stopVoiceClip(url: string): void {
    this.cancelledVoices.add(url);
    const set = this.activeVoices.get(url);
    if (!set) return;
    for (const s of set) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    set.clear();
  }

  /** A clip played as-is (no voice EQ: creature roars keep their low end); stopped with stopVoiceClip(url). */
  public playRawClip(url: string, gain = 1, onEnded?: () => void): void {
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.cancelledVoices.delete(url);
    void this.getVoiceBuffer(url).then((buf) => {
      if (!buf || this.muted || this.cancelledVoices.has(url)) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(ctx.destination);
      let set = this.activeVoices.get(url);
      if (!set) {
        set = new Set();
        this.activeVoices.set(url, set);
      }
      set.add(src);
      src.onended = () => {
        this.activeVoices.get(url)?.delete(src);
        g.disconnect();
        onEnded?.();
      };
      src.start();
    });
  }

  private radioVoice: { src: AudioBufferSourceNode; g: GainNode } | null = null;
  private radioVoiceToken = 0;

  /**
   * Star Fox-style squad chatter: a hero's gibberish voice while their radio line types out (stopRadioVoice ends it).
   * Starts at a random point of the clip so back-to-back lines never open on the same syllables.
   */
  public playRadioVoice(url: string, gain = 0.9): void {
    this.stopRadioVoice();
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const token = ++this.radioVoiceToken;
    void this.getVoiceBuffer(url).then((buf) => {
      if (!buf || this.muted || token !== this.radioVoiceToken) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true; // a long line outlasts the shorter clips
      const g = ctx.createGain();
      const now = ctx.currentTime;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.03);
      src.connect(g);
      g.connect(ctx.destination);
      src.onended = () => g.disconnect();
      src.start(now, Math.random() * Math.max(0, buf.duration - 1.2));
      this.radioVoice = { src, g };
    });
  }

  public stopRadioVoice(): void {
    this.radioVoiceToken++;
    const v = this.radioVoice;
    this.radioVoice = null;
    if (!v || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      v.g.gain.cancelScheduledValues(now);
      v.g.gain.setValueAtTime(v.g.gain.value, now);
      v.g.gain.linearRampToValueAtTime(0, now + 0.06);
      v.src.stop(now + 0.07);
    } catch {
      /* already stopped */
    }
  }

  /** Fetch + decode voice lines ahead of time so the first play has no delay. */
  public warmVoices(urls: string[]): void {
    for (const u of urls) void this.getVoiceBuffer(u);
  }

  private playFilteredVoice(url: string, gainBoost = 1.65, onEnded?: () => void): void {
    if (this.muted) {
      onEnded?.();
      return;
    }
    const ctx = this.ensureCtx();
    if (!ctx) {
      onEnded?.();
      return;
    }
    this.cancelledVoices.delete(url);
    void this.getVoiceBuffer(url)
      .then((buf) => {
        if (!buf || this.muted || this.cancelledVoices.has(url)) {
          onEnded?.();
          return;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;

        // Voice clarity chain: remove low rumble, boost vocal presence, tame highs, compress & amplify
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 135;

        const presence = ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.value = 2500;
        presence.Q.value = 1.1;
        presence.gain.value = 5.5;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 7800;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -22;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.14;

        const gain = ctx.createGain();
        gain.gain.value = gainBoost;

        src.connect(hp);
        hp.connect(presence);
        presence.connect(lp);
        lp.connect(comp);
        comp.connect(gain);
        gain.connect(ctx.destination);
        let set = this.activeVoices.get(url);
        if (!set) {
          set = new Set();
          this.activeVoices.set(url, set);
        }
        set.add(src);
        src.onended = () => {
          this.activeVoices.get(url)?.delete(src);
          onEnded?.();
        };
        src.start();
      })
      .catch(() => {
        onEnded?.();
      });
  }

  playPoliceWarning(): void {
    this.playFilteredVoice('/audio/police_warning.mp3', 1.6);
    this.playSfxBuffer('/audio/police2.mp3', 0.95);
  }

  /** Boss Vickey laughing at a hero who lost a life */
  playVickeyLaugh(): void {
    this.playSfxBuffer('/audio/vickey_laugh.mp3', 0.95);
  }

  /** Stage 1-1 Vickey whistling for his minions */
  playVickeyWhistle(): void {
    this.playSfxBuffer('/audio/vickey_whistle.mp3', 0.9);
  }

  playBossVoice(index: 1 | 2 | 3 | 4 | 5): void {
    if (this.muted || this.bossVoicePlaying) return;
    this.bossVoicePlaying = true;
    this.playFilteredVoice(`/audio/boss${index}.mp3`, 1.85, () => {
      this.bossVoicePlaying = false;
    });
  }

  playSiren(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    // 3 dramatic wailing sweeps
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.85;
      osc.frequency.linearRampToValueAtTime(980, t + 0.42);
      osc.frequency.linearRampToValueAtTime(500, t + 0.84);
    }
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.setValueAtTime(0.16, now + 2.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 2.65);
  }

  playMissileIncoming(duration = 4.0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Classic Streets of Rage incoming rocket whistle (high whistling sweep down + rumble)
    const whistle = ctx.createOscillator();
    const wGain = ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(1450, now);
    whistle.frequency.exponentialRampToValueAtTime(320, now + duration);
    wGain.gain.setValueAtTime(0.02, now);
    wGain.gain.linearRampToValueAtTime(0.14, now + duration * 0.78);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    whistle.connect(wGain);
    wGain.connect(ctx.destination);
    whistle.start(now);
    whistle.stop(now + duration + 0.05);

    const rumble = ctx.createOscillator();
    const rGain = ctx.createGain();
    rumble.type = 'sawtooth';
    rumble.frequency.setValueAtTime(95, now);
    rumble.frequency.linearRampToValueAtTime(165, now + duration);
    rGain.gain.setValueAtTime(0.015, now);
    rGain.gain.linearRampToValueAtTime(0.09, now + duration * 0.85);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    rumble.connect(rGain);
    rGain.connect(ctx.destination);
    rumble.start(now);
    rumble.stop(now + duration + 0.05);
  }

  playPoliceEngine(duration = 0.65): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const eng = ctx.createOscillator();
    const gain = ctx.createGain();
    eng.type = 'sawtooth';
    eng.frequency.setValueAtTime(62, now);
    eng.frequency.linearRampToValueAtTime(140, now + duration * 0.55);
    eng.frequency.linearRampToValueAtTime(88, now + duration);

    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    eng.connect(gain);
    gain.connect(ctx.destination);
    eng.start(now);
    eng.stop(now + duration + 0.05);
  }

  /** Aggressive Kathmandu-traffic horn: honk-honk-HOOOONK (two detuned square tones). */
  playCarHorn(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const blasts: Array<[number, number]> = [
      [0, 0.16],
      [0.22, 0.16],
      [0.46, 0.62],
    ];
    for (const [t0, len] of blasts) {
      for (const f of [392, 494]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, now + t0);
        gain.gain.setValueAtTime(0.0001, now + t0);
        gain.gain.linearRampToValueAtTime(0.075, now + t0 + 0.015);
        gain.gain.setValueAtTime(0.075, now + t0 + len - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + t0 + len);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + t0);
        osc.stop(now + t0 + len + 0.02);
      }
    }
  }

  /** Heavy vehicle impact: low body thud + crunchy noise burst + metal ring. */
  playCarCrash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(120, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.35);
    tg.gain.setValueAtTime(0.55, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    thud.connect(tg);
    tg.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.42);

    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.value = 0.5;
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    this.playMetalClang(0.05, 0.12);
  }

  /** Metallic clang (a fist bouncing off a Harley tank). */
  playMetalClang(delay = 0, vol = 0.14): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    for (const [f, g] of [
      [1180, 1],
      [1730, 0.6],
      [2610, 0.35],
    ] as Array<[number, number]>) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(vol * g, now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }

  /** Harley V-twin rev: lumpy "potato-potato" low sawtooth with a throttle sweep. */
  playHarleyRev(duration = 1.3): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const eng = ctx.createOscillator();
    eng.type = 'sawtooth';
    eng.frequency.setValueAtTime(46, now);
    eng.frequency.linearRampToValueAtTime(96, now + duration * 0.4);
    eng.frequency.linearRampToValueAtTime(70, now + duration);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    // V-twin lope: amplitude modulated by a slow pulse
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(9, now);
    lfo.frequency.linearRampToValueAtTime(17, now + duration * 0.4);
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.06;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.08);
    gain.gain.setValueAtTime(0.13, now + duration * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    eng.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    eng.start(now);
    lfo.start(now);
    eng.stop(now + duration + 0.05);
    lfo.stop(now + duration + 0.05);
  }

  playTireScreech(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Loud dual-oscillator rubber skid + bandpass noise hiss
    const freqs = [
      { f0: 2150, f1: 1380, g: 0.28 },
      { f0: 2310, f1: 1490, g: 0.24 },
    ];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f.f0, now);
      osc.frequency.exponentialRampToValueAtTime(f.f1, now + 0.58);
      gain.gain.setValueAtTime(f.g, now);
      gain.gain.setValueAtTime(f.g * 0.9, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.64);
    }

    // Skid noise burst
    const bufLen = Math.floor(ctx.sampleRate * 0.55);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.Q.setValueAtTime(2.5, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  private noiseBurst(ctx: AudioContext, at: number, dur: number, type: BiquadFilterType, f0: number, f1: number, vol: number): void {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  // ---------- Stage 1-2 aerial shmup SFX (one shared 1 s noise buffer: no per-shot allocation) ----------
  private shmupNoise: AudioBuffer | null = null;
  private shmupLastShot = 0;

  private shmupNoiseBurst(ctx: AudioContext, at: number, dur: number, type: BiquadFilterType, f0: number, f1: number, vol: number): void {
    if (!this.shmupNoise) {
      const len = ctx.sampleRate;
      this.shmupNoise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.shmupNoise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.shmupNoise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.02);
  }

  /** Vulcan stream: a soft, throttled tick (auto-fire would otherwise drown everything). */
  playShmupShot(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.shmupLastShot < 0.09) return;
    this.shmupLastShot = now;
    this.shmupNoiseBurst(ctx, now, 0.05, 'bandpass', 2600, 1400, 0.035);
  }

  private shmupBlastVoices = 0;
  private shmupLastBlast = 0;

  /**
   * Plane blast (Stages 1-2 / 3-1): the retro explosion sample for every craft that goes down (enemies, players,
   * bosses). big = heavier: louder, pitched down. Voices are capped so a bomb wiping a wave doesn't clip.
   * Until the sample has decoded, the old synth burst stands in.
   */
  playShmupBoom(big = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const buf = this.voiceBuffers.get(SHMUP_BLAST_URL);
    if (!buf) {
      void this.getVoiceBuffer(SHMUP_BLAST_URL);
      this.shmupNoiseBurst(ctx, now, big ? 0.7 : 0.28, 'lowpass', big ? 1800 : 2600, big ? 90 : 240, big ? 0.32 : 0.14);
      return;
    }
    if (this.shmupBlastVoices >= 6 || (!big && now - this.shmupLastBlast < 0.045)) return;
    this.shmupLastBlast = now;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = (big ? 0.82 : 1.0) * (0.94 + Math.random() * 0.12);
    const g = ctx.createGain();
    g.gain.value = big ? 0.95 : 0.6;
    src.connect(g);
    g.connect(ctx.destination);
    this.shmupBlastVoices++;
    src.onended = () => {
      this.shmupBlastVoices = Math.max(0, this.shmupBlastVoices - 1);
      g.disconnect();
    };
    src.start(now);
  }

  /** Radio squelch + static crackle that opens each pilot's transmission. */
  playRadioChirp(alien = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(alien ? 260 : 1320, now);
    o.frequency.setValueAtTime(alien ? 190 : 1760, now + 0.05);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.13);
    this.shmupNoiseBurst(ctx, now + 0.02, alien ? 0.6 : 0.22, 'bandpass', alien ? 900 : 2400, alien ? 400 : 1800, alien ? 0.09 : 0.05);
  }

  /** Power-up capsule grab: bright rising arpeggio. */
  playPowerUp(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [660, 880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + i * 0.06);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.setValueAtTime(0.09, now + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.16);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + i * 0.06);
      o.stop(now + i * 0.06 + 0.18);
    });
  }

  /** Score star pickup (throttled sparkle). */
  private shmupLastStar = 0;
  playStarPickup(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.shmupLastStar < 0.05) return;
    this.shmupLastStar = now;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1900 + Math.random() * 500, now);
    g.gain.setValueAtTime(0.03, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.08);
  }

  /** Shoulder-fired bazooka: sharp crack + whoosh of the back-blast + low thump. */
  playBazookaFire(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 0.12, 'highpass', 2400, 900, 0.38);
    this.noiseBurst(ctx, now + 0.02, 0.55, 'bandpass', 1600, 260, 0.3);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, now);
    o.frequency.exponentialRampToValueAtTime(38, now + 0.3);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.34);
  }

  /** Level 2 special: police sedan arriving. */
  playSedanArrive(): void {
    this.playSfxBuffer('/audio/special_sedan_arrive.mp3', 1.0);
  }

  /** Level 2 special: officer fires the bazooka rocket from the sedan. */
  playSedanMissileFire(): void {
    this.playSfxBuffer('/audio/special_sedan_fire.mp3', 1.0);
  }

  /** Level 3 special: F-16 arriving. */
  playJetArrive(): void {
    this.playSfxBuffer('/audio/special_jet_arrive.mp3', 1.0);
  }

  /** Level 3 special: F-16 releases its missiles. */
  playJetMissileFire(): void {
    this.playSfxBuffer('/audio/special_jet_fire.mp3', 1.0);
  }

  /**
   * Special-attack ground impact sound, looped until the bombardment is over. Idempotent.
   * Level 3 = jet missile impacts; Levels 1 & 2 = ground explosion.
   */
  startSpecialImpactLoop(url: string): void {
    if (this.specialImpactLoop || this.specialImpactLoopWanted || this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.specialImpactLoopWanted = true;
    const begin = (buf: AudioBuffer) => {
      if (!this.specialImpactLoopWanted || this.specialImpactLoop || this.muted) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      this.specialImpactLoop = { src, gain };
    };
    const cached = this.voiceBuffers.get(url);
    if (cached) begin(cached);
    else void this.getVoiceBuffer(url).then((b) => b && begin(b));
  }

  /**
   * Level 1/2 bombardment: fires a new copy of the ground explosion every 0.4-0.7s, overlapping the previous ones,
   * each with slightly different pitch / volume / stereo position so it sounds like many separate blasts. Idempotent.
   */
  startGroundBlastBarrage(): void {
    if (this.blastBarrageTimer || this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const url = '/audio/special_ground_explosion.mp3';
    const fire = () => {
      const buf = this.voiceBuffers.get(url);
      if (buf && !this.muted) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.9 + Math.random() * 0.2;
        const gain = ctx.createGain();
        gain.gain.value = 0.62 + Math.random() * 0.33;
        let out: AudioNode = gain;
        if (typeof ctx.createStereoPanner === 'function') {
          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() - 0.5) * 1.1;
          gain.connect(pan);
          out = pan;
        }
        src.connect(gain);
        out.connect(ctx.destination);
        src.start();
        const voice = { src, gain };
        this.blastBarrageVoices.push(voice);
        src.onended = () => {
          this.blastBarrageVoices = this.blastBarrageVoices.filter((v) => v !== voice);
        };
        // Keep the mix clean: at most 6 overlapping blasts, oldest fades out quickly
        if (this.blastBarrageVoices.length > 6) {
          const old = this.blastBarrageVoices.shift()!;
          const now = ctx.currentTime;
          old.gain.gain.setValueAtTime(old.gain.gain.value, now);
          old.gain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
          old.src.stop(now + 0.3);
        }
      } else if (!buf) {
        void this.getVoiceBuffer(url);
      }
      this.blastBarrageTimer = setTimeout(fire, 400 + Math.random() * 300);
    };
    fire();
  }

  private stopGroundBlastBarrage(fadeSec: number): void {
    if (this.blastBarrageTimer) clearTimeout(this.blastBarrageTimer);
    this.blastBarrageTimer = null;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const v of this.blastBarrageVoices) {
      v.gain.gain.setValueAtTime(v.gain.gain.value, now);
      v.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      v.src.stop(now + fadeSec + 0.05);
    }
    this.blastBarrageVoices = [];
  }

  /** Stops the special impact loop / ground-blast barrage with a short fade (lets the last blast ring out). */
  stopSpecialImpactLoop(fadeSec = 0.6): void {
    this.stopGroundBlastBarrage(fadeSec);
    this.specialImpactLoopWanted = false;
    const loop = this.specialImpactLoop;
    if (!loop) return;
    this.specialImpactLoop = null;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    loop.gain.gain.setValueAtTime(loop.gain.gain.value, now);
    loop.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    loop.src.stop(now + fadeSec + 0.05);
  }

  /** Single assault-rifle round: sharp crack + short low-end punch. */
  playRifleShot(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 0.06, 'highpass', 1800, 900, 0.32);
    this.noiseBurst(ctx, now, 0.12, 'lowpass', 900, 220, 0.28);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(160, now);
    o.frequency.exponentialRampToValueAtTime(55, now + 0.08);
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.11);
  }

  /** Tactical concussion charge: crisp low-end thump with a short crack. */
  playConcussionThump(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 0.07, 'highpass', 3000, 1500, 0.22);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, now);
    o.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.22);
  }

  /** Big ordnance blast: noise roar + sub drop. */
  playBigExplosion(vol = 1): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 0.9, 'lowpass', 2200, 120, 0.42 * vol);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(90, now);
    o.frequency.exponentialRampToValueAtTime(28, now + 0.6);
    g.gain.setValueAtTime(0.5 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.7);
  }

  /** Fighter-jet fly-by: rising turbine whine over a filtered roar that sweeps (doppler-ish). */
  playJetRoar(duration = 2.6): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, now);
    lp.frequency.exponentialRampToValueAtTime(2600, now + duration * 0.45);
    lp.frequency.exponentialRampToValueAtTime(380, now + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.5, now + duration * 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
    const w = ctx.createOscillator();
    const wg = ctx.createGain();
    w.type = 'sawtooth';
    w.frequency.setValueAtTime(900, now);
    w.frequency.linearRampToValueAtTime(1700, now + duration * 0.42);
    w.frequency.exponentialRampToValueAtTime(520, now + duration);
    wg.gain.setValueAtTime(0.0001, now);
    wg.gain.exponentialRampToValueAtTime(0.045, now + duration * 0.4);
    wg.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    w.connect(wg);
    wg.connect(ctx.destination);
    w.start(now);
    w.stop(now + duration + 0.02);
  }

  /** Targeting-pod lock-on: rapid beeps rising into a solid tone. */
  playLockOn(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.055;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(i === 3 ? 1760 : 1320, t);
      g.gain.setValueAtTime(0.07, t);
      g.gain.setValueAtTime(0.07, t + (i === 3 ? 0.16 : 0.03));
      g.gain.exponentialRampToValueAtTime(0.001, t + (i === 3 ? 0.2 : 0.045));
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.22);
    }
  }

  speakCopLine(text = 'Hello Dragons', pitch = 0.8, rate = 0.95): void {
    // On mobile iOS, speechSynthesis during active boss BGM pauses/ducks <audio> playback
    if (this.muted || (this.isMobile && this.bossMode) || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      // Calling cancel() right before speak() silently drops the utterance on iOS Safari
      if (!this.isMobile || synth.speaking) synth.cancel();
      synth.resume();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = rate;
      utter.pitch = pitch;
      utter.volume = 1.0;
      utter.lang = 'en-US';
      synth.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  }
}
