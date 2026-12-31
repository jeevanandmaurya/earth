// Cars, motorbikes, bicycles, rickshaws, lorries, buses, carts. What kinds there are, how many where and how large: data/objects/vehicles.yaml. Here: a few builders
// that make every kind from the `parts` of its facts, and the rules that set them on and beside the road. See things.js for what a family exports.
// A recipe is `name|form|numbers|extras|plate words`: paint is the instance colour, so one mesh serves many. x forward, y left, wheels on z = 0.
import { hash, part as U, percent, clamp, lerp, tally } from '../math.js'; import { pack } from '../house.js'; import { SHAPE, from } from '../thin.js'; import { shell, roller, lorryKit, busKit, bikeKit } from './carbody.js';
const W3 = [255, 255, 255], DARK = '#17181a', TYRE = '#141415', HUB = '#a3a6a9', TRIM = '#242527', LAMP = '#e8ecee', RED = '#a01210', CHROME = '#c4c7ca';
const D = Math.PI / 180;

// ---------------------------------------------------------------- pieces every builder uses. o = { m, PAINT, GLASS, METAL, LIGHT, TAIL, PLAIN, TINT, SIGN, moving, face, plate }
/** a flat four-cornered face whose front looks towards `out`, so that its shading is smooth with its neighbours */
const face4 = (m, a, b, c, d, out, col, mat) => { const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], s = (u[1] * v[2] - u[2] * v[1]) * out[0] + (u[2] * v[0] - u[0] * v[2]) * out[1] + (u[0] * v[1] - u[1] * v[0]) * out[2]; return s < 0 ? m.quad(d, c, b, a, col, mat) : m.quad(a, b, c, d, col, mat); };
/** a ring of tyre and a rim, the axle along y; outer: which side shows */
function wheel(o, x, y, r, w, n = 14, rim = true) { if (o.fine && r > .17) return roller(o, x, y, r, w, r > .4 ? 0 : 5, r > .4 ? 20 : 14); const { m, METAL } = o, s = Math.sign(y) || 1; m.rod([x, y - s * w, r], [x, y, r], r, r, n, TYRE); if (rim) m.rod([x, y - s * .04, r], [x, y + s * .012, r], r * .62, r * .55, 10, HUB, METAL); }
/** the thin wheel of a bicycle or a motorbike: a tyre that is a ring, with a few spokes */
function ring(o, x, y, r, t, n, spokes = 4) { const { m, METAL } = o, P = i => { const a = i / n * Math.PI * 2; return [x + Math.cos(a) * (r - t / 2), y, r + Math.sin(a) * (r - t / 2)]; }; for (let i = 0; i < n; i++) m.rod(P(i), P(i + 1), t / 2, t / 2, 4, TYRE, undefined, false); for (let i = 0; i < spokes; i++) m.rod(P(i * n / spokes / 2), P(i * n / spokes / 2 + n / 2), .007, .007, 3, HUB, METAL, false); }
/** number plates at both ends: [x, height] */
function plates(o, x0, z0, x1, z1) {
  const { m, SIGN } = o, P = o.plate; if (!P) return; const [w, h] = { eu: [.26, .056], us: [.155, .078], jp: [.165, .083], wide: [.21, .068] }[P[0]] || [.21, .068];
  for (const [x, z, s, g] of [[x1, z1, 1, P[1]], [x0, z0, -1, P[2]]]) { if (x === null) continue; if (!o.face) { m.quad([x, -s * w, z - h], [x, s * w, z - h], [x, s * w, z + h], [x, -s * w, z + h], g); continue; } const r = o.face('plate', [g, ...P[3].split(','), o.seed]) /* the last: what the letters follow from */; m.quad([x, -s * w, z - h], [x, s * w, z - h], [x, s * w, z + h], [x, -s * w, z + h], W3, SIGN, [[r[0], r[3]], [r[2], r[3]], [r[2], r[1]], [r[0], r[1]]]); }
}
/** head lamps (lit on the move) and tail lamps: at both sides */
function lamps(o, x0, z0, x1, z1, y, wide = .3, high = .11) { const { m, LIGHT, TAIL, METAL } = o; for (const s of [1, -1]) { if (x1 !== null) m.box(x1 - .05, x1 + .012, s * y - wide / 2, s * y + wide / 2, z1, z1 + high, LAMP, o.moving ? LIGHT : METAL, true); if (x0 !== null) m.box(x0 - .012, x0 + .05, s * y - wide * .3, s * y + wide * .3, z0, z0 + high * 1.5, RED, TAIL, true); } }
/** a body lofted along x from cross-sections: [x, bottom, top, half width]. The sides bulge a little and draw in towards the top; both ends are closed */
function loft(o, S, col = W3, mat = o.PAINT, tuck = .93, topIn = .9) {
  const { m } = o, R = S.map(([x, zb, zt, w]) => [[x, w * tuck, zb], [x, w, zb + Math.min(.2, (zt - zb) * .45)], [x, w * .985, zt - Math.min(.08, (zt - zb) * .2)], [x, w * topIn, zt]]), f = (p, s) => [p[0], s * p[1], p[2]];
  for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i]; for (const s of [1, -1]) for (let k = 0; k < 3; k++) face4(m, f(a[k], s), f(b[k], s), f(b[k + 1], s), f(a[k + 1], s), [0, s, k === 2 ? .5 : 0], col, mat); face4(m, f(a[3], -1), f(b[3], -1), f(b[3], 1), f(a[3], 1), [0, 0, 1], col, mat); }
  for (const [q, d] of [[R[0], -1], [R[R.length - 1], 1]]) for (let k = 0; k < 3; k++) face4(m, f(q[k], -1), f(q[k], 1), f(q[k + 1], 1), f(q[k + 1], -1), [d, 0, 0], col, mat);
}

// ---------------------------------------------------------------- four wheels: cars, vans, pickups, small trucks, minibuses, the songthaew
/** sizes: L W H, then the parts of the yaml. extra: words: taxi:#roof, rack, load, sign */
function four(o, P, ex) {
  const { m, PAINT, GLASS, METAL, PLAIN, LIGHT } = o, { L, W, H, wheel: dia, base, front, cowl, screen, roof, back, belt, nose, deck, sill, bed, panel, canopy } = P; m.body = true;
  const r = dia / 2, hw = W / 2, xN = L / 2, xT = -L / 2, xf = xN - front, xr = Math.max(xf - base, xT + r + .06), zb = H * belt, xc = xN - cowl * L, open = bed > 0;
  const xrf = xc - (H - zb) * Math.tan(screen * D), xre = xN - roof * L, xb = Math.max(open ? xN - bed * L + .03 : xT + .02, xre - (H - zb) * Math.tan(back * D)) /* foot of the back glass */, xEnd = open ? xN - bed * L : xT, top = x => { /* upper edge of the lower body */
    if (x > xc) { const t = (x - xc) / (xN - xc || 1); return lerp(zb, nose + .06, Math.pow(t, 1.3)); } if (deck && x < xb) return lerp(zb, deck, Math.min(1, (xb - x) / .25)); return zb; };
  const R = r + Math.min(.08, dia * .09), X = new Set([xN, xN - .08, xN - .3, xc, xEnd, xEnd + .1]); if (deck) { X.add(xb); X.add(xb - .25); } for (const a of [xf, open ? null : xr]) if (a !== null) for (const k of [-1, -.88, -.5, 0, .5, .88, 1]) X.add(a + R * k);
  const xs = [...X].filter(x => x >= xEnd && x <= xN).sort((a, b) => a - b), wide = x => hw * (1 - .1 * Math.pow(clamp((Math.abs(x) - L * .28) / (L * .22), 0, 1), 2)), arch = x => { let z = sill; for (const a of [xf, xr]) if (Math.abs(x - a) < R - .001) z = Math.max(z, r + Math.sqrt(R * R - (x - a) * (x - a))); return z; };
  const fine = o.fine && !canopy, zr = H - .035, y1 = hw * .95, y2 = y1 - (H - zb) * Math.tan((P.upright ? 8 : 20) * D), xm = (xrf + xre) / 2, side = (x, z, s, e = 0) => [x, s * (lerp(y1, y2, clamp((z - zb) / (zr - zb), 0, 1)) + e), z], strip = (s, x0, z0, x1, z1, w, col = W3, mat = PAINT) => face4(m, side(x0, z0, s, .012), side(x1, z1, s, .012), side(x1 - w, z1, s, .012), side(x0 - w, z0, s, .012), [0, s, .2], col, mat); if (fine) shell(o, { xN, xT, xEnd, xf, xr, R, r, hw, H, zb, sill, nose, deck, open, panel, dia, y1, y2, xrf, xre, xc, xb, roof, tall: dia >= .7 }, ex);
  else { loft(o, xs.map(x => [x, Math.min(arch(x) + (x > xN - .09 || x < xT + .09 ? .08 : 0), top(x) - .1), x > xN - .01 ? nose - .02 : x < xT + .01 && !open ? top(x) - .05 : top(x), wide(x)]));
  for (const a of [xf, xr]) { m.box(a - R, a + R, -hw + .1, hw - .1, r * .6, r + R * .7, '#0e0e10'); for (const s of [1, -1]) wheel(o, a, s * (hw - .005), r, Math.min(.24, dia * .32), 14); }
  m.box(xr + R, xf - R, -hw * .9, hw * .9, sill - .1, sill + .03, TRIM);
  // ---- greenhouse: glass all round, painted pillars and roof
  const Q = [[xc, zb], [xrf, zr], [xre, zr], [xb, zb]] /* side profile: cowl, roof front, roof end, foot of the back glass */;
  for (const s of [1, -1]) face4(m, side(Q[0][0], zb, s), side(Q[1][0], zr, s), side(Q[2][0], zr, s), side(Q[3][0], zb, s), [0, s, .2], W3, GLASS);
  face4(m, side(xc, zb, -1), side(xc, zb, 1), side(xrf, zr, 1), side(xrf, zr, -1), [1, 0, 1], W3, GLASS); face4(m, side(xb, zb, -1), side(xb, zb, 1), side(xre, zr, 1), side(xre, zr, -1), [-1, 0, .5], W3, GLASS);
  face4(m, side(xrf, zr, -1), side(xrf, zr, 1), [xm, y2, H], [xm, -y2, H], [0, 0, 1], W3, PAINT); face4(m, [xm, -y2, H], [xm, y2, H], side(xre, zr, 1), side(xre, zr, -1), [0, 0, 1], W3, PAINT);
  const xB = lerp(xc, xb, open ? .52 : .47) - .1, frontDoor = Math.min(xrf - .05, xB + .1);
  for (const s of [1, -1]) {
    strip(s, xc + .02, zb, xrf + .03, zr, .09); strip(s, xrf + .03, zr - .06, xre, zr - .06, 0); face4(m, side(xrf, zr - .07, s, .013), side(xre, zr - .07, s, .013), side(xre, zr, s, .013), side(xrf, zr, s, .013), [0, s, .2], W3, PAINT); // A pillar and roof rail
    strip(s, xB, zb, xB, zr, .1, panel ? W3 : DARK, panel ? PAINT : PLAIN); const cw = deck ? .2 : roof > .88 ? .14 : .28; face4(m, side(xb, zb, s, .012), side(xre, zr, s, .012), side(xre + cw * .6, zr, s, .012), side(xb + cw, zb, s, .012), [0, s, .2], W3, PAINT); // B and C pillars
    if (panel) face4(m, side(xb + .1, zb, s, .014), side(xB - .1, zb, s, .014), side(xB - .1, zr, s, .014), side(xre + .08, zr, s, .014), [0, s, .2], W3, PAINT);
    face4(m, side(xc, zb, s, .014), side(xb, zb, s, .014), side(xb, zb + .03, s, .014), side(xc, zb + .03, s, .014), [0, s, .2], DARK, PLAIN); // window seal
    for (const x of [frontDoor, xB - .05]) if (x < xc - .1 && x > xr + .1) m.quad([x, s * (wide(x) + .004), sill + .1], [x + .014, s * (wide(x + .014) + .004), sill + .1], [x + .014, s * (wide(x + .014) + .004), zb - .06], [x, s * (wide(x) + .004), zb - .06], DARK); // door gaps
    m.box(xc - .2, xc - .04, s * (hw + .02) - .02, s * (hw + .02) + (s > 0 ? .17 : -.13), zb + .03, zb + .17, W3, PAINT); // mirrors
  }
  // ---- nose and tail
  const nw = wide(xN); m.box(xN - .07, xN + .03, -nw * .93, nw * .93, sill - .06, sill + .2, TRIM, PLAIN, true); m.box(xEnd - .03, xEnd + .07, -wide(xEnd) * .93, wide(xEnd) * .93, sill - .06, sill + .2, TRIM, PLAIN, true);
  m.box(xN - .05, xN + .014, -nw * .42, nw * .42, nose - .24, nose - .07, DARK, PLAIN, true); lamps(o, null, 0, xN, nose - .18, nw * .68, W * .18, .11); } if (!fine || open) lamps(o, xT, open ? sill + .25 : top(xT + .01) - .26, null, 0, hw * (open ? .9 : .76), .22, .12);
  if (open) { // the bed
    const x1 = xEnd - .03, zf = sill + .22, zt = zf + (dia > .7 ? .46 : .3), t = .06; m.box(xT, x1, -hw, hw, zf - .1, zf, TRIM); for (const s of [1, -1]) { m.box(xT, x1, s * hw - (s > 0 ? t : 0), s * hw + (s > 0 ? 0 : t), zf - .02, zt, W3, PAINT, true); m.box(xr - R, xr + R, s * (hw + .005) - .02, s * (hw + .005) + .02, r + R - .06, r + R + .04, TRIM, PLAIN, true); } m.box(xT, xT + t, -hw, hw, zf - .02, zt, W3, PAINT, true); m.box(x1 - t, x1, -hw, hw, zf - .02, zt, W3, PAINT, true);
    if (canopy) { for (const s of [1, -1]) { m.box(xT, x1, s * hw - .03, s * hw + .03, zt + .22, zt + .34, W3, PAINT, true); for (const x of [xT + .05, lerp(xT, x1, .5), x1 - .08]) m.rod([x, s * (hw - .05), zt], [x, s * (hw - .08), H - .08], .025, .025, 4, CHROME, METAL, false); m.box(xT + .15, x1 - .2, s * (hw - .42), s * (hw - .12), zf, zf + .42, '#5a2420'); m.rod([xT, s * (hw - .1), H - .35], [x1, s * (hw - .1), H - .35], .022, .022, 4, CHROME, METAL, false); } loft(o, [[xT - .1, H - .12, H - .02, hw * .95], [lerp(xT, x1, .5), H - .12, H + .03, hw * .97], [x1 + .05, H - .12, H - .02, hw * .95]], W3, PAINT); m.box(xT - .45, xT, -hw * .8, hw * .8, sill - .12, sill - .06, TRIM); }
    else if (ex.includes('load')) load(o, xT + .12, x1 - .12, hw - .12, zf, 1);
  }
  plates(o, (open ? xT : xEnd) - .045, sill + (open ? .1 : .34), xN + .045, sill + .08);
  const taxi = ex.find(e => e.startsWith('taxi')); if (taxi) { const c = taxi.split(':')[1]; if (c === 'wings') { if (!fine) for (const s of [1, -1]) { for (const a of [xf, xr]) m.box(a - R - .16, a + R + .16, s * (hw + .006) - .004, s * (hw + .006) + .004, r + R * .55, zb - .02, '#e8801c', METAL, true); } } else if (c && !fine) { face4(m, side(xrf, H + .006, -1), side(xrf, H + .006, 1), [xm, y2, H + .012], [xm, -y2, H + .012], [0, 0, 1], c, METAL); face4(m, [xm, -y2, H + .012], [xm, y2, H + .012], side(xre, H + .006, 1), side(xre, H + .006, -1), [0, 0, 1], c, METAL); for (const s of [1, -1]) strip(s, xrf + .02, zr - .02, xre, zr - .02, 0); for (const s of [1, -1]) face4(m, side(xrf, zr - .08, s, .018), side(xre, zr - .08, s, .018), side(xre, H, s, .018), side(xrf, H, s, .018), [0, s, .2], c, METAL); } m.box(xm - .1, xm + .1, -.22, .22, H, H + .14, '#f2efe0', o.moving ? LIGHT : PLAIN); m.box(xm - .105, xm + .105, -.18, .18, H + .05, H + .1, DARK); }
  const stripe = !fine && ex.find(e => e.startsWith('stripe')); if (stripe) { const c = stripe.split(':')[1]; for (const s of [1, -1]) m.quad([xr + R, s * (hw + .006), zb - .24], [xf - R, s * (hw + .006), zb - .24], [xf - R, s * (hw + .006), zb - .08], [xr + R, s * (hw + .006), zb - .08], c, METAL); for (const [x0, x1] of [[xT, xr + R], [xf - R, xN - .3]]) for (const s of [1, -1]) m.quad([x0, s * (hw * .985), zb - .24], [x1, s * (hw * .985), zb - .24], [x1, s * (hw * .985), zb - .08], [x0, s * (hw * .985), zb - .08], c, METAL); }
  const cap = !fine && ex.find(e => e.startsWith('top')); if (cap) { const c = cap.split(':')[1]; face4(m, side(xrf, H + .004, -1, -.04), side(xrf, H + .004, 1, -.04), side(xre, H + .004, 1, -.04), side(xre, H + .004, -1, -.04), [0, 0, 1], c, METAL); }
  if (ex.includes('rack')) { for (const s of [1, -1]) { m.rod([xrf - .1, s * y2 * .9, H + .07], [xre + .1, s * y2 * .9, H + .07], .02, .02, 4, DARK, undefined, false); for (const x of [xrf - .2, xre + .2]) m.rod([x, s * y2 * .9, H - .04], [x, s * y2 * .9, H + .07], .015, .015, 3, DARK, undefined, false); } if (ex.includes('load')) load(o, xre + .15, xrf - .2, y2 * .85, H + .08, .7); }
  if (ex.includes('spare')) m.rod([xT - .2, 0, zb - .1], [xT, 0, zb - .1], r * .95, r * .95, 14, TYRE);
}
/** sacks, boxes and bundles under no particular order */
function load(o, x0, x1, hw, z, k) { const { m } = o, C = ['#c9b48a', '#e6e2d6', '#2f5fa8', '#8a8a6a', '#a0402a', '#d8d2c0', '#d9791f']; const n = Math.max(1, Math.round((x1 - x0) / .55)); for (let i = 0; i < n; i++) { const h = hash(i, n, Math.round(z * 10), Math.round(hw * 100)), a = x0 + (x1 - x0) * i / n, w = (x1 - x0) / n, hi = (.18 + U(h, 1) * .42) * k; m.box(a + .02, a + w - .02, -hw * (.55 + U(h, 2) * .45), hw * (.55 + U(h, 3) * .45), z, z + hi, C[h % C.length]); if (U(h, 4) < .5) m.box(a + .08, a + w - .08, -hw * .5, hw * .35, z + hi, z + hi + .22 * k, C[(h >>> 8) % C.length]); } }

