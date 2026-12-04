"""Chroma-key a 2 rows x 3 landmark sheet (#00FF00 bg) into 6 trimmed HD landmark PNGs.
Splits each row by empty column gaps (art doesn't sit on an even grid).
Run: python scratch/process_landmarks.py [kathmandu|pokhara]
pokhara: Sarangkot frame keeps only its largest connected shape (drops floating paragliders).
"""
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

SETS = {
    'kathmandu': ('scratch/kathmandu_landmarks_src.png', 'public/sprites/props/landmarks/{}.png',
                  [['boudhanath', 'pashupatinath', 'hanuman_dhoka'], ['dharahara', 'swayambhunath', 'ghantaghar']], set()),
    'pokhara': ('scratch/pokhara_landmarks_src.png', 'public/sprites/props/landmarks_pokhara/{}.png',
                [['shanti_stupa', 'tal_barahi', 'bindhyabasini'], ['sarangkot', 'pumdikot_shiva', 'jangchub_choeling']], {'sarangkot'}),
}
SRC, OUT, NAMES, LARGEST_ONLY = SETS[sys.argv[1] if len(sys.argv) > 1 else 'kathmandu']
MAX_H = 720


def keep_largest_component(rgba):
    """Zero alpha outside the largest 8-connected opaque blob (computed on a 1/4 grid, then upsampled)."""
    a = rgba[..., 3] > 30
    h, w = a.shape
    s = 4
    small = a[: h // s * s, : w // s * s].reshape(h // s, s, w // s, s).any((1, 3))
    lab = np.zeros(small.shape, np.int32)
    sizes, cur = {}, 0
    for y0 in range(small.shape[0]):
        for x0 in range(small.shape[1]):
            if small[y0, x0] and not lab[y0, x0]:
                cur += 1; n = 0; q = deque([(y0, x0)]); lab[y0, x0] = cur
                while q:
                    y, x = q.popleft(); n += 1
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = y + dy, x + dx
                            if 0 <= ny < small.shape[0] and 0 <= nx < small.shape[1] and small[ny, nx] and not lab[ny, nx]:
                                lab[ny, nx] = cur; q.append((ny, nx))
                sizes[cur] = n
    best = max(sizes, key=sizes.get)
    keep = np.kron(lab == best, np.ones((s, s), bool))
    full = np.zeros((h, w), bool)
    full[: keep.shape[0], : keep.shape[1]] = keep
    out = rgba.copy()
    out[..., 3][~full] = 0
    return out

im = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
H, W, _ = im.shape
r, g, b = im[..., 0], im[..., 1], im[..., 2]
spill = g - np.maximum(r, b)
alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)
alpha[(g > 150) & (spill > 90)] = 0
a_img = Image.fromarray((alpha * 255).astype(np.uint8))
solid = np.asarray(a_img.filter(ImageFilter.MinFilter(3))) > 250
edge = (alpha > 0) & ~solid
gg = g.copy()
gg[edge] = np.minimum(g[edge], np.maximum(r[edge], b[edge]))
alpha[alpha < 0.08] = 0
rgba = np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)
mask = rgba[..., 3] > 30

for ri in range(2):
    y0, y1 = ri * H // 2, (ri + 1) * H // 2
    cols = mask[y0:y1].any(0)
    runs, start, gap = [], None, 0
    for x in range(W):
        if cols[x]:
            if start is None: start = x
            gap = 0; end = x
        elif start is not None:
            gap += 1
            if gap > 25:
                runs.append((start, end + 1)); start = None
    if start is not None: runs.append((start, end + 1))
    runs = [ru for ru in runs if ru[1] - ru[0] > 80]
    assert len(runs) == 3, (ri, runs)
    for ci, (x0, x1) in enumerate(runs):
        sub = rgba[y0:y1, x0:x1]
        if NAMES[ri][ci] in LARGEST_ONLY:
            sub = keep_largest_component(sub)
        ys, xs = np.nonzero(sub[..., 3] > 30)
        crop = Image.fromarray(sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
        if crop.height > MAX_H:
            crop = crop.resize((round(crop.width * MAX_H / crop.height), MAX_H), Image.LANCZOS)
        crop.save(OUT.format(NAMES[ri][ci]), optimize=True)
        print(NAMES[ri][ci], crop.size)
