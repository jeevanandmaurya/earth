"""Step 14. The test: towns of the fifth of the world that nothing was learned from, grown out of the packed file, against the real map.
python test_world.py FILE.bin PART PARTS [N] -> t_NAME_PART.npz: for every window the sums of the real map, of the packed file, of today's settle.js, of one average pattern per country (streets and buildings), and small pictures of the spectrum for the recognition test"""
import sys,time
from testtowns import *; from grown import *; from country import *; from hfeatures import *
from numba import njit
S_=192;PX=2400/S_   # 2.4 km around the middle of the window, 12.5 m a point
def image(rec,r,x0,y0,x1,y1):
    """small streets of a window as a picture, without the main roads (both maps have the same ones)"""
    lat0=90-(r>>8)*1.40625;kx=np.cos(np.radians(lat0-.703125))*.111195;cx=((r&255)+(x0+x1)/256)*1.40625e6-180e6;cy=90e6-((r>>8)+(y0+y1)/256)*1.40625e6;I=np.zeros((S_,S_),'f4');paint(rec,I,cx,cy,kx);return I
@njit(cache=True)
def paint(rec,I,cx,cy,kx):
    i=0;n=len(rec);H=S_*PX/2
    while i+12<=n:
        c=rec[i];k=rec[i+1];m=rec[i+2]+rec[i+3]*256;x=np.int64(np.int32(np.uint32(rec[i+4])|np.uint32(rec[i+5])<<8|np.uint32(rec[i+6])<<16|np.uint32(rec[i+7])<<24));y=np.int64(np.int32(np.uint32(rec[i+8])|np.uint32(rec[i+9])<<8|np.uint32(rec[i+10])<<16|np.uint32(rec[i+11])<<24));j=i+12;i+=12+5*m-4
        if not (4<=c<=7 or c==16 or c==9 or (c==8 and k!=3 and k!=4)): continue
        for q in range(m-1):
            dx=np.int64(np.int16(np.uint16(rec[j])|np.uint16(rec[j+1])<<8));dy=np.int64(np.int16(np.uint16(rec[j+2])|np.uint16(rec[j+3])<<8));j+=4;L=np.hypot(dx*kx,dy*.111195);s=int(L/6)+1
            for u in range(s):
                X=int(((x+dx*u/s-cx)*kx+H)//PX);Y=int((H-(y+dy*u/s-cy)*.111195)//PX)
                if 0<=X<S_ and 0<=Y<S_: I[Y,X]=1.
            x+=dx;y+=dy
WIN=np.outer(np.hanning(S_),np.hanning(S_))
def spectrum(I):
    J=(I-I.mean())*WIN;f=np.fft.fftshift(np.abs(np.fft.fft2(J))**2);f=f[S_//2-64:S_//2+64,S_//2:S_//2+64];return np.log(f.reshape(32,4,16,4).mean((1,3))+.5).astype('f4')
def means(K=256,KB=128):
    """the strongest 'one average pattern per country': of the 256 street and 128 building types, whose numbers were measured where they are used (calibrate.py), the one nearest to the mean of the training cells of the country"""
    f=f'{W}/means2.npz'
    if os.path.exists(f): z=np.load(f);return z['a'],z['b']
    from write import streets,W8
    n=len(CODES);z=np.load(f'{W}/seen_{K}_{KB}.npz');near=lambda m,q:((m[:,None]-q[None])**2).sum(2).argmin(1)
    def mean(co,w,X): cw=np.bincount(co,w,n);m=np.stack([np.bincount(co,w*X[:,j],n) for j in range(X.shape[1])],1);return np.where(cw[:,None]>30,m/np.maximum(cw,1)[:,None],m.sum(0)/cw.sum())
    k=np.load(W+'/street_k.npy');w=np.load(W+'/cell_w.npy');gx,gy=gxy(k);w=np.where(fifth(gx,gy)|(np.load(W+'/poor.npy')[gy>>1,gx>>1]>0),0,w);a=streets(K)[0][near(mean(country(90-(gy+.5)*360/32768,(gx+.5)*360/32768-180),w,np.load(W+'/cell_F.npy',mmap_mode='r'))*W8,z['q'])]
    u=np.load(W+'/sq_i.npy');w=np.where(np.load(W+'/sq_ok.npy')==1,np.load(W+'/sq_w.npy'),0);t=u>>16;x=(t&63)*256+(u&255);y=(t>>6)*256+((u>>8)&255);w=np.where(fifth(x*2,y*2),0,w);b=np.load(f'{W}/htypes_{KB}.npy')[near(mean(country(90-(y+.5)*360/16384,(x+.5)*360/16384-180),w,np.load(W+'/sq_B.npy',mmap_mode='r')),z['qb'])];np.savez(f,a=a,b=b);return a,b
def files(N): return pick(N)
if __name__=='__main__':
    path,part,parts=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);TAG=os.environ.get('TAG',str(parts));N=int(sys.argv[4]) if len(sys.argv)>4 else 1000;t0=time.time();name=os.path.basename(path).split('.')[0];T,R,s,_=pick(N);I=np.array_split(np.arange(N),parts)[part];T=[T[i] for i in I];a,b=means();cen=np.array([[(r>>8)*128+(y0+y1)/2,(r&255)*128+(x0+x1)/2] for r,x0,y0,x1,y1 in T]);co=country(90-cen[:,0]*360/32768,cen[:,1]*360/32768-180);k=np.load(W+'/street_k.npy');bv=np.load(W+'/bld_v.npy',mmap_mode='r');rb=np.zeros((len(I),9,48));rs=np.zeros((len(I),9,112));sv=np.load(W+'/street_v.npy',mmap_mode='r');th=np.random.default_rng(7).uniform(0,np.pi,N)[I]
    for i,(r,x0,y0,x1,y1) in enumerate(T):
        q=np.array([r*16384+y*128+x for y in range(y0,y1) for x in range(x0,x1)]);j=np.minimum(np.searchsorted(k,q),len(k)-1);f=k[j]==q;rb[i][f]=bv[j[f]];rs[i][f]=sv[j[f]]
    out=dict(I=I,T=np.array(T),co=co,rs=rs,rb=rb,x=s['x'][I],y=s['y'][I],size=s['s'][I]);out['ri']=np.stack([image(records(w[0]),*w) for w in T]);J=int(os.environ.get('JOBS','1'))
    C=np.array([(((r>>8)*128+y)*32768+(r&255)*128+x,co[i],th[i],1.,co[i]) for i,(r,x0,y0,x1,y1) in enumerate(T) for y in range(max(0,y0-2),min(128,y1+2)) for x in range(max(0,x0-2),min(128,x1+2))])
    for nm,kw in dict(own=dict(cells=[],types=[],houses=[],file=path),country=dict(cells=C,types=a,houses=b[:,:9]),settle=dict(cells=C[:1],types=a,houses=b[:1,:9],plan='settle')).items():
        if nm!='own' and os.path.exists(f'{W}/t_base_{part}_{TAG}.npz'): continue
        (O,K),B,ms,hms=grow(T,kw['types'],kw['cells'],houses=kw['houses'],file=kw.get('file'),plan=kw.get('plan','grow'),jobs=J,keep=True);out[nm+'_s']=np.stack([o.reshape(9,-1) for o in O]);out[nm+'_b']=np.stack([o.reshape(9,-1) for o in B]);out[nm+'_i']=np.stack([image(q,*w) for q,w in zip(K,T)]);out[nm+'_ms']=np.array([ms,hms]);print(nm,'ms per km2',round(ms,1),round(hms,1),round(time.time()-t0),flush=True)
    if 'settle_s' in out: np.savez_compressed(f'{W}/t_base_{part}_{TAG}.npz',**{q:v for q,v in out.items() if q[:3]!='own'})
    np.savez_compressed(f'{W}/t_{name}_{part}_{TAG}.npz',**{q:v for q,v in out.items() if q[:3]=='own' or q=='I'})
