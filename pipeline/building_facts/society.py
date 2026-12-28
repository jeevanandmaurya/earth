"""Writes data/anthroposphere/society.yaml. Usage: python3 society.py RAW   (RAW: folder with the downloads, see docs/cloud/building-facts.md)"""
import json, re, sys, yaml, statistics as st, openpyxl, datetime, collections, os
sys.path.insert(0, os.path.dirname(__file__)); import religion
RAW = sys.argv[1]; ROOT = os.path.join(os.path.dirname(__file__), '../..')
WB = dict(pop='SP.POP.TOTL', dens='EN.POP.DNST', urban='SP.URB.TOTL.IN.ZS', farm='SL.AGR.EMPL.ZS', industry='SL.IND.EMPL.ZS', services='SL.SRV.EMPL.ZS', jobless='SL.UEM.TOTL.ZS', income='NY.GDP.PCAP.PP.CD', slum='EN.POP.SLUM.UR.ZS',
          young='SP.POP.0014.TO.ZS', old='SP.POP.65UP.TO.ZS', power='EG.ELC.ACCS.ZS', kwh='EG.USE.ELEC.KH.PC', births='SP.DYN.TFRT.IN')
MORE = ['home', 'cars', 'two']; COLS = list(WB) + MORE + religion.KEYS
DIGITS = dict(pop=3, dens=1, income=0, kwh=0, births=2, home=2, cars=0, two=0)
val, yr, est = collections.defaultdict(dict), collections.defaultdict(dict), collections.defaultdict(set)
def put(iso, col, v, y=None, guess=False): val[iso][col] = v; yr[iso][col] = y; (est[iso].add if guess else est[iso].discard)(col)

names, iso2, fips = {}, {}, {}
for l in open(f'{RAW}/countryInfo.txt'):
    if l[0] == '#': continue
    c = l.split('\t'); names[c[1]] = c[4]; iso2[c[0]] = c[1]; fips[c[3].lower()] = c[1]
iso2.update(EL='GRC', UK='GBR', XK='XKX'); fips.update(kv='XKX', gk='GGY', gz='PSE', we='PSE'); names['XKX'] = 'Kosovo'

kits = yaml.safe_load(open(ROOT + '/data/anthroposphere/countries.yaml')); node = {}
for k, n in kits.items():
    for c in ([n['iso']] if isinstance(n.get('iso'), str) else n.get('iso') or []): node[c] = k
real = {c['id'] for c in json.load(open(f'{RAW}/wb/countries.json'))[1] if c['region']['value'] != 'Aggregates'}
ALL = sorted((set(node) | real) & set(names) | {'XKX'})
for col, code in WB.items():
    for r in json.load(open(f'{RAW}/wb/{code}.json'))[1]:
        if r['countryiso3code'] in ALL and r['value'] is not None: put(r['countryiso3code'], col, r['value'] / 1e6 if col == 'pop' else r['value'], int(r['date']))

# ---- people per household: the newest of UN DESA 2022, DHS and Eurostat
num = {int(l.split('\t')[2]): l.split('\t')[1] for l in open(f'{RAW}/countryInfo.txt') if l[0] != '#'}
best = {}
def home(c, y, v):
    if c and v and (c not in best or y > best[c][0]): best[c] = (y, v)
for r in list(openpyxl.load_workbook(f'{RAW}/hh.xlsx', data_only=True)['HH size and composition 2022'].iter_rows(values_only=True))[5:]:
    if isinstance(r[4], (int, float)): home(num.get(int(r[1])), r[3].year if hasattr(r[3], 'year') else int(re.findall(r'\d{4}', str(r[3]))[0]), r[4])
dhsc = {d['DHS_CountryCode']: d['ISO3_CountryCode'] for d in json.load(open(f'{RAW}/dhs_countries.json'))['Data']}
def dhs(f):
    o = {}
    for r in json.load(open(f'{RAW}/dhs_{f}.json'))['Data']:
        c = dhsc[r['DHS_CountryCode']]
        if r.get('IsTotal', 1) and (c not in o or r['SurveyYear'] > o[c][0]): o[c] = (r['SurveyYear'], r['Value'])
    return o
