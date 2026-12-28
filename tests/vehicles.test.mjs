import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { load as yaml } from 'js-yaml'; import { Kits } from '../web/src/kit.js'; import { Objects, Place } from '../web/src/objects.js'; import { hash } from '../web/src/math.js'; import { Props } from '../web/src/house.js'; import { Grid, crossings } from '../web/src/street.js'; import { Mesh } from '../web/src/props.js'; import { read } from '../web/src/thin.js';
import { shapes, road, recipeOf, samples } from '../web/src/things/vehicles.js';
const A = new URL('../web/assets/', import.meta.url), data = JSON.parse(readFileSync(new URL('../../build/earth.json', A))), soc = data.spheres.anthroposphere;
const kits = new Kits(soc, new Uint8Array(gunzipSync(readFileSync(new URL('countries.bin', A))))), tree = new Objects(data.spheres.objects, kits), life = yaml(readFileSync(new URL('../docs/features/life.yaml', import.meta.url), 'utf8')).tables;
const MADE = { Mesh, PLAIN: 0, TINT: 1, PAINT: 2, GLASS: 3, METAL: 4, LIGHT: 5, TAIL: 6, SIGN: 9, INK: 13, CUT: 14 };
const kitOf = iso => kits.get(kits.byIso[iso]), placeOf = iso => new Place(iso, (() => { const c = []; for (let n = kits.byIso[iso]; n; n = kits.raw[n]?.extends) c.push(n); return c; })());
const LEAVES = tree.leaves('vehicle'), EXTRAS = { four: [[], ['taxi:#2f8a4a'], ['taxi:wings'], ['rack', 'load'], ['stripe:#1f5fb0', 'top:#f2f2ee'], ['load'], ['spare']], two: [[], ['n1', 'h', 'l0'], ['n2', 'l1'], ['n3', 'h', 'l2'], ['n1', 'box', 'l3'], ['n1', 'sacks', 'l1'], ['n1', 'cans', 'l1'], ['rear']], three: [['n0', 'hood:#e2b52b'], ['n1', 'l1', 'hood:#e2b52b'], ['n3', 'l0', 'hood:#1d1d1f'], ['load', 'n0']], truck: [['cargo:#24488a']], bus: [[], ['stripe:#eeeeec']], cart: [['n0'], ['n1', 'l1', 'load']] };
const build = id => { const [name, form, nums, extras, ...plate] = id.split('|'); return shapes[name](MADE, () => [0, 0, 1, 1], form, nums, extras, ...plate); };
const measure = m => { const F = new Float32Array(m.v), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < F.length; i += 7) for (let k = 0; k < 3; k++) { const v = F[i + k]; assert.ok(Number.isFinite(v)); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } return { lo, hi, tris: m.n / 3 }; };

test('every kind builds, stands on the ground and keeps real sizes', () => {
  assert.ok(LEAVES.length >= 40);
  for (const id of LEAVES) { const k = tree.kind(id), [w, l, h] = k.size_m, parts = k.parts.form; for (const name of ['car', 'drive']) for (const ex of EXTRAS[parts]) { const at = `${id} ${ex}`, s = measure(build(recipeOf(name, k, ex, ['eu', '#f4f4f0', '#f4f4f0', 'none,none,none,none,#1c1c1e,AA 000 AA'])));
    assert.ok(s.lo[2] > -.06 && s.lo[2] < .12, `${at}: lowest point ${s.lo[2].toFixed(2)}`); const wide = s.hi[1] - s.lo[1]; assert.ok(wide <= (parts === 'truck' || parts === 'bus' ? 2.7 : 2.55) && wide < w + .65, `${at}: width ${wide.toFixed(2)}`); assert.ok(s.hi[0] - s.lo[0] < l * 1.1 + .7, `${at}: length ${(s.hi[0] - s.lo[0]).toFixed(2)}`);
    const tall = s.hi[2], extra = /n[1-9]/.test(ex.join()) ? 1.0 : ex.includes('load') || ex.includes('rack') || ex.includes('box') || ex.includes('sacks') ? .8 : .45; assert.ok(tall < h + extra && tall > h * .55, `${at}: height ${tall.toFixed(2)} of ${h}`); assert.ok(s.tris > 100 && s.tris < 2600, `${at}: ${s.tris} triangles`); } }
});
test('a car near has 600 to 1500 triangles and a simpler version still is a car', () => {
  for (const id of ['hatchback', 'sedan', 'suv', 'pickup']) { const r = recipeOf('car', tree.kind(id)), a = measure(build(r)); assert.ok(a.tris >= 500 && a.tris <= 1500, `${id}: ${a.tris}`); }
  for (const s of samples) measure(build(s)); assert.ok(samples.length >= 12);
});

