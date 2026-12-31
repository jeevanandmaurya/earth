// The real roads of the world (assets/roads): motorway to secondary, from OpenStreetMap. Data (c) OpenStreetMap contributors, ODbL 1.0; made with the Overture Maps extract.
// A cell is 1.875 degrees; a line is a chain of steps that never leaves the real road by more than 50 m (pipeline/roads, docs/MAP-PLAN.md).
// Whole numbers and + - * / sqrt only, so every browser gets the same roads. The bit reader is the one of places.js.
import { normal, A } from './math.js'; import { gunzip } from './raster.js';
const TURN = 4096, NL = 16, LEN = 0, SIDE = 640, DEG = 3400, CLS = 3520, REF = 3600, GAP = 3700, RANK = 3800, SEC = 3840, ROOT = 5000, XY = 5100, MORE = 6500, FIRST = NL;
const L = [9, 16, 24, 34, 48, 68, 96, 136, 192, 272, 384, 543, 768, 1086, 1536, 3072], DT = Int32Array.from({ length: 64 }, (_, i) => Math.floor(327680 / (10 * i + 12)));
const CO = new Int32Array(TURN), SI = new Int32Array(TURN); { let c = 1, s = 0; const a = 2 * 3.14159265358979323846 / TURN, a2 = a * a, cd = 1 - a2 / 2 + a2 * a2 / 24 - a2 * a2 * a2 / 720, sd = a * (1 - a2 / 6 + a2 * a2 / 120); for (let i = 0; i < TURN; i++) { CO[i] = Math.floor(c * 65536 + .5); SI[i] = Math.floor(s * 65536 + .5); const x = c * cd - s * sd; s = s * cd + c * sd; c = x; } }
const ST = L.map(l => Math.max(1, Math.floor(12 * TURN / (6.283185307179586 * l) + .5)));
class Bits {
  constructor(src, start) { this.a = start.slice(); this.src = src; this.pos = 1; this.range = 0x7FFFFFFF; this.code = 0; for (let i = 0; i < 4; i++) this.code = this.code << 8 | src[this.pos++]; }
  bit(c) { const v = this.a[c]; let q = v >>> 16, n = v & 65535, y; const p = q >> 4, b = (this.range >> 12) * (p < 1 ? 1 : p); if (this.code < b) { this.range = b; y = 1; q += ((65535 - q) * DT[n]) >> 15; } else { this.code -= b; this.range -= b; y = 0; q += (-q * DT[n]) >> 15; } while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.pos++]; } if (n < 60) n++; this.a[c] = (q << 16 | n) >>> 0; return y; }
  raw(k) { let v = 0; while (k--) { const b = (this.range >> 12) * 2048; let y; if (this.code < b) { this.range = b; y = 1; } else { this.code -= b; this.range -= b; y = 0; } while (this.range < 8388608) { this.range <<= 8; this.code = this.code << 8 | this.src[this.pos++]; } v = v * 2 + y; } return v; }
  tree(c, bits) { let nd = 1; for (let b = 0; b < bits; b++) nd = nd * 2 + this.bit(c + nd); return nd - (1 << bits); }
  num(c, sg) { if (!this.bit(c)) return 0; const neg = this.bit(c + 1 + sg); let k = 0, u = 1; while (k < 11 && this.bit(c + 4 + k)) k++; for (let b = k - 1; b >= 0; b--) u = u * 2 + (b === k - 1 ? this.bit(c + 16 + k) : this.raw(1)); return neg ? -u : u; }
}
const lg = v => v ? 32 - Math.clz32(v) : 0, bucket = v => v === 0 ? 0 : v === 1 ? 1 : v === -1 ? 2 : v > 0 ? 3 : 4, SG = [0, 1, 2, 1, 2, 0], sgn = v => v > 0 ? 1 : v < 0 ? 2 : 0;
/** open junctions by squares: which is the k-th nearest to a point (of equal ones the older first)? */
class Waiting {
  constructor(W, H, X, Y, open) { this.g = Math.max(W, H) / 64 + 1; this.nx = (W / this.g | 0) + 1; this.ny = (H / this.g | 0) + 1; this.q = Array.from({ length: this.nx * this.ny }, () => []); Object.assign(this, { X, Y, open }); }
  col(x) { return Math.min(this.nx - 1, Math.max(0, Math.floor(x / this.g))); }
  row(y) { return Math.min(this.ny - 1, Math.max(0, Math.floor(y / this.g))); }
  add(i) { this.q[this.row(this.Y[i]) * this.nx + this.col(this.X[i])].push(i); }
  near(x, y, k) {
    const { g, nx, ny, X, Y, open } = this, a = this.col(x), b = this.row(y), E = [], I = [], edge = Math.min(x - a * g, (a + 1) * g - x, y - b * g, (b + 1) * g - y);
    for (let r = 0, most = Math.max(nx, ny); r <= most; r++) {
      for (let v = Math.max(0, b - r); v <= Math.min(ny - 1, b + r); v++) for (let u = a - r; u <= a + r; u += v === b - r || v === b + r ? 1 : 2 * r || 1) {
        if (u < 0 || u >= nx) continue; const L = this.q[v * nx + u]; let n = 0;
        for (const q of L) { if (!open[q]) continue; L[n++] = q; const e = (X[q] - x) ** 2 + (Y[q] - y) ** 2; let j = E.length; if (j > k && (e > E[k] || e === E[k] && q > I[k])) continue; while (j && (e < E[j - 1] || e === E[j - 1] && q < I[j - 1])) j--; E.splice(j, 0, e); I.splice(j, 0, q); if (E.length > k + 1) { E.pop(); I.pop(); } } L.length = n;
      }
      const sure = edge + r * g; if (E.length > k && sure > 0 && E[k] < sure * sure) break;
    }
    return I[k];
  }
}
/** src: the bytes of a cell, W x H: its size in units. -> { x, y: junctions; lines: [{ a, b, cl, ref, gap, p: [x, y, x, y ...] }] } in units from the south-west corner */
export function decode(src, start, W, H) {
  const r = new Bits(src, start), bx = lg((W / 8 | 0) + 1), by = lg((H / 8 | 0) + 1), X = [], Y = [], hd = [], open = [], IN = [], lines = [], mtf = []; let refs = 0; const wait = new Waiting(W, H, X, Y, open); /* junctions that still wait for a line */
  const node = (x, y, h, o, i) => { X.push(x); Y.push(y); hd.push(h); open.push(o); IN.push(i); if (o) wait.add(X.length - 1); return X.length - 1; };
  while (r.bit(ROOT)) {
    const x0 = r.raw(bx) * 8, y0 = r.raw(by) * 8; let d = r.tree(DEG, 3); if (d === 7) d += r.raw(5); const stack = [node(x0, y0, 0, d, null)];
    while (stack.length) {
      const v = stack[stack.length - 1]; if (!open[v]) { stack.pop(); continue; } open[v]--; const i = IN[v], ic = i ? i.cl : 5, ir = i ? i.ref : 0, ig = i ? i.gap : 0, cl = r.tree(CLS + ic * 8, 3); let rf = ir;
      if (!r.bit(REF + (ir === 0 ? 2 : 0) + (ic !== cl ? 1 : 0))) { if (ir && r.bit(REF + 4)) rf = 0; else if (r.bit(REF + 5)) mtf.unshift(rf = ++refs); else { const k = r.num(REF + 8, 0); rf = mtf.splice(k, 1)[0]; mtf.unshift(rf); } }
      const gap = r.tree(GAP + (ig * 5 + cl) * 8, 3); let cx = X[v], cy = Y[v], h = hd[v], have; const p = [cx, cy];
      if (r.bit(MORE + 8)) { let gx = cx + 4 >> 3, gy = cy + 4 >> 3, p1 = 0, p2 = 0, n = 0; while (r.bit(MORE + (n ? 1 : 0))) { const c1 = Math.min(7, lg(Math.abs(p1))), c2 = Math.min(4, lg(Math.abs(p2))), dx = r.num(XY + c1 * 28, sgn(p1)), dy = r.num(XY + 256 + (c2 * 8 + Math.min(7, lg(Math.abs(dx)))) * 28, sgn(p2)); gx += p1 = dx; gy += p2 = dy; p.push(gx * 8, gy * 8); n++; } cx = gx * 8; cy = gy * 8; have = r.bit(MORE + 2); }
      else {
        let pj = FIRST, pv = 5, first = true; for (;;) {
          const j = r.tree(LEN + pj * 32, 5); if (j === NL || j === NL + 1) { have = j - NL; break; } if (j === NL + 2) { h = h + r.tree(SEC + 256, 7) * 32 & TURN - 1; pv = 0; continue; }
          if (first) { h += r.tree(SEC, 4) * 256; first = false; } const n = r.num(SIDE + (j * 6 + pv) * 28, SG[pv]), k = h + n * ST[j] & TURN - 1; cx += L[j] * CO[k] + 32768 >> 16; cy += L[j] * SI[k] + 32768 >> 16;
          h = k; p.push(cx, cy); pv = bucket(n); pj = j;
        }
      }
      const line = { a: v, b: 0, cl, ref: rf, gap, p }; lines.push(line);
      if (have) { const w = wait.near(cx, cy, r.num(RANK, 0)); line.b = w; open[w]--; p.push(X[w], Y[w]); }
      else { let d = r.tree(DEG + 8 + cl * 8, 3); if (d === 7) d += r.raw(5); stack.push(line.b = node(cx, cy, h & TURN - 1, d, line)); }
    }
  }
  return { x: X, y: Y, lines, refs };
}
// ---- what goes with the lines: crossings of the cell's edge, the side of the second carriageway, bridges and tunnels
export const APART = [0, 10, 20, 30, 42, 60], SIZE = 1.875, WIDTH = [26, 13, 12, 7], TICKS = 8192; const METRE = 111195.0797343687;
const near = 20;                                                 // units: how far from the edge a loose end can be and still cross it
/** loose ends beside an edge, in a fixed order: [junction, edge 0 west 1 east 2 south 3 north, ticks along the edge, nearest tick] */
export function loose(c, W, H, north) {
  const n = new Uint8Array(c.x.length), out = []; for (const l of c.lines) { n[l.a] = Math.min(9, n[l.a] + 1); n[l.b] = Math.min(9, n[l.b] + 1); }
  for (let i = 0; i < n.length; i++) { if (n[i] !== 1) continue; const d = [c.x[i], W - c.x[i], c.y[i], H - c.y[i]]; let e = 0; for (let k = 1; k < 4; k++) if (d[k] < d[e]) e = k; if (d[e] > near) continue; const lat = e === 3 ? north : north - SIZE, t = e > 1 && Math.abs(lat) > 60 ? TICKS / 2 : TICKS; out.push([i, e, t, Math.round((e < 2 ? c.y[i] / H : c.x[i] / W) * t)]); }
  return out;
}
/** A line beside another, d units to its left. a0, a1: does a divided road go on at that end? d0, d1: how far apart both are there. Where none goes on, the second carriageway leaves the junction gently, over four times its distance;
 *  inside of a bend it is the shorter one, and a step that would run backwards is left out */
