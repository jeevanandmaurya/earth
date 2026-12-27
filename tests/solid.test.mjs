import test from 'node:test'; import assert from 'node:assert/strict';
const { Solid, Build, STEP } = await import('../web/src/solid.js'); const { walkway } = await import('../web/src/bridge.js'); const { normal, place } = await import('../web/src/math.js');
const M = 111320, c = place(normal(0, 0), 0), F = { e: [0, 1, 0], n: [0, 0, 1], up: [1, 0, 0] }, at = (e, n, u) => [u, e, n], lon = e => e / M, lat = n => n / M, flat = () => 0;
/** a bridge along the eastward axis, 120 m long, 8 m wide: 40 m up to 5 m, 40 m level, 40 m down */
const height = e => 5 * Math.max(0, Math.min(1, e / 40, (120 - e) / 40));
function bridge() {
  const r = { P: [[0, 0, 0], [40, 0, 40], [80, 0, 80], [120, 0, 120]], deck: (f, e, n) => { const u = height(e); return [...at(e, n, u), u, u]; } };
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
test('nobody walks into the underside of a ramp', () => { const s = bridge(), p = go(s, 60, 0, 0, -.2, 0, 260); assert.ok(p.e > 10 && p.h < .05, `${p.e} ${p.h}`); });
test('without pieces the ground alone decides, a bank too steep stops', () => {
  const s = new Solid(), land = (la, lo) => lo * M > 10 ? 3 : 0; let e = 0; for (let i = 0; i < 100; i++) e += s.walk(0, lon(e), 0, .2, 0, land).de; assert.ok(e <= 10.01, `${e}`);
});
test('a step is climbed, garbage is not made of nothing', () => { assert.ok(STEP >= .3); assert.equal(new Solid().stand(0, 0, 0, 2).h, 2); });
