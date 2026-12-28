// What the numbers ask for must really stand in the streets of real towns, not only on a straight empty test road.
import test from 'node:test'; import assert from 'node:assert/strict'; import { piece } from '../tools/dev/town-piece.mjs'; import { tally } from '../web/src/things/street.js';
test('most street things find room in real towns', async t => {
  const all = {}; for (const [name, la, lo] of [['Cologne', 50.93, 6.94], ['Lagos', 6.53, 3.36], ['Delhi', 28.65, 77.23], ['Lima', -12.05, -77.04], ['Phoenix', 33.49, -112.2]]) { tally.of = {}; for (let i = 0; i < 4; i++) await piece(la + i * .0023, lo + i * .0031, 17); t.diagnostic(name + ' ' + JSON.stringify(tally.of)); for (const s in tally.of) { const a = all[s] ||= [0, 0]; a[0] += tally.of[s][0]; a[1] += tally.of[s][1]; } } tally.of = null;
  const part = s => all[s][1] / all[s][0]; assert.ok(all.kerb[0] > 200, 'too few to judge'); assert.ok(part('kerb') > .8, `kerb ${part('kerb')}`); assert.ok(part('strip') > .85, `strip ${part('strip')}`); assert.ok(part('front') > .45, `front ${part('front')}`); // shop goods need the wall of a house near the pavement, which not every street has
});
