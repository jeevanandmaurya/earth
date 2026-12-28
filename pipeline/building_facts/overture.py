"""Measures real buildings: Overture Maps buildings (ODbL 1.0) in squares of about 11 km all over the world.
python3 overture.py fetch FOLDER   downloads the squares (FOLDER/files.txt: keys of the release, FOLDER/meta.db: boxes of the row groups, made by overture.py index)
python3 overture.py measure FOLDER writes FOLDER/measured.json: per class width, depth, storeys, height, roof forms, courts, walls shared with a neighbour"""
import sys, os, json, collections, math, duckdb, numpy as np
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
REL = 'release/2026-12-16.0/theme=buildings/type=building/'; HOST = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
for k in ('AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'): os.environ.pop(k, None)
PLACES = '''paris FRA 48.86 2.34|lyon_edge FRA 45.70 4.95|bretagne FRA 48.2 -3.0|london GBR 51.52 -0.12|leeds GBR 53.80 -1.55|cotswolds GBR 51.8 -1.9|dublin IRL 53.35 -6.27|amsterdam NLD 52.37 4.90|utrecht_land NLD 52.05 5.3|brussels BEL 50.85 4.35|berlin DEU 52.52 13.42|munich_edge DEU 48.05 11.6|sachsen DEU 51.0 13.2|vienna AUT 48.20 16.37|tirol AUT 47.27 11.4|zurich CHE 47.38 8.54|copenhagen DNK 55.69 12.56|stockholm SWE 59.32 18.06|dalarna SWE 60.6 15.1|oslo NOR 59.92 10.75|helsinki FIN 60.18 24.94|tallinn EST 59.43 24.75|riga LVA 56.95 24.12|warsaw POL 52.23 21.01|mazowsze POL 52.3 20.3|prague CZE 50.08 14.43|budapest HUN 47.50 19.06|bucharest ROU 44.43 26.10|transylvania ROU 45.8 24.2|sofia BGR 42.69 23.33|athens GRC 37.98 23.73|rome ITA 41.90 12.49|toscana ITA 43.4 11.3|napoli ITA 40.85 14.27|madrid ESP 40.42 -3.70|barcelona ESP 41.39 2.16|andalucia ESP 37.4 -5.2|lisbon PRT 38.73 -9.14|zagreb HRV 45.81 15.98|belgrade SRB 44.81 20.46|kyiv UKR 50.45 30.52|moscow RUS 55.75 37.62|tver RUS 56.85 35.9|novosibirsk RUS 55.03 82.92|minsk BLR 53.90 27.56|istanbul TUR 41.01 28.97|konya TUR 37.87 32.49|tbilisi GEO 41.71 44.79|tashkent UZB 41.31 69.28|almaty KAZ 43.24 76.92|tehran IRN 35.70 51.40|baghdad IRQ 33.32 44.40|amman JOR 31.95 35.92|riyadh SAU 24.70 46.70|dubai ARE 25.20 55.30|telaviv ISR 32.08 34.79|cairo EGY 30.05 31.24|nile_delta EGY 30.9 31.1|casablanca MAR 33.57 -7.60|marrakech MAR 31.63 -7.99|algiers DZA 36.75 3.06|tunis TUN 36.80 10.18|dakar SEN 14.72 -17.46|bamako MLI 12.64 -8.0|kano NGA 12.0 8.52|lagos NGA 6.52 3.37|accra GHA 5.58 -0.2|abidjan CIV 5.34 -4.02|kinshasa COD -4.35 15.30|nairobi KEN -1.29 36.83|kisumu_land KEN 0.1 34.6|kampala UGA 0.32 32.58|daressalaam TZA -6.80 39.25|addis ETH 9.02 38.75|lusaka ZMB -15.42 28.29|harare ZWE -17.83 31.05|johannesburg ZAF -26.20 28.04|capetown_flats ZAF -34.0 18.6|antananarivo MDG -18.91 47.53|delhi IND 28.65 77.22|mumbai IND 19.06 72.87|bengaluru IND 12.97 77.59|up_villages IND 26.8 81.2|kerala IND 10.0 76.35|dhaka BGD 23.75 90.40|karachi PAK 24.90 67.05|lahore PAK 31.55 74.34|kathmandu NPL 27.71 85.32|colombo LKA 6.92 79.88|yangon MMR 16.83 96.16|bangkok THA 13.75 100.53|hanoi VNM 21.03 105.84|saigon VNM 10.78 106.68|phnompenh KHM 11.56 104.92|jakarta IDN -6.20 106.83|java_village IDN -7.6 110.6|kualalumpur MYS 3.13 101.68|singapore SGP 1.34 103.83|manila PHL 14.58 121.02|shanghai CHN 31.23 121.47|beijing CHN 39.92 116.40|guangzhou CHN 23.12 113.30|henan_villages CHN 34.0 114.3|hongkong HKG 22.32 114.17|taipei TWN 25.04 121.54|seoul KOR 37.55 126.99|tokyo JPN 35.69 139.72|osaka JPN 34.68 135.52|niigata_land JPN 37.8 138.9|ulaanbaatar MNG 47.92 106.90|newyork USA 40.73 -73.96|chicago USA 41.88 -87.66|losangeles USA 34.05 -118.28|phoenix USA 33.45 -112.05|houston USA 29.75 -95.40|boston USA 42.36 -71.08|iowa USA 41.9 -93.6|atlanta_edge USA 33.95 -84.2|toronto CAN 43.67 -79.39|vancouver CAN 49.25 -123.1|mexicocity MEX 19.42 -99.14|oaxaca MEX 17.06 -96.72|guatemala GTM 14.62 -90.52|havana CUB 23.12 -82.38|santodomingo DOM 18.48 -69.92|bogota COL 4.65 -74.09|medellin COL 6.25 -75.57|quito ECU -0.18 -78.48|lima PER -12.06 -77.03|cusco PER -13.53 -71.96|lapaz BOL -16.50 -68.15|saopaulo BRA -23.55 -46.63|rio BRA -22.90 -43.25|recife BRA -8.06 -34.91|minas BRA -20.4 -44.3|santiago CHL -33.45 -70.66|buenosaires ARG -34.61 -58.42|cordoba ARG -31.42 -64.19|montevideo URY -34.90 -56.17|sydney AUS -33.87 151.15|melbourne AUS -37.81 144.97|perth AUS -31.95 115.87|auckland NZL -36.87 174.77|portmoresby PNG -9.45 147.19'''
PLACES = [(n, c, float(a), float(o)) for n, c, a, o in (p.split() for p in PLACES.split('|'))]; HALF = .05

