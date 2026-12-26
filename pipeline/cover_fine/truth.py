#!/usr/bin/env python3
"""Step 5: does the sharp map bring back detail that is really there? The colour that each version of the shares predicts, against the examiner.

    python3 pipeline/cover_fine/truth.py WORK DEFINITIONS STEP...     # 1 min -> cover_fine/v1/truth.json

For every examiner area without snow: the mean colour of the classes mixed with (a) the 0.1 degree shares, (b) the packed shares, (c) the exact
shares, against the true colour of April, July and October. Only the detail inside 0.1 degree cells is looked at (value minus the mean of its cell),
because the general colour of a place is the business of the generator. Nothing is fitted.
"""
import sys, os, json
import numpy as np
from codec import *
from tiles import cell
def detail(a, ok):
    """a: 90 x 90, minus the mean of its 6 x 6 block"""
    b = np.where(ok, a, 0).reshape(15, 6, 15, 6).sum((1, 3)); n = ok.reshape(15, 6, 15, 6).sum((1, 3)); return a - (b / np.maximum(n, 1)).repeat(6, 0).repeat(6, 1), (n >= 18).repeat(6, 0).repeat(6, 1) & ok
if __name__ == '__main__':
    W, DEF, steps = sys.argv[1], sys.argv[2], [int(x) for x in sys.argv[3:]]; C = class_colours(DEF); z = np.load(ROOT + '/cover_fine/v1/examiner.npz'); cache = {}
    def tile(tx, ty, st):
        k = tx, ty, st
        if k not in cache:
            X = np.load(f'{W}/tiles/{tx}_{ty}.npy')
            if st: X = encode(X, round(st * np.cos(np.radians(86.25 - 7.5 * ty)) ** -.5), .25, init=np.fromfile(f'{W}/start_{st}.bin', np.uint8).astype(np.uint16) << 8)[1]
            cache[k] = X[1:451, 1:451] / ONE
        return cache[k]
    def window(i, st):
        r0, c0 = round((90 - z['north'][i]) * 60), round((z['west'][i] + 180) * 60); out = np.zeros((90, 90, K))
        for ty in {r0 // 450, (r0 + 89) // 450}:
            for tx in {c0 // 450, (c0 + 89) // 450}:
                a, b = max(r0, ty * 450), min(r0 + 90, ty * 450 + 450); c, d = max(c0, tx * 450), min(c0 + 90, tx * 450 + 450); out[a - r0:b - r0, c - c0:d - c0] = tile(tx, ty, st)[a - ty * 450:b - ty * 450, c - tx * 450:d - tx * 450]
        return out
    ver = {'exact': 0, **{f'packed, step {s}': s for s in steps}}; D = {k: [] for k in ver}; truth = []; per = []
    for i in range(40):
        s = {k: window(i, v) for k, v in ver.items()}; dry = s['exact'][..., WATER] < .02; cs = np.cos(np.radians(z['north'][i] - .75)) ** .5
        for j, m in enumerate(z['months']):
            if m == 1: continue
            t = z['rgb'][i, j].astype(float); ok = (z['rgb'][i, j] != 65535).all(-1) & (z['snow'][i, j] < 5) & dry
            if ok.sum() < 1500: continue
            T = lab(t / 5000); g = [detail(T[..., c], ok) for c in range(3)]; ok2 = g[0][1]; truth.append(np.stack([x[0][ok2] for x in g], -1) * cs); row = dict(area=i, month=int(m))
            for k in ver: p = mix(s[k], C); q = np.stack([detail(p[..., c], ok)[0][ok2] for c in range(3)], -1); D[k].append(q * cs); row[k] = round(float(np.corrcoef(q[:, 0], truth[-1][:, 0])[0, 1]) if q[:, 0].std() > .05 else 0, 3)
            per.append(row)
    t = np.concatenate(truth); res = {'areas_and_months': len(per), 'cells': len(t), 'spread_of_true_detail_Lab': round(float(np.sqrt((t ** 2).sum(-1).mean())), 3)}
    for k in ver: d = np.concatenate(D[k]); a = float((d * t).sum() / (d * d).sum()); res[k] = {'correlation_of_brightness_detail': round(float((d[:, 0] * t[:, 0]).sum() / np.sqrt((d[:, 0] ** 2).sum() * (t[:, 0] ** 2).sum())), 4), 'share_of_true_detail_explained': round(1 - float(((d * a - t) ** 2).sum() / (t ** 2).sum()), 4), 'left_over_Lab': round(float(np.sqrt(((d - t) ** 2).sum(-1).mean())), 3), 'median_correlation_over_areas': round(float(np.median([p[k] for p in per])), 3)}; print(k, res[k])
    print({k: res[k] for k in list(res)[:3]}); res['per_area'] = per; json.dump(res, open(ROOT + '/cover_fine/v1/truth.json', 'w'), indent=1)
