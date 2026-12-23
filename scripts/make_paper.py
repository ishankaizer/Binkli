"""Derive lightable paper materials.

crumple.webp : RG = surface normal, B = baked cavity shading. Taken from the real crumpled
               grid-paper photo (printed lines removed), so creases are real creases.
fibre.webp   : tileable paper tooth. RG = normal, B = fibre flecks.
"""
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ni
rng = np.random.default_rng(7)

src = cv2.imread('public/textures/paper-grid-crumpled.jpg', 0).astype(np.float32)
src = np.rot90(src[70:-70, 45:-60])                  # landscape like the page; scan borders cropped
closed = ni.grey_closing(src, size=(13, 13))            # the grid lines are thin + dark
closed = ni.median_filter(closed, 5)
g = cv2.bilateralFilter(closed, 9, 14, 5)
g = cv2.resize(g, (1536, 1024), interpolation=cv2.INTER_CUBIC)
g = ni.gaussian_filter(g, 1.6)
flat = g - ni.gaussian_filter(g, 90)
flat /= np.abs(flat).max()
# Photo shading ~ directional derivative of height under a raking light: integrate it back (Fourier).
H, W = flat.shape
fy, fx = np.meshgrid(np.fft.fftfreq(H), np.fft.fftfreq(W), indexing='ij')
L = np.array([-0.78, -0.62])
d = 2j*np.pi*(fx*L[0] + fy*L[1]); F = np.fft.fft2(flat)
h = np.real(np.fft.ifft2(F*np.conj(d)/(np.abs(d)**2 + 0.0012)))
h -= ni.gaussian_filter(h, 120); h /= h.std()
gy, gx = np.gradient(ni.gaussian_filter(h, 1.2)); k = 1/np.percentile(np.hypot(gx, gy), 97)*0.62
n = lambda v: np.clip(127.5 + 127.5*v*k, 0, 255)
cav = np.clip(128 + flat/np.percentile(np.abs(flat), 99)*110, 0, 255)
Image.fromarray(np.dstack([n(gx), n(gy), cav]).astype(np.uint8)).save('public/art/paper/crumple.webp', quality=88, method=6)

N = 512
def tile_blur(a, s): return ni.gaussian_filter(a, s, mode='wrap')
tooth = sum(tile_blur(rng.standard_normal((N, N)), s)*w*s for s, w in ((.7, 1), (1.6, 1.1), (3.5, .9), (9, .5)))
fib = np.zeros((N*3, N*3), np.float32)
for _ in range(1500):                                  # individual pulp fibres, wrapped
    x, y = rng.uniform(N, 2*N, 2); a = rng.uniform(0, np.pi*2); L_ = rng.uniform(8, 34); pts = []
    for t in range(8):
        pts.append((x, y)); a += rng.normal(0, .22); x += np.cos(a)*L_/8; y += np.sin(a)*L_/8
    p = np.array(pts, np.float32)
    layer = np.round(p*8).astype(np.int32).reshape(-1, 1, 2)
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            cv2.polylines(fib, [layer + np.array([[ox*8, oy*8]])], False, float(rng.uniform(.4, 1)), 1, cv2.LINE_AA, 3)
fib = fib[N:2*N, N:2*N]
hh = tooth/tooth.std() + ni.gaussian_filter(fib, .7, mode='wrap')*3.0
gx = (np.roll(hh, -1, 1) - np.roll(hh, 1, 1)); gy = (np.roll(hh, -1, 0) - np.roll(hh, 1, 0))
k = .5/np.percentile(np.hypot(gx, gy), 95)
flecks = np.clip(128 + tooth/tooth.std()*16 + ni.gaussian_filter(fib, .5, mode='wrap')*55, 0, 255)
Image.fromarray(np.dstack([n(gx), n(gy), flecks]).astype(np.uint8)).save('public/art/paper/fibre.webp', quality=86, method=6)
