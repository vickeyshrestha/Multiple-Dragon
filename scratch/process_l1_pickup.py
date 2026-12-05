"""Chroma-key + slice the Level 1 special sheet (Nepal Police pickup, 3x3 on #00FF00).

Every frame is cut with ONE window keyed to the truck's front bumper and ground line, so the truck body sits at the
same pixel in every frame (no hopping). Scaled so the bumper-to-bumper length matches the old police/*.png art
(~305px), i.e. same on-screen size with the existing POLICE_TRUCK_SCALE draw scale.
Prints the anchor constants used by the engine (truck centre x, muzzle offset).
Run: python scratch/process_l1_pickup.py
"""
import os
import numpy as np
from PIL import Image, ImageFilter

SRC = 'scratch/specials_src/special_level1_police_pickup.jpg'
OUT = 'public/sprites/special'
OLD_TRUCK_LEN = 305.0
NAMES = [['l1_drive', 'l1_dismount', 'l1_rifle'], ['l1_cover', 'l1_climb', 'l1_parked'], ['l1_mount', 'l1_fire', 'l1_backblast']]


def key(im):
    im = im.astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)
    alpha[(g > 150) & (spill > 90)] = 0
    solid = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 250
    edge = (alpha > 0) & ~solid  # 1px de-spill ring
    gg = g.copy()
    semi = edge | (alpha < 0.98)
    gg[semi] = np.minimum(g[semi], np.maximum(r[semi], b[semi]))
    gg = np.minimum(gg, np.maximum(r, b) + 2)
    alpha[alpha < 0.1] = 0
    return np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)


sheet = np.asarray(Image.open(SRC).convert('RGB'))
H, W = sheet.shape[:2]
# The sheet's rows/columns are not evenly spaced: cut at the measured empty gaps instead of thirds
ROW_BANDS = [(49, 414), (502, 946), (990, 1491)]
COL_BANDS = [[(39, 871), (966, 1835), (1903, 2736)], [(46, 923), (954, 1831), (1855, 2735)], [(48, 900), (972, 1810), (1834, 2731)]]
PAD = 6
cells = {}
for r in range(3):
    for c in range(3):
        (y0, y1), (x0, x1) = ROW_BANDS[r], COL_BANDS[r][c]
        cells[(r, c)] = key(sheet[max(0, y0 - PAD):min(H, y1 + PAD + 1), max(0, x0 - PAD):min(W, x1 + PAD + 1)])


def truck_metrics(cell):
    a = cell[..., 3] > 120
    rgb = cell[..., :3].astype(int)
    # dark tyre rubber / body: ground = lowest row with a wide run of opaque dark pixels
    dark = a & (rgb.max(-1) < 90)
    rows = np.nonzero(dark.sum(1) > 25)[0]
    ground = rows.max()
    band = a[ground - int(0.30 * (ground - rows.min())):ground - 10]
    cols = np.nonzero(band.sum(0) > 3)[0]
    bumper = cols.max()
    return ground, bumper


# truck length from the clean parked frame
g, bump = truck_metrics(cells[(1, 2)])
a = cells[(1, 2)][..., 3] > 120
band = a[g - 160:g - 40]
rear = np.nonzero(band.sum(0) > 3)[0].min()
length = bump - rear
SCALE = OLD_TRUCK_LEN / length
print('truck length src', length, 'scale', round(SCALE, 4))

L_OFF, R_OFF = -1.30 * length, 0.04 * length  # room on the left for exhaust smoke / RPG backblast
T_OFF = -0.68 * length
os.makedirs(OUT, exist_ok=True)
meta = {}
for (r, c), cell in cells.items():
    ground, bumper = truck_metrics(cell)
    L, R = int(bumper + L_OFF), int(bumper + R_OFF)
    T, B = int(ground + T_OFF), ground + 3
    win = np.zeros((B - T, R - L, 4), np.uint8)
    sx0, sy0, sx1, sy1 = max(0, L), max(0, T), min(cell.shape[1], R), min(cell.shape[0], B)
    win[sy0 - T:sy1 - T, sx0 - L:sx1 - L] = cell[sy0:sy1, sx0:sx1]
    im = Image.fromarray(win)
    im = im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.LANCZOS)
    im.save(f'{OUT}/{NAMES[r][c]}.png', optimize=True)
    meta[(r, c)] = (L, T, bumper, ground)
    print(NAMES[r][c], im.size, 'ground', ground, 'bumper', bumper)

# anchor: truck centre x within the output image (same for every frame by construction)
centre_src = -L_OFF - length / 2
print('ANCHOR_X', round(centre_src * SCALE, 1), 'IMG_W', round((R_OFF - L_OFF) * SCALE), 'IMG_H', round((3 - T_OFF) * SCALE))
# RPG muzzle in the fire frame: centroid of the bright yellow flash
cell = cells[(2, 1)]
rgb = cell[..., :3].astype(int)
flash = (cell[..., 3] > 150) & (rgb[..., 0] > 235) & (rgb[..., 1] > 170) & (rgb[..., 2] < 140)
ys, xs = np.nonzero(flash)
L, T, bumper, ground = meta[(2, 1)]
mx = (xs.mean() - (bumper - length / 2)) * SCALE
my = (ground - ys.mean()) * SCALE
print('MUZZLE from truck centre (old px):', round(mx, 1), 'up', round(my, 1), 'flash px', len(xs))
