// Power lines, wind turbines, masts, chimneys, cooling towers, solar fields, oil pumps and flares. The facts (kinds, shares by country, the large plants of the world,
// densities) are data/objects/energy.yaml; here are the few shapes and the rules that place them. Everything is laid out on global grids of its own, so every piece
// of every level finds the same pylon on the same spot without asking a neighbour. See things.js for what a family exports.
import { hash, part as U, clamp, smooth, rect, RAD } from '../math.js'; import { rgb } from '../kit.js'; import { SHAPE, from } from '../thin.js';
const D = Math.PI / 180, KM = 111.32, GRID = .2 /* degrees of latitude between the knots of the power net */;
const rows = new Map(), /* longitude step of a row of cells, so that cells stay about square */ lonStep = (j, d) => { const k = j + ':' + d; let v = rows.get(k); if (!v) rows.set(k, v = d / Math.max(.2, Math.cos((j + .5) * d * RAD))); return v; };
/** every cell of a global grid of d degrees whose ground may come within `pad` km of a point */
export function cells(lat, lon, pad, d, f) {
  const dy = pad / KM, dx = pad / KM / Math.max(.2, Math.cos(lat * RAD));
  for (let j = Math.floor((lat - dy) / d), j1 = Math.floor((lat + dy) / d); j <= j1; j++) { const w = lonStep(j, d); for (let i = Math.floor((lon - dx) / w), i1 = Math.floor((lon + dx) / w); i <= i1; i++) f(i, j, w); }
}
const km = (a, b, c, d) => Math.hypot(c - a, (d - b) * Math.cos(a * RAD)) * KM;
/** one value of a rule table: a box of the map says more than the country */
const amount = (T, R, name, lat, lon) => { for (const b of R[name + '_boxes'] || []) if (lat >= b[0] && lon >= b[1] && lat < b[2] && lon < b[3]) return b[4]; return T.value(R[name], T.place(lat, lon)); };
const land = (T, lat, lon) => T.place(lat, lon).iso !== '';
const rule = T => T.raw.energy_facts.rules;

// ---------------------------------------------------------------- the power net: knots on a grid where people live or a plant stands, straight lines with one bend
const NODES = new Map(), EDGES = new Map();
/** settlements per 1000 km2 (people.bin) */
export const settled = (e, lat, lon) => { const p = e.T.people; return p ? 2 ** (p[clamp((90 - lat) * 4 | 0, 0, 719) * 1440 + (((lon + 180) * 4 | 0) % 1440 + 1440) % 1440] / 25.5) - 1 : 4; };
/** out of the middle of a city: away from it until the ground is no longer downtown */
function outside(e, lat, lon) { for (const c of e.cities) { const r = 1.2 * (.35 + 1.55 * Math.sqrt(c[3] / 1e6)), d = km(lat, lon, c[1], c[2]); if (d < r) { const k = d > .1 ? r / d : 0; return k ? [c[1] + (lat - c[1]) * k, c[2] + (lon - c[2]) * k] : [lat + r / KM, lon]; } } return [lat, lon]; }
function knot(e, i, j) {
  const key = i + ',' + j; let n = NODES.get(key); if (n !== undefined) return n; const w = lonStep(j, GRID), h = hash(i, j, 811), at = (j + .5) * GRID, on = (i + .5) * w, st = rule(e.tree).stations.find(s => s[0] >= j * GRID && s[0] < (j + 1) * GRID && s[1] >= i * w && s[1] < (i + 1) * w);
  if (st) n = { lat: st[0] - .004, lon: st[1] - .004, h, plant: true }; else { const lat = at + (U(h, 1) - .5) * .6 * GRID, lon = on + (U(h, 2) - .5) * .6 * w; n = U(h, 3) < .9 * smooth(.5, 12, settled(e, lat, lon)) && Math.abs(lat) < 70 && land(e.tree, lat, lon) ? { lat, lon, h } : null; }
  if (NODES.size > 4000) NODES.clear(); NODES.set(key, n); return n;
}
/** the line between two knots, or null: its pylons in order, the same for whoever asks */
function edge(e, i, j, dir) {
  const key = i + ',' + j + ',' + dir; let L = EDGES.get(key); if (L !== undefined) return L; L = null; const a = knot(e, i, j), j2 = j + (dir ? 1 : 0), i2 = dir ? Math.floor((i + .5) * lonStep(j, GRID) / lonStep(j2, GRID)) : i + 1, b = a && knot(e, i2, j2), h = hash(i, j, 813 + dir);
  if (a && b && U(h, 1) < (dir ? .6 : .72)) {
    const cl = Math.cos(a.lat * RAD), ex = (b.lon - a.lon) * cl, ey = b.lat - a.lat, bend = (U(h, 2) - .5) * .3, m = outside(e, (a.lat + b.lat) / 2 + ex * bend, (a.lon + b.lon) / 2 - ey * bend / cl), P = [[a.lat, a.lon], m, [b.lat, b.lon]];
    let dry = true; for (let k = 0; k < 2; k++) for (const t of [.25, .5, .75]) dry &&= land(e.tree, P[k][0] + (P[k + 1][0] - P[k][0]) * t, P[k][1] + (P[k + 1][1] - P[k][1]) * t);
    if (dry) { const p = e.tree.place(m[0], m[1]), R = rule(e.tree), r = U(h, 3), big = a.plant || b.plant, kv = big || r > .72 ? 400 : r > .45 ? 220 : 110, kind = e.tree.pick(kv > 220 ? 'pylon_high' : 'pylon', p, hash(h, 4)) || e.tree.kind('pylon_barrel'), V = R.voltage[kv], H = kind.size_m[2] * V[0], span = kind.parts.span * V[1], Q = [];
      for (let k = 0; k < 2; k++) { const [y0, x0] = P[k], [y1, x1] = P[k + 1], len = km(y0, x0, y1, x1) * 1000, n = Math.max(1, Math.ceil(len / span)), dir_ = Math.atan2(y1 - y0, (x1 - x0) * cl); for (let s = k ? 1 : 0; s <= n; s++) Q.push([y0 + (y1 - y0) * s / n, x0 + (x1 - x0) * s / n, dir_]); }
      if (Q.length > 2) { const mid = Q.findIndex((q, k) => k && q[2] !== Q[k + 1]?.[2]); if (mid > 0 && Q[mid + 1]) Q[mid][2] = Math.atan2(Math.sin(Q[mid][2]) + Math.sin(Q[mid + 1][2]), Math.cos(Q[mid][2]) + Math.cos(Q[mid + 1][2])); }
      L = { kind, kv, H, wide: kind.size_m[0] * V[0], P: Q, key }; } }
  if (EDGES.size > 4000) EDGES.clear(); EDGES.set(key, L); return L;
}
/** the lines that can pass within `pad` km */
export function lines(e, pad) { const o = []; cells(e.lat, e.lon, pad + 30, GRID, (i, j) => { for (let d = 0; d < 2; d++) { const L = edge(e, i, j, d); if (L) o.push(L); } }); return o; }

