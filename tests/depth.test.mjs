import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../web/src/shaders/', import.meta.url);
test('every shader takes its depth from common.js, so that one change of the formula reaches all of them', () => {
  for (const f of readdirSync(dir).filter(f => f !== 'common.js')) { const s = readFileSync(new URL(f, dir), 'utf8'), own = [...s.matchAll(/gl_Position\.z\s*=\s*([^;]*);/g)].map(m => m[1]).filter(v => v !== '0.'); assert.deepEqual(own, [], f); assert.ok(!/\*\s*FC\b/.test(s), `${f} works out depth itself`); }
});
test('no shader names a picture that the engine does not give it', () => { const s = readFileSync(new URL('../look.js', dir), 'utf8'); for (const u of ['uBack', 'uBackOn', 'uShade']) assert.ok(s.includes(`${u}:`), u); });
test('what lies on the ground is nearer than the ground and stays in the picture', () => {
  const w = [.1, .3, .31, 1, 5, 40, 170, 860], over = w => (w > .3 ? .05 * w / (w * .988 - .1) : .0764) / w, land = w => .05 / w; // as in common.js
  assert.ok(readFileSync(new URL('common.js', dir), 'utf8').includes('p.z=p.w>.3?.05*p.w/(p.w*.988-.10):.0764'), 'the formula of this test');
  for (const v of w) { assert.ok(over(v) > land(v) && over(v) <= 1, `${v} m`); assert.ok(land(v) / over(v) > .96 || v < 5, `${v} m: pulled too far`); }
  for (const [a, b] of [[-20, 5], [-300, 2], [1, 60]]) for (let t = 0; t <= 1; t += .01) { const v = a + (b - a) * t, z = q => q > .3 ? .05 * q / (q * .988 - .1) : .0764, zi = z(a) + (z(b) - z(a)) * t; if (v > .1) assert.ok(zi >= .05 && zi <= v, `side ${a} to ${b} at ${v}`); }
});
