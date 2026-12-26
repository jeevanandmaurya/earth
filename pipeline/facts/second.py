#!/usr/bin/env python3
"""Fetches second sources for check.py into WORK_DIR: viirs.npy, modis_snow.npy, macrostrat.json (about 4 GB read, small results).

    python3 pipeline/facts/second.py WORK_DIR viirs|snow|rock
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import re, json, numpy as np
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
from common import *
def viirs_month(m):                               # NOAA CDR of NDVI, S-NPP VIIRS, daily 0.05 degree: mean of the clear views of ten days of 2019
    import netCDF4; B = 'https://noaa-cdr-ndvi-pds.s3.amazonaws.com/'; s = np.zeros((H, W)); n = np.zeros((H, W))
    keys = re.findall('<Key>([^<]*)</Key>', get(f'{B}?list-type=2&prefix=data/2019/VIIRS-Land_v001_NPP13C1_S-NPP_2019{m:02d}').decode())[1::3]
    with ThreadPoolExecutor(3) as e:
        for b in e.map(lambda k: get(B + k), keys):
            with netCDF4.Dataset('x', memory=b) as d: d.set_auto_maskandscale(False); v, q = d['NDVI'][0].astype(np.float32), d['QA'][0].view(np.uint16)
            ok = (v >= -1000) & (q & (32768 | 1024 | 512 | 256 | 4 | 3) == 0); s += np.where(ok, v, 0).reshape(H, 2, W, 2).sum((1, 3)); n += ok.reshape(H, 2, W, 2).sum((1, 3))
    return np.where(n >= 4, s / np.maximum(n, 1) / 1e4, np.nan).astype(np.float32)
TILES = '0904 1004 1103 1204 1303 1903 2003 2103 2303 2505 2604 1804 2202'.split()
def snow_tile(hv):                                # NASA MOD10A1 daily snow, 500 m, sixteen days per month of 2015 to 2018
    from rasterio.io import MemoryFile
    from green import BOX, token, listing, R, TILE
    N = 2400; h, v = hv[:2], hv[2:]; t = token(); i, j = np.mgrid[:N, :N]; lat = np.degrees(((9 - int(v)) - (i + .5) / N) * TILE / R); lon = np.degrees(((int(h) - 18) + (j + .5) / N) * TILE / (R * np.cos(np.radians(lat)))); inside = np.abs(lon) < 180
    c = np.floor((90 - lat) * 10).astype(int) * W + np.floor((lon + 180) * 10).astype(int).clip(0, W - 1); cells, idx = np.unique(c, return_inverse=True); idx = idx.reshape(N, N); s = np.zeros((3, len(cells))); n = np.zeros((3, len(cells)))
    def one(a):
        k, doy = a; x = re.findall('<Name>([^<]*_NDSI_Snow_Cover.tif)</Name>', listing(f'prefix=MOD10A1/{h}/{v}/{doy}', t))
        if not x: return None
        with MemoryFile(get(f'{BOX}/{x[-1]}?{t}')) as m, m.open() as d: return k, d.read(1)
    with ThreadPoolExecutor(8) as e:
        for r in e.map(one, [(k, f'{y}{d + o:03d}') for y in range(2015, 2019) for k, d in enumerate((32, 91, 305)) for o in (3, 10, 17, 24)]):
            if r: ok = (r[1] <= 100) & inside; s[r[0]] += np.bincount(idx[ok], r[1][ok], len(cells)); n[r[0]] += np.bincount(idx[ok], minlength=len(cells))
    return cells, s, n
def rock_point(p):
    try: d = json.loads(get(f'https://macrostrat.org/api/v2/carto/small?lat={p[0]:.3f}&lng={p[1]:.3f}&format=json', tries=3, timeout=40))['success']['data']
    except Exception: return None
    return dict(lat=p[0], lon=p[1], lith=[(x['lith'] or '') + ' | ' + (x['name'] or '') for x in d[:1]])
if __name__ == '__main__':
    work, what = sys.argv[1:3]
    if what == 'viirs':
        with ProcessPoolExecutor(2) as e: np.save(work + '/viirs.npy', np.stack(list(e.map(viirs_month, (1, 4, 7, 10)))))
    if what == 'snow':
        s = np.zeros((2, 3, H * W))
        with ProcessPoolExecutor(3) as e:
            for c, a, n in e.map(snow_tile, TILES): s[0][:, c] += a; s[1][:, c] += n
        np.save(work + '/modis_snow.npy', np.where(s[1] >= 800, s[0] / np.maximum(s[1], 1) / 100, np.nan).reshape(3, H, W).astype(np.float32))      # at least 800 pixel views: whole cells only
    if what == 'rock':
        rng = np.random.default_rng(7); lat = np.degrees(np.arcsin(rng.uniform(-.83, .98, 3000))); lon = rng.uniform(-180, 180, 3000); land = project_land(); p = [(a, b) for a, b in zip(lat, lon) if land[cell(a, b)]][:600]
        with ThreadPoolExecutor(6) as e: json.dump([x for x in e.map(rock_point, p) if x], open(work + '/macrostrat.json', 'w'))
