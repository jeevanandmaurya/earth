#!/usr/bin/env python3
"""The pushed files summed to 0.1 degree against facts/v1/cover.npz.    python3 pipeline/cover_fine/check_coarse.py      # 20 s"""
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from codec import *
def one(a):
    p = packed(*a); return a, None if p is None else p[1:451, 1:451].reshape(75, 6, 75, 6, K).mean((1, 3)) / ONE
if __name__ == '__main__':
    z = np.load(ROOT + '/facts/v1/cover.npz'); m = z['mapped'] / 250; s = z['share'].transpose(1, 2, 0) / 250. * m[..., None]; s[..., WATER] += 1 - m; o = np.zeros_like(s); o[..., WATER] = 1
    with ProcessPoolExecutor(4) as e:
        for (x, y), a in e.map(one, [(x, y) for y in range(24) for x in range(48)], chunksize=8):
            if a is not None: o[y * 75:y * 75 + 75, x * 75:x * 75 + 75] = a
    w = np.cos(np.radians(90 - (np.arange(1800) + .5) / 10))[:, None] * (1 - s[..., WATER]); d = np.abs(o - s); print('misplaced %.2f %% of the land' % ((d.sum(-1) * w).sum() / w.sum() * 50)); a = np.cos(np.radians(90 - (np.arange(1800) + .5) / 10))[:, None, None] * 123.64
    for k in range(K): v = d[..., k].ravel(); i = np.argsort(v); c = np.cumsum(w.ravel()[i]); print('%-12s mean %.2f %%  95 %% %.2f %%  world %.2f against %.2f million km2' % (NAMES[k], (d[..., k] * w).sum() / w.sum() * 100, v[i][np.searchsorted(c, .95 * c[-1])] * 100, (o[..., k:k + 1] * a).sum() / 1e6, (s[..., k:k + 1] * a).sum() / 1e6))
