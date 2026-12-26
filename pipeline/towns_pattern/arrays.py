"""Step 10. The numbers of all cells in the form the packer wants, in the order of street_k.npy.
cell_F.npy (13 numbers in spreads), cell_w.npy (weight 0..1), cell_C.npy (cos 4a, sin 4a, cos 2a, sin 2a, times how clear they are), poor.npy (8192 x 16384 squares, 1 = badly mapped)"""
import sys
from scipy.ndimage import uniform_filter
from features import *; from common import *
def order(v): return np.hypot(v[:,C4],v[:,C4+1])/(v[:,HDIR:HDIR+18].sum(1)+1e-9)
def gxy(k): r=k//16384;c=k%16384;return (r%256)*128+c%128,(r//256)*128+c//128
def direction(v,Fs,th,n): R=order(v);e=np.minimum(1,Fs[:,4]/.5)*R*(n/(n+15));return np.stack([R*np.cos(4*th),R*np.sin(4*th),e*np.cos(2*th),e*np.sin(2*th)],1)
def main():
    k=np.load(W+'/street_k.npy');v=np.load(W+'/street_v.npy',mmap_mode='r');mu,sd=np.load(W+'/norm.npy');n=len(k);F=np.zeros((n,13),'f4');w=np.zeros(n,'f4');C=np.zeros((n,4),'f4');gx,gy=gxy(k);sq=(gy//2)*16384+gx//2;B=np.zeros((8192,16384),'f4');S=np.zeros((8192,16384),'f4')
    # region by region, so that the four cells of a square are always together
    cut=np.unique(k//16384,return_index=True)[1];cut=np.append(cut,n);i=0
    while i<len(cut)-1:
        j=i+1
        while j<len(cut)-1 and cut[j]-cut[i]<150000:j+=1
        a,b=cut[i],cut[j];i=j;x=np.array(v[a:b]);u,q=np.unique(sq[a:b],return_inverse=True);p=np.stack([np.bincount(q,x[:,c],len(u)) for c in range(112)],1);Fc=shape(p)[0];Fs,th,m=shape(x);al=(m/(m+15))[:,None];F[a:b]=np.clip((al*Fs+(1-al)*Fc[q]-mu)/sd,-4,4);w[a:b]=np.where(m>=4,np.minimum(m,150)/150,0);C[a:b]=direction(x,Fs,th,m);np.add.at(B.reshape(-1),sq[a:b],x[:,108]);np.add.at(S.reshape(-1),sq[a:b],x[:,109])
    np.save(W+'/cell_F.npy',F);np.save(W+'/cell_w.npy',w);np.save(W+'/cell_C.npy',C)
    b5=uniform_filter(B,5,mode='wrap');s5=uniform_filter(S,5,mode='wrap');poor=((b5>.35*s5)&(s5>2e4))|((B>.6*S)&(S>1e5));np.save(W+'/poor.npy',poor.astype('u1'));G=np.fromfile(W+'/share.bin','u1').reshape(8192,16384);print('squares',(G>=2).sum(),'badly mapped',(poor&(G>=2)).sum(),'cells with weight',(w>0).sum(),'sum',w.sum())
if __name__=='__main__': main()
