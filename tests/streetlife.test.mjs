import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { load as yaml } from 'js-yaml'; import { Kits } from '../web/src/kit.js'; import { Objects, Place } from '../web/src/objects.js'; import { Props } from '../web/src/house.js'; import { Grid } from '../web/src/street.js'; import { Mesh } from '../web/src/props.js';
import { shapes, road, per100, recipeOf, samples, byRoads } from '../web/src/things/street.js';
const A = new URL('../web/assets/', import.meta.url), data = JSON.parse(readFileSync(new URL('../../build/earth.json', A))), soc = data.spheres.anthroposphere;
const kits = new Kits(soc, new Uint8Array(gunzipSync(readFileSync(new URL('countries.bin', A))))), tree = new Objects(data.spheres.objects, kits), life = yaml(readFileSync(new URL('../docs/features/life.yaml', import.meta.url), 'utf8')).tables;
const MADE = { Mesh, PLAIN: 0, TINT: 1, PAINT: 2, GLASS: 3, METAL: 4, LIGHT: 5, TAIL: 6, SIGN: 9, INK: 13, CUT: 14 };
const placeOf = iso => new Place(iso, (() => { const c = []; for (let n = kits.byIso[iso]; n; n = kits.raw[n]?.extends) c.push(n); return c; })());
const MESH = new Map(), build = id => { let m = MESH.get(id); if (!m) { const [name, form, v] = id.split('|'), made = shapes[name](MADE, null, form, v), F = new Float32Array(made.v), P = []; for (let i = 0; i < F.length; i += 7) P.push([F[i], F[i + 1], F[i + 2]]); MESH.set(id, m = { P, tris: made.n / 3 }); } return m; };
const HW = 5, PW = 2.5, WALL = 8.6, LEN = 1000, ROADS = 3;
const GRID = (() => { const G = new Grid(LEN / 2 + 40, .5); for (const s of [1, -1]) G.fill([[[-LEN / 2, s * WALL], [LEN / 2, s * WALL], [LEN / 2, s * (WALL + 14)], [-LEN / 2, s * (WALL + 14)]]], 1); return G; })();
const MEMO = new Map();
/** what road() puts along straight built-up streets of a country: { id, x, y, z, yaw, sx, sy, paint, road } */
function street(iso, rank = 2, fresh = false) {
  const key = iso + rank; if (!fresh && MEMO.has(key)) return MEMO.get(key); const kit = kits.get(kits.byIso[iso]), p = placeOf(iso), out = [], left = kit.left ? -1 : 1;
  for (let q = 0; q < ROADS; q++) {
    const r = { P: [[-LEN / 2, 0, 0, 1], [LEN / 2, 0, LEN, 1]], id: 9100 + q, hw: HW, rank, oneway: 0, J: [{ s: 250, half: 4, rank: 2 }, { s: 700, half: 4, rank: 2 }] }, props = new Props(), on = (r, s) => s < 0 || s > LEN ? null : { e: s - LEN / 2, n: 0, x: 1, y: 0 };
    road({ tree, where: p, r, k: kit, left, sd: r.id, coarse: 0, deck: false, hw: HW, pw: PW, props, grid: GRID, walk: (step, f) => { for (let i = 0; i * step <= LEN; i++) f(on(r, i * step), i * step, i); }, on, side: (q, u) => [q.e + q.y * u, q.n - q.x * u], ang: q => Math.atan2(q.y, q.x), mine: () => true, townAt: () => 1, mouth: (r, s) => Math.min(...r.J.map(j => Math.max(0, Math.abs(s - j.s) - j.half))), at: (e, n) => [e, n, 0, 5], F: { up: [0, 0, 1], e: [1, 0, 0], n: [0, 1, 0] }, ford: () => true });
    const o = props.done(); for (const id in o) for (let i = 0; i < o[id].length; i += 8) { const a = o[id]; out.push({ id, x: a[i], y: a[i + 1], z: a[i + 2], yaw: a[i + 3], sx: a[i + 4], sy: a[i + 5], paint: a[i + 7], road: q }); }
  }
  MEMO.set(key, out); return out;
}
const outline = t => { const c = Math.cos(t.yaw), s = Math.sin(t.yaw); return build(t.id).P.map(([x, y, z]) => [t.x + c * x * t.sx - s * y * t.sy, t.y + s * x * t.sx + c * y * t.sy, t.z + z]); };
const LEAVES = tree.leaves('street_thing').map(id => tree.kind(id)), ofKind = (t, k) => t.id.startsWith(k.shape + '|' + k.parts.form + '|');
const COUNTRIES = ['IND', 'BGD', 'NGA', 'GHA', 'MAR', 'ITA', 'FRA', 'DEU', 'JPN', 'THA', 'MEX', 'USA'];

