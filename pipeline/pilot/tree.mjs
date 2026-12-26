// PILOT. The parent of every place, coded from what is already known: the parents of the nearest places decoded before it. Encoder, decoder and check. node tree.mjs WORK levels
import { readFileSync, writeFileSync } from 'node:fs'; import zlib from 'node:zlib';
const DT = Int32Array.from({ length: 64 }, (_, i) => Math.floor(327680 / (10 * i + 12))), NA = 1024;
class Coder {                                                   // one class for both ways: with src it reads, without it writes
  constructor(src, a) { this.a = a.slice(); this.range = 0x7FFFFFFF; this.src = src; if (src) { this.pos = 1; this.code = 0; for (let i = 0; i < 4; i++) this.code = this.code << 8 | src[this.pos++]; } else { this.low = 0n; this.o = []; this.cache = 0; this.n = 1; } }
  shift() { if (this.low < 0xFF000000n || this.low > 0xFFFFFFFFn) { const c = Number(this.low >> 32n); let b = this.cache; do { this.o.push(b + c & 255); b = 255; } while (--this.n); this.cache = Number(this.low >> 24n & 255n); } this.n++; this.low = (this.low & 0xFFFFFFn) << 8n; }
  bit(c, y) { const v = this.a[c]; let q = v >>> 16, n = v & 65535; const p = q >> 4, b = (this.range >> 12) * (p < 1 ? 1 : p);
    if (this.src) { if (this.code < b) { this.range = b; y = 1; } else { this.code -= b; this.range -= b; y = 0; } while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.pos++]; } }
    else { if (y) this.range = b; else { this.low += BigInt(b); this.range -= b; } while (this.range < 8388608) { this.range <<= 8; this.shift(); } }
    q += ((y ? 65535 - q : -q) * DT[n]) >> 15; if (n < 60) n++; this.a[c] = (q << 16 | n) >>> 0; return y; }
  num(c, v) { const w = !this.src; let u = w ? (v < 0 ? -v * 2 - 1 : v * 2) + 1 : 1, k = w ? 31 - Math.clz32(u) : 0; if (w) { for (let i = 0; i < k; i++) this.bit(c + i, 1); this.bit(c + k, 0); } else while (this.bit(c + k)) k++; let r = 1; for (let b = k - 1; b >= 0; b--) r = r * 2 + this.bit(c + 24 + (b === k - 1 ? k : 50), w ? u >> b & 1 : 0); r--; return r & 1 ? -(r + 1 >> 1) : r >> 1; }
  end() { for (let i = 0; i < 5; i++) this.shift(); return Uint8Array.from(this.o); }
}
/** x, y: the places of one area as decoded; have: which have a name (others get no parent of their own); U: units, filled when reading */
function area(c, x, y, U) {
  const n = x.length, G = new Map(), S = 9, seen = [], K = (a, b) => a * 65536 + b, w = !c.src; let last = 0;
  for (let i = 0; i < n; i++) {
    const gx = x[i] >> S, gy = y[i] >> S, near = [], cand = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = G.get(K(gx + a, gy + b)); if (l) for (let k = l.length - 1, m = Math.max(0, l.length - 24); k >= m; k--) { const j = l[k], d = (x[j] - x[i]) ** 2 + (y[j] - y[i]) ** 2; let p = near.length; while (p && near[p - 1][0] > d) p--; if (p < 6) { near.splice(p, 0, [d, j]); if (near.length > 6) near.pop(); } } }
    for (const [d, j] of near) { let q = cand.find(q => q.u === U[j]); if (!q) cand.push(q = { u: U[j], s: 0 }); q.s += 1 / (d + 50); } cand.sort((a, b) => b.s - a.s || a.u - b.u); if (!cand.length && i) cand.push({ u: U[i - 1], s: 1 });
    let t = 0; for (const q of cand) t += q.s; const f = cand.length ? Math.min(7, Math.floor(cand[0].s / t * 8)) : 0, ctx = (cand.length < 2 ? 8 : f) * 4 + Math.min(3, near.length >> 1); let u = -1;
    for (let k = 0; k < Math.min(3, cand.length) && u < 0; k++) if (c.bit(k * 40 + ctx, w ? +(U[i] === cand[k].u) : 0)) u = cand[k].u;
    if (u < 0) { let k = w ? seen.indexOf(U[i]) : 0; if (c.bit(130, w ? +(k >= 0) : 0)) { k = c.num(200, k); u = seen[k]; } else { u = last + c.num(300, w ? U[i] - last : 0); last = u; } }
    const k = seen.indexOf(u); if (k > 0) seen.splice(k, 1); if (k) seen.unshift(u); U[i] = u; const g = K(gx, gy); let l = G.get(g); if (!l) G.set(g, l = []); l.push(i);
  }
  return U;
}
const [W, LV] = process.argv.slice(2), buf = f => { const b = readFileSync(`${W}/work/${f}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, xy = new Int32Array(buf('place_xy.bin')), un = new Uint32Array(buf(`place_unit_${LV}.bin`)), units = JSON.parse(readFileSync(`${W}/work/units_${LV}.json`));
const A = []; for (let i = 0; i < un.length; i++) { const a = A[xy[i * 3]] ||= { x: [], y: [], u: [] }; if (un[i] === 0xFFFFFFFF) continue; a.x.push(xy[i * 3 + 1]); a.y.push(xy[i * 3 + 2]); a.u.push(un[i]); }
let start = new Uint32Array(NA).fill(32768 << 16), bytes = 0, n = 0, ms = [], bad = 0; const teach = new Coder(null, start); for (let i = 7; i < A.length; i += 40) area(teach, A[i].x, A[i].y, Int32Array.from(A[i].u)); start = teach.a.map(v => (v & 0xffff0000 | Math.min(v & 65535, 12)) >>> 0); const t0 = performance.now();
for (const a of A) { if (!a?.u.length) continue; const e = new Coder(null, start); area(e, a.x, a.y, Int32Array.from(a.u)); const b = e.end(); bytes += b.length; n += a.u.length; const t = performance.now(), r = area(new Coder(b, start), a.x, a.y, new Int32Array(a.u.length)); ms.push(performance.now() - t); for (let i = 0; i < r.length; i++) if (r[i] !== a.u[i]) { bad++; break; } }
const text = Buffer.from(units.map(u => u[1]).join('\n')), sorted = ms.sort((a, b) => a - b), par = Buffer.from(units.map((u, i) => String.fromCharCode(Math.min(255, i - u[2]))).join(''), 'latin1'), depth = Buffer.from(units.map(u => u[0].split('.').length)); // the units stand in tree order, so a depth is enough to know the parent
console.log(JSON.stringify({ levels: +LV, places: n, parent_bytes: bytes, bytes_per_place: +(bytes / n).toFixed(4), areas_wrong: bad, ms_median: +sorted[sorted.length >> 1].toFixed(1), ms_max: +sorted.at(-1).toFixed(1), units: units.length, unit_names_brotli: zlib.brotliCompressSync(text, { params: { [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } }).length, unit_depth_brotli: zlib.brotliCompressSync(depth).length, seconds: Math.round((performance.now() - t0) / 1000) }));
