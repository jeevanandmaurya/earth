"""Builds web/assets/roads. MAP_WORK=folder python build.py nets | match | pack | write, then recheck, ask (after check_roads.py), pack, write again     (cells="cx,cy cx,cy" limits the first and third step)
nets: every cell cleaned (work/w/net). match: what crosses a border gets one position for both sides. pack: steps, sides, bridges; what is over the limit goes back in; tested on what the app would draw. write: files."""
import sys, os, json, math, time, ctypes, subprocess, pickle, base64, gzip, struct, collections, zlib, numpy as np, shapely
from numba import njit; from multiprocessing import Pool; from scipy.spatial import cKDTree; from scipy.optimize import linear_sum_assignment
import net; g = net.g; S = g.SIZE; W = g.WORK; HERE = os.path.dirname(os.path.abspath(__file__)); SO = W + '/work/roads.so'; LIM = 50; APART = [0, 10, 20, 30, 42, 60]; OUT = HERE + '/../../web/assets/roads'; START = W + '/work/start_1_50_4.npy'; TICKS = 8192
P = lambda kind, c: f'{W}/work/w/{kind}/{c[0]}_{c[1]}.pkl'
def save(f, v): pickle.dump(v, open(f + '.tmp', 'wb'), 4); os.rename(f + '.tmp', f)
def read(f): return pickle.load(open(f, 'rb'))
def cells():
    if os.environ.get('cells'): return [tuple(map(int, c.split(','))) for c in os.environ['cells'].split()]
    f = W + '/work/w/cells.npy'
    if not os.path.exists(f):                                                    # a cell a road only passes through counts too
        I = g.index(); m = np.flatnonzero(I['cl'] < 4); b = np.asarray(I['b'][m], float); n = np.zeros((96, 192), int); x0, x1, y0, y1 = [np.clip(np.floor(v / S).astype(int), 0, h - 1) for v, h in ((b[:, 0] + 180, 192), (b[:, 2] + 180, 192), (90 - b[:, 3], 96), (90 - b[:, 1], 96))]; one = (x0 == x1) & (y0 == y1); np.add.at(n, (y0[one], x0[one]), 1)
        for i in np.flatnonzero(~one): n[y0[i]:y1[i] + 1, x0[i]:x1[i] + 1] += 1
        np.save(f, n)
    n = np.load(f); y, x = np.nonzero(n); o = np.argsort(-n[y, x]); return [(int(x[i]), int(y[i])) for i in o]
def do_net(c):
    f = P('net', c); t = time.time()
    if not os.path.exists(f): save(f, net.build(*c))
    return c, time.time() - t
# ---- borders
def ticks(e, lat): return TICKS // 2 if e > 1 and abs(lat) > 60 else TICKS
def pair(a, b, k, L):
    """crossings (share, class, gap, inwards) of the two sides of one border, L metres long -> {i: tick}, {j: tick}, number that found nobody"""
    A, B, un = {}, {}, 0
    for reach in (3, 20, 95):                                                    # the same line; the same line folded a little differently; the other side of a divided road
        for cl in range(4):
            i = [q for q in range(len(a)) if q not in A and a[q][1] == cl]; j = [q for q in range(len(b)) if q not in B and b[q][1] == cl]
            if not i or not j: continue
            d = np.abs(np.array([a[q][0] for q in i])[:, None] - np.array([b[q][0] for q in j])[None]) * L; ok = d <= reach
            if reach == 95: ok &= np.array([[a[p][2] > 0 or b[q][2] > 0 for q in j] for p in i])
            r, s = linear_sum_assignment(np.where(ok, d, 1e6))
            for p, q in zip(r, s):
                if not ok[p, q]: continue
                x, y = a[i[p]][0], b[j[q]][0]
                if d[p, q] <= 20: x = y = (x + y) / 2
                A[i[p]] = round(x * k); B[j[q]] = round(y * k)
    return A, B, len(a) + len(b) - len(A) - len(B)
