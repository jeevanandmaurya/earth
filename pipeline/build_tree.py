"""State and district of every place. MAP_WORK=folder python pipeline/build_tree.py  -> web/assets/tree.bin (through build_tree.mjs), docs/research/districts.json
Needs work/rows.pkl (pilot/admin_codes.py: GeoNames places with their codes), work/match.npy (pilot/tree.py: which row each place of places.bin is), raw/div.parquet (pilot/outlines_fetch.py).
1 the codes GeoNames writes, only where GeoNames itself lists the unit   2 countries whose second level is badly filled but whose third is not use the third (rule, not a list)
3 a place without a district gets the one of the mapped outline it lies in, only in countries where outlines and codes agree for at least 95 % of a held-out half. Nothing else is ever guessed."""
import pickle, collections, json, os, subprocess, numpy as np, shapely, pyarrow.parquet as pq
W = os.environ['MAP_WORK']; HERE = os.path.dirname(os.path.abspath(__file__)); rows, A1, A2, ADM = pickle.load(open(W + '/work/rows.pkl', 'rb')); A3 = ADM['ADM3']; CN = {l.split('\t')[0]: l.split('\t')[4] for l in open(W + '/geonames/countryInfo.txt', encoding='utf8') if l[0] != '#'}
c, a, b, d = [np.array([r[i] for r in rows], object) for i in (5, 6, 7, 8)]; n = len(rows); lat, lon = np.array([r[2] for r in rows]), np.array([r[3] for r in rows]); state = np.full(n, '', object); two = state.copy(); three = state.copy()
for i in range(n):
    k = f'{c[i]}.{a[i]}'
    if a[i] and a[i] != '00' and k in A1:
        state[i] = k
        if b[i] and f'{k}.{b[i]}' in A2: two[i] = f'{k}.{b[i]}'
        if d[i] and f'{k}.{b[i]}.{d[i]}' in A3: three[i] = f'{k}.{b[i]}.{d[i]}'
by = collections.defaultdict(list); [by[v].append(i) for i, v in enumerate(c)]; by = {k: np.array(v) for k, v in by.items()}; dist = two.copy(); src = np.zeros(n, np.uint8); rep = {}
for k, v in by.items():
    s2, s3 = np.mean(two[v] != ''), np.mean(three[v] != ''); level = 2
    if s2 < .9 and s3 >= .95: dist[v] = three[v]; level = 3
    rep[k] = dict(places=len(v), state=round(float(np.mean(state[v] != '')), 4), district_codes=round(float(np.mean(dist[v] != '')), 4), level=level)
D = pq.read_table(W + '/raw/div.parquet', columns=['subtype', 'country', 'geometry']); sub = np.array(D['subtype'].to_pylist()); cc = np.array(D['country'].to_pylist()); rng = np.random.default_rng(3)
for k, v in by.items():
    gap = v[dist[v] == '']
    if not len(gap): continue
    o = np.flatnonzero((sub == 'county') & (cc == k)); known = v[dist[v] != '']; r = rep[k]; r['without'] = len(gap)
    if not len(o) or len(known) < 200: r['outlines'] = 'none' if not len(o) else 'cannot be checked'; continue
    g = shapely.make_valid(shapely.from_wkb(D['geometry'].take(o).to_numpy(zero_copy_only=False))); T = shapely.STRtree(g); shapely.prepare(g)
    def where(ix): x, y = T.query(shapely.points(lon[ix], lat[ix]), predicate='intersects'); out = np.full(len(ix), -1); out[x] = y; return out
    s = rng.permutation(known); s = s[:60000]; q = where(s); h = len(s) // 2; M = collections.defaultdict(collections.Counter)
    for x, y in zip(q[:h], dist[s[:h]]): M[x][y] += 1
    t = [M[x].most_common(1)[0][0] == y for x, y in zip(q[h:], dist[s[h:]]) if x >= 0 and x in M]; r['agree'] = round(float(np.mean(t)), 4) if t else 0; r['checked'] = len(t)
    if len(t) < 100 or r['agree'] < .95: r['outlines'] = 'rejected'; continue
    for x, y in zip(q[h:], dist[s[h:]]): M[x][y] += 1
    w = where(gap); done = 0
    for i, x in zip(gap, w):
        if x < 0 or x not in M: continue
        u, m = M[x].most_common(1)[0]
        if m < .9 * sum(M[x].values()) or (state[i] and not u.startswith(state[i] + '.')): continue       # an outline that names two districts, or another state than the place itself: leave the place as it is
        dist[i] = u; state[i] = '.'.join(u.split('.')[:2]); src[i] = 1; done += 1
    r['outlines'] = 'accepted'; r['filled'] = done
for k, v in by.items(): rep[k]['district'] = round(float(np.mean(dist[v] != '')), 4)
chain = [tuple(x for x in (c[i], state[i], dist[i]) if x) for i in range(n)]; got = np.load(W + '/work/match.npy'); pos = collections.defaultdict(lambda: [0, 0, 0]); kids = collections.defaultdict(set)
for i in got[got >= 0]:
    for u in chain[i]: q = pos[u]; q[0] += lat[i]; q[1] += lon[i]; q[2] += 1
    for x, y in zip(chain[i], chain[i][1:]): kids[x].add(y)
def z(u): q = pos[u]; y, x = int((q[0] / q[2] + 90) * 1023 / 180), int((q[1] / q[2] + 180) * 1023 / 360); return sum((x >> k & 1) << 2 * k | (y >> k & 1) << 2 * k + 1 for k in range(10)), u
order = []
def walk(u): order.append(u); [walk(v) for v in sorted(kids[u], key=z)]
for u in sorted({x[0] for x in (chain[i] for i in got[got >= 0])}, key=z): walk(u)
num = {u: i for i, u in enumerate(order)}; name = lambda u: CN.get(u) or A1.get(u) or A2.get(u) or A3[u][1]; depth = {u: 0 if '.' not in u else 1 if u.count('.') == 1 else 2 for u in order}
json.dump([[u, name(u), depth[u]] for u in order], open(W + '/work/tree_units.json', 'w'), ensure_ascii=False); out = np.full(len(got), 0xFFFFFFFF, np.uint32); m = got >= 0; out[m] = [num[chain[i][-1]] for i in got[m]]; out.tofile(W + '/work/tree_place.bin'); f = np.zeros(len(got), np.uint8); f[m] = src[got[m]]; f.tofile(W + '/work/tree_filled.bin')
tot = sum(r['places'] for r in rep.values()); has = int((dist != '').sum()); json.dump(dict(note='state, district: share of places that have one; agree: held-out places whose outline names the same district as GeoNames', places=tot, countries=rep), open(HERE + '/../docs/research/districts.json', 'w'), indent=0)
print('places', tot, 'state', round(float((state != '').mean()), 4), 'district from codes', round(float(((dist != '') & (src == 0)).mean()), 4), 'with outlines', round(has / tot, 4), 'units', len(order), 'max depth ok', collections.Counter(depth.values())); print('third level:', [k for k, r in rep.items() if r['level'] == 3]); print('rejected:', {k: r.get('agree') for k, r in rep.items() if r.get('outlines') == 'rejected'}); print('largest gaps left:', sorted(((round((1 - r['district']) * r['places']), k, r.get('outlines')) for k, r in rep.items()), reverse=True)[:15])
subprocess.run(['node', HERE + '/build_tree.mjs', W], check=True)
