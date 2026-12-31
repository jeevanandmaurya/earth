// Dogs, cattle, goats, birds, wild animals. What lives where and how many: data/objects/animals.yaml. Here: one four-legged body and one bird that make every kind from
// its measures (and two odd ones: the kangaroo and the seal), loose animals along streets, herds on open ground, and the same herds as dots from further off.
// A recipe is `name|form|numbers|coat|second colour|pose`; the instance colour is the coat. name: pet (dogs, cats, monkeys), beast (cattle and goats in streets),
// fowl (birds), herd (farm and wild animals): each has its own reach. x forward, y left, feet on z = 0.
import { hash, part as U, percent, clamp } from '../math.js'; import { pack } from '../house.js'; import { SHAPE, from } from '../thin.js'; import { rgb } from '../kit.js'; import { Flesh, noise3, cells3 } from './flesh.js';
const PLAIN = 0, TINT = 1, W3 = '#ffffff', HOOF = '#211c18', HORN = '#cfc4ac';
const D = Math.PI / 180;
const detail = m => { if (m.parts) return 2; const p = new m.constructor(); p.rod([0, 0, 0], [0, 0, 1], .1, .1, 16, W3, PLAIN, false); return p.T.length >= 24 ? 2 : p.T.length >= 10 ? 1 : 0; };
/** a body lying along x, through rings [x, z, half width, half height]; paint(ring, side) -> [colour, material] of a face */
function barrel(m, R, n, paint) {
  if (m.parts) { for (let k = 0; k + 1 < R.length; k++) { const [x, z, w, h] = R[k], [X, Z, W, H] = R[k + 1]; m.ring(0, x, [0, z], [w, h], X, [0, Z], [W, H], ...paint(k, 0, 0)); } return; }
  const P = R.map(([x, z, w, h]) => Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * Math.PI * 2; return [x, Math.cos(a) * w, z + Math.sin(a) * h]; }));
  for (let k = 0; k + 1 < P.length; k++) for (let i = 0; i < n; i++) m.quad(P[k][i], P[k][(i + 1) % n], P[k + 1][(i + 1) % n], P[k + 1][i], ...paint(k, i, (i + 1) / n));
  for (let i = 1; i + 1 < n; i++) { m.tri(P[0][0], P[0][i + 1], P[0][i], ...paint(0, i, (i + 1) / n)); const e = P[P.length - 1]; m.tri(e[0], e[i], e[i + 1], ...paint(P.length - 2, i, (i + 1) / n)); }
}
const NUMS = ['H', 'L', 'D', 'W', 'neck', 'up', 'head', 'leg', 'ears', 'horn', 'hump', 'tail', 'shag', 'udder'];
/** the four-legged body. pose: stand, graze (head to the ground), lie */
function quad(m, P, coat, second, pose) {
  const d = detail(m), n = d === 2 ? 8 : d === 1 ? 6 : 4, ln = d === 2 ? 5 : 3, { H, L, D: dp, W, neck, up, head, leg, ears, horn, hump, tail, shag, udder } = P;
  const lie = pose === 'lie', zb = lie ? dp * .48 : H - dp * .5, top = zb + dp * .5, x0 = -L / 2, x1 = L / 2, A = [W3, TINT], B = [second, PLAIN];
  const patch = (k, i) => coat === 'patches' ? (hash(k, i, 41) % 100 < 46 ? B : A) : coat === 'stripes' ? (k & 1 ? B : A) : coat === 'blotches' ? (hash(k, i, 9) % 100 < 28 ? B : A) : coat === 'belly' ? ((i + .5) / n > .55 && (i + .5) / n < .95 ? B : A) : A;
  const cuts = coat === 'stripes' && d ? 11 : coat === 'blotches' || coat === 'patches' ? d ? 7 : 4 : d === 2 ? 5 : 3; // rings along the body
  const R = Array.from({ length: cuts }, (_, i) => { const t = i / (cuts - 1), end = Math.min(1, Math.min(t, 1 - t) * 5), w = W / 2 * (.66 + .34 * end) * (shag ? 1.12 : 1), h = dp / 2 * (.72 + .28 * end), rise = hump < 0 ? 0 : hump * Math.max(0, 1 - Math.abs(t - .72) * 5) * .5; return [x0 + L * t, zb + rise, w, h + rise]; });
  barrel(m, R, n, patch);
  if (hump < 0) for (const q of [.3, .68]) barrel(m, [[x0 + L * (q - .16), top - .08, W * .28, .08], [x0 + L * q, top + .12, W * .22, -hump * .5], [x0 + L * (q + .16), top - .08, W * .28, .08]], Math.max(4, n - 2), () => A); // two humps
  else if (hump > .15) barrel(m, [[x0 + L * .5, top - .12, W * .25, .1], [x0 + L * .68, top + hump * .45, W * .2, hump * .55], [x0 + L * .86, top - .1, W * .2, .1]], Math.max(4, n - 2), () => A);
  if (shag > 0 && !lie && d) barrel(m, [[x0 + L * .06, zb - dp * .42, W * .5, dp * .2], [x0 + L * .5, zb - dp * .5, W * .56, dp * .24 * shag], [x1 - L * .06, zb - dp * .42, W * .5, dp * .2]], n, () => A); // hair hanging
  if (udder && !lie && d) barrel(m, [[x0 + L * .2, zb - dp * .5, .08, .05], [x0 + L * .3, zb - dp * .54, .15, .12], [x0 + L * .4, zb - dp * .5, .08, .05]], 5, () => ['#d9a09a', PLAIN]);
  if (m.parts) { // near the eye: shoulder, haunch, chest, belly, jaw; the coat is painted by place, not by face
    const spot = L * .19, coat_ = (p, col, mat) => { if (mat !== TINT && col !== second) return null; const [x, y, z] = p; if (coat === 'patches') return noise3(x / spot + 3, y / spot + 5, z / spot) + .25 * noise3(x / spot * 3, y / spot * 3, z / spot * 3) > .66 ? B : A; if (coat === 'blotches') { const [a, b] = cells3(x / (L * .13), y / (L * .13), z / (L * .13)); return b - a < .16 ? B : A; }
      if (coat === 'stripes') { const leg_ = z < zb - dp * .4, u = leg_ ? z / (H * .055) : x / (L * .072) + (z - zb) * .9 / L * (x > 0 ? 3 : -5) + noise3(x * 5, y * 5, z * 5) * .8; return (u - Math.floor(u)) < .5 ? B : A; } if (coat === 'belly') return z < zb - dp * .22 && z > zb - dp * .8 && Math.abs(x) < L * .5 ? B : A; return null; }; m.paint = coat_;
    if (!lie) for (const s of [1, -1]) { const y = s * W * .26; m.rod([x1 - L * .20, y, zb + dp * .22], [x1 - L * .13, y * 1.05, zb - dp * .28], dp * .21, dp * .15, 6, ...A); m.rod([x0 + L * .17, y, zb + dp * .16], [x0 + L * .15, y * 1.06, zb - dp * .26], dp * .26, dp * .17, 6, ...A); } m.rod([x1 - L * .06, 0, zb + dp * .05], [x1 - L * .12, 0, zb - dp * .28], dp * .22, dp * .17, 6, ...A); m.rod([x0 + L * .02, 0, zb + dp * .22], [x0 + L * .1, 0, zb + dp * .1], dp * .18, dp * .3, 6, ...A);
  }
  // legs
  for (const [fx, front] of [[x1 - L * .14, 1], [x0 + L * .12, 0]]) for (const s of [1, -1]) {
    const y = s * W * .3, legc = coat === 'stripes' || coat === 'belly' ? B : A;
    if (lie) m.rod([fx, y * 1.5, leg * 1.2], [fx + (front ? .28 : .32) * H * .6, y * 1.6, leg], leg, leg * .7, ln, ...legc, false);
    else { const k = [fx + (front ? .02 : -.05) * H, y, zb * .5]; m.rod([fx, y, zb - dp * .15], k, leg * 1.5, leg * .85, ln, ...legc, false); m.rod(k, [fx, y, .07 * H], leg * .85, leg * .65, ln, ...legc, false); if (d) m.rod([fx, y, .075 * H], [fx + .01, y, 0], leg * .75, leg * .85, ln, HOOF, PLAIN, false); }
  }
  // neck and head
  const graze = pose === 'graze', base = [x1 - L * .08, 0, zb + dp * .18], a = (graze ? Math.max(-70, up - 85) : up) * D, reach = graze ? Math.max(neck, (base[2] - head * .55) / Math.max(.25, -Math.sin(a))) : neck, nk = [base[0] + Math.cos(a) * reach, 0, Math.max(head * .9, base[2] + Math.sin(a) * reach)];
  const face = coat === 'face' ? B : coat === 'blotches' || coat === 'patches' ? A : A; m.rod(base, nk, dp * .3, head * .24, n - 1, ...coat === 'stripes' ? B : A, false);
  if (coat === 'stripes' && d > 1) for (let i = 1; i < 5; i++) { const q = i / 5, q1 = q + .09, at = t => [base[0] + (nk[0] - base[0]) * t, 0, base[2] + (nk[2] - base[2]) * t], r = t => dp * .3 + (head * .24 - dp * .3) * t; m.rod(at(q), at(q1), r(q) * 1.04, r(q1) * 1.04, n - 1, ...A, false); }
  const tip = [nk[0] + head * (graze ? .5 : .85), 0, nk[2] - head * (graze ? .75 : .45)];
  if (m.parts) { const at = (t, y, up_) => [nk[0] + (tip[0] - nk[0]) * t + up_ * head * (graze ? .3 : .16), y * head, nk[2] + (tip[2] - nk[2]) * t + up_ * head * .3], M = m.m; m.rod(at(.05, 0, -.45), at(.62, 0, -.32), head * .17, head * .10, 6, ...face); /* jaw */ m.rod(at(.92, 0, 0), at(1.02, 0, -.06), head * .145, head * .125, 6, ...face); for (const s of [1, -1]) { const e = at(.24, s * .235, .30); M.rod([e[0], e[1] - s * head * .05, e[2]], [e[0], e[1] + s * head * .012, e[2]], head * .055, head * .035, 7, '#120d0a'); const q = at(1.06, s * .065, .06); M.rod([q[0] - .004, q[1], q[2]], [q[0] + head * .035, q[1], q[2]], head * .032, head * .02, 5, '#241a17'); } m.into(); }
  if (m.parts) m.into(26); m.rod([nk[0] - head * .12, 0, nk[2] + head * .06], tip, head * .3, head * .14, n - 1, ...face);
  if (coat === 'mane' || coat === 'stripes') if (d) m.quad([base[0] - .08, 0, base[2] + dp * .27], [nk[0] - .06, 0, nk[2] + head * .28], [nk[0] + .02, 0, nk[2] + head * .12], [base[0] + .02, 0, base[2] + dp * .2], ...B);
  if (coat === 'trunk') { // the elephant: a trunk to the ground, tusks, ears like sails
    const t1 = [tip[0] + .12, 0, tip[2] - .7], t2 = [tip[0] + (graze ? -.1 : .2), 0, Math.max(.15, tip[2] - 1.35)]; m.rod(tip, t1, head * .16, .1, ln, ...A, false); m.rod(t1, t2, .1, .05, ln, ...A, false);
    for (const s of [1, -1]) { m.rod([tip[0] - .1, s * .2, tip[2]], [tip[0] + .45, s * .25, tip[2] - .45], .06, .015, 3, second, PLAIN, false); const e = (x, y, z) => [nk[0] + x, s * y, nk[2] + z]; m.quad(e(0, .25, .35), e(-.35, ears, .45), e(-.45, ears * .95, -.55), e(-.05, .3, -.45), ...A); m.quad(e(-.05, .3, -.45), e(-.45, ears * .95, -.55), e(-.35, ears, .45), e(0, .25, .35), ...A); }
  } else for (const s of [1, -1]) {
    if (d) m.rod([nk[0] - head * .05, s * head * .24, nk[2] + head * .14], [nk[0] - head * .12, s * (head * .24 + ears * .75), nk[2] + head * .14 + ears * .55], head * .07, .008, 3, ...A, false);
    if (horn > 0 && d) { const h0 = [nk[0], s * head * .17, nk[2] + head * .22], h1 = [nk[0] + horn * .05, s * (head * .17 + horn * .65), nk[2] + head * .22 + horn * .25], h2 = [nk[0] + horn * .25, s * (head * .17 + horn * .8), nk[2] + head * .22 + horn * .6]; m.rod(h0, h1, .025 + horn * .03, .022 + horn * .012, ln, HORN, PLAIN, false); m.rod(h1, h2, .022 + horn * .012, .006, ln, HORN, PLAIN, false); }
    if (horn < 0 && d) { let p = [nk[0], s * head * .15, nk[2] + head * .2]; for (const [dx, dy, dz] of [[-.25, .12, .35], [-.05, .08, .35], [.25, .0, .15]]) { const q = [p[0] + dx * -horn, p[1] + s * dy * -horn, p[2] + dz * -horn]; m.rod(p, q, .022, .012, 3, HORN, PLAIN, false); p = q; } } // antlers
  }
  if (tail && d) { const tb = [x0 + .04, 0, zb + dp * .3], e = lie ? [x0 - tail * .8, .15, .06] : [x0 - tail * .28, 0, zb + dp * .3 - tail * (tail < .35 ? -.2 : .85)]; m.rod(tb, e, leg * .55, leg * .3, 3, ...A, false); if (tail > .7) m.rod(e, [e[0] - .02, 0, Math.max(.05, e[2] - tail * .18)], leg * .7, leg * .2, 3, ...coat === 'patches' || coat === 'face' ? [second, PLAIN] : [HOOF, PLAIN]); }
}
/** the kangaroo: upright on its hind legs and tail */
function roo(m, pose) {
  const d = detail(m), n = d === 2 ? 7 : 4, A = [W3, TINT], low = pose === 'graze';
  barrel(m, [[-.3, .55, .1, .12], [-.12, .62, .19, .24], [.12, low ? .68 : .84, .14, .18], [.27, low ? .68 : 1.0, .09, .11]], n, () => A);
  const nk = low ? [.55, 0, .45] : [.36, 0, 1.2]; m.rod([.25, 0, low ? .68 : 1.0], nk, .08, .06, n - 1, ...A, false); m.rod(nk, [nk[0] + .2, 0, nk[2] - (low ? .14 : .03)], .075, .035, n - 1, ...A);
  if (d) for (const s of [1, -1]) m.rod([nk[0], s * .05, nk[2] + .04], [nk[0] - .05, s * .09, nk[2] + .22], .03, .006, 3, ...A, false);
  for (const s of [1, -1]) { const hip = [-.18, s * .14, .6], knee = [.12, s * .17, .42], heel = [-.22, s * .17, .09]; m.rod(hip, knee, .11, .065, 4, ...A, false); m.rod(knee, heel, .06, .035, 4, ...A, false); m.rod(heel, [.16, s * .17, .03], .035, .025, 3, ...A, false); if (d) m.rod([.18, s * .1, low ? .6 : .88], [.34, s * .12, low ? .12 : .6], .035, .02, 3, ...A, false); }
  m.rod([-.26, 0, .52], [-.7, 0, .14], .1, .06, 4, ...A, false); m.rod([-.7, 0, .14], [-1.1, 0, .04], .06, .02, 4, ...A, false);
}
/** a seal on the sand */
function seal(m, pose) {
  const d = detail(m), n = d === 2 ? 8 : 4, A = [W3, TINT], up = pose !== 'lie';
  barrel(m, [[-.9, .08, .08, .06], [-.45, .16, .2, .15], [.1, .24, .3, .24], [.55, up ? .38 : .24, .18, .2], [.8, up ? .55 : .2, .11, .12], [.98, up ? .6 : .18, .05, .05]], n, () => A);
  if (d) for (const s of [1, -1]) { m.quad([.35, s * .24, .14], [.6, s * .5, .02], [.4, s * .55, .02], [.15, s * .28, .1], ...A); m.quad([-.85, 0, .08], [-1.05, s * .24, .03], [-1.15, s * .14, .03], [-.95, 0, .1], ...A); }
}
/** birds. H: height standing; pose: stand, peck */
function bird(m, L, H, W, upright, second, pose) {
  const d = detail(m), n = d === 2 ? 6 : d === 1 ? 4 : 3, A = [W3, TINT], B = [second, PLAIN], peck = pose === 'peck';
  if (upright) { barrel(m, [[-.02, H * .1, W * .25, H * .05], [0, H * .22, W * .45, W * .3], [0, H * .26, W * .48, W * .32]], n, () => A); m.rod([0, 0, H * .12], [0, 0, H * .72], W * .45, W * .3, n, ...A, false); m.quad([W * .47, -W * .26, H * .18], [W * .47, W * .26, H * .18], [W * .32, W * .2, H * .68], [W * .32, -W * .2, H * .68], ...B); m.rod([0, 0, H * .7], [.01, 0, H * .97], W * .3, W * .14, n, ...A); m.rod([W * .2, 0, H * .86], [W * .55, 0, H * .84], .02, .004, 3, '#c9862c', PLAIN, false); if (d) for (const s of [1, -1]) { m.rod([0, s * W * .44, H * .62], [-.02, s * W * .62, H * .3], .03, .012, 3, ...A, false); m.box(-.02, .1, s * .06 - .03, s * .06 + .03, 0, .04, '#c9862c', PLAIN, true); } return; }
  const zb = H * .5;
  barrel(m, [[-L * .3, zb + H * .04, W * .2, W * .18], [-L * .1, zb, W * .48, H * .2], [L * .14, zb + H * .03, W * .44, H * .2], [L * .26, zb + H * .1, W * .2, H * .1]], n, () => A);
  const hd = peck ? [L * .36, 0, H * .14] : [L * .3, 0, H * .86]; if (d) m.rod([L * .2, 0, zb + H * .08], hd, W * .26, W * .2, 3, ...B, false); m.rod([hd[0] - L * .03, 0, hd[2]], [hd[0] + L * .09, 0, hd[2] - (peck ? H * .04 : 0)], W * .26, W * .14, n, ...B);
  if (d) { m.rod([hd[0] + L * .09, 0, hd[2]], [hd[0] + L * .17, 0, hd[2] - .015], W * .07, .003, 3, '#3a3430', PLAIN, false); m.quad([-L * .28, -W * .2, zb + H * .06], [-L * .6, -W * .28, zb - H * .02], [-L * .6, W * .28, zb - H * .02], [-L * .28, W * .2, zb + H * .06], ...A); for (const s of [1, -1]) m.rod([0, s * W * .18, zb - H * .15], [.01, s * W * .2, 0], .008, .006, 3, '#a8604a', PLAIN, false); }
}
const build = (MADE, face, form, ...f) => {
  const m0 = new MADE.Mesh(), size = form === 'bird' ? +f[0].split(',')[1] : form === 'quad' ? +f[0].split(',')[0] : 1, m = MADE.fine ? Object.assign(new Flesh(m0, { soft: size * (form === 'bird' ? .05 : .055), fine: form === 'bird' ? 34 : 44 }), { least: size * .014 }) : m0;
  if (form === 'bird') { const [nums, second, pose] = f, v = nums.split(',').map(Number); bird(m, v[0], v[1], v[2], v[3], second, pose); }
  else if (form === 'roo') roo(m, f[0]); else if (form === 'seal') seal(m, f[0]);
  else { const [nums, coat, second, pose] = f, v = nums.split(',').map(Number); quad(m, Object.fromEntries(NUMS.map((k, i) => [k, v[i]])), coat, second, pose); }
  if (m.parts) m.close(); return m0.done(m.parts ? 62 : 50);
};
/** shapes that no kind names itself, and the kind they belong to */
export const kinds = { pet: 'animal', beast: 'animal', fowl: 'animal', herd: 'animal' };
export const shapes = { pet: build, beast: build, fowl: build, herd: build };
export const reach = { pet: 170, beast: 320, fowl: 80, herd: 700 };
export const hours = { pet: percent('45 40 40 45 65 90 100 100 85 65 55 50 50 50 55 65 80 100 100 90 80 70 60 50'), beast: percent('35 30 30 30 40 60 85 100 100 95 90 85 80 80 85 90 100 100 90 70 55 45 40 35'), fowl: percent('0 0 0 0 0 20 90 100 100 90 80 75 70 70 80 90 100 100 60 10 0 0 0 0') };
export const recipe = (name, k, pose) => { const P = k.parts; return P.form === 'bird' ? `${name}|bird|${P.L},${P.H},${P.W},${P.upright}|${P.second}|${pose}` : P.form === 'quad' ? `${name}|quad|${NUMS.map(q => P[q]).join()}|${P.coat}|${P.second}|${pose}` : `${name}|${P.form}|${pose}`; };
/** one animal of a kind: [recipe, colour, size factor] */
function animal(tree, p, name, k, h, pose) { return [recipe(name, k, pose), tree.differ(k, p, hash(h, 9)).coat, .88 + U(h, 3) * .22]; }

