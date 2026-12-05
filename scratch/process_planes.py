"""Airline plane sprite sheets (2 rows x 3 cols on #00FF00): chroma-key, clean, slice into 6 frames.

Frames: top row L->R = 0 cruise, 1 cruise+nav lights, 2 approach/flare; bottom row L->R = 3 main-gear touchdown,
4 nose-wheel touchdown, 5 rollout. Every frame of a sheet is cropped with the SAME window relative to its cell, so
the artist's registration is kept (no jitter when frames alternate). Writes per-frame metadata (wheel-contact line,
nose / tail x) to public/sprites/planes/planes_meta.json for the cutscene runway physics.

Run: python scratch/process_planes.py [--debug]
"""
import json
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC = 'scratch/planes_src'
OUT = 'public/sprites/planes'
OUT_W = 520  # stored frame width (background flybys draw ~110-165px, the cutscene ~300-480px)
SHEETS = ['nepal_airlines_a350', 'yeti_airlines', 'buddha_air']
DEBUG = '--debug' in sys.argv


def key(name):
    im = np.asarray(Image.open(f'{SRC}/plane_{name}.png').convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    s_bg = float(np.percentile(spill[g > 200], 50))  # ~245 for pure green, ~180 for Buddha's lighter green
    s0 = 28.0
    alpha = np.clip(1.0 - (spill - s0) / (s_bg * 0.9 - s0), 0, 1)
    teal = name == 'yeti_airlines'
    if teal:
        # Yeti's teal livery is green too: keep it opaque by its blue channel (the backdrop has almost none)
        tealness = b / (g + 1.0)
        alpha = np.maximum(alpha, np.clip((tealness - 0.06) / 0.34, 0, 1) * (g < 235))
    alpha[spill > s_bg * 0.93] = 0
    # 1px edge band + every semi-transparent pixel gets de-spilled
    a8 = Image.fromarray((alpha * 255).astype(np.uint8))
    solid = np.asarray(a8.filter(ImageFilter.MinFilter(3))) > 250
    edge = ~solid | (alpha < 0.98)
    gg = g.copy()
    if teal:
        lim = np.maximum(r, b * 1.8)
    else:
        lim = np.maximum(r, b)
    gg[edge] = np.minimum(g[edge], lim[edge])
    # Green cast on opaque smoke / landing beams / prop discs: neutralise any greenish pixel that is not teal
    # livery (teal = blue well above red; smoke and grey discs have r ~ b)
    cast = (gg > np.maximum(r, b) + 6) & (r >= 0.75 * b)
    gg[cast] = np.maximum(r, b)[cast] + 3
    alpha[alpha < 0.08] = 0
    return np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)


def remove_baseline(rgba, row_lo, row_hi):
    """Buddha Air bottom row: wipe the thin dark runway line under the tires (keep tires + the blue belly).
    The line = the bottom-most cluster (<= 8 rows) of rows holding one dark run wider than 45% of the cell."""
    a = rgba[..., 3]
    lum = rgba[..., :3].astype(int).sum(axis=2) / 3
    dark = (a > 60) & (lum < 120)
    H, W = a.shape
    cand = []
    for y in range(row_lo, row_hi):
        row = dark[y]
        runs = np.flatnonzero(np.diff(np.concatenate([[0], row.astype(int), [0]])))
        longest = max((e - s for s, e in zip(runs[::2], runs[1::2])), default=0)
        if longest >= W * 0.45:
            cand.append(y)
    if not cand:
        return 0
    bottom = [cand[-1]]
    for y in reversed(cand[:-1]):
        if bottom[-1] - y <= 2:
            bottom.append(y)
        else:
            break
    if len(bottom) > 8:
        return 0
    y0, y1 = min(bottom) - 1, max(bottom) + 2
    # tire columns: dark pixels just above the line stay (wheel bottoms touching it)
    above = dark[max(0, y0 - 6):y0].any(axis=0)
    removed = 0
    for y in range(y0, min(H, y1)):
        kill = (a[y] > 0) & ~above
        removed += int(kill.sum())
        rgba[y, kill, 3] = 0
    return removed


