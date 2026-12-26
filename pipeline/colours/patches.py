#!/usr/bin/env python3
"""Step 8: picture sheet of the measured colours, colours/v1/patches.png

    python3 pipeline/colours/patches.py        # 5 s, from definitions.csv
"""
from common import *
import pandas as pd, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
T = pd.read_csv(os.path.join(OUT, 'definitions.csv')); S = ['winter', 'spring', 'summer', 'autumn']; G = ['*'] + list(GROUP); K = list(COVER.values())
code = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
fig, ax = plt.subplots(2, 1, figsize=(15, 17), facecolor='white')
for a, gain in zip(ax, (1, 3)):
    for y, c in enumerate(K):
        for x, g in enumerate(G):
            t = T[(T.cover == c) & (T.climate_group == g)].set_index('season'); a.add_patch(Rectangle((x, y), .94, .78, fc='white', ec='#cccccc', lw=.6))
            for i, s in enumerate(S):
                if s in t.index: v = t.loc[s, ['r', 'g', 'b']].values.astype(float); a.add_patch(Rectangle((x + .235 * i, y), .235, .78, fc=code(np.clip(v * gain, 0, 1)), lw=0))
            if '*' in t.index and gain == 1: a.text(x + .47, y + .88, int(t.loc['*', 'points']), fontsize=6.5, ha='center', va='center', color='#555555')
    a.set_xlim(-.05, len(G)); a.set_ylim(len(K) + .05, -.1); a.set_yticks(np.arange(len(K)) + .39, K, fontsize=11); a.set_xticks(np.arange(len(G)) + .47, ['all'] + [g.replace('_', '\n') for g in GROUP], fontsize=9); a.xaxis.tick_top(); a.tick_params(length=0)
    [q.set_visible(False) for q in a.spines.values()]
    a.set_title('True colour: white paper would be pure white. Small number: points measured' if gain == 1 else 'The same, three times brighter, to see the tints (snow is burnt out)', fontsize=12, pad=12, loc='left')
fig.suptitle('Measured land colour, by cover (rows) and climate (columns); four strips per patch: local winter, spring, summer, autumn. Empty: fewer than 8 training points', fontsize=12, y=.995)
fig.tight_layout(); fig.savefig(os.path.join(OUT, 'patches.png'), dpi=90)
