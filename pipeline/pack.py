"""Group 3x3 tiles into one request: web/assets/packs/X_Y.bin
   u32 count, then count x (u8 tx, u8 ty, u16 0, u32 binOffset, u32 binLen, u32 webpOffset, u32 webpLen), then payload."""
import sys, os, struct
A = sys.argv[1]; os.makedirs(A + '/packs', exist_ok=True)
for f in os.listdir(A + '/packs'): os.remove(f'{A}/packs/{f}')
n = 0
for py in range(8):
    for px in range(16):
        e = []
        for ty in range(py * 3, py * 3 + 3):
            for tx in range(px * 3, px * 3 + 3):
                if os.path.exists(f'{A}/tiles/{tx}_{ty}.bin'): e.append((tx, ty, open(f'{A}/tiles/{tx}_{ty}.bin', 'rb').read(), open(f'{A}/tiles/{tx}_{ty}.webp', 'rb').read()))
        if not e: continue
        o = 4 + 20 * len(e); head = struct.pack('<I', len(e)); body = b''
        for tx, ty, b, w in e:
            head += struct.pack('<BBHIIII', tx, ty, 0, o + len(body), len(b), o + len(body) + len(b), len(w)); body += b + w
        open(f'{A}/packs/{px}_{py}.bin', 'wb').write(head + body); n += 1
print('packs', n)
