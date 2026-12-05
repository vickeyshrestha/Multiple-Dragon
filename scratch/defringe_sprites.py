"""Remove white/light halos from enemy sprite PNGs in place.
Outer-boundary pixels (touching transparency) that are noticeably lighter than the opaque interior just inside
get recoloured with that interior colour and their alpha softened; faint light specks are dropped. 2 passes.
Run from project root: python scratch/defringe_sprites.py [glob ...]
"""
import glob, sys
import numpy as np
from PIL import Image

DEFAULT = ['public/sprites/exp_*.png', 'public/sprites/enemy_*.png', 'public/sprites/vickey_*.png',
           'public/sprites/punk/*.png', 'public/sprites/police/*.png', 'public/sprites/mahanayak/*.png',
           'public/sprites/kala/*.png', 'public/sprites/kalyani/*.png', 'public/sprites/rekha/*.png',
           'public/sprites/champa/*.png', 'public/sprites/broccoli/*.png', 'public/sprites/quesadilla/*.png',
           'public/sprites/quesadilla2/*.png']

def shift(arr, dy, dx):
    out = np.zeros_like(arr)
    h, w = arr.shape[:2]
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = arr[ys, xs]
    return out

def lum(rgb):
    return rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114

def defringe(a):
    a = a.astype(np.float32)
    changed = 0
    for _ in range(2):
        alpha = a[..., 3]
        solid = alpha > 25
        # boundary: solid pixel with any transparent 8-neighbour
        nb_clear = np.zeros(solid.shape, bool)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy or dx:
                    nb_clear |= ~shift(solid, dy, dx)
        edge = solid & nb_clear
        interior = solid & ~edge
        # mean colour of interior neighbours within radius 2
        acc = np.zeros(a.shape[:2] + (3,), np.float32)
        cnt = np.zeros(a.shape[:2], np.float32)
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                if dy or dx:
                    m = shift(interior, dy, dx)
                    acc += shift(a[..., :3], dy, dx) * m[..., None]
                    cnt += m
        has = cnt > 0
        inner = acc / np.maximum(cnt, 1)[..., None]
        L = lum(a[..., :3])
        Li = lum(inner)
        light = edge & ((L > Li + 28) | ((a[..., :3].min(-1) > 185) & (L > Li + 12)))
        fix = light & has
        a[..., :3][fix] = inner[fix]
        a[..., 3][fix] *= 0.7
        drop = light & ~has
        a[..., 3][drop] = 0
        changed += int(fix.sum() + drop.sum())
    return a.clip(0, 255).astype(np.uint8), changed

pats = sys.argv[1:] or DEFAULT
total = 0
for pat in pats:
    for f in sorted(glob.glob(pat)):
        im = Image.open(f).convert('RGBA')
        out, n = defringe(np.asarray(im))
        if n:
            Image.fromarray(out).save(f, optimize=True)
            total += n
        print(f'{f}: {n} px')
print('total fixed', total)
