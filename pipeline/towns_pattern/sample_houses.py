"""Step 6b. The same for houses: random building types along streets of random types, measured by buildings.c. python sample_houses.py N SEED -> hgen_SEED.npz"""
import sys
from sample import *
def hparams(r,n):
    U=lambda a,b:r.uniform(a,b,n);L=lambda a,b:np.exp(U(np.log(a),np.log(b)));return np.stack([L(4.5,45),L(4.5,26),L(1.5,28),L(.4,30),np.clip(U(-.5,1.05),0,1),U(.12,1),np.maximum(0,U(-1.5,4)),U(.03,.65),np.maximum(0,U(-.3,.6))],1)
if __name__=='__main__':
    n,seed=int(sys.argv[1]),int(sys.argv[2]);r=np.random.default_rng(seed);k=np.load(W+'/street_k.npy');area=np.array(np.load(W+'/street_v.npy',mmap_mode='r')[:,0])/1e6;w=windows(r,n,k,area,False);w.sort();n=len(w);S=np.load(W+'/types_256.npy');st=r.integers(0,256,n);H=hparams(r,n);th=r.uniform(0,np.pi,n);R=[]
    for a in range(0,n,500):
        b=np.arange(a,min(n,a+500));C=[]
        for i in b: q,x0,y0,x1,y1=w[i];C+=[(((q>>8)*128+y)*32768+(q&255)*128+x,st[i],th[i],1.,i) for y in range(y0-2,y1+2) for x in range(x0-2,x1+2)]
        c=np.array(C);u,cn=np.unique(c[:,0],return_counts=True);dup=set(c[np.isin(c[:,0],u[cn>1]),4].astype(int));O,B,ms,hms=grow([w[i] for i in b],S,c,houses=H,jobs=3)
        for i,o,q in zip(b,O,B):
            if i not in dup: R.append((i,o.reshape(-1,112).sum(0),q.reshape(-1,48).sum(0)))
    i=np.array([x[0] for x in R]);np.savez(f'{W}/hgen_{seed}.npz',p=H[i],st=st[i],v=np.array([x[1] for x in R]),b=np.array([x[2] for x in R]));print(len(i),'ms per km2',ms,'+',hms,flush=True)
