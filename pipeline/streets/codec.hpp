/* The street coder. A cell is a list of starting points and then a walk along all streets: at every junction the walk takes the next street that is still open, says which way it goes (straight on, left, right, back),
   whether it ends at a junction already known, and if not, how long it is and how far to the side of the expected direction. Expected direction, length and junction come from what is already drawn, so a regular town costs little.
   The encoder searches for the cheapest chain of steps that never leaves the error limit; the reader (web_reader/streets.js) only follows them. Whole numbers only, one unit is limit / 16.
   Range coder with learned chances, as in pipeline/places.c. Compile with -ffp-contract=off. */
#pragma once
#include "net.hpp"
struct RC { u64 low = 0; u32 range = 0x7FFFFFFF; u8 cache = 0; i64 csz = 1; std::vector<u8> o;
  void shl() { if ((u32)low < 0xFF000000u || (low >> 32)) { u8 c = cache; do { o.push_back((u8)(c + (u8)(low >> 32))); c = 0xFF; } while (--csz); cache = (u8)(low >> 24); } csz++; low = (u32)((u32)low << 8); }
  void put(int p, int y) { u32 m = (range >> 12) * (u32)p; if (y) range = m; else { low += m; range -= m; } while (range < (1u << 23)) { range <<= 8; shl(); } }
  void end() { for (int i = 0; i < 5; i++) shl(); while (o.size() > 1 && o.back() == 0) o.pop_back(); } };   /* the reader takes missing bytes for 0 */
enum { SHAPES = 16, NUM = 28,
  AX = 0, AXM = AX + 28 * 3 * 4, SAME = AXM + 5 * 17 * 4, CLS = SAME + 960, WAY = CLS + 200 * 16, ROUGH = WAY + 54 * 4, RAMP = ROUGH + 36, JOIN = RAMP + 18, SHAPE = JOIN + 120 * 14, OTHER = SHAPE + 2 * 3 * 7 * 17, RANK = OTHER + 4, SLEN = RANK + NUM, NLEN = SLEN + 17 * 3 * 16,
  NOFF = NLEN + 2 * 14 * 3 * 32, SOFF = NOFF + 5 * 14 * NUM, DEG = SOFF + SHAPES * 6 * NUM, SPAN = DEG + 3 * 4 * 5 * 4 * 8, SPOS = SPAN + 64, KD = SPOS + 3 * NUM, KDN = KD + 34 * 64, BDEG = KDN + 2 * NUM, NA = BDEG + 32 };
