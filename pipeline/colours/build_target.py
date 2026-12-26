#!/usr/bin/env python3
"""Step 6: the target maps and their comparison with the app's Blue Marble pictures.

    python3 pipeline/colours/build_target.py        # 1 min, writes colours/v1/target_MM.npz, blue_marble_check.json

target_MM.npz: rgb uint16 1800 x 3600 x 3, linear sRGB surface reflectance x SCALE, 65535 = no data
(sea, polar night, always cloudy); values are rounded to 1 % of themselves, finer means nothing and would double the files; snow uint8, share of readings with snow in per cent,
255 = no data. Same grid as base.bin: row 0 northernmost, column 0 westernmost. The files are ordinary npz (LZMA inside, numpy opens them as usual).
"""
from common import *
import json, zipfile, io
from PIL import Image
SCALE = 5000; Image.MAX_IMAGE_PIXELS = None
M = np.array(json.load(open(os.path.join(OUT, 'bands_to_srgb.json')))['modis']['matrix'])
def save(fn, **a):
    with zipfile.ZipFile(fn, 'w', zipfile.ZIP_LZMA) as z:
        for k, v in a.items():
            b = io.BytesIO(); np.lib.format.write_array(b, v, allow_pickle=False); i = zipfile.ZipInfo(k + '.npy', (2026, 1, 1, 0, 0, 0)); i.compress_type = zipfile.ZIP_LZMA; z.writestr(i, b.getvalue())
def target(m):
    f = os.path.join(WORK, f'modis_{m:02d}.npz')
    if not os.path.exists(f): return None
    d = np.load(f); rgb = np.stack([d['blue'], d['green'], d['red']], -1) @ M.T.astype(np.float32); return rgb, d['snow'], d['weight']
def pack(rgb):
    q = np.clip(np.round(rgb * SCALE), 0, 65534).astype(int); s = 1 << np.clip(np.floor(np.log2(np.maximum(q, 1) / 48)), 0, None).astype(int); return (q + s // 2) // s * s
def srgb_to_linear(v): v = v / 255.; return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
L = np.array([.2126, .7152, .0722])
if __name__ == '__main__':
    KI = climate_image(); land, inland = land_grid(); la = 90 - (np.arange(1800) + .5) / 10; lo = -180 + (np.arange(3600) + .5) / 10; kg = climate_at(KI, la[:, None], lo[None]); gi = np.array([0] + [list(GROUP).index(GROUP_OF[c]) for c in KG] + [0])[kg]
    area = np.broadcast_to(np.cos(np.radians(la))[:, None], kg.shape); info = {}
    def one(m):
        t = target(m)
        if t is None: return
        rgb, snow, w = t; ok = np.isfinite(rgb).all(-1) & land; q = np.where(ok[..., None], pack(np.nan_to_num(rgb)), 65535).astype(np.uint16)
        fn = os.path.join(OUT, f'target_{m:02d}.npz'); save(fn, rgb=q, snow=np.where(ok, np.round(np.nan_to_num(snow) * 100), 255).astype(np.uint8), scale=np.array(SCALE))
        info[m] = {'cells': int(ok.sum()), 'land_cells_without_data_north_of_60S': int((land & ~ok)[:1500].sum()), 'negative_red_green_blue_set_to_0_pct': [round(float((rgb[ok][:, i] < 0).mean() * 100), 2) for i in range(3)], 'MB': round(os.path.getsize(fn) / 1e6, 2)}; log(m, info[m])
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(3) as ex: list(ex.map(one, range(1, 13)))
    info = dict(sorted(info.items())); log('MB', sum(v['MB'] for v in info.values()))
    # Blue Marble: season_0 = bm_Winter, 1 = bm_Spring, 2 = bm_Summer (July), 3 = bm_Fall (build_rasters.py)
    out = {'target': info, 'scale': SCALE, 'blue_marble': {}}
    for s, m in ((0, 1), (1, 4), (2, 7), (3, 10)):
        t = target(m)
        if t is None: continue
        rgb, snow, w = t; b = srgb_to_linear(np.asarray(Image.open(os.path.join(ROOT, f'web/assets/season_{s}.webp')).convert('RGB'), np.float32)).astype(np.float32)
        b = np.stack([np.asarray(Image.fromarray(b[..., i]).resize((3600, 1800), Image.BOX)) for i in range(3)], -1)
        ok = np.isfinite(rgb).all(-1) & (w > 1) & inland; res = {}; bs = (b[..., 2] > .2) & (b[..., 2] > .75 * b[..., 0])      # the picture shows the snow of 2004
        res['picture_has_snow_where_2019_2022_has_none'] = round(float((area * (bs & ok & (snow < .05))).sum() / (area * (ok & (snow < .05))).sum()), 4)
        for kind, sel in (('no_snow', ok & (snow < .05) & ~bs), ('snow', ok & (snow > .95))):
            for g, name in [(-1, 'all')] + list(enumerate(GROUP)):
                z = sel & ((gi == g) | (g < 0))
                if z.sum() < 200: continue
                a = area[z]; T, B = rgb[z].astype(float), b[z].astype(float); yt, yb = T @ L, B @ L; mt, mb = (T * a[:, None]).sum(0) / a.sum(), (B * a[:, None]).sum(0) / a.sum()
                k = (yt * yb * a).sum() / (yb * yb * a).sum()
                res.setdefault(kind, {})[name] = {'cells': int(z.sum()), 'true_mean': mt.round(4).tolist(), 'blue_marble_mean': mb.round(4).tolist(), 'brightness_ratio': round(float(mb @ L / (mt @ L)), 3), 'brightness_ratio_median': round(float(np.median(yb / np.maximum(yt, 1e-4))), 3),
                    'red_over_green_true_bm': [round(float(x[0] / x[1]), 3) for x in (mt, mb)], 'blue_over_green_true_bm': [round(float(x[2] / x[1]), 3) for x in (mt, mb)],
                    'cell_error_luminance_median': round(float(np.median(np.abs(yb - yt))), 4), 'after_best_single_factor': [round(float(k), 3), round(float(np.median(np.abs(yb * k - yt) / np.maximum(yt, .005))), 3)], 'correlation': round(float(np.corrcoef(yt, yb)[0, 1]), 3)}
        out['blue_marble'][f'season_{s} against month {m:02d}'] = res
        for g, v in res.get('no_snow', {}).items(): log(s, g, v['brightness_ratio'], v['red_over_green_true_bm'], v['blue_over_green_true_bm'], v['correlation'])
    json.dump(out, open(os.path.join(OUT, 'blue_marble_check.json'), 'w'), indent=1)
