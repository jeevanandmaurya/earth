// Every town and village of the world: position, kind, size and name, from places.bin (built by pipeline/build_places.py, layout in docs/DATA.md).
// The world is cut into areas; one area is decoded on its own, or after its key area, from which it has learned the names of the region.
// Decoder for pipeline/places.c. Whole numbers only, so every machine reads the same bytes.
import { Units } from './units.js';
const NC = 6, NW = NC + 1, TB = 18, AT = [0, 1 << TB - 1, 3 << TB - 1, 5 << TB - 1, 7 << TB - 1, 9 << TB - 1, (9 << TB - 1) + 65536], K1 = 0, KN = 512, CC = 20480, CE = 20736, KI = 20800, PS = 22000, SZ = 24000, CO = 56000, GOLD = 0x9E3779B1 | 0, MUL = 2654435761 | 0, MIX = 0x2c1b3c6d;
const SQ = [1, 2, 3, 6, 10, 16, 27, 45, 73, 120, 194, 310, 488, 747, 1101, 1546, 2047, 2549, 2994, 3348, 3607, 3785, 3901, 3975, 4022, 4050, 4068, 4079, 4085, 4089, 4092, 4093, 4094, 4094];
const squash = d => { if (d > 2047) return 4095; if (d < -2047) return 1; const w = d & 127, i = (d >> 7) + 16; return (SQ[i] * (128 - w) + SQ[i + 1] * w + 64) >> 7; };
const ST = new Int32Array(4096), X = new Int16Array(65536), N0 = new Uint16Array(65536), N1 = new Uint16Array(65536), DT = new Int32Array(64), SQT = new Int32Array(4096);
{ let p = 0; for (let x = -2047; x <= 2047; x++) { const v = squash(x); for (let i = p; i <= v; i++) ST[i] = x; if (v >= p) p = v + 1; } for (; p < 4096; p++) ST[p] = 2047; for (let i = 0; i < 64; i++) DT[i] = Math.floor(327680 / (10 * i + 12));
  for (let v = 0; v < 65536; v++) { const p = v >> 4, n = v & 15, m = n < 15 ? n + 1 : 15; X[v] = ST[p] * Math.floor((512 * 10 * n + 10 * n + 1) / (2 * (10 * n + 1))) >> 8; N0[v] = p + ((-p * DT[n] + 16384) >> 15) << 4 | m; N1[v] = p + (((4095 - p) * DT[n] + 16384) >> 15) << 4 | m; }
  for (let i = 0; i < 4096; i++) SQT[i] = squash(i - 2048); }
export const UNIT = 360 / 262144, KINDS = ['place', 'locality', 'part of a town', 'farm village', 'seat 5', 'seat 4', 'seat 3', 'seat 2', 'seat 1', 'capital', 'religious', 'several', 'seat of government', '', '', 'no known name'];
/** people, roughly, from which each size class starts; class 0: no buildings seen from space */
export const PEOPLE = [0, 1, 100, 300, 1000, 3000, 10000, 30000, 100000, 500000];
const T1 = AT[1], T2 = AT[2], T3 = AT[3], T4 = AT[4], T5 = AT[5], M0 = (1 << TB - 4) - 1, M1 = (1 << TB - 3) - 1, M5 = 8191;
const lg = v => 31 - Math.clz32(v | 1);

