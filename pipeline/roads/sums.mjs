// Puts the checksum of every unpacked cell into tests/roads.json (Node is the reference; tests/realroads.test.mjs and the browsers must get the same)
import { readFileSync, writeFileSync } from 'node:fs'; import { Roads } from '../../web/src/roads.js'; import { sum } from './sum.mjs';
const f = new URL('../../tests/roads.json', import.meta.url), J = JSON.parse(readFileSync(f)), R = new Roads(async n => new Uint8Array(readFileSync(new URL('../../web/assets/roads/' + n, import.meta.url)))); for (const c of J.cells) c.sum = await sum(R, ...c.c); writeFileSync(f, JSON.stringify(J));