static const char *WHATS[] = {"starts", "which way", "kind of street", "joins", "length", "sideways", "curve lengths", "curve sideways", "lines at junction", "bridges", "step or end"};
struct Prior { u32 start[NA]; float cost[NA][2]; };
struct Seen { double n[NA][2]; Seen() { memset(n, 0, sizeof n); } void add(const Seen &s) { for (int i = 0; i < NA; i++) for (int k = 0; k < 2; k++) n[i][k] += s.n[i][k]; } };
static int DT[256], WARM = 24, LIMIT = 120;
static void prime(Prior &P, const Seen &s) { for (int i = 0; i < 256; i++) DT[i] = 327680 / (10 * i + 12); for (int i = 0; i < NA; i++) { double a = s.n[i][0] + .4, b = s.n[i][1] + .4, p = b / (a + b), n = a + b - .8; p = std::min(.998, std::max(.002, p)); int k = n > 2000 ? WARM : n > 200 ? WARM / 2 : n > 20 ? 4 : 0; int q = std::max(1, std::min(255, (int)(p * 256 + .5))); (void)q; P.start[i] = (u32)(p * 1023 + .5) << 22 | (u32)k; p = (P.start[i] >> 16) / 65536.; P.cost[i][1] = -log2(p); P.cost[i][0] = -log2(1 - p); } }
/* what a cell would cost with these starting chances, roughly: to choose one of several sets */
static double fee(const Prior &P, const Seen &s) { double b = 0; for (int i = 0; i < NA; i++) { double n = s.n[i][0] + s.n[i][1]; if (!n) continue; double k = (P.start[i] & 65535) + 1.5, p1 = P.cost[i][1], p0 = P.cost[i][0]; double pp = exp2(-p1), q = (s.n[i][1] + k * pp) / (n + k); q = std::min(.9995, std::max(.0005, q)); double own = -s.n[i][1] * log2(q) - s.n[i][0] * log2(1 - q), pre = s.n[i][1] * p1 + s.n[i][0] * p0; b += std::min(pre, own + .5 * log2(1 + n / k)); } return b; }
/* ---- whole-number geometry */
enum { TURN = 4096 };
static i32 CO[TURN], SI[TURN];
static void tables() { double c = 1, s = 0; const double a = 2 * 3.14159265358979323846 / TURN, a2 = a * a, cd = 1 - a2 / 2 + a2 * a2 / 24 - a2 * a2 * a2 / 720, sd = a * (1 - a2 / 6 + a2 * a2 / 120); for (int i = 0; i < TURN; i++) { CO[i] = (i32)floor(c * 65536 + .5); SI[i] = (i32)floor(s * 65536 + .5); double x = c * cd - s * sd; s = s * cd + c * sd; c = x; } }
static inline void go(int x, int y, int h, int L, int &X, int &Y) { h &= TURN - 1; X = x + (int)floor((L * (double)CO[h] + 32768) / 65536); Y = y + (int)floor((L * (double)SI[h] + 32768) / 65536); }
static inline int angle(double x, double y) { double a = fabs(x), b = fabs(y), t = a > b ? b / a : a > 0 || b > 0 ? a / b : 0; int h = (int)floor(t * (512 + (1 - t) * (159.5 + 43.2 * t)) + .5); if (a <= b) h = 1024 - h; if (x < 0) h = 2048 - h; if (y < 0) h = 4096 - h; return h & (TURN - 1); }
static const int LL[SHAPES] = {9, 14, 20, 28, 40, 56, 80, 112, 160, 224, 320, 448, 640, 896, 1280, 1792};
struct Tune { int ql = 22, q0 = 10, qa = 20, qs = 14, root = 12, edge = 10; double lam = 4, lams = 3, shrink = .6; int queue = 0, beam = 4; };
static Tune TU;
static inline int metre(int m) { return TU.q0 + (m - 1) * TU.ql; }   /* length number to units */
static inline int turnstep(int L, int q) { int s = (q * 652 + (L >> 1)) / L; return s < 1 ? 1 : s; }
static inline int lenbucket(int L) { int k = 0; while (k < 13 && L >= (k & 1 ? 45 << (k >> 1) : 32 << (k >> 1))) k++; return k; }     /* half octaves: 32, 45, 64, 90 ... units */
static inline int sidebucket(int n) { return n == 0 ? 0 : n == 1 ? 1 : n == -1 ? 2 : n > 0 ? 3 : 4; }
static inline int kindgroup(int c) { return c < 5 ? 0 : c == 5 ? 1 : 2; }
static inline double wrap(double a) { return a - 4096. * floor(a * (1 / 4096.) + .5); }
struct Slot { int h = 0; int w = -1; };          /* a street already drawn at a junction: its direction and kind, seen from the junction; w = -1: free */
struct Node { int x, y, h; int open; Slot s[4]; int next, near; };
struct CostSink { const Prior *P; float s = 0; void bit(int c, int y) { s += P->cost[c][y]; } void raw(int bits, u32) { s += bits; } void what(int) {} };
struct Coder { RC rc; u32 a[NA]; Seen *seen = 0; double spent[11] = {0}; int w = 0; void what(int k) { w = k; }
  void bit(int c, int y) { u32 v = a[c]; int q = v >> 16, n = v & 65535, p = q >> 4; if (p < 1) p = 1; if (p > 4095) p = 4095; rc.put(p, y); spent[w] -= log2(y ? p / 4096. : 1 - p / 4096.); if (seen) seen->n[c][y]++; q += (((y ? 65535 : 0) - q) * DT[n]) >> 15; if (n < LIMIT) n++; a[c] = (u32)q << 16 | (u32)n; }
  void raw(int bits, u32 v) { for (int b = bits - 1; b >= 0; b--) rc.put(2048, v >> b & 1); spent[w] += bits; } };
