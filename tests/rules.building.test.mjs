// The choosing rule of web/src/rules/building.js at 64 places. What is "really common" at each is written from general knowledge, not measured, and the shares in the
// tree were not fitted by any program: a pass says the rule is sensible there, not that it is right. Europe's houses against flats are Eurostat 2023 (in the tree).
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { Kits } from '../web/src/kit.js'; import { Objects } from '../web/src/objects.js'; import { weights, building, look, LEAST, complete } from '../web/src/rules/building.js';
const A = new URL('../web/assets/', import.meta.url), tree = JSON.parse(readFileSync(new URL('../build/earth.json', import.meta.url))), kits = new Kits(tree.spheres.anthroposphere, new Uint8Array(gunzipSync(readFileSync(new URL('countries.bin', A))))), O = new Objects(tree.spheres.objects, kits), H = i => Math.imul(i + 1, 2654435761) >>> 0;

// name | lat lon | climate | setting | income | kinds of which at least `least` of the buildings are | least | roof: flat or pitched, mostly | kinds that would be wrong | more facts
const PLACES = `
norway fjord village|61.2 7.1|Dfb|village|70|painted_board_house modern_row_house central_european_house suburban_two_storey western_walkup|.5|p|medina_house tube_house gulf_villa|snow=.8 forest=.5
sweden small town|59.3 15.2|Dfb|town|60|painted_board_house western_walkup modern_row_house new_mid_rise panel_five perimeter_block|.6|p|rect_thatch_house gulf_villa
english suburb|52.6 -1.1|Cfb|edge|52|brick_terrace modern_row_house central_european_house suburban_two_storey western_walkup stone_cottage|.6|p|panel_five gulf_villa log_farmhouse
irish country|53.3 -8.5|Cfb|farm|100|stone_cottage long_house suburban_two_storey american_farmhouse|.5|p|courtyard_farm medina_house
flemish road|50.9 3.9|Cfb|edge|60|gabled_town_house brick_terrace central_european_house modern_row_house western_pavilion|.6|p|round_hut tube_house
north german village|53.1 9.0|Cfb|village|60|central_european_house timber_frame_farm long_house|.55|p|medina_house korean_villa|snow=.1
bavarian alps|47.6 11.1|Dfb|village|60|alpine_farmhouse central_european_house timber_frame_farm|.6|p|sheet_shack panel_five|snow=.7 forest=.4
polish suburb|52.2 20.9|Dfb|edge|40|central_european_house panel_five new_mid_rise cube_house|.6||gulf_villa
russian village|56.5 38.0|Dfb|village|30|log_farmhouse|.4|p|rect_thatch_house gulf_villa|snow=.7 forest=.5
ukrainian estate|50.4 30.6|Dfb|core|15|panel_five new_mid_rise|.6|f|stone_cottage
provence village|43.8 5.4|Csa|village|50|western_pavilion mediterranean_farm stone_cottage|.6|p|panel_five log_farmhouse
andalusian village|37.0 -5.4|Csa|village|40|latin_patio_house western_pavilion mediterranean_farm polykatoikia western_walkup stone_cottage|.6||log_farmhouse
athens|37.98 23.7|Csa|town|32|polykatoikia western_walkup new_mid_rise balkan_family_house|.6|f|log_farmhouse long_house
german city core|50.1 8.68|Cfb|core|60|perimeter_block new_mid_rise western_walkup|.55||rect_thatch_house
usa suburb|40.0 -83.0|Dfa|edge|80|suburban_two_storey ranch_house wood_bungalow american_farmhouse new_mid_rise|.7|p|panel_five medina_house tube_house
usa farm|41.5 -93.5|Dfa|farm|80|american_farmhouse ranch_house suburban_two_storey|.6|p|courtyard_farm|snow=.4
new england village|43.5 -72.0|Dfb|village|80|american_farmhouse suburban_two_storey wood_bungalow ranch_house|.6|p|medina_house|snow=.6 forest=.7
canada suburb|45.5 -75.7|Dfb|edge|55|suburban_two_storey ranch_house modern_row_house wood_bungalow american_farmhouse new_mid_rise|.7|p|round_hut|snow=.7
mexico town|19.3 -99.0|Cwb|town|22|latin_shop_house latin_patio_house brick_informal_house modern_row_house western_walkup|.6|f|log_farmhouse rect_thatch_house
guatemala highland|14.8 -91.5|Cwb|village|12|andean_adobe_house latin_patio_house brick_informal_house latin_shop_house sheet_roof_block|.5||panel_five
caribbean village|18.1 -77.3|Aw|village|11|caribbean_wood_house wood_bungalow sheet_roof_block hall_church|.5|p|courtyard_farm
bogota edge|4.5 -74.15|Cfb|edge|17|brick_informal_house modern_row_house latin_patio_house sheet_shack|.5||log_farmhouse|density=20000
amazon village|-3.4 -65.0|Af|village|10|river_stilt_house sheet_roof_block rect_thatch_house|.5|p|panel_five|flood=.7
andean village|-15.8 -70.0|BSk|village|12|andean_adobe_house latin_patio_house brick_informal_house stone_cottage|.6||tube_house
lima coast edge|-12.0 -77.1|BWh|edge|15|brick_informal_house latin_patio_house latin_shop_house sheet_shack modern_row_house|.6|f|long_house
brazil suburb|-23.6 -46.5|Cfa|edge|19|brick_informal_house modern_row_house middle_class_villa latin_shop_house|.5||log_farmhouse
pampa farm|-36.0 -62.0|Cfa|farm|25|estancia_house|.45|p|round_hut
chile south|-41.5 -72.9|Cfb|edge|30|suburban_two_storey modern_row_house wood_bungalow western_walkup latin_patio_house|.4||gulf_villa
moroccan ksar|31.5 -4.4|BWh|village|9|kasbah_house medina_house|.5|f|log_farmhouse long_house|forest=0
algerian town|36.3 4.6|Csa|town|14|medina_house latin_shop_house polykatoikia brick_informal_house flat_mosque|.4|f|log_farmhouse
nile delta|30.8 31.0|BWh|village|14|egyptian_infill_block village_brick_house brick_informal_house latin_shop_house medina_house|.6|f|rect_thatch_house log_farmhouse|forest=0
sahel village|13.5 2.1|BSh|village|1.5|earth_compound|.5|f|long_house panel_five|forest=.02
ghana town|6.7 -1.6|Aw|town|6|compound_room_row sheet_roof_block middle_class_villa latin_shop_house|.7|p|log_farmhouse
lagos suburb|6.6 3.3|Aw|edge|6|compound_room_row sheet_roof_block middle_class_villa sheet_shack|.7|p|long_house
cameroon forest|4.0 12.5|Am|village|3.5|sheet_roof_block rect_thatch_house|.5|p|earth_compound|forest=.8
ethiopian highland|9.0 39.5|Cwb|village|2.5|round_hut sheet_roof_block|.6|p|panel_five
kenyan highland|-0.4 36.9|Cwb|village|5|sheet_roof_block middle_class_villa compound_room_row|.5|p|gulf_villa
tanzania coast|-6.8 39.2|Aw|edge|3.5|sheet_roof_block compound_room_row rect_thatch_house sheet_shack|.6|p|long_house
congo town|-4.3 15.4|Aw|edge|1.3|sheet_roof_block sheet_shack rect_thatch_house|.6|p|panel_five
malawi village|-13.9 33.8|Cwa|village|1.6|rect_thatch_house sheet_roof_block|.6|p|panel_five
south african township|-26.2 27.9|Cwb|edge|15|township_house_row sheet_shack brick_veneer_house ranch_house|.5|p|long_house
madagascar highland|-19.0 47.0|Cwb|village|1.6|mud_tile_house rect_thatch_house|.5|p|panel_five
saudi suburb|24.8 46.6|BWh|edge|55|gulf_villa|.6|f|log_farmhouse|forest=0
iranian town|32.7 51.7|BWk|town|16|iranian_yard_house tehran_apartment|.7|f|log_farmhouse|forest=0
amman|31.95 35.9|BSk|town|11|tehran_apartment balkan_family_house polykatoikia latin_shop_house medina_house|.4|f|long_house
uzbek village|40.0 65.5|BWk|village|9|central_asian_house iranian_yard_house|.6||rect_thatch_house
mongolian edge|47.9 106.9|Dwc|edge|13|nomad_tent panel_five north_china_yard_house|.4||tube_house|snow=.3
indian village|26.5 80.3|Cwa|village|8|village_brick_house mud_tile_house|.6|f|log_farmhouse long_house
indian town|22.7 75.9|Cwa|town|9|indian_bazaar_house indian_apartment_block village_brick_house|.6|f|log_farmhouse
kerala|10.2 76.4|Am|village|11|village_brick_house mud_tile_house middle_class_villa indian_apartment_block sheet_roof_block|.4||panel_five
bangladesh village|24.0 90.0|Aw|village|7|tin_mound_house mud_tile_house|.5|p|log_farmhouse|flood=.8
nepal hill|28.0 84.0|Cwb|village|4.5|stone_cottage mud_tile_house village_brick_house|.5|p|panel_five
hanoi edge|21.0 105.8|Cwa|edge|13|tube_house village_concrete_house|.6||log_farmhouse
bangkok town|13.75 100.5|Aw|town|20|concrete_shophouse village_concrete_house|.5||log_farmhouse
cambodia village|12.5 105.0|Aw|village|5|khmer_stilt_house|.45|p|panel_five|flood=.6
java village|-7.5 110.2|Am|village|13|malay_kampung_house middle_class_villa village_concrete_house rect_thatch_house sheet_roof_block modern_row_house|.3|p|log_farmhouse
malaysia suburb|3.1 101.6|Af|edge|32|modern_row_house|.3|p|log_farmhouse
japan suburb|35.7 139.4|Cfa|edge|45|japanese_house japanese_gallery_flats|.55|p|rect_thatch_house panel_five
korea city|37.55 127.0|Dwa|town|48|korean_villa chinese_walkup new_mid_rise|.5|f|log_farmhouse
north china village|38.5 115.0|Dwa|village|15|north_china_yard_house village_concrete_house|.6||log_farmhouse
south china village|27.0 113.0|Cfa|village|16|village_concrete_house|.5||log_farmhouse
australian suburb|-33.8 150.9|Cfa|edge|60|brick_veneer_house|.35|p|panel_five medina_house
queensland town|-19.3 146.8|Aw|village|55|queenslander brick_veneer_house outback_house|.6|p|long_house
samoa village|-13.9 -171.8|Af|village|6|pacific_house sheet_roof_block|.7|p|panel_five`.trim().split('\n').map(line => {
  const [name, at, climate, setting, income, kinds, least, roof, wrong, more = ''] = line.split('|'), [lat, lon] = at.split(' ').map(Number), facts = { place: O.place(lat, lon, climate), setting, income: +income };
  for (const m of more.split(' ').filter(Boolean)) { const [k, v] = m.split('='); facts[k] = +v; }
  return { name, facts, kinds: kinds.split(' '), least: +least, roof, wrong: wrong.split(' ') };
});
const N = 300;
const sample = facts => { const list = weights(O, facts); return Array.from({ length: N }, (_, i) => building(O, facts, H(i), H(i), 'dwelling', list)); };

