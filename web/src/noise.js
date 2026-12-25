// 3D gradient noise with analytic derivative. Integer-hashed lattice: identical results on every device,
// and good for lattice coordinates up to 2^31, so 1 m features stay unique around the whole planet.
export const N = new Float64Array(4); // value, d/dx, d/dy, d/dz
const G = new Int8Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, -1, 1, 0, 0, -1, 1, 0, -1, -1]);
const g = (x, y, z) => { let h = x ^ y ^ z; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h >>> 28) * 3; };
export function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, gx = fx - 1, gy = fy - 1, gz = fz - 1;
  const X = Math.imul(ix, 73856093), Y = Math.imul(iy, 19349663), Z = Math.imul(iz, 83492791), X1 = X + 73856093 | 0, Y1 = Y + 19349663 | 0, Z1 = Z + 83492791 | 0;
  const a = g(X, Y, Z), b = g(X1, Y, Z), c = g(X, Y1, Z), d = g(X1, Y1, Z), e = g(X, Y, Z1), f = g(X1, Y, Z1), h = g(X, Y1, Z1), k = g(X1, Y1, Z1);
  const va = G[a] * fx + G[a + 1] * fy + G[a + 2] * fz, vb = G[b] * gx + G[b + 1] * fy + G[b + 2] * fz, vc = G[c] * fx + G[c + 1] * gy + G[c + 2] * fz, vd = G[d] * gx + G[d + 1] * gy + G[d + 2] * fz;
  const ve = G[e] * fx + G[e + 1] * fy + G[e + 2] * gz, vf = G[f] * gx + G[f + 1] * fy + G[f + 2] * gz, vh = G[h] * fx + G[h + 1] * gy + G[h + 2] * gz, vk = G[k] * gx + G[k + 1] * gy + G[k + 2] * gz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const du = 30 * fx * fx * (fx * (fx - 2) + 1), dv = 30 * fy * fy * (fy * (fy - 2) + 1), dw = 30 * fz * fz * (fz * (fz - 2) + 1);
  const k1 = vb - va, k2 = vc - va, k3 = ve - va, k4 = va - vb - vc + vd, k5 = va - vc - ve + vh, k6 = va - vb - ve + vf, k7 = -va + vb + vc - vd + ve - vf - vh + vk;
  const uv = u * v, vw = v * w, wu = w * u, uvw = uv * w, A0 = 1 - u - v - w + uv + vw + wu - uvw, B0 = u - uv - wu + uvw, C0 = v - uv - vw + uvw, D0 = uv - uvw, E0 = w - vw - wu + uvw, F0 = wu - uvw, H0 = vw - uvw; // corner weights
  N[1] = A0 * G[a] + B0 * G[b] + C0 * G[c] + D0 * G[d] + E0 * G[e] + F0 * G[f] + H0 * G[h] + uvw * G[k] + du * (k1 + v * k4 + w * k6 + v * w * k7); N[2] = A0 * G[a + 1] + B0 * G[b + 1] + C0 * G[c + 1] + D0 * G[d + 1] + E0 * G[e + 1] + F0 * G[f + 1] + H0 * G[h + 1] + uvw * G[k + 1] + dv * (k2 + w * k5 + u * k4 + w * u * k7); N[3] = A0 * G[a + 2] + B0 * G[b + 2] + C0 * G[c + 2] + D0 * G[d + 2] + E0 * G[e + 2] + F0 * G[f + 2] + H0 * G[h + 2] + uvw * G[k + 2] + dw * (k3 + u * k6 + v * k5 + u * v * k7);
  return N[0] = va + u * k1 + v * k2 + w * k3 + u * v * k4 + v * w * k5 + w * u * k6 + u * v * w * k7;
}
/** the same noise without its slope, about twice as fast */
export function value(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, gx = fx - 1, gy = fy - 1, gz = fz - 1;
  const X = Math.imul(ix, 73856093), Y = Math.imul(iy, 19349663), Z = Math.imul(iz, 83492791), X1 = X + 73856093 | 0, Y1 = Y + 19349663 | 0, Z1 = Z + 83492791 | 0;
  const a = g(X, Y, Z), b = g(X1, Y, Z), c = g(X, Y1, Z), d = g(X1, Y1, Z), e = g(X, Y, Z1), f = g(X1, Y, Z1), h = g(X, Y1, Z1), k = g(X1, Y1, Z1);
  const va = G[a] * fx + G[a + 1] * fy + G[a + 2] * fz, vb = G[b] * gx + G[b + 1] * fy + G[b + 2] * fz, vc = G[c] * fx + G[c + 1] * gy + G[c + 2] * fz, vd = G[d] * gx + G[d + 1] * gy + G[d + 2] * fz;
  const ve = G[e] * fx + G[e + 1] * fy + G[e + 2] * gz, vf = G[f] * gx + G[f + 1] * fy + G[f + 2] * gz, vh = G[h] * fx + G[h + 1] * gy + G[h + 2] * gz, vk = G[k] * gx + G[k + 1] * gy + G[k + 2] * gz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const p = va + u * (vb - va), q = vc + u * (vd - vc), r = ve + u * (vf - ve), s = vh + u * (vk - vh), t = p + v * (q - p); return t + w * (r + v * (s - r) - t);
}
// ---- the same noise for rows of points. Inside one lattice cell it is a polynomial whose 32 whole numbers follow from the 8 corners; they are worked out
// once a cell, kept in a table and held in local variables while the row stays in the cell. That is 2.5 times as fast as point by point.
const K = new Float64Array(1024 * 32), KEY = new Int32Array(1024 * 4).fill(0x7fffffff);
function cell(ix, iy, iz) {
  const s = ix & 15 | (iy & 7) << 4 | (iz & 7) << 7, q = s << 2, o = s << 5; if (KEY[q] === ix && KEY[q + 1] === iy && KEY[q + 2] === iz) return o; KEY[q] = ix; KEY[q + 1] = iy; KEY[q + 2] = iz;
  const X = Math.imul(ix, 73856093), Y = Math.imul(iy, 19349663), Z = Math.imul(iz, 83492791), X1 = X + 73856093 | 0, Y1 = Y + 19349663 | 0, Z1 = Z + 83492791 | 0;
  const a = g(X, Y, Z), b = g(X1, Y, Z), c = g(X, Y1, Z), d = g(X1, Y1, Z), e = g(X, Y, Z1), f = g(X1, Y, Z1), h = g(X, Y1, Z1), k = g(X1, Y1, Z1);
  for (let m = 0; m < 3; m++) { const A = G[a + m], B = G[b + m], C = G[c + m], D = G[d + m], E = G[e + m], F = G[f + m], H = G[h + m], J = G[k + m], p = o + m; K[p] = A; K[p + 4] = B - A; K[p + 8] = C - A; K[p + 12] = E - A; K[p + 16] = A - B - C + D; K[p + 20] = A - C - E + H; K[p + 24] = A - B - E + F; K[p + 28] = B + C - A - D + E - F - H + J; }
  const vb = -G[b], vc = -G[c + 1], vd = -G[d] - G[d + 1], ve = -G[e + 2], vf = -G[f] - G[f + 2], vh = -G[h + 1] - G[h + 2], vk = -G[k] - G[k + 1] - G[k + 2];
  K[o + 7] = vb; K[o + 11] = vc; K[o + 15] = ve; K[o + 19] = vd - vb - vc; K[o + 23] = vh - vc - ve; K[o + 27] = vf - vb - ve; K[o + 31] = vb + vc - vd + ve - vf - vh + vk; return o;
}
/** value(P * k + a) for points i0..i1 of P (x, y, z after each other) -> out[at + i] */
export function valueRow(P, i0, i1, k, ax, ay, az, out, at = 0) {
  let i = i0, p = i0 * 3; while (i < i1) {
    const x = P[p] * k + ax, y = P[p + 1] * k + ay, z = P[p + 2] * k + az, ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), o = cell(ix, iy, iz);
    const x0 = K[o], y0 = K[o + 1], z0 = K[o + 2], x1 = K[o + 4], y1 = K[o + 5], z1 = K[o + 6], w1 = K[o + 7], x2 = K[o + 8], y2 = K[o + 9], z2 = K[o + 10], w2 = K[o + 11], x3 = K[o + 12], y3 = K[o + 13], z3 = K[o + 14], w3 = K[o + 15], x4 = K[o + 16], y4 = K[o + 17], z4 = K[o + 18], w4 = K[o + 19], x5 = K[o + 20], y5 = K[o + 21], z5 = K[o + 22], w5 = K[o + 23], x6 = K[o + 24], y6 = K[o + 25], z6 = K[o + 26], w6 = K[o + 27], x7 = K[o + 28], y7 = K[o + 29], z7 = K[o + 30], w7 = K[o + 31];
    let fx = x - ix, fy = y - iy, fz = z - iz; do {
      const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
      out[at + i] = x0 * fx + y0 * fy + z0 * fz + u * (x1 * fx + y1 * fy + z1 * fz + w1 + v * (x4 * fx + y4 * fy + z4 * fz + w4) + w * (x6 * fx + y6 * fy + z6 * fz + w6 + v * (x7 * fx + y7 * fy + z7 * fz + w7))) + v * (x2 * fx + y2 * fy + z2 * fz + w2 + w * (x5 * fx + y5 * fy + z5 * fz + w5)) + w * (x3 * fx + y3 * fy + z3 * fz + w3);
      if (++i >= i1) return; p += 3; fx = P[p] * k + ax - ix; fy = P[p + 1] * k + ay - iy; fz = P[p + 2] * k + az - iz;
    } while (fx >= 0 && fx < 1 && fy >= 0 && fy < 1 && fz >= 0 && fz < 1);
  }
}
/** noise(P * k + a) for points i0..i1 of P: value and slope -> out[i * 4 ...] */
export function noiseRow(P, i0, i1, k, ax, ay, az, out) {
  let i = i0, p = i0 * 3; while (i < i1) {
    const x = P[p] * k + ax, y = P[p + 1] * k + ay, z = P[p + 2] * k + az, ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), o = cell(ix, iy, iz);
    const x0 = K[o], y0 = K[o + 1], z0 = K[o + 2], x1 = K[o + 4], y1 = K[o + 5], z1 = K[o + 6], w1 = K[o + 7], x2 = K[o + 8], y2 = K[o + 9], z2 = K[o + 10], w2 = K[o + 11], x3 = K[o + 12], y3 = K[o + 13], z3 = K[o + 14], w3 = K[o + 15], x4 = K[o + 16], y4 = K[o + 17], z4 = K[o + 18], w4 = K[o + 19], x5 = K[o + 20], y5 = K[o + 21], z5 = K[o + 22], w5 = K[o + 23], x6 = K[o + 24], y6 = K[o + 25], z6 = K[o + 26], w6 = K[o + 27], x7 = K[o + 28], y7 = K[o + 29], z7 = K[o + 30], w7 = K[o + 31];
    let fx = x - ix, fy = y - iy, fz = z - iz; do {
      const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10), k2 = x2 * fx + y2 * fy + z2 * fz + w2, k3 = x3 * fx + y3 * fy + z3 * fz + w3, k4 = x4 * fx + y4 * fy + z4 * fz + w4, k5 = x5 * fx + y5 * fy + z5 * fz + w5, k7 = x7 * fx + y7 * fy + z7 * fz + w7;
      const kv = x6 * fx + y6 * fy + z6 * fz + w6 + v * k7, ku = x1 * fx + y1 * fy + z1 * fz + w1 + v * k4 + w * kv, j = i * 4; out[j] = x0 * fx + y0 * fy + z0 * fz + u * ku + v * (k2 + w * k5) + w * k3;
      out[j + 1] = x0 + u * (x1 + v * x4 + w * (x6 + v * x7)) + v * (x2 + w * x5) + w * x3 + 30 * fx * fx * (fx * (fx - 2) + 1) * ku; out[j + 2] = y0 + u * (y1 + v * y4 + w * (y6 + v * y7)) + v * (y2 + w * y5) + w * y3 + 30 * fy * fy * (fy * (fy - 2) + 1) * (k2 + u * k4 + w * (k5 + u * k7)); out[j + 3] = z0 + u * (z1 + v * z4 + w * (z6 + v * z7)) + v * (z2 + w * z5) + w * z3 + 30 * fz * fz * (fz * (fz - 2) + 1) * (k3 + v * k5 + u * kv);
      if (++i >= i1) return; p += 3; fx = P[p] * k + ax - ix; fy = P[p + 1] * k + ay - iy; fz = P[p + 2] * k + az - iz;
    } while (fx >= 0 && fx < 1 && fy >= 0 && fy < 1 && fz >= 0 && fz < 1);
  }
}
