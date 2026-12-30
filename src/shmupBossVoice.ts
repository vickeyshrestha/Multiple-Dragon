import type { SoundEngine } from './audio';

/**
 * Voice lines for a shmup boss (Stage 1-2 mid-boss Chovar ko Giddha, Stage 3-1 boss Udney Momo):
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
    private readonly gain = 2.6,
    /** creature calls: played as recorded (no voice EQ, so a growl keeps its low end) */
    private readonly raw = false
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

  /** a call on cue (a screech / roar moment of the fight): a random one, unless one is already playing */
  cry(): void {
    if (this.busy || this.taunts.length === 0) return;
    let i = Math.floor(Math.random() * this.taunts.length);
    if (this.taunts.length > 1 && i === this.last) i = (i + 1) % this.taunts.length;
    this.last = i;
    this.say(this.taunts[i]);
  }

  private say(url: string): void {
    this.busy = true;
    const done = () => {
      this.busy = false;
      this.cooldown = this.gap + Math.random() * 6; // `gap` s minimum, a little random on top
    };
    if (this.raw) this.sound.playRawClip(url, this.gain, done);
    else this.sound.playVoiceClip(url, this.gain, done);
  }
}

/** Stage 1-2 mid-boss Chovar ko Giddha (the vulture): eagle / hawk cries */
export const EAGLE_CRIES = ['/audio/voice/eagle_1.mp3', '/audio/voice/eagle_2.mp3', '/audio/voice/hawk_cry.mp3'];
/** Stage 3-2 final boss and the run-and-gun (Stage 2-2) bosses: monster growls */
export const MONSTER_GROWLS = ['/audio/voice/growl_1.mp3', '/audio/voice/growl_2.mp3', '/audio/voice/growl_3.mp3'];
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
/** a creature's calls: a random one when it shows up, then random ones every few seconds and on cue */
export function creatureVoice(sound: SoundEngine, calls: string[], gap = 5, gain = 1.4): ShmupBossVoice {
  return new ShmupBossVoice(sound, pick(calls), calls, gap, gain, true);
}

export const BOSS_VOICE = {
  intro: '/audio/voice/boss_no_mercy.mp3',
  taunts: ['/audio/voice/boss_taunt_1.mp3', '/audio/voice/boss_taunt_2.mp3', '/audio/voice/boss_taunt_3.mp3', '/audio/voice/boss_taunt_4.mp3'],
};
