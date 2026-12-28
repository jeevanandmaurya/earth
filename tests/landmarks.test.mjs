// The buildings a place is known by (things/landmarks.js): every kind builds and keeps its size, each land gets its own, famous ones stand where they are.
import test from 'node:test'; import assert from 'node:assert/strict'; import { gzipSync } from 'node:zlib'; import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { Terrain } from '../web/src/terrain.js'; import { Base, Tile, unpack } from '../web/src/raster.js'; import { normal, dirFace } from '../web/src/math.js'; import { towns } from '../tools/dev/town-link.mjs';
import { read } from '../web/src/thin.js'; import { Mesh } from '../web/src/props.js';
import { plan, sites, shapes, samples } from '../web/src/things/landmarks.js'; import { KINDS } from '../web/src/things/lmkinds.js'; import { FAMOUS } from '../web/src/things/lmfamous.js'; import { bounds } from '../web/src/things/lmparts.js';
const A = new URL('../web/assets/', import.meta.url), EARTH = JSON.parse(readFileSync(new URL('../build/earth.json', import.meta.url)));
const famous = Object.entries(EARTH.spheres.anthroposphere.famous).filter(e => Array.isArray(e[1]));
// the bundled world, as tools/dev/town-piece.mjs sets it up, kept here because the tests look into it
const file = p => readFileSync(new URL(p, A)), z = p => new Uint8Array(gunzipSync(file(p))), base = new Base(z('base.bin')), T = new Terrain(EARTH, base, JSON.parse(file('../../data/index.json')).places, z('countries.bin')); T.people = z('people.bin');
const lived = await towns(fileURLToPath(new URL('../web/src/', import.meta.url)), fileURLToPath(A), T), tiles = new Map(), load = (tx, ty) => { const k = tx + '_' + ty; if (!tiles.has(k)) { let e; try { e = unpack(new Uint8Array(file(`packs/${tx / 3 | 0}_${ty / 3 | 0}.bin`))).find(e => e.tx === tx && e.ty === ty); } catch { /* sea */ } tiles.set(k, e ? new Tile(tx, ty, e.wave, new Uint8Array(gunzipSync(e.rest)), base, e.fine) : null); } return tiles.get(k); };
const piece = async (la, lo, l) => { const q = dirFace(normal(la, lo)), S = 1 << l, a = [q[0], l, (q[1] + 1) / 2 * S | 0, (q[2] + 1) / 2 * S | 0]; return T.chunk(...a, load, null, await lived(...a)); };
const tree = T.objects, KIND = tree.leaves('landmark'), MADE = { Mesh, PLAIN: 0, TINT: 1, METAL: 4, SIGN: 2, INK: 0, CUT: 0 };
const faithful = (id) => { for (let k = id; k; k = tree.raw[k].extends) if (tree.raw[k].extends === 'faith') return k; return null; };

