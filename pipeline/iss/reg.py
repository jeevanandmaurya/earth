# places ISS photos on the map: station position and sun are known; the angles of the camera and a small error of the position are found by matching real relief, water and cover
import numpy as np,cv2,json,os,sys,time
from functools import lru_cache
ROOT=os.environ['LEARN']; PK=os.environ['PACKETS'] # LEARN: where pipeline/grow/learn left its cache/, with the photos in iss/
H=json.load(open(ROOT+'/cache/head.json')); ID={tuple(n):i for i,n in enumerate(H['names'])}; Y=np.load(ROOT+'/cache/y.npy',mmap_mode='r'); W=np.load(ROOT+'/cache/w.npy',mmap_mode='r'); X=np.load(ROOT+'/cache/loc.npy',mmap_mode='r'); R=6371.
@lru_cache(12)
def tile(tx,ty): # 450 x 450: height, water, river, cover 10
    i=ID.get((tx%48,ty)); o=np.zeros((450,450,13),np.float32)
    if i is None: o[...,1]=1; return o
    b=np.fromfile(f'{PK}/{tx%48}_{ty}.pkt',np.uint8); q=b[:4+8*12].view(np.uint32); h=b[q[3]:q[3]+q[4]].view(np.float32).reshape(454,454)[2:452,2:452]
    w=W[i,0,1:451,1:451].astype(np.float32)/255; o[...,0]=np.maximum(h,0); o[...,1]=1-w; d=X[i,10,1:451,1:451].astype(np.float32)/255*(H['hi'][10]-H['lo'][10])+H['lo'][10]; o[...,2]=np.exp(-np.sinh(d)*2/2.5); o[...,3:]=Y[i,:,1:451,1:451].transpose(1,2,0).astype(np.float32)/255*w[...,None]; return o
