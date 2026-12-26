"""Step 6. What does the generator make of its numbers? Grows random parameter sets in random real places of the training part (real town outline, real main roads) and measures them.
python sample.py N SEED -> gen_SEED.npz: p (parameters), v (sums of the 2 x 2 cells), real sums and cells of the same windows"""
import sys
from grown import *; from features import *
def params(r,n):
    U=lambda a,b:r.uniform(a,b,n);L=lambda a,b:np.exp(U(np.log(a),np.log(b)));P=np.zeros((n,13));P[:,0]=L(30,480);P[:,1]=L(24,360);t=P[:,0]*P[:,1]<1600;P[t,:2]*=1.6
    P[:,2]=U(.08,1);P[:,3]=np.clip(U(-1.3,1.3),-1,1);P[:,4]=np.maximum(0,U(-.15,.8));P[:,5]=np.maximum(0,U(-.05,.3));P[:,6]=np.maximum(0,U(-.1,.75));P[:,7]=np.maximum(0,U(-8,45));P[:,8]=np.maximum(0,U(-5,15));P[:,9]=np.where(r.random(n)<.25,0,L(180,900));P[:,10]=U(0,.8);P[:,11]=np.maximum(0,U(-.3,1));P[:,12]=np.maximum(0,U(-.3,.6));return P
def windows(r,n,k,area,want):
    """n random windows of 2 x 2 cells outside the test part"""
    g=r.choice(np.flatnonzero(area>.35),n*3);o=[]
    for q in k[g]:
        R=int(q>>14);c=int(q&16383);x=min(126,c%128);y=min(126,c//128);gx=(R%256)*128+x;gy=(R//256)*128+y
        if fifth(gx,gy)==want and len(o)<n: o.append((R,x,y,x+2,y+2))
    return o
if __name__=='__main__':
    n,seed=int(sys.argv[1]),int(sys.argv[2]);r=np.random.default_rng(seed);k=np.load(W+'/street_k.npy');area=np.array(np.load(W+'/street_v.npy',mmap_mode='r')[:,0])/1e6;w=windows(r,n,k,area,False);w.sort();n=len(w);P_=params(r,n);C=[]
    th=r.uniform(0,np.pi,n);O=[];ms=0
    for a in range(0,n,1000):
        # neighbouring windows could share cells: each window gets its own run of cells, so windows that touch are put in different batches
        b=np.arange(a,min(n,a+1000));C=[]
        for i in b:
            R,x0,y0,x1,y1=w[i]
            for y in range(y0-2,y1+2):
                for x in range(x0-2,x1+2): C.append((((R>>8)*128+y)*32768+(R&255)*128+x,i,th[i],1.))
        # one table for all; a cell claimed twice keeps the last claim, those windows are thrown away
        c=np.array(C);u,cn=np.unique(c[:,0],return_counts=True);dup=set(c[np.isin(c[:,0],u[cn>1]),1].astype(int));o,t=grow([w[i] for i in b],P_,c);ms+=t*len(b)
        for i,q in zip(b,o): O.append((i,i in dup,q.reshape(-1,q.shape[-1]).sum(0)))
    ok=np.array([not d for _,d,_ in O]);G=np.array([q for _,_,q in O]);np.savez(f'{W}/gen_{seed}.npz',p=P_[ok],th=th[ok],v=G[ok],w=np.array(w)[ok]);print(ok.sum(),'ms per km2',ms/n)
