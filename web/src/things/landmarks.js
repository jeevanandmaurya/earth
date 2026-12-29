// The buildings a place is known by. Every settlement gets the ones its country, part of the country and size call for (data/objects/landmarks.yaml), chosen from the
// settlement alone, so every piece and level gets the same; they stand beside a street near its middle and houses keep off. The single famous ones of the world stand
// where they are (data/anthroposphere/famous.yaml). Near: meshes of the parts in lmparts.js; far: the largest of the same parts as thin records.
import { hash, meets, rect } from '../math.js'; import { rgb } from '../kit.js'; import { Town } from '../townplan.js';
import { mesh, thin, bounds } from './lmparts.js'; import { KINDS } from './lmkinds.js'; import { FAMOUS } from './lmfamous.js'; import { plots } from './grounds.js';
const M = 111195, RAD = Math.PI / 180, MECCA = [21.4225 * RAD, 39.826 * RAD];
/** people of a settlement by its size class (towns.js), and how sure even the smallest is to have a house of faith */
const M_ = 111195; const PEOPLE = [8, 30, 170, 550, 1700, 5500, 17000, 55000, 220000, 1e6], HAS = [0, .1, .55, .95, 1, 1, 1, 1, 1, 1];
/** famous ones that enclose or span: houses may stand in them */
const OPEN = new Set(['fort', 'arch_bridge', 'pylons', 'dam', 'wall_ruin', 'moai', 'henge']);
// ---------------------------------------------------------------- which buildings a settlement has
const faithOf = (tree, id) => { while (tree.raw[id].extends !== 'faith') id = tree.raw[id].extends; return id; };
const weighted = (list, r) => { let t = 0; for (const e of list) t += e[1]; r *= t; for (const e of list) if ((r -= e[1]) < 0) return e[0]; return list.length ? list[list.length - 1][0] : null; };
const PLANS = new WeakMap();
/** the buildings of settlement s ({lat, lon, size, kind}), tallest first: [{id, sd, W, L, H, sx, sz, wall, roof}] */
export function plan(tree, s) {
  let by = PLANS.get(tree); if (!by) PLANS.set(tree, by = new Map()); const key = s.lat * 1e7 + s.lon; let o = by.get(key); if (o) return o; o = [];
  if (by.size > 6000) by.clear(); by.set(key, o); const size = Math.min(9, s.size | 0); if (s.kind === 1) return o; // a named spot where nobody lives
  const h = hash(Math.round(s.lat * 1e5), Math.round(s.lon * 1e5), 4127), R = i => hash(h, i) / 4294967296, place = tree.place(s.lat, s.lon), faith = tree.kind('faith'), part = s.kind === 2;
  const make = (id, sd) => { const k = tree.kind(id), d = tree.differ(k, place, sd), [W, L, H] = k.size_m; o.push({ id, sd, W, L, H, sx: d.long, sz: d.high, wall: d.wall, roof: k.parts.roofs[+d.roof % k.parts.roofs.length], face: k.parts.face, tall: H * d.high }); };
  // houses of faith: how many people here, how many houses they keep; the first is one of the faith most hold
  const region = Object.values(faith.parts.regions).find(g => s.lon >= g.box[0] && s.lat >= g.box[1] && s.lon <= g.box[2] && s.lat <= g.box[3]);
  const per = region?.per ?? tree.value(faith.amount.per_10000, place), want = PEOPLE[size] * per / 1e4 * (size >= 7 ? .35 : size === 6 ? .6 : 1);
  let n = Math.min(size >= 8 ? 6 : 4, Math.floor(want + R(1))); if (!n && !part && R(2) < HAS[size] * tree.value(faith.parts.village, place)) n = 1;
  if (n) { const mix = region?.mix && Object.entries(region.mix), share = mix ? Object.entries(mix.reduce((t, [k, v]) => (t[faithOf(tree, k)] = (t[faithOf(tree, k)] || 0) + v, t), {})) : tree.shares('faith', place).map((e, i, l) => [e[0], e[1] - (i ? l[i - 1][1] : 0)]);
    const most = share.reduce((a, b) => b[1] > a[1] ? b : a, [null, 0])[0];
    for (let i = 0; i < n && most; i++) { const g = i ? weighted(share, R(10 + i)) : most;
      for (let t = 0; t < 8; t++) { const sd = hash(h, 300 + i, t), id = mix ? weighted(mix.filter(e => faithOf(tree, e[0]) === g), sd / 4294967296) : tree.pick(g, place, sd)?.id; if (!id) break; if (size < (tree.kind(id).parts.from_size || 0)) continue; make(id, hash(h, 400 + i)); break; } } }
  // of the state, travel, sport and works: by size
  let j = 0; for (const g of ['civic', 'sport', 'works', 'old']) for (const id of tree.leaves(g)) { j++; if (part && (id === 'town_hall' || id === 'station' || id === 'castle')) continue;
    const a = tree.kind(id).amount, many = Math.min(3, Math.floor(a.by_size[size] * tree.value(a.here, place) * (part ? .5 : 1) + R(40 + j))); for (let i = 0; i < many; i++) make(id, hash(h, 500 + j, i)); }
  return o;
}
// ---------------------------------------------------------------- where each stands
const FOOT = new Map();
/** the outline of a building round its own middle: corners for length x0..x1 and width y0..y1 */
function foot(b) { let f = FOOT.get(b.id); if (!f) { const [x0, x1, y0, y1] = bounds(KINDS[b.id](b.W, b.L, b.H, '#000000')); FOOT.set(b.id, f = [x0, x1, y0, y1]); } return [f[0] * b.sx, f[1] * b.sx, f[2], f[3]]; }
const turn = ([x0, x1, y0, y1], a, e, n, m = 0) => { const c = Math.cos(a), s = Math.sin(a); return [[x0 - m, y0 - m], [x1 + m, y0 - m], [x1 + m, y1 + m], [x0 - m, y1 + m]].map(([x, y]) => [e + x * c - y * s, n + x * s + y * c]); };
const facing = (face, s) => { if (face === 'east') return 0; if (face === 'south') return -Math.PI / 2; if (face !== 'mecca') return null; const la = s.lat * RAD, d = MECCA[1] - s.lon * RAD; return Math.PI / 2 - Math.atan2(Math.sin(d), Math.cos(la) * Math.tan(MECCA[0]) - Math.sin(la) * Math.cos(d)); };
/** the streets round a settlement as segments [e0, n0, e1, n1, half width], metres from its point */
function streets(city, s) {
  const out = [], cl = Math.cos(s.lat * RAD), E = lon => (lon - s.lon) * M * cl, N = lat => (lat - s.lat) * M, add = (e0, n0, e1, n1, hw) => { if (Math.min(Math.abs(e0), Math.abs(e1)) < 320 && Math.min(Math.abs(n0), Math.abs(n1)) < 320) out.push([e0, n0, e1, n1, hw]); };
  for (const r of city.lines([s.lon - .0004, s.lat - .0003, s.lon + .0004, s.lat + .0003])) for (let i = 0; i + 3 < r.p.length; i += 2) add(E(r.p[i + 1]), N(r.p[i]), E(r.p[i + 3]), N(r.p[i + 2]), r.hw);
  const C = city.c, [bx, by] = Town.at(s.lat, s.lon), B = C.town.block(bx, by), [x, y] = C.town.flat(B, s.lat, s.lon); // the real main roads, where they are loaded (levels 13 and 14)
  for (const r of C.main(B, x - 320, y - 320, x + 320, y + 320) || []) for (let i = 0; i + 3 < r.p.length; i += 2) { const la = k => B.lat0 - r.p[k] / M, lo = k => B.lon0 + r.p[k] / (M * B.cl); add(E(lo(i)), N(la(i + 1)), E(lo(i + 2)), N(la(i + 3)), 6); }
  return out;
}
const SITES = new WeakMap();
/** puts each building of a settlement beside a street near its middle: adds {e, n (metres from its point), yaw, box}. shut: () => outlines of ground with another use, metres from its point */
export function sites(city, s, list, shut) {
  const all = city?.c /* the town itself, not the view of one piece: pieces beside and below each other ask for the same ones */; let by = all && SITES.get(all); if (all && !by) SITES.set(all, by = new Map()); if (by?.size > 6000) by.clear(); const key = s.lat * 1e7 + s.lon; let o = by?.get(key); if (o) return o;
  const segs = city ? streets(city, s) : [], roads = segs.map(([a, b, c, d, hw]) => { const l = Math.hypot(c - a, d - b) || 1, u = -(d - b) / l * hw, v = (c - a) / l * hw; return { R: [[a + u, b + v], [c + u, d + v], [c - u, d - v], [a - u, b - v]], e: (a + c) / 2, n: (b + d) / 2, r: l / 2 + hw }; }), taken = shut ? shut() : [];
  const clear = (R, e, n, r) => !meets(taken, R) && !roads.some(q => Math.abs(q.e - e) < q.r + r && Math.abs(q.n - n) < q.r + r && meets([q.R], R));
  o = list.map((b, i) => {
    const f = foot(b), fixed = facing(b.face, s), r = Math.hypot(Math.max(-f[0], f[1]), Math.max(-f[2], f[3])), t = hash(b.sd, 7) / 4294967296 * 6.283, far = i ? (50 + 80 * Math.sqrt(i) * (.5 + hash(b.sd, 8) / 8589934592)) * (1 + Math.max(0, s.size - 4) * .12) : 0, ae = Math.cos(t) * far, an = Math.sin(t) * far;
    const near = segs.map(q => { const dx = q[2] - q[0], dy = q[3] - q[1], l = Math.hypot(dx, dy) || 1, u = Math.max(0, Math.min(l, ((ae - q[0]) * dx + (an - q[1]) * dy) / l)); return { q, u, l, dx: dx / l, dy: dy / l, d: Math.hypot(q[0] + dx / l * u - ae, q[1] + dy / l * u - an) }; }).filter(a => a.d < 140).sort((a, b) => a.d - b.d).slice(0, 8);
    for (const a of near) for (const step of [0, 1, -1, 2.2, -2.2]) { const u = a.u + step * r; if (u < 0 || u > a.l) continue; for (const side of [1, -1]) {
      const mx = -a.dy * side, my = a.dx * side, yaw = fixed ?? Math.atan2(-my, -mx); let ext = 0; for (const [x, y] of turn(f, yaw, 0, 0)) ext = Math.max(ext, -(x * mx + y * my));
      const k = a.q[4] + 2.5 + ext, e = a.q[0] + a.dx * u + mx * k, n = a.q[1] + a.dy * u + my * k, R = turn(f, yaw, e, n, 1); if (!clear(R, e, n, r + 2)) continue; taken.push(R); return { ...b, e, n, yaw, box: turn(f, yaw, e, n, 2.5), r }; } }
    const yaw = fixed ?? t; let e = ae, n = an; for (let k = 1; k < 12 && meets(taken, turn(f, yaw, e, n, 2)); k++) { e = ae + Math.cos(t + k * 2.4) * k * r * .7; n = an + Math.sin(t + k * 2.4) * k * r * .7; } // no street known: open ground
    taken.push(turn(f, yaw, e, n, 1)); return { ...b, e, n, yaw, box: turn(f, yaw, e, n, 2.5), r };
  });
  by?.set(key, o); return o;
}
// ---------------------------------------------------------------- the famous ones
const FAMED = new WeakMap();
const famous = T => { let l = FAMED.get(T); if (!l) FAMED.set(T, l = Object.entries(T.tree.spheres.anthroposphere?.famous || {}).filter(e => Array.isArray(e[1])).map(([id, [lat, lon, shape, h, a, b, yaw, col, p]]) => ({ id, lat, lon, shape, h, a, b, yaw: yaw * RAD, col, p: p || 0 }))); return l; };
/** those that reach into a piece, with their middle in its frame */
const famedNear = c => famous(c.T).filter(f => Math.abs(f.lat - c.F.lat) < .05 && Math.abs((f.lon - c.F.lon + 540) % 360 - 180) * Math.cos(f.lat * RAD) < .05).map(f => { const [e, n] = c.F.fromLL(f.lat, f.lon); return { ...f, e, n }; });
const famousId = f => `famous|${f.shape}|${f.h}|${f.a}|${f.b}|${f.col}${f.p ? '|' + f.p : ''}`;
const famousParts = f => FAMOUS[f.shape](f.h, f.a, f.b, f.col, f.p || undefined);
const covers = (near, e, n) => near.some(f => !OPEN.has(f.shape) && Math.hypot(e - f.e, n - f.n) < Math.min(250, Math.max(f.a, f.b) / 2) + 25);
/** A town is more than its named middle: every square of 450 m of built ground with no settlement of its own close by is a neighbourhood with its own houses of faith and
 *  schools. The squares are fixed to the world, so all pieces and levels see the same ones */
