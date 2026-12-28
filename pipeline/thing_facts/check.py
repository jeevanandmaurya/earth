"""Proves that data/facts/things.json and statistics.json are complete and their values plausible.
usage: python pipeline/thing_facts/check.py        a few seconds, needs only the repository; ends with an error if anything is wrong"""
import json, os, re, sys, yaml
from common import A, B, C, ROOT, regions
from write import OUT
bad = []; done = 0
def ok(x, *say):
    global done; done += 1
    if not x: bad.append(' '.join(map(str, say)))
F = f'{ROOT}/data/facts/'; t = json.load(open(F + 'things.json')); s = json.load(open(F + 'statistics.json')); REG = regions(); NAMES = {r for v in REG.values() for r in v}; SMALL = 'NRU MAF SXM VGB AIA MSR NFK SPM WLF NIU COK TKL BLM SHN PCN TUV'.split(); BIG = 'USA CAN MEX BRA ARG COL GBR FRA DEU ITA ESP POL NLD SWE RUS TUR EGY NGA KEN ZAF IND CHN JPN KOR IDN THA VNM PHL AUS IRN'.split()
ok(os.path.getsize(F + 'things.json') < 1.5e6, 'things.json is larger than 1.5 MB:', os.path.getsize(F + 'things.json'))
# ---- densities
for g, kinds in (('along_streets', A + ['tree_street']), ('by_people', B), ('outside_towns', C + ['greenhouse_building'])):
    for k in kinds:
        if k in OUT: continue
        ok(k in t[g], g, k, 'is missing')
        for c, v in t[g].get(k, {}).items():
            w = (k, c); thin = 'thin' in v; n = v[0]; total = v[1] if thin and not n else v[4]; ok(c in REG or c in NAMES, *w, 'is no code of countries.yaml'); ok(total and total > 0, *w, 'total'); ok(c in NAMES or (n < 20) == thin, *w, 'thin mark', n)
            if n: ok(0 < v[1] <= v[2] <= v[3], *w, 'quarters not in order', v[1:4])
            if thin: ok(len(v) == (7 if n else 4) and (v[-1] is None or t[g][k][v[-1]][0] >= 20), *w, 'region', v)
            elif n or c in REG: ok(len(v) == (10 if g == 'along_streets' and n >= 100 else 9) and (len(v) == 9 or v[9] >= v[3]) and v[5] >= 0 and (v[7] is None or v[7] >= 0) and (v[8] is None or 0 <= v[8] <= 100), *w, 'line', v)
for k in ('bench', 'waste_basket', 'fire_hydrant', 'bus_stop', 'traffic_signals', 'street_lamp', 'tree', 'crossing'): n = sum(c in REG and 'thin' not in v for c, v in t['along_streets'][k].items()); ok(n >= 40, k, 'has an own value in only', n, 'countries')
for c in BIG:
    for g, k in (('along_streets', 'traffic_signals'), ('along_streets', 'bus_stop'), ('along_streets', 'bench'), ('by_people', 'school'), ('by_people', 'worship'), ('by_people', 'fuel'), ('outside_towns', 'comm_tower'), ('outside_towns', 'power_tower')): ok(c in t[g][k], c, k, 'is missing')
def between(g, k, c, i, lo, hi): v = t[g][k][c][i]; ok(v is not None and lo <= v <= hi, k, c, v, 'not between', lo, hi)
for k, lo, hi in (('bench', .03, 60), ('street_lamp', .03, 120), ('traffic_signals', .03, 15), ('fire_hydrant', .03, 25), ('bus_stop', .03, 15), ('waste_basket', .03, 40)):      # one thing in a square of 30 km of street is the least there can be
    for c, v in t['along_streets'][k].items(): 'thin' not in v and v[0] and ok(lo <= v[2] <= hi, k, c, 'middle density', v[2])
for c in ('FRA', 'DEU', 'USA', 'JPN', 'IND', 'BRA'): between('by_people', 'school', c, 2, .2, 30); between('by_people', 'fuel', c, 2, .05, 10)
between('outside_towns', 'wind_turbine', 'DEU', 4, 15000, 45000); between('outside_towns', 'wind_turbine', 'DNK', 4, 2500, 12000); between('outside_towns', 'lighthouse', 'NOR', 4, 50, 3000); between('by_people', 'castle', 'DEU', 4, 1000, 30000)
ok(t['by_people']['worship:muslim']['TUR'][4] > 50 * t['by_people']['worship:christian']['TUR'][4] / 10, 'mosques of Turkey'); ok(t['by_people']['worship:shinto']['JPN'][4] > 1000, 'shrines of Japan'); ok(t['outside_towns']['hunting_stand']['DEU'][4] > t['outside_towns']['hunting_stand']['FRA'][4], 'hunting stands')
ok(all(not v[0] or 0 <= v[1] <= v[2] <= v[3] <= 100 for v in t['junctions']['values'].values()), 'signals by junction')
# ---- shares
def shares(v, names, col, *w):
    n, x, step = v[0], [i for i in v[1:] if i != 'thin'], 3 if col else 2; ok(n >= 30 and (n < 300) == ('thin' in v), *w, 'number', n); ok(len(x) % step == 0 and len(x) and all(0 <= i < len(names) for i in x[::step]) and all(0 < i <= 100 for i in x[1::step]) and sum(x[1::step]) <= 103, *w, 'shares', x); [ok(re.fullmatch('#[0-9a-f]{6}', i), *w, 'colour', i) for i in (x[2::3] if col else [])]
