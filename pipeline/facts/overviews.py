#!/usr/bin/env python3
"""How wrong the shares get when they are counted on the overviews of WorldCover instead of the 10 m pixels.

    python3 pipeline/facts/overviews.py COVER_WORK_DIR      (after cover.py; ten map tiles, overviews of 40 m, 80 m and 160 m)
"""
import sys, numpy as np, rasterio
from concurrent.futures import ThreadPoolExecutor
CODES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100]; TILES = 'N30E072 N48E009 S06W063 N12W003 N39W090 N63E126 S24E027 N27E111 N51W111 S27E132'.split()
def one(a):
    t, l = a; n = 36000 >> l + 1
    with rasterio.open(f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif', OVERVIEW_LEVEL=l) as d: p = d.read(1)
    s = n // 30; return np.stack([(p[:s * 30, :s * 30] == c).reshape(30, s, 30, s).mean((1, 3)) for c in CODES], -1)
if __name__ == '__main__':
    true = {t: np.load(f'{sys.argv[1]}/{t}.npy')[..., :11] / 1440000 for t in TILES}
    for l, name in ((1, '40 m'), (2, '80 m'), (3, '160 m')):
        with ThreadPoolExecutor(5) as e: got = np.concatenate([x.reshape(-1, 11) for x in e.map(one, [(t, l) for t in TILES])])
        tr = np.concatenate([true[t].reshape(-1, 11) for t in TILES]); d = np.abs(got - tr).sum(1) / 2
        print(f'{name}: share of a cell given to a wrong class: mean {d.mean():.1%}, worst tenth above {np.quantile(d, .9):.1%}, largest {d.max():.1%}; mean trees {got[:, 0].mean():.1%} (true {tr[:, 0].mean():.1%}), grass {got[:, 2].mean():.1%} (true {tr[:, 2].mean():.1%}), built {got[:, 4].mean():.2%} (true {tr[:, 4].mean():.2%})', flush=True)
