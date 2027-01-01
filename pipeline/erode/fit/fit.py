import numpy as np,subprocess,sys,time,os
from concurrent.futures import ThreadPoolExecutor
sys.argv=['x','e0.f32']; exec(open('score.py').read().split("t=look(T)")[0]); d=28.75
g=np.fromfile('gc.f32',np.float32).reshape(128,128); R=np.fromfile('gr.f32',np.float32).reshape(-1,4); F=np.fromfile('gcT.f32',np.float32).reshape(2048,2048); SQ={'A':(40,40),'B':(8,70),'C':(50,2)}; TR={}
for k,(y,x) in SQ.items(): g[y:y+48,x:x+48].tofile(f's{k}.f32'); r=R.copy(); m=r[:,0]>-1e8; r[m,0]-=x*460; r[m,1]-=y*460; r.tofile(f'r{k}.f32'); q=F[y*16:(y+48)*16,x*16:(x+48)*16].copy(); print(k,'missing',(q<0).mean()); TR[k]=look(q)
def run(p,k,i): o=f'fit{i}.f32'; subprocess.run([os.path.abspath('growt/release/erode.exe'),f's{k}.f32','48',f'r{k}.f32',o,'4']+[f'{a}={b:.4f}' if a[0]!='t' or a=='thin' else f'{a}={int(b)}' for a,b in p.items()],stdout=subprocess.DEVNULL,check=True); q=look(rd(o)); os.remove(o); return q
def loss(q,t): return 2*np.mean(np.log(np.array(q[0])/t[0])**2)+np.mean(np.log(np.array(q[2])/t[2])**2)*1.+.06*np.mean((np.clip(q[1],-2,2)-np.array(t[1]))**2)
B=dict(cut=(5,160),creep=(.002,.15),loose=(.35,1.1),stand=(.3,4),bed=(.2,3),thin=(.05,1),fill=(.02,1),rough=(.03,.8),hold=(.2,1),slack=(5,50)); rng=np.random.default_rng(int(time.time())%1000); best=None
LG=lambda p:{k:np.exp(np.log(a)+(np.log(b)-np.log(a))*v) for (k,(a,b)),v in zip(B.items(),p)}
t0=time.time(); pop=[rng.random(len(B)) for _ in range(40)]; seen=[]
with ThreadPoolExecutor(5) as ex:
    while time.time()-t0<50:
        r=list(ex.map(lambda a:loss(run(dict(LG(a[1]),t1=6,t2=6,t3=6,turns=6),'A',a[0]),TR['A']),enumerate(pop))); seen+=list(zip(r,pop)); seen.sort(key=lambda a:a[0]); seen=seen[:10]; M=np.array([p for _,p in seen]); sd=M.std(0)*1.1+.01; pop=[np.clip(M[rng.integers(len(M))]*.5+M.mean(0)*.5+rng.normal(size=len(B))*sd,0,1) for _ in range(20)]
p=dict(LG(seen[0][1]),t1=6,t2=6,t3=6,turns=6); print('best %.4f'%seen[0][0],{k:round(float(v),3) for k,v in p.items()})
f=lambda v:' '.join('%6.2f'%x for x in v)
for k in SQ: q=run(p,k,99); t=TR[k]; print(k,'real',f(t[0]),'|',f(t[1]),'|',f(t[2])); print(k,'ours',f(q[0]),'|',f(q[1]),'|',f(q[2]),'| %.2f | %.2f'%(np.corrcoef(np.log(t[3]+1).ravel(),np.log(q[3]+1).ravel())[0,1],np.corrcoef(t[4].ravel(),q[4].ravel())[0,1]))
