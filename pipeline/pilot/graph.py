"""PILOT. Roads of one map cell as a clean network: true junctions, one line for the two sides of a divided road, nothing smaller than the error limit.
load(box) reads the filtered Overture files (roads_fetch.py); build() returns nodes and lines in local metres, ready for roads.c. Nothing here writes to web/."""
import numpy as np, shapely, pyarrow.parquet as pq, functools, os, math, collections
from numba import njit; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as components
CL = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']; R = 6371008.8 * math.pi / 180; SIZE = 1.875
WORK = os.environ.get('MAP_WORK', '.')
@functools.lru_cache(1)
def index(): return {k: np.load(f'{WORK}/work/ix/{k}.npy', mmap_mode='r') for k in ('b', 'cl', 'f', 'k')}      # shared by all workers
@functools.lru_cache(1)
def table(i): return pq.read_table(f'{WORK}/raw/ov/{i:03}.parquet', columns=['geometry', 'routes'])
def ref_of(v):
    for q in v or []:
        if q['ref']: return q['ref'].split(';')[0].strip()
    return ''
def load(box, classes):
    """lines cut to the box, their class and road number"""
    I = index(); b = I['b']; e = 1e-4; m = np.flatnonzero((b[:, 0] < box[2] + e) & (b[:, 2] > box[0] - e) & (b[:, 1] < box[3] + e) & (b[:, 3] > box[1] - e) & (I['cl'] < classes)); G, C, F = [], [], []; bx = shapely.box(*box)
    for f in np.unique(I['f'][m]):
        k = m[I['f'][m] == f]; t = table(int(f)).take(I['k'][k]); g = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)); rf = [ref_of(v) for v in t['routes'].to_pylist()]
        b_ = shapely.bounds(g); inside = (b_[:, 0] >= box[0]) & (b_[:, 2] <= box[2]) & (b_[:, 1] >= box[1]) & (b_[:, 3] <= box[3])
        for i in range(len(k)):
            q = [g[i]] if inside[i] else [p for p in shapely.get_parts(shapely.intersection(g[i], bx)) if p.geom_type == 'LineString' and p.length > 0]
            for p in q: G.append(shapely.get_coordinates(p)); C.append(I['cl'][k[i]]); F.append(rf[i])
    return G, np.array(C, np.uint8), F
def length(p): return float(np.hypot(*(p[1:] - p[:-1]).T).sum())
def dense(p, st):
    """points every st metres along a line (both ends included), with their direction"""
    d = np.hypot(*(p[1:] - p[:-1]).T); s = np.concatenate([[0], np.cumsum(d)]); n = max(1, int(np.ceil(s[-1] / st))); t = np.linspace(0, s[-1], n + 1); i = np.clip(np.searchsorted(s, t, 'right') - 1, 0, len(d) - 1); u = (p[1:] - p[:-1]) / np.maximum(d, 1e-9)[:, None]; return p[i] + u[i] * (t - s[i])[:, None], u[i], t
@njit(cache=True)
def twins(xy, uv, cl, a, gapmax):
    """a[i]..a[i+1]: samples of stroke i, longest first. For each sample the accepted one across the road, running the other way: its number, or -1"""
    N = len(xy); H = 1 << 20; head = np.full(H, -1, np.int64); nxt = np.full(N, -1, np.int64); tw = np.full(N, -1, np.int64); gap = np.zeros(N); G = 70.
    for s in range(len(a) - 1):
        for i in range(a[s], a[s + 1]):
            cx, cy = int(np.floor(xy[i, 0] / G)), int(np.floor(xy[i, 1] / G)); best = gapmax[cl[i]]
            for dx in range(-1, 2):
                for dy in range(-1, 2):
                    j = head[((cx + dx) * 73856093 ^ (cy + dy) * 19349663) & (H - 1)]
                    while j >= 0:
                        if abs(int(cl[j]) - int(cl[i])) < 1 and uv[i, 0] * uv[j, 0] + uv[i, 1] * uv[j, 1] < -.82:
                            ex, ey = xy[j, 0] - xy[i, 0], xy[j, 1] - xy[i, 1]; d = math.sqrt(ex * ex + ey * ey)
                            if d < best: best = d; tw[i] = j; gap[i] = d
                        j = nxt[j]
        n = a[s + 1] - a[s]; i = a[s]                                        # short runs do not count, short breaks inside long ones do not either
        while i < a[s + 1]:
            j = i
            while j < a[s + 1] and (tw[j] >= 0) == (tw[i] >= 0): j += 1
            if tw[i] >= 0 and j - i < 5 and j - i < n: tw[i:j] = -1
            i = j
        for i in range(a[s], a[s + 1]):
            if tw[i] < 0: h = ((int(np.floor(xy[i, 0] / G))) * 73856093 ^ (int(np.floor(xy[i, 1] / G))) * 19349663) & (H - 1); nxt[i] = head[h]; head[h] = i
    return tw, gap
