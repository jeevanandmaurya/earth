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
    B = { k, bx, by, lat0, lon0, cl, W: BLOCK * M * cl, H: BLOCK * M, seeds: new Map(), pat: new Map(), patches: new Map(), main: null }; this.blocks.set(k, B); if (this.blocks.size > 6) this.blocks.delete(this.blocks.keys().next().value); return B;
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
      const h = hash(i, j, key, B.k), u = (i + .5 + jit * (U(h) - .5)) * D, v = (j + .5 + jit * (U(mix(h, 1)) - .5)) * D, x = u * cs - v * sn, y = u * sn + v * cs; if (x < x0 || y < y0 || x >= x0 + cw || y >= y0 + ch) continue; const s = { x, y, k: k * 4096 + S.length, q: null }; S.push(s); if (!c) continue;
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
    const cw = B.W / CELLS, ch = B.H / CELLS, G = 250, L = [], x0 = X0 - R, y0 = Y0 - R, w = Math.ceil((X1 - X0 + 2 * R) / G), h = Math.ceil((Y1 - Y0 + 2 * R) / G), Q = Array.from({ length: w * h }, () => []);
    for (let b = Math.max(0, Math.floor(y0 / ch)); b <= Math.min(127, Math.floor((Y1 + R) / ch)); b++) for (let a = Math.max(0, Math.floor(x0 / cw)); a <= Math.min(127, Math.floor((X1 + R) / cw)); a++) for (const s of this.seeds(B, a, b)) { const i = Math.floor((s.x - x0) / G), j = Math.floor((s.y - y0) / G); if (i < 0 || j < 0 || i >= w || j >= h) continue; L.push(s); Q[j * w + i].push(s); }
    const near = (x, y) => { const i = Math.floor((x - x0) / G), j = Math.floor((y - y0) / G); let best = 1e18, r = null; for (let n = 0; n < 8; n++) { if (n && best <= ((n - 1) * G + Math.min(x - x0 - i * G, x0 + (i + 1) * G - x, y - y0 - j * G, y0 + (j + 1) * G - y)) ** 2) break; for (let v = Math.max(0, j - n); v <= Math.min(h - 1, j + n); v++) for (let u = i - n; u <= i + n; u += v === j - n || v === j + n ? 1 : 2 * n || 1) { if (u < 0 || u >= w) continue; for (const s of Q[v * w + u]) { const d = (s.x - x) ** 2 + (s.y - y) ** 2; if (d < best || d === best && s.k < r.k) { best = d; r = s; } } } } return r; };
    const around = (x, y, n) => { const i = Math.floor((x - x0) / G), j = Math.floor((y - y0) / G), o = []; for (let v = Math.max(0, j - n); v <= Math.min(h - 1, j + n); v++) for (let u = Math.max(0, i - n); u <= Math.min(w - 1, i + n); u++) o.push(Q[v * w + u]); return o; };
    return { L, near, around };
  }
  /** bending of the whole plan at a point, fading to nothing at the border of the block */
  bend(B, x, y) {
    const gx = x / B.W * CELLS - .5, gy = y / B.H * CELLS - .5, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, cw = B.W / CELLS, ch = B.H / CELLS; let w1 = 0, w2 = 0;
    for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) { const c = this.cell(B, (i + u + .5) * cw, (j + v + .5) * ch), w = (u ? fx : 1 - fx) * (v ? fy : 1 - fy); if (c) { w1 += w * c.t.w1; w2 += w * c.t.w2; } }
    const e = Math.min(1, Math.max(0, Math.min(x, y, B.W - x, B.H - y) / 150)); w1 *= e; w2 *= e; if (w1 + w2 < .3) return [x, y]; const k = B.k * 4;
    return [x + w1 * wave(x / 260, y / 260, k) * 1.6 + w2 * wave(x / 85, y / 85, k + 1) * 1.6, y + w1 * wave(x / 260, y / 260, k + 2) * 1.6 + w2 * wave(x / 85, y / 85, k + 3) * 1.6];
  }
  /** how many junctions of the plan lie in the town within R metres of a point of a block: none in a hamlet that is smaller than the blocks of its pattern */
  junctions(bx, by, x, y, R) {
    const B = this.block(bx, by), box = [x - R, y - R, x + R, y + R], { wide } = this.reach(B, box), { L, near } = this.gather(B, Math.max(0, box[0]), Math.max(0, box[1]), Math.min(B.W, box[2]), Math.min(B.H, box[3]), wide * 2), Q = new Set(); let n = 0; for (const s of L) if (s.q && !s.q.empty && Math.abs(s.x - x) < R + wide && Math.abs(s.y - y) < R + wide) Q.add(s.q);
    for (const q of Q) { const u0 = (x * q.c + y * q.s) / q.a, v0 = (-x * q.s + y * q.c) / q.b, t = q.t; for (let j = Math.floor(v0 - R / q.b); j <= Math.ceil(v0 + R / q.b); j++) for (let i = Math.floor(u0 - R / q.a); i <= Math.ceil(u0 + R / q.a); i++) {
      const r = hash(i, j, q.h, 1), u = (i + (U(r) - .5) * t.j) * q.a, v = (j + (U(mix(r, 1)) - .5) * t.j) * q.b, X = u * q.c - v * q.s, Y = u * q.s + v * q.c; if ((X - x) ** 2 + (Y - y) ** 2 > R * R || X < 0 || Y < 0 || X >= B.W || Y >= B.H || near(X, Y)?.q !== q) continue; const [la, lo] = this.geo(B, X, Y); if (this.town(la, lo) > .1 + .25 * U(mix(r, 2))) n++; } }
    return n;
  }
  /** The same plan from far away, point by point and without growing it: far(x, y, o) puts into o the distance to the nearest street that is there (o.d, metres; its sign is the side), the metres along it (o.s), its class (o.cl) and a number for it (o.id); false where no plan is.
   *  Junctions stand in their even places here, and streets that would be shifted or joined are not: true to a few metres */
  sketch(bx, by, box) {
    const B = this.block(bx, by), { wide } = this.reach(B, box), { near, around } = this.gather(B, Math.max(0, box[0] - 60), Math.max(0, box[1] - 60), Math.min(B.W, box[2] + 60), Math.min(B.H, box[3] + 60), wide * 2);
    return (px, py, o) => {
      const w = this.bend(B, px, py), x = 2 * px - w[0], y = 2 * py - w[1], n = near(x, y), q = n?.q; o.d = 1e9; if (n) for (const c of around(x, y, 1)) for (const z of c) if (z.q !== q) { const l = Math.sqrt((z.x - n.x) ** 2 + (z.y - n.y) ** 2), d = ((z.x - x) ** 2 + (z.y - y) ** 2 - (n.x - x) ** 2 - (n.y - y) ** 2) / (2 * l); if (d < Math.abs(o.d)) { const f = n.k < z.k ? 1 : -1; o.d = d * f; o.s = ((x - n.x) * (z.y - n.y) - (y - n.y) * (z.x - n.x)) / l * f + 2000; o.cl = 5; o.id = hash(Math.min(n.k, z.k), Math.max(n.k, z.k)); } }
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
    const { L: S, near, around } = this.gather(B, X0, Y0, X1, Y1, wide * 2), patches = new Set(), L = []; for (const s of S) if (s.q && s.x > X0 - wide && s.y > Y0 - wide && s.x < X1 + wide && s.y < Y1 + wide) patches.add(s.q);
    const urban = (x, y) => { const [la, lo] = this.geo(B, x, y); return this.town(la, lo); };
    // 1. streets between districts: edges of the seeds' cells where the plan changes
    const borders = [], reach = new Map(), put = (p, cl, a, b, r, u, w) => L.push({ p, cl, a, b, r, u, w }); // r: name of the long street it is a piece of; u, w: metres along that street at its two ends
    for (const s of S) {
      if (s.x < X0 - wide || s.y < Y0 - wide || s.x > X1 + wide || s.y > Y1 + wide) continue; const edge = s.x < 900 || s.y < 900 || s.x > B.W - 900 || s.y > B.H - 900, others = r => { const o = []; for (const c of (r < 1300 ? around(s.x, s.y, 2) : [S])) for (const z of c) if (z !== s && Math.abs(z.x - s.x) < r && Math.abs(z.y - s.y) < r) o.push([(z.x - s.x) ** 2 + (z.y - s.y) ** 2, z]); return o.sort((a, b) => a[0] - b[0] || a[1].k - b[1].k); };
      const all4 = () => [[s.x - 900, s.y - 900, null], [s.x + 900, s.y - 900, null], [s.x + 900, s.y + 900, null], [s.x - 900, s.y + 900, null]]; let P = all4();   // corner, name of the edge that starts there
      const cut = (nx, ny, c, tag) => { const o = [], n = P.length; for (let a = 0; a < n; a++) { const p = P[a], q = P[(a + 1) % n], d = p[0] * nx + p[1] * ny - c, e = q[0] * nx + q[1] * ny - c; if (d <= 0) o.push(p); if (d < 0 && e > 0 || d > 0 && e < 0) { const t = d / (d - e); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, d < 0 ? tag : p[2]]); } else if (d === 0 && e > 0) o[o.length - 1] = [p[0], p[1], tag]; } P = o; };
      for (const r of [500, 1300]) {   // the near seeds are nearly always enough
        let far = 1e9; for (const [d2, o] of others(r)) { if (d2 > 4 * far) break; cut(o.x - s.x, o.y - s.y, (o.x * o.x + o.y * o.y - s.x * s.x - s.y * s.y) / 2, o); far = 0; for (const p of P) far = Math.max(far, (p[0] - s.x) ** 2 + (p[1] - s.y) ** 2); } if (r > 500 || far * 4 < r * r) break; P = all4();
      }
      if (s.q) { let e = reach.get(s.q); if (!e) reach.set(s.q, e = [1e9, 1e9, -1e9, -1e9]); for (const p of P) { e[0] = Math.min(e[0], p[0]); e[1] = Math.min(e[1], p[1]); e[2] = Math.max(e[2], p[0]); e[3] = Math.max(e[3], p[1]); } }
      if (edge) { cut(-1, 0, 0, 'W'); cut(0, -1, 0, 'N'); cut(1, 0, B.W, 'E'); cut(0, 1, B.H, 'S'); }
      for (let a = 0; a < P.length; a++) { const o = P[a][2], p = P[a], q = P[(a + 1) % P.length]; if (o === null || typeof o === 'object' && (o.q === s.q || o.k < s.k)) continue; if (p[0] === q[0] && p[1] === q[1]) continue; borders.push({ x: p[0], y: p[1], X: q[0], Y: q[1], q1: s.q, q2: o.q, hit: [] }); }
    }
    // 2. the plan of every patch
    const one = patches.size < 2 && X0 > 0 && Y0 > 0 && X1 < B.W && Y1 < B.H && S.every(s => s.q); const owns = (q, x, y) => { if (one) return true; if (x < 0 || y < 0 || x >= B.W || y >= B.H) return false; return near(x, y)?.q === q; };
    for (const q of patches) {
      if (q.empty) continue; const t = q.t, { a, b, c, s, h } = q, E = reach.get(q), ex0 = Math.max(X0, E[0]), ey0 = Math.max(Y0, E[1]), ex1 = Math.min(X1, E[2]), ey1 = Math.min(Y1, E[3]); if (ex0 >= ex1 || ey0 >= ey1) continue; const cu = (ex0 + ex1) / 2, cv = (ey0 + ey1) / 2, hw = (ex1 - ex0) / 2, hh = (ey1 - ey0) / 2, uc = cu * c + cv * s, vc = -cu * s + cv * c, ru = hw * Math.abs(c) + hh * Math.abs(s), rv = hw * Math.abs(s) + hh * Math.abs(c);
      const i0 = Math.floor((uc - ru) / a) - 1, i1 = Math.floor((uc + ru) / a) + 1, j0 = Math.floor((vc - rv) / b) - 1, j1 = Math.floor((vc + rv) / b) + 1, n = i1 - i0 + 1, m = j1 - j0 + 1; if (n * m > 60000) continue; const nx = new Float64Array(n * m), ny = new Float64Array(n * m), ok = new Uint8Array(n * m);
      const mine = borders.filter(e => e.q1 === q || e.q2 === q);
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const o = j * n + i, r = hash(i + i0, j + j0, h, 1), u = (i + i0 + (U(r) - .5) * t.j) * a, v = (j + j0 + (U(mix(r, 1)) - .5) * t.j) * b, x = nx[o] = u * c - v * s, y = ny[o] = u * s + v * c; if (inside(x, y) && owns(q, x, y)) ok[o] = urban(x, y) > .1 + .25 * U(mix(r, 2)) ? 1 : 3; }   // 1 town, 3 fields, 0 not of this patch
      const name = (i, j) => 'n' + q.id + '_' + (i + i0) + '_' + (j + j0);
      /** a street from junction o towards junction w, cut at the border of the patch */
      const go = (o, w, A, Z, cl, r, u, v) => {
        if (ok[o] === 1 && ok[w] === 1) return put([nx[o], ny[o], nx[w], ny[w]], cl, A, Z, r, u, v); if (ok[o] !== 1) { [o, w] = [w, o]; [A, Z] = [Z, A]; [u, v] = [v, u]; } if (ok[o] !== 1 || ok[w] === 3) return;
        const x = nx[o], y = ny[o], dx = nx[w] - x, dy = ny[w] - y; let best = 2, e = null; for (const f of mine) { const ex = f.X - f.x, ey = f.Y - f.y, D = dx * ey - dy * ex; if (!D) continue; const r = ((f.x - x) * ey - (f.y - y) * ex) / D, z = ((f.x - x) * dy - (f.y - y) * dx) / D; if (r > 0 && r < best && z >= 0 && z <= 1) { best = r; e = [f, z]; } }
        if (!e || best > 1) return; const l = best * Math.hypot(dx, dy); if (l < 14) { e[0].hit.push([e[1], A, x, y, cl]); return; } const T = 't' + A + '>' + Z; e[0].hit.push([e[1], T, x + dx * best, y + dy * best, cl]); put([x, y, x + dx * best, y + dy * best], cl, A, T, r, u, u + (v - u) * best);
      };
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        const o = j * n + i, I = i + i0, J = j + j0, r = hash(I, J, h, 2);
        if (i + 1 < n && (ok[o] || ok[o + 1]) && U(r) >= t.q) go(o, o + 1, name(i, j), name(i + 1, j), 6, q.id + 'u' + J, I * a, I * a + a);
        if (j + 1 < m && (ok[o] || ok[o + n])) {
          let z = U(mix(r, 1)); const G = U(mix(r, 2)), J4 = J >> 2, zc = U(hash(I, J4, h, 3)); if (t.k > 0) { if (G < t.k) z = zc; } else if (G < -t.k) z = (zc + (J & 3) * .5) % 1;
          if (z < t.p) go(o, o + n, name(i, j), name(i, j + 1), 6, q.id + 'v' + I, J * b, J * b + b);
          else { const f = (z - t.p) / Math.max(1e-6, 1 - t.p); if (f < t.s) { const up = f < t.s / 2, A = up ? o + n : o, Z = up ? o : o + n; if (ok[A] === 1 && ok[Z] === 1) { const w = .4 + .35 * U(mix(r, 4)); put([nx[A], ny[A], nx[A] + (nx[Z] - nx[A]) * w, ny[A] + (ny[Z] - ny[A]) * w], 6, name(i, up ? j + 1 : j), 'e' + name(i, j), q.id + 'v' + I, (up ? J + 1 : J) * b, (up ? J + 1 - w : J + w) * b); } }
            else if (f > 1 - t.v && ok[o] === 1 && ok[o + n] === 1) put([nx[o], ny[o], nx[o] + (nx[o + n] - nx[o]) * .8, ny[o] + (ny[o + n] - ny[o]) * .8], 8, name(i, j), 's' + name(i, j), 's' + name(i, j), 0, b * .8); }
        }
      }
    }
    const pair = (a, b) => a < b ? a + ' ' + b : b + ' ' + a, linked = new Set(L.map(l => pair(l.a, l.b))), touches = (x, y, X, Y) => Math.max(x, X) >= X0 && Math.min(x, X) < X1 && Math.max(y, Y) >= Y0 && Math.min(y, Y) < Y1;
    for (const e of borders) {
      const mx = (e.x + e.X) / 2, my = (e.y + e.Y) / 2; if (!touches(e.x, e.y, e.X, e.Y) || urban(mx, my) < .2) continue; const H = [[0, nm(e.x, e.y), e.x, e.y], ...e.hit.sort((p, q) => p[0] - q[0] || (p[1] < q[1] ? -1 : 1)), [1, nm(e.X, e.Y), e.X, e.Y]];
      const long = Math.hypot(e.X - e.x, e.Y - e.y), m = Math.ceil(long / 120), id = nm(e.x, e.y) + nm(e.X, e.Y);
      for (let i = 1; i < H.length; i++) { const p = H[i - 1], q = H[i], k = pair(p[1], q[1]); if (p[1] === q[1] || linked.has(k)) continue; linked.add(k); let o = p; for (let n = Math.floor(p[0] * m) + 1; o !== q; n++) { const z = n / m, w = z < q[0] ? [z, 'f' + id + n, e.x + (e.X - e.x) * z, e.y + (e.Y - e.y) * z] : q; if (touches(o[2], o[3], w[2], w[3])) put([o[2], o[3], w[2], w[3]], 5, o[1], w[1], id, o[0] * long, w[0] * long); o = w; } }
    }
    // 3. bend
    const done = new Map(), bend = (x, y, k) => { let p = k && done.get(k); if (!p) { p = this.bend(B, x, y); if (k) done.set(k, p); } return p; };
    for (const l of L) { const p = l.p, n = p.length, X = p[n - 2] - p[0], Y = p[n - 1] - p[1], d = Math.hypot(X, Y), k = Math.min(12, Math.ceil(d / 45)), o = [...bend(p[0], p[1], l.a)]; for (let i = 1; i < k; i++) o.push(...this.bend(B, p[0] + X * i / k, p[1] + Y * i / k)); o.push(...bend(p[2], p[3], l.b)); let str = 0; for (let i = 2; i < o.length - 2; i += 2) { const t = i / (o.length - 2); str = Math.max(str, Math.abs(o[i] - o[0] - (o[o.length - 2] - o[0]) * t) + Math.abs(o[i + 1] - o[1] - (o[o.length - 1] - o[1]) * t)); } l.p = str < .5 ? [o[0], o[1], o[o.length - 2], o[o.length - 1]] : o; }
    const lines = this.join(B, L, X0, Y0, X1, Y1); return { lines: all ? lines : lines.filter(l => { const [x, y] = middle(l.p); return x >= box[0] && y >= box[1] && x < box[2] && y < box[3]; }) };
  }
  /** joins the grown streets to the real main roads */
  join(B, L, X0, Y0, X1, Y1) {
    const R = this.main ? this.main(B, X0, Y0, X1, Y1) : B.main ||= this.roads(B.bx, B.by), G = 60, W = Math.ceil((X1 - X0) / G) + 1, H = Math.ceil((Y1 - Y0) / G) + 1, grid = new Map(), seg = [];
    R.forEach((r, ri) => { const p = r.p; if (!r.box) { const b = r.box = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); } } if (r.box[0] > X1 || r.box[1] > Y1 || r.box[2] < X0 || r.box[3] < Y0) return; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3]; if (Math.max(ax, bx) < X0 || Math.max(ay, by) < Y0 || Math.min(ax, bx) > X1 || Math.min(ay, by) > Y1) continue; const s = { r: r.id ?? ri, i: i / 2, ax, ay, bx, by, cl: r.cl, hit: [] }; seg.push(s);
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 30) + 1; let last = -1; for (let k = 0; k <= n; k++) { const u = Math.floor((ax + (bx - ax) * k / n - X0) / G), v = Math.floor((ay + (by - ay) * k / n - Y0) / G); if (u < -1 || v < -1 || u > W || v > H) continue; const q = v * 4096 + u; if (q === last) continue; last = q; let g = grid.get(q); if (!g) grid.set(q, g = []); g.push(s); } } });
    if (!seg.length) return trim(L);
    const around = (x, y, f) => { const u = Math.floor((x - X0) / G), v = Math.floor((y - Y0) / G); for (let j = v - 1; j <= v + 1; j++) for (let i = u - 1; i <= u + 1; i++) { const g = grid.get(j * 4096 + i); if (g) for (const s of g) f(s); } };
    const SN = 24, snap = new Map(), find = (k, x, y) => { let r = k[0] === 'f' ? null : snap.get(k); if (r !== undefined) return r; let d = SN * SN; r = null; around(x, y, s => { const ex = s.bx - s.ax, ey = s.by - s.ay, t = Math.min(1, Math.max(0, ((x - s.ax) * ex + (y - s.ay) * ey) / (ex * ex + ey * ey || 1))), qx = s.ax + ex * t, qy = s.ay + ey * t, e = (qx - x) ** 2 + (qy - y) ** 2; if (e < d - 1e-6 || r && e < d + 1e-6 && (s.r < r.s.r || s.r === r.s.r && s.i < r.s.i)) { d = e; r = { s, t, x: qx, y: qy }; } });   /* a shared corner belongs to the first of its two pieces */ if (r && !r.s.cl) r = { gone: true }; if (r && !r.gone) r.s.hit.push([r.t, r.x, r.y, k]); snap.set(k, r); return r; };
    const O = [];
    for (const l of L) {
      const n = l.p.length, a = find(l.a, l.p[0], l.p[1]), b = find(l.b, l.p[n - 2], l.p[n - 1]); if (a && b || a?.gone || b?.gone) continue; if (a) { l.p[0] = a.x; l.p[1] = a.y; } if (b) { l.p[n - 2] = b.x; l.p[n - 1] = b.y; }
      let cur = [l.p[0], l.p[1]], from = l.a, dead = false, all = 0, gone = 0, uf = l.u; for (let i = 0; i + 3 < n; i += 2) all += Math.hypot(l.p[i + 2] - l.p[i], l.p[i + 3] - l.p[i + 1]); const along = d => l.u + (l.w - l.u) * d / (all || 1);
      for (let i = 0; i + 3 < n && !dead; i += 2) { const x = l.p[i], y = l.p[i + 1], dx = l.p[i + 2] - x, dy = l.p[i + 3] - y, len = Math.hypot(dx, dy); if (!len) continue; const hits = [], seen = new Set(), look = s => { if (seen.has(s) || a?.s === s && i === 0 || b?.s === s && i + 4 >= n) return; seen.add(s); const ex = s.bx - s.ax, ey = s.by - s.ay, D = dx * ey - dy * ex; if (!D) return; const t = ((s.ax - x) * ey - (s.ay - y) * ex) / D, z = ((s.ax - x) * dy - (s.ay - y) * dx) / D; if (t > 0 && t < 1 && z >= 0 && z < 1) hits.push([t, s, z]); };
        for (let k = 0, m = Math.ceil(len / 80); k <= m; k++) around(x + dx * k / m, y + dy * k / m, look); hits.sort((p, q) => p[0] - q[0] || p[1].r - q[1].r || p[1].i - q[1].i);
        for (const [t, s, z] of hits) { let X = x + dx * t, Y = y + dy * t; if (!s.cl) { if (U(hash(Math.round(X * 8), Math.round(Y * 8), 9)) < .3) continue; const u = t - 25 / len; if (u > 0) cur.push(x + dx * u, y + dy * u); gone += len * Math.max(0, u); dead = true; break; } const r4 = Math.round(z * 1e4), k = 'm' + s.r + '_' + s.i + '_' + r4; X = s.ax + (s.bx - s.ax) * r4 / 1e4; Y = s.ay + (s.by - s.ay) * r4 / 1e4; cur.push(X, Y); if (from[0] === 'f' || Math.hypot(X - cur[0], Y - cur[1]) > 8 || cur.length > 6) O.push({ ...l, p: cur, a: from, b: k, u: uf, w: along(gone + len * t) }); s.hit.push([r4 / 1e4, X, Y, k]); cur = [X, Y]; from = k; uf = along(gone + len * t); }
        if (!dead) { cur.push(l.p[i + 2], l.p[i + 3]); gone += len; } }
      if (dead) { const z = cur.length; if (z > 2 && Math.hypot(cur[z - 2] - cur[0], cur[z - 1] - cur[1]) > 30) O.push({ ...l, p: cur, a: from, b: 'e' + l.a + l.b, u: uf, w: along(gone) }); } else if (cur.length > 2) { const z = cur.length; if (z > 4 || Math.hypot(cur[z - 2] - cur[0], cur[z - 1] - cur[1]) > (b || from[0] !== 'm' || l.b[0] === 'f' ? 0 : 8)) O.push({ ...l, p: cur, a: from, b: l.b, u: uf }); }
    }
    const T = trim(O); for (const s of seg) { /* long pieces also get fixed joints every 120 m, so that what comes back never depends on the piece asked for */ const m = Math.ceil(Math.hypot(s.bx - s.ax, s.by - s.ay) / 120); for (let k = 1; k < m; k++) s.hit.push([k / m, s.ax + (s.bx - s.ax) * k / m, s.ay + (s.by - s.ay) * k / m, 'f' + s.r + '_' + s.i + '_' + k]); const H = [[0, s.ax, s.ay, 'r' + nm(s.ax, s.ay)], ...s.hit.sort((p, q) => p[0] - q[0] || (p[3] < q[3] ? -1 : 1)), [1, s.bx, s.by, 'r' + nm(s.bx, s.by)]]; for (let i = 1; i < H.length; i++) if (H[i - 1][3] !== H[i][3]) T.push({ p: [H[i - 1][1], H[i - 1][2], H[i][1], H[i][2]], cl: s.cl, a: H[i - 1][3], b: H[i][3], road: s.r }); }
    return T;
  }
}
const nm = (x, y) => 'v' + Math.round(x) + '_' + Math.round(y);
/** names of the numbers of a building type */
export const HOUSE = ['w', 'd', 's', 'g', 't', 'u', 'r', 'z', 'y'];
// w: length along the street, m; d: depth, m; s: from the middle of the street to the front, m; g: gap to the next house, m; t: share built wall to wall; u: share of plots with a house
// r: rows of houses behind the first; z: spread of the sizes (of the logarithm); y: how far the direction strays, radians
const text = s => { let h = 7; for (let i = 0; i < s.length; i++) h = imul(h ^ s.charCodeAt(i), 0x01000193); return h; };
/** Building plots along the streets of a box: [{ x, y, a (direction of the front, radians, y south), w, d, h (random number), row, cl (class of its street), side (1: its street lies to the left of that direction, seen with y south), sb (metres from the middle of the street to the front row), t (building type) }]; style(cx, cy) -> building type of a pattern cell, with sc = 1 or its own scale */
export function plots(town, style, bx, by, box, lines) {
  const B = town.block(bx, by), cache = new Map(), cw = B.W / CELLS, ch = B.H / CELLS, at = (x, y) => { const a = Math.min(127, Math.max(0, Math.floor(x / cw))), b = Math.min(127, Math.max(0, Math.floor(y / ch))), k = b * 128 + a; let c = cache.get(k); if (c === undefined) cache.set(k, c = style(B.bx * 128 + a, B.by * 128 + b)); return c; };
  // how far a house can feel others: three houses in a row
  let big = 0; for (let y = box[1] - 400; y < box[3] + 400 + ch; y += ch) for (let x = box[0] - 400; x < box[2] + 400 + cw; x += cw) { const t = at(Math.min(x, box[2] + 400), Math.min(y, box[3] + 400)); if (t) { const e = Math.exp(t.z * 3); big = Math.max(big, Math.hypot(Math.min(90, Math.max(2.5, t.w * e)), Math.min(60, Math.max(2.5, t.d * (.4 + .6 * e) * (1 + t.z * .25))))); } }
  const pad = Math.min(250, 3 * big + 5), L = lines || town.streets(bx, by, [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad], true).lines, X0 = box[0] - pad, Y0 = box[1] - pad, X1 = box[2] + pad, Y1 = box[3] + pad, G = 32, gw = Math.ceil((X1 - X0) / G) + 1, gh = Math.ceil((Y1 - Y0) / G) + 1, SG = new Array(gw * gh), HG = new Array(gw * gh), HB = new Array(gw * gh), SMALL = 14, H = [], AX = [], AY = [], DX = [], DY = [], DD = [], LI = [];
  for (let li = 0; li < L.length; li++) { const p = L[li].p; for (let i = 0; i + 3 < p.length; i += 2) { const x = p[i], y = p[i + 1], dx = p[i + 2] - x, dy = p[i + 3] - y; if (Math.max(x, x + dx) < X0 - 60 || Math.min(x, x + dx) > X1 + 60 || Math.max(y, y + dy) < Y0 - 60 || Math.min(y, y + dy) > Y1 + 60) continue; const id = AX.length; AX.push(x); AY.push(y); DX.push(dx); DY.push(dy); DD.push(dx * dx + dy * dy || 1); LI.push(li); const n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 16) || 1; let last = -1; for (let k = 0; k <= n; k++) { const u = Math.floor((x + dx * k / n - X0) / G), v = Math.floor((y + dy * k / n - Y0) / G); if (u < 0 || v < 0 || u >= gw || v >= gh) continue; const q = v * gw + u; if (q !== last) { last = q; (SG[q] ||= []).push(id); } } } }
  const free = (cx, cy, li, rad, sb) => { const far = rad + sb * .85, r = far + 8 /* a street is noted in its squares every 16 m at most */, u0 = Math.max(0, Math.floor((cx - r - X0) / G)), u1 = Math.min(gw - 1, Math.floor((cx + r - X0) / G)), v1 = Math.min(gh - 1, Math.floor((cy + r - Y0) / G)); for (let v = Math.max(0, Math.floor((cy - r - Y0) / G)); v <= v1; v++) for (let u = u0; u <= u1; u++) { const g = SG[v * gw + u]; if (g) for (let q = 0; q < g.length; q++) { const i = g[q], dx = DX[i], dy = DY[i], X = cx - AX[i], Y = cy - AY[i]; let k = (X * dx + Y * dy) / DD[i]; k = k < 0 ? 0 : k > 1 ? 1 : k; const ex = dx * k - X, ey = dy * k - Y, need = LI[i] === li ? far : rad + sb * .7; if (ex * ex + ey * ey < need * need) return false; } } return true; };
  let most = SMALL; for (let li = 0; li < L.length; li++) {
    const l = L[li]; if (l.cl === 0) continue; const p = l.p; let a0 = 1e9, b0 = 1e9, a1 = -1e9, b1 = -1e9; for (let i = 0; i < p.length; i += 2) { a0 = Math.min(a0, p[i]); a1 = Math.max(a1, p[i]); b0 = Math.min(b0, p[i + 1]); b1 = Math.max(b1, p[i + 1]); } if (a1 < X0 - 90 || b1 < Y0 - 90 || a0 > X1 + 90 || b0 > Y1 + 90) continue;
    const [mx, my] = middle(p), t = l.t || at(mx, my); if (!t) continue; const id = text(l.a < l.b ? l.a + l.b : l.b + l.a), D = [0]; for (let i = 2; i < p.length; i += 2) D.push(D[D.length - 1] + Math.sqrt((p[i] - p[i - 2]) ** 2 + (p[i + 1] - p[i - 1]) ** 2)); const len = D[D.length - 1], sb = t.s + (l.cl < 4 ? 4 : 0);
    for (let side = -1; side < 2; side += 2) for (let row = 0; row < Math.min(5, Math.ceil(t.r) + 1); row++) {
      if (row && U(hash(id, side, row, 3)) > t.r - row + 1) continue; let s = (l.a[0] === 'f' ? 0 : t.s * .7) + U(hash(id, side, row, 4)) * Math.min(t.w, 60) * .5, i = 0, n = 0; const end = l.b[0] === 'f' ? len : len - t.s * .7;
      while (s < end && n < 400) {
        const h = hash(id, side * 7 + row, n++, 5), e = Math.exp(t.z * (U(h) + U(mix(h, 1)) + U(mix(h, 2)) - 1.5) * 2), w = Math.min(90, Math.max(2.5, t.w * e)), d = Math.min(60, Math.max(2.5, t.d * (.4 + .6 * e) * (1 + t.z * .5 * (U(mix(h, 3)) - .5)))), m = s + w / 2; s += w + (U(mix(h, 4)) < t.t ? 0 : t.g * (.4 + 1.2 * U(mix(h, 5)))); if (m + w * .3 > len) break; if (U(mix(h, 6)) >= t.u) continue;
        while (i < D.length - 2 && D[i + 1] < m) i++; const f = (m - D[i]) / (D[i + 1] - D[i] || 1), ex = p[i * 2 + 2] - p[i * 2], ey = p[i * 2 + 3] - p[i * 2 + 1], el = Math.sqrt(ex * ex + ey * ey) || 1, off = (sb + d / 2 + row * (t.d + Math.max(1.5, t.g))) * side, cx = p[i * 2] + ex * f - ey / el * off, cy = p[i * 2 + 1] + ey * f + ex / el * off; if (cx < X0 || cy < Y0 || cx >= X1 || cy >= Y1) continue;
        const a = Math.atan2(ey, ex) + t.y * (U(mix(h, 7)) - .5) * 2, q = { x: cx, y: cy, a, w, d, h, row, cl: l.cl, s: 0, c: Math.cos(a), n: Math.sin(a), r: Math.sqrt(w * w + d * d) / 2, foes: null, side, sb, t, li, ok: 0 }, z = Math.floor((cy - Y0) / G) * gw + Math.floor((cx - X0) / G), K = q.r > SMALL ? HB : HG; if (q.r > most) most = q.r; (K[z] ||= []).push(q); H.push(q);
      }
    }
  }
  // where two want the same ground, the front row wins, then the lower random number; three rounds, so the outcome never depends on the piece asked for
  const first = (p, q) => p.row !== q.row ? p.row < q.row : p.h !== q.h ? p.h < q.h : p.x !== q.x ? p.x < q.x : p.cl < q.cl, apart = (p, q, X, Y) => { const k = Math.abs(p.c * q.c + p.n * q.n), z = Math.abs(p.c * q.n - p.n * q.c); return Math.abs(X * p.c + Y * p.n) > (p.w + q.w * k + q.d * z) / 2 - .3 || Math.abs(Y * p.c - X * p.n) > (p.d + q.w * z + q.d * k) / 2 - .3; };
  // Asked from the box outwards: what happens to a house after three rounds depends on its rivals, their rivals and the rivals of those, and on no house beyond
  const real = p => (p.ok ||= free(p.x, p.y, p.li, Math.min(p.w, p.d) / 2, p.sb) ? 1 : 2) === 1, rivals = p => {
    p.foes = []; for (let k = 0; k < 2; k++) { const K = k ? HB : HG, rr = p.r + (k ? most : SMALL), u0 = Math.max(0, Math.floor((p.x - rr - X0) / G)), u1 = Math.min(gw - 1, Math.floor((p.x + rr - X0) / G)), v1 = Math.min(gh - 1, Math.floor((p.y + rr - Y0) / G)); for (let v = Math.max(0, Math.floor((p.y - rr - Y0) / G)); v <= v1; v++) for (let u = u0; u <= u1; u++) { const g = K[v * gw + u]; if (g) for (let i = 0; i < g.length; i++) { const q = g[i], X = q.x - p.x, Y = q.y - p.y, R = p.r + q.r; if (X * X + Y * Y >= R * R || q === p || !first(q, p) || apart(p, q, X, Y) || apart(q, p, X, Y) || !real(q)) continue; p.foes.push(q); } } }
    if (!p.foes.length) p.s = 1;
  };
  let wait = [], ring = []; for (const p of H) if (p.x >= box[0] && p.y >= box[1] && p.x < box[2] && p.y < box[3] && real(p)) { rivals(p); ring.push(p); }
  for (let deep = 0; ; deep++) { const next = []; for (const p of ring) { if (!p.s) wait.push(p); if (deep < 3) for (const q of p.foes) if (!q.foes) { rivals(q); next.push(q); } } if (deep === 3) break; ring = next; }
  for (let r = 0; r < 3; r++) { const set = []; for (const p of wait) { let live = false, dead = true; for (const q of p.foes) { if (q.s === 1) { live = true; break; } if (q.s !== 2) dead = false; } if (live) set.push(p, 2); else if (dead) set.push(p, 1); } for (let i = 0; i < set.length; i += 2) set[i].s = set[i + 1]; wait = wait.filter(p => !p.s); }
  // where the widths of the streets are given (hw of a line), a house whose corner would stand on one gets smaller, or is left out
  const over = (x, y) => { const u0 = Math.floor((x - 24 - X0) / G), u1 = Math.floor((x + 24 - X0) / G), v1 = Math.floor((y + 24 - Y0) / G); for (let v = Math.max(0, Math.floor((y - 24 - Y0) / G)); v <= v1 && v < gh; v++) for (let u = Math.max(0, u0); u <= u1 && u < gw; u++) { const g = SG[v * gw + u]; if (g) for (const i of g) { const hw = L[LI[i]].hw; if (!hw) continue; const X = x - AX[i], Y = y - AY[i]; let k = (X * DX[i] + Y * DY[i]) / DD[i]; k = k < 0 ? 0 : k > 1 ? 1 : k; if ((DX[i] * k - X) ** 2 + (DY[i] * k - Y) ** 2 < (hw + .5) ** 2) return true; } } return false; };
  const small = p => { for (let m = 1; m > .45; m -= .18) { const w = p.w * m / 2, d = p.d * m / 2; let bad = false; for (let k = 0; k < 8 && !bad; k++) { const a = [-1, 0, 1, 1, 1, 0, -1, -1][k] * w, b = [-1, -1, -1, 0, 1, 1, 1, 0][k] * d; bad = over(p.x + a * p.c - b * p.n, p.y + a * p.n + b * p.c); } if (!bad) { p.w *= m; p.d *= m; return true; } } return false; }, wide = L.some(l => l.hw);
  const out = []; for (const p of H) if (p.s === 1 && p.x >= box[0] && p.y >= box[1] && p.x < box[2] && p.y < box[3] && (!wide || small(p))) out.push({ x: p.x, y: p.y, a: p.a, w: p.w, d: p.d, h: p.h, row: p.row, cl: p.cl, side: p.side, sb: p.sb, t: p.t }); return out;
}
/** takes away loose ends that nobody planned: two rounds, so the result does not depend on the piece asked for */
function trim(L) { for (let r = 0; r < 2; r++) { const n = new Map(); for (const l of L) { n.set(l.a, (n.get(l.a) || 0) + 1); n.set(l.b, (n.get(l.b) || 0) + 1); } L = L.filter(l => { const f = k => n.get(k) === 1 && k[0] !== 'e' && k[0] !== 's' && k[0] !== 'm'; return !(f(l.a) || f(l.b)); }); } return L; }
export function middle(p) { const n = p.length >> 1, k = (n >> 1) * 2; return n & 1 ? [p[k], p[k + 1]] : [(p[k] + p[k - 2]) / 2, (p[k + 1] + p[k - 1]) / 2]; }
