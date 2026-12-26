#!/usr/bin/env python3
"""forest.npz: tree canopy by kind of forest, from Copernicus Global Land Cover 100 m, collection 3, epoch 2019 (CC BY 4.0).

    python3 pipeline/facts/forest.py WORK_DIR facts/v1

WORK_DIR holds ftype.tif and tree.tif (Zenodo record 3939050: Forest-Type-layer, Tree-CoverFraction-layer; 1.0 + 5.7 GB).
Every 100 m pixel gives its tree cover (0 to 100 %) to the kind the maker names for it, so the layers add up to the
tree canopy of the cell. 80 N to 60 S. v / 250 = share of the cell under canopy, 255 = no data.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ctypes, subprocess, numpy as np, rasterio
from concurrent.futures import ProcessPoolExecutor
from common import *
KINDS = ['unknown', 'evergreen_needle', 'evergreen_broad', 'deciduous_needle', 'deciduous_broad', 'mixed']     # source values 0 to 5
C = r'''
#include <stdint.h>
void add(const uint8_t *t, const uint8_t *k, int w, int h, const int32_t *row, const int32_t *col, int cw, uint32_t *s) {   /* s[rows][cw][7]: percent by kind, then pixels seen */
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { long i = (long)y * w + x; if (t[i] > 100) continue; uint32_t *o = s + ((long)row[y] * cw + col[x]) * 7; o[6]++; if (t[i]) o[k[i] < 6 ? k[i] : 0] += t[i]; } }
'''
NX, NY = 362880, 141120                           # 1008 pixels per degree: 100.8 to a cell, a pixel belongs where its middle lies
def strip(a):
    r0, work = a; lib = ctypes.CDLL(work + '/forest.so'); p = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    s = np.zeros((1400, W, 7), np.uint32); col = ((np.arange(NX) + .5) / 100.8).astype(np.int32); lo = int((r0 + .5) / 100.8)
    with rasterio.open(work + '/tree.tif') as t, rasterio.open(work + '/ftype.tif') as k:
        assert t.shape == k.shape == (NY, NX)
        for r in range(r0, min(r0 + 256 * 8, NY), 256):
            h = min(256, NY - r); w = ((r, r + h), (0, NX)); x = t.read(1, window=w)
            if (x > 100).all(): continue
            y = k.read(1, window=w); row = ((np.arange(r, r + h) + .5) / 100.8).astype(np.int32); lib.add(p(x), p(y), NX, h, p(row), p(col), W, p(s))
    return lo, s[lo:lo + 24].copy()
if __name__ == '__main__':
    work, dst = sys.argv[1:3]; open(work + '/forest.c', 'w').write(C); subprocess.check_call(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-o', work + '/forest.so', work + '/forest.c'])
    s = np.zeros((1424, W, 7), np.uint32); t0 = time.time()
    with ProcessPoolExecutor(4) as e:
        for lo, x in e.map(strip, [(r, work) for r in range(0, NY, 2048)]): s[lo:lo + len(x)] += x; print(lo, round(time.time() - t0), 's', flush=True)
    s = s[:1400]; ok = s[..., 6] > 0; f = np.where(ok[..., None], s[..., :6] / np.maximum(s[..., 6:], 1) / 100, np.nan); land = land_mask()
    np.save(work + '/forest_raw.npy', f.astype(np.float32)); v = np.full((6, H, W), 255, np.uint8)
    v[:, 100:1500] = np.where(ok[..., None], np.round(np.nan_to_num(f) * 250), 255).astype(np.uint8).transpose(2, 0, 1); v[:, ~land] = 255
    order = [1, 2, 3, 4, 5, 0]
    np.savez_compressed(dst + '/forest.npz', canopy=v[order], kinds=np.array([KINDS[i] for i in order]), scale=np.float32(1 / 250), nodata=np.uint8(255))
    print('forest.npz', os.path.getsize(dst + '/forest.npz') / 1e6, 'MB')
