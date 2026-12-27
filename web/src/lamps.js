// Light on the ground at night. It comes from lamps that stand there and from the houses beside them, never from the ground itself: no street, no house, no light.
// How much light people use is a fact of the place (assets/light.bin): a satellite's picture of the night measured once against the map of towns, 1 being Berlin or London.
import { clamp, hash } from './math.js';
const W = 512, H = 256;
export const SIDE = 129, TOP = 1.6, REACH = 45; // points along a piece; the strongest light a byte can say (1: right under a lamp); metres a lamp is felt
/** light of streets spread over all the ground of a town, as the finer pieces have it on average (tests/lamps.test.mjs) */
export const SPREAD = .16;
export class Light {
  constructor(q) { this.q = q; }
  /** light used for each built-up place, 0.05..4 */
  at(lat, lon) { const x = (lon + 180) / 360 * W - .5, y = clamp((90 - lat) / 180 * H - .5, 0, H - 1.001), a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, g = (i, j) => this.q[j * W + ((i % W) + W) % W] / 255, s = (g(a, b) * (1 - u) + g(a + 1, b) * u) * (1 - v) + (g(a, b + 1) * (1 - u) + g(a + 1, b + 1) * u) * v; return Math.max(.02, s * s * 4); }
}
/** share of the streets whose lamps burn; rank: 2 and more main roads, 1 streets, 0 lanes, which have none */
export const burning = (rank, light) => rank < 1 ? 0 : clamp(light * (rank > 1 ? 4 : 1.6), 0, 1);
/** does this street have light? The same answer for its lamps, its surface and the ground beside it */
export const lit = (id, rank, light) => (hash(id | 0, 77) & 0xffff) / 65536 < burning(rank, light);
/** where much light is used the lamps are stronger too */
export const power = light => Math.sqrt(clamp(light, .6, 4));
/** light of one lamp h metres high at the squared distance r2. soft: metres between the points it is asked for; the light is spread over them and none is lost */
export function fall(r2, h, soft = 0) { const k = h * h + soft * soft / 4, q = r2 + k; return h * h * Math.sqrt(k) / (q * Math.sqrt(q)); }
/** light of a row of lamps `step` metres apart, `along` metres down the street and `off` metres beside the row */
export function row(along, off, step, h, soft) { let e = 0; const p = along - Math.floor(along / step) * step; for (let k = -2; k < 4; k++) { const d = p - k * step; e += fall(d * d + off * off, h, soft); } return e; }
/** how white the lamps of a country are: 0 orange sodium, 1 white */
export const white = hex => { const b = parseInt(hex.slice(5, 7), 16) / 255; return clamp((Math.pow(b, 2.2) - .08) / .68, 0, 1); };
/** adds single lamps [east, north, ...] to a grid of SIDE x SIDE points. to(e, n): place in the piece, 0..64; cell: metres between points */
export function pools(E, list, to, cell, h) {
  const o = to(0, 0), a = to(10, 0), b = to(0, 10), ax = (a[0] - o[0]) / 5, ay = (a[1] - o[1]) / 5, bx = (b[0] - o[0]) / 5, by = (b[1] - o[1]) / 5, det = ax * by - bx * ay, R = REACH / cell * 1.3;
  for (let q = 0; q < list.length; q += 2) { const c = to(list[q], list[q + 1]), cx = c[0] * 2, cy = c[1] * 2; for (let j = Math.max(0, Math.ceil(cy - R)), j1 = Math.min(SIDE - 1, Math.floor(cy + R)); j <= j1; j++) for (let i = Math.max(0, Math.ceil(cx - R)), i1 = Math.min(SIDE - 1, Math.floor(cx + R)); i <= i1; i++) { const x = i - cx, y = j - cy, e = (x * by - y * bx) / det, n = (y * ax - x * ay) / det, r2 = e * e + n * n, w = 1 - r2 / (REACH * REACH); if (w > 0) E[j * SIDE + i] += fall(r2, h, cell) * w * w; } }
}
