"""The truth to test grown towns against: data/facts/density.json, what stands on 500 x 500 m at 300 places drawn by population and at 12 named districts, and what follows from it.
usage: python pipeline/density_facts.py RAW data/facts/density.json     (RAW as in world_stats.py: its raw_pop.npy and raw_s.npy are read; needs numpy, rasterio, pyproj, shapely 2, duckdb and node)
Buildings: Overture Maps (ODbL; from OpenStreetMap, Google Open Buildings, Microsoft, and Shi et al. 2023 for East Asia). People, volumes, age: GHSL 100 m, European Commission JRC, CC BY 4.0. Income: World Bank, CC BY 4.0."""
import sys, os, re, json, math, time, subprocess, urllib.request, urllib.parse, numpy as np
from concurrent.futures import ThreadPoolExecutor
RAW, OUT = sys.argv[1:3]; SEED = 20261228; N = 300; HALF = 250; STOREY = 3.; LEAST = 10; TOUCH = .5; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DISTRICTS = [('Paris Sentier', 48.8665, 2.348), ('Drancy', 48.925, 2.455), ('Delhi Karol Bagh', 28.652, 77.19), ('Mumbai Dharavi', 19.043, 72.855), ('Manhattan Midtown', 40.755, -73.98), ('Chicago', 41.90, -87.75), ('Tokyo Shinjuku', 35.694, 139.703), ('Lagos Mushin', 6.53, 3.35), ('Berlin Mitte', 52.53, 13.40), ('Sao Paulo centre', -23.547, -46.64), ('Phoenix', 33.50, -112.2), ('Barcelona Eixample', 41.39, 2.163)]
JRC = 'https://jrc-ghsl.s3.eu-central-1.amazonaws.com/'; G100 = {k: f'{p}/54009/100m/{y}/{n}_54009_100_V1_0.tif' for k, p, y, n in (('pop', 'ghs-pop/r2023a', 2020, 'GHS_POP_E2020_GLOBE_R2023A'), ('s', 'ghs-built-s/r2023a', 2020, 'GHS_BUILT_S_E2020_GLOBE_R2023A'), ('v', 'ghs-built-v/r2023a', 2020, 'GHS_BUILT_V_E2020_GLOBE_R2023A'),
    ('vn', 'ghs-built-v-nres/r2023a', 2020, 'GHS_BUILT_V_NRES_E2020_GLOBE_R2023A'), ('land', 'ghs-land/r2022a', 2018, 'GHS_LAND_E2018_GLOBE_R2022A'), ('age', 'ghs-age/r2025a', 1980102020, 'GHS_AGE_1980102020_GLOBE_R2025A'))}
OVER = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'; web = lambda u: urllib.request.urlopen(u, timeout=60).read().decode()
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='1'); t0 = time.time(); say = lambda *a: print(f'[{time.time() - t0:.0f} s]', *a, flush=True)

