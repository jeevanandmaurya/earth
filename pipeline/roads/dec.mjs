// Regenerates cells with the app's own reader. One JSON per line in, one out: { src, W, H, north, edge, side, span } -> { loose, lines, out }
import { readFileSync } from 'node:fs'; import { createInterface } from 'node:readline'; import { decode, finish, loose } from '../../web/src/roads.js';
const s = readFileSync(process.argv[2]), start = new Uint32Array(s.buffer.slice(s.byteOffset, s.byteOffset + 32768)), un = b => b === undefined ? undefined : new Uint8Array(Buffer.from(b, 'base64'));
for await (const l of createInterface({ input: process.stdin })) {
  const q = JSON.parse(l), c = decode(un(q.src), start, q.W, q.H), L = loose(c, q.W, q.H, q.north), out = finish(c, q.W, q.H, q.north, { edge: un(q.edge), side: un(q.side), span: un(q.span) });
  process.stdout.write(JSON.stringify({ x: c.x, y: c.y, loose: L, lines: c.lines.map(l => [l.a, l.b, l.cl, l.ref, l.gap, l.p]), out: out.map(l => [l.i, l.cl, l.ref, l.twin, l.bridge ? 1 : l.tunnel ? 2 : 0, l.s, l.p]) }) + '\n');
}
