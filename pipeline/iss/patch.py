# every placed photo -> a patch on the map grid of 15 arc seconds (460 m): log colour without the wide trend, mask, shade of the real sun, and all causes
from reg import *; import subprocess
from many import sensor
OUT=ROOT+'/patch'; os.makedirs(OUT,exist_ok=True)
def good(v): return v[0]>.3 or (v[0]>.14 and v[1]>.97*v[0])   # two different starts came to the same place
def fine(tx,ty):
    f=f'{ROOT}/fine/{tx%48}_{ty}.i16'; return np.fromfile(f,np.int16).reshape(1800,1800).astype(np.float32)/2 if os.path.exists(f) else np.zeros((1800,1800),np.float32)
def proj(s,p,la,lo,h,W_,H_): # map -> pixel of the photo
    la0,lo0=s.nad[0]+p[5],s.nad[1]+p[4]; e,n,u=frame(la0,lo0); pos=u*(R+s.alt); t=unit(s.cen[0]+p[1],s.cen[1]+p[0]/max(.2,np.cos(np.radians(s.cen[0]))))*R-pos; f=t/np.linalg.norm(t); a=np.cross(f,n if abs(f@n)<.95 else e); a/=np.linalg.norm(a); b=np.cross(a,f); c,z=np.cos(p[2]),np.sin(p[2]); rt,up=a*c+b*z,b*c-a*z; k=s.fw*np.exp(p[3])
    A,B=np.radians(la)[:,None],np.radians(lo)[None,:]; r=(R+np.maximum(h,0)/1000); d=np.stack([r*np.cos(A)*np.cos(B)-pos[0],r*np.cos(A)*np.sin(B)-pos[1],r*np.sin(A)-pos[2]],-1); w=d@f; x=(d@rt)/w/k+.5; y=.5-(d@up)/w/k*W_/H_; return (x*W_-.5).astype(np.float32),(y*H_-.5).astype(np.float32),w/np.linalg.norm(d,axis=-1)
def make(k,v,o):
    im=cv2.imread(f'{ROOT}/iss/small/{k}.jpg'); im=im[:int(im.shape[0]*.955)]; s=Shot(o,v[3]/float(o['f']),im); p=np.array(v[2]); h_,w_=im.shape[:2]; la,lo,ok=s.place(p,60,40); la,lo=la[ok],lo[ok]; lo=(lo-o['nad'][1]+180)%360-180+o['nad'][1]
    cut=lambda a: (max(a.min(),np.median(a)-3.2),min(a.max(),np.median(a)+3.2)); (a0,a1),(b0,b1)=cut(la),cut(lo); r0,r1=int((90-a1)*60)&~7,(int((90-a0)*60)+8)&~7; c0,c1=int((b0+180)*60)&~7,(int((b1+180)*60)+8)&~7
    LA=90-(r0*4+np.arange((r1-r0)*4)+.5)/240; LO=-180+(c0*4+np.arange((c1-c0)*4)+.5)/240
    T=[(x,y) for y in range(r0//450,(r1-1)//450+1) for x in range(c0//450,(c1-1)//450+1)]; miss=[f'{x%48}_{y}' for x,y in T if (x%48,y) in ID and not os.path.exists(f'{ROOT}/fine/{x%48}_{y}.i16')]
    if miss: subprocess.run(['node','fine.mjs']+miss,cwd=ROOT,capture_output=True)
    sh=(r1-r0,c1-c0); h=np.zeros((sh[0]*4,sh[1]*4),np.float32); loc=np.zeros((29,)+sh,np.uint8); far=np.zeros((X2.shape[1],sh[0]//8+1,sh[1]//8+1),np.uint8); yy=np.zeros((10,)+sh,np.uint8); ww=np.zeros((2,)+sh,np.uint8)
    for x,y in T:
        if (x%48,y) not in ID: continue
        i=ID[(x%48,y)]; a,b=max(r0,y*450),min(r1,y*450+450); c,d=max(c0,x*450),min(c1,x*450+450); S=(slice(a-r0,b-r0),slice(c-c0,d-c0)); q=(slice(a-y*450+1,b-y*450+1),slice(c-x*450+1,d-x*450+1)); loc[(slice(None),)+S]=X[i][(slice(None),)+q]; yy[(slice(None),)+S]=Y[i][(slice(None),)+q]; ww[(slice(None),)+S]=W[i][(slice(None),)+q]; h[(a-r0)*4:(b-r0)*4,(c-c0)*4:(d-c0)*4]=fine(x,y)[(a-y*450)*4:(b-y*450)*4,(c-x*450)*4:(d-x*450)*4]
        for v_ in range(far.shape[1]):
            for u_ in range(far.shape[2]):
                m,n=r0+v_*8,c0+u_*8
                if y*450<=m<y*450+450 and x*450<=n<x*450+450: far[:,v_,u_]=X2[i][:,(m-y*450)//8,(n-x*450)//8]
    x_,y_,cz=proj(s,p,LA,LO,h,w_,h_); rgb=cv2.remap(im,x_,y_,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)[...,::-1]; ins=(x_>3)&(y_>3)&(x_<w_-4)&(y_<h_-4); lin=(rgb.astype(np.float32)/255)**2.2+.003; mx=lin.max(2); cloud=((1-lin.min(2)/mx<.25)&(mx>.5))|(mx<.006); m=cv2.erode((ins&~cloud).astype(np.uint8),np.ones((5,5)))
    if m.mean()<.05: return 0
    np.savez(f'{OUT}/{k}.npz',rgb=rgb,m=m,h=np.round(h*2).astype(np.int16),loc=loc,far=far[:,:sh[0]//8,:sh[1]//8],y=yy,w=ww,la=LA[[0,-1]],lo=LO[[0,-1]],sun=[float(o['sun']),float(o['saz'])]); return m.mean()
X2=np.load(ROOT+'/cache/far.npy',mmap_mode='r')
if __name__=='__main__':
    P=json.load(open('placed.json')); M={o['id']:o for o in json.load(open('meta.json'))}; n=0; t0=time.time()
    for k,v in P.items():
        if v[0]>0 and good(v) and k in M and not os.path.exists(f'{OUT}/{k}.npz'):
            try: z=make(k,v,M[k]); n+=1; print(k,'%.2f'%v[0],'%.2f'%z,flush=True)
            except Exception as e: print(k,repr(e)[:120],flush=True)
            if time.time()-t0>float(sys.argv[1]): break
    print(n,'patches %.0fs'%(time.time()-t0))
