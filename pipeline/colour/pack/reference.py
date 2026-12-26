"""The colour rules written a second time, in Python, straight from work/layers.bin: 2,000 land nodes, 5 months -> work/reference.json for test.mjs"""
import numpy as np,json,os; import grids as L
H=json.load(open('work/layers.json')); R=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../out/rules.json'))); raw=np.memmap('work/layers.bin',np.uint8,'r'); n=900*1800; mask=raw[-n:].reshape(900,1800)
rng=np.random.default_rng(7); q=np.stack(np.nonzero(mask),1); q=q[np.sort(rng.choice(len(q),2000,replace=False))]; r=2*q[:,0]+.5; c=2*q[:,1]+.5; V={}; o=0
for l in H['layers']:
    k=l['k']; h,w=1800//k,3600//k; a=np.frombuffer(raw[o:o+h*w*2].tobytes(),'<u2').reshape(h,w); o+=h*w*2; y=(r+.5)/k-.5; x=(c+.5)/k-.5; y0=np.floor(y).astype(int); x0=np.floor(x).astype(int); v=y-y0; u=x-x0; g=lambda j,i:a[np.clip(j,0,h-1),i%w].astype('f8'); V[l['name']]=((g(y0,x0)*(1-u)+g(y0,x0+1)*u)*(1-v)+(g(y0+1,x0)*(1-u)+g(y0+1,x0+1)*u)*v)*l['step']+l['lo']
def course(k): b=H['basis'][k]; return np.array(b['mean'])[:,None]+sum(np.array(m)[:,None]*V[f'{k}#{i}'] for i,m in enumerate(b['modes']))
ra=np.maximum(course('rain'),0); T=course('temp')-H['lapse']*V['height']; nd=course('ndvi'); sn=course('snow'); q2=ra**2; Ry=np.log1p(q2.sum(0)); Ty=T.mean(0); g=T.max(0)-T.min(0)
V.update(rain_year=Ry,temp_year=Ty,temp_year2=Ty**2,temp_range=g,latitude=np.abs(90-(q[:,0]+.5)*.2),rain_year2=Ry**2,rain_x_temp=Ry*Ty,rain_season=(q2.max(0)-q2.min(0))/(q2.sum(0)/12+5),warm_season=np.sqrt(np.maximum(T.max(0)-10,0)),range_x_rain=g*Ry,hot=np.maximum(Ty-18,0))
Z=np.clip((np.stack([V[k] for k in R['names']],1)-R['mean'])/R['sd'],-4,4); out=[]; S=R['snow']; B=np.array(R['B'])
for m in (0,3,6,9,11.5):
    a=int(m); b=(a+1)%12; u=m-a; I=lambda f:f[a]*(1-u)+f[b]*u; nb=H['basis']['rain']; rm=np.maximum(np.array(nb['mean'])[a]*(1-u)+np.array(nb['mean'])[b]*u+sum((M[a]*(1-u)+M[b]*u)*V[f'rain#{i}'] for i,M in enumerate(nb['modes'])),0); N=(np.clip(I(nd),-.2,1)-.4)/.25
    y=np.concatenate([np.ones((2000,1)),Z,np.stack([N,N*N,(rm-8)/5,(I(T)-15)/12],1)],1)@B; y=np.exp(np.clip(y,R['low'],R['high'])); y[:,18:21]=R['ice']; s=np.clip((np.clip(I(sn),0,1)-S['from'])/(1-S['from']),0,1); e=np.clip(V['evergreen'],0,1); out.append(dict(month=m,colour=y.round(6).tolist(),snow=np.stack([S['most']*s**S['power'],S['hide_evergreen']*e+S['hide_other']*(1-e)],1).round(6).tolist()))
json.dump(dict(nodes=q.tolist(),out=out),open('work/reference.json','w'))
