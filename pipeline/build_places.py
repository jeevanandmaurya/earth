"""Every town and village of the world in one file. Run build_built.py first; this takes about 5 minutes on 4 cores.
WORK IN PROGRESS: the coverage maps, the list of holes, the local-script report and tests/places.json are not written yet (see docs/PLAN.md).
usage: build_places.py RAW web/assets      reads RAW/geonames/{allCountries.zip,alternateNamesV2.zip,countryInfo.txt} and RAW/built/, writes places.bin.
Steps are kept in RAW/places/; delete that folder to start afresh.

GeoNames (geonames.org), CC BY 4.0: names and positions. GHSL R2023A (European Commission, JRC), CC BY 4.0: buildings. Byte layout: docs/DATA.md.
1 load      populated places, without the abandoned, destroyed and historical ones
2 settle    places rounded to whole arc minutes (or 0.01 degree) go to the nearest buildings no other place holds, else are marked as imprecise
3 holes     map squares of a quarter degree where under a quarter of the building patches have a named place; there each other patch becomes a settlement without a name
4 size      every built cell belongs to its nearest place; that floor space, at the country's own floor space per head, gives the people
5 pack      areas, key areas, names; the grid of built-up land"""
import sys, os, io, json, gzip, struct, zipfile, zlib, heapq, glob, ctypes, subprocess, collections, unicodedata, time, numpy as np
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool
from scipy.spatial import cKDTree
RAW, OUT = sys.argv[1:3]; TMP = RAW + '/places'; REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); T0 = time.time()
GONE = {'PPLQ', 'PPLW', 'PPLH', 'PPLCH'}   # abandoned, destroyed, no longer exists, and former dioceses
KIND = {'PPLL': 1, 'PPLX': 2, 'PPLF': 3, 'PPLA5': 4, 'PPLA4': 5, 'PPLA3': 6, 'PPLA2': 7, 'PPLA': 8, 'PPLC': 9, 'PPLR': 10, 'PPLS': 11, 'PPLG': 12}; NONAME = 15   # everything else 0
PEOPLE = [1, 100, 300, 1000, 3000, 10000, 30000, 100000, 500000]   # where size classes 1..9 start
SAME = {'SSD': 'SDS', 'ESH': 'SAH', 'PSE': 'PSX', 'XKX': 'KOS'}      # ISO code -> the code this project uses (Natural Earth)
def log(*a): print(f'{time.time() - T0:6.0f} s ', *a, flush=True)
def step(name, f):
    p = f'{TMP}/{name}.npz'
    if not os.path.exists(p): np.savez(p, **f())
    z = np.load(p); return {k: z[k] for k in z.files}
def xyz(la, lo): a, o = np.radians(la), np.radians(lo); return np.stack([np.cos(a) * np.cos(o), np.cos(a) * np.sin(o), np.sin(a)], 1) * 6371.
def project():
    """the app's own grid of countries, 0.1 degree"""
    b = gzip.decompress(open(OUT + '/countries.bin', 'rb').read()); n = b[4]; return [b[5 + 3 * i:8 + 3 * i].decode() for i in range(n)], np.cumsum(np.frombuffer(b, np.uint8, offset=5 + 3 * n).reshape(1800, 3600), 0, dtype=np.uint8)
CODES, CGRID = project(); at = lambda la, lo: CGRID[np.clip((90 - la) * 10, 0, 1799).astype(int), np.clip((lo + 180) * 10, 0, 3599).astype(int)]
INFO = [l.rstrip('\n').split('\t') for l in open(RAW + '/geonames/countryInfo.txt', encoding='utf8') if l[0] != '#']; ISO = {f[0]: SAME.get(f[1], f[1]) for f in INFO}
ALL = CODES + sorted(set(ISO.values()) - set(CODES)); NUM = {c: i for i, c in enumerate(ALL)}

