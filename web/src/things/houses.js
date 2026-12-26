// Houses. Near ones are built by house.js; these are the same houses from further away, a box with a roof each, and further out a whole row of them in one.
import { SHAPE } from '../thin.js'; import { hash, clamp, lerp } from '../math.js'; import { distant } from '../house.js'; import { meets } from '../things.js'; import { fields, back } from './woods.js'; import { roadWidth } from '../street.js';
/** half the width of a square around the middle that holds the whole piece: pieces are slanted away from the middle of a cube face */
const reach = F => { let m = 0; for (const [a, b] of [[0, 0], [64, 0], [0, 64], [64, 64]]) { const p = F.toEN(a, b); m = Math.max(m, Math.abs(p[0]), Math.abs(p[1])); } return m; };
export function far(c) {
  if (!c.city || !(c.people > 0)) return; const { F, thin } = c, way = c.grid.way, size = (q, w) => clamp((q.h * Math.sqrt(w)) / 400, 0, 1), rank = (q, w, sd) => .55 * (1 - size(q, w)) + .4 * (hash(sd, 91) & 255) / 255 * (size(q, w) < .9 ? 1 : 0); // small ones go first, but some of every quarter stay
  const road = (k, room) => way && way.w[k] > 0 && way.d[k] < roadWidth(way.w[k]) / 2 + room; // no house on a main road
  if (c.l === 13) farms(c);
  if (c.l === 13) c.T.houses(F, reach(F), 0, h => { // one by one, at the very places where they will be built
    if (!F.own(h.e, h.n) || c.held.length && meets(c.held, h.R)) return; const p = F.at(h.e, h.n); if (p[3] < .5) return; const o = h.lot; if (road(c.of(h.e, h.n), Math.min(o.w, o.d) * .5)) return; const q = distant({ sd: h.sd, floors: h.floors, area: o.w * o.d, wide: Math.min(o.w, o.d), tower: h.tower }, c.kit), long = o.w >= o.d;
    thin.put(q.shape, p, o.a + (long ? 0 : Math.PI / 2), long ? o.w : o.d, long ? o.d : o.w, q.h, q.roof, q.wall, { seed: h.sd >>> 9, rank: rank(q, o.w * o.d, h.sd) });
  });
  else if (c.l === 12) { // rows of houses: every second step of the grid, 38 m
    const s = c.style, st = c.kit.house.storeys, X = c.city, area = (c.size / 64) ** 2 * .8 /* measured against the houses of level 13 on the same ground: tests/far.test.mjs */; for (let j = 1; j < 128; j += 2) for (let i = 1; i < 128; i += 2) {
      const k = c.at(i, j); if (c.grid.URBF[k] < .2 || c.grid.W[k] < 1) continue; const o = X.spot(k); if (!(o.roof > .02)) continue; const h = hash(o.h, i, j), R = n => (hash(h, n) & 0xffff) / 65536;
      const t = X.L[X.line(k)]?.type; if (!t) continue; const core = c.core(c.grid.LA[k], c.grid.LO[k]); let fl = t.high / 3.1 * (.65 + .8 * R(2)); if (core > .25) fl = Math.max(fl, lerp(st[0], st[1], clamp(core * 1.6 + (R(2) - .5) * .8, 0, 1))); fl = Math.max(1, Math.round(fl));
      let w = clamp(t.w * (2 + 1.5 * R(3)), 14, 60), d = clamp(t.d * 1.2, 8, 30); const full = Math.sqrt(clamp(o.roof * o.pm * area / (w * d), 1, 3)); w *= full; d *= full; /* where houses stand close a row stands for more of them */ if (R(1) * w * d > o.roof * o.pm * area || road(k, d * .5)) continue; /* as much roof as the single houses have */ const q = distant({ sd: h, floors: fl, area: t.w * t.d, wide: Math.min(t.w, t.d) }, c.kit); thin.put(q.shape, c.spot(i, j), X.along(k), w, d, q.h, q.roof, q.wall, { seed: h >>> 9, rank: rank(q, w * d / 4, h) });
    } }
}
/** the houses of single farms, on the 24 m squares where Farm.grow() puts them */
function farms(c) {
  const seen = new Set(); for (const e of fields(c)) { if (!e || !(e.f.yard > 0)) continue; const { f } = e, big = f.P.hr > 40, m = c.F.toEN(e.gx / 2, e.gy / 2);
    for (let a = -1; a < 1; a++) for (let b = -1; b < 1; b++) { const h = hash(f.ph, a, b, f.id), key = h + ',' + f.ph; if (seen.has(key)) continue; seen.add(key); if ((hash(h, 1) & 0xffff) / 65536 >= (a === 0 && b === 0 ? 1 : big ? .7 : .35)) continue;
      const [x, y] = back(f, (a + .5) * 24 - f.hx, (b + .5) * 24 - f.hy), E = m[0] + x, N = m[1] + y; if (!c.F.own(E, N)) continue; const p = c.F.at(E, N); if (p[3] < 1) continue; const [w, d, t] = big && a !== 0 ? [15, 28, 7.5] : f.P.hr < 30 ? [6, 8, 3.6] : [9, 12.5, 6.2], q = distant({ sd: h, floors: Math.max(1, Math.round(t * .8 / 3)), area: w * d, wide: w }, c.kit); c.thin.put(q.shape, p, Math.atan2(f.c, f.s), d, w, q.h, q.roof, q.wall, { seed: h >>> 9, rank: .1 }); } }
}
