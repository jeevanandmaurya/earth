// What the graphics card needs to build one piece of ground: small windows cut out of the maps, one table of numbers, and
// rivers, roads, towns and their streets drawn on the piece's grid by the processor. Runs in the chunk workers, see gpuground.js.
// A graphics card counts in 32-bit floats, about half a metre at the size of the Earth. So everything is handed over relative to the
// middle of the piece: map positions and noise lattices as a whole number and a rest, both worked out here in double precision.
import { A, A2, B2, RAD, DEG, clamp, lerp, smooth, hash, faceDir, place } from './math.js';
import { noise } from './noise.js'; import { BW, BH, T as TM, TB, TF, TH, DRY, bilin, expand } from './raster.js';
import { LAM, OCT, L0, L1, P as NUM } from './landform.js'; import { finder } from './towns.js'; import { tint, share } from './city.js'; import { M, TRACT } from './farm.js';

export const GB = 131, NODES = 133, FORMS = 24, OWN = 6, WIN = 512, ROWS = 512, FROWS = 384, TABW = 1024, TABH = 2, FIRST = 5, LAST = 13;
// ---- the table of a piece, in texels of four numbers
export const TAB = { mid: 0, map: 1, shape: 2, turn: 3, flags: 4, hgt: 5, hgt2: 6, atlas: 7, low: 8, tile: 9, color: 10, warm: 11, people: 12, farm: 13, rows: 14, kbil: 27, forms: 28, lot: 34, slots: 35 };
/** noise lattices every piece uses: name -> [lattice steps per metre, shift x, y, z] */
const SHARED = {}; for (let i = 0; i < OCT; i++) SHARED['oct' + i] = [1 / LAM[i], i * 17.31, -i * 17.31, i * 8.655]; for (let i = 0; i < OCT; i++) SHARED['rib' + i] = [1 / (LAM[i] * 1.05), 0, 0, 0];
Object.assign(SHARED, { n230: [230 / A, 0, 0, 0], n900: [900 / A, 0, 0, 0], n230b: [230 / A, 7, 0, 0], n900b: [900 / A, 0, 7, 0], n5000: [5000 / A, 0, 0, 0], n90: [90 / A, 0, 0, 0], n9000: [9000 / A, 0, 0, 0], n41000: [41000 / A, 0, 0, 0], n700: [700 / A, 0, 0, 0], n14: [14 / A, 0, 0, 0] });
for (const m of [260, 7000, 1400, 240, 31, 9000, 300, 170, 900, 2300, 38000, 1100, 190, 700, 5000, 420, 1900, 3100, 70, 1700]) SHARED['m' + m] = [1 / m, 0, 0, 0];
const NAMES = Object.keys(SHARED).concat(['moraine', 'crevasse', 'sastrugi']), SLOT = Object.fromEntries(NAMES.map((k, i) => [k, i])), OWN0 = NAMES.length, LISTS = TAB.slots + (OWN0 + FORMS * OWN) * 2;
const SUMMIT = 8, VOLCANO = 3;