# ---------- 1 load
def load():
    N, la, lo, kind, cc, pop, gid = [], [], [], [], [], [], []; gone = collections.Counter(); z = zipfile.ZipFile(RAW + '/geonames/allCountries.zip')
    for l in io.TextIOWrapper(z.open('allCountries.txt'), encoding='utf8', newline='\n'):
        f = l.split('\t', 15)
        if f[6] != 'P': continue
        if f[7] in GONE: gone[f[7]] += 1; continue
        N.append(f[1]); la.append(float(f[4])); lo.append(float(f[5])); kind.append(KIND.get(f[7], 0)); cc.append(NUM[ISO[f[8]]]); pop.append(int(f[14] or 0)); gid.append(int(f[0]))
    la, lo, cc = np.array(la), np.array(lo), np.array(cc); g = at(la, lo)
    for part, whole in (('CYN', 'CYP'), ('SOL', 'SOM')): k = (cc == NUM[whole]) & (g == NUM[part]); cc[k] = NUM[part]   # the project draws these two apart; GeoNames does not know them
    log(len(N), 'places kept; left out:', dict(gone)); return dict(name=np.array('\n'.join(N)), lat=la, lon=lo, kind=np.array(kind, np.uint8), cc=cc.astype(np.uint8), pop=np.array(pop), id=np.array(gid, np.int32))

# ---------- 2 settle
def rounded(la, lo):
    """whole arc minutes, or no more than two decimals, in both directions"""
    f = lambda x, k, e: np.abs(x * k - np.round(x * k)) < e * k
    return f(la, 60, 1.1e-5) & f(lo, 60, 1.1e-5), f(la, 100, 1e-7) & f(lo, 100, 1e-7)
def move(la, lo, half):
    """half: how far rounding can have shifted a place, in degrees each way (0: exact). Each goes to the nearest patch inside that square which no exact place
    stands in, closest pairs first; where there is none, to the nearest single building in the square; else it stays"""
    P = np.load(RAW + '/built/points.npy'); Q = xyz(P[:, 0], P[:, 1]); exact = cKDTree(xyz(la[half == 0], lo[half == 0])); free = exact.query(Q, workers=4)[0] > .5; Q, P = Q[free], P[free]; b = np.flatnonzero(half); la, lo = la.copy(), lo.copy(); half = half[b] * 1.1; a0, o0 = la[b], lo[b]
    inside = lambda i, a, o: (np.abs(a - a0[i]) < half[i]) & (np.abs(o - o0[i]) < half[i])
    d, i = cKDTree(Q).query(xyz(a0, o0), k=16, distance_upper_bound=1.5, workers=4); n = np.repeat(np.arange(len(b)), 16).reshape(d.shape); j = np.minimum(i, len(Q) - 1); d[~inside(n, P[j, 0], P[j, 1])] = np.inf; done, used = np.zeros(len(b), bool), np.zeros(len(Q), bool)
    for k in np.argsort(d, axis=None)[:np.isfinite(d).sum()]:
        r, c = divmod(int(k), 16); q = i[r, c]
        if not done[r] and not used[q]: done[r] = used[q] = True; la[b[r]], lo[b[r]] = P[q, 0], P[q, 1]
    rest = np.flatnonzero(~done); best = np.full(len(rest), np.inf); tr = xyz(a0[rest], o0[rest]); to = np.zeros((len(rest), 2)); global CELL
    CELL = (a0[rest], o0[rest], tr)
    with Pool(4) as p:
        for w, dd, a, o in p.imap_unordered(nearest, CELLS):
            if len(w): g = inside(rest[w], a, o) & (dd < best[w]); w = w[g]; best[w] = dd[g]; to[w, 0], to[w, 1] = a[g], o[g]
    g = np.flatnonzero(np.isfinite(best)); g = g[exact.query(xyz(to[g, 0], to[g, 1]), workers=4)[0] > .5]; la[b[rest[g]]], lo[b[rest[g]]] = to[g, 0], to[g, 1]; done[rest[g]] = True; st = np.zeros(len(la), np.uint8); st[b] = np.where(done, 1, 2); return la, lo, st
def nearest(f):
    c = np.load(f); a, o, tr = CELL; e = (c['lat'].min() / 1e5 - .02, c['lat'].max() / 1e5 + .02, c['lon'].min() / 1e5 - .05, c['lon'].max() / 1e5 + .05); k = np.flatnonzero((a > e[0]) & (a < e[1]) & (o > e[2]) & (o < e[3])); c = c[c['s'] >= 25]
    if not len(k) or not len(c): return k[:0], None, None, None
    d, j = cKDTree(xyz(c['lat'] / 1e5, c['lon'] / 1e5)).query(tr[k], distance_upper_bound=1.3); g = np.isfinite(d); return k[g], d[g], c['lat'][j[g]] / 1e5, c['lon'][j[g]] / 1e5
