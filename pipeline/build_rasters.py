#!/usr/bin/env python3
"""Fuse open geodata into the compact base maps that seed the procedural engine.

    python3 pipeline/build_rasters.py RAW_DIR web/assets

Output
  base.bin          global 3600x1800 grids: height, relief, climate zone, water level + monthly temperature
  tiles/X_Y.bin     48x24 tiles of 7.5 deg, 21600x10800 equivalent: height residual, zone, water level, urban, rivers
  tiles/X_Y.webp    satellite colour for the same tile (July)
  season_N.webp     4 seasonal global colour maps;  night.webp  city lights
Everything binary is gzip'd little-endian. See docs/DATA.md for the byte layout.
"""
import sys, os, json, gzip, struct, math
import numpy as np, cv2, netCDF4
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT + '/tiles', exist_ok=True)
W, H = 21600, 10800            # fine grid, 1 arc-minute
BW, BH = 3600, 1800            # base grid, 6 arc-minutes
T, TX, TY, B = 450, 48, 24, 2  # tile size, tile counts, border
DRY = -32000
def p(f): return os.path.join(RAW, f)
def log(*a): print(*a, flush=True)
def compand(h):
    if h.shape[0] > 4000: return np.concatenate([compand(x) for x in np.array_split(h, 12)])
    return np.round(np.sign(h) * np.sqrt(np.abs(h)) * 8).astype(np.int16)

# ---------- elevation ----------
g8 = cv2.imread(p('gebco.png'), 0)
d = netCDF4.Dataset(p('etopo5.cdf')); r = np.array(d['ROSE'][:], np.float32)
r = np.roll(r[::-1], 2160, 1)                      # north up, -180..180, node registered
r = np.concatenate([r, r[:, :1]], 1)
mx = ((np.arange(W, dtype=np.float32) + .5) / W * 4320)
my = ((np.arange(H, dtype=np.float32) + .5) / H * 2160)
et = np.empty((H, W), np.float32)
for i in range(0, H, 900):                          # strips keep peak memory low
    et[i:i + 900] = cv2.remap(r, np.broadcast_to(mx, (900, W)).copy(), np.broadcast_to(my[i:i + 900, None], (900, W)).copy(), cv2.INTER_CUBIC)
log('etopo', et.min(), et.max())

# land fraction from the 30 arc-second GLOBE mask, in quarters
lf = np.load(p('land4.npy'))
land = lf > 2
S = 6400 / 255 * 1.012
h = np.empty((H, W), np.float32)                   # start from the smooth grid, stay inside the 8-bit bin
for i in range(0, H, 900):
    a_, b_ = max(0, i - 16), min(H, i + 916)
    q = g8[a_:b_].astype(np.float32) * S; lo_, hi_ = q - S / 2, q + S / 2; x = np.clip(et[a_:b_], lo_, hi_)
    for _ in range(4): x = np.clip(cv2.GaussianBlur(x, (0, 0), 1.0), lo_, hi_)
    h[i:i + 900] = x[i - a_:i - a_ + 900]
top = g8 >= 251                                    # the 8-bit source clips near 6400 m: rebuild a dome there
dt_ = cv2.distanceTransform(top.astype(np.uint8), cv2.DIST_L2, 3); h[top] = np.maximum(h[top], np.maximum(et[top], 6350 + 230 * dt_[top] ** .8)); del dt_
del q, top, lo_, hi_, g8, x

def rings(gj, tol=0):
    for f in json.load(open(p(gj)))['features']:
        g = f['geometry']
        if not g: continue
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        yield f['properties'], polys
def px(ring, w, hh, sh=4):
    a = np.asarray(ring, np.float64)[:, :2]
    return np.round(np.stack([(a[:, 0] + 180) / 360 * w - .5, (90 - a[:, 1]) / 180 * hh - .5], 1) * (1 << sh)).astype(np.int32)

