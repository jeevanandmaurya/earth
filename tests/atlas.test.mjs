// The flat map: its scales, its projection, and that every layer names where its numbers come from
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { LAYERS, colour, place, flat, geo } from '../web/src/atlas.js'; import { Society } from '../web/src/society.js'; import { Kits } from '../web/src/kit.js'; import { gunzip } from '../web/src/raster.js';
const tree = JSON.parse(readFileSync(new URL('../build/earth.json', import.meta.url)));
test('places keep their place on the map', () => { for (const [la, lo] of [[0, 0], [48.86, 2.35], [-33.9, 151.2], [80, -179.9]]) for (const z of [0, 7, 17]) { const [x, y] = flat(z, la, lo), [a, b] = geo(z, x, y); assert.ok(Math.abs(a - la) < 1e-6 && Math.abs(b - lo) < 1e-6, `${z}: ${a} ${b}`); } });
test('every layer has a scale, colours and a source', () => { for (const [k, L] of Object.entries(LAYERS)) { assert.equal(L.length, 8, k); assert.ok(L[4] > L[3] && L[7], k); if (L[5] !== 'cat') { assert.equal(place(L, L[3]), 0); assert.equal(place(L, L[4]), 1); assert.ok(!(place(L, NaN) >= 0)); } for (const v of [L[3], L[4]]) { const c = colour(L, v, tree.climate_index.codes); assert.ok(c.length === 3 && c.every(x => x >= 0 && x <= 255), k); } } });
test('countries have numbers, and the map finds the country', async () => {
  const s = new Society(tree.spheres.anthroposphere), kits = new Kits(tree.spheres.anthroposphere, await gunzip(readFileSync(new URL('../web/assets/countries.bin', import.meta.url)))); assert.ok(Object.keys(s.of).length > 200);
  for (const [la, lo, c] of [[48.86, 2.35, 'FRA'], [28.6, 77.2, 'IND'], [6.5, 3.35, 'NGA'], [-23.5, -46.6, 'BRA']]) { assert.equal(kits.iso(la, lo), c); const v = s.of[c]; assert.ok(Math.abs(v.farm + v.industry + v.services - 100) < .5, 'jobs add up to all'); }
});
test('the mix of buildings follows people, height and country', () => {
  const S = new Society(tree.spheres.anthroposphere), at = (...a) => S.mix(...a), has = (m, id) => m.list.find(o => o.t.id === id)?.floor || 0;
  const paris = at('FRA', 27000, 19, 'Cfb', 1970), suburb = at('USA', 2400, 4.7, 'BWh', 1970), herders = at('MNG', 100, 3, 'BSk', 1990); for (const m of [paris, suburb, herders]) assert.ok(Math.abs(m.list.reduce((a, o) => a + o.n, 0) - 1) < 1e-6 && Math.abs(m.list.reduce((a, o) => a + o.floor, 0) - 1) < 1e-6);
  assert.ok(paris.joined > .5 && paris.storeys > 4.5 && has(paris, 'perimeter_block') > .1); assert.ok(suburb.joined < .3 && suburb.storeys < 2.6); assert.ok(has(suburb, 'perimeter_block') < .01 && has(herders, 'yurt') > .03);
  for (const c of Object.keys(S.of)) for (const d of [5, 300, 9000, 60000]) assert.ok(at(c, d, 0, 'Cfa', 1990).list.length, `${c} ${d}: no building fits`); const t = S.pick(paris, 18, 13, 6, .5); assert.ok(t && t.storeys[2] >= 4, 'a tall type where the ground is built high');
});
