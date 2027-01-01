# python pairs.py plan : the best part of each placed photo -> views.json for views.mjs; python pairs.py show : photo and app side by side -> pairs.jpg
import json,sys,numpy as np,cv2,os
S2=os.environ.get('VIEWS','.')+'/'; ids=['ISS057-E-58933','ISS028-E-6776','ISS061-E-52524','ISS034-E-26407','ISS036-E-11077','ISS040-E-82353']
ids=[i for i in (sys.argv[2].split(',') if len(sys.argv)>2 else ids) if os.path.exists(f'patch/{i}.npz')]; M={o['id']:o for o in json.load(open('iss/meta.json'))}; HK=float(os.environ.get('HK',170)); V=[]; P={}
for i in ids:
    z=np.load(f'patch/{i}.npz'); m=z['m'].astype(np.float32); la=np.linspace(z['la'][0],z['la'][1],m.shape[0]); lo=np.linspace(z['lo'][0],z['lo'][1],m.shape[1]); c=np.cos(np.radians(la.mean())); hh=int(HK/.463/2)*2; ww=int(HK*1.5/.463/c/2)*2
    a=cv2.boxFilter(np.pad(m,((hh//2,),(ww//2,))),-1,(ww,hh),normalize=True); a=a[hh//2:-(hh//2),ww//2:-(ww//2)][:m.shape[0],:m.shape[1]]; y,x=np.unravel_index(a.argmax(),a.shape); o=M[i]; V.append(dict(id=i,lat=float(la[y]),lon=float(lo[x]),range=HK/.8284*1000,tilt=0,heading=0,fov=.7853981634,t=o['date'].replace('.','-')+'T'+o['time']+'Z'))
    A=np.float32([[ww/1200,0,x-ww/2],[0,hh/800,y-hh/2]]); P[i]=cv2.warpAffine(z['rgb'],A,(1200,800),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)
json.dump(V,open(S2+'views.json','w'))
if sys.argv[1]=='show':
    R=[]
    for v in V:
        i=v['id']; e=np.fromfile(S2+f'iss_{i}.rgba',np.uint8).reshape(800,1200,4)[::-1,:,:3]; R.append(np.hstack([P[i],e]))
        a=P[i].astype(float).reshape(-1,3); b=e.astype(float).reshape(-1,3); print(i,'photo',a.mean(0).round(),'spread %.0f'%a.mean(1).std(),'| ours',b.mean(0).round(),'spread %.0f'%b.mean(1).std())
    n=len(R); T=[cv2.resize(r,(960,320),interpolation=cv2.INTER_AREA) for r in R]; 
    if n%2: T.append(T[0]*0)
    cv2.imwrite('pairs.jpg',np.vstack([np.hstack(T[k:k+2]) for k in range(0,len(T),2)])[...,::-1],[1,88])
