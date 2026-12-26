import numpy as np,sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); import examine as e
D=np.load('world.npz'); kg=D['kg'].astype(int); te=D['test']; ar=np.cos(np.radians(89.95-D['row']*.1)); cov=D['share'].argmax(0); 
for nm,key in (('one colour',kg*0),('climate zone',kg),('climate zone + main cover',kg*11+cov)):
    o=[]
    for m in (1,4,7,10):
        t=D[f't{m}']; ok=~np.isnan(t[:,0])&(D[f's{m}']<5)&(D['snow'][m-1]<.05); a=ok&~te; b=ok&te; N=key.max()+1; w=np.bincount(key[a],ar[a],N); T=np.stack([np.bincount(key[a],ar[a]*t[a,c],N)/np.maximum(w,1e-9) for c in range(3)],1); T[w==0]=t[a].mean(0); o.append(e.wmed(np.sqrt(((e.lab(T[key[b]].astype('f4'))-e.lab(np.clip(t[b],0,1)))**2).sum(1)),ar[b]))
    print(nm,np.round(o,1))
