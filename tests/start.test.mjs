import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { materials, waveTile } from '../web/src/textures.js';
const mats = JSON.parse(readFileSync(new URL('../build/earth.json', import.meta.url))).spheres.geosphere.materials;
test('ground materials painted one by one are those painted together', () => { const all = materials(mats, 64), S = 64 * 64 * 4; all.names.forEach((k, i) => { const m = materials(mats, 64, i); assert.deepEqual(m.names, [k]); assert.deepEqual(m.color, all.color.slice(i * S, i * S + S)); assert.deepEqual(m.normal, all.normal.slice(i * S, i * S + S)); }); });
test('waves close at the edges', () => { const n = 64, w = waveTile(n); let step = 0, seam = 0; for (let y = 0; y < n; y++) { for (let x = 1; x < n; x++) step = Math.max(step, Math.abs(w[(y * n + x) * 4 + 2] - w[(y * n + x - 1) * 4 + 2])); seam = Math.max(seam, Math.abs(w[y * n * 4 + 2] - w[(y * n + n - 1) * 4 + 2])); } assert.ok(seam <= step); });
test('once the page has said goodbye no file is opened any more, and nobody asks again', async () => {
  const { Ground } = await import('../web/src/ground.js'), was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); let opened = 0, closed = 0, asked = 0, bye = 9;
  const file = () => ({ getSize: () => 0, truncate() {}, close() { closed++; } }), dir = { getDirectoryHandle: async () => dir, async *keys() {}, getFileHandle: async () => { if (++asked === bye) Ground.gone = true; return { createSyncAccessHandle: async () => (opened++, file()) }; } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { storage: { getDirectory: async () => dir, estimate: async () => ({ quota: 1e12, usage: 0 }) } } });
  try {
    assert.ok(await Ground.open('v', 1, 3)); assert.equal(opened, 2); opened = asked = 0; bye = 2; // the goodbye comes between the two files
    assert.equal(await Ground.open('v', 1, 3), null); assert.equal(opened, 1); assert.equal(closed, 1, 'what was open is given back');
    opened = asked = 0; await Ground.when(() => assert.fail('too late'), 'v', 1, 3); assert.equal(asked, 0);
  } finally { Ground.gone = false; Object.defineProperty(globalThis, 'navigator', was); }
});
