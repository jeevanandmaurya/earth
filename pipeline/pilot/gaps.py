"""PILOT. Places without a district code: how many lie inside a mapped district (Overture division areas)? And where GeoNames does name the district, do the outlines agree with it?
Agreement: every outline takes the district most of ITS places name in one half of the data; the other half is then asked."""
import pickle, numpy as np, shapely, pyarrow.parquet as pq, collections, os, unicodedata, difflib
W = os.environ['MAP_WORK']; rows, A1, A2, _ = pickle.load(open(W + '/work/rows.pkl', 'rb')); D = pq.read_table(W + '/raw/div.parquet'); sub = np.array(D['subtype'].to_pylist()); cc = np.array(D['country'].to_pylist()); G = D['geometry']; nm = [n['primary'] for n in D['names'].to_pylist()]; src = [q[0]['dataset'] for q in D['sources'].to_pylist()]
by = collections.defaultdict(list)
for i, r in enumerate(rows): by[r[5]].append(i)
def inside(c, kind, ix):
    k = np.flatnonzero((sub == kind) & (cc == c)); out = np.full(len(ix), -1)
    if not len(k) or not len(ix): return out
    g = shapely.make_valid(shapely.from_wkb(G.take(k).to_numpy(zero_copy_only=False))); shapely.prepare(g); p = shapely.points([(rows[i][3], rows[i][2]) for i in ix]); a, b = shapely.STRtree(g).query(p, predicate='intersects'); out[a] = k[b]; return out
rng = np.random.default_rng(3); tot = [0, 0, 0]; fill = {}
has = lambda r: bool(r[7]) and f'{r[5]}.{r[6]}.{r[7]}' in A2
gap = {c: [i for i in v if not has(rows[i])] for c, v in by.items()}
for c in sorted(gap, key=lambda c: -len(gap[c])):
    v = gap[c]
    if not v: continue
    s = np.array(v) if len(v) <= 4000 else rng.choice(v, 4000, False); q = inside(c, 'county', s); w = len(v) / len(s); tot[0] += len(v); tot[1] += w * (q >= 0).sum(); fill[c] = (len(v), round(float((q >= 0).mean()), 3), collections.Counter(src[i] for i in q if i >= 0).most_common(2))
print('places without a district', tot[0], 'inside a mapped one', round(tot[1]), f'{tot[1] / tot[0]:.1%}')
for c in list(fill)[:24]: print(c, *fill[c], end=' | ')
print()
for kind, col, tab in (('county', 7, A2), ('region', 6, A1)):
    for c in ('IN', 'PK', 'ID', 'MX', 'US', 'FR', 'NG', 'CN', 'BR', 'TR'):
        v = [i for i in by[c] if (has(rows[i]) if col == 7 else rows[i][6] not in ('', '00'))]; s = rng.choice(v, min(12000, len(v)), False); q = inside(c, kind, s); code = [f'{rows[i][6]}.{rows[i][7]}' if col == 7 else rows[i][6] for i in s]; h = len(s) // 2; M = collections.defaultdict(collections.Counter)
        for a, b in zip(q[:h], code[:h]): M[a][b] += 1
        t = [(M[a].most_common(1)[0][0] == b) for a, b in zip(q[h:], code[h:]) if a >= 0 and a in M]; print(kind, c, 'inside', f'{(q >= 0).mean():.1%}', 'agree', f'{np.mean(t):.1%}' if t else '-', end=' | ')
    print()
