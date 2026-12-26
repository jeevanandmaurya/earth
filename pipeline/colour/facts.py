"""World facts and definitions for land colour, on the 0.1 degree grid (row 0 north). Nothing here comes from a satellite picture."""
import gzip, json, os, numpy as np
ROOT = os.path.join(os.path.dirname(__file__), '..', '..'); W, H = 3600, 1800
def undelta(b): return np.cumsum(b.reshape(H, W), axis=1, dtype=np.int64)
def base():
    b = np.frombuffer(gzip.open(f'{ROOT}/web/assets/base.bin').read(), np.uint8); n = W * H; o = 0
    def i16(o): return undelta((b[o:o + n].astype(np.uint16) | b[o + n:o + 2 * n].astype(np.uint16) << 8).view(np.int16)).astype(np.int16)
    def u8(o): return undelta(b[o:o + n]).astype(np.uint8)
    v = i16(0).astype(np.float32); f = dict(height=np.sign(v) * v * v / 64, relief=(u8(2 * n).astype(np.float32) / 6) ** 2, climate=u8(3 * n), level=i16(4 * n)); o = 6 * n
    f['temp0'] = b[o:o + 12 * 360 * 180].view(np.int8).reshape(12, 180, 360).astype(np.float32) / 2; o += 12 * 360 * 180
    r = u8(o); f['rock'] = r & 15; f['ice_age'] = r >> 4 & 1; f['zone'] = u8(o + n); f['glacier'] = u8(o + 2 * n) / 248.; return f
def tree(): return json.load(open(f'{ROOT}/web/assets/earth.json', encoding='utf8'))
def lat(): return 89.95 - np.arange(H) * .1
def lon(): return -179.95 + np.arange(W) * .1
