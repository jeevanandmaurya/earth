// The flat map: its pieces are worked out by the chunk workers from the same facts that the world grows from, so map and world always agree. draw() runs in a worker, LAYERS serves the page too.
import { clamp, RAD, DEG } from './math.js'; import { Society } from './society.js';
const M = 111320;
/** What the map can show over the land. key: [group, title, unit, from, to, how: lin | log | cat, colours, where from]. value() below gives the numbers */
export const LAYERS = {
  people: ['People', 'People per km²', '', 1, 50000, 'log', 'heat', 'GHSL 2020, European Commission'],
  built: ['People', 'Ground under roofs', '%', 0, 50, 'lin', 'heat', 'GHSL 2020; the towns grow from this'],
  high: ['People', 'Mean height of buildings', 'm', 3, 40, 'log', 'heat', 'GHSL 2020'],
  work: ['People', 'Workplaces, share of buildings', '%', 0, 80, 'lin', 'heat', 'GHSL 2020'],
  built_when: ['People', 'Built around', 'year', 1970, 2020, 'lin', 'cool', 'GHSL 2025'],
  income: ['Economy', 'Income per person', '$ a year', 1000, 100000, 'log', 'green', 'World Bank'],
  farm: ['Economy', 'Jobs in farming', '%', 0, 80, 'lin', 'green', 'World Bank'],
  industry: ['Economy', 'Jobs in industry', '%', 5, 45, 'lin', 'heat', 'World Bank'],
  services: ['Economy', 'Jobs in services', '%', 10, 85, 'lin', 'cool', 'World Bank'],
  jobless: ['Economy', 'Without work', '%', 0, 25, 'lin', 'heat', 'World Bank'],
  kwh: ['Economy', 'Electricity per person', 'kWh a year', 50, 20000, 'log', 'heat', 'World Bank'],
  cars: ['Economy', 'Cars per 1000 people', '', 2, 900, 'log', 'cool', 'Eurostat, Wikipedia; partly estimated'],
  two: ['Economy', 'Motorcycles per 1000 people', '', 1, 700, 'log', 'heat', 'Eurostat, DHS; partly estimated'],
  joined: ['Homes', 'Houses wall to wall', '%', 0, 90, 'lin', 'heat', 'worked out from people, height, age and country'],
  storeys: ['Homes', 'Floors of the usual building', '', 1, 12, 'log', 'heat', 'worked out from people, height, age and country'],
  home: ['Homes', 'People in a household', '', 1.8, 8, 'lin', 'green', 'United Nations, DHS, Eurostat'],
  slum: ['Homes', 'Townspeople in slums', '%', 0, 80, 'lin', 'heat', 'World Bank'],
  urban: ['Society', 'Living in towns', '%', 10, 100, 'lin', 'cool', 'World Bank'],
  young: ['Society', 'Younger than 15', '%', 10, 50, 'lin', 'green', 'World Bank'],
  old: ['Society', 'Older than 64', '%', 1, 30, 'lin', 'cool', 'World Bank'],
  births: ['Society', 'Children per woman', '', .8, 6.5, 'lin', 'heat', 'World Bank'],
  faith: ['Society', 'Largest belief', '', 0, 10, 'cat', 'faith', 'World Factbook'],
  height: ['Nature', 'Height of the land', 'm', 0, 6000, 'lin', 'land', 'the ground of this world'],
  relief: ['Nature', 'Steepness of the land', 'm', 10, 2500, 'log', 'land', 'the ground of this world'],
  temp: ['Nature', 'Temperature this month', '°C', -40, 40, 'lin', 'temp', 'ERA-Interim 2005, ECMWF'],
  swing: ['Nature', 'Between winter and summer', '°C', 0, 60, 'lin', 'cool', 'ERA-Interim 2005, ECMWF'],
  trees: ['Nature', 'Trees the climate can carry', '%', 0, 100, 'lin', 'green', 'climate and plant rules'],
  climate: ['Nature', 'Climate', '', 0, 30, 'cat', 'climate', 'Köppen-Geiger map, Rubel and others'] };
