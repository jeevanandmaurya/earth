#!/usr/bin/env python3
"""Step 5: monthly world grids of land reflectance from MODIS MCD43A4 v6.1 (Planetary Computer, open, no account).

    python3 pipeline/colours/read_modis.py [months]      # about 30 min for 12 months, writes WORK/modis_MM.npz

MCD43A4 is surface reflectance seen from straight above with the sun at its noon height, clouds taken out, each day fitted to 16 days of views.
Taken: day 8 and day 23 of each month of 2019-2022, bands 3 (blue), 4 (green), 1 (red), 6 (1.6 um, for snow), all 500 m pixels averaged to 3.7 km (the
files' own overviews). Each 0.1 degree cell looks at 3 x 3 places and averages what is there; readings of lower quality (flag 1 and more) count 0.4.
The overviews were made with a cubic filter that overshoots beside gaps and coasts, so the quality layer is read in full: a 3.7 km pixel with a gap
inside counts only 0.03 and is held between the lowest and the highest whole pixel within two pixels of it.
"""
from common import *
import sys, rasterio, multiprocessing as mp
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage
API = 'https://planetarycomputer.microsoft.com/api/stac/v1/search'; BOX = 'modiseuwest/modis-061-cogs'
YEARS, DAYS = (2019, 2020, 2021, 2022), (8, 23); PROC, THREADS = 4, 16
NB = 'Nadir_Reflectance_Band%d'; KEYS = [NB % 3, NB % 4, NB % 1, NB % 6, 'BRDF_Albedo_Band_Mandatory_Quality_Band1']
R, SIDE = 6371007.181, 1111950.519667