test('64 places, every one with kinds of its own', () => {
  assert.ok(PLACES.length >= 60, PLACES.length); const bad = [];
  for (const { name, facts, kinds, least, roof, wrong } of PLACES) {
    for (const k of [...kinds, ...wrong]) assert.ok(O.raw[k], `${name}: no kind ${k}`);
    const all = sample(facts); assert.ok(all.every(Boolean), name); const n = {}; for (const b of all) n[b.kind] = (n[b.kind] || 0) + 1;
    const top = Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${(v / N).toFixed(2)}`).join(', ');
    const got = kinds.reduce((s, k) => s + (n[k] || 0), 0) / N, flat = all.filter(b => b.roof.family === 'flat').length / N, no = wrong.filter(k => n[k] > N * .03);
    if (got < least) bad.push(`${name}: expected ${got.toFixed(2)} < ${least} | ${top}`); if (no.length) bad.push(`${name}: wrong ${no} | ${top}`);
    if (roof === 'f' && flat < .5 || roof === 'p' && flat > .5) bad.push(`${name}: flat roofs ${flat.toFixed(2)} | ${top}`);
  }
  assert.equal(bad.length, 0, '\n' + bad.join('\n'));
});
test('every building is possible: pitch enough for its covering, earth only where dry, finite numbers', () => {
  for (const { name, facts } of PLACES) for (const b of sample(facts)) {
    const r = b.roof; assert.ok(r.family === 'flat' ? r.pitch === 0 : r.pitch >= 4 && r.pitch <= 60, `${name} ${b.kind}: ${r.family} ${r.material} ${r.pitch}`);
    if (r.material === 'earth') assert.ok(complete(facts).rain <= 600, `${name} ${b.kind}: earth roof in the rain`);
    assert.ok(b.floors >= 1 && b.floors <= 12 && b.height > 1 && b.height < 45, `${name} ${b.kind}: ${b.floors} floors ${b.height}`);
    assert.ok(b.window.share >= 0 && b.window.share <= .65); assert.match(b.wall.colour, /^#[0-9a-f]{6}$/i); assert.match(r.colour, /^#[0-9a-f]{6}$/i);
    for (const k of ['size', 'base', 'balcony', 'things']) assert.ok(b[k], k);
  }
});
test('the same facts and numbers give the same building', () => { const f = PLACES[3].facts; assert.deepEqual(building(O, f, 123), building(O, f, 123)); });
test('a planned row shares storeys and roof, plots built one by one do not', () => {
  const f = PLACES.find(p => p.name === 'english suburb').facts, k = O.kind('brick_terrace'), row = Array.from({ length: 12 }, (_, i) => look(k, f, H(i), 77));
  for (const b of row) for (const p of ['floors', 'floorM']) assert.equal(b[p], row[0][p]);
  for (const b of row) assert.deepEqual([b.roof.family, b.roof.material, b.roof.pitch, b.wall.material], [row[0].roof.family, row[0].roof.material, row[0].roof.pitch, row[0].wall.material]);
  const s = PLACES.find(p => p.name === 'mexico town').facts, alone = Array.from({ length: 30 }, (_, i) => look(O.kind('latin_shop_house'), s, H(i), H(i)));
  assert.ok(new Set(alone.map(b => b.floors)).size > 1 && new Set(alone.map(b => b.wall.colour)).size > 2);
});
test('cold and heat, wet and dry move the parts the right way', () => {
  const k = O.kind('central_european_house'), place = O.place(50, 10, 'Cfb'), at = m => look(k, { place, setting: 'village', ...m }, 9);
  assert.ok(at({ snow: 1 }).roof.pitch >= at({ snow: 0 }).roof.pitch); assert.ok(at({ rain: 2500 }).roof.eave > at({ rain: 150 }).roof.eave);
  assert.ok(at({ coldest: -20 }).window.share < at({ coldest: 22, hottest: 28 }).window.share); assert.ok(at({ coldest: -20 }).wall.thick > at({ coldest: 8 }).wall.thick);
  assert.ok(LEAST.thatch_grass > LEAST.sheet_zinc);
});
test('there are non-dwellings everywhere', () => { for (const { name, facts } of PLACES) { const list = weights(O, facts, 'premises'); assert.ok(list.length >= 5, `${name}: ${list.length}`); assert.ok(building(O, facts, 5, 5, 'premises', list), name); } });

// ---------------------------------------------------------------- roofs over any outline (web/src/house.js: crown)
import { Builder, crown, fromPlan } from '../web/src/house.js';
/** how often each edge is walked one way more than the other: what is left is the open border */
const border = faces => { const E = new Map(), k = q => q.map(v => v.toFixed(3)).join(','); for (const { p } of faces) p.forEach((a, i) => { const x = k(a), y = k(p[(i + 1) % p.length]), id = x < y ? x + ' ' + y : y + ' ' + x; E.set(id, (E.get(id) || 0) + (x < y ? 1 : -1)); }); return [...E].filter(e => e[1]).map(e => e[0].split(' ').map(s => s.split(',').map(Number))); };
const OUTLINES = { court: [[[0, 0], [30, 0], [32, 26], [-2, 24]], [[[8, 8], [8, 18], [22, 18], [22, 8]]]], trapezium: [[[0, 0], [14, 0], [11, 9], [1, 10]], []], triangle: [[[0, 0], [12, 0], [3, 10]], []], pentagon: [[[0, 0], [10, 0], [13, 7], [5, 12], [-2, 6]], []] };
test('roofs over courts and crooked plots sit on the outline, with no gap', () => {
  for (const [name, [R, holes]] of Object.entries(OUTLINES)) {
    const F = crown(R, holes, 35); assert.ok(F, name); for (const e of border(F)) for (const p of e) assert.ok(Math.abs(p[2]) < 1e-9 && [R, ...holes].some(r => r.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < .002)), `${name}: open edge above the eaves at ${p}`);
    const top = Math.max(...F.flatMap(f => f.p.map(p => p[2]))); assert.ok(top > 1 && top <= 6, `${name}: ${top}`);
    for (const { p } of F) assert.ok(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0) > 0, `${name}: a face looks down`);
  }
  assert.equal(crown([[0, 0], [10, 0], [10, 7], [0, 7]], [], 35, 'gable'), null); assert.equal(crown(OUTLINES.triangle[0], [], 35, 'flat'), null);
});
test('the roof families of a rectangle are closed solids', () => {
  for (const f of ['half_hip', 'gablet', 'gambrel', 'mansard', 'vault', 'swept', 'swept_hip']) { const F = crown([[0, 0], [12, 0], [12, 8], [0, 8]], [], 40, f); assert.ok(F?.length >= 4, f); assert.equal(border(F).length, 0, `${f} is open`); }
});
test('the builder draws them: more triangles than the flat lid, every number finite, nothing below ground', () => {
  const at = (e, n) => [e, n, 0, 10], kit = kits.at(50, 10);
  const build = o => { const B = new Builder([[1, 0, 0], [0, 1, 0], [0, 0, 1]], at, kit, null); B.bays = kit.bays; B.add({ floors: 2, sd: 12345, core: 0, front: null, ...o }); return B.done(); };
  for (const [name, [R, holes]] of Object.entries(OUTLINES)) {
    const flat = build({ R, holes }), roofed = build({ R, holes, pitch: 35 }); assert.ok(flat && roofed, name); const f = new Float32Array(roofed.v); let top = 0;
    for (let i = 0; i < f.length; i += 8) { assert.ok(Number.isFinite(f[i]) && Number.isFinite(f[i + 1]) && Number.isFinite(f[i + 2]) && f[i + 2] > -3, name); top = Math.max(top, f[i + 2]); }
    assert.ok(top > 6 && top < 14, `${name}: top ${top}`); assert.ok(roofed.i.length <= flat.i.length + 60, `${name}: ${flat.i.length / 3} -> ${roofed.i.length / 3} triangles`);
  }
  assert.ok(build({ R: [[0, 0], [12, 0], [12, 8], [0, 8]], pitch: 45, family: 'mansard' }).i.length > 0);
});
test('a house of the block rules (x east, y south) turns the right way round', () => {
  const o = fromPlan({ p: [0, 0, 20, 0, 20, 15, 0, 15], hole: [5, 5, 15, 5, 15, 10, 5, 10], floors: 3, height: 9.4 }, (x, y) => [x, -y]), turn = R => R.reduce((s, a, i) => s + a[0] * R[(i + 1) % R.length][1] - R[(i + 1) % R.length][0] * a[1], 0);
  assert.ok(turn(o.R) > 0 && turn(o.holes[0]) < 0); assert.equal(o.floors, 3); assert.equal(o.H, 9.4); assert.ok(crown(o.R, o.holes, 30));
});
