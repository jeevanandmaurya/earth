"""PILOT. Packs the roads of chosen cells for several error limits and formats. MAP_WORK=folder python pilot.py cells.json out  (writes out/<mode>_<limit>.bin + .json for decode.mjs and check.py)"""
import sys, os, json, math, time, ctypes, subprocess, pickle, numpy as np, zlib, lzma
from multiprocessing import Pool
import graph as g
HERE = os.path.dirname(os.path.abspath(__file__)); W = g.WORK; SO = W + '/work/roads.so'
LIB = None
def lib():
    global LIB
    if LIB is None: LIB = ctypes.CDLL(SO); LIB.prime(24)
    return LIB
def gapclass(d): return 0 if d <= 0 else 1 + int(np.searchsorted([15, 25, 35, 50], d))
def net(a):
    """the cleaned network of a cell, kept on disk"""
    box, cl, lim, one = a; f = f'{W}/work/net3/{box[0]}_{box[1]}_{cl}_{lim}_{int(one)}.pkl'
    if not os.path.exists(f):
        t = time.time(); xy, E, k = g.build(box, cl, lim, one); k.pop('raw', None); k['s'] = time.time() - t; pickle.dump((xy, E, k), open(f + '.tmp', 'wb')); os.rename(f + '.tmp', f)
    return f
def scale(box, lim):
    """metres to units: 16 units are the limit, made smaller where the cell is wider at the equator side than in its middle, and for the ellipsoid"""
    m = math.radians((box[1] + box[3]) / 2); w = math.radians(min(abs(box[1]), abs(box[3])) if box[1] * box[3] > 0 else 0); return 16 / lim * max(1, math.cos(w) / math.cos(m)) * 1.006
def pack(a):
    f, box, lim, mode, start = a; L = lib(); xy, E, k = pickle.load(open(f, 'rb'))
    if not E: return b'', [], [0] * 4, np.zeros((8192, 2)), np.zeros(8), 0, 0
    if start is not None: ctypes.memmove(ctypes.addressof((ctypes.c_double * 16384).in_dll(L, 'SEEN')), start.ctypes.data, 16384 * 8)
    else: ctypes.memset(ctypes.addressof((ctypes.c_double * 16384).in_dll(L, 'SEEN')), 0, 16384 * 8)
    L.prime(24); L.clear(); L.tables(12); s = scale(box, lim); hw, hh = [(box[2] - box[0]) / 2 * g.R * k['k'], (box[3] - box[1]) / 2 * g.R]; o = np.array([hw, hh]); refs = {'': 0}; at = []; en = []; st = [0]; P = []
    for a_, b_, p, c, r, d in E: refs.setdefault(r, len(refs)); at.append([c, refs[r], gapclass(d)]); en.append([a_, b_]); P.append((p + o) * s); st.append(st[-1] + len(p))
    P = np.ascontiguousarray(np.concatenate(P)); X = np.ascontiguousarray((xy + o) * s); at, en, st = [np.array(v, np.int32) for v in (at, en, st)]; out = np.empty(len(P) * 24 + 65536, np.uint8); nr = np.empty(len(E) + 1, np.int32); stat = np.zeros(4, np.int32); q = lambda v: v.ctypes.data_as(ctypes.c_void_p); t = time.time()
    n = L.encode(mode, len(X), q(X), len(E), q(en), q(at), q(st), q(P), int(2 * hw * s), int(2 * hh * s), ctypes.c_double(16.), len(refs), q(out), q(nr), q(stat)); names = {v: r for r, v in refs.items()}
    seen = np.array((ctypes.c_double * 16384).in_dll(L, 'SEEN')).reshape(8192, 2); spent = np.array((ctypes.c_double * 8).in_dll(L, 'SPENT')); return out[:n].tobytes(), [names[i] for i in nr[:stat[1]].tolist()], stat.tolist(), seen, spent, time.time() - t, k['kept_km']
def run(cells, cl, lim, mode, one, out, P, tag=''):
    F = P.map(net, [(c, cl, lim, one) for c in cells], chunksize=1); given = f'{W}/work/start_{mode}_{lim}_{cl}.npy'; train = cells == [tuple(c) for c in json.load(open(W + '/work/train.json'))]; start = None if train else np.load(given)
    for turn in range(2 if train else 1): used = start; Z = P.map(pack, [(f, c, lim, mode, start) for f, c in zip(F, cells)], chunksize=1); start = np.ascontiguousarray(sum(z[3] for z in Z))
    if train: np.save(given, used)
    K = [pickle.load(open(f, 'rb'))[2] for f in F]; A = P.apply(first, (used,)); body = b''.join(z[0] for z in Z); R = [z[1] for z in Z]; text = '\n'.join('\n'.join(r) for r in R).encode(); km = sum(k.get('km', 0) for k in K); kept = sum(k.get('kept_km', 0) for k in K)
    bits = sum(z[4] for z in Z); name = f'{tag}_{mode}_{lim}_{cl}{["_both", "", "_fixed"][one]}'; head = dict(mode=mode, lim=lim, classes=cl, cells=[dict(box=c, n=len(z[0]), W=W_(c, lim)[0], H=W_(c, lim)[1], s=scale(c, lim), k=k.get('k'), km=k.get('km', 0), kept=k.get('kept_km', 0), by=list(map(float, np.atleast_1d(k.get('by', 0)))), refs=r) for c, z, k, r in zip(cells, Z, K, R)])
    open(f'{out}/{name}.bin', 'wb').write(A + body); json.dump(head, open(f'{out}/{name}.json', 'w'))
    r = dict(name=name, km=round(km), kept_km=round(kept), bytes=len(body), bytes_per_km=round(len(body) / km, 3), per_kept_km=round(len(body) / kept, 3), refs_bytes=len(lzma.compress(text, preset=9)), fail=sum(z[2][0] for z in Z), lines=sum(len(pickle.load(open(f, 'rb'))[1]) for f in F), steps=sum(z[2][2] for z in Z), nodes=sum(z[2][3] for z in Z), split={k: round(v / 8 / len(body), 3) for k, v in zip(['root', 'junction', 'class_ref_gap', 'length', 'sector', 'side', 'join'], bits)}, encode_s=round(sum(z[5] for z in Z), 1), build_s=round(sum(k.get('s', 0) for k in K), 1)); print(json.dumps(r), flush=True); return r
def W_(c, lim): s = scale(c, lim); k = math.cos(math.radians((c[1] + c[3]) / 2)); return [int(2 * ((c[2] - c[0]) / 2 * g.R * k) * s), int(2 * ((c[3] - c[1]) / 2 * g.R) * s)]
def first(seen): L = lib(); ctypes.memmove(ctypes.addressof((ctypes.c_double * 16384).in_dll(L, 'SEEN')), seen.ctypes.data, 16384 * 8); L.prime(24); return bytes((ctypes.c_uint32 * 8192).in_dll(L, 'START'))
if __name__ == '__main__':
    cells = [tuple(c) for c in json.load(open(sys.argv[1]))]; out = sys.argv[2]; os.makedirs(out, exist_ok=True); os.makedirs(W + '/work/net3', exist_ok=True); subprocess.run(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-w', '-o', SO, HERE + '/roads.c', '-lm'], check=True); jobs = [tuple(map(int, j.split(','))) for j in sys.argv[3:]]
    with Pool(4) as P:
        for mode, lim, cl, one in jobs: run(cells, cl, lim, mode, one, out, P, os.path.basename(sys.argv[1])[:-5])
