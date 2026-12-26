"""First comparison: colour generated from today's facts and definitions against the satellite pictures."""
import numpy as np, facts, generate, examine as X; from PIL import Image
W = generate.World(); L = W.land; w = np.repeat(np.cos(np.radians(facts.lat())).astype(np.float32)[:, None], facts.W, 1); kg = W.f['climate'].astype(int) - 1; E = np.zeros((facts.H, facts.W), np.float32); T0 = np.zeros((facts.H, facts.W, 3), np.float32); G0 = T0.copy(); P = []; sm = lambda a: np.asarray(Image.fromarray(a).resize((900, 450), Image.BOX)); wl = w[L]
for i, m in enumerate(X.MONTH):
    t = X.target(i); g = W.colour(m); q = [np.average(v[L], axis=0, weights=wl) for v in (t, g)]; a = X.lab(t); b = X.lab(g); d = np.linalg.norm(a - b, axis=-1); E += d / 4; T0 += a / 4; G0 += b / 4; dl = np.abs(b - a)[..., 0]; dc = np.linalg.norm((b - a)[..., 1:], axis=-1)
    print(X.NAME[i], 'mean satellite', q[0].round(3), 'generated', q[1].round(3), '| difference: middle', round(float(X.wmed(d[L], wl)), 1), 'lightness', round(float(X.wmed(dl[L], wl)), 1), 'tint', round(float(X.wmed(dc[L], wl)), 1), flush=True)
    if i in (0, 2):
        for v in (t, g): u = (X.srgb(v) * 255).clip(0, 255).astype(np.uint8); u[~L] = (12, 24, 48); P.append(sm(u))
    del t, g, a, b, d, dl, dc
Image.fromarray(np.concatenate([np.concatenate(P[:2], 0), np.concatenate(P[2:], 0)], 1)).save(X.OUT + '/first_compare.png')
h = np.clip(E / 40, 0, 1); hm = (np.stack([np.clip(h * 2, 0, 1), np.clip(2 - h * 2, 0, 1) * .8, .15 * (1 - h)], -1) * 255).astype(np.uint8); hm[~L] = (12, 24, 48); Image.fromarray(np.asarray(Image.fromarray(hm).resize((1500, 750), Image.BOX))).save(X.OUT + '/first_error.png')
print('by climate, mean of 4 seasons: zone, share of land %, difference, satellite Lab, generated Lab')
for k, c in enumerate(W.codes):
    m = L & (kg == k)
    if m.sum() > 3000: print(f'{c:4s}{w[m].sum() / wl.sum() * 100:5.1f}{np.average(E[m], weights=w[m]):6.1f}', np.average(T0[m], axis=0, weights=w[m]).round(0), np.average(G0[m], axis=0, weights=w[m]).round(0))
