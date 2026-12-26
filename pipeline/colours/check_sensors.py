#!/usr/bin/env python3
"""Check: do Sentinel-2 at the points and MODIS in the 0.1 degree cell around them tell the same colour?

    python3 pipeline/colours/check_sensors.py       # 10 s, writes colours/v1/sensors_check.json

Two satellites, two ways of taking the air out, two matrices. Fair only where the land is the same for ten kilometres around, so a point counts
where Sentinel-2 and MODIS both see little change: bare ground in deserts, tree in rain forest and boreal forest, snow on ice sheets.
"""
from common import *
import json, pandas as pd
d = pd.read_csv(os.path.join(OUT, 'samples.csv.gz'), keep_default_na=False); d['m'] = d.month.str[5:].astype(int); Q = np.full((len(d), 3), np.nan); sn = np.full(len(d), 255)
y, x = ((90 - d.lat) * 10).astype(int).values, ((d.lon + 180) * 10).astype(int).values % 3600
for m in range(1, 13):
    f = os.path.join(OUT, f'target_{m:02d}.npz')
    if not os.path.exists(f): continue
    z = np.load(f); k = (d.m == m).values; v = z['rgb'][y[k], x[k]].astype(float); v[v == 65535] = np.nan; Q[k] = v / float(z['scale']); sn[k] = z['snow'][y[k], x[k]]
L = np.array([.2126, .7152, .0722]); A = d[['r', 'g', 'b']].values; out = {}
for nm, k in {'bare, deserts': (d.cover == 'bare') & d.climate.isin(['BWh', 'BWk']), 'tree, Af Am': (d.cover == 'tree') & d.climate.isin(['Af', 'Am']), 'tree, boreal, no snow': (d.cover == 'tree') & d.climate.isin(GROUP['boreal'].split()), 'snow, EF': (d.cover == 'snow') & (d.climate == 'EF'), 'crop': d.cover == 'crop', 'grass': d.cover == 'grass'}.items():
    k = k.values & np.isfinite(Q).all(1) & ((sn > 95) if nm.startswith('snow') else (sn < 5)); a, b = A[k], Q[k]
    if len(a) < 20: continue
    la, lb = a @ L, b @ L; out[nm] = {'readings': int(k.sum()), 'sentinel_median_rgb': np.median(a, 0).round(4).tolist(), 'modis_median_rgb': np.median(b, 0).round(4).tolist(), 'median_ratio_sentinel_over_modis_rgb': np.median(a / np.maximum(b, 1e-3), 0).round(3).tolist(), 'median_abs_brightness_difference_pct': round(float(np.median(np.abs(la / lb - 1)) * 100), 1), 'correlation_brightness': round(float(np.corrcoef(la, lb)[0, 1]), 3)}
json.dump(out, open(os.path.join(OUT, 'sensors_check.json'), 'w'), indent=1); [print(k, v) for k, v in out.items()]
