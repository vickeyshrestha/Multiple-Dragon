// Cloudflare Pages static assets ignore Range requests (always a 200 with the whole file), and iOS Safari will not
// play a video without 206 partial responses. This Worker runs only for *.mp4 (see _routes.json written by
// deploy-pages.mjs): it fetches the asset and streams back just the asked-for bytes. Every other file stays a plain
// (free) static request.
import SIZES from './sizes.json'; // replaced with the real video sizes by deploy-pages.mjs

export default {
  async fetch(req, env) {
    const range = req.headers.get('Range');
    const fwd = new Headers(req.headers);
    if (range) {
      fwd.delete('Range');
      fwd.delete('If-None-Match');
      fwd.delete('If-Modified-Since');
      fwd.delete('If-Range');
    }
    const res = await env.ASSETS.fetch(new Request(req.url, { method: 'GET', headers: fwd }));
    const head = req.method === 'HEAD';
    const out = new Headers(res.headers);
    out.set('Accept-Ranges', 'bytes');
    // same browser caching as the other files (see _headers in deploy-pages.mjs)
    if (res.ok) out.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    const size = Number(res.headers.get('Content-Length')) || SIZES[decodeURIComponent(new URL(req.url).pathname)] || 0;
    const m = range && res.status === 200 && size ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
    if (!m || (m[1] === '' && m[2] === '')) {
      if (head && res.body) res.body.cancel();
      return new Response(head ? null : res.body, { status: res.status, headers: out });
    }
    let start, end;
    if (m[1] === '') {
      start = Math.max(0, size - Number(m[2]));
      end = size - 1;
    } else {
      start = Number(m[1]);
      end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
    }
    if (start >= size || start > end) {
      res.body.cancel();
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    const len = end - start + 1;
    out.set('Content-Range', `bytes ${start}-${end}/${size}`);
    out.set('Content-Length', String(len));
    if (head) {
      res.body.cancel();
      return new Response(null, { status: 206, headers: out });
    }
    let pos = 0;
    const slicer = new TransformStream({
      transform(chunk, ctl) {
        const s = pos;
        pos += chunk.byteLength;
        if (pos > start && s <= end) ctl.enqueue(chunk.subarray(Math.max(0, start - s), Math.min(chunk.byteLength, end + 1 - s)));
        if (pos > end) ctl.terminate(); // stop reading the rest of the file
      },
    });
    const { readable, writable } = new FixedLengthStream(len);
    res.body.pipeThrough(slicer).pipeTo(writable).catch(() => {});
    return new Response(readable, { status: 206, headers: out });
  },
};
