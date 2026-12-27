// People and animals: things/people.js, things/animals.js and their facts
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { load as yaml } from 'js-yaml'; import { Kits } from '../web/src/kit.js'; import { Objects, Place } from '../web/src/objects.js'; import { hash } from '../web/src/math.js'; import { Props } from '../web/src/house.js'; import { Grid } from '../web/src/street.js'; import { Mesh } from '../web/src/props.js';
import * as people from '../web/src/things/people.js'; import * as animals from '../web/src/things/animals.js';
const A = new URL('../web/assets/', import.meta.url), data = JSON.parse(readFileSync(new URL('../../build/earth.json', A))), soc = data.spheres.anthroposphere;
const kits = new Kits(soc, new Uint8Array(gunzipSync(readFileSync(new URL('countries.bin', A))))), tree = new Objects(data.spheres.objects, kits), life = yaml(readFileSync(new URL('../docs/features/life.yaml', import.meta.url), 'utf8')).tables;
const MADE = { Mesh, PLAIN: 0, TINT: 1 };
const placeOf = (iso, climate = '', biome = '') => new Place(iso, (() => { const c = []; for (let n = kits.byIso[iso]; n; n = kits.raw[n]?.extends) c.push(n); return c; })(), climate, biome);
const build = id => { const [name, ...f] = id.split('|'); return (people.shapes[name] || animals.shapes[name])(MADE, () => [0, 0, 1, 1], ...f); };
const measure = m => { const F = new Float32Array(m.v), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < F.length; i += 7) for (let k = 0; k < 3; k++) { const v = F[i + k]; assert.ok(Number.isFinite(v)); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } return { lo, hi, tris: m.n / 3 }; };

/** a straight street of a town, 1 km, houses a few metres behind the pavements, and what road() of a family puts on it */
function street(family, iso, { rank = 3, hw = 4, pw = 2, town = true, climate = '', seeds = 3, half = 500 } = {}) {
  const p = placeOf(iso, climate), out = []; for (let q = 0; q < seeds; q++) {
    const r = { P: [[-half, 0, 0, 1], [half, 0, 2 * half, 1]], id: 9100 + q, hw, rank, J: [{ s: half, half: 4, rank }] }, props = new Props(), grid = new Grid(half + 40, 1);
    if (town) for (const s of [1, -1]) grid.fill([[[-half, s * 13], [half, s * 13], [half, s * 15], [-half, s * 15]]], 1);
    const on = (r, s) => s < 0 || s > 2 * half ? null : { e: s - half, n: 0, x: 1, y: 0 }, c = { tree, where: p, r, sd: r.id, hw, pw, props, grid, deck: false, on, walk: (step, f) => { for (let i = 0; i * step <= 2 * half; i++) { const Q = on(r, i * step); if (Q) f(Q, i * step, i); } }, side: (q, u) => [q.e + q.y * u, q.n - q.x * u], ang: q => Math.atan2(q.y, q.x), mine: () => true, townAt: () => town, mouth: (r, s) => Math.max(0, Math.abs(s - r.J[0].s) - 4), at: (e, n) => [e, n, 0, 5], dry: () => true };
    family.road(c); const o = props.done(); for (const id in o) for (let i = 0; i < o[id].length; i += 8) out.push({ id, form: id.split('|')[1], x: o[id][i], y: o[id][i + 1], yaw: o[id][i + 3], sx: o[id][i + 4], sz: o[id][i + 6], colour: o[id][i + 7] });
  }
  out.per100 = (f = t => true) => out.filter(f).length / seeds / (2 * half / 100); return out;
}
const bodies = l => l.filter(t => t.id.startsWith('folk'));