for c, (y, v) in dhs('HC_MEMB_H_MNM').items(): home(c, y, v)
def eurostat(f, want={}):
    d = json.load(open(f'{RAW}/{f}.json')); ids, size = d['id'], d['size']; pos = {k: sorted(d['dimension'][k]['category']['index'], key=d['dimension'][k]['category']['index'].get) for k in ids}
    for i, v in d['value'].items():
        i = int(i); key = {}
        for k, s in reversed(list(zip(ids, size))): key[k] = pos[k][i % s]; i //= s
        if all(key[k] == w for k, w in want.items()): yield key, v
for k, v in eurostat('lvph01'): home(iso2.get(k['geo']), int(k['time']), v)
for c, (y, v) in best.items(): put(c, 'home', v, y)
for c, v, y in [('TWN', 2.53, 2024), ('CHN', 2.80, 2023)]: put(c, 'home', v, y)   # China: Statistical Yearbook 2024, through Wikipedia; Taiwan: registered households, a guess of the last digit
est['TWN'].add('home')

# ---- vehicles: four wheels and more, two wheels, per 1000 people
SHARE = dict(USA=.03, CAN=.027, AUS=.046, NZL=.04, MEX=.17, ARG=.37, PER=.4, ECU=.35, BOL=.3, VEN=.25, CRI=.33, PAN=.08, GTM=.45, HND=.5, SLV=.35, NIC=.55, DOM=.57, CUB=.4, HTI=.5, JAM=.1, KOR=.083, TWN=.62, MYS=.47, BRN=.04, SGP=.143, HKG=.1, MAC=.5,
  LAO=.76, MMR=.84, LKA=.58, NPL=.79, BTN=.08, MDV=.85, PAK=.78, BGD=.74, IRN=.44, IRQ=.05, SAU=.01, ARE=.01, KWT=.01, QAT=.01, BHR=.01, OMN=.01, ISR=.035, LBN=.13, LBY=.01, EGY=.4, MAR=.15, TUN=.1, DZA=.02, ZAF=.03, NAM=.02, BWA=.01, RUS=.045, UKR=.08, BLR=.09, KAZ=.02,
  UZB=.02, KGZ=.01, TJK=.02, MNG=.05, AZE=.01, ARM=.01, GEO=.02, MDA=.04, PRK=.3, BMU=.4, PLW=.02, ERI=.1, SDN=.1, SOM=.1, DJI=.05, SUR=.3, GUY=.2, BLZ=.1, TTO=.02, BRB=.03, BHS=.02, MUS=.45, STP=.6, CPV=.12, AND=.15, SMR=.2, JEY=.09, GGY=.09, LIE=.1, FRO=.05)   # two-wheelers among all, est
alias = {'Bailiwick of Guernsey': 'GGY', 'Czech Republic': 'CZE', 'Macao': 'MAC', 'Ivory Coast': 'CIV', 'East Timor': 'TLS', 'Palestine': 'PSE', 'São Tomé and Príncipe': 'STP', 'Cape Verde': 'CPV', 'Turkey': 'TUR', 'Netherlands': 'NLD', 'North Macedonia': 'MKD', 'Eswatini': 'SWZ', 'Congo': 'COG', 'DR Congo': 'COD', 'Bahamas': 'BHS', 'Gambia': 'GMB'}
byname = {v: k for k, v in names.items()}
for row in open(f'{RAW}/veh_wiki.txt').read().split('\n|-')[1:]:
    m = re.search(r'\{\{flag\|([^}|]+)', row, re.I); c = m and (alias.get(m[1]) or byname.get(m[1]))
    if not m: continue
    if not c: print('vehicles: who is', m[1]); continue
    cell = [x.strip() for x in re.split(r'\n\||\|\|', re.sub(r'<ref.*?(</ref>|/>)', '', row, flags=re.S)) if x.strip()]
    try: t, y = float(cell[1].replace(',', '')), int(re.findall(r'(?:19|20)\d\d', cell[4])[0])
    except Exception: print('vehicles: cannot read', cell[:5]); continue
    s = SHARE.get(c, .05); put(c, 'cars', t * (1 - s), y, True); put(c, 'two', t * s, y, True)
