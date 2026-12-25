// The terrain function: real map + data tree -> any point on Earth at any detail.
// Pure and deterministic. Used by the chunk workers, by earth.query() and by the tests.
import { A, A2, B2, RAD, DEG, clamp, smooth, lerp, faceDir, faceRow, tanQ, dirFace, place, dot, normal, hash, toGeo } from './math.js';
import { valueRow } from './noise.js';
import { BW, BH, TH, T, DRY, bilin, bilinRow, cubic } from './raster.js';
import { Settlement } from './settle.js'; import { Flora } from './flora.js';
import { FACES } from './math.js'; import { Farm, workedRow, woodedRow } from './farm.js'; import { Kits } from './kit.js'; import { Builder, Props } from './house.js'; import { buildings, outlines } from './mapdata.js';
import { finder } from './towns.js'; import { ways, bent } from './routes.js'; import { street, frame, tileRoads, townRoads, mapRoads, roadWidth, Grid } from './street.js';

import { Landforms, under, P as NUM, L0, L1, OCT, LAM, ROW, SS, QS, RU, RM, RS, RB, RW, RO, RQ } from './landform.js';
const G1 = 129, GB = 131, N1 = 257, GG = GB * GB; // samples per chunk edge; with border
// ---- working memory, used again for every piece of ground: a piece is built in one go, nothing here outlives chunk()
const P = new Float64Array(GG * 3), LA = new Float64Array(GG), LO = new Float64Array(GG), BS = new Float32Array(GG), PK = new Float32Array(GG), CAP = new Float32Array(GG), H = new Float32Array(GG), W = new Float32Array(GG), H0 = new Float32Array(GG); // direction, latitude, longitude, map height, summits and their caps, height, height above water
const WHO = new Uint8Array(GG), URB = new Uint8Array(GG), STEEP = new Uint8Array(GG), VEG = new Float32Array(GG * 4), TINT = new Float32Array(GG * 3), URBF = new Float64Array(GG), INK = new Float64Array(GG), PCOL = new Float64Array(GG * 3), PMIX = new Float64Array(GG), PSET = new Uint8Array(GG), T1S = new Uint8Array(G1 * G1 * 4), T1W = new Uint32Array(T1S.buffer); // number of the tile, town, farmland that is too steep, cover, tint, then what is painted on: towns, water, colour and how much of it
const [COV, SND, DRYC, SAND, PN, PN2, NS, NC, REL, WRM, WOOD, WRK, WRK2, WAT, PAVE, WOODS, TA] = Array.from({ length: 17 }, () => new Float64Array(ROW)), LEV = new Float64Array(ROW), SYS = new Int16Array(ROW), U3 = [0, 0, 0];
/** a buffer that grows as needed */
const pool = {}; const scratch = (name, n, Type = Float64Array) => { const a = pool[name]; return a && a.length >= n ? a : pool[name] = new Type(n); };
/** distance maps of rivers [0] and roads [1], see carve() */
const CARVE = [0, 1].map(() => ({ d: new Float32Array(GG), w: new Float32Array(GG), z: new Float32Array(GG), rail: new Uint8Array(GG), at: new Float32Array(GG * 2), bed: new Float32Array(GG), sure: new Float32Array(GG), wide: new Float32Array(GG) })), WARP = new Float32Array(GG * 2), WARPED = new Uint8Array(GB);
const cr = t => [t * (-.5 + t * (1 - .5 * t)), 1 + t * t * (1.5 * t - 2.5), t * (.5 + t * (2 - 1.5 * t)), t * t * (.5 * t - .5)];