// ---------------------------------------------------------------- loose in the streets
/** kind, recipe name, how many go together, poses as [pose, share], where: walk (edge of the road), wall (beside the houses), road (also in the middle of quiet streets) */
const STREET = [
  ['st_dog', 'pet', [1, 3], [['lie', .5], ['stand', .5]], 'road'], ['st_cat', 'pet', [1, 2], [['lie', .65], ['stand', .35]], 'wall'], ['monkey', 'pet', [4, 9], [['lie', .5], ['stand', .5]], 'wall'],
  ['st_cow', 'beast', [1, 3], [['lie', .45], ['stand', .4], ['graze', .15]], 'walk'], ['st_goat', 'beast', [2, 5], [['stand', .4], ['graze', .4], ['lie', .2]], 'walk'],
  ['chicken', 'fowl', [2, 6], [['peck', .55], ['stand', .45]], 'wall'], ['pigeon', 'fowl', [6, 18], [['peck', .6], ['stand', .4]], 'walk'], ['crow', 'fowl', [1, 3], [['peck', .5], ['stand', .5]], 'walk']];
const poseOf = (L, r) => { for (const [p, s] of L) if ((r -= s) < 0) return p; return L[0][0]; };
export function road(c) {
  const { tree, where: p, r, hw, pw, sd, props, grid: G } = c; if (!tree || !p || r.rank >= 3.5 || r.rank < -1 || c.deck) return;
  c.walk(10, (q, s, i) => {
    if (c.mouth(r, s) < 1) return; const town = !!c.townAt(q), pave = town && pw > 0 && r.rank >= 1 && !r.dirt;
    STREET.forEach(([id, name, [lo, hi], poses, where], t) => {
      if (!town && id !== 'st_dog' && id !== 'st_goat' && id !== 'chicken') return; if (r.rank >= 3 && (id === 'chicken' || id === 'st_cat' || id === 'monkey')) return;
      const k = tree.kind(id); if (!tree.fits(tree.raw[id], p)) return; const per = tree.value(k.amount.per_km, p); if (!per) return;
      const h = hash(sd, i, t, 911), R = q => U(h, q), mean = (lo * 2 + hi) / 3; // animals a kilometre -> groups on these 10 m
      if (R(1) >= per / 100 / mean * (town ? 1 : .3) * (r.rank >= 3 ? .6 : 1)) return;
      const n = lo + Math.floor(R(2) ** 2 * (hi - lo + 1)), d = R(3) < .5 ? -1 : 1, mid = where === 'road' && r.rank < 1 && R(4) < .3;
      const u = mid ? (R(5) - .5) * hw : d * (where === 'wall' ? pave ? hw + pw - .2 : hw + .7 + R(5) * .8 : where === 'walk' ? hw - (pave ? .25 : .5) + R(5) * .7 : pave ? hw + .4 + R(5) * (pw - .5) : hw + R(5));
      for (let a = 0; a < n; a++) {
        const ha = hash(h, a), A = q => U(ha, q), bunch = id === 'pigeon' ? 1.6 : id === 'st_cow' ? 2.6 : id === 'st_dog' ? 1.4 : 1.3, qq = c.on(r, s + (a ? (A(1) - .5) * bunch * Math.sqrt(n) * 2 : (R(6) - .5) * 8)); if (!qq) continue;
        const pos = c.side(qq, u + (a ? (A(2) - .5) * Math.min(bunch, 1.6) : 0)); if (G.get(pos[0], pos[1]) & 5 || !c.mine(r, pos, qq)) continue; const g = c.at(pos[0], pos[1]); if (!c.dry(g)) continue;
        const [rec, coat, size] = animal(tree, p, name, k, ha, poseOf(poses, A(3))); props.put(rec, g, c.ang(qq) + (R(7) < .5 ? 0 : Math.PI) + (A(4) - .5) * (where === 'walk' && id !== 'st_cow' ? 5 : 1.6), size, size, size, pack(coat));
      }
    });
  });
}

