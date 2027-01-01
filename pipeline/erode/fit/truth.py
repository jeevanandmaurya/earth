# real 30 m heights on the trial's grid: 2048 x 2048 cells of 28.75 m around 36.15, -112.1
import numpy as np,rasterio,cv2
D='C:/Users/Jeevanand/AppData/Local/Temp/claude/s/107537904493/scratchpad/dem30/'; L=[]
for t in ('N36_00_W113','N36_00_W112'):
    with rasterio.open(D+t+'.tif') as f: a=f.read(1).astype(np.float32); b=f.bounds; print(t,a.shape,b,a.min(),a.max()); L.append(a)
A=np.hstack(L); la0,lo0=37.,-113.; n=2048; d=460*128/n; la,lo=36.15,-112.1; K=np.cos(np.radians(la)); q=(np.arange(n)-n/2+.5)*d/111195; lat=la-q; lon=lo+q/K; x,y=np.meshgrid((lon-lo0)*3600,(la0-lat)*3600); o=cv2.remap(A,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=-9999); print('missing',(o<-100).mean()); o.tofile('gcT.f32'); o.reshape(128,16,128,16).mean((1,3)).astype(np.float32).tofile('gcM.f32')
g=np.fromfile('gc.f32',np.float32).reshape(128,128); m=np.fromfile('gcM.f32',np.float32).reshape(128,128); e=g-m; print('our 460 m heights against the real means: mean %.1f rms %.1f m'%(e.mean(),e.std()))
T=o[40*16:88*16,40*16:88*16]; T.copy().tofile('e0.f32'); m[40:88,40:88].copy().tofile('gm.f32')
