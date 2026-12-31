// The small things that make a street belong to its country: stalls, goods, cafe tables, signals, bus stops, bins, washing, water pots, heaps, flags; and what takes a
// plot of its own: petrol stations, markets, toll plazas. How many there are where is written in data/objects/street.yaml; see things.js for what a family exports.
// A recipe is `shape|form|variant`; colour and size are the instance's. In every shape x runs along the street, y away from it (the front looks to -y), z up from the ground.
import { meets, hash, part as U, clamp, rect, tally } from '../math.js'; import { SHAPE } from '../thin.js';
const W3 = [255, 255, 255], DARK = '#242527', STEEL = '#8b8e90', WOOD = '#8f7a5e', CONC = '#a8a49b', WHITE = '#e8e6de';
const GOODS = ['#d9572a', '#3f8a3a', '#e2b52b', '#8a2a3a', '#c98f4a', '#e8e4d8', '#6a4a8a', '#2f5fa8', '#c9372c'];

// ---------------------------------------------------------------- shapes
/** a row of small heaps of goods on a flat top */
const FRUIT = [['#d9572a', .042], ['#4f8a35', .05], ['#e2b52b', .045], ['#8a2a3a', .035], ['#b98f5a', .04], ['#d8cfae', .045], ['#5a3a6a', .036], ['#c9372c', .038], ['#87a03a', .05]], BALL = (() => { const t = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, t), V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => p.map(q => q / l)); return [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(f => f.map(i => V[i])); })();
/** what lies there up close: a flat crate with fruit heaped in it, each one of its own */
const heap = (m, x0, x1, y0, y1, z, h, high) => { const [col, r] = FRUIT[h % 9], w = x1 - x0, d = y1 - y0, n = Math.min(16, Math.max(5, Math.round(w * d / (r * r * 4.4)))); m.box(x0, x1, y0, y1, z, z + .03, WOOD); for (const [a, b, c, e] of [[x0, x1, y0, y0 + .012], [x0, x1, y1 - .012, y1], [x0, x0 + .012, y0, y1], [x1 - .012, x1, y0, y1]]) m.box(a, b, c, e, z, z + .075, WOOD, 0, true); const R = Math.min(r * 1.5, Math.sqrt(w * d / n / 3.2)); for (let i = 0; i < n; i++) { const a = i * 2.4 + h % 7, q = Math.sqrt((i + .5) / n), x = (x0 + x1) / 2 + Math.cos(a) * q * (w / 2 - R - .01), y = (y0 + y1) / 2 + Math.sin(a) * q * (d / 2 - R - .01), c = z + .04 + R * .6 + (1 - q) * high * .55, k = R * (.92 + .16 * U(h, i)); for (const f of BALL) m.tri(...f.map(p => [x + p[0] * k, y + p[1] * k, c + p[2] * k]), col); } };
const goods = (m, x0, x1, y0, y1, z, v, nx = 4, ny = 2, high = .2) => { if (m.soft) { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) heap(m, x0 + (x1 - x0) * i / nx + .012, x0 + (x1 - x0) * (i + 1) / nx - .012, y0 + (y1 - y0) * j / ny + .012, y0 + (y1 - y0) * (j + 1) / ny - .012, z, hash(v, i, j + 7), high); return; }  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const h = hash(v, i, j + 7), a = x0 + (x1 - x0) * i / nx, b = y0 + (y1 - y0) * j / ny; m.box(a + .03, a + (x1 - x0) / nx - .03, b + .03, b + (y1 - y0) / ny - .03, z, z + high * (.45 + U(h, 1)), GOODS[(v * 3 + i + (h & 1) * 4) % GOODS.length], 0, true); } };
/** a cloth: a quad seen from both sides */
const cloth = (M, m, a, b, c, d, col = W3, mat = M.TINT) => { if (!m.soft || Math.hypot(...a.map((v, i) => v - b[i])) < .9 || Math.hypot(...a.map((v, i) => v - d[i])) < .5) return m.quad(a, b, c, d, col, mat); const X = 10, Y = 6, P = (i, j) => { const u = i / X, v = j / Y; return a.map((q, k) => (q * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v - (k === 2 ? .07 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + .012 * Math.sin(u * 19) * Math.sin(v * Math.PI) : 0)); }; for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) m.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), col, mat); return m; };
const post = (m, x, y, z0, z1, r = .025, col = DARK) => m.box(x - r, x + r, y - r, y + r, z0, z1, col, 0, true);
/** a pointed parasol on its stick */
const parasol = (M, m, x, y, r, z) => { if (m.soft) { m.rod([x, y, 0], [x, y, z + .08], .02, .018, 10, STEEL); m.rod([x, y, -.02], [x, y, .07], .2, .18, 18, CONC); const N = 24, P = (i, q) => { const a = i / N * Math.PI * 2, k = 1 - .05 * (i % 3 ? 1 : 0) * q; return [x + Math.cos(a) * r * q * k, y + Math.sin(a) * r * q * k, z + .05 - .40 * q * q * .6 - .16 * q - (i % 3 ? .02 * q : 0)]; }; for (let i = 0; i < N; i++) { const s = (i / 3 | 0) & 1, col = s ? W3 : WHITE, mat = s ? M.TINT : 0; for (let k = 0; k < 4; k++) k ? m.quad(P(i, k / 4), P(i, (k + 1) / 4), P(i + 1, (k + 1) / 4), P(i + 1, k / 4), col, mat) : m.tri(P(i, .25), P(i + 1, .25), [x, y, z + .05], col, mat); const a = P(i, 1), b = P(i + 1, 1); m.quad([a[0], a[1], a[2] - .1], [b[0], b[1], b[2] - .1], b, a, col, mat); } for (let i = 0; i < 8; i++) { const e = P(i * 3, .97); m.rod([x, y, z - .28], [x + (e[0] - x) * .5, y + (e[1] - y) * .5, z - .09], .006, .006, 6, STEEL, 4, false); } return; }  post(m, x, y, 0, z, .025, STEEL); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, b = (i + 1) / 8 * Math.PI * 2; m.tri([x + r * Math.cos(a), y + r * Math.sin(a), z - .35], [x + r * Math.cos(b), y + r * Math.sin(b), z - .35], [x, y, z + .05], i & 1 ? W3 : [215, 215, 215], M.TINT); } };
const wheel = (m, x, y, r, n = 8) => { if (!m.soft || r < .15) return m.rod([x, y - .03, r], [x, y + .03, r], r, r, n, DARK); const N = 22, at = (a, q, d) => [x + Math.cos(a) * q, y + d, r + Math.sin(a) * q]; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2, S = [[r * .86, -.02], [r * .96, -.022], [r, 0], [r * .96, .022], [r * .86, .02], [r * .86, -.02]]; for (let k = 1; k < 6; k++) m.quad(at(a, ...S[k - 1]), at(b, ...S[k - 1]), at(b, ...S[k]), at(a, ...S[k]), k > 4 ? STEEL : DARK); } for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; m.rod(at(a, .03, i & 1 ? .03 : -.03), at(a + .1, r * .87, 0), .004, .004, 5, STEEL, 4, false); } m.rod([x, y - .05, r], [x, y + .05, r], .035, .035, 12, STEEL, 4); return m; };
/** something round standing on the ground: pots, cans, sacks, drums */
const tub = (m, x, y, r0, r1, z0, z1, col, mat = 0, n = 6) => m.rod([x, y, z0], [x, y, z1], r0, r1, n, col, mat);
const chair = (m, x, y, face, col) => { m.box(x - .22, x + .22, y - .22, y + .22, .43, .47, col); m.box(x + face * .18, x + face * .23, y - .22, y + .22, .47, .9, col, 0, true); for (const i of [-1, 1]) m.box(x - .2, x + .2, y + i * .19 - .015, y + i * .19 + .015, 0, .43, DARK, 0, true); };

