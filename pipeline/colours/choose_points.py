#!/usr/bin/env python3
"""Step 2: choose the points and the test blocks.

    python3 pipeline/colours/choose_points.py      # 2 min, writes colours/v1/test_blocks.csv and WORK/points.npz

Points are dealt out evenly: for every cover class to the climates (by the square root of their area), then to the blocks of 10 x 10 degrees
with the fewest points so far. Each is checked at full 10 m resolution: at least 95 % of the 100 x 100 m around it and 90 % of 200 x 200 m
must be the class. No two points of a class lie nearer than 0.05 degrees.
"""
from common import *
import rasterio, csv
from rasterio.windows import Window
from concurrent.futures import ThreadPoolExecutor
B = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_%s_Map.tif'
WANT = {'tree': 1900, 'shrub': 1200, 'grass': 1600, 'crop': 1600, 'built': 900, 'bare': 1700, 'wetland': 700, 'mangrove': 350, 'moss': 600, 'snow': 450}
z = np.load(os.path.join(WORK, 'candidates.npz')); C, area = z['cand'], z['area']; C = C[C[:, 3] > 0]
rng = np.random.default_rng(SEED); C = C[rng.permutation(len(C))]
r, c = block(C[:, 0], C[:, 1]); blk = r * 36 + c

# test blocks: sorted by their main climate group, then one at random out of every five, so each climate is in both parts
groups = list(GROUP); g = np.array([groups.index(GROUP_OF[KG[int(k) - 1]]) for k in C[:, 3]])
ub = np.unique(blk); main = np.array([np.bincount(g[blk == b]).argmax() for b in ub]); order = np.lexsort((rng.random(len(ub)), main))
test = set()
for i in range(0, len(ub), 5): test.add(int(ub[rng.choice(order[i:i + 5])]))
with open(os.path.join(OUT, 'test_blocks.csv'), 'w') as f:
    f.write('row,col,north,south,west,east,main_climate_group,part\n')
    for b, m in zip(ub, main): y, x = divmod(int(b), 36); f.write(f"{y},{x},{90 - 10 * y},{80 - 10 * y},{x * 10 - 180},{x * 10 - 170},{groups[m]},{'test' if b in test else 'train'}\n")
log(len(ub), 'blocks,', len(test), 'test')

def deal(n, cells):
    """pick n from cells {key: list of candidates}, always the key with the least points so far, 1.35 x spare"""
    out = []; keys = list(cells); have = np.zeros(len(keys))
    while len(out) < n and np.isfinite(have).any():
        i = int(np.argmin(have + rng.random(len(have)) * 1e-3))
        if not cells[keys[i]]: have[i] = np.inf; continue
        out.append(cells[keys[i]].pop()); have[i] += 1
    return out
pick = []
for code, name in COVER.items():
    m = np.flatnonzero(C[:, 2] == code); n = int(WANT[name] * 1.5); zs = np.unique(C[m, 3]).astype(int)
    w = np.sqrt(np.maximum(area[code, zs], 1)); q = np.maximum(np.ceil(n * w / w.sum()), 8).astype(int)
    for zc, k in zip(zs, q):
        s = m[C[m, 3] == zc]; near = set(); cells = {}
        for i in s:
            cell = (int(C[i, 0] * 20), int(C[i, 1] * 20))
            if cell in near: continue
            near.add(cell); cells.setdefault(blk[i], []).append(i)
        pick += deal(k, cells)
pick = np.array(pick); log(len(pick), 'to check at 10 m')

def check(i):
    la, lo, code = C[i, :3]; a, o = int(np.floor(la / 3) * 3), int(np.floor(lo / 3) * 3)
    n = f"{'N' if a >= 0 else 'S'}{abs(a):02d}{'E' if o >= 0 else 'W'}{abs(o):03d}"
    y, x = int((a + 3 - la) * 12000), int((lo - o) * 12000); sx = max(1, np.cos(np.radians(la)))   # pixels are narrower in the north
    hx, hy = int(round(12 / sx / np.cos(np.radians(la)))), 12
    hx = int(round(12 / np.cos(np.radians(la)))); hy = 12
    if y < hy or x < hx or y > 35999 - hy or x > 35999 - hx: return 0, 0
    for t in range(4):
        try:
            with rasterio.open(B % n) as d: w = d.read(1, window=Window(x - hx, y - hy, 2 * hx + 1, 2 * hy + 1)) == code; break
        except rasterio.errors.RasterioError: time.sleep(2 ** t)
    else: return 0, 0
    jx = max(1, int(round(6 / np.cos(np.radians(la))))); return w[hy - 6:hy + 7, hx - jx:hx + jx + 1].mean(), w.mean()
with ThreadPoolExecutor(48) as ex: P = np.array(list(ex.map(check, pick)))
ok = (P[:, 0] >= .95) & (P[:, 1] >= .9); log('pure', ok.mean()); keep = []
for code, name in COVER.items():      # cut the spare off, evenly over the climates
    s = np.flatnonzero(ok & (C[pick, 2] == code)); cells = {}
    for i in s: cells.setdefault(C[pick[i], 3], []).append(i)
    n0 = len(s); w = {k: len(v) for k, v in cells.items()}
    f = min(1, WANT[name] / max(1, n0))
    for k, v in cells.items(): keep += v[:max(4, int(round(len(v) * f)))]
    log(name, 'pure', n0, 'climates', len(cells))
keep = np.array(keep); keep = keep[np.lexsort((C[pick[keep], 1], -C[pick[keep], 0]))]; D = C[pick[keep]]
np.savez(os.path.join(WORK, 'points.npz'), lat=D[:, 0], lon=D[:, 1], cover=D[:, 2].astype(int), kg=D[:, 3].astype(int), purity=P[keep, 0], purity200=P[keep, 1], test=np.isin(blk[pick[keep]], list(test)))
log('points', len(D), 'test share', np.isin(blk[pick[keep]], list(test)).mean())
