#!/usr/bin/env python3
"""Put named summits, with their surveyed place and height, into the fine height level of the packs, in place. A 460 m mean cuts every top off.

    python3 pipeline/build_tops.py allCountries.txt GMTED.npy web/assets

allCountries.txt  GeoNames (CC BY 4.0). A summit is used when it has names in several languages, a height, and GMTED shows a top there that fits:
                  this throws out wrong heights and wrong places. Summits of index.json (Natural Earth) are used on the same terms.
"""
import sys, json, struct
import numpy as np
import land
TOP = 1440; W = 86400; EDIFICE = ((9000, .12), None, None, (700, .7))                     # reach and crater of data/geosphere/landforms/20_fire.yaml; shields and calderas are wide enough for the map
def seat(G, lat, lon, h, fame=0):
    """the cell of the top near a place, and what the summit should be there; None if they do not fit"""
    y, x = int((84 - lat) * 240), int((lon + 180) * 240); rx = int(np.ceil(1 / (.463 * np.cos(np.radians(lat))))); w = G[y - 3:y + 4, x - rx - 1:x + rx + 2].astype(float)
    if w.shape != (7, 2 * rx + 3): return None
    c = w[1:-1, 1:-1]; j, i = np.unravel_index(c.argmax(), c.shape); t = c[j, i]; ring = (w[j:j + 3, i:i + 3].sum() - t) / 8; est = t + .55 * (t - ring)
    much, off = (900, (t - ring) + 100) if fame >= 20 else (450, .6 * (t - ring) + 40)                     # a famous spire (Fitz Roy) may lose more to the grid than a hill nobody checked
    if not -60 < h - t < much or abs(h - est) > max(60, off): return None
    la, lo = 84 - (y - 2 + j + .5) / 240, (x - rx + i + .5) / 240 - 180; far = np.hypot((la - lat) * 111.3, (lo - lon) * 111.3 * np.cos(np.radians(lat))); return (lat, lon) if far < .5 else (la, lo)
def main(names, gmted, assets):
    G = np.load(gmted, mmap_mode='r'); P = [(99, p[3], p[1], p[2], p[0]) for p in json.load(open(assets + '/../../data/index.json'))['peaks']]
    for l in open(names, encoding='utf8'):
        f = l.split('\t')
        if f[6] == 'T' and f[7] in ('PK', 'MT', 'VLC') and f[15] and int(f[15]) >= 150: P.append((f[3].count(',') + 1 if f[3] else 0, int(f[15]), float(f[4]), float(f[5]), f[1]))
    P = [p for p in P if p[0] >= 8 and -55.9 < p[2] < 83.9]; P.sort(key=lambda p: (-p[0], -p[1])); near = {}; S = []; bad = 0
    for fame, h, lat, lon, name in P:
        q = seat(G, lat, lon, h, fame if fame < 99 else 0)
        if not q: bad += 1; continue
        a, b = int(q[0] * 50 + 9000), int(q[1] * 50 + 9000)                                                   # one summit per 1.2 km
        if any(np.hypot((q[0] - r[0]) * 111.3, (q[1] - r[1]) * 111.3 * np.cos(np.radians(lat))) < 1.2 for i in (-1, 0, 1) for k in (-2, -1, 0, 1, 2) for r in near.get((a + i, b + k), ())): continue
        near.setdefault((a, b), []).append(q); S.append([h, *q, 0, name])
    n = land.BW * land.BH; raw = land.Base(assets).raw; o = 6 * n + 12 * 64800 + 3 * n; nv, _ = struct.unpack_from('<II', raw, o); V = np.frombuffer(raw, '<f4', nv * 4, o + 8).reshape(-1, 4)
    for lat, lon, h, kind in V:                                                                                # a cone with a summit in the list gets its crater, as wide as before but no wider than the map would miss
        if not EDIFICE[int(kind)] or not S: continue
        d = [np.hypot((s[1] - lat) * 111.3, (s[2] - lon) * 111.3 * np.cos(np.radians(lat))) for s in S]; i = int(np.argmin(d)); reach, crater = EDIFICE[int(kind)]
        if d[i] < 2: a = np.arange(6) * np.pi / 3; k = .7 * reach / 111320; foot = np.mean([G[int((84 - lat - k * np.sin(t)) * 240) % 33600, int((lon + 180 + k * np.cos(t) / np.cos(np.radians(lat))) * 240) % W] for t in a]); S[i][3] = int(np.clip(crater * (h - foot) * .9, 0, 300))
    T = land.read_packs(assets); N = land.T * land.K; put = {k: [] for k in T if T[k]['fine']}
    for h, lat, lon, crater, _ in S:                                                                           # near an edge it belongs to both tiles
        x, y = (lon + 180) * 240, (90 - lat) * 240; r = 4 / np.cos(np.radians(lat))
        for k in {(int((x + dx) // N) % 48, int((y + dy) // N)) for dx in (-r, 0, r) for dy in (-4, 0, 4)}:
            if k in put: put[k].append(struct.pack('<hhhH', round(((x - k[0] * N + W / 2) % W - W / 2) * 8), round((y - k[1] * N) * 8), h, crater))
    for k, s in put.items(): f = T[k]['fine']; old, = struct.unpack_from('<H', f, 2); T[k]['fine'] = f[:2] + struct.pack('<H', len(s)) + b''.join(s) + f[4 + 8 * old:]
    land.write_packs(assets, T); print(len(P), 'candidates', bad, 'do not fit', len(S), 'summits,', sum(s[3] > 0 for s in S), 'with a crater'); return S
if __name__ == '__main__': S = main(*sys.argv[1:4]); len(sys.argv) > 4 and json.dump(S, open(sys.argv[4], 'w'), ensure_ascii=False)