def index(W):
    c = duckdb.connect(f'{W}/meta.db'); c.execute('load httpfs'); F = [HOST + l.strip() for l in open(f'{W}/files.txt')]; s = lambda k, f, q: f"{f}(case when path_in_schema='bbox, {k}' then {q}::double end)"
    c.execute(f"create or replace table rg as select file_name f,row_group_id g,any_value(row_group_num_rows) n,{s('xmin','min','stats_min')} x0,{s('xmax','max','stats_max')} x1,{s('ymin','min','stats_min')} y0,{s('ymax','max','stats_max')} y1 from parquet_metadata({F}) where path_in_schema like 'bbox%' group by all")
def fetch(W):
    m = duckdb.connect(f'{W}/meta.db', read_only=True)
    def one(p):
        n, iso, la, lo = p; out = f'{W}/{n}.parquet'; w = HALF / math.cos(math.radians(la))
        if os.path.exists(out): return n
        box = (lo - w, lo + w, la - HALF, la + HALF)
        fs = [r[0] for r in m.cursor().execute('select distinct f from rg where x0<? and x1>? and y0<? and y1>?', (box[1], box[0], box[3], box[2])).fetchall()]
        c = duckdb.connect(); c.execute('load httpfs; load spatial; set threads=4; set http_retries=6')
        try:
            c.execute(f"copy (select id,subtype,class,height,num_floors,roof_shape,roof_material,facade_material,sources[1].dataset src,geometry g from read_parquet({fs}) where bbox.xmin between {box[0]} and {box[1]} and bbox.ymin between {box[2]} and {box[3]}) to '{out}.t' (format parquet)"); os.rename(out + '.t', out)
        except Exception as e: print(n, str(e)[:200], flush=True)
        return n
    with ThreadPoolExecutor(6) as ex:
        for i, n in enumerate(ex.map(one, PLACES)): print(i, n, flush=True)

