// world.bin against its source. tests/world.json holds 12 city centres and 12 suburbs, read straight from the 1 km cells of GHSL (not from the packed file), each averaged over the cells that the reader mixes at a point.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { World, SHARE } from '../web/src/world.js';
const bytes = new Uint8Array(readFileSync(new URL('../web/assets/world.bin', import.meta.url))), facts = JSON.parse(readFileSync(new URL('world.json', import.meta.url), 'utf8')), times = []; let w;
for (let i = 0; i < 9; i++) { const t = performance.now(); w = await World.open(bytes); times.push(performance.now() - t); }
test('small, and opens quickly', t => {
  assert.ok(bytes.length <= 1050000, `${bytes.length} bytes`); const s = [...times].sort((a, b) => a - b); t.diagnostic(`${bytes.length} bytes; opens in ${s[4].toFixed(1)} ms (the middle of nine), the very first in ${times[0].toFixed(1)} ms`); assert.ok(s[4] < 40, `${s[4]} ms`);
});
test('everybody is there', t => {
  let sum = 0, tiles = 0; for (let k = 0; k < 2048; k++) {
    const o = w.tile(k, 1); if (!o) continue; tiles++; const y0 = (k >> 6) * 256, f = Math.PI / 8192;
    for (let y = 0; y < 256; y++) { const km2 = 6371.0072 ** 2 * 2 * Math.PI / 16384 * (Math.cos((y0 + y) * f) - Math.cos((y0 + y + 1) * f)); for (let x = 0; x < 256; x++) { const i = (y + 1) * 258 + x + 1; if (o.people[i]) sum += o.people[i] * km2 * Math.max(.02, SHARE[o.a[0][i] >> 4]); } }
  }
  t.diagnostic(`${(sum / 1e9).toFixed(3)} billion people in ${tiles} tiles`); assert.ok(Math.abs(sum / 7.84e9 - 1) < .03, `${sum}`);
});
test('city centres and suburbs as in the source', t => {
  const off = { people: [], height: [] }, city = {}; for (const f of facts) {
    const a = w.at(f.lat, f.lon), name = `${f.city} ${f.place}`; for (const k of ['people', 'height']) off[k].push(Math.abs(Math.log(a[k] / f[k])));
    assert.ok(Math.abs(Math.log(a.people / f.people)) < Math.log(f.people > 1000 ? 1.4 : 2.2), `${name}: ${a.people} people per km2, not ${f.people}`); assert.ok(Math.abs(Math.log(a.height / f.height)) < Math.log(1.3), `${name}: ${a.height} m high, not ${f.height}`);
    assert.ok(Math.abs(a.work - f.work) < .12, `${name}: work ${a.work}, not ${f.work}`); assert.ok(Math.abs(a.decade - f.decade) <= 10, `${name}: ${a.decade}, not ${f.decade}`); (city[f.city] ||= []).push([a.people, f.people]);
  }
  for (const [n, [a, b]] of Object.entries(city)) assert.equal(a[0] > b[0], a[1] > b[1], `${n}: centre and suburb the wrong way round`); const mid = v => Math.exp(v.sort((a, b) => a - b)[v.length >> 1]); t.diagnostic(`off by a factor of ${mid(off.people).toFixed(2)} (people) and ${mid(off.height).toFixed(2)} (height) at the middle place`);
});
test('no seams: at 180 degrees, between tiles, at the poles; nothing at sea', () => {
  const near = (a, b, s) => assert.ok(Math.abs(a - b) <= .03 * Math.max(a, b) + .01, `${s}: ${a} and ${b}`), e = 1e-7;
  for (const key of ['people', 'height', 'work']) {
    for (const lat of [-16.8, -16.5, 65, 68.9]) { near(w.get(key, lat, 180 - e, 0), w.get(key, lat, -180 + e, 0), `${key} at 180, ${lat}`); assert.equal(w.get(key, lat, 180, 0), w.get(key, lat, -180, 0)); }
    for (const [lat, lon] of [[28.125, 77.2], [51.2, 5.625], [22.5, 88.4], [35.7, 140.625]]) for (const l of [0, 2, 4]) { near(w.get(key, lat + e, lon, l), w.get(key, lat - e, lon, l), `${key} at ${lat}`); near(w.get(key, lat, lon - e, l), w.get(key, lat, lon + e, l), `${key} at ${lon}`); }
  }
  for (const p of [[90, 0], [-90, 77], [0, -140], [-75, 20]]) assert.deepEqual(w.at(...p), { people: 0, height: 0, work: 0, decade: 0 });
});
test('row gives what at gives, and coarse maps for large regions', t => {
  const n = 720, LA = new Float64Array(n).fill(48.86), LO = Float64Array.from({ length: n }, (_, i) => i / 2 - 180), out = new Float32Array(n); for (const key of ['people', 'height', 'work', 'decade']) { w.row(LA, LO, 100, 400, key, out); assert.equal(out[99], 0); for (let i = 100; i < 400; i += 7) assert.equal(out[i], Math.fround(w.at(LA[i], LO[i])[key])); }
  const fresh = performance.now(); let sum = 0, all = 0; for (let y = 0; y < 360; y++) { LA.fill(89.75 - y / 2); w.row(LA, LO, 0, n, 'people', out, .5); const c = Math.cos(LA[0] * Math.PI / 180); for (const v of out) { sum += v * c; all += v > 0 ? c : 0; } } t.diagnostic(`the world in ${n} x 360 points: ${(performance.now() - fresh).toFixed(0)} ms`); assert.ok(sum / all > 20 && sum / all < 200, `${sum / all}`);
});
