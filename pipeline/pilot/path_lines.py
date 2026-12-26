"""PILOT. 150 road lines in each of three places, for path.mjs"""
import json; import graph as g, numpy as np, math
for nm,box in (('alps',(9.375,46.875-1.875/2-0.9375,11.25,46.875)),('up',(80.625,26.25,82.5,28.125)),('andes',(-73.125,-15.0,-71.25,-13.125))):
    xy,E,k=g.build(box,4,25); rng=np.random.default_rng(1); o=k['org']; C=[e for e in E if g.length(e[2])>1500 and np.hypot(*(e[2][-1]-e[2][0]))>800]; out=[]
    for i in rng.choice(len(C),min(150,len(C)),False):
        p=C[i][2]; a=p[0]; q,_,_=g.dense(p,50); out.append(dict(lat=o[1]+a[1]/g.R,lon=o[0]+a[0]/(g.R*k['k']),ex=float(p[-1][0]-a[0]),ey=float(p[-1][1]-a[1]),km=g.length(p)/1000,p=[[float(x),float(y)] for x,y in q-a]))
    json.dump(out,open(f'{g.WORK}/work/lines_{nm}.json','w')); print(nm,len(E),'lines, mean km',sum(g.length(e[2]) for e in E)/len(E)/1000,'sampled',len(out),sum(l['km'] for l in out))
