/* Step 3. g++ -O3 -march=native -pthread -std=c++20 -o cut cut.cpp;  cut $STREETS [first last]: cuts the lines of raw/ at the cell borders -> cut/. A crossing is worked out once, so both sides get the same point. */
#include "cells.hpp"
static void file(const std::string &W, int f) {
  char b[32]; snprintf(b, 32, "/%03d", f); std::string in = W + "/raw" + b, out = W + "/cut" + b; struct stat st; if (!stat((out + ".idx").c_str(), &st)) return; Map P, A, O; if (!P.open(in + ".pts") || !A.open(in + ".at") || !O.open(in + ".off")) { fprintf(stderr, "no raw %d\n", f); exit(1); }
  const i32 *p = (const i32 *)P.p; const u16 *a = (const u16 *)A.p; const i64 *o = (const i64 *)O.p; size_t n = O.n / 8 - 1; std::unordered_map<u32, std::vector<i32>> C; std::vector<i32> *cur = 0; size_t head = 0; u32 cell = ~0u;
  for (size_t l = 0; l < n; l++) { cur = 0; cell = ~0u;
    for (i64 i = o[l]; i + 1 < o[l + 1]; i++) { i64 x0 = p[2 * i] + 1800000000LL, y0 = 900000000LL - p[2 * i + 1], x1 = p[2 * i + 2] + 1800000000LL, y1 = 900000000LL - p[2 * i + 3]; if (x0 == x1 && y0 == y1) continue; int w = a[i];
      struct Q { double t; i64 x, y; } q[4096]; int m = 0; q[m++] = {0, x0, y0}; auto rnd = [](i64 a, i64 b) { if (b < 0) a = -a, b = -b; return (i64)floor((double)a / b + .5); };
      i64 lo = std::min(x0, x1), hi = std::max(x0, x1); for (i64 c = lo / CELL + 1; c * CELL < hi && m < 2000; c++) q[m++] = {(double)(c * CELL - x0) / (x1 - x0), c * CELL, y0 + rnd((y1 - y0) * (c * CELL - x0), x1 - x0)};
      lo = std::min(y0, y1); hi = std::max(y0, y1); for (i64 c = lo / CELL + 1; c * CELL < hi && m < 4000; c++) q[m++] = {(double)(c * CELL - y0) / (y1 - y0), x0 + rnd((x1 - x0) * (c * CELL - y0), y1 - y0), c * CELL};
      std::sort(q + 1, q + m, [](const Q &a, const Q &b) { return a.t < b.t; }); q[m++] = {1, x1, y1};
      for (int k = 0; k + 1 < m; k++) { i64 X0 = q[k].x, Y0 = q[k].y, X1 = q[k + 1].x, Y1 = q[k + 1].y; if (X0 == X1 && Y0 == Y1) continue; i64 cx = (X0 + X1) / 2 / CELL, cy = (Y0 + Y1) / 2 / CELL; if (cx > COLS - 1) cx = COLS - 1; if (cy > ROWS - 1) cy = ROWS - 1; u32 c = cy * COLS + cx;
        /* rounding near a corner may leave a point one unit outside */ auto cl = [](i64 v) { return (i32)(v < 0 ? 0 : v > CELL ? CELL : v); };
        if (c != cell || !cur) { cur = &C[c]; cell = c; head = cur->size(); cur->insert(cur->end(), {1, cl(X0 - cx * CELL), cl(Y0 - cy * CELL), 0}); }
        (*cur)[cur->size() - 1] = w; cur->insert(cur->end(), {cl(X1 - cx * CELL), cl(Y1 - cy * CELL), 0}); (*cur)[head]++; } } }
  std::vector<u32> k; for (auto &q : C) k.push_back(q.first); std::sort(k.begin(), k.end()); FILE *g = fopen((out + ".bin").c_str(), "wb"), *h = fopen((out + ".tmp").c_str(), "wb"); u64 at = 0; for (u32 c : k) { auto &v = C[c]; Rec r = {c, (u32)v.size(), at}; fwrite(&r, sizeof r, 1, h); if (fwrite(v.data(), 4, v.size(), g) != v.size()) { perror("write"); exit(1); } at += v.size(); } if (fclose(g) || fclose(h)) { perror("close"); exit(1); }
  rename((out + ".tmp").c_str(), (out + ".idx").c_str()); P.drop(); A.drop(); O.drop(); printf("%d %zu lines %zu cells %.0f MB\n", f, n, k.size(), at * 4e-6); fflush(stdout); }
int main(int c, char **v) { std::string W = v[1]; mkdir((W + "/cut").c_str(), 0777); int a = c > 2 ? atoi(v[2]) : 0, b = c > 3 ? atoi(v[3]) : 128; parallel(b - a, [&](size_t i, int) { file(W, a + i); }); }
