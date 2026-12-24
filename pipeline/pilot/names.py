"""PILOT. Bridges and tunnels by length; how many bytes all road names and numbers would take (a quarter of the files)"""
import os; os.chdir(os.environ['MAP_WORK'])
import pyarrow.parquet as pq, numpy as np, lzma, glob
from concurrent.futures import ThreadPoolExecutor
z=np.load('work/len_all.npz'); m=(z['cl']<4)&~z['link']; 
for nm,a,b in (('bridge','br','bn'),('tunnel','tu','tn')):
    n=z[b][m]; L=z[a][m]; e=L/np.maximum(n,1); print(nm,'pieces',n.sum(),{t:(int(n[e>=t].sum()),int(L[e>=t].sum())) for t in (50,100,200,500)})
del z
def one(f):
    t=pq.read_table(f,columns=['class','names','routes']); N=set();R=set()
    for c,n,r in zip(t['class'].to_pylist(),t['names'].to_pylist(),t['routes'].to_pylist()):
        if c=='tertiary': continue
        if n and n['primary']: N.add(n['primary'])
        for q in r or []:
            if q['ref']: R.add(q['ref'].split(';')[0].strip()); break
    return N,R
N=[];R=[];
for f in sorted(glob.glob('raw/ov/*.parquet'))[::4]: n,r=one(f); N.append(n);R.append(r)
c=lambda S:len(lzma.compress('\n'.join('\n'.join(sorted(s)) for s in S).encode(),preset=9))
print('quarter of files: distinct names',sum(map(len,N)),'xz bytes',c(N),'refs',sum(map(len,R)),'xz',c(R))
