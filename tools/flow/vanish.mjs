// Does a house that has been seen stay on the screen? Runs the choosing code of the app without graphics: the real Planet, Far, the list of near houses
// of plants.js, Homes.stand and cells.seen, with a stand-in for the graphics card and for the workers, along camera paths over real pieces of ground.
// For each house it says in which pictures it should be there but has no form, has two, or goes back and forth.
//   node tools/flow/vanish.mjs [path ...]     SRC=folder with another web/src (to compare), CACHE=folder for the built pieces, AT="lat,lon"
// What it cannot see: the far shader's queries for hidden directions, the pictures of trees, street things (they have no far form to hand over to).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { serialize, deserialize } from 'node:v8'; import { pathToFileURL, fileURLToPath } from 'node:url'; import { resolve, join } from 'node:path';
const SRC = resolve(process.env.SRC || fileURLToPath(new URL('../../web/src', import.meta.url))), mod = f => import(pathToFileURL(join(SRC, f)).href);
const M = await mod('math.js'), { Planet } = await mod('planet.js'), { Far } = await mod('far.js'), { Plants } = await mod('plants.js'), { Homes } = await mod('homes.js'), { seen, Horizon } = await mod('cells.js'), { walls, small } = await mod('form.js'), { read, RECORD } = await mod('thin.js');
const { sub, add, dot, norm, cross, scale, len } = M, RAD = Math.PI / 180;
const [LA, LO] = (process.env.AT || '48.86,2.33').split(',').map(Number), CACHE = process.env.CACHE || '/tmp/vanish', REAL = { 12: 1500, 13: 1600, 14: 1300 } /* metres from the middle within which pieces of that level are built for real */;
mkdirSync(CACHE, { recursive: true });
/** the time of the pictures: the choosing code asks performance.now() */
let T = 1000; globalThis.performance.now = () => T;
const gl = new Proxy({}, { get: (o, k) => k === 'getParameter' ? () => 4096 : /^[A-Z_0-9]+$/.test(k) ? 1 : () => ({}) });
// ---- pieces
/** as a worker hands them over: each array in a buffer of its own */
const own = o => ArrayBuffer.isView(o) ? o.slice() : o && typeof o === 'object' ? (Array.isArray(o) ? o.map(own) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, own(v)]))) : o;
let builder = null; const at = (f, l, x, y) => { const S = 2 / (1 << l); return M.faceDir(f, -1 + (x + .5) * S, -1 + (y + .5) * S); };
const C0 = M.toECEF(LA, LO, 35), U0 = M.normal(LA, LO), HIGH = 35, near = (f, l, x, y) => REAL[l] && len(sub(M.place(at(f, l, x, y), HIGH), C0)) < REAL[l];
async function real(f, l, x, y) {
  const file = join(CACHE, `${LA}_${LO}_${f}_${l}_${x}_${y}.v8`); try { return own(deserialize(readFileSync(file))); } catch { /* not built yet */ }
  builder ||= await (async () => { (await import('../../web/src/form.js')).small(true); return import('../dev/town-piece.mjs'); })(); const g = M.toGeo(M.place(at(f, l, x, y), 0)), r = await builder.piece(g.lat, g.lon, l);
  const o = { center: r.center, radius: r.radius, minH: r.minH, maxH: r.maxH, minD: r.minD, pos: r.pos, t1: r.t1, far: r.far || null, build: r.build ? { count: r.build.count, small: r.build.small } : null, scatter: r.scatter || null, kit: r.kit };
  writeFileSync(file, serialize(o)); return own(o);
}
/** ground with nothing on it, for every piece far from the town */
const FLAT = new Map(), flat = (f, l, x, y) => { const S = 2 / (1 << l), c = M.place(at(f, l, x, y), HIGH), pos = new Float32Array(65 * 65 * 4); let r = 0; for (let j = 0; j <= 64; j += 1) for (let i = 0; i <= 64; i++) { const o = (j * 65 + i) * 4, p = sub(M.place(M.faceDir(f, -1 + (x + i / 64) * S, -1 + (y + j / 64) * S), HIGH), c); pos[o] = p[0]; pos[o + 1] = p[1]; pos[o + 2] = p[2]; pos[o + 3] = 100; r = Math.max(r, len(p)); } return { center: c, radius: r, minH: HIGH - 1, maxH: HIGH + 1, minD: 1, pos, t1: l >= 14 ? FLAT.t1 ||= new Uint8Array(257 * 257 * 4) : null, far: null, build: null, scatter: null }; };
const made = new Map(), piece = async (f, l, x, y) => { const k = `${f}/${l}/${x}/${y}`; let p = made.get(k); if (!p) made.set(k, p = near(f, l, x, y) ? await real(f, l, x, y) : flat(f, l, x, y)); return { ...p, ms: 20, far: p.far && { ...p.far }, build: p.build && { ...p.build }, scatter: p.scatter }; };
// ---- the camera, as engine.js makes it
const ENG = { wide: 1920, high: 1080, fov: 45 * RAD };
function camera(v) {
  const n = M.normal(v.lat, v.lon), E = M.enu(v.lat, v.lon), h = v.heading * RAD, F = add(scale(E.n, Math.cos(h)), E.e, Math.sin(h)), R0 = add(scale(E.e, Math.cos(h)), E.n, -Math.sin(h)); let pos, fwd, up;
  if (v.walk) { const p = (v.pitch || 0) * RAD; pos = M.place(n, HIGH + 1.75); fwd = add(scale(F, Math.cos(p)), E.u, Math.sin(p)); up = add(scale(E.u, Math.cos(p)), F, -Math.sin(p)); }
  else { const t = v.tilt * RAD, o = add(scale(E.u, Math.cos(t)), F, -Math.sin(t)); pos = add(M.place(n, HIGH), o, v.range); fwd = scale(o, -1); up = add(scale(F, Math.cos(t)), E.u, Math.sin(t)); }
  const G = M.toGeo(pos), asp = ENG.wide / ENG.high, tf = Math.tan(ENG.fov / 2), right = cross(fwd, up), P = []; for (const [a, b] of [[right, asp], [scale(right, -1), asp], [up, 1], [scale(up, -1), 1]]) P.push(norm(add(scale(fwd, tf * b), a, 1))); P.push(fwd);
  return { pos, fwd, up, right, tf, asp, planes: P, focal: ENG.high / (2 * tf), height: Math.max(1.5, G.h - HIGH), alt: G.h, lat: G.lat, lon: G.lon, n: M.normal(G.lat, G.lon) };
}
// ---- the app
const PLANTS = { mesh: 120, far: 3400, cast: 1700, grass: 55, density: 1, cell: 128, houses: 2.5e6 }, PLANET = { pool: 832, maxLevel: 16, stride: 1 }, Q = { uploads: 10, detail: 285, shadow: () => 0, trees: 3200 }, THIN = { rows: 2048, most: 260000, reach: 1.6 };
function app() {
  const planet = new Planet(gl, PLANET), jobs = [], workers = [0, 1, 2, 3].map(() => ({ load: 0, postMessage: m => { if (m.id) jobs.push([workers[m.w ?? 0], m]); } })); workers.forEach(w => { w.postMessage = m => { if (m.id) jobs.push([w, m]); }; });
  planet.workers = workers; planet.hands = 4;
  const far = new Far(gl, null, planet, THIN), page = new Map(), add0 = far.add.bind(far); far.add = (n, r) => { add0(n, r); if (n.thin) { n.thin.pages.forEach((p, i) => page.set(p, { n, i })); n.rec = r.data; } };
  planet.onScatter = n => { const b = n.build; n.patch = {}; if (b?.small) { const m = b.small, B = m.basis; n.patch.real = { m: { tiles: m.tiles, at: m.at, unit: m.unit }, walls: walls(m), E: [...B.subarray(0, 3)], N: [...B.subarray(3, 6)], up: [...B.subarray(6, 9)], kit: n.kit, houses: b.count }; n.build = null; } };
  const plants = Object.assign(Object.create(Plants.prototype), { planet, opt: PLANTS, stamp: 0, about: 0, queue: [], sp: {}, defs: new Proxy({}, { get: () => ({ form: 'tuft', height_m: [0, 0] }) }), cells: { field: new Map(), shrub: new Map() }, street: { gather() {} }, work() {}, around() {}, kind: () => ({}) });
  const homes = Object.assign(Object.create(Homes.prototype), { gl, street: { doors: () => new Float32Array(12) }, piece: {}, table: new Float32Array(1 << 14), doors: new Float32Array(48), stats: {} });
  return { planet, far, page, plants, homes, jobs, horizon: new Horizon(), frame: 0 };
}
/** one picture. Gives the camera and what was chosen */
async function picture(A, view, perFrame = 3) {
  T += 1000 / 60; const cam = camera(view), { planet, far, plants, homes, jobs } = A; planet.update(cam, Q, false); for (let k = 0; k < perFrame && jobs.length; k++) { const [w, m] = jobs.shift(), c = await piece(m.f, m.l, m.x, m.y); planet.receive(w, { id: m.id, chunk: c }); }
  far.pix = 1 / cam.focal; const pl = cam.height < PLANTS.far * 1.2 /* engine.js */; far.gather(cam.pos, !!pl); planet.draw(cam.pos, () => true);
  let V = [], L = []; if (pl) { plants.gather(cam.pos, cam.n, null, cam); homes.stand(plants.active || [], cam.pos); L = homes.list; V = seen(L, cam.planes, A.horizon); }
  return { cam, pl, V, L };
}
// ---- the houses: every one that the thin version of a piece of level 13 holds, near the middle
const townAt = async () => {
  const H = [], q = M.dirFace(M.normal(LA, LO)), S = 1 << 13, x0 = (q[1] + 1) / 2 * S | 0, y0 = (q[2] + 1) / 2 * S | 0;
  for (let y = y0 - 2; y <= y0 + 2; y++) for (let x = x0 - 2; x <= x0 + 2; x++) { if (!near(q[0], 13, x, y)) continue; const p = await real(q[0], 13, x, y); if (!p.far) continue; const B = p.far.basis, E = [B[0], B[1], B[2]], N = [B[3], B[4], B[5]], U = [B[6], B[7], B[8]];
    for (let i = 0; i < p.far.data.length / RECORD; i++) { const r = read(p.far, i); if (!(r.shape < 3 && r.from === 0 && r.w > 3 && r.d > 3 && r.h > 2.5)) continue; const g = add(add(add(p.center, E, r.e), N, r.n), U, r.z); if (len(sub(g, C0)) > 900) continue; const gg = M.toGeo(g), d = M.dirFace(M.normal(gg.lat, gg.lon)) /* pieces are addressed by the upright, not by the line to the middle of the Earth */, at = l => `${d[0]}/${l}/${(d[1] + 1) / 2 * (1 << l) | 0}/${(d[2] + 1) / 2 * (1 << l) | 0}`; H.push({ p: g, h: r.h, w: Math.max(r.w, r.d), e: r.e, n: r.n, i, a13: `${q[0]}/13/${x}/${y}`, a12: at(12), a14: at(14), seed: r.seed, U: U, had: false, lack: 0, run: 0, gaps: [], last: null, back: 0 }); } }
  const G = await wallGrid(); // the two levels do not build quite the same houses: only those that stand in both are things that can lose their form
  const both = H.filter(h => { const [x, y] = local(h.p), r = h.w * .5 + 1.5; for (let X = Math.floor((x - r) / BIN); X <= Math.floor((x + r) / BIN); X++) for (let Y = Math.floor((y - r) / BIN); Y <= Math.floor((y + r) / BIN); Y++) for (const [a, b, c, d] of G.get(X * 4096 + Y) || []) { const ex = c - a, ey = d - b, t = Math.min(1, Math.max(0, ((x - a) * ex + (y - b) * ey) / (ex * ex + ey * ey || 1))); if (Math.hypot(x - a - ex * t, y - b - ey * t) < r) return true; } return false; }); both.farOnly = H.length - both.length;
  return both;
};
const key = n => `${n.f}/${n.l}/${n.x}/${n.y}`;
/** is the thin record i of piece a drawn by this row of the piece table? The rules of shaders/far.js */
function thinShows(far, k, i, rec) {
  const T_ = far.table, o = k * 32, go = T_[o + 15], age = T_[o + 23]; const seed = (rec[i * 4 + 2] >>> 25) / 127, id = (i % 128 * .7548777 + seed * 3.17) % 1;
  if (age < 0 ? id < -age : id > age) return 'fading';
  if (T_[o + 27] > .5) { const half = T_[o + 3], R0 = rec[i * 4], e = ((R0 & 65535) / 65535 * 2 - 1) * half, n = ((R0 >>> 16) / 65535 * 2 - 1) * half, gx = T_[o + 16] * e + T_[o + 17] * n + T_[o + 20], gy = T_[o + 18] * e + T_[o + 19] * n + T_[o + 21]; if (gx < T_[o + 24] || gy < T_[o + 25] || gx >= T_[o + 24] + T_[o + 26] || gy >= T_[o + 25] + T_[o + 26]) return 'clipped'; }
  return go < .5 ? 'growing' : true;
}
/** which forms has each house in this picture */
function forms(A, P, H) {
  const { far, page, planet } = A, rows = new Map(); // piece -> rows of the table that draw it
  for (let g = 0; g < far.n; g++) { const p = far.pages[g * 4], k = far.pages[g * 4 + 1], count = far.pages[g * 4 + 2], q = page.get(p); if (!q) continue; let l = rows.get(key(q.n)); if (!l) rows.set(key(q.n), l = []); l.push([k, q.i * 128, count, q.n]); }
  const stand = new Map(); P.L.forEach((h, j) => { h.j = j; }); const tiles = new Map(); for (const v of P.V) for (let t = v.t; t < (v.to ?? v.t + 1); t++) tiles.set(v.n * 4096 + t, 1);
  const by14 = new Map(); for (const n of planet.ready) if (n.l === 14 && n.patch?.real) by14.set(key(n), n);
  const active = new Set(P.pl ? (A.plants.active || []).map(key) : []), L = new Map(P.L.map((h, j) => [h, j]));
  for (const h of H) {
    let real = false, why = '';
    const n = by14.get(h.a14); if (!P.pl) why = 'near houses off (high up)'; else if (!n) why = 'level 14 not loaded'; else if (!active.has(h.a14)) why = 'level 14 not on the near list'; else { const R = n.patch.real, j = L.get(R); if (j === undefined) why = 'more than PIECES'; else { const m = R.m, rel = sub(h.p, n.c), x = dot(rel, R.E), y = dot(rel, R.N), K = m.tiles; let any = false; for (let k = 0, t = 0; k < K.length; k += 8, t++) if (Math.abs(x - K[k + 1]) <= K[k + 4] && Math.abs(y - K[k + 2]) <= K[k + 5]) { any = true; if (tiles.has(j * 4096 + t)) { real = true; break; } } if (!real) why = any ? 'tile left out by the view test' : 'no tile holds it'; } }
    let thin = false, row = false, part = ''; for (const [k, base, count, a] of rows.get(h.a13) || []) { const i = h.i - base; if (i < 0 || i >= count) continue; const s = thinShows(far, k, h.i, a.rec); if (s === true) thin = true; else part = s; }
    if (!thin && !rows.get(h.a13)) part = planet.ready.size && [...planet.ready].some(n => key(n) === h.a13) ? 'level 13 loaded, not listed' : 'level 13 not loaded';
    if (!thin) for (const [k, base, count, a] of rows.get(h.a12) || []) { const o = k * 32, age = far.table[o + 23]; if (age >= .5 || age <= -.5) row = true; if (age < 0 && age > -.5) row = true; } // rows of houses of level 12 stand in: not one by one
    h.now = { real, thin, row, why, part: part || (thin ? '' : 'level 13 not in any row') };
  }
}
// ---- is a house hidden behind walls? (only asked for those that have no form)
const E0 = M.enu(LA, LO), local = p => { const r = sub(p, C0); return [dot(r, E0.e), dot(r, E0.n), dot(r, E0.u)]; };
let grid = null; const BIN = 40;
async function wallGrid() {
  if (grid) return grid; grid = new Map(); const q = M.dirFace(M.normal(LA, LO)), S = 1 << 14, x0 = (q[1] + 1) / 2 * S | 0, y0 = (q[2] + 1) / 2 * S | 0;
  for (let y = y0 - 4; y <= y0 + 4; y++) for (let x = x0 - 4; x <= x0 + 4; x++) { if (!near(q[0], 14, x, y)) continue; const p = await real(q[0], 14, x, y); if (!p.build) continue; const W = walls(p.build.small), B = p.build.small.basis, E = [...B.subarray(0, 3)], N = [...B.subarray(3, 6)], U = [...B.subarray(6, 9)], v = W.v;
    for (let i = 0; i < v.length; i += 5) { const P = (e, n, z) => local(add(add(add(p.center, E, e), N, n), U, z)), a = P(v[i], v[i + 1], v[i + 4]), b = P(v[i + 2], v[i + 3], v[i + 4]), w = [a[0], a[1], b[0], b[1], Math.max(a[2], b[2])]; for (let X = Math.floor(Math.min(a[0], b[0]) / BIN); X <= Math.floor(Math.max(a[0], b[0]) / BIN); X++) for (let Y = Math.floor(Math.min(a[1], b[1]) / BIN); Y <= Math.floor(Math.max(a[1], b[1]) / BIN); Y++) { const k = X * 4096 + Y; (grid.get(k) || grid.set(k, []).get(k)).push(w); } } }
  return grid;
}
/** does the line from a to b pass through a wall? */
function blocked(G, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), steps = Math.ceil(d / (BIN / 2)), done = new Set();
  for (let s = 0; s <= steps; s++) { const t = s / steps, k = Math.floor((a[0] + dx * t) / BIN) * 4096 + Math.floor((a[1] + dy * t) / BIN); if (done.has(k)) continue; done.add(k); for (const w of G.get(k) || []) { const ex = w[2] - w[0], ey = w[3] - w[1], c = dx * ey - dy * ex; if (Math.abs(c) < 1e-9) continue; const u = ((w[0] - a[0]) * ey - (w[1] - a[1]) * ex) / c, v = ((w[0] - a[0]) * dy - (w[1] - a[1]) * dx) / c; if (u > .002 && u < .97 && v >= 0 && v <= 1 && a[2] + (b[2] - a[2]) * u < w[4]) return true; } }
  return false;
}
async function hidden(cam, h) { const G = await wallGrid(), a = local(cam.pos), b = local(add(h.p, h.U, h.h)), r = h.w * .4; return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([x, y]) => blocked(G, a, [b[0] + x, b[1] + y, b[2]])); }
const inView = (cam, h) => { const r = sub(add(h.p, h.U, h.h / 2), cam.pos); return len(r) < 6000 && cam.planes.every(p => dot(p, r) > 0); };
// ---- paths
const walk = (lat, lon, heading, pitch = 0) => ({ lat, lon, heading, pitch, walk: true }), fly = (lat, lon, heading, range, tilt) => ({ lat, lon, heading, range, tilt, walk: false });
const metres = (dn, de) => [LA + dn / 111200, LO + de / (111200 * Math.cos(LA * RAD))];
export const PATHS = {
  /** running down a street, turning a little */
  street: { n: 420, at: i => walk(...metres(i * .25, i * .06), 20 + 25 * Math.sin(i / 90)) },
  /** standing and looking all round in two seconds */
  turn: { n: 240, at: i => walk(...metres(0, 0), i * 3) },
  /** 200 m up, 250 m/s */
  low: { n: 300, at: i => fly(...metres(-600 + i * 4.2, 0), 0, 260, 75) },
  /** from the street out until 9 km and back */
  zoom: { n: 600, at: i => fly(...metres(0, 0), 0, Math.exp(Math.log(150) + Math.log(9000 / 150) * (i < 300 ? i / 300 : (600 - i) / 300)), 50) },
  /** pieces loaded low down, then a jump 1.5 km away and back */
  jump: { n: 360, at: i => i < 90 || i > 240 ? fly(...metres(0, 0), 0, 500, 60) : fly(...metres(900, 700), 40, 700, 60) },
  /** the whole look from above: up to 4 km and above, where the near houses are switched off */
  high: { n: 360, at: i => fly(...metres(0, 0), i * .3, 2500 + i * 12, 20) },
};
/** run one path: settle where it starts, then every picture */
export async function run(name, H, { settle = 260 } = {}) {
  const P_ = PATHS[name], A = app(); for (const h of H) Object.assign(h, { had: false, lack: 0, last: null, back: 0, twice: 0, since: -99 });
  for (let i = 0; i < settle; i++) await picture(A, P_.at(0), 8);
  const S = { name, pictures: P_.n, houses: H.length, asked: 0, lack: 0, lackHouses: new Set(), gaps: 0, short: 0, twice: 0, flips: 0, faint: 0, row: 0, causes: new Map() };
  for (let i = 0; i < P_.n; i++) { const P = await picture(A, P_.at(i), 3); forms(A, P, H);
    for (const h of H) { const s = h.now, form = s.real ? 'real' : s.thin ? 'thin' : s.row ? 'row' : null; if (!inView(P.cam, h)) { h.run = 0; h.last = null; continue; } if (form) { if (h.last && form !== h.last && i - h.since < 45 && form === h.prev) S.flips++; if (form !== h.last) { h.prev = h.last; h.since = i; } h.last = form; if (s.real && s.thin) S.twice++; if (form === 'row') S.row++; S.asked++; if (h.lack && h.run) { S.gaps++; if (h.run < 30) S.short++; } h.run = 0; h.had = true; continue; }
        if (!h.had || await hidden(P.cam, h)) continue; S.asked++; S.lack++; h.lack++; h.run++; S.lackHouses.add(h); const why = `${s.why} + ${s.part}`; S.causes.set(why, (S.causes.get(why) || 0) + 1); } }
  S.lackHouses = S.lackHouses.size; return S;
}
export async function houses() { return townAt(); }
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const t0 = Date.now(), H = await townAt(); console.log(`${H.length} houses within 900 m of ${LA}, ${LO} that stand on both levels (${H.farOnly} more only in the far one) (${((Date.now() - t0) / 1000).toFixed(0)} s), code from ${SRC}`);
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PATHS); const all = [];
  for (const n of names) { const s = await run(n, H); all.push(s); console.log(`\n${n}: ${s.pictures} pictures, ${s.asked} house-pictures in view that had been shown; ${s.lack} without any form (${(100 * s.lack / Math.max(1, s.asked)).toFixed(2)} %) of ${s.lackHouses} houses; came back ${s.gaps} times (${s.short} after less than half a second), real-thin-real ${s.flips}, two forms ${s.twice}, only as a row ${s.row}`); for (const [why, k] of [...s.causes].sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log(`   ${String(k).padStart(7)}  ${why}`); }
  console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(0);
}
