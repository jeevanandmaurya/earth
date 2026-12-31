// Packs the gzip files of web/assets as tightly as they go: node tools/repack.mjs   The contents stay the same, byte for byte; a file is only written when it gets smaller.
import { readFileSync, writeFileSync } from 'node:fs'; import { gunzipSync, gzipSync } from 'node:zlib';
const A = new URL('../web/assets/', import.meta.url);
for (const f of ['base.bin', 'people.bin', 'index.bin', 'light.bin']) {
  const b = readFileSync(new URL(f, A)), raw = gunzipSync(b); let best = b; for (const strategy of [0, 1, 3]) for (const memLevel of [7, 8, 9]) { const o = gzipSync(raw, { level: 9, memLevel, strategy }); if (o.length < best.length) best = o; }
  if (best === b) continue; if (!gunzipSync(best).equals(raw)) throw Error(f + ': contents differ'); writeFileSync(new URL(f, A), best); console.log(f, b.length, '->', best.length);
}