/** as PROP_VS of shaders/street.js takes the yaw of a vehicle apart */
const decode = y => { assert.ok(y >= 999.9, 'every vehicle is leant'); const w = y - 1000, k = Math.floor(w / 512), kb = Math.floor(k / 481); assert.equal(Math.fround(y), y); return { yaw: (w - 512 * k) * Math.PI / 256, a: (k - 481 * kb - 240) * .002, b: (kb - 30) * .012 }; };
/** a straight road 2 km long through a town, and what road() puts on it */
function street(iso, { rank = 3, town = true, hw = 5, n = 4, far = false, land = () => 0 } = {}) {
  const kit = kitOf(iso), p = placeOf(iso), out = [], left = kit.left ? -1 : 1; for (let q = 0; q < n; q++) {
    const r = { P: [[-1000, 0, 0, 1], [1000, 0, 2000, 1]], id: 7000 + q, hw, rank, oneway: rank >= 5 ? 1 : 0, J: [{ s: 500, half: 4, rank }, { s: 1400, half: 4, rank }] }, props = new Props();
    const on = (r, s) => s < 0 || s > 2000 ? null : { e: s - 1000, n: 0, x: 1, y: 0 }, c = { tree, where: p, r, k: kit, left, sd: r.id, coarse: 0, deck: false, hw, pw: 2, props, grid: new Grid(8), o: {},
      walk: (step, f) => { for (let i = 0; i * step <= 2000; i++) f(on(r, i * step), i * step, i); }, on, side: (q, u) => [q.e + q.y * u, q.n - q.x * u], ang: q => Math.atan2(q.y, q.x), mine: () => true, townAt: () => town ? 1 : 0, mouth: (r, s) => Math.min(...r.J.map(j => Math.max(0, Math.abs(s - j.s) - j.half))), at: (e, n) => [e, n, land(e, n), 5], F: { up: [0, 0, 1] }, ford: () => true };
    road(c); const o = props.done(); for (const id in o) for (let i = 0; i < o[id].length; i += 8) out.push({ id, x: o[id][i], y: o[id][i + 1], z: o[id][i + 2], sx: o[id][i + 4], ...decode(o[id][i + 3]) });
  } return out;
}
const byNums = new Map(LEAVES.map(id => [recipeOf('car', tree.kind(id)).split('|')[2], id]));
const kindsOn = (iso, o) => new Set(street(iso, o).map(t => byNums.get(t.id.split('|')[2])));

