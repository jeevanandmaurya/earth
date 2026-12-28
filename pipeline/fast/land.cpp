// The noise and landform part of the terrain function for a whole grid per call.
// landform.js is the definition; every line here follows it in the same order, so that the double version gives the same bits.
//   sh pipeline/fast/build.sh
#include "noise.h"
JS(pow) double js_pow(double, double); JS(sin) double js_sin(double); JS(cos) double js_cos(double); JS(atan2) double js_atan2(double, double);
extern "C" unsigned char __heap_base; EX(heap) int heap() { return (int)&__heap_base; }

// ---- plain noise over a list of points: out = noise(p * mul / div + o)
template <class V, class Fn> I void overall(int n, const double *P, double *out, Fn f) { // the last few points go through a small copy, so every point sees the same sums
  int i = 0; P3<V> q; for (; i + V::N <= n; i += V::N) { pts(P + i * 3, q); put(out + i, f(q)); }
  if (i < n) { double t[12], r[4]; for (int k = 0; k < V::N; k++) for (int m = 0; m < 3; m++) t[k * 3 + m] = P[(i + k < n ? i + k : n - 1) * 3 + m]; pts(t, q); put(r, f(q)); for (int k = 0; i < n; i++, k++) out[i] = r[k]; }
}
template <class V> I void values(const double *P, int n, double mul, double div, double ox, double oy, double oz, double *out) { overall<V>(n, P, out, [=](P3<V> &q) { return value<V>(q.x * mul / div + ox, q.y * mul / div + oy, q.z * mul / div + oz); }); }
EX(values) void values_d(const double *P, int n, double mul, double div, double ox, double oy, double oz, double *out) { values<D>(P, n, mul, div, ox, oy, oz, out); }
EX(values32) void values_f(const double *P, int n, double mul, double div, double ox, double oy, double oz, double *out) { values<F>(P, n, mul, div, ox, oy, oz, out); }
template <class V> I void noises(const double *P, int n, double mul, double div, double ox, double oy, double oz, double *out) { overall<V>(n, P, out, [=](P3<V> &q) { Slope<V> s; noise<false>(s, q.x * mul / div + ox, q.y * mul / div + oy, q.z * mul / div + oz); return s.v; }); }
EX(noises) void noises_d(const double *P, int n, double mul, double div, double ox, double oy, double oz, double *out) { noises<D>(P, n, mul, div, ox, oy, oz, out); }
EX(noises32) void noises_f(const double *P, int n, double mul, double div, double ox, double oy, double oz, double *out) { noises<F>(P, n, mul, div, ox, oy, oz, out); }

// ---- exp as V8 has it (fdlibm), so that both ways give the same bits
I D expv(D x) {
  const D ax = abs(x); const MD big = ax >= 0x1.62e43p-2, small = {wasm_i64x2_lt(ax.v, wasm_i64x2_splat(0x3e30000000000000ll))};
  D k = {wasm_f64x2_trunc((1.44269504088896338700e+00 * x + sel(x < 0.0, -.5, D::of(.5))).v)}; k = sel(big, k, 0.0);
  D hi = x - k * 6.93147180369123816490e-01, lo = k * 1.90821492927058770002e-10, r = hi - lo, t = r * r, c = r - t * (1.66666666666666019037e-01 + t * (-2.77777777770155933842e-03 + t * (6.61375632143793436117e-05 + t * (-1.65339022054652515390e-06 + t * 4.13813679705723846039e-08))));
  D y = 1.0 - ((lo - (r * c) / (2.0 - c)) - hi); v4 e = wasm_i32x4_trunc_sat_f64x2_zero(k.v); y.v = wasm_i64x2_add(y.v, wasm_i64x2_shl(wasm_i64x2_extend_low_i32x4(e), 52));
  y = sel(small, 1.0 + x, y); y = sel(MD{wasm_f64x2_eq(x.v, wasm_f64x2_splat(1))}, 2.718281828459045, y); return sel(x < -700.0, 0.0, y);
}
I F expv(F x) { // Cephes, good to 1 or 2 units in the last place
  x = max(min(x, 80.0), -80.0); F k = floor(x * 1.44269504088896341 + .5), r = x - k * .693359375; r = r - k * -2.12194440e-4; F y = ((((1.9875691500e-4 * r + 1.3981999507e-3) * r + 8.3334519073e-3) * r + 4.1665795894e-2) * r + 1.6666665459e-1) * r + 5.0000001201e-1;
  y = y * r * r + r + 1.0; return {wasm_i32x4_add(y.v, wasm_i32x4_shl(wasm_i32x4_trunc_sat_f32x4(k.v), 23))};
}
/** Math.hypot of V8: scaled, with Kahan's correction */
template <class V> I V hyp(V a, V b) { a = abs(a); b = abs(b); V m = max(a, b), x = a / m, y = b / m; return sel(m > 0.0, sqrt(x * x + y * y) * m, 0.0); }
template <class V> I V hyp(V a, V b, V d) { a = abs(a); b = abs(b); d = abs(d); V m = max(max(a, b), d), x = a / m, y = b / m, z = d / m, sum = x * x, t = y * y, p = sum + t, c = (p - sum) - t; sum = p; t = z * z - c; p = sum + t; return sel(m > 0.0, sqrt(p) * m, 0.0); }