def draw():
    """300 points: 1 km cells with a tenth or more under roofs, in the order of a space-filling curve, one from every 300th part of their people; in it a 100 m cell, again by its people"""
    from pyproj import Transformer
    import rasterio; from rasterio.windows import Window
    p, s = (np.load(f'{RAW}/raw_{k}.npy', mmap_mode='r') for k in ('pop', 's')); I, P = [], []
    for y in range(0, 18000, 1000): a, b = np.asarray(p[y:y + 1000]), np.asarray(s[y:y + 1000]); r, c = np.nonzero((b >= 1e5) & (a > 0)); I.append(np.stack([r + y, c], 1)); P.append(a[r, c])
    I, P = np.concatenate(I), np.concatenate(P).astype(float); say(f'{len(P)} built-up cells with {P.sum() / 1e9:.2f} billion people')
    def sp(v): v = v.astype(np.uint32); v = (v | v << 8) & 0x00ff00ff; v = (v | v << 4) & 0x0f0f0f0f; v = (v | v << 2) & 0x33333333; return (v | v << 1) & 0x55555555
    o = np.argsort((sp(I[:, 0]) << 1) | sp(I[:, 1])); c = np.cumsum(P[o]); pick = I[o][np.searchsorted(c, (np.arange(N) + np.random.default_rng(SEED).random(N)) / N * c[-1])]; R = np.random.default_rng(SEED + 1).random(N)
    to, back = Transformer.from_crs('EPSG:4326', 'ESRI:54009', always_xy=True), Transformer.from_crs('ESRI:54009', 'EPSG:4326', always_xy=True); X0, Y0, K = -18041000., 9000000., 24
    def win(f, r, c, n):
        with rasterio.open('/vsicurl/' + JRC + G100[f]) as d: a = d.read(1, window=Window(c, r, n, n), boundless=True, fill_value=0).astype(float); return np.where((a == d.nodata) | (a < 0), 0, a)
    def one(i):
        if i < N:
            r0, c0 = pick[i] * 10; q = win('pop', r0, c0, 10).ravel(); q = q if q.sum() else np.ones(100); k = int(np.searchsorted(np.cumsum(q), R[i] * q.sum())); lon, lat = back.transform(X0 + (c0 + k % 10 + .5) * 100, Y0 - (r0 + k // 10 + .5) * 100); name = None; lat, lon = round(lat, 5), round(lon, 5)
        else: name, lat, lon = DISTRICTS[i - N]
        x, y = to.transform(lon, lat); r, c = int((Y0 - y) / 100) - K // 2, int((x - X0) / 100) - K // 2; w = {f: win(f, r, c, K) for f in G100}
        # the square, as 100 x 100 points; the grid of the source is an equal-area one and leans
        m = np.arange(-HALF + 2.5, HALF, 5); E, F = np.meshgrid(m, m); a, b = metres(lat); x, y = to.transform(lon + E.ravel() / a, lat + F.ravel() / b); at = ((Y0 - y) / 100).astype(int) - r, ((x - X0) / 100).astype(int) - c; g = {f: w[f][at] for f in G100}; sm = {f: g[f].sum() * 25 / 1e4 for f in ('pop', 's', 'v', 'vn', 'land')}; old = np.bincount(g['age'].astype(int), g['s'], 256)[1:6]
        return dict(name=name, lat=lat, lon=lon, ghsl=sm, decade=1970 + 10 * int((np.cumsum(old) < old.sum() / 2).sum()) if old.sum() else None, old=round(float(old[0] / old.sum()), 3) if old.sum() else None)
    with ThreadPoolExecutor(12) as e: return list(e.map(one, range(N + len(DISTRICTS))))
def metres(lat): f = math.radians(lat); return 111412.84 * math.cos(f) - 93.5 * math.cos(3 * f), 111132.92 - 559.82 * math.cos(2 * f) + 1.175 * math.cos(4 * f)     # of a degree of longitude and of latitude (WGS 84)

def buildings(L):
    import duckdb, shapely
    rel = sorted(re.findall(r'<Prefix>release/([^/<]+)/', web(OVER + '?list-type=2&prefix=release/&delimiter=/')))[-1]; keys, tok = [], ''
    while True:
        x = web(OVER + '?list-type=2&prefix=' + urllib.parse.quote(f'release/{rel}/theme=buildings/type=building/') + (f'&continuation-token={urllib.parse.quote(tok)}' if tok else '')); keys += re.findall('<Key>([^<]+parquet)<', x); m = re.search('<NextContinuationToken>([^<]+)', x)
        if not m: break
        tok = m[1]
    db = duckdb.connect(); db.execute("install httpfs; load httpfs; set enable_progress_bar=false; set memory_limit='2GB'; set threads=32"); say('Overture', rel, len(keys), 'files')
    db.execute("""create table rg as select file_name f, row_group_id, min(case when path_in_schema='bbox, xmin' then stats_min end)::double x0, max(case when path_in_schema='bbox, xmax' then stats_max end)::double x1, min(case when path_in_schema='bbox, ymin' then stats_min end)::double y0, max(case when path_in_schema='bbox, ymax' then stats_max end)::double y1 from parquet_metadata(?) group by 1, 2""", [[OVER + urllib.parse.quote(k) for k in keys]]); say('contents of all files read')
    def one(q):
        c = db.cursor(); la, lo = q['lat'], q['lon']; ax, ay = metres(la); dx, dy = (HALF + 80) / ax, (HALF + 80) / ay; f = [r[0] for r in c.execute('select distinct f from rg where x1>=? and x0<=? and y1>=? and y0<=?', [lo - dx, lo + dx, la - dy, la + dy]).fetchall()]
        for go in range(4):
            try: rows = c.execute('select ST_AsWKB(geometry)::blob, height, num_floors, sources from read_parquet(?) where bbox.xmin<=? and bbox.xmax>=? and bbox.ymin<=? and bbox.ymax>=? and not coalesce(is_underground, false)', [f, lo + dx, lo - dx, la + dy, la - dy]).fetchall() if f else []; break
            except duckdb.Error as e: say('again', q['lat'], str(e)[:80]); time.sleep(2 ** go)
        else: raise Error('no answer')
        g = shapely.from_wkb([r[0] for r in rows]); g = shapely.make_valid(shapely.transform(g, lambda p: (p - [lo, la]) * [ax, ay])) if rows else np.array([], object); a = shapely.area(g); box = shapely.box(-HALF, -HALF, HALF, HALF); ok = a >= LEAST; g, a, rows = g[ok], a[ok], [r for r, k in zip(rows, ok) if k]
        if not len(g): return dict(n=0)
        c = shapely.centroid(g); X, Y = shapely.get_x(c), shapely.get_y(c); mine = (abs(X) < HALF) & (abs(Y) < HALF); tree = shapely.STRtree(g); i, j = tree.query(g, 'dwithin', TOUCH); t = np.zeros(len(g), bool); t[i[i != j]] = True; inside = shapely.area(shapely.intersection(g, box)); roof = shapely.area(shapely.intersection(shapely.union_all(g), box)) / (4 * HALF ** 2)
        # a height counts as known if a mapper or a survey gave it (metres or storeys), not if a program guessed it from a picture
        guess = [bool(r[1]) and 'Microsoft' in next((s['dataset'] for s in r[3] if s['property'] and 'height' in s['property']), r[3][0]['dataset']) for r in rows]; m = [0 if g else r[1] or 0 for r, g in zip(rows, guess)]
        fl = np.array([r[2] or h / STOREY for r, h in zip(rows, m)], float); fl = np.where(fl > 0, np.maximum(fl, 1), 0); hm = np.array([h or (r[2] or 0) * STOREY for r, h in zip(rows, m)], float); kn = fl > 0; w = inside; src = {}
        for r, own in zip(rows, mine):
            if own: d = r[3][0]['dataset']; d = 'East Asian buildings (Shi et al. 2023)' if 'zenodo.8174931' in d else d; src[d] = src.get(d, 0) + 1
        return dict(n=int(mine.sum()), roof=roof, med=float(np.median(a[mine])) if mine.any() else None, p90=float(np.percentile(a[mine], 90)) if mine.any() else None, guessed=int(sum(g and own for g, own in zip(guess, mine))), touch=float(t[mine].mean()) if mine.any() else None, known=float(w[kn].sum() / max(w.sum(), 1e-9)), height=float((w * hm)[kn].sum() / max(w[kn].sum(), 1e-9)) if kn.any() else None, floors=float((w * fl)[kn].sum() / max(w[kn].sum(), 1e-9)) if kn.any() else None, src=src)
    with ThreadPoolExecutor(6) as e: return rel, list(e.map(one, L))

def income(L):
    js = "import{Places}from'%s/web/src/places.js';import{readFileSync}from'node:fs';const p=await Places.open(new Uint8Array(readFileSync('%s/web/assets/places.bin')));const o=[];for(const[a,b]of JSON.parse(process.argv[1])){let r=[];for(const k of[3,12,40])if(!r.length)r=await p.near(a,b,k);o.push(r[0]?.country??null)}console.log(JSON.stringify(o))" % (ROOT, ROOT)
    c = json.loads(subprocess.run(['node', '--input-type=module', '-e', js, json.dumps([[q['lat'], q['lon']] for q in L])], check=True, capture_output=True, text=True).stdout); w = json.loads(web('https://api.worldbank.org/v2/country/all/indicator/NY.GDP.PCAP.PP.CD?format=json&per_page=400&mrnev=1'))[1]; return c, {r['countryiso3code']: (round(r['value']), r['date']) for r in w if r['value']}

def record(q, b, cc, gdp):
    r = lambda v, n: None if v is None else round(v, n) if n else int(round(v)); A = (2 * HALF) ** 2; g = q['ghsl']; land = max(min(g['land'] / A, 1), g['s'] / A, .02); hg = g['v'] / g['s'] if g['s'] else None; gf = max(hg / STOREY, 1) if hg else None; roof = b.get('roof', 0) / land; rg = g['s'] / A / land; known = b.get('known', 0)
    if known >= .5: h, hf, far, ff = b['height'], 'Overture', roof * b['floors'], 'Overture roofs and heights'
    elif hg and roof >= rg / 2: h, hf, far, ff = hg, 'GHSL', roof * gf, 'Overture roofs, GHSL height'
    else: h, hf, far, ff = hg, 'GHSL', rg * gf if hg else None, 'GHSL'
    D = g['pop'] / (A * land) * 1e6; return dict(name=q['name'], lat=q['lat'], lon=q['lon'], country=cc, land=r(land, 2), buildings_km2=r(b['n'] / (A * land) * 1e6, 0), roofs=r(roof, 3), roofs_ghsl=r(rg, 3), footprint_median_m2=r(b.get('med'), 0), footprint_p90_m2=r(b.get('p90'), 0), attached=r(b.get('touch'), 3),
        height_m=r(h, 1), height_from=hf, height_known=r(known, 2), height_overture_m=r(b.get('height'), 1), height_ghsl_m=r(hg, 1), floor_area_ratio=r(far, 2), floor_area_from=ff, floor_area_ratio_ghsl=r(rg * gf, 2) if gf else None, people_km2=r(D, 0), people_per_m2_floor=r(D / 1e6 / far, 4) if far else None,
        work=r(g['vn'] / g['v'], 2) if g['v'] else None, decade=q['decade'], before_1980=q['old'], income=gdp.get({'PSX': 'PSE'}.get(cc, cc), (None,))[0], heights_guessed=b.get('guessed', 0), sources=b.get('src', {}))

def fit(R):
    """straight lines in ln(people per km2), ln(income) and the share built before 1980. Errors: ten rounds, each place judged by a fit that has not seen it"""
    col = lambda k: np.array([q[k] if q[k] is not None else np.nan for q in R], float); D, I, O = np.log(np.maximum(col('people_km2'), 1)), np.log(col('income')), col('before_1980'); out = {}; X = np.stack([np.ones(len(R)), D - math.log(5000), I - math.log(15000), O], 1); names = ['const', 'ln(people_km2/5000)', 'ln(income/15000)', 'before_1980']; rng = np.random.default_rng(SEED)
    osm = np.array([sum(v for k, v in q['sources'].items() if not re.match('Google|Microsoft|East Asian', k)) / max(1, sum(q['sources'].values())) for q in R]); full = col('roofs') >= col('roofs_ghsl') / 2
    def lin(A, y): return np.linalg.lstsq(A, y, rcond=None)[0]
    def logit(A, y):
        w = np.zeros(A.shape[1]); 
        for _ in range(50): p = 1 / (1 + np.exp(-A @ w)); w = w + np.linalg.solve((A * (p * (1 - p))[:, None]).T @ A + 1e-6 * np.eye(len(w)), A.T @ (y - p))
        return w
    def judge(y, ok, solve, back, err):
        j = np.nonzero(ok)[0]; f = np.empty(len(j), int); f[rng.permutation(len(j))] = np.arange(len(j)) % 10; res = {}
        for tag, c in (('nothing', [0]), ('people', [0, 1]), ('people and income', [0, 1, 2]), ('people, income and age', [0, 1, 2, 3])):
            A = X[j][:, c]; e = np.empty(len(j)); u = np.empty(len(j))
            for k in range(10): w = solve(A[f != k], y[j][f != k]); u[f == k] = back(A[f == k] @ w)
            w = solve(A, y[j]); z = back(X[j][:, c] @ w); res[tag] = dict(places=len(j), rule={names[i]: round(float(v), 3) for i, v in zip(c, w)}, **err(y[j], u), in_fit=err(y[j], z))
        return res
    F = col('floor_area_ratio') * 1e6 / np.maximum(col('people_km2'), 1); known = np.isfinite(F) & (F > 0) & (col('people_km2') >= 100) & np.isfinite(X).all(1); off = lambda y, u: dict(median_factor=round(float(np.exp(np.median(abs(y - u)))), 2), factor_68=round(float(np.exp(np.percentile(abs(y - u), 68))), 2), r2=round(1 - float(((y - u) ** 2).sum() / ((y - y.mean()) ** 2).sum()), 2)); pts = lambda y, u: dict(mean_error=round(float(abs(y - u).mean()), 3), r2=round(1 - float(((y - u) ** 2).sum() / ((y - y.mean()) ** 2).sum()), 2))
    y = np.log(np.maximum(F, 1e-3)); same = lambda v: v; out['floor_m2_per_person'] = judge(y, known & full, lin, same, off); out['floor_m2_per_person_measured_heights'] = judge(y, known & full & (col('height_known') >= .5), lin, same, off)
    t = np.nan_to_num(col('attached')); s = lambda v: 1 / (1 + np.exp(-v)); ok = np.isfinite(X).all(1) & np.isfinite(col('attached')) & full; out['attached'] = judge(t, ok, logit, s, pts); out['attached_drawn_by_people'] = judge(t, ok & (osm >= .7), logit, s, pts)
    la, lo = np.radians(col('lat')), np.radians(col('lon')); P = np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], 1); j = np.nonzero(ok & (osm >= .7))[0]; near = P[j] @ P[j].T; np.fill_diagonal(near, -9); u = t[j][np.argsort(-near, 1)[:, :5]].mean(1)
    out['attached_drawn_by_people']['the five nearest other places'] = dict(places=len(j), **pts(t[j], u)); return out

if __name__ == '__main__':
    L = draw(); say('places drawn'); rel, B = buildings(L); say('buildings measured'); C, gdp = income(L); R = [record(*a, gdp) for a in zip(L, B, C)]; F = fit(R[:N])
    note = dict(square_m=2 * HALF, seed=SEED, overture=rel, storey_m=STOREY, least_footprint_m2=LEAST, touch_m=TOUCH, made_by='pipeline/density_facts.py, explained in docs/cloud/world-stats.md')
    with open(OUT, 'w') as f: f.write('{"about": ' + json.dumps(note) + ',\n"fits": ' + json.dumps(F, indent=1) + ',\n"districts": [\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in R[N:]) + '\n],\n"places": [\n' + ',\n'.join(json.dumps({k: v for k, v in r.items() if k != 'name'}, ensure_ascii=False) for r in R[:N]) + '\n]}\n')
    say('done'); print(json.dumps(F, indent=1))
