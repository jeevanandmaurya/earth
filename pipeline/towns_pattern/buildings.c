// Buildings against streets. Streets of a region go into a grid; every building finds its nearest street and its neighbours.
// Out: NB additive numbers for each cell (128 x 128 a region). gcc -O3 -march=native -shared -fPIC -o buildings.so buildings.c -lm
#include <stdint.h>
#include <string.h>
#include <math.h>
#include <stdlib.h>
#define NB 48
#define REGD 1406250.0
#define M .111195
enum { BN, BAREA, HAREA /*10*/ = 2, HBACK /*8*/ = 12, HGAP /*5*/ = 20, NGAP = 25, ALIGN, NNEAR, FRONT, DEPTH, REGULAR, C4, S4, HDIST /*6: distance to the street, middle*/ = 33, WIDE = 39, SMALLN, SIDEN, HAREA2, FRONT2 };
typedef struct { float x0, y0, x1, y1; } Seg;                                  // metres from the region's north-west corner, y down
typedef struct { int nx, ny; float cw; double kx; int *st; Seg *s; } Grid;
int nb(void) { return NB; }
static int cat(int c, int k) { if (c <= 3) return 0; if (c == 4) return 1; if (c <= 7 || c == 16) return 2; if (c == 8) return k >= 3 && k <= 5 ? 9 : 4; if (c == 9) return 3; if (c == 10) return k == 1 || k == 2 ? 9 : 5; if (c <= 13) return 5; return 9; }
Grid *grid(const uint8_t *rec, int64_t len, int reg, const uint8_t *built) {
  const double X0 = (reg & 255) * REGD - 180e6, Y1 = 90e6 - (reg >> 8) * REGD, kx = cos((Y1 - REGD / 2) * 1e-6 * M_PI / 180) * M; Grid *g = malloc(sizeof *g); g->kx = kx; g->cw = 60; g->nx = REGD * kx / 60 + 1; g->ny = REGD * M / 60 + 1; int64_t nc = (int64_t)g->nx * g->ny; g->st = calloc(nc + 2, 4); g->s = 0;
  for (int pass = 0; pass < 2; pass++) { int64_t tot = 0; if (pass) { for (int64_t i = 0; i <= nc; i++) { int t = g->st[i]; g->st[i] = tot; tot += t; } g->st[nc + 1] = tot; g->s = malloc(sizeof(Seg) * (tot + 1)); for (int64_t i = nc + 1; i > 0; i--) g->st[i] = g->st[i - 1]; /* st[i+1] is the running start of i */ }
    for (int64_t o = 0; o < len;) { uint16_t n; memcpy(&n, rec + o + 2, 2); int c = cat(rec[o], rec[o + 1]); int32_t p[2]; memcpy(p, rec + o + 4, 8); const uint8_t *D = rec + o + 12; o += 12 + 5 * n - 4; if (c == 9) continue; double x = p[0], y = p[1];
      for (int i = 0; i < n - 1; i++) { int16_t d[2]; memcpy(d, D + 4 * i, 4); double u = x + d[0], v = y + d[1], L = hypot(d[0] * kx, d[1] * M); int h = L / 45 + 1;
        if (c == 5) { int a = floor(((x + u) / 2 - X0) / (REGD / 1024)), b = floor((Y1 - (y + v) / 2) / (REGD / 1024)); if (a < 0 || b < 0 || a > 1023 || b > 1023 || built[b * 1024 + a] < 89) { x = u; y = v; continue; } }
        for (int q = 0; q < h; q++) { Seg s = {(x + (u - x) * q / h - X0) * kx, (Y1 - y - (v - y) * q / h) * M, (x + (u - x) * (q + 1) / h - X0) * kx, (Y1 - y - (v - y) * (q + 1) / h) * M}; int a = floor((s.x0 + s.x1) / 120), b = floor((s.y0 + s.y1) / 120); if (a < 0 || b < 0 || a >= g->nx || b >= g->ny) continue; int64_t z = (int64_t)b * g->nx + a; if (!pass) g->st[z]++; else g->s[g->st[z + 1]++] = s; }
        x = u; y = v; } }
    if (pass) g->st[0] = 0; }
  return g; }
