// The streets and houses of every town: patterns.bin says for each square of 1.2 km which kind of streets and houses it has, townplan.js grows them, joined to
// the real main roads, and this hands them to a piece of ground: colours for the ground, lines for street.js, outlines for house.js. No street and no house is stored.
// A town is grown in squares and remembered, so pieces beside and below each other get the same streets without growing them again; workers share them (plans.js). Workers, tests and tools.
import { Town, plots, known, hash, BLOCK, M } from './townplan.js'; import { Plans, packStreets, openStreets, packHouses, openHouses } from './plans.js'; import { Patterns } from './patterns.js'; import { SIZE } from './roads.js'; import { lit, row } from './lamps.js'; import { RAD, DEG, clamp, lerp, smooth, faceDir } from './math.js'; import { R as RULE } from './rules.js';
const SQ = 1200, HQ = 600, KM = M / 1000, U = (h, k) => hash(h, k, 21) / 4294967296;   // metres: squares of streets, squares of houses
/** a piece of street can reach this far out of the square that owns it, and a colour of the ground this far from its street */
/** share of the planned houses that find room, measured in twelve cities */
const STANDS = .58;
const DENSE = .2, LONG = 210, WIDE = 62, OFF = 720000;                                            // OFF: metres along a street are counted from here, never below zero
const text = s => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h; };
const keep = (map, k, v, max) => { map.set(k, v); if (map.size > max) map.delete(map.keys().next().value); return v; }, again = (map, k) => { const v = map.get(k); if (v !== undefined) { map.delete(k); map.set(k, v); } return v; };
export class City {
  /** folk(lat, lon, roofs) -> who lives there and how (Terrain.folk), or null
   *  get(again) -> bytes of patterns.bin (again: they could not be read last time); roads: Roads of roads.js; style(lat, lon) -> town numbers of the country (Settlement.style) */
  constructor(get, roads, style, folk = () => null) {
    this.get = get; this.folk = folk; this.real = roads; this.style = style; this.tiles = new Map(); this.streets = new Map(); this.houses = new Map(); this.now = null; this.fits = new Map(); this.small = new Map(); this.grown = new Map(); this.plans = new Plans(); const at = Patterns.at({ get streets() { return at.P.streets; }, get houses() { return at.P.houses; } }, i => this.now.tiles.get(i)), raw = this.raw = at.house; at.house = (cx, cy) => { const t = raw(cx, cy); return t && this.fit(t, cx, cy); }; const plan = at.street; at.street = (cx, cy) => { const c = plan(cx, cy); return c && c.t.o > 0 && this.now.lived.roofs(90 - (cy + .5) * BLOCK / 128, (cx + .5) * BLOCK / 128 - 180) > .25 ? { ...c, id: c.id + 8192, t: this.full(c.t) } : c; }; this.at = at;
    this.town = new Town(at.street, (la, lo) => this.now.lived.town(la, lo) ? 1 : 0); this.town.main = (B, x0, y0, x1, y1) => this.main(B, x0, y0, x1, y1);
  }
  open() { return this.opened ||= this.get(this.broken).then(b => Patterns.open(b)).then(P => this.at.P = this.P = P).catch(e => { this.opened = null; this.broken = true; throw e; }); }
  /** a street plan for places full of roofs: there is no room for as many districts without streets */
  full(t) { return this.fits.get(t) || this.fits.set(t, { ...t, o: t.o * .4 }).get(t); }
  /** the building type of a pattern cell made to fit two other facts: how much ground the satellites see under roofs here (places.bin), and how wide the country builds its streets.
   *  The 128 types mix all towns of the world, so the densest quarters come out too empty: there more lots are used, houses stand wall to wall, in line and a little deeper */
  fit(t, cx, cy) {
    const la = 90 - (cy + .5) * BLOCK / 128, lo = (cx + .5) * BLOCK / 128 - 180, roofs = this.now.lived.roofs(la, lo), P = this.folk(la, lo, roofs), floors = P ? P.high / 3.05 : 0, sure = smooth(.1, .3, roofs), J = P ? Math.round(P.mix.joined * sure * 8) / 8 : 0, block = Math.round(J * smooth(3, 5.5, floors / RULE.block_at) * 8) / 8 /* how much this is a town of closed street fronts */, k = Math.round(clamp((roofs * RULE.full / DENSE) ** RULE.fullness * lerp(1, RULE.block, block), RULE.empty, 3) * 10) /* the densest squares of the map are not as full as it says: 310 measured places */, st = this.style(la, lo).street_m, tall = smooth(5.5, 9, floors / RULE.tall_at), W = P ? Math.round(clamp(Math.log2(Math.max(P.mix.wide ** RULE.wide, (P.mix.plot * RULE.plot / (t.w * t.d) || 1) ** tall)), 0, 3) * 4) : 0 /* offices, halls and tall buildings need larger plots than the houses of the pattern */, own = P && RULE.home ? Math.round(clamp(Math.log2(P.mix.home) * RULE.home * (1 - tall) * (1 - block), -1.5, 1.5) * 4) : 0 /* houses are larger in some parts of the world */, id = ((((k * 16 + J * 8) * 16 + block * 8) * 1024 + Math.round(st * 8)) * 16 + W) * 16 + own + 8, M_ = this.fits.get(t) || this.fits.set(t, new Map()).get(t), had = M_.get(id); if (had) return had;
    const f = 10 / k, more = 1 - f, near = f ** RULE.used, edge = st * .4 + 1.2 - .6 * block, o = { ...t, s: lerp(Math.max(t.s, edge), edge, Math.max(block, J * .6)), u: Math.max(.08, 1 - (1 - t.u) * near * (1 - block * .9)), t: Math.max(0, 1 - (1 - t.t) * near * (1 - J * .85)), y: t.y * Math.min(1, near) * (1 - J), z: t.z * f ** .7 * (1 - .5 * block), w: lerp(t.w, clamp(t.w, 13, 22), block), d: lerp(t.d * (1 + Math.max(0, more) * RULE.deep), clamp(t.d, 11.5, 15), block), g: Math.min(t.g, lerp(t.g, 2, Math.max(0, more)), lerp(99, 1, block)), r: lerp(t.r, 3, block), fill: smooth(.25, .75, block) }; if (own) { const s = 2 ** (own / 8); o.w *= s; o.d *= s; } if (W) { const big = 2 ** (W / 8); o.w *= big ** 1.25; o.d *= big ** .75; o.g *= Math.sqrt(big); o.u = 1 - (1 - o.u) * .3; o.fill = Math.max(o.fill, Math.min(.9, W / 6)); /* what is too large for its block is built smaller, not left out */ } M_.set(id, o); return o;
  }
  /** what a piece of ground within km of a point needs; lived: its Ground of towns.js. null where no town is near. Ask it for everything else */
  async view(lived, lat, lon, km) {
    if (!lived.any(lat, lon, km + LONG / 1000)) return null; const P = await this.open(), c = Math.max(.02, Math.cos(lat * RAD)), dy = (km + 7) / KM, dx = dy / c, v = { lived, tiles: new Map(), cells: new Map(), lat, lon, km }, T = BLOCK * 4;
    for (let y = Math.max(0, Math.floor((90 - lat - dy) / T)); y <= Math.min(31, Math.floor((90 - lat + dy) / T)); y++) for (let x = Math.floor((lon - dx + 180) / T); x <= Math.floor((lon + dx + 180) / T); x++) { const i = y * 64 + (x & 63), g = lived.tiles.get(i)?.g; if (!g) continue; v.tiles.set(i, again(this.tiles, i) || keep(this.tiles, i, P.tile(i, g), 10)); }
    const ry = (km + 4) / KM, rx = ry / c, jobs = []; if (km < 1.5 /* further away the streets are only sketched */) for (let y = Math.max(0, Math.floor((90 - lat - ry) / SIZE)); y <= Math.min(95, Math.floor((90 - lat + ry) / SIZE)); y++) for (let x = Math.floor((lon - rx + 180) / SIZE); x <= Math.floor((lon + rx + 180) / SIZE); x++) { const cx = (x + 192) % 192, k = y * 192 + cx; jobs.push(this.real.cell(cx, y).then(l => v.cells.set(k, l))); }
    await Promise.all(jobs); return new View(this, v);
  }
  /** the real main roads of a part of a block, where the app draws them, in block metres */
  main(B, X0, Y0, X1, Y1) {
    const o = [], lo0 = B.lon0 + X0 / (M * B.cl), lo1 = B.lon0 + X1 / (M * B.cl), la1 = B.lat0 - Y0 / M, la0 = B.lat0 - Y1 / M, e = 60 / M, f = e / B.cl;
    for (let cy = Math.max(0, Math.floor((90 - la1 - e) / SIZE)); cy <= Math.min(95, Math.floor((90 - la0 + e) / SIZE)); cy++) for (let q = Math.floor((lo0 - f + 180) / SIZE); q <= Math.floor((lo1 + f + 180) / SIZE); q++) {
      const cx = (q + 192) % 192, k = cy * 192 + cx, L = this.now.cells.get(k); if (!L) continue; const X = ((cx >> 2) * 7.5 - 180 + (q - cx) * SIZE - B.lon0) * M * B.cl, Y = (B.lat0 - 90 + (cy >> 2) * 7.5) * M, sx = 7.5 * M * B.cl, sy = 7.5 * M;
      const b = L.lims ||= boxes(L), near = (L.lots ||= new Lots(b)).find((X0 - X) / sx, (Y0 - Y) / sy, (X1 - X) / sx, (Y1 - Y) / sy); for (const i of near) { const e = i * 4; if (!(X + b[e + 2] * sx >= X0 && X + b[e] * sx <= X1 && Y + b[e + 3] * sy >= Y0 && Y + b[e + 1] * sy <= Y1)) continue; const l = L[i], p = new Float64Array(l.p.length); for (let j = 0; j < p.length; j += 2) { p[j] = X + l.p[j] * sx; p[j + 1] = Y + l.p[j + 1] * sy; } o.push({ cl: l.cl, p, id: k * 8192 + i }); }
    }
    return o;
  }
  /** the lanes of a settlement too small for the streets of its pattern, as the lines of townplan.js: one through its middle, from 70 m on others to its sides. [] for places that the pattern fills; quick: judged without growing it */
  hamlet(p, quick) {
    const k = p.lat * 1e7 + p.lon, r = Math.min(p.r, 400), had = again(this.small, k); if (had) return had; const [bx, by] = Town.at(p.lat, p.lon), B = this.town.block(bx, by), [x, y] = this.town.flat(B, p.lat, p.lon), L = [], put = v => keep(this.small, k, v, 3000); let n = 0; if (this.town.junctions(bx, by, x, y, r, 2) > 1) { if (quick) return L; const box = [Math.max(0, x - r), Math.max(0, y - r), Math.min(B.W, x + r), Math.min(B.H, y + r)], here = (i, j) => { const k = this.key(B, i, j); return this.grown.has(k) || this.streets.has(k) || this.plans.has(k); }, two = L => { for (const l of L) { const m = (l.p.length >> 2) << 1; if (l.cl > 4 && (l.p[m] - x) ** 2 + (l.p[m + 1] - y) ** 2 < r * r && ++n > 1) return true; } return false; }; let all = true;
      /* two streets are enough: first the squares that are grown already, then only the ground of the hamlet itself */ over(B, ...box, SQ, (i, j) => { if (n < 2) { if (here(i, j)) two(this.plain(B, i, j)); else all = false; } }); if (n > 1) return put(L); if (!all) { n = 0; if (two(this.town.streets(bx, by, box).lines)) return put(L); } }
    const h = hash(Math.round(x), Math.round(y), B.k), cx = clamp(Math.floor(x / B.W * 128), 0, 127), cy = clamp(Math.floor(y / B.H * 128), 0, 127), have = this.raw(bx * 128 + cx, by * 128 + cy), T = have ? this.fit(have, bx * 128 + cx, by * 128 + cy) : FARM, t = { ...T, u: Math.max(T.u, .7), g: Math.min(T.g, 14), w: Math.min(T.w, 16), r: Math.min(T.r, .5) }, a = U(h, 1) * Math.PI, c = Math.cos(a), s = Math.sin(a), bow = (U(h, 2) - .5) * .5, out = Math.max(34, r * .85);
    const lane = (n, x0, y0, X, Y, o) => { const l = Math.hypot(X - x0, Y - y0), m = Math.ceil(l / 110); for (let i = 0; i < m; i++) { const q = [i / m, (i + .5) / m, (i + 1) / m].flatMap(u => { const b = bow * l * u * (1 - u); return [x0 + (X - x0) * u - (Y - y0) / l * b, y0 + (Y - y0) * u + (X - x0) / l * b]; }); L.push({ p: q, cl: 6, a: 'h' + k + n + i, b: 'h' + k + n + (i + 1), r: 'h' + k + n, u: o + l * i / m, w: o + l * (i + 1) / m, t }); } };
    lane('m', x - c * out, y - s * out, x + c * out, y + s * out, 0); if (r > 70) { const step = clamp(2 * (T.s + T.d) + 24, 55, 95), n = Math.max(1, Math.round(out * 1.3 / step)); for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const g = hash(h, i, e + 1), at = (i - (n - 1) / 2 + (U(g, 3) - .5) * .4) * step, room = Math.sqrt(Math.max(0, out * out - at * at)) * (.6 + .4 * U(g, 4)), f = at / out / 2 + .5, b = bow * 2 * out * f * (1 - f); if (n > 1 && U(g, 5) < .25 || room < 30) continue; const X = x + c * at - s * b, Y = y + s * at + c * b; lane('s' + i + e, X, Y, X - s * room * e, Y + c * room * e, 0); } }
    return put(L);
  }
  /** the streets of the pattern alone, in one square */
  /** the number of a square of streets; the one of a field of houses is 2 ** 40 higher */
  key(B, i, j) { return B.k * 262144 + j * 512 + i; }
  plain(B, i, j) { const k = this.key(B, i, j), had = again(this.grown, k); if (had) return had; if (this.streets.has(k) || this.plans.has(k)) { const s = this.square(B, i, j); return keep(this.grown, k, s.raw.slice(0, s.own), 48); } return keep(this.grown, k, this.town.streets(B.bx, B.by, [i * SQ, j * SQ, Math.min(B.W, i * SQ + SQ), Math.min(B.H, j * SQ + SQ)]).lines, 48); }
  /** a line in degrees, in the direction of its street, with the metres along that street */
  world(B, l) {
    const n = l.p.length, up = l.w >= l.u, p = new Float64Array(n), s = new Float64Array(n / 2);
    for (let q = 0; q < n; q += 2) { const e = up ? q : n - 2 - q; p[q] = B.lat0 - l.p[e + 1] / M; p[q + 1] = B.lon0 + l.p[e] / (M * B.cl); if (q) { const f = up ? q - 2 : n - q; s[q >> 1] = s[(q >> 1) - 1] + Math.hypot(l.p[e] - l.p[f], l.p[e + 1] - l.p[f + 1]); } }
    const a = Math.min(l.u, l.w), all = s[s.length - 1] || 1; for (let q = 0; q < s.length; q++) s[q] = OFF + a + Math.abs(l.w - l.u) * s[q] / all; return { p, s };
  }
  /** a square of streets: { raw: as grown, own: how many of them are of the pattern, L: [{ id, cl, hw, type, u, w, p: [lat, lon, ...], s: metres along the street, box: [lon, lat, lon, lat] }] } */
  square(B, i, j) {
    const k = this.key(B, i, j), had = this.now.hold?.get(k) || again(this.streets, k); if (had) return had; const T = this.town, W = B.W, L = [], got = this.plans.take(k); let raw, own;
    if (got) ({ raw, own } = openStreets(got)); else { this.plans.begin(k); raw = this.plain(B, i, j).slice(); own = raw.length; this.near(B, i * SQ, j * SQ, Math.min(W, i * SQ + SQ), Math.min(B.H, j * SQ + SQ), l => raw.push(l)); for (const l of raw) { if (!l.bb) known(l); l.id = l.cl < 5 ? 0 : text(B.k + l.r) >>> 0; } this.plans.give(k, () => packStreets(raw, own)); }
    for (const l of raw) { if (l.cl < 5) continue; const n = l.p.length, { p, s } = this.world(B, l), m = (n >> 2) << 1, cx = l.p[m], cy = l.p[m + 1], [la, lo] = T.geo(B, cx, cy), t = l.t || this.at.house(B.bx * 128 + clamp(Math.floor(cx / W * 128), 0, 127), B.by * 128 + clamp(Math.floor(cy / B.H * 128), 0, 127)), st = this.style(la, lo), id = l.id | 0, hw = l.hw = half(t, st, l.cl);
      if (s[s.length - 1] - s[0] < .5) continue;
      L.push({ id, cl: l.cl, hw, type: t, p, s, box: limits(p), dirt: l.cl !== 5 && (id >>> 3 & 1023) / 1023 < (st.kit.road.unpaved || 0) }); }
    return keep(this.streets, k, { raw, own, L }, 48);
  }
  /** a field of houses: [{ lat, lon, a, w, d, h, row, side, sb, t, hw }] */
  lots(B, i, j) {
    const k = this.key(B, i, j) + FIELD, had = this.now.hold?.get(k) || again(this.houses, k); if (had) return had; const got = this.plans.take(k); let H; if (got) H = openHouses(got); else {
      this.plans.begin(k); const box = [i * HQ, j * HQ, Math.min(B.W, i * HQ + HQ), Math.min(B.H, j * HQ + HQ)], raw = []; this.squares(B, box[0] - ROUND, box[1] - ROUND, box[2] + ROUND, box[3] + ROUND, s => { for (const l of s.raw) raw.push(l); }); H = plots(this.town, this.at.house, B.bx, B.by, box, raw); this.plans.give(k, () => packHouses(H)); }
    for (const h of H) { h.lat = B.lat0 - h.y / M; h.lon = B.lon0 + h.x / (M * B.cl); } return keep(this.houses, k, H, 64);
  }
  /** gets the squares and fields that a piece will ask for, one at a time and each only if no other worker is at it; streets, homes: boxes [lon, lat, lon, lat]; turn: lets messages in. What it finds is held for this view */
  async ready(v, { streets, homes }, turn) {
    const P = this.plans, S = new Map(), H = new Map(), hold = v.hold = new Map(), e = LONG / M, f = e / Math.max(.02, Math.cos(v.lat * RAD)); this.now = v;
    const here = k => hold.has(k) || (k < FIELD ? this.streets : this.houses).has(k) || P.has(k), add = (B, i, j) => { const k = this.key(B, i, j); if (!S.has(k)) S.set(k, [B, i, j]); };
    this.blocks([streets[0] - f, streets[1] - e, streets[2] + f, streets[3] + e], (B, x0, y0, x1, y1) => over(B, x0, y0, x1, y1, SQ, (i, j) => add(B, i, j))); if (homes) this.blocks(homes, (B, x0, y0, x1, y1) => over(B, x0, y0, x1, y1, HQ, (i, j) => { const need = []; over(B, i * HQ - ROUND, j * HQ - ROUND, i * HQ + HQ + ROUND, j * HQ + HQ + ROUND, SQ, (a, b) => need.push([B, a, b])); H.set(this.key(B, i, j) + FIELD, [B, i, j, need]); }));
    const get = (k, a) => { this.now = v; hold.set(k, k < FIELD ? this.square(a[0], a[1], a[2]) : this.lots(a[0], a[1], a[2])); };
    for (;;) {
      let wait = false; const todo = [], want = new Map(S); for (const [k, a] of H) { if (hold.has(k)) continue; if (here(k)) { get(k, a); continue; } if (P.coming(k)) { wait = true; continue; } let all = true; for (const [B, i, j] of a[3]) { const q = this.key(B, i, j); if (!here(q)) { all = false; want.set(q, [B, i, j]); } } if (all) todo.push([k, a]); else wait = true; }
      if (!todo.length) for (const [k, a] of want) { if (hold.has(k)) continue; if (here(k)) get(k, a); else if (P.coming(k)) wait = true; else todo.push([k, a]); } else wait = true;
      if (todo.length) { const [k, a] = todo[P.me * 7 % todo.length]; P.claim(k); try { await turn(); if (!P.begun.has(k) || P.has(k)) get(k, a); } finally { P.done(k); } await turn(); } else if (wait) await P.news(40); else return;
    }
  }
  /** calls f(line) for the lanes of hamlets whose middle lies in a box of a block */
  near(B, x0, y0, x1, y1, f, quick) { for (const p of this.now.lived.list) { if (p.r > WHOLE) continue; const x = (p.lon - B.lon0) * M * B.cl, y = (B.lat0 - p.lat) * M, e = Math.min(p.r, 400) + 60; if (x < 0 || y < 0 || x >= B.W || y >= B.H || x < x0 - e || y < y0 - e || x > x1 + e || y > y1 + e) continue; for (const l of this.hamlet(p, quick)) { const m = (l.p.length >> 2) << 1, X = l.p[m], Y = l.p[m + 1]; if (X >= x0 && Y >= y0 && X < x1 && Y < y1) f(l); } } }
  squares(B, x0, y0, x1, y1, f) { over(B, x0, y0, x1, y1, SQ, (i, j) => f(this.square(B, i, j))); }
  /** the blocks a box [lon, lat, lon, lat] touches, with that box in their metres */
  blocks(b, f) { for (let y = Math.max(0, Math.floor((90 - b[3]) / BLOCK)); y <= Math.min(127, Math.floor((90 - b[1]) / BLOCK)); y++) for (let x = Math.floor((b[0] + 180) / BLOCK); x <= Math.floor((b[2] + 180) / BLOCK); x++) { const B = this.town.block(x & 255, y), t = (x - (x & 255)) * BLOCK, X = v => clamp((v - t - B.lon0) * M * B.cl, 0, B.W), Y = v => clamp((B.lat0 - v) * M, 0, B.H); f(B, X(b[0]), Y(b[3]), X(b[2]), Y(b[1]), t); } }
}
const FIELD = 2 ** 40, ROUND = 250 + LONG;   // ROUND: metres around a field whose streets its houses may feel
/** what terrain.js will ask of the town for a piece of ground from level 13 on: boxes of its streets and of its houses, a few metres wider than needed. Too small a box costs time, never truth: what is missing is grown on the spot */
export function needs(f, l, x, y, lat, lon) {
  const S = 2 / (1 << l), c = Math.max(.02, Math.cos(lat * RAD)), k = [], box = m => { const e = m / M, b = [1e9, 1e9, -1e9, -1e9]; for (const [lo, la] of k) { b[0] = Math.min(b[0], lo); b[1] = Math.min(b[1], la); b[2] = Math.max(b[2], lo); b[3] = Math.max(b[3], la); } return [b[0] - e / c, b[1] - e, b[2] + e / c, b[3] + e]; };
  for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const n = faceDir(f, -1 + (x + i) * S, -1 + (y + j) * S); let lo = Math.atan2(n[1], n[0]) * DEG; if (lo - lon > 180) lo -= 360; if (lo - lon < -180) lo += 360; k.push([lo, Math.asin(n[2]) * DEG]); }
  const size = Math.max(...k.map((p, i) => Math.hypot((p[0] - k[i + 1 & 3][0]) * c, p[1] - k[i + 1 & 3][1]))) * M, square = r => { const e = r / M; return [lon - e / c, lat - e, lon + e / c, lat + e]; }, a = box(WIDE + size / 60), b = square(l > 14 ? size * .72 + 50 : size / 2 + 76); return { streets: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], homes: square(size * (l === 13 ? .5 : .72) + (l > 14 ? 45 : 6)) };
}
/** the squares of q metres that a box of a block touches */
const over = (B, x0, y0, x1, y1, q, f) => { for (let j = Math.max(0, Math.floor(y0 / q)); j <= Math.floor(Math.min(y1, B.H - 1e-6) / q); j++) for (let i = Math.max(0, Math.floor(x0 / q)); i <= Math.floor(Math.min(x1, B.W - 1e-6) / q); i++) f(i, j); };
/** half the width of a street: what the country builds, if it fits between the houses */
const half = (t, st, cl) => { const want = st.street_m / 2 * (cl === 5 ? 1.35 : cl === 8 ? .55 : 1), room = t ? t.s - .8 - Math.min(1.2, st.kit.pavement.width_m) : want; return Math.round(clamp(Math.min(want, room), cl === 8 ? 1.4 : 1.8, 9) * 4) / 4; };
/** the boxes of all main roads of a square, one after another; NaN for tunnels and what is no real road */
const boxes = L => { const o = new Float64Array(L.length * 4).fill(NaN); L.forEach((l, i) => { if (!l.tunnel && l.real) o.set(limits(l.p), i * 4); }); return o; };
/** a city has thirty thousand main roads: which of these boxes may touch another one? Looked up in squares of 3 km */
class Lots {
  constructor(b) {
    const n = b.length / 4; let x0 = 1e9, y0 = 1e9; for (let e = 0; e < b.length; e += 4) if (b[e] === b[e]) { x0 = Math.min(x0, b[e]); y0 = Math.min(y0, b[e + 1]); } this.x0 = x0; this.y0 = y0; this.at = Array.from({ length: LN * LN }, () => []);
    for (let i = 0; i < n; i++) { const e = i * 4; if (b[e] === b[e]) this.each(b[e], b[e + 1], b[e + 2], b[e + 3], a => a.push(i)); }
  }
  each(x0, y0, x1, y1, f) { const q = v => clamp(Math.floor(v * 256), 0, LN - 1), u1 = q(x1 - this.x0), v1 = q(y1 - this.y0); for (let v = q(y0 - this.y0); v <= v1; v++) for (let u = q(x0 - this.x0); u <= u1; u++) f(this.at[v * LN + u]); }
  /** their numbers, rising */
  find(x0, y0, x1, y1) { const o = []; let n = 0; this.each(x0, y0, x1, y1, a => { if (a.length) { n++; for (const i of a) o.push(i); } }); if (n < 2) return o; o.sort((a, b) => a - b); let k = 0; for (let i = 0; i < o.length; i++) if (!i || o[i] !== o[i - 1]) o[k++] = o[i]; o.length = k; return o; }
}
const LN = 66;   // a cell is a quarter of a tile wide, 64 squares, and its roads reach a little beyond it
const limits = p => { const b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 2) { if (p[i] < b[0]) b[0] = p[i]; if (p[i] > b[2]) b[2] = p[i]; if (p[i + 1] < b[1]) b[1] = p[i + 1]; if (p[i + 1] > b[3]) b[3] = p[i + 1]; } return b; };
// the ground of the piece being painted: metres to the kerb, metres to the middle of the street, a number for the plot, and which line it is
/** houses where the map of patterns is empty: a loose row of farms */
const WHOLE = 1500 /* metres: larger towns always have streets of their pattern */, FARM = { w: 11, d: 9, s: 8, g: 13, t: .1, u: .7, r: 0, z: .35, y: .2, high: 3.4 };
const PARK = { r: 99, h: 0x7f, roof: 0, back: 0, pm: 1, lot: 20 }; let R = new Float32Array(0), D = null, S = null, N = null, SPOT = { r: 0, h: 0, roof: 0, back: 0, pm: 0, lot: 0 };
const room = n => { if (R.length < n) { R = new Float32Array(n); D = new Float32Array(n); S = new Float32Array(n); N = new Int32Array(n); } };
/** one piece of ground's look at the town. Only good until the next await: all views of a worker share one memory */
export class View {
  constructor(city, v) { this.c = city; Object.assign(this, v); }
  /** streets that may touch a box [lon, lat, lon, lat] */
  lines(b) { this.c.now = this; const o = [], e = LONG / M, f = e / Math.max(.02, Math.cos(this.lat * RAD)); this.c.blocks([b[0] - f, b[1] - e, b[2] + f, b[3] + e], (B, x0, y0, x1, y1, t) => this.c.squares(B, x0, y0, x1, y1, s => { for (const l of s.L) if (l.box[2] >= b[1] && l.box[0] <= b[3] && l.box[3] + t >= b[0] && l.box[1] + t <= b[2]) o.push(l); })); return o; }
  /** for a grid of w x w points at LA, LO: what is the street beside each? Then spot(i) */
  paint(LA, LO, w, cell) {
    const n = w * w, la0 = LA[n >> 1], lo0 = LO[n >> 1], cl = Math.cos(la0 * RAD), X = i => { let d = LO[i] - lo0; if (d > 180) d -= 360; if (d < -180) d += 360; return d * M * cl; }, Y = i => (LA[i] - la0) * M, e = WIDE / M, c = [0, w - 1, n - w, n - 1], xs = c.map(X), ys = c.map(Y), b = [lo0 + Math.min(...xs) / (M * cl) - e / cl, la0 + Math.min(...ys) / M - e, lo0 + Math.max(...xs) / (M * cl) + e / cl, la0 + Math.max(...ys) / M + e];
    this.sketched = cell > 15; if (this.sketched) return this.painted = this.sketch(LA, LO, n, b, L => this.draw(L, xs, ys, w, cell, la0, lo0, cl)); const L = this.L = this.lines(b); this.painted = L.length > 0; if (!L.length) return false; room(n); R.fill(1e9, 0, n); N.fill(-1, 0, n);
    this.draw(L, xs, ys, w, cell, la0, lo0, cl); return true;
  }
  /** lines into the ground of the piece: keeps for every point the nearest kerb */
  draw(L, xs, ys, w, cell, la0, lo0, cl) {
    const k = w - 1, ax = xs[0], ay = ys[0], ux = (xs[1] - ax) / k, uy = (ys[1] - ay) / k, vx = (xs[2] - ax) / k, vy = (ys[2] - ay) / k, det = ux * vy - vx * uy; this.g = { ax, ay, ux, uy, vx, vy, det, la0, lo0, cl, w };
    for (let q = 0; q < L.length; q++) { const { p, s, hw } = L[q]; if (!p) continue; /* already drawn by sketch() */ const P = i => { let d = p[i + 1] - lo0; if (d > 180) d -= 360; if (d < -180) d += 360; const x = d * M * cl - ax, y = (p[i] - la0) * M - ay; return [(x * vy - y * vx) / det, (y * ux - x * uy) / det]; }; let a = P(0); const E = WIDE / cell + 1.5; // in steps of the grid: over a few kilometres it is as good as straight
      for (let i = 2; i < p.length; i += 2) { const z = P(i), ex = z[0] - a[0], ey = z[1] - a[1], ll = ex * ex + ey * ey || 1e-9, reach = E * Math.sqrt(ll), slant = Math.abs(ey) > 1e-6, x0 = Math.max(0, Math.ceil(Math.min(a[0], z[0]) - E)), x1 = Math.min(k, Math.floor(Math.max(a[0], z[0]) + E)), y0 = Math.max(0, Math.ceil(Math.min(a[1], z[1]) - E)), y1 = Math.min(k, Math.floor(Math.max(a[1], z[1]) + E)), s0 = s[(i >> 1) - 1], sl = s[i >> 1] - s0;
        for (let y = y0; y <= y1; y++) { let xa = x0, xb = x1; const dy = y - a[1]; if (slant) { const m = a[0] + dy * ex / ey, h = reach / Math.abs(ey); if (m - h > xa) xa = Math.ceil(m - h); if (m + h < xb) xb = Math.floor(m + h); }
          for (let x = xa, o = y * w + xa; x <= xb; x++, o++) { const dx = x - a[0]; let t = (dx * ex + dy * ey) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t; const fx = dx - ex * t, fy = dy - ey * t, r2 = (fx * fx + fy * fy) * cell * cell, lim = R[o] + hw; if (lim <= 0 || r2 >= lim * lim) continue; const d = Math.sqrt(r2); R[o] = d - hw; D[o] = dx * ey - dy * ex < 0 ? -d : d; S[o] = s0 + sl * t; N[o] = q; } }
        a = z; } }
  }
  /** paint() for pieces so far away that a street is thinner than a step of the grid: straight from the plan */
  sketch(LA, LO, n, b, draw) {
    room(n); R.fill(1e9, 0, n); N.fill(-1, 0, n); this.c.now = this; const c = this.c, L = this.L = [], by = new Map(), o = { d: 0, s: 0, cl: 0, id: 0 };
    c.blocks(b, (B, x0, y0, x1, y1, t) => { if (x1 <= x0 || y1 <= y0) return; const at = c.town.sketch(B.bx, B.by, [x0, y0, x1, y1]), k = M * B.cl; for (let i = 0; i < n; i++) {
      let e = LO[i] - t - B.lon0; if (e > 180) e -= 360; if (e < -180) e += 360; const x = e * k, y = (B.lat0 - LA[i]) * M; if (x < 0 || y < 0 || x >= B.W || y >= B.H || !at(x, y, o)) continue; const cx = Math.floor(x / B.W * 128), cy = Math.floor(y / B.H * 128), id = Math.imul(o.id ^ cy * 128 + cx, 0x01000193) ^ o.cl; let q = by.get(id);
      if (q === undefined) { const T = c.at.house(B.bx * 128 + cx, B.by * 128 + cy); by.set(id, q = L.length); L.push({ id, cl: o.cl, type: T, hw: half(T, c.style(LA[i], LO[i]), o.cl) }); } D[i] = o.d; R[i] = Math.abs(o.d) - L[q].hw; S[i] = OFF + o.s; N[i] = q; }
      c.near(B, x0, y0, x1, y1, l => { const T = l.t, [la, lo] = c.town.geo(B, l.p[0], l.p[1]); L.push({ id: text(l.r), type: T, hw: half(T, c.style(la, lo), 6), ...c.world(B, l) }); }, true); }); draw(L); return true;
  }
  /** at point i of the grid: r metres from the kerb (negative on the street), h a random number of the plot, roof the share of the ground under roofs, back: behind the houses, pm how much of a town it is. Ground without a street is a park or a common. The same object every time */
  spot(i) {
    if (!this.painted) return PARK; const q = N[i]; if (q < 0 || R[i] > WIDE) return PARK; const l = this.L[q], t = l.type, o = SPOT, d = Math.abs(D[i]); o.r = R[i]; o.roof = o.back = 0; o.pm = 1; if (!t) { o.h = l.id; o.lot = 20; return o; }
    const lot = o.lot = Math.max(6, t.w + t.g * (1 - t.t)), step = t.d + Math.max(1.5, t.g), rows = 1 + t.r, deep = t.s + rows * step, row = Math.max(0, Math.floor((d - t.s) / step)); o.h = hash(l.id, Math.floor(S[i] / lot), D[i] < 0 ? 1 : 0, row); o.pm = 1 - smooth(deep + 6, deep + 26, d) * (1 - smooth(14, 0, R[i]));
    o.roof = clamp((d - t.s + 1) / 3, 0, 1) * clamp((deep - d) / 4, 0, 1) * t.u * Math.min(1, t.w / lot) * Math.min(1, t.d / step * 1.15) * STANDS; o.back = d > t.s + t.d && d < deep + 8 ? 1 : 0; return o;
  }
  /** light of the lamps of the nearest street at point i (lamps.js). step, h: metres between lamps and up to them; one: every second lamp only in small streets; used: light people use here */
  glow(i, cell, step, h, one, used) { if (!this.painted) return 0; const q = N[i]; if (q < 0 || R[i] > WIDE) return 0; const l = this.L[q], rank = l.cl === 5 ? 2 : l.cl === 6 || l.cl === undefined ? 1 : 0; return lit(l.id, rank, used) ? row(S[i], Math.abs(D[i]) - l.hw, rank === 1 && one ? step * 2 : step, h, cell) * (1 - (Math.max(0, R[i]) / WIDE) ** 2) : 0; }
  /** which line of L is the street beside point i of the grid, and how it runs there: radians from east to north */
  line(i) { return N[i]; }
  along(i) { const { w, ux, uy, vx, vy, det } = this.g, a = N[i], f = q => N[q] === a ? D[q] : NaN, dx = f(i + 1) - f(i - 1), dy = f(i + w) - f(i - w); if (!(Math.abs(dx) + Math.abs(dy) > 1e-3)) return 0; /* the way D does not change */ const gx = (dx * vy - dy * uy) / det, gy = (dy * ux - dx * vx) / det; return Math.atan2(gx, -gy); }
  /** free(polygon) for the roads of roads(): does a yard keep off every street? */
  clear(R) {
    const G = 24, Q = new Map(), key = (a, b) => a * 4096 + b; for (const r of R) for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], s = [a[0], a[1], b[0] - a[0], b[1] - a[1], (r.hw + .3) ** 2], e = r.hw + 1; for (let v = Math.floor((Math.min(a[1], b[1]) - e) / G); v <= Math.floor((Math.max(a[1], b[1]) + e) / G); v++) for (let u = Math.floor((Math.min(a[0], b[0]) - e) / G); u <= Math.floor((Math.max(a[0], b[0]) + e) / G); u++) { const k = key(u, v); let l = Q.get(k); if (!l) Q.set(k, l = []); l.push(s); } }
    const on = (x, y) => { const l = Q.get(key(Math.floor(x / G), Math.floor(y / G))); if (l) for (const [a, b, X, Y, h] of l) { let k = ((x - a) * X + (y - b) * Y) / (X * X + Y * Y || 1); k = k < 0 ? 0 : k > 1 ? 1 : k; if ((x - a - X * k) ** 2 + (y - b - Y * k) ** 2 < h) return true; } return false; };
    return P => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5); for (let k = 0; k < n; k++) if (on(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) return false; } return true; };
  }
  /** the box of a piece with `pad` metres around it, F its frame, half its half size */
  box(F, half, pad) { const b = [1e9, 1e9, -1e9, -1e9], w = half + pad; for (const [e, n] of [[-w, -w], [w, -w], [-w, w], [w, w]]) { const g = F.toLL(e, n); let lo = g.lon; if (lo - this.lon > 180) lo -= 360; if (lo - this.lon < -180) lo += 360; b[0] = Math.min(b[0], lo); b[1] = Math.min(b[1], g.lat); b[2] = Math.max(b[2], lo); b[3] = Math.max(b[3], g.lat); } return b; }
  /** the streets around a piece for street.js: pieces of one street that follow each other become one road, so that wires, lamps and lines run through its crossings. wet(east, north): water, where streets stop */
  roads(F, half, pad, wet = () => false, out = []) {
    const by = new Map(), near = half + pad, E = new Float64Array(4); for (const l of this.lines(this.box(F, half, pad))) { let a = by.get(l.id); if (!a) by.set(l.id, a = []); a.push(l); }
    for (const [id, a] of by) { a.sort((x, y) => x.s[0] - y.s[0]); let run = null, last = null; for (const l of a) {
      const joins = last && Math.abs(last.s[last.s.length - 1] - l.s[0]) < .01 && Math.abs(last.p[last.p.length - 2] - l.p[0]) < 1e-6 && Math.abs(last.p[last.p.length - 1] - l.p[1]) < 1e-5 && last.hw === l.hw && last.cl === l.cl; if (!joins) run = null; last = l;
      let x0 = 0, y0 = 0, s0 = 0; for (let i = 0; i < l.s.length; i++) { F.plane(l.p[i * 2], l.p[i * 2 + 1], E); const x = E[0], y = E[1], s = l.s[i]; if (i) { const m = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / 24)); for (let k = run ? 1 : 0; k <= m; k++) { const t = k / m, e = x0 + (x - x0) * t, n = y0 + (y - y0) * t; if (Math.abs(e) > near || Math.abs(n) > near || wet(e, n)) { run = null; continue; } if (!run) out.push(run = { P: [], hw: l.hw, rank: l.cl === 5 ? 2 : l.cl === 6 ? 1 : 0, oneway: 0, dirt: l.dirt, bridge: false, id, len: 1e9, tile: null, plan: true }); run.P.push([e, n, s0 + (s - s0) * t, 1]); } } x0 = x; y0 = y; s0 = s; } } }
    for (let i = out.length - 1; i >= 0; i--) if (out[i].plan && out[i].P.length < 2) out.splice(i, 1); return out;
  }
  /** calls put(house, east, north) for every house within `pad` metres of a piece */
  homes(F, half, pad, put) {
    const b = this.box(F, half, pad), w = half + pad, E = new Float64Array(4); this.c.now = this; this.c.blocks(b, (B, x0, y0, x1, y1) => { for (let j = Math.floor(y0 / HQ); j <= Math.floor(Math.min(y1, B.H - 1e-6) / HQ); j++) for (let i = Math.floor(x0 / HQ); i <= Math.floor(Math.min(x1, B.W - 1e-6) / HQ); i++) for (const h of this.c.lots(B, i, j)) { if (h.x < x0 - 1 || h.x > x1 + 1 || h.y < y0 - 1 || h.y > y1 + 1) continue; F.plane(h.lat, h.lon, E); if (Math.abs(E[0]) <= w && Math.abs(E[1]) <= w) put(h, E[0], E[1]); } });
  }
}
/** how much of the ground at a spot is town; urb 0..1 from the outline of the settlement. Along a grown street all of it, else where the outline is sure */
export const share = (q, urb, v) => q === PARK || v.sketched ? smooth(.18, .27, urb) * q.pm : q.pm;
/** the colour of town ground at a spot, for the processor (terrain.js) and the graphics card (gpukit.js) alike: red, green, blue and what is left of the trees go into o. s: town numbers of the country, urb 0..1 how built-up, pn noise, far: the houses themselves are not drawn yet */
export function tint(q, s, urb, pn, cell, far, o) {
  const open = s.paved && !far ? smooth(26, 46, q.r) : 0 /* behind the plots along the streets lies no pavement but a park */, g = lerp(s.green, s.park || 0, open), rnd = (q.h & 255) / 255, tone = q.h >>> 8, bare = 1 - g, road = clamp(.5 - q.r / cell, 0, 1) * clamp(s.street_m / cell, 0, 1), fade = clamp(cell / q.lot * 1.5 - .3, 0, 1), e = far ? clamp(g * .9 + pn * .3, 0, 1) : clamp((g - .5 * rnd + pn * .4) * 1.6, 0, 1), walk = clamp(1 - Math.abs(q.r - 1.4) / 1.6, 0, 1) * clamp(2.4 / cell, 0, 1);
  let yr_ = 0, yg_ = 0, yb_ = 0; const yr = lerp(.21 + .07 * bare, .075, e), yg = lerp(.19 + .03 * bare, .112, e), yb = lerp(.165 - .03 * bare, .036, e), rf = far ? lerp((U(q.h, 1) < q.roof ? 1 : 0) * Math.min(1, q.roof * 6), q.roof, fade) * .95 : 0, one = s.roofs[tone % s.roofs.length], all = s.roof_mean ||= [0, 1, 2].map(m => s.roofs.reduce((a, c) => a + c[m], 0) / s.roofs.length);
  if (s.paved) { const v = s.paved * (1 - e * .5) * (1 - open); yr_ = lerp(yr, .175, v); yg_ = lerp(yg, .168, v); yb_ = lerp(yb, .158, v); } else { yr_ = yr; yg_ = yg; yb_ = yb; }
  const r0 = lerp(one[0], all[0], fade), r1 = lerp(one[1], all[1], fade), r2 = lerp(one[2], all[2], fade) /* house by house, further out the town's average */, rl = r0 * .3 + r1 * .6 + r2 * .1, v = lerp(.5 + .85 * (tone >> 8 & 255) / 255, .97, fade); // from afar a roof comes with its shade, its yard and its dust
  o[0] = lerp(lerp(lerp(yr_, .28, walk), (r0 * .55 + rl * .45) * .8 * v, rf), .085, road); o[1] = lerp(lerp(lerp(yg_, .27, walk), (r1 * .55 + rl * .45) * .8 * v, rf), .085, road); o[2] = lerp(lerp(lerp(yb_, .255, walk), (r2 * .55 + rl * .45) * .8 * v, rf), .088, road); o[3] = q === PARK ? 1 : q.r > 1 ? lerp(g * .35 * (q.back ? 1.6 : .1), 1, open) : 0; return o;
}
