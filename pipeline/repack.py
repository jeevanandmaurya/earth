"""Makes room in the packs: roads of the old map out (they are in web/assets/roads now), railways simplified to 40 m and kept as steps, ground pictures at WebP quality 82.
python pipeline/repack.py web/assets [QUALITY 82]   A pack that is done is not changed by doing it again, except that pictures are only packed anew when they come out smaller by a tenth."""
import sys, io, os, math, numpy as np, land; from multiprocessing import Pool; from PIL import Image
def thin(p, lat):
    """Douglas-Peucker, 40 m"""
    q = p.astype(float) * [833950 / 21845 * math.cos(math.radians(lat)), 833950 / 21845]; keep = np.zeros(len(p), bool); keep[[0, -1]] = True; st = [(0, len(p) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        e = q[b] - q[a]; l = e @ e; v = q[a + 1:b] - q[a]; t = np.clip(v @ e / l, 0, 1)[:, None] if l > 0 else np.zeros((len(v), 1)); d = np.hypot(*(v - e * t).T); i = int(d.argmax())
        if d[i] > 40: keep[a + 1 + i] = True; st += [(a, a + 1 + i), (a + 1 + i, b)]
    return p[keep]
def one(a):
    (tx, ty), t, Q = a; kg, lv, urban, _ = land.parts(t['rest']); lat = 90 - (ty + .5) * 7.5; R = [thin(p, lat) for w, p in land.lines(t['rest']) if w & 0x4000]; R = [p for p in R if len(p) > 1]; old = b''.join(b for w, n, b in land._walk(t['rest']) if w == 0x2001)
    t['rest'] = land.join(kg, lv, urban, land.raw(t['rest'], roads=False) + (old or land.rails(R))); s = io.BytesIO(); Image.open(io.BytesIO(t['webp'])).convert('RGB').save(s, 'WEBP', quality=Q, method=6); w = s.getvalue(); t['webp'] = w if len(w) < .9 * len(t['webp']) else t['webp']; return (tx, ty), t, sum(map(len, R))
if __name__ == '__main__':
    A = sys.argv[1]; Q = int(sys.argv[2]) if len(sys.argv) > 2 else 82; T = land.read_packs(A); size = lambda: sum(os.path.getsize(f'{A}/packs/{f}') for f in os.listdir(A + '/packs')); b = size()
    with Pool(int(os.environ.get('jobs', 4))) as P: Z = P.map(one, [(k, t, Q) for k, t in T.items()], chunksize=4)
    land.write_packs(A, {k: t for k, t, _ in Z}); print('packs', b, '->', size(), 'bytes; pictures', sum(len(t['webp']) for _, t, _ in Z), 'rail points', sum(n for *_, n in Z))
