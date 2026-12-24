"""PILOT. The packs with their colour pictures at another quality, in MAP_WORK/colour/Q (never in web/). Everything but the pictures is copied byte for byte. python colour_packs.py 88 82"""
import os, sys, struct, io
from multiprocessing import Pool
from PIL import Image
A = os.path.dirname(os.path.abspath(__file__)) + '/../../web/assets/packs'; W = os.environ['MAP_WORK'] + '/colour'
def one(a):
    f, q = a; b = open(f'{A}/{f}', 'rb').read(); n, = struct.unpack_from('<I', b); head = struct.pack('<I', n); at = 4 + 20 * n; body = b''; old = new = 0
    for i in range(n):
        tx, ty, fl, o, l, wo, wl = struct.unpack_from('<BBHIIII', b, 4 + 20 * i); s = io.BytesIO(); Image.open(io.BytesIO(b[wo:wo + wl])).convert('RGB').save(s, 'WEBP', quality=q, method=6); w = s.getvalue()
        if len(w) >= wl: w = b[wo:wo + wl]                                       # polar pictures are already smaller than that
        head += struct.pack('<BBHIIII', tx, ty, fl, at + len(body), l, at + len(body) + l, len(w)); body += b[o:o + l] + w; old += wl; new += len(w)
    os.makedirs(f'{W}/{q}', exist_ok=True); open(f'{W}/{q}/{f}', 'wb').write(head + body); return old, new
if __name__ == '__main__':
    with Pool(4) as P:
        for q in map(int, sys.argv[1:]): Z = P.map(one, [(f, q) for f in sorted(os.listdir(A))]); print('quality', q, 'pictures', sum(z[0] for z in Z), '->', sum(z[1] for z in Z), 'bytes', flush=True)
