import numpy as np, gzip
r=np.load('rho.npy'); q=np.round(np.sqrt(np.clip(r,.05,4)/4)*255).astype('u1')
b=np.fromfile('built.f32','<f4').reshape(256,512,2).sum(2)
# where nobody lives the number means nothing: carry on the one from the left, which packs small
for y in range(256):
    for x in range(1,512):
        if b[y,x]<1e-7: q[y,x]=q[y,x-1]
z=gzip.compress(q.tobytes(),9,mtime=0); open('../../web/assets/light.bin','wb').write(z); print('light.bin',len(z),'bytes')
for n,la,lo in [('Paris',48.86,2.35),('Pyongyang',39,125.75),('Dubai',25.2,55.3)]: print(n,round((q[int((90-la)/180*256),int((lo+180)/360*512)]/255)**2*4,2))
