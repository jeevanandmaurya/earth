"""Step 4: puts Overture and OpenStreetMap together: sums.npz (kind and square, number, amount), points for streets.py, tags.pkl (shares by country, town and value), turbines.pkl.
usage: THINGS_RAW=... python pipeline/thing_facts/gather.py        (needs the results of overture.py and osm.py)"""
import sys, os, glob, pickle, numpy as np, pandas as pd
from multiprocessing import Pool
from common import *
HUMPS = {'hump', 'bump', 'table', 'cushion', 'mini_bumps', 'raised_crosswalk', 'raised_table', 'dynamic_bump', 'speed_hump', 'speed_bump', 'speed_table', 'speed_cushion', 'double_dip'}
EAT = {'restaurant', 'bar', 'pub', 'fast_food', 'ice_cream', 'biergarten', 'food_court'}
TOPIC = dict(speed_hump=['traffic_calming', 'surface'], traffic_calming=['traffic_calming'], advertising=['advertising'], billboard=['support', 'luminous', 'lit', 'sides'], kiosk=['kiosk', 'building'], surveillance=['surveillance:type', 'camera:type', 'camera:mount'], street_cabinet=['street_cabinet', 'utility'], clock=['display', 'support'], flagpole=['flag:type'], telephone=['booth', 'covered'],
    worship=['religion', 'denomination', 'building'], castle=['castle_type'], monument=['material'], memorial=['memorial'], water_well=['pump', 'drinking_water'], chimney=['material'], lighthouse=['building:material', 'colour'], wayside_shrine=['religion', 'denomination', 'material'], wayside_cross=['material'], hunting_stand=['hunting_stand', 'shelter'], oil_pump=['petroleum_well'], windmill=['windmill:type'], supermarket=['brand'], fuel=['brand'], marketplace=['covered'])
def kinds(t):   # what one OpenStreetMap thing is
    g = t.get; m, a, h = g('man_made'), g('amenity'), g('historic'); o = []; s = g('outdoor_seating', 'no')
    if 'traffic_calming' in t and g('traffic_calming') != 'no': o.append('traffic_calming'); any(v in HUMPS for v in g('traffic_calming').split(';')) and o.append('speed_hump')
    if a in ('telephone', 'clock', 'fuel', 'marketplace', 'townhall', 'hunting_stand'): o.append(a)
    if a == 'kiosk' or g('shop') == 'kiosk': o.append('kiosk')
    if g('shop') == 'supermarket': o.append('supermarket')
    if s != 'no': o += ['cafe_outdoor'] if a == 'cafe' else ['restaurant_outdoor'] if a in EAT else []
    if 'advertising' in t and g('advertising') != 'no': o.append('advertising'); o += {'billboard': ['billboard'], 'column': ['advertising_column']}.get(g('advertising'), [])
    if m in ('flagpole', 'street_cabinet', 'water_well', 'windmill', 'windpump', 'chimney', 'lighthouse'): o.append(m)
    if m == 'surveillance' and g('surveillance:type', 'camera') not in ('guard', 'gunshot_detector'): o.append('surveillance')
    if m == 'petroleum_well': o.append('oil_pump')
    if a == 'place_of_worship': o.append('worship'); g('religion') in FAITHS and o.append('worship:' + g('religion'))
    if h in ('ruins', 'monument', 'memorial', 'wayside_cross', 'wayside_shrine'): o.append(h)
    if h in ('castle', 'fort'): o.append('castle')
    if m == 'cross' and h != 'wayside_cross': o.append('wayside_cross')
    if m in ('beehive', 'apiary') or g('landuse') == 'apiary' or g('craft') == 'beekeeper': o.append('beehive')
    return o
