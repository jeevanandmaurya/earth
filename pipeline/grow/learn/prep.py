# packets -> cache: loc.u8 [T,29,452,452], far.u8 [T,61,57,57], y.u8 [T,10,452,452], w.u8 [T,2,452,452]; values normalised over the world
import ctypes,numpy as np,os,sys,json,time
from concurrent.futures import ThreadPoolExecutor
PK=os.environ['PACKETS']; N=452; NN=N*N; NL=29; OUT='cache'; os.makedirs(OUT,exist_ok=True)
L=ctypes.CDLL(os.environ['FEED']); V=ctypes.c_void_p; L.feed.argtypes=[V,ctypes.c_size_t,V,V,V,V]; L.feed.restype=ctypes.c_size_t
names=sorted((tuple(map(int,f[:-4].split('_'))) for f in os.listdir(PK)),key=lambda t:(t[1],t[0]))
LOG=[0,1,4,5,6,7,8,9,10,11,12,13,14,22,23,24,28] # wide ranges: asinh of value / unit
UNIT={0:50,1:.02,4:5,5:10,6:30,7:10,8:5,9:20,10:2,11:5,12:5,13:20,14:20,22:3,23:1,24:3,28:5}
def get(t,K=[None]):
    b=np.fromfile(f'{PK}/{t[0]}_{t[1]}.pkt',np.uint8); a=np.zeros(len(b)+64,np.uint8); o=(-a.ctypes.data)%16; a[o:o+len(b)]=b
    x=np.empty(NN*(K[0] or 128),np.float32); y=np.empty((NN,10),np.float32); w=np.empty(NN,np.float32); l=np.empty(NN,np.float32); k=L.feed(a.ctypes.data+o,len(b),x.ctypes.data,y.ctypes.data,w.ctypes.data,l.ctypes.data); K[0]=k
    x=x[:NN*k].reshape(NN,k); 
    for i in LOG: x[:,i]=np.arcsinh(x[:,i]/UNIT[i])
    return x,y,w,l
if __name__=='__main__':
    t0=time.time(); S=[get(t)[0][::997] for t in names[::9]]; S=np.nan_to_num(np.concatenate(S)); k=S.shape[1]; lo=np.percentile(S,.2,0); hi=np.percentile(S,99.8,0); hi=np.maximum(hi,lo+1e-6); print('causes',k,time.time()-t0)
    for c in (17,27): lo[c],hi[c]=0,255 # kinds: climate, rock
    T=len(names); F=k-NL; mm=lambda n,s: np.lib.format.open_memmap(f'{OUT}/{n}.npy','w+',np.uint8,(T,)+s); X=mm('loc',(NL,N,N)); G=mm('far',(F,57,57)); Y=mm('y',(10,N,N)); W=mm('w',(2,N,N))
    def one(i):
        x,y,w,l=get(names[i]); q=np.clip((np.nan_to_num(x)-lo)/(hi-lo)*255+.5,0,255); q=q.T.reshape(k,N,N); X[i]=q[:NL].astype(np.uint8); pad=np.pad(q[NL:],((0,0),(0,4),(0,4)),mode='edge'); G[i]=(pad.reshape(F,57,8,57,8).mean((2,4))+.5).astype(np.uint8); Y[i]=(y.T.reshape(10,N,N)*255+.5).astype(np.uint8); W[i]=np.stack([w,l]).reshape(2,N,N)*255+.5
    with ThreadPoolExecutor(5) as p: list(p.map(one,range(T)))
    for a in (X,G,Y,W): a.flush()
    json.dump(dict(names=names,lo=lo.tolist(),hi=hi.tolist(),k=k),open(f'{OUT}/head.json','w')); print('done',time.time()-t0)
