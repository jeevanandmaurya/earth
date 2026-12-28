"""Part 2: published statistics by country, newest year of each -> data/facts/statistics.json.
usage: THINGS_RAW=... python pipeline/thing_facts/published.py        fetches what is not in THINGS_RAW/st yet (about 100 MB); tables read by hand from reports are in by_hand.yaml
Only sources that allow any use with a credit. Every table names source, address, year and licence; every row ends with its year."""
import os, re, io, json, html, zipfile, time, urllib.request, urllib.parse, collections, numpy as np, pandas as pd, yaml
from concurrent.futures import ThreadPoolExecutor
from common import *
ST = f'{RAW}/st'; T = {}; GAPS = []; CC = 'CC BY 4.0'; UA = {'User-Agent': 'Mozilla/5.0 facts-collector'}
def get(url, name, tries=4):
    f = f'{ST}/{name}'
    if not os.path.exists(f):
        for t in range(tries):
            try: d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read(); open(f + '.part', 'wb').write(d); os.rename(f + '.part', f); break
            except Exception as e:
                if t == tries - 1: raise IOError(f'{url}: {e}')
                time.sleep(2 ** t)
    return open(f, 'rb').read()
def countries():   # ISO letters, UN number and FIPS letters -> the codes of countries.yaml
    import fiona
    A3, M49, FIPS, NAME = {}, {}, {}, {}; from grid import SAME
    for f in fiona.open(f'{RAW}/dl/ne/ne_10m_admin_0_countries.shp'):
        p = f['properties']; c = p['ADM0_A3']; NAME[c] = p['NAME_EN']
        if p['TYPE'] in ('Indeterminate',) or c in SAME: continue
        for k, D in (('ISO_A3_EH', A3), ('ISO_N3_EH', M49), ('FIPS_10', FIPS)):
            if p[k] and p[k] != '-99': D.setdefault(p[k], c)
    A3.update(XKX='KOS', KOS='KOS', XKO='KOS', TWN='TWN'); M49['158'] = 'TWN'; return A3, M49, FIPS, NAME
def add(key, title, source, url, licence, year, fields, rows, unit='', note=''):
    rows = {k: v for k, v in rows.items() if k and v}; T[key] = dict(title=title, source=source, url=url, licence=licence, year=year, unit=unit, fields=fields, **({'note': note} if note else {}), values=dict(sorted(rows.items()))); print(f'{key}: {len(rows)} countries', flush=True)
num = lambda x, d=0: None if x is None or pd.isna(x) else int(round(float(x))) if d == 0 else round(float(x), d)
def fao():
    U = 'https://bulks-faostat.fao.org/production/'; z = zipfile.ZipFile(io.BytesIO(get(U + 'Production_Crops_Livestock_E_All_Data_(Normalized).zip', 'fao_live.zip'))); d = pd.read_csv(z.open([n for n in z.namelist() if 'All_Data' in n][0]), encoding='utf8', encoding_errors='replace', low_memory=False, usecols=['Area Code (M49)', 'Item', 'Element', 'Year', 'Value', 'Flag'])
    d['c'] = d['Area Code (M49)'].astype(str).str.strip("'").str.zfill(3).map(M49); d = d[d.c.notna() & (d.Year >= 2018)].sort_values('Year')      # 156 is mainland China; Hong Kong, Macao and Taiwan have rows of their own
    A = {'Cattle': 'cattle', 'Buffalo': 'buffalo', 'Sheep': 'sheep', 'Goats': 'goats', 'Swine / pigs': 'pigs', 'Horses': 'horses', 'Asses': 'donkeys', 'Mules and hinnies': 'mules', 'Camels': 'camels', 'Other camelids': 'other_camelids', 'Chickens': 'chickens_1000', 'Ducks': 'ducks_1000', 'Geese': 'geese_1000', 'Turkeys': 'turkeys_1000', 'Bees': 'beehives'}
    s = d[(d.Element == 'Stocks') & d.Item.isin(A)].drop_duplicates(['c', 'Item'], keep='last'); y = int(s.Year.max()); z = zipfile.ZipFile(io.BytesIO(get(U + 'Inputs_LandUse_E_All_Data_(Normalized).zip', 'fao_land.zip'))); l = pd.read_csv(z.open([n for n in z.namelist() if 'All_Data' in n][0]), encoding='utf8', encoding_errors='replace', low_memory=False)
    l['c'] = l['Area Code (M49)'].astype(str).str.strip("'").str.zfill(3).map(M49); l = l[(l.Element == 'Area') & l.c.notna()].sort_values('Year').drop_duplicates(['c', 'Item'], keep='last'); L = {(r.c, r.Item): r.Value for r in l.itertuples()}; LI = ['Land area', 'Cropland', 'Permanent meadows and pastures', 'Forest land']; R = {}
    for c, g in s.groupby('c'): v = {A[r.Item]: r for r in g.itertuples()}; R[c] = [num(v[k].Value) if k in v else None for k in A.values()] + [num(L.get((c, i)), 1) for i in LI] + [''.join(v[k].Flag if k in v else '-' for k in A.values()), int(g.Year.max())]
    add('livestock', 'Live animals, beehives, and the land they have', 'FAO, FAOSTAT: Crops and livestock products; Land use', 'https://www.fao.org/faostat/en/#data/QCL', CC, y, [*A.values(), 'land_1000ha', 'cropland_1000ha', 'pasture_1000ha', 'forest_1000ha', 'flags', 'year'], R, 'heads; poultry in 1000 heads; hives', 'flags, one letter an animal: A official, E estimated by FAO, I imputed, X from an international organisation, M missing, - no row. Pasture is permanent meadows and pastures.')
    h = d[(d.Element == 'Area harvested') & ~d.Item.str.contains('Total|Primary|primary|Equivalent')].drop_duplicates(['c', 'Item'], keep='last'); h = h[h.Year >= y - 3]; yl = {(r.c, r.Item): r.Value for r in d[d.Element == 'Yield'].itertuples()}; R = {}; slug = lambda s: re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')
    for c, g in h.groupby('c'):
        t = g.Value.sum(); g = g[g.Value > 0].nlargest(12, 'Value'); R[c] = [num(t), *[[slug(r.Item), num(r.Value), num(yl.get((c, r.Item)))] for r in g.itertuples()], int(g.Year.max())] if t else None
    add('crops', 'The twelve crops with the largest harvested area', 'FAO, FAOSTAT: Crops and livestock products', 'https://www.fao.org/faostat/en/#data/QCL', CC, y, ['harvested_ha_all_crops', '[crop, harvested ha, yield kg per ha] up to 12 times', 'year'], R, 'ha, kg per ha')
