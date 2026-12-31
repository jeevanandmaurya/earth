# each region's own colours of tree, shrub, grass, crop, bare ground: log factors on the rules, 2.5 degrees, one month. In strips of 2 degrees: little memory.
import numpy as np, scipy.sparse as sp, scipy.sparse.linalg as sl, sys, time, pandas as pd
m=sys.argv[1]; lam,smo,ws=[float(v) for v in (sys.argv[2:5] if len(sys.argv)>4 else (30,30,3))]; mi=['01','04','07','10'].index(m)
KS=np.array([0,1,2,3,5]); NAMES=['tree','shrub','grass','crop','bare']; R=float(sys.argv[5]) if len(sys.argv)>5 else 2.5; H,W=int(180/R),int(360/R); INV=np.array([[1.4,-.838,.438],[.046,1.159,-.205],[.042,.3,.658]],np.float32); # back to satellite bands, as the rules have them
lum=np.array([.21,.72,.07],np.float32); t0=time.time(); n=H*W*5
c=np.load('data/facts/cover.npz'); S=c['share']; sc=float(c['scale']); sc=sc if sc<1 else 1/sc
z=np.load(f'data/col/target_{m}.npz'); TT=z['rgb']; ts=float(z['scale']); SN=z['snow']; P=np.memmap('ref/pred.f32',np.float32,'r').reshape(90,4,10,1800,33)
def weights(la,lo):
    v=(90-la)/R-.5; u=(lo+180)/R-.5; y=np.floor(v).astype(int); x=np.floor(u).astype(int); f=(v-y).astype(np.float32); g=(u-x).astype(np.float32)
    return [(np.clip(y+a,0,H-1)*W+(x+b)%W,w) for a,b,w in((0,0,(1-f)*(1-g)),(0,1,(1-f)*g),(1,0,f*(1-g)),(1,1,f*g))]
def strip(b):
    s=S[:,b*20:b*20+20].astype(np.float32)*sc; T=TT[b*20:b*20+20]; ok=~(T==65535).any(-1)&(SN[b*20:b*20+20]<5)&(s[7]<.1)&(s[6]<.02)&(s.sum(0)>.9); y,x=np.nonzero(ok)
    if len(y)<50: return None
    p=np.asarray(P[b,mi]).reshape(10,1800,11,3)[y//2,x//2]; T=np.maximum(T[y,x].astype(np.float32)/ts@INV.T,.002); s=s[:,y,x].T; s/=s.sum(1,keepdims=True); y=y+b*20; la=90-(y+.5)*.1; lo=(x+.5)*.1-180
    return s[:,KS],p[:,KS],np.einsum('nk,nkc->nc',s,p),T,((y//10+x//10)%4==0),weights(la,lo),(y//25)*144+x//25
I=np.arange(H*W).reshape(H,W); D=[]
for A,B in((I[:-1],I[1:]),(I,np.roll(I,-1,1))):
    a,b=A.ravel(),B.ravel(); q=len(a)
    for k in range(5): D.append(sp.csr_matrix((np.r_[np.ones(q),-np.ones(q)],(np.r_[np.arange(q),np.arange(q)],np.r_[a*5+k,b*5+k])),(q,n)))
D=sp.vstack(D); REG=(lam*sp.eye(n)+smo*(D.T@D)).tocsr()
q=pd.read_csv('data/col/samples.csv.gz'); q=q[(q.purity>.9)&q.cover.isin(NAMES)&(q.part=='train')&q.month.str[5:7].isin({'01':['12','01','02'],'04':['03','04','05'],'07':['06','07','08'],'10':['09','10','11']}[m])]
qk=np.array([NAMES.index(v) for v in q.cover]); qy=np.clip(((90-q.lat.values)/.2).astype(int),0,899); qx=np.clip(((q.lon.values+180)/.2).astype(int),0,1799); qp=np.stack([P[a//10,mi,a%10,b].reshape(11,3)[KS[k]] for a,b,k in zip(qy,qx,qk)]); qt=q[['B04','B03','B02']].values; keep=(qp>0).all(1); w=weights(q.lat.values,q.lon.values); N=keep.sum()
As=sp.csr_matrix((np.concatenate([v[keep]*ws for r,v in w]),(np.tile(np.arange(N),4),np.concatenate([r[keep]*5+qk[keep] for r,v in w]))),(N,n)); obs=ws*np.clip(np.log(np.clip(qt[keep],.004,1)/qp[keep]),-1.2,1.2)
d=np.zeros((n,3)); bands=[b for b in range(3,75)]
def step(d):
    M=[None]*3; b_=np.zeros((n,3))
    for b in bands:
        o=strip(b)
        if o is None: continue
        s,p,base,T,hold,w4,_=o; tr=~hold; g=20/(T[tr]@lum+.03); q=tr.sum(); ix=np.repeat(np.arange(q),20); cols=np.stack([r[tr]*5+k for r,_ in w4 for k in range(5)],1).ravel()
        for ch in range(3):
            dk=np.stack([sum(w*d[r*5+k,ch] for r,w in w4) for k in range(5)],1); u=s*p[...,ch]; v=u*np.exp(dk); pred=base[:,ch]+(v-u).sum(1); val=np.stack([v[tr,k]*w[tr]*g for _,w in w4 for k in range(5)],1).ravel()
            A=sp.csr_matrix((val,(ix,cols)),(q,n)); AA=(A.T@A).tocsr(); M[ch]=AA if M[ch] is None else M[ch]+AA; b_[:,ch]+=A.T@((T[tr,ch]-pred[tr])*g)
    e=np.zeros_like(d)
    for ch in range(3): e[:,ch],_=sl.cg(M[ch]+As.T@As+REG,b_[:,ch]+As.T@(obs[:,ch]-As@d[:,ch])-REG@d[:,ch],maxiter=200,rtol=1e-3)
    return np.clip(d+e,-1.4,1.4)
for it in range(2): d=step(d); print('step',it,'%.0fs'%(time.time()-t0),flush=True)
np.save(f'ref/region_{m}_{R}.npy',d.reshape(H,W,5,3).astype(np.float32)); X=[]
for b in bands:
    o=strip(b)
    if o is None: continue
    s,p,base,T,hold,w4,reg=o; new=base+sum(s[:,k,None]*p[:,k]*(np.exp(sum(w[:,None]*d[r*5+k] for r,w in w4))-1) for k in range(5)); X.append(np.stack([reg,T@lum,base@lum,new@lum],1)[hold])
X=np.concatenate(X); r=X[:,0].astype(int); cnt=np.maximum(np.bincount(r),1)
loc=lambda a:a-(np.bincount(r,a)/cnt)[r]
a,b,e=[loc(X[:,k]) for k in(1,2,3)]; print(m,'unseen',len(X),'error %.4f -> %.4f | local spread real %.4f, %.4f -> %.4f | pattern %.2f -> %.2f'%(np.abs(X[:,2]-X[:,1]).mean(),np.abs(X[:,3]-X[:,1]).mean(),a.std(),b.std(),e.std(),np.corrcoef(a,b)[0,1],np.corrcoef(a,e)[0,1]),'%.0fs'%(time.time()-t0))
print('Bhopal',{NAMES[k]:np.round(np.exp(d.reshape(H,W,5,3)[int((90-23.3)/R),int(257.4/R),k]),2).tolist() for k in range(4)}); print('by channel',[round(float(v),4) for v in np.sqrt((d**2).mean(0))])
