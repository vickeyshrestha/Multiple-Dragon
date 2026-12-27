// Reads the lines of src/prologueStory.ts and src/chapterStory.ts aloud with Kokoro-82M (open voice model, Apache 2.0, runs on this computer)
// into <out>/<story id>_NN.m4a.   node speak_prologue.mjs <repo> <out dir> [hero] [start of the story id]   (where kokoro-js is installed; macOS afconvert)
import { KokoroTTS } from 'kokoro-js';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const [, , repo, out, only, part = ''] = process.argv;
const { NOVELS, novelLines } = await import(`file://${encodeURI(repo)}/src/prologueStory.ts`);
const { CHAPTER_STAGES, stageChapter, endingStories } = await import(`file://${encodeURI(repo)}/src/chapterStory.ts`);
const STORIES = Object.values(NOVELS).flatMap((n) => [n, ...CHAPTER_STAGES.map((s) => stageChapter(s, n.hero)), ...endingStories(n.hero)]).filter((s) => (!only || s.hero === only) && s.id.startsWith(part));
// deep = how far the voice is lowered, as if the tape ran slower
const CAST = { saroj: ['am_michael', 0.95, 0.94], kiran: ['am_fenrir', 0.93, 0.95], manoj: ['am_puck', 0.95, 0.95], abhas: ['bm_george', 0.95, 0.96] };
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'speak-'));
export function wav(file, x, rate) { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); x.forEach((v, i) => b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2)); fs.writeFileSync(file, b); }
for (const story of STORIES) {
  const { id, hero } = story;
  const [voice, speed, deep] = CAST[hero]; let sum = 0;
  for (const [i, l] of novelLines(story).entries()) {
    const r = await tts.generate(l.say ?? l.text, { voice, speed: speed * (l.kind === 'shout' ? 1.06 : 1) }), sr = r.sampling_rate;
    let x = Float32Array.from(r.audio), a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < 0.012) a++; while (b > a && Math.abs(x[b]) < 0.008) b--;
    x = x.slice(Math.max(0, a - 600), b + 1800);
    const y = new Float32Array(x.length + sr * 0.35); let low = 0, dc = 0; // close to the microphone: more chest, a small dark room around it
    for (let k = 0; k < y.length; k++) { const v = x[k] ?? 0; dc += (v - dc) * 0.012; low += (v - dc - low) * 0.045; let s = v - dc + low * 0.75; for (const [d, g] of [[0.013, 0.12], [0.023, 0.09], [0.037, 0.07], [0.061, 0.05], [0.097, 0.03]]) s += (x[k - Math.round(d * sr)] ?? 0) * g; y[k] = s; }
    let e = 0, m = 0; for (const v of y) if (Math.abs(v) > 0.02) { e += v * v; m++; } const g = 0.17 / Math.sqrt(e / m); for (let k = 0; k < y.length; k++) y[k] = Math.tanh(y[k] * g * 1.15) * 0.92;
    const n = `${id}_${String(i + 1).padStart(2, '0')}`, w = path.join(tmp, n + '.wav'); wav(w, y, Math.round(sr * deep));
    execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac@24000', '-b', id === hero ? '40000' : '32000', w, path.join(out, n + '.m4a')]); sum += y.length / sr / deep;
  }
  console.log(id, voice, sum.toFixed(1) + ' s');
}
fs.rmSync(tmp, { recursive: true });
