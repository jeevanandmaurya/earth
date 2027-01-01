# the finer step on a part of the real 30 m square: carve the 30 m ground from the map first (for the water), then 1.6 km of it down to 1.8 m
import numpy as np,subprocess,cv2,sys,os
X=os.path.abspath('growt2/release/erode.exe'); p=dict(cut=101.3,creep=.15,loose=.848,stand=2.306,bed=3.,fill=.459,rough=.29)
subprocess.run([X,'sA.f32','48','rA.f32','n1.f32','4','hold=.85','slack=5','thin=.167','t1=6','t2=6','t3=6','turns=6','flow=n1w.f32']+[f'{a}={b}' for a,b in p.items()],check=True,stdout=subprocess.DEVNULL)
H=np.fromfile('n1.f32',np.float32).reshape(768,768); W=np.fromfile('n1w.f32',np.float32).reshape(768,768)
def near(y,x,name,**e):
    H[y:y+56,x:x+56].tofile('n2.f32'); W[y:y+56,x:x+56].tofile('n2w.f32'); np.zeros(0,np.float32).tofile('n0.f32'); q={**p,'hold':.85,'slack':.5,'thin':.167,'fine':.5,'soft':.04,**e}
    r=subprocess.run([X,'n2.f32','56','n0.f32',name,'4','d=28.75','water=n2w.f32','t1=6','t2=6','t3=6','turns=6']+[f'{a}={b}' for a,b in q.items()],check=True,capture_output=True,text=True).stdout.strip(); return np.fromfile(name,np.float32).reshape(896,896),r
bl=lambda h,s: cv2.GaussianBlur(h,(0,0),s)
def sizes(h,d): b=[bl(h,2**k*.7) for k in range(-1,6)]; return ' '.join('%.0fm %.2f'%(d*1.4*2**k,(b[k]-b[k+1])[40:-40,40:-40].std()) for k in range(6))
def shade(h,d): gy,gx=np.gradient(h,d); n=np.sqrt(1+gx*gx+gy*gy); return np.clip((-gx*-.6+-gy*-.6*-1*-1+.6)/n*255,0,255) if 0 else np.clip((gx*.6+gy*.6+.55)/n*255,0,255)
if __name__=='__main__':
    print('real 30 m, for the trend:',sizes(np.fromfile('e0.f32',np.float32).reshape(768,768),28.75)); S=[]
    for y,x in ((300,300),(420,200)):
        h,r=near(y,x,'n3.f32'); print(r,sizes(h,1.797)); S.append(shade(h,1.797)[128:768,128:768])
    cv2.imwrite('near.png',np.hstack(S))
