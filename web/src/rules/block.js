// Lays out built-up land: from the outline of a street block and the numbers of its form (cityform.js) to plots, houses with heights, touching walls, courts, and the ground left over.
// One rule carries everything: land is only ever CUT, never stamped. Every plot, house and yard is what a straight cut leaves of a bigger piece. So houses can not overlap,
// none can stand on a street, no strip of grass can lie between walls that should touch (both houses end at one and the same line), and nothing of the block is forgotten.
// Pure functions, no state: the same outline, form and hash always give the same houses. Metres, x east, y south, polygons as flat lists [x0, y0, x1, y1, ...].
import { hash } from '../townplan.js';
const U = h => h / 4294967296, mix = (h, k) => hash(h, k, 91), gauss = h => (U(mix(h, 1)) + U(mix(h, 2)) + U(mix(h, 3)) - 1.5) * 2;   // three dice: about normal, s.d. 1, never beyond 3
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, E = 1e-7;
/** marks of an edge: STREET, INNER (another plot, or the back of the block), OWN (a cut inside the plot); from SIDE upwards the number of a boundary between two neighbours */
const STREET = 1, INNER = 0, OWN = -1, SIDE = 2;

// ---------------------------------------------------------------- cutting. A piece is { p: flat outline, t: mark of the edge that starts at each corner }, always convex
export const area = p => { let s = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(s) / 2; };
const signed = p => { let s = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } return s / 2; };
/** what lies on the side nx x + ny y <= c; the new edge gets the mark tag */
function cut(q, nx, ny, c, tag) {
  if (!q) return null; const p = q.p, t = q.t, n = t.length, P = [], T = [];
  for (let i = 0; i < n; i++) {
    const j = i + 1 < n ? i + 1 : 0, ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * j], by = p[2 * j + 1], d = ax * nx + ay * ny - c, f = bx * nx + by * ny - c;
    if (d <= E) { P.push(ax, ay); T.push(d >= -E && f > E ? tag : t[i]); }
    if (d < -E && f > E || d > E && f < -E) { const k = d / (d - f); P.push(ax + (bx - ax) * k, ay + (by - ay) * k); T.push(d < 0 ? tag : t[i]); }
  }
  return T.length > 2 && area(P) > .02 ? { p: P, t: T } : null;
}
const reach = (q, nx, ny) => { let a = 1e18, b = -1e18; for (let i = 0; i < q.p.length; i += 2) { const d = q.p[i] * nx + q.p[i + 1] * ny; if (d < a) a = d; if (d > b) b = d; } return [a, b]; };
/** the edges with a mark: [index, length, outward normal, distance of its line], longest first */
function edges(q, want) {
  const o = [], p = q.p, n = q.t.length, s = signed(p) < 0 ? -1 : 1;
  for (let i = 0; i < n; i++) { if (!want(q.t[i])) continue; const j = (i + 1) % n, dx = p[2 * j] - p[2 * i], dy = p[2 * j + 1] - p[2 * i + 1], l = Math.hypot(dx, dy); if (l < 1e-4) continue; const nx = dy / l * s, ny = -dx / l * s; o.push({ i, l, nx, ny, c: p[2 * i] * nx + p[2 * i + 1] * ny }); }
  return o.sort((a, b) => b.l - a.l || a.i - b.i);
}
/** any simple outline as convex pieces: a cut from every corner that points inwards, along one of its two edges. Cuts are INNER, outer edges keep their mark */
export function convex(poly, street) {
  let p = poly, t = street ? Array.from(street, v => v ? STREET : INNER) : new Array(poly.length / 2).fill(STREET); if (signed(p) < 0) { const P = [], T = []; for (let i = t.length - 1; i >= 0; i--) { P.push(p[2 * i], p[2 * i + 1]); T.push(t[(i - 1 + t.length) % t.length]); } p = P; t = T; }
  const done = [], open = [{ p, t }]; let guard = 0;
  while (open.length && guard++ < 400) {
    const q = open.pop(), n = q.t.length, P = q.p; if (n < 3 || area(P) < .5) continue; let r = -1, worst = 1e-3;
    for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n, ux = P[2 * i] - P[2 * a], uy = P[2 * i + 1] - P[2 * a + 1], vx = P[2 * b] - P[2 * i], vy = P[2 * b + 1] - P[2 * i + 1], z = (ux * vy - uy * vx) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1); if (z < -worst) { worst = -z; r = i; } }
    if (r < 0) { done.push(q); continue; }
    // from corner r straight on along the edge that comes in, to the first edge it meets
    const a = (r + n - 1) % n, x = P[2 * r], y = P[2 * r + 1], l = Math.hypot(x - P[2 * a], y - P[2 * a + 1]), dx = (x - P[2 * a]) / l, dy = (y - P[2 * a + 1]) / l; let best = 1e18, at = -1, on = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (i === r || j === r) continue; const ax = P[2 * i] - x, ay = P[2 * i + 1] - y, ex = P[2 * j] - P[2 * i], ey = P[2 * j + 1] - P[2 * i + 1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue; const s = (ax * ey - ay * ex) / den, k = (ax * dy - ay * dx) / den; if (s > 1e-6 && k >= -1e-9 && k <= 1 + 1e-9 && s < best) { best = s; at = i; on = clamp(k, 0, 1); } }
    if (at < 0) { done.push(q); continue; } const j = (at + 1) % n, mx = P[2 * at] + (P[2 * j] - P[2 * at]) * on, my = P[2 * at + 1] + (P[2 * j + 1] - P[2 * at + 1]) * on;
    const walk = (from, to, first, last) => { const A = [], T = []; for (let i = from; ; i = (i + 1) % n) { A.push(P[2 * i], P[2 * i + 1]); T.push(q.t[i]); if (i === to) break; } return [A, T]; };
    { const [A, T] = walk(r, at); if (on > 1e-9) { A.push(mx, my); T.push(INNER); } else T[T.length - 1] = INNER; open.push({ p: A, t: T }); }
    { const [A, T] = walk(j, r); T[T.length - 1] = INNER; if (on < 1 - 1e-9) { A.push(mx, my); T.push(q.t[at]); } open.push({ p: A, t: T }); }
  }
  return done.concat(open).filter(q => area(q.p) > .5);
}
/** land that two convex outlines share, m2 */
export function overlap(p, q) { let a = { p, t: new Array(p.length / 2).fill(0) }; for (const e of edges({ p: q, t: new Array(q.length / 2).fill(0) }, () => true)) { a = cut(a, e.nx, e.ny, e.c, 0); if (!a) return 0; } return area(a.p); }

