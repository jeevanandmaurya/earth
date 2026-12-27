// How a surface looks, from a few numbers: one pattern for every wall, roof and road, and one step that makes it old.
// Pure functions without libraries: page, worker or Node. The same formulas in GLSL: web/src/shaders/material.js (tests/rules.material.test.mjs compares them).
// Two promises: (1) everything is an average over the width of a pixel, so a pattern goes over into its mean colour and never flickers;
// (2) the mean does not change on the way: every noise has the mean 0 and every stain covers exactly the share it is given.
const { floor, min, max, abs, sin, cos, exp, sqrt, PI, imul } = Math;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, step3 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fract = x => x - floor(x), mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k], luma = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];

// ---------------------------------------------------------------- chance and noise
const bits = x => { x ^= x >>> 15; x = imul(x, 0x2C1B3C6D); x ^= x >>> 12; x = imul(x, 0x297A2D39); return (x ^ (x >>> 15)) >>> 0; };
/** a fixed number for a cell of a grid, evenly spread from -.5 to .5. Whole-number arithmetic, so the graphics card gives the very same */
export const cell = (i, j, s) => (bits(imul(i | 0, 0x9E3779B1) ^ imul(j | 0, 0x85EBCA77) ^ imul(s | 0, 0xC2B2AE3D)) >>> 8) / 16777216 - .5;
/** smooth noise -.5 .. .5 with the mean 0, and its slopes along x and y */
export function noise(x, y, s) { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = cell(i, j, s), b = cell(i + 1, j, s), c = cell(i, j + 1, s), d = cell(i + 1, j + 1, s), k = a - b - c + d; return [a + (b - a) * u + (c - a) * v + k * u * v, 6 * f * (1 - f) * (b - a + k * v), 6 * g * (1 - g) * (c - a + k * u)]; }
/** two sizes of noise together, spread evenly over 0..1: a share s of all points lies below s (worst error 0.0005) */
export function even(x, y, s) { const t = 2 * (.65 * noise(x, y, s)[0] + .35 * noise(x * 2.7 + 3.1, y * 2.7 + 5.7, s + 1)[0]), q = t * t; return clamp(.5 + t * (1.151978 + q * (-1.216135 + q * (.475405 + q * (.475033 - .414104 * q)))), 0, 1); }
/** a stain that covers exactly the share s of all points; e: how soft its edge is. u: from even() */
export function stain(u, s, e) { e = min(e, min(s, 1 - s)) + 1e-5; return clamp((s + e - u) / (2 * e), 0, 1); }
/** 1 while a thing is well larger than a pixel, 0 before it could flicker. t: pixel / size of the thing */
export const near = t => 1 - step3(.35, .8, t);

// ---------------------------------------------------------------- the one pattern
/** share of a window a wide that lies on a line w wide, d away from its middle */
const lap = (d, w, a) => clamp((.5 * (w + a) - d) / a, 0, min(1, w / a));
/** the same for a place x between two lines, P apart */
const between = (x, P, w, a) => min(1, lap(abs(x), w, a) + lap(abs(P - x), w, a));
export const PROFILE = { flat: 0, lapped: 0, ribbed: 0, round: 1, pillow: 2 };
/** the numbers of one material (data/anthroposphere/building_materials.yaml) as the 28 the shader reads: see `Mat` in web/src/shaders/material.js */
export function pack(m) {
  const [L, H] = m.unit_m || [0, 0], lo = m.low || m.albedo, hi = m.high || m.albedo, g = m.grain || [0, 0], A = m.age || {};
  return [...m.albedo, m.rough, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], m.vary || 0, ...(m.joint || m.albedo), m.wet ?? .7, L || 0, H || 0, m.joint_m || 0, m.bond || 0,
    PROFILE[m.profile] || 0, (m.relief_m || 0) * (m.profile === 'ribbed' ? -1 : 1), g[0] / 1000, g[1], m.f0 ?? .04, m.metal || 0, A.soot || 0, A.moss || 0, A.fade || 0, A.rust || 0, A.streak || 0, 0];
}
/** what a packed material looks like from far away, in dry and clean state */
export function mean(M) { const [L, H, w] = [M[12], M[13], M[14]]; if (!(H > 0)) return M.slice(0, 3); const j = 1 - (1 - min(1, w / H)) * (1 - (M[16] === 1 ? 0 : min(1, w / L))); return mix3(M, M.slice(8, 11), j); }
/** the surface at a place. M: packed material; u, v: metres along and up; a, b: width and height of the pixel on the surface, metres; seed: whole number of the house.
 *  Returns colour (linear), roughness, slopes of the relief along u and v, share of joint */