class Net:
    def __init__(s): s.xy = []; s.E = []          # an edge: [node a, node b, points, class, ref, gap samples]
    def node(s, p): s.xy.append((float(p[0]), float(p[1]))); return len(s.xy) - 1
    def at(s):
        A = collections.defaultdict(list)
        for i, e in enumerate(s.E):
            if e: A[e[0]].append(i); A[e[1]].append(i)
        return A
def network(G, C, F, org, k):
    """lines meet where they share a point of the map"""
    n = Net(); P = np.concatenate(G); ln = np.array([len(g) for g in G]); st = np.concatenate([[0], np.cumsum(ln)]); q = np.round(P * 1e7).astype(np.int64); key = (q[:, 0] + 1800000000) * 4000000000 + q[:, 1] + 900000000; _, first, v, cnt = np.unique(key, return_index=True, return_inverse=True, return_counts=True)
    m = (P - org) * [R * k, R]; joint = cnt[v] > 1; joint[st[:-1]] = True; joint[st[1:] - 1] = True; ids = {}
    def nid(i):
        a = ids.get(v[i])
        if a is None: a = ids[v[i]] = n.node(m[i])
        return a
    for g in range(len(G)):
        c = np.flatnonzero(joint[st[g]:st[g + 1]]) + st[g]
        for a, b in zip(c[:-1], c[1:]):
            if b > a: n.E.append([nid(a), nid(b), m[a:b + 1], C[g], F[g], None])
    return n
def strokes(n):
    """edges put end to end in driving direction, as straight as possible"""
    out = collections.defaultdict(list); inn = collections.defaultdict(list)
    for i, e in enumerate(n.E): out[e[0]].append(i); inn[e[1]].append(i)
    d = lambda p, q: (q - p) / max(1e-9, np.hypot(*(q - p))); nx, pv = {}, {}
    for v in out:
        c = sorted(((float(d(n.E[a][2][-2], n.E[a][2][-1]) @ d(n.E[b][2][0], n.E[b][2][1])) + (.3 if n.E[a][4] == n.E[b][4] else 0), a, b) for a in inn.get(v, []) for b in out[v] if n.E[a][3] == n.E[b][3] and a != b), reverse=True)
        for w, a, b in c:
            if w > .6 and a not in nx and b not in pv: nx[a] = b; pv[b] = a
    seen = set(); S = []
    for i in range(len(n.E)):
        if i in seen: continue
        a = i; loop = {i}
        while a in pv and pv[a] not in loop: a = pv[a]; loop.add(a)
        s = []
        while a is not None and a not in seen: seen.add(a); s.append(a); a = nx.get(a)
        S.append(s)
    return S
