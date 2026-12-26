#!/usr/bin/env python3
"""salt_sand.npz: shares of dunes, other wind-blown sand, loess, salt and playa ground, peat, glacial drift and river ground,
from the Global Unconsolidated Sediments Map GUM v1.0 (Boerker et al. 2018, CC BY 3.0).

    python3 pipeline/facts/sand.py WORK_DIR facts/v1

WORK_DIR/GUM_v1.0/GUM_v1.0.shp comes from https://doi.pangaea.de/10.1594/PANGAEA.884822?format=zip (1.4 GB, unpacked twice).
Its 911,551 outlines are drawn at 0.01 degree; a share is the part of the 100 points of a cell.
The meaning of the two-letter codes (field XX) was read from the descriptions that the outlines carry.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from common import *
GROUPS = {'dunes': 'Ed', 'aeolian_other': 'Eu Ae', 'loess': 'El Er Ea', 'salt': 'Ps Pu Pg', 'playa': 'Pp', 'peat': 'Op', 'alluvial': 'Au Al Ap Af At', 'glacial': 'Gt Gf Gl Gm Gp Gu', 'lake_marine': 'Lu Mu Yu Yd Yl Yb Ys Ym', 'pyroclastic': 'Iy'}
CODE = {c: i + 1 for i, v in enumerate(GROUPS.values()) for c in v.split()}; OTHER = len(GROUPS) + 1    # colluvium, undifferentiated, ice, water
S = 10; RB = 100                                  # sub-points per cell side; grid rows per band
def band(a):
    r0, src = a; import fiona; from rasterio.features import rasterize; from affine import Affine
    img = np.zeros((RB * S, W * S), np.uint8); T = Affine(.1 / S, 0, -180, 0, -.1 / S, 90 - r0 / 10); todo = []
    def draw():
        if todo: rasterize(todo, out=img, transform=T); todo.clear()
    with fiona.open(src) as f:
        for q in f.filter(bbox=(-180, 90 - (r0 + RB) / 10, 180, 90 - r0 / 10)):
            if q['geometry'] is None: continue
            todo.append((q['geometry'], CODE.get(q['properties']['XX'], OTHER)))
            if len(todo) >= 20000: draw()
    draw(); return r0, np.stack([(img == k).reshape(RB, S, W, S).sum((1, 3)) for k in range(1, OTHER + 1)]).astype(np.uint8)
if __name__ == '__main__':
    work, dst = sys.argv[1:3]; out = np.zeros((OTHER, H, W), np.uint8); t0 = time.time()
    with ProcessPoolExecutor(3) as e:
        for r0, x in e.map(band, [(r, work + '/GUM_v1.0/GUM_v1.0.shp') for r in range(0, H, RB)]): out[:, r0:r0 + RB] = x; print(r0, round(time.time() - t0), 's', flush=True)
    np.save(work + '/gum_shares.npy', out); land = land_mask(); v = np.round(out[:-1] * 2.5).astype(np.uint8); m = np.round(out.sum(0) * 2.5).astype(np.uint8); v[:, ~land] = 255; m[~land] = 255
    np.savez_compressed(dst + '/salt_sand.npz', share=v, mapped=m, classes=np.array(list(GROUPS)), codes=np.array(list(GROUPS.values())), scale=np.float32(1 / 250), nodata=np.uint8(255))
    print('salt_sand.npz', os.path.getsize(dst + '/salt_sand.npz') / 1e6, 'MB')