def area(la,lo,r): # 1 arc minute mosaic; returns array, row0 (from the north pole), col0 (from 180 W)
    y0,y1=max(0,int((90-la-r)//7.5)),min(23,int((90-la+r)//7.5)); k=r/max(.2,np.cos(np.radians(la))); x0,x1=int((lo+180-k)//7.5),int((lo+180+k)//7.5); return np.vstack([np.hstack([tile(x,y) for x in range(x0,x1+1)]) for y in range(y0,y1+1)]),y0*450,x0*450
def unit(la,lo): a,b=np.radians(la),np.radians(lo); return np.array([np.cos(a)*np.cos(b),np.cos(a)*np.sin(b),np.sin(a)])
def frame(la,lo): u=unit(la,lo); e=np.array([-np.sin(np.radians(lo)),np.cos(np.radians(lo)),0]); return e,np.cross(u,e),u
class Shot:
    def __init__(s,o,fw,img): # fw: width of the sensor / focal length
        s.o=o; s.img=img; s.nad=o['nad']; s.alt=float(o['alt']); s.fw=fw; c=o['cen'] or o['ml']; s.cen=c; s.M,s.r0,s.c0=area((s.nad[0]+c[0])/2,(s.nad[1]+c[1])/2,abs(s.nad[0]-c[0])/2+4.2); m=s.M; lat=90-(s.r0+np.arange(m.shape[0])+.5)/60; gy=np.gradient(m[...,0],1853.,axis=0); gx=np.gradient(m[...,0],axis=1)/(1853.*np.cos(np.radians(lat)))[:,None]
        el,az=np.radians(float(o['sun'])),np.radians(float(o['saz'])); sh=(np.sin(el)+np.cos(el)*(-gx*np.sin(az)+gy*np.cos(az)))/np.sqrt(1+gx*gx+gy*gy); s.h=m[...,0]; s.L=np.dstack([np.clip(sh/np.sin(el)-1,-1,1.5)*6,m[...,1:]]).astype(np.float32); s.hazy=np.hypot(gx,gy)
    def place(s,p,W_,H_): # p: direction e, n (degrees on the ground from the centre), roll, log of the scale, nadir e, n. -> lat, lon of the pixels
        la0,lo0=s.nad[0]+p[5],s.nad[1]+p[4]; e,n,u=frame(la0,lo0); pos=u*(R+s.alt); t=unit(s.cen[0]+p[1],s.cen[1]+p[0]/max(.2,np.cos(np.radians(s.cen[0]))))*R-pos; f=t/np.linalg.norm(t); a=np.cross(f,n if abs(f@n)<.95 else e); a/=np.linalg.norm(a); b=np.cross(a,f); c,z=np.cos(p[2]),np.sin(p[2]); rt,up=a*c+b*z,b*c-a*z; k=s.fw*np.exp(p[3])
        x=((np.arange(W_)+.5)/W_-.5)*k; y=(.5-(np.arange(H_)+.5)/H_)*k*H_/W_; d=f+x[None,:,None]*rt+y[:,None,None]*up; d/=np.linalg.norm(d,axis=2,keepdims=True); hk=0.
        for it in range(3):
            B=d@pos; q=B*B-(pos@pos-(R+hk)**2); ok=q>0; r=pos+d*(-B-np.sqrt(np.maximum(q,0)))[...,None]; la=np.degrees(np.arcsin(np.clip(r[...,2]/np.linalg.norm(r,axis=2),-1,1))); lo=np.degrees(np.arctan2(r[...,1],r[...,0]))
            if it<2: i,j,g=s.ij(la,lo); hk=np.where(g,s.h[i,j]/1000.,0)
        return la,lo,ok
    def ij(s,la,lo): i=((90-la)*60-s.r0).astype(int); j=(((lo+180-s.c0/60)%360)*60).astype(int); g=(i>=0)&(j>=0)&(i<s.h.shape[0])&(j<s.h.shape[1]); return np.where(g,i,0),np.where(g,j,0),g
    def target(s,w,sig):
        h=int(round(w*s.img.shape[0]/s.img.shape[1])); a=cv2.resize(s.img,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255; lin=a**2.2+.003; v=lin.max(2); sat=1-lin.min(2)/v; cloud=(sat<.28)&(v>.42); dark=v<.006; m=1-np.maximum(cloud,dark).astype(np.float32); m=cv2.erode(m,np.ones((3,3))); l=np.log(lin); T=np.dstack([l.mean(2),.8*(l[...,2]-l[...,0]),.8*(l[...,1]-.5*(l[...,0]+l[...,2]))]); return T,m,sig*w
    def score(s,p,tg,full=False):
        T,m,sg=tg; h,w=m.shape; la,lo,ok=s.place(p,w,h); i,j,g=s.ij(la,lo); g&=ok
        if g.mean()<.7: return 0.
        A=s.L[i,j]; m=m*g; k=int(sg*2)|1; bl=lambda a: cv2.blur(cv2.blur(a,(k,k)),(k,k)); n=bl(m)+1e-3; hp=lambda a: (a-np.dstack([bl(a[...,q]*m)/n for q in range(a.shape[2])]))*m[...,None]
        A=hp(A).reshape(-1,A.shape[2]); t=hp(T).reshape(-1,3); G=A.T@A; G[np.diag_indices_from(G)]+=1e-3*len(A)+1e-6; c=np.linalg.solve(G,A.T@t); e=((t-A@c)**2).sum(0); v=(t**2).sum(0)+1e-3*len(A)*.02; r=1-e/v
        return float((r*[.5,.3,.2]).sum()) if not full else (r,c,la,lo,m)
def solve(s,log=False):
    a=s.target(72,.16); best=[]; 
    for roll in np.radians(np.arange(0,360,6)):
        for de in (-.5,0,.5):
            for dn in (-.5,0,.5): best.append((s.score((de,dn,roll,0,0,0),a),(de,dn,roll,0,0,0)))
    best.sort(key=lambda q:-q[0]); out=[]
    for v,p in best[:5]:
        p=np.array(p,float); st=np.array([.25,.25,.05,.03,0,0])
        for w,sg,rep in ((72,.16,5),(140,.12,4),(260,.09,4)):
            t=s.target(w,sg); v=s.score(p,t)
            for _ in range(rep):
                for k in range(6):
                    if st[k]==0: continue
                    for z in (1,-1):
                        q=p.copy(); q[k]+=z*st[k]; x=s.score(q,t)
                        while x>v: p,v=q,x; q=p.copy(); q[k]+=z*st[k]; x=s.score(q,t)
                st=st*.6
            if w==72: st=np.array([.08,.08,.02,.012,.03,.03])
            elif w==140: st=np.array([.03,.03,.008,.006,.015,.015])
        out.append((v,p))
        if v>.5: break
    out.sort(key=lambda q:-q[0]); return out,np.median([b[0] for b in best])
