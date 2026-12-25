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
/** the core of cubic() of raster.js: 4 x 4 samples from p for one lane and from q for the other */
I void four(const float *p, const float *q, D *c) { v4 P = wasm_v128_load(p), Q = wasm_v128_load(q), lo = wasm_i32x4_shuffle(P, Q, 0, 4, 1, 5), hi = wasm_i32x4_shuffle(P, Q, 2, 6, 3, 7); c[0] = {wasm_f64x2_promote_low_f32x4(lo)}; c[1] = {wasm_f64x2_promote_low_f32x4(wasm_i64x2_shuffle(lo, lo, 1, 1))}; c[2] = {wasm_f64x2_promote_low_f32x4(hi)}; c[3] = {wasm_f64x2_promote_low_f32x4(wasm_i64x2_shuffle(hi, hi, 1, 1))}; }
I void four(const short *p, const short *q, D *c) { v4 P = wasm_i32x4_load16x4(p), Q = wasm_i32x4_load16x4(q), lo = wasm_i32x4_shuffle(P, Q, 0, 4, 1, 5), hi = wasm_i32x4_shuffle(P, Q, 2, 6, 3, 7); c[0] = num<D>(I4{lo}); c[1] = num<D>(I4{wasm_i64x2_shuffle(lo, lo, 1, 1)}); c[2] = num<D>(I4{hi}); c[3] = num<D>(I4{wasm_i64x2_shuffle(hi, hi, 1, 1)}); }
template <class T> I D cubic(const T *p, const T *q, int w, D t, D s) {
  D w0 = t * (-.5 + t * (1.0 - .5 * t)), w1 = 1.0 + t * t * (1.5 * t - 2.5), w2 = t * (.5 + t * (2.0 - 1.5 * t)), w3 = t * t * (.5 * t - .5), r[4]; for (int k = 0; k < 4; k++, p += w, q += w) { D c[4]; four(p, q, c); r[k] = c[0] * w0 + c[1] * w1 + c[2] * w2 + c[3] * w3; }
  return r[0] * s * (-.5 + s * (1.0 - .5 * s)) + r[1] * (1.0 + s * s * (1.5 * s - 2.5)) + r[2] * s * (.5 + s * (2.0 - 1.5 * s)) + r[3] * s * s * (.5 * s - .5); }
/** heights at n places. A place is answered if who[i] is me and all 16 samples lie well inside this map; JavaScript asks the tile itself for the rest */
template <class T, class Fn> I void heights(const T *map, int w, const double *lat, const double *lon, const int *who, int me, int n, double *out, Fn at) {
  for (int i = 0; i < n; i += 2) { const int b = i + 1 < n ? i + 1 : i; const bool A = who[i] == me, B = who[b] == me; if (!A && !B) continue; D x, y; at(D{wasm_f64x2_make(lon[i], lon[b])}, D{wasm_f64x2_make(lat[i], lat[b])}, x, y); D x0 = floor(x), y0 = floor(y);
    MD in = (x0 > 2.0) & (y0 > 2.0) & (x0 < (double)(w - 4)) & (y0 < (double)(w - 4)) & MD{wasm_i64x2_make(-(long long)A, -(long long)B)}; if (!any(in)) continue; x0 = sel(in, x0, 1.0); D yy = sel(in, y0, 1.0);
    const T *p = map + ((int)wasm_f64x2_extract_lane(yy.v, 0) - 1) * w + (int)wasm_f64x2_extract_lane(x0.v, 0) - 1, *q = map + ((int)wasm_f64x2_extract_lane(yy.v, 1) - 1) * w + (int)wasm_f64x2_extract_lane(x0.v, 1) - 1; D v = cubic(p, q, w, x - x0, y - y0); if (sizeof(T) == 2) v = v / 2.0;
    if (wasm_i64x2_extract_lane(in.v, 0)) out[i] = wasm_f64x2_extract_lane(v.v, 0); if (wasm_i64x2_extract_lane(in.v, 1)) out[b] = wasm_f64x2_extract_lane(v.v, 1); }
}
enum { MB = 454 }; static const double MT = 450, MM = 1800; // samples a tile has at one minute and at a quarter of it; samples of a copy
I D quarter(D x) { return min(max(D{wasm_f64x2_trunc((x / MT).v)}, 0.0), 3.0); }
/** which of the 16 blocks of a tile these places read: one bit each */
EX(blocks) int blocks(double tx, double ty, const double *lat, const double *lon, const int *who, int me, int n) { int m = 0; for (int i = 0; i < n; i++) if (who[i] == me) { double x = ((lon[i] + 180) / 7.5 - tx) * MM - .5, y = ((90 - lat[i]) / 7.5 - ty) * MM - .5; int a = (int)(x / MT), b = (int)(y / MT); a = a < 0 ? 0 : a > 3 ? 3 : a; b = b < 0 ? 0 : b > 3 ? 3 : b; m |= 1 << (b * 4 + a); } return m; }
/** block i, j of the fine level */
EX(fine) void fine(const short *map, double tx, double ty, double i, double j, const double *lat, const double *lon, const int *who, int me, int n, double *out) {
  heights(map, MB, lat, lon, who, me, n, out, [=](D lo, D la, D &x, D &y) { x = ((lo + 180.0) / 7.5 - tx) * MM - .5; y = ((90.0 - la) / 7.5 - ty) * MM - .5; MD here = {wasm_v128_and(wasm_f64x2_eq(quarter(x).v, wasm_f64x2_splat(i)), wasm_f64x2_eq(quarter(y).v, wasm_f64x2_splat(j)))}; x = sel(here, x - i * MT + 2.0, -9.0); y = y - j * MT + 2.0; }); }