// ---------------------------------------------------------------- people on vehicles
const SHIRT = ['#3f5f8a', '#a8443a', '#d8d2c4', '#2f2f33', '#4f7a55', '#c9a23c', '#7a5a8a', '#e6e6e2'], LEGS = ['#2a2f3a', '#3a3d42', '#4a5a78', '#6a5a48'], SKIN = ['#c08a68', '#8a5a40', '#d8ac8a'];
/** a seated person: hip [x, y, z], lean forward in radians, where the hands and feet are. helmet: colour or none */
function person(o, h, lean, hand, foot, look, helmet, skin = 1) {
  const { m, METAL } = o, shirt = SHIRT[look % SHIRT.length], legs = LEGS[(look >> 3) % LEGS.length], tone = SKIN[skin % 3], sh = [h[0] + Math.sin(lean) * .5, h[1], h[2] + Math.cos(lean) * .5], hd = [sh[0] + .03, sh[1], sh[2] + .2];
  m.rod(h, sh, .13, .165, 7, shirt); m.rod([hd[0], hd[1], hd[2] - .14], [hd[0], hd[1], hd[2] - .07], .05, .05, 5, tone, undefined, false);
  if (helmet) { m.rod([hd[0], hd[1], hd[2] - .1], [hd[0], hd[1], hd[2] + .04], .12, .145, 8, helmet, METAL, false); m.rod([hd[0], hd[1], hd[2] + .04], [hd[0], hd[1], hd[2] + .14], .145, .06, 8, helmet, METAL); m.box(hd[0] + .09, hd[0] + .15, hd[1] - .08, hd[1] + .08, hd[2] - .05, hd[2] + .04, '#101418'); }
  else { m.rod([hd[0], hd[1], hd[2] - .09], [hd[0], hd[1], hd[2] + .03], .08, .1, 7, tone, undefined, false); m.rod([hd[0] - .01, hd[1], hd[2] + .03], [hd[0] - .01, hd[1], hd[2] + .11], .105, .05, 7, (look & 1) ? '#14100d' : '#231a14'); }
  for (const s of [1, -1]) {
    const a = [sh[0], sh[1] + s * .19, sh[2] - .05], e = [(a[0] + hand[0]) / 2 - .02, h[1] + s * .27, (a[2] + hand[2]) / 2 - .09], w = [hand[0], h[1] + s * (hand[1] || .28), hand[2]]; m.rod(a, e, .055, .045, 5, shirt, undefined, false); m.rod(e, w, .042, .033, 5, tone);
    const hp = [h[0], h[1] + s * .09, h[2]], f = [foot[0], h[1] + s * (foot[1] || .18), foot[2]], dx = f[0] - hp[0], dz = f[2] - hp[2], d = Math.hypot(dx, dz), t = .46, c = .45, k = d < t + c ? (t * t - c * c + d * d) / (2 * d) : d * t / (t + c), up = d < t + c ? Math.sqrt(Math.max(0, t * t - k * k)) : 0, knee = [hp[0] + dx / d * k - dz / d * up, h[1] + s * .17, hp[2] + dz / d * k + dx / d * up];
    m.rod(hp, knee, .085, .062, 6, legs, undefined, false); m.rod(knee, f, .06, .045, 5, legs); m.box(f[0] - .08, f[0] + .15, f[1] - .055, f[1] + .055, f[2] - .06, f[2] + .02, '#1d1a18', undefined, true);
  }
}

// ---------------------------------------------------------------- two wheels
/** move what was built since triangle i sideways */
const shift = (m, i, dy) => { for (const t of m.T.slice(i)) for (let k = 0; k < 3; k++) t[k] = [t[k][0], t[k][1] + dy, t[k][2]]; };
const HELM = ['#17181a', '#e6e6e2', '#a32624', '#24488a', '#17181a', '#6f7377'];
/** extras: n riders (0..3), h helmets, l look, box / sacks / cans: a load, s seated sideways is not drawn */
function two(o, P, ex) {
  const { m, PAINT, METAL, LIGHT, TAIL, PLAIN } = o, { style, wheel: dia, base, seat, tyre, L } = P, n = +(ex.find(e => e[0] === 'n')?.[1] || 0), look = +(ex.find(e => /^l\d/.test(e))?.slice(1) || 0), helmet = ex.includes('h') ? HELM[look % HELM.length] : null, r = dia / 2, xf = base / 2, xr = -base / 2, cycle = style === 'bicycle' || style === 'sport' || style === 'cargo';
  if (cycle) {
    const cargo = style === 'cargo', sport = style === 'sport', bb = [cargo ? xr + .42 : -.08, 0, .29], sad = [bb[0] - .17, 0, seat], head = [cargo ? xf - .35 : xf - .15, 0, sport ? .92 : .9], bar = [head[0] - .04, 0, sport ? .93 : 1.06], tube = (a, b, t = .017) => m.rod(a, b, t, t, 4, W3, PAINT, false);
    ring(o, xr, 0, r, tyre, 14, 3); ring(o, xf, 0, cargo ? r * .72 : r, tyre, 14, 3);
    tube(bb, sad); tube(bb, head, .02); tube(sad, [head[0] - .03, 0, head[2] - .05]); tube(bb, [xr, 0, r]); tube(sad, [xr, 0, r], .012); tube([head[0] - .03, 0, head[2] + .03], cargo ? [head[0], 0, .45] : [xf, 0, r], .016);
    m.rod(head, bar, .013, .013, 4, DARK, undefined, false); m.rod([bar[0], -.28, bar[2]], [bar[0], .28, bar[2]], .012, .012, 4, DARK); m.box(sad[0] - .1, sad[0] + .12, -.06, .06, seat, seat + .045, DARK);
    for (const [x, rr] of [[xr, r], [xf, cargo ? r * .72 : r]]) if (!sport) { m.box(x - rr * .7, x + rr * .5, -.03, .03, rr * 2 + .02, rr * 2 + .04, W3, PAINT, true); }
    m.rod(bb, [bb[0], -.001, bb[2] + .002], .09, .09, 8, HUB, METAL);
    if (cargo) { loft(o, [[xr + .75, .38, .82, .28], [xf - r * .5, .42, .84, .3]], W3, PAINT); if (n) person(o, [xf - .55, 0, .55], -.15, [xf - .4, .2, .75], [xf - .25, .1, .45], look + 9, null, 0); }
    else if (ex.includes('box')) { m.box(xr - .25, xr + .18, -.18, .18, r + .42, r + .72, '#c9372c'); }
    else if (ex.includes('rear')) { m.box(xr - .28, xr + .22, -.09, .09, r * 2 + .04, r * 2 + .08, DARK); }
    if (n) person(o, [sad[0] + .02, 0, seat + .1], sport ? .85 : .22, [bar[0] - .02, .25, bar[2] + .03], [bb[0] + .06, .13, bb[2] + .07], look, helmet, look % 3);
    return;
  }
  const scoot = style === 'scooter' || style === 'electric', heavy = style === 'heavy', under = style === 'underbone', tw = tyre, bw = heavy ? .2 : .13;
  if (o.fine) bikeKit(o, { xr, xf, r, tw, seat, scoot, heavy }); else for (const x of [xr, xf]) { m.rod([x, -tw / 2, r], [x, tw / 2, r], r, r, 14, TYRE); m.rod([x, -tw / 2 - .004, r], [x, tw / 2 + .004, r], r * .62, r * .58, 8, HUB, METAL); }
  for (const s of [1, -1]) { m.rod([xf, s * .07, r], [xf - .24, s * .07, .98], .025, .025, 5, CHROME, METAL, false); m.rod([xr, s * .08, r], [-.12, s * .08, .38], .03, .03, 4, DARK, undefined, false); }
  m.box(xf - r * .55, xf + r * .65, -.07, .07, r * 2 + .015, r * 2 + .06, W3, PAINT);
  if (scoot) { // leg shield, floor, rounded tail
    loft(o, [[xr - .2, .5, .72, .09], [xr + .05, .38, .78, .17], [-.12, .32, .73, .18], [-.04, .28, .38, .2], [.34, .28, .36, .2]], W3, PAINT, .8, .75);
    loft(o, [[.3, .3, .5, .19], [.42, .32, .92, .2], [.48, .5, 1.0, .14]], W3, PAINT, .9, .8); m.box(-.55, -.02, -.12, .12, seat - .03, seat + .04, '#1a1a1c'); m.box(.33, .47, -.12, .12, .9, 1.06, W3, PAINT);
    m.box(xr - .05, .1, -.1, .1, .22, .42, '#3a3c3e', METAL);
  } else {
    m.box(-.16, .2, -.11, .11, .25, .5, '#55585b', METAL); m.rod([.05, -.14, .36], [.05, .14, .36], .11, .11, 8, '#7a7d80', METAL); m.rod([0, -.16, .32], [xr - .05, -.17, .36], .035, .05, 6, '#6f6a64', METAL);
    if (under) { loft(o, [[xr - .18, .58, .74, .07], [xr + .1, .52, .78, .13], [.02, .48, .68, .13], [.2, .42, .56, .1], [.34, .55, .9, .14], [.45, .7, .98, .1]], W3, PAINT, .8, .8); m.box(-.62, .06, -.11, .11, seat - .02, seat + .05, '#1a1a1c'); }
    else { loft(o, [[-.05, .66, .84, .09], [.1, .66, seat + .16, bw], [.34, .68, seat + .17, bw * .9], [.45, .74, .94, .08]], W3, PAINT, .85, .75); loft(o, [[xr - .12, .64, .74, .07], [xr + .12, .58, seat - .02, .11], [-.02, .52, seat - .06, .11]], W3, PAINT, .85, .8); m.box(-.68, -.02, -.12, .12, seat - .04, seat + .04, '#1a1a1c'); }
  }
  m.rod([xf - .24, -.35, 1.02], [xf - .24, .35, 1.02], .018, .018, 4, '#1a1a1c'); for (const s of [1, -1]) { m.rod([xf - .25, s * .3, 1.03], [xf - .27, s * .36, 1.22], .008, .008, 3, DARK, undefined, false); m.box(xf - .3, xf - .26, s * .36 - .05, s * .36 + .05, 1.2, 1.28, DARK); }
  m.box(xf - .24, xf - .12, -.09, .09, .88, 1.03, W3, PAINT); m.box(xf - .13, xf - .1, -.065, .065, .9, 1.0, LAMP, o.moving ? LIGHT : METAL); m.box(xr - .22, xr - .18, -.06, .06, .66, .73, RED, TAIL); m.box(xr - .27, xr - .26, -.09, .09, .46, .6, '#e8e8e4');
  if (heavy) loft(o, [[.3, .45, .9, .13], [.52, .55, 1.08, .17], [.66, .8, .98, .08]], W3, PAINT, .7, .7);
  const floor = scoot ? [.3, .12, .4] : [.08, .19, .36], bar = [xf - .26, .3, 1.04];
  if (ex.includes('box')) m.box(xr - .34, xr + .12, -.23, .23, seat + .07, seat + .52, ['#c9372c', '#2f9a4a', '#e8761f', '#17181a'][look % 4]);
  if (ex.includes('sacks')) load(o, xr - .35, xr + .2, .32, seat + .02, 1);
  if (ex.includes('cans')) for (const s of [1, -1]) for (const x of [xr - .14, xr + .12]) m.box(x - .12, x + .12, s * .22, s * .4, .42, .82, look & 1 ? '#e6b820' : '#dcdcd6');
  for (let i = 0; i < n; i++) { const hip = [-.2 - i * .24, 0, seat + .1 + (i ? .02 : 0)]; if (!i) person(o, hip, style === 'commuter' ? .17 : heavy ? .35 : .08, [bar[0], bar[1], bar[2]], floor, look, helmet, look % 3); else person(o, hip, .1, [hip[0] + .22, .13, seat + .32], [hip[0] + .15, .22, .42], look + 3 * i, helmet && i < 2 ? HELM[(look + 2) % HELM.length] : null, (look + i) % 3); }
}

