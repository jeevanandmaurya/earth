"""Checks measure.c on streets drawn by hand: a grid, a brick pattern, dead ends."""
import numpy as np,ctypes,struct
from common import *
def rec(c,k,pts,con):
    p=np.round(np.array(pts)).astype(int);d=np.diff(p,axis=0);return struct.pack('<BBHii',c,k,len(p),*p[0])+d.astype('<i2').tobytes()+bytes(con)
def run(R,reg,b,cut=10,snap=12):
    L=so('measure');n=L.nf();o=np.zeros((128,128,n));d=np.frombuffer(b''.join(R),'u1');L.measure(P(d),I64(len(d)),reg,P(b),cut,snap,P(o));return o
if __name__=='__main__':
    reg=64*256+128;X0=(reg&255)*1406250-180e6;Y1=90e6-(reg>>8)*1406250;m=1/.111195;b=np.zeros((1024,1024),'u1');b[80:96,80:96]=100   # 2 x 2 cells
    cx=X0+88*1406250/1024;cy=Y1-88*1406250/1024;R=[];th=np.radians(20);A,B=150,80
    f=lambda u,v:(cx+(u*np.cos(th)-v*np.sin(th))*m/np.cos(np.radians((Y1-7e5)/1e6)),cy+(u*np.sin(th)+v*np.cos(th))*m)
    for j in range(-40,41): q=[f(i*A,j*B) for i in range(-20,21)];R.append(rec(6,7,q,[3]+[1]*39+[3]))
    for i in range(-20,21): q=[f(i*A,j*B) for j in range(-40,41)];R.append(rec(6,7,q,[3]+[1]*79+[3]))
    o=run(R,reg,b).reshape(-1,112);s=o.sum(0);a=s[0]/1e6
    print('km/km2',s[3]/1e3/a,'want',1000/A+1000/B,'| nodes n1 n3 n4 n5',s[6:10]/a,'want n4',1e6/A/B);print('links',s[10]/a,'mean',s[11]/s[10],'circuity',s[11]/s[12],'R4',np.hypot(s[22],s[23])/s[3],'angle',np.degrees(np.arctan2(s[23],s[22])/4),'Rloc',s[26]/s[27]);k=s[50:68];print('dir',np.flatnonzero(k)*10,(s[68:86]/np.maximum(k,1))[k>0])
    r2=R[:81]
    for j in range(-40,40):
        for i in range(-20,20): r2.append(rec(6,7,[f((i+.5*(j%2))*A,j*B),f((i+.5*(j%2))*A,(j+.9)*B)],[3,2 if 0 else 3]))
    q=[]
    for j in range(-40,41): q.append(rec(6,7,[f(i*A/2,j*B) for i in range(-40,41)],[3]+[1]*79+[3]))
    s=run(q+r2[81:],reg,b).reshape(-1,112).sum(0);print('stubs: n1 n3 n4',s[6:10]/a,'want n1',1e6/A/B,'dead length',s[28]/s[29])