export function pattern(M, u, v, a, b, seed) {
  const L = M[12], H = M[13], w = M[14], bond = M[15], kind = M[16], relief = M[17]; let c = [M[0], M[1], M[2]], rough = M[3], su = 0, sv = 0, j = 0; const vary = M[7];
  if (H > 0) {
    const kv = near(b / H), ku = min(kv, near(a / L)), odd = bond < 0; let x = u, y = v;
    if (odd && kv > 0) { x += H * .7 * noise(u / (H * 2.3), v / (H * 2.3), seed + 5)[0]; y += H * .7 * noise(u / (H * 1.9), v / (H * 1.9), seed + 6)[0]; }
    y /= H; let r = floor(y), e0 = 0, e1 = 1; // the course: edges of odd courses move by up to a quarter
    if (odd) { const at = k => k + .5 * cell(k, 0, seed + 1); if (y < at(r)) r -= 1; else if (y >= at(r + 1)) r += 1; e0 = at(r) - r; e1 = at(r + 1) - r; }
    const y0 = (y - r - e0) * H, hh = (e1 - e0) * H; x = x / L + (odd ? cell(r, 7, seed + 1) : fract(r * bond)); let i = floor(x), d0 = 0, d1 = 1;
    if (odd) { const at = k => k + .6 * cell(k, r, seed + 2); if (x < at(i)) i -= 1; else if (x >= at(i + 1)) i += 1; d0 = at(i) - i; d1 = at(i + 1) - i; }
    const x0 = (x - i - d0) * L, ww = (d1 - d0) * L, wu = kind === 1 ? 0 : w, ju = mix(min(1, wu / L), between(x0, ww, wu, a), ku), jv = mix(min(1, w / H), between(y0, hh, w, b), kv); j = 1 - (1 - ju) * (1 - jv);
    const t1 = 3.4641 * vary * cell(i, r, seed + 3) * ku, t2 = 2 * vary * cell(i, r, seed + 4) * ku; for (let k = 0; k < 3; k++) c[k] = max(0, c[k] * (1 + t1) + M[4 + k] * t2);
    if (kind === 1) { const q = PI * min(a / L, 1), S = q > .001 ? sin(q) / q : 1, f = 2 * PI * (x0 / ww), g = relief * PI / L; su -= g * sin(f) * S; c = scale(c, 1 + min(.35, 1.2 * relief / L) * cos(f) * S); rough = sqrt(sqrt(rough ** 4 + g * g * (1 - S * S))); }
    else if (kind === 2) { const p = 2 * x0 / ww - 1, q = 2 * y0 / hh - 1, A = min(.3, 2 * relief / H) * ku; su -= 8 * relief / L * p * p * p * ku; sv -= 8 * relief / H * q * q * q * ku; const iu = (1 - wu / ww) ** 2, iv = (1 - w / hh) ** 2; c = scale(c, (1 + A * (.2 * iu * iu - p * p * p * p)) * (1 + A * (.2 * iv * iv - q * q * q * q))); } // the shading has the mean 0 over the stone itself, not over its joints
    if (relief !== 0) { su -= relief * (between(x0 + a * .5, ww, wu, a) - between(x0 - a * .5, ww, wu, a)) / a * ku; sv -= relief * (between(y0 + b * .5, hh, w, b) - between(y0 - b * .5, hh, w, b)) / b * kv; }
  }
  const big = near(max(a, b) / 1.7); if (big > 0) c = scale(c, 1 + 1.2 * vary * noise(u / 1.7, v / 1.7, seed + 8)[0] * big); // slow change over the wall: what is left of the single bricks from afar
  const gs = M[18]; if (gs > 0) { const k = near(max(a, b) / gs) * M[19]; if (k > 0) { const g = noise(u / gs, v / gs, seed + 9); c = scale(c, 1 + 2 * k * g[0]); su += .3 * k * g[1]; sv += .3 * k * g[2]; } }
  return { c: mix3(c, [M[8], M[9], M[10]], j), rough, su, sv, j };
}

/** the `materials` table of building_materials.yaml with `extends` resolved (one level or more) */
export function library(raw) { const out = {}, get = id => { if (out[id]) return out[id]; const { extends: e, ...own } = raw[id]; return out[id] = e ? { ...get(e), ...own } : own; }; for (const id in raw) get(id); return out; }
