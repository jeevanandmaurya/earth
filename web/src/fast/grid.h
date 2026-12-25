// Work on the finished grid that is the same sum for every point: normals, the painted texture at twice the grid, the mesh, the cubic map reading.
enum { GB = 131, G1 = 129, N1 = 257 };
I D pair(const float *p) { return {wasm_f64x2_promote_low_f32x4(wasm_v128_load64_zero(p))}; }
/** P: 131 x 131 directions, H: heights -> three bytes a texel in t0 (normal, normal, hollow) and the slope of each texel */
EX(normals) void normals(const double *P, const float *H, double cell, unsigned char *t0, double *slope) {
  const double A = 6378137; for (int j = 0; j < G1; j++) for (int k = 0; k < G1; k += 2) {
    const int last = k == G1 - 1, i = (j + 1) * GB + k + 1 - last; P3<D> n, e, w, s, t; pts(P + i * 3, n); pts(P + i * 3 + 3, e); pts(P + i * 3 - 3, w); pts(P + (i + GB) * 3, s); pts(P + (i - GB) * 3, t); // the last texel of a row goes again with the one before it
    D ux = (e.x - w.x) * A, uy = (e.y - w.y) * A, uz = (e.z - w.z) * A, vx = (s.x - t.x) * A, vy = (s.y - t.y) * A, vz = (s.z - t.z) * A, h = pair(H + i), he = pair(H + i + 1), hw = pair(H + i - 1), hs = pair(H + i + GB), hn = pair(H + i - GB);
    D a = he - hw, b = hs - hn, uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz, det = uu * vv - uv * uv, p = (a * vv - b * uv) / det, r = (b * uu - a * uv) / det;
    D nx = n.x - ux * p - vx * r, ny = n.y - uy * p - vy * r, nz = n.z - uz * p - vz * r, il = 1.0 / hyp(nx, ny, nz); nx = nx * il; ny = ny * il; nz = nz * il;
    D q = 1.0 / (abs(nx) + abs(ny) + abs(nz)), ox = nx * q, oy = ny * q; MD under = nz < 0.0; D tx = (1.0 - abs(oy)) * sel(ox < 0.0, -1.0, D::of(1)), ty = (1.0 - abs(ox)) * sel(oy < 0.0, -1.0, D::of(1)); ox = sel(under, tx, ox); oy = sel(under, ty, oy);
    D lap = (he + hw + hs + hn - 4.0 * h) / cell, c = min(max(128.0 + lap * 110.0, 0.0), 255.0), sl = 1.0 - (nx * n.x + ny * n.y + nz * n.z); const int o = j * G1 + k - last; D::store(slope + o, sl);
    v4 X = wasm_i32x4_trunc_sat_f64x2_zero((ox * 127.5 + 127.5 + .5).v), Y = wasm_i32x4_trunc_sat_f64x2_zero((oy * 127.5 + 127.5 + .5).v), Z = wasm_i32x4_trunc_sat_f64x2_zero(c.v);
    #define B3(l) { unsigned char *d = t0 + (o + l) * 4; d[0] = wasm_i32x4_extract_lane(X, l); d[1] = wasm_i32x4_extract_lane(Y, l); d[2] = wasm_i32x4_extract_lane(Z, l); }
    B3(0) B3(1)
  }
}
/** 129 x 129 texels -> 257 x 257, halfway texels are means, rounded down as JavaScript does */
EX(twice) void twice(const unsigned char *a, unsigned char *out) {
  for (int j = 0; j < N1; j++) { const unsigned char *p = a + (j >> 1) * G1 * 4, *q = p + (j & 1) * G1 * 4; unsigned char *o = out + j * N1 * 4;
    for (int k = 0; k < 128; k += 4, o += 32) { v4 A = wasm_v128_load(p + k * 4), B = wasm_v128_load(p + k * 4 + 4), C = wasm_v128_load(q + k * 4), E = wasm_v128_load(q + k * 4 + 4);
      v4 l = wasm_i16x8_add(wasm_u16x8_extend_low_u8x16(A), wasm_u16x8_extend_low_u8x16(C)), h = wasm_i16x8_add(wasm_u16x8_extend_high_u8x16(A), wasm_u16x8_extend_high_u8x16(C)), l2 = wasm_i16x8_add(l, wasm_i16x8_add(wasm_u16x8_extend_low_u8x16(B), wasm_u16x8_extend_low_u8x16(E))), h2 = wasm_i16x8_add(h, wasm_i16x8_add(wasm_u16x8_extend_high_u8x16(B), wasm_u16x8_extend_high_u8x16(E)));
      v4 even = wasm_u8x16_narrow_i16x8(wasm_u16x8_shr(l, 1), wasm_u16x8_shr(h, 1)), odd = wasm_u8x16_narrow_i16x8(wasm_u16x8_shr(l2, 2), wasm_u16x8_shr(h2, 2)); wasm_v128_store(o, wasm_i32x4_shuffle(even, odd, 0, 4, 1, 5)); wasm_v128_store(o + 16, wasm_i32x4_shuffle(even, odd, 2, 6, 3, 7)); }
    for (int m = 0; m < 4; m++) o[m] = (p[512 + m] + q[512 + m]) >> 1; }
}
/** cubic() of raster.js at n places of one map, all at least two samples inside its edge. kind 0: 32-bit numbers, 1: whole half metres in 16 bits */
template <class T> I void cubics(const T *a, int w, const double *xs, const double *ys, int n, double *out) {
  for (int i = 0; i < n; i += 2) { const int b = i + 1 < n ? i + 1 : i; D x = {wasm_f64x2_make(xs[i], xs[b])}, y = {wasm_f64x2_make(ys[i], ys[b])}, x0 = floor(x), y0 = floor(y), t = x - x0, s = y - y0, w0 = t * (-.5 + t * (1.0 - .5 * t)), w1 = 1.0 + t * t * (1.5 * t - 2.5), w2 = t * (.5 + t * (2.0 - 1.5 * t)), w3 = t * t * (.5 * t - .5), r[4];
    const T *p = a + ((int)wasm_f64x2_extract_lane(y0.v, 0) - 1) * w + (int)wasm_f64x2_extract_lane(x0.v, 0) - 1, *q = a + ((int)wasm_f64x2_extract_lane(y0.v, 1) - 1) * w + (int)wasm_f64x2_extract_lane(x0.v, 1) - 1;
    for (int k = 0; k < 4; k++, p += w, q += w) { D c[4]; if (sizeof(T) == 4) { v4 P = wasm_v128_load(p), Q = wasm_v128_load(q), lo = wasm_i32x4_shuffle(P, Q, 0, 4, 1, 5), hi = wasm_i32x4_shuffle(P, Q, 2, 6, 3, 7); c[0] = {wasm_f64x2_promote_low_f32x4(lo)}; c[1] = {wasm_f64x2_promote_low_f32x4(wasm_i64x2_shuffle(lo, lo, 1, 1))}; c[2] = {wasm_f64x2_promote_low_f32x4(hi)}; c[3] = {wasm_f64x2_promote_low_f32x4(wasm_i64x2_shuffle(hi, hi, 1, 1))}; }
      else { v4 P = wasm_i32x4_load16x4(p), Q = wasm_i32x4_load16x4(q), lo = wasm_i32x4_shuffle(P, Q, 0, 4, 1, 5), hi = wasm_i32x4_shuffle(P, Q, 2, 6, 3, 7); c[0] = num<D>(I4{lo}); c[1] = num<D>(I4{wasm_i64x2_shuffle(lo, lo, 1, 1)}); c[2] = num<D>(I4{hi}); c[3] = num<D>(I4{wasm_i64x2_shuffle(hi, hi, 1, 1)}); }
      r[k] = c[0] * w0 + c[1] * w1 + c[2] * w2 + c[3] * w3; }
    D v = r[0] * s * (-.5 + s * (1.0 - .5 * s)) + r[1] * (1.0 + s * s * (1.5 * s - 2.5)) + r[2] * s * (.5 + s * (2.0 - 1.5 * s)) + r[3] * s * s * (.5 * s - .5); double e[2]; D::store(e, v); out[i] = e[0]; out[b] = b > i ? e[1] : e[0]; }
}
EX(cubics) void cubics_(const void *a, int kind, int w, const double *xs, const double *ys, int n, double *out) { if (kind) cubics((const short *)a, w, xs, ys, n, out); else cubics((const float *)a, w, xs, ys, n, out); }
