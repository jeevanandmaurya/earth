"""Where land is worked: people.bin, three 1440x720 grids (gzip uint8): settlements near a point, how open (not forest) the land is, and whether trees can close.
usage: node pipeline/count_places.mjs web/assets/places.bin COUNTS.f32 && python pipeline/build_people.py COUNTS.f32 web/assets
The first grid is log2(1 + settlements per 1000 km2, blurred over 22 km) * 25.5. The second is 255 where the season pictures are
too bright for closed forest outside winter, 0 where they are as dark as one."""
import sys, gzip, numpy as np
from PIL import Image
W, H = 1440, 720; out = sys.argv[2]; lat = 90 - (np.arange(H) + .5) / 4; cl = np.maximum(np.cos(np.radians(lat)), .08)
def blur(a, s):  # gaussian of s km, round the globe
    r = int(3 * s / 27.8) + 1; k = np.exp(-.5 * (np.arange(-r, r + 1) * 27.8 / s) ** 2); k /= k.sum(); b = np.pad(a, ((r, r), (0, 0)), 'edge'); b = sum(k[i] * b[i:i + H] for i in range(2 * r + 1)); o = np.empty_like(b)
    for y in range(H): q = s / (27.8 * cl[y]); R = min(int(3 * q) + 1, 300); k = np.exp(-.5 * (np.arange(-R, R + 1) / q) ** 2); o[y] = np.convolve(np.pad(b[y], R, 'wrap'), k / k.sum(), 'valid')
    return o
folk = blur(np.fromfile(sys.argv[1], np.float32).reshape(H, W) / (27.8 ** 2 * cl[:, None]) * 1000, 22)
L = np.stack([np.asarray(Image.open(f'{out}/season_{i}.webp').convert('RGB').resize((W, H), Image.BOX), np.float32) @ np.array([.3, .6, .1], np.float32) for i in range(4)])
w = np.ones_like(L); w[0, lat > 23] = 0; w[2, lat < -23] = 0; w *= (L < 120) | (np.abs(lat) < 40)[None, :, None]  # no winter, no snow
m = (L * w).sum(0) / np.maximum(w.sum(0), 1e-3); x = np.clip((m - 38) / 9, 0, 1); x = x * x * (3 - 2 * x)
g = np.where(w > 0, L, 999).min(0); g = np.where(g > 900, 40, g); g = np.clip((74 - g) / 22, 0, 1); g = g * g * (3 - 2 * g)  # brightness of the greenest season: 52 and darker can be forest, 74 and brighter is steppe
raw = np.stack([np.clip(np.log2(1 + folk) * 25.5, 0, 255), x * 255, g * 255]).round().astype(np.uint8); open(out + '/people.bin', 'wb').write(gzip.compress(raw.tobytes(), 9, mtime=0))