// ---------------------------------------------------------------- the main line of a block, and how it is shared out among plots
/** direction of the tightest box around a piece, taken from its edges; streets count more than other edges */
function axis(q) { let best = 1e18, u = [1, 0]; for (const e of edges(q, () => true)) { const [a, b] = reach(q, -e.ny, e.nx), [c, d] = reach(q, e.nx, e.ny), s = (b - a) * (d - c) * (q.t[e.i] === STREET ? 1 : 1.12) * (1 + .02 / (1 + e.l)); if (s < best - 1e-6) { best = s; u = b - a >= d - c ? [-e.ny, e.nx] : [e.nx, e.ny]; } } return u; }
const facing = (q, nx, ny) => { let l = 0, best = null; for (const e of edges(q, t => t === STREET)) if (e.nx * nx + e.ny * ny > .72) { l += e.l; if (!best) best = e; } return l > 1.5 ? best : null; };
/** a row of plots along one street: cut square to that street into widths that vary by F.spread */
function row(S, q, e, h) {
  const F = S.F, ux = -e.ny, uy = e.nx, [a, b] = reach(q, ux, uy), n = Math.max(1, Math.round((b - a) / F.plotW)), W = []; let sum = 0; for (let i = 0; i < n; i++) { const w = Math.exp(F.spread * gauss(mix(h, 10 + i))); W.push(w); sum += w; }
  let rest = q, at = a, side = 0; for (let i = 0; i < n && rest; i++) {
    at += W[i] / sum * (b - a); let one = rest; if (i < n - 1) { side = S.border(mix(h, 500 + i)); one = cut(rest, ux, uy, at, side); rest = cut(rest, -ux, -uy, -at, side); if (!one) continue; }
    if (rest && i < n - 1 && !edges(rest, t => t === STREET).some(s => s.l > 1.5)) { S.ground(rest, 'yard', -1); rest = null; }
    S.plot(one, e, mix(h, 900 + i));
  }
}
/** shares a convex piece of a block out among plots */
function share(S, q, h) {
  const F = S.F; let [ux, uy] = axis(q), vx = -uy, vy = ux, A = facing(q, vx, vy), B = facing(q, -vx, -vy);
  if (!A && !B) { [ux, uy] = [vx, vy]; vx = -uy; vy = ux; A = facing(q, vx, vy); B = facing(q, -vx, -vy); }
  if (!A && !B) { const e = edges(q, t => t === STREET)[0]; if (!e || e.l < 1.5) { S.ground(q, 'yard', -1); return; } A = e; }
  let [v0, v1] = reach(q, vx, vy), [u0, u1] = reach(q, ux, uy); const D = v1 - v0, L = u1 - u0;
  // where walls touch, the short sides of a block get their own row of houses too, so that the block closes all round
  if (F.wall > .5 && A && B && D > 2.3 * F.plotW && L > 2 * F.plotD + 2.2 * F.plotW && D > F.plotD * 1.1) for (const s of [1, -1]) { const e = facing(q, ux * s, uy * s); if (!e) continue; const c = e.c - F.plotD, cap = cut(q, -e.nx, -e.ny, -c, INNER), mid = cut(q, e.nx, e.ny, c, S.border(mix(h, 40 + s))); if (cap && mid) { row(S, cap, e, mix(h, 50 + s)); q = mid; } }
  if (!facing(q, vx, vy)) A = null; if (!facing(q, -vx, -vy)) B = null;
  const most = F.plotD * (1.35 + 1.3 * F.infill);   // plots reach to the middle of the block; in very deep blocks the middle stays common
  if (A && B && D / 2 >= .6 * F.plotD) {
    const m = (v0 + v1) / 2 + (U(mix(h, 60)) - .5) * .12 * D, depth = Math.min(most, D / 2 * 1.12), apart = v1 - depth > v0 + depth + 1;   // rows that do not meet leave common ground; else both end on one line
    let a = cut(q, -vx, -vy, -(apart ? v1 - depth : m), INNER), b = cut(q, vx, vy, apart ? v0 + depth : m, INNER), mid = apart ? cut(cut(q, vx, vy, v1 - depth, INNER), -vx, -vy, -(v0 + depth), INNER) : null;
    if (mid) S.ground(mid, F.green > .4 ? 'garden' : 'yard', -1); if (a) row(S, a, facing(a, vx, vy) || A, mix(h, 61)); if (b) row(S, b, facing(b, -vx, -vy) || B, mix(h, 62));
  } else { const e = A && B ? (A.l >= B.l ? A : B) : A || B; let a = q; if (!(A && B) && D > most) { const s = e.nx * vx + e.ny * vy > 0 ? 1 : -1, c = s > 0 ? v1 - most : -(v0 + most), far = cut(q, vx * s, vy * s, c, INNER); a = cut(q, -vx * s, -vy * s, -c, INNER); if (far) S.ground(far, F.green > .4 ? 'garden' : 'yard', -1); } if (a) row(S, a, e, mix(h, 63)); }
}

