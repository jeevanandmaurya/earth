"""The finished roads against raw OpenStreetMap files of whole regions from another server: random points on the real motorways to secondary roads, how far is ours?
MAP_WORK=folder python pipeline/check_osm.py region ... (raw/osm/region.pbf) -> docs/research/osm_check.json"""
import os, sys, json, math, collections, numpy as np, shapely; from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import check_roads as K; B = K.B; g = K.g; S = g.SIZE; CL = {c: i for i, c in enumerate(g.CL[:4])}
def one(name):
    f = f'{g.WORK}/work/osm_{name}.npz'
    if not os.path.exists(f):                                                    # points, their class and number
        import osmium; W, C, F = [], [], []; fp = osmium.FileProcessor(f'{g.WORK}/raw/osm/{name}.pbf', osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.TagFilter(*[('highway', c) for c in CL]))
        for w in fp:
            p = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
            if len(p) > 1: W.append(np.array(p)); C.append(CL[w.tags['highway']]); F.append(w.tags.get('ref', '').split(';')[0].strip())
        L = shapely.linestrings(np.concatenate(W), indices=np.repeat(np.arange(len(W)), [len(p) for p in W])); ln = np.array([np.hypot((q := np.diff(p, axis=0))[:, 0] * math.cos(math.radians(p[0, 1])), q[:, 1]).sum() for p in W]) * g.R / 1000; rng = np.random.default_rng(5); j = rng.choice(len(W), 60000, p=ln / ln.sum()); p = shapely.line_interpolate_point(L[j], rng.random(len(j)), normalized=True); np.savez(f, x=shapely.get_x(p), y=shapely.get_y(p), c=np.array(C)[j], r=np.array(F)[j], km=ln.sum())
    z = np.load(f); x, y, c, r = z['x'], z['y'], z['c'], z['r']; e = np.full(len(x), 9e9); okc = np.zeros(len(x), bool); okr = okc.copy(); cell = np.stack([(x + 180) // S, (90 - y) // S], 1).astype(int)
    for cx, cy in np.unique(cell, axis=0):
        D = K.read((cx, cy)); m = np.flatnonzero((cell == (cx, cy)).all(1))
        if D is None: continue
        k = math.cos(math.radians(90 - (cy + .5) * S)); F = np.array([S * g.R * k, S * g.R]); org = np.array([(cx + .5) * S - 180, 90 - (cy + .5) * S]); O = [B.pts(o[6], D['W'], D['H']) * F for o in D['out']]; T = B.segs(O); who = np.repeat(np.arange(len(O)), [len(p) - 1 for p in O]); P = shapely.points((np.stack([x[m], y[m]], 1) - org) * [g.R * k, g.R]); (a, _), d = T.query_nearest(P, return_distance=True, all_matches=False); e[m[a]] = d; q, t = T.query(P, predicate='dwithin', distance=55.)
        for a, h in zip(q, who[t]): okc[m[a]] |= D['out'][h][1] == c[m[a]]; okr[m[a]] |= D['out'][h][2] == r[m[a]]
    h = r != ''; return name, dict(km=round(float(z['km'])), points=len(x), within_55_m=float((e <= 55).mean()), median=round(float(np.median(e)), 1), beyond_1_km=float((e > 1000).mean()), same_class=float(okc.mean()), same_number=float(okr[h].mean()))
if __name__ == '__main__':
    with Pool(3) as P: R = dict(P.imap_unordered(one, sys.argv[1:]))
    for n, v in sorted(R.items()): print(n, v)
    json.dump(R, open(HERE + '/../docs/research/osm_check.json', 'w'), indent=0); sys.exit(any(v['within_55_m'] < .995 for v in R.values()))