// ---------------------------------------------------------------- three wheels, and what is pedalled
/** extras: n: people, l: look, hood:#colour, load */
function three(o, P, ex) {
  const { m, PAINT, METAL, GLASS, PLAIN } = o, { style, L, W, H } = P, n = +(ex.find(e => e[0] === 'n')?.[1] || 0), look = +(ex.find(e => /^l\d/.test(e))?.slice(1) || 0), hood = ex.find(e => e.startsWith('hood'))?.split(':')[1] || '#1d1d1f', hw = W / 2, xN = L / 2, xT = -L / 2;
  const post = (x, y, z0, z1, c = CHROME, x1 = x, y1 = y) => m.rod([x, y, z0], [x1, y1, z1], .02, .02, 4, c, METAL, false);
  const bikeFront = (x, y, riders = true, pedal = false) => { // the front half of a motorbike or of a bicycle, its front wheel at x
    if (pedal) { ring(o, x, y, .33, .045, 12, 3); post(x, y, .33, 1.05, DARK, x - .18); m.rod([x - .2, y - .28, 1.06], [x - .2, y + .28, 1.06], .013, .013, 4, DARK); m.rod([x - .2, y, .8], [x - .75, y, .34], .02, .02, 4, DARK, undefined, false); m.box(x - .82, x - .62, y - .06, y + .06, .9, .95, DARK); post(x - .72, y, .34, .92, DARK); if (riders) person(o, [x - .72, y, 1.04], .45, [x - .22, .22, 1.08], [x - .68, .12, .4], look, null, 1); return; }
    wheel(o, x, y + .05, .29, .1, 12); post(x, y, .29, .98, CHROME, x - .2); m.rod([x - .22, y - .33, 1.02], [x - .22, y + .33, 1.02], .018, .018, 4, DARK); m.box(x - .21, x - .08, y - .09, y + .09, .86, 1.0, W3, PAINT); m.box(x - .3, x + .24, y - .07, y + .07, .6, .66, W3, PAINT); loft(o, [[x - .95, .5, .72, .1], [x - .65, .4, .84, .15], [x - .3, .5, .86, .1]].map(q => [q[0], q[1], q[2], q[3]]), W3, PAINT); if (riders) person(o, [x - .82, y, .92], .15, [x - .24, .3, 1.05], [x - .5, .2, .38], look, look & 1 ? HELM[look % 6] : null, look % 3); };
  const sitters = (x, z, k, w, face = 1) => { for (let i = 0; i < k; i++) { const y = k === 1 ? 0 : (i / (k - 1) - .5) * w; person(o, [x, y, z], -.1 * face, [x + .3 * face, .13, z + .12], [x + .42 * face, .1, z - .38], look + 2 + i * 5, null, (look + i) % 3); } };
  if (style === 'auto') { // the cabin three-wheeler: nose over one wheel, soft hood over two benches
    const r = .22; m.body = true; loft(o, [[xT, .3, .88, hw * .92], [xT + .12, .22, .9, hw], [xT + .7, .22, .86, hw], [xT + .76, .2, .42, hw * .9], [.5, .2, .42, hw * .85]]);
    loft(o, [[.48, .24, .95, .42], [.82, .3, .96, .34], [1.06, .42, .9, .24], [xN - .1, .5, .78, .14]]); wheel(o, xN - .32, .05, r, .1, 12, false); for (const s of [1, -1]) { wheel(o, xT + .5, s * (hw - .03), r, .11, 12); m.box(xT + .22, xT + .8, s * hw - .03, s * hw + .02, r * 1.7, r * 2.3, DARK, PLAIN, true); }
    const zr = H - .08; loft(o, [[xT + .02, zr - .5, zr - .06, hw * .97], [xT + .18, zr - .08, H - .03, hw * .98], [0, zr - .06, H, hw * .96], [.72, zr - .06, H - .07, hw * .82]], hood, PLAIN, .98, .8);
    face4(m, [.74, -.52, .98], [.74, .52, .98], [.66, .44, zr - .04], [.66, -.44, zr - .04], [1, 0, .3], W3, GLASS); for (const s of [1, -1]) { post(.75, s * .53, .9, zr, DARK, .66, s * .45); post(xT + .72, s * (hw - .05), .85, zr, DARK); post(xT + .08, s * (hw - .05), .88, zr - .05, hood); m.box(xT + .03, xT + .3, s * (hw - .06), s * (hw - .03), .9, zr - .1, hood, PLAIN, true); } m.box(xT + .03, xT + .07, -hw * .9, hw * .9, .9, 1.25, hood, PLAIN, true); m.box(xT + .025, xT + .03, -.28, .28, 1.3, 1.5, '#1a2128', GLASS);
    m.box(xT + .12, xT + .55, -hw + .1, hw - .1, .5, .64, '#5a2420'); m.box(xT + .08, xT + .18, -hw + .1, hw - .1, .62, 1.1, '#5a2420'); m.box(.0, .3, -.18, .18, .52, .64, '#1d1d1f'); m.box(xT + .05, xT + .08, -.25, .25, .45, .63, DARK);
    lamps(o, xT, .66, null, 0, hw * .75, .16, .09); m.box(xN - .2, xN - .09, -.07, .07, .66, .8, LAMP, o.moving ? o.LIGHT : METAL); plates(o, xT - .01, .52, null, 0);
    if (n) { person(o, [.1, 0, .7], .1, [.55, .2, .98], [.55, .15, .32], look, null, 1); if (n > 1) sitters(xT + .38, .72, n - 1, W - .6); }
  } else if (style === 'erick') { // flat roof on thin posts, two benches face to face
    loft(o, [[xT, .34, .72, hw], [xT + .1, .3, .74, hw], [.35, .3, .72, hw]]); loft(o, [[.35, .3, .6, hw * .8], [.62, .35, .95, hw * .55], [.95, .45, .85, .16]]); wheel(o, xN - .3, .05, .23, .09, 12, false); for (const s of [1, -1]) wheel(o, xT + .45, s * (hw - .02), .23, .09, 12);
    for (const s of [1, -1]) { for (const x of [xT + .08, -.45, .42]) post(x, s * (hw - .06), .7, H - .1); m.box(xT + .1, -.55, s * .14, s * .36, .72, .8, '#3a2420'); } m.box(xT - .05, .6, -hw, hw, H - .1, H - .02, hood, PLAIN); m.box(xT + .05, .5, -hw + .08, hw - .08, H - .02, H + .02, hood, PLAIN, true);
    face4(m, [.66, -.4, 1.0], [.66, .4, 1.0], [.6, .38, H - .14], [.6, -.38, H - .14], [1, 0, .2], W3, GLASS); for (const s of [1, -1]) post(.66, s * .42, .9, H - .1, CHROME, .6, s * .4);
    lamps(o, xT, .55, null, 0, hw * .7, .14, .08); m.box(.94, .98, -.07, .07, .68, .82, LAMP, o.moving ? o.LIGHT : METAL); if (n) { person(o, [.12, 0, .78], .1, [.65, .2, 1.0], [.6, .15, .34], look, null, 1); for (let i = 1; i < n; i++) sitters(xT + (i & 1 ? .2 : .85), .84, 1, 0, i & 1 ? 1 : -1); }
  } else if (style === 'tuktuk') { // Bangkok: open sides, arched roof on chrome rails
    loft(o, [[xT, .38, .75, hw], [xT + .15, .3, .8, hw], [-.1, .3, .72, hw], [0, .3, .5, hw * .9], [.55, .3, .5, hw * .8]]); loft(o, [[.55, .32, .9, .36], [1.0, .45, .95, .26], [1.3, .55, .85, .12]]); wheel(o, xN - .25, .05, .24, .1, 12); for (const s of [1, -1]) wheel(o, xT + .42, s * (hw - .02), .24, .12, 12);
    loft(o, [[xT - .1, H - .2, H - .1, hw * .9], [xT + .5, H - .16, H, hw], [.3, H - .16, H - .02, hw * .96], [.85, H - .22, H - .13, hw * .7]], hood, PLAIN, .95, .8);
    for (const s of [1, -1]) { for (const x of [xT + .06, -.15, .7]) post(x, s * (hw - .08), .72, H - .16); m.rod([xT, s * (hw - .06), 1.1], [-.15, s * (hw - .06), 1.1], .022, .022, 4, CHROME, METAL, false); } face4(m, [.78, -.48, .95], [.78, .48, .95], [.7, .44, H - .25], [.7, -.44, H - .25], [1, 0, .2], W3, GLASS);
    m.box(xT + .12, xT + .55, -hw + .1, hw - .1, .65, .78, '#5a2420'); lamps(o, xT, .55, null, 0, hw * .7, .16, .1); m.box(1.28, 1.32, -.08, .08, .72, .86, LAMP, o.moving ? o.LIGHT : METAL); plates(o, xT - .01, .5, null, 0); if (n) { person(o, [.2, 0, .72], .1, [.75, .22, 1.02], [.7, .15, .34], look, null, 1); if (n > 1) sitters(xT + .38, .86, n - 1, W - .6); }
  } else if (style === 'sidecar') { // the Philippine tricycle: a motorbike with a roofed sidecar on its right
    bikeFront(.85, .48, n > 0); wheel(o, -.45, .53, .29, .1, 12); const i0 = m.T.length; loft(o, [[-.75, .32, .8, .42], [-.5, .24, .88, .45], [.25, .24, .86, .45], [.6, .32, .72, .36], [.85, .45, .6, .2]], W3, PAINT); shift(m, i0, -.3); wheel(o, -.35, -W / 2 + .02, .22, .09, 12);
    for (const s of [1, -1]) for (const x of [-.7, .35]) post(x, -.3 + s * .4, .8, H - .12); loft(o, [[-.85, H - .14, H - .06, .5], [.0, H - .12, H, .55], [.6, H - .16, H - .08, .45]], hood, PLAIN, .96, .85);
    face4(m, [.45, -.62, .85], [.45, .02, .85], [.4, -.02, H - .15], [.4, -.58, H - .15], [1, 0, .2], W3, GLASS); if (n > 1) sitters(-.4, .72, Math.min(2, n - 1), .4); plates(o, -.77, .55, null, 0);
  } else if (style === 'remork') { // a motorbike with a two-wheeled trailer of two benches, hitched over the seat
    bikeFront(xN - .3, 0, n > 0); wheel(o, xN - 1.6, .05, .29, .1, 12); for (const s of [1, -1]) wheel(o, xT + .85, s * (hw - .02), .26, .09, 12);
    loft(o, [[xT, .45, .72, hw * .92], [xT + .2, .4, .75, hw * .92], [xT + 1.7, .4, .72, hw * .92]]); m.rod([xT + 1.6, 0, .5], [xN - 1.35, 0, .9], .035, .035, 4, DARK, undefined, false);
    for (const s of [1, -1]) { for (const x of [xT + .15, xT + 1.55]) post(x, s * (hw - .12), .72, H - .12); m.box(xT + .25, xT + 1.45, s * (hw - .12), s * (hw - .13), 1.2, H - .2, '#8a2a24', PLAIN, true); m.box(xT + .25, xT + 1.45, s * (hw - .5), s * (hw - .15), .72, .86, '#5a2420'); }
    loft(o, [[xT - .1, H - .14, H - .06, hw * .9], [xT + .9, H - .1, H, hw], [xT + 1.9, H - .16, H - .08, hw * .85]], hood, PLAIN, .96, .85); plates(o, xT - .01, .55, null, 0); if (n > 1) sitters(xT + .45, .94, Math.min(2, n - 1), .5);
  } else if (style === 'bench') { // motorbike front, a bench for two or three behind under a canopy
    bikeFront(xN - .28, 0, n > 0); for (const s of [1, -1]) wheel(o, xT + .5, s * (hw - .02), .25, .1, 12);
    loft(o, [[xT, .34, .62, hw * .9], [xT + .15, .3, .66, hw * .95], [xT + 1.05, .3, .62, hw * .95], [xT + 1.35, .34, .45, .3]]); m.box(xT + .12, xT + .55, -hw + .12, hw - .12, .62, .76, '#3a2420'); m.box(xT + .08, xT + .18, -hw + .12, hw - .12, .76, 1.25, '#3a2420');
    for (const s of [1, -1]) { post(xT + .1, s * (hw - .08), .65, H - .15); post(xT + 1.0, s * (hw - .08), .62, H - .08); } loft(o, [[xT - .05, H - .3, H - .2, hw * .9], [xT + .35, H - .12, H - .02, hw * .96], [xT + 1.25, H - .1, H - .03, hw * .9]], hood, PLAIN, .96, .85); plates(o, xT - .01, .45, null, 0); if (n > 1) sitters(xT + .36, .85, Math.min(2, n - 1), .5);
  } else if (style === 'cargo') { // motorbike front, a steel load bed behind
    bikeFront(xN - .28, 0, n > 0); for (const s of [1, -1]) wheel(o, xT + .55, s * (hw - .01), .27, .11, 12);
    const x1 = xT + 1.75; m.box(xT, x1, -hw, hw, .5, .58, DARK); for (const s of [1, -1]) m.box(xT, x1, s * hw - .025, s * hw + .025, .58, .92, W3, PAINT); for (const x of [xT, x1]) m.box(x, x + .04, -hw, hw, .58, .92, W3, PAINT); m.rod([x1, 0, .5], [xN - 1.25, 0, .45], .04, .04, 4, DARK, undefined, false); if (ex.includes('load')) load(o, xT + .1, x1 - .1, hw - .1, .6, 1.3); plates(o, xT - .01, .45, null, 0);
  } else if (style === 'rickshaw') { // pedalled, the passengers high behind under a folding hood
    bikeFront(xN - .35, 0, true, true); for (const s of [1, -1]) ring(o, xT + .5, s * (hw - .04), .36, .045, 14, 4);
    m.rod([xT + .5, -hw + .1, .36], [xT + .5, hw - .1, .36], .02, .02, 4, DARK, undefined, false); m.rod([xT + .5, 0, .4], [xN - .9, 0, .45], .025, .025, 4, DARK, undefined, false);
    loft(o, [[xT + .12, .56, .86, hw * .82], [xT + .2, .5, .72, hw * .85], [xT + .85, .5, .68, hw * .8]]); m.box(xT + .2, xT + .6, -hw * .7, hw * .7, .72, .84, '#7a1f2a'); m.box(xT + .12, xT + .22, -hw * .75, hw * .75, .8, 1.25, W3, PAINT);
    const hc = hood; if (look & 1) loft(o, [[xT, 1.0, 1.3, hw * .8], [xT + .14, 1.45, H - .08, hw * .85], [xT + .5, H - .12, H, hw * .85], [xT + .9, H - .2, H - .1, hw * .8]], hc, PLAIN, .98, .7); else for (let i = 0; i < 3; i++) m.box(xT - .03 + i * .08, xT + .06 + i * .08, -hw * .85, hw * .85, 1.2 - i * .07, 1.32 - i * .07, hc);
    for (const s of [1, -1]) post(xT + .2, s * hw * .8, .86, look & 1 ? 1.4 : 1.2, DARK); if (n > 1) sitters(xT + .42, .94, Math.min(2, n - 1), .4);
  } else { // pedicab: the passenger in front, the driver behind and above
    for (const s of [1, -1]) ring(o, xN - .55, s * (hw - .04), .28, .045, 12, 4); ring(o, xT + .34, 0, .33, .045, 12, 3);
    loft(o, [[xN - 1.05, .3, 1.02, hw * .75], [xN - .85, .28, .66, hw * .8], [xN - .3, .3, .55, hw * .72], [xN, .34, .62, hw * .5]]); post(xT + .34, 0, .33, .95, DARK, xT + .45); m.rod([xN - .9, 0, .4], [xT + .34, 0, .33], .025, .025, 4, DARK, undefined, false); m.box(xT + .38, xT + .58, -.06, .06, .95, 1.0, DARK); m.rod([xN - 1.08, -.3, 1.08], [xN - 1.08, .3, 1.08], .015, .015, 4, CHROME, METAL);
    person(o, [xT + .5, 0, 1.1], .4, [xN - 1.08, .26, 1.1], [xT + .55, .14, .38], look, null, 1); if (look & 1) { for (const s of [1, -1]) post(xN - 1.0, s * hw * .7, 1.0, 1.45, DARK); loft(o, [[xN - 1.12, 1.35, 1.45, hw * .75], [xN - .75, 1.45, 1.52, hw * .7]], hood, PLAIN, .98, .8); } if (n > 1) sitters(xN - .72, .74, 1, 0);
  }
}