CELLS = sorted((f for f in glob.glob(RAW + '/built/cells_*.npy') if os.path.getsize(f) > 200), key=os.path.getsize, reverse=True)
def settle():
    m, d = rounded(A['lat'], A['lon']); bad = m | d; half = np.where(m, 1 / 120, np.where(d, .005, 0)); la, lo, st = move(A['lat'], A['lon'], half); log(f'{m.sum()} on whole arc minutes, {(d & ~m).sum()} more on 0.01 degree: {(st == 1).sum()} moved to buildings, {(st == 2).sum()} marked imprecise')
    # how good is that? Round exact places on purpose, move them the same way, and see how far from the truth they end
    good = np.flatnonzero(~bad); pick = np.random.default_rng(1).choice(good, 100000, replace=False); a, o = la.copy(), lo.copy(); a[pick] = np.round(a[pick] * 60) / 60; o[pick] = np.round(o[pick] * 60) / 60; b2 = half.copy(); b2[pick] = 1 / 120
    off = lambda x, y: np.linalg.norm(xyz(x[pick], y[pick]) - xyz(A['lat'][pick], A['lon'][pick]), axis=1); before = off(a, o); a, o, s2 = move(a, o, b2); after = off(a, o); s2 = s2[pick] == 1
    q = lambda e: [round(float(np.median(e)), 3), round(float((e < .3).mean()), 3), round(float((e < 1).mean()), 3)]; T = [q(before), q(after), q(before[s2]), q(after[s2])]; log('test on 100,000 exact places, rounded on purpose: median km off, share within 300 m, within 1 km. All: rounded', T[0], 'then moved', T[1], f'; only the {s2.mean():.0%} that were moved:', T[2], T[3]); return dict(lat=la, lon=lo, state=st, test=np.array(T))

# ---------- 3 holes
grids = lambda: [np.load(f'{RAW}/built/grid_{k}.npy', mmap_mode='r') for k in 'SV']
def percap():
    """floor space per head in each country: all buildings of the country over all its people"""
    S_, V_ = grids(); tot, pop = np.zeros(len(ALL)), np.zeros(len(ALL))
    for b in range(0, 16384, 1024): s = np.array(S_[b:b + 1024]); r, c = np.nonzero(s); s = s[r, c]; v = s * np.maximum(1, V_[b:b + 1024][r, c] / s / 3); tot += np.bincount(at(90 - (b + r + .5) / 16384 * 180, (c + .5) / 32768 * 360 - 180), v, len(ALL))
    for f in INFO: pop[NUM[ISO[f[0]]]] += float(f[7] or 0)
    ok = (pop > 2e4) & (tot > 0); w = tot[ok].sum() / pop[ok].sum(); return np.where(ok, tot / np.maximum(pop, 1), w).clip(w / 8, w * 8)
def holes():
    la, lo = B['lat'], B['lon']; P = np.load(RAW + '/built/points.npy'); c = at(P[:, 0], P[:, 1]); PC = percap(); people = np.where(P[:, 2] < 0, 1e3, P[:, 2] / PC[c]); real = people >= 50; P, c = P[real], c[real]; Q = xyz(P[:, 0], P[:, 1]); near = cKDTree(xyz(la, lo)).query(Q, workers=4)[0] < 1
    big = np.flatnonzero(A['pop'] > 9000); T = cKDTree(Q)   # a town also covers the land its people fill at 3,000 a square km
    for i, h in zip(big, T.query_ball_point(xyz(la[big], lo[big]), np.sqrt(A['pop'][big].clip(0, 4e7) / 3000 / np.pi), workers=4)): near[h] = True
    sq = lambda a, o: np.minimum((90 - a) * 4, 719).astype(int) * 1440 + np.minimum((o + 180) * 4, 1439).astype(int); s = sq(P[:, 0], P[:, 1]); n, cov, named = np.bincount(s, minlength=720 * 1440), np.bincount(s, near, 720 * 1440), np.bincount(sq(la, lo), minlength=720 * 1440)
    hole = ((n >= 3) & (cov < .25 * n)) | ((n > 0) & (named == 0)); add = np.flatnonzero(hole[s] & ~near); o = add[np.argsort(-np.where(P[add, 2] < 0, 1e9, P[add, 2]), kind='stable')]; Tn = cKDTree(Q[o]); keep = np.ones(len(o), bool)
    for i, h in enumerate(Tn.query_ball_point(Q[o], .6, workers=4)):
        if keep[i]: h = np.array(h); keep[h[h > i]] = False
    o = np.sort(o[keep]); log(f'{real.sum()} patches with 50 people or more, {near.mean():.1%} have a named place; {hole.sum()} squares are holes; {len(o)} settlements without a name added')
    return dict(lat=P[o, 0], lon=P[o, 1], cc=c[o], patches=n.reshape(720, 1440), covered=cov.reshape(720, 1440), named=named.reshape(720, 1440), hole=hole.reshape(720, 1440), percap=PC)

