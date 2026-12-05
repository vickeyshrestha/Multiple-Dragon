"""Pokhara hot air balloons: 2 rows x 4 cols on a uniform yellow-green backdrop.
Top row = idle pilot-flame cruise, bottom row = burner firing; column = variant 0..3.
Keyed by RGB distance from the backdrop colour (keeps the green checker / turquoise panels), 1px edge de-spill,
fire frame registered onto its idle frame by silhouette matching so switching never jumps.
Output: public/sprites/balloons/balloon_{v}_{idle|fire}.png + src/balloonMeta.ts
Run: python scratch/process_balloons.py
"""
import json
import numpy as np
from PIL import Image, ImageFilter

SRC = 'scratch/balloons_src/stage2_pokhara_balloons.png'
OUT = 'public/sprites/balloons'
OUT_H = 300  # stored idle-frame height (drawn ~75-120px tall)

im = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
H, W = im.shape[:2]
bg = np.median(np.concatenate([im[2:6].reshape(-1, 3), im[-6:-2].reshape(-1, 3)]), axis=0)
d = np.sqrt(((im - bg) ** 2).sum(-1))
alpha = np.clip((d - 20.0) / (58.0 - 20.0), 0, 1)
a8 = Image.fromarray((alpha * 255).astype(np.uint8))
solid = np.asarray(a8.filter(ImageFilter.MinFilter(5))) > 250
edge = ~solid & (alpha > 0)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
gg = g.copy()
gg[edge] = np.minimum(g[edge], np.maximum(r[edge], b[edge]))  # silhouette-edge de-spill
alpha[alpha < 0.08] = 0
cw, ch = W // 4, H // 2


def solidify_envelopes(al, gch):
    """Inside each balloon's envelope (above the mouth) everything not reachable from outside is fabric:
    make it fully opaque with its original colour (light panel highlights sit close to the backdrop colour).
    The rigging zone below the envelope keeps the key, so the gaps between the ropes stay transparent."""
    total = 0
    for row in range(2):
        for col in range(4):
            sl = (slice(row * ch, (row + 1) * ch), slice(col * cw, (col + 1) * cw))
            A = al[sl]
            G = gch[sl]
            clear = A < 0.5
            outside = np.zeros_like(clear)
            outside[0, :] = clear[0, :]; outside[-1, :] = clear[-1, :]; outside[:, 0] = clear[:, 0]; outside[:, -1] = clear[:, -1]
            while True:
                grown = (np.asarray(Image.fromarray(outside.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0) & clear
                if (grown == outside).all():
                    break
                outside = grown
            ys, xs = np.nonzero(A > 0.35)
            top, bot = ys.min(), ys.max()
            mouth = int(top + (bot - top) * 0.66)
            near_out = np.asarray(Image.fromarray(outside.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0
            interior = ~near_out
            interior[mouth:, :] = False
            interior &= (np.arange(A.shape[1])[None, :] >= xs.min()) & (np.arange(A.shape[1])[None, :] <= xs.max())
            interior[:top, :] = False
            fix = interior & ((A < 0.999) | (G != g[sl]))
            A[fix] = 1.0
            G[fix] = g[sl][fix]
            total += int(fix.sum())
    return total


print('envelope pixels solidified:', solidify_envelopes(alpha, gg))
rgba = np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)



def bbox(cell):
    ys, xs = np.nonzero(cell[..., 3] > 90)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def best_shift(m, ref, rx=20, ry=40):
    best, bs = -1.0, (0, 0)
    H2, W2 = ref.shape
    for dy in range(-ry, ry + 1):
        for dx in range(-rx, rx + 1):
            ys0, ys1 = max(0, dy), min(H2, H2 + dy)
            xs0, xs1 = max(0, dx), min(W2, W2 + dx)
            a = ref[ys0:ys1, xs0:xs1]
            bb = m[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
            inter = np.logical_and(a, bb).sum()
            if inter:
                iou = inter / np.logical_or(a, bb).sum()
                if iou > best:
                    best, bs = iou, (dx, dy)
    return bs, best


def save(arr, path, ow, oh):
    f = arr.astype(np.float32)
    al = f[..., 3:4] / 255.0
    pm = np.dstack([f[..., :3] * al, f[..., 3:4]])
    ch_ = [np.asarray(Image.fromarray(pm[..., k].clip(0, 255).astype(np.uint8)).resize((ow, oh), Image.LANCZOS)).astype(np.float32) for k in range(4)]
    pmr = np.dstack(ch_)
    a2 = pmr[..., 3:4] / 255.0
    rgb = np.where(a2 > 0.003, pmr[..., :3] / np.maximum(a2, 0.003), 0)
    Image.fromarray(np.dstack([rgb, pmr[..., 3]]).clip(0, 255).astype(np.uint8), 'RGBA').save(path, optimize=True)


import os
os.makedirs(OUT, exist_ok=True)
meta = []
D = 4
for v in range(4):
    idle = rgba[0:ch, v * cw:(v + 1) * cw]
    fire = rgba[ch:2 * ch, v * cw:(v + 1) * cw]
    bi, bf = bbox(idle), bbox(fire)
    (dx, dy), iou = best_shift(fire[::D, ::D, 3] > 128, idle[::D, ::D, 3] > 128)
    dx, dy = dx * D, dy * D
    sc = OUT_H / (bi[3] - bi[1] + 12)
    entry = {}
    for name, cell, bb, sh in (('idle', idle, bi, (0, 0)), ('fire', fire, bf, (dx, dy))):
        x0, y0 = max(0, bb[0] - 6), max(0, bb[1] - 6)
        x1, y1 = min(cw, bb[2] + 7), min(ch, bb[3] + 7)
        ow, oh = round((x1 - x0) * sc), round((y1 - y0) * sc)
        save(cell[y0:y1, x0:x1], f'{OUT}/balloon_{v}_{name}.png', ow, oh)
        # offset of this crop from the idle crop origin (output px), after registration
        ox = (x0 + sh[0] - (bi[0] - 6)) * sc
        oy = (y0 + sh[1] - (bi[1] - 6)) * sc
        entry[name] = {'w': ow, 'h': oh, 'ox': round(ox, 1), 'oy': round(oy, 1)}
    meta.append(entry)
    print(f'variant {v}: fire shift {dx},{dy} iou {iou:.2f}', entry)

with open('src/balloonMeta.ts', 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Generated by scratch/process_balloons.py: per-variant idle / burner-fire frame sizes and registration offsets.\n')
    f.write('export interface BalloonFrameMeta { w: number; h: number; ox: number; oy: number }\n')
    f.write('export const BALLOON_META: Array<{ idle: BalloonFrameMeta; fire: BalloonFrameMeta }> = ')
    f.write(json.dumps(meta))
    f.write(';\n')
print('done')
