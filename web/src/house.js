// Houses: any footprint -> walls with window bays, a roof that fits its plan, and the things people fix to a building.
// Works for real OpenStreetMap outlines and for invented plots alike. Runs in the workers, no DOM.
import earcut from './vendor/earcut.js'; import { hash, clamp } from './math.js'; import { choose, rgb } from './kit.js'; import { LOT } from './settle.js';
export const ROOFS = ['tile', 'shingle', 'seam', 'corrugated', 'thatch', 'flat', 'slab'];
/** instance lists by prop name: 8 floats each - x y z yaw, sx sy sz, packed sRGB colour */
export class Props {
  constructor(say = null) { this.list = {}; this.say = say; } // say: what boards read here, see Kits.writer
  put(id, p, yaw, sx = 1, sy = 1, sz = 1, col = 0xffffff) { let l = this.list[id]; if (!l) l = this.list[id] = { a: new Float32Array(128), n: 0 }; let { a, n } = l; if (n === a.length) { l.a = new Float32Array(n * 2); l.a.set(a); a = l.a; } a[n] = p[0]; a[n + 1] = p[1]; a[n + 2] = p[2]; a[n + 3] = yaw; a[n + 4] = sx; a[n + 5] = sy; a[n + 6] = sz; a[n + 7] = col; l.n = n + 8; }
  done() { const o = {}; for (const k in this.list) { const l = this.list[k]; o[k] = l.a.slice(0, l.n); } return o; }
}
export const pack = h => typeof h === 'string' ? parseInt(h.slice(1), 16) : (Math.round(clamp(h[0], 0, 255)) << 16) | (Math.round(clamp(h[1], 0, 255)) << 8) | Math.round(clamp(h[2], 0, 255));
/** cut a mostly right-angled outline into overlapping rectangles, each to carry its own roof: [{x, y, ux, uy, L, W}] (half sizes, L >= W) or null */
export function wings(R) {
  let best = 0, ux = 1, uy = 0; const n = R.length; for (let i = 0; i < n; i++) { const q = R[(i + 1) % n], dx = q[0] - R[i][0], dy = q[1] - R[i][1], l = Math.hypot(dx, dy); if (l > best) { best = l; ux = dx / l; uy = dy / l; } }
  for (let i = 0; i < n; i++) { const q = R[(i + 1) % n], dx = q[0] - R[i][0], dy = q[1] - R[i][1], l = Math.hypot(dx, dy); if (l > 1.2 && Math.min(Math.abs(dx * ux + dy * uy), Math.abs(dy * ux - dx * uy)) / l > .22) return null; }
  if (PX.length < n) { PX = new Float64Array(n * 2); PY = new Float64Array(n * 2); } for (let i = 0; i < n; i++) { const p = R[i]; PX[i] = p[0] * ux + p[1] * uy; PY[i] = p[1] * ux - p[0] * uy; } const a = steps(PX, n, X9) - 1, b = steps(PY, n, Y9) - 1; if (a < 1 || b < 1 || a > 8 || b > 8) return null; const X = X9, Y = Y9;
  let left = 0; for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const x = (X[i] + X[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; let c = 0; for (let i = 0, j = n - 1; i < n; j = i++) if ((PY[i] > y) !== (PY[j] > y) && x < (PX[j] - PX[i]) * (y - PY[i]) / (PY[j] - PY[i]) + PX[i]) c ^= 1; CELLS[j * a + i] = c * 3; left += c; } // 1: inside, 2: still without a roof
  const out = []; while (left && out.length < 6) { let top = 0, r0 = -1, r1 = 0, r2 = 0, r3 = 0; for (let i0 = 0; i0 < a; i0++) for (let j0 = 0; j0 < b; j0++) for (let i1 = i0; i1 < a; i1++) for (let j1 = j0; j1 < b; j1++) { let ok = true, fresh = 0; for (let j = j0; j <= j1 && ok; j++) for (let i = i0; i <= i1; i++) { const c = CELLS[j * a + i]; if (!c) { ok = false; break; } if (c & 2) fresh += (X[i + 1] - X[i]) * (Y[j + 1] - Y[j]); } if (!ok) break; const s = (X[i1 + 1] - X[i0]) * (Y[j1 + 1] - Y[j0]) * .5 + fresh; if (fresh && s > top) { top = s; r0 = i0; r1 = j0; r2 = i1; r3 = j1; } }
    if (r0 < 0) break; for (let j = r1; j <= r3; j++) for (let i = r0; i <= r2; i++) if (CELLS[j * a + i] & 2) { CELLS[j * a + i] = 1; left--; } const x0 = X[r0], x1 = X[r2 + 1], y0 = Y[r1], y1 = Y[r3 + 1], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = (x1 - x0) / 2, h = (y1 - y0) / 2, turn = h > w; out.push({ x: cx * ux - cy * uy, y: cx * uy + cy * ux, ux: turn ? -uy : ux, uy: turn ? ux : uy, L: turn ? h : w, W: turn ? w : h }); }
  return out.length ? out : null;
}
let PX = new Float64Array(32), PY = new Float64Array(32), SORT = new Float64Array(32); const X9 = new Float64Array(10), Y9 = new Float64Array(10), CELLS = new Uint8Array(64);
/** the different values of a list, in order, closer ones than .7 taken together: how many (10: too many) */
function steps(P, n, o) { if (SORT.length < n) SORT = new Float64Array(n * 2); for (let i = 0; i < n; i++) { const v = P[i]; let k = i; while (k > 0 && SORT[k - 1] > v) { SORT[k] = SORT[k - 1]; k--; } SORT[k] = v; } o[0] = SORT[0]; let m = 1; for (let i = 0; i < n; i++) if (SORT[i] - o[m - 1] > .7) { if (m > 9) return 10; o[m++] = SORT[i]; } return m; }
/** weathered paint: pull a colour towards its own grey; towers are nearly always neutral */
const calm = (c, k) => { const g = c[0] * .3 + c[1] * .55 + c[2] * .15; return c.map(v => (v + (g * 1.05 - v) * k) * .8); };
/** roofs that do not match the neighbours: new sheet, blue and green paint, old red, tarpaulin */
const ODD = ['#8f979c', '#587590', '#62786a', '#83524a', '#b9bcbc', '#4a6c94', '#5a4a42'];
const TOWERS = ['#9a7260', '#c9a87e', '#7d8f9c', '#b9b4a8', '#8d7466', '#8a9ea4', '#d8d0bc'];
const JUNK = [[62, 96, 150], [140, 140, 136], [196, 194, 188], [150, 70, 52], [112, 90, 66], [70, 74, 78], [96, 128, 84]];
const SHEETS = ['#9ea2a2', '#8a8c8a', '#846b59', '#6e5a4e', '#6b7f8f', '#b4b8b8', '#6f7a70', '#8e5c50'];
/** four corners that make a rectangle, to a few millimetres */
const square = R => { if (R.length !== 4) return false; const [a, b, c, d] = R, x = b[0] - a[0], y = b[1] - a[1], z = d[0] - a[0], w = d[1] - a[1]; return Math.abs(b[0] + d[0] - a[0] - c[0]) + Math.abs(b[1] + d[1] - a[1] - c[1]) < .005 && Math.abs(x * z + y * w) < 5e-4 * Math.hypot(x, y) * Math.hypot(z, w); };
const T = (1 + Math.sqrt(5)) / 2; export const ICO = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]].map(v => v.map(x => x / Math.hypot(1, T))); const FACE = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
export const FACES = Uint8Array.from(FACE.flat()); const ICO_K = ICO.length, TONES = new Map(), S = new Float64Array(4), Q = new Float64Array(4 * 16);
/** '#rrggbb' -> linear, remembered; not to be written to */
const tone = h => { let c = TONES.get(h); if (!c) TONES.set(h, c = rgb(h)); return c; };
const POW = 1 / 2.2, srgb = c => [Math.pow(c[0], POW) * 255, Math.pow(c[1], POW) * 255, Math.pow(c[2], POW) * 255], times = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
/** what the yards and streets of a country share */
const KITS = new WeakMap(); function shared(k) { let o = KITS.get(k); if (o) return o; const H = k.house, e0 = tone(k.road.dirt), el = e0[0] * .3 + e0[1] * .55 + e0[2] * .15, earth = e0.map(v => v + (el - v) * .45); KITS.set(k, o = { earth, tar: srgb(times(tone(k.road.tone), .95)), dirt: srgb(times(earth, .7)), edge: srgb(tone(k.pavement.tone).map((v, i) => k.pavement.width_m ? v * .62 : v * .25 + earth[i] * .5)), flat: H.flat_tones.map(tone), trim: srgb(tone(H.trim)), balc: 'balc|' + H.rail, blade: [0, 1, 2, 3].map(i => 'blade|' + i) }); return o; }
// room to build in, kept from piece to piece; a second builder at the same time gets its own
let ROOM = null;
/** the compact form of form.js, when it is switched on: a class to build with, and small street vertices */
export const FORM = { build: null, street: false };
/** the same house as Builder.add() makes, from far away: its shape in thin.js, height to the top, colours (linear) of roof and wall */
export function distant({ sd, floors, area, wide, tower }, k) {
  const H = k.house, L = k.lin, rn = i => (hash(sd, i) & 0xffff) / 65536, vary = (c, a, s) => times(c, 1 - a / 2 + a * rn(s)), tall = floors > 4, flat = tall || area > 460 || tower, form = flat ? 'flat' : choose(H.roofs, rn(5)), h = floors * 3 + (floors > 4 ? 1 : 0);
  const wall = vary(calm(tall && rn(15) < .4 ? tone(TOWERS[hash(sd, 27) % TOWERS.length]) : L.walls[hash(sd, 21) % L.walls.length], tall ? .7 : .28), .3, 2), roof = form === 'flat' ? vary(calm(shared(k).flat[hash(sd, 26) % shared(k).flat.length], .1), .45, 4) : vary(calm(rn(14) < H.odd_roofs ? tone(ODD[hash(sd, 25) % ODD.length]) : L.roofs[hash(sd, 22) % L.roofs.length], .3 + .42 * rn(13)), .5, 3);
  return { shape: form === 'flat' ? 0 : form === 'hip' ? 2 : 1, h: form === 'flat' ? h + .6 : h + Math.min(wide / 2 * Math.tan(H.pitch * Math.PI / 180), 6.5), roof, wall: times(wall, .78) /* with its windows */ };
}
export class Builder {
  /** basis [east, north, up]; at(e, n) -> ground position relative to the chunk; kit from kit.js */
  constructor(basis, at, kit, props) {
    if (FORM.build && new.target === Builder) return new FORM.build(basis, at, kit, props);
    [this.E, this.N, this.U] = basis; this.into = at.into || ((e, n, r) => { const g = at(e, n); r[0] = g[0]; r[1] = g[1]; r[2] = g[2]; }); this.k = kit; this.props = props; this.s = shared(kit); const room = ROOM || { buf: new ArrayBuffer(4096 * 32), I: new Uint32Array(8192) }; ROOM = null; this.views(room.buf); this.I = room.I; this.n = 0; this.m = 0; this.count = 0;
    this.W = new Int32Array(3); this.O = new Float64Array(5); this.leafy = new Int32Array(ICO_K); for (let i = 0; i < ICO_K; i++) { const [x, y, w] = ICO[i]; this.nor(x, y, w * .8 + .25); this.leafy[i] = this.W[0]; }
  }
  views(buf) { this.buf = buf; this.cap = buf.byteLength / 32; this.f = new Float32Array(buf); this.w = new Int32Array(buf); }
  grow() { const o = this.w; this.views(new ArrayBuffer(this.cap * 64)); this.w.set(o); }
  // ---- the brush: facing, colour and style hold until they are set again
  nor(e, n, z) { const { E, N, U } = this; this.W[0] = ((E[0] * e + N[0] * n + U[0] * z) * 127 | 0) & 255 | (((E[1] * e + N[1] * n + U[1] * z) * 127 | 0) & 255) << 8 | (((E[2] * e + N[2] * n + U[2] * z) * 127 | 0) & 255) << 16; }
  ink(c, a) { this.W[1] = (c[0] | 0) & 255 | ((c[1] | 0) & 255) << 8 | ((c[2] | 0) & 255) << 16 | a << 24; }
  sty(x, y, z, w) { this.W[2] = x & 255 | (y & 255) << 8 | (z & 255) << 16 | w << 24; }
  // ---- places: sixteen spots on the ground, each with the height its house, shed or yard stands on
  /** under a house: up to the common floor */
  spot(i, e, n) { const O = this.O, U = this.U, o = i * 4; this.into(e, n, S); Q[o] = S[0]; Q[o + 1] = S[1]; Q[o + 2] = S[2]; Q[o + 3] = O[3] - ((S[0] - O[0]) * U[0] + (S[1] - O[1]) * U[1] + (S[2] - O[2]) * U[2]); }
  /** under a shed: level with its first corner */
  shed(i, e, n) { const U = this.U, o = i * 4; this.into(e, n, S); Q[o] = S[0]; Q[o + 1] = S[1]; Q[o + 2] = S[2]; Q[o + 3] = this.O[4] - (S[0] * U[0] + S[1] * U[1] + S[2] * U[2]); }
  /** on the ground as it lies */
  soil(i, e, n) { const o = i * 4; this.into(e, n, S); Q[o] = S[0]; Q[o + 1] = S[1]; Q[o + 2] = S[2]; Q[o + 3] = 0; }
  /** beside spot 15, on a plane through it: trees and things keep their shape on a slope */
  by(i, e, n) { const { E, N } = this, o = i * 4; Q[o] = Q[60] + E[0] * e + N[0] * n; Q[o + 1] = Q[61] + E[1] * e + N[1] * n; Q[o + 2] = Q[62] + E[2] * e + N[2] * n; Q[o + 3] = 0; }
  /** a vertex z metres above spot i */
  v(i, z, u, w) { if (this.n === this.cap) this.grow(); const { U, W, f, w: b } = this, k = this.n++, o = k * 8, q = i * 4, d = Q[q + 3] + z; f[o] = Q[q] + U[0] * d; f[o + 1] = Q[q + 1] + U[1] * d; f[o + 2] = Q[q + 2] + U[2] * d; b[o + 3] = W[0]; b[o + 4] = W[1]; f[o + 5] = u; f[o + 6] = w; b[o + 7] = W[2]; return k; }
  /** the point itself, for things fixed to a house; good until the next one */
  pos(e, n, z) { this.spot(14, e, n); const U = this.U, d = Q[59] + z; S[0] = Q[56] + U[0] * d; S[1] = Q[57] + U[1] * d; S[2] = Q[58] + U[2] * d; return S; }
  more(n) { if (this.m + n > this.I.length) { const o = this.I; this.I = new Uint32Array(o.length * 2); this.I.set(o); } }
  quad(a, b, c, d) { if (this.m + 6 > this.I.length) this.more(6); const I = this.I, m = this.m; I[m] = a; I[m + 1] = b; I[m + 2] = c; I[m + 3] = a; I[m + 4] = c; I[m + 5] = d; this.m = m + 6; }
  tri(a, b, c) { if (this.m + 3 > this.I.length) this.more(3); const I = this.I, m = this.m; I[m] = a; I[m + 1] = b; I[m + 2] = c; this.m = m + 3; }
  /** an upright or leaning rectangle between spots i and j */
  sheet(i, j, a, b, u0, u1, w0, w1) { const p = this.v(i, a, u0, w0); this.v(j, a, u1, w0); this.v(j, b, u1, w1); this.v(i, b, u0, w1); this.quad(p, p + 1, p + 2, p + 3); }
  /** o: R outline (east, north; counter-clockwise), holes, H height or 0, m start height, sd seed, floors (0 = work it out), front {x, y, d, rank} towards the street, core 0..1 downtown */
  add(o) {
    const { R, holes = NONE, sd, front = null, core = 0 } = o, k = this.k, H0 = k.house, U = this.U, O = this.O, rn = i => (hash(sd, i) & 0xffff) / 65536, n = R.length; let area = 0, cx = 0, cy = 0; for (let i = 0, j = n - 1; i < n; j = i++) { area += R[j][0] * R[i][1] - R[i][0] * R[j][1]; cx += R[i][0] / n; cy += R[i][1] / n; } area /= 2; if (area < 5) return;
    const shed = area < 34, wide = area > 460, [s0, s1] = H0.storeys; let H = o.H, m = o.m || 0, fl = o.floors || 0; if (!H) { fl ||= shed ? 1 : wide ? Math.max(1, Math.round(s0 + rn(1) * 1.4)) : Math.round(s0 + (s1 - s0) * Math.pow(rn(1), 1.6)); H = fl * 3 + (fl > 4 ? 1 : 0); } if (H - m < 2) H = m + 2.4;
    const tall = H > 15 || fl > 5, cap = o.pitch && !tall && !shed ? crown(R, holes, o.pitch, o.family) : null, /* a roof asked for by the caller: rules/building.js */ form = cap || wide || tall || o.tower ? 'flat' : choose(H0.roofs, rn(5)), parts = form === 'flat' || n > 14 || holes.length ? null : wings(R), pitched = !!parts, tan = Math.tan(H0.pitch * (.88 + rn(6) * .24) * Math.PI / 180); let short = 0; if (pitched) { short = -Infinity; for (const p of parts) short = Math.max(short, p.W); } const rise = pitched ? Math.min(short * tan, 6.5) : 0, slope = pitched ? rise / short : 0;
    if (pitched && !fl && o.H) H = Math.max(m + 2.5, H - rise * .7); const floors = Math.max(1, fl || Math.round((H - m) / 3.1)), st = clamp(Math.round(((H - m) / floors - 2.2) * 10), 0, 31), eave = m + floors * (2.2 + st * .1), stilt = !tall && !m && !shed && area < 240 && rn(9) < H0.stilts ? 1.9 : 0;
    // ground: stand on the lower third of the slope, run walls into it
    this.into(cx, cy, S); O[0] = S[0]; O[1] = S[1]; O[2] = S[2]; if (this.C.length < n * 4) this.C = new Float64Array(n * 8); const C = this.C; let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { this.into(R[i][0], R[i][1], S); const h = (S[0] - O[0]) * U[0] + (S[1] - O[1]) * U[1] + (S[2] - O[2]) * U[2], c = i * 4; C[c] = S[0]; C[c + 1] = S[1]; C[c + 2] = S[2]; C[c + 3] = h; if (h < lo) lo = h; if (h > hi) hi = h; }
    const base = O[3] = lo + Math.min(.7, (hi - lo) * .35) + .12 + stilt; for (let i = 0; i < n; i++) C[i * 4 + 3] = base - C[i * 4 + 3];
    const L = k.lin, vary = (c, a, s) => times(c, 1 - a / 2 + a * rn(s)), wc = o.colour || srgb(vary(calm(tall && rn(15) < .4 ? tone(TOWERS[hash(sd, 27) % TOWERS.length]) : L.walls[hash(sd, 21) % L.walls.length], tall ? .7 : .28), .3, 2)), roofTone = rn(14) < H0.odd_roofs ? tone(ODD[hash(sd, 25) % ODD.length]) : L.roofs[hash(sd, 22) % L.roofs.length], rc = srgb(vary(calm(roofTone, .3 + .42 * rn(13)), .5, 3)), trim = this.s.trim, fs = tall ? k.facTall : k.fac, fac = shed && !tall ? k.fac[k.fac.length - 1] : fs[hash(sd, 23) % fs.length], seed = hash(sd, 24) & 255, bay = this.bays[fac];
    const shop = !shed && front && front.d < 16 && !stilt && rn(7) < (front.rank >= 2 ? H0.shop : core * H0.shop * 1.3), para = pitched || shed || cap ? 0 : tall ? 1.1 : .35 + .7 * rn(8), top = eave + para, z0 = m ? m : stilt ? -.25 : lo - base - 1.2, front1 = []; let bestF = .6, fi = -1; const one = this.recs && !cap && !holes.length && square(R), NB = one ? [0, 0, 0, 0] : null; let turns = 0; /* one record holds all four walls, see form.js */
    if (front) for (let i = 0; i < n; i++) { const q = R[(i + 1) % n], dx = q[0] - R[i][0], dy = q[1] - R[i][1], l = Math.hypot(dx, dy); if (l < 2.4) continue; const f = (dy * front.x - dx * front.y) / l + Math.min(l, 12) * .02; if (f > bestF) { bestF = f; fi = i; } }
    this.ink(wc, 0); for (let ri = 0; ri <= holes.length; ri++) { const r = ri ? holes[ri - 1] : R; for (let i = 0; i < r.length; i++) { const i1 = (i + 1) % r.length, p = r[i], q = r[i1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l, nb = l < 2 ? 0 : Math.min(255, Math.max(1, Math.floor((l - .5) / bay))), w0 = (l - nb * bay) / 2, main = !ri && i === fi, facing = !ri && front && nx * front.x + ny * front.y > .7 && l > 3; if (facing) front1.push([p, q, dx / l, dy / l, nx, ny, l, nb, w0]);
      const flags = (shop && facing ? 1 : 0) | (main && !shop ? 2 : 0) | (main && !shop && nb > 2 && floors < 4 && rn(12) < H0.garage ? 4 : 0); if (one) { NB[i] = nb; turns |= flags << i * 3; continue; } this.nor(nx, ny, 0); this.sty(fac, seed, nb, st | flags << 5); if (ri) { this.spot(0, p[0], p[1]); this.spot(1, q[0], q[1]); } else for (let c = 0; c < 4; c++) { Q[c] = C[i * 4 + c]; Q[4 + c] = C[i1 * 4 + c]; } this.sheet(0, 1, z0, top, -w0, l - w0, z0 - m, top - m); } }
    const rust = H0.rust * 255, box = one ? { cls: 1, R, base: O[0] * U[0] + O[1] * U[1] + O[2] * U[2] + O[3], z: z0, h: top - z0, foot: z0 - m, col: wc, fac, seed, n0: NB[0], n1: NB[1], st, flags: turns } : null;
    if (pitched) { const mat = ROOFS.indexOf(H0.roof), e0 = shed ? .15 : H0.eave_m; if (this.recs) this.roofs(parts, box, { base: O[0] * U[0] + O[1] * U[1] + O[2] * U[2] + O[3], z: z0, foot: z0 - m, hips: form === 'hip', e0, eave, slope, rc, mat, rust, trim: shed ? null : trim, col: wc, fac, seed, st }); else for (const p of parts) { const { ux, uy, L: a, W: b } = p, vx = -uy, vy = ux, rs = b * slope, hip = form === 'hip' && a > 1.5, W = b + e0, A = a + (hip ? e0 : e0 * .6), zE = eave - e0 * slope, T = eave + rs, rl = hip ? Math.max(0, a - b) : A, X = (i, s, t) => this.spot(i, p.x + ux * s + vx * t, p.y + uy * s + vy * t), ln = Math.hypot(1, slope), sl = Math.hypot(W, T - zE), nz = 1 / ln;
        for (let s = 1; s > -2; s -= 2) { X(0, -A * s, -W * s); X(1, A * s, -W * s); X(2, rl * s, 0); X(3, -rl * s, 0); this.nor(-vx * s * slope / ln, -vy * s * slope / ln, nz); this.ink(rc, 255); this.sty(mat, seed, rust, 0); { const c = this.v(0, zE, 0, 0); this.v(1, zE, 2 * A, 0); this.v(2, T, A + rl, sl); this.v(3, T, A - rl, sl); this.quad(c, c + 1, c + 2, c + 3); } if (!shed) { this.nor(-vx * s, -vy * s, 0); this.ink(trim, 255); this.sty(6, seed, rust, 0); this.sheet(0, 1, zE - .16, zE + .02, 0, 1, 0, 1); } // slope and gutter board
          if (hip) { X(4, A * s, W * s); this.nor(ux * s * slope / ln, uy * s * slope / ln, nz); this.ink(rc, 255); this.sty(mat, seed, rust, 0); const c = this.v(1, zE, 0, 0); this.v(4, zE, 2 * W, 0); this.v(2, T, W, sl); this.tri(c, c + 1, c + 2); if (!shed) { this.nor(ux * s, uy * s, 0); this.ink(trim, 255); this.sty(6, seed, rust, 0); this.sheet(1, 4, zE - .16, zE + .02, 0, 1, 0, 1); } }
          else { X(4, a * s, -b * s); X(5, a * s, b * s); X(6, a * s, 0); this.nor(ux * s, uy * s, 0); this.ink(wc, 0); this.sty(fac, seed, 0, st); const c = this.v(4, eave - .01, 0, eave - m); this.v(5, eave - .01, 2 * b, eave - m); this.v(6, T, b, T - m); this.tri(c, c + 1, c + 2);
            if (!shed) { this.ink(trim, 255); this.sty(6, seed, rust, 0); X(8, A * s, 0); for (let t = 1; t > -2; t -= 2) { X(7, A * s, W * t); const c = this.v(7, zE - .16, 0, 0); this.v(8, T - .16, 1, 0); this.v(8, T + .02, 1, 1); this.v(7, zE + .02, 0, 1); this.quad(c, c + 1, c + 2, c + 3); } } } } } } // gable wall and barge boards
    else if (cap) this.over(cap, eave, { rc: o.roofColour || srgb(vary(calm(roofTone, .2), .3, 4)), mat: ROOFS.indexOf(H0.roof), rust, wc, fac, seed, st, trim });
    else if (one) this.block({ ...box, lid: 1, lz: eave - z0, tilt: 0, rc: shed ? rc : srgb(vary(calm(this.s.flat[hash(sd, 26) % this.s.flat.length], .1), .45, 4)), mat: shed && !tall ? 3 : 5, rust });
    else { const F = [], hs2 = []; for (const q of R) F.push(q[0], q[1]); for (const r of holes) { hs2.push(F.length / 2); for (const q of r) F.push(q[0], q[1]); } const tr = earcut(F, hs2.length ? hs2 : null), b0 = this.n, mt = shed && !tall ? 3 : 5, fc = shed ? rc : srgb(vary(calm(this.s.flat[hash(sd, 26) % this.s.flat.length], .1), .45, 4)); this.nor(0, 0, 1); this.ink(fc, 255); this.sty(mt, seed, rust, 0); for (let i = 0; i < F.length; i += 2) { if (i < n * 2) for (let c = 0; c < 4; c++) Q[c] = C[i * 2 + c]; else this.spot(0, F[i], F[i + 1]); this.v(0, eave, F[i], F[i + 1]); } for (let i = 0; i < tr.length; i += 3) this.tri(b0 + tr[i], b0 + tr[i + 2], b0 + tr[i + 1]); }
    if (!shed && !tall && !m && !cap) this.extend({ R, holes, form, pitched, eave, top, floors, rn, sd, wc, rc, front, fi, fac, seed, bay, st, area });
    if (LOT.w && front && !m) this.yard({ R, rn, sd, wc, core, front, fac, seed, bay, tall, free: o.free });
    this.count++; if (!shed && this.props) this.trims({ R, parts, form, pitched, eave, para, floors, st: 2.2 + st * .1, m, tall, area, front1, bay, shop, rn, sd, wc, cx, cy, slope, rise, stilt, fi, core, front, capped: !!cap });
  }
  /** the faces of crown(), their heights measured from the eaves z */
  over(faces, z, q) {
    for (const { p, ink } of faces) { if (!ink) continue; const k = p.length, a = p[0]; let nx = 0, ny = 0, nz = 0; for (let i = 0; i < k; i++) { const b = p[i], c = p[(i + 1) % k]; nx += (b[1] - c[1]) * (b[2] + c[2]); ny += (b[2] - c[2]) * (b[0] + c[0]); nz += (b[0] - c[0]) * (b[1] + c[1]); } const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const h = Math.hypot(nx, ny), tx = h > 1e-4 ? -ny / h : 1, ty = h > 1e-4 ? nx / h : 0; // the pattern runs level along the slope and up it
      for (let i = 0; i < k; i++) this.spot(i, p[i][0], p[i][1]); this.nor(nx, ny, nz);
      if (ink === 'roof') { this.ink(q.rc, 255); this.sty(q.mat, q.seed, q.rust, 0); } else if (ink === 'gable') { this.ink(q.wc, 0); this.sty(q.fac, q.seed, 0, q.st); } else { this.ink(q.trim, 255); this.sty(6, q.seed, q.rust, 0); }
      const c = this.n; for (let i = 0; i < k; i++) { const dx = p[i][0] - a[0], dy = p[i][1] - a[1], dz = p[i][2] - a[2]; this.v(i, z + p[i][2], dx * tx + dy * ty, dz * h - (dx * ty - dy * tx) * nz); }
      if (k === 3) this.tri(c, c + 1, c + 2); else this.quad(c, c + 1, c + 2, c + 3); }
  }
  /** what grows out of the box: a room on the flat roof, a lean-to veranda along the front */
  extend(q) {
    const { R, rn, eave, pitched, front, fi, fac, seed, bay, st, wc, sd } = q, H = this.k.house, rust = H.rust * 255;
    if (!pitched && R.length === 4 && !q.holes.length && q.area > 40 && rn(80) < H.rooftop) { // part of one more storey, built later
      const k = hash(sd, 81) & 3, A = R[k], B = R[(k + 1) & 3], D = R[(k + 3) & 3], u = .35 + .4 * rn(82), v = .35 + .35 * rn(83), at = (a, b) => [A[0] + (B[0] - A[0]) * a + (D[0] - A[0]) * b, A[1] + (B[1] - A[1]) * a + (D[1] - A[1]) * b];
      const P = [at(.02, .02), at(u, .02), at(u, v), at(.02, v)], hi = eave + 2.3 + .7 * rn(84), sheet = rn(85) < .35, col = rn(86) < .5 ? wc : srgb(times(this.k.lin.walls[hash(sd, 87) % this.k.lin.walls.length], .75));
      const O = this.O, U = this.U, top = hi + (sheet ? 0 : .25), lid = srgb(sheet ? tone(SHEETS[hash(sd, 88) % SHEETS.length]) : this.s.flat[hash(sd, 89) % this.s.flat.length]), bays = i => { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); return l < 2 ? 0 : Math.max(1, Math.floor((l - .5) / bay)); };
      if (this.recs && square(P)) this.block({ cls: 1, R: P, base: O[0] * U[0] + O[1] * U[1] + O[2] * U[2] + O[3], z: eave - .05, h: top - eave + .05, foot: -.05, col, fac, seed, n0: bays(0), n1: bays(1), st: clamp(Math.round((st - 2.2) * 10), 0, 31), flags: 0, lid: 1, lz: hi + (sheet ? .12 : 0) - eave + .05, tilt: sheet ? .35 : 0, rc: lid, mat: sheet ? 3 : 5, rust });
      else { this.walls(P, eave - .05, top, eave, col, fac, seed, bay, st);
      this.nor(0, 0, 1); this.ink(srgb(sheet ? tone(SHEETS[hash(sd, 88) % SHEETS.length]) : this.s.flat[hash(sd, 89) % this.s.flat.length]), 255); this.sty(sheet ? 3 : 5, seed, rust, 0); const c = this.n; for (let i = 0; i < 4; i++) this.v(i, hi + (sheet ? .12 + (i > 1 ? .35 : 0) : 0), P[i][0], P[i][1]); this.quad(c, c + 1, c + 2, c + 3); }
    }
    if (fi >= 0 && front && front.d > 3.2 && rn(90) < H.veranda) {
      const p = R[fi], n = R[(fi + 1) % R.length], dx = n[0] - p[0], dy = n[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l, out = 1.1 + 1.1 * rn(91), a = rn(92) < .6 ? 0 : .5 * rn(93), z = Math.min(q.eave, 2.55 + .3 * rn(94));
      const P = (i, t, o) => this.spot(i, p[0] + dx * t + nx * o, p[1] + dy * t + ny * o); P(0, a, out); P(1, 1, out); P(2, 1, 0); P(3, a, 0); this.nor(nx * .2, ny * .2, .97); this.ink(srgb(tone(SHEETS[hash(sd, 95) % SHEETS.length])), 255); this.sty(3, seed, rust, 0);
      const c = this.v(0, z - .45, 0, 0); this.v(1, z - .45, l, 0); this.v(2, z, l, out); this.v(3, z, 0, out); this.quad(c, c + 1, c + 2, c + 3);
      for (let i = 0; i < 2; i++) { const t = i ? .98 : a + .02, o = out - .08; this.post(p[0] + dx * t + nx * o, p[1] + dy * t + ny * o, false, -.6, z - .45, .07, POST, seed); }
    }
  }
  /** four walls round four corners, left on spots 0 to 3 */
  walls(P, z0, z1, floor, col, fac, seed, bay, st) {
    this.ink(col, 0); const n = P.length; for (let i = 0; i < n; i++) this.spot(i, P[i][0], P[i][1]);
    for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nb = l < 2 ? 0 : Math.max(1, Math.floor((l - .5) / bay)), w0 = (l - nb * bay) / 2; this.nor(dy / l, -dx / l, 0); this.sty(fac, seed, nb, clamp(Math.round((st - 2.2) * 10), 0, 31)); this.sheet(i, (i + 1) % n, z0, z1, -w0, l - w0, z0 - floor, z1 - floor); }
  }
  /** a cross of two boards; tree: beside spot 15 instead of under the house */
  post(cx, cy, tree, z0, z1, r, col, seed) { this.ink(col, 255); this.sty(9, seed, 0, 0); for (let a = 0; a < 2; a++) { const ex = a ? 0 : 1, ey = a; for (let i = 0; i < 2; i++) { const t = i ? r : -r, e = cx + ex * t, n = cy + ey * t; if (tree) this.by(i, e - cx, n - cy); else this.spot(i, e, n); } this.nor(ey, ex, 0); this.sheet(0, 1, z0, z1, -r, r, z0, z1); } }
  /** the rest of the lot: trodden earth, grass or paving, the wall round it, a shed at the back and trees */
  yard(q) {
    const { R, rn, sd, core, front, seed } = q, k = this.k, H = k.house, Y = H.yard, U = this.U, rust = H.rust * 255, flat = this.s.flat;
    const fx = front.x, fy = front.y, sx = -fy, sy = fx; let s0 = 1e9, s1 = -1e9, f0 = 1e9, f1 = -1e9; for (const p of R) { const s = p[0] * sx + p[1] * sy, f = p[0] * fx + p[1] * fy; s0 = Math.min(s0, s); s1 = Math.max(s1, s); f0 = Math.min(f0, f); f1 = Math.max(f1, f); }
    const sm = (s0 + s1) / 2, F1 = f1 + Math.max(0, front.d - 2), F0 = Math.min(f0, F1 - LOT.d), S0 = sm - LOT.w / 2, S1 = sm + LOT.w / 2, on = (i, s, f) => this.soil(i, sx * s + fx * f, sy * s + fy * f);
    const green = clamp(Y.grass + (rn(100) - .5) * .7, 0, 1), paved = rn(101) < Y.paved * (.6 + core), ground = paved ? times(flat[hash(sd, 102) % flat.length], .7) : times(this.s.earth, .62), gc = srgb(times(ground, .75 + .5 * rn(103)));
    if (q.free && !q.free([[S0, F0], [S1, F0], [S1, F1], [S0, F1]].map(([s, f]) => [sx * s + fx * f, sy * s + fy * f]))) return; // a real road or water cuts through the lot: the house stays, its walls and shed would stand in the way
    let lo = 1e9, hi = -1e9; for (let i = 0; i < 4; i++) { on([0, 6, 2, 8][i], i < 2 ? S0 : S1, i & 1 ? F1 : F0); const z = S[0] * U[0] + S[1] * U[1] + S[2] * U[2]; lo = Math.min(lo, z); hi = Math.max(hi, z); } const steep = hi - lo > 1.6; /* on a hillside a long flat wall would stand on air */
    if (!steep) { const ym = (F0 + F1) / 2, g = this.n; on(1, sm, F0); on(3, S0, ym); on(4, sm, ym); on(5, S1, ym); on(7, sm, F1); if (this.recs) this.plot(gc, seed, paved ? 1 : 0, Math.round(green * 255), S0, F0); else { this.nor(0, 0, 1); this.ink(gc, 255); this.sty(7, seed, paved ? 1 : 0, Math.round(green * 255)); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) this.v(j * 3 + i, .09, i ? i > 1 ? S1 : sm : S0, j ? j > 1 ? F1 : ym : F0); for (let i = 0; i < 4; i++) { const o = g + (i >> 1) * 3 + (i & 1); this.quad(o, o + 1, o + 4, o + 3); } } }
    // compound wall round the back and sides
    if (!steep && rn(104) < Y.wall) { const h = 1.1 + 1.1 * rn(105); this.ink(rn(106) < .5 ? q.wc : srgb(times(flat[hash(sd, 107) % flat.length], .9)), 255); this.sty(9, seed, 0, 0); on(1, S0, F1 - 1); on(3, S1, F1 - 1); for (let i = 0; i < 3; i++) { const back = i === 1, as = i > 1 ? S1 : S0, af = i ? F0 : F1 - 1, bs = i ? S1 : S0, bf = i > 1 ? F1 - 1 : F0; this.nor(back ? -fx : sx * (i ? 1 : -1), back ? -fy : sy * (i ? 1 : -1), 0); this.sheet(i > 1 ? 2 : i ? 0 : 1, i > 1 ? 3 : i ? 2 : 0, -.3, h, 0, Math.hypot(bs - as, bf - af), -.3, h); } }
    const back = f0 - F0, side = LOT.w - (s1 - s0), X = (s, f) => [sx * s + fx * f, sy * s + fy * f];
    // a shed, kitchen or store behind the house
    if (!steep && back > 2.6 && rn(108) < Y.shed) { const w = Math.min(LOT.w - .6, 2 + 3.5 * rn(109)), d = Math.min(back - .5, 1.8 + 2 * rn(110)), a = S0 + .3 + (LOT.w - .6 - w) * rn(111), h = 2 + .7 * rn(112), P = [X(a, F0 + .3), X(a + w, F0 + .3), X(a + w, F0 + .3 + d), X(a, F0 + .3 + d)]; this.into(P[0][0], P[0][1], S); this.O[4] = S[0] * U[0] + S[1] * U[1] + S[2] * U[2]; for (let i = 0; i < 4; i++) this.shed(i, P[i][0], P[i][1]);
      if (this.recs) this.block({ cls: 2, solid: 1, R: P, base: this.O[4], z: -.5, h: h + .5, foot: -.5, col: srgb(times(k.lin.walls[hash(sd, 114) % k.lin.walls.length], .55)), fac: 9, seed, n0: 0, n1: 0, st: 0, flags: 0, lid: 1, lz: h + .55, tilt: .4, rc: srgb(tone(SHEETS[hash(sd, 113) % SHEETS.length])), mat: 3, rust }); else {
      this.ink(srgb(times(k.lin.walls[hash(sd, 114) % k.lin.walls.length], .55)), 255); this.sty(9, seed, 0, 0); for (let i = 0; i < 4; i++) { const p = P[i], t = P[(i + 1) % 4], l = Math.hypot(t[0] - p[0], t[1] - p[1]) || 1; this.nor((t[1] - p[1]) / l, -(t[0] - p[0]) / l, 0); this.sheet(i, (i + 1) % 4, -.5, h, 0, l, -.5, h); }
      this.nor(0, 0, 1); this.ink(srgb(tone(SHEETS[hash(sd, 113) % SHEETS.length])), 255); this.sty(3, seed, rust, 0); const c = this.n; for (let i = 0; i < 4; i++) this.v(i, h + (i > 1 ? .45 : .05), P[i][0], P[i][1]); this.quad(c, c + 1, c + 2, c + 3); } }
    // trees, shrubs and the things that stand about
    const place = (t, r) => { for (let n = 0; n < 2; n++) { const s = S0 + LOT.w * rn(123 + t + n * 40), f = F0 + (F1 - F0) * rn(126 + t + n * 40); if (s < s0 - r * .4 || s > s1 + r * .4 || f < f0 - r * .4 || f > f1 + r * .4) return X(s, f); } return back > 1.5 ? X(S0 + LOT.w * rn(127 + t), F0 + back * .4) : null; }, leafs = tone(H.leaf);
    for (let t = 0; t < 4; t++) { if (rn(120 + t) >= Y.trees * SHARE[t]) continue; const r = 1.2 + (2.2 + 1.8 * green) * rn(132 + t), p = place(t, r); if (!p) continue; this.soil(15, p[0], p[1]); const hi = r * (.7 + .7 * rn(135 + t)) + 1.2, leaf = srgb(times(leafs, .55 + .95 * rn(138 + t)));
      if (r > 1.6) this.post(p[0], p[1], true, -.3, hi, .13, TRUNK, seed); this.clump(p, hi, r, r * .72, leaf, seed + t); }
    for (let t = 0; t < 3; t++) { if (rn(150 + t) >= .12 + green * .7) continue; const r = .35 + .6 * rn(153 + t), p = place(5 + t, r); if (p) { this.soil(15, p[0], p[1]); this.clump(p, r * .5, r, r * .7, srgb(times(leafs, .8 + .9 * rn(156 + t))), seed + 20 + t); } }
    for (let t = 0; t < 3; t++) { if (rn(160 + t) >= Y.shed) continue; const p = place(9 + t, 1); if (!p) continue; const w = .25 + .7 * rn(163 + t), d = .25 + .4 * rn(166 + t), h = .3 + .9 * rn(169 + t), P = [[p[0] - sx * w - fx * d, p[1] - sy * w - fy * d], [p[0] + sx * w - fx * d, p[1] + sy * w - fy * d], [p[0] + sx * w + fx * d, p[1] + sy * w + fy * d], [p[0] - sx * w + fx * d, p[1] - sy * w + fy * d]]; this.soil(15, p[0], p[1]); if (this.recs) { const col = JUNK[hash(sd, 172 + t) % JUNK.length]; this.block({ cls: 3, solid: 1, R: P, base: Q[60] * U[0] + Q[61] * U[1] + Q[62] * U[2], z: 0, h, foot: 0, col, fac: 9, seed, n0: 0, n1: 0, st: 0, flags: 0, lid: 1, lz: h, tilt: 0, rc: col, mat: 9, rust: 0 }); continue; } for (let i = 0; i < 4; i++) this.by(i, P[i][0] - p[0], P[i][1] - p[1]); this.ink(JUNK[hash(sd, 172 + t) % JUNK.length], 255); this.sty(9, seed, 0, 0);
      for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.nor((b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0); this.sheet(i, (i + 1) % 4, 0, h, 0, l, 0, h); }
      this.nor(0, 0, 1); const c = this.n; for (let i = 0; i < 4; i++) this.v(i, h, P[i][0], P[i][1]); this.quad(c, c + 1, c + 2, c + 3); }
  }
  /** flat strips along streets, just above the ground: [{ dirt, half, P: [[middle east, north, edge east, north, metres along]] }], at most four points each. The walking-distance surfaces lie over them where they exist */
  pave(roads, seed) {
    const { tar, dirt, edge } = this.s; this.nor(0, 0, 1);
    for (const r of roads) { const n = r.P.length; this.sty(10, seed, r.dirt ? 1 : 0, 0); for (let i = 0; i < n; i++) { const p = r.P[i]; this.soil(i, p[0], p[1]); this.soil(4 + i, p[0] + (p[2] - p[0]) * r.half, p[1] + (p[3] - p[1]) * r.half); this.soil(8 + i, p[2], p[3]); }
      if (this.recs) { for (let i = 1; i < n; i++) this.strip(i, r.dirt ? dirt : tar, r.dirt ? dirt : edge, r.dirt, seed, r.P[i - 1][4], r.P[i][4]); continue; }
      for (let s = 0; s < 2; s++) { this.ink(r.dirt ? dirt : s ? edge : tar, 255); for (let i = 0; i < n; i++) { const c = this.v(s * 4 + i, .07, s * 3, r.P[i][4]); this.v(s * 4 + 4 + i, .07, s * 3 + 3, r.P[i][4]); if (i) this.quad(c - 2, c, c + 1, c - 1); } } }
  }
  /** a lumpy crown over spot 15: an icosahedron with ragged, leafy edges drawn by the shader */
  clump(p, z, r, rz, col, seed) {
    // three overlapping leaf masses of differing size and shade, so that no crown reads as one solid ball
    const g = (col[0] + col[1] + col[2]) / 3, { E, N, U, W, leafy } = this, p0 = p[0], p1 = p[1], gx = Q[60], gy = Q[61], gz = Q[62]; this.sty(8, seed, 0, 0); while (this.n + ICO_K * 3 > this.cap) this.grow(); if (this.m + 180 > this.I.length) this.more(180);
    for (let t = 0; t < 3; t++) { const h = hash(seed, t, 7), s = t ? .5 + .2 * ((h & 255) / 255) : .78, a = ((h >>> 8) & 255) / 255 * 6.3 + t * 2.1, ox = t ? Math.cos(a) * r * .55 : 0, oy = t ? Math.sin(a) * r * .55 : 0, oz = t ? (((h >>> 16) & 255) / 255 - .45) * rz * .9 : 0, shade = .82 + .36 * ((h >>> 24) / 255), f = this.f, b = this.w, n = this.n, I = this.I; TINT[0] = (col[0] * .8 + g * .2) * shade; TINT[1] = (col[1] * .8 + g * .2) * shade; TINT[2] = (col[2] * .8 + g * .2) * shade; this.ink(TINT, 255); const w1 = W[1], w2 = W[2];
      for (let i = 0, o = n * 8; i < ICO_K; i++, o += 8) { const x = BALL[i * 3], y = BALL[i * 3 + 1], w = BALL[i * 3 + 2], k = (.66 + .68 * ((hash(seed + t * 31, i) & 255) / 255)) * s, e = p0 + ox + x * r * k - p0, m = p1 + oy + y * r * k - p1, d = z + oz + w * rz * k; f[o] = gx + E[0] * e + N[0] * m + U[0] * d; f[o + 1] = gy + E[1] * e + N[1] * m + U[1] * d; f[o + 2] = gz + E[2] * e + N[2] * m + U[2] * d; b[o + 3] = leafy[i]; b[o + 4] = w1; f[o + 5] = x * r + y * r * .5 + ox; f[o + 6] = w * rz + y * r * .5 + oz; b[o + 7] = w2; }
      let m = this.m; for (let i = 0; i < 60; i++) I[m++] = n + FACES[i]; this.m = m; this.n = n + ICO_K; }
  }
  trims(q) {
    const { rn, sd, eave, floors, st, front1, bay, tall } = q, H = this.k.house, P = this.props, chance = (i, p) => rn(i) < p, wall = pack(q.wc), yawOf = (dx, dy) => Math.atan2(-dy, -dx);
    // on the street walls
    const balc = floors > 1 && floors < 16 && chance(30, H.balcony), step = 1 + (hash(sd, 31) & 1), ac = chance(32, H.ac); let left = 34;
    for (const [p, , dx, dy, nx, ny, l, nb, w0] of front1) { const yaw = yawOf(dx, dy), on = (u, out, z) => this.pos(p[0] + dx * u + nx * out, p[1] + dy * u + ny * out, z);
      if (balc || ac) for (let f = 1; f < floors; f++) for (let b = 0; b < nb && left > 0; b++) { const u = w0 + (b + .5) * bay, z = q.m + f * st; if (balc && (b + (hash(sd, 33) & 1)) % step === 0) { P.put(this.s.balc, on(u, 0, z), yaw, Math.min(bay * .92, 3.2), 1, 1, wall); left--; } else if (ac && (hash(sd, f, b) & 255) < 110) { P.put('ac', on(u + bay * .36, 0, z + .25), yaw); left--; } }
      if (q.shop) { if (chance(34, .55)) P.put('awning', on(l / 2, 0, st - (P.say ? 1.05 : .75)), yaw, Math.max(2, l - .6), 1, 1, AWNING[hash(sd, 35) % 6]); const X = P.say; if (X && l > 2.4) { const n = Math.max(1, Math.round(l / 4.4)), w = l / n; for (let i = 0; i < n && i < 9; i++) { const h = hash(sd, 45, i), t = (h & 7) && X.board(hash(sd, 46, i)); if (t) P.put('board|' + t, on((i + .5) * w, .02, st - .84), yaw, w - .06, 1, .64, X.tone(h >>> 8)); } } if ((X ? chance(33, X.upright * 2) : this.k.pole.mess > .55) && floors > 1) for (let i = 0; i < 2; i++) if (chance(36 + i, .6)) P.put(X ? 'tall|' + (X.board(hash(sd, 41, i)) || '') : this.s.blade[hash(sd, 41, i) % 4], on(i ? .5 : l - .5, 0, st + .3), yaw, 1, 1, 1 + rn(38 + i) * Math.min(1.6, (floors - 1) * .7), X ? X.tone(hash(sd, 39, i)) : BLADE[hash(sd, 39, i) % 6]); }
      else if (!tall && p === q.R[q.fi]) { const u = w0 + (Math.floor((hash(sd, 24) & 255) / 256 * nb) + .5) * bay; if (chance(40, H.porch) && l > 6) P.put('porch', on(l / 2, 0, 0), yaw, Math.min(l * .7, 7), 1, 1, pack(H.trim)); else if (floors < 4) { P.put('step', on(u, 0, 0), yaw); if (chance(41, .35)) P.put('hood', on(u, 0, 2.3), yaw, 1.6, 1, 1, wall); } } }
    if (q.stilt) for (const c of q.R) P.put('post', this.pos(q.cx + (c[0] - q.cx) * .94, q.cy + (c[1] - q.cy) * .94, -q.stilt - .8), 0, .22, .22, q.stilt + .8, 0x6a5a48);
    if (q.capped) return; // a roof of crown(): nothing of a flat roof stands on it
    // on the roof
    const c = q.parts?.[0]; if (q.pitched) { if (chance(42, H.chimney)) { const s = (chance(43, .5) ? 1 : -1) * Math.max(0, c.L - (q.form === 'hip' ? c.W + .3 : .7)), t = c.W * .12; P.put('chimney', this.pos(c.x + c.ux * s - c.uy * t, c.y + c.uy * s + c.ux * t, eave + c.W * q.slope - .5), Math.atan2(c.uy, c.ux), 1, 1, 1, this.s.stack ??= pack(this.k.lin.walls[0].map((v, i) => Math.pow(this.k.id === 'united_kingdom' || v < .1 ? v : [.27, .10, .06][i], 1 / 2.2) * 255))); }
      if (chance(44, H.solar) && c.W > 2) { const t = (c.ux < 0 ? -1 : 1) * (this.south ? -1 : 1), sy = Math.min(c.W * .75, 1.9); P.put('solar', this.pos(c.x + c.uy * t * c.W * .5, c.y - c.ux * t * c.W * .5, eave + c.W * .5 * q.slope + .1), Math.atan2(-c.uy * t, -c.ux * t), Math.min(c.L * 1.1, 4.5), sy, sy * q.slope); } // on the slope that faces the noon sun
      if (chance(45, H.dish)) P.put('dish', this.pos(c.x + c.ux * c.L * .8, c.y + c.uy * c.L * .8, eave + c.W * q.slope - .1), rn(46) * 6); return; }
    const roof = (id, i, yaw, sx, sy, sz, col) => { const a = rn(50 + i * 2), b = q.R[hash(sd, 51 + i) % q.R.length], t = .25 + a * .4; P.put(id, this.pos(q.cx + (b[0] - q.cx) * t, q.cy + (b[1] - q.cy) * t, eave), yaw, sx, sy, sz, col); }, yaw = front1[0] ? yawOf(front1[0][2], front1[0][3]) : 0;
    if (chance(60, H.tank)) for (let i = 0; i < (tall ? 3 : floors > 2 ? 2 : 1); i++) roof('tank', i, rn(61) * 6, 1, 1, 1, pack(H.tank_tone)); if (chance(62, Math.max(H.heater, H.solar))) roof('heater', 4, 0); if (floors > 1 && q.area > 60) roof('stair', 5, yaw, 1, 1, 1, wall); if (chance(63, H.dish)) roof('dish', 6, rn(64) * 6); if (q.area > 400 || tall) for (let i = 0; i < Math.min(5, 1 + q.area / 400); i++) roof('plant', 7 + i, yaw, 1 + rn(70 + i), 1 + rn(75 + i), 1);
    if (!tall && chance(65, H.rebar)) for (const b of q.R) P.put('rebar', this.pos(q.cx + (b[0] - q.cx) * .96, q.cy + (b[1] - q.cy) * .96, eave + q.para * .8), 0); if (tall && chance(66, .3)) roof('mast', 14, 0);
  }
  /** the finished mesh; the builder's room goes back to the next one */
  done() { const r = this.count ? { v: this.buf.slice(0, this.n * 32), i: this.I.slice(0, this.m), count: this.count } : null; if (this.buf.byteLength < 2e7 && (!ROOM || ROOM.buf.byteLength < this.buf.byteLength)) ROOM = { buf: this.buf, I: this.I }; this.buf = this.f = this.w = this.I = null; return r; }
}
Builder.prototype.C = new Float64Array(64); Builder.prototype.recs = false; /* true in form.js: whole boxes, roofs, yards and strips are handed over instead of their vertices */ Builder.prototype.spots = Q; const NONE = [], SHARE = [1.3, 1, .75, .5], POST = [110, 98, 82], TRUNK = [96, 82, 66], TINT = new Float64Array(3), BALL = Float64Array.from(ICO.flat()), AWNING = [0xa8322a, 0x2f6a4a, 0x2f5f94, 0xd8b04a, 0xe0ddd2, 0x7a4a2f], BLADE = [0xc22a1e, 0x1d4f9c, 0xf0f0ea, 0xf2c21a, 0x1b6b3f, 0xe88a2a];

