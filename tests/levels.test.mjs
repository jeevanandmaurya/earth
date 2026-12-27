import test from 'node:test'; import assert from 'node:assert/strict';
const { lifts, liftAt, CLEAR, DECK, grade, STEEP } = await import('../web/src/rules/levels.js');
const S = () => [1, 1], line = (p, more = {}) => ({ p, w: 8, rail: false, bridge: false, tunnel: false, ...more });
const road = line([200, -300, 200, 300]), rail = line([200, -300, 200, 300], { rail: true, w: 6 });
/** a bridge from 180 to 220 over x = 200, with approaches on both sides */
const world = q => { const b = line([180, 0, 220, 0], { bridge: true }), w = line([-100, 0, 180, 0]), e = line([220, 0, 500, 0]); return { b, w, e, L: lifts([b, w, e, q], S) }; };
test('a bridge clears the road below, and its approaches climb to it', () => {
  const { b, w, e, L } = world(road), top = CLEAR.road + DECK; assert.ok(Math.abs(liftAt(L.get(b), 20) - top) < .01); assert.ok(!L.has(road), 'the road below stays where it is');
  const end = liftAt(L.get(b), 0); assert.ok(end > top - 2 && Math.abs(liftAt(L.get(w), 280) - end) < .01, 'no step where bridge and approach meet'); assert.ok(Math.abs(liftAt(L.get(e), 0) - liftAt(L.get(b), 40)) < .01);
  assert.equal(liftAt(L.get(w), 0), 0); for (let s = 1; s <= 280; s++) assert.ok(Math.abs(liftAt(L.get(w), s) - liftAt(L.get(w), s - 1)) <= grade(8) + 1e-9, 'never steeper than its class');
});
test('over a railway it goes higher', () => { const { b, L } = world(rail); assert.ok(Math.abs(liftAt(L.get(b), 20) - CLEAR.rail - DECK) < .01); });
test('a bridge with nothing joined to it still comes down, and nowhere is there a cliff', () => { const b = line([0, 0, 200, 0], { bridge: true }), L = lifts([b, line([100, -300, 100, 300])], S), v = L.get(b); assert.ok(liftAt(v, 100) >= CLEAR.road + DECK - .01 && liftAt(v, 0) < .01 && liftAt(v, 200) < .01); for (let s = 1; s <= 200; s++) assert.ok(Math.abs(liftAt(v, s) - liftAt(v, s - 1)) <= STEEP + 1e-9); });
test('shared ends are found wherever on the earth they are', () => { const at = 4e5, b = line([at + 180, 9000, at + 220, 9000], { bridge: true }), w = line([at - 100, 9003, at + 180, 9000]), L = lifts([b, w, line([at + 200, 8700, at + 200, 9300])], y => [1 + (y - 9000) * 1e-4, 1]); assert.ok(L.has(w)); });
test('a bridge over nothing the map knows is left alone', () => { const { L } = world(line([900, 900, 950, 950])); assert.equal(L.size, 0); });
test('a slip road down to the road below ends on the ground', () => {
  const b = line([180, 0, 220, 0], { bridge: true }), below = line([200, -300, 200, -60]), below2 = line([200, -60, 200, 300]), slip = line([220, 0, 230, -30, 200, -60]), L = lifts([b, below, below2, slip], S);
  const v = L.get(slip); assert.ok(v && liftAt(v, 0) > 3); assert.ok(liftAt(v, v.L) < .01); assert.ok(!L.has(below2)); for (let s = 1; s <= v.L; s += 1) assert.ok(Math.abs(liftAt(v, s) - liftAt(v, s - 1)) <= STEEP + 1e-9);
});
test('roads that only meet at their ends are not crossed', () => { const b = line([0, 0, 40, 0], { bridge: true }), L = lifts([b, line([40, 0, 40, 100]), line([40, 0, 40, -100])], S); assert.equal(L.size, 0); });

test('the roads of a tile: a bridge over a road stays a bridge and clears it', async () => {
  const { ways } = await import('../web/src/routes.js'), { normal } = await import('../web/src/math.js'), tx = 26, ty = 6, X = m => .5 + m / (7.5 * 111320 * Math.cos((90 - (ty + .5) * 7.5) * Math.PI / 180)), Y = m => .5 + m / (7.5 * 111320), road = (a, more) => ({ real: true, id: a.join(), w: 7, rail: false, p: a.map((v, i) => i & 1 ? Y(v) : X(v)), n: normal(90 - (ty + .5) * 7.5, (tx + .5) * 7.5 - 180), r: 5000, s: 0, ...more });
  const b = road([-20, 0, 20, 0], { bridge: true }), under = road([0, -300, 0, 300]), west = road([-400, 0, -20, 0]), t = { tx, ty, height: () => 50, roads: [b, under, west], rivers: [], kg: [0], level: [-32768], hx: () => 0, hy: () => 0 };
  const W = ways(t, b.n, 3000); assert.ok(b.lift && liftAt(b.lift, 20) >= CLEAR.road + DECK - .01); assert.ok(W.find(w => w.src === b).bridge, 'still a bridge'); assert.ok(W.find(w => w.src === west).lift, 'the road to it climbs'); assert.ok(!W.find(w => w.src === under).lift);
});