/** e: what a piece knows { T, tree, F, lat, lon, size, cities, main }. own(lat, lon) -> [east, north] if the point is this piece's, else null */
export const own = (e, lat, lon) => { const p = e.F.fromLL(lat, lon); return Math.abs(p[0]) < e.size && Math.abs(p[1]) < e.size && e.F.own(p[0], p[1]) ? p : null; };
const STRETCH = new WeakMap(); // the main roads of a piece as one row of numbers: start, step, half width, box. Nearly all of them are ruled out by the box
const nearRoad = (e, E, N, r) => {
  let S = STRETCH.get(e.main); if (!S) { const o = []; for (const R of e.main) for (let i = 1; i < R.P.length; i++) { const a = R.P[i - 1], b = R.P[i]; o.push(a[0], a[1], b[0] - a[0], b[1] - a[1], R.hw, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])); } STRETCH.set(e.main, S = Float64Array.from(o)); }
  for (let i = 0; i < S.length; i += 9) { const w = S[i + 4] + r; if (E < S[i + 5] - w || N < S[i + 6] - w || E > S[i + 7] + w || N > S[i + 8] + w) continue; const dx = S[i + 2], dy = S[i + 3], t = clamp(((E - S[i]) * dx + (N - S[i + 1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); if (Math.hypot(S[i] + dx * t - E, S[i + 1] + dy * t - N) < w) return true; } return false; };
/** the pylons of this piece and the spans that start at them: [{ L, p: [e, n], q: [e, n] of the next or null, yaw }] */
export function pylons(e) {
  const o = [], reach = e.size / 1000; for (const L of lines(e, reach)) {
    const P = L.P; let far = true; for (let k = 0; k < P.length; k += Math.max(1, P.length >> 3)) if (km(e.lat, e.lon, P[k][0], P[k][1]) < reach + 8) { far = false; break; } if (far) continue;
    // a pylon that would stand on a main road steps on along its line
    const spot = k => { let p = e.F.fromLL(P[k][0], P[k][1]); const d = [Math.cos(P[k][2]), Math.sin(P[k][2])]; for (let s = 0; s < 3 && Math.abs(p[0]) < e.size && Math.abs(p[1]) < e.size && nearRoad(e, p[0], p[1], 9); s++) p = [p[0] + d[0] * 16, p[1] + d[1] * 16]; return p; };
    for (let k = 0; k < P.length; k++) { if (km(e.lat, e.lon, P[k][0], P[k][1]) > reach + .2) continue; const p = spot(k); if (!e.F.own(p[0], p[1])) continue; o.push({ L, k, p, q: k + 1 < P.length ? spot(k + 1) : null, yaw: P[k][2], lat: P[k][0], lon: P[k][1] }); }
  }
  return o;
}

// ---------------------------------------------------------------- wind, sun, oil: parks on grids, and the large ones from the table
const PARK = .08;
function row(e, o, lat0, lon0, n, h, sea, r) { // n turbines: rows across the wind, the park about round
  const cl = Math.cos(lat0 * RAD), kind = e.tree.pick(sea ? 'turbine_sea' : 'turbine_any', e.tree.place(lat0, lon0), hash(h, 2)) || e.tree.kind('turbine_mid'), D_ = kind.parts.rotor_m, face = (90 - amount(e.tree, rule(e.tree), 'wind_from', lat0, lon0)) * D + (U(h, 3) - .5) * .5, cols = Math.max(1, Math.round(Math.sqrt(n * 1.8))), c = Math.cos(face), s = Math.sin(face);
  for (let q = 0; q < n; q++) { const a = (q % cols - (cols - 1) / 2) * D_ * 3.6 + (U(h, 10 + q) - .5) * D_, b = (Math.floor(q / cols) - (Math.ceil(n / cols) - 1) / 2) * D_ * 6 + (U(h, 400 + q) - .5) * D_ * 2.5, x = -s * a + c * b, y = c * a + s * b;
    if (r && Math.hypot(x, y) > r) continue; const lat = lat0 + y / 1000 / KM, lon = lon0 + x / 1000 / KM / cl, p = own(e, lat, lon); if (p) o.push({ t: 'turbine', kind, p, lat, lon, yaw: face, phase: hash(h, q) & 3, sea }); }
}
/** turbines of this piece */
export function turbines(e) {
  const o = [], R = rule(e.tree), reach = e.size / 1000;
  for (const [i, s] of R.wind_parks.entries()) if (Math.abs(s[0] - e.lat) < .6 && km(e.lat, e.lon, s[0], s[1]) < reach + 2 + Math.sqrt(s[2]) * .5) row(e, o, s[0], s[1], s[2], hash(i, 821), s[3] === 1, 0);
  cells(e.lat, e.lon, reach + 6, PARK, (i, j, w) => {
    const h = hash(i, j, 823), lat = (j + .3 + .4 * U(h, 5)) * PARK, lon = (i + .3 + .4 * U(h, 6)) * w, per = amount(e.tree, R, 'wind', lat, lon); if (!per) return;
    const n = 3 + Math.floor(U(h, 7) ** 2 * 30), mean = 13, cell = PARK * w * Math.cos(lat * RAD) * KM * KM; if (U(h, 8) >= per / 1000 * cell / mean || !land(e.tree, lat, lon) || R.wind_parks.some(s => Math.abs(s[0] - lat) < .1 && km(s[0], s[1], lat, lon) < 7) || e.T.towns.core(e.cities, lat, lon) > .1) return;
    row(e, o, lat, lon, n, h, false, 4200);
  });
  return o;
}
/** solar fields: blocks of `size` metres. [{ p, lat, lon, size, yaw }] */
export function panels(e, size) {
  const o = [], R = rule(e.tree), reach = e.size / 1000, dlat = size / 1000 / KM;
  const field = (lat0, lon0, rx, ry) => { const cl = Math.cos(lat0 * RAD), dlon = dlat / cl, j0 = Math.ceil((lat0 - ry / KM) / dlat), j1 = Math.floor((lat0 + ry / KM) / dlat), i0 = Math.ceil((lon0 - rx / KM / cl) / dlon), i1 = Math.floor((lon0 + rx / KM / cl) / dlon); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (hash(i, j, 827) % 17 === 0) continue; /* roads and stations between the blocks */ const p = own(e, j * dlat, i * dlon); if (p) o.push({ t: 'pv', p, lat: j * dlat, lon: i * dlon, size, yaw: lat0 > 0 ? 0 : Math.PI }); } };
  for (const s of R.solar_parks) if (Math.abs(s[0] - e.lat) < .4 && km(e.lat, e.lon, s[0], s[1]) < reach + 2 + Math.sqrt(s[2])) { const r = Math.sqrt(s[2]) / 2; field(s[0], s[1], r * 1.2, r / 1.2); }
  cells(e.lat, e.lon, reach + 1, PARK, (i, j, w) => { const h = hash(i, j, 829), lat = (j + .2 + .6 * U(h, 1)) * PARK, lon = (i + .2 + .6 * U(h, 2)) * w, per = amount(e.tree, R, 'solar', lat, lon); if (!per || U(h, 3) >= per / 1000 * PARK * w * Math.cos(lat * RAD) * KM * KM || settled(e, lat, lon) < .5 || !land(e.tree, lat, lon)) return; const a = .1 + .5 * U(h, 4) ** 2; field(lat, lon, Math.sqrt(a) * .6, Math.sqrt(a) * .4); });
  return o;
}
/** single things on a grid: masts, oil pumps, flares */
export function singles(e) {
  const o = [], R = rule(e.tree), reach = e.size / 1000;
  const grid = (d, seed, f) => cells(e.lat, e.lon, reach, d, (i, j, w) => { const h = hash(i, j, seed), lat = (j + .1 + .8 * U(h, 1)) * d, lon = (i + .1 + .8 * U(h, 2)) * w, km2 = d * w * Math.cos(lat * RAD) * KM * KM; f(h, lat, lon, km2); });
  const add = (t, kind, lat, lon, h) => { const p = own(e, lat, lon); if (p && !nearRoad(e, p[0], p[1], 8)) o.push({ t, kind, p, lat, lon, yaw: U(h, 9) * 6.283, h }); };
  grid(.05, 831, (h, lat, lon, km2) => { if (U(h, 3) < km2 / 45 * smooth(.3, 20, settled(e, lat, lon)) && land(e.tree, lat, lon)) add('mast', e.tree.pick('radio', e.tree.place(lat, lon), hash(h, 4)), lat, lon, h); });
  const oil = amount(e.tree, R, 'oil', e.lat, e.lon), flare = amount(e.tree, R, 'flare', e.lat, e.lon);
  if (oil) grid(.006, 833, (h, lat, lon, km2) => { if (U(h, 3) < oil * km2) add('pump', e.tree.kind('oil_pump'), lat, lon, h); });
  if (flare) grid(.05, 835, (h, lat, lon, km2) => { if (U(h, 3) < flare / 1000 * km2) add('flare', e.tree.kind('gas_flare'), lat, lon, h); });
  return o;
}
/** power stations: the large ones of the world from the table, and one by each large city. [{ t, kind, p, lat, lon, yaw, h (height), n (which) }] */
export function works(e) {
  const o = [], R = rule(e.tree), reach = e.size / 1000;
  const plant = (lat0, lon0, mw, type, h) => {
    if (km(e.lat, e.lon, lat0, lon0) > reach + 1.5) return; const cl = Math.cos(lat0 * RAD), turn = U(h, 1) * 6.283, c = Math.cos(turn), s = Math.sin(turn);
    const add = (id, x, y, sx = 1, yaw = turn) => { const E = x * c - y * s, N = x * s + y * c, lat = lat0 + N / 1000 / KM, lon = lon0 + E / 1000 / KM / cl, p = own(e, lat, lon); if (p) o.push({ t: 'works', kind: e.tree.kind(id), p, lat, lon, yaw, scale: sx }); };
    const units = clamp(Math.round(mw / 700), 1, 6), big = .7 + .3 * clamp(mw / 3000, 0, 1);
    for (let u = 0; u < units; u++) add(type === 'n' ? 'reactor' : type === 'g' ? 'gas_hall' : 'boiler_hall', (u - (units - 1) / 2) * 95, 0, big);
    if (type === 'c' || type === 'g' || type === 'o') for (let u = 0; u < Math.ceil(units / 2); u++) add(type === 'g' ? 'steel_stack' : 'tall_chimney', (u * 2 - (Math.ceil(units / 2) - 1)) * 80, -110, big);
    if ((type === 'c' || type === 'n') && U(h, 2) < R.cooling_share[type]) for (let u = 0; u < units; u++) add('cooling_tower', (u - (units - 1) / 2) * 130, 260, big);
    add('switchyard', 0, -280, 1); if (type === 'c') add('coal_pile', units * 60 + 180, -40, big); else if (type !== 'n') for (let u = 0; u < 3; u++) add('oil_tank', units * 50 + 110 + u * 55, 50, big);
  };
  for (const [i, s] of R.stations.entries()) if (Math.abs(s[0] - e.lat) < .3) plant(s[0], s[1], s[2], s[3], hash(i, 839));
  for (const q of e.cities) { if (q[3] < 2e5) continue; const n = Math.min(3, 1 + Math.floor(q[3] / 1.5e6)); for (let k = 0; k < n; k++) { const h = hash(Math.round(q[1] * 100), Math.round(q[2] * 100), k), r = (3 + 1.5 * Math.sqrt(q[3] / 1e6) + 4 * U(h, 1)), a = U(h, 2) * 6.283, lat = q[1] + r * Math.sin(a) / KM, lon = q[2] + r * Math.cos(a) / KM / Math.cos(q[1] * RAD); if (land(e.tree, lat, lon)) plant(lat, lon, 500 + 700 * U(h, 3), e.tree.value(R.city_fuel, e.tree.place(lat, lon)), h); } }
  return o;
}

/** what a piece knows, for the rules above, and what they give: worked out once, though claim() and far() or piece() both ask */
const known = c => c.energy_ ||= { T: c.T, tree: c.tree, F: c.F, lat: c.lat, lon: c.lon, size: c.size, cities: c.cities, main: c.main || c.mainRoads() }, once = (e, f) => (e.had ||= new Map()).get(f) || e.had.set(f, f(e)).get(f);
/** the ground under pylons, turbines, works and fields of panels: no house stands there, near or far */
export function claim(c) {
  const l = c.l ?? 14; if (l < 12 || !c.tree?.raw.energy_facts) return; const e = known(c), dry = p => c.F.at(p[0], p[1])[3] >= .5, hold = (p, rx, ry = rx) => c.hold(rect(p[0], p[1], 0, 2 * rx, 2 * ry));
  for (const s of once(e, pylons)) if (dry(s.p)) hold(s.p, s.L.wide * .45); for (const s of once(e, turbines)) if (!s.sea && dry(s.p)) hold(s.p, 9); for (const s of once(e, singles)) if (dry(s.p)) hold(s.p, 8);
  for (const s of once(e, works)) if (dry(s.p)) hold(s.p, s.kind.size_m[0] * s.scale * .6, s.kind.size_m[1] * s.scale * .6); if (l < 14) for (const s of panels(e, 80)) if (dry(s.p)) hold(s.p, 40);
}
// ---------------------------------------------------------------- from far: a few thin things each
const STEEL = rgb('#8b9093'), WHITE = rgb('#e8eaea'), RED = rgb('#b0362a'), CONCRETE = rgb('#b9b5aa'), PV = rgb('#1c2a45'), BRICK = rgb('#8d6a58'), HALL = rgb('#a3a7a8'), BLACK = rgb('#26241f');
export function far(c) {
  if (c.l < 10 || c.l > 14 || !c.T.objects?.raw.energy_facts) return; const { T, F, thin, l } = c, near = l === 14;
  const e = known(c), W = c.grid.W, dry = p => W[c.of(p[0], p[1])] > .5;
  const put = (shape, p, yaw, w, d, h, a, b, lift, rank, reach, seed = 0) => { const q = F.at(p[0], p[1]); thin.put(shape, q, yaw, w, d, h, a, b, { from: near ? from(reach) : 0, lift: lift + Math.max(0, -q[3]), rank, seed }); };
  if (l >= 11) for (const s of once(e, pylons)) { if (!dry(s.p)) continue; const { L } = s, col = L.kind.parts.paint === 'red_white' ? RED : L.kind.parts.form === 'wood' ? BRICK : STEEL, rank = .25 + .5 * U(hash(s.k, Math.round(s.lat * 1e4)), 1);
    put(SHAPE.line, s.p, 0, L.wide * .2, L.wide * .2, L.H, col, col, 0, rank, 1600); if (l >= 12) put(SHAPE.box, s.p, s.yaw + Math.PI / 2, L.wide, .7, .9, col, col, L.H * .84, rank + .05, 1600); }
  for (const s of once(e, turbines)) { if (!s.sea && !dry(s.p)) continue; const P = s.kind.parts, H = P.hub_m, R = P.rotor_m / 2, rank = .02 + .2 * U(s.phase + Math.round(s.lat * 1e4), 2), axis = s.yaw + Math.PI / 2;
    const thick = l === 14 ? .045 : .075; /* a mast thinner than a pixel fades into the haze, and a park must not */ put(SHAPE.line, s.p, 0, H * thick, H * thick, H, WHITE, WHITE, 0, rank, 1600); put(SHAPE.line, s.p, 0, R * thick, R * thick, R, WHITE, WHITE, H, rank, 1600);
    if (l >= 11) for (const d of [-1, 1]) for (const [a, z] of [[.24, -.14], [.62, -.36]]) put(SHAPE.box, [s.p[0] + Math.cos(axis) * d * a * R, s.p[1] + Math.sin(axis) * d * a * R], axis, R * .4, 1.2, R * .07, WHITE, WHITE, H + z * R, rank + .3, 1600); }
  for (const s of once(e, works)) { const k = s.kind, [w, d, h] = k.size_m.map(v => v * s.scale), id = k.id; if (!dry(s.p)) continue;
    if (id === 'cooling_tower') { for (const [wide, z0, z1] of [[.82, 0, .45], [.56, .45, .87], [.63, .87, 1]]) for (const turn of [0, .785]) put(SHAPE.line, s.p, turn, w * wide, d * wide, h * (z1 - z0), CONCRETE, CONCRETE, h * z0, .01, 1600); } /* two boxes turned by an eighth read as round */
    else if (id === 'tall_chimney' || id === 'steel_stack') { put(SHAPE.line, s.p, 0, w, d, h, id === 'steel_stack' ? STEEL : CONCRETE, CONCRETE, 0, .01, 1600); if (id === 'tall_chimney') put(SHAPE.line, s.p, 0, w * 1.05, d * 1.05, h * .08, RED, RED, h * .88, .02, 1600); }
    else if (l >= 11) { if (id === 'reactor') { put(SHAPE.line, s.p, 0, w, d, h * .72, CONCRETE, CONCRETE, 0, .05, 1600); put(SHAPE.dome, s.p, 0, w, d, h * .28, CONCRETE, CONCRETE, h * .72, .05, 1600); } else put(id === 'coal_pile' ? SHAPE.hip : SHAPE.box, s.p, s.yaw, w, d, id === 'switchyard' ? 5 : h, id === 'coal_pile' ? BLACK : HALL, id === 'coal_pile' ? BLACK : id === 'boiler_hall' ? BRICK : HALL, 0, .1, 1600); } }
  if (l >= 11) for (const s of once(e, singles)) { if (!dry(s.p) || s.t === 'pump') continue; const H = s.kind.size_m[2], red = s.kind.parts?.paint === 'red_white';
    put(SHAPE.line, s.p, 0, s.kind.size_m[0] * .5, s.kind.size_m[0] * .5, H, red ? RED : STEEL, STEEL, 0, .35, 950); if (red) put(SHAPE.line, s.p, 0, s.kind.size_m[0] * .52, s.kind.size_m[0] * .52, H * .2, WHITE, WHITE, H * .6, .4, 950); }
  if (l >= 11) { const step = l === 11 ? 160 : 80; for (const s of panels(e, step)) if (dry(s.p)) put(SHAPE.box, s.p, 0, step * .92, step * .84, 2.2, PV, PV, 0, .3 + .5 * U(Math.round(s.lat * 1e5), Math.round(s.lon * 1e5)), 950); }
}

// ---------------------------------------------------------------- near: the shapes themselves, standing on their own ground
export function piece(c) {
  if (!c.tree?.raw.energy_facts) return; const { F } = c, e = known(c);
  const stand = (id, p, yaw, sx = 1, sy = 1, sz = 1, col = 0xffffff, sea = false) => { const q = F.at(p[0], p[1]); if (q[3] < .5 && !sea) return null; if (q[3] < 0) for (let k = 0; k < 3; k++) q[k] -= F.up[k] * q[3]; c.props.put(id, q, yaw, sx, sy, sz, col); return q; };
  for (const s of once(e, pylons)) {
    const { L } = s, P = L.kind.parts, H = Math.round(L.H), w = +L.wide.toFixed(1); stand(`pylon|${P.form}|${H}|${w}|${P.paint || 'grey'}`, s.p, s.yaw);
    if (!s.q) continue; const a = F.at(s.p[0], s.p[1]), b = F.at(s.q[0], s.q[1]), dx = s.q[0] - s.p[0], dy = s.q[1] - s.p[1], len = Math.hypot(dx, dy); if (len < 10 || a[3] < -.5 && b[3] < -.5) continue;
    const slope = ((b[0] - a[0]) * F.up[0] + (b[1] - a[1]) * F.up[1] + (b[2] - a[2]) * F.up[2]) / len, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], yaw = Math.atan2(dy, dx);
    c.props.put(`span|${P.form}|${H}|${w}`, mid, lean(yaw, slope), len, 1, 1, 0xffffff);
  }
  for (const s of once(e, turbines)) { const P = s.kind.parts; stand(`turbine|${P.hub_m}|${P.rotor_m}|${s.phase}|${P.tower || 'tube'}`, s.p, s.yaw, 1, 1, 1, 0xffffff, s.sea); }
  for (const s of once(e, works)) { const k = s.kind, z = +s.scale.toFixed(2); stand(`${k.shape}|${k.parts?.form || ''}`, s.p, s.yaw, z, z, z); }
  for (const s of once(e, singles)) { const k = s.kind; stand(k.shape === 'radio' ? `radio|${k.parts.form}|${k.size_m[2]}|${k.parts.paint || 'grey'}` : k.shape + '|', s.p, s.yaw); }
  for (const s of panels(e, 24)) if (c.veg(...gxy(F, s.p)).urb < .3 && stand('pvrow|', s.p, s.yaw)) c.hold(rect(s.p[0], s.p[1], 0, 24, 24));
}
/** steps of the piece's grid, inside it */
export const gxy = (F, p) => { const g = F.inv(p[0], p[1]); return [clamp(g[0] * 2, 0, 127.9), clamp(g[1] * 2, 0, 127.9)]; };
/** a yaw that also tilts what it turns by `slope` along its x: PROP_VS of shaders/street.js takes it apart (the code of vehicles) */
export const lean = (yaw, slope) => { const a = clamp(Math.round(slope / .002), -239, 239); if (!a) return yaw; const t = (yaw / 6.283185307 % 1 + 1) % 1; return 1000 + Math.round(t * 512) % 512 + 512 * (a + 240 + 481 * 30); };

