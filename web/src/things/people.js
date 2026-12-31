// People on foot. Who walks where, how many and in what: data/objects/people.yaml. Here: one two-legged body that makes every outline and pose from its parts, the few
// things worn or carried (their own small meshes, in their own colour, at the very place of their owner), and the rules that set people along streets. See things.js.
// A body is the recipe `folk|form|pose|tone` (folkh: where the day has a hot hour at noon), what is worn or carried `wear|what|low`. The instance colour is the upper
// garment; trousers, skin and hair are chosen in the shader from the place's mean (shaders/street.js, materials CLOTH, SKIN, HAIR), so they cost no recipe.
// x forward, y left, feet on z = 0. Every body is 1.7 m: the height of a person is the scale of the instance, so one hat fits all.
import { hash, part as U, clamp, tally } from '../math.js'; import { pack } from '../house.js'; import { Flesh } from './flesh.js';
const PLAIN = 0, TINT = 1, SKIN = 15, CLOTH = 16, HAIR = 17, W3 = '#ffffff', SHOE = '#1c1a19', DARK = '#232530';
/** sides a round thing of this mesh is given when it is asked to be simpler: 2 all of it, 1 less, 0 the least */
const detail = m => { if (m.parts) return 2; const p = new m.constructor(); p.rod([0, 0, 0], [0, 0, 1], .1, .1, 16, W3, PLAIN, false); return p.T.length >= 24 ? 2 : p.T.length >= 10 ? 1 : 0; };
/** a tube through rings [z, x, half depth, half width, y], n corners; closed at both ends when cap */
function tube(m, R, n, col, mat = PLAIN, cap = false) {
  if (m.parts) { for (let k = 0; k + 1 < R.length; k++) { const [z, x, a, b, y = 0] = R[k], [Z, X, A, B, Y = 0] = R[k + 1]; m.ring(2, z, [x, y], [a, b], Z, [X, Y], [A, B], col, mat); } return; }
  const P = R.map(([z, x, rx, ry, y = 0]) => Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * Math.PI * 2; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry, z]; }));
  for (let k = 0; k + 1 < P.length; k++) { const up = R[k + 1][0] > R[k][0]; for (let i = 0; i < n; i++) { const a = P[k][i], b = P[k][(i + 1) % n], c = P[k + 1][(i + 1) % n], d = P[k + 1][i]; up ? m.quad(a, b, c, d, col, mat) : m.quad(d, c, b, a, col, mat); } }
  if (cap) { const up = R[R.length - 1][0] > R[0][0]; for (const [k, top] of [[0, !up], [P.length - 1, up]]) for (let i = 1; i + 1 < n; i++) top ? m.tri(P[k][0], P[k][i], P[k][i + 1], col, mat) : m.tri(P[k][0], P[k][i + 1], P[k][i], col, mat); }
}

