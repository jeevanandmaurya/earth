// Planet maths. Everything geographic is double precision, metres, Earth-centred:
// x -> (0N,0E), y -> (0N,90E), z -> north pole. Only camera-relative numbers go to the GPU.
export const A = 6378137, B = 6356752.314245, A2 = A * A, B2 = B * B, RAD = Math.PI / 180, DEG = 180 / Math.PI;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const normal = (lat, lon) => { const c = Math.cos(lat * RAD); return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)]; };
/** surface normal + height above the WGS84 ellipsoid -> position */
export function place(n, h = 0) { const w = 1 / Math.sqrt(A2 * (n[0] * n[0] + n[1] * n[1]) + B2 * n[2] * n[2]); return [n[0] * (A2 * w + h), n[1] * (A2 * w + h), n[2] * (B2 * w + h)]; }
export const toECEF = (lat, lon, h = 0) => place(normal(lat, lon), h);
export function toGeo(p) { // Bowring, a few iterations: sub-millimetre anywhere near the surface
  const r = Math.hypot(p[0], p[1]), lon = Math.atan2(p[1], p[0]), e2 = 1 - B2 / A2; let lat = Math.atan2(p[2], r * (1 - e2)), h = 0;
  for (let i = 0; i < 5; i++) { const s = Math.sin(lat), c = Math.cos(lat), N = A / Math.sqrt(1 - e2 * s * s); h = r * c + p[2] * s - A2 / N; lat = Math.atan2(p[2], r * (1 - e2 * N / (N + h))); }
  return { lat: lat * DEG, lon: lon * DEG, h };
}
export function enu(lat, lon) { const u = normal(lat, lon), so = Math.sin(lon * RAD), co = Math.cos(lon * RAD), e = [-so, co, 0]; return { e, n: cross(u, e), u }; }
// ---- cube sphere: 6 faces, equal-angle mapping, quadtree address (face, level, x, y)
export const FACES = [ // [axis, right, up]
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [-1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
const Q = Math.PI / 4;
export function faceDir(f, u, v) { // u, v in -1..1
  const F = FACES[f], a = Math.tan(u * Q), b = Math.tan(v * Q), l = 1 / Math.sqrt(1 + a * a + b * b);
  return [(F[0][0] + F[1][0] * a + F[2][0] * b) * l, (F[0][1] + F[1][1] * a + F[2][1] * b) * l, (F[0][2] + F[1][2] * a + F[2][2] * b) * l];
}
/** the same for a row of n points: TA: tan(u Q) of each, b: tan(v Q) of the row -> x, y, z after each other in out from o on */
export function faceRow(f, TA, b, n, out, o) { const F = FACES[f], x0 = F[0][0] + F[2][0] * b, y0 = F[0][1] + F[2][1] * b, z0 = F[0][2] + F[2][2] * b, x1 = F[1][0], y1 = F[1][1], z1 = F[1][2], bb = b * b; for (let i = 0; i < n; i++, o += 3) { const a = TA[i], l = 1 / Math.sqrt(1 + a * a + bb); out[o] = (x0 + x1 * a) * l; out[o + 1] = (y0 + y1 * a) * l; out[o + 2] = (z0 + z1 * a) * l; } }
export const tanQ = u => Math.tan(u * Q);
export function dirFace(d) { let f = 0, m = -2; for (let i = 0; i < 6; i++) { const k = dot(d, FACES[i][0]); if (k > m) { m = k; f = i; } } return [f, Math.atan(dot(d, FACES[f][1]) / m) / Q, Math.atan(dot(d, FACES[f][2]) / m) / Q]; }
// ---- hashing: stable on every machine
export const hash = (a, b = 0, c = 0, d = 0) => { let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791) ^ Math.imul(d | 0, 1640531513); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return (h ^ (h >>> 15)) >>> 0; };
/** '18 10 7 ...' as parts of 1 */
export const percent = s => s.split(' ').map(v => v / 100);
/** number k of what a hash holds, 0..1 */
export const part = (h, k) => (hash(h, k) & 0xffff) / 65536;
export const rng = seed => { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// ---- outlines on the ground: corners [east, north]
/** corners of a rectangle w x d around x, y; a: direction of w; more: metres wider on every side */
export const rect = (x, y, a, w, d, more = 0) => { const c = Math.cos(a), s = Math.sin(a), u = w / 2 + more, v = d / 2 + more; return [[x - u * c + v * s, y - u * s - v * c], [x + u * c + v * s, y + u * s - v * c], [x + u * c - v * s, y + u * s + v * c], [x - u * c - v * s, y - u * s + v * c]]; };
/** does an outline touch one of those already taken? Judged by boxes turned like the outlines */
export const meets = (held, R) => held.some(H => !apart(H, R));
const apart = (A, B) => { if (A.length === 4 && B.length === 4) { /* two four-cornered outlines whose upright boxes do not touch are apart */ const a = A[0], b = A[1], c = A[2], d = A[3], e = B[0], f = B[1], g = B[2], h = B[3]; for (let k = 0; k < 2; k++) if (Math.max(a[k], b[k], c[k], d[k]) + 1e-6 < Math.min(e[k], f[k], g[k], h[k]) || Math.max(e[k], f[k], g[k], h[k]) + 1e-6 < Math.min(a[k], b[k], c[k], d[k])) return true; }
  const na = A.length, nb = B.length; for (let i = 0; i < na + nb; i++) { const P = i < na ? A : B, k = i < na ? i : i - na, p = P[k], q = P[k + 1 === P.length ? 0 : k + 1], x = q[1] - p[1], y = p[0] - q[0]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let j = 0; j < na; j++) { const v = A[j], d = v[0] * x + v[1] * y; if (d < a0) a0 = d; if (d > a1) a1 = d; } for (let j = 0; j < nb; j++) { const v = B[j], d = v[0] * x + v[1] * y; if (d < b0) b0 = d; if (d > b1) b1 = d; } if (a1 < b0 || b1 < a0) return true; } return false; };
// ---- matrices (column major, float)
/** the least distance (m) of the eye from the point it turns around */
export const CLOSE = 1.5;
/** for tests: set `of` to {} and it counts, by family, [asked for by the numbers, found room] */
export const tally = { of: null, add(k, ask, got) { const o = this.of[k] ||= [0, 0]; o[0] += ask; o[1] += got; } };
export function perspective(fy, asp) { const f = 1 / Math.tan(fy / 2); return [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, 0, -1, 0, 0, -1, 0]; } // depth is written logarithmically in the shader
export const viewMatrix = (r, u, b) => [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, 0, 0, 0, 1];
export function mul(a, b) { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3]; return o; }
