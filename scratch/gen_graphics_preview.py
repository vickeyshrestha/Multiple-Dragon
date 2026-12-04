"""Generate public/graphics_preview_base.png (1600x900, 16:9 Kathmandu street) from existing game assets.

The base is deliberately neutral (no rain, shadows, specular or rays): the Graphics Options preview panel
draws those feature layers live on top. Layout constants must stay in sync with GFX_PREVIEW_LAYOUT in
src/main.ts (normalized 0..1 coordinates).
Run from the project root:  python scratch/gen_graphics_preview.py
"""
import math
import random
import sys
from PIL import Image, ImageDraw, ImageFilter

W, H = 1600, 900
HORIZON = 560  # curb / road top (0.622)
SUN = (1180, 250)  # (0.7375, 0.278)
FIGHTER_X, FIGHTER_FEET = 520, 805  # (0.325, 0.894)
FLAG_X, FLAG_BASE = 330, 600  # (0.206, 0.667)

random.seed(7)
root = sys.argv[1] if len(sys.argv) > 1 else '.'
P = lambda rel: f'{root}/{rel}'

img = Image.new('RGB', (W, H))
d = ImageDraw.Draw(img)

# 1. Sky gradient: deep evening blue -> warm amber horizon
top, mid, low = (22, 34, 72), (92, 74, 118), (244, 170, 96)
for y in range(HORIZON):
    t = y / HORIZON
    if t < 0.55:
        k = t / 0.55
        c = tuple(int(top[i] + (mid[i] - top[i]) * k) for i in range(3))
    else:
        k = (t - 0.55) / 0.45
        c = tuple(int(mid[i] + (low[i] - mid[i]) * k) for i in range(3))
    d.line([(0, y), (W, y)], fill=c)

# 2. Sun disc + soft halo
halo = Image.new('RGBA', (W, H), (0, 0, 0, 0))
hd = ImageDraw.Draw(halo)
for r in range(220, 0, -4):
    a = int(110 * (1 - r / 220) ** 2)
    hd.ellipse([SUN[0] - r, SUN[1] - r, SUN[0] + r, SUN[1] + r], fill=(255, 214, 150, a))
hd.ellipse([SUN[0] - 46, SUN[1] - 46, SUN[0] + 46, SUN[1] + 46], fill=(255, 246, 214, 255))
img.paste(halo, (0, 0), halo.filter(ImageFilter.GaussianBlur(6)))

# 3. Himalayan ridge (textured silhouette with atmospheric haze)
mtex = Image.open(P('public/textures/himalayan_mountain_albedo.png')).convert('RGB').resize((W, 600))
mask = Image.new('L', (W, H), 0)
md = ImageDraw.Draw(mask)
pts = [(0, 470)]
for x in range(0, W + 40, 40):
    h = 300 + 70 * math.sin(x * 0.006) + 55 * math.sin(x * 0.013 + 1.3) + 25 * math.sin(x * 0.031)
    pts.append((x, int(h)))
pts += [(W, 470), (W, HORIZON), (0, HORIZON)]
md.polygon(pts, fill=255)
mlayer = Image.new('RGB', (W, H))
mlayer.paste(mtex, (0, 180))
haze = Image.new('RGB', (W, H), (198, 150, 132))
mlayer = Image.blend(mlayer, haze, 0.55)
img.paste(mlayer, (0, 0), mask)

# 4. Palace wall + Narayanhiti palace + Dharahara tower
d.rectangle([0, 470, W, HORIZON], fill=(128, 52, 46))
d.rectangle([0, 466, W, 474], fill=(214, 186, 150))
palace = Image.open(P('public/sprites/props/narayanhiti_palace.png')).convert('RGBA')
pw = 700
palace = palace.resize((pw, int(palace.height * pw / palace.width)), Image.LANCZOS)
img.paste(palace, (560, HORIZON - palace.height + 6), palace)
tower = Image.open(P('public/sprites/props/dharahara.png')).convert('RGBA')
th = 470
tower = tower.resize((int(tower.width * th / tower.height), th), Image.LANCZOS)
img.paste(tower, (1290, HORIZON - th + 8), tower)

# Simple pagoda temple on the left
def pagoda(cx, base):
    for i, (w, hgt) in enumerate([(230, 60), (180, 55), (130, 50)]):
        y = base - 70 - i * 75
        d.rectangle([cx - w // 2 + 25, y, cx + w // 2 - 25, y + 70], fill=(150, 60, 40))
        d.polygon([(cx - w // 2 - 20, y + 8), (cx + w // 2 + 20, y + 8), (cx + w // 2 - 30, y - hgt + 10), (cx - w // 2 + 30, y - hgt + 10)], fill=(92, 34, 28))
    d.polygon([(cx - 10, base - 290), (cx + 10, base - 290), (cx, base - 340)], fill=(230, 190, 60))
pagoda(150, HORIZON)

# 5. Curb
d.rectangle([0, HORIZON - 14, W, HORIZON + 4], fill=(116, 104, 100))
d.rectangle([0, HORIZON - 16, W, HORIZON - 12], fill=(160, 148, 140))

# 6. Road: neutral asphalt texture across the street plane
asphalt = Image.open(P('public/textures/urban_asphalt_albedo.png')).convert('RGB')
road_h = H - HORIZON - 4
tile_w = int(road_h * asphalt.width / asphalt.height)
asphalt = asphalt.resize((tile_w, road_h), Image.LANCZOS)
for x in range(0, W, tile_w):
    img.paste(asphalt, (x, HORIZON + 4))

# 7. Wooden flagpole with Nepal flag
d.rectangle([FLAG_X - 5, FLAG_BASE - 380, FLAG_X + 5, FLAG_BASE], fill=(120, 82, 46))
d.rectangle([FLAG_X - 16, FLAG_BASE - 10, FLAG_X + 16, FLAG_BASE + 6], fill=(150, 140, 130))
fx, fy = FLAG_X + 5, FLAG_BASE - 375
d.polygon([(fx, fy), (fx + 90, fy + 62), (fx + 36, fy + 62), (fx + 96, fy + 128), (fx, fy + 128)], fill=(20, 48, 140))
d.polygon([(fx + 6, fy + 10), (fx + 72, fy + 58), (fx + 26, fy + 58), (fx + 80, fy + 120), (fx + 6, fy + 120)], fill=(200, 24, 40))
d.ellipse([fx + 18, fy + 30, fx + 34, fy + 46], fill=(255, 255, 255))
d.ellipse([fx + 16, fy + 82, fx + 38, fy + 104], fill=(255, 255, 255))

# 8. Foreground fighter (Saroj)
hero = Image.open(P('public/sprites/saroj_01.png')).convert('RGBA')
hh = 345
hero = hero.resize((int(hero.width * hh / hero.height), hh), Image.LANCZOS)
bbox = hero.getchannel('A').getbbox()
img.paste(hero, (FIGHTER_X - hero.width // 2, FIGHTER_FEET - bbox[3]), hero)

img.save(P('public/graphics_preview_base.png'), optimize=True)
print('saved', img.size)