test('as many people on 100 m of street as the facts say, within a factor of two, in ten places', () => {
  const PLACES = [['IND', 'Cwa'], ['NGA', 'Aw'], ['JPN', 'Cfa'], ['EGY', 'BWh'], ['VNM', 'Am'], ['MEX', 'Cwb'], ['NOR', 'Dfb'], ['GBR', 'Cfb'], ['USA', 'Dfa'], ['KEN', 'Aw']], range = life.country, F = yaml(readFileSync(new URL('../docs/features/life.yaml', import.meta.url), 'utf8')).features, A = F.find(f => f.id === 'street_people').amount;
  const NAME = ['quiet', 'normal', 'busy', 'very_busy'];
  for (const [iso, climate] of PLACES) for (const [rank, key] of [[3, 'per_100m_of_town_main_street_both_sides_at_peak'], [1, 'per_100m_residential_street_at_peak']]) {
    const [lo, hi] = A[key][NAME[range[iso].busy ?? 1]], want = (lo + hi) / 2, got = bodies(street(people, iso, { rank, climate })).length / 3 / 10; assert.ok(got > want / 2 && got < want * 2, `${iso} rank ${rank}: ${got.toFixed(1)} a 100 m for ${lo}..${hi}`);
  }
});
test('nobody in a lane, none on motorways, few in the country', () => {
  for (const [iso, pw] of [['IND', 2], ['NGA', 0], ['DEU', 2]]) for (const t of bodies(street(people, iso, { pw }))) assert.ok(Math.abs(t.y) >= 4 - .5 && Math.abs(t.y) < 4 + pw + 2.5, `${iso}: ${t.y.toFixed(2)} m from the middle`);
  assert.equal(street(people, 'IND', { rank: 5 }).length, 0);
  assert.ok(bodies(street(people, 'IND', { rank: 2, town: false })).length < bodies(street(people, 'IND', { rank: 2 })).length / 10);
});
const forms = (iso, n = 6000, climate = '') => { const p = placeOf(iso, climate), f = people.facts(tree, p), c = {}; for (let i = 0; i < n; i++) { const [id, , , up] = people.person(tree, p, f, hash(i, 3), 'stand'), form = id.split('|')[1]; c[form] = (c[form] || 0) + 1 / n; } return c; };
test('clothes by country follow the tables', () => {
  const W = ['jeans', 'dress', 'wkameez', 'sari', 'abaya', 'wrap'], M = ['shirt', 'jacket', 'shorts', 'kameez', 'robe', 'lungi'], sum = (c, l) => l.reduce((a, k) => a + (c[k] || 0), 0);
  for (const iso of ['IND', 'PAK', 'DEU', 'JPN', 'NGA', 'EGY', 'ARE', 'MMR', 'MEX', 'ETH']) {
    const c = forms(iso), D = life.dress[life.country[iso].dress || 'west'], women = sum(c, W), men = sum(c, M);
    for (const [form, key] of [['wkameez', 'tunic_and_trousers'], ['sari', 'sari'], ['abaya', 'long_dress_robe_or_coat'], ['wrap', 'wrap_skirt_or_print_dress']]) assert.ok(Math.abs((c[form] || 0) / women - D.women[key] / 100) < .05, `${iso} women ${form}: ${((c[form] || 0) / women).toFixed(2)} for ${D.women[key]}%`);
    for (const [form, key] of [['kameez', 'tunic_and_trousers'], ['robe', 'long_robe'], ['lungi', 'wrap_skirt']]) assert.ok(Math.abs((c[form] || 0) / men - D.men[key] / 100) < .05, `${iso} men ${form}: ${((c[form] || 0) / men).toFixed(2)} for ${D.men[key]}%`);
  }
  assert.ok(forms('IND').sari > .1 && !forms('DEU').sari);
  assert.ok(forms('PAK').kameez > .4); assert.ok(!forms('JPN').sari && !forms('USA').kameez);
});
test('heights, shares of children and old, head covers only where they are', () => {
  for (const iso of ['NLD', 'IND', 'JPN', 'NGA']) { const p = placeOf(iso), f = people.facts(tree, p), L = []; let child = 0, n = 4000; for (let i = 0; i < n; i++) { const [id, , , up] = people.person(tree, p, f, hash(i, 7), 'walk'), H = up * 1.7, form = id.split('|')[1]; assert.ok(H > .9 && H < 2.1, `${iso}: ${H}`); if (form === 'child') child++; else L.push(H); }
    const mean = L.reduce((a, b) => a + b, 0) / L.length, [m, w] = life.country[iso].height; assert.ok(Math.abs(mean - (m * f.men + w * (1 - f.men))) < .03, `${iso}: mean ${mean}`); }
  assert.ok(forms('NGA').child > forms('JPN').child * 1.5);
  const worn = (iso, what) => bodies(street(people, iso)).length && street(people, iso).filter(t => t.form === what).length;
  assert.equal(worn('DEU', 'load'), 0); assert.equal(worn('DEU', 'cone'), 0); assert.equal(worn('DEU', 'turban'), 0); assert.ok(worn('VNM', 'cone') > 0); assert.ok(worn('GHA', 'load') > 0); assert.ok(worn('PAK', 'scarf') > 0);
});
test('bodies: 150 to 500 triangles near, fewer far, real proportions, the same every time', () => {
  for (const id of people.samples.filter(s => s.startsWith('folk'))) {
    const a = measure(build(id)); assert.ok(a.tris >= 150 && a.tris <= 500, `${id}: ${a.tris}`); assert.ok(a.lo[2] > -.02 && a.lo[2] < .2, `${id}: stands ${a.lo[2]}`); assert.ok(a.hi[1] - a.lo[1] < .75 && a.hi[0] - a.lo[0] < 1, `${id}: ${a.hi[0] - a.lo[0]}`);
    if (!id.includes('|sit')) assert.ok(Math.abs(a.hi[2] - 1.71) < .06, `${id}: top ${a.hi[2].toFixed(2)}`); else assert.ok(a.hi[2] < 1.35, `${id}: sits ${a.hi[2]}`);
  }
  for (const id of people.samples) measure(build(id));
});
test('few meshes in one view', () => {
  for (const iso of ['IND', 'NGA', 'JPN', 'EGY', 'VNM', 'MEX', 'NOR', 'ARE']) { const ids = new Set(street(people, iso, { seeds: 4, half: 300 }).map(t => t.id)); assert.ok(ids.size <= 46, `${iso}: ${ids.size}`); }
  assert.deepEqual([...street(people, 'IND', { seeds: 1 })], [...street(people, 'IND', { seeds: 1 })]);
});

