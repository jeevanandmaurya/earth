// Lanes: the same code for 2 points in double precision (D) or 4 points in single precision (F).
// Places on Earth are always double (W): only what is left after taking the lattice cell away may be single.
#pragma once
#include <wasm_simd128.h>
#define EX(n) extern "C" __attribute__((export_name(#n)))
#define JS(n) extern "C" __attribute__((import_module("m"), import_name(#n)))
#define IN inline __attribute__((always_inline))
#define I static IN
typedef v128_t v4;
struct I4 { v4 v; };                      // 4 integers; D uses the lower two
struct D { v4 v; enum { N = 2 }; typedef double S; I D of(double x) { return {wasm_f64x2_splat(x)}; } I D load(const S *p) { return {wasm_v128_load(p)}; } I void store(S *p, D a) { wasm_v128_store(p, a.v); } };
struct F { v4 v; enum { N = 4 }; typedef float S; I F of(double x) { return {wasm_f32x4_splat((float)x)}; } I F load(const S *p) { return {wasm_v128_load(p)}; } I void store(S *p, F a) { wasm_v128_store(p, a.v); } };
struct MD { v4 v; }; struct MF { v4 v; }; // masks
template <class V> struct Of; template <> struct Of<D> { typedef MD M; }; template <> struct Of<F> { typedef MF M; };
#define OPS(T, M, p) \
  I T operator+(T a, T b) { return {p##_add(a.v, b.v)}; } I T operator-(T a, T b) { return {p##_sub(a.v, b.v)}; } I T operator*(T a, T b) { return {p##_mul(a.v, b.v)}; } I T operator/(T a, T b) { return {p##_div(a.v, b.v)}; } \
  I T operator+(T a, double b) { return a + T::of(b); } I T operator-(T a, double b) { return a - T::of(b); } I T operator*(T a, double b) { return a * T::of(b); } I T operator/(T a, double b) { return a / T::of(b); } \
  I T operator+(double a, T b) { return T::of(a) + b; } I T operator-(double a, T b) { return T::of(a) - b; } I T operator*(double a, T b) { return T::of(a) * b; } I T operator/(double a, T b) { return T::of(a) / b; } \
  I T operator-(T a) { return {p##_neg(a.v)}; } I M operator<(T a, T b) { return {p##_lt(a.v, b.v)}; } I M operator>(T a, T b) { return {p##_gt(a.v, b.v)}; } I M operator>=(T a, T b) { return {p##_ge(a.v, b.v)}; } I M operator<=(T a, T b) { return {p##_le(a.v, b.v)}; } \
  I M operator<(double a, T b) { return T::of(a) < b; } I M operator>(double a, T b) { return T::of(a) > b; } I M operator<(T a, double b) { return a < T::of(b); } I M operator>(T a, double b) { return a > T::of(b); } I M operator>=(T a, double b) { return a >= T::of(b); } I M operator<=(T a, double b) { return a <= T::of(b); } \
  I T abs(T a) { return {p##_abs(a.v)}; } I T sqrt(T a) { return {p##_sqrt(a.v)}; } I T floor(T a) { return {p##_floor(a.v)}; } \
  I T max(T a, T b) { return {p##_pmax(b.v, a.v)}; } I T min(T a, T b) { return {p##_pmin(b.v, a.v)}; } I T max(double a, T b) { return max(T::of(a), b); } I T min(double a, T b) { return min(T::of(a), b); } I T max(T a, double b) { return max(a, T::of(b)); } I T min(T a, double b) { return min(a, T::of(b)); } \
  I M operator&(M a, M b) { return {wasm_v128_and(a.v, b.v)}; } I M operator|(M a, M b) { return {wasm_v128_or(a.v, b.v)}; } I M operator!(M a) { return {wasm_v128_not(a.v)}; } I bool any(M a) { return wasm_v128_any_true(a.v); } \
  I T sel(M m, T a, T b) { return {wasm_v128_bitselect(a.v, b.v, m.v)}; } I T sel(M m, double a, T b) { return sel(m, T::of(a), b); } I T sel(M m, T a, double b) { return sel(m, a, T::of(b)); } \
  I M isnum(T a) { return {p##_eq(a.v, a.v)}; }
OPS(D, MD, wasm_f64x2) OPS(F, MF, wasm_f32x4)
I bool full(MD a) { return wasm_i64x2_all_true(a.v); } I bool full(MF a) { return wasm_i32x4_all_true(a.v); }
template <class V> I V clamp01(V x) { return min(max(x, 0.0), 1.0); }
template <class V, class A, class B> I V smooth(A a, B b, V x) { V t = clamp01((x - a) / (b - a)); return t * t * (3.0 - 2.0 * t); }
I double smooth1(double a, double b, double x) { double t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
template <class V, class A, class B> I V lerp(A a, B b, V t) { return a + (b - a) * t; }
template <class V> I V lerp1(double a, double b, V t) { return a + (b - a) * t; }

// integers
I I4 operator+(I4 a, I4 b) { return {wasm_i32x4_add(a.v, b.v)}; } I I4 operator+(I4 a, int b) { return {wasm_i32x4_add(a.v, wasm_i32x4_splat(b))}; } I I4 operator*(I4 a, int b) { return {wasm_i32x4_mul(a.v, wasm_i32x4_splat(b))}; } I I4 operator^(I4 a, I4 b) { return {wasm_v128_xor(a.v, b.v)}; } I I4 operator&(I4 a, int b) { return {wasm_v128_and(a.v, wasm_i32x4_splat(b))}; } I I4 shr(I4 a, int n) { return {wasm_u32x4_shr(a.v, n)}; }
template <class V> IN V num(I4 a); template <> IN D num<D>(I4 a) { return {wasm_f64x2_convert_low_i32x4(a.v)}; } template <> IN F num<F>(I4 a) { return {wasm_f32x4_convert_i32x4(a.v)}; }
template <class V> I V num(I4 a, int b) { return num<V>(a & b); }

// places: one double per lane
struct WF { D a, b; };
template <class V> struct Wide; template <> struct Wide<D> { typedef D T; }; template <> struct Wide<F> { typedef WF T; };
#define WOP(o) I WF operator o(WF p, double k) { return {p.a o k, p.b o k}; } I WF operator o(WF p, WF q) { return {p.a o q.a, p.b o q.b}; }
WOP(+) WOP(-) WOP(*) WOP(/)
I D narrow(D a) { return a; } I F narrow(WF a) { return {wasm_i32x4_shuffle(wasm_f32x4_demote_f64x2_zero(a.a.v), wasm_f32x4_demote_f64x2_zero(a.b.v), 0, 1, 4, 5)}; }
I D widen(D a) { return a; } I WF widen(F a) { return {{wasm_f64x2_promote_low_f32x4(a.v)}, {wasm_f64x2_promote_low_f32x4(wasm_i32x4_shuffle(a.v, a.v, 2, 3, 2, 3))}}; }
/** cell of the lattice and what is left */
I void split(D x, I4 &i, D &f) { D l = floor(x); i = {wasm_i32x4_trunc_sat_f64x2_zero(l.v)}; f = x - l; }
I void split(WF x, I4 &i, F &f) { D l = floor(x.a), m = floor(x.b); i = {wasm_i32x4_shuffle(wasm_i32x4_trunc_sat_f64x2_zero(l.v), wasm_i32x4_trunc_sat_f64x2_zero(m.v), 0, 1, 4, 5)}; f = narrow(WF{x.a - l, x.b - m}); }
template <class V> struct P3 { typename Wide<V>::T x, y, z; };
/** three doubles a point -> lanes */
I void pts(const double *p, P3<D> &q) { v4 a = wasm_v128_load(p), b = wasm_v128_load(p + 2), c = wasm_v128_load(p + 4); q.x = {wasm_i64x2_shuffle(a, b, 0, 3)}; q.y = {wasm_i64x2_shuffle(a, c, 1, 2)}; q.z = {wasm_i64x2_shuffle(b, c, 0, 3)}; }
I void pts(const double *p, P3<F> &q) { P3<D> a, b; pts(p, a); pts(p + 6, b); q.x = {a.x, b.x}; q.y = {a.y, b.y}; q.z = {a.z, b.z}; }
I D gather(const double *p, int s, D *) { return {wasm_f64x2_make(p[0], p[s])}; } I F gather(const double *p, int s, F *) { return {wasm_f32x4_make((float)p[0], (float)p[s], (float)p[2 * s], (float)p[3 * s])}; }
template <class V> I V dbl(const double *p) { return gather(p, 1, (V *)0); } // load doubles
I void put(double *p, D a) { wasm_v128_store(p, a.v); } I void put(double *p, F a) { WF w = widen(a); wasm_v128_store(p, w.a.v); wasm_v128_store(p + 2, w.b.v); }
/** a function of JavaScript for each lane, so that both ways round alike */
template <class Fn> I D each(Fn f, D a, D b) { return {wasm_f64x2_make(f(wasm_f64x2_extract_lane(a.v, 0), wasm_f64x2_extract_lane(b.v, 0)), f(wasm_f64x2_extract_lane(a.v, 1), wasm_f64x2_extract_lane(b.v, 1)))}; }
template <class Fn> I F each(Fn f, F a, F b) { WF p = widen(a), q = widen(b); return narrow(WF{each(f, p.a, q.a), each(f, p.b, q.b)}); }
