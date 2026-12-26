#!/usr/bin/env python3
"""Step 4: true land colour at 1/60 degree in 40 areas of 1.5 x 1.5 degrees, for CHECKING ONLY, never for fitting.

    python3 pipeline/cover_fine/examiner.py COLOURS WORK areas     # choose the areas -> WORK/areas.csv
    python3 pipeline/cover_fine/examiner.py COLOURS WORK [months]  # about 10 min -> WORK/exam_MM.npz, can be started again
    python3 pipeline/cover_fine/examiner.py COLOURS WORK pack      # -> cover_fine/v1/examiner.npz

COLOURS is a checkout of the branch `colours` (its programs, its v1 files and web/assets/base.bin). As in pipeline/colours/read_modis.py and
build_target.py: MODIS MCD43A4 v6.1, days 8 and 23 of 2019-2022, bands 3, 4, 1 and 6, flag 0 counts 1 and other flags 0.4, the same limits,
the same snow test, the same matrix to linear sRGB. Different: the full 463 m pixels are read, not the 3.7 km overviews. So the mending of the
overviews' edges is not needed, and each cell of 1/60 degree averages 6 x 6 places (the nearest pixel at each).
"""
import sys, os
CB, WORK = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]); os.environ['COLOURS_WORK'] = WORK; sys.path.insert(0, CB + '/pipeline/colours')
import numpy as np, json, csv, time, rasterio
from rasterio.windows import Window
from concurrent.futures import ThreadPoolExecutor
from read_modis import items, KEYS, BOX, YEARS, DAYS, R, SIDE, sign, log
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); N = 90; SUB = 6; MONTHS = (1, 4, 7, 10)

def continent(la, lo):
    if lo < -30: return 'North America' if la > 12 else 'South America'
    if la < -10 and lo > 110 or lo > 150 and la < 15 or lo < -120: return 'Oceania'
    if lo < 52 and la < 36 and not (la > 12 and lo > 36 and la - 12 > (43 - lo) * 2.4): return 'Africa'
    return 'Europe' if lo < 60 and la >= 36 else 'Asia'

