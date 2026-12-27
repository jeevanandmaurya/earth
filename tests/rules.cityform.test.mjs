// Part 1: the block generator (block.js) with hand-set numbers of form: no overlaps, a way to every house, walls that touch, the block filled.
// Part 2: quarters that come out of the rules against the numbers of real quarters (added with cityform.js and data/anthroposphere/urban_form.yaml).
// The geometry here is written on its own and uses nothing of block.js, so that a mistake there cannot hide itself.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import yaml from 'js-yaml';
import { blocks, layBlock, measure, convex } from '../web/src/rules/block.js';
// ---- tolerances
const SIDE = 500;          // m, side of the piece of town that is laid out
const HASHES = [11, 29, 47]; // three places for each quarter
const OVERLAP = .05;       // m2 that two houses may share
const LEAVE = .01;         // m a house may stand outside its block
const DOOR = .8;           // m of street a plot needs
const STRIP = .6;          // m, free width of a way to a back house (a gate or passage of 0.8 m less what a grid of 0.2 m can miss)
const JOIN = .02, APART = .4; // m: neighbours stand closer than JOIN (one wall) or farther than APART (a gap one can see and use)
const SLOT = 1.2;             // m, so much wall must run beside the other house for the pair to count as side by side
const ODD = .005;          // share of pairs, houses or blocks that may break a rule of form (sharp corners); overlaps and streets have no such share
const WIDEN = .2;          // a real range [lo, hi] is widened by this share
const FIT = .75, HALF = .5;  // share of all values that must fit; share of the values of each quarter
const FILL = .03;          // houses and ground pieces fill the block to within this share
// ---- geometry: flat polygons [x0,y0,x1,y1,...]
const area2 = p => { let s = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1]; return s; }, area = p => Math.abs(area2(p)) / 2;
const turn = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const box = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
const near = (a, b, d = 0) => a[0] < b[2] + d && b[0] < a[2] + d && a[1] < b[3] + d && b[1] < a[3] + d;
const isConvex = p => { let s = 0; const n = p.length; for (let i = 0; i < n; i += 2) { const t = turn(p[i], p[i + 1], p[(i + 2) % n], p[(i + 3) % n], p[(i + 4) % n], p[(i + 5) % n]); if (Math.abs(t) < 1e-9) continue; if (s && Math.sign(t) !== s) return false; s = Math.sign(t); } return true; };
/** a simple polygon as convex parts, all turning the same way: itself, or triangles cut off ear by ear */
function parts(p) {
  if (area2(p) < 0) { const q = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); p = q; } if (isConvex(p)) return [p];
  const v = []; for (let i = 0; i < p.length; i += 2) v.push([p[i], p[i + 1]]); const out = [];
  for (let guard = 0; v.length > 3 && guard < 4000; guard++) { let cut = -1, flat = -1; const n = v.length;
    for (let i = 0; i < n && cut < 0; i++) { const a = v[(i + n - 1) % n], b = v[i], c = v[(i + 1) % n], t = turn(...a, ...b, ...c); if (Math.abs(t) < 1e-10) { flat = i; continue; } if (t < 0) continue; let ok = true; for (let k = 0; k < n && ok; k++) { const q = v[k]; if (q === a || q === b || q === c || q[0] === a[0] && q[1] === a[1] || q[0] === c[0] && q[1] === c[1] || q[0] === b[0] && q[1] === b[1]) continue; if (turn(...a, ...b, ...q) >= 0 && turn(...b, ...c, ...q) >= 0 && turn(...c, ...a, ...q) >= 0) ok = false; } if (ok) cut = i; }
    if (cut < 0 && flat >= 0) { v.splice(flat, 1); continue; } if (cut < 0) cut = 0; const a = v[(cut + n - 1) % n], b = v[cut], c = v[(cut + 1) % n]; if (turn(...a, ...b, ...c) > 0) out.push([...a, ...b, ...c]); v.splice(cut, 1); }
  if (v.length === 3 && turn(...v[0], ...v[1], ...v[2]) > 0) out.push(v.flat()); return out;
}
/** area shared by two convex polygons that turn the same way (cut one by each side of the other) */
function shared(p, q) { let r = p; const n = q.length; for (let i = 0; i < n && r.length; i += 2) { const ax = q[i], ay = q[i + 1], bx = q[(i + 2) % n], by = q[(i + 3) % n], s = []; for (let k = 0, j = r.length - 2; k < r.length; j = k, k += 2) { const d = turn(ax, ay, bx, by, r[j], r[j + 1]), e = turn(ax, ay, bx, by, r[k], r[k + 1]); if (d >= 0 !== e >= 0) { const t = d / (d - e); s.push(r[j] + (r[k] - r[j]) * t, r[j + 1] + (r[k + 1] - r[j + 1]) * t); } if (e >= 0) s.push(r[k], r[k + 1]); } r = s; } return r.length > 5 ? area(r) : 0; }
const sum = (P, Q) => { let s = 0; for (const p of P) for (const q of Q) s += shared(p, q); return s; };
/** the same for houses, courts taken out */
const both = (a, b) => sum(a.parts, b.parts) - sum(a.hole, b.parts) - sum(a.parts, b.hole) + sum(a.hole, b.hole);
const inside = (p, x, y) => { let r = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) r = !r; return r; };
const toSide = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };
const toEdge = (p, x, y) => { let d = 1e9; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) d = Math.min(d, toSide(x, y, p[j], p[j + 1], p[i], p[i + 1])); return d; };
/** distance between two polygons that do not overlap; with `run`, the length along which they are closer than `run` */
const gap = (p, q) => { let d = 1e9; for (let i = 0; i < p.length; i += 2) d = Math.min(d, toEdge(q, p[i], p[i + 1])); for (let i = 0; i < q.length; i += 2) d = Math.min(d, toEdge(p, q[i], q[i + 1])); return d; };
const along = (p, q, w) => { let n = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const L = Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]), k = Math.max(1, Math.ceil(L / .5)); for (let s = 0; s < k; s++) { const t = (s + .5) / k; if (toEdge(q, p[j] + (p[i] - p[j]) * t, p[j + 1] + (p[i + 1] - p[j + 1]) * t) < w) n += L / k; } } return n; };
/** is there a free way of the width STRIP over open ground of the plot from the street to the house? A grid of 0.2 m is flooded from the street. */
function way(plot, house, others) {
  const u = .2, r = STRIP / 2, [x0, y0, x1, y1] = box(plot.p), W = Math.ceil((x1 - x0) / u) + 1, H = Math.ceil((y1 - y0) / u) + 1, seen = new Uint8Array(W * H), todo = [], n = plot.p.length;
  const free = (x, y) => (inside(plot.p, x, y) || toEdge(plot.p, x, y) < .15) && others.every(o => !inside(o.p, x, y) && toEdge(o.p, x, y) >= r - .001);
  const visit = (i, j) => { if (i < 0 || j < 0 || i >= W || j >= H || seen[j * W + i]) return; seen[j * W + i] = 1; if (free(x0 + i * u, y0 + j * u)) todo.push(i, j); };
  for (const e of plot.street) { const ax = plot.p[e * 2], ay = plot.p[e * 2 + 1], bx = plot.p[(e * 2 + 2) % n], by = plot.p[(e * 2 + 3) % n], L = Math.hypot(bx - ax, by - ay); for (let s = 0; s <= L; s += u) for (const c of [0, 1]) for (const d of [0, 1]) visit(Math.floor((ax + (bx - ax) * s / (L || 1) - x0) / u) + c, Math.floor((ay + (by - ay) * s / (L || 1) - y0) / u) + d); }
  while (todo.length) { const j = todo.pop(), i = todo.pop(), x = x0 + i * u, y = y0 + j * u; if (inside(house.p, x, y) || toEdge(house.p, x, y) < r + u) return true; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) visit(i + a, j + b); } return false;
}
// ---- part 1: hand-set forms, far apart from one another, so that every branch of the generator is walked
const base = { order: .5, radial: 0, dead: .1, blockL: 110, blockW: 65, superL: 400, wMain: 22, wLocal: 12, wLane: 6, plotW: 12, plotD: 28, spread: .3, wall: .5, front: 2, side: 1.5, back: 4, cover: .45, deep: 11, court: 0, infill: .3, slab: 0, tower: 0, towerFloors: 25, floors: 3, floorsSpread: .2, floorsMax: 8, storey: 3, cornice: .4, green: .3, paved: .4, parking: .1, use: { home: .8, shop: .2 } };
export const FORMS = {
  closed: { ...base, plotW: 15, wall: .95, front: 0, back: 0, cover: .65, deep: 12, court: .05, infill: .8, floors: 6, floorsMax: 7, cornice: .8 },
  carSuburb: { ...base, dead: .3, blockL: 220, blockW: 68, superL: 800, wLocal: 16, plotW: 19, plotD: 33, spread: .12, wall: .02, front: 6, side: 1.8, back: 6, cover: .28, infill: 0, floors: 1.15, floorsMax: 2 },
  panel: { ...base, order: .8, blockL: 380, blockW: 300, superL: 900, wMain: 50, wLocal: 24, slab: 1, cover: .18, floors: 7, floorsMax: 16, cornice: .7 },
  courtHouses: { ...base, order: .05, dead: .5, blockL: 80, blockW: 45, wMain: 6, wLocal: 3.2, wLane: 2, plotW: 11, plotD: 13, spread: .4, wall: .97, front: 0, side: .5, back: 0, cover: .85, deep: 4.5, court: .85, infill: .5, floors: 2.3, floorsMax: 4 },
  tiny: { ...base, order: .1, dead: .4, blockL: 60, blockW: 24, wLocal: 4, wLane: 1.5, plotW: 5, plotD: 10, spread: .45, wall: .9, front: 0, back: 0, cover: .88, deep: 8, floors: 2, floorsMax: 4, infill: .4 },
  smallGaps: { ...base, blockW: 30, plotW: 8.5, plotD: 13, wall: .08, front: .8, side: .6, back: 1.5, cover: .55, floors: 2.2, floorsMax: 3 },
  towers: { ...base, blockL: 200, blockW: 120, plotW: 45, plotD: 60, wall: .2, cover: .4, tower: .7, floors: 8, floorsMax: 12, parking: .3 },
};
const SHAPES = { square: [0, 0, 500, 0, 500, 500, 0, 500], skew: [0, 0, 520, 30, 500, 520, -20, 500], wedge: [0, 0, 420, 0, 120, 260], notched: [0, 0, 300, 0, 300, 140, 160, 140, 160, 300, 0, 300] };
const laidOut = []; for (const [name, F] of Object.entries(FORMS)) for (const [shape, p] of Object.entries(SHAPES)) { const cut = blocks(p, F, 12345); laidOut.push({ name: name + '/' + shape, F, p, cut, laid: cut.blocks.map((b, i) => ({ b, r: layBlock(b, F, 777 + i * 31) })) }); }
const each = f => { for (const t of laidOut) for (const s of t.laid) f(t, s); };
const fail = (list, what) => assert.equal(list.length, 0, `${list.length} ${what}; first: ${list.slice(0, 6).join(' | ')}`);

