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

if __name__ == '__main__':
    W = sys.argv[2]
    if sys.argv[1] == 'index': index(W)
    if sys.argv[1] == 'fetch': fetch(W)
    if sys.argv[1] == 'measure':
        import pickle
        with ProcessPoolExecutor(3) as ex:
            for n, r in ex.map(place, [(W, p) for p in PLACES if not os.path.exists(f'{W}/{p[0]}.pkl') and os.path.exists(f'{W}/{p[0]}.parquet')]):
                if r: pickle.dump(r, open(f'{W}/{n}.pkl', 'wb')); print(n, len(r), flush=True)
