// What stands on fields and farmyards: bales after the harvest, straw stacks, grain bins, silos, sheds, silage clamps, pump houses, wells, wind pumps, centre-pivot arms,
// greenhouses, hives, scarecrows. Which kinds, where and how many is data/objects/farm.yaml. Things hang on the fields and farmyards of the farm plan (farm.js), so they
// stand on the painted field whoever asks; greenhouses lie on a grid of their own. A thing that is only there for some weeks carries them in its recipe: see `when`.
import { hash, clamp, RAD } from '../math.js'; import { SHAPE, from } from '../thin.js'; import { U, gxy } from './energy.js';
const KM = 111.32, D = Math.PI / 180, rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const facts = T => T.raw.farm_facts.rules;
/** weeks a bale lies after its field is cut, in months */
export const LIES = 1.5;
/** the recipes that are only there for part of the year: name|...|h, h = first half month */
export const when = { bale: (id, month) => (month - id.slice(id.lastIndexOf('|') + 1) / 2 + 12) % 12 < LIES };
/** the greenhouse area a point lies in, or null: [south, west, north, east, share, kind] */
export const glass = (T, lat, lon) => facts(T).greenhouses.find(b => lat >= b[0] && lon >= b[1] && lat < b[2] && lon < b[3]) || null;

/** the cut of this field's year that leaves straw, in half months, or -1. jit: the field's own earliness, as the ground is painted */
export function harvest(crops, s) {
  for (const [id, , cut] of s.q) if (cut !== undefined && /cereal|grass/.test(crops[id].grow.habit) && id !== 'rice') return Math.round((cut + s.jit + 12) % 12 * 2) % 24; return -1;
}
/** e: { T, tree, F, size, main, worked(E, N) 0..1 of cropland there }. every thing on the fields of this piece: [{ id kind name, p: [e, n], yaw, ... }] */
export function things(e) {
  const o = [], { T, tree, F } = e, farm = T.farm; if (!farm) return o; const R = facts(tree), seen = new Set(), N = Math.round(e.size / 40), step = e.size / N, half = e.size / 2, mine = p => Math.abs(p[0]) < e.size && Math.abs(p[1]) < e.size && F.own(p[0], p[1]);
  const road = p => e.main.some(r => r.P.some((a, i) => i && near(r.P[i - 1], a, p, r.hw + 4)));
  const add = (kind, p, yaw, more) => { if (!kind || !mine(p) || road(p) || e.worked(p[0], p[1]) < 0) return; o.push({ kind, p, yaw, ...more }); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const E = -half + (i + .5) * step, Nn = -half + (j + .5) * step, g = F.toLL(E, Nn), f = farm.at(g.lat, g.lon); if (!f) continue;
    const P = f.P, back = (dx, dy) => [dx * f.c + dy * f.s, -dx * f.s + dy * f.c], from_ = (c, dx, dy) => { const [x, y] = back(dx, dy); return [c[0] + x, c[1] + y]; }, turn = Math.atan2(-f.s, f.c), place = tree.place(g.lat, g.lon), per = k => tree.value(tree.kind(k).amount.per_km2, place);
    if (f.yard > 0) { // one farm, one set of buildings
      const [x, y] = back(f.hx, f.hy), c = [E - x, Nn - y], key = 'y' + f.ph + ',' + Math.round(c[0] / 90) + ',' + Math.round(c[1] / 90); if (seen.has(key) || !mine(c)) continue; seen.add(key);
      const q = F.toLL(c[0], c[1]), h = hash(Math.round(q.lat * 500), Math.round(q.lon * 500), 841) /* the same farm for every piece that asks */, y_ = R.yard, v = k => tree.value(y_[k], place), r = P.hr > 40 ? 52 : 36;
      if (U(h, 1) < v('barn')) add(tree.kind('machine_shed'), from_(c, -r, 6), turn);
      if (U(h, 2) < v('bins')) { const n = 1 + (hash(h, 3) % 4); for (let k = 0; k < n; k++) add(tree.kind('grain_bin'), from_(c, r + k * 12, -14), turn, { scale: .75 + .5 * U(h, 4) - .06 * k }); }
      if (U(h, 5) < v('silo')) add(tree.kind('tower_silo'), from_(c, r + 4, 12), turn, { scale: .8 + .4 * U(h, 6), blue: U(h, 7) < .3 });
      if (U(h, 8) < v('clamp')) add(tree.kind('silage_clamp'), from_(c, -6, r + 14), turn);
      continue;
    }
    const key = f.ph + ',' + f.id; if (seen.has(key)) continue; const c = from_([E, Nn], f.w / 2 - f.fx, f.l / 2 - f.fy); if (!mine(c)) continue; seen.add(key);
    if (e.worked(c[0], c[1]) < .2 || glass(tree, g.lat, g.lon)) continue;
    const s = P.slots[f.slot], area = f.w * f.l / 1e6, h = hash(f.id, f.ph, 843), corner = (k, inset) => from_(c, (U(h, k) < .5 ? -1 : 1) * Math.max(0, f.w / 2 - inset), (U(h, k + 1) < .5 ? -1 : 1) * Math.max(0, f.l / 2 - inset));
    if (f.pivot) { add(tree.kind('pivot_arm'), c, U(h, 2) * 6.283, { len: Math.max(20, Math.min(f.w, f.l) / 2 - 8) }); continue; }
    // straw after the cut
    const cut = harvest(farm.crops, s); if (cut >= 0 && U(h, 3) < R.baled) { const kind = tree.pick('bale', place, hash(h, 4)); if (kind) { const along = f.w >= f.l, L = Math.max(f.w, f.l) - 16, W = Math.min(f.w, f.l) - 16, n = Math.min(36, Math.round(kind.amount.per_ha * area * 100 * (.6 + .8 * U(h, 5)))), rows = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * Math.max(1, W) / Math.max(1, L)) * 1.3)));
      for (let k = 0, per_ = Math.ceil(n / rows); k < n && L > 0 && W > 0; k++) { const a = ((k % per_) + .2 + .6 * U(h, 20 + k)) / per_ * L - L / 2, b = (Math.floor(k / per_) + .5) / rows * W - W / 2 + (U(h, 60 + k) - .5) * 5; add(kind, along ? from_(c, a, b) : from_(c, b, a), turn + (along ? 0 : Math.PI / 2) + (U(h, 90 + k) - .5) * .5, { cut }); } } }
    // what stands by some fields and not by others
    const some = (kind, k, at, more) => { const n = per(kind.id) * area, m = Math.floor(n) + (U(h, k) < n % 1 ? 1 : 0); for (let q = 0; q < Math.min(m, 6); q++) add(kind, at(k + 3 + q * 2), turn + (hash(h, q) % 4) * Math.PI / 2, more); };
    some(tree.kind('pump_house'), 200, k => corner(k, 6)); some(tree.kind('open_well'), 220, k => corner(k, 9)); some(tree.kind('wind_pump'), 240, k => corner(k, 14)); some(tree.kind('water_trough'), 260, k => corner(k, 8)); some(tree.kind('beehives'), 280, k => corner(k, 5));
    some(tree.kind('scarecrow'), 300, k => from_(c, (U(h, k) - .5) * f.w * .5, (U(h, k + 1) - .5) * f.l * .5)); some(tree.kind('dung_cakes'), 320, k => corner(k, 4));
    const stack = tree.pick('straw_stack', place, hash(h, 6)); if (stack) { const n = stack.amount.per_km2 * area, m = Math.floor(n) + (U(h, 7) < n % 1 ? 1 : 0); for (let q = 0; q < Math.min(m, 3); q++) add(stack, corner(340 + q * 2, 7 + q * 5), U(h, 8 + q) * 6.283, { scale: .75 + .5 * U(h, 11 + q) }); }
  }
  return o;
}
const near = (a, b, p, r) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]) < r; };