def single(n, lim):
    """divided roads become one line that remembers the gap. A stretch goes only if it lies where the kept side, moved by one fixed gap, would put it"""
    S = strokes(n); L = [sum(length(n.E[i][2]) for i in s) for s in S]; S = [S[i] for i in np.argsort(L)[::-1]]; D = []; a = [0]; own = []
    for s in S:
        for i in s: p, u, t = dense(n.E[i][2], 20.); D.append((p, u, t, np.full(len(p), n.E[i][3], np.uint8))); own.append((i, a[-1] if not own else own[-1][1] + own[-1][2], len(p)))
        a.append(own[-1][1] + own[-1][2])
    xy, uv, tt, cl = [np.concatenate([d[k] for d in D]) for k in range(4)]; tw, gap = twins(xy, uv, cl, np.array(a), np.array([90., 70., 50., 45., 35.])); eid = np.empty(len(xy), np.int64); E0 = {}
    for i, o, c in own: eid[o:o + c] = i; E0[i] = (o, c)
    here, along = eid.copy(), tt.copy()                                      # which line, and how far along it, a kept sample is on after the cutting
    cuts = collections.defaultdict(list); new = []; links = []; gone = 0.
    for i, (o, c) in E0.items():
        t = tw[o:o + c] >= 0
        if not t.any(): new.append(i); continue
        e = n.E[i]; tm = tt[o:o + c]; j = 0
        while j < c:                                                         # runs of kept samples stay as lines of their own
            h = j
            while h < c and t[h] == t[j]: h += 1
            if not t[j] and h - j > 1:
                p = xy[o + j:o + h]; w = [q for q, s in zip(e[2], np.concatenate([[0], np.cumsum(np.hypot(*(e[2][1:] - e[2][:-1]).T))])) if tm[j] < s < tm[h - 1]]; A = e[0] if j == 0 else n.node(p[0]); B = e[1] if h == c else n.node(p[-1])
                n.E.append([A, B, np.array([p[0], *w, p[-1]]), e[3], e[4], None]); new.append(len(n.E) - 1); here[o + j:o + h] = len(n.E) - 1; along[o + j:o + h] = tm[j:h] - tm[j]
                if j: links.append((A, tw[o + j - 1]))
                if h < c: links.append((B, tw[o + h]))
            else:
                here[o + j:o + h] = -1; gone += (tm[h - 1] - tm[j]) if t[j] else 0
            j = h
        for v, q, z in ((e[0], 0, t[0]), (e[1], c - 1, t[-1])):
            if z: links.append((v, tw[o + q]))
    keep = set(new); used = set(); g = collections.defaultdict(list)
    for i in np.flatnonzero(tw >= 0): g[int(here[tw[i]])].append(gap[i])
    for i in keep: used.add(n.E[i][0]); used.add(n.E[i][1])
    for v, q in links:                                                       # what met the side that went now meets the side that stayed
        if v in used and int(here[q]) in keep: cuts[int(here[q])].append((along[q], v, xy[q]))
    out = Net(); out.xy = n.xy
    for i in keep:
        e = n.E[i]; sp = np.concatenate([[0], np.cumsum(np.hypot(*(e[2][1:] - e[2][:-1]).T))]); med = float(np.median(g[i])) if len(g[i]) * 20 > .4 * sp[-1] else 0.; a, pa, sa = e[0], [e[2][0]], 0.
        for s, v, p in sorted(cuts.get(i, []), key=lambda c: c[0]) + [(sp[-1] + 1, None, None)]:
            if v is None: pa += [q for q, z in zip(e[2], sp) if z > sa]; out.E.append([a, e[1], np.array(pa), e[3], e[4], med]); break
            if s <= sa + .01 : m = a
            elif s >= sp[-1] - .01: m = e[1]
            else: m = out.node(p); pa += [q for q, z in zip(e[2], sp) if sa < z < s] + [p]; out.E.append([a, m, np.array(pa), e[3], e[4], med]); a, pa, sa = m, [p], s
            if m != v: out.E.append([v, m, np.array([out.xy[v], out.xy[m]]), e[3], '', 0.])
    out.E = [e for e in out.E if len(e[2]) > 1]; return out, gone
