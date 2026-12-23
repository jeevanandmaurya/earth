// The terrain function: real map + data tree -> any point on Earth at any detail.
// Pure and deterministic. Used by the chunk workers, by earth.query() and by the tests.
import { A, RAD, DEG, clamp, smooth, lerp, faceDir, dirFace, place, dot, normal, hash } from './math.js';
import { noise, N } from './noise.js';
import { BW, TH, T, TB, DRY, bilin, cubic } from './raster.js';
import { Settlement } from './settle.js';
import { FACES } from './math.js'; import { Kits } from './kit.js'; import { Builder, Props } from './house.js'; import { buildings, outlines } from './mapdata.js';
import { street, frame, tileRoads, townRoads, mapRoads, roadWidth, Grid } from './street.js';
const L0 = 4200, G1 = 129, GB = 131, N1 = 257; // first synthetic wavelength; samples per chunk edge; with border

export class Terrain {
  constructor(tree, base, places, countries = null) {
    this.kits = new Kits(tree.spheres.anthroposphere, countries); this.towns = new Settlement(tree, places, this.kits); this.tree = tree; this.base = base; const lf = tree.spheres.geosphere.landforms, bio = tree.spheres.biosphere.biomes;
    this.forms = Object.values(lf).filter(f => f.relief).sort((a, b) => a.relief - b.relief); this.lf = lf;
    this.biomes = tree.climate_index.biome.map(id => { const b = bio[id], g = b.ground; return { id, cover: b.trees.cover, farm: b.farm, sand: g.sand || 0, dry: (g.dry_grass || 0) + (g.soil || 0) * .8 + (g.gravel || 0) * .6 + (g.sand || 0), ice: id === 'ice_cap' ? 1 : 0, gravel: g.gravel || 0 }; });
    this.epoch = { sea_level_m: 0, temperature_c: 0, people: 1 }; this.river = tree.spheres.hydrosphere.water.river.depth_ratio;
  }
  /** Relief felt right here: how far the map moves within ~1.3 km. Plateaus stay flat next to a canyon, valley floors next to a peak. */
  local(src, lat, lon, base, relief) { const d = .0117, e = d / Math.max(.15, Math.cos(lat * RAD)), m = Math.max(Math.abs(src.height(lat + d, lon) - base), Math.abs(src.height(lat - d, lon) - base), Math.abs(src.height(lat, lon + e) - base), Math.abs(src.height(lat, lon - e) - base)); return Math.min(relief * 1.15, m * 1.6 + relief * .10); }
  /** Dry cliffs weather into steps: hard beds stand, soft beds slope. */
  terrace(h, n, dry, rough) { const C = this.lf.canyon, k = C.strength * smooth(.45, .8, dry) * smooth(25, 110, rough); if (k <= 0) return h; const s = C.step_m, q = h / s + noise(n[0] * 1400, n[1] * 1400, n[2] * 1400) * .7, f = Math.floor(q), t = q - f, u = smooth(.62, .92, t) * .82 + t * .18; return h + (f + u - q) * s * k; }
  form(relief) { // blend the two landforms that bracket this relief (log scale)
    const F = this.forms, o = this._f || (this._f = {}); let i = 0; while (i < F.length - 2 && relief > F[i + 1].relief) i++;
    const a = F[i], b = F[i + 1], t = clamp(Math.log(Math.max(relief, .1) / a.relief) / Math.log(b.relief / a.relief), 0, 1);
    for (const k of ['amplitude', 'floor', 'hurst', 'ridged', 'erosion', 'hetero']) o[k] = lerp(a[k], b[k], t); return o;
  }
  /** Synthetic height (m) to add to the map at unit direction n. cell = sample spacing: octaves finer than it are skipped. */
  detail(n, base, relief, sand, ice, cell, lam0 = L0) {
    const px = n[0] * A, py = n[1] * A, pz = n[2] * A, wet = base < 0, f = this.form(relief);
    let amp = f.amplitude * relief + f.floor, h = 0;
    amp *= wet ? this.lf.sea_floor.damping * clamp(-base / 60, .06, 1) : clamp(base / 45, .08, 1); // keep real coastlines in place
    if (ice > 0) { ice *= smooth(260, 60, relief); amp *= lerp(1, this.lf.ice_sheet.damping, ice); } // ice sheets are smooth, icy peaks are not
    if (sand > 0) amp *= 1 - .75 * sand;
    const lac = 2.03, gain = Math.pow(lac, -f.hurst); let lam = L0, dx = 0, dy = 0, dz = 0, w = 1;
    for (let i = 0; i < 14 && lam > cell * 2; i++) {
      if (lam > lam0) { amp *= gain; lam /= lac; continue; } // the real map already holds this scale
      const o = i * 17.31, k = 1 / lam; let v = noise(px * k + o, py * k - o, pz * k + o * .5), s = 1, fade = clamp(lam / (cell * 2) - 1, 0, 1);
      const rn = N[1] * n[0] + N[2] * n[1] + N[3] * n[2]; let gx = N[1] - rn * n[0], gy = N[2] - rn * n[1], gz = N[3] - rn * n[2];
      if (f.ridged > 0 && i < 9) { const r = Math.abs(v), q = 1 - 2 * r; s = lerp(1, v < 0 ? 2 : -2, f.ridged); v = lerp(v, q * .8 - .35, f.ridged); }
      const a = amp * w * fade; dx += gx * s * a * k; dy += gy * s * a * k; dz += gz * s * a * k;
      const e = 1 / (1 + f.erosion * (dx * dx + dy * dy + dz * dz) * 1.6); h += a * v * e * 2.6;
      w = clamp(w * lerp(1, .86 + 1.15 * v, f.hetero), .3, 1.5); amp *= gain; lam /= lac;
    }
    if (sand > .15 && !wet && relief < 60) { // dunes: stretched ridges with a steep lee side
      const D = this.lf.dunes, m = smooth(.15, .6, sand) * smooth(60, 25, relief), k = 1 / D.wavelength; let q = px * .55 + py * .62 + pz * .56, st = D.stretch * k;
      const field = smooth(-.12, .28, noise(px / 23000, py / 23000, pz / 23000));
      if (field > 0 && cell < D.wavelength) { const wob = noise(px * k * .4, py * k * .4, pz * k * .4) * .8;
        let v = noise(px * k - q * st * .55 + wob, py * k - q * st * .62 + wob, pz * k - q * st * .56), r = 1 - Math.abs(v) * 2.1; r = r > 0 ? r * r * (1.6 - .6 * r) : 0; h += r * D.height * m * field;
        if (cell < 90) { const k2 = k * 5.7, s2 = D.stretch * k2; v = noise(px * k2 - q * s2 * .55, py * k2 - q * s2 * .62, pz * k2 - q * s2 * .56 + wob); r = Math.max(0, 1 - Math.abs(v) * 2.2); h += r * r * D.height * D.secondary * m * field; } }
    }
    if (ice > 0 && cell < 40) h += noise(px / 60, py / 14, pz / 30) * this.lf.ice_sheet.sastrugi * ice;
    return h;
  }
  /** Everything about one point (used by query). tile may be null. */
  point(lat, lon, tile, cell = 1.2, real = null) {
    const n = normal(lat, lon), b = this.base, base = tile ? tile.height(lat, lon) : b.height(lat, lon), code = tile ? tile.kg[(clamp(tile.hy(lat) + .5, 0, TH - 1) | 0) * TH + (clamp(tile.hx(lon) + .5, 0, TH - 1) | 0)] : b.kg[b.idx(lat, lon)];
    const relief = b.reliefAt(lat, lon), cold = b.warmest(lat, lon, base) + this.epoch.temperature_c < 10, B = this.biomes[code - 1].cover > .1 && cold ? this.biomes[this.tree.climate_index.codes.indexOf('ET')] : this.biomes[code - 1], rl = this.local(tile || b, lat, lon, base, relief); let level = tile ? tile.level[(clamp(tile.hy(lat) + .5, 0, TH - 1) | 0) * TH + (clamp(tile.hx(lon) + .5, 0, TH - 1) | 0)] : b.level[b.idx(lat, lon)];
    if (level === 0) level = this.epoch.sea_level_m;
    if (real !== null) return { base: real, height: real, relief, level: level === DRY || real > level + .5 ? null : level, climate: this.tree.climate_index.codes[code - 1], biome: B.id, landform: this.formName(relief, real, this.sand(n, B.sand), B.ice, level) };
    return { base, height: this.terrace(base + this.detail(n, base - (level === DRY ? -1e4 : level), rl, this.sand(n, B.sand), B.ice, cell), n, base > 5 ? B.dry * (1 - this.sand(n, B.sand)) : 0, rl), relief, level: level === DRY ? null : level, climate: this.tree.climate_index.codes[code - 1], biome: B.id, landform: this.formName(relief, base, this.sand(n, B.sand), B.ice, level) };
  }
  sand(n, s) { return s <= 0 ? 0 : clamp(s + noise(n[0] * 90, n[1] * 90, n[2] * 90) * .9 - .12, 0, 1); }
  formName(r, base, sand, ice, level) { if (level !== DRY && base < level) return 'sea_floor'; if (ice > .5) return 'ice_sheet'; if (sand > .45 && r < 40) return 'dunes'; let m = 'plain', d = 1e9; for (const [k, f] of Object.entries(this.lf)) if (f.relief) { const e = Math.abs(Math.log(Math.max(r, .5) / f.relief)); if (e < d) { d = e; m = k; } } return m; }

