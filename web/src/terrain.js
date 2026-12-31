// The terrain function: real map + data tree -> any point on Earth at any detail.
// Pure and deterministic. Used by the chunk workers, by earth.query() and by the tests.
import { closed, shutOff, within } from './things/landmarks.js'; import { A, A2, B2, RAD, DEG, clamp, smooth, lerp, faceDir, faceRow, tanQ, dirFace, place, dot, normal, hash, toGeo } from './math.js';
import { valueRow, noise } from './noise.js';
import { BW, BH, TH, T, DRY, bilin, bilinRow, cubic } from './raster.js';
import { Settlement, LOT } from './settle.js'; import { tint, share } from './city.js'; import { Flora } from './flora.js';
import { FACES } from './math.js'; import { Farm, peopleRow } from './farm.js'; import { Society, settled } from './society.js'; import { use } from './rules.js'; import { Kits, rgb } from './kit.js'; import { Builder, Props } from './house.js'; import { buildings, outlines } from './mapdata.js';
import { finder } from './towns.js'; import { find as roundabouts } from './things/roundabouts.js'; import { world } from './things/water.js'; import { make as railway, cut, mouths } from './things/rail.js'; import { outlines as openPlots, shut as openGround, plots as plotsNear } from './things/grounds.js'; import { SIDE, TOP, pools, row, power, burning, white, SPREAD } from './lamps.js'; import { far as distantThings, piece as place_, meets } from './things.js'; import { Objects } from './objects.js'; import { fields as airfields } from './things/airport.js'; import { Skyline } from './skyline.js'; import { ways, bent, unstep } from './routes.js'; import { round, street, frame, tileRoads, mapRoads, roadWidth, Grid, crossings } from './street.js'; import { lift, hidden } from './bridge.js';

import { Landforms, under, P as NUM, L0, L1, OCT, LAM, ROW, SS, QS, RU, RM, RS, RB, RW, RO, RQ } from './landform.js';
const G1 = 129, GB = 131, N1 = 257, GG = GB * GB; // samples per chunk edge; with border
// ---- working memory, used again for every piece of ground: a piece is built in one go, nothing here outlives chunk()
const P = new Float64Array(GG * 3), LA = new Float64Array(GG), LO = new Float64Array(GG), BS = new Float32Array(GG), PK = new Float32Array(GG), CAP = new Float32Array(GG), H = new Float32Array(GG), W = new Float32Array(GG), H0 = new Float32Array(GG); // direction, latitude, longitude, map height, summits and their caps, height, height above water
const SMEAR = { h: 0x808000, r: 1e6, roof: 0, back: 0, lot: 1, pm: 1 }, STAND = .78, SHADE = .955; /* walls and shadows between the houses, which finer levels really have */ // a spot of town without a street of its own; roofs of the grown towns over those of the map (tests/far.test.mjs)
const WHO = new Uint8Array(GG), URB = new Uint8Array(GG), STEEP = new Uint8Array(GG), VEG = new Float32Array(GG * 4), TINT = new Float32Array(GG * 3), URBF = new Float64Array(GG), INK = new Float64Array(GG), PCOL = new Float64Array(GG * 3), PMIX = new Float64Array(GG), PSET = new Uint8Array(GG), T1S = new Uint8Array(G1 * G1 * 4), T1W = new Uint32Array(T1S.buffer); // number of the tile, town, farmland that is too steep, cover, tint, then what is painted on: towns, water, colour and how much of it
/** where a share of the ground is fields: 0..1 at a point with this noise, so that the mean over the land is the share. SOWN: thresholds for shares of 0, .05 ... 1, from the spread of the noise */
const SOWN = [.858, .508, .405, .331, .27, .218, .17, .126, .084, .042, .002, -.039, -.08, -.122, -.167, -.215, -.268, -.328, -.404, -.511, -1.011], fieldy = (share, n) => { const x = clamp(share, 0, 1) * 20, i = Math.min(19, x | 0), t = SOWN[i] + (SOWN[i + 1] - SOWN[i]) * (x - i); return smooth(t - .15, t + .15, n); };
const REAL = new Float64Array(ROW * 3), LEAN = new Float64Array(ROW * 2), RISE = new Float64Array(ROW), PN3 = new Float64Array(ROW), MEANT = new Float32Array(GG * 2), /* how wood and fields lean here, how high a spot lies over its surroundings, and how much of both the map cell has */ KEPT = new Float64Array(GG * 4), TINTED = new Float64Array(4); const [COV, SND, DRYC, SAND, PN, PN2, NS, NC, REL, WRM, WOOD, WRK, WAT, PAVE, WOODS, TA, WOODY, CROP, MIX, LEV, LAKE] = Array.from({ length: 21 }, () => new Float64Array(ROW)), COL = new Float64Array(ROW * 3), SYS = new Int16Array(ROW), U3 = [0, 0, 0];
/** a buffer that grows as needed */
const pool = {}; const scratch = (name, n, Type = Float64Array) => { const a = pool[name]; return a && a.length >= n ? a : pool[name] = new Type(n); };
/** distance maps of rivers [0] and roads [1], see carve() */
const CARVE = [0, 1].map(() => ({ d: new Float32Array(GG), w: new Float32Array(GG), z: new Float32Array(GG), rail: new Uint8Array(GG), at: new Float32Array(GG * 2), bed: new Float32Array(GG), sure: new Float32Array(GG), wide: new Float32Array(GG) })), WARP = new Float32Array(GG * 2), WARPED = new Uint8Array(GB);
/** one number along a row: from its nodes (every d-th of R from r on, `step` samples apart, ns of them) into every e-th of O from o on */
function along(R, r, d, ns, step, O, o, e) {
  let p = R[r + d], q = R[r + 2 * d], a = 2; if (step === 4) { O[o] = p * .25 + q * .75; for (let k = 1; k < GB; k += 4) { p = q; if (++a < ns) q = R[r + a * d]; O[o + k * e] = p; O[o + (k + 1) * e] = p * .75 + q * .25; if (k + 3 < GB) { O[o + (k + 2) * e] = p * .5 + q * .5; O[o + (k + 3) * e] = p * .25 + q * .75; } } return; }
  for (let k = 0, f = step - 1; k < GB; k++, o += e) { if (f === 0) O[o] = p; else { const v = f / step; O[o] = p * (1 - v) + q * v; } if (++f === step) { f = 0; p = q; if (++a < ns) q = R[r + a * d]; } }
}
/** row j of the grid of a piece out of its coarse nodes (Terrain.forms): the numbers into O, the state into RS. shore: with the numbers only coasts need */
function formRow(F, j, shore) {
  const { split, O, cs, ns, nv, few, step, G, S, R, Q, cols, W4 } = F;
  { const v = j - 1 + 2 * step, a = Math.floor(v / step), e = v / step - a, d = 1 - e, w = W4[v % step], w0 = w[0], w1 = w[1], w2 = w[2], w3 = w[3], a1 = Math.min(a + 1, ns - 1); for (let k = 0; k < ns; k++) { const p = (a * ns + k) * cs, q = (a1 * ns + k) * cs, o = k * nv, u = k * 7, y = (a * ns + k) * 7, z = (a1 * ns + k) * 7, x = ns * 7; if (e === 0) for (let c = 0; c < nv; c++) R[o + c] = G[p + cols[c]]; else for (let c = 0; c < nv; c++) { const m = cols[c]; R[o + c] = G[p + m] * d + G[q + m] * e; }
    for (let m = 1; m < 6; m++) Q[u + m] = S[y + m] * d + S[z + m] * e; if (split) for (let m = 0; m < 7; m += 6) Q[u + m] = e === 0 ? S[y + m] : w0 * S[y - x + m] + w1 * S[y + m] + w2 * S[y + x + m] + w3 * S[y + x + x + m]; } }
  for (let c = 0, n = shore ? nv : few; c < n; c++) along(R, c, nv, ns, step, O, cols[c], cs); for (let m = 1; m < 4; m++) along(Q, m, 7, ns, step, RS, m, SS); // number by number along the row
  if (!split) { for (let k = 0, s = 0; k < GB; k++, s += SS) { RS[s] = RS[s + 5] = RS[s + 6] = 0; RS[s + 4] = 1; } return; } along(Q, 4, 7, ns, step, RS, 4, SS); along(Q, 5, 7, ns, step, RS, 5, SS);
  for (let k = 0, s = 0, f = step - 1, y = 7; k < GB; k++, s += SS) { if (f === 0) { RS[s] = Q[y]; RS[s + 6] = Q[y + 6]; } else { const w = W4[f], w0 = w[0], w1 = w[1], w2 = w[2], w3 = w[3]; RS[s] = w0 * Q[y - 7] + w1 * Q[y] + w2 * Q[y + 7] + w3 * Q[y + 14]; RS[s + 6] = w0 * Q[y - 1] + w1 * Q[y + 6] + w2 * Q[y + 13] + w3 * Q[y + 20]; } if (++f === step) { f = 0; y += 7; } }
}
/** a texture of 129 x 129 made 257 x 257: every other texel is the mean of its 2 or 4 neighbours, rounded down, four bytes at a time */
function double(A, D) {
  const E = 0xff00ff; for (let j = 0; j < G1; j++) { const a = j * G1, o = j * 2 * N1; for (let k = 0; k < 128; k++) { const p = A[a + k], q = A[a + k + 1]; D[o + k * 2] = p; D[o + k * 2 + 1] = (p & q) + (((p ^ q) & 0xfefefefe) >>> 1); } D[o + 256] = A[a + 128]; if (j === 128) break; const n = o + N1, b = a + G1;
    for (let k = 0; k < 128; k++) { const p = A[a + k], q = A[a + k + 1], r = A[b + k], s = A[b + k + 1]; D[n + k * 2] = (p & r) + (((p ^ r) & 0xfefefefe) >>> 1); D[n + k * 2 + 1] = (((p & E) + (q & E) + (r & E) + (s & E)) >>> 2 & E) | (((p >>> 8 & E) + (q >>> 8 & E) + (r >>> 8 & E) + (s >>> 8 & E)) >>> 2 & E) << 8; } const p = A[a + 128], r = A[b + 128]; D[n + 256] = (p & r) + (((p ^ r) & 0xfefefefe) >>> 1); }
}
/** c ** (1 / 2.2) * 255, whole: LIMIT[b] is the smallest colour that gives b, GUESS a start for the search */
let LIMIT = null, GUESS = null; const curve = c => Math.pow(c, 1 / 2.2) * 255;
const LIN8 = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2); /* and back */
function gamma(c) {
  if (!(c >= 0 && c < 1)) return curve(c); if (!LIMIT) { LIMIT = new Float64Array(257).fill(9); for (let b = 0; b < 256; b++) { let lo = 0, hi = 1; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (curve(m) >= b) hi = m; else lo = m; } LIMIT[b] = b ? hi : 0; } GUESS = Uint8Array.from({ length: 4097 }, (_, i) => curve(i / 4096)); }
  let b = GUESS[c * 4096 | 0]; while (c >= LIMIT[b + 1]) b++; return b;
}
const cr = t => [t * (-.5 + t * (1 - .5 * t)), 1 + t * t * (1.5 * t - 2.5), t * (.5 + t * (2 - 1.5 * t)), t * t * (.5 * t - .5)];

