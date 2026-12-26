"""Shared by the programs in pipeline/facts: the grid, the project's own land, fetching, pictures."""
import gzip, os, time, urllib.request
import numpy as np
W, H = 3600, 1800
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')

def _base(): return np.frombuffer(gzip.decompress(open(ROOT + '/web/assets/base.bin', 'rb').read()), np.uint8)
def _u16(b, o): return np.cumsum((b[o:o + W * H].astype(np.uint16) | b[o + W * H:o + 2 * W * H].astype(np.uint16) << 8).reshape(H, W), 1, dtype=np.uint16).astype(np.int16)
def base_height():                                # height in metres of web/assets/base.bin (docs/DATA.md, Layout)
    v = _u16(_base(), 0).astype(np.float32); return np.sign(v) * (v / 8) ** 2
def project_land(): return (base_height() > 0) | (_u16(_base(), 4 * W * H) == -32000)      # above the sea, or a dry basin below it

def grow(m, n=1):                                 # n cells larger on every side, round the date line
    for _ in range(n):
        q = m | np.roll(m, 1, 1) | np.roll(m, -1, 1); p = q.copy(); p[1:] |= q[:-1]; p[:-1] |= q[1:]; m = p
    return m

def cover_land():                                 # cells where WorldCover saw anything but water; needs facts/v1/cover.npz
    f = ROOT + '/facts/v1/cover.npz'
    if not os.path.exists(f): raise SystemExit('run cover.py first: the land mask needs cover.npz')
    s = np.load(f)['share']; dry = np.delete(s, 7, 0); return ((dry > 0) & (dry < 255)).any(0)
def land_mask():                                  # where facts are kept: land of the project or of WorldCover, and every cell next to it
    return grow(project_land() | cover_land())

def get(url, tries=6, timeout=180, data=None, headers={}):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=timeout) as r:
                n = r.headers.get('Content-Length'); b = r.read()
            if n is None or len(b) == int(n): return b
            err = 'cut off'
        except urllib.error.HTTPError as e:
            err = e
            if e.code == 404: raise
        except Exception as e: err = e
        time.sleep(2 ** i)
    raise RuntimeError(f'{url.split("?")[0]}: {err}')

def cell(lat, lon): return min(H - 1, int((90 - lat) * 10)), int((lon + 180) * 10) % W