def eurostat(code, **sel):
    d = json.loads(get(f'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{code}?format=JSON&lang=en&sinceTimePeriod=2015&' + urllib.parse.urlencode(sel, doseq=True), f'es_{code}_{"_".join(map(str, sel.values()))[:60]}.json')); ids, size = d['id'], d['size']; at = [sorted(d['dimension'][i]['category']['index'], key=d['dimension'][i]['category']['index'].get) for i in ids]; out = []
    for k, v in d['value'].items():
        k = int(k); r = {}
        for i, n, a in zip(ids[::-1], size[::-1], at[::-1]): r[i] = a[k % n]; k //= n
        out.append({**r, 'v': v})
    e = pd.DataFrame(out); e['c'] = e.geo.map(EU2); return e[e.c.notna()].sort_values('time')
EU2 = dict(zip('BE BG CZ DK DE EE IE EL ES FR HR IT CY LV LT LU HU MT NL AT PL PT RO SI SK FI SE IS LI NO CH UK ME MK AL RS TR BA XK MD UA GE'.split(), 'BEL BGR CZE DNK DEU EST IRL GRC ESP FRA HRV ITA CYP LVA LTU LUX HUN MLT NLD AUT POL PRT ROU SVN SVK FIN SWE ISL LIE NOR CHE GBR MNE MKD ALB SRB TUR BIH KOS MDA UKR GEO'.split()))
def last(e, by): return e.drop_duplicates(['c', *by], keep='last')
def oecd(flow, name): return pd.read_csv(io.BytesIO(get(f'https://sdmx.oecd.org/public/rest/data/OECD.ITF,{flow},1.0/all?startPeriod=2015&format=csvfile', name)), low_memory=False)
def vehicles():
    # Asia and the Pacific: numbers by type from national statistics
    import openpyxl
    K = {'TAS-VEP-017': 'cars', 'TAS-VEP-015': 'two_wheelers', 'TAS-VEP-016': 'three_wheelers', 'TAS-VEP-020': 'lorries', 'TAS-VEP-018': 'buses', 'TAS-VEP-019': 'other', 'TAS-VEP-021': 'total'}; w = openpyxl.load_workbook(io.BytesIO(get('https://asiantransportoutlook.com/exportdl/?orig=1&filename=ATO%20Workbook%20(TRANSPORT%20ACTIVITY%20%26%20SERVICES%20(TAS)).xlsx', 'ato_tas.xlsx')), read_only=True); V = collections.defaultdict(dict)
    for s, k in K.items():
        rows = list(w[s].iter_rows(values_only=True)); h = next(i for i, r in enumerate(rows) if r and r[0] == 'Economy Code'); ys = {j: int(str(x)) for j, x in enumerate(rows[h]) if str(x).isdigit()}
        for r in rows[h + 1:]:
            if not r or not r[0] or r[0] not in A3: continue
            v = [(ys[j], float(r[j])) for j in ys if j < len(r) and isinstance(r[j], (int, float)) or j < len(r) and str(r[j]).replace('.', '').isdigit()]; v = [x for x in v if x[1] > 0]
            if len(v) > 3 and not .3 < v[-1][1] / np.median([x[1] for x in v[-6:-1]]) < 3: DROPPED.append((r[0], k, v[-1])); continue      # a break in the series: the unit or the source changed
            if v: V[A3[r[0]]][k] = v[-1]
    R = {c: [num(v[k][1]) if k in v else None for k in K.values()] + [min(x[0] for x in v.values()), max(x[0] for x in v.values())] for c, v in V.items() if max(x[0] for x in v.values()) >= 2010}
    add('vehicles_asia', 'Registered motor vehicles by type, Asia and the Pacific', 'Asian Transport Observatory, National Database, from national statistics', 'https://asiantransportoutlook.com/snd/', CC, 2025, [*K.values(), 'oldest_year', 'year'], R, 'vehicles', 'cars: light duty vehicles for people. Empty means not reported apart, not zero; some countries count three-wheelers with two-wheelers. The licence is the one given for these tables on portal.transport-data.org. Left out because the last value breaks the series: ' + ', '.join(f'{a} {b}' for a, b, _ in DROPPED))
    e = last(eurostat('road_eqs_carpda', mot_nrg='TOTAL', leg_form='TOTAL'), []); R = {r.c: [num(r.v), None, None, None, None, r.time] for r in e.itertuples()}; q = lambda i, d: [R.setdefault(r.c, [None] * 6).__setitem__(i, num(r.v)) or R[r.c].__setitem__(5, max(R[r.c][5] or '0', r.time)) for r in d.itertuples()]
    m = last(eurostat('road_eqs_mopeds', mot_nrg='TOTAL'), ['vehicle']); q(1, m[m.vehicle == 'MOTO']); q(2, m[m.vehicle == 'MOP']); q(4, last(eurostat('road_eqs_busveh', vehicle='TOTAL'), []))
    R = {c: [v[0], v[1], v[2], v[4], int(v[5])] for c, v in R.items()}; add('vehicles_europe', 'Registered passenger cars, motorcycles, mopeds and buses, Europe', 'Eurostat: road_eqs_carpda, road_eqs_mopeds, road_eqs_busveh', 'https://ec.europa.eu/eurostat/databrowser/view/road_eqs_carpda', CC, 2024, ['cars', 'motorcycles', 'mopeds', 'buses', 'year'], R, 'vehicles', 'Lorries are in vehicles_per_1000.')
    d = oecd('DSD_INDICATORS@DF_EQUIPMENT', 'oecd_equip.csv'); d = d[(d.MEASURE == 'VEHICLES') & (d.UNIT_MEASURE == '10P3HB')].sort_values('TIME_PERIOD').drop_duplicates(['REF_AREA', 'VEHICLE_TYPE'], keep='last'); K = dict(CARS='cars', TWO='two_three_wheelers', LGV='light_goods', HGV_TRUCK='heavy_goods', TRACTOR='road_tractors', BUSES='buses'); K['2WHEELERS'] = K.pop('TWO'); K = {k: K[k] for k in ('CARS', '2WHEELERS', 'LGV', 'HGV_TRUCK', 'TRACTOR', 'BUSES')}
    R = {A3.get(c): [*(num(dict(zip(g.VEHICLE_TYPE, g.OBS_VALUE)).get(k), 2) for k in K), int(g.TIME_PERIOD.max())] for c, g in d.groupby('REF_AREA')}; add('vehicles_per_1000', 'Vehicles in use per 1000 inhabitants by type', 'OECD / International Transport Forum: Transport equipment indicators', 'https://data-explorer.oecd.org/?df[id]=DSD_INDICATORS%40DF_EQUIPMENT', CC, 2024, [*K.values(), 'year'], R, 'per 1000 inhabitants')
