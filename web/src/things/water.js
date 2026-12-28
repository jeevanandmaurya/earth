// Boats, ships and what stands at the water. Kinds, sizes, colours, the ports and the sea lanes: data/objects/water.yaml. Here: hulls made from a few numbers, the
// things of the edge, and one rule of places (layout) that the near pieces and the thin far ones share, so both show the same things. See things.js.
// A recipe is `name|form|length,beam,freeboard[|under]`, x forward (for things of the edge: towards the water), y left, z = 0 on the water.
import { hash, clamp, RAD } from '../math.js'; import { rgb } from '../kit.js'; import { SHAPE, from } from '../thin.js';
const M = 111195, TAU = Math.PI * 2;

// ---------------------------------------------------------------- shapes
const WHITE = '#eceae4', WOOD = '#7a5a3c', OLD = '#57432f', DARK = '#232528', STEEL = '#8d9296', RED = '#8a2c22', ROCK = '#77736b', STONE = '#a59f93', W3 = [255, 255, 255];
const CARGO = ['#a33a2a', '#2b5a8c', '#c7c3ba', '#3d6b47', '#c9792a', '#6a3f2e'];
/** a four-cornered face that looks towards `out` */
const face = (o, a, b, c, d, out, col, mat) => { const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], s = (u[1] * v[2] - u[2] * v[1]) * out[0] + (u[2] * v[0] - u[0] * v[2]) * out[1] + (u[0] * v[1] - u[1] * v[0]) * out[2]; return s < 0 ? o.m.quad(d, c, b, a, col, mat) : o.m.quad(a, b, c, d, col, mat); };
const tri = (o, a, b, c, col, mat) => { o.m.tri(a, b, c, col, mat); o.m.tri(c, b, a, col, mat); };
const box = (o, x0, x1, y0, y1, z0, z1, col, mat) => o.m.box(x0, x1, y0, y1, z0, z1, col, mat);
const rod = (o, a, b, r, col, mat, n = 5, r1 = r) => o.m.rod(a, b, r, r1, n, col, mat);
/** a hull from a few numbers. bow, stern: width of the end as a part of the beam; sheer: how much higher the ends are (bow, stern), metres; floor: the deck (or the inside of an open boat) as a part of the freeboard */
function hull(o, L, B, F, { bow = .04, stern = .8, up = 0, back = 0, floor = 1, deck = WOOD, col = W3, mat = o.TINT, boot = 0 } = {}) {
  const T = [0, .1, .3, .68, .86, 1], W = [stern, stern + (1 - stern) * .55, 1, 1, .7 + bow * .3, bow], S = T.map((t, i) => { const x = (t - .5) * L, y = W[i] * B / 2, z = F + (t > .5 ? up : back) * (2 * t - 1) ** 4; return { x, y, z, xk: x * (i === 0 || i === 5 ? .9 : 1), yk: y * .7, d: Math.min(z, F * floor) }; });
  const low = -Math.min(.35 * F + .1, 1.5);
  for (let i = 0; i < 5; i++) { const a = S[i], b = S[i + 1];
    for (const s of [1, -1]) { const k = boot ? [a.xk + (a.x - a.xk) * .5, s * (a.yk + a.y) / 2] : null, l = boot ? [b.xk + (b.x - b.xk) * .5, s * (b.yk + b.y) / 2] : null;
      if (boot) { face(o, [a.xk, s * a.yk, low], [b.xk, s * b.yk, low], [l[0], l[1], boot], [k[0], k[1], boot], [0, s, 0], RED); face(o, [k[0], k[1], boot], [l[0], l[1], boot], [b.x, s * b.y, b.z], [a.x, s * a.y, a.z], [0, s, 0], col, mat); }
      else face(o, [a.xk, s * a.yk, low], [b.xk, s * b.yk, low], [b.x, s * b.y, b.z], [a.x, s * a.y, a.z], [0, s, 0], col, mat); }
    face(o, [a.x, -a.y, a.d], [b.x, -b.y, b.d], [b.x, b.y, b.d], [a.x, a.y, a.d], [0, 0, 1], deck); }
  for (const [p, s] of [[S[0], -1], [S[5], 1]]) face(o, [p.xk, -p.yk, low], [p.xk, p.yk, low], [p.x, p.y, p.z], [p.x, -p.y, p.z], [s, 0, 0], col, mat);
  return S;
}
const outboard = (o, L, F) => { box(o, -L / 2 - .4, -L / 2, -.18, .18, F * .5, F + .45, DARK); rod(o, [-L / 2 - .25, 0, F * .5], [-L / 2 - .25, 0, -.4], .05, STEEL, o.METAL, 3); };
const thwarts = (o, L, B, F) => { for (const t of [-.22, .08]) box(o, t * L, t * L + .25, -B * .42, B * .42, F * .72, F * .8, WOOD); };
/** a house on deck with a band of windows */
function house(o, x0, x1, w, z0, z1, col = WHITE, mat, lamps) { box(o, x0, x1, -w, w, z0, z1, col, mat); const h = z1 - z0; box(o, x0 - .03, x1 + .03, -w - .03, w + .03, z0 + h * .48, z0 + h * .8, DARK, o.GLASS); if (lamps) for (const s of [1, -1]) for (let k = 0; k < lamps; k++) { const x = x0 + (x1 - x0) * (k + .5) / lamps; box(o, x - .12, x + .12, s * w, s * (w + .06), z0 + h * .2, z0 + h * .32, '#ffe0a8', o.LIGHT); } }
const lamp = (o, x, y, z, r = .14) => box(o, x - r, x + r, y - r, y + r, z, z + r * 2, '#f4f2e8', o.LIGHT);
const funnel = (o, x, z, r, h, col) => { rod(o, [x, 0, z], [x - h * .15, 0, z + h], r, col, o.PLAIN, 8, r * .8); rod(o, [x - h * .15, 0, z + h], [x - h * .17, 0, z + h * 1.15], r * .82, DARK, o.PLAIN, 8); };
const BOATS = {
  skiff(o, L, B, F) { hull(o, L, B, F, { floor: .35, stern: .75, up: .25 }); thwarts(o, L, B, F); outboard(o, L, F); },
  rowing(o, L, B, F) { hull(o, L, B, F, { floor: .3, stern: .6, up: .15 }); thwarts(o, L, B, F); for (const s of [1, -1]) rod(o, [0, s * B * .3, F], [-L * .25, s * B * .95, F * .6], .04, WOOD, o.PLAIN, 3); },
  painted(o, L, B, F) { hull(o, L, B, F, { floor: .45, stern: .3, up: .9, back: .45 }); thwarts(o, L, B, F); outboard(o, L, F); for (const s of [1, -1]) { tri(o, [L * .5, s * B * .03, F + .9], [L * .27, s * (B * .47), F + .1], [L * .3, s * B * .46, F * .5], '#e2b52b'); tri(o, [L * .5, s * B * .04, F + .75], [L * .3, s * B * .48, F * .5], [L * .34, s * B * .44, F * .15], '#c9372c'); box(o, -L * .2, L * .2, s * B * .49, s * B * .505, F * .55, F * .82, '#f0f0ec'); } },
  dugout(o, L, B, F) { hull(o, L, B, F, { floor: .25, stern: .12, bow: .08, up: .1, back: .08, col: OLD, mat: o.PLAIN, deck: WOOD }); },
  pirogue(o, L, B, F) { hull(o, L, B, F, { floor: .45, stern: .03, bow: .03, up: 1.2, back: .9 }); thwarts(o, L, B, F); for (const s of [1, -1]) { box(o, -L * .3, L * .3, s * B * .49, s * B * .51, F * .5, F * .72, '#f0e8c8'); box(o, -L * .3, L * .3, s * B * .49, s * B * .51, F * .25, F * .45, '#b8342a'); } outboard(o, L * .8, F); },
  longtail(o, L, B, F) { hull(o, L, B, F, { floor: .4, stern: .6, up: 1.3 }); thwarts(o, L, B, F); box(o, -L * .42, -L * .34, -.3, .3, F, F + .5, DARK, o.METAL); rod(o, [-L * .38, 0, F + .35], [-L * .5 - 2.6, 0, -.15], .06, STEEL, o.METAL, 3); for (const [z, c] of [[.05, '#c9372c'], [.3, '#e2b52b'], [.55, '#2f8a4a']]) box(o, L * .47, L * .5, -.09, .09, F + .8 + z, F + 1 + z, c); },
  sampan(o, L, B, F) { hull(o, L, B, F, { floor: .5, stern: .55, bow: .4, up: .45, back: .25 }); const x0 = -L * .2, x1 = L * .12, w = B * .46, P = [[-w, F * .5], [-w * .8, F + .7], [0, F + 1], [w * .8, F + .7], [w, F * .5]]; for (let i = 0; i < 4; i++) face(o, [x0, ...P[i]], [x1, ...P[i]], [x1, ...P[i + 1]], [x0, ...P[i + 1]], [0, P[i][0] + P[i + 1][0], 1], '#9a8458'); },
  outrigger(o, L, B, F) { hull(o, L, B, F, { floor: .5, stern: .1, bow: .03, up: .5, back: .3 }); for (const s of [1, -1]) { rod(o, [-L * .32, s * (B / 2 + 1.5), .12], [L * .32, s * (B / 2 + 1.5), .12], .09, '#b59a5e'); for (const x of [-L * .18, L * .18]) rod(o, [x, 0, F], [x, s * (B / 2 + 1.5), .2], .05, WOOD, o.PLAIN, 3); } box(o, -L * .3, -L * .22, -.15, .15, F, F + .35, DARK); },
  coracle(o, L, B, F) { const n = 10; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, r = L / 2, p = (t, k, z) => [Math.cos(t) * r * k, Math.sin(t) * r * k, z]; face(o, p(a, .7, -.1), p(b, .7, -.1), p(b, 1, F), p(a, 1, F), [Math.cos(a), Math.sin(a), 0], '#2b2622'); tri(o, [0, 0, .08], p(a, .75, .08), p(b, .75, .08), WOOD); } },
  medboat(o, L, B, F) { hull(o, L, B, F, { floor: .75, stern: .2, up: .55, back: .3, deck: '#b59a72' }); for (const s of [1, -1]) box(o, -L * .3, L * .3, s * B * .49, s * B * .51, F * .65, F * .9, '#f2f0e8'); house(o, -L * .25, -L * .02, B * .25, F * .75, F + .9, '#f2f0e8'); rod(o, [L * .1, 0, F], [L * .1, 0, F + 2], .05, WOOD, o.PLAIN, 3); },
  dhow(o, L, B, F, under) { hull(o, L, B, F, { floor: .8, stern: .65, bow: .03, up: F * .9, back: F * .7, col: W3, deck: '#9a7a52' }); box(o, -L * .48, -L * .3, -B * .34, B * .34, F, F + 1.1, WOOD); const H = L * .55, m = [L * .05 + H * .17, 0, F + H]; rod(o, [L * .05, 0, F * .7], m, L * .012, OLD); const a = [L * .42, 0, F + H * .28], b = [-L * .3, 0, F + H * 1.3]; rod(o, a, b, L * .007, OLD, o.PLAIN, 4); if (under) tri(o, a, b, [-L * .25, .15, F + 1.4], '#d9ceb2'); else rod(o, [a[0], .12, a[2]], [b[0], .12, b[2]], L * .014, '#cbbf9f', o.PLAIN, 5); },
  yacht(o, L, B, F, under) { hull(o, L, B, F, { stern: .7, up: F * .15, deck: '#d8d2c2' }); house(o, -L * .2, L * .12, B * .3, F, F + .55); const H = L * 1.3, mx = L * .08; rod(o, [mx, 0, F], [mx, 0, F + H], .09, '#c4c7ca', o.METAL, 4, .05); rod(o, [mx, 0, F + 1.5], [mx - L * .42, 0, F + 1.5], .07, '#c4c7ca', o.METAL, 4);
    if (under) { tri(o, [mx - .1, 0, F + H * .97], [mx - L * .42, .25, F + 1.6], [mx - .1, 0, F + 1.6], WHITE); tri(o, [mx, 0, F + H * .9], [L * .48, .1, F + .4], [mx - L * .05, .5, F + 1], WHITE); } else { rod(o, [mx - .2, 0, F + 1.68], [mx - L * .4, 0, F + 1.68], .17, '#24406e'); rod(o, [mx, 0, F + H * .96], [L * .47, 0, F + .2], .04, WHITE, o.PLAIN, 3); } },
  motorboat(o, L, B, F) { hull(o, L, B, F, { stern: .85, up: F * .3, deck: '#d6d0c0' }); house(o, -L * .2, L * .14, B * .36, F, F + 1.1); box(o, -L * .16, -L * .02, -B * .28, B * .28, F + 1.1, F + 1.5, WHITE); box(o, -L / 2 - .5, -L / 2, -B * .3, B * .3, .2, .3, WOOD); },
  narrowboat(o, L, B, F) { hull(o, L, B, F, { stern: .6, bow: .15, floor: .9, deck: '#3a3a3e' }); box(o, -L * .38, L * .33, -B * .42, B * .42, F, F + 1, W3, o.TINT); box(o, -L * .38, L * .33, -B * .44, B * .44, F + .35, F + .65, DARK, o.GLASS); box(o, -L * .39, L * .34, -B * .4, B * .4, F + 1, F + 1.1, '#7a2420'); rod(o, [-L * .3, B * .2, F + 1.1], [-L * .3, B * .2, F + 1.6], .09, DARK); },
  trawler(o, L, B, F) { const S = hull(o, L, B, F, { stern: .85, up: F * .7, back: .1, floor: .8, deck: '#8a6f4e' }); house(o, L * .08, L * .28, B * .32, F * .8, F + 2.6, WHITE, o.PLAIN, 1); rod(o, [L * .12, 0, F + 2.6], [L * .12, 0, F + 6], .11, STEEL, o.METAL); lamp(o, L * .12, 0, F + 6); for (const s of [1, -1]) rod(o, [-L * .42, s * B * .38, F * .8], [-L * .42, s * B * .12, F + 3], .14, '#c9572f'); rod(o, [-L * .42, -B * .12, F + 3], [-L * .42, B * .12, F + 3], .14, '#c9572f'); rod(o, [-L * .28, -B * .25, F + .2], [-L * .28, B * .25, F + .2], .55, '#3f6a4a'); rod(o, [L * .1, 0, F + 4], [-L * .38, 0, F + 2.6], .07, STEEL, o.METAL, 3); return S; },
  tug(o, L, B, F) { hull(o, L, B, F, { stern: .8, bow: .3, up: F * .8 }); for (const s of [1, -1]) rod(o, [-L * .35, s * B * .5, F * .8], [L * .3, s * B * .5, F * .8], .35, DARK); house(o, -L * .05, L * .22, B * .3, F, F + 2.8, WHITE, o.PLAIN, 1); house(o, L * .02, L * .18, B * .22, F + 2.8, F + 5); funnel(o, -L * .14, F, 1, 4.5, '#c9372c'); rod(o, [L * .1, 0, F + 5], [L * .1, 0, F + 9], .12, STEEL, o.METAL); lamp(o, L * .1, 0, F + 9); },
  ferry(o, L, B, F) { hull(o, L, B, F, { stern: .9, bow: .3, up: F * .25, deck: '#7f8a80', boot: F * .25 }); house(o, -L * .4, L * .28, B * .46, F, F + 3, WHITE, o.PLAIN, 4); house(o, -L * .33, L * .2, B * .4, F + 3, F + 5.8, WHITE, o.PLAIN, 3); house(o, L * .06, L * .17, B * .28, F + 5.8, F + 8); funnel(o, -L * .2, F + 5.8, B * .08, 3.5, '#24406e'); lamp(o, L * .1, 0, F + 8.2); },
  barge(o, L, B, F) { hull(o, L, B, F, { stern: .85, bow: .55, deck: '#4a4038' }); for (let k = 0; k < 5; k++) { const x = -L * .24 + k * L * .13; box(o, x, x + L * .11, -B * .38, B * .38, F, F + .9, k % 2 ? '#7b8288' : '#8d6f58'); } house(o, -L * .45, -L * .34, B * .34, F, F + 2.8, WHITE, o.PLAIN, 1); lamp(o, -L * .4, 0, F + 3); },
  sandbarge(o, L, B, F) { hull(o, L, B, F, { stern: .7, bow: .35, up: F * .5, deck: OLD, col: W3 }); for (let k = 0; k < 4; k++) { const x = -L * .2 + k * L * .15, r = L * .08, w = B * .4, t = [x, 0, F + B * .22]; const P = [[x - r, -w, F], [x + r, -w, F], [x + r, w, F], [x - r, w, F]]; for (let i = 0; i < 4; i++) o.m.tri(P[i], P[(i + 1) % 4], t, '#b9a276'); } house(o, -L * .45, -L * .32, B * .32, F, F + 2.2, '#3f6a8c'); },
  cruise(o, L, B, F) { hull(o, L, B, F, { stern: .9, up: F * .2, deck: '#b9b4a8', boot: 2 }); for (let k = 0; k < 7; k++) house(o, -L * (.44 - k * .012), L * (.33 - k * .025), B * .47, F + k * 3.1, F + (k + 1) * 3.1, WHITE, o.PLAIN, k % 2 ? 7 : 0); house(o, L * .04, L * .14, B * .4, F + 21.7, F + 25); funnel(o, -L * .2, F + 21.7, B * .14, 12, '#24406e'); lamp(o, L * .1, 0, F + 25, .5); },
  container(o, L, B, F) { hull(o, L, B, F, { stern: .85, up: F * .25, deck: '#6a3a2a', boot: 2.5 }); const n = Math.floor(L * .74 / 15); for (let k = 0; k < n; k++) { const x = -L * .4 + k * 15; if (x > -L * .3 && x < -L * .2) continue; const w = x > L * .3 ? B * .34 : B * .47; for (let s = 0; s < 3; s++) { const y0 = -w + s * w * 2 / 3, h = hash(k, s, 5); box(o, x, x + 13.5, y0, y0 + w * 2 / 3 - .3, F, F + 2.6 * (2 + h % 4), CARGO[(h >>> 4) % CARGO.length]); } } house(o, -L * .29, -L * .23, B * .46, F, F + 26, WHITE, o.PLAIN, 2); funnel(o, -L * .34, F + 12, 2.5, 14, '#24406e'); lamp(o, -L * .26, 0, F + 30, .5); lamp(o, L * .46, 0, F + 8, .5); rod(o, [L * .46, 0, F], [L * .46, 0, F + 8], .3, STEEL, o.METAL); },
  bulk(o, L, B, F) { hull(o, L, B, F, { stern: .85, bow: .15, up: F * .25, deck: '#8a3a2a', boot: 2.5 }); for (let k = 0; k < 7; k++) { const x = -L * .26 + k * L * .098; box(o, x, x + L * .075, -B * .3, B * .3, F, F + 1.6, '#5a6a5a'); } house(o, -L * .44, -L * .34, B * .38, F, F + 17, WHITE, o.PLAIN, 2); funnel(o, -L * .465, F + 6, 2.2, 14, '#2f5a45'); lamp(o, -L * .39, 0, F + 19, .5); rod(o, [L * .46, 0, F], [L * .46, 0, F + 10], .3, STEEL, o.METAL); lamp(o, L * .46, 0, F + 10, .5); },
  tanker(o, L, B, F) { hull(o, L, B, F, { stern: .85, bow: .15, up: F * .2, deck: '#8a4a32', boot: 2.5 }); for (const y of [-1.6, 0, 1.6]) rod(o, [-L * .3, y, F + 1], [L * .4, y, F + 1], .45, '#a9a59a', o.METAL, 4); box(o, L * .03, L * .07, -B * .4, B * .4, F, F + 1.8, STEEL); house(o, -L * .43, -L * .34, B * .4, F, F + 16, WHITE, o.PLAIN, 2); funnel(o, -L * .465, F + 6, 2.2, 13, '#7a2420'); lamp(o, -L * .39, 0, F + 18, .5); rod(o, [L * .45, 0, F], [L * .45, 0, F + 10], .3, STEEL, o.METAL); lamp(o, L * .45, 0, F + 10, .5); },
  carrier(o, L, B, F) { hull(o, L, B, F, { stern: .95, bow: .2, boot: 2.5, deck: '#c9c9c4' }); box(o, -L * .47, L * .36, -B * .48, B * .48, F, F + 18, '#d8d8d2'); house(o, L * .28, L * .35, B * .45, F + 18, F + 21, WHITE, o.PLAIN, 1); funnel(o, -L * .38, F + 18, 2.5, 6, '#24406e'); lamp(o, L * .3, 0, F + 22, .5); },
  naval(o, L, B, F) { const G = '#7d858b'; hull(o, L, B, F, { stern: .75, bow: .02, up: F * .5, deck: '#565d62', boot: .8, col: W3 }); house(o, -L * .2, L * .15, B * .36, F, F + 5, G); house(o, L * .02, L * .12, B * .28, F + 5, F + 8, G); rod(o, [-L * .02, 0, F + 5], [-L * .02, 0, F + 19], .5, G, o.METAL, 4, .2); funnel(o, -L * .12, F + 5, 1.6, 5, G); box(o, L * .26, L * .31, -2, 2, F, F + 2.4, G); rod(o, [L * .3, 0, F + 1.6], [L * .38, 0, F + 2], .18, DARK); lamp(o, -L * .02, 0, F + 19, .25); },
};
const EDGES = {
  jetty(o, L, B) { box(o, -3, L - 3, -B / 2, B / 2, .75, .95, WOOD); for (let x = 1; x < L - 3; x += 3.2) for (const s of [-1, 1]) rod(o, [x, s * B * .42, -2], [x, s * B * .42, .9], .13, OLD, o.PLAIN, 4); },
  pontoon(o, L, B) { box(o, -2, L, -B / 2, B / 2, .25, .55, '#b7b2a6'); for (let x = 8; x < L; x += 9) box(o, x - .4, x + .4, -7, 7, .2, .45, '#a8a296'); for (let x = 3; x < L; x += 9) rod(o, [x, B / 2, -2], [x, B / 2, 1.6], .18, DARK, o.PLAIN, 5); },
  posts(o) { for (const [x, y, h] of [[1.5, -2, 1.4], [2, .3, 1.8], [1.6, 2.4, 1.2]]) rod(o, [x, y, -2], [x, y, h], .17, OLD, o.PLAIN, 5); },
  quay(o, L) { box(o, -2.5, .2, -L / 2, L / 2, -3, 1.25, STONE); box(o, -2.5, .3, -L / 2, L / 2, 1.25, 1.45, '#bdb8ad'); for (let y = -L / 2 + 5; y < L / 2; y += 10) { rod(o, [-.35, y, 1.45], [-.35, y, 1.85], .18, DARK, o.PLAIN, 6, .24); box(o, .2, .45, y + 4.4, y + 5, -.2, 1.1, DARK); } },
  ghat(o, L) { for (let k = 0; k < 11; k++) box(o, -11 + k * 1.3, -9.7 + k * 1.3, -L / 2, L / 2, -2.5, 3.6 - k * .42, k % 2 ? '#b08c6a' : '#c3a27e'); for (const y of [-L * .3, L * .18]) box(o, -5, 2.5, y, y + 3, -2, 1.1, '#a98565'); },
  slip(o, L, B) { face(o, [-L * .6, -B / 2, 1.6], [-L * .6, B / 2, 1.6], [L * .4, B / 2, -.9], [L * .4, -B / 2, -.9], [0, 0, 1], '#9a968e'); for (const s of [1, -1]) box(o, -L * .6, -L * .1, s * B / 2 - .2, s * B / 2 + .2, -1, 1.7, STONE); },
  rocks(o, L, B) { for (let i = 0; i < 44; i++) { const h = hash(i, 7), y = -L / 2 + (i % 22 + .5) * L / 22, x = ((i < 22 ? -1 : 1) * .5 + (h & 15) / 40) * B * .5, r = 1 + (h >>> 4 & 7) / 6, z = i < 22 ? 1.6 : .7, t = [x + (h >>> 8 & 3) * .2, y, z]; const P = [[x - r, y - r, -1.5], [x + r, y - r, -1.5], [x + r, y + r, -1.5], [x - r, y + r, -1.5]]; for (let k = 0; k < 4; k++) o.m.tri(P[k], P[(k + 1) % 4], t, k % 2 ? ROCK : '#8a857b'); } },
  buoy(o) { rod(o, [0, 0, -.4], [0, 0, 1.1], .8, W3, o.TINT, 8); rod(o, [0, 0, 1.1], [0, 0, 2.8], .5, W3, o.TINT, 8, .12); lamp(o, 0, 0, 2.8, .12); },
  ring(o, L) { const n = 18, r = L / 2; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = [Math.cos(a) * r, Math.sin(a) * r], q = [Math.cos(b) * r, Math.sin(b) * r]; rod(o, [...p, .2], [...q, .2], .3, DARK, o.PLAIN, 4); if (i % 2 === 0) { rod(o, [...p, .2], [...p, 1.3], .08, DARK, o.PLAIN, 3); rod(o, [...p, 1.3], [Math.cos(b + TAU / n) * r, Math.sin(b + TAU / n) * r, 1.3], .05, DARK, o.PLAIN, 3); } } },
  stiltnet(o, L) { box(o, -4, 1, -2, 2, .8, 1, WOOD); for (const x of [-3.5, .5]) for (const y of [-1.7, 1.7]) rod(o, [x, y, -2], [x, y, .9], .12, OLD, o.PLAIN, 4); const top = [L * .45, 0, 6.5]; rod(o, [-1, -1.2, 1], top, .14, OLD); rod(o, [-1, 1.2, 1], top, .14, OLD); rod(o, [-1, 0, 1], [-4.5, 0, 6], .12, OLD); rod(o, [-4.5, 0, 6], top, .03, DARK, o.PLAIN, 3);
    const C = [[L * .45 - 6, -6, 1.4], [L * .45 + 6, -6, .5], [L * .45 + 6, 6, .5], [L * .45 - 6, 6, 1.4]]; C.forEach((p, i) => { rod(o, top, p, .07, OLD, o.PLAIN, 3); rod(o, p, C[(i + 1) % 4], .03, DARK, o.PLAIN, 3); }); face(o, ...C, [0, 0, 1], '#565a55', 11); for (let k = 0; k < 4; k++) rod(o, [-4.5 + k * .3, -.6 + k * .4, 6 - k * .2], [-4.5 + k * .3, -.6 + k * .4, 2.5], .04, DARK, o.PLAIN, 3); },
  crane(o) { for (const x of [-22, -2]) for (const y of [-9, 9]) box(o, x - .8, x + .8, y - .8, y + .8, 0, 42, W3, o.TINT); for (const y of [-9, 9]) box(o, -22, -2, y - .5, y + .5, 14, 15.2, W3, o.TINT); for (const x of [-22, -2]) box(o, x - .6, x + .6, -9, 9, 40, 42, W3, o.TINT);
    for (const y of [-3.4, 3.4]) box(o, -36, 52, y - .7, y + .7, 42, 44.6, W3, o.TINT); for (const x of [-36, -18, 4, 28, 51]) box(o, x, x + 1, -3.4, 3.4, 43, 44, W3, o.TINT); for (const y of [-3.4, 3.4]) { rod(o, [-2, y, 44], [-6, y, 66], .5, W3, o.TINT, 4); rod(o, [-22, y, 44], [-6, y, 66], .4, W3, o.TINT, 4); rod(o, [-6, y, 66], [46, y, 45], .18, STEEL, o.METAL, 3); rod(o, [-6, y, 66], [-35, y, 45], .18, STEEL, o.METAL, 3); }
    box(o, -34, -22, -4, 4, 44.6, 49, WHITE); box(o, 14, 17, -1.6, 1.6, 39, 42, DARK, o.GLASS); for (const x of [-22, -2]) lamp(o, x, 9.9, 24, .3); lamp(o, -6, 0, 66, .4); },
  stack(o) { for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) { const h = hash(i, k, 11), y = -9 + i * 3, x = -13 + k * 13; box(o, x, x + 12.2, y, y + 2.44, 0, 2.6 * (2 + h % 3), CARGO[(h >>> 5) % CARGO.length]); } },
  shed(o, L, B) { const w = B / 2, y = L / 2; box(o, -w, w, -y, y, 0, 6, W3, o.TINT); for (const s of [1, -1]) face(o, [0, -y, 9.5], [0, y, 9.5], [s * w * 1.04, y, 5.9], [s * w * 1.04, -y, 5.9], [s, 0, 2], '#8b8e8c', 10); for (const s of [1, -1]) tri(o, [-w, s * y, 6], [w, s * y, 6], [0, s * y, 9.4], '#b9b4a6'); for (let k = -y + 6; k < y; k += 12) box(o, w, w + .1, k - 2, k + 2, 0, 4.4, DARK); },
};
const make = set => (MADE, _, form, dims, under) => { const o = { ...MADE, m: new MADE.Mesh() }, [L, B, F] = dims.split(',').map(Number); set[form](o, L, B, F, !!under); return o.m.done(); };
export const shapes = { boat: make(BOATS), yacht: make(BOATS), vessel: make(BOATS), ship: make(BOATS), shorething: make(EDGES), bigthing: make(EDGES) };
export const reach = { boat: 420, yacht: 700, vessel: 1600, ship: 2600, shorething: 700, bigthing: 2200 };
export const recipe = (k, under) => `${k.shape}|${k.parts.form}|${[k.size_m[1], k.size_m[0], k.parts.free ?? 1].join()}${under ? '|1' : ''}`;
export const samples = ['boat|painted|9,2.2,0.9', 'boat|dhow|16,4.4,1.6', 'boat|longtail|10,1.5,0.6', 'boat|outrigger|6,0.7,0.5', 'boat|pirogue|12,1.8,0.8', 'boat|sampan|7,1.9,0.6', 'yacht|yacht|11,3.5,1.1|1', 'yacht|motorboat|9,3,1', 'vessel|trawler|20,5.8,1.8', 'ship|container|300,48,12', 'ship|bulk|230,32,8', 'bigthing|crane|80,30,0'];

