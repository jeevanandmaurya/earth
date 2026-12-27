// Quarters that come out of the rules (cityform.js + block.js) against the numbers of real quarters: data/anthroposphere/urban_form.yaml, key `quarters`.
// The geometry here is written on its own and uses nothing of block.js, so that a mistake there cannot hide itself.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import yaml from 'js-yaml';
import { cityForm, tradition } from '../web/src/rules/cityform.js'; import { blocks, layBlock, measure } from '../web/src/rules/block.js';
// ---- tolerances
const SIDE = 500;          // m, side of the piece of town that is laid out
const HASHES = [11, 29, 47]; // three places for each quarter
const OVERLAP = .05;       // m2 that two houses may share
const LEAVE = .01;         // m a house may stand outside its block
const DOOR = .8;           // m of street a plot needs
const STRIP = .6;          // m, free width of a way to a back house (a gate or passage of 0.8 m less what a grid of 0.2 m can miss)
const JOIN = .02, APART = .4; // m: neighbours stand closer than JOIN (one wall) or farther than APART (a gap one can see and use)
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
// ---- the quarters
const file = new URL('../data/anthroposphere/urban_form.yaml', import.meta.url), Q = yaml.load(readFileSync(file, 'utf8')).quarters, half = SIDE / 2, town = [-half, -half, half, -half, half, half, -half, half];
const factsOf = q => { const { iso, iso2, ...f } = q.facts, c = iso || iso2 || q.iso || q.iso2; return { ...f, tradition: f.tradition || tradition(c) }; };
const median = l => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? n & 1 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : NaN; };
const lay = (q, h) => { const form = cityForm({ ...factsOf(q), h }), cut = blocks(town, form, h); return { form, cut, laid: cut.blocks.map((b, i) => { const k = (Math.imul(h, 7919) + Math.imul(i, 104729)) >>> 0, r = layBlock(b, form, k); return { b, r, k, m: measure(r, b), area: area(b) }; }) }; };
/** one number for each kind of real value, pooled over the blocks of all three places */
const NAMES = { cover: 'cover', far: 'far', floors: 'floors', plot_m2: 'plot_m2', plot_w_m: 'plot_w_m', touch: 'touch' };
const all = Q.map(q => ({ q, sites: HASHES.map(h => lay(q, h)) }));
function pooled({ sites }) { let land = 0, foot = 0, floor = 0, t = 0, tn = 0; const plots = [], wide = []; for (const s of sites) for (const { r, m, area: a } of s.laid) { land += a; for (const o of r.houses) { const f = area(o.p) - (o.hole ? area(o.hole) : 0); foot += f; floor += f * o.floors; } if (r.houses.length && Number.isFinite(m.touch)) { t += m.touch * r.houses.length; tn += r.houses.length; }
    for (const p of r.plots) { plots.push(area(p.p)); let w = 1e9; const n = p.p.length; for (const e of p.street) { const L = Math.hypot(p.p[(e * 2 + 2) % n] - p.p[e * 2], p.p[(e * 2 + 3) % n] - p.p[e * 2 + 1]); if (L > 1) w = Math.min(w, L); } if (w < 1e9) wide.push(w); } }
  return { cover: foot / land, far: floor / land, floors: floor / foot, touch: tn ? t / tn : NaN, plot_m2: median(plots), plot_w_m: median(wide) }; }
const place = q => q.id + ' (' + (q.facts.iso || q.iso || '') + ')', fail = (list, what) => assert.equal(list.length, 0, `${list.length} ${what}; first: ${list.slice(0, 6).join(' | ')}`);

test('at least 25 kinds of quarters on all continents', () => { assert.ok(Q.length >= 25, Q.length + ' quarters'); const la = q => q.facts.lat; assert.ok(Q.some(q => la(q) < -20) && Q.some(q => la(q) > 45) && Q.some(q => Math.abs(la(q)) < 15), 'south, tropics and north'); });
test('the same place always gives the same town', () => { for (const { q, sites } of all.slice(0, 40)) { const again = lay(q, HASHES[0]); assert.equal(JSON.stringify(again.form), JSON.stringify(sites[0].form), q.id); assert.equal(JSON.stringify(again.laid.slice(0, 12)), JSON.stringify(sites[0].laid.slice(0, 12)), q.id); } });
test('no house shares ground with another one or leaves its block', () => { const bad = [], out = []; let n = 0;
  for (const { q, sites } of all) for (const s of sites) for (const { b, r } of s.laid) { const H = r.houses.map(o => ({ parts: parts(o.p), hole: o.hole ? parts(o.hole) : [], box: box(o.p) })), B = parts(b); n += H.length;
    r.houses.forEach((o, i) => { for (let k = 0; k < o.p.length; k += 2) if (!inside(b, o.p[k], o.p[k + 1]) && toEdge(b, o.p[k], o.p[k + 1]) > LEAVE) { out.push(`${place(q)} ${o.kind} by ${toEdge(b, o.p[k], o.p[k + 1]).toFixed(2)} m`); return; } if (B.length > 1 && area(o.p) - sum(H[i].parts, B) > LEAVE * 60) out.push(`${place(q)} ${o.kind} across a corner`); });
    for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) if (near(H[i].box, H[j].box)) { const a = both(H[i], H[j]); if (a > OVERLAP) bad.push(`${place(q)} ${r.houses[i].kind}/${r.houses[j].kind} ${a.toFixed(2)} m2`); } }
  console.log(`  ${n} houses, ${bad.length} pairs overlap, ${out.length} leave their block`); fail(bad, 'pairs of houses overlap'); fail(out, 'houses leave their block'); });
