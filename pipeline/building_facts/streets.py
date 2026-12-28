"""How buildings stand to the street and to each other: Overture Maps buildings and roads (ODbL 1.0) in the middle 5 km of the places of overture.py.
python3 streets.py index FOLDER | fetch FOLDER | measure FOLDER (after overture.py fetch FOLDER); writes data/facts/building_streets.json"""
import sys, os, json, pickle, collections, math, duckdb, re, urllib.request, numpy as np
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
from overture import PLACES, HOST
HALF = .023; REL = 'release/2026-12-16.0/theme=transportation/type=segment/'
ROADS = "('residential','living_street','tertiary','secondary','primary','unclassified','pedestrian')"
KIND = {'house': 'house', 'detached': 'detached', 'bungalow': 'bungalow', 'terrace': 'terrace', 'semidetached_house': 'semidetached_house', 'apartments': 'apartments', 'residential': 'residential', 'commercial': 'commercial', 'retail': 'retail', 'office': 'office', 'industrial': 'industrial', 'warehouse': 'warehouse', 'school': 'school', 'hospital': 'hospital', 'church': 'worship', 'mosque': 'worship', 'temple': 'worship', 'hotel': 'hotel', None: 'unknown'}

def index(W):
    x = urllib.request.urlopen('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&max-keys=1000&prefix=' + REL).read().decode(); F = [HOST + k for k in re.findall('<Key>([^<]*parquet)', x)]
    c = duckdb.connect(f'{W}/seg.db'); c.execute('load httpfs; set threads=16'); s = lambda k, f, q: f"{f}(case when path_in_schema='bbox, {k}' then {q}::double end)"
    c.execute(f"create or replace table rg as select file_name f,row_group_id g,{s('xmin','min','stats_min')} x0,{s('xmax','max','stats_max')} x1,{s('ymin','min','stats_min')} y0,{s('ymax','max','stats_max')} y1 from parquet_metadata({F}) where path_in_schema like 'bbox%' group by all")
def fetch(W):
    m = duckdb.connect(f'{W}/seg.db', read_only=True)
    def one(p):
        n, iso, la, lo = p; out = f'{W}/{n}.roads'; w = HALF / math.cos(math.radians(la))
        if os.path.exists(out): return n
        b = (lo - w, lo + w, la - HALF, la + HALF); fs = [r[0] for r in m.cursor().execute('select distinct f from rg where x0<? and x1>? and y0<? and y1>?', (b[1], b[0], b[3], b[2])).fetchall()]
        c = duckdb.connect(); c.execute('load httpfs; load spatial; set threads=4; set http_retries=6')
        try: c.execute(f"copy (select class,geometry g from read_parquet({fs}) where bbox.xmin<{b[1]} and bbox.xmax>{b[0]} and bbox.ymin<{b[3]} and bbox.ymax>{b[2]} and class in {ROADS}) to '{out}.t' (format parquet)"); os.rename(out + '.t', out)
        except Exception as e: print(n, str(e)[:200], flush=True)
        return n
    with ThreadPoolExecutor(8) as ex:
        for i, n in enumerate(ex.map(one, PLACES)): print(i, n, flush=True)

