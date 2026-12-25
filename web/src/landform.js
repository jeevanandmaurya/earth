// Landforms: what shape the ground takes below the resolution of the real map.
// Definition: data/geosphere/{landforms,rocks,zones}.yaml and data/cryosphere/ice.yaml. Research: docs/research/landforms.md.
//
// One point is made in four steps, each a pure function of place:
//   node()    which forms apply here: rock map, zones, relief, dryness, warmth -> blended numbers + a weight per form
//   octaves() a ladder of wavelengths; each rung is split between noise and gullies that run down the slope so far
//   finish()  the finer rungs, then the forms that need sharp edges: towers, domes, dunes, beds of rock, craters, crevasses
//   coast()   beach, cliff or drowned valley at the water's edge
// Everything is computed in 3D Earth-fixed metres, so there are no seams between chunks, cube faces or map tiles.
import { A, RAD, clamp, smooth, lerp, hash, normal } from './math.js';
import { noise, value, N } from './noise.js';
export const L0 = 4200, LAC = 2.03, OCT = 14, LAM = [...Array(OCT)].map((_, i) => L0 / LAC ** i); 
export const L1 = 920; // where the map holds heights every 460 m, noise starts below the shortest wave they can show: the first rung is 502 m
const RIB = 2; // but the ribs and gullies of great rock faces are 1 km apart, and the map's cell means flatten them: this rung returns where the map is steeper than 21 degrees
const LN = Math.log(LAC), LLAM = LAM.map(Math.log);

// ---- cheap trigonometry in turns, identical on every device
const sinT = t => { t -= Math.floor(t + .5); const y = t * (8 - 16 * Math.abs(t)); return y * (.775 + .225 * Math.abs(y)); };
/** Stripes of wavelength lam across the unit vector c. Each lattice cell carries its own stripe set; where neighbours
 *  disagree the stripes fork and merge, as gullies and dune crests do. Phases are 0 or 1/2, so c and -c give the same stripes:
 *  nothing tears along a ridge, where the slope turns round. Fills sC, sS (cosine, sine) and returns coherence 0..1. */
let sC = 0, sS = 0;
function stripes(px, py, pz, cx, cy, cz, lam, size, seed) {
  const k = 1 / size, X = px * k, Y = py * k, Z = pz * k, ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z), fx = X - ix, fy = Y - iy, fz = Z - iz, q = size / lam;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz); let C = 0, S = 0;
  for (let o = 0; o < 8; o++) {
    const a = o & 1, b = o >> 1 & 1, c = o >> 2, wt = (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); if (wt < .004) continue;
const h = hash(ix + a, iy + b, iz + c, seed), t = ((fx - a - (h & 255) / 320 + .4) * cx + (fy - b - (h >>> 8 & 255) / 320 + .4) * cy + (fz - c - (h >>> 16 & 255) / 320 + .4) * cz) * q + (h >>> 24 & 1) * .5; S += wt * sinT(t); C += wt * sinT(t + .25);
  }
  const m = Math.sqrt(C * C + S * S), g = m > 1e-6 ? 1 / m : 0; sC = C * g; sS = S * g; return m;
}
/** One feature per lattice cell, at most .55 of a cell in radius. Finds the one this point is deepest inside:
 *  q.d distance / radius, q.r radius (m), q.x/y/z offset from its centre along the ground (m), q.id its random number. */
const q = { d: 9, d2: 9, r: 1, x: 0, y: 0, z: 0, id: 0 };
function feature(px, py, pz, n, lam, seed, rad, share, vary = .45) {
  const k = 1 / lam, X = px * k, Y = py * k, Z = pz * k, ix = Math.floor(X - .5), iy = Math.floor(Y - .5), iz = Math.floor(Z - .5); q.d = q.d2 = 9; const lim = share * 256;
  for (let o = 0; o < 8; o++) {
    const a = ix + (o & 1), b = iy + (o >> 1 & 1), c = iz + (o >> 2), h = hash(a, b, c, seed); if ((h & 255) >= lim) continue;
    let x = X - a - .25 - (h >>> 8 & 255) / 510, y = Y - b - .25 - (h >>> 16 & 255) / 510, z = Z - c - .25 - (h >>> 24) / 510; const up = x * n[0] + y * n[1] + z * n[2]; if (up > .5 || up < -.5) continue;
    x -= n[0] * up; y -= n[1] * up; z -= n[2] * up; const r = rad * (1 - vary * (h >>> 12 & 255) / 255), d = Math.sqrt(x * x + y * y + z * z) / r;
    if (d < q.d) { q.d2 = q.d; q.d = d; q.r = r * lam; q.x = x * lam; q.y = y * lam; q.z = z * lam; q.id = h; } else if (d < q.d2) q.d2 = d;
  }
  return q.d;
}
const R1 = k => (hash(q.id, k) & 0xffff) / 65536;
/** membership of x in [a, b] with soft shoulders, on a log scale for relief */
const inside = (x, r, s) => r ? smooth(r[0] - s, r[0] + s, x) * smooth(r[1] + s, r[1] - s, x) : 1;
const insideLog = (x, r) => r ? (r[0] <= 0 ? 1 : smooth(r[0] / 1.35, r[0] * 1.35, x)) * smooth(r[1] * 1.35, r[1] / 1.35, x) : 1;

// blended numbers, in the order they sit in a node
const NUM = ['amplitude', 'floor', 'hurst', 'ridged', 'hetero', 'limit', 'carve', 'spacing_m', 'soil', 'soil_m', 'trough', 'flat', 'sand']; // then the coast and the place
export const P = { amp: 0, floor: 1, hurst: 2, ridged: 3, hetero: 4, limit: 5, carve: 6, spacing: 7, soil: 8, soilm: 9, trough: 10, flat: 11, sand: 12, wiggle: 13, cliff: 14, beach: 15, csand: 16, relief: 17, rough: 18, tr: 19, tg: 20, tb: 21, ice: 22, gx: 23, gy: 24, gz: 25, W: 26 };
const mergeInto = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] ? mergeInto(o[k], b[k]) : b[k]; return o; };

