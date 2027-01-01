"""python law.py WORK SWEEP.npz ...: settings of the erosion worked out from causes, judged on places left out. First learns from the sweep how every measure of every square follows the settings (a quadratic in their logarithms); then a law costs nothing to try.
Trees and houses: the real heights are of a surface with both, so they are an upper limit and no aim for the ground. Where forest or farmland with houses is usual (WOOD) shapes of 40 and 80 m and the slope from cell to cell count only when ours are rougher, and slopes are compared after smoothing over 130 m.
Where such land is low as well (LOW) a forest's edge is as high as the ground is: there everything counts only when ours is rougher."""
import sys; from squares import *; from sweep import B, names, vector; from scipy.optimize import least_squares
WOOD = {'alps_middle', 'alps_flat', 'smokies_steep', 'smokies_middle', 'smokies_flat', 'java_steep', 'java_middle'}; LOW = {'alps_flat', 'smokies_flat', 'java_middle'}; OUT = {'java_flat'}   # java_flat: 1 degree of slope, rice and villages: no ground that water has cut
P = list(B); LO = np.array([np.log(a) for a, _ in B.values()]); WIDE = np.array([np.log(b / a) for a, b in B.values()]); EPS = np.r_[np.full(5, .25), np.full(8, .01)]   # metres and slope below which a difference does not count
USUAL = dict(cut=101.3, creep=.15, loose=.848, hold=.85, rough=.29, fill=.459, slack=5., bed=3., stand=2.306, thin=.167); unit = lambda p: (np.log([p[k] for k in P]) - LO) / WIDE
def weights(n):
    """of the 5 sizes, 4 slopes, 4 smoothed slopes and 5 numbers of sharpness; and which of them count only when ours is too great"""
    w = np.r_[np.full(5, 2 / 5), np.full(4, .5 / 4), np.full(4, .5 / 4), np.full(5, .06 / 5)]; over = np.zeros(18, bool)
    if n in WOOD: w = np.r_[np.full(5, 2 / 5), [0] * 4, [1 / 4] * 4, 0, 0, [.06 / 3] * 3]; over[:2] = True
    if n in LOW: w = np.r_[np.full(5, 2 / 5), [0] * 4, [1 / 4] * 4, [0] * 5]; over[:] = True
    return w, over
def count(n, e): """weighted errors"""; w, over = weights(n); return np.where(over, np.maximum(e, 0), e) * np.sqrt(w)
def off(n, e): """how far sizes and slopes are off, as a share: 0.2 = usually a fifth too great or too small (e: weighted errors)"""; return float(np.exp(np.sqrt((e[:13] ** 2).sum() / weights(n)[0][:13].sum())) - 1)
def measured(n, v, t): """weighted errors of what vector() gives for a carved square, and for the real one"""; return count(n, np.r_[np.log((v[:13] + EPS) / (t[:13] + EPS)), np.clip(v[13:18], -2, 2) - np.clip(t[13:18], -2, 2)])
def basis(u): u = np.atleast_2d(u) * 2 - 1; n = u.shape[1]; return np.column_stack([np.ones(len(u)), u] + [u[:, i] * u[:, j] for i in range(n) for j in range(i, n)])
class Learned:
    def __init__(s, files):
        L = [np.load(f) for f in files]; s.names = list(L[0]['names']); s.T = L[0]['T']; U = np.vstack([l['U'] for l in L]); R = np.concatenate([l['R'] for l in L]); Y = R.copy(); Y[:, :, :13] = np.log(R[:, :, :13] + EPS); Y[:, :, 13:18] = np.clip(R[:, :, 13:18], -2.5, 2.5); A = basis(U); reg = np.eye(A.shape[1]) * .3; reg[0, 0] = 0; G = np.linalg.inv(A.T @ A + reg) @ A.T; s.C = np.einsum('ab,bqm->qam', G, Y)
        H = np.einsum('ab,ba->a', A, G); s.miss = np.sqrt((((Y - np.einsum('ba,qam->bqm', A, s.C)) / (1 - H)[:, None, None]) ** 2).mean(0))   # left out one at a time
        s.tE = np.array([np.r_[np.log(t[:13] + EPS), np.clip(t[13:18], -2, 2)] for t in s.T])
    def __call__(s, q, u): """errors of square q with settings u (0..1)"""; return count(s.names[q], (basis(u) @ s.C[q])[0, :18] - s.tE[q])
    def off(s, q, u): return off(s.names[q], s(q, u))
def causes(r):
    """what the app knows of a square, as numbers from 0 to 1"""
    w = r['warm']; r0 = r['relief']; return dict(dry=r['dry'], ice=r['ice'], cold=float(np.clip((16 - w) / 10, 0, 1)), high=float(np.clip(np.log(r0 / 20) / np.log(30), 0, 1)), basalt=r['rock'].get('basalt', 0), beds=sum(r['rock'].get(k, 0) for k in ('sandstone', 'basalt')), fire=float(r['volcano_km'] < 25))