const STALL = {
  canopy: (M, m, v) => { for (const x of [-1.2, 1.2]) { post(m, x, -.75, 0, 2.05); post(m, x, .75, 0, 2.35); } cloth(M, m, [-1.35, -.95, 2.02], [1.35, -.95, 2.02], [1.35, .9, 2.4], [-1.35, .9, 2.4]); cloth(M, m, [-1.35, -.95, 1.8], [1.35, -.95, 1.8], [1.35, -.95, 2.02], [-1.35, -.95, 2.02]); m.box(-1.1, 1.1, -.65, .15, .72, .8, WOOD); for (const x of [-1, 1]) m.box(x - .04, x + .04, -.55, .05, 0, .72, WOOD, 0, true); goods(m, -1.08, 1.08, -.63, .13, .8, v, 5, 2); m.box(-1.1, 1.1, .55, .7, 0, .5, WOOD); goods(m, -1.05, 1.05, .5, .72, .5, v + 4, 4, 1, .25); },
  parasol: (M, m, v) => { m.box(-.85, .85, -.55, .25, .7, .76, WOOD); for (const x of [-.75, .75]) m.box(x - .03, x + .03, -.45, .15, 0, .7, DARK, 0, true); goods(m, -.83, .83, -.53, .23, .76, v, 4, 2, .18); parasol(M, m, 0, .35, 1.15, 2.2); m.box(-.2, .2, .45, .75, 0, .45, '#2f5fa8'); },
  tarp: (M, m, v) => { m.quad([-.9, -.65, .025], [.9, -.65, .025], [.9, .65, .025], [-.9, .65, .025], W3, M.TINT); goods(m, -.82, .82, -.6, .45, .03, v, 4, 3, .22); }
};
const CART = {
  push: (M, m, v) => { m.box(-.92, .92, -.52, .52, .72, .86, WOOD); for (const x of [-.65, .65]) for (const y of [-.55, .55]) wheel(m, x, y, .3); goods(m, -.86, .86, -.47, .47, .86, v, 4, 2, .28); if (v % 3 === 1) parasol(M, m, .2, .15, .75, 2.2); else if (v % 3 === 2) { for (const x of [-.88, .88]) for (const y of [-.48, .48]) post(m, x, y, .86, 1.9, .015); cloth(M, m, [-1, -.6, 1.88], [1, -.6, 1.88], [1, .6, 1.95], [-1, .6, 1.95]); } m.rod([.92, -.4, .8], [1.35, -.4, .9], .02, .02, 4, DARK); },
  food: (M, m, v) => { m.box(-.85, .85, -.42, .42, .42, .95, W3, M.TINT); for (const x of [-.6, .6]) wheel(m, x, -.45, .27); for (const x of [-.6, .6]) wheel(m, x, .45, .27); const x0 = v & 1 ? -.8 : 0; m.box(x0, x0 + .8, -.36, .3, .98, 1.4, '#3a4a55', M.GLASS); goods(m, x0 + .05, x0 + .75, -.3, .2, .95, v, 3, 2, .14); m.box(x0 ? .15 : -.7, x0 ? .65 : -.2, -.2, .2, .95, 1.2, STEEL, M.METAL); for (const x of [-.82, .82]) for (const y of [-.38, .38]) post(m, x, y, .95, 1.95, .015, STEEL); m.box(-.95, .95, -.52, .52, 1.95, 2.02, W3, M.TINT); }
};
const SHED = {
  tea: (M, m, v) => { const roof = v & 1 ? '#8f9599' : '#7a5a4a'; m.box(-1.3, -1.22, -.6, .9, 0, 2.15, W3, M.TINT); m.box(1.22, 1.3, -.6, .9, 0, 2.15, W3, M.TINT); m.box(-1.3, 1.3, .82, .9, 0, 2.15, W3, M.TINT); m.quad([-1.45, -1.15, 2.12], [1.45, -1.15, 2.12], [1.45, 1.0, 2.38], [-1.45, 1.0, 2.38], roof, M.PLAIN); m.box(-1.22, 1.22, .7, .82, .1, 2.1, '#1f1a16'); m.box(-1.22, .5, -.55, -.1, 0, .9, WOOD); for (let i = 0; i < 4; i++) tub(m, -1.0 + i * .28, -.33, .09, .09, .9, 1.16, GOODS[(i + v) % 9]); tub(m, .25, -.33, .14, .1, .9, 1.12, STEEL, M.METAL, 8); for (let i = 0; i < 9; i++) { const x = -1.1 + i * .27; m.box(x, x + .1, -.62, -.6, 1.4 + U(v, i) * .2, 2.08, GOODS[(i * 2 + v) % 9], 0, true); } m.box(.5, 1.7, -1.15, -.85, .36, .42, WOOD); for (const x of [.6, 1.6]) m.box(x - .03, x + .03, -1.12, -.88, 0, .36, WOOD, 0, true); }
};
const KIOSK = {
  kiosk: (M, m, v) => { m.box(-.95, .95, -.7, .75, 0, 2.3, W3, M.TINT); m.box(-1.1, 1.1, -1.05, .85, 2.3, 2.45, '#3b3e40'); m.box(-.75, .75, -.72, -.7, 1.0, 1.9, '#1a2128', M.GLASS); m.box(-.85, .85, -.86, -.7, .92, 1.0, STEEL); for (let i = 0; i < 6; i++) m.box(-.7 + i * .24, -.52 + i * .24, -.74, -.73, 1.05, 1.35 + U(v, i) * .25, GOODS[(i + v * 2) % 9], 0, true); m.box(-.9, .9, -.72, -.7, 1.98, 2.24, GOODS[(v + 2) % 9]); },
  vend: (M, m, v) => { for (const [x, c, mat] of [[-.5, W3, M.TINT], [.5, v & 1 ? WHITE : '#c9372c', 0]]) { m.box(x - .48, x + .48, -.38, .36, 0, 1.83, c, mat); m.box(x - .4, x + .4, -.4, -.38, .85, 1.7, WHITE); for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) m.box(x - .36 + i * .15, x - .27 + i * .15, -.41, -.4, .95 + r * .27, 1.14 + r * .27, GOODS[(i + r * 2 + v) % 9], 0, true); m.box(x - .3, x + .3, -.41, -.38, .3, .48, DARK); } },
  phone: (M, m) => { for (const x of [-.45, .45]) for (const y of [-.45, .45]) m.box(x - .05, x + .05, y - .05, y + .05, 0, 2.25, W3, M.TINT, true); m.box(-.5, .5, -.5, .5, 2.2, 2.45, W3, M.TINT); m.box(-.5, .5, -.5, .5, 0, .12, W3, M.TINT); m.box(-.4, .4, -.44, .44, .12, 2.2, '#27333c', M.GLASS); for (let z = .5; z < 2.1; z += .4) m.box(-.47, .47, -.47, .47, z, z + .03, W3, M.TINT, true); },
  cabinet: (M, m, v) => { m.box(-.5, .5, -.2, .2, -.3, .1, CONC); m.box(-.46, .46, -.18, .18, .1, 1.15 + (v % 3) * .1, W3, M.TINT); m.box(-.005, .005, -.19, -.18, .18, 1.05, DARK, 0, true); m.box(-.3, -.12, -.19, -.18, .8, .95, GOODS[v % 9], 0, true); }
};
const STUFF = {
  crates: (M, m, v) => { for (let i = 0; i < 3; i++) { const x = -.9 + i * .62; m.box(x, x + .56, -.45, .45, 0, .4, W3, M.TINT); m.quad([x, -.45, .5], [x + .56, -.45, .5], [x + .56, .42, .85], [x, .42, .85], WOOD); for (let j = 0; j < 3; j++) { const y = -.4 + j * .28, z = .52 + j * .11; m.box(x + .05, x + .51, y, y + .24, z - .02, z + .1, GOODS[(v + i * 2 + (j & 1)) % 9], 0, true); } } },
  sacks: (M, m, v) => { for (let i = 0; i < 4; i++) { const x = -.6 + i * .4, y = (i & 1) * .16 - .08; tub(m, x, y, .2, .18, 0, .5, i + v & 1 ? '#c9b48a' : W3, i + v & 1 ? 0 : M.TINT, 7); tub(m, x, y, .15, .1, .5, .57, GOODS[(v + i * 2) % 9], 0, 6); } },
  rail: (M, m, v) => { for (const x of [-.75, .75]) post(m, x, 0, 0, 1.6, .02, STEEL); m.box(-.77, .77, -.015, .015, 1.58, 1.62, STEEL); for (let i = 0; i < 9; i++) { const x = -.68 + i * .16; m.box(x, x + .1, -.24, .24, .65 + U(v, i) * .35, 1.52, i % 3 ? GOODS[(i + v) % 9] : W3, i % 3 ? 0 : M.TINT); } },
  tyres: (M, m, v) => { for (let s = 0; s < 3; s++) { const x = -.55 + s * .55, n = 2 + (v + s) % 4; for (let i = 0; i < n; i++) tub(m, x + (i & 1) * .03, 0, .27, .27, i * .2 + .01, i * .2 + .19, '#141415', 0, 8); tub(m, x, 0, .13, .13, n * .2 - .01, n * .2, v & 1 ? WHITE : '#3a3c3e', 0, 8); } },
  chairs: (M, m, v) => { for (const [x, n] of [[-.45, 4], [.15, 3]]) { for (let i = 0; i < n; i++) m.box(x - .23, x + .23, -.23, .23, .4 + i * .1, .44 + i * .1, W3, M.TINT); m.box(x - .22, x + .22, .18, .23, .45, .55 + n * .1 + .4, W3, M.TINT); for (const a of [-.2, .2]) for (const b of [-.2, .2]) post(m, x + a, b, 0, .4, .018, WHITE); } for (let i = 0; i < 3; i++) tub(m, .65, 0, .17 + i * .02, .24 + i * .02, i * .09, i * .09 + .2, GOODS[(v + i) % 9], 0, 7); }
};
const table = (m, x, col) => { m.rod([x, 0, .72], [x, 0, .75], .34, .34, 8, col); post(m, x, 0, 0, .72, .025, DARK); m.box(x - .2, x + .2, -.2, .2, 0, .03, DARK, 0, true); };
const CAFE = {
  set: (M, m, v) => { table(m, 0, STEEL); const c = [WHITE, '#c9372c', '#2f6a45', WOOD][v % 4]; chair(m, -.58, .05, -1, c); chair(m, .58, -.05, 1, c); tub(m, .08, .06, .035, .045, .75, .86, WHITE, 0, 5); },
  shade: (M, m, v) => { CAFE.set(M, m, v); parasol(M, m, 0, 0, 1.15, 2.35); }
};
/** a signal head: black box with three lamps looking along -x, or lying along y */
const head = (M, m, y, z, flat, body = W3) => { if (m.soft) { const w = flat ? .5 : .15, h = flat ? .17 : .42; m.box(-.1, .1, y - w, y + w, z - h, z + h, body, M.TINT); m.box(-.105, -.1, y - w - .07, y + w + .07, z - h - .07, z + h + .07, '#17181a'); ['#c01810', '#e0a010', '#108a50'].forEach((c, i) => { const a = y + (flat ? (i - 1) * .3 : 0), b = z + (flat ? 0 : (1 - i) * .25), N = 18, P = (t, r, x) => { const q = t / N * Math.PI * 2; return [x, a + Math.cos(q) * r, b + Math.sin(q) * r]; }; for (let t = 0; t < N; t++) { m.quad(P(t, .1, -.125), P(t + 1, .1, -.125), P(t + 1, .06, -.142), P(t, .06, -.142), c, M.LIGHT); m.tri(P(t, .06, -.142), P(t + 1, .06, -.142), [-.148, a, b], c, M.LIGHT); if (t < N / 2 + 1 || t === N - 1) { const len = .2; m.quad(P(t, .112, -.1), P(t + 1, .112, -.1), P(t + 1, .112, -.1 - len), P(t, .112, -.1 - len), '#1a1b1d'); m.quad(P(t + 1, .108, -.1), P(t, .108, -.1), P(t, .108, -.1 - len), P(t + 1, .108, -.1 - len), '#1a1b1d'); } } }); return; } const w = flat ? .5 : .15, h = flat ? .17 : .42; m.box(-.12, .1, y - w, y + w, z - h, z + h, body, M.TINT); ['#c01810', '#e0a010', '#108a50'].forEach((c, i) => { const a = y + (flat ? (i - 1) * .3 : 0), b = z + (flat ? 0 : (1 - i) * .25); m.box(-.14, -.12, a - .1, a + .1, b - .1, b + .1, c, i ? M.METAL : M.TAIL, true); }); };
const SIGNAL = { // y > 0 is over the road for those who drive on the right; the instance mirrors it for the others
  post: (M, m) => { m.rod([0, 0, -.3], [0, 0, 3.1], .07, .06, 8, DARK); head(M, m, 0, 3.0, false); m.box(-.1, .08, -.14, .14, 2.1, 2.45, W3, M.TINT); },
  arm: (M, m) => { m.rod([0, 0, -.3], [0, 0, 6.2], .14, .11, 8, STEEL, M.METAL); m.rod([0, 0, 5.9], [0, 5.5, 6.1], .08, .05, 6, STEEL, M.METAL); head(M, m, 2.8, 5.55, false); head(M, m, 5.2, 5.6, false); head(M, m, -.3, 3.0, false); },
  flat: (M, m) => { m.rod([0, 0, -.3], [0, 0, 5.8], .12, .1, 8, STEEL, M.METAL); m.rod([0, 0, 5.6], [0, 3.6, 5.6], .06, .05, 6, STEEL, M.METAL); head(M, m, 3.0, 5.45, true); }
};
const PUBLIC = {
  shelter: (M, m, v) => { if (m.soft) { for (const x of [-1.9, 1.9]) for (const y of [-.65, .69]) m.box(x - .035, x + .035, y - .035, y + .035, 0, 2.4, STEEL, M.METAL); m.box(-2.1, 2.1, -.95, .8, 2.42, 2.54, W3, M.TINT); m.box(-2.05, 2.05, -.9, .75, 2.38, 2.42, '#d9dad6'); m.box(-1.2, 1.2, -.05, .05, 2.355, 2.38, '#fff4dc', M.LIGHT); for (let i = 0; i < 3; i++) { const a = -1.86 + i * 1.24, b = a + 1.2; v & 1 ? m.box(a, b, .68, .70, .3, 2.2, '#5a707c', M.GLASS) : m.box(a, b, .67, .71, .3, 2.2, W3, M.TINT); for (const z of [.27, 2.2]) m.box(a, b, .665, .715, z, z + .035, STEEL, M.METAL); if (v & 1) for (let k = 0; k < 12; k++) m.box(a + .06 + k * .095, a + .10 + k * .095, .674, .676, 1.35, 1.39, '#e8e8e4', 0, true); } m.box(-1.92, -1.88, -.4, .62, .3, 2.2, '#5a707c', M.GLASS); for (let i = 0; i < 4; i++) m.box(-1.5, 1.0, .26 + i * .085, .33 + i * .085, .44, .475, WOOD); m.box(-1.5, 1, .60, .63, .62, .76, WOOD); for (const x of [-1.3, -.25, .8]) { m.box(x - .025, x + .025, .28, .58, 0, .44, DARK, M.METAL); m.box(x - .02, x + .02, .30, .62, .60, .63, STEEL, M.METAL); } m.box(1.86, 1.98, -.55, .55, .35, 2.15, DARK); m.box(1.845, 1.86, -.48, .48, .42, 2.08, GOODS[v % 9], M.LIGHT); m.box(1.838, 1.845, -.4, .4, 1.5, 1.9, WHITE); m.box(1.838, 1.845, -.3, .3, .6, .72, WHITE); m.box(1.2, 1.7, .655, .67, 1.0, 1.75, WHITE); for (let i = 0; i < 11; i++) m.box(1.24, 1.62 - .05 * (i % 3), .65, .655, 1.06 + i * .055, 1.075 + i * .055, '#3a3c40', 0, true); return; } for (const x of [-1.9, 1.9]) { post(m, x, -.65, 0, 2.4, .04, STEEL); post(m, x, .65, 0, 2.4, .04, STEEL); } m.box(-2.1, 2.1, -.95, .8, 2.4, 2.52, W3, M.TINT); m.box(-1.9, 1.9, .66, .72, .5, 2.2, v & 1 ? '#5a707c' : W3, v & 1 ? M.GLASS : M.TINT); m.box(-1.5, 1.0, .25, .6, .42, .48, WOOD); for (const x of [-1.3, .8]) m.box(x - .04, x + .04, .3, .55, 0, .42, DARK, 0, true); m.box(1.2, 1.85, .6, .66, .9, 2.0, WHITE); m.box(1.3, 1.75, .59, .6, 1.3, 1.9, GOODS[v % 9]); },
  flagstop: (M, m, v) => { post(m, 0, 0, -.2, 2.7, .035, STEEL); m.box(-.24, .24, -.03, .03, 2.25, 2.75, W3, M.TINT); m.box(-.16, .16, -.04, .04, 2.36, 2.62, v & 1 ? WHITE : '#f2c21a'); m.box(-.14, .14, -.05, .03, 1.3, 1.75, WHITE); },
  bench: (M, m, v) => { if (v % 3 === 2) { m.box(-.9, .9, -.22, .25, .38, .48, W3, M.TINT); for (const x of [-.7, .7]) m.box(x - .1, x + .1, -.18, .2, 0, .38, W3, M.TINT, true); m.box(-.9, .9, .2, .27, .48, .85, W3, M.TINT); return; } for (let i = 0; i < 3; i++) m.box(-.9, .9, -.22 + i * .15, -.1 + i * .15, .42, .47, W3, M.TINT); for (const z of [.6, .76]) m.box(-.9, .9, .22, .27, z, z + .12, W3, M.TINT); for (const x of [-.78, .78]) { m.box(x - .03, x + .03, -.2, .2, 0, .42, DARK); m.box(x - .03, x + .03, .2, .28, 0, .86, DARK, 0, true); } },
  bin: (M, m, v) => { if (m.soft && v & 1) { m.rod([0, 0, 0], [0, 0, .08], .08, .08, 14, DARK); m.rod([0, 0, .08], [0, 0, .92], .19, .225, 26, '#1d1e20'); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.2832, b = a + .16, P = (q, r, z) => [Math.cos(q) * r, Math.sin(q) * r, z]; m.quad(P(a, .202, .1), P(b, .202, .1), P(b, .24, .9), P(a, .24, .9), W3, M.TINT); } for (const z of [.1, .5, .88]) m.rod([0, 0, z], [0, 0, z + .03], .208 + z * .038, .209 + z * .038, 26, DARK, M.METAL); m.rod([0, 0, .92], [0, 0, .96], .26, .26, 26, DARK, M.METAL); m.rod([0, 0, .96], [0, 0, 1.06], .24, .1, 26, DARK, M.METAL); return; } if (v & 1) { tub(m, 0, 0, .2, .24, .08, .92, W3, M.TINT, 8); tub(m, 0, 0, .27, .2, .92, 1.04, DARK, 0, 8); post(m, 0, 0, 0, .1, .05); } else { post(m, 0, .22, -.2, 1.15, .03); m.box(-.2, .2, -.2, .18, .35, 1.0, W3, M.TINT); m.box(-.22, .22, -.22, .2, 1.0, 1.07, DARK); } },
  twin: (M, m) => { m.box(-.6, .6, -.03, .03, .95, 1.0, STEEL); for (const x of [-.58, 0, .58]) post(m, x, 0, -.2, 1.0, .025, STEEL); for (const [x, c] of [[-.29, '#2a5fa0'], [.29, '#2f8a3e']]) { tub(m, x, 0, .18, .23, .35, .92, c, 0, 8); } },
  hydrant: (M, m, v) => { if (m.soft) { const Q = (z0, z1, a, b) => m.rod([0, 0, z0], [0, 0, z1], a, b, 20, W3, M.TINT); Q(-.1, .05, .17, .17); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; m.rod([Math.cos(a) * .145, Math.sin(a) * .145, .05], [Math.cos(a) * .145, Math.sin(a) * .145, .075], .014, .014, 6, STEEL, M.METAL); } Q(.05, .12, .13, .115); Q(.12, .58, .112, .108); Q(.58, .63, .15, .15); const c = v & 1 ? '#e8e6de' : W3, k = v & 1 ? 0 : M.TINT; for (const [z0, z1, a, b] of [[.63, .70, .13, .115], [.70, .76, .115, .075], [.76, .80, .075, .035]]) m.rod([0, 0, z0], [0, 0, z1], a, b, 20, c, k); m.rod([0, 0, .8], [0, 0, .85], .025, .025, 5, STEEL, M.METAL); for (const s of [-1, 1]) { m.rod([s * .09, 0, .45], [s * .18, 0, .45], .06, .06, 14, W3, M.TINT); m.rod([s * .18, 0, .45], [s * .215, 0, .45], .072, .066, 14, c, k); m.rod([s * .215, 0, .45], [s * .24, 0, .45], .02, .02, 5, STEEL, M.METAL); } m.rod([0, -.09, .4], [0, -.19, .4], .08, .08, 16, W3, M.TINT); m.rod([0, -.19, .4], [0, -.225, .4], .095, .088, 16, c, k); for (let i = 0; i < 7; i++) m.rod([.18 + i * .004, -.02 - i * .025, .4 - .02 * Math.sin(i / 6 * 3.14)], [.184 + i * .004, -.04 - i * .025, .395 - .02 * Math.sin((i + 1) / 6 * 3.14)], .005, .005, 5, STEEL, M.METAL); return; } tub(m, 0, 0, .16, .14, -.1, .1, W3, M.TINT, 8); tub(m, 0, 0, .11, .11, .1, .6, W3, M.TINT, 8); tub(m, 0, 0, .15, .15, .6, .66, W3, M.TINT, 8); tub(m, 0, 0, .13, .04, .66, .8, v & 1 ? '#e8e6de' : W3, v & 1 ? 0 : M.TINT, 8); m.rod([-.2, 0, .45], [.2, 0, .45], .065, .065, 7, W3, M.TINT); m.rod([0, -.2, .4], [0, 0, .4], .085, .085, 7, W3, M.TINT); },
  stands: (M, m) => { if (m.soft) { for (let i = 0; i < 4; i++) { const x = -.75 + i * .5; let p = [x, -.32, -.1]; for (const q of [[x, -.32, .6], ...Array.from({ length: 7 }, (_, k) => { const a = Math.PI - (k + 1) / 7 * Math.PI / 2; return [x, -.2 + Math.cos(a) * .12, .6 + Math.sin(a) * .15]; }), ...Array.from({ length: 7 }, (_, k) => { const a = Math.PI / 2 - k / 6 * Math.PI / 2; return [x, .2 + Math.cos(a) * .12, .6 + Math.sin(a) * .15]; }), [x, .32, -.1]]) { m.rod(p, q, .024, .024, 12, STEEL, M.METAL, false); p = q; } for (const y of [-.32, .32]) m.rod([x, y, 0], [x, y, .012], .06, .06, 14, STEEL, M.METAL); } return; } for (let i = 0; i < 4; i++) { const x = -.75 + i * .5; for (const y of [-.3, .3]) post(m, x, y, -.1, .75, .02, STEEL); m.box(x - .02, x + .02, -.32, .32, .73, .77, STEEL, M.METAL); } }
};
const HUMP = { hump: (M, m) => { const P = [[-.45, .02], [-.25, .075], [0, .095], [.25, .075], [.45, .02]]; for (let i = 1; i < 5; i++) for (let k = 0; k < 8; k++) { const y0 = -.5 + k / 8, y1 = y0 + 1 / 8; m.quad([P[i - 1][0], y0, P[i - 1][1]], [P[i][0], y0, P[i][1]], [P[i][0], y1, P[i][1]], [P[i - 1][0], y1, P[i - 1][1]], k & 1 ? '#2a2a2c' : W3, k & 1 ? 0 : M.TINT); } } };
const WASH = ['#f2f2ee', '#f2f2ee', '#8fa9c4', '#c9372c', '#24406e', '#e2b52b', '#d98fa8', '#3f6a4a', '#1d1f23', '#d9791f'];
const LINE = { line: (M, m, v) => { for (const x of [-1.5, 1.5]) post(m, x, 0, -.2, 1.95, .025, WOOD); m.box(-1.5, 1.5, -.006, .006, 1.86, 1.875, DARK, 0, true); let x = -1.4; for (let i = 0; i < 8 && x < 1.25; i++) { const h = hash(v, i, 5), w = .22 + U(h, 1) * .5, drop = .35 + U(h, 2) * .8, x1 = Math.min(1.42, x + w); m.quad([x, .01, 1.86 - drop], [x1, -.04, 1.86 - drop + .03], [x1, 0, 1.86], [x, 0, 1.86], WASH[h % WASH.length]); x = x1 + .05 + U(h, 3) * .1; } } };
const DOOR = {
  pots: (M, m, v) => { for (let i = 0; i < 3 + v % 3; i++) { const x = -.45 + i * .26, y = (i & 1) * .12 - .06, z = i === 4 ? .25 : 0; tub(m, x, y, .09, .15, z, z + .17, W3, M.TINT, 7); tub(m, x, y, .15, .06, z + .17, z + .29, i & 1 ? STEEL : W3, i & 1 ? M.METAL : M.TINT, 7); } },
  jar: (M, m, v) => { for (let i = 0; i < 1 + (v & 1); i++) { const x = i * .95 - (v & 1) * .45; tub(m, x, 0, .26, .46, 0, .45, W3, M.TINT, 9); tub(m, x, 0, .46, .3, .45, .95, W3, M.TINT, 9); tub(m, x, 0, .32, .32, .95, 1.02, CONC, 0, 9); } },
  cans: (M, m, v) => { for (let i = 0; i < 3 + v % 3; i++) { const x = -.5 + i * .24; m.box(x, x + .2, -.14, .14, 0, .4, W3, M.TINT); m.box(x + .04, x + .1, -.04, .04, .4, .46, DARK, 0, true); } },
  drum: (M, m, v) => { tub(m, 0, 0, .29, .29, 0, .89, W3, M.TINT, 10); for (const z of [.3, .6]) tub(m, 0, 0, .3, .3, z, z + .02, DARK, 0, 10); if (v & 1) tub(m, .1, -.05, .13, .15, .89, 1.0, '#c9372c'); },
  gas: (M, m, v) => { for (let i = 0; i < 1 + v % 3; i++) { const x = i * .36 - .3; tub(m, x, 0, .16, .16, 0, .5, W3, M.TINT, 8); tub(m, x, 0, .16, .07, .5, .58, W3, M.TINT, 8); tub(m, x, 0, .05, .05, .58, .66, STEEL, M.METAL, 5); } },
  flowers: (M, m, v) => { for (let i = 0; i < 2 + v % 3; i++) { const x = -.5 + i * .34, r = .1 + U(v, i) * .06; tub(m, x, 0, r * .7, r, 0, r * 2, W3, M.TINT, 7); tub(m, x, 0, r * .6, r * 1.3, r * 2, r * 3, '#3f6a32', 0, 6); tub(m, x, 0, r * 1.3, r * .3, r * 3, r * 4.2, (v + i) % 3 ? '#4f7f3a' : GOODS[(v + i) % 9], 0, 6); } }
};
const BIN = {
  wheelie: (M, m, v) => { for (let i = 0; i < 2 + (v & 1 ? 0 : -1); i++) { const x = i * .68 - .34; m.box(x - .28, x + .28, -.33, .35, .1, .98, W3, M.TINT); m.box(x - .31, x + .31, -.37, .38, .98, 1.08, v % 3 === 2 && i ? '#e2b52b' : W3, v % 3 === 2 && i ? 0 : M.TINT); for (const s of [-.3, .3]) wheel(m, x + s, .3, .1, 6); } },
  big: (M, m, v) => { m.box(-.68, .68, -.5, .52, .28, 1.3, W3, M.TINT); m.quad([-.72, -.56, 1.3], [.72, -.56, 1.3], [.72, .56, 1.45], [-.72, .56, 1.45], v & 1 ? DARK : W3, v & 1 ? 0 : M.TINT); for (const x of [-.55, .55]) for (const y of [-.4, .42]) tub(m, x, y, .09, .09, 0, .28, DARK, 0, 5); },
  bags: (M, m, v) => { for (let i = 0; i < 3 + v % 2; i++) { const x = -.45 + i * .3, y = (i & 1) * .2 - .1, r = .2 + U(v, i) * .08; tub(m, x, y, r * .7, r, 0, r, W3, M.TINT, 6); tub(m, x, y, r, r * .15, r, r * 2, W3, M.TINT, 6); } }
};
/** a low mound of n corners, rough at the edge */
const mound = (M, m, x, y, rx, ry, h, v, col, mat) => { const n = 9, P = i => { const a = i / n * Math.PI * 2, k = .75 + U(v, i % n) * .45; return [x + rx * k * Math.cos(a), y + ry * k * Math.sin(a), -.03]; }, top = [x + (U(v, 20) - .5) * rx * .4, y, h]; for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 1), m1 = a.map((q, k) => k < 2 ? (q + top[k]) / 2 : h * .72), m2 = b.map((q, k) => k < 2 ? (q + top[k]) / 2 : h * .72); m.quad(a, b, m2, m1, col, mat); m.tri(m1, m2, top, col, mat); } };
const HEAP = {
  sand: (M, m, v) => { mound(M, m, 0, 0, 1.25, .75, .75, v, W3, M.TINT); if (v & 1) m.box(.6, 1.1, -.5, -.2, 0, .12, '#a5492f'); },
  bricks: (M, m, v) => { m.box(-.7, .5, -.4, .4, 0, .55 + (v % 3) * .2, W3, M.TINT); for (let z = .14; z < .55 + (v % 3) * .2; z += .14) m.box(-.71, .51, -.41, .41, z, z + .012, '#5a3a30', 0, true); for (let i = 0; i < 6; i++) { const x = .55 + U(v, i) * .5, y = U(v, i + 9) - .5; m.box(x - .11, x + .11, y - .055, y + .055, 0, .08, W3, M.TINT); } },
  pipes: (M, m, v) => { if (v & 1) for (let i = 0; i < 6; i++) m.rod([-1.75, i * .09 - .25, .05 + (i % 3) * .03], [1.75, i * .09 - .22, .05 + (i % 2) * .04], .018, .018, 4, W3, M.TINT); else for (const [y, z] of [[-.25, .14], [.04, .14], [.33, .14], [-.1, .38], [.19, .38]]) m.rod([-1.4, y, z], [1.4, y, z], .14, .14, 8, W3, M.TINT, false); },
  rubbish: (M, m, v) => { mound(M, m, 0, 0, 1.15, .7, .45, v, W3, M.TINT); for (let i = 0; i < 16; i++) { const x = (U(v, i + 30) - .5) * 2.4, y = (U(v, i + 50) - .5) * 1.4, z = .32 * Math.max(0, 1 - (x * x + y * y * 2.5) / 1.3), s = .06 + U(v, i + 70) * .1; m.box(x - s, x + s * .7, y - s * .6, y + s, z, z + s * .8, ['#e8e8e6', '#1d1d1f', '#8fb4d0', '#c9372c', '#d8cdb4', '#2f5fa8'][i % 6], 0, true); } }
};
const LITTER = { litter: (M, m, v) => { for (let i = 0; i < 9; i++) { const x = (U(v, i + 1) - .5) * 1.5, y = (U(v, i + 21) - .5) * .7, a = U(v, i + 41) * 6.28, s = .045 + U(v, i + 61) * .09, c = Math.cos(a) * s, d = Math.sin(a) * s, col = ['#e8e8e6', '#d8cdb4', '#c9372c', '#2f5fa8', '#1d1d1f', '#e2b52b', '#c0c3c6', '#a9865a'][(i + v * 3) % 8]; if (i % 4 === 3) m.rod([x - c, y - d, .035], [x + c, y + d, .035], .035, .025, 4, col); else m.quad([x - c, y - d, .012], [x + d * .6, y - c * .6, .02 + U(v, i) * .04], [x + c, y + d, .012], [x - d * .6, y + c * .6, .025], col); } } };
const FLAG = {
  porch: (M, m) => { m.rod([0, 0, 2.5], [0, -1.0, 3.2], .02, .02, 4, STEEL); m.quad([-.01, -.25, 1.95], [.01, -.98, 2.45], [0, -.98, 3.17], [0, -.25, 2.66], W3, M.TINT); },
  pole: (M, m, v) => { m.rod([0, 0, -.3], [0, 0, 8], .06, .035, 6, WHITE); m.quad([0, 0, 6.4], [1.35, .12, 6.3], [1.4, .1, 7.55], [0, 0, 7.75], W3, M.TINT); if (v & 1) m.quad([0, -.01, 6.95], [1.37, .1, 6.85], [1.38, .1, 7.05], [0, -.01, 7.2], WHITE); }
};
const STRING = {
  bunting: (M, m, v) => { const z = y => 5.2 - .55 * (1 - 4 * y * y); for (let i = 0; i < 8; i++) { const a = -.5 + i / 8, b = a + .125; m.quad([0, a, z(a)], [0, b, z(b)], [0, b, z(b) + .015], [0, a, z(a) + .015], DARK); } for (let i = 0; i < 24; i++) { const a = -.5 + (i + .15) / 24, b = a + .7 / 24; m.tri([0, a, z(a)], [0, b, z(b)], [.03 * (i % 3 - 1), (a + b) / 2, z((a + b) / 2) - .3], ['#d92a8a', '#2f9ad0', '#e8761f', '#7a3f9a', '#2f9a4a', '#e2b52b'][(i + v) % 6]); } },
  lantern: (M, m, v) => { m.box(-1.5, 1.5, -.25, -.235, 3.15, 3.165, DARK, 0, true); for (let i = 0; i < 4 + v % 2; i++) { const x = -1.2 + i * .65; tub(m, x, -.25, .08, .2, 2.82, 2.93, W3, M.TINT, 8); tub(m, x, -.25, .2, .08, 2.93, 3.08, W3, M.TINT, 8); m.box(x - .015, x + .015, -.265, -.235, 2.68, 2.82, '#e2b52b', 0, true); m.box(x - .07, x + .07, -.32, -.18, 3.08, 3.12, '#e2b52b', 0, true); } }
};
const FUEL = {
  station: (M, m, v) => { m.box(-10, 10, -8.5, 8, -.8, .06, '#8f8d86'); for (const x of [-5.5, 5.5]) for (const y of [-3.2, 1.8]) m.box(x - .15, x + .15, y - .15, y + .15, 0, 4.9, WHITE, M.METAL, true); m.box(-8.5, 8.5, -5.5, 4.5, 4.9, 5.15, WHITE); m.box(-8.6, 8.6, -5.6, 4.6, 5.15, 5.85, W3, M.TINT); m.box(-8.62, 8.62, -5.62, 4.62, 5.3, 5.42, WHITE, 0, true); for (const x of [-3.6, 3.6]) for (const y of [-2.6, 1.4]) { m.box(x - 2.0, x + 2.0, y - .6, y + .6, .06, .22, CONC); for (const d of [-.9, .9]) { m.box(x + d - .42, x + d + .42, y - .25, y + .25, .22, 1.95, WHITE); m.box(x + d - .44, x + d + .44, y - .27, y + .27, 1.45, 1.95, W3, M.TINT); m.box(x + d - .28, x + d + .28, y - .28, y + .28, 1.0, 1.35, DARK); } } m.box(-6, 6, 5.2, 8, 0, 3.2, WHITE); m.box(-6.1, 6.1, 5.1, 8.05, 3.2, 3.7, W3, M.TINT); m.box(-5.2, 3.2, 5.17, 5.2, .5, 2.5, '#27333c', M.GLASS); m.box(4.1, 5.0, 5.17, 5.2, 0, 2.2, DARK); m.box(8.9, 9.15, -8.3, -8.05, 0, 3, STEEL, M.METAL); m.box(8.2, 9.85, -8.35, -8.0, 3, 6.6, W3, M.TINT); for (let i = 0; i < 4; i++) m.box(8.35, 9.7, -8.37, -7.98, 3.3 + i * .7, 3.8 + i * .7, i < 3 ? WHITE : GOODS[(v + 2) % 9], 0, true); }
};
const TOLL = {
  roof: (M, m) => { m.box(-3, 3, -.5, .5, 5.5, 5.75, WHITE); m.box(-3.1, 3.1, -.502, .502, 5.75, 6.35, W3, M.TINT); for (const y of [-.49, .49]) m.box(-.2, .2, y - .008, y + .008, -.2, 5.5, STEEL, M.METAL, true); },
  booth: (M, m) => { m.box(-4, 4, -.55, .55, -.3, .2, CONC); for (const [x, c] of [[4.3, '#e2b32a'], [-4.3, DARK]]) m.box(x - .3, x + .3, -.45, .45, -.3, .5, c); m.box(-1.1, 1.1, -.48, .48, .2, 2.6, W3, M.TINT); m.box(-1.12, 1.12, -.5, .5, 1.2, 2.1, '#27333c', M.GLASS); m.box(-1.3, 1.3, -.55, .55, 2.6, 2.75, WHITE); m.box(-.12, .12, -.12, .12, 2.75, 5.5, STEEL, M.METAL, true); post(m, 2.4, .35, .2, 1.15, .07, STEEL); m.box(2.37, 2.43, -.4, 2.4, 1.0, 1.1, '#c9372c'); }
};
const SHAPES_ = { stall: STALL, stcart: CART, stshed: SHED, stkiosk: KIOSK, stgoods: STUFF, stcafe: CAFE, stsig: SIGNAL, stfur: PUBLIC, sthump: HUMP, stwash: LINE, strest: DOOR, stbin: BIN, stheap: HEAP, stlitter: LITTER, stflag: FLAG, stbunt: STRING, stfuel: FUEL, sttoll: TOLL };
export const shapes = Object.fromEntries(Object.entries(SHAPES_).map(([name, T]) => [name, (MADE, face, form, v = 0) => { const m = new MADE.Mesh(); T[form](MADE, m, +v); return m.done(30); }]));
/** metres at which each shape is a pixel or two wide */
export const reach = { stall: 380, stcart: 300, stshed: 380, stkiosk: 350, stgoods: 200, stcafe: 200, stsig: 500, stfur: 260, sthump: 160, stwash: 220, strest: 160, stbin: 220, stheap: 260, stlitter: 70, stflag: 400, stbunt: 300, stfuel: 3500, sttoll: 4000 };

