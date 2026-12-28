"""Step 6: how buildings look: the few that carry a roof shape, material, colour or number of floors, counted by country and use.
usage: THINGS_RAW=... python pipeline/thing_facts/buildings.py [share of the work, for a trial]
Overture Maps, buildings/building (ODbL): only parts of the file that hold any of these tags have their places read. Greenhouses are measured in the same pass, for the parts of the file that hold any."""
import sys, os, time, pickle, ctypes as T, numpy as np, pandas as pd, pyarrow as pa, pyarrow.compute as pc
from multiprocessing import Pool
from common import *
STYLE = ['roof_shape', 'roof_material', 'roof_color', 'facade_material', 'facade_color', 'num_floors']
USE = {c: u for u, l in dict(house='house detached semidetached_house semi terrace bungalow cabin hut farm static_caravan stilt_house trullo allotment_house ger houseboat dwelling_house', flats='apartments dormitory', commercial='commercial retail office supermarket kiosk hotel shop bank mall', industrial='industrial warehouse factory manufacture hangar storage_tank silo works',
    religious='church cathedral chapel mosque temple synagogue shrine monastery religious presbytery wayside_shrine', farm='barn farm_auxiliary cowshed stable sty greenhouse agricultural glasshouse slurry_tank').items() for c in l.split()}
BY = dict(commercial='commercial', industrial='industrial', religious='religious', agricultural='farm')      # by subtype where the class says nothing; residential without a class stays 'home': house or flats, nobody knows
def work(a):
    n, p, rgs = a; f = f'{RAW}/buildings/{n}.pkl'
    if os.path.exists(f): return n
    t = read(p, rgs, STYLE + ['subtype', 'class']); any_ = None
    for s in STYLE: v = pc.is_valid(t[s]); any_ = v if any_ is None else pc.or_(any_, v)
    any_ = np.asarray(any_); cl = t['class']; gh = pc.fill_null(pc.is_in(cl.cast(pa.string()), value_set=pa.array(['greenhouse', 'glasshouse'])), False).to_numpy(); out = []; green = []; import pyarrow.parquet as pq
    m = pq.ParquetFile(p, filesystem=s3()).metadata; size = np.array([m.row_group(r).num_rows for r in rgs]); at = np.r_[0, np.cumsum(size)]; hs = [any_[at[i]:at[i + 1]].any() for i in range(len(rgs))]; hg = [gh[at[i]:at[i + 1]].any() for i in range(len(rgs))]
    if any(hs):
        r = [rgs[i] for i in range(len(rgs)) if hs[i]]; row = np.concatenate([np.arange(at[i], at[i + 1]) for i in range(len(rgs)) if hs[i]]); b = read(p, r, ['bbox.xmin', 'bbox.ymin'])['bbox']; j = any_[row]; lon, lat = (pc.struct_field(b, k).to_numpy().astype(float)[j] for k in ('xmin', 'ymin')); d = t.take(pa.array(row[j])).to_pandas(); d['c'] = npy('country').ravel()[cell(lon, lat)]
        d['use'] = d['class'].astype(object).map(USE); sub = d['subtype'].astype(object); d['use'] = d['use'].fillna(sub.map(BY)).fillna(pd.Series(np.where(sub == 'residential', 'home', np.where(sub.isna(), 'unknown', 'other')), d.index))
        for s in STYLE: x = d[d[s].notna()]; g = x.groupby(['c', 'use', x[s].astype(str).str.lower().str.slice(0, 40)]).size(); g.index.names = ['c', 'use', 'val']; out.append(pd.concat({s: g}, names=['key']))
    if any(hg):
        r = [rgs[i] for i in range(len(rgs)) if hg[i]]; row = np.concatenate([np.arange(at[i], at[i + 1]) for i in range(len(rgs)) if hg[i]]); g = read(p, r, ['geometry'])['geometry'].filter(pa.array(gh[row])); g = pc.cast(g, pa.large_binary()); g = pa.concat_arrays(g.chunks); b = g.buffers(); o = np.frombuffer(b[1], np.int64)[g.offset:g.offset + len(g) + 1]; q = np.empty((len(g), 5)); clib().measure(T.c_void_p(b[2].address), T.c_void_p(o.ctypes.data), T.c_int64(len(g)), T.c_void_p(q.ctypes.data)); green = np.stack([cell(q[:, 2], q[:, 3]), q[:, 1]], 1)
    pickle.dump((pd.concat(out) if out else None, green, len(t)), open(f + '.part', 'wb')); os.rename(f + '.part', f); return n
if __name__ == '__main__':
    os.makedirs(f'{RAW}/buildings', exist_ok=True); clib(); every = int(sys.argv[1]) if len(sys.argv) > 1 else 1; J = [(i, p, r) for i, (p, r) in enumerate(parts('buildings', 'building', 32))][::every]; t0 = time.time()
    with Pool(int(os.environ.get('JOBS', 6)), maxtasksperchild=30) as p:
        for k, _ in enumerate(p.imap_unordered(work, J)):
            if k % 50 == 0 or k == len(J) - 1: print('buildings', k + 1, 'of', len(J), round(time.time() - t0), 's', flush=True)
    if every == 1:
        Z = [pickle.load(open(f'{RAW}/buildings/{a[0]}.pkl', 'rb')) for a in J]; pd.concat([z[0] for z in Z if z[0] is not None]).groupby(level=[0, 1, 2, 3]).sum().to_pickle(f'{RAW}/style.pkl'); np.save(f'{RAW}/greenhouses.npy', np.concatenate([z[1] for z in Z if len(z[1])])); print(sum(z[2] for z in Z), 'buildings')
