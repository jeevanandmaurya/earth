import numpy as np
from PIL import Image
W,H=512,256
b=np.fromfile('built.f32','<f4').reshape(H,W,2).astype('f8'); T=b[...,0]+b[...,1]
im=np.asarray(Image.open('../../web/assets/night.webp').convert('RGB')).astype('f8')[...,0]/255
li=np.maximum(im-.02,0)**1.35
area=np.cos(np.radians(90-(np.arange(H)+.5)*180/H))[:,None]
N=li.reshape(H,8,W,8).mean((1,3))*area           # light of the cell, weighted by its area like T
def blur(a,s):
    r=int(3*s+1); k=np.exp(-.5*(np.arange(-r,r+1)/s)**2); k/=k.sum()
    a=np.apply_along_axis(lambda v:np.convolve(np.concatenate([v[-r:],v,v[:r]]),k,'valid'),1,a)
    return np.apply_along_axis(lambda v:np.convolve(np.pad(v,r,'edge'),k,'valid'),0,a)
T1,N1=blur(T,.8),blur(N,.8); T4,N4=blur(T,4),blur(N,4)
wide=(N4+1e-6)/(T4+2e-5); e=4e-4; rho=(N1+e*np.minimum(wide,3))/(T1+e)
def at(la,lo): return rho[int((90-la)/180*H),int((lo+180)/360*W)]
P=dict(Paris=(48.86,2.35),ruralFrance=(46.5,3.0),London=(51.5,-.1),Berlin=(52.5,13.4),Madrid=(40.4,-3.7),NewYork=(40.7,-74),Kansas=(38.5,-98),Omaha=(41.26,-95.9),LA=(34,-118.2),Mexico=(19.4,-99.1),SaoPaulo=(-23.5,-46.6),Lagos=(6.5,3.4),ruralNigeria=(12,8),Kinshasa=(-4.4,15.3),ruralCongo=(-3,22),Cairo=(30.05,31.2),Riyadh=(24.7,46.7),Dubai=(25.2,55.3),Delhi=(28.6,77.2),Lucknow=(26.85,80.95),Bihar=(25.8,85.8),Punjab=(31,75.5),Dhaka=(23.8,90.4),Tokyo=(35.7,139.7),Seoul=(37.55,127),Pyongyang=(39,125.75),ruralNK=(40,127),Beijing=(39.9,116.4),Henan=(34,114),Chengdu=(30.6,104),Moscow=(55.75,37.6),Siberia=(61,74),Sydney=(-33.9,151),Johannesburg=(-26.2,28),Addis=(9,38.7),ruralEthiopia=(8,38),Jakarta=(-6.2,106.8),Java=(-7.5,110.5),Manila=(14.6,121),Reykjavik=(64.1,-21.9),Lima=(-12,-77),Kabul=(34.5,69.2),Yangon=(16.8,96.1),Havana=(23.1,-82.4))
for k,(a,o) in P.items():
    y,x=int((90-a)/180*H),int((o+180)/360*W); print(f'{k:13s} rho {rho[y,x]:6.2f}  built {T1[y,x]/area[y,0]:.4f}  light {N1[y,x]/area[y,0]:.4f}')
w=T>2e-4; q=np.quantile(np.repeat(rho[w],1),[.05,.25,.5,.75,.95]); print('cells with towns',w.sum(),'rho quantiles',q.round(2)); print('mean weighted by built',(rho*T).sum()/T.sum())
np.save('rho.npy',rho)
