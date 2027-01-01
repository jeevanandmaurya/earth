# net -> net.bin for the app (numbers of one byte), and what the encoder wants to store for every tile
from slim import *; import os
NAME=sys.argv[1]; st=torch.load(NAME+'.pt'); CH=st['enc.7.weight'].shape[0]; net=Codec(43,NF,CH).to(D); net.load_state_dict(st); net.eval()
def q8(w): # w: outputs first -> inputs x outputs, one unit for each output
    w=w.detach().float().cpu().numpy(); s=np.maximum(np.abs(w).max(0)/127,1e-12); return s.astype(np.float32),np.clip(np.round(w/s),-127,127).astype(np.int8)
o=bytearray(); i32b=lambda *v:o.extend(np.array(v,np.int32).tobytes())
def put(w): s,b=q8(w); o.extend(s.tobytes()); o.extend(b.tobytes()); o.extend(b'\0'*(-b.size%4)); return s,b
def lin(c): # conv with kernel k = stride: inputs ordered place by place (row, column), then channel
    w=c.weight; m,n,k,_=w.shape; w=w.permute(2,3,1,0).reshape(k*k*n,m); i32b(k*k*n,m); s,b=put(w); o.extend(c.bias.detach().float().cpu().numpy().tobytes()); c.weight.data=torch.from_numpy(b.astype(np.float32)*s).to(D).reshape(k,k,n,m).permute(3,2,0,1).contiguous()
def block(b):
    c=b.d.weight.shape[0]; i32b(c); s,q=put(b.d.weight.reshape(c,25).T); b.d.weight.data=torch.from_numpy(q.astype(np.float32)*s).to(D).T.reshape(c,1,5,5).contiguous(); o.extend(b.d.bias.detach().float().cpu().numpy().tobytes()); lin(b.a); lin(b.b)
n=net.net; L=[net.pi,net.pg,net.pr[2],n.i0,n.i1,n.z,n.g,n.d1,n.d2,n.d3,n.u2,n.u1,n.u0,n.o]; BL=[net.pr[0],net.pr[1],*n.b0,*n.b1,*n.b2,*n.b3,n.c2,n.c1,n.c0]
from prep import UNIT,LOG
un=np.zeros(29,np.float32)
for k,v in UNIT.items(): un[k]=v
i32b(H['k'],CH,len(L),len(BL)); o.extend(np.array(H['lo'],np.float32).tobytes()); o.extend(np.array(H['hi'],np.float32).tobytes()); o.extend(un.tobytes())
for l in L: lin(l)
for b in BL: block(b)
open(NAME+'.net','wb').write(o); print('net',len(o),'bytes; with one-byte weights:',end=' ',flush=True); e=examc(net,TEST[::6]); print('explained %.1f%% world %.2f MB'%(e[2]*100,e[3]),flush=True)
os.makedirs(NAME+'_e',exist_ok=True)
def pad(a): return np.pad(a,((0,0),(0,4),(0,4)),mode='edge')
with torch.no_grad():
    for i,t in enumerate(NAMES):
        x,g,y,ok,c=prep([(pad(X[i]),G[i],pad(Y[i]),pad(W[i]))],[1.]); m,s=mean8(y,ok); q=spread(m,s); e=net.enc(torch.cat([(y-q)*4*(ok>0),q,(ok>0).float()],1)).float()[0].permute(1,2,0).cpu().numpy(); l=(F.max_pool2d(ok,4)>0)[0,0].cpu().numpy(); e[~l]=0; e.astype(np.float32).tofile(f'{NAME}_e/{t[0]}_{t[1]}.f32')
        if t==TEST_T if (TEST_T:=NAMES[TEST[10]]) else 0:
            mu,ls=net.prior(x,g); v=torch.round(torch.nan_to_num(torch.from_numpy(e).to(D).permute(2,0,1)[None])-mu)+mu; z=net.net(x,g,v*torch.from_numpy(l).to(D)[None,None]); np.savez('ref_tile.npz',t=t,mu=mu.cpu().numpy(),ls=ls.cpu().numpy(),z=z.float().cpu().numpy())
print('done')
