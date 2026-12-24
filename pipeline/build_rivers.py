#!/usr/bin/env python3
"""Rivers with their true width and a surface that never rises downstream, put into the packs in place of the old ones.

    python3 pipeline/build_rivers.py GRWL.npz ATLAS.npz WORK docs/features/water.yaml web/assets

GRWL.npz   centre lines and widths measured on Landsat pictures (Allen & Pavelsky 2018, CC BY 4.0), one point in 4, widths as a running median over 2 km (rivers_raw.py grwl)
ATLAS.npz  RiverATLAS v1.0 reaches with 3 m3/s or more: the way the water runs, and mean flow (Linke et al. 2019, CC BY 4.0) (rivers_raw.py atlas)
WORK       the folder of build_land.py: seen.npy holds the heights as the app will read them

Where GRWL has nothing, the line comes from RiverATLAS and the width is an estimate from the flow, 7.2 * sqrt(Q).
"""
import sys, struct, yaml
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.spatial import cKDTree
import land
from land import DRY, TX, TY
FH, FW = 43200, 86400; WMIN, QMIN, QFLOW, QNE = 150, 60, 100, 25                                      # which rivers are kept: this wide, or this much flow (more where the width is not measured); less flow if the old map had the river
KM = 111.32; UNIT = 1 << 17                                                              # one step of a stored point is 1 / 2^17 tile: 6 m
def log(*a): print(*a, flush=True)
def xyz(lon, lat): a, b = np.radians(lat), np.radians(lon); return np.stack([np.cos(a) * np.cos(b), np.cos(a) * np.sin(b), np.sin(a)], -1) * 6371.0
def runs(k): c = np.r_[0, np.nonzero(np.diff(k))[0] + 1, len(k)]; return c[:-1], c[1:]
def steps(lon, lat): return np.hypot(((np.diff(lon) + 180) % 360 - 180) * np.cos(np.radians(lat[1:])), np.diff(lat)) * KM   # km

def dense(A, most=.35):
    """RiverATLAS with a point every 350 m: reach, place, distance to the end of the river"""
    n = A['cnt']; r = np.repeat(np.arange(len(n)), n); lon, lat = A['pts'].T; d = np.r_[steps(lon, lat), 0]; last = np.r_[r[1:] != r[:-1], True]; d[last] = 0; k = np.maximum(1, np.ceil(d / most)).astype(int); k[last] = 1
    i = np.repeat(np.arange(len(r)), k); f = (np.arange(len(i)) - np.repeat(np.r_[0, np.cumsum(k)[:-1]], k)) / k[i]; j = np.minimum(i + 1, len(r) - 1); s = np.cumsum(d) - d; e = np.zeros(len(n)); np.maximum.at(e, r, s)
    return r[i], lon[i] + (lon[j] - lon[i]) * f, lat[i] + (lat[j] - lat[i]) * f, A['dn'][r[i]] + e[r[i]] - (s[i] + d[i] * f)
def downhill(v, w=None):
    """closest series that never rises (pool adjacent violators)"""
    m, c = [], []
    for x in v:
        m.append(x); c.append(1)
        while len(m) > 1 and m[-2] < m[-1]: a = m.pop(); b = c.pop(); m[-1] = (m[-1] * c[-1] + a * b) / (c[-1] + b); c[-1] += b
    return np.repeat(m, c)
