"""PILOT. Compares the views of colour_views.mjs: numbers for every view, and one sheet: today | 88 | 82 | the difference of 82, eight times stronger. python colour_sheet.py out.jpg
"again" is today's app drawn a second time: what differs there is chance (order of loading), not the pictures."""
import os, sys, re, numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import uniform_filter
W = os.environ['MAP_WORK'] + '/colour/shots/'; names = [m[0] for m in re.findall(r"\['([^']+)', (-?[\d.]+), (-?[\d.]+)\]", open(os.path.dirname(os.path.abspath(__file__)) + '/colour_views.mjs').read())]
load = lambda v, i, k: np.asarray(Image.open(f'{W}{v}_{i}_{k}.png').convert('RGB'), float); R = {}; rows = []
def ssim(a, b):
    a, b = a.mean(2), b.mean(2); f = lambda x: uniform_filter(x, 7); ma, mb = f(a), f(b); va, vb, c = f(a * a) - ma ** 2, f(b * b) - mb ** 2, f(a * b) - ma * mb; return float(((2 * ma * mb + 6.5) * (2 * c + 58.5) / ((ma ** 2 + mb ** 2 + 6.5) * (va + vb + 58.5))).mean())
print('view | mean difference of 255: again, 88, 82 | 99 % of pixels under: again, 88, 82 | likeness (1 = same): again, 88, 82')
for i, n in enumerate(names):
    for k in (2, 20, 200):
        try: a = load('now', i, k); O = [load(v, i, k) for v in ('again', '88', '82')]
        except FileNotFoundError: continue
        d = [np.abs(o - a) for o in O]; r = [x.mean() for x in d] + [np.percentile(x.max(2), 99) for x in d] + [ssim(a, o) for o in O]; R[i, k] = r; rows.append((i, k)); print(n, k, 'km |', *[f'{x:.2f}' for x in r[:3]], '|', *[f'{x:.0f}' for x in r[3:6]], '|', *[f'{x:.4f}' for x in r[6:]])
for k in (2, 20, 200): M = np.array([R[r] for r in rows if r[1] == k]); print('MEAN', k, 'km', len(M), 'views |', M.mean(0).round(3).tolist(), '| worst', M[:, :6].max(0).round(1).tolist(), M[:, 6:].min(0).round(4).tolist())
w, h = 256, 160; F = ImageFont.load_default(14); N = len(names); S = Image.new('RGB', (4 * w * 3 // 1 + 20, N * (h + 20) + 24), 'white'); D = ImageDraw.Draw(S)        # three heights beside each other, four pictures each
for t, k in enumerate((2, 20, 200)):
    for c, v in enumerate(('today', '88', '82', '82 minus today, x 8')): D.text((t * (4 * w + 10) + c * w + 4, 4), f'{k} km: {v}', 'black', font=F)
for i, n in enumerate(names):
    y = 24 + i * (h + 20); D.text((4, y + h + 1), n, 'black', font=F)
    for t, k in enumerate((2, 20, 200)):
        if (i, k) not in R: continue
        P = [load(v, i, k) for v in ('now', '88', '82')]; P.append(np.clip(128 + 8 * (P[2] - P[0]), 0, 255)); dd = uniform_filter(np.abs(P[2] - P[0]).mean(2), (h, w)); yy, xx = np.unravel_index(np.argmax(dd[h // 2:400 - h // 2, w // 2:640 - w // 2]), (400 - h, 640 - w))
        for c, p in enumerate(P): S.paste(Image.fromarray(p[yy:yy + h, xx:xx + w].astype(np.uint8)), (t * (4 * w + 10) + c * w, y))              # full-size crop where 82 differs most
for q in (88, 82, 75, 65):
    S.save(sys.argv[1], quality=q, optimize=True)
    if os.path.getsize(sys.argv[1]) < 1.95e6: break
print(sys.argv[1], S.size, os.path.getsize(sys.argv[1]), 'jpg quality', q)
