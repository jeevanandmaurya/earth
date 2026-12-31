// Grows streets and building plots from a few stored numbers. Plain JavaScript, no libraries, no state: the same place always gives the same town,
// whatever piece of it is asked for. Works in flat squares of 1.40625 degrees (a "block"); x east, y south, metres from its north-west corner.
export const BLOCK = 1.40625, M = 111195, CELLS = 128, SEED = 330;          // metres a degree; pattern cells along a block; spacing of district seeds
const imul = Math.imul, PI = Math.PI;
/** whole number hash, the same in every browser */
export const hash = (a, b = 0, c = 0, d = 0) => { let h = imul(a | 0, 0x9E3779B1) ^ imul(b | 0, 0x85EBCA77) ^ imul(c | 0, 0xC2B2AE3D) ^ imul(d | 0, 0x27D4EB2F); h ^= h >>> 15; h = imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = imul(h, 0x297A2D39); return (h ^ h >>> 15) >>> 0; };
const U = h => h / 4294967296, mix = (h, k) => hash(h, k, 77);
/** smooth noise -1..1 */
function wave(x, y, k) { const a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), q = (i, j) => U(hash(a + i, b + j, k)) * 2 - 1; const p = q(0, 0), r = q(0, 1); return (p + (q(1, 0) - p) * u) * (1 - v) + (r + (q(1, 1) - r) * u) * v; }
/** names of the numbers of a street type, in the order they are stored */
export const PARAM = ['a', 'b', 'p', 'k', 's', 'q', 'j', 'w1', 'w2', 'd', 'e', 'v', 'o'];
// a: metres between possible cross streets; b: metres between long streets; p: share of cross streets that are there; k: do they go on over the next long street (1), take turns (-1)
// s: share of dead ends among the places for cross streets; q: share of missing pieces of long streets; j: how far junctions stray (part of a, b); w1, w2: metres of slow and of fast bending
// d: district size in metres (0: one plan for the whole cell); e: how far the direction of a district strays (radians); v: share of the empty places that hold a service lane; o: share of districts without streets inside
export class Town {
  /** pattern(cx, cy) -> { t: street type (object with PARAM), th: direction (radians, 0 east, towards north), sc: scale } or null, for the pattern cell cx 0..32767, cy 0..16383 from 180 W, 90 N;
   *  town(lat, lon) -> 0..1: how built-up; roads(bx, by) -> real main roads of the block: [{ cl, p: [x, y, ...] }] in block metres; or main(B, x0, y0, x1, y1), set later: those of a part of it, each with its own number id */
  constructor(pattern, town, roads = () => []) { this.pattern = pattern; this.town = town; this.roads = roads; this.blocks = new Map(); }
  block(bx, by) {
    const k = by * 256 + bx; let B = this.blocks.get(k); if (B) return B; const lat0 = 90 - by * BLOCK, lon0 = bx * BLOCK - 180, cl = Math.cos((lat0 - BLOCK / 2) * PI / 180);
    B = { k, bx, by, lat0, lon0, cl, W: BLOCK * M * cl, H: BLOCK * M, seeds: new Map(), pat: new Map(), patches: new Map(), main: null, w1: new Float64Array(16384).fill(NaN), w2: new Float64Array(16384) }; this.blocks.set(k, B); if (this.blocks.size > 6) this.blocks.delete(this.blocks.keys().next().value); return B;
  }
  static at(lat, lon) { return [Math.floor((lon + 180) / BLOCK) & 255, Math.min(127, Math.max(0, Math.floor((90 - lat) / BLOCK)))]; }
  geo(B, x, y) { return [B.lat0 - y / M, B.lon0 + x / (M * B.cl)]; }
  flat(B, lat, lon) { return [(lon - B.lon0) * M * B.cl, (B.lat0 - lat) * M]; }
  cell(B, x, y) { const a = Math.min(127, Math.max(0, Math.floor(x / B.W * CELLS))), b = Math.min(127, Math.max(0, Math.floor(y / B.H * CELLS))), k = b * 128 + a; let p = B.pat.get(k); if (p === undefined) B.pat.set(k, p = this.pattern(B.bx * 128 + a, B.by * 128 + b)); return p; }
  /** district seeds inside one pattern cell: a net turned to the direction of the cell, so that districts get straight sides along its streets.
   *  Every seed knows its patch; seeds with the same patch grow one unbroken plan */
  seeds(B, a, b) {
    const k = b * 128 + a; let S = B.seeds.get(k); if (S) return S; S = []; B.seeds.set(k, S); const cw = B.W / CELLS, ch = B.H / CELLS, x0 = a * cw, y0 = b * ch, c = this.cell(B, x0 + cw / 2, y0 + ch / 2), t = c && c.t, D = t && t.d > 0 ? t.d * c.sc : SEED, th = c ? c.th : 0, cs = Math.cos(th), sn = -Math.sin(th), key = c ? c.id : -1, jit = c ? .1 + .5 * t.j : .1;
    const mu = (x0 + cw / 2) * cs + (y0 + ch / 2) * sn, mv = -(x0 + cw / 2) * sn + (y0 + ch / 2) * cs, ru = (cw * Math.abs(cs) + ch * Math.abs(sn)) / 2, rv = (cw * Math.abs(sn) + ch * Math.abs(cs)) / 2;
    for (let j = Math.floor((mv - rv) / D) - 1; j <= Math.floor((mv + rv) / D) + 1; j++) for (let i = Math.floor((mu - ru) / D) - 1; i <= Math.floor((mu + ru) / D) + 1; i++) {
      const h = hash(i, j, key, B.k), u = (i + .5 + jit * (U(h) - .5)) * D, v = (j + .5 + jit * (U(mix(h, 1)) - .5)) * D, x = u * cs - v * sn, y = u * sn + v * cs; if (x < x0 || y < y0 || x >= x0 + cw || y >= y0 + ch) continue; const s = { x, y, k: k * 4096 + S.length, q: null, box: null, sides: null }; S.push(s); if (!c) continue;
      const own = t.d > 0, id = own ? key + ':' + i + ':' + j : key + ''; let q = B.patches.get(id); if (!q) { const hh = own ? h : hash(key, 0, 0, B.k), z = th + (own ? t.e * (U(mix(hh, 2)) + U(mix(hh, 3)) - 1) * 2 : 0); q = { id, h: hh, t, c: Math.cos(z), s: -Math.sin(z), a: t.a * c.sc, b: t.b * c.sc, empty: false }; B.patches.set(id, q); }
      if (t.o > 0 && U(mix(h, 6)) < t.o) { const e = 'o' + key + ':' + i + ':' + j; let z = B.patches.get(e); if (!z) B.patches.set(e, z = { ...q, id: e, empty: true }); q = z; } s.q = q;
    }
    return S;
  }
  /** how far around a box the plans have to be known, so that nothing in it depends on the box: pad for streets (two blocks and a bit), wide for the seeds of districts */
  reach(B, box) {
    const cw = B.W / CELLS, ch = B.H / CELLS; let D = SEED, A = 80; for (let y = Math.floor((box[1] - 1500) / ch); y <= Math.floor((box[3] + 1500) / ch); y++) for (let x = Math.floor((box[0] - 1500) / cw); x <= Math.floor((box[2] + 1500) / cw); x++) { if (x < 0 || y < 0 || x > 127 || y > 127) continue; const c = this.cell(B, (x + .5) * cw, (y + .5) * ch); if (!c) continue; D = Math.max(D, c.t.d * c.sc); A = Math.max(A, c.t.a * c.sc, c.t.b * c.sc); }
    return { pad: Math.min(1300, 2 * A + 90), wide: D * 1.05 + 60 };
  }
  /** all seeds that matter for a box, sorted into squares of 250 m */
  gather(B, X0, Y0, X1, Y1, R) {
    const cw = B.W / CELLS, ch = B.H / CELLS, G = 250, L = [], IN = [], x0 = X0 - R, y0 = Y0 - R, w = Math.ceil((X1 - X0 + 2 * R) / G), h = Math.ceil((Y1 - Y0 + 2 * R) / G);
    for (let b = Math.max(0, Math.floor(y0 / ch)); b <= Math.min(127, Math.floor((Y1 + R) / ch)); b++) for (let a = Math.max(0, Math.floor(x0 / cw)); a <= Math.min(127, Math.floor((X1 + R) / cw)); a++) for (const s of this.seeds(B, a, b)) { const i = Math.floor((s.x - x0) / G), j = Math.floor((s.y - y0) / G); if (i < 0 || j < 0 || i >= w || j >= h) continue; L.push(s); IN.push(j * w + i); }
    const n = L.length, at = new Int32Array(w * h + 1), Q = new Array(n), PX = new Float64Array(n), PY = new Float64Array(n); for (let i = 0; i < n; i++) at[IN[i] + 1]++; for (let i = 0; i < w * h; i++) at[i + 1] += at[i]; const to = at.slice(); for (let i = 0; i < n; i++) { const k = to[IN[i]]++, s = L[i]; Q[k] = s; PX[k] = s.x; PY[k] = s.y; }   // seeds of square q: Q[at[q]] up to Q[at[q + 1]]
    const near = (x, y) => { const i = Math.floor((x - x0) / G), j = Math.floor((y - y0) / G), side = Math.min(x - x0 - i * G, x0 + (i + 1) * G - x, y - y0 - j * G, y0 + (j + 1) * G - y); let best = 1e18, r = -1; for (let n = 0; n < 8; n++) { if (n && best <= ((n - 1) * G + side) ** 2) break; for (let v = Math.max(0, j - n), v1 = Math.min(h - 1, j + n); v <= v1; v++) for (let u = i - n, step = v === j - n || v === j + n ? 1 : 2 * n || 1; u <= i + n; u += step) { if (u < 0 || u >= w) continue; for (let q = at[v * w + u], e = at[v * w + u + 1]; q < e; q++) { const X = PX[q] - x, Y = PY[q] - y, d = X * X + Y * Y; if (d < best || d === best && Q[q].k < Q[r].k) { best = d; r = q; } } } } return r < 0 ? null : Q[r]; };
    const around = (x, y, n) => { const i = Math.floor((x - x0) / G), j = Math.floor((y - y0) / G), o = []; for (let v = Math.max(0, j - n); v <= Math.min(h - 1, j + n); v++) for (let u = Math.max(0, i - n); u <= Math.min(w - 1, i + n); u++) o.push(Q.slice(at[v * w + u], at[v * w + u + 1])); return o; };
    return { L, near, around };
  }
  /** the ground nearest to a seed, as a polygon: its box, and those of its sides where the plan changes (each told by the later of its two seeds only). Always the same, so it is kept with the seed */
  field(B, s) {
    if (s.box) return s; const cw = B.W / CELLS, ch = B.H / CELLS; let n = 0;
    const start = () => { AX[0] = AX[3] = s.x - 900; AX[1] = AX[2] = s.x + 900; AY[0] = AY[1] = s.y - 900; AY[2] = AY[3] = s.y + 900; AT[0] = AT[1] = AT[2] = AT[3] = null; n = 4; };   // corner, and the name of the side that starts there
    const cut = (nx, ny, c, tag) => { let m = 0; for (let a = 0; a < n; a++) { const e = a + 1 < n ? a + 1 : 0, px = AX[a], py = AY[a], qx = AX[e], qy = AY[e], d = px * nx + py * ny - c, f = qx * nx + qy * ny - c; if (d <= 0) { CX[m] = px; CY[m] = py; CT[m++] = AT[a]; } if (d < 0 && f > 0 || d > 0 && f < 0) { const t = d / (d - f); CX[m] = px + (qx - px) * t; CY[m] = py + (qy - py) * t; CT[m++] = d < 0 ? tag : AT[a]; } else if (d === 0 && f > 0) CT[m - 1] = tag; } let z = AX; AX = CX; CX = z; z = AY; AY = CY; CY = z; z = AT; AT = CT; CT = z; n = m; };
    start(); for (const r of [500, 1300]) {   // the near seeds are nearly always enough
      const O = [], D = []; for (let b = Math.max(0, Math.floor((s.y - r) / ch)); b <= Math.min(127, Math.floor((s.y + r) / ch)); b++) for (let a = Math.max(0, Math.floor((s.x - r) / cw)); a <= Math.min(127, Math.floor((s.x + r) / cw)); a++) for (const z of this.seeds(B, a, b)) { const x = z.x - s.x, y = z.y - s.y; if (z !== s && Math.abs(x) < r && Math.abs(y) < r) { O.push(z); D.push(x * x + y * y); } }
      let far = 1e9; for (let k = 0; k < O.length; k++) { let m = k; for (let i = k + 1; i < O.length; i++) if (D[i] < D[m] || D[i] === D[m] && O[i].k < O[m].k) m = i; const o = O[m], d2 = D[m]; O[m] = O[k]; D[m] = D[k]; /* the next nearest */ if (d2 > 4 * far) break; cut(o.x - s.x, o.y - s.y, (o.x * o.x + o.y * o.y - s.x * s.x - s.y * s.y) / 2, o); far = 0; for (let i = 0; i < n; i++) far = Math.max(far, (AX[i] - s.x) ** 2 + (AY[i] - s.y) ** 2); } if (r > 500 || far * 4 < r * r) break; start();
    }
    const b = s.box = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) { b[0] = Math.min(b[0], AX[i]); b[1] = Math.min(b[1], AY[i]); b[2] = Math.max(b[2], AX[i]); b[3] = Math.max(b[3], AY[i]); }
    if (s.x < 900 || s.y < 900 || s.x > B.W - 900 || s.y > B.H - 900) { cut(-1, 0, 0, 'W'); cut(0, -1, 0, 'N'); cut(1, 0, B.W, 'E'); cut(0, 1, B.H, 'S'); }
    s.sides = []; for (let a = 0; a < n; a++) { const o = AT[a], e = (a + 1) % n; if (o === null || typeof o === 'object' && (o.q === s.q || o.k < s.k)) continue; if (AX[a] === AX[e] && AY[a] === AY[e]) continue; s.sides.push({ x: AX[a], y: AY[a], X: AX[e], Y: AY[e], q1: s.q, q2: o.q }); } return s;
  }
  /** bending of the whole plan at a point, fading to nothing at the border of the block: into BX, BY */
  bend(B, x, y) {
    const gx = x / B.W * CELLS - .5, gy = y / B.H * CELLS - .5, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j; let w1 = 0, w2 = 0;
    for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) { const a = i + u < 0 ? 0 : i + u > 127 ? 127 : i + u, b = j + v < 0 ? 0 : j + v > 127 ? 127 : j + v, k = b * 128 + a, w = (u ? fx : 1 - fx) * (v ? fy : 1 - fy); let z = B.w1[k]; if (z !== z) { const c = this.cell(B, (a + .5) * B.W / CELLS, (b + .5) * B.H / CELLS); z = B.w1[k] = c ? c.t.w1 : 0; B.w2[k] = c ? c.t.w2 : 0; } w1 += w * z; w2 += w * B.w2[k]; }
    const e = Math.min(1, Math.max(0, Math.min(x, y, B.W - x, B.H - y) / 150)); w1 *= e; w2 *= e; BX = x; BY = y; if (w1 + w2 < .3) return; const k = B.k * 4;
    BX = x + w1 * wave(x / 260, y / 260, k) * 1.6 + w2 * wave(x / 85, y / 85, k + 1) * 1.6; BY = y + w1 * wave(x / 260, y / 260, k + 2) * 1.6 + w2 * wave(x / 85, y / 85, k + 3) * 1.6;
  }
  /** how many junctions of the plan lie in the town within R metres of a point of a block, counted up to `most`: none in a hamlet that is smaller than the blocks of its pattern */
  junctions(bx, by, x, y, R, most = 1e9) {
    const B = this.block(bx, by), box = [x - R, y - R, x + R, y + R], { wide } = this.reach(B, box), { L, near } = this.gather(B, Math.max(0, box[0]), Math.max(0, box[1]), Math.min(B.W, box[2]), Math.min(B.H, box[3]), wide * 2), Q = new Set(); let n = 0; for (const s of L) if (s.q && !s.q.empty && Math.abs(s.x - x) < R + wide && Math.abs(s.y - y) < R + wide) Q.add(s.q);
    for (const q of Q) { const u0 = (x * q.c + y * q.s) / q.a, v0 = (-x * q.s + y * q.c) / q.b, t = q.t; for (let j = Math.floor(v0 - R / q.b); j <= Math.ceil(v0 + R / q.b); j++) for (let i = Math.floor(u0 - R / q.a); i <= Math.ceil(u0 + R / q.a); i++) {
      const r = hash(i, j, q.h, 1), u = (i + (U(r) - .5) * t.j) * q.a, v = (j + (U(mix(r, 1)) - .5) * t.j) * q.b, X = u * q.c - v * q.s, Y = u * q.s + v * q.c; if ((X - x) ** 2 + (Y - y) ** 2 > R * R || X < 0 || Y < 0 || X >= B.W || Y >= B.H || near(X, Y)?.q !== q) continue; const [la, lo] = this.geo(B, X, Y); if (this.town(la, lo) > .1 + .25 * U(mix(r, 2)) && ++n >= most) return n; } }
    return n;
  }
  /** The same plan from far away, point by point and without growing it: far(x, y, o) puts into o the distance to the nearest street that is there (o.d, metres; its sign is the side), the metres along it (o.s), its class (o.cl) and a number for it (o.id); false where no plan is.
   *  Junctions stand in their even places here, and streets that would be shifted or joined are not: true to a few metres */
  sketch(bx, by, box) {
    const B = this.block(bx, by), { wide } = this.reach(B, box), { near, around } = this.gather(B, Math.max(0, box[0] - 60), Math.max(0, box[1] - 60), Math.min(B.W, box[2] + 60), Math.min(B.H, box[3] + 60), wide * 2);
    return (px, py, o) => {
      this.bend(B, px, py); const x = 2 * px - BX, y = 2 * py - BY, n = near(x, y), q = n?.q; o.d = 1e9; if (n) for (const c of around(x, y, 1)) for (const z of c) if (z.q !== q) { const l = Math.sqrt((z.x - n.x) ** 2 + (z.y - n.y) ** 2), d = ((z.x - x) ** 2 + (z.y - y) ** 2 - (n.x - x) ** 2 - (n.y - y) ** 2) / (2 * l); if (d < Math.abs(o.d)) { const f = n.k < z.k ? 1 : -1; o.d = d * f; o.s = ((x - n.x) * (z.y - n.y) - (y - n.y) * (z.x - n.x)) / l * f + 2000; o.cl = 5; o.id = hash(Math.min(n.k, z.k), Math.max(n.k, z.k)); } }
      if (q && !q.empty) { const t = q.t, u = (x * q.c + y * q.s) / q.a, v = (-x * q.s + y * q.c) / q.b, J = Math.round(v), I = Math.round(u), dv = (v - J) * q.b, du = (u - I) * q.a, iu = Math.floor(u), jv = Math.floor(v);
        if (Math.abs(dv) < Math.abs(o.d) && U(hash(iu, J, q.h, 2)) >= t.q) { o.d = dv; o.s = u * q.a; o.cl = 6; o.id = hash(J, 1, q.h); }
        if (Math.abs(du) < Math.abs(o.d)) { const r = hash(I, jv, q.h, 2), G = U(mix(r, 2)); let z = U(mix(r, 1)); if (t.k > 0) { if (G < t.k) z = U(hash(I, jv >> 2, q.h, 3)); } else if (G < -t.k) z = (U(hash(I, jv >> 2, q.h, 3)) + (jv & 3) * .5) % 1; if (z < t.p) { o.d = du; o.s = v * q.b; o.cl = 6; o.id = hash(I, 2, q.h); } } }
      return Math.abs(o.d) < 1e8;
    };
  }
  /** Streets whose middle lies in the box [x0, y0, x1, y1] of block (bx, by): { lines: [{ p: [x, y, ...], cl, a, b }] }. cl 5 = between districts, 6 = street, 8 = service lane; a, b: names of the end junctions.
   *  Main roads come back cut at their new junctions with cl 0..3. all: also what lies around the box (up to 300 m, not all of it final) */
  streets(bx, by, box, all = false) {
    const B = this.block(bx, by), { pad, wide } = this.reach(B, box), X0 = Math.max(0, box[0] - pad), Y0 = Math.max(0, box[1] - pad), X1 = Math.min(B.W, box[2] + pad), Y1 = Math.min(B.H, box[3] + pad), inside = (x, y) => x >= X0 && y >= Y0 && x < X1 && y < Y1;
    const { L: S, near } = this.gather(B, X0, Y0, X1, Y1, wide * 2), patches = new Set(), L = [], N = new Names(); for (const s of S) if (s.q && s.x > X0 - wide && s.y > Y0 - wide && s.x < X1 + wide && s.y < Y1 + wide) patches.add(s.q);
    const urban = (x, y) => this.town(B.lat0 - y / M, B.lon0 + x / (M * B.cl));
    // 1. streets between districts: edges of the seeds' cells where the plan changes
    const borders = [], reach = new Map(), put = (p, cl, a, b, r, u, w) => L.push(line(p, cl, a, b, r, u, w)); // r: name of the long street it is a piece of; u, w: metres along that street at its two ends
    for (const s of S) {
      if (s.x < X0 - wide || s.y < Y0 - wide || s.x > X1 + wide || s.y > Y1 + wide) continue; const { box: b, sides } = this.field(B, s);
      if (s.q) { const e = reach.get(s.q); if (!e) reach.set(s.q, b.slice()); else { e[0] = Math.min(e[0], b[0]); e[1] = Math.min(e[1], b[1]); e[2] = Math.max(e[2], b[2]); e[3] = Math.max(e[3], b[3]); } }
      for (const f of sides) borders.push({ x: f.x, y: f.y, X: f.X, Y: f.Y, q1: f.q1, q2: f.q2, hit: [] });
    }
    // 2. the plan of every patch
    const one = patches.size < 2 && X0 > 0 && Y0 > 0 && X1 < B.W && Y1 < B.H && S.every(s => s.q); const owns = (q, x, y) => { if (one) return true; if (x < 0 || y < 0 || x >= B.W || y >= B.H) return false; return near(x, y)?.q === q; };
    for (const q of patches) {
      if (q.empty) continue; const t = q.t, { a, b, c, s, h } = q, E = reach.get(q), ex0 = Math.max(X0, E[0]), ey0 = Math.max(Y0, E[1]), ex1 = Math.min(X1, E[2]), ey1 = Math.min(Y1, E[3]); if (ex0 >= ex1 || ey0 >= ey1) continue; const cu = (ex0 + ex1) / 2, cv = (ey0 + ey1) / 2, hw = (ex1 - ex0) / 2, hh = (ey1 - ey0) / 2, uc = cu * c + cv * s, vc = -cu * s + cv * c, ru = hw * Math.abs(c) + hh * Math.abs(s), rv = hw * Math.abs(s) + hh * Math.abs(c);
      const i0 = Math.floor((uc - ru) / a) - 1, i1 = Math.floor((uc + ru) / a) + 1, j0 = Math.floor((vc - rv) / b) - 1, j1 = Math.floor((vc + rv) / b) + 1, n = i1 - i0 + 1, m = j1 - j0 + 1; if (n * m > 60000) continue; const nx = new Float64Array(n * m), ny = new Float64Array(n * m), ok = new Uint8Array(n * m), id = new Int32Array(n * m);
      const mine = borders.filter(e => e.q1 === q || e.q2 === q);
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const o = j * n + i, r = hash(i + i0, j + j0, h, 1), u = (i + i0 + (U(r) - .5) * t.j) * a, v = (j + j0 + (U(mix(r, 1)) - .5) * t.j) * b, x = nx[o] = u * c - v * s, y = ny[o] = u * s + v * c; if (inside(x, y) && owns(q, x, y)) ok[o] = urban(x, y) > .1 + .25 * U(mix(r, 2)) ? 1 : 3; }   // 1 town, 3 fields, 0 not of this patch
      const name = o => id[o] ||= N.add(NODE, q.id, o % n + i0, (o / n | 0) + j0), rows = [], cols = [], row = J => rows[J - j0] ||= q.id + 'u' + J, col = I => cols[I - i0] ||= q.id + 'v' + I;
      /** a street from junction o towards junction w, cut at the border of the patch */
      const go = (o, w, r, u, v) => {
        if (ok[o] === 1 && ok[w] === 1) return put([nx[o], ny[o], nx[w], ny[w]], 6, name(o), name(w), r, u, v); if (ok[o] !== 1) { let z = o; o = w; w = z; z = u; u = v; v = z; } if (ok[o] !== 1 || ok[w] === 3) return;
        const x = nx[o], y = ny[o], dx = nx[w] - x, dy = ny[w] - y; let best = 2, e = null, at = 0; for (const f of mine) { const ex = f.X - f.x, ey = f.Y - f.y, D = dx * ey - dy * ex; if (!D) continue; const r = ((f.x - x) * ey - (f.y - y) * ex) / D, z = ((f.x - x) * dy - (f.y - y) * dx) / D; if (r > 0 && r < best && z >= 0 && z <= 1) { best = r; e = f; at = z; } }
        if (!e || best > 1) return; const l = best * Math.hypot(dx, dy); if (l < 14) { e.hit.push([at, name(o), x, y]); return; } const T = N.add(CUT, name(o), name(w)); e.hit.push([at, T, x + dx * best, y + dy * best]); put([x, y, x + dx * best, y + dy * best], 6, name(o), T, r, u, u + (v - u) * best);
      };
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        const o = j * n + i, k = ok[o], h1 = i + 1 < n && (k || ok[o + 1]), v1 = j + 1 < m && (k || ok[o + n]); if (!h1 && !v1) continue; const I = i + i0, J = j + j0, r = hash(I, J, h, 2);
        if (h1 && U(r) >= t.q) go(o, o + 1, row(J), I * a, I * a + a);
        if (v1) {
          let z = U(mix(r, 1)); const G = U(mix(r, 2)); if (t.k > 0) { if (G < t.k) z = U(hash(I, J >> 2, h, 3)); } else if (G < -t.k) z = (U(hash(I, J >> 2, h, 3)) + (J & 3) * .5) % 1;
          if (z < t.p) go(o, o + n, col(I), J * b, J * b + b);
          else { const f = (z - t.p) / Math.max(1e-6, 1 - t.p); if (f < t.s) { const up = f < t.s / 2, A = up ? o + n : o, Z = up ? o : o + n; if (ok[A] === 1 && ok[Z] === 1) { const w = .4 + .35 * U(mix(r, 4)); put([nx[A], ny[A], nx[A] + (nx[Z] - nx[A]) * w, ny[A] + (ny[Z] - ny[A]) * w], 6, name(A), N.add(END, name(o)), col(I), (up ? J + 1 : J) * b, (up ? J + 1 - w : J + w) * b); } }
            else if (f > 1 - t.v && k === 1 && ok[o + n] === 1) { const z = N.add(LANE, name(o)); put([nx[o], ny[o], nx[o] + (nx[o + n] - nx[o]) * .8, ny[o] + (ny[o + n] - ny[o]) * .8], 8, name(o), z, N.of(z), 0, b * .8); } }
        }
      }
    }
    const pair = (a, b) => a < b ? a * 67108864 + b : b * 67108864 + a, linked = new Set(), touches = (x, y, X, Y) => Math.max(x, X) >= X0 && Math.min(x, X) < X1 && Math.max(y, Y) >= Y0 && Math.min(y, Y) < Y1; for (const l of L) linked.add(pair(l.a, l.b));
    for (const e of borders) {
      if (!touches(e.x, e.y, e.X, e.Y) || urban((e.x + e.X) / 2, (e.y + e.Y) / 2) < .2) continue; const ends = [N.point(CORNER, e.x, e.y), N.point(CORNER, e.X, e.Y)], H = [[0, ends[0], e.x, e.y], ...e.hit.sort((p, q) => p[0] - q[0] || (N.of(p[1]) < N.of(q[1]) ? -1 : 1)), [1, ends[1], e.X, e.Y]];
      const long = Math.hypot(e.X - e.x, e.Y - e.y), m = Math.ceil(long / 120), id = N.of(ends[0]) + N.of(ends[1]);
      for (let i = 1; i < H.length; i++) { const p = H[i - 1], q = H[i], k = pair(p[1], q[1]); if (p[1] === q[1] || linked.has(k)) continue; linked.add(k); let o = p; for (let n = Math.floor(p[0] * m) + 1; o !== q; n++) { const z = n / m, w = z < q[0] ? [z, N.add(FIX, id, n), e.x + (e.X - e.x) * z, e.y + (e.Y - e.y) * z] : q; if (touches(o[2], o[3], w[2], w[3])) put([o[2], o[3], w[2], w[3]], 5, o[1], w[1], id, o[0] * long, w[0] * long); o = w; } }
    }
    // 3. bend
    const DX = new Float64Array(N.n + 1).fill(NaN), DY = new Float64Array(N.n + 1), end = (x, y, k) => { if (DX[k] === DX[k]) { BX = DX[k]; BY = DY[k]; } else { this.bend(B, x, y); DX[k] = BX; DY[k] = BY; } };
    for (const l of L) { const p = l.p, X = p[2] - p[0], Y = p[3] - p[1], k = Math.min(12, Math.ceil(Math.hypot(X, Y) / 45)), o = []; end(p[0], p[1], l.a); o.push(BX, BY); for (let i = 1; i < k; i++) { this.bend(B, p[0] + X * i / k, p[1] + Y * i / k); o.push(BX, BY); } end(p[2], p[3], l.b); o.push(BX, BY); const z = o.length; let str = 0; for (let i = 2; i < z - 2; i += 2) { const t = i / (z - 2); str = Math.max(str, Math.abs(o[i] - o[0] - (o[z - 2] - o[0]) * t) + Math.abs(o[i + 1] - o[1] - (o[z - 1] - o[1]) * t)); } l.p = str < .5 && z > 4 ? [o[0], o[1], o[z - 2], o[z - 1]] : o; }
    const lines = [], T = this.join(B, L, X0, Y0, X1, Y1, N); for (const l of T) { if (!all) { const [x, y] = middle(l.p); if (!(x >= box[0] && y >= box[1] && x < box[2] && y < box[3])) continue; } l.a = N.of(l.a); l.b = N.of(l.b); lines.push(l); } return { lines };
  }
  /** joins the grown streets to the real main roads */
  join(B, L, X0, Y0, X1, Y1, N) {
    const R = this.main ? this.main(B, X0, Y0, X1, Y1) : B.main ||= this.roads(B.bx, B.by), G = 60, W = Math.ceil((X1 - X0) / G) + 1, H = Math.ceil((Y1 - Y0) / G) + 1, V = W + 6, grid = new Array(V * (H + 6)), full = new Uint8Array(V * (H + 6)), seg = [];   // the squares of the grid start at -3; full: something lies in it or beside it
    for (let ri = 0; ri < R.length; ri++) { const r = R[ri], p = r.p; if (!r.box) { const b = r.box = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); } } if (r.box[0] > X1 || r.box[1] > Y1 || r.box[2] < X0 || r.box[3] < Y0) continue; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3]; if (Math.max(ax, bx) < X0 || Math.max(ay, by) < Y0 || Math.min(ax, bx) > X1 || Math.min(ay, by) > Y1) continue; const s = { r: r.id ?? ri, i: i / 2, ax, ay, bx, by, cl: r.cl, hit: [], n: seg.length, seen: 0 }; seg.push(s);
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 30) + 1; let last = -1; for (let k = 0; k <= n; k++) { const u = Math.floor((ax + (bx - ax) * k / n - X0) / G), v = Math.floor((ay + (by - ay) * k / n - Y0) / G); if (u < -1 || v < -1 || u > W || v > H) continue; const q = (v + 3) * V + u + 3; if (q === last) continue; last = q; (grid[q] ||= []).push(s); for (let j = -V; j <= V; j += V) full[q + j - 1] = full[q + j] = full[q + j + 1] = 1; } } }
    if (!seg.length) return trim(L, N);
    /** the square of a point, or -1 if no road is in it or beside it */
    const square = (x, y) => { const u = Math.floor((x - X0) / G) + 3, v = Math.floor((y - Y0) / G) + 3; if (u < 1 || v < 1 || u > W + 4 || v > H + 4) return -1; const q = v * V + u; return full[q] ? q : -1; };
    const SN = 24, snap = new Array(N.n + 1), find = (k, x, y) => {
      if (N.kind[k] === FIX) return null; let r = snap[k]; if (r !== undefined) return r; r = null; const c = square(x, y); if (c < 0) return snap[k] = null; let d = SN * SN;
      for (let j = -V; j <= V; j += V) for (let i = -1; i < 2; i++) { const g = grid[c + j + i]; if (g) for (const s of g) { const ex = s.bx - s.ax, ey = s.by - s.ay, t = Math.min(1, Math.max(0, ((x - s.ax) * ex + (y - s.ay) * ey) / (ex * ex + ey * ey || 1))), qx = s.ax + ex * t, qy = s.ay + ey * t, e = (qx - x) ** 2 + (qy - y) ** 2; if (e < d - 1e-6 || r && e < d + 1e-6 && (s.r < r.s.r || s.r === r.s.r && s.i < r.s.i)) { d = e; r = { s, t, x: qx, y: qy }; } } }   /* a shared corner belongs to the first of its two pieces */ if (r && !r.s.cl) r = { gone: true }; if (r && !r.gone) r.s.hit.push([r.t, r.x, r.y, k]); return snap[k] = r; };
    const O = [], meet = new Map(); let turn = 0;
    for (const l of L) {
      const P = l.p, n = P.length, a = find(l.a, P[0], P[1]), b = find(l.b, P[n - 2], P[n - 1]); if (a && b || a?.gone || b?.gone) continue; if (a) { P[0] = a.x; P[1] = a.y; } if (b) { P[n - 2] = b.x; P[n - 1] = b.y; }
      if (!a && !b) { let far = true; for (let i = 0; i + 3 < n && far; i += 2) { const x = P[i], y = P[i + 1], dx = P[i + 2] - x, dy = P[i + 3] - y, len = Math.hypot(dx, dy); if (!len) far = false; for (let k = 0, m = Math.ceil(len / 80); k <= m && far; k++) if (square(x + dx * k / m, y + dy * k / m) >= 0) far = false; } if (far) { O.push(l); continue; } }   // most streets: no main road near
      let cur = [P[0], P[1]], from = l.a, dead = false, all = 0, gone = 0, uf = l.u; for (let i = 0; i + 3 < n; i += 2) all += Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]); const along = d => l.u + (l.w - l.u) * d / (all || 1);
      for (let i = 0; i + 3 < n && !dead; i += 2) { const x = P[i], y = P[i + 1], dx = P[i + 2] - x, dy = P[i + 3] - y, len = Math.hypot(dx, dy); if (!len) continue; const hits = []; turn++;
        for (let k = 0, m = Math.ceil(len / 80); k <= m; k++) { const c = square(x + dx * k / m, y + dy * k / m); if (c < 0) continue; for (let j = -V; j <= V; j += V) for (let e = -1; e < 2; e++) { const g = grid[c + j + e]; if (g) for (const s of g) { if (s.seen === turn || a?.s === s && i === 0 || b?.s === s && i + 4 >= n) continue; s.seen = turn; const ex = s.bx - s.ax, ey = s.by - s.ay, D = dx * ey - dy * ex; if (!D) continue; const t = ((s.ax - x) * ey - (s.ay - y) * ex) / D, z = ((s.ax - x) * dy - (s.ay - y) * dx) / D; if (t > 0 && t < 1 && z >= 0 && z < 1) hits.push([t, s, z]); } } }
        if (hits.length > 1) hits.sort((p, q) => p[0] - q[0] || p[1].r - q[1].r || p[1].i - q[1].i);
        for (const [t, s, z] of hits) { let X = x + dx * t, Y = y + dy * t; if (!s.cl) { if (U(hash(Math.round(X * 8), Math.round(Y * 8), 9)) < .3) continue; const u = t - 25 / len; if (u > 0) cur.push(x + dx * u, y + dy * u); gone += len * Math.max(0, u); dead = true; break; } const r4 = Math.round(z * 1e4), key = s.n * 16384 + r4; let k = meet.get(key); if (!k) meet.set(key, k = N.add(MEET, s.r, s.i, r4)); X = s.ax + (s.bx - s.ax) * r4 / 1e4; Y = s.ay + (s.by - s.ay) * r4 / 1e4; cur.push(X, Y); if (N.kind[from] === FIX || Math.hypot(X - cur[0], Y - cur[1]) > 8 || cur.length > 6) O.push(line(cur, l.cl, from, k, l.r, uf, along(gone + len * t))); s.hit.push([r4 / 1e4, X, Y, k]); cur = [X, Y]; from = k; uf = along(gone + len * t); }
        if (!dead) { cur.push(P[i + 2], P[i + 3]); gone += len; } }
      if (dead) { const z = cur.length; if (z > 2 && Math.hypot(cur[z - 2] - cur[0], cur[z - 1] - cur[1]) > 30) O.push(line(cur, l.cl, from, N.add(STOP, l.a, l.b), l.r, uf, along(gone))); } else if (cur.length > 2) { const z = cur.length; if (z > 4 || Math.hypot(cur[z - 2] - cur[0], cur[z - 1] - cur[1]) > (b || N.kind[from] !== MEET || N.kind[l.b] === FIX ? 0 : 8)) O.push(line(cur, l.cl, from, l.b, l.r, uf, l.w)); }
    }
    const T = trim(O, N); for (const s of seg) { /* long pieces also get fixed joints every 120 m, so that what comes back never depends on the piece asked for */ const m = Math.ceil(Math.hypot(s.bx - s.ax, s.by - s.ay) / 120); for (let k = 1; k < m; k++) s.hit.push([k / m, s.ax + (s.bx - s.ax) * k / m, s.ay + (s.by - s.ay) * k / m, N.add(FIX, s.r + '_' + s.i + '_', k)]); const H = [[0, s.ax, s.ay, N.point(ROAD, s.ax, s.ay)], ...s.hit.sort((p, q) => p[0] - q[0] || (N.of(p[3]) < N.of(q[3]) ? -1 : 1)), [1, s.bx, s.by, N.point(ROAD, s.bx, s.by)]]; for (let i = 1; i < H.length; i++) if (H[i - 1][3] !== H[i][3]) { const l = line([H[i - 1][1], H[i - 1][2], H[i][1], H[i][2]], s.cl, H[i - 1][3], H[i][3]); l.road = s.r; T.push(l); } }
    return T;
  }
}
/** a piece of street. hw and t come later (city.js): half its width, the building type along it if it is not that of the pattern; bb: its box in metres, key: a number from the names of its ends */
const line = (p, cl, a, b, r, u, w) => ({ p, cl, a, b, r, u, w, road: undefined, hw: undefined, t: undefined, id: 0, bb: null, key: 0, fa: 0, fb: 0 });
// Junctions are numbers while a town grows; their names (which decide draws, and from which the numbers of the houses follow) are only written out for what is handed over.
const NODE = 1, CUT = 2, END = 3, LANE = 4, CORNER = 5, FIX = 6, MEET = 7, ROAD = 8, STOP = 9, FREE = new Uint8Array(10); FREE[END] = FREE[LANE] = FREE[MEET] = FREE[STOP] = 1;   // FREE: a street may end there alone
class Names {
  constructor() { this.n = 0; this.kind = [0]; this.x = [0]; this.y = [0]; this.z = [0]; this.text = ['']; this.at = new Map(); }
  add(kind, x, y = 0, z = 0) { this.kind.push(kind); this.x.push(x); this.y.push(y); this.z.push(z); this.text.push(null); return ++this.n; }
  /** a junction known by its place, to the metre */
  point(kind, x, y) { const a = Math.round(x), b = Math.round(y), k = ((a + 4e6) * 8388608 + b + 4e6) * 2 + (kind === ROAD ? 1 : 0); let i = this.at.get(k); if (!i) this.at.set(k, i = this.add(kind, a, b)); return i; }
  of(i) { return this.text[i] ??= this.write(this.kind[i], this.x[i], this.y[i], this.z[i]); }
  write(k, x, y, z) { return k === NODE ? 'n' + x + '_' + y + '_' + z : k === CUT ? 't' + this.of(x) + '>' + this.of(y) : k === END ? 'e' + this.of(x) : k === LANE ? 's' + this.of(x) : k === CORNER ? 'v' + x + '_' + y : k === FIX ? 'f' + x + y : k === MEET ? 'm' + x + '_' + y + '_' + z : k === ROAD ? 'rv' + x + '_' + y : 'e' + this.of(x) + this.of(y); }
}
let AX = new Float64Array(400), AY = new Float64Array(400), AT = new Array(400).fill(null), CX = new Float64Array(400), CY = new Float64Array(400), CT = new Array(400).fill(null), BX = 0, BY = 0;
/** names of the numbers of a building type */
export const HOUSE = ['w', 'd', 's', 'g', 't', 'u', 'r', 'z', 'y'];
// w: length along the street, m; d: depth, m; s: from the middle of the street to the front, m; g: gap to the next house, m; t: share built wall to wall; u: share of plots with a house
// r: rows of houses behind the first; z: spread of the sizes (of the logarithm); y: how far the direction strays, radians
const text = (s, h = 7) => { for (let i = 0; i < s.length; i++) h = imul(h ^ s.charCodeAt(i), 0x01000193); return h; };
// The houses that are being planned, kept from call to call. HA, HB: eight numbers of each side by side, so that looking at a neighbour is one step in memory: x, y, cosine and sine of its direction, length, depth, half
// the diagonal, rank (its row and then its random number: the lower has the ground). HA as they are found along the streets, HB in the order of the squares they stand in. The rest: direction, number, piece of street, row, side, square
let NH = 0, HA, HB, PA, PH, PL, PROW, PSIDE, PZ, AT_, OF_, FATE, WHEN, TRIED, REAL, F0, F1, SMALL, HAS, FOES = new Int32Array(1 << 14), START = new Int32Array(1 << 14), SEGS = new Float64Array(1 << 13), SQ_ = new Int32Array(1 << 12), SI = new Int32Array(1 << 12), SO = new Int32Array(1 << 12), SR = new Int32Array(1 << 12);
const longer = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };
const roomy = n => { if (NH >= n) return; const m = Math.max(n, NH * 2, 8192), G = (o, T, k = 1) => { const a = new T(m * k); if (o) a.set(o); return a; }; HA = G(HA, Float64Array, 8); PA = G(PA, Float64Array); PH = G(PH, Uint32Array); PL = G(PL, Int32Array); PROW = G(PROW, Uint8Array); PSIDE = G(PSIDE, Int8Array); PZ = G(PZ, Int32Array);
  HB = new Float64Array(m * 8); SMALL = new Float64Array(m * 4); AT_ = new Int32Array(m); OF_ = new Int32Array(m); F0 = new Int32Array(m); F1 = new Int32Array(m); FATE = new Uint8Array(m); WHEN = new Uint8Array(m); TRIED = new Uint8Array(m); REAL = new Uint8Array(m); HAS = new Uint8Array(m); NH = m; };
