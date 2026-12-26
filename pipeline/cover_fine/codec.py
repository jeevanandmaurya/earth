"""The codec of codec.c for Python, the colours of the classes, and the error figures. Used by the other steps."""
import os, ctypes, subprocess, csv, io, tempfile, hashlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../..'); K, ONE = 11, 16384
NAMES = ['tree', 'shrub', 'grass', 'crop', 'built', 'bare', 'snow_ice', 'water', 'wetland', 'mangrove', 'moss_lichen']; WATER = 7; DRY = [k for k in range(K) if k != WATER]
_src = open(HERE + '/codec.c', 'rb').read(); _so = f'{tempfile.gettempdir()}/cover_codec_{hashlib.md5(_src).hexdigest()[:10]}.so'
if not os.path.exists(_so): subprocess.check_call(['gcc', '-O3', '-march=native', '-ffp-contract=off', '-shared', '-fPIC', '-o', f'{_so}.{os.getpid()}', HERE + '/codec.c', '-lm']); os.replace(f'{_so}.{os.getpid()}', _so)
lib = ctypes.CDLL(_so); lib.encode.restype = ctypes.c_size_t; NC = lib.contexts(); V = lambda a: None if a is None else a.ctypes.data_as(ctypes.c_void_p)
WT = np.ones(K, np.float32)
def whole(share):
    """shares that sum to 1 -> integers that sum to ONE; the largest class takes the rounding"""
    q = np.round(share * ONE).astype(np.int32); b = q.argmax(-1); np.put_along_axis(q, b[..., None], np.take_along_axis(q, b[..., None], -1) + ONE - q.sum(-1, keepdims=True), -1); return q.astype(np.int16)
def encode(X, st, lam=.12, wt=None, init=None, cnt=None):
    n = X.shape[0]; out = np.empty(n * n * 40 + 4096, np.uint8); O = np.empty_like(X); wt = WT if wt is None else np.asarray(wt, np.float32)
    z = lib.encode(V(X), n, int(st), ctypes.c_double(lam), V(wt), V(init), V(cnt), V(out), V(O)); return out[:z].tobytes(), O
def decode(b, n, st, init=None):
    O = np.empty((n, n, K), np.int16); s = np.frombuffer(b, np.uint8); lib.decode(V(s), len(s), n, int(st), V(init), V(O)); return O
def chances(cnt):
    """start values of the contexts from counted bits"""
    c = cnt.reshape(-1, 2).astype(float); return np.clip((c[:, 0] + .4) / (c.sum(1) + .8) * 65536, 64, 65472).astype(np.uint16)
def class_colours(colours):
    """mean linear sRGB of each class, rows * * of colours/v1/definitions.csv; colours = path of that file"""
    d = {r['cover']: [float(r[c]) for c in 'rgb'] for r in csv.DictReader(open(colours)) if r['climate_group'] == '*' and r['season'] == '*'}
    return np.array([d[{'snow_ice': 'snow', 'moss_lichen': 'moss'}.get(n, n)] if n != 'water' else [0, 0, 0] for n in NAMES])
XYZ = np.array([[.4124564, .3575761, .1804375], [.2126729, .7151522, .0721750], [.0193339, .1191920, .9503041]])
def lab(rgb):
    t = rgb @ (XYZ / XYZ.sum(1, keepdims=True)).T; f = np.where(t > (6 / 29) ** 3, np.cbrt(np.maximum(t, 0)), t / (3 * (6 / 29) ** 2) + 4 / 29); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def mix(s, C):
    """colour of the dry part of each cell; s: ... x K shares"""
    d = np.maximum(s[..., DRY].sum(-1, keepdims=True), 1e-9); return lab(s @ C / d)
def wquant(v, w, q):
    o = np.argsort(v); c = np.cumsum(w[o]); return [float(v[o][min(np.searchsorted(c, p * c[-1]), len(v) - 1)]) for p in q]
class Error:
    """error of packed shares, every cell weighted with its land area (cell area x part that is not water); adds up over tiles"""
    B = 2000
    def __init__(s): s.h = np.zeros((K, s.B + 1)); s.lab = np.zeros(4001); s.m = np.zeros(K); s.b = np.zeros(K); s.w = 0.; s.big = 0.
    def add(s, x, o, area, C, keep=None):
        """x exact, o packed shares (0..1, ... x K), area per row or per cell; keep: cells to count"""
        w = np.broadcast_to(area, x.shape[:-1]) * (1 - x[..., WATER]); g = w > 1e-3 if keep is None else keep & (w > 1e-3); x, o, w = x[g].astype(np.float64), o[g].astype(np.float64), w[g]; d = np.abs(x - o); q = np.minimum(np.round(d * s.B), s.B).astype(int)
        for k in range(K): s.h[k] += np.bincount(q[:, k], w, s.B + 1); s.m[k] += (w * d[:, k]).sum(); s.b[k] += (w * (o[:, k] - x[:, k])).sum()
        s.w += w.sum(); s.big += (w * (x.argmax(1) == o.argmax(1))).sum(); no = o[:, WATER] > .9999; t = mix(np.where(no[:, None], x * 0 + DRYMEAN, o), C); e = np.sqrt(((mix(x, C) - t) ** 2).sum(-1)); s.lab += np.bincount(np.minimum(np.round(e * 100), 4000).astype(int), w, 4001); return s
    def __iadd__(s, t):
        for k in ('h', 'lab', 'm', 'b', 'w', 'big'): setattr(s, k, getattr(s, k) + getattr(t, k))
        return s
    def report(s):
        q = lambda h, p: float(np.searchsorted(np.cumsum(h), p * h.sum())); return dict(mean=(s.m / s.w * 100).tolist(), p95=[q(h, .95) / s.B * 100 for h in s.h], bias=(s.b / s.w * 100).tolist(), wrong_place=float(s.m.sum() / s.w * 50), main_class_right=float(s.big / s.w * 100), lab50=q(s.lab, .5) / 100, lab95=q(s.lab, .95) / 100)
DRYMEAN = np.array([.34, .08, .25, .10, .01, .17, .02, 0, .02, 0, .02])      # colour used where a cell with a little land was packed as pure water
def line(r): return 'misplaced %.2f %%  main class right %.1f %%  Lab %.2f / %.2f' % (r['wrong_place'], r['main_class_right'], r['lab50'], r['lab95'])
def packed(tx, ty, folder=ROOT + '/cover_fine/v1'):
    """one tile out of the pushed files, 452 x 452 x 11 shares of ONE; None if there is no such tile"""
    import struct
    f = f'{folder}/packs/{tx // 3}_{ty // 3}.bin'
    if not os.path.exists(f): return None
    b = open(f, 'rb').read()
    for i in range(struct.unpack('<I', b[:4])[0]):
        x, y, st, o, n = struct.unpack('<BBHII', b[4 + 12 * i:16 + 12 * i])
        if (x, y) == (tx, ty): return decode(b[o:o + n], 452, st, np.fromfile(folder + '/start.bin', np.uint8).astype(np.uint16) << 8)
