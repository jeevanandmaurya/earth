#!/usr/bin/env python3
"""cover.npz: share of each ESA WorldCover 2021 v200 class in every 0.1 degree cell.

    python3 pipeline/facts/cover.py WORK_DIR facts/v1

Counts every 10 m pixel (1200 x 1200 per cell). The overviews of the files are NOT used:
they are made by majority vote and shift the shares (see facts/README.md).
Reads about 124 GB from the public S3 bucket, keeps none of it; WORK_DIR holds one small
count file per map tile, so a broken run goes on where it stopped.
"""
import sys, os, re, time, ctypes, subprocess, urllib.request, urllib.parse
from concurrent.futures import ProcessPoolExecutor
import numpy as np
BUCKET = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/'
CODES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100]
NAMES = ['tree', 'shrub', 'grass', 'crop', 'built', 'bare', 'snow_ice', 'water', 'wetland', 'mangrove', 'moss_lichen']
C = r'''
#include <stdint.h>
/* rows y0.. of a tile: adds to hist[30][30][12] */
void count(const uint8_t *p, int w, int h, int y0, const uint8_t *lut, uint32_t *hist) {
  for (int y = 0; y < h; y++) { uint32_t *row = hist + (y0 + y) / 1200 * 30 * 12;
    for (int c = 0; c < 30; c++) { uint32_t *o = row + c * 12; const uint8_t *q = p + (long)y * w + c * 1200;
      uint32_t a[4][12] = {{0}};
      for (int x = 0; x < 1200; x += 4) { a[0][lut[q[x]]]++; a[1][lut[q[x+1]]]++; a[2][lut[q[x+2]]]++; a[3][lut[q[x+3]]]++; }
      for (int k = 0; k < 12; k++) o[k] += a[0][k] + a[1][k] + a[2][k] + a[3][k]; } } }
'''
def tiles():
    out, tok = [], ''
    while True:
        x = urllib.request.urlopen(BUCKET + '?list-type=2&prefix=v200/2021/map/' + ('&continuation-token=' + urllib.parse.quote(tok, safe='') if tok else ''), timeout=60).read().decode()
        out += re.findall(r'<Key>([^<]*_Map\.tif)</Key>', x)
        m = re.search('<NextContinuationToken>([^<]*)', x)
        if not m: return out
        tok = m[1]
def fetch(url, tries=6):
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                n = int(r.headers['Content-Length']); b = r.read()
            if len(b) == n: return b
        except Exception as e: err = e
        time.sleep(2 ** i)
    raise RuntimeError(f'{url}: {err}')
def one(a):
    key, work = a; name = re.search(r'_([NS]\d\d[EW]\d{3})_Map', key)[1]; f = f'{work}/{name}.npy'
    if os.path.exists(f): return name
    from rasterio.io import MemoryFile
    lib = ctypes.CDLL(f'{work}/count.so')
    lut = np.full(256, 11, np.uint8); lut[CODES] = np.arange(11)
    hist = np.zeros((30, 30, 12), np.uint32)
    with MemoryFile(fetch(BUCKET + key)) as m, m.open() as d:
        assert d.shape == (36000, 36000), d.shape
        for y in range(0, 36000, 1024):
            h = min(1024, 36000 - y); p = d.read(1, window=((y, y + h), (0, 36000)))
            lib.count(p.ctypes.data_as(ctypes.c_void_p), 36000, h, y, lut.ctypes.data_as(ctypes.c_void_p), hist.ctypes.data_as(ctypes.c_void_p))
    assert (hist.sum(-1) == 1440000).all()
    np.save(f + '.tmp.npy', hist); os.replace(f + '.tmp.npy', f)
    return name
def corner(n):                                    # lower left corner of a map tile -> row, column of its upper left cell
    lat = int(n[1:3]) * (1 if n[0] == 'N' else -1); lon = int(n[4:]) * (1 if n[3] == 'E' else -1)
    return (90 - lat - 3) * 10, (lon + 180) * 10
def main(work, out):
    os.makedirs(work, exist_ok=True); open(work + '/count.c', 'w').write(C)
    subprocess.check_call(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-o', work + '/count.so', work + '/count.c'])
    keys = tiles(); print(len(keys), 'map tiles', flush=True); t = time.time()
    with ProcessPoolExecutor(7) as e:
        for i, n in enumerate(e.map(one, [(k, work) for k in keys])):
            if i % 100 == 0: print(i, n, round(time.time() - t), 's', flush=True)
    H = np.zeros((1800, 3600, 12), np.uint32)
    for k in keys:
        n = re.search(r'_([NS]\d\d[EW]\d{3})_Map', k)[1]; r, c = corner(n); H[r:r + 30, c:c + 30] = np.load(f'{work}/{n}.npy')
    good = H[..., :11].sum(-1); s = H[..., :11] / np.maximum(good, 1)[..., None]
    share = np.round(s * 250).astype(np.uint8); share[good == 0] = 255
    np.savez_compressed(out + '/cover.npz', share=share.transpose(2, 0, 1), mapped=np.round(good / 1440000 * 250).astype(np.uint8),
        classes=np.array(NAMES), codes=np.array(CODES, np.uint8), scale=np.float32(1 / 250), nodata=np.uint8(255))
    print('cover.npz', os.path.getsize(out + '/cover.npz') / 1e6, 'MB; cells with data', (good > 0).sum())
if __name__ == '__main__': main(*sys.argv[1:3])
