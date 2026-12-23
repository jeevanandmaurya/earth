// Decodes and samples the real-world base maps (byte layout: docs/DATA.md).
import { clamp } from './math.js';
import { decode } from './wavelet.js';
export const BW = 3600, BH = 1800, T = 450, TB = 454, TH = 227, DRY = -32000;
export const gunzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const planes = (b, o, n) => { const r = new Int16Array(n); for (let i = 0; i < n; i++) r[i] = b[o + i] | b[o + n + i] << 8; return r; };
const undelta = (r, w) => { for (let i = 0; i < r.length; i++) if (i % w) r[i] += r[i - 1]; return r; };
export const expand = v => v < 0 ? -v * v / 64 : v * v / 64;           // stored = sign(h) * sqrt(|h|) * 8
const rnd = x => { const f = Math.floor(x), d = x - f; return d > .5 || (d === .5 && (f & 1)) ? f + 1 : f; }; // numpy's half-to-even

export class Base {
  constructor(b) {
    const n = BW * BH; let o = 0;
    this.v = undelta(planes(b, o, n), BW); o += 2 * n;
    this.relief = undelta(b.slice(o, o + n), BW); o += n; this.kg = undelta(b.slice(o, o + n), BW); o += n;
    this.level = undelta(planes(b, o, n), BW); o += 2 * n; this.temp = new Int8Array(b.buffer, b.byteOffset + o, 12 * 360 * 180);
    this.h = new Float32Array(n); for (let i = 0; i < n; i++) this.h[i] = expand(this.v[i]);
  }
  /** warmest monthly mean at height h: trees need about 10 C (Koppen's treeline) */
  warmest(lat, lon, h) { if (!this.warm) { const w = this.warm = new Int8Array(64800).fill(-127); for (let i = 0; i < this.temp.length; i++) { const k = i % 64800; if (this.temp[i] > w[k]) w[k] = this.temp[i]; } } return bilin(this.warm, 360, 180, lon + 179.5, 89.5 - lat, true) / 2 - .0062 * Math.max(0, h); }
  idx(lat, lon) { const x = (((lon + 180) * 10 | 0) % BW + BW) % BW, y = clamp((90 - lat) * 10 | 0, 0, BH - 1); return y * BW + x; }
  /** smooth height, metres */
  height(lat, lon) { return cubic(this.h, BW, BH, (lon + 180) * 10 - .5, (90 - lat) * 10 - .5, true); }
  reliefAt(lat, lon) { const x = bilin(this.relief, BW, BH, (lon + 180) * 10 - .5, (90 - lat) * 10 - .5, true) / 6; return x * x; }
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
export function cubic(a, w, h, x, y, wrap) { // Catmull-Rom: passes through the data, continuous slope
  const x0 = Math.floor(x), y0 = Math.floor(y), t = x - x0, s = y - y0;
  const w0 = t * (-.5 + t * (1 - .5 * t)), w1 = 1 + t * t * (1.5 * t - 2.5), w2 = t * (.5 + t * (2 - 1.5 * t)), w3 = t * t * (.5 * t - .5);
  let i0 = x0 - 1, i1 = x0, i2 = x0 + 1, i3 = x0 + 2;
  if (wrap) { i0 = (i0 % w + w) % w; i1 = (i1 % w + w) % w; i2 = (i2 % w + w) % w; i3 = (i3 % w + w) % w; } else { i0 = clamp(i0, 0, w - 1); i1 = clamp(i1, 0, w - 1); i2 = clamp(i2, 0, w - 1); i3 = clamp(i3, 0, w - 1); }
  const row = k => { const r = clamp(y0 + k, 0, h - 1) * w; return a[r + i0] * w0 + a[r + i1] * w1 + a[r + i2] * w2 + a[r + i3] * w3; };
  return row(-1) * s * (-.5 + s * (1 - .5 * s)) + row(0) * (1 + s * s * (1.5 * s - 2.5)) + row(1) * s * (.5 + s * (2 - 1.5 * s)) + row(2) * s * s * (.5 * s - .5);
}
export class Tile {
  /** wave: elevation bitstream, b: the unzipped rest */
  constructor(tx, ty, wave, b, base) {
    this.tx = tx; this.ty = ty; const n = TB * TB, m = TH * TH; let o = 0;
    const r = decode(wave, TB); this.h = new Float32Array(n);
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
    while (o < end) { const w = dv.getUint16(o, true), k = dv.getUint16(o + 2, true), p = new Float32Array(k * 2); o += 4; for (let i = 0; i < k * 2; i++) p[i] = dv.getUint16(o + i * 2, true) / 21845 - 1; o += k * 4; w & 0xC000 ? this.roads.push({ w: w & 0x3FFF, rail: (w & 0x4000) !== 0, p }) : this.rivers.push({ w, p }); }
    this.color = null;
  }
  height(lat, lon) { return cubic(this.h, TB, TB, ((lon + 180) / 7.5 - this.tx) * T + 1.5, ((90 - lat) / 7.5 - this.ty) * T + 1.5, false); }
  hx(lon) { return ((lon + 180) / 7.5 - this.tx) * 225 + .5; } hy(lat) { return ((90 - lat) / 7.5 - this.ty) * 225 + .5; }
}
/** splits a pack into {tx, ty, bin, webp} */
export function unpack(b) { const d = new DataView(b.buffer, b.byteOffset), out = []; let n; for (let i = 0, o = 4; i < d.getUint32(0, true); i++, o += 20) { const u = k => d.getUint32(o + k, true); out.push({ tx: b[o], ty: b[o + 1], wave: b.subarray(u(4) + 4, u(4) + 4 + (n = d.getUint32(u(4), true))), rest: b.subarray(u(4) + 4 + n, u(4) + u(8)), webp: b.subarray(u(12), u(12) + u(16)) }); } return out; }