def dhs():
    I = dict(HC_TRNS_H_BIK='bicycle', HC_TRNS_H_SCT='motorcycle', HC_TRNS_H_CAR='car', HC_TRNS_H_CRT='animal_cart', HC_TRNS_H_BTM='motor_boat', HC_HEFF_H_TLV='television', HC_HEFF_H_FRG='refrigerator'); F = dict(HC_FLRM_H_ETH='earth_sand', HC_FLRM_H_DNG='dung', HC_FLRM_H_WDP='wood_planks', HC_FLRM_H_PLM='palm_bamboo', HC_FLRM_H_PQT='parquet', HC_FLRM_H_VIN='vinyl', HC_FLRM_H_CER='tiles', HC_FLRM_H_CEM='cement', HC_FLRM_H_CPT='carpet', HC_FLRM_H_OTH='other')
    W = dict(WS_SRCE_H_PIP='piped_into_dwelling', WS_SRCE_H_PYD='piped_into_yard', WS_SRCE_H_PNB='piped_to_neighbour'); iso = {x['DHS_CountryCode']: x['ISO3_CountryCode'] for x in json.loads(get('https://api.dhsprogram.com/rest/dhs/countries?f=json&perpage=300', 'dhs_c.json'))['Data']}
    def load(ids, name):
        out = []; p = 1
        while True:
            d = json.loads(get('https://api.dhsprogram.com/rest/dhs/data?f=json&perpage=1000&breakdown=' + name[1] + '&indicatorIds=' + ','.join(ids) + f'&page={p}', f'dhs_{name[0]}_{name[1]}_{p}.json')); out += d['Data']
            if p >= d['TotalPages']: break
            p += 1
        d = pd.DataFrame(out); d['c'] = d.DHS_CountryCode.map(iso).map(A3); return d[d.c.notna()]
    def newest(g, need): y = g[g.IndicatorId.isin(need)].SurveyYear.max(); return g[g.SurveyYear == y], y
    for key, D, title in (('household_goods', I, 'Households that own a bicycle, motorcycle, car, cart, ...'), ('floors', F, 'Households by floor material'), ('piped_water_surveys', W, 'Households with piped water, surveys')):
        d = load(D, (key, 'national')); d = d[(d.IsTotal == 1) & (d.IsPreferred == 1)]; b = load(D, (key, 'background')); b = b[b.CharacteristicCategory == 'Residence']; R = {}
        for c, g in d.groupby('c'):
            g, y = newest(g, list(D)); v = dict(zip(g.IndicatorId, g.Value)); u = b[(b.c == c) & (b.SurveyYear == y)]; side = [[num(dict(zip(x.IndicatorId, x.Value)).get(k), 1) for k in D] for x in (u[u.CharacteristicLabel == 'Urban'], u[u.CharacteristicLabel == 'Rural'])]; R[c] = [[num(v.get(k), 1) for k in D], *side, int(y)] if v else None
        add(key, title, 'The DHS Program Indicator Data API, The Demographic and Health Surveys (DHS) Program. ICF. Originally funded by USAID', 'https://api.dhsprogram.com', 'free with this citation (terms of the API)', 2024, [f'all: [{", ".join(D.values())}]', 'towns: the same', 'country: the same', 'year'], R, '% of households')