// ---------------------------------------------------------------- one plot
/** how many floors: neighbours agree on a cornice by F.cornice, else each house for itself; whole floors, so that the mean stays */
function floorsOf(S, h, f = 1) { const F = S.F, own = U(mix(h, 70)) >= F.cornice, g = own ? h : S.h, x = F.floors * f * Math.exp(F.floorsSpread * (own ? 1 : .3) * gauss(mix(g, 71)) - (F.floorsSpread * (own ? 1 : .3)) ** 2 / 2); return clamp(Math.floor(x + U(mix(g, 72))), 1, Math.max(1, F.floorsMax || 99)); }
/** what the open ground of a plot is used for */
function openKind(F, h, front) { const k = U(h), g = F.green, v = F.paved, p = F.parking * (front ? 1.6 : .7), s = Math.max(1, g + v + p); return k < g / s ? 'garden' : k < (g + v) / s ? 'paving' : k < (g + v + p) / s ? 'parking' : 'bare'; }
function build(S, q, front, h, plot) {
  const F = S.F, all = area(q.p), nx = -front.nx, ny = -front.ny /* into the plot */, ux = -ny, uy = nx; let Q = q, beside = false;
  const strip = (e, d, kind) => { if (!Q || d < .05) return; const inner = cut(Q, e.nx, e.ny, e.c - d, OWN); if (!inner) return; const s = cut(Q, -e.nx, -e.ny, d - e.c, OWN); if (s) S.ground(s, kind, plot); Q = inner; };
  // 1. distance to the street, 2. gaps to the neighbours where the boundary is not built on
  const shade = .8 + .4 * U(mix(h, 1)); for (const e of edges(q, t => t === STREET)) strip(e, (e.i === front.i ? F.front : Math.min(F.front, F.front * .4 + 1)) * shade, openKind(F, mix(h, 2), true));
  for (const e of edges(q, t => t >= SIDE)) if (!S.built[q.t[e.i] - SIDE] && Q) { const [a, b] = reach(Q, e.nx, e.ny), g = Math.min(F.side * (.7 + .6 * U(mix(h, 3 + e.i))), (b - a) * .3); if (g >= .9) beside = true; strip(e, g, openKind(F, mix(h, 20), false)); }
  if (!Q) return; const share = clamp(F.cover * (1 + .22 * (U(mix(h, 5)) - .5)), .03, .97); let T = share * all; const room = area(Q.p), back = openKind(F, mix(h, 6), false), tall = F.tower > 0 && U(mix(h, 7)) < F.tower, n = tall ? Math.max(2, Math.round(F.towerFloors * (.75 + .5 * U(mix(h, 8))))) : floorsOf(S, h), use = S.use(h, front);
  let [w0, w1] = reach(Q, ux, uy), [d0, d1] = reach(Q, nx, ny), w = w1 - w0, d = d1 - d0; const wallish = edges(Q, t => t >= SIDE).some(e => S.built[Q.t[e.i] - SIDE]);
  if (room < 6) { S.ground(Q, back, plot); return; }
  // 3. a small house on a wide plot does not stretch over all of it
  if (!wallish && w > 1.8 * Math.sqrt(T)) { const want = Math.max(5, Math.sqrt(T * (1.3 + .6 * U(mix(h, 9))))), free = w - want; if (free > 2) { const l = free * (.25 + .5 * U(mix(h, 11))); for (const [a, b, c] of [[-ux, -uy, -(w0 + l)], [ux, uy, w0 + l + want]]) { const o = cut(Q, -a, -b, -c, OWN), i = cut(Q, a, b, c, OWN); if (i) { if (o) S.ground(o, back, plot); Q = i; } } w = want; } }
  // 4. the house round its own court (or light shaft): when custom asks for it, or when so much is built that the inside needs light
  const deep = F.deep * (.92 + .16 * U(mix(h, 12))), own = U(mix(h, 13)) < F.court, now = area(Q.p); T = Math.min(T, now);
  if (now - T < 2.5 || d < 4.2 || w < 2.6) { S.house(Q, { kind: tall ? 'tower' : 'front', floors: n, plot, use }); return; }
  if ((own || T / w > 1.35 * deep && T > .72 * now) && w > 5.5 && d > 6) {
    const k = Math.min(.8, Math.sqrt((now - T) / now)), P = Q.p, m = P.length / 2; let cx = 0, cy = 0; for (let i = 0; i < m; i++) { cx += P[2 * i] / m; cy += P[2 * i + 1] / m; } const hole = P.map((v, i) => i & 1 ? cy + (v - cy) * k : cx + (v - cx) * k);
    S.house(Q, { kind: 'front', floors: n, plot, use, hole }); S.out.ground.push({ p: hole, kind: 'court', plot }); return;
  }
  // 5. front house as deep as light allows; what is still wanted goes into wings, houses across the yard or a shed
  const g = clamp(T / w, Math.min(4, d), Math.max(4, F.infill > .15 ? Math.min(deep, d) : Math.min(T / w, deep * 1.7, d))), H = cut(Q, nx, ny, d0 + g, OWN); let B = cut(Q, -nx, -ny, -(d0 + g), OWN); if (!H) { S.house(Q, { kind: 'front', floors: n, plot, use }); return; }
  let R = T - area(H.p), gate = 0; const pieces = [], door = s => { if (!beside && !edges(s, t => t === STREET).length) gate ||= w > 9 ? 3 : 1.2; };   // a house behind needs a way: a gap beside the front house, its own street side, or a passage
  if (B && F.back > .3) { const far = d1 - d0 - g, y = Math.min(F.back * (.8 + .4 * U(mix(h, 14))), far * .5), s = cut(B, -nx, -ny, -(d1 - y), OWN), i = cut(B, nx, ny, d1 - y, OWN); if (i && s && R < .8 * area(i.p)) { S.ground(s, back, plot); B = i; } }
  if (B && R > 9 && F.infill > 0) {
    let [b0, b1] = reach(B, nx, ny), far = b1 - b0; const corner = edges(B, t => t === STREET)[0];
    if (corner && F.wall > .5) {   // a corner house goes on along the other street
      const gw = clamp(R / far, 4, Math.min(deep, w * .7)), s = cut(B, -corner.nx, -corner.ny, gw - corner.c, OWN), i = cut(B, corner.nx, corner.ny, corner.c - gw, OWN); if (s && i) { door(s); pieces.push([s, 'front', n]); R -= area(s.p); B = i; [b0, b1] = reach(B, nx, ny); far = b1 - b0; }
    }
    if (R > 9 && far > 7.5) {   // across the yard, if a court of a fair width is left in front of it
      const court = clamp(far * .42, 3, 12), gb = Math.min(deep, far - court, R / w); if (gb > 3.2) { const s = cut(B, -nx, -ny, -(b1 - gb), OWN), i = cut(B, nx, ny, b1 - gb, OWN); if (s && i) { pieces.push([s, area(s.p) > 28 && F.wall > .4 ? 'back' : area(s.p) > 40 ? 'back' : 'shed', area(s.p) > 28 ? Math.max(1, Math.round(n * (.6 + .4 * F.infill))) : 1]); R -= area(s.p); door(s); B = i; [b0, b1] = reach(B, nx, ny); far = b1 - b0; } }
    }
    if (R > 9 && far > 3 && w > 6.5) {   // side wing along a boundary that is built on
      const side = edges(B, t => t >= SIDE).sort((a, b) => S.built[B.t[b.i] - SIDE] - S.built[B.t[a.i] - SIDE])[0] || edges(B, t => t >= SIDE || t === INNER).find(e => Math.abs(e.nx * nx + e.ny * ny) < .5);
      if (side) { const ww = clamp(R / far, 2.6, w * .6), s = cut(B, -side.nx, -side.ny, ww - side.c, OWN), i = cut(B, side.nx, side.ny, side.c - ww, OWN); if (s && i) { pieces.push([s, 'wing', Math.max(1, n - (U(mix(h, 15)) < .5 ? 1 : 0))]); R -= area(s.p); door(s); B = i; } }
    }
  }
  S.house(H, { kind: tall ? 'tower' : 'front', floors: n, plot, use, gate }); for (const [s, kind, f] of pieces) S.house(s, { kind, floors: kind === 'shed' ? 1 : f, plot, use: kind === 'shed' ? 'work' : use });
  if (B) S.ground(B, pieces.length > 1 || pieces.length && F.wall > .5 ? 'court' : back, plot);
}
// ---------------------------------------------------------------- free standing blocks on common ground: estates, compounds
/** Rows of equal houses. The gap between rows is what light asks for: cover says how much of the ground may be built, floors how high it goes */
function estate(S, q, h) {
  const F = S.F, all = area(q.p); let Q = q; for (const e of edges(q, t => t === STREET)) { const i = cut(Q, e.nx, e.ny, e.c - Math.max(2, F.front), OWN), s = cut(Q, -e.nx, -e.ny, Math.max(2, F.front) - e.c, OWN); if (i) { if (s) S.ground(s, U(mix(h, e.i)) < F.parking * 1.5 ? 'parking' : 'garden', -1); Q = i; } }
  let [ux, uy] = axis(Q); if (U(mix(h, 30)) < .3) [ux, uy] = [-uy, ux]; const vx = -uy, vy = ux, [v0, v1] = reach(Q, vx, vy), [u0, u1] = reach(Q, ux, uy), D = v1 - v0, L = u1 - u0;
  const n = floorsOf(S, S.h), point = n > 11 && U(mix(h, 31)) < .75, dp = clamp(F.deep * (point ? 1.5 : 1), 9, 26), T = F.cover * all, wide = point ? 32 : clamp(48 + 26 * gauss(mix(h, 32)), 32, 96), gap = point ? Math.max(14, 9 + n * .7) : 13;
  const cols = Math.max(1, Math.round(L / (wide + gap))), rows = clamp(Math.round(T / (dp * cols * wide)), 1, Math.max(1, Math.floor(D / (dp + 8)))), pitch = D / rows, len = clamp(T / (rows * cols * dp), 14, Math.max(14, Math.min(point ? 34 : 110, L / cols - Math.min(gap, 10))));   // a tower stays a tower, however much is wanted
  for (let r = 0; r < rows; r++) {
    const a = v0 + r * pitch, b = a + (pitch - dp) / 2, c = b + dp, low = cut(cut(Q, -vx, -vy, -a, OWN), vx, vy, b, OWN), high = cut(cut(Q, -vx, -vy, -c, OWN), vx, vy, a + pitch, OWN); for (const g of [low, high]) if (g) S.ground(g, U(mix(h, 200 + r * 2 + (g === low ? 0 : 1))) < F.parking * 1.3 ? 'parking' : 'garden', -1);
    let M = cut(cut(Q, -vx, -vy, -b, OWN), vx, vy, c, OWN); if (!M) continue; let l = -1e18, e = 1e18; for (const v of [b, c]) { let x = 1e18, y = -1e18; for (let i = 0; i < M.p.length; i += 2) if (Math.abs(M.p[i] * vx + M.p[i + 1] * vy - v) < 1e-4) { const u = M.p[i] * ux + M.p[i + 1] * uy; x = Math.min(x, u); y = Math.max(y, u); } l = Math.max(l, x); e = Math.min(e, y); }
    const span = e - l, k = Math.max(1, Math.min(point ? 99 : cols, Math.floor((span + 8) / (len + (point ? gap * .6 : 8))))); if (!(span > 13)) { S.ground(M, 'garden', -1); continue; } const ln = Math.min(len, span), cell = span / k;
    for (let i = 0; i < k && M; i++) { const s0 = l + cell * i + (cell - ln) / 2, s1 = s0 + ln, before = cut(M, ux, uy, s0, OWN), rest = cut(M, -ux, -uy, -s0, OWN), one = cut(rest, ux, uy, s1, OWN); if (before) S.ground(before, 'garden', -1); if (one) S.house(one, { kind: point ? 'tower' : 'slab', floors: Math.max(1, U(mix(h, 300 + r * 20 + i)) < F.cornice ? n : floorsOf(S, mix(h, 400 + r * 20 + i))), plot: -1, use: 'home' }); M = cut(rest, -ux, -uy, -s1, OWN); }
    if (M) S.ground(M, 'garden', -1);
  }
}
/** Everything on one street block. poly: its outline (the lines where private ground begins); form: see cityform.js; h: hash of the place; opt.street or poly.street: 1 for each edge that lies on a street (else all) */
export function layBlock(poly, form, h, opt = {}) {
  const out = { plots: [], houses: [], ground: [] }, F = { front: 0, side: 1, back: 0, wall: 0, cover: .3, deep: 11, court: 0, infill: 0, slab: 0, tower: 0, towerFloors: 20, floors: 2, floorsSpread: .2, floorsMax: 99, storey: 3, cornice: .3, green: .5, paved: .3, parking: .1, spread: .2, ...form }, borders = new Map();
  const S = {
    F, h, out, built: [], sides: [], border(k) { this.built.push(U(mix(k, 4)) < F.wall); return SIDE + this.built.length - 1; },
    ground(q, kind, plot) { if (area(q.p) > .05) out.ground.push({ p: q.p, kind, plot }); },
    plot(q, e, k) { const i = out.plots.length, s = edges(q, t => t === STREET), f = s.find(o => o.nx * e.nx + o.ny * e.ny > .72) || s[0]; if (!f || f.l < .8 || area(q.p) < 8) { this.ground(q, 'yard', -1); return; } out.plots.push({ p: q.p, street: s.map(o => o.i).sort((a, b) => a - b), area: area(q.p), h: k, w: reach(q, -f.ny, f.nx)[1] - reach(q, -f.ny, f.nx)[0], sides: q.t.filter(t => t >= SIDE).length }); build(this, q, f, k, i); },
    house(q, o) { const i = out.houses.length, z = o.floors * F.storey + (o.use === 'shop' || o.use === 'office' ? .9 : .4); out.houses.push({ p: q.p, floors: o.floors, height: +z.toFixed(2), plot: o.plot, kind: o.kind, use: o.use, wall: new Array(q.t.length).fill(0), gate: o.gate || 0, hole: o.hole || null }); q.t.forEach((t, k) => { const j = (k + 1) % q.t.length; let l = borders.get(t >= SIDE ? t : 'own' + o.plot); if (!l) borders.set(t >= SIDE ? t : 'own' + o.plot, l = []); l.push([i, k, q.p[2 * k], q.p[2 * k + 1], q.p[2 * j], q.p[2 * j + 1]]); }); },
    use(k, e) { const s = F.use || { home: 1 }; let x = U(mix(k, 80)), last = 'home'; for (const n in s) { last = n; if ((x -= s[n]) < 0) return n; } return last; } };
  const pieces = convex(poly, opt.street || poly.street), slab = U(mix(h, 90)) < F.slab;
  pieces.forEach((q, i) => { if (opt.use === 'open') S.ground(q, 'garden', -1); else if (slab && area(q.p) > 700) estate(S, q, mix(h, 100 + i)); else if (slab) S.ground(q, 'garden', -1); else share(S, q, mix(h, 100 + i)); });
  // which walls touch: edges of two houses on the same line that cover one another for at least a metre
  for (const l of borders.values()) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { const A = l[a], B = l[b]; if (A[0] === B[0]) continue; const dx = A[4] - A[2], dy = A[5] - A[3], n = Math.hypot(dx, dy); if (n < .3) continue; const s = (x, y) => ((x - A[2]) * dx + (y - A[3]) * dy) / n, o = (x, y) => Math.abs((x - A[2]) * dy - (y - A[3]) * dx) / n; if (o(B[2], B[3]) > .01 || o(B[4], B[5]) > .01) continue; const p = s(B[2], B[3]), q = s(B[4], B[5]); if (Math.min(n, Math.max(p, q)) - Math.max(0, Math.min(p, q)) > 1) out.houses[A[0]].wall[A[1]] = out.houses[B[0]].wall[B[1]] = 1; }
  // side walls of the front houses, for measure(): how many stand on a boundary between two plots, how many of them touch
  let side = 0, touch = 0; for (const [t, l] of borders) if (typeof t === 'number') for (const e of l) if (out.houses[e[0]].kind === 'front' || out.houses[e[0]].kind === 'tower') touch += out.houses[e[0]].wall[e[1]]; for (const p of out.plots) side += p.sides; out.sides = side; out.touching = touch; return out;
}

