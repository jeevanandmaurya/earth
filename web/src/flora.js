// What grows where, and what state it is in today. Pure and deterministic: used by the chunk workers, the
// near-camera planter, earth.query() and the tests.  Realm > biome > community > layer > species.
import { clamp, lerp, smooth, hash, faceDir } from './math.js';
import { noise } from './noise.js';
const BLOCK = [310, 230], FACE_M = 6378137 * Math.PI / 2, HA = 1e4; // metres
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if (P[i + 1] > y !== P[j + 1] > y && x < (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) c = !c; return c; };
const table = m => { const e = Object.entries(m || {}), t = e.reduce((a, x) => a + x[1], 0); return { e, t }; };
const pick = (m, q) => { q *= m.t; for (const [k, w] of m.e) { if (q < w) return k; q -= w; } return m.e.length ? m.e[m.e.length - 1][0] : null; };

export class Flora {
  constructor(tree) {
    const b = this.b = tree.spheres.biosphere; this.plants = b.plants; this.crownExp = b.growth.allometry; this.skew = this.crownExp.size_skew;
    this.provinces = Object.entries(b.provinces).map(([id, p]) => { const x = p.area.filter((_, i) => !(i & 1)), y = p.area.filter((_, i) => i & 1); return { id, ...p, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)], street_: table(p.street), planted_: Object.entries(p.planted) }; });
    this.com = Object.fromEntries(Object.entries(b.communities).map(([id, c]) => [id, { id, ...c, m: Object.fromEntries(['canopy', 'emergent', 'lower', 'shrubs', 'shore'].map(l => [l, table(c[l].mix)])) }]));
  }
  province(lat, lon) { for (const p of this.provinces) { const b = p.box; if (lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3] && inside(p.area, lon, lat)) return p; } return null; }
  /** the community that fills this biome here; borders between provinces wander by some 15 km */
  community(lat, lon, biome) { const p = this.province(lat + noise(lat * 4, lon * 4, 3) * .15, lon + noise(lat * 4, lon * 4, 9) * .15) || this.province(lat, lon); return { p, c: this.com[p?.biomes[biome] || this.b.biomes[biome].community] }; }
  /** kinds that stand here, commonest first */
  species(lat, lon, biome) { const { p, c } = this.community(lat, lon, biome), w = {}; for (const l of ['canopy', 'emergent', 'lower']) if (c[l].per_ha !== 0) for (const [k, v] of c.m[l].e) w[k] = Math.max(w[k] || 0, v / c.m[l].t * (l === 'canopy' ? 1 : .4)); return { community: c.id, province: p?.id || null, realm: p?.realm || null, species: Object.keys(w).sort((a, b) => w[b] - w[a]) }; }
  /** real metres per metre of cube face around a region, so rows keep their spacing everywhere */
  stretch(f, rx, ry, R) { const k = f * 1e6 + rx * 1000 + ry, C = this.s_ ||= new Map(); let v = C.get(k); if (!v) { const e = 1e-4, a = clamp((rx + .5) * R / FACE_M * 2 - 1, -1, 1), b = clamp((ry + .5) * R / FACE_M * 2 - 1, -1, 1), o = faceDir(f, a, b), d = q => Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) / e / (Math.PI / 4); v = (d(faceDir(f, a + e, b)) + d(faceDir(f, a, b + e))) / 2; C.set(k, v); } return v; }
  /** The field block around a point of a cube face (metres on the face), and the plantation on it, if any. */
  block(p, f, X, Y, chance = 1, cold = 18) {
    if (!p?.planted_.length) return null; const R = 24000, rx = Math.floor(X / R), ry = Math.floor(Y / R), a = (hash(f, rx, ry, 77) % 1000) / 1000 * 1.5, c = Math.cos(a), s = Math.sin(a), x0 = rx * R, y0 = ry * R, x = X - x0, y = Y - y0, u = x * c + y * s, v = y * c - x * s, i = Math.floor(u / BLOCK[0]), j = Math.floor(v / BLOCK[1]), h = hash(f * 7919 + rx, ry, i, j); let q = (h & 0xffff) / 65536 / Math.max(1e-6, chance);
    for (const [k, w] of p.planted_) { const t = this.b.plantations[k].coldest_c; if (cold < t[0] || cold > t[1]) continue; if (q < w) return { id: k, d: this.b.plantations[k], u: u - i * BLOCK[0], v: v - j * BLOCK[1], h, k: this.stretch(f, rx, ry, R), back: (uu, vv) => { const m = uu + i * BLOCK[0], n = vv + j * BLOCK[1]; return [m * c - n * s + x0, m * s + n * c + y0]; } }; q -= w; } return null;
  }
  /** share of ground a plantation covers at a point, for the ground picture */
  cover(p, f, u, v, cold) { const b = this.block(p, f, (u + 1) / 2 * FACE_M, (v + 1) / 2 * FACE_M, 1, cold); return b && b.u > 5 && b.v > 5 && b.d.layout !== 'line' ? b.d.cover : 0; }

  /** Trees of one chunk. g: { f, x, y (chunk address), l, size (m), lat, lon, biome, live, coldest (month, C), farm (any crops here?), at(gx, gy) -> [x, y, z, above water],
   *  veg(gx, gy) -> { tree, dry, sand, urb, crop } (0..1), org: chunk centre }. Lists are ordered so that any prefix is a fair sample. */
  scatter(g) {
    const { p, c } = this.community(g.lat, g.lon, g.biome), P = this.plants, tmp = {}, B = this.b.biomes[g.biome], forest = B.trees.cover > .35, S = g.size, per = FACE_M / (1 << g.l) / 128, X0 = g.x * per * 128, Y0 = g.y * per * 128;
    const put = (id, e, u, h, sc = 1) => { const H = P[id].height_m, R = i => (hash(h, i) & 0xffff) / 65536, s = lerp(H[0], H[1], clamp(u, 0, 1)) * sc; (tmp[id] ||= []).push([e[0], e[1], e[2], s, R(6) * 6.283, R(7), R(8), R(9) * .6 + (1 - u) * .4]); };
    const wave = (e, L, o) => noise((g.org[0] + e[0]) / L + o, (g.org[1] + e[1]) / L, (g.org[2] + e[2]) / L) * .5 + .5, planted = new Map();
    const isBlock = (gx, gy, v) => { const t = v.crop > .22 ? 1 : g.live && v.tree > .35 ? B.farm * .8 : 0; return t ? this.block(p, g.f, X0 + gx * per, Y0 + gy * per, t, g.coldest) : null; };
    const layer = (spacing, seed, fn) => { const n = Math.max(1, Math.round(S / spacing)), st = 128 / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = hash(g.f, g.x * n + i, g.y * n + j, seed), R = q => (hash(h, q) & 0xffff) / 65536, gx = (i + R(1)) * st, gy = (j + R(2)) * st; fn(gx, gy, h, R); } };
    // canopy: grouped in open country, broken by gaps in closed forest
    if (B.trees.cover > 0) layer(c.canopy.spacing_m, 5, (gx, gy, h, R) => {
      const v = g.veg(gx, gy); let cov = v.tree; const e = g.at(gx, gy); if (e[3] < .3) return; const town = v.urb > .16, shore = e[3] < c.shore.max_m && !town; if (cov <= 0 && !shore) return;
      if (forest && wave(e, 64, 11) > .76 && R(10) < .75) return; const age = forest && !town ? (.68 + .55 * wave(e, 55, 13) + (R(11) - .5) * .34) * (R(12) < .03 ? 1.28 : 1) : 1; const gr = wave(e, 38, 0), open = 1 - smooth(.35, .8, cov); cov *= lerp(1, 2.6 * smooth(.42, .78, gr), c.clump * open); if (cov > .5 && !town) cov *= 1 - .9 * smooth(.70, .80, wave(e, 27, 5)); if (shore) cov = Math.max(cov, forest ? .8 : .4); if (R(3) > cov) return;
      const b = isBlock(gx, gy, v); if (b && b.d.layout !== 'line') return; if (town) { const t = pick(p?.street_.t ? p.street_ : c.m.canopy, R(4)); put(t, e, R(5) * .75, h, .92); return; }
      const q = clamp(R(4) * (1 - c.clump * .7) + smooth(.12, .88, wave(e, 95, 2)) * c.clump * .7, 0, .9999), id = pick(shore ? c.m.shore : c.m.canopy, q), stand = wave(e, 210, 7), u = Math.pow(R(5), this.skew) * .68 + smooth(.2, .8, stand) * .32;
      put(id, e, u, h, forest ? age * lerp(.62, 1, smooth(.05, .45, v.tree)) : B.trees.cover < .06 ? .55 : 1); // where trees barely grow they stay small
    });
    const wild = v => (forest ? smooth(.05, .5, v.tree) : (1 - v.crop) * (1 - v.sand * .85) * (g.live ? .2 + .8 * smooth(0, .15, v.tree) : 1)) * (1 - smooth(.04, .2, v.urb));
    const extra = (per_ha, m, seed, size) => { if (per_ha > 0 && m.e.length) layer(Math.sqrt(HA / per_ha), seed, (gx, gy, h, R) => { const v = g.veg(gx, gy), e = g.at(gx, gy); if (e[3] < .5 || R(3) > wild(v) || (v.crop > .22 && isBlock(gx, gy, v))) return; put(pick(m, clamp(R(4) * .7 + .3 * wave(e, 60, 4), 0, .999)), e, size(R), h); }); };
    extra(c.emergent.per_ha, c.m.emergent, 21, R => R(5)); extra(c.lower.per_ha, c.m.lower, 23, R => Math.pow(R(5), 2.2) * .55);
    extra(c.dead.logs_per_ha, table({ fallen_log: 1 }), 25, R => R(5) ** 2); extra(c.dead.snags_per_ha, table({ dead_tree: 1 }), 27, R => R(5));
    // rows set out by people
    if (p?.planted_.length && (g.live ? B.farm : g.farm)) for (let j = -1; j <= per * 256 / BLOCK[1] + 1; j++) for (let i = -1; i <= per * 256 / BLOCK[0] + 1; i++) { const b = this.block(p, g.f, X0 + i * BLOCK[0] * .5, Y0 + j * BLOCK[1] * .5, 1, g.coldest); if (b) planted.set(b.h, b); }
    for (const b of planted.values()) { const d = b.d, H = P[d.species], pl = d.plant_m / b.k, row = d.row_m / b.k, line = d.layout === 'line', m = 6; for (let r = 0, v = line ? 2 : m; v < (line ? 3 : BLOCK[1] - 4); v += row, r++) for (let u = m + (d.layout === 'triangle' && r & 1 ? pl / 2 : 0), t = 0; u < BLOCK[0] - 4; u += pl, t++) {
      const h = hash(b.h, r, t, 31), R = q => (hash(h, q) & 0xffff) / 65536; if (R(1) < .035) continue; const jt = Math.min(.5, pl * .06), q = b.back(u + (R(2) - .5) * jt, v + (R(3) - .5) * jt), gx = (q[0] - X0) / per, gy = (q[1] - Y0) / per; if (gx < 0 || gy < 0 || gx >= 128 || gy >= 128) continue; const w = g.veg(gx, gy), hit = isBlock(gx, gy, line ? { crop: w.crop > .12 ? 1 : 0, tree: 0 } : w); if (!hit || hit.h !== b.h || w.urb > .3) continue; const e = g.at(gx, gy); if (e[3] < .6) continue; const age = (b.h >>> 20) / 4096; put(d.species, e, lerp(d.age[0], d.age[1], clamp(age * .75 + R(5) * .25, 0, 1)), h); } }
    const list = {}; for (const id in tmp) { const L = tmp[id].sort((a, b) => a[7] - b[7]); L.forEach((a, i) => { a[7] = (i + .5) / L.length; }); list[id] = L.flat(); } return { list, community: c.id, province: p?.id || null };
  }
}

