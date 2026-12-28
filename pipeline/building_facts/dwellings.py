"""Writes data/facts/dwelling_shares.json: homes by type, from official tables, and a relation that guesses the other countries.
python3 dwellings.py RAW NADA   RAW: downloads as for society.py; NADA: values.json and afb.json, answer counts of national surveys read from the World Bank Microdata Library

Kinds: D detached  S semi-detached, row or attached  f flat in a building of 2 to 9 homes, rooms in a shared house  F flat in a building of 10 or more  I informal  O other.
In the lists below also: T hut, ger or other traditional house (counted as D, said again in `traditional`), R rooms in a compound, tenement or shared house (counted as f, said again in `rooms`),
H house, detached or not is not said, A flat, size of the building is not said (both split by the usual split of the region, and then marked)."""
import json, os, re, sys, collections, statistics as st, yaml, numpy as np
RAW, NADA = sys.argv[1:3]; ROOT = os.path.join(os.path.dirname(__file__), '../..'); KIND = ['D', 'S', 'f', 'F', 'I', 'O']; NAME = dict(D='detached', S='semi_row', f='flat_small', F='flat_large', I='informal', O='other')
soc = yaml.safe_load(open(ROOT + '/data/anthroposphere/society.yaml')); col = {c: i for i, c in enumerate(soc['columns'])}; V = lambda c, k: soc['countries'][c]['v'][col[k]]
wb = {c['id']: c['region']['value'] for c in json.load(open(f'{RAW}/wb/countries.json'))[1]}; OUT = {}
OLD_EAST = set('ALB ARM AZE BGR BIH BLR CZE EST GEO HRV HUN KAZ KGZ LTU LVA MDA MKD MNE MNG POL ROU RUS SRB SVK SVN TJK TKM UKR UZB XKX PRK CUB VNM CHN'.split())
def region(c):
    r = wb.get(c, '')
    if c in ('TWN', 'HKG', 'MAC', 'SGP', 'KOR', 'JPN'): return 'east_asia_rich'
    if c in ('AUS', 'NZL', 'USA', 'CAN', 'BMU'): return 'new_world'
    if c in OLD_EAST and c not in ('VNM', 'CUB', 'CHN', 'MNG'): return 'old_east'
    if c == 'MNG': return 'old_east'
    if 'Latin' in r: return 'latin_america'
    if 'Sub-Saharan' in r: return 'africa'
    if 'Middle East' in r and c not in ('MLT', 'PAK', 'AFG'): return 'arab_world'
    if 'South Asia' in r or c in ('PAK', 'AFG'): return 'south_asia'
    if 'East Asia' in r: return 'pacific' if V(c, 'pop') < 12 and c not in ('LAO', 'TLS', 'BRN') else 'southeast_asia'
    return 'europe' if 'Europe' in r or c in ('MLT', 'GGY', 'JEY', 'ALA', 'SJM') else {'GLP': 'latin_america', 'MTQ': 'latin_america', 'GUF': 'latin_america', 'REU': 'africa', 'MYT': 'africa', 'ESH': 'arab_world', 'SHN': 'africa', 'FLK': 'europe', 'BES': 'latin_america', 'AIA': 'latin_america', 'MSR': 'latin_america', 'BLM': 'latin_america', 'VAT': 'europe', 'SPM': 'europe'}.get(c, 'pacific')
