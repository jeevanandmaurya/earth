"""python unseen.py WORK SWEEP.npz ...: the judgement of law.py once more by really carving: every place with a law that was learned without it"""
import sys; from law import *; from concurrent.futures import ThreadPoolExecutor
if __name__ == '__main__':
    W = sys.argv[1]; L = Learned(sys.argv[2:]); rows = rows_of(L, W); np.seterr(all='ignore'); cv2.setNumThreads(1); S = [s for s in load(W, most=67) if s_use(s.name) and s.name in L.names]; laws = {p: Law(L, [r for r in rows if PLACE(r['name']) != p], *CHOSEN, tie=TIE) for p in {PLACE(s.name) for s in S}}
    def one(a): s, p = a; e = measured(s.name, vector(s.score(s.carve(p))), vector({**s.truth, 'where': 1, 'same': 1})); return float((e ** 2).sum()), off(s.name, e)
    with ThreadPoolExecutor(os.cpu_count()) as ex: a = list(ex.map(one, [(s, USUAL) for s in S])); b = list(ex.map(one, [(s, laws[PLACE(s.name)].settings(s.r)) for s in S]))
    for s, u, v in zip(S, a, b): print('%-16s %3.0f %% -> %3.0f %%' % (s.name, 100 * u[1], 100 * v[1]))
    for k, o in (('settings of the Canyon', a), ('left out', b)): o = {s.name: v for s, v in zip(S, o)}; print('%-24s loss %.3f, off %.1f %%' % (k, mean(o), 100 * mean(o, 1)))