/** greenhouses of this piece: blocks of a grid, `merge` blocks a side taken as one. [{ kind, p, w, d, lat, lon }] */
export function houses(e, merge = 1, all = false) {
  const o = [], R = facts(e.tree), r = e.size * .75 / 1000;
  for (const b of R.greenhouses) {
    if (b[0] > e.lat + r / KM || b[2] < e.lat - r / KM) continue; const cl = Math.cos(e.lat * RAD); if (b[1] > e.lon + r / KM / cl || b[3] < e.lon - r / KM / cl) continue;
    const kind = e.tree.kind(b[5]), [w, d] = kind.size_m, dlat = (d + 10) * merge / 1000 / KM, dlon = (w + 8) * merge / 1000 / KM / Math.cos((b[0] + b[2]) / 2 * RAD);
    for (let j = Math.floor(Math.max(b[0], e.lat - r / KM) / dlat), j1 = Math.floor(Math.min(b[2], e.lat + r / KM) / dlat); j <= j1; j++) for (let i = Math.floor(Math.max(b[1], e.lon - r / KM / cl) / dlon), i1 = Math.floor(Math.min(b[3], e.lon + r / KM / cl) / dlon); i <= i1; i++) {
      const lat = (j + .5) * dlat, lon = (i + .5) * dlon, h = hash(i, j, 845 + merge); if (U(h, 1) >= b[4]) continue; const p = e.F.fromLL(lat, lon); if (Math.abs(p[0]) >= e.size || Math.abs(p[1]) >= e.size || !all && !e.F.own(p[0], p[1]) || e.dry && !e.dry(p[0], p[1])) continue; /* the map of built ground holds the great greenhouse lands as built: what stands there is this */
      if (e.main.some(m => m.P.some((a, k) => k && near(m.P[k - 1], a, p, m.hw + Math.min(w, d) * merge / 2)))) continue;
      o.push({ kind, p, lat, lon, w: w * merge * (.86 + .14 * U(h, 2)), d: d * merge * (.86 + .14 * U(h, 3)) });
    }
  }
  return o;
}

