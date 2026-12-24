"""Step 3a of build_roads: the OpenStreetMap way id of every kept road segment (Overture's sources), one array per file, in the order of raw/ov. MAP_WORK=folder python ids_fetch.py"""
import pyarrow as pa, pyarrow.fs as f, pyarrow.parquet as pq, pyarrow.compute as pc, json, sys, os, time, numpy as np
from multiprocessing import Pool
os.chdir(os.environ['MAP_WORK']); pa.set_cpu_count(1); pa.set_io_thread_count(12)
KEEP = pa.array(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']); K = [k for k, _ in json.load(open('work/ov.json'))['theme=transportation/type=segment/']]
def one(i):
    out = f'raw/ids/{i:03}.npy'
    if os.path.exists(out): return i, 0
    for a in range(5):
        try:
            p = pq.ParquetFile('overturemaps-us-west-2/' + K[i], filesystem=f.S3FileSystem(anonymous=True, region='us-west-2'), pre_buffer=True); T = []
            for lo in range(0, p.num_row_groups, 16):
                b = p.read_row_groups(range(lo, min(lo + 16, p.num_row_groups)), columns=['subtype', 'class', 'sources.list.element.record_id'], use_threads=True); b = b.filter(pc.and_(pc.equal(b['subtype'], 'road'), pc.is_in(b['class'], KEEP))); s = b['sources'].combine_chunks()
                for q in s.to_pylist(): r = next((z['record_id'] for z in q or [] if (z['record_id'] or '')[:1] == 'w'), None); T.append(int(r[1:].split('@')[0]) if r else 0)
            n = pq.read_metadata(f'raw/ov/{i:03}.parquet').num_rows; assert n == len(T), (n, len(T)); np.save(out, np.array(T, np.int64)); return i, n
        except AssertionError: raise
        except Exception as e: err = e; time.sleep(3)
    return i, str(err)
if __name__ == '__main__':
    os.makedirs('raw/ids', exist_ok=True); t = time.time()
    with Pool(8) as P:
        for r in P.imap_unordered(one, range(len(K))): print(*r, round(time.time() - t), flush=True)