// ---------------------------------------------------------------- lorries
/** extras: cargo:#colour of the body or load */
function truck(o, P, ex) {
  const { m, PAINT, GLASS, METAL, PLAIN, SHEET, TINT } = o, { body, L, W, H } = P, hw = W / 2, xN = L / 2, xT = -L / 2, cargo = ex.find(e => e.startsWith('cargo'))?.split(':')[1] || '#e6e6e2', r = body === 'nose' ? .52 : .5; m.body = true;
  const semi = body === 'semi' || body === 'nose', nose = body === 'nose' ? 1.9 : 0, india = body === 'india', pak = body === 'pak', cabLen = semi ? 2.2 : 2.05, cx1 = xN - nose - .02, cx0 = cx1 - cabLen + (nose ? .5 : 0), cabTop = body === 'nose' ? 3.55 : semi ? 3.15 : india || pak ? 2.75 : 2.6, floor = semi ? 1.35 : 1.15, glassZ = cabTop - (body === 'nose' ? 1.25 : .5);
  // the cab: rounded box, windscreen, side windows
  loft(o, [[cx0, .85, cabTop, hw * .96], [cx0 + .12, .75, cabTop + .02, hw * .98], [cx1 - .22, .72, cabTop, hw * .98], [cx1 - .05, .75, cabTop - .18, hw * .96], [cx1, .8, cabTop - .7, hw * .94]], W3, PAINT, .96, .93);
  face4(m, [cx1 + .012, -hw * .86, glassZ - .65], [cx1 + .012, hw * .86, glassZ - .65], [cx1 - .075, hw * .84, glassZ + .2], [cx1 - .075, -hw * .84, glassZ + .2], [1, 0, .1], W3, GLASS); if (india || pak) m.box(cx1 - .03, cx1 + .02, -.03, .03, glassZ - .65, glassZ + .2, W3, PAINT);
  for (const s of [1, -1]) { m.quad([cx0 + .55, s * (hw * .985 + .008), glassZ - .65], [cx1 - .25, s * (hw * .985 + .008), glassZ - .65], [cx1 - .3, s * (hw * .985 + .008), glassZ + .12], [cx0 + .55, s * (hw * .985 + .008), glassZ + .12], W3, GLASS); m.box(cx1 - .1, cx1 + .0, s * (hw + .02) - .02, s * (hw + .02) + .02, glassZ - .6, glassZ, DARK); m.box(cx0 + .5, cx0 + .52, s * hw * .99 - .004, s * hw * .99 + .004, .9, glassZ - .65, DARK, PLAIN, true); }
  if (nose) { loft(o, [[cx1 - .02, .75, 2.05, hw * .8], [xN - .35, .75, 1.85, hw * .72], [xN - .08, .75, 1.75, hw * .68]], W3, PAINT, .95, .9); m.box(xN - .09, xN - .05, -hw * .5, hw * .5, .95, 1.7, CHROME, METAL); for (const s of [1, -1]) { m.box(xN - 1.45, xN - .25, s * hw * .72, s * hw * .99, 1.0, 1.28, W3, PAINT); m.rod([cx0 - .1, s * hw * .8, 1.1], [cx0 - .1, s * hw * .8, H - .05], .09, .09, 8, CHROME, METAL); } }
  m.box(xN - .14, xN + .02, -hw * .98, hw * .98, .55, .9, nose ? CHROME : TRIM, nose ? METAL : PLAIN); if (!nose) m.box(cx1 - .02, cx1 + .016, -hw * .6, hw * .6, .98, 1.45, DARK, PLAIN, true); lamps(o, null, 0, xN + .02, .66, hw * .72, .3, .16);
  // frame, wheels
  m.box(xT + .15, cx1 - .4, -.45, .45, .68, floor - .1, DARK); const axles = semi ? [[xN - (nose ? .9 : 1.35), 0], [cx0 + .2 - (nose ? .1 : 0), 1], [cx0 - 1.15, 1], [xT + 1.0, 1], [xT + 2.35, 1], [xT + 3.7, 1]] : [[xN - 1.35, 0], [xT + 1.9, 1]];
  for (const [x, twin] of axles) for (const s of [1, -1]) { wheel(o, x, s * (hw - .03), r, twin ? .5 : .32, 14); m.box(x - r - .06, x + r + .06, s * (hw - .5), s * (hw - .02), r * 2 + .05, r * 2 + .1, DARK, PLAIN, true); }
  // the body
  const b1 = semi ? cx0 - .25 : cx0 - .18, b0 = xT + .02, side = (z0, z1, col, mat, x0 = b0, x1 = b1, w = hw) => { m.box(x0, x1, -w, w, z0, z1, col, mat); };
  if (body === 'box' || semi) { side(floor, H, cargo, SHEET); for (const s of [1, -1]) m.box(b0, b1, s * hw - .012, s * hw + .012, floor, floor + .12, TRIM, PLAIN, true); m.box(b0 - .012, b0, -.008, .008, floor + .1, H - .1, DARK, PLAIN, true); if (semi) for (const s of [1, -1]) { m.box(xT + 4.4, cx0 - 1.7, s * (hw - .05) - .015, s * (hw - .05) + .015, .6, 1.0, CHROME, METAL); m.rod([b1 - 2.4, s * .7, floor], [b1 - 2.4, s * .7, .35], .07, .07, 6, DARK); } }
  else if (body === 'tanker') { const z = floor + .95; m.rod([b0 + .25, 0, z], [b1 - .2, 0, z], .98, .98, 16, cargo, METAL); for (const x of [b0 + .2, b1 - .25]) m.rod([x, 0, z], [x + .06, 0, z], .8, .8, 12, TRIM); m.box(b0 + 1, b1 - 1, -.2, .2, z + .9, z + 1.05, TRIM); }
  else if (body === 'open') { side(floor - .08, floor, DARK, PLAIN); for (const s of [1, -1]) m.box(b0, b1, s * hw - .035, s * hw + .035, floor, floor + .65, cargo, METAL); for (const x of [b0, b1 - .07]) m.box(x, x + .07, -hw, hw, floor, floor + .65, cargo, METAL); load(o, b0 + .2, b1 - .2, hw - .15, floor, 2.2); }
  else { // painted lorries: tall sides with borders, a board or a prow over the cab, a heaped tarpaulin
    const top = pak ? 3.35 : 2.85, C = ['#f2f2ea', '#e2b52b', '#c22a6a', '#2f9a6a', '#2a7ab8', '#d9791f']; side(floor, top, cargo, METAL);
    for (const s of [1, -1]) { const y = s * (hw + .008), bar = (x0, x1, z0, z1, c) => m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], c, METAL); bar(b0, b1, floor + .04, floor + .16, C[1]); bar(b0, b1, top - .16, top - .04, C[2]); const k = Math.round((b1 - b0) / .75); for (let i = 0; i < k; i++) { const x = b0 + (b1 - b0) * i / k, w = (b1 - b0) / k; bar(x, x + .05, floor + .16, top - .16, C[0]); const zm = (floor + top) / 2, c = C[(i * 5 + (pak ? 2 : 3)) % 6]; m.quad([x + w * .2, y, zm], [x + w / 2, y, zm - .35], [x + w * .8, y, zm], [x + w / 2, y, zm + .35], c, METAL); if (pak) { bar(x + w * .15, x + w * .85, top - .52, top - .3, C[(i + 4) % 6]); bar(x + w * .15, x + w * .85, floor + .3, floor + .52, C[(i + 1) % 6]); } } }
    for (let i = 0; i < 3; i++) m.quad([b0 - .012, hw * .9, floor + .15 + i * .4], [b0 - .012, -hw * .9, floor + .15 + i * .4], [b0 - .012, -hw * .9, floor + .4 + i * .4], [b0 - .012, hw * .9, floor + .4 + i * .4], C[i * 2], METAL);
    loft(o, [[b0 + .05, top - .1, top + .15, hw * .97], [b0 + .7, top - .1, H - .1, hw], [lerp(b0, b1, .55), top - .1, H, hw], [b1 - .1, top - .1, H - .3, hw * .95]], pak ? '#6a7a62' : '#3a6a9a', PLAIN, .98, .75);
    if (india) { m.box(cx1 - .25, cx1 - .02, -hw * .96, hw * .96, cabTop, cabTop + .48, W3, PAINT); for (let i = 0; i < 7; i++) m.box(cx1 - .02, cx1 - .005, -hw * .9 + i * hw * .26, -hw * .9 + i * hw * .26 + .24, cabTop + .1, cabTop + .38, C[i % 6], METAL, true); for (const s of [1, -1]) m.box(cx1 + .02, cx1 + .05, s * hw * .9 - .03, s * hw * .9 + .03, 1.3, 1.75, DARK); }
    else { loft(o, [[cx0 + .3, cabTop, cabTop + .9, hw * .97], [cx1 + .1, cabTop, cabTop + 1.2, hw], [cx1 + .6, cabTop + .55, H, hw * .9]], W3, PAINT, 1, .86); for (let i = 0; i < 9; i++) { const y = -hw * .8 + i * hw * .2; m.quad([cx1 + .2, y - .1, cabTop + .2], [cx1 + .2, y + .1, cabTop + .2], [cx1 + .28, y + .1, cabTop + .62], [cx1 + .28, y - .1, cabTop + .62], C[i % 6], METAL); } for (let i = 0; i < 14; i++) m.box(xN, xN + .025, -hw * .9 + i * hw * .135, -hw * .9 + i * hw * .135 + .025, .3, .55, CHROME, METAL, true); }
  }
  if (o.fine) lorryKit(o, { cx0, cx1, cabTop, glassZ, hw, xN, xT, b0, b1, floor, H, r, semi, nose, van: body === 'box' || semi });
  lamps(o, xT, .9, null, 0, hw * .8, .3, .1); m.box(xT + .02, xT + .1, -hw * .95, hw * .95, .62, .75, DARK); plates(o, xT - .012, .9, xN + .03, .72);
}

