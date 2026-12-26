"""PILOT. From the 48 sample cells to the whole world: ratio estimate by km of road, with the 95 % range of a bootstrap. Reads work/out/world_*.json"""
import os; os.chdir(os.environ['MAP_WORK'])
import json,numpy as np,sys,glob
w=np.load('work/cellkm.npy'); rng=np.random.default_rng(1)
for f in sorted(glob.glob('work/out/world_*.json')):
    H=json.load(open(f)); cl=H['classes']; tot=w[:cl].sum(); pps=w[:4].sum(0); r=[];x=[];y=[]
    for c in H['cells']:
        i=int((c['box'][1]+90)/1.875)*192+int((c['box'][0]+180)/1.875); r.append(c['n']/pps[i]); x.append(w[:cl,i].sum()/pps[i])
    r,x=np.array(r),np.array(x); W=w[:4].sum(); e=r.mean()*W; ratio=r.mean()/x.mean()*tot
    b=[(lambda j:(r[j].mean()/x[j].mean()*tot))(rng.integers(0,len(r),len(r))) for _ in range(4000)]
    print(f[15:-5],'world km',round(tot/1e6,2),'M | MB',round(ratio/1e6,2),'95% range',np.round(np.percentile(b,[2.5,97.5])/1e6,1),'B/km',round(ratio/tot,2))
