"""Step 9. python bundle.py out-folder branch-folder: the finished cells as plain tar files by part of the world, each under 90 MB, with files.tsv (size, SHA-256) and cells.tsv (which tar holds a cell and where, for reading single cells out of a tar)"""
import os, sys, tarfile, hashlib, io
src, to = sys.argv[1:3]; os.makedirs(to, exist_ok=True); LIMIT = 85_000_000; os.makedirs(to + '/streets', exist_ok=True)
def part(x, y):
    lon, lat = -180 + (x + .5) * .46875, 90 - (y + .5) * .46875
    if lon < -30: return 'north-america' if lat > 24 or lat > 14 and lon < -86.5 or lat > 32 else 'south-america'
    if lat < -8 and lon > 92 or lon > 141 and lat < 25 or lat < 20 and lon > 92: return 'southeast-asia-oceania'
    if lat < 37 and lon < 34 and not (lat > 34.7 and lon > 11.6) or lat < 12 and lon < 60 or lat < 30 and lon < 34: return 'africa'
    if lon < 45 and lat > 34.7 and not (lat < 41.2 and lon > 26): return 'europe'
    if lat > 41 and lon < 87 or lat > 50: return 'north-asia'
    if lon < 61: return 'middle-east'
    if lon < 92: return 'south-asia'
    return 'east-asia'
P = {}
for f in os.listdir(src):
    if f.endswith('.bin') and f != 'index.bin': x, y = map(int, f[:-4].split('_')); P.setdefault(part(x, y), []).append((y // 4, x // 4, y, x, os.path.getsize(f'{src}/{f}')))
rows = []; cells = []
for n in sorted(P):
    L = sorted(P[n]); size = sum(q[4] + 1024 for q in L); k = -(-size // LIMIT); L = sorted(L, key=lambda q: q[1]) if k > 1 else L; cut = [[]]; s = 0      # too big: cut from west to east
    for q in L:
        if s > size / k and len(cut) < k: cut.append([]); s = 0
        cut[-1].append(q); s += q[4] + 1024
    for i, c in enumerate(cut):
        name = f'streets/{n}{"-" + str(i + 1) if k > 1 else ""}.tar'; path = f'{to}/{name}'
        with tarfile.open(path, 'w', format=tarfile.USTAR_FORMAT) as t:
            for _, _, y, x, b in sorted(c): h = tarfile.TarInfo(f'streets/{x}_{y}.bin'); h.size = b; h.mode = 0o644; cells.append((x, y, name, t.offset + 512, b)); t.addfile(h, open(f'{src}/{x}_{y}.bin', 'rb'))
        assert os.path.getsize(path) < 90_000_000, path; rows.append((name, os.path.getsize(path), hashlib.sha256(open(path, 'rb').read()).hexdigest(), len(c)))
b = open(src + '/index.bin', 'rb').read(); open(to + '/streets/index.bin', 'wb').write(b); rows.append(('streets/index.bin', len(b), hashlib.sha256(b).hexdigest(), 0))
open(to + '/cells.tsv', 'w').write('x\ty\ttar\toffset\tbytes\n' + ''.join('\t'.join(map(str, c)) + '\n' for c in sorted(cells, key=lambda c: (c[1], c[0])))); b = open(to + '/cells.tsv', 'rb').read(); rows.append(('cells.tsv', len(b), hashlib.sha256(b).hexdigest(), 0))
open(to + '/files.tsv', 'w').write('file\tbytes\tsha256\tcells\n' + ''.join('\t'.join(map(str, r)) + '\n' for r in rows)); print(''.join(f'{r[0]:45s} {r[1] / 1e6:8.1f} MB {r[3]:6d} cells\n' for r in rows), f'{sum(r[1] for r in rows) / 1e6:.1f} MB')