// ---- numbers that are the same for every piece: forms, rocks, climates, farm systems
const FEATURES = ['cirques', 'bumps', 'pits', 'lava', 'cones', 'drumlin', 'ridges', 'barchan', 'stars', 'polygons', 'paint', 'strata', 'terraces', 'lakes'];
/** lattices of one form: [metres per step ...] in the order its features come */
function lattices(f) {
  const o = [], at = {}, put = (k, ...m) => { at[k] = o.length; o.push(...m); };
  if (f.cirques) put('cirques', f.cirques.spacing_m); if (f.bumps) put('bumps', f.bumps.spacing_m, f.bumps.clump_m || 1e4, f.bumps.spacing_m / 3, f.bumps.spacing_m / 10); if (f.pits) put('pits', f.pits.spacing_m); if (f.cones) put('cones', f.cones.spacing_m); if (f.drumlin) put('drumlin', f.drumlin.spacing_m);
  if (f.ridges) { const L = f.ridges.spacing_m; put('ridges', L * 3.1, L * .9, L * f.ridges.stretch, L * 14, L / 7.3 * 1.6); } if (f.barchan) put('barchan', f.barchan.spacing_m); if (f.stars) put('stars', f.stars.spacing_m); if (f.polygons) put('polygons', f.polygons.size_m);
  if (o.length > OWN) throw Error('too many lattices for one landform: raise OWN in gpukit.js'); return { o, at };
}
/** tables and shader constants, made once from the data tree */
export function tables(T) {
  const L = T.land, W = 32, F = L.F, C = L.coasts, rows = {}, beds = []; let n = 0; const row = (k, c) => { rows[k] = n; n += c; }; row('forms', F.length); row('coasts', C.length); row('rocks', 1); row('biomes', Math.ceil(T.biomes.length * 2 / W)); row('farms', Math.ceil(T.farm.sys.length * 2 / W));
  const d = new Float32Array(W * n * 4), set = (r, t, ...v) => d.set(v, (r * W + t) * 4), head = (r, f) => { const w = f.w; f.v.forEach((v, i) => d[r * W * 4 + i] = v); d[r * W * 4 + 13] = f.weight; d[r * W * 4 + 14] = f.zone; d[r * W * 4 + 15] = f.volcano; set(r, 4, f.rock ? f.rock.reduce((a, v, i) => a | v << i, 0) : -1, ...(w.relief || [0, 0]), w.relief ? 1 : 0); set(r, 5, ...(w.dry || [0, 0]), w.dry ? 1 : 0, f.f.sand || f.f.flat ? 1 : 0); set(r, 6, ...(w.warm || [0, 0]), w.warm ? 1 : 0, w.iced ? 1 : 0); };
  F.forEach((g, i) => { const f = g.f, r = i, a = lattices(f).at; let t; head(r, g); set(r, 7, g.seed, FEATURES.reduce((s, k, b) => f[k] ? s | 1 << b : s, 0));
    if ((t = f.cirques)) set(r, 8, t.spacing_m, t.radius, t.share, t.depth_m); if ((t = f.bumps)) { set(r, 9, t.spacing_m, t.radius, t.share, t.height_m); set(r, 10, t.wall, t.top, t.talus || 0, t.rough || 0); set(r, 11, ...t.tint, t.clump_m || 0); } if ((t = f.pits)) set(r, 12, t.spacing_m, t.radius, t.share, t.depth_m);
    if ((t = f.lava)) set(r, 13, t.share, t.lobe_m, t.hummock_m); if ((t = f.cones)) { set(r, 14, t.spacing_m, t.width_m, t.share); set(r, 15, ...t.tint); } if ((t = f.drumlin)) { set(r, 16, t.spacing_m, t.share, t.length_m, t.width_m); set(r, 17, t.height_m); }
    if ((t = f.ridges)) { const z = (t.wind + (t.along ? 90 : 0)) * RAD; set(r, 18, t.spacing_m, t.height_m, t.stretch, t.along ? 1 : 0); set(r, 19, t.stoss, t.lee, t.mottle, t.minor || 0); set(r, 20, Math.sin(z), Math.cos(z)); } if ((t = f.barchan)) { set(r, 21, t.spacing_m, t.height_m, t.share, t.reversed ? 1 : 0); set(r, 22, Math.sin(t.wind * RAD), Math.cos(t.wind * RAD)); }
    if ((t = f.stars)) set(r, 23, t.spacing_m, t.height_m, t.share); if ((t = f.polygons)) set(r, 24, t.size_m, t.trough_m, t.tint); if (f.paint) set(r, 25, ...f.paint); if ((t = f.strata)) { set(r, 26, ...t.slope, g.beds.Z, beds.length); beds.push(g.beds); } if ((t = f.terraces)) set(r, 27, t.step_m, ...t.slope); if ((t = f.lakes)) set(r, 28, t.fill, t.max_slope);
    set(r, 29, a.cirques || 0, a.bumps || 0, a.pits || 0, a.cones || 0); set(r, 30, a.drumlin || 0, a.ridges || 0, a.barchan || 0, a.stars || 0); set(r, 31, a.polygons || 0); });
  C.forEach((g, i) => { head(rows.coasts + i, g); set(rows.coasts + i, 8, g.f.wiggle, g.f.cliff_m, g.f.beach_m, g.f.sand); }); L.rocks.forEach(r => set(rows.rocks, r.i, ...r.tint, r.rough));
  T.biomes.forEach((b, i) => { set(rows.biomes, i * 2, b.cover, b.sand, b.ice, b.dry); set(rows.biomes, i * 2 + 1, b.dry * (b.sand > .3 ? 1.2 : 1)); }); T.farm.sys.forEach((s, i) => { const [lo, hi] = s.s.settled || [4, 16]; set(rows.farms, i * 2, s.s.share, Math.log2(1 + lo), Math.log2((1 + hi) / (1 + lo)), s.s.grove ? 1 : 0); set(rows.farms, i * 2 + 1, s.steep, s.dry ? 1 : 0, 1 - Math.cos(s.s.slope_deg * RAD)); });
  // rock beds: the stepped height and the colour of the bed at 513 places over one pack of beds, read back through the function itself
  const B = new Float32Array(513 * Math.max(1, beds.length) * 4); beds.forEach((b, r) => { for (let k = 0; k <= 512; k++) { const last = k === 512, y = last ? b.at(b.Z * (512 - 1e-7) / 512) : b.at(b.Z * (k + 1e-9) / 512); B.set([y, b.r, b.g, b.b], (r * 513 + k) * 4); } });
  const I = L.ice, G = I.valley_glacier, S = L.sea, num = { G_ROUGH: G.roughness, G_TONGUE: G.tongue, G_MOR: G.moraine.spacing_m, G_MORH: G.moraine.height_m, G_MORS: G.moraine.share, G_CREV: G.crevasse.spacing_m, G_CREVD: G.crevasse.depth_m, G_CREV0: G.crevasse.slope[0], G_CREV1: G.crevasse.slope[1], G_DAMP: I.ice_sheet.damping, G_SAST: I.ice_sheet.sastrugi_m, SEA_DAMP: S.damping, RIVER: T.river, L0, L1, EARTH: A, FLAT: B2 / A2, ECC: 1 - B2 / A2, STEEP: 1 - Math.cos(6 * RAD), TRACT };
  const v3 = v => `vec3(${v.map(real).join(',')})`; let s = ''; for (const k in num) s += `#define ${k} ${real(num[k])}\n`; s += `#define G_ALB ${v3(G.albedo)}\n#define G_MORA ${v3(G.moraine.albedo)}\n`; for (const k in rows) s += `#define R_${k.toUpperCase()} ${rows[k]}\n`; for (const k in TAB) s += `#define T_${k.toUpperCase()} ${TAB[k]}\n`; for (const k in SLOT) s += `#define S_${k.toUpperCase()} ${SLOT[k]}\n`; FEATURES.forEach((k, b) => s += `#define F_${k.toUpperCase()} ${1 << b}\n`);
  s += `#define NCOAST ${C.length}\n#define FORMS ${FORMS}\n#define OWN ${OWN}\n#define S_OWN ${OWN0}\n#define T_LISTS ${LISTS}\n#define OCT ${OCT}\n#define GB ${GB}\n#define NODES ${NODES}\n#define TABW ${TABW}\n#define TABH ${TABH}\n#define FROWS ${FROWS}\n#define SUMMIT ${SUMMIT}\n#define VOLCANO ${VOLCANO}\nconst float LAM[${OCT}]=float[${OCT}](${LAM.map(real).join(',')});\nconst float LLAM[${OCT}]=float[${OCT}](${LAM.map(v => real(Math.log(v))).join(',')});\n`;
  return { defs: s, forms: d, rows: n, beds: B, nbeds: Math.max(1, beds.length), farm: T.farm.map };
}
const real = v => { const s = String(Math.fround(v) === v ? v : +v.toPrecision(12)); return /[.e]/.test(s) ? s : s + '.'; };

