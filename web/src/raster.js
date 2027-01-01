// Decodes and samples the real-world base maps (byte layout: docs/DATA.md).
import { fine as finer, PER } from './relief.js'; import { clamp, normal, A, enu } from './math.js';
import { decode, quant } from './wavelet.js'; import { open } from './basefile.js'; import { Sheet } from './sheet.js';
export const BW = 3600, BH = 1800, T = 450, TB = 454, TH = 227, DRY = -32000;
export const gunzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
let serial = 0; // numbers the maps and tiles
const planes = (b, o, n) => { const r = new Int16Array(n); for (let i = 0; i < n; i++) r[i] = b[o + i] | b[o + n + i] << 8; return r; };
const undelta = (r, w) => { for (let i = 0; i < r.length; i++) if (i % w) r[i] += r[i - 1]; return r; };
/** middle (unit direction) and radius in metres of a line, points in tiles from the corner of tile tx, ty */
const extent = (p, tx, ty) => { let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.min(b, p[i + 1]); c = Math.max(c, p[i]); d = Math.max(d, p[i + 1]); } const at = (x, y) => normal(90 - (y + ty) * 7.5, (x + tx) * 7.5 - 180), n = at((a + c) / 2, (b + d) / 2); let r = 0; for (const [x, y] of [[a, b], [c, b], [a, d], [c, d]]) { const m = at(x, y); r = Math.max(r, Math.hypot(m[0] - n[0], m[1] - n[1], m[2] - n[2]) * A); } return { n, r }; };
export const expand = v => v < 0 ? -v * v / 64 : v * v / 64;           // stored = sign(h) * sqrt(|h|) * 8
const rnd = x => { const f = Math.floor(x), d = x - f; return d > .5 || (d === .5 && (f & 1)) ? f + 1 : f; }; // numpy's half-to-even