// ---------------------------------------------------------------- roofs a caller asks for, over any outline
const convex = R => R.every((a, i) => { const b = R[(i + 1) % R.length], c = R[(i + 2) % R.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -1e-6; });
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** faces { p: [[east, north, height above the eaves]], ink } of a roof of `pitch` degrees over the outline R (counter-clockwise), or null where the roofs of the kit serve or nothing fits.
 *  A house round a court (one hole with as many corners as the outline) gets a ridge all round; a convex plot of four corners a hipped roof, of other numbers a pyramid;
 *  a rectangle takes the families of RISE and mansard (a plain gable or hip is left to the kit's roofs, which also carry chimneys and the like). */
export function crown(R, holes, pitch, family = 'hip') {
  if (family === 'flat' || !(pitch > 0)) return null;
  const n = R.length, tan = Math.tan(Math.min(pitch, 60) * Math.PI / 180), F = [], at = (q, z = 0) => [q[0], q[1], z];
  if (holes.length) {
    if (holes.length !== 1 || holes[0].length !== n) return null;
    const H = R.map(a => holes[0].reduce((best, b) => gap(a, b) < gap(a, best) ? b : best)), M = R.map((a, i) => lerp(a, H[i], .5)), band = R.reduce((s, a, i) => s + gap(a, H[i]), 0) / n, up = Math.min(4, tan * band * .35);
    if (new Set(H).size !== n || band < 1.5) return null;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push({ p: [at(R[i]), at(R[j]), at(M[j], up), at(M[i], up)], ink: 'roof' }, { p: [at(M[i], up), at(M[j], up), at(H[j]), at(H[i])], ink: 'roof' }); }
    return F;
  }
  if (n < 3 || n > 12 || !convex(R)) return null;
  if (square(R) && family !== 'pyramid') {
    if (family !== 'mansard' && (family === 'gable' || family === 'hip' || !RISE[family])) return null;
    const long = gap(R[0], R[1]) >= gap(R[1], R[2]) ? 0 : 1, a = R[long], b = R[long + 1], c = R[long + 2], L = gap(a, b) / 2, W = gap(b, c) / 2, ux = (b[0] - a[0]) / (2 * L), uy = (b[1] - a[1]) / (2 * L), cx = (a[0] + c[0]) / 2, cy = (a[1] + c[1]) / 2;
    return skin(rise(family, L, W, tan), L, W, .3, .2, .12).faces.map(f => ({ p: f.p.map(([s, t, z]) => [cx + ux * s - uy * t, cy + uy * s + ux * t, z]), ink: f.ink }));
  }
  let c = [0, 0]; for (const p of R) c = [c[0] + p[0] / n, c[1] + p[1] / n];
  const reach = Math.min(...R.map((a, i) => { const b = R[(i + 1) % n]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (gap(a, b) || 1); })), up = Math.min(6, tan * reach);
  if (n === 4 && family !== 'pyramid') { // hipped: the ridge runs between the middles of the two shorter sides, drawn in by the half width
    const k = gap(R[0], R[1]) + gap(R[2], R[3]) >= gap(R[1], R[2]) + gap(R[3], R[0]) ? 0 : 1, [A, B, C, D] = [0, 1, 2, 3].map(i => R[(i + k) % 4]), m = lerp(B, C, .5), o = lerp(D, A, .5), t = Math.min(.5, reach / (gap(o, m) || 1)), P = at(lerp(o, m, t), up), Q = at(lerp(o, m, 1 - t), up);
    F.push({ p: [at(A), at(B), Q, P], ink: 'roof' }, { p: [at(B), at(C), Q], ink: 'roof' }, { p: [at(C), at(D), P, Q], ink: 'roof' }, { p: [at(D), at(A), P], ink: 'roof' }); return F;
  }
  const top = at(c, up); for (let i = 0; i < n; i++) F.push({ p: [at(R[i]), at(R[(i + 1) % n]), top], ink: 'roof' }); return F;
}
/** what add() wants of a house of the block rules (block.js: p and hole flat lists, floors, height). en(x, y) -> [east, north] of the frame */
export function fromPlan(h, en) {
  const ring = (p, ccw) => { const R = []; for (let i = 0; i < p.length; i += 2) R.push(en(p[i], p[i + 1])); let s = 0; R.forEach((a, i) => { const b = R[(i + 1) % R.length]; s += a[0] * b[1] - b[0] * a[1]; }); if (s > 0 !== ccw) R.reverse(); return R; };
  return { R: ring(h.p, true), holes: h.hole ? [ring(h.hole, false)] : [], floors: h.floors, H: h.height };
}

// ---------------------------------------------------------------- a building as closed solids
// Every part - body, roof, plinth, balcony, stair, chimney, minaret, silo - is a stack of rings: corners [x, y, z] in metres, counter-clockwise seen from above, joined from the lowest ring to the highest.
// x runs along the street, y from the street into the plot (the front wall is y = 0, its middle x = 0), z up from the ground in front. A face says its paint; null: it closes the solid but another part covers it, so it is never drawn.
// level 0 near (to about 60 m), 1 middle (to about 700 m), 2 far (only the masses; beyond that thin.js). What a building looks like is a `look` of rules/building.js; nothing here chooses.
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-5, flatArea = p => { let x = 0, y = 0, z = 0; for (let i = 2; i < p.length; i++) { const a = p[0], b = p[i - 1], c = p[i], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; x += u[1] * v[2] - u[2] * v[1]; y += u[2] * v[0] - u[0] * v[2]; z += u[0] * v[1] - u[1] * v[0]; } return Math.hypot(x, y, z) / 2; };
const face = (F, P, ink) => { const p = P.filter((q, i) => !same(q, P[(i + 1) % P.length])); if (p.length > 2) F.push({ p, ink: flatArea(p) < 1e-6 ? null : ink }); };
/** the faces of a stack of rings. ink: a paint, or (band, side) => paint; foot and cap: the paint of the two ends */
export function loft(rings, ink, foot = null, cap = null) {
  const F = [], n = rings[0].length, of = typeof ink === 'function' ? ink : () => ink, end = (R, c) => { const p = R.filter((q, i) => !same(q, R[(i + 1) % R.length])); if (p.length < 5) face(F, p, c); else for (let i = 1; i + 1 < p.length; i++) face(F, [p[0], p[i], p[i + 1]], c); };
  end(rings[0].slice().reverse(), foot); for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n; face(F, [rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]], of(i, k)); } end(rings[rings.length - 1], cap); return F;
}
/** a ring that is a rectangle; z: one height, or that of the front and of the back edge */
export const ring = (x0, x1, y0, y1, z, z1 = z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z1], [x0, y1, z1]];
/** a ring of n corners round x, y */
export const round = (n, r, x, y, z, turn = Math.PI / n) => Array.from({ length: n }, (_, i) => { const a = turn + i * 2 * Math.PI / n; return [x + r * Math.cos(a), y + r * Math.sin(a), z]; });
const box = (x0, x1, y0, y1, z0, z1, ink, foot = ink, cap = ink) => loft([ring(x0, x1, y0, y1, z0), ring(x0, x1, y0, y1, z1)], ink, foot, cap);
/** a beam between two points: a square bar of half width r */
const beam = (a, b, r, ink) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), up = Math.abs(d[2]) > .9 * l ? [1, 0, 0] : [0, 0, 1], x = d.map(v => v / l), u = [up[1] * x[2] - up[2] * x[1], up[2] * x[0] - up[0] * x[2], up[0] * x[1] - up[1] * x[0]], m = Math.hypot(...u), p = u.map(v => v / m * r), q = [x[1] * p[2] - x[2] * p[1], x[2] * p[0] - x[0] * p[2], x[0] * p[1] - x[1] * p[0]], at = c => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [0, 1, 2].map(k => c[k] + p[k] * s + q[k] * t)); return loft([at(a), at(b)], ink, ink, ink); };

