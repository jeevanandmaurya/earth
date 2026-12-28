// Sharp ground beside blurred ground: both sides of a common edge must be bent by the same amount, or there would be a crack.
import test from 'node:test'; import assert from 'node:assert/strict'; const { soft, Planet } = await import('../web/src/planet.js');
const node = (f, l, x, y, up = null) => ({ f, l, x, y, up, state: 2, pos: [0], c: [0, 0, 0] });
function world(blurred) { const p = Object.create(Planet.prototype); p.softAt = 1000; p.bends = true; p.soft = [new Map(blurred.map(([x, y, age = 0]) => [(0 * 65536 + x) * 65536 + y, 1000 - age])), new Map()]; return p; }
test('neighbours agree on their common edge, inside a cell, across cells and at corners', () => {
  const p = world([[500, 500], [503, 501, 250]]), a = node(0, 6, 31, 31); let bent = 0, n = 0;
  for (const l of [10, 12]) { const k = l - 10, at = (x, y) => { const b = p.bend(node(0, l, x, y, a)); return (i, j) => b ? soft(b, i, j) : 0; };
    for (let y = 498 << k; y < 504 << k; y++) for (let x = 498 << k; x < 505 << k; x++) { const A = at(x, y), E = at(x + 1, y), N = at(x, y + 1); for (let t = 0; t <= 64; t += 8) { n++; assert.ok(Math.abs(A(64, t) - E(0, t)) < 1e-9, `level ${l}, ${x} ${y} east at ${t}`); assert.ok(Math.abs(A(t, 64) - N(t, 0)) < 1e-9, `level ${l}, ${x} ${y} north at ${t}`); if (A(64, t) > 0) bent++; } } }
  assert.ok(bent > 100 && bent < n);
});
test('at a blurred cell sharp ground lies on it fully, half a cell away not at all', () => { const p = world([[500, 500]]), b = p.bend(node(0, 10, 501, 500, node(0, 6, 31, 31))); assert.equal(soft(b, 0, 20), 1); assert.equal(soft(b, 40, 20), 0); });
test('ground that carries houses, streets or trees is never bent: they would hang in the air', () => { const p = world([[500, 500]]), a = node(0, 6, 31, 31); for (const l of [14, 15, 16]) { const k = l - 10; assert.equal(p.bend(node(0, l, 501 << k, 500 << k, a)), null, `level ${l}`); } });
test('around houses the ground is firm at every level', () => { const p = world([[500, 500]]); p.firm = new Set([(0 * 65536 + 501) * 65536 + 500]); const a = node(0, 6, 31, 31); assert.equal(p.bend(node(0, 10, 501, 500, a)), null); assert.equal(p.bend(node(0, 12, 501 << 2, 500 << 2, a)), null); assert.ok(p.bend(node(0, 10, 499, 500, a))); });
