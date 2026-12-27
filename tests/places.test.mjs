import test from 'node:test'; import { units } from './speed.mjs'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import zlib from 'node:zlib'; import { availableParallelism } from 'node:os'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { Places, UNIT, PEOPLE } from '../web/src/places.js';
// tests/places.json holds counts, capitals, villages and checksums taken from the sources by pipeline/build_places.py, not from the packed file.
const bytes = () => new Uint8Array(readFileSync(new URL('../web/assets/places.bin', import.meta.url)));
const crc = a => { const b = Buffer.alloc(a.n * 12), out = []; for (let i = 0; i < a.n; i++) { const o = i * 12; b.writeInt32LE(a.x[i], o); b.writeInt32LE(a.y[i], o + 4); b[o + 8] = a.kind[i]; b[o + 9] = a.size[i]; b[o + 10] = a.state[i]; b[o + 11] = a.country[i]; out.push(b.subarray(o, o + 12), Buffer.from(a.names[i] + '\n')); } return zlib.crc32(Buffer.concat(out)); };
/** is this place in the area: name, country, size, and not more than 0.3 km away? */
function has(a, p, [name, cc, lat, lon, size]) { for (let j = 0; j < a.n; j++) if (a.names[j] === name && a.size[j] === size && p.info.countries[a.country[j]] === cc && Math.abs(Places.lat(a.y[j]) - lat) < .0027 && Math.abs(Places.lon(a.x[j]) - lon) * Math.cos(lat * Math.PI / 180) < .0027) return true; return false; }
const facts = () => JSON.parse(readFileSync(new URL('places.json', import.meta.url), 'utf8'));
if (!isMainThread && workerData?.places) {                // one of several helpers: reads every nth group of areas that share a key area, and every nth tile
  const { n, k } = workerData, p = await Places.open(bytes()), F = facts(), want = Map.groupBy([...F.capitals, ...F.villages], q => p.find(q[2], q[3])), lost = [], named = new Array(p.info.countries.length).fill(0), unnamed = named.slice(), bad = [], tiles = []; let places = 0;
  const groups = [...Map.groupBy(p.areas.map((_, i) => i), i => p.areas[i].key).values()].sort((a, b) => b.length - a.length);
  for (let g = k; g < groups.length; g += n) for (const i of groups[g]) { const a = await p.area(i); if (crc(a) !== p.areas[i].crc) bad.push(i); places += a.n; for (const q of want.get(i) || []) if (!has(a, p, q)) lost.push(q); for (let j = 0; j < a.n; j++) (a.kind[j] === 15 ? unnamed : named)[a.country[j]]++; }
  for (let t = k; t < 2048; t += n) { const q = await p.tile(t); if (q) { const b = new Uint8Array(65536); for (let i = 0; i < 65536; i++) b[i] = q.g[i] + q.h[i] * 16; tiles.push([t, zlib.crc32(b)]); } }
  parentPort.postMessage({ named, unnamed, bad, tiles, places, lost });
} else {
  const F = facts(), p = await Places.open(bytes()), plain = s => s.normalize('NFD').replace(/[\u0300-\u036f‘’'`ʻ]/g, '').toLowerCase();
  /** the place of this name (and country) closest to a point */
  const seek = async (name, lat, lon, km, cc) => (await p.near(lat, lon, km)).find(q => plain(q.name) === plain(name) && (!cc || q.country === cc));
  // First, while no helper is running: the time
  test('one area opens quickly, with the key area it depends on', async t => {
    const pick = []; for (let i = 7; pick.length < 15; i += 83) { const k = i % p.areas.length; if (p.areas[k].key !== k) pick.push(k); } const open = async i => { p.models.clear(); p.done.clear(); const t = performance.now(); await p.area(i); return performance.now() - t; };
    const first = await open(pick[0]); for (const i of pick.slice(0, 5)) await open(i);   // the first call includes compiling
    // the best of five: what the work costs, not what else this machine is doing (the other test files run at the same time)
    // and measured against a fixed piece of work (speed.mjs): 1.15 units on an idle machine, 1.2 on a busy one. 1.7 is what 50 ms were on the machine this was written on
    const best = (await units(pick.map(i => () => open(i)))).sort((a, b) => a.units - b.units), mid = best[7]; t.diagnostic(`median ${mid.units.toFixed(2)} units, ${mid.ms.toFixed(1)} ms; slowest ${best.at(-1).units.toFixed(2)} units; very first ${first.toFixed(1)} ms`); assert.ok(mid.units < 1.7, `${mid.units.toFixed(2)} units, ${mid.ms.toFixed(1)} ms`);
  });
  let lost;
  test('every name and position, and the grid of built-up land, reads back exactly', async t => {
    const n = Math.min(4, availableParallelism()), R = await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { places: true, n, k } }); w.on('message', ok); w.on('error', no); })));
    lost = R.flatMap(r => r.lost); assert.deepEqual(R.flatMap(r => r.bad), []); const sum = k => F.named.map((_, i) => R.reduce((a, r) => a + r[k][i], 0)); assert.deepEqual(sum('named'), F.named); assert.deepEqual(sum('unnamed'), F.unnamed); assert.equal(R.reduce((a, r) => a + r.places, 0), p.info.places + p.info.unnamed);
    const tiles = new Array(2048).fill(0); for (const r of R) for (const [i, c] of r.tiles) tiles[i] = c; assert.deepEqual(tiles, F.tiles); t.diagnostic(`${p.areas.length} areas, ${p.info.places} names, ${tiles.filter(Boolean).length} tiles`);
  });
  test('all 223 countries and territories of the project have places', () => { assert.equal(F.project.length, 223); for (const c of F.project) { const i = p.info.countries.indexOf(c); assert.ok(i >= 0 && F.named[i] > 0, c); } });
  const size = n => PEOPLE.findLastIndex(v => n >= v);
  test('the capitals and 1,000 random villages are there with the right size', async () => {
    assert.ok(F.capitals.length > 223 && F.villages.length === 1000); for (const q of [...F.capitals, ...F.villages]) if (q[5]) assert.equal(q[4], size(q[5]), q[0]);
    for (const q of lost) assert.ok((await p.near(q[2], q[3], .3)).some(a => a.name === q[0] && a.country === q[1] && a.size === q[4]), `${q[0]}, ${q[1]}`);   // may stand just across the edge of an area
  });
  test('known villages lie within 1 km', async () => {
    // positions written down by hand, not taken from GeoNames
    const V = [['Hallstatt', 47.5622, 13.6493], ['Giethoorn', 52.7390, 6.0775], ['Hampi', 15.3350, 76.4600], ['Pushkar', 26.4897, 74.5511], ['Zermatt', 46.0207, 7.7491], ['Grindelwald', 46.6242, 8.0414], ['Reine', 67.9324, 13.0887], ['Hawkshead', 54.3740, -2.9990], ['Clovelly', 50.9989, -4.4003], ['Lalibela', 12.0317, 39.0411], ['Chefchaouen', 35.1714, -5.2697], ['Hanga Roa', -27.1492, -109.4323], ['Tombstone', 31.7129, -110.0676], ['Namche Bazaar', 27.8056, 86.7140], ['Longyearbyen', 78.2232, 15.6267]];
    const miss = []; for (const [name, lat, lon] of V) if (!await seek(name, lat, lon, 1)) miss.push(name); assert.deepEqual(miss, []);
    // a gap in GeoNames itself: it has the temples, the airport and the station of Khajuraho, not the town. If this fails, the source has got better
    assert.equal(await seek('Khajuraho', 24.8318, 79.9199, 5), undefined);
  });
  test('a search works across the date line, and a point lies in the area found for it', async () => {
    const q = await p.near(-16.8, 179.99, 40); assert.ok(q.some(a => a.lon > 0) && q.some(a => a.lon < 0)); for (const [la, lo] of [[0, 0], [89.9, -180], [-89.9, 179.9], [22.5, 78.9]]) { const [x, y, w, h] = p.areas[p.find(la, lo)].box, u = (lo + 180) / UNIT, v = (90 - la) / UNIT; assert.ok(u >= x && u < x + w && v >= y && v < y + h); }
  });
  test('built-up land: dense and high in Manhattan, none in the Sahara', async () => { const a = await p.built(40.755, -73.985), b = await p.built(23, 12); assert.ok(a.share > .3 && a.height === 3); assert.equal(b.share, 0); });
}
