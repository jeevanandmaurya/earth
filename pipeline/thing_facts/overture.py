"""Step 2: what stands where, from the base theme of Overture Maps. Leaves counts (kind, square, number, amount), the points in towns and the tags that tell kinds apart.
usage: THINGS_RAW=... python pipeline/thing_facts/overture.py infrastructure|land_use|land [share of the work, for a trial]        about 5 minutes each with 4 cores
Overture Maps Foundation (base theme, ODbL): from OpenStreetMap contributors."""
import sys, os, pickle, time, numpy as np, pandas as pd, pyarrow as pa, pyarrow.compute as pc
from multiprocessing import Pool
from common import *
SAME = dict(power_pole=['utility_pole', 'power_pole'], utility_pole=['utility_pole'], communication_pole=['utility_pole'], grave_yard=['cemetery'], railway_halt=['railway_station'], cooling=['cooling_tower'], greenhouse_horticulture=['greenhouse'], communication_tower=['comm_tower'], observation=['watchtower'], generator=[], plant=[], recreation_ground=[])
TOPICS = dict(power_tower=['design', 'structure', 'material', 'line_attachment'], power_pole=['design', 'structure', 'material', 'line_attachment'], utility_pole=['material'], traffic_signals=['traffic_signals', 'traffic_signals:direction'], crossing=['crossing', 'crossing:markings', 'crossing:signals', 'crossing:island', 'kerb'], bench=['material', 'backrest', 'colour'],
    street_lamp=['lamp_mount', 'support', 'lamp_type', 'light:method', 'light:colour'], fence=['fence_type', 'material'], wall=['wall', 'material'], bollard=['bollard', 'material'], bus_stop=['shelter', 'bench', 'bin'], fire_hydrant=['fire_hydrant:type', 'colour'], post_box=['post_box:type', 'colour'], bicycle_parking=['bicycle_parking'], waste_basket=['material', 'colour'], recycling=['recycling_type'],
    vending_machine=['vending'], parking=['parking'], communication_tower=['man_made', 'tower:construction'], mobile_phone_tower=['man_made', 'tower:construction'], storage_tank=['content', 'material'], silo=['content', 'material'], guard_rail=['material'], street_cabinet=['utility'], gate=['material'], tree=['leaf_type', 'leaf_cycle', 'genus', 'species', 'denotation'], tree_row=['leaf_type', 'genus', 'species'], pitch=['surface', 'sport'], cemetery=['religion', 'denomination'], greenfield=[])
POINTS = np.array([k in A and k not in LINES and k not in ('bus_stop_shelter', 'bus_stop_no_shelter', 'parking') for k in KINDS])
def tags(t, keys):   # rows and values of the wanted keys
    m = t['source_tags'].combine_chunks(); m = pa.concat_arrays(m.chunks) if isinstance(m, pa.ChunkedArray) else m; o = m.offsets.to_numpy(); K = m.keys.slice(o[0], o[-1] - o[0]); V = m.items.slice(o[0], o[-1] - o[0]); j = np.nonzero(pc.is_in(K, value_set=pa.array(sorted(keys))).to_numpy(zero_copy_only=False))[0]
    row = np.repeat(np.arange(len(m), dtype=np.int64), np.diff(o))[j]; j = pa.array(j); return pd.DataFrame(dict(row=row, key=K.take(j).to_numpy(zero_copy_only=False), val=V.take(j).to_numpy(zero_copy_only=False)))
