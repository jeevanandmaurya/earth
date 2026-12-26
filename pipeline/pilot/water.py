"""PILOT. Pairs of points for water.mjs: one at random along the drawn roads, one at the nearest spot of the original road. Bridges cross water, so only the DIFFERENCE between the two counts.
MAP_WORK=folder python water.py out/uttar_pradesh_1_50_4_fixed ... (needs the .lines files of decode.mjs) -> name.pairs"""
import sys, json, math, numpy as np, shapely, graph as g
from multiprocessing import Pool
def one(a):
    c, d, N = a; rng = np.random.default_rng(5); box = c['box']; k = math.cos(math.radians((box[1] + box[3]) / 2)); org = np.array([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]); half = np.array([(box[2] - box[0]) / 2 * g.R * k, (box[3] - box[1]) / 2 * g.R]); G, C, F = g.load(box, 4)
    P = [np.array(l[5], float).reshape(-1, 2) / c['s'] - half for l in d['lines']]; L = [shapely.linestrings(p) for p in P if len(p) > 1]; w = shapely.length(L); n = min(N, int(w.sum() / 200) + 1); j = rng.choice(len(L), n, p=w / w.sum()); p = shapely.line_interpolate_point(np.array(L)[j], rng.random(n) * w[j])
    t = np.array([shapely.linestrings((q - org) * [g.R * k, g.R]) for q in G]); i = shapely.STRtree(t).query_nearest(p, all_matches=False); o = np.empty((n, 2)); o[i[0]] = shapely.get_coordinates(shapely.line_interpolate_point(t[i[1]], shapely.line_locate_point(t[i[1]], p[i[0]]))); ll = lambda q: q / [g.R * k, g.R] + org
    return np.concatenate([ll(shapely.get_coordinates(p)), ll(o)], 1)
if __name__ == '__main__':
    with Pool(2) as P:
        for f in sys.argv[1:]:
            H = json.load(open(f + '.json')); D = {d['i']: d for d in json.load(open(f + '.lines'))}; json.dump(np.concatenate(P.map(one, [(c, D[i], 6000 // len(D) + 1) for i, c in enumerate(H['cells']) if i in D], chunksize=1)).round(6).tolist(), open(f + '.pairs', 'w'))
