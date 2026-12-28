"""World statistics: world.bin, how many people live anywhere, how high the houses are, how much of them is workplaces and how old they are.
usage: python pipeline/world_stats.py RAW web/assets/world.bin [lambda]      (RAW: a folder for 0.8 GB of downloads and 22 GB of steps in between; needs numpy and rasterio, 16 GB of memory)
Source: Global Human Settlement Layer, European Commission, Joint Research Centre, CC BY 4.0: R2023A for 2020 (people, built surface, built volume), R2022A (land), R2025A (age).

The world is a grid of 32768 x 16384 cells (1.2 km at the equator), and ten more grids, each half as fine as the one before; the last, from 1250 km to 156 km, are one stream that is read at
once. Each of five maps (land, people, height, work, decade) says for each of its cells whether its four quarters are stored too. That is only so where it is worth its bits: the error that a cell
leaves, times the people it concerns, against the bits its quarters cost. Quarters that are not stored are read off smoothly from the cells around. Tiles are 512 x 512 of the finest cells.
Every choice is a yes or no with a chance that depends on what is known already (neighbours, parent, the other maps); all of that is worked out in whole numbers, the same here and in web/src/world.js."""
import sys, os, struct, gzip, time, urllib.request, numpy as np
from multiprocessing import Pool
W, H, TOP, MID, TS = 32768, 16384, 10, 7, 512; TB = TS >> MID; R = 6371.0072; NAMES = ['land', 'people', 'height', 'work', 'decade']; STEP = 1.12
SHARE = np.array([0, .02, .08, .2, .35, .5, .65, .8, .92, 1.]); EDGE = np.r_[.004, (SHARE[1:8] + SHARE[2:9]) / 2, .99]   # land: ten classes, finer near none and all
BUCKET = 'https://jrc-ghsl.s3.eu-central-1.amazonaws.com/'; ONE = '_54009_1000_V1_0.tif'
FILES = {k: f'{p}/54009/1000m/{y}/{n}' for k, p, y, n in (('pop', 'ghs-pop/r2023a', 2020, 'GHS_POP_E2020_GLOBE_R2023A'), ('s', 'ghs-built-s/r2023a', 2020, 'GHS_BUILT_S_E2020_GLOBE_R2023A'), ('v', 'ghs-built-v/r2023a', 2020, 'GHS_BUILT_V_E2020_GLOBE_R2023A'),
    ('vn', 'ghs-built-v-nres/r2023a', 2020, 'GHS_BUILT_V_NRES_E2020_GLOBE_R2023A'), ('land', 'ghs-land/r2022a', 2018, 'GHS_LAND_E2018_GLOBE_R2022A'), ('age', 'ghs-age/r2025a', 1980102020, 'GHS_AGE_1980102020_GLOBE_R2025A'))}
CHECK = False; LIMIT = 1050000; SUMS = ['pop', 'land', 's', 'v', 'vn', 'a1', 'a2', 'a3', 'a4', 'a5', 'area']; RAW = ''
npy = lambda n: np.load(f'{RAW}/{n}.npy', mmap_mode='r')

# ---- 1. from the equal-area grid of the source to latitude and longitude: every 1 km cell is cut into 4 x 4 points, so no person is lost
def fetch(k): f = f'{RAW}/{k}.tif'; os.path.exists(f) or (urllib.request.urlretrieve(BUCKET + FILES[k] + ONE, f + '.part'), os.rename(f + '.part', f))
def unpack(k):
    import rasterio
    from rasterio.windows import Window
    with rasterio.open(f'{RAW}/{k}.tif') as d:
        o = np.lib.format.open_memmap(f'{RAW}/raw_{k}.npy', 'w+', np.uint8 if k == 'age' else np.float32, d.shape)
        for y in range(0, d.height, 1024): a = d.read(1, window=Window(0, y, d.width, min(1024, d.height - y))); o[y:y + len(a)] = np.where((a == d.nodata) | (a < 0), 0, a)
