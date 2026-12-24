"""PILOT. Step 3: km of road by class, country and 1.875 degree cell, from the filtered files; one npz per file: also centre points so cells can be loaded fast"""
import os; os.chdir(os.environ['MAP_WORK'])
import pyarrow.parquet as pq, numpy as np, shapely, sys, os, gzip, json
from multiprocessing import Pool
CL=['motorway','trunk','primary','secondary','tertiary']
def one(i):
    o=f'work/len/{i:03}.npz'; f=f'raw/ov/{i:03}.parquet'
    if os.path.exists(o) or not os.path.exists(f): return
    t=pq.read_table(f); g=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)); xy,ix=shapely.get_coordinates(g,return_index=True)
    r=np.radians(xy); c=np.cos((r[1:,1]+r[:-1,1])/2); d=np.hypot((r[1:,0]-r[:-1,0])*c,r[1:,1]-r[:-1,1])*6371.0088; d[ix[1:]!=ix[:-1]]=0
    L=np.bincount(ix[1:],d,len(g)); n=np.bincount(ix,minlength=len(g)); b=shapely.bounds(g)
    cl=np.array([CL.index(x) for x in t['class'].to_pylist()],np.uint8); link=np.array([x=='link' for x in t['subclass'].to_pylist()])
    fl=t['road_flags'].to_pylist(); br=np.zeros(len(g)); tu=np.zeros(len(g)); bn=np.zeros(len(g),int); tn=np.zeros(len(g),int)
    for k,v in enumerate(fl):
        for q in v or []:
            a=q['between']; s=(a[1]-a[0] if a else 1)
            if 'is_bridge' in q['values']: br[k]+=s; bn[k]+=1
            if 'is_tunnel' in q['values']: tu[k]+=s; tn[k]+=1
    ref=np.array([bool(v) and any(q['ref'] for q in v) for v in t['routes'].to_pylist()]); nm=np.array([bool(v) and bool(v['primary']) for v in t['names'].to_pylist()])
    np.savez(o,L=L,n=n,b=b,cl=cl,link=link,br=br*L,tu=tu*L,bn=bn,tn=tn,ref=ref,nm=nm,f=np.full(len(g),i),k=np.arange(len(g)))
if __name__=='__main__':
    os.makedirs('work/len',exist_ok=True)
    with Pool(4) as P: P.map(one,range(128),chunksize=1)
    import glob; Z=[np.load(f) for f in sorted(glob.glob('work/len/*.npz'))]; print(len(Z),'files'); A={k:np.concatenate([z[k] for z in Z]) for k in Z[0].files}; np.savez('work/len_all.npz',**A)
    for l in (False,True):
        print('links' if l else 'main lines')
        for c in range(5):
            m=(A['cl']==c)&(A['link']==l); s=A['L'][m].sum(); print(f"  {CL[c]:10} {s:12,.0f} km  {m.sum():9,} segments  {A['n'][m].sum()/max(s,1):.1f} pts/km  bridge {A['br'][m].sum():,.0f} km in {A['bn'][m].sum():,}  tunnel {A['tu'][m].sum():,.0f} km in {A['tn'][m].sum():,}  with ref {(A['L']*A['ref'])[m].sum()/s:.0%} with name {(A['L']*A['nm'])[m].sum()/s:.0%}")
    os.makedirs('work/ix',exist_ok=True); m=~A['link']; [np.save(f'work/ix/{k}.npy',A[k][m].astype(t)) for k,t in (('b',np.float32),('cl',np.uint8),('f',np.uint8),('k',np.int32))]     # what graph.py looks roads up in
