// Measures street patterns. Same code for real and for grown streets. gcc -O3 -march=native -shared -fPIC -o measure.so measure.c -lm
// Input: records of streets.c for one region (1.40625 degrees = 128 x 128 cells of 8 x 8 sub-cells). built: built-up share of the ground (0..255) of each of the 1024 x 1024 sub-cells, smoothed over 3 x 3.
// Output: NF additive numbers for each of the 128 x 128 cells (see F_ below).
#include <stdint.h>
#include <string.h>
#include <math.h>
#include <stdlib.h>
#define NF 112
#define G 1024
enum { AREA, L_MAIN, L_TERT, L_LOCAL, L_LANE, L_SERV, N1, N3, N4, N5, K, SLEN, SCHORD, STURN, HLEN /*8*/ = 14, C4 = 22, S4, C2, S2, RLOC, LREST, LDEAD, KDEAD, HDIR = 32 /*18 length of small streets*/, KDIR = 50 /*18 links*/, BDIR = 68 /*18 sum of link lengths*/, MDIR = 86 /*18 main roads*/, BUILT = 104, STURN2, NSHARP, LSTRAIGHT, BARE /* well built ground (10 % and more) without a small street within about 230 m */, SOLID /* all such ground */, KALL };
typedef struct { int a, b; float len, turn, ha, hb; uint8_t cat; } Edge; // ha, hb: heading leaving a, heading arriving at b
typedef struct { int32_t x, y; } Pt;
static uint32_t H2(int32_t x, int32_t y) { uint64_t h = (uint64_t)(uint32_t)x * 0x9E3779B97F4A7C15ull ^ (uint64_t)(uint32_t)y * 0xC2B2AE3D27D4EB4Full; h ^= h >> 29; h *= 0xBF58476D1CE4E5B9ull; return h >> 32; }
static int root(int *p, int i) { while (p[i] != i) { p[i] = p[p[i]]; i = p[i]; } return i; }
static double wrap(double a) { while (a > M_PI) a -= 2 * M_PI; while (a < -M_PI) a += 2 * M_PI; return a; }
/* category: 0 main, 1 tertiary, 2 local, 3 lane, 4 service, 5 foot (only where nothing better leads through dense buildings), 9 dropped */
static int cat(int c, int k) { if (c <= 3) return 0; if (c == 4) return 1; if (c <= 7 || c == 16) return 2; if (c == 8) return k == 3 || k == 4 ? 9 : 4; if (c == 9) return 3; if (c == 10) return k == 1 || k == 2 ? 9 : 5; if (c <= 13) return 5; return 9; }
int nf(void) { return NF; }
int64_t measure(const uint8_t *rec, int64_t len, int reg, const uint8_t *built, int cut, int snap, double *out) {
  const double x0 = (reg & 255) * 1406250.0 - 180e6, y1 = 90e6 - (reg >> 8) * 1406250.0, SUB = 1406250.0 / G, M = .111195;
  double *cl = malloc(8 * G); for (int j = 0; j < G; j++) cl[j] = cos((y1 - (j + .5) * SUB) * 1e-6 * M_PI / 180); // per row
  float *drive = calloc(G * G, 4); int64_t nr = 0, np = 0; int maxn = 0;
  for (int64_t o = 0; o < len;) { uint16_t n; memcpy(&n, rec + o + 2, 2); nr++; np += n; if (n > maxn) maxn = n; int c = cat(rec[o], rec[o + 1]);
    if (c < 4) { int32_t p[2]; memcpy(p, rec + o + 4, 8); double x = p[0], y = p[1]; const int16_t *D = (const int16_t *)(rec + o + 12); for (int i = 0; i < n - 1; i++) { int16_t d[2]; memcpy(d, D + 2 * i, 4); double mx = x + d[0] * .5, my = y + d[1] * .5; int a = floor((mx - x0) / SUB), b = floor((y1 - my) / SUB); if (a >= 0 && a < G && b >= 0 && b < G) drive[b * G + a] += hypot(d[0] * cl[b], d[1]) * M; x += d[0]; y += d[1]; } }
    o += 12 + 5 * n - 4; }
  uint32_t cap = 1024; while (cap < np * 2) cap <<= 1; if (cap > 1u << 28) cap = 1u << 28; int *tab = malloc(4ll * cap); memset(tab, 255, 4ll * cap);
  int64_t nn = 0, ncap = 1 << 16; Pt *P = malloc(8 * ncap); int64_t ne = 0, ecap = 1 << 16; Edge *E = malloc(sizeof(Edge) * ecap); float *sc = calloc(G * G, 4), *ss = calloc(G * G, 4), *sl = calloc(G * G, 4);
#define AT(i, j) (out + ((int64_t)((j) >> 3) * 128 + ((i) >> 3)) * NF)
  for (int j = 0; j < G; j++) for (int i = 0; i < G; i++) if (built[j * G + i] >= cut) { double *f = AT(i, j), a = SUB * M; f[AREA] += a * a * cl[j]; f[BUILT] += a * a * cl[j] * built[j * G + i] / 255.; }
  for (int64_t o = 0; o < len;) { uint16_t n; memcpy(&n, rec + o + 2, 2); int c = cat(rec[o], rec[o + 1]); int32_t p[2]; memcpy(p, rec + o + 4, 8); const int16_t *D = (const int16_t *)(rec + o + 12); const uint8_t *Q = rec + o + 12 + 4 * (n - 1); o += 12 + 5 * n - 4; if (c == 9) continue;
    if (c == 5) { int64_t x = p[0], y = p[1]; for (int i = 0; i < (n - 1) / 2; i++) { int16_t d[2]; memcpy(d, D + 2 * i, 4); x += d[0]; y += d[1]; } if (n == 2) { x += D[0] / 2; y += D[1] / 2; } int a = floor((x - x0) / SUB), b = floor((y1 - y) / SUB); if (a < 1 || b < 1 || a > G - 2 || b > G - 2 || built[b * G + a] < 89) continue; double s = 0; for (int v = -1; v < 2; v++) for (int u = -1; u < 2; u++) s += drive[(b + v) * G + a + u]; if (s / (9 * SUB * SUB * M * M * cl[b]) > .009) continue; c = 3; }
    double x = p[0], y = p[1], L = 0, turn = 0, h0 = 0, hp = 0; int last = -1, has = 0;
    for (int i = 0; i < n; i++) {
      if (i) { int16_t d[2]; memcpy(d, D + 2 * (i - 1), 4); if (d[0] || d[1]) { double mx = x + d[0] * .5, my = y + d[1] * .5; int a = floor((mx - x0) / SUB), b = floor((y1 - my) / SUB), bb = b < 0 ? 0 : b >= G ? G - 1 : b; double ex = d[0] * cl[bb] * M, ey = d[1] * M, l = hypot(ex, ey), h = atan2(ey, ex); L += l; if (has) turn += fabs(wrap(h - hp)); else { h0 = h; has = 1; } hp = h;
          if (a >= 0 && a < G && b >= 0 && b < G && built[b * G + a] >= cut) { double *f = AT(a, b); f[L_MAIN + c] += l; int q = (int)floor((h < 0 ? h + M_PI : h) / M_PI * 18 + .5) % 18; if (c == 0) f[MDIR + q] += l; else if (c < 4) { f[HDIR + q] += l; f[C4] += l * cos(4 * h); f[S4] += l * sin(4 * h); f[C2] += l * cos(2 * h); f[S2] += l * sin(2 * h); int z = b * G + a; sc[z] += l * cos(4 * h); ss[z] += l * sin(4 * h); sl[z] += l; } } x += d[0]; y += d[1]; } }
      if (c == 4) continue;
      if (Q[i]) { Pt q = {x, y}; uint32_t k = H2(q.x, q.y) & (cap - 1); while (tab[k] >= 0 && (P[tab[k]].x != q.x || P[tab[k]].y != q.y)) k = (k + 1) & (cap - 1); if (tab[k] < 0) { if (nn == ncap) P = realloc(P, 8 * (ncap *= 2)); P[nn] = q; tab[k] = nn++; } int id = tab[k];
        if (last >= 0 && L > 0) { if (ne == ecap) E = realloc(E, sizeof(Edge) * (ecap *= 2)); E[ne++] = (Edge){last, id, L, turn, h0, hp, c}; } last = id; L = turn = 0; has = 0; } } }
  free(tab); free(drive);
  // junctions closer than `snap` metres count as one
  int *R = malloc(4 * (nn + 1)); for (int64_t i = 0; i < nn; i++) R[i] = i; for (int64_t e = 0; e < ne; e++) if (E[e].len < snap) { int a = root(R, E[e].a), b = root(R, E[e].b); if (a != b) R[a > b ? a : b] = a > b ? b : a; }
  int *deg = calloc(nn + 1, 4); int64_t m = 0; for (int64_t e = 0; e < ne; e++) { Edge q = E[e]; q.a = root(R, q.a); q.b = root(R, q.b); if (q.a == q.b && q.len < snap * 3) continue; E[m++] = q; deg[q.a]++; deg[q.b]++; } ne = m;
  int64_t *st = malloc(8 * (nn + 2)); st[0] = 0; for (int64_t i = 0; i < nn; i++) st[i + 1] = st[i] + deg[i]; int *adj = malloc(4 * (2 * ne + 1)); int64_t *w = malloc(8 * (nn + 1)); memcpy(w, st, 8 * nn); for (int64_t e = 0; e < ne; e++) { adj[w[E[e].a]++] = e; adj[w[E[e].b]++] = e; }
#define SUBCELL(px, py, i, j) int i = floor(((px) - x0) / SUB), j = floor((y1 - (py)) / SUB); if (i < 0 || j < 0 || i >= G || j >= G || built[j * G + i] < cut) continue;
  for (int64_t v = 0; v < nn; v++) if (deg[v] && deg[v] != 2) { SUBCELL(P[v].x, P[v].y, i, j) double *f = AT(i, j); f[deg[v] == 1 ? N1 : deg[v] == 3 ? N3 : deg[v] == 4 ? N4 : N5]++; }
  uint8_t *seen = calloc(ne + 1, 1);
  for (int64_t v = 0; v < nn; v++) if (deg[v] && deg[v] != 2) for (int64_t q = st[v]; q < st[v + 1]; q++) { int e = adj[q]; if (seen[e]) continue; int u = v; double L = 0, T = 0, hp = 0; int first = 1, main = 0; double Lm = 0;
    for (;;) { seen[e] = 1; int fw = E[e].a == u; double ha = fw ? E[e].ha : wrap(E[e].hb + M_PI), hb = fw ? E[e].hb : wrap(E[e].ha + M_PI); if (!first) T += fabs(wrap(ha - hp)); first = 0; hp = hb; L += E[e].len; T += E[e].turn; if (E[e].cat == 0) Lm += E[e].len; u = fw ? E[e].b : E[e].a; if (deg[u] != 2) break; int64_t s = st[u]; if (adj[s] == e) s++; if (s >= st[u + 1] || seen[adj[s]]) break; e = adj[s]; }
    main = Lm > L / 2; SUBCELL((P[v].x + (double)P[u].x) / 2, (P[v].y + (double)P[u].y) / 2, i, j) double *f = AT(i, j), ex = (P[u].x - (double)P[v].x) * cl[j] * M, ey = (P[u].y - (double)P[v].y) * M, c = hypot(ex, ey); f[KALL]++; if (main) continue;
    f[K]++; f[SLEN] += L; f[SCHORD] += c; f[STURN] += T; if (T < .2) f[LSTRAIGHT] += L; if (T > 1.4) f[NSHARP]++; int b = L < 30 ? 0 : L < 50 ? 1 : L < 75 ? 2 : L < 105 ? 3 : L < 150 ? 4 : L < 215 ? 5 : L < 320 ? 6 : 7; f[HLEN + b]++; if (deg[v] == 1 || deg[u] == 1) { f[LDEAD] += L; f[KDEAD]++; }
    if (c > 5) { double h = atan2(ey, ex); if (h < 0) h += M_PI; int d = (int)floor(h / M_PI * 18 + .5) % 18; f[KDIR + d]++; f[BDIR + d] += L; } }
  for (int j = 1; j < G - 1; j++) for (int i = 1; i < G - 1; i++) { int z = j * G + i; if (sl[z] <= 0) continue; double a = 0, b = 0, c = 0; for (int v = -1; v < 2; v++) for (int u = -1; u < 2; u++) { int y = z + v * G + u; a += sc[y]; b += ss[y]; c += sl[y]; } double *f = AT(i, j); f[RLOC] += sl[z] * hypot(a, b) / c; f[LREST] += sl[z]; }
  for (int j = 1; j < G - 1; j++) for (int i = 1; i < G - 1; i++) { int z = j * G + i; if (built[z] < 25) continue; double c = 0, a = SUB * M; for (int v = -1; v < 2; v++) for (int u = -1; u < 2; u++) c += sl[z + v * G + u]; double *f = AT(i, j); a *= a * cl[j]; f[SOLID] += a; if (c <= 0) f[BARE] += a; }
  free(cl); free(P); free(E); free(sc); free(ss); free(sl); free(R); free(deg); free(st); free(adj); free(w); free(seen); return nn; }
