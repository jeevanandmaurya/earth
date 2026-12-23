"""Which country is this? A 0.1 degree grid of country numbers, about 40 KB gzipped, for offline lookup.
usage: build_countries.py RAW OUT.bin      Natural Earth (public domain): 1:110m countries give the names, 1:50m border lines give
the shape, 1:10m land and towns settle coasts and small states. Sea cells near a coast get the nearest country, the rest carry no information.
Format (gzip): u16 width, u16 height, u8 count, count x 3 ASCII bytes (ISO code), then rows top to bottom, each cell minus the one above (mod 256)."""
import json, sys, gzip, struct, collections, numpy as np, cv2
from scipy import ndimage as nd
raw, out = sys.argv[1:3]; W, H, S = 3600, 1800, 2  # drawn at twice the size so thin borders do not swallow small countries
load = lambda f: json.load(open(f'{raw}/{f}'))['features']
xy = lambda ring: np.round((np.array([p[:2] for p in ring], float) * [1, -1] + [180, 90]) * 10 * S * 256 - .5).astype(np.int32)
def polys(g): return [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
land = np.zeros((H * S, W * S), np.uint8)
for f in load('ne_10m_land.geojson') + load('ne_10m_minor_islands.geojson'):
    for p in polys(f['geometry']): cv2.fillPoly(land, [xy(r) for r in p], 1, shift=8)
C = [(f['properties']['ADM0_A3'], f['geometry']) for f in load('ne_110m_admin_0_countries.geojson')]
same = {'SSD': 'SDS', 'ALD': 'FIN', 'SJM': 'NOR', 'VAT': 'ITA'}
towns = [(same.get(f['properties']['adm0_a3'], f['properties']['adm0_a3']), *f['geometry']['coordinates'][:2]) for f in load('ne_10m_populated_places_simple.geojson')]
codes = sorted({c for c, _ in C} | {t[0] for t in towns}); num = {c: i + 1 for i, c in enumerate(codes)}
rough = np.zeros((H * S, W * S), np.uint8)
for c, g in C:
    for p in polys(g): cv2.fillPoly(rough, [xy(r) for r in p], num[c], shift=8)
for f in load('ne_10m_lakes.geojson'):  # borders are not drawn across lakes
    if f['properties'].get('scalerank', 9) <= 1:
        for p in polys(f['geometry']): cv2.fillPoly(land, [xy(p[0])], 0, shift=8)
line = np.zeros_like(land)
for f in load('ne_50m_admin_0_boundary_lines_land.geojson'):
    g = f['geometry']; cv2.polylines(line, [xy(r) for r in ([g['coordinates']] if g['type'] == 'LineString' else g['coordinates'])], False, 1, 1, 4, 8)
n, comp = cv2.connectedComponents((land & (1 - line)).astype(np.uint8), connectivity=4)
# vote inside every piece of land between borders: outline cells well away from an edge, plus towns
votes = collections.defaultdict(collections.Counter); ok = (rough > 0) & (comp > 0)
key = comp[ok].astype(np.int64) * 256 + rough[ok]; u, k = np.unique(key, return_counts=True)
for a, b in zip(u, k): votes[a // 256][a % 256] += int(b)
for c, lo, la in towns:
    x, y = min(int((lo + 180) * 10 * S), W * S - 1), min(int((90 - la) * 10 * S), H * S - 1); q = comp[y, x]
    if q: votes[q][num[c]] += 60
lab = np.zeros(n, np.uint8)
for q, v in votes.items(): lab[q] = v.most_common(1)[0][0]
grid = lab[comp]
for q, v in votes.items():  # a strait or a gap let two countries run together: fall back to the rough outline inside this piece
    t = sum(v.values()); keep = [a for a, k in v.items() if k > .02 * t and k > 400]
    if len(keep) > 1: m = comp == q; grid[m] = np.where(np.isin(rough[m], keep), rough[m], 0)
d, ix = nd.distance_transform_edt(grid == 0, return_indices=True); grid = np.where(comp > 0, grid[ix[0], ix[1]], grid)
for c, lo, la in towns:  # towns are exact: correct the outline around them
    x, y = int((lo + 180) * 10 * S), int((90 - la) * 10 * S)
    if 0 <= y < H * S and 0 <= x < W * S and grid[y, x] != num[c]: cv2.circle(grid, (x, y), 2, num[c], -1)
d, ix = nd.distance_transform_edt(grid == 0, return_indices=True); near = grid[ix[0], ix[1]]
grid = near[S // 2::S, S // 2::S]; far = d[S // 2::S, S // 2::S] > 4 * S
for y in range(H):  # far out at sea: whatever costs least
    r = grid[y]; up = grid[y - 1] if y else np.zeros(W, np.uint8); r[far[y]] = up[far[y]]
used = [c for c in codes if (grid == num[c]).any()]; m = np.zeros(256, np.uint8)
for i, c in enumerate(used): m[num[c]] = i
g = m[grid]; dl = g.copy(); dl[1:] = g[1:] - g[:-1]
b = gzip.compress(struct.pack('<HHB', W, H, len(used)) + ''.join(used).encode() + dl.tobytes(), 9, mtime=0); open(out, 'wb').write(b)
print(len(used), 'countries', len(b), 'bytes')
for n_, la, lo in [('Basel CHE', 47.55, 7.59), ('Strasbourg FRA', 48.58, 7.7), ('Kehl DEU', 48.55, 7.95), ('El Paso USA', 31.85, -106.4), ('Singapore', 1.35, 103.82), ('Hong Kong', 22.32, 114.17), ('Valletta', 35.89, 14.45), ('Maseru LSO', -29.4, 27.6), ('Detroit', 42.4, -83.1), ('Copenhagen', 55.68, 12.5), ('Gibraltar', 36.2, -5.4), ('Honolulu', 21.35, -157.9)]:
    print(n_, used[g[int((90 - la) * 10), int((lo + 180) * 10)]], end='; ')
