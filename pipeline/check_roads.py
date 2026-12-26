"""Compares the finished web/assets/roads with the map it was made from: every road of the world, a point every 23 m from a random start. Nothing the builder believed is used.
MAP_WORK=folder python pipeline/check_roads.py [n of cells to try]  -> docs/research/roads_check.json; limits: docs/MAP-PLAN.md section 6. Ends with 1 if one is not met."""
import sys, os, json, math, subprocess, gzip, time, collections, numpy as np, shapely, scipy.sparse as sp
from multiprocessing import Pool; from scipy.sparse.csgraph import connected_components as cc; from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + '/roads'); import net, build as B; g = net.g; S = g.SIZE; W = g.WORK; NB = 400
b = gzip.decompress(open(HERE + '/../web/assets/countries.bin', 'rb').read()); n_ = b[4]; CODES = [b[5 + 3 * i:8 + 3 * i].decode() for i in range(n_)]; GRID = np.cumsum(np.frombuffer(b, np.uint8, offset=5 + 3 * n_).reshape(1800, 3600), 0, dtype=np.uint8); DEC = None
def read(c):
    global DEC
    if DEC is None: DEC = subprocess.Popen(['node', HERE + '/check_roads.mjs'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    DEC.stdin.write(f'{c[0]} {c[1]}\n'.encode()); DEC.stdin.flush(); return json.loads(DEC.stdout.readline())
def one(c):
    f = f'{W}/work/w/check/{c[0]}_{c[1]}.pkl'; stamp = os.path.getmtime(B.OUT + '/index.bin')
    if os.path.exists(f) and os.path.getmtime(f) > stamp: return B.read(f)
    rng = np.random.default_rng(c[0] * 1000 + c[1]); box = net.box_of(*c); G, C, RF = net.load(box); D = read(c); r = dict(c=c)
    if not G: r['empty'] = 0 if D is None else len(D['out']); return r
    org = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]); k = math.cos(math.radians(org[1])); F = np.array([S * g.R * k, S * g.R]); true = [(q - org) * [g.R * k, g.R] for q in G]; r['km'] = sum(g.length(q) for q in true) / 1000
    if D is None: r.update(lost_km=r['km'], hist=None); return r
    # real points, every 23 m
    P, U, L = [], [], []
    for i, q in enumerate(true):
        d = np.hypot(*(q[1:] - q[:-1]).T); s = np.concatenate([[0], np.cumsum(d)]); t = np.arange(rng.random() * 23, s[-1], 23.)
        if not len(t): continue
        j = np.clip(np.searchsorted(s, t, 'right') - 1, 0, len(d) - 1); P.append(q[j] + (q[j + 1] - q[j]) * ((t - s[j]) / np.maximum(d[j], 1e-9))[:, None]); L.append(np.full(len(t), i))
    if not P: return r
    P = np.concatenate(P); L = np.concatenate(L); O = [(o, B.pts(o[6], D['W'], D['H']) * F) for o in D['out']]; T = B.segs([p for _, p in O]); who = np.repeat(np.arange(len(O)), [len(p) - 1 for _, p in O]); (a, z), e = T.query_nearest(shapely.points(P), return_distance=True, all_matches=False); er = np.empty(len(P)); er[a] = e; cl = C[L]
    ll = P / [g.R * k, g.R] + org; land = GRID[np.clip((90 - ll[:, 1]) * 10, 0, 1799).astype(int), np.clip((ll[:, 0] + 180) * 10, 0, 3599).astype(int)]; key = land.astype(int) * 4 + cl; hist = {}
    for q in np.unique(key): m = key == q; hist[int(q)] = np.bincount(np.minimum((er[m] * 4).astype(int), NB), minlength=NB + 1).astype(np.int32)
    r['hist'] = hist; r['max'] = float(er.max()); w = int(er.argmax()); r['worst'] = [float(v) for v in ll[w]]; r['ms'] = D['ms']; r['bytes'] = D['bytes']; r['points'] = len(P)
    # class and number: does a drawn road within the limit have the right one?
    n = min(len(P), 1500); j = rng.choice(len(P), n, False); at = np.array([o[1] for o, _ in O]); rf = [o[2] for o, _ in O]; q, t = T.query(shapely.points(P[j]), predicate='dwithin', distance=51.); ok = np.zeros(n, bool); okr = np.zeros(n, bool); has = np.array([bool(RF[L[x]]) for x in j])
    for a, h in zip(q, who[t]): ok[a] |= at[h] == cl[j[a]]; okr[a] |= has[a] and rf[h] == RF[L[j[a]]]
    r['cls'] = (int(ok.sum()), n); r['num'] = (int(okr.sum()), int(has.sum()))
    # drawn, but not there
    raw = B.segs(true); Q = np.concatenate([g.dense(p, 100.)[0] for _, p in O]); (a, z), e = raw.query_nearest(shapely.points(Q), return_distance=True, all_matches=False); r['extra'] = (int((e > 100).sum()), len(Q)); r['extra_max'] = float(e.max())
    # joined: what is one network on the map inside this cell is one network here
    N0 = g.network(G, C, RF, org, k); a0 = np.array([q[:2] for q in N0.E]); c0 = cc(sp.coo_matrix((np.ones(len(a0)), a0.T), (len(N0.xy),) * 2))[1]; own = {}; X0 = np.round(np.array(N0.xy), 2)
    for i, x in enumerate(X0.tolist()): own[tuple(x)] = c0[i]
    lc = np.array([own.get(tuple(np.round(q[0], 2).tolist()), -1) for q in true]); a1 = np.array([l[:2] for l in D['lines']]); c1 = cc(sp.coo_matrix((np.ones(len(a1)), a1.T), (D['nodes'],) * 2))[1]; oc = np.array([c1[a1[o[0] // 2, 0]] for o, _ in O]); sets = collections.defaultdict(set); [sets[a].add(int(oc[h])) for a, h in zip(q, who[t])]; r['join'] = [(int(lc[L[j[a]]]), sorted(sets[a])) for a in range(min(n, 600))]
    # ends that stand exactly on the border, and where the real roads cross it
    ends = [[], [], [], []]
    deg = np.bincount(a1.ravel(), minlength=D['nodes'])                              # only loose ends: a junction that happens to stand on the border is not a crossing
    for l in D['lines']:
        for (x, y), nd in ((l[2][:2], l[0]), (l[2][-2:], l[1])):
            if deg[nd] != 1: continue
            for e_, on, v in ((0, x == 0, y / D['H']), (1, x == D['W'], y / D['H']), (2, y == 0, x / D['W']), (3, y == D['H'], x / D['W'])):
                if on: ends[e_].append(v); r.setdefault('ec', [[], [], [], []])[e_].append(int(c1[l[0]]))
    r['ends'] = ends; real = [[], [], [], []]; h = F / 2
    r['rc'] = [[], [], [], []]
    for i, q in enumerate(true):
        for x, y in (q[0], q[-1]):
            for e_, on, v in ((0, abs(x + h[0]) < .01, y / F[1] + .5), (1, abs(x - h[0]) < .01, y / F[1] + .5), (2, abs(y + h[1]) < .01, x / F[0] + .5), (3, abs(y - h[1]) < .01, x / F[0] + .5)):
                if on: real[e_].append(v); r['rc'][e_].append(int(lc[i]))
    r['real'] = real; B.save(f, r); return r
def q_(h, p): c = np.cumsum(h); return float(np.searchsorted(c, p * c[-1]) + 1) / 4
if __name__ == '__main__':
    os.makedirs(W + '/work/w/check', exist_ok=True); t0 = time.time(); I = B.cells(); I = I[::max(1, len(I) // int(sys.argv[1]))] if len(sys.argv) > 1 else I
    with Pool(4, maxtasksperchild=80) as pool:
        R = []
        for i, r in enumerate(pool.imap_unordered(one, I)):
            R.append(r)
            if i % 200 == 199: print(i + 1, round(time.time() - t0), 's', flush=True)
    H = np.zeros((n_ * 4 + 8, NB + 1), np.int64); M = {r['c']: r for r in R}
    for r in R:
        for k, v in (r.get('hist') or {}).items(): H[k] += v
    up = {}
    def top(x):
        while up.get(x, x) != x: up[x] = up.get(up[x], up[x]); x = up[x]
        return x
    met = unmet = near = far = 0; bad = []
    for (cx, cy), r in M.items():                                                # borders: ends must stand at the same place on both sides; every real crossing must have a drawn one beside it
        for e, f, o in ((1, 0, ((cx + 1) % 192, cy)), (2, 3, (cx, cy + 1))):
            s = M.get(o)
            if not s or 'ends' not in r or 'ends' not in s: continue
            L = S * g.R * 1000 / 1000 * (math.cos(math.radians(90 - (cy + 1) * S)) if e == 2 else 1); a, b = np.array(r['ends'][e]) * L, np.array(s['ends'][f]) * L
            for p, q, kind, ca, cb in ((a, b, 'd', 'ec', 'ec'), (np.array(r['real'][e]) * L, np.array(s['real'][f]) * L, 'r', 'rc', 'rc')):     # what is joined across the border, in the drawing and on the map
                if len(p) and len(q):
                    m = np.abs(p[:, None] - q[None])
                    for x, y in zip(*np.nonzero(m <= (.05 if kind == 'r' else np.maximum(np.minimum(m.min(1)[:, None], 95), .01)))): up[top((kind, cx, cy, r[ca][e][x]))] = top((kind, *o, s[cb][f][y]))
            for u, v in ((a, b), (b, a)):
                if not len(u): continue
                d = np.abs(u[:, None] - v[None]).min(1) if len(v) else np.full(len(u), 9e9); ok = d < 20; twin = d < 95; met += int(twin.sum()); unmet += int((~twin).sum()); bad += [((cx, cy), o, float(x)) for x in d[~twin]]
            z = np.array(r['real'][e]) * L
            if len(z): d = np.abs(z[:, None] - a[None]).min(1) if len(a) else np.full(len(z), 9e9); near += int((d < 95).sum()); far += int((d >= 95).sum())
    rng = np.random.default_rng(1); good = pairs = 0
    for c, r in M.items():
        J = r.get('join') or []; o = rng.permutation(len(J)); G_ = [(top(('r', *c, J[i][0])), {top(('d', *c, v)) for v in J[i][1]}) for i in o]
        for (a, x), (b_, y) in zip(G_[::2], G_[1::2]):
            if a == b_: pairs += 1; good += bool(x & y)
    A = H[:n_ * 4]; tot = A.sum(0) + H[n_ * 4:].sum(0); by = {}
    for i, c in enumerate(CODES):
        for k in range(4):
            h = A[i * 4 + k]
            if h.sum() >= 400: by[f'{c} {g.CL[k]}'] = dict(points=int(h.sum()), median=q_(h, .5), p95=q_(h, .95), over_50_5=int(h[202:].sum()), missing=float(h[-1] / h.sum()))
    s = lambda k: [sum(r[k][i] for r in R if k in r) for i in (0, 1)]; ms = np.array([r['ms'] for r in R if 'ms' in r]); ratio = lambda k: s(k)[0] / max(1, s(k)[1]); ct = lambda i: float(H[i * 4:i * 4 + 4, -1].sum() / max(1, H[i * 4:i * 4 + 4].sum())); worst = max((r for r in R if 'max' in r), key=lambda r: r['max'])
    J = dict(cells=len(R), km=round(sum(r.get('km', 0) for r in R)), points=int(tot.sum()), max_m=round(worst['max'], 2), worst_at=worst['worst'], over_50_5=int(tot[202:].sum()), median=q_(tot, .5), p95=q_(tot, .95), by_class={g.CL[k]: dict(median=q_(H[k::4].sum(0), .5), p95=q_(H[k::4].sum(0), .95)) for k in range(4)}, worst_median=max((v['median'], k) for k, v in by.items()), worst_p95=max((v['p95'], k) for k, v in by.items()), missing_worst_country=max((ct(i), c) for i, c in enumerate(CODES)), lost_km=sum(r.get('lost_km', 0) for r in R), extra=ratio('extra'), extra_max=max(r.get('extra_max', 0) for r in R), joined=good / max(1, pairs), joined_pairs=pairs, right_class=ratio('cls'), right_number=ratio('num'), border_ends=met + unmet, border_ends_met=met / max(1, met + unmet), real_crossings=near + far, real_crossings_drawn=near / max(1, near + far), not_met=sorted(bad, key=lambda b: -b[2])[:20], ms_median=float(np.median(ms)), ms_max=float(ms.max()), seconds=round(time.time() - t0))
    LIMIT = dict(max_m=J['max_m'] <= 50.5, median=J['worst_median'][0] <= 15, p95=J['worst_p95'][0] <= 42, missing=J['missing_worst_country'][0] <= 1e-4 and J['lost_km'] < 1, extra=J['extra'] <= 1e-4, joined=J['joined'] >= .999, borders=J['border_ends_met'] >= .999, right_class=J['right_class'] >= .999, right_number=J['right_number'] >= .99, typical_ms=J['ms_median'] <= 20, worst_ms=J['ms_max'] <= 150)
    print(json.dumps(J, indent=0)); print(LIMIT)
    if len(sys.argv) < 2: json.dump(dict(**J, met=LIMIT, countries=by), open(HERE + '/../docs/research/roads_check.json', 'w'), indent=0)
    sys.exit(0 if all(LIMIT.values()) else 1)
