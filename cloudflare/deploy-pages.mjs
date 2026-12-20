// Deploys the web build to Cloudflare Pages: https://injured-dragons.pages.dev
//   node cloudflare/deploy-pages.mjs            (build + upload)
//   node cloudflare/deploy-pages.mjs --build-only (just build .cfpages/, e.g. for `npx wrangler pages dev .cfpages`)
// Runs the normal Vite build (dist/), mirrors it into .cfpages/ (hard links: instant, no extra space), adds the
// video Range Worker (_worker.js, limited to *.mp4 by _routes.json so every other file is a free static request),
// the response headers and a real 404 page, then uploads it with wrangler. Vercel keeps deploying as before.
// Lighter web copies (cloudflare/web-video/, made by make-web-videos.mjs) stand in for the cutscene videos here only:
// dist/ and the APK / EXE / DMG keep the originals.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, linkSync, copyFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const PROJECT = 'injured-dragons';
const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const out = join(root, '.cfpages');
const webVideo = join(root, 'cloudflare/web-video');
const webManifest = JSON.parse(readFileSync(join(webVideo, 'manifest.json'), 'utf8'));
const sha1 = (f) => createHash('sha1').update(readFileSync(f)).digest('hex');

execSync('npm run build', { cwd: root, stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });
const sizes = {};
const big = [];
let n = 0;
let webSaved = 0;
(function walk(rel) {
  for (const e of readdirSync(join(dist, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) {
      walk(r);
      continue;
    }
    let src = join(dist, r);
    const dst = join(out, r);
    if (/^video\/[^/]+\.mp4$/.test(r)) {
      const web = webManifest[e.name];
      if (!web) throw new Error(`No web copy of ${r}: run node cloudflare/make-web-videos.mjs <ffmpeg>`);
      if (web.source_sha1 !== sha1(src)) throw new Error(`${r} changed since its web copy was made: run node cloudflare/make-web-videos.mjs <ffmpeg>`);
      src = join(webVideo, e.name);
      webSaved += statSync(join(dist, r)).size - statSync(src).size;
    }
    const size = statSync(src).size;
    if (size > 25 * 1024 * 1024) big.push(r);
    mkdirSync(dirname(dst), { recursive: true });
    try {
      linkSync(src, dst);
    } catch {
      copyFileSync(src, dst);
    }
    if (r.endsWith('.mp4')) sizes['/' + r] = size;
    n++;
  }
})('');
if (big.length) throw new Error('Over the 25 MiB Cloudflare Pages file limit: ' + big.join(', '));

const worker = readFileSync(join(root, 'cloudflare/worker.js'), 'utf8').replace(
  /^import SIZES from .*$/m,
  'const SIZES = ' + JSON.stringify(sizes) + ';'
);
writeFileSync(join(out, '_worker.js'), worker);
writeFileSync(join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/*.mp4'], exclude: [] }));
// same as vercel.json: the APK updater / menu badge read /version.json from other origins, always fresh
// Browser caching, so a return visit doesn't download the game again. Vite's hashed bundles never change under
// the same name: a year. Everything else keeps its name when it changes: used straight from the cache for a day,
// then still shown at once while the browser checks for a newer copy in the background. index.html and version.json
// are always checked (Pages default). The videos get the same rule from the Worker.
const SWR = 'public, max-age=86400, stale-while-revalidate=604800';
const hashed = readdirSync(join(dist, 'assets')).filter((f) => /-[\w-]{8}\.(js|css)$/.test(f));
const folders = readdirSync(dist, { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name !== 'assets' && e.name !== 'video')
  .map((e) => e.name);
const assetFolders = readdirSync(join(dist, 'assets'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => 'assets/' + e.name);
const rootFiles = readdirSync(dist).filter((f) => /\.(png|jpe?g|webp|ico|svg)$/.test(f));
writeFileSync(
  join(out, '_headers'),
  [
    '/version.json', '  Access-Control-Allow-Origin: *', '  Cache-Control: no-cache, max-age=0',
    ...hashed.flatMap((f) => [`/assets/${f}`, '  Cache-Control: public, max-age=31536000, immutable']),
    ...[...folders, ...assetFolders].flatMap((d) => [`/${d}/*`, `  Cache-Control: ${SWR}`]),
    ...rootFiles.flatMap((f) => [`/${f}`, `  Cache-Control: ${SWR}`]),
    '',
  ].join('\n')
);
// without a 404.html Pages answers every missing path with index.html (200), unlike Vercel: keep real 404s
writeFileSync(
  join(out, '404.html'),
  '<!DOCTYPE html><title>Not found</title><p>Not found. <a href="/">Play Injured Dragons</a></p>'
);
console.log(`.cfpages: ${n} files, ${Object.keys(sizes).length} videos (web copies, ${(webSaved / 1048576).toFixed(1)} MB lighter)`);

if (!process.argv.includes('--build-only')) {
  execSync(`npx --yes wrangler pages deploy . --project-name ${PROJECT} --branch main --commit-dirty=true`, {
    cwd: out,
    stdio: 'inherit',
  });
}