export class Terrain {
  constructor(tree, base, places, countries = null) {
    this.kits = new Kits(tree.spheres.anthroposphere, countries); this.towns = new Settlement(tree, places, this.kits); this.farm = base ? new Farm(tree, base) : null; this.flora = new Flora(tree); this.tree = tree; this.base = base; const lf = tree.spheres.geosphere.landforms, bio = tree.spheres.biosphere.biomes;
    this.lf = lf; this.land = new Landforms(tree, base);
    this.biomes = tree.climate_index.biome.map(id => { const b = bio[id], g = b.ground; return { id, cover: b.trees.cover, farm: b.farm, sand: g.sand || 0, dry: (g.dry_grass || 0) + (g.soil || 0) * .8 + (g.gravel || 0) * .6 + (g.sand || 0), ice: id === 'ice_cap' ? 1 : 0, gravel: g.gravel || 0 }; });
    this.cover = new Float64Array(256); this.sandy = new Float64Array(256); this.arid = new Float64Array(256); this.biomes.forEach((B, i) => { this.cover[i + 1] = B.cover; this.sandy[i + 1] = B.sand; this.arid[i + 1] = B.dry; }); // by climate code
    this.epoch = { sea_level_m: 0, temperature_c: 0, people: 1 }; this.river = tree.spheres.hydrosphere.water.river.depth_ratio;
  }
  /** Slope of the map and relief felt right here (how far the map moves within ~1.3 km: plateaus stay flat next to a canyon). Fills k.gx..gz, k.relief. */
  slopes(src, k, relief0, near) {
    const { lat, lon, n } = k, c = Math.max(.15, Math.cos(lat * RAD)), H = (a, b) => { const h = src.height(a, b); return near ? this.land.sharpen(h, normal(a, b), near, src) : h; }, d = src.fine && !src.far ? .003 : .006, e = d / c, m = 2 * d * RAD * A, gn = (H(lat + d, lon) - H(lat - d, lon)) / m, ge = (H(lat, lon + e) - H(lat, lon - e)) / m, so = n[1] / c, co = n[0] / c;
    k.gx = -so * ge - n[2] * co * gn; k.gy = co * ge - n[2] * so * gn; k.gz = c * gn; const D = .0117, E = D / c, h = k.h, mx = Math.max(Math.abs(src.height(lat + D, lon) - h), Math.abs(src.height(lat - D, lon) - h), Math.abs(src.height(lat, lon + E) - h), Math.abs(src.height(lat, lon - E) - h)); k.relief = Math.min(relief0 * 1.15, mx * 1.6 + relief0 * .10);
  }
  /** one node of the landform grid: map facts at a point -> blended numbers. near: volcanoes and reefs around here */
  place(o, at, lat, lon, n, src, near, B, level) {
    const b = this.base, k = this._k || (this._k = {}); k.lat = lat; k.lon = lon; k.n = n; const h0 = src.height(lat, lon); k.h = near ? this.land.sharpen(h0, n, near, src) : h0; this.slopes(src, k, k.relief0 = b.reliefAt(lat, lon), near); if (near) this.land.sharpen(h0, n, near, src); k.vol = near ? this.land.vol : 0; k.vk = this.land.vk; k.dry = B.dry * (B.sand > .3 ? 1.2 : 1); k.warm = b.warmest(lat, lon, k.h) + this.epoch.temperature_c; k.h0 = b.height(lat, lon); k.glacier = Math.max(B.ice, b.iceAt(lat, lon)); k.level = level;
    this.land.node(o, at, k); return k;
  }
  /** how much of the synthetic height survives: little near the shore (the real coastline stays put) and under the sea */
  damp(rel) { return rel < 0 ? this.lf.sea_floor.damping * clamp(-rel / 60, .06, 1) : clamp(rel / 45, .08, 1); }
  /** height above the nearest water, for damp(): dry hollows count from sea level, so they meet the coastal plain without a step */
  above(h, level) { return level === null || level === DRY ? Math.abs(h) < 45 ? Math.abs(h) : 1e4 : h - level; }
  sampleAt(lat, lon, tile) { const b = this.base, i = tile ? (clamp(tile.hy(lat) + .5, 0, TH - 1) | 0) * TH + (clamp(tile.hx(lon) + .5, 0, TH - 1) | 0) : b.idx(lat, lon), t = tile || b; return { code: t.kg[i], level: t.level[i] }; }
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
    for (const r of ways(tile, n, reach)) { if (r.rail) continue; for (let i = 2; i < r.p.length; i += 2) { const ax = (r.p[i - 2] + tile.tx) * 7.5 - 180, ay = 90 - (r.p[i - 1] + tile.ty) * 7.5, bx = (r.p[i] + tile.tx) * 7.5 - 180, by = 90 - (r.p[i + 1] + tile.ty) * 7.5, ex = (bx - ax) * c, ey = by - ay, t = clamp(((lon - ax) * c * ex + (lat - ay) * ey) / (ex * ex + ey * ey || 1e-12), 0, 1), dx = (lon - ax) * c - ex * t, dy = lat - ay - ey * t, d = dx * dx + dy * dy; if (d < best) { best = d; o = { lat: ay + ey * t, lon: ax + (bx - ax) * t, heading: Math.atan2(ex, ey) * DEG, km: Math.sqrt(d) * 111.3, S: r.S }; } } }
    if (o) { if (o.S) { const q = dirFace(normal(o.lat, o.lon)), g = faceDir(q[0], ...bent(...q)); o.lat = Math.asin(g[2]) * DEG; o.lon = Math.atan2(g[1], g[0]) * DEG; } delete o.S; return o; } } return null; }
  /** Landform numbers and the longest wavelengths on a coarse grid (every 4th sample or so), read back by interpolation. Nodes sit on
   *  the same lattice in every chunk of a level, so neighbours agree. first: leave all rungs to the fine grid (streamed height). */
  forms(f, u0, v0, st, cell, tileAt, useTiles, near, live, room = 20) {
    const L = this.land, step = cell < 320 ? 4 : cell < 700 ? 2 : 1, ns = 128 / step + 5, nf = L.F.length, one = scratch('node', L.size), cs = NUM.W + room, G = scratch('nodes', ns * ns * cs), S = scratch('states', ns * ns * 7), n = [0, 0, 0]; let split = 0; if (!live) while (split < OCT && LAM[split] >= 10 * step * cell && step > 1) split++;
    const col = new Int16Array(nf).fill(-1), seen = []; let ltx = -1, lty = -1, t = null; for (let k = 0; k < ns; k++) TA[k] = tanQ(u0 + (k - 2) * step * st); // only forms that occur here get a column
    for (let j = 0, i = 0; j < ns; j++) {
      faceRow(f, TA, tanQ(v0 + (j - 2) * step * st), ns, RU, 0); let from = 0, was = -1;
      for (let k = 0; k < ns; k++, i++) {
        n[0] = RU[k * 3]; n[1] = RU[k * 3 + 1]; n[2] = RU[k * 3 + 2]; const lat = Math.asin(clamp(n[2], -1, 1)) * DEG, lon = Math.atan2(n[1], n[0]) * DEG; if (useTiles) { const tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); if (tx !== ltx || ty !== lty) { ltx = tx; lty = ty; t = tileAt(tx, ty); } }
        const s = this.sampleAt(lat, lon, t), level = s.level === DRY ? null : s.level === 0 ? this.epoch.sea_level_m : s.level, K = this.place(one, 0, lat, lon, n, t || this.base, near, this.biomes[s.code - 1], level), o = i * cs; for (let m = 0; m < NUM.W; m++) G[o + m] = one[m]; for (let c = 0; c < seen.length; c++) G[o + NUM.W + c] = one[NUM.W + seen[c]];
        for (let q = 0; q < nf; q++) if (one[NUM.W + q] > 0 && col[q] < 0) { const c = seen.length; if (c === room) return this.forms(f, u0, v0, st, cell, tileAt, useTiles, near, live, nf); col[q] = c; seen.push(q); for (let p = 0; p < i; p++) G[p * cs + NUM.W + c] = 0; G[o + NUM.W + c] = one[NUM.W + q]; }
        const r = k * SS; RS[r] = RS[r + 5] = RS[r + 6] = 0; RS[r + 1] = K.gx; RS[r + 2] = K.gy; RS[r + 3] = K.gz; RS[r + 4] = 1; if (!split) continue;
        RS[r + 7] = this.damp(this.above(K.h, level)); for (let m = 0; m < 3; m++) RM[k * 3 + m] = n[m] * A; const fine = t && t.fine ? 1 : 0; if (fine !== was) { if (k) L.octaves(G, j * ns * cs, cs, from, k, 0, split, cell, was ? L1 : L0, step * cell); from = k; was = fine; }
      }
      if (split) L.octaves(G, j * ns * cs, cs, from, ns, 0, split, cell, was ? L1 : L0, step * cell); for (let k = 0; k < ns; k++) for (let m = 0; m < 7; m++) S[(j * ns + k) * 7 + m] = RS[k * SS + m];
    }
    // what is the same all over the piece is written once, the rest is interpolated: nodes to rows, then along the row
    const O = scratch('row', ROW * cs), vary = []; const used = seen.map((q, c) => { for (let p = 0; p < ns * ns; p++) if (G[p * cs + NUM.W + c] > .02) return true; return false; }), at = []; for (let m = 0; m < NUM.W; m++) at.push(m); seen.forEach((q, c) => { if (used[c]) at.push(NUM.W + c); }); L.look(seen.map((q, c) => [q, NUM.W + c]).filter((_, c) => used[c]).sort((a, b) => a[0] - b[0]));
    for (const m of at) { const v = G[m]; let same = !(live && m === NUM.relief); for (let p = 1; p < ns * ns && same; p++) if (G[p * cs + m] !== v) same = false; if (same) for (let k = 0; k < GB; k++) O[k * cs + m] = v; else vary.push(m); }
    const nv = vary.length, cols = Int32Array.from(vary), R = scratch('across', ns * nv), Q = scratch('state', ns * 7), W4 = Array.from({ length: step }, (_, i) => cr(i / step));
    return { split, O, cs, row(j) {
      { const v = j - 1 + 2 * step, a = Math.floor(v / step), e = v / step - a, d = 1 - e, w = W4[v % step], w0 = w[0], w1 = w[1], w2 = w[2], w3 = w[3], a1 = Math.min(a + 1, ns - 1); for (let k = 0; k < ns; k++) { const p = (a * ns + k) * cs, q = (a1 * ns + k) * cs, o = k * nv, u = k * 7, y = (a * ns + k) * 7, z = (a1 * ns + k) * 7, x = ns * 7; if (e === 0) for (let c = 0; c < nv; c++) R[o + c] = G[p + cols[c]]; else for (let c = 0; c < nv; c++) { const m = cols[c]; R[o + c] = G[p + m] * d + G[q + m] * e; }
        for (let m = 1; m < 6; m++) Q[u + m] = S[y + m] * d + S[z + m] * e; if (split) for (let m = 0; m < 7; m += 6) Q[u + m] = e === 0 ? S[y + m] : w0 * S[y - x + m] + w1 * S[y + m] + w2 * S[y + x + m] + w3 * S[y + x + x + m]; } }
      for (let k = 0; k < GB; k++) { const v = k - 1 + 2 * step, a = Math.floor(v / step), e = v / step - a, d = 1 - e, w = W4[v % step], a1 = Math.min(a + 1, ns - 1), p = a * nv, q = a1 * nv, o = k * cs, s = k * SS, y = a * 7, z = a1 * 7; if (e === 0) for (let c = 0; c < nv; c++) O[o + cols[c]] = R[p + c]; else for (let c = 0; c < nv; c++) O[o + cols[c]] = R[p + c] * d + R[q + c] * e;
        RS[s + 1] = Q[y + 1] * d + Q[z + 1] * e; RS[s + 2] = Q[y + 2] * d + Q[z + 2] * e; RS[s + 3] = Q[y + 3] * d + Q[z + 3] * e; RS[s] = RS[s + 5] = RS[s + 6] = 0; RS[s + 4] = 1; if (split) { RS[s + 4] = Q[y + 4] * d + Q[z + 4] * e; RS[s + 5] = Q[y + 5] * d + Q[z + 5] * e; for (let m = 0; m < 7; m += 6) RS[s + m] = e === 0 ? Q[y + m] : w[0] * Q[y - 7 + m] + w[1] * Q[y + m] + w[2] * Q[y + 7 + m] + w[3] * Q[y + 14 + m]; } } } };
  }
  /** Build one quadtree chunk. tileAt(tx, ty) returns a decoded Tile or null; lived: the settlements around it (towns.js), else the coarse town map is used */
  chunk(f, l, x, y, tileAt, live = null, lived = null) {
    const S = 2 / (1 << l), u0 = -1 + x * S, v0 = -1 + y * S, st = S / 128, cell = A * Math.PI / 2 / (1 << l) / 128, useTiles = l >= 4, tree = this.epoch.people, b = this.base, land = this.land;
    const pos = new Float32Array(65 * 65 * 4), t0 = new Uint8Array(G1 * G1 * 4), t1 = new Uint8Array(N1 * N1 * 4), t2 = new Uint8Array(G1 * G1 * 4), cd = faceDir(f, u0 + S / 2, v0 + S / 2);
    let near = l >= 5 ? land.near(cd, cell * 100, b) : null; const list = [null], seen = new Map(), number = t => { let i = list.indexOf(t); if (i < 0) { i = list.length; list.push(t); } return i; };
    // ---- the grid: directions, tiles, map heights
    for (let k = 0; k < GB; k++) TA[k] = tanQ(u0 + (k - 1) * st);
    for (let j = 0, ltx = -1, lty = -1, id = 0; j < GB; j++) { const i0 = j * GB; faceRow(f, TA, tanQ(v0 + (j - 1) * st), GB, P, i0 * 3);
      for (let i = i0; i < i0 + GB; i++) { const lat = LA[i] = Math.asin(clamp(P[i * 3 + 2], -1, 1)) * DEG, lon = LO[i] = Math.atan2(P[i * 3 + 1], P[i * 3]) * DEG; if (!useTiles) { WHO[i] = 0; continue; }
        const tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); if (tx !== ltx || ty !== lty) { ltx = tx; lty = ty; const t = tileAt(tx, ty) || null; id = number(t); if (t && !seen.has(t)) { seen.set(t, 1); t.look = tileAt; t.far = cell > 700; near = land.tops(near, t, cd, cell * 100); } } WHO[i] = id; } }
    const anyTile = list.length > 1, runs = (j, go) => { const i0 = j * GB, i1 = i0 + GB; for (let i = i0; i < i1;) { const w = WHO[i]; let e = i + 1; if (!anyTile) e = i1; else while (e < i1 && WHO[e] === w) e++; go(list[w], i, e); i = e; } }; // stretches of a row that lie on one tile
    for (let j = 0; j < GB; j++) runs(j, (t, i0, i1) => { (t || b).heights(LA, LO, i0, i1, BS); }); if (near) for (let i = 0; i < GG; i++) { U3[0] = P[i * 3]; U3[1] = P[i * 3 + 1]; U3[2] = P[i * 3 + 2]; BS[i] = land.sharpen(BS[i], U3, near, list[WHO[i]]); PK[i] = land.peak; CAP[i] = land.cap; }
    // ---- live tiles: real height and imagery on this grid
    const LH = live?.height, LI = live?.image, LV = live?.vec, map = LV?.length ? live.paint(LV, t => this.affine(f, u0, v0, S, t), cell / 2, Math.asin(cd[2]) * DEG, this.kits.at(Math.asin(cd[2]) * DEG, Math.atan2(cd[1], cd[0]) * DEG)) : null; let MX, MY, lam0 = L0, SL = null, sea = false, grid = 0; // grid: true spacing of streamed heights: 30 m satellite data up to zoom 14, finer where lidar exists
    if (LH || LI) { MX = new Float64Array(GG); MY = new Float64Array(GG); const m0 = live.mercX(LO[GB * 65 + 65]); for (let i = 0; i < GB * GB; i++) { let q = live.mercX(LO[i]); if (q - m0 > .5) q -= 1; if (q - m0 < -.5) q += 1; MX[i] = q; MY[i] = live.mercY(LA[i]); } }
    const mk = (i, c2) => { const k = clamp(i % GB - 1, 0, 128) * 2, j = clamp((i / GB | 0) - 1, 0, 128) * 2; return map.mask[(j * N1 + k) * 4 + c2]; };
    if (LH) { const px = 40075016 * Math.cos(Math.asin(cd[2])) / LH.s; lam0 = Math.max(px * 3, cell * 2.01); grid = px < 6 ? px : Math.max(px, 30); SL = new Float32Array(GB * GB * 3); const smoothH = cell < px * .7; for (let i = 0; i < GB * GB; i++) { const X = MX[i] * LH.s - LH.a * 256 - .5, Y = MY[i] * LH.s - LH.b * 256 - .5, old = BS[i]; let h = smoothH ? cubic(LH.d, LH.w, LH.h, X, Y, false) : bilin(LH.d, LH.w, LH.h, clamp(X, 0, LH.w - 1.01), Y, false); if (!map && h < 0 && old > 3) h = .6; else if (h < .3 && h > -.3 && old < -1) h = old; /* land models call the sea 0 */ BS[i] = h; }
      const c1 = Math.cos(Math.asin(cd[2])), pm = 40075016 * c1 / LH.s, w = 3; for (let i = 0; i < GB * GB; i++) { const X = MX[i] * LH.s - LH.a * 256 - .5, Y = MY[i] * LH.s - LH.b * 256 - .5, g = (a, b) => bilin(LH.d, LH.w, LH.h, clamp(X + a, 0, LH.w - 1.01), clamp(Y + b, 0, LH.h - 1.01), false), ge = (g(w, 0) - g(-w, 0)) / (2 * w * pm), gn = (g(0, -w) - g(0, w)) / (2 * w * pm), nx = P[i * 3], ny = P[i * 3 + 1], nz = P[i * 3 + 2], r = Math.hypot(nx, ny) || 1e-9, co = nx / r, so = ny / r; SL[i * 3] = -so * ge - nz * co * gn; SL[i * 3 + 1] = co * ge - nz * so * gn; SL[i * 3 + 2] = r * gn; } }
    const form = cell < L0 / 2 ? this.forms(f, u0, v0, st, cell, tileAt, useTiles, near, LH ? OCT : 0) : null, O = form?.O, cs = form?.cs, reef = land.onReef;
    const quiet = !!(LI || live?.wait); // real pictures are here or on their way: invent no towns, roads or fields
    const riv = anyTile && cell < 900 && !quiet ? this.carve(f, u0, v0, st, cell, seen.keys(), 0) : null, way = anyTile && cell < 45 && !quiet ? this.carve(f, u0, v0, st, cell, seen.keys(), 1) : null, painted = cell < 30 && !quiet, towns = this.towns, BU = lived && lived.paint(LA, LO, GB, cell, finder(f, l, x, y)), warm = this.epoch.temperature_c, sys = this.farm?.sys, crops = cell < 6000 && !quiet && tree !== 0; this.lived = lived;
    let minD = 1e9, minH = 1e9, maxH = -1e9; if (!map) { WAT.fill(0); PAVE.fill(0); WOODS.fill(0); }
    // ---- the ground, row by row
    for (let j = 0; j < GB; j++) {
      const i0 = j * GB, i1 = i0 + GB; let sandy = false;
      runs(j, (t, a, e) => { this.climate(t, a, e, a - i0); for (let i = a, k = a - i0; i < e; i++, k++) { URBF[i] = t ? (BU ? BU[i] : bilin(t.urban, TH, TH, t.hx(LO[i]), t.hy(LA[i]), false) / 255) * tree : 0; } });
      for (let k = 0, i = i0; k < GB; k++, i++) { const lake = LEV[k]; let level = lake; if (LH && level !== 0) level = DRY; if (level === 0) level = this.epoch.sea_level_m; if (SND[k] > 0) sandy = true;
        if (map) { const g = mk(i, 1) / 255, bl = mk(i, 2) / 255, oc = g > .5 && bl > .5; PAVE[k] = mk(i, 0) / 255; WOODS[k] = g < .5 && bl > .5 ? bl : 0; WAT[k] = 0; if (oc) { sea = true; } else { WAT[k] = g; if (level !== DRY && g < .5 && BS[i] < .8) BS[i] = .8; if (g >= .5) { level = DRY; if (lake > DRY && lake !== 0) BS[i] = Math.max(BS[i], lake); } } if (oc) BS[i] = Math.min(BS[i], -1.4); }
        LEV[k] = level; }
      if (sandy) valueRow(P, i0, i1, 90, 0, 0, 0, NS, -i0); if (!form || SL) { bilinRow(b.relief, BW, BH, 10, 0, LA, LO, i0, i1, REL); for (let k = 0; k < GB; k++) { const v = REL[k] / 6; REL[k] = v * v; } }
      if (form) { // the landform: shapes finer than the map
        form.row(j); for (let k = 0, i = i0; k < GB; k++, i++) { const o = k * cs, r = k * SS, level = LEV[k], base = BS[i]; let own = 1 - .8 * URBF[i]; if (SL) { own *= (1 - .9 * PAVE[k]) * (1 - WAT[k]); const g0 = SL[i * 3], g1 = SL[i * 3 + 1], g2 = SL[i * 3 + 2]; RS[r] = RS[r + 6] = RS[r + 5] = 0; RS[r + 4] = 1; RS[r + 1] = g0; RS[r + 2] = g1; RS[r + 3] = g2; O[o + NUM.relief] = Math.min(REL[k] * 1.2 + 8, Math.hypot(g0, g1, g2) * 900 + REL[k] * .08); } else if (way) own *= 1 - .92 * smooth(170, 14, way.d[i]);
          const p = i * 3, q = k * 3, nx = P[p], ny = P[p + 1], nz = P[p + 2]; RU[q] = nx; RU[q + 1] = ny; RU[q + 2] = nz; RM[q] = nx * A; RM[q + 1] = ny * A; RM[q + 2] = nz * A; RS[r + 7] = this.damp(this.above(base, level)) * own * (SL ? .55 : 1); RB[k] = base; RW[k] = level === DRY ? NaN : level; RO[k] = own; }
        for (let k = 0; k < GB;) { const t = list[WHO[i0 + k]], m = !SL && t && t.fine ? 460 : 0; let e = k + 1; for (; e < GB; e++) { const u = list[WHO[i0 + e]]; if ((!SL && u && u.fine ? 460 : 0) !== m) break; } land.octaves(O, 0, cs, k, e, form.split, OCT, cell, m ? L1 : lam0); land.finish(O, 0, cs, k, e, cell, grid, m); k = e; } }
      for (let k = 0, i = i0; k < GB; k++, i++) {
        let level = LEV[k], paint = WAT[k], relief = REL[k], s = SND[k] > 0 ? clamp(SND[k] + NS[k] * .9 - .12, 0, 1) * .55 : 0; const base = BS[i], rel0 = level === DRY ? 1e4 : base - level; let h = base;
        if (form) { const z = k * QS; relief = O[k * cs + NUM.relief]; h = RQ[z]; if (near) { if (PK[i]) h = lerp(h, base, PK[i]); if (CAP[i] < 1e8) h = under(h, CAP[i]); } s = Math.max(s, RQ[z + 1]); const lake = RQ[z + 2]; if (lake === lake) level = lake; if (rel0 < 0) s = Math.max(s, reef); }
        if (rel0 < 0 && rel0 > -40 && !near) h = Math.min(h, level + 3);
        if (riv && riv.w[i] > 0) { // flat-bottomed channel cut into the smoothed valley
          const w = riv.w[i], d = riv.d[i], half = w / 2; paint = clamp((Math.max(half, cell * .45) + cell * .5 - d) / cell, 0, 1) * clamp(w / cell * 1.8, .3, 1);
          if (cell < w * .45 && rel0 > 1) { const surf = riv.z[i] === riv.z[i] ? riv.z[i] : base - 1.2, dep = 1.5 + w * this.river, bed = surf - dep * (1 - (d / half) ** 2), t2_ = smooth(half * 1.02, half * 1.02 + w * 1.2 + 60 + Math.min(260, relief), d); if (d < half * 1.25) level = surf; h = d < half ? bed : lerp(Math.min(surf + .5 + (d - half) * .02, Math.max(h, surf + .5)), h, t2_); } }
        H[i] = h; W[i] = level === DRY ? 1000 : h - level; LEV[k] = level; REL[k] = relief; SAND[k] = s; INK[i] = paint; }
      // what grows and what is built on it
      const near1 = cell < 2500; if (near1) { valueRow(P, i0, i1, 9000, 0, 0, 0, PN, -i0); valueRow(P, i0, i1, 41000, 0, 0, 0, PN2, -i0); for (let k = 0; k < GB; k++) PN[k] = PN[k] + .5 * PN2[k]; } else PN.fill(0);
      if (cell < 6000) { this.farm.systems(LA, LO, i0, i1, SYS); if (crops) { let any = false; for (let k = 0; k < GB; k++) if (SYS[k]) { any = true; break; } if (any) { workedRow(this.people, sys, SYS, LA, LO, i0, i1, WRK, WRK2); valueRow(P, i0, i1, 700, 0, 0, 0, NC, -i0); } } }
      b.warmestRow(LA, LO, i0, i1, WRM); woodedRow(this.people, LA, LO, i0, i1, WOOD);
      for (let k = 0, i = i0; k < GB; k++, i++) {
        const urb = URBF[i], level = LEV[k], h = H[i], pn = PN[k], wat = WAT[k], sand = SND[k], z = k * QS, road = way !== null && way.w[i] > 0, FS = cell < 6000 && !wat && SYS[k] ? sys[SYS[k] - 1] : null; let crop = 0, cov = COV[k], dry = DRYC[k];
        if (FS && crops && WRK[k] > 0) { const e = smooth(70 * FS.steep, 12 * FS.steep, REL[k]); if (e > 0) crop = FS.s.share * WRK[k] * e * smooth(-.62, -.10, pn * .8 + NC[k] + (FS.s.share - .6) * 2.2) * (1 - urb) * (FS.dry || sand < .5 ? 1 : .2) * tree; }
        cov *= smooth(8.5, 11.5, WRM[k] - .0062 * Math.max(0, h) + warm); cov *= WOOD[k]; const form_ = form ? RQ[z + 3] : 0;
        let cc = cov * (1 - urb * .8) * (1 - form_); cc = clamp(cc + (near1 ? pn * 1.6 * Math.sqrt(Math.max(cov * (1 - cov), 0)) : 0), 0, 1); cc *= 1 - smooth(.20, .34, crop);
        if (LI) { // read the ground cover off the picture: dark green is canopy, tan is dry
        const X = clamp(MX[i] * LI.s - LI.a * 256, 0, LI.w - 1) | 0, Y = clamp(MY[i] * LI.s - LI.b * 256, 0, LI.h - 1) | 0, q = (Y * LI.w + X) * 4, r = LI.d[q] / 255, g = LI.d[q + 1] / 255, bb = LI.d[q + 2] / 255, L = r * .3 + g * .6 + bb * .1, canopy = smooth(.46, .33, L) * smooth(-.012, .03, g - r) * smooth(-.03, .02, g - bb) * smooth(.03, .09, L);
        cc = clamp(Math.max(canopy, WOODS[k] * .8) * (cov > .004 ? .95 : .15) * (1 - PAVE[k] * 1.5) * (1 - wat * 2), 0, 1); dry = clamp(.45 + (r - g) * 5 + (L - .35) * .8, 0, 1); }
        URB[i] = (LI && map) || live?.wait ? 0 : urb * 255; let paintC = false, pm = 0, R = .13, G = .125, Bc = .12; if (form_ > .05 && !LI) { paintC = true; R = RQ[z + 4]; G = RQ[z + 5]; Bc = RQ[z + 6]; pm = form_ * .92; cc *= 1 - form_; }
        if (painted && pm < .3 && h > level + .5 && (urb > .06 || road)) { // streets, plots and highways are painted straight into the ground colour
          const lat = LA[i], lon = LO[i], was0 = R, was1 = G, was2 = Bc; R = .13; G = .125; Bc = .12;
        const seed = clamp((urb - .1) * 3.2, 0, 1); 
        if (seed > 0) { const q = towns.street(lat, lon), s1 = q.d.s, rnd = (q.h & 255) / 255, built = seed > ((q.h >> 8) & 255) / 255; if (built || seed > .5) { const road = clamp(.5 - q.r / cell, 0, 1) * clamp(s1.street_m / cell, 0, 1), g = s1.green, far = l < SCATTER, lot = far ? hash(q.h, Math.floor(q.fx / s1.lot_m), Math.floor(q.fy * 2 / q.d.by)) : 0, fade = clamp(cell / s1.lot_m - .3, 0, 1), k = far && built ? clamp(g * .9 + pn * .3, 0, 1) : clamp((g - .5 * rnd + (pn * .4)) * 1.6, 0, 1), bare = 1 - g; const yr = lerp(.21 + .07 * bare, .075, k), yg = lerp(.19 + .03 * bare, .112, k), yb = lerp(.165 - .03 * bare, .036, k), walk = clamp(1 - Math.abs(q.r - 1.4) / 1.6, 0, 1) * clamp(2.4 / cell, 0, 1); const rf = far ? s1.fill * .85 * clamp((q.r - 1) / 3, 0, 1) * (built ? 1 : 0) : 0, one = s1.roofs[(lot >>> 8) % s1.roofs.length], all = s1.roof_mean ||= [0, 1, 2].map(m => s1.roofs.reduce((a, c) => a + c[m], 0) / s1.roofs.length), rc0 = all.map((c, m) => lerp(one[m], c, fade)) /* house by house, further out the town's average */, rl = rc0[0] * .3 + rc0[1] * .6 + rc0[2] * .1, rc = rc0.map(c => (c * .55 + rl * .45) * .8) /* from afar a roof comes with its shade, its yard and its dust */, v = lerp(.5 + .85 * (lot & 255) / 255, .92 + .12 * rnd, fade); R = lerp(lerp(lerp(yr, .28, walk), rc[0] * v, rf), .085, road); G = lerp(lerp(lerp(yg, .27, walk), rc[1] * v, rf), .085, road); Bc = lerp(lerp(lerp(yb, .255, walk), rc[2] * v, rf), .088, road); pm = 1; cc *= g * .35 * (q.r > 3 && Math.abs(q.fy - q.d.by / 2) < 5 ? 1.6 : .1); } }
        if (road) { const rail = way.rail[i], e = cell < 5 && !rail ? roadWidth(way.w[i]) : way.w[i], d = way.d[i], c = clamp((e / 2 - d) / cell + .5, 0, 1) * clamp(e / cell, .25, 1); if (c > 0) { const v = rail ? .15 : .075; R = lerp(R, v, pm ? c : 1); G = lerp(G, v * (rail ? .85 : 1), pm ? c : 1); Bc = lerp(Bc, v * (rail ? .72 : 1.05), pm ? c : 1); pm = Math.max(pm, c); cc *= 1 - c; } if (d < e / 2 + 9) { cc = 0; URB[i] = 0; } }
          if (pm > 0) paintC = true; else { R = was0; G = was1; Bc = was2; } }
        const verge = way && !LI && way.wide[i] > 0 ? way.d[i] - (cell < 5 ? roadWidth(way.wide[i]) : way.wide[i]) / 2 : 1e9; if (verge < 9) cc = 0;
        const v = i * 4; VEG[v] = cc; VEG[v + 1] = clamp(dry + pn * .15, 0, 1); VEG[v + 2] = SAND[k]; VEG[v + 3] = LI || verge < 2.4 + cell * .5 ? 0 : crop; STEEP[i] = FS ? FS.s.slope_deg : 6; if (LI) URBF[i] = 0; PMIX[i] = pm; PSET[i] = paintC ? 1 : 0; if (paintC) { PCOL[i * 3] = R; PCOL[i * 3 + 1] = G; PCOL[i * 3 + 2] = Bc; }
        if (!LI) for (let m = 0; m < 3; m++) { const c = form ? RQ[z + 7 + m] : 1; TINT[i * 3 + m] = c === 1 ? 1 : Math.sqrt(c); }
      }
    }
    if (way && !LH) { H0.set(H); const hAt = (x, y) => { const a = clamp(Math.floor(x), 0, GB - 2), b = clamp(Math.floor(y), 0, GB - 2), u = x - a, v = y - b, o = b * GB + a; return (H0[o] * (1 - u) + H0[o + 1] * u) * (1 - v) + (H0[o + GB] * (1 - u) + H0[o + GB + 1] * u) * v; }; // beyond the edge the slope goes on, so neighbours agree
      for (let i = 0; i < GG; i++) { if (!(way.wide[i] > 0) || W[i] < .5) continue; const e = roadWidth(way.wide[i]) / 2 + 1.6, d = way.d[i], g = way.sure[i]; if (d > e + (g ? 165 : 40)) continue; const x = way.at[i * 2], y = way.at[i * 2 + 1]; if (g < 1 && (x < -24 || y < -24 || x > GB + 23 || y > GB + 23)) continue; const t = g < 1 ? lerp(hAt(x, y), way.bed[i], g) : way.bed[i], dh = H0[i] - t, k = smooth(e, e + 3 + Math.min(g ? 158 : 36, Math.abs(dh) * 2.2), d), h = lerp(t, H0[i], k); if (W[i] < 1000 && W[i] + h - H0[i] < .3) continue; if (W[i] < 1000) W[i] += h - H0[i]; H[i] = h; } }
    // positions (relative to the chunk centre) for a 65x65 mesh; .w is height above local water
    let mid = 0; for (let j = 0; j < 9; j++) for (let k = 0; k < 9; k++) mid += H[(j * 16 + 1) * GB + k * 16 + 1] / 81; const c = place(cd, mid); // centre on the ground, so size and distance are right in high country
    for (let j = 0, o = 0; j < 65; j++) for (let k = 0; k < 65; k++, o += 4) { const i = (j * 2 + 1) * GB + k * 2 + 1, nx = P[i * 3], ny = P[i * 3 + 1], nz = P[i * 3 + 2], h = H[i], w = 1 / Math.sqrt(A2 * (nx * nx + ny * ny) + B2 * nz * nz); pos[o] = nx * (A2 * w + h) - c[0]; pos[o + 1] = ny * (A2 * w + h) - c[1]; pos[o + 2] = nz * (B2 * w + h) - c[2]; pos[o + 3] = W[i]; }
    // ---- slopes and colours for the textures
    let steep = -1, g0 = 0, g1 = 0;
    for (let j = 0, o = 0; j < G1; j++) for (let k = 0, i = (j + 1) * GB + 1; k < G1; k++, o += 4, i++) {
      const h = H[i], hw = H[i - 1], he = H[i + 1], hs = H[i - GB], hn = H[i + GB]; if (h < minH) minH = h; if (h > maxH) maxH = h; if (W[i] < minD) minD = W[i];
      const p = i * 3, q = p + GB * 3, r = p - GB * 3, n0 = P[p], n1 = P[p + 1], n2 = P[p + 2], ux = (P[p + 3] - P[p - 3]) * A, uy = (P[p + 4] - P[p - 2]) * A, uz = (P[p + 5] - P[p - 1]) * A, vx = (P[q] - P[r]) * A, vy = (P[q + 1] - P[r + 1]) * A, vz = (P[q + 2] - P[r + 2]) * A;
      const a = he - hw, e = hn - hs, uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz, det = uu * vv - uv * uv, gu = (a * vv - e * uv) / det, gv = (e * uu - a * uv) / det;
      let nx = n0 - ux * gu - vx * gv, ny = n1 - uy * gu - vy * gv, nz = n2 - uz * gu - vz * gv; const il = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= il; ny *= il; nz *= il;
      const s = 1 / (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)); let ox = nx * s, oy = ny * s; if (nz < 0) { const tx = (1 - Math.abs(oy)) * (ox < 0 ? -1 : 1); oy = (1 - Math.abs(ox)) * (oy < 0 ? -1 : 1); ox = tx; }
      const lap = (he + hw + hn + hs - 4 * h) / cell, slope = 1 - (nx * n0 + ny * n1 + nz * n2), V = i * 4, crop = VEG[V + 3], cover = VEG[V];
      t0[o] = ox * 127.5 + 127.5 + .5; t0[o + 1] = oy * 127.5 + 127.5 + .5; t0[o + 2] = clamp(128 + lap * 110, 0, 255); if (crop > 0) { if (STEEP[i] !== steep) { steep = STEEP[i]; const g = 1 - Math.cos(steep * RAD); g0 = g * 1.25; g1 = g * .6; } t0[o + 3] = crop * smooth(g0, g1, slope) * 255; }
      if (!LI) { const t = list[WHO[i]], pm = PMIX[i]; if (t && t.color) { const cx = ((LO[i] + 180) / 7.5 - t.tx) * T + .5, cy = ((90 - LA[i]) / 7.5 - t.ty) * T + .5, X = clamp(cx, 0, 450.99), Y = clamp(cy, 0, 450.99), xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, q0 = (yi * 452 + xi) * 4, C = t.color; for (let m = 0; m < 3; m++) T1S[o + m] = Math.min(255, ((C[q0 + m] * (1 - fx) + C[q0 + 4 + m] * fx) * (1 - fy) + (C[q0 + 1808 + m] * (1 - fx) + C[q0 + 1812 + m] * fx) * fy) * TINT[p + m]); T1S[o + 3] = Math.max(85 + 85 * pm, 85 + 170 * INK[i]); }
        else T1W[o >> 2] = 0;
        if (PSET[i]) for (let m = 0; m < 3; m++) T1S[o + m] = Math.pow(PCOL[p + m], 1 / 2.2) * 255; }
      t2[o] = cover > 0 ? cover * smooth(.42, .24, slope) * 255 : 0; t2[o + 1] = VEG[V + 1] * 255; t2[o + 2] = VEG[V + 2] * 255; t2[o + 3] = URBF[i] * 255;
    }
    if (LI) for (let j = 0, o = 0; j < N1; j++) for (let k = 0; k < N1; k++, o += 4) { // imagery at twice the grid, roads and water inked over it
      const i = ((j >> 1) + 1) * GB + (k >> 1) + 1, a = k & 1, b2 = (j & 1) * GB, X = clamp((MX[i] + MX[i + a] + MX[i + b2] + MX[i + a + b2]) * .25 * LI.s - LI.a * 256 - .5, 0, LI.w - 1.01), Y = clamp((MY[i] + MY[i + a] + MY[i + b2] + MY[i + a + b2]) * .25 * LI.s - LI.b * 256 - .5, 0, LI.h - 1.01), xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, q0 = (yi * LI.w + xi) * 4, q1 = q0 + LI.w * 4, D = LI.d;
      const al = map ? map.ink[o + 3] / 255 : 0; for (let m = 0; m < 3; m++) { const v = (D[q0 + m] * (1 - fx) + D[q0 + 4 + m] * fx) * (1 - fy) + (D[q1 + m] * (1 - fx) + D[q1 + 4 + m] * fx) * fy; t1[o + m] = al ? v * (1 - al) + map.ink[o + m] * al : v; }
      const g = map ? map.mask[o + 1] : 0, oc = map && map.mask[o + 2] > 127; t1[o + 3] = map && !oc && g > 20 ? 85 + g * 2 / 3 : map && map.mask[o] > 127 ? 170 : 85; }
    else { const D = new Uint32Array(t1.buffer), E = 0xff00ff; // twice as fine: every other texel is the mean of its 2 or 4 neighbours, four bytes at a time
      for (let j = 0; j < G1; j++) { const a = j * G1, o = j * 2 * N1; for (let k = 0; k < 128; k++) { const p = T1W[a + k], q = T1W[a + k + 1]; D[o + k * 2] = p; D[o + k * 2 + 1] = (p & q) + (((p ^ q) & 0xfefefefe) >>> 1); } D[o + 256] = T1W[a + 128]; if (j === 128) break; const n = o + N1, a1 = a + G1;
        for (let k = 0; k < 128; k++) { const p = T1W[a + k], q = T1W[a + k + 1], r = T1W[a1 + k], s = T1W[a1 + k + 1]; D[n + k * 2] = (p & r) + (((p ^ r) & 0xfefefefe) >>> 1); D[n + k * 2 + 1] = (((p & E) + (q & E) + (r & E) + (s & E)) >>> 2 & E) | (((p >>> 8 & E) + (q >>> 8 & E) + (r >>> 8 & E) + (s >>> 8 & E)) >>> 2 & E) << 8; } { const p = T1W[a + 128], r = T1W[a1 + 128]; D[n + 256] = (p & r) + (((p ^ r) & 0xfefefefe) >>> 1); } } }
    let rad = 0; for (let i = 0; i < pos.length; i += 4) rad = Math.max(rad, pos[i] ** 2 + pos[i + 1] ** 2 + pos[i + 2] ** 2);
    let bare = null; if (cell < 6) { bare = new Uint8Array(G1 * G1); for (let j = 0, o = 0; j < G1; j++) for (let k = 0; k < G1; k++, o++) { const a = t1[(j * 2 * N1 + k * 2) * 4 + 3]; bare[o] = a > 110 ? 1 : t0[o * 4 + 3] > 107 ? 2 : 0; } } // 1 road, pavement or water: nothing grows here; 2 a field: only its crop does
    const out = { kit: this.kits.at(Math.asin(cd[2]) * DEG, Math.atan2(cd[1], cd[0]) * DEG).key, texel: LI ? 40075016 * Math.cos(Math.asin(cd[2])) / LI.s : 0, bare, pos, t0, t1, t2, center: c, radius: Math.sqrt(rad), minH, maxH, minD };
    if (l === SCATTER) out.scatter = this.scatter(f, l, x, y, c, pos, t0, t2, LA, LO, cell, this.biomes[(list[WHO[GB * 65 + 65]] ? sampleKG(list[WHO[GB * 65 + 65]], LA[GB * 65 + 65], LO[GB * 65 + 65]) : b.kg[b.idx(LA[GB * 65 + 65], LO[GB * 65 + 65])]) - 1].id, URB, bare, !!LI, cd, seen.keys()); if (out.scatter?.town) { out.build = out.scatter.town.build; out.props = out.scatter.town.props; delete out.scatter.town; }

    if (l === SCATTER && LV?.length && LV[0]) this.footprints(LV, c, cd, pos, out);
    if (l > SCATTER && !(live?.wait && !LV)) out.street = this.streets(LV?.length && LV[0] ? LV : null, seen.keys(), f, l, x, y, c, cd, pos, URB, LI);
    return out;
  }
  /** climate zones blend over one cell. Points i0..i1 of the grid, all on tile t (or null): share of trees, sand and dry ground, and the water level -> COV, SND, DRYC, LEV from k0 on */
  climate(t, i0, i1, k0) {
    const kg = t ? t.kg : this.base.kg, lv = t ? t.level : this.base.level, w = t ? TH : BW, h = t ? TH : BH, C = this.cover, N = this.sandy, D = this.arid; let ca = -1, cb = -1, a = 0, b = 0, c = 0, d = 0;
    for (let i = i0, k = k0; i < i1; i++, k++) { const lon = LO[i], lat = LA[i], hx = t ? t.hx(lon) : (lon + 180) * 10 - .5, hy = t ? t.hy(lat) : (90 - lat) * 10 - .5, gx = clamp(hx, 0, w - 1.001), gy = clamp(hy, 0, h - 1.001), x = gx | 0, y = gy | 0, fx = gx - x, fy = gy - y, ex = 1 - fx, ey = 1 - fy;
      if (x !== ca || y !== cb) { ca = x; cb = y; const o = y * w + x; a = kg[o]; b = kg[o + 1]; c = kg[o + w]; d = kg[o + w + 1]; } const p = ex * ey, q = fx * ey, r = ex * fy, s = fx * fy;
      COV[k] = p * C[a] + q * C[b] + r * C[c] + s * C[d]; SND[k] = p * N[a] + q * N[b] + r * N[c] + s * N[d]; DRYC[k] = p * D[a] + q * D[b] + r * D[c] + s * D[d]; LEV[k] = lv[t ? (clamp(hy + .5, 0, TH - 1) | 0) * TH + (clamp(hx + .5, 0, TH - 1) | 0) : this.base.idx(lat, lon)]; }
  }
  /** map tile units -> texels of this chunk's 257 px painting, good to a fraction of a texel at these sizes */
  affine(f, u0, v0, S, t) { const F = FACES[f], Q = 4 / Math.PI, g = (X, Y) => { const lon = (t.x + X / 4096) / t.n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (t.y + Y / 4096) / t.n))) * DEG, n = normal(lat, lon), m = dot(n, F[0]); return [(Math.atan(dot(n, F[1]) / m) * Q - u0) / S * 256 + .5, (Math.atan(dot(n, F[2]) / m) * Q - v0) / S * 256 + .5]; };
    const mid = faceDir(f, u0 + S / 2, v0 + S / 2), X0 = clamp(((Math.atan2(mid[1], mid[0]) * DEG + 180) / 360 * t.n - t.x) * 4096, -8192, 12288), Y0 = clamp(((.5 - Math.log((1 + mid[2]) / (1 - mid[2])) / (4 * Math.PI)) * t.n - t.y) * 4096, -8192, 12288), d = 4096 * t.n / (1 << 30) + 64, o = g(X0, Y0), a = g(X0 + d, Y0), b = g(X0, Y0 + d), m = [(a[0] - o[0]) / d, (a[1] - o[1]) / d, (b[0] - o[0]) / d, (b[1] - o[1]) / d]; return [...m, o[0] - m[0] * X0 - m[2] * Y0, o[1] - m[1] * X0 - m[3] * Y0]; }
  /** real buildings of a level-14 chunk, faced to the nearest street */
  footprints(T, c, cd, pos, out) {
    const F = frame(cd, c, pos), kit = this.kits.at(F.lat, F.lon), [toEN] = tilePlane(T, F), R = tileRoads(T, toEN, F.size / 2, 60, 1), props = new Props(), front = nearest(R);
    const own = (t, X, Y) => { const q = toEN(t, X, Y); return F.own(q[0], q[1]); }; out.build = buildings(T, own, toEN, F.at, [F.e, F.n, F.up], kit, props, front, F.lat < 0); out.props = props.done();
  }
  /** surfaces and furniture of the streets on a chunk deeper than level 14 */
  streets(T, packs, f, l, x, y, c, cd, pos, URB, picture) {
    const F = frame(cd, c, pos), kit = this.kits.at(F.lat, F.lon), half = F.size * .72, pad = 45, R = [], G = new Grid(half + 32, l > 15 ? 1 : 1.5); let toTile = null;
    if (T) { const [toEN, back] = tilePlane(T, F); toTile = back; tileRoads(T, toEN, half, pad, kit.road.wide, R); if (!R.length) return null; const lim = half + 30; outlines(T, (t, o, h, p, X, Y) => { const q = toEN(t, X, Y); if (Math.abs(q[0]) > lim + 30 || Math.abs(q[1]) > lim + 30) return; const r = [o]; G.fill(r.map(v => { const a = []; for (let i = 0; i < v.length; i += 2) a.push(toEN(t, v[i], v[i + 1])); return a; }), 1); });
      for (const t of T) for (const w of t.L.water?.f || []) if (w.type === 3) { const r = w.rings.map(v => { const a = []; for (let i = 0; i < v.length; i += 2) a.push(toEN(t, v[i], v[i + 1])); return a; }); if (r[0].length < 4000) G.fill(r, 4); } }
    else { if (picture) return null; let urb = 0; for (let i = 0; i < URB.length; i += 41) urb = Math.max(urb, URB[i]); const S2 = 1 << l, urban = (la, lo) => { const q = dirFaceOn(f, normal(la, lo)); if (!q) return 0; const gx = clamp(((q[0] + 1) / 2 * S2 - x) * 128, 0, 128), gy = clamp(((q[1] + 1) / 2 * S2 - y) * 128, 0, 128); return URB[((gy | 0) + 1) * GB + (gx | 0) + 1] / 255; };
      for (const t of packs) if (t) mapRoads(t, F, f, half, pad, R); const main = R.slice(); if (urb > 26) { const b = [1e9, 1e9, -1e9, -1e9], w = half + 40; for (const [e, n] of [[-w, -w], [w, -w], [-w, w], [w, w]]) { const g = F.toLL(e, n); b[0] = Math.min(b[0], g.lon); b[1] = Math.min(b[1], g.lat); b[2] = Math.max(b[2], g.lon); b[3] = Math.max(b[3], g.lat); } if (b[2] - b[0] < 90) { townRoads(this.towns, F, half, pad, urban, R); this.houses(F, b, urban, h => { if (near(main, h.R[0], 16)) return; G.fill([h.R], 1); }); } }
      if (!R.length) return null; if (main.length) { const cut = R.filter(r => r.plan); for (const r of cut) r.P.forEach(p => { if (near(main, p, 14)) p[3] = 0; }); for (let i = R.length - 1; i >= 0; i--) if (R[i].plan) { const runs = []; let q = null; for (const p of R[i].P) { if (p[3]) (q ||= (runs.push([]), runs[runs.length - 1])).push(p); else q = null; } R.splice(i, 1, ...runs.filter(P => P.length > 1).map(P => ({ ...R[i], P }))); } } }
    for (const r of R) if (r.rank >= -1) for (let i = 1; i < r.P.length; i++) G.band(r.P[i - 1], r.P[i], r.hw - .1, 2);
    const names = this.towns.places, local = (this.lived?.list || []).filter(p => p.name && p.size > 1 && p.kind !== 2), towards = (dx, dy, h) => { const cl = Math.cos(F.lat * RAD); let best = null, m = 1e9; for (const p of names) { const a = (p[2] - F.lon) * 111.3 * cl, b = (p[1] - F.lat) * 111.3, d = Math.hypot(a, b); if (d < 3 || d > 400 || (a * dx + b * dy) / d < .6) continue; const s = d / Math.pow(p[3], .3) * (1 + (h & 7) * .02); if (s < m) { m = s; best = [p[0], d]; } } if (h % 5 < 3) for (const p of local) { /* most signs name the next village, the others a city */ const a = (p.lon - F.lon) * 111.3 * cl, b = (p.lat - F.lat) * 111.3, d = Math.hypot(a, b); if (d < 1.2 || d > 9 || (a * dx + b * dy) / d < .75) continue; const s = d / (1 + p.size) * .02; if (s < m) { m = s; best = [p.name, d]; } } return best ? best[0].replace(/[|]/g, ' ') + '~' + Math.round(best[1]) : ''; };
    return street({ F, roads: R, kit, grid: G, coarse: l > 15 ? 0 : 1, toTile, towards });
  }
  /** invented houses inside a lat/lon box, on the same street plan the ground painter uses: put({R outline, floors, sd, front, core}) in the chunk's plane */
  houses(F, box, urban, put) {
    const T = this.towns, near = T.near(F.lat, F.lon); T.lots(box, (la, lo, th, w, dp, h, bh, d, row) => { const R = k => (hash(h, k) & 0xffff) / 65536, s = d.s, H = s.kit.house, seed = clamp((urban(la, lo) - .1) * 3.2, 0, 1); if (seed <= ((bh >> 8) & 255) / 255 || ((bh >> 16) & 31) === 0 || R(1) > .72 + .28 * s.fill || T.street(la, lo).r < 1) return;
      const core = T.core(near, la, lo), st = H.storeys, tower = core > .3 && R(4) < (core - .2) * s.towers; let fl = lerp(st[0], st[1], clamp(core * 1.6 + (R(2) - .5) * .8, 0, 1)); if (tower) fl = lerp(st[1], s.high, core * (.35 + .65 * R(5))) * (R(8) < .12 ? 1.7 : 1); fl = Math.max(1, Math.round(fl)); const fill = lerp(s.fill, .95, core), W = Math.min(w * (.55 + .45 * R(6)) * lerp(.95, 1, core) * Math.sqrt(fill) * 1.05, w * .98) / 2, D = Math.min(dp * fill, tower ? 38 : 17 + 14 * core) / 2;
      const p = F.fromLL(la, lo), c = Math.cos(th), sn = Math.sin(th), f = row ? 1 : -1, back = Math.max(0, dp / 2 - D - Math.max(.4, (1 - fill) * 7)), X = (a, b) => [p[0] + a * c - (b + f * back) * sn, p[1] + a * sn + (b + f * back) * c]; let O = [X(-W, -D), X(W, -D), X(W, D), X(-W, D)]; if (!tower && fl < 4 && W > 4.2 && D > 4.2 && R(9) < .45) { const a = W * (.1 + .3 * R(10)), b = f * D * (.1 + .3 * R(11)); O = f > 0 ? [X(-W, -D), X(W, -D), X(W, D), X(a, D), X(a, b), X(-W, b)] : [X(-W, -D), X(a, -D), X(a, b), X(W, b), X(W, D), X(-W, D)]; if (f < 0) O = [X(-W, b), X(a, b), X(a, -D), X(W, -D), X(W, D), X(-W, D)]; }
      put({ R: O, floors: fl, sd: h, core, tower, front: { x: -sn * f, y: c * f, d: dp / 2 - back - D + 2, rank: core > .25 ? 2 : 1 } }); }); // the plan's rows sit back to back, so the front is away from the block centre
  }
  /** What stands on a level-14 chunk (~610 m): trees and boulders by species, houses on the street grid. Same seed, same forest. */
  scatter(f, l, x, y, c, pos, t0, t2, LA, LO, cell, biome, URB, bare, live, cd, packs) {

    const W0 = o => bare && bare[o] === 1, plants = this.tree.spheres.biosphere.plants;
    const mid = GB * 65 + 65, lat = LA[mid], lon = LO[mid], size = cell * 128, out = {}, tmp = {}, E = [0, 0, 0, 0], q0 = (32 * 65 + 32) * 4, top = toGeo([c[0] + pos[q0], c[1] + pos[q0 + 1], c[2] + pos[q0 + 2]]).h; if (this.biomes[this.tree.climate_index.biome.indexOf(biome)].cover > .1 && this.base.warmest(lat, lon, top) + this.epoch.temperature_c < 9.5) biome = 'tundra';
    const at = (gx, gy) => { const a = Math.min(63, gx / 2 | 0), b = Math.min(63, gy / 2 | 0), u = gx / 2 - a, v = gy / 2 - b, o = (b * 65 + a) * 4; for (let k = 0; k < 4; k++) E[k] = (pos[o + k] * (1 - u) + pos[o + 4 + k] * u) * (1 - v) + (pos[o + 260 + k] * (1 - u) + pos[o + 264 + k] * u) * v; return E; };
    const put = (id, p, s, yaw, r1, r2, r3 = 0) => (tmp[id] || (tmp[id] = [])).push([p[0], p[1], p[2], s, yaw, r1, r2, r3]);
    const V = {}, veg = (gx, gy) => { const o = ((gy | 0) * G1 + (gx | 0)) * 4; V.tree = t2[o] / 255; V.dry = t2[o + 1] / 255; V.sand = t2[o + 2] / 255; V.crop = t0[o + 3] / 255; V.urb = URB[((gy | 0) + 1) * GB + (gx | 0) + 1] / 255; return V; }, grown = this.flora.scatter({ f, x, y, l, size, lat, lon, biome, live, farm: false, coldest: this.coldest(lat, lon, top), at, veg, org: c });
    const m = Math.round(size / 13), sm = 128 / m; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { // boulders below cliffs and on bare ground
      const h = hash(f, x * m + i, y * m + j, 9), R = k => ((hash(h, k) & 0xffff) / 65536), gx = (i + R(1)) * sm, gy = (j + R(2)) * sm, o = ((gy | 0) * G1 + (gx | 0)) * 4, bare = (t2[o + 1] / 255) * (1 - t2[o] / 255) * (1 - t2[o + 2] / 340) * (1 - t2[o + 3] / 255) * (1 - t0[o + 3] / 255), cav = Math.abs(t0[o + 2] - 128) / 128;
      if (t2[o + 3] > 30 || R(3) > bare * .05 + cav * .35) continue; /* none in towns */ const p = at(gx, gy); if (p[3] < -1.5) continue; put('boulder', p, .35 + Math.pow(R(4), 5) * 4.2, R(5) * 6.283, R(6), R(7)); }    let town = null; const F = frame(cd, c, pos), kit = this.kits.at(F.lat, F.lon), props = new Props(), B = new Builder([F.e, F.n, F.up], F.at, kit, props), main = []; B.south = lat < 0; B.bays = kit.bays; for (const t of packs) if (t) mapRoads(t, F, f, F.size * .72, 60, main);
    const farmhouse = (p, yaw, w, d, h, sd) => { const e = p[0] * F.e[0] + p[1] * F.e[1], n = p[0] * F.n[0] + p[1] * F.n[1] + p[2] * F.n[2], cs = Math.cos(yaw), sn = Math.sin(yaw), X = (a, b) => [e + a * cs - b * sn, n + a * sn + b * cs]; if (near(main, [e, n], 14)) return; B.add({ R: [X(-w, -d), X(w, -d), X(w, d), X(-w, d)], floors: Math.max(1, Math.round(h * .8 / 3)), sd, front: { x: -cs, y: -sn, d: 20, rank: 0 } }); }; // same builder as in town
    let farmed = 0; for (let i = 3; i < t0.length; i += 4 * 37) farmed = Math.max(farmed, t0[i]);
    if (farmed > 50) { const cl = Math.cos(lat * RAD), so = Math.sin(lon * RAD), co = Math.cos(lon * RAD), sl = Math.sin(lat * RAD), ix = (i, j) => (j + 1) * GB + i + 1, off = (i, j, e, m) => { const p = at(i, j).slice(); p[0] += -so * e - sl * co * m; p[1] += co * e - sl * so * m; p[2] += cl * m; return p; }; // trees and houses of the farm plan (farm.js)
      this.farm.grow(128, cell, (i, j) => LA[ix(i, j)], (i, j) => LO[ix(i, j)], (i, j) => { const o = j * G1 + i; return URB[ix(i, j)] > 20 || W0(o) ? 0 : t0[o * 4 + 3] / 255; },
        (id, i, j, e, m, k, crown) => { const p = off(i, j, e, m), H = plants[id].height_m; if (p[3] < .4) return; put(id, p, crown ? clamp(crown / (2 * (plants[id].crown?.[1] || .3)), H[0] * .35, H[1]) * (.9 + .2 * k) : lerp(H[0], H[1], k), hash(i, j, x, y) % 628 / 100, k, (i * 7 + j * 13) % 10 / 10); },
        (i, j, e, m, [w, d, h], yaw, r1, r2) => { const p = off(i, j, e, m); if (p[3] < 1) return; farmhouse(p, yaw, w * (.85 + .3 * r2) / 2, d * (.85 + .3 * r1) / 2, h, hash(i, j, x * 7 + 1, y)); }); }
    let urb = 0;  for (let i = 0; i < URB.length; i += 41) urb = Math.max(urb, URB[i]);
    if (urb > 26) { const box = [1e9, 1e9, -1e9, -1e9], S2 = 1 << l; for (let i = 0; i < LA.length; i += 26) { box[0] = Math.min(box[0], LO[i]); box[1] = Math.min(box[1], LA[i]); box[2] = Math.max(box[2], LO[i]); box[3] = Math.max(box[3], LA[i]); }
      const grid = (la, lo) => { const q = dirFaceOn(f, normal(la, lo)); return q && [((q[0] + 1) / 2 * S2 - x) * 128, ((q[1] + 1) / 2 * S2 - y) * 128]; };
      if (box[2] - box[0] < 90) this.houses(F, box, (la, lo) => { const g = grid(la, lo); return !g || g[0] < 0 || g[1] < 0 || g[0] >= 128 || g[1] >= 128 ? 0 : URB[((g[1] | 0) + 1) * GB + (g[0] | 0) + 1] / 255; }, h => { const q = h.R[0], P = F.at(q[0], q[1]); if (P[3] < 1 || near(main, q, 16)) return; B.add(h); }); }
    town = { build: B.done(), props: props.done() };
    if (main.length) { const dir = [F.e, F.n], on = (x, y, z) => near(main, [x * dir[0][0] + y * dir[0][1] + z * dir[0][2], x * dir[1][0] + y * dir[1][1] + z * dir[1][2]], 2.2); for (const k in tmp) tmp[k] = tmp[k].filter(p => !on(p[0], p[1], p[2])); for (const k in grown.list) { const a = grown.list[k], o = []; for (let i = 0; i < a.length; i += 8) if (!on(a[i], a[i + 1], a[i + 2])) for (let j = 0; j < 8; j++) o.push(a[i + j]); grown.list[k] = o; } }
    for (const k in tmp) { const a = tmp[k]; for (let i = a.length - 1; i > 0; i--) { const j = hash(i, 31) % (i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } const F = new Float32Array(a.length * 8); a.forEach((r, i) => F.set(r, i * 8)); out[k] = F; } // shuffled, so any prefix is an even thinning
    for (const k in grown.list) if (!out[k]) out[k] = new Float32Array(grown.list[k]); else { const A = out[k], B2 = grown.list[k], F = new Float32Array(A.length + B2.length); F.set(A); F.set(B2, A.length); out[k] = F; }
    return { list: out, biome, town, community: grown.community, province: grown.province };
  }
  /** Distance to the nearest river or road centre line, rasterised segment by segment over the chunk grid: d, w (width) and for rivers z (height of the water). */
  carve(f, u0, v0, st, cell, tiles, roads) {
    const { d, w, z, rail, at, bed, sure, wide } = CARVE[roads], mid = faceDir(f, u0 + st * 64, v0 + st * 64), todo = []; let hit = false, most = 0;
    for (const t of tiles) for (const r of roads ? ways(t, mid, cell * 130 + 200) : t.rivers) {
      if (r.w < cell * (roads ? .2 : .09)) continue; const reach = roads ? r.w / 2 + 8 + cell + 180 : Math.max(r.w * 1.8 + 80, cell * 1.5) + 420; if (r.n && Math.hypot(r.n[0] - mid[0], r.n[1] - mid[1], r.n[2] - mid[2]) * A > r.r * 1.01 + reach + cell * 130) continue; todo.push(t, r, reach); most = Math.max(most, r.w); }
    const matters = roads ? 188 + cell : Math.max(1.21 * most + 325, cell * 3); // farther than this from its bank no river or road here changes anything
    const bends = j => { WARPED[j] = 1; const i0 = j * GB; valueRow(P, i0, i0 + GB, A / 2600, 0, 0, 0, NS, -i0); valueRow(P, i0, i0 + GB, A / 600, 0, 0, 0, NC, -i0); valueRow(P, i0, i0 + GB, A / 2600, 9, 0, 0, PN, -i0); valueRow(P, i0, i0 + GB, A / 600, 0, 9, 0, PN2, -i0); for (let k = 0, o = i0 * 2; k < GB; k++, o += 2) { WARP[o] = (NS[k] * 330 + NC[k] * 70) / cell; WARP[o + 1] = (PN[k] * 330 + PN2[k] * 70) / cell; } }; // how far a line sways, made for the rows that need it
    for (let n = 0; n < todo.length; n += 3) { const t = todo[n], r = todo[n + 1], R = todo[n + 2] / cell; let a = null, b = null, m = null;
      const seg = (p, q) => { // p, q: [x, y, width, water height, sway]
        const px = p[0], py = p[1], x = q[0], y = q[1], x0 = Math.max(0, Math.ceil(Math.min(x, px) - R)), x1 = Math.min(GB - 1, Math.floor(Math.max(x, px) + R)), y0 = Math.max(0, Math.ceil(Math.min(y, py) - R)), y1 = Math.min(GB - 1, Math.floor(Math.max(y, py) + R)); if (x0 > x1 || y0 > y1) return;
        if (!hit) { hit = true; d.fill(1e9); w.fill(0); WARPED.fill(0); if (roads) { rail.fill(0); at.fill(0); bed.fill(0); sure.fill(0); } else z.fill(0); }
        const ex = x - px, ey = y - py, il = 1 / (ex * ex + ey * ey || 1e-9), p2 = p[2], w2 = q[2] - p2, p3 = p[3], w3 = q[3] - p3, p4 = p[4], w4 = q[4] - p4, p5 = p[5], w5 = q[5] - p5, sways = p4 > 0 || q[4] > 0, c2 = cell * cell, isRail = r.rail ? 1 : 0;
        const wideM = ((matters + Math.max(p2, q[2]) / 2) / cell + (sways ? 420 / cell * 1.1 * Math.max(p4, q[4]) * 1.5 : 0)) * Math.sqrt(ex * ex + ey * ey), slant = Math.abs(ey) > 1e-6;
        for (let j = y0; j <= y1; j++) { const Y0 = j - py; let a = x0, b = x1; if (slant) { const c = px + Y0 * ex / ey, e = wideM / Math.abs(ey); if (c - e > a) a = Math.ceil(c - e); if (c + e < b) b = Math.floor(c + e); } if (a > b) continue; if (sways && !WARPED[j]) bends(j); // only the stretch near the line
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
/** point i of a river line; where corners turn left, right, left like the stairs of a map grid, the line between the stairs */
export function unstep(p, i) {
  const x = p[i], y = p[i + 1], turn = k => { if (k < 2 || k + 3 >= p.length) return 0; const a = p[k] - p[k - 2], b = p[k + 1] - p[k - 1], c = p[k + 2] - p[k], d = p[k + 3] - p[k + 1], l = Math.hypot(a, b) * Math.hypot(c, d); return l ? (a * d - b * c) / l : 0; }, t = turn(i);
  if (Math.abs(t) < .5 || Math.max(-t * turn(i - 2), -t * turn(i + 2)) < .25) return [x, y]; return [x * .5 + (p[i - 2] + p[i + 2]) * .25, y * .5 + (p[i - 1] + p[i + 3]) * .25];
}
export const sway = (w, town) => Math.min(1, .25 * w / 566) * (1 - clamp((town - .05) / .2, 0, 1));
export const SCATTER = 14;
const sampleKG = (t, lat, lon) => t.kg[(clamp(t.hy(lat) + .5, 0, TH - 1) | 0) * TH + (clamp(t.hx(lon) + .5, 0, TH - 1) | 0)];
function dirFaceOn(f, n) { const q = dirFace(n); if (q[0] === f) return [q[1], q[2]]; return null; }
/** vector tile units <-> metres in a chunk's plane, good to centimetres over a kilometre */
function tilePlane(T, F) { const t0 = T[0], mpu = t0.mpu(F.lat), s = Math.sin(F.lat * RAD), GX = (F.lon + 180) / 360 * t0.n * 4096, GY = (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * t0.n * 4096; return [(t, X, Y) => [(t.x * 4096 + X - GX) * mpu, (GY - t.y * 4096 - Y) * mpu], (t, e, n) => [e / mpu + GX - t.x * 4096, GY - n / mpu - t.y * 4096]]; }
/** is a point within d metres of the edge of any of these roads */
function near(roads, p, d) { for (const r of roads) for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], x = b[0] - a[0], y = b[1] - a[1], t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); if (Math.hypot(a[0] + x * t - p[0], a[1] + y * t - p[1]) < r.hw + d) return true; } return false; }
/** nearest street to a point: {x, y unit vector towards it, d to its kerb, rank}; segments are kept in 64 m cells */
function nearest(roads) { const C = 64, m = new Map(); for (const r of roads) if (r.rank >= 0) for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 50)); const done = new Set(); for (let k = 0; k <= n; k++) { const x = Math.floor((a[0] + (b[0] - a[0]) * k / n) / C), y = Math.floor((a[1] + (b[1] - a[1]) * k / n) / C); for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const key = (x + u) * 8192 + y + v; if (done.has(key)) continue; done.add(key); let l = m.get(key); if (!l) m.set(key, l = []); l.push([a, b, r]); } } }
  return (e, n) => { let best = 60, o = null; for (const [a, b, r] of m.get(Math.floor(e / C) * 8192 + Math.floor(n / C)) || []) { const x = b[0] - a[0], y = b[1] - a[1], t = clamp(((e - a[0]) * x + (n - a[1]) * y) / (x * x + y * y || 1), 0, 1), u = a[0] + x * t - e, v = a[1] + y * t - n, l = Math.hypot(u, v), d = l - r.hw; if (d < best && l > .1) { best = d; o = { x: u / l, y: v / l, d, rank: r.rank }; } } return o; }; }
