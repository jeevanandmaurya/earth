// Roads the way road builders lay them. The bundled map draws a road as a coarse line that runs straight over ridges; here every line that
// crosses hilly ground first looks for a gentler way within a few kilometres and then gets a height profile no steeper than a main road.
// Pure, and decided by one tile alone, so every chunk and every worker gets the same road.
import { A, DEG, clamp, normal, dirFace, faceDir } from './math.js'; import { lifts } from './rules/levels.js'; import { noise } from './noise.js'; import { DRY } from './raster.js';
const M = 111320, SWAY = .45, Q = A * Math.PI / 4, STEP = 70, WALK = 350, LANE = 300, LANES = 12, PIECE = 24;
export const GRADE = .075;
/** the bends of a few hundred metres that the map line lacks, in the coordinates of a cube face */
export function bend(n) { const a = n[0] * A, b = n[1] * A, c = n[2] * A; return [(noise(a / 2600, b / 2600, c / 2600) * 330 + noise(a / 600, b / 600, c / 600) * 70) * SWAY / Q, (noise(a / 2600 + 9, b / 2600, c / 2600) * 330 + noise(a / 600, b / 600 + 9, c / 600) * 70) * SWAY / Q]; }
/** where a point of the map line is drawn: X = u + bend(u) */
export function bent(face, X, Y) { let u = X, v = Y; for (let k = 0; k < 5; k++) { const z = bend(faceDir(face, u, v)); u = X - z[0]; v = Y - z[1]; } return [u, v]; }
/** heights h, d metres apart, changed as little as possible until nothing climbs faster than g */
export function ease(h, d, g) {
  const n = h.length, a = Float64Array.from(h), b = Float64Array.from(h), k = g * d; for (let i = 1; i < n; i++) { a[i] = Math.min(a[i], a[i - 1] + k); b[i] = Math.max(b[i], b[i - 1] - k); } for (let i = n - 2; i >= 0; i--) { a[i] = Math.min(a[i], a[i + 1] + k); b[i] = Math.max(b[i], b[i + 1] - k); }
  for (let i = 0; i < n; i++) a[i] = (a[i] + b[i]) / 2; return a;
}
/** points every d metres (about) along a line of [x, y] */
function every(P, d) { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const n = Math.max(1, Math.round(L / d)), s = L / n, out = [P[0]]; let at = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (out.length < n && out.length * s <= at + l) { const t = (out.length * s - at) / l; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } at += l; } out.push(P[P.length - 1]); return { P: out, d: s }; }
/** the cheapest way from P[a] to P[b]: length, climbing and leaving the map line all cost */
function detour(P, a, b, H, free) {
  const n = b - a + 1, W = LANES * 2 + 1, cost = new Float64Array(n * W).fill(1e15), from = new Int8Array(n * W), X = new Float64Array(n * W), Y = new Float64Array(n * W), Z = new Float64Array(n * W).fill(NaN); cost[LANES] = 0;
  for (let i = 0; i < n; i++) { const p = P[a + i], q = P[Math.min(P.length - 1, a + i + 5)], o = P[Math.max(0, a + i - 5)], l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, nx = -(q[1] - o[1]) / l, ny = (q[0] - o[0]) / l, r = Math.min(LANES, i * 3, (n - 1 - i) * 3); for (let k = -r; k <= r; k++) { const j = i * W + k + LANES, x = p[0] + nx * k * LANE, y = p[1] + ny * k * LANE; if (k && !free(x, y)) continue; X[j] = x; Y[j] = y; Z[j] = H(x, y); } }
  for (let i = 1; i < n; i++) for (let k = 0; k < W; k++) { const j = i * W + k; if (Z[j] !== Z[j]) continue; const off = (k - LANES) / LANES; for (let m = Math.max(0, k - 3); m <= Math.min(W - 1, k + 3); m++) { const g = (i - 1) * W + m; if (cost[g] > 1e14) continue; const L = Math.hypot(X[j] - X[g], Y[j] - Y[g]) || 1, mid = H((X[j] + X[g]) / 2, (Y[j] + Y[g]) / 2), up = Math.max(Math.abs(mid - Z[g]), Math.abs(Z[j] - mid)) * 2 / L, e = Math.max(0, up - .055) / .055, c = cost[g] + L * (1 + 1.6 * e + 1.2 * e * e + .25 * off * off) + Math.abs((k - m) - (from[g] || 0)) * 25; if (c < cost[j]) { cost[j] = c; from[j] = k - m; } } }
  let k = LANES; if (cost[(n - 1) * W + k] > 1e14) return null; const out = []; for (let i = n - 1; i >= 0; i--) { const j = i * W + k; out.push([X[j], Y[j]]); k -= from[j]; } return out.reverse();
}
/** point i of a river line; where corners turn left, right, left like the stairs of a map grid, the line between the stairs */
export function unstep(p, i) {
  const x = p[i], y = p[i + 1], turn = k => { if (k < 2 || k + 3 >= p.length) return 0; const a = p[k] - p[k - 2], b = p[k + 1] - p[k - 1], c = p[k + 2] - p[k], d = p[k + 3] - p[k + 1], l = Math.hypot(a, b) * Math.hypot(c, d); return l ? (a * d - b * c) / l : 0; }, t = turn(i);
  if (Math.abs(t) < .5 || Math.max(-t * turn(i - 2), -t * turn(i + 2)) < .25) return [x, y]; return [x * .5 + (p[i - 2] + p[i + 2]) * .25, y * .5 + (p[i - 1] + p[i + 3]) * .25];
}
/** is there anything under this bridge: water, or a valley that our heights know? Where they do not, the road just runs over the ground */
function spans(t, r) {
  const n = r.p.length, m = t.kg.length ** .5, D = [0]; for (let i = 2; i < n; i += 2) { const y = 90 - (r.p[i + 1] + t.ty) * 7.5; D.push(D[D.length - 1] + Math.hypot((r.p[i] - r.p[i - 2]) * Math.cos(y / DEG), r.p[i + 1] - r.p[i - 1]) * 7.5 * M); }
  const L = D[D.length - 1], at = s => { let i = 1; while (i < D.length - 1 && D[i] < s) i++; const f = clamp((s - D[i - 1]) / (D[i] - D[i - 1] || 1), 0, 1), lat = 90 - (r.p[i * 2 - 1] + (r.p[i * 2 + 1] - r.p[i * 2 - 1]) * f + t.ty) * 7.5, lon = (r.p[i * 2 - 2] + (r.p[i * 2] - r.p[i * 2 - 2]) * f + t.tx) * 7.5 - 180, x = clamp(t.hx(lon) + .5, 0, m - 1) | 0, y = clamp(t.hy(lat) + .5, 0, m - 1) | 0; return [t.height(lat, lon), t.level[y * m + x], lat, lon]; };
  const a = at(0)[0], b = at(L)[0], N = Math.max(4, Math.min(60, Math.ceil(L / 25))); for (let i = 0; i <= N; i++) { const [h, l, lat, lon] = at(L * i / N); if (l !== DRY && h < l + 1.5 || a + (b - a) * i / N - h > 5) return true; if (i % 3 === 1 && wet(t, lat, lon)) return true; } return false;
}
/** a river as it is drawn, corners between the stairs: x, y, width of every point, and for every 16 stretches the box around them: worked out once, asked for thousands of times */
const drawn = r => { const n = r.p.length >> 1, L = new Float64Array(n * 3), B = [], S = [9, 9, -9, -9]; for (let i = 0; i < n; i++) { const [x, y] = r.W ? unstep(r.p, i * 2) : [r.p[i * 2], r.p[i * 2 + 1]]; L[i * 3] = x; L[i * 3 + 1] = y; L[i * 3 + 2] = r.W ? r.W[i] : r.w; S[0] = Math.min(S[0], x); S[1] = Math.min(S[1], y); S[2] = Math.max(S[2], x); S[3] = Math.max(S[3], y); }
  for (let a = 0; a < n; a += 16) { const b = [9, 9, -9, -9, 0]; for (let i = Math.max(0, a - 1); i < Math.min(n, a + 16); i++) { const o = i * 3; b[0] = Math.min(b[0], L[o]); b[1] = Math.min(b[1], L[o + 1]); b[2] = Math.max(b[2], L[o]); b[3] = Math.max(b[3], L[o + 1]); b[4] = Math.max(b[4], L[o + 2]); } B.push(...b); } return { L, B: Float64Array.from(B), n, S }; };
