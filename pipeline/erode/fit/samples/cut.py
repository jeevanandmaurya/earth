"""Cuts the relief samples next to this file: three squares (steep, middle, flat) of 768 x 768 heights from each of five Copernicus GLO-30 files. Format and credit: README.md.
usage: python pipeline/erode/fit/samples/cut.py TIFS [OUT]     (TIFS: the folder with the five .tif files, see URL; OUT: this folder; needs numpy and rasterio)
A candidate is every square on a 1 km grid of centres that keeps 4 km to the edge of its file, has less than 5 % flat water and is not one level surface. Steep and flat are the candidates with the greatest and the least
mean slope, middle the one nearest to the median of all candidates that overlaps neither."""
import sys, os, json, zlib, numpy as np, rasterio
URL = 'https://copernicus-dem-30m.s3.amazonaws.com/{0}/{0}.tif'
FILES = dict(alps='Copernicus_DSM_COG_10_N46_00_E007_00_DEM', smokies='Copernicus_DSM_COG_10_N35_00_W084_00_DEM', java='Copernicus_DSM_COG_10_S08_00_E112_00_DEM', ethiopia='Copernicus_DSM_COG_10_N12_00_E038_00_DEM', iceland='Copernicus_DSM_COG_10_N64_00_W020_00_DEM')
N, CELL, DEG, STEP = 768, 28.75, 111195., .25; HALF = N * CELL / 2; EDGE = 4100.     # m; a little over 4 km, as a degree of latitude is 110.6 km near the equator
WET, LEVEL = .05, .05; GRID = 1000.                                                  # greatest share of flat water; least mean slope in degrees of what is not one level surface; m between centres
CONE = dict(java=(-7.7646, 112.5894, 5000.))                                         # the summit of Arjuno: the steep square must hold it with this many metres around it
cos = lambda la: np.cos(np.radians(la))

def water(h):
    """cells in a 3 x 3 block of one and the same height: the makers of the heights levelled lakes, wide rivers and the sea (to 0), real ground never repeats to the last bit"""
    q = np.ones((h.shape[0] - 2, h.shape[1] - 2), bool); w = np.zeros(h.shape, bool); at = lambda a, y, x: a[y:y + q.shape[0], x:x + q.shape[1]]
    for y in range(3):
        for x in range(3): q &= at(h, y, x) == h[1:-1, 1:-1]
    for y in range(3):
        for x in range(3): at(w, y, x)[q] = True
    return w
def slope(h, dy, dx): a, b = np.gradient(h); return np.degrees(np.arctan(np.hypot(a / dy, b / dx)))

