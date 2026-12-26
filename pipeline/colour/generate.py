"""Land colour from facts and definitions only: a mixture of what lies on the ground. Returns linear rgb (month 0..11). No satellite colour is read."""
import numpy as np, facts
def munsell(h, V, C):  # as in web/src/farm.js
    Y = (1.1914 * V - .22533 * V ** 2 + .23352 * V ** 3 - .020484 * V ** 4 + .00081939 * V ** 5) / 100; x = C / V ** .85; t = h / 10; f = np.array([x, x * t, x * t * t, x * x, x * x * t, C * V / 50])
    r = Y * np.exp(f @ [.6581, -.0125, -.0999, -.0989, -.0304, -.0544]); b = Y * np.exp(f @ [-.2471, -.3246, -.0156, -.0934, -.1244, -.2209]); return np.array([r, (Y - .2126 * r - .0722 * b) / .7152, b])
# closed canopy seen from above (leaf, gaps and shadow together). ESTIMATES until the measured colours arrive
CANOPY = {'evergreen_broad': (.022, .040, .014), 'deciduous': (.030, .052, .018), 'needle': (.018, .030, .014), 'open': (.045, .058, .024)}
BARE_TWIGS = np.array([.075, .062, .045])
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class World:
    def __init__(s):
        s.f = facts.base(); s.T = facts.tree(); S = s.T['spheres']; s.codes = s.T['climate_index']['codes']; biome = s.T['climate_index']['biome']; B = S['biosphere']['biomes']; M = S['geosphere']['materials']; f = s.f
        s.land = ((f['height'] > 0) & ((f['level'] == 0) | (f['height'] > f['level']))) | (f['level'] == -32000) | ((f['level'] < 0) & (f['height'] > f['level'])); la, lo = facts.lat(), facts.lon(); kg = f['climate'].astype(int) - 1; mat = lambda k: np.array(M[k]['albedo'])
        soil = np.zeros((facts.H, facts.W, 3), np.float32); done = np.zeros((facts.H, facts.W), bool)
        for d in S['geosphere']['soils'].values():
            m = ~done
            if 'where' in d:
                w = np.zeros_like(done)
                for x0, y0, x1, y1 in d['where']: w[np.ix_((la >= y0) & (la <= y1), (lo >= x0) & (lo <= x1))] = True
                m &= w
            if 'climate' in d: m &= np.isin(kg, [s.codes.index(c) for c in d['climate'] if c in s.codes])
            soil[m] = munsell(*d['munsell']); done |= m
        s.soil = soil; tint = np.array([r['tint'] for r in S['geosphere']['rocks'].values()]); s.rock = (mat('rock') * tint)[f['rock'].clip(0, len(tint) - 1)].astype(np.float32)
        n = len(s.codes); s.tree_ = np.array([B[b]['trees']['cover'] if 'trees' in B[b] else 0 for b in biome], np.float32)[kg]; g = lambda k: np.array([B[b].get('ground', {}).get(k, 0) for b in biome], np.float32)[kg]
        s.g = {k: g(k) for k in ('grass', 'dry_grass', 'leaf_litter', 'soil', 'sand', 'rock', 'gravel', 'snow')}; s.mat = {k: mat(k) for k in M}
        kind = lambda c: 'evergreen_broad' if c in ('Af', 'Am') else 'needle' if c in ('Dfc', 'Dwc', 'Dsc') else 'open' if c[0] in 'BA' or c[:2] == 'Cs' else 'deciduous'
        s.kind = [kind(c) for c in s.codes]; s.canopy = np.array([CANOPY[k] for k in s.kind], np.float32)[kg]; s.fall = np.array([1. if (k == 'deciduous' and c[0] in 'CD' and c not in ('Cfa', 'Cwa', 'Cwb')) or c[:3] in ('Dfd', 'Dwd') else 0. for k, c in zip(s.kind, s.codes)], np.float32)[kg]
        s.lapse = S['cryosphere']['ice']['lapse_c_per_km']; sn = S['cryosphere']['ice']['seasonal_snow']; s.sn = (sn['full_below_c'], sn['none_above_c']); s.ef = kg == s.codes.index('EF')
    def temp(s, m):
        t = s.f['temp0'][m]; t = np.pad(t, ((1, 1), (1, 1)), mode='wrap'); t[0] = t[1]; t[-1] = t[-2]; y = (np.arange(facts.H) + .5) / 10 + .5; x = (np.arange(facts.W) + .5) / 10 + .5; j = y.astype(int); i = x.astype(int); v = (y - j)[:, None]; u = (x - i)[None]
        j1 = np.minimum(j + 1, 181); i1 = np.minimum(i + 1, 361); a = t[np.ix_(j, i)] * (1 - u) + t[np.ix_(j, i1)] * u; b = t[np.ix_(j1, i)] * (1 - u) + t[np.ix_(j1, i1)] * u; return a * (1 - v) + b * v - s.lapse * np.maximum(s.f['height'], 0) / 1000
    def colour(s, m):
        T = s.temp(m); f = s.f; e = lambda a: a[..., None]; warm = smooth(2, 12, T); green = s.g['grass'] * warm; dry = s.g['dry_grass'] + s.g['grass'] * (1 - warm)
        stony = smooth(250, 900, f['relief']) * (1 - s.tree_); c = e(green) * s.mat['grass'] + e(dry) * s.mat['dry_grass'] + e(s.g['leaf_litter']) * s.mat['leaf_litter'] + e(s.g['soil'] + s.g['sand']) * s.soil + e(s.g['gravel']) * (.5 * s.soil + .5 * s.rock) + e(s.g['rock']) * s.rock
        c = c / np.maximum(e(sum(s.g[k] for k in s.g if k != 'snow')), .05); c = c * e(1 - stony) + s.rock * e(stony)
        leaf = 1 - s.fall * (1 - smooth(4, 11, T)); can = s.canopy * e(leaf) + BARE_TWIGS * e(1 - leaf); c = c * e(1 - s.tree_) + can * e(s.tree_)
        snow = 1 - smooth(s.sn[0], s.sn[1], T); snow = snow * (1 - .75 * s.tree_); c = c * e(1 - snow) + s.mat['snow'] * e(snow); ice = np.maximum(f['glacier'], s.ef); return (c * e(1 - ice) + np.array([.80, .85, .92]) * e(ice)).astype(np.float32)
