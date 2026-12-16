# Makes the Android launcher icons and splash images from the same pictures the iPhone app uses,
# so the icon stays exactly the same artwork. Run from ios-app/: python3 tools/android_assets.py
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICON = os.path.join(HERE, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
SPLASH = os.path.join(HERE, 'ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732.png')
RES = os.path.join(HERE, 'android/app/src/main/res')
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

icon = Image.open(ICON).convert('RGBA')


def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=r, fill=255)
    out = im.copy()
    out.putalpha(m)
    return out


def circle(im):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).ellipse((0, 0, im.width - 1, im.height - 1), fill=255)
    out = im.copy()
    out.putalpha(m)
    return out


for d, k in DENS.items():
    folder = os.path.join(RES, 'mipmap-' + d)
    os.makedirs(folder, exist_ok=True)
    legacy = round(48 * k)
    layer = round(108 * k)
    # Older phones: the whole picture with rounded corners, and a round version.
    rounded(icon.resize((legacy, legacy), Image.LANCZOS), round(legacy * 0.18)).save(os.path.join(folder, 'ic_launcher.png'))
    circle(icon.resize((legacy, legacy), Image.LANCZOS)).save(os.path.join(folder, 'ic_launcher_round.png'))
    # Android 8+: the launcher cuts its own shape out of a 108 dp layer and shows the middle 72 dp.
    # The whole picture goes into that middle part; the background layer is the same picture, blurred, so edges blend.
    inner = round(64 * k)
    fg = Image.new('RGBA', (layer, layer), (0, 0, 0, 0))
    o = (layer - inner) // 2
    fg.paste(icon.resize((inner, inner), Image.LANCZOS), (o, o))
    fg.save(os.path.join(folder, 'ic_launcher_foreground.png'))
    # Background: the picture's own edge colours stretched outwards and softened, so there is no visible seam.
    a = np.asarray(icon.resize((inner, inner), Image.LANCZOS).convert('RGB'))
    pad = (layer - inner) - o
    a = np.pad(a, ((o, pad), (o, pad), (0, 0)), mode='edge')
    bg = Image.fromarray(a).filter(ImageFilter.GaussianBlur(layer / 40))
    bg.save(os.path.join(folder, 'ic_launcher_background.png'))

# The icon shown by Android 12+ on its system splash screen (inside a circle of 160 dp, icon area 2/3 of it).
for d, k in DENS.items():
    folder = os.path.join(RES, 'drawable-' + d)
    os.makedirs(folder, exist_ok=True)
    size = round(288 * k)
    inner = round(150 * k)
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    o = (size - inner) // 2
    im.paste(rounded(icon.resize((inner, inner), Image.LANCZOS), round(inner * 0.22)), (o, o))
    im.save(os.path.join(folder, 'splash_icon.png'))

# Splash images for Android 7–11 (same picture as the iPhone splash, cropped to the screen shape).
splash = Image.open(SPLASH).convert('RGB')
for f in os.listdir(RES):
    p = os.path.join(RES, f, 'splash.png')
    if not os.path.exists(p):
        continue
    w, h = Image.open(p).size
    s = max(w, h) / 2732 * 1.0
    big = splash.resize((round(2732 * s), round(2732 * s)), Image.LANCZOS)
    l, t = (big.width - w) // 2, (big.height - h) // 2
    big.crop((l, t, l + w, t + h)).save(p)

# 512 px icon for the Play Store listing.
os.makedirs(os.path.join(HERE, 'store/android'), exist_ok=True)
icon.convert('RGB').resize((512, 512), Image.LANCZOS).save(os.path.join(HERE, 'store/android/play-icon-512.png'))
print('android icons and splash ready')
