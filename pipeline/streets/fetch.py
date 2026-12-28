"""Step 2. STREETS=folder python fetch.py: reads only the needed columns of Overture's road segments from S3, keeps the nine street classes and writes, per source file i,
raw/i.pts  int32 x, y in 1e-7 degrees      raw/i.at  uint16 per point: what the piece from this point to the next one is (bits below)      raw/i.off  int64 first point of every line, and the end
raw/i.json counts. Bits: 0-3 class, 4 bridge, 5 tunnel, 6 unpaved, 7 one way along the line, 8 one way against it, 9 ramp (link)."""
import pyarrow as pa, pyarrow.fs as f, pyarrow.parquet as pq, pyarrow.compute as pc, numpy as np, shapely, json, sys, os, time
from multiprocessing import Pool
W = os.environ['STREETS']; pa.set_cpu_count(1); pa.set_io_thread_count(12)
CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian']
BRIDGE, TUNNEL, UNPAVED, ALONG, AGAINST, LINK = 16, 32, 64, 128, 256, 512; ROUGH = pa.array(['unpaved', 'gravel', 'dirt'])
COLS = ['subtype', 'class', 'geometry', 'road_flags', 'road_surface', 'access_restrictions.list.element.access_type', 'access_restrictions.list.element.when.heading', 'access_restrictions.list.element.when.mode', 'access_restrictions.list.element.when.using',
        'access_restrictions.list.element.when.recognized', 'access_restrictions.list.element.when.vehicle', 'access_restrictions.list.element.when.during', 'access_restrictions.list.element.between', 'sources.list.element.dataset']
def rules(col, test):
    """(line, from, to) of every rule of a list column that passes the test; from/to are nan when the rule holds for the whole line"""
    col = col.combine_chunks(); par = pc.list_parent_indices(col).to_numpy(); v = pc.list_flatten(col); ok = np.asarray(pc.fill_null(test(v), False)); b = v.field('between') if hasattr(v, 'field') else None
    k = np.flatnonzero(ok); par = par[k]; b = b.take(pa.array(k)); a0 = np.full(len(k), np.nan); a1 = a0.copy(); q = np.flatnonzero(np.asarray(pc.is_valid(b)))
    if len(q): z = pc.list_flatten(b.take(pa.array(q))).to_numpy(zero_copy_only=False).reshape(-1, 2); a0[q] = z[:, 0]; a1[q] = z[:, 1]
    return par, a0, a1
def has(l, words):
    """which lists hold one of the words"""
    hit = pc.is_in(pc.list_flatten(l), pa.array(words)).to_numpy(zero_copy_only=False); r = np.zeros(len(l), bool); r[pc.list_parent_indices(l).to_numpy()[hit]] = True; return pa.array(r)
def oneway(v, h):
    w = v.field('when'); t = pc.and_(pc.equal(v.field('access_type'), 'denied'), pc.equal(w.field('heading'), h))
    for k in ('using', 'recognized', 'vehicle', 'during'): t = pc.and_(t, pc.is_null(w.field(k)))                     # only rules for everybody, at any time
    m = w.field('mode'); return pc.and_(t, pc.or_(pc.is_null(m), has(m, ['vehicle', 'motor_vehicle', 'car'])))
