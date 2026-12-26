// Reads patterns.bin: which street type, direction and building type every square of the world has. Encoder: pipeline/towns_pattern/pack.c and write.py; changing one means changing both.
// Whole numbers only in the reader, so every browser gets the same towns.
import { PARAM, HOUSE } from './townplan.js';
const MODE = 0, EQA = 256, EQB = 288, META = 320, MEMB = 1344, DIR = 1856, B_EQA = 2112, B_EQB = 2144, B_META = 2176, B_MEMB = 2688, NCTX = 3200, DT = Int32Array.from({ length: 256 }, (_, i) => Math.floor(655360 / (10 * i + 16)));
const unzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
class Bits {
  constructor(src, start, sure, lim) { this.p = start.slice(); this.n = sure.slice(); this.lim = lim; this.src = src; this.i = 1; this.range = 0xFFFFFFFF; this.code = 0; for (let k = 0; k < 4; k++) this.code = (this.code * 256 + this.next()) >>> 0; }
  next() { return this.i < this.src.length ? this.src[this.i++] : 0; }
  bit(k) { const q = this.p[k]; let p = q >>> 1; if (p < 32) p = 32; if (p > 32736) p = 32736; const b = (this.range >>> 15) * p; let y; if (this.code < b) { this.range = b; y = 1; } else { this.code -= b; this.range -= b; y = 0; } while (this.range < 16777216) { this.range = this.range * 256 >>> 0; this.code = (this.code * 256 + this.next()) >>> 0; }
    this.p[k] = q + Math.floor((y ? 65535 - q : -q) * DT[this.n[k]] / 65536); if (this.n[k] < this.lim) this.n[k]++; return y; }
  tree(base, bits) { let m = 1; for (let i = 0; i < bits; i++) m = m * 2 + this.bit(base + m); return m - (1 << bits); }
}
/** what is known about a square: 0 guessed from its neighbours, 1 measured (one pattern), 2 measured (four patterns), 3 badly mapped there and filled from similar towns */
export const SOURCE = ['guessed', 'measured', 'measured in four parts', 'filled'];
export class Patterns {
  static async open(b) {
    const d = new DataView(b.buffer, b.byteOffset), P = new Patterns(); if (d.getUint32(0, true) !== 0x31505754) throw Error('not a pattern file'); const n = d.getUint32(4, true), h = await unzip(b.subarray(8, 8 + n)), v = new DataView(h.buffer); let o = 0; const u8 = () => h[o++], f32 = () => (o += 4, v.getFloat32(o - 4, true));
    P.b = b; P.kb = u8(); P.kbb = u8(); P.lim = u8(); P.least = u8(); const K = 1 << P.kb, KB = 1 << P.kbb;
    const table = (names, K) => { const lo = names.map(f32), hi = names.map(f32), out = Array.from({ length: K }, () => ({})); names.forEach((k, j) => { for (let i = 0; i < K; i++) out[i][k] = lo[j] + (hi[j] - lo[j]) * h[o++] / 255; }); return out; };
    P.streets = table([...PARAM, 'lev'], K); for (const t of P.streets) { t.lev = Math.round(t.lev); t.a = Math.exp(t.a); t.b = Math.exp(t.b); t.d = t.d < 100 ? 0 : t.d; } P.houses = table([...HOUSE, 'high'], KB); P.houses.forEach(t => { t.high = Math.exp(t.high); });
    P.start = new Uint16Array(NCTX); for (let i = 0; i < NCTX; i++) P.start[i] = h[o + i] * 257; P.sure = h.slice(o + NCTX, o + 2 * NCTX); o += 2 * NCTX; P.at = new Uint32Array(2049); P.at[0] = 8 + n; for (let i = 0; i < 2048; i++) { P.at[i + 1] = P.at[i] + v.getUint16(o + i * 2, true); } return P;
  }
  /** one tile (column + row * 64 of 256 x 256 squares); g: built-up class of its squares, places.bin (`tile` of places.js) -> { t, th: 512 x 512 street types and directions (1/32 half turn), mode, b: 256 x 256 source and building type } */
  tile(i, g) {
    const { kb, kbb, streets, least } = this, mb = kb - 4, mbb = kbb - 4, T = new Uint8Array(262144), TH = new Uint8Array(262144), mode = new Uint8Array(65536).fill(255), BT = new Uint8Array(65536), out = { t: T, th: TH, mode, b: BT }; if (this.at[i] === this.at[i + 1]) return out; const c = new Bits(this.b.subarray(this.at[i], this.at[i + 1]), this.start, this.sure, this.lim), LEV = streets.map(s => s.lev);
    let last = 0, hit = 1, blast = 0, bhit = 1; const has = (x, y) => x >= 0 && y >= 0 && x < 256 && mode[y * 256 + x] !== 255, ft = (x, y) => T[y * 512 + x] * 256 + TH[y * 512 + x], cls = m => m === 0 ? 0 : m === 2 ? 2 : 1;
    const unit = (A, U, fine, far, gc) => {
      const at = A >> 8, ut = U >> 8, two = at !== ut ? 1 : 0; let t; if (c.bit(EQA + fine * 8 + hit * 4 + far * 2 + 1 - two)) t = at; else if (two && c.bit(EQB + fine * 2 + hit)) t = ut; else { const ma = at >> mb, me = c.tree(META + (gc * 17 + ma) * 16, 4); t = me << mb | c.tree(MEMB + (me * 2 + (me === ma ? 1 : 0)) * 16, mb); } hit = t === at ? 1 : 0;
      const L = LEV[t]; if (!L) return t * 256 + (A & 255); const st = 32 / L, li = L === 32 ? 0 : L === 16 ? 1 : 2, P = (t === at ? A : t === ut ? U : A) & 255, pr = Math.floor((P + st / 2) / st) % L; return t * 256 + (c.tree(DIR + (li * 2 + (t === at || t === ut ? 1 : 0)) * 32, 5 - li) + pr) % L * st;
    };
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const z = y * 256 + x, G = g[z]; if (G < least) continue; const l = has(x - 1, y), u = has(x, y - 1), far = !l && !u ? 1 : 0; let A = -1;
      if (l) A = ft(x * 2 - 1, y * 2); else if (u) A = ft(x * 2, y * 2 - 1); else { for (let r = 1; r <= 6 && A < 0; r++) { for (let d = -r; d <= r && A < 0; d++) if (has(x + d, y - r)) A = ft((x + d) * 2, (y - r) * 2 + 1); for (let d = r - 1; d >= 0 && A < 0; d--) if (has(x - r, y - d)) A = ft((x - r) * 2 + 1, (y - d) * 2); } if (A < 0) A = last; }
      const U = u ? ft(x * 2, y * 2 - 1) : A, gc = G < 4 ? 0 : G < 6 ? 1 : 2, m = c.tree(MODE + ((Math.min(8, G) - 2) * 9 + (l ? cls(mode[z - 1]) : 0) * 3 + (u ? cls(mode[z - 256]) : 0)) * 4, 2); mode[z] = m; let r;
      if (m === 0) r = [A, A, A, A]; else if (m !== 2) { const b = unit(A, U, 0, far, gc); r = [b, b, b, b]; last = b; } else { r = []; for (let q = 0; q < 4; q++) { const j = q >> 1, i = q & 1, a = i ? r[q - 1] : l ? ft(x * 2 - 1, y * 2 + j) : q ? r[0] : A, v = j ? r[q - 2] : u ? ft(x * 2 + i, y * 2 - 1) : a; r.push(unit(a, v, 1, far, gc)); } last = r[3]; }
      for (let q = 0; q < 4; q++) { const k = (y * 2 + (q >> 1)) * 512 + x * 2 + (q & 1); T[k] = r[q] >> 8; TH[k] = r[q] & 255; }
      const a = l ? BT[z - 1] : u ? BT[z - 256] : blast, v = u ? BT[z - 256] : a, two = a !== v ? 1 : 0, ma = a >> mbb, gg = gc > 0 ? 1 : 0; let b; if (c.bit(B_EQA + bhit * 4 + two * 2 + gg)) b = a; else if (two && c.bit(B_EQB + bhit)) b = v; else { const e = c.tree(B_META + (ma + gg * 16) * 16, 4); b = e << mbb | c.tree(B_MEMB + (e * 2 + (e === ma ? 1 : 0)) * 16, mbb); } bhit = b === a ? 1 : 0; BT[z] = b; blast = b;
    }
    return out;
  }
  /** functions for grow.js out of tiles that are already open: get(i) -> result of tile(i) or undefined */
  static at(P, get) {
    const cell = (cx, cy) => { const i = (cy >> 9) * 64 + (cx >> 9), t = get(i); if (!t) return null; const k = (cy & 511) * 512 + (cx & 511), z = ((cy & 511) >> 1) * 256 + ((cx & 511) >> 1); return t.mode[z] === 255 ? null : [t, k, z]; };
    return { street(cx, cy) { const c = cell(cx, cy); if (!c) return null; const [t, k] = c, n = t.t[k], s = P.streets[n], th = s.lev ? t.th[k] : 0; return { id: n * 32 + t.th[k], t: s, th: t.th[k] * Math.PI / 32, sc: 1, lev: th }; }, house(cx, cy) { const c = cell(cx, cy); return c ? P.houses[c[0].b[c[2]]] : null; }, source(cx, cy) { const c = cell(cx, cy); return c ? c[0].mode[c[2]] : -1; } };
  }
}
