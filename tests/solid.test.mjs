import test from 'node:test'; import assert from 'node:assert/strict';
const { Solid, Build, STEP } = await import('../web/src/solid.js'); const { walkway } = await import('../web/src/bridge.js'); const { normal, place } = await import('../web/src/math.js');
const M = 111320, c = place(normal(0, 0), 0), F = { e: [0, 1, 0], n: [0, 0, 1], up: [1, 0, 0] }, at = (e, n, u) => [u, e, n], lon = e => e / M, lat = n => n / M, flat = () => 0;
/** a bridge along the eastward axis, 120 m long, 8 m wide: 40 m up to 5 m, 40 m level, 40 m down */
const height = e => 5 * Math.max(0, Math.min(1, e / 40, (120 - e) / 40));
function bridge(bank = false) {
  const r = { bridge: bank !== true, P: [[0, 0, 0], [40, 0, 40], [80, 0, 80], [120, 0, 120]], deck: (f, e, n) => { const u = height(e); return [...at(e, n, u), u, u]; } };
  const b = new Build([F.e, F.n, F.up]); walkway(F, r, 4, b, [-500, -500, 500, 500]); const s = new Solid(); s.add('a', b.done(), c); return s;
}
/** walks in steps of d metres, returns where he ends */
function go(s, e, n, h, de, dn, times) { for (let i = 0; i < times; i++) { const o = s.walk(lat(n), lon(e), h, de, dn, flat); e += o.de; n += o.dn; h = o.h; } return { e, n, h }; }

test('a bridge is walked over: up the ramp, along the deck, down', () => {
  const s = bridge(); let p = go(s, -5, 0, 0, .1, 0, 650); assert.ok(Math.abs(p.e - 60) < .5 && Math.abs(p.h - 5) < .05, `middle: ${p.e} ${p.h}`); p = go(s, p.e, p.n, p.h, .1, 0, 650); assert.ok(p.e > 124 && Math.abs(p.h) < .05, `off the far end: ${p.e} ${p.h}`);
});
test('running does not miss the ramp', () => { const s = bridge(), p = go(s, -5, 0, 0, 2.5, 0, 26); assert.ok(Math.abs(p.e - 60) < .5 && Math.abs(p.h - 5) < .1, `${p.e} ${p.h}`); });
test('the parapet keeps one on the deck', () => { const s = bridge(), p = go(s, 60, 0, 5, 0, .2, 100); assert.ok(p.n < 4 - .25 && p.n > 3 && Math.abs(p.h - 5) < .05, `${p.n} ${p.h}`); });
test('under the bridge one walks on the ground, straight through', () => { const s = bridge(); const p = go(s, 60, -20, 0, 0, .2, 200); assert.ok(p.n > 19 && Math.abs(p.h) < .05, `${p.n} ${p.h}`); assert.equal(s.stand(0, lon(60), 0, 0).on, 'ground'); assert.equal(s.stand(0, lon(60), 5.1, 0).on, 'floor'); });
test('the side of a low ramp stops one', () => { const s = bridge(), p = go(s, 8, -20, 0, 0, .2, 200); assert.ok(p.n < -4 && p.h < .05, `${p.n} ${p.h}`); });
test('a bank that climbs to a bridge is solid to the ground', () => { const s = bridge(true), p = go(s, 60, -20, 0, 0, .2, 200); assert.ok(p.n < -4 && p.h < .05, `${p.n} ${p.h}`); const q = go(s, -5, 0, 0, .1, 0, 650); assert.ok(Math.abs(q.h - 5) < .05, `and walked up: ${q.h}`); });
test('nobody walks into the underside of a ramp', () => { const s = bridge(), p = go(s, 60, 0, 0, -.2, 0, 260); assert.ok(p.e > 10 && p.h < .05, `${p.e} ${p.h}`); });
test('without pieces the ground alone decides, a bank too steep stops', () => {
  const s = new Solid(), land = (la, lo) => lo * M > 10 ? 3 : 0; let e = 0; for (let i = 0; i < 100; i++) e += s.walk(0, lon(e), 0, .2, 0, land).de; assert.ok(e <= 10.01, `${e}`);
});
test('a step is climbed, garbage is not made of nothing', () => { assert.ok(STEP >= .3); assert.equal(new Solid().stand(0, 0, 0, 2).h, 2); });

const { homeWalls, fenceWalls, axes } = await import('../web/src/solid.js');
test('a fence stops one, and one slides along it', () => {
  const props = { 'fence|wall|1': Float32Array.from([...at(10, 0, 0), Math.PI / 2, 20, 1, 1.5, 0]) }, s = new Solid(); s.add('f', fenceWalls(props, axes([1, 0, 0])), c); // 20 m of wall from 10 m south to 10 m north, 10 m east
  const p = go(s, 0, 0, 0, .2, .02, 200); assert.ok(p.e < 10 - .25 && p.e > 9 && p.n > 3.5, `${p.e} ${p.n}`);
  const q = go(s, 0, 0, 0, 3, 0, 10); assert.ok(q.e < 10, `running: ${q.e}`);
  const r = go(s, 0, 20, 0, .2, 0, 100); assert.ok(r.e > 19, 'past its end one walks on');
});
/** one box of the house records: front from (10, -5) to (10, 5), 8 m deep to the east, 6 m high */
function house() {
  const ux = 1 / 256, m = { basis: Float32Array.from(axes([1, 0, 0]).flat()), unit: Float32Array.of(ux, ux, 0), tiles: new Float32Array(8), at: { sheets: new Uint32Array(4) }, boxes: new Uint32Array(12), sheets: new Uint32Array(0) };
  const t = 8 + 8 * 16, X = 37.5, H = new Int16Array(m.boxes.buffer), Z = new Uint16Array(m.boxes.buffer), v = (x, y) => [(x - X) / ux, (y - X) / ux];
  [H[0], H[1]] = v(10, 5); [H[3], H[4]] = v(10, -5); Z[2] = 0; Z[5] = 8 / ux; Z[6] = 6 / ux; m.boxes[5] = t << 24; return m;
}
test('a house stops one from outside, not from inside, and one walks round it', () => {
  const s = new Solid(); s.add('h', homeWalls(house()), c);
  for (const [e, n, de, dn] of [[0, 0, .2, 0], [30, 0, -.2, 0], [14, 20, 0, -.2], [14, -20, 0, .2]]) { const p = go(s, e, n, 0, de, dn, 150); assert.ok(!(p.e > 10 && p.e < 18 && Math.abs(p.n) < 5), `walked into the house from ${e} ${n}: ${p.e} ${p.n}`); }
  const p = go(s, 0, 0, 0, .2, .05, 150); assert.ok(p.n > 5 && p.e > 18, `round the corner: ${p.e} ${p.n}`);
  const q = go(s, 14, 0, 0, -.2, 0, 60); assert.ok(q.e < 5, `set down inside, one can leave: ${q.e}`);
});

