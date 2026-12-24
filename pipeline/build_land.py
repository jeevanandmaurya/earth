#!/usr/bin/env python3
"""Put measured heights at 15 arc seconds (460 m) into the packs, in place.

    python3 pipeline/build_land.py OLD_ASSETS GMTED.npy WORK web/assets

OLD_ASSETS  the assets as they were before this step (from git: they hold the coast, lakes and sea floor that build_rasters.py made)
GMTED.npy   GMTED2010 mean, 15 arc seconds, int16 33600 x 86400, north up from 84 N 180 W (rasterio reads the Esri grid mn15_grd),
            with its bad mountains mended by mend_gmted.py
WORK        a folder for big intermediate files (about 9 GB)

This patches packs that exist, because the raw files of build_rasters.py are not kept. Land comes from GMTED, the sea floor and the
outline of lakes from the old packs, lake levels are measured again. Tiles GMTED does not cover (Greenland, Antarctica) stay as they were.
"""
import sys, struct
import numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from multiprocessing import get_context
import land
from land import T, TX, TY, B, TB, K, DRY, compand, expand, quant
N = T * K; M = 24; FW, FH = 21600 * K, 10800 * K; TOP = 6 * 60 * K                      # fine samples per tile, working margin, grid, first row of GMTED
def log(*a): print(*a, flush=True)
def cells(a, f): h, w = a.shape; return f(a.reshape(h // 8, 8, w // 8, 8), (1, 3))

class Fuse:
    def __init__(s, old, gmted, work):
        s.G = np.load(gmted, mmap_mode='r'); s.tiles = land.read_packs(old); s.base = land.Base(old); s.work = work
        s.H = cv2.resize(expand(s.base.v), (21600, 10800), interpolation=cv2.INTER_LINEAR); s.L = cv2.resize(s.base.level, (10800, 5400), interpolation=cv2.INTER_NEAREST)
        def one(k):
            tx, ty = k; h = expand(s.base.up(tx, ty) + land.decode(s.tiles[k]['wave'])); s.H[ty * T:ty * T + T, tx * T:tx * T + T] = h[B:-B, B:-B]
            s.L[ty * 225:ty * 225 + 225, tx * 225:tx * 225 + 225] = land.parts(s.tiles[k]['rest'])[1][1:-1, 1:-1]
        with ThreadPoolExecutor(4) as e: list(e.map(one, s.tiles))
        s.cover = {k for k in s.tiles if s.covered(*k)}; log('tiles', len(s.tiles), 'with fine heights', len(s.cover)); s.lakes(); s.hollows()
    def covered(s, tx, ty):
        if (ty + 1) * 7.5 <= 6 or (ty + 1) * 7.5 > 150.1: return False
        h = s.H[ty * T:ty * T + T, tx * T:tx * T + T]; y = np.arange(ty * T, ty * T + T); ok = (y >= 360) & (y < 360 + 8400); g = np.zeros((T, T), np.int16); g[ok] = s.G[(y[ok] - 360) * K + 2][:, tx * N + 2:tx * N + N:K]
        inland = cv2.erode((h > 0).astype(np.uint8), np.ones((9, 9))) > 0; return not (inland.sum() > 50 and (g[inland] == 0).mean() > .3)
    def g(s, y0, y1, x0, x1):
        """GMTED on rows and columns of the fine grid; 0 outside its rows, round the date line"""
        out = np.zeros((y1 - y0, x1 - x0), np.int16); a, b = max(y0, TOP), min(y1, TOP + 33600)
        if a < b: xs = np.arange(x0, x1) % FW; r = s.G[a - TOP:b - TOP]; out[a - y0:b - y0] = r[:, x0:x1] if x0 >= 0 and x1 <= FW else np.concatenate([r[:, xs[:np.argmax(xs == 0)]], r[:, xs[np.argmax(xs == 0):]]], 1)
        return out
    def lakes(s):
        """every lake keeps its outline but gets the level GMTED shows for it"""
        L = s.L; y, x = np.nonzero((L != 0) & (L != DRY)); i = np.full(L.shape, -1, np.int32); i[y, x] = np.arange(len(y)); e = []
        for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
            yy, xx = y + dy, (x + dx) % 10800; ok = yy < 5400; j = np.where(ok, i[np.minimum(yy, 5399), xx], -1); q = (j >= 0) & (L[np.minimum(yy, 5399), xx] == L[y, x]); e.append((np.nonzero(q)[0], j[q]))
        a = np.concatenate([p[0] for p in e]); b = np.concatenate([p[1] for p in e]); n, lab = connected_components(coo_matrix((np.ones(len(a), np.int8), (a, b)), (len(y), len(y))), False)
        s.L0 = L.copy(); order = np.argsort(lab, kind='stable'); cut = np.searchsorted(lab[order], np.arange(n + 1)); moved = []
        for k in range(n):
            q = order[cut[k]:cut[k + 1]]; yy, xx = y[q], x[q]; lv = int(L[yy[0], xx[0]]); v = []
            for dy in (0, 1):
                for dx in (0, 1): Y, X = yy * 2 + dy, xx * 2 + dx; w = s.H[Y, X] < lv - 1.2; r = Y[w] * K + 2 - TOP; ok = (r >= 0) & (r < 33600); v.append(s.G[r[ok], X[w][ok] * K + 2])
            v = np.concatenate(v); v = v[v != 0] if abs(lv) > 20 else v
            if lv == -28: new = -28
            elif len(v) < 2: continue
            else: new = int(round(float(np.median(v))))
            if abs(new - lv) > 150: continue
            L[yy, xx] = new; moved.append(abs(new - lv))
        log('lakes', n, 'level moved by, median', np.median(moved), 'largest', max(moved))
    def hollows(s):
        """ground far under the sea that no sea reaches (Death Valley) must not fill with water: mark it dry"""
        lo = np.zeros(s.L.shape, np.int16); sea = np.zeros(s.L.shape, bool)
        for i in range(0, 5400, 225):
            g = s.g(i * 8, i * 8 + 1800, 0, FW); h = s.H[i * 2:i * 2 + 450]; lo[i:i + 225] = cells(g, np.min); sea[i:i + 225] = (h.reshape(225, 2, 10800, 2).min((1, 3)) < 0) & (s.L[i:i + 225] == 0)
        near = cv2.dilate(sea.astype(np.uint8), np.ones((3, 3))) > 0; low = ((lo < 6) & ~near & (s.L == 0)).astype(np.uint8); n, lab = cv2.connectedComponents(low); m = np.full(n, 99, np.int32); np.minimum.at(m, lab[low > 0], lo[low > 0]); deep = np.nonzero(m < -10)[0]; q = np.isin(lab, deep) & (low > 0)
        s.L[q] = DRY; log('dry hollows', len(deep), 'cells', int(q.sum()))
    def fine(s, tx, ty):
        """heights of one tile in metres with M fine samples around it"""
        y0, x0, n = ty * N - M, tx * N - M, N + 2 * M; G = s.g(y0, y0 + n, x0, x0 + n).astype(np.float32); c = M // K + 2
        yy = np.clip(np.arange(ty * T - c, ty * T + T + c), 0, 10799); xx = np.arange(tx * T - c, tx * T + T + c) % 21600; o = s.H[yy][:, xx]; q = o.shape[0]
        O = cv2.resize(o, (q * K, q * K), interpolation=cv2.INTER_LINEAR)[2 * K:-2 * K, 2 * K:-2 * K]; w = cv2.resize(o, (q * K, q * K), interpolation=cv2.INTER_NEAREST)[2 * K:-2 * K, 2 * K:-2 * K]
        ly = np.clip(np.arange(y0, y0 + n) // 8, 0, 5399); lx = np.arange(x0, x0 + n) % FW // 8; L = s.L[ly][:, lx]; L0 = s.L0[ly][:, lx]; out = G.copy()
        dist = lambda m: cv2.distanceTransform((~m).astype(np.uint8), cv2.DIST_L2, 3) if m.any() else np.full(m.shape, 99, np.float32)
        none = (G == 0) & (O > 60) & (cv2.erode((G == 0).astype(np.uint8), np.ones((9, 9))) > 0); out[none] = O[none]                        # holes in GMTED
        salt = L == 0; old = salt & (w < 0); sea = salt & (G == 0) & ~none & (dist(old) <= 12); land_ = salt & ~sea
        lake = (L != 0) & (L != DRY); was = lake & (w < L0 - 1.2); lv = L.astype(np.float32); d = dist(was); flat = lake & (((np.abs(G - lv) <= 1.6) & (d <= 12)) | (was & ((G <= lv + 3) | (G == 0))))
        wet = sea | flat; dw = dist(wet); dl = dist(~wet)
        rise = 1.5 * np.minimum(dw, 4)                                                                                                       # land always stands above its water
        out = np.where(land_, np.maximum(out, rise), out); out = np.where(lake & ~flat, np.maximum(out, lv + rise), out)
        out = np.where(sea, np.minimum(O, -np.minimum(1.5 + 1.5 * (dl - 1), 40)), out); out = np.where(flat, lv - np.where(was, np.clip(L0 - w, 1.5, 120), np.minimum(1.5 * dl, 6)), out)
        return out
def summits(h, f):
    """a 460 m mean cuts the top off: give local tops back what the ground around them says was lost"""
    top = h >= cv2.dilate(h, np.ones((5, 5))); ring = (cv2.blur(h, (3, 3)) * 9 - h) / 8; return np.where(top & (h > 5), h + f * (h - ring), h)

# ---------- coding ----------
def _w(t): return [round(1024 * v) for v in (t * (-.5 + t * (1 - .5 * t)), 1 + t * t * (1.5 * t - 2.5), t * (.5 + t * (2 - 1.5 * t)), t * t * (.5 * t - .5))]
CUBIC = np.array([_w(5 / 8), _w(7 / 8), _w(1 / 8), _w(3 / 8)], np.int64)                                                                       # weights of the 4 coarse samples around fine sample 0..3 of a minute; rows add up to 1024
def predict(v, y0, x0, n=TB):
    """fine samples y0.. x0.. (0 = first of the tile, -2 allowed) from the coarse samples of the tile, in half metres: whole numbers only"""
    def w(o): i = np.arange(o, o + n); m = i // K; f = i - m * K; return (m + B - (f < 2))[:, None] + np.arange(-1, 3), CUBIC[f]
    Y, wy = w(y0); X, wx = w(x0); Y = np.clip(Y, 0, TB - 1); X = np.clip(X, 0, TB - 1); V = v.astype(np.int64)
    r = sum(V[:, X[:, k]] * wx[:, k] for k in range(4)); r = sum(r[Y[:, k]] * wy[:, k, None] for k in range(4)); r = (r + (1 << 19)) >> 20; return np.sign(r) * ((r * r + 16) >> 5)
COARSE = 20                                                                                                       # step of the one-minute level where a fine level corrects it
def coarse(F, up):
    """the one-minute level: mean of 4 x 4, as a residual to the base grid, coded as before"""
    f = F[M - B * K:-(M - B * K), M - B * K:-(M - B * K)]; h = f.reshape(TB, K, TB, K).mean((1, 3)); r = compand(h) - up; w = land.encode(r, quant(COARSE)); return w, up + land.decode(w, TB, quant(COARSE))
def blocks(F, v, step):
    """16 blocks of 450 x 450 fine samples in half metres, each with a border of 2, and what the app will read. A block without land needs no bytes."""
    head = b''; body = b''; R = np.empty((N + 4, N + 4), np.int32); f = np.rint(F[M - 2:-(M - 2), M - 2:-(M - 2)] * 2).astype(np.int32)
    for j in range(K):
        for i in range(K):
            r = predict(v, j * T - 2, i * T - 2); a = f[j * T:j * T + TB, i * T:i * T + TB]; s = b''
            if (a > 0).any(): s = land.encode(np.clip(a - r, -32000, 32000), quant(step)); r = r + land.decode(s, TB, quant(step))
            y0, y1, x0, x1 = 0 if j == 0 else 2, TB if j == K - 1 else TB - 2, 0 if i == 0 else 2, TB if i == K - 1 else TB - 2; R[j * T + y0:j * T + y1, i * T + x0:i * T + x1] = r[y0:y1, x0:x1]
            head += struct.pack('<I', len(s) | (step // 4) << 24 if s else 0); body += s
    return head, body, R

# ---------- everything ----------
STEP = 320; CUT = .55                                                                                                                       # finest step in half metres; share of the drop to the ring that a 460 m mean cuts off a top (11,880 tops in GLO-90)
def tile(F, k):
    f = summits(F.fine(*k), CUT); w, v = coarse(f, F.base.up(*k)); head, body, R = blocks(f, v, STEP); F.seen[k[1] * N:k[1] * N + N, k[0] * N:k[0] * N + N] = R[2:-2, 2:-2]
    return w, struct.pack('<BBH', COARSE // 4, 0, 0) + head + body                                                                                    # no summits yet: build_tops.py adds them
def main(old, gmted, work, out):
    F = Fuse(old, gmted, work); keys = sorted(F.cover, key=lambda k: (k[0] * 7919 % 97, k))
    for n in ('H', 'L', 'L0'): np.save(f'{work}/{n}.npy', getattr(F, n))
    seen = np.lib.format.open_memmap(f'{work}/seen.npy', 'w+', np.int16, (FH, FW)); seen.flush()                                             # what the app will read, half metres; build_rivers.py lays the rivers on it
    with ProcessPoolExecutor(4, get_context('spawn'), _open, (old, gmted, work)) as e: done = dict(zip(keys, e.map(_job, keys, chunksize=4)))
    for k, (w, fine) in done.items(): F.tiles[k]['wave'] = w; F.tiles[k]['fine'] = fine
    for (tx, ty), t in F.tiles.items():                                                                                                     # the water level map, with a border of one cell
        kg, _, urban, lines = land.parts(t['rest']); y = np.clip(np.arange(ty * 225 - 1, ty * 225 + 226), 0, 5399); x = np.arange(tx * 225 - 1, tx * 225 + 226) % 10800; t['rest'] = land.join(kg, F.L[y][:, x], urban, lines)
    land.write_packs(out, F.tiles); log('heights MB', sum(len(t['wave']) + len(t['fine']) for t in F.tiles.values()) / 1e6)
def _open(old, gmted, work):
    global W; cv2.setNumThreads(1); W = Fuse.__new__(Fuse); W.G = np.load(gmted, mmap_mode='r'); W.base = land.Base(old); W.seen = np.load(f'{work}/seen.npy', mmap_mode='r+')
    for n in ('H', 'L', 'L0'): setattr(W, n, np.load(f'{work}/{n}.npy', mmap_mode='r'))
def _job(k): return tile(W, k)
if __name__ == '__main__': main(*sys.argv[1:])
