#!/usr/bin/env python3
"""Step 1: count every 10 m pixel of ESA WorldCover 2021 v200 in cells of 1/60 degree (200 x 200 pixels).

    python3 pipeline/cover_fine/count.py WORK           # about 30 min, reads 124 GB, keeps about 0.3 GB
    python3 pipeline/cover_fine/count.py WORK check     # sums to 0.1 degree and compares with facts/v1/cover.npz

The same method and the same helpers as pipeline/facts/cover.py; the overviews inside the files are not used.
WORK/count/NAME.npz holds one map tile of 3 x 3 degrees: n[180, 180, 12] uint16 (11 classes, then "not mapped").
A broken run goes on where it stopped. World grid: 10800 x 21600, row 0 north, column 0 at 180 W.
"""
import sys, os, re, time, ctypes, subprocess
from concurrent.futures import ProcessPoolExecutor, as_completed
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'facts'))
from cover import BUCKET, CODES, NAMES, tiles, fetch, corner
C = r'''
#include <stdint.h>
void count(const uint8_t *p, int w, int h, int y0, const uint8_t *code, uint16_t *hist) {
  for (int y = 0; y < h; y++) { uint16_t *row = hist + (y0 + y) / 200 * 180 * 12;
    for (int c = 0; c < 180; c++) { uint16_t *o = row + c * 12; const uint8_t *q = p + (long)y * w + c * 200; int left = 200;
      for (int k = 0; k < 11 && left; k++) { uint8_t n = 0, v = code[k]; for (int x = 0; x < 200; x++) n += q[x] == v; o[k] += n; left -= n; }
      o[11] += left; } } }
'''
def name_of(key): return re.search(r'_([NS]\d\d[EW]\d{3})_Map', key)[1]
def one(key, work):
    name = name_of(key); f = f'{work}/count/{name}.npz'
    if os.path.exists(f): return name
    from rasterio.io import MemoryFile
    lib = ctypes.CDLL(f'{work}/count.so'); ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    code = np.array(CODES, np.uint8); hist = np.zeros((180, 180, 12), np.uint16)
    with MemoryFile(fetch(BUCKET + key)) as m, m.open() as d:
        assert d.shape == (36000, 36000), d.shape
        for y in range(0, 36000, 1024):
            h = min(1024, 36000 - y); p = d.read(1, window=((y, y + h), (0, 36000))); lib.count(ptr(p), 36000, h, y, ptr(code), ptr(hist))
    assert (hist.sum(-1, dtype=int) == 40000).all()
    np.savez_compressed(f + '.tmp.npz', n=hist); os.replace(f + '.tmp.npz', f); return name
def world(work):
    """yields (row, column, counts) of every map tile"""
    for f in sorted(os.listdir(work + '/count')):
        if re.fullmatch(r'[NS]\d\d[EW]\d{3}\.npz', f):
            r, c = corner(f[:7]); yield r * 6, c * 6, np.load(f'{work}/count/{f}')['n']
def check(work):
    H = np.zeros((1800, 3600, 12), np.uint32); n = 0
    for r, c, a in world(work): H[r // 6:r // 6 + 30, c // 6:c // 6 + 30] = a.reshape(30, 6, 30, 6, 12).sum((1, 3), dtype=np.uint32); n += 1
    good = H[..., :11].sum(-1); s = np.round(H[..., :11] / np.maximum(good, 1)[..., None] * 250).astype(np.uint8); s[good == 0] = 255
    z = np.load(ROOT + '/facts/v1/cover.npz'); m = np.round(good / 1440000 * 250).astype(np.uint8)
    d = np.abs(s.transpose(2, 0, 1).astype(int) - z['share']); print(n, 'map tiles; cells with data', int((good > 0).sum()), '; share values that differ', int((d > 0).sum()), 'largest', d.max() / 250, '; mapped that differ', int((m != z['mapped']).sum()))
if __name__ == '__main__':
    work = sys.argv[1]
    if sys.argv[2:] == ['check']: check(work); sys.exit()
    os.makedirs(work + '/count', exist_ok=True); open(work + '/count.c', 'w').write(C)
    subprocess.check_call(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-o', work + '/count.so', work + '/count.c'])
    keys = [k for k in tiles()]; todo = [k for k in keys if not os.path.exists(f'{work}/count/{name_of(k)}.npz')]; print(len(keys), 'map tiles,', len(todo), 'to do', flush=True)
    import random; random.Random(1).shuffle(todo); t = time.time(); bad = []       # in random order, so that a part of the run already is a fair sample of the world
    with ProcessPoolExecutor(10) as e:
        q = {e.submit(one, k, work): k for k in todo}
        for i, r in enumerate(as_completed(q)):
            try: r.result()
            except Exception as x: bad.append(q[r]); print('failed', q[r], x, flush=True)
            if i % 50 == 0: print(i, round(time.time() - t), 's', flush=True)
    print('done; failed:', bad, flush=True)