void drop(Grid *g) { free(g->st); free(g->s); free(g); }
int64_t grid_bytes(Grid *g) { return 16ll * g->st[(int64_t)g->nx * g->ny] + 4ll * g->nx * g->ny; }
/* first vertex of every building -> region */
void regions(int64_t n, const int32_t *wo, const uint8_t *w, uint8_t *seen) { for (int64_t i = 0; i < n; i++) { const uint8_t *p = w + wo[i]; uint32_t t; memcpy(&t, p + 1, 4); double q[2]; memcpy(q, p + (t == 3 ? 13 : 22), 16); int a = (q[0] + 180) * 1e6 / REGD, b = (90 - q[1]) * 1e6 / REGD; if (a >= 0 && a < 256 && b >= 0 && b < 128) seen[b * 256 + a] = 1; } }
static double seg2(double px, double py, const float *a, const float *b) { double x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l > 0 ? ((px - a[0]) * x + (py - a[1]) * y) / l : 0; if (t < 0) t = 0; if (t > 1) t = 1; x = a[0] + t * x - px; y = a[1] + t * y - py; return x * x + y * y; }
typedef struct { float x, y, r, area; int v, n, cell; } B;
void buildings(int64_t n, const int32_t *wo, const uint8_t *w, Grid **gr, float **out, int every) {
  B *b = malloc(sizeof(B) * n); int64_t nv = 0, cap = n * 8 + 64; float *V = malloc(8 * cap); int *reg = malloc(4 * n);
  for (int64_t i = 0; i < n; i++) { b[i].n = 0; reg[i] = -1; const uint8_t *p = w + wo[i]; uint32_t t, r, m; memcpy(&t, p + 1, 4); p += 5; if (t == 6) p += 9; else if (t != 3) continue; memcpy(&r, p, 4); memcpy(&m, p + 4, 4); p += 8; if (!r || m < 4) continue; m--; if (m > 400) m = 400; double q[2]; memcpy(q, p, 16);
    int a = (q[0] + 180) * 1e6 / REGD, c = (90 - q[1]) * 1e6 / REGD; if (a < 0 || a > 255 || c < 0 || c > 127 || !out[c * 256 + a]) continue; reg[i] = c * 256 + a; double kx = cos((90 - (c + .5) * REGD * 1e-6) * M_PI / 180) * M * 1e6, X0 = a * REGD * 1e-6 - 180, Y1 = 90 - c * REGD * 1e-6;
    if (nv + m > cap) V = realloc(V, 8 * (cap = cap * 2 + m)); float *v = V + 2 * nv; double ar = 0, cx = 0, cy = 0, ox = (q[0] - X0) * kx, oy = (Y1 - q[1]) * M * 1e6; for (uint32_t j = 0; j < m; j++) { memcpy(q, p + 16 * j, 16); v[2 * j] = (q[0] - X0) * kx; v[2 * j + 1] = (Y1 - q[1]) * M * 1e6; }
    for (uint32_t j = 0; j < m; j++) { uint32_t k = j + 1 < m ? j + 1 : 0; double x = v[2 * j] - ox, y = v[2 * j + 1] - oy, x2 = v[2 * k] - ox, y2 = v[2 * k + 1] - oy, z = x * y2 - x2 * y; ar += z; cx += (x + x2) * z; cy += (y + y2) * z; } if (fabs(ar) < 16) { reg[i] = -1; continue; } b[i].x = ox + cx / (3 * ar); b[i].y = oy + cy / (3 * ar); b[i].area = fabs(ar) / 2; b[i].v = nv; b[i].n = m; nv += m; double R = 0; for (uint32_t j = 0; j < m; j++) { double d = hypot(v[2 * j] - b[i].x, v[2 * j + 1] - b[i].y); if (d > R) R = d; } b[i].r = R; }
  // neighbours: hash of 40 m squares
  uint32_t hs = 1024; while (hs < n * 2) hs <<= 1; int *head = malloc(4 * hs), *next = malloc(4 * n); memset(head, 255, 4 * hs);
#define HK(r, a, c) (((uint32_t)(r) * 2654435761u ^ (uint32_t)(a) * 0x9E3779B1u ^ (uint32_t)(c) * 0x85EBCA77u) >> 7 & (hs - 1))
  for (int64_t i = 0; i < n; i++) if (reg[i] >= 0) { uint32_t h = HK(reg[i], (int)floor(b[i].x / 40), (int)floor(b[i].y / 40)); next[i] = head[h]; head[h] = i; }
  for (int64_t i = 0; i < n; i++) { if (reg[i] < 0) continue; const float *v = V + 2 * b[i].v; int m = b[i].n; double kx = REGD * cos((90 - ((reg[i] >> 8) + .5) * REGD * 1e-6) * M_PI / 180) * M; int cx = b[i].x / kx * 128, cy = b[i].y / (REGD * M) * 128; if (cx < 0 || cy < 0 || cx > 127 || cy > 127) continue; float *f = out[reg[i]] + (cy * 128 + cx) * NB; double A = b[i].area;
    f[BN]++; f[BAREA] += A; int k = A < 20 ? 0 : A < 35 ? 1 : A < 55 ? 2 : A < 80 ? 3 : A < 115 ? 4 : A < 165 ? 5 : A < 250 ? 6 : A < 450 ? 7 : A < 1100 ? 8 : 9; f[HAREA + k]++;
    double c4 = 0, s4 = 0, per = 0; for (int j = 0; j < m; j++) { int q = j + 1 < m ? j + 1 : 0; double x = v[2 * q] - v[2 * j], y = v[2 * q + 1] - v[2 * j + 1], l2 = x * x + y * y; if (l2 < 1e-6) continue; double l = sqrt(l2), a = x * x - y * y, d = 2 * x * y; c4 += (a * a - d * d) / (l2 * l); s4 += 2 * a * d / (l2 * l); per += l; }
    if (per > 0) { f[REGULAR] += hypot(c4, s4) / per; double z = hypot(c4, s4) + 1e-9; f[C4] += c4 / z; f[S4] -= s4 / z; }   // y is down here: turn back to y up
    if (A < 25) { f[SMALLN]++; }
    Grid *g = gr[reg[i]]; double best = 1e9, dx = 1, dy = 0; if (g) { int a = b[i].x / 60, c = b[i].y / 60; for (int R = 0; R <= 2; R++) { if (R == 2 && best < 60 * 60) break; for (int y = c - R; y <= c + R; y++) for (int x = a - R; x <= a + R; x += (y == c - R || y == c + R) ? 1 : (R ? 2 * R : 1)) { if (x < 0 || y < 0 || x >= g->nx || y >= g->ny) continue; int64_t z = (int64_t)y * g->nx + x; for (int e = g->st[z]; e < g->st[z + 1]; e++) { const Seg *s = g->s + e; double d = seg2(b[i].x, b[i].y, &s->x0, &s->x1); if (d < best) { best = d; dx = s->x1 - s->x0; dy = s->y1 - s->y0; } } } } }
    if (best < 100 * 100) { best = sqrt(best); double l = hypot(dx, dy); if (l > 0) { dx /= l; dy /= l; } double u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9; for (int j = 0; j < m; j++) { double x = v[2 * j] - b[i].x, y = v[2 * j + 1] - b[i].y, u = x * dx + y * dy, t = -x * dy + y * dx; if (u < u0) u0 = u; if (u > u1) u1 = u; if (t < w0) w0 = t; if (t > w1) w1 = t; } double back = best - (w1 - w0) / 2; if (back < 0) back = 0;
      f[NNEAR]++; f[HBACK + (back < 1.5 ? 0 : back < 3 ? 1 : back < 5 ? 2 : back < 8 ? 3 : back < 12 ? 4 : back < 20 ? 5 : back < 40 ? 6 : 7)]++; f[HDIST + (best < 8 ? 0 : best < 13 ? 1 : best < 20 ? 2 : best < 30 ? 3 : best < 50 ? 4 : 5)]++; f[FRONT] += u1 - u0; f[DEPTH] += w1 - w0; if (per > 0) { double a = dx * dx - dy * dy, d = 2 * dx * dy, z = hypot(c4, s4) + 1e-9; f[ALIGN] += ((a * a - d * d) * c4 + 2 * a * d * s4) / z; } }
    if (i % every == 0) { double gap = 1e9; int a = floor(b[i].x / 40), c = floor(b[i].y / 40); for (int y = c - 1; y <= c + 1; y++) for (int x = a - 1; x <= a + 1; x++) for (int j = head[HK(reg[i], x, y)]; j >= 0; j = next[j]) { if (j == i || reg[j] != reg[i]) continue; double d = hypot(b[j].x - b[i].x, b[j].y - b[i].y) - b[i].r - b[j].r; if (d > 10 || (d > 0 && d * d > gap)) continue; const float *q = V + 2 * b[j].v; int mj = b[j].n; for (int s = 0; s < m; s++) for (int t = 0; t < mj; t++) { double e = seg2(v[2 * s], v[2 * s + 1], q + 2 * t, q + 2 * (t + 1 < mj ? t + 1 : 0)), h = seg2(q[2 * t], q[2 * t + 1], v + 2 * s, v + 2 * (s + 1 < m ? s + 1 : 0)); if (e < gap) gap = e; if (h < gap) gap = h; } } gap = sqrt(gap); f[NGAP]++; f[HGAP + (gap < .6 ? 0 : gap < 2 ? 1 : gap < 5 ? 2 : gap < 10 ? 3 : 4)]++; } }
  free(b); free(V); free(reg); free(head); free(next); }