# estimates: how a region's houses split into detached and attached, and its flats into small and large buildings, where the table does not say
SPLIT = dict(latin_america=(.62, .5), africa=(.85, .7), arab_world=(.55, .5), south_asia=(.6, .75), southeast_asia=(.8, .5), pacific=(.95, .9), old_east=(.92, .2), europe=(.62, .45), new_world=(.92, .5), east_asia_rich=(.9, .15))
def add(c, year, basis, name, url, terms, got, sure='census', u=None, r=None, note=None, split=None):
    def norm(g):
        t = sum(g.values()); g = {k: v * 100 / t for k, v in g.items()}; o = dict.fromkeys(KIND, 0); trad, rooms, guess = g.get('T', 0), g.get('R', 0), []; h, a = split or SPLIT[region(c)]
        for k in KIND: o[k] += g.get(k, 0)
        o['D'] += trad; o['f'] += rooms
        if g.get('H'): o['D'] += g['H'] * h; o['S'] += g['H'] * (1 - h); guess.append('house')
        if g.get('A'): o['f'] += g['A'] * a; o['F'] += g['A'] * (1 - a); guess.append('flat')
        return {NAME[k]: round(o[k], 1) for k in KIND}, round(trad, 1), round(rooms, 1), guess
    s, trad, rooms, guess = norm(got); e = {'year': year, 'of': basis, 'sure': sure, 'all': s}
    if u: e['urban'] = norm(u)[0]
    if r: e['rural'] = norm(r)[0]
    if trad: e['traditional'] = trad
    if rooms: e['rooms'] = rooms
    if guess: e['split_estimated'] = guess
    if note: e['note'] = note
    e['source'] = {'name': name, 'url': url, 'terms': terms}; OUT[c] = e

# ---- Afrobarometer: about 1200 to 2400 homes a country, the same question everywhere, counted without weights
afb = {}
for idno, url, label, rows in json.load(open(f'{NADA}/afb.json')):
    c, y = idno[:3], int(idno[4:8]); g = collections.Counter(); code = dict(zip('123456789', ''))
    for n, l, v in rows:
        k = 'T' if re.search(r'raditionnelle|raditional house|tradiciona', l) and not re.search(r'on-trad|não trad|não-trad', l) else 'I' if re.search(r'emporary|abane|empor', l) else 'A' if re.search(r'^Flat|partement|partament', l) else 'R' if re.search(r'ingle room|hambre|uarto', l) else 'O' if re.search(r'Host|Loge|lberg|brigo|utre|ther|outros', l, re.I) else 'H' if re.search(r'on-trad|moderne|não', l) else None
        if k: g[k] += int(float(v.replace(',', '')))
    if c != 'AFR' and sum(g.values()) > 900 and (c not in afb or y > afb[c][0]): afb[c] = (y, g, url)
for c, (y, g, url) in afb.items(): add(c, y, 'homes', 'Afrobarometer', url, 'free with credit', g, 'small survey')

# ---- national surveys in the World Bank Microdata Library: answers counted without weights. The letters follow the rows of the table behind the address; - is left out
val = {x['url'].split('catalog/')[1].replace('/variable/', ' '): x for x in json.load(open(f'{NADA}/values.json'))}
num = lambda s: int(float(re.sub(r'[, ]', '', s) or 0))
def count(key, code):
    x = val[key]; g = collections.Counter()
    assert len(code) <= len(x['rows']) , (key, len(code), len(x['rows']))
    for k, r in zip(code, x['rows']):
        if k != '-': g[k] += num(r[2])
    return g, x
RURAL = dict(old_east=dict(H=95, A=5), latin_america=dict(D=80, S=8, T=8, I=4), africa=dict(D=55, T=40, R=5), southeast_asia=dict(D=97, S=2, I=1), arab_world=dict(H=90, A=10))   # what a home in the country is, where a survey asked in towns only (est)
def survey(c, year, key, code, towns=False, note=None, split=None):
    g, x = count(key, code); base = dict(basis='homes', name=x['title'], url=x['url'], terms='World Bank Microdata Library, answer counts of the public catalogue, free with credit')
    if not towns: return add(c, year, got=g, sure='survey', note=note, split=split, **base)
    t = sum(g.values()); q = V(c, 'urban') / 100; r = RURAL[region(c)]; m = collections.Counter({k: v / t * 100 * q for k, v in g.items()}); m.update({k: v * (1 - q) for k, v in r.items()})
    add(c, year, got=m, u=g, r=r, sure='survey of towns', note='towns counted; the country side is estimated' + ('; ' + note if note else ''), split=split, **base)
