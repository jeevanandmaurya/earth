// Houses. Near ones are built by house.js; these are the same houses from further away, a box with a roof each, and further out a whole row of them in one.
import { SHAPE } from '../thin.js'; import { hash, clamp, lerp } from '../math.js'; import { distant } from '../house.js'; import { meets } from '../things.js';
export function far(c) {
  if (!c.city || !(c.people > 0)) return; const { F, thin } = c;
  if (c.l === 13) c.T.houses(F, F.size / 2, 0, h => { // one by one, at the very places where they will be built
    if (!F.own(h.e, h.n) || c.held.length && meets(c.held, h.R)) return; const p = F.at(h.e, h.n); if (p[3] < .5) return; const o = h.lot, q = distant({ sd: h.sd, floors: h.floors, area: o.w * o.d, wide: Math.min(o.w, o.d), tower: h.tower }, c.kit), long = o.w >= o.d;
    thin.put(q.shape, p, o.a + (long ? 0 : Math.PI / 2), long ? o.w : o.d, long ? o.d : o.w, q.h, q.roof, q.wall, { seed: h.sd >>> 9, rank: 1 - clamp((q.h * Math.sqrt(o.w * o.d)) / 400, 0, .95) });
  });
  else if (c.l === 12) { // rows of houses: every second step of the grid, 38 m
    const s = c.style, st = c.kit.house.storeys, X = c.city; for (let j = 1; j < 128; j += 2) for (let i = 1; i < 128; i += 2) {
      const k = c.at(i, j); if (c.grid.URBF[k] < .2 || c.grid.W[k] < 1) continue; const o = X.spot(k); if (!(o.roof > .04)) continue; const h = hash(o.h, i, j), R = n => (hash(h, n) & 0xffff) / 65536; if (R(1) > o.roof * 2.4) continue;
      const t = X.L[X.line(k)]?.type; if (!t) continue; const core = c.core(c.grid.LA[k], c.grid.LO[k]); let fl = t.high / 3.1 * (.65 + .8 * R(2)); if (core > .25) fl = Math.max(fl, lerp(st[0], st[1], clamp(core * 1.6 + (R(2) - .5) * .8, 0, 1))); fl = Math.max(1, Math.round(fl));
      const w = clamp(t.w * (2 + 1.5 * R(3)), 14, 60), d = clamp(t.d * 1.2, 8, 30), q = distant({ sd: h, floors: fl, area: t.w * t.d, wide: Math.min(t.w, t.d) }, c.kit); thin.put(q.shape, c.spot(i, j), X.along(k), w, d, q.h, q.roof, q.wall, { seed: h >>> 9, rank: 1 - clamp(q.h * Math.sqrt(w * d) / 900, 0, .95) });
    } }
}
