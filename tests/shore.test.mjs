import test from 'node:test'; import assert from 'node:assert/strict';
import { piece, T } from '../tools/dev/town-piece.mjs'; import { Mesh } from '../web/src/props.js'; import { frame } from '../web/src/street.js'; import { hash, faceDir, dirFace, normal } from '../web/src/math.js';
import { shapes, recipe, layout, world, samples } from '../web/src/things/water.js';
const MADE = { Mesh, PLAIN: 0, TINT: 1, PAINT: 2, GLASS: 3, METAL: 4, LIGHT: 5, TAIL: 6, SIGN: 9, INK: 13, CUT: 14 }, tree = T.objects, M = 111195;
const LEAVES = [...tree.leaves('craft'), ...tree.leaves('waterside')];
const build = id => { const [name, form, dims, under] = id.split('|'); return shapes[name](MADE, null, form, dims, under); };

test('every kind builds a mesh of its own size', () => {
  for (const id of LEAVES) for (const under of [false, true]) {
    const k = tree.kind(id), m = build(recipe(k, under)), F = new Float32Array(m.v), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < F.length; i += 7) for (let a = 0; a < 3; a++) { const v = F[i + a]; assert.ok(Number.isFinite(v), id); lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); }
    assert.ok(m.n / 3 <= 1200, `${id}: ${m.n / 3} triangles`); const [w, l, h] = k.size_m; if (k.family === 'water' && !k.shape.endsWith('thing')) { assert.ok(Math.abs((hi[0] - lo[0]) - l) < l * .25 + 3, `${id} is ${(hi[0] - lo[0]).toFixed(1)} long, facts ${l}`); assert.ok(hi[2] < h * 1.45 + 3 && lo[2] > -4, `${id}: ${lo[2].toFixed(1)} to ${hi[2].toFixed(1)}`); }
  }
  for (const s of samples) build(s);
});

test('sizes stay within those of real boats and ships', () => {
  const REAL = { container_ship: [170, 400], bulk_carrier: [140, 300], oil_tanker: [130, 340], cruise_ship: [150, 362], trawler: [12, 30], dhow: [5, 35], pirogue: [8, 20], longtail: [8, 12], outrigger: [4, 15], river_barge: [40, 135], sail_yacht: [8, 15] };
  for (const [id, [a, b]] of Object.entries(REAL)) { const k = tree.kind(id); for (const f of tree.value(k.vary.long, tree.place(1, 103))) assert.ok(k.size_m[1] * f >= a * .97 && k.size_m[1] * f <= b * 1.03, `${id}: ${k.size_m[1] * f}`); }
});

test('each coast its own small boats', () => {
  const kinds = (la, lo) => { const p = tree.place(la, lo), o = {}; for (let i = 0; i < 600; i++) { const k = tree.pick('small_boat', p, hash(i, 5)); o[k.id] = (o[k.id] || 0) + 1; } return o; };
  const no = kinds(60.4, 5.3); assert.deepEqual(Object.keys(no), ['skiff']);
  assert.ok(kinds(-6.16, 39.2).dhow > 100, 'Zanzibar has dhows'); assert.ok(kinds(14.7, -17.4).pirogue > 300, 'Dakar has pirogues'); assert.ok(kinds(13.7, 100.5).longtail > 300, 'Bangkok has long-tails'); assert.ok(kinds(9.97, 76.26).painted_boat > 200);
  assert.equal(tree.pick('leisure', tree.place(48.85, 2.35), 7) && kinds(48.85, 2.35).narrowboat, undefined);
});

test('ports and lanes are sensible', () => {
  const { ports, lanes } = world(tree); assert.ok(ports.length >= 150 && ports.length <= 320, `${ports.length}`);
  for (const p of ports) assert.ok(Math.abs(p.lat) < 75 && Math.abs(p.lon) <= 180 && p.size >= 1 && p.size <= 5, p.name);
  for (const l of lanes) { assert.ok(l.per > 0 && l.per <= 50, l.name); for (const g of l.seg) assert.ok(g.l < 4.5e6 && Math.abs(g.a[1] - g.b[1]) < 30, l.name); }
});

/** one piece and what the family lays on it */
async function at(la, lo, l) {
  const o = await piece(la, lo, l), q = dirFace(normal(la, lo)), S = 1 << l, x = (q[1] + 1) / 2 * S | 0, y = (q[2] + 1) / 2 * S | 0, F = frame(faceDir(q[0], -1 + (x + .5) * 2 / S, -1 + (y + .5) * 2 / S), o.center, o.pos), got = [];
  layout({ F, tree, lived: T.lived, cities: T.towns.near(F.lat, F.lon), level: l }, (k, e, n, yaw, long, col, how) => got.push({ id: k.id, k, e, n, yaw, long, how, w: F.at(e, n)[3], lat: F.lat + n / M, lon: F.lon + e / (M * Math.cos(F.lat * Math.PI / 180)) }));
  return { o, F, got };
}
const ships = got => got.filter(g => g.k.shape === 'ship' || g.k.shape === 'vessel');

test('ships lie only on water, in the lanes and off great ports, and every level has the same', async () => {
  const big = await at(1.2, 103.9, 10), s = ships(big.got); assert.ok(s.length >= 6, `Singapore strait, ${s.length} ships on 10 km`); assert.ok(big.o.far.data.length / 4 >= s.length, 'seen from far');
  for (const g of s) { assert.ok(g.w < -2, `${g.id} on ${g.w.toFixed(1)} m of water`); const L = g.k.size_m[1] * g.long; for (const t of [-.5, .5]) assert.ok(big.F.at(g.e + Math.cos(g.yaw) * t * L, g.n + Math.sin(g.yaw) * t * L)[3] < 0, `${g.id}: an end on land`); }
  const fine = ships((await at(1.2, 103.9, 12)).got).filter(g => g.k.shape === 'ship'); assert.ok(fine.length >= 1);
  for (const f of fine) assert.ok(s.some(g => g.id === f.id && Math.hypot(g.lat - f.lat, g.lon - f.lon) * M < 60), `${f.id} of level 12 is missing on level 10`);
  assert.equal(ships((await at(-30, -130, 10)).got).length, 0, 'the South Pacific is empty');
});

test('harbours, marinas and river banks are not empty, and moored things lie along the edge', async () => {
  const count = (r, ...ids) => r.got.filter(g => ids.includes(g.id)).length;
  const monaco = await at(43.734, 7.425, 14); assert.ok(count(monaco, 'sail_yacht', 'motor_boat') >= 30, 'Monaco marina'); assert.ok(count(monaco, 'pontoon') >= 4);
  for (const g of monaco.got) if (g.id === 'pontoon' || g.id === 'quay_wall') assert.ok(Math.abs(g.w) < 3.5, `${g.id} at the shore, not ${g.w.toFixed(1)}`); else if (g.id === 'sail_yacht') assert.ok(g.w < 0, 'afloat');
  assert.ok(count(await at(25.305, 83.015, 14), 'ghat_steps') >= 6, 'Varanasi has its steps');
  assert.ok(count(await at(-32.05, 115.74, 12), 'gantry_crane') >= 8, 'cranes of a container port');
  const again = await at(43.734, 7.425, 14); assert.equal(JSON.stringify(again.got.map(g => [g.id, g.e, g.n])), JSON.stringify(monaco.got.map(g => [g.id, g.e, g.n])));
});