const RAMP = { heat: [[13, 8, 60], [96, 14, 126], [190, 45, 104], [243, 107, 60], [253, 186, 68], [252, 253, 191]], cool: [[24, 28, 84], [36, 84, 144], [32, 140, 141], [74, 190, 120], [180, 222, 60], [253, 240, 120]], green: [[120, 60, 26], [196, 140, 66], [238, 222, 160], [150, 200, 130], [44, 140, 90], [6, 80, 60]], land: [[34, 94, 72], [118, 150, 88], [206, 190, 122], [168, 118, 78], [130, 104, 96], [250, 250, 250]], temp: [[104, 60, 160], [48, 96, 200], [120, 196, 226], [240, 240, 190], [244, 160, 70], [178, 24, 36]] };
/** 0..1 on the scale of a layer, NaN: nothing known */
export const place = ([, , , lo, hi, how], v) => v === v ? how === 'log' ? clamp(Math.log(Math.max(v, 1e-9) / lo) / Math.log(hi / lo), 0, 1) : clamp((v - lo) / (hi - lo), 0, 1) : NaN;
/** the beliefs of society.yaml with their colours */
export const FAITH = [['Christian', [74, 128, 196]], ['Muslim', [52, 148, 92]], ['Hindu', [232, 146, 48]], ['Buddhist', [214, 178, 60]], ['Jewish', [120, 180, 214]], ['Sikh', [196, 98, 52]], ['Folk', [168, 104, 160]], ['No religion', [140, 146, 152]]];
const belief = s => { const v = [s.cath + s.prot + s.orth + s.chri, s.musl, s.hind, s.budd, s.jewi, s.sikh, s.folk, s.none]; return v.indexOf(Math.max(...v)) + 1; };
const GROUPS = { A: [36, 120, 70], B: [222, 184, 104], C: [120, 176, 84], D: [96, 134, 190], E: [214, 226, 236] };
export function colour(L, v, codes) { if (L[6] === 'faith') return FAITH[Math.round(v) - 1]?.[1] || [90, 90, 90]; if (L[5] === 'cat') { const c = codes?.[Math.round(v) - 1] || 'E', g = GROUPS[c[0]] || GROUPS.E, k = 1 - ((c.charCodeAt(1) || 0) % 5) * .05 - ((c.charCodeAt(2) || 0) % 4) * .05; return g.map(x => x * k); } const t = place(L, v), R = RAMP[L[6]], u = t * (R.length - 1), i = Math.min(R.length - 2, Math.floor(u)), f = u - i; return R[i].map((c, k) => c + (R[i + 1][k] - c) * f); }

