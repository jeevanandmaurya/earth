/* The slow parts: lengths and areas of WKB shapes, streets cut into squares, points beside streets, and a reader for OpenStreetMap PBF files.
   Compiled by common.py: gcc -O3 -shared -fPIC geo.c -lz -lm */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <math.h>
#include <zlib.h>
#define M 111195.0797            /* metres of one degree */
#define RAD 0.017453292519943295
typedef const uint8_t *P; typedef int64_t i64; typedef uint64_t u64;
static inline uint32_t u32(P p) { uint32_t v; memcpy(&v, p, 4); return v; }
static inline double f64(P p) { double v; memcpy(&v, p, 8); return v; }

/* ---- shapes ---- */
typedef struct { double len, area, x0, y0, x1, y1; int dim; } Shape;
static double ring(P p, uint32_t n, Shape *s, double *area) {
  double L = 0, A = 0, ox = f64(p), oy = f64(p + 8), px = ox, py = oy, c = cos(oy * RAD);
  for (uint32_t i = 0; i < n; i++) { double x = f64(p + i * 16), y = f64(p + i * 16 + 8); if (x < s->x0) s->x0 = x; if (x > s->x1) s->x1 = x; if (y < s->y0) s->y0 = y; if (y > s->y1) s->y1 = y;
    double dx = (x - px) * c, dy = y - py; L += sqrt(dx * dx + dy * dy); A += (px - ox) * c * (y - oy) - (x - ox) * c * (py - oy); px = x; py = y; }
  *area = fabs(A) / 2 * M * M; return L * M; }
static P shape(P p, Shape *s) {
  uint32_t t = u32(p + 1) % 1000, n; p += 5;
  if (t == 1) { double a; ring(p, 1, s, &a); return p + 16; }
  n = u32(p); p += 4;
  if (t == 2) { double a; if (n) s->len += ring(p, n, s, &a); if (s->dim < 1) s->dim = 1; return p + 16 * (size_t)n; }
  if (t == 3) { s->dim = 2; for (uint32_t i = 0; i < n; i++) { uint32_t k = u32(p); p += 4; double a = 0; if (k) { s->len += ring(p, k, s, &a); s->area += i ? -a : a; } p += 16 * (size_t)k; } return p; }
  for (uint32_t i = 0; i < n; i++) p = shape(p, s); return p; }
/* out: n x 5: length or outline in m, area in m2, middle lon, middle lat, dimension */
void measure(P b, const i64 *o, i64 n, double *out) {
  for (i64 i = 0; i < n; i++) { Shape s = {0, 0, 1e9, 1e9, -1e9, -1e9, 0}; if (o[i + 1] > o[i]) shape(b + o[i], &s); double *q = out + i * 5; q[0] = s.len; q[1] = s.area; q[2] = (s.x0 + s.x1) / 2; q[3] = (s.y0 + s.y1) / 2; q[4] = s.dim; } }

/* ---- squares ---- */
static inline i64 cell(const double *T, double lon, double lat) {
  double f = (lat + 90) * 100; int i = (int)f; if (i < 0) i = 0; if (i > 17999) i = 17999; f -= i; double y = T[2 * i] * (1 - f) + T[2 * i + 2] * f, x = T[2 * i + 1] * (1 - f) + T[2 * i + 3] * f;
  i64 r = (i64)floor((9000000. - y) / 1000), c = (i64)floor((lon * x + 18041000.) / 1000); if (r < 0) r = 0; if (r > 17999) r = 17999; if (c < 0) c = 0; if (c > 36081) c = 36081; return r * 36082 + c; }

