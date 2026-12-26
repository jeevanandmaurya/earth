"""Colour rules per surface: log colour = base + effects of facts. A: learned from measured pure surfaces. B: the same rules, corrected on training blocks of the map. Scored on test blocks."""
import sys,gzip,csv,numpy as np,time; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); import examine as e
D=dict(np.load('world.npz')); K=[str(x) for x in D['cover']]; X0=D['X']; mu=X0.mean(1,keepdims=True); sd=X0.std(1,keepdims=True)+1e-6; Z=((X0-mu)/sd).clip(-4,4).T.astype('f4'); M=[1,4,7,10]; n=len(Z); DROP=(__import__('os').environ.get('DROP','').split(',') if __import__('os').environ.get('DROP') else []); TAG=__import__('os').environ.get('TAG','rules'); area=np.cos(np.radians(89.95-D['row']*.1)).astype('f4')
def feat(i,m): # m 0..11, array
    g=D['ndvi'][m,i]; r=D['rain'][m,i]; t=D['temp'][m,i]; return np.concatenate([np.ones((len(i),1),'f4'),Z[i],np.stack([(g-.4)/.25,((g-.4)/.25)**2,(r-8)/5,(t-15)/12],1)],1).astype('f4')
_f=feat
def feat(i,m):
    f=_f(i,m)
    for q in DROPI: f[:,q]=0
    return f
NAMES=['base']+[str(x) for x in D['names']]+['ndvi','ndvi2','rain','temp']; P=len(NAMES); DROPI=[j for j,x in enumerate(NAMES) if any(x==d or (d.endswith('*') and x.startswith(d[:-1])) for d in DROP)]
# A
idx=np.full((1800,3600),-1,np.int32); idx[D['row'],D['col']]=np.arange(n); R=[]
for x in csv.DictReader(gzip.open('col/samples.csv.gz','rt')):
    j=idx[min(1799,int((90-float(x['lat']))*10)),int((float(x['lon'])+180)*10)%3600]
    if j>=0: R.append((j,int(x['month'][5:7])-1,x['cover'],x['part']=='train',float(x['r']),float(x['g']),float(x['b'])))
sj=np.array([r[0] for r in R]); sm=np.array([r[1] for r in R]); sc=np.array([r[2] for r in R]); st=np.array([r[3] for r in R]); sy=np.log(np.clip(np.array([r[4:] for r in R]),.004,1)); al={'snow':'snow_ice','moss':'moss_lichen'}; print('readings',len(R),sorted(set(sc)))
A=np.zeros((len(K),P,3),'f4'); A[K.index('water'),0]=np.log([.035,.042,.045])
for k in set(sc):
    q=(sc==k)&st; f=feat(sj[q],sm[q]).astype('f8'); L=np.eye(P)*max(40,q.sum()*.04); L[0,0]=1e-3; b=np.linalg.solve(f.T@f+L,f.T@sy[q]); A[K.index(al.get(k,k) if al.get(k,k) in K else [c for c in K if c.startswith(k[:4])][0])]=b
    h=(sc==k)&~st; p=feat(sj[h],sm[h])@b; print(f'{k:9s} test R2 of log brightness {1-((p-sy[h])[:,1]**2).sum()/((sy[h][:,1]-sy[q][:,1].mean())**2).sum():.2f}')
SH=D['share'].T
def compose(B,i,m): return np.einsum('nk,nkc->nc',SH[i],np.exp(np.clip((feat(i,m)@B.transpose(1,0,2).reshape(P,-1)).reshape(len(i),len(K),3),-6,.1)))
def full(B,m): return np.concatenate([compose(B,np.arange(a,min(n,a+150000)),np.full(min(n,a+150000)-a,m-1)) for a in range(0,n,150000)])
def score(B,test=True):
    o=[]
    for m in M:
        t=D[f't{m}']; ok=~np.isnan(t[:,0])&(D[f's{m}']<5)&(D['snow'][m-1]<.05)&(D['test']==test); i=np.nonzero(ok)[0]; c=np.concatenate([compose(B,a,np.full(len(a),m-1)) for a in np.array_split(i,8)]); d=np.sqrt(((e.lab(np.clip(c,0,1))-e.lab(np.clip(t[i],0,1)))**2).sum(1)); o.append(e.wmed(d,area[i]))
    return np.round(o,2)
print('A from pure surfaces only, snow-free test land, Jan Apr Jul Oct:',score(A),flush=True)
# B
rng=np.random.default_rng(1); pool=[]
for m in M:
    ok=np.nonzero(~np.isnan(D[f't{m}'][:,0])&(D[f's{m}']<5)&(D['snow'][m-1]<.05)&~D['test'])[0]; pool.append(np.stack([ok,np.full(len(ok),m)],1))
pool=np.concatenate(pool); pr=area[pool[:,0]].astype('f8'); cum=np.cumsum(pr/pr.sum()); B=A.copy(); mo=np.zeros_like(B); ve=np.zeros_like(B); lam=float(sys.argv[1]) if len(sys.argv)>1 else 3e-4; t0=time.time(); it=0
while time.time()-t0<float(sys.argv[2] if len(sys.argv)>2 else 60):
    q=pool[np.searchsorted(cum,rng.random(12000)).clip(0,len(pool)-1)]; i=q[:,0]; f=feat(i,q[:,1]-1); T=np.empty((len(i),3),'f4')
    for m in M: u=q[:,1]==m; T[u]=D[f't{m}'][i[u]]
    y=np.exp(np.clip((f@B.transpose(1,0,2).reshape(P,-1)).reshape(len(i),len(K),3),-6,.1)); s=SH[i][:,:,None]*y; c=s.sum(1); d=np.cbrt(c)-np.cbrt(np.maximum(T,.002)); w=d/np.sqrt(d*d+.03**2); g=(w/(3*np.cbrt(c)**2))[:,None]*s; G=np.einsum('np,nkc->kpc',f,g)/len(i)+lam*(B-A)
    it+=1; lr=.012*min(1,it/50)*max(.05,1-(time.time()-t0)/float(sys.argv[2] if len(sys.argv)>2 else 60)); mo=.9*mo+.1*G; ve=.999*ve+.001*G*G; B=B-lr*(mo/(1-.9**it))/(np.sqrt(ve/(1-.999**it))+1e-6)
print('steps',it); print('B corrected on training blocks: test',score(B),'training',score(B,False)); np.savez(TAG+'.npz',A=A,B=B,mu=mu,sd=sd,names=NAMES,cover=K)
