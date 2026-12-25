// places.bin by its address: only the parts that are asked for travel, and what is read is the same.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createServer } from 'node:http'; import { readFileSync } from 'node:fs'; import { Places } from '../web/src/places.js';
const B = readFileSync(new URL('../web/assets/places.bin', import.meta.url));
for (const ranges of [true, false]) test(ranges ? 'a server that sends parts' : 'a server that sends everything', async () => {
  let sent = 0, asked = 0; const srv = createServer((q, r) => { asked++; const m = ranges && /bytes=(\d+)-(\d+)/.exec(q.headers.range || ''); const b = m ? B.subarray(+m[1], +m[2] + 1) : B; sent += b.length; r.writeHead(m ? 206 : 200).end(b); }); await new Promise(ok => srv.listen(0, ok));
  try {
    const p = await Places.open(`http://localhost:${srv.address().port}/places.bin`), w = await Places.open(new Uint8Array(B)), i = p.find(35.69, 139.7), a = await p.site(i), b = await w.site(i); assert.deepEqual(a.x, b.x); assert.deepEqual(a.size, b.size); const k = (90 - 35.69) / 5.625 / 1 | 0, t = 64 * k + ((139.7 + 180) / 5.625 | 0); assert.deepEqual(await p.tile(t), await w.tile(t));
    assert.deepEqual((await p.area(i)).names, (await w.area(i)).names); const two = await Promise.all([p.area(i - 1), p.area(i - 1)]); assert.equal(two[0], two[1]); if (ranges) { assert.ok(sent < 2e6, `${sent} bytes`); assert.ok(asked < 12, `${asked} requests`); console.log(`  ${(sent / 1024).toFixed(0)} kB in ${asked} requests instead of ${(B.length / 1048576).toFixed(0)} MB`); } else assert.equal(asked, 1);
    p.from(new Blob([B])); const n = asked; await p.area(i + 3); assert.equal(asked, n, 'the whole file has taken over');
  } finally { srv.closeAllConnections(); srv.close(); }
});
