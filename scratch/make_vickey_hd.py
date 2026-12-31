# Boss Vickey's HD sprites (public/sprites/vickey_hd/), cut from the Nano Banana sheets made with art/vickey_hd/PROMPTS.md
#   python -I scratch/make_vickey_hd.py <folder with vickey_00_master.png, vickey_01..12.png> public/sprites/vickey_hd
# Every 4x3 sheet (the walk, 02, is 6x2) is keyed, cut per cell and anchored on the chest, at ONE shared scale: each
# sheet is sized by its own guard-stance frame (STAND px tall); writes vickey_hd_metrics.json next to the folder.
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
STAND = 400                                          # guard-stance height in px (drawn at ~0.46x: crisp on hi-dpi)
GRADE = np.array([0.95, 0.93, 0.95], np.float32)     # same street grade as the HD goons


def key(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    dom = g - np.maximum(r, b)
    alpha = np.clip(1 - (dom - 40) / 60, 0, 1)
    g2 = np.where(dom > 0, np.minimum(g, np.maximum(r, b) + 4), g)
    rgba = np.dstack([r * GRADE[0], g2 * GRADE[1], b * GRADE[2], alpha * 255]).clip(0, 255).astype(np.uint8)
    return rgba, alpha > 0.35


def cells(mask, cols, rows):
    H, W = mask.shape
    lab, n = ndimage.label(mask)
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    coms = ndimage.center_of_mass(mask, lab, range(1, n + 1))
    out = [[] for _ in range(cols * rows)]
    for i, (sz, (cy, cx)) in enumerate(zip(sizes, coms), start=1):
        if sz < 400:
            continue
        out[min(rows - 1, int(cy // (H / rows))) * cols + min(cols - 1, int(cx // (W / cols)))].append(i)
    return lab, out


def frame_box(lab, ids):
    m = np.isin(lab, ids)
    ys, xs = np.where(m)
    return m, ys.min(), ys.max(), xs.min(), xs.max()


sheets = {f'{k:02d}': f'{src}/vickey_{k:02d}.png' for k in range(1, 13)}
raw = {}
for sid, path in sheets.items():
    rgba, mask = key(path)
    lab, cl = cells(mask, 6 if sid == '02' else 4, 2 if sid == '02' else 3)
    raw[sid] = (rgba, [frame_box(lab, ids) if ids else None for ids in cl])
    for k, f in enumerate(raw[sid][1]):
        assert f is not None, f'sheet {sid} frame {k + 1} empty'
rgba, mask = key(f'{src}/vickey_00_master.png')
lab, cl = cells(mask, 4, 2)
raw['m'] = (rgba, [frame_box(lab, ids) for ids in cl[:6]])   # 7-8 are head close-ups, not body frames

# per-sheet scale from that sheet's own guard stance (all at STAND px); sheets with no guard frame use the median
GUARD = {'01': 0, '03': 0, '04': 0, '05': 0, '06': 0, '07': 0, '08': 11, '10': 11, '11': 0, 'm': 4}
gh = {sid: raw[sid][1][k][2] - raw[sid][1][k][1] for sid, k in GUARD.items()}
med = float(np.median([v for sid, v in gh.items() if sid != 'm']))
scale = {sid: STAND / gh.get(sid, med) for sid in raw}
# the walk sheet (6x2, upright) has no guard frame: size it so his upright height matches the master's upright front
# view (m01) at the master's scale
m_up = raw['m'][1][0][2] - raw['m'][1][0][1]
walk_up = float(np.median([f[2] - f[1] for f in raw['02'][1]]))
scale['02'] = scale['m'] * m_up / walk_up
print('walk: master upright', m_up, 'walk median', walk_up)
# the laugh / victory sheet stands upright throughout: sized the same way
laugh_up = float(np.median([f[2] - f[1] for f in raw['12'][1]]))
scale['12'] = scale['m'] * m_up / laugh_up
base = med
for sid in raw:
    print(f'sheet {sid}: guard {gh.get(sid, med):.0f}px scale {scale[sid]:.3f}')
metrics = {}
GAME = 184 / STAND  # (for the metrics only)   # output px -> game px at standard human height
for sid, (rgba, frames) in raw.items():
    s = scale[sid]
    bs = base / s * scale[sid] if False else gh.get(sid, med)
    for k, (m, top, bot, left, right) in enumerate(frames):
        hgt = bot - top
        upright = hgt > bs * 0.72
        if upright:
            band = m[top + int(hgt * 0.22): top + int(hgt * 0.42), left:right + 1]   # chest: steady through kicks
            ax = left + float(np.median(np.where(band)[1]))
        else:
            ax = (left + right) / 2
        crop = rgba[top:bot + 1, left:right + 1].copy()
        crop[..., 3] = np.where(m[top:bot + 1, left:right + 1], crop[..., 3], 0)
        img = Image.fromarray(crop)
        img = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS)
        half = max(ax - left, right - ax) * s + 2
        fw = int(np.ceil(half * 2))
        canvas = Image.new('RGBA', (fw, img.height + 1), (0, 0, 0, 0))
        canvas.alpha_composite(img, (round(fw / 2 - (ax - left) * s), 0))
        name = f'm{k + 1:02d}' if sid == 'm' else f's{sid}_{k + 1:02d}'
        canvas.save(f'{out}/{name}.webp', 'WEBP', quality=88, method=6)
        # forward reach: furthest opaque column in front of the anchor, and the height of that point above the feet
        cols = np.where(m[top:bot + 1, left:right + 1].any(axis=0))[0]
        fx = cols.max()
        rows = np.where(m[top:bot + 1, left + fx])[0]
        metrics[name] = {
            'w': canvas.width, 'h': canvas.height,
            'front': round((left + fx - ax) * s * GAME, 1),          # game px in front of the body centre
            'back': round((ax - left) * s * GAME, 1),
            'hitY': round((bot - (top + float(rows.mean()))) * s * GAME, 1),   # game px above the feet
            'tall': round(hgt * s * GAME, 1),
        }
json.dump(metrics, open(f'{out}/../vickey_hd_metrics.json', 'w'), indent=1)
print('frames', len(metrics))