/* ---- streets ---- */
typedef struct { u64 h; double x, y; int d; } Node;
static int by_h(const void *a, const void *b) { u64 p = ((const Node *)a)->h, q = ((const Node *)b)->h; return p < q ? -1 : p > q; }
/* Points sorted by key = row * 720000 + column, rows and columns of 1/2000 degree; row[] says where a row starts. best[] is the distance to the nearest street, in quarter metres. */
static i64 lower(const u64 *key, i64 a, i64 b, u64 k) { while (a < b) { i64 m = (a + b) >> 1; if (key[m] < k) a = m + 1; else b = m; } return a; }
static void beside(double ax, double ay, double bx, double by, double far, const u64 *key, const float *off, const i64 *row, uint8_t *best) {
  double c = cos(ay * RAD), ex = far / M / (c < .05 ? .05 : c), ey = far / M; double lx = fmin(ax, bx) - ex, hx = fmax(ax, bx) + ex, ly = fmin(ay, by) - ey, hy = fmax(ay, by) + ey;
  i64 r0 = (i64)floor((ly + 90) * 2000), r1 = (i64)floor((hy + 90) * 2000), c0 = (i64)floor((lx + 180) * 2000), c1 = (i64)floor((hx + 180) * 2000); if (r0 < 0) r0 = 0; if (r1 > 359999) r1 = 359999; if (c0 < 0) c0 = 0; if (c1 > 719999) c1 = 719999;
  double vx = (bx - ax) * c * M, vy = (by - ay) * M, vv = vx * vx + vy * vy;
  for (i64 r = r0; r <= r1; r++) { if (row[r] == row[r + 1]) continue; u64 k1 = (u64)r * 720000 + c1;
    for (i64 i = lower(key, row[r], row[r + 1], (u64)r * 720000 + c0); i < row[r + 1] && key[i] <= k1; i++) {
      double x = ((key[i] % 720000 + off[2 * i]) / 2000. - 180 - ax) * c * M, y = ((r + off[2 * i + 1]) / 2000. - 90 - ay) * M, t = vv > 0 ? (x * vx + y * vy) / vv : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; x -= t * vx; y -= t * vy; double d = sqrt(x * x + y * y); if (d < far) { int q = (int)(d * 4); if (q < best[i]) best[i] = q; } } } }
/* cls: 0 = not a street, else 1..; returns the number of pieces written (cell, class, metres); junctions (three or more street ends meet) go to jx: lon, lat, cell, 1 if a traffic signal stands within `sig` metres */
i64 streets(P b, const i64 *o, const uint8_t *cls, i64 n, const double *T, const uint8_t *town, const u64 *key, const float *off, const uint8_t *kind, const i64 *row, uint8_t *best, double far, int signal, double sig, i64 cap, i64 *pc, uint8_t *pk, double *pm, i64 *nj, double *jx) {
  i64 k = 0, m = 0, all = 0; for (i64 i = 0; i < n; i++) if (cls[i] && o[i + 1] > o[i] && u32(b + o[i] + 1) % 1000 == 2) all += u32(b + o[i] + 5);
  Node *N = malloc((all + 1) * sizeof(Node));
  for (i64 i = 0; i < n; i++) { if (!cls[i] || o[i + 1] <= o[i]) continue; P p = b + o[i]; if (u32(p + 1) % 1000 != 2) continue; uint32_t q = u32(p + 5); p += 9; i64 last = -1;
    for (uint32_t j = 0; j < q; j++) { double x = f64(p + 16 * j), y = f64(p + 16 * j + 8); u64 hx, hy; memcpy(&hx, p + 16 * j, 8); memcpy(&hy, p + 16 * j + 8, 8); hx ^= hy * 0x9E3779B97F4A7C15ull; hx ^= hx >> 29; hx *= 0xBF58476D1CE4E5B9ull; hx ^= hx >> 32;
      N[m++] = (Node){hx, x, y, j && j + 1 < q ? 2 : 1}; if (!j) continue;
      double ax = f64(p + 16 * j - 16), ay = f64(p + 16 * j - 8), c = cos(ay * RAD), dx = (x - ax) * c * M, dy = (y - ay) * M, L = sqrt(dx * dx + dy * dy); int cut = 1 + (int)(L / 200);
      for (int s = 0; s < cut; s++) { double fa = (double)s / cut, fb = (double)(s + 1) / cut, px = ax + (x - ax) * fa, py = ay + (y - ay) * fa, qx = ax + (x - ax) * fb, qy = ay + (y - ay) * fb; i64 e = cell(T, (px + qx) / 2, (py + qy) / 2);
        if (e == last) pm[k - 1] += L / cut; else { if (k >= cap) { free(N); return -1; } pc[k] = e; pk[k] = cls[i]; pm[k++] = L / cut; last = e; }
        if (town[e]) beside(px, py, qx, qy, far, key, off, row, best); } } }
  qsort(N, m, sizeof(Node), by_h); i64 nn = 0;
  for (i64 i = 0; i < m;) { i64 j = i; int d = 0; while (j < m && N[j].h == N[i].h) d += N[j++].d;
    if (d >= 3) { double x = N[i].x, y = N[i].y, c = cos(y * RAD), ex = sig / M / (c < .05 ? .05 : c), ey = sig / M; i64 e = cell(T, x, y); int hit = 0;
      if (town[e]) for (i64 r = (i64)floor((y - ey + 90) * 2000); r <= (i64)floor((y + ey + 90) * 2000) && !hit; r++) { if (r < 0 || r > 359999) continue; u64 k1 = (u64)r * 720000 + (i64)floor((x + ex + 180) * 2000);
        for (i64 t = lower(key, row[r], row[r + 1], (u64)r * 720000 + (i64)floor((x - ex + 180) * 2000)); t < row[r + 1] && key[t] <= k1; t++) if (kind[t] == signal) { double u = ((key[t] % 720000 + off[2 * t]) / 2000. - 180 - x) * c * M, v = ((r + off[2 * t + 1]) / 2000. - 90 - y) * M; if (u * u + v * v < sig * sig) { hit = 1; break; } } }
      double *w = jx + nn * 4; w[0] = x; w[1] = y; w[2] = (double)e; w[3] = hit; nn++; } i = j; }
  free(N); *nj = nn; return k; }

