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
import { value, valueRow, noiseRow } from './noise.js';
export const L0 = 4200, LAC = 2.03, OCT = 14, LAM = [...Array(OCT)].map((_, i) => L0 / LAC ** i); 
export const L1 = 920; // where the map holds heights every 460 m, noise starts below the shortest wave they can show: the first rung is 502 m
const RIB = 2; // but the ribs and gullies of great rock faces are 1 km apart, and the map's cell means flatten them: this rung returns where the map is steeper than 21 degrees
const LN = Math.log(LAC), LLAM = LAM.map(Math.log);

// ---- cheap trigonometry in turns, identical on every device
const sinT = t => { t -= Math.floor(t + .5); const y = t * (8 - 16 * Math.abs(t)); return y * (.775 + .225 * Math.abs(y)); };
/** Stripes of wavelength lam across the unit vector c. Each lattice cell carries its own stripe set; where neighbours
 *  disagree the stripes fork and merge, as gullies and dune crests do. Phases are 0 or 1/2, so c and -c give the same stripes:
 *  nothing tears along a ridge, where the slope turns round. Fills sC, sS (cosine, sine) and returns coherence 0..1. */
/** What stripes() reads and writes. An array, because numbers handed to a function or kept in a variable of the module each cost a little object on the heap: 1 / size, size / lam, sine, cosine */
const ST = new Float64Array(4), SK = new Int32Array(256 * 4).fill(0x7fffffff), SV = new Float64Array(256 * 32); // the stripe sets of the cells used last: offset x, y, z and phase as a sign, for each of 8 corners
function stripeCell(s, ix, iy, iz, seed) { SK[s * 4] = ix; SK[s * 4 + 1] = iy; SK[s * 4 + 2] = iz; SK[s * 4 + 3] = seed; for (let o = 0, p = s * 32; o < 8; o++, p += 4) { const a = o & 1, b = o >> 1 & 1, c = o >> 2, h = hash(ix + a, iy + b, iz + c, seed); SV[p] = a + (h & 255) / 320 - .4; SV[p + 1] = b + (h >>> 8 & 255) / 320 - .4; SV[p + 2] = c + (h >>> 16 & 255) / 320 - .4; SV[p + 3] = h >>> 24 & 1 ? -1 : 1; } }
/** X: the point in cells of the pattern, C: the direction across the stripes, both at i * 3; q: cells a wave */
function comb(X, C, i, seed) {
  const x = X[i], y = X[i + 1], z = X[i + 2], cx = C[i], cy = C[i + 1], cz = C[i + 2], q = ST[1], ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, s = (ix & 7 | (iy & 7) << 3 | (iz & 3) << 6) ^ (seed & 255);
  if (SK[s * 4] !== ix || SK[s * 4 + 1] !== iy || SK[s * 4 + 2] !== iz || SK[s * 4 + 3] !== seed) stripeCell(s, ix, iy, iz, seed);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), at = fx * cx + fy * cy + fz * cz; let n = 0, si = 0, p = s * 32;
  for (let o = 0; o < 4; o++, p += 8) { const e = (o & 1 ? v : 1 - v) * (o > 1 ? w : 1 - w); if (e < .004) continue; // the cosine is the sine a quarter turn on
    let wt = (1 - u) * e; if (wt >= .004) { let t = (at - SV[p] * cx - SV[p + 1] * cy - SV[p + 2] * cz) * q; t -= Math.floor(t + .5); const a = Math.abs(t), g = a - .25, y = t * (8 - 16 * a), c = g * (16 * Math.abs(g) - 8); wt *= SV[p + 3]; si += wt * (y * (.775 + .225 * Math.abs(y))); n += wt * (c * (.775 + .225 * Math.abs(c))); }
    wt = u * e; if (wt >= .004) { let t = (at - SV[p + 4] * cx - SV[p + 5] * cy - SV[p + 6] * cz) * q; t -= Math.floor(t + .5); const a = Math.abs(t), g = a - .25, y = t * (8 - 16 * a), c = g * (16 * Math.abs(g) - 8); wt *= SV[p + 7]; si += wt * (y * (.775 + .225 * Math.abs(y))); n += wt * (c * (.775 + .225 * Math.abs(c))); } }
  ST[2] = si; ST[3] = n;
}
const SX = new Float64Array(3), SD = new Float64Array(3); let sC = 0, sS = 0;
function stripes(px, py, pz, cx, cy, cz, lam, size, seed) { const k = 1 / size; SX[0] = px * k; SX[1] = py * k; SX[2] = pz * k; SD[0] = cx; SD[1] = cy; SD[2] = cz; ST[1] = size / lam; comb(SX, SD, 0, seed); const S = ST[2], C = ST[3], m = Math.sqrt(C * C + S * S), g = m > 1e-6 ? 1 / m : 0; sC = C * g; sS = S * g; return m; }
/** One feature per lattice cell, at most .55 of a cell in radius. Finds the one this point is deepest inside:
 *  q.d distance / radius, q.r radius (m), q.x/y/z offset from its centre along the ground (m), q.id its random number. */
