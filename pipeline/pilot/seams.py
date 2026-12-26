"""PILOT. Do roads meet where two cells touch? Each cell is packed alone, so both sides know a crossing only to within the limit. Rule tried, for the app to use: loose ends near the common edge
that are each other's nearest of the same class are one road, and both move to the middle (two points within the limit of a third: so is their middle). Right pairs are known from the real crossings.
MAP_WORK=folder python seams.py out/uttar_pradesh_1_50_4_fixed ... (.lines from decode.mjs)"""
import sys, json, math, collections, numpy as np, graph as g
from scipy.spatial import cKDTree
for f in sys.argv[1:]:
    H = json.load(open(f + '.json')); D = {d['i']: d for d in json.load(open(f + '.lines'))}; lim = H['lim']; cells = {tuple(c['box'][:2]): i for i, c in enumerate(H['cells'])}; n = both = right = wrong = one = 0; miss = []; off = []
    def ends(i, ax, at):
        c, d = H['cells'][i], D[i]; b = c['box']; k = math.cos(math.radians((b[1] + b[3]) / 2)); half = np.array([(b[2] - b[0]) / 2 * g.R * k, (b[3] - b[1]) / 2 * g.R]); deg = collections.Counter(v for l in d['lines'] for v in l[:2]); out = []
        for l in d['lines']:
            q = np.array(l[5], float).reshape(-1, 2) / c['s'] - half
            for v, p in ((l[0], q[0]), (l[1], q[-1])):
                if deg[v] == 1: p = p / [g.R * k, g.R] + [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; out.append((*p, l[2])) if abs(p[ax] - at) * g.R * (k if ax == 0 else 1) < 1.3 * lim else None
        return out
    for (x, y), i in cells.items():
        for ax, other in ((0, (x + g.SIZE, y)), (1, (x, y + g.SIZE))):
            if other not in cells or i not in D or cells[other] not in D: continue
            j = cells[other]; at = other[ax]; k = math.cos(math.radians(y + (g.SIZE if ax else g.SIZE / 2))); S = [g.R * k, g.R]; A, B = ends(i, ax, at), ends(j, ax, at); G, C, F = g.load(H['cells'][i]['box'], H['classes']); T = [(e[0], e[1], int(c)) for q, c in zip(G, C) for e in (q[0], q[-1]) if abs(e[ax] - at) < 1e-7]; n += len(T)
            for c in range(H['classes']):
                a, b, t = [np.array([p[:2] for p in V if p[2] == c]).reshape(-1, 2) * S for V in (A, B, T)]
                if not len(a) or not len(b): one += len(a) + len(b); continue
                da, ia = cKDTree(b).query(a); db, ib = cKDTree(a).query(b); m = [(p, ia[p]) for p in range(len(a)) if ib[ia[p]] == p and da[p] <= 2.4 * lim]; both += len(m); one += len(a) + len(b) - 2 * len(m); K = cKDTree(t) if len(t) else None
                for p, q in m: e = K.query((a[p] + b[q]) / 2)[0] if K else 9e9; off.append(e); right += e <= 100; wrong += e > 100
    off = np.array(off); print(json.dumps(dict(name=f.split('/')[-1], real_crossings_all_lanes=n, joined_pairs=both, ends_left_alone=one, share_of_ends_joined=round(2 * both / (2 * both + one), 4), pairs_not_near_a_real_crossing=int(wrong), middle_to_real_crossing_m=[round(float(v), 1) for v in (np.median(off), np.percentile(off, 95), off.max())])))