test('block: the same input gives the same houses', () => { for (const t of laidOut) { const cut = blocks(t.p, t.F, 12345); assert.equal(JSON.stringify(cut), JSON.stringify(t.cut), t.name); assert.equal(JSON.stringify(cut.blocks.map((b, i) => ({ b, r: layBlock(b, t.F, 777 + i * 31) }))), JSON.stringify(t.laid), t.name); } });
test('block: every kind of quarter gets blocks, streets and houses', () => { for (const t of laidOut) { const n = t.laid.reduce((s, x) => s + x.r.houses.length, 0); assert.ok(t.laid.length && n > 3, `${t.name}: ${t.laid.length} blocks, ${n} houses`); } });
test('block: streets and blocks do not share ground', () => { const bad = []; for (const t of laidOut) { const B = t.cut.blocks.map(b => ({ parts: parts(b), box: box(b) })); for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (near(B[i].box, B[j].box)) { const a = sum(B[i].parts, B[j].parts); if (a > 1) bad.push(`${t.name} blocks ${a.toFixed(1)} m2`); }
    const land = t.cut.blocks.reduce((s, b) => s + area(b), 0); if (!(land > area(t.p) * .4 && land <= area(t.p) + 1)) bad.push(`${t.name} land ${(land / area(t.p)).toFixed(2)}`); } fail(bad, 'faults of the cut into blocks'); });