// ---- the calendar --------------------------------------------------------------------------------------------------
/** 0..1: how far inside the rains of the tropics a day is; edges: days since onset and days since the end */
export function rains(G, lat, day) { const r = G.rains, a = Math.max(0, Math.abs(lat) - r.reference_lat), d = ((day + (lat < 0 ? 182.6 : 0)) % 365.25 + 365.25) % 365.25, on = r.onset_day + r.onset_days_per_degree * Math.min(a, 25), off = r.end_day + r.end_days_per_degree * Math.min(a, 25); return { on, off, day: d }; }
/** State of one kind of plant. T: running monthly mean (C) at the place; rising: is the year warming?
 *  returns turn (0 green .. 1 autumn colour) and bare (share of leaves down) */
export function leafState(G, id, { T, rising, lat, day }) {
  const n = G[id]; if (n.flush_c) { if (rising) return { turn: 0, fresh: 1 - smooth(n.flush_c[1], n.flush_c[1] + 5, T), bare: 1 - smooth(n.flush_c[0], n.flush_c[1], T) }; return { turn: 1 - smooth(n.turn_c[1], n.turn_c[0], T), fresh: 0, bare: 1 - smooth(n.fall_c[1], n.fall_c[0], T) }; }
  if (n.flush_lead_days) { const r = rains(G, lat, day); if (Math.abs(lat) < 3) return { turn: 0, fresh: 0, bare: 0 }; const flush = r.on - n.flush_lead_days, since = (r.day - r.off + 365.25) % 365.25, dry = (flush - r.off + 365.25) % 365.25; if (since > dry) { const k = since - dry; return { turn: 0, fresh: 1 - smooth(0, 45, k), bare: n.bare * (1 - smooth(0, 25, k)) }; } return { turn: smooth(0, n.turn_days, since) * .9, fresh: 0, bare: n.bare * smooth(n.turn_days * .7, n.turn_days * 1.7, since) }; }
  return { turn: 0, fresh: 0, bare: 0 };
}
/** share of a plant in flower (0..1): `day` counts for the north, the south is half a year away */
export function bloom(b, lat, day) { if (!b) return 0; const d = Math.abs(((day + (lat < 0 ? 182.6 : 0) - b.day) % 365.25 + 547.875) % 365.25 - 182.625); return smooth(b.days, b.days * .55, d); }
export const metres = FACE_M;
