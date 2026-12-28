// What stands near the eye becomes solid: poles, signs, benches, parked cars, tree trunks. Their walls are taken from the very meshes that are drawn (solid.js outline), so
// a new kind of thing is solid without a word about it. Only what lies within reach is kept, and made anew after some steps. Also finds the vehicle one stands beside.
import { sub, enu, dot, clamp } from './math.js'; import { Build, outline, stamp } from './solid.js'; import { Shapes } from './props.js'; import { FOUR, MOVING, headingOf } from './drive.js';
const SOFT = /^(folk|folkh|wear|wearh|pet|beast|fowl|herd|fence|rail)\|/; // people and animals step aside; fences are walls already (solid.js fenceWalls)
export class Touch {
  constructor(earth) { this.earth = earth; this.shape = new Map(); this.at = null; this.when = 0; this.reach = 0; }
  outline(id) { let o = this.shape.get(id); if (o !== undefined) return o; const st = this.earth.plants.street; if (!st.lib.has(id)) return null; /* not drawn yet, so not near */ if (this.shape.size > 900) this.shape.clear(); this.shape.set(id, o = outline(new Float32Array((this.own ||= new Shapes()).mesh(id).v), FOUR.test(id) || MOVING.test(id))); return o; }
  *lists() { for (const n of this.earth.planet.ready) { if (n.road?.props) yield [n.road.props, n.c]; if (n.fit) yield [n.fit, n.c]; } }
  /** call f(id, list, index, offset from C) for every thing within r of C that is there at this hour. only: a pattern for the id */
  each(C, r, only, f) {
    const st = this.earth.plants.street, h0 = Math.floor(st.hour) % 24, h1 = st.hour % 1, r2 = r * r;
    for (const [props, c] of this.lists()) { const o = sub(c, C); if (dot(o, o) > (r + 700) ** 2) continue;
      for (const k of st.kinds(props)) { const X = k.x + o[0], Y = k.y + o[1], Z = k.z + o[2]; if (X * X + Y * Y + Z * Z > (r + k.r) ** 2 || only && !only.test(k.id) || st.calm && MOVING.test(k.id)) continue; const T = k.f.hours, part = T ? T[h0] + (T[(h0 + 1) % 24] - T[h0]) * h1 : 1, F = k.F;
        for (let i = 0; i < F.length; i += 8) { const x = F[i] + o[0], y = F[i + 1] + o[1], z = F[i + 2] + o[2]; if (x * x + y * y + z * z > r2 || !F[i + 6] || part !== 1 && Math.abs(F[i] * .7253 + F[i + 1] * .3125 + F[i + 3] * 9.7) % 1 >= part) continue; f(k.id, F, i, [x, y, z]); } } }
  }
  /** bring the walls of near things up to date. C: a point at the feet; r: how far they are wanted */
  near(C, lat, lon, r) {
    const e = this.earth, st = e.plants?.street, now = performance.now(); if (!st || !e.solid) return; const gone = this.at ? Math.hypot(...sub(C, this.at)) : 1e9; if (gone < this.reach * .4 && r <= this.reach * 1.2 && now - this.when < (gone > .5 ? 700 : 3000)) return;
    this.at = C; this.when = now; this.reach = r; const B = enu(lat, lon), to = new Build([B.e, B.n, B.u]);
    this.each(C, r, null, (id, F, i, p) => { if (SOFT.test(id)) return; const o = this.outline(id); if (o) stamp(to, o, to.local(p), headingOf(F[i + 3]), [F[i + 4], F[i + 5], F[i + 6]]); });
    for (const n of e.planet.ready) if (n.scatter?.list) { const o = sub(n.c, C); if (dot(o, o) > (r + n.r + 20) ** 2) continue; for (const id in n.scatter.list) { const F = n.scatter.list[id]; for (let i = 0; i < F.length; i += 8) { const h = F[i + 3]; if (h < 2.5) continue; const x = F[i] + o[0], y = F[i + 1] + o[1], z = F[i + 2] + o[2]; if (x * x + y * y + z * z > r * r) continue; const p = to.local([x, y, z]); to.w.push(p[0], p[1], p[0], p[1], p[2] - .5, p[2] + h * .6, p[2] - .5, p[2] + h * .6, -clamp(h * .016, .05, .6)); } } } // a trunk is about a thirtieth of the height thick: estimated
    for (const c of st.cars) if (c !== e.car) { const p = sub(e.carPoint(c), C); if (dot(p, p) > r * r) continue; const o = this.outline(c.id); if (o) stamp(to, o, to.local(p), c.yaw, [c.long, 1, 1]); }
    e.solid.add('near', { basis: Float32Array.from([...B.e, ...B.n, ...B.u]), floors: new Float32Array(0), walls: Float32Array.from(to.w) }, C);
  }
  /** the nearest vehicle of four wheels within r: { id, F, i, p offset, d } */
  vehicle(C, r) { let best = null; this.each(C, r, FOUR, (id, F, i, p) => { const d = Math.hypot(...p); if (!best || d < best.d) best = { id, F, i, p, d }; }); return best; }
}