def analyze(rgba):
    a = rgba[..., 3] > 90
    ys, xs = np.nonzero(a)
    lum = rgba[..., :3].astype(int).sum(axis=2) / 3
    sat = rgba[..., :3].max(axis=2).astype(int) - rgba[..., :3].min(axis=2)
    dark = a & (lum < 90)
    # wheel contact = lowest dark pixel row with a few dark pixels (tires)
    rows = np.flatnonzero(dark.sum(axis=1) >= 3)
    wheel_y = int(rows.max()) if len(rows) else None
    body = a & (sat > 25) & (lum > 40)  # livery colours (tail fin etc.)
    bx = np.nonzero(body)[1]
    tail_x = int(np.percentile(bx, 1)) if len(bx) else int(xs.min())
    return {
        'bbox': [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
        'wheel_y': wheel_y,
        'tail_x': tail_x,
    }


os.makedirs(OUT, exist_ok=True)
meta = {}
for name in SHEETS:
    rgba = key(name)
    H, W = rgba.shape[:2]
    cw, ch = W // 3, H // 2
    cells = []
    for row in range(2):
        for col in range(3):
            cell = rgba[row * ch:(row + 1) * ch, col * cw:(col + 1) * cw].copy()
            if name == 'buddha_air' and row == 1:
                n = remove_baseline(cell, int(ch * 0.6), ch)
                print(f'  {name} [1,{col}] baseline px removed: {n}')
            # drop tiny specks (jpeg noise) far from the plane
            cells.append(cell)
    infos = [analyze(c) for c in cells]
    # Register every frame to frame 0 by silhouette matching (downsampled alpha IoU over shifts)
    D = 4
    masks = [(c[::D, ::D, 3] > 128) for c in cells]
    m0 = masks[0]
    def best_shift(m, ref, rng=18):
        best, bs = -1.0, (0, 0)
        H2, W2 = ref.shape
        for dy in range(-70, 71):
            for dx in range(-rng, rng + 1):
                ys0, ys1 = max(0, dy), min(H2, H2 + dy)
                xs0, xs1 = max(0, dx), min(W2, W2 + dx)
                a = ref[ys0:ys1, xs0:xs1]
                b = m[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
                inter = np.logical_and(a, b).sum()
                if inter == 0:
                    continue
                iou = inter / np.logical_or(a, b).sum()
                if iou > best:
                    best, bs = iou, (dx, dy)
        return bs, best
    shifts = [(0, 0)]
    for fi in range(1, 6):
        (dx, dy), iou = best_shift(masks[fi], m0)
        shifts.append((dx * D, dy * D))
        print(f'  {name}_{fi}: shift to frame0 = {dx * D},{dy * D} (iou {iou:.2f})')
    # one scale per sheet: frame 0 width -> OUT_W
    w0 = infos[0]['bbox'][2] - infos[0]['bbox'][0] + 12
    sc = OUT_W / w0
    frames = []
    for fi, (c, inf) in enumerate(zip(cells, infos)):
        bb = inf['bbox']
        x0, y0 = max(0, bb[0] - 6), max(0, bb[1] - 6)
        x1, y1 = min(cw, bb[2] + 7), min(ch, bb[3] + 7)
        ow, oh = max(1, round((x1 - x0) * sc)), max(1, round((y1 - y0) * sc))
        arr = c[y0:y1, x0:x1].astype(np.float32)
        al = arr[..., 3:4] / 255.0
        pm = np.dstack([arr[..., :3] * al, arr[..., 3:4]])
        chans = [np.asarray(Image.fromarray(pm[..., k].clip(0, 255).astype(np.uint8)).resize((ow, oh), Image.LANCZOS)).astype(np.float32) for k in range(4)]
        pmr = np.dstack(chans)
        a2 = pmr[..., 3:4] / 255.0
        rgb = np.where(a2 > 0.003, pmr[..., :3] / np.maximum(a2, 0.003), 0)
        Image.fromarray(np.dstack([rgb, pmr[..., 3]]).clip(0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}_{fi}.png', optimize=True)
        sx, sy = shifts[fi]
        # crop origin in frame-0-registered sheet space (output scale); frame 0 tail sits near x=0
        ox = (x0 + sx - (infos[0]["bbox"][0] - 6)) * sc
        oy = (y0 + sy - (infos[0]["bbox"][1] - 6)) * sc
        frames.append({
            'w': ow, 'h': oh,
            'ox': round(ox, 1), 'oy': round(oy, 1),
            'wheelY': None if inf['wheel_y'] is None else round((inf['wheel_y'] - y0) * sc, 1),
        })
    meta[name] = {'scale': round(sc, 5), 'frames': frames}
    print(name, 'scale', round(sc, 4))

HEADER = (
    "// Generated by scratch/process_planes.py: per-frame size, registration offset (vs frame 0) and wheel-contact line.\n"
    "export type AirlineId = 'nepal_airlines_a350' | 'yeti_airlines' | 'buddha_air';\n"
    "export interface AirlinerFrameMeta { w: number; h: number; ox: number; oy: number; wheelY: number | null }\n"
    "export const AIRLINER_META: Record<AirlineId, { scale: number; frames: AirlinerFrameMeta[] }> = "
)
with open('src/airlinerMeta.ts', 'w', encoding='utf-8', newline='\n') as f:
    f.write(HEADER + json.dumps(meta) + ';\n')
print('done')
