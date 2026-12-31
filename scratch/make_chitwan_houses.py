# The painted village houses of stage 4 Chitwan (public/textures/chitwan_houses_<set>.webp + src/chitwanHousesData.ts,
# drawn by src/chitwanHouses.ts).
# Sources = per set two 2048 x 2048 green-screen sheets with the same 3 x 3 houses: the fronts and their right side walls
# (art/chitwan_houses/set<N>_fronts.png, set<N>_walls.png, made with Nano Banana from art/chitwan_houses/PROMPTS.md).
#   python -I make_chitwan_houses.py <art/chitwan_houses> <public/textures> <src/chitwanHousesData.ts>
# Every house is a different shape, so nothing is shared: each front gets its own box, its wall corners measured on the
# picture (the outermost wall / veranda post at mid-wall height), each side wall its near edge the same way. The painted
# dirt yard under each house stays (a swept Tharu yard; the fence crosses its bottom edge in the game).
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage

art, out_dir, ts_out = sys.argv[1], sys.argv[2], sys.argv[3]
STORE = 0.75      # atlas px per sheet px (fronts); the game draws them at CHITWAN_HOUSE_SCALE of that
SIDE_X = 0.5      # side walls are stored at half the horizontal resolution: the game squeezes them a lot anyway
PAD = 4
SOLID = 60     # sheet px: a run this long is wall, shorter ones are posts / gaps