/** does a river of the map run here? */
export function wet(t, lat, lon, more = 40) {
  const k = Math.cos(lat / DEG), X = (lon + 180) / 7.5 - t.tx, Y = (90 - lat) / 7.5 - t.ty, m = 7.5 * M; for (const r of t.rivers) { const { L, B, n, S: b } = r.drawn ||= drawn(r); if (X < b[0] - .003 || X > b[2] + .003 || Y < b[1] - .003 || Y > b[3] + .003) continue;
    for (let a = 0, q = 0; a < n; a += 16, q += 5) { const d = (B[q + 4] / 2 + more) / m * 1.000001 + 1e-9, dx = d / k; if (X < B[q] - dx || X > B[q + 2] + dx || Y < B[q + 1] - d || Y > B[q + 3] + d) continue;
      for (let i = Math.max(1, a), e = Math.min(n, a + 16); i < e; i++) { const o = i * 3, px = L[o - 3], py = L[o - 2], ex = (L[o] - px) * k, ey = L[o + 1] - py, ux = (X - px) * k, uy = Y - py, s = clamp((ux * ex + uy * ey) / (ex * ex + ey * ey || 1e-18), 0, 1); if (Math.hypot(ux - ex * s, uy - ey * s) * 7.5 * M < L[o + 2] / 2 + more) return true; } } } return false;
}
/** a real road stays on its line; in hilly ground it gets a height profile. Bridges and tunnels stay whole,
 *  and so does a road that climbs to a bridge over another road or a railway (r.lift, rules/levels.js) */
