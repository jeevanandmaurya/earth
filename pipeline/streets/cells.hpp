/* Shared by the programs in this folder: the cell grid, the cut files, the network of one cell. All positions are whole numbers of 1e-7 degrees.
   Cell X from 180 W eastwards, Y from 90 N southwards, 0.46875 degrees each; inside a cell x runs east and y runs SOUTH, both 0..CELL. */
#pragma once
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cmath>
#include <string>
#include <vector>
#include <algorithm>
#include <unordered_map>
#include <map>
#include <thread>
#include <mutex>
#include <atomic>
#include <functional>
#include <sys/mman.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <unistd.h>
typedef int64_t i64; typedef uint64_t u64; typedef int32_t i32; typedef uint32_t u32; typedef uint16_t u16; typedef uint8_t u8;
const i64 CELL = 4687500; const int COLS = 768, ROWS = 384; const double METRE = 6371008.8 * 3.14159265358979323846 / 180 / 1e7; /* metres in 1e-7 degrees of latitude */
enum { CLASSMASK = 15, BRIDGE = 16, TUNNEL = 32, UNPAVED = 64, ALONG = 128, AGAINST = 256, LINK = 512 };
static inline double coslat(int Y) { return cos((90 - (Y + .5) * .46875) * 3.14159265358979323846 / 180); }
struct Map { const u8 *p = 0; size_t n = 0; bool open(const std::string &f) { int h = ::open(f.c_str(), O_RDONLY); if (h < 0) return false; struct stat s; fstat(h, &s); n = s.st_size; p = n ? (const u8 *)mmap(0, n, PROT_READ, MAP_SHARED, h, 0) : (const u8 *)""; ::close(h); return true; } void drop() { if (n) munmap((void *)p, n); p = 0; } };
/* cut/i.idx: for every cell met in source file i: u32 cell (Y * 768 + X), u32 number of i32, u64 first i32 in cut/i.bin. cut/i.bin: pieces, each i32 n, then n times x, y, what (of the piece from this point to the next) */
struct Rec { u32 cell, n; u64 at; };
struct Cut { std::vector<Map> bin; std::vector<std::vector<std::pair<int, Rec>>> by; 
  bool open(const std::string &w, int files) { by.resize(COLS * ROWS); bin.resize(files); for (int i = 0; i < files; i++) { char b[32]; snprintf(b, 32, "/cut/%03d", i); Map x; if (!x.open(w + b + ".idx") || !bin[i].open(w + b + ".bin")) { fprintf(stderr, "no %s\n", b); return false; } const Rec *r = (const Rec *)x.p; for (size_t k = 0; k < x.n / sizeof(Rec); k++) by[r[k].cell].push_back({i, r[k]}); x.drop(); } return true; } };
struct Line { std::vector<i32> x, y; std::vector<u16> w; int a, b; };   /* w[i]: of the piece i..i+1 */
static inline std::vector<Line> pieces(const Cut &c, int cell) { std::vector<Line> L; for (auto &q : c.by[cell]) { const i32 *p = (const i32 *)c.bin[q.first].p + q.second.at, *e = p + q.second.n; while (p < e) { int n = *p++; Line l; l.x.resize(n); l.y.resize(n); l.w.resize(n - 1); for (int i = 0; i < n; i++, p += 3) { l.x[i] = p[0]; l.y[i] = p[1]; if (i < n - 1) l.w[i] = p[2]; } L.push_back(std::move(l)); } } return L; }
static inline bool onedge(i32 x, i32 y) { return x == 0 || y == 0 || x == CELL || y == CELL; }
static inline void parallel(size_t n, const std::function<void(size_t, int)> &f, int T = 0) { if (!T) T = getenv("JOBS") ? atoi(getenv("JOBS")) : std::thread::hardware_concurrency(); std::atomic<size_t> i{0}; std::vector<std::thread> t; for (int k = 0; k < T; k++) t.emplace_back([&, k] { size_t j; while ((j = i++) < n) f(j, k); }); for (auto &x : t) x.join(); }
