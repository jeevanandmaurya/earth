#!/usr/bin/env python3
"""Step 7: the first definitions, from the training points only, and an honest test on the test blocks.

    python3 pipeline/colours/definitions.py     # 1 min; writes definitions.csv, bare_ground.csv, explained.json

A season is the local one: the southern half of the world is moved by six months, so in the tropics 'summer' is mostly the rainy half.
Averages are over points, not readings: every point counts once per season. Colours are linear sRGB reflectance.
Soil: SoilGrids 2.0, 0-5 cm, 5 km (ISRIC, CC BY 4.0). Rock class: the project's own map in base.bin (hand-made, coarse).
"""
from common import *
import gzip, json, warnings, io
import pandas as pd, rasterio
from pyproj import Transformer
from sklearn.ensemble import HistGradientBoostingRegressor as GB, RandomForestRegressor as RF
warnings.filterwarnings('ignore'); C = ['r', 'g', 'b']; L = np.array([.2126, .7152, .0722]); SEAS = ['winter', 'spring', 'summer', 'autumn']; SOIL = ['soc', 'clay', 'sand', 'cfvo', 'phh2o']
d = pd.read_csv(os.path.join(OUT, 'samples.csv.gz'), keep_default_na=False)
d['group'] = d.climate.map(GROUP_OF); d['mon'] = d.month.str[5:].astype(int); d['lm'] = np.where(d.lat < 0, (d.mon + 5) % 12 + 1, d.mon); d['season'] = np.array(SEAS)[(d.lm % 12) // 3]
pt = d.groupby('id').first().reset_index()[['id', 'lat', 'lon']]
def soil(v):
    f = os.path.join(WORK, 'soil', f'{v}_0-5cm_mean_5000.tif'); os.makedirs(os.path.dirname(f), exist_ok=True)
    if not os.path.exists(f): open(f, 'wb').write(requests.get(f'https://files.isric.org/soilgrids/latest/data_aggregated/5000m/{v}/{v}_0-5cm_mean_5000.tif', timeout=300).content)
    with rasterio.open(f) as r:
        x, y = Transformer.from_crs(4326, r.crs, always_xy=True).transform(pt.lon.values, pt.lat.values); a = np.array([q[0] for q in r.sample(zip(x, y))], float); a[a == r.nodata] = np.nan; return a
for v in SOIL: pt[v] = soil(v) / 10.      # soc g/kg, clay and sand %, cfvo stones vol %, pH
b = np.frombuffer(gzip.open(os.path.join(ROOT, 'web/assets/base.bin')).read(), np.uint8); N = 1800 * 3600; rock = np.cumsum(b[N * 6 + 12 * 360 * 180:][:N].reshape(1800, 3600), 1, dtype=np.uint8) & 15
import yaml
ROCK = list(yaml.safe_load(open(os.path.join(ROOT, 'data/geosphere/rocks.yaml')))); pt['rock'] = np.array(ROCK + ['?'] * 16)[rock[((90 - pt.lat) * 10).astype(int), ((pt.lon + 180) * 10).astype(int) % 3600]]
d = d.merge(pt.drop(columns=['lat', 'lon']), on='id')

# one value per point and season
key = ['id', 'cover', 'climate', 'group', 'season', 'part', 'lat', 'rock', *SOIL]; ps = d.groupby(key, dropna=False)[C + ['sd_r', 'sd_g', 'sd_b', 'lm']].mean().reset_index(); tr, te = ps[ps.part == 'train'], ps[ps.part == 'test']
rows = []
def row(x, cover, group, season):
    p = x.groupby('id')[C].mean() if season == '*' else x.set_index('id')[C]; m, s, md = p.mean(), p.std(), p.median(); l = p.values @ L
    rows.append([cover, group, season, len(p), *m.round(4), *s.round(4), *md.round(4), *np.percentile(l, [10, 90]).round(4), *x[['sd_r', 'sd_g', 'sd_b']].mean().round(4)])
for c in COVER.values():
    x = tr[tr.cover == c]; row(x, c, '*', '*')
    for s in SEAS: y = x[x.season == s]; len(y) >= 8 and row(y, c, '*', s)
    for g in GROUP:
        y = x[x.group == g]; y.id.nunique() >= 8 and row(y, c, g, '*')
        for s in SEAS: z = y[y.season == s]; len(z) >= 8 and row(z, c, g, s)
T = pd.DataFrame(rows, columns='cover climate_group season points r g b spread_r spread_g spread_b median_r median_g median_b luminance_p10 luminance_p90 inside_r inside_g inside_b'.split()); T.to_csv(os.path.join(OUT, 'definitions.csv'), index=False); log('definitions', len(T))

# ---- how much is explained on the test points
def lab(c):
    X = np.clip(c, 1e-5, None) @ np.array([[.4124564, .2126729, .0193339], [.3575761, .7151522, .1191920], [.1804375, .0721750, .9503041]]) / [.95047, 1, 1.08883]; f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); return np.stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])], 1)