for k, r in t['kinds_within']['values'].items(): [shares(v, r['names'], k.endswith('/colour'), k, c) for c, v in r.items() if c != 'names']
for k, r in t['buildings']['values'].items(): [shares(v, r['names'], 'color' in k, k, c, u) for c, d in r.items() if c != 'names' for u, v in d.items()]
for k in ('power_tower/design', 'power_pole/material', 'traffic_signals/traffic_signals', 'tree/leaf_type/towns', 'tree/genus/towns', 'tree/species/towns', 'tree/species/elsewhere', 'bench/material', 'street_lamp/lamp_mount', 'fence/fence_type', 'crossing/crossing'): ok(len(t['kinds_within']['values'].get(k, {})) > 5, k, 'has few countries')
for k in ('roof_shape', 'roof_material', 'roof_color', 'facade_material', 'facade_color', 'num_floors'): ok(len(t['buildings']['values'].get(k, {})) > 30, k, 'has few countries')
for c in ('DEU', 'DNK', 'USA'): v = t['wind_turbines']['values'][c]; ok(40 <= v[3] <= 160 and 30 <= v[7] <= 180 and .3 <= v[11] <= 8, 'wind turbines', c, v)
# ---- published statistics
T = s['tables']; WANT = 'livestock crops vehicles_asia vehicles_europe vehicles_per_1000 household_goods floors walls piped_water_surveys piped_water_census electricity railways religion merchant_fleet fishing_fleet dwellings dwellings_europe car_colours car_bodies vehicle_km_europe vehicle_miles_gb vehicle_km_thailand km_per_vehicle traffic_counts parking_occupancy own_parking stray_animals'.split()
for k in WANT: ok(k in T, 'table', k, 'is missing')
for k, d in T.items():
    for f in ('title', 'source', 'url', 'licence', 'year', 'fields', 'values'): ok(d.get(f), k, 'has no', f)
    ok(not re.search(r'\bNC\b|non-?commercial', str(d.get('licence')), re.I), k, 'licence', d.get('licence')); k not in ('traffic_counts', 'parking_occupancy') and [ok(c in REG or c in SMALL, k, c, 'is no code of countries.yaml') for c in d['values']]
    for c, v in d['values'].items(): y = v[-1]; k not in ('traffic_counts', 'parking_occupancy', 'own_parking', 'car_colours', 'car_bodies') and ok(isinstance(y, int) and 1970 <= y <= 2027, k, c, 'year', y)
L = T['livestock']; get = lambda c, k: L['values'][c][L['fields'].index(k)]
ok(150e6 < get('IND', 'cattle') < 250e6, 'cattle of India'); ok(300e6 < get('CHN', 'pigs') < 550e6, 'pigs of China'); ok(15e6 < get('NZL', 'sheep') < 35e6, 'sheep of New Zealand'); ok(all(get(c, 'land_1000ha') is None or (get(c, 'pasture_1000ha') or 0) <= get(c, 'land_1000ha') * 1.02 for c in L['values']), 'pasture larger than the land')
ok(all(0 <= v[0] <= 100 for v in T['electricity']['values'].values()), 'electricity'); ok(all(v[2] is None or 0 <= v[2] <= 100 for v in T['railways']['values'].values()), 'railways'); ok(all(sum(v[1].values()) <= 101 for k in ('car_colours', 'car_bodies') for v in T[k]['values'].values()), 'cars'); ok(all(95 <= sum(v[5].values()) <= 101 for v in T['traffic_counts']['values'].values()), 'traffic counts'); ok(len(s['about']) and len(s['gaps']) >= 10, 'gaps')
ok(os.path.exists(f'{ROOT}/docs/cloud/thing-facts.md'), 'the report is missing')
print(done, 'checks,', len(bad), 'wrong'); [print(' -', b) for b in bad[:60]]; sys.exit(bool(bad))
