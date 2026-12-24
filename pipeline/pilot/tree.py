"""PILOT. Gives every place of places.bin the state, district and sub-district GeoNames writes for it, and numbers the units so that neighbours have near numbers.
MAP_WORK=folder python tree.py levels   -> work/units_L.json, work/place_unit_L.bin (u32 per place, in the order of places.bin). Uses work/places_*.tsv (places_dump.mjs) and work/rows.pkl (admin_codes.py)."""
import pickle, collections, numpy as np, json, sys, os
W = os.environ['MAP_WORK']; LV = int(sys.argv[1]); rows, A1, A2, ADM = pickle.load(open(W + '/work/rows.pkl', 'rb')); A3 = ADM['ADM3']; CN = {l.split('\t')[0]: l.split('\t')[4] for l in open(W + '/geonames/countryInfo.txt', encoding='utf8') if l[0] != '#'}
def chain(r):
    c, a, b, d = r[5:9]; o = [c]                                  # only codes that GeoNames itself lists as a unit; a missing middle level is skipped, never guessed
    if a and a != '00' and f'{c}.{a}' in A1:
        o.append(f'{c}.{a}')
        if b and f'{c}.{a}.{b}' in A2: o.append(f'{c}.{a}.{b}')
        if LV > 2 and d and f'{c}.{a}.{b}.{d}' in A3: o.append(f'{c}.{a}.{b}.{d}')
    return o
by = collections.defaultdict(list)
for i, r in enumerate(rows): by[r[1]].append(i)
P = []
for k in range(3): P += [l.rstrip('\n').split('\t') for l in open(f'{W}/work/places_{k}.tsv', encoding='utf8')]
P.sort(key=lambda p: int(p[0])); U = 360 / 262144; used = np.zeros(len(rows), bool); got = np.full(len(P), -1); miss = far = 0
for i, p in enumerate(P):                                         # python's sort is stable: the order inside an area is kept
    if p[4] == '15': continue
    x, y = (int(p[1]) + .5) * U - 180, 90 - (int(p[2]) + .5) * U; best, bi = 9e9, -1
    for j in by.get(p[5], ()):
        if not used[j]:
            d = abs(rows[j][2] - y) + abs(rows[j][3] - x) * .5
            if d < best: best, bi = d, j
    if bi < 0: miss += 1; continue
    used[bi] = True; got[i] = bi; far += best > .05
print('places', len(P), 'matched', int((got >= 0).sum()), 'not matched', miss, 'matched over 0.05 degree away', far)
un = {}; pos = collections.defaultdict(lambda: [0, 0, 0]); ch = [None] * len(P)
for i, j in enumerate(got):
    if j < 0: continue
    ch[i] = c = chain(rows[j])
    for u in c: q = pos[u]; q[0] += rows[j][2]; q[1] += rows[j][3]; q[2] += 1
def z(u): a, b, n = pos[u]; y, x = int((a / n + 90) * 1023 / 180), int((b / n + 180) * 1023 / 360); return sum((x >> k & 1) << 2 * k | (y >> k & 1) << 2 * k + 1 for k in range(10))
kids = collections.defaultdict(set); top = set()
for c in ch:
    if c: top.add(c[0]); [kids[a].add(b) for a, b in zip(c, c[1:])]
order = []
def walk(u): order.append(u); [walk(v) for v in sorted(kids[u], key=z)]
for u in sorted(top, key=z): walk(u)
num = {u: i for i, u in enumerate(order)}; par = {b: a for a in kids for b in kids[a]}; name = lambda u: CN.get(u) or A1.get(u) or A2.get(u) or A3[u][1]
json.dump([[u, name(u), num.get(par.get(u), -1)] for u in order], open(f'{W}/work/units_{LV}.json', 'w'), ensure_ascii=False)
out = np.full(len(P), 0xFFFFFFFF, np.uint32)
for i, c in enumerate(ch):
    if c: out[i] = num[c[-1]]
out.tofile(f'{W}/work/place_unit_{LV}.bin'); np.array([[int(p[0]), int(p[1]), int(p[2])] for p in P], np.int32).tofile(f'{W}/work/place_xy.bin'); np.save(f'{W}/work/match.npy', got); print('units', len(order), collections.Counter(u.count('.') for u in order))
