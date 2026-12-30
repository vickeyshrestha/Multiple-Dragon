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
    """leftmost / rightmost opaque column, median over the rows 35..55% of the height above the ground"""
    h = bot - top
    rows = range(int(bot - 0.55 * h), int(bot - 0.35 * h))
    ls, rs = [], []
    for y in rows:
        xs = np.where(m[y, left:right + 1])[0]
        if len(xs):
            ls.append(xs.min())
            rs.append(xs.max())
    return float(np.median(ls)), float(np.median(rs))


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
        houses.append({
            'front': crop(F, fb[k], STORE, STORE), 'side': crop(W, wb[k], STORE * SIDE_X, STORE),
            # in atlas px, from the left edge of the front picture / the side picture (side x in its stored half-res px)
            'cornerL': cl * STORE, 'cornerR': cr * STORE,
            'near': nl * STORE * SIDE_X, 'far': nr * STORE * SIDE_X,
            'hFront': (bot - top) * STORE, 'hSide': (wbot - wt) * STORE,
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
        })
        print(f'set{n} house {k + 1}: front {h["front"].size} side {h["side"].size} corners {h["cornerL"]:.0f}..{h["cornerR"]:.0f} '
              f'near/far {h["near"]:.0f}/{h["far"]:.0f} heights front {h["hFront"]:.0f} side {h["hSide"]:.0f}')
    atlas.save(f'{out_dir}/chitwan_houses_{n}.webp', 'WEBP', quality=86, method=6)
    sets.append(meta)
    print('atlas', atlas.size)

with open(ts_out, 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Generated by scratch/make_chitwan_houses.py: do not edit by hand.\n')
    f.write('/** per house, in atlas px: f / s = front / side wall rect [x, y, w, h] (both stand on their bottom edge), cl / cr =\n')
    f.write(' *  the front\'s wall corners from its left edge, near / far = the side wall\'s near (front) and far edge from its left */\n')
    f.write('export interface ChitwanHouseRect { f: number[]; s: number[]; cl: number; cr: number; near: number; far: number }\n')
    f.write(f'export const CHITWAN_HOUSE_ATLAS_STORE = {STORE};\n')
    f.write(f'export const CHITWAN_HOUSE_SETS: ChitwanHouseRect[][] = {json.dumps(sets)};\n')
print('done')
