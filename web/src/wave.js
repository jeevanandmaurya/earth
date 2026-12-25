// The noise of noise.js for those who ask again and again close by: the gradients at the corners of a lattice cell are looked up
// once and remembered. Wave keeps the order of every sum of noise.js, so its results are the same to the last bit (tests/wave.test.mjs).
const G = new Int8Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, -1, 1, 0, 0, -1, 1, 0, -1, -1]);
const g = (x, y, z) => { let h = x ^ y ^ z; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h >>> 28) * 3; };
/** no value of the noise is further from zero */
export const MOST = 1.05;
/** A memory of cells, 2^bits of them: at(x, y, z) is noise(x, y, z) without its slope, like(x, y, z) is value(x, y, z) */
export class Wave {
  constructor(bits = 6) { const n = 1 << bits; this.mask = n - 1; this.key = new Float64Array(n * 3).fill(NaN); this.c = new Float64Array(n * 24); }
  cell(ix, iy, iz) {
    const s = (Math.imul(ix, 73) ^ Math.imul(iy, 151) ^ Math.imul(iz, 283)) & this.mask, k = s * 3, K = this.key; if (K[k] === ix && K[k + 1] === iy && K[k + 2] === iz) return s * 24;
    const X = Math.imul(ix, 73856093), Y = Math.imul(iy, 19349663), Z = Math.imul(iz, 83492791), C = this.c; K[k] = ix; K[k + 1] = iy; K[k + 2] = iz;
    for (let q = 0, o = s * 24; q < 8; q++, o += 3) { const a = g(q & 1 ? X + 73856093 | 0 : X, q & 2 ? Y + 19349663 | 0 : Y, q & 4 ? Z + 83492791 | 0 : Z); C[o] = G[a]; C[o + 1] = G[a + 1]; C[o + 2] = G[a + 2]; } return s * 24;
  }
  at(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), o = this.cell(ix, iy, iz), C = this.c, fx = x - ix, fy = y - iy, fz = z - iz, gx = fx - 1, gy = fy - 1, gz = fz - 1;
    const va = C[o] * fx + C[o + 1] * fy + C[o + 2] * fz, vb = C[o + 3] * gx + C[o + 4] * fy + C[o + 5] * fz, vc = C[o + 6] * fx + C[o + 7] * gy + C[o + 8] * fz, vd = C[o + 9] * gx + C[o + 10] * gy + C[o + 11] * fz;
    const ve = C[o + 12] * fx + C[o + 13] * fy + C[o + 14] * gz, vf = C[o + 15] * gx + C[o + 16] * fy + C[o + 17] * gz, vh = C[o + 18] * fx + C[o + 19] * gy + C[o + 20] * gz, vk = C[o + 21] * gx + C[o + 22] * gy + C[o + 23] * gz;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const k1 = vb - va, k2 = vc - va, k3 = ve - va, k4 = va - vb - vc + vd, k5 = va - vc - ve + vh, k6 = va - vb - ve + vf, k7 = -va + vb + vc - vd + ve - vf - vh + vk;
    return va + u * k1 + v * k2 + w * k3 + u * v * k4 + v * w * k5 + w * u * k6 + u * v * w * k7;
  }
  like(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), o = this.cell(ix, iy, iz), C = this.c, fx = x - ix, fy = y - iy, fz = z - iz, gx = fx - 1, gy = fy - 1, gz = fz - 1;
    const va = C[o] * fx + C[o + 1] * fy + C[o + 2] * fz, vb = C[o + 3] * gx + C[o + 4] * fy + C[o + 5] * fz, vc = C[o + 6] * fx + C[o + 7] * gy + C[o + 8] * fz, vd = C[o + 9] * gx + C[o + 10] * gy + C[o + 11] * fz;
    const ve = C[o + 12] * fx + C[o + 13] * fy + C[o + 14] * gz, vf = C[o + 15] * gx + C[o + 16] * fy + C[o + 17] * gz, vh = C[o + 18] * fx + C[o + 19] * gy + C[o + 20] * gz, vk = C[o + 21] * gx + C[o + 22] * gy + C[o + 23] * gz;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const p = va + u * (vb - va), q = vc + u * (vd - vc), r = ve + u * (vf - ve), s = vh + u * (vk - vh), t = p + v * (q - p); return t + w * (r + v * (s - r) - t);
  }
}
/** A level cut through the noise at one z: at(x, y) is noise(x, y, z) but for the last digits (2e-15). What z does is worked out once a cell, which leaves four corners of eight */
export class Slice {
  constructor(z, bits = 6) { const n = 1 << bits; this.iz = Math.floor(z); this.fz = z - this.iz; this.mask = n - 1; this.key = new Float64Array(n * 2).fill(NaN); this.c = new Float64Array(n * 12); }
  cell(ix, iy, s) {
    const X = Math.imul(ix, 73856093), Y = Math.imul(iy, 19349663), Z = Math.imul(this.iz, 83492791), C = this.c, z = this.fz, w = z * z * z * (z * (z * 6 - 15) + 10); this.key[s * 2] = ix; this.key[s * 2 + 1] = iy;
    for (let q = 0, o = s * 12; q < 4; q++, o += 3) { const x = q & 1 ? X + 73856093 | 0 : X, y = q & 2 ? Y + 19349663 | 0 : Y, a = g(x, y, Z), b = g(x, y, Z + 83492791 | 0), u = C[o] = G[a] + w * (G[b] - G[a]), v = C[o + 1] = G[a + 1] + w * (G[b + 1] - G[a + 1]); C[o + 2] = G[a + 2] * z + w * (G[b + 2] * (z - 1) - G[a + 2] * z) - (q & 1 ? u : 0) - (q & 2 ? v : 0); }
  }
  at(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), s = (Math.imul(ix, 73) ^ Math.imul(iy, 151)) & this.mask, K = this.key; if (K[s * 2] !== ix || K[s * 2 + 1] !== iy) this.cell(ix, iy, s); const o = s * 12, C = this.c, X = x - ix, Y = y - iy, u = X * X * X * (X * (X * 6 - 15) + 10), v = Y * Y * Y * (Y * (Y * 6 - 15) + 10);
    const a = C[o] * X + C[o + 1] * Y + C[o + 2], b = C[o + 3] * X + C[o + 4] * Y + C[o + 5], c = C[o + 6] * X + C[o + 7] * Y + C[o + 8], d = C[o + 9] * X + C[o + 10] * Y + C[o + 11], p = a + u * (b - a); return p + v * (c + u * (d - c) - p);
  }
}
