"""Chroma-key the two Kathmandu Newari NPC sheets and build one fixed-size frame strip per character.
Figures are found by empty-column gaps per row, then grouped into characters. Every frame of a character is
aligned on its bottom edge (feet/cut line) and leg-mass centre, so the strip has zero baseline jitter.
Output: public/sprites/npcs_ktm/<name>.png (frames side by side) + meta printed for stageRenderer.
Run: python scratch/process_npcs.py
"""
import json
import numpy as np
from PIL import Image, ImageFilter

TARGET_H = 300  # stored frame height (drawn ~100-150px)
SHEETS = [
    ('scratch/ktm_npcs_1_src.png', [[('grandfather', 2), ('newari_woman', 2)], [('young_man', 2), ('schoolgirl', 2)]]),
    ('scratch/ktm_npcs_2_src.png', [[('grandmother', 2), ('chiya_vendor', 2)], [('young_woman', 3), ('boy', 2)]]),
]

def key(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)
    alpha[(g > 150) & (spill > 90)] = 0
    solid = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 250
    edge = (alpha > 0) & ~solid
    gg = g.copy()
    gg[edge] = np.minimum(g[edge], np.maximum(r[edge], b[edge]))
    alpha[alpha < 0.1] = 0
    return np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)

def figures(m):
    """Split a row mask into figure masks: 8-connected blobs on a 1/2 grid; small blobs join the nearest big one."""
    from collections import deque
    s = 2
    h, w = m.shape
    sm = m[: h // s * s, : w // s * s].reshape(h // s, s, w // s, s).any((1, 3))
    lab = np.zeros(sm.shape, np.int32)
    info = []
    cur = 0
    for y0 in range(sm.shape[0]):
        row = sm[y0]
        for x0 in np.nonzero(row & (lab[y0] == 0))[0]:
            if lab[y0, x0]:
                continue
            cur += 1
            q = deque([(y0, x0)]); lab[y0, x0] = cur; n = 0; sx = 0
            while q:
                y, x = q.popleft(); n += 1; sx += x
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        ny, nx = y + dy, x + dx
                        if 0 <= ny < sm.shape[0] and 0 <= nx < sm.shape[1] and sm[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = cur; q.append((ny, nx))
            info.append((cur, n, sx / n))
    big = [i for i in info if i[1] > 3000]
    big.sort(key=lambda i: i[2])
    remap = np.zeros(cur + 1, np.int32)
    for idx, (l, _, _) in enumerate(big):
        remap[l] = idx + 1
    for l, n, cx in info:
        if remap[l] == 0:
            remap[l] = 1 + int(np.argmin([abs(cx - b[2]) for b in big]))
    full = np.kron(remap[lab], np.ones((s, s), np.int32))
    out = np.zeros((h, w), np.int32)
    out[: full.shape[0], : full.shape[1]] = full
    return [(out == i + 1) & m for i in range(len(big))]

meta = {}
for path, rows in SHEETS:
    rgba = key(path)
    H, W = rgba.shape[:2]
    mask = rgba[..., 3] > 40
    for ri, chars in enumerate(rows):
        y0, y1 = ri * H // 2, (ri + 1) * H // 2
        runs = figures(mask[y0:y1])
        need = sum(n for _, n in chars)
        assert len(runs) == need, (path, ri, len(runs))
        k = 0
        for name, n in chars:
            frames = []
            for fig in runs[k:k + n]:
                sub = rgba[y0:y1].copy()
                sub[..., 3][~fig] = 0
                ys, xs = np.nonzero(sub[..., 3] > 40)
                sub = sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
                a = sub[..., 3] > 40
                low = a[int(a.shape[0] * 0.75):]
                cx = np.nonzero(low)[1].mean()  # leg / lower-body centre
                frames.append((sub, cx))
            k += n
            # common canvas: align bottoms and lower-body centres
            left = max(cx for _, cx in frames)
            right = max(f.shape[1] - cx for f, cx in frames)
            fh = max(f.shape[0] for f, _ in frames)
            fw = int(np.ceil(left + right))
            canv = []
            for f, cx in frames:
                c = np.zeros((fh, fw, 4), np.uint8)
                ox = int(round(left - cx)); oy = fh - f.shape[0]
                c[oy:oy + f.shape[0], ox:ox + f.shape[1]] = f
                canv.append(Image.fromarray(c))
            tw = round(fw * TARGET_H / fh)
            strip = Image.new('RGBA', (tw * n, TARGET_H), (0, 0, 0, 0))
            for i, c in enumerate(canv):
                strip.paste(c.resize((tw, TARGET_H), Image.LANCZOS), (i * tw, 0))
            strip.save(f'public/sprites/npcs_ktm/{name}.png', optimize=True)
            meta[name] = {'frames': n, 'fw': tw, 'fh': TARGET_H}
            print(name, n, tw, TARGET_H)
print(json.dumps(meta))