def regrid(b):  # 128 rows of the new grid
    K, SR, SC, E, X0, Y0 = 4, 18000, 36082, 6378137., -18041000., 9000000.; src = {k: npy('raw_' + k) for k in FILES}; y = Y0 - (np.arange(SR * K) + .5) * 1000 / K; t = np.arcsin(np.clip(y / (E * 2 ** .5), -1, 1))
    lat = np.degrees(np.arcsin(np.clip((2 * t + np.sin(2 * t)) / np.pi, -1, 1))); cos = np.cos(t); row = np.clip(np.floor((90 - lat) / 180 * H), 0, H - 1).astype(int); xs = X0 + (np.arange(SC * K) + .5) * 1000 / K
    r0 = b * 128; rows = np.nonzero((row >= r0) & (row < r0 + 128))[0]; out = np.zeros((10, 128 * W)); num = np.zeros(128 * W); keys = ['pop', 'land', 's', 'v', 'vn']
    for sr in np.unique(rows // K):
        v = [np.asarray(src[k][sr], np.float64) for k in keys]; age = np.asarray(src['age'][sr]); act = np.nonzero((v[0] > 0) | (v[1] > 0) | (v[2] > 0))[0]; sub = (act[:, None] * K + np.arange(K)).ravel(); ws = [np.repeat(a[act], K) / K / K for a in v]; ai = np.repeat(age[act], K)
        for j in range(sr * K, sr * K + K):
            if not r0 <= row[j] < r0 + 128: continue
            lon = xs * 180 / (2 * 2 ** .5 * E * cos[j]); ok = np.abs(lon) < 180; col = np.floor((lon + 180) / 360 * W).astype(np.int64); at = np.s_[(row[j] - r0) * W:(row[j] - r0 + 1) * W]; num[at] += np.bincount(col[ok], minlength=W)
            if not len(act): continue
            c = np.clip(col[sub], 0, W - 1)
            for q in range(5): out[q, at] += np.bincount(c, ws[q], W)
            for a in range(1, 6): out[4 + a, at] += np.bincount(c, ws[2] * (ai == a), W)
    share = np.where(num > 0, out[1] / np.maximum(num, 1) * K * K / 1e6, 0); k = np.nonzero((out[0] > 0) | (out[2] > 0))[0]; out[1] = share; np.savez(f'{RAW}/band{b}.npz', i=k + r0 * W, v=out[:, k].astype(np.float32)); return b, np.round(np.clip(share, 0, 1) * 200).astype(np.uint8).reshape(128, W)

# ---- 2. sums over the cells of every grid, in the order of the tree (the four quarters of a cell follow each other)
def spread(v): v = v.astype(np.uint32); v = (v | v << 8) & 0x00ff00ff; v = (v | v << 4) & 0x0f0f0f0f; v = (v | v << 2) & 0x33333333; return (v | v << 1) & 0x55555555
def squeeze(v): v = v.astype(np.uint32) & 0x55555555; v = (v | v >> 1) & 0x33333333; v = (v | v >> 2) & 0x0f0f0f0f; v = (v | v >> 4) & 0x00ff00ff; return ((v | v >> 8) & 0xffff).astype(np.int64)
def area(l, y): f = np.pi / (H >> l); return (R * R * 2 * np.pi / (W >> l) * (np.cos(y * f) - np.cos((y + 1) * f))).astype(np.float32)          # km2 of a cell in row y
def pyramid():
    Z = [np.load(f'{RAW}/band{b}.npz') for b in range(128)]; i = np.concatenate([z['i'] for z in Z]); v = np.concatenate([z['v'] for z in Z], 1); y, x = i // W, i % W; m = (spread(y) << 1) | spread(x); o = np.argsort(m); m = m[o]; v = v[:, o]
    A = area(0, y[o]); v[1] = np.maximum(np.maximum(v[1], v[2] / 1e6 / A), 1 / 16) * A; v = np.concatenate([v, A[None]])  # km2 of land; never less than the ground under roofs
    L = npy('landshare0')
    for l in range(TOP + 1):
        if l:
            k = m >> 2; st = np.nonzero(np.r_[True, k[1:] != k[:-1]])[0]; m = k[st]; v = np.stack([np.add.reduceat(a.astype(np.float64), st) for a in v]).astype(np.float32); np.save(f'{RAW}/start{l}.npy', st)
            L = (L[::2, ::2].astype(np.float32) + L[1::2, ::2] + L[::2, 1::2] + L[1::2, 1::2]) / 4; np.save(f'{RAW}/landshare{l}.npy', L)
        y, x = squeeze(m >> 1), squeeze(m); u = v.copy(); u[10] = area(l, y); u[1] = np.maximum(v[1], L[y, x] / 200. * u[10])                    # all the land, also where nobody lives
        np.save(f'{RAW}/m{l}.npy', m); np.save(f'{RAW}/v{l}.npy', u); print('grid', l, len(m), 'cells,', round(v[0].sum(dtype=float) / 1e9, 4), 'billion people', flush=True)
def classes():  # the values as they are stored: 0 = nobody (fewer than 0.7 per km2) or no buildings, then steps of 12 %: from 1 person per km2, from 2.5 m of height
    q = lambda d, lo, top: np.clip(np.round(np.log(np.maximum(d, lo)) / np.log(STEP)) + 1, 1, top).astype(np.uint8)
    for l in range(TOP + 1):
        m = npy(f'm{l}'); f = dict(zip(SUMS, npy(f'v{l}'))); at = squeeze(m >> 1), squeeze(m); d = f['pop'] / f['land']; g = f['s'] > 0; c = np.cumsum([f[f'a{i}'] for i in range(1, 6)], 0)
        val = dict(people=np.where(d < .7, 0, q(d, 1, 127)), height=np.where(g, q(f['v'] / np.maximum(f['s'], 1e-9) / 2.5, 1, 31), 0), work=np.where(g, np.clip(np.round(f['vn'] / np.maximum(f['v'], 1e-9) * 15), 0, 15), 0), decade=np.where(g, (c < c[-1] * .5).sum(0), 0))
        for n, a in val.items(): o = np.lib.format.open_memmap(f'{RAW}/{n}{l}.npy', 'w+', np.uint8, (H >> l, W >> l)); o[at] = a
        L = npy(f'landshare{l}'); o = np.lib.format.open_memmap(f'{RAW}/land{l}.npy', 'w+', np.uint8, (H >> l, W >> l)); 
        for y in range(0, H >> l, 1024): o[y:y + 1024] = np.digitize(L[y:y + 1024] / 200, EDGE)

# ---- 3. where are the quarters worth their bits?
WEIGHT = dict(people=1., height=5., work=9., decade=.15, land=.5)
def split(lam, cost):
    F = dict(zip(SUMS, npy('v0'))); m0 = npy('m0'); m2 = npy('m2'); V2 = dict(zip(SUMS, npy('v2'))); town = np.maximum(V2['pop'] / V2['land'], V2['v'] / 323 / V2['area'])   # people per km2 (or as much building as that many people have), over 5 km: villages are known from places.bin, so towns come first
    tw = np.clip((town / 2000) ** 1.5, .02, 4)[np.searchsorted(m2, m0 >> 4)]; wp = F['pop'] * tw; wv = F['v'] / 323 * tw; at0 = squeeze(m0 >> 1), squeeze(m0); st = [None] + [npy(f'start{l}') for l in range(1, TOP + 1)]
    ln = np.log(STEP); X = dict(people=(wp, np.log(F['pop'] / F['land'] + 30), lambda q: np.log(np.where(q > 0, STEP ** (q - 1.), 0) + 30)), height=(wv, np.log(np.maximum(F['v'] / np.maximum(F['s'], 1e-9), 2.5) / 2.5), lambda q: ln * (np.maximum(q, 1.) - 1)),
        work=(wv, F['vn'] / np.maximum(F['v'], 1e-9), lambda q: q / 15.), decade=(wv, np.asarray(npy('decade0')[at0], np.float32), lambda q: q * 1.))
    for n, (w, x, val) in X.items():
        s = [np.asarray(w, np.float64) * WEIGHT[n]]; s += [s[0] * x, s[0] * x * x]; keep = [None] * (TOP + 1); J = None; line = []
        for l in range(TOP + 1):
            if l: s = [np.add.reduceat(a, st[l]) for a in s]
            m = npy(f'm{l}'); q = val(npy(f'{n}{l}')[squeeze(m >> 1), squeeze(m)].astype(np.float64)); leaf = np.maximum(s[2] - 2 * q * s[1] + q * q * s[0], 0)
            if not l: J = leaf; continue
            kids = np.add.reduceat(J, st[l]) + lam * cost[n][l]; keep[l] = kids < leaf
            if l > 8 or (l > 5 and n == 'people'): keep[l][:] = True          # a coarse grid everywhere
            J = np.where(keep[l], kids, leaf)
        live = np.ones(len(npy(f'm{TOP}')), bool)
        for l in range(TOP, 0, -1):
            m = npy(f'm{l}'); at = squeeze(m >> 1), squeeze(m); base = npy(f'{n if n in ("people", "height") else "height"}{l}')[at] > 0; sp = keep[l] & live & base; line.append(int(sp.sum())); o = np.lib.format.open_memmap(f'{RAW}/split_{n}{l}.npy', 'w+', np.uint8, (H >> l, W >> l)); o[at] = sp
            live = np.repeat(sp, np.diff(np.r_[st[l], len(npy(f'm{l - 1}'))]))
        print('  split', n, line, flush=True)
    # the coast matters only where people live
    m = npy('m3'); y, x = squeeze(m >> 1), squeeze(m); f = dict(zip(SUMS, npy('v3'))); c = npy('landshare3')[y, x] / 200; j = (c > EDGE[0]) & (c < EDGE[-1]); y, x = y[j], x[j]; d = (f['pop'] / f['land'])[j]
    o = np.array([[(i >> 5 & 1) * 4 + (i >> 3 & 1) * 2 + (i >> 1 & 1), (i >> 4 & 1) * 4 + (i >> 2 & 1) * 2 + (i & 1)] for i in range(64)]); sh = npy('landshare0')[y[:, None] * 8 + o[:, 0], x[:, None] * 8 + o[:, 1]] / 200.
    w = (d * np.minimum(1, d / 1500) * WEIGHT['land'] * np.cos(np.radians(90 - (y + .5) * 180 / 2048)) * 1.4926)[:, None] * np.ones(64); s = [w, w * sh, w * sh * sh]; keep = [None] * 4
    for l in range(4):
        g = [a.reshape(len(y), 64 >> 2 * l, -1).sum(2) for a in s]; p = o[::4 ** l] >> l; q = npy(f'land{l}')[y[:, None] * (8 >> l) + p[:, 0], x[:, None] * (8 >> l) + p[:, 1]]; v = SHARE[q]; leaf = np.maximum(g[2] - 2 * v * g[1] + v * v * g[0], 0)
        if not l: J = leaf; continue
        kids = J.reshape(len(y), 64 >> 2 * l, 4).sum(2) + lam * cost['land'][l]; keep[l] = (kids < leaf) & (q > 0) & (q < 9); J = np.where(keep[l], kids, leaf)
    live = np.ones((len(y), 1), bool); line = []; new = lambda l: np.lib.format.open_memmap(f'{RAW}/split_land{l}.npy', 'w+', np.uint8, (H >> l, W >> l))
    for l in (3, 2, 1): keep[l] &= np.repeat(live, (64 >> 2 * l) // live.shape[1], 1); live = keep[l]; i, q = np.nonzero(live); p = o[::4 ** l] >> l; new(l)[y[i] * (8 >> l) + p[q, 0], x[i] * (8 >> l) + p[q, 1]] = 1; line.append(len(i))
    for l in range(4, TOP + 1):
        a = new(l); b = npy(f'split_land{l - 1}'); b = b[::2, ::2] | b[1::2, ::2] | b[::2, 1::2] | b[1::2, 1::2]; q = npy(f'land{l}')
        if l > 5: b = b | ((q > 0) & (q < 9)) if l > 6 else b | ((q > 0) & (q < 9) & (npy(f'people{l}') > 0))
        b = b & (q > 0) & (q < 9)
        a[:] = b; line.insert(0, int(b.sum()))
    print('  split land', line, flush=True)
    for l in range(TOP - 1, 0, -1):                                                  # quarters only of cells that are there themselves
        up = npy(f'split_land{l + 1}'); a = np.load(f'{RAW}/split_land{l}.npy', mmap_mode='r+')
        for y in range(0, H >> l, 1024): a[y:y + 1024] &= np.repeat(np.repeat(up[y >> 1:(y + 1024) >> 1], 2, 0), 2, 1)[:len(a[y:y + 1024])]

# ---- 4. the model of the coder. A map in work is held in 1/16 of a step, with a rim of one cell. Changing anything here means changing web/src/world.js
NB = [(0, -1), (-1, 0), (-1, -1), (-1, 1), (0, 1), (1, 0), (1, -1), (1, 1)]            # W N NW NE E S SW SE
LIN = [64.]
for i in range(130 * 16): LIN.append(LIN[-1] * 1.0071082974742656)                      # 1.12 ^ (1 / 16)
LIN = np.floor(np.array(LIN) + .5).astype(np.int64); LIN[0] = 0
FLAG, ZERO, REST, TREE = 0, 6400, 8704, 10264; NCTX = 13120; NF = [0, 10, 11, 12, 0]; NW = 15                       # where the chances of each kind of question begin
def quarters(p, n):  # the four quarters as expected from the parents; neighbours without people do not count
    P = p[:, 1:-1, 1:-1]
    if n in (0, 4): return np.repeat(np.repeat(P, 2, 1), 2, 2)
    f = lambda a: np.where(a > 0, a, P); N, S, E, V = f(p[:, :-2, 1:-1]), f(p[:, 2:, 1:-1]), f(p[:, 1:-1, 2:]), f(p[:, 1:-1, :-2]); o = np.empty((len(p), 2 * P.shape[1], 2 * P.shape[2]), np.int32)
    for dy, v, c in ((0, N, (p[:, :-2, :-2], p[:, :-2, 2:])), (1, S, (p[:, 2:, :-2], p[:, 2:, 2:]))):
        for dx, h in ((0, V), (1, E)): o[:, dy::2, dx::2] = (9 * P + 3 * v + 3 * h + f(c[dx]) + 8) >> 4
    return np.where(np.repeat(np.repeat(P, 2, 1), 2, 2) > 0, o, 0) if n < 3 else o
def rim(a, n, l, tiles, G):  # around the world: itself; around a tile: the 156 km grid
    if tiles is None: a[:, 1:-1, 0] = a[:, 1:-1, -2]; a[:, 1:-1, -1] = a[:, 1:-1, 1]; a[:, 0] = a[:, 1]; a[:, -1] = a[:, -2]; return a
    k = TS >> l; s = MID - l; p = np.arange(-1, k + 1) >> s; far = k >> s; ty, tx = tiles[:, 0] * TB, tiles[:, 1] * TB; g = lambda y, x: G[n][np.clip(ty[:, None] + y, 0, (H >> MID) - 1), (tx[:, None] + x) & (W >> MID) - 1]
    a[:, 0] = g(-1, p); a[:, -1] = g(far, p); a[:, :, 0] = g(p, -1); a[:, :, -1] = g(p, far); return a
def features(tiles, G, fit=None):
    """walks down the grids; without fit: collects what the values are guessed from, with fit: the questions, as (order, chance, answer)"""
    top, bot = (TOP, MID) if tiles is None else (MID, 0); T = 1 if tiles is None else len(tiles); cur = []; out = []; learn = []
    win = lambda a: np.asarray(a)[None] if tiles is None else np.stack([a[t[0] * (a.shape[0] // 32):(t[0] + 1) * (a.shape[0] // 32), t[1] * (a.shape[1] // 64):(t[1] + 1) * (a.shape[1] // 64)] for t in tiles])
    for n in range(5):
        if tiles is None: a = np.zeros((1, 18, 34), np.int32); a[:, 1:-1, 1:-1] = np.asarray(npy(f'{NAMES[n]}{TOP}'), np.int32) * 16; rim(a, n, TOP, None, G)
        else: a = np.zeros((T, TB + 2, TB + 2), np.int32); a[:, 1:-1, 1:-1] = win(G[n]); rim(a, n, MID, tiles, G)
        cur.append(a)
    ask = lambda t, y, x, w, l, n, sub, ctx, bit: out.append((((((t * 8 + top - l).astype(np.int64) * 5 + n << 18) + y * w + x) << 10) + sub, ctx.astype(np.int32), np.asarray(bit).astype(np.uint8)))
    for l in range(top, bot, -1):
        nxt, exp, sps = [], [], []; h, w = cur[0].shape[1] - 2, cur[0].shape[2] - 2; lev = min(l, 6) - 1
        for n in range(5):
            name = NAMES[n]; p = cur[n]; P = p[:, 1:-1, 1:-1]; e = np.zeros((T, 2 * h + 2, 2 * w + 2), np.int32); e[:, 1:-1, 1:-1] = quarters(p, n); rim(e, n, l - 1, tiles, G); c = e.copy()
            sp = np.zeros((T, h + 2, w + 2), np.uint8); sp[:, 1:-1, 1:-1] = win(npy(f'split_{name}{l}')); live = np.ones((T, h, w), bool) if l == TOP else np.repeat(np.repeat(win(npy(f'split_{name}{l + 1}')), 2, 1), 2, 2) > 0
            may = live & ((P > 0) & (P < 144) if n == 0 else P > 0 if n < 3 else cur[2][:, 1:-1, 1:-1] > 0); assert not (sp[:, 1:-1, 1:-1][~may]).any(), (name, l)
            t, y, x = np.nonzero(sp[:, 1:-1, 1:-1]); full = win(npy(f'{name}{l - 1}')); v = np.stack([full[t, 2 * y + (q >> 1), 2 * x + (q & 1)] for q in range(4)], 1).astype(np.int32) if len(t) else np.zeros((0, 4), np.int32)
            if n > 2 and len(t): kh = np.stack([nxt[2][t, 2 * y + 1 + (q >> 1), 2 * x + 1 + (q & 1)] for q in range(4)], 1) > 0; v = np.where(kh, v, 0)
            for q in range(4): c[t, 2 * y + 1 + (q >> 1), 2 * x + 1 + (q & 1)] = v[:, q] * 16
            if fit:                                                                  # is this cell cut into quarters?
                a, b, d = np.nonzero(may); Pv = P[a, b, d]; act = sum(np.abs(p[a, b + 1 + i, d + 1 + j] - Pv) for i, j in ((0, -1), (-1, 0), (0, 1), (1, 0))); ac = np.minimum(np.floor(np.log2(act // 16 + 1)).astype(int), 7)
                den = np.clip(((cur[1][a, b + 1, d + 1] >> 4) - 14) // 6, 0, 15); ot = sps[1][a, b + 1, d + 1] if n > 1 else 0
                ask(a, b, d, w, l, n, 0, FLAG + n * 1280 + (((sp[a, b + 1, d].astype(int) + sp[a, b, d + 1] + sp[a, b, d + 2] + sp[a, b, d]) * 16 + den) * 8 + ac) * 2 + ot, sp[a, b + 1, d + 1])
            for q in range(4):
                if not len(t): break
                Y, X = 2 * y + 1 + (q >> 1), 2 * x + 1 + (q & 1); b0 = e[t, Y, X]; P0 = p[t, y + 1, x + 1]; f = []; none = 0; val = v[:, q]
                for dy, dx in NB:
                    py, px, qq = (Y - 1 + dy) >> 1, (X - 1 + dx) >> 1, ((Y - 1 + dy) & 1) * 2 + ((X - 1 + dx) & 1); done = np.where((py == y) & (px == x), qq < q, (py < y) | ((py == y) & (px < x)))
                    a = np.where(done, c[t, Y + dy, X + dx], e[t, Y + dy, X + dx]); none = none + (a == 0); f.append(np.where((a == 0) & (n in (1, 2)), b0, a) - b0)
                g = np.ones(len(t), bool) if n < 3 else kh[:, q]
                if n in (0, 4):
                    if not fit: continue
                    A, B = (f[0] + b0) >> 4, (f[1] + b0) >> 4; z = lambda i: np.where(i == 0, 0, np.where(i < 5, 1, np.where(i < 9, 2, 3)))
                    ctx = TREE + (((P0 >> 4) * 4 + z(A)) * 4 + z(B)) * 10 if n == 0 else TREE + 1600 + (((P0 >> 4) * 5 + A) * 5 + B) * 5 + (l < 4) * 625
                    if n == 0:                                                       # all land? all sea? then three bits
                        ask(t, y, x, w, l, n, 1 + q * 256, ctx + 9, val == 9); j = val < 9; ask(t[j], y[j], x[j], w, l, n, 2 + q * 256, ctx[j], val[j] == 0); j &= val > 0; a = val - 1; d = 1
                        for u in (2, 1, 0): e1 = a >> u & 1; ask(t[j], y[j], x[j], w, l, n, 5 + q * 256 - u, (ctx + d)[j], e1[j]); d = d * 2 + e1
                        continue
                    for u in range(4): j = g & (val >= u); ask(t[j], y[j], x[j], w, l, n, 2 + q * 256 + u, (ctx + u)[j], val[j] > u)
                    continue
                if n < 3:
                    lk = nxt[0][t, Y, X] >> 4; lz = (lk == 0) + 2 * (lk == 9); pz = nxt[1][t, Y, X] > 0 if n == 2 else 0; zk = sum((v[:, j] == 0).astype(int) for j in range(q)) if q else 0
                    if fit: ask(t, y, x, w, l, n, 1 + q * 256, ZERO + (n - 1) * 1152 + (((np.minimum(none, 8) * 4 + lz) * 2 + pz) * 4 + zk) * 4 + np.minimum(P0 >> 7, 3), val == 0)
                    g = val > 0
                f.append(P0 - b0)
                if n == 1: m = np.clip((4 * LIN[P0] - sum(LIN[v[:, j] * 16] for j in range(q))) // (4 - q), 64, None); m = np.clip(np.searchsorted(LIN[1:], m, 'right'), np.maximum(P0 - 160, 1), P0 + 208); f.append(m - b0); dom = np.clip((P0 - m + 24) // 24, 0, 3)   # what the quarters not yet known must add up to
                else: f.append(np.clip((4 * P0 - sum(np.where((n == 2) & (v[:, j] == 0), P0, v[:, j] * 16) for j in range(q))) // (4 - q) - P0, -64, 64)); dom = 0; f.append(np.where(nxt[1][t, Y, X] > 0, nxt[1][t, Y, X] - exp[1][t, Y, X], 0))
                if n == 3: f.append(nxt[2][t, Y, X] - exp[2][t, Y, X])
                i = np.nonzero(g)[0]; f = np.stack([a[i] for a in f], 1).astype(np.int64); k = np.broadcast_to(q * 4 + dom, len(t))[i]; b0 = b0[i]; r = val[i]
                if not fit: learn.append((n, k.astype(np.int8), f.astype(np.int16), (r * 16 - b0).astype(np.int16), b0.astype(np.int16), np.full(len(i), lev, np.int8))); continue
                wm, we = fit['guess'][n - 1], fit['doubt'][n - 1]; nf = NF[n]; mu = b0 + ((f * wm[k, :nf]).sum(1) + wm[k, 13] * b0 + wm[k, 14] * 16 >> 10); er = (np.abs(f) * we[k, :nf]).sum(1) + we[k, 13] * b0 + we[k, 14] * 16 + fit['level'][n - 1][k, lev] * 16 >> 10
                sg = np.searchsorted(fit['limits'], er, 'right'); r0 = np.clip((mu + 8) >> 4, 0 if n == 3 else 1, (0, 127, 31, 15)[n]); fr = ((mu + 8) & 15) >> 2; d = r - r0; base = REST + (n - 1) * 520; tt, yy, xx = t[i], y[i], x[i]; s0 = 1 + q * 256
                ask(tt, yy, xx, w, l, n, s0 + 1, base + sg * 4 + fr, d == 0); j = d != 0; ask(tt[j], yy[j], xx[j], w, l, n, s0 + 2, (base + 64 + sg * 4 + fr)[j], d[j] > 0); a = np.abs(d); z = np.floor(np.log2(np.maximum(a, 1)) + 1e-9).astype(int); c1 = base + 128 + sg * 24; m = a - (1 << z)          # how far: first the power of two, then the rest from the top
                for u in range(6): h1 = j & (z >= u); ask(tt[h1], yy[h1], xx[h1], w, l, n, s0 + 3 + u, (c1 + u)[h1], z[h1] > u)
                h1 = j & (z > 0); hi = m >> np.maximum(z - 1, 0) & 1; ask(tt[h1], yy[h1], xx[h1], w, l, n, s0 + 10, (c1 + np.where(z == 1, 7, 2 + z * 3))[h1], hi[h1]); h1 = j & (z > 1); ask(tt[h1], yy[h1], xx[h1], w, l, n, s0 + 11, (c1 + 3 + z * 3 + hi)[h1], (m >> np.maximum(z - 2, 0) & 1)[h1])
                for u in range(3, -1, -1): h1 = j & (z - 3 >= u); ask(tt[h1], yy[h1], xx[h1], w, l, n, s0 + 15 - u, np.full(int(h1.sum()), base + 512 + u), (m >> u & 1)[h1])
            nxt.append(c); exp.append(e); sps.append(sp)
        cur = nxt
        if tiles is None: [rim(a, n, l - 1, None, G) for n, a in enumerate(cur)]
    if not fit: return learn, [a[0, 1:-1, 1:-1] for a in cur] if tiles is None else None
    o = [np.concatenate(a) for a in zip(*out)]; j = np.argsort(o[0]); return (o[1][j], o[2][j], o[0][j]) + ((cur,) if CHECK else ())
def learned(L):  # two straight-line rules per kind of value: what it will be, and how far off that may be; fitted three times, doubtful values counting less
    guess, doubt, level = np.zeros((3, 16, NW), np.int64), np.zeros((3, 16, NW), np.int64), np.zeros((3, 16, 6), np.int64)
    for n, k, f, y, b0, lev in L:
        for c in np.unique(k):
            j = np.nonzero(k == c)[0]; X = f[j].astype(float); b = b0[j].astype(float); Y = y[j].astype(float); nf = X.shape[1]; one = np.full(len(j), 16.); A = np.c_[X, b, one]; G = np.c_[np.abs(X), b, one, 16 * np.eye(6)[lev[j]]]; e = np.full(len(j), 32.); w = 1 / e ** 2
            for _ in range(3): a = np.linalg.solve((A * w[:, None]).T @ A + np.eye(nf + 2) * .1, (A * w[:, None]).T @ Y); r = np.abs(Y - A @ a); u = 1 / e ** 2; d = np.linalg.solve((G * u[:, None]).T @ G + np.eye(nf + 8) * .1, (G * u[:, None]).T @ r); e = np.clip(G @ d, 3, None); w = 1 / e ** 2 / np.maximum(r / e, .3)
            q = lambda v: np.clip(np.round(v * 1024), -32000, 32000).astype(np.int64); guess[n - 1, c, :nf] = q(a[:nf]); guess[n - 1, c, 13:] = q(a[nf:]); doubt[n - 1, c, :nf] = q(d[:nf]); doubt[n - 1, c, 13:] = q(d[nf:nf + 2]); level[n - 1, c] = q(d[nf + 2:])
    return dict(guess=guess, doubt=doubt, level=level, limits=np.round(3 * 2 ** ((np.arange(1, 16) - .5) / 3)).astype(np.int64))
CODER = r"""
#include <stdint.h>
/* every stream starts from the same chances (p, 16 bits) and then learns: quickly at first (n0), later by 1 / lim of the way */
long code(const int32_t *c, const uint8_t *y, long n, const uint16_t *start, int nc, int n0, int lim, uint8_t *o, double *cost) {
  static uint16_t p[65536]; static uint8_t s[65536]; for (int i = 0; i < nc; i++) p[i] = start[i], s[i] = n0; uint64_t low = 0; uint32_t range = 0x7FFFFFFF; long k = 0, held = 0; int cache = 0;
  for (long i = 0; i <= n + 4; i++) {
    if (i < n) { uint32_t q = p[c[i]], b = (range >> 16) * q; if (y[i]) range = b; else low += b, range -= b; int t = s[c[i]], d = 65536 / t; if (y[i]) q += (65535 - q) * d >> 16; else q -= q * d >> 16; p[c[i]] = q < 64 ? 64 : q > 65472 ? 65472 : q; if (t < lim) s[c[i]]++; if (range >= 1 << 23) continue; }
    do { if (low < 0xFF000000u || low >> 32) { o[k++] = cache + (low >> 32); while (held) o[k++] = 255 + (low >> 32), held--; cache = low >> 24 & 255; } else held++; low = (low & 0xFFFFFF) << 8; range <<= 8; } while (i < n && range < 1 << 23);
  }
  while (k > 1 && !o[k - 1]) k--; return k; }
"""
def coder():
    import ctypes, subprocess
    open(f'{RAW}/coder.c', 'w').write(CODER); subprocess.run(['cc', '-O2', '-shared', '-fPIC', '-o', f'{RAW}/coder.so', f'{RAW}/coder.c'], check=True); f = ctypes.CDLL(f'{os.path.abspath(RAW)}/coder.so').code; f.restype = ctypes.c_long; P = lambda t: np.ctypeslib.ndpointer(t, flags='C')
    f.argtypes = [P(np.int32), P(np.uint8), ctypes.c_long, P(np.uint16), ctypes.c_int, ctypes.c_int, ctypes.c_int, P(np.uint8), ctypes.c_void_p]
    def run(ctx, bit, start, n0, lim): o = np.zeros(len(ctx) // 2 + 4096, np.uint8); k = f(np.ascontiguousarray(ctx, np.int32), np.ascontiguousarray(bit, np.uint8), len(ctx), start, len(start), n0, lim, o, None); return o[:k].tobytes()
    return run
def job(a): return features(*a)
def work(a): return globals()[a[0]](a[1])
def chances(C, Y): n = np.bincount(C, minlength=NCTX); y = np.bincount(C, Y, NCTX); p = (y + .4) / (n + .8); q = np.where(n > 0, np.clip(np.round(128 + np.log(p / (1 - p)) * 20), 1, 255), 0); return q.astype(np.uint8)     # kept as 1 byte: log-odds in steps of 1 / 20
def begin(q): return np.round(65536 / (1 + np.exp(-(np.where(q > 0, q, 128) - 128.) / 20))).clip(64, 65472).astype(np.uint16)
def encode(pool, detail=False):
    learn, G = features(None, None); act = ((G[1] > 0) | (G[2] > 0)).reshape(32, TB, 64, TB).any((1, 3)); tiles = np.stack(np.nonzero(act), 1); people = np.add.reduceat(np.add.reduceat(np.asarray(npy('split_people2'), np.int64), np.arange(0, H >> 2, TS >> 2), 0), np.arange(0, W >> 2, TS >> 2), 1)[act]
    order = np.argsort(-people); groups = [np.sort(order[i::64]) for i in range(64)]; L = [learn] + [r[0] for r in pool.imap_unordered(job, [(tiles[g], G) for g in groups])]
    L = [[np.concatenate([e[i] for l in L for e in l if e[0] == n]) if i else n for i in range(6)] for n in (1, 2, 3)]; fit = learned(L); g0 = features(None, None, fit); S = [None] * len(tiles)
    for g, (c, y, k) in zip(groups, pool.imap(job, [(tiles[g], G, fit) for g in groups])):
        e = np.searchsorted(k, np.arange(len(g) + 1).astype(np.int64) * 40 << 28)
        for i, t in enumerate(g): S[t] = (c[e[i]:e[i + 1]], y[e[i]:e[i + 1]], k[e[i]:e[i + 1]])
    return G, tiles, fit, g0, S
def bits(S, g0, q):  # what each map costs, for the next try of split(): bits per cell that is cut
    p = begin(q) / 65536; c = np.concatenate([s[0] for s in S]); y = np.concatenate([s[1] for s in S]); k = np.concatenate([s[2] for s in S]); b = -np.log2(np.where(y > 0, p[c], 1 - p[c])); kind = (k >> 28) % 40; flag = (k & 1023) == 0; out = {}
    for n, name in enumerate(NAMES):
        out[name] = np.zeros(TOP + 1); line = []; f = {}
        for l in range(1, MID + 1): j = kind == (MID - l) * 5 + n; cut = f[l] = max(1, int(y[j & flag].sum())); out[name][l] = b[j & ~flag].sum() / cut + 3; line.append(f'{cut} x {out[name][l]:.1f}')
        out[name][MID + 1:] = out[name][MID]; few = [l for l in range(MID, 0, -1) if f[l] < 500]                                             # too few to tell: like the next grid
        for l in few: out[name][l] = out[name][l + 1]
        print(f'  {name:7} {b[kind % 5 == n].sum() / 8:9.0f} bytes of which {b[(kind % 5 == n) & flag].sum() / 8:.0f} say where; cells cut x bits, grid 1..7:', ', '.join(line))
    return out
def write(out, G, tiles, fit, g0, S):
    q = chances(np.concatenate([g0[0]] + [s[0] for s in S]), np.concatenate([g0[1]] + [s[1] for s in S])); run = coder(); st = begin(q); first = run(g0[0], g0[1], st, 40, 160); parts = [run(s[0], s[1], st, 40, 160) for s in S]; size = np.zeros(2048, int); size[tiles[:, 0] * 64 + tiles[:, 1]] = [len(p) for p in parts]
    head = q.tobytes() + b''.join(fit[k].astype('<i2').tobytes() for k in ('guess', 'doubt', 'level', 'limits')) + b''.join(np.asarray(npy(f'{n}{TOP}')).tobytes() for n in NAMES) + struct.pack('<I', len(first)) + b''.join(int(n).to_bytes(3, 'little') for n in size)
    z = gzip.compress(head, 9, mtime=0); b = b'WLD1' + struct.pack('<I', len(z)) + z + first + b''.join(parts); open(out, 'wb').write(b); print(len(b), 'bytes:', len(z), 'tables,', len(first), 'the 156 km grid,', sum(size), 'in', len(tiles), 'tiles'); return len(b)

if __name__ == '__main__':
    RAW, out = sys.argv[1:3]; lam = float(sys.argv[3]) if len(sys.argv) > 3 else 530.; os.makedirs(RAW, exist_ok=True); t = time.time(); say = lambda *a: print(f'[{time.time() - t:.0f} s]', *a, flush=True); os.environ['OPENBLAS_NUM_THREADS'] = '1'
    if not os.path.exists(f'{RAW}/ready'):
        with Pool(4) as p:
            p.map(work, [('fetch', k) for k in FILES], 1); say('fetched'); p.map(work, [('unpack', k) for k in FILES], 1); a = np.lib.format.open_memmap(f'{RAW}/landshare0.npy', 'w+', np.uint8, (H, W))
            for b, v in p.imap_unordered(work, [('regrid', b) for b in range(128)]): a[b * 128:b * 128 + 128] = v
            a.flush(); say('regridded')
        pyramid(); classes(); say('summed up'); open(f'{RAW}/ready', 'w').close()        # from here on nothing is read from the source again
    cost = {n: np.full(TOP + 1, v) for n, v in dict(land=12., people=21., height=13., work=12., decade=8.).items()}; size = LIMIT + 1; turn = 0
    while turn < 3 or size > LIMIT:                                                  # the first two rounds only teach what the quarters cost
        if turn == 2: lam *= (size / (LIMIT - 2000)) ** 1.7                          # use the room there is
        if turn > 2: lam *= max(1.004, (size / LIMIT) ** 1.5)
        split(lam, cost)
        with Pool(4) as p: G, tiles, fit, g0, S = encode(p)
        if turn < 2: cost = bits(S, g0, chances(np.concatenate([s[0] for s in S]), np.concatenate([s[1] for s in S])))
        size = write(out, G, tiles, fit, g0, S); turn += 1; say(f'round {turn}, lambda {lam:.0f}')
