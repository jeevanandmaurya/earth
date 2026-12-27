// The plan of the tall buildings (web/src/skyline.js) and their shapes (web/src/things/towers.js): numbers against the real cities, places against the map, near against far.
import test from 'node:test'; import { units } from './speed.mjs'; import assert from 'node:assert/strict';
import { terrain as T, get, piece } from '../tools/dev/town-piece.mjs'; import { plan, rect, cuts, SLIDE } from '../web/src/skyline.js'; import { read } from '../web/src/thin.js'; import { frame } from '../web/src/street.js'; import { toGeo } from '../web/src/math.js';
const K = T.skyline, M = 111195, city = id => K.cities.find(c => c.id === id), plans = new Map(), of = async id => { if (!plans.has(id)) plans.set(id, plan(city(id), K.O, await K.load(city(id), get))); return plans.get(id); };
const FACTS = K.cities.filter(c => c.fact), away = (t, la, lo) => Math.hypot(t.lat - la, (t.lon - lo) * Math.cos(la * Math.PI / 180)) * M;
test('every city with facts has as many buildings above 100 m, and as high ones, as the real one', async () => {
  assert.ok(FACTS.length > 130); const bad = []; for (const { id, fact: f } of FACTS) { const P = await of(id), n = P.list.filter(t => t.h > 100).length, top = P.list[0].h; if (Math.abs(n - f.above_100m) > Math.max(2, f.above_100m * .25)) bad.push(`${id}: ${n} above 100 m, not ${f.above_100m}`); if (f.above_100m && Math.abs(top / f.tallest - 1) > .15) bad.push(`${id}: ${top | 0} m, not ${f.tallest}`); } assert.deepEqual(bad, []);
});
test('they stand in the known groups: Midtown, Shinjuku, La Defense, the City of Moscow', async () => {
  for (const [id, la, lo, km, least] of [['new_york', 40.7565, -73.9795, 1.6, 250], ['new_york', 40.7085, -74.01, 1, 80], ['tokyo', 35.691, 139.6935, .9, 25], ['paris', 48.8915, 2.238, 1.2, 40], ['moscow', 55.7495, 37.538, .8, 20], ['frankfurt', 50.1125, 8.672, .9, 20]]) { const n = (await of(id)).list.filter(t => t.h > 100 && away(t, la, lo) < km * 1000).length; assert.ok(n >= least, `${id}: ${n} at ${la}, ${lo}`); }
});
test('the old middle of Paris stays low: nothing above 60 m within 3 km of Notre-Dame but Montparnasse', async () => {
  const L = (await of('paris')).list.filter(t => t.h > 60 && away(t, 48.8530, 2.3499) < 3000); assert.equal(L.length, 1); assert.ok(away(L[0], 48.8421, 2.3220) < 250 && Math.abs(L[0].h - 209) < 5);
});
test('none in water, on a real main road or in another tower', async () => {
  for (const id of ['hong_kong', 'new_york', 'moscow', 'dubai', 'lagos', 'frankfurt']) { const P = await of(id), A = P.roads.a, L = P.list; for (const t of L) { for (const [x, y] of rect(t.x, t.y, t.a, t.w, t.d)) { const la = P.lat + y / M, lo = P.lon + x / P.k, tl = get.tile(Math.floor((lo + 180) / 7.5), Math.floor((90 - la) / 7.5)); assert.ok(tl, id); const i = (Math.floor(((90 - la) / 7.5 - tl.ty) * 225 + 1)) * 227 + Math.floor(((lo + 180) / 7.5 - tl.tx) * 225 + 1); assert.ok(tl.level[i] === -32000 || tl.height(la, lo) > tl.level[i], `${id}: a tower in the water at ${la}, ${lo}`); } }
    for (let s = 0; s < P.roads.n; s += 5 * 7) for (const t of L) if (Math.abs(A[s] - t.x) < 900 && Math.abs(A[s + 1] - t.y) < 900) assert.ok(!cuts(t.x, t.y, t.a, t.w, t.d, A[s], A[s + 1], A[s + 2], A[s + 3]), `${id}: a tower on a road`); }
});
test('the same towers from every level, and near by the houses make room', async () => {
  for (const [la, lo, id] of [[40.7565, -73.9795, 'new_york'], [50.1125, 8.672, 'frankfurt']]) { const seen = {}; await K.ready(la, lo, 1, get); const L = K.plans.get(city(id).n).list;
    for (const l of [13, 12, 11, 10]) { const r = await piece(la, lo, l), c = r.center, F = frame(c.map(v => v / Math.hypot(...c)), c, r.pos); let n = 0; for (let i = 0; i < r.far.data.length / 4; i++) { const o = read(r.far, i); if (o.h < 102 || o.shape !== 0) continue; n++; const [x, y, z] = [0, 1, 2].map(k => c[k] + F.e[k] * o.e + F.n[k] * o.n + F.up[k] * o.z), g = toGeo([x, y, z]), best = Math.min(...L.map(t => away(t, g.lat, g.lon))); assert.ok(best < SLIDE + 12, `${id} level ${l}: ${best | 0} m from any tower of the plan`); } seen[l] = n; } assert.ok(seen[13] > 5 && seen[10] >= seen[13], JSON.stringify(seen));
    const near = await piece(la, lo, 14); assert.ok(near.build.count > 5); }
});
test('a plan does not depend on what was planned before, and is quick', async t => {
  const c = city('frankfurt'), m = await K.load(c, get), a = plan(c, K.O, m), b = plan(c, K.O, m), s = P => JSON.stringify(P.list.map(t => [t.x, t.y, t.h, t.a, t.kind.id])); assert.equal(s(a), s(b)); assert.equal(s(a), s(await of('frankfurt')));
  const [q] = await units([() => { const t = performance.now(); plan(c, K.O, m); return performance.now() - t; }], 7); t.diagnostic(`${q.units.toFixed(2)} units, ${q.ms.toFixed(1)} ms`); assert.ok(q.units < 2, `${q.units.toFixed(2)} units, ${q.ms.toFixed(1)} ms`);
});
test('towns without facts: many towers in China, hardly any in India or France', async () => {
  const some = async (la0, la1, lo0, lo1) => { let n = 0, p = 0; for (const c of K.cities.filter(c => !c.fact && c.people > .3 && c.people < 1 && c.lat > la0 && c.lat < la1 && c.lon > lo0 && c.lon < lo1).slice(0, 8)) { n += plan(c, K.O, await K.load(c, get)).list.filter(t => t.h > 100).length; p += c.people; } return n / p; }; const cn = await some(28, 36, 108, 118), ind = await some(12, 26, 74, 82), fr = await some(43, 50, -1, 6); assert.ok(cn > 15 && ind < 6 && fr < 4, [cn, ind, fr].join());
});
test('light at night: the hour of the sun, a fifth to a half of the windows in the evening, few after midnight', async () => {
  const { sunHour, litShare } = await import('../web/src/shaders/night.js'), { normal } = await import('../web/src/math.js'), raw = T.tree.spheres.objects.towers; assert.ok(Math.abs(sunHour(normal(40, -74), normal(10, -74)) - 12) < 1e-6); assert.ok(Math.abs(sunHour(normal(40, 10), normal(10, -80)) - 18) < 1e-6);
  for (const h of [20, 21, 22]) for (const s of litShare(raw, h)) assert.ok(s >= .2 && s <= .5, `${h} h: ${s}`); for (const h of [1.5, 3]) for (const s of litShare(raw, h)) assert.ok(s < .1, `${h} h: ${s}`);
});
