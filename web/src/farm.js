// Farmland and soil: which farm system owns a place, how its land is divided, what every field looks like today.
// The same field plan is computed here (trees, houses, tests) and in shaders/farm.js (paint). Both use whole-number
// hashes and the same quantised parameters, so a hedge oak stands on the painted hedge.
import { clamp, lerp, hash, part as U, RAD, DEG, toGeo } from './math.js';
import { BW, BH, Base, gunzip } from './raster.js';
export const MAPW = 720, MAPH = 360, ROW0 = 316, SLOT0 = 16, SLOTS = 16, SLOTN = 5, WIDE = SLOT0 + SLOTS * SLOTN; // half-degree map; parameters live in its Antarctic rows
export const M = 111320, TRACT = 38624, TOWN = 9656; // metres per degree; a survey tract is 24 miles, a township 6
const b8 = v => clamp(Math.round(v), 0, 255), lg = (v, k) => v > 0 ? b8(Math.log2(v) * k) : 0, q2 = v => b8(Math.sqrt(clamp(v, 0, 1)) * 255);
const EDGE = ['none', 'path', 'bund', 'hedge', 'ditch', 'wall', 'belt'];
/** Munsell [hue, value, chroma] of dry soil -> linear rgb. ASTM D1535 value curve; red and blue against brightness fitted to the renotation colours of the 35 soil classes in docs/features/ground.yaml (worst error 7 %). */
export function munsell([hue, V, C]) {
  const Y = (1.1914 * V - .22533 * V ** 2 + .23352 * V ** 3 - .020484 * V ** 4 + .00081939 * V ** 5) / 100, x = C / V ** .85, t = hue / 10, f = [x, x * t, x * t * t, x * x, x * x * t, C * V / 50], e = k => Y * Math.exp(f.reduce((s, v, i) => s + v * k[i], 0)), r = e([.6581, -.0125, -.0999, -.0989, -.0304, -.0544]), b = e([-.2471, -.3246, -.0156, -.0934, -.1244, -.2209]); return [r, (Y - .2126 * r - .0722 * b) / .7152, b];
}
/** state of one field: colour of its plants, cover, standing water, height share, loose soil. m: month 0..12 */
export function cropState(crops, seq, m) {
  const mod = v => ((v % 12) + 12) % 12, out = (c, cover, water, grow, till) => ({ c, cover, water, grow, till });
  const life = (d, f) => { const S = d.stages; let i = 0; while (i < S.length - 2 && f > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], t = clamp((f - a[0]) / (b[0] - a[0]), 0, 1); return out(a[1].map((v, k) => lerp(v, b[1][k], t)), lerp(a[2], b[2], t), lerp(a[3], b[3], t), Math.min(1, f * 1.6), 1 - lerp(a[2], b[2], t)); };
  let last = null, since = 99; for (const [id, sow, cut] of seq) { const d = crops[id]; if (cut === undefined) return { ...life(d, mod(m - sow) / 12), grow: 1, till: 0 }; const dur = mod(cut - sow) || 12, t = mod(m - sow); if (t < dur) return life(d, t / dur); const s = mod(m - cut); if (s < since) { since = s; last = d; } }
  const a = last.after; if (a && since < a[2]) return out(a[0], a[1] * (1 - .45 * since / a[2]), 0, .12, .25); return out([.2, .17, .09], .04, 0, 0, 1);
}
/** what the cover map calls grass or scrub although it is part of a farm */
const GRASSY = new Set(['pasture', 'dry_pasture', 'hay_meadow', 'scrub']);
/** 0..1: is this land worked? Needs settlements near enough for the farm system (settled: [none, all] per 1000 km2) and, unless its crops are trees (grove), land too bright for closed forest. people: people.bin */
export function worked(people, lat, lon, s) {
  if (!people) return 1; const W = 1440, H = 720, x = (lon + 180) * 4 - .5, y = clamp((90 - lat) * 4 - .5, 0, H - 1.001), a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, x0 = ((a % W) + W) % W, x1 = (x0 + 1) % W;
  const at = o => (people[o + b * W + x0] * (1 - u) + people[o + b * W + x1] * u) * (1 - v) + (people[o + (b + 1) * W + x0] * (1 - u) + people[o + (b + 1) * W + x1] * u) * v, [lo, hi] = s.settled || [4, 16], q = clamp((at(0) / 25.5 - Math.log2(1 + lo)) / Math.log2((1 + hi) / (1 + lo)), 0, 1);
  return q * q * (3 - 2 * q) * (s.grove ? 1 : at(W * H) / 255);
}
/** worked() and wooded() for points i0..i1 of a grid at LA, LO; S: number of each point's farm system + 1 or 0, sys: the systems */
export function peopleRow(people, sys, S, LA, LO, i0, i1, work, wood) {
  const W = 1440, H = 720, n = i1 - i0, trees = people && people.length >= W * H * 3; if (!people) { for (let k = 0; k < n; k++) { work[k] = S[k] ? 1 : 0; wood[k] = 1; } return; }
  const g = W * H, t = trees ? g * 2 : 0; let cx = 1e9, cy = 1e9, a0 = 0, a1 = 0, a2 = 0, a3 = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, c0 = 0, c1 = 0, c2 = 0, c3 = 0;
  for (let k = 0, i = i0; k < n; k++, i++) {
    const x = (LO[i] + 180) * 4 - .5, y = clamp((90 - LA[i]) * 4 - .5, 0, H - 1.001), a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, u1 = 1 - u, v1 = 1 - v;
    if (a !== cx || b !== cy) { cx = a; cy = b; const l = ((a % W) + W) % W, m = b * W + l, r = b * W + (l + 1) % W; a0 = people[m]; a1 = people[r]; a2 = people[m + W]; a3 = people[r + W]; b0 = people[g + m]; b1 = people[g + r]; b2 = people[g + m + W]; b3 = people[g + r + W]; c0 = people[t + m]; c1 = people[t + r]; c2 = people[t + m + W]; c3 = people[t + r + W]; }
    wood[k] = trees ? ((c0 * u1 + c1 * u) * v1 + (c2 * u1 + c3 * u) * v) / 255 : 1; if (S[k] === 0) { work[k] = 0; continue; }
    const P = sys[S[k] - 1], q = clamp((((a0 * u1 + a1 * u) * v1 + (a2 * u1 + a3 * u) * v) / 25.5 - P.few) / P.many, 0, 1); work[k] = q * q * (3 - 2 * q) * (P.grove ? 1 : ((b0 * u1 + b1 * u) * v1 + (b2 * u1 + b3 * u) * v) / 255); }
}
/** 0..1: can the climate's forest really stand here? The greenest season of the pictures is as dark as woodland (1) or as bright as steppe and prairie (0). people: people.bin, third grid */
export function wooded(people, lat, lon) {
  const W = 1440, H = 720; if (!people || people.length < W * H * 3) return 1; const x = (lon + 180) * 4 - .5, y = clamp((90 - lat) * 4 - .5, 0, H - 1.001), a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, x0 = ((a % W) + W) % W, x1 = (x0 + 1) % W, o = W * H * 2 + b * W;
  return ((people[o + x0] * (1 - u) + people[o + x1] * u) * (1 - v) + (people[o + W + x0] * (1 - u) + people[o + W + x1] * u) * v) / 255;
}
const PC = new Float64Array(27), PK = new Float64Array(4).fill(NaN); // Farm.at: the nine parishes around the last point (x, y, id), and which they were
const NONE = [];
/** the two half-degree maps, the farm system of every place and the soil under it: worked out once, by the worker that opens the world map (worker.js), and handed to the others with it */
export function farmed(tree, base) {
  const A = tree.spheres.anthroposphere, G = tree.spheres.geosphere, codes = tree.climate_index.codes, n = MAPW * MAPH, map = new Uint8Array(n), sc = new Uint8Array(n * 4), land = new Uint8Array(n), soils = Object.values(G.soils).map(s => ({ ...s, c: munsell(s.munsell).map(q2) })), bare = tree.climate_index.biome.map(id => { const g = tree.spheres.biosphere.biomes[id].ground; return 255 * clamp((g.sand || 0) + (g.soil || 0) + (g.gravel || 0), 0, 1); }); // soil: root of rgb of dry ground, share of it without plants
  const rule = (s, j) => ({ j: j + 1, c: s.c, where: s.where, climate: s.climate, lo: s.relief_m ? s.relief_m[0] : 0, hi: s.relief_m ? s.relief_m[1] : 1e9, w: null }), S = Object.values(A.farmland).map(rule), D = soils.map(rule), last = D[D.length - 1], here = (s, code) => !s.climate || s.climate.includes(code), sysOf = codes.map(q => S.filter(s => here(s, q))), soilOf = codes.map(q => D.filter(s => here(s, q) && s.lo <= 0 && s.hi >= 0)); // the rules that a climate can meet at all: asked for each of 260,000 cells
  const at = (w, lon) => { for (let i = 0; i < w.length; i += 2) if (lon >= w[i] && lon <= w[i + 1]) return true; return false; }, N = new Uint8Array(256), OX = [2, 1, 3, 1, 3], OY = [2, 1, 1, 3, 3], { v, level, kg, relief } = base; // w: the stretches of longitude where a rule holds on this row
  for (let y = 0, i = 0; y < MAPH; y++) { const lat = 89.75 - y / 2; for (const L of [S, D]) for (const s of L) if (s.where) s.w = s.where.filter(b => lat >= b[1] && lat <= b[3]).flatMap(b => [b[0], b[2]]); for (let x = 0; x < MAPW; x++, i++) {
    let best = -1, bn = 0, rel = 0, rn = 0; N.fill(0); for (let q = 0; q < 5; q++) { const X = x * 5 + OX[q], Y = y * 5 + OY[q]; if (v[Y * BW + X] <= 0 && level.cell(X, Y) === 0) continue; const c = kg.cell(X, Y), k = ++N[c]; if (k > bn) { bn = k; best = c; } rel += (relief.cell(X, Y) / 6) ** 2; rn++; }
    if (!rn) { sc[i * 4] = 120; sc[i * 4 + 1] = 100; sc[i * 4 + 2] = 74; sc[i * 4 + 3] = 60; continue; } const lon = x / 2 - 179.75, r = rel / rn; let k = 0; if (y < ROW0) for (const s of sysOf[best - 1] || NONE) if (r >= s.lo && r <= s.hi && (!s.w || at(s.w, lon))) { k = s.j; break; } map[i] = k;
    let so = last; for (const s of soilOf[best - 1] || NONE) if (!s.w || at(s.w, lon)) { so = s; break; } land[i] = 1; sc.set(so.c, i * 4); sc[i * 4 + 3] = bare[best - 1]; } }
  { const src = map.slice(); for (let y = 1; y < ROW0; y++) for (let x = 0; x < MAPW; x++) { const i = y * MAPW + x; if (!src[i]) map[i] = src[i - 1] || src[i + 1] || src[i - MAPW] || src[i + MAPW] || 0; } } // one cell out to sea, so coasts keep their fields
  for (let p = 0; p < 2; p++) { const s = sc.slice(), G = land.slice(); for (let y = 1; y < MAPH - 1; y++) for (let x = 0; x < MAPW; x++) { const r = y * MAPW, i = r + x, l = r + (x + MAPW - 1) % MAPW, e = r + (x + 1) % MAPW, u = i - MAPW, d = i + MAPW, w = G[i] * 2, t = w + G[l] + G[e] + G[u] + G[d]; if (!t) continue; land[i] = 1; for (let k = 0; k < 4; k++) sc[i * 4 + k] = (s[i * 4 + k] * w + s[l * 4 + k] * G[l] + s[e * 4 + k] * G[e] + s[u * 4 + k] * G[u] + s[d * 4 + k] * G[d]) / t + .5; } } // soft borders; the sea has no soil and takes its coast's
  return { map, soil: sc };
}
export class Farm {
  /** base: the bundled climate map (needs kg, h, relief) */
  constructor(tree, base) {
    const A = tree.spheres.anthroposphere, G = tree.spheres.geosphere; this.crops = A.crops; this.plants = tree.spheres.biosphere.plants; this.codes = tree.climate_index.codes; this.sys = Object.entries(A.farmland).map(([id, s]) => this.encode(id, s)); this.towns = new Map();
    const m = base.farmed ||= farmed(tree, base); this.map = m.map; this.soil = m.soil;
  }
  encode(id, s) { // one system -> bytes, and the numbers those bytes really stand for
    const b = new Uint8Array(48), e = s.edge, t = s.track, h = s.homes, set = (i, v) => b[i] = v, x2 = v => 2 ** (v / 16);
    [EDGE.indexOf(e.kind), lg(s.parish_m, 16), lg(s.block_m[0], 16), lg(s.block_m[1], 16), b8(s.stagger * 255), lg(s.field_ha * 1e4, 11), b8(s.spread * 32), b8(Math.log2(s.aspect) * 24 + 64), b8(s.jitter * 510), b8(s.wobble[0] * 2), lg(s.wobble[1], 16), b8((((s.turn_deg[0] % 180) + 180) % 180) / 180 * 255), b8(s.turn_deg[1] / 180 * 255), b8(s.pivot * 255), b8(s.terrace_m * 32), b8(e.width_m * 16), b8(t.width_m * 8), t.water ? 255 : 0, b8(s.tram_m * 4), h.plan === 'farms' ? 1 : 0 /* villages are real ones: towns.js */, b8(h.radius_m / 4), b8(h.share * 255), b8(e.gap_m / 2), 0].forEach((v, i) => set(i, v)); e.color.forEach((v, k) => set(24 + k, q2(v))); t.color.forEach((v, k) => set(27 + k, q2(v)));
    const P = { id, s, b, edge: b[0], parish: b[1] ? x2(b[1]) : 0, bx: x2(b[2]), by: x2(b[3]), stagger: b[4] / 255, area: 2 ** (b[5] / 11), spread: b[6] / 32, aspect: 2 ** ((b[7] - 64) / 24), jitter: b[8] / 510, wob: b[9] / 2, wl: x2(b[10]), turn: b[11] / 255 * Math.PI, turnS: b[12] / 255 * Math.PI, pivot: b[13] / 255, terrace: b[14] / 32, ew: b[15] / 16, tw: b[16] / 8, tram: b[18] / 4, plan: b[19], hr: b[20] * 4, hs: b[21] / 255, gap: b[22] * 2 };
    if (!P.parish) { P.bx = TRACT / Math.round(TRACT / P.bx); P.by = TRACT / Math.round(TRACT / P.by); }
    const L = s.crops.map(c => { const q = []; for (let i = 1; i < c.length; i += 3) q.push([c[i], c[i + 1] - 1, c[i + 2] === undefined ? undefined : c[i + 2] - 1]); return { w: c[0], q }; }), tot = L.reduce((a, c) => a + c.w, 0); P.slots = []; for (let i = 0; i < SLOTS; i++) { let r = (i + .5) / SLOTS * tot, k = 0; while (k < L.length - 1 && r > L[k].w) r -= L[k++].w; P.slots.push({ q: L[k].q, jit: (((i * 7) % 16) / 15 - .5) * .55, crop: this.crops[L[k].q[0][0]], id: L[k].q[0][0] }); } P.steep = Math.max(1, s.slope_deg / 6) ** 1.6; { const [lo, hi] = s.settled || [4, 16]; P.few = Math.log2(1 + lo); P.many = Math.log2((1 + hi) / (1 + lo)); } P.dry = !!s.irrigated; P.share = s.share; P.slope = s.slope_deg; P.grove = !!s.grove; { const of = f => P.slots.filter(f).length / SLOTS; P.woody = of(q => q.crop.tree); P.sown = of(q => !q.crop.tree && !GRASSY.has(q.id)); } /* watered land is farmed on sand too */ return P;
  }
  /** Fill the half-degree map: r temperature (already in d), g system; parameters and today's field colours below. */
  write(d, month) {
    this.stamp = (this.stamp || 0) + 1;
    for (let i = 0; i < MAPW * MAPH; i++) { d[i * 4 + 1] = this.map[i]; }
    this.sys.forEach((P, k) => { const o = ((ROW0 + k % (MAPH - ROW0)) * MAPW + Math.floor(k / (MAPH - ROW0)) * WIDE) * 4, px = (i, v) => { for (let j = 0; j < 3; j++) d[o + i * 4 + 1 + j] = v[j]; }; for (let i = 0; i < 10; i++) px(i, [P.b[i * 3], P.b[i * 3 + 1], P.b[i * 3 + 2]]);
      const mean = [0, 0, 0]; let mc = 0; P.now = P.slots.map((s, i) => { const S = cropState(this.crops, s.q, month - s.jit); { const l = S.c[0] * .3 + S.c[1] * .6 + S.c[2] * .1; S.c = S.c.map(v => lerp(v, l, .15)); if (S.c[1] > S.c[0] * 1.2) { if (S.c[1] > .095) { const k = (.095 + (S.c[1] - .095) * .4) / S.c[1]; S.c = S.c.map(v => v * k); } S.c[0] = Math.max(S.c[0], S.c[1] * .72); S.c[2] = Math.max(S.c[2], S.c[1] * .46); } /* a field of leaves is greyer than one leaf: shine, dust, soil and shade between */ } const c = s.crop, seq = s.q.find(([id, sow, cut]) => cut !== undefined && ((month - s.jit - sow) % 12 + 12) % 12 < (((cut - sow) % 12 + 12) % 12 || 12)), g = seq ? this.crops[seq[0]] : c, t = c.tree, at = SLOT0 + i * SLOTN, leaf = t ? this.plants[Object.entries(t.species).sort((a, b) => b[1] - a[1])[0][0]].leaf.color : [0, 0, 0], cc = t ? Math.min(.95, .785 * t.crown_m ** 2 / (t.gap_m * t.row_m)) : 0;
        px(at, S.c.map(q2)); px(at + 1, [b8(S.cover * 255), b8(S.water * 255), q2(g.row_m / 12)]); px(at + 2, [q2(g.height_m * S.grow / 6), b8(S.till * 255), t ? b8(t.crown_m * 16) : 0]); px(at + 3, t ? [b8(t.gap_m * 16), b8(t.row_m * 16), t.wild ? 255 : 0] : [0, 0, 0]); px(at + 4, leaf.map(q2));
        for (let j = 0; j < 3; j++) mean[j] += (S.c[j] * S.cover * (1 - cc) + leaf[j] * .8 * cc) / SLOTS; { const w = S.water * (1 - S.cover * .85), b = (1 - S.cover) * (1 - cc) * (1 - .15 * S.till) / SLOTS; mc += b * ((1 - w) * (1 - .5 * S.water) + w * .22); [.042, .044, .030].forEach((v, j) => { mean[j] += (1 - S.cover) * (1 - cc) * w * v / SLOTS; }); } /* bare ground between, damp where tilled, open water where flooded */ return { ...S, crop: g }; });
      px(10, mean.map(q2)); px(11, [b8((1 - mc) * 255), 0, 0]); });
  }
  /** farm system index + 1 of a township */
  town(a, b, tx, ty, W, cr) { const key = ((a + 600) * 1200 + b + 600) * 16 + tx * 4 + ty; let k = this.towns.get(key); if (k !== undefined) return k; const h = hash(a, b, tx * 4 + ty, 501), lo = (a * W + (tx + .5) * TOWN / cr) / M + (U(h, 1) - .5) * .5, la = (b * TRACT + (ty + .5) * TOWN) / M + (U(h, 2) - .5) * .5; k = this.map[clamp(Math.floor((90 - la) * 2), 0, ROW0 - 1) * MAPW + ((Math.floor((lo + 180) * 2) % MAPW) + MAPW) % MAPW]; if (this.towns.size > 20000) this.towns.clear(); this.towns.set(key, k); return k; }
  tract(lat, lon) { const N = lat * M, L = lon * M, b = Math.floor(N / TRACT), cr = Math.cos((b + .5) * TRACT / (M * DEG)), W = Math.round(TRACT / cr / 64) * 64, a = Math.floor(L / W), x = (L - a * W) * cr, y = N - b * TRACT; return { a, b, cr, W, x, y, k: this.town(a, b, Math.min(3, Math.floor(x / TOWN)), Math.min(3, Math.floor(y / TOWN)), W, cr) }; }
  /** number of the farm system + 1 (0: none) of points i0..i1 of a grid */
  systems(LA, LO, i0, i1, out) {
    let n0 = 1, n1 = 0, l0 = 1, l1 = 0, k = 0; for (let i = i0; i < i1; i++) { const N = LA[i] * M, L = LO[i] * M; if (N > n0 && N < n1 && L > l0 && L < l1) { out[i - i0] = k; continue; } // well inside the same township
      const b = Math.floor(N / TRACT), cr = Math.cos((b + .5) * TRACT / (M * DEG)), W = Math.round(TRACT / cr / 64) * 64, a = Math.floor(L / W), tx = Math.min(3, Math.floor((L - a * W) * cr / TOWN)), ty = Math.min(3, Math.floor((N - b * TRACT) / TOWN));
      out[i - i0] = k = this.town(a, b, tx, ty, W, cr); n0 = b * TRACT + ty * TOWN + .01; n1 = b * TRACT + (ty + 1) * TOWN - .01; l0 = a * W + tx * TOWN / cr + .01; l1 = Math.min(a * W + (tx + 1) * TOWN / cr, (a + 1) * W) - .01; }
  }
  system(lat, lon) { const k = this.tract(lat, lon).k; return k ? this.sys[k - 1] : null; }
  /** The field at a place. Local axes: ux (across the field plan) and uy, as [east, north]. */
  at(lat, lon) {
    const T = this.tract(lat, lon); if (!T.k) return null; const P = this.sys[T.k - 1], tk = hash(T.a, T.b, 77); let px = T.x, py = T.y, ph = tk, th = 0, pd = 1e9;
    if (P.parish) { const S = P.parish, i0 = Math.floor(px / S), j0 = Math.floor(py / S); if (PK[0] !== tk || PK[1] !== i0 || PK[2] !== j0 || PK[3] !== S) { PK[0] = tk; PK[1] = i0; PK[2] = j0; PK[3] = S; for (let j = j0 - 1, o = 0; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++, o += 3) { const h = hash(tk, i, j, 9); PC[o] = (i + .15 + .7 * U(h, 1)) * S; PC[o + 1] = (j + .15 + .7 * U(h, 2)) * S; PC[o + 2] = h; } }
      let d1 = 1e18, d2 = 1e18, a = -1, b = -1; for (let o = 0; o < 27; o += 3) { const u = px - PC[o], v = py - PC[o + 1], d = u * u + v * v; if (d < d1) { d2 = d1; b = a; d1 = d; a = o; } else if (d < d2) { d2 = d; b = o; } }
      const ax = PC[a], ay = PC[a + 1], ex = PC[b] - ax, ey = PC[b + 1] - ay; pd = Math.abs(((ax + PC[b]) / 2 - px) * ex + ((ay + PC[b + 1]) / 2 - py) * ey) / Math.sqrt(ex * ex + ey * ey); ph = PC[a + 2]; th = P.turn + P.turnS * (U(ph, 3) - .5); px -= ax; py -= ay; }
    const c = Math.cos(th), s = Math.sin(th), lx = px * c - py * s, ly = px * s + py * c, k = 2 * Math.PI / P.wl, s0 = U(ph, 4) * 6.2832, s1 = U(ph, 5) * 6.2832; // long side points th clockwise from north
    let qx = lx + P.wob * Math.sin(k * ly + .7 * Math.sin(k * .6 * lx + s1) + s0), qy = ly + P.wob * Math.sin(k * lx + .7 * Math.sin(k * .6 * ly + s0) + s1);
    const J = Math.floor(qy / P.by), xo = P.stagger * P.bx * U(hash(ph, J, 0, 3), 1), I = Math.floor((qx + xo) / P.bx), bh = hash(ph, I, J, 4), bqx = qx - (I * P.bx - xo), bqy = qy - J * P.by; let x0 = I * P.bx - xo, y0 = J * P.by, w = P.bx, l = P.by, h = bh; const bdx = Math.min(qx - x0, x0 + w - qx), bdy = Math.min(qy - y0, y0 + l - qy);
    for (let n = 0; n < 9; n++) { if (w * l < P.area * 2 ** ((U(h, 5) - .5) * 2 * P.spread) * 1.42) break; const cut = .5 + P.jitter * (U(h, 6) - .5); if (w * P.aspect > l) { const m = w * cut, k = clamp(m + P.jitter * .7 * (U(h, 16) - .5) * w * ((qy - y0) / l - .5), w * .12, w * .88), v = qx - x0; qx = x0 + (v < k ? v * m / k : w - (w - v) * (w - m) / (w - k)); if (qx - x0 > m) { x0 += m; w -= m; h = hash(h, 2); } else { w = m; h = hash(h, 1); } } else { const m = l * cut, k = clamp(m + P.jitter * .7 * (U(h, 16) - .5) * l * ((qx - x0) / w - .5), l * .12, l * .88), v = qy - y0; qy = y0 + (v < k ? v * m / k : l - (l - v) * (l - m) / (l - k)); if (qy - y0 > m) { y0 += m; l -= m; h = hash(h, 2); } else { l = m; h = hash(h, 1); } } }
    const fx = qx - x0, fy = qy - y0, ex = Math.min(fx, w - fx), ey = Math.min(fy, l - fy), o = { P, id: h, ph, c, s, fx, fy, w, l, ex, ey, ed: Math.min(ex, ey), bd: Math.min(bdx, bdy, pd), slot: (h >>> 4) & 15, need: .30 + .12 * U(h, 7), yard: 0, pivot: false, off: false };
    if (U(h, 8) < P.pivot && Math.max(w, l) < 1.3 * Math.min(w, l)) { o.pivot = true; o.rr = Math.hypot(fx - w / 2, fy - l / 2); o.off = o.rr > Math.min(w, l) * .5 - 8; }
    if (P.plan === 1 && U(bh, 10) < P.hs) { const R = P.hr, hx = bqx - P.bx * (U(bh, 12) < .5 ? .27 : .73), hy = bqy - R - P.tw; if (Math.abs(hx) < R && Math.abs(hy) < R) { o.yard = 1; o.hx = hx; o.hy = hy; } }
    return o;
  }
  /** Trees and houses that belong to the farm plan, for one scatter chunk. ask(i, j) -> crop share there, put(id, i, j, east, north, size, yaw, ...). */
  grow(n, step, LA, LO, ask, tree, house) {
    const seen = new Set(), pick = (m, r) => { let t = 0; for (const k in m) t += m[k]; r *= t; for (const k in m) { if (r < m[k]) return k; r -= m[k]; } return Object.keys(m)[0]; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const cr = ask(i, j); if (cr < .2) continue; const f = this.at(LA(i, j), LO(i, j)); if (!f) continue; const P = f.P, back = (dx, dy) => [dx * f.c + dy * f.s, -dx * f.s + dy * f.c], once = k => seen.has(k) ? false : (seen.add(k), true), S = P.s;
      if (f.yard > 0) { const g = 24, a = Math.floor(f.hx / g), b = Math.floor(f.hy / g), dx = (a + .5) * g - f.hx, dy = (b + .5) * g - f.hy; if (Math.abs(dx) > step * .75 || Math.abs(dy) > step * .75) continue; const h = hash(f.ph, a, b, f.id), big = P.hr > 40; if (!once('h' + a + ',' + b + ',' + f.ph + f.id)) continue; const [e, m] = back(dx, dy); if (a >= -1 && a <= 0 && b >= -1 && b <= 0 && U(h, 1) < (a === 0 && b === 0 ? 1 : big ? .7 : .35)) house(i, j, e, m, big && a !== 0 ? [15, 28, 7.5] : P.hr < 30 ? [6, 8, 3.6] : [9, 12.5, 6.2], Math.atan2(-f.s, f.c), U(h, 2), U(h, 3)); else if (U(h, 4) < .55) tree(pick(P.s.edge.trees, U(h, 5)), i, j, e + (U(h, 6) - .5) * 9, m + (U(h, 7) - .5) * 9, U(h, 8)); continue; }
      if (cr < f.need) continue; const hr = hash(f.id, i, j, 17);
      if (P.gap && P.edge && Math.min(f.ed) < P.ew / 2 + step * .5 && f.ed < f.bd + 1e-6) { const alongY = f.ex <= f.ey, u = alongY ? f.fy : f.fx, c = Math.floor(u / P.gap), t = (c + .2 + .6 * U(hash(f.ph, c, 23), 1)) * P.gap; if (Math.abs(t - u) < step * .55 && t > 2 && once('e' + f.id + (alongY ? (f.fx < f.w / 2 ? 'a' : 'b') : (f.fy < f.l / 2 ? 'c' : 'd')) + c)) { const side = alongY ? (f.fx < f.w / 2 ? -f.ex : f.ex) : (f.fy < f.l / 2 ? -f.ey : f.ey), [e, m] = alongY ? back(side, t - u) : back(t - u, side); if (U(hr, 2) < .5) tree(pick(S.edge.trees, U(hr, 3)), i, j, e, m, .2 + .8 * U(hr, 4)); } continue; } // half: the neighbour plants the other half
      if (f.off) continue; const tr = P.slots[f.slot].crop.tree; if (tr) { if (f.ed < P.ew / 2 + 2) continue; const alongY = f.l >= f.w, a = alongY ? f.fx : f.fy, u = alongY ? f.fy : f.fx, r = Math.floor(a / tr.row_m), c = Math.floor(u / tr.gap_m + (r & 1) * .5), h = hash(f.id, r, c, 31), wj = tr.wild ? .35 : 0, A = (r + .5 + (U(h, 1) - .5) * 2 * wj) * tr.row_m, V = (c + .5 - (r & 1) * .5 + (U(h, 2) - .5) * 2 * wj) * tr.gap_m; if (Math.abs(A - a) <= Math.max(step * .5, .01) && Math.abs(V - u) <= Math.max(step * .5, .01) && once('t' + f.id + ',' + r + ',' + c)) { const [e, m] = alongY ? back(A - a, V - u) : back(V - u, A - a); tree(pick(tr.species, U(h, 3)), i, j, e, m, tr.wild ? U(h, 4) : .35 + .2 * U(h, 4), tr.crown_m); } continue; }
      if (S.field_trees.per_ha && U(hr, 5) < S.field_trees.per_ha * step * step / 1e4) tree(pick(S.field_trees.species, U(hr, 6)), i, j, 0, 0, .3 + .7 * U(hr, 7)); }
  }
}
/** chunk centre -> [lon metres high, low, lat metres high, low]: split so 32-bit floats keep centimetres */
export function anchor(c) { const g = toGeo(c), L = g.lon * M, N = g.lat * M, a = Math.floor(L / 1024) * 1024, b = Math.floor(N / 1024) * 1024; return [a, L - a, b, N - b]; }
/** offset p from a chunk centre -> [d lon metres, d lat metres, height]. Mirrored in TERRAIN_VS. */
export function chart(p, a) { const lat = (a[2] + a[3]) / M * RAD, lon = (a[0] + a[1]) / M * RAD, sl = Math.sin(lat), cl = Math.cos(lat), so = Math.sin(lon), co = Math.cos(lon), e = -p[0] * so + p[1] * co, n = -(p[0] * co + p[1] * so) * sl + p[2] * cl, u = (p[0] * co + p[1] * so) * cl + p[2] * sl, w = 1 / Math.sqrt(1 - .00669438 * sl * sl), Rn = 6378137 * w, Rm = 6335439.3 * w * w * w, rho = Rn * cl + u * cl - n * sl, dr = e * e / (Math.hypot(rho, e) + rho), n2 = n - dr * sl, u2 = u + dr * cl, t = Math.atan(n2 / (Rm + u2)); return [Math.atan(e / rho) * DEG * M, t * DEG * M, u2 + n2 * n2 / (2 * Rm)]; }
/** The map of the world, opened: heights, climate, rock, and the farm maps that follow from it. That takes half a second, so one worker does it and answers the others over a port
 *  (give() below) with a finished copy. Without a port, or when no answer comes, it is opened here */
export async function maps(blob, tree, port = null) {
  if (port) { const o = await new Promise(ok => { let t = setTimeout(ok, 1500, null); port.onmessage = e => { clearTimeout(t); if (e.data.wait) t = setTimeout(ok, 10000, null); else ok(e.data.base); }; port.postMessage(1); }); port.close(); if (o) return Base.wake(o); console.warn('no copy of the world map came, opening it here'); }
  const b = new Base(await gunzip(blob)); b.farmed = farmed(tree, b); return b;
}
/** answers one question of maps(): open() gives a promise of the opened map */
export const give = (port, open) => { port.onmessage = async () => { port.postMessage({ wait: 1 }); /* I am there: one that has died says nothing */ let base = null; try { base = { ...await open() }; } catch { /* whoever asked opens it alone */ } port.postMessage({ base }); }; };