// ---------------------------------------------------------------- shapes. x forward (along a line, into the wind), z up
const ST = '#8b9093', WH = '#e6e9e9', RD = '#b23a2c', CN = '#b8b3a6', DK = '#4a4d50', INS = '#43605a';
/** cross-arms of each pylon form: [height as part of H, half width as part of the whole width / 2] */
export const ARMS = { donau: [[.74, 1], [.88, .68]], flat: [[.9, 1]], barrel: [[.66, .8], [.78, 1], [.9, .72]], delta: [[.86, 1]], wood: [[.9, 1]], mono: [[.7, 1], [.82, .9], [.94, .8]], japan: [[.6, 1], [.72, 1], [.84, 1]], ryumka: [[.86, 1]], vee: [[.93, 1]], narrow: [[.8, .9], [.93, .8]] };
/** where the conductors hang: [y, z] */
export const wiresOf = (form, H, w) => { const o = []; for (const [z, s] of ARMS[form]) { const y = s * w / 2; if (form === 'flat' || form === 'delta' || form === 'ryumka' || form === 'wood' || form === 'vee') o.push([-y, z * H - 1.6], [0, z * H - 1.6], [y, z * H - 1.6]); else o.push([-y, z * H - 1.4], [y, z * H - 1.4]); } if (form !== 'wood') o.push([0, H + .2]); return o; };
const rod = (m, a, b, r, col, mat, n = 3) => m.rod(a, b, r, r, n, col, mat, false);
/** a tapering lattice shaft: four legs, a zigzag on every face */
function lattice(m, z0, z1, w0, w1, n, col, mat, r = .14) { for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n, u = w0 + (w1 - w0) * i / n, v = w0 + (w1 - w0) * (i + 1) / n, f = i & 1 ? -1 : 1, C = Array.isArray(col) ? col[i % col.length] : col;
  for (const s of [-1, 1]) for (const t of [-1, 1]) rod(m, [s * u, t * u, a], [s * v, t * v, b], r, C, mat); for (const s of [-1, 1]) { rod(m, [-f * u, s * u, a], [f * v, s * v, b], r * .55, C, mat); rod(m, [s * u, -f * u, a], [s * v, f * v, b], r * .55, C, mat); } } }