export class Base {
  constructor(b) {
    this.id = -1 - serial++; const { end, ...maps } = open(b, (k, a) => k === 'v' ? a : new Sheet(a, BW, BH)) /* 57 -> 19 MB in every worker */; Object.assign(this, maps); /* heights stay as they are stored, v, see expand(): as metres they would take 26 MB more in every worker */ this.atlas(b, end);
  }
  /** the same maps, opened by another worker: a copy of its Base, as a message brings it */
  static wake(o) { const b = Object.assign(Object.create(Base.prototype), o, { id: -1 - serial++ }); for (const k of ['relief', 'kg', 'level', 'rock', 'zone', 'glacier']) b[k] = Sheet.wake(o[k]); return b; }
  /** volcanoes and reefs. The maps rock (class + 16 where the last ice age left ice), zone (number) and glacier (share) belong to them (pipeline/build_forms.py) */
  atlas(b, o) {
    const d = new DataView(b.buffer, b.byteOffset), nv = d.getUint32(o, true), nr = d.getUint32(o + 4, true); o += 8; this.volcanoes = []; this.reefs = [];
    for (let i = 0; i < nv; i++, o += 16) { const lat = d.getFloat32(o, true), lon = d.getFloat32(o + 4, true); this.volcanoes.push({ lat, lon, h: d.getFloat32(o + 8, true), kind: d.getFloat32(o + 12, true), n: normal(lat, lon) }); }
    for (let i = 0; i < nr; i++) { // outline in metres on the plane that touches Earth at its middle
      const k = d.getUint16(o, true), closed = d.getUint16(o + 2, true) === 1; let x = d.getInt32(o + 4, true), y = d.getInt32(o + 8, true); o += 12; const g = [[x, y]]; for (let j = 1; j < k; j++, o += 4) g.push([x += d.getInt16(o, true), y += d.getInt16(o + 2, true)]);
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [a, c] of g) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, c); y1 = Math.max(y1, c); }
      const F = enu((y0 + y1) / 2e4, (x0 + x1) / 2e4), p = new Float64Array(k * 2); let r = 0; g.forEach(([a, c], j) => { const m = normal(c / 1e4, a / 1e4), w = A / (m[0] * F.u[0] + m[1] * F.u[1] + m[2] * F.u[2]); p[j * 2] = (m[0] * F.e[0] + m[1] * F.e[1]) * w; p[j * 2 + 1] = (m[0] * F.n[0] + m[1] * F.n[1] + m[2] * F.n[2]) * w; r = Math.max(r, Math.hypot(p[j * 2], p[j * 2 + 1])); });
      this.reefs.push({ c: F.u, n: F.u, e: F.e, u: F.n, p, r, closed });
    }
  }
  /** share of the ground under permanent ice, 0..1 */
  iceAt(lat, lon) { return this.glacier ? spread(this.glacier, (lon + 180) * 10 - .5, (90 - lat) * 10 - .5) / 248 : 0; }
  /** warmest monthly mean at height h: trees need about 10 C (Koppen's treeline) */
  warmest(lat, lon, h) { if (!this.warm) { const w = this.warm = new Int8Array(64800).fill(-127); for (let i = 0; i < this.temp.length; i++) { const k = i % 64800; if (this.temp[i] > w[k]) w[k] = this.temp[i]; } } return bilin(this.warm, 360, 180, lon + 179.5, 89.5 - lat, true) / 2 - .0062 * Math.max(0, h); }
  /** warmest() at sea level for points i0..i1 of a grid */
  warmestRow(LA, LO, i0, i1, out) { if (!this.warm) this.warmest(0, 0, 0); bilinRow(this.warm, 360, 180, 1, 0, LA, LO, i0, i1, out); for (let k = i1 - i0 - 1; k >= 0; k--) out[k] /= 2; }
  idx(lat, lon) { const x = (((lon + 180) * 10 | 0) % BW + BW) % BW, y = clamp((90 - lat) * 10 | 0, 0, BH - 1); return y * BW + x; }
  /** smooth height, metres */
  height(lat, lon) { const x = (lon + 180) * 10 - .5, y = (90 - lat) * 10 - .5, i = Math.floor(x), j = Math.floor(y), s = (i & 7 | (j & 7) << 3) + 64; if (CK[s * 3] !== i || CK[s * 3 + 1] !== j || CK[s * 3 + 2] !== this.id) this.cell(s, i, j); return surface(s * 16, x - i, y - j); }
  /** the 4 x 4 samples around cell (i, j) into slot s, see surface() */
  cell(s, i, j) { CK[s * 3] = i; CK[s * 3 + 1] = j; CK[s * 3 + 2] = this.id; for (let b = 0, o = s * 16; b < 4; b++) { const r = clamp(j - 1 + b, 0, BH - 1) * BW; for (let a = 0; a < 4; a++, o++) CV[o] = expand(this.v[r + ((i - 1 + a) % BW + BW) % BW]); } }
  /** height() for points i0..i1 of a grid */
  heights(LA, LO, i0, i1, out) { for (let i = i0; i < i1; i++) out[i] = this.height(LA[i], LO[i]); }
  reliefAt(lat, lon) { const x = spread(this.relief, (lon + 180) * 10 - .5, (90 - lat) * 10 - .5) / 6; return x * x; }
  /** monthly mean at sea level, C. month is 0..12, continuous, month middles at .5 */
  temperature(lat, lon, month) {
    const m = (month + 11.5) % 12, a = m | 0, f = m - a, s = k => bilin(this.temp, 360, 180, lon + 179.5, 89.5 - lat, true, k * 64800) / 2; return s(a) * (1 - f) + s((a + 1) % 12) * f;
  }
}
export function bilin(a, w, h, x, y, wrap, off = 0) {
  y = clamp(y, 0, h - 1.001); const x0 = Math.floor(x), y0 = y | 0, fx = x - x0, fy = y - y0; let i = x0, j = x0 + 1;
  if (wrap) { i = (i % w + w) % w; j = (j % w + w) % w; } else { i = clamp(i, 0, w - 1); j = clamp(j, 0, w - 1); }
  const r = off + y0 * w, s = r + (y0 + 1 < h ? w : 0); return (a[r + i] * (1 - fx) + a[r + j] * fx) * (1 - fy) + (a[s + i] * (1 - fx) + a[s + j] * fx) * fy;
}
/** bilin() with wrap for a Sheet */
function spread(m, x, y) { const { w, h } = m; y = clamp(y, 0, h - 1.001); const x0 = Math.floor(x), y0 = y | 0, fx = x - x0, fy = y - y0, i = (x0 % w + w) % w, j = ((x0 + 1) % w + w) % w, s = y0 + 1 < h ? y0 + 1 : y0; return (m.cell(i, y0) * (1 - fx) + m.cell(j, y0) * fx) * (1 - fy) + (m.cell(i, s) * (1 - fx) + m.cell(j, s) * fx) * fy; }
export function cubic(a, w, h, x, y, wrap) { // Catmull-Rom: passes through the data, continuous slope
  const x0 = Math.floor(x), y0 = Math.floor(y), t = x - x0, s = y - y0;
  const w0 = t * (-.5 + t * (1 - .5 * t)), w1 = 1 + t * t * (1.5 * t - 2.5), w2 = t * (.5 + t * (2 - 1.5 * t)), w3 = t * t * (.5 * t - .5);
  let i0 = x0 - 1, i1 = x0, i2 = x0 + 1, i3 = x0 + 2;
  if (wrap) { i0 = (i0 % w + w) % w; i1 = (i1 % w + w) % w; i2 = (i2 % w + w) % w; i3 = (i3 % w + w) % w; } else { i0 = clamp(i0, 0, w - 1); i1 = clamp(i1, 0, w - 1); i2 = clamp(i2, 0, w - 1); i3 = clamp(i3, 0, w - 1); }
  const row = k => { const r = clamp(y0 + k, 0, h - 1) * w; return a[r + i0] * w0 + a[r + i1] * w1 + a[r + i2] * w2 + a[r + i3] * w3; };
  return row(-1) * s * (-.5 + s * (1 - .5 * s)) + row(0) * (1 + s * s * (1.5 * s - 2.5)) + row(1) * s * (.5 + s * (2 - 1.5 * s)) + row(2) * s * s * (.5 * s - .5);
}
/** block(bx, by, steps): the finer ground that is there (relief.js), or null. null: there is none at all */
export const deep = { block: null };
// The 4 x 4 samples around the map cells looked at last: neighbouring points mostly share theirs. Slots 0..63 for tiles, 64..127 for the base map; CK: column, row, whose
const CK = new Int32Array(128 * 3).fill(0x7fffffff), CV = new Float64Array(128 * 16);
/** Catmull-Rom through 16 samples at CV[o]: the same as cubic() */
function surface(o, t, s) {
  const w0 = t * (-.5 + t * (1 - .5 * t)), w1 = 1 + t * t * (1.5 * t - 2.5), w2 = t * (.5 + t * (2 - 1.5 * t)), w3 = t * t * (.5 * t - .5);
  return (CV[o] * w0 + CV[o + 1] * w1 + CV[o + 2] * w2 + CV[o + 3] * w3) * s * (-.5 + s * (1 - .5 * s)) + (CV[o + 4] * w0 + CV[o + 5] * w1 + CV[o + 6] * w2 + CV[o + 7] * w3) * (1 + s * s * (1.5 * s - 2.5))
    + (CV[o + 8] * w0 + CV[o + 9] * w1 + CV[o + 10] * w2 + CV[o + 11] * w3) * s * (.5 + s * (2 - 1.5 * s)) + (CV[o + 12] * w0 + CV[o + 13] * w1 + CV[o + 14] * w2 + CV[o + 15] * w3) * s * s * (.5 * s - .5);
}
/** bilin() with wrap for points i0..i1 of a grid at LA, LO, for a map (an array or a Sheet) of the whole Earth with `per` cells a degree: out[i - i0] */
export function bilinRow(a, w, h, per, off, LA, LO, i0, i1, out) {
  const S = a instanceof Sheet; let cx = 1e9, cy = 1e9, p = 0, q = 0, r = 0, s = 0; for (let i = i0; i < i1; i++) {
    const x = (LO[i] + 180) * per - .5, Y = (90 - LA[i]) * per - .5, y = Y < 0 ? 0 : Y > h - 1.001 ? h - 1.001 : Y, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    if (x0 !== cx || y0 !== cy) { cx = x0; cy = y0; const u = off + y0 * w, l = (x0 % w + w) % w, m = (l + 1) % w; if (S) { p = a.cell(l, y0); q = a.cell(m, y0); r = a.cell(l, y0 + 1); s = a.cell(m, y0 + 1); } else { p = a[u + l]; q = a[u + m]; r = a[u + w + l]; s = a[u + w + m]; } } out[i - i0] = (p * (1 - fx) + q * fx) * (1 - fy) + (r * (1 - fx) + s * fx) * fy; }
}
// ---- the fine level: heights every 15 arc seconds (460 m), 1800 x 1800 a tile, kept as 4 x 4 blocks that are decoded when somebody first asks.
// A block is the cubic prediction from the one-minute heights plus a coded difference, all in whole half metres.
export const TF = 1800; const FINE = new Map(), KEEP = 24; let last = -1; /* the block asked for last */
/** 1024 x the four Catmull-Rom weights for fine sample 0..3 inside its minute */
const W4 = [[-45, 399, 745, -75], [-7, 93, 987, -49], [-49, 987, 93, -7], [-75, 745, 399, -45]];
function predict(v, y0, x0) {
  const out = new Int32Array(TB * TB), row = new Int32Array(TB * TB), at = o => { const m = o >> 2, f = o & 3; return [m + 1 - (f < 2 ? 1 : 0), W4[f]]; }, C = k => clamp(k, 0, TB - 1);
  for (let x = 0; x < TB; x++) { const [m, w] = at(x0 + x), a = C(m), b = C(m + 1), c = C(m + 2), d = C(m + 3); for (let y = 0, o = 0; y < TB; y++, o += TB) row[o + x] = v[o + a] * w[0] + v[o + b] * w[1] + v[o + c] * w[2] + v[o + d] * w[3]; }
  for (let y = 0; y < TB; y++) { const [m, w] = at(y0 + y), a = C(m) * TB, b = C(m + 1) * TB, c = C(m + 2) * TB, d = C(m + 3) * TB; for (let x = 0, o = y * TB; x < TB; x++, o++) { const r = row[a + x] * w[0] + row[b + x] * w[1] + row[c + x] * w[2] + row[d + x] * w[3] + 524288 >> 20; out[o] = r < 0 ? -(r * r + 16 >> 5) : r * r + 16 >> 5; } }
  return out;
}
/** The map gives the mean of each 460 m cell, which cuts ridges down and fills ravines. This puts most of it back, in steep country only: every sample
 *  moves away from the mean of its four neighbours. Ground is never lowered past its lowest neighbour, so lake shores and valley floors stay dry. */