moto, car = dhs('HC_TRNS_H_SCT'), dhs('HC_TRNS_H_CAR')
for c, (y, v) in moto.items():      # share of homes that own one: 1.15 two-wheelers or 1.1 cars in each, half as many vehicles again belong to firms and the state
    if (y >= 2012 or c not in val or 'two' not in val[c]) and c in car and c in best:
        put(c, 'two', v * 11.5 / best[c][1], y, True); put(c, 'cars', car[c][1] * 11 * 1.5 / best[c][1], car[c][0], True)
eu = collections.defaultdict(dict)
for k, v in eurostat('vehst', {'unit': 'NR'}): eu[iso2.get(k['geo'])][k['vehicle'], int(k['time'])] = v
for c, d in eu.items():
    for col, kind in (('cars', 'TOT_X_TM'), ('two', 'MOTO')):
        y = [t for (q, t) in d if q == kind]
        if c and y: put(c, col, d[kind, max(y)] / val[c]['pop'] / 1000, max(y))
# whole fleets, counted: Brazil Senatran 2024 (124.0 and 34.2 million), Colombia RUNT 2024 (19.86 and 12.33), Japan (motorcycles 10.31 million, JAMA 2022), China (cars and trucks 366 million, end of 2025)
put('BRA', 'cars', (123.97 - 34.2) / 212.6 * 1000, 2024); put('BRA', 'two', 34.2 / 212.6 * 1000, 2024); put('COL', 'cars', 19.86 * .37 / 52.9 * 1000, 2024); put('COL', 'two', 12.33 / 52.9 * 1000, 2024)
put('JPN', 'cars', 637, 2024, True); put('JPN', 'two', 83, 2022); put('CHN', 'cars', 260, 2025); put('CHN', 'two', 65, 2025, True)
put('IND', 'cars', 163 * .28, 2023); put('IND', 'two', 163 * .72, 2023)   # 226 million vehicles on the road, 72 % of the registered ones are two-wheelers
for c, a, b in [('THA', 290, 320), ('VNM', 60, 750), ('IDN', 90, 470), ('PHL', 52, 127), ('KHM', 50, 350), ('CHL', 300, 14), ('URY', 330, 400), ('PRY', 190, 130), ('SYR', 90, 25)]: put(c, 'cars', a, None, True); put(c, 'two', b, None, True)

# ---- religions
HAND = dict(SAU=dict(musl=91, chri=4.5, hind=2), SDN=dict(musl=95, chri=4), ESH=dict(musl=99), ERI=dict(musl=49, orth=43, cath=5, prot=3), MDV=dict(musl=98), UKR=dict(orth=67, cath=9, prot=2, none=15), AND=dict(cath=89), SMR=dict(cath=97), VAT=dict(cath=100), PRK=dict(none=70, folk=26, budd=2),
  GRL=dict(prot=93), MNP=dict(cath=65, prot=20, budd=8), GGY=dict(prot=40, cath=14, none=42), ISL=dict(prot=66, cath=3.8, none=25), KIR=dict(cath=59, prot=32, chri=6), VUT=dict(prot=74, cath=12), DNK=dict(prot=71, musl=4.3, none=20), HUN=dict(cath=30, prot=12, chri=2, none=16), BLM=dict(cath=80, prot=10), MAF=dict(cath=65, prot=25), KNA=dict(prot=75, cath=6, none=9),
  ZWE=dict(prot=71, chri=7.8, cath=6.4, folk=5, none=8.3), PSE=dict(musl=94, chri=1.5, jewi=4), LBY=dict(musl=97, chri=2.6), GLP=dict(cath=86, prot=5), MTQ=dict(cath=86, prot=6), REU=dict(cath=79, hind=7, musl=4, prot=5), GUF=dict(cath=75, prot=10), MYT=dict(musl=97, cath=3))   # guesses where the Factbook gives words only, or a text that a program misreads
for f, d in religion.factbook(f'{RAW}/fb').items():
    c = fips.get(f)
    if c in ALL and c not in HAND and sum(d['shares'].values()) > 20:
        for k in religion.KEYS: put(c, k, d['shares'].get(k, 0), d['year'])
for c, s in HAND.items():
    for k in religion.KEYS: put(c, k, s.get(k, 0), None, True)

