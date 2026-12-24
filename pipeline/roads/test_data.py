"""tests/roads.json: 120 cells drawn at random (by their number of roads), 25 random points of the real map in each (longitude, latitude, class, road number), from the raw data and not from the packed file; and the checksum of each unpacked cell. MAP_WORK=folder python test_data.py"""
import os, sys, json, math, subprocess, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import net, build as B; g = net.g; S = g.SIZE
def one(c):
    G, C, F = net.load(net.box_of(*c)); rng = np.random.default_rng(c[0] * 97 + c[1]); k = math.cos(math.radians(90 - (c[1] + .5) * S)); l = np.array([g.length(q * [k, 1]) for q in G])
    if not l.sum(): return None
    P = []
    for i in rng.choice(len(G), 25, p=l / l.sum()): p, t = G[i], rng.random(); d = np.hypot(*(np.diff(p, axis=0) * [k, 1]).T); s = np.r_[0, np.cumsum(d)]; x = t * s[-1]; j = min(len(d) - 1, int(np.searchsorted(s, x, 'right')) - 1); q = p[j] + (p[j + 1] - p[j]) * (x - s[j]) / max(d[j], 1e-15); P.append([round(float(q[0]), 6), round(float(q[1]), 6), int(C[i]), F[i]])
    return dict(c=list(c), p=P)
if __name__ == '__main__':
    I = B.cells(); n = np.load(B.W + '/work/w/cells.npy'); w = np.array([n[y, x] for x, y in I], float) ** .5; rng = np.random.default_rng(11); pick = [I[i] for i in rng.choice(len(I), 125, False, p=w / w.sum())]
    with B.Pool(4) as P: Z = [z for z in P.map(one, pick, chunksize=1) if z][:120]
    f = B.HERE + '/../../tests/roads.json'; json.dump(dict(cells=Z), open(f, 'w'), ensure_ascii=False, separators=(',', ':')); subprocess.run(['node', B.HERE + '/sums.mjs'], check=True); print(len(Z), 'cells', os.path.getsize(f), 'bytes')
