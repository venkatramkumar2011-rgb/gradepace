"""Turns the paintings from page.tsx into every icon and opening screen (needs Pillow).
Run from the repo root: python3 scripts/logo-art/make.py
"""
import glob, json, os
from PIL import Image, ImageDraw

ART = "node_modules/.cache/logo-art"
RES = "android/app/src/main/res"
IOS = "ios/App/App/Assets.xcassets"
ICONS = "public/icons"
XCODE = {"author": "xcode", "version": 1}


def art(name, mode="day"):
    return Image.open(f"{ART}/{name}-{mode}.png").convert("RGBA")


def at(im, w, h=None):
    return im.resize((round(w), round(h or w)), Image.LANCZOS)


def rounded(im, px, r=0.224):
    """Rounded corners, for places that show the picture exactly as it is."""
    m = Image.new("L", (px * 4, px * 4))
    ImageDraw.Draw(m).rounded_rectangle([0, 0, px * 4 - 1, px * 4 - 1], radius=px * 4 * r, fill=255)
    out = at(im, px)
    out.putalpha(m.resize((px, px), Image.LANCZOS))
    return out


def outline(im):
    """The lotus in white, see-through where it is darker, for places that color icons themselves."""
    tone = im.convert("L").point(lambda v: max(0, min(255, round((v - 66) * 2.6 + 70))))
    a = Image.composite(tone, Image.new("L", im.size, 0), im.getchannel("A").point(lambda v: 255 if v > 127 else 0))
    white = Image.new("RGBA", im.size, (255, 255, 255, 0))
    white.putalpha(a)
    return white


def lockup(mode, px):
    """The sun, the lotus and the name, inside a circle 192 wide on a 288 square (Android's splash size)."""
    k = 4096 / 288
    out = Image.new("RGBA", (4096, 4096))
    mark = art("mark", mode).crop((80, 210, 944, 924))  # the same edges around both, so they line up
    w = 124 * k
    h = w * mark.height / mark.width
    word = art("word", mode)
    ww = 120 * k
    wh = ww * word.height / word.width
    top = (4096 - h - 11 * k - wh) / 2
    for im, iw, ih, y in ((mark, w, h, top), (word, ww, wh, top + h + 11 * k)):
        im = at(im, iw, ih)
        out.alpha_composite(im, (round((4096 - iw) / 2), round(y)))
    return at(out, px)


def write(path, data):
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


# The website and its Home Screen icons.
os.makedirs("public/brand", exist_ok=True)
for px in (192, 512):
    rounded(art("icon"), px).save(f"{ICONS}/icon-{px}.png", optimize=True)
at(art("mask"), 512).convert("RGB").save(f"{ICONS}/maskable-512.png", optimize=True)
at(art("icon"), 180).convert("RGB").save(f"{ICONS}/apple-touch-icon.png", optimize=True)
rounded(art("tab"), 96).save(f"{ICONS}/tab-96.png", optimize=True)
rounded(art("tab"), 48).save("src/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=[rounded(art("tab"), 16), rounded(art("tab"), 32)])
bloom = art("bloom")
box = bloom.getbbox()
side = max(box[2] - box[0], box[3] - box[1]) + 24
cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
at(outline(bloom.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2))), 96).save(f"{ICONS}/badge-96.png", optimize=True)
for mode in ("day", "night"):
    at(art("icon", mode), 144).convert("RGB").save(f"public/brand/lotus-{mode}.webp", quality=88, method=6)

# iPhone and iPad: the icon by day, in dark mode, and in gray for tinted Home Screens.
app = f"{IOS}/AppIcon.appiconset"
art("icon").convert("RGB").save(f"{app}/AppIcon-512@2x.png", optimize=True)
art("icon", "night").convert("RGB").save(f"{app}/AppIcon-dark.png", optimize=True)
gray = art("icon", "night").convert("L").point(lambda v: min(255, round((v / 255) ** 1.15 * 255 * 1.35)))
gray.convert("RGB").save(f"{app}/AppIcon-tinted.png", optimize=True)
one = {"idiom": "universal", "platform": "ios", "size": "1024x1024"}
look = lambda v: {"appearances": [{"appearance": "luminosity", "value": v}]}
write(f"{app}/Contents.json", {"images": [
    {"filename": "AppIcon-512@2x.png", **one},
    {**look("dark"), "filename": "AppIcon-dark.png", **one},
    {**look("tinted"), "filename": "AppIcon-tinted.png", **one},
], "info": XCODE})
launch = f"{IOS}/LaunchLogo.imageset"
images = []
for old in glob.glob(f"{launch}/*.png"):
    os.remove(old)
for mode in ("day", "night"):
    for s in (1, 2, 3):
        name = f"launch-{mode}@{s}x.png"
        lockup(mode, 320 * s).save(f"{launch}/{name}", optimize=True)
        images.append({"idiom": "universal", "filename": name, "scale": f"{s}x", **(look("dark") if mode == "night" else {})})
write(f"{launch}/Contents.json", {"images": images, "info": XCODE})

# Android: the flower floats over its own background, plus a one-color version for themed icons.
for dpi, k in (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)):
    folder = f"{RES}/mipmap-{dpi}"
    for old in glob.glob(f"{folder}/ic_launcher*"):
        os.remove(old)
    px = round(108 * k)
    at(art("back"), px).convert("RGB").save(f"{folder}/ic_launcher_background.webp", quality=90, method=6)
    at(bloom, px).save(f"{folder}/ic_launcher_foreground.webp", quality=92, method=6)
    at(outline(bloom), px).save(f"{folder}/ic_launcher_monochrome.webp", quality=92, method=6)
for mode, folder in (("day", "drawable-nodpi"), ("night", "drawable-night-nodpi")):
    lockup(mode, 864).save(f"{RES}/{folder}/splash_logo.webp", quality=92, method=6)