# ---- the rest from the nearest region above in countries.yaml that has three values
HANDPUT = dict(TWN=dict(pop=23.3, dens=644, urban=81, farm=4.4, industry=35, services=60.6, jobless=3.4, income=85000, slum=0, young=11.5, old=20, power=100, kwh=11500, births=.87), VAT=dict(pop=.0009, dens=2000, urban=100), GLP=dict(pop=.378, dens=232, urban=98), MTQ=dict(pop=.355, dens=315, urban=89), REU=dict(pop=.886, dens=353, urban=100), GUF=dict(pop=.292, dens=3.5, urban=88), MYT=dict(pop=.321, dens=858, urban=46), ESH=dict(pop=.59, dens=2.2, urban=87),
  FLK=dict(pop=.0037, dens=.3, urban=80), GGY=dict(pop=.064, dens=985, urban=31), JEY=dict(pop=.104, dens=870, urban=31), COK=dict(pop=.015, dens=63, urban=76), NIU=dict(pop=.0017, dens=6.5, urban=48), TKL=dict(pop=.0025, dens=208, urban=0), WLF=dict(pop=.0114, dens=80, urban=0), SPM=dict(pop=.0056, dens=23, urban=90), BLM=dict(pop=.011, dens=440, urban=100), AIA=dict(pop=.0145, dens=160, urban=100),
  MSR=dict(pop=.0044, dens=43, urban=9), SHN=dict(pop=.0053, dens=14, urban=40), NFK=dict(pop=.0022, dens=61, urban=0), CXR=dict(pop=.0017, dens=13, urban=70), CCK=dict(pop=.0006, dens=43, urban=0), PCN=dict(pop=.00005, dens=1, urban=0), BES=dict(pop=.030, dens=92, urban=75), ALA=dict(pop=.0305, dens=19, urban=40), SJM=dict(pop=.0026, dens=.04, urban=80))
for c, d in HANDPUT.items():
    for k, v in d.items():
        if k not in val[c]: put(c, k, v, None, True)
members = collections.defaultdict(list)
def up(k):
    while k: yield k; k = kits[k].get('extends')
wbreg = {c['id']: c['region']['value'] for c in json.load(open(f'{RAW}/wb/countries.json'))[1]}
for c in ALL:
    for k in up(node.get(c)): members[k].append(c)
    members[wbreg.get(c)].append(c)
have = {col: {c for c in ALL if col in val[c]} for col in COLS}; lost = []
groups = [MORE[:1], ['cars', 'two'], religion.KEYS, ['farm', 'industry', 'services']]
for c in ALL:
    for col in COLS:
        if col in val[c]: continue
        g = next((g for g in groups if col in g), [col])
        for k in [*up(node.get(c)), wbreg.get(c), 'world']:
            m = [d for d in members.get(k, []) if d in have[col]]
            if len(m) >= 3:
                mean = (lambda q: st.fmean(val[d][q] for d in m)) if len(g) > 2 else (lambda q: st.median(val[d][q] for d in m))
                for q in g:
                    if q not in val[c]: put(c, q, mean(q), None, True)
                break
    if len(val[c]) < len(COLS): lost.append(c)
print('no country without values' if not lost else lost)

