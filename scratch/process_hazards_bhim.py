"""Chroma-key + slice the Stage 1 hazard vehicles and the Bhatbhate Bhim biker / on-foot sheets.

Frames are found as connected components per grid row (dust / debris specks join the nearest big figure, big
figures whose x-ranges overlap - e.g. Bhim + his sliding Harley - merge). Each output frame is trimmed and then
padded so its ground anchor (centre of the lowest 12% of opaque pixels: feet / both wheels) sits at the exact
horizontal centre and the bottom row is the ground contact. The engine draws them centred + bottom-aligned.

Outputs:
  public/sprites/hazard/<vehicle>_0<n>.png  (microbus, maruti, taxi; all face LEFT = driving direction)
  public/sprites/bhim/bike_*.png, bhim/foot_*.png
Run: python scratch/process_hazards_bhim.py
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

def key(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = g - np.maximum(r, b)
    alpha = np.clip(1.0 - (spill - 40.0) / 70.0, 0, 1)
    alpha[(g > 150) & (spill > 90)] = 0
    solid = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 250
    edge = (alpha > 0) & ~solid
    gg = g.copy()
    # de-spill: semi-transparent pixels (edges, dust, glass, headlight beam) never keep a green cast
    semi = edge | (alpha < 0.98)
    gg[semi] = np.minimum(g[semi], np.maximum(r[semi], b[semi]))
    # global soft de-spill: kills residual green in dust, glass and headlight beams (no green in this art)
    gg = np.minimum(gg, np.maximum(r, b) + 2)
    alpha[alpha < 0.1] = 0
    return np.dstack([r, gg, b, alpha * 255]).clip(0, 255).astype(np.uint8)

def components(m, s=3):
    h, w = m.shape
    sm = m[: h // s * s, : w // s * s].reshape(h // s, s, w // s, s).any((1, 3))
    lab = np.zeros(sm.shape, np.int32)
    info = []
    cur = 0
    for y0, x0 in zip(*np.nonzero(sm)):
        if lab[y0, x0]:
            continue
        cur += 1
        q = deque([(y0, x0)]); lab[y0, x0] = cur
        n = 0; xmin = xmax = x0
        while q:
            y, x = q.popleft(); n += 1
            xmin = min(xmin, x); xmax = max(xmax, x)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < sm.shape[0] and 0 <= nx < sm.shape[1] and sm[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = cur; q.append((ny, nx))
        info.append([cur, n, xmin * s, (xmax + 1) * s])
    big = [i for i in info if i[1] * s * s > 20000]
    big.sort(key=lambda i: i[2])
    groups = []  # merge big blobs with overlapping x-ranges
    for b in big:
        if groups and b[2] < groups[-1]['x1']:
            groups[-1]['labels'].append(b[0]); groups[-1]['x1'] = max(groups[-1]['x1'], b[3])
        else:
            groups.append({'labels': [b[0]], 'x0': b[2], 'x1': b[3]})
    remap = np.zeros(cur + 1, np.int32)
    for gi, g in enumerate(groups):
        for l in g['labels']:
            remap[l] = gi + 1
    for l, n, x0, x1 in info:
        if remap[l] == 0:
            cx = (x0 + x1) / 2
            d = [0 if g['x0'] <= cx <= g['x1'] else min(abs(cx - g['x0']), abs(cx - g['x1'])) for g in groups]
            remap[l] = 1 + int(np.argmin(d))
    full = np.kron(remap[lab], np.ones((s, s), np.int32))
    out = np.zeros((h, w), np.int32)
    out[: full.shape[0], : full.shape[1]] = full
    return [(out == i + 1) & m for i in range(len(groups))]

def extract(rgba, y0, y1):
    band = rgba[y0:y1]
    figs = components(band[..., 3] > 30)
    res = []
    for f in figs:
        sub = band.copy()
        sub[..., 3][~f] = 0
        ys, xs = np.nonzero(sub[..., 3] > 30)
        res.append(sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    return res

def anchor_pad(sub, scale, anchor_frac=0.12, rows=None):
    """Resize, then pad left/right so the ground anchor is the horizontal centre."""
    im = Image.fromarray(sub)
    im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    a = np.asarray(im)[..., 3] > 60
    low = a[int(a.shape[0] * rows[0]):int(a.shape[0] * rows[1])] if rows else a[int(a.shape[0] * (1 - anchor_frac)):]
    cols = np.nonzero(low)[1]
    cx = cols.mean() if cols.size else im.width / 2
    half = int(np.ceil(max(cx, im.width - cx)))
    out = Image.new('RGBA', (half * 2, im.height), (0, 0, 0, 0))
    out.paste(im, (int(round(half - cx)), 0))
    return out

def strip_front_dust(sub):
    """Maruti art faces right with dust at its FRONT wheel: cut everything right of the body/bumper."""
    a = sub[..., 3] > 60
    h = a.shape[0]
    body = a[int(h * 0.1):int(h * 0.74)]
    right = np.nonzero(body.any(0))[0].max()
    out = sub.copy()
    out[:, right + 3:, 3] = 0
    ys, xs = np.nonzero(out[..., 3] > 30)
    return out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

os.makedirs('public/sprites/hazard', exist_ok=True)
os.makedirs('public/sprites/bhim', exist_ok=True)

# ---- Vehicles (3 rows x 2 frames). Stored ~0.62x source for crisp drawing at ~300-420px on screen.
veh = key('scratch/kathmandu_hazard_vehicles.png')
H = veh.shape[0]
BANDS = [(0, 580), (580, 1000), (1000, H)]  # rows are not exact thirds (microbus wheels reach y~515)
for ri, name in enumerate(['microbus', 'maruti', 'taxi']):
    frames = extract(veh, *BANDS[ri])
    assert len(frames) == 2, (name, len(frames))
    for fi, f in enumerate(frames):
        if name == 'maruti':
            f = strip_front_dust(f)[:, ::-1].copy()  # face LEFT like the other two
        img = anchor_pad(f, 0.62, rows=(0.25, 0.7))  # body centre, not the dust trail
        img.save(f'public/sprites/hazard/{name}_0{fi + 1}.png', optimize=True)
        print('hazard', name, fi, img.size)

# ---- Bhatbhate Bhim. Both sheets scaled so a standing figure is ~330px tall.
STAND = 330
bk = key('scratch/bhatbhate_bhim_biker.png')
H = bk.shape[0]
r0 = extract(bk, 0, H // 2)
r1 = extract(bk, H // 2, H)
assert len(r0) == 3 and len(r1) >= 2, (len(r0), len(r1))
s_bike = STAND / r1[1].shape[0]  # [1,1] dust-off stance = standing reference
for name, f in [('bike_ride', r0[0]), ('bike_charge', r0[1]), ('bike_hit', r0[2]), ('bike_slide', r1[0]), ('bike_dustoff', r1[1])]:
    img = anchor_pad(f, s_bike, anchor_frac=0.3 if name != 'bike_dustoff' else 0.12)
    img.save(f'public/sprites/bhim/{name}.png', optimize=True)
    print('bhim', name, img.size)

ft = key('scratch/bhatbhate_bhim_onfoot.png')
H = ft.shape[0]
f0 = extract(ft, 0, H // 2)
f1 = extract(ft, H // 2, H)
assert len(f0) == 3 and len(f1) == 3, (len(f0), len(f1))
s_foot = STAND / f0[0].shape[0]
for name, f in [('foot_walk1', f0[0]), ('foot_walk2', f0[1]), ('foot_jump', f0[2]), ('foot_punch', f1[0]), ('foot_hurt', f1[1]), ('foot_ko', f1[2])]:
    img = anchor_pad(f, s_foot)
    img.save(f'public/sprites/bhim/{name}.png', optimize=True)
    print('bhim', name, img.size)