/** the ground under glass, also of blocks that reach in from the neighbour */
export function claim(c) {
  const l = c.l ?? 14, R = c.tree?.raw.farm_facts?.parts?.greenhouses || c.tree?.raw.farm_facts?.rules?.greenhouses; if (!R || l < 11) return;
  const e = { T: c.T, tree: c.tree, F: c.F, lat: c.lat, lon: c.lon, size: c.size, main: c.main || c.mainRoads(20), dry: null };
  for (const s of houses(e, l === 11 ? 2 : 1, true)) { const x = s.w / 2 + 3, y = s.d / 2 + 3, [a, b] = s.p; c.hold([[a - x, b - y], [a + x, b - y], [a + x, b + y], [a - x, b + y]]); }
}
export function far(c) {
  if (c.l < 11 || c.l > 14 || !c.land || !c.T.objects?.raw.farm_facts) return; const { T, F, thin, l, grid } = c;
  const e = { T, tree: c.tree, F, lat: c.lat, lon: c.lon, size: c.size, main: c.mainRoads(20), dry: (E, N) => grid.W[c.of(E, N)] > .5, worked: (E, N) => { const k = c.of(E, N); return grid.W[k] < .5 || grid.URBF[k] > .3 ? -1 : grid.VEG[k * 4 + 3]; } };
  const put = (shape, p, yaw, w, d, h, a, b, lift, rank) => thin.put(shape, F.at(p[0], p[1]), yaw, w, d, h, a, b, { from: l === 14 ? from(950) : 0, lift, rank, look: 0 });
  for (const s of houses(e, l === 11 ? 2 : 1)) { const col = rgb(s.kind.parts.tone), h = s.kind.size_m[2]; put(SHAPE.box, s.p, 0, s.w, s.d, h * .9, col, col, 0, .25 + .5 * U(Math.round(s.lat * 1e5), Math.round(s.lon * 1e5))); }
  if (l < 13) return;
  for (const s of things(e)) { const k = s.kind, [w, d, h] = k.size_m.map(v => v * (s.scale || 1)), id = k.id;
    if (id === 'grain_bin' || id === 'tower_silo') { const col = rgb(s.blue ? '#1f3e78' : k.parts.tone); put(SHAPE.line, s.p, 0, w, d, h * .9, col, col, 0, .4); put(SHAPE.dome, s.p, 0, w, d, h * .12, col, col, h * .9, .45); }
    else if (id === 'machine_shed') put(SHAPE.gable, s.p, s.yaw, w, d, h, rgb('#8d9396'), rgb('#9a7560'), 0, .5);
    else if (id === 'silage_clamp') put(SHAPE.hip, s.p, s.yaw, w, d, h, rgb('#2a2b2c'), rgb('#2a2b2c'), 0, .6);
    else if (id === 'pivot_arm') { const c_ = Math.cos(s.yaw), n_ = Math.sin(s.yaw); put(SHAPE.box, [s.p[0] + c_ * s.len / 2, s.p[1] + n_ * s.len / 2], s.yaw, s.len, 1.5, .8, rgb('#c3c8ca'), rgb('#c3c8ca'), 3.2, .6); } }
}
export function piece(c) {
  if (!c.tree?.raw.farm_facts) return; const { F } = c, e = { T: c.T, tree: c.tree, F, lat: c.lat, lon: c.lon, size: c.size, main: c.main, dry: (E, N) => F.at(E, N)[3] > .5, worked: (E, N) => { const p = F.at(E, N); if (p[3] < .8) return -1; const v = c.veg(...gxy(F, [E, N])); return v.urb > .15 ? -1 : v.crop; } };
  const stand = (id, p, yaw, sx = 1, sy = 1, sz = 1) => { const q = F.at(p[0], p[1]); if (q[3] < .5) return false; c.props.put(id, q, yaw, sx, sy, sz, 0xffffff); return true; };
  const hold = (p, rx, ry = rx) => c.hold([[p[0] - rx, p[1] - ry], [p[0] + rx, p[1] - ry], [p[0] + rx, p[1] + ry], [p[0] - rx, p[1] + ry]]);
  for (const s of houses(e)) { const k = s.kind, [w, d] = k.size_m; if (stand(`ghouse|${k.parts.form}|${k.parts.tone}`, s.p, 0, s.w / w, s.d / d, 1)) hold(s.p, s.w / 2 + 3, s.d / 2 + 3); }
  for (const s of things(e)) { const k = s.kind, P = k.parts || {}, z = s.scale || 1;
    if (k.shape === 'bale') stand(`bale|${P.form}|${P.tone}|${s.cut}`, s.p, s.yaw);
    else if (k.shape === 'pivot') stand('pivot|', s.p, s.yaw, s.len);
    else if (stand(`${k.shape}|${P.form || ''}|${s.blue ? '#1f3e78' : P.tone || ''}`, s.p, s.yaw, z, z, z) && k.size_m[2] > 1.5) hold(s.p, k.size_m[0] * z * .6 + 1, k.size_m[1] * z * .6 + 1); }
}

