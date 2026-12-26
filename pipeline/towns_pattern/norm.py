"""Spread of the numbers over the training cells: the unit in which errors are given"""
from features import *; from common import *
k=np.load(W+'/street_k.npy');v=np.load(W+'/street_v.npy',mmap_mode='r');r=k//16384;c=k%16384;f=fifth((r%256)*128+c%128,(r//256)*128+c//128);J=np.array(v[:,7:10].sum(1));s=np.flatnonzero((J>15)&~f&(np.array(v[:,0])>2.5e5));s=s[np.random.default_rng(0).permutation(len(s))[:300000]];s.sort();F,_,n=shape(v[s]);np.save(W+'/norm.npy',np.stack([F.mean(0),F.std(0)]));print(F.std(0).round(3))
