// Calibration report: does the finished terrain have the statistics of the real one?  node tools/slopes.mjs
//   slope    mean on a 90 m grid (degrees), as in SRTM studies, beside the map alone; share steeper than 40 degrees
//   relief   mean height range inside 1 km windows (m)
//   valleys  mean distance between valley floors along straight lines (m), counting valleys at least 6 m deep; 1 / it is about
//            the drainage density seen at 30 m (km per km2)
// `expect` holds ranges to aim for. Sources and which of them are only estimates: docs/research/landforms.md
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { Base, Tile, unpack } from '../web/src/raster.js'; import { Terrain } from '../web/src/terrain.js';
const A = new URL('../web/assets/', import.meta.url), T = new Terrain(JSON.parse(readFileSync(new URL('earth.json', A))), new Base(new Uint8Array(gunzipSync(readFileSync(new URL('base.bin', A)))))), C = {};
const tile = (tx, ty) => C[tx + '_' + ty] ??= (() => { const e = unpack(new Uint8Array(readFileSync(new URL(`packs/${tx / 3 | 0}_${ty / 3 | 0}.bin`, A)))).find(e => e.tx === tx && e.ty === ty); return new Tile(tx, ty, e.wave, new Uint8Array(gunzipSync(e.rest)), T.base); })();
const PLACES = [ // name, lat, lon, expected mean slope, expected valley spacing
  ['High Himalaya', 27.9, 86.7, [28, 36], [250, 1200]], ['Swiss Alps', 46.5, 8.0, [24, 32], [250, 1200]], ['Colorado Rockies', 39.2, -106.6, [14, 23], [250, 1200]], ['Appalachians', 35.6, -83.5, [18, 26], [250, 900]], ['Provence hills', 43.9, 5.6, [7, 15], [250, 1200]],
  ['Loess Plateau', 36.8, 109.5, [15, 28], [120, 500]], ['Grand Canyon', 36.12, -112.1, [20, 35], [200, 1000]], ['Badlands SD', 43.8, -102.3, [5, 20], [60, 500]], ['Guilin karst', 25.0, 110.45, [10, 30], [250, 900]], ['Namib dunes', -25.3, 15.5, [4, 14], [400, 2600]], ['Kansas', 38.5, -98.5, [0.3, 2], null], ['Ganges plain', 26.5, 81, [0, 1], null]];
const slope = (h, w, i, d) => Math.atan(Math.hypot(h[i + 1] - h[i - 1], h[i + w] - h[i - w]) / (2 * d)) * 57.2958; let bad = 0;
console.log('place'.padEnd(18), 'map  finished  want      >40deg  relief/km  valleys   want'); 
for (const [name, la, lo, want, spac] of PLACES) {
  const N = 60, d = 90, w = N + 1, x = tile((lo + 180) / 7.5 | 0, (90 - la) / 7.5 | 0), at = (e, n, cell) => T.point(la + n / 111320, lo + e / (111320 * Math.cos(la * Math.PI / 180)), x, cell), H = [], B = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const p = at((i - N / 2) * d, (j - N / 2) * d, 45); H.push(p.height); B.push(p.base); }
  let s = 0, b = 0, k = 0, steep = 0, r = 0, rn = 0; for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) { const a = slope(H, w, j * w + i, d); s += a; b += slope(B, w, j * w + i, d); steep += a > 40; k++; }
  for (let j = 0; j + 11 <= N; j += 11) for (let i = 0; i + 11 <= N; i += 11) { let lo = 1e9, hi = -1e9; for (let q = 0; q <= 11; q++) for (let p = 0; p <= 11; p++) { const v = H[(j + q) * w + i + p]; lo = Math.min(lo, v); hi = Math.max(hi, v); } r += hi - lo; rn++; }
  let valleys = 0, len = 0; for (let l = 0; l < 6; l++) { const along = l & 1, off = (l - 2.5) * 900; let hi = -1e9, lo = 1e9, down = false; for (let q = -150; q <= 150; q++) { const v = at(along ? q * 20 : off, along ? off : q * 20, 10).height; if (down) { lo = Math.min(lo, v); if (v > lo + 6) { valleys++; down = false; hi = v; } } else { hi = Math.max(hi, v); if (v < hi - 6) { down = true; lo = v; } } } len += 6000; }
  const m = s / k, v = valleys ? len / valleys : Infinity, ok = m >= want[0] && m <= want[1], ok2 = !spac || (v >= spac[0] && v <= spac[1]); bad += !ok + !ok2;
  console.log(name.padEnd(18), (b / k).toFixed(1).padStart(4), m.toFixed(1).padStart(6), ok ? '  ok ' : '  OFF', want.join('-').padEnd(8), (steep / k * 100).toFixed(0).padStart(4) + '%', (r / rn).toFixed(0).padStart(8), (v === Infinity ? '-' : v.toFixed(0)).padStart(10), spac ? (ok2 ? 'ok ' : 'OFF') + ' ' + spac.join('-') : '');
}
console.log(bad ? `${bad} outside the wanted range` : 'all inside the wanted ranges');