template <class S> static void tree(S &s, int c, int bits, int v) { int nd = 1; for (int b = bits - 1; b >= 0; b--) { int y = v >> b & 1; s.bit(c + nd, y); nd = nd * 2 + y; } }
/* a signed number: zero?, sign, how many bits, then the bits (the first of them learned). 28 chances */
template <class S> static void num(S &s, int c, int v, int sg) { s.bit(c, v != 0); if (!v) return; s.bit(c + 1 + sg, v < 0); u32 u = v < 0 ? -v : v; int k = 31 - __builtin_clz(u); for (int i = 0; i < k; i++) s.bit(c + 4 + (i < 11 ? i : 11), 1); s.bit(c + 4 + (k < 11 ? k : 11), 0); if (k) { s.bit(c + 16 + (k < 11 ? k : 11), u >> (k - 1) & 1); s.raw(k - 1, u & ((1u << (k - 1)) - 1)); } }
static const int MB[] = {24, 32, 48, 80, 144, 400, 912, 2960, 11152}, MK[] = {3, 4, 5, 6, 8, 9, 11, 13};
template <class S> static void longnum(S &s, int c, int m) { if (!m) { tree(s, c, 5, 31); return; } if (m < 24) { tree(s, c, 5, m - 1); return; } int i = 0; while (m >= MB[i + 1]) i++; tree(s, c, 5, 23 + i); s.raw(MK[i], m - MB[i]); }
struct Step { int a, kind, j, n, dx = 0, dy = 0; };              /* kind 0 curve point (length class j), 1 new junction (length number j; 0: rare, given by dx, dy in fours), 2 the expected known junction, 3 another known junction (rank j) */
struct Span { int from, len, tunnel; };          /* len 0: all of the line */
/* what the walk knows while it draws; the reader keeps the same */
struct Walk {
  int W, H; std::vector<Node> N; std::vector<int> grid, big; int gw, gh, bw, bh; int len[8]; int side = 6, last = 6, mean = 200 * 16;   /* mean: 16 times the usual length of a line around here */
  int usual() const { return std::min(6, std::max(0, lenbucket(mean >> 4) - 2) >> 1); }
  enum { G = 128, GB = 1024 }; static inline int FAR = 300;
  std::vector<int> bnext;
  void start(int w, int h) { W = w; H = h; gw = W / G + 1; gh = H / G + 1; bw = W / GB + 1; bh = H / GB + 1; grid.assign(gw * gh, -1); big.assign(bw * bh, -1); for (int &l : len) l = 160; }
  static int cl(int v, int m) { return v < 0 ? 0 : v >= m ? m - 1 : v; }
  int add(Node n) { int i = N.size(), &g = grid[cl(n.y / G, gh) * gw + cl(n.x / G, gw)], &b = big[cl(n.y / GB, bh) * bw + cl(n.x / GB, bw)]; n.next = g; g = i; bnext.push_back(b); b = i; N.push_back(n); return i; }
  /* a junction that was closed for a moment (see draw) may have been dropped from the lists */
  void again(int i) { Node &n = N[i]; int &g = grid[cl(n.y / G, gh) * gw + cl(n.x / G, gw)], &b = big[cl(n.y / GB, bh) * bw + cl(n.x / GB, bw)]; int k = g; while (k >= 0 && k != i) k = N[k].next; if (k < 0) n.next = g, g = i; k = b; while (k >= 0 && k != i) k = bnext[k]; if (k < 0) bnext[i] = b, b = i; }
  int predict(int v, int a) const { const Node &n = N[v]; const Slot &o = n.s[(a + 2) & 3]; return (o.w >= 0 ? o.h + 2048 : n.h + a * 1024) & (TURN - 1); }
  int type(int v, int a) const { return a == 0 ? 0 : a == 2 ? 3 : N[v].s[(a + 2) & 3].w >= 0 ? 1 : 2; }
  static int slot(const Node &n, int h) { return ((h - n.h + 512) & (TURN - 1)) >> 10; }
  int expect(int h) const { return len[((h + 128) >> 8) & 7]; }
  /* the open junction that lies best in direction h from x, y; q: how well it fits (context of the join question) */
  int find(int x, int y, int h, int self, int &q) {
    double c = CO[h], s = SI[h], best = 1e300, ba = 0, bl = 0; int bi = -1, bf = 0; 
    for (int turn = 0; turn < 2 && bi < 0; turn++) { if (turn && mean < FAR * 16) break; /* where streets are short, nothing further off is worth a look */ std::vector<int> &g = turn ? big : grid, &nx = bnext; int S = turn ? GB : G, w = turn ? bw : gw, hh = turn ? bh : gh, cx = cl(x / S, w), cy = cl(y / S, hh); /* only the squares that the direction, 45 degrees to each side, can reach */ int l = (h - 512) & (TURN - 1), r = (h + 512) & (TURN - 1), xa = CO[l] < 0 || CO[r] < 0 ? -1 : 0, xb = CO[l] > 0 || CO[r] > 0 ? 1 : 0, ya = SI[l] < 0 || SI[r] < 0 ? -1 : 0, yb = SI[l] > 0 || SI[r] > 0 ? 1 : 0;
      for (int gy = std::max(0, cy + ya); gy <= cy + yb && gy < hh; gy++) for (int gx = std::max(0, cx + xa); gx <= cx + xb && gx < w; gx++) { int *p = &g[gy * w + gx]; while (*p >= 0) { int i = *p; Node &n = N[i]; int *nn = turn ? &nx[i] : &n.next; if (!n.open) { *p = *nn; continue; } p = nn; if (i == self) continue; double dx = n.x - x, dy = n.y - y, al = dx * c + dy * s; if (al <= 0) continue; double la = fabs(dy * c - dx * s); if (la > al) continue; /* is the junction open towards here? */ double rc = CO[n.h], rs = SI[n.h], u = -(dx * rc + dy * rs), v = -(dy * rc - dx * rs); int k = fabs(u) >= fabs(v) ? (u >= 0 ? 0 : 2) : (v >= 0 ? 1 : 3), f = n.s[k].w < 0; double m = al + 2 * la + (f ? 0 : al + la); if (m < best || (m == best && i < bi)) best = m, bi = i, ba = al, bl = la, bf = f; } } }
    if (bi < 0) return -1; double E = expect(h) * 65536., r = bl / ba; int R = ba < E * .5 ? 0 : ba < E * .85 ? 1 : ba < E * 1.18 ? 2 : ba < E * 2 ? 3 : 4, L = r < .03 ? 0 : r < .08 ? 1 : r < .16 ? 2 : r < .3 ? 3 : r < .6 ? 4 : 5; q = ((bf * 5 + R) * 6 + L) * 14 + lenbucket((int)floor(ba / 65536)); return bi; }
  /* how many open junctions are nearer than this one (not counting self and cand) */
  int rank(int x, int y, int self, int cand, int u) const { double d = (double)(N[u].x - x) * (N[u].x - x) + (double)(N[u].y - y) * (N[u].y - y); int r = 0; int R = 1; while ((double)R * G * R * G < d) R *= 2; int cx = cl(x / G, gw), cy = cl(y / G, gh); for (int gy = std::max(0, cy - R); gy <= cy + R && gy < gh; gy++) for (int gx = std::max(0, cx - R); gx <= cx + R && gx < gw; gx++) for (int i = grid[gy * gw + gx]; i >= 0; i = N[i].next) if (N[i].open && i != u && i != self && i != cand) { double e = (double)(N[i].x - x) * (N[i].x - x) + (double)(N[i].y - y) * (N[i].y - y); if (e < d || (e == d && i < u)) r++; } return r; }
};
/* the symbols of one step. ps: how the step before went (5: first of the line), pj its length class; q, cand: from find() */
template <class S> static void axis(S &s, const Walk &w, int v, int ps, int pj, int a) { s.what(1); int c; if (ps == 5) { const Node &n = w.N[v]; int f = (n.s[0].w >= 0) | (n.s[1].w >= 0) << 1 | (n.s[3].w >= 0) << 2, o = std::min(n.open, 2); c = AX + ((n.s[2].w < 0 ? 24 + std::min(3, (f & 1) + (f >> 1 & 1) + (f >> 2)) : f * 3 + o) * 3 + (n.s[2].w < 0 ? 0 : kindgroup(n.s[2].w & 15))) * 4; } else c = AXM + (ps * 17 + pj) * 4; tree(s, c, 2, a); }     /* open: without this street */
template <class S> static void kind(S &s, const Walk &w, int v, int a, int at) { s.what(2); const Node &n = w.N[v]; const Slot &o = n.s[(a + 2) & 3]; int t = w.type(v, a), p = o.w >= 0 ? turned(o.w) : a == 0 ? w.last : w.side, one = (p & (ALONG | AGAINST)) != 0, pc = p & 15; s.bit(SAME + ((((t * 10 + pc) * 2 + one) * 2 + (w.side == p)) * 2 + (n.s[0].w >= 0)) * 3 + std::min(n.open, 2), at == p); if (at == p) return;
  int c = at & 15, pw = p & ALONG ? 1 : p & AGAINST ? 2 : 0, in = (n.s[2].w >= 0 ? n.s[2].w : w.last) & 15, eq = c == pc; tree(s, CLS + (((t != 0) * 10 + pc) * 10 + in) * 16, 4, c); if (c < 5) s.bit(RAMP + c * 2 + !!(p & LINK), !!(at & LINK)); tree(s, WAY + ((c * 3 + pw) * 2 + eq) * 4, 2, at & ALONG ? 1 : at & AGAINST ? 2 : 0); s.bit(ROUGH + (c * 2 + !!(p & UNPAVED)) * 2 + eq, !!(at & UNPAVED)); }