test('every kind has a shape and keeps near its size', () => {
  assert.deepEqual([...KIND].sort(), Object.keys(KINDS).sort());
  for (const id of KIND) { const k = tree.kind(id), [W, L, H] = k.size_m, m = shapes[k.shape](MADE, null, id, W, L, H, k.parts.roofs[0]), [x0, x1, y0, y1, z] = bounds(KINDS[id](W, L, H, '#808080'));
    assert.ok(m.n > 0 && m.n < 16000 && new Float32Array(m.v).every((v, i) => i % 7 > 2 || Number.isFinite(v)), id + ' mesh ' + m.n);
    for (const [what, got, want] of [['width', y1 - y0, W], ['length', x1 - x0, L], ['height', z, H]]) assert.ok(got > want * .7 && got < want * 1.35, `${id} ${what} ${got.toFixed(1)} against ${want}`); }
});
test('every famous one builds', () => {
  assert.ok(famous.length >= 300 && famous.length <= 600, String(famous.length));
  for (const [id, [lat, lon, shape, h, a, b, yaw, col, p]] of famous) { assert.ok(FAMOUS[shape], id + ': no shape ' + shape); assert.match(col, /^#[0-9a-f]{6}$/i, id); assert.ok(Math.abs(lat) < 90 && Math.abs(lon) <= 180 && h > 0 && h < 1000, id);
    const m = shapes.famous(MADE, null, shape, h, a, b, col, p); assert.ok(m.n > 0 && m.n < 65000 && new Float32Array(m.v).every((v, i) => i % 7 > 2 || Number.isFinite(v)), id + ' mesh ' + m.n); }
  assert.ok(samples.length > 100);
});
test('famous ones stand on land', () => {
  const wet = famous.filter(([, [lat, lon, shape]]) => !T.kits.isoOf[T.kits.country(lat, lon)] && !['pylons', 'arch_bridge', 'dam', 'torii'].includes(shape)).map(e => e[0]);
  assert.ok(wet.length <= 8, 'in no country: ' + wet.join(' '));
});
/** what the settlements round a point get, and how many of each */
async function around(lat, lon) { await piece(lat, lon, 13); const o = {}; for (const s of T.lived.list) { if (Math.hypot(s.lat - lat, (s.lon - lon) * Math.cos(lat * Math.PI / 180)) > .03) continue; for (const b of plan(tree, s)) o[b.id] = (o[b.id] || 0) + 1; } return o; }
test('each land has its own houses of faith', async () => {
  const faiths = o => { const f = {}; for (const id in o) { const g = faithful(id); if (g) f[g] = (f[g] || 0) + o[id]; } return f; };
  for (const [what, lat, lon, want, most = .8] of [['Normandy', 48.99, -.2, 'christian'], ['Punjab, Pakistan', 31.45, 72.9, 'muslim'], ['Tamil Nadu', 10.8, 79.1, 'hindu', .6], ['Thailand', 15.7, 100.1, 'buddhist'], ['Japan', 35.0, 135.75, 'east_asian'], ['Mexico', 19.05, -98.2, 'christian']]) {
    const o = await around(lat, lon), f = faiths(o), all = Object.values(f).reduce((a, b) => a + b, 0); assert.ok(all > 0 && f[want] >= all * most, `${what}: ${JSON.stringify(o)}`); }
  const fr = await around(48.99, -.2); assert.ok(fr.village_church || fr.gothic_church, JSON.stringify(fr)); assert.ok(!Object.keys(fr).some(k => /mosque|temple|shrine|stupa|thai_wat|gurdwara|pagoda/.test(k)), JSON.stringify(fr));
  const pk = await around(31.45, 72.9); assert.ok(pk.mosque_mughal, JSON.stringify(pk)); assert.ok(!Object.keys(pk).some(k => /church|chapel|thai_wat|stupa|shinto/.test(k)), JSON.stringify(pk));
});
test('none where nobody lives', async () => { for (const [lat, lon] of [[23.5, 12.0], [-80, 20], [35, -40]]) { const p = await piece(lat, lon, 14); assert.ok(!Object.keys(p.props || {}).some(k => /^(lm|famous)/.test(k))); } });
const mine = p => Object.entries(p.props || {}).filter(e => /^(lm|famous)/.test(e[0]));
test('the same buildings on levels 14, 13 and 12', async () => {
  const lat = 31.45, lon = 72.9, seen = {};
  for (const l of [14, 13, 12]) { await piece(lat, lon, l); const C = T.lived.city, list = T.lived.list.filter(s => Math.hypot(s.lat - lat, s.lon - lon) < .008); assert.ok(list.length, 'no settlement'); seen[l] = list.map(s => [s.lat + ',' + s.lon, sites(C, s, plan(tree, s)).map(b => [b.id, b.sd, b.wall, Math.round(b.e), Math.round(b.n)])]).sort(); }
  const strip = a => a.map(([s, l]) => [s, l.map(b => b.slice(0, 3))]), both = (a, b) => { const m = new Map(b); return a.filter(e => m.has(e[0])).map(e => [e, m.get(e[0])]); };
  for (const l of [13, 12]) { const pairs = both(seen[14], seen[l]); assert.ok(pairs.length, 'nothing to compare'); for (const [[s, a], b] of pairs) { assert.deepEqual(strip([[s, a]]), strip([[s, b]]), 'level ' + l); } }
});
test('near ones are meshes, far ones thin things', async () => {
  const at = [48.85837, 2.29448], p = await piece(...at, 14); assert.ok(mine(p).some(e => e[0].startsWith('famous|eiffel|')), Object.keys(p.props || {}).join(' '));
  const far = (await piece(...at, 13)).far; let top = 0; for (let i = 0; i < far.data.length / 4; i++) { const r = read(far, i); top = Math.max(top, r.h); } assert.ok(top > 40, 'nothing tall from afar: ' + top);
});
test('at most 150 kB packed', () => {
  const size = ['web/src/things/landmarks.js', 'web/src/things/lmparts.js', 'web/src/things/lmkinds.js', 'web/src/things/lmfamous.js', 'data/objects/landmarks.yaml', 'data/anthroposphere/famous.yaml'].reduce((s, f) => s + gzipSync(readFileSync(new URL('../' + f, import.meta.url))).length, 0);
  assert.ok(size < 150000, String(size));
});
test('no street of a grown town runs through a famous building', async () => {
  const { closed, shutOff, within } = await import('../web/src/things/landmarks.js'), { enu, normal } = await import('../web/src/math.js'), T = { tree: { spheres: { anthroposphere: { famous: { palace: [48.86, 2.33, 'palace', 30, 200, 80, 30, '#fff'], bridge: [48.861, 2.331, 'arch_bridge', 30, 200, 80, 30, '#fff'] } } } } };
  const F = { lat: 48.86, lon: 2.33, fromLL: (la, lo) => [(lo - 2.33) * 111195 * Math.cos(48.86 * Math.PI / 180), (la - 48.86) * 111195] }, R = closed(T, F); assert.equal(R.length, 1, 'one may drive over a bridge'); assert.ok(within(R[0], 0, 0) && !within(R[0], 0, 150)); const at = shutOff(T, 48.86, 2.33, 300); assert.ok(at(48.86, 2.33) && !at(48.8615, 2.33)); assert.equal(shutOff(T, 40, 2.33, 300), null);
  for (const [e, n] of [[60, 40], [-60, 40], [90, -60], [0, 39]]) assert.equal(within(R[0], e, n), at(48.86 + n / 111195, 2.33 + e / 111195 / Math.cos(48.86 * Math.PI / 180)), 'both ask the same: ' + [e, n]);
});