survey('ALB', 2012, '1970 V609', 'DSSfFO'); survey('ARM', 2018, '3617 V6135', 'HARIO'); survey('BDI', 2021, '8198 V273', 'DfARRRDIO'); survey('BEN', 2021, '6272 V743', 'ADRDT'); survey('BFA', 2021, '6277 V810', 'DADRDTT'); survey('CIV', 2021, '6273 V666', 'DASSRDTIO')
survey('MLI', 2021, '6275 V730', 'DADfRODTTI'); survey('SEN', 2021, '6278 V749', 'AHHIT'); survey('TGO', 2021, '6279 V791', 'DADRDTTO'); survey('NER', 2014, '2676 V1718', 'ARTTDDRTO'); survey('NGA', 2023, '6410 V3118', 'DSARTTTIOOO'); survey('GHA', 2008, '2281 V2065', 'DSARRTTIO')
survey('GMB', 2015, '3323 V429', 'DRRO'); survey('SLE', 2011, '2943 V516', 'DDDRRfO'); survey('LBR', 2017, '8189 V21', 'DRDARRO'); survey('MWI', 2004, '2307 V470', 'DTARIO'); survey('NAM', 2012, '1547 V605', '-DSAAOIRTIO'); survey('DJI', 2017, '3463 V207', 'DADRTIO')
survey('GEO', 2013, '2013 V55', '---HRfFIO', True); survey('UKR', 2013, '2572 V43', 'HRfFIRRO', True); survey('VNM', 2012, '2018 V1245', 'HRfFIO', True, 'Hanoi and Ho Chi Minh City stand for all towns; four in ten town houses taken as detached', (.4, .3)); survey('BOL', 2012, '2011 V1362', 'HRfFIO', True); survey('LKA', 2012, '2017 V6334', 'HRfFIS'); survey('LAO', 2012, '2016 V53', 'HRfFIO')
survey('TJK', 2007, '72 V571', 'DRARRRO'); survey('UZB', 2013, '6106 V271', 'ARDSRIOOR'); survey('KGZ', 2013, '2814 V244', 'ARDSRIOOR'); survey('MNG', 2013, '2535 V493', 'TADDRO'); survey('MMR', 2015, '4036 V3741', 'ADDDTTTO'); survey('NPL', 2017, '3532 V220', 'DRDARRO')
survey('TLS', 2007, '78 V241', 'TDTDDIO'); survey('WSM', 2019, '4282 V152', 'TTTTDDDDfTTO' if len(val['4282 V152']['rows']) >= 12 else 'TTTTDDDDf'); survey('IRQ', 2018, '3495 V711', 'AHOIIIOOO'); survey('SRB', 2019, '4172 V692', 'DSfFO'); survey('MNE', 2018, '4165 V540', 'DSfFO')
survey('ARG', 2011, '3000 V270', 'HTIARROO', True); survey('DOM', 2019, '4284 V150', 'HAHSSRROOO'); survey('SLV', 2008, '994 V2228', '-DARRTIO'); survey('HND', 2012, '2021 V140', 'HTIARTO', False, 'phone panel, mostly towns'); survey('NIC', 2005, '2347 V483', 'HHARTIO'); survey('PAN', 2008, '70 V9', 'HTARIO'); survey('PRY', 2008, '991 V1108', '-HTARIO')

