"""Gauss-Newton fit of the colour rules on a sample; fast and always at the bottom, so variants compare cleanly."""
import numpy as np,time,sys
import os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); import examine as e
D=dict(np.load('sample.npz')); K=['tree','shrub','grass','crop','built','bare','snow_ice','water','wetland','mangrove','moss_lichen']; kI=6; M=[1,4,7,10]; nK=11
AL={'snow':'snow_ice','moss':'moss_lichen'}; SH=D['share'].T.astype('f4')
def std(X,ref): mu=X[:,ref].mean(1,keepdims=True); sd=X[:,ref].std(1,keepdims=True)+1e-6; return ((X-mu)/sd).clip(-4,4).astype('f4'),mu[:,0],sd[:,0]
class Fit:
    """S: static facts [p,n] ready scaled; Y: list of functions m0->monthly facts [q,n]"""
    def __init__(s,St,Mo,names,rows=100000,lam=3e-4,seed=1,ytrue=None):
        s.St=St; s.Mo=Mo; s.names=['base']+names; s.P=1+St.shape[0]+Mo.shape[1]; s.lam=lam; rng=np.random.default_rng(seed)
        r=[]
        for m in M:
            i=D['tr'][~np.isnan(D[f't{m}'][D['tr'],0])&(D[f's{m}'][D['tr']]<5)&(D['snow'][m-1][D['tr']]<.05)]; r.append(np.stack([i,np.full(len(i),m)],1))
        r=np.concatenate(r); r=r[rng.permutation(len(r))[:rows]]; s.pool=r[np.argsort(r[:,1],kind='stable')]
    def F(s,i,m0): return np.concatenate([np.ones((len(i),1),'f4'),s.St[:,i].T,s.Mo[m0][:,i].T],1).astype('f4')
    def Fm(s,i,m0): # mixed months
        o=np.empty((len(i),s.P),'f4')
        for m in np.unique(m0): q=m0==m; o[q]=s.F(i[q],m)
        return o
    def A(s):
        A=np.zeros((s.P,nK,3)); A[0,7]=np.log([.035,.042,.045]); y=np.log(np.clip(D['ry'],.004,1)); s.r2={}
        for k in np.unique(D['rc']):
            q=(D['rc']==k)&D['rt']; f=s.Fm(D['rj'][q],D['rm'][q]).astype('f8'); L=np.full(s.P,max(40,q.sum()*.04)); L[0]=1e-3; b=np.linalg.solve(f.T@f+np.diag(L),f.T@y[q]); n=AL.get(str(k),str(k)); A[:,[j for j,x in enumerate(K) if x.startswith(n[:4])][0]]=b
        return A
    def surf(s,B,f): return np.exp(np.clip(f@B.reshape(s.P,-1).astype('f4'),-6,-.03)).reshape(len(f),nK,3)
    def fit(s,it=7,A=None):
        A=s.A() if A is None else A; B=A.copy(); i=s.pool[:,0]; m=s.pool[:,1]; f=s.Fm(i,m-1); T=np.concatenate([D[f't{k}'][i[m==k]] for k in M]); T3=np.cbrt(np.maximum(T,.002)); N=len(i); n=len(f); sh=SH[i]; last=None
        ks=[k for k in range(nK)]
        for t in range(it):
            obj=0
            y=s.surf(B,f)*sh[:,:,None]; c=y.sum(1); d=np.cbrt(c)-T3; w=1/np.sqrt(d*d+.03**2); obj=np.sqrt(d*d+.03**2).mean(0).sum()+.5*s.lam*((B-A)**2).sum()
            if last is not None and obj>last[0]*1.0001: # half step back
                B=(B+last[1])/2; continue
            if last is not None and last[0]-obj<2e-5: last=(obj,B.copy()); break
            last=(obj,B.copy()); NB=B.copy()
            for ch in range(3):
                a=y[:,:,ch]/(3*np.cbrt(c[:,ch:ch+1])**2); H=np.zeros((nK*s.P,)*2,'f8'); g=np.zeros((nK,s.P))
                for k in range(nK):
                    g[k]=f.T@(a[:,k]*w[:,ch]*d[:,ch])/n
                    for l in range(k+1):
                        v=a[:,k]*a[:,l]*w[:,ch]; q=np.nonzero(v>1e-7)[0]
                        if len(q)==0: continue
                        fq=f[q]; h=(fq*v[q,None]).T@fq/n; H[k*s.P:(k+1)*s.P,l*s.P:(l+1)*s.P]=h; H[l*s.P:(l+1)*s.P,k*s.P:(k+1)*s.P]=h.T
                g+=s.lam*(B[:,:,ch]-A[:,:,ch]).T; H[np.diag_indices(len(H))]+=s.lam+1e-9; st=np.linalg.solve(H,g.ravel()).reshape(nK,s.P).T
                NB[:,:,ch]=B[:,:,ch]-np.clip(st,-.5,.5)
            B=NB
        s.B=last[1]; s.obj=last[0]; return s.B
    def score(s,B=None,part='ts'):
        B=s.B if B is None else B; o=[]
        for m in M:
            i=D[part]; i=i[~np.isnan(D[f't{m}'][i,0])&(D[f's{m}'][i]<5)&(D['snow'][m-1][i]<.05)]; c=(s.surf(B,s.F(i,m-1))*SH[i][:,:,None]).sum(1); d=np.sqrt(((e.lab(np.clip(c,0,1))-e.lab(np.clip(D[f't{m}'][i],0,1)))**2).sum(1)); o.append(np.median(d))
        return np.round(o,2)
def monthly(ndvi,rain,temp): return np.stack([(ndvi-.4)/.25,((ndvi-.4)/.25)**2,(rain-8)/5,(temp-15)/12],1).astype('f4')
NM=[str(x) for x in np.load('raw/names.npy')]

def redness(f,B=None,m=7,part='ts'):
    B=f.B if B is None else B; o=[]
    for k in ('tree','crop','grass'):
        i=D[part]; i=i[~np.isnan(D[f't{m}'][i,0])&(D[f's{m}'][i]<5)&(D['snow'][m-1][i]<.05)&(SH[i,K.index(k)]>.5)]; c=(f.surf(B,f.F(i,m-1))*SH[i][:,:,None]).sum(1); t=D[f't{m}'][i]; o+=[np.median(c[:,0]/c[:,1]-t[:,0]/t[:,1]),np.median(t[:,0]/t[:,1])]
    return np.round(o,3)
