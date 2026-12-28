"""Writes data/facts/things.json from things.pkl: compact, one line a kind and country."""
import json, pickle
from common import *
enc = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
FIELDS = dict(a='squares, 25 %, 50 %, 75 %, total in the country, km of street in the squares, careful squares, mean there, share of them that has it', b='squares, 25 %, 50 %, 75 %, total in the country, people in the squares, careful squares, mean there, share of them that has it', c='squares, 25 %, 50 %, 75 %, total in the country, km2 in the squares, careful squares, mean there, share of them that has it')
def write():
    d = pickle.load(open(f'{RAW}/things.pkl', 'rb')); about = dict(source=f'Overture Maps {RELEASE} (base, transportation, buildings) and OpenStreetMap planet of {PLANET[-14:-8]}, both ODbL: © OpenStreetMap contributors, Overture Maps Foundation. People, land and towns: GHSL, European Commission JRC, CC BY 4.0', report='docs/cloud/thing-facts.md',
        codes='countries as in data/anthroposphere/countries.yaml, lower case names are its regions', fields=FIELDS, thin="fewer than 20 squares; then follow: 'thin', the nearest region with enough squares, its 25 %, 50 % and 75 %", units=dict(a='per km of town street; metres per km for ' + ', '.join(sorted(LINES)), b='per 10,000 people; hectares for industrial', c='per 100 km2 of land outside towns; hectares for greenhouse, greenhouse_building, solar_field'))
    out = ['{"about": ' + enc(about)]
    for g, t in (('along_streets', 'a'), ('by_people', 'b'), ('outside_towns', 'c')): out.append(f'"{g}": {{\n' + ',\n'.join(f'"{k}": {{\n' + ',\n'.join(f'"{c}":{enc(v)}' for c, v in sorted(r.items(), key=lambda x: (x[0].isupper(), x[0]))) + '\n}' for k, r in d['OUT'][t].items() if r) + '\n}')
    line = lambda r: ',\n'.join(f'"{c}":{enc(v)}' for c, v in sorted(r.items()))
    out.append('"junctions": {"fields": "squares with a signal, share of junctions with a signal 25 %, 50 %, 75 %, junctions in towns, junctions per km, careful squares, share there", "values": {\n' + ',\n'.join(f'"{c}":{enc(v)}' for c, v in sorted(d['J'].items(), key=lambda x: (x[0].isupper(), x[0])) if v[4]) + '\n}}')
    out.append('"wind_turbines": {"fields": "turbines, number with hub height, m 25 %, 50 %, 75 %, number with rotor diameter, m 25 %, 50 %, 75 %, number with power, MW 25 %, 50 %, 75 %", "values": {\n' + line(d['WT']) + '\n}}')
    out.append('"beside_street": {"fields": "number in towns, share within 15 m of the middle of a street, middle distance in m of those within 25 m", "values": {\n' + ',\n'.join(f'"{k}": {{\n{line(r)}\n}}' for k, r in d['B'].items()) + '\n}}')
    out.append('"kinds_within": {"fields": "number tagged, shares, thin if under 300; under 30 left out", "values": {\n' + ',\n'.join(f'"{k}": {{\n{line(r)}\n}}' for k, r in d['D'].items() if r) + '\n}}')
    out.append('"buildings": {"fields": "by use: number tagged, shares (colours: share and middle colour), thin if under 300; home: house or flats, not said which", "values": {\n' + ',\n'.join(f'"{k}": {{\n{line(r)}\n}}' for k, r in d['E'].items()) + '\n}}')
    s = ',\n'.join(out) + '\n}\n'; json.loads(s); os.makedirs(f'{ROOT}/data/facts', exist_ok=True); open(f'{ROOT}/data/facts/things.json', 'w').write(s); print('things.json', len(s.encode()), 'bytes', [(x[:16], len(x)) for x in out])
if __name__ == '__main__': write()