test('every house can be reached from a street', () => { const bad = []; let n = 0, back = 0; for (const { q, sites } of all) for (const s of sites) for (const { r } of s.laid) { const front = new Map(), own = new Map(); r.houses.forEach(o => { if (o.plot < 0) return; if (!own.has(o.plot)) own.set(o.plot, []); own.get(o.plot).push(o); if (o.kind === 'front' || o.kind === 'tower') front.set(o.plot, [...front.get(o.plot) || [], o]); });
    for (const o of r.houses) { n++; if (o.plot < 0) { if (!s.cut.streets.length) bad.push(`${place(q)} common ground without a street`); continue; } const p = r.plots[o.plot]; if (!p) { bad.push(`${place(q)} ${o.kind} without its plot`); continue; } const k = p.p.length, door = Math.max(0, ...p.street.map(e => Math.hypot(p.p[(e * 2 + 2) % k] - p.p[e * 2], p.p[(e * 2 + 3) % k] - p.p[e * 2 + 1]))); if (door < DOOR) { bad.push(`${place(q)} plot with ${door.toFixed(1)} m of street`); continue; }
      if (o.kind !== 'back' && o.kind !== 'wing') continue; back++; const F = front.get(o.plot) || []; if (F.some(f => f.gate > 0) || F.some(f => near(box(f.p), box(o.p), JOIN) && along(o.p, f.p, JOIN) > .5)) continue; const rest = own.get(o.plot).filter(v => v !== o); if (rest.some(v => v.kind === 'wing' && near(box(v.p), box(o.p), JOIN) && along(o.p, v.p, JOIN) > .5 && F.some(f => along(v.p, f.p, JOIN) > .5))) continue; if (!way(p, o, rest)) bad.push(`${place(q)} ${o.kind} without a way`); } }
  console.log(`  ${n} houses, ${back} of them behind others, ${bad.length} without a way to a street`); fail(bad, 'houses without a way to a street'); });
test('neighbours share a wall or stand clearly apart', () => { const bad = new Map(); let n = 0, wrong = 0; for (const { q, sites } of all) for (const s of sites) for (const { r } of s.laid) { const F = r.houses.filter(o => o.kind === 'front').map(o => ({ o, box: box(o.p) })); for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) if (near(F[i].box, F[j].box, 1)) { n++; const d = gap(F[i].o.p, F[j].o.p); if (d >= JOIN && d < APART) { wrong++; bad.set(place(q), [...bad.get(place(q)) || [], d]); } } }
  console.log(`  ${n} pairs of neighbours, ${wrong} with a useless gap`); assert.ok(wrong <= n * ODD, `${wrong} of ${n} pairs stand ${JOIN} to ${APART} m apart: ` + [...bad].map(([k, v]) => `${k} ${v.length}, median ${median(v).toFixed(2)} m`).slice(0, 8).join(' | ')); });
test('houses and open ground fill the block', () => { const bad = []; let n = 0; for (const { q, sites } of all) { let land = 0, full = 0; for (const s of sites) for (const { r, area: a } of s.laid) { let f = 0; for (const o of r.houses) f += area(o.p) - (o.hole ? area(o.hole) : 0); for (const g of r.ground) f += area(g.p); n++; land += a; full += f; } if (Math.abs(full / land - 1) > FILL) bad.push(`${place(q)} ${(full / land).toFixed(3)}`); } console.log(`  ${n} blocks`); fail(bad, 'quarters whose pieces do not add up to the block'); });
test('cover, floor area, floors, touching walls and plots as in real quarters', () => { let ok = 0, n = 0; const poor = [], rows = [], miss = {}; const show = v => v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  for (const a of all) { const got = pooled(a), row = []; let good = 0, of = 0; for (const k in NAMES) { const real = a.q.real[k]; if (!Array.isArray(real) || real.some(v => typeof v !== 'number')) { row.push('-'); continue; } const [lo, hi] = real, v = got[k], fit = v >= lo * (1 - WIDEN) && v <= hi * (1 + WIDEN); of++; n++; if (fit) { good++; ok++; } else miss[k] = (miss[k] || 0) + 1; row.push(`${show(v)} [${lo}-${hi}]${fit ? '' : ' !'}`); } rows.push(`| ${a.q.id} | ${row.join(' | ')} | ${good}/${of} |`); if (good < of * HALF) poor.push(a.q.id + ' ' + good + '/' + of); }
  console.log(`| quarter | ${Object.keys(NAMES).join(' | ')} | fit |\n|${'---|'.repeat(Object.keys(NAMES).length + 2)}\n` + rows.join('\n') + `\n${ok} of ${n} values fit (${(ok / n * 100).toFixed(0)} %); misses: ${JSON.stringify(miss)}`); assert.ok(ok >= n * FIT, `only ${ok} of ${n} values fit`); fail(poor, 'quarters fit in fewer than half of their values'); });
test('the switch in townplan.js is off', async t => { const m = await import('../web/src/townplan.js'); if (!m.FORM) return t.skip('townplan.js has no switch yet'); assert.equal(m.FORM.on, false); });
