import numpy as np,torch,json,time,sys,torch.nn as nn,torch.nn.functional as F
D='cuda'; H=json.load(open('cache/head.json')); NAMES=[tuple(n) for n in H['names']]; R=lambda n:np.load(f'cache/{n}.npy',mmap_mode='r'); X,G,Y,W=R('loc'),R('far'),R('y'),R('w'); NL=29; NF=G.shape[1]
LOC=["height","slope","north","east","above_4km","above_15km","above_60km","rough_15km","over_valley_7km","over_valley_30km","river_km","big_river_km","lake_km","sea_km","over_water","warmest","coldest","climate","urban","people","people_15km","people_60km","house_height","town_since","town_km","streams_15km","ice","rock","hollow_4km"]
def i32(v): return (v+2**31)%2**32-2**31
held=lambda t:((i32(i32(t[0]*73856093)^i32(t[1]*19349663))%2**32)>>4)%4==0
TEST=[i for i,n in enumerate(NAMES) if held(n)]; TRAIN=[i for i in range(len(NAMES)) if i not in set(TEST)]; COS=np.array([np.cos(np.radians(90-(n[1]+.5)*7.5)) for n in NAMES],np.float32)
def crop(i,y,x,s): # y, x, s: multiples of 8
    f=slice(y//8,(y+s)//8),slice(x//8,(x+s)//8); return X[i,:,y:y+s,x:x+s],G[i][(slice(None),)+f],Y[i,:,y:y+s,x:x+s],W[i,:,y:y+s,x:x+s]
def prep(b,cos):
    x,g,y,w=(torch.from_numpy(np.stack(a)).to(D,non_blocking=True) for a in zip(*b)); x=x.float()/127.5-1; cl=x[:,17:18]; rk=x[:,27:28]; kg=((cl+1)*127.5).round(); r=((rk+1)*127.5).round().long()&15
    x=torch.cat([x[:,:17],x[:,18:27],x[:,28:],F.one_hot(r[:,0],16).permute(0,3,1,2).float()],1); g=g.float()/127.5-1; y=y.float()/255; y=y/y.sum(1,True).clamp(min=.5); w=w.float()/255; ok=((w[:,0]>.3)&(w[:,1]>0)).float()*w[:,0]
    return x,g,y,ok[:,None],torch.tensor(cos,device=D)[:,None,None,None]
def mean8(a,w): s=F.avg_pool2d(w,8); return F.avg_pool2d(a*w,8)/s.clamp(min=1e-3),s
def up(a): return F.interpolate(a,scale_factor=8,mode='bilinear',align_corners=False)
def spread(m,s): v=(s*4).clamp(max=1); return up(m*v)/up(v).clamp(min=1e-3)
def fit(p,m,ok,n=2):
    for _ in range(n): a,s=mean8(p,ok); p=p*spread(((m+1e-4)/(a+1e-4)).clamp(.1,10),s); p=p/p.sum(1,True).clamp(min=1e-6)
    return p
class Res(nn.Module):
    def __init__(s,c,k=3): super().__init__(); s.a=nn.Conv2d(c,c,k,padding=k//2,groups=1); s.b=nn.Conv2d(c,c,k,padding=k//2); s.n=nn.GroupNorm(8,c)
    def forward(s,x): return x+s.b(F.silu(s.a(F.silu(s.n(x)))))
class Net(nn.Module):
    def __init__(s,ci,cf,w=(48,96,160,224)):
        super().__init__(); s.i=nn.Conv2d(ci,w[0],3,padding=1); s.g=nn.Conv2d(cf,w[3],1); s.gi=nn.Conv2d(cf,w[0],1); s.d=nn.ModuleList(Res(c) for c in w); s.dn=nn.ModuleList(nn.Conv2d(w[k],w[k+1],2,2) for k in range(3)); s.m=nn.Sequential(Res(w[3]),Res(w[3])); s.u=nn.ModuleList(nn.Conv2d(w[k+1],w[k],1) for k in range(3)); s.e=nn.ModuleList(Res(w[k]) for k in range(3)); s.o=nn.Conv2d(w[0],10,1); nn.init.zeros_(s.o.weight); nn.init.zeros_(s.o.bias)
    def forward(s,x,g):
        h=s.i(x)+up(s.gi(g)); k=[]
        for j in range(3): h=s.d[j](h); k.append(h); h=s.dn[j](h)
        h=s.m(s.d[3](h)+s.g(g))
        for j in (2,1,0): h=s.e[j](F.interpolate(s.u[j](h),scale_factor=2,mode='nearest')+k[j])
        return s.o(h)
def run(net,b,cos,drop=None):
    x,g,y,ok,c=prep(b,cos); 
    if drop is not None: x,g=drop(x,g)
    m,s=mean8(y,ok); q=spread(m,s)
    with torch.autocast('cuda',dtype=torch.float16): z=net(x,g)
    p=torch.softmax(torch.log(q+2e-3)+z.float(),1); return fit(p,m,ok),q,y,ok*c
def exam(net,tiles=TEST,drop=None):
    net.eval(); a=b=w=0; by=torch.zeros(2,10,device=D)
    with torch.no_grad():
        for i in tiles:
            p,q,y,o=run(net,[crop(i,0,0,448)],[COS[i]],drop); e=((p-y)**2*o).sum((0,2,3)); f=((q-y)**2*o).sum((0,2,3)); by[0]+=e; by[1]+=f; w+=o.sum().item()
    net.train(); a,b=by.sum(1).tolist(); return a/w,b/w,1-a/b,(1-by[0]/by[1]).tolist()
def train(net,secs,bs=5,s=192,lr=2e-3,tiles=TRAIN,log=60,drop=None,wd=.02,name='net'):
    from concurrent.futures import ThreadPoolExecutor
    pr=np.maximum(COS[tiles],.15)*np.array([np.mean(W[i,0,::16,::16])/255+.02 for i in tiles]); pr/=pr.sum(); rng=np.random.default_rng(1); opt=torch.optim.AdamW(net.parameters(),lr=lr,weight_decay=wd,betas=(.9,.98)); sc=torch.amp.GradScaler(); t0=time.time(); n=0; last=t0; acc=[]
    def make():
        i=rng.choice(len(tiles),bs,p=pr); q=[(tiles[j],8*int(rng.integers(0,(448-s)//8+1)),8*int(rng.integers(0,(448-s)//8+1)),s) for j in i]; return [tuple(np.array(a) for a in crop(*t)) for t in q],[float(COS[t[0]]) for t in q]
    with ThreadPoolExecutor(3) as ex:
        fu=[ex.submit(make) for _ in range(8)]
        while True:
            u=(time.time()-t0)/secs
            if u>=1: break
            for g in opt.param_groups: g['lr']=lr*min(1,(n+1)/200)*(.5+.5*np.cos(np.pi*u))+1e-5
            b,c=fu.pop(0).result(); fu.append(ex.submit(make)); p,q,y,o=run(net,b,c,drop); l=((p-y)**2*o).sum()/o.sum().clamp(min=1)+.02*(-(y*torch.log(p+1e-4)).sum(1,True)*o).sum()/o.sum().clamp(min=1); opt.zero_grad(set_to_none=True); sc.scale(l).backward(); sc.unscale_(opt); nn.utils.clip_grad_norm_(net.parameters(),1.); sc.step(opt); sc.update(); n+=1; acc.append(l.item())
            if time.time()-last>log: last=time.time(); e=exam(net,TEST[::6]); print(f'{last-t0:.0f}s step {n} loss {np.mean(acc):.4f} unseen {e[0]:.4f} flat {e[1]:.4f} explained {e[2]*100:.1f}%',flush=True); acc=[]
    torch.save(net.state_dict(),name+'.pt'); return n
