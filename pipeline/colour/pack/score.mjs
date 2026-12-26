// node score.mjs DATA_FOLDER: the full path (reader, interpolation between nodes, mix, snow) at every tested land cell -> work/made_MM.f32
import fs from 'node:fs'; import { open } from '../../../web_reader/landcolor.js';
const dir = process.argv[2], rd = f => fs.readFileSync(new URL('../../../out/' + f, import.meta.url)), L = open(rd('facts.bin'), rd('rules.json')), z = L.rules.snow.colour, f32 = f => { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); }, rc = f32(dir + '/work/ev_rc.f32'), sh = f32(dir + '/work/ev_share.f32'), n = rc.length / 2, W = new Float32Array(1800 * 902 * 33);
for (const m of [0, 3, 6, 9]) {
  L.surfaces(0, 0, 900, 1800, m, W); const sn = L.snow(0, 0, 900, 1800, m), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const y = (rc[i * 2] + .5) / 2 - .5, x = (rc[i * 2 + 1] + .5) / 2 - .5, y0 = Math.floor(y), x0 = Math.floor(x), v = y - y0, u = x - x0, c = [0, 0, 0]; let s = 0, h = 0;
    for (const [a, b, w] of [[y0, x0, (1 - u) * (1 - v)], [y0, x0 + 1, u * (1 - v)], [y0 + 1, x0, (1 - u) * v], [y0 + 1, x0 + 1, u * v]]) { const q = Math.min(899, Math.max(0, a)) * 1800 + (b + 1800) % 1800; s += w * sn[q * 2]; h += w * sn[q * 2 + 1]; for (let k = 0; k < 11; k++) { const g = w * sh[i * 11 + k]; if (g) for (let j = 0; j < 3; j++) c[j] += g * W[q * 33 + k * 3 + j]; } }
    const f = s * (1 - h * (sh[i * 11] + sh[i * 11 + 9])); for (let j = 0; j < 3; j++) out[i * 3 + j] = c[j] * (1 - f) + f * z[j]; }
  fs.writeFileSync(`${dir}/work/made_${m + 1}.f32`, new Uint8Array(out.buffer));
}