def areas():
    from common import climate_image, climate_at, GROUP_OF, KG
    KI = climate_image(); z = np.load(ROOT + '/facts/v1/cover.npz'); s = z['share'].astype(np.float32) / 250; s[z['share'] == 255] = 0; m = z['mapped'] / 250
    land = m * (1 - s[7]); rng = np.random.default_rng(20211226); C = []
    for b in csv.DictReader(open(CB + '/colours/v1/test_blocks.csv')):
        if b['part'] != 'test': continue
        r0, c0 = int(b['row']) * 100, int(b['col']) * 100; W = []
        for r in range(r0, r0 + 86, 5):
            for c in range(c0, c0 + 86, 5):
                l = land[r:r + 15, c:c + 15].mean()
                if l >= .6: W.append((l >= .85, s[:, r:r + 15, c:c + 15].std((1, 2)).sum(), r, c, l))
        if not W: continue
        if any(w[0] for w in W): W = [w for w in W if w[0]]
        W.sort(key=lambda w: w[1]); w = W[rng.integers(len(W) // 2, len(W))]       # one of the more varied half: detail is what is to be checked
        la, lo = 90 - w[2] / 10, -180 + w[3] / 10; k = KG[int(climate_at(KI, la - .75, lo + .75)) - 1]; mix = s[:, w[2]:w[2] + 15, w[3]:w[3] + 15].mean((1, 2))
        C.append(dict(north=round(la, 1), west=round(lo, 1), climate=k, group=GROUP_OF[k], continent=continent(la, lo), land=round(float(w[4]), 3), cover=' '.join(f'{z["classes"][i]}:{mix[i] * 100:.0f}' for i in np.argsort(-mix)[:3])))
    out, nc, ng = [], {}, {}; print(len(C), 'blocks have a usable area')
    while len(out) < 40 and C:                                                       # always the one whose climate group and continent are rarest so far
        a = min(C, key=lambda a: (ng.get(a['group'], 0) + .7 * nc.get(a['continent'], 0), -a['land'])); C.remove(a); out.append(a); nc[a['continent']] = nc.get(a['continent'], 0) + 1; ng[a['group']] = ng.get(a['group'], 0) + 1
    out.sort(key=lambda a: (-a['north'], a['west'])); f = csv.DictWriter(open(WORK + '/areas.csv', 'w', newline=''), ['area', *out[0]]); f.writeheader(); [f.writerow({'area': i, **a}) for i, a in enumerate(out)]
    print(nc, ng); [print(i, *a.values()) for i, a in enumerate(out)]

def plan():
    """for each MODIS tile: list of (area, window, cell numbers, pixel numbers in the window)"""
    P = {}
    for a in csv.DictReader(open(WORK + '/areas.csv')):
        k = (np.arange(N * SUB) + .5) / (60 * SUB); la = float(a['north']) - k; lo = float(a['west']) + k; y = R * np.radians(la); x = R * np.radians(lo)[None] * np.cos(np.radians(la))[:, None]
        V = np.broadcast_to(((9 * SIDE - y) / SIDE)[:, None], x.shape); H = (x + 18 * SIDE) / SIDE; v, h = V.astype(int), H.astype(int); i = np.arange(N * SUB) // SUB; cell = i[:, None] * N + i[None]
        for t in {(int(p), int(q)) for p, q in np.unique(np.stack([h.ravel(), v.ravel()], 1), axis=0)}:
            g = (h == t[0]) & (v == t[1]); py, px = ((V[g] - t[1]) * 2400).astype(int), ((H[g] - t[0]) * 2400).astype(int); r0, c0 = py.min(), px.min(); w = px.max() - c0 + 1
            P.setdefault(t, []).append((int(a['area']), (int(c0), int(r0), int(w), int(py.max() - r0 + 1)), cell[g], (py - r0) * w + px - c0))
    return P
def read(url, wins):
    for i in range(6):
        try:
            with rasterio.open(url + '?' + sign(BOX)) as d: assert d.shape == (2400, 2400); return [d.read(1, window=Window(*w)).ravel() for w in wins]
        except rasterio.errors.RasterioError:
            if i == 5: return None
            time.sleep(1.5 ** i)
def month(m, P):
    fn = f'{WORK}/exam_{m:02d}.npz'
    if os.path.exists(fn): return
    n = N * N; S = np.zeros((40, 4, n)); W = np.zeros((40, n)); SN = np.zeros((40, n)); D = np.zeros((40, n), np.uint8); lost = []; t0 = time.time()
    for y in YEARS:
        for d in DAYS:
            day = f'{y}-{m:02d}-{d:02d}'; best = {}
            for f in items(day):
                p = f['properties']; k = (int(p['modis:horizontal-tile']), int(p['modis:vertical-tile']))
                if p['datetime'][:10] == day and k in P and all(x in f['assets'] for x in KEYS) and (k not in best or f['id'] > best[k]['id']): best[k] = f
            jobs = [(k, x) for k in best for x in KEYS]
            with ThreadPoolExecutor(32) as ex: A = dict(zip(jobs, ex.map(lambda j: read(best[j[0]]['assets'][j[1]]['href'], [w[1] for w in P[j[0]]]), jobs)))
            for k in best:
                a = [A[k, x] for x in KEYS]
                if any(v is None for v in a): lost.append((day, k)); continue
                for i, (area, _, c, q) in enumerate(P[k]):
                    b = np.stack([a[j][i] for j in range(4)]).astype(np.float32); b[b == 32767] = np.nan; b /= 10000; f = a[4][i]
                    ok = np.isfinite(b).all(0) & (f != 255) & (b >= 0).all(0) & (b < 1.2).all(0); w = np.where(f == 0, 1, .4) * ok; snow = ok & ((b[1] - b[3]) > .4 * (b[1] + b[3])) & (b[1] > .1)
                    g = ok[q]; cc, qq = c[g], q[g]; ww = w[qq]
                    for j in range(4): S[area, j] += np.bincount(cc, ww * b[j][qq], n)
                    W[area] += np.bincount(cc, ww, n); SN[area] += np.bincount(cc, ww * snow[qq], n); D[area] += np.bincount(cc, minlength=n) > 0
    np.savez(fn + '.tmp.npz', s=S, w=W, snow=SN, days=D, lost=np.array([str(x) for x in lost])); os.replace(fn + '.tmp.npz', fn); log('month', m, 'cells with data', round(float((W > 0).mean()), 3), 'reads lost', len(lost), round(time.time() - t0), 's')
def pack_all():
    from build_target import M, pack, save
    A = list(csv.DictReader(open(WORK + '/areas.csv'))); rgb = np.full((40, 4, N, N, 3), 65535, np.uint16); snow = np.full((40, 4, N, N), 255, np.uint8); days = np.zeros((40, 4, N, N), np.uint8)
    for i, m in enumerate(MONTHS):
        z = np.load(f'{WORK}/exam_{m:02d}.npz'); ok = z['w'] > 0; b = np.moveaxis(z['s'][:, :3] / np.maximum(z['w'], 1e-9)[:, None], 1, -1) @ M.T
        rgb[:, i] = np.where(ok[..., None], pack(b), 65535).reshape(40, N, N, 3); snow[:, i] = np.where(ok, np.round(z['snow'] / np.maximum(z['w'], 1e-9) * 100), 255).reshape(40, N, N); days[:, i] = z['days'].reshape(40, N, N); print(m, 'lost', len(z['lost']))
    col = lambda k, t: np.array([a[k] for a in A], t); os.makedirs(ROOT + '/cover_fine/v1', exist_ok=True); f = ROOT + '/cover_fine/v1/examiner.npz'
    save(f, rgb=rgb, snow=snow, days=days, months=np.array(MONTHS), scale=np.array(5000), north=col('north', float), west=col('west', float), climate=col('climate', 'U3'), group=col('group', 'U14'), continent=col('continent', 'U14'), cover=col('cover', 'U60'))
    print(rgb.shape, os.path.getsize(f) / 1e6, 'MB')
if __name__ == '__main__':
    os.makedirs(WORK, exist_ok=True)
    if sys.argv[3:] == ['areas']: areas()
    elif sys.argv[3:] == ['pack']: pack_all()
    else:
        P = plan(); log(len(P), 'MODIS tiles'); [month(m, P) for m in [int(x) for x in sys.argv[3:]] or MONTHS]
