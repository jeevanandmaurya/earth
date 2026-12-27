// The car of drive.js on flat ground, slopes and a bridge, against walls and posts; and the outlines of drawn things (solid.js)
import test from 'node:test'; import assert from 'node:assert/strict';
const { Car, UNDER, factsOf, headingOf } = await import('../web/src/drive.js'), { Solid, Build, outline, stamp } = await import('../web/src/solid.js'), { walkway } = await import('../web/src/bridge.js'), { normal, place } = await import('../web/src/math.js'), { lean, samples } = await import('../web/src/things/vehicles.js');
const M = 111320, c0 = place(normal(0, 0), 0), F = { e: [0, 1, 0], n: [0, 0, 1], up: [1, 0, 0] }, ID = samples[0], BUS = 'bus|bus|12,2.5,3.1,0', dt = 1 / 60, flat = { land: () => 0 };
const car = (o = {}, id = ID) => new Car(id, { lat: 0, lon: 0, h: 0, yaw: 0, ...o }), run = (c, s, go, w = flat) => { const g = { gas: 0, steer: 0, hand: false, ...go }; for (let i = 0; i < s * 60; i++) c.step(dt, g, w); return c; };
const world = f => { const s = new Solid(), b = new Build([F.e, F.n, F.up]); f(b); s.add('a', { basis: Float32Array.from([...F.e, ...F.n, ...F.up]), floors: Float32Array.from(b.f), walls: Float32Array.from(b.w) }, c0); return { solid: s, land: () => 0 }; };
test('weight and power follow from the size', () => { const a = factsOf(ID), b = factsOf(BUS); assert.ok(a.kg > 900 && a.kg < 1600, a.kg); assert.ok(b.kg > 9000 && b.kg < 13000, b.kg); assert.ok(b.watt > 1.6e5 && b.watt < 2.6e5, b.watt); });
test('a car gathers speed, a bus more slowly, and both have a top speed', () => { const a = run(car(), 8, { gas: 1 }).speed, b = run(car({}, BUS), 8, { gas: 1 }).speed; assert.ok(a > 20 && a < 38, a); assert.ok(b < a * .8 && b > 8, b); const t = run(car(), 90, { gas: 1 }).speed; assert.ok(t > 40 && t < 75, t); });
test('it brakes to a stop in a believable distance, then goes back', () => { const c = car({}); c.vx = 27.8; run(c, 3.6, { gas: -1 }); const m = c.lon * M; assert.ok(m > 35 && m < 65, `${m} m from 100 km/h`); run(c, 4, { gas: -1 }); assert.ok(c.speed < -3); });
test('it turns left and right, no tighter than its wheels allow', () => { for (const s of [1, -1]) { const c = car(); run(c, 2, { gas: .3 }); c.yaw = 0; run(c, 1.5, { gas: .1, steer: s }); const y = c.yaw > Math.PI ? c.yaw - 2 * Math.PI : c.yaw; assert.ok(y * s > .3, y); } });
test('fast in a bend it runs wide and does not spin', () => { const c = car(); c.vx = 30; run(c, 2, { steer: 1 }); assert.ok(c.yaw < 1.2 && c.yaw > .2, c.yaw); assert.ok(c.speed > 15); });
test('it stands still on a slope and does not creep', () => { const c = car(), land = (la, lo) => lo * M * .1; c.pitch = .1; run(c, 5, {}, { land }); assert.ok(Math.abs(c.lon * M) < .5, c.lon * M); });
test('a wall stops it, from any speed', () => { for (const v of [3, 15, 45]) { const c = car(); c.vx = v; run(c, 2, { gas: 1 }, world(b => b.w.push(20, -30, 20, 30, 0, 4, 0, 4, 0))); assert.ok(c.lon * M < 20 - c.f.L / 2 + .3, `${v} m/s: ${c.lon * M}`); } });
test('along a wall it scrapes on', () => { const c = car({ yaw: .15 }); run(c, 4, { gas: .5 }, world(b => b.w.push(-10, 3, 200, 3, 0, 4, 0, 4, 0))); assert.ok(c.lat * M < 3 - .5 && c.lon * M > 15, `${c.lon * M} ${c.lat * M}`); });
test('a post stops it, a kerb does not', () => { const c = run(car(), 4, { gas: 1 }, world(b => b.w.push(15, 0, 15, 0, 0, 5, 0, 5, -.2))); assert.ok(c.lon * M < 15, c.lon * M); const k = run(car(), 4, { gas: 1 }, { land: (la, lo) => lo * M > 15 ? .15 : 0 }); assert.ok(k.lon * M > 20 && Math.abs(k.h - .15) < .03, k.h); });
test('it drives over a bridge and under it', () => {
  const up = e => 6 * Math.max(0, Math.min(1, e / 80, (240 - e) / 80)), r = { bridge: true, P: [0, 80, 160, 240].map(e => [e, 0, e]), deck: (f, e, n) => { const u = up(e); return [u, e, n, u, u]; } }, b = new Build([F.e, F.n, F.up]); walkway(F, r, 4, b, [-900, -900, 900, 900]); const s = new Solid(); s.add('a', b.done(), c0); const w = { solid: s, land: () => 0 };
  const c = car({ lon: -10 / M }); let top = 0; for (let i = 0; i < 60 * 12 && c.lon * M < 118; i++) { c.step(dt, { gas: .6, steer: 0 }, w); top = Math.max(top, c.h); } assert.ok(Math.abs(top - 6) < .3, `on the deck ${top}`); for (let i = 0; i < 60 * 20 && c.lon * M < 250; i++) c.step(dt, { gas: .3, steer: 0 }, w); assert.ok(c.lon * M > 249 && c.h < .1, `${c.lon * M} ${c.h}`);
  const u = car({ lon: 120 / M, lat: -20 / M, yaw: Math.PI / 2 }); run(u, 5, { gas: .6 }, w); assert.ok(u.lat * M > 15 && u.h < .1, `${u.lat * M} ${u.h}`);
});
test('it falls from an edge and lands', () => { const c = car(), land = (la, lo) => lo * M > 10 ? -3 : 0; c.vx = 15; let air = false; for (let i = 0; i < 180; i++) { c.step(dt, { gas: 0, steer: 0 }, { land }); air ||= c.air; } assert.ok(air && !c.air && Math.abs(c.h + 3) < .05, c.h); });
test('deep water stops it', () => { const c = run(car(), 5, { gas: 1 }, { land: () => 0, depth: (la, lo) => lo * M > 20 ? 2 : 0 }); assert.ok(c.lon * M < 21, c.lon * M); });
test('off the road it is slower', () => { const a = run(car(), 5, { gas: 1 }).speed, b = run(car(), 5, { gas: 1 }, { land: () => 0, under: UNDER.land }).speed; assert.ok(b < a * .92, `${a} ${b}`); });
test('the picture rate does not change the drive', () => { const go = { gas: 1, steer: .3, hand: false }, a = car(), b = car(); for (let i = 0; i < 480; i++) a.step(1 / 120, go, flat); for (let i = 0; i < 80; i++) b.step(1 / 20, go, flat); const d = Math.hypot(a.lat - b.lat, a.lon - b.lon) * M; assert.ok(d < 4, d); });
test('the heading comes out of the lean', () => { for (const y of [0, 1, 3, 6]) assert.ok(Math.abs(headingOf(lean(y, .1, -.05)) - y) < .01); });
const tri = (...p) => p.flatMap(q => [...q, 0, 0, 0, 0]);
test('outlines: a pole is a post, a wall is a line, what hangs above is nothing', () => {
  const pole = tri([-.1, 0, 0], [.1, 0, 0], [0, 0, 8]), wall = [...tri([0, 0, 0], [4, 0, 0], [4, 0, 2]), ...tri([0, 0, 0], [4, 0, 2], [0, 0, 2])], sign = tri([-1, 0, 3], [1, 0, 3], [0, 0, 4]);
  assert.ok(outline(pole).post[2] < .2); assert.ok(outline(wall).lines.length >= 4 && !outline(wall).ring); assert.equal(outline(sign), null);
  const w = world(b => stamp(b, outline(wall), [20, -2, 0], Math.PI / 2, [1, 1, 1])); const c = run(car(), 3, { gas: 1 }, w); assert.ok(c.lon * M < 20, c.lon * M);
});
test('no railing where two raised roads run into each other; the outer edges keep theirs', () => {
  const road = (P, h) => ({ bridge: true, P, deck: (f, e, n) => [h, e, n, h, h] }), a = road([[0, 0, 0], [120, 0, 120]], 6), b = road([[0, 14, 0], [120, 0, 121]], 6.7), B = new Build([F.e, F.n, F.up]); for (const r of [a, b]) walkway(F, r, 4, B, [-500, -500, 500, 500]); const s = new Solid(); s.add('a', B.done(), c0); const w = { solid: s, land: () => 0 };
  const c = car({ lon: 5 / M, h: 6 }); c.on = 'floor'; run(c, 7, { gas: .5 }, w); assert.ok(c.lon * M > 60 && c.h > 5.9, `along the first: ${c.lon * M} ${c.h}`);
  const d = car({ lon: 5 / M, lat: 13.4 / M, h: 6.7, yaw: -.116 }); d.on = 'floor'; run(d, 7, { gas: .5 }, w); assert.ok(d.lon * M > 60 && d.h > 5.9, `along the second: ${d.lon * M} ${d.h}`);
  const o = car({ lon: 20 / M, h: 6, yaw: -Math.PI / 2 }); o.on = 'floor'; run(o, 3, { gas: .5 }, w); assert.ok(o.h > 5.9, `held on the deck: ${o.h}`);
});
test('no gap in the deck where a bridge bends', () => {
  const P = [[0, 0, 0], [40, 0, 40], [75, 20, 80.3], [90, 55, 118.4]], r = { bridge: true, P, deck: (f, e, n) => [8, e, n, 8, 8] }, B = new Build([F.e, F.n, F.up]); walkway(F, r, 4, B, [-500, -500, 500, 500]); const s = new Solid(); s.add('a', B.done(), c0);
  for (let i = 1; i < P.length - 1; i++) for (let k = 0; k < 400; k++) { const a = k * 2.4, q = (k % 20) / 20 * 3.8, h = s.stand((P[i][1] + Math.sin(a) * q) / M, (P[i][0] + Math.cos(a) * q) / M, 8, 0); assert.equal(h.on, 'floor', `a hole ${q.toFixed(1)} m from bend ${i}`); }
});
