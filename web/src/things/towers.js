// Towers and skyscrapers. Near ones are still built by house.js on the plots of the town; from further away a few of them stand for all.
import { SHAPE, LOOK } from '../thin.js'; import { hash, lerp } from '../math.js'; import { distant } from '../house.js';
export function far(c) {
  if (c.l > 12 || !c.cities.length || !(c.people > 0)) return; const s = c.style, step = 90, n = Math.round(c.size / step), g = 128 / n, st = c.kit.house.storeys; // the same squares of 90 m on every level
  const many = 1 << (13 - c.l), N = 13 * many; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = hash(c.f, c.x * N + i, c.y * N + j, 91), R = k => (hash(h, k) & 0xffff) / 65536, gx = (i + .2 + .6 * R(1)) / N * 128, gy = (j + .2 + .6 * R(2)) / N * 128, k = c.at(gx, gy); if (c.grid.URBF[k] < .3 || c.grid.W[k] < 1) continue; const core = c.core(c.grid.LA[k], c.grid.LO[k]);
    if (core < .3 || R(4) > (core - .2) * s.towers * 3) continue; const fl = Math.round(lerp(st[1], s.high, core * (.35 + .65 * R(5))) * (R(8) < .12 ? 1.7 : 1)); if (c.l < 12 && fl * 3 < 40) continue;
    const w = 16 + 20 * R(6), q = distant({ sd: h, floors: fl, area: w * w, wide: w, tower: true }, c.kit); c.thin.put(SHAPE.box, c.spot(gx, gy), R(7) * 1.57, w, w * (.7 + .3 * R(9)), q.h, q.roof, q.wall, { seed: h >>> 9, rank: 0, look: R(10) < .4 ? LOOK.smooth : LOOK.plain });
  }
}