def places():
    """for each sinusoidal tile: (cell, pixel) of the 3 x 3 places in every 0.1 degree cell"""
    la = 90 - (np.arange(5400) + .5) / 30; lo = -180 + (np.arange(10800) + .5) / 30; out = {}
    y = R * np.radians(la); V = ((9 * SIDE - y) / SIDE)
    for v in range(18):
        i = np.flatnonzero(V.astype(int) == v); x = R * np.radians(lo)[None] * np.cos(np.radians(la[i]))[:, None]; H = (x + 18 * SIDE) / SIDE; h = H.astype(int)
        py = ((V[i] - v) * 300).astype(int)[:, None]; px = ((H - h) * 300).astype(int); cell = (i[:, None] // 3) * 3600 + np.arange(10800)[None] // 3; pix = py * 300 + px
        o = np.argsort(h.ravel(), kind='stable'); hs = h.ravel()[o]; cut = np.searchsorted(hs, np.arange(37)); c, q = np.broadcast_to(cell, h.shape).ravel()[o], pix.ravel()[o]
        for t in range(36):
            if cut[t + 1] > cut[t]: out[t, v] = (c[cut[t]:cut[t + 1]].astype(np.int32), q[cut[t]:cut[t + 1]].astype(np.int32))
    return out

def items(day):
    q = {'collections': ['modis-43A4-061'], 'datetime': f'{day}T00:00:00Z/{day}T00:00:00Z', 'limit': 1000,
         'fields': {'include': ['id', 'properties.datetime', 'properties.modis:horizontal-tile', 'properties.modis:vertical-tile'] + [f'assets.{k}.href' for k in KEYS], 'exclude': ['links', 'geometry', 'bbox']}}
    F = []; url = API
    for i in range(20):
        try: r = requests.post(url, json=q, timeout=120)
        except requests.RequestException: time.sleep(2); continue
        if r.status_code != 200: time.sleep(1.7 ** min(i, 6)); continue
        j = r.json(); F += j['features']; nx = [l for l in j.get('links', []) if l['rel'] == 'next']
        if not nx: return F
        q = nx[0].get('body', q)
    raise RuntimeError('search failed ' + day)

def small(url):
    for i in range(5):
        try:
            with rasterio.open(url + '?' + sign(BOX)) as d: return d.read(1, out_shape=(300, 300))
        except rasterio.errors.RasterioError:
            if i == 4: return None
            time.sleep(1.5 ** i)

def quality(url):
    """share of the 8 x 8 fine pixels that hold a value, and share that hold one of the best quality"""
    for i in range(5):
        try:
            with rasterio.open(url + '?' + sign(BOX)) as d: a = d.read(1).reshape(300, 8, 300, 8)
            return (a != 255).mean((1, 3)).astype(np.float32), (a == 0).mean((1, 3)).astype(np.float32)
        except rasterio.errors.RasterioError:
            if i == 4: return None
            time.sleep(1.5 ** i)

def hold(b, whole, some):
    """b: 4 x 300 x 300 reflectance; pixels with a gap inside are held between their whole neighbours"""
    for x in b:
        lo = ndimage.minimum_filter(np.where(whole, x, np.inf), 5); hi = ndimage.maximum_filter(np.where(whole, x, -np.inf), 5); near = np.isfinite(lo) & some & ~whole
        x[near] = np.clip(x[near], lo[near], hi[near])
    return b

def month(m, PL):
    fn = os.path.join(WORK, f'modis_{m:02d}.npz')
    if os.path.exists(fn): return
    N = 1800 * 3600; S = np.zeros((4, N), np.float64); W = np.zeros(N); SN = np.zeros(N); CNT = np.zeros(N, np.int32); Q = np.zeros(N); t0 = time.time(); used = []; lost = 0
    for y in YEARS:
        for d in DAYS:
            day = f'{y}-{m:02d}-{d:02d}'; best = {}
            for f in items(day):
                p = f['properties']; k = (int(p['modis:horizontal-tile']), int(p['modis:vertical-tile']))
                if p['datetime'][:10] == day and k in PL and all(x in f['assets'] for x in KEYS) and (k not in best or f['id'] > best[k]['id']): best[k] = f
            jobs = [(k, x) for k in best for x in KEYS]
            with ThreadPoolExecutor(THREADS) as ex: A = dict(zip(jobs, ex.map(lambda j: (quality if j[1] == KEYS[4] else small)(best[j[0]]['assets'][j[1]]['href']), jobs)))
            for k in best:
                a = [A[k, x] for x in KEYS]
                if any(v is None for v in a): lost += 1; continue
                have, good = a[4]; b = np.stack(a[:4]).astype(np.float32); b[b == 32767] = np.nan; b /= 10000; fin = np.isfinite(b).all(0)
                whole = (have == 1) & fin; b = hold(b, whole, (have > .3) & fin); ok = fin & (have > .3) & (b >= 0).all(0) & (b < 1.2).all(0); w = np.where(whole, 1, .03) * (.4 + .6 * good) * ok
                snow = ok & ((b[1] - b[3]) > .4 * (b[1] + b[3])) & (b[1] > .1); b, ok, w, snow, good = b.reshape(4, -1), ok.ravel(), w.ravel(), snow.ravel(), good.ravel()
                c, q = PL[k]; g = ok[q]; c, q = c[g], q[g]; ww = w[q]
                for i in range(4): S[i] += np.bincount(c, ww * b[i][q], N)
                W += np.bincount(c, ww, N); SN += np.bincount(c, ww * snow[q], N); CNT += np.bincount(c, minlength=N).astype(np.int32); Q += np.bincount(c, good[q], N)
            used.append(f'{day}:{len(best)}')
    ok = W > 0; f = lambda a: np.where(ok, a / np.maximum(W, 1e-9), np.nan).astype(np.float32).reshape(1800, 3600)
    np.savez(fn + '.tmp.npz', blue=f(S[0]), green=f(S[1]), red=f(S[2]), weight=W.astype(np.float32).reshape(1800, 3600), swir=f(S[3]), snow=f(SN), count=CNT.reshape(1800, 3600).astype(np.uint8), best=(Q / np.maximum(CNT, 1)).astype(np.float32).reshape(1800, 3600), used=np.array(used))
    os.rename(fn + '.tmp.npz', fn); log('month', m, 'cells', int(ok.sum()), 'tiles lost', lost, used[0], used[-1], round(time.time() - t0), 's')

def shard(ms):
    PL = places()
    for m in ms: month(m, PL)
if __name__ == '__main__':
    ms = [int(x) for x in sys.argv[1:]] or [1, 7, 4, 10, 2, 8, 5, 11, 3, 9, 6, 12]
    q = [mp.Process(target=shard, args=(ms[k::PROC],)) for k in range(min(PROC, len(ms)))]; [x.start() for x in q]; [x.join() for x in q]; log('done')