// ---- landform.js
enum { OCT = 14, RIB = 2 };
struct Const { double lam[OCT], llam[OCT], ln, L0, L1, cell, grid, i0, i1; }; static Const K;  // Math.log is JavaScript's own
EX(consts) Const *consts() { return &K; }
enum { p_amp, p_floor, p_hurst, p_ridged, p_hetero, p_limit, p_carve, p_spacing, p_soil, p_soilm, p_trough, p_flat, p_sand, p_wiggle, p_cliff, p_beach, p_csand, p_relief, p_rough, p_tr, p_tg, p_tb, p_ice, p_gx, p_gy, p_gz, p_W };

template <class V> I V sinT(V t) { t = t - floor(t + .5); V y = t * (8.0 - 16.0 * abs(t)); return y * (.775 + .225 * abs(y)); }
template <class V> struct Str { V m, c, s; };
template <class V, class W> static __attribute__((noinline)) void stripes(Str<V> &o, W px, W py, W pz, V cx, V cy, V cz, double lam, double size, int seed) {
  double k = 1 / size, q = size / lam; I4 ix, iy, iz; V fx, fy, fz; split(px * k, ix, fx); split(py * k, iy, fy); split(pz * k, iz, fz);
  V u = fx * fx * (3.0 - 2.0 * fx), v = fy * fy * (3.0 - 2.0 * fy), w = fz * fz * (3.0 - 2.0 * fz), C = V::of(0), S = V::of(0);
  for (int n = 0; n < 8; n++) {
    int a = n & 1, b = n >> 1 & 1, c = n >> 2; V wt = (a ? u : 1.0 - u) * (b ? v : 1.0 - v) * (c ? w : 1.0 - w); auto on = !(wt < .004); if (!any(on)) continue;
    I4 h = hash(ix + a, iy + b, iz + c, seed); V t = ((fx - (double)a - num<V>(h, 255) / 320.0 + .4) * cx + (fy - (double)b - num<V>(shr(h, 8), 255) / 320.0 + .4) * cy + (fz - (double)c - num<V>(shr(h, 16), 255) / 320.0 + .4) * cz) * q + num<V>(shr(h, 24), 1) * .5;
    wt = sel(on, wt, 0.0); S = S + wt * sinT(t); C = C + wt * sinT(t + .25);
  }
  V m = sqrt(C * C + S * S), g = sel(m > 1e-6, 1.0 / m, 0.0); o.m = m; o.c = C * g; o.s = S * g;
}
/** x minus the cell chosen: JavaScript subtracts the cell from the double, single precision starts from the remainder */
I D off(D X, I4 a, D, int) { return X - num<D>(a); } I F off(WF, I4, F f, int k) { return f + (.5 - k); }
template <class V> struct Spot { V d, d2, r, x, y, z; I4 id; };
I I4 pickid(MD m, I4 a, I4 b) { return {wasm_v128_bitselect(a.v, b.v, wasm_i32x4_shuffle(m.v, m.v, 0, 2, 0, 2))}; } I I4 pickid(MF m, I4 a, I4 b) { return {wasm_v128_bitselect(a.v, b.v, m.v)}; }
template <class V> static __attribute__((noinline)) void feature(Spot<V> &q, const P3<V> &p, V n0, V n1, V n2, double lam, int seed, double rad, V share, double vary = .45) {
  double k = 1 / lam; auto X = p.x * k, Y = p.y * k, Z = p.z * k; I4 ix, iy, iz; V fx, fy, fz; split(X - .5, ix, fx); split(Y - .5, iy, fy); split(Z - .5, iz, fz); q.d = q.d2 = V::of(9); q.r = V::of(1); q.x = q.y = q.z = V::of(0); q.id = {wasm_i32x4_splat(0)}; V lim = share * 256.0;
  for (int o = 0; o < 8; o++) {
    int a = o & 1, b = o >> 1 & 1, c = o >> 2; I4 h = hash(ix + a, iy + b, iz + c, seed); auto on = num<V>(h, 255) < lim; if (!any(on)) continue;
    V x = off(X, ix + a, fx, a) - .25 - num<V>(shr(h, 8), 255) / 510.0, y = off(Y, iy + b, fy, b) - .25 - num<V>(shr(h, 16), 255) / 510.0, z = off(Z, iz + c, fz, c) - .25 - num<V>(shr(h, 24)) / 510.0, up = x * n0 + y * n1 + z * n2; on = on & !(up > .5) & !(up < -.5); if (!any(on)) continue;
    x = x - n0 * up; y = y - n1 * up; z = z - n2 * up; V r = rad * (1.0 - vary * num<V>(shr(h, 12), 255) / 255.0), d = sqrt(x * x + y * y + z * z) / r;
    auto in = on & (d < q.d), se = on & !in & (d < q.d2); q.d2 = sel(in, q.d, sel(se, d, q.d2)); q.d = sel(in, d, q.d); q.r = sel(in, r * lam, q.r); q.x = sel(in, x * lam, q.x); q.y = sel(in, y * lam, q.y); q.z = sel(in, z * lam, q.z); q.id = pickid(in, h, q.id);
  }
}
/** hash(id, k) as a share of 1 */
template <class V> I V R1(I4 id, int k) { I4 z = {wasm_i32x4_splat(0)}; return num<V>(hash(id, I4{wasm_i32x4_splat(k)}, z, 0), 0xffff) / 65536.0; }

