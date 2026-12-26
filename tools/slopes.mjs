// Calibration report: does the finished terrain have the statistics of the real one?  node tools/slopes.mjs
//   slope    mean on a 90 m grid (degrees), as in SRTM studies, beside the map alone; share steeper than 40 degrees
//   relief   mean height range inside 1 km windows (m)
//   valleys  mean distance between valley floors along straight lines (m), counting valleys at least 6 m deep; 1 / it is about
//            the drainage density seen at 30 m (km per km2)
// Valleys come out closer together than in the 30 m model, which smooths small ones away: read that column beside docs/research/landforms.md
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { Base, Tile, unpack } from '../web/src/raster.js'; import { Terrain } from '../web/src/terrain.js';
const A = new URL('../web/assets/', import.meta.url), T = new Terrain(JSON.parse(readFileSync(new URL('../../build/earth.json', A))), new Base(new Uint8Array(gunzipSync(readFileSync(new URL('base.bin', A)))))), C = {};
const tile = (tx, ty) => C[tx + '_' + ty] ??= (() => { const e = unpack(new Uint8Array(readFileSync(new URL(`packs/${tx / 3 | 0}_${ty / 3 | 0}.bin`, A)))).find(e => e.tx === tx && e.ty === ty); return Object.assign(new Tile(tx, ty, e.wave, new Uint8Array(gunzipSync(e.rest)), T.base, e.fine), { look: tile }); })();
const PLACES = [ // name, lat, lon, mean slope and valley spacing of the real ground there: measured the same way on Copernicus GLO-30 heights
  ['High Himalaya', 27.9, 86.7, 27.6, 1241], ['Swiss Alps', 46.5, 8.0, 19.2, 2000], ['Colorado Rockies', 39.2, -106.6, 21.8, 1200], ['Appalachians', 35.6, -83.5, 19.8, 692], ['Provence hills', 43.9, 5.6, 9.0, 1241],
  ['Loess Plateau', 36.8, 109.5, 18.3, 486], ['Grand Canyon', 36.12, -112.1, 27.6, 783], ['Badlands SD', 43.8, -102.3, 2.9, 1636], ['Guilin karst', 25.0, 110.45, 21.6, 610], ['Namib dunes', -25.3, 15.5, 3.9, 1895], ['Kansas', 38.5, -98.5, .6, 6000], ['Ganges plain', 26.5, 81, .9, 3000],
  ['Andes, Peru', -9.3, -77.3, 25.7, 1440], ['Zagros', 32.5, 50, 21.3, 923], ['Ethiopia', 10.5, 38.2, 5.7, 2000], ['Norway', 61.5, 7.5, 16.6, 1500], ['Japanese Alps', 36.3, 137.7, 30.2, 878], ['Tuscany', 43.3, 11.3, 7.1, 655], ['Deccan', 18.5, 74, 1.0, 3273], ['Drakensberg', -29.2, 29.4, 23.2, 1125], ['Southern Alps', -43.6, 170.2, 22.4, 1029], ['High Atlas', 31.1, -7.9, 32.0, 818]];
const slope = (h, w, i, d) => Math.atan(Math.hypot(h[i + 1] - h[i - 1], h[i + w] - h[i - w]) / (2 * d)) * 57.2958; let bad = 0, sum = 0;
console.log('place'.padEnd(18), 'map  finished  real      >40deg  relief/km  valleys  real');
for (const [name, la, lo, real, spac] of PLACES) {
  const want = [real * .75 - 1, real * 1.25 + 1];
  const N = 60, d = 90, w = N + 1, x = tile((lo + 180) / 7.5 | 0, (90 - la) / 7.5 | 0), at = (e, n, cell) => T.point(la + n / 111320, lo + e / (111320 * Math.cos(la * Math.PI / 180)), x, cell), H = [], B = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const p = at((i - N / 2) * d, (j - N / 2) * d, 45); H.push(p.height); B.push(p.base); }
  let s = 0, b = 0, k = 0, steep = 0, r = 0, rn = 0; for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) { const a = slope(H, w, j * w + i, d); s += a; b += slope(B, w, j * w + i, d); steep += a > 40; k++; }
  for (let j = 0; j + 11 <= N; j += 11) for (let i = 0; i + 11 <= N; i += 11) { let lo = 1e9, hi = -1e9; for (let q = 0; q <= 11; q++) for (let p = 0; p <= 11; p++) { const v = H[(j + q) * w + i + p]; lo = Math.min(lo, v); hi = Math.max(hi, v); } r += hi - lo; rn++; }
  let valleys = 0, len = 0; for (let l = 0; l < 6; l++) { const along = l & 1, off = (l - 2.5) * 900; let hi = -1e9, lo = 1e9, down = false; for (let q = -150; q <= 150; q++) { const v = at(along ? q * 20 : off, along ? off : q * 20, 10).height; if (down) { lo = Math.min(lo, v); if (v > lo + 6) { valleys++; down = false; hi = v; } } else { hi = Math.max(hi, v); if (v < hi - 6) { down = true; lo = v; } } } len += 6000; }
  const m = s / k, v = valleys ? len / valleys : Infinity, ok = m >= want[0] && m <= want[1]; bad += !ok; sum += (m - real) ** 2;
  console.log(name.padEnd(18), (b / k).toFixed(1).padStart(4), m.toFixed(1).padStart(6), real.toFixed(1).padStart(6), ok ? ' ok ' : ' OFF', (steep / k * 100).toFixed(0).padStart(4) + '%', (r / rn).toFixed(0).padStart(8), (v === Infinity ? '-' : v.toFixed(0)).padStart(10), String(spac).padStart(6));
}
console.log(`slope wrong by ${Math.sqrt(sum / PLACES.length).toFixed(1)} degrees (root mean square); ` + (bad ? `${bad} more than a quarter off` : 'none more than a quarter off'));
