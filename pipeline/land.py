"""Shared by build_land.py and build_rivers.py: read and write the packs, the height codec, and the numbers of the fine grid."""
import os, gzip, struct, ctypes, subprocess, tempfile
import numpy as np
T, TX, TY, B, TB, TH = 450, 48, 24, 2, 454, 227     # one-minute tile, as in web/src/raster.js
BW, BH, DRY = 3600, 1800, -32000
K = 4                                               # fine samples per minute: 15 arc seconds, 460 m
COARSE = ((7, 7, 11), (5, 5, 7), (3, 3, 4), (2, 2, 3), (1, 1, 2))
def quant(s):
    """quantiser steps for the scales, finest first, from the finest one: halved with each scale. The same rule is in web/src/wavelet.js"""
    return tuple((max(1, (2 * s + (1 << l)) >> l + 1), max(1, (2 * s + (1 << l)) >> l + 1), max(1, (3 * s + (1 << l)) >> l + 1)) for l in range(5))
_so = os.path.join(tempfile.mkdtemp(), 'wavelet.so')
subprocess.run(['gcc', '-O3', '-march=native', '-shared', '-fPIC', '-o', _so, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wavelet.c')], check=True)
_C = ctypes.CDLL(_so); _C.encode_steps.restype = ctypes.c_size_t; _C.decode_steps.restype = None; _P = ctypes.c_void_p
_C.encode_steps.argtypes = [_P, ctypes.c_int, _P, _P]; _C.decode_steps.argtypes = [_P, ctypes.c_size_t, ctypes.c_int, _P, _P]

def encode(a, steps=COARSE):
    a = np.ascontiguousarray(a, np.int16); q = np.array(steps, np.int32); out = np.empty(a.size * 3 + 4096, np.uint8)
    n = _C.encode_steps(a.ctypes.data, a.shape[0], q.ctypes.data, out.ctypes.data); return out[:n].tobytes()
def decode(b, n=TB, steps=COARSE):
    s = np.frombuffer(b, np.uint8); q = np.array(steps, np.int32); out = np.empty((n, n), np.int16); _C.decode_steps(s.ctypes.data, len(s), n, q.ctypes.data, out.ctypes.data); return out

def compand(h): return np.round(np.sign(h) * np.sqrt(np.abs(h)) * 8).astype(np.int16)
def expand(v): v = v.astype(np.float32); return np.sign(v) * v * v / 64

def d16(a): a = a.astype(np.int16); x = a.copy(); x[:, 1:] = a[:, 1:] - a[:, :-1]; b = x.view(np.uint8).reshape(-1, 2); return b[:, 0].tobytes() + b[:, 1].tobytes()
def d8(a): x = a.copy(); x[:, 1:] = a[:, 1:] - a[:, :-1]; return x.tobytes()
def u16(b, o, w, h): n = w * h; a = np.frombuffer(b, np.uint8, 2 * n, o); return np.cumsum((a[:n].astype(np.uint16) | a[n:].astype(np.uint16) << 8).reshape(h, w), 1, dtype=np.uint16).astype(np.int16)
def u8(b, o, w, h): return np.cumsum(np.frombuffer(b, np.uint8, w * h, o).reshape(h, w), 1, dtype=np.uint8)

def read_packs(assets):
    """{(tx, ty): dict(wave, fine, rest, webp)}, rest unzipped"""
    out = {}
    for f in sorted(os.listdir(assets + '/packs')):
        b = open(f'{assets}/packs/{f}', 'rb').read()
        for i in range(struct.unpack_from('<I', b)[0]):
            tx, ty, flag, o, n, wo, wn = struct.unpack_from('<BBHIIII', b, 4 + 20 * i); t = b[o:o + n]; m, = struct.unpack_from('<I', t); q = 4 + m; fine = b''
            if flag & 1: k, = struct.unpack_from('<I', t, q); fine = t[q + 4:q + 4 + k]; q += 4 + k
            out[tx, ty] = dict(wave=t[4:4 + m], fine=fine, rest=gzip.decompress(t[q:]), webp=b[wo:wo + wn])
    return out
def write_packs(assets, tiles):
    os.makedirs(assets + '/packs', exist_ok=True)
    for py in range(8):
        for px in range(16):
            e = [(tx, ty, tiles[tx, ty]) for ty in range(py * 3, py * 3 + 3) for tx in range(px * 3, px * 3 + 3) if (tx, ty) in tiles]
            if not e: continue
            o = 4 + 20 * len(e); head = struct.pack('<I', len(e)); body = b''
            for tx, ty, t in e:
                b = struct.pack('<I', len(t['wave'])) + t['wave'] + (struct.pack('<I', len(t['fine'])) + t['fine'] if t['fine'] else b'') + gzip.compress(t['rest'], 9, mtime=0)
                head += struct.pack('<BBHIIII', tx, ty, 1 if t['fine'] else 0, o + len(body), len(b), o + len(body) + len(b), len(t['webp'])); body += b + t['webp']
            open(f'{assets}/packs/{px}_{py}.bin', 'wb').write(head + body)

class Base:
    def __init__(self, assets): import basefile; self.raw = basefile.plain(assets + '/base.bin'); n = BW * BH; self.v = np.frombuffer(self.raw, '<i2', n).reshape(BH, BW); self.level = np.frombuffer(self.raw, '<i2', n, 4 * n).reshape(BH, BW)
    def up(self, tx, ty):
        """the prediction a tile starts from: bilinear, rounded half to even, as Tile does in web/src/raster.js"""
        y = np.clip(ty * T + np.arange(TB) - B, 0, 10799); v = np.clip((y + .5) / 6 - .5, 0, BH - 1); v0 = v.astype(int); fv = (v - v0)[:, None]; v1 = np.minimum(v0 + 1, BH - 1)
        u = (tx * T + np.arange(TB) - B + .5) / 6 - .5; u0 = np.floor(u).astype(int); fu = (u - u0)[None]; a = u0 % BW; c = (u0 + 1) % BW; V = self.v.astype(np.float64)
        return np.rint((V[v0][:, a] * (1 - fu) + V[v0][:, c] * fu) * (1 - fv) + (V[v1][:, a] * (1 - fu) + V[v1][:, c] * fu) * fv).astype(np.int16)
def parts(rest):
    """climate, water level, town share, and the lines, of an unzipped tile"""
    m = TH * TH; o = 4 * m; n, = struct.unpack_from('<I', rest, o); return u8(rest, 0, TH, TH), u16(rest, m, TH, TH), u8(rest, 3 * m, TH, TH), rest[o + 4:o + 4 + n]
def join(kg, level, urban, lines): return d8(kg) + d16(level) + d8(urban) + struct.pack('<I', len(lines)) + lines
def rivers(R):
    """all rivers of a tile, each (x, y, width, height of the water) running downstream: 1 / 2^17 tile, metres, quarter metres. First how many points each has, then steps from point to point
    (the first from 0; low bit = sign), one quantity after the other for the whole tile, low bytes before high bytes: like with like packs best"""
    if not R: return b''
    p = lambda a, t: np.asarray(a).astype(t).view(np.uint8).reshape(-1, np.dtype(t).itemsize).T.tobytes(); fold = lambda a: (a << 1) ^ (a >> 63); d = lambda q: fold(np.concatenate([np.diff(r[q], prepend=0 if q > 1 else r[q][0]) for r in R]).astype(np.int64))
    b = p([len(r[0]) for r in R], '<u2') + p([r[0][0] for r in R], '<i4') + p([r[1][0] for r in R], '<i4') + b''.join(p(d(q), '<u2') for q in range(4)); return struct.pack('<HHI', 0x2000, len(R), len(b)) + b
def _walk(rest):
    b = parts(rest)[3]; o = 0
    while o < len(b): w, n = struct.unpack_from('<HH', b, o); e = o + (8 + struct.unpack_from('<I', b, o + 4)[0] if w & 0xE000 == 0x2000 else 4 + 4 * n); yield w, n, b[o:e]; o = e
def lines(rest):
    """(width word, points as whole numbers) of the old kind of line: 1 / 21845 tile, 21845 = the tile's corner"""
    for w, n, b in _walk(rest): yield w, np.frombuffer(b, '<u2', 2 * n, 4).reshape(-1, 2) if w & 0xE000 != 0x2000 else np.zeros((0, 2), np.uint16)
def raw(rest, roads): return b''.join(b for w, n, b in _walk(rest) if bool(w & 0xC000 or w == 0x2001) == roads)
def rails(R):
    """railways of a tile as steps: [whole numbers (n, 2)], 1 / 21845 tile. Counts, starts, then the folded steps, low bytes before high bytes (read by Tile.readRails in web/src/raster.js)"""
    if not R: return b''
    p = lambda a, t: np.asarray(a).astype(t).view(np.uint8).reshape(-1, np.dtype(t).itemsize).T.tobytes(); d = np.concatenate([np.diff(np.asarray(r, np.int64), axis=0) for r in R]); d = (d << 1) ^ (d >> 63); b = p([len(r) for r in R], '<u2') + p([r[0, 0] for r in R], '<u2') + p([r[0, 1] for r in R], '<u2') + p(d[:, 0], '<u2') + p(d[:, 1], '<u2'); return struct.pack('<HHI', 0x2001, len(R), len(b)) + b
