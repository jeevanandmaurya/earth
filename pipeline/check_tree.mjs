// Reads the finished places.bin and tree.bin as the app does and writes every named place with its parents: node check_tree.mjs PART OF OUT
import { readFileSync, writeFileSync } from 'node:fs'; import { Places } from '../web/src/places.js';
const [k, n, out] = process.argv.slice(2), as = f => new Uint8Array(readFileSync(new URL('../web/assets/' + f, import.meta.url))), p = await (await Places.open(as('places.bin'))).join(as('tree.bin')), L = [], keys = [...new Set(p.areas.map(a => a.key))]; let at = 0; const first = p.areas.map(a => { const v = at; at += a.n; return v; });
for (let i = 0; i < p.areas.length; i++) { if (keys.indexOf(p.areas[i].key) % n != k) continue; const a = await p.area(i), u = p.unit(i, a); for (let j = 0; j < a.n; j++) if (a.kind[j] !== 15) L.push([first[i] + j, u[j], a.x[j], a.y[j], a.names[j]].join('\t')); }
writeFileSync(out, L.join('\n')); if (k == 0) writeFileSync(out + '.units', JSON.stringify(p.where.names.map((_, i) => p.where.chain(i))));
