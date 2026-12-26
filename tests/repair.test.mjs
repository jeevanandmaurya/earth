// What the app does when a file of its own cannot be read, and with ground kept by older versions.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Ground } from '../web/src/ground.js'; import { City } from '../web/src/city.js'; import { Planet } from '../web/src/planet.js';
test('a kept file that proved unreadable is thrown away and fetched again', async () => {
  const kept = new Map(), asked = []; globalThis.caches = { open: async () => ({ match: async u => kept.get(u)?.clone(), put: async (u, r) => void kept.set(u, r), delete: async u => kept.delete(u) }) }; const was = globalThis.fetch;
  globalThis.fetch = async (u, o) => { asked.push(o.cache || 'normal'); return new Response(asked.length === 1 ? 'bad' : 'good'); };
  try { const { Store } = await import('../web/src/store.js'), s = new Store(); assert.equal(await (await s.get('/a')).text(), 'bad'); await new Promise(r => setTimeout(r)); assert.equal(await (await s.get('/a')).text(), 'bad'); assert.equal(asked.length, 1, 'read from the device'); assert.equal(await (await s.get('/a', 1000, true)).text(), 'good'); await new Promise(r => setTimeout(r)); assert.equal(await (await s.get('/a')).text(), 'good'); assert.deepEqual(asked, ['normal', 'reload']); } finally { globalThis.fetch = was; delete globalThis.caches; }
});
test('town patterns are asked for again after a failure, and as a fresh copy', async () => {
  const good = new Uint8Array(readFileSync(new URL('../web/assets/patterns.bin', import.meta.url))), asked = [], c = new City(async again => { asked.push(!!again); if (asked.length === 1) throw Error('no answer'); return asked.length === 2 ? new Uint8Array(5000).fill(7) : good; }, null, null);
  await assert.rejects(c.open(), /no answer/); await assert.rejects(c.open(), /not a pattern file/); assert.ok(await c.open()); await c.open(); assert.deepEqual(asked, [false, true, true]);
});
test('pieces built without their towns are ordered again, the others stay', () => {
  const n = (l, lacks) => ({ l, lacks, state: 2 }), a = n(12, true), b = n(12, false), root = n(0, true), p = n(14, true), q = n(14, false), dropped = [], P = { stats: {}, ready: new Set([a, b, root]), pending: [[p, {}], [q, {}]], drop(k) { this.ready.delete(k); k.state = 0; dropped.push(k); } };
  Planet.prototype.mend.call(P); assert.deepEqual(dropped, [a]); assert.equal(p.state, 0); assert.deepEqual(P.pending.map(e => e[0]), [q]); assert.equal(P.stats.healed, 1);
});
test('ground of older versions is removed, also what another tab held for a while', async () => {
  const files = new Set(['old-0of6-0', 'old-0of6-1', 'old-1of6-0', 'new-0of4-0', 'new-0of6-0']); let held = 1; const dir = { async * keys() { for (const k of files) yield k; }, async removeEntry(k) { if (k === 'old-1of6-0' && held-- > 0) throw Error('open'); files.delete(k); } }, mine = k => k.startsWith('new-') && k.includes('of4-');
  assert.equal(await Ground.sweep(dir, mine, 5), 1); assert.deepEqual([...files], ['old-1of6-0', 'new-0of4-0']); await new Promise(r => setTimeout(r, 40)); assert.deepEqual([...files], ['new-0of4-0']);
});
