"""Big downloads -> small arrays for build_rivers.py. Raw files stay out of the repository.

    python3 pipeline/rivers_raw.py grwl  GRWL_vector_V01.01.zip GRWL.npz        (zenodo.org/records/1297434, 3.1 GB)
    python3 pipeline/rivers_raw.py atlas RiverATLAS_v10_shp ATLAS.npz           (hydrosheds.org/hydroatlas)
"""
# GRWL vector points -> flat arrays: segments in order, one point in 4 (about 120 m), width = running median over about 2 km
import sys, zipfile, struct
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.ndimage import median_filter
Z=sys.argv[2]
def grwl(n):
    b=np.frombuffer(zipfile.ZipFile(Z).read(n),np.uint8); m,hl,rl=struct.unpack('<IHH',bytes(b[4:12])); 
    if not m: return None
    off={}; o=32; p=1
    while b[o]!=13: off[bytes(b[o:o+11]).split(b'\0')[0].decode()]=(p,int(b[o+16])); p+=int(b[o+16]); o+=32
    r=b[hl:hl+m*rl].reshape(m,rl)
    def c(k,w=None): s,l=off[k]; l=w or l; return np.char.strip(np.ascontiguousarray(r[:,s:s+l]).view(f'S{l}')[:,0]).astype(np.float64)
    seg=c('segmentID').astype(np.int32); idx=c('segmentInd').astype(np.int32); wd=c('width_m').astype(np.float32); nc=np.clip(c('nchannels'),0,250).astype(np.uint8); lk=np.clip(c('lakeFlag'),0,9).astype(np.uint8); lon=c('lon'); lat=c('lat')
    q=np.lexsort((idx,seg)); seg,wd,nc,lk,lon,lat=[a[q] for a in (seg,wd,nc,lk,lon,lat)]; cut=np.r_[0,np.nonzero(np.diff(seg))[0]+1,len(seg)]; O=[]
    for i,(a,e) in enumerate(zip(cut[:-1],cut[1:])):
        w=wd[a:e].copy(); ok=w>1
        if not ok.any(): w[:]=0
        else:
            x=np.arange(e-a); w=np.interp(x,x[ok],w[ok]); w=median_filter(w,min(65,(e-a)//2*2+1),mode='nearest'); gap=np.abs(x-x[ok][np.minimum(np.searchsorted(x[ok],x),ok.sum()-1)]); w[gap>300]=0
        k=np.unique(np.r_[np.arange(0,e-a,4),e-a-1]); O.append((lon[a:e][k],lat[a:e][k],w[k].astype(np.float32),nc[a:e][k],lk[a:e][k],np.full(len(k),i)))
    return [np.concatenate(v) for v in zip(*O)]
# RiverATLAS -> flat arrays: id, next, flow (m3/s), upstream km2, endorheic, length, and the points of reaches with enough flow
import glob, os
def atlas(f):
    b=np.memmap(f+'.dbf',np.uint8,'r'); n,hl,rl=struct.unpack('<IHH',bytes(b[4:12])); r=b[hl:hl+n*rl].reshape(n,rl)
    c=np.concatenate([np.array(r[i:i+50000,1:103]) for i in range(0,n,50000)]); col=lambda o,w: np.char.strip(np.ascontiguousarray(c[:,o-1:o-1+w]).view(f'S{w}')[:,0])
    fl=lambda o,w: col(o,w).astype(np.float64)
    a=dict(id=fl(1,9).astype(np.int64),nx=fl(10,9).astype(np.int64),km=fl(28,7),up=fl(56,10),endo=fl(66,4).astype(np.int8),q=fl(70,10),dn=fl(35,7))
    s=np.memmap(f+'.shp',np.uint8,'r'); x=np.frombuffer(bytes(np.memmap(f+'.shx',np.uint8,'r')[100:]),'>i4').reshape(-1,2)
    keep=np.nonzero(a['q']>=3)[0]; pts=[]; cnt=[]
    for i in keep:
        o=int(x[i,0])*2+8; np_,nt=struct.unpack('<ii',bytes(s[o+36:o+44])); pts.append(np.frombuffer(bytes(s[o+44+4*np_:o+44+4*np_+16*nt]),'<f8').reshape(-1,2)); cnt.append(nt)
    out={k:v[keep] for k,v in a.items()}; out['pts']=np.concatenate(pts).astype(np.float64); out['cnt']=np.array(cnt); return out
if __name__=='__main__' and sys.argv[1]=='grwl':
    N=[i.filename for i in zipfile.ZipFile(Z).infolist() if i.filename.endswith('.dbf')]
    with ProcessPoolExecutor(4) as e: R=[r for r in e.map(grwl,N,chunksize=4) if r]
    s=0
    for r in R: r[5]=r[5]+s; s=r[5][-1]+1
    A=[np.concatenate(v) for v in zip(*R)]; np.savez(sys.argv[3],lon=A[0],lat=A[1],w=A[2],nc=A[3],lake=A[4],seg=A[5]); print(len(A[0]),'points',s,'segments')
if __name__=='__main__' and sys.argv[1]=='atlas':
    F=sorted(p[:-4] for p in glob.glob(sys.argv[2]+'/*.dbf'))
    with ProcessPoolExecutor(3) as e: R=list(e.map(atlas,F))
    A={k:np.concatenate([r[k] for r in R]) for k in R[0]}; np.savez(sys.argv[3],**A); print(len(A['id']),len(A['pts']))
    for t in (3,5,10,20,30,50,100,200): m=A['q']>=t; print(t,m.sum(),'reaches',round(A['km'][m].sum()),'km',A['cnt'][m].sum(),'pts')
