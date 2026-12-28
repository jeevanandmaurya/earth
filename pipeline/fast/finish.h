// landform.js finish(), dune() and coast() for lanes, and the loop over the grid of a piece.
// Streamed 30 m heights (real > 0) stay in JavaScript: the bundled map is what most pieces are made of.
struct Form { double col, seed,
  cirques, ci_sp, ci_rad, ci_share, ci_depth,
  bumps, bu_sp, bu_rad, bu_share, bu_clump, bu_rough, bu_wall, bu_talus, bu_top, bu_h, bu_t[3],
  pits, pi_sp, pi_rad, pi_share, pi_depth,
  lava, la_share, la_lobe, la_hum,
  cones, co_sp, co_wid, co_share, co_t[3],
  drumlin, dr_sp, dr_len, dr_wid, dr_h, dr_share,
  ridges, ri_sp, ri_h, ri_stretch, ri_along, ri_stoss, ri_lee, ri_mottle, ri_minor, ri_s, ri_c,
  barchan, ba_sp, ba_h, ba_share, ba_rev, ba_s, ba_c,
  stars, st_sp, st_h, st_share,
  polygons, po_size, po_trough, po_tint,
  paint, pa_c[3],
  strata, sr_s0, sr_s1, sr_Z, sr_y, sr_c, sr_col,
  terraces, te_step, te_s0, te_s1,
  lakes, lk_fill, lk_max; };
struct Ice { double tongue, rough, alb[3], cr_sp, cr_depth, cr_s0, cr_s1, mo_sp, mo_h, mo_share, mo_alb[3], damping, sastrugi; };
struct Job { double n, P, base, level, fine, damp, own, O, S, size, ns, step, cols, nc, forms, nf, out; Ice ice; };
#define PTR(T, d) ((T *)(int)(d))
enum { o_h, o_relief, o_sand, o_paint, o_r, o_g, o_b, o_tr, o_tg, o_tb, o_lake, OUTS };
static Job J; EX(job) Job *job() { return &J; } EX(formsize) int formsize() { return sizeof(Form) / 8; }

