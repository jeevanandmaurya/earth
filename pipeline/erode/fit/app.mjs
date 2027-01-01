// The sample squares as the finished app has them: node pipeline/erode/fit/app.mjs OUT [part of a name ...]. Blocks are made, packed and blended by the app's own code; no noise, towns or river beds on top. OUT/<name>.app.f32: 768 x 768 heights on the cells of the real square, for report.py
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { get } from '../../../tools/dev/town-piece.mjs';
const [OUT, ...only] = process.argv.slice(2), N = 768, D = 28.75, M = 111195; mkdirSync(OUT, { recursive: true });
for (const s of JSON.parse(readFileSync(process.env.SQUARES || new URL('samples/index.json', import.meta.url)))) { if (only.length && !only.some(k => s.name.includes(k))) continue;
  const h = new Float32Array(N * N), c = Math.cos(s.la * Math.PI / 180), look = (a, b) => get.tile(a, b), used = new Set(), t0 = performance.now(); // row by row: the blocks of a row are used together
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const la = s.la - (j - (N - 1) / 2) * D / M, lo = s.lo + (i - (N - 1) / 2) * D / M / c, t = get.tile((lo + 180) / 7.5 | 0, (90 - la) / 7.5 | 0); if (!used.has(t)) { used.add(t); t.look = look; t.steps = 4; } t.steps = 4; h[k] = t.height(la, lo); }
  writeFileSync(`${OUT}/${s.name}.app.f32`, Buffer.from(h.buffer)); console.log(s.name, ((performance.now() - t0) / 1000).toFixed(1) + ' s'); }
process.exit(0);
