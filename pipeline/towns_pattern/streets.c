// Packs road segments into regional pieces. Region: 1.40625 degrees (256 x 128). gcc -O3 -march=native -shared -fPIC -o streets.so streets.c -lm
// Record: u8 class, u8 kind, u16 n, i32 x0, i32 y0 (1e-6 degrees), (n - 1) x (i16 dx, i16 dy), n x u8 connector
#include <stdint.h>
#include <string.h>
#include <math.h>
#include <stdlib.h>
#define REG 1406250.0
typedef struct { int32_t reg; int32_t len; int64_t off; } Ent;
static int hit(const uint8_t *mask, double x0, double y0, double x1, double y1) { // coarse cells of 360 / 16384 degrees
  const double C = 360e6 / 16384; int a = floor((x0 + 180e6) / C), b = floor((x1 + 180e6) / C), c = floor((90e6 - y1) / C), d = floor((90e6 - y0) / C);
  if (a < 0) a = 0; if (b > 16383) b = 16383; if (c < 0) c = 0; if (d > 8191) d = 8191; if ((int64_t)(b - a) * (d - c) > 4000) return 1;
  for (int j = c; j <= d; j++) for (int i = a; i <= b; i++) if (mask[(int64_t)j * 16384 + i]) return 1; return 0; }
/* returns bytes used, or -1 if the buffer is full; *ne entries */
int64_t pack(int64_t n, const int32_t *wo, const uint8_t *w, const uint8_t *cls, const uint8_t *kind, const int32_t *co, const double *at, const uint8_t *mask, uint8_t *out, int64_t cap, Ent *ent, int64_t ecap, int64_t *ne) {
  int64_t o = 0, e = 0; int32_t *X = malloc(4 * 70000), *Y = malloc(4 * 70000); uint8_t *K = malloc(70000); double *S = malloc(8 * 70000);
  for (int64_t i = 0; i < n; i++) {
    if (cls[i] == 255) continue; const uint8_t *p = w + wo[i]; uint32_t t, m; memcpy(&t, p + 1, 4); if (p[0] != 1 || t != 2) continue; memcpy(&m, p + 5, 4); if (m < 2 || m > 60000) continue; p += 9;
    double lx = 1e18, ly = 1e18, hx = -1e18, hy = -1e18; int k = 0; double cl = 1;
    for (uint32_t j = 0; j < m; j++) { double q[2]; memcpy(q, p + 16 * j, 16); if (!j) cl = cos(q[1] * M_PI / 180); int32_t x = lrint(q[0] * 1e6), y = lrint(q[1] * 1e6); if (x < lx) lx = x; if (x > hx) hx = x; if (y < ly) ly = y; if (y > hy) hy = y; X[j] = x; Y[j] = y; S[j] = j ? S[j - 1] + hypot((x - X[j - 1]) * cl, y - Y[j - 1]) : 0; K[j] = 0; }
    if (!hit(mask, lx, ly, hx, hy)) continue;
    for (int32_t c = co[i]; c < co[i + 1]; c++) { double s = at[c] * S[m - 1]; int a = 0, b = m - 1; while (a < b) { int h = (a + b) / 2; if (S[h] < s) a = h + 1; else b = h; } if (a > 0 && s - S[a - 1] < S[a] - s) a--; K[a] = 1; }
    K[0] |= 2; K[m - 1] |= 2;
    // split long steps
    int extra = 0; for (uint32_t j = 1; j < m; j++) { int d = abs(X[j] - X[j - 1]), f = abs(Y[j] - Y[j - 1]); if (f > d) d = f; extra += d / 32000; } int N = m + extra; if (N > 65000) continue;
    double mg = 4000 / (cl < .1 ? .1 : cl); int ra = floor((lx - mg + 180e6) / REG), rb = floor((hx + mg + 180e6) / REG), rc = floor((90e6 - hy - 4000) / REG), rd = floor((90e6 - ly + 4000) / REG);
    int len = 12 + 5 * N - 4; int64_t first = -1;
    for (int r = rc; r <= rd; r++) for (int q = ra; q <= rb; q++) { if (r < 0 || r > 127) continue; if (o + len > cap || e >= ecap) { free(X); free(Y); free(K); free(S); return -1; }
      ent[e].reg = r * 256 + (q & 255); ent[e].len = len; ent[e++].off = o; if (first >= 0) { memcpy(out + o, out + first, len); o += len; continue; } first = o;
      uint16_t nn = N; out[o] = cls[i]; out[o + 1] = kind[i]; memcpy(out + o + 2, &nn, 2); memcpy(out + o + 4, X, 4); memcpy(out + o + 8, Y, 4); int16_t *D = (int16_t *)(out + o + 12); uint8_t *Q = out + o + 12 + 4 * (N - 1); int z = 0; *Q++ = K[0]; int32_t cx = X[0], cy = Y[0];
      for (uint32_t j = 1; j < m; j++) { int d = abs(X[j] - X[j - 1]), f = abs(Y[j] - Y[j - 1]); if (f > d) d = f; int h = d / 32000 + 1; for (int g = 1; g <= h; g++) { int32_t nx = X[j - 1] + (int64_t)(X[j] - X[j - 1]) * g / h, ny = Y[j - 1] + (int64_t)(Y[j] - Y[j - 1]) * g / h; int16_t v[2] = {nx - cx, ny - cy}; memcpy(D + 2 * z, v, 4); z++; cx = nx; cy = ny; *Q++ = g == h ? K[j] : 0; } }
      o += len; } }
  *ne = e; free(X); free(Y); free(K); free(S); return o; }
/* groups the records by region: idx gets (region, bytes) runs */
int cmp(const void *a, const void *b) { const Ent *x = a, *y = b; return x->reg != y->reg ? x->reg - y->reg : x->off < y->off ? -1 : x->off > y->off; }
int64_t group(const uint8_t *in, Ent *ent, int64_t ne, uint8_t *out, int32_t *reg, int64_t *pos) { qsort(ent, ne, sizeof(Ent), cmp); int64_t o = 0, k = 0; for (int64_t i = 0; i < ne; i++) { if (!i || ent[i].reg != ent[i - 1].reg) { reg[k] = ent[i].reg; pos[k++] = o; } memcpy(out + o, in + ent[i].off, ent[i].len); o += ent[i].len; } pos[k] = o; return k; }