/** what one group of points knows about itself */
template <class V> struct At { P3<V> p, n; V n0, n1, n2, base, level; typename Of<V>::M has, fine; double cell; IN V val(double d) const { return value<V>(p.x / d, p.y / d, p.z / d); } IN V big(double L) const { return sel(fine, smooth1(4 * 460., 2 * 460., L), V::of(1)); } IN V big(V L) const { return sel(fine, smooth(4 * 460., 2 * 460., L), 1.0); } };
template <class V> I void windy(const At<V> &a, const Spot<V> &q, double s, double k, V &x, V &y) { V c = hyp(a.n0, a.n1); c = sel(c > 0.0, c, 1.0); V E = (-a.n1 * q.x + a.n0 * q.y) / c, Nn = q.z * c - (a.n0 * q.x + a.n1 * q.y) * a.n2 / c; x = E * s + Nn * k; y = E * k - Nn * s; }
template <class V> static __attribute__((noinline)) V dune(const Form &t, const At<V> &a) {
  V c = hyp(a.n0, a.n1); c = sel(c > 0.0, c, 1.0); const double s = t.ri_s, k = t.ri_c, L = t.ri_sp; V x = -a.n1 / c * s - a.n0 * a.n2 / c * k, y = a.n0 / c * s - a.n1 * a.n2 / c * k, z = c * k, big = a.val(L * 3.1), wob = a.val(L * .9) * L * (t.ri_along ? .10 : .30);
  Str<V> q; stripes<V>(q, a.p.x + widen(x * wob), a.p.y + widen(y * wob), a.p.z + widen(z * wob), x, y, z, L, L * t.ri_stretch, (int)t.seed); V d = each(js_atan2, q.s, q.c) / 6.28318 * L;
  V H = t.ri_h * (.72 + .8 * big) * smooth(.02, .45, q.m) * smooth(-.5 + t.ri_mottle, -.2 + t.ri_mottle, a.val(L * 14) + .1); auto on = !(H <= 0.0); if (!any(on)) return V::of(0);
  V u = H - abs(d) * sel(d > 0.0, V::of(t.ri_lee), t.ri_stoss); u = sel(u > 0.0, u, 0.0); V f = u / H, h = H * f * lerp(f * (2.0 - f), 1.0, V::of(.55)); const double l2 = L / 7.3;
  if (t.ri_minor && a.cell < l2 / 4) { if (t.ri_along) stripes<V>(q, a.p.x, a.p.y, a.p.z, z * a.n1 - y * a.n2, x * a.n2 - z * a.n0, y * a.n0 - x * a.n1, l2, l2 * 1.6, (int)t.seed + 9); else stripes<V>(q, a.p.x, a.p.y, a.p.z, x, y, z, l2, l2 * 1.6, (int)t.seed + 9); V r = .5 + .5 * q.c; h = h + t.ri_minor * H * r * r * q.m * (.3 + .7 * f) * smooth(1.0, .8, f); }
  return sel(on, h, 0.0);
}
template <class V> struct Out { V h, sand, paint, r, g, b, tr, tg, tb, lake; };
#define TINT(c, m) { o.tr = sel(in, o.tr * lerp(1.0, c[0], m), o.tr); o.tg = sel(in, o.tg * lerp(1.0, c[1], m), o.tg); o.tb = sel(in, o.tb * lerp(1.0, c[2], m), o.tb); }
template <class V, class Row> static __attribute__((noinline)) void finish(Out<V> &o, const State<V> &S, const At<V> &a, const Row &row, const Num<V> &N, V own) {
  typedef typename Of<V>::M M; const double cell = a.cell; const V base = a.base, sl0 = sqrt(S.sx * S.sx + S.sy * S.sy + S.sz * S.sz), k0 = smooth(.15, .5, sl0), gx = row(p_gx), gy = row(p_gy), gz = row(p_gz); V h = base + S.h; Spot<V> q;
  o.paint = o.r = o.g = o.b = V::of(0); o.sand = row(p_sand); o.lake = V::of(__builtin_nan("")); o.tr = lerp(1.0, row(p_tr), k0); o.tg = lerp(1.0, row(p_tg), k0); o.tb = lerp(1.0, row(p_tb), k0);
  const V rel0 = sel(a.has, base - a.level, 1e4), flat = row(p_flat); const M wet = rel0 < -1.0; own = own * smooth(-1.0, 7.0, rel0); h = sel(flat > 0.0, lerp(h, base, smooth(.2, .8, flat)), h); const M act = !wet & (own > 0.0);
  const Form *F = PTR(const Form, J.forms); if (any(act)) for (int i = 0; i < (int)J.nf; i++) {
    const Form &f = F[i]; const V w = row((int)f.col) * own; const M on = act & !(w < .02); if (!any(on)) continue; const int seed = (int)f.seed;
    if (f.cirques && cell < f.ci_sp / 5) { feature(q, a.p, a.n0, a.n1, a.n2, f.ci_sp, seed, f.ci_rad, V::of(f.ci_share)); M in = on & (q.d < 1.0); if (any(in)) { V d = q.d, up = sel(sl0 > .01, (q.x * S.sx + q.y * S.sy + q.z * S.sz) / (sl0 * q.r * max(d, .15)), 0.0); h = sel(in, h - w * a.big(f.ci_sp) * f.ci_depth * smooth(.12, .4, sl0) * lerp(smooth(1.0, 0.0, d), smooth(1.0, .62, d), clamp01(up * .7 + .4)), h); } }
    if (f.bumps && cell < f.bu_sp * f.bu_rad) { V cl = f.bu_clump ? smooth(-.22, .10, a.val(f.bu_clump)) : V::of(1); M in = on & (cl > 0.0); if (any(in)) { feature(q, a.p, a.n0, a.n1, a.n2, f.bu_sp, seed, f.bu_rad, V::of(f.bu_share)); V d = q.d; in = in & (d < 1.2); if (any(in)) { const double sp = f.bu_sp;
      if (f.bu_rough) d = d + (value<V>(a.p.x * 3 / sp, a.p.y * 3 / sp, a.p.z * 3 / sp) * .32 + value<V>(a.p.x * 10 / sp, a.p.y * 10 / sp, a.p.z * 10 / sp) * .10) * f.bu_rough; in = in & (d < 1.0);
      if (any(in)) { V e = 1.0 - d, wall = min(1.0, e / f.bu_wall), y = (f.bu_talus ? wall * f.bu_talus + (1 - f.bu_talus) * smooth(.62, .85, wall) : wall * wall * (3.0 - 2.0 * wall)) * (1 - f.bu_top) + f.bu_top * e * (1.35 - .35 * e), H = f.bu_h * (.45 + .55 * R1<V>(q.id, 3)) * a.big(2.0 * q.r); h = sel(in, h + w * sqrt(cl) * H * y, h); V m = w * smooth(0.0, .12, e); TINT(f.bu_t, m) } } } }
    if (f.pits && cell < f.pi_sp / 6) { M in = on & (sl0 < .35); if (any(in)) { feature(q, a.p, a.n0, a.n1, a.n2, f.pi_sp, seed + 1, f.pi_rad, V::of(f.pi_share)); V d = q.d; in = in & (d < 1.0); if (any(in)) h = sel(in, h - w * f.pi_depth * (.4 + .6 * R1<V>(q.id, 4)) * (1.0 - d * d) * (1.0 - d * d) * smooth(.35, .15, sl0), h); } }
    if (f.lava && cell < 60) { V m = w * smooth(-.25, .05, a.val(7000) + f.la_share - .5); M in = on & (m > .01); if (any(in)) { V v = a.val(1400) * 5.0 + a.val(240) * .55, l = floor(v), e = v - l; h = sel(in, h + m * f.la_lobe * (l * .25 + smooth(0.0, .05, e)), h); if (cell < 12) { V z = .6 - 1.7 * abs(a.val(31)); if (cell < 3) z = z + .5 * a.val(7); h = sel(in, h + m * f.la_hum * z, h); } V k = 1.0 - .62 * m; o.tr = sel(in, o.tr * k, o.tr); o.tg = sel(in, o.tg * k, o.tg); o.tb = sel(in, o.tb * (k * 1.02), o.tb); } }
    if (f.cones && cell < f.co_wid / 4) { feature(q, a.p, a.n0, a.n1, a.n2, f.co_sp, seed + 2, f.co_wid / f.co_sp * .5, V::of(f.co_share)); V d = q.d; M in = on & (d < 1.0); if (any(in)) { const double rc = .42; V H = .36 * q.r, z = d / rc; h = sel(in, h + w * a.big(2.0 * q.r) * sel(d > rc, H * (1.0 - d) / (1 - rc), H * (.62 + .38 * (z * z))), h); V m = w * smooth(1.0, .85, d); TINT(f.co_t, m) } }
    if (f.drumlin && cell < f.dr_wid / 4) { feature(q, a.p, a.n0, a.n1, a.n2, f.dr_sp, seed + 3, .54, V::of(f.dr_share), 0); M in = on & (q.d < 1.0); if (any(in)) { V az = 3.4 + value<V>(a.n.x * 14, a.n.y * 14, a.n.z * 14) * 2.6, c = hyp(a.n0, a.n1); c = sel(c > 0.0, c, 1.0); V E = (-a.n1 * q.x + a.n0 * q.y) / c, Nn = q.z * c - (a.n0 * q.x + a.n1 * q.y) * a.n2 / c;
      V sa = each([](double x, double) { return js_sin(x); }, az, az), ca = each([](double x, double) { return js_cos(x); }, az, az), u = (E * sa + Nn * ca) / f.dr_len * 2.0, b = (E * ca - Nn * sa) / f.dr_wid * 2.0, k = 1.0 - sel(u > 0.0, u * u, u * u * 1.3) - b * b * (1.0 + .4 * u); in = in & (k > 0.0); h = sel(in, h + w * f.dr_h * (.5 + .5 * R1<V>(q.id, 5)) * k * k, h); } }
    if (f.ridges && cell < f.ri_sp / 5) h = sel(on, h + w * dune(f, a), h);
    if (f.barchan && cell < f.ba_sp / 8) { feature(q, a.p, a.n0, a.n1, a.n2, f.ba_sp, seed + 4, .55, f.ba_share * smooth(-.4, .15, a.val(9000) + .1)); M in = on & (q.d < 1.0); if (any(in)) { V u, b; windy(a, q, f.ba_s, f.ba_c, u, b); V s = q.r * .62, x = u / s, y = b / s, H = f.ba_h * q.r / (.55 * f.ba_sp) * max(0.0, 1.0 - y * y * 1.25), xc = f.ba_rev ? .55 - 1.25 * y * y : .02 + .85 * y * y, t = (xc - x) / 1.05, z = sel(x < xc, H * (1.0 - t * t), H - (x - xc) * s * .62); in = in & (z > 0.0); h = sel(in, h + w * z, h); } }
    if (f.stars && cell < f.st_sp / 8) { feature(q, a.p, a.n0, a.n1, a.n2, f.st_sp, seed + 5, .55, V::of(f.st_share), .4); V d = q.d; M in = on & (d < 1.0); if (any(in)) { V u, b; windy(a, q, 0, 1, u, b); V arms = 3.0 + floor(R1<V>(q.id, 6) * 3.0), th = each(js_atan2, b, u) / 6.28318 * arms + R1<V>(q.id, 7) + .22 * d + .12 * a.val(300), rr = 1.0 - 2.0 * abs(th - floor(th + .5)), e = 1.0 - d; h = sel(in, h + w * f.st_h * (.5 + .5 * R1<V>(q.id, 8)) * max(0.0, min(e * (1.0 + .4 * e) * (.12 + .88 * each(js_pow, rr, 1.0 + 1.4 * d)), 1.0)), h); }
      if (cell < 25) h = sel(on, h + w * .06 * f.st_h * (1.0 - 2.0 * abs(a.val(170))), h); }
    if (f.polygons && cell < f.po_size / 3.5) { feature(q, a.p, a.n0, a.n1, a.n2, f.po_size, seed + 6, 1, V::of(1), 0); V e = (q.d2 - q.d) * f.po_size, m = w * smooth(2.2, .3, e) * smooth(.06, .02, sl0 * .3); h = sel(on, h - m * f.po_trough, h); V k = lerp(1.0, f.po_tint, m); o.tr = sel(on, o.tr * k, o.tr); o.tg = sel(on, o.tg * k, o.tg); o.tb = sel(on, o.tb * k, o.tb); }
    if (f.paint) { V m = w * smooth(.4, .7, w), k = V::of(1); o.paint = sel(on, max(o.paint, m), o.paint); if (cell < 1500) k = .92 + .3 * a.val(900); o.r = sel(on, f.pa_c[0] * k, o.r); o.g = sel(on, f.pa_c[1] * k, o.g); o.b = sel(on, f.pa_c[2] * k, o.b); }
    if (f.strata && cell < 300) { V m = w * smooth(f.sr_s0, f.sr_s1, sl0) * (.8 + .5 * a.val(2300)); M in = on & (m > .01); if (any(in)) { V sh = a.val(38000) * f.sr_Z * .45 + a.val(1100) * 9.0 + a.val(190) * 3.0, v = (h + sh) / f.sr_Z, l = floor(v), t = (v - l) * 512.0; double tt[4], B[4][4]; put(tt, t); const float *Y = PTR(const float, f.sr_y); const unsigned char *C = PTR(const unsigned char, f.sr_c); const double *col = PTR(const double, f.sr_col);
      for (int z = 0; z < V::N; z++) { int k = (int)tt[z]; k = k < 0 ? 0 : k > 512 ? 512 : k; const double *b = col + C[k] * 3; B[0][z] = Y[k] + ((double)Y[k + 1] - Y[k]) * (tt[z] - k); B[1][z] = b[0]; B[2][z] = b[1]; B[3][z] = b[2]; }
      V y = l * f.sr_Z + dbl<V>(B[0]); h = sel(in, h + (y - sh - h) * min(1.0, m), h); V c = min(1.0, m * 1.2) * smooth1(400, 60, cell); o.tr = sel(in, o.tr * lerp(1.0, dbl<V>(B[1]), c), o.tr); o.tg = sel(in, o.tg * lerp(1.0, dbl<V>(B[2]), c), o.tg); o.tb = sel(in, o.tb * lerp(1.0, dbl<V>(B[3]), c), o.tb); } }
    if (f.terraces && cell < f.te_step * .8) { V m = w * smooth(f.te_s0, f.te_s0 + .06, sl0) * smooth(f.te_s1, f.te_s1 - .15, sl0) * smooth(-.05, .1, a.val(700)); M in = on & (m > .01); if (any(in)) { V v = h / f.te_step, l = floor(v), e = v - l; h = sel(in, h + (l + smooth(.55, 1.0, e) - v) * f.te_step * m * .85, h); } }
    if (f.lakes && cell < 900) { M in = on & (w > .4) & (rel0 > 3.0); if (any(in)) { V k = smooth(.4, .6, w), sg = (N.amp * N.relief + N.floor) * .62, g0 = hyp(gx, gy, gz), thr = -sg * (1.55 - 2.6 * f.lk_fill) - sg * 6.0 * smooth(f.lk_max * .5, f.lk_max, g0) - sg * 4.0 * (1.0 - k); in = in & (h - base < thr + 3.0); o.lake = sel(in, base + thr, o.lake); } }
  }
  const Ice &G = J.ice; V ice = row(p_ice); M icy = !wet & (ice > -.6); if (any(icy)) {
    ice = smooth(-.04, .10, ice - G.tongue * .5 * S.val * sel(ice < .8, V::of(1), 0.0) * smooth(80.0, 320.0, N.relief) - .10 * sel(sl0 > .7, V::of(1), 0.0)) * smooth(1.0, .62, sl0); const V flat2 = smooth(260.0, 60.0, N.relief);
    if (any(a.fine)) ice = sel(a.fine & (ice > 0.0), ice * lerp(smooth(.58, .30, hyp(gx, gy, gz)), 1.0, flat2), ice); icy = icy & (ice > .01);
    if (any(icy)) {
      V y = base + S.big * .8 + (S.h - S.big) * G.rough; y = sel(flat2 > .5, base + S.h * G.damping, y); h = sel(icy, lerp(h, y, ice), h); V dirt = V::of(0), c = V::of(1), g = sqrt(gx * gx + gy * gy + gz * gz); const M run = icy & (g > .01) & (flat2 < .6), still = icy & !run;
      if (any(run)) { V il = 1.0 / g, ax = gx * il, ay = gy * il, az = gz * il, cx = a.n1 * az - a.n2 * ay, cy = a.n2 * ax - a.n0 * az, cz = a.n0 * ay - a.n1 * ax; Str<V> t;
        if (cell < 160) { stripes<V>(t, a.p.x, a.p.y, a.p.z, cx, cy, cz, G.mo_sp, G.mo_sp * 5, 901); V v = smooth(1 - G.mo_share * .7, 1.0, t.c) * smooth(.1, .5, t.m) * smooth(.16, .06, g * .5) * smooth(-.3, .2, a.val(5000) + .1); h = sel(run, h + ice * G.mo_h * v, h); dirt = sel(run, v, dirt); }
        if (cell < G.cr_sp / 4) { V b = a.val(420) * .12; stripes<V>(t, a.p.x, a.p.y, a.p.z, ax, ay, az, G.cr_sp, G.cr_sp * 2.6, 902); V op = smooth(G.cr_s0, G.cr_s1, g + b) * smooth(-.02, .16, b * 3.0 + a.val(1900)), v = smooth(.80 - .25 * op, 1.0, t.c) * op * t.m; h = sel(run, h - ice * G.cr_depth * v, h); c = sel(run, 1.0 - .35 * v, c); } }
      if (cell < 40 && any(still)) h = sel(still, h + value<V>(a.p.x / 60, a.p.y / 14, a.p.z / 30) * G.sastrugi * ice, h);
      const M white = icy & (ice > .3) & (flat2 < .8); if (any(white)) { V k = dirt * .85; o.paint = sel(white, smooth(.3, .7, ice), o.paint); o.r = sel(white, lerp(G.alb[0], G.mo_alb[0], k) * c, o.r); o.g = sel(white, lerp(G.alb[1], G.mo_alb[1], k) * c, o.g); o.b = sel(white, lerp(G.alb[2], G.mo_alb[2], k) * c, o.b); } } }
  M sea = a.has & (rel0 < 60.0) & (rel0 > -60.0) & (own > 0.0); if (any(sea)) { const V near = smooth(26.0, 6.0, abs(base - a.level)); sea = sea & !(near <= 0.0); if (any(sea)) { // coast()
    V f = a.val(3100) * 1.6; if (cell < 400) f = f + a.val(900) * .8; if (cell < 120) f = f + a.val(260) * .32; if (cell < 30) f = f + a.val(70) * .11;
    V x0 = h - a.level, g0 = hyp(gx, gy, gz), x = x0 + f * 2.4 * row(p_wiggle) * near * sel(a.fine, V::of(.3), 1.0), bm = row(p_beach), cap = smooth(6.0, 45.0, N.relief); const M dry = sea & (x > 0.0);
    if (any(dry)) { V cl = min(8.0 + 450.0 * g0, row(p_cliff) * cap * (.55 + 1.3 * max(0.0, .35 + a.val(1700)))), rise = .06 + .5 * max(0.0, a.val(420)), top = cl * smooth(0.0, rise, x), y = bm * smooth(0.0, .5, x) + .25 * x, b = min(1.0, x / 2.5), z = lerp(y, x + bm * .5, b), h2 = max(z, sel(top > x, lerp(top, z, smooth(cl * .5, cl * 1.3, x)), z));
      o.sand = sel(dry, max(o.sand, row(p_csand) * smooth(1.0, .45, x) * near * sel(top > 6.0, V::of(0), 1.0)), o.sand); const M cliff = dry & (top > 4.0); o.tr = sel(cliff, 1.0, o.tr); o.tg = sel(cliff, 1.0, o.tg); o.tb = sel(cliff, 1.0, o.tb); x = sel(dry, h2, x); }
    h = sel(sea, a.level + lerp(x0, x, near), h); } }
  o.h = h;
}

