// Moves the mountain labels of data/index.json onto the surveyed summits in the packs.  node tools/place-peaks.mjs
// Natural Earth sets its labels by eye: the Matterhorn's stood 7 km away. A label moves to the nearest summit of the same height
// (within 15 m, or 30 m when it is less than 1.5 km away), at most 10 km. Run it after pipeline/build_tops.py; running it again changes nothing.
import { readFileSync, writeFileSync } from 'node:fs'; import { unpack, TF } from '../web/src/raster.js';
const A = new URL('../web/assets/', import.meta.url), F = new URL('../../data/index.json', A), ix = JSON.parse(readFileSync(F)), S = [];
for (let y = 0; y < 24; y++) for (let x = 0; x < 48; x++) {
  if (ix.tiles[y * 48 + x] !== '1') continue; const f = unpack(new Uint8Array(readFileSync(new URL(`packs/${x / 3 | 0}_${y / 3 | 0}.bin`, A)))).find(e => e.tx === x && e.ty === y)?.fine; if (!f?.length) continue;
  const d = new DataView(f.buffer, f.byteOffset); for (let i = 0, p = 4; i < d.getUint16(2, true); i++, p += 8) S.push([90 - (y + d.getInt16(p + 2, true) / 8 / TF) * 7.5, (x + d.getInt16(p, true) / 8 / TF) * 7.5 - 180, d.getInt16(p + 4, true)]);
}
let moved = 0, far = 0; for (const p of ix.peaks) {
  const c = Math.cos(p[1] * Math.PI / 180); let best = 1e9, to = null, km = 0; for (const s of S) { const d = Math.hypot(s[0] - p[1], (s[1] - p[2]) * c) * 111.32, e = Math.abs(s[2] - p[3]); if (d > 10 || e > (d < 1.5 ? 30 : 15)) continue; if (d + e / 10 < best) { best = d + e / 10; to = s; km = d; } }
  if (to && km > .05) { p[1] = +to[0].toFixed(4); p[2] = +to[1].toFixed(4); moved++; if (km > 1) far++; }
}
writeFileSync(F, JSON.stringify(ix)); console.log(`${ix.peaks.length} labels, ${moved} moved, ${far} of them by more than 1 km`);