def match():
    have = {c for c in cells() if os.path.exists(P('net', c))}; N = {}; tot = lost = 0; T = collections.defaultdict(dict); miss = []; other = 0; RN = {}
    for c in have:
        n = read(P('net', c)); N[c] = [x for x in n['X']] if n else []; at = {v: q[4] for q in n['E'] for v in q[:2]} if n else {}; RN[c] = {x[0]: at[x[0]] for x in N[c]}
    for (cx, cy) in have:
        for (e, f, o) in ((1, 0, ((cx + 1) % 192, cy)), (2, 3, (cx, cy + 1))):
            lat = 90 - (cy + 1) * S; a = [x for x in N[cx, cy] if x[1] == e]; b = [x for x in N.get(o, []) if x[1] == f]; k = ticks(e, lat); L = S * g.R * (math.cos(math.radians(lat)) if e == 2 else 1); A, B, un = pair([x[2:] for x in a], [x[2:] for x in b], k, L); tot += len(a) + len(b); lost += un; other += 0 if o in have or not os.environ.get('cells') else un
            if un and (o in have or not os.environ.get('cells')): miss.append(((cx, cy), o, un))
            for u, v, mine, his, ed in ((a, b, (cx, cy), o, f), (b, a, o, (cx, cy), e)):   # nobody within 95 m: the other side folded this road into another before the border. It gets a short end of its own there (reach)
                for x in u:
                    if his in have and x[0] not in T.get(mine, {}) and (A if mine == (cx, cy) else B).get([y[0] for y in u].index(x[0])) is None and min([abs(x[2] - y[2]) * L for y in v] or [9e9]) >= 95: T[mine][x[0]] = (x[1], round(x[2] * k)); T[his].setdefault('+', []).append((ed, x[2], round(x[2] * k), int(x[3]), RN[mine][x[0]]))
            for i, t in A.items(): T[cx, cy][a[i][0]] = (e, t)
            for i, t in B.items(): T[o][b[i][0]] = (f, t)
    save(W + '/work/w/ticks.pkl', dict(T)); print(json.dumps(dict(crossings=tot // 2, ends_beside_cells_not_built=other, ends_without_partner=lost, share_met=round(1 - lost / max(1, tot), 5), worst=sorted(miss, key=lambda m: -m[2])[:5])), flush=True)
# ---- packing
LIB = None; DEC = None; TT = None
def lib():
    global LIB
    if LIB is None: LIB = ctypes.CDLL(SO); LIB.prime(24)
    return LIB
def prime():
    L = lib(); s = np.load(START); ctypes.memmove(ctypes.addressof((ctypes.c_double * 16384).in_dll(L, 'SEEN')), s.ctypes.data, 16384 * 8); L.prime(24); L.clear(); L.tables(12); return L
def scale(box): m = math.radians((box[1] + box[3]) / 2); w = math.radians(min(abs(box[1]), abs(box[3])) if box[1] * box[3] > 0 else 0); return 16 / LIM * max(1, math.cos(w) / math.cos(m)) * 1.006
def size(cy): b = net.box_of(0, cy); s = scale(b); k = math.cos(math.radians((b[1] + b[3]) / 2)); return int(S * g.R * k * s), int(S * g.R * s), s
def gapclass(d): return 0 if d <= 0 else 1 + int(np.searchsorted([15, 25, 35, 50], d))
def encode(xy, E, cy):
    L = prime(); w, h, s = size(cy); o = np.array([w / s / 2, h / s / 2]); refs = {'': 0}; at, en, st, Q = [], [], [0], []
    for a, b, p, c, r, d in E: refs.setdefault(r, len(refs)); at.append([c, refs[r], gapclass(d)]); en.append([a, b]); Q.append((p + o) * s); st.append(st[-1] + len(p))
    Q = np.ascontiguousarray(np.concatenate(Q)); X = np.ascontiguousarray((np.array(xy) + o) * s); at, en, st = [np.array(v, np.int32) for v in (at, en, st)]; out = np.empty(len(Q) * 24 + 65536, np.uint8); nr = np.empty(len(E) + 1, np.int32); stat = np.zeros(4, np.int32); q = lambda v: v.ctypes.data_as(ctypes.c_void_p)
    n = L.encode(1, len(X), q(X), len(E), q(en), q(at), q(st), q(Q), w, h, ctypes.c_double(16.), len(refs), q(out), q(nr), q(stat)); names = {v: r for r, v in refs.items()}; return out[:n].tobytes(), [names[i] for i in nr[:stat[1]].tolist()]
def startfile():
    f = W + '/work/w/start.bin'
    if not os.path.exists(f): L = prime(); open(f, 'wb').write(bytes((ctypes.c_uint32 * 8192).in_dll(L, 'START')))
    return f
def regen(cy, **k):
    global DEC
    if DEC is None: DEC = subprocess.Popen(['node', '--max-old-space-size=1500', HERE + '/dec.mjs', startfile()], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    w, h, s = size(cy); q = dict(W=w, H=h, north=90 - cy * S, **{n: base64.b64encode(v).decode() for n, v in k.items() if v is not None}); DEC.stdin.write((json.dumps(q) + '\n').encode()); DEC.stdin.flush(); return json.loads(DEC.stdout.readline())
def vary(v):
    o = bytearray()
    while v > 127: o.append(v & 127 | 128); v >>= 7
    o.append(v); return bytes(o)
def pts(p, w, h): p = np.array(p, float).reshape(-1, 2); return (p / [w, h] - .5)
def segs(L): return shapely.STRtree(shapely.linestrings(np.stack([np.concatenate([p[:-1] for p in L]), np.concatenate([p[1:] for p in L])], 1)))        # every straight piece by itself: a tree of long lines is slow to ask
def every(p):
    """points at most 15 m apart, with all corners"""
    d = np.hypot(*(p[1:] - p[:-1]).T); n = np.maximum(1, np.ceil(d / 15).astype(int)); i = np.repeat(np.arange(len(d)), n); t = np.arange(len(i)) - np.repeat(np.cumsum(n) - n, n); return np.concatenate([p[i] + (p[i + 1] - p[i]) * (t / n[i])[:, None], p[-1:]])
C_ = 64.
@njit(cache=True)
def fill(a, b, x0, y0, nx, ny):
    """which straight pieces touch which 64 m square: start[square] .. start[square + 1] in item"""
    n = np.zeros(nx * ny + 1, np.int64)
    for turn in range(2):
        if turn: s = np.cumsum(n); st = np.concatenate((np.zeros(1, np.int64), s[:-1])); it = np.empty(s[-1], np.int32); at = st.copy()
        for i in range(len(a)):
            x, y, ex, ey = a[i, 0], a[i, 1], b[i, 0] - a[i, 0], b[i, 1] - a[i, 1]; k = max(1, int(np.ceil(np.sqrt(ex * ex + ey * ey) / 32.))); last = -1
            for q in range(k + 1):
                c = min(ny - 1, max(0, int((y + ey * q / k - y0) / C_))) * nx + min(nx - 1, max(0, int((x + ex * q / k - x0) / C_)))
                if c == last: continue
                last = c
                if turn: it[at[c]] = i; at[c] += 1
                else: n[c] += 1
    return st, it
def grid(L):
    a, b = np.concatenate([p[:-1] for p in L]), np.concatenate([p[1:] for p in L]); lo = np.minimum(a.min(0), b.min(0)); hi = np.maximum(a.max(0), b.max(0)); nx, ny = (int(v) + 1 for v in (hi - lo) / C_); return (a, b, lo[0], lo[1], nx, ny, *fill(a, b, lo[0], lo[1], nx, ny))
@njit(cache=True)
def near(P, a, b, x0, y0, nx, ny, st, it):
    """distance of each point to the nearest piece, 64 at most (a piece is looked for in the 5 x 5 squares around, so a square passed only at its corner does not matter)"""
    out = np.empty(len(P))
    for i in range(len(P)):
        x, y = P[i, 0], P[i, 1]; m = C_ * C_; cx, cy = int(np.floor((x - x0) / C_)), int(np.floor((y - y0) / C_))
        for ring in range(3):
            if ring == 2 and m < (C_ * .8) ** 2: break
            for v in range(max(0, cy - ring), min(ny, cy + ring + 1)):
                for u in range(max(0, cx - ring), min(nx, cx + ring + 1)):
                    if max(abs(u - cx), abs(v - cy)) != ring: continue
                    for k in range(st[v * nx + u], st[v * nx + u + 1]):
                        j = it[k]; px, py, ex, ey = x - a[j, 0], y - a[j, 1], b[j, 0] - a[j, 0], b[j, 1] - a[j, 1]; l = ex * ex + ey * ey; t = min(1., max(0., (px * ex + py * ey) / l)) if l > 0 else 0.; px -= ex * t; py -= ey * t; l = px * px + py * py
                        if l < m: m = l
        out[i] = np.sqrt(m)
    return out
def nearest(P, L): return near(P, *grid(L))
def tie(xy, E, new, keep=()):
    """puts pieces of the real map back in, both ends joined to the nearest line within 100 m, so that they are part of the network. keep: ends at the border of the cell; they stay loose, what arrives there joins 40 m further in"""
    L = shapely.linestrings(np.concatenate([e[2] for e in E]), indices=np.repeat(np.arange(len(E)), [len(e[2]) for e in E])); P = shapely.points(np.array([q for p, _, _ in new for q in (p[0], p[-1])])); (a, b), d = shapely.STRtree(L).query_nearest(P, max_distance=100., return_distance=True, all_matches=False); cut = collections.defaultdict(list); node = {}; gone = set(); more = []
    for q, t in zip(a, b): cut[int(t)].append((float(shapely.line_locate_point(L[t], P[q])), int(q)))
    for t, l in cut.items():
        e = E[t]; sp = np.concatenate([[0], np.cumsum(np.hypot(*(e[2][1:] - e[2][:-1]).T))]); v, pa, sa = e[0], [e[2][0]], 0.; gone.add(t)
        if sp[-1] > 90 or (e[0] in keep) != (e[1] in keep): m = min(40., sp[-1]); lo, hi = m if e[0] in keep else 0., sp[-1] - (m if e[1] in keep else 0.); l = [(min(hi, max(lo, s_)), q) for s_, q in l]
        for s_, q in sorted(l):
            if s_ <= sa + 5: m = v
            elif s_ >= sp[-1] - 5: m = e[1]
            else: p = np.array(shapely.line_interpolate_point(L[t], s_).coords[0]); xy.append(tuple(p)); m = len(xy) - 1; more.append([v, m, np.array(pa + [x for x, z in zip(e[2], sp) if sa < z < s_] + [p]), *e[3:]]); v, pa, sa = m, [p], s_
            node[q] = m
        more.append([v, e[1], np.array(pa + [x for x, z in zip(e[2], sp) if z > sa]), *e[3:]])
    out = [e for i, e in enumerate(E) if i not in gone] + more
    for i, (p, c, r) in enumerate(new):
        v = [node.get(2 * i), node.get(2 * i + 1)]
        for k in (0, 1):
            if v[k] is None: xy.append(tuple(p[-k])); v[k] = len(xy) - 1
            elif np.hypot(*(np.array(xy[v[k]]) - p[-k])) > .01: p = np.concatenate([p, [xy[v[1]]]]) if k else np.concatenate([[xy[v[0]]], p])
        out.append([v[0], v[1], p, c, r, 0.])
    return out
def reach(xy, E, more, true, F, C, RF, keep):
    """more: roads of the neighbour that arrive at the border where this cell has no end: (edge, share, tick, class, number). Each gets one, joined to the nearest line; if that is over 100 m away, along the real road until it is near"""
    border = []; n = g.Net(); n.xy = xy; n.E = E; cut = collections.defaultdict(list); L = shapely.linestrings(np.concatenate([e[2] for e in E]), indices=np.repeat(np.arange(len(E)), [len(e[2]) for e in E])); tree = shapely.STRtree(L)
    def tie_(v): i = int(tree.nearest(shapely.Point(xy[v]))); p = shapely.Point(xy[v]); ok = L[i].distance(p) <= 100; l = L[i].length; m = 40. if l > 90 else l if (E[i][0] in keep) != (E[i][1] in keep) else 0.; cut[i].append((min(l - m * (E[i][1] in keep), max(m * (E[i][0] in keep), float(shapely.line_locate_point(L[i], p)))), v)) if ok else None; return ok
    for ed, share, tick, c, r in more:
        x = (share - .5) * F[0 if ed > 1 else 1]; q = np.array([(-F[0] / 2, x), (F[0] / 2, x), (x, -F[1] / 2), (x, F[1] / 2)][ed]); xy.append(tuple(q)); v = len(xy) - 1; border.append((v, ed, tick))
        if tie_(v): continue
        w, i = min(((t if a == 0 else t[::-1], i) for i, t in enumerate(true) for a in (0, -1)), key=lambda t: np.hypot(*(t[0][0] - q))); c, r = (int(C[i]), RF[i]) if c is None else (c, r)
        if np.hypot(*(w[0] - q)) > 5: border.pop(); continue
        p, _, _ = g.dense(w, 20.); d = shapely.distance(shapely.points(p), shapely.union_all(L[tree.query(shapely.linestrings(p), predicate='dwithin', distance=100.)])) if len(tree.query(shapely.linestrings(p), predicate='dwithin', distance=100.)) else np.full(len(p), 9e9); z = np.flatnonzero(d < 60); p = p[:z[0] + 1] if len(z) else p
        if len(p) > 1: xy.append(tuple(p[-1])); n.E = [*n.E, [v, len(xy) - 1, np.concatenate([[q], p[1:]]), c, r, 0.]]; tie_(len(xy) - 1)
        else: border.pop()
    g.attach(n, cut, L); return [e for e in n.E if len(e[2]) > 1], border
def between(A, cut, er, bad, L):
    """the real road between two test points, every half metre, wherever it could be over the limit"""
    d = np.hypot(*(A[1:] - A[:-1]).T); m = np.maximum(er[1:], er[:-1]) + d / 2 > 50.2; m[cut[1:-1] - 1] = False; i = np.flatnonzero(m)
    if not len(i): return
    k = np.maximum(1, np.ceil(d[i] / .5)).astype(int); j = np.repeat(i, k); t = (np.arange(len(j)) - np.repeat(np.cumsum(k) - k, k) + .5) / np.repeat(k, k); e = nearest(A[j] + (A[j + 1] - A[j]) * t[:, None], L); q = j[e > 50.2]; bad[q] = True; bad[q + 1] = True
def recheck(c):
    """a finished cell tested again with between(); a cell that fails is thrown away and packed anew"""
    f = P('pack', c); z = read(f); cy = c[1]
    if not z['main']: return 0
    w, h, s = size(cy); k = math.cos(math.radians(90 - (cy + .5) * S)); F = np.array([S * g.R * k, S * g.R]); box = net.box_of(*c); org = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]); al = [every((q - org) * [g.R * k, g.R]) for q in net.load(box)[0]]; cut = np.concatenate([[0], np.cumsum([len(q) for q in al])]); A = np.concatenate(al); L = [pts(o[6], w, h) * F for o in regen(cy, src=z['main'], edge=z['edge'], side=z['side'])['out']]; er = nearest(A, L); bad = er > 49.9; between(A, cut, er, bad, L)
    if bad.any(): os.remove(f)
    return int(bad.any())
def ask():
    """border ends that the finished files leave without a partner, as pipeline/check_roads.py saw them, are asked of the neighbour; real crossings that nobody drew, of both. Those cells are packed anew"""
    T = read(W + '/work/w/ticks.pkl'); T = collections.defaultdict(dict, T); C = {c: read(f'{W}/work/w/check/{c[0]}_{c[1]}.pkl') for c in cells() if os.path.exists(f'{W}/work/w/check/{c[0]}_{c[1]}.pkl')}; again = set(); n = [0, 0]
    def put(c, e, v, k, L):
        l = T[c].setdefault('+', [])
        if not any(q[0] == e and abs(q[1] - v) * L < 60 for q in l) and not any(q[0] == e and abs(q[1] / k - v) * L < 60 for i, q in T[c].items() if i != '+'): l.append((e, v, round(v * k), None, '')); again.add(c); return 1
        return 0
    for (cx, cy), r in C.items():
        for e, f, o in ((1, 0, ((cx + 1) % 192, cy)), (2, 3, (cx, cy + 1))):
            q = C.get(o)
            if not q or 'ends' not in r or 'ends' not in q: continue
            lat = 90 - (cy + 1) * S; L = S * g.R * (math.cos(math.radians(lat)) if e == 2 else 1); k = ticks(e, lat); far = lambda v, l: not len(l) or np.abs(np.array(l) - v).min() * L >= 80; a, b = r['ends'][e], q['ends'][f]; real = r['real'][e] + q['real'][f]
            for mine, his, c, ed in ((a, b, o, f), (b, a, (cx, cy), e)):
                for v in mine:
                    if far(v, his) and not far(v, real): n[0] += put(c, ed, v, k, L)
            for v in r['real'][e]:
                if far(v, a) or far(v, b): n[1] += (put((cx, cy), e, v, k, L) if far(v, a) else 0) + (put(o, f, v, k, L) if far(v, b) else 0)
    save(W + '/work/w/ticks.pkl', dict(T)); [os.remove(P('pack', c)) for c in again if os.path.exists(P('pack', c))]; print(json.dumps(dict(asked_for_ends=n[0], asked_for_crossings=n[1], cells=len(again))))
def do_pack(c):
    global TT
    t0 = time.time(); f = P('pack', c)
    if os.path.exists(f): return read(f)['fact']
    if TT is None: TT = read(W + '/work/w/ticks.pkl')
    n = read(P('net', c)); cx, cy = c
    if not n or not n['E']: r = dict(main=b'', refs=[], edge=b'', side=b'', span=b'', fact=dict(c=c, n=0, km=0)); save(f, r); return r['fact']
    w, h, s = size(cy); k = n['k']; F = np.array([S * g.R * k, S * g.R]); box = net.box_of(*c); org = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]); G, C, RF = net.load(box); true = [(q - org) * [g.R * k, g.R] for q in G]; al = [every(q) for q in true]; cut = np.concatenate([[0], np.cumsum([len(q) for q in al])]); A = np.concatenate(al); Ap = shapely.points(A); raw = grid(true)
    xy, E = list(map(tuple, n['xy'])), list(n['E']); tick = dict(TT.get(c, {})); more = tick.pop('+', []); extra = 0; best = None; border = [(v, e, t) for v, (e, t) in tick.items()]
    if more: E, b = reach(xy, E, more, true, F, C, RF, set(tick)); border += b
    for turn in range(9):
        main, refs = encode(xy, E, cy); d = regen(cy, src=main); lo = d['loose']; edge = np.zeros(len(lo) + 1, np.uint8); missed = 0
        for e in range(4):                                                       # which loose end is which crossing
            i = [q for q, l in enumerate(lo) if l[1] == e]; j = [q for q in border if q[1] == e]
            if not j: continue
            if not i: missed += len(j); continue
            a = pts([z for q in i for z in (d['x'][lo[q][0]], d['y'][lo[q][0]])], w, h) * F; b = np.array([xy[q[0]] for q in j]); D = np.hypot(*(a[:, None] - b[None]).transpose(2, 0, 1)); ca = {}
            for l in d['lines']: ca[l[0]] = l[2]; ca[l[1]] = l[2]
            r, q = linear_sum_assignment(np.where(D < 90, D, 1e6)); missed += len(j) - int((D[r, q] < 90).sum())
            for y, z in zip(r, q):
                if D[y, z] >= 90: continue
                v = j[z][2] - lo[i[y]][3] + 8
                if 1 <= v <= 15: edge[i[y]] = v
                else: missed += 1
        eb = (edge[0::2][:len(lo) // 2 + 1] | np.r_[edge[1::2], 0][:len(edge[0::2])] << 4).astype(np.uint8).tobytes()
        d = regen(cy, src=main, edge=eb); L = [l for l in d['lines'] if len(l[5]) >= 4]; bits = []                       # the side of the second carriageway: where the real roads are
        for l in L:
            if not l[4]: continue
            p = pts(l[5], w, h) * F; q, u, _ = g.dense(p, 60.); o = np.c_[-u[:, 1], u[:, 0]] * APART[l[4]]; q, o = (q[1:-1], o[1:-1]) if len(q) > 4 else (q, o); e = [near(q + z * o, *raw).sum() for z in (1, -1)]; bits.append(e[0] <= e[1])
        side = np.packbits(np.array(bits, np.uint8), bitorder='little').tobytes() if bits else b''; d = regen(cy, src=main, edge=eb, side=side); O = d['out']; er = nearest(A, [pts(o[6], w, h) * F for o in O]); bad = er > 49.9; between(A, cut, er, bad, [pts(o[6], w, h) * F for o in O])
        if best is None or bad.sum() < best[0]: best = (int(bad.sum()), main, refs, eb, side, d, er, missed, len(E))
        if not bad.any() or turn == 8: break
        new = []
        for i in np.unique(np.searchsorted(cut, np.flatnonzero(bad), 'right') - 1):
            z = np.flatnonzero(np.diff(np.r_[0, bad[cut[i]:cut[i + 1]].astype(int), 0])); far = 1 + min(turn, 3)
            for u, v in zip(z[::2], z[1::2]):
                p = al[i][max(0, u - far):v + far]; p = p[np.r_[True, np.hypot(*(p[1:] - p[:-1]).T) > 1e-6]]
                if len(p) > 1 and (ln := float(np.hypot(*(p[1:] - p[:-1]).T).sum())) < 60: z_ = p[-1] - p[0]; z_ = z_ / np.hypot(*z_) if np.hypot(*z_) > .01 else np.array([1., 0.]); p = np.clip(np.concatenate([[p[0] - z_ * (30 - ln / 2)], p, [p[-1] + z_ * (30 - ln / 2)]]), -F / 2, F / 2)   # a bit shorter than a step would vanish in the rounding
                if len(p) > 1: new.append([p, int(C[i]), RF[i]])
        extra += len(new)
        if turn < 2: E = tie(xy, E, new, {q[0] for q in border})                                         # tying cuts lines, which are then packed anew and may stray elsewhere; so the last few pieces stand by themselves
        else:
            for p, k_, r_ in new: E.append([len(xy), len(xy) + 1, p, k_, r_, 0.]); xy += [tuple(p[0]), tuple(p[-1])]
    over, main, refs, eb, side, d, er, missed, _ = best; L = [l for l in d['lines'] if len(l[5]) >= 4]; sp = []; base = 0; H = collections.defaultdict(list)
    if n['span']:                                                                # long bridges and tunnels, by distance along the drawn lines
        Lp = [pts(l[5], w, h) * F for l in L]; T = shapely.STRtree([shapely.linestrings(p) for p in Lp]); Lu = [np.array(l[5], float).reshape(-1, 2) for l in L]
        for p, kind in n['span']:
            q, u, _ = g.dense(p, 15.)
            for x, v in zip(q, u):
                b_ = None
                for i in T.query(shapely.Point(x), predicate='dwithin', distance=110):
                    y = T.geometries[i]; m = y.project(shapely.Point(x)); dd = y.distance(shapely.Point(x)); z = np.diff([y.interpolate(max(0, m - 5)).coords[0], y.interpolate(m + 5).coords[0]], axis=0)[0]; z = abs(z @ v) / max(1e-9, np.hypot(*z))
                    if z > .8 and (b_ is None or dd < b_[0]): b_ = (dd, i, m / y.length)
                if b_ and b_[0] < 50 + APART[L[b_[1]][4]]: H[b_[1], kind].append(b_[2])
        for i, p in enumerate(Lu):
            ln = float(np.hypot(*(p[1:] - p[:-1]).T).sum()); I = []
            for kind in (0, 1):
                v = np.sort(np.array(H.get((i, kind), []))) * ln
                if len(v): I += [(x[0], x[-1], kind) for x in np.split(v, np.flatnonzero(np.diff(v) > 160 / LIM * 16 / 2) + 1)]
            last = -1
            for a, b, kind in sorted(I):
                a = max(a, last); lo_, hi_ = math.ceil((base + a) / 4), math.floor((base + b) / 4)
                if (hi_ - lo_) * 4 >= 30 and lo_ * 4 >= base and hi_ * 4 <= base + ln: sp.append((lo_, hi_, kind)); last = b
            base += ln
    span = b''; pos = 0
    for a, b, kind in sp: span += vary(a - pos) + vary((b - a) * 2 + kind); pos = b
    r = dict(main=main, refs=refs, edge=eb if any(eb) else b'', side=side, span=span, fact=dict(c=c, n=len(main), km=float(sum(q.sum() for q in [np.hypot(*(p[1:] - p[:-1]).T) for p in true])) / 1000, over=over, max=float(er.max()), med=float(np.median(er)), p95=float(np.percentile(er, 95)), added=extra, turns=turn, crossings=len(border), missed=missed, spans=len(sp), s=time.time() - t0)); save(f, r); return r['fact']
def write():
    os.makedirs(OUT, exist_ok=True); have = np.zeros(128, np.uint8); tot = 0; s = np.frombuffer(open(startfile(), 'rb').read(), np.uint32); parts = collections.Counter()
    for fy in range(8):
        for fx in range(16):
            sz = np.zeros(145, np.uint32); body = []; ln = b''; A = [b'', b'', b'', b'']; f = f'{OUT}/{fx}_{fy}.bin'
            for i in range(144):
                p = P('pack', (fx * 12 + i % 12, fy * 12 + i // 12))
                if not os.path.exists(p): continue
                r = read(p)
                if not r['main']: continue
                v = ['\n'.join(r['refs']).encode(), r['edge'], r['side'], r['span']]; ln += b''.join(vary(len(x)) for x in v); A = [x + y for x, y in zip(A, v)]; sz[i] = len(r['main']); body.append(r['main'])
            if not body:
                if os.path.exists(f): os.remove(f)
                continue
            have[fy * 16 + fx] = 1; z = gzip.compress(ln + b''.join(A), 9, mtime=0); sz[144] = len(z); note = b'(c) OpenStreetMap contributors, ODbL 1.0'; o = b'RDS1' + struct.pack('<HH', len(note), 0) + note + sz.tobytes() + b'\0' * 12 + z + b''.join(body); open(f, 'wb').write(o); tot += len(o)
            for n, x in zip(('refs', 'edge', 'side', 'span'), A): parts[n] += len(zlib.compress(x, 9))
            parts['steps'] += sum(map(len, body))
    ix = (s >> 16).astype('<u2').tobytes() + (s & 65535).astype(np.uint8).tobytes() + b''.join(struct.pack('<II', *size(y)[:2]) for y in range(96)) + have.tobytes(); z = gzip.compress(ix, 9, mtime=0); f = OUT + '/index.bin'; os.path.exists(f) and open(f, 'rb').read() == z or open(f, 'wb').write(z); print(json.dumps(dict(files=int(have.sum()), bytes=tot + len(z), parts=parts)))
if __name__ == '__main__':
    os.makedirs(W + '/work/w/net', exist_ok=True); os.makedirs(W + '/work/w/pack', exist_ok=True)
    if not os.path.exists(SO): subprocess.run(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-w', '-o', SO, HERE + '/../pilot/roads.c', '-lm'], check=True)
    startfile() if sys.argv[1] == 'pack' else None; t = time.time(); I = cells(); n = int(os.environ.get('jobs', 4))
    if sys.argv[1] == 'match': match()
    elif sys.argv[1] == 'write': write()
    elif sys.argv[1] == 'ask': ask()
    elif sys.argv[1] == 'recheck':
        with Pool(n, maxtasksperchild=60) as pool: print('cells to pack anew', sum(pool.imap_unordered(recheck, [c for c in I if os.path.exists(P('pack', c))], chunksize=2)), 'of', len(I), round(time.time() - t), 's')
    else:
        with Pool(n, maxtasksperchild=60) as pool:
            Z = []
            for q, r in enumerate(pool.imap_unordered(do_net if sys.argv[1] == 'nets' else do_pack, I, chunksize=1)):
                Z.append(r)
                if q % 100 == 99: print(q + 1, 'of', len(I), round(time.time() - t), 's', flush=True)
        if sys.argv[1] == 'pack': Z = [z for z in Z if z['n']]; print(json.dumps(dict(cells=len(Z), km=round(sum(z['km'] for z in Z)), bytes=sum(z['n'] for z in Z), max=max(z['max'] for z in Z), over=sum(z['over'] for z in Z), missed=sum(z['missed'] for z in Z), crossings=sum(z['crossings'] for z in Z), spans=sum(z['spans'] for z in Z), added=sum(z['added'] for z in Z), slowest=max(z['s'] for z in Z), s=round(time.time() - t))))
