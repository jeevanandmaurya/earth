"""Built-up land of the whole Earth, reduced to what build_places.py needs. Run this first; about 10 minutes on 4 cores.
usage: build_built.py RAW      reads RAW/ghsl/*.tif, writes RAW/built/ (never into the repository)

Source: GHSL R2023A (European Commission, Joint Research Centre), CC BY 4.0, 100 m, World Mollweide:
  GHS_BUILT_S E2020  built-up surface, m2 per cell of 100 x 100 m          2,057 MB
  GHS_BUILT_H E2018  average net building height (ANBH), m                 1,621 MB
  both from the bucket JRC runs itself: https://jrc-ghsl.s3.eu-central-1.amazonaws.com/ (paths in docs/DATA.md)

cells_*.npy  every cell with at least 2 % built: lat, lon (1e-5 degree), built m2 / 40, height in half metres
points.npy   one point per separate patch of buildings: lat, lon, built m2, cells. A patch is a group of cells with at least
             15 % built and gaps of no more than 100 m, holding at least 5,000 m2 of buildings. One larger than 1 km2 (villages grown
             together) gives a point for every peak of its density, 600 m or more apart.
grid_S.npy, grid_V.npy   sums on a grid of 32768 x 16384 cells over the globe (1.2 km at the equator): built m2, and built m2 x height"""
import sys, os, glob, numpy as np, rasterio
from multiprocessing import Pool
from rasterio.windows import Window
from scipy import ndimage as nd
RAW = sys.argv[1]; OUT = RAW + '/built'; R = 6378137.; S2 = 2 ** .5; N = 2048; M = 64   # window and its margin, cells
FS, FH = (glob.glob(f'{RAW}/ghsl/GHS_BUILT_{k}*_54009_100_*.tif')[0] for k in ('S_E2020', 'H_ANBH_E2018')); X0, Y0, W, H = -18041000, 9000000, 360820, 180000
def geo(r, c):
    """Mollweide cell -> degrees; NaN outside the globe"""
    with np.errstate(invalid='ignore', divide='ignore'):
        t = np.arcsin((Y0 - (r + .5) * 100) / (S2 * R)); la = np.degrees(np.arcsin((2 * t + np.sin(2 * t)) / np.pi)); lo = np.degrees(np.pi * (X0 + (c + .5) * 100) / (2 * S2 * R * np.cos(t)))
    return la, np.where(np.abs(lo) <= 180, lo, np.nan)
def full(d, bx, by):  # an empty block of the file is stored in a few hundred bytes: skip those without reading them
    return int(d.get_tag_item(f'BLOCK_SIZE_{bx}_{by}', 'TIFF', bidx=1) or 0) > 700
def window(q):
    r0, c0 = q; ds, dh = rasterio.open(FS), rasterio.open(FH); B = 512
    if not any(full(ds, x, y) for y in range(r0 // B, min((r0 + N - 1) // B + 1, (H + B - 1) // B)) for x in range(c0 // B, min((c0 + N - 1) // B + 1, (W + B - 1) // B))): return None
    ra, ca = max(0, r0 - M), max(0, c0 - M); w = Window(ca, ra, min(W, c0 + N + M) - ca, min(H, r0 + N + M) - ra)
    a = ds.read(1, window=w); a[a > 10000] = 0
    i, j = r0 - ra, c0 - ca; core = a[i:i + N, j:j + N]; r, c = np.nonzero(core)
    if not len(r): return None
    s = core[r, c].astype(np.int64); la, lo = geo(r + r0, c + c0); ok = np.isfinite(lo); r, c, s, la, lo = r[ok], c[ok], s[ok], la[ok], lo[ok]
    if not len(r): return None
    h = dh.read(1, window=Window(c0, r0, core.shape[1], core.shape[0]))[r, c]; h = np.where(np.isfinite(h) & (h > 0), np.minimum(h, 300), 0)
    g = np.minimum((90 - la) / 180 * 16384, 16383).astype(np.int64) * 32768 + np.minimum((lo + 180) / 360 * 32768, 32767).astype(np.int64)
    u, v = np.unique(g, return_inverse=True); sums = (u, np.bincount(v, s), np.bincount(v, s * h))
    k = s >= 200; cells = np.zeros(int(k.sum()), [('lat', '<i4'), ('lon', '<i4'), ('s', 'u1'), ('h', 'u1')]); cells['lat'] = np.round(la[k] * 1e5); cells['lon'] = np.round(lo[k] * 1e5); cells['s'] = np.minimum(s[k] // 40, 255); cells['h'] = np.minimum(np.round(h[k] * 2), 255)
    if len(cells): np.save(f'{OUT}/cells_{r0:06d}_{c0:06d}.npy', cells)
    # patches
    m = a >= 1500; pts = []
    if m.any():
        l, n = nd.label(nd.binary_dilation(m, np.ones((2, 2))), np.ones((3, 3))); l[~m] = 0; f = np.flatnonzero(l); lf = l.ravel()[f]; af = a.ravel()[f].astype(np.float64)
        cn = np.bincount(lf, minlength=n + 1); sz = np.bincount(lf, af, n + 1); sm = nd.gaussian_filter(a.astype(np.float32), 1.5); sf = sm.ravel()[f]
        o = np.lexsort((-sf, lf)); first = np.ones(len(o), bool); first[1:] = lf[o][1:] != lf[o][:-1]; keep = f[o[first]]; q = l.ravel()[keep]; keep = keep[(cn[q] <= 100) & (sz[q] >= 5000)]; at = [(keep, sz[l.ravel()[keep]], cn[l.ravel()[keep]])]
        big = f[cn[lf] > 100]
        if len(big): pk = big[sm.ravel()[big] == nd.maximum_filter(sm, 7).ravel()[big]]; at.append((pk, np.full(len(pk), -1.), cn[l.ravel()[pk]]))   # size unknown until the land is shared out
        for p, z, cc in at:
            pr, pc = np.divmod(p, a.shape[1]); ok = (pr >= i) & (pr < i + N) & (pc >= j) & (pc < j + N); la, lo = geo(pr[ok] + ra, pc[ok] + ca); pts.append(np.stack([la, lo, z[ok], cc[ok]], 1))
    return sums, np.concatenate(pts) if pts else np.zeros((0, 4))
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); [os.remove(f) for f in glob.glob(OUT + '/cells_*.npy')]
    S = np.zeros(16384 * 32768, np.float32); V = np.zeros_like(S); P = []; n = 0; jobs = [(r, c) for r in range(0, H, N) for c in range(0, W, N)]
    with Pool(4) as pool:
        for i, q in enumerate(pool.imap_unordered(window, jobs, 4)):
            if q: (u, s, v), p = q; S[u] += s; V[u] += v; P.append(p); n += 1
            if i % 2000 == 0: print(i, 'of', len(jobs), 'windows,', n, 'with buildings', flush=True)
    P = np.concatenate(P); P = P[np.isfinite(P).all(1)]; P = P[np.lexsort((P[:, 1], P[:, 0]))]; np.save(OUT + '/points.npy', P); np.save(OUT + '/grid_S.npy', S.reshape(16384, 32768)); np.save(OUT + '/grid_V.npy', V.reshape(16384, 32768))
    print(f'built-up land {S.sum() / 1e12:.3f} million km2, {(S > 0).sum():,} grid cells, {len(P):,} patches of buildings')