// ---------------------------------------------------------------- the body
const FORMS = ['shirt', 'jacket', 'shorts', 'kameez', 'robe', 'lungi', 'jeans', 'dress', 'wkameez', 'sari', 'abaya', 'wrap', 'child', 'old'];
export const WOMEN = new Set(['jeans', 'dress', 'wkameez', 'sari', 'abaya', 'wrap']);
/** how far the legs reach, the hips drop and the arms swing: by pose */
const POSE = { stand: { f: [.02, -.02], a: [.02, -.02] }, walk: { f: [.3, -.3], a: [-.16, .2] }, walk2: { f: [-.3, .3], a: [.2, -.16] }, sit: { sit: 1, f: [.42, .4], a: [.24, .24] } };
function body(MADE, form, pose, tone = '2_1') {
  const m0 = new MADE.Mesh(), m = MADE.fine ? new Flesh(m0, { soft: .028, fine: 46 }) : m0, near = !!m.parts, d = detail(m), n = d === 2 ? 7 : d === 1 ? 5 : 3, ln = d === 2 ? 5 : 3, [mean, spread] = tone.split('_').map(Number);
  const skin = [Math.round(mean / 6 * 255), Math.round(spread / 2 * 255), 0], P = POSE[pose] || POSE.stand, W = WOMEN.has(form), child = form === 'child', old = form === 'old', sit = !!P.sit;
  const top = W3, hipZ = sit ? .46 : .9, drop = hipZ - .9, hx = sit ? -.1 : 0, lean = old ? .12 : 0, shZ = 1.42 + drop, sw = W ? .17 : .2, hw = W ? .165 : .15;
  const rod = (a, b, r0, r1, col, mat = PLAIN, k = ln) => m.rod(a, b, r0, r1, k, col, mat, false);
  // legs: what covers the thigh and the shank
  const skirt = form === 'robe' || form === 'abaya' || form === 'sari' || form === 'wrap' || form === 'lungi', bare = form === 'dress' || form === 'shorts';
  const leg = form === 'jacket' ? [DARK, PLAIN] : form === 'kameez' || form === 'old' ? [top, TINT] : bare ? [skin, SKIN] : skirt ? [skin, SKIN] : [W3, CLOTH], thigh = form === 'shorts' ? [W3, CLOTH] : form === 'dress' ? [skin, SKIN] : leg;
  for (const i of [0, 1]) {
    const s = i ? -1 : 1, y = s * (child ? .07 : .09), fx = P.f[i] * (skirt && !sit ? .55 : 1), foot = [hx + fx, y, .08], knee = sit ? [hx + .4, y * 1.3, .48] : [hx + fx * .5 + .04, y, .49 + (fx < 0 ? .02 : 0)];
    if (!skirt || sit) { rod([hx, y, hipZ], knee, form === 'kameez' ? .1 : .082, .056, thigh[0], thigh[1]); }
    rod(knee, foot, form === 'kameez' ? .068 : .055, .038, leg[0], leg[1]);
    if (near) { const e = foot[0] + (W ? .105 : .13); m.rod([foot[0] - .025, y, .042], [e - .03, y * 1.12, .034], .046, .044, 6, SHOE); m.rod([e - .03, y * 1.12, .03], [e, y * 1.14, .024], .043, .034, 6, SHOE); if (!skirt || sit) { m.rod([knee[0] - .012, knee[1], knee[2] - .07], [knee[0] - .03 + (foot[0] - knee[0]) * .4, y, knee[2] - .2], leg[1] === SKIN ? .046 : .054, .038, 6, ...leg); m.rod([hx - .045, y * .95, hipZ + .02], [hx - .03, y, hipZ - .09], .088, .07, 6, ...thigh); } }
    else if (d) m.box(foot[0] - .06, foot[0] + (W ? .14 : .17), y - .05, y + .05, .0, .075, SHOE, PLAIN, true);
  }
  // trunk
  const cx = hx + lean, waistW = W ? .13 : .14, trunk = form === 'sari' ? [skin, SKIN] : form === 'wrap' ? [W3, CLOTH] : [top, TINT], chest = form === 'sari' ? [W3, CLOTH] : trunk;
  const hem = form === 'jacket' ? .8 : form === 'robe' || form === 'abaya' ? 1.0 : .9;
  tube(m, [[hem + drop, hx, .1, hw], [1.07 + drop, cx * .4 + hx * .6, .095, waistW]], n, trunk[0], trunk[1]);
  tube(m, [[1.07 + drop, cx * .4 + hx * .6, .095, waistW], [1.27 + drop, cx * .8 + hx * .2, W ? .125 : .12, sw * .92], [shZ, cx, .09, sw], [shZ + .06, cx + lean * .2, .05, .065]], n, chest[0], chest[1], true);
  // what hangs from the waist or the shoulders
  const skirtTo = (z0, x0, rx0, ry0, z1, rx1, ry1, col, mat) => { if (sit) { tube(m, [[hipZ + .1, hx, rx0, ry0], [hipZ - .09, hx + .04, rx0 * 1.1, ry0 * 1.1]], n, col, mat); tube(m, [[hipZ + .09, hx + .2, .24, ry0 * 1.1], [.5, hx + .4, .07, ry1 * .9]], n, col, mat, true); tube(m, [[.5, hx + .4, .07, ry1 * .85], [Math.max(.14, z1), hx + .42, .08, ry1 * .8]], n, col, mat); } else tube(m, [[z0, x0, rx0, ry0], [(z0 + z1) / 2, x0 * .5, (rx0 + rx1) * .52, (ry0 + ry1) * .5], [z1, 0, rx1, ry1]], n, col, mat); };
  if (form === 'kameez' || form === 'wkameez') skirtTo(1.02, hx, .105, waistW + .012, .52, .14, .21, top, TINT);
  if (form === 'dress') skirtTo(1.05, hx, .1, waistW + .01, .52, .17, .23, top, TINT);
  if (form === 'robe') skirtTo(1.02, hx, .11, .17, .12, .17, .26, top, TINT);
  if (form === 'abaya') skirtTo(1.05, hx, .11, .165, .06, .19, .27, top, TINT);
  if (form === 'sari') { skirtTo(1.04, hx, .105, waistW + .018, .06, .17, .25, top, TINT); // the free end crosses the chest to the left shoulder and hangs down the back
    const q = (z, y, x) => [x, y, z + drop]; if (d) { m.quad(q(.98, -.15, hx + .11), q(1.1, -.16, hx + .115), q(1.45, .14, cx + .105), q(1.4, .18, cx + .09), top, TINT); m.quad(q(.98, -.15, hx + .112), q(1.02, -.155, hx + .115), q(1.43, .157, cx + .108), q(1.4, .18, cx + .1), '#e8c468'); m.quad(q(1.45, .06, cx - .1), q(1.45, .2, cx - .09), q(.72, .22, hx - .16), q(.72, .02, hx - .17), top, TINT); } }
  if (form === 'wrap') skirtTo(1.04, hx, .105, waistW + .02, .1, .15, .2, top, TINT);
  if (form === 'lungi') skirtTo(.99, hx, .105, waistW + .015, .12, .14, .18, W3, CLOTH);
  if (form === 'wkameez' && d) for (const s of [1, -1]) m.quad([cx + .132, s * .05, 1.25 + drop], [cx + .12, s * .13, 1.27 + drop], [cx + .05, s * .15, shZ + .03], [cx + .08, s * .08, shZ + .04], W3, CLOTH); // the scarf over both shoulders
  // arms: sleeves long or short, hands
  const long = form === 'jacket' || form === 'kameez' || form === 'robe' || form === 'abaya' || form === 'wkameez' || old, sleeve = form === 'sari' || form === 'wrap' ? [W3, CLOTH] : [top, TINT];
  for (const i of [0, 1]) {
    const s = i ? -1 : 1, sh = [cx, s * (sw + .015), shZ - .04], hand = sit ? [hx + P.a[i], s * .12, hipZ + .13] : [cx * .6 + hx * .4 + P.a[i] + lean, s * (sw + .06), .82 + drop + Math.abs(P.a[i]) * .25], el = [(sh[0] + hand[0]) / 2 - .035, s * (sw + .065), (sh[2] + hand[2]) / 2];
    rod(sh, el, form === 'robe' || form === 'abaya' ? .072 : .055, form === 'robe' || form === 'abaya' ? .062 : .042, sleeve[0], sleeve[1]); if (long) rod(el, hand, form === 'robe' ? .06 : .042, .034, sleeve[0], sleeve[1]); else rod(el, hand, .038, .028, skin, SKIN);
    if (near) { const [x, y, z] = hand; m.into(15); rod([x, y, z + .02], [x, y, z - .01], .027, .024, skin, SKIN); rod([x, y, z - .01], [x + .012, y - s * .004, z - .065], .024, .027, skin, SKIN); rod([x + .014, y - s * .004, z - .07], [x + .022, y - s * .012, z - .145], .021, .012, skin, SKIN); rod([x + .025, y - s * .008, z - .03], [x + .055, y - s * .016, z - .085], .013, .010, skin, SKIN); /* a hand and its thumb */ m.into(); rod([sh[0], sh[1] - s * .035, sh[2] + .012], sh, .055, .058, ...sleeve); }
    else if (d > 1) rod(hand, [hand[0] + .01, hand[1], hand[2] - .1], .03, .016, skin, SKIN, 3);
  }
  // head and hair
  const k = child ? 1.3 : 1, hz = shZ + (child ? -.02 : .06), hd = cx + lean * .5, r = z => hz + z * k;
  if (near) m.into(27);
  if (d > 1) rod([cx, 0, shZ + .02], [hd, 0, hz + .06], .05, .045, skin, SKIN);
  tube(m, [[r(.02), hd + .012, .05, .042], [r(.085), hd, .082, .068], [r(.16), hd - .004, .09, .074], [r(.215), hd - .008, .048, .042]], d ? n : 3, skin, SKIN, true);
  if (near) { const S = (a, b, r0, r1) => rod(a, b, r0 * k, r1 * k, skin, SKIN); S([hd + .058, 0, r(.045)], [hd + .02, 0, r(.05)], .026, .044); /* chin and jaw */ S([hd + .082, 0, r(.128)], [hd + .102, 0, r(.092)], .009, .014); /* nose */ S([hd + .070, 0, r(.068)], [hd + .074, 0, r(.064)], .020, .018); /* mouth */ S([hd + .062, 0, r(.146)], [hd + .066, 0, r(.142)], .036, .034); /* brow */ for (const s of [1, -1]) { S([hd + .052, s * .034, r(.098)], [hd + .05, s * .036, r(.09)], .026, .024); S([hd - .004, s * .074, r(.125)], [hd - .008, s * .077, r(.088)], .014, .010); /* cheeks, ears */ }
    if (!W && !skirt) m0.box(cx + .096, cx + .104, -.004, .004, 1.12 + drop, 1.40 + drop, '#3a3a3e', PLAIN, true); if (leg[1] === CLOTH || leg[1] === PLAIN) m0.rod([hx, 0, .985 + drop], [hx, 0, 1.012 + drop], waistW * .86, waistW * .86, 14, '#2a211b', PLAIN, false); }
  const hair = old ? '#b7b2aa' : skin, hm = old ? PLAIN : HAIR; // hair: a cap from the brow over to the nape
  if (d) tube(m, [[r(.07), hd - .035, .065, .074], [r(.16), hd - .018, .093, .082], [r(.232), hd - .012, .05, .05]], n, hair, hm, true); else tube(m, [[r(.16), hd - .02, .095, .08], [r(.235), hd - .01, .04, .04]], 3, hair, hm, true);
  if (W && form !== 'abaya') tube(m, [[r(-.09), hd - .085, .03, .07], [r(.12), hd - .06, .05, .082]], d ? 5 : 3, hair, hm, true);
  if (near) for (const s of [1, -1]) { const e = [hd + .083 * k, s * .031 * k, r(.118)]; m0.rod([e[0] - .006, e[1], e[2]], [e[0] + .003, e[1], e[2]], .0125 * k, .010 * k, 7, '#e6e1da'); m0.rod([e[0] + .002, e[1], e[2]], [e[0] + .0052, e[1], e[2]], .0062 * k, .0058 * k, 6, '#1d130d'); m0.box(e[0] - .004, e[0] + .006, e[1] - .017 * k, e[1] + .017 * k, r(.139), r(.1445), old ? '#9a958c' : '#1d1410', PLAIN, true); }
  else if (d > 1) for (const s of [1, -1]) m.box(hd + .083, hd + .088, s * .03 - .012, s * .03 + .012, r(.115), r(.127), '#2a1d16', PLAIN, true);
  if (near) { m.close(); m0.box(hd + .0885 * k, hd + .0935 * k, -.021 * k, .021 * k, r(.062), r(.0675), '#7a3a30', PLAIN, true); } return m0.done(near ? 62 : 50);
}

