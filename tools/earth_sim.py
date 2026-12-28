"""The generated Earth from Python: pictures, depth, classes and a vehicle. Start `node tools/sim.mjs` first. Needs numpy only.

    from earth_sim import Earth, DriveEnv
    e = Earth()
    e.look(lat=48.8606, lon=2.3376, up=1.7, heading=90, fov=70, time='2026-06-10T10:00:00Z')
    f = e.frame()                      # f['rgb'] (h, w, 3), f['depth'] metres, f['labels'] class numbers, f['camera']
    p = points(f)                      # (h, w, 3) metres east, north, up of the camera

    env = DriveEnv(lat=51.5007, lon=-0.1246)          # reset() -> observation, info; step([gas, steer]) as in Gymnasium
"""
import io, json, urllib.error, urllib.request, zipfile
import numpy as np


class Earth:
    def __init__(self, url='http://127.0.0.1:8765', timeout=300):
        self.url, self.timeout = url, timeout

    def ask(self, what, **a):
        q = urllib.request.Request(f'{self.url}/{what}', json.dumps(a).encode(), {'content-type': 'application/json'})
        try:
            with urllib.request.urlopen(q, timeout=self.timeout) as r:
                b = r.read()
                return b if r.headers['content-type'] == 'application/zip' else json.loads(b)
        except urllib.error.HTTPError as e:
            raise RuntimeError(json.loads(e.read())['error']) from None

    def look(self, **a): return self.ask('look', **a)
    def size(self, width, height): return self.ask('size', width=width, height=height)
    def vehicle(self, **a): return self.ask('vehicle', **a)
    def step(self, gas=0., steer=0., hand=False, dt=.05): return self.ask('step', gas=float(gas), steer=float(steer), hand=bool(hand), dt=dt)
    def classes(self): return {c['name']: c['id'] for c in self.ask('classes')}
    def record(self, points, folder='frames', **a): return self.ask('record', points=points, folder=folder, **a)

    def frame(self, depth=True, labels=True, settle=20):
        with zipfile.ZipFile(io.BytesIO(self.ask('frame', depth=depth, labels=labels, settle=settle))) as z:
            o = {n[:-4]: np.load(io.BytesIO(z.read(n)), allow_pickle=False) for n in z.namelist() if n.endswith('.npy')}
            o['camera'] = json.loads(z.read('camera.json'))
        return o


def points(f):
    """every pixel as metres east, north and up of the camera; the sky is infinitely far"""
    c, d = f['camera'], f['depth']
    y, x = np.mgrid[:c['height'], :c['width']] + .5
    ray = np.stack([(x - c['cx']) / c['fx'], (y - c['cy']) / c['fy'], np.ones_like(x)], -1) @ np.array(c['axes_enu'])
    with np.errstate(invalid='ignore'):
        return ray * d[..., None]


class DriveEnv:
    """Keep a car moving on the street without touching anything. Action: [gas -1..1, steer -1 (right)..1 (left)]. Same calls as a Gymnasium environment."""

    def __init__(self, lat, lon, time='2026-06-10T10:00:00Z', earth=None, dt=.1, limit=600, picture=True, settle=4):
        self.e, self.start, self.dt, self.limit, self.picture, self.settle = earth or Earth(), dict(lat=lat, lon=lon, time=time), dt, limit, picture, settle

    def see(self, s):
        return dict(state=s, **(self.e.frame(settle=self.settle) if self.picture else {}))

    def reset(self, seed=None, options=None):
        self.n = 0
        s = self.e.vehicle(**{**self.start, **(options or {})})
        return self.see(s), s

    def step(self, action):
        self.n += 1
        s = self.e.step(gas=action[0], steer=action[1], dt=self.dt)
        r, off = s['road'], s['road'] is None or s['road']['away'] > s['road']['half_width'] + 3
        reward = s['speed'] * self.dt * (.0 if off else max(0., 1 - r['away'] / (r['half_width'] + 3))) - 5 * (s['hit'] > 1)
        return self.see(s), reward, bool(off or s['hit'] > 4), self.n >= self.limit, s
