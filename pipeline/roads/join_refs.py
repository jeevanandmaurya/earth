"""Step 3c: the road number of every row of the index (work/ix/r.npy into names.npy), from raw OpenStreetMap by way id; a way without a number there has none here. MAP_WORK=folder python join_refs.py"""
import os, numpy as np
os.chdir(os.environ['MAP_WORK']); Z = np.load('raw/refs.npz'); I = Z['id']; names, u = np.unique(Z['ref'], return_inverse=True)
if names[0] != '': names = np.concatenate([[''], names]); u = u + 1
f = np.load('work/ix/f.npy', mmap_mode='r'); k = np.load('work/ix/k.npy', mmap_mode='r'); out = np.zeros(len(f), np.uint32); none = 0; f = np.asarray(f)
o = np.argsort(f, kind='stable'); c = np.searchsorted(f[o], np.arange(129))
for i in range(128):
    m = o[c[i]:c[i + 1]]
    if not len(m): continue
    w = np.load(f'raw/ids/{i:03}.npy')[np.asarray(k[np.sort(m)])]; m = np.sort(m); p = np.clip(np.searchsorted(I, w), 0, len(I) - 1); hit = I[p] == w; none += int((w == 0).sum()); out[m[hit]] = u[p[hit]]
np.save('work/ix/r.npy', out); np.save('work/ix/names.npy', names); cl = np.load('work/ix/cl.npy', mmap_mode='r'); print('rows', len(out), 'without way id', none, 'names', len(names), 'numbered share by class', [round(float((out[cl == q] > 0).mean()), 3) for q in range(4)])