/** sizes that a plot without room for its house is tried at: shares of its width and depth */
const TRY = [[1, .7], [.7, 1], [.7, .7], [.5, .8], [.45, .5]];
/** what plots() needs of a line and what never changes about it */
export function known(l) { const p = l.p, b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 2) { const x = p[i], y = p[i + 1]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y; } l.key = l.a < l.b ? text(l.b, text(l.a)) : text(l.a, text(l.b)); l.fa = l.a[0] === 'f' ? 1 : 0; l.fb = l.b[0] === 'f' ? 1 : 0; l.bb = b; return l; }
/** Building plots along the streets of a box: [{ x, y, a (direction of the front, radians, y south), w, d, h (random number), row, cl (class of its street), side (1: its street lies to the left of that direction, seen with y south), sb (metres from the middle of the street to the front row), t (building type) }]; style(cx, cy) -> building type of a pattern cell, with sc = 1 or its own scale */
export function plots(town, style, bx, by, box, lines) {
  const B = town.block(bx, by), cache = new Map(), cw = B.W / CELLS, ch = B.H / CELLS, at = (x, y) => { const a = Math.min(127, Math.max(0, Math.floor(x / cw))), b = Math.min(127, Math.max(0, Math.floor(y / ch))), k = b * 128 + a; let c = cache.get(k); if (c === undefined) cache.set(k, c = style(B.bx * 128 + a, B.by * 128 + b)); return c; };
  // how far a house can feel others: three houses in a row
  let big = 0, fills = 0; for (let y = box[1] - 400; y < box[3] + 400 + ch; y += ch) for (let x = box[0] - 400; x < box[2] + 400 + cw; x += cw) { const t = at(Math.min(x, box[2] + 400), Math.min(y, box[3] + 400)); if (t) { if (t.fill > fills) fills = t.fill; const e = Math.exp(t.z * 3); big = Math.max(big, Math.hypot(Math.min(90, Math.max(2.5, t.w * e)), Math.min(60, Math.max(2.5, t.d * (.4 + .6 * e) * (1 + t.z * .25))))); } }
  const more = fills ? 1.65 * big : 0 /* a plot that is built smaller must know who stands around it, and around those that want the same gap */, pad = Math.min(250, 3 * big + more + 5), all = lines || town.streets(bx, by, [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad], true).lines, X0 = box[0] - pad, Y0 = box[1] - pad, X1 = box[2] + pad, Y1 = box[3] + pad, G = 32, gw = Math.ceil((X1 - X0) / G) + 1, gh = Math.ceil((Y1 - Y0) / G) + 1, L = [], TY = [], g = 16, gW = Math.ceil((X1 - X0) / g) + 1, gH = Math.ceil((Y1 - Y0) / g) + 1, gZ = gW * gH, MOST = SIZES.map(() => 0);
  for (const l of all) { const b = l.bb || known(l).bb; if (!(b[2] < X0 - 90 || b[3] < Y0 - 90 || b[0] > X1 + 90 || b[1] > Y1 + 90)) L.push(l); }
  // pieces of street in squares of 32 m: SEGS holds eight numbers of each (start, step, its length squared, half its width squared, its line), SR[SO[q]] up to SR[SO[q + 1]] are those of square q
  let ns = 0, ne = 0, broad = 0; for (let li = 0; li < L.length; li++) { const p = L[li].p, hw = L[li].hw, ow = hw ? (hw + .5) ** 2 : 0; for (let i = 0; i + 3 < p.length; i += 2) { const x = p[i], y = p[i + 1], dx = p[i + 2] - x, dy = p[i + 3] - y; if (Math.max(x, x + dx) < X0 - 60 || Math.min(x, x + dx) > X1 + 60 || Math.max(y, y + dy) < Y0 - 60 || Math.min(y, y + dy) > Y1 + 60) continue; const id = ns++, o = id * 8; if (SEGS.length < o + 8) SEGS = longer(SEGS, o + 8); SEGS[o] = x; SEGS[o + 1] = y; SEGS[o + 2] = dx; SEGS[o + 3] = dy; SEGS[o + 4] = dx * dx + dy * dy || 1; SEGS[o + 5] = ow; SEGS[o + 6] = li; if (ow > broad) broad = ow;
    const n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 16) || 1; let last = -1; for (let k = 0; k <= n; k++) { const u = Math.floor((x + dx * k / n - X0) / G), v = Math.floor((y + dy * k / n - Y0) / G); if (u < 0 || v < 0 || u >= gw || v >= gh) continue; const q = v * gw + u; if (q !== last) { last = q; if (SQ_.length <= ne) { SQ_ = longer(SQ_, ne + 1); SI = longer(SI, ne + 1); } SQ_[ne] = q; SI[ne++] = id; } } } }
  if (SO.length < gw * gh + 1) SO = new Int32Array(gw * gh + 1); if (SR.length < ne) SR = new Int32Array(ne * 2); sorted(SO, gw * gh, SQ_, ne, (e, at) => { SR[at] = SI[e]; }); broad = Math.sqrt(broad);
  const free = (cx, cy, li, rad, sb) => { const S = SEGS, far = rad + sb * .85, r = far + 8 /* a street is noted in its squares every 16 m at most */, other = (rad + sb * .7) ** 2, own = far * far, u0 = Math.max(0, Math.floor((cx - r - X0) / G)), u1 = Math.min(gw - 1, Math.floor((cx + r - X0) / G)), v1 = Math.min(gh - 1, Math.floor((cy + r - Y0) / G)); if (u1 < u0) return true;
    for (let v = Math.max(0, Math.floor((cy - r - Y0) / G)); v <= v1; v++) for (let q = SO[v * gw + u0], e = SO[v * gw + u1 + 1]; q < e; q++) { const o = SR[q] * 8, dx = S[o + 2], dy = S[o + 3], X = cx - S[o], Y = cy - S[o + 1]; let k = (X * dx + Y * dy) / S[o + 4]; k = k < 0 ? 0 : k > 1 ? 1 : k; const ex = dx * k - X, ey = dy * k - Y; if (ex * ex + ey * ey < (S[o + 6] === li ? own : other)) return false; } return true; };
  let nh = 0; const SB = new Float64Array(L.length); for (let li = 0; li < L.length; li++) {
    const l = L[li], p = l.p; TY.push(null); if (l.cl === 0) continue;
    const [mx, my] = middle(p), t = l.t || at(mx, my); if (!t) continue; TY[li] = t; const id = l.key, D = [0]; for (let i = 2; i < p.length; i += 2) D.push(D[D.length - 1] + Math.sqrt((p[i] - p[i - 2]) ** 2 + (p[i + 1] - p[i - 1]) ** 2)); const len = D[D.length - 1], sb = SB[li] = t.s + (l.cl < 4 ? 4 : 0);
    for (let side = -1; side < 2; side += 2) for (let row = 0; row < Math.min(5, Math.ceil(t.r) + 1); row++) {
      if (row && U(hash(id, side, row, 3)) > t.r - row + 1) continue; let s = (l.fa ? 0 : t.s * .7) + U(hash(id, side, row, 4)) * Math.min(t.w, 60) * .5, i = 0, n = 0, seg = -1, head = 0; const end = l.fb ? len : len - t.s * .7;
      while (s < end && n < 400) {
        const h = hash(id, side * 7 + row, n++, 5), e = Math.exp(t.z * (U(h) + U(mix(h, 1)) + U(mix(h, 2)) - 1.5) * 2), w = Math.min(90, Math.max(2.5, t.w * e)), m = s + w / 2; s += w + (U(mix(h, 4)) < t.t ? 0 : t.g * (.4 + 1.2 * U(mix(h, 5)))); if (m + w * .3 > len) break; if (U(mix(h, 6)) >= t.u) continue;
        const d = Math.min(60, Math.max(2.5, t.d * (.4 + .6 * e) * (1 + t.z * .5 * (U(mix(h, 3)) - .5)))); while (i < D.length - 2 && D[i + 1] < m) i++; const f = (m - D[i]) / (D[i + 1] - D[i] || 1), ex = p[i * 2 + 2] - p[i * 2], ey = p[i * 2 + 3] - p[i * 2 + 1], el = Math.sqrt(ex * ex + ey * ey) || 1, off = (sb + d / 2 + row * (t.d + Math.max(1.5, t.g))) * side, cx = p[i * 2] + ex * f - ey / el * off, cy = p[i * 2 + 1] + ey * f + ex / el * off; if (cx < X0 || cy < Y0 || cx >= X1 || cy >= Y1) continue;
        const q = nh++, o = q * 8; roomy(nh); if (i !== seg) { seg = i; head = Math.atan2(ey, ex); } const a = head + t.y * (U(mix(h, 7)) - .5) * 2, r = Math.sqrt(w * w + d * d) / 2; let c = 0; while (r > SIZES[c]) c++; if (r > MOST[c]) MOST[c] = r; PZ[q] = c * gZ + Math.floor((cy - Y0) / g) * gW + Math.floor((cx - X0) / g); HA[o] = cx; HA[o + 1] = cy; HA[o + 2] = Math.cos(a); HA[o + 3] = Math.sin(a); HA[o + 4] = w; HA[o + 5] = d; HA[o + 6] = r; HA[o + 7] = row * 4294967296 + h; PA[q] = a; PH[q] = h; PL[q] = li; PROW[q] = row; PSIDE[q] = side;
      }
    }
  }
  if (!nh) return [];
  if (START.length < gZ * 4 + 1) START = new Int32Array(gZ * 4 + 1); sorted(START, gZ * 4, PZ, nh, (q, at) => { AT_[q] = at; OF_[at] = q; const a = q * 8, b = at * 8; for (let k = 0; k < 8; k++) HB[b + k] = HA[a + k]; });
  // where two want the same ground, the front row wins, then the lower random number; three rounds, so the outcome never depends on the piece asked for
  const H = HB, line = PL, of = OF_, fate = FATE, when = WHEN, tried = TRIED, stands = REAL, from = F0, to = F1; /* a list of the function itself is read faster */ fate.fill(0, 0, nh); tried.fill(0, 0, nh); stands.fill(0, 0, nh); let nf = 0;
  const real = p => { if (!stands[p]) { const o = p * 8, li = line[of[p]]; stands[p] = free(H[o], H[o + 1], li, Math.min(H[o + 4], H[o + 5]) / 2, SB[li]) ? 1 : 2; } return stands[p] === 1; };
  const rivals = p => {   // those of p: FOES[from[p]] up to FOES[to[p]]
    const P = p * 8, xp = H[P], yp = H[P + 1], cp = H[P + 2], np = H[P + 3], w2 = H[P + 4], d2 = H[P + 5], rp = H[P + 6], kp = H[P + 7]; from[p] = nf; for (let k = 0; k < 4; k++) { if (!MOST[k]) continue; const rr = rp + MOST[k], u0 = Math.max(0, Math.floor((xp - rr - X0) / g)), u1 = Math.min(gW - 1, Math.floor((xp + rr - X0) / g)), v1 = Math.min(gH - 1, Math.floor((yp + rr - Y0) / g));
      for (let v = Math.max(0, Math.floor((yp - rr - Y0) / g)); v <= v1; v++) { const z = k * gZ + v * gW; for (let q = START[z + u0], e = START[z + u1 + 1], o = q * 8; q < e; q++, o += 8) {
        const kq = H[o + 7]; if (kq > kp) continue; const X = H[o] - xp, Y = H[o + 1] - yp, R = rp + H[o + 6]; if (X * X + Y * Y >= R * R || q === p) continue; if (kq === kp && !(H[o] !== xp ? H[o] < xp : L[line[of[q]]].cl < L[line[of[p]]].cl)) continue;
        const cq = H[o + 2], nq = H[o + 3], wq = H[o + 4], dq = H[o + 5], a = Math.abs(cp * cq + np * nq), z = Math.abs(cp * nq - np * cq); if (Math.abs(X * cp + Y * np) > (w2 + wq * a + dq * z) / 2 - .3 || Math.abs(Y * cp - X * np) > (d2 + wq * z + dq * a) / 2 - .3 || Math.abs(X * cq + Y * nq) > (wq + w2 * a + d2 * z) / 2 - .3 || Math.abs(Y * cq - X * nq) > (dq + w2 * z + d2 * a) / 2 - .3 || !real(q)) continue; if (nf === FOES.length) FOES = longer(FOES, nf + 1); FOES[nf++] = q; } } }
    to[p] = nf; };
  /** what has become of p after `round` rounds: 1 it stands, 2 it is gone, 0 not settled. Worked out when somebody asks, so houses that matter to nobody cost nothing */
  const after = (p, round) => {
    if (fate[p]) return when[p] <= round ? fate[p] : 0;
    for (let k = tried[p]; k <= round; k++) { let f = 0; if (!k) { rivals(p); if (from[p] === to[p]) f = 1; } else { let dead = true; for (let i = from[p], e = to[p]; i < e; i++) { const s = after(FOES[i], k - 1); if (s === 1) { f = 2; break; } if (!s) dead = false; } if (!f && dead) f = 1; } tried[p] = k + 1; if (f) { fate[p] = f; when[p] = k; return f; } } return 0; };
  const built = p => real(p) && after(p, 3) === 1;
  // where the widths of the streets are given (hw of a line), a house whose corner would stand on one gets smaller, or is left out
  const NEAR = [], over = (x, y) => { const S = SEGS; for (let i = 0; i < NEAR.length; i++) { const o = NEAR[i], dx = S[o + 2], dy = S[o + 3], X = x - S[o], Y = y - S[o + 1]; let k = (X * dx + Y * dy) / S[o + 4]; k = k < 0 ? 0 : k > 1 ? 1 : k; if ((dx * k - X) ** 2 + (dy * k - Y) ** 2 < S[o + 5]) return true; } return false; };
  const beside = (x, y, r) => { const S = SEGS; NEAR.length = 0; const e = r + broad + 9, u0 = Math.max(0, Math.floor((x - e - X0) / G)), u1 = Math.min(gw - 1, Math.floor((x + e - X0) / G)), v1 = Math.min(gh - 1, Math.floor((y + e - Y0) / G)), lim = (r + broad + .1) ** 2; if (u1 >= u0) for (let v = Math.max(0, Math.floor((y - e - Y0) / G)); v <= v1; v++) for (let q = SO[v * gw + u0], z = SO[v * gw + u1 + 1]; q < z; q++) { const o = SR[q] * 8; if (!S[o + 5]) continue; const dx = S[o + 2], dy = S[o + 3], X = x - S[o], Y = y - S[o + 1]; let k = (X * dx + Y * dy) / S[o + 4]; k = k < 0 ? 0 : k > 1 ? 1 : k; if ((dx * k - X) ** 2 + (dy * k - Y) ** 2 < lim) NEAR.push(o); } return NEAR.length > 0; };   // the streets that a house could touch at all
  /** does a house on x, y of this direction and size stand on a street? Only after beside() */
  const onStreet = (x, y, c, n, w, d) => { const w2 = w / 2, d2 = d / 2; for (let k = 0; k < 8; k++) { const a = RIM[k] * w2, b = RIM[(k + 6) & 7] * d2; if (over(x + a * c - b * n, y + a * n + b * c)) return true; } return false; };
  /** does a neighbour stand within a metre of a house on x, y? self: its own place in the list. Known from the finished houses alone, so it is the same from every piece */
  const leans = (x, y, c, n, w, d, self) => { w += 2; d += 2; const rr = Math.hypot(w, d) / 2; for (let k = 0; k < 4; k++) { if (!MOST[k]) continue; const R = rr + MOST[k], u0 = Math.max(0, Math.floor((x - R - X0) / g)), u1 = Math.min(gW - 1, Math.floor((x + R - X0) / g)), v1 = Math.min(gH - 1, Math.floor((y + R - Y0) / g)); for (let v = Math.max(0, Math.floor((y - R - Y0) / g)); v <= v1; v++) { const z = k * gZ + v * gW; for (let q = START[z + u0], e = START[z + u1 + 1], o = q * 8; q < e; q++, o += 8) {
    if (q === self) continue; const X = H[o] - x, Y = H[o + 1] - y, r = rr + H[o + 6]; if (X * X + Y * Y >= r * r) continue; const cq = H[o + 2], nq = H[o + 3], wq = H[o + 4], dq = H[o + 5], a = Math.abs(c * cq + n * nq), s = Math.abs(c * nq - n * cq); if (Math.abs(X * c + Y * n) < (w + wq * a + dq * s) / 2 && Math.abs(Y * c - X * n) < (d + wq * s + dq * a) / 2 && Math.abs(X * cq + Y * nq) < (wq + w * a + d * s) / 2 && Math.abs(Y * cq - X * nq) < (dq + w * s + d * a) / 2 && built(q)) return true; } } } return false; };
  const out = [], inside = o => HA[o] >= box[0] && HA[o + 1] >= box[1] && HA[o] < box[2] && HA[o + 1] < box[3], put = (i, x, y, w, d) => { const li = PL[i]; out.push({ x, y, a: PA[i], w, d, h: PH[i], row: PROW[i], cl: L[li].cl, side: PSIDE[i], sb: SB[li], t: TY[li], on: leans(x, y, HA[i * 8 + 2], HA[i * 8 + 3], w, d, AT_[i]) }); };
  for (let i = 0; i < nh; i++) { const o = i * 8; if (!inside(o) || !built(AT_[i])) continue; const x = HA[o], y = HA[o + 1], w = HA[o + 4], d = HA[o + 5]; let m = 1; if (broad && beside(x, y, HA[o + 6])) for (; m > .45; m -= .18) if (!onStreet(x, y, HA[o + 2], HA[o + 3], w * m, d * m)) break; if (m > .45) put(i, x, y, m < 1 ? w * m : w, m < 1 ? d * m : d); }
  if (fills) fill(); return out;
  /** Where houses stand wall to wall no gap stays open: a plot that a corner or a neighbour takes a part of is built smaller. Its size follows from the finished houses alone, and of two such plots the
   *  front row and then the lower number has the ground, whether or not it is built: so the outcome never depends on the piece asked for */
  function fill() {
    const Z = SMALL, has = HAS; has.fill(0, 0, nh);   // has: 0 not asked yet, 1 a smaller house fits (x, y, w, d in Z), 2 none
    const wants = p => { const i = of[p], f = TY[line[i]].fill; return !!f && U(mix(PH[i], 9)) < f && !built(p); };
    /** does a house on x, y meet one of eight numbers from o on? Both keep `.3` m */
    const meet = (x, y, c, n, w, d, o) => { const X = H[o] - x, Y = H[o + 1] - y, cq = H[o + 2], nq = H[o + 3], wq = H[o + 4], dq = H[o + 5], a = Math.abs(c * cq + n * nq), z = Math.abs(c * nq - n * cq); return Math.abs(X * c + Y * n) < (w + wq * a + dq * z) / 2 - .3 && Math.abs(Y * c - X * n) < (d + wq * z + dq * a) / 2 - .3 && Math.abs(X * cq + Y * nq) < (wq + w * a + d * z) / 2 - .3 && Math.abs(Y * cq - X * nq) < (dq + w * z + d * a) / 2 - .3; };
    const meetSmall = (x, y, c, n, w, d, q) => { const s = q * 4, o = q * 8, X = Z[s] - x, Y = Z[s + 1] - y, cq = H[o + 2], nq = H[o + 3], wq = Z[s + 2], dq = Z[s + 3], a = Math.abs(c * cq + n * nq), z = Math.abs(c * nq - n * cq); return Math.abs(X * c + Y * n) < (w + wq * a + dq * z) / 2 - .3 && Math.abs(Y * c - X * n) < (d + wq * z + dq * a) / 2 - .3 && Math.abs(X * cq + Y * nq) < (wq + w * a + d * z) / 2 - .3 && Math.abs(Y * cq - X * nq) < (dq + w * z + d * a) / 2 - .3; };
    /** is the ground of a smaller house taken: by one that stands (p < 0), or by a plot that is smaller too and comes before p? A smaller house lies inside its plot, so plots that do not meet need no closer look */
    const taken = (x, y, c, n, w, d, p) => { const rr = Math.hypot(w, d) / 2, kp = p < 0 ? 0 : H[p * 8 + 7], xp = p < 0 ? 0 : H[p * 8]; for (let k = 0; k < 4; k++) { if (!MOST[k]) continue; const R = rr + MOST[k], u0 = Math.max(0, Math.floor((x - R - X0) / g)), u1 = Math.min(gW - 1, Math.floor((x + R - X0) / g)), v1 = Math.min(gH - 1, Math.floor((y + R - Y0) / g)); for (let v = Math.max(0, Math.floor((y - R - Y0) / g)); v <= v1; v++) { const z = k * gZ + v * gW; for (let q = START[z + u0], e = START[z + u1 + 1], o = q * 8; q < e; q++, o += 8) {
      const X = H[o] - x, Y = H[o + 1] - y, r = rr + H[o + 6]; if (X * X + Y * Y >= r * r) continue; if (p < 0) { if (meet(x, y, c, n, w, d, o) && built(q)) return true; continue; } const kq = H[o + 7]; if (q === p || !(kq < kp || kq === kp && H[o] < xp) || !meet(x, y, c, n, w, d, o) || !wants(q)) continue; if (small(q) && meetSmall(x, y, c, n, w, d, q)) return true; } } } return false; };
    const small = p => { if (has[p]) return has[p] === 1; has[p] = 2; const i = of[p], li = line[i], s = PSIDE[i], o = p * 8, c = H[o + 2], n = H[o + 3], w = H[o + 4], d = H[o + 5];
      for (const [mw, md] of TRY) { const W = w * mw, D = d * md; if (W < 4.5 || D < 5) break; const b = (d - D) / 2 * s, x = H[o] + n * b, y = H[o + 1] - c * b; if (!free(x, y, li, Math.min(W, D) / 2, SB[li]) || taken(x, y, c, n, W, D, -1) || broad && beside(x, y, Math.hypot(W, D) / 2) && onStreet(x, y, c, n, W, D)) continue; const e = p * 4; Z[e] = x; Z[e + 1] = y; Z[e + 2] = W; Z[e + 3] = D; has[p] = 1; return true; } return false; };
    for (let i = 0; i < nh; i++) { if (!inside(i * 8)) continue; const p = AT_[i]; if (!wants(p) || !small(p)) continue; const e = p * 4, o = p * 8, x = Z[e], y = Z[e + 1], w = Z[e + 2], d = Z[e + 3]; if (!taken(x, y, H[o + 2], H[o + 3], w, d, p)) put(i, x, y, w, d); }
  }
}
/** things in the order of their squares: put(i, place) for each of n things, square[i] being its square of m; start[q] up to start[q + 1] are the places of square q */
function sorted(start, m, square, n, put) { start.fill(0, 0, m + 1); for (let i = 0; i < n; i++) start[square[i]]++; let t = 0; for (let q = 0; q < m; q++) { t += start[q]; start[q] = t; } start[m] = t; for (let i = n - 1; i >= 0; i--) put(i, --start[square[i]]); }
const SIZES = [9, 14, 22, 1e9];   // houses are looked up by their size: a small one only feels others close by
const RIM = [-1, 0, 1, 1, 1, 0, -1, -1];   // the corners of a house and the middles of its sides, one after another; the same two steps later across
/** takes away loose ends that nobody planned: two rounds, so the result does not depend on the piece asked for */
function trim(L, N) { for (let r = 0; r < 2; r++) { const n = new Int32Array(N.n + 1), loose = k => n[k] === 1 && !FREE[N.kind[k]]; for (const l of L) { n[l.a]++; n[l.b]++; } L = L.filter(l => !(loose(l.a) || loose(l.b))); } return L; }
export function middle(p) { const n = p.length >> 1, k = (n >> 1) * 2; return n & 1 ? [p[k], p[k + 1]] : [(p[k] + p[k - 2]) / 2, (p[k + 1] + p[k - 1]) / 2]; }
