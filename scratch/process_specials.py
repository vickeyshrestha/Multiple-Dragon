"""Chroma-key + slice the Level 2 (police sedan bazooka) and Level 3 (Nepal Army F-16) special sheets.

Both sheets are 2x3 grids on green. Police frames are cut with a FIXED window keyed to the car's front bumper and
ground line, so the car body sits at the same pixel in every frame (engine draws centred + bottom-aligned).
The rocket in the fire frame is masked out (the engine flies it as a projectile).
F-16 frames are keyed per cell and trimmed with one shared window (union bbox), keeping the sheet's in-cell motion.
Run: python scratch/process_specials.py
"""
import os
import numpy as np
from PIL import Image


def key(path):
    from PIL import ImageFilter
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)
    alpha[(g > 150) & (spill > 90)] = 0
    solid = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 250
    edge = (alpha > 0) & ~solid
    gg = g.copy()
    semi = edge | (alpha < 0.98)
    gg[semi] = np.minimum(g[semi], np.maximum(r[semi], b[semi]))
    gg = np.minimum(gg, np.maximum(r, b) + 2)
    alpha[alpha < 0.1] = 0
    return np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)

OUT = 'public/sprites/special'
os.makedirs(OUT, exist_ok=True)

# ---------------- Level 2: police sedan ----------------
pol = key('scratch/specials_src/special_level2_police_bazooka.png')
H, W = pol.shape[:2]
cw, ch = W // 3, H // 2
names = [['l2_drive', 'l2_brake', 'l2_aim'], ['l2_fire', 'l2_duck', 'l2_exit']]
SCALE = 0.5
for r in range(2):
    for c in range(3):
        x0, y0 = c * cw, r * ch
        cell = pol[y0:y0 + ch, x0:x0 + cw].copy()
        a = cell[..., 3] > 60
        if r == 1 and c == 0:
            # rocket + its flame trail: right of the muzzle flash, above the hood line
            cell[:int(1190 - y0), 740:, 3] = 0
            a = cell[..., 3] > 60
        ground = np.nonzero(a.any(1))[0].max()
        bump_rows = a[ground - 150:ground - 85]
        bumper = np.nonzero(bump_rows.any(0))[0].max()
        L, R = bumper - 870, bumper + 25
        T, B = ground - 360, ground + 2
        win = np.zeros((B - T, R - L, 4), np.uint8)
        sx0, sy0 = max(0, L), max(0, T)
        sx1, sy1 = min(cw, R), min(ch, B)
        win[sy0 - T:sy1 - T, sx0 - L:sx1 - L] = cell[sy0:sy1, sx0:sx1]
        im = Image.fromarray(win)
        im = im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.LANCZOS)
        im.save(f'{OUT}/{names[r][c]}.png', optimize=True)
        print(names[r][c], im.size, 'bumper', bumper, 'ground', ground)

# ---------------- Level 3: F-16 ----------------
jet = key('scratch/specials_src/special_level3_nepal_army_f16.png')
H, W = jet.shape[:2]
cw, ch = W // 3, H // 2
jn = [['l3_entry', 'l3_lock', 'l3_salvo'], ['l3_barrage', 'l3_climb', 'l3_exit']]
cells = []
for r in range(2):
    for c in range(3):
        cell = jet[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw].copy()
        if jn[r][c] == 'l3_lock':  # red lock-on glow keyed over green turns yellow: pull it back to red
            rr, gg, bb = (cell[..., i].astype(int) for i in range(3))
            yel = (rr > 140) & (gg > 100) & (bb < 110) & (gg > bb + 40)
            cell[..., 1][yel] = np.minimum(gg[yel], bb[yel] + 20).astype(np.uint8)
        cells.append((jn[r][c], cell))
ys0, ys1, xs0, xs1 = ch, 0, cw, 0
for n, cell in cells:
    ys, xs = np.nonzero(cell[..., 3] > 30)
    ys0, ys1, xs0, xs1 = min(ys0, ys.min()), max(ys1, ys.max()), min(xs0, xs.min()), max(xs1, xs.max())
JS = 0.42
for n, cell in cells:
    im = Image.fromarray(cell[ys0:ys1 + 1, xs0:xs1 + 1])
    im = im.resize((round(im.width * JS), round(im.height * JS)), Image.LANCZOS)
    im.save(f'{OUT}/{n}.png', optimize=True)
    print(n, im.size)
