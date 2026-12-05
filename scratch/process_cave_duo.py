"""Chroma-key + slice the two cave co-boss sheets (2 rows on #00FF00) into per-pose sprites.

Poses are found by alpha projection gaps (rows, then columns inside each row). Each pose is saved trimmed, plus
an anchor JSON (feet centre x, bottom y in sprite px) so the engine can pin feet to the floor with zero jitter.
Output: public/sprites/cave_duo/<name>_<row>_<col>.png + public/sprites/cave_duo/anchors.json
Run: python scratch/process_cave_duo.py
"""
import json
import os
import numpy as np
from PIL import Image, ImageFilter

SHEETS = {
    'wakanda': 'scratch/cave_duo_src/boss_wakanda.jpg',
    'bear': 'scratch/cave_duo_src/boss_bear_bahadur_bazooka.jpg',
}
OUT = 'public/sprites/cave_duo'
TARGET_STAND_H = 300  # stored standing height (px); the engine scales to 0.75x Broccoli


def key(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)
    alpha[(g > 150) & (spill > 90)] = 0
    solid = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 250
    edge = (alpha > 0) & ~solid
    gg = g.copy()
    semi = edge | (alpha < 0.98)
    gg[semi] = np.minimum(g[semi], np.maximum(r[semi], b[semi]))  # 1px edge de-spill
    gg = np.minimum(gg, np.maximum(r, b) + 2)
    alpha[alpha < 0.1] = 0
    return np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)


def bands(profile, min_count, min_gap):
    """Runs of indices where profile >= min_count, merged across gaps narrower than min_gap."""
    on = profile >= min_count
    runs, start = [], None
    for i, v in enumerate(on):
        if v and start is None:
            start = i
        elif not v and start is not None:
            runs.append([start, i])
            start = None
    if start is not None:
        runs.append([start, len(on)])
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] < min_gap:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    return merged


os.makedirs(OUT, exist_ok=True)
anchors = {}
for name, path in SHEETS.items():
    sheet = key(path)
    a = sheet[..., 3] > 40
    rows = [r for r in bands(a.sum(axis=1), 3, 25) if r[1] - r[0] > 150]
    assert len(rows) == 2, (name, rows)
    frames = []
    for ri, (y0, y1) in enumerate(rows):
        sub = a[y0:y1]
        cols = [c for c in bands(sub.sum(axis=0), 2, 60) if c[1] - c[0] > 120]
        if ri == 1 and len(cols) < 3:  # poses nearly touching (bear hurt + lying): split on narrow gaps
            cols = [c for c in bands(sub.sum(axis=0), 2, 6) if c[1] - c[0] > 120]
        for ci, (x0, x1) in enumerate(cols):
            frames.append((ri, ci, y0, y1, x0, x1))
    print(name, [(f[0], f[1]) for f in frames])
    # common scale from the standing (top row, first pose) height
    r0 = [f for f in frames if f[0] == 0][0]
    m0 = a[r0[2]:r0[3], r0[4]:r0[5]]
    ys0 = np.nonzero(m0.any(axis=1))[0]
    k = TARGET_STAND_H / (ys0.max() - ys0.min() + 1)
    for ri, ci, y0, y1, x0, x1 in frames:
        m = a[y0:y1, x0:x1]
        ys, xs = np.nonzero(m)
        T, B, L, R = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        crop = sheet[y0 + T:y0 + B, x0 + L:x0 + R]
        mm = crop[..., 3] > 40
        h = mm.shape[0]
        # feet anchor: centre of the opaque pixels in the bottom 7% (boots); lying pose: whole-body centre
        band = mm[int(h * 0.93):]
        fx = np.nonzero(band.any(axis=0))[0]
        foot_x = (fx.min() + fx.max()) / 2 if len(fx) else mm.shape[1] / 2
        if ri == 1 and ci == 0:
            # breath frame: anchor to the body (left part), not the flame cone
            body = np.nonzero(mm[int(h * 0.75):].any(axis=0))[0]
            foot_x = (body.min() + body.max()) / 2
        im = Image.fromarray(crop)
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        fn = f'{name}_{ri}_{ci}.png'
        im.save(f'{OUT}/{fn}', optimize=True)
        anchors[fn[:-4]] = {'ax': round(foot_x * k, 1), 'w': im.width, 'h': im.height}
        print(' ', fn, im.size, 'anchor x', round(foot_x * k, 1))
json.dump(anchors, open(f'{OUT}/anchors.json', 'w'), indent=1)
