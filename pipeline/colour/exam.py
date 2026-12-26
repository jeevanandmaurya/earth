import numpy as np,subprocess,json,struct,io,sys; from PIL import Image
z=np.load('cover/cover_fine/v1/examiner.npz'); T=z['rgb']/float(z['scale']); bad=(z['rgb'][...,0]==65535)|(z['days']==0); IM=np.linalg.inv(np.array([[-.2082,.3399,.8684],[.2098,.7773,.0129],[1.1818,-.1397,-.0421]])); T=np.maximum((T@IM.T)[...,::-1],.002)
json.dump([[float(a),float(b)] for a,b in zip(z['north'],z['west'])],open('areas.json','w'))
open('exam.mjs','w').write('''import {readFileSync as R,writeFileSync} from 'node:fs'; import {Land} from '../emerge/web/src/land.js'; import {unpack} from '../emerge/web/src/raster.js'; const A='../emerge/web/assets/',f=n=>new Uint8Array(R(A+n)),L=new Land(f('facts.bin'),f('rules.json'),f('cover.bin')),P=JSON.parse(R('areas.json')),o=new Float32Array(P.length*4*8100*3),w=new Float32Array(P.length*8100);
P.forEach(([n,e],a)=>{for(let y=0;y<90;y++)for(let x=0;x<90;x++)0; const ks=new Map(); for(let y=0;y<90;y++)for(let x=0;x<90;x++){const Y=Math.round((90-n)*60)+y,X=Math.round((e+180)*60)+x,tx=X/450|0,ty=Y/450|0,k=tx+'_'+ty; if(!ks.has(k)){let c; try{c=unpack(f(`packs/${tx/3|0}_${ty/3|0}.bin`)).find(q=>q.tx===tx&&q.ty===ty)?.cover}catch{} const S=c&&L.shares(tx,ty,c); ks.set(k,S?[S,[0,3,6,9].map(m=>L.colours(tx,ty,S,m))]:null);} const t=ks.get(k); if(!t)continue; const p=(Y-ty*450+1)*452+X-tx*450+1; w[a*8100+y*90+x]=1-t[0].s[p*11+7]/16384; for(let m=0;m<4;m++)for(let c=0;c<3;c++)o[((a*4+m)*8100+y*90+x)*3+c]=t[1][m][p*3+c];}}); writeFileSync('exam.f32',Buffer.from(o.buffer)); writeFileSync('exam_w.f32',Buffer.from(w.buffer));''')
subprocess.run(['node','exam.mjs'],check=True); G=np.fromfile('exam.f32','f4').reshape(T.shape); land=np.fromfile('exam_w.f32','f4').reshape(40,90,90)>.7
def lab(c):
    c=np.clip(c,0,1)@np.array([[.4124,.3576,.1805],[.2126,.7152,.0722],[.0193,.1192,.9505]]).T/np.array([.9505,1,1.089]); f=np.where(c>.008856,np.cbrt(c),7.787*c+16/116); return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
lin=lambda v:np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4); S=[np.asarray(Image.open(f'../roads/web/assets/season_{i}.webp').convert('RGB')) for i in range(4)]; H,W_=S[0].shape[:2]; O=np.zeros_like(G)
for a in range(40):
    la=z['north'][a]-(np.arange(90)+.5)/60; lo=z['west'][a]+(np.arange(90)+.5)/60; iy=((90-la)/180*H).astype(int); ix=((lo+180)/360*W_).astype(int)%W_
    for m in range(4): O[a,m]=lin(S[m][iy][:,ix]/255.)
def old(a):
    n,w=z['north'][a],z['west'][a]; out=np.zeros((90,90,3)); c={}
    for y in range(90):
        for x in range(90):
            Y=round((90-n)*60)+y; X=round((w+180)*60)+x; k=(X//450,Y//450)
            if k not in c:
                c[k]=None
                try: b=open(f'../roads/web/assets/packs/{k[0]//3}_{k[1]//3}.bin','rb').read()
                except OSError: continue
                for i in range(struct.unpack_from('<I',b)[0]):
                    tx,ty,_,_,_,o,l=struct.unpack_from('<BBHIIII',b,4+20*i)
                    if (tx,ty)==k: c[k]=lin(np.asarray(Image.open(io.BytesIO(b[o:o+l])).convert('RGB'))/255.)
            if c[k] is not None: out[y,x]=c[k][Y-k[1]*450+1,X-k[0]*450+1]
    return out
for a in range(40): O[a,2]=old(a)
LT,LG,LO=lab(T),lab(G),lab(O); ok=land[:,None]&~bad; dG=np.sqrt(((LG-LT)**2).sum(-1)); dO=np.sqrt(((LO-LT)**2).sum(-1))
for m,n in enumerate('Jan Apr Jul Oct'.split()): q=ok[:,m]; print(n,'generated %.1f | satellite pictures in the app %.1f | generated worse than 10: %.0f %%'%(np.median(dG[:,m][q]),np.median(dO[:,m][q]),100*(dG[:,m][q]>10).mean()))
# pattern: how well light and dark inside an area agree
r=[[np.corrcoef(L[a,2,...,0][ok[a,2]],LT[a,2,...,0][ok[a,2]])[0,1] for L in (LG,LO)] for a in range(40) if ok[a,2].sum()>2000]; print('July pattern inside areas (1 = same): generated %.2f, satellite pictures %.2f'%tuple(np.nanmedian(r,0))); print('contrast inside areas, July: true %.1f generated %.1f old %.1f'%tuple(np.median([L[a,2,...,0][ok[a,2]].std() for a in range(40) if ok[a,2].sum()>2000]) for L in (LT,LG,LO)))
w=[(np.median(dG[a,2][ok[a,2]]),a) for a in range(40) if ok[a,2].sum()>500]; print('worst in July',[(round(d,1),str(z['climate'][a]),float(z['north'][a]),float(z['west'][a])) for d,a in sorted(w)[-6:]])
