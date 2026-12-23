import test from 'node:test'; import assert from 'node:assert/strict';
const target = () => ({ f: {}, addEventListener(k, f) { (this.f[k] ||= []).push(f); }, fire(k, e = {}) { for (const f of this.f[k] || []) f({ preventDefault() {}, ...e }); } });
globalThis.window = target(); globalThis.document = Object.assign(target(), { activeElement: null, pointerLockElement: null });
const { Controls, typing } = await import('../web/src/controls.js'); const { A, normal, enu, scale, add } = await import('../web/src/math.js');
/** straight down from `range` over a smooth globe, north up */
function rig(range = 10000) {
  const cv = Object.assign(target(), { clientWidth: 1000, clientHeight: 600, focus() {}, setPointerCapture() {} }), earth = { view: { lat: 0, lon: 0, range, heading: 0, tilt: 0, walk: false, pitch: 0 }, fov: .8, fly: null, on(k, f) { this.move = f; }, camera() { const v = this.view, n = normal(v.lat, v.lon), E = enu(v.lat, v.lon); this.cam = { pos: scale(n, A + v.range), fwd: scale(n, -1), up: E.n, right: E.e, tf: Math.tan(.4), asp: 1000 / 600, height: v.range }; }, pick(x, y) { return c.under(x, y, 0); } };
  const c = new Controls(earth, cv); earth.camera(); const run = (s, dt = 1 / 60) => { for (let t = 0; t < s; t += dt) { earth.move(dt); earth.camera(); } }; return { cv, earth, c, run, V: earth.view };
}
const mouse = (x, y, o) => ({ pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', type: 'pointermove', ...o });
test('the ground that is grabbed stays under the cursor, even after one big jump of the mouse', () => {
  const { cv, c, run, earth } = rig(), g = earth.pick(300, 300); cv.fire('pointerdown', mouse(300, 300)); cv.fire('pointermove', mouse(700, 420)); run(.1); const q = c.under(700, 420, g.h); assert.ok(Math.hypot(q.lat - g.lat, q.lon - g.lon) * 111320 < 5, 'off by less than 5 m');
});
test('letting go glides a little and stops', () => {
  const { cv, run, V } = rig(); cv.fire('pointerdown', mouse(300, 300)); cv.fire('pointermove', mouse(500, 300)); run(.05); cv.fire('pointerup', mouse(500, 300, { type: 'pointerup' })); const a = V.lon; run(3); const far = Math.abs(V.lon - a) * 111320; assert.ok(far < 1200, `glided ${far | 0} m from 10 km up`); const b = V.lon; run(1); assert.equal(V.lon, b);
});
test('W moves ahead at a speed that fits the height, Shift is faster, shortcuts are left alone', () => {
  const go = (keys, o = {}) => { const { run, V } = rig(); for (const code of keys) window.fire('keydown', { code, ...o }); run(1); const d = V.lat * 111320; window.fire('blur'); return d; };
  const w = go(['KeyW']), f = go(['ShiftLeft', 'KeyW']); assert.ok(w > 5000 && w < 9000, `${w | 0} m in a second from 10 km up`); assert.ok(f > w * 2.5); assert.equal(go(['KeyS'], { ctrlKey: true }), 0);
});
test('scrolling zooms smoothly to the cursor', () => {
  const { cv, c, run, V, earth } = rig(), g = earth.pick(800, 200); cv.fire('wheel', { deltaY: -100, deltaMode: 0, clientX: 800, clientY: 200 }); run(.016); assert.ok(V.range > 9000, 'no jump'); run(1.5); assert.ok(V.range < 8200); const q = c.under(800, 200, g.h); assert.ok(Math.hypot(q.lat - g.lat, q.lon - g.lon) * 111320 < 5);
});
test('keys belong to a text box while typing', () => { assert.ok(typing({ tagName: 'INPUT', type: 'search' })); assert.ok(!typing({ tagName: 'CANVAS' })); assert.ok(!typing(null)); });
