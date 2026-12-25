// Towns: a street plan as a pure function of latitude and longitude, shared by the ground painter and the house builder.
import { hash, clamp, RAD, lerp } from './math.js'; import { Slice, MOST } from './wave.js';
const M = 111320, U = (h, k) => (hash(h, k) & 0xffff) / 65536, EAST = new Slice(1.5), NORTH = new Slice(7.5);
/** the answer of warp(), and the furthest it can push at full strength */
const NEAR = 6e-4; // degrees, some 65 m
export const W2 = new Float64Array(2), SWAY = 62 * MOST;
/** the lot now being built on (width, depth in metres), for the yard around the house; 0 outside lots(). roads(): its share of the streets, worked out only when asked */
export const LOT = { w: 0, d: 0, dp: 0, roads: null };
/** the streets bend: how far (metres) the plan of a district is pushed aside at x, y. Left in W2 */
export const warp = (d, x, y) => { const o = d.s.organic; if (o < .03) { W2[0] = W2[1] = 0; return; } const s = d.key % 9973, u = x / 210, v = y / 210; W2[0] = EAST.at(u + s, v) * 62 * o; W2[1] = NORTH.at(u, v + s) * 62 * o; };
export class Settlement {
  constructor(tree, places, kits) { const c = tree.spheres.anthroposphere.settlement.city; this.c = c; this.kits = kits; this.S = c.district_m; this.D = new Map(); this.places = (places || []).filter(p => p[3] > 40000); this.rows = new Map(); this.blocks = new Map(); this.r0 = NaN; this.q0 = new Float64Array(3); this.n0 = new Float64Array(3); this.H = []; this.h = new Float64Array(27); this.f = new Float64Array(4); this.fd = null; this.win = new Float64Array(4).fill(NaN); this.near9 = new Uint8Array(9); this.few = 0; this.dist = new Float64Array(9); this.spot = { r: 0, h: 0, d: null, fx: 0, fy: 0 }; this.bk = this.bi = this.bj = NaN; this.bh = 0; }
  /** street plan and roof colours of the country here */
  style(lat, lon) { const k = this.kits.at(lat, lon); return k.plan ||= { ...k.town, roofs: k.lin.roofs, kit: k }; }
  /** how downtown a point is, 0..1, from the real population of nearby cities */
  near(lat, lon, km = 45) { const c = Math.cos(lat * RAD), o = []; for (const p of this.places) { const dy = (p[1] - lat) * 111.3, dx = (p[2] - lon) * 111.3 * c; if (dx * dx + dy * dy < km * km) o.push(p); } return o; }
  core(list, lat, lon) { let k = 0; const c = Math.cos(lat * RAD); for (const p of list) { const s = .35 + 1.55 * Math.sqrt(p[3] / 1e6), dy = (p[1] - lat) * 111.3, dx = (p[2] - lon) * 111.3 * c; k = Math.max(k, Math.exp(-(dx * dx + dy * dy) / (2 * s * s)) * clamp(p[3] / 9e5, .12, 1)); } return k; }
  district(r, q) { const key = r * 1e5 + q; let d = this.D.get(key); if (d) return d; const S = this.S, la0 = (r + .5) * S / M, n = Math.max(1, Math.floor(360 * M * Math.max(.02, Math.cos(la0 * RAD)) / S)), k = ((q % n) + n) % n, h = hash(r, k, 1234), lat = (r + .2 + .6 * U(h, 1)) * S / M, lon = (k + .2 + .6 * U(h, 2)) * 360 / n - 180, s = this.style(clamp(lat, -89, 89), lon), th = s.north ? (U(h, 3) < .8 ? 0 : (U(h, 4) - .5) * 1.2) : U(h, 3) * Math.PI / 2;
    d = { key: h, lat, lon, cl: Math.cos(lat * RAD), s, c: Math.cos(th), sn: Math.sin(th), th, bx: s.block_m[0] * (.85 + .3 * U(h, 5)), by: s.block_m[1] * (.85 + .3 * U(h, 6)), n }; if (this.D.size > 4000) this.D.clear(); this.D.set(key, d); return d; }
  /** districts in a ring of the globe */
  ring(r) { let n = this.rows.get(r); if (n === undefined) { if (this.rows.size > 4000) this.rows.clear(); this.rows.set(r, n = this.district(r, 0).n); } return n; }
  /** can a point at x, y of the straight plan of d, moved by up to `most` metres, still belong to d? Asked before the costly bending */
  mine(d, x, y, most) { this.find(d.lat + (x * d.sn + y * d.c) / M, d.lon + (x * d.c - y * d.sn) / (M * d.cl)); return this.fd.key === d.key || Math.hypot(x, y) <= this.f[3] + 2 * most + 3; }
  /** the district a point belongs to: this.fd, with metres east and north of its centre, to the border and to the centre in this.f. The nine districts around are looked up only when the point enters another cell */
  find(lat, lon) {
    const h = this.h, E = this.near9, W = this.win; if (!(lat > W[0] && lat < W[1] && lon > W[2] && lon < W[3])) this.gather(lat, lon);
    let a = 1e18, b = 1e18, best = 0, bx = 0, by = 0; for (let i = 0, c = this.few; i < c; i++) { const o = E[i] * 3; let dl = lon - h[o + 1]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360; const e = dl * M * h[o + 2], m = (lat - h[o]) * M, k = e * e + m * m; if (k < a) { b = a; a = k; best = E[i]; bx = e; by = m; } else if (k < b) b = k; }
    this.fd = this.H[best]; const f = this.f; f[0] = bx; f[1] = by; f[2] = (Math.sqrt(b) - (f[3] = Math.sqrt(a))) / 2;
  }
  /** looks around a point: which of the nine districts can be first or second for every point within NEAR of it */
  gather(lat, lon) {
    const S = this.S, r0 = Math.floor(lat * M / S), t = (lon + 180) / 360, Q = this.q0, N = this.n0, h = this.h, D = this.dist; let fresh = r0 !== this.r0; if (fresh) { this.r0 = r0; for (let k = 0; k < 3; k++) N[k] = this.ring(r0 - 1 + k); }
    for (let k = 0; k < 3; k++) { const q = Math.floor(t * N[k]); if (q !== Q[k] || fresh) { Q[k] = q; for (let i = 0; i < 3; i++) { const d = this.H[k * 3 + i] = this.district(r0 - 1 + k, q - 1 + i), o = (k * 3 + i) * 3; h[o] = d.lat; h[o + 1] = d.lon; h[o + 2] = d.cl; } } }
    let a = 1e18, b = 1e18; for (let i = 0, o = 0; i < 9; i++, o += 3) { let dl = lon - h[o + 1]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360; const e = dl * M * h[o + 2], m = (lat - h[o]) * M, v = D[i] = Math.sqrt(e * e + m * m); if (v < a) { b = a; a = v; } else if (v < b) b = v; }
    // the memory holds in a small window that ends where the nine become another nine
    let l0 = Math.max(lat - NEAR, r0 * S / M + 1e-9), l1 = Math.min(lat + NEAR, (r0 + 1) * S / M - 1e-9), o0 = lon - NEAR, o1 = lon + NEAR; for (let k = 0; k < 3; k++) { o0 = Math.max(o0, Q[k] / N[k] * 360 - 180 + 1e-9); o1 = Math.min(o1, (Q[k] + 1) / N[k] * 360 - 180 - 1e-9); }
    const W = this.win; W[0] = l0; W[1] = l1; W[2] = o0; W[3] = o1; this.few = 0; for (let i = 0; i < 9; i++) if (D[i] <= b + 3 * NEAR * M) this.near9[this.few++] = i;
  }
  locate(lat, lon) { this.find(lat, lon); const f = this.f; return { d: this.fd, e: f[0], n: f[1], edge: f[2] }; }
  warp(d, x, y) { warp(d, x, y); return [W2[0], W2[1]]; }
  /** distance (m) from the nearest kerb: negative on the road. Also block ids. The answer is the same object every time */
  street(lat, lon) { this.find(lat, lon); const f = this.f, d = this.fd, L0 = f[0], L1 = f[1]; let x = L0 * d.c + L1 * d.sn, y = -L0 * d.sn + L1 * d.c; warp(d, x, y); x += W2[0]; y += W2[1]; const i = Math.floor(x / d.bx), j = Math.floor(y / d.by), fx = x - i * d.bx, fy = y - j * d.by, wide = d.s.street_m, mx = Math.min(fx, d.bx - fx) - wide / 2 * (((fx < d.bx / 2 ? i : i + 1) % 5) ? 1 : 1.7), my = Math.min(fy, d.by - fy) - wide / 2, av = f[2] - wide * .85; if (d.key !== this.bk || i !== this.bi || j !== this.bj) { this.bk = d.key; this.bi = i; this.bj = j; this.bh = hash(d.key, i, j); } const o = this.spot; o.r = Math.min(mx, my, av); o.h = this.bh; o.d = d; o.fx = fx; o.fy = fy; return o; }
  /** the lot's own half of the streets beside it, so that streets stay crisp where the walking-distance surfaces end: [{dirt, half, P: [[centre east, north, edge east, north, metres along]]}], metres from (lat, lon) */
  frontage(d, i, j, a, b, nx, ny, lw, ld, st, lat, lon) {
    const o = [], sw = d.s.street_m, unpaved = d.s.kit.road.unpaved || 0, at = (X, Y) => { let x = X, y = Y; for (let t = 0; t < 4; t++) { warp(d, x, y); x = X - W2[0]; y = Y - W2[1]; } const e = x * d.c - y * d.sn, m = x * d.sn + y * d.c; return [(d.lon + e / (M * d.cl) - lon) * M * d.cl, (d.lat + m / M - lat) * M]; };
    const strip = (key, rank, along, c, s0, s1, side) => { const half = sw / 2 * (rank > 1 ? 1.5 : 1), P = []; for (let k = 0; k <= 2; k++) { const s = s0 + (s1 - s0) * k / 2, p = along ? at(c, s) : at(s, c), q = along ? at(c + side * st, s) : at(s, c + side * st); P.push([p[0], p[1], q[0], q[1], s]); } o.push({ dirt: rank < 2 && (hash(key, 78) & 1023) / 1023 < unpaved, half: Math.min(1, half / st), P }); };
    const x0 = i * d.bx + st + a * lw, y0 = j * d.by + st + b * ld;
    for (const [hit, row, side] of [[b === 0, j, 1], [b === ny - 1, j + 1, -1]]) if (hit) strip(hash(d.key, row, 2), 1, false, row * d.by, a ? x0 : x0 - st, a === nx - 1 ? x0 + lw + st : x0 + lw, side);
    for (const [hit, col, side] of [[a === 0, i, 1], [a === nx - 1, i + 1, -1]]) if (hit) strip(hash(d.key, col, 1), col % 5 ? 1 : 2, true, col * d.bx, y0, y0 + ld, side);
    return o;
  }
  /** the middles of the lots of one block, bent with the streets: [lat, lon, 1 when this district rules it] each. Neighbouring pieces and the next level ask for the same blocks */
  block(d, i, j, nx, ny, lw, ld, st) {
    const key = d.key * 1048576 + (i + 512) * 1024 + j + 512; let o = this.blocks.get(key); if (o) return o; o = new Float64Array(nx * ny * 3); const edge = d.s.street_m * .85 + lw * .55;
    for (let b = 0, k = 0; b < ny; b++) for (let a = 0; a < nx; a++, k += 3) { let X = i * d.bx + st + (a + .5) * lw, Y = j * d.by + st + (b + .5) * ld; for (let t = 0; t < 2; t++) { warp(d, X, Y); X = i * d.bx + st + (a + .5) * lw - W2[0]; Y = j * d.by + st + (b + .5) * ld - W2[1]; } const e = X * d.c - Y * d.sn, m = X * d.sn + Y * d.c, lat = o[k] = d.lat + m / M, lon = o[k + 1] = d.lon + e / (M * d.cl); this.find(lat, lon); o[k + 2] = this.fd.key !== d.key || this.f[2] < edge ? 0 : 1; }
    if (this.blocks.size > 6000) this.blocks.clear(); this.blocks.set(key, o); return o;
  }
  /** calls put(lat, lon, yaw, width, depth, random, blockHash, district) for every lot whose district centre rules it */
  lots(box, put) { const S = this.S, R = S * 1.15; for (let r = Math.floor(box[1] * M / S) - 1; r <= Math.floor(box[3] * M / S) + 1; r++) { const n = this.ring(r); for (let q = Math.floor((box[0] + 180) / 360 * n) - 1; q <= Math.floor((box[2] + 180) / 360 * n) + 1; q++) { const d = this.district(r, q), s = d.s, st = s.street_m / 2 + 1.6;
        let x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18; for (let k = 0; k < 4; k++) { const e = (box[k & 1 ? 2 : 0] - d.lon) * M * d.cl, m = (box[k & 2 ? 3 : 1] - d.lat) * M, x = e * d.c + m * d.sn, y = -e * d.sn + m * d.c; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } x0 = Math.max(-R, x0 - 70); x1 = Math.min(R, x1 + 70); y0 = Math.max(-R, y0 - 70); y1 = Math.min(R, y1 + 70); if (x0 > x1 || y0 > y1) continue;
        const nx = Math.max(1, Math.round((d.bx - 2 * st) / s.lot_m)), ny = Math.max(1, Math.min(2, Math.round((d.by - 2 * st) / s.lot_m))), lw = (d.bx - 2 * st) / nx, ld = (d.by - 2 * st) / ny, far = (s.organic < .03 ? 0 : SWAY * s.organic * 1.4143) + Math.hypot(d.bx, d.by) / 2 + .01, b0 = (box[0] - d.lon) * M * d.cl - far, b1 = (box[1] - d.lat) * M - far, b2 = (box[2] - d.lon) * M * d.cl + far, b3 = (box[3] - d.lat) * M + far; let I = 0, J = 0, A = 0, B = 0, la = 0, lo = 0;
        const roads = () => this.frontage(d, I, J, A, B, nx, ny, lw, ld, st, la, lo);
        for (let j = Math.floor(y0 / d.by); j <= Math.floor(y1 / d.by); j++) for (let i = Math.floor(x0 / d.bx); i <= Math.floor(x1 / d.bx); i++) { const mx = (i + .5) * d.bx, my = (j + .5) * d.by, me = mx * d.c - my * d.sn, mn = mx * d.sn + my * d.c; if (me < b0 || me > b2 || mn < b1 || mn > b3) continue; if (!this.mine(d, mx, my, far)) continue; const O = this.block(d, i, j, nx, ny, lw, ld, st), bh = hash(d.key, i, j);
          for (let b = 0, k = 0; b < ny; b++) for (let a = 0; a < nx; a++, k += 3) { if (!O[k + 2]) continue; const lat = O[k], lon = O[k + 1]; if (lat < box[1] || lat >= box[3] || lon < box[0] || lon >= box[2]) continue; const h = hash(bh, a, b), o = .35 + s.organic, ja = (U(h, 31) - .5) * 2.4 * o, jb = (U(h, 32) - .5) * 1.8 * o, th = d.th + (U(h, 33) - .5) * .11 * o;
            la = lat + (ja * d.sn + jb * d.c) / M; lo = lon + (ja * d.c - jb * d.sn) / (M * d.cl); const dp = ld * (.82 + .18 * U(h, 35)); I = i; J = j; A = a; B = b; LOT.w = lw; LOT.d = ld; LOT.dp = dp; LOT.roads = roads; put(la, lo, th, lw * (.84 + .16 * U(h, 34)), dp, h, bh, d, b); LOT.w = 0; } } } } }
}
