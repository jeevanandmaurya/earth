#!/usr/bin/env python3
"""Step 3: pack all tiles, measure size and error over the world.

    python3 pipeline/cover_fine/pack.py WORK DEFINITIONS STEP         # 2 min: error figures -> WORK/size_STEP.json, start values -> WORK/start_STEP.bin
    python3 pipeline/cover_fine/pack.py WORK DEFINITIONS STEP write   # the same, and writes cover_fine/v1/packs/X_Y.bin, start.bin, error.json and the files of the test

STEP is the size of one step at the equator, in 1/16384 of a cell; other latitudes take STEP / sqrt(cos lat), because their cells are smaller.
DEFINITIONS is colours/v1/definitions.csv of the branch `colours`; it is used for the error in colour only, never for packing.
"""
import sys, os, json, gzip, struct, zlib
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from codec import *
LAM = .25; W, DEF, STEP = sys.argv[1], sys.argv[2], int(sys.argv[3]); WRITE = sys.argv[4:] == ['write']; C = class_colours(DEF); T = sorted(f[:-4] for f in os.listdir(W + '/tiles')); OUT = ROOT + '/cover_fine/'
SHOW = ['8_6', '26_5', '16_12', '32_7', '40_8', '27_16']           # tiles whose exact shares go into the test: Rockies/prairie, central Europe, Amazon, central Asia, south-east China, southern Africa
def step(n): return round(STEP * np.cos(np.radians(86.25 - 7.5 * int(n.split('_')[1]))) ** -.5)
def count(a):
    n, init = a; c = np.zeros(2 * NC, np.uint32); encode(np.load(f'{W}/tiles/{n}.npy'), step(n), LAM, init=init, cnt=c); return c
def code(a):
    n, init = a; X = np.load(f'{W}/tiles/{n}.npy'); b, O = encode(X, step(n), LAM, init=init); ok = bool((decode(b, 452, step(n), init=init) == O).all() and (O.sum(-1, dtype=int) == ONE).all()); s = slice(1, 451); la = np.cos(np.radians(90 - (np.arange(450) + .5) / 60 - 7.5 * int(n.split('_')[1])))[:, None]
    return n, b, zlib.crc32(O.astype('<u2').tobytes()), ok, Error().add(X[s, s] / ONE, O[s, s] / ONE, la, C)
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as e:
        init = None
        for part in (T[::5], T[2::3]): init = chances(sum(e.map(count, [(n, init) for n in part], chunksize=2))) >> 8 << 8
        start = (init >> 8).astype(np.uint8); start.tofile(f'{W}/start_{STEP}.bin'); R = list(e.map(code, [(n, init) for n in T], chunksize=2))
    E = Error(); [E.__iadd__(r[4]) for r in R]; bad = [r[0] for r in R if not r[3]]; by = {}
    for r in R: by.setdefault((int(r[0].split('_')[0]) // 3, int(r[0].split('_')[1]) // 3), []).append(r)
    files = {}
    for (x, y), rs in sorted(by.items()):
        head, body, o = struct.pack('<I', len(rs)), b'', 4 + 12 * len(rs)
        for r in rs: head += struct.pack('<BBHII', *map(int, r[0].split('_')), step(r[0]), o + len(body), len(r[1])); body += r[1]
        files[f'{x}_{y}.bin'] = head + body
    rep = dict(step=STEP, tiles=len(R), files=len(files), bytes=sum(map(len, files.values())) + len(start), sample_bytes=sum(len(r[1]) for r in R if r[0] + '.npy' in sorted(n + '.npy' for n in T)[::14]), largest_tile=max(len(r[1]) for r in R), decoder_mismatch=bad, classes=NAMES, **E.report())
    json.dump(rep, open(f'{W}/size_{STEP}.json', 'w'), indent=1); print(STEP, rep['bytes'], len(R), 'mismatch', len(bad), line(rep), flush=True); print(' '.join(f'{n} {m:.2f}/{p:.1f}' for n, m, p in zip(NAMES, rep['mean'], rep['p95'])))
    if WRITE:
        assert not bad; os.makedirs(OUT + 'v1/packs', exist_ok=True); [os.remove(f'{OUT}v1/packs/{f}') for f in os.listdir(OUT + 'v1/packs')]; start.tofile(OUT + 'v1/start.bin'); json.dump(rep, open(OUT + 'v1/error.json', 'w'), indent=1)
        for f, b in files.items(): open(f'{OUT}v1/packs/{f}', 'wb').write(b)
        json.dump({r[0]: r[2] for r in R}, open(OUT + 'test/crc.json', 'w'))
        ex = b''.join(struct.pack('<BB', *map(int, n.split('_'))) + np.round(np.load(f'{W}/tiles/{n}.npy') / ONE * 250).astype(np.uint8).transpose(2, 0, 1).tobytes() for n in SHOW); open(OUT + 'test/exact.bin.gz', 'wb').write(gzip.compress(ex, 9, mtime=0)); print('test file', os.path.getsize(OUT + 'test/exact.bin.gz') / 1e6, 'MB')