const TOP = 700, SPUR = 1.45, DIRS = 16, APRON = 450; // metres around a summit that rise with it; ridges reach SPUR times as far; directions looked at

/** near a surveyed summit nothing may overtop it: what stands above the cap keeps a sixth of its excess */
export const under = (h, cap) => h > cap ? cap + (h - cap) / 6 : h;

export class Landforms {
  constructor(tree, base) {
    const g = tree.spheres.geosphere, LF = g.landforms; this.base = base; this.ice = tree.spheres.cryosphere.ice; this.rocks = Object.entries(g.rocks).map(([id, r], i) => ({ id, i, ...r }));
    const rid = Object.fromEntries(this.rocks.map(r => [r.id, r.i])); this.reef = LF.reef; this.sea = LF.sea_floor; this.volc = ['stratovolcano', 'shield_volcano', 'caldera', 'cinder_cone'].map(k => LF[k]);
    const kind = { stratovolcano: 0, shield_volcano: 1, caldera: 2, cinder_cone: 3 };
    this.known = Object.values(g.named_rocks || {}).map(r => ({ ...r, n: normal(r.at[0], r.at[1]), lat: r.at[0], lon: r.at[1], east: 111320 * Math.cos(r.at[0] * RAD), reach: Math.max(...r.rings[0].slice(1)) + APRON }));
    this.F = []; this.coasts = []; this.zoneForm = [];
    const add = (id, f, zone = -1) => { const w = f.when, o = { id, f, zone, seed: hash(this.F.length, 77) & 0xffff, weight: zone >= 0 ? 7 : f.weight, rock: w.rock ? this.rocks.map(r => w.rock.includes(r.id) ? 1 : 0) : null, w, volcano: w.volcano ? kind[id] : -1, v: NUM.map(k => k === 'spacing_m' || k === 'soil_m' ? Math.log(f[k] || 100) : f[k] || 0) };
      if (f.strata) o.beds = table(f.strata.beds); o.sharp = !!(f.bumps || f.pits || f.strata || f.cirques || f.lava || f.cones || f.polygons || f.ridges || f.barchan || f.stars || f.drumlin || f.lakes || f.terraces || f.paint); return o; };
    for (const [id, f] of Object.entries(LF)) { if (f.when.sea) continue; if (f.when.coast) { this.coasts.push(add(id, f)); continue; } if (!f.when.zone) this.F.push(add(id, f)); }
    Object.entries(g.zones).forEach(([id, z], i) => { const { form, is_a, ...own } = z, o = add(form, mergeInto(LF[form], own), i + 1); o.zoneId = id; this.zoneForm[i + 1] = this.F.length; this.F.push(o); });
    this.size = P.W + this.F.length; this.rw = new Float64Array(16); this.zw = new Float64Array(this.F.length + 1); this.out = { h: 0, tr: 1, tg: 1, tb: 1, r: 0, g: 0, b: 0, paint: 0, sand: 0, lake: null, ice: 0, wet: 0 };
    this.all = this.F.map((_, i) => i); // forms to look at; a chunk narrows this down
  }
  // ---- the real map, sharpened by things whose exact place is known: volcanoes and reefs
  /** known objects within reach of a point (unit direction c, radius rad in metres) */
  near(c, rad, src) {
    const b = this.base, V = [], R = []; if (!b.volcanoes) return null; const K = this.known.filter(r => Math.hypot(r.n[0] - c[0], r.n[1] - c[1], r.n[2] - c[2]) * A < rad + r.reach);
    for (const v of b.volcanoes) { const reach = this.volc[v.kind].edifice.reach_m, d = Math.hypot(v.n[0] - c[0], v.n[1] - c[1], v.n[2] - c[2]) * A; if (d < rad + reach) { let o = v; if (v.foot === undefined) { let s = 0; const k = .7 * reach / 111320; for (let i = 0; i < 6; i++) s += b.height(v.lat + k * Math.sin(i * 1.0472), v.lon + k * Math.cos(i * 1.0472) / Math.cos(v.lat * RAD)); v.foot = s / 6; } if (v.h - o.foot > 40) V.push(o); } }
    const reach = this.reef.crest_m + 900; for (const r of b.reefs) if (Math.hypot(r.c[0] - c[0], r.c[1] - c[1], r.c[2] - c[2]) * A < rad + r.r + reach) R.push(r);
    return V.length || R.length || K.length ? { V, R, S: [], K } : null;
  }
  /** adds the surveyed summits of a tile that lie within reach. Each is raised by what the map lacks right there. */
  tops(near, t, c, rad) {
    if (!t.fine || t.far) return near; for (const s of t.summits) if (Math.hypot(s.n[0] - c[0], s.n[1] - c[1], s.n[2] - c[2]) * A < rad + TOP * SPUR + s.crater) { near ||= { V: [], R: [], S: [], K: [] }; if (s.t !== t) { s.t = t; s.k = s.h - t.height(s.lat, s.lon); if (!s.crater) this.spurs(s, t); } near.S.push(s); } return near;
  }
  /** Which way do the ridges of a summit run? Read from the map: the ground 600 and 1100 m away, in 16 directions, says where it stays high. s.R: how far the lift reaches in each */
  spurs(s, t) {
    const c = Math.cos(s.lat * RAD), z = new Float64Array(DIRS), H = (r, a) => t.height(s.lat + r * Math.cos(a) / 111320, s.lon + r * Math.sin(a) / (111320 * c)); let lo = 1e9, hi = -1e9, m = 0; s.e = [-s.n[1] / c, s.n[0] / c]; s.R = new Float64Array(DIRS);
    for (let i = 0; i < DIRS; i++) { const a = i / DIRS * 6.283185307179586; z[i] = H(600, a) * .6 + H(1100, a) * .4; m += z[i] / DIRS; }
    const id = hash(Math.round(s.lat * 1e4), Math.round(s.lon * 1e4), 5), arms = 3 + (id & 1), f0 = (id >>> 8 & 255) / 256; for (let i = 0; i < DIRS; i++) { const near = (z[(i + 1) % DIRS] + z[(i + DIRS - 1) % DIRS]) / 2; z[i] = (z[i] - m) * .5 + (z[i] - near) * 1.6 + Math.max(20, .12 * (s.h - m)) * sinT(i / DIRS * arms + f0); lo = Math.min(lo, z[i]); hi = Math.max(hi, z[i]); }
    for (let i = 0; i < DIRS; i++) { const q = (z[i] - lo) / (hi - lo || 1); s.R[i] = TOP * lerp(.5, SPUR, q * q); }
  }
  /** map height with summits, cones, craters and reefs put in. Sets this.vol (0..1) and this.vk (kind) for node(), this.peak (1 on a surveyed summit), this.cap (nothing near a summit stands higher). t: the map tile, if any */
  sharpen(h, n, near, t) {
    this.vol = 0; this.onReef = 0; this.peak = 0; this.cap = 1e9; if (!near) return h; const fine = !!(t && t.fine && !t.far); let cap = -1e9, dn = 1e9;
    for (const s of near.S) { if (s.t !== t || !fine) continue; const d = Math.hypot(s.n[0] - n[0], s.n[1] - n[1], s.n[2] - n[2]) * A, rc = s.crater, e = d - rc; if (e >= (rc ? TOP : TOP * SPUR)) continue;
      if (rc) { const rim = s.h + 12 * value(n[0] * A / 260, n[1] * A / 260, n[2] * A / 260) * Math.min(1, rc / 200) - 12; h = e > 0 ? lerp(rim, h, smooth(0, TOP, e)) : rim - .6 * rc * Math.min(1, 1.35 * (1 - (d / rc) ** 2)); this.peak = Math.max(this.peak, smooth(360, 60, Math.abs(e))); continue; }
      const c = Math.sqrt(1 - s.n[2] * s.n[2]), x = (n[0] * s.e[0] + n[1] * s.e[1]) * A, y = (n[2] * c - (n[0] * s.n[0] + n[1] * s.n[1]) * s.n[2] / c) * A, a = (Math.atan2(x, y) / 6.283185307179586 + 1) * DIRS, i = Math.floor(a), f = a - i, r = lerp(s.R[i % DIRS], s.R[(i + 1) % DIRS], f), q = d / r;
      if (q < 1) h += s.k * (1 - q) ** 1.5; this.peak = Math.max(this.peak, 1 - d / 200); cap = Math.max(cap, s.h - .3 * d - 600 * smooth(TOP, TOP * SPUR, d)); dn = Math.min(dn, d); }
    if (dn < 1e9) { this.cap = cap += 900 * smooth(400, TOP * SPUR, dn); h = under(h, cap); }
    for (const v of near.V) { const e = this.volc[v.kind].edifice, d = Math.hypot(v.n[0] - n[0], v.n[1] - n[1], v.n[2] - n[2]) * A, q = d / e.reach_m; if (q >= 1) continue; if (fine) { const w = smooth(1, .35, q); if (w > this.vol) { this.vol = w; this.vk = v.kind; } continue; } // measured cones need no help
      const H = v.h - v.foot, w = 1 - smooth(.35, 1, q), rc = Math.min(e.crater * H * .9, e.reach_m * .3), c = v.foot + (H + rc * e.steep * H / e.reach_m * .9) * Math.pow(1 - q, e.steep); let y = Math.min(c, v.h + 20);
      if (d < rc * 1.25) { const rim = v.h + 12 * value(n[0] * A / 260, n[1] * A / 260, n[2] * A / 260) * Math.min(1, rc / 200); y = Math.min(rim, c); if (d < rc) y = rim - e.bowl * rc * Math.min(1, 1.35 * (1 - (d / rc) ** 2)); }
      h = lerp(h, y, w); if (w > this.vol) { this.vol = w; this.vk = v.kind; } }
    for (const r of near.K) h = this.monolith(r, h, n);
    if (h < 0 && near.R.length) { const f = this.reef, px = n[0] * A, py = n[1] * A, pz = n[2] * A, wob = value(px / 1500, py / 1500, pz / 1500) * 420 + value(px / 330, py / 330, pz / 330) * 90; let best = 1e9, ins = false;
      for (const r of near.R) { if (Math.hypot(r.c[0] - n[0], r.c[1] - n[1], r.c[2] - n[2]) * A > r.r + 2600) continue; const k = r.n[0] * n[0] + r.n[1] * n[1] + r.n[2] * n[2], x = (r.e[0] * n[0] + r.e[1] * n[1]) / k * A, y = (r.u[0] * n[0] + r.u[1] * n[1] + r.u[2] * n[2]) / k * A, p = r.p; let odd = false;
        for (let i = 2; i < p.length + (r.closed ? 2 : 0); i += 2) { const j = i % p.length, ax = p[i - 2], ay = p[i - 1], bx = p[j], by = p[j + 1], ex = bx - ax, ey = by - ay, s = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1), d = Math.hypot(x - ax - ex * s, y - ay - ey * s); if (d < best) best = d; if (r.closed && (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd; }
        if (odd) ins = true; }
      if (best < 1e8 || ins) { const half = f.crest_m / 2, d = Math.max(0, best + wob * .45 - half), side = ins ? 1 : 0; let y = ins ? -Math.min(f.lagoon_m, f.flat_depth_m + d * .05) : -f.flat_depth_m - d * f.wall;
        if (d <= 0) { const is = value(px / f.islet.length_m + 9, py / f.islet.length_m, pz / f.islet.length_m) + .25 * value(px / 240, py / 240, pz / 240) - .30 + f.islet.share * .6, rim = smooth(half * 1.05, half * .25, best + wob * .45); y += (f.islet.height_m + f.flat_depth_m) * smooth(0, .14, is) * rim; }
        if (y > h) { this.onReef = y > -2.5 ? 1 : .5; h = y; } } }
    return h;
  }
  /** a famous rock drawn as rings around its middle (data/geosphere/named_rocks.yaml); around its foot the map goes down to the ground the rock stands on */
  monolith(r, h, n) {
    const y = (Math.asin(n[2]) / RAD - r.lat) * 111320, x = (Math.atan2(n[1], n[0]) / RAD - r.lon) * r.east, d = Math.hypot(x, y); if (d >= r.reach) return h;
    const a = ((Math.atan2(x, y) / 6.283185307179586 + 1) % 1) * 24, i = a | 0, j = (i + 1) % 24, f = a - i, at = q => q[i + 1] + (q[j + 1] - q[i + 1]) * f, ground = r.ground[i] + (r.ground[j] - r.ground[i]) * f, Q = r.rings, R0 = at(Q[0]);
    this.cap = 1e9; this.peak = Math.max(this.peak, smooth(APRON, 60, d - R0)); /* a measured rock keeps its shape */ if (d > R0) return d < R0 + 30 ? lerp(Q[0][0], ground, (d - R0) / 30) : lerp(ground, h, smooth(30, APRON, d - R0));
    let o = R0, z = Q[0][0]; for (let k = 1; k < Q.length; k++) { const e = at(Q[k]); if (d > e) return lerp(Q[k][0], z, (d - e) / (o - e)); o = e; z = Q[k][0]; } return r.h < 0 ? z : r.top - (r.top - z) * (d / o) ** 2;
  }
  // ---- 1. which forms apply
  /** o: Float64Array(size) to fill. k: {lat, lon, n, h, gx, gy, gz (map slope, 3D), relief0, relief, dry, warm, glacier, level, vol, vk} */
  node(o, at, k) {
    const b = this.base, F = this.F, n = k.n, rw = this.rw, w1 = value(n[0] * 230, n[1] * 230, n[2] * 230) * 5.5 + value(n[0] * 900, n[1] * 900, n[2] * 900) * 1.6, w2 = value(n[0] * 230 + 7, n[1] * 230, n[2] * 230) * 5.5 + value(n[0] * 900, n[1] * 900 + 7, n[2] * 900) * 1.6;
    rw.fill(0); let iced = 0, zid = 0, zwt = 0; const ZI = this._zi || (this._zi = [0, 0, 0, 0]), ZW = this._zw || (this._zw = [0, 0, 0, 0]);
    if (b.rock) for (let pass = 0; pass < 2; pass++) { const s = pass ? .16 : 1, x = (k.lon + 180) * 10 - .5 + w1 * s, y = clamp((90 - k.lat) * 10 - .5 + w2 * s, 0, 1798.99), x0 = Math.floor(x), y0 = y | 0, fx = x - x0, fy = y - y0;
      for (let c = 0; c < 4; c++) { const wt = (c & 1 ? fx : 1 - fx) * (c >> 1 ? fy : 1 - fy), i = (y0 + (c >> 1)) * 3600 + ((x0 + (c & 1)) % 3600 + 3600) % 3600; if (pass) { ZI[c] = b.zone[i]; ZW[c] = wt; } else { const r = b.rock[i]; rw[r & 15] += wt; if (r & 16) iced += wt; } } }
    else rw[0] = 1;
    let sum = 0; const W = at + P.W, ground = k.level === null || k.h > k.level - 2, slope = Math.sqrt(k.gx * k.gx + k.gy * k.gy + k.gz * k.gz);
    for (let i = 0; i < F.length; i++) { const f = F[i], w = f.w; let v = 0;
      if (f.zone >= 0) { for (let c = 0; c < 4; c++) if (ZI[c] === f.zone) v += ZW[c]; if (v > 0) { v = smooth(.05, .75, v) * f.weight; if (f.f.sand || f.f.flat) v *= smooth(.19, .06, slope); } } // sand and salt lie on flat ground
      else if (f.volcano >= 0) v = k.vol > 0 && k.vk === f.volcano ? smooth(.0, .5, k.vol) * f.weight : 0;
      else { v = f.weight; if (f.rock) { let r = 0; for (let c = 0; c < f.rock.length; c++) if (f.rock[c]) r += rw[c]; v *= r * r; } if (v > 0) { v *= insideLog(k.relief0, w.relief); if (w.dry) v *= inside(k.dry, w.dry, .12); if (w.warm) v *= inside(k.warm, w.warm, 1.5); if (w.iced) v *= smooth(.2, .8, iced); } }
      o[W + i] = v; sum += v; }
    if (!(sum > 0)) { o[W] = 1; sum = 1; } const s = 1 / sum; for (let j = 0; j < NUM.length; j++) o[at + j] = 0;
    for (let i = 0; i < F.length; i++) { const v = o[W + i] *= s; if (v > 0) { const p = F[i].v; for (let j = 0; j < p.length; j++) o[at + j] += v * p[j]; } }
    for (let j = P.wiggle; j <= P.csand; j++) o[at + j] = 0; sum = 1e-6; for (const f of this.coasts) { const w = f.w; let v = f.weight; if (f.rock) { let r = 0; for (let c = 0; c < f.rock.length; c++) if (f.rock[c]) r += rw[c]; v *= r; } v *= insideLog(k.relief0, w.relief); if (w.iced) v *= smooth(.2, .8, iced); if (v <= 0) continue; sum += v; const c = f.f; o[at + P.wiggle] += v * c.wiggle; o[at + P.cliff] += v * c.cliff_m; o[at + P.beach] += v * c.beach_m; o[at + P.csand] += v * c.sand; }
    for (let j = P.wiggle; j <= P.csand; j++) o[at + j] /= sum;
    let tr = 0, tg = 0, tb = 0, ro = 0; for (const r of this.rocks) { const v = rw[r.i]; tr += v * r.tint[0]; tg += v * r.tint[1]; tb += v * r.tint[2]; ro += v * r.rough; } o[at + P.tr] = tr; o[at + P.tg] = tg; o[at + P.tb] = tb; o[at + P.rough] = ro;
    o[at + P.relief] = k.relief; o[at + P.gx] = k.gx; o[at + P.gy] = k.gy; o[at + P.gz] = k.gz;
    // ice: the share of a cell under ice goes to its highest ground first; hollows are favoured later, once they exist
    const g = k.glacier, z = (k.h - k.h0) / Math.max(40, k.relief0); o[at + P.ice] = g <= 0 ? -1 : g > .97 ? 1 : g * 1.2 - clamp(.56 - z * .42 + value(n[0] * 5000, n[1] * 5000, n[2] * 5000) * .3, 0, 1) - .18 - .5 * smooth(8, 13, k.warm);
    return o;
  }
  // ---- 2. noise and drainage
  /** Run rungs i0..i1 of the ladder. grid: sample spacing here; crests are rounded to what it can carry. S: [height, slope x, y, z, roughness weight, valley depth -1..1, big shapes only]. */
  octaves(S, o, at, px, py, pz, n, i0, i1, cell, lam0, damp, grid = cell) {
    const hurst = o[at + P.hurst], ridged = o[at + P.ridged], hetero = o[at + P.hetero], limit = o[at + P.limit] * 1.6, carve = o[at + P.carve], lsp = o[at + P.spacing], soil = o[at + P.soil], lsoil = o[at + P.soilm], trough = o[at + P.trough], U = Math.max(0, trough), V = Math.max(0, -trough);
    const amp0 = (o[at + P.amp] * o[at + P.relief] + o[at + P.floor]) * damp; let h = S[0], sx = S[1], sy = S[2], sz = S[3], w = S[4], val = S[5]; const n0 = n[0], n1 = n[1], n2 = n[2]; if (amp0 <= 0) return; const typ = Math.min(.5, o[at + P.relief] / 1500);
    for (let i = i0; i < i1; i++) {
      const lam = LAM[i]; if (lam <= cell * 2) break; const rib = lam0 === L1 && i === RIB; if (lam > lam0 && !rib) continue; const ll = LLAM[i], k = 1 / lam, fade = Math.min(1, lam / (cell * 2) - 1), s2 = sx * sx + sy * sy + sz * sz, sl = Math.sqrt(s2);
      let a = amp0 * Math.exp(-hurst * i * LN) * fade; if (rib) a *= .75 * smooth(.38, .8, sl); if (ll < lsoil) a *= Math.exp((ll - lsoil) * soil * (1 - .8 * smooth(.6, .95, sl))); if (a < .004) continue;
      const e = 1 / (1 + limit * s2), r = Math.max(typ, i && LAM[i - 1] < lam0 ? Math.min(.8, amp0 * Math.exp(-hurst * (i - 1) * LN) * 4.5 / LAM[i - 1]) : 0), c = carve > 0 ? carve * smooth(.35, -.35, ll - lsp) * smooth(.01 + .06 * r, .06 + .4 * r, sl) : 0; let dh = 0;
      if (c > .02) { // gullies: stripes that run down the slope, forking off the larger ones already there
        const il = 1 / sl, cx = (n1 * sz - n2 * sy) * il, cy = (n2 * sx - n0 * sz) * il, cz = (n0 * sy - n1 * sx) * il, m = stripes(px, py, pz, cx, cy, cz, lam, lam * 1.05, i * 31 + 5), C = sC, co = smooth(.03, .4, m);
        // The slope handed on is that of the plain cosine: it dies away on crests and in valley floors, where direction is undefined.
        // cross-section: blend of a cosine, a U with sharp crests and a V with round crests
        const E = 1.01 + 14 * (grid * k) ** 2, p1 = Math.sqrt((E - C) * .5), p2 = Math.sqrt((E + C) * .5), y = C * (1 - U - V) + U * (1.3 - 2 * p1) + V * (2 * p2 - 1.3);
        const b = a * c * co * 1.7 * Math.min(1, Math.exp((ll - lsp) * .28)) * e * (1 - .55 * Math.abs(val) * (i > i0 || i0 ? 1 : 0)); h += b * y; dh = -b * sS * 6.2832 * k * .55; sx += dh * cx; sy += dh * cy; sz += dh * cz; val = lerp(val, y, .6 * c * co);
      }
      const nz = 1 - c; if (nz > .06) { const f = i * 17.31; let v = noise(px * k + f, py * k - f, pz * k + f * .5), s = 1; const g1 = N[1], g2 = N[2], g3 = N[3], rn = g1 * n0 + g2 * n1 + g3 * n2; if (ridged > 0 && i < 9) { const r = Math.sqrt(v * v + (grid * k) ** 2); s = lerp(1, -2 * v / Math.sqrt(v * v + .03), ridged); v = lerp(v, .45 - 2 * r, ridged); }
        const b = a * nz * w * e * 2.4; h += b * v; const t = b * s * k * .55; sx += (g1 - rn * n0) * t; sy += (g2 - rn * n1) * t; sz += (g3 - rn * n2) * t; w = clamp(w * lerp(1, .86 + 1.15 * v, hetero), .3, 1.5); }
      if (lam > 900) S[6] = h;
    }
    S[0] = h; S[1] = sx; S[2] = sy; S[3] = sz; S[4] = w; S[5] = val;
  }
  // ---- 3. forms with sharp edges
  /** base: map height, S: state after all rungs. Returns this.out: height plus colour hints. real: streamed 30 m data already shows big forms. */
  /** map: spacing in metres of the bundled heights where they are fine (0 = one minute): hills it can show are not invented again, see big(L).
   *  real: spacing in metres of the streamed height (0 = bundled map). seen(L): how much of a feature of size L that data cannot show. */
  finish(S, o, at, px, py, pz, n, lat, lon, base, level, cell, real, own = 1, map = 0) {
    const big = L => map ? smooth(4 * map, 2 * map, L) : 1, seen = L => real ? smooth(8 * real, 3 * real, L) : 1, out = this.out, F = this.F, W = at + P.W, sl0 = Math.sqrt(S[1] * S[1] + S[2] * S[2] + S[3] * S[3]); let h = base + S[0]; out.paint = 0; out.sand = o[at + P.sand]; out.lake = null; out.ice = 0; let tr = lerp(1, o[at + P.tr], smooth(.15, .5, sl0)), tg = lerp(1, o[at + P.tg], smooth(.15, .5, sl0)), tb = lerp(1, o[at + P.tb], smooth(.15, .5, sl0));
    const rel0 = level === null ? 1e4 : base - level, wet = rel0 < -1, flat = o[at + P.flat]; own *= smooth(-1, 7, rel0); /* hills do not end in a wall at the waterline */ if (flat > 0) h = lerp(h, base, smooth(.2, .8, flat));
    if (!wet && own > 0) for (const i of this.all) { const w = o[W + i] * own; if (w < .02) continue; const g = F[i], f = g.f, seed = g.seed; let t;
      if ((t = f.cirques) && cell < t.spacing_m / 5 && !real) { const d = feature(px, py, pz, n, t.spacing_m, seed, t.radius, t.share); if (d < 1) { const up = sl0 > .01 ? (q.x * S[1] + q.y * S[2] + q.z * S[3]) / (sl0 * q.r * Math.max(d, .15)) : 0; h -= w * big(t.spacing_m) * t.depth_m * smooth(.12, .4, sl0) * lerp(smooth(1, 0, d), smooth(1, .62, d), clamp(up * .7 + .4, 0, 1)); } }
      if ((t = f.bumps) && cell < t.spacing_m * t.radius && !real) { const clump = t.clump_m ? smooth(-.22, .10, value(px / t.clump_m, py / t.clump_m, pz / t.clump_m)) : 1; if (clump > 0) { let d = feature(px, py, pz, n, t.spacing_m, seed, t.radius, t.share); if (d < 1.2) { if (t.rough) d += (value(px * 3 / t.spacing_m, py * 3 / t.spacing_m, pz * 3 / t.spacing_m) * .32 + value(px * 10 / t.spacing_m, py * 10 / t.spacing_m, pz * 10 / t.spacing_m) * .10) * t.rough;
        if (d < 1) { const e = 1 - d, wall = Math.min(1, e / t.wall), y = (t.talus ? wall * t.talus + (1 - t.talus) * smooth(.62, .85, wall) : wall * wall * (3 - 2 * wall)) * (1 - t.top) + t.top * e * (1.35 - .35 * e), H = t.height_m * (.45 + .55 * R1(3)) * big(2 * q.r); h += w * Math.sqrt(clump) * H * y; const m = w * smooth(0, .12, e); tr *= lerp(1, t.tint[0], m); tg *= lerp(1, t.tint[1], m); tb *= lerp(1, t.tint[2], m); } } } }
      if ((t = f.pits) && cell < t.spacing_m / 6 && sl0 < .35) { const d = feature(px, py, pz, n, t.spacing_m, seed + 1, t.radius, t.share); if (d < 1) h -= w * t.depth_m * (.4 + .6 * R1(4)) * (1 - d * d) * (1 - d * d) * smooth(.35, .15, sl0) * seen(t.spacing_m); }
      if ((t = f.lava) && cell < 60) { const m = w * smooth(-.25, .05, value(px / 7000, py / 7000, pz / 7000) + t.share - .5); if (m > .01) { const v = value(px / 1400, py / 1400, pz / 1400) * 5 + value(px / 240, py / 240, pz / 240) * .55, l = Math.floor(v), e = v - l; h += m * t.lobe_m * seen(240) * (l * .25 + smooth(0, .05, e)); if (cell < 12) h += m * t.hummock_m * (seen(31) * (.6 - 1.7 * Math.abs(value(px / 31, py / 31, pz / 31))) + (cell < 3 ? seen(7) * .5 * value(px / 7, py / 7, pz / 7) : 0)); const k = 1 - .62 * m; tr *= k; tg *= k; tb *= k * 1.02; } }
      if ((t = f.cones) && cell < t.width_m / 4 && !real) { const d = feature(px, py, pz, n, t.spacing_m, seed + 2, t.width_m / t.spacing_m * .5, t.share); if (d < 1) { const H = .36 * q.r, rc = .42; h += w * big(2 * q.r) * (d > rc ? H * (1 - d) / (1 - rc) : H * (.62 + .38 * (d / rc) ** 2)); const m = w * smooth(1, .85, d); tr *= lerp(1, t.tint[0], m); tg *= lerp(1, t.tint[1], m); tb *= lerp(1, t.tint[2], m); } }
      if ((t = f.drumlin) && cell < t.width_m / 4 && !real) { const d = feature(px, py, pz, n, t.spacing_m, seed + 3, .54, t.share, 0); if (d < 1) { const az = 3.4 + value(n[0] * 14, n[1] * 14, n[2] * 14) * 2.6, c = Math.hypot(n[0], n[1]) || 1, E = (-n[1] * q.x + n[0] * q.y) / c, Nn = q.z * c - (n[0] * q.x + n[1] * q.y) * n[2] / c, sa = Math.sin(az), ca = Math.cos(az), a = (E * sa + Nn * ca) / t.length_m * 2, b = (E * ca - Nn * sa) / t.width_m * 2, k = 1 - (a > 0 ? a * a : a * a * 1.3) - b * b * (1 + .4 * a); if (k > 0) h += w * t.height_m * (.5 + .5 * R1(5)) * k * k; } }
      if ((t = f.ridges) && cell < t.spacing_m / 5) { const k = seen(t.spacing_m); if (k > 0) h += w * k * this.dune(t, px, py, pz, n, cell, seed); }
      if ((t = f.barchan) && cell < t.spacing_m / 8 && !real) { const d = feature(px, py, pz, n, t.spacing_m, seed + 4, .55, t.share * smooth(-.4, .15, value(px / 9000, py / 9000, pz / 9000) + .1)); if (d < 1) { const [a, b] = this.wind(n, t.wind), s = q.r * .62, x = a / s, y = b / s, rev = t.reversed ? -1 : 1, H = t.height_m * q.r / (.55 * t.spacing_m) * Math.max(0, 1 - y * y * 1.25), xc = rev > 0 ? .02 + .85 * y * y : .55 - 1.25 * y * y, z = x < xc ? H * (1 - ((xc - x) / 1.05) ** 2) : H - (x - xc) * s * .62; if (z > 0) { h += w * z; } } }
      if ((t = f.stars) && cell < t.spacing_m / 8 && !real) { const d = feature(px, py, pz, n, t.spacing_m, seed + 5, .55, t.share, .4); if (d < 1) { const [a, b] = this.wind(n, 0), arms = 3 + (R1(6) * 3 | 0), th = Math.atan2(b, a) / 6.28318 * arms + R1(7) + .22 * d + .12 * value(px / 300, py / 300, pz / 300), rr = 1 - 2 * Math.abs(th - Math.floor(th + .5)), e = 1 - d; h += w * t.height_m * (.5 + .5 * R1(8)) * Math.max(0, Math.min(e * (1 + .4 * e) * (.12 + .88 * rr ** (1 + 1.4 * d)), 1)); } if (cell < 25) h += w * .06 * t.height_m * (1 - 2 * Math.abs(value(px / 170, py / 170, pz / 170))); }
      if ((t = f.polygons) && cell < t.size_m / 3.5) { feature(px, py, pz, n, t.size_m, seed + 6, 1, 1, 0); const e = (q.d2 - q.d) * t.size_m, m = w * smooth(2.2, .3, e) * smooth(.06, .02, sl0 * .3); h -= m * t.trough_m * seen(t.size_m); const k = lerp(1, t.tint, m); tr *= k; tg *= k; tb *= k; }
      if (f.paint) { const m = w * smooth(.4, .7, w); out.r = f.paint[0]; out.g = f.paint[1]; out.b = f.paint[2]; out.paint = Math.max(out.paint, m); if (cell < 1500) { const k = .92 + .3 * value(px / 900, py / 900, pz / 900); out.r *= k; out.g *= k; out.b *= k; } }
      if ((t = f.strata) && cell < 300 && !real) { const m = w * smooth(t.slope[0], t.slope[1], sl0) * (.8 + .5 * value(px / 2300, py / 2300, pz / 2300)); if (m > .01) { const B = g.beds, sh = value(px / 38000, py / 38000, pz / 38000) * B.Z * .45 + value(px / 1100, py / 1100, pz / 1100) * 9 + value(px / 190, py / 190, pz / 190) * 3, y = B.at(h + sh); h += (y - sh - h) * Math.min(1, m); const c = Math.min(1, m * 1.2) * smooth(400, 60, cell); tr *= lerp(1, B.r, c); tg *= lerp(1, B.g, c); tb *= lerp(1, B.b, c); } }
      if ((t = f.terraces) && cell < t.step_m * .8 && !(real && real < 8)) { const m = w * smooth(t.slope[0], t.slope[0] + .06, sl0) * smooth(t.slope[1], t.slope[1] - .15, sl0) * smooth(-.05, .1, value(px / 700, py / 700, pz / 700)); if (m > .01) { const v = h / t.step_m, l = Math.floor(v), e = v - l; h += (l + smooth(.55, 1, e) - v) * t.step_m * m * .85; } }
      if ((t = f.lakes) && !real && cell < 900 && w > .4 && rel0 > 3) { const k = smooth(.4, .6, w), sg = (o[at + P.amp] * o[at + P.relief] + o[at + P.floor]) * .62, g0 = Math.hypot(o[at + P.gx], o[at + P.gy], o[at + P.gz]), thr = -sg * (1.55 - 2.6 * t.fill) - sg * 6 * smooth(t.max_slope * .5, t.max_slope, g0) - sg * 4 * (1 - k); if (h - base < thr + 3) out.lake = base + thr; }
    }
    // glaciers: smooth, cracked where they steepen, striped with rubble along the flow
    let ice = o[at + P.ice]; if (ice > -.6 && !wet) { const G = this.ice.valley_glacier; ice = smooth(-.04, .10, ice - G.tongue * .5 * S[5] * (ice < .8 ? 1 : 0) * smooth(80, 320, o[at + P.relief]) - .10 * (sl0 > .7 ? 1 : 0)) * smooth(1.0, .62, sl0); if (map && ice > 0) { const s = Math.hypot(o[at + P.gx], o[at + P.gy], o[at + P.gz]); ice *= lerp(smooth(.58, .30, s), 1, smooth(260, 60, o[at + P.relief])); } // valley glaciers lie below about 25 degrees; steeper faces and the ridges between them stay rock under snow
      if (ice > .01) { const flat2 = smooth(260, 60, o[at + P.relief]); let y = base + S[6] * .8 + (S[0] - S[6]) * G.roughness; if (flat2 > .5) y = base + S[0] * this.ice.ice_sheet.damping; if (!real) h = lerp(h, y, ice); else h = base + S[0] * (1 - ice * .8); out.ice = ice; let dirt = 0, c = 1;
        const gx = o[at + P.gx], gy = o[at + P.gy], gz = o[at + P.gz], g = Math.sqrt(gx * gx + gy * gy + gz * gz); if (g > .01 && flat2 < .6) { const il = 1 / g, ax = gx * il, ay = gy * il, az = gz * il, cx = n[1] * az - n[2] * ay, cy = n[2] * ax - n[0] * az, cz = n[0] * ay - n[1] * ax;
          const M = G.moraine; if (cell < 160) { const m = stripes(px, py, pz, cx, cy, cz, M.spacing_m, M.spacing_m * 5, 901), v = smooth(1 - M.share * .7, 1, sC) * smooth(.1, .5, m) * smooth(.16, .06, g * .5) * smooth(-.3, .2, value(px / 5000, py / 5000, pz / 5000) + .1); h += ice * M.height_m * v * seen(M.spacing_m); dirt = v; }
          const K = G.crevasse; if (cell < K.spacing_m / 4) { const b = value(px / 420, py / 420, pz / 420) * .12, m = stripes(px, py, pz, ax, ay, az, K.spacing_m, K.spacing_m * 2.6, 902), op = smooth(K.slope[0], K.slope[1], g + b) * smooth(-.02, .16, b * 3 + value(px / 1900, py / 1900, pz / 1900)), v = smooth(.80 - .25 * op, 1, sC) * op * m; h -= ice * K.depth_m * v * seen(K.spacing_m); c = 1 - .35 * v; } }
        else if (cell < 40) h += value(px / 60, py / 14, pz / 30) * this.ice.ice_sheet.sastrugi_m * ice;
        if (ice > .3 && flat2 < .8) { out.paint = smooth(.3, .7, ice); for (let j = 0; j < 3; j++) out[j ? j > 1 ? 'b' : 'g' : 'r'] = lerp(G.albedo[j], M3(G, j), dirt * .85) * c; } } }
    out.tr = tr; out.tg = tg; out.tb = tb; out.h = h; out.sl = sl0;
    if (!real && level !== null && rel0 < 60 && rel0 > -60 && own > 0) this.coast(o, at, px, py, pz, base, level, cell, map ? .3 : 1);
    return out;
  }
  /** offset of the current feature along and across the wind (degrees it blows towards) */
  wind(n, az) { const c = Math.hypot(n[0], n[1]) || 1, E = (-n[1] * q.x + n[0] * q.y) / c, Nn = q.z * c - (n[0] * q.x + n[1] * q.y) * n[2] / c, a = az * RAD, s = Math.sin(a), k = Math.cos(a); return [E * s + Nn * k, E * k - Nn * s]; }
  /** long-crested dunes and yardangs: a flank facing the wind, a slip face behind the crest, flat ground between */
  dune(t, px, py, pz, n, cell, seed) {
    const c = Math.hypot(n[0], n[1]) || 1, a = (t.wind + (t.along ? 90 : 0)) * RAD, s = Math.sin(a), k = Math.cos(a), e0 = -n[1] / c, e1 = n[0] / c, x = e0 * s - n[0] * n[2] / c * k, y = e1 * s - n[1] * n[2] / c * k, z = c * k, L = t.spacing_m, big = value(px / (L * 3.1), py / (L * 3.1), pz / (L * 3.1));
    const wob = value(px / (L * .9), py / (L * .9), pz / (L * .9)) * L * (t.along ? .10 : .30), m = stripes(px + x * wob, py + y * wob, pz + z * wob, x, y, z, L, L * t.stretch, seed); let d = Math.atan2(sS, sC) / 6.28318 * L; // metres past the crest
    const H = t.height_m * (.72 + .8 * big) * smooth(.02, .45, m) * smooth(-.5 + t.mottle, -.2 + t.mottle, value(px / (L * 14), py / (L * 14), pz / (L * 14)) + .1); if (H <= 0) return 0;
    let u = H - Math.abs(d) * (d > 0 ? t.lee : t.stoss); u = u > 0 ? u : 0; const f = u / H; let h = H * f * lerp(f * (2 - f), 1, .55); const l2 = L / 7.3;
    if (t.minor && cell < l2 / 4) { const m2 = stripes(px, py, pz, t.along ? z * n[1] - y * n[2] : x, t.along ? x * n[2] - z * n[0] : y, t.along ? y * n[0] - x * n[1] : z, l2, l2 * 1.6, seed + 9), r = .5 + .5 * sC; h += t.minor * H * r * r * m2 * (.3 + .7 * f) * smooth(1, .8, f); }
    return h;
  }
  // ---- 4. the water's edge. The map only ramps gently through sea level; the profile is ours.
  coast(o, at, px, py, pz, base, level, cell, sway) { // sway: how freely the shore may wander, less where the map draws it well
    const out = this.out, near = smooth(26, 6, Math.abs(base - level)); if (near <= 0) return; const wg = o[at + P.wiggle]; let f = value(px / 3100, py / 3100, pz / 3100) * 1.6; if (cell < 400) f += value(px / 900, py / 900, pz / 900) * .8; if (cell < 120) f += value(px / 260, py / 260, pz / 260) * .32; if (cell < 30) f += value(px / 70, py / 70, pz / 70) * .11;
    const x0 = out.h - level, g0 = Math.hypot(o[at + P.gx], o[at + P.gy], o[at + P.gz]); let x = x0 + f * 2.4 * wg * near * sway; const bm = o[at + P.beach], cap = smooth(6, 45, o[at + P.relief]); if (x > 0) {
      const cl = Math.min(8 + 450 * g0, o[at + P.cliff] * cap * (.55 + 1.3 * Math.max(0, .35 + value(px / 1700, py / 1700, pz / 1700)))), rise = .06 + .5 * Math.max(0, value(px / 420, py / 420, pz / 420)), top = cl * smooth(0, rise, x), y = bm * smooth(0, .5, x) + .25 * x, b = Math.min(1, x / 2.5), z = lerp(y, x + bm * .5, b); const h2 = Math.max(z, top > x ? lerp(top, z, smooth(cl * .5, cl * 1.3, x)) : z); out.sand = Math.max(out.sand, o[at + P.csand] * smooth(1.0, .45, x) * near * (top > 6 ? 0 : 1)); if (top > 4) out.tr = out.tg = out.tb = 1; x = h2; }
    out.h = level + lerp(x0, x, near);
  }
}
const M3 = (G, j) => G.moraine.albedo[j];
/** Beds of rock as a map from smooth height to stepped height: hard beds take little of the smooth slope and stand steep. */
function table(beds) {
  const Z = beds.reduce((a, b) => a + b[0], 0), I = beds.reduce((a, b) => a + b[0] / b[1], 0), K = 512, y = new Float32Array(K + 1), c = new Uint8Array(K + 1), B = [...beds].reverse(); let i = 0, inp = 0, outp = 0;
  for (let k = 0; k <= K; k++) { const t = k / K * Z; while (i < B.length - 1 && t > inp + B[i][0] / B[i][1] / I * Z) { inp += B[i][0] / B[i][1] / I * Z; outp += B[i][0]; i++; } y[k] = outp + (t - inp) * B[i][1] * I / Z; c[k] = i; }
  const T = { Z, r: 1, g: 1, b: 1, at(h) { const v = h / Z, f = Math.floor(v), t = (v - f) * K, k = t | 0, e = t - k, a = y[k] + (y[k + 1] - y[k]) * e, b = B[c[k]]; T.r = b[2]; T.g = b[3]; T.b = b[4]; return f * Z + a; } }; return T;
}