export function beside(p, d, a0, a1, d0 = d, d1 = d) {
  const P = [[p[0], p[1], 0]]; for (let i = 2; i < p.length; i += 2) { const q = P[P.length - 1], l = Math.sqrt((p[i] - q[0]) ** 2 + (p[i + 1] - q[1]) ** 2); if (l > 1e-6) P.push([p[i], p[i + 1], q[2] + l]); } if (P.length < 2) return Array.from(p);
  const L = P[P.length - 1][2]; if (!a0 && !a1) d = Math.sign(d) * Math.min(Math.abs(d), L / 5); /* a short piece has no room for more */ const e0 = a0 ? d0 : 0, e1 = a1 ? d1 : 0, T0 = Math.min(L / 2, 4 * Math.abs(d - e0)), T1 = Math.min(L / 2, 4 * Math.abs(d - e1)), S = t => t >= 1 ? 1 : t <= 0 ? 0 : t * t * (3 - 2 * t), off = s => d + (T0 ? (e0 - d) * (1 - S(s / T0)) : 0) + (T1 ? (e1 - d) * (1 - S((L - s) / T1)) : 0);
  const cut = []; for (let k = 1; k < 7; k++) { if (T0) cut.push(T0 * k / 6); if (T1) cut.push(L - T1 * k / 6); } cut.sort((a, b) => a - b); const Q = [P[0]]; for (let i = 1, c = 0; i < P.length; i++) { const u = P[i - 1], v = P[i], l = v[2] - u[2]; for (; c < cut.length && cut[c] < v[2] - 1e-6; c++) { const t = (cut[c] - u[2]) / l; if (cut[c] - Q[Q.length - 1][2] > 1e-6) Q.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, cut[c]]); } Q.push(v); }
  const way = (u, v) => { const x = v[0] - u[0], y = v[1] - u[1], l = Math.sqrt(x * x + y * y) || 1; return [x / l, y / l]; }, first = way(Q[0], Q[1]), last = way(Q[Q.length - 2], Q[Q.length - 1]);
  for (;;) { const n = Q.length, D = []; for (let i = 0; i + 1 < n; i++) D.push(way(Q[i], Q[i + 1])); const u0 = i => i ? D[i - 1] : first, u1 = i => i < n - 1 ? D[i] : last;
    const O = Q.map((q, i) => { const u = i ? u0(i) : first, v = i === n - 1 ? last : i ? u1(i) : first, k = off(q[2]) / Math.max(1 + u[0] * v[0] + u[1] * v[1], .5); return [q[0] - (u[1] + v[1]) * k, q[1] + (u[0] + v[0]) * k]; });
    let w = -1, m = 0; if (n > 2) for (let i = 0; i + 1 < n; i++) { const l = Q[i + 1][2] - Q[i][2], s = (O[i + 1][0] - O[i][0]) * D[i][0] + (O[i + 1][1] - O[i][1]) * D[i][1] - l * .1; if (s < m) { m = s; w = i; } }
    if (w < 0) return O.flat(); if (w === 0) Q.splice(1, 1); else if (w === n - 2) Q.splice(n - 2, 1); else { const a = Q[w], b = Q[w + 1]; Q.splice(w, 2, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]); } }
}
/** the steps of a line as a road builder joins them: corners become arcs that begin 50 m before them. Measured against 1,500 points of the real map this is as near to the road as the steps are (middle 15 m, worst 48 m); curves through the corners are not (worst 300 m). p in units of kx, ky metres */
export function arcs(p, kx, ky, cut = 50) {
  const n = p.length, o = [p[0], p[1]], put = (x, y) => { const q = o.length, a = (x - o[q - 2]) * kx, b = (y - o[q - 1]) * ky; if (a * a + b * b > .25) o.push(x, y); }; /* where two arcs touch is one point, not two */ for (let i = 2; i < n - 2; i += 2) { const x = p[i], y = p[i + 1], ax = (p[i - 2] - x) * kx, ay = (p[i - 1] - y) * ky, bx = (p[i + 2] - x) * kx, by = (p[i + 3] - y) * ky, u = Math.sqrt(ax * ax + ay * ay), v = Math.sqrt(bx * bx + by * by), c = -(ax * bx + ay * by) / (u * v || 1), k = Math.min(u / 2, v / 2, cut); // c: cosine of the turn
    if (c > .995 || k < 2) { put(x, y); continue; } const m = c > .95 ? 2 : c > .7 ? 4 : c > 0 ? 6 : 9, f = k / u, g = k / v, sx = (p[i - 2] - x) * f, sy = (p[i - 1] - y) * f, ex = (p[i + 2] - x) * g, ey = (p[i + 3] - y) * g; for (let j = 0; j <= m; j++) { const t = j / m, q = 1 - t; put(x + sx * q * q + ex * t * t, y + sy * q * q + ey * t * t); } }
  { const q = o.length, a = (p[n - 2] - o[q - 2]) * kx, b = (p[n - 1] - o[q - 1]) * ky; if (q > 2 && a * a + b * b <= .25) o.length = q - 2; } o.push(p[n - 2], p[n - 1]); return o;
}
/** Roads go on where the map only cuts them into pieces. At every junction the two lines that continue each other best share one point and one direction there, so that both, and the carriageways beside them, run through it as one bend;
 *  what else meets there comes to the same point. m: units in a metre. Gives for each line how its ends go on: [other line or null, other or null] */
