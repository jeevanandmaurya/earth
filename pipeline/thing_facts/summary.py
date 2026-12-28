"""Prints the tables of docs/cloud/thing-facts.md that come from data/facts/things.json: for each kind how many countries have an own value, are thin, have only their region's, or nothing.
usage: python pipeline/thing_facts/summary.py > tables.md"""
import json
from common import ROOT, regions
t = json.load(open(f'{ROOT}/data/facts/things.json')); REG = regions(); N = len(REG)
print(f'Of {N} countries and territories in `countries.yaml`:\n'); print('| list | kind | own value | thin | only region | no value | things in the world (m for lines, ha for areas) |\n|---|---|--:|--:|--:|--:|--:|')
for g in ('along_streets', 'by_people', 'outside_towns'):
    for k, r in t[g].items():
        R = {c: v for c, v in r.items() if c in REG}; own = sum('thin' not in v for v in R.values()); thin = sum('thin' in v and v[0] > 0 for v in R.values()); reg = sum('thin' in v and v[0] == 0 and v[3] is not None for v in R.values()); tot = sum(v[4] if v[0] or 'thin' not in v else v[1] for v in R.values())
        print(f'| {g} | {k} | {own} | {thin} | {reg} | {N - own - thin - reg} | {tot:,.0f} |')
print('\n| shares | countries with 300 or more | thin (30 to 299) | none |\n|---|--:|--:|--:|')
for k, r in t['kinds_within']['values'].items(): R = [v for c, v in r.items() if c != 'names']; a = sum('thin' in v for v in R); print(f'| {k} | {len(R) - a} | {a} | {N - len(R)} |')
for k, r in t['buildings']['values'].items(): R = [v['all'] for c, v in r.items() if c != 'names' and 'all' in v]; a = sum('thin' in v for v in R); print(f'| buildings: {k} | {len(R) - a} | {a} | {N - len(R)} |')