// ---------------------------------------------------------------- streets: a big piece of town cut into blocks
/** Cuts again and again, main streets first. order 1: the cuts of neighbours fall on one line (a grid); order 0: each piece is cut its own way (grown lanes, T-junctions). dead: the last cut does not go through */
export function blocks(poly, F, h) {
  const out = { blocks: [], streets: [] }, [q0] = convex(poly, poly.street), wild = 1 - clamp(F.order, 0, 1), t0 = (U(mix(h, 1)) - .5) * .02;
  const leaf = q => { if (area(q.p) < 60) return; const p = q.p.slice(); p.street = q.t.map(t => t === STREET ? 1 : 0); out.blocks.push(p); };
  const way = (q, nx, ny, c, w, cl, dead) => { const s = cut(cut(q, nx, ny, c + w / 2, OWN), -nx, -ny, w / 2 - c, OWN); if (!s) return; const [a, b] = reach(s, -ny, nx); out.streets.push({ p: [nx * c - ny * a, ny * c + nx * a, nx * c - ny * b, ny * c + nx * b], w, cl, area: area(s.p), dead: dead ? 1 : 0 }); };
  const rec = (q, th, k, deep) => {
    if (!q || deep > 14) { if (q) leaf(q); return; } if (wild > .3 && U(mix(k, 2)) < wild) { const [x, y] = axis(q); th = Math.atan2(y, x); }
    let c = Math.cos(th), s = Math.sin(th), [u0, u1] = reach(q, c, s), [v0, v1] = reach(q, -s, c); if (wild > .3 && v1 - v0 > (u1 - u0) * 1.05) { th += Math.PI / 2; [c, s] = [-s, c]; [u0, u1] = reach(q, c, s); [v0, v1] = reach(q, -s, c); }
    const L = u1 - u0, D = v1 - v0, nl = Math.round((L + F.wLocal) / (F.blockL + F.wLocal)), nd = Math.round((D + F.wLocal) / (F.blockW + F.wLocal)); if (nl < 2 && nd < 2) { leaf(q); return; }
    const across = nl >= 2 && (nd < 2 || L / F.blockL >= D / F.blockW), n = across ? nl : nd, size = across ? L : D, big = size > F.superL * .95, last = n === 2 && (across ? nd : nl) < 2;
    const lane = !big && last && U(mix(k, 3)) < Math.min(.85, 1.3 * F.dead + (F.wLane < F.wLocal * .75 ? .25 : 0)), w = big ? F.wMain : lane ? F.wLane : F.wLocal, turn = wild * .5 * (U(mix(k, 4)) - .5), a = (across ? th : th + Math.PI / 2) + turn, nx = Math.cos(a), ny = Math.sin(a), [r0, r1] = reach(q, nx, ny), at = r0 + (r1 - r0) * ((n >> 1) / n + wild * .3 * (U(mix(k, 5)) - .5));
    if (last && U(mix(k, 6)) < F.dead * 1.4) {   // a lane that ends: a row of plots lies across its far end
      const px = -ny, py = nx, s = U(mix(k, 7)) < .5 ? 1 : -1, e = facing(q, px * s, py * s) || facing(q, -px * s, -py * s), size = e && reach(q, e.nx, e.ny);
      if (e && size[1] - size[0] > F.plotD * 2.1) { const c = e.c - F.plotD * 1.05, end = cut(q, -e.nx, -e.ny, -c, INNER), near = cut(q, e.nx, e.ny, c, INNER); if (end && near && facing(near, -e.nx, -e.ny)) { way(near, nx, ny, at, F.wLane, 'lane', true); leaf(end); for (const p of [cut(near, nx, ny, at - F.wLane / 2, STREET), cut(near, -nx, -ny, -at - F.wLane / 2, STREET)]) if (p) leaf(p); return; } }
    }
    way(q, nx, ny, at, w, big ? 'main' : lane ? 'lane' : 'local', false); rec(cut(q, nx, ny, at - w / 2, STREET), th, mix(k, 8), deep + 1); rec(cut(q, -nx, -ny, -at - w / 2, STREET), th, mix(k, 9), deep + 1);
  };
  if (q0) rec(q0, (() => { const [x, y] = axis(q0); return Math.atan2(y, x) + t0; })(), h, 0); return out;
}
const middle = a => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length & 1 ? b[m] : (b[m - 1] + b[m]) / 2; };
/** the numbers by which town planners compare quarters, taken on the block (streets not counted). Several results can be pooled: measure([r1, r2], [p1, p2]) */
export function measure(result, poly) {
  const R = Array.isArray(result) ? result : [result], P = Array.isArray(result) ? poly : [poly]; let land = 0, built = 0, floor = 0, side = 0, touch = 0, green = 0, count = 0; const A = [], W = [], foot = [], high = [];
  R.forEach((r, i) => { land += area(P[i]); side += r.sides; touch += r.touching; for (const p of r.plots) { A.push(p.area); W.push(p.w); } for (const g of r.ground) if (g.kind === 'garden') green += area(g.p); for (const b of r.houses) { const a = area(b.p) - (b.hole ? area(b.hole) : 0); built += a; floor += a * b.floors; count++; foot.push(a); high.push(b.floors); } });
  return { cover: built / land, far: floor / land, floors: built ? floor / built : 0, touch: side ? touch / side : 0, plotArea: middle(A), plotW: middle(W), houses: count, footprint: middle(foot), open: 1 - built / land, green: green / land };
}