def osm(i):
    P = {}; R = []; G = {}
    if REF is None: ref, xy = None, None
    for f in F[i::8]:
        for l in open(f, encoding='utf8', errors='replace', newline='\n'):
            c = l.rstrip('\n').split('\t')
            if c[0] == 'r': continue
            t = dict(x.split('=', 1) for x in c[4].split('\x1f') if '=' in x); k = kinds(t)
            if not k: continue
            if c[0] == 'w': j = np.searchsorted(REF, int(c[2])); 
            if c[0] == 'w' and (j >= len(REF) or REF[j] != int(c[2])): continue
            la, lo = XY[j] if c[0] == 'w' else (float(c[2]), float(c[3])); n = len(R); q = [KID[x] for x in k]; tp = [(x, y, t[y][:60]) for x in k for y in TOPIC.get(x, []) if y in t]; R.append((lo, la, q, tp))
    kd = np.array([k for r in R for k in r[2]]); rw = np.repeat(np.arange(len(R)), [len(r[2]) for r in R]); lon = np.array([r[0] for r in R]); lat = np.array([r[1] for r in R]); sq = cell(lon, lat); town = npy('town').ravel()[sq] > 0; land = npy('country').ravel()[sq]
    for j, r in enumerate(R):
        for x, y, v in r[3]: G[x, y, int(land[j]), bool(town[j]), v] = G.get((x, y, int(land[j]), bool(town[j]), v), 0) + 1
    j = town[rw] & (kd < len(A)); return kd * (H * W) + sq[rw], (kd[j].astype(np.uint8), np.round(lon[rw[j]] * 1e7).astype(np.int32), np.round(lat[rw[j]] * 1e7).astype(np.int32)), G
if __name__ == '__main__':
    F = sorted(glob.glob(f'{RAW}/osm/[wn]*.tsv')); r = [l.split(b'\t') for f in F if '/n' in f for l in open(f, 'rb') if l[:1] == b'r']; REF = np.array([int(x[1]) for x in r]); XY = np.array([(float(x[2]), float(x[3])) for x in r]); o = np.argsort(REF); REF, XY = REF[o], XY[o]; print(len(REF), 'places of ways', flush=True)
    U, N, M, PT, TG, WT, CL = [], [], [], [], [], [], []
    with Pool(4) as p:
        for key, pts, G in p.imap_unordered(osm, range(8)): u, n = np.unique(key, return_counts=True); U.append(u); N.append(n); M.append(np.zeros(len(u))); PT.append(pts); TG.append(pd.Series(G))
    CAB = KID['street_cabinet']
    for kind in ('infrastructure', 'land_use', 'land'):
        for f in glob.glob(f'{RAW}/{kind}/*.pkl'):
            d = pickle.load(open(f, 'rb'))
            if d is None: continue
            u, n, m, pts, G, w, c = d; j = u // (H * W) != CAB; U.append(u[j]); N.append(n[j]); M.append(m[j]); j = pts[0] != CAB; PT.append([x[j] for x in pts]); TG.append(G)      # street cabinets: OpenStreetMap has more of them
            if w is not None: WT.append(w)
            if c is not None: CL.append(c)
    U, N, M = map(np.concatenate, (U, N, M)); u, inv = np.unique(U, return_inverse=True); np.savez(f'{RAW}/sums.npz', key=u, n=np.bincount(inv, N).astype(np.int64), m=np.bincount(inv, M)); print(len(u), 'sums', flush=True)
    G = pd.concat(TG); G.index = pd.MultiIndex.from_tuples(G.index, names=['cls', 'key', 'c', 'town', 'val']); G.groupby(level=[0, 1, 2, 3, 4]).sum().to_pickle(f'{RAW}/tags.pkl'); pd.concat(WT, ignore_index=True).to_pickle(f'{RAW}/turbines.pkl')
    k, lo, la = (np.concatenate([p[i] for p in PT]) for i in range(3)); x = (lo / 1e7 + 180) * 2000; y = (la / 1e7 + 90) * 2000; fx, fy = np.floor(x), np.floor(y); key = fy.astype(np.uint64) * np.uint64(720000) + fx.astype(np.uint64); o = np.argsort(key, kind='stable')
    np.save(f'{RAW}/p_key.npy', key[o]); np.save(f'{RAW}/p_off.npy', np.stack([x - fx, y - fy], 1)[o].astype(np.float32)); np.save(f'{RAW}/p_kind.npy', k[o]); np.save(f'{RAW}/p_row.npy', np.searchsorted(key[o], np.arange(360002, dtype=np.uint64) * np.uint64(720000)).astype(np.int64)); np.save(f'{RAW}/p_near.npy', np.full(len(k), 255, np.uint8)); print(len(k), 'points in towns')
