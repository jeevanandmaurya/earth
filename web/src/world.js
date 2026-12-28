// How many people live anywhere, how high the houses are, how much of them is workplaces and how old they are, from world.bin (built by pipeline/world_stats.py from GHSL, European Commission JRC, CC BY 4.0).
// A grid of 1.2 km cells at the equator, 0.8 km wide in Paris. Not every cell is stored: where few people live, or all is alike, cells of 2.4 km and more (for people at most 39 km) stand for all in them and are read off smoothly. Whole numbers only
// in the decoder, so every machine reads the same; changing it means changing the pipeline too. The 156 km grid is read when the file is opened, a tile of 5.6 degrees when somebody asks for it.
const W = 32768, H = 16384, TOP = 10, MID = 7, TS = 512, TB = TS >> MID, MW = W >> MID, MH = H >> MID, FLAG = 0, ZERO = 6400, REST = 8704, TREE = 10264, NCTX = 13120, NW = 15, NF = [0, 10, 11, 12], LAST = [0, 127, 31, 15], N0 = 40, LIM = 160;
/** share of land in each of the ten classes */
export const SHARE = [0, .02, .08, .2, .35, .5, .65, .8, .92, 1];
const LIN = new Int32Array(2081); { let v = 64; for (let i = 0; i < 2081; i++, v *= 1.0071082974742656) LIN[i] = Math.floor(v + .5); LIN[0] = 0; } // 1.12 ^ (i / 16)
const step = i => { let a = 1, b = 2081; while (a < b) { const m = (a + b) >> 1; if (LIN[m] <= i) a = m + 1; else b = m; } return a - 1; }, lg = v => 31 - Math.clz32(v);
const PER = Float32Array.from({ length: 2081 }, (_, i) => i ? 1.12 ** (i / 16 - 1) : 0), HIGH = PER.map(v => v * 2.5), ZONE = [0, 1, 1, 1, 1, 2, 2, 2, 2, 3];
const RATE = Int32Array.from({ length: 256 }, (_, i) => i ? 65536 / i | 0 : 0);
class Bits { // yes or no, with chances that go on learning
  constructor(src, at, p) { this.src = src; this.at = at + 1; this.p = p.slice(); this.n = new Uint8Array(NCTX).fill(N0); this.range = 0x7FFFFFFF; this.code = 0; for (let i = 0; i < 4; i++) this.code = this.code << 8 | src[this.at++]; }
  bit(c) {
    const p = this.p, q = p[c], n = this.n[c], b = Math.imul(this.range >> 16, q); let y = 0, v;
    if (this.code < b) { this.range = b; y = 1; v = q + (Math.imul(65535 - q, RATE[n]) >> 16); if (v > 65472) v = 65472; } else { this.code -= b; this.range -= b; v = q - (Math.imul(q, RATE[n]) >> 16); if (v < 64) v = 64; }
    p[c] = v; if (n < LIM) this.n[c] = n + 1; while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.at++]; } return y;
  }
}
/** the four quarters of every cell as expected from the cells around; neighbours without people do not count */
function quarters(p, w, h, n, e) {
  const s = w + 2, t = 2 * w + 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y + 1) * s + x + 1, o = (2 * y + 1) * t + 2 * x + 1, P = p[i]; if (n === 0 || n === 4) { e[o] = e[o + 1] = e[o + t] = e[o + t + 1] = P; continue; } if (!P && n < 3) continue;
    const N = p[i - s] || P, S = p[i + s] || P, E = p[i + 1] || P, V = p[i - 1] || P, a = 9 * P + 8;
    e[o] = a + 3 * (N + V) + (p[i - s - 1] || P) >> 4; e[o + 1] = a + 3 * (N + E) + (p[i - s + 1] || P) >> 4; e[o + t] = a + 3 * (S + V) + (p[i + s - 1] || P) >> 4; e[o + t + 1] = a + 3 * (S + E) + (p[i + s + 1] || P) >> 4;
  }
}
/** the same for the picture itself, in people per km2: the people of a cell are shared out among its quarters, none is lost */
function shared(p, w, h, cut, v) {
  const s = w + 2, t = 2 * w + 2, e = new Float32Array(v.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y + 1) * s + x + 1, o = (2 * y + 1) * t + 2 * x + 1; if (cut[i]) { e[o] = PER[v[o]]; e[o + 1] = PER[v[o + 1]]; e[o + t] = PER[v[o + t]]; e[o + t + 1] = PER[v[o + t + 1]]; continue; } const P = p[i]; if (!P) continue;
    const N = p[i - s] || P, S = p[i + s] || P, E = p[i + 1] || P, V = p[i - 1] || P, A = p[i - s - 1] || P, B = p[i - s + 1] || P, C = p[i + s - 1] || P, D = p[i + s + 1] || P, a = 9 * P, k = 4 * P / (36 * P + 6 * (N + S + E + V) + A + B + C + D);
    e[o] = (a + 3 * (N + V) + A) * k; e[o + 1] = (a + 3 * (N + E) + B) * k; e[o + t] = (a + 3 * (S + V) + C) * k; e[o + t + 1] = (a + 3 * (S + E) + D) * k;
  }
  return e;
}
/** one row of cells of map n: is a cell cut into quarters, and if so, what are they? */
function line(o, y, up, kids) {
  const { r, w, n, p, cut } = o, s = w + 2, w2 = 2 * w, dense = o.a[1], built = o.a[2], town = o.cuts[1];
  for (let x = 0; x < w; x++) {
    if (up && !up[y * w + x]) continue; const i = (y + 1) * s + x + 1, P = p[i]; if (n === 0 ? !P || P >= 144 : n < 3 ? !P : !built[i]) continue;
    let q = lg((Math.abs(p[i - 1] - P) + Math.abs(p[i - s] - P) + Math.abs(p[i + 1] - P) + Math.abs(p[i + s] - P) >> 4) + 1), m = (dense[i] >> 4) - 14; if (q > 7) q = 7; m = m < 0 ? 0 : m > 95 ? 15 : m / 6 | 0;
    if (!r.bit(FLAG + n * 1280 + (((cut[i - 1] + cut[i - s] + cut[i - s + 1] + cut[i - s - 1]) * 16 + m) * 8 + q) * 2 + (n > 1 ? town[i] : 0))) continue; cut[i] = 1; const k = 2 * y * w2 + 2 * x, j = (2 * y + 1) * (w2 + 2) + 2 * x + 1; kids[k] = kids[k + 1] = kids[k + w2] = kids[k + w2 + 1] = 1;
    if (n === 0 || n === 4) for (q = 0; q < 4; q++) few(o, P, j + (q >> 1) * (w2 + 2) + (q & 1)); else { let zeros = 0; for (q = 0; q < 4; q++) zeros += quarter(o, P, q, j + (q >> 1) * (w2 + 2) + (q & 1), zeros); }
  }
}
/** a map of few classes: land, decade */
function few(o, P, j) {
  const { r, c, n } = o, t = 2 * o.w + 2; if (n && !o.next[2][j]) { c[j] = 0; return; } const A = c[j - 1] >> 4, B = c[j - t] >> 4, x = n ? TREE + 1600 + (((P >> 4) * 5 + A) * 5 + B) * 5 + (o.l < 4 ? 625 : 0) : TREE + (((P >> 4) * 4 + ZONE[A]) * 4 + ZONE[B]) * 10; let u = 0;
  if (n) while (u < 4 && r.bit(x + u)) u++; else if (r.bit(x + 9)) u = 9; else if (!r.bit(x)) { u = 2 + r.bit(x + 1); u = u * 2 + r.bit(x + u); u = u * 2 + r.bit(x + u) - 7; } c[j] = u << 4;
}
/** a map of steps: people, height, work. Gives 1 if there is nobody or no building, else 0 */
function quarter(o, P, q, j, zeros) {
  const { r, c, n, K, F, NB, next, exp, guess, doubt, limits } = o, b0 = c[j], np = next[1]; K[q] = 0; if (n === 3 && !next[2][j]) { c[j] = 0; return 0; }
  let none = 0; for (let u = 0; u < 8; u++) { const a = c[j + NB[u]]; if (a) F[u] = a - b0; else { none++; F[u] = n === 3 ? -b0 : 0; } }
  if (n < 3) { const land = next[0][j] >> 4; if (r.bit(ZERO + (n - 1) * 1152 + (((none * 4 + (land === 0 ? 1 : land === 9 ? 2 : 0)) * 2 + (n === 2 && np[j] ? 1 : 0)) * 4 + zeros) * 4 + (P >> 7 > 3 ? 3 : P >> 7))) { c[j] = 0; return 1; } }
  F[8] = P - b0; let g = (n - 1) * 16 + q * 4, nf = 10;
  if (n === 1) { let v = 4 * LIN[P]; for (let u = 0; u < q; u++) v -= LIN[K[u]]; v = v / (4 - q) | 0; v = v < 64 ? 1 : step(v); if (v < P - 160) v = P - 160; if (v > P + 208) v = P + 208; F[9] = v - b0; v = P - v + 24; g += v < 24 ? 0 : v > 95 ? 3 : v / 24 | 0; } // what the quarters not yet known must add up to
  else { let v = 4 * P; for (let u = 0; u < q; u++) v -= K[u] || (n === 2 ? P : 0); v = Math.floor(v / (4 - q)) - P; F[9] = v < -64 ? -64 : v > 64 ? 64 : v; F[10] = np[j] ? np[j] - exp[1][j] : 0; nf = 11; if (n === 3) { F[11] = next[2][j] - exp[2][j]; nf = 12; } }
  const lv = o.level[g * 6 + o.lev]; g *= NW; let a = guess[g + 13] * b0 + guess[g + 14] * 16, b = doubt[g + 13] * b0 + doubt[g + 14] * 16 + lv * 16; for (let u = 0; u < nf; u++) { const f = F[u]; a += f * guess[g + u]; b += (f < 0 ? -f : f) * doubt[g + u]; }
  a = b0 + (a >> 10) + 8; b >>= 10; let sg = 0; while (sg < 15 && b >= limits[sg]) sg++; const fr = (a & 15) >> 2, base = REST + (n - 1) * 520, low = n === 3 ? 0 : 1; a >>= 4; if (a < low) a = low; if (a > LAST[n]) a = LAST[n];
  if (!r.bit(base + sg * 4 + fr)) { // off by how much: the sign, the power of two, then the rest from the top
    const plus = r.bit(base + 64 + sg * 4 + fr), x = base + 128 + sg * 24; let z = 0, d = 1; while (z < 6 && r.bit(x + z)) z++;
    if (z) { d = 2 + r.bit(x + (z === 1 ? 7 : 2 + z * 3)); if (z > 1) { d = d * 2 + r.bit(x + 1 + z * 3 + d); for (let u = z - 3; u >= 0; u--) d = d * 2 + r.bit(base + 512 + u); } } a += plus ? d : -d;
  }
  K[q] = c[j] = a << 4; return 0;
}
export class World {
  static async open(b) {
    const o = new World(), d = new DataView(b.buffer, b.byteOffset); if (d.getUint32(0, true) !== 0x31444C57) throw Error('not a world file'); const len = d.getUint32(4, true), z = new Uint8Array(await new Response(new Blob([b.subarray(8, 8 + len)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), v = new DataView(z.buffer); let k = 0;
    const i16 = n => Int32Array.from({ length: n }, () => (k += 2, v.getInt16(k - 2, true)));
    o.p = Uint16Array.from(z.subarray(0, NCTX), q => Math.min(65472, Math.max(64, Math.round(65536 / (1 + Math.exp(-((q || 128) - 128) / 20)))))); k = NCTX + (NCTX & 1); o.guess = i16(3 * 16 * NW); o.doubt = i16(3 * 16 * NW); o.level = i16(3 * 16 * 6); o.limits = i16(15);
    const top = [0, 1, 2, 3, 4].map(() => { const a = new Int16Array(18 * 34); for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) a[(y + 1) * 34 + x + 1] = z[k++] * 16; return a; }); let at = 8 + len; o.b = new Uint8Array(b.length + 8); o.b.set(b); /* a stream may look a little past its end */ const all = v.getUint32(k, true); k += 4; o.from = new Uint32Array(2048); const first = at; at += all; for (let i = 0; i < 2048; i++, k += 3) { const n = z[k] | z[k + 1] << 8 | z[k + 2] << 16; if (n) o.from[i] = at; at += n; }
    o.kept = new Map(); o.room = 48e6; o.used = 0; const people = new Float32Array(18 * 34); top.forEach((a, n) => o.rim(a, 32, 16, n, TOP)); top[1].forEach((q, i) => { people[i] = PER[q]; }); o.grid = o.walk(new Bits(o.b, first, o.p), { a: top, live: null, people }, 32, 16, TOP, MID, -1, true); return o;
  }
  /** the ring of cells around a grid: around the world itself, around a tile the 156 km grid */
  rim(a, w, h, n, l, tile = -1, from) {
    const s = w + 2; if (tile < 0) { for (let y = 1; y <= h; y++) { a[y * s] = a[y * s + w]; a[y * s + w + 1] = a[y * s + 1]; } a.copyWithin(0, s, 2 * s); a.copyWithin((h + 1) * s, h * s, (h + 1) * s); return; }
    const g = from || this.grid[MID].a[n], b = MID - l, ty = (tile >> 6) * TB, tx = (tile & 63) * TB, put = (y, x) => { a[(y + 1) * s + x + 1] = g[(Math.min(MH - 1, Math.max(0, ty + (y >> b))) + 1) * (MW + 2) + ((tx + (x >> b)) & MW - 1) + 1]; };
    for (let i = -1; i <= w; i++) { put(-1, i); put(h, i); put(i, -1); put(i, w); }
  }
  /** down from grid l to grid end; what lies between is dropped, but for all = true */
  walk(r, o, w, h, l, end, tile, all) {
    const kept = {};
    for (; l > end; l--) {
      const w2 = 2 * w, h2 = 2 * h, t = w2 + 2, next = [], exp = [], cuts = [], live = [];
      for (let n = 0; n < 5; n++) { const c = new Int16Array((h2 + 2) * t); quarters(o.a[n], w, h, n, c); this.rim(c, w2, h2, n, l - 1, tile); next.push(c); exp.push(n === 1 || n === 2 ? c.slice() : c); cuts.push(new Uint8Array((w + 2) * (h + 2))); live.push(new Uint8Array(w2 * h2)); }
      const job = { r, l, w, n: 0, p: null, c: null, cut: null, a: o.a, next, exp, cuts, K: new Int32Array(4), F: new Int32Array(12), NB: [-1, -t, -t - 1, -t + 1, 1, t, t - 1, t + 1], guess: this.guess, doubt: this.doubt, level: this.level, limits: this.limits, lev: Math.min(l, 6) - 1 };
      for (let n = 0; n < 5; n++) { job.n = n; job.p = o.a[n]; job.c = next[n]; job.cut = cuts[n]; for (let y = 0; y < h; y++) line(job, y, o.live && o.live[n], live[n]); }
      const people = shared(o.people, w, h, cuts[1], next[1]); this.rim(people, w2, h2, 1, l - 1, tile, tile < 0 ? null : this.grid[MID].people); if (tile < 0) next.forEach((a, n) => this.rim(a, w2, h2, n, l - 1)); w = w2; h = h2; o = { a: next, live, people }; if (all) kept[l - 1] = o;
    }
    return all ? kept : o;
  }
  /** one tile of grid l (0 the finest, 1.2 km, to 6, 78 km): { a: [land, people, height, work, decade] in 1/16 of a class, people: per km2 of land, w }, each with a ring of one cell around; null where nobody lives */
  tile(k, l) {
    if (!this.from[k]) return null; const id = k * 8 + l, old = this.kept.get(id); if (old) { this.kept.delete(id); this.kept.set(id, old); return old; }
    const g = this.grid[MID], y0 = (k >> 6) * TB, x0 = (k & 63) * TB, cut = (a, T, r) => { const o = new T((TB + 2 * r) ** 2); for (let y = -r; y < TB + r; y++) for (let x = -r; x < TB + r; x++) o[(y + r) * (TB + 2 * r) + x + r] = a[(Math.min(MH - 1, Math.max(0, y0 + y)) + r) * (MW + 2 * r) + ((x0 + x) & MW - 1) + r]; return o; };
    const o = this.walk(new Bits(this.b, this.from[k], this.p), { a: g.a.map(a => cut(a, Int16Array, 1)), live: g.live.map(a => cut(a, Uint8Array, 0)), people: cut(g.people, Float32Array, 1) }, TB, TB, MID, l, k); o.live = null; o.size = o.people.length * 14; this.kept.set(id, o); this.used += o.size;
    for (const [i, q] of this.kept) { if (this.used <= this.room || i === id) break; this.kept.delete(i); this.used -= q.size; } return o;
  }
  /** one value at a point, read from grid l (0 the finest, 9 the coarsest) */
  get(key, lat, lon, l) {
    const w = W >> l, h = H >> l, n = TS >> l, sh = 9 - l; let u = (lon + 180) / 360 * w - .5, v = (90 - lat) / 180 * h - .5; const x = Math.floor(u), y = Math.floor(v); u -= x; v -= y; let sum = 0, all = 0, best = 0, dec = 0; const far = l >= MID ? this.grid[l] : null;
    for (let q = 0; q < 4; q++) {
      const Y = Math.min(h - 1, Math.max(0, y + (q >> 1))), X = x + (q & 1) & w - 1, f = (q & 1 ? u : 1 - u) * (q >> 1 ? v : 1 - v); let t = far, i; if (far) i = (Y + 1) * (w + 2) + X + 1; else { const k = (Y >> sh) * 64 + (X >> sh); t = this.lk === k * 8 + l ? this.lt : (this.lk = k * 8 + l, this.lt = this.tile(k, l)); i = ((Y & n - 1) + 1) * (n + 2) + (X & n - 1) + 1; }
      if (!t) { if (key === 'people') { const g = this.grid[MID]; all += f * SHARE[g.a[0][((Y >> MID - l) + 1) * (MW + 2) + (X >> MID - l) + 1] >> 4]; } continue; }
      if (key === 'people') { const d = t.people[i], s = f * Math.max(SHARE[t.a[0][i] >> 4], d ? .02 : 0); sum += s * d; all += s; continue; } const g = t.a[2][i]; if (!g) continue; // no buildings
      if (key === 'decade') { if (f > best) { best = f; dec = 1970 + (t.a[4][i] >> 4) * 10; } } else { sum += f * (key === 'height' ? HIGH[g] : t.a[3][i] / 240); all += f; }
    }
    return key === 'decade' ? dec : all > 0 ? sum / all : 0;
  }
  /** people per km2 of land, mean height of the buildings in metres (0: none), share of the building volume that is not homes (0..1), decade in which half of today's buildings stood (1970: before 1980; 0: no buildings) */
  at(lat, lon) { return { people: this.get('people', lat, lon, 0), height: this.get('height', lat, lon, 0), work: this.get('work', lat, lon, 0), decade: this.get('decade', lat, lon, 0) }; }
  /** many points: out[i] = value of key ('people', 'height', 'work' or 'decade') at LA[i], LO[i] for i0 <= i < i1. apart: degrees from point to point; with it, maps of large regions come from the coarser grids, fast and without flicker */
  row(LA, LO, i0, i1, key, out, apart = 0) { const l = Math.min(TOP - 1, Math.max(0, Math.floor(Math.log2(Math.max(apart, 1e-9) * W / 360) + .01))); for (let i = i0; i < i1; i++) out[i] = this.get(key, LA[i], LO[i], l); return out; }
}