// ---------------------------------------------------------------- animals
const kindsOn = (iso, o) => new Set(street(animals, iso, { rank: 1, seeds: 12, ...o }).map(t => t.id.split('|')[0] + ' ' + t.id.split('|')[2]));
test('animals in streets only where they are', () => {
  const cows = iso => street(animals, iso, { rank: 1, seeds: 12 }).filter(t => t.id.startsWith('beast|quad|1.22,')).length, dogs = iso => street(animals, iso, { rank: 1, seeds: 12 }).filter(t => t.id.startsWith('pet|quad|0.5,0.55')).length;
  assert.ok(cows('IND') > 20); for (const iso of ['DEU', 'USA', 'JPN', 'GBR', 'ARE', 'NLD']) assert.equal(cows(iso), 0, iso);
  assert.ok(dogs('IND') > 20); for (const iso of ['DEU', 'NLD', 'JPN', 'GBR']) assert.equal(dogs(iso), 0, iso);
  assert.equal(street(animals, 'IND', { rank: 5 }).length, 0);
});
test('herds: every kind only where it lives', () => {
  const at = (iso, climate, biome) => animals.units(tree, placeOf(iso, climate, biome)).map(u => u.id);
  assert.ok(at('AUS', 'BSh').includes('kangaroo')); assert.ok(at('KEN', 'Aw').includes('zebra') && at('KEN', 'Aw').includes('cattle')); assert.ok(at('MNG', 'BSk').includes('horse') && at('MNG', 'BSk').includes('bactrian'));
  for (const iso of ['DEU', 'USA', 'IND', 'KEN', 'BRA', 'CHN', 'ARG']) assert.ok(!at(iso, 'Cfa').includes('kangaroo'), iso);
  for (const iso of ['DEU', 'USA', 'IND', 'AUS', 'BRA']) for (const id of ['elephant', 'zebra', 'giraffe', 'wildebeest']) assert.ok(!at(iso, 'Aw').includes(id), `${iso}: ${id}`);
  for (const iso of ['SAU', 'IRN', 'MAR', 'PAK']) assert.ok(!at(iso, 'BWh').includes('pig'), iso);
  assert.ok(!at('NLD', 'Cfb').includes('yak') && !at('NGA', 'Aw').includes('reindeer') && !at('DEU', 'Cfb').includes('penguin')); assert.ok(at('ATA', 'EF').includes('penguin'));
  const breed = (iso, n = 3000) => { const c = {}; for (let i = 0; i < n; i++) { const k = tree.pick('cattle', placeOf(iso), hash(i, 1)).id; c[k] = (c[k] || 0) + 1 / n; } return c; };
  assert.ok(breed('NLD').friesian > .45 && !breed('IRL').zebu && breed('IND').zebu > .6 && breed('USA').black_cattle + breed('USA').hereford > .5);
});
test('animals build, stand on the ground and keep real sizes', () => {
  for (const id of animals.samples) { const s = measure(build(id)); assert.ok(s.tris >= 40 && s.tris <= 500, `${id}: ${s.tris}`); assert.ok(s.lo[2] > -.06, `${id}: ${s.lo[2]}`); }
  for (const leaf of tree.leaves('animal')) { const k = tree.kind(leaf); for (const pose of k.parts.form === 'bird' ? ['stand', 'peck'] : ['stand', 'graze', 'lie']) { const s = measure(build(animals.recipe('herd', k, pose))), h = k.size_m[2]; assert.ok(s.tris <= 560, `${leaf} ${pose}: ${s.tris}`); if (pose === 'stand') assert.ok(s.hi[2] > h * .7 && s.hi[2] < h * 1.45, `${leaf}: ${s.hi[2].toFixed(2)} of ${h}`); } }
});
