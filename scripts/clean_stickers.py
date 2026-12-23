"""Clean the scanned sticker cutouts: drop stray debris, repair fringes, trim, upscale the tiny ones.

Reads public/stickers/*.png (the original cutouts), writes public/art/stickers/*.webp.
Needs: pillow numpy scipy opencv-python-headless
"""
import glob, os
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ni

OUT = 'public/art/stickers'; os.makedirs(OUT, exist_ok=True)
MAXS = 640
THIN = {'trex', 'fish-ok', 'nugget', 'sponge-doodle', 'star-face', 'monster-eye', 'tomato'}   # inked line work: keep edges as scanned

def defringe(a):
    """Pull edge colour outward from the solid interior so no white/grey halo survives."""
    rgb, al = a[..., :3].astype(np.float32), a[..., 3]
    solid = ni.binary_erosion(al > 235, iterations=2)
    if solid.sum() < 50: return a
    idx = ni.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    near = rgb[idx[0], idx[1]]
    dist = ni.distance_transform_edt(~solid)
    m = np.clip(dist / 3.0, 0, 1)[..., None] * (dist < 6)[..., None]
    out = a.copy(); out[..., :3] = np.where(dist[..., None] > 0, rgb * (1 - m) + near * m, rgb).clip(0, 255)
    far = al < 4
    out[far, :3] = near[far]
    return out

def components(a, keep):
    lab, n = ni.label(a[..., 3] > 60, structure=np.ones((3, 3)))
    size = ni.sum(np.ones_like(lab), lab, range(1, n + 1)); box = ni.find_objects(lab)
    ok = [i + 1 for i in range(n) if keep(size[i], box[i], size.max(), a.shape)]
    m = ni.binary_dilation(np.isin(lab, ok), iterations=2)
    a = a.copy(); a[..., 3] = np.where(m, a[..., 3], 0); return a, lab, ok

def finish(a, name, thin=False):
    al = a[..., 3] > 30; ys, xs = np.where(al); p = 4
    a = a[max(0, ys.min()-p):ys.max()+p, max(0, xs.min()-p):xs.max()+p]
    if not thin: a = defringe(a)
    h, w = a.shape[:2]; s = min(MAXS / max(h, w), 2.4)
    pm = a.astype(np.float32); pm[..., :3] *= pm[..., 3:] / 255
    size = (round(w*s), round(h*s))
    pm = cv2.resize(pm, size, interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
    if s > 1.3:      # soft upscales need their silhouette tightened again
        al = np.clip((ni.gaussian_filter(pm[..., 3], 1.4) - 90) * 255 / 75, 0, 255)
        rgb = pm[..., :3] * 255 / np.maximum(pm[..., 3:], 1)
        rgb = np.clip(rgb + 0.7 * (rgb - cv2.GaussianBlur(rgb, (0, 0), 2)), 0, 255)
    else:
        al = np.clip(pm[..., 3], 0, 255); rgb = np.clip(pm[..., :3] * 255 / np.maximum(pm[..., 3:], 1), 0, 255)
    Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', quality=90, method=6)

for f in sorted(glob.glob('public/stickers/*.png')):
    name = os.path.basename(f)[:-4]
    a = np.array(Image.open(f).convert('RGBA')); H, W = a.shape[:2]
    if name == 'fish-ok':
        a, *_ = components(a, lambda s, b, m, sh: b[0].start > .17*H and not (b[1].start > .8*W and b[0].start > .7*H) and s > 60)
    elif name == 'dragon-blue':     # only ink-blue survives; scuffs in the scan are grey-white
        r, g, bl = [a[..., i].astype(int) for i in range(3)]
        blue = (bl - r) > 45
        a[..., 3] = np.where(ni.binary_closing(blue, iterations=1) | ni.binary_fill_holes(blue) & (ni.uniform_filter(blue.astype(float), 25) > .55), a[..., 3], 0)
        a, *_ = components(a, lambda s, b, m, sh: s > 150)
    elif name == 'worms':
        b2, lab, ok = components(a, lambda s, b, m, sh: s > .25*m)
        for i, k in enumerate(ok):
            c = a.copy(); c[..., 3] = np.where(ni.binary_dilation(lab == k, iterations=2), a[..., 3], 0)
            ys, xs = np.where(lab == k)
            if xs.max() > W - 4 or xs.min() < 3: continue    # cropped by the scan edge
            finish(c, f'worm-{i+1}')
        continue
    elif name == 'trex':
        a, *_ = components(a, lambda s, b, m, sh: s > 24)
    else:
        a, *_ = components(a, lambda s, b, m, sh: s > min(.012*m, 90))
    if name == 'tiger-leap':
        white = (a[..., :3].min(-1) > 215); lab, n = ni.label(white)
        for i, b in enumerate(ni.find_objects(lab)):
            if (lab == i+1).sum() > 60: a[..., 3] = np.where(ni.binary_dilation(lab == i+1, iterations=2), 0, a[..., 3])
    if name == 'cat-pink':
        white = (a[..., :3].min(-1) > 225) ; lab, n = ni.label(white)
        for i, b in enumerate(ni.find_objects(lab)):
            if (lab == i+1).sum() > 150 and b[1].start < .15*W: a[..., 3] = np.where(ni.binary_dilation(lab == i+1, iterations=3), 0, a[..., 3])
    finish(a, name, name in THIN)
