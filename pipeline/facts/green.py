#!/usr/bin/env python3
"""green.npz: 12 monthly mean NDVI, 2015-2024, from MODIS Terra MOD13A1 v061 (500 m, 16 days).

    python3 pipeline/facts/green.py WORK_DIR facts/v1

Reads the public copy in Microsoft's Planetary Computer (anonymous token), only the first part of every file:
the overview of 1.85 km, a true average of 4 x 4 pixels. About 70,000 files, 50 GB; WORK_DIR keeps one small file per
MODIS tile, so a broken run goes on where it stopped. Only views the maker calls good or marginal count (pixel
reliability 0 or 1): no snow, no cloud. A month belongs to a 16 day period when its middle day falls into it.
NDVI = v / 200 - 0.2; 255 = no data (sea, ice, or never seen free of snow and cloud in that month).
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, re, datetime
import numpy as np
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from common import *
BOX = 'https://modiseuwest.blob.core.windows.net/modis-061-cogs'; YEARS = range(2015, 2025); N = 600
R = 6371007.181; TILE = 1111950.519667
def token(): return json.loads(get('https://planetarycomputer.microsoft.com/api/sas/v1/token/modiseuwest/modis-061-cogs'))['token']
def listing(q, t): return get(f'{BOX}?restype=container&comp=list&{q}&{t}').decode()
def overview(name, t, first):
    from rasterio.io import MemoryFile
    n = first
    while True:
        b = get(f'{BOX}/{name}?{t}', headers={'Range': f'bytes=0-{n - 1}'})
        with MemoryFile(b) as m, m.open() as d: need = int(d.get_tag_item('BLOCK_OFFSET_0_0', 'TIFF', bidx=1, ovr=0) or 0)
        if need <= n: break
        n = need                                  # the 1.85 km overview ends where the 926 m one starts
    with MemoryFile(b) as m, m.open(OVERVIEW_LEVEL=1) as d: a = d.read(1)
    assert a.shape == (N, N); return a
def tile(a):
    h, v, work = a; f = f'{work}/h{h}v{v}.npz'
    if os.path.exists(f): return h, v, 0
    t = token(); names = {}
    for y in YEARS:
        x = listing(f'prefix=MOD13A1/{h}/{v}/{y}', t); assert '<NextMarker>' not in x
        for n in re.findall('<Name>([^<]*)</Name>', x):
            for k in ('_NDVI.tif', '_pixel_reliability.tif'):
                if n.endswith(k): names.setdefault(n.split('/')[3], {})[k] = n       # reprocessed twice: the later name wins
    i, j = np.mgrid[:N, :N]; lat = np.degrees(((9 - int(v)) - (i + .5) / N) * TILE / R)
    lon = np.degrees(((int(h) - 18) + (j + .5) / N) * TILE / (R * np.cos(np.radians(lat)))); inside = np.abs(lon) < 180
    c = np.floor((90 - lat) * 10).astype(int).clip(0, H - 1) * W + np.floor((lon + 180) * 10).astype(int).clip(0, W - 1); cells, idx = np.unique(c, return_inverse=True); idx = idx.reshape(N, N)
    s = np.zeros((12, len(cells))); g = np.zeros((12, len(cells)), np.int64); o = np.zeros((12, len(cells)), np.int64)
    def one(k):
        q = names[k]
        if len(q) < 2: return None
        return k, overview(q['_NDVI.tif'], t, 760000), overview(q['_pixel_reliability.tif'], t, 60000)
    with ThreadPoolExecutor(12) as e:
        for r in e.map(one, sorted(names)):
            if r is None: continue
            k, nd, rel = r; m = (datetime.date(int(k[:4]), 1, 1) + datetime.timedelta(int(k[4:]) + 7)).month - 1
            seen = (rel < 200) & inside & (nd > -2001); good = seen & (rel <= 1)
            o[m] += np.bincount(idx[seen], minlength=len(cells)); g[m] += np.bincount(idx[good], minlength=len(cells)); s[m] += np.bincount(idx[good], nd[good] / 1e4, len(cells))
    np.savez(f + '.tmp.npz', cells=cells, s=s, g=g, o=o, files=len(names)); os.replace(f + '.tmp.npz', f); return h, v, len(names)
if __name__ == '__main__':
    work, dst = sys.argv[1:3]; os.makedirs(work, exist_ok=True); t = token(); todo = []
    hs = re.findall('<Name>MOD13A1/(\\d\\d)/</Name>', listing('delimiter=/&prefix=MOD13A1/', t))
    with ThreadPoolExecutor(12) as e:
        for h, x in zip(hs, e.map(lambda h: listing(f'delimiter=/&prefix=MOD13A1/{h}/', t), hs)): todo += [(h, v, work) for v in re.findall(r'<Name>MOD13A1/\d\d/(\d\d)/</Name>', x)]
    print(len(todo), 'tiles', flush=True); t0 = time.time()
    with ProcessPoolExecutor(5) as e:
        for i, r in enumerate(e.map(tile, todo)):
            if i % 10 == 0: print(i, *r, round(time.time() - t0), 's', flush=True)
    s, g, o = (np.zeros((12, W * H)) for _ in range(3))
    for h, v, _ in todo:
        z = np.load(f'{work}/h{h}v{v}.npz')
        for a, k in ((s, 's'), (g, 'g'), (o, 'o')): a[:, z['cells']] += z[k]
    ok = (g >= 20) & (g >= .01 * o); nd = np.where(ok, s / np.maximum(g, 1), np.nan)
    np.savez(work + '/green_raw.npz', ndvi=nd.astype(np.float32).reshape(12, H, W), good=g.reshape(12, H, W).astype(np.float32), seen=o.reshape(12, H, W).astype(np.float32))
    v = np.where(ok, np.round((np.nan_to_num(nd).clip(-.2, 1) + .2) * 200), 255).astype(np.uint8).reshape(12, H, W); v[:, ~land_mask()] = 255
    np.savez_compressed(dst + '/green.npz', ndvi=v, months=np.arange(1, 13, dtype=np.uint8), nodata=np.uint8(255), decode='ndvi = v / 200 - 0.2')
    print('green.npz', os.path.getsize(dst + '/green.npz') / 1e6, 'MB')