# ---- national tables read by hand
CC = 'official statistics, figures only'
add('BRA', 2022, 'homes', 'IBGE, Censo Demografico 2022, tabela 9928', 'https://sidra.ibge.gov.br/tabela/9928', 'free with credit', dict(H=59771579, S=1776089, A=10678213, R=197574, T=9512, I=28404), note='self-built homes in favelas are counted as houses; IBGE counts some 8 % of people there')
add('CHN', 2020, 'homes', 'Census 2020, long form, tables 9-1, 9-1a to c; share of 2 and 3 storeys from census 2010', 'https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/zk/indexch.htm', CC,
    (lambda c, t, v: {k: c[k] + t[k] + v[k] for k in c})(*(dict(D=a + b * q * d, S=b * q * (1 - d), f=b * (1 - q) * .15, F=b * (1 - q) * .85 + h) for a, b, h, q, d in ((1157608, 10866627, 7048378, .222, .2), (2288880, 6020699, 1567170, .553, .4), (9351055, 7306489, 184399, .95, .85)))),
    u=(lambda c, t: {k: c[k] + t[k] for k in c})(*(dict(D=a + b * q * d, S=b * q * (1 - d), f=b * (1 - q) * .15, F=b * (1 - q) * .85 + h) for a, b, h, q, d in ((1157608, 10866627, 7048378, .222, .2), (2288880, 6020699, 1567170, .553, .4)))),
    r=dict(D=9351055 + 7306489 * .95 * .85, S=7306489 * .95 * .15, f=7306489 * .05 * .15, F=7306489 * .05 * .85 + 184399), note='the census counts storeys: 1; 2 to 7; 8 to 33; 34 and more. One storey is taken as detached, 2 and 3 storeys partly as detached (country) or attached (town), 4 and more as flats')
