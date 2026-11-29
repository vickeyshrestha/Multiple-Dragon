// Audio Engine: Web Audio API decoded MP3 music + combat SFX (zero <audio> mobile stutter)
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmBuffer: AudioBuffer | null = null;
  private bossBuffer: AudioBuffer | null = null;
  private bgmRawPromise: Promise<ArrayBuffer | null> | null = null;
  private bossRawPromise: Promise<ArrayBuffer | null> | null = null;
  private bgmDecoding = false;
  private bossDecoding = false;
  private intentionallyPaused = true;
  public muted = false;
  public bossMode = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.bgmRawPromise = fetch('/audio/bgm.mp3')
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
      this.bossRawPromise = fetch('/audio/boss.mp3')
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          this.resumeIfNeeded();
        }
      });
    }
  }

  private ensureCtx(allowWhenMuted = false): AudioContext | null {
    if (this.muted && !allowWhenMuted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (!this.bgmGain) {
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.muted ? 0 : this.bossMode ? 0.5 : 0.42;
      this.bgmGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async ensureDecodedAndPlay(forBoss: boolean): Promise<void> {
    const ctx = this.ensureCtx(true);
    if (!ctx) return;

    if (forBoss) {
      if (!this.bossBuffer && !this.bossDecoding) {
        this.bossDecoding = true;
        try {
          if (!this.bossRawPromise) {
            this.bossRawPromise = fetch('/audio/boss.mp3')
              .then((r) => (r.ok ? r.arrayBuffer() : null))
              .catch(() => null);
          }
          const raw = await this.bossRawPromise;
          if (raw) {
            this.bossBuffer = await ctx.decodeAudioData(raw.slice(0));
          }
        } catch {
          // ignore decode error
        } finally {
          this.bossDecoding = false;
        }
      }
      if (this.bossBuffer && this.bossMode && !this.intentionallyPaused && !this.muted) {
        this.playBufferLoop(this.bossBuffer, 0.5);
      }
    } else {
      if (!this.bgmBuffer && !this.bgmDecoding) {
        this.bgmDecoding = true;
        try {
          if (!this.bgmRawPromise) {
            this.bgmRawPromise = fetch('/audio/bgm.mp3')
              .then((r) => (r.ok ? r.arrayBuffer() : null))
              .catch(() => null);
          }
          const raw = await this.bgmRawPromise;
          if (raw) {
            this.bgmBuffer = await ctx.decodeAudioData(raw.slice(0));
          }
        } catch {
          // ignore decode error
        } finally {
          this.bgmDecoding = false;
        }
      }
      if (this.bgmBuffer && !this.bossMode && !this.intentionallyPaused && !this.muted) {
        this.playBufferLoop(this.bgmBuffer, 0.42);
      }
    }
  }

  private playBufferLoop(buffer: AudioBuffer, volume: number): void {
    const ctx = this.ensureCtx(true);
    if (!ctx || !this.bgmGain) return;
    this.stopCurrentSource();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    this.bgmGain.gain.setValueAtTime(this.muted ? 0 : volume, ctx.currentTime);
    src.connect(this.bgmGain);
    src.start(0);
    this.bgmSource = src;
  }

  private stopCurrentSource(): void {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.bgmSource = null;
    }
  }

  public resumeIfNeeded(): void {
    if (this.muted || this.intentionallyPaused) return;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.bgmSource) {
      void this.ensureDecodedAndPlay(this.bossMode);
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    const ctx = this.ensureCtx(true);
    if (ctx && this.bgmGain) {
      const targetVol = this.muted ? 0 : this.bossMode ? 0.5 : 0.42;
      this.bgmGain.gain.setValueAtTime(targetVol, ctx.currentTime);
    }
    if (!this.muted && !this.intentionallyPaused && !this.bgmSource) {
      void this.ensureDecodedAndPlay(this.bossMode);
    }
    return this.muted;
  }

  startMusic(): void {
    const wasAlreadyPlayingBgm = !this.bossMode && !this.intentionallyPaused && this.bgmSource !== null;
    this.bossMode = false;
    this.intentionallyPaused = false;
    if (wasAlreadyPlayingBgm) return;
    this.stopCurrentSource();
    void this.ensureDecodedAndPlay(false);
  }

  playBossMusic(): void {
    const wasAlreadyPlayingBoss = this.bossMode && !this.intentionallyPaused && this.bgmSource !== null;
    this.bossMode = true;
    this.intentionallyPaused = false;
    if (wasAlreadyPlayingBoss) return;
    this.stopCurrentSource();
    void this.ensureDecodedAndPlay(true);
  }

  stopMusic(): void {
    this.intentionallyPaused = true;
    if (this.muted) {
      this.stopCurrentSource();
    }
  }

  playPunch(heavy = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 160 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + (heavy ? 0.16 : 0.1));

    gain.gain.setValueAtTime(heavy ? 0.35 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.17 : 0.11));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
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
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.15, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.13);
    });
  }

  playGoChime(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
    this.speakGoShout();
  }

  private speakGoShout(): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance('GO! GO! GO! GO!');
      utter.rate = 1.28;
      utter.pitch = 1.24;
      utter.volume = 1.0;
      const voices = window.speechSynthesis.getVoices();
      const youngAdultVoice = voices.find(
        (v) => /en/i.test(v.lang) && /david|mark|alex|daniel|guy|ryan|google us english/i.test(v.name)
      );
      if (youngAdultVoice) utter.voice = youngAdultVoice;
      utter.onend = () => this.resumeIfNeeded();
      utter.onerror = () => this.resumeIfNeeded();
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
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

  playTireScreech(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1280, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.34);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  speakCopLine(text = 'Hello Dragons', pitch = 0.8, rate = 0.95): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = rate;
      utter.pitch = pitch;
      utter.volume = 1.0;
      utter.onend = () => this.resumeIfNeeded();
      utter.onerror = () => this.resumeIfNeeded();
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  }
}
