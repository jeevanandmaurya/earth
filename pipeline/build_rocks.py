#!/usr/bin/env python3
"""Outlines with height for famous rocks that a 460 m grid cannot hold.

    python3 pipeline/build_rocks.py docs/features/land.yaml CACHE data/geosphere/named_rocks.yaml

Reads the rows of `named_shapes` that have `top_m` (summit above the sea) and draws their shape from 30 m heights
(fetched into CACHE): Copernicus GLO-30 or SRTM / 3DEP, as the row says.
A rock is a set of rings, from the foot inwards: height above the sea, then the distance from the middle in 24 directions (metres, from north, clockwise).
A 30 m model smears walls and cuts tops: the rings are pulled 25 m towards the half-height line, and heights are stretched so that the summit is the
surveyed one. Rocks thinner than the model can show (`plain`) are round pillars as wide as the table says.
Notice: produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS
by the European Union and ESA; all rights reserved.
"""
import sys, os, gzip, math, urllib.request, yaml
import numpy as np, tifffile
from scipy.ndimage import map_coordinates
D = 24; LEV = (.12, .3, .5, .7, .88, .96); C = {}
def dem(a, o, cache, kind):
    if (a, o, kind) in C: return C[a, o, kind]
    if kind == 'usgs': # Terrain Tiles on AWS, 1 arc second: SRTM, in the US 3DEP, both public domain
        n = f"{'N' if a >= 0 else 'S'}{abs(a):02d}{'E' if o >= 0 else 'W'}{abs(o):03d}"; f = f'{cache}/{n}.hgt.gz'
        if not os.path.exists(f): urllib.request.urlretrieve(f'https://s3.amazonaws.com/elevation-tiles-prod/skadi/{n[:3]}/{n}.hgt.gz', f)
        C[a, o, kind] = np.frombuffer(gzip.decompress(open(f, 'rb').read()), '>i2').reshape(3601, 3601).astype(np.float32); return C[a, o, kind]
    n = f"{'N' if a >= 0 else 'S'}{abs(a):02d}_00_{'E' if o >= 0 else 'W'}{abs(o):03d}_00"; k = f'Copernicus_DSM_COG_10_{n}_DEM'; f = f'{cache}/{k}.tif'
    if not os.path.exists(f): urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{k}/{k}.tif', f)
    C[a, o, kind] = tifffile.imread(f).astype(np.float32); return C[a, o, kind]
def heights(lat, lon, cache, kind):
    out = np.zeros(lat.shape)
    for a in np.unique(np.floor(lat)).astype(int):
        for o in np.unique(np.floor(lon)).astype(int):
            q = (np.floor(lat) == a) & (np.floor(lon) == o)
            if q.any(): h = dem(a, o, cache, kind); s, c = (1, 0) if kind == 'usgs' else (0, .5); out[q] = map_coordinates(h, [(a + 1 - lat[q]) * (h.shape[0] - s) - c, (lon[q] - o) * (h.shape[1] - s) - c], order=1, mode='nearest')
    return out
def polar(at, r, cache, kind):
    t = np.arange(D) * 2 * np.pi / D; R, A = np.meshgrid(r, t); return heights(at[0] + R * np.cos(A) / 111320, at[1] + R * np.sin(A) / (111320 * math.cos(math.radians(at[0]))), cache, kind)
def shape(v, cache):
    at, w, top = list(v['at']), v['w'], v['top_m']; foot = top - v['h']
    if v.get('plain'): r = [w * .56, w * .5, w * .45, w * .36, w * .2]; return at, [round(foot)] * D, [[round(foot + f * v['h']), *[round(x, 1)] * D] for f, x in zip((.03, .2, .75, .94, .99), r)], None
    c = math.cos(math.radians(at[0])); g = np.arange(-w, w + 1, 15.); X, Y = np.meshgrid(g, g); H = heights(at[0] + Y / 111320, at[1] + X / (111320 * c), cache, v['dem']); near = np.hypot(X, Y) < w * .6
    if v['h'] > 0: # the middle is the middle of the upper part, joined to the summit nearest the table's place
        peak = H[near].max(); from scipy.ndimage import label; lab, _ = label(H > foot + .72 * (peak - foot)); j = np.argmax(np.where(near, H, -1e9)); m = lab == lab.flat[j]; at = [at[0] + Y[m].mean() / 111320, at[1] + X[m].mean() / (111320 * c)]
    r = np.arange(0, w * 2.6 + 400, 10.); P = polar(at, r, cache, v['dem']); measured = float(H[near].max()); rings = []
    if v['h'] < 0: # a bowl: foot, rim, wall, floor
        floor = float(P[:, :8].min()); rim = np.array([r[np.argmax(p[:int(w * .8 / 10)])] for p in P]); crest = float(np.median(P.max(1))); foot = float(np.median([p[int((q * 1.7) // 10)] for p, q in zip(P, rim)])); return at, [round(float(p[int((q * 1.7) // 10)])) for p, q in zip(P, rim)], [[round(crest - (crest - foot) * .7), *np.rint(rim * 1.35).astype(int).tolist()], [round(top), *rim.astype(int).tolist()], [round(top + .55 * v['h']), *np.rint(rim * .68).astype(int).tolist()], [round(top + v['h']), *np.rint(rim * .3).astype(int).tolist()]], measured
    Q = np.stack([[r[np.argmax(p < foot + f * (measured - foot))] if (p < foot + f * (measured - foot)).any() else r[-1] for p in P] for f in LEV]); half = Q[2]; k = Q - half; Q = half + np.sign(k) * np.maximum(0, np.abs(k) - 25)
    Q = np.minimum(np.minimum.accumulate(np.maximum(Q, 6), 0), w * 2.2); Q[0] = np.maximum(Q[0], half + 12)
    ground = [round(min(float(np.median(p[int(q // 10) + 6:int(q // 10) + 26])), foot + .12 * v['h'])) for p, q in zip(P, Q[0])]
    return at, ground, [[round(foot + f * (top - foot)), *np.rint(q).astype(int).tolist()] for f, q in zip(LEV, Q)], measured
def main(table, cache, out):
    os.makedirs(cache, exist_ok=True); T = yaml.safe_load(open(table))['tables']['named_shapes']; s = '# Written by pipeline/build_rocks.py from `named_shapes` in docs/features/land.yaml: change it there.\n# top: summit above the sea; h: height above the ground around it; ground: height of that ground in 24 directions, clockwise from north;\n# rings: [height above the sea, distance from `at` in the same directions], metres, from the foot inwards.\n# Produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.\n'
    for k, v in T.items():
        if 'top_m' not in v: continue
        at, ground, rings, m = shape(v, cache); print(f"{k:18s} top {v['top_m']:5} model {m or 0:6.0f}  h {v['h']:5}  half-height radius {np.mean(rings[min(2, len(rings) - 1)][1:]):5.0f}  ground {min(ground)}..{max(ground)}")
        s += f"{k}: {{ at: [{at[0]:.5f}, {at[1]:.5f}], top: {v['top_m']}, h: {v['h']}, rock: {v['rock']}, ground: {ground},\n  rings: [{', '.join(str(r) for r in rings)}] }}\n"
    open(out, 'w').write(s)
if __name__ == '__main__': main(*sys.argv[1:])
