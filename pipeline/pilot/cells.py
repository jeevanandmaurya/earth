"""PILOT. Which cells to measure: four regions, 48 random cells of the world (chance in proportion to km of road, so the plain mean of bytes per km is the world's), and 10 others to train the starting chances."""
import numpy as np, json, graph as g, gzip, os
Z = np.load(g.WORK + '/work/len_all.npz'); b, L, c, link = Z['b'], Z['L'], Z['cl'], Z['link']; S = g.SIZE; x = ((b[:, 0] + b[:, 2]) / 2 + 180) // S; y = ((b[:, 1] + b[:, 3]) / 2 + 90) // S; k = (y * 192 + x).astype(int); K = np.array([np.bincount(k[(c == i) & ~link], L[(c == i) & ~link], 192 * 96) for i in range(5)]); np.save(g.WORK + '/work/cellkm.npy', K)
w = K[:4].sum(0); box = lambda i: [i % 192 * S - 180, i // 192 * S - 90, i % 192 * S - 180 + S, i // 192 * S - 90 + S]; rng = np.random.default_rng(2026)
def draw(n):          # systematic sample along the cells: no cell is favoured, all latitudes are met
    C = np.cumsum(w); return sorted(set(np.searchsorted(C, (np.arange(n) + rng.random()) * C[-1] / n).tolist()))
world = draw(48); train = [i for i in draw(12) if i not in world][:10]; R = lambda a, b_, c_, d: [[a + i * S, b_ + j * S, a + i * S + S, b_ + j * S + S] for j in range(round((d - b_) / S)) for i in range(round((c_ - a) / S))]
out = dict(world=[box(i) for i in world], train=[box(i) for i in train], uttar_pradesh=R(76.875, 24.375, 84.375, 30.), netherlands=R(3.75, 50.625, 7.5, 54.375), switzerland=R(5.625, 45., 11.25, 48.75), namibia=R(11.25, -28.125, 20.625, -16.875))
print('cells with road:', int((w > 0).sum()), 'km', int(w.sum()), 'largest cell', int(w.max()), 'world sample km', int(w[world].sum()))
for n, v in out.items(): json.dump(v, open(f'{g.WORK}/work/{n}.json', 'w')); print(n, len(v), int(sum(w[int((q[1] + 90) / S) * 192 + int((q[0] + 180) / S)] for q in v)), 'km')
