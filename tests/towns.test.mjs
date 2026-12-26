// Real settlements become ground: tests of web/src/towns.js and of what the terrain builds from it, at random places of the whole world.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { Places, plain } from '../web/src/places.js'; import { Link, Ground, under, finder } from '../web/src/towns.js'; import { Base, Tile, unpack } from '../web/src/raster.js'; import { Terrain } from '../web/src/terrain.js'; import { normal, dirFace, clamp } from '../web/src/math.js'; import { towns } from '../tools/dev/town-link.mjs';
const W = p => fileURLToPath(new URL('../web/assets/' + p, import.meta.url)), z = p => new Uint8Array(gunzipSync(readFileSync(W(p)))), P = await Places.open(new Uint8Array(readFileSync(W('places.bin'))));
// the worker's side of Link, in this process
const port = { async postMessage(d) { const r = d.info ? { countries: P.info.countries, share: P.info.share, boxes: Int32Array.from(P.areas.flatMap(a => a.box)), has: Uint8Array.from({ length: 2048 }, (_, k) => P.tiles[k] === P.tiles[k + 1] ? 0 : 1) } : d.tile !== undefined ? await P.tile(d.tile) : d.names ? await P.area(d.area) : await P.site(d.area); setTimeout(() => port.onmessage({ data: { id: d.id, r } })); } }, link = new Link(port, 40);
const random = s => () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff, pick = async R => { const a = await P.site(R() * P.areas.length | 0), k = R() * a.n | 0; return { lat: Places.lat(a.y[k]), lon: Places.lon(a.x[k]), size: a.size[k] }; };

test('reading without names gives the same settlements, also when an area is read again', async () => {
  const q = await Places.open(new Uint8Array(readFileSync(W('places.bin')))), keys = [...new Set(q.areas.map(a => a.key))], ids = [...keys.slice(0, 5), 73, 130, 400, 870]; for (const i of keys.slice(0, 30)) await q.site(i); // pushes the first ones out of memory
  for (const i of ids) { const a = await q.site(i); assert.ok(a.size.every(s => s < 10), 'area ' + i); const b = await P.area(i); for (const f of ['x', 'y', 'size', 'kind']) assert.deepEqual(a[f], b[f], `${f} of area ${i}`); }
});
test('towns cover as much ground as satellites see built on, from hamlets to cities', async () => {
  const R = random(5), bins = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let n = 0; n < 150; n++) { const c = await pick(R), G = await link.around(c.lat, c.lon, 8.5), k = Math.cos(c.lat * Math.PI / 180) * 111.2; for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const la = c.lat + (y - 11.5) / 2 / 111.2, lo = c.lon + (x - 11.5) / 2 / k, want = Math.min(1, G.roofs(la, lo) * 4), b = bins[want < .04 ? 0 : want < .15 ? 1 : want < .5 ? 2 : 3]; b[0]++; b[1] += want; b[2] += clamp((G.at(la, lo) - .1) * 3.2, 0, 1); } }
  for (const [n, want, got] of bins) assert.ok(Math.abs(got / want - 1) < .3 || Math.abs(got - want) / n < .01, `${(want / n * 100).toFixed(1)} % of the ground wanted, ${(got / n * 100).toFixed(1)} % drawn`);
});
test('how built-up a point is does not depend on who asks', async () => {
  const R = random(9); for (let n = 0; n < 12; n++) { const c = await pick(R), a = await link.around(c.lat, c.lon, 1), b = await link.around(clamp(c.lat + .05, -89, 89), c.lon + .05, 9); for (let i = 0; i < 20; i++) { const la = c.lat + (R() - .5) * .01, lo = c.lon + (R() - .5) * .01; assert.ok(Math.abs(a.at(la, lo) - b.at(la, lo)) < 1e-9, `${la}, ${lo}`); } }
  const g = new Ground([0, .5], new Map(), [], 0, 0, 1); assert.equal(g.at(0, 0), 0);
});
test('every settlement has houses: 30 random ones, built as the app builds them', async t => {
  const tree = JSON.parse(readFileSync(W('../../build/earth.json'))), index = JSON.parse(readFileSync(W('../../data/index.json'))), base = new Base(z('base.bin')), T = new Terrain(tree, base, index.places, z('countries.bin')), R = random(21), tiles = new Map(); T.people = z('people.bin'); const grown = await towns(fileURLToPath(new URL('../web/src/', import.meta.url)), W(''), T); let ms = 0, none = [], sum = 0;
  const load = (tx, ty) => { const k = tx + '_' + ty; if (!tiles.has(k)) { const f = W(`packs/${tx / 3 | 0}_${ty / 3 | 0}.bin`), e = existsSync(f) && unpack(new Uint8Array(readFileSync(f))).find(e => e.tx === tx && e.ty === ty); if (tiles.size > 8) tiles.clear(); tiles.set(k, e ? new Tile(tx, ty, e.wave, new Uint8Array(gunzipSync(e.rest)), base, e.fine) : null); } return tiles.get(k); };
  for (let n = 0; n < 30; n++) { const c = await pick(R), q = dirFace(normal(c.lat, c.lon)), l = 14, S = 1 << l, x = (q[1] + 1) / 2 * S | 0, y = (q[2] + 1) / 2 * S | 0, lived = await grown(q[0], l, x, y), t0 = performance.now(), r = T.chunk(q[0], l, x, y, load, null, lived); ms += performance.now() - t0; const h = (r.build?.i.length || r.scatter?.town?.build?.i?.length || 0); sum += h; if (!h) none.push(`${c.lat.toFixed(3)}, ${c.lon.toFixed(3)} (${c.size})`); }
  t.diagnostic(`${30 - none.length} of 30 have houses, ${(ms / 30).toFixed(0)} ms a piece of ground; none at ${none.join('; ') || '-'}`); assert.equal(none.length, 0, none.join('; '));
});
test('a village is found by its name, without accents, starting where one looks', async () => {
  let got = null, part = 0; await P.search(plain('Khajurāhopurwa'), 24.8, 79.9, (hits, p) => { part = p; got ||= hits.find(h => h.fit === 2); }, () => !got); assert.ok(got && Math.hypot(got.lat - 24.85, got.lon - 79.93) < .3 && got.country === 'IND', JSON.stringify(got)); assert.ok(part < .05, 'after ' + part);
});
test('positions on the grid of a piece of ground', () => { const q = dirFace(normal(26.5, 82)), l = 12, S = 1 << l, x = (q[1] + 1) / 2 * S | 0, y = (q[2] + 1) / 2 * S | 0, g = finder(q[0], l, x, y)(26.5, 82); assert.ok(Math.abs(g[0] - 1 - ((q[1] + 1) / 2 * S - x) * 128) < 1e-6 && Math.abs(g[1] - 1 - ((q[2] + 1) / 2 * S - y) * 128) < 1e-6); });
