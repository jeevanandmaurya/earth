"""Step 1. Reads the needed columns of all Overture road segments straight from the public bucket and keeps those that touch built-up land, packed by region.
WORK=folder python streets_fetch.py [part ...]   -> streets/NNN.bin + NNN.npz (regions, offsets). Restartable: finished parts are skipped."""
import os,sys,time,json,ctypes,re,subprocess,urllib.request
import numpy as np,pyarrow as pa,pyarrow.parquet as pq,pyarrow.fs as pf,pyarrow.compute as pc
from multiprocessing import Pool
W=os.environ['WORK'];HERE=os.path.dirname(os.path.abspath(__file__));REL='release/2026-12-16.0/'
CLS=['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','pedestrian','footway','steps','path','track','cycleway','bridleway','unknown']
SUB=['link','sidewalk','crosswalk','parking_aisle','driveway','alley','cycle_crossing']
def files(t): return re.findall('<Key>([^<]*)',urllib.request.urlopen('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix='+REL+t+'/').read().decode())
pa.set_cpu_count(1);pa.set_io_thread_count(16)
def lib():
    so=W+'/streets.so'
    if not os.path.exists(so): subprocess.check_call(['gcc','-O3','-march=native','-shared','-fPIC','-o',so+str(os.getpid()),HERE+'/streets.c','-lm']);os.rename(so+str(os.getpid()),so)
    L=ctypes.CDLL(so);L.pack.restype=L.group.restype=ctypes.c_int64;return L
P=lambda a:a.ctypes.data_as(ctypes.c_void_p)
def code(col,names):
    c=col.combine_chunks();i=pc.fill_null(pc.index_in(c,pa.array(names)),254);return i.to_numpy(zero_copy_only=False).astype('u1')
def one(a):
    i,key=a;out=f'{W}/streets/{i:03}'
    if os.path.exists(out+'.npz'): return i,0,0,0
    L=lib();mask=np.fromfile(W+'/share.bin','u1');mask=(mask>=2).astype('u1');err=None
    for tr in range(5):
        try:
            t=time.time();p=pq.ParquetFile('overturemaps-us-west-2/'+key,filesystem=pf.S3FileSystem(anonymous=True,region='us-west-2'),pre_buffer=True);B=[];R=[];O=[];n=0
            for lo in range(0,p.num_row_groups,32):
                b=p.read_row_groups(list(range(lo,min(lo+32,p.num_row_groups))),columns=['subtype','class','subclass','geometry','connectors.list.element.at'],use_threads=False);b=b.filter(pc.equal(b['subtype'],'road')).combine_chunks()
                if not b.num_rows: continue
                n+=b.num_rows;c=code(b['class'],CLS);c[c==254]=16;k=code(b['subclass'],SUB);k[k==254]=7;g=b['geometry'].combine_chunks();l=b['connectors'].combine_chunks()
                if isinstance(g,pa.ChunkedArray): g=g.chunk(0);l=l.chunk(0)
                gb=g.buffers();wo=np.frombuffer(gb[1],'i4')[g.offset:g.offset+len(g)+1].copy();wd=np.frombuffer(gb[2],'u1')
                co=np.asarray(l.offsets).astype('i4');at=np.asarray(l.values.field('at')).astype('f8') if len(l.values) else np.zeros(1)
                cap=int(len(wd))+len(c)*40;buf=np.empty(cap,'u1');ent=np.empty(len(c)*8,np.dtype([('r','<i4'),('l','<i4'),('o','<i8')]));ne=ctypes.c_int64()
                m=L.pack(ctypes.c_int64(len(c)),P(wo),P(wd),P(c),P(k),P(co),P(at),P(mask),P(buf),ctypes.c_int64(cap),P(ent),ctypes.c_int64(len(ent)),ctypes.byref(ne))
                if m<0: raise RuntimeError('buffer')
                if not ne.value: continue
                o2=np.empty(m,'u1');r=np.empty(ne.value,'i4');ps=np.empty(ne.value+1,'i8');q=L.group(P(buf),P(ent),ne,P(o2),P(r),P(ps));s=sum(map(len,B));B.append(o2);R.append(r[:q].copy());O.append(np.stack([ps[:q]+s,np.diff(ps[:q+1])],1))
            d=np.concatenate(B) if B else np.zeros(0,'u1');d.tofile(out+'.bin');np.savez(out+'.tmp.npz',r=np.concatenate(R) if R else np.zeros(0,'i4'),o=np.concatenate(O) if O else np.zeros((0,2),'i8'));os.rename(out+'.tmp.npz',out+'.npz');return i,n,len(d)/1e6,time.time()-t
        except Exception as e: err=e;time.sleep(3)
    return i,-1,repr(err),0
if __name__=='__main__':
    os.makedirs(W+'/streets',exist_ok=True);lib();K=list(enumerate(files('theme=transportation/type=segment')));I=[int(x) for x in sys.argv[1:]] or [i for i,_ in K];t=time.time()
    with Pool(int(os.environ.get("JOBS","12"))) as P_:
        for r in P_.imap_unordered(one,[K[i] for i in I]): print(*r,round(time.time()-t),flush=True)
