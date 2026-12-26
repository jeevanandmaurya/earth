"""Step 5c. Do towns have rings and radials, and how do the numbers change from the centre to the edge? Towns of size class 7 and up, cells up to 12 km from the centre.
Rings and radials: mean of cos 4(direction of the cell - direction to the centre), times how strict the cell is: 0 = no relation, 1 = every street points to the centre or runs around it."""
from arrays import *
if __name__=='__main__':
    mu,sd=np.load(W+'/norm.npy');k=np.load(W+'/street_k.npy');F=np.load(W+'/cell_F.npy',mmap_mode='r');w=np.load(W+'/cell_w.npy');C=np.load(W+'/cell_C.npy',mmap_mode='r')
    s=np.fromfile(W+'/settle.bin',np.dtype([('x','<i4'),('y','<i4'),('s','u1'),('k','u1'),('c','u1'),('z','u1')]));s=s[s['s']>=7];print(len(s),'towns');R=[];edge=[0,1.2,2.4,4,6,9,12]
    for x,y in zip(s['x']/8,s['y']/8):
        lat=90-y*360/32768;c=np.cos(np.radians(lat));km=111.195*360/32768;ry=int(12/km)+1;rx=int(12/km/c)+1;yy,xx=np.mgrid[int(y)-ry:int(y)+ry+1,int(x)-rx:int(x)+rx+1];yy=yy.ravel();xx=xx.ravel()%32768;q=((yy//128)*256+xx//128)*16384+(yy%128)*128+xx%128;j=np.minimum(np.searchsorted(k,q),len(k)-1);f=(k[j]==q)&(w[j]>.1);j=j[f]
        if len(j)<8: continue
        dx=(xx[f]+.5-x)*c*km;dy=-(yy[f]+.5-y)*km;d=np.hypot(dx,dy);a=np.arctan2(dy,dx);A=np.array(C[j]);R.append(np.column_stack([np.full(len(j),len(R)),d,A[:,0]*np.cos(4*a)+A[:,1]*np.sin(4*a),np.hypot(A[:,0],A[:,1]),w[j],F[j]]))
    n=len(R);P=np.zeros((n,3));
    for i,r in enumerate(R):
        o=(r[:,1]>1.5)&(r[:,1]<8)
        if o.sum()>5: P[i]=np.average(r[o,2],weights=r[o,4]),np.average(r[o,3],weights=r[o,4]),r[o,4].sum()
    P=P[P[:,2]>0];A=np.concatenate(R);print('towns',len(P),'mean relation to the centre',P[:,0].mean().round(3),'of mean strictness',P[:,1].mean().round(3),'; towns above .1:',(P[:,0]>.1).mean().round(3),'above .2:',(P[:,0]>.2).mean().round(3),'below -.1:',(P[:,0]<-.1).mean().round(3))
    print('km from centre | relation strictness | '+' | '.join(NAMES))
    for a,b in zip(edge,edge[1:]):
        o=(A[:,1]>=a)&(A[:,1]<b);z=A[o];print(f'{a}-{b}',np.average(z[:,2],weights=z[:,4]).round(3),np.average(z[:,3],weights=z[:,4]).round(3),(np.average(z[:,5:],axis=0,weights=z[:,4])).round(2))
    # how much of the spread inside towns does the distance explain?
    m=np.zeros((len(R),13));t=A[:,0].astype(int);q=np.bincount(t,A[:,4]);m=np.stack([np.bincount(t,A[:,4]*A[:,5+i])/q for i in range(13)],1);D=A[:,5:]-m[t];b=np.digitize(A[:,1],edge)-1;bw=np.bincount(b,A[:,4],7);bm=np.stack([np.bincount(b,A[:,4]*D[:,i],7)/np.maximum(bw,1e-9) for i in range(13)],1);print('share of the spread inside towns explained by distance',(1-(A[:,4:5]*(D-bm[b])**2).sum(0)/(A[:,4:5]*D**2).sum(0)).round(3))
