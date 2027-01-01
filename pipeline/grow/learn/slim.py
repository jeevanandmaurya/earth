# the function for the app: small enough for WebAssembly, no norms over space, everything exact to repeat. d: causes -> land; the missing facts: CH whole numbers for every 4 x 4 cells
from net import *
def pixn(x): return x/torch.sqrt((x*x).mean(1,True)+1e-4)
class B(nn.Module):
    def __init__(s,c,e=2): super().__init__(); s.d=nn.Conv2d(c,c,5,padding=2,groups=c); s.a=nn.Conv2d(c,c*e,1); s.b=nn.Conv2d(c*e,c,1); nn.init.normal_(s.b.weight,std=.02); nn.init.zeros_(s.b.bias)
    def forward(s,x): return x+s.b(F.relu(s.a(pixn(s.d(x)))))
class Slim(nn.Module): # causes at full size are folded 2 x 2 first
    def __init__(s,ci,cf,cz,w=(16,64,128,192),n=(1,2,2,3)):
        super().__init__(); s.i0=nn.Conv2d(ci,w[0],1); s.i1=nn.Conv2d(ci,w[1],2,2); s.z=nn.Conv2d(cz,w[2],1); s.g=nn.Conv2d(cf,w[3],1)
        s.b0=nn.Sequential(*[B(w[0]) for _ in range(n[0])]); s.b1=nn.Sequential(*[B(w[1]) for _ in range(n[1])]); s.b2=nn.Sequential(*[B(w[2]) for _ in range(n[2])]); s.b3=nn.Sequential(*[B(w[3]) for _ in range(n[3])]); s.d1=nn.Conv2d(w[0],w[1],2,2); s.d2=nn.Conv2d(w[1],w[2],2,2); s.d3=nn.Conv2d(w[2],w[3],2,2)
        s.u2=nn.Conv2d(w[3],w[2],1); s.u1=nn.Conv2d(w[2],w[1],1); s.u0=nn.Conv2d(w[1],w[0],1); s.c2=B(w[2]); s.c1=B(w[1]); s.c0=B(w[0]); s.o=nn.Conv2d(w[0],10,1); nn.init.zeros_(s.o.weight); nn.init.zeros_(s.o.bias)
    def forward(s,x,g,z):
        a=s.b0(s.i0(x)); b=s.b1(s.d1(a)+s.i1(x)); c=s.b2(s.d2(b)+s.z(z)); d=s.b3(s.d3(c)+s.g(g)); U=lambda v: F.interpolate(v,scale_factor=2,mode='bilinear',align_corners=False)
        c=s.c2(c+U(s.u2(d))); b=s.c1(b+U(s.u1(c))); a=s.c0(a+U(s.u0(b))); return s.o(a)
class Codec(nn.Module):
    def __init__(s,ci,cf,ch):
        super().__init__(); s.ch=ch; s.net=Slim(ci,cf,ch); s.enc=nn.Sequential(nn.Conv2d(21,64,3,padding=1),nn.SiLU(),nn.Conv2d(64,64,2,2),Res(64),nn.Conv2d(64,96,2,2),Res(96),Res(96),nn.Conv2d(96,ch,1)); s.pi=nn.Conv2d(ci,64,4,4); s.pg=nn.Conv2d(cf,64,1); s.pr=nn.Sequential(B(64),B(64),nn.Conv2d(64,ch*2,1)); nn.init.zeros_(s.pr[2].weight); nn.init.zeros_(s.pr[2].bias)
    def prior(s,x,g): p=s.pr(s.pi(x)+F.interpolate(s.pg(g),scale_factor=2,mode='nearest')).float(); return p[:,:s.ch],(p[:,s.ch:]*.5).clamp(-3.4,3.2) # mean, ln of the spread
    def forward(s,x,g,q,y,ok,hard):
        e=s.enc(torch.cat([(y-q)*4*(ok>0),q,(ok>0).float()],1)).float(); mu,ls=s.prior(x,g); sg=ls.exp(); l=(F.max_pool2d(ok,4)>0).float(); v=(torch.round(e-mu)+mu) if hard else e+torch.rand_like(e)-.5
        c=lambda t: torch.sigmoid(t*1.7); d=v-mu; bits=-(torch.log2((c((d+.5)/sg)-c((d-.5)/sg)).clamp(min=1e-6)))*l; return s.net(x,g,v*l),bits