def parts(n): a = np.array([[e[0], e[1]] for e in n.E]); return components(coo_matrix((np.ones(len(a)), a.T), (len(n.xy),) * 2))[1], a
def attach(n, cut, L):
    """cut: {line: [(where along it, node)]}; L: the lines as shapes. The nodes are tied to the lines there, by a new junction"""
    for i, l in cut.items():
        e = n.E[i]; sp = np.concatenate([[0], np.cumsum(np.hypot(*(e[2][1:] - e[2][:-1]).T))]); a_, pa, sa = e[0], [e[2][0]], 0.
        for s, v in sorted(l):
            if s <= sa + .01: m = a_
            elif s >= sp[-1] - .01: m = e[1]
            else: p = np.array(shapely.line_interpolate_point(L[i], s).coords[0]); m = n.node(p); pa += [x for x, z in zip(e[2], sp) if sa < z < s] + [p]; n.E.append([a_, m, np.array(pa), *e[3:]]); a_, pa, sa = m, [p], s
            if m != v and np.hypot(*np.subtract(n.xy[v], n.xy[m])) >= 0: n.E.append([v, m, np.array([n.xy[v], n.xy[m]]), e[3], '', 0.])
        n.E[i] = [a_, e[1], np.array(pa + [x for x, z in zip(e[2], sp) if z > sa]), *e[3:]]
def mend(n, was, reach=100.):
    """a line that went on in the original and now ends in nothing (what it joined was folded into the other carriageway) is tied to the nearest line. was: how many lines met at each original junction"""
    d = np.bincount([v for e in n.E for v in e[:2]], minlength=len(n.xy)); at = {v: i for i, e in enumerate(n.E) for v in e[:2]}; loose = [v for v in range(len(was)) if d[v] == 1 and was[v] > 1]
    if not loose: return n
    L = shapely.linestrings(np.concatenate([e[2] for e in n.E]), indices=np.repeat(np.arange(len(n.E)), [len(e[2]) for e in n.E])); P = shapely.points(np.array([n.xy[v] for v in loose])); q, t = shapely.STRtree(L).query(P, predicate='dwithin', distance=reach); own = np.array([at[v] for v in loose]); ok = t != own[q]; q, t = q[ok], t[ok]; dd = shapely.distance(P[q], L[t]); done = set(); cut = collections.defaultdict(list)
    for i in np.argsort(dd):
        if q[i] in done: continue
        done.add(q[i]); cut[t[i]].append((float(shapely.line_locate_point(L[t[i]], P[q[i]])), loose[q[i]]))
    attach(n, cut, L); n.E = [e for e in n.E if len(e[2]) > 1]; return n
def rejoin(n, was, reach=150.):
    """what the map joins stays joined: every piece that lost its connection when a side was folded away gets it back at the nearest point. was: the piece each original junction belonged to"""
    for turn in range(6):
        c, a = parts(n); size = np.bincount(c[a[:, 0]], [length(e[2]) for e in n.E], c.max() + 1); old = np.full(len(size), -1); k = np.flatnonzero(np.isin(np.arange(len(was)), a)); old[c[k]] = was[k]; best = np.full(old.max() + 2, -1)
        for w in np.argsort(size): best[old[w]] = w                          # the largest piece of each original network stays; the others look for a neighbour
        loose = [v for v in np.unique(a) if old[c[v]] >= 0 and best[old[c[v]]] != c[v]]
        if not loose: break
        L = shapely.linestrings(np.concatenate([e[2] for e in n.E]), indices=np.repeat(np.arange(len(n.E)), [len(e[2]) for e in n.E])); P = shapely.points(np.array([n.xy[v] for v in loose])); q, t = shapely.STRtree(L).query(P, predicate='dwithin', distance=reach); ec = c[a[:, 0]]; lc = c[np.array(loose)]; ok = (ec[t] != lc[q]) & (old[ec[t]] == old[lc[q]]); q, t = q[ok], t[ok]
        if not len(q): break
        d = shapely.distance(P[q], L[t]); done = set(); cut = collections.defaultdict(list)
        for i in np.argsort(d):
            w, z = lc[q[i]], ec[t[i]]
            if w in done or (z in done and size[z] < size[w]): continue
            done.add(w); cut[t[i]].append((float(shapely.line_locate_point(L[t[i]], P[q[i]])), loose[q[i]]))
        attach(n, cut, L)
        n.E = [e for e in n.E if len(e[2]) > 1]
    return n
