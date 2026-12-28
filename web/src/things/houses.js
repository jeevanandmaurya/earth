// Houses. Near ones are built by house.js; these are the same houses from further away, a box with a roof each, and further out a whole row of them in one.
import { hash, clamp, lerp, meets, rect } from '../math.js'; import { distant } from '../house.js'; import { fields, back } from './woods.js'; import { roadWidth } from '../street.js'; import { BLOCK } from '../townplan.js';
/** half the width of a square around the middle that holds the whole piece: pieces are slanted away from the middle of a cube face */
const reach = F => { let m = 0; for (const [a, b] of [[0, 0], [64, 0], [0, 64], [64, 64]]) { const p = F.toEN(a, b); m = Math.max(m, Math.abs(p[0]), Math.abs(p[1])); } return m; };
/** steps of the grid that towers and landmarks stand on: no small house there. room: metres */
function taken(c, room) {
  if (!c.held.length) return null; const m = new Uint8Array(129 * 129), F = c.F; for (const R of c.held) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [e, n] of R) { const g = F.inv(e, n); x0 = Math.min(x0, g[0] * 2); y0 = Math.min(y0, g[1] * 2); x1 = Math.max(x1, g[0] * 2); y1 = Math.max(y1, g[1] * 2); }
    const k = Math.ceil(room / c.cell) + 1, a = R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? -1 : 1; for (let j = Math.max(0, Math.floor(y0) - k); j <= Math.min(128, Math.ceil(y1) + k); j++) for (let i = Math.max(0, Math.floor(x0) - k); i <= Math.min(128, Math.ceil(x1) + k); i++) { if (m[j * 129 + i]) continue; const [e, n] = F.toEN(i / 2, j / 2); let far = -1e9; for (let v = 0; v < R.length; v++) { const p = R[v], q = R[(v + 1) % R.length], x = q[0] - p[0], y = q[1] - p[1]; far = Math.max(far, a * ((e - p[0]) * y - (n - p[1]) * x) / (Math.hypot(x, y) || 1)); } if (far < room) m[j * 129 + i] = 1; } }
  return m;
}
const U1 = h => (h & 0xffff) / 65536;
export function far(c) {
  if (c.l === 11) return blocks(c); if (!c.city || !(c.people > 0)) return; const { F, thin } = c, way = c.grid.way, size = (q, w) => clamp((q.h * Math.sqrt(w)) / 400, 0, 1), rank = (q, w, sd) => .55 * (1 - size(q, w)) + .4 * (hash(sd, 91) & 255) / 255 * (size(q, w) < .9 ? 1 : 0); // small ones go first, but some of every quarter stay
  const road = (k, room) => way && way.w[k] > 0 && way.d[k] < roadWidth(way.w[k]) / 2 + room; // no house on a main road
  if (c.l === 13) farms(c, road);
  if (c.l === 13) c.T.houses(F, reach(F), 0, h => { // one by one, at the very places where they will be built
    if (!F.own(h.e, h.n) || c.held.length && meets(c.held, h.R)) return; const p = F.at(h.e, h.n); if (p[3] < .5) return; const o = h.lot; if (road(c.of(h.e, h.n), Math.min(o.w, o.d) * .5)) return; const q = distant({ sd: h.sd, floors: h.floors, area: o.w * o.d, wide: Math.min(o.w, o.d), tower: h.tower, type: h.type }, c.kit), long = o.w >= o.d;
    thin.put(q.shape, p, o.a + (long ? 0 : Math.PI / 2), long ? o.w : o.d, long ? o.d : o.w, q.h, q.roof, q.wall, { seed: h.sd >>> 9, rank: rank(q, o.w * o.d, h.sd) });
  });
  else if (c.l === 12) { // rows of houses: every second step of the grid, 38 m
    const no = taken(c, 9), s = c.style, st = c.kit.house.storeys, X = c.city, AREA = (c.size / 64) ** 2 * .8 /* measured against the houses of level 13 on the same ground: tests/far.test.mjs */; for (let j = 1; j < 128; j += 2) for (let i = 1; i < 128; i += 2) {
      const k = c.at(i, j); if (c.grid.URBF[k] < .2 || c.grid.W[k] < 1 || no && no[j * 129 + i]) continue; const o = X.spot(k); if (!(o.roof > .02)) continue; const h = hash(o.h, i, j), R = n => (hash(h, n) & 0xffff) / 65536;
      const t = X.L[X.line(k)]?.type; if (!t) continue; const area = AREA * (1 + .2 * (t.fill || 0)); /* gaps in closed streets are built on too */ let w = clamp(t.w * (2 + 1.5 * R(3)), 14, 60), d = clamp(t.d * 1.2, 8, 30); const full = Math.sqrt(clamp(o.roof * o.pm * area / (w * d), 1, 3)); w *= full; d *= full; /* where houses stand close a row stands for more of them */ if (R(1) * w * d > o.roof * o.pm * area || road(k, d * .5)) continue; /* as much roof as the single houses have */ const core = c.core(c.grid.LA[k], c.grid.LO[k]); const fl = c.T.floors(c.grid.LA[k], c.grid.LO[k], t.high, core, st, R(2)), q = distant({ sd: h, floors: fl, area: t.w * t.d, wide: Math.min(t.w, t.d), type: c.T.type(c.grid.LA[k], c.grid.LO[k], t.w, t.d, fl, R(9)) }, c.kit); thin.put(q.shape, c.spot(i, j), X.along(k), w, d, q.h, q.roof, q.wall, { seed: h >>> 9, rank: rank(q, w * d / 4, h) });
    } }
}
/** the houses of single farms, on the 24 m squares where Farm.grow() puts them */
function farms(c, road) {
  const seen = new Set(); for (const e of fields(c)) { if (!e || !(e.f.yard > 0)) continue; const { f } = e, big = f.P.hr > 40, m = c.F.toEN(e.gx / 2, e.gy / 2);
    for (let a = -1; a < 1; a++) for (let b = -1; b < 1; b++) { const h = hash(f.ph, a, b, f.id), key = h + ',' + f.ph; if (seen.has(key)) continue; seen.add(key); if ((hash(h, 1) & 0xffff) / 65536 >= (a === 0 && b === 0 ? 1 : big ? .7 : .35)) continue;
      const [x, y] = back(f, (a + .5) * 24 - f.hx, (b + .5) * 24 - f.hy), E = m[0] + x, N = m[1] + y; if (!c.F.own(E, N)) continue; const p = c.F.at(E, N); if (p[3] < 1) continue; const [w, d, t] = big && a !== 0 ? [15, 28, 7.5] : f.P.hr < 30 ? [6, 8, 3.6] : [9, 12.5, 6.2], a_ = Math.atan2(f.c, f.s); if (road(c.of(E, N), w * .5) || c.held.length && meets(c.held, rect(E, N, a_, d, w))) continue; const q = distant({ sd: h, floors: Math.max(1, Math.round(t * .8 / 3)), area: w * d, wide: w }, c.kit); c.thin.put(q.shape, p, a_, d, w, q.h, q.roof, q.wall, { seed: h >>> 9, rank: .1 }); } }
}
/** from 22 to 45 km a pixel is 20 to 40 m: whole blocks of houses, 60 to 130 m wide, one for a square of 76 m at most. As much roof as the map of roofs has there, as high as the kind of quarter (patterns.bin), in the mean colours of a few houses */
function blocks(c) {
  const X = c.kinds; if (!X || !(c.people > 0)) return; const { grid, thin, kit } = c, { LA, LO, URBF, W, way } = grid, st = kit.house.storeys, area = (c.size / 64) ** 2, no = taken(c, 15), mean = (a, b, d) => a.map((v, i) => (v + b[i] + d[i]) / 3); X.c.now = X;
  for (let j = 1; j < 128; j += 2) for (let i = 1; i < 128; i += 2) {
    const k = c.at(i, j); if (URBF[k] < .25 || W[k] < 1 || no && no[j * 129 + i] || way && way.w[k] > 0 && !way.rail[k] && way.d[k] < way.w[k] / 2 + 16) continue; const la = LA[k], lo = LO[k], cx = Math.floor((lo + 180) / BLOCK * 128), cy = Math.floor((90 - la) / BLOCK * 128), t = X.c.at.house(cx & 32767, cy); if (!t) continue;
    const h = hash(c.f, c.x * 128 + i, c.y * 128 + j, 87), R = n => (hash(h, n) & 0xffff) / 65536, roof = clamp(X.lived.roofs(la, lo) * SEEN, .03, .32 /* denser than this no town grows */) * area; let w = 55 + 35 * R(2), d = 34 + 16 * R(3); const full = Math.sqrt(clamp(roof / (w * d), 1, 2)); w *= full; d *= full; if (R(1) * w * d > roof) continue;
    const core = c.core(la, lo); const fl = c.T.floors(la, lo, t.high, core, st, .2 + .6 * R(4)), one = n => distant({ sd: hash(h, n), floors: fl, area: t.w * t.d, wide: Math.min(t.w, t.d), type: c.T.type(la, lo, t.w, t.d, fl, U1(hash(h, n, 3))) }, kit), a = one(5), b = one(6), e = one(7);
    thin.put(a.shape, c.spot(i + (R(10) - .5) * .8, j + (R(11) - .5) * .8), (hash(cx, cy, 88) & 255) / 256 * Math.PI + (R(8) < .4 ? Math.PI / 2 : 0), w, d, (a.h + b.h + e.h) / 3, mean(a.roof, b.roof, e.roof), mean(a.wall, b.wall, e.wall), { seed: h >>> 9, rank: R(9) });
  }
}
const SEEN = .8; // roofs of the grown towns over those of the map, measured in tests/far.test.mjs