// ---------------------------------------------------------------- buses, jeepneys, the car rapide
function bus(o, P, ex) {
  const { m, PAINT, GLASS, METAL, PLAIN, LIGHT } = o, { style, L, W, H } = P, hw = W / 2, xN = L / 2, xT = -L / 2; m.body = true;
  const roofC = ex.find(e => e.startsWith('top'))?.split(':')[1], stripe = ex.find(e => e.startsWith('stripe'))?.split(':')[1];
  const band = (x0, x1, z0, z1, col, mat, e = .008, w = hw * .985) => { for (const s of [1, -1]) face4(m, [x0, s * (w + e), z0], [x1, s * (w + e), z0], [x1, s * (w + e), z1], [x0, s * (w + e), z1], [0, s, 0], col, mat); };
  const windows = (x0, x1, z0, z1, pitch, pw = .1, w) => { band(x0, x1, z0, z1, W3, GLASS, .008, w); for (let x = x0; x <= x1 - .05; x += pitch) band(x, x + pw, z0, z1, W3, PAINT, .014, w); band(x1 - pw, x1, z0, z1, W3, PAINT, .014, w); };
  const axle = (x, r, w = .34) => { for (const s of [1, -1]) { m.box(x - r * 1.18, x + r * 1.18, s * (hw - .12), s * (hw + .002), .35, r * 2.14, '#0e0e10', PLAIN, true); wheel(o, x, s * (hw + .02), r, w, 14); } };
  const rack = (x0, x1, z) => { for (const s of [1, -1]) { m.rod([x0, s * hw * .8, z + .22], [x1, s * hw * .8, z + .22], .025, .025, 4, CHROME, METAL, false); for (let x = x0; x <= x1; x += 1.2) m.rod([x, s * hw * .8, z - .05], [x, s * hw * .8, z + .22], .02, .02, 3, CHROME, METAL, false); } load(o, x0 + .4, lerp(x0, x1, .7), hw * .7, z, .75); for (const y of [-.15, .15]) m.rod([xT - .05, y, .7], [x0 + .1, y, z + .2], .02, .02, 3, CHROME, METAL, false); };
  if (style === 'jeepney' || style === 'rapide') {
    const jp = style === 'jeepney', nose = jp ? 1.35 : 0, cab = xN - nose, zb = jp ? 1.3 : 1.25, top = jp ? H : H - .5, zr = top - (jp ? .1 : .3), mat = jp ? METAL : PAINT;
    loft(o, [[xT, .55, zb, hw * .96], [xT + .2, .45, zb, hw], [cab - .1, .45, zb, hw], [cab, .5, zb, hw * .96]], W3, mat);
    if (jp) { loft(o, [[cab - .02, .5, 1.22, .62], [xN - .25, .5, 1.12, .56], [xN - .05, .55, 1.05, .52]], W3, mat); m.box(xN - .06, xN - .03, -.45, .45, .62, 1.0, CHROME, METAL); for (let i = -4; i <= 4; i++) m.box(xN - .032, xN - .022, i * .09 - .012, i * .09 + .012, .66, .98, DARK, PLAIN, true); for (const s of [1, -1]) { m.box(cab - .05, xN - .15, s * .6, s * hw, .82, .96, '#a32624', PAINT); m.rod([xN - .4, s * .4, 1.12], [xN - .4, s * .4, 1.42], .02, .03, 4, CHROME, METAL); } m.box(xN - .02, xN + .06, -hw, hw, .42, .62, CHROME, METAL); }
    else loft(o, [[cab, .55, 1.6, hw * .96], [cab + .001, .55, 1.5, hw * .9]], W3, mat);
    for (const s of [1, -1]) { for (let x = xT + .06; x < cab - .2; x += (cab - xT - .3) / (jp ? 5 : 4)) m.rod([x, s * (hw - .04), zb], [x, s * (hw - .04), zr], .035, .035, 4, jp ? CHROME : W3, mat, false); m.box(xT + .3, cab - .9, s * (hw - .45), s * (hw - .1), .85, 1.0, '#5a2420'); }
    loft(o, [[xT - .05, zr - .06, zr + .1, hw * .94], [xT + .3, zr - .04, top - .05, hw], [cab - .5, zr - .04, top, hw], [cab + (jp ? .15 : .02), zr - .06, top - .15, hw * .92]], W3, mat);
    face4(m, [cab + .01, -hw * .9, zb + .05], [cab + .01, hw * .9, zb + .05], [cab - .06, hw * .88, zr - .06], [cab - .06, -hw * .88, zr - .06], [1, 0, .1], W3, GLASS); m.box(cab - .05, cab + .03, -.03, .03, zb, zr, CHROME, METAL);
    if (jp) { band(xT + .2, cab - .2, zb - .35, zb - .1, '#f2f2ea', METAL, .01, hw); band(xT + .5, cab - .8, zb - .31, zb - .14, '#a32624', METAL, .016, hw); band(xT + .3, cab - .3, zr + .02, zr + .16, '#e2b52b', METAL, .02, hw * .98); }
    else { band(xT + .1, cab - .1, zb - .3, zb - .08, '#f0c419', METAL, .01, hw); band(xT + .1, cab - .1, .6, .75, '#f2f2ea', METAL, .01, hw); band(xT + .3, cab - .2, zr + .02, zr + .18, '#f0c419', METAL, .02, hw * .97); rack(xT + .4, cab - .7, top); }
    axle(cab - (jp ? -.55 : .6), .38, .24); axle(xT + 1.1, .38, .24); lamps(o, xT, .75, xN + .0, jp ? .86 : .9, hw * .72, .2, .16); plates(o, xT - .012, .62, xN + .065, .52); return;
  }
  const school = style === 'school' || style === 'chicken', ord = style === 'ordinary', coach = style === 'coach', dbl = style === 'double', nose = school ? 1.35 : 0, front = xN - nose, low = school ? .75 : .38, r = school ? .5 : .48, top = style === 'chicken' || ord ? H - .55 : H /* the rest is what rides on the roof */;
  loft(o, [[xT, low + .15, top - .12, hw * .97], [xT + .18, low, top, hw], [front - .25, low, top, hw], [front - .06, low + .05, top - .12, hw * .99], [front, low + .15, top - (school ? .45 : .35), hw * .97]], W3, PAINT, .98, .9);
  const z0 = coach ? 1.75 : school ? 1.75 : ord ? 1.45 : 1.25, z1 = coach ? H - .5 : school ? z0 + .65 : dbl ? 2.05 : Math.min(2.45, top - .4);
  windows(xT + .35, front - .75, z0, z1, school ? .72 : ord ? 1.05 : 1.45, school ? .14 : .09, hw);
  if (dbl) windows(xT + .25, front - .3, 2.85, 3.75, 1.35, .09, hw);
  if (ord) for (const k of [.3, .62]) band(xT + .4, front - .8, lerp(z0, z1, k), lerp(z0, z1, k) + .035, CHROME, METAL, .03, hw);
  face4(m, [front + .012, -hw * .9, z0 - .15], [front + .012, hw * .9, z0 - .15], [front - .03, hw * .88, z1 + .12], [front - .03, -hw * .88, z1 + .12], [1, 0, 0], W3, GLASS); if (ord || school) m.box(front - .02, front + .03, -.025, .025, z0 - .15, z1 + .1, W3, PAINT);
  if (dbl) face4(m, [front - .02, -hw * .9, 2.85], [front - .02, hw * .9, 2.85], [front - .12, hw * .86, 3.75], [front - .12, -hw * .86, 3.75], [1, 0, .1], W3, GLASS);
  face4(m, [xT - .012, -hw * .8, z0 + .05], [xT - .012, hw * .8, z0 + .05], [xT - .012, hw * .8, Math.min(z1, top - .25)], [xT - .012, -hw * .8, Math.min(z1, top - .25)], [-1, 0, 0], W3, GLASS);
  for (const x of school ? [front - .65] : coach ? [front - .9] : [front - .95, -.2]) m.quad([x, -hw - .016, low + .05], [x + .8, -hw - .016, low + .05], [x + .8, -hw - .016, z1], [x, -hw - .016, z1], '#171c22', GLASS); // doors, on the right
  if (!school && !dbl) { const z = coach ? H - .42 : z1 + .18; m.quad([front - .005, -hw * .62, z], [front - .005, hw * .62, z], [front - .03, hw * .62, z + .24], [front - .03, -hw * .62, z + .24], '#101010'); m.quad([front, -hw * .45, z + .05], [front, hw * .45, z + .05], [front - .02, hw * .45, z + .18], [front - .02, -hw * .45, z + .18], '#e8a21a', o.moving ? LIGHT : PLAIN); }
  if (!school && !ord) m.box(lerp(xT, front, .35), lerp(xT, front, .65), -hw * .65, hw * .65, top, top + .12, '#c9ccd0', METAL, true);
  if (school) { loft(o, [[front - .02, .75, 1.62, hw * .8], [xN - .25, .75, 1.5, hw * .7], [xN - .05, .8, 1.4, hw * .66]], W3, PAINT, .95, .85); m.box(xN - .06, xN - .03, -hw * .42, hw * .42, .88, 1.35, DARK); for (const s of [1, -1]) m.box(front - .1, xN - .15, s * hw * .72, s * hw * .99, 1.0, 1.18, DARK); if (style === 'school') { band(xT + .2, front - .1, 1.05, 1.11, DARK, PLAIN, .012, hw); band(xT + .2, front - .1, 1.55, 1.63, DARK, PLAIN, .012, hw); m.box(xT + .3, front - .4, -hw * .8, hw * .8, top, top + .03, '#eeeeec', METAL, true); } else { band(xT + .2, front - .1, 1.0, 1.2, '#f2f2ea', METAL, .012, hw); band(xT + .2, front - .1, 1.28, 1.42, '#e2b52b', METAL, .012, hw); band(xT + .2, front - .1, 1.48, 1.58, '#c22a1e', METAL, .012, hw); m.box(xN - .02, xN + .06, -hw * .9, hw * .9, .5, .75, CHROME, METAL); m.box(front - .2, front + .12, -hw * .9, hw * .9, z1 + .14, z1 + .34, CHROME, METAL); } }
  else m.box(xN - .08, xN + .02, -hw, hw, low - .05, low + .28, TRIM, PLAIN, true);
  if (style === 'chicken' || ord) rack(xT + .5, front - 1.6, top + .03);
  if (stripe) band(xT + .02, front - .05, z0 - .28, z0 - .08, stripe, METAL, .012, hw);
  if (roofC) m.box(xT + .25, front - .4, -hw * .86, hw * .86, top - .01, top + .025, roofC, METAL, true);
  for (const s of [1, -1]) m.box(front - .18, front - .08, s * (hw + .012) - .012, s * (hw + .012) + .012, z0 - .1, z0 + .35, DARK);
  if (o.fine) busKit(o, { xN, xT, front, hw, low, top, z0, z1, r, school, axles: [front - (school ? -.55 : 1.8), xT + (school ? 2.6 : 2.4)] });
  axle(front - (school ? -.55 : 1.8), r); axle(xT + (school ? 2.6 : 2.4), r, .5);
  lamps(o, xT, low + .5, xN, school ? .98 : low + .35, hw * (school ? .62 : .75), .3, .14); plates(o, xT - .012, low + .25, xN + (school ? .065 : .03), low + .1);
}