/* ---- OpenStreetMap PBF ---- */
static inline u64 var(P *p) { u64 v = 0; int s = 0; uint8_t c; do { c = *(*p)++; v |= (u64)(c & 127) << s; s += 7; } while (c & 128 && s < 64); return v; }
static inline i64 zig(u64 v) { return (i64)(v >> 1) ^ -(i64)(v & 1); }
typedef struct { char *b; size_t n, c; } Out;
static void put(Out *o, const void *p, size_t n) { if (o->n + n > o->c) { o->c = (o->n + n) * 2; o->b = realloc(o->b, o->c); } memcpy(o->b + o->n, p, n); o->n += n; }
typedef struct { P p; uint32_t n; } Str;
typedef struct { Str key, val; } Want;              /* val.n = 0: any value */
#define FIELD(p) u64 tag = var(&p); int f = tag >> 3, w = tag & 7; u64 L = 0; P q = p; if (w == 0) L = var(&p); else if (w == 2) { L = var(&p); q = p; p += L; } else if (w == 1) p += 8; else if (w == 5) p += 4;
static int wanted(const Want *W, int nw, Str k, Str v) { for (int i = 0; i < nw; i++) if (W[i].key.n == k.n && !memcmp(W[i].key.p, k.p, k.n) && (!W[i].val.n || (W[i].val.n == v.n && !memcmp(W[i].val.p, v.p, v.n)))) return 1; return 0; }
static void clean(Out *o, Str s) { for (uint32_t i = 0; i < s.n; i++) { char c = s.p[i]; if (c < 32 && c >= 0) c = ' '; put(o, &c, 1); } }
static void block(P p, P end, const Want *W, int nw, const i64 *ref, i64 nref, Out *o) {
  Str *S = 0; uint8_t *K = 0; uint32_t ns = 0, cs = 0; i64 gran = 100, la0 = 0, lo0 = 0; P g[4096]; uint32_t gl[4096]; int ng = 0; char t[128];
  for (P a = p; a < end;) { FIELD(a)
    if (f == 1) { P s = q, e = q + L; while (s < e) { P r = s; u64 tt = var(&r); (void)tt; u64 n = var(&r); if (ns == cs) { cs = cs ? cs * 2 : 4096; S = realloc(S, cs * sizeof(Str)); } S[ns++] = (Str){r, (uint32_t)n}; s = r + n; } }
    else if (f == 2 && ng < 4096) { g[ng] = q; gl[ng++] = L; } else if (f == 17) gran = L; else if (f == 19) la0 = L; else if (f == 20) lo0 = L; }
  K = calloc(ns + 1, 1); for (uint32_t i = 0; i < ns; i++) for (int j = 0; j < nw; j++) if (W[j].key.n == S[i].n && !memcmp(W[j].key.p, S[i].p, S[i].n)) { K[i] = 1; break; }
  for (int G = 0; G < ng; G++) for (P a = g[G], e = g[G] + gl[G]; a < e;) { FIELD(a)
    if (f == 2) { P id = 0, la = 0, lo = 0, kv = 0, ide = 0, kve = 0; for (P z = q, y = q + L; z < y;) { FIELD(z) if (f == 1) id = q, ide = q + L; else if (f == 8) la = q; else if (f == 9) lo = q; else if (f == 10) kv = q, kve = q + L; }
      i64 i = 0, x = 0, y = 0, at = -1; while (id < ide) { i += zig(var(&id)); y += zig(var(&la)); x += zig(var(&lo)); if (nref && at < 0) at = 0, at = ({ i64 A = 0, B = nref; while (A < B) { i64 m = (A + B) >> 1; if (ref[m] < i) A = m + 1; else B = m; } A; });
        if (nref) { while (at < nref && ref[at] < i) at++; if (at < nref && ref[at] == i) { int n = sprintf(t, "r\t%lld\t%.6f\t%.6f\n", (long long)i, (la0 + gran * y) * 1e-9, (lo0 + gran * x) * 1e-9); put(o, t, n); } }
        if (kv) { P s = kv; int hit = 0; while (kv < kve) { u64 k = var(&kv); if (!k) break; u64 v = var(&kv); if (!hit && k < ns && K[k] && v < ns && wanted(W, nw, S[k], S[v])) hit = 1; }
          if (hit) { int n = sprintf(t, "n\t%lld\t%.6f\t%.6f\t", (long long)i, (la0 + gran * y) * 1e-9, (lo0 + gran * x) * 1e-9); put(o, t, n); while (s < kv) { u64 k = var(&s); if (!k) break; u64 v = var(&s); clean(o, S[k]); put(o, "=", 1); clean(o, S[v]); put(o, "\x1f", 1); } put(o, "\n", 1); } } } }
    else if (f == 3) { P ks = 0, ke = 0, vs = 0, r = 0; i64 id = 0; for (P z = q, y = q + L; z < y;) { FIELD(z) if (f == 1) id = L; else if (f == 2) ks = q, ke = q + L; else if (f == 3) vs = q; else if (f == 8) r = q; }
      if (!ks || !r) continue; int hit = 0; P k = ks, v = vs; while (k < ke) { u64 a = var(&k), b = var(&v); if (a < ns && K[a] && wanted(W, nw, S[a], S[b])) { hit = 1; break; } }
      if (hit) { int n = sprintf(t, "w\t%lld\t%lld\t\t", (long long)id, (long long)zig(var(&r))); put(o, t, n); k = ks; v = vs; while (k < ke) { u64 a = var(&k), b = var(&v); clean(o, S[a]); put(o, "=", 1); clean(o, S[b]); put(o, "\x1f", 1); } put(o, "\n", 1); } } }
  free(S); free(K); }
