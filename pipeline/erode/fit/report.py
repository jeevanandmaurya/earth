"""python report.py WORK NAME=FOLDER ...: the sample squares as app.mjs wrote them into each folder, beside the real ground. How far sizes and slopes are off is told as in law.py: trees and houses count only as an upper limit"""
import sys; from law import *
if __name__ == '__main__':
    W, runs = sys.argv[1], [a.split('=') for a in sys.argv[2:]]; f = lambda v, n: ' '.join(f'%{5 + (n > 1)}.{n}f' % x for x in v); tot = {k: {} for k, _ in runs}; print(' ' * 24, 'shapes of 40  80   160   320   640 m | slope 10  50   90   98 % | sharp 160 320 640 | rough where real, same place | off')
    for s in load(W):
        t = vector({**s.truth, 'where': 1, 'same': 1}); show = lambda k, v, e: print(f'{s.name:15} {k:8}', f(v[:5], 1), '|', f(v[9:13] if s.name in WOOD else v[5:9], 2), '|', f(v[15:18], 2), '|', f(v[18:], 2), '|', e); show('real', t, '(slopes smoothed)' if s.name in WOOD else '')
        for k, d in runs: v = vector(s.score(np.fromfile(f'{d}/{s.name}.app.f32', np.float32).reshape(N, N))); e = measured(s.name, v, t); tot[k][s.name] = ((e ** 2).sum(), 0 if s.name in OUT else off(s.name, e)); show(k, v, '' if s.name in OUT else '%.0f %%' % (100 * tot[k][s.name][1]))
    for k, o in tot.items(): print(k, 'loss %.3f, off %.1f %% (mean of the places)' % (mean(o), 100 * mean(o, 1)))
