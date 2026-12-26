"""PILOT. "Rampur, Uttar Pradesh": places found by name and unit through the packed tree, against GeoNames read directly. MAP_WORK=folder python search.py (after tree.py 2 and tree.mjs, which proves that the decoder gives back place_unit_2.bin)"""
import os, zlib, json, pickle, collections, numpy as np
W = os.environ['MAP_WORK'] + '/work/'; rows, A1, A2, _ = pickle.load(open(W + 'rows.pkl', 'rb')); U = json.load(open(W + 'units_2.json')); un = np.fromfile(W + 'place_unit_2.bin', np.uint32); xy = np.fromfile(W + 'place_xy.bin', np.int32).reshape(-1, 3); P = []; CN = {l.split('\t')[0]: l.split('\t')[4] for l in open(os.environ['MAP_WORK'] + '/geonames/countryInfo.txt', encoding='utf8') if l[0] != '#'}
for k in range(3): P += [(int(a), n) for a, n in ((l.split('\t', 1)[0], l.rstrip('\n').rsplit('\t', 1)[1]) for l in open(W + f'places_{k}.tsv', encoding='utf8'))]
mine = lambda n: n == 'Rampur' or zlib.crc32(n.encode()) % 6 == 0   # a sixth of all names is enough
P.sort(key=lambda p: p[0]); S = 360 / 262144; tree = collections.defaultdict(list); true = collections.defaultdict(list)
for i, (_, n) in enumerate(P):
    if un[i] == 0xFFFFFFFF or not mine(n): continue
    u = int(un[i]); at = (90 - (xy[i, 2] + .5) * S, (xy[i, 1] + .5) * S - 180); above = set()   # a state and its district can have the same name
    while u >= 0: above.add(U[u][1]); u = U[u][2]
    for a in above: tree[n, a].append(at)
for r in rows:
    if not mine(r[1]): continue
    a = A1.get(f'{r[5]}.{r[6]}'); b = A2.get(f'{r[5]}.{r[6]}.{r[7]}') if a else None
    for u in {a, b, CN.get(r[5])} - {None}: true[r[1], u].append((r[2], r[3]))
# build_places.py moves places with rounded coordinates onto buildings, by 1/120 degree at most: that much, and the grid, is allowed
def same(a, b): a, b = np.array(sorted(a)), list(b); return len(a) == len(b) and all(any(abs(p[0] - q[0]) < .0098 and abs(p[1] - q[1]) < .0098 for q in b) for p in a)
q = ('Rampur', 'Uttar Pradesh'); print(*q, '| tree', len(tree[q]), 'places | GeoNames', len(true[q]), '| same places', same(tree[q], true[q])); K = [k for k in true]; rng = np.random.default_rng(4); ok = 0; bad = []
for i in rng.choice(len(K), 20000, False): s = same(tree.get(K[i], []), true[K[i]]) ; ok += s; bad += [] if s else [(K[i], len(tree.get(K[i], [])), len(true[K[i]]))]
many = [k for k in K if len(true[k]) > 3]; m = sum(same(tree.get(many[i], []), true[many[i]]) for i in rng.choice(len(many), 5000, False)); print('20,000 random "name, unit" questions answered exactly:', f'{ok / 20000:.2%}', '| 5,000 with four or more places of that name in the unit:', f'{m / 5000:.2%}', '| examples of failures', bad[:6])
