// What stands on open land: energy.js and farm.js. The layouts need no terrain: a flat plane around a point stands for a piece of ground.
import test from 'node:test'; import assert from 'node:assert/strict';
import { T, piece as chunk } from '../tools/dev/town-piece.mjs'; import { Mesh } from '../web/src/props.js'; import { read } from '../web/src/thin.js'; import { SHAPES, WHEN, REACH } from '../web/src/things.js';
import * as E from '../web/src/things/energy.js'; import * as F from '../web/src/things/farm.js';
const MADE = { Mesh, PLAIN: 0, TINT: 1, PAINT: 2, GLASS: 3, METAL: 4, LIGHT: 5, TAIL: 6, SIGN: 9, INK: 13, CUT: 14 }, KM = 111320, D = Math.PI / 180;
/** a square of `size` metres whose middle is x, y metres from (lat, lon): the same ground for every square cut out of it */
const env = (lat, lon, size, x = 0, y = 0, main = []) => { const cl = Math.cos(lat * D), la = lat + y / KM, lo = lon + x / KM / cl;
  return { T, tree: T.objects, lat: la, lon: lo, size, main, cities: T.towns.near(lat, lon, 70), worked: () => .6, F: { fromLL: (a, o) => [(o - lon) * KM * cl - x, (a - lat) * KM - y], toLL: (E_, N) => ({ lat: la + N / KM, lon: lo + E_ / KM / cl }), own: (E_, N) => E_ >= -size / 2 && E_ < size / 2 && N >= -size / 2 && N < size / 2 } }; };
const where = (p, x = 0, y = 0) => `${Math.round((p[0] + x) / 3)},${Math.round((p[1] + y) / 3)}`;

test('every shape builds, stands on the ground and is small', () => {
  const families = [...E.samples, ...F.samples, 'span|donau|42|26', 'span|wood|18|9', 'smokestack|steel', 'hall|coal', 'hall|gas', 'hall|reactor', 'yard|switch', 'yard|coal', 'yard|tank', 'pvrow|', 'pumpjack|', 'flare|', 'trough||', 'hive||', 'scarecrow||', 'dungcake||', 'well||'];
  for (const k of Object.keys({ ...E.shapes, ...F.shapes })) assert.ok(SHAPES[k] && REACH[k] > 0, k);
  for (const id of families) { const [name, ...w] = id.split('|'), m = SHAPES[name](MADE, () => [0, 0, 1, 1], ...w), v = new Float32Array(m.v); let lo = 1e9; for (let i = 0; i < v.length; i += 7) { assert.ok(Number.isFinite(v[i] + v[i + 1] + v[i + 2]), id); lo = Math.min(lo, v[i + 2]); }
    if (name !== 'span') assert.ok(lo > -1.6 && lo < .3, `${id} lowest ${lo}`); assert.ok(m.n / 3 > 8 && m.n / 3 < 3000 && v.length / 7 < 65536, `${id}: ${m.n / 3} triangles`); }
  for (const [, k] of Object.entries(T.objects.raw).filter(([id]) => ['energy', 'farm'].includes(T.objects.family[id]))) if (k.shape) assert.ok(SHAPES[k.shape], k.shape);
});

test('power lines run on over the borders of pieces and are the same for pieces of every size', () => {
  for (const [lat, lon] of [[53.6, 8.2], [43.1, -94.6], [30.6, 75.6]]) {
    const S = 19520, whole = E.pylons(env(lat, lon, S)), parts = [];
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x = (i - 3.5) * S / 8, y = (j - 3.5) * S / 8; for (const s of E.pylons(env(lat, lon, S / 8, x, y))) parts.push({ ...s, p: [s.p[0] + x, s.p[1] + y], q: s.q && [s.q[0] + x, s.q[1] + y] }); }
    assert.ok(whole.length > 10, `${lat}: ${whole.length} pylons`); assert.deepEqual(parts.map(s => where(s.p)).sort(), whole.map(s => where(s.p)).sort(), `${lat}: the same pylons`);
    const at = new Set(parts.map(s => s.L.key + where(s.p))); for (const s of parts) if (s.q && Math.abs(s.q[0]) < S / 2 - 40 && Math.abs(s.q[1]) < S / 2 - 40) assert.ok(at.has(s.L.key + where(s.q)), `${lat}: a wire of ${s.L.key} ends where no pylon stands`);
    for (const s of parts) if (s.q) { const d = Math.hypot(s.q[0] - s.p[0], s.q[1] - s.p[1]); assert.ok(d < 520, `span of ${d.toFixed(0)} m`); }
  }
});

test('no pylon stands on a main road', () => {
  const free = E.pylons(env(53.6, 8.2, 9760)), road = [{ hw: 6, P: [[free[5].p[0] - 500, free[5].p[1]], [free[5].p[0] + 500, free[5].p[1]]] }];
  for (const s of E.pylons(env(53.6, 8.2, 9760, 0, 0, road))) assert.ok(Math.abs(s.p[1] - road[0].P[0][1]) > 6 || Math.abs(s.p[0] - free[5].p[0]) > 500);
});

