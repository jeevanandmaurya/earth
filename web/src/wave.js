// The noise of noise.js for those who ask again and again close by: the gradients at the corners of a lattice cell are looked up
// once and remembered. Every sum keeps the order of noise.js, so the results are the same to the last bit (tests/wave.test.mjs).
const G = new Int8Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, -1, 1, 0, 0, -1, 1, 0, -1, -1]);
const g = (x, y, z) => { let h = x ^ y ^ z; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h >>> 28) * 3; };
/** no value of the noise is further from zero */
export const MOST = 1.05;
/** A memory of cells, 2^bits of them: at(x, y, z) is noise(x, y, z) without its slope, like(x, y, z) is value(x, y, z) */
export class Wave {
  constructor(bits = 6) { const n = 1 << bits; this.mask = n - 1; this.key = new Float64Array(n * 3).fill(NaN); this.c = new Int8Array(n * 24); }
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
/** a level cut through the noise at one z: at(x, y) is noise(x, y, z). What depends on z alone is worked out once a cell */
export class Slice {
  constructor(z, bits = 6) { const n = 1 << bits; this.iz = Math.floor(z); this.fz = z - this.iz; this.w = this.fz * this.fz * this.fz * (this.fz * (this.fz * 6 - 15) + 10); this.mask = n - 1; this.key = new Float64Array(n * 2).fill(NaN); this.c = new Float64Array(n * 24); }
  cell(ix, iy, s) {
    const X = Math.imul(ix, 73856093), Y = Math.imul(iy, 19349663), Z = Math.imul(this.iz, 83492791), C = this.c, fz = this.fz; this.key[s * 2] = ix; this.key[s * 2 + 1] = iy;
    for (let q = 0, o = s * 24; q < 8; q++, o += 3) { const a = g(q & 1 ? X + 73856093 | 0 : X, q & 2 ? Y + 19349663 | 0 : Y, q & 4 ? Z + 83492791 | 0 : Z); C[o] = G[a]; C[o + 1] = G[a + 1]; C[o + 2] = G[a + 2] * (q & 4 ? fz - 1 : fz); }
  }
  at(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), s = (Math.imul(ix, 73) ^ Math.imul(iy, 151)) & this.mask, K = this.key; if (K[s * 2] !== ix || K[s * 2 + 1] !== iy) this.cell(ix, iy, s); const o = s * 24, C = this.c, w = this.w, fx = x - ix, fy = y - iy, gx = fx - 1, gy = fy - 1;
    const va = C[o] * fx + C[o + 1] * fy + C[o + 2], vb = C[o + 3] * gx + C[o + 4] * fy + C[o + 5], vc = C[o + 6] * fx + C[o + 7] * gy + C[o + 8], vd = C[o + 9] * gx + C[o + 10] * gy + C[o + 11], ve = C[o + 12] * fx + C[o + 13] * fy + C[o + 14], vf = C[o + 15] * gx + C[o + 16] * fy + C[o + 17], vh = C[o + 18] * fx + C[o + 19] * gy + C[o + 20], vk = C[o + 21] * gx + C[o + 22] * gy + C[o + 23];
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), wu = w * u;
    return va + u * (vb - va) + v * (vc - va) + w * (ve - va) + u * v * (va - vb - vc + vd) + v * w * (va - vc - ve + vh) + wu * (va - vb - ve + vf) + u * v * w * (-va + vb + vc - vd + ve - vf - vh + vk);
  }
}
