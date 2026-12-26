#!/usr/bin/env python3
"""Other ways to store the shares, on every 14th tile (coarse: on all): size against error.

    python3 pipeline/cover_fine/compare.py WORK DEFINITIONS METHOD      # METHOD: coarse main layers wavelet diff pyramid; under a minute each

Sizes are for these tiles; pack.py scales them to the world by the size the pyramid needs for these tiles and for all.
`main` and `layers` are not really coded: their size is the entropy of each value given its neighbours, with the frequencies known
beforehand. A real coder needs a little more, so these two are shown better than they would be.
"""
import sys, os, json, ctypes, subprocess
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from codec import *
W, DEF, METHOD = sys.argv[1:4]; C = class_colours(DEF); T = sorted(os.listdir(W + '/tiles'))[::1 if METHOD == 'coarse' else 14]; L = len(T); IN = slice(1, 451)
def load(f): return np.load(f'{W}/tiles/{f}')
def lat(f, sub=1): ty = int(f[:-4].split('_')[1]); return np.cos(np.radians(90 - (np.arange(450) + .5) / 60 - ty * 7.5))[:, None]
def middle(f): return float(np.cos(np.radians(86.25 - 7.5 * int(f[:-4].split('_')[1]))))
def error(f, X, o): return Error().add(X[IN, IN] / ONE, o[IN, IN], lat(f), C)
def norm(o): o = np.clip(o, 0, None); return o / np.maximum(o.sum(-1, keepdims=True), 1e-9)
def coarse(x):
    """mean of the 0.1 degree cells inside the tile (the rim takes its neighbour)"""
    return x[1:451, 1:451].reshape(75, 6, 75, 6, K).mean((1, 3))
def spread(g, smooth):
    i = np.clip((np.arange(-1, 451) + .5) / 6 - (.5 if smooth else 0), 0, 74)
    if not smooth: return g[i.astype(int)][:, i.astype(int)]
    a = np.minimum(i.astype(int), 73); t = (i - a).astype(np.float32); g = g.astype(np.float32); r = g[a] * (1 - t)[:, None, None] + g[a + 1] * t[:, None, None]; return r[:, a] * (1 - t)[None, :, None] + r[:, a + 1] * t[None, :, None]
def each(fn):
    with ThreadPoolExecutor(3) as p: return list(p.map(fn, T))
def total(rs):
    E = Error(); [E.__iadd__(r[1]) for r in rs]; return sum(r[0] for r in rs), E.report()
def out(name, size, r): print(json.dumps(dict(method=name, bytes=int(size), **r)), flush=True); print(name, int(size), line(r), file=sys.stderr, flush=True)
def entropy(sym, ctx):
    """bytes for all symbols given their contexts; both whole numbers"""
    n = int(sym.max()) + 1; _, c = np.unique(ctx, return_inverse=True); h = np.bincount(c * n + sym, minlength=(c.max() + 1) * n).reshape(-1, n); t = h.sum(1, keepdims=True); return float(-(h * np.log2(np.maximum(h, 1) / np.maximum(t, 1))).sum() / 8)
def near(a, fill=0):
    l = np.full_like(a, fill); l[:, 1:] = a[:, :-1]; u = np.full_like(a, fill); u[1:] = a[:-1]; r = np.full_like(a, fill); r[1:, :-1] = a[:-1, 1:]; return l, u, r
if METHOD == 'coarse':
    for s in (False, True): out('0.1 degree, ' + ('smoothed' if s else 'as cells'), 0, total(each(lambda f: (lambda X: (0, error(f, X, spread(coarse(X / ONE), s))))(load(f))))[1])
