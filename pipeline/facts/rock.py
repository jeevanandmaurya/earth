#!/usr/bin/env python3
"""rock.npz: shares of the 16 rock classes of GLiM (Hartmann & Moosdorf 2012), from the 250 m raster in which
the US Geological Survey published them: World Ecological Land Units 2015, public domain.

    python3 pipeline/facts/rock.py WORK_DIR facts/v1

WORK_DIR/elu.zip comes from https://www.sciencebase.gov/catalog/item/63c9d475d34e06fef14f3b22 (WorldEcologicalLandUnits2015data.zip,
1.7 GB). Every 250 m pixel carries a number; a table gives its rock. 48 x 48 pixels to a cell. 83.6 N to 56 S.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import struct, zipfile, numpy as np, rasterio
from concurrent.futures import ProcessPoolExecutor
from common import *
NAMES = ['', 'unconsolidated', 'siliciclastic', 'pyroclastic', 'mixed_sedimentary', 'carbonate', 'evaporite', 'acid_volcanic', 'intermediate_volcanic', 'basic_volcanic',
         'acid_plutonic', 'intermediate_plutonic', 'basic_plutonic', 'metamorphic', 'water', 'ice', 'undefined']      # Lit_Val 1 to 16. The table calls 14 'Unconsolidated Sediment' too; in GLiM's order it is water, and it lies on lakes
def table(f):                                     # pixel value -> rock number, and the names
    b = open(f, 'rb').read(); n, hl, rl = struct.unpack('<IHH', b[4:12]); at = {}; o = 1; p = 32
    while b[p] != 13: k = b[p:p + 11].split(b'\0')[0].decode(); at[k] = (o, b[p + 16]); o += b[p + 16]; p += 32
    r = np.frombuffer(b, np.uint8, n * rl, hl).reshape(n, rl); col = lambda k: [bytes(x).decode('latin1').strip() for x in r[:, at[k][0]:at[k][0] + at[k][1]]]
    v, l, name = np.array(col('Value'), int), np.array(col('Lit_Val'), int), col('EF_Lit_Des'); names = {}
    for a, c in zip(l, name): names.setdefault(int(a), {}).setdefault(c, 0); names[int(a)][c] += 1
    t = np.zeros(v.max() + 1, np.uint8); t[v] = l; return t, names
def strip(a):
    r0, f, t = a
    with rasterio.open(f) as d:
        top = round((90 - d.transform.f) * 480); y0 = r0 * 48 - top; o = np.zeros((25 * 48, 172800), np.uint8); a0, a1 = max(0, y0), min(d.height, y0 + 1200)
        if a1 > a0: x = d.read(1, window=((a0, a1), (0, 172800))); bad = (x < 0) | (x >= len(t)); x = np.where(bad, 0, x); o[a0 - y0:a1 - y0] = t[x]
    k = (np.arange(1200)[:, None] // 48 * W + np.arange(172800)[None] // 48) * 32 + o
    return r0, np.bincount(k.ravel(), minlength=25 * W * 32).reshape(25, W, 32).astype(np.uint16)
if __name__ == '__main__':
    work, dst = sys.argv[1:3]; f = work + '/x/globalelus_query/World_Ecological_2015.tif'
    if not os.path.exists(f): zipfile.ZipFile(work + '/elu.zip').extractall(work + '/x')
    t, names = table(f + '.vat.dbf'); print('rock numbers', names, flush=True)
    with rasterio.open(f) as d: print(d.profile); assert abs(d.transform.c + 180) < .002 and d.width == 172800
    n = np.zeros((H, W, 32), np.uint16)
    with ProcessPoolExecutor(3) as e:
        for r0, x in e.map(strip, [(r, f, t) for r in range(0, H, 25)]): n[r0:r0 + 25] = x
    np.save(work + '/rock_counts.npy', n); land = land_mask(); used = [i for i in range(1, 32) if n[..., i].any()]; label = [max(names[i], key=names[i].get) for i in used]; short = [NAMES[i] for i in used]
    c = n[..., used].astype(np.float32); tot = c.sum(-1); ok = (tot > 0) & land; s = np.where(ok[..., None], np.round(c / np.maximum(tot, 1)[..., None] * 250), 255).astype(np.uint8); rock = np.where(ok, c.argmax(-1), 255).astype(np.uint8)
    np.savez_compressed(dst + '/rock.npz', rock=rock, share=s.transpose(2, 0, 1), mapped=np.where(land, np.round(tot / 2304 * 250), 255).astype(np.uint8), classes=np.array(short), source_names=np.array(label), scale=np.float32(1 / 250), nodata=np.uint8(255))
    print('rock.npz', os.path.getsize(dst + '/rock.npz') / 1e6, 'MB')