def shrink(n, lim, edge):
    """junctions made of several points within the limit become one; then short dead ends and doubled lines go, and lines that only pass through a point are joined"""
    up = list(range(len(n.xy))); X = np.array(n.xy); lo, hi = X.copy(), X.copy()
    def f(a):
        while up[a] != a: up[a] = up[up[a]]; a = up[a]
        return a
    for l, i in sorted((length(e[2]), i) for i, e in enumerate(n.E)):
        if l > lim: break
        a, b = f(n.E[i][0]), f(n.E[i][1])
        if a == b: continue
        l2, h2 = np.minimum(lo[a], lo[b]), np.maximum(hi[a], hi[b])
        if np.hypot(*(h2 - l2)) < 1.1 * lim: up[b] = a; lo[a], hi[a] = l2, h2
    mid = (lo + hi) / 2; E = []
    for e in n.E:
        a, b = f(e[0]), f(e[1])
        if a == b and (np.hypot(*(e[2] - mid[a]).T) < .95 * lim).all(): continue
        E.append([a, b, e[2], e[3], e[4], e[5]])
    n = Net(); n.xy = mid; n.E = E; far = lambda p, q: shapely.hausdorff_distance(shapely.linestrings(p), shapely.linestrings(q), densify=.2) if min(length(p), length(q)) > 0 else 0
    for turn in range(3):
        two = collections.defaultdict(list)
        for i, e in enumerate(n.E): two[min(e[0], e[1]), max(e[0], e[1])].append(i)
        for k, v in two.items():
            v.sort(key=lambda i: (n.E[i][3], len(n.E[i][2]))); kept = []
            for i in v:
                if any(far(n.E[i][2], n.E[j][2]) < .8 * lim for j in kept): n.E[i] = None
                else: kept.append(i)
        A = n.at()
        for v, l in A.items():
            if len(l) == 1 and n.E[l[0]] and length(n.E[l[0]][2]) < lim and not edge(mid[v]): n.E[l[0]] = None
        n.E = [e for e in n.E if e]; A = n.at(); done = set()
        for v, l in list(A.items()):
            if len(l) != 2 or l[0] == l[1]: continue
            i, j = l; e, h = n.E[i], n.E[j]
            if e is None or h is None: continue
            if e[3] != h[3] or e[4] != h[4] or abs(e[5] - h[5]) > 15: continue
            p = e[2] if e[1] == v else e[2][::-1]; a = e[0] if e[1] == v else e[1]; q = h[2] if h[0] == v else h[2][::-1]; b = h[1] if h[0] == v else h[0]
            if a == v or b == v: continue
            if np.hypot(*(p[-1] - q[0])) < .01: q = q[1:]
            le, lh = length(e[2]), length(h[2]); n.E[i] = [a, b, np.concatenate([p, q]), e[3], e[4], (e[5] * le + h[5] * lh) / max(1e-9, le + lh)]; n.E[j] = None; A[b] = [i if z == j else z for z in A[b]]
        n.E = [e for e in n.E if e]
    return n
def build(box, classes, lim, one=True, raw=None):
    """-> nodes (n, 2), lines [(a, b, points, class, ref, gap)], facts"""
    G, C, F = raw or load(box, classes); org = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]); k = math.cos(math.radians(org[1])); fact = dict(k=k, org=org)
    if not G: return None, [], fact
    n = network(G, C, F, org, k); fact['km'] = sum(length(e[2]) for e in n.E) / 1000; fact['by'] = np.bincount([e[3] for e in n.E], [length(e[2]) / 1000 for e in n.E], 5)
    if one: was = parts(n)[0]; n, gone = single(n, lim); n = rejoin(n, was); fact['twin_km'] = gone / 1000
    else:
        for e in n.E: e[5] = 0.
    hw, hh = (box[2] - box[0]) / 2 * R * k, (box[3] - box[1]) / 2 * R; n = shrink(n, lim, lambda p: abs(p[0]) > hw - 1 or abs(p[1]) > hh - 1); fact['kept_km'] = sum(length(e[2]) for e in n.E) / 1000; fact['raw'] = (G, C, F)
    ids = {}; xy = []
    for e in n.E:
        for q in (0, 1):
            if e[q] not in ids: ids[e[q]] = len(xy); xy.append(n.xy[e[q]])
            e[q] = ids[e[q]]
    return np.array(xy), n.E, fact
