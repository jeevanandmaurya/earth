#!/usr/bin/env python3
"""soil.npz: topsoil (0 to 5 cm) of SoilGrids 2.0, its most probable WRB soil, and iron minerals.

    python3 pipeline/facts/soil.py WORK_DIR facts/v1

SoilGrids: mean of all 1 km pixels (Homolosine, the maker's own mean of the 250 m map) whose middle lies in the cell.
WRB: most frequent class of the 144 pixels of 1 km (every fourth 250 m pixel: the overview is a plain pick, so shares hold).
Iron: hematite and goethite, in % of the weight of the soil's clay (< 2 um), Journet et al. 2014, and hematite of the
silt (2 to 63 um), Claquin et al. 1999, grid of 1/12 degree, sampled at 5 x 5 points per cell; both are tables of
minerals per soil unit laid over a soil map, not measurements of the place.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, rasterio, netCDF4
from concurrent.futures import ProcessPoolExecutor
from common import *
SG = 'https://files.isric.org/soilgrids/latest/'
WRB = 'Acrisols Albeluvisols Alisols Andosols Arenosols Calcisols Cambisols Chernozems Cryosols Durisols Ferralsols Fluvisols Gleysols Gypsisols Histosols Kastanozems Leptosols Lixisols Luvisols Nitisols Phaeozems Planosols Plinthosols Podzols Regosols Solonchaks Solonetz Stagnosols Umbrisols Vertisols'.split()
# name: file, unit of the result, factor from the file to that unit, coding into one byte
SOIL = {'carbon': ('soc', 'g/kg', .1, lambda x: np.sqrt(x) * 10), 'clay': ('clay', '% weight', .1, lambda x: x * 2), 'sand': ('sand', '% weight', .1, lambda x: x * 2),
        'ph': ('phh2o', 'pH in water', .1, lambda x: x * 25), 'stones': ('cfvo', '% volume', .1, lambda x: x * 2)}
def fetch(work, url):
    f = work + '/' + url.split('/')[-1]
    if not os.path.exists(f): open(f, 'wb').write(get(url, timeout=1800))
    return f
def mean(a):
    name, work = a; from pyproj import Transformer
    s = np.zeros(W * H); n = np.zeros(W * H)
    with rasterio.open(fetch(work, SG + f'data_aggregated/1000m/{SOIL[name][0]}/{SOIL[name][0]}_0-5cm_mean_1000.tif')) as d:
        t = Transformer.from_crs(d.crs, 'EPSG:4326', always_xy=True); x = d.transform.c + (np.arange(d.width) + .5) * 1000
        for r in range(0, d.height, 512):
            h = min(512, d.height - r); p = d.read(1, window=((r, r + h), (0, d.width))); i, j = np.nonzero(p != d.nodata)
            if not len(i): continue
            lon, lat = t.transform(x[j], d.transform.f - (r + i + .5) * 1000); ok = np.isfinite(lon) & np.isfinite(lat) & (np.abs(lon) < 180)
            c = np.floor((90 - lat[ok]) * 10).astype(np.int64) * W + np.floor((lon[ok] + 180) * 10).astype(np.int64)
            s += np.bincount(c, p[i, j][ok], W * H); n += np.bincount(c, minlength=W * H)
    return np.where(n > 0, s / np.maximum(n, 1) * SOIL[name][2], np.nan).reshape(H, W)
def wrb(work):
    fetch(work, SG + 'data/wrb/MostProbable.vrt.ovr'); f = fetch(work, SG + 'data/wrb/MostProbable.vrt')
    cls = np.full((H, W), 255, np.uint8); share = np.zeros((H, W), np.uint8)
    with rasterio.open(f, OVERVIEW_LEVEL=0) as d:   # 84 N to 56 S, 1/120 degree
        assert d.shape == (16800, 43200)
        for r in range(0, 1400, 50):
            p = d.read(1, window=((r * 12, (r + 50) * 12), (0, 43200))); p[p > 29] = 30
            k = (np.arange(600)[:, None] // 12 * W + np.arange(43200)[None] // 12) * 31 + p; c = np.bincount(k.ravel(), minlength=50 * W * 31).reshape(50, W, 31)
            best = c[..., :30].argmax(-1); top = c[..., :30].max(-1); ok = top > 0
            cls[60 + r:110 + r][ok] = best[ok]; share[60 + r:110 + r] = np.round(top / 144 * 250)
    return cls, share
def iron(work):
    out = {}
    lat = 90 - (np.arange(H * 5) + .5) / 50; lon = -180 + (np.arange(W * 5) + .5) / 50
    for name, file, var, land in (('hematite_clay', 'J2014-C2-SMA_CLAY', 'HEMATITE', None), ('goethite_clay', 'J2014-C2-SMA_CLAY', 'GOETHITE', None), ('hematite_silt', 'C1999-SMA_SILT', 'hema', None)):
        f = f'{work}/{file}.nc'
        if not os.path.exists(f): open(f, 'wb').write(get(f'https://zenodo.org/api/records/8091828/files/{file}_minfrac_0.083deg.nc/content'))
        with netCDF4.Dataset(f) as d:
            la, lo = np.array(d['latitude'][:]), np.array(d['longitude'][:]); v = np.ma.filled(d[var][:].astype(float), np.nan)
            parts = [np.nan_to_num(np.ma.filled(d[k][:].astype(float), 0)) for k in d.variables if d[k].ndim == 2 and d[k].dtype.kind == 'f' and k != 'CLAY']
        v[sum(parts) <= 0] = np.nan                 # no minerals at all: no soil unit there
        if la[0] > la[-1]: la, v = la[::-1], v[::-1]
        i = np.rint(np.interp(lat, la, np.arange(len(la)))).astype(int); j = np.rint(np.interp(lon, lo, np.arange(len(lo)))).astype(int)
        q = v[i][:, j].reshape(H, 5, W, 5); n = np.isfinite(q).sum((1, 3)); out[name] = np.where(n > 0, np.nansum(q, (1, 3)) / np.maximum(n, 1) * 100, np.nan)       # the files hold parts of 1, though they say %
    return out
if __name__ == '__main__':
    work, dst = sys.argv[1:3]; os.makedirs(work, exist_ok=True); land = land_mask(); res = {}; raw = {}
    with ProcessPoolExecutor(3) as e:
        m = {k: e.submit(mean, (k, work)) for k in SOIL}; wr = e.submit(wrb, work); fe = e.submit(iron, work)
        for k in SOIL: raw[k] = m[k].result()
        cls, share = wr.result(); raw.update(fe.result())
    for k, x in raw.items():
        code = SOIL[k][3] if k in SOIL else (lambda x: x * 5) if k == 'goethite_clay' else (lambda x: x * 20)
        ok = np.isfinite(x) & land; q = np.round(code(np.where(ok, x, 0))); print(k, 'min', np.nanmin(x), 'max', np.nanmax(x), 'cells', ok.sum(), 'clipped', (q > 254).sum()); res[k] = np.where(ok, q.clip(0, 254), 255).astype(np.uint8)
    cls[~land] = 255; share[cls == 255] = 0; np.savez(work + '/soil_raw.npz', **{k: v.astype(np.float32) for k, v in raw.items()})
    np.savez_compressed(dst + '/soil.npz', **res, wrb=cls, wrb_share=share, wrb_classes=np.array(WRB), nodata=np.uint8(255),
        decode='carbon g/kg = (v/10)^2; clay, sand % weight and stones % volume = v/2; ph = v/25; hematite_clay % of the clay and hematite_silt % of the silt = v/20; goethite_clay % of the clay = v/5; wrb_share = v/250')
    print('soil.npz', os.path.getsize(dst + '/soil.npz') / 1e6, 'MB')
