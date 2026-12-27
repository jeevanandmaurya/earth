// Where a road leaves the ground: long bridges get a deck of their own, long tunnels vanish, and a road the map puts into water is lifted out of it.
import { A, clamp, smooth, lerp, normal } from './math.js';
/** ground beside or under a road that would be wet: raised to 1.5 m above the water, sloping away. half: half the road, d: distance from its middle */
export const lift = (h, level, half, d, cell) => { const e = half + cell * .5 + 1, t = 1 - smooth(e, e + 6 + cell * .5, d); return Math.max(h, lerp(h, level + 1.5, t)); };
/** not drawn on the ground: tunnels; bridges where the street builder draws them (chunks deeper than level 14) */
export const hidden = (r, cell) => r.tunnel || (r.bridge && cell < 3);
/** the deck of bridge r: a function that puts a point of the ground onto it. ends: heights of the two banks. It runs from bank to bank and never dips into the ground */
export function deck(ends, r, tile) {
  const n = r.p.length, at = i => normal(90 - (r.p[i * 2 + 1] + tile.ty) * 7.5, (r.p[i * 2] + tile.tx) * 7.5 - 180), P = [], S = [0]; for (let i = 0; i < n / 2; i++) { P.push(at(i)); if (i) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]) * A); } const L = S[S.length - 1];
  return (F, e, m) => {
    const q = F.at(e, m), g = F.toLL(e, m), v = normal(g.lat, g.lon); let best = 1e9, s = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], t = clamp(((v[0] - a[0]) * x + (v[1] - a[1]) * y + (v[2] - a[2]) * z) / (x * x + y * y + z * z || 1e-18), 0, 1), d = Math.hypot(a[0] + x * t - v[0], a[1] + y * t - v[1], a[2] + z * t - v[2]); if (d < best) { best = d; s = S[i - 1] + (S[i] - S[i - 1]) * t; } }
    const have = F.height(q), arch = Math.min(6, L / 60) * 4 * (s / L) * (1 - s / L), want = lerp(ends[0], ends[1], s / L) + arch + .5, up = Math.max(.4, want - have) * smooth(0, 25, Math.min(s, L - s)); return [q[0] + F.up[0] * up, q[1] + F.up[1] * up, q[2] + F.up[2] * up, q[3] + up, up];
  };
}
/** the sides of a deck and a pier every 40 m, as plain surfaces: push(point, u, s) -> number of the vertex */
export function under(F, r, e, m, x, y, half, s, len, push, I, solid = null) {
  const drop = (p, h) => [p[0] - F.up[0] * h, p[1] - F.up[1] * h, p[2] - F.up[2] * h, p[3] - h], quad = (a, b, c, d) => { const i = push(a, half, s), j = push(b, half, s), k = push(c, half, s), l = push(d, half, s); I.push(i, j, k, i, k, l, i, k, j, i, l, k); };
  const at = (f, u) => r.deck(F, e + x * f + y * u, m + y * f - x * u), h = 14; for (const u of [-half, half]) { const a = at(-h / 2, u), b = at(h / 2, u); quad(a, b, drop(b, Math.min(1.6, b[4])), drop(a, Math.min(1.6, a[4]))); }
  if (Math.floor(s / 40) === Math.floor((s - 8) / 40)) return; const c = at(0, 0); if (c[4] < 3) return; const w = Math.min(1.2, half / 3), foot = c[4] + 3, box = [[-w, -half * .6], [w, -half * .6], [w, half * .6], [-w, half * .6]].map(([f, u]) => drop(at(f, u), .5)); for (let i = 0; i < 4; i++) { quad(box[i], box[(i + 1) % 4], drop(box[(i + 1) % 4], foot), drop(box[i], foot)); solid?.wall(box[i], box[(i + 1) % 4], foot, 0); }
}
/** what of bridge r can be walked on and what stops one there: floors along it and a parapet with the side of the deck on both edges. half: half its width; F: frame of the piece; to: a Build of solid.js.
 *  box: only what lies within it (metres east and north, x0 y0 x1 y1) */
export function walkway(F, r, half, to, box) {
  const P = r.P, DECK = 1.6 /* how deep its side is drawn, see under() */, RAIL = 1;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .01 || Math.max(a[0], b[0]) < box[0] - 50 || Math.min(a[0], b[0]) > box[2] + 50 || Math.max(a[1], b[1]) < box[1] - 50 || Math.min(a[1], b[1]) > box[3] + 50) continue;
    const x = dy / l * half, y = -dx / l * half, n = Math.ceil(l / 3); let L = null, R = null;
    for (let j = 0; j <= n; j++) {
      const t = j / n, e = a[0] + dx * t, m = a[1] + dy * t, p = r.deck(F, e - x, m - y), q = r.deck(F, e + x, m + y);
      if (L) { const deep = Math.min(DECK, Math.max(L[4], p[4])); to.floor(L, R, q, p, deep); for (const [c, d] of [[L, p], [R, q]]) to.wall(c, d, Math.min(DECK, c[4]), c[4] > .6 ? RAIL : 0, Math.min(DECK, d[4]), d[4] > .6 ? RAIL : 0); }
      L = p; R = q;
    }
  }
}