# coast: force the zero crossing onto the shoreline (in strips; distances only matter near the coast)
sml = cv2.erode(cv2.resize(land.astype(np.uint8), (BW, BH), interpolation=cv2.INTER_AREA), None)
inl = (cv2.distanceTransform(sml, cv2.DIST_L2, 3) > 5).astype(np.uint8)
level = np.zeros((H, W), np.int16); nd = 0
for i in range(0, H, 900):
    a_, b_ = max(0, i - 100), min(H, i + 1000); sl = slice(i - a_, i - a_ + 900)
    L, E, F = land[a_:b_], et[a_:b_], lf[a_:b_]; x = h[i:i + 900].copy()
    dl = cv2.distanceTransform(L.astype(np.uint8), cv2.DIST_L2, 3)[sl]; do = cv2.distanceTransform((~L).astype(np.uint8), cv2.DIST_L2, 3)[sl]
    ii = np.clip(np.arange(a_, b_) // 6, 0, BH - 1); I = np.repeat(inl[ii], 6, 1).astype(bool)
    dp = L & (E < -5) & I; wide = (cv2.dilate(dp.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & L)[sl]
    dp, L, E, F = dp[sl], L[sl], E[sl], F[sl]
    x = np.where(L, np.maximum(x, np.minimum(2 + dl * 2.5, 12)), np.minimum(E, -np.minimum(2 + do * 5, 400) * np.minimum(1, do / 3 + .3)))
    e = ((L & (dl < 1.5)) | (~L & (do < 1.5))) & (np.abs(x) < 40); x[e] = (F[e] / 4. - .5) * 18
    x[dp] = E[dp]; h[i:i + 900] = x; level[i:i + 900][wide] = DRY; nd += int(dp.sum())
log('depressions px', nd); del land, lf, et, L, E, F, x, dl, do, e, dp, I

# lakes
mask = np.zeros((H, W), np.uint8); nl = 0
caspian = [(a, b) for a, b in rings('ne_10m_geography_marine_polys.geojson') if a.get('name') == 'Caspian Sea']
for props, polys in [*rings('ne_10m_lakes.geojson'), *caspian]:
    for poly in polys:
        o = px(poly[0], W, H); x0, y0 = np.maximum(o.min(0) // 16 - 3, 0); x1, y1 = o.max(0) // 16 + 4
        x1, y1 = min(x1, W), min(y1, H)
        if x1 - x0 < 1: continue
        sub = np.zeros((y1 - y0, x1 - x0), np.uint8)
        cv2.fillPoly(sub, [px(k, W, H) - np.array([x0, y0]) * 16 for k in poly], 1, shift=4)
        n = int(sub.sum())
        if n < 3: continue
        s = sub.astype(bool); hh = h[y0:y1, x0:x1]
        lv = float(np.median(hh[s])) if props.get('name') != 'Caspian Sea' else -28.
        if props.get('name') == 'Dead Sea': lv = -430.
        dt = cv2.distanceTransform(sub, cv2.DIST_L2, 3)
        hh[s] = lv - np.minimum(1.5 + dt[s] * 6, 120)
        rim = cv2.dilate(sub, np.ones((7, 7), np.uint8)).astype(bool) & ~s
        hh[rim] = np.maximum(hh[rim], lv + 3)
        wide = cv2.dilate(sub, np.ones((5, 5), np.uint8)).astype(bool)
        lsub = level[y0:y1, x0:x1]; near = wide & ((hh > lv - 200))
        lsub[near] = int(round(lv)) if round(lv) != 0 else 1
        nl += 1
log('lakes', nl)

# named summits: restore the real peak height the grids smooth away
np_ = 0
FIX = {'Mount Everest': (86.9250, 27.9881, 8849), 'K2': (76.5133, 35.8825, 8611), 'Kangchenjunga': (88.1475, 27.7025, 8586), 'Kānchenjunga': (88.1475, 27.7025, 8586)}  # surveyed positions
for f in json.load(open(p('peaks.geojson')))['features']:
    e = f['properties'].get('elevation') or 0; lon, lat = f['geometry']['coordinates'][:2]
    if f['properties'].get('name') in FIX: lon, lat, e = FIX[f['properties']['name']]
    if e < 1000: continue
    x, y = int((lon + 180) / 360 * W), int((90 - lat) / 180 * H)
    if not (6 < x < W - 6 and 6 < y < H - 6): continue
    w_ = h[y - 3:y + 4, x - 3:x + 4]; iy, ix = np.unravel_index(w_.argmax(), w_.shape)
    if f['properties'].get('name') not in FIX: y += iy - 3; x += ix - 3
    k = e - h[y, x]
    if 0 < k < 2500:
        yy, xx = np.mgrid[-2:3, -2:3]; h[y - 2:y + 3, x - 2:x + 3] += k * np.exp(-(xx ** 2 + yy ** 2) / 2.6); np_ += 1
log('peaks raised', np_, 'max', h.max())

# relief: standard deviation in an ~20 km window
rel = np.empty((BH, BW), np.float32)
for i in range(0, H, 900):
    a_, b_ = max(0, i - 12), min(H, i + 912); f = np.maximum(h[a_:b_], 0); a = cv2.blur(f, (11, 11)); v = np.sqrt(np.maximum(cv2.blur(f * f, (11, 11)) - a * a, 0))
    rel[i // 6:i // 6 + 150] = cv2.resize(v[i - a_:i - a_ + 900], (BW, 150), interpolation=cv2.INTER_AREA)
relief = np.clip(np.sqrt(rel) * 6, 0, 255).astype(np.uint8); del f, a, v, rel

base_h = cv2.resize(h, (BW, BH), interpolation=cv2.INTER_AREA)
bl = cv2.resize(level, (BW, BH), interpolation=cv2.INTER_NEAREST)
bc = compand(base_h); deep = bc < -200; bc[deep] = (bc[deep] // 4) * 4

# ---------- climate zones ----------
k = np.array(Image.open(p('kg/kgcpy/kmz_int_reshape.png')))
def fill(kk):
    _, lab = cv2.distanceTransformWithLabels((kk == 32).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    lut = np.zeros(lab.max() + 1, np.uint8); s = kk != 32; lut[lab[s]] = kk[s]; return lut[lab]
kb = fill(cv2.resize(k, (BW, BH), interpolation=cv2.INTER_NEAREST))
kf = fill(cv2.resize(k, (W // 2, H // 2), interpolation=cv2.INTER_NEAREST))

# ---------- cities ----------
urb = np.zeros((H // 2, W // 2), np.uint8)
for _, polys in rings('ne_10m_urban_areas.geojson'):
    for poly in polys: cv2.fillPoly(urb, [px(c, W // 2, H // 2) for c in poly], 255, shift=4)
urb = cv2.GaussianBlur(urb, (0, 0), .8)

# ---------- monthly temperature reduced to sea level (0.5 C steps, int8) ----------
t = netCDF4.Dataset(p('t2m.nc')); T2 = np.array(t['T2M'][:], np.float32) - 273.15
la, lo = np.array(t['lat'][:]), np.array(t['lon'][:])
if la[0] < la[-1]: T2 = T2[:, ::-1]
T2 = np.roll(T2, 256, 2)
hb = cv2.resize(np.maximum(base_h, 0), (512, 256), interpolation=cv2.INTER_AREA)
hb = cv2.GaussianBlur(hb, (0, 0), 1.0)
T0 = T2 + .0062 * hb
temp = np.clip(np.round(np.stack([cv2.resize(cv2.GaussianBlur(x, (0, 0), .8), (360, 180), interpolation=cv2.INTER_AREA) for x in T0]) * 2), -127, 127).astype(np.int8)
log('temp range', temp.min() / 2, temp.max() / 2)

def d16(a):  # horizontal delta, split into byte planes
    a = a.astype(np.int16); x = a.copy(); x[:, 1:] = a[:, 1:] - a[:, :-1]
    b = x.view(np.uint8).reshape(-1, 2); return b[:, 0].tobytes() + b[:, 1].tobytes()
def d8(a): x = a.copy(); x[:, 1:] = a[:, 1:] - a[:, :-1]; return x.tobytes()
def save(name, b):
    with open(f'{OUT}/{name}', 'wb') as f: f.write(gzip.compress(b, 9, mtime=0))
save('base.bin', d16(bc) + d8(relief) + d8(kb) + d16(bl) + temp.tobytes())
log('base', os.path.getsize(OUT + '/base.bin'))

# ---------- rivers ----------
rv = [[] for _ in range(TX * TY)]
wid = {0: 1500, 1: 1100, 2: 750, 3: 380, 4: 260, 5: 180, 6: 130, 7: 95, 8: 75, 9: 60, 10: 45, 11: 35, 12: 30}
for f in json.load(open(p('ne_10m_rivers_lake_centerlines_scale_rank.geojson')))['features']:
    g, pr = f['geometry'], f['properties']
    if not g or 'Lake' in (pr.get('featurecla') or ''): continue
    w = wid.get(int(pr.get('scalerank') or 9), 50)
    for ln in (g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]):
        a = np.asarray(ln)[:, :2]; u = (a[:, 0] + 180) / 7.5; v = (90 - a[:, 1]) / 7.5; M = .04
        for tx in range(max(0, int(u.min() - M)), min(TX - 1, int(u.max() + M)) + 1):
            for ty in range(max(0, int(v.min() - M)), min(TY - 1, int(v.max() + M)) + 1):
                lu, lv = u - tx, v - ty
                s0 = (np.maximum(lu[1:], lu[:-1]) > -M) & (np.minimum(lu[1:], lu[:-1]) < 1 + M) & (np.maximum(lv[1:], lv[:-1]) > -M) & (np.minimum(lv[1:], lv[:-1]) < 1 + M)
                i = 0
                while i < len(s0):
                    if not s0[i]: i += 1; continue
                    j = i
                    while j < len(s0) and s0[j]: j += 1
                    pts = np.clip(np.round((np.stack([lu[i:j + 1], lv[i:j + 1]], 1) + 1) * 21845), 0, 65535).astype(np.uint16)
                    rv[ty * TX + tx].append(struct.pack('<HH', w, len(pts)) + pts.tobytes()); i = j

# real highways and railways share the river format: bit 15 of the width marks a road, bit 14 a railway
def lines(gj, flag, width):
    for f in json.load(open(p(gj)))['features']:
        g, pr = f['geometry'], f['properties']
        if not g: continue
        w = width(pr)
        if not w: continue
        for ln in (g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]):
            a = np.asarray(ln, np.float64)[:, :2]
            if len(a) < 2: continue
            u = (a[:, 0] + 180) / 7.5; v = (90 - a[:, 1]) / 7.5; M = .004
            for tx in range(max(0, int(u.min() - M)), min(TX - 1, int(u.max() + M)) + 1):
                for ty in range(max(0, int(v.min() - M)), min(TY - 1, int(v.max() + M)) + 1):
                    lu, lv = u - tx, v - ty
                    s0 = (np.maximum(lu[1:], lu[:-1]) > -M) & (np.minimum(lu[1:], lu[:-1]) < 1 + M) & (np.maximum(lv[1:], lv[:-1]) > -M) & (np.minimum(lv[1:], lv[:-1]) < 1 + M); i = 0
                    while i < len(s0):
                        if not s0[i]: i += 1; continue
                        j = i
                        while j < len(s0) and s0[j]: j += 1
                        pts = np.clip(np.round((np.stack([lu[i:j + 1], lv[i:j + 1]], 1) + 1) * 21845), 0, 65535).astype(np.uint16)
                        rv[ty * TX + tx].append(struct.pack('<HH', flag | w, len(pts)) + pts.tobytes()); i = j
lines('ne_10m_roads.geojson', 0x8000, lambda q: 0 if 'Ferry' in (q.get('type') or '') else 26 if int(q.get('expressway') or 0) or q.get('type') == 'Major Highway' else 13)
lines('ne_10m_railroads.geojson', 0x4000, lambda q: 8)

# ---------- tiles ----------
up = cv2.resize(bc.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR); np.round(up, out=up); up = up.astype(np.int16)
# cv2 INTER_LINEAR clamps at the date line; wrap those columns by hand
seam = np.concatenate([bc[:, -4:], bc[:, :4]], 1).astype(np.float32); sw = np.round(cv2.resize(seam, (48, H), interpolation=cv2.INTER_LINEAR)).astype(np.int16)
up[:, :12] = sw[:, 24:36]; up[:, -12:] = sw[:, 12:24]
import ctypes, subprocess
subprocess.run(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-o', '/tmp/wavelet.so', os.path.join(os.path.dirname(__file__), 'wavelet.c')], check=True)
WV = ctypes.CDLL('/tmp/wavelet.so'); WV.encode.restype = ctypes.c_size_t; WB = np.empty(2_000_000, np.uint8)
def wave(a):
    a = np.ascontiguousarray(a, np.int16); n = WV.encode(a.ctypes.data_as(ctypes.c_void_p), a.shape[0], WB.ctypes.data_as(ctypes.c_void_p)); return WB[:n].tobytes()
res = np.empty((H, W), np.int16)                    # residual against the base grid, faded out in the deep sea
for i in range(0, H, 900):
    u_ = up[i:i + 900]; res[i:i + 900] = np.round((compand(h[i:i + 900]) - u_) * np.clip((u_ + 260) / 80., 0, 1))
del up
col = cv2.imread(p('bm_Summer.jpg')); log('colour', col.shape)
have = []; sz = [0, 0]
def cut(a, ty, tx, n, b):
    yy = np.clip(np.arange(ty * n - b, ty * n + n + b), 0, a.shape[0] - 1); xx = np.arange(tx * n - b, tx * n + n + b) % a.shape[1]
    return a[yy[:, None], xx]
for ty in range(TY):
    for tx in range(TX):
        shelf = (cut(h, ty, tx, T, 0) > -180).mean() > .0005
        if not shelf: have.append(0); continue
        have.append(1); rr = b''.join(rv[ty * TX + tx])
        wv = wave(cut(res, ty, tx, T, B)); b = d8(cut(kf, ty, tx, T // 2, 1)) + d16(cut(level[::2, ::2], ty, tx, T // 2, 1)) + d8(cut(urb, ty, tx, T // 2, 1)) + struct.pack('<I', len(rr)) + rr
        b = gzip.compress(b, 9, mtime=0); open(f'{OUT}/tiles/{tx}_{ty}.bin', 'wb').write(struct.pack('<I', len(wv)) + wv + b); sz[0] += os.path.getsize(f'{OUT}/tiles/{tx}_{ty}.bin')
        c = cut(col, ty, tx, T, 1)
        cv2.imwrite(f'{OUT}/tiles/{tx}_{ty}.webp', c, [cv2.IMWRITE_WEBP_QUALITY, 94 if ty > 2 and ty < 20 else 75]); sz[1] += os.path.getsize(f'{OUT}/tiles/{tx}_{ty}.webp')
log('tiles', sum(have), 'bin MB', sz[0] / 1e6, 'webp MB', sz[1] / 1e6)

# ---------- global colour ----------
sm = cv2.resize(col, (4096, 2048), interpolation=cv2.INTER_AREA)
for i, s in enumerate(['Winter', 'Spring', None, 'Fall']):
    im = sm if s is None else cv2.imread(p(f'bm_{s}.jpg'))
    cv2.imwrite(f'{OUT}/season_{i}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 86])
cv2.imwrite(f'{OUT}/night.webp', cv2.resize(cv2.imread(p('night.jpg')), (4096, 2048), interpolation=cv2.INTER_CUBIC), [cv2.IMWRITE_WEBP_QUALITY, 80])

st = [[round(f['geometry']['coordinates'][0], 2), round(f['geometry']['coordinates'][1], 2), f['properties']['mag'], round(float(f['properties']['bv'] or 0), 2)] for f in json.load(open(p('stars.json')))['features']]
pl = [[q['properties']['name'], round(q['geometry']['coordinates'][1], 4), round(q['geometry']['coordinates'][0], 4), int(q['properties'].get('pop_max') or 0)] for q in json.load(open(p('ne_10m_populated_places_simple.geojson')))['features']]
pl.sort(key=lambda a: -a[3])
pk = [[q['properties']['name'], round(q['geometry']['coordinates'][1], 4), round(q['geometry']['coordinates'][0], 4), int(q['properties']['elevation'])] if q['properties']['name'] not in FIX else [q['properties']['name'], FIX[q['properties']['name']][1], FIX[q['properties']['name']][0], FIX[q['properties']['name']][2]] for q in json.load(open(p('peaks.geojson')))['features'] if q['properties'].get('name') and (q['properties'].get('elevation') or 0) > 0]
json.dump({'tiles': ''.join(map(str, have)), 'stars': st, 'places': pl, 'peaks': pk}, open(OUT + '/index.json', 'w'), separators=(',', ':'), ensure_ascii=False)
np.save('/tmp/h.npy', h[::6, ::6]); log('done')