export const CRISP = .15;
function crisp(a) {
  const o = a.slice(); for (let y = 1; y < TB - 1; y++) for (let x = 1, i = y * TB + 1; x < TB - 1; x++, i++) {
    const h = a[i], l = a[i - 1], r = a[i + 1], u = a[i - TB], d = a[i + TB], lap = l + r + u + d - 4 * h; if (h < 40 || (lap < 40 && lap > -40)) continue;
    const w = clamp((Math.abs(r - l) + Math.abs(d - u) + Math.abs(lap) - 170) / 260, 0, 1), v = h - CRISP * w * lap; o[i] = Math.round(lap > 0 ? Math.max(v, Math.min(h, l, r, u, d)) : v); }
  return o;
}
/** Some rivers are in the data twice: as measured on pictures, and as a rough line from a model of the flow, kilometres beside it, with one estimated width all along. The rough one goes where a measured one of about its size runs along most of it. U: units of p in metres */
export function once(list, U) {
  const rough = r => { for (let i = 1; i < r.W.length; i++) if (r.W[i] !== r.W[0]) return false; return r.w >= 60; }, real = list.filter(r => r.W && !rough(r) && r.w >= 40); if (!real.length) return list;
  return list.filter(r => { if (!r.W || !rough(r)) return true; let near = 0, long = 0; const n = r.p.length / 2; for (let i = 2; i < r.p.length; i += 2) long += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]) * U; if (long < 12000) return true; /* a short one may be the last stretch of a tributary */ for (let i = 0; i < n; i++) { const x = r.p[i * 2], y = r.p[i * 2 + 1]; if (real.some(q => { if (q.w < r.w * .4) return false; for (let k = 0; k < q.p.length; k += 2) { const a = (q.p[k] - x) * U, b = (q.p[k + 1] - y) * U; if (a * a + b * b < 9e6) return true; } return false; })) near++; } return near < n * .8; });
}
/** The measured line of a river has a point every hundred metres and more, so a fall is spread out over as much. Where the water drops steeply it does so at one place: the drop is
 *  drawn together to a step in the middle, a third as long as it is high (steeper water could not be told from the walls that close cracks in the ground) */
