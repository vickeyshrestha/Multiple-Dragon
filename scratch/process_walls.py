"""Bake the 4 seamless wall textures into 512px tiles with relief shading from their own grayscale bump
(wrap-around, so tiles stay seamless). Normal + MAXIMUM (stronger relief) variants.
Output: public/textures/walls/<name>.jpg and <name>_max.jpg. Run: python scratch/process_walls.py
"""
import numpy as np
from PIL import Image

NAMES = ['wall_nepali_brick', 'wall_chuna_plaster', 'wall_river_stone', 'wall_aged_stucco']
for n in NAMES:
    im = Image.open(f'scratch/walls_src/{n}.png').convert('RGB').resize((512, 512), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    lum = a @ np.array([0.299, 0.587, 0.114], np.float32)
    # smooth height then light from upper-left (wrap for seamless edges)
    h = (lum + np.roll(lum, 1, 0) + np.roll(lum, -1, 0) + np.roll(lum, 1, 1) + np.roll(lum, -1, 1)) / 5
    relief = (np.roll(np.roll(h, 1, 0), 1, 1) - np.roll(np.roll(h, -1, 0), -1, 1))
    for suffix, k in (('', 0.16 * 2.2), ('_max', 0.26 * 2.2)):
        out = np.clip(a + relief[..., None] * k, 0, 255).astype(np.uint8)
        Image.fromarray(out).save(f'public/textures/walls/{n}{suffix}.jpg', quality=86)
    print(n)
