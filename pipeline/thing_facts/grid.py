"""Step 1: the squares. country.npy (number in codes.txt, 0 = sea), pop.npy (people 2020), town.npy (1 = town: degree of urbanisation 21 and more), land.npy (km2 of land).
usage: THINGS_RAW=... python pipeline/thing_facts/grid.py
People, land and degree of urbanisation: Global Human Settlement Layer, European Commission JRC, CC BY 4.0. Borders: Natural Earth 1:10m, public domain. Country codes are those of countries.yaml (KOS, PSX, SAH, SDS)."""
import os, zipfile, urllib.request, numpy as np
from common import *
J = 'https://jrc-ghsl.s3.eu-central-1.amazonaws.com/'; F = dict(pop='ghs-pop/r2023a/54009/1000m/2020/GHS_POP_E2020_GLOBE_R2023A_54009_1000_V1_0.tif', smod='ghs-smod/r2023a/54009/1000m/2020/GHS_SMOD_E2020_GLOBE_R2023A_54009_1000_V2_0.tif', land='ghs-land/r2022a/54009/1000m/2018/GHS_LAND_E2018_GLOBE_R2022A_54009_1000_V1_0.tif')
SAME = dict(ALD='FIN', ESB='CYP', WSB='CYP', CNM='CYP', KAS='IND', KAB='KAZ', USG='CUB', BRI='BRA', SPI='ARG', IOA='AUS', CSI='AUS', ATC='AUS', CLP='FRA', BRT='EGY', PGA='-', BJN='-', SER='-', SCR='-')
if __name__ == '__main__':
    import rasterio, fiona
    from rasterio.features import rasterize
    from scipy import ndimage as nd
    os.makedirs(f'{RAW}/dl', exist_ok=True)
    for k, u in [*((k, J + v) for k, v in F.items()), ('ne', 'https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_0_countries.zip')]:
        f = f'{RAW}/dl/{k}.' + ('zip' if k == 'ne' else 'tif'); os.path.exists(f) or urllib.request.urlretrieve(u, f)
    def tif(k, kind, by=1):   # in strips: the whole world as float64 would take 5 GB
        d = rasterio.open(f'{RAW}/dl/{k}.tif'); o = np.empty((H, W), kind)
        for y in range(0, H, 1000): a = d.read(1, window=rasterio.windows.Window(0, y, W, 1000)); o[y:y + 1000] = np.where((a == d.nodata) | (a < 0), 0, a) / by
        return o
    P = []; os.makedirs(f'{RAW}/dl/ne', exist_ok=True); zipfile.ZipFile(f'{RAW}/dl/ne.zip').extractall(f'{RAW}/dl/ne')
    def flat(ring): a = np.array([p[:2] for p in ring], float); return list(zip(a[:, 0] * np.interp(a[:, 1], _lat, _x), np.interp(a[:, 1], _lat, _y)))
    from common import _lat, _x, _y
    for f in fiona.open(f'{RAW}/dl/ne/ne_10m_admin_0_countries.shp'):
        c = f['properties']['ADM0_A3']; c = SAME.get(c, c); g = f['geometry']
        for p in [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']: P.append((c, dict(type='Polygon', coordinates=[flat(r) for r in p])))
    codes = sorted({c for c, _ in P} - {'-'}); num = {c: i + 1 for i, c in enumerate(codes)}; T = rasterio.transform.from_origin(X0, Y0, 1000, 1000)
    g = rasterize([(p, num[c]) for c, p in P if c in num], (H, W), transform=T, fill=0, dtype=np.uint8)
    near = np.zeros_like(g)    # a coast square belongs to the nearest country, up to 10 km out
    for y in range(0, H, 1800):
        a, b = max(0, y - 12), min(H, y + 1812); d, ix = nd.distance_transform_edt(g[a:b] == 0, return_indices=True); q = np.where(d <= 10, g[a:b][ix[0], ix[1]], 0); near[y:y + 1800] = q[y - a:y - a + 1800]
    seen = np.bincount(g.ravel(), minlength=len(codes) + 1); tiny = [(p, num[c]) for c, p in P if c in num and not seen[num[c]]]
    if tiny: t = rasterize(tiny, (H, W), transform=T, fill=0, dtype=np.uint8, all_touched=True); near = np.where(t > 0, t, near)
    n = len(codes) + 1; add = lambda v: sum(np.bincount(near[y:y + 1000].ravel(), v[y:y + 1000].ravel(), n) for y in range(0, H, 1000)); np.save(f'{RAW}/country.npy', near); open(f'{RAW}/codes.txt', 'w').write(' '.join(codes))
    pop = tif('pop', np.float32); b = add(pop); np.save(f'{RAW}/pop.npy', pop); del pop; land = tif('land', np.float32, 1e6); a = add(land); np.save(f'{RAW}/land.npy', land); del land; town = (tif('smod', np.int16) >= 21).astype(np.uint8); t = add(town); np.save(f'{RAW}/town.npy', town)
    print(n - 1, 'countries; people without one', round(b[0]), 'of', round(b.sum() / 1e9, 3), 'billion')
    for c in 'FRA DEU USA IND NGA LUX MCO SGP HKG KOS CYN TUV'.split(): print(c, round(a[num[c]]), 'km2', round(b[num[c]] / 1e6, 2), 'M', int(t[num[c]]), 'town squares')
    for n_, la, lo in [('Basel CHE', 47.55, 7.59), ('Strasbourg FRA', 48.58, 7.75), ('Kehl DEU', 48.55, 7.83), ('El Paso USA', 31.78, -106.45), ('Juarez MEX', 31.70, -106.45), ('Singapore SGP', 1.30, 103.85), ('Detroit USA', 42.35, -83.06), ('Windsor CAN', 42.30, -83.02)]: print(n_, codes[near.ravel()[cell(np.array([lo]), np.array([la]))][0] - 1], end='; ')
