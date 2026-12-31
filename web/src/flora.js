// What grows where, and what state it is in today. Pure and deterministic: used by the chunk workers, the
// near-camera planter, earth.query() and the tests.  Realm > biome > community > layer > species.
import { clamp, lerp, smooth, hash, faceDir } from './math.js';
import { noise } from './noise.js'; import { Wave } from './wave.js';
const BLOCK = [310, 230], FACE_M = 6378137 * Math.PI / 2, HA = 1e4; // metres
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if (P[i + 1] > y !== P[j + 1] > y && x < (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) c = !c; return c; };
const table = m => { const e = Object.entries(m || {}), t = e.reduce((a, x) => a + x[1], 0); return { e, t }; };
const pick = (m, q) => { q *= m.t; for (const [k, w] of m.e) { if (q < w) return k; q -= w; } return m.e.length ? m.e[m.e.length - 1][0] : null; };

const WAVE = new Wave(9), RIM = [[3, 0], [-3, 0], [0, 3], [0, -3]]; // some 15 m to each side, in steps of a piece's grid
/** rows of eight in the order of their last number, which becomes their rank 0..1: numbers are dropped into as many boxes as there are rows, then each box is put in order */
function ranked(a, n) {
  const at = new Uint32Array(n + 1), box = new Uint32Array(n), ord = new Uint32Array(n), o = new Float64Array(n * 8), of = k => { const b = a[k * 8 + 7] * n | 0; return b < 0 ? 0 : b >= n ? n - 1 : b; }; for (let k = 0; k < n; k++) at[(box[k] = of(k)) + 1]++; for (let b = 0; b < n; b++) at[b + 1] += at[b];
  const fill = at.slice(); for (let k = 0; k < n; k++) ord[fill[box[k]]++] = k; for (let i = 1; i < n; i++) { const k = ord[i], v = a[k * 8 + 7]; let j = i; while (j > 0 && a[ord[j - 1] * 8 + 7] > v) { ord[j] = ord[j - 1]; j--; } ord[j] = k; }
  for (let i = 0, q = 0; i < n; i++, q += 8) { const k = ord[i] * 8; for (let m = 0; m < 7; m++) o[q + m] = a[k + m]; o[q + 7] = (i + .5) / n; } return o;
}