test('block: no house shares ground with another one or leaves its block', () => { const bad = [], out = []; each((t, { b, r }) => { const H = r.houses.map(o => ({ parts: parts(o.p), hole: o.hole ? parts(o.hole) : [], box: box(o.p) })), B = parts(b);
    r.houses.forEach((o, i) => { for (let k = 0; k < o.p.length; k += 2) if (!inside(b, o.p[k], o.p[k + 1]) && toEdge(b, o.p[k], o.p[k + 1]) > LEAVE) { out.push(`${t.name} ${o.kind}`); return; } if (B.length > 1 && area(o.p) - sum(H[i].parts, B) > LEAVE * 60) out.push(`${t.name} ${o.kind} across a corner`); });
    for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) if (near(H[i].box, H[j].box)) { const a = both(H[i], H[j]); if (a > OVERLAP) bad.push(`${t.name} ${r.houses[i].kind}/${r.houses[j].kind} ${a.toFixed(2)} m2`); } }); fail(bad, 'pairs of houses overlap'); fail(out, 'houses leave their block'); });
test('block: every house can be reached from a street', () => { const bad = []; let back = 0; each((t, { b, r }) => { const front = new Map(), own = new Map(); for (const o of r.houses) if (o.plot >= 0) { own.set(o.plot, [...own.get(o.plot) || [], o]); if (o.kind === 'front' || o.kind === 'tower') front.set(o.plot, [...front.get(o.plot) || [], o]); }
    for (const o of r.houses) { if (o.plot < 0) { if (b.street && !b.street.some(v => v)) bad.push(`${t.name} common ground without a street`); continue; } const p = r.plots[o.plot]; if (!p) { bad.push(`${t.name} ${o.kind} without its plot`); continue; } const k = p.p.length, door = Math.max(0, ...p.street.map(e => Math.hypot(p.p[(e * 2 + 2) % k] - p.p[e * 2], p.p[(e * 2 + 3) % k] - p.p[e * 2 + 1]))); if (door < DOOR) { bad.push(`${t.name} plot with ${door.toFixed(1)} m of street`); continue; }
      if (o.kind !== 'back' && o.kind !== 'wing' && o.kind !== 'shed') continue; back++; const F = front.get(o.plot) || []; if (F.some(f => f.gate > 0) || F.some(f => near(box(f.p), box(o.p), JOIN) && along(o.p, f.p, JOIN) > .5)) continue; const rest = own.get(o.plot).filter(v => v !== o); if (rest.some(v => v.kind === 'wing' && near(box(v.p), box(o.p), JOIN) && along(o.p, v.p, JOIN) > .5 && F.some(f => along(v.p, f.p, JOIN) > .5))) continue; if (!way(p, o, rest)) bad.push(`${t.name} ${o.kind} without a way`); } }); console.log(`  ${back} houses behind others checked`); fail(bad, 'houses without a way to a street'); });
