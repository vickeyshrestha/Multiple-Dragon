/**
 * Stage 1-2 Star Fox-style radio overlay: a persistent, lightweight HTML box layered over the game canvas.
 * Built once; per frame it only touches the DOM when another character is typed (no canvas draw calls, no per-frame
 * allocations). Portrait = the pilot's whole photo on a small canvas; while the pilot talks the jaw below the marked
 * mouth line drops (talkingPortrait), under a CSS scanline / static overlay with a blinking signal tag.
 */

import { drawTalkingPortrait, mouthFor, talkOpen, type MouthLine } from './talkingPortrait';
import { offCanvasCacheReset, onCanvasCacheReset } from './canvasReset';
import { speakerVoice } from './speakerVoices';

export interface RadioLine {
  /** tag in the signal box: P1..P4, or e.g. "ALIEN" */
  tag: string;
  /** speaker name shown above the text */
  name: string;
  portrait: string;
  color: string;
  text: string;
  /** enemy transmissions: red frame, heavier static */
  hostile?: boolean;
}

export interface RadioSound {
  playRadioChirp(alien?: boolean): void;
  playTypeBlip(): void;
  playRadioVoice?(url: string): void;
  stopRadioVoice?(): void;
}


const STYLE_ID = 'shmup-radio-style';
const CSS = `
.sr-box{position:absolute;left:1.6%;bottom:3%;width:min(58%,640px);display:flex;gap:12px;align-items:stretch;
  z-index:28;pointer-events:none;font-family:"Press Start 2P",monospace;opacity:0;transform:translateY(12px);
  transition:opacity .18s,transform .18s}
.sr-box.on{opacity:1;transform:none}
.sr-pt{position:relative;flex:0 0 auto;width:96px;height:96px;border:3px solid #38bdf8;background:#020617;
  box-shadow:0 0 0 3px #0b1220,0 0 14px rgba(56,189,248,.55);overflow:hidden;image-rendering:pixelated}
.sr-hostile .sr-pt{border-color:#f43f5e;box-shadow:0 0 0 3px #1a0710,0 0 16px rgba(244,63,94,.6)}
.sr-cv{position:absolute;inset:0;width:100%;height:100%;filter:contrast(1.12) saturate(.88) sepia(.12)}
.sr-scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.38) 0 1px,transparent 1px 3px);
  mix-blend-mode:multiply}
.sr-static{position:absolute;inset:-50%;opacity:.16;background-size:64px 64px;animation:srNoise .25s steps(4) infinite}
.sr-hostile .sr-static{opacity:.34}
@keyframes srNoise{0%{transform:translate(0,0)}25%{transform:translate(-9%,6%)}50%{transform:translate(7%,-8%)}75%{transform:translate(-5%,-4%)}100%{transform:translate(0,0)}}
.sr-tag{position:absolute;top:3px;left:3px;padding:2px 3px;font-size:7px;color:#020617;background:#38bdf8;
  animation:srBlink .7s steps(1) infinite}
.sr-hostile .sr-tag{background:#f43f5e;color:#fff}
@keyframes srBlink{50%{opacity:.25}}
.sr-txt{flex:1 1 auto;min-height:96px;box-sizing:border-box;padding:10px 12px;background:rgba(2,6,23,.82);
  border:3px solid #38bdf8;box-shadow:0 0 0 3px #0b1220;color:#e2e8f0;font-size:11px;line-height:1.75}
.sr-hostile .sr-txt{border-color:#f43f5e;color:#fecdd3}
.sr-name{font-size:9px;margin-bottom:6px;letter-spacing:1px}
.sr-hint{position:absolute;right:8px;bottom:4px;font-size:6px;color:#64748b}
.sr-box.sr-top{bottom:auto;top:10%}
.sr-box.sr-dock{bottom:auto;transform:none;box-sizing:border-box;padding:6px 8px;gap:8px}
.sr-dock .sr-pt{width:auto;height:100%;aspect-ratio:1/1;box-sizing:border-box}
.sr-dock .sr-txt{min-height:0;overflow:hidden;padding:6px 8px}
@media (max-width:760px),(max-height:430px){.sr-box{width:calc(100% - 3.2%);gap:8px}.sr-pt{width:64px;height:64px}
  .sr-txt{min-height:64px;font-size:8px;padding:7px 8px}.sr-name{font-size:7px;margin-bottom:4px}}
`;

function noiseDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!g) return '';
  const img = g.createImageData(64, 64);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

export class ShmupRadio {
  private box: HTMLDivElement;
  private cv: HTMLCanvasElement;
  private img: HTMLImageElement | null = null;
  private mouth: MouthLine | undefined;
  private frame = -1;
  private talkT = 0;
  private imgCache = new Map<string, HTMLImageElement>();
  private tag: HTMLDivElement;
  private name: HTMLDivElement;
  private body: HTMLSpanElement;
  private queue: RadioLine[] = [];
  private cur: RadioLine | null = null;
  private shown = 0;
  private charAcc = 0;
  private hold = 0;
  private gap = 0;
  private blipAcc = 0;
  private docked = false;
  /** a hero's gibberish voice is playing for the line being typed */
  private voiced = false;
  /** end-of-stage talk: no reading time to spare for a fight, so the lines follow one another quicker */
  brisk = false;

  constructor(private host: HTMLElement, private sound: RadioSound) {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    this.box = document.createElement('div');
    this.box.className = 'sr-box';
    this.box.innerHTML = `<div class="sr-pt"><canvas class="sr-cv"></canvas><div class="sr-static"></div><div class="sr-scan"></div><div class="sr-tag"></div></div><div class="sr-txt"><div class="sr-name"></div><span class="sr-body"></span><div class="sr-hint">${'ontouchstart' in window ? 'PUNCH: SKIP' : 'Z / ENTER: SKIP'}</div></div>`;
    this.cv = this.box.querySelector('.sr-cv') as HTMLCanvasElement;
    this.tag = this.box.querySelector('.sr-tag') as HTMLDivElement;
    this.name = this.box.querySelector('.sr-name') as HTMLDivElement;
    this.body = this.box.querySelector('.sr-body') as HTMLSpanElement;
    (this.box.querySelector('.sr-static') as HTMLDivElement).style.backgroundImage = `url(${noiseDataUrl()})`;
    host.appendChild(this.box);
    onCanvasCacheReset(this.onGpuReset);
  }

  /** GPU process crash (iOS): decoded photos and the portrait canvas are wiped; reload and redraw them */
  private onGpuReset = (): void => {
    this.imgCache.clear();
    this.img = null;
    this.cv.width = this.cv.height = 0;
    if (this.cur) this.setPortrait(this.cur.portrait);
  };

  /** Queue a block of lines (they play back to back). */
  play(lines: RadioLine[]): void {
    this.queue.push(...lines);
    // portrait (no dock): the jets fly at the bottom, so the radio sits up under the HUD instead
    this.box.classList.toggle('sr-top', !this.docked && this.host.clientHeight > this.host.clientWidth * 1.1);
  }

  /**
   * Touch devices: pin the box into a dedicated comms strip under the play area (host-relative CSS px), so it
   * never covers a jet; null = the floating desktop placement.
   */
  dock(r: { left: number; top: number; width: number; height: number } | null): void {
    const st = this.box.style;
    if (!r) {
      if (!this.docked) return;
      this.docked = false;
      this.box.classList.remove('sr-dock');
      st.left = st.top = st.width = st.height = '';
      return;
    }
    this.docked = true;
    this.box.classList.add('sr-dock');
    this.box.classList.remove('sr-top');
    st.left = `${Math.round(r.left)}px`;
    st.top = `${Math.round(r.top)}px`;
    st.width = `${Math.round(r.width)}px`;
    st.height = `${Math.round(r.height)}px`;
  }

  get busy(): boolean {
    return this.cur !== null || this.queue.length > 0;
  }

  /** Skip: finish typing the current line, or (when it is fully typed) jump to the next. */
  skip(): void {
    if (!this.cur) return;
    if (this.shown < this.cur.text.length) {
      this.shown = this.cur.text.length;
      this.body.textContent = this.cur.text;
      this.endVoice();
      this.box.classList.remove('sr-talk');
      this.drawFace(0);
    } else {
      this.hold = 0;
    }
  }

  /** Something is happening right now: these lines come next, before the ones still waiting. */
  interject(lines: RadioLine[]): void {
    this.queue.unshift(...lines);
    this.play([]);
  }