// ---------------------------------------------------------------- what a place has
const chain = (tree, k) => q => { for (let id = k.id; id; id = tree.raw[id].extends) if (!tree.fits(tree.raw[id], q)) return false; return true; };
/** how many of a kind stand on 100 m of a busy main street of a town there, both sides together */
export function per100(tree, p, k) {
  const a = k.amount; if (!a || !chain(tree, k)(p)) return 0; if (!a.level) return tree.value(a.per_100m, p); const L = tree.value(k.parts['level_' + a.level], p); return a.per_100m[L] * (a.mix ? tree.value(a.mix, p) : 1);
}
const PLACES = new WeakMap();
function facts(tree, p) {
  let m = PLACES.get(tree); if (!m) PLACES.set(tree, m = new Map()); const key = p.keys.join(); let f = m.get(key); if (f) return f;
  f = { list: [], signals: [], signalAt: 0 }; for (const id of tree.leaves('street_thing')) { const k = tree.kind(id), spot = k.parts.spot; if (spot === 'plot') continue; if (spot === 'junction') { if (chain(tree, k)(p)) f.signalAt = tree.value(k.parts.at_junction, p); continue; } const n = per100(tree, p, k); if (n > 0) f.list.push({ k, n, spot, i: hash(id.length, id.charCodeAt(0), id.charCodeAt(id.length - 1), id.charCodeAt(id.length >> 1)) }); }
  f.list.sort((a, b) => ORDER[a.spot] - ORDER[b.spot] || (b.k.size_m[0] * b.k.size_m[1]) - (a.k.size_m[0] * a.k.size_m[1])); /* the big find room first */ m.set(key, f); return f;
}
/** how often a thing looks for room, and how many metres away at most */
const TRIES = 14, FAR = 30;
const ORDER = { road: 0, kerb: 1, front: 2, strip: 3, wall: 4, across: 5 };
/** the data give the mean of all town streets and say that the fullest twentieth of the squares has 4 to 5 times as much; where people live 5 times as dense as usual, so do these. parts.crowd: how much a kind follows (1 fully, 0 the same everywhere); CROWD: people per km2 along the usual street */
const CROWD = 5200, crowd = (c, by) => { if (!by) return 1; const T = c.o?.T, d = T?.lived && T.around(c.F.lat, c.F.lon)?.dens; return d ? clamp((d / CROWD) ** by, .25, 5) : 1; };
export const recipeOf = (k, h) => `${k.shape}|${k.parts.form}|${hash(h, 3) % (k.parts.variants || 1)}`;
const colour = (tree, p, k, h) => { const d = tree.differ(k, p, h); return { paint: d.paint ? parseInt(d.paint.slice(1), 16) : 0xffffff, long: d.long || 1 }; };