export class Terrain {
  constructor(tree, base, places, countries = null) {
    use(tree.spheres.anthroposphere.homes?.rules); // found by tools/fit-houses.mjs
    this.kits = new Kits(tree.spheres.anthroposphere, countries); this.towns = new Settlement(tree, places, this.kits); this.objects = tree.spheres.objects ? new Objects(tree.spheres.objects, this.kits) : null; this.skyline = this.objects && new Skyline(this.objects, tree.spheres.anthroposphere.skylines, places); this.farm = base ? new Farm(tree, base) : null; this.flora = new Flora(tree); this.tree = tree; this.base = base; const lf = tree.spheres.geosphere.landforms, bio = tree.spheres.biosphere.biomes;
    this.lf = lf; this.land = new Landforms(tree, base);
    this.biomes = tree.climate_index.biome.map(id => { const b = bio[id], g = b.ground; return { id, cover: b.trees.cover, farm: b.farm, sand: g.sand || 0, dry: (g.dry_grass || 0) + (g.soil || 0) * .8 + (g.gravel || 0) * .6 + (g.sand || 0), ice: id === 'ice_cap' ? 1 : 0, gravel: g.gravel || 0 }; });
    this.cover = new Float64Array(256); this.sandy = new Float64Array(256); this.arid = new Float64Array(256); this.biomes.forEach((B, i) => { this.cover[i + 1] = B.cover; this.sandy[i + 1] = B.sand; this.arid[i + 1] = B.dry; }); // by climate code
    this.epoch = { sea_level_m: 0, temperature_c: 0, people: 1 }; this.river = tree.spheres.hydrosphere.water.river.depth_ratio;
  }
  /** Slope of the map and relief felt right here (how far the map moves within ~1.3 km: plateaus stay flat next to a canyon). Fills k.gx..gz, k.relief. */
  slopes(src, k, relief0, near) {
    const { lat, lon, n } = k, c = Math.max(.15, Math.cos(lat * RAD)), L = this.land, d = src.fine && !src.far ? .003 : .006, e = d / c, m = 2 * d * RAD * A; let hn = src.height(lat + d, lon), hs = src.height(lat - d, lon), he = src.height(lat, lon + e), hw = src.height(lat, lon - e); if (near) { hn = L.sharpen(hn, normal(lat + d, lon), near, src); hs = L.sharpen(hs, normal(lat - d, lon), near, src); he = L.sharpen(he, normal(lat, lon + e), near, src); hw = L.sharpen(hw, normal(lat, lon - e), near, src); }
    const gn = (hn - hs) / m, ge = (he - hw) / m, so = n[1] / c, co = n[0] / c; k.gx = -so * ge - n[2] * co * gn; k.gy = co * ge - n[2] * so * gn; k.gz = c * gn; const D = .0117, E = D / c, h = k.h, mx = Math.max(Math.abs(src.height(lat + D, lon) - h), Math.abs(src.height(lat - D, lon) - h), Math.abs(src.height(lat, lon + E) - h), Math.abs(src.height(lat, lon - E) - h)); k.relief = Math.min(relief0 * 1.15, mx * 1.6 + relief0 * .10);
  }
  /** one node of the landform grid: map facts at a point -> blended numbers. near: volcanoes and reefs around here */
  place(o, at, lat, lon, n, src, near, B, level, w1 = NaN, w2 = NaN) {
    const b = this.base, k = this._k || (this._k = {}); k.lat = lat; k.lon = lon; k.n = n; k.w1 = w1; k.w2 = w2; const h0 = src.height(lat, lon); k.h = near ? this.land.sharpen(h0, n, near, src) : h0; this.slopes(src, k, k.relief0 = b.reliefAt(lat, lon), near); if (near) this.land.sharpen(h0, n, near, src); k.vol = near ? this.land.vol : 0; k.vk = this.land.vk; k.dry = B.dry * (B.sand > .3 ? 1.2 : 1); k.warm = b.warmest(lat, lon, k.h) + this.epoch.temperature_c; k.h0 = b.height(lat, lon); k.glacier = Math.max(B.ice, b.iceAt(lat, lon)); k.level = level;
    this.land.node(o, at, k); return k;
  }
  /** how much of the synthetic height survives: little near the shore (the real coastline stays put) and under the sea */
  damp(rel) { return rel < 0 ? this.lf.sea_floor.damping * clamp(-rel / 60, .06, 1) : clamp(rel / 45, .08, 1); }
  /** height above the nearest water, for damp(): dry hollows count from sea level, so they meet the coastal plain without a step */
  above(h, level) { return level === null || level === DRY ? Math.abs(h) < 45 ? Math.abs(h) : 1e4 : h - level; }
  sampleAt(lat, lon, tile) { const b = this.base, i = tile ? (clamp(tile.hy(lat) + .5, 0, TH - 1) | 0) * TH + (clamp(tile.hx(lon) + .5, 0, TH - 1) | 0) : b.idx(lat, lon), t = tile || b; return tile ? { code: t.kg[i], level: t.level[i] } : { code: b.kg.get(i), level: b.level.get(i) }; }
  /** the biome at a place of the piece that is being made (tiles: this.seen); top: height there, above the tree line it is tundra */
  biomeAt(lat, lon, top) { const tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23), t = this.seen?.find(t => t && t.tx === tx && t.ty === ty), b = this.base, B = this.biomes[(t ? sampleKG(t, lat, lon) : b.kg.get(b.idx(lat, lon))) - 1]; return B.cover > .1 && b.warmest(lat, lon, top) + this.epoch.temperature_c < 9.5 ? 'tundra' : B.id; }
  /** which plant community fills which part of the piece */
  stands(LA, LO, top) { return this.flora.stands((gx, gy) => { const o = (Math.round(gy) + 1) * GB + Math.round(gx) + 1; return [LA[o], LO[o]]; }, (la, lo) => this.biomeAt(la, lo, top)); }
  /** mean of the coldest month (C) at height h */
  coldest(lat, lon, h) { let t = 99; for (let m = 0; m < 12; m += 1) t = Math.min(t, this.base.temperature(lat, lon, m)); return t - 6 * Math.max(0, h) / 1000 + this.epoch.temperature_c; }
  /** Everything about one point (used by query). tile may be null. */
  point(lat, lon, tile, cell = 1.2, real = null) {
    const n = normal(lat, lon), b = this.base, L = this.land; if (tile) tile.far = false; const near = tile ? L.tops(L.near(n, 10, b), tile, n, 1500) : L.near(n, 10, b), map = tile && tile.fine ? 460 : 0, src = tile || b, o = this._o || (this._o = new Float64Array(L.size)), base = L.sharpen(src.height(lat, lon), n, near, src), peak = L.peak, cap = L.cap, s0 = this.sampleAt(lat, lon, tile), codes = this.tree.climate_index.codes; let level = s0.level === 0 ? this.epoch.sea_level_m : s0.level, B = this.biomes[s0.code - 1];
    const dry = level === DRY, k = this.place(o, 0, lat, lon, n, src, near, B, dry ? null : level), relief = k.relief0; if (B.cover > .1 && k.warm < 10) B = this.biomes[codes.indexOf('ET')]; const form = this.formName(o, base, B.ice, dry ? null : level), r = { base, relief, climate: codes[s0.code - 1], biome: B.id, ...this.flora.species(lat, lon, B.id), landform: form };
    if (real !== null) return { ...r, base: real, height: real, level: dry || real > level + .5 ? null : level };
    const rel = this.above(base, level); for (let i = 0; i < 3; i++) { RU[i] = n[i]; RM[i] = n[i] * A; } RS[0] = RS[5] = RS[6] = 0; RS[1] = k.gx; RS[2] = k.gy; RS[3] = k.gz; RS[4] = 1; RS[7] = this.damp(rel); RB[0] = base; RW[0] = dry ? NaN : level; RO[0] = 1; L.look(); L.octaves(o, 0, L.size, 0, 1, 0, OCT, cell, map ? L1 : L0); L.finish(o, 0, L.size, 0, 1, cell, 0, map); const h = under(lerp(RQ[0], base, peak), cap), lake = RQ[2] === RQ[2]; if (lake) level = RQ[2];
    return { ...r, height: !dry && rel < 0 && rel > -40 ? Math.min(h, level + 3) : h, level: level === DRY || (lake && h > level) ? null : level };
  }
  sand(n, s) { return s <= 0 ? 0 : clamp(s + noise(n[0] * 90, n[1] * 90, n[2] * 90) * .9 - .12, 0, 1); }
  /** the form that weighs most at a node */
  formName(o, base, ice, level) { if (level !== null && base < level) return base > -4 && this.land.onReef ? 'reef' : 'sea_floor'; if (ice > .5) return 'ice_sheet'; if (o[NUM.ice] > .05) return 'valley_glacier'; let m = 0, id = 'plain'; this.land.F.forEach((f, i) => { if (o[NUM.W + i] > m) { m = o[NUM.W + i]; id = f.id; } }); return id; }

  /** nearest real road or railway-free highway point in a tile: {lat, lon, heading} - where a street-level camera should stand */
  road(tile, lat, lon) { if (!tile) return null; const n = normal(lat, lon), c = Math.cos(lat * RAD); for (const reach of [3000, 12000, 40000]) { let best = (reach / 111320) ** 2, o = null; // where the road is really drawn
    for (const r of ways(tile, n, reach)) { if (r.rail || r.tunnel || r.bridge) continue; /* nobody is set down on a bridge */ for (let i = 2; i < r.p.length; i += 2) { const ax = (r.p[i - 2] + tile.tx) * 7.5 - 180, ay = 90 - (r.p[i - 1] + tile.ty) * 7.5, bx = (r.p[i] + tile.tx) * 7.5 - 180, by = 90 - (r.p[i + 1] + tile.ty) * 7.5, ex = (bx - ax) * c, ey = by - ay, t = clamp(((lon - ax) * c * ex + (lat - ay) * ey) / (ex * ex + ey * ey || 1e-12), 0, 1), dx = (lon - ax) * c - ex * t, dy = lat - ay - ey * t, d = dx * dx + dy * dy; if (d < best) { best = d; o = { lat: ay + ey * t, lon: ax + (bx - ax) * t, heading: Math.atan2(ex, ey) * DEG, km: Math.sqrt(d) * 111.3, S: r.S }; } } }
    if (o) { if (o.S) { const q = dirFace(normal(o.lat, o.lon)), g = faceDir(q[0], ...bent(...q)); o.lat = Math.asin(g[2]) * DEG; o.lon = Math.atan2(g[1], g[0]) * DEG; } delete o.S; return o; } } return null; }
  /** Landform numbers and the longest wavelengths on a coarse grid (every 4th sample or so), read back by interpolation. Nodes sit on
   *  the same lattice in every chunk of a level, so neighbours agree. first: leave all rungs to the fine grid (streamed height). */
  forms(f, u0, v0, st, cell, tileAt, useTiles, near, live, X = null, room = 20) {
    if (X) X.nodes(this.land.size); const L = this.land, step = cell < 320 ? 4 : cell < 700 ? 2 : 1, ns = 128 / step + 5, nf = L.F.length, one = scratch('node', L.size), cs = NUM.W + room, G = scratch('nodes', ns * ns * cs), S = X ? X.S : scratch('states', ns * ns * 7), n = [0, 0, 0]; let split = 0; if (!live) while (split < OCT && LAM[split] >= 10 * step * cell && step > 1) split++;
    const col = new Int16Array(nf).fill(-1), seen = []; let ltx = -1, lty = -1, t = null; for (let k = 0; k < ns; k++) TA[k] = tanQ(u0 + (k - 2) * step * st); // only forms that occur here get a column
    for (let j = 0, i = 0; j < ns; j++) {
      faceRow(f, TA, tanQ(v0 + (j - 2) * step * st), ns, RU, 0); let from = 0, was = -1; valueRow(RU, 0, ns, 230, 0, 0, 0, PN); valueRow(RU, 0, ns, 900, 0, 0, 0, PN2); valueRow(RU, 0, ns, 230, 7, 0, 0, NS); valueRow(RU, 0, ns, 900, 0, 7, 0, NC);
      for (let k = 0; k < ns; k++, i++) {
        n[0] = RU[k * 3]; n[1] = RU[k * 3 + 1]; n[2] = RU[k * 3 + 2]; const lat = Math.asin(clamp(n[2], -1, 1)) * DEG, lon = Math.atan2(n[1], n[0]) * DEG; if (useTiles) { const tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); if (tx !== ltx || ty !== lty) { ltx = tx; lty = ty; t = tileAt(tx, ty); } }
        const s = this.sampleAt(lat, lon, t), level = s.level === DRY ? null : s.level === 0 ? this.epoch.sea_level_m : s.level, K = this.place(one, 0, lat, lon, n, t || this.base, near, this.biomes[s.code - 1], level, PN[k] * 5.5 + PN2[k] * 1.6, NS[k] * 5.5 + NC[k] * 1.6), o = i * cs; for (let m = 0; m < NUM.W; m++) G[o + m] = one[m]; for (let c = 0; c < seen.length; c++) G[o + NUM.W + c] = one[NUM.W + seen[c]];
        for (let q = 0; q < nf; q++) if (one[NUM.W + q] > 0 && col[q] < 0) { const c = seen.length; if (c === room) return this.forms(f, u0, v0, st, cell, tileAt, useTiles, near, live, X, nf); col[q] = c; seen.push(q); for (let p = 0; p < i; p++) G[p * cs + NUM.W + c] = 0; G[o + NUM.W + c] = one[NUM.W + q]; }
        const r = k * SS; RS[r] = RS[r + 5] = RS[r + 6] = 0; RS[r + 1] = K.gx; RS[r + 2] = K.gy; RS[r + 3] = K.gz; RS[r + 4] = 1; if (!split) continue; if (X) { const p = i * 3; X.np[p] = n[0]; X.np[p + 1] = n[1]; X.np[p + 2] = n[2]; X.ndamp[i] = this.damp(this.above(K.h, level)); X.nfine[i] = t && t.fine ? 1 : 0; continue; }
        RS[r + 7] = this.damp(this.above(K.h, level)); for (let m = 0; m < 3; m++) RM[k * 3 + m] = n[m] * A; const fine = t && t.fine ? 1 : 0; if (fine !== was) { if (k) L.octaves(G, j * ns * cs, cs, from, k, 0, split, cell, was ? L1 : L0, step * cell); from = k; was = fine; }
      }
      if (split && !X) L.octaves(G, j * ns * cs, cs, from, ns, 0, split, cell, was ? L1 : L0, step * cell); for (let k = 0; k < ns; k++) for (let m = 0; m < 7; m++) S[(j * ns + k) * 7 + m] = RS[k * SS + m];
    }
    // what is the same all over the piece is written once, the rest is interpolated: nodes to rows, then along the row
    const O = scratch('row', ROW * cs), vary = []; const used = seen.map((q, c) => { for (let p = 0; p < ns * ns; p++) if (G[p * cs + NUM.W + c] > .02) return true; return false; }), at = []; for (let m = 0; m < NUM.W; m++) at.push(m); seen.forEach((q, c) => { if (used[c]) at.push(NUM.W + c); }); L.look(seen.map((q, c) => [q, NUM.W + c]).filter((_, c) => used[c]).sort((a, b) => a[0] - b[0]));
    if (X) { const N = X.O, z = L.size, W = NUM.W, all = L.all, m = all.length; for (let p = 0, g = 0, o = 0; p < ns * ns; p++, g += cs, o += z) { for (let k = 0; k < W; k++) N[o + k] = G[g + k]; for (let k = 0; k < m; k++) N[o + W + all[k][0]] = G[g + all[k][1]]; } if (split) X.octaves(ns * ns, 0, split, cell, step * cell); return { split, O, cs, ns, step, all: all.map(a => a[0]) }; } // the kernels do the rest
    for (const m of at) { const v = G[m]; let same = !(live && m === NUM.relief); for (let p = 1; p < ns * ns && same; p++) if (G[p * cs + m] !== v) same = false; if (same) for (let k = 0; k < GB; k++) O[k * cs + m] = v; else vary.push(m); }
    const rare = m => m >= NUM.wiggle && m <= NUM.csand || m >= NUM.gx && m <= NUM.gz || m === NUM.rough; let icy = false; for (let p = 0; p < ns * ns && !icy; p++) if (G[p * cs + NUM.ice] > -.6) icy = true; vary.sort((a, b) => rare(a) - rare(b)); // numbers only the shore, ice and lakes ask for come last
    const nv = vary.length, few = icy || L.lakes(cell) ? nv : vary.filter(m => !rare(m)).length, cols = Int32Array.from(vary), R = scratch('across', ns * nv), Q = scratch('state', ns * 7), W4 = Array.from({ length: step }, (_, i) => cr(i / step));
    return { split, O, cs, ns, nv, few, step, G, S, R, Q, cols, W4 };
  }
  /** Build one quadtree chunk. tileAt(tx, ty) returns a decoded Tile or null; lived: the settlements around it (towns.js), else the coarse town map is used.
   *  One pass after the other over the arrays at the top of this file. The passes are functions of their own because the browser compiles small functions better. */
  chunk(f, l, x, y, tileAt, live = null, lived = null) {
    const S = 2 / (1 << l), u0 = -1 + x * S, v0 = -1 + y * S, st = S / 128, cell = A * Math.PI / 2 / (1 << l) / 128, b = this.base, land = this.land, LI = live?.image || null, LH = live?.height || null, LV = live?.vec;
    const pos = new Float32Array(65 * 65 * 4), t0 = new Uint8Array(G1 * G1 * 4), t1 = new Uint8Array(N1 * N1 * 4), t2 = new Uint8Array(G1 * G1 * 4), cd = faceDir(f, u0 + S / 2, v0 + S / 2);
    this.seen = null; const c = { f, l, u0, v0, S, st, cell, cd, tileAt, list: [null], near: l >= 5 ? land.near(cd, cell * 100, b) : null, quiet: !!(LI || live?.wait), wait: !!live?.wait, LI, LH, map: null, MX: null, MY: null, SL: null, lam0: L0, grid: 0, form: null, fast: !live && this.fast || null, reef: 0, riv: null, way: null, BU: null, minH: 0, maxH: 0, minD: 0 }; // quiet: real pictures are here or on their way: invent no towns, roads or fields
    this.lay(c); if (live) this.stream(c, live); const list = c.list, tiles = this.seen = list.slice(1), seen = { keys: () => tiles }, quiet = c.quiet, near = c.near;
    if (cell < L0 / 2) c.form = this.forms(f, u0, v0, st, cell, tileAt, l >= 4, near, LH ? OCT : 0, c.fast); c.reef = land.onReef;
    if (tiles.length && !quiet) { if (cell < 900) c.riv = this.carve(f, u0, v0, st, cell, tiles, 0); if (cell < 45) c.way = this.carve(f, u0, v0, st, cell, tiles, 1); } const way = c.way, map = c.map; c.BU = lived && lived.paint(LA, LO, GB, cell, finder(f, l, x, y)); this.lived = c.lived = lived; const city = c.city = !quiet && cell < 30 && lived?.city || null; if (city && cell < 30) city.paint(LA, LO, GB, cell); const smear = !quiet && lived && cell >= 30 && l >= 9 && this.epoch.people > 0; c.town = city && cell < 30 || smear ? this.quarter(LA[GG >> 1], LO[GG >> 1], c.lived) : null;
    WAT.fill(0); PAVE.fill(0); WOODS.fill(0); const fast = c.form && c.fast; if (fast) { for (let j = 0; j < GB; j++) { this.climate(c, j); this.siteRow(c, j); } fast.P.set(P); fast.base.set(BS); fast.grid(cell, c.form.split, c.form.step, c.form.ns, c.form.all); }
    const roads = way || (c.town && cell > 45 && tiles.length ? this.carve(f, u0, v0, st, cell, tiles, 1, .1) : null); /* further out they are only paint */
    for (let j = 0; j < GB; j++) { if (fast) this.fastRow(c, j); else this.climate(c, j); if (LH || map) this.streamRow(c, j); if (c.form && !fast) this.landRow(c, j); this.waterRow(c, j); this.coverRow(c, j); if (LI) this.pictureRow(c, j); if ((cell < 30 || c.town) && !quiet) this.townRow(c, j, roads); this.keepRow(c, j); }
    if (way && !LH) this.beds(way);
    // positions (relative to the chunk centre) for a 65x65 mesh; .w is height above local water
    let mid = 0; for (let j = 0; j < 9; j++) for (let k = 0; k < 9; k++) mid += H[(j * 16 + 1) * GB + k * 16 + 1] / 81; const ctr = place(cd, mid); // centre on the ground, so size and distance are right in high country
    for (let j = 0, o = 0; j < 65; j++) for (let k = 0; k < 65; k++, o += 4) { const i = (j * 2 + 1) * GB + k * 2 + 1, nx = P[i * 3], ny = P[i * 3 + 1], nz = P[i * 3 + 2], h = H[i], w = 1 / Math.sqrt(A2 * (nx * nx + ny * ny) + B2 * nz * nz); pos[o] = nx * (A2 * w + h) - ctr[0]; pos[o + 1] = ny * (A2 * w + h) - ctr[1]; pos[o + 2] = nz * (B2 * w + h) - ctr[2]; pos[o + 3] = W[i]; }
    this.textures(c, t0, t2); if (LI) this.picture(c, t1); else double(T1W, new Uint32Array(t1.buffer));
    let rad = 0; for (let i = 0; i < pos.length; i += 4) rad = Math.max(rad, pos[i] ** 2 + pos[i + 1] ** 2 + pos[i + 2] ** 2);
    let bare = null; if (cell < 6) { bare = new Uint8Array(G1 * G1); for (let j = 0, o = 0; j < G1; j++) for (let k = 0; k < G1; k++, o++) { const a = t1[(j * 2 * N1 + k * 2) * 4 + 3]; bare[o] = a > 110 ? 1 : t0[o * 4 + 3] > 107 ? 2 : 0; } } // 1 road, pavement or water: nothing grows here; 2 a field: only its crop does
    const out = { kit: this.kits.at(Math.asin(cd[2]) * DEG, Math.atan2(cd[1], cd[0]) * DEG).key, texel: LI ? 40075016 * Math.cos(Math.asin(cd[2])) / LI.s : 0, bare, pos, t0, t1, t2, center: ctr, radius: Math.sqrt(rad), minH: c.minH, maxH: c.maxH, minD: c.minD };
    this.mid = list[WHO[GB * 65 + 65]] || null; /* the stored ground under this piece, for things that look for a top */ if (l === SCATTER) out.scatter = this.scatter(f, l, x, y, ctr, pos, t0, t2, LA, LO, cell, this.biomes[(list[WHO[GB * 65 + 65]] ? sampleKG(list[WHO[GB * 65 + 65]], LA[GB * 65 + 65], LO[GB * 65 + 65]) : b.kg.get(b.idx(LA[GB * 65 + 65], LO[GB * 65 + 65]))) - 1].id, URB, bare, !!LI, cd, seen.keys()); if (out.scatter?.town) { out.build = out.scatter.town.build; out.props = out.scatter.town.props; delete out.scatter.town; }

    if (l === SCATTER && LV?.length && LV[0]) this.footprints(LV, ctr, cd, pos, out);
    if (l >= 10 && l <= SCATTER && !live) { const m = GB * 65 + 65, k = (list[WHO[m]] ? sampleKG(list[WHO[m]], LA[m], LO[m]) : b.kg.get(b.idx(LA[m], LO[m]))) - 1, r = distantThings(this, c, pos, ctr, { LA, LO, H, W, URBF, VEG, T1S, way, kinds: l === 11 && !quiet && lived?.city || null }, this.biomes[k].id, this.tree.climate_index.codes[k]); if (r) out.far = r; } // thin versions of what stands here
    if (l > SCATTER && !(live?.wait && !LV)) out.street = this.streets(LV?.length && LV[0] ? LV : null, seen.keys(), f, l, x, y, ctr, cd, pos, URB, LI);
    if (l > 6 && lived && !quiet && this.epoch.people > 0) this.lamps(c, out);
    return out;
  }
  /** what lamps and houses throw on the ground at night, for each point the root of its strength: out.lamp, and out.white, 1 for orange lamps to 2 for white ones. Neither where all is dark */
  lamps(c, out) {
    const { cell, way, city, cd } = c, lat = Math.asin(cd[2]) * DEG, lon = Math.atan2(cd[1], cd[0]) * DEG, k = this.kits.at(lat, lon), used = this.light ? this.light.at(lat, lon) * (this.tree.moved ? this.moved(lat, lon, 'light') : 1) : 1, near = out.street, h = k.lamp.height_m, step = k.lamp.spacing_m, one = k.pole.town > .85, E = new Float32Array(SIDE * SIDE), sky = .02 * Math.min(1, used * 2), far = cell >= 30, mean = SPREAD * (.35 * burning(2, used) + .65 * burning(1, used)); let most = 0;
    if (near) { const { inv } = frame(cd, out.center, out.pos); if (step > 0) pools(E, near.pools, inv, cell, h); delete near.pools; }
    for (let j = 0, o = 0; j < SIDE; j++) for (let q = 0, i = (j + 1) * GB + 1; q < SIDE; q++, i++, o++) {
      const town = Math.min(1, URBF[i] / .75); let e = E[o] + sky * town; if (W[i] < 0) { E[o] = 0; continue; } if (!town && !e) continue;
      if (far) { const r = (hash(c.f, Math.round((c.u0 + 1) / c.st) + q, Math.round((c.v0 + 1) / c.st) + j, 51) & 1023) / 1023; e += mean * town * (.4 + 2.4 * r * r * r); } else if (!near && step > 0 && city && town > .05) e += city.glow(i, cell, step, h, one, used);
      if (way && !near && step > 0 && town > .25 && way.w[i] > 0 && !way.rail[i]) e = Math.max(e, row(cell > 12 ? i * 7.3 : 0, Math.max(0, way.d[i] - way.w[i] / 2), step, h, Math.max(cell, 30)));
      E[o] = e; if (e > most) most = e;
    }
    if (most < .002) return; const p = power(used) / TOP, L = out.lamp = new Uint8Array(SIDE * SIDE); for (let o = 0; o < L.length; o++) L[o] = Math.min(255, Math.sqrt(E[o] * p) * 255 + .5); out.white = 1 + white(k.lamp.light);
  }
  /** the grid: directions, latitudes and longitudes, tiles, map heights */
  lay(c) {
    const { f, u0, v0, st, cell, cd, tileAt, list } = c, land = this.land, b = this.base, useTiles = c.l >= 4; for (let k = 0; k < GB; k++) TA[k] = tanQ(u0 + (k - 1) * st);
    for (let j = 0, ltx = -1, lty = -1, id = 0; j < GB; j++) { const i0 = j * GB; faceRow(f, TA, tanQ(v0 + (j - 1) * st), GB, P, i0 * 3);
      for (let i = i0; i < i0 + GB; i++) { LA[i] = Math.asin(clamp(P[i * 3 + 2], -1, 1)) * DEG; LO[i] = Math.atan2(P[i * 3 + 1], P[i * 3]) * DEG; }
      if (!useTiles) { WHO.fill(0, i0, i0 + GB); continue; }
      for (let i = i0; i < i0 + GB; i++) { const lon = LO[i], lat = LA[i], tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); if (tx !== ltx || ty !== lty) { ltx = tx; lty = ty; const t = tileAt(tx, ty) || null; id = list.indexOf(t); if (id < 0) { id = list.length; list.push(t); t.look = tileAt; t.far = cell > 700; c.near = land.tops(c.near, t, cd, cell * 100); } } WHO[i] = id; } }
    for (let i = 0; i < GG;) { const w = WHO[i]; let e = i + 1; while (e < GG && WHO[e] === w) e++; if (w) list[w].heights(LA, LO, i, e, BS); else b.heights(LA, LO, i, e, BS); i = e; }
    const near = c.near; if (near) for (let i = 0; i < GG; i++) { U3[0] = P[i * 3]; U3[1] = P[i * 3 + 1]; U3[2] = P[i * 3 + 2]; BS[i] = land.sharpen(BS[i], U3, near, list[WHO[i]]); PK[i] = land.peak; CAP[i] = land.cap; }
  }
  /** live tiles: real height and imagery on this grid */
  stream(c, live) {
    const { f, u0, v0, S, cell, cd } = c, LH = live.height, LI = live.image, LV = live.vec, map = c.map = LV?.length ? live.paint(LV, t => this.affine(f, u0, v0, S, t), cell / 2, Math.asin(cd[2]) * DEG, this.kits.at(Math.asin(cd[2]) * DEG, Math.atan2(cd[1], cd[0]) * DEG)) : null; let MX, MY; // grid: true spacing of streamed heights: 30 m satellite data up to zoom 14, finer where lidar exists
    if (LH || LI) { MX = c.MX = new Float64Array(GG); MY = c.MY = new Float64Array(GG); const m0 = live.mercX(LO[GB * 65 + 65]); for (let i = 0; i < GB * GB; i++) { let q = live.mercX(LO[i]); if (q - m0 > .5) q -= 1; if (q - m0 < -.5) q += 1; MX[i] = q; MY[i] = live.mercY(LA[i]); } }
    if (LH) { const px = 40075016 * Math.cos(Math.asin(cd[2])) / LH.s; c.lam0 = Math.max(px * 3, cell * 2.01); c.grid = px < 6 ? px : Math.max(px, 30); const SL = c.SL = new Float32Array(GB * GB * 3); const smoothH = cell < px * .7; for (let i = 0; i < GB * GB; i++) { const X = MX[i] * LH.s - LH.a * 256 - .5, Y = MY[i] * LH.s - LH.b * 256 - .5, old = BS[i]; let h = smoothH ? cubic(LH.d, LH.w, LH.h, X, Y, false) : bilin(LH.d, LH.w, LH.h, clamp(X, 0, LH.w - 1.01), Y, false); if (!map && h < 0 && old > 3) h = .6; else if (h < .3 && h > -.3 && old < -1) h = old; /* land models call the sea 0 */ BS[i] = h; }
      const c1 = Math.cos(Math.asin(cd[2])), pm = 40075016 * c1 / LH.s, w = 3; for (let i = 0; i < GB * GB; i++) { const X = MX[i] * LH.s - LH.a * 256 - .5, Y = MY[i] * LH.s - LH.b * 256 - .5, g = (a, b) => bilin(LH.d, LH.w, LH.h, clamp(X + a, 0, LH.w - 1.01), clamp(Y + b, 0, LH.h - 1.01), false), ge = (g(w, 0) - g(-w, 0)) / (2 * w * pm), gn = (g(0, -w) - g(0, w)) / (2 * w * pm), nx = P[i * 3], ny = P[i * 3 + 1], nz = P[i * 3 + 2], r = Math.hypot(nx, ny) || 1e-9, co = nx / r, so = ny / r; SL[i * 3] = -so * ge - nz * co * gn; SL[i * 3 + 1] = co * ge - nz * so * gn; SL[i * 3 + 2] = r * gn; } }
  }
  /** streamed heights and the drawn map have their own idea of where water, roads and woods are */
  streamRow(c, j) {
    const { LH, map } = c, mk = (i, m) => { const k = clamp(i % GB - 1, 0, 128) * 2, j = clamp((i / GB | 0) - 1, 0, 128) * 2; return map.mask[(j * N1 + k) * 4 + m]; };
    for (let k = 0, i = j * GB; k < GB; k++, i++) { const lake = LAKE[k]; let level = lake; if (LH && level !== 0) level = DRY; if (level === 0) level = this.epoch.sea_level_m;
      if (map) { const g = mk(i, 1) / 255, bl = mk(i, 2) / 255, oc = g > .5 && bl > .5; PAVE[k] = mk(i, 0) / 255; WOODS[k] = g < .5 && bl > .5 ? bl : 0; WAT[k] = 0; if (!oc) { WAT[k] = g; if (level !== DRY && g < .5 && BS[i] < .8) BS[i] = .8; if (g >= .5) { level = DRY; if (lake > DRY && lake !== 0) BS[i] = Math.max(BS[i], lake); } } if (oc) BS[i] = Math.min(BS[i], -1.4); }
      LEV[k] = level; }
  }
  /** what the kernels (fast/) need to know about a row; the climate is kept for later */
  siteRow(c, j) {
    const { way, list, fast } = c, i0 = j * GB, damping = this.lf.sea_floor.damping;
    for (let k = 0, i = i0; k < GB; k++, i++) { const level = LEV[k], base = BS[i], t = list[WHO[i]]; let own = 1 - .8 * URBF[i]; if (way && way.d[i] < 170) own *= 1 - .92 * smooth(170, 14, way.d[i]);
      const up = level === DRY ? base < 0 ? -base : base : 0, rel = level === DRY ? up < 45 ? up : 1e4 : base - level; KEPT[i] = COV[k]; KEPT[i + GG] = SND[k]; KEPT[i + GG * 2] = DRYC[k]; KEPT[i + GG * 3] = level; fast.level[i] = level === DRY ? NaN : level; fast.own[i] = own; fast.fine[i] = t && t.fine ? 1 : 0; fast.damp[i] = (rel < 0 ? damping * clamp(-rel / 60, .06, 1) : clamp(rel / 45, .08, 1)) * own; }
  }
  /** a row of what they made -> RQ, and the climate of siteRow() */
  fastRow(c, j) {
    const { form, fast } = c, i0 = j * GB, { O, cs } = form, R = fast.outs, get = id => fast[id + '_'] + i0, h = get('h'), rel = get('relief'), sand = get('sand'), lake = get('lake'), paint = get('paint'), r = get('r'), g = get('g'), b = get('b'), tr = get('tr'), tg = get('tg'), tb = get('tb');
    for (let k = 0, i = i0, z = 0, o = NUM.relief; k < GB; k++, i++, z += QS, o += cs) { COV[k] = KEPT[i]; SND[k] = KEPT[i + GG]; DRYC[k] = KEPT[i + GG * 2]; LEV[k] = KEPT[i + GG * 3]; O[o] = R[rel + k]; RQ[z] = R[h + k]; RQ[z + 1] = R[sand + k]; RQ[z + 2] = R[lake + k]; RQ[z + 3] = R[paint + k]; RQ[z + 4] = R[r + k]; RQ[z + 5] = R[g + k]; RQ[z + 6] = R[b + k]; RQ[z + 7] = R[tr + k]; RQ[z + 8] = R[tg + k]; RQ[z + 9] = R[tb + k]; }
  }
  /** the landform: shapes finer than the map -> RQ */
  landRow(c, j) {
    const { form, SL, way, list, cell } = c, { O, cs } = form, land = this.land, i0 = j * GB, damping = this.lf.sea_floor.damping; let shore = false; for (let k = 0, i = i0; k < GB; k++, i++) if (LEV[k] !== DRY && Math.abs(BS[i] - LEV[k]) < 61) { shore = true; break; } formRow(form, j, shore); if (SL) { bilinRow(this.base.relief, BW, BH, 10, 0, LA, LO, i0, i0 + GB, REL); for (let k = 0; k < GB; k++) { const v = REL[k] / 6; REL[k] = v * v; } }
    for (let k = 0, i = i0; k < GB; k++, i++) { const o = k * cs, r = k * SS, level = LEV[k], base = BS[i]; let own = 1 - .8 * URBF[i]; if (SL) { own *= (1 - .9 * PAVE[k]) * (1 - WAT[k]); const g0 = SL[i * 3], g1 = SL[i * 3 + 1], g2 = SL[i * 3 + 2]; RS[r] = RS[r + 6] = RS[r + 5] = 0; RS[r + 4] = 1; RS[r + 1] = g0; RS[r + 2] = g1; RS[r + 3] = g2; O[o + NUM.relief] = Math.min(REL[k] * 1.2 + 8, Math.hypot(g0, g1, g2) * 900 + REL[k] * .08); } else if (way && way.d[i] < 170) own *= 1 - .92 * smooth(170, 14, way.d[i]);
      const p = i * 3, q = k * 3, nx = P[p], ny = P[p + 1], nz = P[p + 2]; RU[q] = nx; RU[q + 1] = ny; RU[q + 2] = nz; RM[q] = nx * A; RM[q + 1] = ny * A; RM[q + 2] = nz * A; RB[k] = base; RW[k] = level === DRY ? NaN : level; RO[k] = own;
      const up = level === DRY ? base < 0 ? -base : base : 0, rel = level === DRY ? up < 45 ? up : 1e4 : base - level; RS[r + 7] = (rel < 0 ? damping * clamp(-rel / 60, .06, 1) : clamp(rel / 45, .08, 1)) * own * (SL ? .55 : 1); } // damp(above())
    for (let k = 0; k < GB;) { const w = WHO[i0 + k], t = list[w], m = !SL && t && t.fine ? 460 : 0; let e = k + 1; while (e < GB && WHO[i0 + e] === w) e++; land.octaves(O, 0, cs, k, e, form.split, OCT, cell, m ? L1 : c.lam0); land.finish(O, 0, cs, k, e, cell, c.grid, m); k = e; }
  }
  /** height and water: H, W, INK, and LEV, REL, SAND for the row */
  waterRow(c, j) {
    const { form, near, riv, way, cell, reef } = c, O = form?.O, cs = form?.cs, i0 = j * GB, ratio = this.river; let sandy = false; for (let k = 0; k < GB; k++) if (SND[k] > 0) { sandy = true; break; } if (sandy) valueRow(P, i0, i0 + GB, 90, 0, 0, 0, NS, -i0);
    if (!form) { bilinRow(this.base.relief, BW, BH, 10, 0, LA, LO, i0, i0 + GB, REL); for (let k = 0; k < GB; k++) { const v = REL[k] / 6; REL[k] = v * v; } }
    for (let k = 0, i = i0; k < GB; k++, i++) {
      let level = LEV[k], paint = WAT[k], relief = REL[k], s = sandy && SND[k] > 0 ? clamp(SND[k] + NS[k] * .9 - .12, 0, 1) * .55 : 0; const base = BS[i], rel0 = level === DRY ? 1e4 : base - level; let h = base;
      if (form) { const z = k * QS; relief = O[k * cs + NUM.relief]; h = RQ[z]; if (near) { if (PK[i]) h = lerp(h, base, PK[i]); if (CAP[i] < 1e8) h = under(h, CAP[i]); } if (RQ[z + 1] > s) s = RQ[z + 1]; const lake = RQ[z + 2]; if (lake === lake) level = lake; if (rel0 < 0 && reef > s) s = reef; }
      if (rel0 < 0 && rel0 > -40 && !near) h = Math.min(h, level + 3);
      if (riv && riv.w[i] > 0) { // flat-bottomed channel cut into the smoothed valley
        const w = riv.w[i], d = riv.d[i], half = w / 2; paint = clamp((Math.max(half, cell * .45) + cell * .5 - d) / cell, 0, 1) * clamp(w / cell * 1.8, .3, 1);
        if (cell < w * .45 && rel0 > 1) { const surf = riv.z[i] === riv.z[i] ? riv.z[i] : base - 1.2, dep = 1.5 + w * ratio, bed = surf - dep * (1 - (d / half) ** 2), t2_ = smooth(half * 1.02, half * 1.02 + w * 1.2 + 60 + Math.min(260, relief), d); if (d < half * 1.25) level = surf; h = d < half ? bed : lerp(Math.min(surf + .5 + (d - half) * .02, Math.max(h, surf + .5)), h, t2_); } }
      const on = way && way.w[i] > 0 && !way.rail[i] && level !== DRY, wet = on && h < level; if (on && h < level + 1.5) h = lift(h, level, roadWidth(way.w[i]) / 2, way.d[i], cell); // where the map has water under a road, the road is right
      H[i] = h; W[i] = level === DRY ? 1000 : wet ? Math.min(h - level, .25) : h - level; /* on a road lifted out of the water nothing grows (flora.js: under .3) */ LEV[k] = level; REL[k] = relief; SAND[k] = s; INK[i] = paint; }
  }
  /** the real shares of trees, fields and grass at the points of a row (land.js, grown()); REAL -1 where no map is loaded or no people are wanted */
  growRow(c, j) {
    const { list } = c, no = c.quiet || this.epoch.people < 1; let any = false; LEAN.fill(0); RISE.fill(0); for (let k = 0, i = j * GB; k < GB; k++, i++) {
      const t = no ? null : list[WHO[i]], G = t && t.grow; if (!G) { REAL[k * 3] = -1; continue; } const X = clamp(((LO[i] + 180) / 7.5 - t.tx) * T + .5, 0, 450.99), Y = clamp(((90 - LA[i]) / 7.5 - t.ty) * T + .5, 0, 450.99), x = X | 0, y = Y | 0, f = X - x, g = Y - y, a = (y * 452 + x) * 3, b = a + 1356;
      for (let m = 0; m < 3; m++) REAL[k * 3 + m] = ((G[a + m] * (1 - f) + G[a + 3 + m] * f) * (1 - g) + (G[b + m] * (1 - f) + G[b + 3 + m] * f) * g) / 255; any = true;
      if (t.lean && c.cell < 900) { const u = clamp((X + .5) / 8 - .5, 0, 55.99), v = clamp((Y + .5) / 8 - .5, 0, 55.99), p = u | 0, q = v | 0, d = u - p, e = v - q, z = (q * 57 + p) * 2, E = t.lean; for (let m = 0; m < 2; m++) LEAN[k * 2 + m] = (E[z + m] * (1 - d) + E[z + 2 + m] * d) * (1 - e) + (E[z + 114 + m] * (1 - d) + E[z + 116 + m] * d) * e; const h = t.h, r = (y + 1) * 454 + x + 1; RISE[k] = clamp((H[i] - ((h[r] * (1 - f) + h[r + 1] * f) * (1 - g) + (h[r + 454] * (1 - f) + h[r + 455] * f) * g)) / (REL[k] * .5 + 8), -1.5, 1.5); } } /* so far from the height of the map cell: valley floors below it, ridges above */
    return any;
  }
  /** what grows here: COVER (trees), CROP; PN: patches in it; MIX and COL: ground painted by the landform */
  coverRow(c, j) {
    const { form, cell } = c, i0 = j * GB, i1 = i0 + GB, live = this.growRow(c, j), show = live ? smooth(900, 300, cell) : 1, patchy = live ? show > 0 : cell < 2500, tree = this.epoch.people, warm = this.epoch.temperature_c, sys = this.farm?.sys; if (patchy) { /* the engine has grown everything down to a map cell of 1.85 km; what is smaller is laid out here */ valueRow(P, i0, i1, live ? 1700 : 9000, 0, 0, 0, PN, -i0); valueRow(P, i0, i1, live ? 560 : 41000, 0, 0, 0, PN2, -i0); for (let k = 0; k < GB; k++) PN[k] = PN[k] + .5 * PN2[k]; } else PN.fill(0);
    let farmed = false; SYS.fill(0); if (cell < 6000) { this.farm.systems(LA, LO, i0, i1, SYS); for (let k = 0; k < GB; k++) if (SYS[k]) { farmed = true; break; } } peopleRow(this.people, sys, SYS, LA, LO, i0, i1, WRK, WOOD); if (c.quiet || tree === 0) WRK.fill(0); else if (farmed) { let any = false; for (let k = 0; k < GB; k++) if (WRK[k] > 0) { any = true; break; } if (any) valueRow(P, i0, i1, 700, 0, 0, 0, NC, -i0); }
    this.base.warmestRow(LA, LO, i0, i1, WRM);
    for (let k = 0, i = i0; k < GB; k++, i++) {
      const urb = URBF[i], pn = PN[k], high = RISE[k] * 5, FS = farmed && SYS[k] > 0 && !WAT[k] ? sys[SYS[k] - 1] : null; let crop = 0, cov = COV[k]; MEANT[i * 2] = -1; STEEP[i] = FS === null ? 6 : FS.slope;
      if (FS !== null && WRK[k] > 0) { const m = 12 * FS.steep, n = 70 * FS.steep; if (REL[k] < n) crop = FS.share * WRK[k] * smooth(n, m, REL[k]) * smooth(-.62, -.10, pn * .8 + NC[k] + (FS.share - .6) * 2.2) * (1 - urb) * (FS.dry || SND[k] < .5 ? 1 : .2) * tree; }
      const known = REAL[k * 3] >= 0; let bare = 1, among = 0, wooded = 0; if (known) { // the map says how much is wood and how much is sown; the noise says where in it
        let wood = REAL[k * 3], want = 0; if (crop > 0 || FS !== null && WRK[k] > 0) { const C = REAL[k * 3 + 1], all = Math.min(C + REAL[k * 3 + 2] * WRK[k] + wood * FS.woody, .97); /* a farm also has meadows and orchards */ want = FS.grove || FS.sown < .2 ? Math.min(FS.share * WRK[k], all) : Math.min(C / FS.sown, all); crop = want > .015 && REL[k] < 70 * FS.steep ? (want + (fieldy(want, pn + clamp((LEAN[k * 2 + 1] - LEAN[k * 2]) * high, -.8, .8)) - want) * show) * smooth(70 * FS.steep, 12 * FS.steep, REL[k]) * (1 - urb) : 0; /* the plough takes the ground that suits it, the wood what is left */ wood = Math.max(0, wood - want * FS.woody); }
        cov = clamp(wood / Math.max(.12, 1 - want), 0, 1); bare = smooth(4, 7, WRM[k] - .0062 * Math.max(0, H[i]) + warm); cov *= bare; if (want > 0) { among = smooth(0, .12, want); wooded = (wood + (fieldy(wood, clamp((LEAN[k * 2] - LEAN[k * 2 + 1]) * high, -.8, .8) - pn) - wood) * show) * bare; } MEANT[i * 2] = wood * bare; MEANT[i * 2 + 1] = want > .015 ? want : 0; }
      else if (cov > 0) cov = cov * smooth(8.5, 11.5, WRM[k] - .0062 * Math.max(0, H[i]) + warm) * WOOD[k]; const paint = form ? RQ[k * QS + 3] : 0;
      let cc = cov * (1 - urb * .8) * (1 - paint); if (patchy) { const v = cov * (1 - cov); if (v > 0) cc += (live ? pn + clamp(LEAN[k * 2] * high, -.8, .8) : pn) * 1.6 * show * Math.sqrt(v); } cc = clamp(cc, 0, 1); if (among > 0) cc += (wooded * (1 - urb * .8) * (1 - paint) - cc) * among; /* between fields the wood stands in blocks, at the other end of the noise that lays out the fields: never both in one place */ if (crop > .20) cc *= 1 - smooth(.20, .34, crop); COV[k] = cov; WOODY[k] = cc; CROP[k] = crop; MIX[k] = 0; URB[i] = urb * 255; DRYC[k] = clamp(DRYC[k] + pn * .15, 0, 1);
      if (paint > .05) { const z = k * QS, p = k * 3; COL[p] = RQ[z + 4]; COL[p + 1] = RQ[z + 5]; COL[p + 2] = RQ[z + 6]; MIX[k] = paint * .92; WOODY[k] = cc * (1 - paint); PSET[i] = 1; } else PSET[i] = 0; }
  }
  /** read the ground cover off the picture: dark green is canopy, tan is dry */
  pictureRow(c, j) {
    const LI = c.LI; for (let k = 0, i = j * GB; k < GB; k++, i++) { let cc = 0; const cov = COV[k], wat = WAT[k];
      const X = clamp(c.MX[i] * LI.s - LI.a * 256, 0, LI.w - 1) | 0, Y = clamp(c.MY[i] * LI.s - LI.b * 256, 0, LI.h - 1) | 0, q = (Y * LI.w + X) * 4, r = LI.d[q] / 255, g = LI.d[q + 1] / 255, bb = LI.d[q + 2] / 255, L = r * .3 + g * .6 + bb * .1, canopy = smooth(.46, .33, L) * smooth(-.012, .03, g - r) * smooth(-.03, .02, g - bb) * smooth(.03, .09, L);
      cc = clamp(Math.max(canopy, WOODS[k] * .8) * (cov > .004 ? .95 : .15) * (1 - PAVE[k] * 1.5) * (1 - wat * 2), 0, 1); DRYC[k] = clamp(clamp(.45 + (r - g) * 5 + (L - .35) * .8, 0, 1) + PN[k] * .15, 0, 1);
      WOODY[k] = cc; CROP[k] = 0; MIX[k] = 0; PSET[i] = 0; if (c.map) URB[i] = 0; URBF[i] = 0; }
  }
  /** streets, plots and highways are painted straight into the ground colour */
  townRow(c, j, roads) {
    if (c.cell >= 30) return this.smearRow(c, j, roads);
    const { cell, way, town } = c, far = false, shut = c.shut === undefined ? c.shut = town && this.epoch.people >= 1 ? this.noStreet(LA[GG >> 1], LO[GG >> 1], cell * GB, c.lived) : null : c.shut; /* the roofs stand there, as thin things (things/houses.js) */ for (let k = 0, i = j * GB; k < GB; k++, i++) {
      const urb = URBF[i], road = way !== null && way.w[i] > 0; if (!(urb > .02 || road) || !(MIX[k] < .3 && H[i] > LEV[k] + .5)) continue; let R = .13, G = .125, Bc = .12, pm = MIX[k];
      const q = town && urb > .02 ? c.city.spot(i) : null; if (q) { const open = shut ? shut(LA[i], LO[i]) : 0; if (q.r < 20 && open) q.r = 20; /* no street under a famous building */  const pm_ = share(q, urb, c.city); tint(q, town, urb, PN[k], cell, far, TINTED); R = TINTED[0]; G = TINTED[1]; Bc = TINTED[2]; if (open === 2) { const v = 1 + .4 * PN[k]; R = .068 * v; G = .092 * v; Bc = .030 * v; } else if (open === 3) { R = .30; G = .275; Bc = .235; } pm = Math.max(pm, pm_); WOODY[k] = lerp(WOODY[k], WOODY[k] * TINTED[3], pm_); }
      if (road) { const rail = way.rail[i], e = cell < 5 && !rail ? roadWidth(way.w[i]) : way.w[i], d = way.d[i], a = clamp((e / 2 - d) / cell + .5, 0, 1) * clamp(e / cell, .25, 1); if (a > 0) { const v = rail ? .15 : .075; R = lerp(R, v, pm ? a : 1); G = lerp(G, v * (rail ? .85 : 1), pm ? a : 1); Bc = lerp(Bc, v * (rail ? .72 : 1.05), pm ? a : 1); pm = Math.max(pm, a); WOODY[k] *= 1 - a; } if (d < e / 2 + 9) { WOODY[k] = 0; URB[i] = 0; } }
      if (pm > 0) { const p = k * 3; COL[p] = R; COL[p + 1] = G; COL[p + 2] = Bc; MIX[k] = pm; PSET[i] = 1; } }
  }
  /** further out no house stands any more and the ground carries the town: the mean colour of its roofs, yards, streets and gardens, as much roof as the map has there */
  smearRow(c, j, roads) {
    const { cell, l } = c, Q = c.quarters ||= [], q = SMEAR, X0 = Math.round((c.u0 + 1) / c.st), Y0 = Math.round((c.v0 + 1) / c.st) + j, shade = l === 11 ? .97 : SHADE, calm = l === 11 ? 1 : .6, under = l === 11 ? .4 : 1 /* there blocks of houses stand on it (things/houses.js) and most of what shows between them is yard */, some = l === 9 ? .7 : 1; for (let k = 0, i = j * GB; k < GB; k++, i++) {
      const urb = URBF[i]; if (urb < .18 || !(MIX[k] < .3 && H[i] > LEV[k] + .5)) continue; const town = Q[(j >> 4) * 9 + (k >> 4)] ||= this.quarter(LA[i], LO[i], c.lived), h = hash(c.f, X0 + k, Y0, 91), one = (h & 255) / 255, two = (h >>> 8 & 255) / 255, x = LO[i] * Math.cos(LA[i] * RAD), part = (noise(LA[i] * 75, x * 75, 31) + .6 * noise(LA[i] * 210, x * 210, 32)) * calm /* quarters of 1.5 km and of 500 m: denser and greener, redder and greyer */, hue = (noise(LA[i] * 60, x * 60, 33) + .6 * noise(LA[i] * 180, x * 180, 34)) * calm, roofs = c.lived.roofs(LA[i], LO[i]) * (.55 + .9 * one) * (1 + .8 * part), road = clamp(town.street_m / 75, .04, .2); q.roof = clamp((roofs * STAND + .02) * under, .01, .6); const pm = Math.max(MIX[k], smooth(.18, .27, urb)) * some;
      tint(q, town, urb, PN[k] - part * .5, cell, true, TINTED); { const l = TINTED[0] * .3 + TINTED[1] * .6 + TINTED[2] * .1, g = clamp(.12 + hue * .6, -.12, .5), n = 1 + .22 * (part - hue * .5); for (let m = 0; m < 3; m++) TINTED[m] = (TINTED[m] + (l - TINTED[m]) * g) * n; } const p = k * 3, lit = shade * (.8 + .4 * two); /* one block is lighter than the next */ COL[p] = lerp(TINTED[0], .085, road) * lit; COL[p + 1] = lerp(TINTED[1], .085, road) * lit; COL[p + 2] = lerp(TINTED[2], .088, road) * lit; if (roads && roads.w[i] > 0 && !roads.rail[i]) { const e = roads.w[i] + 14 /* with its verge and the gap between the houses */, a = clamp((e / 2 - roads.d[i]) / cell + .5, 0, 1) * clamp(e / cell, 0, 1) * .8; if (a > 0) { COL[p] = lerp(COL[p], .085, a); COL[p + 1] = lerp(COL[p + 1], .087, a); COL[p + 2] = lerp(COL[p + 2], .082, a); } } WOODY[k] = lerp(WOODY[k], WOODY[k] * TINTED[3], pm); MIX[k] = pm; PSET[i] = 1; }
  }
  /** nothing grows on a road or beside it; the row goes into the arrays the textures are made of */
  keepRow(c, j) {
    const { way, cell, LI, form } = c; if (c.wait) URB.fill(0, j * GB, j * GB + GB);
    if (way && !LI) for (let k = 0, i = j * GB; k < GB; k++, i++) { const w = way.wide[i]; if (!(w > 0)) continue; const verge = way.d[i] - (cell < 5 ? roadWidth(w) : w) / 2; if (verge < 9) WOODY[k] = 0; if (verge < 2.4 + cell * .5) CROP[k] = 0; }
    for (let k = 0, i = j * GB, v = i * 4; k < GB; k++, i++, v += 4) { VEG[v] = WOODY[k]; VEG[v + 1] = DRYC[k]; VEG[v + 2] = SAND[k]; VEG[v + 3] = CROP[k]; PMIX[i] = MIX[k]; if (PSET[i]) { const p = i * 3, q = k * 3; PCOL[p] = COL[q]; PCOL[p + 1] = COL[q + 1]; PCOL[p + 2] = COL[q + 2]; } }
    if (!LI) for (let k = 0, p = j * GB * 3; k < GB; k++, p += 3) for (let m = 0; m < 3; m++) { const v = form ? RQ[k * QS + 7 + m] : 1; TINT[p + m] = v === 1 ? 1 : Math.sqrt(v); }
  }
  /** roads lie on their own beds */
  beds(way) {
    H0.set(H); const hAt = (x, y) => { const a = clamp(Math.floor(x), 0, GB - 2), b = clamp(Math.floor(y), 0, GB - 2), u = x - a, v = y - b, o = b * GB + a; return (H0[o] * (1 - u) + H0[o + 1] * u) * (1 - v) + (H0[o + GB] * (1 - u) + H0[o + GB + 1] * u) * v; }; // beyond the edge the slope goes on, so neighbours agree
    for (let i = 0; i < GG; i++) { if (!(way.wide[i] > 0) || W[i] < .5) continue; const e = roadWidth(way.wide[i]) / 2 + 1.6, d = way.d[i], g = way.sure[i]; if (d > e + (g ? 165 : 40)) continue; const x = way.at[i * 2], y = way.at[i * 2 + 1]; if (g < 1 && (x < -24 || y < -24 || x > GB + 23 || y > GB + 23)) continue; const t = g < 1 ? lerp(hAt(x, y), way.bed[i], g) : way.bed[i], dh = H0[i] - t, k = smooth(e, e + 3 + Math.min(g ? 158 : 36, Math.abs(dh) * 2.2), d), h = lerp(t, H0[i], k); if (W[i] < 1000 && W[i] + h - H0[i] < .3) continue; if (W[i] < 1000) W[i] += h - H0[i]; H[i] = h; }
  }
  /** slopes and colours for the textures: t0, t2 and T1S */
  textures(c, t0, t2) {
    const { cell, LI, list } = c; let minD = 1e9, minH = 1e9, maxH = -1e9;
    let steep = -1, g0 = 0, g1 = 0;
    for (let j = 0, o = 0; j < G1; j++) for (let k = 0, i = (j + 1) * GB + 1; k < G1; k++, o += 4, i++) {
      const h = H[i], hw = H[i - 1], he = H[i + 1], hs = H[i - GB], hn = H[i + GB]; if (h < minH) minH = h; if (h > maxH) maxH = h; if (W[i] < minD) minD = W[i];
      const p = i * 3, q = p + GB * 3, r = p - GB * 3, n0 = P[p], n1 = P[p + 1], n2 = P[p + 2], ux = (P[p + 3] - P[p - 3]) * A, uy = (P[p + 4] - P[p - 2]) * A, uz = (P[p + 5] - P[p - 1]) * A, vx = (P[q] - P[r]) * A, vy = (P[q + 1] - P[r + 1]) * A, vz = (P[q + 2] - P[r + 2]) * A;
      const a = he - hw, e = hn - hs, uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz, det = uu * vv - uv * uv, gu = (a * vv - e * uv) / det, gv = (e * uu - a * uv) / det;
      let nx = n0 - ux * gu - vx * gv, ny = n1 - uy * gu - vy * gv, nz = n2 - uz * gu - vz * gv; const il = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= il; ny *= il; nz *= il;
      const s = 1 / (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)); let ox = nx * s, oy = ny * s; if (nz < 0) { const tx = (1 - Math.abs(oy)) * (ox < 0 ? -1 : 1); oy = (1 - Math.abs(ox)) * (oy < 0 ? -1 : 1); ox = tx; }
      const lap = (he + hw + hn + hs - 4 * h) / cell, slope = 1 - (nx * n0 + ny * n1 + nz * n2), V = i * 4, crop = VEG[V + 3], cover = VEG[V];
      t0[o] = ox * 127.5 + 127.5 + .5; t0[o + 1] = oy * 127.5 + 127.5 + .5; t0[o + 2] = clamp(128 + lap * 110, 0, 255); if (crop > 0) { if (STEEP[i] !== steep) { steep = STEEP[i]; const g = 1 - Math.cos(steep * RAD); g0 = g * 1.25; g1 = g * .6; } t0[o + 3] = crop * smooth(g0, g1, slope) * 255; }
      if (!LI) { const t = list[WHO[i]], pm = PMIX[i]; if (t && t.color) { const cx = ((LO[i] + 180) / 7.5 - t.tx) * T + .5, cy = ((90 - LA[i]) / 7.5 - t.ty) * T + .5, X = clamp(cx, 0, 450.99), Y = clamp(cy, 0, 450.99), xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, q0 = (yi * 452 + xi) * 4, C = t.color; for (let m = 0; m < 3; m++) T1S[o + m] = Math.min(255, ((C[q0 + m] * (1 - fx) + C[q0 + 4 + m] * fx) * (1 - fy) + (C[q0 + 1808 + m] * (1 - fx) + C[q0 + 1812 + m] * fx) * fy) * TINT[p + m]); T1S[o + 3] = Math.max(85 + 85 * pm, 85 + 170 * INK[i]);
          if (t.tint && MEANT[i * 2] >= 0 && pm < .5 && !(INK[i] > .5)) { /* the colour of a map cell is the mean of what grows in it. Here stands a wood, a field or neither: that is the colour */ const w = clamp(VEG[V] - MEANT[i * 2], -1, 1), r = clamp(VEG[V + 3] - MEANT[i * 2 + 1], -1, 1); if (w > .02 || w < -.02 || r > .02 || r < -.02) { const z = (Math.min(15, Y / 28.2 | 0) * 16 + Math.min(15, X / 28.2 | 0)) * 6, D = t.tint; for (let m = 0; m < 3; m++) { const l = LIN8[T1S[o + m]]; T1S[o + m] = gamma(clamp(l + w * D[z + m] + r * D[z + 3 + m], l * .4, l * 2.2)); } } } }
        else T1W[o >> 2] = 0;
        if (PSET[i]) for (let m = 0; m < 3; m++) T1S[o + m] = gamma(PCOL[p + m]); }
      t2[o] = cover > 0 ? cover * smooth(.42, .24, slope) * 255 : 0; t2[o + 1] = VEG[V + 1] * 255; t2[o + 2] = VEG[V + 2] * 255; t2[o + 3] = URBF[i] * 255;
    }
    c.minH = minH; c.maxH = maxH; c.minD = minD;
  }
  /** imagery as the texture of the ground */
  picture(c, t1) {
    const { LI, map } = c; for (let j = 0, o = 0; j < N1; j++) for (let k = 0; k < N1; k++, o += 4) { // imagery at twice the grid, roads and water inked over it
      const i = ((j >> 1) + 1) * GB + (k >> 1) + 1, a = k & 1, b2 = (j & 1) * GB, X = clamp((c.MX[i] + c.MX[i + a] + c.MX[i + b2] + c.MX[i + a + b2]) * .25 * LI.s - LI.a * 256 - .5, 0, LI.w - 1.01), Y = clamp((c.MY[i] + c.MY[i + a] + c.MY[i + b2] + c.MY[i + a + b2]) * .25 * LI.s - LI.b * 256 - .5, 0, LI.h - 1.01), xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, q0 = (yi * LI.w + xi) * 4, q1 = q0 + LI.w * 4, D = LI.d;
      const al = map ? map.ink[o + 3] / 255 : 0; for (let m = 0; m < 3; m++) { const v = (D[q0 + m] * (1 - fx) + D[q0 + 4 + m] * fx) * (1 - fy) + (D[q1 + m] * (1 - fx) + D[q1 + 4 + m] * fx) * fy; t1[o + m] = al ? v * (1 - al) + map.ink[o + m] * al : v; }
      const g = map ? map.mask[o + 1] : 0, oc = map && map.mask[o + 2] > 127; t1[o + 3] = map && !oc && g > 20 ? 85 + g * 2 / 3 : map && map.mask[o] > 127 ? 170 : 85; }
  }
  /** climate zones blend over one cell: share of trees, sand and dry ground, the water level and the town map of a row -> COV, SND, DRYC, LAKE (as the map has it), LEV, URBF */
  climate(c, j) {
    const { list, BU } = c, C = this.cover, N = this.sandy, D = this.arid, i0 = j * GB, tree = this.epoch.people, sea = this.epoch.sea_level_m; for (let from = 0; from < GB;) {
      const w0 = WHO[i0 + from], t = list[w0]; let to = from + 1; while (to < GB && WHO[i0 + to] === w0) to++;
      const kg = t ? t.kg : this.base.kg, lv = t ? t.level : this.base.level, w = t ? TH : BW, h = t ? TH : BH, X0 = t ? t.tx : 0, Y0 = t ? t.ty : 0, town = t && !BU ? t.urban : null; let ca = -1, cb = -1, a = 0, b = 0, d = 0, e = 0;
      for (let k = from, i = i0 + from; k < to; k++, i++) { const lon = LO[i], lat = LA[i], hx = t ? ((lon + 180) / 7.5 - X0) * 225 + .5 : (lon + 180) * 10 - .5, hy = t ? ((90 - lat) / 7.5 - Y0) * 225 + .5 : (90 - lat) * 10 - .5, gx = clamp(hx, 0, w - 1.001), gy = clamp(hy, 0, h - 1.001), x = gx | 0, y = gy | 0, fx = gx - x, fy = gy - y, ex = 1 - fx, ey = 1 - fy;
        if (x !== ca || y !== cb) { ca = x; cb = y; if (t) { const o = y * w + x; a = kg[o]; b = kg[o + 1]; d = kg[o + w]; e = kg[o + w + 1]; } else { a = kg.cell(x, y); b = kg.cell(x + 1, y); d = kg.cell(x, y + 1); e = kg.cell(x + 1, y + 1); } } const p = ex * ey, q = fx * ey, r = ex * fy, s = fx * fy;
        COV[k] = p * C[a] + q * C[b] + r * C[d] + s * C[e]; SND[k] = p * N[a] + q * N[b] + r * N[d] + s * N[e]; DRYC[k] = p * D[a] + q * D[b] + r * D[d] + s * D[e];
        const lake = t ? lv[(clamp(hy + .5, 0, TH - 1) | 0) * TH + (clamp(hx + .5, 0, TH - 1) | 0)] : lv.cell((((lon + 180) * 10 | 0) % BW + BW) % BW, clamp((90 - lat) * 10 | 0, 0, BH - 1)); LAKE[k] = lake; LEV[k] = lake === 0 ? sea : lake;
        URBF[i] = t ? (BU ? BU[i] : bilin(town, TH, TH, hx, hy, false) / 255) * tree : 0; }
      from = to; }
  }
  /** map tile units -> texels of this chunk's 257 px painting, good to a fraction of a texel at these sizes */
  affine(f, u0, v0, S, t) { const F = FACES[f], Q = 4 / Math.PI, g = (X, Y) => { const lon = (t.x + X / 4096) / t.n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (t.y + Y / 4096) / t.n))) * DEG, n = normal(lat, lon), m = dot(n, F[0]); return [(Math.atan(dot(n, F[1]) / m) * Q - u0) / S * 256 + .5, (Math.atan(dot(n, F[2]) / m) * Q - v0) / S * 256 + .5]; };
    const mid = faceDir(f, u0 + S / 2, v0 + S / 2), X0 = clamp(((Math.atan2(mid[1], mid[0]) * DEG + 180) / 360 * t.n - t.x) * 4096, -8192, 12288), Y0 = clamp(((.5 - Math.log((1 + mid[2]) / (1 - mid[2])) / (4 * Math.PI)) * t.n - t.y) * 4096, -8192, 12288), d = 4096 * t.n / (1 << 30) + 64, o = g(X0, Y0), a = g(X0 + d, Y0), b = g(X0, Y0 + d), m = [(a[0] - o[0]) / d, (a[1] - o[1]) / d, (b[0] - o[0]) / d, (b[1] - o[1]) / d]; return [...m, o[0] - m[0] * X0 - m[2] * Y0, o[1] - m[1] * X0 - m[3] * Y0]; }
  /** real buildings of a level-14 chunk, faced to the nearest street */
  footprints(T, c, cd, pos, out) {
    const F = frame(cd, c, pos), kit = this.kits.at(F.lat, F.lon), [toEN] = tilePlane(T, F), R = tileRoads(T, toEN, F.size / 2, 60, 1), props = new Props(this.kits.writer(F.lat, F.lon)), front = nearest(R);
    const own = (t, X, Y) => { const q = toEN(t, X, Y); return F.own(q[0], q[1]); }; out.build = buildings(T, own, toEN, F.at, [F.e, F.n, F.up], kit, props, front, F.lat < 0); out.props = props.done();
  }
  /** surfaces and furniture of the streets on a chunk deeper than level 14 */
  streets(T, packs, f, l, x, y, c, cd, pos, URB, picture) { packs = [...packs];
    const F = frame(cd, c, pos), kit = this.kits.at(F.lat, F.lon), half = F.size * .72, pad = 45, R = [], G = new Grid(half + 32, l > 15 ? 1 : 1.5); let toTile = null, plots = null, rings = [];
    if (T) { const [toEN, back] = tilePlane(T, F); toTile = back; tileRoads(T, toEN, half, pad, kit.road.wide, R); if (!R.length) return null; const lim = half + 30; outlines(T, (t, o, h, p, X, Y) => { const q = toEN(t, X, Y); if (Math.abs(q[0]) > lim + 30 || Math.abs(q[1]) > lim + 30) return; const r = [o]; G.fill(r.map(v => { const a = []; for (let i = 0; i < v.length; i += 2) a.push(toEN(t, v[i], v[i + 1])); return a; }), 1); });
      for (const t of T) for (const w of t.L.water?.f || []) if (w.type === 3) { const r = w.rings.map(v => { const a = []; for (let i = 0; i < v.length; i += 2) a.push(toEN(t, v[i], v[i + 1])); return a; }); if (r[0].length < 4000) G.fill(r, 4); } }
    else { if (picture) return null; const city = this.lived?.city; for (const t of packs) if (t) mapRoads(t, F, f, half, pad, R, r => this.banks(r, t), this.rails(F)); const main = R.slice(); rings = this.epoch.people >= 1 ? roundabouts(crossings, this.objects, this.objects?.place(F.lat, F.lon), main, F) : [];
      if (city) { const shut = this.epoch.people >= 1 ? [...closed(this, F), ...openPlots(this, this.lived, F, half + pad + 60)] : []; city.roads(F, half, pad, (e, n) => F.at(e, n)[3] < .2 || shut.some(R => within(R, e, n)), R); { const l = cut(R, R.filter(r => r.rail)); if (l !== R) R.splice(0, R.length, ...l); } this.houses(F, half, 40, h => { if (fits(F, main, h.R) && !(rings.length && meets(rings.map(o => o.ring), h.R))) G.fill([h.R], 1); }); } if (!R.length && !(plots = plotsNear(this, this.lived, F.lat, F.lon, half + 60)).length) return null; }
    round(R); for (const r of R) if (r.rank >= -1 || r.rail) for (let i = 1; i < r.P.length; i++) G.band(r.P[i - 1], r.P[i], r.hw - .1, r.rail ? 8 : 2); for (const o of rings) G.fill([o.ring.map(p => [o.e + (p[0] - o.e) * o.R / (o.R + 4), o.n + (p[1] - o.n) * o.R / (o.R + 4)])], 2);
    const names = this.towns.places, local = (this.lived?.list || []).filter(p => p.name && p.size > 1 && p.kind !== 2), towards = (dx, dy, h) => { const cl = Math.cos(F.lat * RAD); let best = null, m = 1e9; for (const p of names) { const a = (p[2] - F.lon) * 111.3 * cl, b = (p[1] - F.lat) * 111.3, d = Math.hypot(a, b); if (d < 3 || d > 400 || (a * dx + b * dy) / d < .6) continue; const s = d / Math.pow(p[3], .3) * (1 + (h & 7) * .02); if (s < m) { m = s; best = [p[0], d]; } } if (h % 5 < 3) for (const p of local) { /* most signs name the next village, the others a city */ const a = (p.lon - F.lon) * 111.3 * cl, b = (p.lat - F.lat) * 111.3, d = Math.hypot(a, b); if (d < 1.2 || d > 9 || (a * dx + b * dy) / d < .75) continue; const s = d / (1 + p.size) * .02; if (s < m) { m = s; best = [p.name, d]; } } return best ? best[0].replace(/[|]/g, ' ') + '~' + Math.round(best[1]) : ''; };
    let here = '', nd = 9; for (const p of [...names.map(p => [p[0], p[1], p[2]]), ...local.map(p => [p.name, p.lat, p.lon])]) { const d = Math.hypot((p[2] - F.lon) * 111.3 * Math.cos(F.lat * RAD), (p[1] - F.lat) * 111.3); if (d < nd) { nd = d; here = p[0]; } } const say = this.kits.writer(F.lat, F.lon); if (here && say && /[^\u0000-\u024f\u1e00-\u1eff]/.test(say.hello)) here = say.hello + '~' + here; // the place we are in, for the board at its edge
    return street({ F, roads: R, rings, kit, tree: this.objects, where: this.objects?.place(F.lat, F.lon), light: this.light?.at(F.lat, F.lon), cities: this.towns.near(F.lat, F.lon), grid: G, coarse: l > 15 ? 0 : 1, T: this, lived: this.lived, plots: T ? [] : plots || plotsNear(this, this.lived, F.lat, F.lon, half + 60), mouths: this.objects && !T ? packs.flatMap(t => t ? mouths(ways(t, normal(F.lat, F.lon), half + 400), t, F, roadWidth, half) : []) : [], toTile, towards, say, here });
  }
  /** where no street is painted: under famous buildings and on open plots. (lat, lon) -> closed? or null */
  noStreet(lat, lon, size, lived) { const a = shutOff(this, lat, lon, size), b = size < 2600 && lived?.town ? openGround(this, lived, lat, lon, size * .75) : null; return a && b ? (la, lo) => a(la, lo) || b(la, lo) : a || b; }
  /** how the railways are made here: number of a line -> make() of things/rail.js */
  rails(F) { const p = this.objects?.place(F.lat, F.lon); return p ? id => railway(this.objects, p, id) : null; }
  /** height of the ground (or the water) at both ends of a bridge */
  banks(r, t) { const at = (x, y) => { const lat = 90 - (y + t.ty) * 7.5, q = this.point(lat, (x + t.tx) * 7.5 - 180, x >= 0 && y >= 0 && x < 1 && y < 1 ? t : t.look?.(((t.tx + Math.floor(x)) % 48 + 48) % 48, t.ty + Math.floor(y)) || t); return Math.max(q.height, q.level === null ? -1e9 : q.level + 1.5); }, n = r.p.length; if (r.ends) return r.ends; const e = r.ends = [at(r.p[0], r.p[1]), at(r.p[n - 2], r.p[n - 1])], town = (x, y) => bilin(t.urban, TH, TH, t.hx((x + t.tx) * 7.5 - 180), t.hy(90 - (y + t.ty) * 7.5), false) > 60; e.town = town(r.p[0], r.p[1]) && town(r.p[n - 2], r.p[n - 1]); /* lamps stand along bridges inside a town */ return e; }
  /** the houses of the town within pad metres of a piece: put({R outline, floors, sd, front, core, lot}) in the chunk's plane. Their ground plan, place and usual height come from the town patterns; tall buildings are things of their own (skyline.js) */
  /** what a change of the facts (model.js: tree.moved) does to people, height, roofs or light at a point, as a factor. Towns and countryside move apart: a richer country moves to town */
  moved(lat, lon, what) { const m = this.tree.moved?.[this.kits.iso(lat, lon)]; return m ? lerp(m.land[what], m.town[what], smooth(300, 1500, this.world.get('people', lat, lon, 0))) : 1; }
  /** people per km2 or mean height at a point: as measured, or after a change */
  known(what, lat, lon, far = 0) { const v = this.world.get(what, lat, lon, far); return v && this.tree.moved ? v * this.moved(lat, lon, what) : v; }
  /** 0..1, is this the ground of a harbour with cranes, bulk or oil? Known by its place and size (data/objects/water.yaml) */
  quay(lat, lon) {
    if (!this.objects) return 0; const by = this.quays ||= (() => { const m = new Map(); for (const p of world(this.objects).ports) if (/[cbon]/.test(p.what)) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (Math.floor(p.lat * 4) + j) * 1440 + Math.floor(p.lon * 4) + i; m.has(k) ? m.get(k).push(p) : m.set(k, [p]); } return m; })(), l = by.get(Math.floor(lat * 4) * 1440 + Math.floor(lon * 4)); if (!l) return 0;
    const low = 1 - smooth(20, 28, this.world?.get('height', lat, lon, 0) || 0); /* between towers there is a town */ let k = 0; if (low) for (const p of l) { const r = 1500 * Math.sqrt(p.size); k = Math.max(k, 1 - smooth(r, r * 1.6, Math.hypot(lat - p.lat, (lon - p.lon) * Math.cos(lat * RAD)) * 111320)); } return k * low;
  }
  /** share of what is built at a point that is no homes. The satellites know it for 1.2 km; within it work and homes lie apart, in quarters of some 500 m, and behind the quays of a harbour nobody lives */
  work(lat, lon) {
    const w = this.world.get('work', lat, lon, 0); if (w < .1) return w; const v = (90 - lat) * 222, u = (lon + 180) * 222 * Math.max(.05, Math.cos(Math.round(lat) * RAD)), i = Math.floor(u), j = Math.floor(v), x = smooth(0, 1, u - i), y = smooth(0, 1, v - j), N = (a, b) => hash(a, b, 613) / 4294967296, n = lerp(lerp(N(i, j), N(i + 1, j), x), lerp(N(i, j + 1), N(i + 1, j + 1), x), y);
    const o = Math.log(w / (1.0001 - w)) + (n - .5) * 7 * smooth(.1, .4, w); return lerp(1 / (1 + Math.exp(-o)), .98, this.quay(lat, lon) * smooth(.2, .4, w));
  }
  /** who lives at a point and how: { dens: people per km2, high: mean height of the buildings (m), mix: Society.mix }; null without world.bin. roofs: share of the ground under roofs, if known */
  folk(lat, lon, roofs = 0) {
    if (!this.world) return null; const S = this.society ||= new Society(this.tree.spheres.anthroposphere), iso = this.kits.iso(lat, lon), W = this.world, high = this.known('height', lat, lon), work = high ? this.work(lat, lon) : -1, quay = work > .3 ? this.quay(lat, lon) : 0, dens = settled(this.known('people', lat, lon) * (1 - quay * smooth(.3, .6, work)), roofs * (1 - Math.max(0, work)) /* nobody lives in halls and offices */, high, S.land(iso).income); const kg = this.tree.climate_index.codes[this.base.kg.get(this.base.idx(lat, lon)) - 1] || ''; const built = W.get('decade', lat, lon, 0); return { dens, high, wear: S.wear(iso, built, kg), empty: S.empty(iso, dens), dry: kg.startsWith('BW') ? 1 : kg.startsWith('BS') ? .6 : kg.startsWith('Cs') ? .25 : 0, rich: clamp(S.land(iso).income / 60000, 0, 1), work: Math.max(0, work), quay, mix: S.mix(iso, dens, high, kg, built, work, quay > .5) };
  }
  /** folk() for houses: one answer for a square of about 300 m, whichever piece asks, so that a house is the same from near and far */
  around(lat, lon) { const M_ = this.quarters ||= new Map(), k = Math.floor((lat + 90) * 370) * 133200 + Math.floor((lon + 180) * 370); let a = M_.get(k); if (a === undefined) { const la = (Math.floor((lat + 90) * 370) + .5) / 370 - 90, lo = (Math.floor((lon + 180) * 370) + .5) / 370 - 180; a = this.folk(la, lo, this.lived.roofs(la, lo)); if (M_.size > 3000) M_.clear(); M_.set(k, a); } return a; }
  /** share of the roofs of a mix that are flat, by area; land: roofs of the country's houses */
  lids(m, land) { if (m.lids !== undefined && m.land === land) return m.lids; let f = 0, a = 0; for (const { t, n } of m.list) { const w = n * t.short[1] * t.long[1], k = [(land.gable || 0) * (t.roofs[0] + .08), (land.hip || 0) * (t.roofs[1] + .08), (land.flat || 0) * (t.roofs[2] + .08)], s = k[0] + k[1] + k[2]; a += w; f += w * (t.storeys[1] > 7 || !s ? 1 : k[2] / s); } m.land = land; return m.lids = a ? f / a : 0; }
  /** town numbers of the country, with the gardens that so many people leave: where a city is dense its ground is paved, and in a dry land only the rich water a lawn */
  quarter(lat, lon, lived) { const s = this.towns.style(lat, lon), p = this.folk(lat, lon, lived ? lived.roofs(lat, lon) : 0), hard = p ? Math.round(smooth(3500, 20000, p.dens) * 10) / 10 : 0, dry = p ? Math.round(p.dry * (1 - .35 * p.rich) * 10) / 10 : 0, R = s.kit.house.roofs, was = (R.flat || 0) / ((R.flat || 0) + (R.gable || 0) + (R.hip || 0) || 1), lids = p ? Math.round(clamp((this.lids(p.mix, R) - was) / Math.max(.05, 1 - was), 0, 1) * 10) / 10 : 0, id = hard * 1000 + dry * 100 + lids * 10; if (!id) return s; const K = s.hard ||= new Map(), had = K.get(id); if (had) return had; const o = { ...s, green: s.green * (1 - .85 * hard) * (1 - .9 * dry), paved: hard, park: .85 * (1 - .9 * dry), hard: null, roof_mean: null }; if (lids) { const F = s.kit.house.flat_tones.map(rgb), m = [0, 1, 2].map(i => F.reduce((a, c) => a + c[i], 0) / F.length); o.roofs = s.roofs.map(c => c.map((v, i) => lerp(v, m[i], lids))); } K.set(id, o); return o; }
  /** the type of building that a row of houses w x d stands for */
  type(lat, lon, w, d, floors, r) { const p = this.lived ? this.around(lat, lon) : this.folk(lat, lon); return p ? this.society.pick(p.mix, w, d, floors, r) : null; }
  /** floors of a house seen from far away, where only its quarter is known: high is the height the pattern gives, r a random number 0..1 */
  floors(lat, lon, high, core, st, r) { const H = this.world ? this.known('height', lat, lon) : 0; if (H) return Math.max(1, Math.round(H / 3.05 * 1.1 * Math.exp((r - .5) * .5))); let f = high / 3.1 * (.65 + .8 * r); if (core > .25) f = Math.max(f, lerp(st[0], st[1], clamp(core * 1.6 + (r - .5) * .8, 0, 1))); return Math.max(1, Math.round(f)); }
  /** how high a house is, what kind of building, and who lives around it. o: its plot, st: storeys of the country, near: cities around */
  nature(o, R, st, near) {
    const at = this.around(o.lat, o.lon), S = this.society, city = at ? smooth(4000, 22000, at.dens) : 0, core = Math.max(near.length ? this.towns.core(near, o.lat, o.lon) : 0, city), small = Math.min(o.w, o.d); let fl = o.t.high / 3.1 * (.65 + .8 * R(2)), type = null;
      if (at?.high) { // the measured height of this place, the type of building that fits the plot and it, and chance
        const mean = Math.max(1, (this.known('height', o.lat, o.lon) || at.high) / 3.05), t = type = S.pick(at.mix, o.w, o.d, mean, R(3)); const tall = Math.max(1, mean * 3.05 / t.storey) /* a hall of 10 m has one floor */; fl = Math.exp(lerp(Math.log(tall), Math.log(t.storeys[1]), .15 * (1 - o.t.t * .6)) + (R(2) - .5) * lerp(.55, .22, o.t.t)) * (o.row ? .8 : 1.15); fl = Math.min(fl, Math.max(2, small * (o.t.t > .6 ? 1.1 : .8)), Math.max(tall * 1.6, t.storeys[2] * 1.2)); }
      else { if (core > .25) fl = Math.max(fl, lerp(st[0], st[1], clamp(core * 1.6 + (R(2) - .5) * .8, 0, 1))); fl = Math.min(fl, Math.max(2, small * .8)); }
    // a house that stands alone is no tower: up to 9 m wide it rises to 1.7 times its narrow side, wider ones may go higher. In a row it leans on its neighbours
    const least = Math.min(o.w, o.d), row = o.on, slim = (row ? 3 : 1.7) + Math.max(0, least - 9) * .35;
    return { at, city, core, type, fl: Math.max(1, Math.min(Math.round(fl), Math.max(1, Math.round(least * slim / 3)))) };
  }
  houses(F, half, pad, put) {
    const T = this.towns, s = T.style(F.lat, F.lon), H = s.kit.house, st = H.storeys, many = this.epoch.people; let near = null; this.lived.city.homes(F, half, pad, (o, e, n) => {
      const h = o.h, R = k => (hash(h, k) & 0xffff) / 65536; if (many < 1 && R(1) > many) return;
      // what a house is does not depend on the piece that asks: worked out once, kept with its plot, used by all levels
      const { at, city, core, fl, type } = o.is ||= this.nature(o, R, st, near ||= T.near(F.lat, F.lon));
      const c = Math.cos(o.a) * o.side, sn = -Math.sin(o.a) * o.side, W = o.w / 2, D = o.d / 2, X = (a, b) => [e + a * c - b * sn, n + a * sn + b * c]; let O = [X(-W, -D), X(W, -D), X(W, D), X(-W, D)]; if (fl < 4 && W > 4.2 && D > 4.2 && R(9) < .45) { const a = W * (.1 + .3 * R(10)), b = D * (.1 + .3 * R(11)); O = [X(-W, -D), X(W, -D), X(W, D), X(a, D), X(a, b), X(-W, b)]; }
      put({ R: O, e, n, floors: fl, sd: h, core, type, paved: city, dry: at ? at.dry * (1 - .35 * at.rich) : 0, wear: at?.wear, empty: !!at?.empty && fl < 7 && R(17) < at.empty, lot: o, front: { x: -sn, y: c, d: o.row ? 20 : Math.max(.3, o.sb - s.street_m / 2) + 2, rank: core > .25 ? 2 : 1 } }); });
  }
  /** What stands on a level-14 chunk (~610 m): trees and boulders by species, houses on the street grid. Same seed, same forest. */
  scatter(f, l, x, y, c, pos, t0, t2, LA, LO, cell, biome, URB, bare, live, cd, packs) {

    const W0 = o => bare && bare[o] === 1, plants = this.tree.spheres.biosphere.plants;
    const mid = GB * 65 + 65, lat = LA[mid], lon = LO[mid], size = cell * 128, out = {}, tmp = {}, E = [0, 0, 0, 0], q0 = (32 * 65 + 32) * 4, top = toGeo([c[0] + pos[q0], c[1] + pos[q0 + 1], c[2] + pos[q0 + 2]]).h; if (this.biomes[this.tree.climate_index.biome.indexOf(biome)].cover > .1 && this.base.warmest(lat, lon, top) + this.epoch.temperature_c < 9.5) biome = 'tundra';
    const at = (gx, gy) => { const a = Math.min(63, gx / 2 | 0), b = Math.min(63, gy / 2 | 0), u = gx / 2 - a, v = gy / 2 - b, o = (b * 65 + a) * 4; for (let k = 0; k < 4; k++) E[k] = (pos[o + k] * (1 - u) + pos[o + 4 + k] * u) * (1 - v) + (pos[o + 260 + k] * (1 - u) + pos[o + 264 + k] * u) * v; return E; };
    const put = (id, p, s, yaw, r1, r2, r3 = 0) => (tmp[id] || (tmp[id] = [])).push([p[0], p[1], p[2], s, yaw, r1, r2, r3]);
    const V = {}, veg = (gx, gy) => { const o = ((gy | 0) * G1 + (gx | 0)) * 4; V.tree = t2[o] / 255; V.dry = t2[o + 1] / 255; V.sand = t2[o + 2] / 255; V.crop = t0[o + 3] / 255; V.urb = URB[((gy | 0) + 1) * GB + (gx | 0) + 1] / 255; return V; }, grown = this.flora.scatter({ stands: live ? null : this.stands(LA, LO, top), f, x, y, l, size, lat, lon, biome, live, farm: false, coldest: this.coldest(lat, lon, top), at, veg, org: c });
    const m = Math.round(size / 13), sm = 128 / m; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { // boulders below cliffs and on bare ground
      const h = hash(f, x * m + i, y * m + j, 9), R = k => ((hash(h, k) & 0xffff) / 65536), gx = (i + R(1)) * sm, gy = (j + R(2)) * sm, o = ((gy | 0) * G1 + (gx | 0)) * 4, bare = (t2[o + 1] / 255) * (1 - t2[o] / 255) * (1 - t2[o + 2] / 340) * (1 - t2[o + 3] / 255) * (1 - t0[o + 3] / 255), cav = Math.abs(t0[o + 2] - 128) / 128;
      if (t2[o + 3] > 30 || R(3) > bare * .05 + cav * .35) continue; /* none in towns */ const p = at(gx, gy); if (p[3] < -1.5) continue; put('boulder', p, .35 + Math.pow(R(4), 5) * 4.2, R(5) * 6.283, R(6), R(7)); }
    let town = null; const F = frame(cd, c, pos), kit = this.kits.at(F.lat, F.lon), props = new Props(this.kits.writer(F.lat, F.lon)), B = new Builder([F.e, F.n, F.up], F.at, kit, props), main = [], ways = []; B.south = lat < 0; B.bays = kit.bays; for (const t of packs) if (t) mapRoads(t, F, f, F.size * .72, 60, ways, null, this.rails(F)); for (const r of ways) if (!r.rail) main.push(r); /* families ask for roads; houses and trees also keep off the railway */
    const farmhouse = (p, yaw, w, d, h, sd) => { const e = p[0] * F.e[0] + p[1] * F.e[1], n = p[0] * F.n[0] + p[1] * F.n[1] + p[2] * F.n[2], cs = Math.cos(yaw), sn = Math.sin(yaw), X = (a, b) => [e + a * cs - b * sn, n + a * sn + b * cs]; const R = [X(-w, -d), X(w, -d), X(w, d), X(-w, d)]; if (!fits(F, ways, R)) return; B.add({ R, floors: Math.max(1, Math.round(h * .8 / 3)), sd, front: { x: -cs, y: -sn, d: 20, rank: 0 } }); }; // same builder as in town
    const set = []; /* trees of the parks */ const rings = this.epoch.people >= 1 ? roundabouts(crossings, this.objects, this.objects?.place(lat, lon), main, F).map(o => o.ring) : [], held = [...rings]; /* ground that landmarks, towers and yards keep free of houses: outlines */ place_({ T: this, F, f, l, x, y, lat, lon, size, biome, kit, props, build: B, main, veg, at, tree: this.objects, where: this.objects?.place(lat, lon, '', biome), style: this.towns.style(lat, lon), cities: this.towns.near(lat, lon), city: this.lived?.city || null, lived: this.lived, people: this.epoch.people, busy: (e, n, r) => near(ways, [e, n], r + 1), held, hold: R => held.push(R), plant: (e, n, u, h) => { const p = F.at(e, n); if (!F.own(e, n) || p[3] < .5) return; const t = this.flora.planted(lat, lon, biome, (hash(h, 14) & 0xffff) / 65536, u); if (t) set.push([t[0], p[0], p[1], p[2], t[1], (hash(h, 6) & 0xffff) / 65536 * 6.283, (hash(h, 7) & 0xffff) / 65536, (hash(h, 8) & 0xffff) / 65536, 0]); }, putAt: (id, p, yaw, sx, sy, sz, col) => props.put(id, p, yaw, sx, sy, sz, col), put: (id, e, n, yaw, sx = 1, sy = 1, sz = 1, col = 0xffffff) => { const p = F.at(e, n); if (F.own(e, n) && p[3] > .5) props.put(id, p, yaw, sx, sy, sz, col); } });
    let farmed = 0; for (let i = 3; i < t0.length; i += 4 * 37) farmed = Math.max(farmed, t0[i]);
    if (farmed > 50) { const cl = Math.cos(lat * RAD), so = Math.sin(lon * RAD), co = Math.cos(lon * RAD), sl = Math.sin(lat * RAD), ix = (i, j) => (j + 1) * GB + i + 1, off = (i, j, e, m) => { const p = at(i, j).slice(); p[0] += -so * e - sl * co * m; p[1] += co * e - sl * so * m; p[2] += cl * m; return p; }; // trees and houses of the farm plan (farm.js)
      this.farm.grow(128, cell, (i, j) => LA[ix(i, j)], (i, j) => LO[ix(i, j)], (i, j) => { const o = j * G1 + i; return URB[ix(i, j)] > 20 || W0(o) ? 0 : t0[o * 4 + 3] / 255; },
        (id, i, j, e, m, k, crown) => { const p = off(i, j, e, m), H = plants[id].height_m; if (p[3] < .4) return; put(id, p, crown ? clamp(crown / (2 * (plants[id].crown?.[1] || .3)), H[0] * .35, H[1]) * (.9 + .2 * k) : lerp(H[0], H[1], k), hash(i, j, x, y) % 628 / 100, k, (i * 7 + j * 13) % 10 / 10); },
        (i, j, e, m, [w, d, h], yaw, r1, r2) => { const p = off(i, j, e, m); if (p[3] < 1) return; farmhouse(p, yaw, w * (.85 + .3 * r2) / 2, d * (.85 + .3 * r1) / 2, h, hash(i, j, x * 7 + 1, y)); }); }
    const city = this.lived?.city; if (city) { const open = openPlots(this, this.lived, F, F.size * .75 + 60).concat(airfields(this, F, lat, lon, this.epoch.people)), own = cut(city.roads(F, F.size / 2, 70, (e, n) => F.at(e, n)[3] < .2 || open.some(R => within(R, e, n))), ways.filter(r => r.rail)), clear = city.clear(own), lot = R => fits(F, ways, R, 3) && clear(R), plan = this.towns.style(lat, lon); this.houses(F, F.size * .72, 0, h => { if (!F.own(h.e, h.n) || F.at(h.e, h.n)[3] < .5 || !fits(F, ways, h.R) || held.length && meets(held, h.R)) return; const o = h.lot, gap = Math.min(o.t.g, 14), yard = o.row ? 1.5 : h.front.d - 2; h.free = lot; LOT.w = o.w + gap * .9; LOT.d = LOT.dp = yard + o.d + clamp(o.t.g, 1, 8); if (o.row) h.front.d = 20; B.add(h); LOT.w = 0; });
      for (const r of own) { const s0 = Math.floor(r.P[0][2] / 512) * 512; /* the pattern of the surface repeats */ const st = r.hw + 1.6; for (let i = 0; i + 1 < r.P.length; i += 2) { const Q = r.P.slice(i, i + 3), m = Q[Q.length >> 1]; if (!F.own(m[0], m[1])) continue; const side = k => ({ dirt: r.dirt, half: r.hw / st, P: Q.map((p, j) => { const a = r.P[Math.max(0, i + j - 1)], b = r.P[Math.min(r.P.length - 1, i + j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0], p[1], p[0] - (b[1] - a[1]) / l * st * k, p[1] + (b[0] - a[0]) / l * st * k, p[2] - s0]; }) }); B.pave([side(1), side(-1)], r.id & 255); } } }
    town = { build: B.done(), props: props.done() };
    if (ways.length || held.length) { const dir = [F.e, F.n], inside = p => held.some(R => { for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; if ((b[0] - a[0]) * (p[1] - a[1]) < (b[1] - a[1]) * (p[0] - a[0])) return false; } return true; }), on = (x, y, z) => { const p = [x * dir[0][0] + y * dir[0][1] + z * dir[0][2], x * dir[1][0] + y * dir[1][1] + z * dir[1][2]]; return held.length && inside(p) || near(ways, p, 2.2, 20); }; for (const k in tmp) tmp[k] = tmp[k].filter(p => !on(p[0], p[1], p[2])); for (const k in grown.list) { const a = grown.list[k], o = []; for (let i = 0; i < a.length; i += 8) if (!on(a[i], a[i + 1], a[i + 2])) for (let j = 0; j < 8; j++) o.push(a[i + j]); grown.list[k] = o; } }
    for (const t of set) { const l = grown.list[t[0]] ||= []; if (Array.isArray(l)) l.push(...t.slice(1)); else { const a = new Float32Array(l.length + 8); a.set(l); a.set(t.slice(1), l.length); grown.list[t[0]] = a; } }
    for (const k in tmp) { const a = tmp[k]; for (let i = a.length - 1; i > 0; i--) { const j = hash(i, 31) % (i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } const F = new Float32Array(a.length * 8); a.forEach((r, i) => F.set(r, i * 8)); out[k] = F; } // shuffled, so any prefix is an even thinning
    for (const k in grown.list) if (!out[k]) out[k] = new Float32Array(grown.list[k]); else { const A = out[k], B2 = grown.list[k], F = new Float32Array(A.length + B2.length); F.set(A); F.set(B2, A.length); out[k] = F; }
    return { list: out, biome, town, community: grown.community, province: grown.province };
  }
  /** Distance to the nearest river or road centre line, rasterised segment by segment over the chunk grid: d, w (width) and for rivers z (height of the water). */
  carve(f, u0, v0, st, cell, tiles, roads, least = .2) {
    const { d, w, z, rail, at, bed, sure, wide } = CARVE[roads], mid = faceDir(f, u0 + st * 64, v0 + st * 64), todo = []; let hit = false, most = 0;
    for (const t of tiles) for (const r of roads ? ways(t, mid, cell * 130 + 200) : t.rivers) {
      if (r.w < cell * (roads ? least : .09) || (roads && hidden(r, cell))) continue; const reach = roads ? r.w / 2 + 8 + cell + 180 : Math.max(r.w * 1.8 + 80, cell * 1.5) + 420; if (r.n && Math.hypot(r.n[0] - mid[0], r.n[1] - mid[1], r.n[2] - mid[2]) * A > r.r * 1.01 + reach + cell * 130) continue; todo.push(t, r, reach); most = Math.max(most, r.w); }
    const matters = roads ? 188 + cell : Math.max(1.21 * most + 325, cell * 3); // farther than this from its bank no river or road here changes anything
    const bends = j => { WARPED[j] = 1; const i0 = j * GB; valueRow(P, i0, i0 + GB, A / 2600, 0, 0, 0, NS, -i0); valueRow(P, i0, i0 + GB, A / 600, 0, 0, 0, NC, -i0); valueRow(P, i0, i0 + GB, A / 2600, 9, 0, 0, PN, -i0); valueRow(P, i0, i0 + GB, A / 600, 0, 9, 0, PN2, -i0); for (let k = 0, o = i0 * 2; k < GB; k++, o += 2) { WARP[o] = (NS[k] * 330 + NC[k] * 70) / cell; WARP[o + 1] = (PN[k] * 330 + PN2[k] * 70) / cell; } }; // how far a line sways, made for the rows that need it
    for (let n = 0; n < todo.length; n += 3) { const t = todo[n], r = todo[n + 1], R = todo[n + 2] / cell; let a = null, b = null, m = null;
      const seg = (p, q) => { // p, q: [x, y, width, water height, sway]
        const px = p[0], py = p[1], x = q[0], y = q[1], x0 = Math.max(0, Math.ceil(Math.min(x, px) - R)), x1 = Math.min(GB - 1, Math.floor(Math.max(x, px) + R)), y0 = Math.max(0, Math.ceil(Math.min(y, py) - R)), y1 = Math.min(GB - 1, Math.floor(Math.max(y, py) + R)); if (x0 > x1 || y0 > y1) return;
        if (!hit) { hit = true; d.fill(1e9); w.fill(0); WARPED.fill(0); if (roads) { rail.fill(0); at.fill(0); bed.fill(0); sure.fill(0); } else z.fill(0); }
        const ex = x - px, ey = y - py, il = 1 / (ex * ex + ey * ey || 1e-9), p2 = p[2], w2 = q[2] - p2, p3 = p[3], w3 = q[3] - p3, p4 = p[4], w4 = q[4] - p4, p5 = p[5], w5 = q[5] - p5, sways = p4 > 0 || q[4] > 0, c2 = cell * cell, isRail = r.rail ? 1 : 0;
        const E = (matters + Math.max(p2, q[2]) / 2) / cell + (sways ? 420 / cell * 1.1 * Math.max(p4, q[4]) * 1.5 : 0), wideM = E * Math.sqrt(ex * ex + ey * ey), xa = Math.max(x0, Math.ceil(Math.min(x, px) - E)), xb = Math.min(x1, Math.floor(Math.max(x, px) + E)), ya = Math.max(y0, Math.ceil(Math.min(y, py) - E)), yb = Math.min(y1, Math.floor(Math.max(y, py) + E)), slant = Math.abs(ey) > 1e-6;
        for (let j = ya; j <= yb; j++) { const Y0 = j - py; let a = xa, b = xb; if (slant) { const c = px + Y0 * ex / ey, e = wideM / Math.abs(ey); if (c - e > a) a = Math.ceil(c - e); if (c + e < b) b = Math.floor(c + e); } if (a > b) continue; if (sways && !WARPED[j]) bends(j); // only the stretch near the line
          for (let k = a, o = j * GB + a; k <= b; k++, o++) { let X = k - px, Y = Y0, s = clamp((X * ex + Y * ey) * il, 0, 1); if (sways) { const wa = p4 + w4 * s; if (wa > 0) { X += WARP[o * 2] * wa; Y += WARP[o * 2 + 1] * wa; s = clamp((X * ex + Y * ey) * il, 0, 1); } }
            const dx = X - ex * s, dy = Y - ey * s, WW = p2 + w2 * s, best = d[o] - w[o] / 2, lim = best + WW / 2, D2 = (dx * dx + dy * dy) * c2; if (lim <= 0 || D2 > lim * lim * 1.000001) continue; const D = Math.sqrt(D2);
            if (D - WW / 2 < best) { d[o] = D; w[o] = WW; if (roads) { rail[o] = isRail; at[o * 2] = k - dx; at[o * 2 + 1] = j - dy; bed[o] = p3 + w3 * s; sure[o] = p5 + w5 * s; } else z[o] = p3 + w3 * s; } } } };
      const half = (p, q) => p.map((v, i) => (v + q[i]) / 2), far = p => p[0] < -R * 2 - 200 || p[1] < -R * 2 - 200 || p[0] > GB + R * 2 + 200 || p[1] > GB + R * 2 + 200;
      for (let i = 0, k = 0; i < r.p.length; i += 2, k++) {
        const [rx, ry] = r.W ? unstep(r.p, i) : [r.p[i], r.p[i + 1]], lon = (rx + t.tx) * 7.5 - 180, lat = 90 - (ry + t.ty) * 7.5, q = dirFaceOn(f, normal(lat, lon)); if (!q) { if (m) seg(m, b); a = b = m = null; continue; }
        const W = r.W ? r.W[k] : r.w, c = [(q[0] - u0) / st + 1, (q[1] - v0) / st + 1, W, r.Z ? r.Z[k] : roads ? 0 : NaN, roads ? r.S : sway(W, r.W ? bilin(t.urban, TH, TH, t.hx(lon), t.hy(lat), false) / 255 : 0), r.G ? r.G[k] : 0];
        if (roads || !r.W) { if (b) seg(b, c); b = c; continue; } // roads are drawn as they are; rivers round their bends, from the middle of one stretch to the middle of the next
        if (!b) { b = m = c; continue; } const e = half(b, c); if (far(b) || (Math.abs(e[0] - m[0]) + Math.abs(e[1] - m[1]) < 6)) { seg(m, b); seg(b, e); } else { let g = m; for (let h = 1; h <= 4; h++) { const u = h / 4, n = m.map((v, i) => v * (1 - u) * (1 - u) + 2 * b[i] * u * (1 - u) + e[i] * u * u); seg(g, n); g = n; } } m = e; b = c;
      }
      if (m && b !== m) seg(m, b);
    }
    if (hit && roads) { wide.set(w); for (let i = 0; i < GG; i++) if (d[i] > w[i] / 2 + cell + 12) w[i] = 0; } return hit ? CARVE[roads] : null;
  }
}
/** share of the 400 m wobble a river may take: at most a quarter of its own width sideways, none in towns */
export const sway = (w, town) => Math.min(1, .25 * w / 566) * (1 - clamp((town - .05) / .2, 0, 1));
export const SCATTER = 14;
const sampleKG = (t, lat, lon) => t.kg[(clamp(t.hy(lat) + .5, 0, TH - 1) | 0) * TH + (clamp(t.hx(lon) + .5, 0, TH - 1) | 0)];
function dirFaceOn(f, n) { const q = dirFace(n); if (q[0] === f) return [q[1], q[2]]; return null; }
/** vector tile units <-> metres in a chunk's plane, good to centimetres over a kilometre */
function tilePlane(T, F) { const t0 = T[0], mpu = t0.mpu(F.lat), s = Math.sin(F.lat * RAD), GX = (F.lon + 180) / 360 * t0.n * 4096, GY = (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * t0.n * 4096; return [(t, X, Y) => [(t.x * 4096 + X - GX) * mpu, (GY - t.y * 4096 - Y) * mpu], (t, e, n) => [e / mpu + GX - t.x * 4096, GY - n / mpu - t.y * 4096]]; }
/** is a point within d metres of the edge of any of these roads, or between two carriageways no more than `gap` metres apart */
const FLAT = new WeakMap(); // their stretches after each other: start, step, 1 / length squared, half width, middle, half size
function near(roads, p, d, gap = 1e9) {
  let S = FLAT.get(roads); if (!S) { const o = []; for (const r of roads) for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], x = b[0] - a[0], y = b[1] - a[1]; o.push(a[0], a[1], x, y, x * x + y * y || 1, r.hw, a[0] + x / 2, a[1] + y / 2, Math.max(Math.abs(x), Math.abs(y)) / 2 + .01, -(r.twin || 0) * (r.apart || 0)); } FLAT.set(roads, S = Float64Array.from(o)); }
  const e = p[0], n = p[1]; for (let i = 0; i < S.length; i += 10) { const w = S[i + 5] + d, I = Math.abs(S[i + 9]) <= gap ? S[i + 9] : 0, far = Math.max(w, Math.abs(I)) + S[i + 8], u = e - S[i + 6], v = n - S[i + 7]; if (u > far || -u > far || v > far || -v > far) continue; const x = S[i + 2], y = S[i + 3], a = e - S[i], b = n - S[i + 1], t = clamp((a * x + b * y) / S[i + 4], 0, 1), g = x * t - a, h = y * t - b; if (g * g + h * h < w * w) return true; if (I) { const s = (a * y - b * x) * Math.sign(I), q = a * x + b * y, l = S[i + 4]; if (s > 0 && s * s < I * I * l && q >= 0 && q <= l) return true; } } return false;
}
/** may a building with this outline stand here: dry at every corner, d metres from the edge of every real road, not between carriageways. One corner alone says little, houses are up to 40 m long */
const FOOT = new Float64Array(4);
function fits(F, roads, R, d = 8) {
  let x = 0, y = 0, r = 0; for (const p of R) { F.into(p[0], p[1], FOOT); if (FOOT[3] < 1) return false; x += p[0] / R.length; y += p[1] / R.length; } if (!roads.length) return true; for (const p of R) r = Math.max(r, Math.hypot(p[0] - x, p[1] - y)); if (!near(roads, [x, y], r + d)) return true;
  for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9)); for (let k = 0; k < n; k++) if (near(roads, [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], d)) return false; } return true;
}
/** nearest street to a point: {x, y unit vector towards it, d to its kerb, rank}; segments are kept in 64 m cells */
function nearest(roads) { const C = 64, m = new Map(); for (const r of roads) if (r.rank >= 0) for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 50)); const done = new Set(); for (let k = 0; k <= n; k++) { const x = Math.floor((a[0] + (b[0] - a[0]) * k / n) / C), y = Math.floor((a[1] + (b[1] - a[1]) * k / n) / C); for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const key = (x + u) * 8192 + y + v; if (done.has(key)) continue; done.add(key); let l = m.get(key); if (!l) m.set(key, l = []); l.push([a, b, r]); } } }
  return (e, n) => { let best = 60, o = null; for (const [a, b, r] of m.get(Math.floor(e / C) * 8192 + Math.floor(n / C)) || []) { const x = b[0] - a[0], y = b[1] - a[1], t = clamp(((e - a[0]) * x + (n - a[1]) * y) / (x * x + y * y || 1), 0, 1), u = a[0] + x * t - e, v = a[1] + y * t - n, l = Math.hypot(u, v), d = l - r.hw; if (d < best && l > .1) { best = d; o = { x: u / l, y: v / l, d, rank: r.rank }; } } return o; }; }