// ---------------------------------------------------------------- the blocks of a grown town: what its streets enclose
const toLine = (x, y, p) => { let d = 1e18, at = 0; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], k = clamp(((x - p[i]) * dx + (y - p[i + 1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), e = Math.hypot(p[i] + dx * k - x, p[i + 1] + dy * k - y); if (e < d) { d = e; at = i; } } return [d, at]; };
const within = (p, x, y, eps) => { let s = signed(p) < 0 ? -1 : 1; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], l = Math.hypot(dx, dy) || 1; if (s * (dx * (y - p[i + 1]) - dy * (x - p[i])) / l < -eps) return false; } return true; };
const inPoly = (p, x, y) => { let r = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) r = !r; return r; };
/** does the line come closer to the outline than w, or run through it? Exact for every piece of the line, however long */
function tooNear(p, l, w) {
  const n = p.length;
  for (let k = 0; k + 3 < l.length; k += 2) {
    const ax = l[k], ay = l[k + 1], bx = l[k + 2], by = l[k + 3];
    if (inPoly(p, ax, ay) || inPoly(p, bx, by)) return true;
    for (let i = 0; i < n; i += 2) {
      const cx = p[i], cy = p[i + 1], dx = p[(i + 2) % n], dy = p[(i + 3) % n], s = (u, v, x, y, z, t) => (z - x) * (v - y) - (t - y) * (u - x);
      if (s(cx, cy, ax, ay, bx, by) > 0 !== s(dx, dy, ax, ay, bx, by) > 0 && s(ax, ay, cx, cy, dx, dy) > 0 !== s(bx, by, cx, cy, dx, dy) > 0) return true;
      if (toLine(cx, cy, [ax, ay, bx, by])[0] < w || toLine(ax, ay, [cx, cy, dx, dy])[0] < w || toLine(bx, by, [cx, cy, dx, dy])[0] < w) return true;
    }
  }
  return false;
}
/** points that lie within tol of the line through what is kept are left out, so that a gently bent street does not cut its block to shreds */
function straighten(p, tol) {
  const n = p.length / 2; if (n <= 3) return p; const keep = new Uint8Array(n); let far = 0, best = -1; for (let i = 1; i < n; i++) { const d = Math.hypot(p[2 * i] - p[0], p[2 * i + 1] - p[1]); if (d > best) { best = d; far = i; } } keep[0] = keep[far] = 1;
  const part = (a, b) => { let worst = tol, at = -1; const ax = p[2 * a], ay = p[2 * a + 1], bx = p[2 * (b % n)], by = p[2 * (b % n) + 1]; for (let i = a + 1; i < b; i++) { const d = toLine(p[2 * i], p[2 * i + 1], [ax, ay, bx, by])[0]; if (d > worst) { worst = d; at = i; } } if (at >= 0) { keep[at] = 1; part(a, at); part(at, b); } };
  part(0, far); part(far, n); const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[2 * i], p[2 * i + 1]); return o;
}
/** the closed blocks of a net of lines { a, b (names of its end points), p: [x0, y0, ...] }: [{ p: outline along the middles of the streets, lines: their indices }]. Dead ends are left out of the outlines */
export function faces(lines) {
  const at = new Map(), E = []; lines.forEach((l, i) => { if (l.a === l.b || l.p.length < 4) return; const e = { i, a: l.a, b: l.b, p: Array.from(l.p), dead: false }; E.push(e); for (const n of [l.a, l.b]) { let k = at.get(n); if (!k) at.set(n, k = []); k.push(e); } });
  const todo = [...at.keys()]; while (todo.length) { const n = todo.pop(), live = at.get(n).filter(e => !e.dead); if (live.length === 1) { const e = live[0]; e.dead = true; todo.push(e.a === n ? e.b : e.a); } }
  // the two ways along every street, round each end point sorted by direction
  const H = []; for (const e of E) { if (e.dead) continue; const back = []; for (let k = e.p.length - 2; k >= 0; k -= 2) back.push(e.p[k], e.p[k + 1]); const f = { from: e.a, to: e.b, p: e.p, i: e.i }, g = { from: e.b, to: e.a, p: back, i: e.i }; f.twin = g; g.twin = f; H.push(f, g); }
  const out = new Map(); for (const h of H) { h.angle = Math.atan2(h.p[3] - h.p[1], h.p[2] - h.p[0]); let k = out.get(h.from); if (!k) out.set(h.from, k = []); k.push(h); }
  for (const k of out.values()) k.sort((a, b) => a.angle - b.angle || a.p[2] - b.p[2] || a.p[3] - b.p[3]);
  const done = new Set(), faces = [];
  for (const h0 of H) {
    if (done.has(h0)) continue; const p = [], used = []; let h = h0, n = 0;
    while (!done.has(h) && n++ < 200) { done.add(h); for (let k = 0; k + 2 < h.p.length; k += 2) p.push(h.p[k], h.p[k + 1]); used.push(h.i); const k = out.get(h.to), i = k.indexOf(h.twin); h = k[(i + k.length - 1) % k.length]; }
    if (h !== h0 || p.length < 6 || signed(p) <= 60) continue;   // the outer side of a net turns the other way
    let low = 0; for (let i = 2; i < p.length; i += 2) if (p[i] < p[low] || p[i] === p[low] && p[i + 1] < p[low + 1]) low = i; faces.push({ p: p.slice(low).concat(p.slice(0, low)), lines: used });   // the same start, wherever the walk began
  }
  return faces;
}
/** Houses of a grown town by the rules. lines: streets as townplan.js gives them; box: [x0, y0, x1, y1], houses with their middle in it are returned; seed: number of this part of the world;
 *  formAt(x, y, h) -> form of cityform.js; half(line, form) -> half the width between the plots of its two sides, m. Returns [{ p, floors, height, kind, use, hole, x, y, a, w, d, h, row, side, sb, cl, line }] */
