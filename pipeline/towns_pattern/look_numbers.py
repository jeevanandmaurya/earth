"""Step 2b. Which numbers separate the first towns? Every town gives 3 x 3 cells; F = spread between towns / spread inside towns. Then: how often is a cell given back to its own town, dropping one number at a time."""
import sys
from features import *; from common import *; from look_towns import TOWNS
np.set_printoptions(linewidth=200,precision=2,suppress=True)
k=np.load(W+'/street_k.npy');v=np.load(W+'/street_v.npy',mmap_mode='r');X=[];Y=[];M=[]
for i,(n,la,lo,_) in enumerate(TOWNS):
    gx=int((lo+180)/360*32768);gy=int((90-la)/360*32768)
    for y in range(-1,2):
        for x in range(-1,2):
            a,b=gx+x,gy+y;q=((b//128)*256+a//128)*16384+(b%128)*128+a%128;j=np.searchsorted(k,q)
            if j<len(k) and k[j]==q: X.append(v[j]);Y.append(i)
X=np.array(X);Y=np.array(Y);F,th,n=shape(X);s=n>15;F,Y,X=F[s],Y[s],X[s];Z=(F-F.mean(0))/F.std(0);T=np.unique(Y);m=np.array([Z[Y==t].mean(0) for t in T]);wi=np.concatenate([Z[Y==t]-m[j] for j,t in enumerate(T)]);R=m.var(0)/(wi**2).sum(0)*(len(Z)-len(T))
def acc(c):
    ok=0;S=1/np.sqrt((wi[:,c]**2).mean(0));P=Z[:,c]*S
    for i in range(len(P)):
        d=((P-P[i])**2).sum(1);d[i]=9e9;ok+=Y[np.argmin(d)]==Y[i]
    return ok/len(P)
al=list(range(13));print(len(T),'towns',len(F),'cells; nearest other cell is of the same town:',round(acc(al),3),'chance',round(1/len(T),3))
print('%-26s %8s %8s %8s'%('number','between/in','alone','without'))
for j in range(13): print('%-26s %8.2f %8.3f %8.3f'%(NAMES[j],R[j],acc([j]),acc([c for c in al if c!=j])))
c=al[:]
while len(c)>4:
    b=max((acc([x for x in c if x!=j]),j) for j in c);c.remove(b[1]);print('drop',NAMES[b[1]],'->',round(b[0],3))