def undata():
    get_ = lambda t, n: get(f'https://data.un.org/Data.aspx?d=POP&f=tableCode%3a{t}%3bcountryCode%3a{int(n)}', f'un_{t}_{n}.html')
    def rows(t):
        with ThreadPoolExecutor(8) as p: H = dict(zip(M49, p.map(lambda n: get_(t, n), M49)))
        for n, h in H.items():
            for r in re.findall(r'<tr[^>]*>(.*?)</tr>', h.decode('utf8', 'replace'), re.S):
                x = [html.unescape(re.sub(r'<[^>]+>', '', q)).strip() for q in re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)]
                if len(x) >= 9 and x[1].isdigit() and re.fullmatch(r'[\d,.]+', x[-2]): yield M49[n], int(x[1]), x[2], x[3], x[4:-5] or [x[3]], float(x[-2].replace(',', ''))
    S = 'United Nations Statistics Division, UNdata, Demographic Statistics Database (national censuses)'; Lc = 'free to copy and pass on if UNdata is cited (conditions of use)'
    for t, key, title in ((298, 'walls', 'Homes by material of the outer walls'), (282, 'piped_water_census', 'Homes by water supply')):
        D = collections.defaultdict(dict)
        for c, y, area, typ, m, v in rows(t): D[c, y, area, typ][m[0]] = v
        R = {}
        for c in {k[0] for k in D}:
            best = max((k for k in D if k[0] == c and k[2] == 'Total' and len(D[k]) > 2), key=lambda k: (k[1], k[3] == 'Total', D[k].get('Total', 0)), default=None)
            if not best: continue
            f = lambda a: (lambda d: {k: round(100 * v / (d.get('Total') or sum(d.values())), 1) for k, v in d.items() if k != 'Total'} if len(d) > 1 and sum(d.values()) else None)(D.get((c, best[1], a, best[3]), {})); R[c] = [f('Total'), f('Urban'), f('Rural'), best[1]] if (f('Total') or {}).get('Unknown', 0) < 30 else None
        add(key, title, S, f'https://data.un.org/Data.aspx?d=POP&f=tableCode%3a{t}', Lc, 2024, ['all', 'towns', 'country', 'year'], R, '% of occupied housing units', 'Sums over 100 mean that the census itself counted some homes twice.')
    D = collections.defaultdict(dict)
    for c, y, area, typ, m, v in rows(302): D[c, y, area][typ] = v
    R = {}
    for c in {k[0] for k in D}:
        y = max((k[1] for k in D if k[0] == c and k[2] == 'Total' and len(D[k]) > 2), default=None)
        if y: f = lambda a: (lambda d: {k: round(100 * v / d['Total'], 1) for k, v in d.items() if k != 'Total' and 'whether' not in k} if len(d) > 1 and d.get('Total') else None)(D.get((c, y, a), {})); R[c] = [f('Total'), f('Urban'), f('Rural'), y]
    add('dwellings', 'Households by type of housing unit', S, 'https://data.un.org/Data.aspx?d=POP&f=tableCode%3a302', Lc, 2024, ['all', 'towns', 'country', 'year'], R, '% of households', 'Types overlap: detached and attached houses and the kinds of flats are parts of conventional dwellings.')
    e = last(eurostat('ilc_lvho01', rskpovth='TOTAL'), ['building', 'deg_urb']); K = dict(HOUSE_D='detached', HOUSE_SD='semi_or_terraced', FLAT_LT10='flat_under_10', FLAT_GE10='flat_10_or_more', OTH='other'); R = {}
    for c, g in e.groupby('c'): v = {(r.deg_urb, r.building): r.v for r in g.itertuples()}; R[c] = [*[[num(100 * v[d, k] / sum(v.get((d, j), 0) for j in K), 1) if v.get((d, k)) is not None and sum(v.get((d, j), 0) for j in K) else None for k in K] for d in ('TOTAL', 'DEG1', 'DEG2', 'DEG3')], int(g.time.max())]
    add('dwellings_europe', 'People by type of home', 'Eurostat: ilc_lvho01 (EU-SILC)', 'https://ec.europa.eu/eurostat/databrowser/view/ilc_lvho01', CC, 2024, [f'all: [{", ".join(K.values())}]', 'cities', 'towns_and_suburbs', 'rural', 'year'], R, '% of people')
