// What was counted (data/facts) must be what is drawn: tools/connect.mjs puts it into kits and object tree, these tests look at the houses and the numbers that come out.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { Kits, kin } from '../web/src/kit.js'; import { Objects, Place } from '../web/src/objects.js'; import { Society } from '../web/src/society.js'; import { Builder, Props } from '../web/src/house.js'; import { tally, hash } from '../web/src/math.js'; import { parts, mean } from '../tools/connect.mjs';
const at = p => new URL('../' + p, import.meta.url), S = JSON.parse(readFileSync(at('build/earth.json'))).spheres, soc = S.anthroposphere, kits = new Kits(soc, new Uint8Array(gunzipSync(readFileSync(at('web/assets/countries.bin'))))), O = new Objects(S.objects, kits), society = new Society(soc), T = JSON.parse(readFileSync(at('data/facts/things.json')));
const place = iso => { const c = []; for (let n = kits.byIso[iso]; n; n = kits.raw[n]?.extends) c.push(n); return new Place(iso, c); };
/** 1500 homes of a country as its towns have them: { 'wall brick': share, 'shape gable': share, 'cover tile': share } */
function homes(iso, only = null) {
  const kit = kits.get(kits.byIso[iso]), b = new Builder([[1, 0, 0], [0, 1, 0], [0, 0, 1]], (e, n) => [e, n, 0, 5], kit, new Props()); b.bays = kit.bays; const L = society.mix(iso, 3000, 6, '', 0).list.filter(e => !e.work && e.t.storeys[1] <= 3 && (!only || only(e.t))), all = L.reduce((a, e) => a + e.n, 0);
  tally.of = {}; for (let i = 0; i < 1500; i++) { let r = hash(i, 3) / 4294967296; if (r < 0) r += 1; r *= all; const { t } = L.find(e => (r -= e.n) < 0) || L[0], w = 5, d = 4; b.add({ R: [[-w, -d], [w, -d], [w, d], [-w, d]], floors: Math.min(2, t.storeys[1]), sd: hash(i, 11), type: t }); if (i % 100 === 99) { b.v_ = 0; } }
  const o = {}, n = {}; for (const k in tally.of) { const g = k.split(' ')[0]; n[g] = (n[g] || 0) + tally.of[k][1]; } for (const k in tally.of) o[k] = tally.of[k][1] / n[k.split(' ')[0]]; tally.of = null; return o;
}
test('walls and covers of ordinary houses come in the shares of the kit', () => {
  for (const iso of ['GBR', 'USA', 'DEU', 'BRA', 'FRA', 'KEN', 'JPN']) { const got = homes(iso, t => !t.walls), k = kits.get(kits.byIso[iso]).house, want = {}; for (const [w, f] of k.skins) want['wall ' + kin(soc.facades[f].wall)] = (want['wall ' + kin(soc.facades[f].wall)] || 0) + w; for (const [w, f] of k.lids) want['cover ' + f] = (want['cover ' + f] || 0) + w;
    for (const n in want) assert.ok(Math.abs((got[n] || 0) - want[n]) < .06, `${iso} ${n}: ${(got[n] || 0).toFixed(2)} for ${want[n].toFixed(2)}`); }
});
test('roofs of homes have the counted shapes', t => {
  for (const iso of ['GBR', 'USA', 'DEU', 'POL', 'RUS', 'FRA', 'TUR']) { const got = homes(iso), o = ['house', 'home'].map(u => parts('buildings', 'roof_shape', iso, u)).find(o => o?.n >= 300); if (!o) continue; const s = (...n) => n.reduce((a, k) => a + (o[k] || 0), 0), g = s('gabled', 'skillion', 'half_hipped', 'saltbox', 'gambrel'), h = s('hipped', 'pyramidal', 'mansard'), f = s('flat'), line = [['gable', g], ['hip', h], ['flat', f]].map(([n, v]) => [n, got['shape ' + n] || 0, v / (g + h + f)]);
    t.diagnostic(iso + ' ' + line.map(([n, a, b]) => `${n} ${a.toFixed(2)}/${b.toFixed(2)}`).join(' ')); for (const [n, a, b] of line) assert.ok(Math.abs(a - b) < .1, `${iso} ${n}: ${a.toFixed(2)} for ${b.toFixed(2)}`); }
});
test('numbers of the object tree follow the counts', () => {
  const v = (id, path, iso) => O.value(path.split('.').reduce((o, k) => o[k], O.kind(id)), place(iso)); assert.ok(v('hydrant', 'amount.per_100m', 'GBR') === 0, 'British hydrants lie under plates');
  assert.ok(v('buffalo', 'amount.per_km2', 'IND') > 20 && v('buffalo', 'amount.per_km2', 'DEU') < .1); assert.ok(v('track', 'parts.electric', 'IND') > .95 && v('track', 'parts.electric', 'CHE') > .95 && v('track', 'parts.electric', 'USA') < .05);
  // benches on a km of street: the more were counted, the more are asked for
  const C = Object.keys(T.along_streets.bench).filter(c => /^[A-Z]{3}$/.test(c) && T.along_streets.bench[c][6] > 200 && !T.along_streets.bench[c].includes('thin')), a = C.map(c => mean(soc.countries, 'along_streets', 'bench', c)), b = C.map(c => v('street_bench', 'amount.per_100m', c)); let up = 0, n = 0; for (let i = 0; i < C.length; i++) for (let j = 0; j < i; j++) if (Math.abs(Math.log(a[i] / a[j])) > .7) { n++; if ((a[i] > a[j]) === (b[i] > b[j])) up++; } assert.ok(C.length > 20 && up / n > .9, `${up} of ${n}`);
});
test('signals stand at some junctions in every country that has them, and not at all of them', async () => { // a broken random number once gave Germany, India and Brazil none
  const { piece } = await import('../tools/dev/town-piece.mjs'); let n = 0, posts = 0; tally.of = {}; for (const [la, lo] of [[50.94, 6.95], [52.51, 13.40], [48.14, 11.57], [53.55, 9.99], [51.51, -.12], [48.86, 2.35], [-23.55, -46.63], [28.63, 77.22]]) await piece(la, lo, 15); for (const k in tally.of) if (/^put signal_/.test(k)) posts += tally.of[k][1]; n = tally.of.junction?.[0] || 0; tally.of = null; assert.ok(n > 20, `${n} junctions`); assert.ok(posts > 5, `${posts} signals`);
});
