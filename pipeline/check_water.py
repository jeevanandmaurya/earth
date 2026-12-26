"""Water. 1. Random spots of the drawn roads and the nearest spot of the real one, asked of the app's own ground: how often is only ours in the water? 2. The same roads on the ground the app builds from them: nothing but tunnels and bridges under water.
MAP_WORK=folder python pipeline/check_water.py [spots 200000] -> docs/research/water_check.json"""
import os, sys, json, math, subprocess, numpy as np, shapely; from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import check_roads as K; B = K.B; g = K.g; S = g.SIZE
def one(a):
    (cx, cy), N = a; D = K.read((cx, cy)); box = K.net.box_of(cx, cy)
    if D is None: return np.zeros((0, 6))
    k = math.cos(math.radians(90 - (cy + .5) * S)); F = np.array([S * g.R * k, S * g.R]); org = np.array([(cx + .5) * S - 180, 90 - (cy + .5) * S]); G = K.net.load(box)[0]; O = [(B.pts(o[6], D['W'], D['H']) * F, o[4], o[1]) for o in D['out']]; O = [o for o in O if len(o[0]) > 1]; L = np.array([shapely.linestrings(o[0]) for o in O]); w = shapely.length(L); rng = np.random.default_rng(cx * 200 + cy); j = rng.choice(len(L), N, p=w / w.sum()); p = shapely.line_interpolate_point(L[j], rng.random(N) * w[j])
    T = np.array([shapely.linestrings((q - org) * [g.R * k, g.R]) for q in G]); (a, b), _ = shapely.STRtree(T).query_nearest(p, all_matches=False, return_distance=True); o = shapely.get_coordinates(shapely.line_interpolate_point(T[b], shapely.line_locate_point(T[b], p[a]))); ll = lambda q: q / [g.R * k, g.R] + org
    return np.column_stack([ll(shapely.get_coordinates(p[a])), ll(o), np.array([O[i][1] for i in j[a]]), np.array([O[i][2] for i in j[a]])])
if __name__ == '__main__':
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 200000; I = B.cells(); M = np.load(B.W + '/work/w/cells.npy'); w = np.array([M[y, x] for x, y in I], float); rng = np.random.default_rng(3); c = rng.choice(len(I), n // 200, p=w / w.sum()); c, m = np.unique(c, return_counts=True)
    with Pool(4, maxtasksperchild=60) as P: A = np.concatenate(P.map(one, [(I[i], 200 * int(q)) for i, q in zip(c, m)], chunksize=2))
    A = A[np.argsort(np.floor((A[:, 0] + 180) / 7.5) * 100 + np.floor((90 - A[:, 1]) / 7.5), kind='stable')]; parts = np.array_split(A, 4); Q = []
    for i, p in enumerate(parts): f = f'{B.W}/work/water_{i}.json'; json.dump(p.round(7).tolist(), open(f, 'w')); Q.append(subprocess.Popen(['node', HERE + '/check_water.mjs', f], stdout=subprocess.PIPE))
    R = [json.loads(q.communicate()[0]) for q in Q]; T = {k: sum(r[k] for r in R) for k in R[0]}; J = dict(spots=T['n'], ours_in_water=T['ours'] / T['n'], real_in_water=T['real'] / T['n'], only_ours=T['only'] / T['n'], pieces_of_ground=T['chunks'], road_ground_points=T['ground'], still_under_water=T['under'], were_under_water=T['before']); print(json.dumps(J)); json.dump(J, open(HERE + '/../docs/research/water_check.json', 'w'), indent=0); sys.exit(J['only_ours'] > .001 or T['under'] > 0)
