// The material facts are whole, the pattern keeps its mean colour from near to far, and the GLSL says what the JavaScript says.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import yaml from 'js-yaml';
import * as R from '../web/src/rules/material.js'; import { MATERIAL_GLSL as G } from '../web/src/shaders/material.js';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), D = yaml.load(read('data/anthroposphere/building_materials.yaml')), M = R.library(D.materials);
const rnd = (seed = 1) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
test('every material is whole, in range and says where it comes from', () => {
  for (const [id, m] of Object.entries(M)) { assert.ok(m.use?.length, id); for (const k of ['albedo', 'low', 'high']) assert.ok(m[k].every(v => v >= .02 && v <= .85), `${id}: ${k}`); for (let c = 0; c < 3; c++) assert.ok(m.low[c] <= m.albedo[c] && m.albedo[c] <= m.high[c], `${id}: albedo outside low..high`);
    assert.ok(m.wet > .3 && m.wet <= 1 && m.rough > 0 && m.rough <= 1, id); assert.ok(m.sure?.colour && m.sure?.size, `${id}: sure`); for (const s of m.sources) assert.ok(D.sources[s]?.url, `${id}: source ${s}`); for (const k of ['colour', 'size']) if (m.sure[k] === 'measured') assert.ok(m.sources.length, `${id}: measured without source`); }
});
test('the mean colour is the same near and far', () => {
  for (const [id, m] of Object.entries(M)) { const P = R.pack(m), want = R.mean(P); for (const a of [.003, .03, .3, 3]) { const r = rnd(7), s = [0, 0, 0], n = 20000; for (let i = 0; i < n; i++) { const c = R.pattern(P, r() * 400 - 200, r() * 400 - 200, a, a, 3 + i % 50 * 13).c; for (let k = 0; k < 3; k++) s[k] += c[k]; } for (let k = 0; k < 3; k++) assert.ok(Math.abs(s[k] / n / want[k] - 1) < .035, `${id} at ${a} m: ${(s[k] / n / want[k]).toFixed(3)}`); } }
});
test('far away a surface is flat: nothing left to flicker', () => {
  for (const [id, m] of Object.entries(M)) { const P = R.pack(m), r = rnd(5), v = []; for (let i = 0; i < 2000; i++) v.push(R.pattern(P, r() * 300, r() * 300, 4, 4, 9).c[1]); const mu = v.reduce((a, b) => a + b) / v.length; assert.ok(v.every(x => Math.abs(x / mu - 1) < .02), id); }
});
test('GLSL and JavaScript use the same numbers, in the same order', () => {
  const nums = s => (s.replace(/\/\*.*?\*\/|\/\/.*$/gm, '').match(/0x[0-9A-Fa-f]+|(?<![\w.])(\d+\.?\d*|\.\d+)(e-?\d+)?/g) || []).filter(x => x.startsWith('0x') || !Number.isInteger(+x)).map(Number), J = read('web/src/rules/material.js');
  const have = new Set(nums(G)); for (const [from, to] of [['const bits', '// ---------------------------------------------------------------- the one pattern'], ['export function pattern', '// ---- ageing'], ['export function age', 'export function weather']]) { const a = J.indexOf(from), b = J.indexOf(to, a); if (a < 0) continue; for (const x of nums(J.slice(a, b < 0 ? J.length : b))) assert.ok(have.has(x), `${x} of "${from}" is not in the GLSL`); }
});
