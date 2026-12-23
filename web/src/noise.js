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
  const m = (i) => G[a + i] + u * (G[b + i] - G[a + i]) + v * (G[c + i] - G[a + i]) + w * (G[e + i] - G[a + i]) + u * v * (G[a + i] - G[b + i] - G[c + i] + G[d + i]) + v * w * (G[a + i] - G[c + i] - G[e + i] + G[h + i]) + w * u * (G[a + i] - G[b + i] - G[e + i] + G[f + i]) + u * v * w * (-G[a + i] + G[b + i] + G[c + i] - G[d + i] + G[e + i] - G[f + i] - G[h + i] + G[k + i]);
  N[1] = m(0) + du * (k1 + v * k4 + w * k6 + v * w * k7); N[2] = m(1) + dv * (k2 + w * k5 + u * k4 + w * u * k7); N[3] = m(2) + dw * (k3 + u * k6 + v * k5 + u * v * k7);
  return N[0] = va + u * k1 + v * k2 + w * k3 + u * v * k4 + v * w * k5 + w * u * k6 + u * v * w * k7;
}
