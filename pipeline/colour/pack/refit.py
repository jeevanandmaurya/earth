"""Rules on the packed facts as the reader gives them -> out/rules.json. Run in the data folder after dump.mjs."""
from gn import *; import json; from scipy.optimize import least_squares
nm=json.load(open('work/packed.json')); nS=len(nm); n=len(D['cells']); P=np.fromfile('work/packed.f32','<f4').reshape(n,nS+60); X=P[:,:nS].T.copy(); mth=P[:,nS:].reshape(n,12,5).transpose(1,2,0).copy(); del P
Z,mean,sd=std(X,D['tr']); f=Fit(Z,mth[:,:4],nm+['ndvi','ndvi2','rain','temp'],230000); f.fit(8); print('snow-free, before limits: test',f.score(),'training',f.score(part='tr'),'steps bottom %.4f'%f.obj,flush=True)
B=f.B.reshape(f.P,33).round(5); B[:,18:21]=0
# limits: the middle 99 % of what each surface shows where it covers a fifth of the cell and more
lg={m:f.F(D['tr'],m-1)@B.astype('f4') for m in M}; low=np.zeros(33); high=np.zeros(33)
for k in range(nK):
    if k==kI: continue
    v=np.concatenate([lg[m][:,k*3:k*3+3][(SH[D['tr'],k]>(.05 if k in(8,9) else .2))&(D['snow'][m-1][D['tr']]<.05)] for m in M]); low[k*3:k*3+3],high[k*3:k*3+3]=np.percentile(v,[.5,99.5],0); print(f'{K[k]:12s} {len(v):6d} readings; low',np.exp(low[k*3:k*3+3]).round(3),'middle',np.exp(np.median(v,0)).round(3),'high',np.exp(high[k*3:k*3+3]).round(3))
high=np.minimum(high,np.log(.9)).round(4); low=np.maximum(low,-6).round(4)
def mix(i,m): return np.exp(np.clip(f.F(i,m-1)@B.astype('f4'),low,high)).reshape(len(i),nK,3)*np.where(np.arange(nK)==kI,0,SH[i])[:,:,None]
ev=np.clip(X[nm.index('evergreen')],0,1); tree=SH[:,0]+SH[:,9]; ice=SH[:,kI]
def snowy(p,c,i,m):
    s=np.clip((mth[m-1,4,i]-p[10])/(1-p[10]),0,1); h=p[1]*ev[i]+p[2]*(1-ev[i]); a=(p[3]*np.maximum(s,1e-9)**np.exp(p[0])*(s>0)*(1-tree[i]*h))[:,None]; return (c+ice[i][:,None]*p[7:10])*(1-a)+a*p[4:7]
rng=np.random.default_rng(2); T=[]
for m in M: q=D['tr']; q=q[~np.isnan(D[f't{m}'][q,0])&(D['snow'][m-1][q]>.03)]; q=rng.permutation(q)[:9000]; T.append((m,q,mix(q,m).sum(1)))
res=lambda p:np.concatenate([(np.cbrt(np.maximum(snowy(p,c,i,m),.002))-np.cbrt(np.maximum(D[f't{m}'][i],.002))).ravel() for m,i,c in T])
r=least_squares(res,[.3,.8,.4,.9,.75,.76,.78,.8,.85,.88,.04],bounds=([-1.2,.2,0,.6,.6,.6,.6,.70,.75,.79,.03],[1.5,.95,.8,1,.92,.93,.95,.93,.94,.96,.2]),loss='soft_l1',f_scale=.05); p=r.x.round(4); print('snow: power %.2f hidden by evergreen %.2f, other trees %.2f, most %.2f, from %.3f'%(np.exp(p[0]),p[1],p[2],p[3],p[10]),'snow',p[4:7],'old ice',p[7:10])
json.dump(dict(basis='satellite bands red, green, blue, linear',names=nm,surfaces=K,mean=[float('%.6g'%x) for x in mean],sd=[float('%.6g'%x) for x in sd],B=[[float('%.5g'%x) for x in r] for r in B],low=low.tolist(),high=high.tolist(),ice=p[7:10].tolist(),snow=dict(power=round(float(np.exp(p[0])),4),hide_evergreen=p[1],hide_other=p[2],most=p[3],**{'from':p[10]},colour=p[4:7].tolist())),open('work/rules.json','w'),separators=(',',':'))
S=[]
for m in M:
    q=D['ts']; q=q[~np.isnan(D[f't{m}'][q,0])]; c=np.clip(snowy(p,mix(q,m).sum(1),q,m),0,1); d=np.sqrt(((e.lab(c)-e.lab(np.clip(D[f't{m}'][q],0,1)))**2).sum(1)); s=D['snow'][m-1][q]>.05; print(m,'all %.2f snow-free %.2f snowy %.2f, worse than 10: %.0f%%'%(np.median(d),np.median(d[~s]),np.median(d[s]),100*(d>10).mean()))