def place(a):
    import shapely
    W, (n, iso, la, lo) = a; f = f'{W}/{n}.parquet'
    if not os.path.exists(f): return n, None
    c = duckdb.connect(); c.execute('load spatial'); t = c.execute(f"select class,subtype,height,num_floors,roof_shape,roof_material,facade_material,src,st_aswkb(g::geometry) g from '{f}'").fetchnumpy()
    N = len(t['g']); g = shapely.from_wkb([bytes(x) for x in t['g']]); k = math.cos(math.radians(la)) * 111320; g = shapely.transform(g, lambda p: np.column_stack([(p[:, 0] - lo) * k, (p[:, 1] - la) * 110900]))
    g = shapely.make_valid(g); full = shapely.area(g); rng = np.random.default_rng(1)
    s = lambda k, i: None if np.ma.is_masked(t[k][i]) or t[k][i] is None else t[k][i]
    kind = [s('class', i) or (s('subtype', i) and 'sub:' + s('subtype', i)) for i in range(N)]; often = collections.Counter(kind)
    pick = np.array([i for i, r in enumerate(rng.random(N)) if full[i] > 9 and r < 9000 / often[kind[i]]])   # at most some 9000 of a kind in a place
    tree = shapely.STRtree(g); near = collections.defaultdict(list); rows = []
    for i, j in zip(*tree.query(g[pick], predicate='dwithin', distance=.4)):
        if pick[i] != j and full[j] > 12: near[pick[i]].append(j)
    for k, (i, env) in enumerate(zip(pick, shapely.oriented_envelope(g[pick]))):
        p = shapely.get_coordinates(env)
        if len(p) < 4: continue
        w, d = sorted((math.dist(p[0], p[1]), math.dist(p[1], p[2]))); x = g[i]; outer = sum(shapely.area(shapely.polygons(shapely.get_exterior_ring(q))) for q in shapely.get_parts(x) if shapely.get_type_id(q) == 3); wall = 0
        if near[i]: wall = min(1, shapely.length(shapely.intersection(shapely.boundary(x), shapely.buffer(shapely.union_all(g[near[i]]), .45))) / max(1, shapely.length(shapely.boundary(x))))
        h, fl = s('height', i), s('num_floors', i)
        rows.append((kind[i], w, d, full[i], 1 - full[i] / outer if outer else 0, full[i] / max(1, w * d), float(h) if h else None, int(fl) if fl else None, s('roof_shape', i), s('roof_material', i), s('facade_material', i), wall, s('src', i), often[kind[i]]))
    return n, rows

