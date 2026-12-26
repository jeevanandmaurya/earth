"""Roads of one map cell, cleaned together with a strip of its neighbours and cut afterwards, so that both sides of a cell border know the same crossings.
The cleaning itself (one line for a divided road, true junctions) is pipeline/pilot/graph.py."""
import sys, os, math, functools, collections, numpy as np, shapely, shapely.ops, pyarrow.parquet as pq
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pilot')); import graph as g
S = g.SIZE; R = g.R; STRIP = .03
def box_of(cx, cy): return (cx * S - 180, 90 - (cy + 1) * S, (cx + 1) * S - 180, 90 - cy * S)
@functools.lru_cache(2)
def table(i): return pq.read_table(f'{g.WORK}/raw/ov/{i:03}.parquet', columns=['geometry', 'road_flags'])
@functools.lru_cache(1)
def row_refs(): return np.load(g.WORK + '/work/ix/r.npy', mmap_mode='r'), np.load(g.WORK + '/work/ix/names.npy')
def load(box, cl=4, flags=False):
    """lines cut to the box, their class, road number and, with flags, bridges and tunnels as pieces of line [(points, 0 bridge | 1 tunnel)]"""
    I = g.index(); b = I['b']; e = 1e-4; m = np.flatnonzero((b[:, 0] < box[2] + e) & (b[:, 2] > box[0] - e) & (b[:, 1] < box[3] + e) & (b[:, 3] > box[1] - e) & (I['cl'] < cl)); G, C, F, B = [], [], [], []; bx = shapely.box(*box); rr, names = row_refs()
    for f in np.unique(I['f'][m]):
        k = m[I['f'][m] == f]; t = table(int(f)).take(I['k'][k]); q = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)); rf = names[rr[k]]; b_ = shapely.bounds(q); inside = (b_[:, 0] >= box[0]) & (b_[:, 2] <= box[2]) & (b_[:, 1] >= box[1]) & (b_[:, 3] <= box[3])
        for i in range(len(k)):
            for p in [q[i]] if inside[i] else [p for p in shapely.get_parts(shapely.intersection(q[i], bx)) if p.geom_type == 'LineString' and p.length > 0]: G.append(shapely.get_coordinates(p)); C.append(I['cl'][k[i]]); F.append(str(rf[i]))
        if flags:
            for i, v in enumerate(t['road_flags'].to_pylist()):
                for w in v or []:
                    for n, z in enumerate(('is_bridge', 'is_tunnel')):
                        if z in (w['values'] or []): a, c = w['between'] or (0, 1); a = a or 0; c = 1 if c is None else c; p = q[i] if a == 0 and c == 1 else shapely.ops.substring(q[i], a, c, normalized=True); B.append((shapely.get_coordinates(p), n)) if p.geom_type == 'LineString' else None
    return (G, np.array(C, np.uint8), F, B) if flags else (G, np.array(C, np.uint8), F)
def shrink(n, lim, edge):
    """graph.shrink, but the crossings of the border stay where they are: they are not merged with anything"""
    keep = [v for v in range(len(n.xy)) if edge(n.xy[v])]; away = {v: n.xy[v] for v in keep}; far = n.xy[:]
    for j, v in enumerate(keep): far[v] = (1e7 + j * 1e4, 1e7)                   # out of reach of the box that decides on merging
    n.xy = far; m = g.shrink(n, lim, lambda p: p[0] > 5e6); xy = [tuple(p) for p in m.xy]
    for v, p in away.items(): xy[v] = p
    m.xy = xy; return m
def build(cx, cy, lim=50):
    """-> crossings of the border and lines in metres from the middle of the cell"""
    box = box_of(cx, cy); org = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]); k = math.cos(math.radians(org[1])); e = STRIP / max(.02, k); big = (max(-180, box[0] - e), box[1] - STRIP, min(180, box[2] + e), box[3] + STRIP); G, C, F, B = load(big, 4, True)
    if not G: return None
    n = g.network(G, C, F, org, k); was = g.parts(n)[0]; met = np.bincount([v for q in n.E for v in q[:2]], minlength=len(n.xy)); n, gone = g.single(n, lim); n = g.rejoin(g.mend(n, met), was); hw, hh = S / 2 * R * k, S / 2 * R; cell = shapely.box(-hw, -hh, hw, hh); E = []; edge = lambda p: abs(abs(p[0]) - hw) < .01 and abs(p[1]) < hh + .01 or abs(abs(p[1]) - hh) < .01 and abs(p[0]) < hw + .01
    for q in n.E:
        lo, hi = q[2].min(0), q[2].max(0)
        if lo[0] >= -hw and lo[1] >= -hh and hi[0] <= hw and hi[1] <= hh: E.append(q); continue
        if hi[0] <= -hw or hi[1] <= -hh or lo[0] >= hw or lo[1] >= hh: continue
        for p in shapely.get_parts(shapely.line_merge(shapely.intersection(shapely.linestrings(q[2]), cell))):
            if p.geom_type != 'LineString' or p.length < 1: continue
            c = shapely.get_coordinates(p); same = lambda a, b: np.hypot(*(a - b)) < 1e-6; a = q[0] if same(c[0], q[2][0]) else q[1] if same(c[0], q[2][-1]) else n.node(c[0]); b = q[1] if same(c[-1], q[2][-1]) else q[0] if same(c[-1], q[2][0]) else n.node(c[-1]); E.append([a, b, c, *q[3:]])
    n.E = E; n = shrink(n, lim, edge) if E else n; ids = {}; xy = []
    for q in n.E:
        for i in (0, 1):
            if q[i] not in ids: ids[q[i]] = len(xy); xy.append(n.xy[q[i]])
            q[i] = ids[q[i]]
    xy = np.array(xy).reshape(-1, 2); deg = np.bincount([v for q in n.E for v in q[:2]], minlength=len(xy)); X = []           # crossings: node, edge (0 west 1 east 2 south 3 north), share along it, class, gap, runs inwards (1) or outwards
    for q in n.E:
        for i in (0, 1):
            x, y = xy[q[i]]
            if deg[q[i]] != 1 or not edge((x, y)): continue
            d = [abs(x + hw), abs(x - hw), abs(y + hh), abs(y - hh)]; w = int(np.argmin(d)); X.append((q[i], w, (y + hh) / (2 * hh) if w < 2 else (x + hw) / (2 * hw), q[3], q[5], 1 - i))
    M = lambda p: (p - org) * [R * k, R]; span = []
    for kind, least in ((0, 200), (1, 100)):
        L = [shapely.linestrings(M(p)) for p, z in B if z == kind]
        if L:
            for p in shapely.get_parts(shapely.line_merge(shapely.multilinestrings(L))):
                if p.length >= least: p = shapely.intersection(p, cell); span += [(shapely.get_coordinates(z), kind) for z in shapely.get_parts(p) if z.geom_type == 'LineString' and z.length > 1]
    return dict(xy=xy, E=n.E, X=X, span=span, k=k, twin_km=gone / 1000)
