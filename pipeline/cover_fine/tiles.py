#!/usr/bin/env python3
"""Step 2: cut the counts into the app's tiles of 7.5 degrees with a rim of one cell: 452 x 452 x 11 shares, whole numbers that sum to 16384.

    python3 pipeline/cover_fine/tiles.py WORK          # 1 min, writes WORK/tiles/TX_TY.npy (about 2 GB, not for the repository)

Water here means: WorldCover water, or not mapped at all (open sea, Antarctica, land north of about 83 N).
"""
import sys, os
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from count import corner
from codec import whole, WATER
W = sys.argv[1] if len(sys.argv) > 1 else ''
def cell(tx, ty):
    """rows and columns of the world grid that a tile covers, rim included"""
    return np.clip(np.arange(-1, 451) + ty * 450, 0, 10799), (np.arange(-1, 451) + tx * 450) % 21600
def make(a):
    tx, ty = a; R, C = cell(tx, ty); N = np.zeros((452, 452, 12), np.uint16); N[..., 11] = 40000; seen = False
    for r in sorted({r // 180 * 180 for r in R}):
        for c in sorted({c // 180 * 180 for c in C}):
            la, lo = 90 - r // 60 - 3, c // 60 - 180; f = f"{W}/count/{'N' if la >= 0 else 'S'}{abs(la):02d}{'E' if lo >= 0 else 'W'}{abs(lo):03d}.npz"
            if not os.path.exists(f): continue
            i, j = np.flatnonzero(R // 180 * 180 == r), np.flatnonzero(C // 180 * 180 == c); N[np.ix_(i, j)] = np.load(f)['n'][np.ix_(R[i] - r, C[j] - c)]; seen = True
    N = N.astype(np.float32); N[..., WATER] += N[..., 11]
    if not seen or (N[1:451, 1:451, WATER] == 40000).all(): return None
    np.save(f'{W}/tiles/{tx}_{ty}.npy', whole(N[..., :11] / 40000)); return a
if __name__ == '__main__':
    os.makedirs(W + '/tiles', exist_ok=True); assert corner('N00E000') == (870, 1800)
    with ProcessPoolExecutor(4) as e: r = [x for x in e.map(make, [(x, y) for y in range(24) for x in range(48)], chunksize=8) if x]
    print(len(r), 'tiles with land')
