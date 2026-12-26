"""Facts per 0.1 degree land cell to coarse grids and back. Run in the data folder; raw/*.npy are the members of world.npz."""
import numpy as np
from scipy.ndimage import distance_transform_edt as edt, binary_dilation
row=np.load('raw/row.npy').astype(int); col=np.load('raw/col.npy').astype(int)
_c={}
def grid(k):
    if k not in _c:
        H,W=1800//k,3600//k; j=(row//k)*W+col//k; w=np.bincount(j,minlength=H*W); m=w.reshape(H,W)>0
        ind=edt(~m,return_distances=False,return_indices=True); need=binary_dilation(m,np.ones((3,3)))if k>1 else m
        _c[k]=(H,W,j,w,m,(ind[0]*W+ind[1]).astype(np.int32),need)
    return _c[k]
def coarse(v,k):
    H,W,j,w,m,ind,need=grid(k); a=(np.bincount(j,v,H*W)/np.maximum(w,1)).astype('f4'); return a[ind].reshape(H,W)
def bil(a,k,r,c):
    if k==1: return a[r,c]
    H,W=a.shape; y=(r+.5)/k-.5; x=(c+.5)/k-.5; y0=np.floor(y).astype(int); x0=np.floor(x).astype(int); v=(y-y0).astype('f4'); u=(x-x0).astype('f4'); y1=np.minimum(y0+1,H-1); y0=np.maximum(y0,0); x1=(x0+1)%W; x0=x0%W
    return (a[y0,x0]*(1-u)+a[y0,x1]*u)*(1-v)+(a[y1,x0]*(1-u)+a[y1,x1]*u)*v
def ent(q,need):
    """bytes for the integer grid q where need, from the entropy given the neighbours"""
    q=np.where(need,q,0).astype(np.int32); H,W=q.shape; p=np.pad(q,((1,0),(1,1))); n=p[:-1,1:-1]; w=p[1:,:-2]; nw=p[:-1,:-2]; ne=p[:-1,2:]
    pd=np.pad(need,((1,0),(1,1))); hw=pd[1:,:-2]; hn=pd[:-1,1:-1]; w=np.where(hw,w,n); n2=np.where(hn,n,w); nw=np.where(pd[:-1,:-2],nw,n2); ne=np.where(pd[:-1,2:],ne,n2)
    g=w+n2-nw; pr=np.where(nw>=np.maximum(w,n2),np.minimum(w,n2),np.where(nw<=np.minimum(w,n2),np.maximum(w,n2),g)); a=np.abs(w-nw)+np.abs(n2-nw)+np.abs(ne-n2); ctx=np.searchsorted([1,2,3,5,8,13,22],a,side='right')
    d=np.clip((q-pr)[need]+40,0,80); h=np.zeros((8,81)); np.add.at(h,(ctx[need],d),1); s=h.sum(1,keepdims=True); return float(-(h*np.log2(np.maximum(h,1)/np.maximum(s,1))).sum()/8)
def pack(v,k,step):
    a=coarse(v,k); lo=a.min(); q=np.round((a-lo)/step); return (q*step+lo).astype('f4'),ent(q,grid(k)[6])
