// Which records of the houses (form.js) a picture needs: tiles of 75 m, each with its bounds, are left out when they lie outside the view or behind nearer walls;
// of the others every class is drawn as finely as its size on the screen asks for, or not at all. Pure functions; homes.js does the drawing.
import { LISTS, CLASSES } from './form.js';
/** shapes the records are drawn with: tris each, and how many records one instance takes at most (few where most tiles hold few) */
export const MESH = [['house', 'boxes', 26, 16], ['plain house', 'boxes', 14, 16], ['lidded', 'boxes', 10, 16], ['sheet', 'sheets', 2, 32], ['face', 'faces', 2, 16], ['yard', 'grounds', 8, 16], ['strip', 'grounds', 4, 16], ['crown', 'crowns', 64, 8], ['crown, simpler', 'crowns', 24, 16], ['crown, far', 'crowns', 8, 32]].map(([name, list, tris, most]) => ({ name, list, tris, most }));
const NAMES = Object.keys(LISTS), NO = -1;
/** s: metres, the size of the smallest thing worth drawing there. For each class the shape, or none: gutters are .2 m, posts .15, crates .5 to 1.9, yard walls 1 to 2, sheds 2 to 2.7 high */
const END = Infinity, PICK = { boxes: [[[.3, 0], [END, 1]], [[END, 2]], [[2.4, 2]], [[.8, 2]]], sheets: [[[END, 3]], [[1.6, 3]], [[.25, 3]]], faces: [[[END, 4]]], grounds: [[[5, 5]], [[END, 6]]], crowns: [[[.1, 7], [.6, 8], [END, 9]]] };
/** a group of records: list k (number l), class c, and up to which size it is drawn with which shape */
const group = (k, l, c, till) => ({ k, l, c, till, pick: s => { for (const [e, q] of till) if (s < e) return q; return NO; } });
const ALL = NAMES.flatMap((k, l) => CLASSES[k].map((_, c) => group(k, l, c, PICK[k][c]))), SOLID = ALL.filter(g => g.k !== 'grounds' && g.k !== 'crowns'), LEAF = [group('crowns', 4, 0, [[.25, 7], [.6, 8], [END, 9]])];
/** what stands near enough to hide a lot, in its plainest shape: laid down first */
const FIRST = [[0, 0, 1], [0, 1, 2], [1, 0, 3], [1, 1, 3], [2, 0, 4]].map(([l, c, mesh]) => group(NAMES[l], l, c, [[END, mesh]]));
export const WHAT = { all: ALL, cast: SOLID, crown: LEAF, first: FIRST };
/** the sizes at which anything changes its shape. Between two of them all is drawn alike, so what a tile costs and which shapes it takes are looked up, not worked out */
const TILL = [...new Set(Object.values(WHAT).flatMap(w => w.flatMap(g => g.till.map(t => t[0]))))].filter(e => e < END).sort((a, b) => a - b), STEPS = TILL.length + 1, level = s => { let i = 0; while (i < TILL.length && s >= TILL[i]) i++; return i; };
for (const w of Object.values(WHAT)) w.shape = Int8Array.from({ length: w.length * STEPS }, (_, i) => w[i / STEPS | 0].pick(i % STEPS ? TILL[i % STEPS - 1] : 0));
/** the boxes of one piece, laid out as tiles: its tiles, then every two rows of them, then all. Records lie row after row, so each of these is one run in every class. from: first tile of each, to: the one after its last */
const boxes = m => { if (m.all) return m.all; const K = m.tiles, nt = K.length / 8, R = []; for (let t = 0; t < nt; t++) { const r = K[t * 8] >> 5, l = R[R.length - 1]; if (l && l[0] === r) l[2] = t + 1; else R.push([r, t, t + 1]); } R.push([9, 0, nt]);
  const n = nt + R.length, low = new Float64Array(n).fill(1e9) /* the lowest top of any tile in it */, B = new Float64Array(n * 8), from = new Uint32Array(n), to = new Uint32Array(n); B.set(K); for (let t = 0; t < nt; t++) { from[t] = t; to[t] = t + 1; }
  R.forEach(([, a, b], j) => { const o = (nt + j) * 8; from[nt + j] = a; to[nt + j] = b; for (let i = 1; i < 4; i++) { let lo = 1e9, hi = -1e9; for (let t = a; t < b; t++) { lo = Math.min(lo, K[t * 8 + i] - K[t * 8 + i + 3]); hi = Math.max(hi, K[t * 8 + i] + K[t * 8 + i + 3]); if (i === 3) low[nt + j] = Math.min(low[nt + j], K[t * 8 + 3] + K[t * 8 + 6]); } B[o + i] = (lo + hi) / 2; B[o + i + 3] = (hi - lo) / 2 + .01; } }); return m.all = { B, low, from, to, nt, n, last: n - 1 }; };
