// The colours of the land come from one worker for all (landworker.js); if it is not there, a ground worker makes them itself (worker.js). Here the real worker runs in a thread.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Worker } from 'node:worker_threads'; import { readFileSync } from 'node:fs'; import { Land } from '../web/src/land.js';
const A = new URL('../web/assets/', import.meta.url), f = n => new Uint8Array(readFileSync(new URL(n, A)));
const SHELL = `import { parentPort, workerData } from 'node:worker_threads'; import { readFileSync } from 'node:fs'; const g = globalThis; g.onmessage = null; g.postMessage = m => parentPort.postMessage(m); g.fetch = async u => { const p = new URL(u).pathname; try { const b = readFileSync(new URL(p.slice(1), workerData.root)); return { ok: true, headers: new Map(), body: null, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; } catch { return { ok: false, status: 404, headers: new Map() }; } }; const early = []; parentPort.on('message', data => g.onmessage ? g.onmessage({ data }) : early.push(data)); await import(workerData.url); for (const data of early) g.onmessage({ data });`;
const run = async (build, root, ask) => {
  const w = new Worker(new URL('data:text/javascript,' + encodeURIComponent(SHELL)), { workerData: { root: root.href, url: new URL('../web/src/landworker.js', import.meta.url).href } }), talk = new BroadcastChannel('earth-land-' + build);
  try { return await new Promise((ok, no) => { const got = []; w.on('error', no); talk.onmessage = ({ data }) => { if (data.hello) { for (const q of ask) talk.postMessage({ want: q }); return; } if (data.want) return; got.push(data); if (got.length === ask.length) ok(got); }; w.postMessage({ root: 'http://app/', build }); }); } finally { talk.close(); await w.terminate(); }
};
test('one worker makes the colours for all: the same as Land gives', async () => {
  const [[k, c], [k2, c2]] = await run('t1', A, [['25_5', 25, 5, null], ['25_5', 25, 5, null]]), want = new Land(f('facts.bin'), f('rules.json'), f('cover.bin')).tile(25, 5, null);
  assert.equal(k, '25_5'); assert.equal(k2, k); assert.deepEqual(c.color, want.color); assert.deepEqual(c.grow, want.grow); assert.equal(c2.color.length, want.color.length);
});
test('files that cannot be read: whoever asked hears it and can ask again', async () => { const [a] = await run('t2', new URL('../nowhere/', import.meta.url), [['25_5', 25, 5, null]]); assert.equal(a.fail, '25_5'); assert.ok(a.error); });
