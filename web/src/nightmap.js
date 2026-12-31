// The lights of all towns as seen from space, added up from the same facts as the lamps in the streets (lamps.js): how much ground is built on (places.bin), how much light
// people use there (light.bin), and what lamps their country has. No picture of the night is stored. One point of this map is the mean of what the finer pieces show there.
import { SPREAD, burning, power, white } from './lamps.js'; import { clamp, lerp } from './math.js';
/** the light a full byte means (1: right under a lamp) */
export const FULL = .4;
/** a town with this share of its ground under roofs is lit from end to end; below it villages lie in dark fields */
export const DENSE = .25;
/** colour of the light of a country's lamps. k: 0 sodium, 1 white; as in the ground shader */
export const tone = k => [1, lerp(.55, .88, k), lerp(.20, .70, k)];
/** mean light on the ground of a town where people use this much */
export const mean = used => (SPREAD * (.35 * burning(2, used) + .65 * burning(1, used)) + .02 * Math.min(1, used * 2)) * power(used);
const CODE = Uint8Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) + .5; });
/** has: which of the 64 x 32 tiles hold anything; tile(k) -> { g: 256 x 256 share classes }; share: what a class means; kits, light: as in terrain.js; more(lat, lon): factor after a change of the facts. -> { w, h, data }: rgba as sRGB bytes */
export async function lights({ has, tile, share, kits, light, more = null, down = 4 }) {
  const n = 256 / down, w = 64 * n, h = 32 * n, data = new Uint8Array(w * h * 4), sum = new Float32Array(n * n), full = share.map(s => Math.min(1, s / DENSE)), C = new Map(), D = 1 / (down * down * FULL);
  for (let k = 0; k < 2048; k++) if (has[k]) { const t = await tile(k); if (!t) continue; const g = t.g, X = (k & 63) * n, Y = (k >> 6) * n; sum.fill(0); for (let j = 0, i = 0; j < 256; j++) { const o = (j / down | 0) * n; for (let q = 0; q < 256; q++, i++) { const v = g[i]; if (v) sum[o + (q / down | 0)] += full[v]; } }
    for (let j = 0; j < n; j++) for (let q = 0; q < n; q++) { const s = sum[j * n + q]; if (!s) continue; const lat = 90 - (Y + j + .5) / h * 180, lon = (X + q + .5) / w * 360 - 180, id = kits.country(lat, lon); let c = C.get(id); if (!c) C.set(id, c = tone(white(kits.get(id).lamp.light))); const e = s * D * mean(light.at(lat, lon) * (more ? more(lat, lon) : 1)), o = ((Y + j) * w + X + q) * 4; data[o + 3] = 255; for (let i = 0; i < 3; i++) data[o + i] = CODE[clamp(e * c[i], 0, 1) * 4096 | 0]; } }
  return { w, h, data };
}
