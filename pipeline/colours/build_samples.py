#!/usr/bin/env python3
"""Step 4: from the Sentinel-2 windows to colours/v1/samples.csv.gz

    python3 pipeline/colours/build_samples.py        # 10 s

One line per point and month. r, g, b: linear sRGB reflectance by the matrix of fit_srgb.py, on every 10 m pixel, then averaged; sd_*: spread of the
100 pixels. Dropped, and counted in the log: snow on any class but snow (NDSI above 0.4 with green above 0.06, on wetland, mangrove and moss 0.1), and haze or thin cloud that the scene
classes missed: blue more than 0.03 and more than 60 % above the point's own lower third of months while the 1.6 um band does not explain it.
"""
from common import *
import glob, gzip, json, sys
def load():
    fs = sorted(f for f in glob.glob(os.path.join(WORK, 's2', '*.npz')) if '.tmp.' not in f); D = [np.load(f) for f in fs]
    g = lambda k: np.concatenate([d[k] for d in D]); return {k: g(k) for k in ('point', 'date', 'scene', 'baseline', 'sun', 'cloud1km', 'win', 'stat')}
def readings():
    P = dict(np.load(os.path.join(WORK, 'points.npz'))); s = load(); M = np.array(json.load(open(os.path.join(OUT, 'bands_to_srgb.json')))['sentinel2']['matrix'])
    w = s['win'].reshape(len(s['win']), 5, 100) / 10000.; s['band'] = w.mean(2); rgb = np.einsum('ij,njk->nik', M, w[:, :3]); s['rgb'], s['sd'] = rgb.mean(2), rgb.std(2)
    s['cover'] = P['cover'][s['point']]; B = s['band']; nd = (B[:, 1] - B[:, 4]) / np.maximum(B[:, 1] + B[:, 4], 1e-3); s['snowy'] = (nd > .4) & (B[:, 1] > np.where(s['cover'] >= 90, .1, .06)) & (s['cover'] != 70)   # wet ground is dark at 1.6 um too
    order = np.argsort(s['point'], kind='stable'); u, a = np.unique(s['point'][order], return_index=True); s['hazy'] = np.zeros(len(B), bool); s['bad'] = (B[:, :3] < -.01).any(1) | (B > 1.6).any(1)
    for i, k in enumerate(np.split(order, a[1:])):
        if s['cover'][k[0]] == 70: continue
        q = k[~s['snowy'][k]]
        if len(q) < 3: continue
        lo = np.percentile(B[q, 0], 33); x = B[q, 0] - lo; sw = B[q, 4] - np.percentile(B[q, 4], 33)
        s['hazy'][q] = (x > .03) & (B[q, 0] > 1.6 * lo) & (sw < 1.5 * x)     # soil laid bare brightens 1.6 um more than blue, haze less
    return P, s
if __name__ == '__main__':
    P, s = readings(); ok = ~(s['snowy'] | s['hazy'] | s['bad']); u, n = np.unique(s['point'][ok], return_counts=True); nm = np.zeros(len(P['lat']), int); nm[u] = n
    log('readings', len(ok), 'snow', s['snowy'].sum(), 'haze', s['hazy'].sum(), 'out of range', s['bad'].sum(), '| points', len(u), 'with 4+ months', (n >= 4).sum())
    o = np.lexsort((s['date'], s['point'])); R = []
    for i in o[ok[o]]:
        p = s['point'][i]; R.append([f"p{p:05d}", f"{P['lat'][p]:.5f}", f"{P['lon'][p]:.5f}", s['date'][i][:7], COVER[s['cover'][i]], f"{P['purity'][p]:.3f}", KG[P['kg'][p] - 1], 'test' if P['test'][p] else 'train', nm[p],
            *(f'{x:.4f}' for x in (*s['band'][i], *s['rgb'][i], *s['sd'][i])), 100, f"{s['sun'][i]:.1f}", s['baseline'][i]])
    with open(os.path.join(OUT, 'samples.csv.gz'), 'wb') as f:
        f.write(gzip.compress(('id,lat,lon,month,cover,purity,climate,part,months,B02,B03,B04,B08,B11,r,g,b,sd_r,sd_g,sd_b,clear,sun,baseline\n' + '\n'.join(','.join(map(str, r)) for r in R) + '\n').encode(), 9, mtime=0))
    log('rows', len(R), 'MB', os.path.getsize(os.path.join(OUT, 'samples.csv.gz')) / 1e6)
    for c, name in COVER.items():
        z = ok & (s['cover'] == c); q = np.unique(s['point'][z]); log(f"{name:9s} points {len(q):5d} of {(P['cover'] == c).sum():5d}, 4+ months {(nm[q] >= 4).sum():5d}, test {P['test'][q].mean():.2f}, mean r g b {s['rgb'][z].mean(0).round(4)}")
