// Makes the lighter web copies of the cutscene videos that only the Cloudflare site serves
// (the APK / EXE / DMG keep the originals in public/video/).
//   node cloudflare/make-web-videos.mjs <path to ffmpeg.exe>
// Same resolution, frame rate and cut; x264 CRF 25 capped at 2.5 Mbps (SSIM ~0.98 against the originals),
// AAC 128 kbps, moov at the front so playback starts before the download ends. About a third of the size.
// manifest.json records each original's SHA-1: deploy-pages.mjs refuses to deploy a web copy whose original has
// changed since, so re-run this after replacing a video.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ff = process.argv[2] || process.env.FFMPEG || 'ffmpeg';
const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'public/video');
const out = join(root, 'cloudflare/web-video');
mkdirSync(out, { recursive: true });

const manifest = {};
for (const name of readdirSync(src).filter((f) => f.endsWith('.mp4')).sort()) {
  const from = join(src, name);
  const to = join(out, name);
  execFileSync(ff, [
    '-y', '-loglevel', 'error', '-i', from,
    '-map_metadata', '-1',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-maxrate', '2500k', '-bufsize', '5000k',
    '-profile:v', 'high', '-level', '4.0', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    to,
  ]);
  const a = statSync(from).size;
  const b = statSync(to).size;
  manifest[name] = { source_sha1: createHash('sha1').update(readFileSync(from)).digest('hex'), source_bytes: a, web_bytes: b };
  console.log(`${name}: ${(a / 1048576).toFixed(1)} MB -> ${(b / 1048576).toFixed(1)} MB`);
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
