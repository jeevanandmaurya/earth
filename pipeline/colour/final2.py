import re,numpy as np,os
from scipy.optimize import least_squares
from PIL import Image
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'fit2.py')).read(); exec(src[:src.index('# A\n')]); 
R=np.load('rules.npz'); B=R['B']; SH=D['share'].T
exec(src[src.index('def compose'):src.index('def score')]); W=e.wmed; te=D['test']; ev=np.minimum(D['ever'],1); oc=np.clip(D['canopy']-ev,0,1); ice=D['share'][K.index('snow_ice')]
kI=K.index('snow_ice'); B[kI]=0; B[kI,0]=-6; C={m:full(B,m)-ice[:,None]*np.exp(-6) for m in M} # ice gets its own colour below
def snowy(p,c,i,m):
    s=np.clip(D['snow'][m-1,i],0,1); f=s**np.exp(p[0]); hide=np.clip(1-p[1]*ev[i],0,1)*np.clip(1-p[2]*oc[i],0,1); f=np.clip(f*p[3]*hide,0,1)[:,None]; c=c+ice[i][:,None]*np.array(p[7:10]); return c*(1-f)+f*np.array(p[4:7])
rng=np.random.default_rng(2); S=[]
for m in M: q=np.nonzero(~np.isnan(D[f't{m}'][:,0])&~te&(D['snow'][m-1]>.05))[0]; S.append((m,rng.choice(q,min(len(q),7000),p=area[q].astype('f8')/area[q].astype('f8').sum())))
def res(p): return np.concatenate([(np.cbrt(np.maximum(snowy(p,C[m][i],i,m),.002))-np.cbrt(np.maximum(D[f't{m}'][i],.002))).ravel() for m,i in S])
r=least_squares(res,[.3,.8,.4,.9,.75,.76,.78,.6,.62,.65],bounds=([-1.5,0,0,.5,.5,.5,.5,.2,.2,.2],[2,1,1,1,.95,.95,.98,.95,.95,.98]),loss='soft_l1',f_scale=.05); p=r.x; print('snow rule: power %.2f, hidden by evergreen %.2f, by bare trees %.2f, most %.2f, colour'%(np.exp(p[0]),*p[1:4]),p[4:7].round(2),'old ice',p[7:10].round(2))
G={m:np.clip(snowy(p,C[m],np.arange(n),m),0,1) for m in M}; np.savez('snow_rule.npz',p=p); E=np.zeros(n); cnt=np.zeros(n)
for i,m in enumerate(M):
    t=np.clip(D[f't{m}'],0,1); ok=~np.isnan(t[:,0]); d=np.full(n,np.nan); a=e.lab(G[m][ok]); b=e.lab(t[ok]); d[ok]=np.sqrt(((a-b)**2).sum(1)); bm=e.target(i)[D['row'],D['col']]; q=ok&te; db=np.sqrt(((e.lab(bm[q])-e.lab(t[q]))**2).sum(1)); sn=q&(D['snow'][m-1]>.05); E[ok]+=d[ok]; cnt+=ok
    print(e.NAME[i],'all unseen land: generated %.1f, satellite picture of the app %.1f | snowy part: generated %.1f'%(W(d[q],area[q]),W(db,area[q]),W(d[sn],area[sn])),'| worse than 10: %.0f%%'%(100*area[q&(d>10)].sum()/area[q].sum()))
E/=np.maximum(cnt,1); np.save('err.npy',E)
PL=dict(greenland=(72,-40),sahara=(24,10),red_centre=(-25,133),rubkhali=(20,50),namib=(-24,15.3),gobi=(43,105),atacama=(-24,-69),amazon=(-5,-65),congo=(0,22),borneo=(1,114),iowa=(42,-93.5),punjab=(30.7,75.7),deccan=(18,76.5),england=(52.5,-1),taiga=(61,100),patagonia=(-46,-69),kalahari=(-24,21),sahel=(14,3),tibet=(33,88),ukraine=(49,33),nullarbor=(-31,129),iceland=(65,-18.5),etosha=(-18.8,16.3))
ix=np.full((1800,3600),-1,np.int32); ix[D['row'],D['col']]=np.arange(n); print('place: true rgb, generated rgb in July (x100), difference')
for k,(a,o) in PL.items():
    j=ix[int((90-a)*10)-3:int((90-a)*10)+4,int((o+180)*10)-3:int((o+180)*10)+4].ravel(); j=j[j>=0]; j=j[~np.isnan(D['t7'][j,0])]; t=D['t7'][j].mean(0); g=G[7][j].mean(0); print(f'{k:11s}',(t*100).round(1),(g*100).round(1),'%.1f'%np.sqrt(((e.lab(np.clip(t,0,1)[None].astype("f4"))-e.lab(g[None].astype("f4")))**2).sum()), 'test' if te[j].any() else '')
def im(v,ok): a=np.full((1800,3600,3),(.004,.012,.03),'f4'); a[D['row'][ok],D['col'][ok]]=v[ok]; a=np.stack([np.asarray(Image.fromarray(a[...,c]).resize((1000,500),Image.BOX)) for c in range(3)],-1)[30:420]; return (e.srgb(np.clip(a*1.25,0,1))*255).clip(0,255).astype(np.uint8)
rows=[]
for i,m in ((0,1),(2,7)):
    ok=~np.isnan(D[f't{m}'][:,0]); al=np.ones(n,bool); rows.append(np.concatenate([im(np.nan_to_num(D[f't{m}']),ok),im(G[m],al)],1))
Image.fromarray(np.concatenate(rows)).save('compare2.png'); h=np.zeros((1800,3600,3),'f4'); q=np.clip(E/20,0,1); h[D['row'],D['col']]=np.stack([np.clip(q*2,0,1),np.clip(2-q*2,0,1)*.8,0*q],-1); Image.fromarray((h*255).astype(np.uint8)).resize((1500,750),Image.BOX).crop((0,0,1500,630)).save('error2.png')
