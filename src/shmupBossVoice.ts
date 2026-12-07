import type { SoundEngine } from './audio';

/**
 * Voice lines for a shmup boss (Stage 1-2 mid-boss Chovar ko Putali, Stage 3-1 boss Udney Momo):
 * - the intro line plays (loud) the moment the boss shows up, always first;
 * - while the fight is on, a random taunt (never the same one twice in a row) plays every so often;
 * - lines never overlap, and at least `gap` seconds pass between the end of one line and the start of the next.
 */
export class ShmupBossVoice {
  private busy = false;
  private cooldown = 0;
  private started = false;
  private active = false;
  private last = -1;

  constructor(
    private readonly sound: SoundEngine,
    private readonly intro: string,
    private readonly taunts: string[],
    private readonly gap = 8,
    private readonly gain = 2.6
  ) {
    sound.warmVoices([intro, ...taunts]);
  }

  /** boss shows up: the intro line, once */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.active = true;
    this.say(this.intro);
  }

  /** boss down / gone: no more taunts (a line already playing finishes) */
  stop(): void {
    this.active = false;
  }

  update(dt: number, fighting: boolean): void {
    if (this.busy) return;
    this.cooldown -= dt;
    if (!this.active || !fighting || this.cooldown > 0 || this.taunts.length === 0) return;
    let i = Math.floor(Math.random() * this.taunts.length);
    if (this.taunts.length > 1 && i === this.last) i = (i + 1 + Math.floor(Math.random() * (this.taunts.length - 1))) % this.taunts.length;
    this.last = i;
    this.say(this.taunts[i]);
  }

  private say(url: string): void {
    this.busy = true;
    this.sound.playVoiceClip(url, this.gain, () => {
      this.busy = false;
      this.cooldown = this.gap + Math.random() * 6; // 8 s minimum, a little random on top
    });
  }
}

export const BOSS_VOICE = {
  intro: '/audio/voice/boss_no_mercy.mp3',
  taunts: ['/audio/voice/boss_taunt_1.mp3', '/audio/voice/boss_taunt_2.mp3', '/audio/voice/boss_taunt_3.mp3', '/audio/voice/boss_taunt_4.mp3'],
};