# ---------- 4 size
def share(f):
    c = np.load(f); h = np.maximum(1, c['h'] / 6.); d, i = LAND.query(xyz(c['lat'] / 1e5, c['lon'] / 1e5), distance_upper_bound=3); ok = np.isfinite(d); u, v = np.unique(i[ok], return_inverse=True); return u, np.bincount(v, (c['s'] * 40. * h)[ok])
def size():
    global LAND
    la, lo = np.concatenate([B['lat'], H['lat']]), np.concatenate([B['lon'], H['lon']]); LAND = cKDTree(xyz(la, lo)); F = np.zeros(len(la))
    with Pool(4) as p:
        for u, v in p.imap_unordered(share, CELLS): F[u] += v
    cc = np.concatenate([A['cc'], H['cc']]); est = F / H['percap'][cc]; pop = np.concatenate([A['pop'], np.zeros(len(H['lat']), int)]); cl = lambda p: np.searchsorted(PEOPLE, np.maximum(p, 0), 'right').astype(np.uint8)
    s = cl(np.where((est > 0) & (est < 1), 1, est)); known = pop > 0; k = cl(pop); e = np.abs(s[known].astype(int) - k[known]); log(f'size from buildings against {known.sum()} known populations: same class {(e == 0).mean():.0%}, within one {(e <= 1).mean():.0%}'); return dict(size=np.where(known, k, s).astype(np.uint8), built=s, est=est.astype(np.float32))

# ---------- 5 pack
CAP, NW, SHARE = 8000, 9, [.002, .0045, .01, .022, .05, .1, .2, .35]   # reading time of an area, in names; lower ends of the share classes 1..8
FLOORS = [4.5, 9, 18]; UNIT = 360 / 2 ** 18                             # lower ends (m) of height classes 1..3; one unit is 153 m at the equator
def alphabet(names):
    """symbols by frequency, the capital-to-small pairs, and a Huffman tree over what is really written (small letters at the start of a word)"""
    ch = collections.Counter(names); ch.pop('\n'); low = {c: c.lower() for c in ch if len(c.lower()) == 1 and c.lower() != c and c.lower().upper() == c}
    for l in low.values(): ch.setdefault(l, 1)
    L = [c for c, _ in sorted(ch.items(), key=lambda q: (-q[1], q[0]))]; ix = {c: i + 1 for i, c in enumerate(L)}; ix['\n'] = 0; fold = np.arange(len(L) + 1, dtype=np.uint16)
    for c, l in low.items(): fold[ix[c]] = ix[l]
    gap = np.array([0] + [int(not (c.isalpha() or c.isdigit() or unicodedata.combining(c) or c in "'’‘ʻʼ`")) for c in L], np.uint8); lut = np.zeros(0x110000, np.uint16)
    for c, i in ix.items(): lut[ord(c)] = i
    sym = lut[np.frombuffer(names.encode('utf-32-le'), np.uint32)]; before = np.concatenate([[0], sym[:-1]]); wr = np.where((before == 0) | (gap[before] > 0), fold[sym], sym); n = np.bincount(wr, minlength=len(L) + 1) + 1
    heap = [(int(f), i, (i,)) for i, f in enumerate(n)]; heapq.heapify(heap); depth = np.zeros(len(n), int); k = len(n)
    while len(heap) > 1:
        a, b = heapq.heappop(heap), heapq.heappop(heap)
        for i in a[2] + b[2]: depth[i] += 1
        heapq.heappush(heap, (a[0] + b[0], k, a[2] + b[2])); k += 1
    code = np.zeros(len(n), np.uint32); c = l = 0
    for i in sorted(range(len(n)), key=lambda i: (depth[i], i)): c <<= int(depth[i]) - l; l = int(depth[i]); code[i] = c; c += 1
    return L, sym, fold, gap, depth.astype(np.uint8), code
