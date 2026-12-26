"""Shared: reading the packed streets of a region, the smoothed built-up grid, the C parts."""
import os,ctypes,subprocess,glob
import numpy as np
W=os.environ['WORK'];HERE=os.path.dirname(os.path.abspath(__file__));P=lambda a:a.ctypes.data_as(ctypes.c_void_p);I64=ctypes.c_int64;VP=ctypes.c_void_p
def so(name,flags=()):
    o=f'{W}/{name}.so';c=f'{HERE}/{name}.c'
    if not os.path.exists(o) or os.path.getmtime(o)<os.path.getmtime(c): t=o+str(os.getpid());subprocess.check_call(['gcc','-O3','-march=native',*flags,'-shared','-fPIC','-o',t,c,'-lm']);os.rename(t,o)
    return ctypes.CDLL(o)
_ix=None
def index():
    """region -> [(part, offset, bytes)]"""
    global _ix
    if _ix is None:
        f=W+'/streets_index.npy'
        if os.path.exists(f): a=np.load(f)
        else:
            L=[]
            for q in sorted(glob.glob(W+'/streets/*.npz')): z=np.load(q);L.append(np.column_stack([z['r'],np.full(len(z['r']),int(os.path.basename(q)[:3])),z['o']]))
            a=np.concatenate(L).astype('i8');a=a[np.lexsort((a[:,2],a[:,1],a[:,0]))]
            if len(L)==128: np.save(f+f'{os.getpid()}.npy',a);os.rename(f+f'{os.getpid()}.npy',f)
        s=np.searchsorted(a[:,0],np.arange(32769));_ix=(a,s)
    return _ix
def records(r):
    a,s=index();o=[]
    for _,p,off,n in a[s[r]:s[r+1]]:
        with open(f'{W}/streets/{p:03}.bin','rb') as f: f.seek(off);o.append(np.fromfile(f,'u1',n))
    return np.concatenate(o) if o else np.zeros(0,'u1')
def built(r):
    f=f'{W}/sub/{r}.npz'
    return np.load(f)['b'] if os.path.exists(f) else np.zeros((1024,1024),'u1')
