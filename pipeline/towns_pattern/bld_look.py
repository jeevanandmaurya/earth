"""Step 5b. Sums of all building parts for the cells that have town ground. -> bld_v.npy, in the order of street_k.npy; bld_seen.npy: parts read"""
import glob
from common import *
if __name__=='__main__':
    k=np.load(W+'/street_k.npy');o=np.zeros((len(k),48),'f4');n=0;F=sorted(glob.glob(W+'/bld/[0-9][0-9][0-9].npz'))
    for f in F:
        z=np.load(f);q=z['k'];v=z['v'];j=np.minimum(np.searchsorted(k,q),len(k)-1);s=k[j]==q;o[j[s]]+=v[s];n+=v[:,0].sum(dtype='f8')   # a part has each cell once
    np.save(W+'/bld_v.npy',o);print(len(F),'parts',n/1e9,'billion buildings,',o[:,0].sum(dtype='f8')/1e9,'on town ground')