// ---- roofs
/** how a roof closes upwards. Rows of [how far the ends have come in, half width, height], the first two in parts of the half width W, the height in parts of W x tan(slope). As long as the ends do not come in, they stand upright as gables */
export const RISE = {
  gable: [[0, 1, 0], [0, 0, 1]], hip: [[0, 1, 0], [1, 0, 1]], half_hip: [[0, 1, 0], [0, .45, .55], [.45, 0, 1]], gablet: [[0, 1, 0], [.62, .38, .62], [.62, 0, 1]],
  gambrel: [[0, 1, 0], [0, .62, 1.05], [0, 0, 1.45]], pyramid: [[0, 1, 0], [9, 0, 1]], vault: [0, 1, 2, 3, 4].map(i => [0, Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]),
  swept: [[0, 1, 0], [0, .66, .24], [0, .33, .56], [0, 0, 1]], swept_hip: [[0, 1, 0], [.34, .66, .24], [.62, .38, .5], [.62, 0, 1]],
};
/** the same in metres for a roof over 2L x 2W: [[in, half width, height]]. up: party walls or gables, the ends do not lean */
export function rise(f, L, W, q, up = false, steep = 2.6) {
  const o = f === 'mansard' ? [[0, W, 0], [steep * .36, W - steep * .36, steep], [W, 0, steep + (W - steep * .36) * Math.min(q, .47)]] : (RISE[f] || RISE.gable).map(([a, w, z]) => [Math.min(a * W, L), w * W, z * W * q]); if (up) for (const r of o) r[0] = 0; return o;
}
/** the height of a roof over a point, measured from its eaves: s along the ridge, t across, from the middle */
export function roofAt(R, L, W, s, t) { const go = (v, i, lo) => { for (let k = 1; k < R.length; k++) { const a = R[k - 1], b = R[k]; if (Math.abs(b[i] - a[i]) < 1e-6) continue; const f = (v - a[i]) / (b[i] - a[i]); if (f <= 1) return a[2] + (b[2] - a[2]) * Math.max(f, lo); } return R[R.length - 1][2]; }; const side = go(Math.abs(t), 1, -9), leans = R.some(r => r[0] > 0); return leans ? Math.min(side, go(L - Math.abs(s), 0, -9)) : side; }
/** the skin of such a roof as one closed slab: over at the eaves, verge at the gables, th thick; [s, t, z] with z = 0 at the eaves. level 1 leaves the underside unpainted */
export function skin(R, L, W, over, verge, th, level = 0) {
  const F = [], n = R.length, up = R[1][0] < 1e-6, q = R[1][2] / Math.max(.05, W - R[1][1]), e = q > 1.6 ? Math.min(over, .3) : over, half = (r, i) => L - r[0] + (up ? verge : i ? 0 : e), at = (i, k, h) => { const r = R[i], a = half(r, i), w = i ? r[1] : W + e, z = (i ? r[2] : -e * q) + h; return [k === 1 || k === 2 ? a : -a, k > 1 ? w : -w, z]; }, U = (i, k) => at(i, k & 3, 0), T = (i, k) => at(i, k & 3, th), low = level ? null : 'soffit';
  let m = 0; while (m + 1 < n && Math.abs(R[m + 1][0] - R[m][0]) < 1e-6 && up) m++; // the first m bands have open gables, closed by the wall of the body
  for (const k of [0, 2]) face(F, [U(0, k), U(0, k + 1), T(0, k + 1), T(0, k)], 'trim'); if (m + 1 < n) for (const k of [1, 3]) face(F, [U(m, k), U(m, k + 1), T(m, k + 1), T(m, k)], 'trim');
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < 4; k++) { if (k & 1 && i < m) { face(F, [U(i, k), U(i + 1, k), T(i + 1, k), T(i, k)], 'trim'); face(F, [U(i + 1, k + 1), U(i, k + 1), T(i, k + 1), T(i + 1, k + 1)], 'trim'); continue; } const wall = k & 1 && Math.abs(R[i + 1][0] - R[i][0]) < 1e-6; face(F, [T(i, k), T(i, k + 1), T(i + 1, k + 1), T(i + 1, k)], wall ? 'gable' : 'roof'); face(F, [U(i, k + 1), U(i, k), U(i + 1, k), U(i + 1, k + 1)], low); }
  if (R[n - 1][1] > 1e-6) { face(F, [0, 1, 2, 3].map(k => T(n - 1, k)), 'roof'); face(F, [3, 2, 1, 0].map(k => U(n - 1, k)), low); } return { faces: F, open: m };
}
