"""PILOT. Where else could the app save room? base.bin and the rivers with a stronger coder, the colour pictures at lower quality (sizes and error against today's pictures). Reads web/assets, writes nothing."""
import os, sys, struct, gzip, lzma, io, numpy as np
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import land
from PIL import Image
A = os.path.dirname(os.path.abspath(__file__)) + '/../../web/assets'
xz = lambda b, lc=3, pb=0: len(lzma.compress(b, format=lzma.FORMAT_RAW, filters=[{'id': lzma.FILTER_LZMA2, 'preset': 9, 'lc': lc, 'lp': 0, 'pb': pb}]))
def pack(f):
    b = open(f'{A}/packs/{f}', 'rb').read(); n, = struct.unpack_from('<I', b); out = []; R = np.random.default_rng(len(b))
    for i in range(n):
        tx, ty, fl, o, l, wo, wl = struct.unpack_from('<BBHIIII', b, 4 + 20 * i); w, = struct.unpack_from('<I', b, o); r = o + 4 + w
        if fl & 1: m, = struct.unpack_from('<I', b, r); r += 4 + m
        rest = gzip.decompress(b[r:o + l]); riv = land.raw(rest, roads=False); m = 227 * 227; grids = rest[:4 * m]; c = [len(riv) and len(gzip.compress(riv, 9)), len(riv) and xz(riv), len(gzip.compress(grids, 9)), xz(grids), wl]; q = []
        if i % 3 == 0:                                                          # a third of the pictures
            im = Image.open(io.BytesIO(b[wo:wo + wl])).convert('RGB'); a = np.asarray(im, float)
            for v in (92, 88, 82, 75, 60): s = io.BytesIO(); im.save(s, 'WEBP', quality=v, method=6); e = np.asarray(Image.open(io.BytesIO(s.getvalue())).convert('RGB'), float) - a; q.append((s.tell(), (e ** 2).mean()))
            q.append((wl, 0))
        out.append((c, q))
    return out
if __name__ == '__main__':
    with Pool(2) as P: Z = [t for p in P.imap_unordered(pack, sorted(os.listdir(A + '/packs'))) for t in p]
    s = np.sum([z[0] for z in Z], 0); print('rivers gzip', s[0], 'xz', s[1], '| climate, water level, town share gzip', s[2], 'xz', s[3], '| pictures', s[4])
    Q = [z[1] for z in Z if z[1]]; now = sum(q[5][0] for q in Q)
    for k, v in enumerate((92, 88, 82, 75, 60)): t = sum(q[k][0] for q in Q); print('pictures at quality', v, 'size', f'{t / now:.2f}', 'of now ->', round(s[4] * t / now / 1e6, 1), 'MB; rms change', round(float(np.sqrt(np.mean([q[k][1] for q in Q]))), 2), 'of 255')
    b = gzip.decompress(open(A + '/base.bin', 'rb').read()); print('base.bin (packed more tightly since December 2026, web/src/basefile.js) now', os.path.getsize(A + '/base.bin'), 'xz', xz(b)); print('season pictures', sum(os.path.getsize(f'{A}/season_{i}.webp') for i in range(4)), Image.open(A + '/season_0.webp').size)
