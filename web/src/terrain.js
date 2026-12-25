// The terrain function: real map + data tree -> any point on Earth at any detail.
// Pure and deterministic. Used by the chunk workers, by earth.query() and by the tests.
import { A, RAD, DEG, clamp, smooth, lerp, faceDir, dirFace, place, dot, normal, hash, toGeo } from './math.js';
import { value as noise } from './noise.js';
import { BW, TH, T, TB, DRY, bilin, cubic } from './raster.js';
import { Settlement } from './settle.js'; import { Flora } from './flora.js';
import { FACES } from './math.js'; import { Farm, worked, wooded } from './farm.js'; import { Kits } from './kit.js'; import { Builder, Props } from './house.js'; import { buildings, outlines } from './mapdata.js';
import { finder } from './towns.js'; import { ways, bent } from './routes.js'; import { street, frame, tileRoads, townRoads, mapRoads, roadWidth, Grid } from './street.js';

import { Landforms, under, P as NUM, L0, L1, OCT, LAM } from './landform.js';
const G1 = 129, GB = 131, N1 = 257; // samples per chunk edge; with border

export class Terrain {
  constructor(tree, base, places, countries = null) {
    this.kits = new Kits(tree.spheres.anthroposphere, countries); this.towns = new Settlement(tree, places, this.kits); this.farm = base ? new Farm(tree, base) : null; this.flora = new Flora(tree); this.tree = tree; this.base = base; const lf = tree.spheres.geosphere.landforms, bio = tree.spheres.biosphere.biomes;
    this.lf = lf; this.land = new Landforms(tree, base);
    this.biomes = tree.climate_index.biome.map(id => { const b = bio[id], g = b.ground; return { id, cover: b.trees.cover, farm: b.farm, sand: g.sand || 0, dry: (g.dry_grass || 0) + (g.soil || 0) * .8 + (g.gravel || 0) * .6 + (g.sand || 0), ice: id === 'ice_cap' ? 1 : 0, gravel: g.gravel || 0 }; });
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
    const S = [0, k.gx, k.gy, k.gz, 1, 0, 0], px = n[0] * A, py = n[1] * A, pz = n[2] * A, rel = this.above(base, level); L.all = L.F.map((_, i) => i); L.octaves(S, o, 0, px, py, pz, n, 0, OCT, cell, map ? L1 : L0, this.damp(rel)); const q = L.finish(S, o, 0, px, py, pz, n, lat, lon, base, dry ? null : level, cell, false, 1, map); q.h = under(lerp(q.h, base, peak), cap); if (q.lake !== null) level = q.lake;
    return { ...r, height: !dry && rel < 0 && rel > -40 ? Math.min(q.h, level + 3) : q.h, level: level === DRY || (q.lake !== null && q.h > level) ? null : level };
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
  forms(f, u0, v0, st, cell, tileAt, useTiles, near, live, BS) {
    const L = this.land, step = cell < 320 ? 4 : cell < 700 ? 2 : 1, ns = 128 / step + 5, sz = L.size, O = new Float64Array(ns * ns * sz), S = new Float64Array(ns * ns * 7), b = this.base; let split = 0; if (!live) while (split < OCT && LAM[split] >= 10 * step * cell && step > 1) split++;
    const used = new Uint8Array(L.F.length); let ltx = -1, lty = -1, t = null; const T1 = [0, 0, 0, 0, 0, 0, 0];
    for (let j = 0, i = 0; j < ns; j++) for (let k = 0; k < ns; k++, i++) {
      const n = faceDir(f, u0 + (k - 2) * step * st, v0 + (j - 2) * step * st), lat = Math.asin(clamp(n[2], -1, 1)) * DEG, lon = Math.atan2(n[1], n[0]) * DEG; if (useTiles) { const tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); if (tx !== ltx || ty !== lty) { ltx = tx; lty = ty; t = tileAt(tx, ty); } }
      const s = this.sampleAt(lat, lon, t), level = s.level === DRY ? null : s.level === 0 ? this.epoch.sea_level_m : s.level, K = this.place(O, i * sz, lat, lon, n, t || b, near, this.biomes[s.code - 1], level); for (let q = 0; q < used.length; q++) if (O[i * sz + NUM.W + q] > .02) used[q] = 1;
      T1[0] = T1[5] = T1[6] = 0; T1[1] = K.gx; T1[2] = K.gy; T1[3] = K.gz; T1[4] = 1; if (split) L.octaves(T1, O, i * sz, n[0] * A, n[1] * A, n[2] * A, n, 0, split, cell, t && t.fine ? L1 : L0, this.damp(this.above(K.h, level)), step * cell); S.set(T1, i * 7);
    }
    const cols = [...Array(NUM.W).keys()]; L.all = []; used.forEach((v, i) => { if (v) { cols.push(NUM.W + i); L.all.push(i); } }); const row = new Float64Array(sz), R = new Float64Array(ns * sz), Q = new Float64Array(ns * 7), cr = t => [t * (-.5 + t * (1 - .5 * t)), 1 + t * t * (1.5 * t - 2.5), t * (.5 + t * (2 - 1.5 * t)), t * t * (.5 * t - .5)], W4 = [...Array(step)].map((_, i) => cr(i / step)), nc = cols.length;
    return { split, row,
      seek(j) { const v = j - 1 + 2 * step, a = Math.floor(v / step), e = v / step - a, w = W4[v % step], a1 = Math.min(a + 1, ns - 1); for (let k = 0; k < ns; k++) { for (let c = 0; c < nc; c++) { const m = cols[c]; R[k * sz + m] = O[(a * ns + k) * sz + m] * (1 - e) + O[(a1 * ns + k) * sz + m] * e; } const o = k * 7; for (let m = 1; m < 6; m++) Q[o + m] = S[(a * ns + k) * 7 + m] * (1 - e) + S[(a1 * ns + k) * 7 + m] * e; for (let m = 0; m < 7; m += 6) { let z = 0; for (let r = 0; r < 4; r++) if (w[r]) z += w[r] * S[((a - 1 + r) * ns + k) * 7 + m]; Q[o + m] = z; } } },
      at(kk, out) { const v = kk - 1 + 2 * step, a = Math.floor(v / step), e = v / step - a, w = W4[v % step], a1 = Math.min(a + 1, ns - 1), p = a * sz, q = a1 * sz; for (let c = 0; c < nc; c++) { const m = cols[c]; row[m] = R[p + m] * (1 - e) + R[q + m] * e; } for (let m = 1; m < 6; m++) out[m] = Q[a * 7 + m] * (1 - e) + Q[a1 * 7 + m] * e; for (let m = 0; m < 7; m += 6) { let z = 0; for (let r = 0; r < 4; r++) if (w[r]) z += w[r] * Q[(a - 1 + r) * 7 + m]; out[m] = z; } } };
  }
  /** Build one quadtree chunk. tileAt(tx, ty) returns a decoded Tile or null; lived: the settlements around it (towns.js), else the coarse town map is used */
  chunk(f, l, x, y, tileAt, live = null, lived = null) {
    const S = 2 / (1 << l), u0 = -1 + x * S, v0 = -1 + y * S, st = S / 128, cell = A * Math.PI / 2 / (1 << l) / 128, useTiles = l >= 4, tree = this.epoch.people;
    const H = new Float32Array(GB * GB), W = new Float32Array(GB * GB), pos = new Float32Array(65 * 65 * 4), t0 = new Uint8Array(G1 * G1 * 4), t1 = new Uint8Array(N1 * N1 * 4), t1s = live?.image ? null : new Uint8Array(G1 * G1 * 4), t2 = new Uint8Array(G1 * G1 * 4);
    const cd = faceDir(f, u0 + S / 2, v0 + S / 2), land = this.land; let near = l >= 5 ? land.near(cd, cell * 100, this.base) : null, PK = new Float32Array(GB * GB), CAP = new Float32Array(GB * GB).fill(1e9); const P = new Float64Array(GB * GB * 3), LA = new Float64Array(GB * GB), LO = new Float64Array(GB * GB), BS = new Float32Array(GB * GB), tiles = new Array(GB * GB);
    const b = this.base; let last = null, ltx = -1, lty = -1, anyTile = false; const seen = new Map();
    for (let j = 0, i = 0; j < GB; j++) for (let k = 0; k < GB; k++, i++) {
      const n = faceDir(f, u0 + (k - 1) * st, v0 + (j - 1) * st), lat = Math.asin(clamp(n[2], -1, 1)) * DEG, lon = Math.atan2(n[1], n[0]) * DEG; P[i * 3] = n[0]; P[i * 3 + 1] = n[1]; P[i * 3 + 2] = n[2]; LA[i] = lat; LO[i] = lon;
      if (useTiles) { const tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); if (tx !== ltx || ty !== lty) { ltx = tx; lty = ty; last = tileAt(tx, ty); if (last && !seen.has(last)) { anyTile = true; seen.set(last, 1); last.look = tileAt; last.far = cell > 700; near = land.tops(near, last, cd, cell * 100); } } tiles[i] = last; }
      BS[i] = last ? last.height(lat, lon) : b.height(lat, lon); if (near) { BS[i] = land.sharpen(BS[i], n, near, last); PK[i] = land.peak; CAP[i] = land.cap; }
    }
    // ---- live tiles: real height and imagery on this grid
    const LH = live?.height, LI = live?.image, LV = live?.vec, map = LV?.length ? live.paint(LV, t => this.affine(f, u0, v0, S, t), cell / 2, Math.asin(cd[2]) * DEG, this.kits.at(Math.asin(cd[2]) * DEG, Math.atan2(cd[1], cd[0]) * DEG)) : null; let MX, MY, lam0 = L0, SL = null, sea = false, grid = 0; // grid: true spacing of streamed heights: 30 m satellite data up to zoom 14, finer where lidar exists
    if (LH || LI) { MX = new Float64Array(GB * GB); MY = new Float64Array(GB * GB); const m0 = live.mercX(LO[GB * 65 + 65]); for (let i = 0; i < GB * GB; i++) { let q = live.mercX(LO[i]); if (q - m0 > .5) q -= 1; if (q - m0 < -.5) q += 1; MX[i] = q; MY[i] = live.mercY(LA[i]); } }
    const mk = (i, c2) => { const k = clamp(i % GB - 1, 0, 128) * 2, j = clamp((i / GB | 0) - 1, 0, 128) * 2; return map.mask[(j * N1 + k) * 4 + c2]; };
    if (LH) { const px = 40075016 * Math.cos(Math.asin(cd[2])) / LH.s; lam0 = Math.max(px * 3, cell * 2.01); grid = px < 6 ? px : Math.max(px, 30); SL = new Float32Array(GB * GB * 3); const smoothH = cell < px * .7; for (let i = 0; i < GB * GB; i++) { const X = MX[i] * LH.s - LH.a * 256 - .5, Y = MY[i] * LH.s - LH.b * 256 - .5, old = BS[i]; let h = smoothH ? cubic(LH.d, LH.w, LH.h, X, Y, false) : bilin(LH.d, LH.w, LH.h, clamp(X, 0, LH.w - 1.01), Y, false); if (!map && h < 0 && old > 3) h = .6; else if (h < .3 && h > -.3 && old < -1) h = old; /* land models call the sea 0 */ BS[i] = h; }
      const c1 = Math.cos(Math.asin(cd[2])), pm = 40075016 * c1 / LH.s, w = 3; for (let i = 0; i < GB * GB; i++) { const X = MX[i] * LH.s - LH.a * 256 - .5, Y = MY[i] * LH.s - LH.b * 256 - .5, g = (a, b) => bilin(LH.d, LH.w, LH.h, clamp(X + a, 0, LH.w - 1.01), clamp(Y + b, 0, LH.h - 1.01), false), ge = (g(w, 0) - g(-w, 0)) / (2 * w * pm), gn = (g(0, -w) - g(0, w)) / (2 * w * pm), nx = P[i * 3], ny = P[i * 3 + 1], nz = P[i * 3 + 2], r = Math.hypot(nx, ny) || 1e-9, co = nx / r, so = ny / r; SL[i * 3] = -so * ge - nz * co * gn; SL[i * 3 + 1] = co * ge - nz * so * gn; SL[i * 3 + 2] = r * gn; } }
    const form = cell < L0 / 2 ? this.forms(f, u0, v0, st, cell, tileAt, useTiles, near, LH ? OCT : 0, BS) : null, O = form?.row, ST = [0, 0, 0, 0, 1, 0, 0];
    const quiet = LI || live?.wait; // real pictures are here or on their way: invent no towns, roads or fields
    const riv = anyTile && cell < 900 && !quiet ? this.carve(f, u0, v0, st, cell, P, seen.keys(), 0) : null, way = anyTile && cell < 45 && !quiet ? this.carve(f, u0, v0, st, cell, P, seen.keys(), 1) : null, URB = new Uint8Array(GB * GB), painted = cell < 30 && !quiet, towns = this.towns, BU = lived && lived.paint(LA, LO, GB, cell, finder(f, l, x, y)); this.lived = lived;
    let minD = 1e9, minH = 1e9, maxH = -1e9; const veg = new Float32Array(GB * GB * 4), 
TI = LI ? null : new Float32Array(GB * GB * 3).fill(1), STEEP = new Uint8Array(GB * GB);
    for (let i = 0; i < GB * GB; i++) {
      const lat = LA[i], lon = LO[i], t = tiles[i], n = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let level, cov = 0, sand = 0, ice = 0, farm = 0, dry = 0, urb = 0;
      const mix = (kg, w, h, gx, gy) => { // climate zones blend over one cell
        gx = clamp(gx, 0, w - 1.001); gy = clamp(gy, 0, h - 1.001); const a = gx | 0, c2 = gy | 0, fx = gx - a, fy = gy - c2;
        for (let q = 0; q < 4; q++) { const wt = (q & 1 ? fx : 1 - fx) * (q & 2 ? fy : 1 - fy); if (wt <= 0) continue; const B = this.biomes[kg[(c2 + (q >> 1)) * w + a + (q & 1)] - 1]; cov += wt * B.cover; sand += wt * B.sand; ice += wt * B.ice; farm += wt * B.farm; dry += wt * B.dry; }
      };
      if (t) { const hx = t.hx(lon), hy = t.hy(lat); mix(t.kg, TH, TH, hx, hy); level = t.level[(clamp(hy + .5, 0, TH - 1) | 0) * TH + (clamp(hx + .5, 0, TH - 1) | 0)]; urb = (BU ? BU[i] : bilin(t.urban, TH, TH, hx, hy, false) / 255) * tree; }
      else { mix(b.kg, BW, 1800, (lon + 180) * 10 - .5, (90 - lat) * 10 - .5); level = b.level[b.idx(lat, lon)]; }
      const lake = level; if (LH && level !== 0) level = DRY; if (level === 0) level = this.epoch.sea_level_m;
      let wat = 0, pave = 0, woods = 0; if (map) { const g = mk(i, 1) / 255, bl = mk(i, 2) / 255, oc = g > .5 && bl > .5; pave = mk(i, 0) / 255; woods = g < .5 && bl > .5 ? bl : 0; if (oc) { sea = true; } else { wat = g; if (level !== DRY && g < .5 && BS[i] < .8) BS[i] = .8; if (g >= .5) { level = DRY; if (lake > DRY && lake !== 0) BS[i] = Math.max(BS[i], lake); } } if (oc) BS[i] = Math.min(BS[i], -1.4); }
      const base = BS[i], rel0 = level === DRY ? 1e4 : base - level; let h = base, paint = wat, relief = b.reliefAt(lat, lon), s = this.sand(n, sand) * .55, q = null;
      if (form) { // the landform: shapes finer than the map
        const jj = i / GB | 0, kk = i - jj * GB; if (!kk) form.seek(jj); form.at(kk, ST); if (SL) { ST[0] = ST[6] = ST[5] = 0; ST[4] = 1; const sl = Math.hypot(ST[1] = SL[i * 3], ST[2] = SL[i * 3 + 1], ST[3] = SL[i * 3 + 2]); O[NUM.relief] = Math.min(relief * 1.2 + 8, sl * 900 + relief * .08); }
        relief = O[NUM.relief]; const own = (1 - .8 * urb) * (SL ? (1 - .9 * pave) * (1 - wat) : 1) * (way && !SL ? 1 - .92 * smooth(170, 14, way.d[i]) : 1), px = n[0] * A, py = n[1] * A, pz = n[2] * A, map = !SL && t && t.fine ? 460 : 0; land.octaves(ST, O, 0, px, py, pz, n, form.split, OCT, cell, map ? L1 : lam0, this.damp(this.above(base, level)) * own * (SL ? .55 : 1));
        q = land.finish(ST, O, 0, px, py, pz, n, lat, lon, base, level === DRY ? null : level, cell, grid, own, map); if (PK[i]) q.h = lerp(q.h, base, PK[i]); if (CAP[i] < 1e8) q.h = under(q.h, CAP[i]); h = q.h; s = Math.max(s, q.sand); if (q.lake !== null) level = q.lake; if (rel0 < 0) s = Math.max(s, land.onReef);
      }
      if (rel0 < 0 && rel0 > -40 && !near) h = Math.min(h, level + 3);
      if (riv && riv.w[i] > 0) { // flat-bottomed channel cut into the smoothed valley
        const w = riv.w[i], d = riv.d[i], half = w / 2; paint = clamp((Math.max(half, cell * .45) + cell * .5 - d) / cell, 0, 1) * clamp(w / cell * 1.8, .3, 1);
        if (cell < w * .45 && rel0 > 1) { const surf = riv.z[i] === riv.z[i] ? riv.z[i] : base - 1.2, dep = 1.5 + w * this.river, bed = surf - dep * (1 - (d / half) ** 2), t2_ = smooth(half * 1.02, half * 1.02 + w * 1.2 + 60 + Math.min(260, relief), d); if (d < half * 1.25) level = surf; h = d < half ? bed : lerp(Math.min(surf + .5 + (d - half) * .02, Math.max(h, surf + .5)), h, t2_); }
      }
      H[i] = h; W[i] = level === DRY ? 1000 : h - level;
      const pn = cell < 2500 ? noise(n[0] * 9000, n[1] * 9000, n[2] * 9000) + .5 * noise(n[0] * 41000, n[1] * 41000, n[2] * 41000) : 0;
      const FS = cell < 6000 && !wat ? this.farm.system(lat, lon) : null, crop = FS && !quiet ? FS.s.share * worked(this.people, lat, lon, FS.s) * smooth(70 * FS.steep, 12 * FS.steep, relief) * smooth(-.62, -.10, pn * .8 + noise(n[0] * 700, n[1] * 700, n[2] * 700) + (FS.s.share - .6) * 2.2) * (1 - urb) * (FS.dry || sand < .5 ? 1 : .2) * tree : 0;
      cov *= smooth(8.5, 11.5, b.warmest(lat, lon, h) + this.epoch.temperature_c); 
cov *= wooded(this.people, lat, lon);
      let cc = cov * (1 - urb * .8); if (q) cc *= 1 - q.paint; cc = clamp(cc + (cell < 2500 ? pn * 1.6 * Math.sqrt(Math.max(cov * (1 - cov), 0)) : 0), 0, 1); cc *= 1 - smooth(.20, .34, crop);
      if (LI) { // read the ground cover off the picture: dark green is canopy, tan is dry
        const X = clamp(MX[i] * LI.s - LI.a * 256, 0, LI.w - 1) | 0, Y = clamp(MY[i] * LI.s - LI.b * 256, 0, LI.h - 1) | 0, q = (Y * LI.w + X) * 4, r = LI.d[q] / 255, g = LI.d[q + 1] / 255, bb = LI.d[q + 2] / 255, L = r * .3 + g * .6 + bb * .1, canopy = smooth(.46, .33, L) * smooth(-.012, .03, g - r) * smooth(-.03, .02, g - bb) * smooth(.03, .09, L);
        cc = clamp(Math.max(canopy, woods * .8) * (cov > .004 ? .95 : .15) * (1 - pave * 1.5) * (1 - wat * 2), 0, 1); dry = clamp(.45 + (r - g) * 5 + (L - .35) * .8, 0, 1); farm = 0; }
      URB[i] = (LI && map) || live?.wait ? 0 : urb * 255; let paintC = null, pm = 0; if (q && q.paint > .05 && !LI) { paintC = [q.r, q.g, q.b]; pm = q.paint * .92; cc *= 1 - q.paint; }
      if (painted && pm < .3 && H[i] > level + .5 && (urb > .06 || (way && way.w[i] > 0))) { // streets, plots and highways are painted straight into the ground colour
        const seed = clamp((urb - .1) * 3.2, 0, 1); let R = .13, G = .125, Bc = .12;
        if (seed > 0) { const q = towns.street(lat, lon), s1 = q.d.s, rnd = (q.h & 255) / 255, built = seed > ((q.h >> 8) & 255) / 255; if (built || seed > .5) { const road = clamp(.5 - q.r / cell, 0, 1) * clamp(s1.street_m / cell, 0, 1), g = s1.green, far = l < SCATTER, lot = far ? hash(q.h, Math.floor(q.fx / s1.lot_m), Math.floor(q.fy * 2 / q.d.by)) : 0, fade = clamp(cell / s1.lot_m - .3, 0, 1), k = far && built ? clamp(g * .9 + pn * .3, 0, 1) : clamp((g - .5 * rnd + (pn * .4)) * 1.6, 0, 1), bare = 1 - g; const yr = lerp(.21 + .07 * bare, .075, k), yg = lerp(.19 + .03 * bare, .112, k), yb = lerp(.165 - .03 * bare, .036, k), walk = clamp(1 - Math.abs(q.r - 1.4) / 1.6, 0, 1) * clamp(2.4 / cell, 0, 1); const rf = far ? s1.fill * .85 * clamp((q.r - 1) / 3, 0, 1) * (built ? 1 : 0) : 0, one = s1.roofs[(lot >>> 8) % s1.roofs.length], all = s1.roof_mean ||= [0, 1, 2].map(m => s1.roofs.reduce((a, c) => a + c[m], 0) / s1.roofs.length), rc0 = all.map((c, m) => lerp(one[m], c, fade)) /* house by house, further out the town's average */, rl = rc0[0] * .3 + rc0[1] * .6 + rc0[2] * .1, rc = rc0.map(c => (c * .55 + rl * .45) * .8) /* from afar a roof comes with its shade, its yard and its dust */, v = lerp(.5 + .85 * (lot & 255) / 255, .92 + .12 * rnd, fade); R = lerp(lerp(lerp(yr, .28, walk), rc[0] * v, rf), .085, road); G = lerp(lerp(lerp(yg, .27, walk), rc[1] * v, rf), .085, road); Bc = lerp(lerp(lerp(yb, .255, walk), rc[2] * v, rf), .088, road); pm = 1; cc *= g * .35 * (q.r > 3 && Math.abs(q.fy - q.d.by / 2) < 5 ? 1.6 : .1); } }
        if (way && way.w[i] > 0) { const rail = way.rail[i], e = cell < 5 && !rail ? roadWidth(way.w[i]) : way.w[i], d = way.d[i], c = clamp((e / 2 - d) / cell + .5, 0, 1) * clamp(e / cell, .25, 1); if (c > 0) { const v = rail ? .15 : .075; R = lerp(R, v, pm ? c : 1); G = lerp(G, v * (rail ? .85 : 1), pm ? c : 1); Bc = lerp(Bc, v * (rail ? .72 : 1.05), pm ? c : 1); pm = Math.max(pm, c); cc *= 1 - c; } if (d < e / 2 + 9) { cc = 0; URB[i] = 0; } }
        if (pm > 0) paintC = [R, G, Bc]; }
      const verge = way && !LI && way.wide[i] > 0 ? way.d[i] - (cell < 5 ? roadWidth(way.wide[i]) : way.wide[i]) / 2 : 1e9; if (verge < 9) cc = 0;
      veg[i * 4] = cc; veg[i * 4 + 1] = clamp(dry + pn * .15, 0, 1); veg[i * 4 + 2] = s; veg[i * 4 + 3] = LI || verge < 2.4 + cell * .5 ? 0 : crop; STEEP[i] = FS ? FS.s.slope_deg : 6; tiles[i] = [t, LI ? 0 : urb, paint, paintC, pm]; if (q && !LI) { TI[i * 3] = Math.sqrt(q.tr); TI[i * 3 + 1] = Math.sqrt(q.tg); TI[i * 3 + 2] = Math.sqrt(q.tb); }
    }
    if (way && !LH) { const H0 = H.slice(), hAt = (x, y) => { const a = clamp(Math.floor(x), 0, GB - 2), b = clamp(Math.floor(y), 0, GB - 2), u = x - a, v = y - b, o = b * GB + a; return (H0[o] * (1 - u) + H0[o + 1] * u) * (1 - v) + (H0[o + GB] * (1 - u) + H0[o + GB + 1] * u) * v; }; // beyond the edge the slope goes on, so neighbours agree
      for (let i = 0; i < GB * GB; i++) { if (!(way.wide[i] > 0) || W[i] < .5) continue; const e = roadWidth(way.wide[i]) / 2 + 1.6, d = way.d[i], g = way.sure[i]; if (d > e + (g ? 165 : 40)) continue; const x = way.at[i * 2], y = way.at[i * 2 + 1]; if (g < 1 && (x < -24 || y < -24 || x > GB + 23 || y > GB + 23)) continue; const t = g < 1 ? lerp(hAt(x, y), way.bed[i], g) : way.bed[i], dh = H0[i] - t, k = smooth(e, e + 3 + Math.min(g ? 158 : 36, Math.abs(dh) * 2.2), d), h = lerp(t, H0[i], k); if (W[i] < 1000 && W[i] + h - H0[i] < .3) continue; if (W[i] < 1000) W[i] += h - H0[i]; H[i] = h; } }
    // positions (relative to the chunk centre) for a 65x65 mesh; .w is height above local water
    let mid = 0; for (let j = 0; j < 9; j++) for (let k = 0; k < 9; k++) mid += H[(j * 16 + 1) * GB + k * 16 + 1] / 81; const c = place(cd, mid); // centre on the ground, so size and distance are right in high country
    for (let j = 0, o = 0; j < 65; j++) for (let k = 0; k < 65; k++, o += 4) { const i = (j * 2 + 1) * GB + k * 2 + 1, p = place([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], H[i]); pos[o] = p[0] - c[0]; pos[o + 1] = p[1] - c[1]; pos[o + 2] = p[2] - c[2]; pos[o + 3] = W[i]; }
    for (let j = 0, o = 0; j < G1; j++) for (let k = 0; k < G1; k++, o += 4) {
      const i = (j + 1) * GB + k + 1, q = o / 4, h = H[i]; if (h < minH) minH = h; if (h > maxH) maxH = h; if (W[i] < minD) minD = W[i];
      const n = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], d = (a, s) => [(P[a * 3] - P[s * 3]) * A, (P[a * 3 + 1] - P[s * 3 + 1]) * A, (P[a * 3 + 2] - P[s * 3 + 2]) * A];
      const du = d(i + 1, i - 1), dv = d(i + GB, i - GB), a = H[i + 1] - H[i - 1], e = H[i + GB] - H[i - GB], uu = dot(du, du), vv = dot(dv, dv), uv = dot(du, dv), det = uu * vv - uv * uv, p = (a * vv - e * uv) / det, r = (e * uu - a * uv) / det;
      let nx = n[0] - du[0] * p - dv[0] * r, ny = n[1] - du[1] * p - dv[1] * r, nz = n[2] - du[2] * p - dv[2] * r; const il = 1 / Math.hypot(nx, ny, nz); nx *= il; ny *= il; nz *= il;
      const s = 1 / (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)); let ox = nx * s, oy = ny * s; if (nz < 0) { const tx = (1 - Math.abs(oy)) * (ox < 0 ? -1 : 1); oy = (1 - Math.abs(ox)) * (oy < 0 ? -1 : 1); ox = tx; }
      const lap = (H[i + 1] + H[i - 1] + H[i + GB] + H[i - GB] - 4 * h) / cell, slope = 1 - (nx * n[0] + ny * n[1] + nz * n[2]), V = i * 4, [t, urb, paint, pc, pm] = tiles[i];
      t0[o] = ox * 127.5 + 127.5 + .5; t0[o + 1] = oy * 127.5 + 127.5 + .5; t0[o + 2] = clamp(128 + lap * 110, 0, 255); { const g = 1 - Math.cos(STEEP[i] * RAD); t0[o + 3] = veg[V + 3] * smooth(g * 1.25, g * .6, slope) * 255; }
      if (!LI) { if (t && t.color) { const cx = ((LO[i] + 180) / 7.5 - t.tx) * T + .5, cy = ((90 - LA[i]) / 7.5 - t.ty) * T + .5, X = clamp(cx, 0, 450.99), Y = clamp(cy, 0, 450.99), xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, q0 = (yi * 452 + xi) * 4, C = t.color; for (let m = 0; m < 3; m++) t1s[o + m] = Math.min(255, ((C[q0 + m] * (1 - fx) + C[q0 + 4 + m] * fx) * (1 - fy) + (C[q0 + 1808 + m] * (1 - fx) + C[q0 + 1812 + m] * fx) * fy) * TI[i * 3 + m]); t1s[o + 3] = Math.max(85 + 85 * pm, 85 + 170 * paint); }
      else t1s[o + 3] = 0;
      if (pc) for (let m = 0; m < 3; m++) t1s[o + m] = Math.pow(pc[m], 1 / 2.2) * 255; }
      t2[o] = veg[V] * smooth(.42, .24, slope) * 255; t2[o + 1] = veg[V + 1] * 255; t2[o + 2] = veg[V + 2] * 255; t2[o + 3] = urb * 255;
    }
    if (LI) for (let j = 0, o = 0; j < N1; j++) for (let k = 0; k < N1; k++, o += 4) { // imagery at twice the grid, roads and water inked over it
      const i = ((j >> 1) + 1) * GB + (k >> 1) + 1, a = k & 1, b2 = (j & 1) * GB, X = clamp((MX[i] + MX[i + a] + MX[i + b2] + MX[i + a + b2]) * .25 * LI.s - LI.a * 256 - .5, 0, LI.w - 1.01), Y = clamp((MY[i] + MY[i + a] + MY[i + b2] + MY[i + a + b2]) * .25 * LI.s - LI.b * 256 - .5, 0, LI.h - 1.01), xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, q0 = (yi * LI.w + xi) * 4, q1 = q0 + LI.w * 4, D = LI.d;
      const al = map ? map.ink[o + 3] / 255 : 0; for (let m = 0; m < 3; m++) { const v = (D[q0 + m] * (1 - fx) + D[q0 + 4 + m] * fx) * (1 - fy) + (D[q1 + m] * (1 - fx) + D[q1 + 4 + m] * fx) * fy; t1[o + m] = al ? v * (1 - al) + map.ink[o + m] * al : v; }
      const g = map ? map.mask[o + 1] : 0, oc = map && map.mask[o + 2] > 127; t1[o + 3] = map && !oc && g > 20 ? 85 + g * 2 / 3 : map && map.mask[o] > 127 ? 170 : 85; }
    else for (let j = 0, o = 0; j < N1; j++) for (let k = 0; k < N1; k++, o++) { const a = (j >> 1) * G1 + (k >> 1), r = k & 1, d = (j & 1) * G1; for (let m = 0; m < 4; m++) t1[o * 4 + m] = (t1s[a * 4 + m] + t1s[(a + r) * 4 + m] + t1s[(a + d) * 4 + m] + t1s[(a + r + d) * 4 + m]) >> 2; }
    let rad = 0; for (let i = 0; i < pos.length; i += 4) rad = Math.max(rad, pos[i] ** 2 + pos[i + 1] ** 2 + pos[i + 2] ** 2);
    let bare = null; if (cell < 6) { bare = new Uint8Array(G1 * G1); for (let j = 0, o = 0; j < G1; j++) for (let k = 0; k < G1; k++, o++) { const a = t1[(j * 2 * N1 + k * 2) * 4 + 3]; bare[o] = a > 110 ? 1 : t0[o * 4 + 3] > 107 ? 2 : 0; } } // 1 road, pavement or water: nothing grows here; 2 a field: only its crop does
    const out = { kit: this.kits.at(Math.asin(cd[2]) * DEG, Math.atan2(cd[1], cd[0]) * DEG).key, texel: LI ? 40075016 * Math.cos(Math.asin(cd[2])) / LI.s : 0, bare, pos, t0, t1, t2, center: c, radius: Math.sqrt(rad), minH, maxH, minD };
    if (l === SCATTER) out.scatter = this.scatter(f, l, x, y, c, pos, t0, t2, LA, LO, cell, this.biomes[(tiles[GB * 65 + 65][0] ? sampleKG(tiles[GB * 65 + 65][0], LA[GB * 65 + 65], LO[GB * 65 + 65]) : b.kg[b.idx(LA[GB * 65 + 65], LO[GB * 65 + 65])]) - 1].id, URB, bare, !!LI, cd, seen.keys()); if (out.scatter?.town) { out.build = out.scatter.town.build; out.props = out.scatter.town.props; delete out.scatter.town; }

    if (l === SCATTER && LV?.length && LV[0]) this.footprints(LV, c, cd, pos, out);
    if (l > SCATTER && !(live?.wait && !LV)) out.street = this.streets(LV?.length && LV[0] ? LV : null, seen.keys(), f, l, x, y, c, cd, pos, URB, LI);
    return out;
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
  carve(f, u0, v0, st, cell, P, tiles, roads) {
    const d = new Float32Array(GB * GB).fill(1e9), w = new Float32Array(GB * GB), z = roads ? null : new Float32Array(GB * GB), rail = roads ? new Uint8Array(GB * GB) : null, at = roads ? new Float32Array(GB * GB * 2) : null, bed = roads ? new Float32Array(GB * GB) : null, sure = roads ? new Float32Array(GB * GB) : null, mid = faceDir(f, u0 + st * 64, v0 + st * 64); let warp = null, hit = false;
    for (const t of tiles) for (const r of roads ? ways(t, mid, cell * 130 + 200) : t.rivers) {
      if (r.w < cell * (roads ? .2 : .09)) continue; const reach = roads ? r.w / 2 + 8 + cell + 180 : Math.max(r.w * 1.8 + 80, cell * 1.5) + 420, R = reach / cell; if (r.n && Math.hypot(r.n[0] - mid[0], r.n[1] - mid[1], r.n[2] - mid[2]) * A > r.r * 1.01 + reach + cell * 130) continue; let a = null, b = null, m = null;
      const seg = (p, q) => { // p, q: [x, y, width, water height, sway]
        const [px, py] = p, [x, y] = q, x0 = Math.max(0, Math.ceil(Math.min(x, px) - R)), x1 = Math.min(GB - 1, Math.floor(Math.max(x, px) + R)), y0 = Math.max(0, Math.ceil(Math.min(y, py) - R)), y1 = Math.min(GB - 1, Math.floor(Math.max(y, py) + R)); if (x0 > x1 || y0 > y1) return;
        hit = true; if (!warp) { warp = new Float32Array(GB * GB * 2); for (let k = 0; k < GB * GB; k++) { const a = P[k * 3] * A, b = P[k * 3 + 1] * A, c = P[k * 3 + 2] * A; warp[k * 2] = (noise(a / 2600, b / 2600, c / 2600) * 330 + noise(a / 600, b / 600, c / 600) * 70) / cell; warp[k * 2 + 1] = (noise(a / 2600 + 9, b / 2600, c / 2600) * 330 + noise(a / 600, b / 600 + 9, c / 600) * 70) / cell; } }
        const ex = x - px, ey = y - py, il = 1 / (ex * ex + ey * ey || 1e-9);
        for (let j = y0; j <= y1; j++) for (let k = x0, o = j * GB + x0; k <= x1; k++, o++) { let X = k - px, Y = j - py, s = clamp((X * ex + Y * ey) * il, 0, 1); const wa = p[4] + (q[4] - p[4]) * s; if (wa > 0) { X += warp[o * 2] * wa; Y += warp[o * 2 + 1] * wa; s = clamp((X * ex + Y * ey) * il, 0, 1); } const D = Math.hypot(X - ex * s, Y - ey * s) * cell, W = p[2] + (q[2] - p[2]) * s; if (D - W / 2 < d[o] - w[o] / 2) { d[o] = D; w[o] = W; if (rail) { rail[o] = r.rail ? 1 : 0; at[o * 2] = k - (X - ex * s); at[o * 2 + 1] = j - (Y - ey * s); bed[o] = p[3] + (q[3] - p[3]) * s; sure[o] = p[5] + (q[5] - p[5]) * s; } else z[o] = p[3] + (q[3] - p[3]) * s; } } };
      const half = (p, q) => p.map((v, i) => (v + q[i]) / 2), far = p => p[0] < -R * 2 - 200 || p[1] < -R * 2 - 200 || p[0] > GB + R * 2 + 200 || p[1] > GB + R * 2 + 200;
      for (let i = 0, k = 0; i < r.p.length; i += 2, k++) {
        const [rx, ry] = r.W ? unstep(r.p, i) : [r.p[i], r.p[i + 1]], lon = (rx + t.tx) * 7.5 - 180, lat = 90 - (ry + t.ty) * 7.5, q = dirFaceOn(f, normal(lat, lon)); if (!q) { if (m) seg(m, b); a = b = m = null; continue; }
        const W = r.W ? r.W[k] : r.w, c = [(q[0] - u0) / st + 1, (q[1] - v0) / st + 1, W, r.Z ? r.Z[k] : roads ? 0 : NaN, roads ? r.S : sway(W, r.W ? bilin(t.urban, TH, TH, t.hx(lon), t.hy(lat), false) / 255 : 0), r.G ? r.G[k] : 0];
        if (roads || !r.W) { if (b) seg(b, c); b = c; continue; } // roads are drawn as they are; rivers round their bends, from the middle of one stretch to the middle of the next
        if (!b) { b = m = c; continue; } const e = half(b, c); if (far(b) || (Math.abs(e[0] - m[0]) + Math.abs(e[1] - m[1]) < 6)) { seg(m, b); seg(b, e); } else { let g = m; for (let h = 1; h <= 4; h++) { const u = h / 4, n = m.map((v, i) => v * (1 - u) * (1 - u) + 2 * b[i] * u * (1 - u) + e[i] * u * u); seg(g, n); g = n; } } m = e; b = c;
      }
      if (m && b !== m) seg(m, b);
    }
    const wide = roads && hit ? w.slice() : w; if (hit && roads) for (let i = 0; i < d.length; i++) if (d[i] > w[i] / 2 + cell + 12) w[i] = 0; return hit ? { d, w, rail, z, at, wide, bed, sure } : null;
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
