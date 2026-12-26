// Which records of the houses (form.js) a picture needs: tiles of 75 m, each with its bounds, are left out when they lie outside the view or behind nearer walls;
// of the others every class is drawn as finely as its size on the screen asks for, or not at all. Pure functions; homes.js does the drawing.
import { LISTS, CLASSES } from './form.js';
/** shapes the records are drawn with: tris each, and how many records one instance takes at most (few where most tiles hold few) */
export const MESH = [['house', 'boxes', 26, 16], ['plain house', 'boxes', 14, 16], ['lidded', 'boxes', 10, 16], ['sheet', 'sheets', 2, 32], ['face', 'faces', 2, 16], ['yard', 'grounds', 8, 16], ['strip', 'grounds', 4, 16], ['crown', 'crowns', 64, 8], ['crown, simpler', 'crowns', 24, 16], ['crown, far', 'crowns', 8, 32]].map(([name, list, tris, most]) => ({ name, list, tris, most }));
const NAMES = Object.keys(LISTS), NO = -1;
/** s: metres, the size of the smallest thing worth drawing there. For each class the shape, or none: gutters are .2 m, posts .15, crates .5 to 1.9, yard walls 1 to 2, sheds 2 to 2.7 high */
const PICK = { boxes: [s => s < .3 ? 0 : 1, () => 2, s => s < 2.4 ? 2 : NO, s => s < .8 ? 2 : NO], sheets: [() => 3, s => s < 1.6 ? 3 : NO, s => s < .25 ? 3 : NO], faces: [() => 4], grounds: [s => s < 5 ? 5 : NO, () => 6], crowns: [s => s < .1 ? 7 : s < .6 ? 8 : 9] };
const ALL = NAMES.flatMap((k, l) => CLASSES[k].map((_, c) => ({ k, l, c, pick: PICK[k][c] }))), SOLID = ALL.filter(g => g.k !== 'grounds' && g.k !== 'crowns'), LEAF = [{ k: 'crowns', l: 4, c: 0, pick: s => s < .25 ? 7 : s < .6 ? 8 : 9 }];
/** what stands near enough to hide a lot, in its plainest shape: laid down first */
const FIRST = [[0, 0, 1], [0, 1, 2], [1, 0, 3], [1, 1, 3], [2, 0, 4]].map(([l, c, mesh]) => ({ k: NAMES[l], l, c, pick: () => mesh }));
export const WHAT = { all: ALL, cast: SOLID, crown: LEAF, first: FIRST };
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
  lay(V, list, size, what) { for (const v of V) { const m = list[v.n].m, nt = m.tiles.length / 8, s = size(v.d); for (const g of what) { const at = m.at[g.k], i = g.c * nt + v.t, a = at[i], b = at[i + 1]; if (a === b) continue; const q = g.pick(s); if (q < 0) continue; const r = this.r[q], k = r.length; if (k && r[k - 1] === a && r[k - 4] === v.n && r[k - 3] === g.l) r[k - 1] = b; else r.push(v.n, g.l, a, b); } } return this; }
  /** cut to pages and to what an instance takes. page: records on a page by list, place(id, record, list) -> [bank, first word]. Gives the instances of all draws in one array, and the draws */
  take(list, per, place) {
    const D = [], parts = []; let tris = 0, records = 0, off = 0; this.r.forEach((r, q) => { const { most, tris: t } = MESH[q], by = []; for (let i = 0; i < r.length; i += 4) { const h = list[r[i]], l = r[i + 1], P = h.pages[l], n = per[l]; let a = r[i + 2]; const b = r[i + 3]; records += b - a; tris += (b - a) * t; while (a < b) { const p = a / n | 0, e = Math.min(b, (p + 1) * n, a + most), [bank, x] = place(P[p], a - p * n, l); (by[bank] ||= []).push(x, e - a | h.slot << 8); a = e; } }
      by.forEach((o, bank) => { D.push({ mesh: q, bank, off, n: o.length / 2 }); parts.push(o); off += o.length; }); r.length = 0; });
    const data = new Uint32Array(off); let k = 0; for (const o of parts) { data.set(o, k); k += o.length; } return { data, draws: D, tris, records };
  }
}
/** triangles of these tiles at this fineness, without laying them */
export function count(V, list, size, what) { let n = 0; for (const v of V) { const m = list[v.n].m, nt = m.tiles.length / 8, s = size(v.d); for (const g of what) { const at = m.at[g.k], i = g.c * nt + v.t, a = at[i + 1] - at[i]; if (a) { const q = g.pick(s); if (q >= 0) n += a * MESH[q].tris; } } } return n; }
const edges = ({ E, N, up }, b, planes) => planes.map(p => [p[0] * E[0] + p[1] * E[1] + p[2] * E[2], p[0] * N[0] + p[1] * N[1] + p[2] * N[2], p[0] * up[0] + p[1] * up[1] + p[2] * up[2], p[0] * b[0] + p[1] * b[1] + p[2] * b[2] + (p[3] || 0)]), out = (K, k, Q) => { for (const q of Q) if (q[0] * K[k + 1] + q[1] * K[k + 2] + q[2] * K[k + 3] + q[3] < -(Math.abs(q[0]) * K[k + 4] + Math.abs(q[1]) * K[k + 5] + Math.abs(q[2]) * K[k + 6])) return true; return false; };
/** the tiles a shadow map sees. list: [{ m, E, N, up, b: middle of the piece from the camera }]; planes: [x, y, z, w], inside is positive */
export function visible(list, planes) { const V = []; list.forEach((h, n) => { const K = h.m.tiles, Q = edges(h, h.b, planes); for (let k = 0; k < K.length; k += 8) if (!out(K, k, Q)) V.push({ n, t: k / 8, d: 0 }); }); return V; }
/** how high walls reach in every direction around the eye. Nothing behind a wall and below its top can be seen, for the wall stands on the ground. Directions: 0 to 4 once around, without trigonometry */
const BINS = 2048, turn = (x, y) => (y >= 0 ? x >= 0 ? y / (x + y || 1) : 1 - x / (y - x) : x < 0 ? 2 + y / (x + y) : 3 + x / (x - y)) * (BINS / 4), wrap = v => v > BINS / 2 ? v - BINS : v < -BINS / 2 ? v + BINS : v;
export class Horizon {
  constructor() { this.h = new Float32Array(BINS); this.near = []; this.clear(); }
  clear() { this.old = []; this.h.fill(-99); this.q = []; this.done = 0; this.near.length = 0; }
  /** a wall from x0 y0 to x1 y1 with its top at z, all from the eye */
  wall(x0, y0, x1, y1, z) { const a = turn(x0, y0), d = wrap(turn(x1, y1) - a), lo = Math.ceil(d < 0 ? a + d : a), hi = Math.floor(d < 0 ? a : a + d); if (hi <= lo) return; const far = Math.sqrt(Math.max(x0 * x0 + y0 * y0, x1 * x1 + y1 * y1)); let s = z / far; if (z < 0) { const ex = x1 - x0, ey = y1 - y0, t = Math.min(1, Math.max(0, -(x0 * ex + y0 * ey) / (ex * ex + ey * ey))); s = z / Math.max(.1, Math.hypot(x0 + ex * t, y0 + ey * t)); } (this.q[far / 4 | 0] ||= []).push(lo, hi, s); }
  /** let the walls count that are nearer than d */
  upTo(d) { const n = Math.min(this.q.length, d / 4 | 0), h = this.h; for (; this.done < n; this.done++) { if (this.done === 10 || this.done === 25 || this.done === 60) this.old.push([this.done * 4, h.slice()]); const w = this.q[this.done]; if (w) for (let i = 0; i < w.length; i += 3) for (let k = w[i]; k < w[i + 1]; k++) { const b = k & BINS - 1; if (h[b] < w[i + 2]) h[b] = w[i + 2]; } } }
  /** the walls nearer than d, or somewhat fewer: for things that are not looked at in order */
  before(d) { let r = null; for (const [n, h] of this.old) if (n <= d) r = h; return r; }
  /** is a box hidden: middle x y, half sizes, top z, its nearest distance */
  hides(x, y, a, b, z, d, h = this.h) { if (d < 4) return false; const m = turn(x, y); let lo = 0, hi = 0; for (let i = 0; i < 4; i++) { const v = wrap(turn(x + (i & 1 ? a : -a), y + (i & 2 ? b : -b)) - m); if (v < lo) lo = v; if (v > hi) hi = v; } const s = (z > 0 ? z / d : z / Math.hypot(Math.abs(x) + a, Math.abs(y) + b)) + .003; for (let k = Math.floor(m + lo), e = Math.floor(m + hi); k <= e; k++) if (h[k & BINS - 1] < s) return false; return true; }
}
/** the tiles the camera sees of all towns, nearest first and far away in the order they are stored. list as above, with walls: see form.js */
export function seen(list, planes, H) {
  const L = [], eye = list.map(({ E, N, up, b }) => [E, N, up].map(v => b[0] * v[0] + b[1] * v[1] + b[2] * v[2])); list.forEach((h, n) => { const K = h.m.tiles, Q = edges(h, h.b, planes), [ex, ey, ez] = eye[n]; for (let k = 0; k < K.length; k += 8) { if (out(K, k, Q)) continue; const x = K[k + 1] + ex, y = K[k + 2] + ey, z = K[k + 3] + ez, dx = Math.max(0, Math.abs(x) - K[k + 4]), dy = Math.max(0, Math.abs(y) - K[k + 5]), dz = Math.max(0, Math.abs(z) - K[k + 6]), f = Math.hypot(dx, dy); L.push({ f, d: Math.hypot(f, dz), n, t: k / 8, x, y, z }); } }); L.sort((a, b) => a.f - b.f);
  const V = [], far = []; H.clear(); for (const c of L) { const { m, walls: W } = list[c.n], K = m.tiles, k = c.t * 8; H.upTo(c.f); if (H.hides(c.x, c.y, K[k + 4], K[k + 5], c.z + K[k + 6], c.f)) continue; (c.d < 500 ? V : far).push(c); if (c.f < 500) { const [ex, ey, ez] = eye[c.n], v = W.v; for (let i = W.n[c.t] * 5, e = W.n[c.t + 1] * 5; i < e; i += 5) H.wall(v[i] + ex, v[i + 1] + ey, v[i + 2] + ex, v[i + 3] + ey, v[i + 4] + ez); } }
  far.sort((a, b) => a.n - b.n || a.t - b.t); /* far away long runs count more than order */ for (const c of far) V.push(c); return V;
}
