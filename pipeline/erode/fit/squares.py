"""The sample squares, what the app's map knows of them (squares.mjs), and how like the real ground a carved one is.
As score.py: height in shapes of 40 to 640 m, whether valleys (+) or ridges are sharp, slopes, where it is rough, and agreement at the same place. Glaciers, sand and lakes are left out of every number, as the water is not at work there."""
import numpy as np, cv2, json, zlib, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); EXE = os.environ.get('ERODE') or HERE + '/../target/release/erode'; N, D, M, PER = 768, 28.75, 111195., 240; SIZES = (40, 80, 160, 320, 640); E = 32
bl = lambda h, s: cv2.GaussianBlur(h, (0, 0), s)
def unpack(path, lo): b = np.frombuffer(zlib.decompress(open(path, 'rb').read()), np.uint8).reshape(2, N, N).astype(np.int64); d = b[0] + 256 * b[1]; d[:, 0] = np.cumsum(d[:, 0]); return (lo + .25 * (np.cumsum(d, axis=1) % 65536)).astype(np.float32)
class Square:
    """r: an entry of squares.json. most: keep so many known cells a side around the middle, to be quicker (far north a cell is narrow and a square has many)"""
    def __init__(s, work, r, most=0):
        s.work, s.r, s.name = work, r, r['name']; f = (np.arange(N) - (N - 1) / 2) * D / M; s.lat = r['la'] - f; s.lon = r['lo'] + f / np.cos(np.radians(r['la'])); s.real = unpack(f"{HERE}/samples/{s.name}.bin", r['lo_m']); n = s.n = r['n']
        s.known = np.fromfile(f'{work}/{s.name}.f32', np.float32).reshape(n, n); may = np.fromfile(f'{work}/{s.name}.may.f32', np.float32).reshape(n, n); s.key = s.name; q = s.real
        if most and n > most:
            a = (n - most) // 2; R = np.fromfile(f'{work}/{s.name}.riv.f32', np.float32).reshape(-1, 4); g = R[:, 0] > -1e8; R[g, 0] -= a * M / PER * r['squeeze']; R[g, 1] -= a * M / PER; n = s.n = most; s.r = {**r, 'x0': r['x0'] + a, 'y0': r['y0'] + a}; s.known = s.known[a:a + n, a:a + n].copy(); may = may[a:a + n, a:a + n].copy(); s.key = s.name + '.part'
            for k, v in (('', s.known), ('.may', may), ('.riv', R)): v.tofile(f'{work}/{s.key}{k}.f32')
        lake = cv2.dilate(((cv2.dilate(q, np.ones((3, 3))) - cv2.erode(q, np.ones((3, 3)))) < .01).astype(np.uint8), np.ones((5, 5))) > 0
        i = np.ones((n, n), np.float32); i[:8] = i[-8:] = i[:, :8] = i[:, -8:] = 0; s.ok = ((s.on(may) > .5) & (s.on(i) > .99) & ~lake)[E:-E, E:-E]; s.truth = s.look(s.real); s.file = [f'{work}/{s.key}.f32', str(n), f'{work}/{s.key}.riv.f32']
    def on(s, g):
        """a grid that covers the known cells, any times finer, on the cells of the real square"""
        k = g.shape[0] // s.n; x, y = np.meshgrid(((s.lon + 180) * PER - s.r['x0']) * k - .5, ((90 - s.lat) * PER - s.r['y0']) * k - .5); return cv2.remap(g, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC if k > 1 else cv2.INTER_LINEAR)
    def look(s, h):
        b = [bl(h, 2 ** k * .7) for k in range(-1, 5)]; c = [(b[k] - b[k + 1])[E:-E, E:-E] for k in range(5)]; B = [v[s.ok] for v in c]; B = [v - v.mean() for v in B]; sk = [float((v ** 3).mean() / ((v ** 2).mean() ** 1.5 + 1e-9)) for v in B]
        gy, gx = np.gradient(h, D); sl = np.hypot(gx, gy)[E:-E, E:-E][s.ok]; gy, gx = np.gradient(bl(h, 2.), D); wide = np.hypot(gx, gy)[E:-E, E:-E][s.ok]
        r = (h - bl(h, 11))[E:-E, E:-E] * s.ok; n = r.shape[0] // 32 * 32; R = np.sqrt((r[:n, :n] ** 2).reshape(n // 32, 32, n // 32, 32).mean((1, 3))); return dict(size=np.array([v.std() for v in B]), sharp=np.array(sk), slope=np.percentile(sl, [10, 50, 90, 98]), wide=np.percentile(wide, [10, 50, 90, 98]), rough=R, r=r)
    def carve(s, p, steps=4):
        o = f'{s.work}/{s.key}.{os.getpid()}.{id(p)}.out'; subprocess.run([EXE, *s.file, o, str(steps), f"d={M / PER}", f"squeeze={s.r['squeeze']}", f"dry={s.r['dry']}", f"ice={s.r['ice']}", f"x0={s.r['x0']}", f"y0={s.r['y0']}", f"may={s.work}/{s.key}.may.f32"] + [f'{a}={b}' for a, b in p.items()], stdout=subprocess.DEVNULL, check=True); h = np.fromfile(o, np.float32); os.remove(o); return s.on(h.reshape(s.n << steps, s.n << steps))
    def score(s, h):
        q, t = s.look(h), s.truth; c = lambda a, b: float(np.corrcoef(a.ravel(), b.ravel())[0, 1]); q['where'] = c(np.log(q['rough'] + 1), np.log(t['rough'] + 1)); q['same'] = c(q['r'], t['r']); return q
def load(work, names=None, most=0): return [Square(work, r, most) for r in json.load(open(work + '/squares.json')) if not names or r['name'] in names]