def worldbank():
    d = json.loads(get('https://api.worldbank.org/v2/country/all/indicator/EG.ELC.ACCS.ZS?format=json&date=2015:2025&per_page=20000', 'wb_elec.json'))[1]; R = {}
    for x in sorted((x for x in d if x['value'] is not None), key=lambda x: x['date']): R[A3.get(x['countryiso3code'])] = [num(x['value'], 1), int(x['date'])]
    add('electricity', 'People with electricity', 'World Bank, World Development Indicators EG.ELC.ACCS.ZS (SDG 7 tracking)', 'https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS', CC, 2024, ['share', 'year'], R, '% of people')
def factbook():
    z = zipfile.ZipFile(io.BytesIO(get('https://codeload.github.com/factbook/factbook.json/zip/refs/heads/master', 'factbook.zip'))); S = 'CIA, The World Factbook, as JSON by factbook.json'; U = 'https://github.com/factbook/factbook.json'; Lc = 'public domain'; rel, fleet, rail = {}, {}, {}; W = {'gz': 'PSX', 'we': None, 'kv': 'KOS', 'od': 'SDS', 'sf': 'ZAF'}
    for n in z.namelist():
        m = re.search(r'/([a-z]{2})\.json$', n)
        if not m or 'meta' in n: continue
        c = W.get(m[1], FIPS.get(m[1].upper()))
        if not c: continue
        d = json.loads(z.read(n)); tx = lambda *p: (lambda o: o.get('text') if isinstance(o, dict) else o)(__import__('functools').reduce(lambda o, k: (o or {}).get(k, {}) if isinstance(o, dict) else {}, p, d)) or ''; yr = lambda s: int(max(re.findall(r'(?:19|20)\d\d', s), default=0))
        s = re.sub(r'<[^>]+>', '', html.unescape(tx('People and Society', 'Religions'))).replace('\xa0', ' '); p = [[a.strip(' ,;'), float(b)] for a, b in re.findall(r'((?:[^,;(]|\([^)]*\))+?)\s*(?:less than |approximately |about |~|<)?(\d+(?:\.\d+)?|\.\d+)%', re.sub(r'\((?:includes|overwhelmingly|predominantly|mostly|official)[^)]*\)', '', s))]
        if p and yr(s) and sum(b for _, b in p[:1]) <= 100: rel[c] = [p, yr(s)]
        s = tx('Transportation', 'Merchant marine', 'by type'); t = tx('Transportation', 'Merchant marine', 'total'); q = {a.strip().replace(' ', '_'): int(b.replace(',', '')) for a, b in re.findall(r'([a-z][a-z /-]+?) ([\d,]*\d)', s)}
        if q and yr(t): fleet[c] = [int(re.match(r'[\d,]+', t)[0].replace(',', '')), q, yr(t)]
        s = tx('Transportation', 'Railways', 'total'); a = re.match(r'([\d,.]+) km', s); e = re.search(r'([\d,.]+) km electrified', s); g = ' '.join(html.unescape(v.get('text', '') if isinstance(v, dict) else str(v)) for k, v in (d.get('Transportation', {}).get('Railways') or {}).items() if 'gauge' in k); e = [e[1]] if e else re.findall(r'([\d,.]+) km electrified', g)
        if a and yr(s): f = lambda x: float(x.replace(',', '')); rail[c] = [f(a[1]), sum(map(f, e)) if e else None, yr(s)]
    add('religion', 'Religions', S, U, Lc, 2026, ['[name as printed, %] ...', 'year'], rel, '% of people', 'As printed, so names and depth differ; some are of adults only. Countries described only in words are missing. A group and its parts may both be listed (Christian, Roman Catholic), so sums can pass 100; where the source names only some, they stay below.'); add('merchant_fleet', 'Merchant ships by type and flag', S, U, Lc, 2024, ['ships', 'by_type', 'year'], fleet, 'ships', 'By flag, not by owner: Panama, Liberia and the Marshall Islands are registers.')
    e = last(eurostat('rail_if_line_tr', n_tracks='TOTAL'), ['tra_infr']); src = {c: 'factbook' for c in rail}
    for c, g in e.groupby('c'):
        v = dict(zip(g.tra_infr, g.v)); y = int(g.time.max())
        if v.get('TOTAL') and v.get('RL_ELC') is not None and (c not in rail or y >= rail[c][2]): rail[c] = [v['TOTAL'], v['RL_ELC'], y]; src[c] = 'eurostat'
    import openpyxl; w = openpyxl.load_workbook(io.BytesIO(get('https://asiantransportoutlook.com/exportdl/?orig=1&filename=ATO%20Workbook%20(INFRASTRUCTURE%20(INF)).xlsx', 'ato_inf.xlsx')), read_only=True)
    def ato(sheet): R = list(w[sheet].iter_rows(values_only=True)); h = next(i for i, r in enumerate(R) if r and r[0] == 'Economy Code'); return {A3[r[0]]: [(int(str(R[h][j])), float(r[j])) for j in range(2, len(r)) if str(R[h][j]).isdigit() and isinstance(r[j], (int, float)) or j < len(r) and str(R[h][j]).isdigit() and str(r[j]).replace('.', '', 1).isdigit()] for r in R[h + 1:] if r and r[0] in A3}
    for c, v in ato('INF-TTI-024').items():
        if v and c in rail and v[-1][0] > rail[c][2] and v[-1][1] <= rail[c][0] * 1.15: rail[c] = [max(rail[c][0], v[-1][1]), v[-1][1], v[-1][0]]; src[c] = 'factbook, electrified: ATO'
    add('railways', 'Railway lines and how much of them is electrified', S + '; Eurostat rail_if_line_tr where newer; Asian Transport Observatory INF-TTI-024 for electrified km in Asia', U + ' ; https://ec.europa.eu/eurostat/databrowser/view/rail_if_line_tr', Lc + '; ' + CC, 2024, ['km', 'electrified_km', 'electrified_%', 'from', 'year'], {c: [num(a), num(b), num(100 * b / a, 1) if b is not None and b <= a else None, src[c], y] for c, (a, b, y) in rail.items() if a}, 'km', 'electrified empty: the source says nothing, which often means none.')