add('IND', 2018, 'homes', 'NSS 76th round, report 584', 'https://pib.gov.in/PressReleasePage.aspx?PRID=1593252', CC, dict(H=77.8, A=12.9, R=9.3), 'survey', u=dict(H=56.4, A=30, R=13.6), r=dict(H=89, A=4, R=7), note='country and town: only the share of independent houses is published in the summary, flats and rooms there are estimated')
add('MYS', 2020, 'dwellings', 'DOSM, Special Report Living Quarters 2020', 'https://www.dosm.gov.my/portal-main/release-content/special-report-living-quarters-malaysia2020', CC, dict(D=2707979, S=627916 + 3598545 + 52218 + 125566 + 90278, F=2084795 + 95333, T=22747, R=19095, I=2797, O=133424))
add('PHL', 2020, 'homes', 'PSA, Census of Population and Housing 2020', 'https://psa.gov.ph/statistics/population-and-housing/node/1684059631', CC, dict(D=87.6, S=5.5, A=6.4, O=.5), note='only the share of single houses is from the census; the rest is estimated')
add('SGP', 2024, 'homes', 'SingStat, resident households', 'https://www.singstat.gov.sg/find-data/search-by-theme/households/resident-households/latest-data', 'free with credit', dict(D=.9, S=3.8, F=94.9, O=.4), note='landed homes 4.7 %, their split is estimated')
add('HKG', 2023, 'homes', 'Housing in Figures 2024', 'https://hb.gov.hk/eng/publications/housing/HIF2024.pdf', CC, dict(D=1, S=1.5, f=6, F=90.6, I=.9), 'survey', note='public 46.1 %, private permanent 53.0 %, temporary 0.9 %; village houses and small buildings are estimated')
add('EGY', 2018, 'homes', 'CAPMAS, households by housing type', 'https://censusinfo.capmas.gov.eg/metadata-en-v4.2/index.php/catalog/353/overview', CC, dict(A=79, H=14.6, R=5.4, O=1), 'survey', u=dict(A=91.5, H=3.6, R=4, O=.9), r=dict(A=68.4, H=23.9, R=6.7, O=1), split=(.4, .85))
add('PSE', 2022, 'homes', 'PCBS, households by type of housing unit', 'https://pcbs.gov.ps/Portals/_Rainbow/Documents/HOUSING2022_10E.htm', CC, dict(D=.4, H=42.9, A=53.6, O=3.1), 'survey')
add('TUR', 2021, 'homes', 'TurkStat, Building and Dwelling Characteristics 2021, through news', 'https://hurriyetdailynews.com/turks-mostly-reside-in-two-floor-buildings-tuik-179661', CC, dict(H=11.7 + 17.3 * .55, f=17.3 * .45 + 22, F=14.4 + 13 + 9.5 + 12.1), 'survey', note='homes by storeys (1: 11.7, 2: 17.3, 5: 14.4, 6: 13, 10 and more: 9.5); the step to house types is estimated')
add('PER', 2017, 'dwellings', 'INEI, Censos Nacionales 2017, Anexo I.1', 'https://www.inei.gob.pe/media/MenuRecursivo/publicaciones_digitales/Est/Lib1538/Anexos.htm', CC, dict(H=6721480, A=664776, S=107193, R=72601, T=91905, I=31455, O=9490))
add('ECU', 2022, 'dwellings', 'INEC, Censo 2022', 'https://www.ecuadorencifras.gob.ec/documentos/web-inec/Censo2022/Boletin_Nacional_Censo2022.html', CC, dict(A=21.1, H=69, I=6, R=2.5, T=1.4), note='only the share of flats is read from the census; the rest is estimated')
add('GTM', 2014, 'homes', 'INE, ENCOVI 2014, through an IOM report', 'https://www.wilsoncenter.org/sites/default/files/media/documents/event/guatemala_2016_ninez_y_adolescencia_migrante_no_acompanada_retornada_en_el_triangulo_norte_de_centroamerica.pdf', CC, dict(H=89.9, A=.5, I=6.4, O=3.2), 'survey')
add('PAK', 1999, 'homes', 'Pakistan Integrated Household Survey 1998-1999, IHSN', 'https://catalog.ihsn.org/catalog/8510/variable/F15/V271?name=s5q01', 'answer counts of the public catalogue', dict(H=14064, A=333, R=1760, O=62), 'survey', note='old; flats have grown since')
add('KEN', 2016, 'homes', 'KNBS, Integrated Household Budget Survey 2015/16', 'https://www.standardmedia.co.ke/article/2001309713/most-kenyan-families-live-in-bungalows-finds-statistics-agency', CC, dict(D=55.4, R=15.9 + 7.9, A=9.3, T=8.4, S=.9, I=1, O=1.2), 'survey', u=dict(D=29.2, R=29.2 + 12, A=21, T=1.5, S=2, I=3, O=2.1), r=dict(D=75.5, R=5.5 + 4.7, A=.3, T=13.6, O=.4), note='R: landhi (rows of rooms) and Swahili houses; the smaller shares of town and country are estimated')
add('ZAF', 2023, 'homes', 'Stats SA, General Household Survey 2023; split from the answer counts at DataFirst', 'https://www.datafirst.uct.ac.za/dataportal/index.php/catalog/961/variable/V425', 'free with credit', dict(D=64, S=12, A=6, R=1.5, I=12.2, T=3.9, O=.4), 'survey', note='formal 83.5, informal 12.2, traditional 3.9 are published; the split of the formal homes is from the answer counts')
add('TUN', 2012, 'homes', 'Tunisia Urban and Rural Youth Survey 2012', 'https://microdata.worldbank.org/catalog/2332/variable/V1089', 'free with credit', (lambda u, r: {k: u.get(k, 0) / sum(u.values()) * 70 + r.get(k, 0) / sum(r.values()) * 30 for k in {*u, *r}})(dict(D=1101, f=337, A=363, S=2357, R=13, I=12, O=14), dict(D=1370, I=24)), 'survey', u=dict(D=1101, f=337, A=363, S=2357, R=13, I=12, O=14), r=dict(D=1370, I=24), note='homes with young people; Arab houses (attached, with a court) are counted as row houses')
add('RUS', 2020, 'homes', 'opinion poll of 2020, through Wikipedia', 'https://en.wikipedia.org/wiki/Housing_in_Russia', 'CC BY-SA 4.0', dict(H=31, A=65, R=4), 'poll', note='no table of the census of 2021 could be read')

