"""Trim + compress the Blender renders into public/art/props."""
import glob, os, sys
from PIL import Image
os.makedirs('public/art/props', exist_ok=True)
for f in glob.glob(sys.argv[1]+'/*.png'):
    n = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGBA'); b = im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
    im = im.crop(b); im.save(f'public/art/props/{n}.webp', quality=90, method=6); print(n, im.size)
