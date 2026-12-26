"""Grows windows with grow_dump.mjs and measures them with the code that measured the real streets.
grow(windows, table, cells, roads, plan) -> per window the 112 sums of each of its pattern cells; windows: (region, x0, y0, x1, y1) in cells of the region"""
import json,subprocess,tempfile
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from common import *
PLOTS={}   # with keep and houses: the outlines (93 bytes each, WKB) of the last windows
def mask_all(r): return built(r)
def _one(a):
    wins,types,cells,roads,plan,cut,snap,masks,keep,houses,file=a
    with tempfile.TemporaryDirectory(dir=W) as d:
        j=d+'/j';M=[];o=0;L=[]
        for i,(r,x0,y0,x1,y1) in enumerate(wins):
            b=masks[i] if masks is not None else built(r);X0,Y0,X1,Y1=max(0,x0*8-24),max(0,y0*8-24),min(1024,x1*8+24),min(1024,y1*8+24);m=b[Y0:Y1,X0:X1];M.append(m.tobytes());L.append([int(r),int(x0),int(y0),int(x1),int(y1),int((r&255)*1024+X0),int((r>>8)*1024+Y0),int(X1-X0),int(Y1-Y0),o]);o+=m.size
        open(j+'.mask','wb').write(b''.join(M));json.dump(dict(types=types,windows=L,roads=roads,plan=plan,cut=cut,**({} if file is None else dict(file=file)),**({} if houses is None else dict(houses=houses))),open(j+'.json','w'));cells.tofile(j+'.cells')
        subprocess.check_call(['node','--max-old-space-size=3000',HERE+'/grow_dump.mjs',j,d+'/o']);R=json.load(open(d+'/o.json'));B=np.fromfile(d+'/o.bin','u1');WK=np.fromfile(d+'/o.wkb','u1') if houses is not None else None;C=so('measure');n=C.nf();O=[];K=[];BO=[]
        for i,(r,x0,y0,x1,y1) in enumerate(wins):
            f,l,_=R['index'][i];q=B[f:f+l].copy();b=masks[i] if masks is not None else built(r);o=np.zeros((16384,n));C.measure(P(q),I64(len(q)),int(r),P(b),cut,snap,P(o));o=o.reshape(128,128,n)[y0:y1,x0:x1].astype('f4').copy();O.append(o)
            if keep: K.append(q)
            if houses is not None:
                L2=so('buildings',['-ffast-math']);L2.grid.restype=VP;L2.grid.argtypes=[VP,I64,ctypes.c_int,VP];L2.drop.argtypes=[VP];NB=L2.nb();hf,hn=R['hindex'][i];gr=(VP*32768)();op=(VP*32768)();ho=np.zeros((16384,NB),'f4');op[r]=ho.ctypes.data;h=L2.grid(P(q),len(q),int(r),P(b));gr[r]=h;wo=np.arange(hn+1,dtype='i4')*93;L2.buildings(I64(hn),P(wo),P(WK[hf*93:(hf+hn)*93]),gr,op,3);L2.drop(h);PLOTS[(int(r),int(x0),int(y0))]=WK[hf*93:(hf+hn)*93] if keep else None;BO.append(ho.reshape(128,128,NB)[y0:y1,x0:x1].copy())
        return O,K,R['ms'],R['km2'],BO,R.get('hms',0)
def grow(wins,types,cells,roads=True,plan='grow',cut=13,snap=12,masks=None,jobs=4,keep=False,houses=None,file=None):
    """cells: array of (global cell, type, direction, scale) as f8"""
    so('measure');so('buildings',['-ffast-math']);houses=None if houses is None else [[float(x) for x in t] for t in houses];c=np.zeros(len(cells),[('k','<i4'),('t','<i4'),('th','<f4'),('s','<f4'),('h','<i4')]);types=[[float(x) for x in t] for t in types]
    if len(cells): q=np.asarray(cells,'f8').reshape(len(cells),-1).T;c['k'],c['t'],c['th'],c['s']=q[:4];c['h']=q[4] if len(q)>4 else -1
    n=max(1,-(-len(wins)//(jobs*3)));P_=[(i,wins[i:i+n]) for i in range(0,len(wins),n)]
    with ThreadPoolExecutor(jobs) as T: R=list(T.map(lambda q:_one((q[1],types,c,roads,plan,cut,snap,None if masks is None else masks[q[0]:q[0]+n],keep,houses,file)),P_))
    if houses is not None: return ([o for r in R for o in r[0]],[k for r in R for k in r[1]]) if keep else [o for r in R for o in r[0]],[o for r in R for o in r[4]],sum(r[2] for r in R)/sum(r[3] for r in R),sum(r[5] for r in R)/sum(r[3] for r in R)
    O=[o for r in R for o in r[0]];K=[k for r in R for k in r[1]];ms=sum(r[2] for r in R);km=sum(r[3] for r in R);return (O,K,ms/km) if keep else (O,ms/km)
