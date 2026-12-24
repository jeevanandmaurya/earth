// State and district of every town and village (assets/tree.bin, built by pipeline/build_tree.py from the codes of GeoNames, CC BY 4.0, and district outlines of Overture Maps).
// A unit is a country, a state or a district; they stand in tree order with their depth, so the parent of a unit is the last one before it that is less deep.
// The unit of a place is read off its nearest neighbours already known; only surprises cost bits. Whole numbers only.
const DT = Int32Array.from({ length: 64 }, (_, i) => Math.floor(327680 / (10 * i + 12))), NA = 1024;
/** adaptive bits, both ways: with src it reads, without it writes (the builder uses that) */
export class Coder {
  constructor(src, a) { this.a = a.slice(); this.range = 0x7FFFFFFF; this.src = src; if (src) { this.pos = 1; this.code = 0; for (let i = 0; i < 4; i++) this.code = this.code << 8 | src[this.pos++]; } else { this.low = 0n; this.o = []; this.cache = 0; this.n = 1; } }
  shift() { if (this.low < 0xFF000000n || this.low > 0xFFFFFFFFn) { const c = Number(this.low >> 32n); let b = this.cache; do { this.o.push(b + c & 255); b = 255; } while (--this.n); this.cache = Number(this.low >> 24n & 255n); } this.n++; this.low = (this.low & 0xFFFFFFn) << 8n; }
  bit(c, y) {
    const v = this.a[c]; let q = v >>> 16, n = v & 65535; const p = q >> 4, b = (this.range >> 12) * (p < 1 ? 1 : p);
    if (this.src) { if (this.code < b) { this.range = b; y = 1; } else { this.code -= b; this.range -= b; y = 0; } while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.pos++]; } }
    else { if (y) this.range = b; else { this.low += BigInt(b); this.range -= b; } while (this.range < 8388608) { this.range <<= 8; this.shift(); } }
    q += ((y ? 65535 - q : -q) * DT[n]) >> 15; if (n < 60) n++; this.a[c] = (q << 16 | n) >>> 0; return y;
  }
  num(c, v) { const w = !this.src; let u = w ? (v < 0 ? -v * 2 - 1 : v * 2) + 1 : 1, k = w ? 31 - Math.clz32(u) : 0; if (w) { for (let i = 0; i < k; i++) this.bit(c + i, 1); this.bit(c + k, 0); } else while (this.bit(c + k)) k++; let r = 1; for (let b = k - 1; b >= 0; b--) r = r * 2 + this.bit(c + 24 + (b === k - 1 ? k : 50), w ? u >> b & 1 : 0); r--; return r & 1 ? -(r + 1 >> 1) : r >> 1; }
  end() { for (let i = 0; i < 5; i++) this.shift(); return Uint8Array.from(this.o); }
}
/** x, y: the named places of one area in file order; U: their units, filled when reading */
export function area(c, x, y, U) {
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
export class Units {
  /** b: the whole file, z: its head already unpacked (gzip) */
  constructor(b, z) {
    const d = new DataView(z.buffer, z.byteOffset), n = this.n = d.getUint32(0, true), m = d.getUint32(4, true), t = d.getUint32(8, true); let o = 12; this.start = new Uint32Array(NA); for (let i = 0; i < NA; i++) this.start[i] = d.getUint16(o + i * 2, true) * 65536 + z[o + NA * 2 + i]; o += NA * 3;
    this.depth = z.subarray(o, o += n); this.at = new Uint32Array(m + 1); for (let i = 0; i < m; i++) this.at[i + 1] = this.at[i] + d.getUint16(o + i * 2, true); o += m * 2; this.names = new TextDecoder().decode(z.subarray(o, o + t)).split('\n'); this.body = b.subarray(8 + new DataView(b.buffer, b.byteOffset).getUint32(4, true));
    this.up = new Int32Array(n).fill(-1); const top = [-1, -1, -1]; for (let i = 0; i < n; i++) { const k = this.depth[i]; if (k) { let j = k - 1; this.up[i] = top[j]; } top[k] = i; for (let q = k + 1; q < 3; q++) top[q] = i; }
  }
  /** unit of each place of area i (as decoded by places.js), -1 where the place has no name */
  of(i, a) { const l = []; for (let k = 0; k < a.n; k++) if (a.kind[k] !== 15) l.push(k); const out = new Int32Array(a.n).fill(-1); if (!l.length) return out; const U = area(new Coder(this.body.subarray(this.at[i], this.at[i + 1]), this.start), l.map(k => a.x[k]), l.map(k => a.y[k]), new Int32Array(l.length)); l.forEach((k, j) => { out[k] = U[j]; }); return out; }
  /** [district, state, country], '' for what is not known */
  chain(u) { const o = ['', '', '']; for (; u >= 0; u = this.up[u]) o[2 - this.depth[u]] = this.names[u]; return o; }
}
