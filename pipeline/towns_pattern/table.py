"""Step 8. Learns the table of street types: K parameter sets of the generator whose (estimated) numbers lie closest to those of the training cells.
python table.py K [K ...] -> prints size against error; writes types_K.npy (parameters) and typesF_K.npy (their numbers in spreads)"""
import sys
from emulate import *
from scipy.spatial import cKDTree
def data(n=250000,seed=1,minj=15):
    k=np.load(W+'/street_k.npy');v=np.load(W+'/street_v.npy',mmap_mode='r');r=k//16384;c=k%16384;f=fifth((r%256)*128+c%128,(r//256)*128+c//128);J=np.array(v[:,7:10].sum(1));s=np.flatnonzero((J>minj)&~f);s=np.sort(np.random.default_rng(seed).permutation(s)[:n]);F,th,m=shape(np.array(v[s]));mu,sd=np.load(W+'/norm.npy');return np.clip((F-mu)/sd,-4,4),np.minimum(m,150)
def pool(E,n=300000,seed=5): p=params(np.random.default_rng(seed),n);return p,predict(E,p)
def learn(Z,w,pp,pq,K,it=14,seed=0):
    r=np.random.default_rng(seed);A=Z*W8;T=cKDTree(pq*W8);i=T.query(A[r.choice(len(A),K,p=w/w.sum(),replace=False)])[1]
    for q in range(it):
        t=cKDTree(pq[i]*W8);d,a=t.query(A,workers=3);cw=np.bincount(a,w,K);c=np.stack([np.bincount(a,w*A[:,j],K) for j in range(13)],1)/np.maximum(cw,1e-9)[:,None];dead=cw<w.sum()/K/20
        if dead.any(): c[dead]=A[r.choice(len(A),dead.sum(),p=w*d**2/(w*d**2).sum())]
        i=T.query(c)[1]
    d,a=cKDTree(pq[i]*W8).query(A,workers=3);return i,a,(w*d**2).sum()/w.sum()
if __name__=='__main__':
    E=joblib.load(W+'/em.pkl');Z,w=data();pp,pq=pool(E);w=w.astype(float);A=Z*W8;base=(w[:,None]*(A-np.average(A,axis=0,weights=w))**2).sum()/w.sum();best=cKDTree(pq*W8).query(A[:20000],workers=3)[0];print('one pattern for all: 1.000; free choice among all the generator can do:',round(np.average(best**2,weights=w[:20000])/base,3))
    for K in map(int,sys.argv[1:]): i,a,e=learn(Z,w,pp,pq,K);h=np.bincount(a,w,K);h=h[h>0]/h.sum();print(K,'types: squared error left',round(e/base,3),'plain bits a cell',round(-(h*np.log2(h)).sum(),2),flush=True);np.save(f'{W}/types_{K}.npy',pp[i]);np.save(f'{W}/typesF_{K}.npy',pq[i])
