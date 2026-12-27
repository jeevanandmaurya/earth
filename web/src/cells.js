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
/** of one piece, made when first asked: which groups each tile has (at n[t]..n[t + 1] of v: group, from, to) and the triangles of a tile at each step */
function table(m, what) {
  const had = (m.tables ||= new Map()).get(what); if (had) return had; const nt = m.tiles.length / 8, n = new Uint32Array(nt + 1), v = [], cost = new Uint32Array(nt * STEPS);
  for (let t = 0; t < nt; t++) { what.forEach((g, i) => { const at = m.at[g.k], a = at[g.c * nt + t], b = at[g.c * nt + t + 1]; if (a === b) return; v.push(i, a, b); for (let s = 0; s < STEPS; s++) { const q = what.shape[i * STEPS + s]; if (q >= 0) cost[t * STEPS + s] += (b - a) * MESH[q].tris; } }); n[t + 1] = v.length; }
  const o = { n, v: Uint32Array.from(v), cost }; m.tables.set(what, o); return o;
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
  /** one class of the tiles V = [{ n: number in list, t: tile, d: distance }]; neighbours are joined */
  lay(V, list, size, what) {
    const R = this.r, { shape } = what; for (const { n, t, d } of V) { const T = table(list[n].m, what), v = T.v, s = level(size(d)); for (let i = T.n[t], e = T.n[t + 1]; i < e; i += 3) { const g = v[i], q = shape[g * STEPS + s]; if (q < 0) continue; const r = R[q], k = r.length, l = what[g].l, a = v[i + 1]; if (k && r[k - 1] === a && r[k - 4] === n && r[k - 3] === l) r[k - 1] = v[i + 2]; else r.push(n, l, a, v[i + 2]); } } return this;
  }
  /** cut to pages and to what an instance takes. page: records on a page by list, place(id, record, list) -> [bank, first word]. Gives the instances of all draws in one array, and the draws */
  take(list, per, place) {
    const D = [], parts = []; let tris = 0, records = 0, off = 0; this.r.forEach((r, q) => { const { most, tris: t } = MESH[q], by = []; for (let i = 0; i < r.length; i += 4) { const h = list[r[i]], l = r[i + 1], P = h.pages[l], n = per[l]; let a = r[i + 2]; const b = r[i + 3]; records += b - a; tris += (b - a) * t; while (a < b) { const p = a / n | 0, e = Math.min(b, (p + 1) * n, a + most), [bank, x] = place(P[p], a - p * n, l); (by[bank] ||= []).push(x, e - a | h.slot << 8); a = e; } }
      by.forEach((o, bank) => { D.push({ mesh: q, bank, off, n: o.length / 2 }); parts.push(o); off += o.length; }); r.length = 0; });
    const data = new Uint32Array(off); let k = 0; for (const o of parts) { data.set(o, k); k += o.length; } return { data, draws: D, tris, records };
  }
}
/** triangles of these tiles at this fineness, without laying them */
export function count(V, list, size, what) { let n = 0; for (const { n: h, t, d } of V) n += table(list[h].m, what).cost[t * STEPS + level(size(d))]; return n; }
/** the planes in the axes of a piece, four numbers each */
const edges = ({ E, N, up }, b, planes) => { const Q = new Float64Array(planes.length * 4); planes.forEach((p, i) => { Q[i * 4] = p[0] * E[0] + p[1] * E[1] + p[2] * E[2]; Q[i * 4 + 1] = p[0] * N[0] + p[1] * N[1] + p[2] * N[2]; Q[i * 4 + 2] = p[0] * up[0] + p[1] * up[1] + p[2] * up[2]; Q[i * 4 + 3] = p[0] * b[0] + p[1] * b[1] + p[2] * b[2] + (p[3] || 0); }); return Q; };
const out = (K, k, Q) => { const x = K[k + 1], y = K[k + 2], z = K[k + 3], a = K[k + 4], b = K[k + 5], c = K[k + 6]; for (let i = 0; i < Q.length; i += 4) { const q = Q[i], r = Q[i + 1], s = Q[i + 2]; if (q * x + r * y + s * z + Q[i + 3] < -((q < 0 ? -q : q) * a + (r < 0 ? -r : r) * b + (s < 0 ? -s : s) * c)) return true; } return false; };
/** a box round all tiles of a piece, laid out as a tile */
const hull = m => { if (m.hull) return m.hull; const K = m.tiles, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < K.length; k += 8) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], K[k + 1 + i] - K[k + 4 + i]); hi[i] = Math.max(hi[i], K[k + 1 + i] + K[k + 4 + i]); } return m.hull = Float64Array.of(0, ...lo.map((v, i) => (v + hi[i]) / 2), ...lo.map((v, i) => (hi[i] - v) / 2 + .01), 0); };
/** the planes that cut through this box; those that have all of it inside need not be asked of its tiles. null: it lies outside */
const cutting = (K, Q) => { if (out(K, 0, Q)) return null; const o = []; for (let i = 0; i < Q.length; i += 4) { const [q, r, s, w] = Q.subarray(i, i + 4); if (q * K[1] + r * K[2] + s * K[3] + w < Math.abs(q) * K[4] + Math.abs(r) * K[5] + Math.abs(s) * K[6] + .01) o.push(q, r, s, w); } return Float64Array.from(o); };
/** the tiles a shadow map sees. list: [{ m, E, N, up, b: middle of the piece from the camera }]; planes: [x, y, z, w], inside is positive */
export function visible(list, planes) { const V = []; list.forEach((h, n) => { const K = h.m.tiles, Q = K.length ? cutting(hull(h.m), edges(h, h.b, planes)) : null; if (Q) for (let k = 0; k < K.length; k += 8) if (!Q.length || !out(K, k, Q)) V.push({ n, t: k / 8, d: 0 }); }); return V; }
/** how high walls reach in every direction around the eye. Nothing behind a wall and below its top can be seen, for the wall stands on the ground. Directions: 0 to 4 once around, without trigonometry */
const BINS = 2048, turn = (x, y) => (y >= 0 ? x >= 0 ? y / (x + y || 1) : 1 - x / (y - x) : x < 0 ? 2 + y / (x + y) : 3 + x / (x - y)) * (BINS / 4), wrap = v => v > BINS / 2 ? v - BINS : v < -BINS / 2 ? v + BINS : v;
export class Horizon {
  constructor() { this.h = new Float32Array(BINS); this.near = []; this.clear(); }
  clear() { this.old = []; this.h.fill(-99); this.q = []; this.done = 0; this.near.length = 0; }
  /** a wall from x0 y0 to x1 y1 with its top at z, all from the eye */
  wall(x0, y0, x1, y1, z) { const a = turn(x0, y0), d = wrap(turn(x1, y1) - a), lo = Math.ceil(d < 0 ? a + d : a), hi = Math.floor(d < 0 ? a : a + d); if (hi <= lo) return; const far = Math.sqrt(Math.max(x0 * x0 + y0 * y0, x1 * x1 + y1 * y1)); let s = z / far; if (z < 0) { const ex = x1 - x0, ey = y1 - y0, t = Math.min(1, Math.max(0, -(x0 * ex + y0 * ey) / (ex * ex + ey * ey))); const px = x0 + ex * t, py = y0 + ey * t; s = z / Math.max(.1, Math.sqrt(px * px + py * py)); } (this.q[far / 4 | 0] ||= []).push(lo, hi, s); }
  /** let the walls count that are nearer than d */
  upTo(d) { const n = Math.min(this.q.length, d / 4 | 0), h = this.h; for (; this.done < n; this.done++) { if (this.done === 10 || this.done === 25 || this.done === 60) this.old.push([this.done * 4, h.slice()]); const w = this.q[this.done]; if (w) for (let i = 0; i < w.length; i += 3) for (let k = w[i]; k < w[i + 1]; k++) { const b = k & BINS - 1; if (h[b] < w[i + 2]) h[b] = w[i + 2]; } } }
  /** the walls nearer than d, or somewhat fewer: for things that are not looked at in order */
  before(d) { let r = null; for (const [n, h] of this.old) if (n <= d) r = h; return r; }
  /** is a box hidden: middle x y, half sizes, top z, its nearest distance */
  hides(x, y, a, b, z, d, h = this.h) { if (d < 4) return false; const m = turn(x, y); let lo = 0, hi = 0; for (let i = 0; i < 4; i++) { const v = wrap(turn(x + (i & 1 ? a : -a), y + (i & 2 ? b : -b)) - m); if (v < lo) lo = v; if (v > hi) hi = v; } const s = (z > 0 ? z / d : z / Math.sqrt((Math.abs(x) + a) ** 2 + (Math.abs(y) + b) ** 2)) + .003; for (let k = Math.floor(m + lo), e = Math.floor(m + hi); k <= e; k++) if (h[k & BINS - 1] < s) return false; return true; }
}
/** the tiles the camera sees of all towns, nearest first and far away in the order they are stored. list as above, with walls: see form.js. A piece that lies outside the view, or behind the walls that stand before it, is left out as a whole */
export function seen(list, planes, H) {
  let c = 0; const eyes = list.map((h, n) => {
    const K = h.m.tiles, Q = K.length ? cutting(hull(h.m), edges(h, h.b, planes)) : null; if (!Q) return null; const { E, N, up, b } = h, ex = b[0] * E[0] + b[1] * E[1] + b[2] * E[2], ey = b[0] * N[0] + b[1] * N[1] + b[2] * N[2], ez = b[0] * up[0] + b[1] * up[1] + b[2] * up[2]; room(c + K.length / 8);
    for (let k = 0; k < K.length; k += 8) { if (Q.length && out(K, k, Q)) continue; const x = K[k + 1] + ex, y = K[k + 2] + ey, z = K[k + 3] + ez, dx = Math.max(0, Math.abs(x) - K[k + 4]), dy = Math.max(0, Math.abs(y) - K[k + 5]), dz = Math.max(0, Math.abs(z) - K[k + 6]), f = Math.sqrt(dx * dx + dy * dy), i = c * 6; F[i] = f; F[i + 1] = Math.sqrt(f * f + dz * dz); F[i + 2] = x; F[i + 3] = y; F[i + 4] = z; F[i + 5] = n * 256 + k / 8; c++; }
    return [ex, ey, ez, 0]; });
  const I = order(c), V = [], far = []; H.clear();
  for (let j = 0; j < c; j++) {
    const i = I[j] * 6, n = F[i + 5] / 256 | 0, t = F[i + 5] % 256, e = eyes[n], f = F[i]; if (e[3] < 0) continue; const { m, walls: W } = list[n], K = m.tiles, k = t * 8; H.upTo(f);
    if (!e[3]) { const B = hull(m), x = B[1] + e[0], y = B[2] + e[1], dx = Math.max(0, Math.abs(x) - B[4]), dy = Math.max(0, Math.abs(y) - B[5]); if (H.hides(x, y, B[4], B[5], B[3] + e[2] + B[6], Math.sqrt(dx * dx + dy * dy))) { e[3] = -1; continue; } e[3] = 1; } // its nearest tile comes first
    if (H.hides(F[i + 2], F[i + 3], K[k + 4], K[k + 5], F[i + 4] + K[k + 6], f)) continue; (F[i + 1] < 500 ? V : far).push({ n, t, d: F[i + 1] });
    if (f < 500) { const v = W.v, [ex, ey, ez] = e; for (let i = W.n[t] * 5, o = W.n[t + 1] * 5; i < o; i += 5) H.wall(v[i] + ex, v[i + 1] + ey, v[i + 2] + ex, v[i + 3] + ey, v[i + 4] + ez); }
  }
  far.sort((a, b) => a.n - b.n || a.t - b.t); /* far away long runs count more than order */ for (const c of far) V.push(c); return V;
}
/** the tiles in view, six numbers each: distance over the ground, distance, place from the eye, piece and tile */
let F = new Float64Array(6 * 4096), I_ = new Uint32Array(4096); const room = n => { if (n * 6 <= F.length) return; const o = F; F = new Float64Array(n * 12); F.set(o); I_ = new Uint32Array(n * 2); };
const order = c => { for (let i = 0; i < c; i++) I_[i] = i; return I_.subarray(0, c).sort((a, b) => F[a * 6] - F[b * 6]); };
