// Step 0. What the app already knows about places, as plain arrays: node app_dump.mjs WORK
// -> settle.bin (i32 x, i32 y, u8 size, u8 kind, u8 country, u8 0 a place), share.bin and high.bin (16384 x 8192 bytes: built-up class, height class), app.json
import { readFileSync, writeFileSync } from 'node:fs'; import { Places } from '../../web/src/places.js';
const W = process.argv[2], p = await Places.open(new Uint8Array(readFileSync(new URL('../../web/assets/places.bin', import.meta.url)))), G = new Uint8Array(16384 * 8192), H = new Uint8Array(16384 * 8192), out = [];
for (let t = 0; t < 2048; t++) { const q = await p.tile(t); if (!q) continue; const a = t & 63, b = t >> 6; for (let i = 0; i < 65536; i++) { const o = (b * 256 + (i >> 8)) * 16384 + a * 256 + (i & 255); G[o] = q.g[i]; H[o] = q.h[i]; } }
for (let i = 0; i < p.areas.length; i++) { const a = await p.area(i), b = Buffer.alloc(a.n * 12); for (let j = 0; j < a.n; j++) { b.writeInt32LE(a.x[j], j * 12); b.writeInt32LE(a.y[j], j * 12 + 4); b[j * 12 + 8] = a.size[j]; b[j * 12 + 9] = a.kind[j]; b[j * 12 + 10] = a.country[j]; } out.push(b); }
writeFileSync(W + '/settle.bin', Buffer.concat(out)); writeFileSync(W + '/share.bin', G); writeFileSync(W + '/high.bin', H); writeFileSync(W + '/app.json', JSON.stringify(p.info, null, 0)); console.log(p.info.places, p.areas.length);
