// PILOT. Reads what roads.c wrote: junctions and lines of one map cell, regenerated step by step. Whole numbers only, so every browser gets the same roads.
// The adaptive bit reader is the one of web/src/places.js.
const TURN = 4096, NL = 16, LEN = 0, SIDE = 640, DEG = 3400, CLS = 3520, REF = 3600, GAP = 3700, RANK = 3800, SEC = 3840, ROOT = 5000, XY = 5100, MORE = 6500, FIRST = NL;
const L = [9, 16, 24, 34, 48, 68, 96, 136, 192, 272, 384, 543, 768, 1086, 1536, 3072], DT = Int32Array.from({ length: 64 }, (_, i) => Math.floor(327680 / (10 * i + 12)));
const CO = new Int32Array(TURN), SI = new Int32Array(TURN); { let c = 1, s = 0; const a = 2 * 3.14159265358979323846 / TURN, a2 = a * a, cd = 1 - a2 / 2 + a2 * a2 / 24 - a2 * a2 * a2 / 720, sd = a * (1 - a2 / 6 + a2 * a2 / 120); for (let i = 0; i < TURN; i++) { CO[i] = Math.floor(c * 65536 + .5); SI[i] = Math.floor(s * 65536 + .5); const x = c * cd - s * sd; s = s * cd + c * sd; c = x; } }
export const steps = side => L.map(l => Math.max(1, Math.floor(side * TURN / (6.283185307179586 * l) + .5)));
class Bits {
  constructor(src, start) { this.a = start.slice(); this.src = src; this.pos = 1; this.range = 0x7FFFFFFF; this.code = 0; for (let i = 0; i < 4; i++) this.code = this.code << 8 | src[this.pos++]; }
  bit(c) { const v = this.a[c]; let q = v >>> 16, n = v & 65535, y; const p = q >> 4, b = (this.range >> 12) * (p < 1 ? 1 : p); if (this.code < b) { this.range = b; y = 1; q += ((65535 - q) * DT[n]) >> 15; } else { this.code -= b; this.range -= b; y = 0; q += (-q * DT[n]) >> 15; } while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.pos++]; } if (n < 60) n++; this.a[c] = (q << 16 | n) >>> 0; return y; }
  raw(k) { let v = 0; while (k--) { const b = (this.range >> 12) * 2048; let y; if (this.code < b) { this.range = b; y = 1; } else { this.code -= b; this.range -= b; y = 0; } while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.pos++]; } v = v * 2 + y; } return v; }
  tree(c, bits) { let nd = 1; for (let b = 0; b < bits; b++) nd = nd * 2 + this.bit(c + nd); return nd - (1 << bits); }
  num(c, sg) { if (!this.bit(c)) return 0; const neg = this.bit(c + 1 + sg); let k = 0, u = 1; while (k < 11 && this.bit(c + 4 + k)) k++; for (let b = k - 1; b >= 0; b--) u = u * 2 + (b === k - 1 ? this.bit(c + 16 + k) : this.raw(1)); return neg ? -u : u; }
}
const lg = v => v ? 32 - Math.clz32(v) : 0, bucket = v => v === 0 ? 0 : v === 1 ? 1 : v === -1 ? 2 : v > 0 ? 3 : 4, SG = [0, 1, 2, 1, 2, 0], sgn = v => v > 0 ? 1 : v < 0 ? 2 : 0;
/** src: the bytes of a cell, W x H: its size in units. -> { x, y: junctions; lines: [{ a, b, cl, ref, gap, p: [x, y, x, y ...] }] } in units from the south-west corner */
export function cell(src, start, W, H, mode = 1, ST = steps(12)) {
  const r = new Bits(src, start), bx = lg((W / 8 | 0) + 1), by = lg((H / 8 | 0) + 1), X = [], Y = [], hd = [], open = [], IN = [], lines = [], mtf = []; let refs = 0, free = []; /* junctions that still wait for a line, in the order they were made */
  const node = (x, y, h, o, i) => { X.push(x); Y.push(y); hd.push(h); open.push(o); IN.push(i); if (o) free.push(X.length - 1); return X.length - 1; };
  while (r.bit(ROOT)) {
    const x0 = r.raw(bx) * 8, y0 = r.raw(by) * 8; let d = r.tree(DEG, 3); if (d === 7) d += r.raw(5); const stack = [node(x0, y0, 0, d, null)];
    while (stack.length) {
      const v = stack[stack.length - 1]; if (!open[v]) { stack.pop(); continue; } open[v]--; const i = IN[v], ic = i ? i.cl : 5, ir = i ? i.ref : 0, ig = i ? i.gap : 0, cl = r.tree(CLS + ic * 8, 3); let rf = ir;
      if (!r.bit(REF + (ir === 0 ? 2 : 0) + (ic !== cl ? 1 : 0))) { if (ir && r.bit(REF + 4)) rf = 0; else if (r.bit(REF + 5)) mtf.unshift(rf = ++refs); else { const k = r.num(REF + 8, 0); rf = mtf.splice(k, 1)[0]; mtf.unshift(rf); } }
      const gap = r.tree(GAP + (ig * 5 + cl) * 8, 3); let cx = X[v], cy = Y[v], h = hd[v], have; const p = [cx, cy];
      if (mode === 0 || r.bit(MORE + 8)) { let gx = cx + 4 >> 3, gy = cy + 4 >> 3, p1 = 0, p2 = 0, n = 0; while (r.bit(MORE + (n ? 1 : 0))) { const c1 = Math.min(7, lg(Math.abs(p1))), c2 = Math.min(4, lg(Math.abs(p2))), dx = r.num(XY + c1 * 28, sgn(p1)), dy = r.num(XY + 256 + (c2 * 8 + Math.min(7, lg(Math.abs(dx)))) * 28, sgn(p2)); gx += p1 = dx; gy += p2 = dy; p.push(gx * 8, gy * 8); n++; } cx = gx * 8; cy = gy * 8; have = r.bit(MORE + 2); }
      else {
        const LC = mode === 3 && cl >= 3 ? 7000 : LEN; let pj = FIRST, pv = 5, first = true; for (;;) {
          const j = r.tree(LC + pj * 32, 5); if (j === NL || j === NL + 1) { have = j - NL; break; } if (j === NL + 2) { h = h + r.tree(SEC + 256, 7) * 32 & TURN - 1; pv = 0; continue; }
          if (first) { h += mode === 2 ? r.tree(SEC + 64, 7) * 32 : r.tree(SEC, 4) * 256; first = false; } const n = r.num(SIDE + (j * 6 + pv) * 28, SG[pv]), k = h + n * ST[j] & TURN - 1, x = cx, y = cy; cx += L[j] * CO[k] + 32768 >> 16; cy += L[j] * SI[k] + 32768 >> 16;
          if (mode === 2) { h = h + 2 * n * ST[j] & TURN - 1; if (n) { const t = n * ST[j] / TURN * 6.283185307179586, q = -Math.tan(t); const ex = cx - x, ey = cy - y; for (let i = 1; i < 6; i++) { const u = i / 6, s = q * u * (1 - u); p.push(x + ex * u - ey * s, y + ey * u + ex * s); } } } else h = k; p.push(cx, cy); pv = bucket(n); pj = j;
        }
      }
      const line = { a: v, b: 0, cl, ref: rf, gap, p }; lines.push(line);
      if (have) { let k = r.num(RANK, 0), w = -1, D = -1; if (free.length > 64) free = free.filter(q => open[q]); for (; k >= 0; k--) { let bd = Infinity, bw = -1; for (const q of free) if (open[q]) { const e = (X[q] - cx) ** 2 + (Y[q] - cy) ** 2; if (e < bd && (e > D || e === D && q > w)) { bd = e; bw = q; } } D = bd; w = bw; } line.b = w; open[w]--; p.push(X[w], Y[w]); }
      else { let d = r.tree(DEG + 8 + cl * 8, 3); if (d === 7) d += r.raw(5); stack.push(line.b = node(cx, cy, h & TURN - 1, d, line)); }
    }
  }
  return { x: X, y: Y, lines, refs };
}