def score(y, p, m):
    r2 = lambda a, q, z: 1 - ((a - q) ** 2).sum() / ((a - z) ** 2).sum(); ly, lp, lm = (np.log(np.maximum(v @ L, .004)) for v in (y, p, m)); LY, LP, LM = lab(y), lab(p), lab(m); de = np.linalg.norm(LY - LP, axis=1)
    return {'R2_red': r2(y[:, 0], p[:, 0], m[:, 0]), 'R2_green': r2(y[:, 1], p[:, 1], m[:, 1]), 'R2_blue': r2(y[:, 2], p[:, 2], m[:, 2]), 'R2_log_brightness': r2(ly, lp, lm), 'R2_tint_Lab_ab': r2(LY[:, 1:], LP[:, 1:], LM[:, 1:]), 'dE76_median': float(np.median(de)), 'dE76_p90': float(np.percentile(de, 90)), 'brightness_error_median_pct': float(np.median(np.abs(np.exp(lp - ly) - 1)) * 100)}
def table(tr, te, keys, least=8):
    """mean of the training points in the finest cell with enough points, else the next wider one"""
    p = np.tile(tr[C].mean().values, (len(te), 1))
    for n in range(1, len(keys) + 1):
        g = tr.groupby(keys[:n])[C].agg(['mean', 'size']); i = pd.MultiIndex.from_frame(te[keys[:n]]) if n > 1 else te[keys[0]]; q = g.reindex(i); ok = (q['r']['size'].fillna(0) >= least).values; p[ok] = np.stack([q[c]['mean'].values for c in C], 1)[ok]
    return p
def boost(tr, te, num, cat):
    A, B = tr[num].astype(float).copy(), te[num].astype(float).copy()
    for c in cat: u = {v: i for i, v in enumerate(sorted(tr[c].unique()))}; A[c], B[c] = tr[c].map(u).astype(float), te[c].map(u).astype(float)
    mask = [c in cat for c in A.columns]; f = lambda y: np.log(np.maximum(y, .002)); out = []
    for c in C: m = GB(max_iter=250, learning_rate=.05, min_samples_leaf=25, l2_regularization=1, categorical_features=mask, random_state=1).fit(A, f(tr[c])); r = tr[c].values / np.exp(m.predict(A)); out.append(np.exp(m.predict(B)) * r.mean())
    return np.stack(out, 1)
E = {}
for nm, k in (('all', ps.cover != ''), ('without_snow_class', ps.cover != 'snow')):
    a, b_ = ps[k & (ps.part == 'train')], ps[k & (ps.part == 'test')]; y = b_[C].values; m = np.tile(a[C].mean().values, (len(y), 1))
    P = {'cover': table(a, b_, ['cover']), 'climate': table(a, b_, ['group']), 'cover+climate': table(a, b_, ['cover', 'group']), 'cover+climate+season (the definitions table)': table(a, b_, ['cover', 'group', 'season'])}
    P['learned: cover, climate code, month, latitude'] = boost(a.assign(al=a.lat.abs()), b_.assign(al=b_.lat.abs()), ['lm', 'al'], ['cover', 'climate']); P['learned: the same + soil and rock'] = boost(a.assign(al=a.lat.abs()), b_.assign(al=b_.lat.abs()), ['lm', 'al', *SOIL], ['cover', 'climate', 'rock'])
    E[nm] = {'test_points': int(b_.id.nunique()), 'test_values': len(b_), **{q: {i: round(float(j), 3) for i, j in score(y, v, m).items()} for q, v in P.items()}}
    best = P['cover+climate+season (the definitions table)']
    E[nm]['definitions_table_by_cover'] = {c: {'test_points': int(b_[z].id.nunique()), **{i: round(float(j), 3) for i, j in score(y[z], best[z], np.tile(a[a.cover == c][C].mean().values, (z.sum(), 1))).items()}} for c in COVER.values() if (z := (b_.cover == c).values).sum() > 20}
