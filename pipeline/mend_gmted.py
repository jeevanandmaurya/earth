#!/usr/bin/env python3
"""Mend GMTED2010 where its radar gaps were filled with smooth guesses: up to 2 km wrong on the steepest mountains (Everest, Matterhorn, Annapurna).

    python3 -I pipeline/mend_gmted.py GMTED.npy PATCHES.npz [apply]

Looks at every one-degree square with 900 m of relief or more, fetches its Copernicus GLO-90 heights from the public AWS bucket into memory only,
and keeps their 15 arc second mean where the two differ by more than 40 m. `apply` writes the patches into GMTED.npy, in place, with soft edges.
Notice: produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS
by the European Union and ESA; all rights reserved.
"""
import sys, io, urllib.request, urllib.error
import numpy as np, tifffile, cv2
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
def glo(a, o):
    n = f"{'N' if a >= 0 else 'S'}{abs(a):02d}_00_{'E' if o >= 0 else 'W'}{abs(o):03d}_00"; k = f'Copernicus_DSM_COG_30_{n}_DEM'
    for i in range(4):
        try: b = urllib.request.urlopen(f'https://copernicus-dem-90m.s3.amazonaws.com/{k}/{k}.tif', timeout=60).read(); break
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except OSError: pass
    else: raise OSError(k)
    h = tifffile.imread(io.BytesIO(b)).astype(np.float32); f = h.shape[1] / 240                                      # fewer columns far north
    return cv2.resize(h, (240, 240), interpolation=cv2.INTER_AREA) if f != 5 else h.reshape(240, 5, 240, 5).mean((1, 3))
def part(a):
    G = np.load(a[0], mmap_mode='r'); cv2.setNumThreads(1)
    with ThreadPoolExecutor(6) as e: return [r for r in e.map(lambda k: one(G, k), a[1]) if r]
def one(G, k):
    c = glo(*k)
    if c is None: return None
    g = G[(83 - k[0]) * 240:(84 - k[0]) * 240, (k[1] + 180) * 240:(k[1] + 181) * 240].astype(np.float32); m = ((np.abs(c - g) > 40) & (c != 0)).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    if m.sum() < 8: return None
    w = np.minimum(cv2.blur(cv2.dilate(m, np.ones((5, 5), np.uint8)).astype(np.float32), (5, 5)), 1); return k, np.rint(c).astype(np.int16), np.rint(w * 255).astype(np.uint8), int(m.sum())
def main(path, out, apply=None):
    G = np.load(path, mmap_mode='r+' if apply else 'r')
    if apply:
        Z = np.load(out)
        for k, p, q in zip(Z['at'], Z['h'], Z['w']):
            y, x = (83 - k[0]) * 240, (k[1] + 180) * 240; g = G[y:y + 240, x:x + 240].astype(np.float32); G[y:y + 240, x:x + 240] = np.rint(g + (p - g) * q / 255).astype(np.int16)
        G.flush(); return
    todo = [(a, o) for a in range(-56, 84) for o in range(-180, 180) if np.ptp(G[(83 - a) * 240:(84 - a) * 240:3, (o + 180) * 240:(o + 181) * 240:3]) >= 900]; print(len(todo), 'squares', flush=True)
    with ProcessPoolExecutor(4) as e: # decoding keeps a core busy, waiting for the network does not
        R = []; n = 0
        for r in e.map(part, [(path, todo[i::120]) for i in range(120)]): R += r; n += 1; n % 20 or print(n, 'of 120', len(R), flush=True)
    np.savez_compressed(out, at=np.array([r[0] for r in R], np.int32), h=np.stack([r[1] for r in R]), w=np.stack([r[2] for r in R])); print(len(R), 'squares mended,', sum(r[3] for r in R), 'cells')
if __name__ == '__main__': main(*sys.argv[1:])