test('among the houses of a built town nobody gets indoors, and it is quick', async () => {
  const { readFileSync } = await import('node:fs'), { small } = await import('../web/src/form.js'), { Kits } = await import('../web/src/kit.js'), { Builder, Props } = await import('../web/src/house.js');
  const tree = JSON.parse(readFileSync(new URL('../build/earth.json', import.meta.url))), kit = new Kits(tree.spheres.anthroposphere).get('united_kingdom'), [E, N, up] = axes([1, 0, 0]); let m;
  small(true, false); try { const b = new Builder([E, N, up], (e, n) => [0, e, n, 5], kit, new Props()); b.bays = kit.bays; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x = i * 30 - 120, y = j * 30 - 120; b.add({ R: [[x, y], [x + 9, y], [x + 9, y + 8], [x, y + 8]], sd: i * 977 + j * 13 }); } m = b.done().small; } finally { small(false); }
  const s = new Solid(); let t = performance.now(); s.add('h', homeWalls(m), c); const built = performance.now() - t; assert.ok(s.pieces.get('h').piece.w.length / 9 >= 256, 'four sides of 64 houses');
  const inside = (e, n) => { const i = Math.floor((e + 120) / 30), j = Math.floor((n + 120) / 30), x = e + 120 - i * 30, y = n + 120 - j * 30; return i >= 0 && i < 8 && j >= 0 && j < 8 && x > .5 && x < 8.5 && y > .5 && y < 7.5; };
  let e = -130, n = -130, h = 0, steps = 0; t = performance.now();
  for (let k = 0; k < 300; k++) { const a = k * 2.39996; for (let i = 0; i < 100; i++, steps++) { const o = s.walk(lat(n), lon(e), h, Math.cos(a) * .25, Math.sin(a) * .25, flat); e += o.de; n += o.dn; h = o.h; assert.ok(!inside(e, n), `indoors at ${e} ${n}`); } if (Math.abs(e) > 140 || Math.abs(n) > 140) { e = n = -130; } }
  const each = (performance.now() - t) / steps * 1000; assert.ok(each < 200 && built < 200, `${each} µs a step, ${built} ms to sort`);
});
test('the flying eye stays outside houses, also where two stand wall to wall', () => {
  const box = (x, y, w, d, h) => [x, y, 1, 0, w, 0, 1, d, 0, h], s = new Solid(); s.add('h', { basis: Float32Array.from([0, 1, 0, 0, 0, 1, 1, 0, 0]), floors: new Float32Array(0), walls: Float32Array.from([10, 0, 20, 0, 0, 9, 0, 9, 1]), vols: Float32Array.from([...box(10, -5, 10, 10, 9), ...box(20, -5, 10, 10, 9)]) }, c);
  const f = from => s.free(0, 0, 2, 1, 0, 0, from); assert.equal(f(5), 5, 'before the wall'); assert.ok(Math.abs(f(12) - 30.36) < .02, `inside: ${f(12)}`); assert.equal(f(40), 40, 'behind both'); assert.ok(Math.abs(s.free(0, 0, 2, 1, 0, 0, 5, 40) - 30.36) < .02, 'a fast eye does not jump through'); assert.equal(s.free(0, 0, 2, 1, 0, 0, 5, 8), 5, 'already on the near side'); assert.equal(s.free(0, 0, 12, 1, 0, 0, 12), 12, 'above the roof');
});
test('nobody is set down inside a house', () => {
  const box = (x, y, w, d, h) => [x, y, 1, 0, w, 0, 1, d, 0, h], s = new Solid(); s.add('h', { basis: Float32Array.from([0, 1, 0, 0, 0, 1, 1, 0, 0]), floors: new Float32Array(0), walls: Float32Array.from([10, 0, 20, 0, 0, 9, 0, 9, 1]), vols: Float32Array.from([...box(10, -5, 10, 10, 9), ...box(20, -5, 10, 10, 9)]) }, c);
  assert.ok(s.indoors(lat(0), lon(12), 1) && !s.indoors(lat(0), lon(8), 1) && !s.indoors(lat(0), lon(12), 11), 'in, beside, on the roof');
  const [a, b] = s.outdoors(lat(0), lon(20), 0); assert.ok(!s.indoors(a, b, 1, .5), 'out again'); assert.deepEqual(s.outdoors(lat(0), lon(20), 0, [[lat(1), lon(15)], [lat(0), lon(5)]]), [lat(0), lon(5)], 'the street first');
});