def place(a):
    import shapely
    W, (n, iso, la, lo) = a; keep = f'{W}/{n}.street'
    if os.path.exists(keep): return pickle.load(open(keep, 'rb'))
    c = duckdb.connect(); c.execute('load spatial'); k = math.cos(math.radians(la)) * 111320; w = HALF * 110900
    flat = lambda g: shapely.transform(g, lambda p: np.column_stack([(p[:, 0] - lo) * k, (p[:, 1] - la) * 110900]))
    t = c.execute(f"select class,st_aswkb(g::geometry) g from '{W}/{n}.parquet'").fetchnumpy(); g = flat(shapely.from_wkb([bytes(x) for x in t['g']])); b = shapely.bounds(g); area = shapely.area(g)
    inside = (np.abs(b[:, 0]) < w) & (np.abs(b[:, 1]) < w); kind = np.array([None if np.ma.is_masked(x) or x is None else x for x in t['class']], object)
    small = np.isin(kind, ['shed', 'garage', 'garages', 'carport', 'roof', 'service', 'outbuilding']) | (area < 25); big = inside & ~small; G = shapely.make_valid(g[big]); K = kind[big]
    r = c.execute(f"select st_aswkb(g::geometry) g from read_parquet('{W}/{n}.roads')").fetchnumpy()['g']
    if len(r) < 20 or len(G) < 200: return n, []
    R = flat(shapely.from_wkb([bytes(x) for x in r])); rt = shapely.STRtree(R); tree = shapely.STRtree(G); rng = np.random.default_rng(1); often = collections.Counter(K); out = []
    pick = [i for i in range(len(G)) if K[i] in KIND and rng.random() < 700 / often[K[i]]]
    for i in pick:
        x = G[i]; j = rt.query_nearest(x, max_distance=80)
        if not len(j): continue
        seg = R[j[0]]; d = shapely.distance(x, seg)
        if d < 1: continue                 # drawn over the road
        line = shapely.shortest_line(x, seg); p = shapely.get_coordinates(line); away = np.array(p[1] - p[0]); away /= np.linalg.norm(away)
        e = shapely.get_coordinates(shapely.oriented_envelope(x))
        if len(e) < 4: continue
        s1, s2 = e[1] - e[0], e[2] - e[1]; l1, l2 = np.linalg.norm(s1), np.linalg.norm(s2)
        # direction of the road beside the building
        t0 = shapely.line_locate_point(seg, shapely.points(p[1])); q = shapely.get_coordinates(shapely.line_interpolate_point(seg, [max(0, t0 - 4), min(shapely.length(seg), t0 + 4)])); u = q[1] - q[0]
        if np.linalg.norm(u) < 1: continue
        u /= np.linalg.norm(u); a1 = abs(s1 @ u) / l1; a2 = abs(s2 @ u) / l2; front, deep = (l1, l2) if a1 > a2 else (l2, l1); turn = math.degrees(math.acos(min(1, max(a1, a2))))
        others = tree.query(x, predicate='dwithin', distance=40); others = others[others != i]; first = not any(shapely.intersects(shapely.line_interpolate_point(line, d / 2), G[o]) for o in others[:40])
        side = 40.0; c0 = np.array(shapely.get_coordinates(shapely.centroid(x))[0])
        for o in others:                    # neighbours along the street, not behind or across
            v = np.array(shapely.get_coordinates(shapely.centroid(G[o]))[0]) - c0
            if abs(v @ u) > abs(v @ away): side = min(side, shapely.distance(x, G[o]))
        out.append((KIND[K[i]], d, front, deep, turn, side, first, len(often) and often[K[i]]))
    pickle.dump((n, out), open(keep, 'wb')); return n, out

if __name__ == '__main__':
    W = sys.argv[2]
    if sys.argv[1] == 'index': index(W)
    if sys.argv[1] == 'fetch': fetch(W)
    if sys.argv[1] == 'measure':
        ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); reg = {c: r for r, l in json.load(open(ROOT + '/data/facts/dwelling_shares.json'))['relation']['region_of'].items() for c in l.split()}; iso = {p[0]: p[1] for p in PLACES}; A = collections.defaultdict(list); np.seterr(all='ignore'); done = []
        with ProcessPoolExecutor(4) as ex:
            for n, r in ex.map(place, [(W, p) for p in PLACES if os.path.exists(f'{W}/{p[0]}.roads')]):
                if r: done.append(n)
                for x in r:
                    if x[6]: A[x[0], None].append(x); A[x[0], reg[iso[n]]].append(x)
        def facts(l):
            z = lambda i: [round(float(v), 1) for v in np.percentile([x[i] for x in l], (10, 50, 90))]; m = len(l)
            return {'buildings': m, 'road_line_m': z(1), 'front_m': z(2), 'deep_m': z(3), 'short_side_to_street': round(sum(x[2] < x[3] for x in l) / m, 2), 'turned_deg': z(4), 'side_gap_m': z(5), 'touches_side': round(sum(x[5] < .4 for x in l) / m, 2)}
        out = {'what': 'How buildings stand to the street, Overture Maps 2026-12-16.0, middle 5 km of the places. Three numbers: 10 %, half, 90 %. Made by pipeline/building_facts/streets.py', 'licence': 'ODbL 1.0, (c) OpenStreetMap contributors, Overture Maps Foundation',
          'keys': {'road_line_m': 'building to the CENTRE LINE of the nearest road (take off half the road and the pavement for the front garden)', 'front_m, deep_m': 'sides of the box along and away from the road', 'turned_deg': 'angle between house and road', 'side_gap_m': 'to the next building along the street, 40 = none within 40 m; sheds and garages left out', 'touches_side': 'share closer than 0.4 m'}, 'places': len(done), 'kinds': {}}
        for k in sorted({k for k, _ in A}, key=lambda k: -len(A[k, None])):
            out['kinds'][k] = facts(A[k, None]); out['kinds'][k]['in'] = {r: facts(l) for r in sorted(set(reg.values())) for l in [A.get((k, r), [])] if len(l) >= 100}
        s = json.dumps(out, indent=1); s = re.sub(r'\[[^\[\]{}]*\]', lambda m: re.sub(r'\s+', ' ', m[0]), s); s = re.sub(r'(?<=": )\{\s*"buildings"[^{}]*?\}', lambda m: re.sub(r'\s+', ' ', m[0]), s)
        json.loads(s); open(ROOT + '/data/facts/building_streets.json', 'w').write(s + '\n'); print(len(done), 'places', {k: v['buildings'] for k, v in out['kinds'].items()})
