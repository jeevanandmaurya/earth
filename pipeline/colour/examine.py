"""Compares a generated colour with the satellite pictures (the examiner). python examine.py -> work/colour/*.png and numbers"""
import os, sys, numpy as np; from PIL import Image; import facts, generate
OUT = os.path.join(facts.ROOT, 'work', 'colour'); os.makedirs(OUT, exist_ok=True); MONTH = [0, 3, 6, 9]; NAME = ['Winter', 'Spring', 'Summer', 'Autumn']
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4); srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.clip(v, 1e-6, 1) ** (1 / 2.4) - .055)
def lab(c):
    X = c @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]) / [.9505, 1, 1.089]; f = np.where(X > .008856, np.cbrt(np.maximum(X, 0)), 7.787 * X + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1).astype(np.float32)
def target(i):
    a = lin(np.asarray(Image.open(f'{facts.ROOT}/web/assets/season_{i}.webp').convert('RGB')).astype(np.float32) / 255); return np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize((facts.W, facts.H), Image.BOX)) for k in range(3)], -1)
def wmed(x, w): o = np.argsort(x); c = np.cumsum(w[o]); return x[o][np.searchsorted(c, c[-1] / 2)]