template <class S> static void step(S &s, const Walk &w, int cls, int h, int type, int ps, int pj, int cand, int q, const Step &t) { int mid = ps != 5, has = cand >= 0; if (has) { s.what(3); s.bit(JOIN + mid * 840 + q, t.kind == 2); if (t.kind == 2) return; } int E = lenbucket(w.expect(h)), g = kindgroup(cls); s.what(10); s.bit(SHAPE + ((mid * 3 + g) * 7 + w.usual()) * 17 + (mid ? pj : E), t.kind == 0);
  if (t.kind == 0) { s.what(6); tree(s, SLEN + ((mid ? pj : 16) * 3 + g) * 16, 4, t.j); s.what(7); num(s, SOFF + (t.j * 6 + ps) * NUM, t.n, ps == 1 || ps == 3 ? 1 : ps == 2 || ps == 4 ? 2 : 0); return; }
  s.what(3); s.bit(OTHER + mid * 2 + has, t.kind == 3); if (t.kind == 3) { num(s, RANK, t.j, 0); return; } s.what(4); longnum(s, NLEN + ((mid * 14 + E) * 3 + g) * 32, t.j); if (!t.j) { int k = 1; while (abs(t.dx) >= 4 << 2 * k || abs(t.dy) >= 4 << 2 * k) k++; s.raw(3, k); s.raw(2 * k + 3, t.dx + (4 << 2 * k)); s.raw(2 * k + 3, t.dy + (4 << 2 * k)); return; } s.what(5); num(s, NOFF + ((mid ? 4 : type) * 14 + lenbucket(metre(t.j))) * NUM, t.n, ps == 1 || ps == 3 ? 1 : ps == 2 || ps == 4 ? 2 : 0); }