/** of one piece, made when first asked: the triangles of all tiles before a tile, at each step */
function costs(m, what) {
  const had = (m.costs ||= new Map()).get(what); if (had) return had; const nt = m.tiles.length / 8, C = new Uint32Array((nt + 1) * STEPS);
  for (let t = 0; t < nt; t++) for (let s = 0; s < STEPS; s++) { let n = C[t * STEPS + s]; what.forEach((g, i) => { const at = m.at[g.k], q = what.shape[i * STEPS + s]; if (q >= 0) n += (at[g.c * nt + t + 1] - at[g.c * nt + t]) * MESH[q].tris; }); C[(t + 1) * STEPS + s] = n; }
  m.costs.set(what, C); return C;
}
const SAMP = new Set([0x8B5E, 0x8B5F, 0x8DC1, 0x8B62, 0x8DD2]);
/** set only these uniforms of the program in use; its textures keep the units that program.use gave them */
export function more(gl, p, v) {
  const U = p.done(); if (!p.unit) { p.unit = {}; let u = 0; for (const k in U) if (SAMP.has(U[k].t)) p.unit[k] = u++; }
  for (const k in v) { const q = U[k], x = v[k]; if (!q || x === undefined || x === null) continue; const { l, t } = q; if (t === 0x1406) x.length ? gl.uniform1fv(l, x) : gl.uniform1f(l, x); else if (t === 0x8B50) gl.uniform2fv(l, x); else if (t === 0x8B51) gl.uniform3fv(l, x); else if (t === 0x8B52) gl.uniform4fv(l, x); else if (t === 0x1404) gl.uniform1i(l, x); else if (t === 0x8B5C) gl.uniformMatrix4fv(l, false, x); else { gl.activeTexture(gl.TEXTURE0 + p.unit[k]); gl.bindTexture(x.target, x.tex); } }
}
/** Runs of records in a row, by shape. A house here is { m: records, pages: list -> where they lie in the textures, slot: its row in the table of pieces } */
export class Runs {
  constructor() { this.r = MESH.map(() => []); }
  /** the tiles V = [{ n: number in list, t: tile, to: the one after the last, d: distance }]; neighbours are joined */
  lay(V, list, size, what) {
    const R = this.r, { shape } = what, m = what.length; for (const { n, t, to = t + 1, d } of V) { const M = list[n].m, nt = M.tiles.length / 8, s = level(size(d)); for (let g = 0; g < m; g++) { const q = shape[g * STEPS + s]; if (q < 0) continue; const { k: K, l, c } = what[g], at = M.at[K], a = at[c * nt + t], b = at[c * nt + to]; if (a === b) continue; const r = R[q], k = r.length; if (k && r[k - 1] === a && r[k - 4] === n && r[k - 3] === l) r[k - 1] = b; else r.push(n, l, a, b); } } return this;
  }
  /** cut to pages and to what an instance takes. page: records on a page by list, place(id, record, list) -> [bank, first word]. Gives the instances of all draws in one array, and the draws */
  take(list, per, place) {
    const D = [], parts = []; let tris = 0, records = 0, off = 0; this.r.forEach((r, q) => { const { most, tris: t } = MESH[q], by = []; for (let i = 0; i < r.length; i += 4) { const h = list[r[i]], l = r[i + 1], P = h.pages[l], n = per[l]; let a = r[i + 2]; const b = r[i + 3]; records += b - a; tris += (b - a) * t; while (a < b) { const p = a / n | 0, e = Math.min(b, (p + 1) * n, a + most), [bank, x] = place(P[p], a - p * n, l); (by[bank] ||= []).push(x, e - a | h.slot << 8); a = e; } }
      by.forEach((o, bank) => { D.push({ mesh: q, bank, off, n: o.length / 2 }); parts.push(o); off += o.length; }); r.length = 0; });
    const data = new Uint32Array(off); let k = 0; for (const o of parts) { data.set(o, k); k += o.length; } return { data, draws: D, tris, records };
  }
}
/** triangles of these tiles at this fineness, without laying them */
export function count(V, list, size, what) { let n = 0; for (const { n: h, t, to = t + 1, d } of V) { const C = costs(list[h].m, what), s = level(size(d)); n += C[to * STEPS + s] - C[t * STEPS + s]; } return n; }
/** the planes in the axes of a piece, four numbers each */
const edges = ({ E, N, up }, b, planes) => { const Q = new Float64Array(planes.length * 4); planes.forEach((p, i) => { Q[i * 4] = p[0] * E[0] + p[1] * E[1] + p[2] * E[2]; Q[i * 4 + 1] = p[0] * N[0] + p[1] * N[1] + p[2] * N[2]; Q[i * 4 + 2] = p[0] * up[0] + p[1] * up[1] + p[2] * up[2]; Q[i * 4 + 3] = p[0] * b[0] + p[1] * b[1] + p[2] * b[2] + (p[3] || 0); }); return Q; };
const out = (K, k, Q) => { const x = K[k + 1], y = K[k + 2], z = K[k + 3], a = K[k + 4], b = K[k + 5], c = K[k + 6]; for (let i = 0; i < Q.length; i += 4) { const q = Q[i], r = Q[i + 1], s = Q[i + 2]; if (q * x + r * y + s * z + Q[i + 3] < -((q < 0 ? -q : q) * a + (r < 0 ? -r : r) * b + (s < 0 ? -s : s) * c)) return true; } return false; };
/** the planes that cut through this box; those that have all of it inside need not be asked of its tiles. null: it lies outside */
const cutting = (m, Q) => { const { B, last } = boxes(m), K = B.subarray(last * 8); if (out(K, 0, Q)) return null; const o = []; for (let i = 0; i < Q.length; i += 4) { const [q, r, s, w] = Q.subarray(i, i + 4); if (q * K[1] + r * K[2] + s * K[3] + w < Math.abs(q) * K[4] + Math.abs(r) * K[5] + Math.abs(s) * K[6] + .01) o.push(q, r, s, w); } return Float64Array.from(o); };
/** the tiles a shadow map sees; a piece that lies wholly inside is one entry. list: [{ m, E, N, up, b: middle of the piece from the camera }]; planes: [x, y, z, w], inside is positive */
export function visible(list, planes) { const V = []; list.forEach((h, n) => { const K = h.m.tiles, Q = K.length ? cutting(h.m, edges(h, h.b, planes)) : null; if (Q && !Q.length) V.push({ n, t: 0, to: K.length / 8, d: 0 }); else if (Q) { let l = null; for (let k = 0, t = 0; k < K.length; k += 8, t++) if (!out(K, k, Q)) { if (l && l.to === t) l.to++; else V.push(l = { n, t, to: t + 1, d: 0 }); } } }); return V; }
/** how high walls reach in every direction around the eye. Nothing behind a wall and below its top can be seen, for the wall stands on the ground. Directions: 0 to 4 once around, without trigonometry */
const BINS = 2048, turn = (x, y) => (y >= 0 ? x >= 0 ? y / (x + y || 1) : 1 - x / (y - x) : x < 0 ? 2 + y / (x + y) : 3 + x / (x - y)) * (BINS / 4), wrap = v => v > BINS / 2 ? v - BINS : v < -BINS / 2 ? v + BINS : v;
export class Horizon {
  constructor() { this.h = new Float32Array(BINS); this.head = new Int32Array(512).fill(-1); this.w = new Float64Array(4 * 8192); this.n = 0; this.top = 0; this.clear(); }
  clear() { this.old = []; this.h.fill(-99); this.head.fill(-1); this.n = this.top = this.done = 0; }
  /** a wall from x0 y0 to x1 y1 with its top at z, all from the eye */
  wall(x0, y0, x1, y1, z) { const a = turn(x0, y0), d = wrap(turn(x1, y1) - a), lo = Math.ceil(d < 0 ? a + d : a), hi = Math.floor(d < 0 ? a : a + d); if (hi <= lo) return; const far = Math.sqrt(Math.max(x0 * x0 + y0 * y0, x1 * x1 + y1 * y1)); let s = z / far; if (z < 0) { const ex = x1 - x0, ey = y1 - y0, t = Math.min(1, Math.max(0, -(x0 * ex + y0 * ey) / (ex * ex + ey * ey))); const px = x0 + ex * t, py = y0 + ey * t; s = z / Math.max(.1, Math.sqrt(px * px + py * py)); } const k = Math.min(this.head.length - 1, far / 4 | 0), i = this.n; if (i + 4 > this.w.length) { const w = this.w; this.w = new Float64Array(w.length * 2); this.w.set(w); } const w = this.w; w[i] = lo; w[i + 1] = hi; w[i + 2] = s; w[i + 3] = this.head[k]; this.head[k] = i; this.n += 4; if (k >= this.top) this.top = k + 1; }
  /** let the walls count that are nearer than d */
  upTo(d) { const n = Math.min(this.top, d / 4 | 0), { h, w, head } = this; for (; this.done < n; this.done++) { if (this.done === 10 || this.done === 25 || this.done === 60) this.old.push([this.done * 4, h.slice()]); for (let i = head[this.done]; i >= 0; i = w[i + 3]) { const s = w[i + 2]; for (let k = w[i], e = w[i + 1]; k < e; k++) { const b = k & BINS - 1; if (h[b] < s) h[b] = s; } } } }
  /** the walls nearer than d, or somewhat fewer: for things that are not looked at in order */
  before(d) { let r = null; for (const [n, h] of this.old) if (n <= d) r = h; return r; }
  /** does all that rises to s (height by distance) in the width of this box stand above the walls? */
  clears(x, y, a, b, s) { const m = turn(x, y), h = this.h; let lo = 0, hi = 0; for (let i = 0; i < 4; i++) { const v = wrap(turn(x + (i & 1 ? a : -a), y + (i & 2 ? b : -b)) - m); if (v < lo) lo = v; if (v > hi) hi = v; } for (let k = Math.floor(m + lo), e = Math.floor(m + hi); k <= e; k++) if (h[k & BINS - 1] >= s) return false; return true; }
  /** is something small and far away hidden: middle x y, half its width, top z. Quicker than hides() and never says yes when that would say no: it takes the width a little too large */
  covers(x, y, r, z) { const d = Math.sqrt(x * x + y * y), m = turn(x, y), w = r / (d - r) * (BINS / 4) + 1, s = z / (z > 0 ? d - r : d + r) + .003, h = this.h; for (let k = Math.floor(m - w), e = Math.floor(m + w); k <= e; k++) if (h[k & BINS - 1] < s) return false; return true; }
  /** is a box hidden: middle x y, half sizes, top z, its nearest distance */
  hides(x, y, a, b, z, d, h = this.h) { if (d < 4) return false; const m = turn(x, y); let lo = 0, hi = 0; for (let i = 0; i < 4; i++) { const v = wrap(turn(x + (i & 1 ? a : -a), y + (i & 2 ? b : -b)) - m); if (v < lo) lo = v; if (v > hi) hi = v; } const s = (z > 0 ? z / d : z / Math.sqrt((Math.abs(x) + a) ** 2 + (Math.abs(y) + b) ** 2)) + .003; for (let k = Math.floor(m + lo), e = Math.floor(m + hi); k <= e; k++) if (h[k & BINS - 1] < s) return false; return true; }
}
/** a double row far away: whole if all of it shows, else those of its tiles that do */
function row(H, X, t, e, d, n, f, far) {
  const { B, from, to } = X, k = t * 8, [ex, ey, ez, , Q] = e, z = X.low[t] + ez; if (!Q.length && z > 0 && H.clears(B[k + 1] + ex, B[k + 2] + ey, B[k + 4], B[k + 5], z / Math.sqrt((Math.abs(B[k + 1] + ex) + B[k + 4]) ** 2 + (Math.abs(B[k + 2] + ey) + B[k + 5]) ** 2))) { far.push({ n, t: from[t], to: to[t], d }); return; }
  let l = null; for (let a = from[t], b = to[t]; a < b; a++) { const o = a * 8; if (Q.length && out(B, o, Q) || H.covers(B[o + 1] + ex, B[o + 2] + ey, B[o + 4] + B[o + 5], B[o + 3] + ez + B[o + 6])) continue; if (l && l.to === a) l.to++; else far.push(l = { n, t: a, to: a + 1, d }); }
}
/** metres: a piece that is farther away is looked at in double rows of tiles, ten times fewer */
const ROWS = 800;
/** the tiles the camera sees of all towns, nearest first and far away in the order they are stored. list as above, with walls: see form.js. A piece that lies outside the view, or behind the walls that stand before it, is left out as a whole */
export function seen(list, planes, H) {
  let c = 0; const eyes = list.map((h, n) => {
    const K = h.m.tiles, Q = K.length ? cutting(h.m, edges(h, h.b, planes)) : null; if (!Q) return null; const { E, N, up, b } = h, ex = b[0] * E[0] + b[1] * E[1] + b[2] * E[2], ey = b[0] * N[0] + b[1] * N[1] + b[2] * N[2], ez = b[0] * up[0] + b[1] * up[1] + b[2] * up[2]; const X = boxes(h.m), A = X.B, z = X.last * 8, fx = Math.max(0, Math.abs(A[z + 1] + ex) - A[z + 4]), fy = Math.max(0, Math.abs(A[z + 2] + ey) - A[z + 5]), rows = fx * fx + fy * fy > ROWS * ROWS; room(c + X.n);
    for (let k = rows ? X.nt * 8 : 0, to = (rows ? X.last : X.nt) * 8, K = A; k < to; k += 8) { if (Q.length && out(K, k, Q)) continue; const x = K[k + 1] + ex, y = K[k + 2] + ey, z = K[k + 3] + ez, dx = Math.max(0, Math.abs(x) - K[k + 4]), dy = Math.max(0, Math.abs(y) - K[k + 5]), dz = Math.max(0, Math.abs(z) - K[k + 6]), f = Math.sqrt(dx * dx + dy * dy), i = c * 6; F[i] = f; const near = Math.sqrt(f * f + dz * dz); F[i + 1] = rows ? Math.max(near, Math.min(near * 1.3, Math.sqrt(x * x + y * y + z * z))) : near; /* a row is as fine as its middle asks for */ F[i + 2] = x; F[i + 3] = y; F[i + 4] = z; F[i + 5] = n * 512 + k / 8; c++; }
    return [ex, ey, ez, 0, Q]; });
  c = Math.min(c, 65536); const I = order(c), V = [], far = []; H.clear();
  for (let j = 0; j < c; j++) {
    const i = I[j] % 65536 * 6, n = F[i + 5] / 512 | 0, t = F[i + 5] % 512, e = eyes[n], f = F[i]; if (e[3] < 0) continue; const { m, walls: W } = list[n], X = boxes(m), K = X.B, k = t * 8; H.upTo(f);
    if (!e[3]) { const z = X.last * 8, x = K[z + 1] + e[0], y = K[z + 2] + e[1], dx = Math.max(0, Math.abs(x) - K[z + 4]), dy = Math.max(0, Math.abs(y) - K[z + 5]); if (H.hides(x, y, K[z + 4], K[z + 5], K[z + 3] + e[2] + K[z + 6], Math.sqrt(dx * dx + dy * dy))) { e[3] = -1; continue; } e[3] = 1; } // its nearest tile comes first
    if (H.hides(F[i + 2], F[i + 3], K[k + 4], K[k + 5], F[i + 4] + K[k + 6], f)) continue; if (t >= X.nt) { row(H, X, t, e, F[i + 1], n, f, far); continue; } (F[i + 1] < 500 ? V : far).push({ n, t, to: t + 1, d: F[i + 1] });
    if (f < 500) { const v = W.v, [ex, ey, ez] = e; for (let i = W.n[t] * 5, o = W.n[t + 1] * 5; i < o; i += 5) H.wall(v[i] + ex, v[i + 1] + ey, v[i + 2] + ex, v[i + 3] + ey, v[i + 4] + ez); }
  }
  far.sort((a, b) => a.n - b.n || a.t - b.t); /* far away long runs count more than order */ for (const c of far) V.push(c); return V;
}
/** the tiles in view, six numbers each: distance over the ground, distance, place from the eye, piece and tile */
let F = new Float64Array(6 * 4096), I_ = new Float64Array(4096); const room = n => { if (n * 6 <= F.length) return; const o = F; F = new Float64Array(n * 12); F.set(o); I_ = new Float64Array(n * 2); };
/** their numbers by distance, to a millimetre: distance and number in one, so that they sort without being compared by us */
const order = c => { c = Math.min(c, 65536); for (let i = 0; i < c; i++) I_[i] = Math.floor(F[i * 6] * 1000) * 65536 + i; return I_.subarray(0, c).sort(); };