test('block: walls side by side are one wall or clearly apart', () => { const bad = new Map(); let n = 0, wrong = 0; each((t, { r }) => { const F = r.houses.filter(o => o.kind === 'front').map(o => ({ o, box: box(o.p) })); for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) if (near(F[i].box, F[j].box, 1)) { n++; const d = gap(F[i].o.p, F[j].o.p); if (d >= JOIN && d < APART && along(F[i].o.p, F[j].o.p, APART) >= SLOT) { /* a slot: walls that run beside each other, not two corners that nearly meet */ wrong++; bad.set(t.name, [...bad.get(t.name) || [], d]); } } });
  console.log(`  ${n} pairs of neighbours, ${wrong} with a useless gap`); assert.ok(wrong <= n * ODD, `${wrong} of ${n}: ` + [...bad].map(([k, v]) => `${k} ${v.length}, median ${[...v].sort()[v.length >> 1].toFixed(2)} m`).slice(0, 8).join(' | ')); });
test('block: walls touch where custom says so, and only there', () => { const of = name => { const l = laidOut.filter(t => t.name.startsWith(name + '/')), R = l.flatMap(t => t.laid.map(s => s.r)), B = l.flatMap(t => t.laid.map(s => s.b)); return measure(R, B); }; assert.ok(of('closed').touch > .75, 'closed ' + of('closed').touch); assert.ok(of('courtHouses').touch > .75); assert.ok(of('carSuburb').touch < .1); assert.ok(of('smallGaps').touch < .25); });
test('block: houses and open ground fill the block', () => { const bad = []; for (const t of laidOut) { let land = 0, full = 0; for (const { b, r } of t.laid) { land += area(b); for (const o of r.houses) full += area(o.p) - (o.hole ? area(o.hole) : 0); for (const g of r.ground) full += area(g.p); } if (Math.abs(full / land - 1) > FILL) bad.push(`${t.name} ${(full / land).toFixed(3)}`); } fail(bad, 'quarters whose pieces do not add up'); });
test('block: cover and floors follow the numbers asked for', () => { const bad = []; for (const [name, F] of Object.entries(FORMS)) { const t = laidOut.find(t => t.name === name + '/square'), m = measure(t.laid.map(s => s.r), t.laid.map(s => s.b)); console.log(`  ${name}: cover ${m.cover.toFixed(2)} (asked ${F.cover}), floors ${m.floors.toFixed(1)} (${F.floors}), touch ${m.touch.toFixed(2)}, plot ${m.plotArea.toFixed(0)} m2, ${m.houses} houses`); if (Math.abs(m.cover - F.cover) > Math.max(.08, F.cover * .2)) bad.push(`${name} cover ${m.cover.toFixed(2)} for ${F.cover}`); if (Math.abs(m.floors - F.floors) > Math.max(.5, F.floors * .2) && !F.tower) bad.push(`${name} floors ${m.floors.toFixed(1)} for ${F.floors}`); } fail(bad, 'numbers missed'); });
test('block: an outline with inward corners falls into convex pieces of the same area', () => { const p = SHAPES.notched, q = convex(p); assert.ok(q.length >= 2); assert.ok(Math.abs(q.reduce((s, x) => s + area(x.p), 0) - area(p)) < .5); for (const x of q) assert.ok(isConvex(x.p)); });
