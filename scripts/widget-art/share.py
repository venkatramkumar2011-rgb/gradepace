"""Shares the iPhone widget's paintings with the rest of the apps (needs Pillow). Run from the repo root
after page.tsx has painted them:
- the Android widget's copies (ArchPicture.java draws the frame and the number)
- FocusArch, the night arch on the "this app is blocked" screens of both phones
"""
import json, os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ART = "ios/App/GradePaceWidget/Assets.xcassets"
RES = "android/app/src/main/res"
S, W, H = 3, 200, 172
HOLE = (17, 20, 166, 145)  # x, y, width, height: the same numbers as GradePaceWidget.swift


def art(name, mode, ext):
    return Image.open(f"{ART}/{name}.imageset/{name}-{mode}.{ext}")


for mode, folder in (("light", "drawable-nodpi"), ("dark", "drawable-night-nodpi")):
    os.makedirs(f"{RES}/{folder}", exist_ok=True)
    for name in ("Sky", "Lit"):
        art(name, mode, "jpg").save(f"{RES}/{folder}/widget_{name.lower()}.webp", quality=86, method=6)
    for i in range(1, 7):
        art(f"Flowers{i}", mode, "png").save(f"{RES}/{folder}/widget_flowers{i}.webp", quality=86, method=6)


def arch(x, y, w, h, up=4):
    """A mask: straight sides under a half circle."""
    k = S * up
    m = Image.new("L", (W * k, H * k))
    d = ImageDraw.Draw(m)
    d.pieslice([x * k, y * k, (x + w) * k, (y + w) * k], 180, 360, fill=255)
    d.rectangle([x * k, (y + w / 2) * k, (x + w) * k, (y + h) * k], fill=255)
    return m.resize((W * S, H * S), Image.LANCZOS)


def scene(mode, rays, flowers, wall):
    """The whole arch: its frame and sill, the view with `rays` of 40 lit, and the flowers."""
    x, y, w, h = HOLE
    pic = Image.new("RGBA", (W * S, H * S))
    frame = arch(x - 7, y - 7, w + 14, h + 8)
    ImageDraw.Draw(frame).rounded_rectangle([5 * S, 163 * S, 195 * S, 171 * S], radius=2.5 * S, fill=255)
    shadow = Image.new("RGBA", pic.size, (5, 8, 41, 0) if mode == "dark" else (120, 84, 31, 0))
    shadow.putalpha(frame.filter(ImageFilter.GaussianBlur(5 * S)).point(lambda v: v // (2 if mode == "dark" else 4)))
    pic.alpha_composite(shadow)
    pic.paste(Image.new("RGBA", pic.size, wall), (0, 0), frame)
    hole = arch(x, y, w, h)
    pic.paste(art("Sky", mode, "jpg").convert("RGBA"), (0, 0), hole)
    wedge = Image.new("L", pic.size)
    ImageDraw.Draw(wedge).pieslice([(100 - 300) * S, (101 - 300) * S, (100 + 300) * S, (101 + 300) * S], -90, -90 + 360 * rays / 40, fill=255)
    pic.paste(art("Lit", mode, "jpg").convert("RGBA"), (0, 0), ImageChops.multiply(hole, wedge))
    pic.alpha_composite(art(f"Flowers{flowers}", mode, "png").convert("RGBA"))
    return pic


# What Android's widget shows in the picker, and for the moment before it's drawn.
scene("light", 35, 5, (255, 250, 240, 255)).save(f"{RES}/drawable-nodpi/widget_arch.webp", quality=86, method=6)
scene("dark", 35, 5, (39, 49, 124, 255)).save(f"{RES}/drawable-night-nodpi/widget_arch.webp", quality=86, method=6)

pic = scene("dark", 40, 6, (39, 49, 124, 255))
out = "ios/App/App/Assets.xcassets/FocusArch.imageset"
os.makedirs(out, exist_ok=True)
pic.save(f"{out}/FocusArch.png", optimize=True)
with open(f"{out}/Contents.json", "w") as f:
    json.dump({"images": [{"idiom": "universal", "filename": "FocusArch.png", "scale": "3x"}], "info": {"author": "xcode", "version": 1}}, f, indent=2)
pic.save(f"{RES}/drawable-nodpi/focus_arch.webp", quality=90, method=6)