/** the one-minute level of a tile */
EX(minute) void minute(const float *map, double tx, double ty, const double *lat, const double *lon, const int *who, int me, int n, double *out) { heights(map, MB, lat, lon, who, me, n, out, [=](D lo, D la, D &x, D &y) { x = ((lo + 180.0) / 7.5 - tx) * MT + 1.5; y = ((90.0 - la) / 7.5 - ty) * MT + 1.5; }); }
/** Tile.height() where the 16 samples belong to several blocks or tiles. fine: 1 or 0. A window of w x w samples from x0, y0 holds them all, each asked for once. map 0: only tells which samples are needed: box = x0, y0, x1, y1, places */
struct Near { int x, y; double t, s; };
I Near whereabouts(bool fine, double tx, double ty, double lat, double lon) { double u = (lon + 180) / 7.5 - tx, v = (90 - lat) / 7.5 - ty, x, y, i0 = 0, j0 = 0; if (fine) { x = u * MM - .5; y = v * MM - .5; int i = (int)(x / MT), j = (int)(y / MT); i = i < 0 ? 0 : i > 3 ? 3 : i; j = j < 0 ? 0 : j > 3 ? 3 : j; x = x - i * MT + 2; y = y - j * MT + 2; i0 = i * MT - 2; j0 = j * MT - 2; } else { x = u * MT + 1.5; y = v * MT + 1.5; }
  double a = __builtin_floor(x), b = __builtin_floor(y); return {(int)(i0 + a) - 1, (int)(j0 + b) - 1, x - a + 1 - 1, y - b + 1 - 1}; } // patch() adds the 1 as well: it costs the last bits
EX(seam) int seam(const float *map, int w, int x0, int y0, int fine, double tx, double ty, const double *lat, const double *lon, const int *who, int me, int n, double *out, int *box) {
  int a = 1 << 30, b = a, c = -a, d = -a, k = 0; for (int i = 0; i < n; i++) if (who[i] == me && out[i] != out[i]) { const Near p = whereabouts(fine, tx, ty, lat[i], lon[i]); if (!map) { k++; if (p.x < a) a = p.x; if (p.y < b) b = p.y; if (p.x > c) c = p.x; if (p.y > d) d = p.y; continue; }
    const float *q = map + (p.y - y0) * w + p.x - x0; double v = wasm_f64x2_extract_lane(cubic(q, q, w, D::of(p.t), D::of(p.s)).v, 0); out[i] = fine ? v / 2 : v; }
  if (!map) { box[0] = a; box[1] = b; box[2] = c + 3; box[3] = d + 3; } return k; }
/** the six-minute map of the whole Earth, of which map is a window of w x w samples from x0, y0. The fraction is taken before the window is moved. */
EX(earth) void earth(const float *map, int w, double x0, double y0, const double *lat, const double *lon, const int *who, int me, int n, double *out) {
  for (int i = 0; i < n; i += 2) { const int b = i + 1 < n ? i + 1 : i; if (me >= 0 && who[i] != me && who[b] != me) continue; D x = (D{wasm_f64x2_make(lon[i], lon[b])} + 180.0) * 10.0 - .5, y = (90.0 - D{wasm_f64x2_make(lat[i], lat[b])}) * 10.0 - .5, fx = floor(x), fy = floor(y), a = fx - x0 - 1.0, c = fy - y0 - 1.0;
    MD in = (a >= 0.0) & (c >= 0.0) & (a <= (double)(w - 4)) & (c <= (double)(w - 4)); a = sel(in, a, 0.0); c = sel(in, c, 0.0); D v = cubic(map + (int)wasm_f64x2_extract_lane(c.v, 0) * w + (int)wasm_f64x2_extract_lane(a.v, 0), map + (int)wasm_f64x2_extract_lane(c.v, 1) * w + (int)wasm_f64x2_extract_lane(a.v, 1), w, x - fx, y - fy);
    if (wasm_i64x2_extract_lane(in.v, 0) && (me < 0 || who[i] == me)) out[i] = wasm_f64x2_extract_lane(v.v, 0); if (wasm_i64x2_extract_lane(in.v, 1) && (me < 0 || who[b] == me)) out[b] = wasm_f64x2_extract_lane(v.v, 1); }
}