export function layTown(lines, box, seed, formAt, half) {
  const out = [];
  for (const f of faces(lines)) {
    const P = f.p; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, cx = 0, cy = 0; for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); cx += P[i] * 2 / P.length; cy += P[i + 1] * 2 / P.length; }
    if (x1 < box[0] || y1 < box[1] || x0 >= box[2] || y0 >= box[3] || x1 - x0 > 900 || y1 - y0 > 900) continue;   // wider than that is open land, not a block
    const h = hash(Math.round(cx), Math.round(cy), seed, 17), F = formAt(cx, cy, h), wide = new Map() /* for this block alone: a width taken over from a neighbour would depend on what was asked first */, W = i => { let w = wide.get(i); if (w === undefined) wide.set(i, w = half(lines[i], F)); return w; };
    // every street that runs past the block, the dead ends inside it too
    const near = []; lines.forEach((l, i) => { const p = l.p; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let k = 0; k < p.length; k += 2) { a = Math.min(a, p[k]); c = Math.max(c, p[k]); b = Math.min(b, p[k + 1]); d = Math.max(d, p[k + 1]); } if (c > x0 - 15 && a < x1 + 15 && d > y0 - 15 && b < y1 + 15) near.push(i); });
    const edge = straighten(P, 2.5);
    convex(edge).forEach((q, n) => {
      // step back from the streets: every outer edge of the piece by half the width of the street it follows
      let s = q; for (const e of edges(q, t => t === STREET)) { const mx = (q.p[2 * e.i] + q.p[(2 * e.i + 2) % q.p.length]) / 2, my = (q.p[2 * e.i + 1] + q.p[(2 * e.i + 3) % q.p.length]) / 2; let best = 1e9, w = 4; for (const i of f.lines) { const d = toLine(mx, my, lines[i].p)[0]; if (d < best) { best = d; w = W(i); } } s = cut(s, e.nx, e.ny, e.c - w, STREET); if (!s) return; }
      if (area(s.p) < 60) return; const r = layBlock(s.p, F, hash(h, n, 5), { street: s.t.map(t => t === STREET ? 1 : 0) });
      r.houses.forEach((o, k) => {
        const p = o.p, m = p.length / 2; let x = 0, y = 0; for (let i = 0; i < m; i++) { x += p[2 * i] / m; y += p[2 * i + 1] / m; }
        if (!(x >= box[0] && y >= box[1] && x < box[2] && y < box[3])) return;
        // no house on a street: straightened outlines and dead ends are checked against the true lines
        for (const i of near) if (tooNear(p, lines[i].p, W(i) - .3)) return;
        let best = 1e9, li = f.lines[0], seg = 0; for (const i of near) { const [d, j] = toLine(x, y, lines[i].p); if (d < best) { best = d; li = i; seg = j; } }
        const l = lines[li].p, ex = l[seg + 2] - l[seg], ey = l[seg + 3] - l[seg + 1], a = Math.atan2(ey, ex), c = Math.cos(a), sn = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < p.length; i += 2) { const u = (p[i] - x) * c + (p[i + 1] - y) * sn, v = (p[i + 1] - y) * c - (p[i] - x) * sn; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
        // the rectangle that stands for this house where only a rectangle is understood: of its area and frontage, shrunk until it lies inside the outline
        let w = u1 - u0, d = Math.min(area(p) / (w || 1), v1 - v0), ok = false; for (let t = 0; t < 14 && !ok; t++) { ok = [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => within(p, x + i * w / 2 * c - j * d / 2 * sn, y + i * w / 2 * sn + j * d / 2 * c, .002)); if (!ok) { w *= .93; d *= .93; } }
        if (!ok || w < 2 || d < 2) return;
        out.push({ x, y, a, w, d, h: hash(h, n, k, 9), row: o.kind === 'front' || o.kind === 'tower' || o.kind === 'slab' ? 0 : 1, side: (x - l[seg]) * -ey + (y - l[seg + 1]) * ex < 0 ? -1 : 1, sb: W(li) + F.front, cl: lines[li].cl, line: li, p, floors: o.floors, height: o.height, kind: o.kind, use: o.use, hole: o.hole });
      });
    });
  }
  return out;
}
