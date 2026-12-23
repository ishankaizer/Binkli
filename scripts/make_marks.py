"""Raster crayon / pencil / tape-edge masks (alpha textures). A soft stroke is pushed through paper tooth,
which is what makes wax crayon look like wax crayon."""
import numpy as np, cv2, os
from PIL import Image
from scipy import ndimage as ni
rng = np.random.default_rng(3); O = 'public/art/marks'; os.makedirs(O, exist_ok=True)
def tooth(h, w): 
    t = ni.gaussian_filter(rng.standard_normal((h, w)), .9)*1.0+ni.gaussian_filter(rng.standard_normal((h, w)), 2.2)*2.2; return t/t.std()
def crayon(paths, size, width, name, wax=.35, passes=2):
    w, h = size; acc = np.zeros((h, w), np.float32); T = tooth(h, w)
    for P in paths:
        P = np.array(P, np.float32); t = np.linspace(0, 1, len(P)); tt = np.linspace(0, 1, 900)
        for _ in range(passes):
            x = np.interp(tt, t, P[:, 0]); y = np.interp(tt, t, P[:, 1])
            x = ni.gaussian_filter1d(x, 14, mode='nearest')+ni.gaussian_filter1d(rng.normal(0, 14, 900), 26); y = ni.gaussian_filter1d(y, 14, mode='nearest')+ni.gaussian_filter1d(rng.normal(0, 14, 900), 26)
            pr = .75+.35*ni.gaussian_filter1d(rng.normal(0, 4, 900), 40)
            L = np.zeros((h, w), np.float32)
            for i in range(0, 900): cv2.circle(L, (int(x[i]*8), int(y[i]*8)), int(width*8*.5*max(.4, pr[i])), float(np.clip(pr[i], .3, 1)), -1, cv2.LINE_AA, 3)
            L = ni.gaussian_filter(L, width*.12); acc = np.maximum(acc, L*rng.uniform(.85, 1))+.12*np.minimum(acc, L)
    a = np.clip((acc*2.5-1.05+T*.42-wax*.4)*1.8, 0, 1)*np.clip(acc*3, 0, 1)
    Image.fromarray(np.dstack([np.zeros((h, w, 3)), a*255]).astype(np.uint8)).save(f'{O}/{name}.webp', quality=85, method=6)
crayon([[(14, 26), (150, 20), (330, 28), (586, 18)], [(580, 24), (300, 34), (60, 32)]], (600, 50), 11, 'underline', passes=1)
th = np.linspace(-.6, 2*np.pi+.25, 60); crayon([list(zip(150+132*np.cos(th)*(1+.02*th/6), 60+44*np.sin(th)*(1+.05*th/6)))], (300, 120), 7, 'ring', passes=1)
crayon([[(10, 46), (40, 12)]+[(40+i*24+(0 if i % 2 else 14), 10 if i % 2 else 82) for i in range(1, 23)]], (600, 92), 26, 'fill', passes=2, wax=.1)
crayon([[(12, 14), (88, 86)], [(86, 12), (16, 88)]], (100, 100), 12, 'cross', passes=1)
crayon([[(8, 20), (220, 16), (392, 22)]], (400, 40), 5, 'rule', passes=1, wax=.5)
