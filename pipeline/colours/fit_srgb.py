#!/usr/bin/env python3
"""Step 0: from satellite bands to linear sRGB, fitted and tested on measured spectra.

    python3 pipeline/colours/fit_srgb.py        # 10 s after a 22 MB download, writes colours/v1/bands_to_srgb.json

True colour of a spectrum: reflectance x daylight D65 x CIE 1931 2 degree observer -> XYZ -> linear sRGB (IEC 61966-2-1),
scaled so that a perfect white surface is 1, 1, 1. What the satellite sees of the same spectrum: reflectance through its band filters.
A 3 x 3 matrix joins the two. Its rows add up to 1, so grey stays grey. Spectra: USGS Spectral Library 7 (public domain):
plants, soils, building materials, snow and water; relative errors count, so dark forest weighs as much as bright sand.
Tested by leaving out a fifth of the spectra five times (spectra of one sample always leave together), and on minerals, never used in the fit.
"""
from common import *
import io, json, re, zipfile, glob, colour, warnings
from Py6S import PredefinedWavelengths as P
warnings.filterwarnings('ignore')
URL = 'https://www.sciencebase.gov/catalog/file/get/586e8c88e4b0f5ce109fccae?f=__disk__a7%2F4f%2F91%2Fa74f913e0b7d1b8123ad059e52506a02b75a2832'
os.makedirs(WORK, exist_ok=True); f = os.path.join(WORK, 'splib07a.zip')
if not os.path.exists(f): open(f, 'wb').write(requests.get(URL, timeout=300).content)
Z = zipfile.ZipFile(f); WL = np.arange(380, 781.)
num = lambda n: np.array([float(x) for x in Z.read(n).decode('latin1').split('\n')[1:] if x.strip()])
wn = {k: num(next(n for n in Z.namelist() if 'Wavelengths_' + k in n)) * 1000 for k in ('ASD', 'BECK')}
S, chap, key = [], [], []
for n in sorted(Z.namelist()):
    m = re.search(r'Chapter([VSALCM])_.*/splib07a_(.+)_(ASDFR|ASDHR|ASDNG|BECK)\w*_AREF\.txt$', n)
    if not m or 'errorbar' in n: continue
    r = num(n); w = wn['BECK' if m[3] == 'BECK' else 'ASD']
    if len(r) != len(w): continue
    ok = (r > -.01) & (r < 1.6) & (w > 340) & (w < 900)
    if ok.sum() < 30 or w[ok].min() > 400 or w[ok].max() < 780: continue
    S.append(np.interp(np.arange(350, 901.), w[ok], r[ok])); chap.append(m[1]); key.append(re.split(r'[-_ ]', m[2])[0].lower())
S = np.array(S); chap = np.array(chap); key = np.array(key); full = np.arange(350, 901.)
cm = colour.MSDS_CMFS['CIE 1931 2 Degree Standard Observer'].copy().align(colour.SpectralShape(380, 780, 1)).values
ill = colour.SDS_ILLUMINANTS['D65'].copy().align(colour.SpectralShape(380, 780, 1)).values
W = cm * ill[:, None]; W /= W[:, 1].sum(); white = W.sum(0)
XYZ2RGB = np.array([[3.2404542, -1.5371385, -.4985314], [-.9692660, 1.8760108, .0415560], [.0556434, -.2040259, 1.0572252]])
T = XYZ2RGB @ (W.T); T /= T.sum(1, keepdims=True); RGB = S[:, 30:431] @ T.T
def bands(which):
    o = []
    for q in which:
        _, a, b, v = q; v = np.array(v); w = np.linspace(a * 1000, b * 1000, len(v)); s = np.interp(full, w, v, 0, 0); o.append(S @ (s / s.sum()))
    return np.stack(o, 1)
SETS = {'sentinel2': bands([P.S2A_MSI_02, P.S2A_MSI_03, P.S2A_MSI_04]), 'modis': bands([P.ACCURATE_MODIS_TERRA_3, P.ACCURATE_MODIS_TERRA_4, P.ACCURATE_MODIS_TERRA_1])}
def fit(X, Y):
    """least squares of relative error, rows add up to 1 (the third weight is what the others leave)"""
    w = 1 / (Y.mean(1) + .01); M = np.zeros((3, 3)); A = (X[:, :2] - X[:, 2:]) * w[:, None]
    for c in range(3): a = np.linalg.lstsq(A, (Y[:, c] - X[:, 2]) * w, rcond=None)[0]; M[c] = [a[0], a[1], 1 - a.sum()]
    return M
def lab(c): return colour.XYZ_to_Lab(np.clip(c, 0, None) @ np.linalg.inv(XYZ2RGB).T, colour.CCS_ILLUMINANTS['CIE 1931 2 Degree Standard Observer']['D65'])
def score(p, y):
    de = np.linalg.norm(lab(p) - lab(y), axis=1); l = np.array([.2126, .7152, .0722]); e = np.abs(p @ l / (y @ l) - 1)
    return {'dE76_median': round(float(np.median(de)), 2), 'dE76_p95': round(float(np.percentile(de, 95)), 2), 'luminance_error_median_pct': round(float(np.median(e) * 100), 2), 'luminance_error_p95_pct': round(float(np.percentile(e, 95) * 100), 2)}
# pigments, cloth, plastics and rare earth powders are left out: vivid colours that no landscape has bend the matrix (plants 3.2 instead of 1.6 dE)
BUILD = re.compile('asphalt|brick|concrete|cinder|cement|roof|galvan|steel|wood|terra|cedar|plywood|sheet|aluminum|rusted|tar$|strand|particle')
use = (np.isin(chap, list('VSL')) | ((chap == 'A') & np.array([bool(BUILD.match(k)) for k in key]))) & (RGB.mean(1) > .005); uk = np.unique(key[use]); fold = dict(zip(uk, np.random.default_rng(SEED).permutation(len(uk)) % 5)); fo = np.array([fold.get(k, 0) for k in key])
out = {'input_order': ['blue', 'green', 'red'], 'use': 'linear sRGB = matrix x (blue, green, red) reflectance; same reflectance in all bands gives r = g = b',
       'spectra': {c: int((use & (chap == c)).sum()) for c in 'VSAL'}, 'minerals_for_test_only': int((chap == 'M').sum())}
for n, X in SETS.items():
    M = fit(X[use], RGB[use]); cv = np.zeros_like(RGB)
    for k in range(5): t = use & (fo != k); cv[fo == k] = X[fo == k] @ fit(X[t], RGB[t]).T
    r = {'matrix': np.round(M, 4).tolist(), 'left_out': score(cv[use], RGB[use])}
    for c, nm in zip('VSA', ('plants', 'soils', 'building')): s = use & (chap == c); r['left_out_' + nm] = score(cv[s], RGB[s])
    s = chap == 'M'; r['minerals'] = score(X[s] @ M.T, RGB[s]); r['naive_red_green_blue_without_matrix'] = score(X[use][:, ::-1], RGB[use]); r['naive_plants'] = score(X[use & (chap == 'V')][:, ::-1], RGB[use & (chap == 'V')])
    out[n] = r
json.dump(out, open(os.path.join(OUT, 'bands_to_srgb.json'), 'w'), indent=1); print(json.dumps(out, indent=1))