if METHOD == 'main':
    for lev in (1, 2, 4):
        def one(f):
            X = load(f); x = X / ONE; o = np.argsort(-X, -1, kind='stable')[..., :2]; a, b = o[..., 0], o[..., 1]; A = np.take_along_axis(x, o, -1); p = A[..., 0] / (A.sum(-1)); q = np.round((p - .5) * 2 * lev).astype(int)      # 0 half and half ... lev pure
            if lev == 1: q[:] = 1
            v = .5 + q / lev / 2; r = np.zeros_like(x); np.put_along_axis(r, o[..., 1:], (1 - v)[..., None], -1); np.put_along_axis(r, o[..., :1], v[..., None], -1); b = np.where(q == lev, 11, b); la, ua, ra = near(a); lq, uq, rq = near(q); lb, ub, _ = near(b, 11)
            return 0, error(f, X, r), (a, (la * 12 + ua) * 12 + ra), (q, (((a == la) * 1 + (a == ua) * 2) * 5 + lq) * 5 + uq + 1000 * a), (b[q < lev], ((a * 12 + lb) * 12 + ub)[q < lev])
        R = each(one); size = sum(entropy(np.concatenate([r[k][0].ravel() for r in R]), np.concatenate([r[k][1].ravel() for r in R])) for k in ((2,) if lev == 1 else (2, 3, 4))); out('main class' + ('' if lev == 1 else f' + second class + share in {lev + 1} levels'), size, total(R)[1])
if METHOD == 'layers':
    G = [[0], [5], [3], [1, 2, 10], [8, 9], [4], [6]]           # tree, bare, crop, grass + shrub + moss, wet, built, ice; the rest is water
    for lev in (2, 4, 8):
        def one(f):
            X = load(f); x = X / ONE; g = spread(coarse(x), False) + 1e-6; r = np.zeros_like(x); used = np.zeros((452, 452), int); st = []
            for k, m in enumerate(G):
                q = np.minimum(np.round(x[..., m].sum(-1) * lev).astype(int), lev); l, u, e = near(q); st.append((q, ((l * 9 + u) * 9 + e) * 9 + np.minimum(used, lev))); used += q; r[..., m] = (q / lev)[..., None] * g[..., m] / g[..., m].sum(-1, keepdims=True)
            r[..., WATER] = np.clip(1 - r.sum(-1), 0, 1); r[r.sum(-1) < .01, WATER] = 1; return 0, error(f, X, norm(r)), st
        R = each(one); size = sum(entropy(np.concatenate([r[2][k][0].ravel() for r in R]), np.concatenate([r[2][k][1].ravel() for r in R])) for k in range(7)); out(f'7 layers in {lev + 1} levels, split by the 0.1 degree map', size, total(R)[1])
if METHOD in ('wavelet', 'diff'):
    so = f'{W}/app_wavelet_{METHOD}.so'; subprocess.check_call(['gcc', '-O3', '-march=native', '-w', '-shared', '-fPIC', '-o', so, ROOT + '/pipeline/wavelet.c']); w = ctypes.CDLL(so); w.encode_steps.restype = ctypes.c_size_t; BASE = np.array([[7, 7, 11], [5, 5, 7], [3, 3, 4], [2, 2, 3], [1, 1, 2]])
    for st in (40, 80, 160):
        S = np.maximum(np.round(BASE * st), 1).astype(np.int32)
        def one(f):
            X = load(f); x = X / ONE; r = np.zeros_like(x, dtype=np.float32); n = 0; g = spread(coarse(x), True) if METHOD == 'diff' else np.zeros_like(r)
            for k in DRY:
                if not X[..., k].any(): continue
                a = np.round((x[..., k] - g[..., k]) * 4000).astype(np.int16); b = np.zeros(1 << 20, np.uint8); z = w.encode_steps(V(np.ascontiguousarray(a)), 452, V(S), V(b)); d = np.empty((452, 452), np.int16); w.decode_steps(V(b), ctypes.c_size_t(z), 452, V(S), V(d)); n += z; r[..., k] = d / 4000 + g[..., k]
            r = np.clip(r, 0, 1); r[..., WATER] = np.clip(1 - r.sum(-1), 0, 1); return n, error(f, X, norm(r))
        out(("the app's wavelet on each of 10 classes" if METHOD == 'wavelet' else "0.1 degree map given, the app's wavelet on the difference") + f', step {st}', *total(each(one)))
if METHOD == 'pyramid':
    init = np.fromfile(W + '/start.bin', np.uint8).astype(np.uint16) * 256 if os.path.exists(W + '/start.bin') else None
    for st in [int(x) for x in sys.argv[4:]] or (1600, 2200, 3200, 4500):
        def one(f): X = load(f); b, o = encode(X, round(st * middle(f) ** -.5), .25, init=init); return len(b), error(f, X, o / ONE)
        out(f'pyramid, step {st}', *total(each(one)))