export function through(lines, m) {
  const at = new Map(), on = new Map(), D2 = (x, y) => { const d = Math.sqrt(x * x + y * y) || 1; return [x / d, y / d, d]; };
  lines.forEach((l, i) => { on.set(l, [null, null]); const p = l.p, n = p.length; if (n < 4) return; for (const e of [0, 1]) { const v = e ? l.b : l.a, x = e ? p[n - 2] : p[0], y = e ? p[n - 1] : p[1], [u, w, d] = D2((e ? p[n - 4] : p[2]) - x, (e ? p[n - 3] : p[3]) - y); let L = at.get(v); if (!L) at.set(v, L = { x, y, ends: [] }); L.ends.push({ l, e, i, u, w, d }); } });
  for (const { x, y, ends: E } of at.values()) {
    if (E.length < 2) continue; const pairs = [], two = E.length === 2; for (let a = 0; a < E.length; a++) for (let b = a + 1; b < E.length; b++) { const p = E[a], q = E[b], c = p.u * q.u + p.w * q.w; if (c > (two ? .5 : -.5)) continue; pairs.push([c - (p.l.cl === q.l.cl ? .3 : 0) - (p.l.ref && p.l.ref === q.l.ref ? .3 : 0) - (!p.l.gap === !q.l.gap ? .2 : 0), p, q]); }
    pairs.sort((a, b) => a[0] - b[0] || a[1].i - b[1].i || a[2].i - b[2].i); let X = x, Y = y, first = true; const used = new Set();
    for (const [, p, q] of pairs) { if (used.has(p) || used.has(q)) continue; used.add(p).add(q); const k = Math.min(p.d / 2, q.d / 2, (two ? 60 : 30) * m); if (first) { X = x + (p.u + q.u) * k / 4; Y = y + (p.w + q.w) * k / 4; first = false; } const [tx, ty] = D2(p.u - q.u, p.w - q.w); /* the first two of all decide where, each two decide their own direction */ p.c = [X + tx * k / 2, Y + ty * k / 2]; q.c = [X - tx * k / 2, Y - ty * k / 2]; on.get(p.l)[p.e] = q.l; on.get(q.l)[q.e] = p.l; }
    for (const s of E) { s.X = X; s.Y = Y; }
  }
  for (const { ends: E } of at.values()) for (const s of E) { if (s.X === undefined) continue; const p = s.l.p; if (s.e) { p.length -= 2; if (s.c) p.push(...s.c); p.push(s.X, s.Y); } else p.splice(0, 2, s.X, s.Y, ...s.c || []); }
  return on;
}
const vary = (b, o) => { let v = 0, s = 1, c; do { c = b[o.i++]; v += (c & 127) * s; s *= 128; } while (c > 127); return v; };
/** the finished lines of a cell, in units: [{ i, cl, ref, twin, apart, bridge, tunnel, s, p }]. twin: the other carriageway is on the left (1), right (-1) or there is none (0), apart: metres between their middles. s: units along the whole line */
export function finish(c, W, H, north, aux) {
  const E = aux && aux.edge, out = [];
  if (E) loose(c, W, H, north).forEach(([i, e, t, k], q) => { const v = E[q >> 1] >> (q & 1) * 4 & 15; if (!v) return; const f = Math.min(t, Math.max(0, k + v - 8)) / t; c.x[i] = e < 2 ? e * W : f * W; c.y[i] = e < 2 ? f * H : (e - 2) * H; for (const l of c.lines) { const p = l.p; if (l.a === i) { p[0] = c.x[i]; p[1] = c.y[i]; } if (l.b === i) { p[p.length - 2] = c.x[i]; p[p.length - 1] = c.y[i]; } } });
  c.lines.forEach((l, i) => { const p = [l.p[0], l.p[1]]; for (let k = 2; k < l.p.length; k += 2) if (l.p[k] !== p[p.length - 2] || l.p[k + 1] !== p[p.length - 1]) p.push(l.p[k], l.p[k + 1]); l.p = p; l.i = i; l.long = 0; for (let k = 2; k < p.length; k += 2) { const x = p[k] - p[k - 2], y = p[k + 1] - p[k - 1]; l.long += Math.sqrt(x * x + y * y); } /* bridges are counted along the lines as they lie in the file */ });
  const cont = through(c.lines, H / (SIZE * METRE));
  const m = H / (SIZE * METRE), o = { i: 0 }, S = aux && aux.span; let g = 0, base = 0, pos = 0, from = 0, till = 0, kind = 0, left = 0; const next = () => { if (!S || o.i >= S.length) { from = Infinity; return; } from = pos + vary(S, o); const v = vary(S, o); kind = v & 1; till = pos = from + (v >> 1); }; next();
  for (const l of c.lines) {
    if (l.p.length < 4) continue; const len = l.long, twin = l.gap ? aux && aux.side ? (aux.side[g >> 3] >> (g++ & 7) & 1 ? 1 : -1) : 1 : 0, cuts = [];
    while (from * 4 < base + len) { const a = from * 4 - base, b = till * 4 - base; cuts.push([a < 8 ? 0 : a, b > len - 8 ? len : b, kind]); next(); }
    const put = (p, tw, id) => { const say = (p, s, kind) => out.push({ i: id, cl: l.cl, ref: l.ref, twin: tw, apart: tw ? APART[l.gap] : 0, bridge: kind === 0, tunnel: kind === 1, s, p }); if (!cuts.length) return say(p, 0); // pieces share their end points
      const E = [0]; for (let i = 2; i < p.length; i += 2) { const x = p[i] - p[i - 2], y = p[i + 1] - p[i - 1]; E.push(E[E.length - 1] + Math.sqrt(x * x + y * y)); } const L = E[E.length - 1], k = L / len, point = s => { let i = 1; while (i < E.length - 1 && E[i] < s) i++; const t = E[i] > E[i - 1] ? (s - E[i - 1]) / (E[i] - E[i - 1]) : 0; return [p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * t, p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * t]; };
      const piece = (a, b, kind) => { if (b - a < 1e-6) return; const q = point(a); for (let i = 0; i < E.length; i++) if (E[i] > a && E[i] < b) q.push(p[i * 2], p[i * 2 + 1]); q.push(...point(b)); say(q, a, kind); }; let s = 0; for (const [a, b, kind] of cuts) { piece(s, a * k); piece(a * k, b * k, kind); s = b * k; } piece(s, L); };
    put(l.p, twin, l.i * 2); const go = cont.get(l), wide = q => q && q.gap ? (APART[l.gap] + APART[q.gap]) / 2 * m * twin : undefined; if (twin) put(beside(l.p, APART[l.gap] * m * twin, !!go[0]?.gap, !!go[1]?.gap, wide(go[0]), wide(go[1])), -twin, l.i * 2 + 1); base += len;
  }
  return out;
}
/** splits one file into its cells: { cells: [{ main, aux }] } in rows from the north, 12 x 12 */
export async function open(b) {
  const d = new DataView(b.buffer, b.byteOffset); if (d.getUint32(0, true) !== 0x31534452) throw Error('not a road file'); let o = 8 + d.getUint16(4, true), at = o + 148 * 4; const n = d.getUint32(o + 144 * 4, true), out = [], x = await gunzip(b.subarray(at, at + n)), q = { i: 0 }, len = [], text = new TextDecoder(); at += n;
  for (let i = 0; i < 144; i++) if (d.getUint32(o + i * 4, true)) len.push([vary(x, q), vary(x, q), vary(x, q), vary(x, q)]); const p = [q.i, 0, 0, 0]; for (let k = 1; k < 4; k++) p[k] = p[k - 1] + len.reduce((s, l) => s + l[k - 1], 0);
  for (let i = 0, j = 0; i < 144; i++) { const m = d.getUint32(o + i * 4, true); if (!m) { out.push(null); continue; } const c = len[j++], cut = k => x.subarray(p[k], p[k] += c[k]); out.push({ main: b.subarray(at, at += m), refs: text.decode(cut(0)).split('\n'), edge: cut(1), side: cut(2), span: cut(3) }); }
  return out;
}
/** Loads roads where they are needed and hangs them on the map tiles. get(name) -> bytes of a file in assets/roads */
export class Roads {
  /** rough: other Roads, for the cells that cannot be had here */
  constructor(get, rough = null) { this.get = get; this.rough = rough; this.files = new Map(); this.done = new Map(); }
  async index() { return this.ix ||= this.get('index.bin').catch(e => { this.ix = null; throw e; }).then(async b => { const d = await gunzip(b), v = new DataView(d.buffer, d.byteOffset), start = new Uint32Array(8192), size = []; for (let i = 0; i < 8192; i++) start[i] = v.getUint16(i * 2, true) * 65536 + d[16384 + i]; for (let i = 0; i < 96; i++) size.push([v.getUint32(24576 + i * 8, true), v.getUint32(24580 + i * 8, true)]); return { start, size, have: d.subarray(25344, 25472) }; }).catch(e => { this.ix = null; throw e; }); }
  file(x, y) { const k = x + '_' + y; let f = this.files.get(k); if (f) return f; f = this.get(k + '.bin').then(open); this.files.set(k, f); f.catch(() => this.files.delete(k)); if (this.files.size > 6) this.files.delete(this.files.keys().next().value); return f; }
  /** lines of one cell (column from 180 W, row from the north pole), in parts of its map tile: [{ p, w, cl, ref, id, twin, bridge, tunnel, s, n, r }] */
  cell(cx, cy) {
    const k = cy * 192 + cx; let c = this.done.get(k); if (c) { this.done.delete(k); this.done.set(k, c); return c; }
    c = (async () => { const ix = await this.index(), fx = cx / 12 | 0, fy = cy / 12 | 0; if (!ix.have[fy * 16 + fx]) return []; const f = (await this.file(fx, fy))[(cy % 12) * 12 + cx % 12]; if (!f) return []; const [W, H] = ix.size[cy], X = (cx & 3) / 4, Y = (cy & 3) / 4, m = H / (SIZE * METRE), kx = SIZE * METRE * Math.cos((90 - (cy + .5) * SIZE) * Math.PI / 180) / W;
      const lines = finish(decode(f.main, ix.start, W, H), W, H, 90 - cy * SIZE, f); let all = 0, at0 = 0; for (const l of lines) all += (l.p = arcs(l.p, kx, 1 / m)).length; const P = new Float64Array(all); /* one array for the cell: a city has thirty thousand lines, and an array of its own costs each more than its few points */
      return lines.map(l => { const p = P.subarray(at0, at0 += l.p.length); let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < p.length; i += 2) { const x = p[i] = X + l.p[i] / W / 4, y = p[i + 1] = Y + (1 - l.p[i + 1] / H) / 4; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
        const at = (x, y) => normal(90 - ((cy >> 2) + y) * 7.5, ((cx >> 2) + x) * 7.5 - 180), n = at((a + c) / 2, (b + d) / 2); let r = 0; for (const [x, y] of [[a, b], [c, b], [a, d], [c, d]]) { const e = at(x, y); r = Math.max(r, Math.hypot(e[0] - n[0], e[1] - n[1], e[2] - n[2]) * A); }
        return { p, w: l.twin && !l.cl ? 14 : WIDTH[l.cl], cl: l.cl, ref: l.ref ? f.refs[l.ref - 1] : '', id: k * 65536 + l.i, twin: l.twin, apart: l.apart, bridge: l.bridge, tunnel: l.tunnel, s: l.s / m, n, r, real: true, rail: false }; }); })(); if (this.rough) c = c.catch(() => this.rough.cell(cx, cy));
    this.done.set(k, c); c.catch(() => this.done.delete(k)); if (this.done.size > 40) this.done.delete(this.done.keys().next().value); return c;
  }
  /** makes sure tile t knows its roads within `pad` degrees of a point; always in the same order, whatever was loaded before */
  async near(tiles, points, pad) {
    const want = new Map(); for (const [lat, lon] of points) { const e = pad / Math.max(.05, Math.cos(lat * Math.PI / 180)); for (const a of [-pad, pad]) for (const b of [-e, e]) { const cx = (Math.floor((lon + b + 180) / SIZE) + 192) % 192, cy = Math.min(95, Math.max(0, (90 - lat - a) / SIZE | 0)); want.set(cy * 192 + cx, [cx, cy]); } }
    await Promise.all([...want].map(async ([k, [cx, cy]]) => { const t = tiles((cx >> 2), (cy >> 2)); if (!t) return; const l = await this.cell(cx, cy), h = t.cells ||= new Map(); if (h.has(k)) return; h.set(k, l); t.rails ||= t.roads.filter(r => r.rail); t.roads = t.rails.concat(...[...h.keys()].sort((a, b) => a - b).map(k => h.get(k))); }));
  }
}