// ---------------------------------------------------------------- what is worn on the head and carried: built for a body of 1.7 m standing, `low` for one that sits
function wear(MADE, what, low) {
  const m = new MADE.Mesh(), d = detail(m), n = d === 2 ? 8 : d === 1 ? 6 : 3, T = W3, z = low ? -.44 : 0, x = low ? -.1 : 0, at = (h, q = 0) => [x + q, 0, h + z];
  const ring = (R, col = T, mat = TINT, cap = false) => tube(m, R.map(([h, q, rx, ry, y]) => [h + z, x + q, rx, ry, y]), n, col, mat, cap);
  if (what === 'scarf') { ring([[1.6, -.022, .098, .09], [1.69, -.012, .102, .09], [1.735, -.01, .055, .052]], T, TINT, true); ring([[1.36, .01, .1, .17], [1.5, -.015, .09, .1], [1.6, -.022, .098, .09]]); }
  if (what === 'cloth') { ring([[1.64, -.01, .104, .095], [1.73, -.01, .085, .08], [1.745, -.01, .04, .04]], T, TINT, true); ring([[1.42, -.05, .09, .2], [1.64, -.02, .1, .1]]); ring([[1.685, -.008, .112, .104], [1.715, -.008, .104, .097]], '#141416', PLAIN); }
  if (what === 'cap') { ring([[1.655, -.008, .098, .088], [1.715, -.01, .085, .078], [1.74, -.01, .03, .03]], T, TINT, true); if (d) m.box(x + .08, x + .17, -.055, .055, 1.655 + z, 1.668 + z, T, TINT); }
  if (what === 'turban') ring([[1.645, -.008, .1, .092], [1.7, -.02, .14, .13], [1.76, -.02, .105, .1], [1.785, -.015, .03, .03]], T, TINT, true);
  if (what === 'cone') { m.rod(at(1.655), at(1.85), .24, .008, n + (d ? 4 : 0), T, TINT, false); m.rod(at(1.655), at(1.66), .24, .235, n + (d ? 4 : 0), T, TINT); }
  if (what === 'brim') { m.rod(at(1.665), at(1.677), .2, .2, n + 2, T, TINT); ring([[1.67, -.008, .095, .088], [1.75, -.008, .08, .074]], T, TINT, true); }
  if (what === 'load') { m.rod(at(1.72), at(1.755), .09, .09, n, '#8a6a4a'); ring([[1.755, 0, .17, .17], [1.92, 0, .27, .27]], T, TINT); ring([[1.9, 0, .26, .26], [2.03, 0, .12, .12]], '#c9b48a', PLAIN, true); if (d) m.rod([x + .02, .12, 1.45 + z], [x, .24, 1.76 + z], .034, .03, 3, '#8a5a40', PLAIN, false); }
  if (what === 'umbrella') { m.rod(at(1.05, .17), at(2.1, .05), .009, .009, 3, '#55585b', PLAIN, false); m.rod(at(1.95, .05), at(2.14, .05), .52, .02, n, T, TINT, false); m.rod(at(1.95, .05), at(2.13, .05), .515, .02, n, T, TINT, false); }
  if (what === 'backpack') { m.box(x - .28, x - .11, -.14, .14, 1.02 + z, 1.44 + z, T, TINT); if (d > 1) for (const s of [1, -1]) m.rod([x - .1, s * .1, 1.43 + z], [x + .1, s * .12, 1.18 + z], .014, .014, 3, '#1c1a19', PLAIN, false); }
  if (what === 'bag') { m.box(-.14, .14, .23, .33, .5, .8, T, TINT); if (d) m.rod([0, .27, .8], [0, .255, .88], .008, .008, 3, T, TINT, false); }
  if (what === 'stick') { m.rod([.14, -.3, .84], [.34, -.34, 0], .014, .012, 3, T, TINT, false); m.box(.1, .17, -.32, -.28, .83, .86, T, TINT); }
  return m.done(50);
}
const folk = (MADE, face, form, pose, tone) => body(MADE, FORMS.includes(form) ? form : 'shirt', pose, tone), thing = (MADE, face, what, low) => wear(MADE, what, low);
/** shapes that no kind names itself, and the kind they belong to */
export const kinds = { folk: 'person', folkh: 'person', wear: 'person', wearh: 'person' };
export const shapes = { folk, folkh: folk, wear: thing, wearh: thing };
/** metres (times the reach of the quality) to which they are drawn: a person 230 m away is eight pixels high */
export const reach = { folk: 230, folkh: 230, wear: 150, wearh: 150 };
// the part of the peak that is out at each hour of the sun (life.yaml street_people): a mild day, and a day with a hot noon
const TEMPERATE = [.03, .02, .01, .01, .02, .06, .18, .42, .62, .55, .62, .78, .95, .9, .78, .8, .92, 1, .85, .6, .42, .3, .18, .08], HOT = [.04, .02, .02, .03, .1, .3, .55, .75, .85, .85, .75, .6, .48, .4, .4, .5, .72, .95, 1, .95, .75, .5, .25, .1];
export const hours = { folk: TEMPERATE, wear: TEMPERATE, folkh: HOT, wearh: HOT };