class Tif:
    def __init__(s, path):
        with rasterio.open(path) as d: s.h = d.read(1).astype(float); t = d.transform; s.box = d.bounds
        assert t.b == t.d == 0 and np.isfinite(s.h).all() and s.h.min() > -500     # north up, nothing missing
        s.px, s.py = t.a, -t.e; s.lon, s.lat = t.c + t.a / 2, t.f + t.e / 2     # of the centre of the first pixel: rasterio's geotransform gives its corner, whether the file says Area or Point
    def sample(s, a, la, lo):
        """bilinear between pixel centres, at N x N cell centres"""
        k = (np.arange(N) - (N - 1) / 2) * CELL / DEG; y = (s.lat - (la - k)) / s.py; x = (lo + k / cos(la) - s.lon) / s.px; r, c = np.floor(y).astype(int), np.floor(x).astype(int); v, u = (y - r)[:, None], x - c
        assert min(r[0], c[0]) >= 0 and r[-1] + 1 < a.shape[0] and c[-1] + 1 < a.shape[1]
        g = lambda i, j: a[np.ix_(r + i, c + j)]; return (g(0, 0) * (1 - u) + g(0, 1) * u) * (1 - v) + (g(1, 0) * (1 - u) + g(1, 1) * u) * v
    def candidates(s):
        """la, lo, mean slope and share of flat water of all squares, measured on the pixels of the file"""
        H, W = s.h.shape; lat = s.lat - np.arange(H) * s.py; a, b = np.gradient(s.h); f = np.degrees(np.arctan(np.hypot(a / (s.py * DEG), b / (s.px * DEG * cos(lat)[:, None])))); s.wet = water(s.h).astype(float)
        tot = lambda a: np.pad(a.cumsum(0).cumsum(1), ((1, 0), (1, 0))); F, Q = tot(f), tot(s.wet); m = (HALF + EDGE) / DEG; C = []
        for la in np.arange(s.box.bottom + m, s.box.top - m, GRID / DEG):
            e = HALF / DEG / cos(la); m = e + EDGE / DEG / cos(max(abs(s.box.top), abs(s.box.bottom)))
            for lo in np.arange(s.box.left + m, s.box.right - m, GRID / DEG / cos(la)):
                r0, r1 = (int(round((s.box.top - la + k * HALF / DEG) / s.py)) for k in (-1, 1)); c0, c1 = (int(round((lo - s.box.left + k * e) / s.px)) for k in (-1, 1)); n = (r1 - r0) * (c1 - c0)
                C.append((la, lo, *((T[r1, c1] - T[r0, c1] - T[r1, c0] + T[r0, c0]) / n for T in (F, Q))))
        return np.array(C)

def choose(C, cone=None):
    """{kind: row of C}"""
    ok = C[(C[:, 3] < WET) & (C[:, 2] > LEVEL)]; f = ok[:, 2]; med = np.median(f); apart = lambda p: (abs(ok[:, 0] - p[0]) * DEG > 2 * HALF) | (abs(ok[:, 1] - p[1]) * DEG > HALF / cos(ok[:, 0]) + HALF / cos(p[0])); best = lambda m, v: ok[m][np.argmin(v[m])]
    holds = np.ones(len(ok), bool) if not cone else (abs(ok[:, 0] - cone[0]) * DEG < HALF - cone[2]) & (abs(ok[:, 1] - cone[1]) * DEG * cos(ok[:, 0]) < HALF - cone[2])
    steep = best(holds, -f); flat = best(apart(steep), f); mid = best(apart(steep) & apart(flat), abs(f - med))
    print(f'  {len(ok)} of {len(C)} candidates are land; mean slope {f.min():.2f} to {f.max():.2f}, median {med:.2f} degrees'); return dict(steep=steep, middle=mid, flat=flat)

def pack(h):
    lo = float(h.min()); q = np.round((h - lo) / STEP); assert q.max() < 65536; d = q.astype(np.int64); d[:, 1:] -= q[:, :-1].astype(np.int64); d[1:, 0] -= q[:-1, 0].astype(np.int64); d = (d % 65536).astype(np.uint16)
    return lo, zlib.compress((d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes(), 9)

def main(tifs, out):
    rows = []
    for place, name in FILES.items():
        print(place); t = Tif(f'{tifs}/{name}.tif')
        for kind, (la, lo, f, w) in choose(t.candidates(), CONE.get(place)).items():
            la, lo = round(float(la), 6), round(float(lo), 6); h = t.sample(t.h, la, lo); low, z = pack(h); open(f'{out}/{place}_{kind}.bin', 'wb').write(z)
            r = dict(name=f'{place}_{kind}', la=la, lo=lo, lo_m=low, hi_m=round(float(h.max()), 2), slope_deg=round(float(slope(h, CELL, CELL).mean()), 2), water=round(float((t.sample(t.wet, la, lo) > .5).mean()), 4), source=name + '.tif'); rows.append(r); print(' ', r, len(z))
    open(f'{out}/index.json', 'w').write('[\n' + ',\n'.join(json.dumps(r) for r in rows) + '\n]\n')
if __name__ == '__main__': main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(__file__)))