PLACE = lambda n: n.split('_')[0]
class Law:
    """ln of every setting = a + sum of b x cause. keep: settings that may follow a cause; tie, free: how strongly a is drawn to what it was and b to nothing"""
    def __init__(s, L, rows, names, which, tie=.15, free=.25, x0=None):
        s.names = names; s.which = [P.index(k) for k in which]; C = np.array([[causes(r)[c] for c in names] for r in rows]).reshape(len(rows), len(names)); n = len(P); m = len(names) * len(s.which); mid = unit(USUAL if x0 is None else x0); count = {}; 
        use = [q for q, r in enumerate(rows) if s_use(r['name'])]; 
        for q in use: count[PLACE(rows[q]['name'])] = count.get(PLACE(rows[q]['name']), 0) + 1
        W = {q: count[PLACE(rows[q]['name'])] ** -.5 for q in use}
        def f(x): return np.concatenate([L(r_index(L, rows[q]), s.at(C[q], x)) * W[q] for q in use] + [(x[:n] - mid) * tie, x[n:] * free, 2 * np.maximum(0, np.abs(s.raw(C, x) - .5) - .5).ravel()])
        s.x = least_squares(f, np.r_[np.clip(mid, .02, .98), np.zeros(m)], method='trf', max_nfev=60).x; s.C = C
    def raw(s, c, x): n = len(P); c = np.atleast_2d(c); u = np.repeat(x[None, :n], len(c), 0); u[:, s.which] += c @ x[n:].reshape(len(s.names), len(s.which)) if s.names else 0; return u
    def at(s, c, x=None): return np.clip(s.raw(c, s.x if x is None else x)[0], 0, 1)
    def settings(s, r): return names(s.at([causes(r)[c] for c in s.names]))
def s_use(n): return n not in OUT
def r_index(L, r): return L.names.index(r['name'])
def left_out(L, rows, names, which, **k):
    """every place predicted from the others: {square: (loss, off)}"""
    o = {}
    for p in dict.fromkeys(PLACE(r['name']) for r in rows):
        law = Law(L, [r for r in rows if PLACE(r['name']) != p], names, which, **k)
        for r in rows:
            if PLACE(r['name']) == p: q = r_index(L, r); u = law.at([causes(r)[c] for c in names]); o[r['name']] = (float((L(q, u) ** 2).sum()), L.off(q, u))
    return o
def mean(o, i=0):
    """of the places, each counted once"""
    G = {}; [G.setdefault(PLACE(n), []).append(v[i]) for n, v in o.items() if s_use(n)]; return float(np.mean([np.mean(v) for v in G.values()]))
def rows_of(L, work): R = {r['name']: r for r in json.load(open(work + '/squares.json'))}; return [R[n] for n in L.names]
CHOSEN, TIE = (['dry', 'ice'], ['cut']), .8   # of laws that do equally well on places left out the one that stays nearest to what was known to be good in the Canyon
if __name__ == '__main__':
    W = sys.argv[1]; L = Learned(sys.argv[2:]); rows = rows_of(L, W); np.seterr(all='ignore'); u0 = unit(USUAL); usual = {r['name']: (float((L(q := r_index(L, r), u0) ** 2).sum()), L.off(q, u0)) for r in rows}; print('%-44s %.3f  %.3f' % ('left out: loss and off; settings of the Canyon', mean(usual), mean(usual, 1)))
    for c in ([], ['dry'], ['ice'], ['cold'], ['high'], ['beds'], ['basalt'], ['fire'], ['dry', 'ice'], ['beds', 'ice'], ['dry', 'high'], ['ice', 'high'], ['dry', 'ice', 'high']):
        for g in (['cut'], ['cut', 'loose'], P) if c else ([],): o = left_out(L, rows, c, g); print('%-44s %.3f  %.3f' % (' + '.join(c) + ' -> ' + (' '.join(g) if len(g) < 9 else 'all settings'), mean(o), mean(o, 1)))
    o = left_out(L, rows, *CHOSEN, tie=TIE); print('%-44s %.3f  %.3f' % ('dry + ice -> cut, the rest near the Canyon', mean(o), mean(o, 1))); l = Law(L, rows, *CHOSEN, tie=TIE); print('\nsquare           Canyon  left out  all known'); [print('%-16s %5.2f %8.2f %9.2f' % (r['name'], usual[r['name']][1], o[r['name']][1], L.off(r_index(L, r), unit(l.settings(r))))) for r in rows if s_use(r['name'])]
    a, d, i = (names(l.raw([c], l.x)[0]) for c in ([0, 0], [1, 0], [0, 1])); print('\nfor lib.rs:', ' '.join(f'{k.upper()} [{a[k]:.4g}, {d[k] / a[k]:.4g}, {i[k] / a[k]:.4g}]' for k in CHOSEN[1]), {k: round(v, 3) for k, v in a.items() if k not in CHOSEN[1]})
