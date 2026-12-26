#!/usr/bin/env python3
"""rain.npz: 12 monthly mean rain (and melted snow) sums in mm, 1981-2010, from CHELSA V2.1 (CC0).

    python3 pipeline/facts/rain.py WORK_DIR facts/v1

WORK_DIR holds the 12 files CHELSA_pr_MM_1981-2010_V.2.1.tif (2.9 GB); missing ones are fetched.
Mean of the 12 x 12 source cells in every grid cell. Stored as a square root in one byte, land only:
mm = (v / 4) ** 2, v = 255 is no data. The step is 0.5 mm at 1 mm, 5 mm at 100 mm, 16 mm at 1000 mm.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, rasterio
from concurrent.futures import ProcessPoolExecutor
from common import *
URL = 'https://os.zhdk.cloud.switch.ch/chelsav2/GLOBAL/climatologies/1981-2010/pr/CHELSA_pr_%02d_1981-2010_V.2.1.tif'
def month(a):
    m, work = a; f = f'{work}/' + os.path.basename(URL % m)
    if not os.path.exists(f): open(f, 'wb').write(get(URL % m, timeout=1800))
    out = np.full((H, W), np.nan, np.float32)
    with rasterio.open(f) as d:                   # 84 N to 90 S, 43200 x 20880
        assert (d.width, d.height) == (43200, 20880) and abs(d.transform.f - 84) < .001 and d.scales == (.1,)
        for i in range(0, 1740, 60):
            x = d.read(1, window=((i * 12, (i + 60) * 12), (0, 43200))).astype(np.float32); x[x == 65535] = np.nan
            x = x.reshape(60, 12, W, 12); n = np.isfinite(x).sum((1, 3))
            out[60 + i:120 + i] = np.where(n > 0, np.nansum(x, (1, 3)) / np.maximum(n, 1) * .1, np.nan)
    return out
if __name__ == '__main__':
    work, dst = sys.argv[1:3]; os.makedirs(work, exist_ok=True)
    with ProcessPoolExecutor(3) as e: mm = np.stack(list(e.map(month, [(m, work) for m in range(1, 13)])))
    np.save(work + '/rain_mm.npy', mm)
    land = land_mask(); ok = np.isfinite(mm) & land
    v = np.full(mm.shape, 255, np.uint8); q = np.round(np.sqrt(np.where(ok, mm, 0)) * 4); print('largest month', np.nanmax(np.where(ok, mm, np.nan)), 'cells above 4032 mm', (q > 254).sum())
    v[ok] = np.minimum(q, 254)[ok]
    np.savez_compressed(dst + '/rain.npz', rain=v, months=np.arange(1, 13, dtype=np.uint8), nodata=np.uint8(255), decode='mm = (v / 4) ** 2')
    print('rain.npz', os.path.getsize(dst + '/rain.npz') / 1e6, 'MB; land cells without data', (land & ~ok[0]).sum())
