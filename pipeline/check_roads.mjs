// Reads finished road files exactly as the app does. One "cx cy" a line in, one JSON out: { out: [[id, class, ref, twin, 0 | 1 bridge | 2 tunnel, s, points]], W, H, ms, ends }
import { readFileSync } from 'node:fs'; import { createInterface } from 'node:readline'; import { Roads, decode, finish } from '../web/src/roads.js';
const R = new Roads(async n => new Uint8Array(readFileSync(new URL('../web/assets/roads/' + n, import.meta.url)))), ix = await R.index();
for await (const l of createInterface({ input: process.stdin })) {
  const [cx, cy] = l.split(' ').map(Number), fx = cx / 12 | 0, fy = cy / 12 | 0, f = ix.have[fy * 16 + fx] ? (await R.file(fx, fy))[(cy % 12) * 12 + cx % 12] : null; if (!f) { process.stdout.write('null\n'); continue; }
  const [W, H] = ix.size[cy], t = performance.now(), c = decode(f.main, ix.start, W, H), out = finish(c, W, H, 90 - cy * 1.875, f), ms = performance.now() - t; process.stdout.write(JSON.stringify({ W, H, ms, bytes: f.main.length, lines: c.lines.map(l => [l.a, l.b, l.p]), nodes: c.x.length, out: out.map(l => [l.i, l.cl, l.ref ? f.refs[l.ref - 1] : '', l.twin, l.bridge ? 1 : l.tunnel ? 2 : 0, l.s, l.p]) }) + '\n');
}
