"""PILOT. How wrong are the app's roads today? The roads in web/assets/packs (Natural Earth), before and after the bend the app adds, against the real map (motorway to secondary), in the four regions.
Also how large the railways of the packs would be as simple whole-number steps."""
import sys, os, json, numpy as np, shapely, math, zlib, gzip, lzma
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import graph as g, land
A = os.path.dirname(os.path.abspath(__file__)) + '/../../web/assets'
import struct
def tiles():
    for f in sorted(os.listdir(A + '/packs')):
        b = open(f'{A}/packs/{f}', 'rb').read(); n, = struct.unpack_from('<I', b)
        for i in range(n):
            tx, ty, fl, o, l, _, _ = struct.unpack_from('<BBHIIII', b, 4 + 20 * i); w, = struct.unpack_from('<I', b, o); r = o + 4 + w
            if fl & 1: m, = struct.unpack_from('<I', b, r); r += 4 + m
            yield tx, ty, gzip.decompress(b[r:o + l])
if __name__ == '__main__':
    rail = 0; new = 0; km = 0; T = {}
    for tx, ty, rest in tiles():
        T[tx, ty] = R = [(w, p.astype(np.int64)) for w, p in land.lines(rest) if w & 0xC000]; q = [p for w, p in R if w & 0x4000 and not w & 0x8000]
        if not q: continue
        rail += len(zlib.compress(b''.join(struct.pack('<HH', 0x4008, len(p)) + p.astype('<u2').tobytes() for p in q), 9)); s = []; pts = 0
        for p in q:                                                # simplified to 40 m, in steps of 1/21845 tile (38 m) from point to point
            c = math.cos(math.radians(90 - (ty + .5) * 7.5)); l = shapely.get_coordinates(shapely.simplify(shapely.linestrings(p * [c, 1.]), 1.05)) / [c, 1.]; l = np.rint(l).astype(np.int64); s.append(l); d = np.diff(p, axis=0) * [c, 1]; inside = ((p[1:] >= 21845) & (p[1:] <= 43690)).all(1); km += np.hypot(*d[inside].T).sum() * 7.5 * 111.2 / 21845
        z = lambda a: (np.abs(a) * 2 + (a < 0)).astype('<u2').view(np.uint8).reshape(-1, 2).T.tobytes(); D = np.concatenate([np.diff(l, axis=0) for l in s]); new += min(len(lzma.compress(z(D[:, 0]) + z(D[:, 1]), format=lzma.FORMAT_RAW, filters=[{'id': lzma.FILTER_LZMA2, 'preset': 9, 'lc': 0, 'pb': 0}])), 1 << 30) + 6 * len(s)
    print('railways: now', rail, 'bytes; as steps, simplified to 40 m:', new, 'bytes; km', round(km))
    rng = np.random.default_rng(7)
    for name in ('uttar_pradesh', 'netherlands', 'switzerland', 'namibia'):
        E = []; Q = []; M = 0; N = 0
        for box in json.load(open(f'{g.WORK}/work/{name}.json')):
            G, C, F = g.load(box, 4)
            if not G: continue
            o = np.array([box[0], box[1]]); k = math.cos(math.radians((box[1] + box[3]) / 2)); m = lambda q: (q - o) * [g.R * k, g.R]; t = shapely.STRtree(true := np.array([shapely.linestrings(m(q)) for q in G])); tx, ty = int((box[0] + 180) / 7.5 + 1e-6), int((90 - box[3]) / 7.5 + 1e-6); bx = shapely.box(0, 0, 1.875 * g.R * k, 1.875 * g.R); L = []
            for w, p in T.get((tx, ty), []):
                if w & 0x8000 and len(p) > 1: q = p / 21845 - 1; L.append(shapely.intersection(shapely.linestrings(m(np.stack([(q[:, 0] + tx) * 7.5 - 180, 90 - (q[:, 1] + ty) * 7.5], 1))), bx))
            L = [l for l in L if l.length > 0]; big = np.array(C) <= 2; tb = [true[i] for i in np.flatnonzero(big)]; M += sum(x.length for x in tb) / 1000; N += sum(l.length for l in L) / 1000
            for l in L: E.append(np.array(t.query_nearest(shapely.line_interpolate_point(l, rng.random(max(1, int(l.length / 2000))) * l.length), return_distance=True, all_matches=False)[1])); Q.append((round(float(E[-1].max())), l.length, box))
        e = np.concatenate(E); print(name, 'app km', round(N), '| real motorway+trunk+primary km (both sides)', round(M), '| app road to nearest real road: median', round(np.median(e)), 'm, 95 %', round(np.percentile(e, 95)), 'm, over 100 m', f'{(e > 100).mean():.0%}'); far = sum(q[1] for q in Q if q[0] > 5000) / 1000; print('   lines that go more than 5 km from any real road:', round(far), 'km; by cell', {(q[2][0], q[2][1]) for q in Q if q[0] > 5000})
