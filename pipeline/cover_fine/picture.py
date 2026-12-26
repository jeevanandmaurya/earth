#!/usr/bin/env python3
"""Step 6: the overview picture, from the pushed files.    python3 pipeline/cover_fine/picture.py WORK      # 1 min -> cover_fine/overview.png

Above: the world, each class in its own drawing colour, mixed by its share. Below: areas of the examiner of 1.5 degrees, as 0.1 degree cells (what we
had), packed, exact, and their true colour in July (MODIS, made brighter to be seen).
"""
import sys, os
import numpy as np, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Patch
from concurrent.futures import ProcessPoolExecutor
from codec import *
W = sys.argv[1]; DRAW = np.array([[24, 98, 52], [176, 141, 66], [160, 200, 96], [240, 190, 70], [214, 48, 49], [222, 205, 180], [250, 250, 255], [60, 120, 180], [70, 170, 170], [0, 140, 130], [170, 150, 190]]) / 255
def small(a):
    p = packed(*a); return a, None if p is None else (p[1:451, 1:451] @ DRAW / ONE).reshape(90, 5, 90, 5, 3).mean((1, 3))
if __name__ == '__main__':
    img = np.zeros((24 * 90, 48 * 90, 3)) + DRAW[WATER]
    with ProcessPoolExecutor(4) as e:
        for (x, y), a in e.map(small, [(x, y) for y in range(24) for x in range(48)], chunksize=16):
            if a is not None: img[y * 90:y * 90 + 90, x * 90:x * 90 + 90] = a
    z = np.load(ROOT + '/cover_fine/v1/examiner.npz'); pick = [12, 17, 19, 27, 32]; plt.rcParams.update({'font.size': 11, 'font.family': 'DejaVu Sans'})
    fig = plt.figure(figsize=(15, 26)); g = fig.add_gridspec(1 + len(pick), 4, height_ratios=[2.05] + [1] * len(pick), hspace=.12, wspace=.04, left=.02, right=.98, top=.975, bottom=.01); ax = fig.add_subplot(g[0, :]); ax.imshow(img[60:1830], extent=(-180, 180, -62.5, 85), interpolation='antialiased'); ax.axis('off'); ax.set_title('Land cover at 1/60 degree, read back from the packed files', loc='left', fontsize=15)
    ax.legend(handles=[Patch(facecolor=DRAW[k], edgecolor='#888', label=NAMES[k].replace('_', ' ')) for k in range(K)], loc='lower left', ncol=2, frameon=True, fontsize=11)
    for r, i in enumerate(pick):
        la, lo = z['north'][i], z['west'][i]; r0, c0 = round((90 - la) * 60), round((lo + 180) * 60); P, X = np.zeros((90, 90, K)), np.zeros((90, 90, K))
        for ty in {r0 // 450, (r0 + 89) // 450}:
            for tx in {c0 // 450, (c0 + 89) // 450}:
                a, b = max(r0, ty * 450), min(r0 + 90, ty * 450 + 450); c, d = max(c0, tx * 450), min(c0 + 90, tx * 450 + 450); s = np.s_[a - ty * 450 + 1:b - ty * 450 + 1, c - tx * 450 + 1:d - tx * 450 + 1]; t = np.s_[a - r0:b - r0, c - c0:d - c0]; P[t] = packed(tx, ty)[s] / ONE; X[t] = np.load(f'{W}/tiles/{tx}_{ty}.npy')[s] / ONE
        q = z['rgb'][i, 2].astype(float); q[q == 65535] = 0; q /= 5000; q = np.clip(q * .5 / np.percentile(q, 97), 0, 1); q = np.where(q <= .0031308, q * 12.92, 1.055 * q ** (1 / 2.4) - .055); low = X.reshape(15, 6, 15, 6, K).mean((1, 3)).repeat(6, 0).repeat(6, 1)
        for c, (n, a) in enumerate((('0.1 degree cells', low @ DRAW), ('packed', P @ DRAW), ('exact', X @ DRAW), ('true colour, July, brightened', q))):
            ax = fig.add_subplot(g[1 + r, c]); ax.imshow(np.clip(a, 0, 1), interpolation='nearest', aspect=1 / np.cos(np.radians(la - .75)) if False else 1); ax.axis('off'); ax.set_title(n if r == 0 or c else '', fontsize=11, loc='left')
            if c == 0: ax.text(.02, .03, f"{abs(la):g} {'N' if la > 0 else 'S'}, {abs(lo):g} {'E' if lo > 0 else 'W'}, {z['group'][i].replace('_', ' ')}", transform=ax.transAxes, fontsize=11, bbox=dict(facecolor='white', edgecolor='none', alpha=.85, pad=2))
    fig.savefig(ROOT + '/cover_fine/overview.png', dpi=90); from PIL import Image; im = Image.open(ROOT + '/cover_fine/overview.png').convert('RGB').quantize(256, method=Image.Quantize.MEDIANCUT); im.save(ROOT + '/cover_fine/overview.png', optimize=True); print(im.size, os.path.getsize(ROOT + '/cover_fine/overview.png') / 1e6, 'MB')
