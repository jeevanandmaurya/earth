"""The best that today's facts could do: colour copied from the most similar places in OTHER parts of the world (whole 10 degree blocks held out)."""
import numpy as np, facts, generate, examine as X; from scipy.spatial import cKDTree
W = generate.World(); L = W.land; kg = W.f['climate'].astype(int) - 1; rng = np.random.default_rng(1); yy, xx = np.nonzero(L); p = np.cos(np.radians(facts.lat()))[yy]; s = rng.choice(len(yy), 30000, p=p / p.sum(), replace=False); yy, xx = yy[s], xx[s]; fold = rng.integers(0, 5, 18 * 36)[yy // 100 * 36 + xx // 100]
Tm = np.stack([W.temp(m)[yy, xx] for m in range(0, 12, 3)], 1); hot = lambda a, n, k: np.eye(n, dtype=np.float32)[a[yy, xx]] * k; Y = np.stack([X.lab(X.target(i)[yy, xx]) for i in range(4)], 1); base = Y - Y.mean(0)
print('middle difference with one colour per season', round(float(np.median(np.linalg.norm(base, axis=-1))), 1), flush=True); F = []
for k, v in {'climate zone': [hot(kg, 31, 3)], '+ temperature': [Tm / 10], '+ height, relief, ice': [np.sqrt(np.maximum(W.f['height'][yy, xx], 0))[:, None] / 25, np.sqrt(W.f['relief'][yy, xx])[:, None] / 10, W.f['glacier'][yy, xx][:, None] * 4], '+ rock and zones': [hot(W.f['rock'].astype(int), 16, .7), hot((W.f['zone'] > 0).astype(int), 2, 1)], '+ soil table': [X.lab(W.soil[yy, xx]) / 15]}.items():
    F += v; Z = np.concatenate(F, 1).astype(np.float32); R = np.zeros_like(Y)
    for q in range(5):
        tr = np.nonzero(fold != q)[0]; te = np.nonzero(fold == q)[0]
        for c in np.array_split(te, 20): d = (Z[c] ** 2).sum(1)[:, None] + (Z[tr] ** 2).sum(1)[None] - 2 * Z[c] @ Z[tr].T; j = np.argpartition(d, 40, axis=1)[:, :40]; R[c] = Y[tr][j].mean(1)
    print(f'  {k:24s} middle {np.median(np.linalg.norm(R - Y, axis=-1)):5.1f}  explained {(1 - ((R - Y) ** 2).sum() / (base ** 2).sum()) * 100:4.0f} %', flush=True)