def thin(x, y, w, z):
    """fewest points that keep the line within 0.4 of the width (70 m at least), the width within an eighth and the height within 5 m"""
    tol = np.clip(.4 * w, 70, 500); keep = np.zeros(len(x), bool); keep[[0, -1]] = True; s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]; lw = np.log(np.maximum(w, 1)); st = [(0, len(x) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        i = np.arange(a + 1, b); dx, dy = x[b] - x[a], y[b] - y[a]; L = dx * dx + dy * dy or 1e-9; t = np.clip(((x[i] - x[a]) * dx + (y[i] - y[a]) * dy) / L, 0, 1); u = (s[i] - s[a]) / (s[b] - s[a] or 1)
        e = np.maximum(np.hypot(x[i] - x[a] - t * dx, y[i] - y[a] - t * dy) / tol[i], np.maximum(np.abs(lw[i] - lw[a] - u * (lw[b] - lw[a])) / .12, np.abs(z[i] - z[a] - u * (z[b] - z[a])) / (5 + .05 * abs(z[a] - z[b])))); k = e.argmax()
        if e[k] > 1: k += a + 1; keep[k] = True; st += [(a, k), (k, b)]
    return np.nonzero(keep)[0]
def _thin(a): return [thin(*q) for q in a]

def main(grwl, atlas, work, table, assets):
    seen = np.load(work + '/seen.npy', mmap_mode='r'); LV = np.load(work + '/L.npy', mmap_mode='r'); T = land.read_packs(assets); fine = {k for k in T if T[k]['fine']}
    g = np.load(grwl); G = {k: g[k] for k in ('lon', 'lat', 'w', 'seg', 'lake')}; A = np.load(atlas); A = {k: A[k] for k in A.files}; A['cnt'] = A['cnt'].astype(int); m = A['q'] >= 12; A['pts'] = A['pts'][np.repeat(m, A['cnt'])]; A = {k: v if k == 'pts' else v[m] for k, v in A.items()}; ro, alon, alat, adn = dense(A); aq = A['q'][ro]; log('atlas points', len(ro))
    # ---- which GRWL segments, which way they run
    a, b = runs(G['seg']); gx = xyz(G['lon'], G['lat']); tree = cKDTree(xyz(alon, alat)); d, i = tree.query(gx, k=12, distance_upper_bound=1.3, workers=-1); ok = i < len(ro); i[~ok] = 0; q = np.where(ok, aq[i], -1); best = q.argmax(1); row = np.arange(len(best))
    gq = q[row, best]; gdn = np.where(gq > 0, adn[i[row, best]], np.nan)
    ne = []                                                                              # the old rivers, for the choice of smaller ones
    for (tx, ty), t in T.items():
        for w, p in land.lines(t['rest']):
            if not w & 0xE000: ne.append(np.stack([(p[:, 0] / 21845. - 1 + tx) * 7.5 - 180, 90 - (p[:, 1] / 21845. - 1 + ty) * 7.5], 1))
    if ne: ne = np.concatenate(ne); np.save(work + '/old_rivers.npy', ne)
    else: ne = np.load(work + '/old_rivers.npy')
    old = cKDTree(xyz(*ne.T)); sel = []
    for s, e in zip(a, b):
        w = np.median(G['w'][s:e]); Q = np.median(gq[s:e]); sel.append(e - s > 5 and w > 0 and (w >= WMIN or Q >= QMIN or (Q >= QNE and (old.query(gx[s:e:8], distance_upper_bound=3)[0] < 3).mean() > .6)))
    sel = np.array(sel); pick = np.repeat(sel, b - a); log('GRWL segments', sel.sum(), 'of', len(sel))
    # ---- RiverATLAS reaches GRWL does not show
    gt = cKDTree(gx[pick]); gi = np.nonzero(pick)[0]; dist, _ = gt.query(xyz(alon, alat), distance_upper_bound=4, workers=-1); hit = dist < np.where(np.isfinite(dist), 1.1, 0); s, e = runs(ro); share = np.add.reduceat(hit, s) / (e - s)
    near = np.add.reduceat(old.query(xyz(alon, alat), distance_upper_bound=2.5, workers=-1)[0] < 2.5, s) / (e - s); use = (share < .55) & ((A['q'] >= QFLOW) | ((A['q'] >= QNE) & (near > .6))); log('RiverATLAS reaches', use.sum())
    idx = {int(v): k for k, v in enumerate(A['id'])}; nx = np.array([idx.get(int(v), -1) for v in A['nx']]); feed = {}
    for k in np.nonzero(use)[0]:
        if nx[k] >= 0 and use[nx[k]] and (nx[k] not in feed or A['q'][feed[nx[k]]] < A['q'][k]): feed[nx[k]] = k   # the larger arm goes on, the others end there
    main_ = set(feed.values()); L = []                                                    # lines: lon, lat, width, distance to the end, flow, km to join on
    for k in np.nonzero(use)[0]:
        if k in feed: continue                                                            # not the top of a line
        r = [k]
        while r[-1] in main_ and feed.get(nx[r[-1]]) == r[-1]: r.append(nx[r[-1]])
        p = np.concatenate([np.arange(s[v], e[v]) for v in r]); lo, la, w = alon[p], alat[p], 7.2 * np.sqrt(aq[p]); n = nx[r[-1]]
        if n >= 0 and use[n]: lo, la, w = np.r_[lo, alon[s[n]]], np.r_[la, alat[s[n]]], np.r_[w, w[-1]]
        x = xyz(lo[[0, -1]], la[[0, -1]]); dd, ii = gt.query(x, distance_upper_bound=2.5)
        if dd[1] < 2.5: j = gi[ii[1]]; lo, la, w = np.r_[lo, G['lon'][j]], np.r_[la, G['lat'][j]], np.r_[w, w[-1]]
        if dd[0] < 2.5 and A['q'][k] > 30: j = gi[ii[0]]; lo, la, w = np.r_[G['lon'][j], lo], np.r_[G['lat'][j], la], np.r_[w[0], w]
        if steps(lo, la).sum() < 3: continue
        L.append([lo, la, w, A['dn'][r[-1]], A['q'][r[-1]], False])
    flow = len(L)
    for v in np.nonzero(sel)[0]:
        c = slice(a[v], b[v]); L.append([G['lon'][c], G['lat'][c], G['w'][c].astype(float), gdn[c], float(np.median(gq[c])), True])
    # ---- heights: the lowest ground within 460 m of the line, then never up on the way down
    for k, l in enumerate(L):
        lo, la = l[0], l[1]; y = np.clip(((90 - la) * 240).astype(int), 1, FH - 2); x = ((lo + 180) * 240).astype(int) % FW; h = np.min([seen[y + j, (x + i) % FW] for j in (-1, 0, 1) for i in (-1, 0, 1)], 0) / 2.
        lv = LV[y // 8, x // 8].astype(float); wet = (seen[y, x] / 2. < lv - .4) & (lv != DRY); h = np.where(wet, lv, h); h = np.where((lv == 0) & (h < 0), 0, h); near_ = (lv != 0) & (lv != DRY); h = np.where(near_ & (np.abs(h - lv) < 8), np.maximum(h, lv), h); l += [h, wet]
        if l[5]:                                                                          # which way? by the distance to the river's end, else by the ground
            dn = l[3]; m = np.isfinite(dn); km = steps(lo, la).sum(); t = np.arange(len(dn)); up = 0
            if m.sum() > 4: sl = np.polyfit(t[m], dn[m], 1)[0] * len(dn); up = sl if abs(sl) > .25 * km else 0
            if not up: n = max(1, len(h) // 4); up = np.median(h[-n:]) - np.median(h[:n])
            if up > 0: l[0], l[1], l[2], l[6], l[7] = [q[::-1] for q in (lo, la, l[2], h, wet)]; dn = dn[::-1]
            l[3] = np.nanmin(dn) if m.any() else 1e9
    order = sorted(range(len(L)), key=lambda k: L[k][3]); ends = np.array([xyz(l[0][-1], l[1][-1]) for l in L]); P = np.concatenate([xyz(l[0], l[1]) for l in L]); own = np.repeat(np.arange(len(L)), [len(l[0]) for l in L]); first = np.r_[0, np.cumsum([len(l[0]) for l in L])]; pt = cKDTree(P)
    Z = np.full(len(P), np.nan); links = pt.query_ball_point(ends, .4, workers=-1); up_ = []
    for k in order:                                                                       # from the sea upwards
        z = downhill(L[k][6].tolist()); w = L[k][7]; f = -1e9
        for j in links[k]:
            if own[j] != k and Z[j] == Z[j]: f = max(f, Z[j])
        if f > z[-1]: up_.append(f - z[-1]); z = np.maximum(z, f)
        z = np.maximum(z, np.maximum.accumulate(np.where(w, L[k][6], -1e9)[::-1])[::-1]); Z[first[k]:first[k + 1]] = np.minimum.accumulate(z)
    log('lines', len(L), 'of them from flow', flow, 'raised to meet the river below', len(up_), 'by', np.percentile(up_, [50, 90, 99]).round(1)); G_ = np.concatenate([l[6] for l in L]); D_ = Z - G_; log('surface above the lowest ground, m: 5, 50, 95, 99 %', np.percentile(D_, [5, 50, 95, 99]).round(1))
    # ---- widths: no jump faster than a tenth of the way; the towns of the table come last, and only where the measured width is out of range
    for k, l in enumerate(L):
        d = steps(l[0], l[1]) * 100; w = np.clip(l[2], 15, 20000)
        for i in range(1, len(w)): w[i] = min(w[i], w[i - 1] + d[i - 1])
        for i in range(len(w) - 2, -1, -1): w[i] = min(w[i], w[i + 1] + d[i])
        l[2] = w
    W = np.concatenate([l[2] for l in L]); report = []
    for name, c in yaml.safe_load(open(table))['tables']['city_river'].items():
        q = xyz(c['at'][1], c['at'][0]); r = pt.query_ball_point(q, 4)
        if not r: report.append((name, None, c['width_m'], 'no river within 4 km')); continue
        r = np.array(r); r = r[own[r] == own[r[np.argmax(W[r])]]]; j = r[np.argmin(np.linalg.norm(P[r] - q, axis=1))]; m = float(np.median(W[r])); lo, hi = c['width_m']; ok = lo * .8 <= m <= hi * 1.25; report.append((name, round(m), c['width_m'], 'measured' if L[own[j]][5] else 'from flow', 'ok' if ok else 'OUT'))
        if not ok and not L[own[j]][5]: # only an estimate from the flow gives way
            near_ = np.array([i for i in pt.query_ball_point(q, 12) if own[i] == own[j]]); f = np.clip(1.5 - np.linalg.norm(P[near_] - q, axis=1) / 8, 0, 1); W[near_] = W[near_] * (1 - f) + c['typical_m'] * f; report[-1] += ('set to the table',)
    for r in report: log('  ', *r)
    # ---- only the dry stretches, thinned out, cut into tiles. Rounded so that they pack well: widths to 2 %, heights to half a metre, wide rivers to 24 m sideways (narrow ones to 6)
    J = []
    for k, l in enumerate(L):
        c = slice(first[k], first[k + 1]); dry = ~l[7]; dry = dry | np.r_[dry[1:], False] | np.r_[False, dry[:-1]]; i, j = runs(dry); lon = np.unwrap(l[0], period=360); x = (lon - lon[0]) * np.cos(np.radians(l[1].mean())) * KM * 1000; y = l[1] * KM * 1000
        for s_, e_ in zip(i, j):
            if dry[s_] and e_ - s_ > 1: J.append((lon[s_:e_], l[1][s_:e_], W[c][s_:e_], Z[c][s_:e_], x[s_:e_], y[s_:e_]))
    n = 400; part = [J[i::n] for i in range(n)]
    with ProcessPoolExecutor(4) as e: keep = list(e.map(_thin, [[(j[4], j[5], j[2], j[3]) for j in p] for p in part]))
    out = {k: [] for k in fine}; pts = 0
    for p, ks in zip(part, keep):
        for (lon, lat, w, z, _, _), i in zip(p, ks):
            x = (lon[i] + 180) / 7.5; y = (90 - lat[i]) / 7.5; w = np.minimum(np.rint(np.exp(np.rint(np.log(w[i]) / .04) * .04)), 65535).astype(int); z = np.rint(z[i] * 2).astype(int) * 2; g_ = np.where(w >= 120, 4, 1); pts += len(i); m = (w * 1.8 + 900) / (KM * 7500); mx = m / np.maximum(.1, np.cos(np.radians(lat[i])))
            for ty in range(int((y - m).min()), int((y + m).max()) + 1):
                for tx in range(int(np.floor((x - mx).min())), int(np.floor((x + mx).max())) + 1):
                    if (tx % TX, ty) not in out: continue
                    u, v = x - tx, y - ty; a_ = np.minimum(u[:-1], u[1:]) < 1 + np.maximum(mx[:-1], mx[1:]); in_ = a_ & (np.maximum(u[:-1], u[1:]) > -np.maximum(mx[:-1], mx[1:])) & (np.minimum(v[:-1], v[1:]) < 1 + np.maximum(m[:-1], m[1:])) & (np.maximum(v[:-1], v[1:]) > -np.maximum(m[:-1], m[1:]))
                    if not in_.any(): continue
                    s_, e_ = runs(in_)
                    for s1, e1 in zip(s_, e_):
                        if in_[s1]: c = slice(s1, e1 + 1); out[tx % TX, ty].append((np.rint(u[c] * UNIT / g_[c]).astype(int) * g_[c], np.rint(v[c] * UNIT / g_[c]).astype(int) * g_[c], w[c], z[c]))
    for k, r in out.items(): kg, lv, urban, _ = land.parts(T[k]['rest']); T[k]['rest'] = land.join(kg, lv, urban, land.rivers(r) + land.raw(T[k]['rest'], roads=True))
    land.write_packs(assets, T); log('points', pts, 'stored', sum(len(land.rivers(r)) for r in out.values()) / 1e6, 'MB before gzip')
if __name__ == '__main__': main(*sys.argv[1:])
