// The picture never waits for one large thing: new ground comes in steps, sharpness follows the rhythm of the pictures, and the buffers of small meshes lose nothing.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spare, Sharpness } from '../web/src/budget.js'; import { Planet } from '../web/src/planet.js'; import { Pool } from '../web/src/pool.js'; import { sent } from '../web/src/gl.js';
const slow = ms => { const t = performance.now(); while (performance.now() - t < ms); };
test('new ground takes what is left of the time of a picture, piece after piece, and none is lost', () => {
  const P = Object.assign(Object.create(Planet.prototype), { frame: 0, pending: [], half: null, stats: {}, roots: [] }), done = []; P.put = function* (n) { for (let i = 0; i < 3; i++) { slow(2); yield; } done.push(n.i); }; for (let i = 0; i < 10; i++) P.pending.push([{ i, used: 1e9 }, {}]);
  let most = 0, k = 0; for (; k < 60 && done.length < 10; k++) { spare.start(5); const t = performance.now(); try { P.update({ pos: [0, 0, 0], planes: [], focal: 1, height: 1 }, {}); } catch { /* what follows needs the whole Earth */ } most = Math.max(most, performance.now() - t); assert.equal(P.pending.length, 10 - done.length); }
  spare.start(Infinity); assert.deepEqual(done, [...Array(10).keys()]); assert.ok(k >= 8, k + ' pictures'); assert.ok(most < 14, most + ' ms');
});
test('the picture gets coarser when it comes late because of the graphics card, only then, and does not swing', () => {
  const run = (S, n, gap, card, cpu, t) => { let turns = 0, k = S.k; for (let i = 0; i < n; i++) { t.now += gap(S.k); S.step(gap(S.k), 16.7, card, cpu, t.now); if (S.k !== k) { turns++; k = S.k; } } return turns; };
  const a = new Sharpness(.6), t = { now: 0 }; run(a, 600, k => Math.max(8, 30 * k * k), 20, 6, t); assert.ok(a.k <= .76 && a.k >= .6, 'fits: ' + a.k); assert.ok(run(a, 4000, k => Math.max(8, 30 * k * k), 20, 6, t) < 14, 'calm');
  const b = new Sharpness(.6); run(b, 600, () => 30, 12, 28, { now: 0 }); assert.equal(b.k, 1, 'a coarser picture does not help the processor'); const c = new Sharpness(.6); c.set(.6); run(c, 3000, () => 12, 10, 5, { now: 0 }); assert.equal(c.k, 1, 'sharp again');
});
test('meshes in one pair of buffers keep apart, and their room is used again', () => {
  const size = new Map(); let bound = {}; const gl = new Proxy({ createBuffer: () => ({}), createVertexArray: () => ({}), bindBuffer(k, b) { bound[k] = b; }, bufferData(k, n) { size.set(bound[k], n); }, bufferSubData(k, at, d) { assert.ok(at + d.byteLength <= size.get(bound[k])); } }, { get: (o, k) => o[k] ?? (/^[A-Z_0-9]+$/.test(k) ? k : () => {}) });
  const P = new Pool(gl), live = new Set(), r = i => (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1; for (let i = 0; i < 1500; i++) { if (live.size > 200 && r(i) < .5) { const m = [...live][r(i + .5) * live.size | 0]; live.delete(m); P.drop(m); } else { const v = 30 + (r(i + .2) * 3000 | 0), n = 60 + (r(i + .7) * 6000 | 0) * 3; live.add(P.add({ v: new Uint32Array(v * 7), i: new Uint16Array(n) })); } }
  for (const [at, n] of [['vo', 'vn'], ['at', 'n']]) { let end = 0; for (const m of [...live].sort((a, b) => a[at] - b[at])) { assert.ok(m[at] >= end); end = m[at] + m[n]; } } for (const m of live) P.drop(m); for (const S of [P.V, P.I]) assert.deepEqual(S.gaps, [[0, S.size]]);
});
test('a value goes to a program once, and again when it changes', () => { const q = {}; assert.ok(!sent(q, 1)); assert.ok(sent(q, 1)); assert.ok(!sent(q, [1, 2])); assert.ok(sent(q, new Float32Array([1, 2]))); const a = [1, 2]; a[1] = 3; assert.ok(!sent(q, a)); a[1] = 4; assert.ok(!sent(q, a), 'an array that was changed in place'); assert.ok(sent(q, [1, 4])); });

test('the light of the sky comes back bit by bit, true to half a percent', async () => {
  const { unbits } = await import('../web/src/probe.js'), V = [3.7, -.0021, 0, 812.5, 1e-4, -45, ...Array.from({ length: 18 }, (_, i) => Math.sin(i * 7.3) * 10 ** (i % 5 - 2))], B = [];
  for (const v of V) { const m = Math.floor(Math.min(1, Math.max(0, (Math.log2(Math.max(Math.abs(v), 1e-6)) + 20) / 32)) * 4095 + .5); for (let b = 0; b < 12; b++) B.push(m >> b & 1); B.push(v < 0 ? 1 : 0); } // as BIT_FS does it
  const N = unbits(B); V.forEach((v, i) => assert.ok(Math.abs(N[(i / 3 | 0) * 4 + i % 3] - v) <= Math.abs(v) * .005 + 2e-6, v + ' ' + N[(i / 3 | 0) * 4 + i % 3])); assert.equal(N[3], 1);
});
test('right after a jump the picture keeps its sharpness, and only then is it judged', () => {
  const s = new Sharpness(.5); let now = 1000; s.jumped(now); for (let i = 0; i < 40; i++) s.step(33, 16.7, 25, 5, now += 33); assert.equal(s.k, 1, 'held while everything is new');
  for (let i = 0; i < 40; i++) s.step(33, 16.7, 25, 5, now += 33); assert.ok(s.k < 1, 'and coarser if it stays slow');
});
test('with much room to spare the picture gets sharp in one step, not in four', () => {
  const up = card => { const s = new Sharpness(.6); s.k = .6; let now = 1e5; for (let i = 0; i < 60 && s.k === .6; i++) s.step(16, 25, card, 4, now += 16); return s.k; };
  assert.equal(up(5), 1); assert.equal(up(20), .68, 'and step by step when the card has enough to do');
});
test('a step takes some pictures to prepare; the control waits for it before it judges', () => {
  // the engine holds step() while the pictures of the new size are made and calls fresh() then: a step that helps is kept
  const s = new Sharpness(.6); let now = 1e5, real = 1, wait = 0; for (let i = 0; i < 900; i++) { now += 16; if (real !== s.k) { if (++wait > 19) { real = s.k; wait = 0; s.fresh(); } continue; } s.step(Math.max(9, 26 * real * real), 16.7, 24 * real * real, 5, now); } assert.ok(real <= .84 && real >= .68, String(real)); assert.ok(s.vain < 0, 'never thought to be in vain');
});
test('shadows are worked out at every height, also where the plants are switched off', async () => {
  const { Earth } = await import('../web/src/engine.js'), n = [0, 0, 1], cam = h => ({ height: h, n, fwd: [1, 0, -1].map(v => v / Math.SQRT2), pos: [0, 0, 6.378e6 + h] });
  for (const calm of [0, 1]) for (const pl of [false, null, undefined, { stamp: 1, scene: 'a', sways: true, street: { turn: 0, cars: [] } }, { stamp: 1, scene: '', sways: false, street: { turn: 0, cars: [1] } }]) {
    const e = { shB: 60, q: { shadow: 2048, calm }, frame: 0, planet: { list: [] } }; for (const h of [2e4, 9000, 5000, 900, 50]) for (let k = 0; k < 8; k++) { e.frame++; const { m, draw } = Earth.prototype.shadows.call(e, cam(h), [.6, 0, .8], pl, e.frame); assert.ok(m.flat().every(Number.isFinite) && Array.isArray(draw)); }
  }
});