def key(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    e = g - np.maximum(r, b)
    a = np.clip((150 - e) / 90, 0, 1)
    # green cast off the soft edge
    g2 = np.where((a < 1) & (e > 0), np.minimum(g, (r + b) / 2 + 6), g)
    rgba = np.dstack([r, g2, b, a * 255]).clip(0, 255).astype(np.uint8)
    return rgba, a > 0.4


def cells(mask):
    H, W = mask.shape
    lab, n = ndimage.label(mask)
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    coms = ndimage.center_of_mass(mask, lab, range(1, n + 1))
    out = [[] for _ in range(9)]
    for i, (sz, (cy, cx)) in enumerate(zip(sizes, coms), start=1):
        if sz < 300:
            continue
        out[min(2, int(cy // (H / 3))) * 3 + min(2, int(cx // (W / 3)))].append(i)
    res = []
    for k, ids in enumerate(out):
        assert ids, f'cell {k + 1} empty'
        m = np.isin(lab, ids)
        ys, xs = np.where(m)
        res.append((m, ys.min(), ys.max(), xs.min(), xs.max()))
    return res


def edges(m, top, bot, left, right):
    """the solid wall's left / right edge: per row 40..60% of the height above the ground, the first and last run of
    at least SOLID opaque px (thin veranda posts, ladders and railings in front of the wall don't count), median"""
    h = bot - top
    ls, rs = [], []
    for y in range(int(bot - 0.6 * h), int(bot - 0.4 * h)):
        row = m[y, left:right + 1].astype(np.int8)
        d = np.diff(np.concatenate([[0], row, [0]]))
        starts, ends = np.where(d == 1)[0], np.where(d == -1)[0]
        runs = [(a, b) for a, b in zip(starts, ends) if b - a >= SOLID]
        if runs:
            ls.append(runs[0][0])
            rs.append(runs[-1][1] - 1)
    return float(np.median(ls)), float(np.median(rs))


def solid_extent(row):
    d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
    starts, ends = np.where(d == 1)[0], np.where(d == -1)[0]
    runs = [(a, b) for a, b in zip(starts, ends) if b - a >= SOLID]
    return (runs[0][0], runs[-1][1]) if runs else None


def eaves_row(m, top, bot, left, right):
    """the front roof's lower edge (rows from the top): going down, the roof widens to its eaves, then the wall below is
    narrower: the last row of that first widest band (a porch roof lower down doesn't count)"""
    h = bot - top
    best, last = 0, 0
    for i, y in enumerate(range(top, top + int(0.6 * h))):
        e = solid_extent(m[y, left:right + 1])
        w = e[1] - e[0] if e else 0
        if w >= best * 0.98:
            last = i
        best = max(best, w)
        if i > 10 and w < best * 0.9:
            break
    return float(last)


def apex(m, top, bot, left, right, near, far):
    """where along the side wall its roof peaks (0 = at the front corner, 1 = the far end); None for a flat top"""
    tops = []
    for x in range(left + int(near), left + int(far) + 1):
        ys = np.where(m[top:bot + 1, x])[0]
        tops.append(ys.min() if len(ys) else bot - top)
    tops = np.array(tops, dtype=float)
    if tops.max() - tops.min() < 0.08 * (bot - top):
        return None
    xs = np.where(tops <= tops.min() + 3)[0]
    return float(np.median(xs)) / max(1, len(tops) - 1)


def ridge(m, top, bot, left, right, cl, cr):
    """the front roof's top (its ridge) left / right end, from the picture's left edge: the first row from the top
    whose solid part is at least 30% of the wall width (an aerial, a dish or a finial doesn't count)"""
    for y in range(top, bot):
        e = solid_extent(m[y, left:right + 1])
        if e and e[1] - e[0] >= 0.3 * (cr - cl):
            return float(e[0]), float(e[1])
    return cl, cr


def crop(rgba, box, sx, sy):
    m, top, bot, left, right = box
    c = rgba[top:bot + 1, left:right + 1].copy()
    c[..., 3] = np.where(m[top:bot + 1, left:right + 1], c[..., 3], 0)
    img = Image.fromarray(c)
    return img.resize((max(1, round(img.width * sx)), max(1, round(img.height * sy))), Image.LANCZOS)


sets = []
for n in (1, 2):
    F, fm = key(f'{art}/set{n}_fronts.png')
    W, wm = key(f'{art}/set{n}_walls.png')
    fb, wb = cells(fm), cells(wm)
    houses = []
    for k in range(9):
        m, top, bot, left, right = fb[k]
        cl, cr = edges(m, top, bot, left, right)
        wm_, wt, wbot, wl, wr = wb[k]
        nl, nr = edges(wm_, wt, wbot, wl, wr)
        ey = eaves_row(m, top, bot, left, right)
        ap = apex(wm_, wt, wbot, wl, wr, nl, nr)
        rl, rr = ridge(m, top, bot, left, right, cl, cr)
        se = eaves_row(wm_, wt, wbot, wl, wr)
        houses.append({
            'front': crop(F, fb[k], STORE, STORE), 'side': crop(W, wb[k], STORE * SIDE_X, STORE),
            # in atlas px, from the left edge of the front picture / the side picture (side x in its stored half-res px)
            'cornerL': cl * STORE, 'cornerR': cr * STORE,
            'near': nl * STORE * SIDE_X, 'far': nr * STORE * SIDE_X,
            'hFront': (bot - top) * STORE, 'hSide': (wbot - wt) * STORE,
            'eaves': ey * STORE, 'apex': ap,
            'rl': rl * STORE, 'rr': rr * STORE, 'se': se * STORE,
        })
    # pack: one row per sheet row, front then side
    cw = max(h['front'].width + h['side'].width for h in houses) + PAD * 3
    ch = max(max(h['front'].height, h['side'].height) for h in houses) + PAD * 2
    atlas = Image.new('RGBA', (cw * 3, ch * 3), (0, 0, 0, 0))
    meta = []
    for k, h in enumerate(houses):
        x0, y0 = (k % 3) * cw + PAD, (k // 3) * ch + PAD
        fy = y0 + ch - PAD * 2 - h['front'].height
        sx = x0 + h['front'].width + PAD
        sy = y0 + ch - PAD * 2 - h['side'].height
        atlas.alpha_composite(h['front'], (x0, fy))
        atlas.alpha_composite(h['side'], (sx, sy))
        meta.append({
            'f': [x0, fy, h['front'].width, h['front'].height],
            's': [sx, sy, h['side'].width, h['side'].height],
            'cl': round(h['cornerL'], 1), 'cr': round(h['cornerR'], 1),
            'near': round(h['near'], 1), 'far': round(h['far'], 1),
            'eaves': round(h['eaves'], 1), 'apex': None if h['apex'] is None else round(h['apex'], 3),
            'rl': round(h['rl'], 1), 'rr': round(h['rr'], 1), 'se': round(h['se'], 1),
        })
        print(f'set{n} house {k + 1}: front {h["front"].size} side {h["side"].size} corners {h["cornerL"]:.0f}..{h["cornerR"]:.0f} '
              f'near/far {h["near"]:.0f}/{h["far"]:.0f} ridge {h["rl"]:.0f}..{h["rr"]:.0f} side eaves {h["se"]:.0f} eaves {h["eaves"]:.0f} apex {h["apex"]} heights front {h["hFront"]:.0f} side {h["hSide"]:.0f}')
    atlas.save(f'{out_dir}/chitwan_houses_{n}.webp', 'WEBP', quality=86, method=6)
    sets.append(meta)
    print('atlas', atlas.size)

with open(ts_out, 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Generated by scratch/make_chitwan_houses.py: do not edit by hand.\n')
    f.write('/** per house, in atlas px: f / s = front / side wall rect [x, y, w, h] (both stand on their bottom edge), cl / cr =\n')
    f.write(' *  the front\'s wall corners from its left edge, near / far = the side wall\'s near (front) and far edge from its left,\n')
    f.write(' *  eaves = the front roof\'s lower edge from the top, apex = where along the side its roof peaks (0..1, null = flat),\n')
    f.write(' *  rl / rr = the front roof\'s ridge ends from its left edge, se = the side wall\'s eaves from its top */\n')
    f.write('export interface ChitwanHouseRect { f: number[]; s: number[]; cl: number; cr: number; near: number; far: number; eaves: number; apex: number | null; rl?: number; rr?: number; se?: number }\n')
    f.write(f'export const CHITWAN_HOUSE_ATLAS_STORE = {STORE};\n')
    f.write(f'export const CHITWAN_HOUSE_SETS: ChitwanHouseRect[][] = {json.dumps(sets)};\n')
print('done')
