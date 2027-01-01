import numpy as np,subprocess,os
g=np.fromfile('gc.f32',np.float32).reshape(128,128); R=np.fromfile('gr.f32',np.float32).reshape(-1,4); P='cut=23.9 creep=.083 loose=1.09 stand=.91 bed=.81 thin=1 fill=.345 rough=.08 hold=.756 slack=6.7 turns=8 thick=0'.split(); N=56
def run(x,y,n): g[y:y+n,x:x+n].tofile('q.f32'); r=R.copy(); m=r[:,0]>-1e8; r[m,0]-=x*460; r[m,1]-=y*460; r.tofile('qr.f32'); subprocess.run([os.path.abspath('growt/release/erode.exe'),'q.f32',str(n),'qr.f32','qo.f32','4',*P,f'x0={x}',f'y0={y}'],check=True,stdout=subprocess.DEVNULL); return np.fromfile('qo.f32',np.float32).reshape(n*16,n*16)
import cv2
a=run(30,36,N); b=run(70,36,N); o=8*16
for k in (1,2,3,4,5,6,8,9,10,12,14): A=a[o:-o,(40+k)*16-8:(40+k)*16+8]; B=b[o:-o,k*16-8:k*16+8]; print('cells from the edge of the second piece',k,'rms difference %.1f m'%np.sqrt(((A-B)**2).mean()),'median %.1f'%np.median(np.abs(A-B)))