// ---------------------------------------------------------------- herds on open ground
const M = 111320, CELL = 220, PASTURE = new Set(['pasture', 'dry_pasture', 'fallow', 'hay_meadow', 'scrub']);
const UNITS = new WeakMap(), HERDS = 260; // beasts on one piece of 610 m, near and far alike
/** what may graze or roam at a place: [{ id, herds a cell, least, most, gap, wild, h: height }] */
export function units(tree, p) {
  let by = UNITS.get(tree); if (!by) UNITS.set(tree, by = new Map()); const key = p.keys.join(); let o = by.get(key); if (o) return o; o = [];
  for (const g of ['farm_animal', 'wild_animal']) for (const id of tree.kids[g] || []) {
    if (!tree.fits(tree.raw[id], p) || tree.raw[id].group && !tree.shares(id, p).length) continue; const k = tree.kind(id), per = tree.value(k.amount.per_km2, p); if (!per) continue;
    const [lo, hi] = tree.value(k.parts.herd, p), mean = lo + (hi - lo) / 3; o.push({ id, lo, hi, gap: k.parts.gap, wild: g === 'wild_animal', group: !!tree.raw[id].group, per: per * (g === 'wild_animal' ? 1 : 1.6) * (CELL / 1000) ** 2 / mean }); // farm animals stand where there is pasture, not on all the land
  }
  by.set(key, o); return o;
}
/** calls put(animal) for every beast of the herds whose ground this piece owns. look(E, N) -> { h, urb, tree, crop } of a point; roads: main roads to keep off */
function herds(c, look, roads, most, put) {
  const { tree, where: p, F, T } = c, list = units(tree, p); if (!list.length) return; let total = 0; for (const u of list) total += u.per;
  const half = F.size / 2 + 60, m = F.toLL(0, 0), j0 = Math.floor((m.lat * M - half) / CELL), j1 = Math.floor((m.lat * M + half) / CELL); let made = 0;
  const onRoad = (e, n) => roads.some(r => { const P = r.P; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], x = b[0] - a[0], y = b[1] - a[1], t = clamp(((e - a[0]) * x + (n - a[1]) * y) / (x * x + y * y || 1), 0, 1); if (Math.hypot(e - a[0] - x * t, n - a[1] - y * t) < (r.hw || 4) + 4) return true; } return false; });
  for (let j = j0; j <= j1; j++) {
    const lat = (j + .5) * CELL / M, cos = Math.max(.05, Math.cos(lat * Math.PI / 180)), X = m.lon * M * cos;
    for (let i = Math.floor((X - half) / CELL); i <= Math.floor((X + half) / CELL); i++) {
      const hc = hash(i, j, 917), count = Math.floor(Math.min(2.999, total) + U(hc, 1));
      for (let g = 0; g < count && made < most; g++) {
        const h = hash(hc, g), R = k => U(h, k); let v = R(1) * total, u = list[0]; for (const q of list) if ((v -= q.per) < 0) { u = q; break; }
        let z = 0; if (!u.wild && T.farm) for (; z < 6; z++) { const f = T.farm.at((j + U(h, 3 + z * 20)) * CELL / M, (i + U(h, 2 + z * 20)) * CELL / (M * cos)); if (!f || PASTURE.has(f.P.slots[f.slot]?.id)) break; } if (z === 6) z = 0; /* a herd looks for grass in its square before it stands on a field; asked of the plan of the fields, which is the same for near and far */
        const ce = ((i + R(2 + z * 20)) * CELL / (M * cos) - m.lon) * M * cos, cn = ((j + R(3 + z * 20)) * CELL / M - m.lat) * M, n = u.lo + Math.floor(R(4) ** 2 * (u.hi - u.lo + 1)), spread = u.gap * Math.sqrt(n) * .65;
        if (Math.abs(ce) > F.size / 2 + spread || Math.abs(cn) > F.size / 2 + spread) continue;
        const k = u.group ? tree.pick(u.id, p, hash(h, 5)) : tree.kind(u.id), way = R(6) * 6.283, shore = k.id === 'penguin' || k.id === 'seal';
        for (let a = 0; a < n && made < most; a++) {
          const ha = hash(h, a), A = q => U(ha, q), r = Math.sqrt(A(1)) * spread, t = A(2) * 6.283, e = ce + Math.cos(t) * r, nn = cn + Math.sin(t) * r; if (!F.own(e, nn)) continue;
          const g_ = look(e, nn); if (g_.h < .8 || g_.urb > .06 || g_.tree > (u.wild ? .55 : .4) || shore && g_.h > 14 || onRoad(e, nn)) continue;
          let crop = g_.crop; if (crop > .1) { // worked land: grass and resting fields are grazed, and after harvest a fifth of the others; wild herds only on grass
            const ll = F.toLL(e, nn), f = T.farm?.at(ll.lat, ll.lon); if (f && PASTURE.has(f.P.slots[f.slot]?.id)) crop = 0; else if (!u.wild && hash(Math.round(ll.lat * 700), Math.round(ll.lon * 700), 919) % 100 < 22) crop = 0; }
          if (crop > (u.wild ? .1 : u.hi <= 8 ? .75 : .3)) continue; // a few beasts of a household also stand at the edges of fields
          if (Math.abs(look(e + 6, nn).z - look(e - 6, nn).z) + Math.abs(look(e, nn + 6).z - look(e, nn - 6).z) > 7) continue; // too steep to stand
          const pose = A(3) < .58 ? 'graze' : A(3) < .82 ? k.parts.form === 'bird' ? 'stand' : 'lie' : 'stand', yaw = way + (A(4) < .7 ? (A(5) - .5) * .9 : A(5) * 6.283);
          put(k, e, nn, ha, k.parts.form === 'bird' ? pose === 'graze' ? 'peck' : 'stand' : pose, yaw); made++;
        }
      }
    }
  }
}
export function piece(c) {
  const { tree, where: p, F, props } = c; if (!tree || !p) return; const UP = F.up;
  const look = (e, n) => { const g = F.inv(e, n), V = c.veg(clamp(g[0] * 2, 0, 128), clamp(g[1] * 2, 0, 128)), q = F.at(e, n); return { h: q[3], z: q[0] * UP[0] + q[1] * UP[1] + q[2] * UP[2], urb: V.urb, tree: V.tree, crop: V.crop }; };
  herds(c, look, c.main || [], HERDS, (k, e, n, h, pose, yaw) => { const [rec, coat, size] = animal(tree, p, 'herd', k, h, pose); props.put(rec, F.at(e, n), yaw, size, size, size, pack(coat)); });
}
/** the same herds as boxes of the size and colour of a body, two or three pixels each, up to some 3 km */
export function far(c) {
  if (c.l < 13 || !c.tree || !c.land) return; const { tree, where: p, F, thin, grid } = c, UP = F.up, start = from(reach.herd);
  const look = (e, n) => { const k = c.of(e, n), q = F.at(e, n); return { h: q[3], z: q[0] * UP[0] + q[1] * UP[1] + q[2] * UP[2], urb: grid.URBF[k], tree: grid.VEG[k * 4], crop: grid.VEG[k * 4 + 3] }; };
  herds(c, look, c.mainRoads(), c.l === 14 ? HERDS : 320, (k, e, n, h, pose, yaw) => {
    const P = k.parts, [w, l, tall] = k.size_m, [, coat, size] = animal(tree, p, 'herd', k, h, pose), a = rgb(coat), b = P.coat === 'patches' || P.coat === 'stripes' ? a.map((v, i) => (v + rgb(P.second)[i]) / 2) : a;
    const stands = P.form === 'quad' && pose !== 'lie';
    thin.put(SHAPE.box, F.at(e, n), yaw, l * size * .85, Math.max(.3, w * size), tall * size * (stands ? .5 : .4), b, b, { from: start, lift: stands ? tall * size * .35 : 0, rank: .3 + U(h, 8) * .7, seed: h & 127 });
  });
}
/** viewer samples */
const S = (name, H, L, D, W, neck, up, head, leg, ears, horn, hump, tail, shag, udder, coat, second, pose = 'stand') => `${name}|quad|${[H, L, D, W, neck, up, head, leg, ears, horn, hump, tail, shag, udder].join()}|${coat}|${second}|${pose}`;
export const samples = [S('herd', 1.45, 1.6, .8, .6, .55, 20, .55, .07, .2, .05, 0, 1, 0, 1, 'patches', '#1c1c1c'), S('herd', 1.28, 1.4, .65, .5, .5, 30, .46, .06, .22, .25, .18, .95, 0, 0, 'plain', '#efe9df', 'graze'), S('herd', .68, .8, .45, .42, .16, 40, .24, .035, .1, 0, 0, .18, 1, 0, 'face', '#3a332c'), S('pet', .5, .55, .2, .17, .18, 50, .21, .03, .09, 0, 0, .33, 0, 0, 'plain', '#efe9df'), S('herd', 1.5, 1.55, .65, .5, .65, 50, .55, .05, .14, 0, 0, .85, 0, 0, 'mane', '#1d1612'), S('herd', 2.9, 2.9, 1.5, 1.3, .5, 10, .9, .22, .9, 0, 0, 1.1, 0, 0, 'trunk', '#e8e2d0'), S('herd', 3, 2, .95, .75, 2.2, 65, .65, .09, .2, .2, 0, 1, 0, 0, 'blotches', '#e6d3ad'), S('herd', 1.3, 1.4, .65, .5, .55, 45, .5, .05, .16, 0, 0, .6, 0, 0, 'stripes', '#1b1a19'), S('herd', 1.85, 1.7, .75, .55, 1, 55, .5, .06, .1, 0, .42, .6, 0, 0, 'plain', '#efe9df'), 'herd|roo|stand', 'fowl|bird|0.33,0.3,0.16,0|#3f6a5a|peck', 'herd|bird|0.35,0.75,0.3,1|#f0eee8|stand', 'herd|seal|stand', S('herd', 1.15, 1.4, .75, .62, .35, 15, .45, .07, .12, .6, 0, .8, 1, 0, 'plain', '#efe9df'), S('herd', 1.05, 1.25, .55, .42, .45, 30, .36, .04, .1, -.7, 0, .14, 0, 0, 'plain', '#efe9df'), S('beast', 1.22, 1.35, .65, .5, .45, 30, .45, .06, .2, .2, .14, .9, 0, 0, 'plain', '#efe9df', 'lie')];
export function check(raw, need) { if (raw.animal) for (const id in raw) { const n = raw[id]; if (n.group) continue; need(['quad', 'bird', 'roo', 'seal'].includes(resolveForm(raw, id)), `objects/animals: ${id}: parts.form`); } }
const resolveForm = (raw, id) => { for (let k = raw[id]; k; k = raw[k.extends]) if (k.parts?.form) return k.parts.form; };
