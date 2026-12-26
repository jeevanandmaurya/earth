#!/usr/bin/env python3
"""Step 1: look through ESA WorldCover 2021 v200 (2,651 tiles, public S3) for patches of one class.

    python3 pipeline/colours/scan_cover.py        # about 5 min, ~10 GB read, writes WORK/candidates.npz

Reads the 160 m overview of every tile; a candidate is the centre of 3 x 3 overview cells (480 m) of one class.
Keeps up to 60 random candidates per tile, class and climate, and counts the area per class and climate.
"""
from common import *
import rasterio
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage
B = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_%s_Map.tif'
os.makedirs(WORK, exist_ok=True)
g = requests.get('https://esa-worldcover.s3.eu-central-1.amazonaws.com/esa_worldcover_grid.geojson', timeout=60).json()
names = sorted(f['properties']['ll_tile'] for f in g['features']); log(len(names), 'tiles')
KI = climate_image(); log('climate', KI.shape)

def one(n):
    la = int(n[1:3]) * (1 if n[0] == 'N' else -1); lo = int(n[4:7]) * (1 if n[3] == 'E' else -1)
    for i in range(5):
        try:
            with rasterio.open(B % n) as d: a = d.read(1, out_shape=(2250, 2250)); break
        except rasterio.errors.RasterioError as e:
            if i == 4: return n, str(e)
            time.sleep(2 ** i)
    lat = la + 3 - (np.arange(2250) + .5) / 750; lon = lo + (np.arange(2250) + .5) / 750
    k = climate_at(KI, lat[:, None], lon[None, :]); w = np.cos(np.radians(lat))[:, None] * (111.195 * 3 / 2250) ** 2   # km2
    area = np.zeros((101, 32)); np.add.at(area, (a, k), np.broadcast_to(w, a.shape))
    pure = (ndimage.minimum_filter(a, 3) == ndimage.maximum_filter(a, 3)); pure[[0, -1]] = False; pure[:, [0, -1]] = False
    rng = np.random.default_rng([SEED, la + 90, lo + 180]); out = []
    for c in COVER:
        m = np.flatnonzero(pure & (a == c))
        if not len(m): continue
        kk = k.ravel()[m]
        for z in np.unique(kk):
            s = m[kk == z]; s = rng.choice(s, min(60, len(s)), replace=False); y, x = np.divmod(s, 2250)
            out.append(np.stack([lat[y], lon[x], np.full(len(s), c), np.full(len(s), z)], 1))
    return n, area, np.concatenate(out) if out else np.zeros((0, 4))

area = np.zeros((101, 32)); C = []; bad = []
with ThreadPoolExecutor(32) as ex:
    for i, r in enumerate(ex.map(one, names)):
        if len(r) == 2: bad.append(r); continue
        area += r[1]; C.append(r[2])
        if i % 200 == 0: log(i, sum(map(len, C)))
C = np.concatenate(C); np.savez_compressed(os.path.join(WORK, 'candidates.npz'), cand=C, area=area); log('candidates', len(C), 'failed', bad)
for c in COVER: log(COVER[c], int((C[:, 2] == c).sum()), 'candidates', round(area[c].sum() / 1e6, 2), 'million km2')
