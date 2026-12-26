"""PILOT. Compares the regenerated roads with the map they came from. Points are drawn at random along the ORIGINAL lines (both sides of divided roads, before any cleaning) and along
the regenerated ones, so nothing the encoder believed is trusted. MAP_WORK=folder python check.py out/1_25_4 ..."""
import sys, os, pickle, json, numpy as np, shapely, graph as g, math
from multiprocessing import Pool
FIX = '--fix' in sys.argv; GAP = [0, 10, 20, 30, 42, 60]
def one(a):
    c, d, lim, cl, one_, mode = a; LM = np.where(np.arange(5) >= 3, 2 if mode == 3 else 1, 1) * lim; rng = np.random.default_rng(int(abs(c['box'][0] * 1000 + c['box'][1]))); G, C, F = g.load(c['box'], cl); k = math.cos(math.radians((c['box'][1] + c['box'][3]) / 2))
    s = c['s']; org = np.array([(c['box'][0] + c['box'][2]) / 2, (c['box'][1] + c['box'][3]) / 2]); M = lambda q: (q - org) * [g.R * k, g.R]; half = np.array([(c['box'][2] - c['box'][0]) / 2 * g.R * k, (c['box'][3] - c['box'][1]) / 2 * g.R])
    true = [M(q) for q in G]; tl = shapely.linestrings(np.concatenate(true), indices=np.repeat(np.arange(len(true)), [len(q) for q in true])); ln = shapely.length(tl); L = d['lines']; made = []; who = []; plain = []
    for i, l in enumerate(L):
        p = np.array(l[5], float).reshape(-1, 2) / s - half; p = p[np.r_[True, np.hypot(*(p[1:] - p[:-1]).T) > 1e-6]]
        if len(p) < 2: continue
        plain.append(len(made)); mid = shapely.linestrings(p); made.append(mid); who.append(i)
        if l[4]:
            for side in (-1, 1): made.append(shapely.offset_curve(mid, side * GAP[l[4]], join_style='mitre')); who.append(i)
    made = np.array(made); who = np.array(who); T = shapely.STRtree(made); att = np.array([[l[2], l[3], l[4]] for l in L]); plain = np.array(plain); ml = shapely.length(made[plain])
    n = min(20000, max(200, int(ln.sum() / 100))); j = rng.choice(len(tl), n, p=ln / ln.sum()); p = shapely.line_interpolate_point(tl[j], rng.random(n) * ln[j]); (a, b), e = T.query_nearest(p, return_distance=True, all_matches=False); ee = np.empty(n); ee[a] = e
    T2 = shapely.STRtree(tl); j2 = rng.choice(len(plain), n, p=ml / ml.sum()); q = shapely.line_interpolate_point(made[plain][j2], rng.random(n) * ml[j2]); (a2, b2), e2 = T2.query_nearest(q, return_distance=True, all_matches=False); back = np.empty(n); back[a2] = e2
    f = f"{g.WORK}/work/net3/{c['box'][0]}_{c['box'][1]}_{cl}_{lim}_{one_}.pkl"; net = [shapely.linestrings(q[2]) for q in pickle.load(open(f, 'rb'))[1]]; nl = shapely.length(net); T3 = shapely.STRtree(made[plain]); j3 = rng.choice(len(net), n, p=nl / nl.sum()); code = T3.query_nearest(shapely.line_interpolate_point(np.array(net)[j3], rng.random(n) * nl[j3]), return_distance=True, all_matches=False)[1]     # the coder alone, against the cleaned network
    if FIX:                                                                      # every 10 m of the original: what is over the limit goes back in as a line of its own, one point longer on both sides
        add = []
        for i in range(len(tl)):
            if i % 4000 == 0: d10 = [g.dense(q, 10.)[0] for q in true[i:i + 4000]]; ix = np.repeat(np.arange(len(d10)), [len(q) for q in d10]); al = np.concatenate(d10); (qa, qb), qe = T.query_nearest(shapely.points(al), return_distance=True, all_matches=False); er = np.empty(len(al)); er[qa] = qe; cut = np.concatenate([[0], np.cumsum([len(q) for q in d10])])
            r = er[cut[i % 4000]:cut[i % 4000 + 1]] > LM[C[i]]
            if r.any():
                e_ = np.flatnonzero(np.diff(np.r_[0, r.astype(int), 0]))
                for u, v in zip(e_[::2], e_[1::2]): p_ = d10[i % 4000][max(0, u - 1):v + 1]; add.append((p_, int(C[i]))) if len(p_) > 1 else None
        if add:
            xy, E, kk = pickle.load(open(f, 'rb')); xy = list(map(tuple, xy))
            for p_, c_ in add: E.append([len(xy), len(xy) + 1, p_, c_, '', 0.]); xy += [tuple(p_[0]), tuple(p_[-1])]
            pickle.dump((np.array(xy), E, kk), open(f.replace('_1.pkl', '_2.pkl'), 'wb'))
        else: pickle.dump(pickle.load(open(f, 'rb')), open(f.replace('_1.pkl', '_2.pkl'), 'wb'))
    # connected? two random points that the original network joins inside this cell: does the drawn one join them too?
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components as cc
    N0 = g.network(G, C, F, org, k); a0 = np.array([[q[0], q[1]] for q in N0.E]); c0 = cc(sp.coo_matrix((np.ones(len(a0)), a0.T), (len(N0.xy),) * 2))[1]; a1 = np.array([[l[0], l[1]] for l in L]); c1 = cc(sp.coo_matrix((np.ones(len(a1)), a1.T), (len(d['x']),) * 2))[1]; t0 = shapely.STRtree([shapely.linestrings(q[2]) for q in N0.E]); m0 = t0.query_nearest(p, all_matches=False)[1]; g0 = c0[a0[m0, 0]]; near1 = [T.query(x, predicate='dwithin', distance=LM.max() * 1.02 + 1) for x in p]; g1 = [set(c1[a1[who[v], 0]].tolist()) for v in near1]; o_ = rng.permutation(n); same = [(set() != g1[i] & g1[j_]) for i, j_ in zip(o_[:n // 2], o_[n // 2:]) if g0[i] == g0[j_]]
    near = [T.query(x, predicate='dwithin', distance=LM.max() * 1.02 + 1) for x in p[:3000]]; refs = [''] + c['refs']; okc = okr = nr = 0          # does some road within the limit have the right class, the right number?
    for i, v in enumerate(near):
        A = att[who[v]]; okc += bool(len(v)) and bool((A[:, 0] == C[j[i]]).any())
        if F[j[i]]: nr += 1; okr += any(refs[t] == F[j[i]] for t in A[:, 1])
    return dict(over=ee > LM[C[j]], joined=sum(same), pairs=len(same), code=code, e=ee, cls=C[j], back=back, okc=okc, nc=len(near), okr=okr, nr=nr, km=ml.sum() / 1000, true=ln.sum() / 1000)
if __name__ == '__main__':
    with Pool(3) as P:
        for name in [v for v in sys.argv[1:] if v[0] != '-']:
            H = json.load(open(name + '.json')); D = {d['i']: d for d in json.load(open(name + '.lines'))}; lim = H['lim']; R = P.map(one, [(c, D[i], lim, H['classes'], 0 if name.endswith('_both') else 2 if name.endswith('_fixed') else 1, H['mode']) for i, c in enumerate(H['cells']) if i in D], chunksize=1); e, b, c, z, ov = [np.concatenate([r[k] for r in R]) for k in ('e', 'back', 'cls', 'code', 'over')]; q = lambda v: [round(float(x), 1) for x in (np.median(v), np.percentile(v, 95), np.percentile(v, 99.9), v.max())]
            print(json.dumps(dict(name=name.split('/')[-1], points=len(e), error_m=dict(zip(['median', 'p95', 'p99.9', 'max'], q(e))), over_limit=round(float(ov.mean()), 5), p95_max_by_class={g.CL[k]: q(e[c == k])[1::2] for k in np.unique(c)}, missing=round(float((e > 2 * lim).mean()), 5), coder_alone=q(z), made_error=q(b), extra=round(float((b > 2 * lim).mean()), 5), joined=round(sum(r['joined'] for r in R) / max(1, sum(r['pairs'] for r in R)), 4), right_class=round(sum(r['okc'] for r in R) / sum(r['nc'] for r in R), 4), right_ref=round(sum(r['okr'] for r in R) / max(1, sum(r['nr'] for r in R)), 4))), flush=True)