def cars():   # colour and body of the passenger cars in the registers that are open
    soda = lambda host, i, col, where, name: {(x.get(col) or '?'): int(x['n']) for x in json.loads(get(f'https://{host}/resource/{i}.json?' + urllib.parse.urlencode({'$select': f'{col},count(*) as n', '$where': where, '$group': col, '$limit': 3000}), name))}
    def share(d, names, floor=.002):
        o = collections.Counter(); [o.update({names(k): n}) for k, n in d.items() if names(k)]; t = sum(o.values()); return [t, {k: round(100 * n / t, 1) for k, n in o.most_common() if n / t >= floor}]
    EN = dict(BEIGE='beige', BLAUW='blue', BRUIN='brown', CREME='cream', GEEL='yellow', GRIJS='grey', GROEN='green', ORANJE='orange', PAARS='purple', ROOD='red', ROSE='pink', WIT='white', ZWART='black'); nl = soda('opendata.rdw.nl', 'm9d7-ebf2', 'eerste_kleur', "voertuigsoort='Personenauto'", 'nl_col.json'); nb = soda('opendata.rdw.nl', 'm9d7-ebf2', 'inrichting', "voertuigsoort='Personenauto'", 'nl_body.json')
    BO = dict(hatchback='hatchback', stationwagen='estate', sedan='saloon', MPV='mpv_or_suv', cabriolet='convertible', coupe='coupe', kampeerwagen='camper'); C = {'NLD': [*share(nl, EN.get), 2026, 'all']}; D = {'NLD': [*share(nb, lambda k: BO.get(k, 'other')), 2026, 'all']}
    S = json.loads(get('https://opendata-nzta.opendata.arcgis.com/api/search/v1/collections/all/items?q=motor%20vehicle%20register&limit=1', 'nz.json'))['features'][0]['properties']['url']; q = lambda col: {(x['attributes'][col] or '?'): x['attributes']['n'] for x in json.loads(get(S + '/0/query?' + urllib.parse.urlencode(dict(where="VEHICLE_TYPE='PASSENGER CAR/VAN'", groupByFieldsForStatistics=col, outStatistics='[{"statisticType":"count","onStatisticField":"OBJECTID","outStatisticFieldName":"n"}]', f='json')), f'nz_{col}.json'))['features']}
    C['NZL'] = [*share(q('BASIC_COLOUR'), lambda k: None if k == '?' else k.lower()), 2026, 'all']; D['NZL'] = [*share(q('BODY_TYPE'), lambda k: {'STATION WAGON': 'estate_or_suv', 'SALOON': 'saloon', 'HATCHBACK': 'hatchback', 'CONVERTIBLE': 'convertible', 'SPORTS CAR': 'coupe', 'LIGHT VAN': 'van'}.get(k, 'other')), 2026, 'all']
    d = pd.read_csv(io.BytesIO(get('https://data.sa.gov.au/data/dataset/bd8b0718-7a88-4178-a25e-dd3000334798/resource/3dbd48b0-0cd0-4642-b911-8f77d71aedac/download/registered-vehicles-by-colour-at-30-june-2026.csv', 'sa.csv')), encoding='latin1', skiprows=1); d['TOTAL'] = pd.to_numeric(d.TOTAL, errors='coerce').fillna(0).astype(int); d = d[d.BODY_TYPE_DESC.isin(['STATION WAGON', 'SEDAN', 'UTILITY', 'VAN VEHICLE', 'TOURER', 'COUPE', 'HATCHBACK'])]
    C['AUS'] = [*share(d.groupby('COLOUR_DESC').TOTAL.sum().to_dict(), lambda k: k.lower()), 2026, 'South Australia, with utilities and vans']; D['AUS'] = [*share(d.groupby('BODY_TYPE_DESC').TOTAL.sum().to_dict(), lambda k: {'STATION WAGON': 'estate_or_suv', 'SEDAN': 'saloon_or_hatchback', 'UTILITY': 'pickup', 'VAN VEHICLE': 'van', 'TOURER': 'convertible'}.get(k, k.lower())), 2026, 'South Australia, with utilities and vans']
    f = f'{ST}/fi_count.json'
    if not os.path.exists(f):
        get('https://opendata.traficom.fi/Content/Ajoneuvorekisteri.zip', 'fi.zip'); z = zipfile.ZipFile(f'{ST}/fi.zip'); a, b = collections.Counter(), collections.Counter()
        for x in pd.read_csv(z.open(z.namelist()[0]), sep=';', encoding='latin1', usecols=['ajoneuvoluokka', 'vari', 'korityyppi'], dtype=str, chunksize=1_000_000): x = x[x.ajoneuvoluokka.isin(['M1', 'M1G'])].fillna('?'); a.update(x.vari); b.update(x.korityyppi)
        json.dump([a, b], open(f, 'w'))
    a, b = json.load(open(f)); FI = dict(zip('0 1 2 3 4 5 6 7 8 9 X Y Z'.split(), 'black brown_or_beige red orange yellow green blue violet grey white several silver turquoise'.split())); C['FIN'] = [*share(a, FI.get), 2026, 'all']; D['FIN'] = [*share(b, lambda k: None if k == '?' else dict(AA='saloon', AB='hatchback', AC='estate', AD='coupe', AE='convertible', AF='mpv_or_suv', AG='estate').get(k, 'other')), 2026, 'all']
    NY = dict(GY='grey_or_silver', BK='black', WH='white', BL='blue', RD='red', GR='green', TN='beige', BR='brown', GL='gold', OR='orange', MR='maroon', YW='yellow', PR='purple', PK='pink'); ny = soda('data.ny.gov', 'w4pv-hbkt', 'color', "registration_class='PAS'", 'ny_c.json'); nb = soda('data.ny.gov', 'w4pv-hbkt', 'body_type', "registration_class='PAS'", 'ny_b.json')
    C['USA'] = [*share(ny, lambda k: NY.get(k.split('/')[0].replace('LT ', '').replace('DK ', ''))), 2026, 'State of New York']; D['USA'] = [*share(nb, lambda k: dict(SUBN='estate_or_suv', PICK='pickup', VAN='van', CONV='convertible', SEDN='saloon').get(k, 'saloon' if k == '4DSD' else 'two_door' if k == '2DSD' else 'other')), 2026, 'State of New York']
    S = 'Vehicle registers: RDW (NLD, CC0), Traficom (FIN, CC BY 4.0), NZ Transport Agency (NZL, CC BY 4.0), South Australia (AUS, CC BY 4.0), New York State DMV (USA, Open NY terms of use)'; U = 'https://opendata.rdw.nl/d/m9d7-ebf2 ; https://tieto.traficom.fi/fi/tietotraficom/avoin-data ; https://opendata-nzta.opendata.arcgis.com ; https://data.sa.gov.au/data/dataset/registered-vehicles-by-colour ; https://data.ny.gov/d/w4pv-hbkt'
    add('car_colours', 'Passenger cars by colour', S, U, 'see source', 2026, ['cars', 'shares', 'year', 'covers'], C, '%', 'silver is counted with grey in NLD and USA'); add('car_bodies', 'Passenger cars by body', S, U, 'see source', 2026, ['cars', 'shares', 'year', 'covers'], D, '%', 'Registers put SUVs under mpv (EU code AF), estate or station wagon; they cannot be told apart.')