export function falls(p, W, Z, ty) {
  const n = Z.length, k = Math.cos((90 - (ty + .5) * 7.5) * Math.PI / 180) * 7.5 * 111320, m = 7.5 * 111320, at = []; for (let i = 1; i < n; i++) { const d = Math.abs(Z[i] - Z[i - 1]); if (d < 5) continue; const L = Math.hypot((p[i * 2] - p[i * 2 - 2]) * k, (p[i * 2 + 1] - p[i * 2 - 1]) * m); if (d / L > .06 && d / 3.2 + 8 < L) at.push(i, (d / 3.2 + 1) / L / 2, 3 / L); } if (!at.length) return { p, W, Z };
  const P = new Float32Array(p.length + at.length / 3 * 8), w = new Uint16Array(n + at.length / 3 * 4), z = new Float32Array(w.length); let o = 0, a = 0; const put = (x, y, b, c) => { P[o * 2] = x; P[o * 2 + 1] = y; w[o] = b; z[o++] = c; };
  for (let i = 0; i < n; i++) { if (at[a] === i) { const h = at[a + 1], e = at[a + 2]; a += 3; for (const [t, q] of [[.5 - h - e, i - 1], [.5 - h, i - 1], [.5 + h, i], [.5 + h + e, i]]) put(p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * t, p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * t, W[q], Z[q]); } put(p[i * 2], p[i * 2 + 1], W[i], Z[i]); } return { p: P, W: w, Z: z };
}
export class Tile {
  /** wave: elevation bitstream, b: the unzipped rest, fine: the fine level or null */
  constructor(tx, ty, wave, b, base, fine = null) {
    this.tx = tx; this.ty = ty; const n = TB * TB, m = TH * TH; let o = 0; this.fine = fine?.length ? fine : null; this.id = serial++ * 16; this.far = false; this.steps = 0; /* how many times twice as fine as the known heights, see relief.js. far: use the one-minute level only */ this.look = null; /* (tx, ty) => the tile next door, or null */ this.summits = []; this.saw = null; this.key = 0; /* a new number whenever the neighbours may have changed */
    if (this.fine) { const d = new DataView(fine.buffer, fine.byteOffset), k = d.getUint16(2, true); this.at = []; let p = 4; for (let i = 0; i < k; i++, p += 8) { const x = d.getInt16(p, true) / 8, y = d.getInt16(p + 2, true) / 8, lat = 90 - (ty + y / TF) * 7.5, lon = (tx + x / TF) * 7.5 - 180; this.summits.push({ lat, lon, n: normal(lat, lon), h: d.getInt16(p + 4, true), crater: d.getUint16(p + 6, true) }); } let q = p + 64; for (let i = 0; i < 16; i++, p += 4) { const u = d.getUint32(p, true), len = u & 0xFFFFFF; this.at.push(len ? [q, len, (u >>> 24) * 4] : null); q += len; } }
    const r = decode(wave, TB, this.fine ? quant(fine[0] * 4) : undefined); this.h = new Float32Array(n);
    for (let y = 0, i = 0; y < TB; y++) { // rebuild the bilinear prediction, then add the residual
      const gy = clamp(ty * T + y - 2, 0, 10799), v = clamp((gy + .5) / 6 - .5, 0, BH - 1), v0 = v | 0, fv = v - v0, R0 = v0 * BW, R1 = Math.min(v0 + 1, BH - 1) * BW;
      for (let x = 0; x < TB; x++, i++) {
        const u = (tx * T + x - 2 + .5) / 6 - .5, u0 = Math.floor(u), fu = u - u0, a = (u0 % BW + BW) % BW, c = (u0 + 1 + BW) % BW;
        const up = rnd((base.v[R0 + a] * (1 - fu) + base.v[R0 + c] * fu) * (1 - fv) + (base.v[R1 + a] * (1 - fu) + base.v[R1 + c] * fu) * fv);
        this.h[i] = expand(up + r[i]);
      }
    }
    this.kg = undelta(b.slice(o, o + m), TH); o += m; this.level = undelta(planes(b, o, m), TH); o += 2 * m; this.urban = undelta(b.slice(o, o + m), TH); o += m;
    const dv = new DataView(b.buffer, b.byteOffset), end = o + 4 + dv.getUint32(o, true); o += 4; this.rivers = []; this.roads = [];
    while (o < end) {
      const w = dv.getUint16(o, true), k = dv.getUint16(o + 2, true); o += 4;
      if ((w & 0xE000) === 0x2000) { w === 0x2001 ? this.readRails(b, o + 4, k) : this.readRivers(b, o + 4, k); o += 4 + dv.getUint32(o, true); continue; }
      const p = new Float32Array(k * 2); for (let i = 0; i < k * 2; i++) p[i] = dv.getUint16(o + i * 2, true) / 21845 - 1; o += k * 4; w & 0xC000 ? this.roads.push({ w: w & 0x3FFF, rail: (w & 0x4000) !== 0, p }) : this.rivers.push({ w, p });
    }
    this.color = null; this.grow = null; this.bare = null; // land.js, tile()
  }
  /** railways, as steps of 1 / 21845 tile (layout: rails() in pipeline/land.py) */
  readRails(b, o, count) {
    const u = (o, n, i) => b[o + i] | b[o + n + i] << 8, f = v => v >>> 1 ^ -(v & 1); let N = 0, s = 0; for (let r = 0; r < count; r++) N += u(o, count, r) - 1; const q = o + 6 * count;
    for (let r = 0; r < count; r++) { const k = u(o, count, r), p = new Float32Array(k * 2); let x = u(o + 2 * count, count, r), y = u(o + 4 * count, count, r); for (let i = 0; i < k; i++) { if (i) { x += f(u(q, N, s)); y += f(u(q + 2 * N, N, s++)); } p[i * 2] = x / 21845 - 1; p[i * 2 + 1] = y / 21845 - 1; } this.roads.push({ w: 8, rail: true, p, ...extent(p, this.tx, this.ty) }); }
  }
  /** all rivers of the tile, running downstream, with a width and a water surface at every point (layout: rivers() in pipeline/land.py) */
  readRivers(b, o, count) {
    const U = 1 / 131072, u16 = (o, n, i) => b[o + i] | b[o + n + i] << 8, i32 = (o, n, i) => b[o + i] | b[o + n + i] << 8 | b[o + 2 * n + i] << 16 | b[o + 3 * n + i] << 24; let N = 0, s = 0; for (let r = 0; r < count; r++) N += u16(o, count, r);
    const q = o + 10 * count, step = (k, i) => { const v = u16(q + 2 * N * k, N, i); return v >>> 1 ^ -(v & 1); };
    for (let r = 0; r < count; r++) {
      const k = u16(o, count, r), p = new Float32Array(k * 2), Z = new Float32Array(k), W = new Uint16Array(k); let x = i32(o + 2 * count, count, r), y = i32(o + 6 * count, count, r), a = 0, c = 0, m = 0;
      for (let i = 0; i < k; i++, s++) { p[i * 2] = (x += step(0, s)) * U; p[i * 2 + 1] = (y += step(1, s)) * U; W[i] = a += step(2, s); m = Math.max(m, a); Z[i] = (c += step(3, s)) / 4; } this.rivers.push({ w: m, ...falls(p, W, Z, this.ty), ...extent(p, this.tx, this.ty) });
    }
    this.courses = this.rivers; /* the land was learned with all of them (gather() in growth.js) */ this.rivers = once(this.rivers, 7.5 * 111195);
  }
  /** map height. The samples around a cell are kept (CK), so look has to be a new function whenever other tiles have been loaded; the worker makes one for every piece */
  height(lat, lon) {
    if (this.steps && this.fine && !this.far && deep.block) return this.sharp(lat, lon); if (this.look !== this.saw || !this.key) { this.saw = this.look; this.key = ++serial * 2; } const u = (lon + 180) / 7.5 - this.tx, v = (90 - lat) / 7.5 - this.ty, fine = !!this.fine && !this.far, x = fine ? u * TF - .5 : u * T + 1.5, y = fine ? v * TF - .5 : v * T + 1.5, i = Math.floor(x), j = Math.floor(y);
    const s = i & 7 | (j & 7) << 3, id = this.key + (fine ? 1 : 0); if (CK[s * 3] !== i || CK[s * 3 + 1] !== j || CK[s * 3 + 2] !== id) { this.cell(s, i, j, fine); CK[s * 3] = i; CK[s * 3 + 1] = j; CK[s * 3 + 2] = id; }
    const h = surface(s * 16, x - i, y - j); return fine ? h / 2 : h;
  }
  heights(LA, LO, i0, i1, out) {
    if (i0 >= i1) return; if (this.steps && this.fine && !this.far && deep.block) { for (let i = i0; i < i1; i++) out[i] = this.sharp(LA[i], LO[i]); return; } this.height(LA[i0], LO[i0]); const fine = !!this.fine && !this.far, tx = this.tx, ty = this.ty, per = fine ? TF : T, off = fine ? -.5 : 1.5, id = this.key + (fine ? 1 : 0), half = fine ? .5 : 1; // height() has renewed the key
    for (let i = i0; i < i1; i++) { const x = ((LO[i] + 180) / 7.5 - tx) * per + off, y = ((90 - LA[i]) / 7.5 - ty) * per + off, a = Math.floor(x), b = Math.floor(y), s = a & 7 | (b & 7) << 3; if (CK[s * 3] !== a || CK[s * 3 + 1] !== b || CK[s * 3 + 2] !== id) { this.cell(s, a, b, fine); CK[s * 3] = a; CK[s * 3 + 1] = b; CK[s * 3 + 2] = id; } out[i] = surface(s * 16, x - a, y - b) * half; }
  }
  /** the height as the map has it, whatever piece is being built: for plans that must come out the same everywhere */
  known(lat, lon) { const s = this.steps; this.steps = 0; const h = this.height(lat, lon); this.steps = s; return h; }
  /** the same with the ground that water has shaped; where that is not there, the known heights */
  sharp(lat, lon) {
    if (this.look !== this.saw || !this.key) { this.saw = this.look; this.key = ++serial * 2; } const S = this.steps, per = PER << S, x = (lon + 180) * per - .5, y = (90 - lat) * per - .5, i = Math.floor(x), j = Math.floor(y), s = i & 7 | (j & 7) << 3, id = -(this.key * 8 + S);
    if (CK[s * 3] !== i || CK[s * 3 + 1] !== j || CK[s * 3 + 2] !== id) { let gone = false; for (let b = 0; b < 4 && !gone; b++) for (let c = 0; c < 4; c++) { const h = finer(i - 1 + c, j - 1 + b, S, deep.block); if (h !== h) { gone = true; break; } CV[s * 16 + b * 4 + c] = h; } if (gone) { CK[s * 3 + 2] = 0x7fffffff; this.steps = S > 4 ? 4 : 0; const h = this.height(lat, lon); this.steps = S; return h; } CK[s * 3] = i; CK[s * 3 + 1] = j; CK[s * 3 + 2] = id; }
    return surface(s * 16, x - i, y - j);
  }
  /** the samples around a cell, from one block; near its edge they come one by one from whoever owns them, so blocks and tiles meet without a step */
  cell(s, i, j, fine) {
    const bi = clamp(i / T | 0, 0, 3), bj = clamp(j / T | 0, 0, 3), x = fine ? i - bi * T + 2 : i, y = fine ? j - bj * T + 2 : j, o = s * 16;
    if (x > 2 && y > 2 && x < TB - 4 && y < TB - 4) { const a = fine ? this.block(bj * 4 + bi) : this.h; for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) CV[o + b * 4 + c] = a[(y - 1 + b) * TB + x - 1 + c]; }
    else for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) CV[o + b * 4 + c] = fine ? this.half(i - 1 + c, j - 1 + b) : this.minute(i - 1 + c, j - 1 + b);
  }
  /** the tile that holds sample (i, j) of a grid with n samples a tile, if it is loaded */
  owner(i, j, n) { const a = Math.floor(i / n), b = Math.floor(j / n); return a || b ? this.look && this.look((this.tx + a + 48) % 48, this.ty + b) : null; }
  minute(i, j) { const t = this.owner(i - 2, j - 2, T); if (t) return t.h[(((j - 2) % T + T) % T + 2) * TB + ((i - 2) % T + T) % T + 2]; return this.h[clamp(j, 0, TB - 1) * TB + clamp(i, 0, TB - 1)]; }
  half(i, j) { const t = this.owner(i, j, TF); if (t && t.fine) return t.half((i + TF) % TF, (j + TF) % TF); const a = clamp(i / T | 0, 0, 3), b = clamp(j / T | 0, 0, 3); return this.block(b * 4 + a)[clamp(j - b * T + 2, 0, TB - 1) * TB + clamp(i - a * T + 2, 0, TB - 1)]; }
  /** 454 x 454 half metres, with a border of 2 */
  block(k) {
    const id = this.id + k; let a = FINE.get(id); if (a) { if (id !== last) { FINE.delete(id); FINE.set(id, a); last = id; } return a; }
    const v = new Int32Array(TB * TB); for (let i = 0; i < v.length; i++) { const h = this.h[i], r = Math.round(Math.sqrt(Math.abs(h) * 64)); v[i] = h < 0 ? -r : r; }
    const p = predict(v, (k >> 2) * T - 2, (k & 3) * T - 2), s = this.at[k]; a = new Int16Array(TB * TB); if (s) { const r = decode(this.fine.subarray(s[0], s[0] + s[1]), TB, quant(s[2])); for (let i = 0; i < a.length; i++) a[i] = p[i] + r[i]; } else a.set(p); a = crisp(a);
    FINE.set(id, a); last = id; if (FINE.size > KEEP) FINE.delete(FINE.keys().next().value); return a;
  }
  hx(lon) { return ((lon + 180) / 7.5 - this.tx) * 225 + .5; } hy(lat) { return ((90 - lat) / 7.5 - this.ty) * 225 + .5; }
}
/** splits a pack into {tx, ty, wave, fine, rest, cover: empty, in older packs a map of plant cover} */
export function unpack(b) { if (b[0] === 31 && b[1] === 139) b = new Uint8Array(process.getBuiltinModule('zlib').gunzipSync(b)); /* tests and tools: the app opens a pack before it comes here, see worker.js */
  const d = new DataView(b.buffer, b.byteOffset), out = [], cut = (o, n) => b.subarray(o, o + n);
  for (let i = 0, o = 4; i < d.getUint32(0, true); i++, o += 20) { const u = k => d.getUint32(o + k, true), a = u(4), n = d.getUint32(a, true); let r = a + 4 + n, fine = null; if (b[o + 2] & 1) { const m = d.getUint32(r, true); fine = cut(r + 4, m); r += 4 + m; } out.push({ tx: b[o], ty: b[o + 1], wave: cut(a + 4, n), fine, rest: b.subarray(r, a + u(8)), cover: cut(u(12), u(16)) }); }
  return out;
}
