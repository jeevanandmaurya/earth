// The thin version of things. Nothing disappears with distance: where the near shape of a thing ends, a box, a crown or a line of the same size and colours has
// already begun. 16 bytes each, written by the workers (things.js), drawn all at once by far.js. Every list is ranked: any first part of it is an even thinning.
import { clamp } from './math.js';
/** what a thing can look like from far away; shaders/far.js draws them. box: flat roof. gable, hip: the ridge runs along the width. round, cone, umbrella: crowns. line: a pole, never thinner than a pixel. dome: half a ball on the ground */
export const SHAPE = { box: 0, gable: 1, hip: 2, round: 3, cone: 4, umbrella: 5, line: 6, dome: 7 };
/** metres (times the reach of the quality) from which it is drawn; the near shape ends there. Number 7: where the picture of a tree of this height ends */
export const FROM = [0, 150, 250, 420, 700, 950, 1600], TREE = 7;
/** how it takes the light: 0 plain, 1 smooth (glass, metal, paint) */
export const LOOK = { plain: 0, smooth: 1 };
/** crowns: how the year treats their leaves. 0: a = colour of the leaf, b = colour of the ground there, which carries the season. Else a = leaf, b = leaf in autumn, and the shader knows the day */
export const SEASON = { evergreen: 1, cold_deciduous: 2, dry_deciduous: 3, brief_dry_deciduous: 4 };
/** records a piece: beyond it the last in rank are left out and those that stay grow wider, so as much ground is covered as before */
export const MOST = 2600;
export const RECORD = 4, WIDE = 500, HIGH = 1000; // words a record; the largest width and height in metres
const up5 = v => Math.round(clamp(v, 0, 1) ** (1 / 2.2) * 31), up6 = v => Math.round(clamp(v, 0, 1) ** (1 / 2.2) * 63);
/** linear [r, g, b] -> 5, 6, 5 bits */
export const pack565 = c => up5(c[0]) << 11 | up6(c[1]) << 5 | up5(c[2]);
const root = (v, m) => clamp(Math.round(Math.sqrt(Math.max(v, 0) / m) * 255), 1, 255);
/** the largest FROM that is not beyond the reach of the near shape */
export const from = reach => { let k = 0; while (k + 1 < FROM.length && FROM[k + 1] <= reach) k++; return k; };
export class Thin {
  /** F: plane of the piece (frame() in street.js) */
  constructor(F) { this.F = F; this.half = F.size * .8; this.a = []; this.n = 0; }
  /** p: place on the ground, relative to the centre of the piece, as F.at() gives it. yaw: of its width, from east to north. w, d, h: metres. a: colour of roof or leaf, b: of wall, trunk or (trees) the ground there; linear or packed.
   *  o: { lift: metres above the ground, from: number in FROM, look, rank: 0 (first to be kept) .. 1, seed, season: crowns only, SEASON } */
  put(shape, p, yaw, w, d, h, a, b, o = NONE) {
    const { e, n, up } = this.F, E = p[0] * e[0] + p[1] * e[1], N = p[0] * n[0] + p[1] * n[1] + p[2] * n[2]; if (Math.abs(E) > this.half || Math.abs(N) > this.half) return;
    this.a.push(o.rank ?? .5, E, N, p[0] * up[0] + p[1] * up[1] + p[2] * up[2] + (o.lift || 0), shape | (o.from || 0) << 5, shape > 2 && shape < 6 ? (o.season || 0) / 256 * 6.283185307 : yaw, w, d, h, a.length ? pack565(a) : a, b.length ? pack565(b) : b, (o.look || 0) | (o.seed || 0) << 1 & 255); this.n++;
  }
  done() {
    const { a: A, half, F } = this; let n = this.n; if (!n) return null; const K = 12, order = new Uint32Array(n).map((_, i) => i).sort((x, y) => A[x * K] - A[y * K] || x - y), wider = [1, 1], kind = q => A[q + 8] > 40 ? 2 : (A[q + 4] & 31) > 2 ? 1 : 0; /* houses, crowns, and high things that are never made wider */
    if (n > MOST) { const all = [0, 0, 0], kept = [0, 0, 0]; for (let i = 0; i < n; i++) { const q = order[i] * K, k = kind(q), s = A[q + 6] * A[q + 7]; all[k] += s; if (i < MOST) kept[k] += s; } for (let k = 0; k < 2; k++) if (kept[k] > 0) wider[k] = Math.min(1.6, Math.sqrt(all[k] / kept[k])); n = MOST; }
    const data = new Uint32Array(n * RECORD); let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const z = A[order[i] * K + 3]; if (z < lo) lo = z; if (z > hi) hi = z; } const span = Math.max(1, hi - lo), at = v => clamp(Math.round((v / half + 1) / 2 * 65535), 0, 65535);
    for (let i = 0; i < n; i++) { const q = order[i] * K, o = i * RECORD, g = wider[kind(q)] || 1; data[o] = at(A[q + 1]) | at(A[q + 2]) << 16; data[o + 1] = Math.round((A[q + 3] - lo) / span * 65535) | (A[q + 4] & 255) << 16 | (Math.round(A[q + 5] / 6.283185307 * 256) & 255) << 24; data[o + 2] = root(A[q + 6] * g, WIDE) | root(A[q + 7] * g, WIDE) << 8 | root(A[q + 8], HIGH) << 16 | A[q + 11] << 24; data[o + 3] = A[q + 9] | A[q + 10] << 16; }
    const g = F.inv(0, 0), x = F.inv(1, 0), y = F.inv(0, 1); // east, north -> steps of the piece's grid, for a piece that stands in for a quarter of itself
    return { data, basis: Float32Array.from([...F.e, ...F.n, ...F.up]), grid: Float32Array.from([x[0] - g[0], y[0] - g[0], x[1] - g[1], y[1] - g[1], g[0], g[1]]), box: Float32Array.from([half, lo, span]) };
  }
}
const NONE = {};
/** reads one record back (tests, tools): metres, linear colours */
export function read(far, i) { const { data: D, box: [half, lo, span] } = far, o = i * RECORD, w = D[o + 1] >>> 16, c = v => [(v >> 11 & 31) / 31, (v >> 5 & 63) / 63, (v & 31) / 31].map(x => x ** 2.2), sq = v => (v / 255) ** 2; return { e: ((D[o] & 65535) / 65535 * 2 - 1) * half, n: ((D[o] >>> 16) / 65535 * 2 - 1) * half, z: lo + (D[o + 1] & 65535) / 65535 * span, shape: w & 31, from: w >> 5 & 7, yaw: (w >> 8) / 256 * 6.283185307, w: sq(D[o + 2] & 255) * WIDE, d: sq(D[o + 2] >>> 8 & 255) * WIDE, h: sq(D[o + 2] >>> 16 & 255) * HIGH, look: D[o + 2] >>> 24 & 1, seed: D[o + 2] >>> 25, a: c(D[o + 3] & 65535), b: c(D[o + 3] >>> 16) }; }
