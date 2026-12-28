"""A test, not a step: how much of the street furniture of three cities is mapped, and what the method of things.py makes of it. Compares with the cities' own lists.
usage: THINGS_RAW=... python pipeline/thing_facts/bias.py        needs sums.npz and streets.npz; fetches about 60 MB; writes THINGS_RAW/bias.json
Paris (opendata.paris.fr, ODbL), New York (NYC Open Data), Vancouver (Open Government Licence - Vancouver)."""
import os, io, json, urllib.request, numpy as np, pandas as pd
from common import *
P = 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/%s/exports/csv?select=geo_point_2d'; V = 'https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/%s/exports/csv?select=geo_point_2d'; N = 'https://data.cityofnewyork.us/resource/%s.csv?$select=latitude,longitude&$limit=900000'
LISTS = {'Paris': dict(tree=P % 'les-arbres', street_lamp=P % 'eclairage-public', drinking_water=P % 'fontaines-a-boire'),
    'New York': dict(tree_street=N % 'uvpi-gqnh' + "&$where=status='Alive'", fire_hydrant=N % '5bgh-vtsn', bus_stop_shelter=N % 't4f2-8md7', waste_basket=N % '8znf-7b2c', bicycle_parking=N % '592z-n7dk'),
    'Vancouver': dict(tree=V % 'public-trees', street_lamp=V % 'street-lighting-poles', fire_hydrant=V % 'water-hydrants', drinking_water=V % 'drinking-fountains')}
def fetch(url, name):
    f = f'{RAW}/city/{name}.csv'; os.makedirs(os.path.dirname(f), exist_ok=True)
    if not os.path.exists(f): urllib.request.urlretrieve(url.replace(' ', '%20').replace("'", '%27'), f)
    d = pd.read_csv(f, sep=None, engine='python', encoding='utf-8-sig')
    if 'latitude' in d: d = d[['latitude', 'longitude']].dropna().to_numpy(float)
    else: d = d[d.columns[0]].dropna().str.split(',', expand=True).to_numpy(float)
    d = d[(d[:, 0] > 1) & (abs(d[:, 1]) > .1)]; return cell(d[:, 1], d[:, 0])
if __name__ == '__main__':
    z = np.load(f'{RAW}/sums.npz'); KEY, NN = z['key'], z['n']; S = np.load(f'{RAW}/streets.npz'); km = {}; sc = S['key'] // 8; T = npy('p_near'); out = []
    def mapped(k, cells):
        if k == 'tree_street':
            i = npy('p_kind') == KID['tree']; key, off = npy('p_key')[i].astype(np.int64), npy('p_off')[i]; c = cell((key % 720000 + off[:, 0]) / 2000 - 180, (key // 720000 + off[:, 1]) / 2000 - 90); c = np.sort(c[T[i] <= 60]); return (np.searchsorted(c, cells, 'right') - np.searchsorted(c, cells)).astype(float)
        a = KID[k] * H * W; i = np.searchsorted(KEY, a + cells); return np.where(KEY[np.minimum(i, len(KEY) - 1)] == a + cells, NN[np.minimum(i, len(KEY) - 1)], 0).astype(float)
    for city, L in LISTS.items():
        X = {k: fetch(u, city.replace(' ', '_') + '_' + k) for k, u in L.items()}; c = np.unique(X[next(iter(X))]); c = c[np.isin(c + 1, c) & np.isin(c - 1, c) & np.isin(c + W, c) & np.isin(c - W, c)]   # only squares inside the city, not those cut by its border
        j = np.isin(sc, c); m = np.bincount(np.searchsorted(c, sc[j]), S['m'][j], len(c)) / 1000; c, m = c[m >= .5], m[m >= .5]; proof = {k: mapped(k, c) > 0 for k in PROOF['a']}; total = sum(proof.values())
        for k, x in X.items():
            x = np.sort(x); real = (np.searchsorted(x, c, 'right') - np.searchsorted(x, c)).astype(float); got = mapped(k, c); other = total - proof.get(k, 0); good = (got > 0) & (other >= 3); care = other >= 8
            r = dict(city=city, kind=k, squares=len(c), listed=int(real.sum()), mapped=int(got.sum()), mapped_share=round(float(got.sum() / real.sum()), 2), listed_per_km=round(float(real.sum() / m.sum()), 2), listed_median=round(float(np.median(real / m)), 2), squares_used=int(good.sum()), method_25_50_75=[round(float(v), 2) for v in np.percentile((got / m)[good], [25, 50, 75])] if good.any() else None, method_90_95_98=[round(float(v), 2) for v in np.percentile((got / m)[good], [90, 95, 98])] if good.any() else None, careful=int(care.sum()), careful_mean=round(float(got[care].sum() / m[care].sum()), 2) if care.any() else None); out.append(r); print(r, flush=True)
    json.dump(out, open(f'{RAW}/bias.json', 'w'), indent=1)