/** height, slope x y z, roughness weight, valley depth, big shapes only */
template <class V> struct State { V h, sx, sy, sz, w, val, big; };
template <class V> struct Num { V amp, floor, hurst, ridged, hetero, limit, carve, spacing, soil, soilm, trough, relief; };
template <class V> static __attribute__((noinline)) void octaves(State<V> &S, const Num<V> &o, const P3<V> &p, V n0, V n1, V n2, int i0, int i1, double cell, V lam0, typename Of<V>::M fine, V damp, double grid) {
  typedef typename Of<V>::M M; V limit = o.limit * 1.6, U = max(0.0, o.trough), Vv = max(0.0, -o.trough), amp0 = (o.amp * o.relief + o.floor) * damp, h = S.h, sx = S.sx, sy = S.sy, sz = S.sz, w = S.w, val = S.val, big = S.big; const M live = !(amp0 <= 0.0); if (!any(live)) return;
  V typ = min(.5, o.relief / 1500.0), last = V::of(0); int have = -1; const M cuts = o.carve > 0.0, rdg = o.ridged > 0.0; const bool anycut = any(cuts), anyrdg = any(rdg); const V nh = -o.hurst;
  for (int i = i0; i < i1; i++) {
    const double lam = K.lam[i]; if (lam <= cell * 2) break; const M rib = i == RIB ? fine : V::of(0) > V::of(1); M on = live & (!(lam > lam0) | rib); if (!any(on)) continue; const double ll = K.llam[i], k = 1 / lam, fade0 = lam / (cell * 2) - 1, fade = fade0 < 1 ? fade0 : 1; V s2 = sx * sx + sy * sy + sz * sz, sl = sqrt(s2);
    V e0 = expv(nh * (double)i * K.ln), a = amp0 * e0 * fade; if (i == RIB && any(rib)) a = sel(rib, a * (.75 * smooth(.38, .8, sl)), a);
    { M so = ll < o.soilm; if (any(so & on)) a = sel(so, a * expv((ll - o.soilm) * o.soil * (1.0 - .8 * smooth(.6, .95, sl))), a); } on = on & !(a < .004); if (!any(on)) { last = e0; have = i; continue; }
    V e = 1.0 / (1.0 + limit * s2), r = typ, c = V::of(0);
    if (anycut) { if (i) { M up = K.lam[i - 1] < lam0; if (any(up)) { V ep = have == i - 1 ? last : expv(nh * (double)(i - 1) * K.ln); r = max(typ, sel(up, min(.8, amp0 * ep * 4.5 / K.lam[i - 1]), 0.0)); } else r = max(typ, 0.0); }
      c = sel(cuts, o.carve * smooth(.35, -.35, ll - o.spacing) * smooth(.01 + .06 * r, .06 + .4 * r, sl), 0.0); }
    last = e0; have = i; const V gk = V::of((grid * k) * (grid * k));
    const M g = on & (c > .02); if (any(g)) {
      V il = 1.0 / sl, cx = (n1 * sz - n2 * sy) * il, cy = (n2 * sx - n0 * sz) * il, cz = (n0 * sy - n1 * sx) * il; Str<V> t; stripes<V>(t, p.x, p.y, p.z, cx, cy, cz, lam, lam * 1.05, i * 31 + 5); V C = t.c, co = smooth(.03, .4, t.m);
      V E = 1.01 + 14.0 * gk, p1 = sqrt((E - C) * .5), p2 = sqrt((E + C) * .5), y = C * (1.0 - U - Vv) + U * (1.3 - 2.0 * p1) + Vv * (2.0 * p2 - 1.3);
      V b = a * c * co * 1.7 * min(1.0, expv((ll - o.spacing) * .28)) * e; b = b * (1.0 - .55 * abs(val) * (i > i0 || i0 ? 1.0 : 0.0)); V dh = -b * t.s * 6.2832 * k * .55;
      h = sel(g, h + b * y, h); sx = sel(g, sx + dh * cx, sx); sy = sel(g, sy + dh * cy, sy); sz = sel(g, sz + dh * cz, sz); val = sel(g, lerp(val, y, .6 * c * co), val);
    }
    const V nz = 1.0 - c; const M m = on & (nz > .06); if (any(m)) {
      const double f = i * 17.31; Slope<V> t; noise<true>(t, p.x * k + f, p.y * k - f, p.z * k + f * .5); V v = t.v, s = V::of(1), rn = t.x * n0 + t.y * n1 + t.z * n2;
      if (anyrdg && i < 9) { V q = sqrt(v * v + gk), s1 = lerp(V::of(1), -2.0 * v / sqrt(v * v + .03), o.ridged), v1 = lerp(v, .45 - 2.0 * q, o.ridged); s = sel(rdg, s1, s); v = sel(rdg, v1, v); }
      V b = a * nz * w * e * 2.4, q = b * s * k * .55; h = sel(m, h + b * v, h); sx = sel(m, sx + (t.x - rn * n0) * q, sx); sy = sel(m, sy + (t.y - rn * n1) * q, sy); sz = sel(m, sz + (t.z - rn * n2) * q, sz); w = sel(m, min(max(w * lerp(V::of(1), .86 + 1.15 * v, o.hetero), .3), 1.5), w);
    }
    if (lam > 900) big = sel(on, h, big);
  }
  S.h = h; S.sx = sx; S.sy = sy; S.sz = sz; S.w = w; S.val = val; S.big = big;
}
/** octaves() at n places that each have their own numbers. O: size numbers each, S: seven each, P: three each, fine: 1 where the map is fine */
template <class V> I void nodes(double *S, const double *O, int size, const double *P, int n, const double *damp, const double *fine) {
  enum { N = V::N }; for (int i = 0; i < n; i += N) {
    double t[12], s[28], o[4 * 18], dm[4], fi[4], nn[12]; for (int k = 0; k < N; k++) { int j = i + k < n ? i + k : n - 1; for (int m = 0; m < 3; m++) { nn[k * 3 + m] = P[j * 3 + m]; t[k * 3 + m] = P[j * 3 + m] * 6378137.0; } for (int m = 0; m < 7; m++) s[m * 4 + k] = S[j * 7 + m]; for (int m = 0; m < 18; m++) o[m * 4 + k] = O[j * size + m]; dm[k] = damp[j]; fi[k] = fine[j]; }
    #define Q(m) dbl<V>(o + (m) * 4)
    #define R(m) dbl<V>(s + (m) * 4)
    P3<V> p, q; pts(t, p); pts(nn, q); State<V> st = {R(0), R(1), R(2), R(3), R(4), R(5), R(6)}; Num<V> u = {Q(p_amp), Q(p_floor), Q(p_hurst), Q(p_ridged), Q(p_hetero), Q(p_limit), Q(p_carve), Q(p_spacing), Q(p_soil), Q(p_soilm), Q(p_trough), Q(p_relief)}; auto f = dbl<V>(fi) > 0.0;
    octaves<V>(st, u, p, narrow(q.x), narrow(q.y), narrow(q.z), (int)K.i0, (int)K.i1, K.cell, sel(f, K.L1, V::of(K.L0)), f, dbl<V>(dm), K.grid);
    put(s, st.h); put(s + 4, st.sx); put(s + 8, st.sy); put(s + 12, st.sz); put(s + 16, st.w); put(s + 20, st.val); put(s + 24, st.big); for (int k = 0; k < N && i + k < n; k++) for (int m = 0; m < 7; m++) S[(i + k) * 7 + m] = s[m * 4 + k];
    #undef Q
    #undef R
  }
}
EX(nodes) void nodes_d(double *S, const double *O, int size, const double *P, int n, const double *damp, const double *fine) { nodes<D>(S, O, size, P, n, damp, fine); }
EX(nodes32) void nodes_f(double *S, const double *O, int size, const double *P, int n, const double *damp, const double *fine) { nodes<F>(S, O, size, P, n, damp, fine); }
EX(exps) void exps(const double *x, double *y, int n) { for (int i = 0; i < n; i += 2) D::store(y + i, expv(D::load(x + i))); }
EX(hyps) void hyps(const double *a, const double *b, const double *c, double *y, int n) { for (int i = 0; i < n; i += 2) D::store(y + i, c ? hyp(D::load(a + i), D::load(b + i), D::load(c + i)) : hyp(D::load(a + i), D::load(b + i))); }
#include "finish.h"
#include "grid.h"
