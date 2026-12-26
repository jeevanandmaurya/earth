#!/usr/bin/env python3
"""Checks the grids of facts/v1: known places, land and sea against the project's own map, second sources, pictures.

    python3 pipeline/facts/check.py facts/v1 facts/pictures [WORK_DIR [cover,rain,...]]     (about a minute)

Without WORK_DIR the second sources are left out. Prints plain text; facts/README.md quotes it.
"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from common import *
V1, PIC = sys.argv[1:3]; RAW = sys.argv[3] if len(sys.argv) > 3 else None; ONLY = sys.argv[4].split(',') if len(sys.argv) > 4 else None; os.makedirs(PIC, exist_ok=True)
AREA = np.cos(np.radians(90 - (np.arange(H) + .5) / 10))[:, None] * (111.195 / 10) ** 2 * np.ones((1, W))      # km2 of a cell
own = project_land()
def load(n):
    f = f'{V1}/{n}.npz'; return dict(np.load(f)) if os.path.exists(f) else None
def at(a, lat, lon): r, c = cell(lat, lon); return a[..., r, c]
def near(a, lat, lon, k=1): r, c = cell(lat, lon); return a[..., r - k:r + k + 1, c - k:c + k + 1]
def places(name, tests):
    bad = 0
    for place, val, ok in tests: bad += not ok; print(f'  {"ok   " if ok else "WRONG"} {place}: {val}')
    print(f'{name}: {len(tests) - bad} of {len(tests)} places as expected')
def sea(name, data):                              # data: cells with a value
    print(f'{name}: land cells of the project {own.sum()}, of these without data {(own & ~data).sum()} ({(own & ~data).sum() / own.sum():.2%}); by latitude band', {f'{90 - i * 30}..{60 - i * 30}': int((own & ~data)[i * 300:i * 300 + 300].sum()) for i in range(6)})
def picture(name, rgb): Image.fromarray(rgb.astype(np.uint8)).resize((1200, 600), Image.BOX).quantize(128).save(f'{PIC}/{name}.png', optimize=True)
def ramp(x, stops, miss=(214, 226, 236)):         # x 0..1, nan = no data
    s = np.array(stops, float); i = np.linspace(0, 1, len(s)); o = np.stack([np.interp(np.nan_to_num(x), i, s[:, k]) for k in range(3)], -1); o[np.isnan(x)] = miss; return o
BROWNGREEN = [(214, 189, 141), (239, 231, 178), (150, 190, 90), (20, 90, 30)]; BLUES = [(250, 247, 235), (160, 205, 225), (40, 110, 180), (15, 25, 90)]; HEAT = [(252, 246, 230), (235, 180, 110), (190, 80, 40), (80, 10, 20)]
def grid2(a, b): return np.concatenate([a, b], 1)
def report(name):
    def deco(f):
        z = None if ONLY and name not in ONLY else load(name)
        if z is not None: print(f'\n== {name}.npz, {os.path.getsize(f"{V1}/{name}.npz") / 1e6:.1f} MB'); f(z)
        return f
    return deco
def corr(a, b, m): return np.corrcoef(a[m], b[m])[0, 1]

def macrostrat(s, n, points):                     # broad groups at random points: Macrostrat's words against the classes with a fifth of the cell or more
    G = {'sediment': ('unconsolidated', 'siliciclastic', 'mixed_sedimentary', 'carbonate', 'evaporite'), 'volcanic': ('pyroclastic', 'acid_volcanic', 'intermediate_volcanic', 'basic_volcanic'), 'plutonic': ('acid_plutonic', 'intermediate_plutonic', 'basic_plutonic'), 'metamorphic': ('metamorphic',)}
    WORDS = {'volcanic': ('volcanic', 'basalt', 'andesit', 'rhyolit', 'tuff', 'lava'), 'plutonic': ('intrusive', 'pluton', 'granit', 'gabbro', 'diorit'), 'metamorphic': ('metamorphic', 'gneiss', 'schist'), 'sediment': ('sediment', 'regolith', 'sand', 'lime', 'clay', 'alluvi', 'shale', 'marl', 'gravel', 'carbonate')}
    hit = {}
    for p in points:
        if not p['lith']: continue
        t = p['lith'][0].lower(); t = t if t.split(' | ')[0].strip() else t.split(' | ')[1]; told = [k for k, w in WORDS.items() if any(x in t for x in w)]; v = at(s, p['lat'], p['lon'])
        if len(told) != 1 or np.isnan(v).any(): continue       # mixed or unclear words are left out
        g = [k for k, c in G.items() if sum(v[n.index(x)] for x in c if x in n) >= .2]; h = hit.setdefault(told[0], [0, 0]); h[1] += 1; h[0] += told[0] in g
    print('Macrostrat (another collection of maps) at random points, same broad group among the classes here:', {k: f'{a} of {b}' for k, (a, b) in hit.items()}, f'together {sum(a for a, _ in hit.values()) / max(1, sum(b for _, b in hit.values())):.0%}')
@report('cover')
def _(z):
    s = np.where(z['share'] == 255, np.nan, z['share'] / 250.); n = [str(x) for x in z['classes']]; k = {x: i for i, x in enumerate(n)}
    P = [('Sahara (25 N, 0 E)', 'bare', 25, 0), ('Amazon (4 S, 63 W)', 'tree', -4, -63), ('Punjab (30.8 N, 75.6 E)', 'crop', 30.8, 75.6), ('Greenland (72 N, 40 W)', 'snow_ice', 72, -40), ('Congo (0.5 N, 23 E)', 'tree', .5, 23),
         ('Iowa (42.3 N, 94 W)', 'crop', 42.3, -94), ('Tokyo (35.7 N, 139.7 E)', 'built', 35.7, 139.7), ('Mongolian steppe (47 N, 107 E)', 'grass', 47, 107), ('Lake Victoria (1 S, 33 E)', 'water', -1, 33), ('Sundarbans (21.9 N, 89.2 E)', 'mangrove', 21.9, 89.2),
         ('Taimyr (75 N, 100 E)', 'moss_lichen', 75, 100), ('Rub al Khali (20 N, 51 E)', 'bare', 20, 51), ('Okavango delta (19.3 S, 22.8 E)', 'wetland', -19.3, 22.8), ('Kalahari (25 S, 22 E)', 'shrub', -25, 22)]
    T = []
    for p, c, la, lo in P: v = at(s, la, lo); T.append((p, ', '.join(f'{n[i]} {v[i]:.0%}' for i in np.argsort(-v)[:3]), n[int(np.nanargmax(v))] == c))
    places('cover', T)
    seen = z['mapped'] < 255; dry = np.nansum(np.delete(s, k['water'], 0), 0) > .5; sea('cover', z['mapped'] > 0)
    m = z['mapped'] > 0; print(f'cells mapped {m.sum()}; land in both {(dry & own).sum()}, land only here {(dry & ~own).sum()}, land only in the project where mapped {(own & ~dry & m).sum()} (lakes and coast)')
    a = AREA * z['mapped'] / 250; print('million km2:', {x: round(float(np.nansum(s[i] * a)) / 1e6, 2) for i, x in enumerate(n)}); print('sum of shares, min and max', np.nanmin(s.sum(0)), np.nanmax(s.sum(0)))
    C = np.array([(0, 100, 0), (190, 150, 40), (190, 220, 80), (240, 150, 255), (250, 0, 0), (205, 195, 180), (245, 245, 250), (0, 100, 200), (0, 150, 160), (0, 207, 117), (250, 230, 160)], float)
    o = np.einsum('khw,kc->hwc', np.nan_to_num(s), C); o[np.isnan(s[0])] = (225, 232, 240); picture('cover', o)
@report('rain')
def _(z):
    v = z['rain'].astype(float); v[v == 255] = np.nan; mm = (v / 4) ** 2; y = mm.sum(0)
    P = [('Cherrapunji (25.3 N, 91.7 E), more than 6000 mm', 25.3, 91.7, lambda q: q.sum() > 6000), ('Sahara (25 N, 0 E), less than 50', 25, 0, lambda q: q.sum() < 50), ('Atacama (23.5 S, 69.5 W), less than 30', -23.5, -69.5, lambda q: q.sum() < 30),
         ('Manaus (3.1 S, 60 W), 2000 to 2700', -3.1, -60, lambda q: 2000 < q.sum() < 2700), ('Delhi (28.6 N, 77.2 E), wettest July or August, 600 to 900', 28.6, 77.2, lambda q: q.argmax() in (6, 7) and 600 < q.sum() < 900), ('London (51.5 N, 0.1 W), 550 to 750', 51.5, -.1, lambda q: 550 < q.sum() < 750),
         ('Rome (41.9 N, 12.5 E), driest July', 41.9, 12.5, lambda q: q.argmin() == 6), ('Darwin (12.45 S, 130.9 E), wettest January or February, 1500 to 2000', -12.45, 130.9, lambda q: q.argmax() in (0, 1) and 1500 < q.sum() < 2000), ('Bergen (60.4 N, 5.4 E), more than 1800', 60.4, 5.4, lambda q: q.sum() > 1800),
         ('Phoenix (33.45 N, 112.1 W), 150 to 260', 33.45, -112.1, lambda q: 150 < q.sum() < 260), ('Singapore (1.35 N, 103.8 E), 2000 to 3000', 1.35, 103.8, lambda q: 2000 < q.sum() < 3000), ('Vostok (78.5 S, 106.8 E), less than 80', -78.5, 106.8, lambda q: q.sum() < 80)]
    places('rain', [(p, f'{at(mm, a, b).sum():.0f} mm a year, wettest month {at(mm, a, b).argmax() + 1}, driest {at(mm, a, b).argmin() + 1}', f(at(mm, a, b))) for p, a, b, f in P])
    sea('rain', ~np.isnan(y)); m = own & ~np.isnan(y); m[1500:] = False; print(f'mean over land without Antarctica: {(y * AREA)[m].sum() / AREA[m].sum():.0f} mm a year')
    if RAW:
        import netCDF4
        d = netCDF4.Dataset(RAW + '/gpcc/g25.nc'); g = np.ma.filled(d['gpcc_precip'][:], np.nan); g = g if d['lat'][0] > d['lat'][-1] else g[:, ::-1]; g = np.where(g < 0, np.nan, g); g = g if d['lon'][0] < -170 else np.roll(g, 720, 2)
        big = np.nanmean(mm.reshape(12, 360, 5, 720, 5), (2, 4)); gg = g.reshape(12, 360, 2, 720, 2).mean((2, 4)); full = np.isfinite(mm).reshape(12, 360, 5, 720, 5).all((2, 4)).all(0) & np.isfinite(gg).all(0); w = np.cos(np.radians(90 - (np.arange(360) + .5) / 2))[:, None] * np.ones((1, 720)); full[300:] = False
        a, b = big.sum(0)[full], gg.sum(0)[full]; q = w[full]
        print(f'GPCC 2025 (rain gauges, 1981-2010), half degree cells {full.sum()}: mean {np.average(a, weights=q):.0f} here, {np.average(b, weights=q):.0f} there; correlation of the year {np.corrcoef(a, b)[0, 1]:.3f}, of all months {np.corrcoef(big[:, full].ravel(), gg[:, full].ravel())[0, 1]:.3f}; within 25 % or 50 mm: {np.average(np.abs(a - b) < np.maximum(50, .25 * b), weights=q):.1%}')
        dif = np.where(full, big.sum(0) - gg.sum(0), 0)
        for nm, r in (('Himalaya and Tibet', (26, 38, 75, 105)), ('Andes', (-50, 5, -80, -66)), ('Sahara', (18, 30, -10, 30)), ('Siberia', (55, 72, 70, 140)), ('Greenland', (60, 83, -60, -20)), ('Congo', (-5, 5, 12, 30)), ('Amazon', (-10, 2, -72, -52))):
            sl = np.s_[int((90 - r[1]) * 2):int((90 - r[0]) * 2), int((r[2] + 180) * 2):int((r[3] + 180) * 2)]; f = full[sl]; print(f'   {nm}: {big.sum(0)[sl][f].mean():.0f} here, {gg.sum(0)[sl][f].mean():.0f} there')
    picture('rain', np.concatenate([ramp(np.sqrt(np.clip(q / t, 0, 1)), BLUES) for q, t in ((y, 3500),)], 1)); picture('rain_january_july', grid2(ramp(np.sqrt(np.clip(mm[0] / 500, 0, 1)), BLUES)[:1500], ramp(np.sqrt(np.clip(mm[6] / 500, 0, 1)), BLUES)[:1500]))
@report('green')
def _(z):
    v = z['ndvi'].astype(float); v[v == 255] = np.nan; g = v / 200 - .2; hi = lambda q: np.nanmax(q); lo = lambda q: np.nanmin(q)
    P = [('Sahara (25 N, 0 E), below 0.15 all year', 25, 0, lambda q: hi(q) < .15), ('Amazon (4 S, 63 W), above 0.7 all year', -4, -63, lambda q: lo(q) > .7), ('Punjab (30.8 N, 75.6 E), peaks in February or March and in August or September, low in May', 30.8, 75.6, lambda q: q[1] > .5 and max(q[7], q[8]) > .5 and q[4] < .4),
         ('Greenland ice (72 N, 40 W), no data', 72, -40, lambda q: np.isnan(q).all()), ('Iowa (42.3 N, 94 W), above 0.75 in July, below 0.4 in April', 42.3, -94, lambda q: q[6] > .75 and q[3] < .4), ('Congo (0.5 N, 23 E), above 0.7 all year', .5, 23, lambda q: lo(q) > .7),
         ('Sahel (13.5 N, 5 W), more than twice as green in September as in April', 13.5, -5, lambda q: q[8] > 2 * q[3]), ('Black Forest (48 N, 8.2 E), above 0.75 in June', 48, 8.2, lambda q: q[5] > .75), ('Yakutia (62 N, 128 E), above 0.65 in July', 62, 128, lambda q: q[6] > .65), ('Central Chile (35 S, 72 W), greener in September than in February', -35, -72, lambda q: q[8] > q[1]),
         ('Rub al Khali (20 N, 51 E), below 0.12', 20, 51, lambda q: hi(q) < .12), ('Serengeti (2.3 S, 34.8 E), greener in April than in September', -2.3, 34.8, lambda q: q[3] > q[8])]
    places('green', [(p, 'Jan..Dec ' + ' '.join('--' if np.isnan(x) else f'{x:.2f}' for x in at(g, a, b)), bool(f(at(g, a, b)))) for p, a, b, f in P])
    any_ = ~np.isnan(g).all(0); sea('green, any month', any_); l = own.copy(); l[1500:] = False; print('land cells north of 60 S without data, by month:', [int((l & np.isnan(g[m])).sum()) for m in range(12)])
    if RAW and os.path.exists(RAW + '/viirs.npy'):
        f = np.load(RAW + '/viirs.npy')           # month index, grid; made by second.py
        for m, x in zip((0, 3, 6, 9), f): q = np.isfinite(x) & np.isfinite(g[m]) & own; print(f'NOAA VIIRS NDVI 2019, month {m + 1}, {q.sum()} cells: mean {g[m][q].mean():.3f} here, {x[q].mean():.3f} there, correlation {corr(g[m], x, q):.3f}, middle difference {np.median(np.abs(g[m] - x)[q]):.3f}')
    picture('green_january_july', grid2(ramp(g[0].clip(0, .9) / .9, BROWNGREEN)[:1500], ramp(g[6].clip(0, .9) / .9, BROWNGREEN)[:1500]))
@report('snow')
def _(z):
    v = z['snow'].astype(float); night = v == 254; v[v >= 254] = np.nan; s = v / 250
    P = [('Greenland (72 N, 40 W), full all year', 72, -40, lambda q: np.nanmin(q) > .95), ('Moscow (55.6 N, 37.2 E), above 0.7 in February, 0 in July', 55.6, 37.2, lambda q: q[1] > .7 and q[6] < .02), ('Sahara (25 N, 0 E), none', 25, 0, lambda q: np.nanmax(q) < .01), ('Winnipeg (49.6 N, 97.5 W), above 0.8 in January', 49.6, -97.5, lambda q: q[0] > .8),
         ('Yakutia (62 N, 128 E), above 0.9 in February, 0 in July', 62, 128, lambda q: q[1] > .9 and q[6] < .02), ('London (51.5 N, 0.1 W), below 0.1 in January', 51.5, -.1, lambda q: q[0] < .1), ('Chamonix (45.9 N, 6.9 E), above 0.7 in February', 45.9, 6.9, lambda q: q[1] > .7), ('Amazon (4 S, 63 W), none', -4, -63, lambda q: np.nanmax(q) < .01),
         ('Hokkaido (43.5 N, 142.5 E), above 0.8 in February', 43.5, 142.5, lambda q: q[1] > .8), ('Queen Maud Land (75 S, 0 E), full in January', -75, 0, lambda q: q[0] > .95), ('Svalbard (78.5 N, 16 E), above 0.8 in April', 78.5, 16, lambda q: q[3] > .8), ('Central Tibet (32 N, 88 E), below 0.4 in January', 32, 88, lambda q: q[0] < .4)]
    places('snow', [(p, 'Jan..Dec ' + ' '.join('--' if np.isnan(x) else f'{x:.2f}' for x in at(s, a, b)), bool(f(at(s, a, b)))) for p, a, b, f in P])
    sea('snow, any month', ~np.isnan(s).all(0)); print('polar night, land cells by month:', [int((night[m] & own).sum()) for m in range(12)]); n = slice(0, 900)
    print('northern hemisphere snow, million km2, Jan..Dec (seen cells of the project\'s land; Rutgers long-term about 47 in January, 3 in August with Greenland):', [round(float(np.nansum((s[m] * AREA * own)[n])) / 1e6, 1) for m in range(12)])
    if RAW and os.path.exists(RAW + '/modis_snow.npy'):
        f = np.load(RAW + '/modis_snow.npy')      # made by second.py
        for m, x in zip((1, 3, 10), f): q = np.isfinite(x) & np.isfinite(s[m]) & own; q[900:] = False; print(f'NASA MODIS snow (MOD10A1, 16 days of 2015-2018, 13 tiles), month {m + 1}, {q.sum()} cells: mean {s[m][q].mean():.3f} here, {x[q].mean():.3f} there, correlation {corr(s[m], x, q):.3f}')
    if RAW and os.path.exists(RAW + '/snow/cci.npy'):
        c = np.load(RAW + '/snow/cci.npy', mmap_mode='r')      # made by snow.py
        for m in (0, 3, 6, 10): x = np.array(c[m]); q = np.isfinite(x) & np.isfinite(s[m]) & own; q[900:] = False; print(f'ESA Snow CCI, northern half, month {m + 1}, {q.sum()} cells: mean {s[m][q].mean():.3f} here, {x[q].mean():.3f} there, correlation {corr(s[m], x, q):.3f}')
    W2 = [(196, 170, 130), (225, 225, 230), (120, 160, 220), (250, 250, 255)]; a, b = (ramp(s[m], W2, (90, 110, 140)) for m in (1, 6)); picture('snow_february_july', grid2(a[:1500], b[:1500]))
@report('soil')
def _(z):
    q = {k: np.where(z[k] == 255, np.nan, z[k].astype(float)) for k in ('carbon', 'clay', 'sand', 'ph', 'stones', 'hematite_clay', 'goethite_clay', 'hematite_silt')}
    q['carbon'] = (q['carbon'] / 10) ** 2; q['ph'] /= 25
    for k in ('clay', 'sand', 'stones'): q[k] /= 2
    q['hematite_clay'] /= 20; q['hematite_silt'] /= 20; q['goethite_clay'] /= 5
    names = [str(x) for x in z['wrb_classes']]; w = lambda a, b: names[at(z['wrb'], a, b)] if at(z['wrb'], a, b) < 255 else 'no data'
    say = lambda a, b: f'{w(a, b)} ({at(z["wrb_share"], a, b) / 250:.0%}), carbon {at(q["carbon"], a, b):.0f} g/kg, clay {at(q["clay"], a, b):.0f} %, sand {at(q["sand"], a, b):.0f} %, pH {at(q["ph"], a, b):.1f}, stones {at(q["stones"], a, b):.0f} %, hematite in clay {at(q["hematite_clay"], a, b):.1f} %, goethite {at(q["goethite_clay"], a, b):.1f} %'
    P = [('Deccan black soil (20 N, 77 E), Vertisol, clay above 40 %', 20, 77, lambda a, b: w(a, b) == 'Vertisols' and at(q['clay'], a, b) > 40), ('Ukraine (49 N, 34 E), Chernozem', 49, 34, lambda a, b: w(a, b) == 'Chernozems'), ('Siberian peat (60 N, 75 E), Histosol, carbon above 100', 60, 75, lambda a, b: w(a, b) == 'Histosols' and at(q['carbon'], a, b) > 100),
         ('Mato Grosso (13 S, 56 W), Ferralsol, pH below 5.8', -13, -56, lambda a, b: w(a, b) == 'Ferralsols' and at(q['ph'], a, b) < 5.8), ('Rub al Khali (20 N, 51 E), Arenosol, sand above 70 %', 20, 51, lambda a, b: w(a, b) == 'Arenosols' and at(q['sand'], a, b) > 70), ('Kalahari (23 S, 21 E), Arenosol', -23, 21, lambda a, b: w(a, b) == 'Arenosols'),
         ('Central Finland (63 N, 26 E), Podzol', 63, 26, lambda a, b: w(a, b) == 'Podzols'), ('Taimyr (73 N, 95 E), Cryosol', 73, 95, lambda a, b: w(a, b) == 'Cryosols'), ('Kansas (38.7 N, 100 W), Kastanozem', 38.7, -100, lambda a, b: w(a, b) == 'Kastanozems'), ('Japan, Kanto (36.7 N, 140 E), Andosol', 36.7, 140, lambda a, b: w(a, b) == 'Andosols'),
         ('Himalaya (30.5 N, 80 E), stones above 20 %', 30.5, 80, lambda a, b: at(q['stones'], a, b) > 20), ('Punjab (30.8 N, 75.6 E), pH above 7.3', 30.8, 75.6, lambda a, b: at(q['ph'], a, b) > 7.3), ('Red heart of Australia (24 S, 133 E), more hematite than in Ukraine', -24, 133, lambda a, b: at(q['hematite_clay'], a, b) > at(q['hematite_clay'], 49, 34))]
    places('soil', [(p, say(a, b), bool(f(a, b))) for p, a, b, f in P])
    for k in ('carbon', 'wrb', 'hematite_clay'): sea('soil, ' + k, z[k] < 255)
    c = load('cover')
    if c is not None:
        s = c['share']; miss = own & (z['clay'] == 255) & (s[0] < 255); miss[1500:] = False; print('land north of 60 S without soil values: mean cover there', {str(n): round(float(s[i][miss].mean() / 250), 2) for i, n in enumerate(c['classes'])}, miss.sum(), 'cells')
    m = own & (z['wrb'] < 255); t = np.bincount(z['wrb'][m], AREA[m], 30); print('WRB, share of land:', {names[i]: f'{t[i] / t.sum():.1%}' for i in np.argsort(-t)[:12]})
    picture('soil_carbon_clay', grid2(ramp(np.sqrt(q['carbon'] / 400).clip(0, 1), HEAT)[:1500], ramp((q['clay'] / 60).clip(0, 1), HEAT)[:1500])); picture('soil_hematite_goethite', grid2(ramp((q['hematite_clay'] / 5).clip(0, 1), HEAT)[:1500], ramp((q['goethite_clay'] / 25).clip(0, 1), HEAT)[:1500]))
    rng = np.random.default_rng(4); C = rng.integers(60, 240, (256, 3)); C[255] = (214, 226, 236); picture('soil_wrb', C[z['wrb']][:1500])
@report('rock')
def _(z):
    s = np.where(z['share'] == 255, np.nan, z['share'] / 250.); n = [str(x) for x in z['classes']]
    P = [('Deccan (18.5 N, 75.5 E)', ('basic_volcanic',), 18.5, 75.5), ('Iceland (65 N, 15.5 W)', ('basic_volcanic',), 65, -15.5), ('Columbia Plateau (46.5 N, 119.5 W)', ('basic_volcanic', 'unconsolidated'), 46.5, -119.5), ('Finland (62.5 N, 25 E)', ('acid_plutonic', 'metamorphic'), 62.5, 25), ('Guangxi karst (24.9 N, 110.4 E)', ('carbonate', 'mixed_sedimentary'), 24.9, 110.4),
         ('Ganges plain (26.5 N, 82 E)', ('unconsolidated',), 26.5, 82), ('Sierra Nevada (37.3 N, 118.9 W)', ('acid_plutonic', 'intermediate_plutonic'), 37.3, -118.9), ('Drakensberg (29.4 S, 29.2 E)', ('basic_volcanic',), -29.4, 29.2), ('Nullarbor (30.8 S, 128 E)', ('carbonate',), -30.8, 128), ('Rub al Khali (20 N, 51 E)', ('unconsolidated',), 20, 51),
         ('Colorado Plateau (37.5 N, 110.3 W)', ('siliciclastic',), 37.5, -110.3), ('Paris basin (49.2 N, 4.2 E)', ('carbonate', 'mixed_sedimentary'), 49.2, 4.2), ('Yucatan (20.5 N, 89 W)', ('carbonate',), 20.5, -89)]
    T = []
    for p, c, la, lo in P: v = np.nan_to_num(at(s, la, lo)); T.append((p, ', '.join(f'{n[i]} {v[i]:.0%}' for i in np.argsort(-v)[:3]), n[int(v.argmax())] in c))
    places('rock', T); sea('rock', z['rock'] < 255); m = own & (z['rock'] < 255); t = [float((np.nan_to_num(s[i]) * AREA)[m].sum()) for i in range(len(n))]; print('share of land:', {n[i]: f'{t[i] / sum(t):.1%}' for i in np.argsort(t)[::-1]})
    if RAW and os.path.exists(RAW + '/macrostrat.json'): macrostrat(s, n, json.load(open(RAW + '/macrostrat.json')))
    C = dict(unconsolidated=(250, 240, 170), siliciclastic=(230, 190, 120), mixed_sedimentary=(190, 200, 140), carbonate=(110, 180, 220), evaporite=(255, 160, 220), acid_plutonic=(220, 80, 80), intermediate_plutonic=(190, 60, 100), basic_plutonic=(130, 30, 80), acid_volcanic=(255, 170, 90), intermediate_volcanic=(200, 110, 60), basic_volcanic=(90, 60, 110), pyroclastic=(160, 130, 110), metamorphic=(140, 160, 150), ice=(245, 248, 255), water=(60, 110, 190))
    o = np.full((H, W, 3), (214, 226, 236)); 
    for i, k in enumerate(n): o[z['rock'] == i] = C.get(k, (120, 120, 120))
    picture('rock', o[:1500])
@report('forest')
def _(z):
    s = np.where(z['canopy'] == 255, np.nan, z['canopy'] / 250.); n = [str(x) for x in z['kinds']]
    P = [('Amazon (4 S, 63 W)', 'evergreen_broad', -4, -63), ('Congo (0.5 N, 23 E)', 'evergreen_broad', .5, 23), ('Borneo (1 N, 114.5 E)', 'evergreen_broad', 1, 114.5), ('Yakutia, larch (62 N, 128 E)', 'deciduous_needle', 62, 128), ('Finland (63 N, 26 E)', 'evergreen_needle', 63, 26), ('British Columbia (54 N, 123 W)', 'evergreen_needle', 54, -123),
         ('West Virginia (38.5 N, 80.5 W)', 'deciduous_broad', 38.5, -80.5), ('Hesse beech (50.9 N, 9.3 E)', 'deciduous_broad', 50.9, 9.3), ('Miombo, Zambia (12.5 S, 26 E)', 'deciduous_broad', -12.5, 26), ('Tasmania (42.5 S, 146.3 E)', 'evergreen_broad', -42.5, 146.3), ('Landes pine (44.2 N, 0.8 W)', 'evergreen_needle', 44.2, -.8), ('Oregon Cascades (44.2 N, 122.3 W)', 'evergreen_needle', 44.2, -122.3)]
    T = []
    for p, c, la, lo in P: v = np.nan_to_num(at(s, la, lo)); T.append((p, ', '.join(f'{n[i]} {v[i]:.0%}' for i in np.argsort(-v)[:3]), n[int(v.argmax())] == c))
    places('forest', T); sea('forest', z['canopy'][0] < 255); print('canopy, million km2:', {n[i]: round(float(np.nansum(s[i] * AREA)) / 1e6, 2) for i in range(6)})
    c = load('cover')
    if c is not None:
        a, t = np.nansum(s, 0), c['share'][0] / 250.; m = own & (c['share'][0] < 255) & (z['canopy'][0] < 255); print(f'canopy here against tree share of cover.npz (another satellite, 2021): mean {a[m].mean():.3f} and {t[m].mean():.3f}, correlation {corr(a, t, m):.3f}')
    C = np.array([(20, 90, 110), (0, 110, 20), (190, 130, 30), (130, 190, 60), (60, 140, 90), (150, 150, 150)], float); f = np.nan_to_num(s); o = np.einsum('khw,kc->hwc', f, C) + (1 - f.sum(0))[..., None] * 243; o[np.isnan(s[0])] = (214, 226, 236); picture('forest', o[:1500])
@report('salt_sand')
def _(z):
    s = np.where(z['share'] == 255, np.nan, z['share'] / 250.); n = [str(x) for x in z['classes']]; k = {x: i for i, x in enumerate(n)}; sand = s[k['dunes']] + s[k['aeolian_other']]
    P = [('Rub al Khali (20 N, 51 E), wind-blown sand', sand, 20, 51, .5), ('Namib sand sea (24.8 S, 15.3 E), wind-blown sand', sand, -24.8, 15.3, .5), ('Grand Erg Oriental (30.5 N, 7.5 E), wind-blown sand', sand, 30.5, 7.5, .5), ('Taklamakan (38.5 N, 82.5 E), wind-blown sand', sand, 38.5, 82.5, .5), ('Simpson Desert (24.5 S, 137 E), wind-blown sand', sand, -24.5, 137, .5),
         ('Loess Plateau (36.8 N, 109 E), loess', s[k['loess']], 36.8, 109, .5), ('Salar de Uyuni (20.2 S, 67.6 W), salt', s[k['salt']], -20.2, -67.6, .5), ('Great Salt Lake Desert (40.7 N, 113.7 W), salt or playa', s[k['salt']] + s[k['playa']], 40.7, -113.7, .5), ('Dasht-e Kavir (34.7 N, 54.8 E), salt or playa', s[k['salt']] + s[k['playa']], 34.7, 54.8, .5), ('Vasyugan bog (57 N, 78 E), peat', s[k['peat']], 57, 78, .5),
         ('Ganges plain (26.5 N, 82 E), river ground', s[k['alluvial']], 26.5, 82, .5), ('Amazon (4 S, 63 W), no dunes', 1 - sand, -4, -63, .9)]
    places('salt_sand', [(p, ', '.join(f'{n[i]} {at(s, a, b)[i]:.0%}' for i in np.argsort(-at(s, a, b))[:3]) + f'; mapped {at(z["mapped"], a, b) / 250:.0%}', bool(at(q, a, b) >= t)) for p, q, a, b, t in P])
    print('million km2:', {x: round(float(np.nansum(s[i] * AREA)) / 1e6, 2) for x, i in k.items()}); c = load('cover')
    if c is not None: b = c['share'][5] / 250.; print('bare share in cover.npz: on dunes', round(float(b[(s[0] > .8) & (c['share'][5] < 255)].mean()), 2), 'on salt', round(float(b[(s[k["salt"]] > .8) & (c['share'][5] < 255)].mean()), 2))
    C = np.array([(240, 180, 60), (250, 215, 130), (200, 170, 90), (230, 60, 180), (250, 140, 220), (90, 60, 40), (130, 190, 230), (170, 180, 200), (70, 150, 170), (120, 60, 60)], float); f = np.nan_to_num(s); o = np.einsum('khw,kc->hwc', f, C) + (1 - f.sum(0)).clip(0)[..., None] * 243; o[np.isnan(s[0])] = (214, 226, 236); picture('salt_sand', o[:1500])