# ---- Canada and the United States: full tables
import csv, zipfile, io
g = {r[3]: float(r[5]) for r in csv.reader(io.TextIOWrapper(zipfile.ZipFile(f'{RAW}/can.zip').open('98100040.csv'), 'utf-8-sig')) if len(r) > 5 and r[1] == 'Canada'}
add('CAN', 2021, 'homes', 'Statistics Canada, table 98-10-0040', 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=9810004001', 'Statistics Canada Open Licence', dict(D=g['Single-detached house'], S=g['Semi-detached house'] + g['Row house'] + g['Other single-attached house'], f=g['Apartment or flat in a duplex'] + .35 * g['Apartment in a building that has fewer than five storeys'], F=.65 * g['Apartment in a building that has fewer than five storeys'] + g['Apartment in a building that has five or more storeys'], O=g['Movable dwelling']), note='under five storeys: 35 % taken as buildings of fewer than ten homes (est)')
u = [146740964, 89646723, 9316139, 4724007, 6335116, 6505738, 6278389, 5625736, 10169614, 7939191, 200311]
add('USA', 2024, 'dwellings', 'US Census Bureau, ACS 2024 1-year, B25024', 'https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/1YRData/', 'public domain', dict(D=u[1], S=u[2], f=u[3] + u[4] + u[5], F=u[6] + u[7] + u[8], O=u[9] + u[10]), note='other: mobile homes 5.4 %')

# ---- OECD Affordable Housing Database HM1.5 for the rich countries outside Eurostat
import openpyxl
for r in openpyxl.load_workbook(f'{RAW}/hm15.xlsx', data_only=True)['HM 1.5.1'].iter_rows(values_only=True):
    r = [x for x in r]; k = next((i for i, x in enumerate(r) if x in ('AUS', 'NZL', 'JPN', 'KOR', 'MEX', 'CHL', 'CRI', 'COL')), None)
    if k is None: continue
    c = r[k]; d, s, fl, o, un = [x if isinstance(x, (int, float)) else 0 for x in r[k + 1:k + 6]]; note = None; g = dict(D=d, S=s, A=fl, O=o + un); sp = None
    if c in ('MEX', 'CHL', 'COL'): g = dict(H=d + s, A=fl, O=o + un)
    if c == 'NZL': g = dict(D=d, S=un * .55, A=un * .45, O=o); note = 'attached homes and flats are one figure, split by estimate'
    if c == 'CRI': g = dict(D=d, S=s, A=fl, O=o + un)
    if c == 'JPN': sp = (.9, .3)
    add(c, {'AUS': 2021, 'NZL': 2018, 'JPN': 2018, 'KOR': 2022, 'MEX': 2020, 'CHL': 2017, 'CRI': 2022, 'COL': 2018}[c], 'dwellings', 'OECD Affordable Housing Database HM1.5, from the national census', 'https://oe.cd/ahd', 'CC BY 4.0', g, 'survey' if c == 'JPN' else 'census', note=note, split=sp)

# ---- Eurostat ilc_lvho01: share of people, by town and country
d = json.load(open(f'{RAW}/lvho01.json')); ids, size = d['id'], d['size']; pos = {k: sorted(d['dimension'][k]['category']['index'], key=d['dimension'][k]['category']['index'].get) for k in ids}; E = {}
for i, v in d['value'].items():
    i = int(i); q = {}
    for k, s in reversed(list(zip(ids, size))): q[k] = pos[k][i % s]; i //= s
    if q['rskpovth'] == 'TOTAL': E[q['geo'], q['deg_urb'], int(q['time']), q['building']] = v
iso2 = {l.split('\t')[0]: l.split('\t')[1] for l in open(f'{RAW}/countryInfo.txt') if l[0] != '#'}; iso2.update(EL='GRC', UK='GBR', XK='XKX')
for geo in {k[0] for k in E}:
    c = iso2.get(geo); ys = [y for (a, u, y, b) in E if a == geo and u == 'TOTAL' and b == 'HOUSE_D']
    if not c or not ys: continue
    def mix(u, y):
        x = lambda b: E.get((geo, u, y, b)) or 0
        if not x('HOUSE_D') and not x('FLAT') : return None
        fl = x('FLAT_LT10') + x('FLAT_GE10'); g = dict(D=x('HOUSE_D'), S=x('HOUSE_SD'), O=x('OTH')); g.update(dict(f=x('FLAT_LT10'), F=x('FLAT_GE10')) if fl else dict(A=x('FLAT'))); return g
    y = max(q for q in ys if (E.get((geo, 'TOTAL', q, 'FLAT_GE10')) or 0) > 0) if any((E.get((geo, 'TOTAL', q, 'FLAT_GE10')) or 0) > 0 for q in ys) else max(ys)
    a, b, m = mix('DEG1', y), mix('DEG3', y), mix('DEG2', y)
    add(c, y, 'people', 'Eurostat ilc_lvho01', 'https://ec.europa.eu/eurostat/databrowser/view/ilc_lvho01', 'CC BY 4.0', mix('TOTAL', y), 'survey', u=a, r=b)
    if m: t = sum(m.values()); OUT[c]['towns'] = {'detached': round(m['D'] * 100 / t, 1), 'semi_row': round(m['S'] * 100 / t, 1), 'flat': round(100 - (m['D'] + m['S'] + m['O']) * 100 / t, 1)}
for c in list(OUT):
    if c not in soc['countries']: print('drop', c); del OUT[c]
print(len(OUT), 'countries with a table;', sum('urban' in e for e in OUT.values()), 'with town and country'); print(collections.Counter(e['sure'] for e in OUT.values())); print(collections.Counter(region(c) for c in OUT))

# ---- the relation: shares in log ratios against detached, ridge on income, urban share, density, slum share and region; tested on countries left out
KN = [NAME[k] for k in KIND]; good = sorted(OUT); FE = ['income', 'urban', 'dens', 'slum', 'kwh']; REG = sorted({region(c) for c in soc['countries']})
def feat(c): return [np.log(V(c, 'income')), V(c, 'urban') / 100, np.log(max(1, V(c, 'dens'))), V(c, 'slum') / 100, np.log(max(10, V(c, 'kwh')))]
X0 = np.array([feat(c) for c in soc['countries']]); mu, sd = X0.mean(0), X0.std(0); row = lambda c: np.array([1, *((np.array(feat(c)) - mu) / sd), *[float(region(c) == r) for r in REG]])
def logits(c): p = np.array([OUT[c]['all'][k] for k in KN]) + .3; p /= p.sum(); return np.log(p[1:] / p[0])
def fit(cs, lam):
    A, Y = np.array([row(c) for c in cs]), np.array([logits(c) for c in cs]); w = np.array([{'census': 1, 'survey': 1, 'survey of towns': .6, 'small survey': .7, 'poll': .3}[OUT[c]['sure']] for c in cs])[:, None]; P = np.eye(A.shape[1]) * lam; P[0, 0] = 1e-6; return np.linalg.solve(A.T @ (A * w) + P, A.T @ (Y * w))
def guess(B, c): z = np.concatenate([[0], row(c) @ B]); p = np.exp(z - z.max()); return p / p.sum() * 100
rng = np.random.default_rng(7); order = rng.permutation(len(good)); folds = [order[i::10] for i in range(10)]
def test(lam=None, plain=None):
    e = []
    for f in folds:
        tr = [good[i] for i in range(len(good)) if i not in set(f)]; B = fit(tr, lam) if lam else None
        for i in f:
            c = good[i]; t = np.array([OUT[c]['all'][k] for k in KN])
            if plain == 'world': p = np.mean([[OUT[q]['all'][k] for k in KN] for q in tr], 0)
            elif plain == 'region': m = [q for q in tr if region(q) == region(c)] or tr; p = np.mean([[OUT[q]['all'][k] for k in KN] for q in m], 0)
            else: p = guess(B, c)
            e.append((c, p - t))
    return e
best = min((np.abs(np.array([x[1] for x in test(l)])).mean(), l) for l in (.3, 1, 2, 4, 8, 16)); lam = best[1]; err = test(lam); D = np.array([x[1] for x in err])
wrong = lambda D: {'mean_abs_error_points': dict(zip(KN, np.abs(D).mean(0).round(1).tolist())), 'wrong_homes_percent': round(float(np.abs(D).sum(1).mean() / 2), 1)}
B = fit(good, lam); PRED = {}
for c in soc['countries']:
    if c not in OUT: PRED[c] = dict(zip(KN, guess(B, c).round(1).tolist()))
res = {'what': 'Share of homes by type, percent of all homes. `countries`: read from tables. `guessed`: from the relation below. Report: docs/cloud/building-facts.md. Made by pipeline/building_facts/dwellings.py',
  'types': {'detached': 'house for itself, also huts, gers and farm houses', 'semi_row': 'house joined to a neighbour: semi-detached, row, terrace, attached house with a court', 'flat_small': 'flat in a building of 2 to 9 homes, or rooms in a shared house, compound or tenement', 'flat_large': 'flat in a building of 10 homes or more', 'informal': 'shack, improvised home', 'other': 'mobile home, hostel, home in a building for other use'},
  'keys': {'of': 'homes (households), dwellings or people: a big family in a house counts more where people are counted', 'sure': 'census | survey | survey of towns (country side estimated) | small survey (1200 to 2400 homes, without weights) | poll', 'traditional': 'part of detached that is a hut, ger, mud or bamboo house', 'rooms': 'part of flat_small that is rooms in a compound, tenement or shared house', 'split_estimated': 'house: the table does not say detached or attached; flat: it does not say the size of the building; both split by region_split', 'urban': 'cities (Eurostat: densely populated areas)', 'rural': 'country side', 'towns': 'Eurostat only: towns and suburbs'},
  'region_split': {r: {'detached_of_houses': a, 'small_of_flats': b} for r, (a, b) in SPLIT.items()},
  'relation': {'form': 'ln(share_k / share_detached) = c0 + sum(c * (x - mean) / sd) + region; shares then add to 100', 'inputs': ['ln income', 'urban share 0..1', 'ln people per km2', 'slum share 0..1', 'ln kWh a person'], 'mean': mu.round(4).tolist(), 'sd': sd.round(4).tolist(), 'ridge': lam,
    'coefficients': {k: dict(zip(['c0', 'income', 'urban', 'dens', 'slum', 'kwh', *REG], B[:, i].round(3).tolist())) for i, k in enumerate(KN[1:])}, 'region_of': {r: ' '.join(c for c in soc['countries'] if region(c) == r) for r in REG},
    'test': {'how': 'each country guessed by a relation fitted without it and nine tenths of the rest (10 folds)', 'countries': len(good), 'relation': wrong(D), 'mean_of_region_instead': wrong(np.array([x[1] for x in test(plain='region')])), 'mean_of_world_instead': wrong(np.array([x[1] for x in test(plain='world')]))}},
  'countries': dict(sorted(OUT.items())), 'guessed': PRED}
os.makedirs(ROOT + '/data/facts', exist_ok=True); s = json.dumps(res, ensure_ascii=False, indent=1)
s = re.sub(r'\{[^{}\[\]]*\}', lambda m: re.sub(r'\s+', ' ', m[0]), s); s = re.sub(r'\[[^\[\]{}]*\]', lambda m: re.sub(r'\s+', ' ', m[0]), s); json.loads(s); open(ROOT + '/data/facts/dwelling_shares.json', 'w').write(s + '\n')
print(json.dumps(res['relation']['test'], indent=1)); print('worst', [(c, d.round().tolist()) for c, d in sorted(err, key=lambda x: -np.abs(x[1]).sum())[:8]])
