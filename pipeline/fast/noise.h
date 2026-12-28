// noise.js, the same sums in the same order, for all lanes at once
#pragma once
#include "lanes.h"
/** corner -> its gradient: three components of -1, 0, 1 from the top four bits */
I I4 lattice(I4 h) { h = (h ^ shr(h, 13)) * 1274126177; return {wasm_v128_or(wasm_v128_and(wasm_u32x4_shr(h.v, 4), wasm_i32x4_splat(0x0F000000)), wasm_i32x4_splat(0x00FFFFFF))}; }
#define G3(...) wasm_i8x16_const(__VA_ARGS__)
#define GX G3(1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0, 1, -1, 0, 0)
#define GY G3(1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1, 1, 1, -1, -1)
#define GZ G3(0, 0, 0, 0, 1, 1, -1, -1, 1, 1, -1, -1, 0, 0, 1, -1)
I I4 pick(v4 t, I4 k) { return {wasm_i32x4_shr(wasm_i8x16_swizzle(t, k.v), 24)}; }
template <class V> struct Grad { V x, y, z; };
I void grads(I4 X, I4 X1, I4 yz, Grad<D> &a, Grad<D> &b) { // both corners along x in one go
  I4 k = lattice(I4{wasm_i64x2_shuffle(X.v, X1.v, 0, 2)} ^ I4{wasm_i64x2_shuffle(yz.v, yz.v, 0, 0)}), x = pick(GX, k), y = pick(GY, k), z = pick(GZ, k);
  #define HI(q) I4{wasm_i64x2_shuffle(q.v, q.v, 1, 1)}
  a = {num<D>(x), num<D>(y), num<D>(z)}; b = {num<D>(HI(x)), num<D>(HI(y)), num<D>(HI(z))};
}
I void grads(I4 X, I4 X1, I4 yz, Grad<F> &a, Grad<F> &b) { I4 k = lattice(X ^ yz), l = lattice(X1 ^ yz); a = {num<F>(pick(GX, k)), num<F>(pick(GY, k)), num<F>(pick(GZ, k))}; b = {num<F>(pick(GX, l)), num<F>(pick(GY, l)), num<F>(pick(GZ, l))}; }
#define CORNERS I4 ix, iy, iz; V fx, fy, fz; split(x, ix, fx); split(y, iy, fy); split(z, iz, fz); V gx = fx - 1.0, gy = fy - 1.0, gz = fz - 1.0; \
  I4 X = ix * 73856093, Y = iy * 19349663, Z = iz * 83492791, X1 = X + 73856093, Y1 = Y + 19349663, Z1 = Z + 83492791; Grad<V> a, b, c, d, e, f, h, k; grads(X, X1, Y ^ Z, a, b); grads(X, X1, Y1 ^ Z, c, d); grads(X, X1, Y ^ Z1, e, f); grads(X, X1, Y1 ^ Z1, h, k); \
  V va = a.x * fx + a.y * fy + a.z * fz, vb = b.x * gx + b.y * fy + b.z * fz, vc = c.x * fx + c.y * gy + c.z * fz, vd = d.x * gx + d.y * gy + d.z * fz, ve = e.x * fx + e.y * fy + e.z * gz, vf = f.x * gx + f.y * fy + f.z * gz, vh = h.x * fx + h.y * gy + h.z * gz, vk = k.x * gx + k.y * gy + k.z * gz; \
  V u = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0), v = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0), w = fz * fz * fz * (fz * (fz * 6.0 - 15.0) + 10.0);
template <class V, class W> static __attribute__((noinline)) V value(W x, W y, W z) { CORNERS V p = va + u * (vb - va), q = vc + u * (vd - vc), r = ve + u * (vf - ve), s = vh + u * (vk - vh), t = p + v * (q - p); return t + w * (r + v * (s - r) - t); }
template <class V> struct Slope { V v, x, y, z; };
template <bool SLOPE, class V, class W> static __attribute__((noinline)) void noise(Slope<V> &o, W x, W y, W z) {
  CORNERS V k1 = vb - va, k2 = vc - va, k3 = ve - va, k4 = va - vb - vc + vd, k5 = va - vc - ve + vh, k6 = va - vb - ve + vf, k7 = -va + vb + vc - vd + ve - vf - vh + vk;
  if (SLOPE) {
    V du = 30.0 * fx * fx * (fx * (fx - 2.0) + 1.0), dv = 30.0 * fy * fy * (fy * (fy - 2.0) + 1.0), dw = 30.0 * fz * fz * (fz * (fz - 2.0) + 1.0);
    V uv = u * v, vw = v * w, wu = w * u, uvw = uv * w, A0 = 1.0 - u - v - w + uv + vw + wu - uvw, B0 = u - uv - wu + uvw, C0 = v - uv - vw + uvw, D0 = uv - uvw, E0 = w - vw - wu + uvw, F0 = wu - uvw, H0 = vw - uvw;
    #define SUM(m) A0 * a.m + B0 * b.m + C0 * c.m + D0 * d.m + E0 * e.m + F0 * f.m + H0 * h.m + uvw * k.m
    o.x = SUM(x) + du * (k1 + v * k4 + w * k6 + v * w * k7); o.y = SUM(y) + dv * (k2 + w * k5 + u * k4 + w * u * k7); o.z = SUM(z) + dw * (k3 + u * k6 + v * k5 + u * v * k7);
  }
  o.v = va + u * k1 + v * k2 + w * k3 + u * v * k4 + v * w * k5 + w * u * k6 + u * v * w * k7;
}
/** math.js hash() */
I I4 hash(I4 a, I4 b, I4 c, int seed) { I4 h = a * 73856093 ^ b * 19349663 ^ c * 83492791 ^ I4{wasm_i32x4_splat((int)((unsigned)seed * 1640531513u))}; h = (h ^ shr(h, 15)) * 0x2c1b3c6d; h = (h ^ shr(h, 12)) * 0x297a2d39; return h ^ shr(h, 15); }
