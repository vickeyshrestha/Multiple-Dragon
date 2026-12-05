"""Chroma-key + slice fx_blast_giblets.png (3 rows x 6 cols on #00FF00) into 18 trimmed sprites.

Row 0 = meat chunks, row 1 = bone fragments, row 2 = splatter particles.
Output: public/sprites/special/gib_<row>_<col>.png
Run: python scratch/process_giblets.py [path-to-sheet]
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter


def key(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)
    alpha[(g > 150) & (spill > 90)] = 0
    solid = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 250
    edge = (alpha > 0) & ~solid  # 1px edge ring
    gg = g.copy()
    semi = edge | (alpha < 0.98)
    gg[semi] = np.minimum(g[semi], np.maximum(r[semi], b[semi]))  # de-spill
    gg = np.minimum(gg, np.maximum(r, b) + 2)
    alpha[alpha < 0.1] = 0
    return np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)


src = sys.argv[1] if len(sys.argv) > 1 else 'scratch/specials_src/fx_blast_giblets.png'
OUT = 'public/sprites/special'
os.makedirs(OUT, exist_ok=True)
sheet = key(src)
H, W = sheet.shape[:2]
cw, ch = W / 6, H / 3
MAX_SIDE = 96  # engine draws them at 10-60px; keep a little headroom for hi-dpi
for r in range(3):
    for c in range(6):
        x0, y0, x1, y1 = round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)
        cell = sheet[y0:y1, x0:x1]
        a = cell[..., 3] > 24
        ys, xs = np.nonzero(a)
        if len(xs) == 0:
            print('empty cell', r, c)
            continue
        pad = 3
        T, B = max(0, ys.min() - pad), min(cell.shape[0], ys.max() + pad + 1)
        L, R = max(0, xs.min() - pad), min(cell.shape[1], xs.max() + pad + 1)
        im = Image.fromarray(cell[T:B, L:R])
        k = MAX_SIDE / max(im.width, im.height)
        if k < 1:
            im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        im.save(f'{OUT}/gib_{r}_{c}.png', optimize=True)
        print(f'gib_{r}_{c}', im.size)
