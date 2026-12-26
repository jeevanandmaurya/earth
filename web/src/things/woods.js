// Woods from afar. Near trees are drawn one by one by plants.js; where their pictures end, a crown for each group of trees goes on to the horizon.
import { SHAPE, TREE } from '../thin.js'; import { hash, clamp, lerp } from '../math.js';
const AS = { conifer: SHAPE.cone, candelabra: SHAPE.umbrella, palm: SHAPE.umbrella, banana: SHAPE.umbrella, bamboo: SHAPE.round, tree: SHAPE.round };
/** squares a group of trees stands for: 25 m on pieces of 610 m and 1.2 km, 51 m on those of 2.4 km */
const PER = { 14: 24, 13: 48, 12: 48 };
export function far(c) {
  const N = PER[c.l]; if (!N || !c.land) return; const { grid, T, thin } = c, com = T.flora.community(c.lat, c.lon, c.biome).c, mix = kinds(T, com, c.biome); if (!mix) return; const step = c.size / N, wide = c.l === 12;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = hash(c.f, c.x * N + i, c.y * N + j, wide ? 78 : 77), R = k => (hash(h, k) & 0xffff) / 65536, gx = (i + R(1)) / N * 128, gy = (j + R(2)) / N * 128, k = c.at(gx, gy), tree = grid.VEG[k * 4]; if (tree < .06 || grid.W[k] < .5) continue; const town = grid.URBF[k] > .2; if (R(3) > (town ? tree * .8 : tree * 1.25)) continue;
    const s = pick(mix, R(4)), H = lerp(s.h[0], s.h[1], .25 + .6 * R(5)) * (town ? .8 : 1) * lerp(.6, 1, clamp(tree * 2.2, 0, 1)), one = H * s.wide, w = tree > .45 ? step * (1.05 + .35 * R(6)) : Math.min(step * 1.1, one * (1.1 + 1.4 * tree)), g = c.ground(gx, gy);
    thin.put(s.shape === SHAPE.cone && w > one * 1.8 ? SHAPE.round : s.shape, c.spot(gx, gy), 0, w, w, H, s.leaf, g, { from: c.l === 14 ? TREE : 0, rank: R(7), seed: h >>> 9 });
  }
}
const MIX = new Map();
/** the trees of a community: heights, width by height, shape and colour of the leaves */
function kinds(T, com, biome) { const id = com.id; if (MIX.has(id)) return MIX.get(id); const P = T.flora.plants, o = []; let t = 0; for (const [k, w] of com.m.canopy.e) { const p = P[k]; if (!AS[p.form] && AS[p.form] !== 0) continue; t += w; o.push({ t, h: p.height_m, wide: 2 * (p.crown?.[1] || .3), shape: AS[p.form], leaf: p.leaf?.color || [.06, .09, .035] }); } for (const e of o) e.t /= t; const r = o.length ? o : null; MIX.set(id, r); return r; }
const pick = (m, q) => { for (const e of m) if (q < e.t) return e; return m[m.length - 1]; };
