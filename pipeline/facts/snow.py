#!/usr/bin/env python3
"""snow.npz: 12 monthly snow cover shares.

    python3 pipeline/facts/snow.py WORK_DIR facts/v1

North of the equator: IMS daily snow chart, 4 km, 2015-2024 (US National Ice Center, NOAA@NSIDC G02156; public domain): the
share of days, over 5 x 5 points of the cell, on which the chart says snow on land. The chart is drawn from several
satellites and stations, so it has no gaps under cloud, under forest or in the polar night. About 3,650 files of 0.4 MB.
South of the equator: ESA Snow CCI, daily snow on ground, AVHRR merged v2.0 (0.05 degree), 2009-2018, mean over all
cloudless views; 'permanent snow and ice' counts as covered. About 3,650 files of 2.4 MB, whole world, because the
northern half serves as second source (WORK_DIR/cci.npy).
v / 250 = share, 255 = no data (sea; a few coasts). 254 is kept for 'polar night, never seen'; no land cell has it now.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import re, gzip, numpy as np
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from common import *
SRC = 'https://dap.ceda.ac.uk/neodc/esacci/snow/data/scfg/AVHRR_MERGED/v2.0'; YEARS = range(2009, 2019)
IMS = 'https://noaadata.apps.nsidc.org/NOAA/G02156/GIS/4km'; IYEARS = range(2015, 2025); MDAYS = np.cumsum([0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])
def month(a):
    y, m, work = a; f = f'{work}/{y}{m:02d}.npz'
    if os.path.exists(f): return y, m, 0
    import netCDF4
    names = sorted(set(re.findall('href="(?:[^"]*/)?([^"/]*\\.nc)"', get(f'{SRC}/{y}/{m:02d}/').decode()))); s = np.zeros((2, H * 2, W * 2), np.uint16); night = np.zeros((H, W), np.uint16)
    with ThreadPoolExecutor(3) as e:
        for n, b in zip(names, e.map(lambda n: get(f'{SRC}/{y}/{m:02d}/{n}'), names)):
            with netCDF4.Dataset('x', memory=b) as d: v = d['scfg']; v.set_auto_maskandscale(False); x = v[0]; assert d['lat'][0] < d['lat'][-1]
            x = x[::-1].copy(); x[x == 215] = 100; ok = x <= 100; s[0] += np.where(ok, x, 0); s[1] += ok
            night += (x == 206).reshape(H, 2, W, 2).any((1, 3))
    np.savez_compressed(f + '.tmp.npz', s=s, night=night, files=len(names)); os.replace(f + '.tmp.npz', f); return y, m, len(names)
def ims_points():                                 # which pixel of the chart lies under each of 5 x 5 points per cell, northern half
    from pyproj import CRS, Transformer
    t = Transformer.from_crs('EPSG:4326', CRS.from_proj4('+proj=stere +lat_0=90 +lat_ts=60 +lon_0=-80 +a=6378137 +rf=291.505347349177 +units=m'), always_xy=True)
    lat = 90 - (np.arange(H // 2 * 5) + .5) / 50; lon = -180 + (np.arange(W * 5) + .5) / 50; out = np.empty((len(lat), len(lon)), np.int32)
    for i in range(0, len(lat), 500):
        x, y = t.transform(*np.meshgrid(lon, lat[i:i + 500])); c, r = np.floor((x + 12288000) / 4000).astype(int), np.floor((12288000 - y) / 4000).astype(int); out[i:i + 500] = np.where((c >= 0) & (c < 6144) & (r >= 0) & (r < 6144), r * 6144 + c, 0)
    return out
def ims_month(a):
    m, work = a; f = f'{work}/ims{m:02d}.npy'
    if os.path.exists(f): return m, 0
    from rasterio.io import MemoryFile
    todo = []
    for y in IYEARS:
        for n in sorted(set(re.findall('ims\\d{7}_4km_GIS_v[\\d.]*\\.tif\\.gz', get(f'{IMS}/{y}/').decode()))):
            d = int(n[7:10]) - (1 if y % 4 == 0 and int(n[7:10]) > 60 else 0)       # 29 February counts to February's days
            if np.searchsorted(MDAYS, min(d, 365) if not (y % 4 == 0 and int(n[7:10]) == 60) else 59) == m: todo.append(f'{IMS}/{y}/{n}')
    s = np.zeros((3, 6144 * 6144), np.uint16)       # snow, land, charts that show the place
    with ThreadPoolExecutor(4) as e:
        for b in e.map(get, todo):
            with MemoryFile(gzip.decompress(b)) as q, q.open() as d: x = d.read(1).ravel(); assert d.transform.c == -12288000 and abs(d.crs.to_dict().get('lon_0', -80) + 80) < 1e-6
            s[0] += x == 4; s[1] += x == 2; s[2] += x > 0
    np.save(f, s); return m, len(todo)
if __name__ == '__main__':
    work, dst = sys.argv[1:3]; os.makedirs(work, exist_ok=True); t0 = time.time(); todo = [(y, m, work) for y in YEARS for m in range(1, 13)]
    with ProcessPoolExecutor(6) as e:
        for r in e.map(month, todo):
            if r[2]: print(*r, round(time.time() - t0), 's', flush=True)
    with ProcessPoolExecutor(4) as e:
        for r in e.map(ims_month, [(m, work) for m in range(1, 13)]): print('IMS month', *r, round(time.time() - t0), 's', flush=True)
    land = land_mask(); out = np.full((12, H, W), 255, np.uint8); cci = np.full((12, H, W), np.nan, np.float32); pt = ims_points()
    for m in range(1, 13):
        s = np.zeros((2, H * 2, W * 2)); night = np.zeros((H, W))
        for y in YEARS: z = np.load(f'{work}/{y}{m:02d}.npz'); s += z['s']; night += z['night']
        ok = s[1] > 0; p = np.where(ok, s[0] / np.maximum(s[1], 1), 0).reshape(H, 2, W, 2).sum((1, 3)); n = ok.reshape(H, 2, W, 2).sum((1, 3))
        cci[m - 1][n > 0] = (p / np.maximum(n, 1) / 100)[n > 0]; o = out[m - 1]; o[n > 0] = np.round(cci[m - 1][n > 0] * 250); o[(n == 0) & (night > 0)] = 254
        q = np.load(f'{work}/ims{m:02d}.npy'); dry = q[0].astype(np.int32) + q[1]; use = dry * 2 > q[2]              # pixels that are land on most days
        sn = np.where(use, q[0] / np.maximum(dry, 1), 0).astype(np.float32)[pt].reshape(H // 2, 5, W, 5).sum((1, 3)); k = use[pt].reshape(H // 2, 5, W, 5).sum((1, 3))
        o[:H // 2] = np.where(k > 0, np.round(sn / np.maximum(k, 1) * 250), 255)
    out[:, ~land] = 255; np.save(work + '/cci.npy', cci)
    np.savez_compressed(dst + '/snow.npz', snow=out, months=np.arange(1, 13, dtype=np.uint8), scale=np.float32(1 / 250), night=np.uint8(254), nodata=np.uint8(255))
    print('snow.npz', os.path.getsize(dst + '/snow.npz') / 1e6, 'MB')
