"""PILOT. Step 2. MAP_WORK=folder python roads_fetch.py: reads the needed columns of Overture's road segments straight from S3, keeps the main road classes, writes one small parquet per source file."""
import os; os.chdir(os.environ['MAP_WORK'])
import pyarrow as pa, pyarrow.fs as f, pyarrow.parquet as pq, pyarrow.compute as pc, json, sys, os, time
from multiprocessing import Pool
pa.set_cpu_count(1); pa.set_io_thread_count(12)
KEEP=pa.array(['motorway','trunk','primary','secondary','tertiary'])
K=[k for k,_ in json.load(open('work/ov.json'))['theme=transportation/type=segment/']]
COLS=['subtype','class','subclass','geometry','names.primary','routes','road_flags','level_rules','road_surface']
def one(i):
    out=f'raw/ov/{i:03}.parquet'
    if os.path.exists(out): return i,0,0,0
    for a in range(4):
        try:
            t=time.time(); s=f.S3FileSystem(anonymous=True,region='us-west-2'); p=pq.ParquetFile('overturemaps-us-west-2/'+K[i],filesystem=s,pre_buffer=True); T=[]; n=0
            for lo in range(0,p.num_row_groups,16):
                b=p.read_row_groups(range(lo,min(lo+16,p.num_row_groups)),columns=COLS,use_threads=True); n+=b.num_rows
                T.append(b.filter(pc.and_(pc.equal(b['subtype'],'road'),pc.is_in(b['class'],KEEP))).drop(['subtype']))
            b=pa.concat_tables(T); pq.write_table(b,out+'.tmp',compression='zstd'); os.rename(out+'.tmp',out); return i,n,b.num_rows,time.time()-t
        except Exception as e: err=e; time.sleep(3)
    return i,-1,str(err),0
if __name__=='__main__':
    I=[int(x) for x in sys.argv[1:]] or range(len(K)); t=time.time()
    with Pool(24) as P:
        for r in P.imap_unordered(one,I): print(*r,round(time.time()-t),flush=True)
