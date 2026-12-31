// Grows land for landworker.js and holds nothing but the engine: { code, rules } first, then [name, packet] -> [name, { s, lean }], see growth.js
import { Engine } from './growth.js';
let engine = null; onmessage = ({ data: d }) => { if (d.code) { engine = new Engine(d.code, d.rules); return; } const S = engine.grow(d[1]); postMessage([d[0], S], [S.s.buffer, S.lean.buffer]); };
