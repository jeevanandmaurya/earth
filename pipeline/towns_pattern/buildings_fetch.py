"""Step 4. Streams the footprints of all Overture buildings (geometry column only, nothing is kept), measures each against the streets of step 1.
-> bld/NNN.npz: cells (region * 16384 + cell), 48 sums each. Restartable. WORK=folder python buildings_fetch.py [part ...]"""
import os,sys,time,ctypes
from collections import OrderedDict
import numpy as np,pyarrow as pa,pyarrow.parquet as pq,pyarrow.fs as pf
from multiprocessing import Pool
from common import *
from streets_fetch import files
pa.set_cpu_count(1);pa.set_io_thread_count(8)
def one(a):
    i,key=a;out=f'{W}/bld/{i:03}'
    if os.path.exists(out+'.npz'): return i,0,0,0
    L=so('buildings',['-ffast-math']);L.grid.restype=VP;L.grid.argtypes=[VP,I64,ctypes.c_int,VP];L.drop.argtypes=[VP];L.grid_bytes.restype=I64;L.grid_bytes.argtypes=[VP];NB=L.nb();err=None
    for tr in range(5):
        try:
            t=time.time();p=pq.ParquetFile('overturemaps-us-west-2/'+key,filesystem=pf.S3FileSystem(anonymous=True,region='us-west-2'),pre_buffer=True);n=0;grids=OrderedDict();size={};acc={};K=[];V=[];gr=(VP*32768)();op=(VP*32768)()
            for lo in range(0,p.num_row_groups,8):
                T=p.read_row_groups(list(range(lo,min(lo+8,p.num_row_groups))),columns=['geometry'],use_threads=False)['geometry']
                for g in T.chunks:
                    gb=g.buffers();wo=np.frombuffer(gb[1],'i4')[g.offset:g.offset+len(g)+1].copy();wd=np.frombuffer(gb[2],'u1');s=np.zeros(32768,'u1');L.regions(I64(len(g)),P(wo),P(wd),P(s));n+=len(g);R=np.flatnonzero(s)
                    for r in R:
                        if r not in acc: acc[r]=np.zeros((16384,NB),'f4');op[r]=acc[r].ctypes.data
                        if r in grids: grids.move_to_end(r);continue
                        d=records(r);h=L.grid(P(d),len(d),int(r),P(built(r)));gr[r]=h;grids[r]=h;size[r]=L.grid_bytes(h)
                    L.buildings(I64(len(g)),P(wo),P(wd),gr,op,3)
                    if len(acc)>90:   # memory: what is far from here goes to a sparse list
                        for r in [r for r in acc if r not in R]: v=acc.pop(r);op[r]=None;q=np.flatnonzero(v[:,0]);K.append(q+r*16384);V.append(v[q].copy())
                    while sum(size.values())>4e8 and len(grids)>len(R):
                        r,h=grids.popitem(last=False);gr[r]=None;L.drop(h);del size[r]
            for h in grids.values(): L.drop(h)
            for r,v in acc.items(): k=np.flatnonzero(v[:,0]);K.append(k+r*16384);V.append(v[k])
            k=np.concatenate(K);v=np.concatenate(V);u,j=np.unique(k,return_inverse=True);z=np.zeros((len(u),NB),'f4');np.add.at(z,j,v);nr=len(np.unique(u>>14));np.savez(out+'.tmp.npz',k=u,v=z);os.rename(out+'.tmp.npz',out+'.npz');return i,n,nr,time.time()-t
        except Exception as e: err=e;time.sleep(3)
    return i,-1,repr(err),0
if __name__=='__main__':
    os.makedirs(W+'/bld',exist_ok=True);so('buildings',['-ffast-math']);index();K=list(enumerate(files('theme=buildings/type=building')));I=[int(x) for x in sys.argv[1:]] or [i for i,_ in K];t=time.time()
    with Pool(int(os.environ.get('JOBS','6')),maxtasksperchild=8) as Q:
        for r in Q.imap_unordered(one,[K[i] for i in I]): print(*r,round(time.time()-t),flush=True)