def uk():
    d = pd.read_csv(io.BytesIO(get('https://storage.googleapis.com/dft-statistics/road-traffic/downloads/data-gov-uk/region_traffic_by_vehicle_type.csv', 'uk_veh.csv'))); y = d.year.max(); s = d[d.year == y].sum(numeric_only=True); K = ['pedal_cycles', 'two_wheeled_motor_vehicles', 'cars_and_taxis', 'LGVs', 'all_HGVs', 'buses_and_coaches', 'all_motor_vehicles']
    add('vehicle_miles_gb', 'Vehicle-miles by type, Great Britain', 'Department for Transport, Road traffic statistics', 'https://roadtraffic.dft.gov.uk/downloads', 'Open Government Licence v3.0', int(y), [*K, 'year'], {'GBR': [num(s[k] / 1e6) for k in K] + [int(y)]}, 'million vehicle-miles a year')
def traffic():
    e = eurostat('road_tf_vehmov', regisveh='TERNAT_REG'); e = pd.concat([eurostat('road_tf_vehmov', regisveh='TERNAT_REGNAT').assign(p=0), e.assign(p=1)]).sort_values(['time', 'p']); R = {}; K = dict(CAR='cars', MOTO_MOP='motorcycles_mopeds', LOR_RTRN='lorries', BUS_MCO_TRO='buses', TOTAL='total')
    for c, g in e.groupby('c'):
        ok = [(t, p) for (t, p), x in g.groupby(['time', 'p']) if x.vehicle.nunique() >= 3 and 'CAR' in set(x.vehicle)]
        if ok: t, p = max(ok); x = g[(g.time == t) & (g.p == p)]; v = dict(zip(x.vehicle, x.v)); R[c] = [*(num(v.get(k)) for k in K), ['national vehicles only', 'all vehicles'][p], int(t)]
    add('vehicle_km_europe', 'Vehicle-kilometres on the roads of a country by type', 'Eurostat: road_tf_vehmov', 'https://ec.europa.eu/eurostat/databrowser/view/road_tf_vehmov', CC, 2024, [*K.values(), 'counted', 'year'], R, 'million vehicle-km a year', 'lorries include vans in most countries (goods vehicles of any weight).')
    d = oecd('DSD_INDICATORS@DF_TRAFFIC', 'oecd_traffic.csv'); d = d[d.MEASURE == 'DISTANCE'].sort_values('TIME_PERIOD').drop_duplicates('REF_AREA', keep='last'); add('km_per_vehicle', 'Average km a road motor vehicle drives a year, all types together', 'OECD / International Transport Forum: Transport traffic indicators', 'https://data-explorer.oecd.org/?df[id]=DSD_INDICATORS%40DF_TRAFFIC', CC, 2024, ['km', 'year'], {A3.get(r.REF_AREA): [num(r.OBS_VALUE), int(r.TIME_PERIOD)] for r in d.itertuples()}, 'km a year')