  /** Ends the line on screen now. */
  cut(): void {
    if (!this.cur) return;
    this.skip();
    this.hold = 0;
  }

  /** Drop the lines still waiting (the one on screen finishes). */
  dropQueued(): void {
    this.queue.length = 0;
  }

  /** the hero stops talking (line fully typed, skipped or cleared) */
  private endVoice(): void {
    if (!this.voiced) return;
    this.voiced = false;
    this.sound.stopRadioVoice?.();
  }

  clear(): void {
    this.endVoice();
    this.queue.length = 0;
    this.cur = null;
    this.box.classList.remove('on', 'sr-talk');
  }

  update(dt: number): void {
    if (!this.cur) {
      if (this.gap > 0) {
        this.gap -= dt;
        return;
      }
      const next = this.queue.shift();
      if (!next) return;
      this.cur = next;
      this.shown = 0;
      this.charAcc = 0;
      // 3.5 - 5 s on screen after typing completes, scaled by length
      this.hold = this.brisk ? Math.max(1.5, Math.min(2.8, 0.7 + next.text.length * 0.02)) : Math.max(3.5, Math.min(5, 1.4 + next.text.length * 0.04));
      this.setPortrait(next.portrait);
      this.tag.textContent = next.tag;
      this.name.textContent = next.name;
      this.name.style.color = next.color;
      this.body.textContent = '';
      this.box.classList.toggle('sr-hostile', !!next.hostile);
      this.box.classList.add('on', 'sr-talk');
      this.sound.playRadioChirp(!!next.hostile);
      const voice = this.sound.playRadioVoice ? speakerVoice(next.name, next.portrait) : null;
      this.voiced = !!voice;
      if (voice) this.sound.playRadioVoice!(voice);
      return;
    }
    const line = this.cur;
    if (this.shown < line.text.length) {
      this.talkT += dt;
      this.drawFace(talkOpen(this.talkT));
      this.charAcc += dt * (this.brisk ? 70 : 46);
      const n = Math.min(line.text.length, Math.floor(this.charAcc));
      if (n !== this.shown) {
        this.shown = n;
        this.body.textContent = line.text.slice(0, n);
        this.blipAcc += 1;
        if (this.blipAcc >= 3 && !this.voiced) {
          this.blipAcc = 0;
          this.sound.playTypeBlip();
        }
      }
      if (this.shown >= line.text.length) {
        this.endVoice();
        this.box.classList.remove('sr-talk');
        this.drawFace(0);
      }
      return;
    }
    this.hold -= dt;
    if (this.hold <= 0) {
      this.cur = null;
      this.gap = 0.25;
      if (this.queue.length === 0) this.box.classList.remove('on');
    }
  }

  private setPortrait(src: string): void {
    let img = this.imgCache.get(src);
    if (!img) {
      img = new Image();
      img.src = src;
      this.imgCache.set(src, img);
    }
    this.img = img;
    this.mouth = mouthFor(src);
    this.frame = -1;
    this.talkT = 0;
    if (!img.complete) img.onload = () => { if (this.img === img) { this.frame = -1; this.drawFace(this.box.classList.contains('sr-talk') ? 1 : 0); } };
    this.drawFace(0);
  }

  /** redraw the photo only when the jaw frame changes (or the box resized) */
  private drawFace(open: number): void {
    const img = this.img;
    if (!img || !img.complete || !img.naturalWidth) return;
    const pw = this.cv.clientWidth || 96;
    const ph = this.cv.clientHeight || 96;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(16, Math.round(pw * dpr));
    const ch = Math.max(16, Math.round(ph * dpr));
    if (this.cv.width !== cw || this.cv.height !== ch) {
      this.cv.width = cw;
      this.cv.height = ch;
      this.frame = -1;
    }
    if (open === this.frame) return;
    this.frame = open;
    const g = this.cv.getContext('2d');
    if (!g) return;
    drawTalkingPortrait(g, img, img.naturalWidth, img.naturalHeight, 0, 0, cw, ch, this.mouth, open, '#020617');
  }

  destroy(): void {
    this.endVoice();
    offCanvasCacheReset(this.onGpuReset);
    this.box.remove();
  }
}