// ---- the grid of a piece: numbers between the nodes (forms() in terrain.js), octaves, finish
enum { MAXN = 168, MAXC = 160, MAXS = 136 };
static union { double d[MAXC][MAXN]; float f[MAXC][MAXN]; } ROW; static double RR[MAXC][MAXS], Q7[7][MAXN], QQ[7][MAXS];
/** r[v] = a[v / step] mixed with its right neighbour, for v = step .. (ns - 1) * step: every step-th value has the same share */
I void between(double *r, const double *a, int ns, int step) { if (step == 1) { for (int i = 1; i < ns; i++) r[i] = a[i] * 1.0 + a[i + 1 < ns ? i + 1 : i] * 0.0; return; }
  const D e0 = {wasm_f64x2_make(0, 1. / step)}, e1 = {wasm_f64x2_make(.5, .75)}, i0 = 1.0 - e0, i1 = 1.0 - e1; for (int i = 1; i < ns - 1; i++) { D p = D::of(a[i]), q = D::of(a[i + 1]); D::store(r + i * step, p * i0 + q * e0); if (step == 4) D::store(r + i * 4 + 2, p * i1 + q * e1); } }
I void between(float *r, const double *a, int ns, int step) { if (step == 1) { for (int i = 1; i < ns; i++) r[i] = (float)a[i]; return; }
  if (step == 2) { for (int i = 1; i < ns - 1; i++) { r[i * 2] = (float)a[i]; r[i * 2 + 1] = (float)(a[i] * .5 + a[i + 1] * .5); } return; } const F e = {wasm_f32x4_const(0, .25f, .5f, .75f)}, u = 1.0 - e; for (int i = 1; i < ns - 1; i++) F::store(r + i * 4, F::of(a[i]) * u + F::of(a[i + 1]) * e); }