  /** nearest real road or railway-free highway point in a tile: {lat, lon, heading} - where a street-level camera should stand */
  road(tile, lat, lon) { if (!tile) return null; const c = Math.cos(lat * RAD); let best = 1e18, o = null; for (const r of tile.roads) { if (r.rail) continue; for (let i = 2; i < r.p.length; i += 2) { const ax = (r.p[i - 2] + tile.tx) * 7.5 - 180, ay = 90 - (r.p[i - 1] + tile.ty) * 7.5, bx = (r.p[i] + tile.tx) * 7.5 - 180, by = 90 - (r.p[i + 1] + tile.ty) * 7.5, ex = (bx - ax) * c, ey = by - ay, t = clamp(((lon - ax) * c * ex + (lat - ay) * ey) / (ex * ex + ey * ey || 1e-12), 0, 1), dx = (lon - ax) * c - ex * t, dy = lat - ay - ey * t, d = dx * dx + dy * dy; if (d < best) { best = d; o = { lat: ay + ey * t, lon: ax + (bx - ax) * t, heading: Math.atan2(ex, ey) * DEG, km: Math.sqrt(d) * 111.3 }; } } }
    if (!o) return null; const w = .45, warp = (la, lo) => { const n = normal(la, lo), a = n[0] * A, b = n[1] * A, e = n[2] * A, N1 = (noise(a / 2600, b / 2600, e / 2600) * 330 + noise(a / 600, b / 600, e / 600) * 70) * w, N2 = (noise(a / 2600 + 9, b / 2600, e / 2600) * 330 + noise(a / 600, b / 600 + 9, e / 600) * 70) * w, q = dirFace(n) , m = A * Math.PI / 4; return faceDir(q[0], q[1] - N1 / m, q[2] - N2 / m); }; // undo the painter's wobble
    const n = warp(o.lat, o.lon); o.lat = Math.asin(n[2]) * DEG; o.lon = Math.atan2(n[1], n[0]) * DEG; return o; }
  /** Build one quadtree chunk. tileAt(tx, ty) returns a decoded Tile or null. */
  chunk(f, l, x, y, tileAt, live = null) {
    const S = 2 / (1 << l), u0 = -1 + x * S, v0 = -1 + y * S, st = S / 128, cell = A * Math.PI / 2 / (1 << l) / 128, useTiles = l >= 4, tree = this.epoch.people;
    const H = new Float32Array(GB * GB), W = new Float32Array(GB * GB), pos = new Float32Array(65 * 65 * 4), t0 = new Uint8Array(G1 * G1 * 4), t1 = new Uint8Array(N1 * N1 * 4), t1s = live?.image ? null : new Uint8Array(G1 * G1 * 4), t2 = new Uint8Array(G1 * G1 * 4);
    const cd = faceDir(f, u0 + S / 2, v0 + S / 2), c = place(cd, 0), P = new Float64Array(GB * GB * 3), LA = new Float64Array(GB * GB), LO = new Float64Array(GB * GB), BS = new Float32Array(GB * GB), tiles = new Array(GB * GB);
    const b = this.base; let last = null, ltx = -1, lty = -1, anyTile = false; const seen = new Map();
    for (let j = 0, i = 0; j < GB; j++) for (let k = 0; k < GB; k++, i++) {
      const n = faceDir(f, u0 + (k - 1) * st, v0 + (j - 1) * st), lat = Math.asin(clamp(n[2], -1, 1)) * DEG, lon = Math.atan2(n[1], n[0]) * DEG; P[i * 3] = n[0]; P[i * 3 + 1] = n[1]; P[i * 3 + 2] = n[2]; LA[i] = lat; LO[i] = lon;
      if (useTiles) { const tx = clamp((lon + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - lat) / 7.5 | 0, 0, 23); if (tx !== ltx || ty !== lty) { ltx = tx; lty = ty; last = tileAt(tx, ty); if (last) { anyTile = true; seen.set(last, 1); } } tiles[i] = last; }
      BS[i] = last ? last.height(lat, lon) : b.height(lat, lon);
    }
    // ---- live tiles: real height and imagery on this grid
    const LH = live?.height, LI = live?.image, LV = live?.vec, map = LV?.length ? live.paint(LV, t => this.affine(f, u0, v0, S, t), cell / 2, Math.asin(cd[2]) * DEG, this.kits.at(Math.asin(cd[2]) * DEG, Math.atan2(cd[1], cd[0]) * DEG)) : null; let MX, MY, lam0 = L0, SL = null, sea = false;
    if (LH || LI) { MX = new Float64Array(GB * GB); MY = new Float64Array(GB * GB); const m0 = live.mercX(LO[GB * 65 + 65]); for (let i = 0; i < GB * GB; i++) { let q = live.mercX(LO[i]); if (q - m0 > .5) q -= 1; if (q - m0 < -.5) q += 1; MX[i] = q; MY[i] = live.mercY(LA[i]); } }
    const mk = (i, c2) => { const k = clamp(i % GB - 1, 0, 128) * 2, j = clamp((i / GB | 0) - 1, 0, 128) * 2; return map.mask[(j * N1 + k) * 4 + c2]; };
    if (LH) { const px = 40075016 * Math.cos(Math.asin(cd[2])) / LH.s; lam0 = Math.max(px * 3, cell * 2.01); SL = new Float32Array(GB * GB); const smoothH = cell < px * .7; for (let i = 0; i < GB * GB; i++) { const X = MX[i] * LH.s - LH.a * 256 - .5, Y = MY[i] * LH.s - LH.b * 256 - .5, old = BS[i]; let h = smoothH ? cubic(LH.d, LH.w, LH.h, X, Y, false) : bilin(LH.d, LH.w, LH.h, clamp(X, 0, LH.w - 1.01), Y, false); if (!map && h < 0 && old > 3) h = .6; BS[i] = h; }
      const k = Math.max(1, Math.min(12, Math.round(45 / cell))); for (let j = 0; j < GB; j++) for (let q = 0; q < GB; q++) { const a = Math.max(0, q - k), c3 = Math.min(GB - 1, q + k), d = Math.max(0, j - k), e = Math.min(GB - 1, j + k); SL[j * GB + q] = Math.hypot((BS[j * GB + c3] - BS[j * GB + a]) / ((c3 - a) * cell), (BS[e * GB + q] - BS[d * GB + q]) / ((e - d) * cell)); } }
    const riv = anyTile && cell < 900 && !LI ? this.carve(f, u0, v0, st, cell, P, seen.keys(), 0) : null, way = anyTile && cell < 45 && !LI ? this.carve(f, u0, v0, st, cell, P, seen.keys(), 1) : null, URB = new Uint8Array(GB * GB), painted = cell < 30 && !LI, towns = this.towns;
    let minD = 1e9, minH = 1e9, maxH = -1e9; const veg = new Float32Array(GB * GB * 4);
    for (let i = 0; i < GB * GB; i++) {
      const lat = LA[i], lon = LO[i], t = tiles[i], n = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let level, cov = 0, sand = 0, ice = 0, farm = 0, dry = 0, urb = 0;
      const mix = (kg, w, h, gx, gy) => { // climate zones blend over one cell
        gx = clamp(gx, 0, w - 1.001); gy = clamp(gy, 0, h - 1.001); const a = gx | 0, c2 = gy | 0, fx = gx - a, fy = gy - c2;
        for (let q = 0; q < 4; q++) { const wt = (q & 1 ? fx : 1 - fx) * (q & 2 ? fy : 1 - fy); if (wt <= 0) continue; const B = this.biomes[kg[(c2 + (q >> 1)) * w + a + (q & 1)] - 1]; cov += wt * B.cover; sand += wt * B.sand; ice += wt * B.ice; farm += wt * B.farm; dry += wt * B.dry; }
      };
      if (t) { const hx = t.hx(lon), hy = t.hy(lat); mix(t.kg, TH, TH, hx, hy); level = t.level[(clamp(hy + .5, 0, TH - 1) | 0) * TH + (clamp(hx + .5, 0, TH - 1) | 0)]; urb = bilin(t.urban, TH, TH, hx, hy, false) / 255 * tree; }
      else { mix(b.kg, BW, 1800, (lon + 180) * 10 - .5, (90 - lat) * 10 - .5); level = b.level[b.idx(lat, lon)]; }
      const lake = level; if (LH && level !== 0) level = DRY; if (level === 0) level = this.epoch.sea_level_m;
      let wat = 0, pave = 0, woods = 0; if (map) { const g = mk(i, 1) / 255, bl = mk(i, 2) / 255, oc = g > .5 && bl > .5; pave = mk(i, 0) / 255; woods = g < .5 ? bl : 0; if (oc) { sea = true; } else { wat = g; if (level !== DRY && g < .5 && BS[i] < .8) BS[i] = .8; if (g >= .5) { level = DRY; if (lake > DRY && lake !== 0) BS[i] = Math.max(BS[i], lake); } } if (oc) BS[i] = Math.min(BS[i], -1.4); }
      const base = BS[i], relief0 = b.reliefAt(lat, lon), relief = SL ? Math.min(relief0 * 1.2 + 8, SL[i] * 900 + relief0 * .08) : cell < L0 / 2 ? this.local(t || b, lat, lon, base, relief0) : relief0, s = cell < 6000 ? this.sand(n, sand) : sand, rel0 = level === DRY ? 1e4 : base - level;
      let h = base + (cell < L0 / 2 ? this.detail(n, rel0, relief, s, ice, cell, lam0) * (1 - .8 * urb) * (SL ? .55 * (1 - .9 * pave) * (1 - wat) : 1) : 0), paint = wat; if (cell < 300 && rel0 > 5 && !SL) h = this.terrace(h, n, dry * (1 - s), relief);
      if (rel0 < 0 && rel0 > -40) h = Math.min(h, level + 3);
      if (riv && riv.w[i] > 0) { // flat-bottomed channel cut into the smoothed valley
        const w = riv.w[i], d = riv.d[i], half = w / 2; paint = clamp((Math.max(half, cell * .45) + cell * .5 - d) / cell, 0, 1) * clamp(w / cell * 1.8, .3, 1);
        if (cell < w * .45 && rel0 > 1) { const surf = base - 1.2, dep = 1.5 + w * this.river, bed = surf - dep * (1 - (d / half) ** 2), t2_ = smooth(half * 1.02, half * 1.02 + w * 1.2 + 60, d); if (d < half * 1.25) level = surf; h = d < half ? bed : lerp(surf + .5 + (d - half) * .02, h, t2_); }
      }
      H[i] = h; W[i] = level === DRY ? 1000 : h - level;
      const pn = cell < 2500 ? noise(n[0] * 9000, n[1] * 9000, n[2] * 9000) + .5 * noise(n[0] * 41000, n[1] * 41000, n[2] * 41000) : 0;
      const ppl = this.people ? smooth(.12, .5, bilin(this.people, 720, 360, (lon + 180) * 2 - .5, (90 - lat) * 2 - .5, true) / 255) : 1; farm = clamp(farm * 1.9 * ppl, 0, 1); const crop = cell < 6000 ? farm * smooth(70, 12, relief) * smooth(-.55, -.1, pn + noise(n[0] * 700, n[1] * 700, n[2] * 700)) * (1 - urb) * tree : 0;
      cov *= smooth(8.5, 11.5, b.warmest(lat, lon, h) + this.epoch.temperature_c); let cc = cov * (1 - .85 * crop) * (1 - urb * .8); cc = clamp(cc + (cell < 2500 ? pn * 1.6 * Math.sqrt(Math.max(cov * (1 - cov), 0)) : 0), 0, 1);
      if (LI) { // read the ground cover off the picture: dark green is canopy, tan is dry
        const X = clamp(MX[i] * LI.s - LI.a * 256, 0, LI.w - 1) | 0, Y = clamp(MY[i] * LI.s - LI.b * 256, 0, LI.h - 1) | 0, q = (Y * LI.w + X) * 4, r = LI.d[q] / 255, g = LI.d[q + 1] / 255, bb = LI.d[q + 2] / 255, L = r * .3 + g * .6 + bb * .1, canopy = smooth(.36, .20, L) * smooth(-.012, .03, g - r) * smooth(-.03, .02, g - bb) * smooth(.03, .09, L);
        cc = clamp(Math.max(canopy, woods * .8) * (cov > .004 ? .95 : .15) * (1 - pave * 1.5) * (1 - wat * 2), 0, 1); dry = clamp(.45 + (r - g) * 5 + (L - .35) * .8, 0, 1); farm = 0; }
      URB[i] = LI && map ? 0 : urb * 255; let paintC = null, pm = 0;
      if (painted && H[i] > level + .5 && (urb > .06 || (way && way.w[i] > 0))) { // streets, plots and highways are painted straight into the ground colour
        const seed = clamp((urb - .1) * 3.2, 0, 1); let R = .13, G = .125, Bc = .12;
        if (seed > 0) { const q = towns.street(lat, lon), s1 = q.d.s, rnd = (q.h & 255) / 255, built = seed > ((q.h >> 8) & 255) / 255; if (built || seed > .5) { const road = clamp(.5 - q.r / cell, 0, 1) * clamp(s1.street_m / cell, 0, 1), g = s1.green, k = clamp((g - .5 * rnd + (pn * .4)) * 1.6, 0, 1), bare = 1 - g; const yr = lerp(.21 + .07 * bare, .075, k), yg = lerp(.19 + .03 * bare, .112, k), yb = lerp(.165 - .03 * bare, .036, k), walk = clamp(1 - Math.abs(q.r - 1.4) / 1.6, 0, 1) * clamp(2.4 / cell, 0, 1); const rf = l < SCATTER ? s1.fill * .62 * clamp((q.r - 1) / 3, 0, 1) * (built ? 1 : 0) : 0, rc = s1.roofs[(q.h >>> 16) % s1.roofs.length], v = .75 + .5 * (((Math.floor(q.fx / s1.lot_m) * 37 + (q.h & 63)) % 16) / 16); R = lerp(lerp(lerp(yr, .28, walk), rc[0] * v, rf), .085, road); G = lerp(lerp(lerp(yg, .27, walk), rc[1] * v, rf), .085, road); Bc = lerp(lerp(lerp(yb, .255, walk), rc[2] * v, rf), .088, road); pm = 1; cc *= g * .35 * (q.r > 3 && Math.abs(q.fy - q.d.by / 2) < 5 ? 1.6 : .1); } }
        if (way && way.w[i] > 0) { const rail = way.rail[i], e = cell < 5 && !rail ? roadWidth(way.w[i]) : way.w[i], d = way.d[i], c = clamp((e / 2 - d) / cell + .5, 0, 1) * clamp(e / cell, .25, 1); if (c > 0) { const v = rail ? .15 : .075; R = lerp(R, v, pm ? c : 1); G = lerp(G, v * (rail ? .85 : 1), pm ? c : 1); Bc = lerp(Bc, v * (rail ? .72 : 1.05), pm ? c : 1); pm = Math.max(pm, c); cc *= 1 - c; } if (d < e / 2 + 9) { cc = 0; URB[i] = 0; } }
        if (pm > 0) paintC = [R, G, Bc]; }
      veg[i * 4] = cc; veg[i * 4 + 1] = clamp(dry + pn * .15, 0, 1); veg[i * 4 + 2] = s; veg[i * 4 + 3] = LI ? 0 : crop; tiles[i] = [t, LI ? 0 : urb, paint, paintC, pm];
    }
    // positions (relative to the chunk centre) for a 65x65 mesh; .w is height above local water
    const E = [0, 0, 0], nrm = new Float32Array(G1 * G1 * 3);
    for (let j = 0, o = 0; j < 65; j++) for (let k = 0; k < 65; k++, o += 4) { const i = (j * 2 + 1) * GB + k * 2 + 1, p = place([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], H[i]); pos[o] = p[0] - c[0]; pos[o + 1] = p[1] - c[1]; pos[o + 2] = p[2] - c[2]; pos[o + 3] = W[i]; }
    for (let j = 0, o = 0; j < G1; j++) for (let k = 0; k < G1; k++, o += 4) {
      const i = (j + 1) * GB + k + 1, q = o / 4, h = H[i]; if (h < minH) minH = h; if (h > maxH) maxH = h; if (W[i] < minD) minD = W[i];
      const n = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], d = (a, s) => [(P[a * 3] - P[s * 3]) * A, (P[a * 3 + 1] - P[s * 3 + 1]) * A, (P[a * 3 + 2] - P[s * 3 + 2]) * A];
      const du = d(i + 1, i - 1), dv = d(i + GB, i - GB), a = H[i + 1] - H[i - 1], e = H[i + GB] - H[i - GB], uu = dot(du, du), vv = dot(dv, dv), uv = dot(du, dv), det = uu * vv - uv * uv, p = (a * vv - e * uv) / det, r = (e * uu - a * uv) / det;
      let nx = n[0] - du[0] * p - dv[0] * r, ny = n[1] - du[1] * p - dv[1] * r, nz = n[2] - du[2] * p - dv[2] * r; const il = 1 / Math.hypot(nx, ny, nz); nx *= il; ny *= il; nz *= il;
      const s = 1 / (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)); let ox = nx * s, oy = ny * s; if (nz < 0) { const tx = (1 - Math.abs(oy)) * (ox < 0 ? -1 : 1); oy = (1 - Math.abs(ox)) * (oy < 0 ? -1 : 1); ox = tx; }
      const lap = (H[i + 1] + H[i - 1] + H[i + GB] + H[i - GB] - 4 * h) / cell, slope = 1 - (nx * n[0] + ny * n[1] + nz * n[2]), V = i * 4, [t, urb, paint, pc, pm] = tiles[i];
      t0[o] = ox * 127.5 + 127.5 + .5; t0[o + 1] = oy * 127.5 + 127.5 + .5; t0[o + 2] = clamp(128 + lap * 110, 0, 255); t0[o + 3] = veg[V + 3] * smooth(.02, .004, slope) * 255;
      if (!LI) { if (t && t.color) { const cx = ((LO[i] + 180) / 7.5 - t.tx) * T + .5, cy = ((90 - LA[i]) / 7.5 - t.ty) * T + .5, X = clamp(cx, 0, 450.99), Y = clamp(cy, 0, 450.99), xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, q0 = (yi * 452 + xi) * 4, C = t.color; for (let m = 0; m < 3; m++) t1s[o + m] = (C[q0 + m] * (1 - fx) + C[q0 + 4 + m] * fx) * (1 - fy) + (C[q0 + 1808 + m] * (1 - fx) + C[q0 + 1812 + m] * fx) * fy; t1s[o + 3] = Math.max(85 + 85 * pm, 85 + 170 * paint); }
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
    let bare = null; if (cell < 6) { bare = new Uint8Array(G1 * G1); for (let j = 0, o = 0; j < G1; j++) for (let k = 0; k < G1; k++, o++) { const a = t1[(j * 2 * N1 + k * 2) * 4 + 3]; bare[o] = a > 110 ? 1 : 0; } } // road, pavement or water: nothing grows here
    const out = { kit: this.kits.at(Math.asin(cd[2]) * DEG, Math.atan2(cd[1], cd[0]) * DEG).key, bare, pos, t0, t1, t2, center: c, radius: Math.sqrt(rad), minH, maxH, minD };
    if (l === SCATTER) out.scatter = this.scatter(f, l, x, y, c, pos, t0, t2, LA, LO, cell, this.biomes[(tiles[GB * 65 + 65][0] ? sampleKG(tiles[GB * 65 + 65][0], LA[GB * 65 + 65], LO[GB * 65 + 65]) : b.kg[b.idx(LA[GB * 65 + 65], LO[GB * 65 + 65])]) - 1].id, URB, cd, seen.keys()); if (out.scatter?.town) { out.build = out.scatter.town.build; out.props = out.scatter.town.props; delete out.scatter.town; }
    if (l === SCATTER && LV?.length && LV[0]) this.footprints(LV, c, cd, pos, out);
    if (l > SCATTER) out.street = this.streets(LV?.length && LV[0] ? LV : null, seen.keys(), f, l, x, y, c, cd, pos, URB, LI);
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
    const names = this.towns.places, towards = (dx, dy, h) => { const cl = Math.cos(F.lat * RAD); let best = null, m = 1e9; for (const p of names) { const a = (p[2] - F.lon) * 111.3 * cl, b = (p[1] - F.lat) * 111.3, d = Math.hypot(a, b); if (d < 3 || d > 400 || (a * dx + b * dy) / d < .6) continue; const s = d / Math.pow(p[3], .3) * (1 + (h & 7) * .02); if (s < m) { m = s; best = [p[0], d]; } } return best ? best[0].replace(/[|]/g, ' ') + '~' + Math.round(best[1]) : ''; };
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
  scatter(f, l, x, y, c, pos, t0, t2, LA, LO, cell, biome, URB, cd, packs) {
    const sph = this.tree.spheres, B = sph.biosphere.biomes[biome], plants = sph.biosphere.plants, lat = LA[GB * 65 + 65], lon = LO[GB * 65 + 65], size = cell * 128, out = {}, tmp = {};
    let mix = Object.entries(B.trees.mix); for (const r of Object.values(sph.biosphere.regions)) if (lon > r.box[0] && lon < r.box[2] && lat > r.box[1] && lat < r.box[3]) mix = mix.map(([k, w]) => [r.swap[k] || k, w]);
    const tot = mix.reduce((a, m) => a + m[1], 0), n = Math.max(4, Math.round(size / B.trees.spacing_m)), st = 128 / n, E = [0, 0, 0, 0];
    const at = (gx, gy) => { const a = Math.min(63, gx / 2 | 0), b = Math.min(63, gy / 2 | 0), u = gx / 2 - a, v = gy / 2 - b, o = (b * 65 + a) * 4; for (let k = 0; k < 4; k++) E[k] = (pos[o + k] * (1 - u) + pos[o + 4 + k] * u) * (1 - v) + (pos[o + 260 + k] * (1 - u) + pos[o + 264 + k] * u) * v; return E; };
    const put = (id, p, s, yaw, r1, r2, r3 = 0) => (tmp[id] || (tmp[id] = [])).push([p[0], p[1], p[2], s, yaw, r1, r2, r3]);
    if (B.trees.cover > 0) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const h = hash(f, x * n + i, y * n + j, 5), R = k => ((hash(h, k) & 0xffff) / 65536), gx = (i + .1 + R(1) * .8) * st, gy = (j + .1 + R(2) * .8) * st, o = ((gy | 0) * G1 + (gx | 0)) * 4;
      if (R(3) > t2[o] / 255) continue; const p = at(gx, gy); if (p[3] < .4) continue;
      let q = (R(4) * .55 + .45 * clamp(noise((c[0] + p[0]) / 90, (c[1] + p[1]) / 90, (c[2] + p[2]) / 90) * .9 + .5, 0, .999)) * tot, id = mix[0][0]; for (const [k, w] of mix) { if (q < w) { id = k; break; } q -= w; }
      const H = plants[id].height_m; put(id, p, lerp(H[0], H[1], Math.pow(R(5), 1.3)), R(6) * 6.283, R(7), R(8));
    }
    const m = Math.round(size / 13), sm = 128 / m; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { // boulders below cliffs and on bare ground
      const h = hash(f, x * m + i, y * m + j, 9), R = k => ((hash(h, k) & 0xffff) / 65536), gx = (i + R(1)) * sm, gy = (j + R(2)) * sm, o = ((gy | 0) * G1 + (gx | 0)) * 4, bare = (t2[o + 1] / 255) * (1 - t2[o] / 255) * (1 - t2[o + 2] / 340) * (1 - t2[o + 3] / 255) * (1 - t0[o + 3] / 255), cav = Math.abs(t0[o + 2] - 128) / 128;
      if (R(3) > bare * .05 + cav * .35 * (1 - t2[o + 3] / 255)) continue; const p = at(gx, gy); if (p[3] < -1.5) continue; put('boulder', p, .35 + Math.pow(R(4), 5) * 4.2, R(5) * 6.283, R(6), R(7)); }
    let urb = 0, town = null; for (let i = 0; i < URB.length; i += 41) urb = Math.max(urb, URB[i]);
    if (urb > 26) { const T = this.towns, box = [1e9, 1e9, -1e9, -1e9], S2 = 1 << l, F = frame(cd, c, pos), kit = this.kits.at(F.lat, F.lon), props = new Props(), B = new Builder([F.e, F.n, F.up], F.at, kit, props); B.south = lat < 0; B.bays = kit.bays; for (let i = 0; i < LA.length; i += 26) { box[0] = Math.min(box[0], LO[i]); box[1] = Math.min(box[1], LA[i]); box[2] = Math.max(box[2], LO[i]); box[3] = Math.max(box[3], LA[i]); }
      const grid = (la, lo) => { const q = dirFaceOn(f, normal(la, lo)); return q && [((q[0] + 1) / 2 * S2 - x) * 128, ((q[1] + 1) / 2 * S2 - y) * 128]; }, main = []; for (const t of packs) if (t) mapRoads(t, F, f, F.size * .5, 60, main);
      if (box[2] - box[0] < 90) this.houses(F, box, (la, lo) => { const g = grid(la, lo); return !g || g[0] < 0 || g[1] < 0 || g[0] >= 128 || g[1] >= 128 ? 0 : URB[((g[1] | 0) + 1) * GB + (g[0] | 0) + 1] / 255; }, h => { const q = h.R[0], P = F.at(q[0], q[1]); if (P[3] < 1 || near(main, q, 16)) return; B.add(h); }); town = { build: B.done(), props: props.done() }; }
    for (const k in tmp) { const a = tmp[k]; for (let i = a.length - 1; i > 0; i--) { const j = hash(i, 31) % (i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } const F = new Float32Array(a.length * 8); a.forEach((r, i) => F.set(r, i * 8)); out[k] = F; } // shuffled, so any prefix is an even thinning
    return { list: out, biome, town };
  }
  /** Distance to the nearest river centre line, rasterised segment by segment over the chunk grid. */
  carve(f, u0, v0, st, cell, P, tiles, roads) {
    const d = new Float32Array(GB * GB).fill(1e9), w = new Float32Array(GB * GB), rail = roads ? new Uint8Array(GB * GB) : null, wa = roads ? .45 : 1; let warp = null, hit = false;
    for (const t of tiles) for (const r of roads ? t.roads : t.rivers) {
      if (r.w < cell * (roads ? .2 : .09)) continue; const reach = roads ? r.w / 2 + 8 + cell + 180 : Math.max(r.w * 1.8 + 80, cell * 1.5) + 420, R = reach / cell; let px, py, ok = false;
      for (let i = 0; i < r.p.length; i += 2) {
        const lon = (r.p[i] + t.tx) * 7.5 - 180, lat = 90 - (r.p[i + 1] + t.ty) * 7.5, q = dirFaceOn(f, normal(lat, lon)); if (!q) { ok = false; continue; }
        const x = (q[0] - u0) / st + 1, y = (q[1] - v0) / st + 1;
        if (ok) { const x0 = Math.max(0, Math.ceil(Math.min(x, px) - R)), x1 = Math.min(GB - 1, Math.floor(Math.max(x, px) + R)), y0 = Math.max(0, Math.ceil(Math.min(y, py) - R)), y1 = Math.min(GB - 1, Math.floor(Math.max(y, py) + R));
          if (x0 <= x1 && y0 <= y1) { hit = true; if (!warp) { warp = new Float32Array(GB * GB * 2); for (let k = 0; k < GB * GB; k++) { const a = P[k * 3] * A, b = P[k * 3 + 1] * A, c = P[k * 3 + 2] * A; warp[k * 2] = (noise(a / 2600, b / 2600, c / 2600) * 330 + noise(a / 600, b / 600, c / 600) * 70) / cell; warp[k * 2 + 1] = (noise(a / 2600 + 9, b / 2600, c / 2600) * 330 + noise(a / 600, b / 600 + 9, c / 600) * 70) / cell; } }
            const ex = x - px, ey = y - py, ll = ex * ex + ey * ey || 1e-9;
            for (let j = y0; j <= y1; j++) for (let k = x0, o = j * GB + x0; k <= x1; k++, o++) { const X = k + warp[o * 2] * wa - px, Y = j + warp[o * 2 + 1] * wa - py, s = clamp((X * ex + Y * ey) / ll, 0, 1), D = Math.hypot(X - ex * s, Y - ey * s) * cell; if (D - r.w / 2 < d[o] - w[o] / 2) { d[o] = D; w[o] = r.w; if (rail) rail[o] = r.rail ? 1 : 0; } } } }
        px = x; py = y; ok = true;
      }
    }
    if (hit && roads) for (let i = 0; i < d.length; i++) if (d[i] > w[i] / 2 + cell + 12) w[i] = 0; return hit ? { d, w, rail } : null;
  }
}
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