# Building types that no class names, found by shape. r: class, short, long, area, court, fill, height, storeys, roof, roof cover, wall, joined, source, how often
FLAT = ('apartments', 'residential', 'sub:residential'); SHOP = ('commercial', 'retail', 'sub:commercial')
SHAPES = {
    'house_free': ('house or detached, no wall shared', lambda r: r[0] in ('house', 'detached') and r[11] < .03),
    'house_row': ('house or terrace, joined on both sides, under 25 m long', lambda r: r[0] in ('house', 'terrace') and r[11] > .3 and r[2] < 25),
    'house_court': ('house or detached with a hole in the outline', lambda r: r[0] in ('house', 'detached') and r[4] > .02),
    'flats_walkup': ('apartments, free, 2 to 5 storeys, under 30 m long', lambda r: r[0] == 'apartments' and r[7] and 2 <= r[7] <= 5 and r[11] < .03 and r[2] < 30),
    'flats_infill': ('flats joined on both sides, 3 to 8 storeys', lambda r: r[0] in FLAT and r[7] and 3 <= r[7] <= 8 and r[11] > .3),
    'flats_slab': ('flats over 40 m long and 2.5 times as long as deep, 4 to 16 storeys', lambda r: r[0] in FLAT and r[7] and 4 <= r[7] <= 16 and r[2] > 40 and r[2] > 2.5 * r[1] and r[4] < .02),
    'flats_tower': ('flats of 10 to 19 storeys, less than twice as long as deep', lambda r: r[0] in FLAT and r[7] and 10 <= r[7] < 20 and r[2] < 2 * r[1]),
    'flats_high_tower': ('flats of 20 storeys and more, less than 2.5 times as long as deep', lambda r: r[0] in FLAT and r[7] and r[7] >= 20 and r[2] < 2.5 * r[1]),
    'flats_court': ('flats round a court, over 15 m', lambda r: r[0] in FLAT and r[4] > .02 and r[1] > 15 and r[5] > .6),
    'shophouse': ('shop or trade house under 12 m wide, joined on both sides, 2 to 5 storeys', lambda r: r[0] in SHOP and r[11] > .3 and r[7] and 2 <= r[7] <= 5 and r[1] < 12),
    'shop_small': ('retail under 300 m2', lambda r: r[0] == 'retail' and r[3] < 300),
    'shop_big': ('retail over 5000 m2', lambda r: r[0] == 'retail' and r[3] > 5000),
    'workshop': ('industrial under 400 m2', lambda r: r[0] == 'industrial' and r[3] < 400),
    'hall_big': ('industrial or warehouse over 1000 m2', lambda r: r[0] in ('industrial', 'warehouse') and r[3] > 1000),
    'office_block': ('office of 3 to 14 storeys', lambda r: r[0] == 'office' and r[7] and 3 <= r[7] < 15),
    'office_tower': ('office or trade building of 15 storeys and more', lambda r: r[0] in ('office', 'commercial') and r[7] and r[7] >= 15),
}
if __name__ == '__main__':
    W = sys.argv[2]
    if sys.argv[1] == 'index': index(W)
    if sys.argv[1] == 'fetch': fetch(W)
    if sys.argv[1] == 'measure':
        import pickle
        with ProcessPoolExecutor(3) as ex:
            for n, r in ex.map(place, [(W, p) for p in PLACES if not os.path.exists(f'{W}/{p[0]}.pkl') and os.path.exists(f'{W}/{p[0]}.parquet')]):
                if r: pickle.dump(r, open(f'{W}/{n}.pkl', 'wb')); print(n, len(r), flush=True)
    if sys.argv[1] == 'sum':
        import pickle
        ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); reg = {c: r for r, l in json.load(open(ROOT + '/data/facts/dwelling_shares.json'))['relation']['region_of'].items() for c in l.split()}; ALL = collections.defaultdict(list); done = []
        for n, iso, la, lo in PLACES:
            if not os.path.exists(f'{W}/{n}.pkl'): continue
            R = pickle.load(open(f'{W}/{n}.pkl', 'rb')); done.append((n, iso, la, lo)); by = collections.defaultdict(list)
            for r in R: by[r[0] or 'unknown'].append(r)
            for name, (_, f) in SHAPES.items(): by['shape:' + name] = [r for r in R if f(r)]
            for k, l in by.items():
                if not l: continue
                w = min(len(l), 1500) / len(l)      # no place counts for more than 1500 buildings of a class
                for r in l: ALL[k].append((w, reg[iso], n, r))
        def q(v, w, d=1):
            if len(v) < 30: return None
            v, w = np.array(v, float), np.array(w); o = np.argsort(v); c = np.cumsum(w[o]) - w[o] / 2; return [round(float(np.interp(p * w.sum(), c, v[o])), d) for p in (.1, .5, .9)]
        def facts(l):
            col = lambda i, d=1: q([r[i] for w, _, _, r in l if r[i] is not None], [w for w, _, _, r in l if r[i] is not None], d); W0 = sum(w for w, *_ in l); part = lambda f: round(sum(w for w, _, _, r in l if f(r)) / W0, 3)
            o = {'buildings': len(l), 'places': len({n for _, _, n, _ in l}), 'short_m': col(1), 'long_m': col(2), 'area_m2': col(3, 0), 'fills_its_box': col(5, 2)}
            if col(7): o['storeys'] = col(7, 0); o['storeys_known'] = sum(r[7] is not None for *_, r in l)
            hs = [(r[6] / r[7], w) for w, _, _, r in l if r[6] and r[7] and r[7] < 90 and 1.8 < r[6] / r[7] < 9]
            if col(6): o['height_m'] = col(6)
            if len(hs) > 60: o['height_a_storey_m'] = q([a for a, _ in hs], [b for _, b in hs], 2)
            rf = collections.Counter()
            for w, _, _, r in l:
                if r[8]: rf[r[8]] += w
            m = sum(r[8] is not None for *_, r in l)
            if m >= 60: o['roof'] = {k: round(v / sum(rf.values()), 2) for k, v in rf.most_common(6) if v / sum(rf.values()) > .015}; o['roof_known'] = m
            for i, name in ((9, 'roof_cover'), (10, 'wall')):
                ct = collections.Counter()
                for w, _, _, r in l:
                    if r[i]: ct[r[i]] += w
                if sum(r[i] is not None for *_, r in l) >= 60: o[name] = {k: round(v / sum(ct.values()), 2) for k, v in ct.most_common(6) if v / sum(ct.values()) > .02}
            o['court'] = {'share': part(lambda r: r[4] > .02), 'of_ground': (q([r[4] for _, _, _, r in l if r[4] > .02], [w for w, _, _, r in l if r[4] > .02], 2) or [0, 0, 0])[1]}
            o['joined'] = {'free': part(lambda r: r[11] < .03), 'one_side': part(lambda r: .03 <= r[11] < .3), 'two_or_more': part(lambda r: r[11] >= .3)}
            return o
        res = {}
        for k, l in sorted(ALL.items(), key=lambda x: -sum(r[13] for r in {r[2]: r[3] for r in x[1]}.values())):
            if len(l) < 60: continue
            res[k] = facts(l); g = collections.defaultdict(list)
            for r in l: g[r[1]].append(r)
            b = {a: facts(m) for a, m in g.items() if len(m) >= 150}
            if len(b) > 1: res[k]['in'] = {a: {x: v for x, v in f.items() if x in ('buildings', 'short_m', 'long_m', 'area_m2', 'storeys', 'roof', 'joined', 'court')} for a, f in sorted(b.items())}
        out = {'what': 'Sizes of real buildings by class, measured from Overture Maps buildings, release 2026-12-16.0, in squares of 0.1 degree of latitude. Three numbers: 10 %, half, 90 % of the buildings are smaller. Made by pipeline/building_facts/overture.py',
          'licence': 'ODbL 1.0, (c) OpenStreetMap contributors, Overture Maps Foundation; other sources of the release: Microsoft, Google Open Buildings, Esri Community Maps',
          'keys': {'short_m, long_m': 'sides of the smallest box around the outline', 'storeys, height_m, roof': 'only of the buildings that say so: storeys_known, roof_known of them; towns with careful mappers count more', 'height_a_storey_m': 'whole height over storeys, roof included', 'court': 'share of buildings with a hole in the outline, and the part of the ground it takes', 'joined': 'share of buildings by how much of the wall touches another building: under 3 %, 3 to 30 %, more', 'in': 'the same by region (regions as in dwelling_shares.json)', 'unknown': 'no class given', 'sub:x': 'only the broad kind is given', 'shape:x': {k: v[0] for k, v in SHAPES.items()}},
          'places': ' '.join(f'{n}:{c}:{la}:{lo}' for n, c, la, lo in done), 'classes': res}
        s = json.dumps(out, indent=1); import re
        s = re.sub(r'\[[^\[\]{}]*\]', lambda m: re.sub(r'\s+', ' ', m[0]), s); s = re.sub(r'\{[^{}]*\}', lambda m: re.sub(r'\s+', ' ', m[0]), s); s = re.sub(r'\{[^{}]*(\{[^{}]*\}[^{}]*)*\}', lambda m: re.sub(r'\s+', ' ', m[0]) if len(m[0]) < 900 else m[0], s)
        json.loads(s); open(ROOT + '/data/facts/building_sizes.json', 'w').write(s + '\n'); print(len(res), 'classes', len(done), 'places', len(s))