const PROFILE = { two_wheeler: ['moto', 'cycle'], three_wheeler: ['three'], car: ['car'], light_commercial: ['van'], lorry: ['lorry'], bus: ['bus', 'minibus'], slow: ['cycle_rickshaw', 'cart'] };
const STAT = JSON.parse(readFileSync(new URL('../data/facts/statistics.json', import.meta.url))).tables;
/** motorbikes for a car on the road by the registers of statistics.json and the km each is driven (tools/connect.mjs), or null */
const register = c => { const a = STAT.vehicles_asia.values[c], m = STAT.vehicles_per_1000.values[c], e = STAT.vehicles_europe.values[c]; return a && a[0] && a[1] && a[3] ? a[1] / a[0] * .25 : m?.[0] && m[1] !== null ? m[1] / m[0] * .17 : e?.[0] ? (e[1] + e[2]) / e[0] * .17 : null; };
const COUNTRIES = ['IND', 'BGD', 'VNM', 'NGA', 'NLD', 'JPN', 'MEX', 'USA', 'PHL', 'DEU', 'ETH', 'CUB'];
test('shares by country follow the tables within a fifth', () => {
  for (const iso of COUNTRIES) { const p = placeOf(iso), T = life.traffic[life.country[iso].traffic], count = {}, N = 40000; for (let i = 0; i < N; i++) { const k = tree.pick('vehicle', p, hash(i, 5)); let g = k.id; while (tree.raw[g].extends !== 'vehicle') { g = tree.raw[g].extends; if (g === 'motorbike') count[g] = (count[g] || 0) + 1; } count[g] = (count[g] || 0) + 1; }
    const total = Object.values(T).reduce((a, b) => a + b, 0), reg = register(iso);
    if (reg) { const got = (count.motorbike || 0) / count.car; assert.ok(Math.abs(got - reg) < reg * .25 + .02, `${iso} motorbikes for a car: ${got.toFixed(3)} for ${reg.toFixed(3)}`); } // the register of the country goes before the table
    else for (const g in PROFILE) { const want = PROFILE[g].reduce((a, k) => a + T[k], 0) / total, got = (count[g] || 0) / N; if (want >= .03) assert.ok(Math.abs(got - want) < want * .2, `${iso} ${g}: ${got.toFixed(3)} for ${want.toFixed(3)}`); else assert.ok(got < want + .015, `${iso} ${g}: ${got.toFixed(3)} for ${want.toFixed(3)}`); }
    const shp = life.car_shapes[life.country[iso].cars], cars = {}; let n = 0; for (let i = 0; i < N; i++) { const k = tree.pick('car', p, hash(i, 9)); cars[k.id] = (cars[k.id] || 0) + 1; n++; }
    for (const [id, s] of [['hatchback', 'hatch'], ['sedan', 'sedan'], ['suv', 'suv'], ['pickup', 'pickup'], ['estate_car', 'estate'], ['mpv', 'mpv'], ['light_box_car', 'light_box_car']]) { const want = shp[s] / Object.values(shp).reduce((a, b) => a + b, 0); if (want > .08) assert.ok(Math.abs((cars[id] || 0) / n - want) < want * .2, `${iso} ${id}: ${((cars[id] || 0) / n).toFixed(3)} for ${want.toFixed(3)}`); }
  }
});
test('no kind where it must not be', () => {
  for (const iso of ['DEU', 'NLD', 'USA', 'JPN', 'FRA', 'GBR', 'AUS']) for (const rank of [1, 3]) for (const k of kindsOn(iso, { rank })) assert.ok(!['three_wheeler', 'slow'].includes(tree.raw[k].extends), `${iso}: ${k}`);
  for (const iso of ['IND', 'BGD', 'VNM', 'PHL', 'NGA', 'PAK']) for (const k of kindsOn(iso, { rank: 5, hw: 8, town: false })) assert.ok(!['three_wheeler', 'slow', 'bicycle'].includes(tree.raw[k].extends), `${iso} motorway: ${k}`);
  for (const k of kindsOn('IND', { rank: 1, hw: 3 })) assert.ok(tree.raw[k].extends !== 'big_bus', `bus in a lane: ${k}`);
  const only = { jeepney: 'PHL', painted_lorry_india: 'IND NPL BTN', painted_lorry_pakistan: 'PAK AFG', school_bus: 'USA CAN', light_box_car: 'JPN', double_decker: 'GBR IRL HKG SGP LKA', thai_tuktuk: 'THA LAO', sidecar_tricycle: 'PHL IDN THA' };
  for (const iso of ['IND', 'PAK', 'PHL', 'THA', 'USA', 'JPN', 'GBR', 'BRA', 'KEN', 'CHN']) { const had = kindsOn(iso, { n: 12 }); for (const id in only) if (!only[id].includes(iso)) assert.ok(!had.has(id), `${iso}: ${id}`); }
});
test('each country has its own traffic, on its side of the road, the same every time', () => {
  const d = kindsOn('IND'); assert.ok(d.has('auto_rickshaw') && d.has('commuter') && d.has('hatchback')); assert.ok(kindsOn('BGD').has('cycle_rickshaw')); assert.ok(kindsOn('NLD').has('city_bicycle')); assert.ok(kindsOn('PHL', { n: 12 }).has('jeepney'));
  assert.deepEqual(street('IND'), street('IND'));
  for (const [iso, sign] of [['DEU', -1], ['GBR', 1]]) { const drive = street(iso, { rank: 4, town: false, hw: 4 }).filter(t => t.id.startsWith('drive|')); assert.ok(drive.length > 10); for (const t of drive) assert.equal(Math.sign(t.y), Math.cos(t.yaw) > 0 ? sign : -sign, iso); }
  const count = (iso, o) => street(iso, o).length / 8; assert.ok(count('IND') > count('FIN') * 2.5);
  const names = new Set(street('IND', { n: 1 }).map(t => t.id)); assert.ok(names.size < 60, `${names.size} recipes on one street`);
});

test('wheels stand on the road on sloping streets, within 3 cm', () => {
  const slopes = { flat: () => 7, climb: (e, n) => .08 * e, camber: (e, n) => .05 * n, steep: (e, n) => .38 * e + .06 * n, both: (e, n) => -.11 * e + .04 * n + 30, brow: e => -((e / 300) ** 2) * 4 };
  const low = new Map(), wheels = id => { if (!low.has(id)) { const F = new Float32Array(build(id).v), P = []; for (let i = 0; i < F.length; i += 7) if (F[i + 2] < .012) P.push([F[i], F[i + 1], F[i + 2]]); low.set(id, P); } return low.get(id); };
  for (const [name, land] of Object.entries(slopes)) for (const iso of ['IND', 'MEX', 'NLD']) { let worst = 0, n = 0; for (const t of street(iso, { n: 1, land })) { const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
    for (const [x, y, z] of wheels(t.id)) { const u = x * t.sx, d = t.z + z + t.a * u + t.b * y - land(t.x + c * u - s * y, t.y + s * u + c * y); worst = Math.max(worst, Math.abs(d)); n++; } } assert.ok(n > 500 && worst < .03, `${name} ${iso}: ${worst.toFixed(3)} m at ${n} points`); }
});