test('every shape builds, keeps real sizes and few triangles', () => {
  for (const id of samples) { const m = build(id); assert.ok(m.tris >= 12 && m.tris <= (id.startsWith('stfuel') ? 700 : 500), `${id}: ${m.tris}`); for (const p of m.P) assert.ok(p.every(Number.isFinite) && p[2] > -1 && p[2] < 9, id); }
  for (const k of LEAVES) if (!k.parts.spacing_km) for (let v = 0; v < (k.parts.variants || 1); v++) { const id = `${k.shape}|${k.parts.form}|${v}`, P = build(id).P, [w, b, h] = k.size_m; if (['road', 'junction', 'across', 'wall'].includes(k.parts.spot)) continue; const span = q => Math.max(...P.map(p => p[q])) - Math.min(...P.map(p => p[q])); assert.ok(span(0) < w * 1.4 + .4 && span(1) < b * 1.6 + .6 && span(2) < h + .7, `${k.id} ${id}: ${span(0).toFixed(1)} ${span(1).toFixed(1)} ${span(2).toFixed(1)} for ${k.size_m}`); }
});
test('numbers per 100 m follow the facts in twelve countries', () => {
  const report = [], bad = [];
  for (const iso of COUNTRIES) { const p = placeOf(iso), got = street(iso), hundred = ROADS * LEN / 100; let all = 0, want = 0;
    for (const k of LEAVES) { const spot = k.parts.spot; if (spot === 'plot' || spot === 'junction') continue; const e = per100(tree, p, k) * k.parts.roads[2], n = got.filter(t => ofKind(t, k)).length / hundred; all += n; want += e; if (e * hundred >= 30 ? !(n > e / 1.5 && n < e * 1.5) : n > e * 2 + .25) bad.push(`${iso} ${k.id}: ${n.toFixed(2)} for ${e.toFixed(2)}`); }
    const stalls = got.filter(t => /^(stall|stcart)\|/.test(t.id)).length / hundred, level = life.country[iso].stalls, [lo, hi] = [[0, .2], [.3, 2], [3, 8], [8, 20]][level]; if (!(stalls >= lo / 1.5 && stalls <= hi * 1.5)) bad.push(`${iso}: ${stalls.toFixed(2)} stalls at level ${level}`); report.push(`${iso} ${all.toFixed(1)}/${want.toFixed(1)} stalls ${stalls.toFixed(1)}`); }
  console.log('# per 100 m got/facts:', report.join(', ')); assert.deepEqual(bad, []);
});
test('no kind where it must not be', () => {
  const had = (iso, shape) => street(iso).filter(t => t.id.startsWith(shape));
  for (const t of had('IND', 'stfur|hydrant')) assert.equal(t.paint, 0xc22a1e); for (const iso of ['JPN', 'IND']) assert.equal(had(iso, 'stfur|bin|').length, 0, iso);
  for (const iso of ['DEU', 'USA', 'FRA', 'ITA', 'JPN']) assert.equal(had(iso, 'strest|pots').length + had(iso, 'strest|cans').length + had(iso, 'strest|jar').length + had(iso, 'stshed').length, 0, iso);
  assert.ok(had('JPN', 'stkiosk|vend').length > 10 && had('DEU', 'stkiosk|vend').length < had('JPN', 'stkiosk|vend').length / 8); /* counted: Germany has a twentieth of Japan's */ assert.ok(had('THA', 'strest|jar').length > 5 && had('IND', 'strest|jar').length === 0 && had('NGA', 'strest|cans').length > 10); assert.equal(had('USA', 'stwash').length, 0); assert.ok(had('IND', 'stwash').length > 10);
  for (const iso of COUNTRIES) assert.equal(had(iso, 'stbunt|lantern').length > 0, ['JPN'].includes(iso), iso);
});
test('all outside the lanes and the houses, never two in one place', () => {
  for (const iso of COUNTRIES) for (let q = 0; q < ROADS; q++) { const L = street(iso).filter(t => t.road === q), boxes = [];
    for (const t of L) { if (t.id.startsWith('sthump') || t.id.startsWith('stbunt|bunting')) continue; const P = outline(t).filter(p => p[2] < 2.2); if (!P.length) continue; const Y = P.map(p => Math.abs(p[1])), X = P.map(p => p[0]); assert.ok(Math.min(...Y) >= HW - .05, `${iso} ${t.id}: ${Math.min(...Y).toFixed(2)} m from the middle`); assert.ok(Math.max(...Y) <= WALL + .75, `${iso} ${t.id}: ${Math.max(...Y).toFixed(2)} in a house`);
      if (/^(stsig|stflag|stbunt|stlitter)/.test(t.id)) continue; const G = P.filter(p => p[2] < 1.7 /* parasols and cloths may meet overhead */), xs = G.map(p => p[0]), ys = G.map(p => p[1]); boxes.push([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), t.id]); }
    boxes.sort((a, b) => a[0] - b[0]); let bad = 0; const worst = []; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length && boxes[j][0] < boxes[i][1]; j++) { const a = boxes[i], b = boxes[j], w = Math.min(a[1], b[1]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[2], b[2]); if (w > .45 && h > .45) { bad++; worst.push(`${a[4]} ${b[4]} ${w.toFixed(2)} ${h.toFixed(2)}`); } }
    assert.ok(bad <= boxes.length * .01, `${iso}: ${bad} of ${boxes.length} overlap: ${worst.slice(0, 5)}`); }
});
test('the same twice', () => { for (const iso of ['IND', 'DEU']) assert.deepEqual(street(iso, 2, true), street(iso, 2, true)); });
test('petrol stations and toll gates along main roads, the same on every level', () => {
  const F = { fromLL: () => [1e7, 1e7] }, list = rank => [...Array(40)].map((_, i) => ({ id: 500 + i, rank, hw: 6, P: [[-3000, i * 200, 0, 1], [3000, i * 200, 6000, 1]] })), run = (iso, rank) => { const o = []; byRoads(tree, placeOf(iso), list(rank), { list: [] }, F, 1, (k, r, h, m) => o.push([k.id, m[0], m[1]])); return o; };
  const us = run('USA', 4); assert.ok(us.length > 5 && us.every(s => s[0] === 'petrol_station')); assert.ok(run('FRA', 5).some(s => s[0] === 'toll_gate')); assert.ok(!run('DEU', 5).some(s => s[0] === 'toll_gate')); assert.deepEqual(us, run('USA', 4));
});
