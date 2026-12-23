#!/usr/bin/env python3
"""Paint the ground atlas (rock class, zones, glaciers) and append it, with volcanoes and reefs, to base.bin.

    python3 pipeline/build_forms.py RAW_DIR web/assets        (after build_rasters.py; takes about 30 s, 1 GB)

RAW_DIR needs, from Natural Earth: ne_10m_geography_regions_polys, ne_10m_playas, ne_10m_reefs, ne_10m_glaciated_areas
(.geojson), and volcano_db.csv (NOAA / Smithsonian list, from the plotly/datasets repository). Safe to run again: an older
atlas at the end of base.bin is replaced. Byte layout: docs/DATA.md.
"""
import sys, os, json, gzip, struct, csv
import numpy as np, cv2, yaml
RAW, OUT = sys.argv[1], sys.argv[2]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BW, BH = 3600, 1800; CORE = BW * BH * 6 + 12 * 360 * 180            # bytes written by build_rasters.py
def gj(n): return json.load(open(f'{RAW}/{n}.geojson'))['features']
def tree(n): return yaml.safe_load(open(f'{ROOT}/data/{n}.yaml'))
def polys(g): return [] if not g else g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
def px(ring, w, h): a = np.asarray(ring, np.float64)[:, :2]; return np.round(np.stack([(a[:, 0] + 180) / 360 * w - .5, (90 - a[:, 1]) / 180 * h - .5], 1) * 16).astype(np.int32)
def ring(r): return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]] if len(r) == 4 and not isinstance(r[0], list) else r
regions = {}
for f in gj('ne_10m_geography_regions_polys'):
    q = {k.lower(): v for k, v in f['properties'].items()}
    for n in {q.get('name_en'), q.get('name')}:
        if n: regions.setdefault(n.strip().lower(), []).extend(polys(f['geometry']))
missing = []
def paint(img, where, value):
    before = img == value
    for n in where.get('regions', []):
        if n.lower() not in regions: missing.append(n)
        for p in regions.get(n.lower(), []): cv2.fillPoly(img, [px(k, BW, BH) for k in p], value, shift=4)
    for r in where.get('rings', {}).values(): cv2.fillPoly(img, [px(ring(r), BW, BH)], value, shift=4)
rock = np.zeros((BH, BW), np.uint8); names = list(tree('geosphere/rocks').items())
for i, (n, r) in enumerate(names): paint(rock, r.get('where', {}), i)
iced = np.zeros_like(rock); paint(iced, tree('cryosphere/ice')['last_glacial']['where'], 1); rock |= iced << 4
zone = np.zeros_like(rock)
for i, (n, z) in enumerate(tree('geosphere/zones').items()):
    paint(zone, z['where'], i + 1)
    if z['where'].get('playas'):
        for f in gj('ne_10m_playas'):
            for p in polys(f['geometry']): cv2.fillPoly(zone, [px(k, BW, BH) for k in p], i + 1, shift=4)
print('unknown regions:', missing); assert not missing or '--loose' in sys.argv
ice = np.zeros((BH * 6, BW * 6), np.uint8)
for f in gj('ne_10m_glaciated_areas'):
    for p in polys(f['geometry']): cv2.fillPoly(ice, [px(k, BW * 6, BH * 6) for k in p], 255, shift=4)
ice = cv2.resize(ice, (BW, BH), interpolation=cv2.INTER_AREA); ice = (np.round(ice / 255 * 31) * 8).clip(0, 255).astype(np.uint8)
def d8(a): x = a.copy(); x[:, 1:] = a[:, 1:] - a[:, :-1]; return x.tobytes()
KIND = lambda t: 1 if 'hield' in t else 2 if 'aldera' in t else 3 if any(k in t.lower() for k in ('cinder', 'scoria', 'tuff', 'cone', 'maar')) else 0 if any(k in t for k in ('trato', 'omplex', 'ompound', 'omma')) else None
vol = {}
for v in csv.DictReader(open(f'{RAW}/volcano_db.csv', encoding='latin1')):
    k = KIND(v['Type'])
    try: e = float(v['Elev'])
    except ValueError: continue
    if k is None or 'ubmarine' in v['Type'] or e < 60: continue
    vol[(v['Latitude'], v['Longitude'])] = (float(v['Latitude']), float(v['Longitude']), e, k)
vol = np.array(sorted(vol.values()), np.float32)
body = b''; nr = 0
for f in gj('ne_10m_reefs'):
    a = np.asarray(f['geometry']['coordinates'], np.float64)[:, :2]; q = np.round(a * 1e4).astype(np.int64)
    if len(q) < 2: continue
    per = np.hypot(*np.diff(a, axis=0).T).sum(); closed = np.hypot(*(a[0] - a[-1])) < .35 * per and len(a) > 5
    d = np.diff(q, axis=0); assert np.abs(d).max() < 32768; nr += 1
    body += struct.pack('<HHii', len(q), int(closed), *q[0].tolist()) + d.astype('<i2').tobytes()
atlas = d8(rock) + d8(zone) + d8(ice) + struct.pack('<II', len(vol), nr) + vol.astype('<f4').tobytes() + body
b = gzip.decompress(open(f'{OUT}/base.bin', 'rb').read())[:CORE]; assert len(b) == CORE
open(f'{OUT}/base.bin', 'wb').write(gzip.compress(b + atlas, 9, mtime=0))
print('rock share', {n: round(float((rock % 16 == i).mean()), 3) for i, (n, _) in enumerate(names)}, 'zone', (zone > 0).mean().round(4), 'iced', iced.mean().round(3), 'glacier', (ice > 0).mean().round(4))
print('volcanoes', len(vol), 'reefs', nr, 'atlas gz KB', len(gzip.compress(atlas, 9)) // 1024, 'base.bin KB', os.path.getsize(f'{OUT}/base.bin') // 1024)