// ---------------------------------------------------------------- what is taken
/** metres round the middle of what other families and street.js have set down: [radius, half length of a long one] */
const ROOM = { pole: [.3], lamp: [.25], sign: [.25], postbox: [.35], bollard: [.12], fence: [.2], gate: [.3], car: [.95, 1.25], truck: [1.3, 2.6], bus: [1.3, 4], slow: [.8, .6], ride: [.45], moto: [.45] };
const TAKEN = new WeakMap(), CELL = 6;
/** the list of taken ground of a piece: free(E, N, r) is there room, add(E, N, r). It knows all that was set down before, by whomever. Other families may use it */
export function taken(c) {
  let t = TAKEN.get(c.props); if (!t) { const map = new Map(), seen = {}; TAKEN.set(c.props, t = { seen, add(E, N, r) { const k = Math.floor(E / CELL) * 65536 + Math.floor(N / CELL); (map.get(k) || map.set(k, []).get(k)).push(E, N, r); }, free(E, N, r) { const a = Math.floor(E / CELL), b = Math.floor(N / CELL); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const l = map.get(i * 65536 + j); if (l) for (let q = 0; q < l.length; q += 3) { const x = l[q] - E, y = l[q + 1] - N, s = l[q + 2] + r; if (x * x + y * y < s * s) return false; } } return true; } }); }
  const e = c.F.e || [1, 0, 0], n = c.F.n || [0, 1, 0]; for (const id in c.props.list) { if (id[0] === 's' && id[1] === 't' && SHAPES_[id.slice(0, id.indexOf('|'))]) continue; const room = ROOM[id.slice(0, (id.indexOf('|') + 1 || id.length + 1) - 1)]; if (!room) continue; const l = c.props.list[id]; for (let i = t.seen[id] || 0; i < l.n; i += 8) { const a = l.a, E = a[i] * e[0] + a[i + 1] * e[1] + a[i + 2] * e[2], N = a[i] * n[0] + a[i + 1] * n[1] + a[i + 2] * n[2], [r, h] = room; if (!h) t.add(E, N, r); else { let yaw = a[i + 3]; if (yaw > 500) { const w = yaw - 1000; yaw = (w - 512 * Math.floor((w + .5) / 512)) * Math.PI / 256; } for (const s of [-h, h]) t.add(E + Math.cos(yaw) * s, N + Math.sin(yaw) * s, r); } } t.seen[id] = l.n; }
  return t;
}
/** a box w along (x, y) and b across, its middle at (e, n): the circles that cover it */
const circles = (e, n, x, y, w, b) => { const long = w >= b, a = long ? w : b, s = long ? b : w, k = Math.max(1, Math.ceil(a / s - .15)), o = []; for (let i = 0; i < k; i++) { const d = (i + .5) / k * a - a / 2; o.push([e + (long ? x : y) * d, n + (long ? y : -x) * d, s * .55]); } return o; };