export class Flora {
  constructor(tree) {
    const b = this.b = tree.spheres.biosphere; this.plants = b.plants; this.crownExp = b.growth.allometry; this.skew = this.crownExp.size_skew;
    this.provinces = Object.entries(b.provinces).map(([id, p]) => { const x = p.area.filter((_, i) => !(i & 1)), y = p.area.filter((_, i) => i & 1); return { id, ...p, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)], street_: table(p.street), planted_: Object.entries(p.planted) }; });
    this.com = Object.fromEntries(Object.entries(b.communities).map(([id, c]) => [id, { id, ...c, m: Object.fromEntries(['canopy', 'emergent', 'lower', 'shrubs', 'shore'].map(l => [l, table(c[l].mix)])) }])); // the edge of a wood: its tall bushes, and young ones of its undergrowth
    for (const c of Object.values(this.com)) { const e = {}; for (const [k, w] of c.m.shrubs.e) if (this.plants[k].height_m[1] >= 2.5 && ['shrub', 'tree'].includes(this.plants[k].form)) e[k] = w / c.m.shrubs.t; for (const [k, w] of c.m.lower.e) if (['shrub', 'tree', 'conifer'].includes(this.plants[k].form)) e[k] = (e[k] || 0) + w / c.m.lower.t * .5; c.edge_ = Object.keys(e).length ? table(e) : null; }
  }
  province(lat, lon) { for (const p of this.provinces) { const b = p.box; if (lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3] && inside(p.area, lon, lat)) return p; } return null; }
  /** the community that fills this biome here; borders between provinces wander by some 15 km */
  community(lat, lon, biome) { const p = this.province(lat + noise(lat * 4, lon * 4, 3) * .15, lon + noise(lat * 4, lon * 4, 9) * .15) || this.province(lat, lon); return { p, c: this.com[p?.biomes[biome] || this.b.biomes[biome].community] }; }
  /** Which community fills which part of a piece. Climate comes in squares of 3 km and pieces have straight sides, woods have neither: a tree asks for its own place, and the border sways by some hundred metres.
   *  LL(gx, gy) -> [lat, lon] for 0..128 across the piece, biome(lat, lon) -> id. gives { kinds: [{ p, c, biome }], of(gx, gy) -> number of one of them, null where the whole piece has one }. The same for near trees and far crowns */
  stands(LL, biome) {
    const kinds = [], num = new Map(), one = (gx, gy) => { const [lat, lon] = LL(gx, gy), w = 1 / Math.max(.05, Math.cos(lat * Math.PI / 180)), x = lon / w, h = hash(Math.round(lat * 1e5), Math.round(x * 1e5), 25), la = lat + ((h & 1023) / 1023 - .5) * .0014 /* the two mingle over 150 m */ + noise(lat * 160, x * 160, 21) * .010 + noise(lat * 700, x * 700, 22) * .003, lo = lon + (((h >>> 10 & 1023) / 1023 - .5) * .0014 + noise(lat * 160, x * 160, 23) * .010 + noise(lat * 700, x * 700, 24) * .003) * w, b = biome(la, lo), { p, c } = this.community(la, lo, b), k = b + '|' + c.id + '|' + (p?.id || ''); let n = num.get(k); if (n === undefined) { num.set(k, n = kinds.length); kinds.push({ p, c, biome: b }); } return n; };
    one(64, 64); for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) one(i * 128 / 6, j * 128 / 6); if (kinds.length === 1) return { kinds, of: null };
    const got = new Int16Array(65 * 65).fill(-1); return { kinds, of: (gx, gy) => { const i = Math.min(64, Math.max(0, Math.round(gx / 2))), j = Math.min(64, Math.max(0, Math.round(gy / 2))), k = j * 65 + i; return got[k] < 0 ? got[k] = one(i * 2, j * 2) : got[k]; } };
  }
  /** kinds that stand here, commonest first */
  /** a tree that people set there: q which one, u its age: [kind, height in metres] */
  planted(lat, lon, biome, q, u) { const { p, c } = this.community(lat, lon, biome), id = pick(p?.street_?.t ? p.street_ : c.m.canopy, q); if (!id) return null; const H = this.plants[id].height_m; return [id, lerp(H[0], H[1], clamp(u * .8, 0, 1)) * .92]; }
  species(lat, lon, biome) { const { p, c } = this.community(lat, lon, biome), w = {}; for (const l of ['canopy', 'emergent', 'lower']) if (c[l].per_ha !== 0) for (const [k, v] of c.m[l].e) w[k] = Math.max(w[k] || 0, v / c.m[l].t * (l === 'canopy' ? 1 : .4)); return { community: c.id, province: p?.id || null, realm: p?.realm || null, species: Object.keys(w).sort((a, b) => w[b] - w[a]) }; }
  /** real metres per metre of cube face around a region, so rows keep their spacing everywhere */
  stretch(f, rx, ry, R) { const k = f * 1e6 + rx * 1000 + ry, C = this.s_ ||= new Map(); let v = C.get(k); if (!v) { const e = 1e-4, a = clamp((rx + .5) * R / FACE_M * 2 - 1, -1, 1), b = clamp((ry + .5) * R / FACE_M * 2 - 1, -1, 1), o = faceDir(f, a, b), d = q => Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) / e / (Math.PI / 4); v = (d(faceDir(f, a + e, b)) + d(faceDir(f, a, b + e))) / 2; C.set(k, v); } return v; }
  /** The field block around a point of a cube face (metres on the face), and the plantation on it, if any. */
  block(p, f, X, Y, chance = 1, cold = 18) {
    const d = this.field(p, f, X, Y, chance, cold); if (!d) return null; const F = this.F, { rx, ry, c, s, x0, y0, i, j, u, v, h, id } = F, R = 24000;
    return { id, d, u, v, h, k: this.stretch(f, rx, ry, R), back: (uu, vv) => { const m = uu + i * BLOCK[0], n = vv + j * BLOCK[1]; return [m * c - n * s + x0, m * s + n * c + y0]; } };
  }
  /** the plantation at a point or null; which block it is and where in it the point lies is left in this.F */
  field(p, f, X, Y, chance, cold) {
    if (!p?.planted_.length) return null; const R = 24000, rx = Math.floor(X / R), ry = Math.floor(Y / R), F = this.F ||= { f: -1, rx: 0, ry: 0, c: 0, s: 0, x0: 0, y0: 0, i: 0, j: 0, u: 0, v: 0, h: 0, id: '' }; if (F.f !== f || F.rx !== rx || F.ry !== ry) { const a = (hash(f, rx, ry, 77) % 1000) / 1000 * 1.5; F.f = f; F.rx = rx; F.ry = ry; F.c = Math.cos(a); F.s = Math.sin(a); F.x0 = rx * R; F.y0 = ry * R; }
    const x = X - F.x0, y = Y - F.y0, u = x * F.c + y * F.s, v = y * F.c - x * F.s, i = F.i = Math.floor(u / BLOCK[0]), j = F.j = Math.floor(v / BLOCK[1]), h = F.h = hash(f * 7919 + rx, ry, i, j); F.u = u - i * BLOCK[0]; F.v = v - j * BLOCK[1]; let q = (h & 0xffff) / 65536 / Math.max(1e-6, chance);
    for (const [k, w] of p.planted_) { const d = this.b.plantations[k], t = d.coldest_c; if (cold < t[0] || cold > t[1]) continue; if (q < w) { F.id = k; return d; } q -= w; } return null;
  }
  /** share of ground a plantation covers at a point, for the ground picture */
  cover(p, f, u, v, cold) { const b = this.block(p, f, (u + 1) / 2 * FACE_M, (v + 1) / 2 * FACE_M, 1, cold); return b && b.u > 5 && b.v > 5 && b.d.layout !== 'line' ? b.d.cover : 0; }

  /** Trees of one chunk. g: { f, x, y (chunk address), l, size (m), lat, lon, biome, live, coldest (month, C), farm (any crops here?), at(gx, gy) -> [x, y, z, above water],
   *  veg(gx, gy) -> { tree, dry, sand, urb, crop } (0..1), org: chunk centre }. Lists are ordered so that any prefix is a fair sample. */
  scatter(g) {
    const R = (h, q) => (hash(h, q) & 0xffff) / 65536;
    const all = g.stands || { kinds: [{ ...this.community(g.lat, g.lon, g.biome), biome: g.biome }], of: null }, P = this.plants, tmp = {}, org0 = g.org[0], org1 = g.org[1], org2 = g.org[2], S = g.size, per = FACE_M / (1 << g.l) / 128, X0 = g.x * per * 128, Y0 = g.y * per * 128;
    const put = (id, e, u, h, sc = 1) => { const H = P[id].height_m, s = lerp(H[0], H[1], clamp(u, 0, 1)) * sc; let l = tmp[id]; if (!l) l = tmp[id] = { a: new Float64Array(512), n: 0 }; let { a, n } = l; if (n === a.length) { l.a = new Float64Array(n * 2); l.a.set(a); a = l.a; } a[n] = e[0]; a[n + 1] = e[1]; a[n + 2] = e[2]; a[n + 3] = s; a[n + 4] = (hash(h, 6) & 0xffff) / 65536 * 6.283; a[n + 5] = (hash(h, 7) & 0xffff) / 65536; a[n + 6] = (hash(h, 8) & 0xffff) / 65536; a[n + 7] = (hash(h, 9) & 0xffff) / 65536 * .6 + (1 - u) * .4; l.n = n + 8; };
    const wave = (e, L, o) => WAVE.like((org0 + e[0]) / L + o, (org1 + e[1]) / L, (org2 + e[2]) / L) * .5 + .5, planted = new Map();
    for (let me = 0; me < all.kinds.length; me++) { const { p, c, biome } = all.kinds[me], B = this.b.biomes[biome], forest = B.trees.cover > .35, other = (gx, gy) => all.of !== null && all.of(gx, gy) !== me; // each community on its own ground
    const isBlock = (gx, gy, crop, tree) => { const t = crop > .22 ? 1 : g.live && tree > .35 ? B.farm * .8 : 0; return t ? this.field(p, g.f, X0 + gx * per, Y0 + gy * per, t, g.coldest) : null; };
    const layer = (spacing, seed, fn) => { const n = Math.max(1, Math.round(S / spacing)), st = 128 / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = hash(g.f, g.x * n + i, g.y * n + j, seed); fn((i + (hash(h, 1) & 0xffff) / 65536) * st, (j + (hash(h, 2) & 0xffff) / 65536) * st, h); } };
    // canopy: grouped in open country, broken by gaps in closed forest
    if (B.trees.cover > 0) layer(c.canopy.spacing_m, 5, (gx, gy, h) => {
      // cheap questions first: most places are settled before any noise is asked for
      if (other(gx, gy)) return; const v = g.veg(gx, gy), tree = v.tree, crop = v.crop; let cov = tree; const e = g.at(gx, gy); if (e[3] < .3) return; const town = v.urb > .16, shore = e[3] < c.shore.max_m && !town; if (cov <= 0 && !shore) return;
      const open = 1 - smooth(.35, .8, cov), want = R(h, 3); if (want > (shore ? Math.max(cov * 2.6, forest ? .8 : .4) : cov * Math.max(1, lerp(1, 2.6, c.clump * open)) * 1.000001)) return; if (forest && R(h, 10) < .75 && wave(e, 64, 11) > .76) return;
      cov *= lerp(1, 2.6 * smooth(.42, .78, wave(e, 38, 0)), c.clump * open); if (cov > .5 && !town && want > cov * .0999999) cov *= 1 - .9 * smooth(.70, .80, wave(e, 27, 5)); if (shore) cov = Math.max(cov, forest ? .8 : .4); if (want > cov) return;
      const b = isBlock(gx, gy, crop, tree); if (b && b.layout !== 'line') return; if (town) { const t = pick(p?.street_.t ? p.street_ : c.m.canopy, R(h, 4)); put(t, e, R(h, 5) * .75, h, .92); return; }
      const q = clamp(R(h, 4) * (1 - c.clump * .7) + smooth(.12, .88, wave(e, 95, 2)) * c.clump * .7, 0, .9999), id = pick(shore ? c.m.shore : c.m.canopy, q), stand = wave(e, 210, 7), u = Math.pow(R(h, 5), this.skew) * .68 + smooth(.2, .8, stand) * .32;
      put(id, e, u, h, forest ? (.68 + .55 * wave(e, 55, 13) + (R(h, 11) - .5) * .34) * (R(h, 12) < .03 ? 1.28 : 1) * lerp(.62, 1, smooth(.05, .45, tree)) : B.trees.cover < .06 ? .55 : 1); // where trees barely grow they stay small
    });
    // the green mantle of a wood: bushes and young trees with leaves down to the ground where it meets open land. Only on the slope of the tree cover, and only where it goes from closed to open within some 15 m
    if (forest && c.edge_) layer(3.6, 29, (gx, gy, h) => {
      if (R(h, 4) > .85) return; const t = g.veg(gx, gy).tree; if (t < .10 || t > .62) return; let hi = t, lo = t; for (const [a, b] of RIM) { const x = gx + a, y = gy + b; if (x < 0 || y < 0 || x > 127.9 || y > 127.9) continue; const w = g.veg(x, y).tree; if (w > hi) hi = w; if (w < lo) lo = w; } if (hi < .5 || lo > .12 || other(gx, gy)) return;
      const v = g.veg(gx, gy); if (v.urb > .1) return; const e = g.at(gx, gy); if (e[3] < .5 || (v.crop > .22 && isBlock(gx, gy, v.crop, v.tree))) return; const id = pick(c.edge_, R(h, 5)), bush = P[id].height_m[1] < 8; put(id, e, bush ? .45 + .55 * R(h, 12) : R(h, 12) * .4, h, bush ? 1 : .42); });
    const wild = v => (forest ? smooth(.05, .5, v.tree) : (1 - v.crop) * (1 - v.sand * .85) * (g.live ? .2 + .8 * smooth(0, .15, v.tree) : 1)) * (1 - smooth(.04, .2, v.urb));
    const extra = (per_ha, m, seed, size) => { if (per_ha > 0 && m.e.length) layer(Math.sqrt(HA / per_ha), seed, (gx, gy, h) => { if (other(gx, gy)) return; const v = g.veg(gx, gy); if (R(h, 3) > wild(v)) return; const e = g.at(gx, gy); if (e[3] < .5 || (v.crop > .22 && isBlock(gx, gy, v.crop, v.tree))) return; put(pick(m, clamp(R(h, 4) * .7 + .3 * wave(e, 60, 4), 0, .999)), e, size(h), h); }); };
    extra(c.emergent.per_ha, c.m.emergent, 21, h => R(h, 5)); extra(c.lower.per_ha, c.m.lower, 23, h => Math.pow(R(h, 5), 2.2) * .55);
    extra(c.dead.logs_per_ha, table({ fallen_log: 1 }), 25, h => R(h, 5) ** 2); extra(c.dead.snags_per_ha, table({ dead_tree: 1 }), 27, h => R(h, 5));
    // rows set out by people
    if (p?.planted_.length && (g.live ? B.farm : g.farm)) for (let j = -1; j <= per * 256 / BLOCK[1] + 1; j++) for (let i = -1; i <= per * 256 / BLOCK[0] + 1; i++) { const b = this.block(p, g.f, X0 + i * BLOCK[0] * .5, Y0 + j * BLOCK[1] * .5, 1, g.coldest); if (b) planted.set(b.h, b); }
    for (const b of planted.values()) { const d = b.d, H = P[d.species], pl = d.plant_m / b.k, row = d.row_m / b.k, line = d.layout === 'line', m = 6; for (let r = 0, v = line ? 2 : m; v < (line ? 3 : BLOCK[1] - 4); v += row, r++) for (let u = m + (d.layout === 'triangle' && r & 1 ? pl / 2 : 0), t = 0; u < BLOCK[0] - 4; u += pl, t++) {
      const h = hash(b.h, r, t, 31); if (R(h, 1) < .035) continue; const jt = Math.min(.5, pl * .06), q = b.back(u + (R(h, 2) - .5) * jt, v + (R(h, 3) - .5) * jt), gx = (q[0] - X0) / per, gy = (q[1] - Y0) / per; if (gx < 0 || gy < 0 || gx >= 128 || gy >= 128) continue; const w = g.veg(gx, gy); if (w.urb > .3 || !(line ? isBlock(gx, gy, w.crop > .12 ? 1 : 0, 0) : isBlock(gx, gy, w.crop, w.tree)) || this.F.h !== b.h) continue; const e = g.at(gx, gy); if (e[3] < .6) continue; const age = (b.h >>> 20) / 4096; put(d.species, e, lerp(d.age[0], d.age[1], clamp(age * .75 + R(h, 5) * .25, 0, 1)), h); } }
    }
    const { p, c } = all.kinds[0], list = {}; for (const id in tmp) { const { a, n } = tmp[id]; list[id] = ranked(a, n / 8); } return { list, community: c.id, province: p?.id || null };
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