def wkb(t): g = pc.cast(t['geometry'], pa.large_binary()).combine_chunks(); g = pa.concat_arrays(g.chunks) if isinstance(g, pa.ChunkedArray) else g; b = g.buffers(); o = np.frombuffer(b[1], np.int64)[g.offset:g.offset + len(g) + 1]; return b[2], o
def work(a):
    n, kind, p, rgs = a; f = f'{RAW}/{kind}/{n}.pkl'
    if os.path.exists(f): return n
    import ctypes; C_ = ctypes; land = kind == 'land'; t = read(p, rgs, ['class', 'source_tags'] + (['bbox.xmin', 'bbox.xmax', 'bbox.ymin', 'bbox.ymax'] if land else ['geometry']))
    if land: t = t.filter(pc.is_in(t['class'], value_set=pa.array(['tree', 'tree_row'])))
    N = len(t)
    if not N: pickle.dump(None, open(f, 'wb')); return n
    if land: b = [pc.struct_field(t['bbox'], k).to_numpy().astype(float) for k in ('xmin', 'xmax', 'ymin', 'ymax')]; lon, lat = (b[0] + b[1]) / 2, (b[2] + b[3]) / 2; ln = np.hypot((b[1] - b[0]) * np.cos(np.radians(lat)), b[3] - b[2]) * 111195; area = np.zeros(N); dim = np.zeros(N)
    else: b, o = wkb(t); out = np.empty((N, 5)); clib().measure(C_.c_void_p(b.address), o.ctypes.data_as(C_.c_void_p), C_.c_int64(N), out.ctypes.data_as(C_.c_void_p)); ln, area, lon, lat, dim = out.T
    cl = t['class'].combine_chunks(); cl = pa.concat_arrays(cl.chunks) if isinstance(cl, pa.ChunkedArray) else cl; cl = pc.fill_null(cl.cast(pa.string()), '-').dictionary_encode(); names = cl.dictionary.to_pylist(); cl = cl.indices.to_numpy(); sq = cell(lon, lat); town = npy('town').ravel()[sq] > 0; land_ = npy('country').ravel()[sq]
    want = set(sum(TOPICS.values(), [])) | {'generator:source', 'plant:source', 'height:hub', 'rotor:diameter', 'generator:output:electricity', 'height', 'generator:type', 'area'}; T = tags(t, want); T['cls'] = np.array(names, object)[cl[T.row]]; R = []    # rows of (row numbers, kind)
    add = lambda k, rows: R.append((KID[k], np.asarray(rows, np.int64)))
    for i, c in enumerate(names):
        for k in SAME.get(c, [c] if c in KID and c != 'crossing' or c == 'crossing' else []): add(k, np.nonzero(cl == i)[0])
    has = lambda c, k, v=None: T.row[(T.cls == c) & (T.key == k) & (T.val.isin(v) if v else True)].to_numpy()
    add('bus_stop_shelter', has('bus_stop', 'shelter', ['yes'])); add('bus_stop_no_shelter', has('bus_stop', 'shelter', ['no'])); add('wind_turbine', has('generator', 'generator:source', ['wind'])); add('solar_field', has('plant', 'plant:source', ['solar']))
    s = T[(T.cls == 'pitch') & (T.key == 'sport')]
    if len(s): s = s.assign(val=s.val.str.split(';')).explode('val'); s['val'] = s.val.str.strip(); [add('pitch:' + k, g.row.unique()) for k, g in s.groupby('val') if k in SPORTS]
    m = T[T.cls.isin(['communication_tower', 'mobile_phone_tower']) & (T.key == 'man_made') & (T.val == 'mast')].row.to_numpy(); add('comm_mast', m)
    kd = np.concatenate([np.full(len(r), k, np.int64) for k, r in R]); rw = np.concatenate([r for _, r in R]); isline = np.isin(kd, [KID[k] for k in LINES]); amount = np.where(isline, ln[rw], area[rw])
    if (dim[rw][isline] == 2).any(): fat = T.row[(T.key == 'area') & (T.val == 'yes')]; amount[isline & np.isin(rw, fat)] /= 2      # an area drawn round a thick wall: the wall is half as long as its outline
    key = kd * (H * W) + sq[rw]; u, inv = np.unique(key, return_inverse=True); cnt = np.bincount(inv, minlength=len(u)); am = np.bincount(inv, amount, len(u))
    j = POINTS[kd] & town[rw]; pts = (kd[j].astype(np.uint8), np.round(lon[rw[j]] * 1e7).astype(np.int32), np.round(lat[rw[j]] * 1e7).astype(np.int32))
    T['c'] = land_[T.row]; T['town'] = town[T.row]; ok = np.zeros(len(T), bool)
    for c, ks in TOPICS.items(): ok |= ((T.cls == c) & T.key.isin(ks)).to_numpy()
    G = T[ok]; G = G.assign(val=G.val.str.slice(0, 60)).groupby(['cls', 'key', 'c', 'town', 'val'], observed=True).size(); w = T[T.row.isin(has('generator', 'generator:source', ['wind'])) & (T.cls == 'generator')]
    w = w.drop_duplicates(['row', 'key']).pivot(index='row', columns='key', values='val') if len(w) else None
    if w is not None: w['c'] = land_[w.index]
    pickle.dump((u, cnt, am, pts, G, w, pd.crosstab(np.array(names, object)[cl], land_).stack() if not land else None), open(f + '.part', 'wb')); os.rename(f + '.part', f); return n
if __name__ == '__main__':
    kind = sys.argv[1]; every = int(sys.argv[2]) if len(sys.argv) > 2 else 1; os.makedirs(f'{RAW}/{kind}', exist_ok=True); clib(); J = parts('base', kind, 8); t0 = time.time(); J = [(i, kind, p, r) for i, (p, r) in enumerate(J)][::every]
    with Pool(int(os.environ.get('JOBS', 6)), maxtasksperchild=40) as pool:
        for k, _ in enumerate(pool.imap_unordered(work, J)):
            if k % 50 == 0 or k == len(J) - 1: print(kind, k + 1, 'of', len(J), round(time.time() - t0), 's', flush=True)
