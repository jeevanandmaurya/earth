"""Step 3b: road numbers exactly as OpenStreetMap writes them. Reads only the part of the planet file that holds ways (found by halving), in pieces that are never stored. MAP_WORK=folder python refs_fetch.py [url]
-> raw/refs.npz: id (sorted), ref (first number of the tag), class"""
import os, sys, struct, time, urllib.request, numpy as np, zlib
from multiprocessing import Pool
URL = sys.argv[1] if len(sys.argv) > 1 else 'https://osm-planet-us-west-2.s3.dualstack.us-west-2.amazonaws.com/planet/pbf/2026/planet-261221.osm.pbf'; CL = ['motorway', 'trunk', 'primary', 'secondary']; MARK = b'\x0a\x07OSMData\x18'; STEP = 48 << 20; os.chdir(os.environ['MAP_WORK'])
def get(a, n):
    for k in range(6):
        try: return urllib.request.urlopen(urllib.request.Request(URL, headers={'Range': f'bytes={a}-{a + n - 1}'}), timeout=60).read()
        except Exception as e: err = e; time.sleep(2 + k * 3)
    raise err
def vint(b, p):
    v = s = 0
    while 1:
        c = b[p]; p += 1; v |= (c & 127) << s; s += 7
        if c < 128: return v, p
def kind(a):
    """what the first block after byte a holds: 0 nodes, 1 ways, 2 relations"""
    b = get(a, 40 << 20); p = b.index(MARK); n, q = vint(b, p + len(MARK)); blob = b[q:q + n]; p = 0; raw = None
    while p < len(blob):
        t, p = vint(blob, p)
        if t & 7 == 0: _, p = vint(blob, p)
        else:
            m, p = vint(blob, p)
            if t >> 3 == 3: raw = zlib.decompress(blob[p:p + m])
            elif t >> 3 == 1: raw = blob[p:p + m]
            p += m
    p = 0
    while p < len(raw):
        t, p = vint(raw, p)
        if t & 7 == 0: _, p = vint(raw, p); continue
        m, p = vint(raw, p)
        if t >> 3 == 2: g, _ = vint(raw, p); return {1: 0, 2: 0, 3: 1, 4: 2}[g >> 3]
        p += m
def find(k, size):
    lo, hi = 0, size - (60 << 20)
    while hi - lo > 32 << 20:
        m = (lo + hi) // 2
        if kind(m) >= k: hi = m
        else: lo = m
    return lo
def piece(a):
    import osmium
    o, end, head = a; b = get(o, STEP + (36 << 20)) if o + STEP < end else get(o, end - o + (33 << 20)); p = b.find(MARK); s = p - 4
    while p >= 0 and p - 4 < STEP:                                               # blocks that begin in this piece, whole
        n, q = vint(b, p + len(MARK)); e = q + n
        if b[e + 4:e + 4 + len(MARK)] != MARK: p = -1; break
        p = e + 4
    f = f'/dev/shm/refs_{os.getpid()}.pbf'; open(f, 'wb').write(head + b[s:e]); I = []; R = []; C = []
    for w in osmium.FileProcessor(f, osmium.osm.WAY).with_filter(osmium.filter.TagFilter(*[('highway', c) for c in CL])):
        r = w.tags.get('ref')
        if r: I.append(w.id); R.append(r.split(';')[0].strip()[:12]); C.append(CL.index(w.tags['highway']))
    os.remove(f); return np.array(I, np.int64), R, np.array(C, np.uint8), (o + s, o + e)
if __name__ == '__main__':
    size = int(urllib.request.urlopen(urllib.request.Request(URL, method='HEAD')).headers['Content-Length']); b = get(0, 1 << 20); head = b[:b.index(MARK) - 4]; lo = find(1, size); hi = find(2, size) + (40 << 20); print('ways lie in bytes', lo, hi, round((hi - lo) / 1e9, 1), 'GB', flush=True); t = time.time(); Z = []
    with Pool(4) as P:
        for k, z in enumerate(P.imap(piece, [(o, hi, head) for o in range(lo, hi, STEP)])): 
            assert not Z or Z[-1][3][1] == z[3][0], ('gap', Z[-1][3], z[3]); Z.append(z)
            if k % 40 == 0: print(k, round(time.time() - t), 's', flush=True)
    I = np.concatenate([z[0] for z in Z]); R = np.array([r for z in Z for r in z[1]]); C = np.concatenate([z[2] for z in Z]); o = np.argsort(I); np.savez('raw/refs.npz', id=I[o], ref=R[o], cl=C[o]); print(len(I), 'numbered ways', round(time.time() - t), 's')