const SQUARE = 450 / M;
function neighbourhoods(c, half) {
  const o = [], L = c.lived; if (!L.town) return o; const cl = Math.cos(c.F.lat * RAD), j0 = Math.floor((c.F.lat - half / M) / SQUARE), j1 = Math.floor((c.F.lat + half / M) / SQUARE);
  for (let j = j0; j <= j1; j++) { const step = SQUARE / Math.max(.15, Math.cos((j + .5) * SQUARE * RAD)), x = half / M / cl; for (let i = Math.floor((c.F.lon - x) / step); i <= Math.floor((c.F.lon + x) / step); i++) {
    const h = hash(j, i, 4131), lat = (j + .25 + (h & 255) / 512) * SQUARE, lon = (i + .25 + (h >>> 8 & 255) / 512) * step, k = Math.cos(lat * RAD);
    if (!L.list.some(s => s.kind !== 1 && Math.hypot(s.lat - lat, (s.lon - lon) * k) * M < (s.size < 6 ? Math.max(400, (s.r || 0) * 1.5) : 300)) && L.town(lat, lon)) o.push({ lat, lon, size: 4, kind: 2, square: true });
  } }
  return o;
}
/** every building that may touch this piece, its middle in the piece's frame: f(b, e, n, box) */
function around(c, size, margin, f, want) {
  if (!c.lived?.list || !c.tree) return; const half = size / 2 + margin;
  for (const s of [...c.lived.list, ...neighbourhoods(c, half + 450)]) { const [e, n] = c.F.fromLL(s.lat, s.lon); if (Math.abs(e) > half + 450 || Math.abs(n) > half + 450) continue; let list = plan(c.tree, s); if (s.square) list = list.filter(b => b.id !== 'school'); /* those of a town have their own ground: grounds.js */ if (!list.some(want)) continue; const cl = Math.cos(s.lat * RAD), shut = () => plots(c.T, c.lived, s.lat, s.lon, 400).map(p => rect((p.lon - s.lon) * M * cl, (p.lat - s.lat) * M, p.yaw, p.w, p.d, 2));
    for (const b of sites(c.l < 13 ? null : c.city /* from ten kilometres off a few metres do not show, and planning the streets round every village takes long */, s, list, c.l < 13 ? null : shut)) if (want(b) && Math.abs(e + b.e) < half && Math.abs(n + b.n) < half) f(b, e + b.e, n + b.n, b.box.map(([x, y]) => [e + x, n + y])); }
}
/** outlines that no street of the grown town may cross: a famous building stands where it stands, m metres clear of it */
export const closed = (T, F, m = 6) => famedNear({ T, F }).filter(f => !OPEN.has(f.shape)).map(f => rect(f.e, f.n, f.yaw, f.a, f.b, m));
/** is a point inside an outline that has no dents? */
export const within = (R, e, n) => { let s = 0; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], k = Math.sign((b[0] - a[0]) * (n - a[1]) - (b[1] - a[1]) * (e - a[0])); if (k && s && k !== s) return false; s ||= k; } return true; };
/** the same outlines for a piece of ground size metres wide: (lat, lon) -> closed? null where none is near */
export function shutOff(T, lat, lon, size) {
  const c = Math.cos(lat * RAD) * M_, L = famous(T).filter(f => !OPEN.has(f.shape) && Math.abs(f.lat - lat) * M_ < size + f.a + f.b && Math.abs((f.lon - lon + 540) % 360 - 180) * c < size + f.a + f.b).map(f => ({ f, R: rect(0, 0, f.yaw, f.a, f.b, 6) }));
  return L.length ? (la, lo) => L.some(({ f, R }) => within(R, ((lo - f.lon + 540) % 360 - 180) * c, (la - f.lat) * M_)) : null;
}
/** the ground of the famous ones, near or far */
export function claim(c) { const l = c.l ?? 14, half = c.size / 2 + 200; if (l > 10 && c.people >= 1) for (const f of famedNear(c)) if (!OPEN.has(f.shape) && Math.abs(f.e) < half && Math.abs(f.n) < half) c.hold(rect(f.e, f.n, f.yaw, f.a, f.b, 3)); }
export function piece(c) {
  if (!(c.people >= 1)) return; const near = famedNear(c);
  for (const f of near) { if (c.F.own(f.e, f.n)) c.props.put(famousId(f), c.F.at(f.e, f.n), f.yaw, 1, 1, 1, 0xffffff); }
  around(c, c.size, 80, (b, e, n, R) => { if (covers(near, e, n)) return; c.hold(R); c.put(`${b.tall < 6 ? 'lmtiny' : b.tall < 13 ? 'lmlow' : 'lmtall'}|${b.id}|${b.W}|${b.L}|${b.H}|${b.roof}`, e, n, b.yaw, b.sx, 1, b.sz, parseInt(b.wall.slice(1), 16)); }, () => true);
}
// ---------------------------------------------------------------- far
const THIN = new Map();
const thinOf = (key, parts) => { let t = THIN.get(key); if (!t) THIN.set(key, t = thin(parts()).sort((a, b) => b[6] * (b[4] + b[5]) + b[3] * 2 - a[6] * (a[4] + a[5]) - a[3] * 2)); return t; };
function stand(c, parts, most, e, n, yaw, sx, sz, wall, rank) {
  const p = c.F.at(e, n); if (p[3] <= .5 && wall) return; const base = [p[0], p[1], p[2]], cs = Math.cos(yaw), sn = Math.sin(yaw), W = wall && rgb(wall);
  for (let i = 0; i < Math.min(most, parts.length); i++) { const [shape, x, y, z, w, d, h, roof, side, turned] = parts[i], u = x * sx * cs - y * sn, v = x * sx * sn + y * cs;
    c.thin.put(shape, [base[0] + c.F.e[0] * u + c.F.n[0] * v, base[1] + c.F.e[1] * u + c.F.n[1] * v, base[2] + c.F.n[2] * v], yaw + turned * Math.PI / 2, w * (turned ? 1 : sx), d * (turned ? sx : 1), h * sz, roof === 'w' ? W || [.6, .55, .45] : rgb(roof), side === 'w' ? W || [.6, .55, .45] : rgb(side), { lift: z * sz, rank }); }
}
/** from level 13 (2.4 km wide) to 10: what stands above the roofs. A church spire is what one sees of a village from 5 km away */
export function far(c) {
  if (c.l === 14 || !(c.people >= 1)) return; const tall = c.l === 13 ? 8 : c.l === 12 ? 14 : c.l === 11 ? 22 : 1e9, parts = c.l === 13 ? 9 : c.l === 12 ? 4 : 2, near = famedNear(c);
  for (const f of near) if (c.F.own(f.e, f.n) && (c.l > 10 || f.h >= 40 || f.a >= 120)) stand(c, thinOf(famousId(f), () => famousParts(f)), c.l === 13 ? 40 : c.l === 12 ? 24 : 10, f.e, f.n, f.yaw, 1, 1, null, .02);
  if (c.l < 11) return;
  around(c, c.size, c.l === 13 ? 80 : 0, (b, e, n, R) => { if (covers(near, e, n)) return; if (c.l > 11) c.hold(R); if (b.tall >= tall && c.F.own(e, n)) stand(c, thinOf(`${b.id}|${b.roof}`, () => KINDS[b.id](b.W, b.L, b.H, b.roof)), parts, e, n, b.yaw, b.sx, b.sz, b.wall, .15); }, b => c.l === 13 /* no house stands on the low ones either */ || b.tall >= tall);
}
// ---------------------------------------------------------------- near
const built = (MADE, parts) => mesh(new MADE.Mesh(), parts).done();
const kindMesh = (MADE, face, id, W, L, H, roof) => built(MADE, KINDS[id](+W, +L, +H, roof));
/** shapes that no kind names itself, and the kind they belong to */
export const kinds = { famous: 'landmark' };
export const shapes = { lmtiny: kindMesh, lmlow: kindMesh, lmtall: kindMesh, famous: (MADE, face, shape, h, a, b, col, p) => built(MADE, FAMOUS[shape](+h, +a, +b, col, p ? +p : undefined)) };
/** metres at which a thing is drawn: as far as pieces of level 14 are shown at all, so there is no gap before the thin ones begin */
export const reach = { lmtiny: 600, lmlow: 6000, lmtall: 7200, famous: 9000 };
/** for show.mjs: one of every kind (name, width, length, height, roof), then one of every famous shape */
export const samples = [...'village_church,11,28,30,#4a4e56 gothic_church,24,60,64,#4a4e56 onion_church,14,32,42,#9a5036 english_church,14,32,24,#5a5e66 nordic_church,11,24,30,#3f4248 italian_church,18,32,32,#9a5036 latin_church,20,40,26,#a8553a bellwall_chapel,7,14,10,#9a5036 wood_church,11,24,32,#4a4c50 brick_church,16,30,24,#4a4648 hall_church,14,26,14,#8a4a38 mission_church,9,22,10,#a4a8aa ethiopian_church,18,18,13,#a8acb0 onion_domes,16,24,34,#3a6a58 byzantine_church,12,17,13,#a8553a coptic_church,17,26,24,#c8a878 mosque_ottoman,20,27,32,#6a7078 mosque_mughal,18,26,18,#f2f0ea mosque_maghreb,20,26,26,#3f7a54 mosque_sahel,18,20,13,#a87a4c mosque_african,11,16,14,#a4a8aa mosque_gulf,22,28,28,#d8c8a8 mosque_indonesian,14,14,14,#a8543a mosque_levant,15,20,30,#4f7a5a mosque_persian,20,28,24,#2f8a9a mosque_chinese,14,26,14,#3f5a50 shikhara_temple,9,17,17,#a84832 gopuram_temple,20,34,24,#c86850 bengal_temple,8,8,10,#a8442e kerala_temple,18,26,11,#9a5036 road_shrine,3,3,4.5,#c84830 balinese_temple,18,24,14,#2a2622 gurdwara,18,22,18,#d9a93a thai_wat,24,36,22,#b8552a burmese_stupa,24,24,30,#d9a93a burmese_monastery,16,26,14,#8a4a30 chorten,7,7,9,#d9a93a tibetan_monastery,22,34,17,#d9a93a dagoba,14,14,15,#f4f2ec chinese_temple,16,28,12,#c89a3a pagoda,11,11,34,#4a4e50 japanese_temple,18,22,13,#4a4e54 shinto_shrine,7,16,7,#4a4e50 korean_temple,14,20,11,#3a3e42 synagogue,15,22,15,#5f8f7a school,34,54,11,#9a5036 town_hall,12,22,17,#4a4e56 station,22,54,12,#4a4e56 hospital,34,48,22,#9aa0a4 market_hall,20,36,9,#9a5036 stadium,130,160,30,#e8e8e4 water_tower,12,12,32,#9a5036 water_tank_legs,8,8,18,#8a8e90 castle,50,62,26,#4a4e56'.split(' ').map(w => 'lmtall|' + w.split(',').join('|')), ...Object.keys(FAMOUS).map(s => `famous|${s}|40|40|30|#c8b890`)];