test('wind turbines per 1000 km2 are near the facts of the country', () => {
  const mean = spots => spots.reduce((a, [la, lo]) => a + E.turbines(env(la, lo, 40000)).length, 0) / spots.length / 1.6;
  const de = mean([[53.3, 8.1], [53.9, 9.3], [53.3, 10.9], [52.7, 12.6], [51.7, 11.7], [52.9, 9.7], [51.6, 8.7], [53.6, 12.4]]), ia = mean([[43.1, -94.6], [42.7, -93.4], [43.2, -95.7], [42.3, -95]]), nsw = mean([[-31, 146], [-33, 144], [-30.5, 150], [-32, 147]]), kz = mean([[49, 70], [47, 65], [52, 68]]), in_ = mean([[25, 80], [26, 83], [23, 78]]);
  assert.ok(de > 60 && de < 250, `north Germany ${de.toFixed(0)}`); assert.ok(ia > 40 && ia < 190, `north Iowa ${ia.toFixed(0)}`); assert.ok(nsw < 6 && kz < 6, `${nsw} ${kz}`); assert.ok(in_ < 45, `north India ${in_}`); assert.ok(de > 3 * in_);
  // the same park whoever asks: pieces of 1.2 km find the turbines of a square of 4.9 km
  const whole = E.turbines(env(53.3, 8.1, 9760)), parts = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = (i - 1.5) * 2440, y = (j - 1.5) * 2440; for (const s of E.turbines(env(53.3, 8.1, 2440, x, y))) parts.push(where(s.p, x, y)); } assert.deepEqual(parts.sort(), whole.map(s => where(s.p)).sort());
});

test('the large plants of the world are there, and oil pumps only in oil fields', () => {
  const at = E.works(env(50.996, 6.667, 4880)).map(s => s.kind.id); assert.ok(at.includes('cooling_tower') && at.includes('tall_chimney') && at.includes('boiler_hall'), at.join());
  assert.ok(E.singles(env(32, -102.4, 4880)).filter(s => s.t === 'pump').length > 10); assert.equal(E.singles(env(53.6, 8.2, 4880)).filter(s => s.t === 'pump').length, 0);
  assert.ok(E.turbines(env(40.3, 96.6, 9760)).length > 100, 'Gansu'); assert.ok(E.panels(env(27.53, 71.92, 2440), 24).length > 500, 'Bhadla');
});

test('bales lie only after the harvest, by the calendar of the farm system', () => {
  const count = (lat, lon) => { const by = Array(12).fill(0); let n = 0; for (let i = -2; i <= 2; i++) for (const s of F.things(env(lat, lon, 1220, i * 1220, 0))) if (s.kind.shape === 'bale') { n++; for (let m = 0; m < 12; m++) if (WHEN.bale(`bale|round|#d9bf7e|${s.cut}`, m + .5)) by[m]++; } return { n, by }; };
  const de = count(52.2, 10.2); assert.ok(de.n > 20, `Germany ${de.n} bales`); assert.equal(de.by[0] + de.by[1] + de.by[2], 0, 'no bales on German fields in winter'); assert.ok(de.by[6] + de.by[7] > 0, `summer ${de.by}`);
  assert.equal(count(11, 78.5).n, 0, 'no bales in Tamil Nadu');
});

test('greenhouses where they are known, and pump houses in Punjab', () => {
  for (const [la, lo] of [[36.76, -2.76], [51.99, 4.2]]) assert.ok(F.houses(env(la, lo, 1220)).length > 30, `${la}`); assert.equal(F.houses(env(53.6, 8.2, 1220)).length, 0);
  const n = [[30.6, 75.6], [30.9, 75.2], [30.3, 75.9], [30.75, 75.4]].reduce((a, [la, lo]) => a + F.things(env(la, lo, 1220)).filter(s => s.kind.id === 'pump_house').length, 0) / (4 * 1.488);
  assert.ok(n > 3 && n < 25, `${n.toFixed(1)} pump houses a km2`);
});

test('a real piece: things stand on land, near ones and thin ones', async () => {
  const names = r => Object.keys(r.props || {}).map(k => k.split('|')[0]), a = await chunk(50.996, 6.667, 14), b = await chunk(50.996, 6.667, 12);
  assert.ok(names(a).some(n => ['hall', 'cooling', 'smokestack', 'yard'].includes(n)), names(a).join()); const tall = []; for (let i = 0; i < b.far.data.length / 4; i++) { const t = read(b.far, i); if (t.h > 100) tall.push(t); } assert.ok(tall.length > 2, 'chimneys and cooling towers from afar');
});
