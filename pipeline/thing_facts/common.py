"""What all programs here share: where Overture lies, the squares of 1 km, the countries and their regions.
RAW (environment variable THINGS_RAW) is a folder outside the repository for downloads and steps in between, about 15 GB."""
import os, ctypes, subprocess, numpy as np, yaml
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); RAW = os.environ.get('THINGS_RAW', '/tmp/things')
RELEASE = '2026-12-16.0'; BUCKET = f'overturemaps-us-west-2/release/{RELEASE}/'; PLANET = 'planet/pbf/2026/planet-261221.osm.pbf'
H, W, X0, Y0, E = 18000, 36082, -18041000., 9000000., 6378137.   # the grid of the Global Human Settlement Layer: Mollweide, equal area, 1 km
STREETS = ['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street']
def s3():
    import pyarrow.fs as fs
    return fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'), retry_strategy=fs.AwsStandardS3RetryStrategy(max_attempts=8))
def parts(theme, kind, step):
    """(file, row groups) of a theme, `step` row groups at a time. Neighbours in a file are neighbours on the ground."""
    import pyarrow.fs as fs, pyarrow.parquet as pq
    from concurrent.futures import ThreadPoolExecutor
    s = s3(); F = sorted(x.path for x in s.get_file_info(fs.FileSelector(f'{BUCKET}theme={theme}/type={kind}')) if x.is_file)
    n = list(ThreadPoolExecutor(16).map(lambda p: pq.ParquetFile(p, filesystem=s).metadata.num_row_groups, F)); return [(p, list(range(i, min(i + step, k)))) for p, k in zip(F, n) for i in range(0, k, step)]
def read(p, rgs, columns):
    import pyarrow.parquet as pq, time
    for t in range(6):
        try: return pq.ParquetFile(p, filesystem=s3(), pre_buffer=True).read_row_groups(rgs, columns=columns, use_threads=False)
        except OSError:
            if t == 5: raise
            time.sleep(2 ** t)
_lat = np.linspace(-90, 90, 180001); _t = np.radians(_lat)
for _ in range(60): _t -= (2 * _t + np.sin(2 * _t) - np.pi * np.sin(np.radians(_lat))) / np.maximum(2 + 2 * np.cos(2 * _t), 1e-9)
_t[0], _t[-1] = -np.pi / 2, np.pi / 2; _y = 2 ** .5 * E * np.sin(_t); _x = 2 * 2 ** .5 * E * np.cos(_t) / 180
def cell(lon, lat):
    """number of the square a point lies in: row * W + column"""
    r = np.floor((Y0 - np.interp(lat, _lat, _y)) / 1000).astype(np.int64); c = np.floor((lon * np.interp(lat, _lat, _x) - X0) / 1000).astype(np.int64); return np.clip(r, 0, H - 1) * W + np.clip(c, 0, W - 1)
def table(): return np.stack([_y[::10], _x[::10]], 1).ravel()    # the same for geo.c: every 0.01 degrees
npy = lambda n: np.load(f'{RAW}/{n}.npy', mmap_mode='r')
def clib():
    so = f'{RAW}/geo.so'; src = f'{HERE}/geo.c'
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src): subprocess.check_call(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-o', f'{so}.{os.getpid()}', src, '-lz', '-lm']); os.rename(f'{so}.{os.getpid()}', so)
    return ctypes.CDLL(so)
CODES = open(f'{RAW}/codes.txt').read().split() if os.path.exists(f'{RAW}/codes.txt') else []
def regions():
    """country code -> its regions in countries.yaml, nearest first, without the world"""
    d = yaml.safe_load(open(f'{ROOT}/data/anthroposphere/countries.yaml')); out = {}
    def up(k, r): return up(d[k].get('extends'), r + ([k] if not d[k].get('iso') and k != 'world' else [])) if k else r
    for k, v in d.items():
        for c in [v['iso']] if isinstance(v.get('iso'), str) else v.get('iso', []): out[c] = up(k, [])
    return out
# ---- the kinds. a: along town streets, b: by people, c: outside towns. The unit of an amount is m for lines (fence ...) and m2 for areas (greenhouse ...)
SPORTS = ['soccer', 'tennis', 'basketball', 'baseball', 'volleyball', 'beachvolleyball', 'multi', 'american_football', 'cricket', 'rugby', 'hockey', 'skateboard', 'table_tennis', 'equestrian', 'athletics', 'bowls', 'boules', 'handball', 'badminton', 'softball', 'futsal', 'gaelic_games', 'netball', 'padel', 'running', 'fitness', 'shooting', 'golf', 'ice_hockey', 'field_hockey']
FAITHS = ['christian', 'muslim', 'buddhist', 'hindu', 'jewish', 'shinto', 'sikh', 'taoist', 'confucian', 'jain', 'bahai', 'spiritist', 'animist', 'caodaism', 'tenrikyo']
A = ('bench waste_basket recycling fire_hydrant bus_stop bus_stop_shelter bus_stop_no_shelter traffic_signals crossing speed_hump traffic_calming bicycle_parking street_lamp post_box telephone vending_machine kiosk cafe_outdoor restaurant_outdoor street_cabinet bollard '
     'tree tree_row utility_pole power_pole billboard advertising_column advertising fountain drinking_water guard_rail fence wall hedge flagpole clock surveillance atm gate information artwork charging_station toilets waste_disposal bicycle_rental parking').split()
B = ('school kindergarten hospital worship ' + ' '.join('worship:' + f for f in FAITHS) + ' cemetery playground pitch ' + ' '.join('pitch:' + s for s in SPORTS) + ' stadium supermarket fuel marketplace construction industrial water_tower castle ruins monument memorial townhall railway_station park').split()
C = ('wind_turbine comm_mast comm_tower mobile_phone_tower water_well windmill windpump silo storage_tank greenhouse solar_field oil_pump chimney cooling_tower lighthouse wayside_cross wayside_shrine beehive hunting_stand power_tower watchtower farmyard quarry').split()
EXTRA = ['tree_street', 'greenhouse_building']    # worked out later: trees within 15 m of the middle of a street; buildings that are greenhouses
KINDS = A + B + C + EXTRA; KID = {k: i for i, k in enumerate(KINDS)}; LINES = {'guard_rail', 'fence', 'wall', 'hedge', 'tree_row'}; AREAS = {'greenhouse', 'solar_field', 'greenhouse_building', 'industrial'}
# proof that somebody mapped a square with care: how many OTHER kinds of these it holds. Lines, trees and parts of another kind do not count
PROOF = dict(a=[k for k in A if k not in LINES | {'tree', 'bus_stop_shelter', 'bus_stop_no_shelter', 'power_pole', 'advertising', 'traffic_calming', 'parking'}], b=[k for k in B if ':' not in k and k not in ('park', 'monument')], c=[k for k in C if k not in ('farmyard',)])