def coder():
    so = TMP + '/places.so'; subprocess.check_call(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-o', so, REPO + '/pipeline/places.c']); C = ctypes.CDLL(so); C.setup(); C.area.restype = C.grid.restype = ctypes.c_size_t; return C
PTR = lambda a: None if a is None else a.ctypes.data_as(ctypes.c_void_p)
class Pack:
    def __init__(s, cap=CAP):
        s.C = coder(); s.x = np.clip((np.concatenate([B['lon'], H['lon']]) + 180) / UNIT, 0, 2 ** 18 - 1).astype(np.int32); s.y = np.clip((90 - np.concatenate([B['lat'], H['lat']])) / UNIT, 0, 2 ** 17 - 1).astype(np.int32); n, m = len(B['lat']), len(H['lat'])
        s.coarse = np.concatenate([(B['state'] == 2) & rounded(A['lat'], A['lon'])[0], np.zeros(m, bool)]).astype(np.uint8); c = np.flatnonzero(s.coarse); s.x[c] = np.minimum(np.round((A['lon'][c] + 180) * 60).astype(np.int64) * 2 ** 18 // 21600, 2 ** 18 - 1); s.y[c] = np.minimum(np.round((90 - A['lat'][c]) * 60).astype(np.int64) * 2 ** 18 // 21600, 2 ** 17 - 1)
        s.kind = np.concatenate([A['kind'], np.full(m, NONAME, np.uint8)]); s.cc = np.concatenate([A['cc'], H['cc']]).astype(np.uint8); s.state = np.concatenate([B['state'], np.zeros(m, np.uint8)]); s.size = S['size']
        s.L, s.sym, s.fold, s.gap, s.depth, s.code = alphabet(str(A['name']) + '\n'); end = np.flatnonzero(s.sym == 0); s.off = np.concatenate([[0], end + 1, np.zeros(m, int)]).astype(np.int32)[:n + m]; s.work = np.concatenate([np.ones(n), np.full(m, .1)]); s.w0 = np.full(64 * NW, 65536 * 2 // 7 // 16, np.int16)
        s.areas, s.boxes, s.cuts = [], [], []; s.cut(np.arange(n + m), [0, 0, 2 ** 18, 2 ** 17], cap); s.home = [int(np.bincount(s.cc[a]).argmax()) if len(a) else 0 for a in s.areas]
    def cut(s, ix, box, cap):
        w = s.work[ix]
        if w.sum() <= cap: s.areas.append(ix); s.boxes.append(box); s.cuts.append(0xffffffff); return
        ax = int(np.ptp(s.x[ix]) * np.cos(np.radians(90 - s.y[ix].mean() * UNIT)) < np.ptp(s.y[ix])); v = (s.y if ax else s.x)[ix]; o = np.argsort(v, kind='stable'); mid = int(v[o[np.searchsorted(np.cumsum(w[o]), w.sum() / 2)]]); k = v < mid
        if not k.any(): mid += 1; k = v < mid
        s.cuts.append(ax << 31 | mid); x, y, W, h = box; s.cut(ix[k], [x, y, W, mid - y] if ax else [x, y, mid - x, h], cap); s.cut(ix[~k], [x, mid, W, y + h - mid] if ax else [mid, y, x + W - mid, h], cap)
    def model(s, old=None):
        m = np.empty(s.C.msize(), np.uint8)
        if old is None: s.C.start(PTR(m), PTR(s.w0))
        else: m[:] = old
        return m
    def write(s, i, m, stat=None):
        """one area with (and into) the model m: bytes, the order of its places, and the bytes that positions, kinds and names end at"""
        ix = s.areas[i]; n = len(ix); k = [np.ascontiguousarray(v[ix]) for v in (s.x, s.y, s.kind, s.cc, s.state, s.size, s.coarse)]; off = s.off[ix]; out = np.empty(n * 40 + 4096, np.uint8); order = np.empty(n, np.int32); part = np.zeros(3, np.uint64); box = np.array(s.boxes[i] + [s.home[i]], np.int32)
        z = s.C.area(PTR(m), *map(PTR, k), PTR(s.sym), PTR(off), n, PTR(box), PTR(s.fold), PTR(s.code), PTR(s.depth), PTR(s.gap), PTR(out), PTR(order), PTR(part), *(map(PTR, stat) if stat else (None, None))); return out[:z].tobytes(), ix[order], part.astype(int)
    def learn(s, pick):
        """starting weights: the average over some areas"""
        for _ in range(2):
            def one(i): t = (np.zeros(64, np.int64), np.zeros(64 * NW)); s.write(i, s.model(), t); return t
            with ThreadPoolExecutor(4) as ex: R = list(ex.map(one, pick))
            n = sum(r[0] for r in R).repeat(NW); w = sum(r[1] for r in R); s.w0 = np.where(n > 0, np.round(w / np.maximum(n, 1) / 16), s.w0).astype(np.int16)
def write_grid(C):
    """cells of 2 x 2 in the sums (2.4 km at the equator), tiles of 256 x 256 cells, 32 rows of 64; also the mean share of each class"""
    S_, V_ = grids(); out = []; tot, num = np.zeros(len(SHARE) + 1), np.zeros(len(SHARE) + 1); two = lambda a: np.array(a).reshape(256, 2, 16384, 2).sum((1, 3))
    for r in range(32):
        lat = 90 - (np.arange(r * 256, r * 256 + 256) + .5) / 8192 * 180; cell = (np.radians(180 / 8192) * 6371008.8) ** 2 * np.cos(np.radians(lat)); s, v = two(S_[r * 512:r * 512 + 512]), two(V_[r * 512:r * 512 + 512]); sh = s / cell[:, None]; c = np.searchsorted(SHARE, sh.ravel(), 'right').astype(np.uint8); tot += np.bincount(c, sh.ravel(), len(tot)); num += np.bincount(c, minlength=len(tot)); c = c.reshape(sh.shape)
        h = np.where(c > 0, np.searchsorted(FLOORS, (v / np.maximum(s, 1)).ravel(), 'right').reshape(sh.shape), 0).astype(np.uint8)
        for q in range(64): a, b = (np.ascontiguousarray(m[:, q * 256:q * 256 + 256]) for m in (c, h)); buf = np.empty(131072, np.uint8); out.append(buf[:C.grid(PTR(a), PTR(b), 256, PTR(buf))].tobytes() if a.any() else b'')
    return out, [0] + [round(float(t), 4) for t in tot[1:] / np.maximum(num[1:], 1)]
def keys(P, near):
    """Which areas teach the others? Try, for each area, up to 2 x near neighbours in the same country (or, without any, the nearest areas); then choose the set of
    teachers that makes the file smallest. A teacher is itself written without one, so opening an area never needs more than one other"""
    n = len(P.areas); cand = {i: ([k for k in sorted(range(max(0, i - 3 * near), min(n, i + 3 * near + 1)), key=lambda k: abs(k - i)) if k != i and P.home[k] == P.home[i]] or [k for k in range(max(0, i - 3), min(n, i + 4)) if k != i])[:2 * near] for i in range(n)}
    back = collections.defaultdict(list); [back[k].append(i) for i in cand for k in cand[i]]
    def alone(k):
        m = P.model(); c = len(P.write(k, m)[0]); return k, c, {i: len(P.write(i, P.model(m))[0]) for i in back[k]}
    with ThreadPoolExecutor(4) as ex: R = list(ex.map(alone, range(n)))
    own = np.array([r[1] for r in R]); cost = {k: c for k, _, c in R}; best = own.copy(); key = np.arange(n); chosen = set()
    while True:   # greedy: add the teacher that saves most
        g = {k: sum(max(0, best[i] - c) for i, c in cost[k].items() if i not in chosen) - (own[k] - best[k]) for k in range(n) if k not in chosen}
        k = max(g, key=g.get)
        if g[k] <= 0: break
        chosen.add(k); key[k] = k; best[k] = own[k]
        for i, c in cost[k].items():
            if i not in chosen and c < best[i]: best[i] = c; key[i] = k
    while True:   # drop teachers that no longer pay
        drop = None
        for k in sorted(chosen):
            others = lambda i: min([(cost[q][i], q) for q in chosen if q != k and i in cost[q]] or [(own[i], i)]); pupils = [i for i in range(n) if key[i] == k and i != k]; d = min(0, others(k)[0] - own[k]) + sum(others(i)[0] - best[i] for i in pupils)
            if d < 0: drop = k; break
        if drop is None: break
        chosen.discard(drop)
        for i in pupils + [drop]: best[i], key[i] = others(i)
    return key, int(own.sum()), int(best.sum())
def canon(P, ix):
    """what an area must read back as, for its checksum: every number and name, in order"""
    N = P.names; b = b''.join(struct.pack('<iiBBBB', P.x[i], P.y[i], P.kind[i], P.size[i], P.state[i], P.cc[i]) + (N[i].encode() if i < len(N) else b'') + b'\n' for i in ix.tolist()); return zlib.crc32(b)
def pack(cap=CAP, near=20, grid=None):
    P = Pack(cap); P.names = str(A['name']).split('\n'); n = len(P.areas); P.learn(np.random.default_rng(3).choice(n, min(n, 40), replace=False)); log(n, 'areas'); key, own, best = keys(P, near); log(f'places alone {own:,} bytes, with {len(set(key.tolist()))} key areas {best:,}')
    def one(i):
        m = P.model()
        if key[i] != i: P.write(int(key[i]), m)
        b, ix, part = P.write(i, m); return b, canon(P, ix), part, ix
    with ThreadPoolExecutor(4) as ex: R = list(ex.map(one, range(n)))
    g, mean = grid or write_grid(P.C); log(f'grid of built-up land {sum(map(len, g)):,} bytes')
    f = [[int(a), int(b)] for a, b in enumerate(P.fold) if a != b]; info = dict(source='GeoNames, CC BY 4.0; GHSL R2023A, European Commission JRC, CC BY 4.0', places=len(A['lat']), unnamed=len(H['lat']), countries=ALL, areas=n, grid=0, share=mean, floors_m=FLOORS, letters=''.join(P.L), depth=''.join(np.base_repr(d, 36).lower() for d in P.depth), fold=sum(f, []), gaps=np.flatnonzero(P.gap).tolist(), weights=P.w0.tolist())
    def head(at):
        info['grid'] = at + sum(len(r[0]) for r in R); j = json.dumps(info, ensure_ascii=False, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); o, d = at, b''
        for i, r in enumerate(R): d += struct.pack('<IHHII', o, len(r[3]), key[i], P.home[i], r[1]); o += len(r[0])
        d += struct.pack(f'<{len(P.cuts)}I', *P.cuts); t = [o]
        for b in g: t.append(t[-1] + len(b))
        d += struct.pack(f'<{len(t)}I', *t); return struct.pack('<4sII', b'PLC1', len(j), 12 + len(j) + len(d)) + j + d
    h = head(0)
    while len(h) != len(head(len(h))): h = head(len(h))
    h = head(len(h)); z = h + b''.join(r[0] for r in R) + b''.join(g); p = sum(r[2] - np.array([0, *r[2][:2]]) for r in R); log(f'positions {p[0]:,}, kinds and sizes {p[1]:,}, names {p[2]:,}, head {len(h):,}, all {len(z):,} bytes'); return z, P, R

# ---------- report: names in the local script
BLOCKS = dict(Arab=((0x600, 0x6ff), (0x750, 0x77f), (0xfb50, 0xfdff), (0xfe70, 0xfeff)), Cyrl=((0x400, 0x52f),), Grek=((0x370, 0x3ff), (0x1f00, 0x1fff)), Hebr=((0x590, 0x5ff),), Armn=((0x530, 0x58f),), Geor=((0x10a0, 0x10ff), (0x1c90, 0x1cbf)), Ethi=((0x1200, 0x139f),), Deva=((0x900, 0x97f),), Beng=((0x980, 0x9ff),), Guru=((0xa00, 0xa7f),), Gujr=((0xa80, 0xaff),), Orya=((0xb00, 0xb7f),), Taml=((0xb80, 0xbff),), Telu=((0xc00, 0xc7f),), Knda=((0xc80, 0xcff),), Mlym=((0xd00, 0xd7f),), Sinh=((0xd80, 0xdff),), Thai=((0xe00, 0xe7f),), Laoo=((0xe80, 0xeff),), Tibt=((0xf00, 0xfff),), Mymr=((0x1000, 0x109f),), Khmr=((0x1780, 0x17ff),), Thaa=((0x780, 0x7bf),), Olck=((0x1c50, 0x1c7f),), Mtei=((0xabc0, 0xabff),), Hang=((0xac00, 0xd7af), (0x1100, 0x11ff)), Kana=((0x3040, 0x30ff),), Hani=((0x3400, 0x9fff), (0xf900, 0xfaff), (0x20000, 0x323af)))
LOCAL = {**{c: ['Arab'] for c in 'ARE AFG BHR DZA EGY SAH IRN IRQ JOR KWT LBN LBY MAR MRT OMN PAK PSX QAT SAU SDN SYR TUN YEM DJI COM TCD'.split()}, **{c: ['Cyrl'] for c in 'BGR BLR RUS UKR SRB MKD KAZ KGZ TJK MNG MNE BIH'.split()}, 'GRC': ['Grek'], 'CYP': ['Grek'], 'GEO': ['Geor'], 'ARM': ['Armn'], 'ISR': ['Hebr', 'Arab'], 'ETH': ['Ethi'], 'ERI': ['Ethi', 'Arab'],
    'IND': ['Deva', 'Beng', 'Guru', 'Gujr', 'Orya', 'Taml', 'Telu', 'Knda', 'Mlym', 'Arab', 'Olck', 'Mtei', 'Tibt'], 'NPL': ['Deva'], 'BGD': ['Beng'], 'LKA': ['Sinh', 'Taml'], 'MMR': ['Mymr'], 'THA': ['Thai'], 'KHM': ['Khmr'], 'LAO': ['Laoo'], 'MDV': ['Thaa'], 'BTN': ['Tibt'], 'CHN': ['Hani', 'Tibt', 'Arab'], 'TWN': ['Hani'], 'HKG': ['Hani'], 'MAC': ['Hani'], 'JPN': ['Hani', 'Kana'], 'KOR': ['Hang'], 'PRK': ['Hang']}
def scripts(t):
    r = set()
    for ch in t:
        o = ord(ch)
        if o >= 0x370:
            for k, v in BLOCKS.items():
                if any(a <= o <= b for a, b in v): r.add(k); break
    return r
def local():
    """per place: is there a current name in the local script, in the main file or among the alternate names? And a link to Wikidata, which has more?"""
    n = len(A['lat']); want = {NUM[c]: set(v) for c, v in LOCAL.items()}; cc = A['cc'].tolist(); at_ = {int(g): i for i, g in enumerate(A['id'])}; main, alt, wd = np.zeros(n, bool), np.zeros(n, bool), np.zeros(n, bool); seen = collections.Counter(); had = set()
    for i, t in enumerate(str(A['name']).split('\n')):
        if not t.isascii() and cc[i] in want and scripts(t) & want[cc[i]]: main[i] = True
    for l in io.TextIOWrapper(zipfile.ZipFile(RAW + '/geonames/alternateNamesV2.zip').open('alternateNamesV2.txt'), encoding='utf8', newline='\n'):
        f = l.split('\t'); i = at_.get(int(f[1]))
        if i is None: continue
        if f[2] == 'wkdt': wd[i] = True; continue
        if f[2] in ('link', 'post', 'iata', 'icao', 'faac', 'abbr', 'unlc', 'phon', 'piny') or f[7].strip() == '1' or f[3].isascii() or cc[i] not in want: continue
        for k in scripts(f[3]) & want[cc[i]]:
            alt[i] = True
            if (i, k) not in had: had.add((i, k)); seen[ALL[cc[i]], k] += 1
    log('names in the local script:', int((main | alt).sum())); return dict(main=main, alt=alt, wikidata=wd, seen=np.array(json.dumps({' '.join(k): v for k, v in seen.items()})))

if __name__ == '__main__':
    os.makedirs(TMP, exist_ok=True); A = step('1_load', load); B = step('2_settle', settle); H = step('3_holes', holes); S = step('4_size', size); N = step('5_local', local)
    if len(sys.argv) > 3: exec(open(sys.argv[3]).read()); sys.exit()   # try something on the finished steps
    open(OUT + '/places.bin', 'wb').write(pack()[0])
