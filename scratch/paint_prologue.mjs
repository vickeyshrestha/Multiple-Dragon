// Paints the panels of the graphic novels (public/prologue/<panel>.webp): each one is put together from the
// game's own sprites, portraits and backgrounds, then turned into a dark painting: brush strokes
// (Kuwahara filter), ink along the edges, crushed shadows, two-colour grading, paint grain.
// node paint_prologue.mjs <repo> <out dir> [panel ...]     (run where puppeteer-core and sharp are installed; needs Chrome)
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'fs';
import http from 'http';
import { PANELS as PROLOGUES } from './prologue_panels.mjs';
import { PANELS as CHAPTERS } from './chapter_panels.mjs';
const PANELS = { ...PROLOGUES, ...CHAPTERS };
const [, , repo, out, ...only] = process.argv;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.slice(1)); if (!u) return r.setHeader('content-type', 'text/html'), r.end('<body>'); const f = `${repo}/public/${u}`; if (fs.existsSync(f)) return r.end(fs.readFileSync(f)); r.statusCode = 404; r.end(); }).listen(0);
await new Promise((r) => srv.on('listening', r));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
fs.mkdirSync(out, { recursive: true });
const names = Object.keys(PANELS).filter((n) => !only.length || only.some((o) => n.startsWith(o)));
const work = async () => {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'log' && console.log(m.text()));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.addScriptTag({ content: fs.readFileSync(new URL('./prologue_paint_page.js', import.meta.url), 'utf8') });
  for (let n; (n = names.shift()); ) {
    const [W, H, grade, draw, who] = PANELS[n]; // who = the hero a panel is painted for
    try {
      const url = await p.evaluate(`paintPanel(${W},${H},${JSON.stringify(grade)},${who ? `(k)=>(${draw})(k,${JSON.stringify(who)})` : draw.toString()},${[...n].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 99991})`);
      const r = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: 84, effort: 6 }).toFile(`${out}/${n}.webp`);
      console.log(n, W, H, Math.round(r.size / 1024) + ' KB');
    } catch (e) { console.log('FAILED', n, e.message.slice(0, 300)); }
  }
};
await Promise.all([work(), work(), work(), work()]);
await b.close(); srv.close();