const q = { d: 9, d2: 9, r: 1, x: 0, y: 0, z: 0, id: 0 };
const FK = new Int32Array(256 * 5).fill(0x7fffffff), FN = new Uint8Array(256), FV = new Float64Array(256 * 40); // the features of the cells used last: middle x, y, z, radius, random number. tag: which kind of feature of which Landforms
function featureCell(s, ix, iy, iz, seed, tag, rad, share, vary) {
  FK[s * 5] = ix; FK[s * 5 + 1] = iy; FK[s * 5 + 2] = iz; FK[s * 5 + 3] = seed; FK[s * 5 + 4] = tag; const lim = share * 256; let n = 0, p = s * 40;
  for (let o = 0; o < 8; o++) { const a = o & 1, b = o >> 1 & 1, c = o >> 2, h = hash(ix + a, iy + b, iz + c, seed); if ((h & 255) >= lim) continue; FV[p] = a + .25 + (h >>> 8 & 255) / 510; FV[p + 1] = b + .25 + (h >>> 16 & 255) / 510; FV[p + 2] = c + .25 + (h >>> 24) / 510; FV[p + 3] = rad * (1 - vary * (h >>> 12 & 255) / 255); FV[p + 4] = h; p += 5; n++; } FN[s] = n;
}
function feature(px, py, pz, n0, n1, n2, lam, seed, tag, rad, share, vary = .45, fixed = true) {
  const k = 1 / lam, X = px * k, Y = py * k, Z = pz * k, ix = Math.floor(X - .5), iy = Math.floor(Y - .5), iz = Math.floor(Z - .5), s = (ix & 7 | (iy & 7) << 3 | (iz & 3) << 6) ^ (seed & 255); q.d = q.d2 = 9;
  if (FK[s * 5] !== ix || FK[s * 5 + 1] !== iy || FK[s * 5 + 2] !== iz || FK[s * 5 + 3] !== seed || FK[s * 5 + 4] !== tag || !fixed) featureCell(s, ix, iy, iz, seed, tag, rad, share, vary); // fixed: share is the same everywhere
  const fx = X - ix, fy = Y - iy, fz = Z - iz; for (let o = FN[s], p = s * 40; o > 0; o--, p += 5) {
    let x = fx - FV[p], y = fy - FV[p + 1], z = fz - FV[p + 2]; const up = x * n0 + y * n1 + z * n2; if (up > .5 || up < -.5) continue;
    x -= n0 * up; y -= n1 * up; z -= n2 * up; const r = FV[p + 3], d = Math.sqrt(x * x + y * y + z * z) / r;
    if (d < q.d) { q.d2 = q.d; q.d = d; q.r = r * lam; q.x = x * lam; q.y = y * lam; q.z = z * lam; q.id = FV[p + 4]; } else if (d < q.d2) q.d2 = d;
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

// ---- the row of points being worked on. All kernels share these arrays, so building a piece of ground makes no garbage
export const ROW = 136, SS = 14, QS = 10;
export const RU = new Float64Array(ROW * 3), RM = new Float64Array(ROW * 3); // unit vectors; the same in metres
/** state, SS numbers a point: height, slope x, y, z, roughness weight, valley depth -1..1, big shapes only, damping (in); then octaves()' own: amplitude, its share from rung to rung, the share left, least relief, what loose soil leaves of a rung, the same from rung to rung */
export const RS = new Float64Array(ROW * SS);
export const RB = new Float64Array(ROW), RW = new Float64Array(ROW), RO = new Float64Array(ROW); // in for finish()
/** out of finish(), QS numbers a point: height, sand, level of a lake (NaN: none), paint 0..1 and its r, g, b, tint r, g, b */
export const RQ = new Float64Array(ROW * QS);
const RA = new Float64Array(ROW), RC = new Float64Array(ROW), RL = new Float64Array(ROW), RE = new Float64Array(ROW), RN = new Float64Array(ROW * 4), ACT = new Int32Array(256), COL = new Int32Array(256), DOES = new Int32Array(256);
const CIRQUES = 1, BUMPS = 2, PITS = 4, LAVA = 8, CONES = 16, DRUMLIN = 32, RIDGES = 64, BARCHAN = 128, STARS = 256, POLYGONS = 512, PAINT = 1024, STRATA = 2048, TERRACES = 4096, LAKES = 8192;
/** noise for finish(): each kind is made for the whole row when the first point asks for it. Numbers 0..FORM are the coast's and the ice's, then 24 for every form */
const FORM = 8; let RV = null, RT = null, turn = 0, r0 = 0, r1 = 0, count = 0;
const nv = (id, k, f) => { if (RT[id] !== turn) { RT[id] = turn; valueRow(RM, r0, r1, f, 0, 0, 0, RV, id * ROW); } return RV[id * ROW + k]; };

const RG = new Float64Array(4), NEED = new Int32Array(2), RX = new Float64Array(ROW * 3), RD = new Float64Array(ROW * 3); // for octaves(): fade, 4.5 / the wave before, (grid / wave) squared, wave; the points that need noise
/** how large the synthetic ground is at each point; false if nowhere */
function share(O, at, sz, k0, k1, i0) {
  let any = false, was = NaN, g = 1; for (let k = k0, p = at + k0 * sz, s = k0 * SS; k < k1; k++, p += sz, s += SS) {
    const relief = O[p + P.relief], amp = (O[p + P.amp] * relief + O[p + P.floor]) * RS[s + 7], hurst = O[p + P.hurst]; RS[s + 8] = amp; if (amp > 0) any = true; if (hurst !== was) { was = hurst; g = Math.exp(-hurst * LN); }
    RS[s + 9] = g; RS[s + 10] = i0 > 1 ? Math.exp(-hurst * (i0 - 1) * LN) : 1; RS[s + 11] = relief < 750 ? relief / 1500 : .5; RS[s + 12] = 0; } return any;
}
/** how much of rung i each point takes (RA) and how much of that goes to gullies (RC), from its state so far */
function measure(O, at, sz, k0, k1, i, done, rib) {
  const ll = LLAM[i], fade = RG[0], per = RG[1]; let n0 = -1, n1 = 0, some = false, ws = NaN, wl = NaN, soft = 1, next = 1;
  for (let k = k0, p = at + k0 * sz, s = k0 * SS; k < k1; k++, p += sz, s += SS) {
    const gg = RS[s + 9], amp0 = RS[s + 8]; RA[k] = 0; if (!(amp0 > 0)) continue; let pw = RS[s + 10], prev = pw, so = RS[s + 12]; for (let j = done; j < i; j++) { prev = pw; pw *= gg; so *= RS[s + 13]; } RS[s + 10] = pw;
    const lsoil = O[p + P.soilm], soil = O[p + P.soil]; if (ll < lsoil && so === 0) { if (soil !== ws || lsoil !== wl) { ws = soil; wl = lsoil; soft = Math.exp((ll - lsoil) * soil); next = Math.exp(-LN * soil); } so = soft; RS[s + 13] = next; } RS[s + 12] = so;
    let a = amp0 * pw * fade; if (a < .004) continue; const sx = RS[s + 1], sy = RS[s + 2], sz2 = RS[s + 3], s2 = sx * sx + sy * sy + sz2 * sz2, sl = Math.sqrt(s2); if (rib) a *= .75 * smooth(.38, .8, sl);
    if (so > 0) { if (sl <= .6) a *= so; else a *= Math.exp((ll - lsoil) * soil * (1 - .8 * smooth(.6, .95, sl))); } if (a < .004) continue;
    const carve = O[p + P.carve]; let c = 0; if (carve > 0) { const d = ll - O[p + P.spacing]; if (d < .35) { const typ = RS[s + 11], v = amp0 * prev * per, r = v > typ ? v < .8 ? v : .8 > typ ? .8 : typ : typ, lo = .01 + .06 * r; if (sl > lo) { const hi = .06 + .4 * r; let t = (sl - lo) / (hi - lo); if (t > 1) t = 1; let u = (d - .35) / -.7; if (u > 1) u = 1; c = carve * (u * u * (3 - 2 * u)) * (t * t * (3 - 2 * t)); } } }
    some = true; RA[k] = a; RC[k] = c; RL[k] = sl; RE[k] = 1 / (1 + O[p + P.limit] * 1.6 * s2); if (1 - c > .06) { if (n0 < 0) n0 = k; n1 = k + 1; } }
  NEED[0] = n0; NEED[1] = n1; return some;
}
/** adds rung i to the state */
function carry(O, at, sz, k0, k1, i) {
  const lam = RG[3], kk = 1 / lam, gk = RG[2], ll = LLAM[i], cells = 1 / (lam * 1.05), seed = i * 31 + 5, E = 1.01 + 14 * gk; let we = NaN, far = 1; ST[1] = lam * 1.05 / lam;
  for (let k = k0, p = at + k0 * sz, s = k0 * SS; k < k1; k++, p += sz, s += SS) { const a = RA[k]; if (a === 0) continue;
    const j = k * 3, c = RC[k], e = RE[k], u0 = RU[j], u1 = RU[j + 1], u2 = RU[j + 2]; let h = RS[s], sx = RS[s + 1], sy = RS[s + 2], sz2 = RS[s + 3];
    if (c > .02) { // gullies: stripes that run down the slope, forking off the larger ones already there
      const il = 1 / RL[k], cx = (u1 * sz2 - u2 * sy) * il, cy = (u2 * sx - u0 * sz2) * il, cz = (u0 * sy - u1 * sx) * il; RX[j] = RM[j] * cells; RX[j + 1] = RM[j + 1] * cells; RX[j + 2] = RM[j + 2] * cells; RD[j] = cx; RD[j + 1] = cy; RD[j + 2] = cz; comb(RX, RD, j, seed);
      const S0 = ST[2], C0 = ST[3], m = Math.sqrt(C0 * C0 + S0 * S0), g = m > 1e-6 ? 1 / m : 0, C = C0 * g; let co = (m - .03) / (.4 - .03); co = co < 0 ? 0 : co > 1 ? 1 : co; co = co * co * (3 - 2 * co);
      const trough = O[p + P.trough], val = RS[s + 5], lsp = O[p + P.spacing]; if (lsp !== we) { we = lsp; far = ll < lsp ? Math.exp((ll - lsp) * .28) : 1; }
      // The slope handed on is that of the plain cosine: it dies away on crests and in valley floors, where direction is undefined.
      // cross-section: blend of a cosine, a U with sharp crests and a V with round crests
      const y = trough > 0 ? C * (1 - trough) + trough * (1.3 - 2 * Math.sqrt((E - C) * .5)) : trough < 0 ? C * (1 + trough) - trough * (2 * Math.sqrt((E + C) * .5) - 1.3) : C;
      const b = a * c * co * 1.7 * far * e * (1 - .55 * Math.abs(val) * (i ? 1 : 0)), dh = -b * (S0 * g) * 6.2832 * kk * .55; h += b * y; sx += dh * cx; sy += dh * cy; sz2 += dh * cz; RS[s + 5] = val + (y - val) * (.6 * c * co); }
    const nz = 1 - c; if (nz > .06) { const n = k * 4, ridged = O[p + P.ridged], w = RS[s + 4], g1 = RN[n + 1], g2 = RN[n + 2], g3 = RN[n + 3], rn = g1 * u0 + g2 * u1 + g3 * u2; let v = RN[n], f = 1; if (ridged > 0 && i < 9) { const q = Math.sqrt(v * v + gk); f = 1 + (-2 * v / Math.sqrt(v * v + .03) - 1) * ridged; v += (.45 - 2 * q - v) * ridged; }
      const b = a * nz * w * e * 2.4, t = b * f * kk * .55, x = w * (1 + (.86 + 1.15 * v - 1) * O[p + P.hetero]); h += b * v; sx += (g1 - rn * u0) * t; sy += (g2 - rn * u1) * t; sz2 += (g3 - rn * u2) * t; RS[s + 4] = x < .3 ? .3 : x > 1.5 ? 1.5 : x; }
    RS[s] = h; RS[s + 1] = sx; RS[s + 2] = sy; RS[s + 3] = sz2; if (lam > 900) RS[s + 6] = h; }
}

const TOP = 700, SPUR = 1.45, DIRS = 16, APRON = 450; // metres around a summit that rise with it; ridges reach SPUR times as far; directions looked at

/** metres between two directions */
const apart = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return Math.sqrt(x * x + y * y + z * z) * A; };
/** near a surveyed summit nothing may overtop it: what stands above the cap keeps a sixth of its excess */
export const under = (h, cap) => h > cap ? cap + (h - cap) / 6 : h;

export class Landforms {
  constructor(tree, base) {
    const g = tree.spheres.geosphere, LF = g.landforms; this.base = base; this.ice = tree.spheres.cryosphere.ice; /* only how bright a rock is: its hue is in the colour of the soil that came from it, and would count twice */ this.rocks = Object.entries(g.rocks).map(([id, r], i) => { const l = .2126 * r.tint[0] + .7152 * r.tint[1] + .0722 * r.tint[2]; return { id, i, ...r, tint: [l, l, l] }; });
    const rid = Object.fromEntries(this.rocks.map(r => [r.id, r.i])); this.reef = LF.reef; this.sea = LF.sea_floor; this.volc = ['stratovolcano', 'shield_volcano', 'caldera', 'cinder_cone'].map(k => LF[k]);
    const kind = { stratovolcano: 0, shield_volcano: 1, caldera: 2, cinder_cone: 3 };
    this.known = Object.values(g.named_rocks || {}).map(r => ({ ...r, n: normal(r.at[0], r.at[1]), lat: r.at[0], lon: r.at[1], east: 111320 * Math.cos(r.at[0] * RAD), reach: Math.max(...r.rings[0].slice(1)) + APRON }));
    this.F = []; this.coasts = []; this.zoneForm = [];
    const add = (id, f, zone = -1) => { const w = f.when, o = { id, f, zone, seed: hash(this.F.length, 77) & 0xffff, weight: zone >= 0 ? 7 : f.weight, rock: w.rock ? this.rocks.map(r => w.rock.includes(r.id) ? 1 : 0) : null, w, volcano: w.volcano ? kind[id] : -1, v: NUM.map(k => k === 'spacing_m' || k === 'soil_m' ? Math.log(f[k] || 100) : f[k] || 0) };
      if (f.strata) o.beds = table(f.strata.beds); o.sharp = !!(f.bumps || f.pits || f.strata || f.cirques || f.lava || f.cones || f.polygons || f.ridges || f.barchan || f.stars || f.drumlin || f.lakes || f.terraces || f.paint); return o; };
    for (const [id, f] of Object.entries(LF)) { if (f.when.sea) continue; if (f.when.coast) { this.coasts.push(add(id, f)); continue; } if (!f.when.zone) this.F.push(add(id, f)); }
    Object.entries(g.zones).forEach(([id, z], i) => { const { form, is_a, ...own } = z, o = add(form, mergeInto(LF[form], own), i + 1); o.zoneId = id; this.zoneForm[i + 1] = this.F.length; this.F.push(o); }); this.F.forEach((f, i) => { f.i = i; f.rocks = f.rock ? f.rock.reduce((m, v, c) => v ? m | 1 << c : m, 0) : 0; }); this.plain = this.F.filter(f => f.zone < 0); this.zi = [0, 0, 0, 0]; this.zw = [0, 0, 0, 0];
    this.size = P.W + this.F.length; this.rw = new Float64Array(16); this.who = ++count << 4; const n = FORM + this.F.length * 24; if (!RT || RT.length < n) { RT = new Int32Array(n); RV = new Float64Array(n * ROW); }
    this.look();
  }
  /** the lowest ground around, a smooth surface: rivers have cut down to the oldest bed, so a column of beds stands on it */
  foot(lat, lon) { const F = this.feet ||= new Map(), one = (i, j) => { const k = i * 1e4 + j; let v = F.get(k); if (v === undefined) { v = 9e3; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) v = Math.min(v, this.base.height(clamp(j + b / 9, -90, 90), ((i + a / 9 + 540) % 360 + 360) % 360 - 180)); F.set(k, v = Math.max(0, v)); } return v; }, x = Math.floor(lon), y = Math.floor(lat), s = (lon - x) ** 2 * (3 - 2 * (lon - x)), t = (lat - y) ** 2 * (3 - 2 * (lat - y)); return lerp(lerp(one(x, y), one(x + 1, y), s), lerp(one(x, y + 1), one(x + 1, y + 1), s), t); }
  /** does finish() need the slope of the map in samples of this size (it always does near ice and at the shore) */
  lakes(cell) { return cell < 900 && this.all.some(a => this.F[a[0]].f.lakes); }
  /** the forms finish() looks at, [number, column of its weight in a node] each; all of them unless a chunk narrows this down */
  look(list = this.F.map((_, i) => [i, P.W + i])) { this.all = list; }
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
    if (!t.fine || t.far) return near; for (const s of t.summits) if (Math.hypot(s.n[0] - c[0], s.n[1] - c[1], s.n[2] - c[2]) * A < rad + TOP * SPUR + s.crater) { near ||= { V: [], R: [], S: [], K: [] }; if (s.t !== t || s.steps !== t.steps) { s.t = t; s.steps = t.steps; s.k = s.h - t.height(s.lat, s.lon); if (!s.crater) this.spurs(s, t); } near.S.push(s); } return near;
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
    for (const s of near.S) { if (s.t !== t || !fine) continue; const d = apart(s.n, n), rc = s.crater, e = d - rc; if (e >= (rc ? TOP : TOP * SPUR)) continue;
      if (rc) { const rim = s.h + 12 * value(n[0] * A / 260, n[1] * A / 260, n[2] * A / 260) * Math.min(1, rc / 200) - 12; h = e > 0 ? lerp(rim, h, smooth(0, TOP, e)) : rim - .6 * rc * Math.min(1, 1.35 * (1 - (d / rc) ** 2)); this.peak = Math.max(this.peak, smooth(360, 60, Math.abs(e))); continue; }
      const c = Math.sqrt(1 - s.n[2] * s.n[2]), x = (n[0] * s.e[0] + n[1] * s.e[1]) * A, y = (n[2] * c - (n[0] * s.n[0] + n[1] * s.n[1]) * s.n[2] / c) * A, a = (Math.atan2(x, y) / 6.283185307179586 + 1) * DIRS, i = Math.floor(a), f = a - i, r = lerp(s.R[i % DIRS], s.R[(i + 1) % DIRS], f), q = d / r;
      if (q < 1) h += s.k * (1 - q) ** 1.5; this.peak = Math.max(this.peak, 1 - d / 200); cap = Math.max(cap, s.h - .3 * d - 600 * smooth(TOP, TOP * SPUR, d)); dn = Math.min(dn, d); }
    if (dn < 1e9) { this.cap = cap += 900 * smooth(400, TOP * SPUR, dn); h = under(h, cap); }
    for (const v of near.V) { const e = this.volc[v.kind].edifice, m = v.n, dx = m[0] - n[0], dy = m[1] - n[1], dz = m[2] - n[2], far = (e.reach_m + 1) / A; if (dx * dx + dy * dy + dz * dz > far * far) continue; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) * A, q = d / e.reach_m; if (q >= 1) continue; if (fine) { const w = smooth(1, .35, q); if (w > this.vol) { this.vol = w; this.vk = v.kind; } continue; } // measured cones need no help
      const H = v.h - v.foot, w = 1 - smooth(.35, 1, q), rc = Math.min(e.crater * H * .9, e.reach_m * .3), c = v.foot + (H + rc * e.steep * H / e.reach_m * .9) * Math.pow(1 - q, e.steep); let y = Math.min(c, v.h + 20);
      if (d < rc * 1.25) { const rim = v.h + 12 * value(n[0] * A / 260, n[1] * A / 260, n[2] * A / 260) * Math.min(1, rc / 200); y = Math.min(rim, c); if (d < rc) y = rim - e.bowl * rc * Math.min(1, 1.35 * (1 - (d / rc) ** 2)); }
      h = lerp(h, y, w); if (w > this.vol) { this.vol = w; this.vk = v.kind; } }
    for (const r of near.K) h = this.monolith(r, h, n);
    if (h < 0 && near.R.length) { const f = this.reef, px = n[0] * A, py = n[1] * A, pz = n[2] * A, wob = value(px / 1500, py / 1500, pz / 1500) * 420 + value(px / 330, py / 330, pz / 330) * 90; let best = 1e9, ins = false;
      for (const r of near.R) { if (apart(r.c, n) > r.r + 2600) continue; const k = r.n[0] * n[0] + r.n[1] * n[1] + r.n[2] * n[2], x = (r.e[0] * n[0] + r.e[1] * n[1]) / k * A, y = (r.u[0] * n[0] + r.u[1] * n[1] + r.u[2] * n[2]) / k * A, p = r.p; let odd = false;
        for (let i = 2; i < p.length + (r.closed ? 2 : 0); i += 2) { const j = i % p.length, ax = p[i - 2], ay = p[i - 1], bx = p[j], by = p[j + 1], ex = bx - ax, ey = by - ay, s = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1), u = x - ax - ex * s, w = y - ay - ey * s, d = Math.sqrt(u * u + w * w); if (d < best) best = d; if (r.closed && (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd; }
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
    const b = this.base, F = this.F, n = k.n, rw = this.rw; let w1 = k.w1, w2 = k.w2; if (w1 !== w1) { w1 = value(n[0] * 230, n[1] * 230, n[2] * 230) * 5.5 + value(n[0] * 900, n[1] * 900, n[2] * 900) * 1.6; w2 = value(n[0] * 230 + 7, n[1] * 230, n[2] * 230) * 5.5 + value(n[0] * 900, n[1] * 900 + 7, n[2] * 900) * 1.6; } // forms() has them for a whole row
    rw.fill(0); let iced = 0, here = 0, z0 = 0; const ZI = this.zi, ZW = this.zw; // here: one bit for every rock found
    if (b.rock) for (let pass = 0; pass < 2; pass++) { const s = pass ? .16 : 1, x = (k.lon + 180) * 10 - .5 + w1 * s, y = clamp((90 - k.lat) * 10 - .5 + w2 * s, 0, 1798.99), x0 = Math.floor(x), y0 = y | 0, fx = x - x0, fy = y - y0;
      for (let c = 0; c < 4; c++) { const wt = (c & 1 ? fx : 1 - fx) * (c >> 1 ? fy : 1 - fy), i = ((x0 + (c & 1)) % 3600 + 3600) % 3600, j = y0 + (c >> 1); if (pass) { ZI[c] = b.zone.cell(i, j); ZW[c] = wt; } else { const r = b.rock.cell(i, j); rw[r & 15] += wt; here |= 1 << (r & 15); if (r & 16) iced += wt; } } }
    else { rw[0] = 1; here = 1; ZI.fill(0); }
    let sum = 0; const W = at + P.W, slope = Math.sqrt(k.gx * k.gx + k.gy * k.gy + k.gz * k.gz), relief = k.relief0; for (let i = 0; i < F.length; i++) o[W + i] = 0;
    for (const f of this.plain) { let v = f.weight; // forms that go by rock, relief and climate, and volcanoes
      if (f.volcano >= 0) { if (!(k.vol > 0 && k.vk === f.volcano)) continue; v = smooth(.0, .5, k.vol) * f.weight; }
      else { if (f.rock) { if (!(f.rocks & here)) continue; let r = 0; for (let c = 0; c < f.rock.length; c++) if (f.rock[c]) r += rw[c]; v *= r * r; } if (v > 0) { const w = f.w; v *= insideLog(relief, w.relief); if (!(v > 0)) continue; if (w.dry) v *= inside(k.dry, w.dry, .12); if (w.warm) v *= inside(k.warm, w.warm, 1.5); if (w.iced) v *= smooth(.2, .8, iced); } }
      o[W + f.i] = v; sum += v; }
    for (;;) { let z = 999; for (let c = 0; c < 4; c++) if (ZI[c] > z0 && ZI[c] < z) z = ZI[c]; if (z === 999) break; z0 = z; const i = this.zoneForm[z]; if (i === undefined) continue; const f = F[i]; let v = 0; for (let c = 0; c < 4; c++) if (ZI[c] === z) v += ZW[c]; if (v > 0) { v = smooth(.05, .75, v) * f.weight; if (f.f.sand || f.f.flat) v *= smooth(.19, .06, slope); } /* sand and salt lie on flat ground */ o[W + i] = v; sum += v; } // the zones of these four cells, lowest number first
    if (!(sum > 0)) { o[W] = 1; sum = 1; } const s = 1 / sum; for (let j = 0; j < NUM.length; j++) o[at + j] = 0;
    for (let i = 0; i < F.length; i++) { if (o[W + i] === 0) continue; const v = o[W + i] *= s; if (v > 0) { const p = F[i].v; for (let j = 0; j < p.length; j++) o[at + j] += v * p[j]; } }
    for (let j = P.wiggle; j <= P.csand; j++) o[at + j] = 0; sum = 1e-6; for (const f of this.coasts) { const w = f.w; let v = f.weight; if (f.rock) { let r = 0; for (let c = 0; c < f.rock.length; c++) if (f.rock[c]) r += rw[c]; v *= r; } v *= insideLog(k.relief0, w.relief); if (w.iced) v *= smooth(.2, .8, iced); if (v <= 0) continue; sum += v; const c = f.f; o[at + P.wiggle] += v * c.wiggle; o[at + P.cliff] += v * c.cliff_m; o[at + P.beach] += v * c.beach_m; o[at + P.csand] += v * c.sand; }
    for (let j = P.wiggle; j <= P.csand; j++) o[at + j] /= sum;
    let tr = 0, tg = 0, tb = 0, ro = 0; for (const r of this.rocks) { const v = rw[r.i]; if (v === 0) continue; tr += v * r.tint[0]; tg += v * r.tint[1]; tb += v * r.tint[2]; ro += v * r.rough; } o[at + P.tr] = tr; o[at + P.tg] = tg; o[at + P.tb] = tb; o[at + P.rough] = ro;
    o[at + P.relief] = k.relief; o[at + P.gx] = k.gx; o[at + P.gy] = k.gy; o[at + P.gz] = k.gz;
    // ice: the share of a cell under ice goes to its highest ground first; hollows are favoured later, once they exist
    const g = k.glacier, z = ((k.hk ?? k.h) - k.h0) / Math.max(40, k.relief0); o[at + P.ice] = g <= 0 ? -1 : g > .97 ? 1 : g * 1.2 - clamp(.56 - z * .42 + value(n[0] * 5000, n[1] * 5000, n[2] * 5000) * .3, 0, 1) - .18 - .5 * smooth(8, 13, k.warm);
    return o;
  }
  // Steps 2 to 4 work on a row of points at a time, which is much faster than point by point. The row lies in the arrays RU to RQ above; its numbers from node() in O, sz apart, from `at` on. k0..k1: the part of the row to do.
  // ---- 2. noise and drainage
  /** Run rungs i0..i1 of the ladder on the row's state RS. grid: sample spacing here; crests are rounded to what it can carry. */
  octaves(O, at, sz, k0, k1, i0, i1, cell, lam0, grid = cell) {
    if (!share(O, at, sz, k0, k1, i0)) return; let done = Math.max(i0 - 1, 0); // RS[s + 10] is the share of the amplitude left at rung `done`
    for (let i = i0; i < i1; i++) {
      const lam = LAM[i]; if (lam <= cell * 2) break; if (lam > lam0 && !(lam0 === L1 && i === RIB)) continue;
      RG[0] = Math.min(1, lam / (cell * 2) - 1); RG[1] = i > 0 && LAM[i - 1] < lam0 ? 4.5 / LAM[i - 1] : 0; const some = measure(O, at, sz, k0, k1, i, done, lam0 === L1 && i === RIB); done = i; if (!some) continue;
      if (NEED[0] >= 0) noiseRow(RM, NEED[0], NEED[1], 1 / lam, i * 17.31, -(i * 17.31), i * 17.31 * .5, RN); RG[2] = (grid / lam) ** 2; RG[3] = lam; carry(O, at, sz, k0, k1, i);
    }
  }
  // ---- 3. forms with sharp edges
  /** In: RB map height, RW water level (NaN: dry), RO how much the forms may do here, RS the state after all rungs. Out: RQ, height plus colour hints.
   *  map: spacing in metres of the bundled heights where they are fine (0 = one minute): hills it can show are not invented again, see big(L).
   *  real: spacing in metres of the streamed height (0 = bundled map), whose data already shows big forms. seen(L): how much of a feature of size L that data cannot show. */
  finish(O, at, sz, k0, k1, cell, real, map) {
    const big = L => map ? smooth(4 * map, 2 * map, L) : 1, seen = L => real ? smooth(8 * real, 3 * real, L) : 1, F = this.F, all = this.all, who = this.who; r0 = k0; r1 = k1; turn++;
    let na = 0; for (let j = 0; j < all.length; j++) { const f = F[all[j][0]].f; let m = 0, t; // which parts of which forms can show at all in samples of this size
      if ((t = f.cirques) && cell < t.spacing_m / 5 && !real) m |= CIRQUES; if ((t = f.bumps) && cell < t.spacing_m * t.radius && !real) m |= BUMPS; if ((t = f.pits) && cell < t.spacing_m / 6) m |= PITS; if (f.lava && cell < 60) m |= LAVA; if ((t = f.cones) && cell < t.width_m / 4 && !real) m |= CONES; if ((t = f.drumlin) && cell < t.width_m / 4 && !real) m |= DRUMLIN; if ((t = f.ridges) && cell < t.spacing_m / 5) m |= RIDGES;
      if ((t = f.barchan) && cell < t.spacing_m / 8 && !real) m |= BARCHAN; if ((t = f.stars) && cell < t.spacing_m / 8 && !real) m |= STARS; if ((t = f.polygons) && cell < t.size_m / 3.5) m |= POLYGONS; if (f.paint) m |= PAINT; if (f.strata && cell < 300 && !real) m |= STRATA; if ((t = f.terraces) && cell < t.step_m * .8 && !(real && real < 8)) m |= TERRACES; if (f.lakes && !real && cell < 900) m |= LAKES; if (m) { ACT[na] = all[j][0]; COL[na] = all[j][1]; DOES[na++] = m; } }
    for (let k = k0, o = at + k0 * sz, s = k0 * SS, z = k0 * QS; k < k1; k++, o += sz, s += SS, z += QS) {
      const base = RB[k], level = RW[k], dry = level !== level, s0 = RS[s], s1 = RS[s + 1], s2 = RS[s + 2], s3 = RS[s + 3], sl0 = Math.sqrt(s1 * s1 + s2 * s2 + s3 * s3), tint = smooth(.15, .5, sl0); let h = base + s0, sand = O[o + P.sand], lake = NaN, paint = 0, tr = lerp(1, O[o + P.tr], tint), tg = lerp(1, O[o + P.tg], tint), tb = lerp(1, O[o + P.tb], tint);
      const rel0 = dry ? 1e4 : base - level, wet = rel0 < -1, flat = O[o + P.flat], own = RO[k] * smooth(-1, 7, rel0); /* hills do not end in a wall at the waterline */ if (flat > 0) h = lerp(h, base, smooth(.2, .8, flat));
      const px = RM[k * 3], py = RM[k * 3 + 1], pz = RM[k * 3 + 2], n0 = RU[k * 3], n1 = RU[k * 3 + 1], n2 = RU[k * 3 + 2];
      if (!wet && own > 0) for (let j = 0; j < na; j++) { const i = ACT[j], w = O[o + COL[j]] * own; if (w < .02) continue; const g = F[i], f = g.f, seed = g.seed, does = DOES[j], v0 = FORM + i * 24; let t;
        if (does & CIRQUES) { t = f.cirques; const d = feature(px, py, pz, n0, n1, n2, t.spacing_m, seed, who, t.radius, t.share); if (d < 1) { const up = sl0 > .01 ? (q.x * s1 + q.y * s2 + q.z * s3) / (sl0 * q.r * Math.max(d, .15)) : 0; h -= w * big(t.spacing_m) * t.depth_m * smooth(.12, .4, sl0) * lerp(smooth(1, 0, d), smooth(1, .62, d), clamp(up * .7 + .4, 0, 1)); } }
        if (does & BUMPS) { t = f.bumps; const clump = t.clump_m ? smooth(-.22, .10, nv(v0, k, 1 / t.clump_m)) : 1; if (clump > 0) { let d = feature(px, py, pz, n0, n1, n2, t.spacing_m, seed, who + 1, t.radius, t.share); if (d < 1.2) { if (t.rough) d += (nv(v0 + 1, k, 3 / t.spacing_m) * .32 + nv(v0 + 2, k, 10 / t.spacing_m) * .10) * t.rough;
          if (d < 1) { const e = 1 - d, wall = Math.min(1, e / t.wall), y = (t.talus ? wall * t.talus + (1 - t.talus) * smooth(.62, .85, wall) : wall * wall * (3 - 2 * wall)) * (1 - t.top) + t.top * e * (1.35 - .35 * e), H = t.height_m * (.45 + .55 * R1(3)) * big(2 * q.r); h += w * Math.sqrt(clump) * H * y; const m = w * smooth(0, .12, e); tr *= lerp(1, t.tint[0], m); tg *= lerp(1, t.tint[1], m); tb *= lerp(1, t.tint[2], m); } } } }
        if (does & PITS && sl0 < .35) { t = f.pits; const d = feature(px, py, pz, n0, n1, n2, t.spacing_m, seed + 1, who + 2, t.radius, t.share); if (d < 1) h -= w * t.depth_m * (.4 + .6 * R1(4)) * (1 - d * d) * (1 - d * d) * smooth(.35, .15, sl0) * seen(t.spacing_m); }
        if (does & LAVA) { t = f.lava; const m = w * smooth(-.25, .05, nv(v0 + 3, k, 1 / 7000) + t.share - .5); if (m > .01) { const v = nv(v0 + 4, k, 1 / 1400) * 5 + nv(v0 + 5, k, 1 / 240) * .55, l = Math.floor(v), e = v - l; h += m * t.lobe_m * seen(240) * (l * .25 + smooth(0, .05, e)); if (cell < 12) h += m * t.hummock_m * (seen(31) * (.6 - 1.7 * Math.abs(nv(v0 + 6, k, 1 / 31))) + (cell < 3 ? seen(7) * .5 * nv(v0 + 7, k, 1 / 7) : 0)); const c = 1 - .62 * m; tr *= c; tg *= c; tb *= c * 1.02; } }
        if (does & CONES) { t = f.cones; const d = feature(px, py, pz, n0, n1, n2, t.spacing_m, seed + 2, who + 3, t.width_m / t.spacing_m * .5, t.share); if (d < 1) { const H = .36 * q.r, rc = .42; h += w * big(2 * q.r) * (d > rc ? H * (1 - d) / (1 - rc) : H * (.62 + .38 * (d / rc) ** 2)); const m = w * big(2 * q.r) * smooth(1, .85, d); /* no colour of a cone where none stands */ tr *= lerp(1, t.tint[0], m); tg *= lerp(1, t.tint[1], m); tb *= lerp(1, t.tint[2], m); } }
        if (does & DRUMLIN) { t = f.drumlin; const d = feature(px, py, pz, n0, n1, n2, t.spacing_m, seed + 3, who + 4, .54, t.share, 0); if (d < 1) { const az = 3.4 + nv(v0 + 8, k, 14 / A) * 2.6, c = Math.hypot(n0, n1) || 1, E = (-n1 * q.x + n0 * q.y) / c, Nn = q.z * c - (n0 * q.x + n1 * q.y) * n2 / c, sa = Math.sin(az), ca = Math.cos(az), a = (E * sa + Nn * ca) / t.length_m * 2, b = (E * ca - Nn * sa) / t.width_m * 2, e = 1 - (a > 0 ? a * a : a * a * 1.3) - b * b * (1 + .4 * a); if (e > 0) h += w * t.height_m * (.5 + .5 * R1(5)) * e * e; } }
        if (does & RIDGES) { t = f.ridges; const e = seen(t.spacing_m); if (e > 0) h += w * e * this.dune(t, k, v0 + 9, cell, seed); }
        if (does & BARCHAN) { t = f.barchan; const d = feature(px, py, pz, n0, n1, n2, t.spacing_m, seed + 4, who + 5, .55, t.share * smooth(-.4, .15, nv(v0 + 13, k, 1 / 9000) + .1), .45, false); if (d < 1) { const [a, b] = this.wind(n0, n1, n2, t.wind), r = q.r * .62, x = a / r, y = b / r, rev = t.reversed ? -1 : 1, H = t.height_m * q.r / (.55 * t.spacing_m) * Math.max(0, 1 - y * y * 1.25), xc = rev > 0 ? .02 + .85 * y * y : .55 - 1.25 * y * y, e = x < xc ? H * (1 - ((xc - x) / 1.05) ** 2) : H - (x - xc) * r * .62; if (e > 0) h += w * e; } }
        if (does & STARS) { t = f.stars; const d = feature(px, py, pz, n0, n1, n2, t.spacing_m, seed + 5, who + 6, .55, t.share, .4); if (d < 1) { const [a, b] = this.wind(n0, n1, n2, 0), arms = 3 + (R1(6) * 3 | 0), th = Math.atan2(b, a) / 6.28318 * arms + R1(7) + .22 * d + .12 * nv(v0 + 14, k, 1 / 300), rr = 1 - 2 * Math.abs(th - Math.floor(th + .5)), e = 1 - d; h += w * t.height_m * (.5 + .5 * R1(8)) * Math.max(0, Math.min(e * (1 + .4 * e) * (.12 + .88 * rr ** (1 + 1.4 * d)), 1)); } if (cell < 25) h += w * .06 * t.height_m * (1 - 2 * Math.abs(nv(v0 + 15, k, 1 / 170))); }
        if (does & POLYGONS) { t = f.polygons; feature(px, py, pz, n0, n1, n2, t.size_m, seed + 6, who + 7, 1, 1, 0); const e = (q.d2 - q.d) * t.size_m, m = w * smooth(2.2, .3, e) * smooth(.06, .02, sl0 * .3); h -= m * t.trough_m * seen(t.size_m); const c = lerp(1, t.tint, m); tr *= c; tg *= c; tb *= c; }
        if (does & PAINT) { const c = cell < 1500 ? .92 + .3 * nv(v0 + 16, k, 1 / 900) : 1; paint = Math.max(paint, w * smooth(.4, .7, w)); RQ[z + 4] = f.paint[0] * c; RQ[z + 5] = f.paint[1] * c; RQ[z + 6] = f.paint[2] * c; }
        if (does & STRATA) { t = f.strata; const m0 = w * smooth(t.slope[0], t.slope[1], sl0); if (m0 > 0) { const m = m0 * (.8 + .5 * nv(v0 + 17, k, 1 / 2300)); if (m > .01) { const B = g.beds, carved = map && map < 460, sh = nv(v0 + 18, k, 1 / 38000) * B.Z * (carved ? .06 : .45) + (carved ? -this.foot(Math.asin(n2) * 57.29578, Math.atan2(n1, n0) * 57.29578) : nv(v0 + 19, k, 1 / 1100) * 9 + nv(v0 + 20, k, 1 / 190) * 3), y = carved ? B.lies(h + sh) : B.at(h + sh); if (!(map && map < 460)) h += (y - sh - h) * Math.min(1, m); /* in carved ground the steps are there already, only the colours are missing */ const c = Math.min(1, m * 1.2) * smooth(400, 60, cell); tr *= lerp(1, B.r, c); tg *= lerp(1, B.g, c); tb *= lerp(1, B.b, c); } } }
        if (does & TERRACES) { t = f.terraces; const m0 = w * smooth(t.slope[0], t.slope[0] + .06, sl0) * smooth(t.slope[1], t.slope[1] - .15, sl0); if (m0 > .01) { const m = m0 * smooth(-.05, .1, nv(v0 + 21, k, 1 / 700)); if (m > .01) { const v = h / t.step_m, l = Math.floor(v), e = v - l; h += (l + smooth(.55, 1, e) - v) * t.step_m * m * .85; } } }
        if (does & LAKES && w > .4 && rel0 > 3) { t = f.lakes; const e = smooth(.4, .6, w), sg = (O[o + P.amp] * O[o + P.relief] + O[o + P.floor]) * .62, gx = O[o + P.gx], gy = O[o + P.gy], gz = O[o + P.gz], g0 = Math.sqrt(gx * gx + gy * gy + gz * gz), thr = -sg * (1.55 - 2.6 * t.fill) - sg * 6 * smooth(t.max_slope * .5, t.max_slope, g0) - sg * 4 * (1 - e); if (h - base < thr + 3) lake = base + thr; }
      }
      // glaciers: smooth, cracked where they steepen, striped with rubble along the flow
      let ice = O[o + P.ice]; if (ice > -.6 && !wet) { const G = this.ice.valley_glacier, relief = O[o + P.relief], gx = O[o + P.gx], gy = O[o + P.gy], gz = O[o + P.gz], g = Math.sqrt(gx * gx + gy * gy + gz * gz); ice = smooth(-.04, .10, ice - G.tongue * .5 * RS[s + 5] * (ice < .8 && !(map && map < 460) ? 1 : 0) * smooth(80, 320, relief) - .10 * (sl0 > .7 ? 1 : 0)) * smooth(1.0, .62, sl0); if (map && ice > 0) ice *= lerp(smooth(.58, .30, g), 1, smooth(260, 60, relief)); // valley glaciers lie below about 25 degrees; steeper faces and the ridges between them stay rock under snow
        if (ice > .01) { const flat2 = smooth(260, 60, relief); let y = base + RS[s + 6] * .8 + (s0 - RS[s + 6]) * G.roughness; if (flat2 > .5) y = base + s0 * this.ice.ice_sheet.damping; if (!real) h = lerp(h, y, ice); else h = base + s0 * (1 - ice * .8); let dirt = 0, c = 1;
          if (g > .01 && flat2 < .6) { const il = 1 / g, ax = gx * il, ay = gy * il, az = gz * il;
            const M = G.moraine; if (cell < 160) { const cx = n1 * az - n2 * ay, cy = n2 * ax - n0 * az, cz = n0 * ay - n1 * ax, m = stripes(px, py, pz, cx, cy, cz, M.spacing_m, M.spacing_m * 5, 901), v = smooth(1 - M.share * .7, 1, sC) * smooth(.1, .5, m) * smooth(.16, .06, g * .5) * smooth(-.3, .2, nv(0, k, 1 / 5000) + .1); h += ice * M.height_m * v * seen(M.spacing_m); dirt = v; }
            const K = G.crevasse; if (cell < K.spacing_m / 4) { const b = nv(1, k, 1 / 420) * .12, m = stripes(px, py, pz, ax, ay, az, K.spacing_m, K.spacing_m * 2.6, 902), op = smooth(K.slope[0], K.slope[1], g + b) * smooth(-.02, .16, b * 3 + nv(2, k, 1 / 1900)), v = smooth(.80 - .25 * op, 1, sC) * op * m; h -= ice * K.depth_m * v * seen(K.spacing_m); c = 1 - .35 * v; } }
          else if (cell < 40) h += value(px / 60, py / 14, pz / 30) * this.ice.ice_sheet.sastrugi_m * ice;
          if (ice > .3 && flat2 < .8) { paint = smooth(.3, .7, ice); for (let j = 0; j < 3; j++) RQ[z + 4 + j] = lerp(G.albedo[j], G.moraine.albedo[j], dirt * .85) * c; } } }
      RQ[z] = h; RQ[z + 1] = sand; RQ[z + 2] = lake; RQ[z + 3] = paint; RQ[z + 7] = tr; RQ[z + 8] = tg; RQ[z + 9] = tb;
      if (!real && !dry && rel0 < 60 && rel0 > -60 && own > 0) this.coast(O, o, k, z, base, level, cell, map ? .3 : 1);
    }
  }
  /** offset of the current feature along and across the wind (degrees it blows towards) */
  wind(n0, n1, n2, az) { const c = Math.hypot(n0, n1) || 1, E = (-n1 * q.x + n0 * q.y) / c, Nn = q.z * c - (n0 * q.x + n1 * q.y) * n2 / c, a = az * RAD, s = Math.sin(a), k = Math.cos(a); return [E * s + Nn * k, E * k - Nn * s]; }
  /** long-crested dunes and yardangs: a flank facing the wind, a slip face behind the crest, flat ground between. k: the point, v0: number of its first noise row */
  dune(t, p, v0, cell, seed) {
    const n0 = RU[p * 3], n1 = RU[p * 3 + 1], n2 = RU[p * 3 + 2], px = RM[p * 3], py = RM[p * 3 + 1], pz = RM[p * 3 + 2], c = Math.hypot(n0, n1) || 1, a = (t.wind + (t.along ? 90 : 0)) * RAD, s = Math.sin(a), k = Math.cos(a), e0 = -n1 / c, e1 = n0 / c, x = e0 * s - n0 * n2 / c * k, y = e1 * s - n1 * n2 / c * k, z = c * k, L = t.spacing_m;
    const some = smooth(-.5 + t.mottle, -.2 + t.mottle, nv(v0, p, 1 / (L * 14)) + .1); if (some <= 0) return 0; const big = nv(v0 + 1, p, 1 / (L * 3.1));
    const wob = nv(v0 + 2, p, 1 / (L * .9)) * L * (t.along ? .10 : .30), m = stripes(px + x * wob, py + y * wob, pz + z * wob, x, y, z, L, L * t.stretch, seed); let d = Math.atan2(sS, sC) / 6.28318 * L; // metres past the crest
    const H = t.height_m * (.72 + .8 * big) * smooth(.02, .45, m) * some; if (H <= 0) return 0;
    let u = H - Math.abs(d) * (d > 0 ? t.lee : t.stoss); u = u > 0 ? u : 0; const f = u / H; let h = H * f * lerp(f * (2 - f), 1, .55); const l2 = L / 7.3;
    if (t.minor && cell < l2 / 4) { const m2 = stripes(px, py, pz, t.along ? z * n1 - y * n2 : x, t.along ? x * n2 - z * n0 : y, t.along ? y * n0 - x * n1 : z, l2, l2 * 1.6, seed + 9), r = .5 + .5 * sC; h += t.minor * H * r * r * m2 * (.3 + .7 * f) * smooth(1, .8, f); }
    return h;
  }
  // ---- 4. the water's edge. The map only ramps gently through sea level; the profile is ours.
  coast(O, o, k, z, base, level, cell, sway) { // sway: how freely the shore may wander, less where the map draws it well
    const near = smooth(26, 6, Math.abs(base - level)); if (near <= 0) return; const wg = O[o + P.wiggle]; let f = nv(3, k, 1 / 3100) * 1.6; if (cell < 400) f += nv(4, k, 1 / 900) * .8; if (cell < 120) f += nv(5, k, 1 / 260) * .32; if (cell < 30) f += nv(6, k, 1 / 70) * .11;
    const x0 = RQ[z] - level, g0 = Math.hypot(O[o + P.gx], O[o + P.gy], O[o + P.gz]); let x = x0 + f * 2.4 * wg * near * sway; const bm = O[o + P.beach], cap = smooth(6, 45, O[o + P.relief]); if (x > 0) {
      const cl = Math.min(8 + 450 * g0, O[o + P.cliff] * cap * (.55 + 1.3 * Math.max(0, .35 + nv(7, k, 1 / 1700)))), rise = .06 + .5 * Math.max(0, nv(1, k, 1 / 420)), top = cl * smooth(0, rise, x), y = bm * smooth(0, .5, x) + .25 * x, b = Math.min(1, x / 2.5), v = lerp(y, x + bm * .5, b), h2 = Math.max(v, top > x ? lerp(top, v, smooth(cl * .5, cl * 1.3, x)) : v); RQ[z + 1] = Math.max(RQ[z + 1], O[o + P.csand] * smooth(1.0, .45, x) * near * (top > 6 ? 0 : 1)); if (top > 4) RQ[z + 7] = RQ[z + 8] = RQ[z + 9] = 1; x = h2; }
    RQ[z] = level + lerp(x0, x, near);
  }
}
/** Beds of rock as a map from smooth height to stepped height: hard beds take little of the smooth slope and stand steep. */
function table(beds) {
  const Z = beds.reduce((a, b) => a + b[0], 0), I = beds.reduce((a, b) => a + b[0] / b[1], 0), K = 512, y = new Float32Array(K + 1), c = new Uint8Array(K + 1), B = [...beds].reverse(); let i = 0, inp = 0, outp = 0;
  for (let k = 0; k <= K; k++) { const t = k / K * Z; while (i < B.length - 1 && t > inp + B[i][0] / B[i][1] / I * Z) { inp += B[i][0] / B[i][1] / I * Z; outp += B[i][0]; i++; } y[k] = outp + (t - inp) * B[i][1] * I / Z; c[k] = i; }
  const T = { Z, r: 1, g: 1, b: 1, at(h) { const v = h / Z, f = Math.floor(v), t = (v - f) * K, k = t | 0, e = t - k, a = y[k] + (y[k + 1] - y[k]) * e, b = B[c[k]]; T.r = b[2]; T.g = b[3]; T.b = b[4]; return f * Z + a; },
    /** the bed that lies at height h, where the ground has its steps already. Its colour is told against the mean of all beds: the soil map already has the colour of the whole */
    lies(h) { let t = h - Math.floor(h / Z) * Z, i = 0; while (i < B.length - 1 && t > B[i][0]) t -= B[i++][0]; T.r = B[i][2] / M[0]; T.g = B[i][3] / M[1]; T.b = B[i][4] / M[2]; return h; } }, M = [2, 3, 4].map(j => beds.reduce((a, b) => a + b[0] * b[j], 0) / Z); return T;
}