usual = {col: collections.Counter(yr[c].get(col) for c in ALL if yr[c].get(col)).most_common(1)[0][0] for col in COLS}
def n(col, v): d = DIGITS.get(col, 1); v = round(v, 4 if col == 'pop' and v < .1 else d); return str(int(v)) if v == int(v) else str(v)
out = ['''# People and their living, one line a country: the numbers that decide which buildings stand where (data/objects/building_types.yaml).
# Made by pipeline/building_facts/society.py, do not edit by hand. Report: docs/cloud/building-facts.md
#
# v: the values in the order of `columns`. fill: columns whose value is no count of this country: the median (shares: the mean) of its nearest region in countries.yaml, or an estimate.
# old_year: columns whose value is from another year than the usual one in `years`.
columns: [''' + ', '.join(COLS) + ''']
units:
  pop: million people          # World Bank SP.POP.TOTL
  dens: people per km2 of land # EN.POP.DNST
  urban: "% of people in towns"            # SP.URB.TOTL.IN.ZS
  farm: "% of jobs in farming"             # SL.AGR.EMPL.ZS
  industry: "% of jobs in industry"        # SL.IND.EMPL.ZS
  services: "% of jobs in services"        # SL.SRV.EMPL.ZS
  jobless: "% of the labour force"         # SL.UEM.TOTL.ZS
  income: international dollars a person a year (purchasing power)   # NY.GDP.PCAP.PP.CD
  slum: "% of town people in slums, inadequate housing by the UN count"   # EN.POP.SLUM.UR.ZS
  young: "% under 15"                      # SP.POP.0014.TO.ZS
  old: "% over 64"                         # SP.POP.65UP.TO.ZS
  power: "% of people with electricity"    # EG.ELC.ACCS.ZS
  kwh: electricity a person a year         # EG.USE.ELEC.KH.PC
  births: children a woman                 # SP.DYN.TFRT.IN
  home: people in a household              # UN DESA Household Size and Composition 2022, DHS, Eurostat ilc_lvph01: the newest
  cars: cars, vans, lorries and buses per 1000 people        # Eurostat tran_r_vehst; Wikipedia totals split by an estimated share; DHS homes with a car
  two: motorcycles and mopeds per 1000 people, no bicycles, no unregistered electric bikes (China has some 270 more of these per 1000, est)
  cath: "% Roman Catholic"                 # religions: World Factbook. The rest up to 100 is other or not said
  prot: "% Protestant, Anglican, Pentecostal and African churches"
  orth: "% Orthodox and Oriental churches"
  chri: "% other Christians, or Christians not told apart"
  musl: "% Muslim"
  hind: "% Hindu"
  budd: "% Buddhist"
  sikh: "% Sikh"
  jewi: "% Jewish"
  folk: "% folk and traditional: Taoist, Shinto, Vodoun, ancestors"
  none: "% without religion"
years: { ''' + ', '.join(f'{c}: {usual[c]}' for c in COLS if c not in religion.KEYS) + ''', religions: the newest census or estimate of each country, 2000 to 2024 }
sources:
  - { name: World Bank Open Data, url: "https://api.worldbank.org/v2/", terms: CC BY 4.0, read: 2026-12-28 }
  - { name: "UN DESA, Database on Household Size and Composition 2022", url: "https://www.un.org/development/desa/pd/data/household-size-and-composition", terms: CC BY 3.0 IGO }
  - { name: "The DHS Program, indicator API", url: "https://api.dhsprogram.com/", terms: free with credit }
  - { name: "Eurostat ilc_lvph01, tran_r_vehst", url: "https://ec.europa.eu/eurostat", terms: CC BY 4.0 }
  - { name: "Wikipedia, List of countries and territories by motor vehicles per capita", url: "https://en.wikipedia.org/wiki/List_of_countries_and_territories_by_motor_vehicles_per_capita", terms: CC BY-SA 4.0 }
  - { name: "CIA World Factbook, archive of 2026", url: "https://github.com/factbook/factbook.json", terms: public domain }
  - { name: GeoNames country codes, url: "https://download.geonames.org/export/dump/", terms: CC BY 4.0 }
countries:''']
for c in ALL:
    f = [q for q in COLS if q in est[c] and q not in religion.KEYS] + (['religion'] if any(q in est[c] for q in religion.KEYS) else [])
    o = [f'{q}: {yr[c][q]}' for q in COLS if q not in religion.KEYS and yr[c].get(q) and yr[c][q] != usual[q]]
    out.append(f"  {c}: {{ v: [{', '.join(n(q, val[c][q]) for q in COLS)}]" + (f", fill: [{', '.join(f)}]" if f else '') + (f", old_year: {{ {', '.join(o)} }}" if o else '') + f" }}  # {names[c]}")
open(ROOT + '/data/anthroposphere/society.yaml', 'w').write('\n'.join(out) + '\n')
d = yaml.safe_load(open(ROOT + '/data/anthroposphere/society.yaml')); print(len(d['countries']), 'countries,', len(COLS), 'columns; filled:', {q: sum(q in (r.get('fill') or []) for r in d['countries'].values()) for q in COLS})
