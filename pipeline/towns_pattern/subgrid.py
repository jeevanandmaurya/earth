"""Step 3. Built-up share on sub-cells of 1/1024 region (153 m), smoothed over 3 x 3, from the 100 m cells of pipeline/build_built.py. -> sub/R.npz"""
import os,sys,glob
import numpy as np
from multiprocessing import Pool
W=os.environ['WORK'];U=360/2**18
def split(f):
    a=np.load(f);y=((90-a['lat']*1e-5)/U).astype('i4');x=(((a['lon']*1e-5+180)/U).astype('i8')%2**18).astype('i4');o=np.zeros(len(a),[('x','<i4'),('y','<i4'),('s','u1')]);o['x']=x;o['y']=y;o['s']=a['s'];r=[]
    for d in (0,1,-1):
        q=(y+d)>>10;k=np.ones(len(a),bool) if d==0 else q!=(y>>10)
        for v in np.unique(q[k]):
            if 0<=v<128: r.append((int(v),o[k&(q==v)].tobytes()))
    return r
def row(v):
    f=f'{W}/sub/row{v}.tmp'
    if not os.path.exists(f): return 0
    a=np.fromfile(f,[('x','<i4'),('y','<i4'),('s','u1')]);a=a[np.argsort(a['x'],kind='stable')];n=0;y=np.arange(1024);cl=np.cos(np.radians(90-(v*1024+y+.5)*U));area=(U*111195)**2*cl[:,None]
    for r in np.unique(a['x']>>10):
        i,j=np.searchsorted(a['x'],[r*1024-1,r*1024+1025]);b=a[i:j];g=np.zeros((1026,1026));yy=b['y']-v*1024+1;xx=b['x']-r*1024+1;k=(yy>=0)&(yy<1026);np.add.at(g,(yy[k],xx[k]),b['s'][k]*40.)
        c=g[:-2]+g[1:-1]+g[2:];c=(c[:,:-2]+c[:,1:-1]+c[:,2:])/9/area;c=np.minimum(255,np.round(c*255)).astype('u1')
        if c.any(): np.savez_compressed(f'{W}/sub/{v*256+r}.npz',b=c);n+=1
    os.remove(f);return n
if __name__=='__main__':
    os.makedirs(W+'/sub',exist_ok=True)
    with Pool(4) as p:
        for r in p.imap_unordered(split,sorted(glob.glob(W+'/built/cells_*.npy')),4):
            for v,b in r:
                with open(f'{W}/sub/row{v}.tmp','ab') as f: f.write(b)
        print(sum(p.imap_unordered(row,range(128),1)),'regions')
