// Deploys the web build to Cloudflare Pages: https://injured-dragons.pages.dev
//   node cloudflare/deploy-pages.mjs            (build + upload)
//   node cloudflare/deploy-pages.mjs --build-only (just build .cfpages/, e.g. for `npx wrangler pages dev .cfpages`)
// Runs the normal Vite build (dist/), mirrors it into .cfpages/ (hard links: instant, no extra space), adds the
// video Range Worker (_worker.js, limited to *.mp4 by _routes.json so every other file is a free static request),
// the response headers and a real 404 page, then uploads it with wrangler. Vercel keeps deploying as before.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, linkSync, copyFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const PROJECT = 'injured-dragons';
const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const out = join(root, '.cfpages');

execSync('npm run build', { cwd: root, stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });
const sizes = {};
const big = [];
let n = 0;
(function walk(rel) {
  for (const e of readdirSync(join(dist, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) {
      walk(r);
      continue;
    }
    const src = join(dist, r);
    const dst = join(out, r);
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
writeFileSync(
  join(out, '_headers'),
  ['/version.json', '  Access-Control-Allow-Origin: *', '  Cache-Control: no-cache, max-age=0', ''].join('\n')
);
// without a 404.html Pages answers every missing path with index.html (200), unlike Vercel: keep real 404s
writeFileSync(
  join(out, '404.html'),
  '<!DOCTYPE html><title>Not found</title><p>Not found. <a href="/">Play Injured Dragons</a></p>'
);
console.log(`.cfpages: ${n} files, ${Object.keys(sizes).length} videos`);

if (!process.argv.includes('--build-only')) {
  execSync(`npx --yes wrangler pages deploy . --project-name ${PROJECT} --branch main --commit-dirty=true`, {
    cwd: out,
    stdio: 'inherit',
  });
}