def fishing():
    d = pd.read_csv(io.BytesIO(get('https://sdmx.oecd.org/public/rest/data/OECD.TAD.ARP,DSD_FISH_FLEET@DF_FISH_FLEET,1.0/all?startPeriod=2017&format=csvfile', 'oecd_fishing.csv')), low_memory=False).dropna(subset=['OBS_VALUE']); G = [('under_12m', ['LOA_0_6', 'LOA_6_12']), ('12_to_24m', ['LOA_12_18', 'LOA_18_24']), ('24_to_45m', ['LOA_24_30', 'LOA_30_36', 'LOA_36_45']), ('over_45m', ['LOA_45_60', 'LOA_60_75', 'LOA_75']), ('length_unknown', ['LOA_UNK'])]; R = {}
    for c, g in d.groupby('REF_AREA'):
        v = g[g.UNIT_MEASURE == 'VS']; ys = v[(v.FLEET_SIZE == '_T') & (v.OBS_VALUE > 0)].TIME_PERIOD
        if not len(ys): continue
        y = ys.max(); n = dict(zip(v[v.TIME_PERIOD == y].FLEET_SIZE, v[v.TIME_PERIOD == y].OBS_VALUE)); n = {'_T': n['_T'], 'LOA_UNK': n['_T']} if n.get('LOA_UNK') == n['_T'] else n; t = g[(g.UNIT_MEASURE == 'GT') & (g.FLEET_SIZE == '_T') & (g.TIME_PERIOD == y)].OBS_VALUE; R[A3.get(c)] = [num(n['_T']), *[num(sum(n[k] for k in ks if k in n)) if any(k in n for k in ks) else None for _, ks in G], num(t.iloc[0]) if len(t) else None, int(y)]
    add('fishing_fleet', 'Fishing vessels by length', 'OECD: Fishing fleet', 'https://data-explorer.oecd.org/?df[id]=DSD_FISH_FLEET%40DF_FISH_FLEET', CC, 2022, ['vessels', *[k for k, _ in G], 'gross_tonnage', 'year'], R, 'vessels', 'Registered vessels as each country reports them. Small boats without an engine or register are missing in many countries.')
if __name__ == '__main__':
    os.makedirs(ST, exist_ok=True); A3, M49, FIPS, NAME = countries(); DROPPED = []
    for f in (fao, vehicles, dhs, worldbank, factbook, undata, traffic, uk, cars, fishing):
        try: f()
        except Exception as e: print('FAILED', f.__name__, repr(e)[:300]); import traceback; traceback.print_exc()
    h = f'{HERE}/by_hand.yaml'
    if os.path.exists(h):
        d = yaml.safe_load(open(h)); GAPS = d['gaps']
        for k, t in d['tables'].items(): T[k] = t; print(f'{k}: by hand, {len(t["values"])} rows')
    s = json.dumps(dict(about='Published statistics by country. Country codes as in data/anthroposphere/countries.yaml. Report: docs/cloud/thing-facts.md', gaps=GAPS), ensure_ascii=False)[:-1]; enc = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'), default=str)
    s += ',\n"tables": {\n' + ',\n'.join(f'{enc(k)}: {{' + ', '.join(f'{enc(a)}: {enc(b)}' for a, b in t.items() if a != 'values') + ',\n"values": {\n' + ',\n'.join(f'{enc(c)}: {enc(v)}' for c, v in t['values'].items()) + '\n}}' for k, t in T.items()) + '\n}}\n'
    json.loads(s); open(f'{ROOT}/data/facts/statistics.json', 'w').write(s); print(len(T), 'tables', len(s.encode()), 'bytes')