// ---------------------------------------------------------------- where they are
/** people per 100 m of street (both sides) at the busiest hour, by the busy level of the country 0..3 (life.yaml street_people) */
export const PER = { main: [3, 10, 27, 65], home: [.3, 2, 7, 14], rural: [.005, .06, .55, 1] };
const FACTS = new WeakMap(), SPEC = ['jacket', 'shirt'];
export function facts(tree, p) {
  let by = FACTS.get(tree); if (!by) FACTS.set(tree, by = new Map()); const key = p.keys.join(); let f = by.get(key); if (f) return f; const V = tree.kind('person').parts, at = k => tree.value(V[k], p); f = {}; for (const k in V) f[k] = at(k);
  f.tone = `${Math.round(f.skin[0] - 1) === f.skin[0] - 1 ? f.skin[0] - 1 : Math.round((f.skin[0] - 1) * 2) / 2}_${Math.round(f.skin[1] * 2) / 2}`; const men = tree.value(tree.raw.man.share, p), women = tree.value(tree.raw.woman.share, p); f.men = men / (men + women);
  // an outline that hardly anyone wears here is drawn as the usual one of the sex, in its own colour: fewer meshes
  f.fold = {}; for (const sex of ['man', 'woman']) { let last = 0; const S = tree.shares(sex, p).map(([id, up]) => { const s = up - last; last = up; return [tree.kind(id).parts.form, s]; }), main = S.reduce((a, b) => b[1] > a[1] ? b : a)[0]; f[sex] = main; const has = new Set(S.filter(a => a[1] >= .04).map(a => a[0])); for (const [form, s] of S) if (s < .04) f.fold[form] = has.has(ALIKE[form]) ? ALIKE[form] : main; }
  f.hot = /^(A|B|Cwa|Csa)/.test(p.climate); f.name = f.hot ? 'folkh' : 'folk'; f.wear = f.hot ? 'wearh' : 'wear'; by.set(key, f); return f;
}
const STRIDES = new Set(['shirt', 'kameez', 'jeans', 'sari', 'wkameez']);
/** the outline that stands in for one that hardly anyone wears */
const ALIKE = { jacket: 'shirt', shorts: 'shirt', dress: 'jeans', wrap: 'dress', abaya: 'wkameez' };
const SCARF = ['#1b1b1d', '#e8e2d6', '#8a5a66', '#4a6480', '#b08a5a', '#2f5a4a'], CLOTHS = ['#f7f7f5', '#f7f7f5', '#c43a34'], CAPS = ['#1d1f23', '#e8e4da', '#25406e', '#7a2a2a', '#4e6a45'], TURBAN = ['#e8e4da', '#c22a6a', '#d9791f', '#1f4f8a', '#f0d030', '#1d1f23'], LOADS = ['#9a9ca0', '#2f6fb0', '#e6b820', '#b3202c', '#d8d2c0'], UMBRELLA = ['#17181a', '#17181a', '#22345a', '#8a2430', '#d8d4cc', '#3f7a6a'], PACKS = ['#1c1c1d', '#2c3441', '#7a2a2a', '#3f5a3f', '#25406e'], BAGS = ['#f2f2f0', '#c9372c', '#2f6fb0', '#e6c23a', '#1c1c1d', '#1c1c1d'];
const one = (L, h) => pack(L[h % L.length]);
/** one person: [recipe, colour, scale across, scale up, [[recipe, colour], ...]] from a number of their own */
export function person(tree, p, f, h, pose, child = false) {
  const R = k => U(h, k), has = tree.raw.person.parts; let kind, sex = R(1) < f.men ? 'man' : 'woman';
  kind = child || R(2) < f.children * .6 ? tree.kind(R(3) < has.pupils ? 'school_child' : 'child') : R(2) > 1 - f.old ? tree.kind('elder') : tree.pick(sex, p, hash(h, 5));
  let form = kind.parts.form; const W = WOMEN.has(form), young = form === 'child'; form = f.fold[form] || form; const colour = tree.differ(kind, p, hash(h, 9)).cloth, bell = (R(6) + R(7) + R(8) - 1.5) * 2;
  const H = young ? kind.size_m[2] * (.82 + R(6) * .36) : f.height[sex === 'man' ? 0 : 1] * (form === 'old' ? .95 : 1) + bell * (sex === 'man' ? .066 : .061), up = H / 1.7, across = up * (.93 + R(10) * .16) * (young ? 1.04 : 1), worn = [], put = (what, L, low = pose === 'sit') => worn.push([`${f.wear}|${what}${low ? '|low' : ''}`, one(L, hash(h, 31))]);
  if (pose === 'walk2' && !STRIDES.has(form)) pose = 'walk'; else if (pose === 'sit' && !young && form !== f.man && form !== f.woman) pose = 'stand'; // the second stride and the sitting pose for the usual outlines alone
  const walk = pose.startsWith('walk'), sit = pose === 'sit';
  if (W && R(11) < f.covered) put('scarf', SCARF);
  else if (!young && walk && R(12) < f.cone) put('cone', ['#d9c48f', '#c9b078']);
  else if (!W && !young) { if (form === 'robe' && R(13) < f.cloth) put('cloth', CLOTHS); else if (R(14) < f.turban) put('turban', TURBAN); else if (R(15) < f.brim) put('brim', ['#d9c48f', '#2a211c', '#6a5038']); else if (R(16) < f.hat) put('cap', CAPS); }
  if (form === 'old' && !sit && R(17) < has.stick) put('stick', ['#6a4a30'], false);
  if (walk && !young && R(18) < f.loads * (W ? 1.6 : .5) && !worn.length) put('load', LOADS, false);
  else if (walk && R(19) < f.sunshade * (W ? 1 : .2) && !worn.some(w => w[0].includes('cone'))) put('umbrella', UMBRELLA, false);
  else if (R(20) < f.bags * .5 && !sit) { if (R(21) < has.backpack || young) put('backpack', PACKS, false); else if (walk || R(22) < has.handbag) put('bag', BAGS, false); }
  return [`${f.name}|${form}|${pose}|${f.tone}`, pack(colour), across, up, worn];
}
/** how large a group is: 1..4, so that half of the people are alone, a third in pairs (life.yaml people_groups) */
const group = r => r < .7 ? 1 : r < .92 ? 2 : r < .97 ? 3 : 4;
/** the part of the ground around a point of the road that is built on */
function built(G, q) { let n = 0, k = 0; for (const s of [-1, 1]) for (const u of [9, 14, 20, 27]) for (const a of [-12, 0, 12]) { k++; if (G.get(q.e + q.x * a + q.y * u * s, q.n + q.y * a - q.x * u * s) & 1) n++; } return n / k; }
const STEP = 6;
export function road(c) {
  const { tree, where: p, r, hw, pw, sd, props, grid: G } = c; if (!tree || !p || r.rank >= 5 || r.rank < -1 || c.deck && r.rank >= 3) return;
  const f = facts(tree, p);
  const place = (h, q, e, n, yaw, pose, child) => { const g = c.at(e, n); if (!c.dry(g) || G.get(e, n) & 5 || tally.of && tally.add('people', 0, 1) || !c.mine(r, [e, n], q)) return; const [id, col, a, u, worn] = person(tree, p, f, h, pose, child); props.put(id, g, yaw, a, a, u, col); for (const [w, wc] of worn) props.put(w, g, yaw, a, a, u, wc); };
  /** a group at a point of the road: u metres right of the middle. what: walk, stand, sit, wait */
  const put = (h, q, u, what, size) => {
    const R = k => U(h, k), side = Math.sign(u) || 1, along = c.ang(q), back = R(1) < .5 ? 0 : Math.PI;
    for (let k = 0; k < size; k++) {
      const hk = hash(h, k, 77); let e, n, yaw, pose = 'stand', uk = u, sk = 0;
      if (what === 'walk') { pose = U(hk, 1) < .5 ? 'walk' : 'walk2'; uk = u + (k % 2 ? .34 : -.34) * (size > 1); sk = -(k >> 1) * .85 + (U(hk, 2) - .5) * .25; yaw = along + back + (U(hk, 3) - .5) * .12; }
      else if (what === 'sit') { pose = 'sit'; sk = k * .62; yaw = along + side * Math.PI / 2 + (U(hk, 3) - .5) * .5; }
      else if (size === 1) yaw = along + side * Math.PI / 2 * (what === 'wait' || R(2) < .6 ? 1 : -1) + (U(hk, 3) - .5) * 1.4;
      else { const a = k / size * Math.PI * 2 + R(3) * 6.28, rr = .45 + .1 * size; sk = Math.cos(a) * rr; uk = u + Math.sin(a) * rr * .6; yaw = Math.atan2(uk - u, -sk) + along; /* faces the middle of the ring */ }
      if (side * uk < hw - .45) uk = side * (hw - .45);
      [e, n] = c.side(q, uk); e += q.x * sk; n += q.y * sk; place(hk, q, e, n, yaw, pose, k > 0 && U(hk, 4) < f.children * 2);
    }
  };
  // those who wait at the corners are part of the number the data give, not extra: people on 100 m
  const waits = [0, .12, .35, .7][f.busy], corners = r.rank >= 1 ? r.J.filter(j => j.rank >= 2).length * 4 * waits * (1 + f.busy / 2) / Math.max(60, r.P[r.P.length - 1][2] - r.P[0][2]) * 100 : 0;
  c.walk(STEP, (q, s, i) => {
    if (c.mouth(r, s) < .5) return; const town = !!c.townAt(q), pave = town && pw > 0 && r.rank >= 1 && !r.dirt;
    let per; if (!town) per = PER.rural[f.busy] * (r.rank >= 4 ? .3 : 1);
    else { const t = r.rank >= 3 ? 1 : r.rank === 2 ? .5 : 0; per = PER.home[f.busy] ** (1 - t) * PER.main[f.busy] ** t * (r.rank < 1 ? .6 : 1) * clamp(built(G, q) * 4, .25, 1.6); /* many where the houses are dense, few among gardens */ }
    if (tally.of) tally.add('people', per * STEP / 100, 0);
    if (town) per = Math.max(per * .3, per - corners * clamp(built(G, q) * 4, .25, 1.4));
    const lambda = per * STEP / 100 / 1.4; // groups expected on this stretch, both sides together
    const hs = hash(sd, i, 901), many = Math.floor(lambda + U(hs, 1));
    for (let g = 0; g < many; g++) {
      const h = hash(sd, i, g, 903), R = k => U(h, k), d = R(1) < .5 ? -1 : 1, a = R(2), lvl = f.busy === 3, what = !town || a < (lvl ? .45 : .58) ? 'walk' : a < (lvl ? .77 : .82) ? 'stand' : a < .98 ? 'sit' : 'wait';
      const qq = c.on(r, s + (R(3) - .5) * STEP) || q, edge = what === 'walk' ? pave ? hw + .45 + R(4) * Math.max(.1, pw - .9) : hw - .3 + R(4) * .8 : pave ? (what === 'sit' ? hw + pw - .25 : hw + pw - .35 - R(4) * .5) : hw + .5 + R(4) * 1.1;
      let size = group(R(5)); if (what === 'sit') size = Math.min(size, 2);
      let u = d * edge; const z = c.side(qq, u); if (G.get(z[0], z[1]) & 1) u = d * Math.max(hw, edge - 1.1); // not inside a wall
      put(h, qq, u, what, size);
    }
  });
  // at the corners of larger streets, people wait to cross
  if (r.rank >= 1 && f.busy) for (const j of r.J) { if (j.rank < 2) continue; for (const d of [-1, 1]) { const s = j.s + d * (j.half + 1.8), q = c.on(r, s); if (!q || !c.townAt(q)) continue; for (const side of [-1, 1]) { const h = hash(sd, Math.round(s), side, 907); if (U(h, 1) < waits * clamp(built(G, q) * 4, .25, 1.4)) put(h, q, side * (hw + .4), 'wait', 1 + Math.floor(U(h, 2) * (f.busy + 1))); } } }
}

/** viewer samples */
export const samples = ['folk|shirt|walk|1_1', 'folk|jacket|stand|1_1', 'folk|shorts|walk2|3_1', 'folk|kameez|walk|2_1', 'folk|robe|stand|2_0.5', 'folk|lungi|walk|3_0.5', 'folk|jeans|walk|0.5_0.5', 'folk|dress|walk2|2_1', 'folk|wkameez|walk|2.5_0.5', 'folk|sari|stand|3_1', 'folk|abaya|walk|2_0.5', 'folk|wrap|stand|5_0.5', 'folk|child|walk|3_1', 'folk|old|stand|1_1', 'folk|shirt|sit|4_1', 'folk|sari|sit|3_1', 'wear|scarf', 'wear|cloth', 'wear|cap', 'wear|turban', 'wear|cone', 'wear|load', 'wear|umbrella', 'wear|backpack'];
export function check(raw, need) { if (raw.person) for (const id in raw) { const n = raw[id]; if (!n.group) need(FORMS.includes(n.parts?.form), `objects/people: ${id}: parts.form must be one of ${FORMS}`); } }
