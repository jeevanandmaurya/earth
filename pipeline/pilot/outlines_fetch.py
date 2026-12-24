"""PILOT. State and district outlines of Overture (land part) -> raw/div.parquet, for gaps.py"""
import os; os.chdir(os.environ['MAP_WORK'])
import pyarrow as pa, pyarrow.parquet as pq,pyarrow.fs as f,json,pyarrow.compute as pc, os, time
from concurrent.futures import ThreadPoolExecutor
s=f.S3FileSystem(anonymous=True,region='us-west-2'); K=[k for k,_ in json.load(open('work/ov.json'))['theme=divisions/type=division_area/']]
def one(k):
    p=pq.ParquetFile('overturemaps-us-west-2/'+k,filesystem=s); T=[]
    for g in range(p.num_row_groups):
        a=p.read_row_group(g,columns=['subtype','class','country','region','division_id','names.primary','is_land','geometry','sources']); a=a.filter(pc.and_(pc.is_in(a['subtype'],pa.array(['region','county'])),pc.equal(a['class'],'land')))
        if a.num_rows: T.append(a)
    return pa.concat_tables(T) if T else None
t=time.time()
with ThreadPoolExecutor(3) as e: R=[x for x in e.map(one,K) if x is not None]
R=pa.concat_tables(R); pq.write_table(R,'raw/div.parquet',compression='zstd'); print(R.num_rows,round(time.time()-t),os.path.getsize('raw/div.parquet')/1e6)
import collections; print(collections.Counter(R['subtype'].to_pylist())); print(collections.Counter(q[0]['dataset'] for q in R['sources'].to_pylist()))
