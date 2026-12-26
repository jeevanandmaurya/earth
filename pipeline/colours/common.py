"""Shared by all programs in pipeline/colours: folders, climate codes, cover classes, test blocks, signed links."""
import os, sys, time, threading
import numpy as np, requests
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
os.environ.setdefault('GDAL_INGESTED_BYTES_AT_OPEN', '32768')
os.environ.setdefault('GDAL_HTTP_MERGE_CONSECUTIVE_RANGES', 'YES')
os.environ.setdefault('GDAL_HTTP_MAX_RETRY', '4'); os.environ.setdefault('GDAL_HTTP_RETRY_DELAY', '1')
os.environ.setdefault('GDAL_HTTP_TIMEOUT', '60'); os.environ.setdefault('GDAL_CACHEMAX', '256')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'colours', 'v1')
WORK = os.environ.get('COLOURS_WORK', os.path.join(ROOT, 'test', 'colours'))   # large files stay here; /test/ is in .gitignore
SEED = 20211226

KG = 'Af Am As Aw BSh BSk BWh BWk Cfa Cfb Cfc Csa Csb Csc Cwa Cwb Cwc Dfa Dfb Dfc Dfd Dsa Dsb Dsc Dsd Dwa Dwb Dwc Dwd EF ET'.split()  # kgcpy order, 1-based
COVER = {10: 'tree', 20: 'shrub', 30: 'grass', 40: 'crop', 50: 'built', 60: 'bare', 70: 'snow', 90: 'wetland', 95: 'mangrove', 100: 'moss'}
# climate groups for the definitions table: few enough to have points in each, split where plants or soils differ
GROUP = {'rainforest': 'Af Am', 'savanna': 'As Aw', 'steppe_hot': 'BSh', 'steppe_cold': 'BSk', 'desert_hot': 'BWh', 'desert_cold': 'BWk',
         'subtropical': 'Cfa Cwa', 'highland': 'Cwb Cwc', 'mediterranean': 'Csa Csb Csc', 'oceanic': 'Cfb Cfc',
         'continental': 'Dfa Dfb Dwa Dwb Dsa Dsb', 'boreal': 'Dfc Dfd Dwc Dwd Dsc Dsd', 'tundra': 'ET', 'ice': 'EF'}
GROUP_OF = {c: g for g, cs in GROUP.items() for c in cs.split()}

def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)

def climate_image():
    """Koppen-Geiger zones of kgcpy (Rubel et al.), the project's own climate source, sea filled from the nearest land."""
    import kgcpy
    from PIL import Image
    from scipy import ndimage
    Image.MAX_IMAGE_PIXELS = None
    k = np.array(Image.open(os.path.join(os.path.dirname(kgcpy.__file__), 'kmz_int_reshape.png')))
    sea = (k == 32) | (k == 0)
    i = ndimage.distance_transform_edt(sea, return_distances=False, return_indices=True)
    return k[i[0], i[1]].astype(np.uint8)

def climate_at(img, lat, lon):
    h, w = img.shape
    return img[np.clip(((90 - np.asarray(lat)) / 180 * h).astype(int), 0, h - 1), ((np.asarray(lon) + 180) / 360 * w).astype(int) % w]

def block(lat, lon):
    """10 x 10 degree block: 'row_col', row 0 from the north pole, column 0 from 180 W."""
    r = np.clip(((90 - np.asarray(lat)) // 10).astype(int), 0, 17); c = ((np.asarray(lon) + 180) // 10).astype(int) % 36
    return r, c

_tok = {}; _lock = threading.Lock()
def sign(container):
    """Planetary Computer hands out short-lived read tokens to anybody, no account."""
    with _lock:
        t = _tok.get(container)
        if not t or time.time() > t[1]:
            for i in range(6):
                try:
                    r = requests.get('https://planetarycomputer.microsoft.com/api/sas/v1/token/' + container, timeout=30); r.raise_for_status(); break
                except requests.RequestException:
                    if i == 5: raise
                    time.sleep(2 ** i)
            t = _tok[container] = (r.json()['token'], time.time() + 1500)
        return t[0]

def land_grid():
    """from the app's base.bin: land (above the sea or inland water), and inland = land with only land around it and no lake in it"""
    import gzip
    from scipy import ndimage
    b = np.frombuffer(gzip.open(os.path.join(ROOT, 'web/assets/base.bin')).read(), np.uint8); N = 1800 * 3600
    d = lambda x: np.cumsum((x[:N].astype(np.uint16) | x[N:2 * N].astype(np.uint16) << 8).reshape(1800, 3600), 1, dtype=np.uint16).astype(np.int16)
    h, level = d(b[:2 * N]), d(b[4 * N:6 * N]); land = (h > 0) | (level != 0); dry = land & ((level == 0) | (level == -32000))
    return land, ndimage.minimum_filter(dry, 3, mode=('nearest', 'wrap'))
