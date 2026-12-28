"""Step 7: data/facts/things.json from everything counted so far.
usage: THINGS_RAW=... python pipeline/thing_facts/things.py       about 3 minutes
Squares: a) towns, 1 km, at least 500 m of street; b) 5 km, at least 5000 people; c) 10 km, at least 25 km2 of land outside towns. A square of a border belongs to each country with its own part.
A square speaks for a kind if it holds it and at least three OTHER kinds of the same group. That leaves out squares where somebody mapped everything and the thing is simply not there, so rare kinds come out too dense.
Therefore a second number: over all squares that hold many other kinds (LOTS), with and without the thing, the plain mean and the share that has it.
Along streets a third: the density that 5 % of the squares pass, close to what stands there where a kind is common and rarely mapped to the last one (see bias.py)."""
import json, re, colorsys, collections, numpy as np, pandas as pd
from common import *
LOTS = dict(a=8, b=8, c=5); MIN = 20; N = len(KINDS); REG = regions(); CODE = np.array(['-'] + CODES); country = npy('country').ravel(); town = npy('town').ravel()
def sig(x, n=3): return None if x is None or not np.isfinite(x) else int(x) if x == int(x) and abs(x) < 1e15 else (lambda v: int(v) if v == int(v) else v)(float(f'{x:.{n}g}'))
def quart(v): return [sig(q) for q in np.percentile(v, [25, 50, 75])]
def near():   # trees beside streets as a kind of their own, and how far things stand from the middle of the street
    key, off, kind, d = (npy('p_' + k) for k in ('key', 'off', 'kind', 'near')); T = []; U = []; HIST = np.zeros((N, len(CODES) + 1, 102), np.int64)
    for i in range(0, len(key), 10_000_000):
        s = slice(i, i + 10_000_000); k = key[s].astype(np.int64); c = cell((k % 720000 + off[s, 0]) / 2000 - 180, (k // 720000 + off[s, 1]) / 2000 - 90); b = np.minimum(d[s], 101).astype(np.int64); q = kind[s].astype(np.int64); np.add.at(HIST, (q, country[c], b), 1); j = (q == KID['tree']) & (b <= 60); u, n = np.unique(c[j], return_counts=True); U.append(u); T.append(n)
    u, inv = np.unique(np.concatenate(U), return_inverse=True); return HIST, u, np.bincount(inv, np.concatenate(T)).astype(np.int64)
def group(g, kinds, unit, base, ok, land, cl, wide):
    """unit: number of a cell's square (or -1), base: per square what to divide by, ok: squares that are large enough, cl: country of a square"""
    ids = [KID[k] for k in kinds]; n_sq = len(base); order = np.argsort(cl, kind='stable'); cut = np.searchsorted(cl[order], np.arange(len(CODE) + 1)); own = lambda i: order[cut[i]:cut[i + 1]]; zone = {r: np.concatenate([own(i) for i in cs]) for r, cs in REGION.items()}; proof = np.zeros(n_sq, np.int16); D = {}
    for k, i in zip(kinds, ids):
        a, b = AT[i], AT[i + 1]; c = KEY[a:b] - i * (H * W); v = (M if k in LINES | AREAS else NN)[a:b].astype(float) / (1e4 if k in AREAS else 1); total = np.bincount(country[c], v, len(CODE)); q = unit(c); j = q >= 0; s = np.bincount(q[j], v[j], n_sq) if j.any() else np.zeros(n_sq); D[k] = (total, s); 
        if k in PROOF[g]: proof += s > 0
    for k in kinds:
        total, s = D[k]; other = proof - ((s > 0) & (k in PROOF[g])); good = ok & (s > 0) & (other >= 3); care = ok & (other >= LOTS[g]); R = {}
        def row(at, tot): x = at[good[at]]; y = at[care[at]]; n = len(x); return [n, *(quart(s[x] / base[x]) if n else [None] * 3), sig(tot), sig(wide[x].sum()), len(y), *((sig(s[y].sum() / base[y].sum()), sig((s[y] > 0).mean(), 2)) if len(y) >= MIN else (None, None)), *([sig(np.percentile(s[x] / base[x], 95))] if g == 'a' and n >= 100 else [])]
        for r, cs in REGION.items(): R[r] = row(zone[r], total[cs].sum())
        for i in range(1, len(CODE)):
            if not total[i] or CODE[i] not in REG: continue
            v = row(own(i), total[i])
            if v[0] < MIN: up = next((r for r in REG[CODE[i]] if R[r][0] >= MIN), None); v = v[:9] + ['thin', up, *(R[up][1:4] if up else [])]
            R[CODE[i]] = v
        OUT[g][k] = {r: v for r, v in R.items() if v[4]}
    print(g, 'done', flush=True)
def shares(s, top=99, least=30, floor=.01):
    n = s.sum()
    if n < least: return None
    s = s.sort_values(ascending=False); s = s[(s / n >= floor)].head(top); return [int(n), {str(k): sig(v / n, 2) for k, v in s.items()}] + (['thin'] if n < 300 else [])
CSS = dict(white='ffffff', silver='c0c0c0', gray='808080', grey='808080', black='000000', red='ff0000', maroon='800000', yellow='ffff00', olive='808000', lime='00ff00', green='008000', aqua='00ffff', cyan='00ffff', teal='008080', blue='0000ff', navy='000080', fuchsia='ff00ff', magenta='ff00ff', purple='800080', brown='a52a2a', beige='f5f5dc', orange='ffa500', pink='ffc0cb', darkred='8b0000', darkgray='a9a9a9', darkgrey='a9a9a9', lightgray='d3d3d3', lightgrey='d3d3d3', dimgray='696969', dimgrey='696969', slategray='708090', slategrey='708090', darkslategray='2f4f4f', lightslategray='778899', lightslategrey='778899', tan='d2b48c', wheat='f5deb3', ivory='fffff0', khaki='f0e68c', cream='fffdd0', tomato='ff6347', firebrick='b22222', indianred='cd5c5c', salmon='fa8072', darksalmon='e9967a', lightsalmon='ffa07a', coral='ff7f50', chocolate='d2691e', sienna='a0522d', saddlebrown='8b4513', peru='cd853f', burlywood='deb887', sandybrown='f4a460', rosybrown='bc8f8f', bisque='ffe4c4', linen='faf0e6', antiquewhite='faebd7', cornsilk='fff8dc', lightyellow='ffffe0', lemonchiffon='fffacd', palegoldenrod='eee8aa', goldenrod='daa520', darkgoldenrod='b8860b', gold='ffd700', moccasin='ffe4b5', navajowhite='ffdead', peachpuff='ffdab9', papayawhip='ffefd5', blanchedalmond='ffebcd', oldlace='fdf5e6', floralwhite='fffaf0', whitesmoke='f5f5f5', gainsboro='dcdcdc', snow='fffafa', seashell='fff5ee', darkgreen='006400', forestgreen='228b22', seagreen='2e8b57', darkseagreen='8fbc8f', lightgreen='90ee90', palegreen='98fb98', olivedrab='6b8e23', darkolivegreen='556b2f', lightblue='add8e6', skyblue='87ceeb', lightskyblue='87cefa', steelblue='4682b4', lightsteelblue='b0c4de', royalblue='4169e1', cornflowerblue='6495ed', darkblue='00008b', midnightblue='191970', cadetblue='5f9ea0', powderblue='b0e0e6', lightpink='ffb6c1', darkorange='ff8c00', orangered='ff4500', crimson='dc143c', plum='dda0dd', violet='ee82ee', indigo='4b0082', lavender='e6e6fa', thistle='d8bfd8', mistyrose='ffe4e1', azure='f0ffff')
def rgb(v):
    v = v.strip().lower().replace(' ', '').replace('_', ''); v = CSS.get(v, v).lstrip('#')
    if len(v) == 3 and re.fullmatch('[0-9a-f]{3}', v): v = ''.join(c * 2 for c in v)
    return tuple(int(v[i:i + 2], 16) for i in (0, 2, 4)) if re.fullmatch('[0-9a-f]{6}', v) else None
def name(c):   # twelve names: white grey black beige brown red orange yellow green blue pink purple
    r, g, b = (x / 255 for x in c); h, l, s = colorsys.rgb_to_hls(r, g, b); h *= 360; chroma = max(r, g, b) - min(r, g, b)
    if l < .12: return 'black'
    if chroma < .08: return 'white' if l > .88 else 'black' if l < .2 else 'grey'
    if l > .93 and chroma < .12: return 'white'
    if chroma < .15 and 170 <= h < 255: return 'grey'      # slate
    if 300 <= h < 345 and l < .55: return 'red' if h >= 330 else 'purple'
    if h < 15 or h >= 345: return 'pink' if l > .72 else 'red' if chroma > .25 else 'brown'
    if h < 70 and l > .6 and chroma < .45: return 'beige'
    if h < 45: return 'orange' if l >= .42 and chroma > .55 else 'brown'
    if h < 70: return 'yellow' if l > .35 else 'brown'
    return 'green' if h < 170 else 'blue' if h < 255 else 'purple' if h < 300 else 'pink'
def colours(s):
    s = s.groupby(level='val').sum(); L = [(rgb(v), n) for v, n in s.items()]; L = [(c, n) for c, n in L if c]; n = sum(x[1] for x in L)
    if n < 30: return None
    G = collections.defaultdict(list); [G[name(c)].append((c, k)) for c, k in L]; o = {}
    for g, v in sorted(G.items(), key=lambda x: -sum(k for _, k in x[1])):
        w = np.array([k for _, k in v]); m = []
        if w.sum() / n < .01: continue
        for a in range(3): x = np.array([c[a] for c, _ in v]); j = np.argsort(x); m.append(int(x[j][np.searchsorted(np.cumsum(w[j]), w.sum() / 2)]))
        o[g] = [sig(w.sum() / n, 2), '#%02x%02x%02x' % tuple(m)]
    return [int(n), o] + (['thin'] if n < 300 else [])
FLOORS = [(1, 1, '1'), (2, 2, '2'), (3, 3, '3'), (4, 4, '4'), (5, 6, '5-6'), (7, 9, '7-9'), (10, 19, '10-19'), (20, 200, '20+')]
def metres(s): x = re.match(r'\s*(\d+(?:[.,]\d+)?)\s*(m|metre|meter|)s?\s*$', str(s)); return float(x[1].replace(',', '.')) if x else np.nan
def megawatt(s): x = re.match(r'\s*(\d+(?:[.,]\d+)?)\s*(kw|mw|w)p?\s*$', str(s).lower()); return float(x[1].replace(',', '.')) * dict(kw=1e-3, mw=1, w=1e-6)[x[2]] if x else np.nan
if __name__ == '__main__':
    OUT = dict(a={}, b={}, c={}); z = np.load(f'{RAW}/sums.npz'); HIST, tu, tn = near(); g = np.load(f'{RAW}/greenhouses.npy'); gu, gi = np.unique(g[:, 0].astype(np.int64), return_inverse=True)
    KEY = np.concatenate([z['key'], KID['tree_street'] * (H * W) + tu, KID['greenhouse_building'] * (H * W) + gu]); NN = np.concatenate([z['n'], tn, np.bincount(gi)]); M = np.concatenate([z['m'], np.zeros(len(tu)), np.bincount(gi, g[:, 1])]); AT = np.searchsorted(KEY, np.arange(N + 1) * (H * W))
    REGION = collections.defaultdict(list); [REGION[r].append(i) for i, c in enumerate(CODE) if c in REG for r in REG[c]]; pop = npy('pop').ravel(); land = npy('land').ravel(); S = np.load(f'{RAW}/streets.npz'); sc = S['key'] // 8; j = town[sc] > 0; cu, ci = np.unique(sc[j], return_inverse=True); km = np.bincount(ci, S['m'][j]) / 1000
    pos = lambda c: (lambda i: np.where((i < len(cu)) & (cu[np.minimum(i, len(cu) - 1)] == c), i, -1))(np.searchsorted(cu, c)); group('a', A[:A.index('tree') + 1] + ['tree_street'] + A[A.index('tree') + 1:], pos, km, km >= .5, None, country[cu], km)
    # signals by junction, over the squares that hold a signal and three other kinds
    jn, js = np.zeros(len(cu)), np.zeros(len(cu)); q = pos(S['jc']); jn[q[q >= 0]] = S['jn'][q >= 0]; js[q[q >= 0]] = S['js'][q >= 0]; cc = country[cu]
    a_, b_ = AT[KID['traffic_signals']], AT[KID['traffic_signals'] + 1]; q = pos(KEY[a_:b_] - KID['traffic_signals'] * H * W); has = np.zeros(len(cu), bool); has[q[q >= 0]] = True; J = {}
    prf = np.zeros(len(cu), np.int16)
    for k in PROOF['a']: q = pos(KEY[AT[KID[k]]:AT[KID[k] + 1]] - KID[k] * H * W); x = np.zeros(len(cu), bool); x[q[q >= 0]] = True; prf += x
    def jrow(m): x = m & (km >= .5) & (jn >= 5); y = x & has & (prf >= 4); w = x & (prf - has >= LOTS['a']); return [int(y.sum()), *(quart(js[y] / jn[y]) if y.any() else [None] * 3), int(jn[x].sum()), sig(jn[x].sum() / km[x].sum()) if x.any() else None, int(w.sum()), sig(js[w].sum() / jn[w].sum()) if w.sum() >= MIN else None]
    for r, cs in REGION.items(): J[r] = jrow(np.isin(cc, cs))
    for i in range(1, len(CODE)):
        if CODE[i] in REG and (cc == i).any(): v = jrow(cc == i); up = next((r for r in REG[CODE[i]] if J[r][0] >= MIN), None); J[CODE[i]] = v + (['thin', up, *(J[up][1:4] if up else [])] if v[0] < MIN else [])
    del jn, js
    def blocks(size, use, keep):   # squares of 5 or 10 km, one for each country in them
        U, P_, L_ = [], [], []
        for a in range(0, H * W, 1000 * W):   # 1000 rows at a time: a thousand is a multiple of both sizes, so no square is cut
            v = country[a:a + 1000 * W]; c = np.nonzero((v > 0) & use(a))[0]
            if len(c): k = ((c + a) // W // size * 8000 + c % W // size) * 256 + v[c]; u, i = np.unique(k, return_inverse=True); U.append(u); P_.append(np.bincount(i, pop[a:a + 1000 * W][c])); L_.append(np.bincount(i, land[a:a + 1000 * W][c]))
        u, p, l = map(np.concatenate, (U, P_, L_)); j = keep(p, l); u, p, l = u[j], p[j], l[j]; return u, p, l, (lambda q: (lambda i: np.where((i < len(u)) & (u[np.minimum(i, len(u) - 1)] == q), i, -1))(np.searchsorted(u, q)))
    u, p, l, find = blocks(5, lambda a: True, lambda p, l: p >= 5000); group('b', B, lambda c: find((c // W // 5 * 8000 + c % W // 5) * 256 + country[c]), np.maximum(p, 1) / 1e4, p >= 5000, None, u % 256, p)
    rural = town == 0; u, p, l, find = blocks(10, lambda a: rural[a:a + 1000 * W], lambda p, l: l >= 25); group('c', C + ['greenhouse_building'], lambda c: np.where(rural[c], find((c // W // 10 * 8000 + c % W // 10) * 256 + country[c]), -1), np.maximum(l, .01) / 100, l >= 25, None, u % 256, l)
    # ---- shares
    G = pd.read_pickle(f'{RAW}/tags.pkl'); G = G[G.index.get_level_values('c') > 0]; D = {}; one = [('power_tower', k) for k in ('design', 'structure', 'material')] + [('power_pole', k) for k in ('design', 'structure', 'material')] + [('utility_pole', 'material'), ('traffic_signals', 'traffic_signals'), ('crossing', 'crossing'), ('crossing', 'crossing:markings'), ('crossing', 'crossing:island'), ('bench', 'material'), ('street_lamp', 'lamp_mount'), ('fence', 'fence_type'),
        ('wall', 'wall'), ('wall', 'material'), ('bollard', 'bollard'), ('bollard', 'material'), ('bus_stop', 'shelter'), ('fire_hydrant', 'fire_hydrant:type'), ('fire_hydrant', 'colour'), ('post_box', 'post_box:type'), ('post_box', 'colour'), ('bicycle_parking', 'bicycle_parking'), ('waste_basket', 'material'), ('vending_machine', 'vending'), ('communication_tower', 'man_made'), ('mobile_phone_tower', 'tower:construction'),
        ('storage_tank', 'content'), ('advertising', 'advertising'), ('surveillance', 'camera:mount'), ('street_cabinet', 'street_cabinet'), ('worship', 'religion'), ('worship', 'denomination'), ('castle', 'castle_type'), ('memorial', 'memorial'), ('wayside_shrine', 'material'), ('wayside_cross', 'material'), ('chimney', 'material'), ('lighthouse', 'colour'), ('pitch', 'surface')]
    have = set(zip(G.index.get_level_values(0), G.index.get_level_values(1))); have_c = lambda x: {CODE[c]: v for c, v in x if CODE[c] in REG and v}
    for cls, key in one:
        if (cls, key) not in have: continue
        s = G[cls].xs(key, level='key'); s = s.groupby([s.index.get_level_values('c'), s.index.get_level_values('val').str.lower().str.strip().str.replace(' ', '_')]).sum(); D[cls + '/' + key] = have_c((c, colours(x.droplevel(0)) if key == 'colour' else shares(x.droplevel(0), 8, 30, .02)) for c, x in s.groupby(level=0))
    for key in ('leaf_type', 'genus', 'species'):
        s = G['tree'].xs(key, level='key'); s = s.groupby([s.index.get_level_values('c'), s.index.get_level_values('town'), s.index.get_level_values('val').str.replace(r'\s+[xX×]\s*', ' × ', regex=True).str.strip().str.capitalize() if key in ('genus', 'species') else s.index.get_level_values('val').str.lower()]).sum()
        for t in (True, False): x = s[s.index.get_level_values(1) == t].droplevel(1); D[f'tree/{key}/' + ('towns' if t else 'elsewhere')] = have_c((c, shares(y.droplevel(0), 12, 30, .005)) for c, y in x.groupby(level=0))
    # ---- wind turbines
    w = pd.read_pickle(f'{RAW}/turbines.pkl'); w['hub'] = w['height:hub'].map(metres); w['rotor'] = w['rotor:diameter'].map(metres); w['mw'] = w['generator:output:electricity'].map(megawatt); w.loc[~w.hub.between(8, 200), 'hub'] = np.nan; w.loc[~w.rotor.between(2, 320), 'rotor'] = np.nan; w.loc[~w.mw.between(.002, 25), 'mw'] = np.nan; WT = {}
    for c, x in [*w.groupby('c')]:
        if CODE[c] in REG: WT[CODE[c]] = [len(x)] + sum(([int(x[k].notna().sum()), *(quart(x[k].dropna()) if x[k].notna().sum() >= 5 else [None] * 3)] for k in ('hub', 'rotor', 'mw')), [])
    # ---- where things stand beside the street
    B_ = {}
    for k in A:
        h = HIST[KID[k]]
        if not h.sum() or k in ('fence', 'wall', 'hedge'): continue
        t = {}
        for i in range(1, len(CODE)):
            n = h[i].sum()
            if n >= 300 and CODE[i] in REG: c = np.cumsum(h[i, :100]); t[CODE[i]] = [int(n), sig(c[60] / n, 2), sig(np.searchsorted(c, c[-1] / 2) / 4 + .1, 2) if c[-1] else None]
        if t: B_[k] = t
    # ---- looks of buildings
    s = pd.read_pickle(f'{RAW}/style.pkl'); s = s[s.index.get_level_values('c') > 0]; E = {}
    for key in ('roof_shape', 'roof_material', 'facade_material', 'roof_color', 'facade_color', 'num_floors'):
        t = {}; x = s[key]
        for (c, use), y in x.groupby(level=['c', 'use']):
            if CODE[c] not in REG or use not in ('house', 'flats', 'commercial', 'industrial', 'religious', 'home'): continue
            y = y.droplevel([0, 1]); v = colours(y) if 'color' in key else None
            if key == 'num_floors': f = pd.to_numeric(pd.Series(y.index), errors='coerce').to_numpy(); y = pd.Series({n: int(y.to_numpy()[(f >= a) & (f <= b)].sum()) for a, b, n in FLOORS})
            if 'color' not in key: v = shares(y, 8, 30, .01 if key == 'num_floors' else .02)
            if v: t.setdefault(CODE[c], {})[use] = v
        al = x[~x.index.get_level_values('use').isin(['nothing'])].groupby(level=['c', 'val']).sum()
        for c, y in al.groupby(level=0):
            if CODE[c] not in REG: continue
            y = y.droplevel(0)
            if key == 'num_floors': f = pd.to_numeric(pd.Series(y.index), errors='coerce').to_numpy(); y = pd.Series({n: int(y.to_numpy()[(f >= a) & (f <= b)].sum()) for a, b, n in FLOORS})
            v = colours(y) if 'color' in key else shares(y, 8, 30, .01 if key == 'num_floors' else .02)
            if v: t.setdefault(CODE[c], {})['all'] = v
        E[key] = t
    pd.to_pickle(dict(OUT=OUT, J=J, D=D, WT=WT, B=B_, E=E), f'{RAW}/things.pkl'); from write import write; write()
