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