// ---------------------------------------------------------------- along a street
const DENSE = new WeakMap();
/** is this the built-up middle of a town, or its thin edge? Judged by the houses about */
function dense(c, q) { let m = DENSE.get(c.grid); if (!m) DENSE.set(c.grid, m = new Map()); const x = Math.round(q.e / 20), y = Math.round(q.n / 20), k = x * 65536 + y; let d = m.get(k); if (d === undefined) { let n = 0; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (c.grid.get(x * 20 + i * 8, y * 20 + j * 8) & 1) n++; m.set(k, d = n >= 7); } return d; }
/** metres from the middle of the road to the first wall on side d, or 0 */
function wall(c, q, d, far) { for (let u = c.hw + .5; u <= far; u += .5) { const p = c.side(q, d * u); if (c.grid.get(p[0], p[1]) & 1) return u; } return 0; }
/** w along the road and b deep, u from its middle: clear of every lane, of houses and water, and of what stands there already */
function fits(c, T, q, d, u, w, b) {
  if (u - b / 2 < c.hw + .05) return null; const at = (s, v) => { const p = c.side(q, d * v); return [p[0] + q.x * s, p[1] + q.y * s]; };
  for (const [s, v] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = at(s * (w / 2 - .1), u + v * (b / 2 - .1)); if (c.grid.get(p[0], p[1]) & 7) return null; }
  const m = at(0, u), C = circles(m[0], m[1], q.x, q.y, w, b); return C.every(o => T.free(...o)) ? { p: m, C } : null;
}
export function road(c) {
  const { tree, where: p, r, k: kit, sd, props } = c; if (!tree || !p || r.rank < 0 || c.deck || r.rank >= 5 && !c.townAt({ e: 0, n: 0 })) return;
  const f = facts(tree, p), hw = c.hw, T = taken(c), left = c.left, pave = c.pw > 0 && r.rank >= 1 && !r.dirt, shoulder = kit.road?.shoulder_m ?? .5;
  const set = (k, h, pos, yaw, sx = 1, sy = 1) => { const g = c.at(pos[0], pos[1]); if (!c.ford(g)) return; const v = colour(tree, p, k, h); props.put(recipeOf(k, h), g, yaw, sx * v.long, sy, 1, v.paint); if (tally.of) tally.add('put ' + k.id, 0, 1); };
  if (tally.of) c.walk(10, q => { if (c.townAt(q) && c.mine(r, [q.e, q.n], q)) tally.add(`street ${r.rank < 1 ? 0 : r.rank < 2 ? 1 : 2} ${dense(c, q) ? 'middle' : 'edge'}`, 10, 10); if (r.rank >= 3 && r.rank < 5 && c.mine(r, [q.e, q.n], q)) tally.add('main', 10, 10); }); // metres of street, for tools/street-count.mjs
  // ---- signals at the junctions of main streets, then everything else by the metre
  const sig = f.signalAt;
  if (sig && r.rank >= 2) for (const j of r.J) { if (j.rank < 2) continue; const q0 = c.on(r, j.s); if (!q0 || !c.townAt(q0)) continue; if (tally.of && c.mine(r, [q0.e, q0.n], q0)) tally.add('junction', .5, 0); /* seen from both its streets */ const ll = c.F.toLL ? c.F.toLL(q0.e, q0.n) : { lat: q0.e, lon: q0.n }, hj = hash(Math.round(ll.lat * 3000), Math.round(ll.lon * 3000), 71); if (U(hj, 1) >= sig) continue;
    for (const t of [-1, 1]) { if (r.oneway * t < 0) continue; const s = j.s - t * (j.half + 1.4), q = c.on(r, s); if (!q) continue; const u = t * left * (hw + .55), pos = c.side(q, u); if (c.grid.get(pos[0], pos[1]) & 7 || !T.free(pos[0], pos[1], .2)) continue; T.add(pos[0], pos[1], .2); if (!c.mine(r, pos, q)) continue; const k = tree.pick('signal', p, hj); if (k) set(k, hj, pos, c.ang(q) + (t > 0 ? 0 : Math.PI), 1, left); } }
  for (const e of f.list) {
    const { k, spot } = e, P = k.parts, [w, b] = k.size_m, rank = r.rank < 1 ? 0 : r.rank < 2 ? 1 : 2, road = P.roads[rank]; if (!road && !(P.rural && r.rank >= 3)) continue;
    const lambda = e.n / 20 * crowd(c, P.crowd); /* on 10 m of one side */
    c.walk(10, (q0, s0, i) => {
      const town = !!c.townAt(q0), many = town ? road * (dense(c, q0) ? 1 : P.edge) : P.rural * (r.rank >= 2 ? 1 : .3); if (!many) return;
      if (spot === 'road') { const h = hash(sd, i, e.i); if (U(h, 1) >= e.n * many / 10) return; const s = s0 + U(h, 2) * 8, q = c.on(r, s); if (!q || c.mouth(r, s) < 6 || !T.free(q.e, q.n, .6)) return; T.add(q.e, q.n, .6); if (c.mine(r, [q.e, q.n], q)) set(k, h, [q.e, q.n], c.ang(q), 1, 2 * hw); return; }
      for (const own of [-1, 1]) { let d = own;
        if (d === -r.twin) continue; // between two carriageways stands nothing
        if (spot === 'across' && d < 0) continue;
        let h = hash(sd, i, e.i + d); const per = lambda * many * (spot === 'across' ? 2 : 1), count = Math.floor(per * (i + 1) + U(hash(sd, e.i + d), 1)) - Math.floor(per * i + U(hash(sd, e.i + d), 1)); /* evenly shared out along the road, so that a short street has its number too */
        for (let j = 0; j < count; j++) for (let go = 0; go < TRIES; go++) { // where there is no room it moves on along the street or across it: what the numbers ask for must stand somewhere
          h = hash(h, j, go); if (go > 3 && !r.twin && spot !== 'across') d = go & 1 ? own : -own; const sum = tally.of && (tally.of[spot] ||= [0, 0]); if (sum && !go) sum[0]++; const s = s0 + (U(h, 2) - .5) * (go < 4 ? 10 : 2 * FAR), q = c.on(r, s); if (!q || c.mouth(r, s) < (spot === 'kerb' ? 3 + w / 2 : 1.5 + w / 2)) continue;
          const edge = town && pave ? hw + c.pw : hw + shoulder, turn = c.ang(q) + (d > 0 ? Math.PI : 0); let u, found;
          if (spot === 'kerb') u = town && pave ? hw + b / 2 + .15 : hw + shoulder + b / 2 + .4;
          else if (spot === 'strip') u = hw + b / 2 + .2 + U(h, 3) * Math.max(.4, edge - hw + .8 - b);
          else { const shop = P.level_stalls !== undefined, W = wall(c, q, d, edge + (shop ? 3.5 : spot === 'front' ? 9 : 6)); if (!W) continue;
            if (spot === 'wall') { const pos = c.side(q, d * (W - .05)); if (sum) sum[1]++; if (c.mine(r, pos, q)) set(k, h, pos, turn); break; }
            if (spot === 'across') { const V = wall(c, q, -d, edge + 5); if (!V || W > edge + 5) continue; const pos = c.side(q, d * (W - V) / 2); if (sum) sum[1]++; if (c.mine(r, pos, q)) set(k, h, pos, c.ang(q), 1, W + V - .4); break; }
            u = W - b / 2 - .3 - (go & 1) * .5; }
          if (!(found = fits(c, T, q, d, u, w, b))) continue; for (const o of found.C) T.add(...o); if (sum) sum[1]++; if (c.mine(r, found.p, q)) set(k, h, found.p, turn); break;
        }
      }
    }, hw + c.pw + 12 + FAR);
  }
}

