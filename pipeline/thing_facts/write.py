"""Writes data/facts/things.json from things.pkl: compact, one line a kind and country."""
import json, pickle, collections
from common import *
enc = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
r2 = lambda x: None if x is None else (lambda v: int(v) if v == int(v) else v)(float(f'{x:.2g}')) if x < 100 else round(x); pc = lambda x: None if x is None else round(100 * x) if x >= .095 else round(100 * x, 1)
# counted, but left out of the file to keep it under 1.5 MB: nobody asked for them
OUT = set('parking gate toilets atm information artwork waste_disposal bicycle_rental traffic_calming charging_station advertising park farmyard quarry watchtower'.split()) | {'pitch:' + k for k in 'running fitness shooting golf ice_hockey bowls softball hockey gaelic_games netball boules futsal multi badminton padel field_hockey table_tennis'.split()}
BESIDE = 'tree street_lamp utility_pole power_pole bench fire_hydrant waste_basket bollard street_cabinet post_box billboard bicycle_parking flagpole surveillance'.split()
def short(v, unit):   # as few signs as possible
    if 'thin' in v: return [0, v[4], 'thin', v[10]] if not v[0] else [v[0], *map(r2, v[1:4]), v[4], 'thin', v[10]]
    return [v[0], *map(r2, v[1:4]), v[4], round(v[5] / unit), v[6], r2(v[7]), pc(v[8]), *map(r2, v[9:])]
line = lambda r: ',\n'.join(f'"{c}":{enc(v)}' for c, v in sorted(r.items(), key=lambda x: (x[0].isupper(), x[0])))
def words(rows, leaf):   # the names once, then their numbers: a list of all names of a table, the most common first
    n = collections.Counter()
    for v in rows: n.update(v[1].keys())
    names = [k for k, _ in n.most_common()]; at = {k: i for i, k in enumerate(names)}; return names, lambda v: [v[0], *[x for k, q in v[1].items() for x in leaf(at[k], q)], *v[2:]]
def write():
    d = pickle.load(open(f'{RAW}/things.pkl', 'rb')); f = 'squares, 25 %, 50 %, 75 % of the density, total in the country, {} in the squares, careful squares, mean density there, % of them that have it'
    about = dict(source=f'Overture Maps {RELEASE} (base, transportation, buildings) and OpenStreetMap planet of {PLANET[-14:-8]}, both ODbL: © OpenStreetMap contributors, Overture Maps Foundation. People, land and towns: GHSL, European Commission JRC, CC BY 4.0', report='docs/cloud/thing-facts.md', codes='countries as in data/anthroposphere/countries.yaml, lower case names are its regions',
        fields=dict(along_streets=f.format('km of street') + ', density that 5 % of the squares pass (from 100 squares)', by_people=f.format('thousand people'), outside_towns=f.format('km2')), thin="fewer than 20 squares: [squares, 25 %, 50 %, 75 %, total in the country, 'thin', region], or without any square [0, total in the country, 'thin', region]. Use the line of that region in the same list; null: no region has 20 squares either. A country without a line has none mapped at all: use its region too",
        units=dict(along_streets='per km of town street; metres per km (total: metres) for ' + ', '.join(sorted(LINES)), by_people='per 10,000 people; hectares for industrial', outside_towns='per 100 km2 of land outside towns; hectares for greenhouse, greenhouse_building, solar_field'))
    out = ['{"about": ' + enc(about)]
    for g, t, unit in (('along_streets', 'a', 1), ('by_people', 'b', 1000), ('outside_towns', 'c', 1)): out.append(f'"{g}": {{\n' + ',\n'.join(f'"{k}": {{\n{line({c: short(v, unit) for c, v in r.items()})}\n}}' for k, r in d['OUT'][t].items() if r and k not in OUT) + '\n}')
    out.append('"junctions": {"fields": "squares with a signal, % of junctions with a signal 25 %, 50 %, 75 %, junctions in towns, junctions per km, careful squares, % there; thin: as above", "values": {\n' + line({c: [v[0], *map(pc, v[1:4]), v[4], r2(v[5]), v[6], pc(v[7])] + v[8:10] for c, v in d['J'].items() if v[4]}) + '\n}}')
    out.append('"wind_turbines": {"fields": "turbines, number with hub height, m 25 %, 50 %, 75 %, number with rotor diameter, m 25 %, 50 %, 75 %, number with power, MW 25 %, 50 %, 75 %", "values": {\n' + line(d['WT']) + '\n}}')
    out.append('"beside_street": {"fields": "number in towns, % within 15 m of the middle of a street, middle distance in m of those within 25 m", "values": {\n' + ',\n'.join(f'"{k}": {{\n{line({c: [v[0], pc(v[1]), v[2]] for c, v in r.items()})}\n}}' for k, r in d['B'].items() if k in BESIDE) + '\n}}')
    T = []
    for k, r in d['D'].items():
        col = k.endswith('/colour'); names, f = words(r.values(), (lambda i, q: (i, pc(q[0]), q[1])) if col else lambda i, q: (i, pc(q)))
        if r: T.append(f'"{k}": {{"names":{enc(names)},\n{line({c: f(v) for c, v in r.items()})}\n}}')
    out.append('"kinds_within": {"fields": "number tagged, then in turn: place in names (from 0), % (colours: and the middle colour); last thin if under 300; under 30 left out", "values": {\n' + ',\n'.join(T) + '\n}}'); T = []
    for k, r in d['E'].items():
        col = 'color' in k; names, f = words([v for x in r.values() for v in x.values()], (lambda i, q: (i, pc(q[0]), q[1])) if col else lambda i, q: (i, pc(q))); T.append(f'"{k}": {{"names":{enc(names)},\n{line({c: {u: f(v) for u, v in x.items()} for c, x in r.items()})}\n}}')
    out.append('"buildings": {"fields": "by use: number tagged, then in turn: place in names (from 0), % (colours: and the middle colour); last thin if under 300; home: house or flats, not said which", "values": {\n' + ',\n'.join(T) + '\n}}')
    s = ',\n'.join(out) + '\n}\n'; json.loads(s); os.makedirs(f'{ROOT}/data/facts', exist_ok=True); open(f'{ROOT}/data/facts/things.json', 'w').write(s); print('things.json', len(s.encode()), 'bytes', [(x[:16], len(x)) for x in out])
if __name__ == '__main__': write()