def part(b):
    g = shapely.from_wkb(b['geometry'].to_numpy(zero_copy_only=False)); t = shapely.get_type_id(g); assert (t == 1).all(), np.unique(t); n = shapely.get_num_coordinates(g); off = np.concatenate([[0], np.cumsum(n)]); xy = shapely.get_coordinates(g); p = np.round(xy * 1e7).astype(np.int32)
    at = np.repeat(pc.index_in(b['class'], pa.array(CLASSES)).to_numpy().astype(np.uint16), n)
    d = np.hypot((xy[1:, 0] - xy[:-1, 0]) * np.cos(np.radians(xy[1:, 1])), xy[1:, 1] - xy[:-1, 1]); s = np.concatenate([[0], np.cumsum(d)]); miss = 0
    F = lambda w: (lambda v: has(v.field('values'), [w])); 
    for col, test, bit in (('road_flags', F('is_bridge'), BRIDGE), ('road_flags', F('is_tunnel'), TUNNEL), ('road_flags', F('is_link'), LINK), ('road_surface', lambda v: pc.is_in(v.field('value'), ROUGH), UNPAVED), ('access_restrictions', lambda v: oneway(v, 'backward'), ALONG), ('access_restrictions', lambda v: oneway(v, 'forward'), AGAINST)):
        l, a, z = rules(b[col], test); 
        if not len(l): continue
        whole = np.isnan(a); a = np.where(whole, 0, a); z = np.where(whole, 1, z); i0, i1 = off[l], off[l + 1] - 1; L = s[i1] - s[i0]; near = lambda t: np.clip((lambda x, k: np.where(np.abs(s[np.clip(k - 1, 0, len(s) - 1)] - x) < np.abs(s[np.clip(k, 0, len(s) - 1)] - x), k - 1, k))(x := s[i0] + t * L, np.searchsorted(s, x)), i0, i1)
        j0, j1 = near(a), near(z); j0[a <= 0] = i0[a <= 0]; j1[z >= 1] = i1[z >= 1]; far = np.abs(s[j0] - s[i0] - a * L) + np.abs(s[j1] - s[i0] - z * L); miss += int((far > 2e-5).sum())   # rule ends that are not at a point of the line (over 2 m away)
        m = np.zeros(len(p) + 1, np.int32); np.add.at(m, j0, 1); np.add.at(m, j1, -1); at[np.cumsum(m)[:-1] > 0] |= bit
    return p, at, n, miss
def one(i):
    out = f'{W}/raw/{i:03}'
    if os.path.exists(out + '.json'): return i, 'there', 0, 0
    K = json.load(open(W + '/files.json'))['files'][i][0]; err = ''
    for a in range(5):
        try:
            t = time.time(); p = pq.ParquetFile('overturemaps-us-west-2/' + K, filesystem=f.S3FileSystem(anonymous=True, region='us-west-2'), pre_buffer=True); N = []; rows = miss = pts = 0; src = {}
            with open(out + '.pts', 'wb') as fp, open(out + '.at', 'wb') as fa:
                for lo in range(0, p.num_row_groups, 8):
                    b = p.read_row_groups(range(lo, min(lo + 8, p.num_row_groups)), columns=COLS, use_threads=True); rows += b.num_rows; b = b.filter(pc.and_(pc.equal(b['subtype'], 'road'), pc.is_in(b['class'], pa.array(CLASSES))))
                    if not b.num_rows: continue
                    for q in pc.value_counts(pc.list_flatten(b['sources']).combine_chunks().field('dataset')).to_pylist(): src[str(q['values'])] = src.get(str(q['values']), 0) + q['counts']
                    x, at, n, m = part(b); x.tofile(fp); at.tofile(fa); N.append(n); miss += m; pts += len(x)
            n = np.concatenate(N) if N else np.zeros(0, int); np.concatenate([[0], np.cumsum(n)]).astype(np.int64).tofile(out + '.off'); json.dump(dict(rows=rows, lines=len(n), points=pts, odd_rules=miss, sources=src), open(out + '.json', 'w')); return i, rows, len(n), round(time.time() - t)
        except (OSError, pa.ArrowException) as e: err = repr(e)[:300]; time.sleep(3)
    return i, 'FAILED', err, 0
if __name__ == '__main__':
    os.makedirs(W + '/raw', exist_ok=True); I = [int(x) for x in sys.argv[1:]] or range(len(json.load(open(W + '/files.json'))['files'])); t = time.time()
    with Pool(int(os.environ.get('JOBS', 10))) as P:
        for r in P.imap_unordered(one, I): print(*r, round(time.time() - t), flush=True)
