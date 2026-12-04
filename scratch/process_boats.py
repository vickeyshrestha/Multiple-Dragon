"""Chroma-key + slice pokhara_boats_sheet (3 rows x 4 cols, #00FF00 bg) into a game-ready sheet.
Output: public/sprites/props/pokhara_boats.png -> 3 rows x 4 frames, each row uses ONE locked crop box
(union of its frames) so hull length & waterline never jitter. Prints per-row frame size for the engine.
Run: python scratch/process_boats.py
"""
import numpy as np
from PIL import Image, ImageFilter

SRC = 'scratch/pokhara_boats_sheet_src.png'
OUT = 'public/sprites/props/pokhara_boats.png'
ROWS, COLS = 3, 4
TARGET_W = 300  # downscaled frame width (background boats are small on screen)

im = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
H, W, _ = im.shape
r, g, b = im[..., 0], im[..., 1], im[..., 2]
spill = g - np.maximum(r, b)
alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)  # strong green -> 0, neutral -> 1
alpha[(g > 150) & (spill > 90)] = 0
# 1px green de-spill on the edge ring
a_img = Image.fromarray((alpha * 255).astype(np.uint8))
solid = np.asarray(a_img.filter(ImageFilter.MinFilter(3))) > 250
edge = (alpha > 0) & ~solid
gg = g.copy()
gg[edge] = np.minimum(g[edge], np.maximum(r[edge], b[edge]))
rgba = np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)
alpha[alpha < 0.08] = 0
rgba[..., 3] = (alpha * 255).astype(np.uint8)

cw, ch = W // COLS, H // ROWS
rows = []
for ri in range(ROWS):
    cells = [rgba[ri * ch:(ri + 1) * ch, ci * cw:(ci + 1) * cw] for ci in range(COLS)]
    boxes = []
    for c in cells:
        ys, xs = np.nonzero(c[..., 3] > 20)
        boxes.append((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    x0 = min(bx[0] for bx in boxes); y0 = min(bx[1] for bx in boxes)
    x1 = max(bx[2] for bx in boxes); y1 = max(bx[3] for bx in boxes)
    fw, fh = x1 - x0, y1 - y0
    tw, th = TARGET_W, round(fh * TARGET_W / fw)
    frames = [Image.fromarray(c[y0:y1, x0:x1]).resize((tw, th), Image.LANCZOS) for c in cells]
    rows.append((frames, tw, th))
    print(f'row {ri}: src crop {fw}x{fh} -> frame {tw}x{th}')

sheet_h = sum(t[2] for t in rows)
sheet = Image.new('RGBA', (TARGET_W * COLS, sheet_h), (0, 0, 0, 0))
y = 0
for frames, tw, th in rows:
    for i, f in enumerate(frames):
        sheet.paste(f, (i * tw, y))
    print('row y', y, 'h', th)
    y += th
sheet.save(OUT, optimize=True)
print('saved', sheet.size)