// ---------------------------------------------------------------- the world: ports and sea lanes (data/objects/water.yaml)
const WORLD = new WeakMap();
/** ports: {lat, lon, what, size}; lanes: segments with the length before them and ships per 100 km */
export function world(tree) {
  let w = WORLD.get(tree); if (w) return w; const P = tree.raw.sea_traffic.parts;
  const ports = P.ports.map(s => { const [name, lat, lon, what] = s.split(','); return { name, lat: +lat, lon: +lon, what: what.slice(0, -1), size: +what.slice(-1) }; });
  const lanes = P.lanes.map(([name, per, wide, line], id) => { let s = 0; const at = line.split(' ').map(p => p.split(',').map(Number)); return { name, per, wide, id, seg: at.slice(1).map((b, i) => { const a = at[i], l = Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(a[0] * RAD)) * M, o = { a, b, l, s }; s += l; return o; }) }; });
  WORLD.set(tree, w = { ports, lanes }); return w;
}
const R = (h, k) => hash(h, k) / 4294967296;
/** the cells of a lattice over the whole Earth, `step` metres wide, whose own point this piece owns: f(e, n, h) */
function lattice(F, step, salt, f) {
  const dLat = step / M, half = F.size * .5 + step, la0 = F.lat - half / M, la1 = F.lat + half / M, q = [0, 0];
  for (let j = Math.floor(la0 / dLat); j <= Math.ceil(la1 / dLat); j++) {
    const dLon = step / (M * Math.max(.05, Math.cos(Math.round(j * dLat) * RAD))), w = half / (M * Math.max(.05, Math.cos(F.lat * RAD)));
    for (let i = Math.floor((F.lon - w) / dLon); i <= Math.ceil((F.lon + w) / dLon); i++) { const h = hash(j, i, salt); F.plane(j * dLat, i * dLon, q); if (F.own(q[0], q[1])) f(q[0], q[1], h); }
  }
}
const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
const RING = Array.from({ length: 24 }, (_, i) => [Math.cos(i * Math.PI / 12), Math.sin(i * Math.PI / 12)]);
/** what a piece knows of its water. S: { F, tree, where(lat, lon), lived, cities, level } */
function sea(S) {
  const F = S.F, q = [0, 0, 0, 0], W = (e, n) => (F.at.into(e, n, q), q[3]);
  /** water from here to there, at most `far` metres, the way (x, y) */
  const run = (e, n, x, y, far) => { let was = 0; for (let d = 15; d < far; d = d * 1.5 + 5) { if (W(e + x * d, n + y * d) >= 0) return was; was = d; } return far; };
  const around = (e, n, far = 400) => { const d = DIRS.map(([x, y]) => run(e, n, x, y, far)); let w = 1e9, long = 0, axis = 0, near = far; for (let i = 0; i < 4; i++) { const l = d[i] + d[i + 4]; w = Math.min(w, l); if (l > long) { long = l; axis = i; } } for (const v of d) near = Math.min(near, v); return { width: w, near, axis: axis * Math.PI / 4, d }; };
  /** is there water under a hull of this length and beam, deep enough? */
  const floats = (e, n, yaw, L, B, deep) => { if (W(e, n) > -deep) return false; const c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b] of [[.5, 0], [-.5, 0], [.25, .6], [.25, -.6], [-.25, .6], [-.25, -.6]]) if (W(e + c * a * L - s * b * B, n + s * a * L + c * b * B) > -deep * .6) return false; return true; };
  return { W, run, around, floats };
}
/** every boat, ship and thing at the water on a piece: emit(kind, e, n, yaw, length factor, colour, how: { under, dry, seed }) */
export function layout(S, emit) {
  const { F, tree, level: l } = S, { W, around, floats } = sea(S), place = tree.place(F.lat, F.lon), G = tree.raw.craft.parts, say = v => tree.value(v, place), { ports, lanes } = world(tree), cl = Math.cos(F.lat * RAD), here = [0, 0], reachM = F.size * .75;
  if (Math.abs(F.lat) > 75) return;
  const near = ports.filter(p => Math.abs(p.lat - F.lat) < .3 && Math.abs(p.lon - F.lon) * cl < .3).map(p => { F.plane(p.lat, p.lon, here); return { ...p, e: here[0], n: here[1] }; });
  const port = (e, n, what, r) => near.find(p => what.some(w => p.what.includes(w)) && Math.hypot(e - p.e, n - p.n) < r * Math.sqrt(p.size));
  if (S.hold) { // the yard behind the quay: nobody lives there
    if (near.some(p => /[cb]/.test(p.what))) shoreline(S, W, 45, 405, (e, n, nx, ny) => { const p = port(e, n, ['c', 'b'], 1100); if (!p) return; const d = p.what.includes('c') ? 240 : 90, at = (u, v) => [e - nx * u - ny * v, n - ny * u + nx * v]; S.hold([at(-4, -30), at(-4, 30), at(d, 30), at(d, -30)]); });
    return;
  }
  /** one thing of a group or a kind, sized and painted by its own number */
  const one = (id, h) => { const k = tree.raw[id].group ? tree.pick(id, place, h) : tree.kind(id); if (!k) return null; const d = tree.differ(k, place, h), long = d.long ?? 1; return { k, long, L: k.size_m[1] * long, B: k.size_m[0] * (.4 + .6 * long), col: d.paint || '#e8e6e0', deep: k.parts.deep ?? .3 }; };
  const put = (o, e, n, yaw, how) => emit(o.k, e, n, yaw, o.long, o.col, how || {});
  const afloat = (id, h, e, n, yaw, how) => { const o = one(id, h); if (o && floats(e, n, yaw, o.L, o.B, o.deep)) { put(o, e, n, yaw, how); return o; } return null; };
  const settled = (lat, lon) => { let best = 0; for (const p of S.lived?.list || []) { if (p.kind === 1) continue; const d = Math.hypot((lat - p.lat) * M, (lon - p.lon) * M * cl) - (p.r || 200); if (d < 900) best = Math.max(best, 1 - Math.max(0, d) / 900); } for (const p of S.cities) if (Math.hypot(lat - p[1], (lon - p[2]) * cl) * M < 900 + Math.sqrt(p[3]) * 4) best = 1; return best; };
  const urban = (lat, lon) => S.lived?.roofs ? S.lived.roofs(lat, lon) : 0;
  const ll = (e, n) => [F.lat + n / M, F.lon + e / (M * cl)];

  // ships: along the lanes, and at anchor off the great ports
  const ship = (e, n, yaw, h, under, wide) => {
    if (!F.own(e, n)) return; if (W(e, n) > -4) { if (!wide) return; let ok = false; const x = -Math.sin(yaw), y = Math.cos(yaw); for (let d = 60; d <= wide && !ok; d += 60) for (const s of [1, -1]) if (W(e + x * d * s, n + y * d * s) < -4) { let far = d; while (far < d + 600 && W(e + x * (far + 40) * s, n + y * (far + 40) * s) < -4) far += 40; e += x * (d + far) / 2 * s; n += y * (d + far) / 2 * s; ok = true; break; } if (!ok) return; }
    const a = around(e, n, 500); if (a.width < 900) { const t = a.axis; yaw = Math.cos(t - yaw) < 0 ? t + Math.PI : t; }
    for (const id of ['merchant', 'working']) { const o = afloat(id, hash(h, id.length), e, n, yaw, { under, seed: h }); if (o) return; }
  };
  for (const L of lanes) for (const g of L.seg) {
    const pad = (reachM + L.wide) / M + .02; if (Math.min(g.a[0], g.b[0]) - pad > F.lat || Math.max(g.a[0], g.b[0]) + pad < F.lat || Math.min(g.a[1], g.b[1]) - pad / cl > F.lon || Math.max(g.a[1], g.b[1]) + pad / cl < F.lon) continue;
    const gap = 1e5 / L.per, a = [0, 0], b = [0, 0]; F.plane(g.a[0], g.a[1], a); F.plane(g.b[0], g.b[1], b); const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    // the middle of the lane near this piece, in slots of its own length, so only those are looked at
    const mid = clamp(-(a[0] * dx + a[1] * dy) / (len * len), 0, 1) * g.l, k0 = Math.ceil((g.s + Math.max(0, mid - reachM * 2 - L.wide)) / gap), k1 = Math.floor((g.s + Math.min(g.l - 1, mid + reachM * 2 + L.wide)) / gap);
    for (let k = k0; k <= k1; k++) { const h = hash(L.id, k, 401), side = R(h, 1) < .5 ? 1 : -1, t = clamp((k * gap - g.s) / g.l + (R(h, 2) - .5) * gap * .7 / g.l, 0, 1), off = side * (.1 + .4 * R(h, 3)) * L.wide; ship(a[0] + dx * t + dy / len * off, a[1] + dy * t - dx / len * off, Math.atan2(dy * side, dx * side), h, true, Math.max(600, L.wide)); }
  }
  for (const p of ports) {
    if (p.size < 2 || !/[cbo]/.test(p.what) || Math.abs(p.lat - F.lat) > .3 || Math.abs(p.lon - F.lon) * cl > .3) continue; F.plane(p.lat, p.lon, here); const [pe, pn] = here, wind = R(hash(Math.round(p.lat * 100), 3), 1) * TAU;
    for (let k = 0; k < p.size * p.size * 4; k++) { const h = hash(Math.round(p.lat * 1000), Math.round(p.lon * 1000), k), r = 1500 + 13000 * R(h, 1), t = R(h, 2) * TAU, e = pe + Math.cos(t) * r, n = pn + Math.sin(t) * r; if (F.own(e, n) && W(e, n) < -4 && around(e, n, 300).near >= 150) ship(e, n, wind + (R(h, 3) - .5) * .5, h, false); }
  }
  // alongside the quays of the great ports
  if (near.some(p => /[cbon]/.test(p.what))) lattice(F, 400, 403, (e, n, h) => {
    const p = port(e, n, ['c', 'b', 'o', 'n'], 1500); if (!p || W(e, n) >= 0 || R(h, 1) > G.berths_taken[0] + p.size * G.berths_taken[1]) return; const a = around(e, n, 300); if (a.near > 120) return; let i = 0; while (a.d[i] !== a.near) i++; const yaw = i * Math.PI / 4 + Math.PI / 2, o = one(p.what.includes('n') && R(h, 2) < G.navy_at_navy_quay ? 'naval_ship' : p.what.includes('c') && R(h, 3) < G.boxes_at_box_quay ? 'container_ship' : 'merchant', h); if (!o) return;
    const move = a.near - o.B / 2 - 6, x = DIRS[i][0] * move, y = DIRS[i][1] * move; if (floats(e + x, n + y, yaw, o.L, o.B, o.deep)) put(o, e + x, n + y, yaw, { seed: h });
  });
  // cranes, boxes and sheds behind the quays of container and freight ports
  if (l >= 11 && near.some(p => /[cb]/.test(p.what))) shoreline(S, W, 45, 405, (e, n, nx, ny, h) => {
    const p = port(e, n, ['c', 'b'], 1100); if (!p) return; const yaw = Math.atan2(ny, nx), land = (d, o, back = 0) => { const x = e - nx * d, y = n - ny * d, w = W(x - nx * back, y - ny * back); if (o && w > .5 && w < 12) put(o, x, y, yaw, { dry: true, seed: h }); };
    if (p.what.includes('c')) { land(2, R(h, 1) < 45 / G.crane_every_m ? one('gantry_crane', h) : null, 14); land(70, R(h, 2) < 45 / G.stack_every_m[0] ? one('container_stack', hash(h, 2)) : null); land(120, R(h, 3) < 45 / G.stack_every_m[1] ? one('container_stack', hash(h, 3)) : null); land(210, R(h, 4) < 45 / G.shed_every_m[0] ? one('warehouse_row', hash(h, 4)) : null); } else land(45, R(h, 2) < 45 / G.shed_every_m[1] ? one('warehouse_row', h) : null);
    put(one('quay_wall', h), e, n, yaw, { seed: h });
  });
  if (l < 13) return;

  // the water's edge
  shoreline(S, W, 42, 407, (e, n, nx, ny, h) => {
    const [lat, lon] = ll(e, n); if (port(e, n, ['c', 'b'], 1100)) return; const yaw = Math.atan2(ny, nx), along = yaw + Math.PI / 2, a = around(e + nx * 25, n + ny * 25, 400), u = urban(lat, lon), v = settled(lat, lon), marina = port(e, n, ['m'], 650), fishing = port(e, n, ['k', 'f'], 600);
    if (W(e + nx * 12, n + ny * 12) >= 0) return; const fresh = F.height(F.at(e, n)) > 6, wide = a.width > 90;
    const edge = (id, d = 0, turn = 0, dry) => { const x = e + nx * d, y = n + ny * d, o = one(id, hash(h, id.length, 3)); if (o && (!dry || W(x, y) > .1 && W(x, y) < 4)) put(o, x, y, yaw + turn, { dry, seed: h }); return o; };
    const moored = (id, d, turn, k = 0) => afloat(id, hash(h, 11, k), e + nx * d, n + ny * d, turn, { seed: hash(h, k) });
    if (wide && (marina ? R(h, 1) < .8 : u > .06 && !fresh && R(h, 1) < say(G.marina) * .12)) { // a pontoon with its boats side by side
      if (W(e + nx * 45, n + ny * 45) >= -.8) return; edge('pontoon'); for (let k = 0; k < 8; k++) { const d = 8 + (k >> 1) * 9 + 4, s = k & 1 ? 1 : -1; if (R(h, 20 + k) < G.berth_filled) moored(R(h, 30 + k) < G.sail ? 'sail_yacht' : 'motor_boat', d, along + (s > 0 ? Math.PI : 0), k + 1); if (R(h, 50 + k) < .5) afloat(R(h, 60 + k) < G.sail ? 'sail_yacht' : 'motor_boat', hash(h, 70 + k), e + nx * (d - 4) - ny * s * 6, n + ny * (d - 4) + nx * s * 6, yaw, {}); }
    } else if (u > .13) { // built edge of a town
      const ghat = fresh && a.width > 60 && say(G.ghats); if (ghat) { if (R(h, 2) < ghat) edge('ghat_steps'); if (R(h, 3) < G.ghat_boats) moored('small_boat', 7, along); return; }
      if (R(h, 2) < say(G.walled)) edge('quay_wall'); else if (R(h, 4) < G.town_jetty) edge('jetty');
      if (a.width > 25 && R(h, 3) < say(G.moored)) moored(fishing ? 'trawler' : R(h, 5) < say(G.pleasure) ? 'leisure' : R(h, 6) < G.working ? 'working' : 'small_boat', 5 + 3 * R(h, 7), along + (R(h, 8) < .5 ? Math.PI : 0));
    } else if (v > .1 || fishing) { // a village or the edge of a town: boats drawn up and lying off
      const many = say(G.beach_boats) * .042 * (.4 + v) * (fresh ? .35 : 1); for (let k = 0; k < Math.floor(many + R(h, 9)) && k < 4; k++) { const o = one('small_boat', hash(h, 80 + k)); if (!o) break; const d = -(o.L / 2 + 1 + R(h, 90 + k) * 5), s = (k - 1.2) * (o.B + 1.6) + R(h, 95 + k), x = e + nx * d - ny * s, y = n + ny * d + nx * s, w = W(x, y); if (w > .05 && w < 3.5) put(o, x, y, yaw + Math.PI + (R(h, 99 + k) - .5) * .4, { dry: true, seed: hash(h, k) }); }
      if (R(h, 10) < G.village.boat * v) moored('small_boat', 9 + 14 * R(h, 11), R(h, 12) * TAU); if (R(h, 13) < G.village.jetty) edge('jetty'); if (R(h, 14) < G.village.post) edge('mooring_post'); if (R(h, 15) < say(G.stilt_nets)) edge('stilt_net'); if (R(h, 16) < G.village.slipway) edge('slipway');
      if (fishing) { if (R(h, 17) < G.fishing_port.trawler) moored('trawler', 8, along); if (R(h, 18) < G.fishing_port.quay) edge('quay_wall'); }
    } else if (R(h, 19) < G.lonely_boat * say(G.moored) && wide) moored('small_boat', 6, along);
    if (marina && R(h, 24) < .3) edge('breakwater', 85);
  });
  // under way and lying off: rivers, lakes and the sea close to land
  lattice(F, 190, 409, (e, n, h) => {
    const x = e + (R(h, 1) - .5) * 130, y = n + (R(h, 2) - .5) * 130, w = W(x, y); if (w >= -.3) return; const r = R(h, 3); if (r > .4) return;
    const a = around(x, y, 1500), [lat, lon] = ll(x, y), v = settled(lat, lon), fresh = F.height(F.at(x, y)) - w > 6, yaw = R(h, 4) < .5 ? a.axis : a.axis + Math.PI;
    if (a.width < 40 || a.near < 12) return;
    if (a.width < 900 && r < say(G.river_traffic)) { afloat(fresh || R(h, 5) >= G.river_ferry ? 'river_craft' : 'ferry', h, x, y, yaw, { under: true, seed: h }) || afloat('small_boat', h, x, y, yaw, { under: true, seed: h }); return; }
    const cove = port(x, y, ['f', 'm', 'k'], 2000); if ((a.near < 700 || v > 0 || cove) && R(h, 6) < (G.craft_afloat[0] + G.craft_afloat[1] * v + (cove ? G.craft_afloat[2] : 0)) * say(G.busy_water)) afloat(R(h, 7) < say(G.pleasure) ? 'leisure' : 'small_boat', h, x, y, R(h, 8) * TAU, { under: R(h, 9) < .6, seed: h });
    else if (!fresh && r < G.trawler_at_sea) afloat('trawler', h, x, y, R(h, 8) * TAU, { under: true, seed: h });
  });
  // fish farms in sheltered water, buoys at the ways into ports
  const farms = say(G.fish_farms);
  if (farms > 0) lattice(F, 900, 411, (e, n, h) => { if (R(h, 1) > farms) return; const a = around(e, n, 500); if (W(e, n) > -4 || a.near < 80 || a.near > 400) return; const c = Math.cos(a.axis), s = Math.sin(a.axis); for (let k = 0; k < 8; k++) { const u = (k % 4 - 1.5) * 42, v = ((k >> 2) - .5) * 42, x = e + c * u - s * v, y = n + s * u + c * v; if (floats(x, y, 0, 32, 32, 3)) put(one('fish_farm_ring', hash(h, 5)), x, y, 0, { seed: h }); } });
  if (near.length) lattice(F, 450, 413, (e, n, h) => { const p = port(e, n, ['c', 'b', 'o', 'f', 'k'], 2200); if (p && R(h, 1) < G.port_buoy && W(e, n) < -2.5 && around(e, n, 200).near > 45) put(one('buoy', h), e, n, 0, { seed: h }); });
}
/** points of the shore, about one for each `step` metres of it: f(e, n, x and y of the way to the water, random number) */
function shoreline(S, W, step, salt, f) {
  lattice(S.F, step, salt, (e, n, h) => {
    const w = W(e, n) < 0;
    for (const [i, x, y] of [[0, step, 0], [1, 0, step]]) {
      if ((W(e + x, n + y) < 0) === w) continue; let lo = 0, hi = 1; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if ((W(e + x * m, n + y * m) < 0) === w) lo = m; else hi = m; }
      const a = e + x * lo, b = n + y * lo; let nx = 0, ny = 0; for (const [c, s] of RING) if (W(a + c * 24, b + s * 24) < 0) { nx += c; ny += s; } const d = Math.hypot(nx, ny); if (d > 1) f(a, b, nx / d, ny / d, hash(h, i, 1));
    }
  });
}

