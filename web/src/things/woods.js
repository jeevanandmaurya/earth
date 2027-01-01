// Woods from afar. Near trees are drawn one by one by plants.js; where their pictures end, a crown for each group of trees goes on to the horizon. How many trees
// stand in a square, which kinds and how tall comes from the same facts as the near ones (communities, streets of the province, the farm plan); how they are
// taken together is written in data/objects/woods.yaml.
import { SHAPE, TREE, SEASON } from '../thin.js'; import { hash, part as U, clamp, lerp, smooth } from '../math.js';
const AS = { conifer: SHAPE.cone, candelabra: SHAPE.umbrella, palm: SHAPE.umbrella, banana: SHAPE.umbrella, bamboo: SHAPE.round, tree: SHAPE.round };
/** squares along a side of a piece: 25 m wide on pieces of 610 m and 1.2 km, 51 m on those of 2.4 km. A square of 1.2 km is the same square with the same trees on its four parts */
const PER = { 14: 24, 13: 48, 12: 48 };
/** the field, if any, around the middle of every square of a piece: [{ f: Farm.at(), i, j }], made once a piece; houses.js asks too */
export function fields(c) {
  if (c.fields) return c.fields; const N = PER[c.l], o = c.fields = new Array(N * N).fill(null), { grid, T } = c; if (!T.farm || !(c.people > 0)) return o;
  for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) { const gx = Math.round((i + .5) / N * 128), gy = Math.round((j + .5) / N * 128), k = c.at(gx, gy); if (grid.VEG[k * 4 + 3] < .2 || grid.URBF[k] > .08 || grid.W[k] < .5) continue; const f = T.farm.at(grid.LA[k], grid.LO[k]); if (f) o[q] = { f, gx, gy, crop: grid.VEG[k * 4 + 3] }; } return o;
}
/** metres across and along the rows of a field -> east, north */
export const back = (f, dx, dy) => [dx * f.c + dy * f.s, -dx * f.s + dy * f.c];
export function far(c) {
  const N = PER[c.l]; if (!N || !c.land) return; const { grid, T, thin, F } = c, { flora } = T, all = T.stands(grid.LA, grid.LO, grid.H[c.at(64, 64)]), kinds = all.kinds.map(({ p, c: com, biome }) => { const cover = T.tree.spheres.biosphere.biomes[biome].trees.cover, wild = mix(flora, com.m.canopy); return { cover, forest: cover > .35, wild, street: p?.street_?.t ? mix(flora, p.street_) : wild, own: com.canopy.spacing_m ** 2 }; }), step = c.size / N, A = step * step, L = fields(c), K = id => c.tree.kind(id);
  /** n trees of one kind that stand in a square, as one crown: as much ground under it as under all of them */
  const stand = (kind, s, n, one, H, p, h) => {
    let w = one; if (n < 1) { if (U(h, 3) > n) return; } else w = Math.max(one, Math.min(one * Math.sqrt(n), step * kind.parts.swell)); if (H < 1.5) return;
    thin.put(w > one * 1.8 ? SHAPE[kind.far.as] : s.shape, p, 0, w, w, H, s.leaf, s.fall, { from: c.l === 14 ? TREE : 0, rank: U(h, 7) * .8 + .2 * clamp(1 - H * w / 500, 0, 1), seed: h >>> 9, season: s.season });
  };
  for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) {
    const h = hash(c.f, c.x * N + i, c.y * N + j, c.l === 12 ? 78 : 77), R = k => U(h, k), e = L[q];
    if (e) { const { f } = e, S = f.P.s, at = (dx, dy) => { const [x, y] = back(f, dx, dy), m = F.toEN(e.gx / 2, e.gy / 2); return F.at(m[0] + x, m[1] + y); };
      const tree = (id, kind, n, dx, dy, crown = 0) => { const s = plant(flora, id); if (!s) return; const t = K(kind), v = t.vary.tall, H = crown ? clamp(crown / s.wide, s.h[0] * .35, s.h[1]) : lerp(s.h[0], s.h[1], lerp(v[0], v[1], R(5))); stand(t, s, n, crown || s.across(H), H, at(dx, dy), h); };
      if (f.yard > 0) { tree(pick(S.edge.trees, R(4)), 'field_tree', .45 * A / 576, (R(1) - .5) * step, (R(2) - .5) * step); continue; } // around the farmhouses
      if (e.crop >= f.need) { const { P } = f, tr = P.slots[f.slot].crop.tree, band = step * 1.1; // a square reaches half that far to either side of an edge
        if (P.gap && P.edge && f.ed < band / 2 && f.ed < f.bd + 1e-6) { const V = f.ex <= f.ey, side = V ? (f.fx < f.w / 2 ? -f.ex : f.ex) : (f.fy < f.l / 2 ? -f.ey : f.ey), t = (R(1) - .5) * step; tree(pick(S.edge.trees, R(4)), 'hedge', A / (band * P.gap), V ? side : t, V ? t : side); continue; }
        if (tr && !f.off) { const id = pick(tr.species, R(4)); tree(id, tr.wild ? 'woodlot' : plant(flora, id)?.palm ? 'palm_grove' : 'orchard', A / (tr.gap_m * tr.row_m), (R(1) - .5) * step * .5, (R(2) - .5) * step * .5, tr.wild ? 0 : tr.crown_m); continue; }
        if (S.field_trees.per_ha) { tree(pick(S.field_trees.species, R(4)), 'field_tree', S.field_trees.per_ha * A / 1e4, (R(1) - .5) * step, (R(2) - .5) * step); continue; } } }
    const gx = (i + R(1)) / N * 128, gy = (j + R(2)) / N * 128, k = c.at(gx, gy), tree = grid.VEG[k * 4]; if (tree < .02 || grid.W[k] < .5 || steep(c, gx, gy) > U(h, 9)) continue; const { cover, forest, wild, street, own } = kinds[all.of ? all.of(gx, gy) : 0], town = grid.URBF[k] > .16, m = town ? street : wild; if (!m) continue;
    const s = choose(m, R(4)), t = K(town ? 'street_trees' : s.palm ? 'palm_stand' : tree > .45 ? (s.shape === SHAPE.cone ? 'conifer_wood' : 'closed_wood') : forest ? 'open_wood' : 'savanna'), v = t.vary.tall;
    const H = lerp(s.h[0], s.h[1], lerp(v[0], v[1], Math.pow(R(5), flora.skew))) * (town ? .92 : forest ? .955 * lerp(.62, 1, smooth(.05, .45, tree)) : cover < .06 ? .55 : 1); stand(t, s, tree * A / own, s.across(H), H, c.spot(gx, gy), h);
  }
}
/** share of the trees that find no hold: none up to 37 degrees, nearly all at 50, as in the ground's own canopy (shaders/terrain.js) */
const steep = (c, gx, gy) => { const H = c.grid.H, x = Math.min(127, Math.max(1, Math.round(gx))), y = Math.min(127, Math.max(1, Math.round(gy))), d = c.size / 64, a = (H[c.at(x + 1, y)] - H[c.at(x - 1, y)]) / d, b = (H[c.at(x, y + 1)] - H[c.at(x, y - 1)]) / d; return .9 * smooth(.20, .36, 1 - 1 / Math.sqrt(1 + a * a + b * b)); };
const PLANT = new Map(), MIX = new Map();
/** a kind of tree as seen from afar, or null for what is no tree */
function plant(flora, id) {
  if (PLANT.has(id)) return PLANT.get(id); const p = flora.plants[id], shape = AS[p?.form], x = flora.crownExp.crown_radius_height_exponent; let o = null;
  if (shape !== undefined) { const r = 2 * (p.crown?.[1] || .3), top = p.height_m[1]; o = { h: p.height_m, wide: r, shape: p.outline === 'umbrella' ? SHAPE.umbrella : shape, palm: p.form === 'palm', leaf: p.leaf?.color || [.06, .09, .035], fall: p.leaf?.autumn || p.leaf?.color || [.06, .09, .035], season: SEASON[p.phenology] || SEASON.evergreen, across: H => r * top * Math.pow(H / top, x) }; } PLANT.set(id, o); return o;
}
/** the trees of a table { e: [[kind, weight]] } with running weights */
function mix(flora, m) { if (!m) return null; if (MIX.has(m)) return MIX.get(m); const o = []; let t = 0; for (const [k, w] of m.e) { const s = plant(flora, k); if (s) o.push([t += w, s]); } for (const e of o) e[0] /= t; const r = o.length ? o : null; MIX.set(m, r); return r; }
/** the trees people set in the towns of a piece: f(0..1) -> one of them, or null */
export const townTrees = c => { const { T } = c, { p, c: com } = T.flora.community(c.lat, c.lon, c.biome), m = mix(T.flora, p?.street_?.t ? p.street_ : com.m.canopy); return m && (q => choose(m, q)); };
const choose = (m, q) => { for (const e of m) if (q < e[0]) return e[1]; return m[m.length - 1][1]; };
const pick = (m, q) => { let t = 0, k; for (k in m) t += m[k]; q *= t; for (k in m) if ((q -= m[k]) < 0) return k; return k; };
