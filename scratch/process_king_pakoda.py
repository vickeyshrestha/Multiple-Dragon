"""King Pakoda Stage 1 backdrop: chroma-key the 2x4 wingbeat sheet, split poses by connected components
(downsampled flood fill, no scipy), order top row L->R then bottom row, and align every frame on the torso
by template matching against frame 0's chest so the body stays still while the wings beat.
Output: public/sprites/king_pakoda/kp_0..7.png (all the same canvas size, torso at the same pixel).
Run: python scratch/process_king_pakoda.py
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

SRC = 'scratch/king_pakoda_src/stage1_king_pakoda_backdrop.jpg'
OUT = 'public/sprites/king_pakoda'
OUT_W = 300  # stored width of the aligned canvas (drawn at ~135-165px)


def key(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)
    alpha[(g > 150) & (spill > 90)] = 0
    solid = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 250
    semi = ((alpha > 0) & ~solid) | (alpha < 0.98)
    gg = g.copy()
    gg[semi] = np.minimum(g[semi], np.maximum(r[semi], b[semi]))  # 1px edge de-spill
    gg = np.minimum(gg, np.maximum(r, b) + 2)
    alpha[alpha < 0.1] = 0
    return np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)


def components(mask):
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    sizes = []
    for y0 in range(h):
        for x0 in range(w):
            if mask[y0, x0] and not lab[y0, x0]:
                n += 1
                q = deque([(y0, x0)])
                lab[y0, x0] = n
                c = 0
                while q:
                    y, x = q.popleft()
                    c += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        yy, xx = y + dy, x + dx
                        if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                            lab[yy, xx] = n
                            q.append((yy, xx))
                sizes.append(c)
    return lab, sizes


sheet = key(SRC)
H, W = sheet.shape[:2]
D = 4
small = sheet[::D, ::D, 3] > 60
lab, sizes = components(small)
big = [i + 1 for i, s in enumerate(sizes) if s > 2000]
print('components', len(sizes), 'big', len(big), sorted(sizes, reverse=True)[:10])
boxes = []
for k in big:
    ys, xs = np.nonzero(lab == k)
    boxes.append([ys.min() * D, xs.min() * D, (ys.max() + 1) * D, (xs.max() + 1) * D, k])
# attach small fragments (claw tips etc.) to the box that contains their centre
assert len(boxes) == 8, boxes
mid = H / 2
top = sorted([b for b in boxes if (b[0] + b[2]) / 2 < mid], key=lambda b: b[1])
bot = sorted([b for b in boxes if (b[0] + b[2]) / 2 >= mid], key=lambda b: b[1])
order = top + bot
crops = []
for (y0, x0, y1, x1, k) in order:
    m = np.kron(lab == k, np.ones((D, D), bool))[:H, :W]
    # grow mask a little so anti-aliased edges are kept, restricted to this pose
    mm = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
    px = sheet.copy()
    px[~mm, 3] = 0
    ys, xs = np.nonzero(px[..., 3] > 40)
    crops.append((px[ys.min():ys.max() + 1, xs.min():xs.max() + 1], ys.min(), xs.min()))
for i, (c, oy, ox) in enumerate(crops):
    print(i, 'crop', c.shape, 'at', oy, ox)
os.makedirs(OUT, exist_ok=True)
for i, (c, oy, ox) in enumerate(crops):
    Image.fromarray(c).save(f'{OUT}/raw_{i}.png')

# ---- torso alignment: match frame 0's chest patch in every frame (coarse 1/4 search, then +-4px refine)
def gray(c):
    a = c[..., 3:4].astype(np.float32) / 255
    return (c[..., :3].astype(np.float32) * a).mean(axis=2), a[..., 0]

ref, refa = gray(crops[0][0])
cy, cx = 330, 409  # chest centre in frame 0 (crop px)
th, tw = 90, 80
T = ref[cy - th:cy + th, cx - tw:cx + tw]
TA = refa[cy - th:cy + th, cx - tw:cx + tw] > 0.5


def match(img):
    best = None
    s = 4
    Ts, TAs, Is = T[::s, ::s], TA[::s, ::s], img[::s, ::s]
    h, w = Ts.shape
    for y in range(0, Is.shape[0] - h):
        for x in range(0, Is.shape[1] - w):
            d = np.abs(Is[y:y + h, x:x + w] - Ts)[TAs].mean()
            if best is None or d < best[0]:
                best = (d, y * s, x * s)
    _, by, bx = best
    best = None
    for y in range(max(0, by - 5), min(img.shape[0] - T.shape[0], by + 6)):
        for x in range(max(0, bx - 5), min(img.shape[1] - T.shape[1], bx + 6)):
            d = np.abs(img[y:y + T.shape[0], x:x + T.shape[1]] - T)[TA].mean()
            if best is None or d < best[0]:
                best = (d, y, x)
    return best[1] + th, best[2] + tw, best[0]

anchors = []
for i, (c, oy, ox) in enumerate(crops):
    g, _ = gray(c)
    ay, ax, d = match(g)
    anchors.append((ay, ax))
    print(i, 'torso at', ay, ax, 'err', round(float(d), 1))

# common canvas: every frame pasted so its torso lands on the same point
up = max(a[0] for a in anchors)
left = max(a[1] for a in anchors)
down = max(c.shape[0] - a[0] for (c, _, _), a in zip(crops, anchors))
right = max(c.shape[1] - a[1] for (c, _, _), a in zip(crops, anchors))
CW, CH = left + right, up + down
k = OUT_W / CW
for i, ((c, _, _), (ay, ax)) in enumerate(zip(crops, anchors)):
    canvas = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    canvas.paste(Image.fromarray(c), (left - ax, up - ay))
    canvas = canvas.resize((OUT_W, round(CH * k)), Image.LANCZOS)
    canvas.save(f'{OUT}/kp_{i}.png', optimize=True)
    os.remove(f'{OUT}/raw_{i}.png')
print('canvas', CW, CH, '-> stored', OUT_W, round(CH * k), 'torso at', round(left * k, 1), round(up * k, 1))