# what is left: between points of one cell, or between seasons and readings of one point
e = d[d.cover != 'snow'].copy(); e['l'] = np.log(np.maximum(e[C].values @ L, .004)); e['cell'] = e.cover + e.group + e.season; tot = e.l.var(); cell = e.groupby('cell').l.transform('mean'); r = e.l - cell; pmean = r.groupby(e.id).transform('mean')
E['where_log_brightness_varies'] = {'between_cells_cover_climate_season': round(cell.var() / tot, 3), 'between_points_of_a_cell': round(pmean.var() / tot, 3), 'between_months_of_a_point': round((r - pmean).var() / tot, 3), 'note': 'all points, snow class left out'}

# ---- bare ground against soil and rock
bp = d[d.cover == 'bare'].groupby(['id', 'part', 'climate', 'group', 'rock', *SOIL], dropna=False)[C].mean().reset_index(); bp['lum'] = bp[C].values @ L; bp['redness'] = bp.r / bp.b.clip(lower=.004); bt, be = bp[bp.part == 'train'], bp[bp.part == 'test']; R = []
def cut(x, by, name): m = x[C].median(); R.append([by, name, len(x), *m.round(4), *x[C].std().round(4), round(x.lum.median(), 4), round(x.redness.median(), 2)])
for g in GROUP: x = bt[bt.group == g]; len(x) >= 8 and cut(x, 'climate', g)
for k in ROCK: x = bt[bt.rock == k]; len(x) >= 8 and cut(x, 'rock', k)
for v in SOIL:
    q = np.nanpercentile(bt[v], [0, 20, 40, 60, 80, 100])
    for i in range(5): x = bt[(bt[v] >= q[i]) & ((bt[v] < q[i + 1]) | (i == 4))]; len(x) >= 8 and cut(x, v, f'{q[i]:.1f} to {q[i + 1]:.1f}')
pd.DataFrame(R, columns='by class points r g b spread_r spread_g spread_b luminance red_over_blue'.split()).to_csv(os.path.join(OUT, 'bare_ground.csv'), index=False)
E['bare_ground'] = {'train_points': len(bt), 'test_points': len(be), 'with_soil_facts': round(float(bp.soc.notna().mean()), 3), 'rank_correlation': {v: {'brightness': round(bt[v].corr(bt.lum, 'spearman'), 2), 'red_over_blue': round(bt[v].corr(bt.redness, 'spearman'), 2)} for v in SOIL}}
y = be[C].values; m = np.tile(bt[C].mean().values, (len(y), 1)); sc = lambda p: {i: round(float(j), 3) for i, j in score(y, p, m).items()}
E['bare_ground'].update({'climate': sc(table(bt, be, ['group'])), 'rock': sc(table(bt, be, ['rock'])), 'learned: soil': sc(boost(bt, be, SOIL, [])), 'learned: soil, rock, climate': sc(boost(bt, be, SOIL, ['rock', 'climate']))})
json.dump(E, open(os.path.join(OUT, 'explained.json'), 'w'), indent=1)
for k in ('all', 'without_snow_class'):
    print(k, E[k]['test_points']); [print('  ', q, v) for q, v in E[k].items() if isinstance(v, dict) and 'R2_red' in v]
[print('  ', c, v) for c, v in E['without_snow_class']['definitions_table_by_cover'].items()]; print(E['where_log_brightness_varies']); [print(k, v) for k, v in E['bare_ground'].items()]
