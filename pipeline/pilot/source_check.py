"""PILOT. Is the ready extract (Overture) the same as OpenStreetMap itself? Reads a raw OpenStreetMap file of one region from another server and compares it: km by class, position, class and road number at random points."""
import osmium, sys, numpy as np, shapely, graph as g, math, os
CL = {c: i for i, c in enumerate(g.CL)}; name = sys.argv[1]; f = f'{g.WORK}/raw/osm/{name}.pbf'; W, C, F = [], [], []
fp = osmium.FileProcessor(f, osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.TagFilter(*[('highway', c) for c in g.CL[:4]]))
for w in fp:
    p = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
    if len(p) > 1: W.append(np.array(p)); C.append(CL[w.tags['highway']]); F.append(w.tags.get('ref', '').split(';')[0].strip())
C = np.array(C); L = shapely.linestrings(np.concatenate(W), indices=np.repeat(np.arange(len(W)), [len(p) for p in W])); lat = np.array([p[:, 1].mean() for p in W]); ln = np.array([np.hypot((q := np.diff(p, axis=0))[:, 0] * math.cos(math.radians(p[0, 1])), q[:, 1]).sum() for p in W]) * g.R / 1000
rng = np.random.default_rng(5); j = rng.choice(len(W), 12000, p=ln / ln.sum()); p = shapely.line_interpolate_point(L[j], rng.random(len(j)), normalized=True); x, y = shapely.get_x(p), shapely.get_y(p); e = np.full(len(j), np.nan); okc = np.zeros(len(j), bool); okr = np.zeros(len(j), bool)
for cx, cy in {(int((a + 180) // g.SIZE), int((b + 90) // g.SIZE)) for a, b in zip(x, y)}:
    box = (cx * g.SIZE - 180, cy * g.SIZE - 90, cx * g.SIZE - 180 + g.SIZE, cy * g.SIZE - 90 + g.SIZE); m = np.flatnonzero((x >= box[0]) & (x < box[2]) & (y >= box[1]) & (y < box[3])); G, c, r = g.load(box, 4)
    if not G: continue
    k = math.cos(math.radians(cy * g.SIZE - 90 + g.SIZE / 2)); S = [g.R * k, g.R]; T = shapely.STRtree([shapely.linestrings(q * S) for q in G]); P = shapely.points(np.stack([x[m], y[m]], 1) * S); e[m] = T.query_nearest(P, return_distance=True, all_matches=False)[1]
    for i, q in zip(m, P): v = T.query(q, predicate='dwithin', distance=5.); okc[i] = any(c[t] == C[j[i]] for t in v); okr[i] = any(r[t] == F[j[i]] for t in v)
h = np.array([bool(F[i]) for i in j])
import re, collections; n_ = lambda v: re.sub(r'[^0-9A-Z]', '', v.upper()); kind = collections.Counter(); ex = []        # what is wrong with the numbers?
for cx, cy in {(int((a + 180) // g.SIZE), int((b + 90) // g.SIZE)) for a, b in zip(x[:4000], y[:4000])}:
    box = (cx * g.SIZE - 180, cy * g.SIZE - 90, cx * g.SIZE - 180 + g.SIZE, cy * g.SIZE - 90 + g.SIZE); m = [i for i in range(4000) if h[i] and box[0] <= x[i] < box[2] and box[1] <= y[i] < box[3]]; g.ref_of = lambda v: '|'.join(q['ref'] or '' for q in v or []); G, c, r = g.load(box, 4)
    if not G: continue
    T = shapely.STRtree([shapely.linestrings(q) for q in G])
    for i in m: v = T.query(p[i], predicate='dwithin', distance=5e-5); A = '|'.join(r[t] for t in v if c[t] == C[j[i]]); B = F[j[i]]; q = 'same' if B in A.split('|') else 'other spelling' if n_(B) in [n_(z) for z in A.split('|')] else 'missing' if not A.strip('|') else 'different'; kind[q] += 1; ex += [(B, A)] if q in ('different', 'other spelling') and len(ex) < 8 else []
print(dict(kind), ex); print(name, 'raw OSM km', {g.CL[i]: int(ln[C == i].sum()) for i in range(4)}, '| within 5 m of Overture', f'{np.nanmean(e < 5):.2%}', 'p99 m', round(float(np.nanpercentile(e, 99)), 2), '| same class', f'{okc.mean():.2%}', '| same number where OSM has one', f'{okr[h].mean():.2%}')
