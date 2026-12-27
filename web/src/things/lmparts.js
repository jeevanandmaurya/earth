// The few parts every landmark is made of, and how a list of them becomes a mesh (near) or thin records (far): block, gable hall, dome, spire, minaret,
// stepped tower, colonnade, stupa, pagoda roof, arch. A part is [op, x, y, z, ...]: x along the length of the building, y across, z up, metres.
import { SHAPE } from '../thin.js';
const W3 = [255, 255, 255], GLASS = 3, TINT = 1, DARK = '#1b1f26';
/** colour 'w' is the wall of this very building (taken from the instance), anything else a hex colour */
export const box = (x, y, z, a, b, h, c = 'w') => ['box', x, y, z, a, b, h, c];
/** walls h high, over them a roof that rises by `rise`, its ridge along x; hip: the ends slope too */
export const hall = (x, y, z, a, b, h, rise, roof, c = 'w', hip = 0, turn = 0) => ['hall', x, y, z, a, b, h, c, rise, roof, hip, turn]; // turn: the ridge along y; a is then still its length
export const cyl = (x, y, z, d0, d1, h, c = 'w', n = 10) => ['cyl', x, y, z, d0, d1, h, c, n];
/** a pointed roof on a square: spire, pyramid */
export const pyr = (x, y, z, a, b, h, c) => ['pyr', x, y, z, a, b, h, c];
/** radius of a dome by height, both as parts of its width and height */
const PROF = { half: [[1, 0], [.96, .3], [.83, .57], [.56, .83], [.25, .97], [0, 1]], onion: [[.72, 0], [1, .2], [.97, .38], [.72, .56], [.34, .73], [.1, .86], [0, 1]], point: [[1, 0], [.95, .25], [.78, .52], [.5, .76], [.22, .9], [0, 1]], bell: [[1, 0], [.82, .1], [.74, .45], [.66, .68], [.42, .86], [0, 1]], shikhara: [[1, 0], [.97, .2], [.86, .45], [.66, .68], [.42, .84], [.34, .88], [.42, .93], [0, 1]], flat: [[1, 0], [.9, .45], [.62, .78], [.3, .95], [0, 1]] };
export const dome = (x, y, z, d, h, c, prof = 'half', n = 12) => ['dome', x, y, z, d, d, h, c, prof, n];
/** a roof of an East Asian hall or one tier of a pagoda: wide eaves that lift, a steeper top */
export const eave = (x, y, z, a, b, h, c) => ['eave', x, y, z, a, b, h, c];
export const cols = (x, y, z, a, b, h, n, c = 'w') => ['cols', x, y, z, a, b, h, c, n];
/** a wall with a round-headed opening along x (turn = 1: along y): a long, b thick */
export const arch = (x, y, z, a, b, h, ow, oh, c = 'w', turn = 0) => ['arch', x, y, z, a, b, h, c, ow, oh, turn];
export const bar = (p, q, r0, r1, c, n = 4) => ['bar', ...p, ...q, r0, r1, c, n];
/** a dark window or door on a face of a wall: face 0 +x, 1 +y, 2 -x, 3 -y; point: a round or pointed head */
export const win = (x, y, z, w, h, face, point = 0, c = DARK) => ['win', x, y, z, w, h, face, c, point];
export const wins = (x0, x1, y, z, w, h, n, face, point = 1) => Array.from({ length: n }, (_, i) => win(x0 + (x1 - x0) * (i + .5) / n, y, z, w, h, face, point));
export const both = (x0, x1, y, z, w, h, n, point = 1) => [...wins(x0, x1, y, z, w, h, n, 1, point), ...wins(x0, x1, -y, z, w, h, n, 3, point)];
/** a minaret: shaft, balcony, a top (cone, onion or square lantern) */
export function minaret(x, y, h, d, c, top, cap = 'cone', square = 0) {
  const s = square ? [box(x, y, -2, d, d, h * .8 + 2, c), box(x, y, h * .8, d * .55, d * .55, h * .12, c), dome(x, y, h * .92, d * .45, h * .08, top, 'onion', 8)] : [cyl(x, y, -2, d * 1.08, d * .82, h * .76 + 2, c, 8), cyl(x, y, h * .62, d * 1.6, d * 1.6, h * .04, c, 8), cyl(x, y, h * .66, d * .66, d * .6, h * .16, c, 8)];
  if (!square) s.push(cap === 'onion' ? dome(x, y, h * .82, d, h * .18, top, 'onion', 8) : cyl(x, y, h * .82, d * .82, 0, h * .18, top, 8)); return s;
}
/** a stupa: square steps, a bell or dome, a spire of rings */
export function stupa(x, y, base, h, c, gold, prof = 'bell') { return [box(x, y, -2, base, base, h * .1 + 2, c), box(x, y, h * .1, base * .8, base * .8, h * .08, c), dome(x, y, h * .18, base * .66, h * .34, c, prof), box(x, y, h * .52, base * .2, base * .2, h * .08, gold), cyl(x, y, h * .6, base * .16, 0, h * .4, gold, 8)]; }
/** storeys under eaves, each smaller than the one below */
export function pagoda(x, y, z, a, b, h, tiers, wall, roof, shrink = .5) { const o = [], t = h / (tiers + .35); for (let i = 0; i < tiers; i++) { const k = 1 - shrink * i / Math.max(1, tiers); o.push(box(x, y, z + i * t, a * .62 * k, b * .62 * k, t * .66, wall), eave(x, y, z + i * t + t * .62, a * k, b * k, t * .46, roof)); } o.push(cyl(x, y, z + tiers * t, Math.min(a, b) * .06, 0, t * .35, roof, 5)); return o; }
// ---------------------------------------------------------------- near: a mesh
const tintOf = c => c === 'w' ? [W3, TINT] : [c, 0];
/** puts the parts into a Mesh of props.js */
export function mesh(m, parts) {
  for (const p of parts) {
    const [op, x, y, z] = p;
    if (op === 'box') { const [, , , , a, b, h, c] = p, [col, mat] = tintOf(c); m.box(x - a / 2, x + a / 2, y - b / 2, y + b / 2, z, z + h, col, mat, true); }
    else if (op === 'hall') { const [, , , , a, b, h, c, rise, roof, hip, turn] = p, [col, mat] = tintOf(c), [rc, rm] = tintOf(roof), e = z + h, t = e + rise, in_ = hip ? Math.min(a / 2, b / 2) : 0, o = .35, zo = e - (rise ? o * rise / (b / 2) : 0), g = hip ? o : .2, T = (u, v, w) => turn ? [x - v, y + u, w] : [x + u, y + v, w], A = a / 2, B = b / 2;
      if (turn) m.box(x - B, x + B, y - A, y + A, z, e, col, mat, true); else m.box(x - A, x + A, y - B, y + B, z, e, col, mat, true);
      for (const s of [1, -1]) m.quad(T(-s * (A + g), -s * (B + o), zo), T(s * (A + g), -s * (B + o), zo), T(s * (A - in_ + (hip ? 0 : .2)), 0, t), T(-s * (A - in_ + (hip ? 0 : .2)), 0, t), rc, rm);
      for (const s of [1, -1]) m.tri(T(s * A, -s * B, e), T(s * A, s * B, e), T(s * (A - in_), 0, t), hip ? rc : col, hip ? rm : mat); }
    else if (op === 'cyl') { const [, , , , d0, d1, h, c, n] = p, [col, mat] = tintOf(c); m.rod([x, y, z], [x, y, z + h], d0 / 2, d1 / 2, n, col, mat, d1 > 0); }
    else if (op === 'pyr') { const [, , , , a, b, h, c] = p, [col, mat] = tintOf(c), P = [[x - a / 2, y - b / 2, z], [x + a / 2, y - b / 2, z], [x + a / 2, y + b / 2, z], [x - a / 2, y + b / 2, z]]; for (let i = 0; i < 4; i++) m.tri(P[i], P[(i + 1) % 4], [x, y, z + h], col, mat); }
    else if (op === 'dome') { const [, , , , d, , h, c, prof, n] = p, [col, mat] = tintOf(c), P = PROF[prof]; for (let i = 1; i < P.length; i++) m.rod([x, y, z + P[i - 1][1] * h], [x, y, z + P[i][1] * h], P[i - 1][0] * d / 2, Math.max(.02, P[i][0] * d / 2), n, col, mat, false); }
    else if (op === 'eave') { const [, , , , a, b, h, c] = p, [col, mat] = tintOf(c), ring = (k, l, zz) => [[x - a * k / 2, y - b * l / 2, zz], [x + a * k / 2, y - b * l / 2, zz], [x + a * k / 2, y + b * l / 2, zz], [x - a * k / 2, y + b * l / 2, zz]], A = ring(1, 1, z), B = ring(.7, .62, z + h * .28), C = ring(Math.max(.3, 1 - b / a * .72), .04, z + h);
      for (const [P, Q] of [[A, B], [B, C]]) for (let i = 0; i < 4; i++) m.quad(P[i], P[(i + 1) % 4], Q[(i + 1) % 4], Q[i], col, mat); m.quad(A[3], A[2], A[1], A[0], '#4a3a30'); }
    else if (op === 'cols') { const [, , , , a, b, h, c, n] = p, [col, mat] = tintOf(c), r = Math.min(h * .06, a / n * .24); for (const s of b > r * 4 ? [-1, 1] : [0]) for (let i = 0; i < n; i++) { const X = x - a / 2 + r + (a - 2 * r) * (n > 1 ? i / (n - 1) : .5); m.rod([X, y + s * (b / 2 - r), z], [X, y + s * (b / 2 - r), z + h], r, r * .85, 7, col, mat, false); } }
    else if (op === 'arch') { const [, , , , a, b, h, c, ow, oh, turn] = p, [col, mat] = tintOf(c), R = ow / 2, sp = z + Math.max(0, oh - R), T = (u, v, w) => turn ? [x - v, y + u, w] : [x + u, y + v, w], solid = (u0, u1, z0, z1) => { const q = turn ? [x - b / 2, x + b / 2, y + u0, y + u1] : [x + u0, x + u1, y - b / 2, y + b / 2]; m.box(q[0], q[1], q[2], q[3], z0, z1, col, mat, true); };
      solid(-a / 2, -R, z, z + h); solid(R, a / 2, z, z + h); solid(-R, R, z + oh, z + h); const N = 5; for (let i = 0; i < N; i++) { const t0 = i / N * Math.PI, t1 = (i + 1) / N * Math.PI, P = t => [-R * Math.cos(t), sp + R * Math.sin(t)], [u0, w0] = P(t0), [u1, w1] = P(t1); for (const s of [-1, 1]) { const v = s * b / 2, Q = [T(u0, v, w0), T(u1, v, w1), T(u1, v, z + oh), T(u0, v, z + oh)]; s < 0 ? m.quad(...Q, col, mat) : m.quad(Q[1], Q[0], Q[3], Q[2], col, mat); } m.quad(T(u1, -b / 2, w1), T(u0, -b / 2, w0), T(u0, b / 2, w0), T(u1, b / 2, w1), col, mat); } }
    else if (op === 'quad') { const [col, mat] = tintOf(p[5]); m.quad(p[1], p[2], p[3], p[4], col, mat); m.quad(p[4], p[3], p[2], p[1], col, mat); }
    else if (op === 'bar') { const [, x0, y0, z0, x1, y1, z1, r0, r1, c, n] = p, [col, mat] = tintOf(c); m.rod([x0, y0, z0], [x1, y1, z1], r0, r1, n, col, mat, false); }
    else if (op === 'win') { const [, , , , w, h, face, c, point] = p, n = [[1, 0], [0, 1], [-1, 0], [0, -1]][face], t = [-n[1], n[0]], P = (u, v) => [x + n[0] * .07 + t[0] * u, y + n[1] * .07 + t[1] * u, z + v], top = point ? h - w * .5 : h; m.quad(P(-w / 2, 0), P(w / 2, 0), P(w / 2, top), P(-w / 2, top), c, GLASS); if (point) m.tri(P(-w / 2, top), P(w / 2, top), P(0, h), c, GLASS); }
  }
  return m;
}
// ---------------------------------------------------------------- far: thin records (thin.js)
/** what each part that can be seen from kilometres away looks like there: [shape, x, y, z, width, depth, height, roof colour, wall colour, turned by a quarter] */
export function thin(parts) {
  const o = [], add = (s, x, y, z, a, b, h, roof, wall, turn = 0) => { if (h + Math.min(0, z) < 2.6) return; if (s <= SHAPE.hip) { a = Math.max(a, 2.4); b = Math.max(b, 2.4); } /* nothing that would not be seen */ const n = s <= SHAPE.hip ? Math.ceil(Math.max(a, b) / 130) : 1, t = turn * Math.PI / 2 + (b > a ? Math.PI / 2 : 0), l = Math.max(a, b) / n; // no walls longer than a large house's: a palace is several records
    for (let i = 0; i < n; i++) { const u = (i + .5) * l - n * l / 2; o.push([s, x + Math.cos(t) * u, y + Math.sin(t) * u, Math.max(0, z), n > 1 && a >= b ? l : a, n > 1 && b > a ? l : b, h + Math.min(0, z), roof, wall, turn]); } };
  for (const p of parts) {
    const [op, x, y, z, a, b, h, c] = p; if (op === 'win') continue;
    if (op === 'quad') { const [p0, p1, p2, p3] = p.slice(1, 5), w = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), lo = Math.min(p0[2], p1[2], p2[2], p3[2]); add(SHAPE.box, (p0[0] + p1[0] + p2[0] + p3[0]) / 4, (p0[1] + p1[1] + p2[1] + p3[1]) / 4, lo, w, 2.5, Math.max(p0[2], p1[2], p2[2], p3[2]) - lo, p[5], p[5], Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) / (Math.PI / 2)); continue; } // turned by any angle: quarters of a circle
    if (op === 'box' || op === 'arch') add(SHAPE.box, x, y, z, op === 'arch' && p[10] ? b : a, op === 'arch' && p[10] ? a : b, h, c, c);
    else if (op === 'hall') add(p[10] ? SHAPE.hip : SHAPE.gable, x, y, z, a, b, h + p[8], p[9], c, p[11] ? 1 : 0);
    else if (op === 'cyl') add(b ? SHAPE.box : SHAPE.dome, x, y, z, Math.max(a, b) * .9, Math.max(a, b) * .9, h, c, c);
    else if (op === 'pyr') add(SHAPE.dome, x, y, z, a * .9, b * .9, h, c, c);
    else if (op === 'dome') add(SHAPE.dome, x, y, z, a, b, h, c, c);
    else if (op === 'eave') add(SHAPE.hip, x, y, z, a * .85, b * .85, h, c, c);
    else if (op === 'cols') add(SHAPE.box, x, y, z, a, b * .7 || 1, h, c, c);
    else if (op === 'bar') { const [, x0, y0, z0, x1, y1, z1, r0, r1, col] = p, dz = Math.abs(z1 - z0); if (dz > Math.hypot(x1 - x0, y1 - y0) * .8) add(SHAPE.line, (x0 + x1) / 2, (y0 + y1) / 2, Math.min(z0, z1), r0 + r1, r0 + r1, dz, col, col); }
  }
  return o;
}
/** the box round all parts: [x0, x1, y0, y1, z1] (tests; windows left out) */
export function bounds(parts) {
  const o = [1e9, -1e9, 1e9, -1e9, 0], put = (x, y, z) => { o[0] = Math.min(o[0], x); o[1] = Math.max(o[1], x); o[2] = Math.min(o[2], y); o[3] = Math.max(o[3], y); o[4] = Math.max(o[4], z); };
  for (const p of parts) { if (p[0] === 'bar') { put(p[1], p[2], p[3]); put(p[4], p[5], p[6]); continue; } if (p[0] === 'win') continue; if (p[0] === 'quad') { for (let i = 1; i < 5; i++) put(...p[i]); continue; } const [op, x, y, z, a, b, h] = p, turn = op === 'hall' ? p[11] : op === 'arch' ? p[10] : 0, d = Math.max(a, b), A = op === 'cyl' ? d : turn ? b : a, B = op === 'cyl' ? d : turn ? a : b, up = op === 'hall' ? h + p[8] : h; put(x - A / 2, y - B / 2, z + up); put(x + A / 2, y + B / 2, z + up); }
  return o;
}