// ---------------------------------------------------------------- what takes a plot of its own
const townAt = (lived, F, e, n) => (lived?.list || []).some(s => { const [a, b] = F.fromLL(s.lat, s.lon); return Math.hypot(a - e, b - n) < 500 + s.size * 500; });
/** does the middle line of one of the roads come near the point? */
const onRoad = (roads, not, e, n, far) => roads.some(r => r !== not && r.P.some((a, i) => { const b = r.P[i + 1]; if (!b) return false; const x = b[0] - a[0], y = b[1] - a[1], t = clamp(((e - a[0]) * x + (n - a[1]) * y) / (x * x + y * y || 1), 0, 1); return Math.hypot(a[0] + x * t - e, a[1] + y * t - n) < far + r.hw; }));
/** petrol stations and toll plazas along the main roads: the same answer on every level. f(kind, road, h, middle, yaw, side of road) */
export function byRoads(tree, p, roads, lived, F, left, f) {
  if (!tree || !p || !roads.length) return; const fuel = tree.kind('petrol_station'), toll = tree.kind('toll_gate'), may = chain(tree, toll)(p), STEP = 250, done = new Set();
  for (const r of roads) { const P = r.P; if (r.rank < 3 || r.bridge || P.length < 2) continue; const motor = r.rank >= 5; let j = 1;
    for (let i = Math.ceil(P[0][2] / STEP); i * STEP <= P[P.length - 1][2]; i++) {
      const s = i * STEP; while (j < P.length - 1 && P[j][2] < s) j++; const a = P[j - 1], b = P[j], t = (s - a[2]) / (b[2] - a[2] || 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, e = a[0] + (b[0] - a[0]) * t, n = a[1] + (b[1] - a[1]) * t, id = r.id + ':' + i; if (done.has(id)) continue; done.add(id);
      const h = hash(r.id | 0, i, 31), town = townAt(lived, F, e, n);
      if (motor && may && !town && U(h, 1) < STEP / 1000 / tree.value(toll.parts.spacing_km, p)) { f(toll, r, h, [e, n], Math.atan2(y, x), 0); continue; }
      if (motor && town) continue; const km = tree.value(town ? fuel.parts.spacing_km : fuel.parts.rural_km, p); if (U(h, 2) >= STEP / 1000 / km) continue;
      const d = r.twin ? r.twin * left : h & 64 ? 1 : -1, u = r.hw + (motor ? 24 : 10.5), m = [e + y * d * u, n - x * d * u]; if (onRoad(roads, null, m[0], m[1], 9)) continue;
      f(fuel, r, h, m, Math.atan2(y, x) + (d > 0 ? Math.PI : 0), d);
    }
  }
}
const SHARE = [.12, .4, .8, .95];
/** the markets of the settlements about: f(settlement's number, middle, direction of the rows, size) */
export function markets(tree, p, lived, F, size, f) {
  if (!tree || !p || !lived?.list) return; const k = tree.kind('market_place'), trade = tree.kind('canopy_stall'), share = SHARE[tree.value(trade.parts.level_stalls, p)];
  for (const s of lived.list) { if (s.size < 1) continue; const [e, n] = F.fromLL(s.lat, s.lon); if (Math.abs(e) > size / 2 + 300 || Math.abs(n) > size / 2 + 300) continue; const h = hash(Math.round(s.lat * 3e4), Math.round(s.lon * 3e4), 17); if (U(h, 1) >= share) continue;
    const big = Math.min(3, s.size), w = k.size_m[0] * (.5 + .22 * big), b = k.size_m[1] * (.5 + .22 * big), dir = U(h, 2) * 6.283, far = 50 + 25 * big + U(h, 3) * 50; f(h, [e + Math.cos(dir) * far, n + Math.sin(dir) * far], U(h, 4) * 3.142, w, b, k); }
}
const AFRICA_ASIA = ['africa', 'south_asia', 'southeast_asia'];
/** every stall of a market: f(kind, h, east, north, yaw) */
export function stalls(tree, p, h, [e, n], yaw, w, b, f) {
  const loose = AFRICA_ASIA.some(k => p.keys.includes(k)), pitch = loose ? 2.6 : 3.2, x = Math.cos(yaw), y = Math.sin(yaw);
  for (let j = 0, v = -b / 2 + 1; v <= b / 2 - 1; j++, v += j & 1 ? 2.3 : 4.3) for (let i = 0, u = -w / 2 + 1.4; u <= w / 2 - 1.4; i++, u += pitch) { // rows back to back, an aisle between each pair
    const g = hash(h, i, j + 100); if (U(g, 1) < .08) continue; const kind = tree.kind(loose ? ['canopy_stall', 'parasol_stall', 'tarp_goods'][g % 3] : 'canopy_stall'), off = loose ? .35 : .05, U_ = u + (U(g, 2) - .5) * off, V = v + (U(g, 3) - .5) * off;
    f(kind, g, e + x * U_ - y * V, n + y * U_ + x * V, yaw + (j & 1 ? Math.PI : 0) + (U(g, 4) - .5) * off * .6); }
}
/** ground that rises less than 1.6 m from corner to corner, and none of it water */
const dryAt = (F, R) => R.every(q => F.at(q[0], q[1])[3] >= .5), flatAt = (F, R) => { const H = R.map(q => { const g = F.at(q[0], q[1]); return g[0] * F.up[0] + g[1] * F.up[1] + g[2] * F.up[2]; }); return Math.max(...H) - Math.min(...H) < 1.6; };
/** the ground of a petrol station, or null where it cannot stand */
const court = (F, k, e, n, yaw) => { const R = rect(e, n, yaw, k.size_m[0], k.size_m[1], 1); return dryAt(F, R) && flatAt(F, R) ? R : null; };
/** does something else stand there already? held: outlines */
const stood = (held, R) => held?.length > 0 && meets(held, R);
/** the ground of a market, or null */
const square = (F, roads, m, yaw, w, b) => { if (onRoad(roads, null, m[0], m[1], Math.min(w, b) / 2)) return null; const R = rect(m[0], m[1], yaw, w, b, 1); return dryAt(F, R) ? R : null; };
/** no house stands on what far() shows; close by piece() looks at the small streets too and does this itself */
export function claim(c) {
  if (c.l !== 12 && c.l !== 13 || !(c.people >= 1) || !c.tree || !c.land) return; const { F, tree, where: p } = c, roads = c.mainRoads(), had = c.held?.slice(), S = c.street_ = { by: [], markets: [] }; /* what stands, for far() */
  byRoads(tree, p, roads, c.lived, F, c.kit.left ? -1 : 1, (...a) => { const [k, , , [e, n], yaw] = a, toll = k.id === 'toll_gate', R = !toll && court(F, k, e, n, yaw); if (R && stood(had, R)) return; if (R) c.hold(R); if (R || toll) S.by.push(a); });
  if (c.l === 13) markets(tree, p, c.lived, F, c.size, (...a) => { const R = square(F, roads, ...a.slice(1)); if (R && !stood(had, R)) { c.hold(R); S.markets.push(a); } });
}
export function piece(c) {
  if (!(c.people >= 1) || !c.tree || !c.where) return; const { tree, where: p, F } = c, left = c.kit.left ? -1 : 1, had = c.held?.slice();
  let clear = null; const free = R => { clear ||= c.city ? c.city.clear(c.city.roads(F, c.size / 2, 250, (e, n) => F.at(e, n)[3] < .2)) : () => true; return clear(R); };
  byRoads(tree, p, c.main, c.lived, F, left, (k, r, h, [e, n], yaw) => {
    const v = colour(tree, p, k, h);
    if (k.id === 'toll_gate') { const wide = 2 * r.hw + 3, x = Math.cos(yaw), y = Math.sin(yaw); c.put('sttoll|roof|0', e, n, yaw, 1, wide, 1, v.paint); const lanes = Math.max(1, Math.round(2 * r.hw / 3.4)); for (let i = 0; i <= lanes; i++) { const u = i === 0 ? r.hw + .7 : i === lanes ? -r.hw - .7 : r.hw - i * 2 * r.hw / lanes; c.put('sttoll|booth|0', e - y * u, n + x * u, yaw, 1, 1, 1, v.paint); } return; }
    const R = court(F, k, e, n, yaw); if (!R || stood(had, R) || !free(R)) return; c.hold(R); c.put('stfuel|station|' + h % 3, e, n, yaw, 1, 1, 1, v.paint);
  });
  markets(tree, p, c.lived, F, c.size, (h, m, yaw, w, b) => {
    const R = square(F, c.main, m, yaw, w, b); if (!R || stood(had, R)) return; c.hold(R);
    stalls(tree, p, h, m, yaw, w, b, (k, g, e, n, a) => { const S = rect(e, n, a, k.size_m[0], k.size_m[1]); if (!free(S) || !flatAt(F, S)) return; const v = colour(tree, p, k, g); c.put(recipeOf(k, g), e, n, a, 1, 1, 1, v.paint); });
  });
}
/** from further off: the roofs of petrol stations and toll plazas, and the cloths of the markets */
export function far(c) {
  if (c.l < 12 || c.l > 13 || !(c.people >= 1) || !c.tree || !c.land) return; const { F, thin, tree, where: p } = c, S = c.street_ || (claim(c), c.street_);
  const lin = v => [v >> 16, v >> 8 & 255, v & 255].map(q => (q / 255) ** 2.2), box = (e, n, yaw, w, d, hi, lift, col, rank) => { if (!F.own(e, n)) return; const g = F.at(e, n); if (g[3] > .5) thin.put(SHAPE.box, g, yaw, w, d, hi, col, col, { lift, rank }); };
  for (const [k, r, h, [e, n], yaw] of S.by) { const col = lin(colour(tree, p, k, h).paint); if (k.id === 'toll_gate') box(e, n, yaw, 6.2, 2 * r.hw + 3, .9, 5.5, col, .1); else box(e, n, yaw, 17.2, 10.2, .9, 4.9, col, .1); }
  for (const [h, m, yaw, w, b] of S.markets) stalls(tree, p, h, m, yaw, w, b, (k, g, e, n, a) => { if (g % 2 || k.id === 'tarp_goods') return; box(e, n, a, k.size_m[0] * 2, k.size_m[1], .25, 2.1, lin(colour(tree, p, k, g).paint), .5); });
}

export const samples = 'stall|canopy|0 stall|parasol|1 stall|tarp|2 stcart|push|1 stcart|food|0 stshed|tea|1 stkiosk|kiosk|0 stkiosk|vend|0 stkiosk|phone|0 stkiosk|cabinet|1 stgoods|crates|0 stgoods|sacks|1 stgoods|rail|0 stgoods|tyres|1 stgoods|chairs|2 stcafe|set|0 stcafe|shade|1 stsig|post|0 stsig|arm|0 stsig|flat|0 stfur|shelter|1 stfur|flagstop|0 stfur|bench|0 stfur|bin|1 stfur|twin|0 stfur|hydrant|0 stfur|stands|0 sthump|hump|0 stwash|line|1 strest|pots|2 strest|jar|1 strest|cans|0 strest|drum|1 strest|gas|2 strest|flowers|1 stbin|wheelie|0 stbin|big|1 stbin|bags|0 stheap|sand|1 stheap|bricks|0 stheap|pipes|0 stheap|rubbish|2 stlitter|litter|0 stflag|porch|0 stflag|pole|1 stbunt|bunting|0 stbunt|lantern|1 stfuel|station|0 sttoll|roof|0 sttoll|booth|0'.split(' ');
/** the way for bicycles of a main street: null or { on: 1 a lane at the edge of the road, 2 a path on the pavement; paint: 0 none, 1 red, 2 green, 3 blue } */
export function cycle(tree, p, r, pw) { if (r.rail || r.dirt || r.deck || r.high || r.rank < 2 || r.rank > 3) return null; const k = tree.kind('cycle_way'), P = k.parts, h = hash(r.id, 921); if (U(h, 1) >= tree.value(P.share, p)) return null; const on = pw > .8 && U(h, 2) < tree.value(P.path, p) ? 2 : r.hw >= 3.4 ? 1 : 0; return on ? { on, paint: Math.max(0, ['none', 'red', 'green', 'blue'].indexOf(tree.differ(k, p, h).paint)) } : null; }
export function check(raw, need) { if (raw.street_thing) for (const id in raw) { const n = raw[id]; if (n.group || n.parts?.spacing_km || n.parts?.share) continue; const form = n.parts?.form; let shape = null; for (let i = id; i && !shape; i = raw[i].extends) shape = raw[i].shape; need(SHAPES_[shape]?.[form], `objects/street: ${id}: no shape ${shape} with form ${form}`); } }
