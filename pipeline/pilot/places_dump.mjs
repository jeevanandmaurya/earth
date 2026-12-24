// PILOT. node places_dump.mjs WORK part parts : positions and names of places.bin in the order the app stores them (for tree.py)
import { readFileSync, writeFileSync } from 'node:fs'; import { Places } from '../../web/src/places.js';
const [W, k, n] = process.argv.slice(2), p = await Places.open(new Uint8Array(readFileSync(new URL('../../web/assets/places.bin', import.meta.url)))), keys = [...new Set(p.areas.map(a => a.key))]; let out = []; const T = [];
for (let g = +k; g < keys.length; g += +n) for (let i = 0; i < p.areas.length; i++) if (p.areas[i].key === keys[g]) { const a = await p.area(i); for (let j = 0; j < a.n; j++) T.push(`${i}\t${a.x[j]}\t${a.y[j]}\t${p.info.countries[a.country[j]]}\t${a.kind[j]}\t${a.names[j]}`); }
writeFileSync(`${W}/work/places_${k}.tsv`, T.join('\n') + '\n');