function real(t, r) {
  const N = r.p.length / 2, same = { rail: false, real: true, w: r.w, ref: r.ref, twin: r.twin, apart: r.apart, bridge: r.bridge, tunnel: r.tunnel, S: 0 }, flat = [{ ...same, p: r.p, Z: null, G: null, s0: r.s || 0, first: true }]; flat[0].lift = r.lift; if (r.tunnel || r.bridge && (r.lift || spans(t, r))) return flat; same.bridge = flat[0].bridge = false; if (r.lift) return flat;
  let la = 0; for (let i = 0; i < N; i++) la += r.p[i * 2 + 1] / N; const kx = 7.5 * M * Math.cos((90 - (la + t.ty) * 7.5) / DEG), ky = 7.5 * M, X = [r.p[0]], Y = [r.p[1]], D = [0];
  for (let i = 1; i < N; i++) { const x = r.p[i * 2 - 2], y = r.p[i * 2 - 1], u = r.p[i * 2] - x, v = r.p[i * 2 + 1] - y, l = Math.hypot(u * kx, v * ky), n = Math.max(1, Math.ceil(l / STEP)); for (let j = 1; j <= n; j++) { X.push(x + u * j / n); Y.push(y + v * j / n); D.push(D[D.length - 1] + l / n); } }
  const m = X.length; if (m < 4) return flat; const g = Float64Array.from(X, (x, i) => t.height(90 - (Y[i] + t.ty) * 7.5, (x + t.tx) * 7.5 - 180)), a = g.slice(), b = g.slice(); for (let i = 1; i < m; i++) { const k = GRADE * (D[i] - D[i - 1]); a[i] = Math.min(a[i], a[i - 1] + k); b[i] = Math.max(b[i], b[i - 1] - k); } for (let i = m - 2; i >= 0; i--) { const k = GRADE * (D[i + 1] - D[i]); a[i] = Math.min(a[i], a[i + 1] + k); b[i] = Math.max(b[i], b[i + 1] - k); }
  let z = a.map((v, i) => (v + b[i]) / 2), hilly = false; for (let i = 0; i < m; i++) if (Math.abs(z[i] - g[i]) > 2 || i && Math.abs(g[i] - g[i - 1]) > 2.5) { hilly = true; break; } if (!hilly) return flat;
  for (let k = 0; k < 6; k++) z = z.map((v, j) => j && j < m - 1 ? (z[j - 1] + 2 * v + z[j + 1]) / 4 : v); const e0 = g[0] - z[0], e1 = g[m - 1] - z[m - 1], L = D[m - 1]; for (let j = 0; j < m; j++) z[j] += e0 * Math.max(0, 1 - D[j] * .05 / (Math.abs(e0) + 1)) + e1 * Math.max(0, 1 - (L - D[j]) * .05 / (Math.abs(e1) + 1));
  const parts = []; for (let a = 0; a < m - 1; a += PIECE) { const b = Math.min(m - 1, a + PIECE), k = b - a + 1, p = new Float64Array(k * 2), Z = new Float64Array(k), G = new Float64Array(k); for (let j = 0; j < k; j++) { p[j * 2] = X[a + j]; p[j * 2 + 1] = Y[a + j]; Z[j] = z[a + j]; G[j] = Math.min(1, D[a + j] / 210, (L - D[a + j]) / 210); } parts.push({ ...same, p, Z, G, s0: (r.s || 0) + D[a], s1: (r.s || 0) + D[b], first: !a }); }
  return parts;
}
function lay(t, r) {
  const N = r.p.length / 2; let la = 0; for (let i = 0; i < N; i++) la += r.p[i * 2 + 1] / N; const kx = 7.5 * M * Math.cos((90 - (la + t.ty) * 7.5) / DEG), ky = 7.5 * M, flat = { w: r.w, rail: r.rail, p: r.p, S: SWAY, Z: null, G: null, s0: 0 };
  const level = (x, y) => { const m = t.kg.length ** .5; return t.level[(clamp(t.hy(90 - (y / ky + t.ty) * 7.5) + .5, 0, m - 1) | 0) * m + (clamp(t.hx((x / kx + t.tx) * 7.5 - 180) + .5, 0, m - 1) | 0)]; };
  const H = (x, y) => t.height(90 - (y / ky + t.ty) * 7.5, (x / kx + t.tx) * 7.5 - 180), free = (x, y) => { const u = x / kx, v = y / ky; if (u < .004 || v < .004 || u > .996 || v > .996) return false; const l = level(x, y); return l === DRY || H(x, y) > l + 3; };
  let P = []; for (let i = 0; i < N; i++) P.push([r.p[i * 2] * kx, r.p[i * 2 + 1] * ky]); let L = every(P, 200); if (L.P.length < 4) return [flat];
  { const h = L.P.map(p => H(...p)), e = ease(h, L.d, GRADE); if (!h.some((v, i) => i && Math.abs(v - h[i - 1]) > 3 || Math.abs(v - e[i]) > 2)) return [flat]; }
  // where the line is drawn
  P = every(P, 150).P.map(([x, y]) => { const q = dirFace(normal(90 - (y / ky + t.ty) * 7.5, (x / kx + t.tx) * 7.5 - 180)), n = faceDir(q[0], ...bent(...q)); return [((Math.atan2(n[1], n[0]) * DEG + 180) / 7.5 - t.tx) * kx, ((90 - Math.asin(n[2]) * DEG) / 7.5 - t.ty) * ky]; });
  // around the steep parts
  L = every(P, WALK); P = L.P; const h = P.map(p => H(...p)), e = ease(h, L.d, GRADE), n = P.length, out = []; let i = 0, steep = h.map((v, j) => Math.abs(v - e[j]) > 9 || j && Math.abs(v - h[j - 1]) > .09 * L.d);
  while (i < n) { let a = i; while (a < n && !steep[a]) a++; if (a >= n) { for (; i < n; i++) out.push(P[i]); break; } a = Math.max(i, a - 7); let b = a + 7, gap = 0; for (let j = b; j < n && gap <= 14; j++) if (steep[j]) { b = j; gap = 0; } else gap++; b = Math.min(n - 1, b + 7); for (; i < a; i++) out.push(P[i]);
    const way = b - a > 3 && detour(P, a, b, H, free); for (const p of way || P.slice(a, b + 1)) out.push(p); i = b + 1; }
  // rounded, then the profile
  let R = out; for (let k = 0; k < 2; k++) R = R.map((p, j) => j && j < R.length - 1 ? [(R[j - 1][0] + 2 * p[0] + R[j + 1][0]) / 4, (R[j - 1][1] + 2 * p[1] + R[j + 1][1]) / 4] : p); for (let k = 0; k < 2; k++) { const C = [R[0]]; for (let j = 1; j < R.length; j++) { const a = R[j - 1], b = R[j]; if (j > 1) C.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25]); if (j < R.length - 1) C.push([a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } C.push(R[R.length - 1]); R = C; }
  const F = every(R, STEP), g = F.P.map(p => H(...p)), m = g.length; let z = ease(g, F.d, GRADE); for (let k = 0; k < 6; k++) z = z.map((v, j) => j && j < m - 1 ? (z[j - 1] + 2 * v + z[j + 1]) / 4 : v);
  const e0 = g[0] - z[0], e1 = g[m - 1] - z[m - 1]; for (let j = 0; j < m; j++) z[j] += e0 * Math.max(0, 1 - j * F.d * .05 / (Math.abs(e0) + 1)) + e1 * Math.max(0, 1 - (m - 1 - j) * F.d * .05 / (Math.abs(e1) + 1)); // the ends stay where other roads meet them
  const parts = []; for (let a = 0; a < m - 1; a += PIECE) { const b = Math.min(m - 1, a + PIECE), k = b - a + 1, p = new Float64Array(k * 2), Z = new Float64Array(k), G = new Float64Array(k); for (let j = 0; j < k; j++) { p[j * 2] = F.P[a + j][0] / kx; p[j * 2 + 1] = F.P[a + j][1] / ky; Z[j] = z[a + j]; G[j] = Math.min(1, (a + j) / 3, (m - 1 - a - j) / 3); } parts.push({ w: r.w, rail: r.rail, p, S: 0, Z, G, s0: a * F.d, s1: b * F.d, first: !a }); }
  return parts;
}
const box = (t, p) => { let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.min(b, p[i + 1]); c = Math.max(c, p[i]); d = Math.max(d, p[i + 1]); } const at = (x, y) => normal(90 - (y + t.ty) * 7.5, (x + t.tx) * 7.5 - 180), n = at((a + c) / 2, (b + d) / 2); let r = 0; for (const q of [at(a, b), at(c, b), at(a, d), at(c, d), at((a + c) / 2, b), at((a + c) / 2, d)]) r = Math.max(r, Math.hypot(q[0] - n[0], q[1] - n[1], q[2] - n[2])); return { n, r: r * A * 1.01 }; };
const far = (b, n, d) => Math.hypot(b.n[0] - n[0], b.n[1] - n[1], b.n[2] - n[2]) * A > b.r + d;
/** which roads of a tile are raised, and how high */
function levels(t) {
  const ky = 7.5 * M, L = lifts(t.roads, y => [ky * Math.cos((90 - (y + t.ty) * 7.5) / DEG), ky]);
  for (const r of t.roads) { const v = L.get(r), was = r.lift; if (v || was) { if (JSON.stringify(v) !== JSON.stringify(was)) { r.lift = v; r.ways = null; } } }
}
/** the pieces of road that may pass within d metres of n: { w, rail, id, p, S (bend still to be added), Z, G (height of the roadbed and how much it counts), s0, src (its road) } */
export function ways(t, n, d) {
  const out = [], R = t.roads, N = R.length; let I = t.index; /* middle and reach of every road, side by side: this is asked for each piece of ground, and there are thousands */ if (I?.of !== R || I.n !== N) { const b = new Float64Array(N * 4); for (let i = 0; i < N; i++) { const r = R[i], q = r.box || (r.box = r.real ? { n: r.n, r: r.r * 1.01 } : box(t, r.p)); b[i * 4] = q.n[0]; b[i * 4 + 1] = q.n[1]; b[i * 4 + 2] = q.n[2]; b[i * 4 + 3] = (q.r + (r.real ? 400 : 8000)) / A; } I = t.index = { of: R, n: N, b }; levels(t); }
  const B = I.b, [nx, ny, nz] = n, D = d / A; for (let i = 0; i < N; i++) { const k = i * 4, X = B[k] - nx, Y = B[k + 1] - ny, Z = B[k + 2] - nz, q = B[k + 3] + D; if (X * X + Y * Y + Z * Z > q * q) continue; const r = R[i]; if (!r.ways) { const was = t.far, deep = t.steps; t.far = false; t.steps = 0; /* planned on the map's heights, the same in every piece */ r.ways = r.real ? real(t, r) : lay(t, r); t.far = was; t.steps = deep; for (const w of r.ways) { w.id = r.real ? r.id : i + 1; w.src = r; w.box = box(t, w.p); } } for (const w of r.ways) if (!far(w.box, n, d + 400)) out.push(w); } return out;
}
