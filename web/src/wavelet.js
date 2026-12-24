// Decoder for pipeline/wavelet.c: range decoder + inverse CDF 5/3 integer wavelet. Integer arithmetic throughout.
const LV = 5, STEP = [[7, 7, 11], [5, 5, 7], [3, 3, 4], [2, 2, 3], [1, 1, 2]], CTX = new Uint8Array(121); for (let g = 0; g < 121; g++) CTX[g] = g === 0 ? 0 : g < 2 ? 1 : g < 3 ? 2 : g < 4 ? 3 : g < 6 ? 4 : g < 9 ? 5 : g < 13 ? 6 : g < 20 ? 7 : g < 32 ? 8 : g < 56 ? 9 : g < 120 ? 10 : 11;
/** quantiser steps for the scales, finest first, from the finest one: halved with each scale (the same rule: quant() in pipeline/land.py) */
export const quant = s => [0, 1, 2, 3, 4].map(l => { const a = Math.max(1, 2 * s + (1 << l) >> l + 1); return [a, a, Math.max(1, 3 * s + (1 << l) >> l + 1)]; });
export function decode(src, n, step = STEP) {
  const x = new Int32Array(n * n), m = new Uint16Array((LV + 1) * 3 * 12 * 33).fill(2048), sz = [n]; for (let l = 1; l <= LV; l++) sz[l] = (sz[l - 1] + 1) >> 1;
  let pos = 1, code = 0, range = 0xFFFFFFFF; for (let i = 0; i < 4; i++) code = (code << 8 | src[pos++]) >>> 0;
  const bit = i => { const p = m[i], b = (range >>> 12) * p; let r; if (code < b) { range = b; m[i] = p + ((4096 - p) >> 5); r = 0; } else { code -= b; range -= b; m[i] = p - (p >> 5); r = 1; } while (range < 16777216) { range = (range * 256) >>> 0; code = ((code << 8) | (pos < src.length ? src[pos] : 0)) >>> 0; pos++; } return r; };
  const get = o => { if (!bit(o)) return 0; const neg = bit(o + 1); let a = 1; while (a < 15 && bit(o + 1 + a)) a++; if (a === 15) { let k = 0; while (bit(o + 18 + (k < 13 ? k : 13))) k++; let v = 1; for (let i = 0; i < k; i++) v = v << 1 | bit(o + 32); a = 14 + v; } return neg ? -a : a; };
  const abs = Math.abs;
  for (let l = LV; l >= 0; l--) for (let b = 0; b < 3; b++) {
    let x0 = 0, y0 = 0, w = sz[LV], h = w; const top = l === LV; if (top) { if (b) break; } else { const a = sz[l + 1], d = sz[l] - a; if (b !== 1) { x0 = a; w = d; } else w = a; if (b !== 0) { y0 = a; h = d; } else h = a; }
    for (let y = 0; y < h; y++) for (let c = 0, p = (y0 + y) * n + x0; c < w; c++, p++) {
      if (top) { const e = c && y ? x[p - 1] + x[p - n] - x[p - n - 1] : c ? x[p - 1] : y ? x[p - n] : 0; x[p] = get((l * 3 + b) * 396) + e; continue; }
      const g = 2 * ((c ? abs(x[p - 1]) : 0) + (y ? abs(x[p - n]) : 0)) + (c && y ? abs(x[p - n - 1]) : 0) + (y && c + 1 < w ? abs(x[p - n + 1]) : 0); x[p] = get(((l * 3 + b) * 12 + (g > 120 ? 11 : CTX[g])) * 33);
    }
  }
  for (let l = 0; l < LV; l++) { const a = sz[l + 1], s = sz[l]; for (let y = 0; y < s; y++) for (let c = y < a ? a : 0, p = y * n + c; c < s; c++, p++) x[p] *= step[l][y < a ? 0 : c < a ? 1 : 2]; }
  const t = new Int32Array(n), inv = (o, s, k) => { const h = (s + 1) >> 1; for (let i = 0; i < s; i++) t[i & 1 ? i : i] = x[o + (i & 1 ? h + (i >> 1) : i >> 1) * k]; for (let i = 0; i < s; i += 2) { const L = i ? t[i - 1] : t[1], R = i + 1 < s ? t[i + 1] : L; t[i] -= (L + R + 2) >> 2; } for (let i = 1; i < s; i += 2) t[i] += (t[i - 1] + (i + 1 < s ? t[i + 1] : t[i - 1])) >> 1; for (let i = 0; i < s; i++) x[o + i * k] = t[i]; };
  for (let l = LV - 1; l >= 0; l--) { const s = sz[l]; for (let c = 0; c < s; c++) inv(c, s, n); for (let y = 0; y < s; y++) inv(y * n, s, 1); }
  return x;
}
