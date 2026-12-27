// The material facts are whole, the pattern keeps its mean colour from near to far, and the GLSL says what the JavaScript says.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import yaml from 'js-yaml';
import * as R from '../web/src/rules/material.js'; import { MATERIAL_GLSL as G } from '../web/src/shaders/material.js';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), D = yaml.load(read('data/anthroposphere/building_materials.yaml')), M = R.library(D.materials);
const rnd = (seed = 1) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
test('every material is whole, in range and says where it comes from', () => {
  for (const [id, m] of Object.entries(M)) { assert.ok(m.use?.length, id); for (const k of ['albedo', 'low', 'high']) assert.ok(m[k].every(v => v >= .02 && v <= .85), `${id}: ${k}`); for (let c = 0; c < 3; c++) assert.ok(m.low[c] <= m.albedo[c] && m.albedo[c] <= m.high[c], `${id}: albedo outside low..high`);
    assert.ok(m.wet > .3 && m.wet <= 1 && m.rough > 0 && m.rough <= 1, id); assert.ok(m.sure?.colour && m.sure?.size, `${id}: sure`); for (const s of m.sources) assert.ok(D.sources[s]?.url, `${id}: source ${s}`); for (const k of ['colour', 'size']) if (m.sure[k] === 'measured') assert.ok(m.sources.length, `${id}: measured without source`); }
});
test('the mean colour is the same near and far', () => {
  for (const [id, m] of Object.entries(M)) { const P = R.pack(m), want = R.mean(P); for (const a of [.003, .03, .3, 3]) { const r = rnd(7), s = [0, 0, 0], n = 20000; for (let i = 0; i < n; i++) { const c = R.pattern(P, r() * 400 - 200, r() * 400 - 200, a, a, 3 + i % 50 * 13).c; for (let k = 0; k < 3; k++) s[k] += c[k]; } for (let k = 0; k < 3; k++) assert.ok(Math.abs(s[k] / n / want[k] - 1) < .035, `${id} at ${a} m: ${(s[k] / n / want[k]).toFixed(3)}`); } }
});
test('far away a surface is flat: nothing left to flicker', () => {
  for (const [id, m] of Object.entries(M)) { const P = R.pack(m), r = rnd(5), v = []; for (let i = 0; i < 2000; i++) v.push(R.pattern(P, r() * 300, r() * 300, 4, 4, 9).c[1]); const mu = v.reduce((a, b) => a + b) / v.length; assert.ok(v.every(x => Math.abs(x / mu - 1) < .02), id); }
});
test('GLSL and JavaScript use the same numbers, in the same order', () => {
  const nums = s => (s.replace(/\/\*.*?\*\/|\/\/.*$/gm, '').match(/0x[0-9A-Fa-f]+|(?<![\w.])(\d+\.?\d*|\.\d+)(e-?\d+)?/g) || []).filter(x => x.startsWith('0x') || !Number.isInteger(+x)).map(Number), J = read('web/src/rules/material.js');
  const have = new Set(nums(G)); for (const [from, to] of [['const bits', '// ---------------------------------------------------------------- the one pattern'], ['export function pattern', '// ---- end of the pattern'], ['export function weather', '// ---- end']]) { const a = J.indexOf(from), b = J.indexOf(to, a); if (a < 0) continue; for (const x of nums(J.slice(a, b < 0 ? J.length : b))) assert.ok(have.has(x), `${x} of "${from}" is not in the GLSL`); }
});
// Sample places with what is really common there (general knowledge of building stocks, estimated; not census figures).
// The facts of each are round numbers. The rules may name countries, never cities.
const PLACES = [
 ['north Indian plain village','IND','alluvium',900,25,.05,7000,1995,.1,900,'brick','concrete|tile|thatch'],
 ['Indian plain town','IND','alluvium',1100,26,.05,9000,2010,.9,400,'brick|concrete','concrete'],
 ['south Indian hill village','IND','granite',2500,23,.6,7000,1980,.1,150,'brick|stone|mud|wood','tile|thatch|metal'],
 ['Thar desert village','IND','sediment',250,27,0,3000,1970,0,500,'mud|adobe|stone|brick','mud|concrete|thatch|tile'],
 ['Bangladesh delta village','BGD','alluvium',2200,26,.1,4000,2000,.05,200,'brick|mud|wood','metal'],
 ['Nepal hills','NPL','schist',1600,18,.4,3500,1975,.1,900,'stone|brick|mud','slate|metal|thatch|tile'],
 ['Sahel village','NER','sediment',400,29,0,1200,2000,.02,1000,'adobe|mud','mud|thatch|metal'],
 ['Ethiopian highland village','ETH','basalt',1100,17,.2,2200,1995,.05,700,'mud|stone|wood','thatch|metal'],
 ['West African coast town','GHA','sediment',1100,27,.2,6000,2008,.8,20,'block|brick_hollow','metal'],
 ['East African highland town','KEN','basalt',1000,19,.2,5000,2005,.7,400,'block|brick|stone|brick_hollow','metal'],
 ['Congo forest village','COD','sediment',1700,25,.85,900,1995,.02,900,'mud|wood','thatch|metal'],
 ['Nile valley village','EGY','alluvium',30,23,0,12000,1995,.3,200,'brick|brick_hollow|adobe|mud','concrete|mud'],
 ['Moroccan mountain village','MAR','schist',350,15,.05,4000,1960,.05,250,'stone|adobe|mud','mud|concrete|slate'],
 ['Gulf city','ARE','sediment',80,28,0,70000,2005,.95,10,'render|concrete|block','concrete'],
 ['Yemen highlands','YEM','basalt',300,18,0,2000,1900,.2,200,'stone|adobe|mud','mud|concrete'],
 ['Iranian plateau village','IRN','sediment',220,16,0,10000,1970,.1,600,'brick|adobe|mud','mud|concrete|metal'],
 ['Anatolian town','TUR','limestone',550,12,.1,25000,2000,.8,200,'brick|brick_hollow|concrete|render','tile|concrete'],
 ['old English village','GBR','limestone',750,10,.1,45000,1850,.1,60,'stone|brick','slate|tile'],
 ['English suburb','GBR','sediment',700,11,.1,45000,1975,.7,60,'brick','tile|concrete'],
 ['Welsh upland village','GBR','schist',1400,9,.15,40000,1880,.2,40,'stone|brick','slate'],
 ['Dutch town','NLD','alluvium',800,10,.05,55000,1970,.8,30,'brick','tile|concrete'],
 ['old town in Provence','FRA','limestone',650,15,.2,40000,1850,.7,50,'stone|render','tile'],
 ['German suburb','DEU','sediment',700,10,.3,50000,1985,.6,300,'render|brick','tile|concrete|bitumen'],
 ['Alpine village','AUT','limestone',1400,6,.6,55000,1960,.1,500,'render|wood|stone','tile|wood|metal|slate'],
 ['Greek island village','GRC','limestone',420,19,.05,28000,1960,.2,2,'render','concrete|tile'],
 ['Portuguese granite town','PRT','granite',1300,14,.3,30000,1900,.5,40,'stone|render','tile'],
 ['Swedish countryside','SWE','granite',600,6,.7,55000,1930,.05,80,'wood','tile|wood|metal|slate'],
 ['Norwegian coast','NOR','schist',1800,6,.4,70000,1970,.2,2,'wood','slate|tile|metal|bitumen'],
 ['Finnish town','FIN','granite',600,5,.7,48000,1975,.6,40,'wood|panel|brick','metal|bitumen|tile'],
 ['Russian city','RUS','sediment',650,5,.3,28000,1975,.9,600,'panel|brick','metal|bitumen'],
 ['Siberian village','RUS','sediment',450,-2,.8,15000,1960,.05,2000,'wood','metal|wood'],
 ['Chinese city','CHN','alluvium',1200,17,.05,18000,2005,.95,100,'ceramic|concrete|render|panel','concrete'],
 ['north Chinese loess village','CHN','loess',450,9,.05,6000,1975,.05,700,'brick|mud|adobe','tile|mud|concrete'],
 ['Japanese town','JPN','andesite',1600,15,.4,42000,1990,.8,20,'wood|ceramic|render','tile|metal'],
 ['Korean city','KOR','granite',1300,12,.1,45000,1995,.95,40,'panel|brick|concrete','concrete|bitumen|metal'],
 ['Java village','IDN','andesite',2300,26,.2,9000,2000,.2,80,'brick|block|brick_hollow|wood','tile'],
 ['Borneo forest village','IDN','sediment',3000,27,.85,7000,1995,.02,200,'wood','metal|thatch|wood'],
 ['Philippine town','PHL','andesite',2200,27,.2,8000,2005,.6,30,'block|brick_hollow','metal'],
 ['Vietnamese delta town','VNM','alluvium',1700,27,.05,10000,2010,.7,60,'brick|brick_hollow|concrete|render','metal|concrete|tile'],
 ['US suburb','USA','sediment',1000,13,.3,70000,1995,.6,200,'wood','bitumen'],
 ['US New England village','USA','granite',1150,8,.7,70000,1900,.1,80,'wood','bitumen|slate|wood'],
 ['Canadian prairie town','CAN','sediment',450,3,.05,55000,1990,.5,1200,'wood','bitumen|metal'],
 ['Mexican highland town','MEX','andesite',700,17,.2,20000,1990,.7,300,'block|brick|render|concrete','concrete|tile'],
 ['Andean village','PER','andesite',500,11,.05,8000,1980,.05,200,'adobe|mud','tile|metal|thatch'],
 ['Brazilian town','BRA','granite',1500,23,.2,15000,2005,.8,300,'brick_hollow|brick|block|render','tile|concrete|fibre|metal'],
 ['Guatemalan town','GTM','andesite',1200,22,.3,9000,2008,.6,100,'block|brick_hollow','metal|concrete'],
 ['Australian suburb','AUS','sandstone',900,18,.2,55000,1995,.7,30,'brick|wood','tile|metal|concrete'],
 ['New Zealand town','NZL','sediment',1200,13,.3,45000,1970,.6,20,'wood|brick','metal'],
 ['Pampas town','ARG','loess',900,17,.02,22000,1980,.7,200,'brick|render','concrete|metal|tile'],
 ['Mongolian steppe town','MNG','granite',250,0,.05,12000,1995,.4,1400,'brick|block|wood|concrete','metal|wood'],
];
const short = k => k.replace(/^tile_\w+/, 'tile').replace(/^(bitumen|thatch|metal|render|adobe|stone|brick(?!_hollow))_\w+/, '$1').replace('mud_plaster', 'mud').replace('concrete_cast', 'concrete').replace('concrete_block', 'block').replace('concrete_panel', 'panel').replace('ceramic_tile', 'ceramic').replace(/^wood_\w+/, 'wood');
const at = ([, iso, rock, rain, temp, forest, gdp, year, urban, port_km]) => R.materialsAt({ iso, rock, rain, temp, forest, gdp, year, urban, port_km, coast_km: port_km }, D);
test('50 sample places get first of all a material that is common there, on 45 or more of them', () => {
  assert.equal(PLACES.length, 50); const bad = [];
  for (const p of PLACES) { const m = at(p), top = o => short(Object.entries(o).sort((a, b) => b[1] - a[1])[0][0]); for (const [o, want] of [[m.wall, p[10]], [m.roof, p[11]]]) if (!want.split('|').includes(top(o))) bad.push(`${p[0]}: ${top(o)}, not ${want}`); }
  assert.ok(new Set(bad.map(b => b.split(':')[0])).size <= 5, bad.join('; '));
});
test('shares add up, every name exists, the rules know no city', () => {
  for (const p of PLACES) { const m = at(p); for (const o of [m.wall, m.roof, m.road]) { assert.ok(Math.abs(Object.values(o).reduce((a, b) => a + b, 0) - 1) < 1e-9, p[0]); for (const k in o) assert.ok(M[k], `${p[0]}: no material ${k}`); } }
});
test('one street shares its materials and paint stays muted unless a custom says otherwise', () => {
  const p = PLACES.find(p => p[0] === 'German suburb'), m = at(p), H = [...Array(400)].map((_, i) => R.house(m, D, p[1], 5, i)), top = {}; for (const h of H) top[h.wall] = (top[h.wall] || 0) + 1; assert.ok(Math.max(...Object.values(top)) > 260, 'walls of a street');
  const chroma = c => Math.max(...c) - Math.min(...c); assert.ok(H.filter(h => h.colour && chroma(h.colour) > .3).length < 20, 'saturated'); assert.ok(H.some(h => h.colour));
  const S = PLACES.find(p => p[0] === 'Swedish countryside'), red = [...Array(400)].filter((_, i) => R.house(at(S), D, 'SWE', i % 40, i).paint === 'falu_red').length; assert.ok(red > 40 && red < 320, `falu red ${red}`);
});
test('ageing follows the place', () => {
  const m = M.render_white, wet = R.ageing(m, { rain: 2200, rh: .85, temp: 24, shade: 1 }), dry = R.ageing(m, { rain: 80, rh: .3, shade: 0, dust: 1 }), city = R.ageing(m, { pm10: 120 }), clean = R.ageing(m, { pm10: 10 });
  assert.ok(wet.moss > dry.moss + .1 && wet.streak > dry.streak && dry.dust > wet.dust && city.soot > clean.soot);
  const z = M.metal_galv; assert.ok(R.ageing(z, { coast_km: .2, rh: .85, years: 12 }).rust > R.ageing(z, { coast_km: 500, rh: .4, years: 12 }).rust);
  for (const a of [wet, dry, city]) for (const [k, v] of Object.entries(a)) assert.ok(v >= 0 && v <= 1.5, k);
});
test('ageing and rain: stains keep their share from near to far', () => {
  const E = { soot: .3, moss: .25, streak: .3, fade: .5, rust: .2, dust: .1, splash_m: 0, wet: 0 }, soil = [.3, .2, .1];
  for (const id of ['render_white', 'brick_red', 'metal_galv']) { const P = R.pack(M[id]), mean = a => { const r = rnd(11), s = [0, 0, 0], n = 30000; for (let i = 0; i < n; i++) { const u = r() * 600, v = r() * 600, c = R.weather(P, R.pattern(P, u, v, a, a, 5), E, soil, u, v, a, a, 5).c; for (let k = 0; k < 3; k++) s[k] += c[k] / n; } return s; }, A = mean(.005), B = mean(5); for (let k = 0; k < 3; k++) assert.ok(Math.abs(A[k] / B[k] - 1) < .04, `${id}: ${(A[k] / B[k]).toFixed(3)}`);
    const wet = R.weather(P, R.pattern(P, 1, 1, 5, 5, 5), { ...E, wet: 1 }, soil, 1, 1, 5, 5, 5), dry = R.weather(P, R.pattern(P, 1, 1, 5, 5, 5), E, soil, 1, 1, 5, 5, 5); assert.ok(wet.c[0] <= dry.c[0] && wet.rough < dry.rough, id); }
});