/* reads every whole blob that starts in buf[0..own); want: "key=value\0key=\0...\0"; returns text, *n its length, *used where the first blob began, *kinds: bit 1 nodes or ways, *miss 1 if the last blob was cut off */
char *scan(P buf, i64 len, i64 own, const char *want, const i64 *ref, i64 nref, i64 *n, i64 *blobs, i64 *miss) {
  Want W[256]; int nw = 0; while (*want) { const char *e = strchr(want, '='); W[nw].key = (Str){(P)want, (uint32_t)(e - want)}; W[nw++].val = (Str){(P)e + 1, (uint32_t)strlen(e + 1)}; want += strlen(want) + 1; }
  Out o = {malloc(1 << 20), 0, 1 << 20}; i64 a = 0; *blobs = *miss = 0; uint8_t *raw = malloc(40 << 20);
  while (a + 24 < len) { P p = memmem(buf + a, len - a, "\x0a\x07OSMData", 9); if (!p || p - buf - 4 >= own) break; uint32_t h = p[-4] << 24 | p[-3] << 16 | p[-2] << 8 | p[-1]; if (h > 64) { a = p - buf + 9; continue; }
    P s = p, e = p + h; i64 size = 0; while (s < e) { FIELD(s) if (f == 3) size = L; } if (e + size > buf + len) { *miss = 1; break; }
    for (P z = e; z < e + size;) { FIELD(z) if (f == 1) block(q, q + L, W, nw, ref, nref, &o); else if (f == 3) { uLongf m = 40 << 20; if (uncompress(raw, &m, q, L) == Z_OK) block(raw, raw + m, W, nw, ref, nref, &o); else fprintf(stderr, "bad blob\n"); } }
    a = e + size - buf; (*blobs)++; }
  free(raw); *n = o.n; return o.b; }
void release(char *p) { free(p); }