// ---- cutting windows
class Sheet { // shelves on a sheet w wide
  constructor(w, h, Kind, n) { this.w = w; this.h = h; this.n = n; this.d = new Kind(w * h * n); this.x = this.y = this.r = 0; }
  take(w, h) { if (w > this.w) return null; if (this.x + w > this.w) { this.y += this.r; this.x = this.r = 0; } if (this.y + h > this.h) return null; const o = [this.x, this.y]; this.x += w; this.r = Math.max(this.r, h); return o; }
  used() { return this.y + this.r; }
}
const mod = (v, m) => ((v % m) + m) % m;
let bytes = null, floats = null;

/** Everything for one piece, or null when the processor should build it: outside levels 5-13, near the poles, over reefs or famous rocks, where a mapped tile meets one that is not */
export function kit(T, f, l, x, y, tileAt, lived = null) {
  if (l < FIRST || l > LAST) return null; const S = 2 / (1 << l), u0 = -1 + x * S, v0 = -1 + y * S, st = S / 128, cell = A * Math.PI / 2 / (1 << l) / 128, cd = faceDir(f, u0 + S / 2, v0 + S / 2), b = T.base, land = T.land;
  const lat = Math.asin(clamp(cd[2], -1, 1)) * DEG, lon = Math.atan2(cd[1], cd[0]) * DEG, form = cell < L0 / 2, step = !form ? 1 : cell < 320 ? 4 : cell < 700 ? 2 : 1, ns = 128 / step + 5; if (Math.abs(lat) > 84) return null;
  // how far the piece and the nodes around it reach, in degrees from its middle
  let a0 = 0, a1 = 0, b0 = 0, b1 = 0; const lo = form ? -2 * step : -1, hi = 128 - lo, seenT = new Set(); for (let j = 0; j <= 16; j++) for (let k = 0; k <= 16; k++) { if (j % 16 && k % 16) continue; const n = faceDir(f, u0 + (lo + (hi - lo) * k / 16) * st, v0 + (lo + (hi - lo) * j / 16) * st); let e = Math.atan2(n[1], n[0]) * DEG - lon; if (e > 180) e -= 360; if (e < -180) e += 360; const m = Math.asin(n[2]) * DEG - lat; a0 = Math.min(a0, e); a1 = Math.max(a1, e); b0 = Math.min(b0, m); b1 = Math.max(b1, m); }
  { const pad = (a1 - a0) * .01, q = (b1 - b0) * .01; a0 -= pad; a1 += pad; b0 -= q; b1 += q; } if (a1 - a0 > 40) return null;
  // the map tiles: all mapped the same way, or none
  const tu = (lon + 180) / 7.5, tv = (90 - lat) / 7.5, ti = Math.floor(tu), tj = Math.floor(tv), tl = []; let kind = -1; for (let j = Math.floor(tv - b1 / 7.5); j <= Math.floor(tv - b0 / 7.5); j++) for (let i = Math.floor(tu + a0 / 7.5); i <= Math.floor(tu + a1 / 7.5); i++) { const t = tileAt(mod(i, 48), clamp(j, 0, 23)), k = t ? t.fine ? 2 : 1 : 0; if (kind >= 0 && kind !== k) return null; kind = k; if (t) { t.look = tileAt; t.far = cell > 700; tl.push([i, j, t]); } }
  const main = tl.find(t => t[0] === ti && t[1] === tj)?.[2] || null, far = cell > 700;
  let near = land.near(cd, cell * 100, b); if (near && (near.R.length || near.K.length)) return null;
  // tiles the piece itself touches, in the order the processor meets them
  const seen = new Set(); if (kind) { if (tl.length === 1) seen.add(tl[0]); else for (let j = 0; j < GB; j++) for (let k = 0; k < GB; k += j && j < GB - 1 ? GB - 1 : 1) { const n = faceDir(f, u0 + (k - 1) * st, v0 + (j - 1) * st), tx = clamp((Math.atan2(n[1], n[0]) * DEG + 180) / 7.5 | 0, 0, 47), ty = clamp((90 - Math.asin(n[2]) * DEG) / 7.5 | 0, 0, 23), q = tl.find(t => mod(t[0], 48) === tx && t[1] === ty); if (q) seen.add(q); } for (const q of seen) near = land.tops(near, q[2], cd, cell * 100); }
  if (near && LISTS + near.S.length * SUMMIT + near.V.length * VOLCANO > TABW * TABH) return null;

  const tab = new Float32Array(TABW * TABH * 4), set = (t, ...v) => tab.set(v, t * 4); bytes ||= new Sheet(WIN, ROWS, Uint8Array, 4); floats ||= new Sheet(WIN, FROWS, Float32Array, 1); bytes.x = bytes.y = bytes.r = floats.x = floats.y = floats.r = 0; let fail = false;
  /** a window of a map with s samples a degree, sample 0 at offset o: put(d, at, i, j) copies sample (i, j). Leaves [whole x, rest x, whole y, rest y] of the middle in the table */
  const cut = (sheet, t, s, o, m0, m1, copy) => { const X = (lon + 180) * s + o, Y = (90 - lat) * s + o, x0 = Math.floor(X + a0 * s) - m0, x1 = Math.floor(X + a1 * s) + m1, y0 = Math.floor(Y - b1 * s) - m0, y1 = Math.floor(Y - b0 * s) + m1, w = x1 - x0 + 1, h = y1 - y0 + 1, q = sheet.take(w, h); if (!q) { fail = true; return; } copy(sheet.d, q[1] * sheet.w + q[0], x0, y0, w, h); const Xi = Math.floor(X), Yi = Math.floor(Y); set(t, q[0] + Xi - x0, X - Xi, q[1] + Yi - y0, Y - Yi); };
  // heights: 460 m, one minute or a tenth of a degree. The slope looks .0117 degrees to all sides
  const c0 = Math.max(.15, Math.cos((Math.abs(lat) + b1 - b0) * RAD)), spd = kind === 2 && !far ? TF / 7.5 : kind ? TM / 7.5 : 10, mh = Math.ceil(.0117 / c0 * spd) + 2; let ref = 0;
  const own = kind === 2 && !far ? (i, j) => main.half(i, j) / 2 : (i, j) => main.minute(i + 2, j + 2);
  cut(floats, TAB.hgt, spd, -.5, mh, mh + 1, (d, at, x0, y0, w, h) => {
    if (!kind) { for (let j = 0; j < h; j++) { const r = clamp(y0 + j, 0, BH - 1) * BW; for (let i = 0; i < w; i++) d[at + j * WIN + i] = expand(b.v[r + mod(x0 + i, BW)]); } }
    else { const fine = kind === 2 && !far, B = fine ? 4 : 1, k = fine ? .5 : 1; // block by block
      for (let v = Math.floor(y0 / TM); v * TM < y0 + h; v++) for (let u = Math.floor(x0 / TM); u * TM < x0 + w; u++) { const t = tileAt(mod(Math.floor(u / B), 48), Math.floor(v / B)), i0 = Math.max(x0, u * TM), i1 = Math.min(x0 + w, u * TM + TM), j0 = Math.max(y0, v * TM), j1 = Math.min(y0 + h, v * TM + TM); if (t && !!t.fine === (kind === 2)) { const a = fine ? t.block(mod(v, 4) * 4 + mod(u, 4)) : t.h; for (let j = j0; j < j1; j++) { let p = (j - v * TM + 2) * TB + i0 - u * TM + 2, q = at + (j - y0) * WIN + i0 - x0; for (let i = i0; i < i1; i++) d[q++] = a[p++] * k; } } else for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) d[at + (j - y0) * WIN + i - x0] = own(i - ti * TM * B, j - tj * TM * B); } }
    ref = Math.round(d[at + (h >> 1) * WIN + (w >> 1)]); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[at + j * WIN + i] -= ref; });
  if (fail) return null; set(TAB.hgt2, spd, ref, kind === 2 && !far ? .003 : .006);
  if (form) cut(floats, TAB.low, 10, -.5, 1, 3, (d, at, x0, y0, w, h) => { for (let j = 0; j < h; j++) { const r = clamp(y0 + j, 0, BH - 1) * BW; for (let i = 0; i < w; i++) d[at + j * WIN + i] = expand(b.v[r + mod(x0 + i, BW)]); } });
  // relief, rock, landform zones, glaciers. The borders of rocks are bent by up to 7.1 cells
  let r0 = 255, r1 = 0; const rocks = new Set(), zones = new Set(); let iced = false;
  cut(bytes, TAB.atlas, 10, -.5, form ? 8 : 0, form ? 9 : 1, (d, at, x0, y0, w, h) => { for (let j = 0; j < h; j++) { const r = clamp(y0 + j, 0, BH - 1) * BW; for (let i = 0; i < w; i++) { const p = r + mod(x0 + i, BW), q = (at + j * WIN + i) * 4, k = b.rock[p]; d[q] = b.relief[p]; d[q + 1] = k; d[q + 2] = b.zone[p]; d[q + 3] = b.glacier[p]; r0 = Math.min(r0, b.relief[p]); r1 = Math.max(r1, b.relief[p]); rocks.add(k & 15); zones.add(b.zone[p]); if (k & 16) iced = true; } } });
  // climate, water level and towns: 30 samples a degree in tiles, with a border each, so tiles lie side by side; else the coarse map
  const patch = (n, copy) => { const x0 = Math.floor(tu + a0 / 7.5), x1 = Math.floor(tu + a1 / 7.5), y0 = Math.floor(tv - b1 / 7.5), y1 = Math.floor(tv - b0 / 7.5), s = n - 2, /* first and last sample wanted, counted on from tile to tile */ X0 = x0 * n + clamp(Math.floor((tu + a0 / 7.5 - x0) * s - .6), 0, n - 1), X1 = x1 * n + clamp(Math.ceil((tu + a1 / 7.5 - x1) * s + 2), 0, n - 1), Y0 = y0 * n + clamp(Math.floor((tv - b1 / 7.5 - y0) * s - .6), 0, n - 1), Y1 = y1 * n + clamp(Math.ceil((tv - b0 / 7.5 - y1) * s + 2), 0, n - 1), w = X1 - X0 + 1, h = Y1 - Y0 + 1, q = bytes.take(w, h); if (!q) { fail = true; return; } for (const [ti, tj, m] of tl) for (let j = Math.max(Y0, tj * n), j1 = Math.min(Y1, tj * n + n - 1); j <= j1; j++) for (let i = Math.max(X0, ti * n), i1 = Math.min(X1, ti * n + n - 1); i <= i1; i++) copy(bytes.d, ((q[1] + j - Y0) * WIN + q[0] + i - X0) * 4, m, (j - tj * n) * n + i - ti * n); return [q[0] - X0 + ti * n, q[1] - Y0 + tj * n]; };
  if (kind) { const g = patch(TH, (d, q, t, p) => { d[q] = t.kg[p]; d[q + 1] = t.level[p] & 255; d[q + 2] = t.level[p] >> 8 & 255; d[q + 3] = t.urban[p]; }); if (fail) return null; set(TAB.tile, tu - ti, tv - tj, ...g); if (tl.every(t => t[2].color)) { const c = patch(452, (d, q, t, p) => { const C = t.color; d[q] = C[p * 4]; d[q + 1] = C[p * 4 + 1]; d[q + 2] = C[p * 4 + 2]; }); if (fail) return null; set(TAB.color, ...c, 1); } }
  else cut(bytes, TAB.kbil, 10, -.5, 1, 2, (d, at, x0, y0, w, h) => { for (let j = 0; j < h; j++) { const r = clamp(y0 + j, 0, BH - 1) * BW; for (let i = 0; i < w; i++) { const p = r + mod(x0 + i, BW), q = (at + j * WIN + i) * 4; d[q] = b.kg[p]; d[q + 1] = b.level[p] & 255; d[q + 2] = b.level[p] >> 8 & 255; d[q + 3] = 0; } } });
  b.warmest(0, 0, 0); cut(bytes, TAB.warm, 1, -.5, 0, 1, (d, at, x0, y0, w, h) => { for (let j = 0; j < h; j++) { const r = clamp(y0 + j, 0, 179) * 360; for (let i = 0; i < w; i++) d[(at + j * WIN + i) * 4] = b.warm[r + mod(x0 + i, 360)] + 128; } });
  const pe = T.people, PN = 1440 * 720; cut(bytes, TAB.people, 4, -.5, 0, 1, (d, at, x0, y0, w, h) => { for (let j = 0; j < h; j++) { const r = clamp(y0 + j, 0, 719) * 1440; for (let i = 0; i < w; i++) { const p = r + mod(x0 + i, 1440), q = (at + j * WIN + i) * 4; d[q] = pe ? pe[p] : 0; d[q + 1] = pe ? pe[PN + p] : 0; d[q + 2] = pe && pe.length >= PN * 3 ? pe[2 * PN + p] : 255; d[q + 3] = 0; } } });
  if (fail) return null;
  // farm tracts: rows of latitude with their own width
  { const N = lat * M, L = lon * M, bc = Math.floor(N / TRACT); set(TAB.farm, N - bc * TRACT, bc, M); const fx = (lon + 180) * 2, fy = (90 - lat) * 2; set(TAB.lot, Math.floor(fx), fx - Math.floor(fx), Math.floor(fy), fy - Math.floor(fy)); /* the half-degree farm map */ for (let k = -6; k <= 6; k++) { const cr = Math.cos((bc + k + .5) * TRACT / (M * DEG)), W = Math.round(TRACT / cr / 64) * 64, a = Math.floor(L / W); set(TAB.rows + k + 6, cr, W, a, L - a * W); } }
  // which landforms can occur here at all
  let nf = 0; if (form) { const R = v => (v / 6) ** 2, lo = R(r0), hi = R(r1), kinds = new Set(near ? near.V.map(v => v.kind) : []); let c = 0; land.F.forEach((g, i) => { const w = g.w; if (i) { if (g.zone >= 0 ? !zones.has(g.zone) : g.volcano >= 0 ? !kinds.has(g.volcano) : (g.rock && ![...rocks].some(r => g.rock[r])) || (w.iced && !iced) || (w.relief && (hi <= w.relief[0] / 1.35 || lo >= w.relief[1] * 1.35))) return; } c++; if (c <= FORMS) tab[TAB.forms * 4 + c - 1] = i; }); if (c > FORMS) return null; nf = c; }
  // noise lattices: the cell the middle of the piece lies in, and where in it
  const Pc = [cd[0] * A, cd[1] * A, cd[2] * A], slot = (i, k, ox, oy, oz, ky = k, kz = k) => { const X = Pc[0] * k + ox, Y = Pc[1] * ky + oy, Z = Pc[2] * kz + oz, a = Math.floor(X), c = Math.floor(Y), e = Math.floor(Z), o = (TAB.slots + i * 2) * 4; tab[o] = a; tab[o + 1] = c; tab[o + 2] = e; tab[o + 3] = k; tab[o + 4] = X - a; tab[o + 5] = Y - c; tab[o + 6] = Z - e; };
  for (const k in SHARED) slot(SLOT[k], ...SHARED[k]); if (form) { const G = land.ice.valley_glacier; slot(SLOT.moraine, 1 / (G.moraine.spacing_m * 5), 0, 0, 0); slot(SLOT.crevasse, 1 / (G.crevasse.spacing_m * 2.6), 0, 0, 0); slot(SLOT.sastrugi, 1 / 60, 0, 0, 0, 1 / 14, 1 / 30); for (let i = 0; i < nf; i++) { const g = land.F[tab[TAB.forms * 4 + i]]; (g.latt ||= lattices(g.f).o).forEach((m, j) => slot(OWN0 + i * OWN + j, 1 / m, 0, 0, 0)); } }
  // summits and volcanoes in reach
  let at = LISTS; if (near) { for (const s of near.S) { const q = [...seen].find(q => q[2] === s.t); if (!q) continue; const c = Math.sqrt(1 - s.n[2] * s.n[2]); set(at, (s.n[0] - cd[0]) * A, (s.n[1] - cd[1]) * A, (s.n[2] - cd[2]) * A, s.h); set(at + 1, ...s.n, c); set(at + 2, ...(s.e || [0, 0]), s.k, s.crater); set(at + 3, q[0] - ti, q[1] - tj); if (s.R) tab.set(s.R, (at + 4) * 4); at += SUMMIT; } }
  const nS = (at - LISTS) / SUMMIT; if (near) for (const v of near.V) { const e = land.volc[v.kind].edifice, H = v.h - v.foot, rc = Math.min(e.crater * H * .9, e.reach_m * .3); set(at, (v.n[0] - cd[0]) * A, (v.n[1] - cd[1]) * A, (v.n[2] - cd[2]) * A, e.reach_m); set(at + 1, v.h, v.foot, H + rc * e.steep * H / e.reach_m * .9, rc); set(at + 2, e.steep, e.bowl, v.kind); at += VOLCANO; }
  let split = 0; if (form && step > 1) while (split < OCT && LAM[split] >= 10 * step * cell) split++;

  // ---- lines and lists: drawn on the grid here
  let P = null, LA = null, LO = null; const grid = () => { if (P) return; P = new Float64Array(GB * GB * 3); for (let j = 0, i = 0; j < GB; j++) for (let k = 0; k < GB; k++, i += 3) { const n = faceDir(f, u0 + (k - 1) * st, v0 + (j - 1) * st); P[i] = n[0]; P[i + 1] = n[1]; P[i + 2] = n[2]; } }, places = () => { if (LA) return; grid(); LA = new Float64Array(GB * GB); LO = new Float64Array(GB * GB); for (let i = 0; i < GB * GB; i++) { LA[i] = Math.asin(clamp(P[i * 3 + 2], -1, 1)) * DEG; LO[i] = Math.atan2(P[i * 3 + 1], P[i * 3]) * DEG; } };
  const own2 = [...seen].map(q => q[2]); let BU = null, riv = null, way = null, town = null; T.lived = lived; if (lived) { places(); BU = lived.paint(LA, LO, GB, cell, finder(f, l, x, y)); }
  if (kind && cell < 900) { grid(); riv = T.carve(f, u0, v0, st, cell, own2, 0); } if (kind && cell < 45) { grid(); way = T.carve(f, u0, v0, st, cell, own2, 1); }
  if (cell < 30 && kind) town = streets(T, lived?.city, BU, places, () => LA, () => LO, () => P, cell);
  const g0 = BU || riv ? new Float32Array(GB * GB * 4) : null; if (g0) for (let i = 0, o = 0; i < GB * GB; i++, o += 4) { if (riv) { g0[o] = riv.d[i]; g0[o + 1] = riv.w[i]; const z = riv.z[i]; g0[o + 2] = z === z ? z : -1e9; } if (BU) g0[o + 3] = BU[i]; }
  let g1 = null, g2 = null; if (way) { g1 = new Float32Array(GB * GB * 4); g2 = new Float32Array(GB * GB * 4); for (let i = 0, o = 0; i < GB * GB; i++, o += 4) { g1[o] = way.d[i]; g1[o + 1] = way.rail[i] ? -way.w[i] : way.w[i]; g1[o + 2] = way.wide[i]; g1[o + 3] = way.sure[i]; g2[o] = way.at[i * 2]; g2[o + 1] = way.at[i * 2 + 1]; g2[o + 2] = way.bed[i]; } }

  // middle of the piece at about its height: only a point to count from, so the map's height will do
  let mid = main ? main.height(lat, lon) : b.height(lat, lon); { let s = 0, n = 0; for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const n3 = faceDir(f, u0 + S * (.1 + .4 * k), v0 + S * (.1 + .4 * j)), la = Math.asin(n3[2]) * DEG, lo = Math.atan2(n3[1], n3[0]) * DEG, t = kind ? tl.find(q => mod(q[0], 48) === Math.floor((lo + 180) / 7.5) && q[1] === Math.floor((90 - la) / 7.5))?.[2] : null; if (kind && !t) continue; s += t ? t.height(la, lo) : b.height(la, lo); n++; } if (n) mid = s / n; } mid = Math.fround(mid);
  const Q = Math.PI / 4, ta = Math.tan((u0 + S / 2) * Q), tb = Math.tan((v0 + S / 2) * Q); set(TAB.mid, ...cd, mid); set(TAB.map, ta, tb, 1 / Math.sqrt(1 + ta * ta + tb * tb), st * Q); set(TAB.shape, f, cell, step, split);
  set(TAB.turn, Math.cos(lat * RAD), Math.sin(lat * RAD), lat, lon); const on = [form, kind > 0, kind === 2, kind === 2 && !far, !!near, !!BU, !!riv, !!way, !!town]; set(TAB.flags, on.reduce((a, v, i) => v ? a | 1 << i : a, 0), nf, nS, at > LISTS + nS * SUMMIT ? (at - LISTS - nS * SUMMIT) / VOLCANO : 0); set(TAB.color, tab[TAB.color * 4], tab[TAB.color * 4 + 1], tab[TAB.color * 4 + 2], T.epoch.people); set(TAB.hgt2, tab[TAB.hgt2 * 4], ref, tab[TAB.hgt2 * 4 + 2], T.epoch.sea_level_m); tab[TAB.farm * 4 + 3] = T.epoch.temperature_c;
  const k = { gpu: 1, tab: tab.slice(0, Math.max(at, TABW) * 4), at, ns: form ? ns : 0, bytes: bytes.d.slice(0, bytes.used() * WIN * 4), floats: floats.d.slice(0, floats.used() * WIN), g0, g1, g2, town, center: place(cd, mid), kit: T.kits.at(lat, lon).key };
  if (k.tab.length > TABW * 4) { const t = new Float32Array(TABW * TABH * 4); t.set(k.tab); k.tab = t; } k.move = [k.tab, k.bytes, k.floats, g0, g1, g2, town].filter(Boolean).map(a => a.buffer); return k;
}
/** for worker.js: the kit of a request, or null */
export function give(T, q, tiles, lived, t0) { if (q.l < FIRST || q.l > LAST) return null; const k = kit(T, q.f, q.l, q.x, q.y, (a, b) => tiles.get(a + '_' + b) || null, lived); if (!k) return null; k.ms = performance.now() - t0; return k; }
/** the colours of town streets, plots and roofs, where there is a town: [r, g, b, what is left of the trees], or -1 for none. The same as in Terrain.townRow() */
function streets(T, city, BU, places, LA, LO, P, cell) {
  if (!BU || !city) return null; places(); const la = LA(), lo = LO(), p = P(); city.paint(la, lo, GB, cell); const s = T.towns.style(la[GB * GB >> 1], lo[GB * GB >> 1]), tree = T.epoch.people, C = [0, 0, 0, 0]; let o = null;
  for (let i = 0; i < GB * GB; i++) { const urb = BU[i] * tree; if (!(urb > .02)) continue; const q = city.spot(i); if (share(q, urb, city) < .5) continue; const n0 = p[i * 3], n1 = p[i * 3 + 1], n2 = p[i * 3 + 2], pn = noise(n0 * 9000, n1 * 9000, n2 * 9000) + .5 * noise(n0 * 41000, n1 * 41000, n2 * 41000); tint(q, s, urb, pn, cell, true, C); if (!o) { o = new Float32Array(GB * GB * 4); for (let j = 3; j < o.length; j += 4) o[j] = -1; } o.set(C, i * 4); } return o;
}
