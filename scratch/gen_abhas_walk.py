import math
import os
import numpy as np
from PIL import Image

SRC = "public/sprites/khukuri/khukuri_01.png"
OUT_DIR = "public/sprites/khukuri"

im = Image.open(SRC).convert("RGBA")
w, h = im.size  # 222, 519
arr = np.array(im)

OUT_W, OUT_H = 260, 519
OX = (OUT_W - w) // 2  # center offset


def mask_region(y0, y1, x0=0, x1=w):
    m = np.zeros((h, w), dtype=np.uint8)
    m[max(0, y0):min(h, y1), max(0, x0):min(w, x1)] = 255
    sub = arr.copy()
    sub[:, :, 3] = np.minimum(sub[:, :, 3], m)
    return Image.fromarray(sub, "RGBA")


def rotate_around(img_rgba, pivot_xy, angle_deg, out_w=OUT_W, out_h=OUT_H, dx=0, dy=0):
    """Rotate img_rgba around pivot_xy (in source coords) and place into (out_w, out_h)."""
    # Pad onto a large canvas centered at pivot so rotation never clips
    pad = 160
    big = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    big.paste(img_rgba, (pad, pad))
    px, py = pivot_xy[0] + pad, pivot_xy[1] + pad
    rot = big.rotate(angle_deg, resample=Image.Resampling.BICUBIC, center=(px, py))
    # Crop back to out_w x out_h with OX, dx, dy
    crop_x0 = pad - OX - int(round(dx))
    crop_y0 = pad - int(round(dy))
    out = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
    box = rot.crop((crop_x0, crop_y0, crop_x0 + out_w, crop_y0 + out_h))
    out.paste(box, (0, 0), box)
    return out


# Build articulated parts from khukuri_01.png
# Upper body + shirt (with slight overlap into waist)
upper = mask_region(0, 290)
# Pelvis/waistband only (no hanging skirt flap)
pelvis = mask_region(270, 315)

# Back leg (left side in image: x < 98)
back_thigh = mask_region(285, 405, 0, 99)
back_shin = mask_region(388, h, 0, 99)

# Front leg (right side in image: x >= 98)
front_thigh = mask_region(285, 405, 96, w)
front_shin = mask_region(388, h, 96, w)

# Pivots (in source coordinates)
BACK_HIP = (78, 302)
BACK_KNEE = (62, 395)
FRONT_HIP = (118, 302)
FRONT_KNEE = (132, 395)
TORSO_PIVOT = (96, 265)


def render_leg(thigh_img, shin_img, hip_pt, knee_pt, hip_ang, knee_ang, bob_y):
    # Rotate thigh around hip
    # Compute rotated knee position
    rad = math.radians(-hip_ang)  # PIL rotate is CCW positive, screen Y is down
    kx0, ky0 = knee_pt[0] - hip_pt[0], knee_pt[1] - hip_pt[1]
    rkx = hip_pt[0] + kx0 * math.cos(rad) - ky0 * math.sin(rad)
    rky = hip_pt[1] + kx0 * math.sin(rad) + ky0 * math.cos(rad)

    thigh_out = rotate_around(thigh_img, hip_pt, hip_ang, dy=bob_y)

    # Rotate shin around knee by (hip_ang + knee_ang), then translate so knee aligns with (rkx, rky)
    shin_rot = rotate_around(shin_img, knee_pt, hip_ang - knee_ang, dx=(rkx - knee_pt[0]), dy=(rky - knee_pt[1]) + bob_y)
    thigh_out.alpha_composite(shin_rot)
    return thigh_out


for i in range(8):
    t = i / 8.0
    phase = 2.0 * math.pi * t

    # Natural symmetric stride angles (compensate for khukuri_01's standing leg spread)
    front_hip_ang = -10.0 + 22.0 * math.sin(phase)
    back_hip_ang = 12.0 - 22.0 * math.sin(phase)

    # Knee bends backward when lifting/swinging
    front_knee_bend = max(0.0, 26.0 * math.sin(phase - 0.85))
    back_knee_bend = max(0.0, 26.0 * math.sin(phase + math.pi - 0.85))

    # Vertical stride bob (lower on double-support, higher on passing)
    bob_y = -6.0 * abs(math.sin(phase))

    canvas = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))

    # Draw back leg first, then pelvis, then front leg, then upper body
    back_leg_layer = render_leg(back_thigh, back_shin, BACK_HIP, BACK_KNEE, back_hip_ang, back_knee_bend, bob_y)
    pelvis_layer = rotate_around(pelvis, TORSO_PIVOT, -2.5, dy=bob_y)
    front_leg_layer = render_leg(front_thigh, front_shin, FRONT_HIP, FRONT_KNEE, front_hip_ang, front_knee_bend, bob_y)
    upper_layer = rotate_around(upper, TORSO_PIVOT, -3.0 + 1.5 * math.cos(phase), dy=bob_y)

    canvas.alpha_composite(back_leg_layer)
    canvas.alpha_composite(pelvis_layer)
    canvas.alpha_composite(front_leg_layer)
    canvas.alpha_composite(upper_layer)

    # Ensure feet touch bottom cleanly (find lowest opaque row and shift down so lowest foot sits at y=506)
    ca = np.array(canvas)
    ys = np.where(ca[:, :, 3] > 24)[0]
    if len(ys) > 0:
        max_y = int(ys.max())
        target_y = 506
        shift = target_y - max_y
        if shift != 0:
            shifted = Image.new("RGBA", (OUT_W, OUT_H), (0, 0, 0, 0))
            shifted.paste(canvas, (0, shift))
            canvas = shifted

    out_path = os.path.join(OUT_DIR, f"khukuri_{31 + i}.png")
    canvas.save(out_path)
    print("Saved", out_path)