// ---------------------------------------------------------------- carts and tractors
function cart(o, P, ex) {
  const { m, PAINT, METAL, PLAIN } = o, { style, L, W } = P, hw = W / 2, xN = L / 2, xT = -L / 2, n = +(ex.find(e => e[0] === 'n')?.[1] || 0), look = +(ex.find(e => /^l\d/.test(e))?.slice(1) || 0), wood = '#7a5a3a';
  const walker = (x, y) => { for (const s of [1, -1]) m.rod([x + s * .18, y + s * .1, .02], [x, y + s * .09, .9], .06, .085, 5, LEGS[look & 3]); m.rod([x, y, .9], [x + .2, y, 1.42], .13, .16, 7, SHIRT[look % 8]); m.rod([x + .24, y, 1.5], [x + .26, y, 1.72], .1, .09, 7, SKIN[1]); for (const s of [1, -1]) m.rod([x + .16, y + s * .18, 1.36], [x + .55, y + s * .24, 1.0], .045, .035, 4, SKIN[1]); };
  if (style === 'hand') { for (const s of [1, -1]) { ring(o, -.1, s * (hw - .03), .34, .05, 12, 4); m.rod([xT, s * (hw - .2), .72], [xN - .55, s * (hw - .2), .74], .025, .025, 4, wood); m.rod([xN - .55, s * (hw - .2), .74], [xN - .4, s * .26, 1.0], .02, .02, 4, wood); } m.box(xT, xN - .7, -hw + .12, hw - .12, .66, .72, wood); m.rod([-.1, -hw, .34], [-.1, hw, .34], .025, .025, 4, DARK); if (ex.includes('load')) load(o, xT + .05, xN - .75, hw - .15, .72, 1.2); if (n) walker(xN - .9 + .35, 0); return; }
  if (style === 'ox' || style === 'donkey') {
    const ox = style === 'ox', r = ox ? .65 : .32, bx0 = xT, bx1 = xT + (ox ? 2.5 : 1.8), zf = r + (ox ? .12 : .2), coat = ox ? ['#d8d2c4', '#b9ada0', '#6a5444'][look % 3] : ['#8a8078', '#6a5a4c'][look & 1];
    for (const s of [1, -1]) { if (ox) ring(o, (bx0 + bx1) / 2, s * (hw - .06), r, .08, 14, 5); else wheel(o, (bx0 + bx1) / 2, s * (hw - .02), r, .1, 12); m.box(bx0, bx1, s * (hw - .2) - .03, s * (hw - .2) + .03, zf, zf + .45, wood, PLAIN, true); m.rod([bx1, s * .3, zf], [xN - .9, s * (ox ? .14 : .3), ox ? 1.15 : .8], .035, .03, 4, wood); }
    m.box(bx0, bx1, -hw + .2, hw - .2, zf - .06, zf, wood); if (ex.includes('load')) load(o, bx0 + .1, bx1 - .1, hw - .25, zf, 1.6);
    const beast = (h, len) => { const y = 0, x = xN - len / 2 - .12; loft(o, [[x - len / 2, h * .55, h * .93, .14], [x - len * .25, h * .45, h, .25], [x + len * .2, h * .45, h * .96, .24], [x + len / 2, h * .55, h * 1.02, .14]].map(([a, b, c, w]) => [a, b, c, ox ? w : w * .75]), coat, PLAIN, .7, .6); for (const i of [-.4, .36]) for (const s of [1, -1]) m.rod([x + len * i, y + s * .1, .02], [x + len * i, y + s * .1, h * .6], .045, .075, 5, coat); m.rod([x + len * .45, y, h * .88], [x + len * .62, y, h * (ox ? .95 : 1.2)], .15, .09, 6, coat); m.rod([x + len * .6, y, h * (ox ? .97 : 1.22)], [x + len * .76, y, h * (ox ? .76 : 1.0)], .1, .06, 6, coat); for (const s of [1, -1]) m.rod([x + len * .62, y + s * .07, h * (ox ? 1.0 : 1.26)], [x + len * .58, y + s * (ox ? .26 : .12), h * (ox ? 1.18 : 1.46)], .022, .008, 4, ox ? '#c9c2b0' : coat); };
    if (ox) { for (const y of [.42, -.42]) { const i0 = m.T.length; beast(1.3, 1.9); shift(m, i0, y); } m.rod([xN - 1.0, -.65, 1.28], [xN - 1.0, .65, 1.28], .045, .045, 5, wood); } else beast(1.05, 1.35);
    if (n) person(o, [bx1 - .15, 0, zf + .14], .12, [bx1 + .3, .15, zf + .4], [bx1 + .25, .2, zf - .3], look, null, 1); return;
  }
  // tractor with an open seat and a trailer
  const x1 = xN, R = .68, r = .36, xb = x1 - 2.5;
  loft(o, [[x1 - 1.55, .75, 1.38, .3], [x1 - .25, .72, 1.3, .27], [x1 - .08, .75, 1.22, .24]], W3, PAINT); m.box(x1 - .1, x1 - .06, -.2, .2, .8, 1.2, DARK); m.box(xb - .1, x1 - .3, -.22, .22, .5, .85, '#3a3c3e', METAL); m.rod([x1 - .9, .2, 1.3], [x1 - .9, .2, 2.1], .04, .04, 5, DARK);
  for (const s of [1, -1]) { wheel(o, x1 - .45, s * .72, r, .18, 12); wheel(o, xb, s * .92, R, .34, 14); m.box(xb - .5, xb + .45, s * .6, s * .94, R * 2 + .04, R * 2 + .12, W3, PAINT); }
  m.rod([xb + .7, 0, 1.3], [xb + .45, 0, 1.68], .025, .025, 4, DARK); m.rod([xb + .45, -.2, 1.68], [xb + .45, .2, 1.68], .02, .02, 4, DARK); if (n) person(o, [xb + .05, 0, 1.25], .05, [xb + .45, .18, 1.68], [xb + .65, .3, .75], look, null, 1);
  const t0 = xT, t1 = xb - 1.0; for (const s of [1, -1]) { wheel(o, t0 + 1.0, s * hw, .42, .26, 12); m.box(t0, t1, s * (hw - .06) - .03, s * (hw - .06) + .03, .95, 1.55, '#8f7a5e'); } m.box(t0, t1, -hw + .06, hw - .06, .86, .95, '#6a5a44'); for (const x of [t0, t1 - .05]) m.box(x, x + .05, -hw + .06, hw - .06, .95, 1.55, '#8f7a5e'); m.rod([t1, 0, .7], [xb - .4, 0, .65], .05, .05, 5, DARK); if (ex.includes('load')) load(o, t0 + .15, t1 - .15, hw - .2, .96, 2.4);
}

// ---------------------------------------------------------------- recipes
const FORMS = { four, two, three, truck, bus, cart };
const KEYS = { four: ['wheel', 'base', 'front', 'cowl', 'screen', 'roof', 'back', 'belt', 'nose', 'deck', 'sill', 'bed', 'panel', 'canopy', 'upright'], two: ['style', 'wheel', 'base', 'seat', 'tyre'], three: ['style'], truck: ['body'], bus: ['style'], cart: ['style'] };
/** the recipe of a kind: name: car (standing), drive, truck, bus, slow (moving), moto (two wheels standing), ride (moving); extras: words that change the mesh; plate: [shape, front, rear, strips] or null */
export function recipeOf(name, k, extras = [], plate = null) { const P = k.parts, [w, l, h] = k.size_m; return [name, P.form, [l, w, h, ...KEYS[P.form].map(q => P[q] ?? 0)].join(), extras.join(';'), ...plate || []].join('|'); }
const build = moving => (MADE, face, form, nums, extras = '', kind, front, rear, strips) => {
  const m = new MADE.Mesh(), v = nums.split(','), P = { L: +v[0], W: +v[1], H: +v[2] }; KEYS[form].forEach((q, i) => P[q] = isNaN(v[i + 3]) ? v[i + 3] : +v[i + 3]);
  FORMS[form]({ ...MADE, m, moving, seed: form + nums, face: strips ? face : null, plate: kind ? [kind, front, rear, strips] : null }, P, extras ? extras.split(';') : []); return m.done(34);
};
/** shapes that no kind names itself, and the kind they belong to */
export const kinds = { car: 'vehicle', drive: 'vehicle', truck: 'vehicle', bus: 'vehicle', slow: 'vehicle', ride: 'vehicle', moto: 'vehicle' };
export const shapes = { car: build(false), drive: build(true), truck: build(true), bus: build(true), slow: build(true), ride: build(true), moto: build(false) };
/** metres (times the reach of the quality) to which a shape is drawn; cars, lorries and buses on main roads go on as boxes of thin.js from there */
export const reach = { car: 430, drive: 430, truck: 700, bus: 700, slow: 260, ride: 230, moto: 130 };
/** nearer than this to the eye nothing of it is drawn: nobody stands inside a car */
export const near = { car: 1.1, drive: 1.1, truck: 1.4, bus: 1.4, slow: .9, ride: .6, moto: .6 };
export const hours = { drive: percent('18 10 7 7 12 32 66 95 100 80 72 72 75 74 76 85 95 100 90 68 52 42 32 22'), ride: percent('10 5 3 3 6 25 65 95 100 80 70 70 75 72 72 85 95 100 90 65 45 32 22 14'), truck: percent('35 30 28 30 40 55 75 85 90 100 100 95 85 90 95 90 80 70 60 55 50 45 42 38'), bus: percent('5 2 2 2 8 45 80 100 100 75 65 65 70 70 75 85 100 100 85 65 50 40 25 12'), slow: percent('5 3 2 3 10 35 70 90 100 90 80 70 60 70 80 90 100 90 70 40 25 15 10 6') };

// ---------------------------------------------------------------- where they stand and go
const NAME = { truck: 'truck', bus: 'bus', cart: 'slow' };
const WEIGHTS = new WeakMap(); // per tree: what holds for a whole place
function facts(tree, p, kit) {
  let by = WEIGHTS.get(tree); if (!by) WEIGHTS.set(tree, by = new Map()); const key = p.keys.join() + '/' + kit.key; let f = by.get(key); if (f) return f;
  const V = tree.kind('vehicle').parts, at = t => tree.value(t, p), w = {}; let last = 0; for (const [id, up] of tree.shares('vehicle', p)) { w[id] = up - last; last = up; }
  f = { w }; for (const k in V) f[k] = at(V[k]); const c = kit.cars; f.plate = [c.plate, c.plates[0], c.plates[1] ?? c.plates[0], [c.plate_left, c.plate_right, c.plate_top, c.plate_rim, c.plate_ink, c.number].join()];
  f.busyScale = [6, 21, 45, 80][f.busy] ?? 21; f.traffic = Math.min(1.2, c.traffic); f.fleet = Math.min(1.5, f.motor / 400) + .2; by.set(key, f); return f;
}
/** how many of each group pass along a road of this rank, as weights, and how many vehicles per km of both directions */
function mix(f, rank, town, dirt) {
  const w = { ...f.w }, mul = (k, m) => { if (w[k]) w[k] *= m; };
  if (rank >= 5) { mul('slow', 0); mul('three_wheeler', 0); if (w.two_wheeler) w.two_wheeler *= f.small_bikes_banned ? .08 : .5; mul('lorry', 2.5); mul('bus', 1.2); }
  else if (!town) { mul('lorry', rank >= 3 ? 3 : 1.2); mul('slow', 1.5); if (rank < 3) mul('bus', .4); }
  else if (rank === 2) { mul('lorry', .6); mul('bus', .4); }
  else if (rank < 2) { mul('lorry', .2); mul('bus', 0); }
  let t = 0; for (const k in w) t += w[k]; let per = f.busyScale;
  if (rank >= 5) per = Math.max(14, per * .7); else if (!town) per = (rank >= 4 ? 13 : rank === 3 ? 7 : rank === 2 ? 3 : .8) * f.fleet; else per *= rank >= 4 ? 1 : rank === 3 ? .85 : rank === 2 ? .45 : rank === 1 ? .13 : .04;
  return { w, total: t || 1, per: per * f.traffic * (dirt ? .35 : 1), two: (w.two_wheeler || 0) / (t || 1) };
}
/** one kind out of the groups with those weights; never a group `not` */
function choose(tree, p, w, h, not = '') { let t = 0; for (const k in w) if (k !== not) t += w[k]; let v = U(h, 3) * t; for (const k in w) { if (k === not) continue; v -= w[k]; if (v <= 0 && w[k] > 0) return tree.pick(k, p, hash(h, 5)); } return null; }
const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), DUST = rgbOf('#a8906a'), dusty = (c, k) => pack(rgbOf(c).map((v, i) => v + (DUST[i] - v) * k));
/** one key of { choice: weight } for a number from 0 to 1 */
const weigh = (o, u) => { let t = 0; for (const k in o) t += o[k]; u *= t; for (const k in o) if ((u -= o[k]) < 0) return k; return Object.keys(o)[0]; };
/** what a thing of kind k looks like: { id, colour (packed), long, size }. h: its own random number; q: { moving, town, taxi } */
function dress(tree, p, f, kit, k, h, q) {
  const R = n => U(h, n), P = k.parts, g = k.extends, { laden, fitted, van_paint } = tree.raw.vehicle.parts, v = tree.differ(k, p, hash(h, 9)), ex = [], look = Math.floor(R(11) * 6); let name = P.form === 'two' ? q.moving ? 'ride' : 'moto' : q.moving ? NAME[P.form] || 'drive' : 'car', paint = v.paint, plate = f.plate, long = v.long || 1;
  if (P.form === 'two') {
    const cycle = P.style === 'bicycle' || P.style === 'sport' || P.style === 'cargo'; plate = null; if (q.moving) { const two = f.pillion, n = cycle ? 1 : R(12) < two[1] ? 3 : R(12) < two[0] + two[1] ? 2 : 1; const lid = n > 1 ? f.helmet > .5 : R(13) < (cycle ? f.helmet * f.helmet * f.helmet * .6 : f.helmet), load = n === 1 && R(14) < (cycle ? laden.bicycle : f.discipline < .9 ? laden.motorbike : laden.motorbike_orderly), own = k.id.length; /* few different meshes: clothes differ by kind and by how many ride */ ex.push('n' + n, 'l' + (own + n * 3)); if (lid) ex.push('h'); if (load) ex.push(!cycle && f.discipline < .75 && k.id === 'commuter' ? 'sacks' : 'box'); }
    else if (cycle && R(14) < fitted.bicycle_rack) ex.push('rear');
  } else if (P.form === 'three') {
    const tc = f.three_color; paint ||= tc[Math.floor(R(12) * tc.length)]; if (g === 'three_wheeler') { if (P.style === 'cargo') { if (R(13) < laden.cargo_tricycle) ex.push('load'); paint = ['#b3261e', '#23407c', '#2f7a3f'][Math.floor(R(12) * 3)]; } else ex.push('hood:' + (p.iso === 'IND' || p.iso === 'BGD' ? '#e2b52b' : '#1d1d1f')); if (kit.cars.tuktuk && (p.iso === 'IND' || P.style === 'auto' && R(15) < .7)) { paint = kit.cars.tuktuk[Math.floor(R(12) * kit.cars.tuktuk.length)]; } } else { ex.push('hood:' + (R(14) < .5 ? '#c22a6a' : '#2f8f5a')); plate = null; }
    ex.push('n' + (q.moving ? R(16) < .45 ? 1 : 3 : 0)); if (q.moving) ex.push('l0');
  } else if (P.form === 'cart') { plate = null; ex.push('n' + (q.moving ? 1 : 0), 'l0'); if (R(12) < laden.cart) ex.push('load'); }
  else if (P.form === 'four') {
    if (g === 'car') { paint = kit.cars.paint[Math.floor(R(12) * kit.cars.paint.length)]; if (k.id === 'classic_car') paint = ['#4f9fa8', '#b0302a', '#e8e4d8', '#3f6a94', '#d8a83a', '#8fae8a'][Math.floor(R(12) * 6)];
      if (q.taxi && (k.id === 'sedan' || k.id === 'hatchback' || k.id === 'estate_car' || k.id === 'old_sedan' || k.id === 'mpv' || k.id === 'classic_car')) { const t = f.taxi; if (t[0] === 'wings') ex.push('taxi:wings'); else if (t.length) { paint = t[0]; ex.push('taxi:' + (t[1] !== t[0] ? t[1] : '')); } else ex.push('taxi:'); }
      else if (k.id === 'suv' && R(13) < laden.car_roof) { ex.push('rack'); if (f.pillion[0] > .3) ex.push('load'); } else if (k.id === 'suv' && R(13) < laden.car_roof + fitted.spare_wheel) ex.push('spare'); }
    else if (k.id === 'minibus') { const [bodies, stripes, roof] = f.minibus; paint = bodies[Math.floor(R(12) * bodies.length)]; const s = stripes[Math.floor(R(13) * Math.min(2, stripes.length))]; if (s && s !== paint) ex.push('stripe:' + s); if (roof) ex.push('top:' + roof); if (f.pillion[0] > .35 && R(14) < laden.bus_roof) ex.push('rack', 'load'); }
    else if (g === 'light_commercial') { paint = weigh(van_paint, R(12)); if (P.bed && R(14) < laden.van) ex.push('load'); }
    if (P.bed && g === 'car' && f.pillion[0] > .3 && R(14) < laden.pickup) ex.push('load');
  } else if (P.form === 'truck') ex.push('cargo:' + v.cargo);
  else if (k.id === 'ordinary_bus' || k.id === 'coach') { if (R(13) < fitted.bus_stripe) ex.push('stripe:' + ['#eeeeec', '#c22a1e'][Math.floor(R(14) * 2)]); }
  paint ||= kit.cars.paint[Math.floor(R(12) * kit.cars.paint.length)];
  return { id: recipeOf(name, k, ex, plate), paint: dusty(paint, clamp(f.dirt * (R(17) * 1.4 - .1), 0, .65)), long: P.form === 'four' || P.form === 'two' ? long : 1, k };
}
/** wheels stay on the road: the ground is read under them and the vehicle is leant the way it lies. The lean travels inside the yaw, so that
 * instances stay 8 numbers: one whole number below 2^24 (exact in a float) of 512 headings, 481 pitches (.002, to .48) and 61 rolls (.012,
 * to .36), and 1000 more; PROP_VS of shaders/street.js takes it apart again */
