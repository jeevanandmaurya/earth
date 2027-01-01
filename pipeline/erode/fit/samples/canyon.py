"""Three squares of the Grand Canyon in the format of cut.py, added to index.json: canyon_a is where the settings of the erosion were first fitted, canyon_b and canyon_c are the two it was examined on.
usage: python pipeline/erode/fit/samples/canyon.py TIFS     (the folder with the two files named below, from the same address as in cut.py)"""
import sys, os, json, numpy as np
from cut import Tif, pack, slope, water, cos, DEG, CELL
W, E = 'Copernicus_DSM_COG_10_N36_00_W113_00_DEM', 'Copernicus_DSM_COG_10_N36_00_W112_00_DEM'; here = os.path.dirname(os.path.abspath(__file__))
t, e = Tif(f'{sys.argv[1]}/{W}.tif'), Tif(f'{sys.argv[1]}/{E}.tif'); assert abs(e.lon - t.lon - t.h.shape[1] * t.px) < 1e-9 and e.lat == t.lat; t.h = np.hstack((t.h, e.h)); t.wet = water(t.h).astype(float)
index = f'{here}/index.json'; rows = [r for r in json.load(open(index)) if not r['name'].startswith('canyon')]
for k, north, east in (('a', 0, 0), ('b', 32, 30), ('c', -10, -38)):     # km/0.46 from 36.15 N 112.1 W: the squares A, B, C of the first fit
    la, lo = round(36.15 + north * 460 / DEG, 6), round(-112.1 + east * 460 / DEG / cos(36.15), 6); h = t.sample(t.h, la, lo); low, z = pack(h); open(f'{here}/canyon_{k}.bin', 'wb').write(z)
    rows.append(dict(name=f'canyon_{k}', la=la, lo=lo, lo_m=low, hi_m=round(float(h.max()), 2), slope_deg=round(float(slope(h, CELL, CELL).mean()), 2), water=round(float((t.sample(t.wet, la, lo) > .5).mean()), 4), source=f'{W}.tif, {E}.tif')); print(rows[-1], len(z))
open(index, 'w').write('[\n' + ',\n'.join(json.dumps(r) for r in rows) + '\n]\n')