/** facts of a point that need no map tile. T: Terrain, W: World (world.js) or null */
export function value(T, W, key, lat, lon, month, lived, far = 0) {
  const b = T.base;
  switch (key) {
    case 'height': return b.height(lat, lon); case 'relief': return b.reliefAt(lat, lon); case 'temp': return b.temperature(lat, lon, month); case 'swing': { let a = 99, c = -99; for (let m = .5; m < 12; m += 1) { const t = b.temperature(lat, lon, m); a = Math.min(a, t); c = Math.max(c, t); } return c - a; }
    case 'climate': return b.kg[b.idx(lat, lon)] || NaN; case 'trees': return T.cover[b.kg[b.idx(lat, lon)]] * 100;
    case 'built': return lived ? lived.roofs(lat, lon) * 100 : NaN;
    case 'people': return W ? T.known('people', lat, lon, far) : NaN; case 'high': return W ? T.known('height', lat, lon, far) || NaN : NaN; case 'work': return W && W.get('height', lat, lon, far) ? W.get('work', lat, lon, far) * 100 : NaN; case 'built_when': return W ? W.get('decade', lat, lon, far) || NaN : NaN;
    case 'joined': case 'storeys': { const p = W && T.folk(lat, lon, lived ? lived.roofs(lat, lon) : 0); return p && p.dens >= 1 ? key === 'joined' ? p.mix.joined * 100 : p.high ? p.high / 3.05 : p.mix.storeys : NaN; }
    default: { const S = T.society ||= new Society(T.tree.spheres.anthroposphere), o = S.of[S.code(T.kits.iso(lat, lon))]; return !o ? NaN : key === 'faith' ? belief(o) : o[key]; }
  }
}
/** the point of the map at x, y of piece z/X/Y (Mercator, 0..1 across a piece) */
export const geo = (z, X, Y) => { const n = 2 ** z; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * Y / n))) * DEG, X / n * 360 - 180]; };
export const flat = (z, lat, lon) => { const n = 2 ** z, s = Math.sin(clamp(lat, -85.05, 85.05) * RAD); return [(lon + 180) / 360 * n, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
const N = 256, HEAT = 128;
/** the numbers of a layer over one piece: 128 x 128, NaN where nothing is known or water lies */
export async function warm(q, e) {
  const { z, x, y, layer } = q, { T, W } = e, o = new Float32Array(HEAT * HEAT), [la0, lo0] = geo(z, x, y), [la1, lo1] = geo(z, x + 1, y + 1), lat = (la0 + la1) / 2, lon = (lo0 + lo1) / 2, km = Math.hypot(la0 - la1, (lo1 - lo0) * Math.cos(lat * RAD)) * M / 2000; let lived = null;
  if (layer === 'built' && e.towns && T.epoch.people > 0 && z > 5) lived = await e.towns.around(lat, lon, km + .3, false).catch(() => null);
  const far = W ? Math.min(9, Math.max(0, Math.floor(Math.log2(Math.abs(lo1 - lo0) / HEAT * 32768 / 360) + .01))) : 0; /* the grid of world.bin that fits */ for (let j = 0, p = 0; j < HEAT; j++) { if (j % 16 === 15) await e.turn(); for (let i = 0; i < HEAT; i++, p++) { const [la, lo] = geo(z, x + (i + .5) / HEAT, y + (j + .5) / HEAT), h = T.base.height(la, lo), s = T.sampleAt(la, lo, null), l = s.level === 0 ? T.epoch.sea_level_m : s.level; o[p] = l > -30000 && h < l - 2 ? NaN : value(T, W, layer, la, lo, q.month, lived, far); } }
  return { heat: o };
}
/** one piece. q: { z, x, y }. e: what the worker has: { T, W, tile(tx, ty), roads, towns, city, turn } -> { px: land and water, 256 x 256, lines: [[kind, width in metres, x, y, ...]], homes: [x, y, ...] four corners each } in 1/8 of a pixel */
export async function draw(q, e) {
  const { z, x, y } = q, { T } = e, G = (i, j) => geo(z, x + i / N, y + j / N), [la0, lo0] = G(0, 0), [la1, lo1] = G(N, N), lat = (la0 + la1) / 2, lon = (lo0 + lo1) / 2, mpp = (lo1 - lo0) / N * M * Math.cos(lat * RAD), tiles = new Map(), fine = z > 5;
  if (fine) { const jobs = []; for (let b = Math.floor((90 - la0) / 7.5); b <= Math.min(23, Math.floor((90 - la1) / 7.5)); b++) for (let a = Math.floor((lo0 + 180) / 7.5); a <= Math.floor((lo1 + 180 - 1e-9) / 7.5); a++) for (const [c, d] of [[0, 0], ...(z > 9 ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [])]) { const k = (a + c + 48) % 48 + '_' + clamp(b + d, 0, 23); if (!tiles.has(k)) { tiles.set(k, null); jobs.push(e.tile((a + c + 48) % 48, clamp(b + d, 0, 23)).then(t => tiles.set(k, t))); } } await Promise.all(jobs); await e.turn(); const look = (a, b) => tiles.get(a + '_' + b) || null; for (const t of tiles.values()) if (t) t.look = look; }
  const at = (la, lo) => fine ? tiles.get(clamp((lo + 180) / 7.5 | 0, 0, 47) + '_' + clamp((90 - la) / 7.5 | 0, 0, 23)) || null : null, H = new Float32Array((N + 1) * (N + 1)), wet = new Uint8Array((N + 1) * (N + 1)), sea = T.epoch.sea_level_m, px = new Uint8ClampedArray(N * N * 4);
  for (let j = 0, o = 0; j <= N; j++) { if (j % 64 === 63) await e.turn(); if (j % 32 === 0 && fine) { const look = (a, b) => tiles.get(a + '_' + b) || null; for (const t of tiles.values()) if (t) t.look = look; } for (let i = 0; i <= N; i++, o++) { const [la, lo] = G(i, j), t = at(la, lo), h = H[o] = (t || T.base).height(la, lo), s = T.sampleAt(la, lo, t), l = s.level === 0 ? sea : s.level; wet[o] = l > -30000 && h < l ? 1 + Math.min(200, Math.sqrt((l - h) / 4)) : 0; } }
  const land = z < 8 ? new Uint16Array((N + 1) * (N + 1)) : null; if (land) for (let j = 0, o = 0; j <= N; j++) for (let i = 0; i <= N; i++, o++) land[o] = wet[o] ? 0 : T.kits.spot(...G(i, j)); // borders
  const steep = clamp(2.2 / Math.sqrt(mpp / 100 + .35), .06, 2.4); // far out the land is shown steeper than it is, or it would look flat
  for (let j = 0, o = 0, p = 0; j < N; j++, o++) for (let i = 0; i < N; i++, o++, p += 4) {
    const w = wet[o]; if (z < 8 && !w) { const a = land[o]; if (a !== land[o + 1] && !wet[o + 1] || a !== land[o + N + 1] && !wet[o + N + 1]) { px[p] = 176; px[p + 1] = 170; px[p + 2] = 150; px[p + 3] = 255; continue; } } if (w) { const k = Math.min(1, w / 26); px[p] = 36 - 20 * k; px[p + 1] = 78 - 42 * k; px[p + 2] = 104 - 50 * k; px[p + 3] = 255; continue; }
    const dx = (H[o + 1] - H[o]) / mpp * steep * 4, dy = (H[o + N + 1] - H[o]) / mpp * steep * 4, s = clamp((1 + .55 * dx + .75 * dy) / Math.sqrt(1 + dx * dx + dy * dy), .35, 1.7), up = clamp(H[o] / 4500, 0, 1), c = 54 + 26 * up; px[p] = c * s; px[p + 1] = (c + 6 - 3 * up) * s; px[p + 2] = (c + 7 + 2 * up) * s; px[p + 3] = 255; }
  let lived = null, town = null; const km = Math.hypot(la0 - la1, (lo1 - lo0) * Math.cos(lat * RAD)) * M / 2000; if (e.towns && T.epoch.people > 0 && z > 12) { lived = await e.towns.around(lat, lon, km + .3, true, false).catch(() => null); if (lived) town = await e.city.view(lived, lat, lon, km, true); }
  const lines = [], homes = [], P = (la, lo) => { const [a, b] = flat(z, la, lo); return [Math.round((a - x) * N * 8), Math.round((b - y) * N * 8)]; }, put = (kind, w, pts) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const o = [kind, w]; let u = 1e9, v = 1e9; for (let i = 0; i < pts.length; i++) { const [X, Y] = pts[i]; if (Math.abs(X - u) + Math.abs(Y - v) < 5 && i < pts.length - 1) continue; u = X; v = Y; o.push(X, Y); a = Math.min(a, X); b = Math.min(b, Y); c = Math.max(c, X); d = Math.max(d, Y); } const m = 160; if (c > -m && d > -m && a < N * 8 + m && b < N * 8 + m && o.length > 5) lines.push(o); };
  if (fine) for (const [k, t] of tiles) { if (!t) continue; const [tx, ty] = k.split('_').map(Number), pt = (p, i) => P(90 - (ty + p[i + 1]) * 7.5, (tx + p[i]) * 7.5 - 180); for (const r of t.rivers) { if (r.w < mpp * (z > 11 ? .05 : .22)) continue; const o = []; for (let i = 0; i < r.p.length; i += 2) o.push(pt(r.p, i)); put('river', r.w, o); } if (z > 9) for (const r of t.roads) { if (!r.rail) continue; const o = []; for (let i = 0; i < r.p.length; i += 2) o.push(pt(r.p, i)); put('rail', 6, o); } }
  if (z > 5 && T.epoch.people > 0) { const S = 1.875, most = z < 7 ? 0 : z < 8 ? 1 : z < 10 ? 2 : 4, jobs = []; for (let b = Math.floor((90 - la0) / S); b <= Math.min(95, Math.floor((90 - la1) / S)); b++) for (let a = Math.floor((lo0 + 180) / S); a <= Math.floor((lo1 + 180 - 1e-9) / S); a++) jobs.push((town?.C && town.cells.size ? Promise.resolve(town.cells.get(b * 192 + (a + 192) % 192) || []) : e.roads.cell((a + 192) % 192, b)).then(l => [a, b, l]).catch(() => null)); for (const c of await Promise.all(jobs)) { if (!c) continue; const [a, b, l] = c, X = (a >> 2) * 7.5 - 180, Y = 90 - (b >> 2) * 7.5; for (const r of l) { if (r.cl > most || r.tunnel && z > 13) continue; const o = []; for (let i = 0; i < r.p.length; i += 2) o.push(P(Y - r.p[i + 1] * 7.5, X + r.p[i] * 7.5)); put('road' + r.cl, r.w, o); } } }
  if (lived && z > 12) { const g = town; if (g) { const c = Math.cos(lat * RAD), box = [lo0, la1, lo1, la0], pad = z > 14 ? 30 / M : 0; await e.city.ready(g, { streets: box, homes: z > 14 ? [lo0 - pad / c, la1 - pad, lo1 + pad / c, la0 + pad] : null }, e.turn);
    for (const l of g.lines(box)) { if (l.cl < 5) continue; const o = []; for (let i = 0; i < l.p.length; i += 2) o.push(P(l.p[i], l.p[i + 1])); put('street', l.hw * 2, o); }
    if (z > 14) { g.c.now = g; g.c.blocks([lo0 - pad / c, la1 - pad, lo1 + pad / c, la0 + pad], (B, x0, y0, x1, y1, t) => { for (let j = Math.floor(y0 / 600); j <= Math.floor(Math.min(y1, B.H - 1e-6) / 600); j++) for (let i = Math.floor(x0 / 600); i <= Math.floor(Math.min(x1, B.W - 1e-6) / 600); i++) for (const h of g.c.lots(B, i, j)) { if (h.x < x0 || h.x > x1 || h.y < y0 || h.y > y1) continue; const C = Math.cos(h.a) * h.w / 2, S = Math.sin(h.a) * h.w / 2, D = -Math.sin(h.a) * h.d / 2, F = Math.cos(h.a) * h.d / 2, [u, v] = P(h.lat, h.lon + t), k = 8 / mpp; homes.push(u + (C + D) * k, v + (S + F) * k, u + (C - D) * k, v + (S - F) * k, u + (-C - D) * k, v + (-S - F) * k, u + (-C + D) * k, v + (-S + F) * k); } }); } } }
  return { px, lines, homes: Float32Array.from(homes) };
}
/** everything known about one point, for the box beside the map: { key: number } and the code of the country */
export async function about({ lat, lon, month }, e) { const o = {}, lived = e.towns ? await e.towns.around(lat, lon, 1, false).catch(() => null) : null, t = await e.tile(clamp((lon + 180) / 7.5 | 0, 0, 47), clamp((90 - lat) / 7.5 | 0, 0, 23)).catch(() => null); for (const k in LAYERS) o[k] = value(e.T, e.W, k, lat, lon, month, lived); if (t) { t.look = () => null; o.height = t.height(lat, lon); } return { v: o, iso: e.T.kits.iso(lat, lon), climate: e.T.tree.climate_index.codes[o.climate - 1] || '' }; }
