"""Step 3: kinds that Overture leaves out, from the OpenStreetMap planet file itself: nodes and ways (a way counts where its first node lies; relations are left out).
usage: THINGS_RAW=... python pipeline/thing_facts/osm.py [share of the work, for a trial]        reads 96 GB, keeps 1 GB
Two passes: first the ways, which lie at the end of the file, then all nodes, for their own tags and for the places of the ways. OpenStreetMap contributors, ODbL, from the open bucket osm-planet-us-west-2."""
import sys, os, time, ctypes as T, urllib.request, numpy as np
from multiprocessing import Pool
from common import *
URL = 'https://osm-planet-us-west-2.s3.us-west-2.amazonaws.com/' + PLANET; STEP = 48 << 20; MORE = 4 << 20
WANT = '''traffic_calming= amenity=telephone amenity=kiosk shop=kiosk outdoor_seating= advertising= man_made=flagpole amenity=clock man_made=surveillance man_made=street_cabinet
amenity=place_of_worship shop=supermarket amenity=fuel amenity=marketplace historic=castle historic=ruins historic=monument historic=memorial historic=fort historic=manor amenity=townhall
man_made=mast man_made=water_well man_made=windmill man_made=windpump man_made=petroleum_well man_made=chimney man_made=lighthouse historic=wayside_cross historic=wayside_shrine man_made=cross man_made=beehive man_made=apiary landuse=apiary craft=beekeeper amenity=hunting_stand'''.split()
def fetch(a, b):
    for t in range(8):
        try: d = urllib.request.urlopen(urllib.request.Request(URL, headers={'Range': f'bytes={a}-{b - 1}'}), timeout=60).read(); assert len(d) == min(b, SIZE) - a; return d
        except Exception:
            if t == 7: raise
            time.sleep(2 ** t)
def scan(d, own, want, ref=None):
    L = clib(); L.scan.restype = T.c_void_p; n, k, m = T.c_int64(), T.c_int64(), T.c_int64(); w = b'\0'.join(x.encode() for x in want) + b'\0\0'
    p = L.scan(d, T.c_int64(len(d)), T.c_int64(own), w, None if ref is None else T.c_void_p(ref.ctypes.data), T.c_int64(0 if ref is None else len(ref)), T.byref(n), T.byref(k), T.byref(m)); s = T.string_at(p, n.value); L.release(T.c_void_p(p)); return s, k.value, m.value
def work(a):
    mode, o = a; f = f'{RAW}/osm/{mode}{o // STEP:05d}.tsv'
    if os.path.exists(f): return 0
    ref = np.load(f'{RAW}/osm/refs.npy', mmap_mode='r') if mode == 'n' else None; end = min(o + STEP, SIZE); more = MORE; d = fetch(o, min(end + more, SIZE))
    while True:
        s, k, miss = scan(d, end - o, WANT, ref)
        if not miss: break
        if end + more >= SIZE: raise IOError('cut off')
        d += fetch(end + more, min(end + more * 4, SIZE)); more *= 4
    open(f + '.part', 'wb').write(s); os.rename(f + '.part', f); return k
def border():   # where the ways begin
    a, b = 0, SIZE // STEP
    while b - a > 1: m = (a + b) // 2; s = scan(fetch(m * STEP, m * STEP + (12 << 20)), 4 << 20, ['highway=', 'building=', 'natural=', 'source=', 'power='])[0]; a, b = (a, m) if s[:1] == b'w' or b'\nw' in s or not s else (m, b)
    return a
SIZE = int(urllib.request.urlopen(urllib.request.Request(URL, method='HEAD'), timeout=60).headers['Content-Length'])
def run(J, name):
    t = time.time(); n = 0
    with Pool(int(os.environ.get('JOBS', 10))) as p:
        for i, k in enumerate(p.imap_unordered(work, J)):
            n += k
            if i % 60 == 0 or i == len(J) - 1: print(name, i + 1, 'of', len(J), n, 'blobs', round(time.time() - t), 's', flush=True)
if __name__ == '__main__':
    os.makedirs(f'{RAW}/osm', exist_ok=True); clib(); every = int(sys.argv[1]) if len(sys.argv) > 1 else 1; e = border(); last = SIZE // STEP; print('ways begin in part', e, 'of', last, flush=True)
    run([('w', i * STEP) for i in range(e, last + 1, every)], 'ways')
    r = [int(l.split(b'\t')[2]) for i in range(e, last + 1) if os.path.exists(f'{RAW}/osm/w{i:05d}.tsv') for l in open(f'{RAW}/osm/w{i:05d}.tsv', 'rb') if l[:1] == b'w']; r = np.unique(np.array(r, np.int64)); np.save(f'{RAW}/osm/refs.npy', r); print(len(r), 'places of ways are looked up', flush=True)
    run([('n', i * STEP) for i in range(0, e + 1, every)], 'nodes')
