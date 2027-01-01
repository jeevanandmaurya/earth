# python score.py real.f32 try.f32 ... : is the detail like the real one? sizes of shapes, slopes, where it is rough, how dense the valleys are
import numpy as np,cv2,sys
def rd(a): h=np.fromfile(a,np.float32); n=int(len(h)**.5); return h.reshape(n,n)
T=rd(sys.argv[1]); d=28.75; bl=lambda h,s: cv2.GaussianBlur(h,(0,0),s)
def look(h):
    e=32; gy,gx=np.gradient(h,d); s=np.hypot(gx,gy)[e:-e,e:-e]; b=[bl(h,2**k*.7) for k in range(-1,5)]; B=[(b[k]-b[k+1])[e:-e,e:-e] for k in range(5)]; sk=[float((v**3).mean()/(v**2).mean()**1.5) for v in B]; r=(h-bl(h,11))[e:-e,e:-e]; n=r.shape[0]//32*32; R=np.sqrt((r[:n,:n]**2).reshape(n//32,32,n//32,32).mean((1,3))); return [float(v.std()) for v in B],sk,np.percentile(s,[10,50,90,98]),R,r
t=look(T); f=lambda v:' '.join('%6.2f'%x for x in v); print('%-10s height in shapes of 40 80 160 320 640 m | valleys(+) or ridges sharp | slope 10 50 90 98%% | rough where real is rough | same place'%''); print('%-10s'%'real',f(t[0]),'|',f(t[1]),'|',f(t[2]))
for a in sys.argv[2:]:
    q=look(rd(a)); print('%-10s'%a[:-4],f(q[0]),'|',f(q[1]),'|',f(q[2]),'| %.2f | %.2f'%(np.corrcoef(np.log(t[3]+1).ravel(),np.log(q[3]+1).ravel())[0,1],np.corrcoef(t[4].ravel(),q[4].ravel())[0,1]))
