import test from 'node:test'; import assert from 'node:assert/strict';
import { Wave, Slice, MOST } from '../web/src/wave.js'; import { noise, value } from '../web/src/noise.js'; import { rng } from '../web/src/math.js';
test('remembered noise is the noise of noise.js, and never louder than it says', () => {
  const r = rng(5), W = new Wave(3), Z = [1.5, 7.5, -3.3].map(z => [z, new Slice(z, 3)]); let m = 0; for (let i = 0; i < 60000; i++) { const s = [3, 300, 2e6][i % 3], x = (r() - .5) * s, y = (r() - .5) * s, z = (r() - .5) * s, a = noise(x, y, z); if (Math.abs(W.at(x, y, z) - a) > 1e-9 || Math.abs(W.like(x, y, z) - value(x, y, z)) > 1e-9) assert.fail(`differs at ${x} ${y} ${z}`); m = Math.max(m, Math.abs(a)); for (const [k, S] of Z) if (Math.abs(S.at(x, y) - noise(x, y, k)) > 2e-15) assert.fail(`cut differs at ${x} ${y} ${k}`); }
  assert.ok(m > .8);
  // the loudest a cell can be: at every corner the two steepest axes point the same way
  let top = 0; const f = t => t * t * t * (t * (t * 6 - 15) + 10); for (let a = 0; a <= 40; a++) for (let b = 0; b <= 40; b++) for (let c = 0; c <= 40; c++) { let s = 0; for (let q = 0; q < 8; q++) { const d = [a / 40, b / 40, c / 40].map((t, k) => q >> k & 1 ? 1 - t : t), w = d.map(t => 1 - f(t)); s += w[0] * w[1] * w[2] * (d[0] + d[1] + d[2] - Math.min(...d)); } top = Math.max(top, s); } assert.ok(top < MOST - .005, 'bound ' + top);
});