/** shapes that no kind names itself, and the kind they belong to */
export const kinds = { span: 'plant' };
export const shapes = {
  pylon: (M, face, form, H, w, paint) => { H = +H; w = +w; const m = new M.Mesh(), col = paint === 'red_white' ? [RD, RD, WH, WH] : ST, mat = M.METAL, b = H * .1;
    if (form === 'wood') { for (const y of [-w * .3, w * .3]) m.rod([0, y, -.5], [0, y, H], .2, .14, 5, '#5b4636', M.PLAIN, false); m.box(-.12, .12, -w / 2, w / 2, H * .9, H * .9 + .25, '#5b4636'); }
    else if (form === 'mono') { m.rod([0, 0, -.5], [0, 0, H], H * .022, H * .008, 8, '#9a9ea0', mat); for (const [z, s] of ARMS.mono) rod(m, [0, -s * w / 2, z * H], [0, s * w / 2, z * H], .14, ST, mat, 4); }
    else { if (form === 'ryumka' || form === 'delta') { lattice(m, 0, H * .62, b, b * .28, 5, col, mat); for (const s of [-1, 1]) for (const x of [-.6, .6]) rod(m, [x, s * b * .28, H * .62], [x, s * w * .3, H * .86], .13, col[0], mat); if (form === 'delta') for (const s of [-1, 1]) rod(m, [0, s * w * .3, H * .86], [0, s * w * .22, H], .12, ST, mat); }
      else if (form === 'vee') { for (const s of [-1, 1]) { rod(m, [0, 0, 0], [0, s * w * .36, H * .93], .24, ST, mat); for (const x of [-1, 1]) rod(m, [x * H * .28, s * w * .8, 0], [0, s * w * .36, H * .93], .05, DK, mat); } }
      else lattice(m, 0, H, form === 'narrow' || form === 'japan' ? b * .7 : b, H * .016, form === 'japan' ? 9 : 7, col, mat);
      for (const [z, s] of ARMS[form]) { const y = s * w / 2, Z = z * H, C = paint === 'red_white' ? RD : ST; for (const t of [-1, 1]) { rod(m, [0, t * y, Z], [0, 0, Z + H * .045], .09, C, mat); rod(m, [0, t * y, Z], [0, 0, Z], .11, C, mat); } } }
    for (const [y, z] of wiresOf(form, H, w)) if (z < H - .5) rod(m, [0, y, z], [0, y, z + 1.4], .09, INS, M.PLAIN);
    return m.done(); },
  /** wires from one pylon to the next: thin prisms whose corners lie across the line only, because the instance stretches x to the length of the span */
  span: (M, face, form, H, w) => { H = +H; const m = new M.Mesh(), sag = form === 'wood' ? 1.5 : H * .16; for (const [y, z] of wiresOf(form, H, +w)) for (let i = 0; i < 6; i++) { const at = (t, k) => [t - .5, y + [.06, -.03, -.03][k], z - 4 * sag * t * (1 - t) * (z > H ? .7 : 1) + [0, .052, -.052][k]]; for (let k = 0; k < 3; k++) { const n = (k + 1) % 3, q = [at(i / 6, k), at((i + 1) / 6, k), at((i + 1) / 6, n), at(i / 6, n)]; m.quad(...q, '#3c3f42', M.METAL); m.quad(q[3], q[2], q[1], q[0], '#3c3f42', M.METAL); } } return m.done(); },
  turbine: (M, face, hub, rotor, phase, tower) => { const H = +hub, R = rotor / 2, m = new M.Mesh();
    if (tower === 'lattice') lattice(m, 0, H - 1.5, H * .09, 1, 9, ST, M.METAL, .12); else m.rod([0, 0, -1], [0, 0, H - 1.5], H * .028, H * .017, 12, WH, M.PLAIN, false);
    m.box(-R * .09, R * .055, -R * .03, R * .03, H - R * .03, H + R * .035, WH); m.rod([R * .055, 0, H], [R * .09, 0, H], R * .025, R * .006, 8, WH);
    for (let k = 0; k < 3; k++) { const a = (k * 120 + 30 * phase) * D, u = [0, Math.sin(a), Math.cos(a)], v = [0, Math.cos(a), -Math.sin(a)], x = R * .07, P = (r, s) => [x, u[1] * r * R + v[1] * s * R, H + u[2] * r * R + v[2] * s * R], out = [[.03, -.012], [.22, -.03], [1, -.006]], back = [[.03, .014], [.22, .055], [1, .006]]; for (let i = 0; i < 2; i++) { const q = [P(...out[i]), P(...out[i + 1]), P(...back[i + 1]), P(...back[i])]; m.quad(...q, WH); m.quad(...q.slice().reverse().map(p => [p[0] - .15, p[1], p[2]]), WH); } }
    return m.done(); },
  radio: (M, face, form, H, paint) => { H = +H; const m = new M.Mesh(), col = paint === 'red_white' ? [RD, WH] : ST;
    if (form === 'monopole') { m.rod([0, 0, -.3], [0, 0, H], .42, .24, 8, '#9a9ea0', M.METAL); for (let k = 0; k < 3; k++) { const a = k * 2.094; for (const z of [H - 2.4, H - 5.4]) m.box(Math.cos(a) * .8 - .18, Math.cos(a) * .8 + .18, Math.sin(a) * .8 - .18, Math.sin(a) * .8 + .18, z, z + 2, '#d6d8d6'); } }
    else { const g = form === 'guyed', w = g ? .7 : H * .06; lattice(m, 0, H, w, g ? .7 : .6, g ? 18 : 10, col, M.METAL, g ? .08 : .1); if (g) for (let k = 0; k < 3; k++) { const a = k * 2.094 + .5; for (const z of [.45, .9]) rod(m, [Math.cos(a) * H * .45 * z, Math.sin(a) * H * .45 * z, 0], [0, 0, H * z], .04, DK, M.METAL); }
      for (let k = 0; k < 3; k++) { const a = k * 2.094; m.box(Math.cos(a) * 1.1 - .2, Math.cos(a) * 1.1 + .2, Math.sin(a) * 1.1 - .2, Math.sin(a) * 1.1 + .2, H * .9, H * .9 + 2.2, '#d6d8d6'); } m.rod([0, 0, H], [0, 0, H + 4], .08, .03, 4, ST, M.METAL); }
    return m.done(); },
  smokestack: (M, face, form) => { const m = new M.Mesh(); if (form === 'steel') { for (const x of [-7, 7]) { m.rod([x, 0, -.5], [x, 0, 60], 3.2, 3, 14, '#8f9496', M.METAL); m.rod([x, 0, 60], [x, 0, 62], 3.3, 3.3, 14, DK); } return m.done(); } const H = 200, r = z => 9 - 4.5 * z / H; for (const [a, b, c] of [[-1, 140, CN], [140, 155, RD], [155, 170, WH], [170, 185, RD], [185, H, WH]]) m.rod([0, 0, a], [0, 0, b], r(a), r(b), 16, c, M.PLAIN, b === H); m.rod([0, 0, H - .4], [0, 0, H + .1], 3.9, 3.9, 16, DK); return m.done(); },
  cooling: M => { const m = new M.Mesh(), P = [[0, 46], [20, 39], [45, 32], [70, 27.5], [90, 26], [110, 27.5], [120, 29]], n = 20; for (let i = 1; i < P.length; i++) m.rod([0, 0, P[i - 1][0] + (i === 1 ? 6 : 0)], [0, 0, P[i][0]], P[i - 1][1] - (i === 1 ? 2 : 0), P[i][1], n, CN, M.PLAIN, false); for (let k = 0; k < n; k++) { const a = k / n * 6.283, b = a + .157; rod(m, [46 * Math.cos(a), 46 * Math.sin(a), 0], [44 * Math.cos(b), 44 * Math.sin(b), 6], .6, CN); } m.rod([0, 0, 112], [0, 0, 112.5], 27.5, 27.5, n, '#6d6a62'); return m.done(50); },
  hall: (M, face, form) => { const m = new M.Mesh();
    if (form === 'reactor') { m.rod([0, 0, -1], [0, 0, 42], 22, 22, 24, '#c2beb2', M.PLAIN, false); for (let i = 0; i < 4; i++) { const a = i * D * 22, b = (i + 1) * D * 22; m.rod([0, 0, 42 + 17 * Math.sin(a)], [0, 0, 42 + 17 * Math.sin(b)], 22 * Math.cos(a), Math.max(.3, 22 * Math.cos(b)), 24, '#c2beb2', M.PLAIN, false); } m.box(-42, -20, -22, 22, -1, 22, '#a7a9a6'); }
    else if (form === 'gas') { m.box(-30, 20, -14, 14, -1, 20, '#b4b9bb', M.METAL); m.box(20, 34, -8, 8, -1, 26, '#7f8588', M.METAL); for (let i = 0; i < 5; i++) m.box(-28 + i * 9, -22 + i * 9, -10, 10, 20, 22.5, DK); }
    else { m.box(-38, 38, -45, 10, -1, 70, '#9a8a7d'); m.box(-38, 38, 10, 45, -1, 30, '#a9adae', M.METAL); for (let i = 0; i < 5; i++) { m.box(-34 + i * 15, -26 + i * 15, -40, 5, 70, 73, DK); m.box(-38 + i * 16, -36 + i * 16, 45.1, 45.3, 6, 24, '#3b4650', M.GLASS); } m.box(-40, 40, -46, 11, 69, 71, '#8a8e90'); }
    return m.done(30); },
  yard: (M, face, form) => { const m = new M.Mesh();
    if (form === 'coal') { for (const y of [-24, 24]) { const a = [-55, y - 20, 0], b = [55, y - 20, 0], c = [55, y + 20, 0], d = [-55, y + 20, 0], p = [-32, y, 14], q = [32, y, 14]; m.quad(a, b, q, p, '#211f1d'); m.quad(c, d, p, q, '#262421'); m.tri(b, c, q, '#1d1b19'); m.tri(d, a, p, '#1d1b19'); } rod(m, [-60, 0, 2], [60, 0, 20], .9, '#8a7f4a', M.METAL, 4); return m.done(20); }
    if (form === 'tank') { m.rod([0, 0, -.5], [0, 0, 16], 20, 20, 24, '#d5d3ca', M.METAL, false); m.rod([0, 0, 16], [0, 0, 18], 20, .5, 24, '#c6c4bc', M.METAL, false); return m.done(30); }
    for (let i = -3; i <= 3; i++) { const x = i * 11; for (const y of [-22, 22]) rod(m, [x, y, 0], [x, y, 12], .18, ST, M.METAL, 4); rod(m, [x, -22, 12], [x, 22, 12], .14, ST, M.METAL); for (const y of [-12, 0, 12]) { m.rod([x + 3, y, 0], [x + 3, y, 4.5], .25, .12, 6, '#6c5a4c'); if (!(i & 1)) m.box(x + 4, x + 7, y - 2, y + 2, 0, 3.2, '#7d858a', M.METAL); } } for (const y of [-12, 0, 12]) rod(m, [-33, y, 7], [33, y, 7], .06, DK, M.METAL); return m.done(30); },
  pvrow: M => { const m = new M.Mesh(); for (const y of [-8, 0, 8]) { m.quad([-11, y - 1.7, .8], [11, y - 1.7, .8], [11, y + 1.7, 2.7], [-11, y + 1.7, 2.7], '#111b30', M.GLASS); m.quad([-11, y + 1.7, 2.65], [11, y + 1.7, 2.65], [11, y - 1.7, .75], [-11, y - 1.7, .75], '#7a7f84'); for (const x of [-8, 0, 8]) rod(m, [x, y, -.2], [x, y, 1.7], .07, ST, M.METAL); } return m.done(); },
  pumpjack: M => { const m = new M.Mesh(), C = '#35393c'; m.box(-4, 4, -1.4, 1.4, -.3, .4, '#8d897e'); for (const s of [-1, 1]) { rod(m, [-1.2, s, .3], [0, s * .2, 5], .16, C, M.METAL, 4); rod(m, [1.2, s, .3], [0, s * .2, 5], .16, C, M.METAL, 4); } m.box(-3.6, 3.6, -.25, .25, 4.9, 5.4, C); m.box(3.4, 4.4, -.3, .3, 3.8, 5.9, '#a5402c'); rod(m, [4.1, 0, .4], [4.1, 0, 3.8], .06, ST, M.METAL); m.box(-3.6, -2, -.9, .9, .4, 2, C); m.box(-3.4, -1.8, -1.1, 1.1, 1.4, 2.6, '#a5402c'); rod(m, [-3, 0, 2.2], [-3.2, 0, 5], .1, C, M.METAL); return m.done(30); },
  flare: M => { const m = new M.Mesh(); m.rod([0, 0, -.3], [0, 0, 22], .45, .35, 8, '#77706a', M.METAL); for (let k = 0; k < 3; k++) { const a = k * 2.094; rod(m, [Math.cos(a) * 9, Math.sin(a) * 9, 0], [0, 0, 18], .04, DK, M.METAL); } m.rod([0, 0, 22], [1.4, 0, 25], .6, 1.5, 7, '#ff8a20', M.PLAIN, false); m.rod([1.4, 0, 25], [3.8, 0, 29], 1.5, .1, 7, '#ffb43a', M.PLAIN, false); return m.done(); },
};
export const reach = { pylon: 1600, span: 650, turbine: 1600, radio: 950, smokestack: 1600, cooling: 1600, hall: 1600, yard: 950, pvrow: 950, pumpjack: 600, flare: 950 };
export const samples = ['pylon|donau|42|20|grey', 'pylon|barrel|45|18|grey', 'pylon|japan|55|14|red_white', 'pylon|ryumka|36|18|grey', 'pylon|delta|40|22|grey', 'pylon|wood|18|9|grey', 'turbine|80|90|0|tube', 'turbine|40|40|1|lattice', 'radio|guyed|150|red_white', 'radio|monopole|32|grey', 'cooling|', 'smokestack|chimney'];
export function check(raw, need) {
  const R = raw.energy_facts?.rules; if (!need(R, 'energy: energy_facts.rules')) return; for (const id in raw) if (!raw[id].group && raw[id].parts?.form && raw[id].parts.span) need(ARMS[raw[id].parts.form], `energy ${id}: pylon form`);
  for (const k of ['wind_parks', 'solar_parks', 'stations']) for (const s of R[k]) need(Math.abs(s[0]) <= 72 && Math.abs(s[1]) <= 180 && s[2] > 0, `energy ${k}: ${s}`); for (const s of R.stations) need('cgno'.includes(s[3]), `energy stations: fuel ${s}`);
}