// ---------------------------------------------------------------- shapes. x forward, z up, standing on z = 0
const ST = '#8d9194', GALV = '#c3c8ca', WOOD = '#6b4f37', DK = '#35383a';
const cyl = (m, x, y, z0, z1, r, col, mat, n = 12) => m.rod([x, y, z0], [x, y, z1], r, r, n, col, mat);
/** a roof with the ridge along x */
const roof = (m, x, y, z, up, col, mat, gab) => { m.quad([-x, -y, z], [x, -y, z], [x, 0, z + up], [-x, 0, z + up], col, mat); m.quad([x, y, z], [-x, y, z], [-x, 0, z + up], [x, 0, z + up], col, mat); m.tri([x, -y, z], [x, y, z], [x, 0, z + up], gab || col, mat); m.tri([-x, y, z], [-x, -y, z], [-x, 0, z + up], gab || col, mat); };
export const shapes = {
  bale: (M, face, form, tone) => { const m = new M.Mesh(); if (form === 'round') { m.rod([0, -.6, .66], [0, .6, .66], .68, .68, 14, tone); for (const y of [-.605, .605]) m.rod([0, y, .66], [0, y * 1.008, .66], .3, .3, 9, tone === '#d9bf7e' ? '#b89d62' : tone); }
    else if (form === 'square') m.box(-1.2, 1.2, -.6, .6, 0, .9, tone); else m.box(-.45, .45, -.23, .23, 0, .36, tone); return m.done(); },
  haystack: (M, face, form, tone) => { const m = new M.Mesh(), dark = '#8d8470';
    if (form === 'dome') { m.rod([0, 0, 0], [0, 0, 1.6], 1.6, 1.85, 12, tone, M.PLAIN, false); m.rod([0, 0, 1.6], [0, 0, 2.8], 1.85, 1.25, 12, tone, M.PLAIN, false); m.rod([0, 0, 2.8], [0, 0, 3.6], 1.25, .1, 12, tone); m.rod([0, 0, 3.4], [0, 0, 4.2], .07, .05, 4, WOOD); }
    else if (form === 'kupp') { m.rod([0, 0, 0], [0, 0, 2], 1.6, 1.7, 12, tone, M.PLAIN, false); m.rod([0, 0, 2], [0, 0, 4.1], 1.7, .1, 12, tone); for (const z of [.7, 1.4]) m.rod([0, 0, z], [0, 0, z + .07], 1.74, 1.74, 12, dark, M.PLAIN, false); }
    else if (form === 'cone') { m.rod([0, 0, 0], [0, 0, .9], 1.5, 1.8, 11, dark, M.PLAIN, false); m.rod([0, 0, .9], [0, 0, 3.3], 1.8, .15, 11, tone); }
    else if (form === 'pear') { m.rod([0, 0, .2], [0, 0, 1.8], .9, 1.55, 10, tone); m.rod([0, 0, 1.8], [0, 0, 3.6], 1.55, .2, 10, tone); m.rod([0, 0, 0], [0, 0, 4.3], .08, .06, 5, WOOD); }
    else if (form === 'rack') { for (const x of [-2.4, 0, 2.4]) m.box(x - .12, x + .12, -.12, .12, 0, 4.2, WOOD); for (let z = .9; z < 3.6; z += .65) m.box(-2.4, 2.4, -.25, .25, z, z + .4, tone); roof(m, 2.8, .8, 4.1, .6, '#7a5a48'); }
    else { m.box(-2.6, 2.6, -1.3, 1.3, 0, 1.7, tone); roof(m, 2.6, 1.3, 1.7, 1.1, tone); }
    return m.done(50); },
  silo: (M, face, form, tone) => { const m = new M.Mesh(); if (form === 'bin') { cyl(m, 0, 0, 0, 7, 4, tone, M.METAL, 18); for (let z = 1.1; z < 7; z += 1.1) m.rod([0, 0, z], [0, 0, z + .08], 4.04, 4.04, 18, ST, M.METAL, false); m.rod([0, 0, 7], [0, 0, 9.2], 4.25, .5, 18, tone, M.METAL); cyl(m, 0, 0, 9.1, 9.6, .5, ST, M.METAL, 8); m.box(3.95, 4.1, -.25, .25, 0, 7, ST, M.METAL); }
    else { cyl(m, 0, 0, 0, 18, 3, tone, tone === '#1f3e78' ? M.METAL : M.PLAIN, 16); for (let z = 2; z < 18; z += 2) m.rod([0, 0, z], [0, 0, z + .1], 3.04, 3.04, 16, '#77736a', M.PLAIN, false); m.rod([0, 0, 18], [0, 0, 19.3], 3.05, 2.2, 16, GALV, M.METAL, false); m.rod([0, 0, 19.3], [0, 0, 20], 2.2, .2, 16, GALV, M.METAL); m.box(2.95, 3.5, -.35, .35, 0, 18, ST, M.METAL); }
    return m.done(30); },
  barn: (M, face, form, tone) => { const m = new M.Mesh(); m.box(-11, 11, -6, 6, -.3, 4.4, tone); roof(m, 11.4, 6.4, 4.4, 2.1, '#8d9396', M.METAL, tone); m.box(-3, 3, -6.05, -6, 0, 3.8, DK); m.box(11, 11.05, -2.5, 2.5, 0, 3.6, DK); return m.done(20); },
  clamp: M => { const m = new M.Mesh(), k = '#202122'; m.quad([-12, -5, 0], [12, -5, 0], [9, -2, 2.4], [-9, -2, 2.4], k); m.quad([12, 5, 0], [-12, 5, 0], [-9, 2, 2.4], [9, 2, 2.4], k); m.quad([-9, -2, 2.4], [9, -2, 2.4], [9, 2, 2.4], [-9, 2, 2.4], k); m.tri([12, -5, 0], [12, 5, 0], [9, 0, 2.4], k); m.tri([-12, 5, 0], [-12, -5, 0], [-9, 0, 2.4], k); for (let i = -3; i <= 3; i++) m.rod([i * 2.6, -.9, 2.42], [i * 2.6, -.9, 2.6], .5, .5, 7, '#111213'); return m.done(25); },
  pumphouse: (M, face, form, tone) => { const m = new M.Mesh(); m.box(-1.2, 1.2, -1.2, 1.2, -.2, 2.6, tone); m.box(-1.35, 1.35, -1.35, 1.35, 2.6, 2.75, '#a8a196'); m.box(1.2, 1.23, -.45, .45, 0, 1.9, DK); m.rod([-1.2, .5, 1], [-1.9, .5, 1], .1, .1, 6, ST, M.METAL); m.box(-3.6, -1.8, -.8, 1.8, -.1, .8, '#a9a59a'); m.box(-3.45, -1.95, -.65, 1.65, .8, .82, '#6f8e90', M.GLASS); return m.done(20); },
  well: M => { const m = new M.Mesh(); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.2832, b = (k + 1) / 14 * 6.2832, P = (t, r, z) => [r * Math.cos(t), r * Math.sin(t), z]; m.quad(P(a, 3.3, -.2), P(b, 3.3, -.2), P(b, 3.3, .7), P(a, 3.3, .7), '#a8a196'); m.quad(P(b, 3, .7), P(a, 3, .7), P(a, 3, 0), P(b, 3, 0), '#8b847a'); m.quad(P(a, 3.3, .7), P(b, 3.3, .7), P(b, 3, .7), P(a, 3, .7), '#bdb6aa'); m.tri([0, 0, .06], P(a, 3, .06), P(b, 3, .06), '#1f3432', M.GLASS); } return m.done(); },
  windpump: M => { const m = new M.Mesh(); for (const x of [-1, 1]) for (const y of [-1, 1]) m.rod([x * 1.3, y * 1.3, 0], [x * .2, y * .2, 8], .06, .05, 3, GALV, M.METAL); for (const z of [2.5, 5]) { const w = 1.3 - 1.1 * z / 8; for (const s of [-w, w]) { m.rod([-w, s, z], [w, s, z], .03, .03, 3, GALV, M.METAL); m.rod([s, -w, z], [s, w, z], .03, .03, 3, GALV, M.METAL); } }
    for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832, P = (t, r) => [.45, r * Math.sin(t), 8.3 + r * Math.cos(t)], q = [P(a, .45), P(a + .34, .45), P(a + .3, 1.6), P(a, 1.6)]; m.quad(...q, GALV, M.METAL); m.quad(...q.slice().reverse(), ST, M.METAL); } m.rod([.45, 0, 8.3], [-1.5, 0, 8.3], .05, .05, 4, ST, M.METAL); m.quad([-2.5, 0, 7.9], [-1.5, 0, 8.1], [-1.5, 0, 8.6], [-2.5, 0, 9], '#b23a2c'); m.quad([-2.5, 0, 9], [-1.5, 0, 8.6], [-1.5, 0, 8.1], [-2.5, 0, 7.9], '#b23a2c'); return m.done(); },
  trough: M => { const m = new M.Mesh(); cyl(m, 0, 0, 0, .7, 1.8, '#8f9699', M.METAL, 16); cyl(m, 0, 0, .7, .71, 1.6, '#26393b', M.GLASS, 16); return m.done(30); },
  hive: (M, face, form) => { const m = new M.Mesh(), C = ['#e8e6dc', '#5b7fae', '#d6b43c', '#e8e6dc', '#7d9a64']; for (let i = 0; i < 5; i++) { const x = (i - 2) * .8; m.box(x - .24, x + .24, -.22, .22, .25, .8, C[i]); m.box(x - .29, x + .29, -.27, .27, .8, .88, ST); m.box(x - .2, x + .2, -.18, .18, 0, .25, WOOD); } return m.done(20); },
  scarecrow: M => { const m = new M.Mesh(); m.rod([0, 0, 0], [0, 0, 1.5], .03, .03, 4, WOOD); m.rod([0, -.7, 1.35], [0, .7, 1.35], .025, .025, 4, WOOD); m.box(-.08, .08, -.3, .3, .75, 1.4, '#3f5d8c'); m.rod([0, -.65, 1.35], [0, .65, 1.35], .08, .08, 5, '#3f5d8c'); m.rod([0, 0, 1.45], [0, 0, 1.75], .14, .13, 7, '#c9a86a'); m.rod([0, 0, 1.73], [0, 0, 1.86], .28, .06, 8, '#7a6238'); return m.done(); },
  dungcake: M => { const m = new M.Mesh(); m.rod([0, 0, 0], [0, 0, .9], 1.1, 1.0, 10, '#5a4b39', M.PLAIN, false); m.rod([0, 0, .9], [0, 0, 1.6], 1.0, .1, 10, '#66553f'); return m.done(50); },
  /** a centre pivot: one metre long, stretched to its field; spans of pipe on wheeled towers */
  pivot: M => { const m = new M.Mesh(), n = 8; m.rod([0, 0, 0], [0, 0, 3.8], .25, .1, 6, GALV, M.METAL); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, mid = (a + b) / 2; for (const [p, q] of [[[a, 0, 3.4], [mid, 0, 4.2]], [[mid, 0, 4.2], [b, 0, 3.4]], [[a, 0, 3.4], [b, 0, 3.4]]]) m.rod(p, q, .1, .1, 3, GALV, M.METAL, false); for (const y of [-1.6, 1.6]) { m.rod([b, y, .6], [b, 0, 3.4], .06, .06, 3, GALV, M.METAL, false); m.box(b - .0012, b + .0012, y - .1, y + .1, .1, 1.1, DK); } } return m.done(); },
  /** greenhouses, as wide and long as their kind says: glass with many small ridges, flat plastic over wires, round tunnels */
  ghouse: (M, face, form, tone) => { const m = new M.Mesh(), glassy = form === 'glass', mat = glassy ? M.METAL : M.PLAIN;
    if (form === 'glass') { m.box(-50, 50, -32, 32, -.2, 5, '#97a9ac', M.GLASS, true); for (let i = 0; i < 16; i++) { const y = -32 + i * 4; for (const [a, b, z0, z1] of [[0, 2, 5, 6], [2, 4, 6, 5]]) m.quad([-50, y + a, z0], [50, y + a, z0], [50, y + b, z1], [-50, y + b, z1], tone, mat); m.tri([50, y, 5], [50, y + 4, 5], [50, y + 2, 6], '#97a9ac', mat); m.tri([-50, y + 4, 5], [-50, y, 5], [-50, y + 2, 6], '#97a9ac', mat); } }
    else if (form === 'plastic') { m.box(-45, 45, -40, 40, -.2, 3, tone, mat, true); for (let i = 0; i < 8; i++) { const y = -40 + i * 10; for (const [a, b, z0, z1] of [[0, 5, 3, 3.9], [5, 10, 3.9, 3]]) m.quad([-45, y + a, z0], [45, y + a, z0], [45, y + b, z1], [-45, y + b, z1], tone); m.tri([45, y, 3], [45, y + 10, 3], [45, y + 5, 3.9], tone); m.tri([-45, y + 10, 3], [-45, y, 3], [-45, y + 5, 3.9], tone); } }
    else for (let i = 0; i < 5; i++) { const y = -16 + i * 8, P = [[-3.2, 0], [-2.6, 2], [0, 3], [2.6, 2], [3.2, 0]]; for (let k = 0; k < 4; k++) m.quad([-30, y + P[k][0], P[k][1]], [30, y + P[k][0], P[k][1]], [30, y + P[k + 1][0], P[k + 1][1]], [-30, y + P[k + 1][0], P[k + 1][1]], tone); for (const x of [-30, 30]) for (let k = 1; k < 4; k++) m.tri([x, y + P[0][0], 0], [x, y + P[k][0], P[k][1]], [x, y + P[k + 1][0], P[k + 1][1]], '#aeb2a8'); }
    return m.done(30); },
};
export const reach = { bale: 700, haystack: 950, silo: 1600, barn: 1600, clamp: 950, ghouse: 950, pumphouse: 700, well: 500, windpump: 950, trough: 400, hive: 300, scarecrow: 300, dungcake: 300, pivot: 950 };
export const samples = ['bale|round|#d9bf7e|14', 'bale|square|#d9bf7e|14', 'haystack|dome|#d2b970', 'haystack|kupp|#cfae6a', 'silo|bin|#c3c8ca', 'silo|tower|#b1aca0', 'barn||#8a4a3a', 'clamp||', 'pumphouse||#a5533a', 'windpump||', 'ghouse|glass|#c4d4d8', 'pivot||'];
export function check(raw, need) {
  const R = raw.farm_facts?.rules; if (!need(R, 'farm: farm_facts.rules')) return; need(R.baled > 0 && R.baled <= 1, 'farm: baled'); for (const b of R.greenhouses) need(b.length === 6 && b[0] < b[2] && b[1] < b[3] && b[4] > 0 && b[4] <= 1 && raw[b[5]] && !raw[b[5]].group, `farm greenhouses: ${b}`);
}
