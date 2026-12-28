"""Step 5: length of streets and number of junctions in every square, and how far every point in a town is from the middle of the nearest street.
usage: THINGS_RAW=... python pipeline/thing_facts/streets.py [share of the work, for a trial]       about 15 minutes with 4 cores, reads 35 GB
Overture Maps, transportation/segment (ODbL). Junction: a point where three or more street ends meet; it has signals if a mapped traffic signal stands within 30 m."""
import sys, os, time, ctypes as T, numpy as np, pyarrow as pa, pyarrow.compute as pc
from multiprocessing import Pool
from common import *
def work(a):
    n, p, rgs = a; f = f'{RAW}/streets/{n}.npz'
    if os.path.exists(f): return n
    t = read(p, rgs, ['class', 'geometry']); one = lambda x: pa.concat_arrays(x.chunks) if isinstance(x, pa.ChunkedArray) else x
    c = pc.fill_null(pc.index_in(one(t['class']).cast(pa.string()), value_set=pa.array(STREETS)), -1).to_numpy() + 1; keep = pa.array(c > 0); c = c[c > 0].astype(np.uint8); g = one(pc.cast(t['geometry'].filter(keep), pa.large_binary())); N = len(g)
    if not N: np.savez(f + '.part.npz', key=np.zeros(0, np.int64), m=np.zeros(0), jc=np.zeros(0, np.int64), jn=np.zeros(0), js=np.zeros(0)); os.rename(f + '.part.npz', f); return n
    b = g.buffers(); o = np.frombuffer(b[1], np.int64)[g.offset:g.offset + N + 1]; ptr = lambda x: T.c_void_p(x.ctypes.data); cap = int((o[-1] - o[0]) // 8 + N * 4 + 1000000); tb = table(); town = npy('town'); L = clib(); L.streets.restype = T.c_int64
    P = [npy('p_' + k) for k in ('key', 'off', 'kind', 'row')]; near = np.lib.format.open_memmap(f'{RAW}/p_near.npy', 'r+')
    pcell, pk, pm, nj, jx = np.empty(cap, np.int64), np.empty(cap, np.uint8), np.empty(cap), T.c_int64(), np.empty((cap, 4))
    k = L.streets(T.c_void_p(b[2].address), ptr(o), ptr(c), T.c_int64(N), ptr(tb), ptr(town), ptr(P[0]), ptr(P[1]), ptr(P[2]), ptr(P[3]), ptr(near), T.c_double(25), T.c_int(KID['traffic_signals']), T.c_double(30), T.c_int64(cap), ptr(pcell), ptr(pk), ptr(pm), T.byref(nj), ptr(jx)); assert k >= 0, 'too little room'
    u, i = np.unique(pcell[:k] * 8 + pk[:k], return_inverse=True); j = jx[:nj.value]; v, w = np.unique(j[:, 2].astype(np.int64), return_inverse=True); np.savez(f + '.part.npz', key=u, m=np.bincount(i, pm[:k], len(u)), jc=v, jn=np.bincount(w, minlength=len(v)), js=np.bincount(w, j[:, 3], len(v))); os.rename(f + '.part.npz', f); return n
if __name__ == '__main__':
    os.makedirs(f'{RAW}/streets', exist_ok=True); clib(); every = int(sys.argv[1]) if len(sys.argv) > 1 else 1; J = [(i, p, r) for i, (p, r) in enumerate(parts('transportation', 'segment', 8))][::every]; t0 = time.time()
    with Pool(int(os.environ.get('JOBS', 5)), maxtasksperchild=30) as p:
        for k, _ in enumerate(p.imap_unordered(work, J)):
            if k % 100 == 0 or k == len(J) - 1: print('streets', k + 1, 'of', len(J), round(time.time() - t0), 's', flush=True)
    if every == 1:
        Z = [np.load(f'{RAW}/streets/{a[0]}.npz') for a in J]; add = lambda k, *v: (lambda u, i: (u, *[np.bincount(i, np.concatenate([z[x] for z in Z]), len(u)) for x in v]))(*np.unique(np.concatenate([z[k] for z in Z]), return_inverse=True))
        u, m = add('key', 'm'); jc, jn, js = add('jc', 'jn', 'js'); np.savez(f'{RAW}/streets.npz', key=u, m=m, jc=jc, jn=jn, js=js); print('km of streets', round(m.sum() / 1000), 'junctions', int(jn.sum()), 'with signals', int(js.sum()))