const TURN = 6.283185307 / 512, heading = yaw => ((Math.round(yaw / TURN) % 512) + 512) % 512;
export const lean = (yaw, a, b) => { const q = (v, step, n) => clamp(Math.round(v / step), -n, n) + n; return 1000 + heading(yaw) + 512 * (q(a, .002, 240) + 481 * q(b, .012, 30)); };
function stance(c, up, at, yaw, k, sx, g) {
  const two = k.parts.form === 'two', x = k.size_m[1] * sx * .32, y = two ? 0 : k.size_m[0] * .42, turn = heading(yaw) * TURN /* the ground is read the way the vehicle will really point */, co = Math.cos(turn), si = Math.sin(turn), h = (u, v) => { const q = c.at(at[0] + co * u - si * v, at[1] + si * u + co * v); return (q[0] - g[0]) * up[0] + (q[1] - g[1]) * up[1] + (q[2] - g[2]) * up[2]; };
  let a, b = 0, z; if (two) { const f = h(x, 0), r = h(-x, 0); a = (f - r) / (2 * x); z = (f + r) / 2; } else { const fl = h(x, y), fr = h(x, -y), rl = h(-x, y), rr = h(-x, -y); a = (fl + fr - rl - rr) / (4 * x); b = (fl - fr + rl - rr) / (4 * y); z = (fl + fr + rl + rr) / 4; }
  return { p: [g[0] + up[0] * z, g[1] + up[1] * z, g[2] + up[2] * z, g[3]], yaw: lean(yaw, a, b) };
}
/** one car left on a car park: c: { F, tree, where, kit, put } of a piece */
export function parkOn(c, e, n, yaw, h) {
  const g = c.F.at(e, n), k = c.tree.pick('car', c.where, h); if (!k || g[3] < .5) return; const kit = c.kit || c.T.kits.at(c.F.lat, c.F.lon), v = dress(c.tree, c.where, facts(c.tree, c.where, kit), kit, k, h, { moving: false, town: true }), s = stance({ at: c.F.at }, c.F.up, [e, n], yaw, v.k, v.long, g); c.putAt(v.id, s.p, s.yaw, v.long, 1, 1, v.paint);
}
const SPAN = 14; // metres of a lane that one vehicle of four wheels has to itself
/** the moving vehicle of more than two wheels in slot i of lane l of direction d, or null. The same from every piece and from far away */
function inLane(tree, p, f, X, r, i, l, d, lanes) {
  const h = hash(r.id, i, d * 16 + l + 40), chance = X.per * (r.oneway ? 1 : .5) * SPAN / 1000 * (1 - X.two) / lanes; if (U(h, 1) >= Math.min(.85, chance)) return null; const k = choose(tree, p, X.w, h, 'two_wheeler'); return k && { h, k, s: i * SPAN + (U(h, 2) - .5) * 4 };
}
/** the same, as the kind that may go there: nothing long right behind another */
function mover(tree, p, f, X, r, i, l, d, lanes, town) {
  const v = inLane(tree, p, f, X, r, i, l, d, lanes); if (!v) return null; const k = fitted(tree, p, v.k, r, town); if (!k) return null;
  if (lanes > 1 && (k.parts.form === 'cart' || k.extends === 'three_wheeler') && l < lanes - 1) { v.k = tree.pick('car', p, v.h); return v; } // the slow ones keep to the kerb: a car has their place
  v.k = k.size_m[1] > 9 && inLane(tree, p, f, X, r, i - 1, l, d, lanes) ? tree.pick('car', p, v.h) : k; return v;
}
/** metres along the road for something that wants to be at s: there, or up to d further on or back, where a junction is in the way. null: no room */
const clear = (c, r, s, d, far) => { for (const t of [0, d, -d]) if (c.mouth(r, s + t) >= far) return s + t; return null; };
const lanesOf = (r, hw) => clamp(Math.floor((r.oneway ? 2 * hw : hw) / 2.7), 1, 3);
/** across the road: metres right of the middle of the road line for a vehicle heading dir (+1 along the road), t 0..1 from the middle outwards in its half */
const across = (r, hw, left, dir, t) => r.oneway ? (t * 2 - 1) * hw * (dir * left) : dir * left * t * hw;
/** a kind that does not go on such a road is swapped for one that does */
function fitted(tree, p, k, r, town) { if (!k) return k; if (k.id === 'coach' && r.rank < 3) return tree.kind('city_bus'); if (k.id === 'double_decker' && !town) return tree.kind('coach'); if (r.rank >= 5 && (k.extends === 'bicycle' || k.id === 'pedicab')) return null; if (town && k.id === 'tractor' && r.rank >= 3) return null; return k; }