// ---------------------------------------------------------------- near and far
const hex = c => parseInt(c.slice(1), 16);
/** port yards keep houses out, see layout() */
export function claim(c) { const l = c.l ?? 14; if (!c.tree || l < 12 || c.ground_ && !(c.ground_.minD < 0)) return; layout({ F: c.F, tree: c.tree, lived: c.lived, cities: c.cities, level: l, hold: R => c.hold(R) }, () => 0); }
export function piece(c) {
  let wet = false; for (let j = 0; j <= 128 && !wet; j += 4) for (let i = 0; i <= 128; i += 4) if (c.at(i, j)[3] < 0) { wet = true; break; } if (!wet || !c.tree) return;
  layout({ F: c.F, tree: c.tree, lived: c.lived, cities: c.cities, level: 14 }, (k, e, n, yaw, long, col, how) => {
    const p = c.F.at(e, n), up = c.F.up, lift = how.dry ? how.lift || 0 : -p[3], wide = .4 + .6 * long, edge = k.shape === 'shorething' || k.shape === 'bigthing';
    c.props.put(recipe(k, how.under), [p[0] + up[0] * lift, p[1] + up[1] * lift, p[2] + up[2] * lift], yaw, edge ? 1 : long, edge ? 1 : wide, edge ? 1 : Math.sqrt(long), hex(col));
  });
}
const LIN = new Map(), lin = c => { let o = LIN.get(c); if (!o) LIN.set(c, o = rgb(c)); return o; };
/** the thin versions: boxes of the hull, what stands on it and, for cranes, legs and boom. Far pieces carry only what is large enough to show */
export function far(c) {
  if (!c.tree || !(c.ground_.minD < 0)) return; const l = c.l, least = [95, 55, 28, 0, 0][l - 10] ?? 0;
  layout({ F: c.F, tree: c.tree, lived: c.lived, cities: c.cities, level: l }, (k, e, n, yaw, long, col, how) => {
    const P = k.parts, edge = k.shape === 'shorething' || k.shape === 'bigthing', L = k.size_m[1] * (edge ? 1 : long), B = k.size_m[0] * (edge ? 1 : .4 + .6 * long); if (Math.max(L, B) < least || !P.thin) return;
    const p = c.F.at(e, n), base = how.dry ? 0 : -p[3], cs = Math.cos(yaw), sn = Math.sin(yaw), rank = clamp(.55 - L / 500, .02, .9), start = l === 14 ? from(reach[k.shape]) : 0;
    const put = (x, w, d, z0, h, colour, roof = colour, turn = 0) => c.thin.put(SHAPE.box, x ? c.F.at(e + cs * x, n + sn * x) : p, yaw + turn, w, d, h, lin(roof), lin(colour), { rank, from: start, lift: base + z0 + (x ? p[3] - c.F.at(e + cs * x, n + sn * x)[3] : 0) });
    if (k.shape === 'bigthing' && P.form === 'crane') { put(-12, 22, 20, 36, 8, col); put(12, 84, 7, 42, 3, col); for (const x of [-22, -2]) put(x, 2, 19, 0, 36, col); return; }
    if (edge) { const [w, d, h] = P.thin; put(P.form === 'jetty' || P.form === 'pontoon' ? L / 2 : 0, w, d, 0, h, P.form === 'shed' ? col : P.tone, P.roof || P.tone); return; }
    const free = P.free * Math.sqrt(long); put(0, L * .94, B, 0, free, col, P.deck || '#8a8578'); // the hull
    for (const [at, ll, bb, z, h, colour] of P.thin) put(at * L, ll * L, bb * B, free + z, h, colour === 'paint' ? col : colour === 'cargo' ? CARGO[hash(how.seed || 0, Math.round(at * 100) + 60) % CARGO.length] : colour);
  });
}
/** a share of 0 to 1, a form that has a builder, sizes of things that exist */
export function check(raw, need) {
  if (!raw.craft) return; const set = { boat: BOATS, yacht: BOATS, vessel: BOATS, ship: BOATS, shorething: EDGES, bigthing: EDGES };
  for (const id in raw) { let n = raw[id]; if (n.group) continue; let shape = n.shape; for (let u = n; !shape && u.extends; ) shape = (u = raw[u.extends]).shape; need(set[shape]?.[n.parts?.form], `objects/water: ${id}: shape ${shape} has no form ${n.parts?.form}`); }
  for (const s of raw.sea_traffic.parts.ports) need(/^[^,]+,-?[\d.]+,-?[\d.]+,[cbofmnk]+[1-5]$/.test(s), `objects/water: port ${s}: name,lat,lon,letters and size 1..5`);
}
