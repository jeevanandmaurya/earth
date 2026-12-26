// Puts the packed plant cover map into the app: the start of every tile (cells of 1/15 degree) into web/assets/cover.bin, the rest into the map packs, where the satellite pictures were.
// node pipeline/cover/into_packs.mjs <folder cover_fine/v1 of branch cover-fine>
import { readFileSync as R, writeFileSync, readdirSync } from 'node:fs'; import { decode } from '../../web/src/cover.js'; import { COARSE } from '../../web/src/land.js';
const D = process.argv[2] + '/', A = new URL('../../web/assets/', import.meta.url), start = new Uint8Array(R(D + 'start.bin')), T = new Map(), u8 = f => new Uint8Array(R(f));
for (const f of readdirSync(D + 'packs')) { const b = u8(D + 'packs/' + f), d = new DataView(b.buffer, b.byteOffset, b.byteLength); for (let i = 0, p = 4; i < d.getUint32(0, true); i++, p += 12) { const o = d.getUint32(p + 4, true); T.set(b[p] + '_' + b[p + 1], { tx: b[p], ty: b[p + 1], step: d.getUint16(p + 2, true), data: b.slice(o, o + d.getUint32(p + 8, true)) }); } }
const L = [...T.values()].sort((a, b) => a.ty - b.ty || a.tx - b.tx), head = Buffer.alloc(820 + 8 * L.length); head.writeUInt32LE(L.length, 0); Buffer.from(start).copy(head, 4);
L.forEach((t, i) => { const q = {}; decode(t, start, COARSE, q); t.cut = Math.min(q.pos, t.data.length); const o = 820 + 8 * i; head[o] = t.tx; head[o + 1] = t.ty; head.writeUInt16LE(t.step, o + 2); head.writeUInt32LE(t.cut, o + 4); });
const cover = Buffer.concat([head, ...L.map(t => t.data.subarray(0, t.cut))]); writeFileSync(new URL('cover.bin', A), cover); let was = 0, now = 0;
for (const f of readdirSync(new URL('packs/', A))) { const p = new URL('packs/' + f, A), b = R(p), n = b.readUInt32LE(0), h = Buffer.alloc(4 + 20 * n), body = []; h.writeUInt32LE(n, 0); let o = h.length; was += b.length;
  for (let i = 0; i < n; i++) { const e = 4 + 20 * i, t = T.get(b[e] + '_' + b[e + 1]), m = b.subarray(b.readUInt32LE(e + 4), b.readUInt32LE(e + 4) + b.readUInt32LE(e + 8)), c = t ? Buffer.from(t.data.subarray(t.cut)) : Buffer.alloc(0); b.copy(h, e, e, e + 4); h.writeUInt32LE(o, e + 4); h.writeUInt32LE(m.length, e + 8); h.writeUInt32LE(o + m.length, e + 12); h.writeUInt32LE(c.length, e + 16); o += m.length + c.length; body.push(m, c); }
  const a = Buffer.concat([h, ...body]); now += a.length; writeFileSync(p, a); }
console.log('cover.bin', cover.length, 'packs', was, '->', now);
