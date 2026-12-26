#!/usr/bin/env python3
"""Step 3: read Sentinel-2 surface reflectance (Level-2A) at the points, through Microsoft's Planetary Computer (open, no account).

    python3 pipeline/colours/read_sentinel.py        # 1 to 2 hours, about 100 GB passes through; can be stopped and started again

For every point: all scenes of 2020-2022 around the year of the class map; per calendar month up to four scenes, least cloud first, until one is clear.
Clear means: in Sen2Cor's scene classes (SCL, 20 m) all of the 100 x 100 m is plant, bare or unclassified ground, water (snow or ice only for the snow class),
at most 2 % of the 300 x 300 m around it and 20 % of the 1 km around it is cloud, cloud shadow or cirrus, and the sun stands at least 15 degrees high.
Stops at six months. Months are tried in the order 7 1 4 10 6 9 5 8 3 11 2 12, so that the four seasons of the target map come first.
Reflectance = (number - 1000) / 10000 from processing baseline 04.00 on, number / 10000 before.
"""
from common import *
import sys, json, rasterio, multiprocessing as mp
from rasterio.windows import Window
from pyproj import Transformer
from concurrent.futures import ThreadPoolExecutor
API = 'https://planetarycomputer.microsoft.com/api/stac/v1/search'
BANDS = ['B02', 'B03', 'B04', 'B08', 'B11']; ORDER = [7, 1, 4, 10, 6, 9, 5, 8, 3, 11, 2, 12]; NEED = 6; TRY = 4
PROC, THREADS = 4, 20
P = dict(np.load(os.path.join(WORK, 'points.npz'))); local = threading.local()

def get(url, w):
    for i in range(4):
        try:
            with rasterio.open(url + '?' + sign('sentinel2l2a01/sentinel2-l2')) as d: return d.read(1, window=w, boundless=False), d.transform
        except rasterio.errors.RasterioError:
            if i == 3: return None, None
            time.sleep(1.5 ** i)

def search(la, lo):
    q = {'collections': ['sentinel-2-l2a'], 'intersects': {'type': 'Point', 'coordinates': [lo, la]}, 'datetime': '2020-01-01/2022-12-31', 'limit': 1000,
         'query': {'eo:cloud_cover': {'lt': 80}}, 'fields': {'include': ['id', 'properties.datetime', 'properties.eo:cloud_cover', 'properties.s2:processing_baseline', 'properties.s2:mean_solar_zenith',
         'properties.s2:mgrs_tile', 'properties.s2:nodata_pixel_percentage', 'assets.SCL.href'] + [f'assets.{b}.href' for b in BANDS], 'exclude': ['links', 'geometry', 'bbox']}}
    if not hasattr(local, 's'): local.s = requests.Session()
    for i in range(7):
        try:
            r = local.s.post(API, json=q, timeout=90)
            if r.status_code == 200: return r.json()['features']
        except requests.RequestException: pass
        time.sleep(1.7 ** i)
    return None

def point(i):
    la, lo, cover = float(P['lat'][i]), float(P['lon'][i]), int(P['cover'][i]); F = search(la, lo)
    if F is None: return i, None
    months = {}; stat = [len(F), 0, 0]
    for f in F:
        p = f['properties']; el = 90 - p.get('s2:mean_solar_zenith', 90)
        if el >= 15 and 'SCL' in f['assets'] and all(b in f['assets'] for b in BANDS): months.setdefault(int(p['datetime'][5:7]), []).append(f)
    out = []; allow = [11] if cover == 70 else [4, 5, 6, 7]
    for m in ORDER:
        if len(out) >= NEED: break
        c = sorted(months.get(m, []), key=lambda f: f['properties']['eo:cloud_cover'])
        for f in c[:TRY]:
            p = f['properties']; z = int(p['s2:mgrs_tile'][:-3]); north = p['s2:mgrs_tile'][-3] >= 'N'; k = (z, north); stat[1] += 1
            if not hasattr(local, 't'): local.t = {}
            if k not in local.t: local.t[k] = Transformer.from_crs(4326, (32600 if north else 32700) + z, always_xy=True)
            x, y = local.t[k].transform(lo, la)
            # tile corners are whole 20 m steps: read the scene classes for 1 km around the point first
            try:
                with rasterio.open(f['assets']['SCL']['href'] + '?' + sign('sentinel2l2a01/sentinel2-l2')) as d:
                    T = d.transform; cx, cy = (x - T.c) / 20, (T.f - y) / 20; X, Y = int(cx) - 25, int(cy) - 25
                    if X < 0 or Y < 0 or X + 51 > d.width or Y + 51 > d.height: continue
                    s = d.read(1, window=Window(X, Y, 51, 51))
            except rasterio.errors.RasterioError: continue
            cl = np.isin(s, [3, 8, 9, 10]); clear = np.isin(s[23:28, 23:28], allow)
            if (s == 0).any() or not clear.all() or cl[18:33, 18:33].mean() > .02 or cl.mean() > .2: continue
            off = 1000 if float(p['s2:processing_baseline']) >= 4 else 0; ox, oy = (X + 23) * 2, (Y + 23) * 2; W = []
            for b in BANDS:
                w, _ = get(f['assets'][b]['href'], Window(X + 23, Y + 23, 5, 5) if b == 'B11' else Window(ox, oy, 10, 10))
                if w is None: break
                W.append((np.repeat(np.repeat(w, 2, 0), 2, 1) if b == 'B11' else w).astype(np.int32))
            if len(W) < 5 or any((w == 0).any() for w in W): continue
            stat[2] += 1; out.append((p['datetime'], f['id'], p['s2:processing_baseline'], 90 - p['s2:mean_solar_zenith'], float(cl.mean()), (np.stack(W) - off).astype(np.int16))); break
    return i, out, stat

def shard(k):
    fn = os.path.join(WORK, 's2'); os.makedirs(fn, exist_ok=True); todo = np.random.default_rng(SEED).permutation(len(P['lat']))[k::PROC]
    for j in range(0, len(todo), 100):
        o = f'{fn}/{k}_{j:05d}.npz'
        if os.path.exists(o): continue
        t = time.time(); I, meta, W, st, bad = [], [], [], [], 0
        with ThreadPoolExecutor(THREADS) as ex:
            for r in ex.map(point, todo[j:j + 100]):
                if r[1] is None: bad += 1; continue
                st.append([r[0], *r[2]])
                for q in r[1]: I.append(r[0]); meta.append(q[:5]); W.append(q[5])
        if bad > 20: log(k, j, 'too many failed searches, left for the next run', bad); continue
        np.savez_compressed(o + '.tmp.npz', point=np.array(I, int), date=np.array([m[0] for m in meta], 'U30'), scene=np.array([m[1] for m in meta], 'U80'), baseline=np.array([m[2] for m in meta], 'U8'),
                 sun=np.array([m[3] for m in meta], float), cloud1km=np.array([m[4] for m in meta], float), win=np.array(W, np.int16).reshape(-1, 5, 10, 10), stat=np.array(st)); os.rename(o + '.tmp.npz', o)
        log(k, j, 'of', len(todo), len(I), 'readings', 'failed', bad, round(time.time() - t), 's')
if __name__ == '__main__':
    q = [mp.Process(target=shard, args=(k,)) for k in range(PROC)]; [x.start() for x in q]; [x.join() for x in q]; log('done')
