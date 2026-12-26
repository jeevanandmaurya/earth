"""Step 5. Measures the streets of every cell of the world (1/32768 of the globe's width, 1.2 km). -> street_cells.npz: k (region * 16384 + cell), v (112 sums). WORK=folder python measure_world.py"""
import numpy as np,time,sys
from multiprocessing import Pool
from common import *
CUT=13;SNAP=12
def region(r):
    b=built(r)
    if not b.any(): return None
    d=records(r);L=so('measure');n=L.nf();o=np.zeros((128*128,n));L.measure(P(d),I64(len(d)),int(r),P(b),CUT,SNAP,P(o));k=np.flatnonzero(o[:,0]>0);return k+int(r)*16384,o[k].astype('f4')
if __name__=='__main__':
    # results go to disk region by region: 6.9 million cells x 112 numbers do not fit twice into memory
    so('measure');a,s=index();R=sorted(int(f[:-4]) for f in os.listdir(W+'/sub') if f.endswith('.npz'));t=time.time();K=[];n=0;tot=np.zeros(112)
    with Pool(int(os.environ.get('JOBS','4'))) as p,open(W+'/street_v.raw','wb') as f:
        for q in p.imap(region,R,4):
            if q: K.append(q[0]);q[1].tofile(f);n+=len(q[0]);tot+=q[1].sum(0,dtype='f8')
    k=np.concatenate(K);v=np.memmap(W+'/street_v.raw','f4',mode='r',shape=(n,112));o=np.lib.format.open_memmap(W+'/street_v.tmp.npy',mode='w+',dtype='f4',shape=(n,112))
    for i in range(0,n,200000): o[i:i+200000]=v[i:i+200000]
    o.flush();del o,v;assert (np.diff(k)>0).all();np.save(W+'/street_k.npy',k);os.rename(W+'/street_v.tmp.npy',W+'/street_v.npy');os.remove(W+'/street_v.raw');print(n,'cells',tot[0]/1e12,'million km2 town',tot[1:6]/1e9,'million km','bare ground',tot[108]/tot[109],time.time()-t)
