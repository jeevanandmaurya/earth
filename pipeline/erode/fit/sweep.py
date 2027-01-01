"""python sweep.py WORK OUT.npz [N] [seed]: carves every sample square with N combinations of settings, spread evenly over B, and keeps what look() measures. law.py learns from it how each measure follows the settings, so that a law can be tried without carving."""
import sys, time; from squares import *; from concurrent.futures import ThreadPoolExecutor; from scipy.stats import qmc
B = dict(cut=(18, 420), creep=(.05, .6), loose=(.28, 1), rough=(.015, .5), fill=(.15, .9), stand=(.3, 3), bed=(1, 5), thin=(.02, .4), slack=(1.5, 15), hold=(.55, 1)); FIX = dict(fine=0, soft=0, t1=6, t2=6, t3=6, turns=6)
names = lambda u: {k: float(a * (b / a) ** v) for (k, (a, b)), v in zip(B.items(), u)}
def vector(q): return np.concatenate([q['size'], q['slope'], q['wide'], q['sharp'], [q['where'], q['same']]])   # 5 + 4 + 4 + 5 + 2
if __name__ == '__main__':
    W, OUT, n, seed = sys.argv[1], sys.argv[2], int((sys.argv[3:] + [300])[0]), int((sys.argv[4:] + [1])[0]); S = [s for s in load(W, most=67) if s.ok.mean() > .1]; U = qmc.Sobol(len(B), seed=seed).random(n); t0 = time.time(); cv2.setNumThreads(1)
    def one(a): s, u = a; return vector(s.score(s.carve({**FIX, **names(u)})))
    with ThreadPoolExecutor(int(os.environ.get('JOBS', 4))) as ex: R = list(ex.map(one, [(s, u) for u in U for s in S]))
    np.savez(OUT, U=U, R=np.array(R).reshape(n, len(S), -1), T=np.array([vector({**s.truth, 'where': 1, 'same': 1}) for s in S]), names=[s.name for s in S]); print('%d x %d in %.0f s' % (n, len(S), time.time() - t0))