export function road(c) {
  const { tree, where: p, r, k: kit, left, sd, coarse, props } = c; if (!tree || !p || r.rank < -1) return;
  const f = facts(tree, p, kit), hw = c.hw, path = r.dirt && r.rank < 0, lanes = lanesOf(r, hw), put = (v, at, yaw, sx = v.long) => { const g = c.at(at[0], at[1]); if (!c.ford(g)) return; const s = stance(c, c.F.up, at, yaw, v.k, sx, g); props.put(v.id, s.p, s.yaw, sx, 1, 1, v.paint); }, dirs = r.oneway ? [r.oneway > 0 ? 1 : -1] : [1, -1], M = { town: null, X: null }, taxiShare = town => town ? f.taxis : .01;
  const at = town => { if (M.town !== town) { M.town = town; M.X = mix(f, r.rank, town, r.dirt); } return M.X; };
  // ---- on the move: four and three wheels in their lanes
  if (!path && hw >= 1.6) c.walk(SPAN, (q0, s0, i) => { const town = !!c.townAt(q0), X = at(town); for (const d of dirs) for (let l = 0; l < lanes; l++) {
    if (tally.of) tally.add('driving', X.per * (r.oneway ? 1 : .5) * SPAN / 1000 * (1 - X.two) / lanes, 0); const v = mover(tree, p, f, X, r, i, l, d, lanes, town); if (!v) continue; const kind = v.k;
    const s = clear(c, r, v.s, 5, 4), q = s !== null && c.on(r, s); if (!q) continue; const wide = kind.size_m[0], room = r.oneway ? 2 * hw : hw, lane = room / lanes, t = (l + .5) / lanes + (U(v.h, 6) - .5) * Math.min(lane * .35, .15 + 1.1 * (1 - f.discipline)) / room, u = across(r, hw, left, d, t), pos = c.side(q, Math.sign(u) * Math.min(Math.abs(u), hw + .3 - wide / 2)); if (tally.of) tally.add('driving', 0, 1);
    if (!c.mine(r, pos, q)) continue; const A = dress(tree, p, f, kit, kind, v.h, { moving: true, town, taxi: U(v.h, 7) < taxiShare(town) }); put(A, pos, c.ang(q) + (d > 0 ? 0 : Math.PI) + (U(v.h, 8) - .5) * (.03 + .12 * (1 - f.discipline))); } });
  // ---- two-wheelers: a stream of their own, between the cars and at the edge, and in a knot before the junctions
  if (f.w.two_wheeler) {
    const bikes = (h, town) => fitted(tree, p, tree.pick('two_wheeler', p, h), r, town);
    c.walk(9, (q0, s0, i) => { const town = !!c.townAt(q0), X = at(town); for (const d of dirs) { const h = hash(sd, i, d + 61), chance = X.per * (r.oneway ? 1 : .5) * 9 / 1000 * X.two; if (tally.of) tally.add('riding', chance, 0); const n = chance > .9 ? Math.min(3, Math.floor(chance + U(h, 1))) : U(h, 1) < chance ? 1 : 0; for (let j = 0; j < n; j++) { const hj = j ? hash(h, j) : h, kind = bikes(hj, town); if (!kind) continue; const s = clear(c, r, s0 + (U(hj, 2) - .5) * 7, 6, 5), q = s !== null && c.on(r, s); if (!q) continue; const cyc = kind.extends === 'bicycle', t = cyc || path ? .8 + U(hj, 6) * .18 : .35 + U(hj, 6) * .6, u = across(r, path ? .8 : hw, left, d, t), pos = c.side(q, u); if (tally.of) tally.add('riding', 0, 1); if (c.mine(r, pos, q)) put(dress(tree, p, f, kit, kind, hj, { moving: true, town }), pos, c.ang(q) + (d > 0 ? 0 : Math.PI) + (U(hj, 8) - .5) * .1); } } });
    if (r.rank >= 1 && hw > 2.2) for (const j of r.J) { if (j.rank < 2) continue; for (const d of dirs) for (let row = 0; row < 3; row++) { const s = j.s - d * (j.half + 3 + row * 2.1), q = c.on(r, s); if (!q || !c.townAt(q) || c.mouth(r, s) < 1) continue; const X = at(true), across_ = r.oneway ? 2 * hw : hw, n = Math.floor(across_ / .85); for (let a = 0; a < n; a++) { const h = hash(sd, Math.round(s * 2), a * 4 + d + 90); if (U(h, 1) > f.filter * Math.min(.85, X.two * f.busy * .4) * (1 - row * .25)) continue; const kind = bikes(h, true); if (!kind) continue; const pos = c.side(q, across(r, hw, left, d, (a + .55) / (n + .1))); if (c.mine(r, pos, q)) put(dress(tree, p, f, kit, kind, h, { moving: true, town: true }), pos, c.ang(q) + (d > 0 ? 0 : Math.PI) + (U(h, 8) - .5) * .25); } } }
  }
  if (path || r.rank < 0 || c.deck || r.rank > 3) return;
  // ---- standing: cars along the kerb, two-wheelers in rows at the edge of the pavement
  const room = hw > 3.3 ? hw - 1.15 : hw + .25, standing = { car: f.w.car, light_commercial: f.w.light_commercial, lorry: (f.w.lorry || 0) * .25, three_wheeler: (f.w.three_wheeler || 0) * .5, slow: (f.w.slow || 0) * .4 };
  const parkedAt = (i, d) => { const h = hash(sd, i, d + 50); return r.cycle?.on === 1 || r.tram ? 0 : U(h, 1) < f.parked * (r.rank >= 2 ? .75 : 1) * (r.rank >= 3 ? .35 : 1) ? h : 0; };
  c.walk(6.4, (q, s, i) => { if (!c.townAt(q) || c.mouth(r, s) < 7) return; for (const d of [-1, 1]) {
    if (r.oneway && d !== left && U(hash(sd, d), 4) < .5) continue; // a one-way street is often kept free on one side
    const h = parkedAt(i, d);
    if (h) { let kind = choose(tree, p, standing, h); if (!kind || kind.parts.form === 'bus') continue; if (kind.size_m[1] > 6 && (hw < 3.6 || parkedAt(i - 1, d) || parkedAt(i + 1, d))) kind = tree.pick('car', p, h); const up = U(h, 2) < f.pavement && c.pw > kind.size_m[0] + .3, pos = c.side(q, d * (up ? hw + kind.size_m[0] / 2 + .15 : room + (U(h, 3) - .5) * .25)); if (!c.mine(r, pos, q) || c.grid.get(pos[0] + q.y * d, pos[1] - q.x * d) & 1) continue; const fwd = (d * left > 0) === (U(h, 4) < f.facing); put(dress(tree, p, f, kit, kind, h, { moving: false, town: true, taxi: U(h, 7) < f.taxis * .5 }), pos, c.ang(q) + (fwd ? 0 : Math.PI) + (U(h, 5) - .5) * (.04 + .2 * (1 - f.discipline))); }
  } });
  if (f.w.two_wheeler) c.walk(6.4, (q, s, i) => { if (!c.townAt(q) || c.mouth(r, s) < 7) return; const motor = f.moto_parked, cyc = f.bike_parked; for (const d of [-1, 1]) {
    const h = hash(sd, i, d + 150); for (const [per, group, gap, lean] of [[motor, 'motorbike', .75, 1.35], [cyc, 'bicycle', .55, 1.5]]) { /* so many per 100 m of street, both sides: a clump here, none there */ if (tally.of) tally.add('standing ' + group, per * .032, 0); const n = Math.min(Math.floor(3.2 / gap) + 2, Math.floor(per * .032 * U(hash(h, gap * 100), 2) * 2 + U(hash(h, gap * 100), 3))); if (!n || !tree.shares(group, p).length) continue; const off = group === 'bicycle' ? 3.3 : 0, out = hw + (c.pw > 1.4 ? .75 : .45), full = (v, side) => { const z = c.side(v, side * out); return c.grid.get(z[0] + v.y * side, z[1] - v.x * side); };
      for (let a = 0; a < n; a++) { let v = c.on(r, s + off + a * gap), side = d; if (v && full(v, side)) { side = -d; if (full(v, side)) { side = d; v = c.on(r, s + off + a * gap - 6.4); if (v && full(v, side)) v = c.on(r, s + off + a * gap + 6.4); } } /* a house in the way: over the street, or a bit along it */ if (!v || full(v, side)) continue; const pos = c.side(v, side * out); if (tally.of) tally.add('standing ' + group, 0, 1); if (!c.mine(r, pos, v)) continue; const ha = hash(h, a, gap * 100), kind = tree.pick(group, p, hash(h, a >> 3, 7)); put(dress(tree, p, f, kit, kind, ha, { moving: false, town: true }), pos, c.ang(v) + lean * side + (U(ha, 5) - .5) * .25); } } } });
  // ---- waiting at a stand: a row of rickshaws or taxis beside a junction
  if (r.rank >= 1) for (const j of r.J) { if (j.rank < 2 || j.rank < r.rank) continue; const h = hash(sd, j.s | 0, 77), three = (f.w.three_wheeler || 0) + (f.w.slow || 0); if (U(h, 1) > (three > 2 ? .16 : .05)) continue; const d = h & 64 ? 1 : -1, rick = three > 2, n = 3 + Math.floor(U(h, 2) * 5); for (let a = 0; a < n; a++) { const s = j.s + d * (j.half + 8 + a * (rick ? 3.4 : 5.4)), q = c.on(r, s); if (!q || !c.townAt(q)) continue; const side = d * left > 0 ? 1 : -1, ha = hash(h, a), kind = rick ? choose(tree, p, { three_wheeler: f.w.three_wheeler || 0, slow: (f.w.slow || 0) * .7 }, h + (a > 4)) : tree.pick('car', p, ha); if (!kind || kind.parts.form === 'cart') continue; const pos = c.side(q, side * (hw > 3.3 ? hw - .85 : hw + .5)); if (c.mine(r, pos, q) && !(c.grid.get(pos[0], pos[1]) & 1)) put(dress(tree, p, f, kit, kind, ha, { moving: false, town: true, taxi: !rick }), pos, c.ang(q) + (side * left > 0 ? 0 : Math.PI)); } }
}

/** from further off: what moves on the main roads, a box each, in the very places where the near ones stand */
export function far(c) {
  if (c.l < 13 || !(c.people > 0) || !c.tree || !c.land) return; const { F, thin, tree, where: p, kit } = c, roads = c.mainRoads(); if (!roads.length) return;
  const f = facts(tree, p, kit), left = kit.left ? -1 : 1, start = from(reach.drive), heavy = from(reach.truck), tone = [.03, .035, .04], P = {};
  for (const r of roads) { const P_ = r.P; if (P_.length < 2) continue; if (r.twin) r.oneway = r.twin * left; const hw = r.hw, lanes = lanesOf(r, hw), dirs = r.oneway ? [r.oneway > 0 ? 1 : -1] : [1, -1]; let j = 1;
    for (let i = Math.ceil(P_[0][2] / SPAN); i * SPAN <= P_[P_.length - 1][2]; i++) { const s = i * SPAN; while (j < P_.length - 1 && P_[j][2] < s) j++; const a = P_[j - 1], b = P_[j], t = (s - a[2]) / (b[2] - a[2] || 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, e = a[0] + (b[0] - a[0]) * t, n = a[1] + (b[1] - a[1]) * t; if (!F.own(e, n)) continue;
      const town = c.grid.URBF[c.of(e, n)] > .2, X = P[r.rank + (town ? 8 : 0)] ||= mix(f, r.rank, town, false);
      for (const d of dirs) for (let l_ = 0; l_ < lanes; l_++) { const v = mover(tree, p, f, X, r, i, l_, d, lanes, town), k = v?.k; if (!k || k.parts.form === 'three' || k.parts.form === 'cart') continue; const ds = v.s - s, u = across(r, hw, left, d, (l_ + .5) / lanes), at = F.at(e + x * ds + y * u, n + y * ds - x * u); if (at[3] < .5) continue;
        const [w, len, hi] = k.size_m, big = len > 6.5, A = dress(tree, p, f, kit, k, v.h, { moving: true, town, taxi: U(v.h, 7) < (town ? f.taxis : .01) }), col = [(A.paint >> 16) / 255, (A.paint >> 8 & 255) / 255, (A.paint & 255) / 255].map(q => q * q);
        thin.put(SHAPE.box, at, Math.atan2(y, x) + (d > 0 ? 0 : Math.PI), len, w, hi * .92, col.map((q, z) => q * .55 + tone[z]), col, { from: big ? heavy : start, rank: big ? .55 : .8 + U(v.h, 9) * .2, look: 1, lift: .15, seed: v.h & 127 }); } } }
}

/** viewer samples: recipes made from the facts by hand, one of each builder and most styles */
export const samples = ['car|four|4,1.75,1.48,0.6,2.52,0.8,0.27,60,0.86,33,0.62,0.72,0,0.3,0,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|4.6,1.8,1.45,0.64,2.68,0.87,0.29,62,0.68,58,0.63,0.7,0.98,0.3,0,0,0,0|taxi:#f2c318|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|4.5,1.86,1.68,0.72,2.68,0.9,0.28,57,0.9,28,0.64,0.9,0,0.4,0,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|4.7,1.82,1.48,0.65,2.75,0.9,0.28,61,0.9,32,0.63,0.72,0,0.3,0,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|4.4,1.72,1.72,0.62,2.7,0.8,0.2,52,0.93,18,0.6,0.85,0,0.34,0,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|5.3,1.86,1.8,0.77,3.1,0.9,0.27,55,0.6,10,0.65,1.02,0,0.45,0.64,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|3.4,1.475,1.75,0.53,2.5,0.46,0.15,42,0.97,8,0.55,0.8,0,0.3,0,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|4.2,1.63,1.42,0.56,2.45,0.75,0.31,48,0.68,40,0.62,0.76,0.9,0.3,0,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|5.2,1.95,1.6,0.72,2.95,0.95,0.34,45,0.66,48,0.64,0.95,1.02,0.3,0,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|5.3,1.98,2.3,0.68,3.3,0.95,0.17,45,0.99,4,0.52,1,0,0.36,0,1,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|4.1,1.6,1.9,0.55,2.35,0.6,0.11,35,0.98,6,0.55,0.95,0,0.32,0,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'car|four|3.8,1.5,1.85,0.55,2.1,0.55,0.05,15,0.34,4,0.58,0.95,0,0.36,0.38,0,0,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'drive|four|5.1,1.85,2.2,0.66,2.9,0.95,0.14,40,0.98,8,0.55,0.98,0,0.34,0,0,0,0|stripe:#1f5fb0;top:#f2f2ee;rack;load|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'drive|three|2.63,1.3,1.7,auto|hood:#e2b52b;n2;l1', 'drive|three|2.8,1,1.8,erick|hood:#24488a;n3;l0', 'drive|three|2.9,1.35,1.75,tuktuk|hood:#1d1d1f;n2;l0', 'drive|three|2,1.6,1.6,sidecar|hood:#24488a;n3;l0|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'drive|three|3.9,1.35,1.9,remork|hood:#e2b52b;n3;l1', 'drive|three|2.75,1.25,1.85,bench|hood:#c22a1e;n3;l1', 'drive|three|3.2,1.25,1.25,cargo|n1;load;l0|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'slow|three|2.5,1.05,1.8,rickshaw|hood:#c22a6a;n3;l1', 'slow|three|2.4,1.1,1.5,pedicab|hood:#2f8f5a;n2;l1', 'ride|two|2.02,0.75,1.06,commuter,0.62,1.27,0.79,0.085|n2;l0;h', 'ride|two|1.92,0.7,1.05,underbone,0.57,1.23,0.77,0.075|n1;l1;h;box', 'ride|two|1.82,0.72,1.1,scooter,0.43,1.27,0.76,0.095|n1;l2;h', 'ride|two|1.65,0.68,1.05,electric,0.4,1.2,0.74,0.09|n1;l3', 'ride|two|2.2,0.85,1.15,heavy,0.66,1.5,0.8,0.15|n1;l4;h', 'ride|two|1.78,0.6,1.08,bicycle,0.7,1.07,0.94,0.04|n1;l1', 'ride|two|1.72,0.45,1,sport,0.68,1,0.95,0.028|n1;l2;h', 'ride|two|2.45,0.7,1.05,cargo,0.6,1.7,0.92,0.045|n1;l3', 'moto|two|2.02,0.75,1.06,commuter,0.62,1.27,0.79,0.085|', 'moto|two|1.82,0.72,1.1,scooter,0.43,1.27,0.76,0.095|', 'moto|two|1.78,0.6,1.08,bicycle,0.7,1.07,0.94,0.04|', 'ride|two|2.02,0.75,1.06,commuter,0.62,1.27,0.79,0.085|n3;l5', 'slow|cart|2.4,1,1.45,hand|n1;load;l0|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'slow|cart|4.9,1.7,1.7,ox|n1;load;l0|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'truck|truck|8,2.4,3.5,box|cargo:#e6e6e2|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'truck|truck|7.8,2.4,3,open|cargo:#24488a|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'truck|truck|8.2,2.45,3.1,tanker|cargo:#8f9599|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'truck|truck|16.4,2.5,4,semi|cargo:#a0402a|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'truck|truck|20.5,2.55,4.1,nose|cargo:#e6e6e2|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'truck|truck|8.4,2.44,3.6,india|cargo:#7a4a24|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'truck|truck|8.8,2.5,4.2,pak|cargo:#d8a31f|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'bus|bus|12,2.5,3.1,city||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'bus|bus|10.5,2.45,3.2,ordinary|stripe:#eeeeec|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'bus|bus|12.2,2.5,3.6,coach|stripe:#c22a1e|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'bus|bus|10.9,2.5,4.35,double||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'bus|bus|11,2.44,3.1,school||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'bus|bus|10.8,2.44,3.4,chicken||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'bus|bus|6.4,1.95,2.35,jeepney||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'drive|four|5.4,1.85,2.2,0.77,3.1,0.9,0.27,55,0.52,10,0.52,1.02,0,0.45,0.54,0,1,0||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'bus|bus|6,2,2.6,rapide||eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'slow|cart|3.6,1.3,1.5,donkey|n1;load;l1|eu|#f4f4f0|#f4f4f0|none,none,none,none,#1c1c1e,AA 000 AA', 'slow|cart|7.6,2,2.3,tractor|n1;load;l0'];
export function check(raw, need) { if (raw.vehicle) for (const id in raw) { const n = raw[id]; if (n.group) continue; const form = n.parts?.form; need(FORMS[form], `objects/vehicles: ${id}: parts.form must be one of ${Object.keys(FORMS)}`); } }