def runc(net,b,cos,hard):
    x,g,y,ok,c=prep(b,cos); m,s=mean8(y,ok); q=spread(m,s)
    with torch.autocast('cuda',dtype=torch.float16): z,bits=net(x,g,q,y,ok,hard)
    p=torch.softmax(torch.log(q+2e-3)+z.float(),1); return fit(p,m,ok),q,y,ok*c,bits
def examc(net,tiles):
    net.eval(); a=f=w=Bt=0
    with torch.no_grad():
        for i in tiles: p,q,y,o,bits=runc(net,[crop(i,0,0,448)],[COS[i]],True); a+=((p-y)**2*o).sum().item(); f+=((q-y)**2*o).sum().item(); w+=o.sum().item(); Bt+=bits.sum().item()
    net.train(); return a/w,f/w,1-a/f,Bt/len(tiles)*532/8e6
def macs(w=(16,64,128,192),n=(1,2,2,3),ci=43):
    b=lambda c: 25*c+4*c*c; return (ci*w[0]+(n[0]+1)*b(w[0])+w[0]*10)*200704+(4*ci*w[1]+(n[1]+1)*b(w[1])+w[1]*w[0]+4*w[0]*w[1])*50176+((n[2]+1)*b(w[2])+4*w[1]*w[2]+w[2]*w[1])*12544+(n[3]*b(w[3])+4*w[2]*w[3]+w[3]*w[2]+54*w[3])*3136
if __name__=='__main__':
    secs,LAMB,CH,NAME=float(sys.argv[1]),float(sys.argv[2]),int(sys.argv[3]),sys.argv[4]; torch.manual_seed(1); net=Codec(43,NF,CH).to(D)
    if len(sys.argv)>5: net.load_state_dict(torch.load(sys.argv[5]+'.pt'))
    print('params net %.3fM prior %.3fM, %.1f GMAC a tile'%(sum(p.numel() for p in net.net.parameters())/1e6,sum(p.numel() for q in (net.pi,net.pg,net.pr) for p in q.parameters())/1e6,macs()/1e9),flush=True)
    tiles=TRAIN if 'all' not in NAME else list(range(len(NAMES))); from concurrent.futures import ThreadPoolExecutor
    pr=np.maximum(COS[tiles],.15)*np.array([np.mean(W[i,0,::16,::16])/255+.02 for i in tiles]); pr/=pr.sum(); rng=np.random.default_rng(1); lr=2.5e-3; opt=torch.optim.AdamW(net.parameters(),lr=lr,weight_decay=.01,betas=(.9,.98)); sc=torch.amp.GradScaler(); t0=last=time.time(); n=0
    def make(): i=rng.choice(len(tiles),5,p=pr); q=[(tiles[j],8*int(rng.integers(0,33)),8*int(rng.integers(0,33)),192) for j in i]; return [tuple(np.array(a) for a in crop(*t)) for t in q],[float(COS[t[0]]) for t in q]
    with ThreadPoolExecutor(3) as ex:
        fu=[ex.submit(make) for _ in range(8)]
        while time.time()-t0<secs:
            u=(time.time()-t0)/secs
            for g in opt.param_groups: g['lr']=lr*min(1,(n+1)/200)*(.5+.5*np.cos(np.pi*u))+1e-5
            b,c=fu.pop(0).result(); fu.append(ex.submit(make)); p,q,y,o,bits=runc(net,b,c,u>.8); l=((p-y)**2*o).sum()/o.sum().clamp(min=1)+LAMB*min(1,u*5+.05)*bits.sum()/o.sum().clamp(min=1); opt.zero_grad(set_to_none=True); sc.scale(l).backward(); sc.unscale_(opt); nn.utils.clip_grad_norm_(net.parameters(),1.); sc.step(opt); sc.update(); n+=1
            if time.time()-last>90: last=time.time(); e=examc(net,TEST[::6]); print(f'{last-t0:.0f}s step {n} unseen {e[0]:.4f} flat {e[1]:.4f} explained {e[2]*100:.1f}% world {e[3]:.2f} MB',flush=True); torch.save(net.state_dict(),NAME+'.pt')
    torch.save(net.state_dict(),NAME+'.pt'); e=examc(net,TEST); print(f'ALL UNSEEN {e[0]:.4f} flat {e[1]:.4f} explained {e[2]*100:.1f}% world {e[3]:.2f} MB')