template <class V> struct Rows { typename V::S (*r)[MAXN]; int k; IN V operator()(int m) const { return V::load(&r[m][k]); } };
I void weights(double t, double *w) { w[0] = t * (-.5 + t * (1 - .5 * t)); w[1] = 1 + t * t * (1.5 * t - 2.5); w[2] = t * (.5 + t * (2 - 1.5 * t)); w[3] = t * t * (.5 * t - .5); }
template <class V> I void land() {
  typedef typename V::S T; enum { N = V::N }; const int n = (int)J.n, size = (int)J.size, ns = (int)J.ns, step = (int)J.step, nc = (int)J.nc, *cols = PTR(const int, J.cols), wide = (n + N - 1) / N * N, left = 2 * step - 1, split = (int)K.i0; const double *P = PTR(const double, J.P), *O = PTR(const double, J.O), *S7 = PTR(const double, J.S), *out = PTR(const double, J.out);
  T (*R)[MAXN] = (T (*)[MAXN])&ROW; double W4[4][4]; for (int i = 0; i < step; i++) weights((double)i / step, W4[i]);
  static double p3[MAXN * 3], n3[MAXN * 3], in[5][MAXN]; const float *base = PTR(const float, J.base); const double *lev = PTR(const double, J.level), *fin = PTR(const double, J.fine), *dam = PTR(const double, J.damp), *own = PTR(const double, J.own);
  for (int j = 0, at = 0; j < n; j++, at += n) {
    { int v = j - 1 + 2 * step, a = v / step, a1 = a + 1 < ns ? a + 1 : ns - 1; double e = (double)v / step - a, *w = W4[v % step], ie = 1 - e;
      for (int c = 0; c < nc; c++) { int m = cols[c]; const double *A = O + a * ns * size + m, *B = O + a1 * ns * size + m; for (int k = 0; k < ns; k++) RR[c][k] = A[k * size] * ie + B[k * size] * e; }
      for (int m = 0; m < 7; m++) for (int k = 0; k < ns; k++) if (m && m < 6) QQ[m][k] = S7[(a * ns + k) * 7 + m] * ie + S7[(a1 * ns + k) * 7 + m] * e; else { double z = 0; for (int r = 0; r < 4; r++) if (w[r]) z += w[r] * S7[((a - 1 + r) * ns + k) * 7 + m]; QQ[m][k] = z; } }
    for (int c = 0; c < nc; c++) between(R[cols[c]], RR[c], ns, step); // sample k of the grid lies at k + left
    for (int m = 1; m < 6; m++) between(Q7[m], QQ[m], ns, step); for (int m = 0; m < 7; m += 6) for (int k = 0; k < n; k++) { const int v = k + left, a = v / step; const double *w = W4[v % step], *A = QQ[m]; double z = 0; for (int r = 0; r < 4; r++) if (w[r]) z += w[r] * A[a - 1 + r]; Q7[m][v] = z; }
    for (int k = 0; k < wide; k++) { int i = at + (k < n ? k : n - 1); for (int m = 0; m < 3; m++) { n3[k * 3 + m] = P[i * 3 + m]; p3[k * 3 + m] = P[i * 3 + m] * 6378137.0; } in[0][k] = base[i]; in[1][k] = lev[i]; in[2][k] = fin[i]; in[3][k] = dam[i]; in[4][k] = own[i]; }
    for (int k = n; k < wide; k++) { for (int c = 0; c < nc; c++) R[cols[c]][k + left] = R[cols[c]][n - 1 + left]; for (int m = 0; m < 7; m++) Q7[m][k + left] = Q7[m][n - 1 + left]; }
    for (int k = 0; k < n; k += N) {
      Rows<V> row = {R, k + left}; At<V> a; pts(p3 + k * 3, a.p); pts(n3 + k * 3, a.n); a.n0 = narrow(a.n.x); a.n1 = narrow(a.n.y); a.n2 = narrow(a.n.z); a.base = dbl<V>(in[0] + k); a.level = dbl<V>(in[1] + k); a.has = isnum(a.level); a.fine = dbl<V>(in[2] + k) > 0.0; a.cell = K.cell;
      Num<V> u = {row(p_amp), row(p_floor), row(p_hurst), row(p_ridged), row(p_hetero), row(p_limit), row(p_carve), row(p_spacing), row(p_soil), row(p_soilm), row(p_trough), row(p_relief)};
      #define R7(m) dbl<V>(Q7[m] + k + left)
      State<V> st = {R7(0), R7(1), R7(2), R7(3), R7(4), R7(5), R7(6)}; octaves<V>(st, u, a.p, a.n0, a.n1, a.n2, split, OCT, K.cell, sel(a.fine, K.L1, V::of(K.L0)), a.fine, dbl<V>(in[3] + k), K.cell);
      Out<V> o; finish(o, st, a, row, u, dbl<V>(in[4] + k)); double *w = (double *)out + at + k; const int G = n * n + 4;
      put(w + o_h * G, o.h); put(w + o_relief * G, u.relief); put(w + o_sand * G, o.sand); put(w + o_paint * G, o.paint); put(w + o_r * G, o.r); put(w + o_g * G, o.g); put(w + o_b * G, o.b); put(w + o_tr * G, o.tr); put(w + o_tg * G, o.tg); put(w + o_tb * G, o.tb); put(w + o_lake * G, o.lake);
    }
  }
}
EX(land) void land_d() { land<D>(); } EX(land32) void land_f() { land<F>(); }