/** what the decoder has learned so far; an area starts from a copy of its key area's */
class Model {
  constructor(w0) { this.t = new Uint16Array(AT[NC]); this.u = new Uint32Array(this.t.buffer); this.w = Int32Array.from(w0, v => v * 16); this.s = new Uint16Array(4096 * 33); this.a = new Uint32Array(131072).fill(0x80000000); this.v = new Int32Array(1024).fill(26000); for (let i = 0; i < 4096; i++) for (let j = 0; j < 33; j++) this.s[i * 33 + j] = squash((j - 16) * 128) * 16; }
  /** only what positions, kinds and sizes teach: enough for the ground, which needs no names */
  static bare() { const m = Object.create(Model.prototype); m.a = new Uint32Array(131072).fill(0x80000000); m.v = new Int32Array(1024).fill(26000); return m; }
  copy() { const m = Object.create(Model.prototype); if (!this.t) { m.a = this.a.slice(); m.v = this.v.slice(); return m; } m.t = this.t.slice(); m.u = new Uint32Array(m.t.buffer); m.w = this.w.slice(); m.s = this.s.slice(); m.a = this.a.slice(); m.v = this.v.slice(); return m; }
}
class Reader {
  constructor(src, m) { this.src = src; this.pos = 1; this.range = 0x7FFFFFFF; this.code = 0; this.m = m; for (let i = 0; i < 4; i++) this.code = this.code << 8 | src[this.pos++]; }
  bit(c) {
    const a = this.m.a, v = a[c]; let q = v >>> 16, n = v & 65535, y; const p = q >> 4, b = (this.range >> 12) * (p < 1 ? 1 : p);
    if (this.code < b) { this.range = b; y = 1; q += ((65535 - q) * DT[n]) >> 15; } else { this.code -= b; this.range -= b; y = 0; q += (-q * DT[n]) >> 15; }
    while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.pos++]; }
    if (n < 60) n++; a[c] = (q << 16 | n) >>> 0; return y;
  }
  tree(c, bits) { let nd = 1; for (let b = 0; b < bits; b++) nd = nd * 2 + this.bit(c + nd); return nd - (1 << bits); }
  /** four contexts at once, their opinions weighed */
  mix(c, v, bits) {
    const { a, v: W } = this.m, [c0, c1, c2, c3] = c; let nd = 1;
    for (let b = 0; b < bits; b++) {
      const u = (v + nd) * 4, i0 = c0 + nd, i1 = c1 + nd, i2 = c2 + nd, i3 = c3 + nd, x0 = ST[a[i0] >>> 20], x1 = ST[a[i1] >>> 20], x2 = ST[a[i2] >>> 20], x3 = ST[a[i3] >>> 20];
      let d = (Math.imul(x0, W[u]) + Math.imul(x1, W[u + 1]) + Math.imul(x2, W[u + 2]) + Math.imul(x3, W[u + 3]) | 0) >> 16; if (d > 2047) d = 2047; if (d < -2047) d = -2047; const p = SQT[d + 2048], m = (this.range >> 12) * p; let y = 0; if (this.code < m) { this.range = m; y = 1; } else { this.code -= m; this.range -= m; }
      while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.pos++]; }
      const e = (y << 12) - p; W[u] += (x0 * e + 2048) >> 12; W[u + 1] += (x1 * e + 2048) >> 12; W[u + 2] += (x2 * e + 2048) >> 12; W[u + 3] += (x3 * e + 2048) >> 12; this.see(i0, y); this.see(i1, y); this.see(i2, y); this.see(i3, y); nd = nd * 2 + y;
    }
    return nd - (1 << bits);
  }
  see(i, y) { const a = this.m.a, v = a[i]; let q = v >>> 16, n = v & 65535; q += (((y ? 65535 : 0) - q) * DT[n]) >> 15; if (n < 60) n++; a[i] = (q << 16 | n) >>> 0; }
  /** a box holds n places: how many are in the first half of its longer side? Down to one cell */
  split(n, x0, y0, w, h, o) {
    if (!n) return; if (w === 1 && h === 1) { while (n--) { o.x[o.i] = x0; o.y[o.i++] = y0; } return; }
    const s = lg(w) + lg(h), ax = w >= h, half = (ax ? w : h) >> 1; let g = (s - lg(n)) >> 1, k; if (g < 0) g = 0; if (g > 15) g = 15;
    if (n === 1) k = this.bit(K1 + s); else { let lo = 0, hi = n, nd = 1; const c = KN + ((n < 16 ? n - 2 : 10 + lg(n)) * 16 + g) * 32; while (lo < hi) { const q = (lo + hi) >> 1, b = this.bit(c + nd); if (b) lo = q + 1; else hi = q; nd = nd * 2 + b; if (nd > 31) nd = (nd & 15) | 16; } k = lo; }
    this.split(k, x0, y0, ax ? half : w, ax ? h : half, o); this.split(n - k, ax ? x0 + half : x0, ax ? y0 : y0 + half, ax ? w - half : w, ax ? h : h - half, o);
  }
  /** n names, as symbols with a 0 after each */
  names(al, n) {
    const { t, u: T, w: W, s: S } = this.m, { fold, gap, next } = al, src = this.src; let out = new Uint16Array(n * 16 + 64), o = 0, range = this.range, code = this.code, pos = this.pos;
    let h = 0, w = 0, pw = 0, len = 0, gp = 1;
    while (n) {
      const h0 = Math.imul((h & 0xffff) + 2000, MUL), h1 = Math.imul(h + 99777, MUL), h2 = Math.imul(w + 123456, MUL), h3 = Math.imul(Math.imul(w, 31) + pw + 3334567, MUL), h4 = Math.imul((h & 0xffff00) + 771177, MUL), h5 = Math.imul((h & 0xff | (len < 7 ? len : 7) << 8) + 1213, MUL), os = !len ? 0 : gp ? 1 : len < 4 ? 2 : 3;
      let nd = gp ? 0 : 1, up = 0, at = 0, sy = -1, left = 0, k = 1, cf = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
      do {
        if (left === 0) {                                                      // a new group: three levels of the tree; node 0 asks "capital letter?" at the start of a word
          left = nd ? 3 : 1; k = 1; cf = 0; const G = Math.imul(nd, GOLD); let g, c;
          g = h0 + G | 0; g ^= g >>> 15; g = Math.imul(g, MIX); g ^= g >>> 13; b0 = ((g & M0) << 3); c = g >>> 16; if (t[b0] !== c) { const o = b0 ^ 8; if (t[o] === c) { b0 = o; } else { if ((t[o + 1] & 15) < (t[b0 + 1] & 15)) b0 = o; const i = b0 >> 1; T[i] = c | 0x80000000; T[i + 1] = T[i + 2] = T[i + 3] = 0x80008000; } }
          g = h1 + G | 0; g ^= g >>> 15; g = Math.imul(g, MIX); g ^= g >>> 13; b1 = T1 + ((g & M1) << 3); c = g >>> 16; if (t[b1] !== c) { const o = b1 ^ 8; if (t[o] === c) { b1 = o; cf |= 1; } else { if ((t[o + 1] & 15) < (t[b1 + 1] & 15)) b1 = o; const i = b1 >> 1; T[i] = c | 0x80000000; T[i + 1] = T[i + 2] = T[i + 3] = 0x80008000; } } else cf |= 1;
          g = h2 + G | 0; g ^= g >>> 15; g = Math.imul(g, MIX); g ^= g >>> 13; b2 = T2 + ((g & M1) << 3); c = g >>> 16; if (t[b2] !== c) { const o = b2 ^ 8; if (t[o] === c) { b2 = o; cf |= 2; } else { if ((t[o + 1] & 15) < (t[b2 + 1] & 15)) b2 = o; const i = b2 >> 1; T[i] = c | 0x80000000; T[i + 1] = T[i + 2] = T[i + 3] = 0x80008000; } } else cf |= 2;
          g = h3 + G | 0; g ^= g >>> 15; g = Math.imul(g, MIX); g ^= g >>> 13; b3 = T3 + ((g & M1) << 3); c = g >>> 16; if (t[b3] !== c) { const o = b3 ^ 8; if (t[o] === c) { b3 = o; cf |= 4; } else { if ((t[o + 1] & 15) < (t[b3 + 1] & 15)) b3 = o; const i = b3 >> 1; T[i] = c | 0x80000000; T[i + 1] = T[i + 2] = T[i + 3] = 0x80008000; } } else cf |= 4;
          g = h4 + G | 0; g ^= g >>> 15; g = Math.imul(g, MIX); g ^= g >>> 13; b4 = T4 + ((g & M1) << 3); c = g >>> 16; if (t[b4] !== c) { const o = b4 ^ 8; if (t[o] === c) { b4 = o; cf |= 8; } else { if ((t[o + 1] & 15) < (t[b4 + 1] & 15)) b4 = o; const i = b4 >> 1; T[i] = c | 0x80000000; T[i + 1] = T[i + 2] = T[i + 3] = 0x80008000; } } else cf |= 8;
          g = h5 + G | 0; g ^= g >>> 15; g = Math.imul(g, MIX); g ^= g >>> 13; b5 = T5 + ((g & M5) << 3); c = g >>> 16; if (t[b5] !== c) { const o = b5 ^ 8; if (t[o] === c) { b5 = o; } else { if ((t[o + 1] & 15) < (t[b5 + 1] & 15)) b5 = o; const i = b5 >> 1; T[i] = c | 0x80000000; T[i + 1] = T[i + 2] = T[i + 3] = 0x80008000; } }
        }
        const i0 = b0 + k, i1 = b1 + k, i2 = b2 + k, i3 = b3 + k, i4 = b4 + k, i5 = b5 + k, v0 = t[i0], v1 = t[i1], v2 = t[i2], v3 = t[i3], v4 = t[i4], v5 = t[i5], x0 = X[v0], x1 = X[v1], x2 = X[v2], x3 = X[v3], x4 = X[v4], x5 = X[v5];
        const u = (cf * 4 + os) * NW, w0 = W[u], w1 = W[u + 1], w2 = W[u + 2], w3 = W[u + 3], w4 = W[u + 4], w5 = W[u + 5], w6 = W[u + 6];
        let d = (Math.imul(x0, w0) + Math.imul(x1, w1) + Math.imul(x2, w2) + Math.imul(x3, w3) + Math.imul(x4, w4) + Math.imul(x5, w5) + (w6 << 8) | 0) >> 16; if (d > 2047) d = 2047; if (d < -2047) d = -2047; d += 2048;
        const p = SQT[d], r = d & 127; let j = (nd < 64 ? (h & 63) * 64 + nd : nd & 4095) * 33 + (d >> 7), pf = (p + ((S[j] * (128 - r) + S[j + 1] * r) >> 11) + 1) >> 1; if (r >= 64) j++; if (pf < 1) pf = 1; if (pf > 4095) pf = 4095;
        const b = Math.imul(range >> 12, pf); let y;
        if (code < b) { range = b; y = 1; t[i0] = N1[v0]; t[i1] = N1[v1]; t[i2] = N1[v2]; t[i3] = N1[v3]; t[i4] = N1[v4]; t[i5] = N1[v5]; S[j] += (65535 - S[j]) >> 6; }
        else { code -= b; range -= b; y = 0; t[i0] = N0[v0]; t[i1] = N0[v1]; t[i2] = N0[v2]; t[i3] = N0[v3]; t[i4] = N0[v4]; t[i5] = N0[v5]; S[j] += -S[j] >> 6; }
        while (range < 8388608) { range <<= 8; code = code << 8 | src[pos++]; }
        const e = (y << 12) - p; if (e > 60 || e < -60) { W[u] = w0 + ((Math.imul(x0, e) + 2048) >> 12); W[u + 1] = w1 + ((Math.imul(x1, e) + 2048) >> 12); W[u + 2] = w2 + ((Math.imul(x2, e) + 2048) >> 12); W[u + 3] = w3 + ((Math.imul(x3, e) + 2048) >> 12); W[u + 4] = w4 + ((Math.imul(x4, e) + 2048) >> 12); W[u + 5] = w5 + ((Math.imul(x5, e) + 2048) >> 12); W[u + 6] = w6 + ((256 * e + 2048) >> 12); }
        left--; k = k * 2 + y; if (nd === 0) { up = y; nd = 1; left = 0; } else { at = next[at + y]; if (at < 0) { sy = ~at; break; } nd = nd * 2 + y; }
      } while (true);
      if (o === out.length) { const b = new Uint16Array(o * 2); b.set(out); out = b; }
      if (sy === 0) { out[o++] = 0; n--; h = w = pw = len = 0; gp = 1; continue; }
      out[o++] = up ? al.upper[sy] : sy; const f = fold[sy]; h = h << 8 | f & 255; len++; gp = gap[sy]; if (gp) { pw = w; w = 0; } else w = Math.imul(w + f + 1 | 0, 0x3D4D51CB) + (w >>> 19) | 0;
    }
    this.range = range; this.code = code; this.pos = pos; return out.subarray(0, o);
  }
}
/** the grid of built-up land: 256 x 256 cells of 16 units (2.4 km at the equator), share class 0..15 and height class 0..3 */
function tile(src) {
  const n = 256, m = { a: new Uint32Array(131072).fill(0x80000000), v: new Int32Array(1024).fill(26000) }, c = [0, 0, 0, 0], r = new Reader(src, m), g = new Uint8Array(n * n), h = new Uint8Array(n * n), G = (a, x, y) => x < 0 || y < 0 || x >= n ? 0 : a[y * n + x];
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const A = x ? g[i - 1] : 0, B = y ? g[i - n] : 0, C = G(g, x + 1, y - 1), D = G(g, x - 1, y - 1), E = G(g, x - 2, y), F = G(g, x, y - 2), I = G(g, x + 2, y - 1), u = 3 * A + 3 * B + C + D + E + F; if (u === 0 && I === 0 && !r.bit(65535)) continue;
    c[0] = u * 16; c[1] = 2048 + (A * 16 + B) * 16; c[2] = 8192 + ((A + B) * 32 + C + D) * 16; c[3] = 24576 + ((C * 2 + I) * 32 + E + F) * 16; const v = g[i] = r.mix(c, (u > 15 ? 3 : u >> 2) * 16, 4); if (v) h[i] = r.tree(100000 + (((x ? h[i - 1] : 0) * 4 + (y ? h[i - n] : 0)) * 16 + v) * 4, 2);
  }
  return { g, h };
}
/** letters without accents or capitals, as people type them */
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const keep = (map, k, v, max) => { map.delete(k); map.set(k, v); if (map.size > max) map.delete(map.keys().next().value); return v; };
export class Places {
  /** src: the file as a Blob (only the parts needed are read), as bytes, or its address on this site: then only the parts needed are fetched */
  static async open(src) {
    const p = new Places(); p.from(src);
    const f = await p.read(0, 12), d = new DataView(f.buffer, f.byteOffset); if (d.getUint32(0, true) !== 0x31434C50) throw Error('not a places file'); const len = d.getUint32(4, true), size = d.getUint32(8, true); p.head(JSON.parse(new TextDecoder().decode(await p.read(12, 12 + len))), (await p.read(12 + len, size)).slice()); return p;
  }
  /** where to read from now on: a file read by its address can be taken over by the whole file once that is there */
  from(src) {
    if (typeof src !== 'string') { this.read = src instanceof Uint8Array ? (a, b) => src.subarray(a, b) : async (a, b) => new Uint8Array(await src.slice(a, b).arrayBuffer()); return; }
    // each part is kept on the device under an address of its own, so that what was seen once is there without a line too
    const box = typeof caches === 'undefined' ? Promise.resolve(null) : caches.open('earth-maps-1').catch(() => null), name = (a, b) => src.replace(/(\?|$)/, `?part=${a}-${b}&`);
    let front = null; const get = async (a, b) => { const c = await box, whole = await c?.match(src).catch(() => null); if (whole) { this.from(await whole.blob()); return this.read(a, b); } /* kept by an earlier version */ const had = await c?.match(name(a, b)).catch(() => null); if (had) return new Uint8Array(await had.arrayBuffer()); let r, no; for (let k = 0; k < 3 && !r; k++) { if (k) await new Promise(ok => setTimeout(ok, 700 * k)); try { r = await fetch(src, { headers: { range: `bytes=${a}-${b - 1}` }, signal: AbortSignal.timeout(20000) }); } catch (e) { no = e; } } if (!r) throw no; if (!r.ok) throw Error('HTTP ' + r.status); const u = new Uint8Array(await r.arrayBuffer()); if (r.status === 206) { c?.put(name(a, b), new Response(u.slice())).catch(() => { /* full or private mode */ }); return u; } this.from(u); return u.subarray(a, b); }; // a server that knows no ranges sends it all
    this.read = async (a, b) => { if (b > 65536) return get(a, b); front ||= get(0, 65536).catch(e => { front = null; throw e; }); return (await front).subarray(a, b); }; // the table of contents in one go
  }
  head(j, b) {
    this.info = j; const L = [...j.letters], n = L.length + 1, u32 = new Uint32Array(b.buffer, 0, b.length >> 2); this.units = Uint16Array.from(['\n', ...L], c => c.charCodeAt(0)); let o = 0;
    const al = this.al = { fold: Uint16Array.from({ length: n }, (_, i) => i), upper: Uint16Array.from({ length: n }, (_, i) => i), gap: new Uint8Array(n) }; for (let i = 0; i < j.fold.length; i += 2) { al.fold[j.fold[i]] = j.fold[i + 1]; al.upper[j.fold[i + 1]] = j.fold[i]; } for (const i of j.gaps) al.gap[i] = 1;
    // canonical code from the depths: next[node + bit] is the next node, or ~symbol
    const depth = [...j.depth].map(c => parseInt(c, 36)), next = [0, 0], order = depth.map((_, i) => i).sort((a, b) => depth[a] - depth[b] || a - b); let c = 0, l = 0; for (const s of order) { c <<= depth[s] - l; l = depth[s]; let at = 0; for (let b = l - 1; b > 0; b--) { const k = at + (c >> b & 1); if (!next[k]) { next[k] = next.length; next.push(0, 0); } at = next[k]; } next[at + (c & 1)] = ~s; c++; } al.next = Int32Array.from(next);
    // areas: offset, places, key area, home country, checksum; then the cuts that divide the world, depth first; then the grid
    this.areas = []; for (let i = 0; i < j.areas; i++, o += 4) this.areas.push({ from: u32[o], to: 0, n: u32[o + 1] & 0xffff, key: u32[o + 1] >>> 16, home: u32[o + 2], crc: u32[o + 3] }); this.areas.forEach((a, i) => { a.to = i + 1 < j.areas ? this.areas[i + 1].from : j.grid; });
    let k = 0; const cut = (x, y, w, h) => { const v = u32[o++]; if (v === 0xffffffff) { this.areas[k].box = [x, y, w, h]; return k++; } const ax = v >>> 31, m = v & 0x7fffffff; return ax ? { ax, m, a: cut(x, y, w, m - y), b: cut(x, m, w, y + h - m) } : { ax, m, a: cut(x, y, m - x, h), b: cut(m, y, x + w - m, h) }; }; this.tree = cut(0, 0, 262144, 131072);
    this.tiles = u32.subarray(o, o + 2049); this.start = Int16Array.from(j.weights); this.models = new Map(); this.done = new Map(); this.lean = new Map(); this.sites = new Map(); this.grids = new Map(); this.busy = new Map();
  }
  /** number of the area a point lies in */
  find(lat, lon) { const x = Math.min(262143, Math.max(0, Math.floor((lon + 180) / UNIT))), y = Math.min(131071, Math.max(0, Math.floor((90 - lat) / UNIT))); let t = this.tree; while (typeof t === 'object') t = (t.ax ? y : x) < t.m ? t.a : t.b; return t; }
  decode(i, src, m) {
    const q = this.areas[i], n = q.n, r = new Reader(src, m), o = { i: 0, x: new Int32Array(n), y: new Int32Array(n) }, kind = new Uint8Array(n), size = new Uint8Array(n), state = new Uint8Array(n), country = new Uint8Array(n), [bx, by, bw, bh] = q.box, nc = r.tree(CO, 8) * 256 + r.tree(CO + 256, 8), nf = n - nc; r.split(nf, bx, by, bw, bh, o);
    if (nc) { const m = v => Math.floor(v * 21600 / 262144), x0 = m(bx), y0 = m(by); r.split(nc, x0, y0, m(bx + bw) + 2 - x0, m(by + bh) + 2 - y0, o); for (let i = nf; i < n; i++) { o.x[i] = Math.min(262143, Math.floor(o.x[i] * 262144 / 21600)); o.y[i] = Math.min(131071, Math.floor(o.y[i] * 262144 / 21600)); state[i] = 2; } } // these stand on whole arc minutes
    let k1 = 0, k2 = 0, c1 = q.home, s1 = 0, s2 = 0, s3 = 0, s4 = 0, p1 = 0, p2 = 0, named = 0; const c = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const k = kind[i] = r.tree(KI + (k1 * 4 + (k2 === k1 ? 1 : 0) + (k2 === 15 ? 2 : 0)) * 16, 4); k2 = k1; k1 = k; if (k !== 15) named++; if (!r.bit(CE)) c1 = r.tree(CC, 8); country[i] = c1;
      if (i < nf) { const p = state[i] = r.tree(PS + (p1 * 4 + p2) * 4 + (k === 15 ? 64 : 0), 2); p2 = p1; p1 = p; } const g = k === 15 ? 0 : k > 3 && k < 10 ? 1 : 2; c[0] = SZ + ((s1 + s2) * 3 + g) * 16; c[1] = SZ + (100 + (s1 * 16 + s2) * 3 + g) * 16; c[2] = SZ + (900 + c1 * 3 + g) * 16; c[3] = SZ + (1700 + (s1 + s2 + s3 + s4) * 3 + g) * 16; const s = size[i] = r.mix(c, g * 16, 4); s4 = s3; s3 = s2; s2 = s1; s1 = s;
    }
    return { n, x: o.x, y: o.y, kind, size, state, country, names: null, s: m.t ? r.names(this.al, named) : null };
  }
  /** symbols to text, only for areas that are asked for: a key area may be read just for what it teaches */
  text(a) {
    if (a.names) return a; const { s, kind, n } = a, u = new Uint16Array(s.length); for (let i = 0; i < u.length; i++) u[i] = this.units[s[i]]; const t = new TextDecoder('utf-16le', { ignoreBOM: true }).decode(u).split('\n'); let e = 0; a.names = new Array(n); for (let i = 0; i < n; i++) a.names[i] = kind[i] === 15 ? '' : t[e++]; delete a.s; return a;
  }
  /** one area: n places with x, y (whole units), kind (KINDS), size (PEOPLE), state (0 as surveyed, 1 moved to the nearest buildings, 2 good to 1-2 km only), country (info.countries), names */
  area(i) { let p = this.busy.get(i); if (!p) { this.busy.set(i, p = this.learn(i)); const end = () => this.busy.delete(i); p.then(end, end); } return p; }
  async learn(i) {
    const old = this.done.get(i); if (old) return this.text(keep(this.done, i, old, 24)); const q = this.areas[i], fresh = () => (this.blank ||= new Model(this.start)).copy(), read = async (k, m) => keep(this.done, k, this.decode(k, await this.read(this.areas[k].from, this.areas[k].to), m), 24);
    if (q.key === i) { const m = fresh(), a = await read(i, m); keep(this.models, i, m, 4); return this.text(a); }
    let m = this.models.get(q.key); if (!m) await read(q.key, m = fresh()); keep(this.models, q.key, m, 4); return this.text(await read(i, m.copy()));
  }
  /** the same without the names, in about a tenth of the time */
  async site(i) {
    const old = this.done.get(i) || this.sites.get(i); if (old) return old; const q = this.areas[i], read = async (k, m) => this.decode(k, await this.read(this.areas[k].from, this.areas[k].to), m); let m = q.key !== i && this.lean.get(q.key); // a key area always starts from nothing
    if (!m) { m = Model.bare(); const a = await read(q.key, m); keep(this.lean, q.key, m, 6); if (q.key === i) return keep(this.sites, i, a, 24); } return keep(this.sites, i, await read(i, m.copy()), 24);
  }
  /** joins the states and districts (tree.bin): b its bytes */
  async join(b) { const n = new DataView(b.buffer, b.byteOffset).getUint32(4, true), z = new Uint8Array(await new Response(new Blob([b.subarray(8, 8 + n)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); this.where = new Units(b, z); return this; }
  /** unit of every place of an area; the area as decoded, with or without names */
  unit(i, a) { return this.where ? a.unit ||= this.where.of(i, a) : null; }
  /** looks for a name in the whole world, starting around a point: put(hits, share of the world read) after each area; go() false stops it. "name, state" (or district, or country) finds only those that lie there */
  async search(text, lat, lon, put, go = () => true) {
    const [q, ...over] = plain(text).split(',').map(t => t.trim()).filter(Boolean); if (!q) return; const inside = u => { if (!over.length) return true; if (!this.where || u < 0) return false; const c = this.where.chain(u).map(plain); return over.every(o => c.some(n => n.startsWith(o))); }, c = Math.cos(lat * Math.PI / 180), far = this.areas.map(a => { const [x, y, w, h] = a.box; let e = Math.abs(Places.lon(x + w / 2) - lon); if (e > 180) e = 360 - e; return Math.hypot(e * c, Places.lat(y + h / 2) - lat); }), key = new Map(); this.areas.forEach((a, i) => key.set(a.key, Math.min(key.get(a.key) ?? 1e9, far[i])));
    const order = far.map((_, i) => i).sort((a, b) => key.get(this.areas[a].key) - key.get(this.areas[b].key) || this.areas[a].key - this.areas[b].key || far[a] - far[b]); let n = 0;
    for (const i of order) {
      const a = await this.area(i), hits = []; if (!go()) return; a.plain ||= '\n' + plain(a.names.join('\n')) + '\n'; const t = a.plain; let line = 0, from = 0;
      for (let p = t.indexOf(q); p >= 0; p = t.indexOf(q, p + 1)) { for (let k = t.indexOf('\n', from); k >= 0 && k < p; k = t.indexOf('\n', from)) { line++; from = k + 1; } const k = line - 1; if (hits.length && hits[hits.length - 1].k === k) continue; const u = this.where ? this.unit(i, a)[k] : -1; if (!inside(u)) continue; const starts = t[p - 1] === '\n'; hits.push({ k, name: a.names[k], lat: Places.lat(a.y[k]), lon: Places.lon(a.x[k]), size: a.size[k], kind: a.kind[k], country: this.info.countries[a.country[k]], in: u < 0 ? null : this.where.chain(u), fit: starts ? t[p + q.length] === '\n' ? 2 : 1 : 0 }); }
      put(hits, ++n / order.length);
    }
  }
  static lat(y) { return 90 - (y + .5) * UNIT; }
  static lon(x) { return (x + .5) * UNIT - 180; }
  /** places within km of a point, nearest first */
  async near(lat, lon, km) {
    const c = Math.max(.01, Math.cos(lat * Math.PI / 180)), dy = km / 111.2, dx = Math.min(180, dy / c), hit = [], turn = 262144, b = [(lon - dx + 180) / UNIT, (90 - lat - dy) / UNIT, (lon + dx + 180) / UNIT, (90 - lat + dy) / UNIT];
    for (let i = 0; i < this.areas.length; i++) { const [x, y, w, h] = this.areas[i].box; if (y > b[3] || y + h < b[1] || ![-turn, 0, turn].some(t => x + t <= b[2] && x + w + t >= b[0])) continue; const a = await this.area(i); for (let k = 0; k < a.n; k++) { const g = Places.lon(a.x[k]) - lon, e = (g > 180 ? g - 360 : g < -180 ? g + 360 : g) * 111.2 * c, n = (Places.lat(a.y[k]) - lat) * 111.2, d = Math.sqrt(e * e + n * n); if (d <= km) hit.push({ name: a.names[k], lat: Places.lat(a.y[k]), lon: Places.lon(a.x[k]), kind: a.kind[k], size: a.size[k], state: a.state[k], country: this.info.countries[a.country[k]], km: d }); } }
    return hit.sort((p, q) => p.km - q.km);
  }
  /** one tile of the grid: 256 x 256 cells, or null where nothing is built */
  async tile(k) { const a = this.tiles[k], b = this.tiles[k + 1]; return a === b ? null : keep(this.grids, k, this.grids.get(k) || tile(await this.read(a, b)), 16); }
  /** built-up land at a point: share (0..1, the middle of its class) and height class 0..3 (from info.floors_m up) */
  async built(lat, lon) {
    const x = Math.min(16383, Math.max(0, Math.floor((lon + 180) / UNIT / 16))), y = Math.min(8191, Math.max(0, Math.floor((90 - lat) / UNIT / 16))), t = await this.tile((y >> 8) * 64 + (x >> 8)); if (!t) return { share: 0, height: 0 };
    const i = (y & 255) * 256 + (x & 255); return { share: this.info.share[t.g[i]], height: t.h[i] };
  }
}
// The one worker that reads the file for the page and for every terrain worker: new Worker('places.js', { type: 'module', name: 'places' }).
// Send { open: Blob } or { fail: reason } once (or { open: address } at once and the Blob later), and { port } for each further customer; then questions with an id (Link in towns.js asks them):
// { info }, { area, names } (with warm: no answer, only learn it when nothing else is waiting), { tile }, { find, lat, lon }. A search answers { more: { hits, part } } as it goes; a newer search ends it.
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope && self.name === 'places') {
  let open, last = 0, have = null; let ready = new Promise((ok, no) => { open = async d => { if (!d.open) return no(Error(d.fail)); if (have) return have.from(d.open); try { const p = await Places.open(d.open); if (have) { if (typeof d.open !== 'string') have.from(d.open); } else { ok(have = p); ready = Promise.resolve(p); /* also after an earlier failure */ } } catch (x) { no(x); lost(x); } }; }); ready.catch(() => { /* each question hears it */ });
  let told = 0; const lost = x => { if (Date.now() - told < 1000) return; told = Date.now(); self.postMessage({ lost: String(x.message || x) }); }; // the page then sends the file once more
  const answer = async (d, port) => {
    const p = await ready; if (d.info) return { countries: p.info.countries, share: p.info.share, boxes: Int32Array.from(p.areas.flatMap(a => a.box)), has: Uint8Array.from({ length: 2048 }, (_, k) => p.tiles[k] === p.tiles[k + 1] ? 0 : 1) };
    if (d.tile !== undefined) return p.tile(d.tile); if (d.find !== undefined) { const me = ++last; if (d.find) { if (d.find.includes(',')) await states; await p.search(d.find, d.lat, d.lon, (hits, part) => port.postMessage({ id: d.id, more: { hits, part } }), () => me === last); } return me === last; }
    const a = d.names ? (await states, await p.area(d.area)) : await p.site(d.area), { x, y, kind, size, state, country, names } = a, unit = d.names ? p.unit(d.area, a) : null, chains = {}; if (unit) for (const u of unit) if (u >= 0) chains[u] ||= p.where.chain(u);
    return { x, y, kind, size, state, country, names: d.names ? names : null, unit, chains };
  };
  let joined; const states = new Promise(r => { joined = r; }); /* tree.bin: states and districts */
  const listen = port => { port.onmessage = async e => { const d = e.data; if (d.open || d.fail) return open(d); if (d.tree !== undefined) return void ready.then(async p => { if (d.tree) await p.join(new Uint8Array(await d.tree.arrayBuffer())); }).catch(() => { /* names without their districts */ }).then(joined); if (d.port) return listen(d.port); if (d.warm) return void setTimeout(() => ready.then(p => p.area(d.area)).catch(() => { /* whoever asks for it hears it */ }), 0); try { port.postMessage({ id: d.id, r: await answer(d, port) }); } catch (x) { port.postMessage({ id: d.id, error: String(x.message || x) }); if (have && (x.name === 'NotReadableError' || x.name === 'TypeError' || x.name === 'TimeoutError')) lost(x); /* the browser lost the file, or the line is down */ } }; }; listen(self);
}
